import React, { useState, useEffect } from 'react';
import { X, Folder, Layout, Shield, Users as UsersIcon, Check, Plus } from 'lucide-react';
import api from '../services/api';

interface EditProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUpdated: () => void;
  project: any;
}

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#f97316', '#06b6d4'];

const EditProjectModal: React.FC<EditProjectModalProps> = ({ isOpen, onClose, onUpdated, project }) => {
  const [name, setName]         = useState('');
  const [desc, setDesc]         = useState('');
  const [color, setColor]       = useState(COLORS[0]);
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState('');
  const [users, setUsers]       = useState<any[]>([]);
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  const [isPickerOpen, setIsPickerOpen] = useState(false);

  useEffect(() => {
    if (isOpen && project) {
      setName(project.name || '');
      setDesc(project.description || '');
      setColor(project.color || COLORS[0]);
      loadUsers();
      loadProjectMembers();
    }
  }, [isOpen, project]);

  const loadUsers = async () => {
    try {
      const res: any = await api.get('/users');
      setUsers((res?.users || res || []).sort((a: any, b: any) => a.name.localeCompare(b.name)));
    } catch { }
  };

  const loadProjectMembers = async () => {
    try {
      const res: any = await api.get(`/projects/${project.id}/members`);
      setSelectedMembers((res.members || res).map((m: any) => m.id));
    } catch { }
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name) return;
    setLoading(true); setError('');
    try {
      await api.put(`/projects/${project.id}`, { 
        name, 
        description: desc, 
        color,
        memberIds: selectedMembers
      });
      onUpdated();
      onClose();
    } catch (e: any) { setError(e.error || 'Failed to update project'); }
    finally { setLoading(false); }
  };

  if (!isOpen) return null;

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ width: '440px' }}>
        <form onSubmit={handleUpdate}>
          <div className="modal-hdr">
            <div className="modal-title">Edit Project</div>
            <button type="button" className="modal-close" onClick={onClose}><X size={18} /></button>
          </div>
          <div className="modal-body" style={{ paddingBottom: '24px' }}>

            {error && <div className="auth-err">{error}</div>}
            
            <div className="fg">
              <label className="fl">Project Name</label>
              <input className="fi" autoFocus value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Mobile App" required />
            </div>

            <div className="fg" style={{ marginTop: '12px' }}>
              <label className="fl">Key (short code)</label>
              <input className="fi" value={project.key_code} disabled style={{ background: 'var(--bg)', cursor: 'not-allowed' }} />
              <p style={{ marginTop: '4px', fontSize: '11px', color: 'var(--text3)' }}>Project key cannot be changed after creation.</p>
            </div>

            <div className="fg" style={{ marginTop: '12px' }}>
              <label className="fl">Description</label>
              <textarea className="ft" value={desc} onChange={e => setDesc(e.target.value)} placeholder="Optional project description..." />
            </div>

            <div className="fg" style={{ marginTop: '12px' }}>
              <label className="fl">Theme Color</label>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '4px' }}>
                {COLORS.map(c => (
                  <div 
                    key={c} 
                    onClick={() => setColor(c)}
                    style={{ 
                      width: '24px', height: '24px', borderRadius: '4px', backgroundColor: c, cursor: 'pointer',
                      boxShadow: color === c ? '0 0 0 2px var(--surface), 0 0 0 4px ' + c : 'none'
                    }}
                  />
                ))}
              </div>
            </div>

            <div className="fg" style={{ marginTop: '16px', position: 'relative' }}>
              <label className="fl"><UsersIcon size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} /> Update Team Members</label>
              
              <button 
                type="button" 
                className="fi" 
                onClick={() => setIsPickerOpen(!isPickerOpen)}
                style={{ 
                  textAlign: 'left', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  cursor: 'pointer', background: 'var(--surface)'
                }}
              >
                <span style={{ color: selectedMembers.length === 0 ? 'var(--text3)' : 'var(--text1)' }}>
                  {selectedMembers.length === 0 ? 'Select members...' : `${selectedMembers.length} member(s) selected`}
                </span>
                <Plus size={14} style={{ transform: isPickerOpen ? 'rotate(45deg)' : 'none', transition: '0.2s' }} />
              </button>

              {isPickerOpen && (
                <>
                  <div className="picker-overlay" style={{ position: 'fixed', inset: 0, zIndex: 999 }} onClick={() => setIsPickerOpen(false)} />
                  <div className="member-dropdown" style={{ 
                    position: 'absolute', bottom: '100%', left: 0, right: 0, zIndex: 1000,
                    background: 'var(--surface)', border: '1px solid var(--border2)', borderRadius: '12px',
                    boxShadow: '0 -10px 40px rgba(0,0,0,0.2)', marginBottom: '8px', maxHeight: '280px', 
                    overflowY: 'auto', padding: '10px', animation: 'slideUp 0.15s ease-out'
                  }}>
                    <div style={{ padding: '4px 8px 10px 8px', fontSize: '11px', fontWeight: 600, color: 'var(--blue)', borderBottom: '1px solid var(--border)', marginBottom: '6px' }}>
                      MANAGE TEAM ({users.length} TOTAL)
                    </div>
                    {users.map(u => (
                      <div 
                        key={u.id} 
                        className="member-item"
                        onClick={() => setSelectedMembers(prev => prev.includes(u.id) ? prev.filter(x => x !== u.id) : [...prev, u.id])}
                        style={{ 
                          display: 'flex', alignItems: 'center', gap: '12px', padding: '10px 14px',
                          borderRadius: '8px', cursor: 'pointer', transition: '0.1s',
                          background: selectedMembers.includes(u.id) ? 'var(--blue-bg)' : 'transparent',
                          marginBottom: '4px', border: '1px solid ' + (selectedMembers.includes(u.id) ? 'var(--blue)' : 'transparent')
                        }}
                      >
                        <div style={{ position: 'relative', width: 20, height: 20 }}>
                          <input 
                            type="checkbox" 
                            checked={selectedMembers.includes(u.id)} 
                            readOnly 
                            style={{ cursor: 'pointer', width: '20px', height: '20px', accentColor: 'var(--blue)', borderRadius: '4px' }} 
                          />
                        </div>
                        <div className="av" style={{ width: 32, height: 32, fontSize: 13, background: u.color || 'var(--blue)', fontWeight: 700, boxShadow: '0 2px 5px rgba(0,0,0,0.1)' }}>{u.name[0]}</div>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text)' }}>{u.name}</div>
                          <div style={{ fontSize: '11px', color: 'var(--text3)', marginTop: '2px' }}>{u.email}</div>
                        </div>
                        {selectedMembers.includes(u.id) && <Check size={14} color="var(--blue)" />}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
          <div className="modal-ftr">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={loading}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default EditProjectModal;
