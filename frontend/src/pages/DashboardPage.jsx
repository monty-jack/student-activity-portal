import React from 'react';

export default function DashboardPage({ data, onRefresh }) {
  if (!data) {
    return <div className="card"><p className="muted">Loading dashboard...</p></div>;
  }

  if (data.role === 'STUDENT') {
    const att = data.attendanceSummary;
    return (
      <>
        <div className="kpi-grid">
          <div className="kpi-card"><div className="kpi-label">Student ID</div><div className="kpi-value mono" style={{ fontSize: '1.05rem' }}>{data.profile.userId}</div></div>
          <div className="kpi-card"><div className="kpi-label">Attendance</div><div className="kpi-value">{att.percentage}%</div><div className="muted">{att.presentDays} / {att.totalSessions} sessions</div></div>
          <div className="kpi-card"><div className="kpi-label">Quizzes Attempted</div><div className="kpi-value">{data.quizHistory.length}</div></div>
          <div className="kpi-card"><div className="kpi-label">Live Quizzes Now</div><div className="kpi-value">{data.liveQuizzes.length}</div></div>
        </div>

        <div className="card">
          <div className="flex-between" style={{ marginBottom: 8 }}>
            <h3 style={{ margin: 0 }}>Recent Attendance</h3>
            <button type="button" className="btn btn-soft btn-sm" onClick={onRefresh}>Refresh</button>
          </div>
          {data.attendanceHistory.length === 0 ? <p className="muted">No attendance records yet.</p> : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Date</th><th>Status</th><th>Method</th><th>Time</th></tr></thead>
                <tbody>
                  {data.attendanceHistory.map((a) => (
                    <tr key={a.attendanceId}>
                      <td>{a.date}</td>
                      <td><span className="badge badge-live">{a.status}</span></td>
                      <td>{a.source}</td>
                      <td>{new Date(a.timestamp).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card">
          <h3 style={{ marginTop: 0 }}>Quiz History</h3>
          {data.quizHistory.length === 0 ? <p className="muted">No quizzes submitted yet.</p> : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Quiz</th><th>Score</th><th>Submitted</th></tr></thead>
                <tbody>
                  {data.quizHistory.map((q) => (
                    <tr key={q.submissionId}>
                      <td>{q.quizTitle}</td>
                      <td><strong>{q.score} / {q.maxScore}</strong></td>
                      <td>{new Date(q.submittedAt).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </>
    );
  }

  const k = data.kpis;
  const maxBar = Math.max(1, ...(data.attendanceTrend || []).map((t) => t.count));

  return (
    <>
      <div className="kpi-grid">
        <div className="kpi-card"><div className="kpi-label">Total Students</div><div className="kpi-value">{k.totalStudents}</div><div className="muted">{k.activeStudents} active</div></div>
        <div className="kpi-card"><div className="kpi-label">Today Attendance</div><div className="kpi-value">{k.todayAttendance}</div><div className="muted">{k.todayAttendancePct}% of active</div></div>
        <div className="kpi-card"><div className="kpi-label">Live Quizzes</div><div className="kpi-value">{k.liveQuizzes}</div><div className="muted">{k.totalQuizzes} total</div></div>
        <div className="kpi-card"><div className="kpi-label">Quiz Submissions</div><div className="kpi-value">{k.totalSubmissions}</div></div>
      </div>

      <div className="card">
        <div className="flex-between" style={{ marginBottom: 8 }}>
          <h3 style={{ margin: 0 }}>Attendance Trend (Recent Days)</h3>
          <button type="button" className="btn btn-soft btn-sm" onClick={onRefresh}>Refresh</button>
        </div>
        {data.attendanceTrend.length === 0 ? <p className="muted">No attendance recorded yet.</p> : (
          <div className="bar-chart">
            {data.attendanceTrend.map((t) => (
              <div className="bar-col" key={t.date}>
                <span style={{ fontSize: '0.78rem', fontWeight: 700 }}>{t.count}</span>
                <div className="bar-fill" style={{ height: `${Math.max(8, Math.round((t.count / maxBar) * 100))}%` }} />
                <span className="bar-lbl">{t.date.slice(5)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Recent Notifications</h3>
        {data.notifications.length === 0 ? <p className="muted">No notifications yet.</p> : (
          data.notifications.map((n) => (
            <div className="card-inset" key={n.notificationId} style={{ marginBottom: 8 }}>
              <div className="flex-between">
                <span>{n.message}</span>
                <span className="muted" style={{ fontSize: '0.76rem' }}>{new Date(n.createdAt).toLocaleString()}</span>
              </div>
            </div>
          ))
        )}
      </div>
    </>
  );
}
