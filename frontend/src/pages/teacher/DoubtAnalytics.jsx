import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, CalendarPlus, Save } from 'lucide-react';
import { apiFetch } from '../../api/client.js';
import { useToast } from '../../context/ToastContext.jsx';
import { DailyTrendChart, DistributionPieChart, SubjectVolumeChart } from '../../components/Charts.jsx';

export function DoubtAnalytics() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [data, setData] = useState(null);
  const [thresholds, setThresholds] = useState({});
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/teacher/analytics');
      setData(res);
      const tMap = {};
      (res.subject_stats || []).forEach((s) => {
        tMap[s.subject_id] = s.threshold;
      });
      setThresholds(tMap);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const saveThreshold = async (subjectId) => {
    const val = Number(thresholds[subjectId]);
    if (!val || val < 1) {
      showToast('Threshold must be at least 1.', 'warning');
      return;
    }
    try {
      await apiFetch(`/api/teacher/subjects/${subjectId}/threshold`, {
        method: 'PUT',
        body: { pending_alert_threshold: val },
      });
      showToast('Alert threshold updated!', 'success');
      load();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  if (loading) return <div className="card empty-state">Loading analytics...</div>;
  if (!data) return <div className="card empty-state">Unable to load analytics.</div>;

  return (
    <div className="flex-col gap-4">
      <div className="page-header" style={{ marginBottom: 4 }}>
        <div>
          <h1 className="page-title">Doubt Analytics & Volume Monitoring</h1>
          <p className="page-subtitle">
            Configure subject alert thresholds, detect repeated doubt clusters, and plan targeted live sessions.
          </p>
        </div>
      </div>

      {/* Configurable Thresholds Table */}
      <div className="card">
        <h2 style={{ fontSize: '1.15rem', color: 'var(--navy)', marginBottom: 14 }}>
          Configurable High Doubt-Volume Thresholds
        </h2>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Subject</th>
                <th>Pending Doubts</th>
                <th>Students Waiting</th>
                <th>Alert Status</th>
                <th>Threshold</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {(data.subject_stats || []).map((s) => (
                <tr key={s.subject_id}>
                  <td className="font-bold">{s.subject_name}</td>
                  <td><strong>{s.pending_doubts}</strong></td>
                  <td>{s.students_waiting}</td>
                  <td>
                    {s.high_volume ? (
                      <span className="badge badge-amber"><AlertTriangle size={12} /> High Volume</span>
                    ) : (
                      <span className="badge badge-green">Normal</span>
                    )}
                  </td>
                  <td>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min="1"
                        max="500"
                        className="form-input"
                        style={{ width: 84, padding: '6px 10px' }}
                        value={thresholds[s.subject_id] ?? s.threshold}
                        onChange={(e) => setThresholds((prev) => ({ ...prev, [s.subject_id]: e.target.value }))}
                      />
                      <button className="btn btn-secondary btn-sm" onClick={() => saveThreshold(s.subject_id)}>
                        <Save size={13} /> Save
                      </button>
                    </div>
                  </td>
                  <td>
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={() => navigate(`/teacher/schedule-session?subject=${s.subject_id}`)}
                    >
                      <CalendarPlus size={13} /> Schedule
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Charts */}
      <div className="grid-2">
        <div className="card">
          <h3 style={{ fontSize: '1.08rem', color: 'var(--navy)', marginBottom: 12 }}>Subject Breakdown</h3>
          <SubjectVolumeChart data={data.subject_stats} />
        </div>
        <div className="card">
          <h3 style={{ fontSize: '1.08rem', color: 'var(--navy)', marginBottom: 12 }}>14-Day Doubt Submission Trend</h3>
          <DailyTrendChart data={data.daily_trend} />
        </div>
        <div className="card">
          <h3 style={{ fontSize: '1.08rem', color: 'var(--navy)', marginBottom: 12 }}>Doubt Status Distribution</h3>
          <DistributionPieChart data={data.status_distribution} nameKey="status" valueKey="count" />
        </div>
        <div className="card">
          <h3 style={{ fontSize: '1.08rem', color: 'var(--navy)', marginBottom: 12 }}>Input Mode Breakdown</h3>
          <DistributionPieChart data={data.input_distribution} nameKey="input_type" valueKey="count" />
        </div>
      </div>

      {/* Similar Doubt Clusters */}
      <div className="card">
        <h2 style={{ fontSize: '1.15rem', color: 'var(--navy)', marginBottom: 14 }}>
          Frequently Repeated & Similar Pending Doubt Clusters
        </h2>
        {(data.similar_clusters || []).length === 0 ? (
          <div className="empty-state text-sm">No pending doubt clusters right now.</div>
        ) : (
          <div className="grid-2">
            {data.similar_clusters.map((c) => (
              <div key={c.cluster_id} className="card card-compact" style={{ background: '#f8fbff', borderColor: 'var(--border-blue)' }}>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <strong style={{ color: 'var(--navy)' }}>{c.label}</strong>
                  <span className="badge badge-blue">
                    {c.doubt_count} doubts • {c.student_count} student{c.student_count === 1 ? '' : 's'}
                  </span>
                </div>
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                  {c.doubts.slice(0, 4).map((d) => (
                    <li key={d.id} style={{ marginBottom: 4 }}>{d.title}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
