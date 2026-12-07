import React, { useEffect, useState } from 'react';
import { callApi, clearAllCache, onUnauthorized, safeStore } from './api';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import StudentsPage from './pages/StudentsPage';
import AttendancePage from './pages/AttendancePage';
import ScanAttendancePage from './pages/ScanAttendancePage';
import QuizzesPage from './pages/QuizzesPage';
import ReportsPage from './pages/ReportsPage';
import AuditLogsPage from './pages/AuditLogsPage';
import PasswordPage from './pages/PasswordPage';

function ThemeIcon({ dark }) {
  return dark ? (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32l1.41-1.41" />
    </svg>
  ) : (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  );
}

export default function App() {
  const [theme, setTheme] = useState(() => safeStore.get('sap_theme') || 'light');
  const [token, setToken] = useState(() => safeStore.get('sap_token'));
  const [user, setUser] = useState(null);
  const [dashboard, setDashboard] = useState(null);
  const [booting, setBooting] = useState(() => Boolean(safeStore.get('sap_token')));
  const [tab, setTab] = useState('dashboard');
  const [activePin, setActivePin] = useState('');
  const [toast, setToast] = useState(null);
  const [modal, setModal] = useState(null);

  const notify = (message, type = 'info') => {
    setToast({ message, type });
    window.clearTimeout(window._toastT);
    window._toastT = window.setTimeout(() => setToast(null), 3800);
  };

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    safeStore.set('sap_theme', next);
  };

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const clearSession = () => {
    clearAllCache();
    safeStore.del('sap_token');
    setToken('');
    setUser(null);
    setDashboard(null);
    setActivePin('');
    setTab('dashboard');
  };

  useEffect(() => {
    onUnauthorized(clearSession);
    if (!token) return;
    // Single-call bootstrap (Session + Dashboard in 1 RPC instead of 2)
    callApi('apiBootstrap', token)
      .then((res) => {
        setUser(res.user);
        setDashboard(res.dashboard);
      })
      .catch(() => clearSession())
      .finally(() => setBooting(false));
  }, []);

  const handleLoginSuccess = (data) => {
    safeStore.set('sap_token', data.token);
    setToken(data.token);
    setUser(data.user);
    setDashboard(data.dashboard || null);
    if (data.user.mustChangePassword) {
      notify('Please update your temporary password now.', 'info');
      setTab('password');
    } else {
      setTab('dashboard');
    }
  };

  const handleLogout = () => {
    callApi('apiLogout', token).catch(() => {}).finally(() => {
      clearSession();
      notify('Logged out.', 'info');
    });
  };

  const refreshDashboard = () => {
    return callApi('apiGetDashboard', token)
      .then((d) => setDashboard(d))
      .catch((e) => notify(e.message, 'error'));
  };

  if (booting) {
    return (
      <div className="login-shell">
        <div className="card login-card" style={{ textAlign: 'center' }}>
          <strong>Loading Student Activity Portal...</strong>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <div className="theme-corner">
          <button type="button" className="theme-btn" onClick={toggleTheme} aria-label="Toggle Dark Mode">
            <ThemeIcon dark={theme === 'dark'} />
          </button>
        </div>
        <LoginPage onSuccess={handleLoginSuccess} notify={notify} />
        {toast && <div className={`toast ${toast.type}`}>{toast.message}</div>}
      </>
    );
  }

  const role = user.role;
  const navTabs = [
    { id: 'dashboard', label: 'Dashboard' },
    ...(role === 'ADMIN' || role === 'VIEWER' ? [{ id: 'students', label: role === 'ADMIN' ? 'Students & Users' : 'Students' }] : []),
    ...(role === 'ADMIN' ? [{ id: 'attendance', label: 'QR Attendance' }] : []),
    ...(role === 'STUDENT' ? [{ id: 'scan', label: 'Mark Attendance' }] : []),
    { id: 'quizzes', label: 'Quizzes' },
    ...(role === 'ADMIN' || role === 'VIEWER' ? [{ id: 'reports', label: role === 'ADMIN' ? 'Reports & Settings' : 'Reports' }] : []),
    ...(role === 'ADMIN' ? [{ id: 'logs', label: 'Audit Logs' }] : [])
  ];

  const att = dashboard?.activeAttendance;

  return (
    <div className="container">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon" aria-hidden="true">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
              <path d="M6 12v5c3 3 9 3 12 0v-5" />
            </svg>
          </div>
          <span>Student Activity Portal</span>
        </div>
        <div className="flex-gap">
          <div className="user-pill">
            <strong>{user.fullName} ({user.rollNumber})</strong>
            <span className={`badge badge-${role.toLowerCase()}`}>{role}</span>
            <button type="button" className="btn btn-soft btn-sm" onClick={() => setTab('password')}>Password</button>
            <button type="button" className="btn btn-soft btn-sm" onClick={handleLogout}>Logout</button>
          </div>
          <button type="button" className="theme-btn" onClick={toggleTheme} aria-label="Toggle Dark Mode" title="Dark / Light Mode">
            <ThemeIcon dark={theme === 'dark'} />
          </button>
        </div>
      </header>

      <section className="hero-wrap">
        <div className="hero-panel">
          <div>
            <span className={`badge ${att?.active ? 'badge-live' : 'badge-draft'}`}>
              {att?.active ? 'Live Session Active' : 'No Active Session'}
            </span>
            <h2 style={{ margin: '5px 0 2px', fontSize: '1.1rem' }}>
              {att?.active ? att.session.title : 'Daily Attendance'}
            </h2>
            <div className="muted">
              {att?.active
                ? `Date: ${att.session.date} • Expires ${new Date(att.session.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}${role !== 'STUDENT' ? ` • ${att.markedCount} present` : ''}`
                : role === 'ADMIN' ? 'Start a session to generate a QR & 4-digit code.' : 'Waiting for Admin to start attendance.'}
            </div>
          </div>
          <div>
            {role === 'STUDENT' && att?.active && (
              att.alreadyMarked
                ? <span className="badge badge-live">Marked Present</span>
                : <button type="button" className="btn btn-primary" onClick={() => setTab('scan')}>Mark Attendance</button>
            )}
            {role === 'ADMIN' && (
              <button type="button" className="btn btn-primary" onClick={() => setTab('attendance')}>
                {att?.active ? 'View Live QR / Code' : 'Start Session'}
              </button>
            )}
            {role === 'VIEWER' && <span className="badge badge-viewer">Read-Only</span>}
          </div>
        </div>
      </section>

      <nav className="nav-tabs">
        {navTabs.map((t) => (
          <button key={t.id} type="button" className={`nav-btn ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>

      <main>
        {tab === 'dashboard' && <DashboardPage data={dashboard} onRefresh={refreshDashboard} />}
        {tab === 'students' && <StudentsPage token={token} role={role} notify={notify} openModal={setModal} />}
        {tab === 'attendance' && <AttendancePage token={token} activePin={activePin} setActivePin={setActivePin} notify={notify} onSessionChange={refreshDashboard} />}
        {tab === 'scan' && <ScanAttendancePage token={token} notify={notify} onMarked={() => { refreshDashboard(); setTab('dashboard'); }} />}
        {tab === 'quizzes' && <QuizzesPage token={token} role={role} notify={notify} openModal={setModal} />}
        {tab === 'reports' && <ReportsPage token={token} role={role} settings={dashboard?.settings} notify={notify} onSettingsSaved={refreshDashboard} />}
        {tab === 'logs' && <AuditLogsPage token={token} notify={notify} />}
        {tab === 'password' && <PasswordPage token={token} notify={notify} onDone={() => setTab('dashboard')} />}
      </main>

      {modal && (
        <div className="modal-backdrop" onClick={() => setModal(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="flex-between" style={{ marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>{modal.title}</h3>
              <button type="button" className="btn btn-soft btn-sm" onClick={() => setModal(null)}>Close</button>
            </div>
            <div>{modal.content}</div>
          </div>
        </div>
      )}

      {toast && <div className={`toast ${toast.type}`}>{toast.message}</div>}
    </div>
  );
}
