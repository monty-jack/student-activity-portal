/**
 * Auth.gs — Fast cached session validation, initial Admin bootstrap,
 * role-based authorization (deny by default), and password changes.
 * Paste this into a file named: Auth.gs
 */

function sessionCacheKey_(tokenHash) {
  return 'ses_' + String(tokenHash).substring(0, 40);
}

function clearSessionCacheForTokenHash_(tokenHash) {
  try {
    CacheService.getScriptCache().remove(sessionCacheKey_(tokenHash));
  } catch (e) {}
}

/**
 * ONE-TIME SAFE ADMIN CREATION
 */
function createInitialAdmin() {
  return withScriptLock_(function () {
    var props = PropertiesService.getScriptProperties();
    var adminId = cleanText_(props.getProperty('INITIAL_ADMIN_ROLL') || 'ADMIN01', 40).toUpperCase();
    var adminName = cleanText_(props.getProperty('INITIAL_ADMIN_NAME') || 'Portal Administrator', 80);
    var rawPassword = props.getProperty('INITIAL_ADMIN_PASSWORD');

    if (!rawPassword || rawPassword.length < 8) {
      throw new Error('Set INITIAL_ADMIN_PASSWORD (min 8 chars) in Script Properties before running createInitialAdmin().');
    }

    var users = readAllRecords_('Users', true);
    var exists = users.some(function (u) {
      return String(u.role).trim().toUpperCase() === ROLES.ADMIN &&
        unsanitizeCell_(u.rollNumber).trim().toUpperCase() === adminId;
    });
    if (exists) {
      return 'Admin account "' + adminId + '" already exists. No changes made.';
    }

    var salt = generateSalt_();
    var hash = pbkdf2Hash_(rawPassword, salt);
    var now = nowIso_();
    var userId = generateId_('usr');

    appendRecord_('Users', {
      userId: userId,
      role: ROLES.ADMIN,
      rollNumber: adminId,
      fullName: adminName,
      whatsapp: '',
      passwordHash: hash,
      salt: salt,
      status: ACCOUNT_STATUS.ACTIVE,
      mustChangePassword: 'false',
      createdAt: now,
      updatedAt: now
    });

    props.deleteProperty('INITIAL_ADMIN_PASSWORD');
    writeAuditLog_(userId, ROLES.ADMIN, 'INITIAL_ADMIN_CREATED', 'User', userId, { rollNumber: adminId });
    return 'Admin "' + adminId + '" created successfully and INITIAL_ADMIN_PASSWORD was automatically removed from Script Properties.';
  });
}

function loginUser_(payload) {
  var identifier = cleanText_(payload && payload.identifier, 60).toUpperCase();
  var password = String((payload && payload.password) || '');

  if (!identifier || !password) {
    throw new Error('Login ID and password are required.');
  }

  enforceRateLimit_('login_' + identifier, APP_CONFIG.MAX_LOGIN_ATTEMPTS, APP_CONFIG.RATE_LIMIT_WINDOW_SEC);

  var users = readAllRecords_('Users');
  var user = null;
  for (var i = 0; i < users.length; i++) {
    if (unsanitizeCell_(users[i].rollNumber).trim().toUpperCase() === identifier) {
      user = users[i];
      break;
    }
  }

  if (!user || String(user.status).trim().toUpperCase() !== ACCOUNT_STATUS.ACTIVE) {
    throw new Error('Invalid credentials or account disabled.');
  }

  var valid = verifyPassword_(password, String(user.salt), String(user.passwordHash));
  if (!valid) {
    throw new Error('Invalid credentials or account disabled.');
  }

  var rawToken = generateRandomToken_();
  var tokenHash = sha256Hex_(rawToken);
  var now = new Date();
  var expires = new Date(now.getTime() + APP_CONFIG.SESSION_TTL_HOURS * 3600 * 1000);
  var sessionId = generateId_('ses');

  withScriptLock_(function () {
    appendRecord_('Sessions', {
      sessionId: sessionId,
      userId: user.userId,
      tokenHash: tokenHash,
      createdAt: now.toISOString(),
      expiresAt: expires.toISOString(),
      revoked: 'false'
    });
  });

  var ctxObj = {
    sessionId: sessionId,
    userId: String(user.userId),
    role: String(user.role).trim().toUpperCase(),
    rollNumber: unsanitizeCell_(user.rollNumber),
    fullName: unsanitizeCell_(user.fullName),
    mustChangePassword: String(user.mustChangePassword) === 'true',
    expiresAtMs: expires.getTime()
  };

  try {
    CacheService.getScriptCache().put(sessionCacheKey_(tokenHash), JSON.stringify(ctxObj), 300);
  } catch (e) {}

  writeAuditLog_(user.userId, user.role, 'LOGIN', 'Session', sessionId, {});

  return {
    token: rawToken,
    expiresAt: expires.toISOString(),
    user: {
      userId: ctxObj.userId,
      role: ctxObj.role,
      rollNumber: ctxObj.rollNumber,
      fullName: ctxObj.fullName,
      mustChangePassword: ctxObj.mustChangePassword
    }
  };
}

