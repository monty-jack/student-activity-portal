import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { callApi } from '../api';

export default function AttendancePage({ token, initialSession, activePin, setActivePin, notify, onSessionChange }) {
  const [title, setTitle] = useState('');
  const [ttl, setTtl] = useState(10);
  const [sessionData, setSessionData] = useState(initialSession || null);
  const [qrImg, setQrImg] = useState('');
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    if (initialSession) setSessionData(initialSession);
  }, [initialSession]);

  const loadSession = () => {
    callApi('apiGetActiveAttendanceSession', token)
      .then((d) => setSessionData(d))
      .catch((e) => notify(e.message, 'error'));
  };

  useEffect(() => {
    if (!initialSession) loadSession();
    const id = window.setInterval(loadSession, 12000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!activePin) { setQrImg(''); return; }
    QRCode.toDataURL(activePin, { width: 240, margin: 2, errorCorrectionLevel: 'M' }).then(setQrImg).catch(() => {});
  }, [activePin]);

  const handleStart = (e) => {
    e.preventDefault();
    setStarting(true);
    callApi('apiStartAttendanceSession', token, { title: title.trim(), ttlMinutes: Number(ttl) || 10 })
      .then((res) => {
        setActivePin(res.qrToken);
        notify(`Session started! 4-digit PIN: ${res.qrToken}`, 'success');
        loadSession();
        onSessionChange();
      })
      .catch((e) => notify(e.message, 'error'))
      .finally(() => setStarting(false));
  };

  const handleClose = () => {
    if (!window.confirm('Close this attendance session now?')) return;
    callApi('apiCloseAttendanceSession', token, { sessionId: sessionData.session.sessionId })
      .then(() => {
        setActivePin('');
        notify('Attendance session closed.', 'info');
        loadSession();
        onSessionChange();
      })
      .catch((e) => notify(e.message, 'error'));
  };

  return (
    <>
      <div className="skeuo-card">
        <h3 style={{ marginTop: 0 }}>Start Attendance Terminal (QR + 4-Digit PIN)</h3>
        <form onSubmit={handleStart} className="form-grid">
          <div className="field"><label>Session Title</label><input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Morning Lecture" /></div>
          <div className="field"><label>Validity (Minutes)</label><input type="number" min="1" max="120" value={ttl} onChange={(e) => setTtl(e.target.value)} /></div>
          <div style={{ display: 'flex', alignItems: 'flex-end', marginBottom: 11 }}>
            <button type="submit" className="btn btn-primary" disabled={starting} style={{ width: '100%' }}>
              {starting ? 'Generating...' : 'Generate QR & 4-Digit PIN'}
            </button>
          </div>
        </form>
      </div>

      {!sessionData ? <div className="skeuo-card"><p className="muted">Loading session...</p></div> : !sessionData.active ? (
        <div className="skeuo-card"><p className="muted">No active attendance session.</p></div>
      ) : (
        <div className="skeuo-card">
          <div className="flex-between" style={{ marginBottom: 14 }}>
            <div>
              <h3 style={{ margin: 0 }}>{sessionData.session.title}</h3>
              <span className="muted">Expires: {new Date(sessionData.session.expiresAt).toLocaleTimeString()} • Present: <strong>{sessionData.markedCount}</strong></span>
            </div>
            <div className="flex-gap">
              <button type="button" className="btn btn-soft btn-sm" onClick={loadSession}>Refresh</button>
              <button type="button" className="btn btn-danger btn-sm" onClick={handleClose}>Close Session</button>
            </div>
          </div>

          {activePin ? (
            <div className="skeuo-bezel">
              <div className="qr-box">
                {qrImg && <img src={qrImg} alt="Attendance QR Code" width="240" height="240" />}
              </div>
              <div style={{ color: '#94a3b8', fontSize: '0.78rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                4-Digit Attendance PIN
              </div>
              <div className="skeuo-led">{activePin}</div>
            </div>
          ) : (
            <p className="muted">PIN is stored hashed on the server. Start a new session to display a fresh QR & 4-digit PIN.</p>
          )}

          <h4 style={{ margin: '18px 0 8px' }}>Live Check-Ins ({sessionData.records.length})</h4>
          {sessionData.records.length === 0 ? <p className="muted">Waiting for students...</p> : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Roll No</th><th>Student Name</th><th>Time</th><th>Method</th></tr></thead>
                <tbody>
                  {sessionData.records.map((r) => (
                    <tr key={r.attendanceId}>
                      <td className="mono">{r.rollNumber}</td>
                      <td>{r.studentName}</td>
                      <td>{new Date(r.timestamp).toLocaleTimeString()}</td>
                      <td>{r.source}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </>
  );
}
