import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, Calendar, MessageSquare, AlertTriangle, Sparkles } from 'lucide-react';
import { apiFetch } from '../api/client.js';
import { formatDateTime } from '../utils/format.js';

export function NotificationBell({ role }) {
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const ref = useRef(null);
  const navigate = useNavigate();

  const fetchUnread = async () => {
    try {
      const res = await apiFetch('/api/notifications/unread-count');
      setUnread(res.unread_count || 0);
    } catch {
      // ignore transient network errors during poll
    }
  };

  const fetchList = async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/notifications?limit=12');
      setItems(res.items || []);
      setUnread(res.unread_count || 0);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUnread();
    const id = setInterval(fetchUnread, 30000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const onDocClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const toggleOpen = () => {
    const next = !open;
    setOpen(next);
    if (next) fetchList();
  };

  const handleMarkAll = async () => {
    try {
      await apiFetch('/api/notifications/mark-all-read', { method: 'POST' });
      setUnread(0);
      setItems((prev) => prev.map((i) => ({ ...i, is_read: true })));
    } catch {
      // ignore
    }
  };

  const handleClick = async (n) => {
    if (!n.is_read) {
      try {
        await apiFetch(`/api/notifications/${n.id}/read`, { method: 'PATCH' });
        setUnread((u) => Math.max(0, u - 1));
        setItems((prev) => prev.map((i) => (i.id === n.id ? { ...i, is_read: true } : i)));
      } catch {
        // ignore
      }
    }
    setOpen(false);
    if (n.related_entity_type === 'session') {
      navigate(role === 'teacher' ? '/teacher/sessions' : '/student/sessions');
    } else if (n.related_entity_type === 'doubt' && n.related_entity_id) {
      navigate(role === 'teacher' ? `/teacher/doubts/${n.related_entity_id}` : `/student/doubts/${n.related_entity_id}`);
    } else if (n.related_entity_type === 'subject') {
      navigate(role === 'teacher' ? '/teacher/schedule-session' : '/student/subjects');
    }
  };

  const iconFor = (type) => {
    if (type?.includes('session')) return <Calendar size={16} color="#2563eb" />;
    if (type?.includes('volume')) return <AlertTriangle size={16} color="#d97706" />;
    if (type?.includes('doubt') || type?.includes('answer')) return <MessageSquare size={16} color="#059669" />;
    return <Sparkles size={16} color="#0ea5e9" />;
  };

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button className="btn btn-outline btn-icon" onClick={toggleOpen} aria-label="Notifications">
        <Bell size={19} />
        {unread > 0 && (
          <span
            style={{
              position: 'absolute',
              top: -4,
              right: -4,
              background: '#ef4444',
              color: 'white',
              fontSize: '0.68rem',
              fontWeight: 700,
              minWidth: 18,
              height: 18,
              borderRadius: 999,
              display: 'grid',
              placeItems: 'center',
              padding: '0 4px',
            }}
          >
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="notif-dropdown">
          <div
            className="flex items-center justify-between"
            style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', background: '#f8fafc' }}
          >
            <span className="font-bold text-sm">Notifications ({unread} unread)</span>
            {unread > 0 && (
              <button className="btn btn-ghost btn-sm" onClick={handleMarkAll}>
                <CheckCheck size={14} /> Mark all read
              </button>
            )}
          </div>
          <div style={{ maxHeight: 360, overflowY: 'auto' }}>
            {loading ? (
              <div className="empty-state text-sm" style={{ padding: 24 }}>Loading...</div>
            ) : items.length === 0 ? (
              <div className="empty-state text-sm" style={{ padding: 24 }}>No notifications yet.</div>
            ) : (
              items.map((n) => (
                <div
                  key={n.id}
                  onClick={() => handleClick(n)}
                  style={{
                    padding: '12px 16px',
                    borderBottom: '1px solid var(--border)',
                    cursor: 'pointer',
                    background: n.is_read ? '#fff' : '#eff6ff',
                    display: 'flex',
                    gap: 10,
                    alignItems: 'flex-start',
                  }}
                >
                  <div style={{ marginTop: 2 }}>{iconFor(n.notification_type)}</div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="text-sm font-semibold" style={{ color: 'var(--navy)' }}>{n.title}</div>
                    <div className="text-xs text-muted mt-1 truncate-2">{n.message}</div>
                    <div className="text-xs text-muted mt-1">{formatDateTime(n.created_at)}</div>
                  </div>
                </div>
              ))
            )}
          </div>
          <div style={{ padding: '10px 16px', textAlign: 'center', borderTop: '1px solid var(--border)' }}>
            <button
              className="btn btn-ghost btn-sm btn-block"
              onClick={() => {
                setOpen(false);
                navigate(role === 'teacher' ? '/teacher/notifications' : '/student/notifications');
              }}
            >
              View All Notifications
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
