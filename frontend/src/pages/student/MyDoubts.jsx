import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bookmark, MessageSquarePlus } from 'lucide-react';
import { apiFetch } from '../../api/client.js';
import { useToast } from '../../context/ToastContext.jsx';
import { DoubtCard } from '../../components/DoubtCard.jsx';

const TABS = [
  { id: 'all', label: 'All Doubts' },
  { id: 'pending', label: 'Pending' },
  { id: 'ai_answered', label: 'AI Answered' },
  { id: 'teacher_answered', label: 'Teacher Answered' },
  { id: 'waiting_for_session', label: 'Waiting for Session' },
  { id: 'resolved', label: 'Resolved' },
  { id: 'saved', label: 'Saved Bookmarks', icon: Bookmark },
];

export function MyDoubts() {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [tab, setTab] = useState('all');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const path =
      tab === 'saved'
        ? '/api/doubts/saved'
        : `/api/doubts/mine?status=${encodeURIComponent(tab)}`;
    apiFetch(path)
      .then((res) => setItems(res || []))
      .catch((err) => showToast(err.message, 'error'))
      .finally(() => setLoading(false));
  }, [tab]);

  return (
    <div className="flex-col gap-4">
      <div className="page-header" style={{ marginBottom: 4 }}>
        <div>
          <h1 className="page-title">My Doubts & History</h1>
          <p className="page-subtitle">Track status, revisit conversations, ask follow-ups, and view saved answers.</p>
        </div>
        <button className="btn btn-primary" onClick={() => navigate('/student/ask')}>
          <MessageSquarePlus size={16} /> Ask a New Doubt
        </button>
      </div>

      <div className="tabs">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={`tab-btn ${tab === t.id ? 'active' : ''}`}
            onClick={() => setTab(t.id)}
          >
            {t.icon && <Bookmark size={14} />}
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="card empty-state">Loading your doubts...</div>
      ) : items.length === 0 ? (
        <div className="card empty-state">
          <p>No doubts found in this category.</p>
          <button className="btn btn-secondary btn-sm mt-2" onClick={() => navigate('/student/ask')}>
            Ask Your First Doubt
          </button>
        </div>
      ) : (
        <div className="grid-2">
          {items.map((d) => <DoubtCard key={d.id} doubt={d} />)}
        </div>
      )}
    </div>
  );
}
