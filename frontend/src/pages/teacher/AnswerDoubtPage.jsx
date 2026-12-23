import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Paperclip,
  Send,
  Star,
} from 'lucide-react';
import { apiFetch } from '../../api/client.js';
import { useToast } from '../../context/ToastContext.jsx';
import { formatDateTime } from '../../utils/format.js';
import { MathContent } from '../../utils/math.jsx';
import { ConversationView } from '../../components/ConversationView.jsx';
import { DoubtStatusBadge, InputTypeBadge } from '../../components/StatusBadge.jsx';

export function AnswerDoubtPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [doubt, setDoubt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [content, setContent] = useState('');
  const [stepByStep, setStepByStep] = useState('');
  const [exampleText, setExampleText] = useState('');
  const [teluguText, setTeluguText] = useState('');
  const [markResolved, setMarkResolved] = useState(false);
  const [files, setFiles] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const loadDoubt = async () => {
    setLoading(true);
    try {
      const res = await apiFetch(`/api/doubts/${id}`);
      setDoubt(res);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDoubt();
  }, [id]);

  const handleSubmitAnswer = async (e) => {
    e.preventDefault();
    if (!content.trim()) {
      showToast('Please enter your answer before submitting.', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('content', content.trim());
      fd.append('step_by_step', stepByStep.trim());
      fd.append('example_text', exampleText.trim());
      fd.append('telugu_explanation', teluguText.trim());
      fd.append('mark_resolved', markResolved ? 'true' : 'false');
      for (const f of files) fd.append('attachments', f);

      const updated = await apiFetch(`/api/teacher/doubts/${id}/answer`, { method: 'POST', body: fd });
      setDoubt(updated);
      setContent('');
      setStepByStep('');
      setExampleText('');
      setTeluguText('');
      setFiles([]);
      showToast('Verified teacher answer published and student notified!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (newStatus) => {
    try {
      await apiFetch(`/api/teacher/doubts/${id}/status`, {
        method: 'PATCH',
        body: { status: newStatus },
      });
      setDoubt((prev) => ({ ...prev, status: newStatus }));
      showToast(`Status updated to ${newStatus.replace(/_/g, ' ')}.`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleToggleFaq = async () => {
    try {
      const res = await apiFetch(`/api/teacher/doubts/${id}/faq`, { method: 'PATCH' });
      setDoubt((prev) => ({ ...prev, is_faq: res.is_faq }));
      showToast(res.is_faq ? 'Added to Frequently Asked Questions.' : 'Removed from FAQs.', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleFollowUp = async (message) => {
    try {
      const res = await apiFetch(`/api/doubts/${id}/followup`, {
        method: 'POST',
        body: { message, language: 'en' },
      });
      setDoubt(res.doubt);
      showToast('Follow-up sent to student.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  if (loading) return <div className="card empty-state">Loading doubt...</div>;
  if (!doubt) return <div className="card empty-state">Doubt not found.</div>;

  const imageFile = doubt.files?.find((f) => f.purpose === 'doubt_image');

  return (
    <div className="flex-col gap-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <button className="btn btn-ghost btn-sm" onClick={() => navigate('/teacher/doubts')}>
          <ArrowLeft size={16} /> Back to Student Doubts
        </button>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            className={`btn btn-sm ${doubt.is_faq ? 'btn-primary' : 'btn-outline'}`}
            onClick={handleToggleFaq}
          >
            <Star size={14} fill={doubt.is_faq ? 'currentColor' : 'none'} />
            {doubt.is_faq ? 'Featured FAQ' : 'Mark as FAQ'}
          </button>
          <select
            className="form-select"
            style={{ width: 'auto', padding: '7px 12px', fontSize: '0.84rem' }}
            value={doubt.status}
            onChange={(e) => handleStatusChange(e.target.value)}
          >
            <option value="pending">Pending</option>
            <option value="waiting_for_teacher">Waiting for Teacher</option>
            <option value="waiting_for_session">Waiting for Session</option>
            <option value="teacher_answered">Teacher Answered</option>
            <option value="resolved">Resolved</option>
          </select>
        </div>
      </div>

      <div className="grid-main-aside">
        <div className="flex-col gap-4">
          {/* Student Question */}
          <div className="card">
            <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="badge badge-blue">{doubt.subject_name}</span>
                {doubt.topic && <span className="badge badge-slate">{doubt.topic}</span>}
                <InputTypeBadge type={doubt.input_type} />
                {doubt.escalated_to_teacher && <span className="badge badge-amber">Escalated</span>}
              </div>
              <DoubtStatusBadge status={doubt.status} />
            </div>

            <h1 style={{ fontSize: '1.4rem', color: 'var(--navy)' }}>{doubt.title}</h1>
            <div className="text-xs text-muted mt-1 mb-3">
              Asked by <strong>{doubt.student_name}</strong> on {formatDateTime(doubt.created_at)}
              {doubt.escalation_reason && (
                <div className="mt-1" style={{ color: '#b45309' }}>
                  <strong>Escalation Reason:</strong> {doubt.escalation_reason}
                </div>
              )}
            </div>

            <div style={{ background: '#f8fafc', padding: 14, borderRadius: 12, border: '1px solid var(--border)' }}>
              <MathContent content={doubt.question_text} />
            </div>

            {imageFile && (
              <div className="mt-3">
                <div className="text-xs font-bold text-muted mb-1">Student Uploaded Image</div>
                <img
                  src={imageFile.url}
                  alt={imageFile.original_filename}
                  style={{ maxWidth: '100%', maxHeight: 380, borderRadius: 12, border: '1px solid var(--border)' }}
                />
              </div>
            )}

            {doubt.extracted_ocr_text && (
              <div className="mt-3" style={{ background: '#eff6ff', padding: 12, borderRadius: 12, border: '1px solid #bfdbfe' }}>
                <div className="text-xs font-bold mb-1" style={{ color: '#1d4ed8' }}>OCR Extracted Text</div>
                <MathContent content={doubt.extracted_ocr_text} />
              </div>
            )}
          </div>

          {/* Existing Conversation */}
          <ConversationView doubt={doubt} role="teacher" onFollowUp={handleFollowUp} />
        </div>

        {/* Teacher Answer Composer */}
        <div className="card" style={{ position: 'sticky', top: 88 }}>
          <h2 style={{ fontSize: '1.15rem', color: 'var(--navy)', marginBottom: 4 }}>
            Post Verified Teacher Answer
          </h2>
          <p className="text-xs text-muted mb-3">
            Supports Markdown, LaTeX math (<code>$...$</code>), supporting PDFs, and images.
          </p>

          <form onSubmit={handleSubmitAnswer}>
            <div className="form-group">
              <label className="form-label">Main Answer / Explanation *</label>
              <textarea
                className="form-textarea"
                style={{ minHeight: 110 }}
                required
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Write a clear, encouraging answer..."
              />
            </div>

            <div className="form-group">
              <label className="form-label">Step-by-Step Solution (Optional)</label>
              <textarea
                className="form-textarea"
                style={{ minHeight: 90 }}
                value={stepByStep}
                onChange={(e) => setStepByStep(e.target.value)}
                placeholder="1. First step...\n2. Second step..."
              />
            </div>

            <div className="form-group">
              <label className="form-label">Example / Tip (Optional)</label>
              <input
                className="form-input"
                value={exampleText}
                onChange={(e) => setExampleText(e.target.value)}
                placeholder="Add a quick example or exam tip..."
              />
            </div>

            <div className="form-group">
              <label className="form-label">Telugu Explanation (Optional)</label>
              <textarea
                className="form-textarea"
                style={{ minHeight: 70 }}
                value={teluguText}
                onChange={(e) => setTeluguText(e.target.value)}
                placeholder="తెలుగు వివరణ (ఐచ్ఛికం)..."
              />
            </div>

            <div className="form-group">
              <label className="form-label flex items-center gap-1">
                <Paperclip size={14} /> Attach Supporting Images or PDFs
              </label>
              <input
                type="file"
                multiple
                accept=".jpg,.jpeg,.png,.webp,.pdf"
                className="form-input"
                style={{ padding: 8, fontSize: '0.84rem' }}
                onChange={(e) => setFiles(Array.from(e.target.files || []))}
              />
              {files.length > 0 && (
                <span className="form-hint">{files.length} file(s) ready to upload.</span>
              )}
            </div>

            <label className="flex items-center gap-2 mb-3 text-sm font-semibold" style={{ cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={markResolved}
                onChange={(e) => setMarkResolved(e.target.checked)}
              />
              <CheckCircle2 size={15} color="#059669" /> Mark doubt as Resolved
            </label>

            <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
              {submitting ? <Loader2 size={16} className="spin" /> : <Send size={16} />}
              {submitting ? 'Publishing...' : 'Publish Verified Answer'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
