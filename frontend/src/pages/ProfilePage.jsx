import React, { useState } from 'react';
import { Loader2, Save, User } from 'lucide-react';
import { apiFetch } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { initials } from '../utils/format.js';

export function ProfilePage() {
  const { user, setUser } = useAuth();
  const { showToast } = useToast();

  const p = user?.profile || {};
  const [form, setForm] = useState({
    full_name: user?.full_name || '',
    phone: user?.phone || '',
    preferred_language: user?.preferred_language || 'en',
    roll_number: p.roll_number || '',
    grade_level: p.grade_level || '',
    institution: p.institution || '',
    stream: p.stream || '',
    employee_id: p.employee_id || '',
    department: p.department || '',
    specialization: p.specialization || '',
    qualification: p.qualification || '',
    years_experience: p.years_experience ?? 0,
    alert_threshold_default: p.alert_threshold_default ?? 10,
    bio: p.bio || '',
  });
  const [saving, setSaving] = useState(false);

  const handleChange = (k, v) => setForm((prev) => ({ ...prev, [k]: v }));

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        full_name: form.full_name,
        phone: form.phone || null,
        preferred_language: form.preferred_language,
        bio: form.bio || null,
      };
      if (user?.role === 'student') {
        Object.assign(payload, {
          roll_number: form.roll_number || null,
          grade_level: form.grade_level || null,
          institution: form.institution || null,
          stream: form.stream || null,
        });
      } else {
        Object.assign(payload, {
          employee_id: form.employee_id || null,
          department: form.department || null,
          specialization: form.specialization || null,
          qualification: form.qualification || null,
          years_experience: Number(form.years_experience) || 0,
          alert_threshold_default: Number(form.alert_threshold_default) || 10,
        });
      }
      const updated = await apiFetch('/api/auth/profile', { method: 'PUT', body: payload });
      setUser(updated);
      showToast('Profile updated successfully!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ maxWidth: 780, margin: '0 auto' }} className="flex-col gap-4">
      <div className="page-header" style={{ marginBottom: 4 }}>
        <div>
          <h1 className="page-title">My Profile</h1>
          <p className="page-subtitle">Manage your academic details and preferences.</p>
        </div>
      </div>

      <div className="card">
        <div className="flex items-center gap-3 mb-4" style={{ borderBottom: '1px solid var(--border)', paddingBottom: 18 }}>
          <div className="user-avatar" style={{ width: 64, height: 64, fontSize: '1.35rem' }}>
            {initials(user?.full_name)}
          </div>
          <div>
            <h2 style={{ fontSize: '1.25rem', color: 'var(--navy)' }}>{user?.full_name}</h2>
            <div className="text-sm text-muted">{user?.email}</div>
            <span className="badge badge-blue mt-1" style={{ textTransform: 'capitalize' }}>
              <User size={12} /> {user?.role}
            </span>
          </div>
        </div>

        <form onSubmit={handleSave}>
          <div className="grid-2" style={{ gap: 14 }}>
            <div className="form-group">
              <label className="form-label">Full Name</label>
              <input className="form-input" required value={form.full_name} onChange={(e) => handleChange('full_name', e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">Phone</label>
              <input className="form-input" value={form.phone} onChange={(e) => handleChange('phone', e.target.value)} />
            </div>
          </div>

          <div className="form-group" style={{ maxWidth: 260 }}>
            <label className="form-label">Preferred Language</label>
            <select className="form-select" value={form.preferred_language} onChange={(e) => handleChange('preferred_language', e.target.value)}>
              <option value="en">English</option>
              <option value="te">Telugu (తెలుగు)</option>
            </select>
          </div>

          {user?.role === 'student' ? (
            <div className="grid-2" style={{ gap: 14 }}>
              <div className="form-group">
                <label className="form-label">Roll Number</label>
                <input className="form-input" value={form.roll_number} onChange={(e) => handleChange('roll_number', e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Grade / Level</label>
                <input className="form-input" value={form.grade_level} onChange={(e) => handleChange('grade_level', e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Institution</label>
                <input className="form-input" value={form.institution} onChange={(e) => handleChange('institution', e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Stream</label>
                <input className="form-input" value={form.stream} onChange={(e) => handleChange('stream', e.target.value)} />
              </div>
            </div>
          ) : (
            <div className="grid-2" style={{ gap: 14 }}>
              <div className="form-group">
                <label className="form-label">Employee ID</label>
                <input className="form-input" value={form.employee_id} onChange={(e) => handleChange('employee_id', e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Department</label>
                <input className="form-input" value={form.department} onChange={(e) => handleChange('department', e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Specialization</label>
                <input className="form-input" value={form.specialization} onChange={(e) => handleChange('specialization', e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Qualification</label>
                <input className="form-input" value={form.qualification} onChange={(e) => handleChange('qualification', e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Years of Experience</label>
                <input type="number" min="0" max="60" className="form-input" value={form.years_experience} onChange={(e) => handleChange('years_experience', e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Default Pending Doubt Threshold</label>
                <input type="number" min="1" max="500" className="form-input" value={form.alert_threshold_default} onChange={(e) => handleChange('alert_threshold_default', e.target.value)} />
              </div>
            </div>
          )}

          <div className="form-group">
            <label className="form-label">Bio</label>
            <textarea className="form-textarea" style={{ minHeight: 85 }} value={form.bio} onChange={(e) => handleChange('bio', e.target.value)} />
          </div>

          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? <Loader2 size={16} className="spin" /> : <Save size={16} />}
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </form>
      </div>
    </div>
  );
}
