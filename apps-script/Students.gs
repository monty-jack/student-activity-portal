/**
 * Students.gs — Student & Viewer account management (Admin-only writes),
 * pagination, search, password resets, and privacy-filtered views.
 * Paste this into a file named: Students.gs
 */

function generateTempPassword_() {
  var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$';
  var out = '';
  var seed = Utilities.getUuid().replace(/-/g, '') + String(Date.now());
  for (var i = 0; i < 10; i++) {
    var idx = parseInt(seed.substr((i * 2) % (seed.length - 2), 2), 16) % chars.length;
    out += chars.charAt(idx);
  }
  return out;
}

function createAccount_(ctx, payload) {
  if (ctx.role !== ROLES.ADMIN) throw new Error('FORBIDDEN');

  var role = String((payload && payload.role) || ROLES.STUDENT).toUpperCase();
  if (role !== ROLES.STUDENT && role !== ROLES.VIEWER) {
    throw new Error('Role must be STUDENT or VIEWER.');
  }

  var fullName = cleanText_(payload.fullName, 100);
  var rollNumber = cleanText_(payload.rollNumber, 40).toUpperCase();
  var whatsapp = cleanText_(payload.whatsapp, 25);

  if (!fullName || fullName.length < 2) throw new Error('Full name is required.');
  if (!rollNumber || !/^[A-Z0-9\-_]{2,40}$/.test(rollNumber)) {
    throw new Error('Roll Number / Login ID must be 2-40 characters (letters, numbers, - or _).');
  }
  if (role === ROLES.STUDENT && whatsapp && !/^[0-9+\-\s]{7,20}$/.test(whatsapp)) {
    throw new Error('WhatsApp number format is invalid.');
  }

  var tempPassword = payload.initialPassword ? String(payload.initialPassword) : generateTempPassword_();
  validatePasswordStrength_(tempPassword);

  return withScriptLock_(function () {
    var users = readAllRecords_('Users');
    var dup = users.some(function (u) {
      return String(u.rollNumber).toUpperCase() === rollNumber;
    });
    if (dup) throw new Error('A user with Roll Number / ID "' + rollNumber + '" already exists.');

    var userId = generateId_(role === ROLES.STUDENT ? 'stu' : 'vwr');
    var salt = generateSalt_();
    var hash = pbkdf2Hash_(tempPassword, salt);
    var now = nowIso_();

    appendRecord_('Users', {
      userId: userId,
      role: role,
      rollNumber: rollNumber,
      fullName: fullName,
      whatsapp: role === ROLES.STUDENT ? whatsapp : '',
      passwordHash: hash,
      salt: salt,
      status: ACCOUNT_STATUS.ACTIVE,
      mustChangePassword: 'true',
      createdAt: now,
      updatedAt: now
    });

    writeAuditLog_(ctx.userId, ctx.role, 'ACCOUNT_CREATED', 'User', userId, { role: role, rollNumber: rollNumber });

    return {
      userId: userId,
      role: role,
      rollNumber: rollNumber,
      fullName: fullName,
      whatsapp: role === ROLES.STUDENT ? whatsapp : '',
      status: ACCOUNT_STATUS.ACTIVE,
      temporaryPassword: tempPassword
    };
  });
}

