import { useCallback, useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  GlassSurface,
  Modal,
  Select,
  SkeletonLines,
  Textarea,
  useToast,
} from '../components';
import { flashcardsApi } from '../api/flashcardsApi';
import { syllabusApi } from '../api/syllabusApi';

export default function FlashcardsPage() {
  const toast = useToast();
  const shouldReduceMotion = useReducedMotion();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [allCards, setAllCards] = useState([]);
  const [dueCards, setDueCards] = useState([]);
  const [topics, setTopics] = useState([]);

  const [flipped, setFlipped] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [form, setForm] = useState({ topic: '', front: '', back: '' });

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [allRes, dueRes, topicRes] = await Promise.all([
        flashcardsApi.list({ limit: 200 }),
        flashcardsApi.list({ dueOnly: 'true', limit: 100 }),
        syllabusApi.listTopics({ limit: 200 }),
      ]);
      setAllCards(allRes.flashcards || []);
      setDueCards(dueRes.flashcards || []);
      setTopics(topicRes.topics || []);
      setFlipped(false);
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.topic || !form.front.trim() || !form.back.trim()) {
      toast.error('Select a topic and enter both front and back text');
      return;
    }
    try {
      await flashcardsApi.create(form);
      toast.success('Flashcard created');
      setCreateOpen(false);
      setForm({ topic: topics[0]?._id || '', front: '', back: '' });
      await loadData();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleReview = async (cardId, quality) => {
    try {
      const res = await flashcardsApi.review(cardId, quality);
      toast.success(`Next review in ${res.flashcard.intervalDays} day(s)`);
      await loadData();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await flashcardsApi.remove(deleteTarget._id);
      toast.success('Flashcard deleted');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      toast.error(err.message);
    }
  };

  if (loading) {
    return (
      <div className="surface-panel surface-panel--dense">
        <SkeletonLines count={5} />
      </div>
    );
  }

  if (loadError) {
    return (
      <EmptyState
        title="Could not load flashcards"
        description={loadError}
        action={
          <Button variant="primary" onClick={loadData}>
            Retry
          </Button>
        }
      />
    );
  }

  const currentDue = dueCards[0] || null;

  return (
    <div className="stack-6">
      <div className="row-between">
        <div>
          <h1>Flashcards & Spaced Repetition</h1>
          <p className="text-sm text-muted" style={{ marginBottom: 0 }}>
            Review due cards attached to syllabus topics. Intervals adjust by recall rating.
          </p>
        </div>
        <Button
          variant="primary"
          disabled={topics.length === 0}
          onClick={() => {
            setForm({ topic: topics[0]?._id || '', front: '', back: '' });
            setCreateOpen(true);
          }}
        >
          New flashcard
        </Button>
      </div>

      {/* One large flashcard on glass with 300ms rotate flip */}
      <GlassSurface level="base" className="p-6 stack-4" style={{ maxWidth: '720px' }}>
        <div className="row-between">
          <h2 style={{ marginBottom: 0 }}>Due review queue</h2>
          <Badge tone={dueCards.length > 0 ? 'accent' : 'success'}>
            {dueCards.length} due now
          </Badge>
        </div>

        {!currentDue ? (
          <p className="text-sm text-muted" style={{ marginBottom: 0 }}>
            No flashcards are due right now. Add new cards or check back on their due dates.
          </p>
        ) : (
          <div className="stack-4">
            <motion.div
              key={`${currentDue._id}-${flipped ? 'back' : 'front'}`}
              initial={shouldReduceMotion ? false : { rotateX: 90, opacity: 0 }}
              animate={{ rotateX: 0, opacity: 1 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.3, ease: 'easeOut' }}
              className="subtle-panel p-6 stack-3"
              style={{ minHeight: '160px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}
            >
              <div className="row-between text-xs text-muted">
                <span>{currentDue.topic?.title || 'Topic'}</span>
                <span className="mono">Interval: {currentDue.intervalDays}d</span>
              </div>
              <div className="text-xs text-muted">{flipped ? 'ANSWER' : 'PROMPT'}</div>
              <p className="text-lg font-medium text-ink-strong" style={{ marginBottom: 0 }}>
                {flipped ? currentDue.back : currentDue.front}
              </p>
            </motion.div>

            {flipped ? (
              <div className="row-wrap">
                <Button size="sm" variant="danger" onClick={() => handleReview(currentDue._id, 1)}>
                  Again (1d)
                </Button>
                <Button size="sm" onClick={() => handleReview(currentDue._id, 2)}>
                  Hard
                </Button>
                <Button size="sm" variant="primary" onClick={() => handleReview(currentDue._id, 3)}>
                  Good
                </Button>
                <Button size="sm" onClick={() => handleReview(currentDue._id, 4)}>
                  Easy
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setFlipped(false)}>
                  Flip back
                </Button>
              </div>
            ) : (
              <div>
                <Button variant="primary" onClick={() => setFlipped(true)}>
                  Show answer
                </Button>
              </div>
            )}
          </div>
        )}
      </GlassSurface>

      <GlassSurface level="dense" className="p-5 stack-3">
        <h2>All flashcards ({allCards.length})</h2>
        {allCards.length === 0 ? (
          <EmptyState
            title="No flashcards yet"
            description="Create flashcards on your syllabus topics to build a spaced-repetition deck."
          />
        ) : (
          <ul className="divider-list text-sm">
            {allCards.map((card) => (
              <li key={card._id} className="row-between">
                <div>
                  <div className="font-medium">{card.front}</div>
                  <div className="text-xs text-muted">
                    {card.topic?.title} | Next due: <span className="mono">{String(card.dueDate).slice(0, 10)}</span>
                  </div>
                </div>
                <Button size="sm" variant="danger" onClick={() => setDeleteTarget(card)}>
                  Delete
                </Button>
              </li>
            ))}
          </ul>
        )}
      </GlassSurface>

      <Modal isOpen={createOpen} onClose={() => setCreateOpen(false)} title="New flashcard">
        <form onSubmit={handleCreate} className="stack-4">
          <Select
            label="Topic"
            value={form.topic}
            onChange={(e) => setForm((p) => ({ ...p, topic: e.target.value }))}
            options={topics.map((t) => ({
              value: t._id,
              label: `${t.title} (${t.subject?.name || ''})`,
            }))}
          />
          <Textarea
            label="Front (prompt or question)"
            value={form.front}
            onChange={(e) => setForm((p) => ({ ...p, front: e.target.value }))}
          />
          <Textarea
            label="Back (answer or formula)"
            value={form.back}
            onChange={(e) => setForm((p) => ({ ...p, back: e.target.value }))}
          />
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <Button onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">
              Create flashcard
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete flashcard"
        message={`Delete flashcard "${deleteTarget?.front}"?`}
        confirmLabel="Delete"
        danger
      />
    </div>
  );
}
