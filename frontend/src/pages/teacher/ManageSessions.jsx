import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarPlus,
  CheckCircle2,
  ExternalLink,
  FileText,
  Save,
  Upload,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '../../api/client.js';
import { useToast } from '../../context/ToastContext.jsx';
import { formatDateOnly, formatFileSize, formatTime12 } from '../../utils/format.js';
import { SessionCard } from '../../components/SessionCard.jsx';
import { SessionStatusBadge } from '../../components/StatusBadge.jsx';
import { Modal } from '../../components/Modal.jsx';

export function ManageSessions() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeSession, setActiveSession] = useState(null);
  const [modalTab, setModalTab] = useState('overview'); // overview | attendance | doubts | materials

  // Edit state
  const [editForm, setEditForm] = useState({});
  const [attendanceMap, setAttendanceMap] = useState({});
  const [matTitle, setMatTitle] = useState('');
  const [matFile, setMatFile] = useState(null);
  const [solutionDrafts, setSolutionDrafts] = useState({});

  const loadSessions = async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/sessions');
      setSessions(res || []);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSessions();
  }, []);

  const openManage = async (sess) => {
    try {
      const detail = await apiFetch(`/api/sessions/${sess.id}`);
      setActiveSession(detail);
      setModalTab('overview');
      setEditForm({
        title: detail.title,
        session_date: detail.session_date,
        start_time: detail.start_time,
        end_time: detail.end_time,
        meeting_link: detail.meeting_link || '',
        classroom_location: detail.classroom_location || '',
        session_notes: detail.session_notes || '',
      });
      const aMap = {};
      (detail.registrations || []).forEach((r) => {
        aMap[r.student_id] = r.attendance_status || 'present';
      });
      setAttendanceMap(aMap);
      const sDraft = {};
      (detail.session_doubts || []).forEach((sd) => {
        sDraft[sd.doubt_id] = {
          text: sd.teacher_solution || '',
          discussed: Boolean(sd.discussed),
          resolve: sd.status === 'resolved',
        };
      });
      setSolutionDrafts(sDraft);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const refreshActive = async (id) => {
    const detail = await apiFetch(`/api/sessions/${id}`);
    setActiveSession(detail);
    loadSessions();
  };

  const handleSaveSession = async () => {
    try {
      await apiFetch(`/api/sessions/${activeSession.id}`, {
        method: 'PUT',
        body: {
          title: editForm.title,
          session_date: editForm.session_date,
          start_time: editForm.start_time,
          end_time: editForm.end_time,
          meeting_link: editForm.meeting_link || null,
          classroom_location: editForm.classroom_location || null,
          session_notes: editForm.session_notes || null,
        },
      });
      showToast('Session updated! Registered students notified if rescheduled.', 'success');
      refreshActive(activeSession.id);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleChangeStatus = async (status) => {
    let reason = null;
    if (status === 'cancelled') {
      reason = window.prompt('Reason for cancelling this session (notified to students):', 'Faculty schedule update');
      if (reason === null) return;
    }
    try {
      await apiFetch(`/api/sessions/${activeSession.id}`, {
        method: 'PUT',
        body: { status, cancellation_reason: reason },
      });
      showToast(
        status === 'completed'
          ? 'Session marked completed! Remember: pending doubts are NOT auto-resolved until you review them.'
          : `Session marked as ${status}.`,
        'info',
        5500
      );
      refreshActive(activeSession.id);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSaveAttendance = async () => {
    const records = (activeSession.registrations || []).map((r) => ({
      student_id: r.student_id,
      attendance_status: attendanceMap[r.student_id] || 'absent',
    }));
    try {
      await apiFetch(`/api/sessions/${activeSession.id}/attendance`, {
        method: 'POST',
        body: { records },
      });
      showToast('Attendance saved successfully!', 'success');
      refreshActive(activeSession.id);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleUploadMaterial = async (e) => {
    e.preventDefault();
    if (!matFile) {
      showToast('Please select a file to upload.', 'warning');
      return;
    }
    try {
      const fd = new FormData();
      fd.append('title', matTitle.trim() || matFile.name);
      fd.append('file', matFile);
      await apiFetch(`/api/sessions/${activeSession.id}/materials`, { method: 'POST', body: fd });
      setMatTitle('');
      setMatFile(null);
      showToast('Session material uploaded and students notified!', 'success');
      refreshActive(activeSession.id);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleLinkDoubt = async (doubtId) => {
    try {
      await apiFetch(`/api/sessions/${activeSession.id}/doubts`, {
        method: 'POST',
        body: { doubt_ids: [doubtId] },
      });
      showToast('Doubt queued for this session.', 'success');
      refreshActive(activeSession.id);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSaveDoubtSolution = async (doubtId) => {
    const draft = solutionDrafts[doubtId];
    if (!draft?.text?.trim()) {
      showToast('Enter a solution before saving.', 'warning');
      return;
    }
    try {
      await apiFetch(`/api/sessions/${activeSession.id}/doubts/${doubtId}/solution`, {
        method: 'PUT',
        body: {
          teacher_solution: draft.text.trim(),
          discussed: draft.discussed,
          mark_resolved: draft.resolve,
        },
      });
      showToast('Session solution published to student!', 'success');
      refreshActive(activeSession.id);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="flex-col gap-4">
      <div className="page-header" style={{ marginBottom: 4 }}>
        <div>
          <h1 className="page-title">Manage Doubt Sessions</h1>
          <p className="page-subtitle">
            Edit timings, view registrations, mark attendance, upload materials, and publish session doubt solutions.
          </p>
        </div>
        <button className="btn btn-primary" onClick={() => navigate('/teacher/schedule-session')}>
          <CalendarPlus size={16} /> New Session
        </button>
      </div>

      {loading ? (
        <div className="card empty-state">Loading sessions...</div>
      ) : sessions.length === 0 ? (
        <div className="card empty-state">No doubt sessions scheduled yet.</div>
      ) : (
        <div className="grid-2">
          {sessions.map((s) => (
            <SessionCard
              key={s.id}
              session={s}
              role="teacher"
              onViewDetails={openManage}
            />
          ))}
        </div>
      )}

      {/* Manage Session Modal */}
      <Modal
        open={Boolean(activeSession)}
        onClose={() => setActiveSession(null)}
        title={activeSession ? `Manage: ${activeSession.title}` : 'Manage Session'}
        maxWidth={860}
      >
        {activeSession && (
          <div className="flex-col gap-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <span className="badge badge-blue">{activeSession.subject_name}</span>
                <SessionStatusBadge status={activeSession.status} />
                <span className="text-xs text-muted">
                  {formatDateOnly(activeSession.session_date)} • {formatTime12(activeSession.start_time)} – {formatTime12(activeSession.end_time)}
                </span>
              </div>
              <div className="flex gap-2">
                {!['completed', 'cancelled'].includes(activeSession.status) && (
                  <>
                    <button className="btn btn-success btn-sm" onClick={() => handleChangeStatus('completed')}>
                      <CheckCircle2 size={14} /> Mark Completed
                    </button>
                    <button className="btn btn-danger btn-sm" onClick={() => handleChangeStatus('cancelled')}>
                      <XCircle size={14} /> Cancel Session
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="tabs">
              <button className={`tab-btn ${modalTab === 'overview' ? 'active' : ''}`} onClick={() => setModalTab('overview')}>
                Edit & Notes
              </button>
              <button className={`tab-btn ${modalTab === 'attendance' ? 'active' : ''}`} onClick={() => setModalTab('attendance')}>
                Attendance ({activeSession.registrations?.length || 0})
              </button>
              <button className={`tab-btn ${modalTab === 'doubts' ? 'active' : ''}`} onClick={() => setModalTab('doubts')}>
                Session Doubts ({activeSession.session_doubts?.length || 0})
              </button>
              <button className={`tab-btn ${modalTab === 'materials' ? 'active' : ''}`} onClick={() => setModalTab('materials')}>
                Materials ({activeSession.materials?.length || 0})
              </button>
            </div>

            {modalTab === 'overview' && (
              <div className="flex-col gap-2">
                <div className="form-group">
                  <label className="form-label">Session Title</label>
                  <input className="form-input" value={editForm.title || ''} onChange={(e) => setEditForm((f) => ({ ...f, title: e.target.value }))} />
                </div>
                <div className="grid-3" style={{ gap: 10 }}>
                  <div className="form-group">
                    <label className="form-label">Date</label>
                    <input type="date" className="form-input" value={editForm.session_date || ''} onChange={(e) => setEditForm((f) => ({ ...f, session_date: e.target.value }))} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Start Time</label>
                    <input type="time" className="form-input" value={editForm.start_time || ''} onChange={(e) => setEditForm((f) => ({ ...f, start_time: e.target.value }))} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">End Time</label>
                    <input type="time" className="form-input" value={editForm.end_time || ''} onChange={(e) => setEditForm((f) => ({ ...f, end_time: e.target.value }))} />
                  </div>
                </div>
                <div className="grid-2" style={{ gap: 10 }}>
                  <div className="form-group">
                    <label className="form-label">Meeting Link</label>
                    <input className="form-input" value={editForm.meeting_link || ''} onChange={(e) => setEditForm((f) => ({ ...f, meeting_link: e.target.value }))} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Classroom Location</label>
                    <input className="form-input" value={editForm.classroom_location || ''} onChange={(e) => setEditForm((f) => ({ ...f, classroom_location: e.target.value }))} />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Session Notes / Key Takeaways</label>
                  <textarea className="form-textarea" style={{ minHeight: 100 }} value={editForm.session_notes || ''} onChange={(e) => setEditForm((f) => ({ ...f, session_notes: e.target.value }))} />
                </div>
                <button className="btn btn-primary" onClick={handleSaveSession}>
                  <Save size={15} /> Save Changes & Notify if Rescheduled
                </button>
              </div>
            )}

            {modalTab === 'attendance' && (
              <div className="flex-col gap-3">
                {(activeSession.registrations || []).length === 0 ? (
                  <div className="empty-state text-sm">No students registered yet.</div>
                ) : (
                  <>
                    <div className="table-wrap">
                      <table className="table">
                        <thead>
                          <tr>
                            <th>Student</th>
                            <th>Email</th>
                            <th>Attendance</th>
                          </tr>
                        </thead>
                        <tbody>
                          {activeSession.registrations.map((r) => (
                            <tr key={r.student_id}>
                              <td className="font-semibold">{r.student_name}</td>
                              <td className="text-muted text-sm">{r.student_email}</td>
                              <td>
                                <div className="flex gap-2">
                                  <button
                                    type="button"
                                    className={`btn btn-sm ${attendanceMap[r.student_id] === 'present' ? 'btn-success' : 'btn-outline'}`}
                                    onClick={() => setAttendanceMap((m) => ({ ...m, [r.student_id]: 'present' }))}
                                  >
                                    Present
                                  </button>
                                  <button
                                    type="button"
                                    className={`btn btn-sm ${attendanceMap[r.student_id] === 'absent' ? 'btn-danger' : 'btn-outline'}`}
                                    onClick={() => setAttendanceMap((m) => ({ ...m, [r.student_id]: 'absent' }))}
                                  >
                                    Absent
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <button className="btn btn-primary" onClick={handleSaveAttendance}>
                      <Save size={15} /> Save Attendance Records
                    </button>
                  </>
                )}
              </div>
            )}

            {modalTab === 'doubts' && (
              <div className="flex-col gap-3">
                {(activeSession.session_doubts || []).length === 0 ? (
                  <div className="text-sm text-muted">No doubts linked to this session yet.</div>
                ) : (
                  activeSession.session_doubts.map((sd) => {
                    const draft = solutionDrafts[sd.doubt_id] || { text: '', discussed: true, resolve: false };
                    return (
                      <div key={sd.id} className="card card-compact" style={{ background: '#f8fafc' }}>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <strong className="text-sm">{sd.title}</strong>
                          <span className="badge badge-slate">{sd.student_name} • {sd.topic}</span>
                        </div>
                        <p className="text-xs text-muted mb-2">{sd.question_text}</p>
                        <textarea
                          className="form-textarea"
                          style={{ minHeight: 75 }}
                          placeholder="Enter post-session solution / explanation..."
                          value={draft.text}
                          onChange={(e) => setSolutionDrafts((prev) => ({
                            ...prev,
                            [sd.doubt_id]: { ...draft, text: e.target.value },
                          }))}
                        />
                        <div className="flex items-center justify-between flex-wrap gap-2 mt-2">
                          <div className="flex gap-3 text-xs font-semibold">
                            <label className="flex items-center gap-1" style={{ cursor: 'pointer' }}>
                              <input
                                type="checkbox"
                                checked={draft.discussed}
                                onChange={(e) => setSolutionDrafts((prev) => ({
                                  ...prev,
                                  [sd.doubt_id]: { ...draft, discussed: e.target.checked },
                                }))}
                              />
                              Discussed
                            </label>
                            <label className="flex items-center gap-1" style={{ cursor: 'pointer' }}>
                              <input
                                type="checkbox"
                                checked={draft.resolve}
                                onChange={(e) => setSolutionDrafts((prev) => ({
                                  ...prev,
                                  [sd.doubt_id]: { ...draft, resolve: e.target.checked },
                                }))}
                              />
                              Mark Doubt Resolved
                            </label>
                          </div>
                          <button className="btn btn-primary btn-sm" onClick={() => handleSaveDoubtSolution(sd.doubt_id)}>
                            Publish Solution
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}

                {activeSession.available_pending_doubts?.length > 0 && (
                  <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
                    <div className="text-xs font-bold text-muted mb-2">ADD MORE PENDING {activeSession.subject_name.toUpperCase()} DOUBTS</div>
                    <div className="flex-col gap-2">
                      {activeSession.available_pending_doubts.slice(0, 8).map((d) => (
                        <div key={d.id} className="flex items-center justify-between gap-2 text-sm" style={{ padding: '6px 10px', background: '#fff', borderRadius: 8, border: '1px solid var(--border)' }}>
                          <span>{d.title} <span className="text-xs text-muted">({d.topic})</span></span>
                          <button className="btn btn-secondary btn-sm" onClick={() => handleLinkDoubt(d.id)}>+ Queue</button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {modalTab === 'materials' && (
              <div className="flex-col gap-3">
                <form onSubmit={handleUploadMaterial} className="card card-compact" style={{ background: '#f8fafc' }}>
                  <div className="grid-2" style={{ gap: 10 }}>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">Material Title</label>
                      <input className="form-input" placeholder="e.g., Integration Practice Sheet" value={matTitle} onChange={(e) => setMatTitle(e.target.value)} />
                    </div>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">File (PDF, Image, DOC, PPT)</label>
                      <input type="file" className="form-input" style={{ padding: 7 }} onChange={(e) => setMatFile(e.target.files?.[0] || null)} />
                    </div>
                  </div>
                  <button type="submit" className="btn btn-primary btn-sm mt-3">
                    <Upload size={14} /> Upload & Notify Registered Students
                  </button>
                </form>

                {(activeSession.materials || []).length === 0 ? (
                  <div className="text-sm text-muted">No session materials uploaded yet.</div>
                ) : (
                  <div className="flex-col gap-2">
                    {activeSession.materials.map((m) => (
                      <a key={m.id} href={m.url} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm" style={{ justifyContent: 'space-between' }}>
                        <span className="flex items-center gap-2"><FileText size={14} /> {m.title} ({formatFileSize(m.file_size_bytes)})</span>
                        <ExternalLink size={13} />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
