import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { 
  ClipboardList, Plus, ChevronDown, ChevronRight, Play, 
  CheckCircle, Info, Trash2, Filter, Search, Tag, MoreVertical
} from 'lucide-react';
import IssueModal from '../components/IssueModal';
import CreateSprintModal from '../components/CreateSprintModal';
import CustomSelect from '../components/CustomSelect';
import { User } from '../App';

interface BacklogProps {
  user: User;
  onCreateIssue: () => void;
  onToast: (msg: string, type: any) => void;
}

const TYPE_ICONS: Record<string, string> = { 
  BUG: '🐛', STORY: '📖', SUBTASK: '→', TASK: '✓', EPIC: '⚡' 
};
const PRIORITY_COLORS: Record<string, string> = { 
  URGENT: '#ff5630', HIGH: '#ff7452', MEDIUM: '#ffab00', LOW: '#36b37e' 
};

const Backlog: React.FC<BacklogProps> = ({ user, onCreateIssue, onToast }) => {
  const [projects, setProjects] = useState<any[]>([]);
  const [projectId, setProjectId] = useState('');
  const [sprints, setSprints] = useState<any[]>([]);
  const [backlogIssues, setBacklogIssues] = useState<any[]>([]);
  const [sprintIssues, setSprintIssues]   = useState<Record<string, any[]>>({});
  
  const [loading, setLoading]       = useState(true);
  const [collapsed, setCollapsed]   = useState<Record<string, boolean>>({});

  const currentProjectRole = projects.find(p => p.id === projectId)?.user_project_role;
  const isProjectAdmin = user.role === 'SUPER_ADMIN' || user.role === 'ADMIN';
  
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isCreateSprintOpen, setIsCreateSprintOpen] = useState(false);

  useEffect(() => { initBacklog(); }, []);

  const initBacklog = async () => {
    try {
      const pRes: any = await api.get('/projects');
      const projs = pRes?.projects || pRes || [];
      setProjects(projs);
      if (projs.length > 0) {
        const lastPid = localStorage.getItem('pt_last_project') || projs[0].id;
        setProjectId(lastPid);
        loadProjectBacklog(lastPid);
      }
    } catch { }
    finally { setLoading(false); }
  };

  const loadProjectBacklog = async (pid: string) => {
    localStorage.setItem('pt_last_project', pid);
    setLoading(true);
    try {
      const [sRes, iRes] = await Promise.all([
        api.get(`/sprints?project_id=${pid}`),
        api.get(`/issues?project_id=${pid}`)
      ]);
      const sps: any = sRes?.sprints || sRes || [];
      const allIssues: any = iRes?.issues || iRes || [];
      setSprints(sps);

      const backlog = allIssues.filter((i: any) => !i.sprint_id);
      setBacklogIssues(backlog);

      const sMap: Record<string, any[]> = {};
      sps.forEach((s: any) => {
        sMap[s.id] = allIssues.filter((i: any) => i.sprint_id === s.id);
      });
      setSprintIssues(sMap);
    } catch { }
    finally { setLoading(false); }
  };

  const startSprint = async (sId: string) => {
    try {
      await api.patch(`/sprints/${sId}/start`, {});
      onToast('Sprint started!', 'success');
      loadProjectBacklog(projectId);
    } catch (e: any) { onToast(e.error || 'Failed to start sprint', 'error'); }
  };

  const completeSprint = async (sId: string) => {
    if (!window.confirm('Complete sprint? Incomplete issues will move to backlog.')) return;
    try {
      await api.patch(`/sprints/${sId}/complete`, {});
      onToast('Sprint completed!', 'success');
      loadProjectBacklog(projectId);
    } catch (e: any) { onToast(e.error || 'Failed to complete', 'error'); }
  };

  const updateIssueSprint = async (issueId: string, sprintId: string | null) => {
    try {
      await api.put(`/issues/${issueId}`, { sprint_id: sprintId });
      loadProjectBacklog(projectId);
    } catch { }
  };

  const onDragOver = (e: React.DragEvent) => e.preventDefault();
  const onDrop = (e: React.DragEvent, targetSprintId: string | null) => {
    e.preventDefault();
    const id = e.dataTransfer.getData('issueId');
    if (id) updateIssueSprint(id, targetSprintId);
  };

  const IssueRow = ({ issue }: { issue: any }) => (
    <div 
      className="bl-row" 
      draggable 
      onDragStart={e => e.dataTransfer.setData('issueId', issue.id)}
      onClick={() => { setSelectedIssueId(issue.id); setIsDrawerOpen(true); }}
    >
      <div className="bl-type-badge" style={{ color: PRIORITY_COLORS[issue.priority] }}>{TYPE_ICONS[issue.type]}</div>
      <span className="issue-key">{issue.project_key}-{issue.issue_num}</span>
      <span className="bl-row-title">{issue.title}</span>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        {issue.epic_name && <span className="bl-epic-tag" style={{ color: issue.epic_color }}>{issue.epic_name}</span>}
        {issue.sub_module_name && (
          <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--blue)', background: 'var(--blue-bg)', padding: '1px 5px', borderRadius: '4px' }}>
            {issue.sub_module_name}
          </span>
        )}
      </div>

      <div className="bl-row-right">
        <div className="bl-row-status" style={{ background: 'var(--surface3)', color: 'var(--text2)' }}>{issue.status}</div>
        {issue.assignee_id ? (
          <div className="av" style={{ width: 22, height: 22, fontSize: 10 }}>{issue.assignee_name?.[0].toUpperCase()}</div>
        ) : (
          <div className="av" style={{ width: 22, height: 22, background: 'var(--surface4)', color: 'var(--text3)', fontSize: 10 }}>?</div>
        )}
      </div>
    </div>
  );

  return (
    <div className="page active">
      <div className="page-hdr">
        <div className="page-hdr-left">
          <h1>Backlog</h1>
          <CustomSelect 
            value={projectId} 
            options={projects.map(p => ({ value: p.id, label: p.name }))}
            onChange={val => { setProjectId(val); loadProjectBacklog(val); }}
            placeholder="Select Project"
            style={{ marginTop: 8, width: 220 }}
          />
        </div>
        <div className="page-hdr-actions">
          {isProjectAdmin && (
            <>
              <button className="btn btn-default" onClick={() => setIsCreateSprintOpen(true)}><Plus size={14} /> Create Sprint</button>
              <button className="btn btn-primary" onClick={onCreateIssue}><Plus size={14} /> New Issue</button>
            </>
          )}
        </div>
      </div>

      {loading ? (
        <div className="loading-state"><div className="spinner"></div>Syncing backlog...</div>
      ) : (
        <div className="backlog-container" style={{ marginTop: '20px' }}>
          {sprints.filter(s => s.status !== 'COMPLETED').map(s => (
            <div key={s.id} className="sprint-block" onDragOver={onDragOver} onDrop={e => onDrop(e, s.id)}>
               <div className="sprint-hdr" onClick={() => setCollapsed(prev => ({ ...prev, [s.id]: !prev[s.id] }))}>
                  <div className="sprint-hdr-left">
                     {collapsed[s.id] ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
                     <span className="sprint-hdr-title">{s.name}</span>
                     <span className={`badge ${s.status === 'ACTIVE' ? 'b-green' : 'b-gray'}`} style={{ marginLeft: 8 }}>{s.status}</span>
                     <span className="sprint-hdr-meta">{(sprintIssues[s.id] || []).length} issues</span>
                  </div>
                  <div className="sprint-hdr-right" onClick={e => e.stopPropagation()}>
                     {isProjectAdmin && s.status === 'PLANNED' && <button className="btn btn-success btn-xs" onClick={() => startSprint(s.id)}><Play size={10} /> Start Sprint</button>}
                     {isProjectAdmin && s.status === 'ACTIVE' && <button className="btn btn-primary btn-xs" onClick={() => completeSprint(s.id)}><CheckCircle size={10} /> Complete</button>}
                  </div>
               </div>
               {!collapsed[s.id] && (
                 <div className="sprint-issues">
                    {(sprintIssues[s.id] || []).map(i => <IssueRow key={i.id} issue={i} />)}
                    {(sprintIssues[s.id] || []).length === 0 && <div className="sprint-empty">Drag issues here</div>}
                 </div>
               )}
            </div>
          ))}

          <div className="sprint-block" style={{ marginTop: '14px' }} onDragOver={onDragOver} onDrop={e => onDrop(e, null)}>
            <div className="sprint-hdr" style={{ cursor: 'default' }}>
              <div className="sprint-hdr-left">
                <span className="sprint-hdr-title" style={{ fontSize: '15px' }}>Backlog</span>
                <span className="sprint-hdr-meta" style={{ marginLeft: 12 }}>{backlogIssues.length} issues</span>
              </div>
            </div>
            <div className="backlog-list">
              {backlogIssues.map(i => <IssueRow key={i.id} issue={i} />)}
              {backlogIssues.length === 0 && <div className="dash-empty">Backlog is empty.</div>}
            </div>
          </div>
        </div>
      )}

      {selectedIssueId && (
        <IssueModal
          issueId={selectedIssueId}
          isOpen={isDrawerOpen}
          onClose={() => { setIsDrawerOpen(false); setSelectedIssueId(null); }}
          user={user}
          projectId={projectId}
          onUpdate={() => loadProjectBacklog(projectId)}
        />
      )}
      {isCreateSprintOpen && (
        <CreateSprintModal 
          isOpen={isCreateSprintOpen}
          onClose={() => setIsCreateSprintOpen(false)}
          projectId={projectId}
          onCreated={() => loadProjectBacklog(projectId)}
          onToast={onToast}
        />
      )}
    </div>
  );
};

export default Backlog;
