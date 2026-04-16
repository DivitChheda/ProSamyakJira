import React, { useState } from 'react';
import { X, Clock, Target, Calendar } from 'lucide-react';
import api from '../services/api';

interface LogWorkModalProps {
  isOpen: boolean;
  onClose: () => void;
  issue: any;
  onSuccess: () => void;
}

const LogWorkModal: React.FC<LogWorkModalProps> = ({ isOpen, onClose, issue, onSuccess }) => {
  const [hours, setHours] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hours || parseFloat(hours) <= 0) return;

    setLoading(true);
    try {
      await api.post('/work-logs', { 
        issue_id: issue.id, 
        time_spent: parseFloat(hours),
        comment: description
      });
      onSuccess();
      onClose();
      setHours('');
      setDescription('');
    } catch (err) {
      console.error("Failed to log work:", err);
    } finally {
      setLoading(false);
    }
  };

  const progress = Math.min(100, Math.round(((issue?.time_spent || 0) / (issue?.story_points || issue?.original_estimate || 1)) * 100));

  return (
    <div className="modal-bg" style={{ zIndex: 1100 }} onClick={onClose}>
      <div className="modal" style={{ width: 440 }} onClick={e => e.stopPropagation()}>
        <div className="modal-hdr">
          <div className="modal-title font-serif">Log Work</div>
          <button className="modal-close" onClick={onClose}><X size={18} /></button>
        </div>
        
        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <div style={{ marginBottom: 24, padding: '16px', background: 'var(--surface2)', borderRadius: 12, border: '1px solid var(--border)' }}>
               <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text1)', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Target size={14} className="text-blue" /> Progress Tracking
               </div>
               
               <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text2)', marginBottom: 6 }}>
                  <span>Logged: <strong>{issue?.time_spent || 0}h</strong></span>
                  {hours && parseFloat(hours) > 0 && (
                    <span style={{ color: 'var(--blue)' }}>+ New: <strong>{hours}h</strong></span>
                  )}
                  <span style={{ marginLeft: 'auto' }}>Estimate: <strong>{issue?.story_points || issue?.original_estimate || 0}h</strong></span>
               </div>
               
               <div style={{ height: 10, background: 'var(--surface3)', borderRadius: 5, overflow: 'hidden', position: 'relative' }}>
                  {/* Current Progress */}
                  <div style={{ 
                    position: 'absolute', left: 0, top: 0, height: '100%', 
                    background: '#3fb950',
                    width: `${Math.min(100, Math.round(((issue?.time_spent || 0) / (issue?.story_points || issue?.original_estimate || 1)) * 100))}%`,
                    zIndex: 2, transition: 'width 0.3s ease'
                  }}></div>
                  
                  {/* Projected Progress */}
                  {hours && parseFloat(hours) > 0 && (
                    <div style={{ 
                      position: 'absolute', left: 0, top: 0, height: '100%', 
                      background: (issue?.time_spent || 0) + parseFloat(hours) > (issue?.story_points || issue?.original_estimate || 0) ? 'var(--red)' : '#3fb95088',
                      width: `${Math.min(100, Math.round((( (issue?.time_spent || 0) + parseFloat(hours) ) / (issue?.story_points || issue?.original_estimate || 1)) * 100))}%`,
                      zIndex: 1, transition: 'width 0.3s ease'
                    }}></div>
                  )}
               </div>
               
               <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8, fontSize: 10, color: 'var(--text3)' }}>
                  <span>{Math.round(((issue?.time_spent || 0) / (issue?.story_points || issue?.original_estimate || 1)) * 100)}% complete</span>
                  {hours && parseFloat(hours) > 0 && (
                    <span style={{ color: (issue?.time_spent || 0) + parseFloat(hours) > (issue?.story_points || issue?.original_estimate || 0) ? 'var(--red)' : 'var(--blue)' }}>
                      Projected: {Math.round((( (issue?.time_spent || 0) + parseFloat(hours) ) / (issue?.story_points || issue?.original_estimate || 1)) * 100)}%
                    </span>
                  )}
               </div>
            </div>

            <div className="fg">
              <label className="fl">Date</label>
              <div className="iss-search" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
                <Calendar size={14} style={{ color: 'var(--text3)' }} />
                <input 
                  type="date" 
                  className="fi" 
                  value={date} 
                  onChange={e => setDate(e.target.value)} 
                  required 
                />
              </div>
            </div>

            <div className="fg">
              <label className="fl">Time Spent (Hours)</label>
              <div className="iss-search" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
                <Clock size={14} style={{ color: 'var(--text3)' }} />
                <input 
                  type="number" 
                  step="0.5"
                  className="fi" 
                  value={hours} 
                  onChange={e => setHours(e.target.value)} 
                  placeholder="e.g. 2.5"
                  autoFocus
                  required 
                />
              </div>
            </div>

            <div className="fg">
              <label className="fl">Comment / Activity</label>
              <textarea 
                className="ft" 
                value={description} 
                onChange={e => setDescription(e.target.value)} 
                placeholder="What did you work on?" 
                style={{ minHeight: 80 }}
              />
            </div>
          </div>
          
          <div className="modal-ftr">
            <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={loading || !hours}>
              {loading ? 'Logging...' : 'Log Work'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default LogWorkModal;
