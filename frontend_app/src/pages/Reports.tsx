import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { BarChart2, TrendingUp, GitMerge, Target, Filter, Check, ChevronDown } from 'lucide-react';
import { Doughnut, Bar, Line } from 'react-chartjs-2';
import {
  Chart as ChartJS, ArcElement, CategoryScale, LinearScale,
  BarElement, PointElement, LineElement, Tooltip, Legend, Filler
} from 'chart.js';
import { User } from '../App';

ChartJS.register(ArcElement, CategoryScale, LinearScale, BarElement, PointElement, LineElement, Tooltip, Legend, Filler);

interface ReportsProps {
  user: User;
}

const TABS = [
  { id: 'overview', label: 'Overview', icon: <BarChart2 size={14} /> },
  { id: 'velocity', label: 'Velocity', icon: <TrendingUp size={14} /> },
  { id: 'crvr', label: 'Created vs Resolved', icon: <GitMerge size={14} /> },
  { id: 'burndown', label: 'Burndown', icon: <Target size={14} /> },
];

const Reports: React.FC<ReportsProps> = ({ user }) => {
  const [tab, setTab] = useState('overview');
  const [issues, setIssues] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [sprints, setSprints] = useState<any[]>([]);
  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([]);
  const [selSprintId, setSelSprintId] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [loading, setLoading] = useState(true);

  const filterRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => { loadBase(); }, []);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (filterRef.current && !filterRef.current.contains(e.target as Node)) {
        setShowFilters(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const loadBase = async () => {
    setLoading(true);
    try {
      const [iRes, pRes, sRes] = await Promise.all([
        api.get('/issues'),
        api.get('/projects'),
        api.get('/sprints'),
      ]);
      const fetchedIssues = iRes?.issues || iRes || [];
      const fetchedProjects = pRes?.projects || pRes || [];
      const fetchedSprints = sRes?.sprints || sRes || [];

      setIssues(fetchedIssues);
      setProjects(fetchedProjects);
      setSprints(fetchedSprints);

      // Default to all projects selected
      setSelectedProjectIds(fetchedProjects.map((p: any) => p.id));
      if (fetchedSprints.length > 0) setSelSprintId(fetchedSprints[0].id);
    } catch { }
    finally { setLoading(false); }
  };

  const filteredIssues = issues.filter(i => selectedProjectIds.includes(i.project_id));

  const toggleProject = (pid: string) => {
    setSelectedProjectIds(prev =>
      prev.includes(pid) ? prev.filter(id => id !== pid) : [...prev, pid]
    );
  };

  const toggleAll = () => {
    if (selectedProjectIds.length === projects.length) setSelectedProjectIds([]);
    else setSelectedProjectIds(projects.map(p => p.id));
  };

  const donutOpts = { maintainAspectRatio: false, plugins: { legend: { position: 'right' as const, labels: { font: { size: 11 }, boxWidth: 12 } } } };
  const barOpts = { maintainAspectRatio: false, scales: { y: { beginAtZero: true, grid: { color: 'rgba(0,0,0,0.05)' } }, x: { grid: { display: false } } } };

  const buildStatusChart = () => {
    const map: any = {};
    filteredIssues.forEach(i => {
      const k = i.status_name || i.status || 'TODO';
      map[k] = (map[k] || 0) + 1;
    });
    return {
      labels: Object.keys(map).length ? Object.keys(map) : ['None'],
      datasets: [{
        data: Object.values(map).length ? Object.values(map) : [1],
        backgroundColor: ['#2C4A66', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6'],
        borderWidth: 0
      }]
    };
  };

  const buildPriorityChart = () => {
    const map: any = {};
    filteredIssues.forEach(i => {
      const k = i.priority || 'MEDIUM';
      map[k] = (map[k] || 0) + 1;
    });
    return {
      labels: Object.keys(map),
      datasets: [{
        data: Object.values(map),
        backgroundColor: ['#EF4444', '#F59E0B', '#10B981', '#5A758C'],
        borderWidth: 0
      }]
    };
  };

  const buildVelocityChart = () => {
    // Fake velocity data for demonstration
    return {
      labels: ['Sprint 1', 'Sprint 2', 'Sprint 3', 'Sprint 4', 'Sprint 5'],
      datasets: [
        { label: 'Committed', data: [20, 25, 30, 28, 35], backgroundColor: '#388bfd44', borderColor: '#388bfd', borderWidth: 1 },
        { label: 'Completed', data: [18, 22, 28, 28, 32], backgroundColor: '#3fb95044', borderColor: '#3fb950', borderWidth: 1 }
      ]
    };
  };

  if (loading) return <div className="loading-state"><div className="spinner"></div>Crunching data...</div>;

  return (
    <div className="page active">
      <div className="page-hdr">
        <div className="page-hdr-left">
          <h1 className="font-serif">Reports</h1>
          <p>Analytical insights and project performance metrics.</p>
        </div>
        <div className="page-hdr-actions">
          <div className="nav-search-wrap" ref={filterRef}>
            <button
              className={`filter-btn ${selectedProjectIds.length < projects.length ? 'active' : ''}`}
              onClick={() => setShowFilters(!showFilters)}
            >
              <Filter size={14} />
              <span>
                {selectedProjectIds.length === projects.length ? 'All Projects' :
                  selectedProjectIds.length === 0 ? 'No Projects' : `${selectedProjectIds.length} Projects`}
              </span>
              <ChevronDown size={14} />
            </button>

            {showFilters && (
              <div className="search-dropdown" style={{ minWidth: '220px', padding: '8px 0' }}>
                <div className="search-footer" onClick={toggleAll} style={{ borderBottom: '1px solid var(--border)', marginBottom: 4 }}>
                  {selectedProjectIds.length === projects.length ? 'Deselect All' : 'Select All'}
                </div>
                <div style={{ maxHeight: '250px', overflowY: 'auto' }}>
                  {projects.map(p => (
                    <div key={p.id} className="search-result" onClick={() => toggleProject(p.id)}>
                      <div style={{
                        width: 16, height: 16, borderRadius: 3, border: '1px solid var(--border2)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        background: selectedProjectIds.includes(p.id) ? 'var(--blue)' : 'transparent',
                        color: '#fff'
                      }}>
                        {selectedProjectIds.includes(p.id) && <Check size={12} />}
                      </div>
                      <span className="sr-title">{p.name}</span>
                      <span className="sr-key">{p.key_code}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="rep-tabs">
        {TABS.map(t => (
          <button key={t.id} className={`rep-tab ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}>
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      <div style={{ marginTop: '20px' }}>
        {tab === 'overview' && (
          <div className="rep-container">
            <div className="rep-stats-row">
              <div className="metric-card">
                <span className="metric-label">Total Issues</span>
                <span className="metric-val">{filteredIssues.length}</span>
                <div className="metric-trend" style={{ color: 'var(--blue)' }}>Analyzed</div>
              </div>
              <div className="metric-card">
                <span className="metric-label">Completed</span>
                <span className="metric-val">{filteredIssues.filter(i => i.status === 'DONE').length}</span>
                <div className="metric-trend" style={{ color: 'var(--green)' }}>Healthy</div>
              </div>
              <div className="metric-card">
                <span className="metric-label">Active / Open</span>
                <span className="metric-val">{filteredIssues.filter(i => i.status !== 'DONE').length}</span>
                <div className="metric-trend" style={{ color: 'var(--amber)' }}>In Progress</div>
              </div>
              <div className="metric-card">
                <span className="metric-label">Efficiency</span>
                <span className="metric-val">{Math.round((filteredIssues.filter(i => i.status === 'DONE').length / (filteredIssues.length || 1)) * 100)}%</span>
                <div className="metric-trend" style={{ color: 'var(--purple)' }}>Overall</div>
              </div>
            </div>

            <div className="rep-layout">
              <div className="rep-main">
                <div className="rep-chart-card">
                  <div className="rep-chart-title">Current Issues per Project</div>
                  <div className="rep-chart-sub">Workspace distribution across active boards.</div>
                  <div style={{ height: '320px' }}><Bar
                    data={{
                      labels: projects.filter(p => selectedProjectIds.includes(p.id)).map(p => p.name),
                      datasets: [{
                        label: 'Issues',
                        data: projects.filter(p => selectedProjectIds.includes(p.id)).map(p => {
                          return filteredIssues.filter(i => i.project_id === p.id).length;
                        }),
                        backgroundColor: '#2C4A66'
                      }]
                    }}
                    options={barOpts}
                  /></div>
                </div>

                <div className="rep-chart-card">
                  <div className="rep-chart-title">Weekly Trend</div>
                  <div className="rep-chart-sub">Volume of created vs resolved issues.</div>
                  <div style={{ height: '240px' }}><Line
                    data={{
                      labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
                      datasets: [
                        { label: 'Created', data: [4, 7, 2, 8, 5, 1, 3], borderColor: '#2C4A66', tension: 0.4, fill: true, backgroundColor: 'rgba(44,74,102,0.05)' },
                        { label: 'Resolved', data: [2, 5, 4, 3, 6, 2, 4], borderColor: '#10B981', tension: 0.4 }
                      ]
                    }}
                    options={barOpts}
                  /></div>
                </div>
              </div>

              <div className="rep-side">
                <div className="rep-chart-card">
                  <div className="rep-chart-title">Status Distribution</div>
                  <div style={{ height: '240px' }}><Doughnut data={buildStatusChart()} options={donutOpts} /></div>
                </div>

                <div className="rep-chart-card">
                  <div className="rep-chart-title">Priority Breakdown</div>
                  <div style={{ height: '240px' }}><Doughnut data={buildPriorityChart()} options={donutOpts} /></div>
                </div>

                <div className="rep-chart-card">
                  <div className="rep-chart-title">Issue Type Balance</div>
                  <div style={{ height: '220px' }}>
                    <Doughnut
                      data={{
                        labels: ['Task', 'Bug', 'Story'],
                        datasets: [{ data: [15, 5, 10], backgroundColor: ['#2C4A66', '#EF4444', '#10B981'], borderWidth: 0 }]
                      }}
                      options={donutOpts}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'velocity' && (
          <div className="rep-chart-card rep-full">
            <div className="rep-chart-title">Sprint Velocity (Estimated Hours)</div>
            <div className="rep-chart-sub">Committed vs Completed comparison across sprints.</div>
            <div style={{ height: '300px' }}><Bar data={buildVelocityChart()} options={barOpts} /></div>
          </div>
        )}

        {tab === 'burndown' && (
          <div className="rep-main" style={{ gap: '16px' }}>
            <div className="rep-chart-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 18px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Target size={16} style={{ color: 'var(--blue)' }} />
                <span style={{ fontWeight: 700, fontSize: '14px' }}>Sprint Selection</span>
              </div>
              <select
                className="fsel"
                value={selSprintId}
                onChange={e => setSelSprintId(e.target.value)}
                style={{ minWidth: '240px' }}
              >
                <option value="">No Active Sprint</option>
                {sprints.map(s => (
                  <option key={s.id} value={s.id}>{s.name} ({s.status})</option>
                ))}
              </select>
            </div>

            <div className="rep-chart-card rep-full" style={{ minHeight: '400px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {!selSprintId ? (
                <div className="dash-empty" style={{ padding: '64px' }}>
                  <div style={{ background: 'var(--bg)', width: 64, height: 64, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 20 }}>
                    <Target size={32} style={{ color: 'var(--text3)' }} />
                  </div>
                  <h3 style={{ marginBottom: 8, fontSize: '18px' }}>No Sprint Selected</h3>
                  <p style={{ maxWidth: '320px', margin: '0 auto', color: 'var(--text3)' }}>
                    Select a completed or active sprint from the dropdown above to generate burndown data and track team velocity.
                  </p>
                </div>
              ) : (
                <div style={{ width: '100%', textAlign: 'center' }}>
                  <div className="rep-chart-title" style={{ fontSize: '16px', marginBottom: 20 }}>Burndown Chart for {sprints.find(s => s.id === selSprintId)?.name}</div>
                  <div className="dash-empty" style={{ opacity: 0.6 }}>
                    [ Burndown Chart Logic placeholder: Ideal vs Actual line will appear here ]
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'crvr' && (
          <div className="rep-chart-card rep-full">
            <div className="rep-chart-title">Created vs Resolved</div>
            <div style={{ height: '300px' }}><Line
              data={{
                labels: ['Week 1', 'Week 2', 'Week 3', 'Week 4', 'Week 5'],
                datasets: [
                  { label: 'Created', data: [5, 8, 12, 7, 9], borderColor: '#ff5630', tension: 0.3 },
                  { label: 'Resolved', data: [3, 6, 9, 8, 10], borderColor: '#3fb950', tension: 0.3 }
                ]
              }}
              options={barOpts}
            /></div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Reports;
