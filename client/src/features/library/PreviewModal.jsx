import { useEffect, useState } from 'react';
import { CaretLeft, CaretRight, DownloadSimple, MagnifyingGlassMinus, MagnifyingGlassPlus } from '@phosphor-icons/react';
import { Button, Modal } from '../../components';
import { libraryApi } from '../../api/libraryApi';
import { formatBytes, safeHttpUrl } from './libraryUtils.jsx';
import './library.css';

export function PreviewModal({ items, index, onIndex, onClose, onDownload }) {
  const item = index >= 0 ? items[index] : null;
  const [state, setState] = useState({ status: 'idle' });
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    setZoom(1);
    if (!item) return undefined;
    let revoke = null;
    let cancelled = false;
    setState({ status: 'loading' });
    (async () => {
      try {
        if (item.kind === 'link') {
          setState({ status: 'link' });
          return;
        }
        if (item.ext === '.pdf' || (item.category === 'image' && item.ext !== '.heic')) {
          const blob = await libraryApi.fileBlob(item._id);
          const url = URL.createObjectURL(blob);
          revoke = url;
          if (!cancelled) setState({ status: item.ext === '.pdf' ? 'pdf' : 'image', url });
          return;
        }
        if (['.docx', '.txt', '.md', '.csv'].includes(item.ext)) {
          const res = await libraryApi.preview(item._id);
          if (!cancelled) setState({ status: res.kind === 'html' ? 'html' : res.kind === 'text' ? 'text' : 'fallback', html: res.html, text: res.text });
          return;
        }
        if (!cancelled) setState({ status: 'fallback' });
      } catch (err) {
        if (!cancelled) setState({ status: 'error', message: err.message });
      }
    })();
    return () => {
      cancelled = true;
      if (revoke) URL.revokeObjectURL(revoke);
    };
  }, [item?._id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!item) return undefined;
    const onKey = (e) => {
      if (e.target.closest?.('input, textarea, select')) return;
      if (e.key === 'ArrowRight' && index < items.length - 1) onIndex(index + 1);
      if (e.key === 'ArrowLeft' && index > 0) onIndex(index - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, index, items.length, onIndex]);

  if (!item) return null;
  const link = item.kind === 'link' ? safeHttpUrl(item.url) : '';

  return (
    <Modal isOpen onClose={onClose} title={item.title} xwide>
      <div className="lib-preview">
        <div className="row-between">
          <span className="text-xs text-muted">
            {index + 1} of {items.length}
            {item.kind === 'file' ? ` · ${formatBytes(item.size)}` : ''}
          </span>
          <div className="row-wrap">
            <Button size="sm" onClick={() => onIndex(index - 1)} disabled={index <= 0} aria-label="Previous item">
              <CaretLeft size={16} aria-hidden="true" /> Previous
            </Button>
            <Button size="sm" onClick={() => onIndex(index + 1)} disabled={index >= items.length - 1} aria-label="Next item">
              Next <CaretRight size={16} aria-hidden="true" />
            </Button>
            {state.status === 'image' && (
              <>
                <Button size="sm" onClick={() => setZoom((z) => Math.max(0.25, z - 0.25))} aria-label="Zoom out">
                  <MagnifyingGlassMinus size={16} aria-hidden="true" />
                </Button>
                <span className="mono text-xs" aria-live="polite">{Math.round(zoom * 100)}%</span>
                <Button size="sm" onClick={() => setZoom((z) => Math.min(5, z + 0.25))} aria-label="Zoom in">
                  <MagnifyingGlassPlus size={16} aria-hidden="true" />
                </Button>
              </>
            )}
            {item.kind === 'file' && (
              <Button size="sm" variant="primary" onClick={() => onDownload(item)}>
                <DownloadSimple size={16} aria-hidden="true" /> Download
              </Button>
            )}
          </div>
        </div>

        <div className="lib-preview__stage">
          {state.status === 'loading' && <p className="text-muted">Loading preview…</p>}
          {state.status === 'error' && <p className="text-danger" role="alert">{state.message}</p>}
          {state.status === 'pdf' && <iframe title={`Preview of ${item.title}`} src={state.url} />}
          {state.status === 'image' && (
            <img src={state.url} alt={item.title} style={{ transform: `scale(${zoom})`, maxWidth: zoom <= 1 ? '100%' : 'none', maxHeight: zoom <= 1 ? '100%' : 'none' }} />
          )}
          {state.status === 'html' && (
            <iframe title={`Preview of ${item.title}`} sandbox="" srcDoc={`<base target="_blank"><style>body{font-family:system-ui,sans-serif;padding:16px;color:#111;line-height:1.5}img{max-width:100%}table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:4px 8px}</style>${state.html}`} />
          )}
          {state.status === 'text' && <pre className="lib-preview__html" style={{ whiteSpace: 'pre-wrap' }}>{state.text}</pre>}
          {state.status === 'link' && (
            <div className="stack-3" style={{ textAlign: 'center', padding: 24 }}>
              <p className="mono text-sm" style={{ wordBreak: 'break-all' }}>{item.url}</p>
              {link ? (
                <a className="sp-btn sp-btn--primary" href={link} target="_blank" rel="noopener noreferrer">
                  Open link in a new tab
                </a>
              ) : (
                <p className="text-danger">This link is not a valid web address.</p>
              )}
            </div>
          )}
          {state.status === 'fallback' && (
            <div className="stack-3" style={{ textAlign: 'center', padding: 24 }}>
              <p>
                An in-app preview isn’t available for <strong>{item.ext?.toUpperCase()}</strong> files. Download the file to open it in
                the right app.
              </p>
              <Button variant="primary" onClick={() => onDownload(item)}>
                <DownloadSimple size={16} aria-hidden="true" /> Download
              </Button>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
