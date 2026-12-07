/**
 * Config.gs — Central configuration, schema definitions, and Script Properties loader.
 * Paste this into a file named: Config.gs
 */

const APP_CONFIG = {
  APP_NAME: 'Student Activity Portal',
  TIMEZONE: 'Asia/Kolkata',
  SESSION_TTL_HOURS: 8,
  PBKDF2_ITERATIONS: 10000,
  MAX_LOGIN_ATTEMPTS: 6,
  RATE_LIMIT_WINDOW_SEC: 300,
  DEFAULT_QR_TTL_MINUTES: 10,
  MAX_PAGE_SIZE: 100
};

const ROLES = {
  ADMIN: 'ADMIN',
  VIEWER: 'VIEWER',
  STUDENT: 'STUDENT'
};

const ACCOUNT_STATUS = {
  ACTIVE: 'ACTIVE',
  DISABLED: 'DISABLED'
};

const SHEET_SCHEMAS = {
  Users: [
    'userId', 'role', 'rollNumber', 'fullName', 'whatsapp',
    'passwordHash', 'salt', 'status', 'mustChangePassword', 'createdAt', 'updatedAt'
  ],
  Sessions: [
    'sessionId', 'userId', 'tokenHash', 'createdAt', 'expiresAt', 'revoked'
  ],
  AttendanceSessions: [
    'sessionId', 'date', 'title', 'tokenHash', 'expiresAt', 'status', 'createdBy', 'createdAt'
  ],
  Attendance: [
    'attendanceId', 'sessionId', 'studentId', 'rollNumber', 'studentName',
    'date', 'timestamp', 'status', 'source'
  ],
  Quizzes: [
    'quizId', 'title', 'instructions', 'status', 'startTime', 'endTime',
    'durationMinutes', 'marksPerQuestion', 'negativeMarks',
    'showImmediateFeedback', 'allowRetake', 'createdBy', 'createdAt', 'updatedAt'
  ],
  Questions: [
    'questionId', 'quizId', 'questionText', 'optionsJson', 'correctOption', 'marks', 'sortOrder'
  ],
  QuizSubmissions: [
    'submissionId', 'quizId', 'studentId', 'rollNumber', 'studentName',
    'submittedAt', 'status', 'score', 'maxScore', 'idempotencyKey'
  ],
  QuizAnswers: [
    'answerId', 'submissionId', 'questionId', 'selectedOption', 'isCorrect', 'awardedMarks'
  ],
  Notifications: [
    'notificationId', 'recipientRole', 'recipientUserId', 'type', 'message', 'createdAt', 'isRead'
  ],
  AuditLogs: [
    'logId', 'actorId', 'actorRole', 'action', 'targetType', 'targetId', 'timestamp', 'metadataJson'
  ],
  Settings: [
    'key', 'value', 'updatedAt'
  ]
};

/**
 * Reads the Spreadsheet ID from Script Properties (never hardcoded in frontend).
 */
function getSpreadsheetId_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('SPREADSHEET_ID');
  if (!id) {
    throw new Error('SPREADSHEET_ID is not set in Project Settings > Script Properties.');
  }
  return id.trim();
}

function getSpreadsheet_() {
  return SpreadsheetApp.openById(getSpreadsheetId_());
}

function getAppTimezone_() {
  const props = PropertiesService.getScriptProperties();
  return props.getProperty('APP_TIMEZONE') || APP_CONFIG.TIMEZONE;
}

function nowIso_() {
  return new Date().toISOString();
}

function todayDateStr_() {
  return Utilities.formatDate(new Date(), getAppTimezone_(), 'yyyy-MM-dd');
}

function generateId_(prefix) {
  return prefix + '_' + Utilities.getUuid().replace(/-/g, '').substring(0, 16);
}
