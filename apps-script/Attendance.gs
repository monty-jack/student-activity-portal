/**
 * Attendance.gs — QR + 4-digit numeric PIN daily attendance sessions,
 * duplicate prevention, LockService concurrency, and near-real-time Admin feed.
 * Paste this into a file named: Attendance.gs
 */

function generateFourDigitPin_() {
  var hex = Utilities.getUuid().replace(/-/g, '').substring(0, 8);
  var num = parseInt(hex, 16) % 9000;
  return String(1000 + num);
}

function startAttendanceSession_(ctx, payload) {
  if (ctx.role !== ROLES.ADMIN) throw new Error('FORBIDDEN');

  var title = cleanText_(payload && payload.title, 100) || ('Daily Attendance — ' + todayDateStr_());
  var dateStr = cleanText_(payload && payload.date, 20) || todayDateStr_();
  var ttlMinutes = Math.min(120, Math.max(1, parseInt((payload && payload.ttlMinutes) || APP_CONFIG.DEFAULT_QR_TTL_MINUTES, 10)));

  return withScriptLock_(function () {
    var existing = readAllRecords_('AttendanceSessions', true);
    existing.forEach(function (s) {
      if (String(s.status) === 'OPEN') {
        updateRecordById_('AttendanceSessions', 'sessionId', s.sessionId, { status: 'CLOSED' });
      }
    });

    var sessionId = generateId_('att');
    var pinCode = generateFourDigitPin_();
    var tokenHash = sha256Hex_(pinCode);
    var expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000).toISOString();

    appendRecord_('AttendanceSessions', {
      sessionId: sessionId,
      date: dateStr,
      title: title,
      tokenHash: tokenHash,
      expiresAt: expiresAt,
      status: 'OPEN',
      createdBy: ctx.userId,
      createdAt: nowIso_()
    });

    writeAuditLog_(ctx.userId, ctx.role, 'ATTENDANCE_SESSION_STARTED', 'AttendanceSession', sessionId, { date: dateStr, ttlMinutes: ttlMinutes });

    return {
      sessionId: sessionId,
      title: title,
      date: dateStr,
      qrToken: pinCode,
      expiresAt: expiresAt,
      status: 'OPEN'
    };
  });
}

function closeAttendanceSession_(ctx, payload) {
  if (ctx.role !== ROLES.ADMIN) throw new Error('FORBIDDEN');
  var sessionId = cleanText_(payload && payload.sessionId, 60);
  if (!sessionId) throw new Error('sessionId is required.');

  return withScriptLock_(function () {
    var ok = updateRecordById_('AttendanceSessions', 'sessionId', sessionId, { status: 'CLOSED' });
    if (!ok) throw new Error('Attendance session not found.');
    writeAuditLog_(ctx.userId, ctx.role, 'ATTENDANCE_SESSION_CLOSED', 'AttendanceSession', sessionId, {});
    return { sessionId: sessionId, status: 'CLOSED' };
  });
}

