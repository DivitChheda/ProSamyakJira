import React, { useState, useEffect, useRef } from 'react';
import api from '../services/api';
import { Search, Plus, Eye, EyeOff, Settings, Filter, X, Pencil, Check as CheckIcon, Trash2 } from 'lucide-react';
import IssueModal from '../components/IssueModal';
import CustomSelect from '../components/CustomSelect';
import { User, PageId } from '../App';

interface BoardProps {
  user: User;
  onCreateIssue: () => void;
  onToast: (msg: string, type: any) => void;
}

const PRIORITY_COLORS: Record<string, string> = {
  URGENT: '#ff5630', HIGH: '#ff7452', MEDIUM: '#ffab00', LOW: '#36b37e'
};

const Board: React.FC<BoardProps> = ({ user, onCreateIssue, onToast }) => {
  const [projects, setProjects] = useState<any[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [sprints, setSprints] = useState<any[]>([]);
  const [selectedSprintId, setSelectedSprintId] = useState<string>('');
  const [issues, setIssues] = useState<any[]>([]);
  const [statuses, setStatuses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [search, setSearch] = useState('');
  const [hideDone, setHideDone] = useState(false);
  const [filterAssignee, setFilterAssignee] = useState('');
  const [filterPriority, setFilterPriority] = useState('');
  const [filterFromDate, setFilterFromDate] = useState('');
  const [filterToDate, setFilterToDate] = useState('');
  const [members, setMembers] = useState<any[]>([]);
  
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [isAddingStatus, setIsAddingStatus] = useState(false);
  const [newStatusName, setNewStatusName] = useState('');

  // Inline editing state for status column names
  const [editingStatusKey, setEditingStatusKey] = useState<string | null>(null);
  const [editingStatusName, setEditingStatusName] = useState('');

  const [draggedCol, setDraggedCol] = useState<string | null>(null);

  const currentProjectRole = members.find(m => m.id === user.id)?.project_role;
  const isProjectAdmin = user.role === 'SUPER_ADMIN' || user.role === 'ADMIN';


  useEffect(() => { initBoard(); }, []);

  const initBoard = async () => {
    try {
      const res = await api.get('/projects');
      const projs = res?.projects || res || [];
      setProjects(projs);
      if (projs.length > 0) {
        const lastPid = localStorage.getItem('pt_last_project') || projs[0].id;
        setSelectedProjectId(lastPid);
        await loadProjectData(lastPid);
      }
    } catch { }
    finally { setLoading(false); }
  };

  const loadProjectData = async (pid: string) => {
    localStorage.setItem('pt_last_project', pid);
    try {
      const [spRes, stRes, pRes] = await Promise.all([
        api.get(`/sprints?project_id=${pid}`),
        api.get(`/projects/${pid}/statuses`),
        api.get(`/projects/${pid}`),
      ]);
      const spList = spRes?.sprints || spRes || [];
      const stList = stRes?.statuses || stRes || [];
      const sorted = (pRes?.project?.members || []).sort((a: any, b: any) => a.name.localeCompare(b.name));
      
      setSprints(spList);
      setStatuses(stList);
      setMembers(sorted);
      
      const active = spList.find((s: any) => s.status === 'ACTIVE');
      const newSprintId = active?.id || (spList.length > 0 ? spList[0].id : '');
      setSelectedSprintId(newSprintId);
      await loadIssues(pid, newSprintId);
    } catch { }
  };

  const loadIssues = async (pid: string, sprintId?: string) => {
    setLoading(true);
    try {
      let url = `/issues?project_id=${pid}`;
      const sid = sprintId !== undefined ? sprintId : selectedSprintId;
      if (sid) url += `&sprint_id=${sid}`;
      const data = await api.get(url);
      setIssues(data?.issues || data || []);
    } catch { }
    finally { setLoading(false); }
  };

  // Card DND
  const onCardDragStart = (e: React.DragEvent, issue: any) => {
    e.dataTransfer.setData('issueId', issue.id);
    e.dataTransfer.setData('oldStatus', issue.status);
    e.dataTransfer.effectAllowed = 'move';
  };

  const onCardDrop = async (e: React.DragEvent, newStatus: string) => {
    e.preventDefault();
    const issueId = e.dataTransfer.getData('issueId');
    const oldStatus = e.dataTransfer.getData('oldStatus');
    if (!issueId || newStatus === oldStatus) return;

    // Optimistic update
    setIssues(prev => prev.map(i => i.id === issueId ? { ...i, status: newStatus } : i));
    try {
      await api.patch(`/issues/${issueId}/status`, { status: newStatus });
      onToast('Issue status updated', 'success');
    } catch {
      onToast('Failed to update status', 'error');
      loadIssues(selectedProjectId);
    }
  };

  // Column DND
  const onColDragStart = (e: React.DragEvent, colKey: string) => {
    if (e.target !== e.currentTarget) return; // Only if dragging the header area
    setDraggedCol(colKey);
  };

  const onColDragOver = (e: React.DragEvent) => e.preventDefault();

  const onColDrop = async (e: React.DragEvent, targetColKey: string) => {
    if (!draggedCol || draggedCol === targetColKey) return;
    const newStatuses = [...statuses];
    const dragIdx = newStatuses.findIndex(s => s.key_code === draggedCol);
    const dropIdx = newStatuses.findIndex(s => s.key_code === targetColKey);
    const [moved] = newStatuses.splice(dragIdx, 1);
    newStatuses.splice(dropIdx, 0, moved);
    
    // Update local state
    setStatuses(newStatuses.map((s, idx) => ({ ...s, position: (idx + 1) * 10 })));
    setDraggedCol(null);
    
    // Persist position
    try {
      await Promise.all(newStatuses.map((s, idx) => 
        api.post(`/projects/${selectedProjectId}/statuses`, { ...s, position: (idx + 1) * 10 })
      ));
    } catch { onToast('Failed to save order', 'error'); }
  };
  const handleSaveStatus = async () => {
    if (!newStatusName.trim()) {
      setIsAddingStatus(false);
      return;
    }
    const keyCode = newStatusName.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_').slice(0, 50);
    const position = (statuses.length + 1) * 10;
    try {
      await api.post(`/projects/${selectedProjectId}/statuses`, {
        key_code: keyCode,
        name: newStatusName.trim(),
        color: '#8b949e',
        position,
        is_done: false
      });
      setNewStatusName('');
      setIsAddingStatus(false);
      loadProjectData(selectedProjectId);
      onToast('Status added', 'success');
    } catch {
      onToast('Failed to add status', 'error');
    }
  };

  // Inline rename handler for status columns
  const handleStartEdit = (col: any) => {
    setEditingStatusKey(col.key_code);
    setEditingStatusName(col.name);
  };

  const handleSaveEdit = async () => {
    if (!editingStatusKey) return;
    const col = statuses.find((s: any) => s.key_code === editingStatusKey);
    if (!col) return;
    const trimmed = editingStatusName.trim();
    if (!trimmed || trimmed === col.name) {
      setEditingStatusKey(null);
      return;
    }
    // Optimistic update
    setStatuses(prev => prev.map(s => s.key_code === editingStatusKey ? { ...s, name: trimmed } : s));
    setEditingStatusKey(null);
    try {
      await api.post(`/projects/${selectedProjectId}/statuses`, {
        key_code: col.key_code,
        name: trimmed,
        color: col.color,
        position: col.position,
        is_done: col.is_done
      });
      onToast('Status renamed', 'success');
    } catch {
      onToast('Failed to rename status', 'error');
      loadProjectData(selectedProjectId);
    }
  };

  const handleCancelEdit = () => {
    setEditingStatusKey(null);
    setEditingStatusName('');
  };

  // Delete status handler
  const handleDeleteStatus = async (keyCode: string) => {
    const col = statuses.find((s: any) => s.key_code === keyCode);
    if (!col) return;
    if (col.is_done) {
      onToast('Cannot delete the done status', 'error');
      return;
    }
    const issuesInCol = issues.filter(i => i.status === keyCode).length;
    if (issuesInCol > 0) {
      onToast(`Cannot delete — ${issuesInCol} issue(s) are using this status`, 'error');
      return;
    }
    if (!confirm(`Delete status "${col.name}"? This cannot be undone.`)) return;
    try {
      await api.delete(`/projects/${selectedProjectId}/statuses/${keyCode}`);
      loadProjectData(selectedProjectId);
      onToast('Status deleted', 'success');
    } catch {
      onToast('Failed to delete status', 'error');
    }
  };

  const filteredIssues = (statusKey: string) => {
    return issues.filter(i => {
      if (i.status !== statusKey) return false;
      if (search) {
        const s = search.toLowerCase();
        const matchesTitle = i.title.toLowerCase().includes(s);
        const matchesKey = String(i.project_key + '-' + i.issue_num).toLowerCase().includes(s);
        const matchesNum = String(i.issue_num).includes(s);
        if (!matchesTitle && !matchesKey && !matchesNum) return false;
      }
      if (filterAssignee && i.assignee_id !== filterAssignee) return false;
      if (filterPriority && i.priority !== filterPriority) return false;

      if (filterFromDate) {
        if (new Date(i.created_at) < new Date(filterFromDate + 'T00:00:00')) return false;
      }
      if (filterToDate) {
        if (new Date(i.created_at) > new Date(filterToDate + 'T23:59:59')) return false;
      }

      return true;
    });
  };

  const visibleStatuses = hideDone ? statuses.filter(s => !s.is_done) : statuses;

  return (
    <div className="page active board-page">
      <div className="page-hdr">
        <div className="page-hdr-left">
          <h1>Scrum Board</h1>
          <div className="board-selectors">
            <CustomSelect 
              value={selectedProjectId} 
              options={projects.map(p => ({ value: p.id, label: p.name }))}
              onChange={val => { setSelectedProjectId(val); loadProjectData(val); }}
              placeholder="Select Project"
              style={{ width: 200 }}
            />
            <CustomSelect 
              value={selectedSprintId} 
              options={[
                { value: '', label: 'All Issues' },
                ...sprints.map(s => ({ value: s.id, label: `${s.name} (${s.status})` }))
              ]}
              onChange={val => { setSelectedSprintId(val); loadIssues(selectedProjectId, val); }}
              placeholder="Select Sprint"
              style={{ width: 220 }}
            />
            <div className="board-search-wrap" style={{ flex: 1, minWidth: 200, marginLeft: 16 }}>
               <Search size={13} style={{ color: 'var(--text3)' }} />
               <input 
                 className="board-search-input" 
                 placeholder="Search board (title, key, or #num)..." 
                 value={search} 
                 onChange={e => setSearch(e.target.value)} 
               />
               {search && <X size={12} className="btn-icon" style={{ cursor: 'pointer' }} onClick={() => setSearch('')} />}
            </div>
          </div>
        </div>
        <div className="page-hdr-actions">
           <button className="btn btn-default" onClick={() => setShowFilters(!showFilters)} title="Toggle Filters">
             <Filter size={14} /> Filters
           </button>
           <button className="btn btn-default" title="Board Settings"><Settings size={14} /></button>
           {isProjectAdmin && (
             <button className="btn btn-primary" onClick={onCreateIssue}><Plus size={14} /> Create Issue</button>
           )}
        </div>
      </div>

      {showFilters && (
        <div className="board-toolbar" style={{ animation: 'slideDown 0.2s ease', justifyContent: 'flex-start', gap: 12 }}>
           <CustomSelect 
             value={filterAssignee} 
             options={[
               { value: '', label: 'All Assignees' },
               ...members.map(m => ({ value: m.id, label: m.name }))
             ]}
             onChange={setFilterAssignee}
             placeholder="All Assignees"
             style={{ width: 160 }}
           />
           <CustomSelect 
             value={filterPriority} 
             options={[
               { value: '', label: 'All Priorities' },
               ...Object.keys(PRIORITY_COLORS).map(p => ({ value: p, label: p }))
             ]}
             onChange={setFilterPriority}
             placeholder="All Priorities"
             style={{ width: 140 }}
           />
            <button className={`filter-btn ${hideDone ? 'active' : ''}`} onClick={() => setHideDone(!hideDone)}>
              {hideDone ? <EyeOff size={13} /> : <Eye size={13} />} Hide Done
            </button>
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
            <button className="btn btn-ghost btn-sm" onClick={() => { setFilterAssignee(''); setFilterPriority(''); setFilterFromDate(''); setFilterToDate(''); setHideDone(false); }}>Reset</button>
        </div>
      )}

      {loading ? (
        <div className="loading-state"><div className="spinner"></div>Syncing board...</div>
      ) : (
        <div className="board-container">
          {visibleStatuses.map(col => (
            <div
              key={col.key_code}
              className={`k-col ${draggedCol === col.key_code ? 'dragging' : ''}`}
              onDragOver={onColDragOver}
              onDrop={(e) => {
                if (draggedCol) onColDrop(e, col.key_code);
                else onCardDrop(e, col.key_code);
              }}
              draggable
              onDragStart={(e) => onColDragStart(e, col.key_code)}
            >
              <div className="k-col-hdr">
                <div className="k-col-title-row">
                  <div className="k-col-dot" style={{ background: col.color }}></div>
                  {editingStatusKey === col.key_code ? (
                    <input
                      autoFocus
                      className="k-col-edit-input"
                      value={editingStatusName}
                      onChange={e => setEditingStatusName(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') handleSaveEdit();
                        if (e.key === 'Escape') handleCancelEdit();
                      }}
                      onBlur={handleSaveEdit}
                      onClick={e => e.stopPropagation()}
                    />
                  ) : (
                    <span
                      className="k-col-name"
                      onDoubleClick={() => isProjectAdmin && handleStartEdit(col)}
                      title={isProjectAdmin ? 'Double-click to rename' : ''}
                    >
                      {col.name}
                    </span>
                  )}
                  <span className="k-col-cnt">{filteredIssues(col.key_code).length}</span>
                  {isProjectAdmin && editingStatusKey !== col.key_code && (
                    <div className="k-col-actions">
                      <button
                        className="k-col-action-btn"
                        onClick={(e) => { e.stopPropagation(); handleStartEdit(col); }}
                        title="Rename status"
                      >
                        <Pencil size={11} />
                      </button>
                      {!col.is_done && (
                        <button
                          className="k-col-action-btn k-col-action-delete"
                          onClick={(e) => { e.stopPropagation(); handleDeleteStatus(col.key_code); }}
                          title="Delete status"
                        >
                          <Trash2 size={11} />
                        </button>
                      )}
                    </div>
                  )}
                </div>
                {isProjectAdmin && (
                  <button className="k-add-col" onClick={onCreateIssue} title="Quick Create">+</button>
                )}
              </div>
              
              <div className="k-cards">
                {filteredIssues(col.key_code).map(issue => (
                  <div
                    key={issue.id}
                    className="k-card"
                    draggable
                    onDragStart={(e) => onCardDragStart(e, issue)}
                    onClick={() => { setSelectedIssueId(issue.id); setIsDrawerOpen(true); }}
                  >
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 4 }}>
                      {issue.epic_name && (
                        <div className="k-card-epic" style={{ color: issue.epic_color }}>{issue.epic_name}</div>
                      )}
                      {issue.sub_module_name && (
                        <div style={{ fontSize: '9px', fontWeight: 700, padding: '2px 6px', background: 'var(--blue-bg)', color: 'var(--blue)', borderRadius: '4px', textTransform: 'uppercase' }}>
                          {issue.sub_module_name}
                        </div>
                      )}
                    </div>

                    <div className="k-card-title">{issue.title}</div>
                    <div className="k-card-bottom">
                      <div className="k-card-id">{issue.project_key}-{issue.issue_num}</div>
                      <div className="k-card-right">
                        <div className="k-priority-dot" style={{ background: PRIORITY_COLORS[issue.priority] }} title={issue.priority}></div>
                        {issue.story_points > 0 && (
                          <div title="Estimated Hours" style={{ 
                            fontSize: '10px', fontWeight: 600, padding: '2px 5px', 
                            background: 'var(--surface3)', borderRadius: '10px', 
                            color: 'var(--text1)', minWidth: '18px', textAlign: 'center'
                          }}>
                            {issue.story_points}
                          </div>
                        )}
                        {issue.assignee_name && (
                          <div className="av" style={{ width: 20, height: 20, fontSize: 9 }}>
                            {issue.assignee_name[0].toUpperCase()}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
          {isAddingStatus ? (
            <div className="rep-chart-card" style={{ minWidth: 240, padding: 12, height: 'fit-content' }}>
               <input 
                 autoFocus
                 className="finput"
                 style={{ width: '100%', marginBottom: 8 }}
                 placeholder="Status Column Name..."
                 value={newStatusName}
                 onChange={e => setNewStatusName(e.target.value)}
                 onKeyDown={e => {
                   if (e.key === 'Enter') handleSaveStatus();
                   if (e.key === 'Escape') setIsAddingStatus(false);
                 }}
               />
               <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn btn-primary btn-sm" onClick={handleSaveStatus}>Save</button>
                  <button className="btn btn-default btn-sm" onClick={() => setIsAddingStatus(false)}>Cancel</button>
               </div>
            </div>
          ) : (
            isProjectAdmin && (
              <button className="btn-ghost" style={{ minWidth: 200, height: 40, borderStyle: 'dashed' }} onClick={() => setIsAddingStatus(true)}>
                <Plus size={14} /> Add Status
              </button>
            )
          )}
        </div>
      )}

      {selectedIssueId && (
        <IssueModal
          issueId={selectedIssueId}
          isOpen={isDrawerOpen}
          onClose={() => { setIsDrawerOpen(false); setSelectedIssueId(null); }}
          user={user}
          projectId={selectedProjectId}
          onUpdate={() => loadIssues(selectedProjectId)}
        />
      )}
    </div>
  );
};

export default Board;
