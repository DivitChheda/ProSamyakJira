import React, { useState } from 'react';
import { X, Calendar, Flag } from 'lucide-react';
import api from '../services/api';

interface CreateSprintModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectId: string;
  onCreated: () => void;
  onToast: (msg: string, type: any) => void;
}

const CreateSprintModal: React.FC<CreateSprintModalProps> = ({ isOpen, onClose, projectId, onCreated, onToast }) => {
  const [name, setName] = useState('');
  const [goal, setGoal] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const handleStartDateChange = (val: string) => {
    setStartDate(val);
    if (val) {
      const d = new Date(val);
      d.setDate(d.getDate() + 14);
      setEndDate(d.toISOString().split('T')[0]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setLoading(true);
    try {
      await api.post('/sprints', {
        name: name.trim(),
        goal: goal.trim(),
        project_id: projectId,
        start_date: startDate || null,
        end_date: endDate || null
      });
      onToast('Sprint created successfully', 'success');
      onCreated();
      onClose();
      setName('');
      setGoal('');
      setStartDate('');
      setEndDate('');
    } catch (err: any) {
      onToast(err.response?.data?.error || 'Failed to create sprint', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-bg" onClick={onClose} style={{ zIndex: 1100 }}>
      <div className="modal" style={{ width: 440 }} onClick={e => e.stopPropagation()}>
        <div className="modal-hdr">
          <div className="modal-title font-serif">Create Sprint</div>
          <button className="modal-close" onClick={onClose}><X size={18} /></button>
        </div>
        
        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <div className="fg">
              <label className="fl">Sprint Name <span className="text-red">*</span></label>
              <input 
                className="fi" 
                placeholder="e.g. Sprint 1, Q1 Push..." 
                value={name} 
                onChange={e => setName(e.target.value)} 
                autoFocus
                required 
              />
            </div>

            <div className="fg">
              <label className="fl">Sprint Goal</label>
              <textarea 
                className="ft" 
                placeholder="What are we trying to achieve?" 
                value={goal} 
                onChange={e => setGoal(e.target.value)} 
                style={{ minHeight: 80 }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                <div className="fg">
                    <label className="fl">Start Date</label>
                    <div className="iss-search" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
                        <Calendar size={14} style={{ color: 'var(--text3)' }} />
                        <input 
                            type="date" 
                            className="fi" 
                            value={startDate} 
                            onChange={e => handleStartDateChange(e.target.value)} 
                        />
                    </div>
                </div>
                <div className="fg">
                    <label className="fl">End Date</label>
                    <div className="iss-search" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
                        <Calendar size={14} style={{ color: 'var(--text3)' }} />
                        <input 
                            type="date" 
                            className="fi" 
                            value={endDate} 
                            onChange={e => setEndDate(e.target.value)} 
                        />
                    </div>
                </div>
            </div>
          </div>
          
          <div className="modal-ftr">
            <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={loading || !name.trim()}>
              {loading ? 'Creating...' : 'Create Sprint'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CreateSprintModal;
