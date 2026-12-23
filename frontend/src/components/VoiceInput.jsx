import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, AlertCircle } from 'lucide-react';

export function VoiceInput({ value, onChange, language, onLanguageChange }) {
  const [listening, setListening] = useState(false);
  const [supported, setSupported] = useState(true);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState('');
  const recognitionRef = useRef(null);

  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setSupported(false);
      return;
    }
    const rec = new SpeechRecognition();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = language === 'te' ? 'te-IN' : 'en-IN';

    rec.onresult = (event) => {
      let finalChunk = '';
      let interimChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalChunk += transcript + ' ';
        } else {
          interimChunk += transcript;
        }
      }
      if (finalChunk) {
        onChange((prev) => (prev ? prev.trimEnd() + ' ' : '') + finalChunk.trim());
      }
      setInterim(interimChunk);
    };

    rec.onerror = (event) => {
      if (event.error === 'not-allowed') {
        setError('Microphone permission denied. Please allow microphone access in your browser settings.');
      } else if (event.error !== 'no-speech') {
        setError(`Speech recognition error: ${event.error}`);
      }
      setListening(false);
    };

    rec.onend = () => {
      setListening(false);
      setInterim('');
    };

    recognitionRef.current = rec;
    return () => {
      try { rec.stop(); } catch { /* ignore */ }
    };
  }, [language, onChange]);

  const toggleRecording = () => {
    setError('');
    const rec = recognitionRef.current;
    if (!rec) return;
    if (listening) {
      try { rec.stop(); } catch { /* ignore */ }
      setListening(false);
    } else {
      try {
        rec.lang = language === 'te' ? 'te-IN' : 'en-IN';
        rec.start();
        setListening(true);
      } catch (e) {
        setError('Could not start microphone recording. Make sure no other tab is using the mic.');
      }
    }
  };

  return (
    <div className="flex-col gap-3">
      {!supported && (
        <div className="alert-banner alert-warning" style={{ marginBottom: 8 }}>
          <div className="flex items-center gap-2 text-sm">
            <AlertCircle size={18} />
            <span>
              Your browser does not support built-in Web Speech Recognition (try Google Chrome or Microsoft Edge).
              You can still type or paste your question below.
            </span>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold">Voice Language:</span>
          <div className="tabs" style={{ padding: 3 }}>
            <button
              type="button"
              className={`tab-btn ${language === 'en' ? 'active' : ''}`}
              style={{ padding: '6px 12px', fontSize: '0.82rem' }}
              onClick={() => onLanguageChange('en')}
            >
              English (en-IN)
            </button>
            <button
              type="button"
              className={`tab-btn ${language === 'te' ? 'active' : ''}`}
              style={{ padding: '6px 12px', fontSize: '0.82rem' }}
              onClick={() => onLanguageChange('te')}
            >
              తెలుగు (te-IN)
            </button>
          </div>
        </div>

        <button
          type="button"
          disabled={!supported}
          onClick={toggleRecording}
          className={`btn ${listening ? 'mic-btn-recording' : 'btn-primary'}`}
        >
          {listening ? <MicOff size={18} /> : <Mic size={18} />}
          {listening ? 'Stop Recording' : 'Start Voice Input'}
        </button>
      </div>

      {listening && (
        <div className="alert-banner alert-info" style={{ marginBottom: 4, padding: '10px 14px' }}>
          <div className="text-sm">
            <strong>Listening ({language === 'te' ? 'Telugu' : 'English'})...</strong>{' '}
            {interim || 'Speak your academic question clearly.'}
          </div>
        </div>
      )}

      {error && (
        <div className="alert-banner alert-danger" style={{ marginBottom: 4, padding: '10px 14px' }}>
          <span className="text-sm">{error}</span>
        </div>
      )}

      <div className="form-group" style={{ marginBottom: 0 }}>
        <label className="form-label">Recognized Text (Editable before submitting)</label>
        <textarea
          className="form-textarea"
          style={{ minHeight: 135 }}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={
            language === 'te'
              ? 'మైక్రోఫోన్ బటన్ నొక్కి తెలుగులో మీ సందేహాన్ని అడగండి... లేదా ఇక్కడ టైప్ చేయండి.'
              : 'Click "Start Voice Input" and speak your question, or edit the recognized text here...'
          }
        />
        <span className="form-hint">
          Tip: You can edit mathematical terms or fix any word after recording before submitting.
        </span>
      </div>
    </div>
  );
}