function updateStudent_(ctx, payload) {
  if (ctx.role !== ROLES.ADMIN) throw new Error('FORBIDDEN');

  var userId = cleanText_(payload && payload.userId, 50);
  var fullName = cleanText_(payload && payload.fullName, 100);
  var whatsapp = cleanText_(payload && payload.whatsapp, 25);
  var status = cleanText_(payload && payload.status, 20).toUpperCase();

  if (!userId) throw new Error('userId is required.');
  if (!fullName || fullName.length < 2) throw new Error('Full name is required.');
  if (status && status !== ACCOUNT_STATUS.ACTIVE && status !== ACCOUNT_STATUS.DISABLED) {
    throw new Error('Invalid account status.');
  }

  return withScriptLock_(function () {
    var users = readAllRecords_('Users');
    var target = users.filter(function (u) { return String(u.userId) === userId; })[0];
    if (!target) throw new Error('User not found.');
    if (String(target.role) === ROLES.ADMIN && userId !== ctx.userId) {
      throw new Error('Cannot modify another Admin account here.');
    }

    var updates = {
      fullName: fullName,
      whatsapp: whatsapp,
      updatedAt: nowIso_()
    };
    if (status) updates.status = status;

    updateRecordById_('Users', 'userId', userId, updates);

    // If disabled, revoke active sessions
    if (status === ACCOUNT_STATUS.DISABLED) {
      var sessions = readAllRecords_('Sessions');
      sessions.forEach(function (s) {
        if (String(s.userId) === userId && String(s.revoked) !== 'true') {
          updateRecordById_('Sessions', 'sessionId', s.sessionId, { revoked: 'true' });
        }
      });
    }

    writeAuditLog_(ctx.userId, ctx.role, 'ACCOUNT_UPDATED', 'User', userId, { status: status || target.status });
    return { updated: true, userId: userId };
  });
}

function resetUserPassword_(ctx, payload) {
  if (ctx.role !== ROLES.ADMIN) throw new Error('FORBIDDEN');
  enforceRateLimit_('admin_reset_' + ctx.userId, 20, 300);

  var userId = cleanText_(payload && payload.userId, 50);
  if (!userId) throw new Error('userId is required.');

  var newTempPassword = payload.newPassword ? String(payload.newPassword) : generateTempPassword_();
  validatePasswordStrength_(newTempPassword);

  return withScriptLock_(function () {
    var users = readAllRecords_('Users');
    var target = users.filter(function (u) { return String(u.userId) === userId; })[0];
    if (!target) throw new Error('User not found.');

    var salt = generateSalt_();
    var hash = pbkdf2Hash_(newTempPassword, salt);

    updateRecordById_('Users', 'userId', userId, {
      passwordHash: hash,
      salt: salt,
      mustChangePassword: 'true',
      updatedAt: nowIso_()
    });

    // Revoke existing sessions
    var sessions = readAllRecords_('Sessions');
    sessions.forEach(function (s) {
      if (String(s.userId) === userId && String(s.revoked) !== 'true') {
        updateRecordById_('Sessions', 'sessionId', s.sessionId, { revoked: 'true' });
      }
    });

    writeAuditLog_(ctx.userId, ctx.role, 'PASSWORD_RESET', 'User', userId, { rollNumber: unsanitizeCell_(target.rollNumber) });
    return {
      userId: userId,
      rollNumber: unsanitizeCell_(target.rollNumber),
      temporaryPassword: newTempPassword
    };
  });
}

function listUsers_(ctx, payload) {
  if (ctx.role !== ROLES.ADMIN && ctx.role !== ROLES.VIEWER) {
    throw new Error('FORBIDDEN');
  }

  var settings = getSettingsMap_();
  var roleFilter = cleanText_(payload && payload.role, 20).toUpperCase() || ROLES.STUDENT;
  if (ctx.role === ROLES.VIEWER) {
    roleFilter = ROLES.STUDENT;
  }

  var search = cleanText_(payload && payload.search, 80).toLowerCase();
  var statusFilter = cleanText_(payload && payload.status, 20).toUpperCase();
  var page = Math.max(1, parseInt((payload && payload.page) || 1, 10));
  var pageSize = Math.min(APP_CONFIG.MAX_PAGE_SIZE, Math.max(5, parseInt((payload && payload.pageSize) || 20, 10)));

  var users = readAllRecords_('Users').filter(function (u) {
    if (String(u.role) !== roleFilter) return false;
    if (statusFilter && String(u.status) !== statusFilter) return false;
    if (search) {
      var hay = (unsanitizeCell_(u.fullName) + ' ' + unsanitizeCell_(u.rollNumber) + ' ' + String(u.userId)).toLowerCase();
      if (hay.indexOf(search) === -1) return false;
    }
    return true;
  });

  var total = users.length;
  var start = (page - 1) * pageSize;
  var slice = users.slice(start, start + pageSize);

  var canSeeNames = ctx.role === ROLES.ADMIN || settings.viewerCanSeeStudentNames !== 'false';
  var canSeeWhatsapp = ctx.role === ROLES.ADMIN || settings.viewerCanSeeWhatsapp === 'true';

  var items = slice.map(function (u) {
    return {
      userId: String(u.userId),
      role: String(u.role),
      rollNumber: unsanitizeCell_(u.rollNumber),
      fullName: canSeeNames ? unsanitizeCell_(u.fullName) : 'Student #' + unsanitizeCell_(u.rollNumber),
      whatsapp: canSeeWhatsapp ? unsanitizeCell_(u.whatsapp) : '',
      status: String(u.status),
      createdAt: String(u.createdAt)
    };
  });

  return {
    items: items,
    total: total,
    page: page,
    pageSize: pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize))
  };
}

