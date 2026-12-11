import { useCallback, useEffect, useRef, useState } from 'react';
import { UploadSimple, Warning } from '@phosphor-icons/react';
import { Button, Input, Modal, Segmented, Select, useToast } from '../../components';
import { libraryApi } from '../../api/libraryApi';
import { ACCEPT_ATTR, UPLOAD_TYPES, extOf, formatBytes, validateFile } from './libraryUtils.jsx';
import './library.css';

let uid = 0;
const nextId = () => `f${(uid += 1)}`;

function stem(name) {
  return String(name).replace(/\.[^.]+$/, '');
}

export function UploadDialog({ isOpen, onClose, subjects, initialFiles = [], onDone, initialMode = 'files' }) {
  const toast = useToast();
  const inputRef = useRef(null);
  const [mode, setMode] = useState(initialMode);
  const [entries, setEntries] = useState([]);
  const [type, setType] = useState('Notes');
  const [subject, setSubject] = useState('');
  const [tags, setTags] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [busy, setBusy] = useState(false);

  const [link, setLink] = useState({ title: '', url: '', subject: '', tags: '' });
  const [linkError, setLinkError] = useState('');

  const addFiles = useCallback((fileList) => {
    const incoming = Array.from(fileList || []).map((file) => {
      const named =
        file.name && file.name !== 'image.png'
          ? file
          : new File([file], `pasted-image-${Date.now()}.${extOf(file.type.replace('image/', '.')) || 'png'}`, {
              type: file.type,
            });
      return {
        id: nextId(),
        file: named,
        title: stem(named.name),
        error: validateFile(named),
        progress: 0,
        status: 'ready',
      };
    });
    setEntries((prev) => [...prev, ...incoming]);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setEntries([]);
      setLink({ title: '', url: '', subject: '', tags: '' });
      setLinkError('');
      if (initialFiles.length) addFiles(initialFiles);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Paste images/files from the clipboard while the dialog is open
  useEffect(() => {
    if (!isOpen || mode !== 'files') return undefined;
    const onPaste = (e) => {
      const files = Array.from(e.clipboardData?.files || []);
      if (files.length) {
        e.preventDefault();
        addFiles(files);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [isOpen, mode, addFiles]);

  const updateEntry = (id, patch) =>
    setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));

  const startUpload = async () => {
    const queue = entries.filter((e) => !e.error && e.status !== 'done');
    if (!queue.length) return;
    setBusy(true);
    let okCount = 0;
    for (const entry of queue) {
      updateEntry(entry.id, { status: 'uploading', progress: 0, error: '' });
      try {
        await libraryApi.upload(
          entry.file,
          { type, subject, tags, title: entry.title.trim() || stem(entry.file.name) },
          (p) => updateEntry(entry.id, { progress: p })
        );
        updateEntry(entry.id, { status: 'done', progress: 100 });
        okCount += 1;
      } catch (err) {
        updateEntry(entry.id, { status: 'error', error: err.message });
      }
    }
    setBusy(false);
    if (okCount) {
      toast.success(`${okCount} file${okCount > 1 ? 's' : ''} uploaded`);
      onDone?.();
    }
  };

  const allFinished = entries.length > 0 && entries.every((e) => e.status === 'done');
  const readyCount = entries.filter((e) => !e.error && e.status !== 'done').length;

  const saveLink = async (e) => {
    e.preventDefault();
    setLinkError('');
    if (!link.title.trim()) return setLinkError('Title is required');
    let parsed;
    try {
      parsed = new URL(link.url.trim());
      if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('bad');
    } catch {
      return setLinkError('Enter a valid link starting with http:// or https://');
    }
    setBusy(true);
    try {
      await libraryApi.addLink({
        title: link.title.trim(),
        url: parsed.toString(),
        subject: link.subject || null,
        tags: link.tags,
        type: 'Reference',
      });
      toast.success('Link added');
      onDone?.();
      onClose();
    } catch (err) {
      setLinkError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const subjectOptions = [{ value: '', label: 'No subject' }, ...subjects.map((s) => ({ value: s._id, label: s.name }))];

  return (
    <Modal isOpen={isOpen} onClose={busy ? () => {} : onClose} title="Add to library" wide>
      <div className="stack-4">
        <Segmented role="tablist" aria-label="What would you like to add?">
          <button type="button" role="tab" aria-selected={mode === 'files'} aria-pressed={mode === 'files'} className="sp-chip-btn" onClick={() => setMode('files')}>
            Upload files
          </button>
          <button type="button" role="tab" aria-selected={mode === 'link'} aria-pressed={mode === 'link'} className="sp-chip-btn" onClick={() => setMode('link')}>
            Add link
          </button>
        </Segmented>

        {mode === 'files' ? (
          <div className="stack-4">
            <div
              className={`lib-dropzone ${dragOver ? 'lib-dropzone--active' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                addFiles(e.dataTransfer.files);
              }}
            >
              <UploadSimple size={28} weight="duotone" aria-hidden="true" />
              <p style={{ margin: '6px 0' }}>Drag and drop files here, paste an image, or</p>
              <Button variant="primary" onClick={() => inputRef.current?.click()} disabled={busy}>
                Choose files
              </Button>
              <input
                ref={inputRef}
                type="file"
                multiple
                accept={ACCEPT_ATTR}
                hidden
                onChange={(e) => {
                  addFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              <p className="text-xs" style={{ margin: '8px 0 0' }}>
                PDF, DOC, DOCX, PPT, PPTX, XLS, XLSX, TXT, MD, RTF, CSV, JPG, PNG, WEBP, HEIC. Up to 25 MB each.
              </p>
            </div>

            <div className="grid-2">
              <Select label="Type" value={type} onChange={(e) => setType(e.target.value)} options={UPLOAD_TYPES.map((t) => ({ value: t, label: t }))} />
              <Select label="Subject (optional)" value={subject} onChange={(e) => setSubject(e.target.value)} options={subjectOptions} />
            </div>
            <Input label="Tags (optional, comma-separated)" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="formula, chapter 3" />

            {entries.length > 0 && (
              <ul className="divider-list" aria-label="Files to upload">
                {entries.map((entry) => (
                  <li key={entry.id} className="stack-2">
                    <div className="row-between">
                      <span className="text-sm" style={{ wordBreak: 'break-all' }}>
                        {entry.file.name} <span className="text-muted text-xs">({formatBytes(entry.file.size)})</span>
                      </span>
                      {entry.status !== 'uploading' && entry.status !== 'done' && (
                        <Button size="sm" variant="ghost" onClick={() => setEntries((p) => p.filter((e) => e.id !== entry.id))} disabled={busy}>
                          Remove
                        </Button>
                      )}
                    </div>
                    {!entry.error && entry.status !== 'done' && (
                      <Input
                        aria-label={`Title for ${entry.file.name}`}
                        value={entry.title}
                        onChange={(e) => updateEntry(entry.id, { title: e.target.value })}
                        disabled={busy}
                      />
                    )}
                    {entry.status === 'uploading' && (
                      <div className="lib-progress" role="progressbar" aria-valuenow={entry.progress} aria-valuemin={0} aria-valuemax={100}>
                        <span style={{ width: `${entry.progress}%` }} />
                      </div>
                    )}
                    {entry.status === 'done' && <span className="text-xs text-success">Uploaded</span>}
                    {entry.error && (
                      <span className="text-xs text-danger row" role="alert">
                        <Warning size={14} aria-hidden="true" /> {entry.error}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}

            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <Button onClick={onClose} disabled={busy}>
                {allFinished ? 'Close' : 'Cancel'}
              </Button>
              <Button variant="primary" onClick={startUpload} loading={busy} disabled={readyCount === 0}>
                {readyCount > 1 ? `Upload ${readyCount} files` : 'Upload'}
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={saveLink} className="stack-4" noValidate>
            {linkError && (
              <div className="subtle-panel text-sm text-danger" role="alert">
                {linkError}
              </div>
            )}
            <Input label="Title" value={link.title} onChange={(e) => setLink((p) => ({ ...p, title: e.target.value }))} placeholder="e.g. Integration lecture (YouTube)" />
            <Input label="Link" type="url" value={link.url} onChange={(e) => setLink((p) => ({ ...p, url: e.target.value }))} placeholder="https://" hint="YouTube videos, websites, Drive links" />
            <div className="grid-2">
              <Select label="Subject (optional)" value={link.subject} onChange={(e) => setLink((p) => ({ ...p, subject: e.target.value }))} options={subjectOptions} />
              <Input label="Tags (optional)" value={link.tags} onChange={(e) => setLink((p) => ({ ...p, tags: e.target.value }))} />
            </div>
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <Button onClick={onClose}>Cancel</Button>
              <Button type="submit" variant="primary" loading={busy}>
                Add link
              </Button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
}
