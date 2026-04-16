import React, { useState, useEffect, useRef } from 'react';
import api from '../services/api';
import { Columns3, Plus, Search, Filter, Layers, Check, ChevronDown } from 'lucide-react';
import IssueModal from '../components/IssueModal';
import { User } from '../App';

interface SmartBoardProps {
  user: User;
  onCreateIssue: () => void;
  onCreateProject: () => void;
  onToast: (msg: string, type: any) => void;
}

const PRIORITY_COLORS: Record<string, string> = { URGENT:'#ff5630', HIGH:'#ff7452', MEDIUM:'#ffab00', LOW:'#36b37e' };

const SmartBoard: React.FC<SmartBoardProps> = ({ user, onCreateIssue, onCreateProject, onToast }) => {
  const [issues, setIssues] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch]   = useState('');
  const [showFilters, setShowFilters] = useState(false);
  
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  
  const isSuperAdmin = user.role === 'SUPER_ADMIN';
  const isAdmin = user.role === 'SUPER_ADMIN' || user.role === 'ADMIN';

  
  const filterRef = useRef<HTMLDivElement>(null);

  useEffect(() => { loadInitialData(); }, []);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (filterRef.current && !filterRef.current.contains(e.target as Node)) {
        setShowFilters(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const loadInitialData = async () => {
    setLoading(true);
    try {
      const [iRes, pRes]: any[] = await Promise.all([
        api.get('/issues'),
        api.get('/projects')
      ]);
      const fetchedIssues = iRes?.issues || iRes || [];
      const fetchedProjects = pRes?.projects || pRes || [];
      
      setIssues(fetchedIssues);
      setProjects(fetchedProjects);
      
      // Default to all projects selected
      setSelectedProjectIds(fetchedProjects.map((p: any) => p.id));
    } catch { }
    finally { setLoading(false); }
  };

  const columns = [
    { key: 'TODO',        name: 'To Do',       color: '#8b949e' },
    { key: 'IN_PROGRESS', name: 'In Progress',  color: '#388bfd' },
    { key: 'REVIEW',      name: 'Review',      color: '#bc8cff' },
    { key: 'DONE',        name: 'Done',        color: '#3fb950' },
  ];

  const toggleProject = (pid: string) => {
    setSelectedProjectIds(prev => 
      prev.includes(pid) ? prev.filter(id => id !== pid) : [...prev, pid]
    );
  };

  const toggleAll = () => {
    if (selectedProjectIds.length === projects.length) {
      setSelectedProjectIds([]);
    } else {
      setSelectedProjectIds(projects.map(p => p.id));
    }
  };

  const filtered = (status: string) => {
    return issues.filter(i => {
      const sMatch = i.status === status || (status === 'TODO' && !i.status);
      if (!sMatch) return false;
      
      // Project filter
      if (selectedProjectIds.length > 0 && !selectedProjectIds.includes(i.project_id)) return false;
      if (selectedProjectIds.length === 0) return false; // Show none if none selected

      // Search filter
      if (search) {
        const s = search.toLowerCase();
        const matchesTitle = i.title.toLowerCase().includes(s);
        const matchesKey = String(i.project_key + '-' + i.issue_num).toLowerCase().includes(s);
        const matchesNum = String(i.issue_num).includes(s);
        if (!matchesTitle && !matchesKey && !matchesNum) return false;
      }
      
      return true;
    });
  };


  return (
    <div className="page active board-page" style={{ position: 'relative' }}>
      <div className="page-hdr">
        <div className="page-hdr-left">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Layers size={18} style={{ color: 'var(--blue)' }} />
            <h1>Smart Board</h1>
            <span className="badge b-blue" style={{ fontSize: '10px', height: 'fit-content', marginLeft: 8 }}>View Only</span>
          </div>
          <p>Executive monitoring of active work from {selectedProjectIds.length} projects.</p>
        </div>
        <div className="page-hdr-actions">
           
           {/* Multi-Project Filter */}
           <div className="filter-wrap" ref={filterRef} style={{ position: 'relative' }}>
             <button className="btn btn-default" onClick={() => setShowFilters(!showFilters)} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
               <Filter size={14} /> 
               <span>Projects ({selectedProjectIds.length})</span>
               <ChevronDown size={14} />
             </button>
             
             {showFilters && (
               <div className="filter-dropdown" style={{
                 position: 'absolute', top: '100%', right: 0, marginTop: 8, zIndex: 100,
                 background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 8,
                 width: 200, boxShadow: '0 10px 25px rgba(0,0,0,0.2)', padding: '8px 0'
               }}>
                 <div className="f-drop-item" onClick={toggleAll} style={{
                   display: 'flex', alignItems: 'center', gap: 10, padding: '8px 16px', cursor: 'pointer',
                   borderBottom: '1px solid var(--border)', marginBottom: 4
                 }}>
                   <div className={`f-check ${selectedProjectIds.length === projects.length ? 'checked' : ''}`} style={{
                     width: 16, height: 16, border: '2px solid var(--border)', borderRadius: 4, 
                     display: 'flex', alignItems: 'center', justifyContent: 'center',
                     background: selectedProjectIds.length === projects.length ? 'var(--blue)' : 'transparent',
                     borderColor: selectedProjectIds.length === projects.length ? 'var(--blue)' : 'var(--border)'
                   }}>
                     {selectedProjectIds.length === projects.length && <Check size={12} color="white" />}
                   </div>
                   <span style={{ fontWeight: 600, fontSize: 13 }}>All Projects</span>
                 </div>
                 
                 <div style={{ maxHeight: 200, overflowY: 'auto' }}>
                    {projects.map(p => (
                      <div key={p.id} className="f-drop-item" onClick={() => toggleProject(p.id)} style={{
                        display: 'flex', alignItems: 'center', gap: 10, padding: '8px 16px', cursor: 'pointer'
                      }}>
                        <div className={`f-check ${selectedProjectIds.includes(p.id) ? 'checked' : ''}`} style={{
                          width: 16, height: 16, border: '2px solid var(--border)', borderRadius: 4, 
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          background: selectedProjectIds.includes(p.id) ? 'var(--blue)' : 'transparent',
                          borderColor: selectedProjectIds.includes(p.id) ? 'var(--blue)' : 'var(--border)'
                        }}>
                          {selectedProjectIds.includes(p.id) && <Check size={12} color="white" />}
                        </div>
                        <span style={{ fontSize: 13 }}>{p.name}</span>
                        <span style={{ fontSize: 10, color: 'var(--text3)', marginLeft: 'auto' }}>{p.key_code}</span>
                      </div>
                    ))}
                 </div>
               </div>
             )}
           </div>

           <div className="board-search-wrap" style={{ minWidth: 200 }}>
             <Search size={13} style={{ color: 'var(--text3)' }} />
             <input className="board-search-input" placeholder="Quick find..." value={search} onChange={e => setSearch(e.target.value)} />
           </div>
           
           {isSuperAdmin && (
             <button className="btn btn-default" onClick={onCreateProject} style={{ marginRight: 8 }}><Plus size={14} /> New Project</button>
           )}
           {isAdmin && (
             <button className="btn btn-primary" onClick={onCreateIssue}>Create Issue</button>
           )}

        </div>
      </div>

      {!loading && (
        <div className="rep-stats-row" style={{ marginTop: '16px', display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px' }}>
           <div className="metric-card">
              <span className="metric-label">Aggregated Items</span>
              <span className="metric-val">{issues.filter(i => selectedProjectIds.includes(i.project_id)).length}</span>
           </div>
           <div className="metric-card" style={{ background: 'var(--surface2)' }}>
              <span className="metric-label">To Do</span>
              <span className="metric-val">{issues.filter(i => selectedProjectIds.includes(i.project_id) && (i.status === 'TODO' || !i.status)).length}</span>
           </div>
           <div className="metric-card" style={{ background: 'var(--blue-bg)' }}>
              <span className="metric-label">Active</span>
              <span className="metric-val">{issues.filter(i => selectedProjectIds.includes(i.project_id) && (i.status === 'IN_PROGRESS' || i.status === 'REVIEW')).length}</span>
           </div>
           <div className="metric-card" style={{ background: 'var(--green-bg)' }}>
              <span className="metric-label">Done</span>
              <span className="metric-val">{issues.filter(i => selectedProjectIds.includes(i.project_id) && i.status === 'DONE').length}</span>
           </div>
        </div>
      )}

      {loading ? (
        <div className="loading-state"><div className="spinner"></div>Aggregating issues...</div>
      ) : (
        <div className="board-container">
          {columns.map(col => (
            <div 
              key={col.key} 
              className="k-col"
            >
              <div className="k-col-hdr">
                 <div className="k-col-title-row">
                    <div className="k-col-dot" style={{ background: col.color }}></div>
                    <span className="k-col-name">{col.name}</span>
                    <span className="k-col-cnt">{filtered(col.key).length}</span>
                  </div>
              </div>
              <div className="k-cards">
                {filtered(col.key).map(i => (
                  <div 
                    key={i.id} 
                    className="k-card" 
                    onClick={() => { setSelectedIssueId(i.id); setSelectedProjectId(i.project_id); setIsDrawerOpen(true); }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                      <span style={{ fontSize: '10px', color: 'var(--text3)', fontWeight: 600 }}>{i.project_name}</span>
                      <span className="iss-key" style={{ fontSize: '10px' }}>{i.project_key}-{i.issue_num}</span>
                    </div>
                    <div className="k-card-title" style={{ fontSize: '12px', marginBottom: 4 }}>{i.title}</div>
                    {i.sub_module_name && (
                      <div style={{ fontSize: '9px', fontWeight: 700, padding: '2px 6px', background: 'var(--blue-bg)', color: 'var(--blue)', borderRadius: '4px', textTransform: 'uppercase', width: 'fit-content', marginBottom: 8 }}>
                        {i.sub_module_name}
                      </div>
                    )}

                    <div className="k-card-bottom">
                       <div style={{ fontSize: 10, color: 'var(--text3)' }}>{PRIORITY_COLORS[i.priority] ? '● ' + i.priority : ''}</div>
                       <div className="av" style={{ width: 18, height: 18, fontSize: 8 }}>{i.assignee_name?.[0]}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {selectedIssueId && (
        <IssueModal
          issueId={selectedIssueId}
          isOpen={isDrawerOpen}
          onClose={() => { setIsDrawerOpen(false); setSelectedIssueId(null); }}
          user={user}
          projectId={selectedProjectId!}
          onUpdate={loadInitialData}
        />
      )}
    </div>
  );
};

export default SmartBoard;
