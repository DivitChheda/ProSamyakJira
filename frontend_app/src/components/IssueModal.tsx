import React, { useState, useEffect, useRef } from 'react';
import api from '../services/api';
import { 
  X, Trash2, Send, Clock, Activity, 
  Calendar, User as UserIcon, Type, Layers, BarChart3,
  Paperclip, File, FileText, Image, MoreVertical, Download, Upload, Plus
} from 'lucide-react';

import CustomSelect from './CustomSelect';
import LogWorkModal from './LogWorkModal';
import { User } from '../App';

interface IssueModalProps {
  issueId: string;
  isOpen: boolean;
  onClose: () => void;
  user: User;
  projectId: string;
  onUpdate: () => void;
}

const PRIORITY_COLORS: Record<string, string> = { URGENT: '#ff5630', HIGH: '#ff7452', MEDIUM: '#ffab00', LOW: '#36b37e' };

const IssueModal: React.FC<IssueModalProps> = ({ issueId, isOpen, onClose, user, projectId, onUpdate }) => {
  const [issue, setIssue] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [comment, setComment] = useState('');
  const [activity, setActivity] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [statuses, setStatuses] = useState<any[]>([]);
  const [epics, setEpics] = useState<any[]>([]);
  const [isLogWorkOpen, setIsLogWorkOpen] = useState(false);
  const [attachments, setAttachments] = useState<any[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [subModules, setSubModules] = useState<any[]>([]);
  const [subModuleSuggestions, setSubModuleSuggestions] = useState<string[]>([]);
  const [isSubModulePickerOpen, setIsSubModulePickerOpen] = useState(false);
  const [subModuleSearch, setSubModuleSearch] = useState('');
  const modalRef = useRef<HTMLDivElement>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen && issueId) loadData();
    else {
      setIssue(null);
      setLoading(true);
    }
  }, [isOpen, issueId]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [iRes, mRes, sRes, eRes] = await Promise.all([
        api.get(`/issues/${issueId}`),
        api.get(`/projects/${projectId}`),
        api.get(`/projects/${projectId}/statuses`),
        api.get(`/epics?project_id=${projectId}`)
      ]);
      const fetchedIssue = iRes?.issue || iRes || null;
      setIssue(fetchedIssue);
      
      // Merge comments and activities into a single timeline
      const combined = [
        ...(fetchedIssue?.activities || []),
        ...(fetchedIssue?.comments || []).map((c: any) => ({
          ...c,
          type: 'COMMENT',
          user_name: c.author_name,
          user_color: c.author_color,
          text: c.content
        }))
      ].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      
      setActivity(combined);
      const sortedMembers = (mRes?.project?.members || []).sort((a: any, b: any) => a.name.localeCompare(b.name));
      setMembers(sortedMembers);

      setStatuses(sRes?.statuses || sRes || []);
      setEpics(eRes?.epics || []);
      
      const aRes = await api.get(`/attachments/${issueId}`);
      setAttachments(aRes?.attachments || []);

      if (fetchedIssue?.epic_id) {
         loadSubModules(fetchedIssue.epic_id, fetchedIssue.epic_name);
      }
    } catch (err) {

      console.error("Failed to load issue data:", err);
    } finally {
      setLoading(false);
    }
  };

  const updateField = async (f: string, v: any) => {
    if (!issue) return;
    const old = issue[f];
    setIssue({ ...issue, [f]: v });
    try {
      await api.put(`/issues/${issueId}`, { [f]: v });
      if (f === 'epic_id') {
        if (v) {
          const ep = epics.find(e => e.id === v);
          loadSubModules(v, ep?.name);
        } else {
          setSubModules([]);
          setIssue(prev => ({ ...prev, sub_module_id: null, sub_module_name: null }));
        }
      }
      onUpdate();
    } catch {
      setIssue({ ...issue, [f]: old });
    }
  };

  const loadSubModules = async (eid: string, name?: string) => {
    try {
      const res: any = await api.get(`/submodules?epic_id=${eid}&epic_name=${name || ''}`);
      setSubModules(res.sub_modules || []);
      setSubModuleSuggestions(res.suggestions || []);
    } catch { }
  };

  const handleCreateSubModule = async (name: string) => {
    if (!name || !issue?.epic_id) return;
    try {
      const res: any = await api.post('/submodules', { epic_id: issue.epic_id, project_id: projectId, name });
      updateField('sub_module_id', res.id);
      loadSubModules(issue.epic_id);
      setSubModuleSearch('');
      setIsSubModulePickerOpen(false);
    } catch { }
  };


  const addComment = async () => {
    if (!comment.trim()) return;
    try {
      await api.post(`/issues/${issueId}/comments`, { content: comment });
      setComment('');
      loadData();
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

  const handleFileUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setIsUploading(true);
    try {
      for (const file of Array.from(files)) {
        const formData = new FormData();
        formData.append('file', file);
        await api.post(`/attachments/upload/${issueId}`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
      }
      const aRes = await api.get(`/attachments/${issueId}`);
      setAttachments(aRes?.attachments || []);
    } catch (err) {
      console.error("Upload failed:", err);
    } finally {
      setIsUploading(false);
    }
  };

  const deleteAttachment = async (id: string) => {
    if (!window.confirm('Delete this attachment?')) return;
    try {
      await api.delete(`/attachments/${id}`);
      setAttachments(prev => prev.filter(a => a.id !== id));
    } catch { }
  };

  const timeAgo = (d: string) => {
    const diff = Date.now() - new Date(d).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return new Intl.DateTimeFormat('en-IN', { month: '2-digit', day: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }).format(new Date(d));
  };

  const currentMember = members.find(m => m.id === user.id);
  const isProjectAdmin = user.role === 'SUPER_ADMIN' || (currentMember as any)?.project_role === 'ADMIN';

  if (!isOpen) return null;

  const admins = members.filter(m => m.role === 'ADMIN' || m.role === 'SUPER_ADMIN');
  const developers = members.filter(m => m.role === 'DEVELOPER' || m.role === 'STANDARD'); 
  const unitTesterOptions = admins; 
  const finalTesterOptions = admins;


  return (
    <div className="modal-overlay" onClick={onClose} style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20
    }}>
      <div className="modal-content" onClick={e => e.stopPropagation()} style={{
        background: 'var(--surface)', width: '100%', maxWidth: '1200px', height: '90vh',
        borderRadius: '12px', display: 'flex', flexDirection: 'column', overflow: 'hidden',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)', border: '1px solid var(--border)'
      }}>
        {/* Header */}
        <div className="modal-header" style={{
          padding: '16px 24px', borderBottom: '1px solid var(--border)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--surface2)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className={`type-badge ${issue?.type}`} style={{ 
              width: 28, height: 28, borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: issue?.type === 'BUG' ? '#ff5630' : issue?.type === 'STORY' ? '#00b8d9' : '#4c9aff',
              color: 'white'
            }}>
              {issue?.type === 'BUG' ? '🐛' : issue?.type === 'STORY' ? '📖' : '✓'}
            </div>
            <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--text3)' }}>{issue?.project_key}-{issue?.issue_num}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {isProjectAdmin && (
              <button className="icon-btn danger" onClick={deleteIssue} title="Delete">
                <Trash2 size={18} />
              </button>
            )}
            <button className="icon-btn" onClick={onClose}>
              <X size={20} />
            </button>
          </div>
        </div>

        {loading ? (
          <div className="loading-state" style={{ flex: 1 }}><div className="spinner"></div></div>
        ) : (
          <div className="modal-body" style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
            {/* Left Column (70%) */}
            <div className="modal-main" style={{ flex: '0 0 70%', overflowY: 'auto', padding: '32px 40px', borderRight: '1px solid var(--border)' }}>
              {/* Title */}
              <div 
                className="editable-h1" 
                style={{ 
                  width: '100%', fontSize: 28, fontWeight: 700, marginBottom: 24, 
                  border: 'none', background: 'transparent', color: 'var(--text1)',
                  padding: '4px 8px', borderRadius: 6
                }}
              >
                {issue?.title}
              </div>

              {/* Description */}
              <div style={{ marginBottom: 40 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, color: 'var(--text2)', marginBottom: 12 }}>
                  <Type size={14} /> Description
                </div>
                <div 
                  className="desc-editor" 
                  dangerouslySetInnerHTML={{ __html: issue?.description || 'No description provided.' }}
                  style={{ 
                    minHeight: 120, padding: 16, borderRadius: 8, background: 'var(--surface2)', 
                    border: '1px solid var(--border)', lineHeight: 1.6, color: 'var(--text1)'
                  }}
                />
              </div>

              {/* Attachments Section */}
              <div style={{ marginBottom: 40 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, color: 'var(--text2)' }}>
                    <Paperclip size={14} /> Attachments
                  </div>
                  <button className="btn btn-ghost btn-xs" onClick={() => fileInputRef.current?.click()}>
                    <Upload size={10} /> Add Attachment
                  </button>
                  <input 
                    type="file" 
                    ref={fileInputRef} 
                    style={{ display: 'none' }} 
                    multiple 
                    onChange={e => handleFileUpload(e.target.files)} 
                  />
                </div>

                <div 
                  className={`dropzone ${isDragging ? 'dragging' : ''}`}
                  onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={e => { e.preventDefault(); setIsDragging(false); handleFileUpload(e.dataTransfer.files); }}
                  style={{
                    border: '2px dashed var(--border)', borderRadius: 12, padding: '24px',
                    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                    background: isDragging ? 'var(--surface3)' : 'transparent', transition: 'all 0.2s'
                  }}
                >
                  {attachments.length === 0 && !isUploading && (
                    <div style={{ textAlign: 'center', color: 'var(--text3)' }}>
                      <Upload size={24} style={{ marginBottom: 8, opacity: 0.5 }} />
                      <div style={{ fontSize: 13 }}>Drag and drop files here to upload</div>
                    </div>
                  )}

                  {isUploading && (
                    <div className="loading-state" style={{ padding: 0 }}><div className="spinner"></div></div>
                  )}

                  <div style={{ 
                    display: 'grid', 
                    gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', 
                    gap: 12, width: '100%',
                    marginTop: attachments.length > 0 ? 0 : 0
                  }}>
                    {attachments.map(a => (
                      <div key={a.id} className="attachment-card" style={{
                        background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8,
                        padding: '10px 12px', display: 'flex', alignItems: 'center', gap: 10,
                        position: 'relative'

                      }}>
                        <div style={{ 
                          width: 32, height: 32, borderRadius: 4, background: 'var(--surface2)', 
                          display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text3)'
                        }}>
                          {a.mimetype.startsWith('image/') ? <Image size={16} /> : <FileText size={16} />}
                        </div>
                        <div style={{ flex: 1, overflow: 'hidden' }}>
                          <div style={{ fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={a.filename}>
                            {a.filename}
                          </div>
                          <div style={{ fontSize: 10, color: 'var(--text3)' }}>
                            {(a.size / 1024).toFixed(1)} KB • {a.uploader_name}
                          </div>
                        </div>
                        <div className="att-actions" style={{ display: 'flex', gap: 4 }}>
                          <a href={`/api/attachments/download/${a.id}`} className="icon-btn-sm" title="Download">
                            <Download size={14} />
                          </a>
                          <button className="icon-btn-sm danger" onClick={() => deleteAttachment(a.id)} title="Delete">
                            <X size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Activity Section */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, color: 'var(--text2)', marginBottom: 20 }}>
                  <Activity size={14} /> Activity & History
                </div>

                {/* Comment Input */}
                <div style={{ display: 'flex', gap: 12, marginBottom: 32 }}>
                  <div className="av" style={{ width: 36, height: 36, background: user.color }}>{user.name[0]}</div>
                  <div style={{ flex: 1 }}>
                    <textarea 
                      className="comment-box" 
                      placeholder="Add a comment..." 
                      value={comment} 
                      onChange={e => setComment(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), addComment())}
                      style={{ 
                        width: '100%', borderRadius: 8, background: 'var(--surface)', border: '1px solid var(--border)',
                        padding: '12px 16px', minHeight: 80, fontSize: 14, resize: 'none'
                      }}
                    />
                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
                      <button className="btn btn-primary btn-sm" onClick={addComment} disabled={!comment.trim()}>Comment</button>
                    </div>
                  </div>
                </div>

                {/* Timeline */}
                <div className="timeline">
                  {activity.map(a => (
                    <div key={a.id} style={{ display: 'flex', gap: 12, marginBottom: 24 }}>
                      <div className="av" style={{ width: 32, height: 32, background: a.user_color }}>{a.user_name[0]}</div>
                      <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 4 }}>
                          <span style={{ fontWeight: 600, fontSize: 14 }}>{a.user_name}</span>
                          <span style={{ fontSize: 11, color: 'var(--text3)' }}>
                             {new Date(a.created_at).toLocaleString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' })}
                          </span>
                        </div>
                        <div style={{ fontSize: 14, color: 'var(--text2)', background: 'var(--surface2)', padding: '8px 12px', borderRadius: '0 8px 8px 8px' }}>
                          {a.type === 'COMMENT' ? a.text : (
                            <span style={{ fontStyle: 'italic', fontSize: 13 }}>{a.action} {a.field} to {a.new_value}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Column (30%) */}
            <div className="modal-sidebar" style={{ flex: '0 0 30%', overflowY: 'auto', padding: '32px 24px', background: 'var(--surface2)' }}>
              
              <div className="sidebar-field">
                <label>Status</label>
                <div style={{ marginTop: 4 }}>
                  <CustomSelect 
                    value={issue?.status} 
                    options={statuses.map(s => ({ value: s.key_code, label: s.name }))}
                    onChange={val => updateField('status', val)}
                    style={{ width: '100%' }}
                  />
                </div>
              </div>

              <div className="sidebar-field">
                <label>Project</label>
                <div className="val-static">{issue?.project_name}</div>
              </div>

              <div className="sidebar-field">
                <label>Reporter</label>
                <div className="val-user">
                  <div className="av" style={{ width: 22, height: 22, fontSize: 10, background: issue?.reporter_color }}>{issue?.reporter_name?.[0]}</div>
                  <span>{issue?.reporter_name}</span>
                </div>
              </div>

              <div className="sidebar-field">
                <label>Approved By</label>
                <CustomSelect 
                  value={issue?.approver_id || ''} 
                  options={[
                    { value: '', label: 'None (Pending Approval)' },
                    ...admins.map(m => ({ value: m.id, label: m.name }))
                  ]}
                  onChange={val => updateField('approver_id', val || null)}
                  style={{ width: '100%' }}
                />
              </div>

              <div className="sidebar-divider" />

              <div className="sidebar-field">
                <label>Assignee</label>
                <CustomSelect 
                  value={issue?.assignee_id || ''} 
                  options={[
                    { value: '', label: 'Unassigned' },
                    ...developers.map(m => ({ value: m.id, label: m.name }))
                  ]}
                  onChange={val => updateField('assignee_id', val || null)}
                  style={{ width: '100%' }}
                />
              </div>

              <div className="sidebar-field">
                <label>Unit Tester</label>
                <CustomSelect 
                  value={issue?.unit_tester_id || ''} 
                  options={[
                    { value: '', label: 'Select Unit Tester' },
                    ...unitTesterOptions.map(m => ({ value: m.id, label: m.name }))
                  ]}
                  onChange={val => updateField('unit_tester_id', val || null)}
                  style={{ width: '100%' }}
                />
              </div>

              <div className="sidebar-field">
                <label>Final Tester</label>
                <CustomSelect 
                  value={issue?.final_tester_id || ''} 
                  options={[
                    { value: '', label: 'Select Final Tester' },
                    ...finalTesterOptions.map(m => ({ value: m.id, label: m.name }))
                  ]}
                  onChange={val => updateField('final_tester_id', val || null)}
                  style={{ width: '100%' }}
                />
              </div>

              <div className="sidebar-divider" />

              <div className="sidebar-field">
                <label>Priority</label>
                <div className="val-user">
                  <div className="k-priority-dot" style={{ background: PRIORITY_COLORS[issue?.priority], width: 8, height: 8, borderRadius: '50%' }}></div>
                  <span style={{ fontWeight: 600, color: PRIORITY_COLORS[issue?.priority] }}>{issue?.priority}</span>
                </div>
              </div>

              <div className="sidebar-field">
                <label>Epic / Module</label>
                  <CustomSelect 
                    value={issue?.epic_id || ''} 
                    options={[
                      { value: '', label: 'None' },
                      ...epics.map(e => ({ value: e.id, label: e.name }))
                    ]}
                    onChange={val => updateField('epic_id', val || null)}
                    style={{ width: '100%' }}
                  />
                </div>

                {issue?.epic_id && (
                  <div className="sidebar-field" style={{ position: 'relative' }}>
                    <label>Sub-module / Category</label>
                    <button 
                      type="button" 
                      className="val-select" 
                      onClick={() => setIsSubModulePickerOpen(!isSubModulePickerOpen)}
                      style={{ textAlign: 'left', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'transparent' }}
                    >
                      <span style={{ opacity: issue?.sub_module_id ? 1 : 0.6 }}>
                        {issue?.sub_module_id ? subModules.find(m => m.id === issue.sub_module_id)?.name || issue.sub_module_name : 'Select or type sub-module...'}
                      </span>
                      <Plus size={14} />
                    </button>

                    {isSubModulePickerOpen && (
                      <>
                        <div style={{ position: 'fixed', inset: 0, zIndex: 998 }} onClick={() => setIsSubModulePickerOpen(false)} />
                        <div style={{ 
                          position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 999, background: 'var(--surface)', 
                          border: '1px solid var(--border2)', borderRadius: '8px', boxShadow: '0 8px 30px rgba(0,0,0,0.2)', 
                          marginTop: '4px', overflow: 'hidden' 
                        }}>
                          <div style={{ padding: '8px', borderBottom: '1px solid var(--border)' }}>
                            <input 
                              className="val-input" 
                              autoFocus 
                              placeholder="Search or create..." 
                              value={subModuleSearch}
                              onChange={e => setSubModuleSearch(e.target.value)}
                              style={{ border: '1px solid var(--border2)', background: 'var(--bg)' }}
                            />
                          </div>
                          <div style={{ maxHeight: '200px', overflowY: 'auto' }}>
                            <div style={{ padding: '6px 12px', fontSize: '10px', fontWeight: 600, color: 'var(--blue)', background: 'var(--bg)' }}>EXISTING</div>
                            {subModules.filter(m => m.name.toLowerCase().includes(subModuleSearch.toLowerCase())).map(m => (
                              <div key={m.id} className="cust-opt" style={{ padding: '8px 12px', cursor: 'pointer', fontSize: 13 }} onClick={() => { updateField('sub_module_id', m.id); setIsSubModulePickerOpen(false); }}>{m.name}</div>
                            ))}
                            
                            {subModuleSuggestions.length > 0 && (
                              <>
                                <div style={{ padding: '6px 12px', fontSize: '10px', fontWeight: 600, color: 'var(--blue)', background: 'var(--bg)', borderTop: '1px solid var(--border)' }}>SUGGESTIONS</div>
                                {subModuleSuggestions.filter(s => !subModules.find(m => m.name === s)).map(s => (
                                  <div key={s} className="cust-opt" style={{ padding: '8px 12px', cursor: 'pointer', fontSize: 13, color: 'var(--text3)' }} onClick={() => handleCreateSubModule(s)}>
                                    <Plus size={10} style={{ marginRight: 6 }} /> {s}
                                  </div>
                                ))}
                              </>
                            )}

                            {subModuleSearch && !subModules.find(m => m.name.toLowerCase() === subModuleSearch.toLowerCase()) && (
                              <div className="cust-opt" style={{ padding: '8px 12px', cursor: 'pointer', fontSize: 13, color: 'var(--blue)', fontStyle: 'italic' }} onClick={() => handleCreateSubModule(subModuleSearch)}>
                                Create "{subModuleSearch}"...
                              </div>
                            )}
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                )}


              <div className="sidebar-field">
                <label>Estimated Hours</label>
                <input 
                  type="number" 
                  className="val-input" 
                  value={issue?.story_points || ''} 
                  onChange={e => updateField('story_points', e.target.value)} 
                />
              </div>

              <div className="sidebar-divider" />

              {/* Time Tracking Section */}
              <div className="sidebar-field">
                <label>Time Tracking</label>
                <div style={{ padding: '4px 0' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text3)', marginBottom: 6 }}>
                    <span>{issue?.time_spent || 0}h logged</span>
                    <span>Estimate: {issue?.story_points || 0}h</span>
                  </div>
                  <div style={{ height: 6, background: 'var(--surface3)', borderRadius: 3, overflow: 'hidden', marginBottom: 12 }}>
                    <div style={{ 
                      height: '100%', 
                      background: (issue?.time_spent || 0) > (issue?.story_points || 0) ? 'var(--red)' : '#3fb950',
                      width: `${Math.min(100, Math.round(((issue?.time_spent || 0) / (issue?.story_points || 1)) * 100))}%`
                    }}></div>
                  </div>
                  
                  {isProjectAdmin && (
                    <button 
                      className="btn btn-ghost btn-xs" 
                      style={{ marginTop: 12, width: '100%', fontSize: 11 }}
                      onClick={() => setIsLogWorkOpen(true)}
                    >
                      <Clock size={10} /> Log Work
                    </button>
                  )}
                </div>
              </div>

              <LogWorkModal 
                isOpen={isLogWorkOpen}
                onClose={() => setIsLogWorkOpen(false)}
                issue={issue}
                onSuccess={() => { loadData(); onUpdate(); }}
              />

              <div className="sidebar-divider" />

              {/* Custom Fields Section */}
              {issue?.custom_fields && issue.custom_fields.length > 0 && (
                <div className="sidebar-field">
                  <label>📋 Custom Fields</label>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 8 }}>
                    {issue.custom_fields.map((cf: any) => (
                      <div key={cf.id}>
                        <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text3)', marginBottom: 4 }}>{cf.name}</div>
                        {cf.type === 'DROPDOWN' ? (
                          <CustomSelect 
                            value={cf.value || ''} 
                            options={[
                              { value: '', label: 'Select...' },
                              ...(cf.options || []).map((opt: string) => ({ value: opt, label: opt }))
                            ]}
                            onChange={val => {
                              const newCfs = issue.custom_fields.map((x: any) => x.id === cf.id ? { ...x, value: val } : x);
                              setIssue({ ...issue, custom_fields: newCfs });
                              api.put(`/issues/${issueId}`, { custom_fields: newCfs.map((x: any) => ({ custom_field_id: x.id, value: x.value })) }).then(onUpdate);
                            }}
                            style={{ width: '100%' }}
                          />
                        ) : (
                          <input 
                            className="val-input" 
                            value={cf.value || ''} 
                            placeholder={`Enter ${cf.name.toLowerCase()}...`}
                            onBlur={e => {
                              const newCfs = issue.custom_fields.map((x: any) => x.id === cf.id ? { ...x, value: e.target.value } : x);
                              setIssue({ ...issue, custom_fields: newCfs });
                              api.put(`/issues/${issueId}`, { custom_fields: newCfs.map((x: any) => ({ custom_field_id: x.id, value: x.value })) }).then(onUpdate);
                            }}
                          />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="sidebar-footer" style={{ marginTop: 40, borderTop: '1px solid var(--border)', paddingTop: 16 }}>
                 <div style={{ fontSize: 11, color: 'var(--text3)', display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span>Created {new Date(issue?.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</span>
                    <span>Updated {issue ? new Date(issue.updated_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : ''}</span>
                 </div>
              </div>

            </div>
          </div>
        )}
      </div>

      <style>{`
        .modal-overlay {
          animation: fadeIn 0.15s ease-out;
        }
        .modal-content {
          animation: slideUp 0.25s cubic-bezier(0.16, 1, 0.3, 1);
        }
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes slideUp { from { transform: translateY(20px) scale(0.98); opacity: 0; } to { transform: translateY(0) scale(1); opacity: 1; } }

        .sidebar-field { margin-bottom: 20px; }
        .sidebar-field label { 
          display: block; font-size: 11px; font-weight: 700; color: var(--text3); 
          text-transform: uppercase; margin-bottom: 6px; letter-spacing: 0.5px;
        }
        .val-static { font-size: 14px; font-weight: 500; color: var(--text1); }
        .val-user { display: flex; alignItems: center; gap: 8px; font-size: 14px; font-weight: 500; }
        .val-select, .val-input {
          width: 100%; padding: 6px 10px; border-radius: 4px; border: 1px solid transparent;
          background: transparent; font-size: 14px; color: var(--text2); cursor: pointer;
          transition: all 0.2s;
        }
        .val-select:hover, .val-input:hover { background: var(--surface3); border-color: var(--border); }
        .val-select:focus, .val-input:focus { background: var(--surface); border-color: var(--blue); outline: none; }
        
        .sidebar-divider { height: 1px; background: var(--border); margin: 24px 0; }
        
        .icon-btn {
          width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center',
          borderRadius: 6, border: 'none', background: 'transparent', color: 'var(--text3)', cursor: 'pointer', transition: 'all 0.2s'
        }
        .icon-btn:hover { background: var(--surface3); color: var(--text1); }
        .icon-btn.danger:hover { background: #fee2e2; color: #ef4444; }

        .editable-h1:hover { background: var(--surface2); border-radius: 4px; }
        .desc-editor:focus { border-color: var(--blue); outline: none; background: var(--surface); }

        .dropzone.dragging { border-color: var(--blue); background: var(--surface3) !important; }
        .icon-btn-sm {
          width: 24px; height: 24px; display: flex; align-items: center; justify-content: center;
          border-radius: 4px; color: var(--text3); border: none; background: transparent; cursor: pointer; transition: all 0.2s;
        }
        .icon-btn-sm:hover { background: var(--surface2); color: var(--text1); }
        .icon-btn-sm.danger:hover { background: #fee2e2; color: #ef4444; }
        
        .attachment-card { transition: box-shadow 0.2s; }
        .attachment-card:hover { box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1); border-color: var(--text3); }
      `}</style>
    </div>
  );
};

export default IssueModal;