/**
 * Server-side authorization guard with short 5-min CacheService acceleration.
 */
function requireAuth_(token, allowedRoles) {
  if (!token || typeof token !== 'string' || token.length < 20) {
    throw new Error('UNAUTHORIZED: Please log in to continue.');
  }

  var tokenHash = sha256Hex_(token);
  var cache = CacheService.getScriptCache();
  var cKey = sessionCacheKey_(tokenHash);
  var cachedRaw = cache.get(cKey);
  var ctx = null;

  if (cachedRaw) {
    try {
      var parsed = JSON.parse(cachedRaw);
      if (parsed && parsed.expiresAtMs > Date.now()) {
        ctx = parsed;
      }
    } catch (e) {}
  }

  if (!ctx) {
    var sessions = readAllRecords_('Sessions');
    var session = null;
    for (var i = sessions.length - 1; i >= 0; i--) {
      if (String(sessions[i].tokenHash).trim() === tokenHash) {
        session = sessions[i];
        break;
      }
    }

    if (!session || String(session.revoked).trim() === 'true') {
      throw new Error('UNAUTHORIZED: Session expired or revoked. Please log in again.');
    }

    var expMs = new Date(session.expiresAt).getTime();
    if (expMs < Date.now()) {
      throw new Error('UNAUTHORIZED: Session expired. Please log in again.');
    }

    var users = readAllRecords_('Users');
    var user = null;
    for (var j = 0; j < users.length; j++) {
      if (String(users[j].userId).trim() === String(session.userId).trim()) {
        user = users[j];
        break;
      }
    }

    if (!user || String(user.status).trim().toUpperCase() !== ACCOUNT_STATUS.ACTIVE) {
      throw new Error('UNAUTHORIZED: Account is inactive.');
    }

    ctx = {
      sessionId: String(session.sessionId),
      userId: String(user.userId),
      role: String(user.role).trim().toUpperCase(),
      rollNumber: unsanitizeCell_(user.rollNumber),
      fullName: unsanitizeCell_(user.fullName),
      mustChangePassword: String(user.mustChangePassword) === 'true',
      expiresAtMs: expMs
    };
    try {
      cache.put(cKey, JSON.stringify(ctx), 300);
    } catch (e) {}
  }

  if (allowedRoles && allowedRoles.length > 0 && allowedRoles.indexOf(ctx.role) === -1) {
    throw new Error('FORBIDDEN: You do not have permission for this action.');
  }

  return ctx;
}

function logoutUser_(token) {
  if (!token) return { loggedOut: true };
  var tokenHash = sha256Hex_(token);
  clearSessionCacheForTokenHash_(tokenHash);
  withScriptLock_(function () {
    var sessions = readAllRecords_('Sessions', true);
    for (var i = sessions.length - 1; i >= 0; i--) {
      if (String(sessions[i].tokenHash).trim() === tokenHash) {
        updateRecordById_('Sessions', 'sessionId', sessions[i].sessionId, { revoked: 'true' });
        break;
      }
    }
  });
  return { loggedOut: true };
}

function changeOwnPassword_(ctx, payload) {
  enforceRateLimit_('pw_' + ctx.userId, 5, 300);
  var currentPassword = String((payload && payload.currentPassword) || '');
  var newPassword = String((payload && payload.newPassword) || '');
  validatePasswordStrength_(newPassword);

  if (currentPassword === newPassword) {
    throw new Error('New password must be different from your current password.');
  }

  return withScriptLock_(function () {
    var users = readAllRecords_('Users', true);
    var target = users.filter(function (u) { return String(u.userId) === ctx.userId; })[0];
    if (!target) throw new Error('Account not found.');

    if (!verifyPassword_(currentPassword, String(target.salt), String(target.passwordHash))) {
      throw new Error('Current password is incorrect.');
    }

    var newSalt = generateSalt_();
    var newHash = pbkdf2Hash_(newPassword, newSalt);
    updateRecordById_('Users', 'userId', ctx.userId, {
      passwordHash: newHash,
      salt: newSalt,
      mustChangePassword: 'false',
      updatedAt: nowIso_()
    });

    writeAuditLog_(ctx.userId, ctx.role, 'PASSWORD_CHANGED', 'User', ctx.userId, {});
    return { changed: true };
  });
}
