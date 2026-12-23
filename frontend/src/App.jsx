import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext.jsx';
import { Layout } from './components/Layout.jsx';

import { LandingPage } from './pages/LandingPage.jsx';
import { AuthPage } from './pages/AuthPage.jsx';
import { NotificationsPage } from './pages/NotificationsPage.jsx';
import { ProfilePage } from './pages/ProfilePage.jsx';

import { StudentHome } from './pages/student/StudentHome.jsx';
import { AskDoubt } from './pages/student/AskDoubt.jsx';
import { ExploreSubjects } from './pages/student/ExploreSubjects.jsx';
import { AnsweredDoubts } from './pages/student/AnsweredDoubts.jsx';
import { MyDoubts } from './pages/student/MyDoubts.jsx';
import { DoubtDetail } from './pages/student/DoubtDetail.jsx';
import { DoubtSessions } from './pages/student/DoubtSessions.jsx';

import { TeacherDashboard } from './pages/teacher/TeacherDashboard.jsx';
import { StudentDoubts } from './pages/teacher/StudentDoubts.jsx';
import { AnswerDoubtPage } from './pages/teacher/AnswerDoubtPage.jsx';
import { DoubtAnalytics } from './pages/teacher/DoubtAnalytics.jsx';
import { ScheduleSession } from './pages/teacher/ScheduleSession.jsx';
import { ManageSessions } from './pages/teacher/ManageSessions.jsx';

function ProtectedRoute({ allowedRole, pageTitle, children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: '#2563eb', fontWeight: 700 }}>
        Loading Doubt Bridge...
      </div>
    );
  }
  if (!user) {
    return <Navigate to={allowedRole === 'teacher' ? '/auth/teacher' : '/auth/student'} replace />;
  }
  if (allowedRole && user.role !== allowedRole) {
    return <Navigate to={user.role === 'teacher' ? '/teacher/dashboard' : '/student/home'} replace />;
  }
  return <Layout pageTitle={pageTitle}>{children}</Layout>;
}

export default function App() {
  const { user } = useAuth();

  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route
        path="/auth/:role"
        element={
          user ? (
            <Navigate to={user.role === 'teacher' ? '/teacher/dashboard' : '/student/home'} replace />
          ) : (
            <AuthPage />
          )
        }
      />

      {/* Student Portal */}
      <Route path="/student" element={<Navigate to="/student/home" replace />} />
      <Route path="/student/home" element={<ProtectedRoute allowedRole="student" pageTitle="Student Home"><StudentHome /></ProtectedRoute>} />
      <Route path="/student/ask" element={<ProtectedRoute allowedRole="student" pageTitle="Ask a Doubt"><AskDoubt /></ProtectedRoute>} />
      <Route path="/student/subjects" element={<ProtectedRoute allowedRole="student" pageTitle="Explore Subjects"><ExploreSubjects /></ProtectedRoute>} />
      <Route path="/student/answered" element={<ProtectedRoute allowedRole="student" pageTitle="Answered Doubts"><AnsweredDoubts /></ProtectedRoute>} />
      <Route path="/student/my-doubts" element={<ProtectedRoute allowedRole="student" pageTitle="My Doubts"><MyDoubts /></ProtectedRoute>} />
      <Route path="/student/doubts/:id" element={<ProtectedRoute allowedRole="student" pageTitle="Doubt Solution"><DoubtDetail /></ProtectedRoute>} />
      <Route path="/student/sessions" element={<ProtectedRoute allowedRole="student" pageTitle="Doubt Sessions"><DoubtSessions /></ProtectedRoute>} />
      <Route path="/student/notifications" element={<ProtectedRoute allowedRole="student" pageTitle="Notifications"><NotificationsPage /></ProtectedRoute>} />
      <Route path="/student/profile" element={<ProtectedRoute allowedRole="student" pageTitle="My Profile"><ProfilePage /></ProtectedRoute>} />

      {/* Teacher Portal */}
      <Route path="/teacher" element={<Navigate to="/teacher/dashboard" replace />} />
      <Route path="/teacher/dashboard" element={<ProtectedRoute allowedRole="teacher" pageTitle="Teacher Dashboard"><TeacherDashboard /></ProtectedRoute>} />
      <Route path="/teacher/doubts" element={<ProtectedRoute allowedRole="teacher" pageTitle="Student Doubts"><StudentDoubts /></ProtectedRoute>} />
      <Route path="/teacher/doubts/:id" element={<ProtectedRoute allowedRole="teacher" pageTitle="Answer Question"><AnswerDoubtPage /></ProtectedRoute>} />
      <Route path="/teacher/analytics" element={<ProtectedRoute allowedRole="teacher" pageTitle="Doubt Analytics"><DoubtAnalytics /></ProtectedRoute>} />
      <Route path="/teacher/schedule-session" element={<ProtectedRoute allowedRole="teacher" pageTitle="Schedule Doubt Session"><ScheduleSession /></ProtectedRoute>} />
      <Route path="/teacher/sessions" element={<ProtectedRoute allowedRole="teacher" pageTitle="Manage Sessions"><ManageSessions /></ProtectedRoute>} />
      <Route path="/teacher/notifications" element={<ProtectedRoute allowedRole="teacher" pageTitle="Notifications"><NotificationsPage /></ProtectedRoute>} />
      <Route path="/teacher/profile" element={<ProtectedRoute allowedRole="teacher" pageTitle="Teacher Profile"><ProfilePage /></ProtectedRoute>} />

      {/* Fallback */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
