import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  ExternalLink,
  FileText,
  Sparkles,
} from 'lucide-react';
import { apiFetch } from '../../api/client.js';
import { useToast } from '../../context/ToastContext.jsx';
import { formatDateTime } from '../../utils/format.js';
import { MathContent } from '../../utils/math.jsx';
import { ConversationView } from '../../components/ConversationView.jsx';
import { DoubtStatusBadge, InputTypeBadge } from '../../components/StatusBadge.jsx';

export function DoubtDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [doubt, setDoubt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState(null);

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

  const handleAction = async (action) => {
    setBusyAction(action);
    try {
      const res = await apiFetch(`/api/doubts/${id}/action`, {
        method: 'POST',
        body: { action },
      });
      setDoubt(res.doubt);
      showToast('AI explanation added to conversation!', 'success');
    } catch (err) {
      showToast(err.message, 'error', 6000);
    } finally {
      setBusyAction(null);
    }
  };

  const handleFollowUp = async (message) => {
    setBusyAction('followup');
    try {
      const res = await apiFetch(`/api/doubts/${id}/followup`, {
        method: 'POST',
        body: { message, language: 'en' },
      });
      setDoubt(res.doubt);
      if (res.ai_status === 'unavailable') {
        showToast(res.ai_error || 'Live AI follow-up is currently unavailable.', 'warning', 6000);
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleEscalate = async (reason) => {
    setBusyAction('escalate');
    try {
      const res = await apiFetch(`/api/doubts/${id}/escalate`, {
        method: 'POST',
        body: { reason },
      });
      setDoubt(res);
      showToast('Your doubt has been escalated to faculty teachers!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleFeedback = async (payload) => {
    try {
      await apiFetch(`/api/doubts/${id}/feedback`, { method: 'POST', body: payload });
      showToast('Thank you for rating this solution!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleToggleBookmark = async () => {
    try {
      if (doubt.is_saved) {
        await apiFetch(`/api/doubts/${id}/bookmark`, { method: 'DELETE' });
        setDoubt((prev) => ({ ...prev, is_saved: false }));
        showToast('Removed from saved answers.', 'info');
      } else {
        await apiFetch(`/api/doubts/${id}/bookmark`, { method: 'POST', body: { answer_id: doubt.answers?.[0]?.id || null } });
        setDoubt((prev) => ({ ...prev, is_saved: true }));
        showToast('Saved to your bookmarks!', 'success');
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  if (loading) return <div className="card empty-state">Loading doubt details...</div>;
  if (!doubt) return <div className="card empty-state">Doubt not found.</div>;

  const imageFile = doubt.files?.find((f) => f.purpose === 'doubt_image');
  const teacherFiles = doubt.files?.filter((f) => f.purpose === 'teacher_attachment') || [];

  return (
    <div className="flex-col gap-4">
      <div>
        <button className="btn btn-ghost btn-sm mb-2" onClick={() => navigate(-1)}>
          <ArrowLeft size={16} /> Back
        </button>
      </div>

      <div className="grid-main-aside">
        <div className="flex-col gap-4">
          {/* Header Card */}
          <div className="card">
            <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className="badge"
                  style={{
                    background: `${doubt.subject_color || '#2563EB'}18`,
                    color: doubt.subject_color || '#2563EB',
                  }}
                >
                  {doubt.subject_name}
                </span>
                {doubt.topic && <span className="badge badge-slate">{doubt.topic}</span>}
                <InputTypeBadge type={doubt.input_type} />
              </div>
              <DoubtStatusBadge status={doubt.status} />
            </div>

            <h1 style={{ fontSize: '1.45rem', color: 'var(--navy)' }}>{doubt.title}</h1>
            <div className="flex items-center gap-3 flex-wrap text-xs text-muted mt-1 mb-3">
              <span className="flex items-center gap-1"><Calendar size={12} /> {formatDateTime(doubt.created_at)}</span>
              {doubt.ai_confidence && (
                <span className="badge badge-sky">
                  <Sparkles size={11} /> AI Confidence: {doubt.ai_confidence}
                </span>
              )}
              {doubt.ai_classified_subject && (
                <span>AI Classified: <strong>{doubt.ai_classified_subject}</strong> / {doubt.ai_classified_topic || 'General'}</span>
              )}
            </div>

            <div style={{ background: '#f8fafc', borderRadius: 12, padding: 14, border: '1px solid var(--border)' }}>
              <MathContent content={doubt.question_text} />
            </div>

            {imageFile && (
              <div className="mt-3">
                <div className="text-xs font-semibold text-muted mb-1">Uploaded Question Image</div>
                <img
                  src={imageFile.url}
                  alt={imageFile.original_filename}
                  style={{ maxWidth: '100%', maxHeight: 380, borderRadius: 12, border: '1px solid var(--border)' }}
                />
              </div>
            )}

            {doubt.extracted_ocr_text && (
              <div className="mt-3" style={{ background: '#eff6ff', borderRadius: 12, padding: 12, border: '1px solid #bfdbfe' }}>
                <div className="text-xs font-bold mb-1" style={{ color: '#1d4ed8' }}>Extracted OCR Text</div>
                <MathContent content={doubt.extracted_ocr_text} />
              </div>
            )}

            {doubt.ai_confidence === 'unavailable' && (
              <div className="alert-banner alert-warning mt-3" style={{ marginBottom: 0 }}>
                <div className="flex items-start gap-2 text-sm">
                  <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                  <span>
                    Live AI could not generate an answer right now (check <code>GEMINI_API_KEY</code> in backend settings).
                    No fake answer was shown. Click <strong>Ask Teacher</strong> below so faculty can prioritize this doubt.
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Conversation & AI Action Buttons */}
          <ConversationView
            doubt={doubt}
            role="student"
            busyAction={busyAction}
            onAction={handleAction}
            onFollowUp={handleFollowUp}
            onEscalate={handleEscalate}
            onFeedback={handleFeedback}
            onToggleBookmark={handleToggleBookmark}
          />
        </div>

        {/* Aside */}
        <div className="flex-col gap-3">
          {teacherFiles.length > 0 && (
            <div className="card card-compact">
              <h3 style={{ fontSize: '1rem', color: 'var(--navy)', marginBottom: 10 }}>Teacher Attachments</h3>
              <div className="flex-col gap-2">
                {teacherFiles.map((f) => (
                  <a
                    key={f.id}
                    href={f.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-outline btn-sm"
                    style={{ justifyContent: 'space-between' }}
                  >
                    <span className="flex items-center gap-2" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      <FileText size={14} /> {f.original_filename}
                    </span>
                    <ExternalLink size={13} />
                  </a>
                ))}
              </div>
            </div>
          )}

          <div className="card card-compact">
            <h3 style={{ fontSize: '1rem', color: 'var(--navy)', marginBottom: 10 }}>Similar Doubts</h3>
            {(doubt.similar_doubts || []).length === 0 ? (
              <div className="text-xs text-muted">No closely matching doubts found yet.</div>
            ) : (
              <div className="flex-col gap-2">
                {doubt.similar_doubts.map((sd) => (
                  <div
                    key={sd.id}
                    style={{
                      padding: 10,
                      borderRadius: 10,
                      border: '1px solid var(--border)',
                      cursor: 'pointer',
                      background: '#f8fafc',
                    }}
                    onClick={() => navigate(`/student/doubts/${sd.id}`)}
                  >
                    <div className="text-sm font-semibold" style={{ color: 'var(--navy)' }}>{sd.title}</div>
                    <div className="flex items-center justify-between text-xs text-muted mt-1">
                      <span>{sd.topic || sd.subject_name}</span>
                      <span>{Math.round(sd.similarity * 100)}% match</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
