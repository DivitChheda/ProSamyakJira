import React, { useState, useEffect } from 'react';
import api from './services/api';
import TopNav from './components/TopNav';
import Sidebar from './components/Sidebar';
import Dashboard from './pages/Dashboard';
import Projects from './pages/Projects';
import Board from './pages/Board';
import Team from './pages/Team';
import Backlog from './pages/Backlog';
import AllIssues from './pages/AllIssues';
import Reports from './pages/Reports';
import SmartBoard from './pages/SmartBoard';
import CreateIssueModal from './components/CreateIssueModal';
import CreateProjectModal from './components/CreateProjectModal';
import Toast from './components/Toast';
import './App.css';

/* ─── Interfaces ──────────────────────────────────────────────── */
export type PageId = 'dashboard' | 'projects' | 'board' | 'backlog' | 'issues' | 'reports' | 'team' | 'smartboard';

export interface User {
  id: string;
  name: string;
  email: string;
  role: 'SUPER_ADMIN' | 'STANDARD' | 'ADMIN' | 'MANAGER' | 'DEVELOPER' | 'TESTER';
  color?: string;
}

export interface ToastMessage {
  id: number;
  msg: string;
  type: 'success' | 'error' | 'info' | 'warning';
}

/* ─── Auth Page ─────────────────────────────────────────────── */

