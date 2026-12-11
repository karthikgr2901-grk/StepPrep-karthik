function renderInline(text) {
  const parts = String(text).split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code key={idx} className="mono" style={{ backgroundColor: 'var(--bg-subtle)', padding: '1px 4px' }}>
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    return part;
  });
}

export function MarkdownPreview({ markdown = '' }) {
  const lines = String(markdown || '').split(/\r?\n/);

  return (
    <div className="stack-2 text-sm">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={idx} style={{ height: '6px' }} />;
        if (trimmed.startsWith('### ')) {
          return <h4 key={idx}>{renderInline(trimmed.slice(4))}</h4>;
        }
        if (trimmed.startsWith('## ')) {
          return <h3 key={idx}>{renderInline(trimmed.slice(3))}</h3>;
        }
        if (trimmed.startsWith('# ')) {
          return <h2 key={idx}>{renderInline(trimmed.slice(2))}</h2>;
        }
        if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          return (
            <div key={idx} style={{ paddingLeft: '16px' }}>
              • {renderInline(trimmed.slice(2))}
            </div>
          );
        }
        return (
          <p key={idx} style={{ marginBottom: 0 }}>
            {renderInline(line)}
          </p>
        );
      })}
    </div>
  );
}
