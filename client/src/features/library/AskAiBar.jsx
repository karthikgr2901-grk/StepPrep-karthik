import { forwardRef, useState } from 'react';
import { Sparkle } from '@phosphor-icons/react';
import { Button, GlassSurface, Tooltip, useToast } from '../../components';
import { buildAiUrl, copyText } from './aiApps';
import './library.css';

export const AskAiBar = forwardRef(function AskAiBar({ apps, question, onQuestionChange }, textareaRef) {
  const toast = useToast();
  const [selectedId, setSelectedId] = useState('');
  const selected = apps.find((a) => a.id === selectedId) || null;

  const handleAsk = async () => {
    const text = question.trim();
    if (!selected || !text) return;
    // Open first (inside the click) so pop-up blockers allow it, then copy.
    const url = buildAiUrl(selected, text);
    window.open(url, '_blank', 'noopener,noreferrer');
    const ok = await copyText(text);
    toast.success(
      ok ? `Question copied. Paste it into ${selected.name}.` : `Opened ${selected.name}. Copy your question manually.`
    );
  };

  return (
    <GlassSurface level="base" className="ai-bar p-4 rounded-card" role="group" aria-label="Ask AI">
      <div className="row-between">
        <div className="row">
          <Sparkle size={18} weight="duotone" aria-hidden="true" />
          <strong>Ask AI</strong>
        </div>
        <span className="text-xs text-muted">Files are not shared with AI apps. Attach them manually if needed.</span>
      </div>
      <div className="ai-bar__apps" role="group" aria-label="Choose an AI app">
        {apps.map((app) => (
          <Tooltip key={app.id} content={`Open ${app.name} in a new tab`} side="bottom">
            <button
              type="button"
              aria-pressed={selectedId === app.id}
              className="sp-chip-btn ai-chip"
              onClick={() => setSelectedId(selectedId === app.id ? '' : app.id)}
            >
              <span className="ai-chip__badge" aria-hidden="true">
                {app.name.slice(0, 1).toUpperCase()}
              </span>
              {app.name}
            </button>
          </Tooltip>
        ))}
      </div>
      <div className="row-wrap" style={{ alignItems: 'stretch' }}>
        <textarea
          ref={textareaRef}
          className="sp-textarea"
          style={{ flex: 1, minWidth: '220px', minHeight: '44px', maxHeight: '140px' }}
          rows={2}
          aria-label="Type or paste your question"
          placeholder="Type or paste your question"
          value={question}
          onChange={(e) => onQuestionChange(e.target.value)}
        />
        <Button
          variant="primary"
          onClick={handleAsk}
          disabled={!selected || !question.trim()}
          aria-label={selected ? `Ask ${selected.name}` : 'Ask (choose an AI app first)'}
        >
          {selected ? `Ask ${selected.name}` : 'Ask'}
        </Button>
      </div>
    </GlassSurface>
  );
});
