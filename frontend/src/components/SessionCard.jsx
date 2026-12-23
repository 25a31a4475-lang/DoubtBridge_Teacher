import React from 'react';
import { Calendar, Clock, ExternalLink, MapPin, Users, Video, CheckCircle2 } from 'lucide-react';
import { formatDateOnly, formatTime12 } from '../utils/format.js';
import { SessionStatusBadge } from './StatusBadge.jsx';

export function SessionCard({
  session,
  role = 'student',
  onRegister,
  onCancelRegistration,
  onViewDetails,
  busy = false,
}) {
  const isRegistered = session.my_registration_status === 'registered';
  const canRegister =
    role === 'student' &&
    !isRegistered &&
    ['scheduled', 'registration_open', 'starting_soon', 'live'].includes(session.status);
  const canJoin =
    session.meeting_link &&
    ['starting_soon', 'live', 'registration_open', 'scheduled'].includes(session.status) &&
    (role === 'teacher' || isRegistered);

  return (
    <div
      className="card card-hover"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        borderTop: `4px solid ${session.subject_color || '#2563EB'}`,
      }}
    >
      <div className="flex items-center justify-between flex-wrap gap-2">
        <span
          className="badge"
          style={{
            background: `${session.subject_color || '#2563EB'}18`,
            color: session.subject_color || '#2563EB',
          }}
        >
          {session.subject_name}
        </span>
        <div className="flex items-center gap-2">
          {isRegistered && role === 'student' && (
            <span className="badge badge-green">
              <CheckCircle2 size={12} /> Registered
            </span>
          )}
          <SessionStatusBadge status={session.status} />
        </div>
      </div>

      <div>
        <h3 style={{ fontSize: '1.12rem', fontWeight: 700, color: 'var(--navy)' }}>
          {session.title}
        </h3>
        <div className="text-xs text-muted mt-1">
          Hosted by <strong>{session.teacher_name}</strong>
          {session.my_attendance && (
            <> • Attendance: <strong style={{ color: session.my_attendance === 'present' ? '#059669' : '#dc2626', textTransform: 'capitalize' }}>{session.my_attendance}</strong></>
          )}
        </div>
      </div>

      {session.topics?.length > 0 && (
        <div className="chip-list">
          {session.topics.slice(0, 4).map((t) => (
            <span key={t} className="chip">{t}</span>
          ))}
          {session.topics.length > 4 && <span className="chip">+{session.topics.length - 4} more</span>}
        </div>
      )}

      <div
        className="flex-col gap-1 text-sm"
        style={{ background: '#f8fafc', padding: '12px 14px', borderRadius: 12, border: '1px solid var(--border)' }}
      >
        <div className="flex items-center gap-2">
          <Calendar size={15} color="#2563eb" />
          <span>{formatDateOnly(session.session_date)}</span>
        </div>
        <div className="flex items-center gap-2">
          <Clock size={15} color="#2563eb" />
          <span>{formatTime12(session.start_time)} – {formatTime12(session.end_time)} (IST)</span>
        </div>
        {session.meeting_link && (
          <div className="flex items-center gap-2">
            <Video size={15} color="#0ea5e9" />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              Online: {session.meeting_mode === 'hybrid' ? 'Hybrid Link Ready' : 'Video Meeting'}
            </span>
          </div>
        )}
        {session.classroom_location && (
          <div className="flex items-center gap-2">
            <MapPin size={15} color="#059669" />
            <span>{session.classroom_location}</span>
          </div>
        )}
        <div className="flex items-center gap-2">
          <Users size={15} color="#64748b" />
          <span>
            {session.registered_count} registered
            {session.max_students ? ` / ${session.max_students} seats` : ''}
            {session.linked_doubts_count > 0 ? ` • ${session.linked_doubts_count} doubts queued` : ''}
          </span>
        </div>
      </div>

      <div className="flex items-center flex-wrap gap-2 mt-1">
        {canRegister && (
          <button
            className="btn btn-primary btn-sm"
            disabled={busy}
            onClick={() => onRegister?.(session)}
          >
            Register for Session
          </button>
        )}
        {canJoin && (
          <a
            href={session.meeting_link}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-success btn-sm"
          >
            Join Session <ExternalLink size={13} />
          </a>
        )}
        <button
          className="btn btn-secondary btn-sm"
          onClick={() => onViewDetails?.(session)}
        >
          View Details
        </button>
        {role === 'student' && isRegistered && !['completed', 'cancelled'].includes(session.status) && (
          <button
            className="btn btn-outline btn-sm"
            disabled={busy}
            onClick={() => onCancelRegistration?.(session)}
          >
            Cancel Registration
          </button>
        )}
      </div>
    </div>
  );
}
