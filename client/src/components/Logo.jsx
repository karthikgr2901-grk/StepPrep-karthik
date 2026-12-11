import { Link } from 'react-router-dom';

/** StepPrep mark: ascending steps topped with a check. Uses currentColor so it works in light and dark mode. */
export function LogoMark({ size = 28, title = 'StepPrep logo' }) {
  return (
    <svg
      className="sp-logo-mark"
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role="img"
      aria-label={title}
      focusable="false"
    >
      <rect width="64" height="64" rx="14" fill="var(--accent)" />
      <path d="M10 52h11V40h11V28h11V16h11v36z" fill="var(--accent-ink)" opacity="0.96" />
      <path
        d="M30 9l5 5 9-10"
        fill="none"
        stroke="var(--amber)"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Logo({ to = '/', showWordmark = true, size = 28, className = '' }) {
  return (
    <Link to={to} className={`sp-logo ${className}`} aria-label="StepPrep home">
      <LogoMark size={size} />
      {showWordmark && <span className="sp-logo__word">StepPrep</span>}
    </Link>
  );
}
