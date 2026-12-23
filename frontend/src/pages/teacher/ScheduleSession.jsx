import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CalendarPlus, CheckSquare, Loader2, Users } from 'lucide-react';
import { apiFetch } from '../../api/client.js';
import { useToast } from '../../context/ToastContext.jsx';

function defaultFutureDate(days = 1) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function ScheduleSession() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [subjects, setSubjects] = useState([]);
  const [students, setStudents] = useState([]);
  const [candidates, setCandidates] = useState(null);

  const [subjectId, setSubjectId] = useState(searchParams.get('subject') || '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [selectedTopics, setSelectedTopics] = useState([]);
  const [customTopic, setCustomTopic] = useState('');
  const [sessionDate, setSessionDate] = useState(defaultFutureDate(1));
  const [startTime, setStartTime] = useState('16:00');
  const [endTime, setEndTime] = useState('17:00');
  const [meetingMode, setMeetingMode] = useState('online');
  const [meetingLink, setMeetingLink] = useState('');
  const [classroomLocation, setClassroomLocation] = useState('');
  const [visibility, setVisibility] = useState('all_students');
  const [targetStudentIds, setTargetStudentIds] = useState([]);
  const [selectedDoubtIds, setSelectedDoubtIds] = useState([]);
  const [maxStudents, setMaxStudents] = useState(60);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    Promise.all([
      apiFetch('/api/subjects').catch(() => []),
      apiFetch('/api/teacher/students').catch(() => []),
    ]).then(([sList, stList]) => {
      setSubjects(sList || []);
      setStudents(stList || []);
      if (!searchParams.get('subject') && sList?.length) {
        setSubjectId(String(sList[0].id));
      }
    });
  }, []);

  useEffect(() => {
    if (!subjectId) return;
    apiFetch(`/api/sessions/candidates/${subjectId}`)
      .then((res) => {
        setCandidates(res);
        if (!title || title.endsWith('Doubt Clearing Session')) {
          setTitle(`${res.subject_name} Doubt Clearing Session`);
        }
        setSelectedTopics(res.suggested_topics?.slice(0, 3) || []);
        setSelectedDoubtIds(res.pending_doubts?.slice(0, 6).map((d) => d.id) || []);
      })
      .catch(() => {});
  }, [subjectId]);

  const toggleTopic = (t) => {
    setSelectedTopics((prev) =>
      prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]
    );
  };

  const addCustomTopic = () => {
    const clean = customTopic.trim();
    if (!clean) return;
    if (!selectedTopics.includes(clean)) setSelectedTopics((prev) => [...prev, clean]);
    setCustomTopic('');
  };

  const toggleDoubt = (id) => {
    setSelectedDoubtIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleCluster = (doubtIds) => {
    const allIn = doubtIds.every((id) => selectedDoubtIds.includes(id));
    if (allIn) {
      setSelectedDoubtIds((prev) => prev.filter((id) => !doubtIds.includes(id)));
    } else {
      setSelectedDoubtIds((prev) => Array.from(new Set([...prev, ...doubtIds])));
    }
  };

  const toggleStudent = (id) => {
    setTargetStudentIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handlePublish = async (e) => {
    e.preventDefault();
    if (!subjectId) {
      showToast('Please select a subject.', 'warning');
      return;
    }
    if (endTime <= startTime) {
      showToast('End time must be later than start time.', 'error');
      return;
    }
    if (visibility === 'selected_students' && targetStudentIds.length === 0) {
      showToast('Select at least one target student or choose All Students.', 'warning');
      return;
    }

    setSubmitting(true);
    try {
      await apiFetch('/api/sessions', {
        method: 'POST',
        body: {
          title: title.trim(),
          description: description.trim() || null,
          subject_id: Number(subjectId),
          topics: selectedTopics,
          session_date: sessionDate,
          start_time: startTime,
          end_time: endTime,
          meeting_mode: meetingMode,
          meeting_link: meetingLink.trim() || null,
          classroom_location: classroomLocation.trim() || null,
          visibility,
          target_student_ids: visibility === 'selected_students' ? targetStudentIds : [],
          max_students: maxStudents ? Number(maxStudents) : null,
          selected_doubt_ids: selectedDoubtIds,
        },
      });
      showToast('Doubt clearing session published and students notified!', 'success');
      navigate('/teacher/sessions');
    } catch (err) {
      showToast(err.message || 'Could not publish session.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ maxWidth: 1120, margin: '0 auto' }} className="flex-col gap-4">
      <div className="page-header" style={{ marginBottom: 4 }}>
        <div>
          <h1 className="page-title">Schedule Doubt Session</h1>
          <p className="page-subtitle">
            Sessions are never auto-published without your approval. Select topics, clustered doubts, timings, and audience.
          </p>
        </div>
      </div>

      {candidates && candidates.pending_count >= candidates.threshold && (
        <div className="alert-banner alert-warning" style={{ marginBottom: 0 }}>
          <div className="flex items-center gap-2 text-sm">
            <AlertTriangle size={18} />
            <span>
              <strong>High Doubt Volume Detected!</strong> {candidates.subject_name} currently has{' '}
              <strong>{candidates.pending_count} pending doubts</strong> (threshold: {candidates.threshold}).
            </span>
          </div>
        </div>
      )}

      <form onSubmit={handlePublish} className="grid-main-aside">
        {/* Main Form */}
        <div className="card">
          <div className="grid-2" style={{ gap: 14 }}>
            <div className="form-group">
              <label className="form-label">Subject *</label>
              <select
                className="form-select"
                required
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.pending_doubts} pending)
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Pending Doubts Snapshot</label>
              <div
                className="form-input"
                style={{ background: '#f8fafc', fontWeight: 700, color: 'var(--primary)' }}
              >
                {candidates ? `${candidates.pending_count} pending doubts` : 'Loading...'}
              </div>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Session Title *</label>
            <input
              className="form-input"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Mathematics Doubt Clearing Session"
            />
          </div>

          <div className="form-group">
            <label className="form-label">Session Description</label>
            <textarea
              className="form-textarea"
              style={{ minHeight: 85 }}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain what doubts will be covered and how students should prepare..."
            />
          </div>

          {/* Topics */}
          <div className="form-group">
            <label className="form-label">Topics to Discuss</label>
            <div className="chip-list mb-2">
              {(candidates?.suggested_topics || []).map((t) => {
                const active = selectedTopics.includes(t);
                return (
                  <button
                    key={t}
                    type="button"
                    className={`btn btn-sm ${active ? 'btn-primary' : 'btn-outline'}`}
                    style={{ padding: '5px 11px', fontSize: '0.78rem', borderRadius: 999 }}
                    onClick={() => toggleTopic(t)}
                  >
                    {active ? '✓ ' : '+ '}{t}
                  </button>
                );
              })}
            </div>
            <div className="flex gap-2">
              <input
                className="form-input"
                placeholder="Add another topic..."
                value={customTopic}
                onChange={(e) => setCustomTopic(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCustomTopic(); } }}
              />
              <button type="button" className="btn btn-secondary btn-sm" onClick={addCustomTopic}>
                Add
              </button>
            </div>
          </div>

          {/* Date & Time */}
          <div className="grid-3" style={{ gap: 12 }}>
            <div className="form-group">
              <label className="form-label">Session Date (IST) *</label>
              <input
                type="date"
                className="form-input"
                required
                value={sessionDate}
                onChange={(e) => setSessionDate(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Start Time *</label>
              <input
                type="time"
                className="form-input"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">End Time *</label>
              <input
                type="time"
                className="form-input"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
              />
            </div>
          </div>

          {/* Meeting Mode & Location */}
          <div className="grid-2" style={{ gap: 12 }}>
            <div className="form-group">
              <label className="form-label">Session Mode</label>
              <select className="form-select" value={meetingMode} onChange={(e) => setMeetingMode(e.target.value)}>
                <option value="online">Online Video Link</option>
                <option value="classroom">Physical Classroom</option>
                <option value="hybrid">Hybrid (Online + Classroom)</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Max Students (Optional)</label>
              <input
                type="number"
                min="1"
                max="2000"
                className="form-input"
                value={maxStudents}
                onChange={(e) => setMaxStudents(e.target.value)}
              />
            </div>
          </div>

          {(meetingMode === 'online' || meetingMode === 'hybrid') && (
            <div className="form-group">
              <label className="form-label">Online Meeting URL {meetingMode === 'online' ? '*' : ''}</label>
              <input
                type="url"
                className="form-input"
                required={meetingMode === 'online'}
                value={meetingLink}
                onChange={(e) => setMeetingLink(e.target.value)}
                placeholder="https://meet.google.com/your-session-link"
              />
            </div>
          )}

          {(meetingMode === 'classroom' || meetingMode === 'hybrid') && (
            <div className="form-group">
              <label className="form-label">Classroom Location {meetingMode === 'classroom' ? '*' : ''}</label>
              <input
                className="form-input"
                required={meetingMode === 'classroom'}
                value={classroomLocation}
                onChange={(e) => setClassroomLocation(e.target.value)}
                placeholder="e.g., Science Block – Seminar Hall B"
              />
            </div>
          )}

          {/* Target Audience */}
          <div className="form-group">
            <label className="form-label flex items-center gap-1"><Users size={15} /> Target Students</label>
            <div className="flex gap-3 mb-2">
              <label className="flex items-center gap-2 text-sm" style={{ cursor: 'pointer' }}>
                <input
                  type="radio"
                  name="visibility"
                  checked={visibility === 'all_students'}
                  onChange={() => setVisibility('all_students')}
                />
                All Students
              </label>
              <label className="flex items-center gap-2 text-sm" style={{ cursor: 'pointer' }}>
                <input
                  type="radio"
                  name="visibility"
                  checked={visibility === 'selected_students'}
                  onChange={() => setVisibility('selected_students')}
                />
                Selected Students Only
              </label>
            </div>
            {visibility === 'selected_students' && (
              <div style={{ maxHeight: 160, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 10, padding: 10 }}>
                {students.map((st) => (
                  <label key={st.id} className="flex items-center gap-2 text-sm" style={{ padding: '4px 0', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={targetStudentIds.includes(st.id)}
                      onChange={() => toggleStudent(st.id)}
                    />
                    <span>{st.full_name} <span className="text-xs text-muted">({st.email})</span></span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <button type="submit" className="btn btn-primary btn-lg btn-block mt-2" disabled={submitting}>
            {submitting ? <Loader2 size={18} className="spin" /> : <CalendarPlus size={18} />}
            {submitting ? 'Publishing Session...' : 'Publish Doubt Session & Notify Students'}
          </button>
        </div>

        {/* Aside: Clustered Pending Doubts to Queue */}
        <div className="card">
          <div className="flex items-center justify-between mb-2">
            <h3 style={{ fontSize: '1.05rem', color: 'var(--navy)' }}>
              Queue Pending Doubts
            </h3>
            <span className="badge badge-blue">{selectedDoubtIds.length} selected</span>
          </div>
          <p className="text-xs text-muted mb-3">
            Similar questions are automatically grouped together. Selected doubts are linked to this session for discussion.
          </p>

          {(candidates?.clusters || []).length === 0 ? (
            <div className="empty-state text-sm" style={{ padding: 20 }}>No pending doubts for this subject.</div>
          ) : (
            <div className="flex-col gap-3" style={{ maxHeight: 620, overflowY: 'auto' }}>
              {candidates.clusters.map((c) => {
                const allSelected = c.doubt_ids.every((id) => selectedDoubtIds.includes(id));
                return (
                  <div key={c.cluster_id} style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 12, background: '#f8fafc' }}>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <strong className="text-sm" style={{ color: 'var(--navy)' }}>{c.label}</strong>
                      <button
                        type="button"
                        className={`btn btn-sm ${allSelected ? 'btn-primary' : 'btn-outline'}`}
                        style={{ padding: '4px 8px', fontSize: '0.72rem' }}
                        onClick={() => toggleCluster(c.doubt_ids)}
                      >
                        <CheckSquare size={12} /> {allSelected ? 'Deselect' : 'Select'} Group ({c.doubt_count})
                      </button>
                    </div>
                    <div className="flex-col gap-1">
                      {c.doubts.map((d) => (
                        <label key={d.id} className="flex items-start gap-2 text-xs" style={{ cursor: 'pointer', padding: '4px 0' }}>
                          <input
                            type="checkbox"
                            checked={selectedDoubtIds.includes(d.id)}
                            onChange={() => toggleDoubt(d.id)}
                            style={{ marginTop: 2 }}
                          />
                          <span>{d.title}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </form>
    </div>
  );
}
