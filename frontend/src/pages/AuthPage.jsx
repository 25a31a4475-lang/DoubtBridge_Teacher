import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, GraduationCap, Loader2, Sparkles, UserCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

export function AuthPage() {
  const { role: paramRole } = useParams();
  const role = paramRole === 'teacher' ? 'teacher' : 'student';
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState('en');
  // Student extra
  const [rollNumber, setRollNumber] = useState('');
  const [gradeLevel, setGradeLevel] = useState('Undergraduate');
  const [institution, setInstitution] = useState('');
  // Teacher extra
  const [employeeId, setEmployeeId] = useState('');
  const [department, setDepartment] = useState('Mathematics');
  const [specialization, setSpecialization] = useState('');
  const [qualification, setQualification] = useState('');

  const { login, registerStudent, registerTeacher } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const fillDemo = () => {
    setMode('login');
    setError('');
    if (role === 'student') {
      setEmail('student@doubtbridge.edu');
      setPassword('Student@123');
    } else {
      setEmail('teacher@doubtbridge.edu');
      setPassword('Teacher@123');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      let user;
      if (mode === 'login') {
        user = await login(email, password, role);
        showToast(`Welcome back, ${user.full_name}!`, 'success');
      } else if (role === 'student') {
        user = await registerStudent({
          full_name: fullName,
          email,
          password,
          phone: phone || null,
          preferred_language: preferredLanguage,
          roll_number: rollNumber || null,
          grade_level: gradeLevel,
          institution: institution || null,
        });
        showToast('Student account created successfully!', 'success');
      } else {
        user = await registerTeacher({
          full_name: fullName,
          email,
          password,
          phone: phone || null,
          preferred_language: preferredLanguage,
          employee_id: employeeId || null,
          department,
          specialization: specialization || null,
          qualification: qualification || null,
        });
        showToast('Teacher account created successfully!', 'success');
      }
      navigate(user.role === 'teacher' ? '/teacher/dashboard' : '/student/home');
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-brand-panel">
        <div>
          <Link to="/" className="flex items-center gap-2" style={{ color: '#dbeafe', fontSize: '0.9rem', fontWeight: 600 }}>
            <ArrowLeft size={16} /> Back to Home
          </Link>
          <div className="flex items-center gap-3 mt-4" style={{ marginTop: 48 }}>
            <div className="brand-logo" style={{ width: 52, height: 52 }}>
              <GraduationCap size={28} />
            </div>
            <div>
              <div style={{ fontSize: '1.5rem', fontWeight: 800, color: 'white' }}>DOUBT BRIDGE</div>
              <div style={{ color: '#93c5fd', fontSize: '0.88rem' }}>AI Clarifier & Live Session Platform</div>
            </div>
          </div>
          <h2 style={{ fontSize: '2rem', color: 'white', marginTop: 32, lineHeight: 1.25 }}>
            {role === 'teacher'
              ? 'Guide Students Together When Doubts Peak.'
              : 'Every Question Deserves a Clear, Patient Answer.'}
          </h2>
          <p style={{ color: '#dbeafe', marginTop: 14, lineHeight: 1.6 }}>
            {role === 'teacher'
              ? 'Monitor subject-wise doubt volume, cluster repeated questions, schedule live sessions with instant notifications, track attendance, and publish verified solutions.'
              : 'Submit doubts by typing, uploading handwritten photos, or speaking in English or Telugu. Get step-by-step AI explanations and join live faculty sessions.'}
          </p>
        </div>

        <div
          style={{
            background: 'rgba(255,255,255,0.12)',
            border: '1px solid rgba(255,255,255,0.2)',
            borderRadius: 16,
            padding: 18,
            color: '#e0f2fe',
            fontSize: '0.88rem',
          }}
        >
          <div className="flex items-center gap-2 font-bold mb-1" style={{ color: 'white' }}>
            {role === 'teacher' ? <UserCheck size={16} /> : <Sparkles size={16} />}
            Demo {role === 'teacher' ? 'Teacher' : 'Student'} Account
          </div>
          <div>
            Email: <strong>{role === 'teacher' ? 'teacher@doubtbridge.edu' : 'student@doubtbridge.edu'}</strong>
          </div>
          <div>
            Password: <strong>{role === 'teacher' ? 'Teacher@123' : 'Student@123'}</strong>
          </div>
        </div>
      </div>

      <div className="auth-form-panel">
        <div className="auth-card fade-in">
          {/* Switch role */}
          <div className="tabs mb-3">
            <Link
              to="/auth/student"
              className={`tab-btn ${role === 'student' ? 'active' : ''}`}
              style={{ flex: 1, justifyContent: 'center' }}
              onClick={() => setError('')}
            >
              Student Portal
            </Link>
            <Link
              to="/auth/teacher"
              className={`tab-btn ${role === 'teacher' ? 'active' : ''}`}
              style={{ flex: 1, justifyContent: 'center' }}
              onClick={() => setError('')}
            >
              Teacher Portal
            </Link>
          </div>

          <h2 style={{ fontSize: '1.45rem', color: 'var(--navy)' }}>
            {mode === 'login'
              ? `${role === 'teacher' ? 'Teacher' : 'Student'} Login`
              : `Create ${role === 'teacher' ? 'Teacher' : 'Student'} Account`}
          </h2>
          <p className="text-sm text-muted mt-1 mb-3">
            {mode === 'login'
              ? 'Sign in to access your personalized Doubt Bridge dashboard.'
              : 'Join Doubt Bridge in less than a minute.'}
          </p>

          {error && (
            <div className="alert-banner alert-danger" style={{ padding: '10px 14px', marginBottom: 14 }}>
              <span className="text-sm">{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit}>
            {mode === 'register' && (
              <div className="form-group">
                <label className="form-label">Full Name *</label>
                <input
                  className="form-input"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={role === 'teacher' ? 'Dr. Kavitha Rao' : 'Aarav Sharma'}
                />
              </div>
            )}

            <div className="form-group">
              <label className="form-label">Email Address *</label>
              <input
                type="email"
                className="form-input"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={role === 'teacher' ? 'teacher@doubtbridge.edu' : 'student@doubtbridge.edu'}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Password *</label>
              <input
                type="password"
                className="form-input"
                required
                minLength={mode === 'register' ? 6 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
              />
            </div>

            {mode === 'register' && (
              <>
                <div className="grid-2" style={{ gap: 12 }}>
                  <div className="form-group">
                    <label className="form-label">Phone</label>
                    <input className="form-input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Optional" />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Preferred Language</label>
                    <select className="form-select" value={preferredLanguage} onChange={(e) => setPreferredLanguage(e.target.value)}>
                      <option value="en">English</option>
                      <option value="te">Telugu (తెలుగు)</option>
                    </select>
                  </div>
                </div>

                {role === 'student' ? (
                  <>
                    <div className="grid-2" style={{ gap: 12 }}>
                      <div className="form-group">
                        <label className="form-label">Roll Number</label>
                        <input className="form-input" value={rollNumber} onChange={(e) => setRollNumber(e.target.value)} placeholder="e.g., CS2026-14" />
                      </div>
                      <div className="form-group">
                        <label className="form-label">Grade / Level</label>
                        <input className="form-input" value={gradeLevel} onChange={(e) => setGradeLevel(e.target.value)} placeholder="Class 12 / B.Tech" />
                      </div>
                    </div>
                    <div className="form-group">
                      <label className="form-label">School / College</label>
                      <input className="form-input" value={institution} onChange={(e) => setInstitution(e.target.value)} placeholder="Your institution name" />
                    </div>
                  </>
                ) : (
                  <>
                    <div className="grid-2" style={{ gap: 12 }}>
                      <div className="form-group">
                        <label className="form-label">Employee ID</label>
                        <input className="form-input" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} placeholder="FAC-201" />
                      </div>
                      <div className="form-group">
                        <label className="form-label">Department</label>
                        <select className="form-select" value={department} onChange={(e) => setDepartment(e.target.value)}>
                          <option value="Mathematics">Mathematics</option>
                          <option value="Physics">Physics</option>
                          <option value="Chemistry">Chemistry</option>
                          <option value="Biology">Biology</option>
                        </select>
                      </div>
                    </div>
                    <div className="grid-2" style={{ gap: 12 }}>
                      <div className="form-group">
                        <label className="form-label">Specialization</label>
                        <input className="form-input" value={specialization} onChange={(e) => setSpecialization(e.target.value)} placeholder="e.g., Calculus" />
                      </div>
                      <div className="form-group">
                        <label className="form-label">Qualification</label>
                        <input className="form-input" value={qualification} onChange={(e) => setQualification(e.target.value)} placeholder="M.Sc. / Ph.D." />
                      </div>
                    </div>
                  </>
                )}
              </>
            )}

            <button type="submit" className="btn btn-primary btn-block btn-lg mt-2" disabled={busy}>
              {busy ? <Loader2 size={18} className="spin" /> : null}
              {mode === 'login' ? 'Sign In' : 'Create Account'}
            </button>
          </form>

          {mode === 'login' && (
            <button type="button" className="btn btn-secondary btn-block mt-2" onClick={fillDemo}>
              Fill Demo {role === 'teacher' ? 'Teacher' : 'Student'} Credentials
            </button>
          )}

          <div className="text-sm text-muted mt-3" style={{ textAlign: 'center' }}>
            {mode === 'login' ? (
              <>
                New to Doubt Bridge?{' '}
                <button
                  type="button"
                  onClick={() => { setMode('register'); setError(''); }}
                  style={{ background: 'none', border: 'none', color: 'var(--primary)', fontWeight: 600, cursor: 'pointer', padding: 0 }}
                >
                  Create an account
                </button>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => { setMode('login'); setError(''); }}
                  style={{ background: 'none', border: 'none', color: 'var(--primary)', fontWeight: 600, cursor: 'pointer', padding: 0 }}
                >
                  Sign in here
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
