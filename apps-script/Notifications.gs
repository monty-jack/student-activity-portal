/**
 * Notifications.gs — Role-scoped in-app notifications.
 * Paste this into a file named: Notifications.gs
 */

function createNotification_(recipientRole, recipientUserId, type, message) {
  try {
    appendRecord_('Notifications', {
      notificationId: generateId_('ntf'),
      recipientRole: recipientRole || '',
      recipientUserId: recipientUserId || '',
      type: cleanText_(type, 40),
      message: cleanText_(message, 300),
      createdAt: nowIso_(),
      isRead: 'false'
    });
  } catch (e) {
    // Non-blocking notification failure
  }
}

function getNotifications_(ctx) {
  var rows = readAllRecords_('Notifications');
  var filtered = rows.filter(function (n) {
    if (n.recipientUserId && String(n.recipientUserId) === ctx.userId) return true;
    if (!n.recipientUserId && String(n.recipientRole) === ctx.role) return true;
    return false;
  });

  filtered.sort(function (a, b) {
    return String(b.createdAt).localeCompare(String(a.createdAt));
  });

  return filtered.slice(0, 25).map(function (n) {
    return {
      notificationId: String(n.notificationId),
      type: String(n.type),
      message: unsanitizeCell_(n.message),
      createdAt: String(n.createdAt),
      isRead: String(n.isRead) === 'true'
    };
  });
}

function markNotificationRead_(ctx, payload) {
  var id = cleanText_(payload && payload.notificationId, 60);
  if (!id) throw new Error('notificationId is required.');
  withScriptLock_(function () {
    updateRecordById_('Notifications', 'notificationId', id, { isRead: 'true' });
  });
  return { notificationId: id, isRead: true };
}
