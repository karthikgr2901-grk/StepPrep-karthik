import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowClockwise, ArrowCounterClockwise, Camera, FilePdf, UploadSimple, Warning } from '@phosphor-icons/react';
import { Button, Input, Modal, Select, useToast } from '../../components';
import { timetableApi } from '../../api/timetableApi';

const loadLocalReader = () => import('./local');
// Server failures where reading on the student's own device is worth trying (never for login, size or type errors).
const canReadOnDevice = (err, file) =>
  /pdf|image/i.test(file?.type || '') || /\.(pdf|jpe?g|png|webp)$/i.test(file?.name || '')
    ? !err || err.status === 0 || err.status >= 500 || ['timeout', 'NO_RESPONSE', 'READ_FAILED', 'OCR_FAILED', 'TIMEOUT', 'BAD_MODEL_OUTPUT'].includes(err.code)
    : false;

function explainError(err) {
  const s = err?.status;
  if (s === 401) return { message: 'Your login expired. Sign in again, then upload the file again.', login: true };
  if (s === 413 || err?.code === 'FILE_TOO_LARGE') return { message: 'That file is too large. The maximum size is 15 MB.' };
  if (s === 415 || err?.code === 'UNSUPPORTED_FILE') return { message: err.message || 'That file type is not supported. Use a PDF, photo, screenshot or DOCX.' };
  if (s === 0 || err?.code === 'NO_RESPONSE') return { message: "The server didn't respond. Check your connection, or read the file on this device." };
  if (err?.code === 'timeout' || err?.code === 'TIMEOUT' || s === 504) return { message: "The server didn't respond in time." };
  if (s >= 500) return { message: `The server had a problem reading this file${err?.code ? ` (${err.code})` : ''}.` };
  return { message: err?.message || 'Something went wrong while reading the file.' };
}
import {
  durationFrom,
  endFrom,
  findClashes,
  isValidDate,
  makeTitle,
  matchSubject,
  renderEdited,
  swapAmbiguous,
  validateRow,
} from './timetableUtils';
import './timetable.css';

const ACCEPT = '.pdf,.jpg,.jpeg,.png,.webp,.heic,.heif,.docx,application/pdf,image/*';
const OK_EXT = ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'heic', 'heif', 'docx'];
const MAX_BYTES = 15 * 1024 * 1024;
const TYPES = [
  { value: 'unit test', label: 'Unit test' },
  { value: 'midterm', label: 'Midterm' },
  { value: 'final', label: 'Final' },
  { value: 'entrance', label: 'Entrance' },
];
const PHASES = ['uploading', 'preparing', 'reading', 'finding'];
const PHASE_LABEL = {
  uploading: 'Uploading…',
  preparing: 'Preparing pages…',
  reading: 'Reading timetable…',
  finding: 'Finding exams…',
};
const EMPTY_CROP = { top: 0, left: 0, right: 0, bottom: 0 };
let seq = 0;
const nid = (p) => `${p}${(seq += 1)}`;
const PAGE_SIZE = 25;

/** Server row -> editable review row. Times come from the timetable; only a truly missing time is filled in (and flagged). */
const codeKey = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const codeMatches = (code, subjects) => {
  const k = codeKey(code);
  return Boolean(k) && subjects.some((s) => codeKey(s.code) === k);
};

function buildRow(r, src, subjects, grouped) {
  const needsDate = !r.date;
  const hasTime = Boolean(r.startTime);
  const start = r.startTime || '09:00';
  const duration = hasTime ? r.durationMin || (r.endTime ? durationFrom(r.startTime, r.endTime) : null) || 180 : 180;
  return {
    id: nid('r'),
    src,
    page: r.page || 1,
    selected: !grouped && !needsDate && Boolean(r.subjectName),
    verify: r.confidence < 0.7 || !r.subjectName || needsDate || Boolean(r.weekdayMismatch),
    needsDate,
    group: r.group || '',
    subjectName: r.subjectName || '',
    subjectCode: r.subjectCode || '',
    subjectId: matchSubject(r.subjectName, r.subjectCode, subjects),
    codeMatched: codeMatches(r.subjectCode, subjects),
    weekdayMismatch: Boolean(r.weekdayMismatch),
    date: r.date || '',
    dateAmbiguous: r.dateAmbiguous,
    dateNumeric: r.dateNumeric,
    startTime: start,
    endTime: r.endTime || endFrom(start, duration),
    durationMin: duration,
    timeSource: hasTime ? r.timeSource || 'document' : 'assumed',
    type: r.type || 'final',
    maxMarks: r.maxMarks || '',
    targetMarks: '',
  };
}

const byWhen = (a, b) => `${a.date || '9999'} ${a.startTime}`.localeCompare(`${b.date || '9999'} ${b.startTime}`);

function extOf(name) {
  const m = String(name).toLowerCase().match(/\.([a-z0-9]+)$/);
  return m ? m[1] : '';
}

function fileError(file) {
  if (!OK_EXT.includes(extOf(file.name))) return 'Use a PDF, photo, screenshot or DOCX file';
  if (file.size > MAX_BYTES) return 'File too large (max 15 MB)';
  if (!file.size) return 'This file is empty';
  return '';
}

