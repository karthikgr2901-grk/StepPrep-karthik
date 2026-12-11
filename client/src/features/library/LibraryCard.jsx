import { memo, useEffect, useRef, useState } from 'react';
import {
  DownloadSimple,
  Eye,
  PencilSimple,
  PushPin,
  PushPinSlash,
  Sparkle,
  Tag,
  Trash,
} from '@phosphor-icons/react';
import { Badge, Button, TiltCard, Tooltip } from '../../components';
import { libraryApi } from '../../api/libraryApi';
import { formatBytes, iconFor } from './libraryUtils.jsx';
import './library.css';

const thumbCache = new Map(); // id -> object URL / data URL

async function makePdfThumb(blob) {
  const pdfjs = await import('pdfjs-dist');
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  const data = await blob.arrayBuffer();
  const pdf = await pdfjs.getDocument({ data }).promise;
  const page = await pdf.getPage(1);
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: 360 / base.width });
  const canvas = document.createElement('canvas');
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
  pdf.destroy();
  return canvas.toDataURL('image/jpeg', 0.7);
}

function useThumbnail(item) {
  const ref = useRef(null);
  const [src, setSrc] = useState(thumbCache.get(item._id) || '');
  useEffect(() => {
    if (src || item.kind !== 'file') return undefined;
    const isImage = item.category === 'image' && item.ext !== '.heic';
    const isPdf = item.ext === '.pdf';
    if (!isImage && !isPdf) return undefined;
    const el = ref.current;
    let cancelled = false;
    const load = async () => {
      try {
        const blob = await libraryApi.fileBlob(item._id);
        const url = isPdf ? await makePdfThumb(blob) : URL.createObjectURL(blob);
        thumbCache.set(item._id, url);
        if (!cancelled) setSrc(url);
      } catch {
        // keep the icon fallback
      }
    };
    if (!el || typeof IntersectionObserver === 'undefined') {
      load();
      return () => {
        cancelled = true;
      };
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          load();
        }
      },
      { rootMargin: '200px' }
    );
    io.observe(el);
    return () => {
      cancelled = true;
      io.disconnect();
    };
  }, [item._id, item.kind, item.category, item.ext, src]);
  return [ref, src];
}

function snippet(markdown) {
  return String(markdown || '')
    .replace(/[#>*`_~\-\[\]()!]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 220);
}

function host(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export const LibraryCard = memo(function LibraryCard({
  item,
  view,
  onOpen,
  onPin,
  onRename,
  onEdit,
  onDownload,
  onDelete,
  onAsk,
}) {
  const [thumbRef, thumb] = useThumbnail(item);
  const isList = view === 'list';
  const stop = (fn) => (e) => {
    e.stopPropagation();
    fn(item);
  };
  const typeLabel = item.kind === 'link' ? 'Link' : item.kind === 'note' ? 'Note' : item.type;
  const added = new Date(item.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

  const btn = (label, icon, handler, variant = 'ghost') => (
    <Tooltip content={label} side="top">
      <Button size="sm" variant={variant} className="lib-icon-btn" aria-label={`${label}: ${item.title}`} onClick={stop(handler)}>
        {icon}
      </Button>
    </Tooltip>
  );

  return (
    <TiltCard
      level="base"
      className={`lib-card ${isList ? 'lib-card--list' : ''}`}
      onClick={() => onOpen(item)}
      aria-label={`Open ${item.title}`}
      data-testid="library-card"
      data-item-id={item._id}
    >
      <div className="lib-card__thumb" ref={thumbRef}>
        {thumb ? <img src={thumb} alt="" loading="lazy" /> : iconFor(item, isList ? 26 : 44)}
        {item.kind === 'note' && !isList && <div className="lib-card__note-snippet">{snippet(item.bodyMarkdown)}</div>}
        {item.pinned && <PushPin className="lib-pin" size={18} weight="fill" aria-label="Pinned" />}
      </div>
      <div className="lib-card__body">
        <div className="lib-card__title">{item.title}</div>
        <div className="lib-card__meta">
          {item.subject?.name && (
            <span className="row" style={{ gap: 6 }}>
              <span className={`sp-color-dot sp-color-dot--${item.subject.colorTag || 'teal'}`} />
              {item.subject.name}
            </span>
          )}
          <Badge tone="accent">{typeLabel}</Badge>
          {item.kind === 'file' && <span>{formatBytes(item.size)}</span>}
          {item.kind === 'link' && <span>{host(item.url)}</span>}
          <span>{added}</span>
        </div>
        {item.tags?.length > 0 && (
          <div className="lib-card__tags" style={{ marginTop: 6 }}>
            {item.tags.slice(0, 4).map((t) => (
              <span key={t} className="lib-tag">
                {t}
              </span>
            ))}
            {item.tags.length > 4 && <span className="lib-tag">+{item.tags.length - 4}</span>}
          </div>
        )}
        <div className="lib-card__actions">
          {btn('Open', <Eye size={16} aria-hidden="true" />, onOpen)}
          {btn(item.pinned ? 'Unpin' : 'Pin', item.pinned ? <PushPinSlash size={16} aria-hidden="true" /> : <PushPin size={16} aria-hidden="true" />, onPin)}
          {btn('Rename', <PencilSimple size={16} aria-hidden="true" />, onRename)}
          {btn('Edit tags or subject', <Tag size={16} aria-hidden="true" />, onEdit)}
          {item.kind !== 'link' && btn('Download', <DownloadSimple size={16} aria-hidden="true" />, onDownload)}
          {btn('Ask AI about this', <Sparkle size={16} aria-hidden="true" />, onAsk)}
          {btn('Delete', <Trash size={16} aria-hidden="true" />, onDelete, 'danger')}
        </div>
      </div>
    </TiltCard>
  );
});
