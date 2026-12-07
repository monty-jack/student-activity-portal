import React, { useEffect, useState } from 'react';
import { callApi, getCached, setCached } from '../api';

export default function StudentsPage({ token, role, notify, openModal }) {
  const isAdmin = role === 'ADMIN';
  const [data, setData] = useState(() => getCached('students_1_') || null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [form, setForm] = useState({ role: 'STUDENT', fullName: '', rollNumber: '', whatsapp: '' });
  const [saving, setSaving] = useState(false);

  const load = (p = page, q = search) => {
    const key = `students_${p}_${q}`;
    const hit = getCached(key);
    if (hit) setData(hit);
    callApi('apiListUsers', token, { role: 'STUDENT', page: p, pageSize: 20, search: q })
      .then((res) => { setCached(key, res); setData(res); })
      .catch((e) => notify(e.message, 'error'));
  };

  useEffect(() => { load(1, ''); }, []);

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
              <div className="card-inset mono">
                <div><strong>ID:</strong> {c.userId}</div>
                <div><strong>Roll/Login:</strong> {c.rollNumber}</div>
                <div><strong>Password:</strong> {c.temporaryPassword}</div>
              </div>
            </div>
          )
        });
        load(1, '');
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
            <p><strong>ID:</strong> <span className="mono">{d.profile.userId}</span> • <strong>Attendance:</strong> {d.attendanceSummary.percentage}% ({d.attendanceSummary.presentDays}/{d.attendanceSummary.totalSessions})</p>
            <h4>Quiz History</h4>
            {d.quizHistory.length === 0 ? <p className="muted">No quizzes attempted.</p> :
              d.quizHistory.map((q) => (
                <div className="card-inset" key={q.submissionId} style={{ marginBottom: 6 }}>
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
            <div className="card-inset mono" style={{ fontSize: '1.1rem' }}>{r.temporaryPassword}</div>
          </div>
        )
      }))
      .catch((e) => notify(e.message, 'error'));
  };

  const toggleStatus = (u) => {
    const next = u.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE';
    if (!window.confirm(`Set ${u.rollNumber} status to ${next}?`)) return;
    callApi('apiUpdateStudent', token, { userId: u.userId, fullName: u.fullName, whatsapp: u.whatsapp, status: next })
      .then(() => { notify('Account updated.', 'success'); load(page, search); })
      .catch((e) => notify(e.message, 'error'));
  };

  return (
    <>
      {isAdmin && (
        <div className="card">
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

      <div className="card">
        <div className="flex-between" style={{ marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>Students ({data?.total ?? '...'})</h3>
          <div className="flex-gap">
            <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or roll..." style={{ width: 200 }} />
            <button type="button" className="btn btn-soft btn-sm" onClick={() => { setPage(1); load(1, search); }}>Search</button>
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
