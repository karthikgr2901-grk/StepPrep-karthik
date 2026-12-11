import { GlassSurface } from './ui/Glass';
import './EmptyState.css';

export function EmptyState({ title, description, action = null }) {
  return (
    <GlassSurface level="base" className="sp-empty">
      <h3 className="sp-empty__title">{title}</h3>
      <p className="sp-empty__desc">{description}</p>
      {action && <div>{action}</div>}
    </GlassSurface>
  );
}
