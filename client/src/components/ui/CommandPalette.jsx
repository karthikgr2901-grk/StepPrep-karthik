import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as Dialog from '@radix-ui/react-dialog';
import { MagnifyingGlass } from '@phosphor-icons/react';
import { Badge, Button, GlassSurface, Input } from '../index';
import { syllabusApi } from '../../api/syllabusApi';
import { notesApi } from '../../api/notesApi';
import { examsApi } from '../../api/examsApi';

const PAGE_LINKS = [
  { id: 'page-dash', kind: 'Page', title: 'Dashboard', subtitle: 'Overview of your study trail', to: '/app' },
  { id: 'page-today', kind: 'Page', title: 'Today', subtitle: 'Daily session queue and focus timer', to: '/app/today' },
  { id: 'page-plan', kind: 'Page', title: 'Study Plan', subtitle: 'Week, calendar, and agenda schedule', to: '/app/plan' },
  { id: 'page-exams', kind: 'Page', title: 'Exams', subtitle: 'Exam timetable and subjects', to: '/app/exams' },
  { id: 'page-notes', kind: 'Page', title: 'Notes', subtitle: 'Markdown notes and attachments', to: '/app/notes' },
  { id: 'page-rev', kind: 'Page', title: 'Revision', subtitle: 'Spaced revision and last 24h sheet', to: '/app/revision' },
  { id: 'page-fc', kind: 'Page', title: 'Flashcards', subtitle: 'Spaced-repetition deck review', to: '/app/flashcards' },
  { id: 'page-tests', kind: 'Page', title: 'Tests', subtitle: 'Mock test scores and past questions', to: '/app/tests' },
  { id: 'page-stats', kind: 'Page', title: 'Analytics', subtitle: 'Readiness, trends, and weak topics', to: '/app/analytics' },
  { id: 'page-settings', kind: 'Page', title: 'Settings', subtitle: 'Availability, glass mode, exports', to: '/app/settings' },
  { id: 'page-overview', kind: 'Page', title: 'Project Overview', subtitle: 'Evaluation rubric and workflow', to: '/overview' },
];

export function CommandPalette({ open, onOpenChange }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [topics, setTopics] = useState([]);
  const [notes, setNotes] = useState([]);
  const [exams, setExams] = useState([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (!open || loaded) return;
    Promise.all([
      syllabusApi.listTopics({ limit: 150 }).catch(() => ({ topics: [] })),
      notesApi.list({ limit: 100 }).catch(() => ({ notes: [] })),
      examsApi.list({ limit: 50 }).catch(() => ({ exams: [] })),
    ]).then(([tRes, nRes, eRes]) => {
      setTopics(tRes.topics || []);
      setNotes(nRes.notes || []);
      setExams(eRes.exams || []);
      setLoaded(true);
    });
  }, [open, loaded]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const items = [
      ...PAGE_LINKS,
      ...exams.map((ex) => ({
        id: `exam-${ex._id}`,
        kind: 'Exam',
        title: ex.title,
        subtitle: `${ex.subject?.name || 'Subject'} | ${ex.dateKey}`,
        to: `/app/exams/${ex._id}`,
      })),
      ...topics.map((t) => ({
        id: `topic-${t._id}`,
        kind: 'Topic',
        title: t.title,
        subtitle: `${t.subject?.name || 'Subject'} | ${t.status.replace('_', ' ')}`,
        to: `/app/subjects/${t.subject?._id || t.subject}`,
      })),
      ...notes.map((n) => ({
        id: `note-${n._id}`,
        kind: 'Note',
        title: n.title,
        subtitle: n.subject?.name || 'Study note',
        to: `/app/notes/${n._id}`,
      })),
    ];

    if (!q) return items.slice(0, 12);
    return items
      .filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q) ||
          item.kind.toLowerCase().includes(q)
      )
      .slice(0, 15);
  }, [query, exams, topics, notes]);

  const handleSelect = (to) => {
    onOpenChange(false);
    setQuery('');
    navigate(to);
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="sp-modal-backdrop">
          <Dialog.Content asChild aria-describedby={undefined}>
            <GlassSurface level="dense" refract className="sp-modal" style={{ maxWidth: '600px' }}>
              <div className="sp-modal__header">
                <Dialog.Title className="sp-modal__title flex items-center gap-2">
                  <MagnifyingGlass size={18} weight="regular" aria-hidden="true" />
                  <span>Search topics, notes, exams, and pages</span>
                </Dialog.Title>
                <Dialog.Close asChild>
                  <Button variant="ghost" size="sm">
                    Esc
                  </Button>
                </Dialog.Close>
              </div>
              <div className="stack-4">
                <Input
                  aria-label="Global search query"
                  autoFocus
                  placeholder="Type a topic, note title, exam, or page..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <div style={{ maxHeight: '340px', overflowY: 'auto' }}>
                  {results.length === 0 ? (
                    <p className="text-sm text-muted">No matching items found.</p>
                  ) : (
                    <ul className="divider-list">
                      {results.map((item) => (
                        <li key={item.id} style={{ padding: '6px 0' }}>
                          <button
                            type="button"
                            onClick={() => handleSelect(item.to)}
                            className="w-full text-left px-3 py-2 rounded-control hover:bg-subtle flex items-center justify-between gap-3 cursor-pointer bg-transparent border-0"
                          >
                            <div>
                              <div className="text-sm font-medium text-ink-strong">{item.title}</div>
                              <div className="text-xs text-muted">{item.subtitle}</div>
                            </div>
                            <Badge tone={item.kind === 'Exam' ? 'warning' : 'neutral'}>
                              {item.kind}
                            </Badge>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </GlassSurface>
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
