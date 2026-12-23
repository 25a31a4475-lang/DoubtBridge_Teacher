import React from 'react';
import { DOUBT_STATUS_META, SESSION_STATUS_META } from '../utils/format.js';

export function DoubtStatusBadge({ status }) {
  const meta = DOUBT_STATUS_META[status] || { label: status || 'Unknown', cls: 'badge-slate' };
  return <span className={`badge ${meta.cls}`}>{meta.label}</span>;
}

export function SessionStatusBadge({ status }) {
  const meta = SESSION_STATUS_META[status] || { label: status || 'Scheduled', cls: 'badge-slate' };
  return (
    <span className={`badge ${meta.cls}`}>
      {status === 'live' && (
        <span
          style={{
            width: 7,
            height: 7,
            borderRadius: '50%',
            background: '#dc2626',
            display: 'inline-block',
          }}
        />
      )}
      {meta.label}
    </span>
  );
}

export function InputTypeBadge({ type }) {
  const map = {
    text: { label: 'Text', cls: 'badge-slate' },
    image: { label: 'Image / OCR', cls: 'badge-sky' },
    voice: { label: 'Voice', cls: 'badge-purple' },
  };
  const m = map[type] || map.text;
  return <span className={`badge ${m.cls}`}>{m.label}</span>;
}
