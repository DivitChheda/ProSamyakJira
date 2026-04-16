import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { 
  BarChart2, 
  CheckCircle, 
  Clock, 
  AlertCircle, 
  TrendingUp, 
  Activity, 
  MoreHorizontal,
  FolderKanban,
  Plus
} from 'lucide-react';
import { Doughnut, Line } from 'react-chartjs-2';
import {
  Chart as ChartJS, ArcElement, Tooltip, Legend, CategoryScale, LinearScale, PointElement, LineElement, Filler
} from 'chart.js';
import { User } from '../App';

ChartJS.register(ArcElement, Tooltip, Legend, CategoryScale, LinearScale, PointElement, LineElement, Filler);

interface DashboardProps {
  user: User;
  onCreateIssue: () => void;
  onCreateProject: () => void;
}

const Dashboard: React.FC<DashboardProps> = ({ user, onCreateIssue, onCreateProject }) => {
  const [stats, setStats]       = useState<any>({ total: 0, open: 0, done: 0, high: 0 });
  const [myIssues, setMyIssues] = useState<any[]>([]);
  const [activities, setActivities] = useState<any[]>([]);
  const [activeSprints, setActiveSprints] = useState<any[]>([]);
  const [loading, setLoading]   = useState(true);

  const getGreeting = () => {
    const hr = new Date().getHours();
    if (hr < 12) return 'Good morning';
    if (hr < 17) return 'Good afternoon';
    return 'Good evening';
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const [sRes, iRes, aRes, spRes, pRes] = await Promise.all([
        api.get('/issues/stats/summary'),
        api.get('/issues?assignee_id=' + user.id + '&status_not=DONE'),
        api.get('/activity?limit=10'),
        api.get('/sprints?status=ACTIVE'),
        api.get('/projects')
      ]);
      setStats({
        ...(sRes || {}),
        projectCount: (pRes?.projects || pRes || []).length
      });
      setMyIssues((iRes?.issues || iRes || []).slice(0, 5));
      setActivities(aRes?.activities || aRes || []);
      setActiveSprints(spRes?.sprints || spRes || []);
    } catch { }
    finally { setLoading(false); }
  };

  const statusData = {
    labels: ['To Do', 'In Progress', 'Done', 'Other'],
    datasets: [{
      data: [stats.todo || 10, stats.in_progress || 5, stats.done || 12, stats.other || 2],
      backgroundColor: ['#8b949e', '#388bfd', '#3fb950', '#bc8cff'],
      borderWidth: 0,
      cutout: '70%'
    }]
  };

  const priorityData = {
    labels: ['Urgent', 'High', 'Medium', 'Low'],
    datasets: [{
      data: [stats.urgent || 2, stats.high || 8, stats.medium || 15, stats.low || 4],
      backgroundColor: ['#ff5630', '#ff7452', '#ffab00', '#36b37e'],
      borderWidth: 0,
      cutout: '70%'
    }]
  };

  const donutOpts = {
    maintainAspectRatio: false,
    plugins: {
      legend: { position: 'right' as const, labels: { font: { size: 10 }, usePointStyle: true, boxWidth: 6, padding: 8 } },
      tooltip: { enabled: true }
    }
  };

  if (loading) return <div className="loading-state"><div className="spinner"></div>Loading your workspace...</div>;

  return (
    <div className="page active dash-page">
      <div className="page-hdr">
        <div className="page-hdr-left">
          <h1>{getGreeting()}, {user.name.split(' ')[0]} 👋</h1>
          <p>Here’s what’s happening in your projects today.</p>
        </div>
        <div className="page-hdr-actions">
           {user.role === 'SUPER_ADMIN' && (
             <button className="btn btn-default" onClick={onCreateProject} style={{ marginRight: 8 }}><Plus size={14} /> New Project</button>
           )}
           <button className="btn btn-primary" onClick={onCreateIssue}>Create Issue</button>
        </div>

      </div>

      <div className="stats-row">
        <div className="stat-tile purple">
          <div className="stat-val">{stats.projectCount || 0}</div>
          <div className="stat-label">Total Active Projects</div>
          <div className="stat-delta neutral">Managed workspaces</div>
          <div className="stat-icon-wrap"><FolderKanban size={32} /></div>
        </div>
        <div className="stat-tile blue">
          <div className="stat-val">{stats.total || 0}</div>
          <div className="stat-label">Total Issues</div>
          <div className="stat-delta neutralize">System total</div>
          <div className="stat-icon-wrap"><BarChart2 size={32} /></div>
        </div>
        <div className="stat-tile amber">
          <div className="stat-val">{stats.open || 0}</div>
          <div className="stat-label">In Progress</div>
          <div className="stat-delta up">Active work</div>
          <div className="stat-icon-wrap"><Clock size={32} /></div>
        </div>
        <div className="stat-tile green">
          <div className="stat-val">{stats.done || 0}</div>
          <div className="stat-label">Completed</div>
          <div className="stat-delta up">All time</div>
          <div className="stat-icon-wrap"><CheckCircle size={32} /></div>
        </div>
      </div>

      <div className="dash-main-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {/* Charts Row */}
          <div className="dash-charts-row">
            <div className="card" style={{ padding: '16px' }}>
              <div className="dash-card-title">Status Distribution</div>
              <div style={{ height: '140px', marginTop: '12px' }}><Doughnut data={statusData} options={donutOpts} /></div>
            </div>
            <div className="card" style={{ padding: '16px' }}>
              <div className="dash-card-title">Priority Breakdown</div>
              <div style={{ height: '140px', marginTop: '12px' }}><Doughnut data={priorityData} options={donutOpts} /></div>
            </div>
          </div>

          {/* My Issues */}
          <div className="card dash-my-issues">
            <div className="dash-card-hdr">
              <div className="dash-card-title">My Open Issues</div>
              <button className="btn-icon"><MoreHorizontal size={14} /></button>
            </div>
            {myIssues.length > 0 ? (
              <div className="my-issues-list">
                {myIssues.map(i => (
                  <div key={i.id} className="my-issue-row" onClick={() => {}}>
                    <span className="mi-key">{i.project_key}-{i.issue_num}</span>
                    <span className="mi-title">{i.title}</span>
                    <span className={`mi-status b-blue`}>{i.status_name || i.status}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="dash-empty">No active issues assigned to you.</div>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {/* Active Sprint Progress */}
          <div className="card">
            <div className="dash-card-hdr">
              <div className="dash-card-title">Active Sprints</div>
            </div>
            {activeSprints.length > 0 ? (
              <div className="sprint-progress-block">
                {activeSprints.map(s => {
                  const prog = Math.min(100, Math.round(((s.completed_count || 0) / (s.total_count || 1)) * 100));
                  return (
                    <div key={s.id} className="sp-row">
                      <div className="sp-hdr">
                        <span style={{ fontWeight: 600 }}>{s.name}</span>
                        <span style={{ color: 'var(--text3)' }}>{prog}% done</span>
                      </div>
                      <div className="sp-bar-wrap">
                        <div className="sp-bar" style={{ width: `${prog}%` }}></div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="dash-empty">No active sprints in current projects.</div>
            )}
          </div>

          {/* Recent Activity */}
          <div className="card dash-activity">
            <div className="dash-card-hdr">
              <div className="dash-card-title">Recent Activity</div>
              <Activity size={14} style={{ color: 'var(--text3)' }} />
            </div>
            <div className="act-list">
              {activities.length > 0 ? activities.map(a => (
                <div key={a.id} className="act-item">
                   <div className="av" style={{ width: '24px', height: '24px', fontSize: '10px' }}>{a.user_name?.[0].toUpperCase()}</div>
                   <div className="act-body">
                      <div className="act-text"><strong>{a.user_name}</strong> {a.action} {a.entity_type} <strong>{a.entity_name}</strong></div>
                      <div className="act-time">{new Date(a.created_at).toLocaleDateString()}</div>
                   </div>
                </div>
              )) : <div className="dash-empty">No recent activity.</div>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
