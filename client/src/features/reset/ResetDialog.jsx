import { useEffect, useMemo, useState } from 'react';
import { Warning } from '@phosphor-icons/react';
import { Button, Input, Modal, useToast } from '../../components';
import { resetApi } from '../../api/resetApi';
import { notifyDataChanged } from '../reminders/RemindersContext';
import './reset.css';

export const RESET_SCOPES = {
  exams: {
    title: 'Clear exam timetable',
    lead: 'Deletes all exams and the study plan generated from them. Subjects and syllabus stay.',
    confirmLabel: 'Clear exam timetable',
  },
  syllabus: {
    title: 'Clear syllabus',
    lead: 'Deletes syllabus topics, prerequisites and the study sessions generated from them. Subjects and exams stay.',
    confirmLabel: 'Clear syllabus',
  },
  subject: {
    title: 'Delete subject and its syllabus',
    lead: 'Deletes this subject with its exams, syllabus topics and generated sessions.',
    confirmLabel: 'Delete subject',
  },
  everything: {
    title: 'Reset everything for a fresh start',
    lead: 'Deletes all exams, syllabus topics and prerequisites, generated study sessions, revision schedule items, subjects and subject-linked progress.',
    confirmLabel: 'Reset everything',
  },
};

const LABELS = [
  ['subjects', 'subject', 'subjects'],
  ['exams', 'exam', 'exams'],
  ['topics', 'topic', 'topics'],
  ['sessions', 'study session', 'study sessions'],
  ['plans', 'study plan', 'study plans'],
  ['studyLogs', 'study-time log', 'study-time logs'],
  ['practiceLogs', 'practice log', 'practice logs'],
  ['notifications', 'reminder', 'reminders'],
  ['flashcards', 'flashcard', 'flashcards'],
  ['tests', 'mock test', 'mock tests'],
];

function describe(counts) {
  const parts = LABELS.filter(([k]) => counts?.[k] > 0).map(([k, one, many]) => `${counts[k]} ${counts[k] === 1 ? one : many}`);
  return parts.length ? `${parts.join(', ')} will be deleted.` : 'There is nothing to delete here.';
}

function downloadJson(data, name) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/**
 * Confirmation dialog for every reset option: exact counts, what is kept, optional backup, typed RESET (full reset) or a
 * tick box (the others), then a 15 second Undo toast.
 */
export function ResetDialog({ isOpen, onClose, scope, subject = null, onDone }) {
  const toast = useToast();
  const cfg = RESET_SCOPES[scope] || RESET_SCOPES.exams;
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const [includeLearning, setIncludeLearning] = useState(false);
  const [typed, setTyped] = useState('');
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [backingUp, setBackingUp] = useState(false);

  const params = useMemo(
    () => ({ scope, ...(subject ? { subjectId: subject._id } : {}), includeLearning: includeLearning ? 1 : 0 }),
    [scope, subject, includeLearning]
  );

  useEffect(() => {
    if (isOpen) {
      setTyped('');
      setAck(false);
      setIncludeLearning(false);
      setError('');
      setPreview(null);
    }
  }, [isOpen, scope, subject]);

  useEffect(() => {
    if (!isOpen) return undefined;
    let cancelled = false;
    setPreview(null);
    resetApi
      .preview(params)
      .then((p) => !cancelled && setPreview(p))
      .catch((e) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [isOpen, params]);

  const typedScope = scope === 'everything';
  const confirmed = typedScope ? typed.trim() === 'RESET' : ack;
  const nothing = preview && Object.values(preview.counts).every((n) => !n);

  const exportBackup = async () => {
    setBackingUp(true);
    try {
      const data = await resetApi.backup(params);
      downloadJson(data, `stepprep-backup-${new Date().toISOString().slice(0, 10)}.json`);
      toast.success('Backup downloaded');
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBackingUp(false);
    }
  };

  const run = async () => {
    setBusy(true);
    try {
      const res = await resetApi.apply({ ...params, confirm: typedScope ? typed.trim() : true });
      onClose();
      notifyDataChanged();
      onDone?.();
      toast.success(`${cfg.title}: done.`, {
        durationMs: 15000,
        action: {
          label: 'Undo',
          onClick: async () => {
            try {
              await resetApi.undo(res.batchId);
              toast.info('Restored');
              notifyDataChanged();
              onDone?.();
            } catch (e) {
              toast.error(e.message);
            }
          },
        },
      });
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const keepList = [
    'Your account, profile and settings',
    'Library files and notes (uploaded timetable files stay in the Library)',
    includeLearning ? null : 'Flashcards and mock test history',
  ].filter(Boolean);

  return (
    <Modal isOpen={isOpen} onClose={busy ? () => {} : onClose} title={cfg.title} wide>
      <div className="stack-4 reset-dialog">
        <p className="reset-lead">
          <Warning size={20} weight="duotone" aria-hidden="true" />
          <span>
            {cfg.lead}
            {subject ? ` Subject: ${subject.name}.` : ''}
          </span>
        </p>

        <div className="subtle-panel stack-2" aria-live="polite">
          {error ? (
            <span className="text-danger text-sm">{error}</span>
          ) : !preview ? (
            <span className="text-sm text-muted">Counting what will be deleted…</span>
          ) : (
            <strong className="reset-counts">{describe(preview.counts)}</strong>
          )}
          <span className="text-sm">This cannot be undone once the 15 second undo window has passed.</span>
        </div>

        <div className="stack-2">
          <strong className="text-sm">Kept safe</strong>
          <ul className="text-sm reset-keep">
            {keepList.map((k) => (
              <li key={k}>{k}</li>
            ))}
          </ul>
          <label className="row text-sm">
            <input type="checkbox" checked={includeLearning} onChange={(e) => setIncludeLearning(e.target.checked)} />
            <span>Also delete flashcards and test history linked to these subjects</span>
          </label>
        </div>

        <div className="row-wrap">
          <Button onClick={exportBackup} loading={backingUp}>
            Export a backup first
          </Button>
        </div>

        {typedScope ? (
          <Input label="Type RESET to confirm" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" placeholder="RESET" />
        ) : (
          <label className="row text-sm">
            <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
            <span>I understand this cannot be undone.</span>
          </label>
        )}

        <div className="tt-footer">
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="danger" onClick={run} loading={busy} disabled={!confirmed || !preview || Boolean(nothing)}>
            {cfg.confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
