import './Badge.css';

export function Badge({ tone = 'neutral', children, className = '' }) {
  const toneClass = tone !== 'neutral' ? `sp-badge--${tone}` : '';
  return <span className={`sp-badge ${toneClass} ${className}`}>{children}</span>;
}
