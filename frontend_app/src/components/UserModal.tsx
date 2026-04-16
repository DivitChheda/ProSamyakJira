import React, { useState, useEffect, useRef } from 'react';
import api from '../services/api';
import { X, Shield, Mail, Lock, Power, PowerOff, CheckCircle2, AlertCircle, Trash2, Clock, CheckSquare, Square, ChevronDown, Check, Folder } from 'lucide-react';
import { User } from '../App';

interface UserModalProps {
  userId: string;
  isOpen: boolean;
  onClose: () => void;
  currentUser: User;
  onUpdate: () => void;
  onToast: (msg: string, type: 'success' | 'error') => void;
}

// --- MultiSelect Dropdown Component ---
const MultiSelectDropdown: React.FC<{
  options: any[];
  selectedValues: string[];
  onChange: (id: string) => void;
  placeholder: string;
}> = ({ options, selectedValues, onChange, placeholder }) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className="custom-select-container" ref={containerRef} style={{ position: 'relative', width: '100%' }}>
      <div 
        className={`fsel no-arrow ${isOpen ? 'open' : ''}`} 
        onClick={() => setIsOpen(!isOpen)}
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px' }}
      >
        <span style={{ fontSize: '13px', fontWeight: 600, color: selectedValues.length > 0 ? 'var(--blue)' : 'var(--text3)' }}>
          {selectedValues.length > 0 ? `${selectedValues.length} Projects Selected` : placeholder}
        </span>
        <ChevronDown size={14} style={{ transition: 'transform 0.2s', transform: isOpen ? 'rotate(180deg)' : 'rotate(0)' }} />
      </div>

      {isOpen && (
        <div className="custom-select-dropdown" style={{
          position: 'absolute', top: '100%', left: 0, right: 0, marginTop: 4, zIndex: 1000,
          background: 'var(--surface)', border: '1px solid var(--border2)', borderRadius: 'var(--r2)',
          boxShadow: '0 10px 25px -5px rgba(0,0,0,0.2)', padding: '6px', maxHeight: '300px', overflowY: 'auto'
        }}>
          {options.map(p => {
            const isSelected = selectedValues.includes(p.id);
            return (
              <div 
                key={p.id}
                className="custom-select-option"
                onClick={() => onChange(p.id)}
                style={{
                  padding: '10px 12px', borderRadius: 'var(--r)', cursor: 'pointer',
                  display: 'flex', alignItems: 'center', gap: '10px',
                  background: isSelected ? 'var(--blue-bg)' : 'transparent'
                }}
              >
                {isSelected ? <CheckSquare size={16} color="var(--blue)" /> : <Square size={16} color="var(--text3)" />}
                <div className="sb-proj-dot" style={{ background: p.color, width: '18px', height: '18px', fontSize: '9px' }}>{p.key_code?.[0]}</div>
                <span style={{ fontSize: '13px', fontWeight: 600, color: isSelected ? 'var(--blue)' : 'var(--text)' }}>{p.name}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

// --- Custom Confirmation Dialog Component ---
const ConfirmDialog: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  loading?: boolean;
}> = ({ isOpen, onClose, onConfirm, title, message, loading }) => {
  if (!isOpen) return null;
  return (
    <div className="modal-bg" style={{ zIndex: 3000 }} onClick={onClose}>
      <div className="modal" style={{ maxWidth: '400px', transform: 'translateY(-50px)' }} onClick={e => e.stopPropagation()}>
        <div className="modal-hdr">
          <div className="modal-title" style={{ color: 'var(--red)', display: 'flex', alignItems: 'center', gap: '8px' }}>
             <AlertCircle size={18} /> {title}
          </div>
        </div>
        <div className="modal-body" style={{ padding: '24px', textAlign: 'center' }}>
           <p style={{ fontSize: '14px', color: 'var(--text2)', lineHeight: 1.5 }}>{message}</p>
        </div>
        <div className="modal-ftr" style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
           <button className="btn btn-ghost" onClick={onClose} disabled={loading}>Cancel</button>
           <button className="btn btn-danger" onClick={onConfirm} disabled={loading}>
              {loading ? <div className="spinner-xs"></div> : 'Confirm Removal'}
           </button>
        </div>
      </div>
    </div>
  );
};

// --- Main UserModal Component ---
const UserModal: React.FC<UserModalProps> = ({ userId, isOpen, onClose, currentUser, onUpdate, onToast }) => {
  const [targetUser, setTargetUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [newPassword, setNewPassword] = useState('');
  const [updating, setUpdating] = useState(false);
  const [allProjects, setAllProjects] = useState<any[]>([]);
  const [userProjects, setUserProjects] = useState<any[]>([]);
  const [passHistory, setPassHistory] = useState<any[]>([]);
  const [showConfirm, setShowConfirm] = useState(false);

  const isSuperAdmin = currentUser.role === 'SUPER_ADMIN';
  const isAdmin = isSuperAdmin || currentUser.role === 'ADMIN';

  useEffect(() => {
    if (isOpen && userId) {
      loadUser();
      if (isSuperAdmin) {
          loadExtraData();
          loadPassHistory();
      }
    } else {
      setTargetUser(null);
    }
  }, [isOpen, userId]);

  const loadUser = async () => {
    setLoading(true);
    try {
      const res: any = await api.get(`/users/${userId}`);
      setTargetUser(res.user || res);
      
      const pRes: any = await api.get(`/users/${userId}/projects`);
      setUserProjects(pRes.projects || []);
    } catch (e: any) {
      onToast(e.error || 'Failed to load user', 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadPassHistory = async () => {
      try {
          const res: any = await api.get(`/users/${userId}/password-history`);
          setPassHistory(res.history || []);
      } catch { }
  };

  const loadExtraData = async () => {
    try {
      const pRes: any = await api.get('/projects');
      setAllProjects(pRes.projects || pRes || []);
    } catch { }
  };

  const handleUpdateRole = async (newRole: string) => {
    setUpdating(true);
    try {
      await api.patch(`/users/${userId}/role`, { role: newRole });
      setTargetUser({ ...targetUser, role: newRole });
      onToast('Role updated successfully', 'success');
      onUpdate();
    } catch (e: any) {
      onToast(e.error || 'Failed to update role', 'error');
    } finally {
      setUpdating(false);
    }
  };

  const handleToggleProject = async (projectId: string) => {
    const isMember = userProjects.some(p => p.project_id === projectId);
    let newList;
    if (isMember) {
      newList = userProjects.filter(p => p.project_id !== projectId);
    } else {
      newList = [...userProjects, { project_id: projectId, role: 'USER' }];
    }

    setUpdating(true);
    try {
      await api.patch(`/users/${userId}/projects`, { project_ids: newList });
      setUserProjects(newList);
      onToast('Project assignments updated', 'success');
    } catch (e: any) {
      onToast(e.error || 'Failed to update projects', 'error');
    } finally {
      setUpdating(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!targetUser) return;
    const newStatus = !targetUser.is_active;
    setUpdating(true);
    try {
      await api.patch(`/users/${userId}/status`, { is_active: newStatus });
      setTargetUser({ ...targetUser, is_active: newStatus });
      onToast(`User ${newStatus ? 'activated' : 'deactivated'} successfully`, 'success');
      onUpdate();
    } catch (e: any) {
      onToast(e.error || 'Operation failed', 'error');
    } finally {
      setUpdating(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPassword || newPassword.length < 6) {
      onToast('Password must be at least 6 characters', 'error');
      return;
    }
    setUpdating(true);
    try {
      await api.patch(`/users/${userId}/password`, { password: newPassword });
      setNewPassword('');
      onToast('Password updated successfully', 'success');
      loadPassHistory();
    } catch (e: any) {
      onToast(e.error || 'Failed to update password', 'error');
    } finally {
      setUpdating(false);
    }
  };

  const handleConfirmDelete = async () => {
      setUpdating(true);
      try {
          await api.delete(`/users/${userId}`);
          onToast('User removed successfully', 'success');
          setShowConfirm(false);
          onClose();
          onUpdate();
      } catch (e: any) {
          onToast(e.error || 'Failed to remove user', 'error');
      } finally {
          setUpdating(false);
      }
  };

  if (!isOpen) return null;

  const roles = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'DEVELOPER', 'TESTER', 'STANDARD'];
  const assignedIds = userProjects.map(up => up.project_id);

  return (
    <>
    <div className="modal-bg" onClick={onClose}>
      <div className="modal modal-wide" style={{ maxWidth: '900px' }} onClick={e => e.stopPropagation()}>
        <div className="modal-hdr">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
             <Shield size={18} style={{ color: 'var(--blue)' }} />
             <div className="modal-title">User Management Panel</div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {isAdmin && targetUser?.id !== currentUser.id && (
                  <button className="btn btn-ghost btn-sm" style={{ color: 'var(--red)', borderColor: 'var(--red)' }} onClick={() => setShowConfirm(true)} disabled={updating}>
                      <Trash2 size={14} /> Remove User
                  </button>
              )}
              <button className="modal-close" onClick={onClose}><X size={18} /></button>
          </div>
        </div>

        {loading || !targetUser ? (
          <div className="loading-state" style={{ padding: '60px' }}><div className="spinner"></div></div>
        ) : (
          <div className="modal-two-panel" style={{ minHeight: '540px' }}>
            <div className="modal-panel-content">
              {/* Profile Header */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '20px', marginBottom: '24px' }}>
                <div className="av-lg" style={{ background: targetUser?.color || 'var(--blue)', width: '64px', height: '64px', fontSize: '24px', margin: 0 }}>
                  {targetUser?.name?.[0]?.toUpperCase()}
                </div>
                <div style={{ flex: 1 }}>
                  <h2 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text)' }}>{targetUser?.name}</h2>
                  <div style={{ fontSize: '13px', color: 'var(--text3)', display: 'flex', alignItems: 'center', gap: '5px' }}>
                     <Mail size={13} /> {targetUser?.email}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                   <div style={{ fontSize: '10px', color: 'var(--text3)', textTransform: 'uppercase', fontWeight: 700 }}>Status</div>
                   {targetUser?.is_active ? (
                      <span style={{ color: 'var(--green)', display: 'flex', alignItems: 'center', gap: '4px', fontWeight: 700, fontSize: '12px' }}>
                        <CheckCircle2 size={12} /> ACTIVE
                      </span>
                    ) : (
                      <span style={{ color: 'var(--red)', display: 'flex', alignItems: 'center', gap: '4px', fontWeight: 700, fontSize: '12px' }}>
                        <AlertCircle size={12} /> DEACTIVATED
                      </span>
                    )}
                </div>
              </div>

              <div className="sidebar-divider" style={{ margin: '20px 0' }} />

              {/* Super Admin Section: Role & Projects */}
              {isSuperAdmin && (
                <div className="admin-section">
                   <div className="dr-section-label" style={{ color: 'var(--blue)' }}>User Role Assignment</div>
                   <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '10px' }}>
                      {roles.map(r => (
                        <button 
                          key={r} 
                          className={`btn btn-sm ${targetUser?.role === r ? 'btn-primary' : 'btn-ghost'}`}
                          onClick={() => handleUpdateRole(r)}
                          disabled={updating}
                        >
                          {r}
                        </button>
                      ))}
                   </div>

                   <div className="dr-section-label" style={{ color: 'var(--blue)', marginTop: '24px' }}>Project Permissions</div>
                   <div style={{ marginTop: '10px' }}>
                      <MultiSelectDropdown 
                        options={allProjects}
                        selectedValues={assignedIds}
                        onChange={handleToggleProject}
                        placeholder="Select projects to assign..."
                      />
                   </div>

                   {/* Password History Section */}
                   <div className="dr-section-label" style={{ color: 'var(--blue)', marginTop: '32px' }}>Password Audit Log</div>
                   <div style={{ marginTop: '12px', background: 'var(--surface2)', borderRadius: '8px', border: '1px solid var(--border)', maxHeight: '180px', overflowY: 'auto' }}>
                      {passHistory.length === 0 ? (
                        <div style={{ padding: '20px', textAlign: 'center', fontSize: '12px', color: 'var(--text3)' }}>No password change history found.</div>
                      ) : (
                        passHistory.map(h => (
                          <div key={h.id} style={{ padding: '10px 14px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                             <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <Clock size={12} color="var(--text3)" />
                                <div>
                                   <div style={{ fontSize: '12px', fontWeight: 600 }}>{h.password_preview}</div>
                                   <div style={{ fontSize: '10px', color: 'var(--text3)' }}>Set by {h.changed_by_name}</div>
                                </div>
                             </div>
                             <div style={{ fontSize: '10px', color: 'var(--text3)' }}>{new Date(h.changed_at).toLocaleString()}</div>
                          </div>
                        ))
                      )}
                   </div>
                </div>
              )}

              {!isSuperAdmin && (
                <div style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--text3)' }}>
                   <Shield size={32} style={{ opacity: 0.2, marginBottom: '12px' }} />
                   <div style={{ fontSize: '14px' }}>Advanced role and project management are restricted to Super Admins.</div>
                </div>
              )}
            </div>

            <div className="modal-panel-sidebar" style={{ width: '280px' }}>
               <div className="sidebar-section-hdr">Security & Access</div>
               
               {isAdmin && (
                 <>
                   <div className="sidebar-field" style={{ marginTop: '12px' }}>
                      <div className="sidebar-field-label">Account Visibility</div>
                      <button 
                        className={`btn btn-sm ${targetUser?.is_active ? 'btn-ghost' : 'btn-success'} btn-full`}
                        style={targetUser?.is_active ? { color: 'var(--red)', borderColor: 'var(--red)', marginBottom: '16px' } : { marginBottom: '16px' }}
                        onClick={handleToggleStatus}
                        disabled={updating || targetUser?.id === currentUser.id}
                      >
                        {targetUser?.is_active ? <PowerOff size={14} /> : <Power size={14} />}
                        {targetUser?.is_active ? 'Deactivate Login' : 'Enable Login'}
                      </button>
                   </div>

                   <div className="sidebar-divider" />

                   <div className="sidebar-field" style={{ marginTop: '12px' }}>
                      <div className="sidebar-field-label">Manual Password Reset</div>
                      <form onSubmit={handleChangePassword} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        <div style={{ position: 'relative' }}>
                          <Lock size={12} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text3)' }} />
                          <input 
                            type="password" 
                            className="fi" 
                            style={{ paddingLeft: '30px' }}
                            placeholder="Set new password" 
                            value={newPassword}
                            onChange={e => setNewPassword(e.target.value)}
                            required
                          />
                        </div>
                        <button type="submit" className="btn btn-primary btn-full" disabled={updating}>
                          Set Password
                        </button>
                      </form>
                   </div>
                 </>
               )}

               <div style={{ marginTop: 'auto', paddingTop: '20px', fontSize: '10px', color: 'var(--text3)', borderTop: '1px solid var(--border)' }}>
                  <div style={{ marginBottom: '4px', fontWeight: 700 }}>SYSTEM METADATA</div>
                  <div style={{ wordBreak: 'break-all', fontFamily: 'var(--font-mono)', opacity: 0.7 }}>{targetUser?.id}</div>
                  <div style={{ marginTop: '10px' }}>Created {targetUser?.created_at ? new Date(targetUser.created_at).toLocaleDateString() : 'N/A'}</div>
               </div>
            </div>
          </div>
        )}
      </div>
    </div>

    <ConfirmDialog 
      isOpen={showConfirm}
      onClose={() => setShowConfirm(false)}
      onConfirm={handleConfirmDelete}
      loading={updating}
      title="Confirm User Removal"
      message={`Are you absolutely sure you want to remove ${targetUser?.name}? This will delete their account and remove all project access. This action cannot be undone.`}
    />
    </>
  );
};
export default UserModal;
