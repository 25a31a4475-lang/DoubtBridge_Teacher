import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Bell, Calendar, CheckCheck, MessageSquare, Sparkles } from 'lucide-react';
import { apiFetch } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { formatDateTime } from '../utils/format.js';

export function NotificationsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [filterUnread, setFilterUnread] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiFetch(`/api/notifications?limit=100&unread_only=${filterUnread}`);
      setItems(res.items || []);
      setUnread(res.unread_count || 0);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [filterUnread]);

  const markAllRead = async () => {
    try {
      await apiFetch('/api/notifications/mark-all-read', { method: 'POST' });
      showToast('All notifications marked as read.', 'success');
      load();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const openNotification = async (n) => {
    if (!n.is_read) {
      await apiFetch(`/api/notifications/${n.id}/read`, { method: 'PATCH' }).catch(() => {});
    }
    if (n.related_entity_type === 'session') {
      navigate(user?.role === 'teacher' ? '/teacher/sessions' : '/student/sessions');
    } else if (n.related_entity_type === 'doubt' && n.related_entity_id) {
      navigate(user?.role === 'teacher' ? `/teacher/doubts/${n.related_entity_id}` : `/student/doubts/${n.related_entity_id}`);
    } else if (n.related_entity_type === 'subject') {
      navigate(user?.role === 'teacher' ? '/teacher/schedule-session' : '/student/subjects');
    } else {
      load();
    }
  };

  const iconFor = (type) => {
    if (type?.includes('session')) return <Calendar size={20} color="#2563eb" />;
    if (type?.includes('volume')) return <AlertTriangle size={20} color="#d97706" />;
    if (type?.includes('doubt') || type?.includes('answer')) return <MessageSquare size={20} color="#059669" />;
    return <Sparkles size={20} color="#0ea5e9" />;
  };

  return (
    <div style={{ maxWidth: 900, margin: '0 auto' }} className="flex-col gap-4">
      <div className="page-header" style={{ marginBottom: 4 }}>
        <div>
          <h1 className="page-title">Notifications</h1>
          <p className="page-subtitle">
            {unread} unread notification{unread === 1 ? '' : 's'} • Includes live session reminders (24h / 1h / 10m).
          </p>
        </div>
        <div className="flex gap-2">
          <button className={`btn btn-sm ${filterUnread ? 'btn-primary' : 'btn-outline'}`} onClick={() => setFilterUnread((v) => !v)}>
            {filterUnread ? 'Showing Unread' : 'Filter Unread'}
          </button>
          {unread > 0 && (
            <button className="btn btn-secondary btn-sm" onClick={markAllRead}>
              <CheckCheck size={15} /> Mark All Read
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="card empty-state">Loading notifications...</div>
      ) : items.length === 0 ? (
        <div className="card empty-state">
          <Bell size={32} color="#94a3b8" />
          <p className="text-sm mt-2">You're all caught up!</p>
        </div>
      ) : (
        <div className="flex-col gap-2">
          {items.map((n) => (
            <div
              key={n.id}
              className="card card-compact card-hover"
              style={{
                cursor: 'pointer',
                background: n.is_read ? '#fff' : '#eff6ff',
                borderLeft: n.is_read ? '1px solid var(--border)' : '4px solid var(--primary)',
                display: 'flex',
                gap: 14,
                alignItems: 'flex-start',
              }}
              onClick={() => openNotification(n)}
            >
              <div style={{ marginTop: 2 }}>{iconFor(n.notification_type)}</div>
              <div style={{ flex: 1 }}>
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <strong style={{ color: 'var(--navy)' }}>{n.title}</strong>
                  <span className="text-xs text-muted">{formatDateTime(n.created_at)}</span>
                </div>
                <p className="text-sm text-muted mt-1" style={{ marginBottom: 0 }}>{n.message}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