function EntryPreview({ entry }) {
  const holder = useRef(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let cancelled = false;
    setError('');
    if (!entry.editable) return undefined;
    renderEdited(entry.file, entry.rotation, entry.crop, { maxDim: 900, preview: true })
      .then((canvas) => {
        if (cancelled || !holder.current) return;
        holder.current.replaceChildren(canvas);
      })
      .catch((e) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [entry.file, entry.rotation, entry.crop, entry.editable]);

  if (!entry.editable) {
    return (
      <div className="tt-preview" style={{ textAlign: 'center' }}>
        <div>
          <FilePdf size={56} weight="duotone" aria-hidden="true" />
          <p className="text-sm" style={{ margin: '6px 0 0' }}>
            {entry.file.name}
          </p>
          <p className="text-xs text-muted" style={{ margin: 0 }}>
            {extOf(entry.file.name) === 'pdf' ? 'PDF files are read as they are.' : 'Preview is not available for this format.'}
          </p>
        </div>
      </div>
    );
  }
  return (
    <div className="tt-preview" role="img" aria-label={`Preview of ${entry.file.name}`}>
      <div ref={holder} style={{ display: 'contents' }} />
      {error && <p className="text-danger text-sm">{error}</p>}
    </div>
  );
}

export function TimetableWizard({ isOpen, onClose, subjects, onImported, onAddManually }) {
  const toast = useToast();
  const fileInput = useRef(null);
  const cameraInput = useRef(null);
  const [step, setStep] = useState(1);
  const [entries, setEntries] = useState([]);
  const [activeId, setActiveId] = useState('');
  const [dragOver, setDragOver] = useState(false);

  const [progress, setProgress] = useState({ pct: 0, label: '' });
  const [readError, setReadError] = useState(null); // { message, code, retriable, noRows, rawText }
  const [phase, setPhase] = useState('uploading');
  const [groupFilter, setGroupFilter] = useState('');
  const [readNote, setReadNote] = useState('');
  const [srcInfo, setSrcInfo] = useState([]); // per uploaded file: { src, pages, expected, found }
  const [showSource, setShowSource] = useState(false);
  const [sourceIdx, setSourceIdx] = useState(0);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [rescanning, setRescanning] = useState(false);
  const [rescanPage, setRescanPage] = useState(1);
  const abortRef = useRef(null);
  const jobRef = useRef(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const phaseTimers = useRef([]);
  const [rows, setRows] = useState([]);
  const [fileIds, setFileIds] = useState([]);
  const [dateOrder, setDateOrder] = useState('DMY');
  const [hasAmbiguous, setHasAmbiguous] = useState(false);
  const [filter, setFilter] = useState('');
  const [onlyMine, setOnlyMine] = useState(false);
  const [slowRead, setSlowRead] = useState(false);
  useEffect(() => {
    setSlowRead(false);
    if (step !== 2) return undefined;
    const t = setTimeout(() => setSlowRead(true), 20000);
    return () => clearTimeout(t);
  }, [step]);
  const [showErrors, setShowErrors] = useState(false);
  const [importing, setImporting] = useState(false);
  const runRef = useRef(0);
  const prevStep = useRef(1);

  useEffect(
    () => () => {
      abortRef.current?.abort();
      phaseTimers.current.forEach(clearTimeout);
    },
    []
  );

  const reset = useCallback(() => {
    runRef.current += 1;
    abortRef.current?.abort();
    phaseTimers.current.forEach(clearTimeout);
    setGroupFilter('');
    setReadNote('');
    setStep(1);
    setEntries([]);
    setActiveId('');
    setRows([]);
    setFileIds([]);
    setReadError(null);
    setFilter('');
    setShowErrors(false);
    setHasAmbiguous(false);
  }, []);

  useEffect(() => {
    if (isOpen) reset();
  }, [isOpen, reset]);

  const active = entries.find((e) => e.id === activeId) || entries[0];

  const addFiles = (list) => {
    const incoming = [];
    for (const file of Array.from(list || [])) {
      const err = fileError(file);
      if (err) {
        toast.error(`${file.name}: ${err}`);
        continue;
      }
      const ext = extOf(file.name);
      incoming.push({
        id: nid('e'),
        file,
        rotation: 0,
        crop: EMPTY_CROP,
        editable: ext !== 'pdf' && ext !== 'heic',
      });
    }
    if (!incoming.length) return;
    setEntries((prev) => [...prev, ...incoming]);
    setActiveId((cur) => cur || incoming[0].id);
  };

  const patchActive = (patch) => setEntries((prev) => prev.map((e) => (e.id === active.id ? { ...e, ...patch } : e)));

  // ---------- Step 2: read the timetable ----------
  const cancelReading = () => {
    runRef.current += 1;
    abortRef.current?.abort();
    if (jobRef.current) timetableApi.cancelJob(jobRef.current); // stop the server job and remove the file
    jobRef.current = null;
    phaseTimers.current.forEach(clearTimeout);
    setReadError(null);
    setStep(1);
  };

  const readFiles = useCallback(async (forceDevice = false) => {
    runRef.current += 1;
    const run = runRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    phaseTimers.current.forEach(clearTimeout);
    setStep(2);
    setReadError(null);
    setPhase('uploading');
    setProgress({ pct: 0, label: 'Uploading…' });
    // Stages follow what the server REPORTS (job stage), never timers.
    const STAGE_TO_PHASE = { queued: 'preparing', saved: 'preparing', rendering: 'preparing', reading: 'reading', validating: 'finding', done: 'finding' };
    const collected = [];
    const ids = [];
    const notes = [];
    const infos = [];
    let ambiguous = false;
    let order = 'DMY';
    let lastError = null;
    let sawNoRows = false;
    let rawText = '';
    for (let i = 0; i < entries.length; i += 1) {
      const entry = entries[i];
      try {
        let file = entry.file;
        const edited = entry.rotation !== 0 || Object.values(entry.crop).some((v) => v > 0);
        if (entry.editable && edited) file = await renderEdited(entry.file, entry.rotation, entry.crop);
        const deviceRead = async (reason) => {
          setPhase('reading');
          const { readOnDevice } = await loadLocalReader();
          const out = await readOnDevice(file, {
            signal: controller.signal,
            dateOrder: order,
            today: new Date().toISOString().slice(0, 10),
            onProgress: ({ page, pages, found }) => {
              if (runRef.current !== run) return;
              setProgress({ pct: 100, label: `Reading page ${page} of ${pages} on your device… ${found} exam${found === 1 ? '' : 's'} found${reason ? '' : ''}` });
            },
          });
          return out;
        };
        let res;
        if (forceDevice) {
          res = await deviceRead('');
        } else {
          try {
            res = await timetableApi.parse(
              file,
              (pct) => {
                if (runRef.current !== run) return;
                setProgress({ pct, label: 'Uploading…' });
                if (pct >= 100) setPhase('preparing');
              },
              controller.signal,
              {
                onJob: (id) => {
                  jobRef.current = id;
                },
                onStatus: ({ stage, pagesDone, pagesTotal, found, waking }) => {
                  if (runRef.current !== run) return;
                  if (waking) {
                    setProgress({ pct: 100, label: `Waking up the server… attempt ${waking.attempt} of ${waking.max}` });
                    return;
                  }
                  if (stage) setPhase(STAGE_TO_PHASE[stage] || 'preparing');
                  const f = collected.length + (found || 0);
                  if (pagesTotal) setProgress({ pct: 100, label: `Page ${Math.min((pagesDone || 0) + 1, pagesTotal)} of ${pagesTotal} · ${f} exam${f === 1 ? '' : 's'} found` });
                },
              }
            );
          } catch (serverErr) {
            if (runRef.current !== run || serverErr?.code === 'ERR_CANCELED') throw serverErr;
            if (serverErr?.fileId) ids.push(serverErr.fileId);
            if (!canReadOnDevice(serverErr, file)) throw serverErr;
            // The server failed or timed out: read it on this device instead of leaving the student waiting.
            notes.push('The server could not read this file, so it was read on your device. Please double-check the rows.');
            res = await deviceRead('server');
          }
        }
        jobRef.current = null;
        if (runRef.current !== run) return;
        if (res.fileId) ids.push(res.fileId);
        order = res.dateOrder || order;
        if (res.warning) notes.push(res.warning);
        if (res.status === 'no_rows') {
          sawNoRows = true;
          rawText += `${res.rawText || ''}\n`;
        }
        infos.push({ src: i, pages: res.pages || 1, expected: res.expected || res.rows.length, found: res.rows.length });
        for (const r of res.rows) {
          if (r.dateAmbiguous) ambiguous = true;
          collected.push({ ...r, __src: i });
        }
      } catch (err) {
        if (runRef.current !== run) return;
        lastError = err;
      }
    }
    phaseTimers.current.forEach(clearTimeout);
    if (runRef.current !== run) return;
    if (ids.length) setFileIds(ids);
    if (!collected.length) {
      if (lastError) {
        const ex = explainError(lastError);
        setReadError({
          message: ex.message,
          login: ex.login,
          code: lastError.code,
          canDevice: canReadOnDevice(lastError, entries[entries.length - 1]?.file),
          retriable: !ex.login,
        });
      } else {
        // Reading worked but nothing looked like an exam row.
        setFileIds(ids);
        setReadError({ noRows: true, message: 'We read the file but couldn’t find exam rows.', rawText: rawText.trim() });
      }
      return;
    }
    if (lastError) toast.warning(`One file could not be read: ${lastError.message}`);
    setReadNote(notes[0] || '');
    setDateOrder(order);
    setHasAmbiguous(ambiguous);
    setFileIds(ids);
    const grouped = new Set(collected.map((r) => r.group).filter(Boolean)).size > 1;
    setSrcInfo(infos);
    setGroupFilter('');
    const built = collected.map((r) => buildRow(r, r.__src, subjects, grouped)).sort(byWhen);
    // A big mixed-branch table: when some codes match the student's own subjects, tick only those.
    if (built.some((r) => r.codeMatched)) built.forEach((r) => { r.selected = r.codeMatched && !r.needsDate; });
    setOnlyMine(false);
    setRows(built);
    setStep(3);
  }, [entries, subjects, toast]);

  const applyPaste = async () => {
    const { parsePastedTable } = await loadLocalReader();
    const parsed = parsePastedTable(pasteText, { dateOrder });
    if (!parsed.length) {
      toast.warning('No exam rows found in that text. Use one row per line: date, time, code, subject name.');
      return;
    }
    const grouped = false;
    const built = parsed.map((r) => buildRow(r, 0, subjects, grouped));
    if (built.some((r) => r.codeMatched)) built.forEach((r) => { r.selected = r.codeMatched && !r.needsDate; });
    setRows((prev) => [...prev, ...built].sort(byWhen));
    setReadError(null);
    setPasteOpen(false);
    setPasteText('');
    setStep(3);
  };

  const pastePanel = (
    <div className="subtle-panel stack-2" style={{ textAlign: 'left', width: '100%' }}>
      <label className="text-sm" htmlFor="tt-paste">
        Paste rows copied from the timetable: date, time, subject code, subject name (one per line; tabs, commas or spaces both work).
      </label>
      <textarea
        id="tt-paste"
        className="sp-input"
        rows={6}
        placeholder={'21.12.2026  2:00 PM to 4:00 PM  BDRSA501  Design of Reinforced Concrete Structures'}
        value={pasteText}
        onChange={(e) => setPasteText(e.target.value)}
      />
      <div className="row-wrap">
        <Button variant="primary" size="sm" onClick={applyPaste} disabled={!pasteText.trim()}>
          Add these rows
        </Button>
      </div>
    </div>
  );

  const enterManually = () => {
    // Open the editable table empty, keeping the uploaded file so it is filed in the Library after import.
    setRows([]);
    addBlankRow();
    setReadError(null);
    setReadNote('');
    setStep(3);
  };

  // ---------- Step 3 helpers ----------
  const updateRow = (id, patch) => setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  // Start, end and duration stay linked; a time the student edits is theirs, so it loses the 'assumed' flag.
  const updateTime = (id, field, value) =>
    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        const next = { ...r, [field]: value, timeSource: 'edited' };
        if (field === 'startTime') next.endTime = endFrom(value, next.durationMin);
        if (field === 'endTime') {
          const d = durationFrom(next.startTime, value);
          if (d) next.durationMin = d;
        }
        if (field === 'durationMin') next.endTime = endFrom(next.startTime, value);
        return next;
      })
    );
  const clashes = useMemo(() => findClashes(rows), [rows]);
  const selectedRows = rows.filter((r) => r.selected);
  const groups = useMemo(() => [...new Set(rows.map((r) => r.group).filter(Boolean))], [rows]);
  const visibleRows = rows.filter((r) => {
    if (groupFilter && r.group !== groupFilter) return false;
    if (onlyMine && !(r.codeMatched || r.subjectId)) return false;
    const q = filter.trim().toLowerCase();
    return !q || `${r.subjectName} ${r.subjectCode} ${r.date}`.toLowerCase().includes(q);
  });
  const matchedCount = rows.filter((r) => r.codeMatched || r.subjectId).length;
  const mostlyClashing = selectedRows.length >= 6 && clashes.size / selectedRows.length > 0.5;
  const sourceFile = entries[sourceIdx]?.file || entries[0]?.file || null;
  const sourceUrl = useMemo(() => (showSource && sourceFile ? URL.createObjectURL(sourceFile) : ''), [showSource, sourceFile]);
  useEffect(() => () => sourceUrl && URL.revokeObjectURL(sourceUrl), [sourceUrl]);
  useEffect(() => setLimit(PAGE_SIZE), [filter, groupFilter, onlyMine]);
  const totalPages = srcInfo.reduce((n, s) => n + s.pages, 0);
  const expectedTotal = srcInfo.reduce((n, s) => n + (s.expected || 0), 0);

  // Re-read one page of one file at higher resolution with a stricter prompt; its rows are replaced, other rows are kept.
  const rescan = async () => {
    const entry = entries[sourceIdx] || entries[0];
    if (!entry) return;
    setRescanning(true);
    try {
      let file = entry.file;
      const edited = entry.rotation !== 0 || Object.values(entry.crop).some((v) => v > 0);
      if (entry.editable && edited) file = await renderEdited(entry.file, entry.rotation, entry.crop);
      const res = await timetableApi.parse(file, null, undefined, { rescan: true, page: rescanPage });
      const srcIndex = entries.indexOf(entry);
      const grouped = new Set(res.rows.map((r) => r.group).filter(Boolean)).size > 1;
      const fresh = res.rows.map((r) => buildRow({ ...r, page: rescanPage }, srcIndex, subjects, grouped));
      setRows((prev) => [...prev.filter((r) => !(r.src === srcIndex && r.page === rescanPage)), ...fresh].sort(byWhen));
      toast.success(`Re-scanned page ${rescanPage}: ${res.rows.length} exam${res.rows.length === 1 ? '' : 's'} found.`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setRescanning(false);
    }
  };

  const rowErrors = useMemo(() => Object.fromEntries(rows.map((r) => [r.id, validateRow(r)])), [rows]);
  const selectedWithErrors = selectedRows.filter((r) => Object.keys(rowErrors[r.id] || {}).length > 0);
  const newSubjectNames = useMemo(() => {
    const set = new Map();
    selectedRows.forEach((r) => {
      if (!r.subjectId && r.subjectName.trim()) set.set(r.subjectName.trim().toLowerCase(), r.subjectName.trim());
    });
    return [...set.values()];
  }, [selectedRows]);

  const addBlankRow = () => {
    setRows((prev) => [
      ...prev,
      {
        id: nid('r'),
        selected: true,
        verify: false,
        needsDate: true,
        group: '',
        subjectName: '',
        subjectCode: '',
        subjectId: '',
        date: '',
        dateAmbiguous: false,
        dateNumeric: null,
        startTime: '09:00',
        endTime: '12:00',
        timeSource: 'edited',
        durationMin: 180,
        type: 'final',
        maxMarks: '',
        targetMarks: '',
        src: 0,
        page: 0,
      },
    ]);
  };

  const goConfirm = () => {
    if (selectedRows.length === 0) {
      toast.error('Select at least one exam to import');
      return;
    }
    if (selectedWithErrors.length) {
      setShowErrors(true);
      toast.error('Fix the highlighted rows before importing');
      return;
    }
    setStep(4);
  };

  const runImport = async () => {
    setImporting(true);
    try {
      const payload = selectedRows.map((r) => {
        const existing = subjects.find((s) => s._id === r.subjectId);
        const name = existing ? existing.name : r.subjectName.trim();
        return {
          ...(r.subjectId ? { subjectId: r.subjectId } : { newSubject: { name, code: r.subjectCode.trim() } }),
          title: makeTitle(r, name),
          type: r.type,
          date: r.date,
          startTime: r.startTime,
          durationMin: Number(r.durationMin),
          ...(r.maxMarks !== '' ? { maxMarks: Number(r.maxMarks) } : {}),
          ...(r.targetMarks !== '' ? { targetMarks: Number(r.targetMarks) } : {}),
        };
      });
      const res = await timetableApi.importRows({ rows: payload, fileIds });
      const skippedMsg = res.skipped ? ` ${res.skipped} duplicate${res.skipped > 1 ? 's were' : ' was'} skipped.` : '';
      toast.success(`Imported ${res.imported} exam${res.imported === 1 ? '' : 's'}.${skippedMsg}`, {
        durationMs: 10000,
        action: {
          label: 'Undo',
          onClick: async () => {
            try {
              await timetableApi.undo({ examIds: res.createdExamIds, subjectIds: res.createdSubjectIds });
              toast.info('Import undone');
              onImported?.();
            } catch (err) {
              toast.error(err.message);
            }
          },
        },
      });
      onClose();
      onImported?.();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setImporting(false);
    }
  };

  const stepLabels = ['Upload', 'Reading', 'Review and edit', 'Confirm'];
  const stepDir = step >= prevStep.current ? 'fwd' : 'back';
  useEffect(() => {
    prevStep.current = step;
  }, [step]);

  return (
    <Modal isOpen={isOpen} onClose={importing ? () => {} : onClose} title="Upload timetable" xwide>
      <div className="stack-4">
        <ol className="tt-steps" aria-label="Progress" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {stepLabels.map((label, i) => (
            <li
              key={label}
              aria-current={step === i + 1 ? 'step' : undefined}
              className={`tt-step ${step === i + 1 ? 'tt-step--active' : step > i + 1 ? 'tt-step--done' : ''}`}
            >
              {i + 1}. {label}
            </li>
          ))}
        </ol>

        <div key={step} className={`tt-stage tt-stage--${stepDir}`}>
        {step === 1 && (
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
              <p style={{ margin: '6px 0' }}>Drop your timetable here (PDF, photo, screenshot or DOCX, up to 15 MB each)</p>
              <div className="row-wrap" style={{ justifyContent: 'center' }}>
                <Button variant="primary" onClick={() => fileInput.current?.click()}>
                  Choose files
                </Button>
                <Button onClick={() => cameraInput.current?.click()}>
                  <Camera size={16} aria-hidden="true" /> Take photo
                </Button>
              </div>
              <input
                ref={fileInput}
                type="file"
                accept={ACCEPT}
                multiple
                hidden
                onChange={(e) => {
                  addFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              <input
                ref={cameraInput}
                type="file"
                accept="image/*"
                capture="environment"
                hidden
                onChange={(e) => {
                  addFiles(e.target.files);
                  e.target.value = '';
                }}
              />
            </div>

            {entries.length > 0 && active && (
              <div className="stack-3">
                <div className="tt-thumbs" role="group" aria-label="Uploaded pages">
                  {entries.map((e, i) => (
                    <div key={e.id} className="row" style={{ gap: 4 }}>
                      <button
                        type="button"
                        aria-pressed={e.id === active.id}
                        className="sp-chip-btn"
                        onClick={() => setActiveId(e.id)}
                      >
                        {i + 1}. {e.file.name.length > 22 ? `${e.file.name.slice(0, 20)}…` : e.file.name}
                      </button>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Remove ${e.file.name}`}
                        onClick={() => {
                          setEntries((prev) => prev.filter((x) => x.id !== e.id));
                          if (activeId === e.id) setActiveId('');
                        }}
                      >
                        Remove
                      </Button>
                    </div>
                  ))}
                </div>
                <EntryPreview entry={active} />
                {active.editable && (
                  <div className="stack-3">
                    <div className="row-wrap">
                      <Button size="sm" onClick={() => patchActive({ rotation: (active.rotation + 270) % 360 })}>
                        <ArrowCounterClockwise size={16} aria-hidden="true" /> Rotate left
                      </Button>
                      <Button size="sm" onClick={() => patchActive({ rotation: (active.rotation + 90) % 360 })}>
                        <ArrowClockwise size={16} aria-hidden="true" /> Rotate right
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => patchActive({ rotation: 0, crop: EMPTY_CROP })}>
                        Reset
                      </Button>
                    </div>
                    <div className="tt-crop" aria-label="Crop">
                      {['top', 'bottom', 'left', 'right'].map((side) => (
                        <label key={side}>
                          Crop {side}: {active.crop[side]}%
                          <input
                            type="range"
                            min={0}
                            max={45}
                            value={active.crop[side]}
                            onChange={(e) => patchActive({ crop: { ...active.crop, [side]: Number(e.target.value) } })}
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="tt-footer">
              <Button onClick={onClose}>Cancel</Button>
              <Button variant="primary" onClick={() => readFiles()} disabled={entries.length === 0}>
                Read timetable
              </Button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="tt-reading" aria-live="polite">
            {!readError ? (
              <>
                <h3 style={{ margin: 0 }}>{PHASE_LABEL[phase]}</h3>
                <ol className="tt-phases" aria-label="Reading progress">
                  {PHASES.map((p, i) => (
                    <li key={p} className={`tt-phase ${PHASES.indexOf(phase) > i ? 'tt-phase--done' : ''} ${phase === p ? 'tt-phase--active' : ''}`}>
                      {PHASE_LABEL[p].replace('…', '')}
                    </li>
                  ))}
                </ol>
                <div
                  className="lib-progress"
                  role="progressbar"
                  aria-label="Progress"
                  aria-valuenow={phase === 'uploading' ? progress.pct : 100}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <span className={phase === 'uploading' ? '' : 'tt-progress--busy'} style={{ width: phase === 'uploading' ? `${progress.pct}%` : '100%' }} />
                </div>
                {progress.label && progress.label !== 'Uploading…' && (
                  <p className="text-sm" style={{ margin: 0 }} role="status">
                    {progress.label}
                  </p>
                )}
                {slowRead && (
                  <p className="text-sm text-muted" style={{ margin: 0 }}>
                    Long or scanned timetables can take a minute or two. Every page is read.
                  </p>
                )}
                <Button onClick={cancelReading}>Cancel</Button>
              </>
            ) : (
              <div className="tt-error" role="alert">
                <span className="tt-error__icon">
                  <Warning size={36} weight="duotone" aria-hidden="true" />
                </span>
                <h3 style={{ margin: 0 }}>{readError.noRows ? 'We read the file but couldn’t find exam rows' : 'We couldn’t read that timetable'}</h3>
                <p className="text-sm" style={{ margin: 0, maxWidth: 440 }}>
                  {readError.noRows
                    ? 'The file opened fine, but nothing in it looked like an exam date. Try a clearer photo or a different file, or add the rows yourself.'
                    : readError.message}
                </p>
                <div className="row-wrap" style={{ justifyContent: 'center' }}>
                  {readError.login && (
                    <Button variant="primary" onClick={() => window.location.assign('/login')}>
                      Sign in again
                    </Button>
                  )}
                  {!readError.noRows && !readError.login && readError.retriable && (
                    <Button variant="primary" onClick={() => readFiles()}>
                      Try again
                    </Button>
                  )}
                  {!readError.login && (readError.canDevice || readError.noRows) && (
                    <Button onClick={() => readFiles(true)}>Read it on this device</Button>
                  )}
                  <Button onClick={enterManually}>Add exams manually</Button>
                  <Button onClick={() => setPasteOpen((v) => !v)} aria-expanded={pasteOpen}>
                    Paste a table
                  </Button>
                  <Button
                    onClick={() => {
                      setReadError(null);
                      setStep(1);
                    }}
                  >
                    Try another file
                  </Button>
                </div>
                {pasteOpen && pastePanel}
                {readError.noRows && (
                  <details className="tt-raw">
                    <summary>Show what we read</summary>
                    <pre>{readError.rawText || '(No text could be read from this file.)'}</pre>
                  </details>
                )}
              </div>
            )}
          </div>
        )}

        {step === 3 && (
          <div className="stack-3 tt-review-wrap">
            <div className="row-between">
              <strong aria-live="polite">
                {rows.length} detected · {selectedRows.length} selected
              </strong>
              <div className="row-wrap">
                <Button size="sm" onClick={() => setRows((p) => p.map((r) => ({ ...r, selected: true })))}>
                  Select all
                </Button>
                <Button size="sm" onClick={() => setRows((p) => p.map((r) => ({ ...r, selected: false })))}>
                  Select none
                </Button>
                {matchedCount > 0 && (
                  <Button size="sm" aria-pressed={onlyMine} onClick={() => setOnlyMine((v) => !v)}>
                    {onlyMine ? 'Show all subjects' : 'Show only subjects I added'}
                  </Button>
                )}
                <Button size="sm" onClick={addBlankRow}>
                  Add missing row
                </Button>
                <Button size="sm" aria-expanded={pasteOpen} onClick={() => setPasteOpen((v) => !v)}>
                  Paste a table
                </Button>
                <Button size="sm" aria-pressed={showSource} onClick={() => setShowSource((v) => !v)}>
                  {showSource ? 'Hide what we read' : 'Show what we read'}
                </Button>
              </div>
            </div>

            <div className={`subtle-panel row-wrap text-sm ${expectedTotal > rows.length ? 'tt-banner--warn' : ''}`} role="status">
              <span>
                Detected {rows.length} exam{rows.length === 1 ? '' : 's'}
                {totalPages > 1 ? ` from ${totalPages} pages` : ''}
                {expectedTotal > rows.length ? ` (the page layout suggests about ${expectedTotal})` : ''}. Does your timetable have more?
              </span>
              {totalPages > 1 && (
                <select className="sp-select" style={{ width: 'auto' }} aria-label="Page to re-scan" value={rescanPage} onChange={(e) => setRescanPage(Number(e.target.value))}>
                  {Array.from({ length: Math.min(totalPages, 30) }, (_, i) => (
                    <option key={i + 1} value={i + 1}>
                      Page {i + 1}
                    </option>
                  ))}
                </select>
              )}
              <Button size="sm" onClick={rescan} loading={rescanning}>
                Re-scan {totalPages > 1 ? `page ${rescanPage}` : 'this page'} more carefully
              </Button>
            </div>

            {hasAmbiguous && (
              <div className="subtle-panel row-wrap text-sm" role="status">
                <span>Some dates could be read two ways. Which format does your timetable use?</span>
                <select
                  className="sp-select"
                  style={{ width: 'auto' }}
                  aria-label="Date format"
                  value={dateOrder}
                  onChange={(e) => {
                    setDateOrder(e.target.value);
                    setRows((prev) => swapAmbiguous(prev, e.target.value));
                  }}
                >
                  <option value="DMY">Day / Month / Year</option>
                  <option value="MDY">Month / Day / Year</option>
                </select>
              </div>
            )}

            {pasteOpen && pastePanel}

            {readNote && (
              <div className="subtle-panel text-sm" role="status">
                {readNote}
              </div>
            )}

            {rows.length >= 12 && (
              <div className="subtle-panel text-sm" role="status">
                This timetable lists {rows.length} subjects. Select the ones you take.
                {matchedCount > 0 && ` ${matchedCount} match${matchedCount === 1 ? 'es' : ''} subjects already in your account and ${matchedCount === 1 ? 'is' : 'are'} ticked.`}
              </div>
            )}

            {groups.length > 0 && (
              <div className="subtle-panel row-wrap text-sm" role="group" aria-label="Select your branch or section">
                <strong>Select your branch / section:</strong>
                <select className="sp-select" style={{ width: 'auto' }} aria-label="Filter by branch or section" value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)}>
                  <option value="">All groups (nothing selected yet)</option>
                  {groups.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={!groupFilter}
                  onClick={() => setRows((p) => p.map((r) => ({ ...r, selected: r.group === groupFilter && !!r.date })))}
                >
                  Select only this group
                </Button>
              </div>
            )}

            {mostlyClashing && (
              <div className="subtle-panel row-wrap text-sm" role="status">
                <span>Many selected subjects share the same time slots. That usually means branches or electives: tick only the subjects you take.</span>
                <Button size="sm" onClick={() => setRows((p) => p.map((r) => ({ ...r, selected: false })))}>
                  Deselect all
                </Button>
              </div>
            )}

            <Input aria-label="Search detected rows" placeholder="Search subject, code or date" value={filter} onChange={(e) => setFilter(e.target.value)} />

            <div className={`tt-review ${showSource ? 'tt-review--split' : ''}`}>
              {showSource && (
                <div className="tt-source" aria-label="Your uploaded timetable">
                  {entries.length > 1 && (
                    <select className="sp-select" aria-label="Uploaded file" value={sourceIdx} onChange={(e) => setSourceIdx(Number(e.target.value))}>
                      {entries.map((e, i) => (
                        <option key={e.id} value={i}>
                          {e.file.name}
                        </option>
                      ))}
                    </select>
                  )}
                  {sourceUrl && extOf(sourceFile.name) === 'pdf' && <iframe title="Source timetable" src={sourceUrl} />}
                  {sourceUrl && extOf(sourceFile.name) !== 'pdf' && extOf(sourceFile.name) !== 'docx' && <img src={sourceUrl} alt="Source timetable" />}
                  {sourceUrl && extOf(sourceFile.name) === 'docx' && <p className="text-sm text-muted">Word files cannot be previewed here.</p>}
                </div>
              )}
              <div className="tt-list" role="list">
                {visibleRows.length === 0 && <p className="text-sm text-muted">No rows match your search.</p>}
                {visibleRows.slice(0, limit).map((r) => {
                  const errs = rowErrors[r.id] || {};
                  const hasErr = r.selected && showErrors && Object.keys(errs).length > 0;
                  const show = (key) => (r.selected && showErrors ? errs[key] : '');
                  const clashCount = clashes.get(r.id) || 0;
                  return (
                    <div
                      key={r.id}
                      role="listitem"
                      className={`tt-row ${r.selected ? '' : 'tt-row--off'} ${r.verify && r.selected ? 'tt-row--verify' : ''} ${hasErr ? 'tt-row--error' : ''}`}
                    >
                      <div className="tt-row__top">
                        <input
                          type="checkbox"
                          aria-label={`Include ${r.subjectName || 'this row'}`}
                          checked={r.selected}
                          onChange={(e) => updateRow(r.id, { selected: e.target.checked })}
                          style={{ width: 20, height: 20, marginBottom: 8 }}
                        />
                        <Input label="Subject" value={r.subjectName} error={show('subject')} onChange={(e) => updateRow(r.id, { subjectName: e.target.value })} />
                        <Input label="Code" value={r.subjectCode} onChange={(e) => updateRow(r.id, { subjectCode: e.target.value })} />
                        <Select
                          label="Subject match"
                          value={r.subjectId}
                          onChange={(e) => updateRow(r.id, { subjectId: e.target.value })}
                          options={[{ value: '', label: 'New subject' }, ...subjects.map((s) => ({ value: s._id, label: s.name }))]}
                        />
                        <Button size="sm" variant="danger" onClick={() => setRows((p) => p.filter((x) => x.id !== r.id))} aria-label={`Delete row ${r.subjectName || ''}`}>
                          Delete
                        </Button>
                      </div>
                      <div className="tt-row__fields">
                        <Input
                          label="Date"
                          type="date"
                          value={r.date}
                          error={show('date')}
                          onChange={(e) => updateRow(r.id, { date: e.target.value, dateAmbiguous: false })}
                        />
                        <Input label="Start time" type="time" value={r.startTime} error={show('startTime')} onChange={(e) => updateTime(r.id, 'startTime', e.target.value)} />
                        <Input label="End time" type="time" value={r.endTime} error={show('endTime')} onChange={(e) => updateTime(r.id, 'endTime', e.target.value)} />
                        <Input
                          label="Duration (min)"
                          type="number"
                          min={15}
                          max={600}
                          value={r.durationMin}
                          error={show('durationMin')}
                          onChange={(e) => updateTime(r.id, 'durationMin', e.target.value)}
                        />
                        <Select label="Exam type" value={r.type} onChange={(e) => updateRow(r.id, { type: e.target.value })} options={TYPES} />
                        <Input
                          label="Target marks"
                          type="number"
                          min={0}
                          placeholder={r.maxMarks ? `of ${r.maxMarks}` : ''}
                          value={r.targetMarks}
                          error={show('targetMarks')}
                          onChange={(e) => updateRow(r.id, { targetMarks: e.target.value })}
                        />
                      </div>
                      <div className="row-wrap">
                        {(r.codeMatched || r.subjectId) && <span className="tt-tag">Matched to your subjects</span>}
                        {r.weekdayMismatch && <span className="tt-tag tt-tag--clash">Verify date</span>}
                        {r.selected && clashCount > 0 && <span className="tt-tag tt-tag--clash">Clash with {clashCount} other{clashCount === 1 ? '' : 's'}</span>}
                        {r.verify && <span className="tt-tag tt-tag--verify">Please verify</span>}
                        {(r.timeSource === 'document' || r.timeSource === 'legend') && <span className="tt-tag tt-tag--ok">Time from timetable</span>}
                        {r.timeSource === 'assumed' && <span className="tt-tag tt-tag--note">Time assumed, please check</span>}
                        {!r.subjectId && r.subjectName.trim() && <span className="tt-tag tt-tag--note">New subject will be created</span>}
                        {!isValidDate(r.date) && <span className="tt-tag tt-tag--clash">Needs date</span>}
                        {r.dateAmbiguous && <span className="tt-tag tt-tag--verify">Please verify date</span>}
                        {r.group && <span className="tt-tag tt-tag--note">{r.group}</span>}
                      </div>
                    </div>
                  );
                })}
                {visibleRows.length > limit && (
                  <Button onClick={() => setLimit((n) => n + PAGE_SIZE)}>Show more ({visibleRows.length - limit} remaining)</Button>
                )}
              </div>
            </div>

            <div className="tt-footer">
              <Button onClick={() => setStep(1)}>Back</Button>
              <Button variant="primary" onClick={goConfirm}>
                Continue ({selectedRows.length})
              </Button>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="stack-4">
            <h3 style={{ margin: 0 }}>
              Ready to import {selectedRows.length} exam{selectedRows.length === 1 ? '' : 's'}
            </h3>
            <ul className="text-sm stack-2" style={{ paddingLeft: 18, margin: 0 }}>
              <li>
                {newSubjectNames.length
                  ? `New subjects to create: ${newSubjectNames.join(', ')}`
                  : 'No new subjects needed. Everything maps to your existing subjects.'}
              </li>
              <li>Exact duplicates (same subject, date and time) are skipped automatically.</li>
              <li>The original file is saved in your Library as a Timetable.</li>
              <li>If anything fails, nothing is imported. You can undo for 10 seconds afterwards.</li>
            </ul>
            <div className="tt-footer">
              <Button onClick={() => setStep(3)} disabled={importing}>
                Back
              </Button>
              <Button variant="primary" onClick={runImport} loading={importing}>
                Import {selectedRows.length} exam{selectedRows.length === 1 ? '' : 's'}
              </Button>
            </div>
          </div>
        )}
        </div>
      </div>
    </Modal>
  );
}
