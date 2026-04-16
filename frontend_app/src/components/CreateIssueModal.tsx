import React, { useState, useEffect, useRef } from 'react';
import { X, Plus, Palette, Layout, Hash, Type, User as UserIcon, AlertTriangle } from 'lucide-react';
import api from '../services/api';
import Quill from 'quill';
import 'quill/dist/quill.snow.css';
import CustomSelect from './CustomSelect';
import { User } from '../App';

interface CreateIssueModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: () => void;
  user: User;
}

const EPIC_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#f97316', '#06b6d4'];

const CreateIssueModal: React.FC<CreateIssueModalProps> = ({ isOpen, onClose, onCreated, user }) => {
  const [projects, setProjects] = useState<any[]>([]);
  const [projectId, setProjectId] = useState('');
  const [statuses, setStatuses]     = useState<any[]>([]);
  const [members, setMembers]       = useState<any[]>([]);
  const [epics, setEpics]           = useState<any[]>([]);
  const [sprints, setSprints]       = useState<any[]>([]);
  
  const [title, setTitle]           = useState('');
  const [type, setType]             = useState('TASK'); // TASK, BUG, STORY, EPIC
  const [priority, setPriority]     = useState('MEDIUM');
  const [assigneeId, setAssigneeId] = useState<string | null>(null);
  const [status, setStatus]         = useState('TODO');
  const [epicId, setEpicId]         = useState<string | null>(null);
  const [sprintId, setSprintId]     = useState<string | null>(null);
  const [points, setPoints]         = useState<number | null>(null);
  const [unitTesterId, setUnitTesterId] = useState<string | null>(null);
  const [finalTesterId, setFinalTesterId] = useState<string | null>(null);
  const [approverId, setApproverId] = useState<string | null>(null);
  const [loading, setLoading]       = useState(false);

  // Sub-module states
  const [subModules, setSubModules]   = useState<any[]>([]);
  const [subModuleId, setSubModuleId] = useState<string | null>(null);
  const [isSubModulePickerOpen, setIsSubModulePickerOpen] = useState(false);
  const [subModuleSearch, setSubModuleSearch] = useState('');
  const [subModuleSuggestions, setSubModuleSuggestions] = useState<string[]>([]);


  // Epic specific states
  const [epicName, setEpicName]         = useState('');
  const [epicDesc, setEpicDesc]         = useState('');
  const [epicSubModules, setEpicSubModules] = useState<string[]>([]);
  const [suggestedSubs, setSuggestedSubs] = useState<string[]>([]);
  const [epicColor, setEpicColor]   = useState(EPIC_COLORS[0]);

  const quillRef = useRef<HTMLDivElement>(null);
  const quillInstance = useRef<Quill | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    loadBase();
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && quillRef.current && !quillInstance.current) {
      quillInstance.current = new Quill(quillRef.current, {
        theme: 'snow',
        placeholder: type === 'EPIC' ? 'What’s the goal of this module?' : 'What needs to be done?',
        modules: { toolbar: [['bold', 'italic', 'underline'], ['link', 'code-block'], [{ list: 'ordered' }, { list: 'bullet' }]] }
      });
    }
    // Clean-up when closed or type switches?
    return () => { if (!isOpen) quillInstance.current = null; };
  }, [isOpen, type]);

  const loadBase = async () => {
    try {
      const res: any = await api.get('/projects');
      const allProjs = res?.projects || res || [];
      const projs = allProjs.filter((p: any) => user.role === 'SUPER_ADMIN' || p.user_project_role === 'ADMIN');
      setProjects(projs);
      if (projs.length > 0) {
        const lastPid = localStorage.getItem('pt_last_project') || projs[0].id;
        setProjectId(lastPid);
        loadProjectMetadata(lastPid);
      }
      // Auto-set approver to SUPER_ADMIN (self-approve)
      if (user.role === 'SUPER_ADMIN') {
        setApproverId(user.id);
      }
    } catch { }
  };

  const loadProjectMetadata = async (pid: string) => {
    try {
      const [sRes, mRes, epiRes, sprRes] = await Promise.all([
        api.get(`/projects/${pid}/statuses`),
        api.get(`/projects/${pid}`),
        api.get(`/epics?project_id=${pid}`),
        api.get(`/sprints?project_id=${pid}&status=PLANNED,ACTIVE`)
      ]);
      setStatuses(sRes?.statuses || sRes || []);
      setMembers(mRes?.project?.members || []);
      setEpics(epiRes?.epics || epiRes || []);
      setSprints(sprRes?.sprints || sprRes || []);
      setStatus(sRes?.[0]?.key_code || 'TODO');
    } catch { }
  };

  useEffect(() => {
    if (epicId && projectId) {
      loadSubModules(epicId);
    } else {
      setSubModules([]);
      setSubModuleId(null);
    }
  }, [epicId]);

  const loadSubModules = async (eid: string) => {
    try {
      const epic = epics.find(e => e.id === eid);
      const res: any = await api.get(`/submodules?epic_id=${eid}&epic_name=${epic?.name || ''}`);
      setSubModules(res.sub_modules || []);
      setSubModuleSuggestions(res.suggestions || []);
    } catch { }
  };

  const handleCreateSubModule = async (name: string) => {
    if (!name || !epicId) return;
    try {
      const res: any = await api.post('/submodules', { epic_id: epicId, project_id: projectId, name });
      setSubModuleId(res.id);
      loadSubModules(epicId);
      setSubModuleSearch('');
      setIsSubModulePickerOpen(false);
    } catch { }
  };


  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const description = quillInstance.current?.root.innerHTML || '';
      
      if (type === 'EPIC') {
        // Create Epic module
        if (!epicName.trim()) return;
        const res: any = await api.post('/epics', {
          project_id: projectId,
          name: epicName.trim(),
          description: epicDesc,
          color: epicColor
        });
        
        // Create sub-modules for this epic
        const newEpicId = res.id || res.epic?.id;
        if (newEpicId && epicSubModules.length > 0) {
           await Promise.all(epicSubModules.map(name => 
              api.post('/submodules', { project_id: projectId, epic_id: newEpicId, name })
           ));
        }

        setEpicName(''); setEpicDesc(''); setEpicSubModules([]);
      } else {

        // Create Issue as usual
        if (!title.trim()) return;
        if (!approverId) {
          if (user.role === 'SUPER_ADMIN') {
            // Auto-approve: set self as approver
            setApproverId(user.id);
          } else {
            alert("Approver is required to create an issue.");
            setLoading(false);
            return;
          }
        }
        await api.post('/issues', {

          project_id: projectId,
          title: title.trim(),
          description,
          type,
          priority,
          status,
          assignee_id: assigneeId,
          unit_tester_id: unitTesterId,
          final_tester_id: finalTesterId,
          approver_id: approverId,
          epic_id: epicId,
          sub_module_id: subModuleId,
          sprint_id: sprintId,
          story_points: points
        });
        setTitle(''); 
      }
      
      setType('TASK'); setPriority('MEDIUM'); 
      setUnitTesterId(null); setFinalTesterId(null); setApproverId(null);
      if (quillInstance.current) quillInstance.current.setContents([]);
      onCreated();
      onClose();
    } catch (err: any) {
       console.error(err);
    } finally { setLoading(false); }
  };

  if (!isOpen) return null;

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal modal-wide" onClick={e => e.stopPropagation()}>
        <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
          <div className="modal-hdr">
            <div className="modal-title">{type === 'EPIC' ? 'Create Epic Module' : 'Create Issue'}</div>
            <button type="button" className="modal-close" onClick={onClose}><X size={18} /></button>
          </div>

          <div className="modal-two-panel" style={{ flex: 1 }}>
            {/* Left Panel: Primary Content */}
            <div className="modal-panel-content">
              <div className="fg">
                <label className="fl">Project</label>
                <CustomSelect 
                  value={projectId} 
                  options={projects.map(p => ({ value: p.id, label: `${p.name} (${p.key_code})` }))}
                  onChange={val => { setProjectId(val); loadProjectMetadata(val); }}
                  style={{ width: '100%' }}
                />
              </div>

              {type === 'EPIC' ? (
                <div style={{ marginTop: '16px', display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div className="fg">
                    <label className="fl">Epic Name <span style={{ color: 'var(--red)' }}>*</span></label>
                    <input 
                      className="fi" 
                      autoFocus 
                      placeholder="e.g. Authentication Module" 
                      value={epicName} 
                      onChange={e => {
                        const val = e.target.value;
                        setEpicName(val);
                        // Simple suggestion logic
                        const MAPPING: any = {
                          'finance': ['Money', 'Stocks', 'Budgeting', 'Expenses', 'Revenue'],
                          'development': ['Backend', 'Frontend', 'API', 'Testing', 'Deployment'],
                          'marketing': ['SEO', 'Ads', 'Social Media', 'Campaigns', 'Branding'],
                          'hr': ['Recruitment', 'Payroll', 'Onboarding', 'Training'],
                          'design': ['UI/UX', 'Prototyping', 'Branding', 'User Research'],
                          'operations': ['Logistics', 'Supply Chain', 'Vendor Management', 'Inventory']
                        };
                        const key = Object.keys(MAPPING).find(k => val.toLowerCase().includes(k));
                        setSuggestedSubs(key ? MAPPING[key] : []);
                      }} 
                      required 
                    />
                  </div>

                  <div className="fg">
                    <label className="fl">Description</label>
                    <div className="desc-editor" style={{ minHeight: 100 }}>
                      <textarea 
                        className="fi" 
                        style={{ height: '100px', resize: 'vertical' }}
                        value={epicDesc}
                        onChange={e => setEpicDesc(e.target.value)}
                        placeholder="What needs to be done?"
                      />
                    </div>
                  </div>

                  <div className="fg">
                    <label className="fl">Sub-modules / Categories</label>
                    <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                      <input 
                         className="fi fi-sm" 
                         placeholder="Add sub-module..." 
                         onKeyDown={e => {
                           if (e.key === 'Enter') {
                             e.preventDefault();
                             const val = (e.target as HTMLInputElement).value.trim();
                             if (val && !epicSubModules.includes(val)) {
                               setEpicSubModules([...epicSubModules, val]);
                               (e.target as HTMLInputElement).value = '';
                             }
                           }
                         }}
                      />
                    </div>
                    
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      {epicSubModules.map(sm => (
                        <div key={sm} style={{ 
                          background: 'var(--blue-bg)', color: 'var(--blue)', padding: '2px 10px', 
                          borderRadius: '12px', fontSize: '11px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 
                        }}>
                          {sm}
                          <X size={10} style={{ cursor: 'pointer' }} onClick={() => setEpicSubModules(epicSubModules.filter(x => x !== sm))} />
                        </div>
                      ))}
                    </div>

                    {suggestedSubs.length > 0 && (
                      <div style={{ marginTop: 12 }}>
                        <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text3)', marginBottom: 6, textTransform: 'uppercase' }}>Suggestions</div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                          {suggestedSubs.filter(s => !epicSubModules.includes(s)).map(s => (
                            <button 
                              key={s} 
                              type="button"
                              onClick={() => setEpicSubModules([...epicSubModules, s])}
                              style={{ 
                                background: 'transparent', border: '1px dashed var(--border)', padding: '2px 8px', 
                                borderRadius: '12px', fontSize: '10px', color: 'var(--text3)', cursor: 'pointer' 
                              }}
                            >
                              + {s}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

              ) : (
                <div className="fg" style={{ marginTop: '16px' }}>
                  <label className="fl">Summary <span style={{ color: 'var(--red)' }}>*</span></label>
                  <input 
                    className="fi" 
                    autoFocus 
                    placeholder="e.g. Implement user auth flow" 
                    value={title} 
                    onChange={e => setTitle(e.target.value)} 
                    required 
                  />
                </div>
              )}

              <div className="fg" style={{ marginTop: '16px' }}>
                <label className="fl">Description</label>
                <div style={{ minHeight: '180px', background: 'var(--surface)' }} ref={quillRef} />
              </div>

              {type !== 'EPIC' && (
                <div className="fg" style={{ marginTop: '24px' }}>
                  <label className="fl">Labels (comma separated)</label>
                  <input className="fi" placeholder="frontend, priority-1" />
                </div>
              )}
            </div>

            {/* Right Panel: Metadata Sidebar */}
            <div className="modal-panel-sidebar">
              <div className="sidebar-section-hdr">Classification</div>
              
              <div className="fg">
                <label className="fl">Type</label>
                <CustomSelect 
                  value={type} 
                  options={[
                    { value: 'TASK', label: 'Task' },
                    { value: 'BUG', label: 'Bug' },
                    { value: 'STORY', label: 'Story' },
                    { value: 'SUBTASK', label: 'Subtask' },
                    { value: 'EPIC', label: 'Epic Module' }
                  ]}


                  onChange={setType}
                  style={{ width: '100%' }}
                />
              </div>

              {type === 'EPIC' ? (
                <div className="fg">
                  <label className="fl">Epic Theme Color</label>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '6px' }}>
                     {EPIC_COLORS.map(c => (
                        <div 
                          key={c} 
                          onClick={() => setEpicColor(c)}
                          style={{ 
                            width: 24, height: 24, borderRadius: 4, background: c, cursor: 'pointer',
                            boxShadow: epicColor === c ? '0 0 0 2px var(--surface), 0 0 0 4px ' + c : 'none'
                          }}
                        />
                     ))}
                  </div>
                </div>
              ) : (
                <>
                  <div className="fg">
                    <label className="fl">Priority</label>
                    <CustomSelect 
                      value={priority} 
                      options={[
                        { value: 'URGENT', label: 'Urgent' },
                        { value: 'HIGH', label: 'High' },
                        { value: 'MEDIUM', label: 'Medium' },
                        { value: 'LOW', label: 'Low' }
                      ]}
                      onChange={setPriority}
                      style={{ width: '100%' }}
                    />
                  </div>

                  <div className="sidebar-section-hdr">Assignment & Flow</div>

                  <div className="fg">
                    <label className="fl">Initial Status</label>
                    <CustomSelect 
                      value={status} 
                      options={statuses.map(s => ({ value: s.key_code, label: s.name }))}
                      onChange={setStatus}
                      style={{ width: '100%' }}
                    />
                  </div>

                  <div className="fg">
                    <label className="fl">Assignee</label>
                    <CustomSelect 
                      value={assigneeId || ''} 
                      options={[
                        { value: '', label: 'Unassigned' },
                        ...members.filter(m => m.is_active).map(m => ({ value: m.id, label: m.name }))
                      ]}
                      onChange={val => setAssigneeId(val || null)}
                      style={{ width: '100%' }}
                    />
                  </div>

                  <div className="fg">
                    <label className="fl">Unit Tester</label>
                    <CustomSelect 
                      value={unitTesterId || ''} 
                      options={[
                        { value: '', label: 'Select Unit Tester' },
                        ...members.filter(m => m.is_active && (m.role === 'ADMIN' || m.role === 'SUPER_ADMIN')).map(m => ({ value: m.id, label: m.name }))
                      ]}

                      onChange={val => setUnitTesterId(val || null)}
                      style={{ width: '100%' }}
                    />
                  </div>

                  <div className="fg">
                    <label className="fl">Final Tester</label>
                    <CustomSelect 
                      value={finalTesterId || ''} 
                      options={[
                        { value: '', label: 'Select Final Tester' },
                        ...members.filter(m => m.is_active && (m.role === 'ADMIN' || m.role === 'SUPER_ADMIN')).map(m => ({ value: m.id, label: m.name }))
                      ]}

                      onChange={val => setFinalTesterId(val || null)}
                      style={{ width: '100%' }}
                    />
                  </div>

                  <div className="fg">
                    <label className="fl">Approver</label>
                    <CustomSelect 
                      value={approverId || ''} 
                      options={[
                        ...members.filter(m => m.is_active && (m.role === 'ADMIN' || m.role === 'SUPER_ADMIN')).map(m => ({ value: m.id, label: m.name }))
                      ]}

                      onChange={val => setApproverId(val || null)}
                      style={{ width: '100%' }}
                    />
                  </div>

                  <div className="sidebar-section-hdr">Planning</div>

                  <div className="fg">
                    <label className="fl">Epic / Module</label>
                    <CustomSelect 
                      value={epicId || ''} 
                      options={[
                        { value: '', label: 'None' },
                        ...epics.map(ep => ({ value: ep.id, label: ep.name }))
                      ]}
                      onChange={val => { setEpicId(val || null); setSubModuleId(null); }}
                      style={{ width: '100%' }}
                    />
                  </div>

                  {epicId && (
                    <div className="fg" style={{ position: 'relative' }}>
                      <label className="fl">Sub-module / Category</label>
                      <button 
                        type="button" 
                        className="fi" 
                        onClick={() => setIsSubModulePickerOpen(!isSubModulePickerOpen)}
                        style={{ textAlign: 'left', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--surface)' }}
                      >
                        <span style={{ opacity: subModuleId ? 1 : 0.6 }}>
                          {subModuleId ? subModules.find(m => m.id === subModuleId)?.name : 'Select or type sub-module...'}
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
                                className="fi fi-sm" 
                                autoFocus 
                                placeholder="Search or create..." 
                                value={subModuleSearch}
                                onChange={e => setSubModuleSearch(e.target.value)}
                              />
                            </div>
                            <div style={{ maxHeight: '200px', overflowY: 'auto' }}>
                              {/* Suggestions logic */}
                              <div style={{ padding: '6px 12px', fontSize: '10px', fontWeight: 600, color: 'var(--blue)', background: 'var(--bg)' }}>EXISTING</div>
                              {subModules.filter(m => m.name.toLowerCase().includes(subModuleSearch.toLowerCase())).map(m => (
                                <div key={m.id} className="cust-opt" onClick={() => { setSubModuleId(m.id); setIsSubModulePickerOpen(false); }}>{m.name}</div>
                              ))}
                              
                              {subModuleSuggestions.length > 0 && (
                                <>
                                  <div style={{ padding: '6px 12px', fontSize: '10px', fontWeight: 600, color: 'var(--blue)', background: 'var(--bg)', borderTop: '1px solid var(--border)' }}>SUGGESTIONS</div>
                                  {subModuleSuggestions.filter(s => !subModules.find(m => m.name === s)).map(s => (
                                    <div key={s} className="cust-opt" style={{ color: 'var(--text3)' }} onClick={() => handleCreateSubModule(s)}>
                                      <Plus size={10} style={{ marginRight: 6 }} /> {s}
                                    </div>
                                  ))}
                                </>
                              )}

                              {subModuleSearch && !subModules.find(m => m.name.toLowerCase() === subModuleSearch.toLowerCase()) && (
                                <div className="cust-opt" style={{ color: 'var(--blue)', fontStyle: 'italic' }} onClick={() => handleCreateSubModule(subModuleSearch)}>
                                  Create "{subModuleSearch}"...
                                </div>
                              )}
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  )}


                  <div className="fg">
                    <label className="fl">Sprint</label>
                    <CustomSelect 
                      value={sprintId || ''} 
                      options={[
                        { value: '', label: 'None (Backlog)' },
                        ...sprints.map(s => ({ value: s.id, label: s.name }))
                      ]}
                      onChange={val => setSprintId(val || null)}
                      style={{ width: '100%' }}
                    />
                  </div>

                  <div className="fg">
                    <label className="fl">Estimated Hours</label>
                    <input 
                      type="number" 
                      className="fi" 
                      value={points || ''} 
                      onChange={e => setPoints(e.target.value ? parseInt(e.target.value) : null)} 
                    />
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="modal-ftr">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={loading}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? 'Creating...' : `Create ${type === 'EPIC' ? 'Epic' : 'Issue'}`}
            </button>


          </div>
        </form>
      </div>
    </div>
  );
};

export default CreateIssueModal;
