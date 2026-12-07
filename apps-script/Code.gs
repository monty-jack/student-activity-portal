/**
 * Code.gs — Web App entry point (doGet) + combined apiBootstrap for 1-call fast startup.
 * Paste into: Code.gs
 */

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle(APP_CONFIG.APP_NAME)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}

function runSafe_(fn) {
  try {
    return ok_(fn());
  } catch (err) {
    var msg = err && err.message ? err.message : 'Request failed.';
    var code = 'ERROR';
    if (msg.indexOf('UNAUTHORIZED') === 0) code = 'UNAUTHORIZED';
    else if (msg.indexOf('FORBIDDEN') === 0) code = 'FORBIDDEN';
    return fail_(msg.replace(/^(UNAUTHORIZED|FORBIDDEN):\s*/, ''), code);
  }
}

/* ==================== FAST SINGLE-CALL BOOTSTRAP ==================== */

function apiBootstrap(token) {
  return runSafe_(function () {
    var ctx = requireAuth_(token, [ROLES.ADMIN, ROLES.VIEWER, ROLES.STUDENT]);
    return { user: ctx, dashboard: getDashboardData_(ctx) };
  });
}

/* ==================== AUTH ==================== */

function apiLogin(payload) {
  return runSafe_(function () {
    var res = loginUser_(payload);
    var ctx = {
      userId: res.user.userId,
      role: res.user.role,
      rollNumber: res.user.rollNumber,
      fullName: res.user.fullName
    };
    res.dashboard = getDashboardData_(ctx);
    return res;
  });
}

function apiLogout(token) {
  return runSafe_(function () { return logoutUser_(token); });
}

function apiGetSession(token) {
  return runSafe_(function () {
    var ctx = requireAuth_(token, [ROLES.ADMIN, ROLES.VIEWER, ROLES.STUDENT]);
    return { user: ctx };
  });
}

function apiChangeOwnPassword(token, payload) {
  return runSafe_(function () {
    var ctx = requireAuth_(token, [ROLES.ADMIN, ROLES.VIEWER, ROLES.STUDENT]);
    return changeOwnPassword_(ctx, payload);
  });
}

/* ==================== DASHBOARD, AUDIT & REPORTS ==================== */

function apiGetDashboard(token) {
  return runSafe_(function () {
    var ctx = requireAuth_(token, [ROLES.ADMIN, ROLES.VIEWER, ROLES.STUDENT]);
    return getDashboardData_(ctx);
  });
}

function apiGetAuditLogs(token) {
  return runSafe_(function () {
    var ctx = requireAuth_(token, [ROLES.ADMIN]);
    return getAuditLogs_(ctx);
  });
}

function apiGetAttendanceReport(token, payload) {
  return runSafe_(function () {
    var ctx = requireAuth_(token, [ROLES.ADMIN, ROLES.VIEWER]);
    return getAttendanceReport_(ctx, payload);
  });
}

function apiUpdateSettings(token, payload) {
  return runSafe_(function () {
    var ctx = requireAuth_(token, [ROLES.ADMIN]);
    return updateSettings_(ctx, payload);
  });
}

/* ==================== STUDENTS & ACCOUNTS ==================== */

function apiCreateAccount(token, payload) {
  return runSafe_(function () {
    var ctx = requireAuth_(token, [ROLES.ADMIN]);
    return createAccount_(ctx, payload);
  });
}

function apiUpdateStudent(token, payload) {
  return runSafe_(function () {
    var ctx = requireAuth_(token, [ROLES.ADMIN]);
    return updateStudent_(ctx, payload);
  });
}

function apiResetUserPassword(token, payload) {
  return runSafe_(function () {
    var ctx = requireAuth_(token, [ROLES.ADMIN]);
    return resetUserPassword_(ctx, payload);
  });
}

function apiListUsers(token, payload) {
  return runSafe_(function () {
    var ctx = requireAuth_(token, [ROLES.ADMIN, ROLES.VIEWER]);
    return listUsers_(ctx, payload);
  });
}

function apiGetStudentDetail(token, payload) {
  return runSafe_(function () {
    var ctx = requireAuth_(token, [ROLES.ADMIN, ROLES.VIEWER, ROLES.STUDENT]);
    return getStudentDetail_(ctx, payload);
  });
}

/* ==================== QR & 4-DIGIT ATTENDANCE ==================== */

function apiStartAttendanceSession(token, payload) {
  return runSafe_(function () {
    var ctx = requireAuth_(token, [ROLES.ADMIN]);
    return startAttendanceSession_(ctx, payload);
  });
}

function apiCloseAttendanceSession(token, payload) {
  return runSafe_(function () {
    var ctx = requireAuth_(token, [ROLES.ADMIN]);
    return closeAttendanceSession_(ctx, payload);
  });
}

function apiGetActiveAttendanceSession(token) {
  return runSafe_(function () {
    var ctx = requireAuth_(token, [ROLES.ADMIN, ROLES.VIEWER, ROLES.STUDENT]);
    return getActiveAttendanceSession_(ctx);
  });
}

function apiMarkAttendanceByQr(token, payload) {
  return runSafe_(function () {
    var ctx = requireAuth_(token, [ROLES.STUDENT]);
    return markAttendanceByQr_(ctx, payload);
  });
}

/* ==================== LIVE QUIZZES ==================== */

function apiCreateQuizDraft(token, payload) {
  return runSafe_(function () {
    var ctx = requireAuth_(token, [ROLES.ADMIN]);
    return createQuizDraft_(ctx, payload);
  });
}

function apiAddQuizQuestions(token, payload) {
  return runSafe_(function () {
    var ctx = requireAuth_(token, [ROLES.ADMIN]);
    return addQuizQuestions_(ctx, payload);
  });
}

function apiUpdateQuizStatus(token, payload) {
  return runSafe_(function () {
    var ctx = requireAuth_(token, [ROLES.ADMIN]);
    return updateQuizStatus_(ctx, payload);
  });
}

function apiListQuizzes(token) {
  return runSafe_(function () {
    var ctx = requireAuth_(token, [ROLES.ADMIN, ROLES.VIEWER, ROLES.STUDENT]);
    return listQuizzes_(ctx);
  });
}

function apiGetQuizForAttempt(token, payload) {
  return runSafe_(function () {
    var ctx = requireAuth_(token, [ROLES.ADMIN, ROLES.STUDENT]);
    return getQuizForAttempt_(ctx, payload);
  });
}

function apiSubmitQuiz(token, payload) {
  return runSafe_(function () {
    var ctx = requireAuth_(token, [ROLES.STUDENT]);
    return submitQuiz_(ctx, payload);
  });
}

function apiGetQuizSubmissions(token, payload) {
  return runSafe_(function () {
    var ctx = requireAuth_(token, [ROLES.ADMIN, ROLES.VIEWER]);
    return getQuizSubmissions_(ctx, payload);
  });
}

/* ==================== NOTIFICATIONS ==================== */

function apiGetNotifications(token) {
  return runSafe_(function () {
    var ctx = requireAuth_(token, [ROLES.ADMIN, ROLES.VIEWER, ROLES.STUDENT]);
    return getNotifications_(ctx);
  });
}

function apiMarkNotificationRead(token, payload) {
  return runSafe_(function () {
    var ctx = requireAuth_(token, [ROLES.ADMIN, ROLES.VIEWER, ROLES.STUDENT]);
    return markNotificationRead_(ctx, payload);
  });
}
