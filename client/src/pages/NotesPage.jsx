import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { FolderOpen, ListBullets, SquaresFour, UploadSimple } from '@phosphor-icons/react';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  GlassSurface,
  Input,
  Modal,
  Segmented,
  Select,
  SkeletonLines,
  Textarea,
  useToast,
} from '../components';
import { notesApi } from '../api/notesApi';
import { subjectsApi } from '../api/subjectsApi';
import { syllabusApi } from '../api/syllabusApi';
import { libraryApi } from '../api/libraryApi';
import { useAuth } from '../features/auth/AuthContext';
import { MarkdownPreview } from '../components/MarkdownPreview';
import { AskAiBar } from '../features/library/AskAiBar';
import { UploadDialog } from '../features/library/UploadDialog';
import { LibraryCard } from '../features/library/LibraryCard';
import { PreviewModal } from '../features/library/PreviewModal';
import { EditItemDialog } from '../features/library/EditItemDialog';
import { resolveAiApps } from '../features/library/aiApps';
import { TABS, formatBytes } from '../features/library/libraryUtils.jsx';
import '../features/library/library.css';

function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export default function NotesPage() {
  const toast = useToast();
  const { user } = useAuth();
  const aiApps = useMemo(() => resolveAiApps(user), [user]);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [notes, setNotes] = useState([]);
  const [files, setFiles] = useState([]);
  const [storage, setStorage] = useState({ usedBytes: 0, quotaBytes: 1024 ** 3 });
  const [subjects, setSubjects] = useState([]);
  const [topics, setTopics] = useState([]);

  const [query, setQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [tab, setTab] = useState('all');
  const [view, setView] = useState(() => localStorage.getItem('stepprep_library_view') || 'grid');

  // Markdown editor state (existing note editor, kept intact)
  const [selectedNoteId, setSelectedNoteId] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [editBody, setEditBody] = useState('');
  const [editTags, setEditTags] = useState('');
  const [editPinned, setEditPinned] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const editorRef = useRef(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [form, setForm] = useState({ subject: '', topic: '', title: '', bodyMarkdown: '', tags: '', pinned: false });

  // Library state
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadMode, setUploadMode] = useState('files');
  const [dropFiles, setDropFiles] = useState([]);
  const [dragging, setDragging] = useState(false);
  const [previewIndex, setPreviewIndex] = useState(-1);
  const [editTarget, setEditTarget] = useState(null);
  const [renameTarget, setRenameTarget] = useState(null);
  const [question, setQuestion] = useState('');
  const askRef = useRef(null);
  const askWrapRef = useRef(null);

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
    setLoadError('');
    try {
      const params = { limit: 100 };
      if (query.trim()) params.q = query.trim();
      if (subjectFilter) params.subject = subjectFilter;
      if (pinnedOnly) params.pinned = 'true';

      const [noteData, libData, subData, topicData] = await Promise.all([
        notesApi.list(params),
        libraryApi.list(params),
        subjectsApi.list({ limit: 100 }),
        syllabusApi.listTopics({ limit: 200 }),
      ]);
      setNotes(noteData.notes || []);
      setFiles(libData.items || []);
      setStorage(libData.storage || { usedBytes: 0, quotaBytes: 1024 ** 3 });
      setSubjects(subData.subjects || []);
      setTopics(topicData.topics || []);
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  }, [query, subjectFilter, pinnedOnly]);

  useEffect(() => {
    const t = setTimeout(loadData, query ? 250 : 0);
    return () => clearTimeout(t);
  }, [loadData, query]);

  useEffect(() => {
    localStorage.setItem('stepprep_library_view', view);
  }, [view]);

  // Items shown in the library grid: Markdown notes + uploaded files + links
  const allItems = useMemo(() => {
    const noteItems = notes.map((n) => ({ ...n, kind: 'note', type: 'Notes', category: 'document' }));
    return [...noteItems, ...files].sort((a, b) => {
      if (Boolean(b.pinned) !== Boolean(a.pinned)) return b.pinned ? 1 : -1;
      return new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt);
    });
  }, [notes, files]);

  const activeTab = TABS.find((t) => t.id === tab) || TABS[0];
  const visible = useMemo(() => allItems.filter(activeTab.test), [allItems, activeTab]);
  const previewables = useMemo(() => visible.filter((i) => i.kind !== 'note'), [visible]);
  const counts = useMemo(() => Object.fromEntries(TABS.map((t) => [t.id, allItems.filter(t.test).length])), [allItems]);

  const selectedNote = notes.find((n) => n._id === selectedNoteId) || null;

  const openNote = (note) => {
    syncEditorToNote(note);
    setTimeout(() => editorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  const handleOpen = (item) => {
    if (item.kind === 'note') return openNote(item);
    const idx = previewables.findIndex((p) => p._id === item._id);
    return setPreviewIndex(idx);
  };

  const handleSaveSelected = async (e) => {
    e.preventDefault();
    if (!selectedNoteId || !editTitle.trim()) return;
    setSavingEdit(true);
    try {
      const res = await notesApi.update(selectedNoteId, {
        title: editTitle.trim(),
        bodyMarkdown: editBody,
        tags: editTags.split(',').map((t) => t.trim()).filter(Boolean),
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
        tags: form.tags.split(',').map((t) => t.trim()).filter(Boolean),
        pinned: form.pinned,
      });
      toast.success('Note created');
      setCreateOpen(false);
      setForm({ subject: subjects[0]?._id || '', topic: '', title: '', bodyMarkdown: '', tags: '', pinned: false });
      await loadData();
      syncEditorToNote(res.note);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePin = async (item) => {
    try {
      if (item.kind === 'note') await notesApi.update(item._id, { pinned: !item.pinned });
      else await libraryApi.update(item._id, { pinned: !item.pinned });
      toast.success(item.pinned ? 'Unpinned' : 'Pinned');
      await loadData();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleSaveMeta = async (item, payload) => {
    try {
      if (item.kind === 'note') await notesApi.update(item._id, payload);
      else await libraryApi.update(item._id, payload);
      toast.success('Saved');
      setRenameTarget(null);
      setEditTarget(null);
      await loadData();
      if (item.kind === 'note' && item._id === selectedNoteId && payload.title) setEditTitle(payload.title);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleDownload = async (item) => {
    try {
      if (item.kind === 'note') {
        downloadBlob(new Blob([item.bodyMarkdown || ''], { type: 'text/markdown' }), `${item.title}.md`);
        return;
      }
      const blob = await libraryApi.fileBlob(item._id, { download: true });
      downloadBlob(blob, item.originalName || `${item.title}${item.ext || ''}`);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      if (deleteTarget.kind === 'note') {
        await notesApi.remove(deleteTarget._id);
        if (selectedNoteId === deleteTarget._id) syncEditorToNote(null);
      } else {
        await libraryApi.remove(deleteTarget._id);
      }
      toast.success('Deleted');
      const doomed = document.querySelector(`[data-item-id="${deleteTarget._id}"]`);
      setDeleteTarget(null);
      if (doomed) {
        doomed.classList.add('sp-leaving'); // collapse and fade out before the list refreshes
        await new Promise((r) => setTimeout(r, 260));
      }
      await loadData();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleAskAbout = (item) => {
    const subjectName = item.subject?.name;
    setQuestion(`Explain the key points of ${item.title}${subjectName ? ` (${subjectName})` : ''}`);
    askWrapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => askRef.current?.focus(), 350);
  };

  const openUpload = (mode = 'files', initial = []) => {
    setUploadMode(mode);
    setDropFiles(initial);
    setUploadOpen(true);
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer?.files?.length) openUpload('files', Array.from(e.dataTransfer.files));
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
        title="Could not load your library"
        description={loadError}
        action={
          <Button variant="primary" onClick={loadData}>
            Retry
          </Button>
        }
      />
    );
  }

  const subjectTopics = topics.filter((t) => (t.subject?._id || t.subject) === form.subject);
  const pct = Math.min(100, Math.round((storage.usedBytes / storage.quotaBytes) * 100));
  const noFilters = !query.trim() && !subjectFilter && !pinnedOnly;

  return (
    <div
      className="stack-6"
      onDragOver={(e) => {
        if (e.dataTransfer?.types?.includes('Files')) {
          e.preventDefault();
          setDragging(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setDragging(false);
      }}
      onDrop={onDrop}
    >
      <div className="row-between">
        <div>
          <h1>Study Library</h1>
          <p className="text-sm text-muted" style={{ marginBottom: 0 }}>
            Notes, question banks, and study files in one place
          </p>
        </div>
        <div className="row-wrap">
          <Button variant="primary" onClick={() => openUpload('files')}>
            <UploadSimple size={16} aria-hidden="true" /> Upload files
          </Button>
          <Button onClick={() => openUpload('link')}>Add link</Button>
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
      </div>

      <div ref={askWrapRef}>
        <AskAiBar ref={askRef} apps={aiApps} question={question} onQuestionChange={setQuestion} />
      </div>

      <GlassSurface level="dense" className="p-4 stack-3">
        <Segmented role="tablist" aria-label="Library sections">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              aria-pressed={tab === t.id}
              className="sp-chip-btn"
              onClick={() => setTab(t.id)}
            >
              {t.label} <span style={{ opacity: 0.75 }}>({counts[t.id]})</span>
            </button>
          ))}
        </Segmented>
        <div className="row-wrap">
          <div style={{ flex: 1, minWidth: '200px' }}>
            <Input
              aria-label="Search library"
              placeholder="Search by title, text, or tag..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div style={{ minWidth: '180px' }}>
            <Select
              aria-label="Filter by subject"
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              options={[{ value: '', label: 'All subjects' }, ...subjects.map((s) => ({ value: s._id, label: s.name }))]}
            />
          </div>
          <label className="row text-sm" style={{ cursor: 'pointer' }}>
            <input type="checkbox" checked={pinnedOnly} onChange={(e) => setPinnedOnly(e.target.checked)} />
            <span>Pinned only</span>
          </label>
          <Segmented role="group" aria-label="Layout">
            <button type="button" className="sp-chip-btn" aria-pressed={view === 'grid'} aria-label="Grid view" onClick={() => setView('grid')}>
              <SquaresFour size={16} aria-hidden="true" />
            </button>
            <button type="button" className="sp-chip-btn" aria-pressed={view === 'list'} aria-label="List view" onClick={() => setView('list')}>
              <ListBullets size={16} aria-hidden="true" />
            </button>
          </Segmented>
        </div>
        <div className="row-between">
          <div className="lib-storage" style={{ minWidth: 220 }}>
            {formatBytes(storage.usedBytes)} of {formatBytes(storage.quotaBytes)} used
            <div className="lib-progress" style={{ marginTop: 4 }} role="progressbar" aria-label="Storage used" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
              <span style={{ width: `${pct}%` }} />
            </div>
          </div>
          <span className="text-xs text-muted">Tip: drop files anywhere on this page to upload, or paste an image in the upload window.</span>
        </div>
      </GlassSurface>

      {dragging && (
        <div className="lib-dropzone lib-dropzone--active" role="status">
          Drop files to upload them to your library
        </div>
      )}

      {visible.length === 0 ? (
        <GlassSurface level="base" className="sp-empty">
          <FolderOpen size={56} weight="duotone" color="var(--accent)" aria-hidden="true" />
          <h3 className="sp-empty__title">{noFilters && tab === 'all' ? 'Your library is empty' : 'Nothing found here'}</h3>
          <p className="sp-empty__desc">
            {noFilters && tab === 'all'
              ? 'Upload your notes, question banks and previous year papers, or write a Markdown note.'
              : 'Try a different tab, search, or subject filter.'}
          </p>
          <div className="row-wrap" style={{ justifyContent: 'center' }}>
            <Button variant="primary" onClick={() => openUpload('files')}>
              Upload files
            </Button>
            <Button disabled={subjects.length === 0} onClick={() => setCreateOpen(true)}>
              New note
            </Button>
          </div>
        </GlassSurface>
      ) : (
        <div className={`lib-grid ${view === 'list' ? 'lib-grid--list' : ''}`} aria-label="Library items">
          {visible.map((item) => (
            <LibraryCard
              key={`${item.kind}-${item._id}`}
              item={item}
              view={view}
              onOpen={handleOpen}
              onPin={handleTogglePin}
              onRename={setRenameTarget}
              onEdit={setEditTarget}
              onDownload={handleDownload}
              onDelete={setDeleteTarget}
              onAsk={handleAskAbout}
            />
          ))}
        </div>
      )}

      {selectedNote && (
        <div ref={editorRef}>
          <GlassSurface level="dense" className="p-5 stack-4">
            <form onSubmit={handleSaveSelected} className="stack-4">
              <div className="row-between">
                <h2 style={{ marginBottom: 0 }}>Editor & preview</h2>
                <div className="row-wrap">
                  <Link to={`/app/notes/${selectedNote._id}`} className="text-xs">
                    Manage attachments ({(selectedNote.attachments || []).length})
                  </Link>
                  <Button size="sm" onClick={() => handleAskAbout({ ...selectedNote, kind: 'note' })}>
                    Ask AI about this
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => syncEditorToNote(null)}>
                    Close editor
                  </Button>
                </div>
              </div>

              <div className="grid-2">
                <Input label="Title" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
                <Input label="Tags (comma-separated)" value={editTags} onChange={(e) => setEditTags(e.target.value)} />
              </div>

              <div className="grid-2">
                <Textarea label="Markdown" value={editBody} onChange={(e) => setEditBody(e.target.value)} style={{ minHeight: '260px' }} />
                <div className="subtle-panel" style={{ minHeight: '260px', overflowY: 'auto' }}>
                  <div className="text-xs text-muted" style={{ marginBottom: '8px' }}>
                    Preview
                  </div>
                  <MarkdownPreview markdown={editBody} />
                </div>
              </div>

              <div className="row-between">
                <label className="row text-sm" style={{ cursor: 'pointer' }}>
                  <input type="checkbox" checked={editPinned} onChange={(e) => setEditPinned(e.target.checked)} />
                  <span>Pin to Last 24 Hours sheet</span>
                </label>
                <Button type="submit" variant="primary" loading={savingEdit}>
                  Save note
                </Button>
              </div>
            </form>
          </GlassSurface>
        </div>
      )}

      <UploadDialog
        isOpen={uploadOpen}
        onClose={() => setUploadOpen(false)}
        subjects={subjects}
        initialFiles={dropFiles}
        initialMode={uploadMode}
        onDone={loadData}
      />

      <PreviewModal
        items={previewables}
        index={previewIndex}
        onIndex={setPreviewIndex}
        onClose={() => setPreviewIndex(-1)}
        onDownload={handleDownload}
      />

      <EditItemDialog item={renameTarget} mode="rename" subjects={subjects} onClose={() => setRenameTarget(null)} onSave={handleSaveMeta} />
      <EditItemDialog item={editTarget} mode="edit" subjects={subjects} onClose={() => setEditTarget(null)} onSave={handleSaveMeta} />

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
              options={[{ value: '', label: 'Subject-wide note' }, ...subjectTopics.map((t) => ({ value: t._id, label: t.title }))]}
            />
          </div>
          <Input label="Title" value={form.title} onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))} placeholder="e.g. Integration Formulas" />
          <Input label="Tags (comma-separated)" value={form.tags} onChange={(e) => setForm((p) => ({ ...p, tags: e.target.value }))} placeholder="formula, high-yield" />
          <div className="grid-2">
            <Textarea label="Markdown body" value={form.bodyMarkdown} onChange={(e) => setForm((p) => ({ ...p, bodyMarkdown: e.target.value }))} style={{ minHeight: '180px' }} />
            <div className="subtle-panel" style={{ maxHeight: '220px', overflowY: 'auto' }}>
              <div className="text-xs text-muted" style={{ marginBottom: '8px' }}>
                Preview
              </div>
              <MarkdownPreview markdown={form.bodyMarkdown} />
            </div>
          </div>
          <label className="row text-sm" style={{ cursor: 'pointer' }}>
            <input type="checkbox" checked={form.pinned} onChange={(e) => setForm((p) => ({ ...p, pinned: e.target.checked }))} />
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
        title={deleteTarget?.kind === 'note' ? 'Delete note' : 'Delete from library'}
        message={`Delete "${deleteTarget?.title}"?${deleteTarget?.kind === 'file' ? ' The stored file is removed permanently.' : ''}`}
        confirmLabel="Delete"
        danger
      />
    </div>
  );
}
