import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CalendarPlus,
  CheckCircle2,
  Clock,
  MessagesSquare,
  Star,
  Users,
} from 'lucide-react';
import { apiFetch } from '../../api/client.js';
import { useToast } from '../../context/ToastContext.jsx';
import { formatDateOnly, formatTime12 } from '../../utils/format.js';
import { SubjectVolumeChart } from '../../components/Charts.jsx';
import { DoubtCard } from '../../components/DoubtCard.jsx';
import { SessionStatusBadge } from '../../components/StatusBadge.jsx';

export function TeacherDashboard() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch('/api/teacher/dashboard')
      .then((res) => setData(res))
      .catch((err) => showToast(err.message, 'error'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="card empty-state">Loading teacher dashboard...</div>;
  if (!data) return <div className="card empty-state">Could not load dashboard.</div>;

  const { stats, alerts, subject_stats, upcoming_sessions, recent_doubts } = data;

  return (
    <div className="flex-col gap-4">
      <div className="page-header" style={{ marginBottom: 4 }}>
        <div>
          <h1 className="page-title">Teacher Dashboard</h1>
          <p className="page-subtitle">
            Monitor student doubts, respond to escalations, and organize live sessions when volume rises.
          </p>
        </div>
        <button className="btn btn-primary" onClick={() => navigate('/teacher/schedule-session')}>
          <CalendarPlus size={16} /> Schedule Doubt Session
        </button>
      </div>

      {/* High Doubt Volume Alerts */}
      {alerts?.length > 0 && (
        <div className="flex-col gap-2">
          {alerts.map((al) => (
            <div key={al.subject_id} className="alert-banner alert-warning" style={{ marginBottom: 0 }}>
              <div className="flex items-start gap-3">
                <AlertTriangle size={22} color="#b45309" style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  <div className="font-bold" style={{ fontSize: '0.98rem' }}>
                    {al.message}
                  </div>
                  <div className="text-xs mt-1">
                    {al.students_waiting} students waiting • Top topics:{' '}
                    <strong>{al.recommended_topics?.join(', ') || 'Various'}</strong>
                  </div>
                </div>
              </div>
              <button
                className="btn btn-primary btn-sm"
                onClick={() => navigate(`/teacher/schedule-session?subject=${al.subject_id}`)}
              >
                <CalendarPlus size={14} /> Schedule {al.subject_name} Session
              </button>
            </div>
          ))}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid-4">
        <div className="stat-card">
          <div>
            <div className="stat-label">Total Student Doubts</div>
            <div className="stat-value">{stats.total_doubts}</div>
          </div>
          <div className="stat-icon" style={{ background: '#dbeafe', color: '#1d4ed8' }}><MessagesSquare size={24} /></div>
        </div>
        <div className="stat-card">
          <div>
            <div className="stat-label">Pending Doubts</div>
            <div className="stat-value" style={{ color: stats.pending_doubts >= 10 ? '#d97706' : undefined }}>
              {stats.pending_doubts}
            </div>
            <div className="text-xs text-muted">{stats.escalated_doubts} escalated</div>
          </div>
          <div className="stat-icon" style={{ background: '#fef3c7', color: '#d97706' }}><Clock size={24} /></div>
        </div>
        <div className="stat-card">
          <div>
            <div className="stat-label">Answered & Resolved</div>
            <div className="stat-value">{stats.answered_doubts}</div>
            <div className="text-xs text-muted">{stats.resolved_doubts} resolved</div>
          </div>
          <div className="stat-icon" style={{ background: '#dcfce7', color: '#059669' }}><CheckCircle2 size={24} /></div>
        </div>
        <div className="stat-card">
          <div>
            <div className="stat-label">Active Students</div>
            <div className="stat-value">{stats.active_students} / {stats.total_students}</div>
            <div className="text-xs text-muted flex items-center gap-1">
              <Star size={11} color="#f59e0b" fill="#f59e0b" />
              {stats.average_rating ? `${stats.average_rating}/5 avg rating` : `${stats.total_session_registrations} session seats`}
            </div>
          </div>
          <div className="stat-icon" style={{ background: '#e0f2fe', color: '#0284c7' }}><Users size={24} /></div>
        </div>
      </div>

      {/* Subject Volume Chart + Upcoming Sessions */}
      <div className="grid-main-aside">
        <div className="card">
          <div className="card-header">
            <h2 style={{ fontSize: '1.15rem', color: 'var(--navy)' }}>Subject-Wise Doubt Volume</h2>
            <button className="btn btn-ghost btn-sm" onClick={() => navigate('/teacher/analytics')}>
              Configure Thresholds
            </button>
          </div>
          <SubjectVolumeChart data={subject_stats} />
        </div>

        <div className="card">
          <div className="card-header">
            <h2 style={{ fontSize: '1.15rem', color: 'var(--navy)' }}>Upcoming Sessions</h2>
            <button className="btn btn-ghost btn-sm" onClick={() => navigate('/teacher/sessions')}>
              Manage
            </button>
          </div>
          {upcoming_sessions.length === 0 ? (
            <div className="empty-state text-sm" style={{ padding: 24 }}>
              No upcoming sessions scheduled.
            </div>
          ) : (
            <div className="flex-col gap-2">
              {upcoming_sessions.map((s) => (
                <div
                  key={s.id}
                  style={{
                    padding: '12px 14px',
                    borderRadius: 12,
                    border: '1px solid var(--border)',
                    background: '#f8fafc',
                    cursor: 'pointer',
                  }}
                  onClick={() => navigate('/teacher/sessions')}
                >
                  <div className="flex items-center justify-between gap-2">
                    <strong className="text-sm" style={{ color: 'var(--navy)' }}>{s.title}</strong>
                    <SessionStatusBadge status={s.status} />
                  </div>
                  <div className="text-xs text-muted mt-1">
                    {s.subject_name} • {formatDateOnly(s.session_date)} • {formatTime12(s.start_time)} – {formatTime12(s.end_time)}
                  </div>
                  <div className="text-xs mt-1" style={{ color: 'var(--primary)', fontWeight: 600 }}>
                    {s.registered_count} students registered
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Student Doubts */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 style={{ fontSize: '1.22rem', color: 'var(--navy)' }}>Recently Submitted Doubts</h2>
          <button className="btn btn-ghost btn-sm" onClick={() => navigate('/teacher/doubts')}>
            View All Student Doubts
          </button>
        </div>
        <div className="grid-2">
          {recent_doubts.slice(0, 6).map((d) => (
            <DoubtCard key={d.id} doubt={d} linkPrefix="/teacher/doubts" showStudent />
          ))}
        </div>
      </section>
    </div>
  );
}
