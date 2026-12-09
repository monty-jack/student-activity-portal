import React, { useEffect, useState } from 'react';
import { callApi } from '../api';

export default function AuditLogsPage({ token, notify }) {
  const [logs, setLogs] = useState(null);

  const load = () => {
    setLogs(null);
    callApi('apiGetAuditLogs', token)
      .then((d) => setLogs(d.logs))
      .catch((e) => notify(e.message, 'error'));
  };

  useEffect(() => { load(); }, []);

  return (
    <div className="glass-card">
      <div className="flex-between" style={{ marginBottom: 12 }}>
        <div>
          <div className="kpi-label">Compliance</div>
          <h3 style={{ margin: '2px 0 0' }}>Security Audit Logs</h3>
        </div>
        <button type="button" className="btn btn-soft btn-sm" onClick={load}>Refresh</button>
      </div>
      {!logs ? <p className="muted">Loading audit logs...</p> : logs.length === 0 ? <p className="muted">No logs recorded yet.</p> : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Time</th><th>Role</th><th>Action</th><th>Target</th></tr></thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.logId}>
                  <td>{new Date(l.timestamp).toLocaleString()}</td>
                  <td>{l.actorRole}</td>
                  <td className="mono">{l.action}</td>
                  <td>{l.targetType} {l.targetId}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
