import React, { useState, useEffect } from 'react';
import { X, UserPlus, Shield, Mail, Key, Layout } from 'lucide-react';
import CustomSelect from './CustomSelect';
import api from '../services/api';

interface AddMemberModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: () => void;
}

const AddMemberModal: React.FC<AddMemberModalProps> = ({ isOpen, onClose, onCreated }) => {
  const [name, setName]         = useState('');
  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [roleType, setRoleType] = useState('DEVELOPER'); // ADMIN, DEVELOPER, TESTER, REVIEWER, CUSTOM
  const [customRole, setCustomRole] = useState('');
  const [projects, setProjects] = useState<any[]>([]);
  const [selectedPids, setSelectedPids] = useState<string[]>([]);
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState('');

  useEffect(() => {
    if (isOpen) {
      loadProjects();
    }
  }, [isOpen]);

  const loadProjects = async () => {
    try {
      const res: any = await api.get('/projects');
      const prjs = res?.projects || res || [];
      setProjects(prjs);
      if (prjs.length > 0) setSelectedPids([prjs[0].id]);
    } catch { }
  };

  const handleToggleProject = (pid: string) => {
    setSelectedPids(prev => 
      prev.includes(pid) ? prev.filter(id => id !== pid) : [...prev, pid]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    
    if (selectedPids.length === 0) {
      setError('Please select at least one project.');
      return;
    }

    setLoading(true);
    try {
      const finalRole = roleType === 'CUSTOM' ? customRole.toUpperCase() : roleType;
      await api.post('/users', {
        name,
        email,
        password,
        role: finalRole,
        project_ids: selectedPids
      });
      onCreated();
      onClose();
      // Reset
      setName(''); setEmail(''); setPassword(''); setRoleType('DEVELOPER'); setCustomRole('');
    } catch (err: any) {
      setError(err.error || 'Failed to add member');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ width: '500px' }}>
        <form onSubmit={handleSubmit}>
          <div className="modal-hdr">
            <div className="modal-title font-serif">Add New Team Member</div>
            <button type="button" className="modal-close" onClick={onClose}><X size={18} /></button>
          </div>

          <div className="modal-body">
            {error && <div className="auth-err" style={{ marginBottom: '16px' }}>{error}</div>}
            
            <div className="fg">
              <label className="fl">Full Name</label>
              <div className="iss-search" style={{ border: '1px solid var(--border)', background: 'var(--surface)' }}>
                <UserPlus size={14} style={{ color: 'var(--text3)' }} />
                <input className="fi" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Sarah Connor" required />
              </div>
            </div>

            <div className="fg">
              <label className="fl">Email Address</label>
              <div className="iss-search" style={{ border: '1px solid var(--border)', background: 'var(--surface)' }}>
                <Mail size={14} style={{ color: 'var(--text3)' }} />
                <input className="fi" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@company.com" required />
              </div>
            </div>

            <div className="fg">
              <label className="fl">Temporary Password</label>
              <div className="iss-search" style={{ border: '1px solid var(--border)', background: 'var(--surface)' }}>
                <Key size={14} style={{ color: 'var(--text3)' }} />
                <input className="fi" type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Min. 6 characters" required />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div className="fg">
                <label className="fl">Role Type</label>
                <CustomSelect 
                  value={roleType} 
                  options={[
                    { value: 'ADMIN', label: 'Admin' },
                    { value: 'DEVELOPER', label: 'Developer' },
                    { value: 'TESTER', label: 'Tester' },
                    { value: 'REVIEWER', label: 'Reviewer' },
                    { value: 'CUSTOM', label: 'Custom Role...' }
                  ]}
                  onChange={setRoleType}
                  style={{ width: '100%' }}
                />
              </div>

              {roleType === 'CUSTOM' && (
                <div className="fg">
                  <label className="fl">Role Name</label>
                  <input 
                    className="fi" 
                    value={customRole} 
                    onChange={e => setCustomRole(e.target.value)} 
                    placeholder="e.g. Lead Decorator" 
                    autoFocus
                    required 
                  />
                </div>
              )}
            </div>

            <div className="fg" style={{ marginTop: '8px' }}>
              <label className="fl">Project Assignments <span style={{ color: 'var(--text3)', fontWeight: 400 }}>(Required)</span></label>
              <div style={{ maxHeight: '180px', overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 'var(--r)', background: 'var(--surface2)', padding: '8px' }}>
                {projects.map(p => (
                  <label key={p.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '4px', cursor: 'pointer', fontSize: '13px' }}>
                    <input 
                      type="checkbox" 
                      checked={selectedPids.includes(p.id)} 
                      onChange={() => handleToggleProject(p.id)}
                    />
                    <span>{p.name} ({p.key_code})</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div className="modal-ftr">
            <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? 'Adding Member...' : 'Register Member'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AddMemberModal;
