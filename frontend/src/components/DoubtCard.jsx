import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Bookmark, Clock, Eye, Sparkles, UserCheck, ArrowRight } from 'lucide-react';
import { formatDateTime } from '../utils/format.js';
import { DoubtStatusBadge, InputTypeBadge } from './StatusBadge.jsx';

export function DoubtCard({ doubt, linkPrefix = '/student/doubts', showStudent = false }) {
  const navigate = useNavigate();

  return (
    <div
      className="card card-hover card-compact"
      style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 10 }}
      onClick={() => navigate(`${linkPrefix}/${doubt.id}`)}
    >
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span
            className="badge"
            style={{
              background: `${doubt.subject_color || '#2563EB'}18`,
              color: doubt.subject_color || '#2563EB',
            }}
          >
            {doubt.subject_name || 'General'}
          </span>
          {doubt.topic && <span className="badge badge-slate">{doubt.topic}</span>}
          <InputTypeBadge type={doubt.input_type} />
          {doubt.is_faq && <span className="badge badge-sky">FAQ</span>}
        </div>
        <DoubtStatusBadge status={doubt.status} />
      </div>

      <div>
        <h4 style={{ fontSize: '1.02rem', fontWeight: 700, color: 'var(--navy)' }}>
          {doubt.title}
        </h4>
        <p className="text-sm text-muted truncate-2 mt-1" style={{ marginBottom: 0 }}>
          {doubt.question_text}
        </p>
      </div>

      {doubt.answer_preview && (
        <div
          className="text-xs"
          style={{
            background: doubt.answered_by === 'teacher' ? '#f0fdf4' : '#f8fbff',
            border: `1px solid ${doubt.answered_by === 'teacher' ? '#bbf7d0' : '#dbeafe'}`,
            borderRadius: 10,
            padding: '8px 11px',
            color: 'var(--text-secondary)',
          }}
        >
          <div className="flex items-center gap-1 font-semibold mb-1" style={{ color: doubt.answered_by === 'teacher' ? '#059669' : '#1d4ed8' }}>
            {doubt.answered_by === 'teacher' ? <UserCheck size={13} /> : <Sparkles size={13} />}
            <span>{doubt.answered_by === 'teacher' ? 'Teacher Verified Answer' : 'AI Solution'}</span>
          </div>
          <div className="truncate-2">{doubt.answer_preview}</div>
        </div>
      )}

      <div className="flex items-center justify-between flex-wrap gap-2 text-xs text-muted" style={{ borderTop: '1px solid var(--border)', paddingTop: 10 }}>
        <div className="flex items-center gap-3 flex-wrap">
          {showStudent && <span>By <strong>{doubt.student_name}</strong></span>}
          <span className="flex items-center gap-1"><Clock size={12} /> {formatDateTime(doubt.created_at)}</span>
          <span className="flex items-center gap-1"><Eye size={12} /> {doubt.view_count || 0}</span>
          {doubt.is_saved && <span className="flex items-center gap-1" style={{ color: 'var(--primary)' }}><Bookmark size={12} fill="currentColor" /> Saved</span>}
        </div>
        <span className="flex items-center gap-1 font-semibold" style={{ color: 'var(--primary)' }}>
          View Solution <ArrowRight size={13} />
        </span>
      </div>
    </div>
  );
}
