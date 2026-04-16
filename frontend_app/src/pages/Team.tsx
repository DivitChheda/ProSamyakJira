import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { Plus, Search, UserMinus, Mail, Shield, User as UserIcon } from 'lucide-react';
import { User } from '../App';
import CustomSelect from '../components/CustomSelect';
import AddMemberModal from '../components/AddMemberModal';
import UserModal from '../components/UserModal';

interface TeamProps {
  currentUser: User;
  onToast: (msg: string, type: any) => void;
}

const Team: React.FC<TeamProps> = ({ currentUser, onToast }) => {
  const [members, setMembers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  const isSuperAdmin = currentUser.role === 'SUPER_ADMIN';
  const isAdmin = currentUser.role === 'SUPER_ADMIN' || currentUser.role === 'ADMIN'; 


  useEffect(() => { loadTeam(); }, []);

  const loadTeam = async () => {
    setLoading(true);
    try {
      const res = await api.get('/users');
      setMembers(res?.users || res || []);
    } catch { }
    finally { setLoading(false); }
  };

  const filtered = members.filter(m => {
    if (filter && !m.name.toLowerCase().includes(filter.toLowerCase()) && !m.email.toLowerCase().includes(filter.toLowerCase())) return false;
    if (roleFilter && m.role !== roleFilter) return false;
    return true;
  });

  return (
    
    <div className="page active">
      <div className="page-hdr">
        <div className="page-hdr-left">
          <h1>Team Members</h1>
          <p>Manage users and project access roles.</p>
        </div>
        {isSuperAdmin && (
          <button className="btn btn-primary" onClick={() => setIsModalOpen(true)}><Plus size={14} /> Add Member</button>
        )}
      </div>

      <div className="issues-filter-bar" style={{ background: 'var(--surface)', padding: '12px', borderRadius: '8px', border: '1px solid var(--border)', marginBottom: '16px' }}>
        <div className="iss-search" style={{ flex: 1 }}>
          <Search size={14} style={{ color: 'var(--text3)' }} />
          <input placeholder="Search name or email..." value={filter} onChange={e => setFilter(e.target.value)} />
        </div>
        <div>
          <CustomSelect
            value={roleFilter}
            options={[
              { value: '', label: 'All Roles' },
              { value: 'SUPER_ADMIN', label: 'Super Admin' },
              { value: 'ADMIN', label: 'Admin' },
              { value: 'DEVELOPER', label: 'Developer' },
              { value: 'TESTER', label: 'Tester' }
            ]}
            onChange={setRoleFilter}
            placeholder="All Roles"
            style={{ width: 160 }}
          />
        </div>
      </div>

        {loading ? (
          <div className="loading-state"><div className="spinner"></div>Loading team...</div>
        ) : (
          <div className="team-grid">
            {filtered.map(m => (
              <div 
                key={m.id} 
                className={`team-card ${!m.is_active ? 'deactivated' : ''}`} 
                onClick={() => setSelectedUserId(m.id)}
                style={{ cursor: 'pointer', opacity: m.is_active ? 1 : 0.65 }}
              >
                <div className="av-lg" style={{ background: m.color || '#388bfd' }}>{m.name[0].toUpperCase()}</div>
                <div style={{ fontWeight: 700, fontSize: '15px' }}>{m.name}</div>
                <div style={{ fontSize: '12px', color: 'var(--text3)', marginBottom: '12px' }}>{m.email}</div>

                <div style={{ display: 'flex', justifyContent: 'center', gap: '8px', marginBottom: '16px' }}>
                  <span className={`badge ${m.role === 'SUPER_ADMIN' || m.role === 'ADMIN' ? 'b-red' : m.role === 'MANAGER' ? 'b-purple' : 'b-blue'}`}>
                    {m.role}
                  </span>
                  {!m.is_active && <span className="badge b-gray" style={{ color: 'var(--red)' }}>DEACTIVATED</span>}
                </div>

                <div style={{ display: 'flex', gap: '6px', paddingTop: '12px', borderTop: '1px solid var(--border)' }}>
                  <button className="btn btn-ghost btn-sm" style={{ flex: 1 }}><Mail size={12} /> Email</button>
                  {isAdmin && <button className="btn btn-ghost btn-sm" style={{ color: 'var(--blue)' }} onClick={(e) => { e.stopPropagation(); setSelectedUserId(m.id); }}><Shield size={12} /></button>}
                </div>
              </div>
            ))}
            {filtered.length === 0 && <div className="dash-empty" style={{ gridColumn: '1/-1' }}>No team members found.</div>}
          </div>
        )}

        <AddMemberModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          onCreated={() => { loadTeam(); onToast('New member registered successfully!', 'success'); }}
        />

        <UserModal
          userId={selectedUserId || ''}
          isOpen={!!selectedUserId}
          onClose={() => setSelectedUserId(null)}
          currentUser={currentUser}
          onUpdate={loadTeam}
          onToast={onToast}
        />
    </div>
  );
};

export default Team;
