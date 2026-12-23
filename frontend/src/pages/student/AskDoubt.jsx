import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, Camera, Loader2, Mic, Send, Sparkles, Type } from 'lucide-react';
import { apiFetch } from '../../api/client.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { ImageUploader } from '../../components/ImageUploader.jsx';
import { VoiceInput } from '../../components/VoiceInput.jsx';

export function AskDoubt() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [mode, setMode] = useState('text'); // 'text' | 'image' | 'voice'
  const [subjects, setSubjects] = useState([]);
  const [aiStatus, setAiStatus] = useState({ configured: true, model: 'gemini-2.5-flash' });

  const [subjectId, setSubjectId] = useState(searchParams.get('subject') || '');
  const [topic, setTopic] = useState('');
  const [questionText, setQuestionText] = useState('');
  const [voiceLang, setVoiceLang] = useState(user?.preferred_language || 'en');
  const [imageFile, setImageFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    Promise.all([
      apiFetch('/api/subjects').catch(() => []),
      apiFetch('/api/doubts/ai-status').catch(() => ({ configured: false })),
    ]).then(([sList, status]) => {
      setSubjects(sList || []);
      setAiStatus(status);
    });
  }, []);

  const selectedSubject = subjects.find((s) => String(s.id) === String(subjectId));
  const topicSuggestions = selectedSubject?.topics || [];

  const handleImageSelect = (file) => {
    setImageFile(file);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const clearImage = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setImageFile(null);
    setPreviewUrl('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (mode === 'image' && !imageFile) {
      showToast('Please upload an image (JPG, JPEG, PNG, or WEBP) before submitting.', 'warning');
      return;
    }
    if (mode !== 'image' && questionText.trim().length < 5) {
      showToast('Please enter at least 5 characters describing your doubt.', 'warning');
      return;
    }

    setSubmitting(true);
    try {
      let result;
      if (mode === 'image') {
        const fd = new FormData();
        fd.append('image', imageFile);
        fd.append('question_text', questionText.trim());
        if (subjectId) fd.append('subject_id', String(subjectId));
        if (topic.trim()) fd.append('topic', topic.trim());
        fd.append('preferred_language', voiceLang);
        result = await apiFetch('/api/doubts/image', { method: 'POST', body: fd });
      } else {
        result = await apiFetch('/api/doubts', {
          method: 'POST',
          body: {
            subject_id: subjectId ? Number(subjectId) : null,
            topic: topic.trim() || null,
            question_text: questionText.trim(),
            input_type: mode,
            voice_language: mode === 'voice' ? voiceLang : null,
            request_ai: true,
          },
        });
      }

      if (result.ai_status === 'unavailable') {
        showToast(
          'Doubt saved as pending for teachers. Live AI is unavailable right now — check the notice inside.',
          'warning',
          6000
        );
      } else if (result.recommend_teacher) {
        showToast('AI answered and recommended teacher review for extra certainty.', 'info', 5000);
      } else {
        showToast('AI answered your doubt successfully!', 'success');
      }
      navigate(`/student/doubts/${result.id}`);
    } catch (err) {
      showToast(err.message || 'Could not submit your doubt.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ maxWidth: 920, margin: '0 auto' }}>
      <div className="page-header">
        <div>
          <h1 className="page-title">Ask a Doubt</h1>
          <p className="page-subtitle">
            Choose text, image/handwritten photo, or voice (English & Telugu). AI will classify and explain step-by-step.
          </p>
        </div>
        <span className={`badge ${aiStatus.configured ? 'badge-green' : 'badge-amber'}`}>
          <Sparkles size={13} />
          {aiStatus.configured ? `AI Ready (${aiStatus.model})` : 'AI Key Not Configured'}
        </span>
      </div>

      {!aiStatus.configured && (
        <div className="alert-banner alert-warning">
          <div className="flex items-start gap-2 text-sm">
            <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>Live AI is not configured yet.</strong> Set <code>GEMINI_API_KEY</code> in <code>backend/.env</code> to enable real-time Gemini answers and image OCR.
              Any doubt you submit right now will still be saved honestly as <strong>Pending</strong> and sent to teachers without fake AI answers.
            </div>
          </div>
        </div>
      )}

      <div className="card">
        {/* Input mode tabs */}
        <div className="tabs mb-4">
          <button
            type="button"
            className={`tab-btn ${mode === 'text' ? 'active' : ''}`}
            style={{ flex: 1, justifyContent: 'center' }}
            onClick={() => setMode('text')}
          >
            <Type size={16} /> Text Input
          </button>
          <button
            type="button"
            className={`tab-btn ${mode === 'image' ? 'active' : ''}`}
            style={{ flex: 1, justifyContent: 'center' }}
            onClick={() => setMode('image')}
          >
            <Camera size={16} /> Image / OCR Input
          </button>
          <button
            type="button"
            className={`tab-btn ${mode === 'voice' ? 'active' : ''}`}
            style={{ flex: 1, justifyContent: 'center' }}
            onClick={() => setMode('voice')}
          >
            <Mic size={16} /> Voice Input (EN / తెలుగు)
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          {/* Subject & Topic */}
          <div className="grid-2" style={{ gap: 16 }}>
            <div className="form-group">
              <label className="form-label">Subject (or let AI auto-detect)</label>
              <select
                className="form-select"
                value={subjectId}
                onChange={(e) => { setSubjectId(e.target.value); setTopic(''); }}
              >
                <option value="">Auto-detect Subject with AI</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Topic (Optional)</label>
              <input
                className="form-input"
                list="topic-suggestions"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g., Integration, Electrostatics..."
              />
              <datalist id="topic-suggestions">
                {topicSuggestions.map((t) => <option key={t} value={t} />)}
              </datalist>
            </div>
          </div>

          {mode === 'text' && (
            <>
              <div className="form-group">
                <label className="form-label">Your Academic Question *</label>
                <textarea
                  className="form-textarea"
                  style={{ minHeight: 170 }}
                  value={questionText}
                  onChange={(e) => setQuestionText(e.target.value)}
                  placeholder="Type your full question here — long academic problems, proofs, equations, or coding doubts are welcome..."
                />
              </div>
              <div className="form-group">
                <label className="form-label">Explanation Language</label>
                <select className="form-select" style={{ maxWidth: 260 }} value={voiceLang} onChange={(e) => setVoiceLang(e.target.value)}>
                  <option value="en">Simple English</option>
                  <option value="te">English + Telugu (తెలుగు)</option>
                </select>
              </div>
            </>
          )}

          {mode === 'image' && (
            <div className="flex-col gap-3">
              <ImageUploader
                file={imageFile}
                previewUrl={previewUrl}
                onFileSelect={handleImageSelect}
                onClear={clearImage}
              />
              <div className="form-group mt-2">
                <label className="form-label">Optional Context or Specific Question About the Image</label>
                <textarea
                  className="form-textarea"
                  style={{ minHeight: 95 }}
                  value={questionText}
                  onChange={(e) => setQuestionText(e.target.value)}
                  placeholder="e.g., Please explain step 2 of this handwritten derivation, or solve question (b) in the textbook photo..."
                />
              </div>
            </div>
          )}

          {mode === 'voice' && (
            <VoiceInput
              value={questionText}
              onChange={setQuestionText}
              language={voiceLang}
              onLanguageChange={setVoiceLang}
            />
          )}

          <div className="flex items-center justify-between flex-wrap gap-3 mt-4" style={{ borderTop: '1px solid var(--border)', paddingTop: 16 }}>
            <span className="text-xs text-muted">
              Every doubt is automatically tracked for similar questions and teacher live sessions.
            </span>
            <button type="submit" className="btn btn-primary btn-lg" disabled={submitting}>
              {submitting ? <Loader2 size={18} className="spin" /> : <Send size={18} />}
              {submitting ? 'Analyzing Doubt...' : 'Submit Doubt'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