function getActiveAttendanceSession_(ctx) {
  var sessions = readAllRecords_('AttendanceSessions');
  var open = null;
  for (var i = sessions.length - 1; i >= 0; i--) {
    if (String(sessions[i].status) === 'OPEN') {
      open = sessions[i];
      break;
    }
  }

  if (!open) return { active: false, session: null, records: [] };

  var expired = new Date(open.expiresAt).getTime() < Date.now();
  if (expired) {
    withScriptLock_(function () {
      updateRecordById_('AttendanceSessions', 'sessionId', open.sessionId, { status: 'EXPIRED' });
    });
    return { active: false, session: null, records: [] };
  }

  var records = [];
  if (ctx.role === ROLES.ADMIN || ctx.role === ROLES.VIEWER) {
    records = readAllRecords_('Attendance')
      .filter(function (a) { return String(a.sessionId) === String(open.sessionId); })
      .sort(function (a, b) { return String(b.timestamp).localeCompare(String(a.timestamp)); })
      .map(function (a) {
        return {
          attendanceId: String(a.attendanceId),
          studentId: String(a.studentId),
          rollNumber: unsanitizeCell_(a.rollNumber),
          studentName: unsanitizeCell_(a.studentName),
          timestamp: String(a.timestamp),
          source: String(a.source)
        };
      });
  }

  var alreadyMarked = false;
  if (ctx.role === ROLES.STUDENT) {
    alreadyMarked = readAllRecords_('Attendance').some(function (a) {
      return String(a.sessionId) === String(open.sessionId) && String(a.studentId) === ctx.userId;
    });
  }

  return {
    active: true,
    alreadyMarked: alreadyMarked,
    session: {
      sessionId: String(open.sessionId),
      title: unsanitizeCell_(open.title),
      date: String(open.date),
      expiresAt: String(open.expiresAt),
      status: String(open.status)
    },
    markedCount: records.length,
    records: records
  };
}

/**
 * Student submits scanned QR or 4-digit numeric attendance code.
 */
function markAttendanceByQr_(ctx, payload) {
  if (ctx.role !== ROLES.STUDENT) {
    throw new Error('Only students can mark attendance.');
  }

  // Tight rate limit to protect 4-digit numeric PIN against guessing
  enforceRateLimit_('qr_' + ctx.userId, 5, 120);

  var rawToken = cleanText_(payload && payload.qrToken, 20).replace(/\s+/g, '');
  var source = cleanText_(payload && payload.source, 20) === 'MANUAL' ? 'MANUAL' : 'QR_SCAN';
  if (!/^\d{4}$/.test(rawToken)) {
    throw new Error('Please enter or scan a valid 4-digit attendance code.');
  }

  var settings = getSettingsMap_();
  if (source === 'MANUAL' && settings.allowManualQrFallback === 'false') {
    throw new Error('Manual attendance entry is disabled by Admin.');
  }

  var tokenHash = sha256Hex_(rawToken);

  return withScriptLock_(function () {
    var sessions = readAllRecords_('AttendanceSessions', true);
    var matched = null;
    for (var i = sessions.length - 1; i >= 0; i--) {
      if (String(sessions[i].status) === 'OPEN' && String(sessions[i].tokenHash) === tokenHash) {
        matched = sessions[i];
        break;
      }
    }

    if (!matched) {
      throw new Error('Invalid or expired 4-digit code. Check the active code from your Admin.');
    }
    if (new Date(matched.expiresAt).getTime() < Date.now()) {
      updateRecordById_('AttendanceSessions', 'sessionId', matched.sessionId, { status: 'EXPIRED' });
      throw new Error('This attendance code has expired.');
    }

    var attendance = readAllRecords_('Attendance', true);
    var duplicate = attendance.some(function (a) {
      return String(a.sessionId) === String(matched.sessionId) && String(a.studentId) === ctx.userId;
    });
    if (duplicate) {
      return {
        alreadyMarked: true,
        message: 'Your attendance for this session is already recorded.',
        date: String(matched.date)
      };
    }

    var attendanceId = generateId_('mrk');
    var now = nowIso_();

    appendRecord_('Attendance', {
      attendanceId: attendanceId,
      sessionId: matched.sessionId,
      studentId: ctx.userId,
      rollNumber: ctx.rollNumber,
      studentName: ctx.fullName,
      date: matched.date,
      timestamp: now,
      status: 'PRESENT',
      source: source
    });

    createNotification_(ROLES.ADMIN, '', 'ATTENDANCE_SCAN',
      ctx.fullName + ' (' + ctx.rollNumber + ') marked present for ' + unsanitizeCell_(matched.title));

    return {
      alreadyMarked: false,
      attendanceId: attendanceId,
      message: 'Attendance marked successfully!',
      date: String(matched.date),
      timestamp: now
    };
  });
}
