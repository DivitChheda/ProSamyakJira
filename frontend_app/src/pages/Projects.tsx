import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { Plus, Trash2, FolderKanban, Settings2 } from 'lucide-react';
import { User, PageId } from '../App';
import CustomFieldsModal from '../components/CustomFieldsModal';
import EditProjectModal from '../components/EditProjectModal';


interface ProjectsProps {
  user: User;
  onCreateClick: () => void;
  onToast: (msg: string, type: any) => void;
  onNavigate: (page: PageId) => void;
}


const Projects: React.FC<ProjectsProps> = ({ user, onCreateClick, onToast, onNavigate }) => {
  const [projects, setProjects] = useState<any[]>([]);
  const [loading, setLoading]   = useState(true);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [isCFModalOpen, setIsCFModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<any>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);


  const isSuperAdmin = user.role === 'SUPER_ADMIN';
  const isAdmin = user.role === 'SUPER_ADMIN' || user.role === 'ADMIN';


  useEffect(() => { load(); }, []);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/projects');
      setProjects(res?.projects || res || []);
    } catch { }
    finally { setLoading(false); }
  };

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (!window.confirm('Delete this project? All issues and data will be lost.')) return;
    try {
      await api.delete(`/projects/${id}`);
      onToast('Project deleted', 'success');
      load();
    } catch (e: any) { onToast(e.error || 'Failed to delete project', 'error'); }
  };

  const handleManageFields = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setSelectedProjectId(id);
    setIsCFModalOpen(true);
  };

  const handleEdit = (e: React.MouseEvent, project: any) => {
    e.stopPropagation();
    setEditingProject(project);
    setIsEditModalOpen(true);
  };


  return (
    <div className="page active">
      <div className="page-hdr">
        <div className="page-hdr-left">
          <h1>Projects</h1>
          <p>{projects.length} project{projects.length !== 1 ? 's' : ''} in total.</p>
        </div>
        {isSuperAdmin && (
          <button className="btn btn-primary" onClick={onCreateClick}><Plus size={14} /> New Project</button>
        )}
      </div>

      {loading ? (
        <div className="loading-state"><div className="spinner"></div>Loading projects...</div>
      ) : projects.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">📁</div>
          <div className="empty-title">No projects yet</div>
          <div className="empty-sub">Create your first project to get started.</div>
          {isSuperAdmin && <button className="btn btn-primary" onClick={onCreateClick}><Plus size={14} /> Create Project</button>}
        </div>
      ) : (
        <div className="proj-grid">
          {projects.map(p => (
            <div 
              key={p.id} 
              className="proj-card" 
              onClick={() => { 
                localStorage.setItem('pt_last_project', p.id); 
                onToast(`Switching to: ${p.name}`, 'success');
                onNavigate('board');
              }}
            >

              <div className="proj-card-hdr">
                <div className="proj-key-badge" style={{ background: p.color || '#388bfd' }}>
                  {(p.key_code || p.name).slice(0, 2).toUpperCase()}
                </div>
                <div style={{ display: 'flex', gap: '4px' }}>
                  {isSuperAdmin && (
                    <>
                      <button className="btn btn-default btn-xs" onClick={(e) => handleEdit(e, p)} title="Edit Project Settings">
                        <Settings2 size={12} /> Edit
                      </button>
                      <button className="btn btn-default btn-xs" onClick={(e) => handleManageFields(e, p.id)} title="Manage Custom Fields">
                        <Settings2 size={12} /> Fields
                      </button>
                      <button className="btn btn-danger btn-xs" onClick={(e) => handleDelete(e, p.id)} title="Delete project">
                        <Trash2 size={12} />
                      </button>
                    </>
                  )}
                </div>
              </div>
              <div className="proj-name">{p.name}</div>
              <div className="proj-desc">{p.description || 'No description provided.'}</div>
              <div className="proj-footer">
                <div className="proj-stat">
                  <div className="proj-stat-val">{p.issue_count || 0}</div>
                  <div className="proj-stat-lbl">Issues</div>
                </div>
                <div className="proj-stat">
                  <div className="proj-stat-val">{p.sprint_count || 0}</div>
                  <div className="proj-stat-lbl">Sprints</div>
                </div>
                <div className="proj-stat">
                  <div className="proj-stat-val">{p.member_count || 0}</div>
                  <div className="proj-stat-lbl">Members</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {selectedProjectId && (
        <CustomFieldsModal 
          isOpen={isCFModalOpen} 
          onClose={() => setIsCFModalOpen(false)} 
          projectId={selectedProjectId} 
        />
      )}

      {editingProject && (
        <EditProjectModal
          isOpen={isEditModalOpen}
          onClose={() => setIsEditModalOpen(false)}
          onUpdated={() => { onToast('Project updated', 'success'); load(); }}
          project={editingProject}
        />
      )}

    </div>
  );
};

export default Projects;
