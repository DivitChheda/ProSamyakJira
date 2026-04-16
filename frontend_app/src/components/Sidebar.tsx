import React, { useState, useEffect } from 'react';
import { LayoutDashboard, FolderKanban, Columns3, ClipboardList, List, BarChart2, Users, ChevronDown, ChevronRight, Plus } from 'lucide-react';
import api from '../services/api';
import { PageId } from '../App';

interface SidebarProps {
  onNavigate: (page: PageId) => void;
  currentPage: PageId;
  onCreateProject: () => void;
  user: any;
}


const NAV_LINKS = [
  { id: 'dashboard',  label: 'Dashboard',   icon: <LayoutDashboard size={14} /> },
  { id: 'projects',   label: 'Projects',    icon: <FolderKanban size={14} /> },
  { id: 'smartboard', label: 'Smart Board', icon: <Columns3 size={14} /> },
  { id: 'board',      label: 'Board',       icon: <Columns3 size={14} /> },
  { id: 'backlog',    label: 'Backlog',     icon: <ClipboardList size={14} /> },
  { id: 'issues',     label: 'Issues',      icon: <List size={14} /> },
  { id: 'reports',    label: 'Reports',     icon: <BarChart2 size={14} /> },
  { id: 'team',       label: 'Team',        icon: <Users size={14} /> },
];


const Sidebar: React.FC<SidebarProps> = ({ onNavigate, currentPage, onCreateProject, user }) => {

  const [projects, setProjects]     = useState<any[]>([]);
  const [projsExpanded, setProjsExpanded] = useState(true);
  const [counts, setCounts]         = useState<Record<string, number>>({});

  useEffect(() => {
    loadSidebarData();
  }, []);

  const loadSidebarData = async () => {
    // Fetch projects independently
    try {
      const pRes: any = await api.get('/projects');
      setProjects(pRes?.projects || pRes || []);
    } catch { }

    // Fetch counts independently
    try {
      const cRes: any = await api.get('/issues/counts/summary');
      setCounts(cRes || { issues: 0, backlog: 0 });
    } catch { }
  };

  return (
    <aside className="sidebar">
      <div className="sb-section">

        <label className="sb-label">Navigation</label>
        {NAV_LINKS.map(link => (
          <div
            key={link.id}
            className={`sb-link ${currentPage === link.id ? 'active' : ''}`}
            onClick={() => onNavigate(link.id as PageId)}
          >
            {link.icon}
            <span>{link.label}</span>
            {link.id === 'issues' && counts.issues > 0 && <span className="sb-badge">{counts.issues}</span>}
          </div>
        ))}
      </div>

      <div className="sb-section" style={{ marginTop: '16px' }}>
        <div className="sb-label" onClick={() => setProjsExpanded(!projsExpanded)} style={{ cursor: 'pointer' }}>
          <span>Recent Projects</span>
          {projsExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        </div>
        {projsExpanded && (
          <div className="sb-proj-list">
            {projects.map(p => (
              <div key={p.id} className="sb-link sb-proj-link" onClick={() => onNavigate('board')}>
                <div className="sb-proj-dot" style={{ background: p.color || '#388bfd' }}>
                  {(p.key_code || p.name[0]).slice(0, 2).toUpperCase()}
                </div>
                <span className="sb-proj-name">{p.name}</span>
              </div>
            ))}
            {user.role === 'SUPER_ADMIN' && (
              <button className="sb-add-proj" onClick={onCreateProject}>
                <Plus size={12} /> Create Project
              </button>
            )}
          </div>

        )}
      </div>

      <div style={{ marginTop: 'auto', padding: '16px', fontSize: '11px', color: 'var(--text3)' }}>
        v1.0.4-stable
      </div>
    </aside>
  );
};

export default Sidebar;
