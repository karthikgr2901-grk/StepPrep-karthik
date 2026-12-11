import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge, Button, EmptyState, Input, SkeletonLines, Textarea, useToast } from '../components';
import { notesApi } from '../api/notesApi';
import { MarkdownPreview } from '../components/MarkdownPreview';

export default function NoteDetailPage() {
  const { id } = useParams();
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [note, setNote] = useState(null);
  const [title, setTitle] = useState('');
  const [bodyMarkdown, setBodyMarkdown] = useState('');
  const [tags, setTags] = useState('');
  const [pinned, setPinned] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const loadNote = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await notesApi.get(id);
      const n = data.note;
      setNote(n);
      setTitle(n.title);
      setBodyMarkdown(n.bodyMarkdown || '');
      setTags((n.tags || []).join(', '));
      setPinned(Boolean(n.pinned));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadNote();
  }, [loadNote]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const data = await notesApi.update(note._id, {
        title: title.trim(),
        bodyMarkdown,
        tags: tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        pinned,
      });
      setNote(data.note);
      toast.success('Note saved');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const data = await notesApi.uploadAttachment(note._id, file);
      setNote(data.note);
      toast.success('Attachment uploaded');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  if (loading) {
    return (
      <div className="surface-panel">
        <SkeletonLines count={6} />
      </div>
    );
  }

  if (error || !note) {
    return (
      <EmptyState
        title="Note not found"
        description={error || 'This note may have been deleted.'}
        action={
          <Link to="/app/notes" className="sp-btn sp-btn--primary">
            Back to notes
          </Link>
        }
      />
    );
  }

  const apiBase = (import.meta.env.VITE_API_URL || '').replace(/\/api\/v1\/?$/, '');

  return (
    <div className="stack-6">
      <div className="row-between">
        <div>
          <div className="text-xs text-muted">
            <Link to="/app/notes">Notes</Link> / {note.subject?.name}
          </div>
          <h1 style={{ marginBottom: 0 }}>{note.title}</h1>
        </div>
        {pinned && <Badge tone="accent">Pinned</Badge>}
      </div>

      <form onSubmit={handleSave} className="surface-panel surface-panel--dense stack-4">
        <div className="grid-2">
          <Input label="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
          <Input
            label="Tags (comma-separated)"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
          />
        </div>

        <div className="grid-2">
          <Textarea
            label="Markdown editor"
            value={bodyMarkdown}
            onChange={(e) => setBodyMarkdown(e.target.value)}
            style={{ minHeight: '260px' }}
          />
          <div className="subtle-panel" style={{ minHeight: '260px' }}>
            <div className="text-xs text-muted" style={{ marginBottom: '8px' }}>
              Live preview
            </div>
            <MarkdownPreview markdown={bodyMarkdown} />
          </div>
        </div>

        <div className="row-between">
          <label className="row text-sm" style={{ cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={pinned}
              onChange={(e) => setPinned(e.target.checked)}
            />
            <span>Pin this note</span>
          </label>
          <Button type="submit" variant="primary" loading={saving}>
            Save changes
          </Button>
        </div>
      </form>

      <section className="surface-panel stack-3">
        <h2>Attachments (PDF or images, max 10 MB)</h2>
        <div>
          <label htmlFor="note-attachment-upload" className="sp-field__label">
            Upload attachment
          </label>
          <input
            id="note-attachment-upload"
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.webp"
            disabled={uploading}
            onChange={handleUpload}
          />
        </div>
        {(note.attachments || []).length === 0 ? (
          <p className="text-sm text-muted" style={{ marginBottom: 0 }}>
            No files attached yet.
          </p>
        ) : (
          <ul className="divider-list text-sm">
            {note.attachments.map((att) => (
              <li key={att._id} className="row-between">
                <a
                  href={`${apiBase}${att.url}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  {att.originalName || att.publicId}
                </a>
                <span className="mono text-xs text-muted">
                  {Math.round((att.size || 0) / 1024)} KB
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
