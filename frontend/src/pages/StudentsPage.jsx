import React, { useEffect, useState } from 'react';
import { callApi } from '../api';

export default function StudentsPage({ token, role, initialData, onDataChange, onRefreshWorkspace, notify, openModal }) {
  const isAdmin = role === 'ADMIN';
  const [data, setData] = useState(initialData || null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({ role: 'STUDENT', fullName: '', rollNumber: '', whatsapp: '' });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (initialData && page === 1 && !search) {
      setData(initialData);
    }
  }, [initialData]);

  const load = (p = page, q = search) => {
    setLoading(true);
    callApi('apiListUsers', token, { role: 'STUDENT', page: p, pageSize: 20, search: q })
      .then((res) => {
        setData(res);
        if (p === 1 && !q && onDataChange) onDataChange(res);
      })
      .catch((e) => notify(e.message, 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (!initialData) load(1, '');
  }, []);

  const handleCreate = (e) => {
    e.preventDefault();
    setSaving(true);
    callApi('apiCreateAccount', token, form)
      .then((c) => {
        setForm({ role: 'STUDENT', fullName: '', rollNumber: '', whatsapp: '' });
        openModal({
          title: 'Account Created — Save Temporary Password',
          content: (
            <div>
              <p>Share privately. The temporary password will <strong>not</strong> be shown again.</p>
              <div className="neu-well mono">
                <div><strong>ID:</strong> {c.userId}</div>
                <div><strong>Roll/Login:</strong> {c.rollNumber}</div>
                <div><strong>Password:</strong> {c.temporaryPassword}</div>
              </div>
            </div>
          )
        });
        load(1, '');
        if (onRefreshWorkspace) onRefreshWorkspace();
      })
      .catch((e) => notify(e.message, 'error'))
      .finally(() => setSaving(false));
  };

  const viewDetail = (id) => {
    callApi('apiGetStudentDetail', token, { studentId: id })
      .then((d) => openModal({
        title: `${d.profile.fullName} (${d.profile.rollNumber})`,
        content: (
          <div>
            <p><strong>ID:</strong> <span className="mono">{d.profile.userId}</span> • <strong>Attendance:</strong> {d.attendanceSummary.percentage}% ({d.attendanceSummary.presentDays}/{d.attendanceSummary.totalClasses ?? d.attendanceSummary.totalSessions} classes)</p>
            <h4>Quiz History</h4>
            {d.quizHistory.length === 0 ? <p className="muted">No quizzes attempted.</p> :
              d.quizHistory.map((q) => (
                <div className="clay-pill" key={q.submissionId}>
                  {q.quizTitle} — <strong>{q.score}/{q.maxScore}</strong>
                </div>
              ))}
          </div>
        )
      }))
      .catch((e) => notify(e.message, 'error'));
  };

  const resetPw = (u) => {
    if (!window.confirm(`Reset password for ${u.rollNumber}?`)) return;
    callApi('apiResetUserPassword', token, { userId: u.userId })
      .then((r) => openModal({
        title: 'Password Reset',
        content: (
          <div>
            <p>New temporary password for <strong>{r.rollNumber}</strong>:</p>
            <div className="neu-well mono" style={{ fontSize: '1.1rem' }}>{r.temporaryPassword}</div>
          </div>
        )
      }))
      .catch((e) => notify(e.message, 'error'));
  };

  const toggleStatus = (u) => {
    const next = u.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE';
    if (!window.confirm(`Set ${u.rollNumber} status to ${next}?`)) return;
    callApi('apiUpdateStudent', token, { userId: u.userId, fullName: u.fullName, whatsapp: u.whatsapp, status: next })
      .then(() => {
        notify('Account updated.', 'success');
        load(page, search);
        if (onRefreshWorkspace) onRefreshWorkspace();
      })
      .catch((e) => notify(e.message, 'error'));
  };

  return (
    <>
      {isAdmin && (
        <div className="clay-card">
          <h3 style={{ marginTop: 0 }}>Create Student / Viewer Account</h3>
          <form onSubmit={handleCreate} className="form-grid">
            <div className="field">
              <label>Role</label>
              <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                <option value="STUDENT">Student</option>
                <option value="VIEWER">Viewer (Read-Only)</option>
              </select>
            </div>
            <div className="field"><label>Full Name</label><input type="text" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required placeholder="e.g. Priya Sharma" /></div>
            <div className="field"><label>Roll Number / Login ID</label><input type="text" value={form.rollNumber} onChange={(e) => setForm({ ...form, rollNumber: e.target.value })} required placeholder="e.g. STU101" /></div>
            <div className="field"><label>WhatsApp Number</label><input type="text" value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} placeholder="+919876543210" /></div>
            <div style={{ display: 'flex', alignItems: 'flex-end', marginBottom: 11 }}>
              <button type="submit" className="btn btn-primary" disabled={saving} style={{ width: '100%' }}>
                {saving ? 'Creating...' : 'Create Account'}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="clay-card">
        <div className="flex-between" style={{ marginBottom: 14 }}>
          <h3 style={{ margin: 0 }}>Students Directory ({data?.total ?? '...'})</h3>
          <div className="flex-gap">
            <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or roll..." className="search-input" />
            <button type="button" className="btn btn-primary btn-sm" disabled={loading} onClick={() => { setPage(1); load(1, search); }}>Search</button>
            <button type="button" className="btn btn-soft btn-sm" disabled={loading} onClick={() => load(page, search)}>{loading ? '...' : 'Refresh'}</button>
          </div>
        </div>

        {!data ? <p className="muted">Loading students...</p> : (
          <>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Roll No</th><th>Name</th><th>WhatsApp</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                  {data.items.length === 0 ? <tr><td colSpan="5" className="muted">No students found.</td></tr> :
                    data.items.map((u) => (
                      <tr key={u.userId}>
                        <td className="mono"><strong>{u.rollNumber}</strong></td>
                        <td>{u.fullName}</td>
                        <td>{u.whatsapp || '—'}</td>
                        <td><span className={`badge ${u.status === 'ACTIVE' ? 'badge-live' : 'badge-closed'}`}>{u.status}</span></td>
                        <td className="flex-gap">
                          <button type="button" className="btn btn-soft btn-sm" onClick={() => viewDetail(u.userId)}>Details</button>
                          {isAdmin && (
                            <>
                              <button type="button" className="btn btn-soft btn-sm" onClick={() => resetPw(u)}>Reset PW</button>
                              <button type="button" className="btn btn-soft btn-sm" onClick={() => toggleStatus(u)}>{u.status === 'ACTIVE' ? 'Disable' : 'Activate'}</button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            <div className="flex-between" style={{ marginTop: 12 }}>
              <span className="muted">Page {data.page} of {data.totalPages}</span>
              <div className="flex-gap">
                {data.page > 1 && <button type="button" className="btn btn-soft btn-sm" onClick={() => { setPage(data.page - 1); load(data.page - 1, search); }}>Previous</button>}
                {data.page < data.totalPages && <button type="button" className="btn btn-soft btn-sm" onClick={() => { setPage(data.page + 1); load(data.page + 1, search); }}>Next</button>}
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
