export function formatDateTime(isoString) {
  if (!isoString) return '—';
  try {
    const d = new Date(isoString);
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return isoString;
  }
}

export function formatDateOnly(dateStr) {
  if (!dateStr) return '—';
  try {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    return dt.toLocaleDateString('en-IN', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
}

export function formatTime12(timeStr) {
  if (!timeStr) return '—';
  const [hStr, mStr] = timeStr.split(':');
  let h = parseInt(hStr, 10);
  const m = mStr || '00';
  const suffix = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${m} ${suffix}`;
}

export function formatFileSize(bytes) {
  if (!bytes && bytes !== 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function initials(name) {
  if (!name) return 'DB';
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}

export const DOUBT_STATUS_META = {
  pending: { label: 'Pending', cls: 'badge-amber' },
  ai_answered: { label: 'AI Answered', cls: 'badge-blue' },
  waiting_for_teacher: { label: 'Waiting for Teacher', cls: 'badge-purple' },
  teacher_answered: { label: 'Teacher Answered', cls: 'badge-green' },
  waiting_for_session: { label: 'Waiting for Session', cls: 'badge-sky' },
  resolved: { label: 'Resolved', cls: 'badge-green' },
};

export const SESSION_STATUS_META = {
  scheduled: { label: 'Scheduled', cls: 'badge-slate' },
  registration_open: { label: 'Registration Open', cls: 'badge-blue' },
  starting_soon: { label: 'Starting Soon', cls: 'badge-amber' },
  live: { label: 'Live Now', cls: 'badge-red' },
  completed: { label: 'Completed', cls: 'badge-green' },
  cancelled: { label: 'Cancelled', cls: 'badge-slate' },
};
