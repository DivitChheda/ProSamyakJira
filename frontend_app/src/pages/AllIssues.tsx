import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { Search, Filter, ArrowUpDown, ChevronRight, Hash, Type as TypeIcon, Download, EyeOff, Eye, X } from 'lucide-react';
import IssueModal from '../components/IssueModal';
import CustomSelect from '../components/CustomSelect';
import { User } from '../App';
import * as XLSX from 'xlsx';

interface AllIssuesProps {
  user: User;
  onCreateIssue: () => void;
  onToast: (msg: string, type: any) => void;
}

const PRIORITY_COLORS: Record<string, string> = { URGENT:'#ff5630', HIGH:'#ff7452', MEDIUM:'#ffab00', LOW:'#36b37e' };

const AllIssues: React.FC<AllIssuesProps> = ({ user, onCreateIssue, onToast }) => {
  const [issues, setIssues]   = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch]   = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterPriority, setFilterPriority] = useState('');
  const [filterProject, setFilterProject] = useState('');
  const [filterSprint, setFilterSprint] = useState('');
  const [filterEpic, setFilterEpic] = useState('');
  const [filterAssignee, setFilterAssignee] = useState('');
  const [filterFromDate, setFilterFromDate] = useState('');
  const [filterToDate, setFilterToDate] = useState('');
  const [hideDone, setHideDone] = useState(false);
  
  const [projects, setProjects] = useState<any[]>([]);
  const [sprints, setSprints] = useState<any[]>([]);
  const [epics, setEpics] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);

  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => { 
    loadIssues(); 
    loadMetadata();
  }, []);

  const loadIssues = async () => {
    setLoading(true);
    try {
      const res = await api.get('/issues');
      setIssues(res?.issues || res || []);
    } catch { }
    finally { setLoading(false); }
  };

  const loadMetadata = async () => {
    try {
      const [pRes, uRes] = await Promise.all([
        api.get('/projects'),
        api.get('/users') // Assuming there's a global users endpoint or I fetch from project
      ]);
      setProjects(pRes?.projects || pRes || []);
      const sortedUsers = (uRes?.users || uRes || []).sort((a: any, b: any) => a.name.localeCompare(b.name));
      setMembers(sortedUsers);

    } catch { }
  };

  // Fetch sprints and epics when project filter changes
  useEffect(() => {
    if (filterProject) {
        api.get(`/sprints?project_id=${filterProject}`).then(res => {
            setSprints(res?.sprints || res || []);
        });
        api.get(`/epics?project_id=${filterProject}`).then(res => {
            setEpics(res?.epics || res || []);
        });
    } else {
        setSprints([]);
        setFilterSprint('');
        setEpics([]);
        setFilterEpic('');
    }
  }, [filterProject]);

  const filtered = issues.filter(i => {
    if (search) {
        const s = search.toLowerCase();
        const matchesTitle = i.title.toLowerCase().includes(s);
        const matchesKey = String(i.project_key + '-' + i.issue_num).toLowerCase().includes(s);
        if (!matchesTitle && !matchesKey) return false;
    }
    if (filterType && i.type !== filterType) return false;
    if (filterPriority && i.priority !== filterPriority) return false;
    if (filterProject && i.project_id !== filterProject) return false;
    if (filterSprint && i.sprint_id !== filterSprint) return false;
    if (filterEpic && i.epic_id !== filterEpic) return false;
    if (filterAssignee && i.assignee_id !== filterAssignee) return false;
    if (hideDone && i.status_is_done) return false;

    if (filterFromDate) {
        if (new Date(i.created_at) < new Date(filterFromDate + 'T00:00:00')) return false;
    }
    if (filterToDate) {
        if (new Date(i.created_at) > new Date(filterToDate + 'T23:59:59')) return false;
    }

    return true;
  });

  const handleExport = () => {
    if (filtered.length === 0) return onToast('No issues to export', 'error');
    
    const data = filtered.map(i => ({
      Key: `${i.project_key}-${i.issue_num}`,
      Summary: i.title,
      Type: i.type,
      Status: i.status_name || i.status,
      Priority: i.priority,
      Assignee: i.assignee_name || 'Unassigned',
      Reporter: i.reporter_name || 'System',
      Created: new Date(i.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
      Project: i.project_name
    }));

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Issues");
    XLSX.writeFile(wb, `protrack_issues_${new Date().toISOString().split('T')[0]}.xlsx`);
    onToast('Exporting to Excel...', 'success');
  };

  return (
    <div className="page active">
      <div className="page-hdr">
        <div className="page-hdr-left">
          <h1>All Issues</h1>
          <p>Global view of all issues across the platform.</p>
        </div>
        <div className="page-hdr-actions">
           <button className="btn btn-default" onClick={() => setShowFilters(!showFilters)}>
              <Filter size={14} /> {showFilters ? 'Hide' : 'Show'} Filters
           </button>
           <button className="btn btn-default" onClick={handleExport}>
              <Download size={14} /> Export to Excel
           </button>
           <button className="btn btn-primary" onClick={onCreateIssue}>Create Issue</button>
        </div>
      </div>

      <div className="issues-filter-bar" style={{ 
          background: 'var(--surface)', 
          padding: '16px', 
          borderRadius: '12px', 
          border: '1px solid var(--border)', 
          marginBottom: '16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px'
      }}>
         <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
            <div className="iss-search" style={{ flex: 1 }}>
                <Search size={14} style={{ color: 'var(--text3)' }} />
                <input placeholder="Search summary or key..." value={search} onChange={e => setSearch(e.target.value)} />
                {search && <X size={14} className="btn-icon" onClick={() => setSearch('')} />}
            </div>
            {showFilters && (
                <button className={`filter-btn ${hideDone ? 'active' : ''}`} onClick={() => setHideDone(!hideDone)}>
                    {hideDone ? <EyeOff size={13} /> : <Eye size={13} />} Hide Done
                </button>
            )}
         </div>

         {showFilters && (
             <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', animation: 'slideDown 0.2s ease' }}>
                <CustomSelect 
                    value={filterProject} 
                    options={[{ value: '', label: 'All Projects' }, ...projects.map(p => ({ value: p.id, label: p.name }))]}
                    onChange={setFilterProject}
                    placeholder="All Projects"
                    style={{ width: 160 }}
                />
                <CustomSelect 
                    value={filterSprint} 
                    options={[{ value: '', label: 'All Sprints' }, ...sprints.map(s => ({ value: s.id, label: s.name }))]}
                    onChange={setFilterSprint}
                    placeholder="All Sprints"
                    style={{ width: 140 }}
                />
                <CustomSelect 
                    value={filterEpic} 
                    options={[{ value: '', label: 'All Epics' }, ...epics.map(e => ({ value: e.id, label: e.name }))]}
                    onChange={setFilterEpic}
                    placeholder="All Epics"
                    style={{ width: 150 }}
                />
                <CustomSelect 
                    value={filterAssignee} 
                    options={[{ value: '', label: 'All Assignees' }, ...members.map(m => ({ value: m.id, label: m.name }))]}
                    onChange={setFilterAssignee}
                    placeholder="All Assignees"
                    style={{ width: 150 }}
                />
                <CustomSelect 
                    value={filterType} 
                    options={[
                        { value: '', label: 'All Types' },
                        { value: 'TASK', label: 'Task' },
                        { value: 'BUG', label: 'Bug' },
                        { value: 'STORY', label: 'Story' }
                    ]}
                    onChange={setFilterType}
                    placeholder="All Types"
                    style={{ width: 130 }}
                />
                <CustomSelect 
                    value={filterPriority} 
                    options={[{ value: '', label: 'All Priorities' }, ...Object.keys(PRIORITY_COLORS).map(p => ({ value: p, label: p }))]}
                    onChange={setFilterPriority}
                    placeholder="All Priorities"
                    style={{ width: 130 }}
                />
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'var(--surface2)', padding: '4px 10px', borderRadius: '6px', border: '1px solid var(--border)' }}>
                    <span style={{ fontSize: '11px', color: 'var(--text3)' }}>From:</span>
                    <input 
                      type="date" 
                      value={filterFromDate} 
                      onChange={e => setFilterFromDate(e.target.value)} 
                      style={{ background: 'transparent', border: 'none', color: 'var(--text1)', fontSize: '12px', outline: 'none' }}
                    />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'var(--surface2)', padding: '4px 10px', borderRadius: '6px', border: '1px solid var(--border)' }}>
                    <span style={{ fontSize: '11px', color: 'var(--text3)' }}>To:</span>
                    <input 
                      type="date" 
                      value={filterToDate} 
                      onChange={e => setFilterToDate(e.target.value)} 
                      style={{ background: 'transparent', border: 'none', color: 'var(--text1)', fontSize: '12px', outline: 'none' }}
                    />
                </div>
                <button className="btn btn-ghost btn-sm" onClick={() => { setSearch(''); setFilterType(''); setFilterPriority(''); setFilterProject(''); setFilterSprint(''); setFilterEpic(''); setFilterAssignee(''); setFilterFromDate(''); setFilterToDate(''); setHideDone(false); }}>Reset</button>
             </div>
         )}
      </div>

      {loading ? (
        <div className="loading-state"><div className="spinner"></div>Fetching platform issues...</div>
      ) : (
        <div className="iss-table-wrap">
          <table className="iss-table">
            <thead>
              <tr>
                <th className="iss-th" style={{ width: '40px' }}><Hash size={12} /></th>
                <th className="iss-th">Key</th>
                <th className="iss-th">Summary</th>
                <th className="iss-th">Status</th>
                <th className="iss-th">Epic / Module</th>
                <th className="iss-th">Assignee</th>
                <th className="iss-th">Priority</th>
                <th className="iss-th">Created (IST)</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(i => (
                <tr key={i.id} className="iss-row" onClick={() => { setSelectedIssueId(i.id); setSelectedProjectId(i.project_id); setIsDrawerOpen(true); }}>
                  <td className="iss-td" style={{ textAlign: 'center' }}>
                    <span title={i.type}>{i.type === 'BUG' ? '🐛' : (i.type === 'STORY' ? '📗' : '📖')}</span>
                  </td>
                  <td className="iss-td"><span className="iss-key">{i.project_key}-{i.issue_num}</span></td>
                  <td className="iss-td iss-title-cell">
                    <div style={{ fontWeight: 600 }}>{i.title}</div>
                    <div style={{ display: 'flex', gap: '6px', marginTop: '4px' }}>
                      <span style={{ fontSize: '10px', color: 'var(--text3)' }}>{i.project_name}</span>
                      {i.sub_module_name && (
                        <span style={{ fontSize: '9px', fontWeight: 700, background: 'var(--blue-bg)', color: 'var(--blue)', borderRadius: 4, textTransform: 'uppercase', padding: '1px 4px' }}>
                          {i.sub_module_name}
                        </span>
                      )}

                    </div>
                  </td>

                  <td className="iss-td">
                    <span className="iss-status" style={{ background: i.status_color + '22', color: i.status_color, borderColor: i.status_color }}>
                        {i.status_name || i.status}
                    </span>
                  </td>
                  <td className="iss-td">
                    {i.epic_name ? (
                      <span style={{ fontSize: '11px', fontWeight: 600, background: (i.epic_color || '#7c3aed') + '18', color: i.epic_color || '#7c3aed', borderRadius: '4px', padding: '3px 8px', whiteSpace: 'nowrap' }}>
                        {i.epic_name}
                      </span>
                    ) : (
                      <span style={{ fontSize: '11px', color: 'var(--text3)' }}>—</span>
                    )}
                  </td>
                  <td className="iss-td">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <div className="av" style={{ width: 22, height: 22 }}>{i.assignee_name?.[0] || '?'}</div>
                      <span style={{ fontSize: '12px' }}>{i.assignee_name || 'Unassigned'}</span>
                    </div>
                  </td>
                  <td className="iss-td">
                    <span className="iss-priority" style={{ color: PRIORITY_COLORS[i.priority] }}>● {i.priority}</span>
                  </td>
                  <td className="iss-td" style={{ color: 'var(--text3)', fontSize: '12px' }}>
                    {new Date(i.created_at).toLocaleString('en-IN', { 
                        timeZone: 'Asia/Kolkata',
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                    })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length === 0 && <div className="dash-empty" style={{ padding: '48px' }}>No issues match your current filters.</div>}
        </div>
      )}

      {selectedIssueId && (
        <IssueModal
          issueId={selectedIssueId}
          isOpen={isDrawerOpen}
          onClose={() => { setIsDrawerOpen(false); setSelectedIssueId(null); }}
          user={user}
          projectId={selectedProjectId!}
          onUpdate={loadIssues}
        />
      )}
    </div>
  );
};

export default AllIssues;
