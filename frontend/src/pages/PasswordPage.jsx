import React, { useState } from 'react';
import { callApi } from '../api';

export default function PasswordPage({ token, notify, onDone }) {
  const [oldPw, setOldPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confPw, setConfPw] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = (e) => {
    e.preventDefault();
    if (newPw !== confPw) {
      notify('New passwords do not match.', 'error');
      return;
    }
    setSaving(true);
    callApi('apiChangeOwnPassword', token, { currentPassword: oldPw, newPassword: newPw })
      .then(() => { notify('Password updated!', 'success'); onDone(); })
      .catch((err) => notify(err.message, 'error'))
      .finally(() => setSaving(false));
  };

  return (
    <div className="glass-card" style={{ maxWidth: 460 }}>
      <div className="kpi-label">Account Security</div>
      <h3 style={{ margin: '2px 0 12px' }}>Change Your Password</h3>
      <form onSubmit={submit}>
        <div className="field"><label>Current Password</label><input type="password" value={oldPw} onChange={(e) => setOldPw(e.target.value)} required /></div>
        <div className="field"><label>New Password (min 8 chars)</label><input type="password" minLength={8} value={newPw} onChange={(e) => setNewPw(e.target.value)} required /></div>
        <div className="field"><label>Confirm New Password</label><input type="password" minLength={8} value={confPw} onChange={(e) => setConfPw(e.target.value)} required /></div>
        <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Updating...' : 'Update Password'}</button>
      </form>
    </div>
  );
}
