import React, { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { apiFetch } from '../../api/client.js';
import { useToast } from '../../context/ToastContext.jsx';
import { DoubtCard } from '../../components/DoubtCard.jsx';

export function AnsweredDoubts() {
  const { showToast } = useToast();
  const [subjects, setSubjects] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [answeredBy, setAnsweredBy] = useState('');

  const fetchData = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (subjectId) params.set('subject_id', subjectId);
      if (answeredBy) params.set('answered_by', answeredBy);
      if (search.trim()) params.set('search', search.trim());
      const res = await apiFetch(`/api/doubts/answered?${params.toString()}`);
      setItems(res || []);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    apiFetch('/api/subjects').then((s) => setSubjects(s || [])).catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(fetchData, 200);
    return () => clearTimeout(t);
  }, [subjectId, answeredBy, search]);

  return (
    <div className="flex-col gap-4">
      <div className="page-header" style={{ marginBottom: 4 }}>
        <div>
          <h1 className="page-title">Recently Answered Doubts</h1>
          <p className="page-subtitle">Search verified teacher explanations and step-by-step AI solutions.</p>
        </div>
      </div>

      <div className="card card-compact">
        <div className="grid-3" style={{ gap: 12 }}>
          <div style={{ position: 'relative' }}>
            <Search size={16} color="#64748b" style={{ position: 'absolute', left: 12, top: 13 }} />
            <input
              className="form-input"
              style={{ paddingLeft: 36 }}
              placeholder="Search questions or topics..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select className="form-select" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
            <option value="">All Subjects</option>
            {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <select className="form-select" value={answeredBy} onChange={(e) => setAnsweredBy(e.target.value)}>
            <option value="">Answered By: All</option>
            <option value="teacher">Teacher Verified</option>
            <option value="ai">AI Tutor</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="card empty-state">Searching solutions...</div>
      ) : items.length === 0 ? (
        <div className="card empty-state">No answered doubts match your filter.</div>
      ) : (
        <div className="grid-2">
          {items.map((d) => <DoubtCard key={d.id} doubt={d} />)}
        </div>
      )}
    </div>
  );
}
