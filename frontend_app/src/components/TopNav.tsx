import React, { useState, useRef, useEffect } from 'react';
import { Search, Bell, Moon, Sun, LogOut, Plus, X, LayoutDashboard, FolderKanban, Columns3, ClipboardList, List, BarChart2, Users, Menu } from 'lucide-react';


import api from '../services/api';
import { User, PageId } from '../App';

interface TopNavProps {
  user: User;
  onLogout: () => void;
  onCreateIssue: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onNavigate: (page: PageId) => void;
  currentPage: PageId;
  onToggleSidebar: () => void;
}



const NAV_ITEMS: { id: PageId; label: string; icon: React.ReactNode }[] = [
  { id: 'dashboard',  label: 'Dashboard',   icon: <LayoutDashboard size={13} /> },
  { id: 'projects',   label: 'Projects',    icon: <FolderKanban size={13} /> },
  { id: 'smartboard', label: 'Smart Board', icon: <Columns3 size={13} /> },
  { id: 'board',      label: 'Board',       icon: <Columns3 size={13} /> },
  { id: 'backlog',    label: 'Backlog',     icon: <ClipboardList size={13} /> },
  { id: 'issues',     label: 'Issues',      icon: <List size={13} /> },
  { id: 'reports',    label: 'Reports',     icon: <BarChart2 size={13} /> },
  { id: 'team',       label: 'Team',        icon: <Users size={13} /> },
];

const PRIORITY_COLORS: Record<string, string> = { URGENT:'#ff5630', HIGH:'#ff7452', MEDIUM:'#ffab00', LOW:'#36b37e' };

const TopNav: React.FC<TopNavProps> = ({ user, onLogout, onCreateIssue, theme, onToggleTheme, onNavigate, currentPage, onToggleSidebar }) => {
  const [search, setSearch]           = useState('');
  const [results, setResults]         = useState<any[]>([]);
  const [searching, setSearching]     = useState(false);
  const [showResults, setShowResults] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const timeoutRef = useRef<any>(null);

  const initials = (name: string) => (name || '?').split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);

  useEffect(() => {
    if (!search.trim()) { setResults([]); setShowResults(false); return; }
    clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await api.get(`/issues?search=${encodeURIComponent(search)}`);
        setResults((res?.issues || res || []).slice(0, 8));
        setShowResults(true);
      } catch { }
      finally { setSearching(false); }
    }, 280);
    return () => clearTimeout(timeoutRef.current);
  }, [search]);

  useEffect(() => {
    const h = (e: MouseEvent) => { if (searchRef.current && !searchRef.current.contains(e.target as Node)) setShowResults(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { setSearch(''); setShowResults(false); }
    if (e.key === 'Enter' && search.trim()) { setShowResults(false); onNavigate('issues'); }
  };

  return (
    <nav className="topnav">
      <div className="nav-left" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <button className="nav-icon-btn" onClick={onToggleSidebar} title="Toggle Sidebar">
          <Menu size={18} />
        </button>
        <div className="nav-logo" onClick={() => onNavigate('dashboard')} style={{ cursor: 'pointer' }}>
          <div className="nav-logo-mark">ps</div>
          <span className="nav-logo-text"><strong>ProSamyak</strong></span>
        </div>
      </div>



      <div className="nav-sep" />

      {/* Horizontal Nav Items (State-based) */}
      <div className="nav-items">
        {NAV_ITEMS.map(item => (
          <button
            key={item.id}
            className={`nav-item ${currentPage === item.id ? 'active' : ''}`}
            onClick={() => onNavigate(item.id)}
          >
            {item.icon} {item.label}
          </button>
        ))}
      </div>

      {(user.role === 'SUPER_ADMIN' || user.role === 'ADMIN') && (
        <button className="nav-create" onClick={onCreateIssue} style={{ marginLeft: '8px' }}>
          <Plus size={14} /> Create
        </button>
      )}

      {/* Global Search */}
      <div className="nav-search-wrap" ref={searchRef} style={{ marginLeft: '8px' }}>
        <div className="nav-search">
          <Search size={12} style={{ color: 'var(--text3)', flexShrink: 0 }} />
          <input
            placeholder="Search issues..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            onFocus={() => { if (results.length) setShowResults(true); }}
            onKeyDown={handleKey}
          />
          {search && (
            <button onClick={() => { setSearch(''); setResults([]); setShowResults(false); }}
              style={{ background: 'transparent', padding: 0, color: 'var(--text3)', display: 'flex' }}>
              <X size={12} />
            </button>
          )}
        </div>
        {showResults && (
          <div className="search-dropdown">
            {searching && <div className="search-loading"><div className="spinner" style={{ width: '14px', height: '14px' }} /> Searching…</div>}
            {!searching && results.length === 0 && <div className="search-empty">No results for "{search}"</div>}
            {!searching && results.map(issue => (
              <div key={issue.id} className="search-result" onClick={() => { setSearch(''); setShowResults(false); onNavigate('issues'); }}>
                <span className="sr-key">{issue.project_key}-{issue.issue_num}</span>
                <span className="sr-title">{issue.title}</span>
                <span style={{ fontSize: '10px', color: PRIORITY_COLORS[issue.priority] }}>●</span>
              </div>
            ))}
            {!searching && results.length > 0 && (
              <div className="search-footer" onClick={() => { setShowResults(false); onNavigate('issues'); }}>
                See all results →
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right side */}
      <div className="nav-right">
        <button className="nav-icon-btn" onClick={onToggleTheme} title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}>
          {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
        </button>
        <button className="nav-icon-btn" title="Notifications"><Bell size={16} /></button>

        <div className="nav-user-info">
          <div className="nav-avatar" style={{ background: user?.color || '#388bfd' }}>
            {initials(user?.name)}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
            <span style={{ fontWeight: 600, fontSize: '12px', lineHeight: 1 }}>{user?.name?.split(' ')[0]}</span>
            <span className="nav-role-badge">{user?.role}</span>
          </div>
        </div>

        <button onClick={onLogout} className="nav-icon-btn" title="Logout">
          <LogOut size={15} />
        </button>
      </div>
    </nav>
  );
};

export default TopNav;
