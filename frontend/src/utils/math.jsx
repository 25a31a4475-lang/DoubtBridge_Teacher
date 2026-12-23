import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';

export function MathContent({ content, className = '' }) {
  if (!content) return null;
  return (
    <div className={`math-content ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[[rehypeKatex, { strict: false, throwOnError: false }]]}
      >
        {String(content)}
      </ReactMarkdown>
    </div>
  );
}

export function stripMarkdownForSpeech(text) {
  if (!text) return '';
  return String(text)
    .replace(/```[\s\S]*?```/g, ' code block omitted ')
    .replace(/\$\$[\s\S]*?\$\$/g, ' equation ')
    .replace(/\$([^$]+)\$/g, '$1')
    .replace(/[#>*_`~]/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}
