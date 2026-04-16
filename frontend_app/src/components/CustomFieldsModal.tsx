import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { X, Plus, Trash2, Settings, List, Type, Hash, Calendar } from 'lucide-react';

interface CustomFieldsModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectId: string;
}

const CustomFieldsModal: React.FC<CustomFieldsModalProps> = ({ isOpen, onClose, projectId }) => {
  const [fields, setFields] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState('TEXT');
  const [newOpts, setNewOpts] = useState('');

  useEffect(() => {
    if (isOpen && projectId) loadFields();
  }, [isOpen, projectId]);

  const loadFields = async () => {
    setLoading(true);
    try {
      const res: any = await api.get(`/custom-fields?project_id=${projectId}`);
      setFields(res?.custom_fields || []);
    } catch { }
    finally { setLoading(false); }
  };

  const handleAddField = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    try {
      let options: string[] = [];
      if (newType === 'DROPDOWN') {
        options = newOpts.split(',').map(s => s.trim()).filter(Boolean);
      }
      await api.post('/custom-fields', { project_id: projectId, name: newName.trim(), type: newType, options });
      setNewName(''); setNewOpts('');
      loadFields();
    } catch { }
  };

  const handleDeleteField = async (id: string) => {
    if (!window.confirm('Delete this custom field? All values for this field across issues will be lost.')) return;
    try {
      await api.delete(`/custom-fields/${id}`);
      loadFields();
    } catch { }
  };

  if (!isOpen) return null;

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ width: '500px' }}>
        <div className="modal-hdr">
          <div className="modal-title">Manage Custom Fields</div>
          <button className="modal-close" onClick={onClose}><X size={18} /></button>
        </div>
        
        <div className="modal-body">
          <p style={{ fontSize: 13, color: 'var(--text3)', marginBottom: '16px' }}>
            Define custom fields to capture project-specific data on issues.
          </p>

          <form onSubmit={handleAddField} className="card" style={{ padding: '16px', background: 'var(--surface2)', marginBottom: '20px' }}>
             <div className="fg">
               <label className="fl">Field Name</label>
               <input className="fi" value={newName} onChange={e => setNewName(e.target.value)} placeholder="e.g. Build Number" required />
             </div>
             <div className="fg">
               <label className="fl">Field Type</label>
               <select className="fsel" value={newType} onChange={e => setNewType(e.target.value)} style={{ width: '100%' }}>
                 <option value="TEXT">Short Text</option>
                 <option value="NUMBER">Number</option>
                 <option value="DATE">Date</option>
                 <option value="DROPDOWN">Dropdown Menu</option>
               </select>
             </div>
             {newType === 'DROPDOWN' && (
               <div className="fg">
                 <label className="fl">Options (Comma separated)</label>
                 <textarea className="fi" value={newOpts} onChange={e => setNewOpts(e.target.value)} placeholder="Option A, Option B, Option C" style={{ minHeight: '60px' }} required />
               </div>
             )}
             <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: '8px' }}>
               <Plus size={14} /> Add Field
             </button>
          </form>

          <div className="field-list" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <label className="sb-label" style={{ paddingLeft: 0 }}>Existing Fields</label>
            {loading ? (
              <div className="loading-state"><div className="spinner"></div></div>
            ) : fields.length === 0 ? (
              <div className="dash-empty">No custom fields defined yet.</div>
            ) : fields.map(f => (
              <div key={f.id} className="card" style={{ padding: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: '13px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    {f.type === 'TEXT' && <Type size={12} />}
                    {f.type === 'NUMBER' && <Hash size={12} />}
                    {f.type === 'DATE' && <Calendar size={12} />}
                    {f.type === 'DROPDOWN' && <List size={12} />}
                    {f.name}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text3)' }}>{f.type} {f.type === 'DROPDOWN' && `(${f.options?.length || 0} options)`}</div>
                </div>
                <button className="btn btn-danger btn-xs" onClick={() => handleDeleteField(f.id)}><Trash2 size={12} /></button>
              </div>
            ))}
          </div>
        </div>
        
        <div className="modal-ftr">
          <button className="btn btn-default" onClick={onClose} style={{ width: '100%' }}>Close</button>
        </div>
      </div>
    </div>
  );
};

export default CustomFieldsModal;
