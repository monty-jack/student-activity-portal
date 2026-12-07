/**
 * Reports.gs — Fast cached dashboards, on-demand Audit Logs,
 * attendance reports, and settings management.
 * Paste into: Reports.gs
 */

function getDashboardData_(ctx) {
  if (ctx.role === ROLES.STUDENT) {
    var detail = getStudentDetail_(ctx, { studentId: ctx.userId });
    var activeAtt = getActiveAttendanceSession_(ctx);
    var quizzes = listQuizzes_(ctx);
    return {
      role: ROLES.STUDENT,
      profile: detail.profile,
      attendanceSummary: detail.attendanceSummary,
      attendanceHistory: detail.attendanceHistory.slice(0, 20),
      quizHistory: detail.quizHistory.slice(0, 20),
      activeAttendance: activeAtt,
      liveQuizzes: quizzes.filter(function (q) { return q.status === 'LIVE'; })
    };
  }

  // Serve cached Admin/Viewer dashboard for 45 seconds (auto-cleared on any write)
  var cacheKey = 'dash_' + ctx.role;
  var cache = CacheService.getScriptCache();
  var cached = cache.get(cacheKey);
  if (cached) {
    try { return JSON.parse(cached); } catch (e) {}
  }

  var users = readAllRecords_('Users');
  var students = users.filter(function (u) { return String(u.role) === ROLES.STUDENT; });
  var activeStudents = students.filter(function (u) { return String(u.status) === ACCOUNT_STATUS.ACTIVE; });

  var today = todayDateStr_();
  var attendance = readAllRecords_('Attendance');
  var todayAttendance = attendance.filter(function (a) { return String(a.date) === today; });
  var todayPct = activeStudents.length > 0 ? Math.round((todayAttendance.length / activeStudents.length) * 100) : 0;

  var quizzes = readAllRecords_('Quizzes');
  var submissions = readAllRecords_('QuizSubmissions');
  var activeAtt = getActiveAttendanceSession_(ctx);
  var notifications = getNotifications_(ctx);

  var dateCounts = {};
  attendance.forEach(function (a) {
    var d = String(a.date);
    dateCounts[d] = (dateCounts[d] || 0) + 1;
  });
  var trend = Object.keys(dateCounts).sort().slice(-7).map(function (d) {
    return { date: d, count: dateCounts[d] };
  });

  var payload = {
    role: ctx.role,
    kpis: {
      totalStudents: students.length,
      activeStudents: activeStudents.length,
      todayAttendance: todayAttendance.length,
      todayAttendancePct: Math.min(100, todayPct),
      totalQuizzes: quizzes.length,
      liveQuizzes: quizzes.filter(function (q) { return String(q.status) === 'LIVE'; }).length,
      totalSubmissions: submissions.length
    },
    attendanceTrend: trend,
    activeAttendance: activeAtt,
    notifications: notifications.slice(0, 8),
    settings: ctx.role === ROLES.ADMIN ? getSettingsMap_() : {}
  };

  try { cache.put(cacheKey, JSON.stringify(payload), 45); } catch (e) {}
  return payload;
}

function getAuditLogs_(ctx) {
  if (ctx.role !== ROLES.ADMIN) throw new Error('FORBIDDEN');
  var logs = readAllRecords_('AuditLogs')
    .sort(function (a, b) { return String(b.timestamp).localeCompare(String(a.timestamp)); })
    .slice(0, 60)
    .map(function (l) {
      return {
        logId: String(l.logId),
        actorRole: String(l.actorRole),
        action: String(l.action),
        targetType: String(l.targetType),
        targetId: String(l.targetId),
        timestamp: String(l.timestamp)
      };
    });
  return { logs: logs };
}

function getAttendanceReport_(ctx, payload) {
  if (ctx.role !== ROLES.ADMIN && ctx.role !== ROLES.VIEWER) throw new Error('FORBIDDEN');
  var fromDate = cleanText_(payload && payload.fromDate, 20);
  var toDate = cleanText_(payload && payload.toDate, 20);
  var settings = getSettingsMap_();
  var canSeeNames = ctx.role === ROLES.ADMIN || settings.viewerCanSeeStudentNames !== 'false';

  var rows = readAllRecords_('Attendance').filter(function (a) {
    var d = String(a.date);
    if (fromDate && d < fromDate) return false;
    if (toDate && d > toDate) return false;
    return true;
  }).sort(function (a, b) {
    return String(b.timestamp).localeCompare(String(a.timestamp));
  }).map(function (a) {
    return {
      date: String(a.date),
      rollNumber: unsanitizeCell_(a.rollNumber),
      studentName: canSeeNames ? unsanitizeCell_(a.studentName) : 'Student #' + unsanitizeCell_(a.rollNumber),
      status: String(a.status),
      source: String(a.source),
      timestamp: String(a.timestamp)
    };
  });

  return { rows: rows, total: rows.length };
}

function updateSettings_(ctx, payload) {
  if (ctx.role !== ROLES.ADMIN) throw new Error('FORBIDDEN');
  var allowedKeys = ['viewerCanSeeStudentNames', 'viewerCanSeeWhatsapp', 'allowManualQrFallback'];
  var updates = payload || {};

  return withScriptLock_(function () {
    var existing = readAllRecords_('Settings', true);
    var existingMap = {};
    existing.forEach(function (r) { existingMap[String(r.key)] = true; });

    allowedKeys.forEach(function (k) {
      if (updates.hasOwnProperty(k)) {
        var val = updates[k] ? 'true' : 'false';
        if (existingMap[k]) updateRecordById_('Settings', 'key', k, { value: val, updatedAt: nowIso_() });
        else appendRecord_('Settings', { key: k, value: val, updatedAt: nowIso_() });
      }
    });

    writeAuditLog_(ctx.userId, ctx.role, 'SETTINGS_UPDATED', 'Settings', 'APP', updates);
    return getSettingsMap_();
  });
}
