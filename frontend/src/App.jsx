import React, { Suspense, lazy, useEffect, useState } from 'react';
import { callApi, clearAllCache, onUnauthorized, safeStore } from './api';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';

const StudentsPage = lazy(() => import('./pages/StudentsPage'));
const AttendancePage = lazy(() => import('./pages/AttendancePage'));
const ScanAttendancePage = lazy(() => import('./pages/ScanAttendancePage'));
const QuizzesPage = lazy(() => import('./pages/QuizzesPage'));
const PracticalPage = lazy(() => import('./pages/PracticalPage'));
const ReportsPage = lazy(() => import('./pages/ReportsPage'));
const AuditLogsPage = lazy(() => import('./pages/AuditLogsPage'));
const PasswordPage = lazy(() => import('./pages/PasswordPage'));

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
  const [workspace, setWorkspace] = useState({ dashboard: null, students: null, quizzes: null, practicalQuestions: null, activeAttendance: null });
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
    setWorkspace({ dashboard: null, students: null, quizzes: null, practicalQuestions: null, activeAttendance: null });
    setActivePin('');
    setTab('dashboard');
  };

  const applyWorkspace = (res) => {
    if (!res) return;
    if (res.user) setUser(res.user);
    setWorkspace({
      dashboard: res.dashboard || null,
      students: res.students || null,
      quizzes: res.quizzes || null,
      practicalQuestions: res.practicalQuestions || null,
      activeAttendance: res.activeAttendance || res.dashboard?.activeAttendance || null
    });
  };

  const loadWorkspace = (activeToken = token) => {
    if (!activeToken) return Promise.resolve();
    return callApi('apiGetWorkspace', activeToken)
      .then((res) => applyWorkspace(res))
      .catch((e) => notify(e.message, 'error'));
  };

  useEffect(() => {
    onUnauthorized(clearSession);
    if (!token) return;
    callApi('apiBootstrap', token)
      .then((res) => applyWorkspace(res))
      .catch(() => clearSession())
      .finally(() => setBooting(false));
  }, []);

  const handleLoginSuccess = (data) => {
    safeStore.set('sap_token', data.token);
    setToken(data.token);
    setUser(data.user);
    if (data.user.mustChangePassword) {
      notify('Please update your temporary password now.', 'info');
      setTab('password');
    } else {
      setTab('dashboard');
    }
    // Single-RPC live workspace hydration loads Dashboard + Students + Quizzes + Attendance together
    loadWorkspace(data.token);
  };

  const handleLogout = () => {
    const t = token;
    clearSession();
    notify('Logged out.', 'info');
    if (t) callApi('apiLogout', t).catch(() => {});
  };

  if (booting) {
    return (
      <div className="login-shell">
        <div className="neu-card login-card" style={{ textAlign: 'center' }}>
          <strong>Opening Student Activity Portal...</strong>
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
  const dashboard = workspace.dashboard;
  const navTabs = [
    { id: 'dashboard', label: 'Dashboard' },
    ...(role === 'ADMIN' || role === 'VIEWER' ? [{ id: 'students', label: role === 'ADMIN' ? 'Students & Users' : 'Students' }] : []),
    ...(role === 'ADMIN' ? [{ id: 'attendance', label: 'QR Attendance' }] : []),
    ...(role === 'STUDENT' ? [{ id: 'scan', label: 'Mark Attendance' }] : []),
    { id: 'quizzes', label: 'Quizzes' },
    { id: 'practicals', label: 'Practical Bank' },
    ...(role === 'ADMIN' || role === 'VIEWER' ? [{ id: 'reports', label: role === 'ADMIN' ? 'Reports & Settings' : 'Reports' }] : []),
    ...(role === 'ADMIN' ? [{ id: 'logs', label: 'Audit Logs' }] : [])
  ];

  const att = workspace.activeAttendance || dashboard?.activeAttendance;

  return (
    <div className="container">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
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
        <div className="hero-liquid">
          <div>
            <div className="flex-gap" style={{ marginBottom: 4 }}>
              <span className={`badge ${att?.active ? 'badge-live' : 'badge-draft'}`}>
                {att?.active ? 'Live Session Active' : 'No Active Session'}
              </span>
              <span className="hero-tag">Daily Attendance</span>
            </div>
            <h2 style={{ margin: '2px 0', fontSize: '1.14rem', letterSpacing: '-0.02em' }}>
              {att?.active ? att.session.title : 'Ready for Roll Call'}
            </h2>
            <div className="muted">
              {att?.active
                ? `Date: ${att.session.date} • Expires ${new Date(att.session.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}${role !== 'STUDENT' ? ` • ${att.markedCount} present` : ''}`
                : role === 'ADMIN' ? 'Start a session to display QR & 4-digit PIN.' : 'Waiting for Admin to start attendance.'}
            </div>
          </div>
          <div>
            {role === 'STUDENT' && att?.active && (
              att.alreadyMarked
                ? <span className="badge badge-live">Marked Present</span>
                : <button type="button" className="btn btn-primary" onClick={() => setTab('scan')}>Scan / Enter PIN</button>
            )}
            {role === 'ADMIN' && (
              <button type="button" className="btn btn-primary" onClick={() => setTab('attendance')}>
                {att?.active ? 'View Live QR / PIN' : 'Start Session'}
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

      <main className="page-enter" key={tab}>
        <Suspense fallback={<div className="neu-card"><p className="muted">Opening tab...</p></div>}>
          {tab === 'dashboard' && <DashboardPage data={dashboard} onRefresh={() => loadWorkspace()} />}
          {tab === 'students' && (
            <StudentsPage
              token={token}
              role={role}
              initialData={workspace.students}
              onDataChange={(next) => setWorkspace((w) => ({ ...w, students: next }))}
              onRefreshWorkspace={() => loadWorkspace()}
              notify={notify}
              openModal={setModal}
            />
          )}
          {tab === 'attendance' && (
            <AttendancePage
              token={token}
              initialSession={workspace.activeAttendance}
              activePin={activePin}
              setActivePin={setActivePin}
              notify={notify}
              onSessionChange={() => loadWorkspace()}
            />
          )}
          {tab === 'scan' && (
            <ScanAttendancePage
              token={token}
              notify={notify}
              onMarked={() => { loadWorkspace(); setTab('dashboard'); }}
            />
          )}
          {tab === 'quizzes' && (
            <QuizzesPage
              token={token}
              role={role}
              initialList={workspace.quizzes}
              onListChange={(next) => setWorkspace((w) => ({ ...w, quizzes: next }))}
              notify={notify}
              openModal={setModal}
            />
          )}
          {tab === 'practicals' && (
            <PracticalPage
              token={token}
              role={role}
              initialList={workspace.practicalQuestions}
              onListChange={(next) => setWorkspace((w) => ({ ...w, practicalQuestions: next }))}
              notify={notify}
            />
          )}
          {tab === 'reports' && (
            <ReportsPage
              token={token}
              role={role}
              settings={dashboard?.settings}
              quizzes={workspace.quizzes || []}
              notify={notify}
              onSettingsSaved={() => loadWorkspace()}
            />
          )}
          {tab === 'logs' && <AuditLogsPage token={token} notify={notify} />}
          {tab === 'password' && <PasswordPage token={token} notify={notify} onDone={() => setTab('dashboard')} />}
        </Suspense>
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