function getStudentDetail_(ctx, payload) {
  var targetId = ctx.role === ROLES.STUDENT ? ctx.userId : cleanText_(payload && payload.studentId, 50);
  if (!targetId) throw new Error('studentId is required.');

  // Students can strictly view ONLY their own profile
  if (ctx.role === ROLES.STUDENT && targetId !== ctx.userId) {
    throw new Error('FORBIDDEN: Cannot access another student record.');
  }

  var users = readAllRecords_('Users');
  var student = users.filter(function (u) { return String(u.userId) === targetId; })[0];
  if (!student) throw new Error('Student not found.');

  var settings = getSettingsMap_();
  var canSeeWhatsapp = ctx.role === ROLES.ADMIN || (ctx.role === ROLES.VIEWER && settings.viewerCanSeeWhatsapp === 'true');

  var attendance = readAllRecords_('Attendance')
    .filter(function (a) { return String(a.studentId) === targetId; })
    .sort(function (a, b) { return String(b.timestamp).localeCompare(String(a.timestamp)); })
    .map(function (a) {
      return {
        attendanceId: String(a.attendanceId),
        sessionId: String(a.sessionId),
        date: String(a.date),
        timestamp: String(a.timestamp),
        status: String(a.status),
        source: String(a.source)
      };
    });

  var allSessions = readAllRecords_('AttendanceSessions');
  var totalMarkedDays = allSessions.length;
  var presentDays = attendance.length;
  var attendancePct = totalMarkedDays > 0 ? Math.round((presentDays / totalMarkedDays) * 100) : 0;

  var quizzesById = {};
  readAllRecords_('Quizzes').forEach(function (q) { quizzesById[String(q.quizId)] = q; });

  var submissions = readAllRecords_('QuizSubmissions')
    .filter(function (s) { return String(s.studentId) === targetId; })
    .sort(function (a, b) { return String(b.submittedAt).localeCompare(String(a.submittedAt)); })
    .map(function (s) {
      var q = quizzesById[String(s.quizId)];
      return {
        submissionId: String(s.submissionId),
        quizId: String(s.quizId),
        quizTitle: q ? unsanitizeCell_(q.title) : 'Quiz',
        submittedAt: String(s.submittedAt),
        score: Number(s.score || 0),
        maxScore: Number(s.maxScore || 0),
        status: String(s.status)
      };
    });

  return {
    profile: {
      userId: String(student.userId),
      rollNumber: unsanitizeCell_(student.rollNumber),
      fullName: unsanitizeCell_(student.fullName),
      whatsapp: canSeeWhatsapp ? unsanitizeCell_(student.whatsapp) : '',
      status: String(student.status)
    },
    attendanceSummary: {
      presentDays: presentDays,
      totalSessions: totalMarkedDays,
      percentage: Math.min(100, attendancePct)
    },
    attendanceHistory: attendance,
    quizHistory: submissions
  };
}
