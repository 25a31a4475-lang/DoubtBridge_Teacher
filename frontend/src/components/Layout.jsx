import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  BookOpen,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  GraduationCap,
  HelpCircle,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquarePlus,
  MessagesSquare,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { initials } from '../utils/format.js';
import { NotificationBell } from './NotificationPanel.jsx';

const STUDENT_NAV = [
  { to: '/student/home', label: 'Home', icon: Home },
  { to: '/student/ask', label: 'Ask a Doubt', icon: MessageSquarePlus },
  { to: '/student/subjects', label: 'Explore Subjects', icon: BookOpen },
  { to: '/student/answered', label: 'Answered Doubts', icon: CheckCircle2 },
  { to: '/student/my-doubts', label: 'My Doubts', icon: HelpCircle },
  { to: '/student/sessions', label: 'Doubt Sessions', icon: CalendarDays },
  { to: '/student/notifications', label: 'Notifications', icon: Bell },
  { to: '/student/profile', label: 'Profile', icon: User },
];

const TEACHER_NAV = [
  { to: '/teacher/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/teacher/doubts', label: 'Student Doubts', icon: MessagesSquare },
  { to: '/teacher/analytics', label: 'Doubt Analytics', icon: BarChart3 },
  { to: '/teacher/schedule-session', label: 'Schedule Sessions', icon: CalendarPlus },
  { to: '/teacher/sessions', label: 'Manage Sessions', icon: CalendarDays },
  { to: '/teacher/notifications', label: 'Notifications', icon: Bell },
  { to: '/teacher/profile', label: 'Profile', icon: User },
];

export function Layout({ children, pageTitle }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const navItems = user?.role === 'teacher' ? TEACHER_NAV : STUDENT_NAV;

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <div className="app-shell">
      {sidebarOpen && <div className="sidebar-overlay" onClick={() => setSidebarOpen(false)} />}
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-logo">
            <GraduationCap size={22} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="brand-title">DOUBT BRIDGE</div>
            <div className="brand-sub">
              {user?.role === 'teacher' ? 'Teacher Portal' : 'Student Portal'}
            </div>
          </div>
          <button
            className="mobile-menu-btn"
            style={{ borderColor: 'rgba(255,255,255,0.2)', color: 'white' }}
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                onClick={() => setSidebarOpen(false)}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user">
            <div className="user-avatar">{initials(user?.full_name)}</div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ color: 'white', fontWeight: 600, fontSize: '0.88rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {user?.full_name}
              </div>
              <div style={{ color: '#93c5fd', fontSize: '0.74rem', textTransform: 'capitalize' }}>
                {user?.role}
              </div>
            </div>
          </div>
          <button
            className="btn btn-sm btn-block"
            style={{ background: 'rgba(255,255,255,0.1)', color: 'white', borderColor: 'rgba(255,255,255,0.14)' }}
            onClick={handleLogout}
          >
            <LogOut size={15} /> Sign Out
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="mobile-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={20} />
            </button>
            <div>
              <div style={{ fontWeight: 700, fontSize: '1.05rem', color: 'var(--navy)' }}>
                {pageTitle || (user?.role === 'teacher' ? 'Teacher Dashboard' : 'Student Dashboard')}
              </div>
              <div className="text-xs text-muted">
                No Doubt Is Too Small. No Question Is Too Silly.
              </div>
            </div>
          </div>

          <div className="topbar-right">
            <span className="badge badge-sky" style={{ display: 'inline-flex' }}>IST • Asia/Kolkata</span>
            <NotificationBell role={user?.role} />
            {user?.role === 'student' && (
              <button
                className="btn btn-primary btn-sm"
                onClick={() => navigate('/student/ask')}
              >
                <MessageSquarePlus size={15} /> Ask Doubt
              </button>
            )}
            {user?.role === 'teacher' && (
              <button
                className="btn btn-primary btn-sm"
                onClick={() => navigate('/teacher/schedule-session')}
              >
                <CalendarPlus size={15} /> Schedule Session
              </button>
            )}
          </div>
        </header>

        <main className="page-content fade-in">{children}</main>
      </div>
    </div>
  );
}
