import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BellRing,
  Brain,
  CalendarClock,
  Camera,
  CheckCircle2,
  GraduationCap,
  Languages,
  Mic,
  ShieldCheck,
  Users,
} from 'lucide-react';

export function LandingPage() {
  const features = [
    {
      icon: Brain,
      title: 'Multimodal AI Tutor',
      desc: 'Ask academic questions with instant step-by-step explanations, LaTeX math formatting, worked examples, and practice questions.',
    },
    {
      icon: Camera,
      title: 'Handwritten OCR & Vision',
      desc: 'Snap or upload JPG, PNG, or WEBP textbook photos, handwritten derivations, and diagrams for AI vision extraction and solving.',
    },
    {
      icon: Mic,
      title: 'English & Telugu Voice',
      desc: 'Speak questions naturally in English or Telugu, edit the transcript, and listen to spoken explanations via Text-to-Speech.',
    },
    {
      icon: CalendarClock,
      title: 'Smart Doubt Session Scheduling',
      desc: 'Automatically detects rising pending doubt volume and alerts faculty so they can approve and publish live group clearing sessions.',
    },
    {
      icon: BellRing,
      title: 'Real-Time IST Reminders',
      desc: 'Students receive in-app notifications on session announcements, reschedules, cancellations, and 24h / 1h / 10m reminders.',
    },
    {
      icon: Languages,
      title: 'Telugu Explanations & Teacher Help',
      desc: 'Switch any solution to simple Telugu or escalate tricky doubts directly to verified teachers with one click.',
    },
  ];

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-page)' }}>
      {/* Navbar */}
      <nav
        style={{
          background: '#0b2545',
          borderBottom: '1px solid rgba(255,255,255,0.08)',
          padding: '14px 28px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div className="flex items-center gap-3">
          <div className="brand-logo"><GraduationCap size={22} /></div>
          <div>
            <div className="brand-title">DOUBT BRIDGE</div>
            <div className="brand-sub">AI + Live Faculty Platform</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/auth/student" className="btn btn-outline btn-sm" style={{ background: 'rgba(255,255,255,0.1)', color: 'white', borderColor: 'rgba(255,255,255,0.22)' }}>
            Student Login
          </Link>
          <Link to="/auth/teacher" className="btn btn-primary btn-sm">
            Teacher Login
          </Link>
        </div>
      </nav>

      {/* Hero */}
      <section className="hero-section">
        <div style={{ maxWidth: 1180, margin: '0 auto', position: 'relative', zIndex: 1 }}>
          <div className="badge" style={{ background: 'rgba(255,255,255,0.15)', color: '#dbeafe', marginBottom: 18 }}>
            AI-Powered Doubt Clarifier + Smart Live Session Scheduling
          </div>
          <h1 style={{ fontSize: 'clamp(2.1rem, 4.5vw, 3.4rem)', fontWeight: 800, color: 'white', lineHeight: 1.12, maxWidth: 820 }}>
            No Doubt Is Too Small.<br />
            <span style={{ color: '#7dd3fc' }}>No Question Is Too Silly.</span>
          </h1>
          <p style={{ color: '#dbeafe', fontSize: '1.12rem', maxWidth: 680, marginTop: 18, lineHeight: 1.6 }}>
            Submit academic doubts via text, handwritten images, or English & Telugu voice.
            Get instant multimodal AI guidance, and join teacher-led live doubt-clearing sessions
            automatically recommended when doubt volume spikes.
          </p>

          <div className="flex flex-wrap gap-3 mt-4">
            <Link to="/auth/student" className="btn btn-lg" style={{ background: 'white', color: '#1d4ed8', boxShadow: '0 8px 24px rgba(0,0,0,0.2)' }}>
              Enter Student Portal <ArrowRight size={18} />
            </Link>
            <Link to="/auth/teacher" className="btn btn-lg" style={{ background: 'rgba(255,255,255,0.14)', color: 'white', borderColor: 'rgba(255,255,255,0.35)' }}>
              Enter Teacher Portal <Users size={18} />
            </Link>
          </div>

          {/* Portal Highlights */}
          <div className="grid-2 mt-4" style={{ marginTop: 42, maxWidth: 860 }}>
            <div style={{ background: 'rgba(255,255,255,0.1)', backdropFilter: 'blur(10px)', border: '1px solid rgba(255,255,255,0.2)', borderRadius: 18, padding: 22 }}>
              <div className="font-bold" style={{ fontSize: '1.08rem', color: 'white' }}>For Students</div>
              <ul style={{ margin: '10px 0 0', paddingLeft: 18, color: '#e0f2fe', fontSize: '0.9rem', lineHeight: 1.7 }}>
                <li>Text, Image/OCR & Voice (EN / తెలుగు) submission</li>
                <li>Step-by-step AI, Telugu explanations & practice questions</li>
                <li>One-click Teacher escalation & live session registration</li>
              </ul>
            </div>
            <div style={{ background: 'rgba(255,255,255,0.1)', backdropFilter: 'blur(10px)', border: '1px solid rgba(255,255,255,0.2)', borderRadius: 18, padding: 22 }}>
              <div className="font-bold" style={{ fontSize: '1.08rem', color: 'white' }}>For Teachers</div>
              <ul style={{ margin: '10px 0 0', paddingLeft: 18, color: '#e0f2fe', fontSize: '0.9rem', lineHeight: 1.7 }}>
                <li>Automatic high doubt-volume alerts & configurable thresholds</li>
                <li>Similar doubt clustering & session-based doubt resolution</li>
                <li>Attendance tracking, materials & verified PDF solutions</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section style={{ maxWidth: 1180, margin: '-32px auto 0', padding: '0 24px 64px', position: 'relative', zIndex: 2 }}>
        <div className="grid-3">
          {features.map((f) => {
            const Icon = f.icon;
            return (
              <div key={f.title} className="card card-hover">
                <div
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 14,
                    background: 'linear-gradient(135deg, #2563eb, #0ea5e9)',
                    color: 'white',
                    display: 'grid',
                    placeItems: 'center',
                    marginBottom: 14,
                  }}
                >
                  <Icon size={24} />
                </div>
                <h3 style={{ fontSize: '1.08rem', fontWeight: 700, color: 'var(--navy)' }}>{f.title}</h3>
                <p className="text-sm text-muted mt-2" style={{ marginBottom: 0 }}>{f.desc}</p>
              </div>
            );
          })}
        </div>

        {/* Workflow Banner */}
        <div className="card mt-4" style={{ background: 'linear-gradient(135deg, #eff6ff 0%, #ffffff 100%)', borderColor: 'var(--border-blue)' }}>
          <div className="grid-2" style={{ alignItems: 'center' }}>
            <div>
              <span className="badge badge-blue mb-2">Role-Based Academic Workflow</span>
              <h2 style={{ fontSize: '1.5rem', color: 'var(--navy)' }}>Built on FastAPI, React, MySQL & Gemini AI</h2>
              <p className="text-sm text-muted mt-2">
                Secure bcrypt authentication, JWT role-based permissions, 18 relational MySQL tables configured to{' '}
                <strong>Asia/Kolkata (IST)</strong> timezone, honest AI confidence checks, and real-time reminder delivery.
              </p>
            </div>
            <div className="flex-col gap-2">
              {[
                '18 Normalized MySQL Tables with Foreign Keys',
                'Configurable High-Volume Alerts (No Auto-Scheduling Without Approval)',
                'Full Session Lifecycle: Registration, Reminders, Attendance & Solutions',
                'Complete Academic Demo Accounts Ready to Try',
              ].map((item) => (
                <div key={item} className="flex items-center gap-2 text-sm font-semibold" style={{ color: 'var(--navy)' }}>
                  <CheckCircle2 size={17} color="#059669" />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <footer className="flex items-center justify-between flex-wrap gap-2 mt-4 text-xs text-muted" style={{ paddingTop: 12 }}>
          <div className="flex items-center gap-2">
            <ShieldCheck size={15} color="#2563eb" />
            <span>DOUBT BRIDGE • Educational Platform • Asia/Kolkata Timezone</span>
          </div>
          <div>"No Doubt Is Too Small. No Question Is Too Silly."</div>
        </footer>
      </section>
    </div>
  );
}
