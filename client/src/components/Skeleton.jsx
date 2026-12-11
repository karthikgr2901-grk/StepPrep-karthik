import './Skeleton.css';

export function Skeleton({ width = '100%', height = '16px', className = '' }) {
  return (
    <span
      className={`sp-skeleton ${className}`}
      style={{ width, height }}
      aria-hidden="true"
    />
  );
}

export function SkeletonLines({ count = 4 }) {
  return (
    <div className="sp-skeleton-stack" aria-busy="true" aria-label="Loading content">
      {Array.from({ length: count }).map((_, idx) => (
        <Skeleton
          key={idx}
          height="16px"
          width={idx === count - 1 ? '65%' : '100%'}
        />
      ))}
    </div>
  );
}

export function SkeletonCard({ lines = 3 }) {
  return (
    <div className="surface-panel surface-panel--dense stack-3" aria-busy="true" aria-label="Loading widget">
      <Skeleton width="42%" height="20px" />
      <SkeletonLines count={lines} />
    </div>
  );
}
