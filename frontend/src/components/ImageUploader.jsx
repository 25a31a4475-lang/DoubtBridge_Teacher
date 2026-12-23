import React, { useRef, useState } from 'react';
import { ImagePlus, Trash2, AlertCircle } from 'lucide-react';
import { formatFileSize } from '../utils/format.js';

const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const MAX_BYTES = 8 * 1024 * 1024;

export function ImageUploader({ file, previewUrl, onFileSelect, onClear }) {
  const inputRef = useRef(null);
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState('');

  const handleCandidate = (f) => {
    setError('');
    if (!f) return;
    const ext = f.name.split('.').pop()?.toLowerCase();
    if (!ALLOWED_TYPES.includes(f.type) && !['jpg', 'jpeg', 'png', 'webp'].includes(ext)) {
      setError('Unsupported file format. Please upload JPG, JPEG, PNG, or WEBP.');
      return;
    }
    if (f.size > MAX_BYTES) {
      setError('File size exceeds the 8 MB limit.');
      return;
    }
    onFileSelect(f);
  };

  return (
    <div>
      {error && (
        <div className="alert-banner alert-danger" style={{ marginBottom: 12, padding: '10px 14px' }}>
          <div className="flex items-center gap-2 text-sm">
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        </div>
      )}

      {!file ? (
        <div
          className={`dropzone ${dragActive ? 'drag-active' : ''}`}
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            handleCandidate(e.dataTransfer.files?.[0]);
          }}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
            style={{ display: 'none' }}
            onChange={(e) => handleCandidate(e.target.files?.[0])}
          />
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 16,
              background: '#dbeafe',
              color: '#1d4ed8',
              display: 'grid',
              placeItems: 'center',
              margin: '0 auto 12px',
            }}
          >
            <ImagePlus size={28} />
          </div>
          <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--navy)' }}>
            Upload Handwritten Question, Textbook Photo, or Diagram
          </div>
          <div className="text-sm text-muted mt-1">
            Drag & drop or click to browse • JPG, JPEG, PNG, WEBP (max 8 MB)
          </div>
        </div>
      ) : (
        <div className="card card-compact" style={{ background: '#f8fafc' }}>
          <div className="flex items-center justify-between mb-2">
            <div>
              <div className="text-sm font-semibold">{file.name}</div>
              <div className="text-xs text-muted">{formatFileSize(file.size)}</div>
            </div>
            <button type="button" className="btn btn-outline btn-sm" onClick={onClear}>
              <Trash2 size={14} /> Remove
            </button>
          </div>
          {previewUrl && (
            <div
              style={{
                borderRadius: 12,
                overflow: 'hidden',
                border: '1px solid var(--border)',
                background: 'white',
                textAlign: 'center',
                maxHeight: 340,
              }}
            >
              <img
                src={previewUrl}
                alt="Uploaded doubt preview"
                style={{ maxWidth: '100%', maxHeight: 330, objectFit: 'contain' }}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
