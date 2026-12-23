import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Atom,
  BookOpen,
  Calculator,
  CalendarDays,
  CheckCircle2,
  Clock,
  Dna,
  FlaskConical,
  HelpCircle,
  MessageSquarePlus,
  Sparkles,
} from 'lucide-react';
import { apiFetch } from '../../api/client.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { DoubtCard } from '../../components/DoubtCard.jsx';
import { SessionCard } from '../../components/SessionCard.jsx';

const ICON_MAP = { Calculator, Atom, FlaskConical, Dna, BookOpen };

export function StudentHome() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [subjects, setSubjects] = useState([]);
  const [myDoubts, setMyDoubts] = useState([]);
  const [answered, setAnswered] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [sRes, mRes, aRes, sesRes] = await Promise.all([
        apiFetch('/api/subjects'),
        apiFetch('/api/doubts/mine'),
        apiFetch('/api/doubts/answered?limit=4'),
        apiFetch('/api/sessions'),
      ]);
      setSubjects(sRes || []);
      setMyDoubts(mRes || []);
      setAnswered(aRes || []);
      setSessions((sesRes || []).filter((s) => !['completed', 'cancelled'].includes(s.status)));
    } catch (err) {
      showToast(err.message || 'Failed to load dashboard data.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleRegister = async (session) => {
    setBusyId(session.id);
    try {
      await apiFetch(`/api/sessions/${session.id}/register`, { method: 'POST' });
      showToast(`Registered for "${session.title}"!`, 'success');
      loadAll();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (session) => {
    setBusyId(session.id);
    try {
      await apiFetch(`/api/sessions/${session.id}/register`, { method: 'DELETE' });
      showToast('Session registration cancelled.', 'info');
      loadAll();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const pendingCount = myDoubts.filter((d) => ['pending', 'waiting_for_teacher', 'waiting_for_session'].includes(d.status)).length;
  const resolvedCount = myDoubts.filter((d) => ['ai_answered', 'teacher_answered', 'resolved'].includes(d.status)).length;
  const registeredSessionsCount = sessions.filter((s) => s.my_registration_status === 'registered').length;

  return (
    <div className="flex-col gap-4">
      {/* Welcome Banner */}
      <div
        className="card"
        style={{
          background: 'linear-gradient(135deg, #0b2545 0%, #1d4ed8 65%, #0ea5e9 100%)',
          color: 'white',
          border: 'none',
          padding: 28,
        }}
      >
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <span className="badge" style={{ background: 'rgba(255,255,255,0.18)', color: 'white', marginBottom: 10 }}>
              <Sparkles size={13} /> Welcome Back
            </span>
            <h1 style={{ color: 'white', fontSize: '1.75rem', fontWeight: 800 }}>
              Hello, {user?.full_name?.split(' ')[0]}! What would you like to learn today?
            </h1>
            <p style={{ color: '#dbeafe', marginTop: 6, marginBottom: 0 }}>
              No Doubt Is Too Small. No Question Is Too Silly. Ask via Text, Image/OCR, or English & Telugu Voice.
            </p>
          </div>
          <div className="flex gap-2 flex-wrap">
            <button
              className="btn btn-lg"
              style={{ background: 'white', color: '#1d4ed8' }}
              onClick={() => navigate('/student/ask')}
            >
              <MessageSquarePlus size={18} /> Ask a Doubt
            </button>
            <button
              className="btn btn-lg"
              style={{ background: 'rgba(255,255,255,0.16)', color: 'white', borderColor: 'rgba(255,255,255,0.35)' }}
              onClick={() => navigate('/student/sessions')}
            >
              <CalendarDays size={18} /> Live Sessions
            </button>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid-4">
        <div className="stat-card">
          <div>
            <div className="stat-label">My Total Doubts</div>
            <div className="stat-value">{myDoubts.length}</div>
          </div>
          <div className="stat-icon" style={{ background: '#dbeafe', color: '#1d4ed8' }}><HelpCircle size={24} /></div>
        </div>
        <div className="stat-card">
          <div>
            <div className="stat-label">Pending / Waiting</div>
            <div className="stat-value">{pendingCount}</div>
          </div>
          <div className="stat-icon" style={{ background: '#fef3c7', color: '#d97706' }}><Clock size={24} /></div>
        </div>
        <div className="stat-card">
          <div>
            <div className="stat-label">Answered / Resolved</div>
            <div className="stat-value">{resolvedCount}</div>
          </div>
          <div className="stat-icon" style={{ background: '#dcfce7', color: '#059669' }}><CheckCircle2 size={24} /></div>
        </div>
        <div className="stat-card">
          <div>
            <div className="stat-label">Registered Sessions</div>
            <div className="stat-value">{registeredSessionsCount}</div>
          </div>
          <div className="stat-icon" style={{ background: '#e0f2fe', color: '#0284c7' }}><CalendarDays size={24} /></div>
        </div>
      </div>

      {/* Explore Subjects */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 style={{ fontSize: '1.25rem', color: 'var(--navy)' }}>Explore Subjects</h2>
          <button className="btn btn-ghost btn-sm" onClick={() => navigate('/student/subjects')}>
            View All
          </button>
        </div>
        <div className="grid-4">
          {subjects.map((subj) => {
            const Icon = ICON_MAP[subj.icon_name] || BookOpen;
            return (
              <div
                key={subj.id}
                className="subject-card"
                style={{ '--card-accent': subj.color_hex }}
                onClick={() => navigate(`/student/subjects?slug=${subj.slug}`)}
              >
                <div className="flex items-center justify-between">
                  <div className="subject-icon-box"><Icon size={24} /></div>
                  <span className="badge badge-slate">{subj.total_doubts} doubts</span>
                </div>
                <div>
                  <h3 style={{ fontSize: '1.08rem', color: 'var(--navy)' }}>{subj.name}</h3>
                  <p className="text-xs text-muted mt-1 truncate-2" style={{ marginBottom: 0 }}>
                    {subj.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Upcoming Sessions + Recent Answered */}
      <div className="grid-main-aside">
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 style={{ fontSize: '1.25rem', color: 'var(--navy)' }}>Recently Answered Doubts</h2>
            <button className="btn btn-ghost btn-sm" onClick={() => navigate('/student/answered')}>
              Search & Filter
            </button>
          </div>
          {loading ? (
            <div className="card empty-state">Loading recent solutions...</div>
          ) : answered.length === 0 ? (
            <div className="card empty-state">No answered doubts yet. Be the first to ask!</div>
          ) : (
            <div className="flex-col gap-3">
              {answered.map((d) => <DoubtCard key={d.id} doubt={d} />)}
            </div>
          )}
        </section>

        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 style={{ fontSize: '1.25rem', color: 'var(--navy)' }}>Upcoming Doubt Sessions</h2>
            <button className="btn btn-ghost btn-sm" onClick={() => navigate('/student/sessions')}>
              All Sessions
            </button>
          </div>
          {sessions.length === 0 ? (
            <div className="card empty-state text-sm">No upcoming doubt sessions right now.</div>
          ) : (
            <div className="flex-col gap-3">
              {sessions.slice(0, 2).map((s) => (
                <SessionCard
                  key={s.id}
                  session={s}
                  role="student"
                  busy={busyId === s.id}
                  onRegister={handleRegister}
                  onCancelRegistration={handleCancel}
                  onViewDetails={() => navigate('/student/sessions')}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
