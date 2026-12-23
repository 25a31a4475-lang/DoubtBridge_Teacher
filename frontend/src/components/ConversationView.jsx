import React, { useState } from 'react';
import {
  Bookmark,
  BookOpen,
  Lightbulb,
  ListChecks,
  ListOrdered,
  Loader2,
  Languages,
  RefreshCw,
  Send,
  Sparkles,
  Star,
  UserCheck,
  UserPlus,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { MathContent, stripMarkdownForSpeech } from '../utils/math.jsx';
import { formatDateTime } from '../utils/format.js';

export function ConversationView({
  doubt,
  role = 'student',
  onAction,
  onFollowUp,
  onEscalate,
  onFeedback,
  onToggleBookmark,
  busyAction = null,
}) {
  const [followText, setFollowText] = useState('');
  const [speakingId, setSpeakingId] = useState(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [showEscalateBox, setShowEscalateBox] = useState(false);
  const [escReason, setEscReason] = useState('');

  const speakText = (id, text, lang = 'en') => {
    if (!('speechSynthesis' in window)) return;
    if (speakingId === id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(stripMarkdownForSpeech(text));
    utter.lang = lang === 'te' ? 'te-IN' : 'en-IN';
    utter.rate = 0.96;
    utter.onend = () => setSpeakingId(null);
    utter.onerror = () => setSpeakingId(null);
    setSpeakingId(id);
    window.speechSynthesis.speak(utter);
  };

  const handleFollowSubmit = async (e) => {
    e.preventDefault();
    if (!followText.trim()) return;
    const msg = followText.trim();
    setFollowText('');
    await onFollowUp?.(msg);
  };

  const handleEscalateSubmit = async (e) => {
    e.preventDefault();
    await onEscalate?.(escReason.trim() || 'I would like a teacher to explain this concept.');
    setShowEscalateBox(false);
    setEscReason('');
  };

  const actions = [
    { id: 'explain_again', label: 'Explain Again', icon: RefreshCw },
    { id: 'explain_telugu', label: 'Explain in Telugu', icon: Languages },
    { id: 'give_example', label: 'Give an Example', icon: Lightbulb },
    { id: 'step_by_step', label: 'Show Step-by-Step Solution', icon: ListOrdered },
    { id: 'practice_questions', label: 'Generate Practice Questions', icon: ListChecks },
  ];

  const canFollowUp = role === 'teacher' || role === 'student';

  return (
    <div className="flex-col gap-3">
      {/* Conversation Thread */}
      <div className="conv-list">
        {(doubt.messages || []).length === 0 ? (
          <div className="empty-state card">
            <BookOpen size={30} color="#94a3b8" />
            <p className="text-sm mt-2">No messages yet.</p>
          </div>
        ) : (
          doubt.messages.map((m) => {
            const cls =
              m.sender_role === 'student'
                ? 'msg-student'
                : m.sender_role === 'teacher'
                ? 'msg-teacher'
                : m.sender_role === 'system'
                ? 'msg-system'
                : 'msg-ai';

            return (
              <div key={m.id} className={`msg-bubble ${cls}`}>
                <div className="msg-meta">
                  <div className="flex items-center gap-2">
                    {m.sender_role === 'ai' && <Sparkles size={15} color="#2563eb" />}
                    {m.sender_role === 'teacher' && <UserCheck size={15} color="#059669" />}
                    <span>
                      {m.sender_role === 'ai'
                        ? 'Doubt Bridge AI'
                        : m.sender_role === 'teacher'
                        ? `${m.sender_name || 'Teacher'} (Verified Faculty)`
                        : m.sender_role === 'system'
                        ? 'System Notice'
                        : m.sender_name || 'Student'}
                    </span>
                    {m.language === 'te' && <span className="badge badge-sky">తెలుగు</span>}
                  </div>
                  <div className="flex items-center gap-2">
                    {m.sender_role !== 'system' && 'speechSynthesis' in window && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ padding: '4px 8px' }}
                        onClick={() => speakText(m.id, m.content, m.language)}
                        title={speakingId === m.id ? 'Stop reading' : 'Read aloud'}
                      >
                        {speakingId === m.id ? <VolumeX size={14} /> : <Volume2 size={14} />}
                        <span className="text-xs">{speakingId === m.id ? 'Stop' : 'Listen'}</span>
                      </button>
                    )}
                    <span className="text-xs">{formatDateTime(m.created_at)}</span>
                  </div>
                </div>
                <MathContent content={m.content} />
              </div>
            );
          })
        )}
      </div>

      {/* Action Buttons for Students */}
      {role === 'student' && (
        <div className="card card-compact" style={{ background: '#f8fbff', borderColor: 'var(--border-blue)' }}>
          <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
            <span className="text-sm font-bold" style={{ color: 'var(--navy)' }}>
              Smart AI Study Actions
            </span>
            <button
              type="button"
              className={`btn btn-sm ${doubt.is_saved ? 'btn-primary' : 'btn-outline'}`}
              onClick={onToggleBookmark}
            >
              <Bookmark size={14} fill={doubt.is_saved ? 'currentColor' : 'none'} />
              {doubt.is_saved ? 'Saved' : 'Save Answer'}
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {actions.map((act) => {
              const Icon = act.icon;
              const isBusy = busyAction === act.id;
              return (
                <button
                  key={act.id}
                  type="button"
                  disabled={Boolean(busyAction)}
                  className="btn btn-secondary btn-sm"
                  onClick={() => onAction?.(act.id)}
                >
                  {isBusy ? <Loader2 size={14} className="spin" /> : <Icon size={14} />}
                  {act.label}
                </button>
              );
            })}
            <button
              type="button"
              className="btn btn-outline btn-sm"
              style={{ borderColor: '#f59e0b', color: '#b45309' }}
              onClick={() => setShowEscalateBox((v) => !v)}
            >
              <UserPlus size={14} /> Ask Teacher
            </button>
          </div>

          {showEscalateBox && (
            <form onSubmit={handleEscalateSubmit} className="mt-3" style={{ borderTop: '1px solid var(--border-blue)', paddingTop: 12 }}>
              <label className="form-label">Tell the teacher what you need help with:</label>
              <div className="flex gap-2 mt-1 flex-wrap">
                <input
                  className="form-input"
                  style={{ flex: 1, minWidth: 220 }}
                  placeholder="e.g., Need a clearer proof of step 2..."
                  value={escReason}
                  onChange={(e) => setEscReason(e.target.value)}
                />
                <button type="submit" className="btn btn-primary btn-sm" disabled={busyAction === 'escalate'}>
                  {busyAction === 'escalate' ? 'Sending...' : 'Request Teacher Help'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Follow-up Input */}
      {canFollowUp && (
        <form onSubmit={handleFollowSubmit} className="card card-compact">
          <label className="form-label">
            {role === 'teacher' ? 'Send a Follow-up Reply to Student' : 'Ask a Follow-up Question (Context Preserved)'}
          </label>
          <div className="flex gap-2 mt-1 flex-wrap">
            <input
              className="form-input"
              style={{ flex: 1, minWidth: 240 }}
              placeholder={
                role === 'teacher'
                  ? 'Add a quick clarification or tip...'
                  : 'Ask anything about the steps above (e.g., "Why did the sign change in step 3?")...'
              }
              value={followText}
              onChange={(e) => setFollowText(e.target.value)}
              disabled={busyAction === 'followup'}
            />
            <button
              type="submit"
              className="btn btn-primary"
              disabled={busyAction === 'followup' || !followText.trim()}
            >
              {busyAction === 'followup' ? <Loader2 size={16} className="spin" /> : <Send size={16} />}
              Send
            </button>
          </div>
        </form>
      )}

      {/* Student Feedback Box */}
      {role === 'student' && (doubt.answers?.length > 0) && (
        <div className="card card-compact">
          <div className="text-sm font-bold mb-2" style={{ color: 'var(--navy)' }}>
            Rate This Solution
          </div>
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => setRating(star)}
                style={{
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  padding: 2,
                  color: star <= rating ? '#f59e0b' : '#cbd5e1',
                }}
                aria-label={`Rate ${star} stars`}
              >
                <Star size={22} fill={star <= rating ? '#f59e0b' : 'none'} />
              </button>
            ))}
            <span className="text-xs text-muted">{rating} / 5 stars</span>
          </div>
          <div className="flex gap-2 flex-wrap">
            <input
              className="form-input"
              style={{ flex: 1, minWidth: 200 }}
              placeholder="Optional feedback comment..."
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                onFeedback?.({
                  rating,
                  is_helpful: rating >= 3,
                  comment: comment.trim() || null,
                  answer_id: doubt.answers[0]?.id || null,
                });
                setComment('');
              }}
            >
              Submit Rating
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
