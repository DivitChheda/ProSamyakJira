import React, { useState, useEffect, useRef } from 'react';
import api from '../services/api';
import { 
  X, Trash2, Send, Link, MoreHorizontal, Clock, Calendar, 
  CheckSquare, MessageSquare, Activity, User as UserIcon, Type, Hash 
} from 'lucide-react';
import { User } from '../App';

interface IssueDrawerProps {
  issueId: string;
  isOpen: boolean;
  onClose: () => void;
  user: User;
  projectId: string;
  onUpdate: () => void;
}

const PRIORITY_COLORS: Record<string, string> = { URGENT:'#ff5630', HIGH:'#ff7452', MEDIUM:'#ffab00', LOW:'#36b37e' };

const IssueDrawer: React.FC<IssueDrawerProps> = ({ issueId, isOpen, onClose, user, projectId, onUpdate }) => {
  const [issue, setIssue]     = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [comment, setComment] = useState('');
  const [activity, setActivity] = useState<any[]>([]);
  const [members, setMembers]   = useState<any[]>([]);
  const [statuses, setStatuses] = useState<any[]>([]);
  const drawerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen && issueId) loadIssue();
    else setIssue(null);
  }, [isOpen, issueId]);

  const loadIssue = async () => {
    setLoading(true);
    try {
      const [iRes, aRes, mRes, sRes] = await Promise.all([
        api.get(`/issues/${issueId}`),
        api.get(`/issues/${issueId}/activity`),
        api.get(`/projects/${projectId}`),
        api.get(`/projects/${projectId}/statuses`)
      ]);
      setIssue(iRes?.issue || iRes || null);
      setActivity(aRes?.activities || aRes || []);
      setMembers(mRes?.project?.members || []);
      setStatuses(sRes?.statuses || sRes || []);
    } catch { }
    finally { setLoading(false); }
  };

  const updateField = async (f: string, v: any) => {
    if (!issue) return;
    const old = issue[f];
    setIssue({ ...issue, [f]: v });
    try {
      await api.put(`/issues/${issueId}`, { [f]: v });
      onUpdate();
    } catch { setIssue({ ...issue, [f]: old }); }
  };

  const addComment = async () => {
    if (!comment.trim()) return;
    try {
      await api.post(`/issues/${issueId}/comments`, { text: comment });
      setComment('');
      loadIssue();
    } catch { }
  };

  const deleteIssue = async () => {
    if (!window.confirm('Are you sure you want to delete this issue?')) return;
    try {
      await api.delete(`/issues/${issueId}`);
      onClose();
      onUpdate();
    } catch { }
  };

  const timeAgo = (d: string) => {
    const diff = Date.now() - new Date(d).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return new Date(d).toLocaleDateString();
  };

  if (!isOpen) return null;

  return (
    <>
      <div className={`drawer-bg ${isOpen ? 'open' : ''}`} onClick={onClose} />
      <div className={`drawer ${isOpen ? 'open' : ''}`} ref={drawerRef}>
        <div className="drawer-topbar">
          <div className="drawer-topbar-left">
            <span className="drawer-type-icon">{issue?.type === 'BUG' ? '🐛' : '📖'}</span>
            <span className="drawer-issue-key">{issue?.project_key}-{issue?.issue_num}</span>
          </div>
          <div className="drawer-topbar-right">
            {user.role === 'ADMIN' && <button className="drawer-close" onClick={deleteIssue} title="Delete"><Trash2 size={16} /></button>}
            <button className="drawer-close" onClick={onClose}><X size={18} /></button>
          </div>
        </div>

        {loading ? (
          <div className="loading-state" style={{ height: 'calc(100vh - 48px)' }}><div className="spinner"></div></div>
        ) : (
          <div className="drawer-body">
            <div className="drawer-main">
              <div 
                className="dr-title" 
                contentEditable={true} 
                suppressContentEditableWarning 
                onBlur={(e) => updateField('title', e.currentTarget.innerText)}
              >
                {issue?.title}
              </div>

              <div className="dr-section-label"><Clock size={12} /> Description</div>
              <div 
                className="desc-box" 
                contentEditable={true} 
                suppressContentEditableWarning 
                onBlur={(e) => updateField('description', e.currentTarget.innerHTML)}
                dangerouslySetInnerHTML={{ __html: issue?.description || 'No description yet...' }}
              />

              <div className="dr-section-label"><Activity size={12} /> Activity</div>
              <div className="timeline">
                <div className="comment-input-row" style={{ marginBottom: '16px' }}>
                  <div className="av" style={{ width: 32, height: 32 }}>{user.name[0].toUpperCase()}</div>
                  <div style={{ flex: 1 }}>
                     <textarea 
                       className="comment-input" 
                       placeholder="Add a comment..." 
                       value={comment} 
                       onChange={e => setComment(e.target.value)}
                       onKeyDown={e => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), addComment())}
                     />
                     <div style={{ marginTop: '5px', fontSize: '11px', color: 'var(--text3)' }}>
                        <strong>Pro-tip:</strong> press M to comment
                     </div>
                  </div>
                </div>

                {activity.map(a => (
                  <div key={a.id} className="timeline-item">
                    <div className="av" style={{ width: 28, height: 28 }}>{a.user_name[0].toUpperCase()}</div>
                    <div className="timeline-content">
                       <div className="timeline-header">
                          <strong>{a.user_name}</strong>
                          <span className="timeline-time">
                            {new Date(a.created_at).toLocaleString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' })}
                          </span>
                       </div>
                       <div className="timeline-body">
                          {a.type === 'COMMENT' ? a.text : `${a.action} ${a.field || ''} to ${a.new_value}`}
                       </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <aside className="drawer-sidebar">
              <div className="sidebar-field">
                <div className="sidebar-field-label">Status</div>
                <select 
                  className="status-dropdown" 
                  value={issue?.status} 
                  onChange={e => updateField('status', e.target.value)}
                  style={{ 
                    background: statuses.find(s => s.key_code === issue?.status)?.color + '22',
                    borderColor: statuses.find(s => s.key_code === issue?.status)?.color,
                    color: statuses.find(s => s.key_code === issue?.status)?.color
                  }}
                >
                  {statuses.map(s => <option key={s.key_code} value={s.key_code}>{s.name}</option>)}
                </select>
              </div>

              <div className="sidebar-field">
                <div className="sidebar-field-label">Assignee</div>
                <div className="sidebar-field-val">
                  <select className="fsel" style={{ border: 'none', background: 'transparent', padding: 0 }} value={issue?.assignee_id || ''} onChange={e => updateField('assignee_id', e.target.value || null)}>
                    <option value="">Unassigned</option>
                    {members.filter(m => m.is_active || m.id === issue?.assignee_id).map(m => (
                      <option key={m.id} value={m.id}>
                        {m.name} {!m.is_active ? '(Inactive)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="sidebar-field">
                <div className="sidebar-field-label">Priority</div>
                <div className="sidebar-field-val">
                  <select className="fsel" value={issue?.priority} onChange={e => updateField('priority', e.target.value)}>
                    {Object.keys(PRIORITY_COLORS).map(p => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
              </div>

              <div className="sidebar-divider" />

              <div className="sidebar-field">
                <div className="sidebar-field-label">Estimated Hours</div>
                <input 
                  type="number" 
                  className="fi" 
                  style={{ width: '60px' }} 
                  value={issue?.story_points || ''} 
                  onChange={e => updateField('story_points', e.target.value)} 
                />
              </div>

              <div className="sidebar-field">
                <div className="sidebar-field-label">Sprint</div>
                <div className="sidebar-field-val" style={{ fontSize: '11px', color: 'var(--text2)' }}>
                   {issue?.sprint_name || 'None'}
                </div>
              </div>

              <div className="sidebar-field" style={{ marginTop: 'auto' }}>
                 <div style={{ fontSize: '10px', color: 'var(--text3)' }}>
                    Created {issue ? new Date(issue.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : ''}
                    <br/>
                    Updated {issue ? new Date(issue.updated_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : ''}
                 </div>
              </div>
            </aside>
          </div>
        )}
      </div>
    </>
  );
};

export default IssueDrawer;
