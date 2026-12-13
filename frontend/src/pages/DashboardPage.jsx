import React from 'react';

export default function DashboardPage({ data, onRefresh }) {
  if (!data) {
    return <div className="neu-card"><p className="muted">Loading dashboard...</p></div>;
  }

  if (data.role === 'STUDENT') {
    const att = data.attendanceSummary;
    return (
      <div className="bento-grid">
        <div className="neu-card bento-3">
          <div className="kpi-label">Student ID</div>
          <div className="kpi-value mono" style={{ fontSize: '1.15rem', marginTop: 12 }}>{data.profile.userId}</div>
          <div className="muted">{data.profile.rollNumber}</div>
        </div>
        <div className="neu-card bento-3">
          <div className="kpi-label">Attendance Rate</div>
          <div className="kpi-value" style={{ color: 'var(--emerald)' }}>{att.percentage}%</div>
          <div className="muted">{att.presentDays} / {att.totalClasses ?? att.totalSessions} classes</div>
        </div>
        <div className="neu-card bento-3">
          <div className="kpi-label">Quizzes Attempted</div>
          <div className="kpi-value" style={{ color: 'var(--cobalt)' }}>{data.quizHistory.length}</div>
        </div>
        <div className="neu-card bento-3">
          <div className="kpi-label">Live Quizzes</div>
          <div className="kpi-value" style={{ color: 'var(--amber)' }}>{data.liveQuizzes.length}</div>
        </div>

        <div className="neu-card bento-7">
          <div className="flex-between" style={{ marginBottom: 10 }}>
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

        <div className="neu-card bento-5">
          <h3 style={{ marginTop: 0 }}>Quiz History</h3>
          {data.quizHistory.length === 0 ? <p className="muted">No quizzes submitted yet.</p> : (
            data.quizHistory.map((q) => (
              <div className="neu-well" key={q.submissionId} style={{ marginBottom: 9 }}>
                <div className="flex-between">
                  <strong>{q.quizTitle}</strong>
                  <span className="badge badge-admin">{q.score} / {q.maxScore}</span>
                </div>
                <div className="muted" style={{ fontSize: '0.76rem', marginTop: 4 }}>
                  {new Date(q.submittedAt).toLocaleString()}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  const k = data.kpis;
  const maxBar = Math.max(1, ...(data.attendanceTrend || []).map((t) => t.count));

  return (
    <div className="bento-grid">
      <div className="neu-card bento-3">
        <div className="kpi-label">Total Students</div>
        <div className="kpi-value" style={{ color: 'var(--cobalt)' }}>{k.totalStudents}</div>
        <div className="muted">{k.activeStudents} active accounts</div>
      </div>
      <div className="neu-card bento-3">
        <div className="kpi-label">Today Attendance</div>
        <div className="kpi-value" style={{ color: 'var(--emerald)' }}>{k.todayAttendance}</div>
        <div className="muted">{k.todayAttendancePct}% of active</div>
      </div>
      <div className="neu-card bento-3">
        <div className="kpi-label">Live Quizzes</div>
        <div className="kpi-value" style={{ color: 'var(--amber)' }}>{k.liveQuizzes}</div>
        <div className="muted">{k.totalQuizzes} total quizzes</div>
      </div>
      <div className="neu-card bento-3">
        <div className="kpi-label">Quiz Submissions</div>
        <div className="kpi-value">{k.totalSubmissions}</div>
        <div className="muted">Graded on server</div>
      </div>

      <div className="neu-card bento-7">
        <div className="flex-between" style={{ marginBottom: 10 }}>
          <h3 style={{ margin: 0 }}>Attendance Trend (Last 7 Active Days)</h3>
          <button type="button" className="btn btn-soft btn-sm" onClick={onRefresh}>Refresh</button>
        </div>
        {data.attendanceTrend.length === 0 ? <p className="muted">No attendance recorded yet.</p> : (
          <div className="neu-well">
            <div className="bar-chart">
              {data.attendanceTrend.map((t) => (
                <div className="bar-col" key={t.date}>
                  <span style={{ fontSize: '0.8rem', fontWeight: 800 }}>{t.count}</span>
                  <div className="bar-fill" style={{ height: `${Math.max(10, Math.round((t.count / maxBar) * 100))}%` }} />
                  <span className="bar-lbl">{t.date.slice(5)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="neu-card bento-5">
        <h3 style={{ marginTop: 0 }}>Recent Activity</h3>
        {data.notifications.length === 0 ? <p className="muted">No notifications yet.</p> : (
          data.notifications.map((n) => (
            <div className="neu-well" key={n.notificationId} style={{ marginBottom: 9 }}>
              <div style={{ fontSize: '0.86rem', fontWeight: 600 }}>{n.message}</div>
              <div className="muted" style={{ fontSize: '0.74rem', marginTop: 4 }}>
                {new Date(n.createdAt).toLocaleString()}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
