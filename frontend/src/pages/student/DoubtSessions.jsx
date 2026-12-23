import React, { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, Clock, ExternalLink, FileText, MapPin, Video } from 'lucide-react';
import { apiFetch } from '../../api/client.js';
import { useToast } from '../../context/ToastContext.jsx';
import { formatDateOnly, formatTime12, formatFileSize } from '../../utils/format.js';
import { SessionCard } from '../../components/SessionCard.jsx';
import { SessionStatusBadge } from '../../components/StatusBadge.jsx';
import { Modal } from '../../components/Modal.jsx';
import { MathContent } from '../../utils/math.jsx';

export function DoubtSessions() {
  const { showToast } = useToast();
  const [tab, setTab] = useState('upcoming'); // upcoming | registered | completed | attendance
  const [sessions, setSessions] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [selectedSession, setSelectedSession] = useState(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [sRes, aRes] = await Promise.all([
        apiFetch('/api/sessions'),
        apiFetch('/api/sessions/my-attendance'),
      ]);
      setSessions(sRes || []);
      setAttendance(aRes || []);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleRegister = async (session) => {
    setBusyId(session.id);
    try {
      await apiFetch(`/api/sessions/${session.id}/register`, { method: 'POST' });
      showToast(`Registered for "${session.title}"! Reminders will arrive 24h, 1h, and 10m before start.`, 'success');
      await loadData();
      if (selectedSession?.id === session.id) openDetails(session);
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
      showToast('Registration cancelled.', 'info');
      await loadData();
      if (selectedSession?.id === session.id) openDetails(session);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const openDetails = async (session) => {
    try {
      const detail = await apiFetch(`/api/sessions/${session.id}`);
      setSelectedSession(detail);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const filtered = sessions.filter((s) => {
    if (tab === 'upcoming') return !['completed', 'cancelled'].includes(s.status);
    if (tab === 'registered') return s.my_registration_status === 'registered';
    if (tab === 'completed') return ['completed', 'cancelled'].includes(s.status);
    return true;
  });

  return (
    <div className="flex-col gap-4">
      <div className="page-header" style={{ marginBottom: 4 }}>
        <div>
          <h1 className="page-title">Live Doubt Sessions</h1>
          <p className="page-subtitle">
            Register for faculty-organized doubt-clearing sessions, receive IST reminders, access notes, and track attendance.
          </p>
        </div>
      </div>

      <div className="tabs">
        <button className={`tab-btn ${tab === 'upcoming' ? 'active' : ''}`} onClick={() => setTab('upcoming')}>
          Upcoming Sessions
        </button>
        <button className={`tab-btn ${tab === 'registered' ? 'active' : ''}`} onClick={() => setTab('registered')}>
          My Registered Sessions
        </button>
        <button className={`tab-btn ${tab === 'completed' ? 'active' : ''}`} onClick={() => setTab('completed')}>
          Completed & Past
        </button>
        <button className={`tab-btn ${tab === 'attendance' ? 'active' : ''}`} onClick={() => setTab('attendance')}>
          Attendance History ({attendance.length})
        </button>
      </div>

      {loading ? (
        <div className="card empty-state">Loading sessions...</div>
      ) : tab === 'attendance' ? (
        <div className="card">
          <h3 style={{ fontSize: '1.1rem', color: 'var(--navy)', marginBottom: 14 }}>My Session Attendance History</h3>
          {attendance.length === 0 ? (
            <div className="empty-state text-sm">No attendance records yet.</div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Session</th>
                    <th>Subject</th>
                    <th>Date & Time (IST)</th>
                    <th>Status</th>
                    <th>Remarks</th>
                  </tr>
                </thead>
                <tbody>
                  {attendance.map((a) => (
                    <tr key={a.id}>
                      <td className="font-semibold">{a.session_title}</td>
                      <td>{a.subject_name}</td>
                      <td>{formatDateOnly(a.session_date)} • {formatTime12(a.start_time)}</td>
                      <td>
                        <span className={`badge ${a.attendance_status === 'present' ? 'badge-green' : 'badge-red'}`} style={{ textTransform: 'capitalize' }}>
                          {a.attendance_status}
                        </span>
                      </td>
                      <td className="text-muted text-sm">{a.remarks || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : filtered.length === 0 ? (
        <div className="card empty-state">No sessions found in this tab.</div>
      ) : (
        <div className="grid-2">
          {filtered.map((s) => (
            <SessionCard
              key={s.id}
              session={s}
              role="student"
              busy={busyId === s.id}
              onRegister={handleRegister}
              onCancelRegistration={handleCancel}
              onViewDetails={openDetails}
            />
          ))}
        </div>
      )}

      {/* Session Detail Modal */}
      <Modal
        open={Boolean(selectedSession)}
        onClose={() => setSelectedSession(null)}
        title={selectedSession?.title || 'Session Details'}
        maxWidth={760}
      >
        {selectedSession && (
          <div className="flex-col gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="badge badge-blue">{selectedSession.subject_name}</span>
              <SessionStatusBadge status={selectedSession.status} />
              {selectedSession.my_registration_status === 'registered' && (
                <span className="badge badge-green"><CheckCircle2 size={12} /> Registered</span>
              )}
            </div>

            {selectedSession.description && (
              <p className="text-sm text-muted" style={{ margin: 0 }}>{selectedSession.description}</p>
            )}

            <div style={{ background: '#f8fafc', padding: 14, borderRadius: 12, border: '1px solid var(--border)' }} className="flex-col gap-2 text-sm">
              <div className="flex items-center gap-2"><Calendar size={15} color="#2563eb" /> <strong>Date:</strong> {formatDateOnly(selectedSession.session_date)}</div>
              <div className="flex items-center gap-2"><Clock size={15} color="#2563eb" /> <strong>Time:</strong> {formatTime12(selectedSession.start_time)} – {formatTime12(selectedSession.end_time)} IST</div>
              <div><strong>Faculty:</strong> {selectedSession.teacher_name}</div>
              {selectedSession.meeting_link && (
                <div className="flex items-center gap-2">
                  <Video size={15} color="#0ea5e9" />
                  <a href={selectedSession.meeting_link} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 font-semibold">
                    {selectedSession.meeting_link} <ExternalLink size={12} />
                  </a>
                </div>
              )}
              {selectedSession.classroom_location && (
                <div className="flex items-center gap-2"><MapPin size={15} color="#059669" /> {selectedSession.classroom_location}</div>
              )}
            </div>

            {selectedSession.topics?.length > 0 && (
              <div>
                <div className="text-xs font-bold text-muted mb-1">TOPICS COVERED</div>
                <div className="chip-list">
                  {selectedSession.topics.map((t) => <span key={t} className="chip">{t}</span>)}
                </div>
              </div>
            )}

            {selectedSession.session_notes && (
              <div className="card card-compact" style={{ background: '#eff6ff', borderColor: '#bfdbfe' }}>
                <div className="text-xs font-bold mb-1" style={{ color: '#1d4ed8' }}>SESSION NOTES & SUMMARY</div>
                <MathContent content={selectedSession.session_notes} />
              </div>
            )}

            {selectedSession.materials?.length > 0 && (
              <div>
                <div className="text-xs font-bold text-muted mb-2">SESSION MATERIALS</div>
                <div className="flex-col gap-2">
                  {selectedSession.materials.map((m) => (
                    <a
                      key={m.id}
                      href={m.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-outline btn-sm"
                      style={{ justifyContent: 'space-between' }}
                    >
                      <span className="flex items-center gap-2"><FileText size={14} /> {m.title} ({formatFileSize(m.file_size_bytes)})</span>
                      <ExternalLink size={13} />
                    </a>
                  ))}
                </div>
              </div>
            )}

            {selectedSession.session_doubts?.length > 0 && (
              <div>
                <div className="text-xs font-bold text-muted mb-2">DISCUSSED DOUBTS & PUBLISHED SOLUTIONS</div>
                <div className="flex-col gap-2">
                  {selectedSession.session_doubts.map((sd) => (
                    <div key={sd.id} className="card card-compact" style={{ background: '#f8fafc' }}>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <strong className="text-sm">{sd.title}</strong>
                        <span className={`badge ${sd.discussed ? 'badge-green' : 'badge-amber'}`}>
                          {sd.discussed ? 'Discussed' : 'Queued'}
                        </span>
                      </div>
                      {sd.teacher_solution && (
                        <div className="mt-2" style={{ background: '#f0fdf4', padding: 10, borderRadius: 8, border: '1px solid #bbf7d0' }}>
                          <div className="text-xs font-bold" style={{ color: '#059669' }}>Teacher Solution:</div>
                          <MathContent content={sd.teacher_solution} />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex gap-2 justify-between mt-2">
              {selectedSession.my_registration_status !== 'registered' && !['completed', 'cancelled'].includes(selectedSession.status) ? (
                <button className="btn btn-primary" disabled={busyId === selectedSession.id} onClick={() => handleRegister(selectedSession)}>
                  Register for Session
                </button>
              ) : <div />}
              <button className="btn btn-outline" onClick={() => setSelectedSession(null)}>Close</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