const AuthPage: React.FC<{ onLogin: (u: User) => void }> = ({ onLogin }) => {
  const [email, setEmail]   = useState('');
  const [pw, setPw]         = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [mfaRequired, setMfaRequired] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err, setErr]       = useState('');
  const [msg, setMsg]       = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setMsg(''); setLoading(true);
    try {
      const res: any = await api.post('/auth/login', { email: email.trim(), password: pw });
      if (res.mfaRequired) {
        setMfaRequired(true);
        setMsg(res.message);
      } else {
        sessionStorage.setItem('pt_token', res.token);
        onLogin(res.user);
      }
    } catch (e: any) { setErr(e.error || e.message || 'Login failed'); }
    finally { setLoading(false); }
  };

  const handleVerify2FA = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setLoading(true);
    try {
      const res: any = await api.post('/auth/verify-2fa', { email: email.trim(), token: mfaCode.trim() });
      sessionStorage.setItem('pt_token', res.token);
      onLogin(res.user);
    } catch (e: any) { setErr(e.error || e.message || 'Verification failed'); }
    finally { setLoading(false); }
  };

  if (mfaRequired) {
    return (
      <div className="auth-screen">
        <div className="auth-card">
          <div className="auth-logo">
            <div className="auth-logo-mark">ps</div>
            <span className="auth-logo-text"><strong>ProSamyak</strong></span>
          </div>
          <h3 style={{ marginTop: '24px', marginBottom: '8px', color: 'var(--text1)' }}>Two-Step Verification</h3>
          <p className="auth-tagline">{msg || 'Please enter the code sent to your email.'}</p>

          <form onSubmit={handleVerify2FA}>
            {err && <div className="auth-err">{err}</div>}
            <div className="fg" style={{ marginTop: '16px' }}>
              <label className="fl">Verification Code</label>
              <input 
                className="fi" 
                type="text" 
                value={mfaCode} 
                onChange={e => setMfaCode(e.target.value)} 
                placeholder="123456" 
                required 
                autoFocus
              />
            </div>
            <button className="btn btn-primary btn-full" type="submit" disabled={loading} style={{ marginTop: '8px' }}>
              {loading ? 'Verifying...' : 'Verify & Sign In'}
            </button>
            <button 
              className="btn btn-ghost btn-full" 
              type="button" 
              onClick={() => setMfaRequired(false)} 
              style={{ marginTop: '8px', fontSize: '12px' }}
            >
              Back to Login
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-screen">
      <div className="auth-card">
        <div className="auth-logo">
          <div className="auth-logo-mark">ps</div>
          <span className="auth-logo-text"><strong>ProSamyak</strong></span>
        </div>
        <p className="auth-tagline">Project management, your way.</p>

        <div className="auth-tabs" style={{ justifyContent: 'center', marginBottom: '24px' }}>
          <div className="auth-tab active" style={{ borderBottom: 'none', cursor: 'default' }}>Sign In</div>
        </div>

        <form onSubmit={handleLogin}>
          {err && <div className="auth-err">{err}</div>}
          <div className="fg"><label className="fl">Email</label>
            <input className="fi" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@esamyak.in" required />
          </div>
          <div className="fg"><label className="fl">Password</label>
            <input className="fi" type="password" value={pw} onChange={e => setPw(e.target.value)} placeholder="••••••••" required />
          </div>
          <p style={{ fontSize: '11px', color: 'var(--text3)', marginBottom: '16px' }}>
            Only accounts with <strong>@esamyak.in</strong> domain are permitted.
          </p>
          <button className="btn btn-primary btn-full" type="submit" disabled={loading} style={{ marginTop: '8px' }}>
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
};

/* ─── Main App ──────────────────────────────────────────────── */
function App() {
  const [user, setUser]           = useState<User | null>(null);
  const [loading, setLoading]     = useState(true);
  const [page, setPage]           = useState<PageId>(() => (localStorage.getItem('pt_page') as PageId) || 'dashboard');
  const [isIssueModalOpen, setIsIssueModalOpen]     = useState(false);
  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
  const [refreshTrigger, setRefreshTrigger]         = useState(0);
  const [theme, setTheme]         = useState<'light' | 'dark'>(() => (localStorage.getItem('pt_theme') as any) || 'light');
  const [toasts, setToasts]       = useState<ToastMessage[]>([]);
  const [sidebarOpen, setSidebarOpen] = useState(true);



  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('pt_theme', theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('pt_page', page);
  }, [page]);

  useEffect(() => {
    (async () => {
      const token = sessionStorage.getItem('pt_token');
      if (token) {
        try { const res: any = await api.get('/auth/me'); setUser(res.user); }
        catch { sessionStorage.removeItem('pt_token'); }
      }
      setLoading(false);
    })();
  }, []);

  const handleLogout = () => { sessionStorage.removeItem('pt_token'); setUser(null); };
  const handleCreated = () => setRefreshTrigger(p => p + 1);

  const addToast = (msg: string, type: ToastMessage['type'] = 'success') => {
    const id = Date.now();
    setToasts(prev => [...prev, { id, msg, type }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 3500);
  };

  const renderPage = () => {
    if (!user) return null;
    switch (page) {
      case 'dashboard':  return <Dashboard   user={user} key={refreshTrigger} onCreateIssue={() => setIsIssueModalOpen(true)} onCreateProject={() => setIsProjectModalOpen(true)} />;
      case 'projects':   return <Projects    user={user} key={refreshTrigger} onCreateClick={() => setIsProjectModalOpen(true)} onToast={addToast} onNavigate={setPage} />;

      case 'board':      return <Board       user={user} key={refreshTrigger} onCreateIssue={() => setIsIssueModalOpen(true)} onToast={addToast} />;
      case 'backlog':    return <Backlog     user={user} key={refreshTrigger} onCreateIssue={() => setIsIssueModalOpen(true)} onToast={addToast} />;
      case 'issues':     return <AllIssues   user={user} key={refreshTrigger} onCreateIssue={() => setIsIssueModalOpen(true)} onToast={addToast} />;
      case 'reports':    return <Reports     user={user} key={refreshTrigger} />;
      case 'team':       return <Team        currentUser={user} key={refreshTrigger} onToast={addToast} />;
      case 'smartboard': return <SmartBoard  user={user} key={refreshTrigger} onCreateIssue={() => setIsIssueModalOpen(true)} onCreateProject={() => setIsProjectModalOpen(true)} onToast={addToast} />;
      default:           return <Dashboard   user={user} key={refreshTrigger} onCreateIssue={() => setIsIssueModalOpen(true)} onCreateProject={() => setIsProjectModalOpen(true)} />;
    }
  };

  if (loading) return (
    <div className="loading-state" style={{ height: '100vh' }}>
      <div className="spinner"></div>
      <span>Loading ProSamyak…</span>
    </div>
  );

  if (!user) return <AuthPage onLogin={setUser} />;

  return (
    <div className="app-shell" data-theme={theme}>
      <TopNav
        user={user}
        onLogout={handleLogout}
        onCreateIssue={() => setIsIssueModalOpen(true)}
        theme={theme}
        onToggleTheme={() => setTheme(t => t === 'light' ? 'dark' : 'light')}
        onNavigate={setPage}
        currentPage={page}
        onToggleSidebar={() => setSidebarOpen(s => !s)}
      />


      <div className="app-body">
        {sidebarOpen && (
          <Sidebar 
            onCreateProject={() => setIsProjectModalOpen(true)} 
            onNavigate={setPage}
            currentPage={page}
            user={user}
          />
        )}



        <main className="main vintage-grid">
          {renderPage()}
        </main>
      </div>

      <CreateIssueModal
        isOpen={isIssueModalOpen}
        onClose={() => setIsIssueModalOpen(false)}
        onCreated={() => { handleCreated(); addToast('Issue created successfully!'); }}
        user={user}
      />
      <CreateProjectModal
        isOpen={isProjectModalOpen}
        onClose={() => setIsProjectModalOpen(false)}
        onCreated={() => { handleCreated(); addToast('Project created!'); }}
      />

      <div className="toast-container">
        {toasts.map(t => <Toast key={t.id} msg={t.msg} type={t.type} />)}
      </div>
    </div>
  );
}

export default App;
