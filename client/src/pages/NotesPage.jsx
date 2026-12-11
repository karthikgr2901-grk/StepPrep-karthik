import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  GlassSurface,
  Input,
  Modal,
  Select,
  SkeletonLines,
  Textarea,
  useToast,
} from '../components';
import { notesApi } from '../api/notesApi';
import { subjectsApi } from '../api/subjectsApi';
import { syllabusApi } from '../api/syllabusApi';
import { MarkdownPreview } from '../components/MarkdownPreview';

export default function NotesPage() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [notes, setNotes] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [topics, setTopics] = useState([]);

  const [query, setQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [pinnedOnly, setPinnedOnly] = useState(false);

  // Two-pane active note editor state
  const [selectedNoteId, setSelectedNoteId] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [editBody, setEditBody] = useState('');
  const [editTags, setEditTags] = useState('');
  const [editPinned, setEditPinned] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [form, setForm] = useState({
    subject: '',
    topic: '',
    title: '',
    bodyMarkdown: '',
    tags: '',
    pinned: false,
  });

  const syncEditorToNote = (note) => {
    if (!note) {
      setSelectedNoteId(null);
      setEditTitle('');
      setEditBody('');
      setEditTags('');
      setEditPinned(false);
      return;
    }
    setSelectedNoteId(note._id);
    setEditTitle(note.title || '');
    setEditBody(note.bodyMarkdown || '');
    setEditTags((note.tags || []).join(', '));
    setEditPinned(Boolean(note.pinned));
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const params = { limit: 100 };
      if (query.trim()) params.q = query.trim();
      if (subjectFilter) params.subject = subjectFilter;
      if (pinnedOnly) params.pinned = 'true';

      const [noteData, subData, topicData] = await Promise.all([
        notesApi.list(params),
        subjectsApi.list({ limit: 100 }),
        syllabusApi.listTopics({ limit: 200 }),
      ]);
      const list = noteData.notes || [];
      setNotes(list);
      setSubjects(subData.subjects || []);
      setTopics(topicData.topics || []);

      const current = list.find((n) => n._id === selectedNoteId) || list[0] || null;
      syncEditorToNote(current);
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  }, [query, subjectFilter, pinnedOnly, selectedNoteId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveSelected = async (e) => {
    e.preventDefault();
    if (!selectedNoteId || !editTitle.trim()) return;
    setSavingEdit(true);
    try {
      const res = await notesApi.update(selectedNoteId, {
        title: editTitle.trim(),
        bodyMarkdown: editBody,
        tags: editTags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        pinned: editPinned,
      });
      setNotes((prev) => prev.map((n) => (n._id === selectedNoteId ? res.note : n)));
      toast.success('Note saved');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.subject || !form.title.trim()) {
      toast.error('Select a subject and enter a title');
      return;
    }
    setSaving(true);
    try {
      const res = await notesApi.create({
        subject: form.subject,
        topic: form.topic || null,
        title: form.title.trim(),
        bodyMarkdown: form.bodyMarkdown,
        tags: form.tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        pinned: form.pinned,
      });
      toast.success('Note created');
      setCreateOpen(false);
      setSelectedNoteId(res.note._id);
      setForm({ subject: subjects[0]?._id || '', topic: '', title: '', bodyMarkdown: '', tags: '', pinned: false });
      await loadData();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePin = async (note) => {
    try {
      await notesApi.update(note._id, { pinned: !note.pinned });
      toast.success(note.pinned ? 'Note unpinned' : 'Note pinned');
      await loadData();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await notesApi.remove(deleteTarget._id);
      toast.success('Note deleted');
      if (selectedNoteId === deleteTarget._id) setSelectedNoteId(null);
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      toast.error(err.message);
    }
  };

  if (loading) {
    return (
      <div className="surface-panel surface-panel--dense">
        <SkeletonLines count={6} />
      </div>
    );
  }

  if (loadError) {
    return (
      <EmptyState
        title="Could not load notes"
        description={loadError}
        action={
          <Button variant="primary" onClick={loadData}>
            Retry
          </Button>
        }
      />
    );
  }

  const subjectTopics = topics.filter(
    (t) => (t.subject?._id || t.subject) === form.subject
  );
  const selectedNote = notes.find((n) => n._id === selectedNoteId) || null;

  return (
    <div className="stack-6">
      <div className="row-between">
        <div>
          <h1>Study Notes</h1>
          <p className="text-sm text-muted" style={{ marginBottom: 0 }}>
            Two-pane Markdown workspace with live preview, pinning, and PDF/image attachments.
          </p>
        </div>
        <Button
          variant="primary"
          disabled={subjects.length === 0}
          onClick={() => {
            setForm((p) => ({ ...p, subject: subjects[0]?._id || '' }));
            setCreateOpen(true);
          }}
        >
          New note
        </Button>
      </div>

      <GlassSurface level="dense" className="p-4 row-wrap">
        <div style={{ flex: 1, minWidth: '200px' }}>
          <Input
            aria-label="Search notes"
            placeholder="Search by title, markdown text, or tag..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div style={{ minWidth: '180px' }}>
          <Select
            aria-label="Filter by subject"
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            options={[
              { value: '', label: 'All subjects' },
              ...subjects.map((s) => ({ value: s._id, label: s.name })),
            ]}
          />
        </div>
        <label className="row text-sm" style={{ cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={pinnedOnly}
            onChange={(e) => setPinnedOnly(e.target.checked)}
          />
          <span>Pinned only</span>
        </label>
      </GlassSurface>

      {notes.length === 0 ? (
        <EmptyState
          title="No notes found"
          description="Create a Markdown note or upload a formula sheet to see it during study sessions."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left pane: searchable notes list */}
          <GlassSurface level="base" className="lg:col-span-5 p-4 stack-3">
            <h2 style={{ marginBottom: 0 }}>Notes ({notes.length})</h2>
            <ul className="divider-list">
              {notes.map((n) => {
                const isSelected = n._id === selectedNoteId;
                return (
                  <li
                    key={n._id}
                    className="rounded-control"
                    style={{
                      backgroundColor: isSelected ? 'var(--bg-subtle)' : 'transparent',
                      padding: '10px',
                    }}
                  >
                    <div className="row-between">
                      <button
                        type="button"
                        onClick={() => syncEditorToNote(n)}
                        className="text-left font-semibold text-ink-strong bg-transparent border-0 p-0 cursor-pointer"
                      >
                        {n.title}
                      </button>
                      {n.pinned && <Badge tone="accent">Pinned</Badge>}
                    </div>
                    <div className="text-xs text-muted mt-1">
                      {n.subject?.name}
                      {n.topic?.title ? ` / ${n.topic.title}` : ''} | {(n.attachments || []).length} attachment(s)
                    </div>
                    <div className="row-wrap mt-2">
                      <Link to={`/app/notes/${n._id}`} className="sp-btn sp-btn--sm">
                        Attachments & full view
                      </Link>
                      <Button size="sm" variant="ghost" onClick={() => handleTogglePin(n)}>
                        {n.pinned ? 'Unpin' : 'Pin'}
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => setDeleteTarget(n)}>
                        Delete
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </GlassSurface>

          {/* Right pane: glass-dense Markdown editor + live preview */}
          <GlassSurface level="dense" className="lg:col-span-7 p-5 stack-4">
            {!selectedNote ? (
              <p className="text-sm text-muted">Select a note on the left to edit and preview.</p>
            ) : (
              <form onSubmit={handleSaveSelected} className="stack-4">
                <div className="row-between">
                  <h2 style={{ marginBottom: 0 }}>Editor & preview</h2>
                  <Link to={`/app/notes/${selectedNote._id}`} className="text-xs">
                    Manage attachments ({(selectedNote.attachments || []).length})
                  </Link>
                </div>

                <div className="grid-2">
                  <Input
                    label="Title"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                  />
                  <Input
                    label="Tags (comma-separated)"
                    value={editTags}
                    onChange={(e) => setEditTags(e.target.value)}
                  />
                </div>

                <div className="grid-2">
                  <Textarea
                    label="Markdown"
                    value={editBody}
                    onChange={(e) => setEditBody(e.target.value)}
                    style={{ minHeight: '260px' }}
                  />
                  <div className="subtle-panel" style={{ minHeight: '260px', overflowY: 'auto' }}>
                    <div className="text-xs text-muted" style={{ marginBottom: '8px' }}>
                      Preview
                    </div>
                    <MarkdownPreview markdown={editBody} />
                  </div>
                </div>

                <div className="row-between">
                  <label className="row text-sm" style={{ cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={editPinned}
                      onChange={(e) => setEditPinned(e.target.checked)}
                    />
                    <span>Pin to Last 24 Hours sheet</span>
                  </label>
                  <Button type="submit" variant="primary" loading={savingEdit}>
                    Save note
                  </Button>
                </div>
              </form>
            )}
          </GlassSurface>
        </div>
      )}

      <Modal isOpen={createOpen} onClose={() => setCreateOpen(false)} title="Create note" wide>
        <form onSubmit={handleCreate} className="stack-4">
          <div className="grid-2">
            <Select
              label="Subject"
              value={form.subject}
              onChange={(e) => setForm((p) => ({ ...p, subject: e.target.value, topic: '' }))}
              options={subjects.map((s) => ({ value: s._id, label: s.name }))}
            />
            <Select
              label="Topic (optional)"
              value={form.topic}
              onChange={(e) => setForm((p) => ({ ...p, topic: e.target.value }))}
              options={[
                { value: '', label: 'Subject-wide note' },
                ...subjectTopics.map((t) => ({ value: t._id, label: t.title })),
              ]}
            />
          </div>
          <Input
            label="Title"
            value={form.title}
            onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
            placeholder="e.g. Integration Formulas"
          />
          <Input
            label="Tags (comma-separated)"
            value={form.tags}
            onChange={(e) => setForm((p) => ({ ...p, tags: e.target.value }))}
            placeholder="formula, high-yield"
          />
          <div className="grid-2">
            <Textarea
              label="Markdown body"
              value={form.bodyMarkdown}
              onChange={(e) => setForm((p) => ({ ...p, bodyMarkdown: e.target.value }))}
              style={{ minHeight: '180px' }}
            />
            <div className="subtle-panel" style={{ maxHeight: '220px', overflowY: 'auto' }}>
              <div className="text-xs text-muted" style={{ marginBottom: '8px' }}>
                Preview
              </div>
              <MarkdownPreview markdown={form.bodyMarkdown} />
            </div>
          </div>
          <label className="row text-sm" style={{ cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={form.pinned}
              onChange={(e) => setForm((p) => ({ ...p, pinned: e.target.checked }))}
            />
            <span>Pin to Last 24 Hours sheet and top of notes</span>
          </label>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <Button onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" loading={saving}>
              Save note
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete note"
        message={`Delete "${deleteTarget?.title}"?`}
        confirmLabel="Delete"
        danger
      />
    </div>
  );
}
