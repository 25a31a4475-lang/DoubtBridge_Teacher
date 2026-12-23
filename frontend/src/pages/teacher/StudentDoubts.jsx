import React, { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { apiFetch } from '../../api/client.js';
import { useToast } from '../../context/ToastContext.jsx';
import { DoubtCard } from '../../components/DoubtCard.jsx';

export function StudentDoubts() {
  const { showToast } = useToast();
  const [subjects, setSubjects] = useState([]);
  const [doubts, setDoubts] = useState([]);
  const [loading, setLoading] = useState(true);

  const [subjectId, setSubjectId] = useState('');
  const [statusFilter, setStatusFilter] = useState('pending_group');
  const [inputType, setInputType] = useState('all');
  const [escalatedOnly, setEscalatedOnly] = useState(false);
  const [search, setSearch] = useState('');

  useEffect(() => {
    apiFetch('/api/subjects').then((s) => setSubjects(s || [])).catch(() => {});
  }, []);

  const loadDoubts = async () => {
    setLoading(true);
    try {
      const p = new URLSearchParams();
      if (subjectId) p.set('subject_id', subjectId);
      if (statusFilter) p.set('status', statusFilter);
      if (inputType !== 'all') p.set('input_type', inputType);
      if (escalatedOnly) p.set('escalated_only', 'true');
      if (search.trim()) p.set('search', search.trim());
      const res = await apiFetch(`/api/teacher/doubts?${p.toString()}`);
      setDoubts(res || []);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(loadDoubts, 180);
    return () => clearTimeout(t);
  }, [subjectId, statusFilter, inputType, escalatedOnly, search]);

  return (
    <div className="flex-col gap-4">
      <div className="page-header" style={{ marginBottom: 4 }}>
        <div>
          <h1 className="page-title">Student Doubts Queue</h1>
          <p className="page-subtitle">
            Inspect text, image/OCR, and voice-transcribed questions. Click any doubt to post a verified solution.
          </p>
        </div>
      </div>

      <div className="card card-compact">
        <div className="grid-4" style={{ gap: 12 }}>
          <div style={{ position: 'relative' }}>
            <Search size={16} color="#64748b" style={{ position: 'absolute', left: 12, top: 13 }} />
            <input
              className="form-input"
              style={{ paddingLeft: 36 }}
              placeholder="Search question or topic..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select className="form-select" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
            <option value="">All Subjects</option>
            {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <select className="form-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="all">All Statuses</option>
            <option value="pending_group">All Pending (Needs Attention)</option>
            <option value="pending">Pending Only</option>
            <option value="waiting_for_teacher">Waiting for Teacher</option>
            <option value="waiting_for_session">Waiting for Session</option>
            <option value="ai_answered">AI Answered</option>
            <option value="teacher_answered">Teacher Answered</option>
            <option value="resolved">Resolved</option>
          </select>
          <select className="form-select" value={inputType} onChange={(e) => setInputType(e.target.value)}>
            <option value="all">All Input Types</option>
            <option value="text">Text</option>
            <option value="image">Image / OCR</option>
            <option value="voice">Voice Transcript</option>
          </select>
        </div>
        <label className="flex items-center gap-2 mt-3 text-sm font-semibold" style={{ cursor: 'pointer', width: 'fit-content' }}>
          <input
            type="checkbox"
            checked={escalatedOnly}
            onChange={(e) => setEscalatedOnly(e.target.checked)}
          />
          Show escalated doubts only (student or AI requested teacher help)
        </label>
      </div>

      {loading ? (
        <div className="card empty-state">Loading student doubts...</div>
      ) : doubts.length === 0 ? (
        <div className="card empty-state">No doubts match the selected filters.</div>
      ) : (
        <div className="grid-2">
          {doubts.map((d) => (
            <DoubtCard key={d.id} doubt={d} linkPrefix="/teacher/doubts" showStudent />
          ))}
        </div>
      )}
    </div>
  );
}
