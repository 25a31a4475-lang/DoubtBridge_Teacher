import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Atom, BookOpen, Calculator, Dna, FlaskConical, MessageSquarePlus } from 'lucide-react';
import { apiFetch } from '../../api/client.js';
import { useToast } from '../../context/ToastContext.jsx';
import { DoubtCard } from '../../components/DoubtCard.jsx';

const ICON_MAP = { Calculator, Atom, FlaskConical, Dna, BookOpen };

export function ExploreSubjects() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [subjects, setSubjects] = useState([]);
  const [selectedSlug, setSelectedSlug] = useState(searchParams.get('slug') || 'mathematics');
  const [topicFilter, setTopicFilter] = useState('');
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch('/api/subjects')
      .then((res) => {
        setSubjects(res || []);
        if (!searchParams.get('slug') && res?.length) {
          setSelectedSlug(res[0].slug);
        }
      })
      .catch((err) => showToast(err.message, 'error'));
  }, []);

  useEffect(() => {
    if (!selectedSlug) return;
    setLoading(true);
    const qs = topicFilter ? `?topic=${encodeURIComponent(topicFilter)}` : '';
    apiFetch(`/api/subjects/${selectedSlug}${qs}`)
      .then((res) => setDetail(res))
      .catch((err) => showToast(err.message, 'error'))
      .finally(() => setLoading(false));
  }, [selectedSlug, topicFilter]);

  const selectSubject = (slug) => {
    setSelectedSlug(slug);
    setTopicFilter('');
    setSearchParams({ slug });
  };

  return (
    <div className="flex-col gap-4">
      <div className="page-header" style={{ marginBottom: 4 }}>
        <div>
          <h1 className="page-title">Explore Subjects</h1>
          <p className="page-subtitle">Browse topics, FAQs, and previously answered doubts across core subjects.</p>
        </div>
        <button
          className="btn btn-primary"
          onClick={() => navigate(detail?.subject ? `/student/ask?subject=${detail.subject.id}` : '/student/ask')}
        >
          <MessageSquarePlus size={16} /> Ask in {detail?.subject?.name || 'Subject'}
        </button>
      </div>

      {/* Subject Cards */}
      <div className="grid-4">
        {subjects.map((subj) => {
          const Icon = ICON_MAP[subj.icon_name] || BookOpen;
          const active = subj.slug === selectedSlug;
          return (
            <div
              key={subj.id}
              className="subject-card"
              style={{
                '--card-accent': subj.color_hex,
                borderColor: active ? subj.color_hex : undefined,
                background: active ? `${subj.color_hex}0a` : undefined,
              }}
              onClick={() => selectSubject(subj.slug)}
            >
              <div className="flex items-center justify-between">
                <div className="subject-icon-box"><Icon size={24} /></div>
                <span className="badge badge-slate">{subj.answered_doubts} answered</span>
              </div>
              <div>
                <h3 style={{ fontSize: '1.1rem' }}>{subj.name}</h3>
                <p className="text-xs text-muted mt-1 truncate-2" style={{ marginBottom: 0 }}>
                  {subj.description}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Topics + Doubts */}
      {detail && (
        <div className="grid-main-aside">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 style={{ fontSize: '1.2rem', color: 'var(--navy)' }}>
                {detail.subject.name} Doubts {topicFilter ? `• ${topicFilter}` : ''}
              </h2>
              {topicFilter && (
                <button className="btn btn-ghost btn-sm" onClick={() => setTopicFilter('')}>
                  Clear topic filter
                </button>
              )}
            </div>
            {loading ? (
              <div className="card empty-state">Loading doubts...</div>
            ) : detail.doubts.length === 0 ? (
              <div className="card empty-state">No doubts found for this topic yet.</div>
            ) : (
              <div className="flex-col gap-3">
                {detail.doubts.map((d) => <DoubtCard key={d.id} doubt={d} />)}
              </div>
            )}
          </div>

          <div className="card">
            <h3 style={{ fontSize: '1.05rem', color: 'var(--navy)', marginBottom: 12 }}>
              Topics in {detail.subject.name}
            </h3>
            <div className="flex-col gap-2">
              <button
                className={`btn btn-sm ${topicFilter === '' ? 'btn-primary' : 'btn-outline'}`}
                style={{ justifyContent: 'space-between' }}
                onClick={() => setTopicFilter('')}
              >
                <span>All Topics</span>
                <span>{detail.subject.total_doubts}</span>
              </button>
              {detail.topics.map((t) => (
                <button
                  key={t.name}
                  className={`btn btn-sm ${topicFilter === t.name ? 'btn-primary' : 'btn-outline'}`}
                  style={{ justifyContent: 'space-between' }}
                  onClick={() => setTopicFilter(t.name)}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.name}</span>
                  <span>{t.count}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
