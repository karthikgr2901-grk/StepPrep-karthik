import { apiClient, unwrap, COLD_RETRY_DELAYS } from './client';

function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const MAX_SIDE = 2400; // enough for small table text, far smaller than a 10 MB phone original
const SKIP_BELOW_BYTES = 700 * 1024;

/** Shrink big photos in the browser before upload. Anything unusual (PDF, HEIC, tiny files, failures) goes up unchanged. */
export async function prepareImage(file) {
  try {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < SKIP_BELOW_BYTES || typeof createImageBitmap !== 'function') return file;
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const long = Math.max(bitmap.width, bitmap.height);
    if (long <= MAX_SIDE && file.size < 2.5 * 1024 * 1024) {
      bitmap.close?.();
      return file;
    }
    const scale = Math.min(1, MAX_SIDE / long);
    const w = Math.round(bitmap.width * scale);
    const h = Math.round(bitmap.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close?.();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

const sleep = (ms, signal) =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(Object.assign(new Error('aborted'), { code: 'ERR_CANCELED' }));
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(t);
      reject(Object.assign(new Error('aborted'), { code: 'ERR_CANCELED' }));
    }, { once: true });
    return undefined;
  });

export const READ_BUDGET_MS = 60000; // the whole reading step, upload included
const apiError = (status, code, message, retriable = false) => ({
  isNormalizedApiError: true,
  status,
  code,
  message,
  details: { retriable },
});

export const timetableApi = {
  cancelJob: (jobId) => apiClient.delete(`/timetable/jobs/${jobId}`, { _noColdRetry: true, timeout: 8000 }).then(unwrap).catch(() => null),
  parse: async (file, onProgress, signal, opts = {}) => {
    const started0 = Date.now();
    file = await prepareImage(file);
    const formData = new FormData();
    formData.append('file', file);
    let tz = 'UTC';
    try {
      tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    } catch {
      // keep UTC
    }
    if (!opts.rescan) {
      // Background job: the upload returns at once, then we poll the job. Every step is bounded; nothing spins forever.
      const left = () => READ_BUDGET_MS - (Date.now() - started0);
      const delays = COLD_RETRY_DELAYS;
      let job0;
      for (let attempt = 0; ; attempt += 1) {
        try {
          job0 = await apiClient
            .post('/timetable/parse', formData, {
              headers: { 'Content-Type': 'multipart/form-data' },
              params: { tz, today: localToday(), async: 1 },
              timeout: 30000,
              signal,
              onUploadProgress: (ev) => {
                if (onProgress && ev.total) onProgress(Math.round((ev.loaded / ev.total) * 100));
              },
            })
            .then(unwrap);
          break;
        } catch (err) {
          const cold = err?.status === 0 || err?.status === 502 || err?.status === 503 || err?.status === 504;
          if (!cold || signal?.aborted || attempt >= delays.length || left() < delays[attempt] + 5000) {
            throw err?.status === 0 ? apiError(0, 'NO_RESPONSE', "The server didn't respond.", true) : err;
          }
          opts.onStatus?.({ waking: { attempt: attempt + 1, max: delays.length } });
          await sleep(delays[attempt], signal);
        }
      }
      opts.onJob?.(job0.jobId);
      let delay = 600;
      let pollFails = 0;
      while (left() > 0) {
        await sleep(delay, signal);
        delay = Math.min(1500, delay + 200);
        let job;
        try {
          job = await apiClient.get(`/timetable/jobs/${job0.jobId}`, { signal, timeout: 15000, _noColdRetry: true }).then(unwrap);
          pollFails = 0;
        } catch (err) {
          const cold = err?.status === 0 || err?.status === 502 || err?.status === 503 || err?.status === 504;
          if (!cold) throw err; // 401 (login expired), 404 (job lost after a restart), 403...: say so honestly
          pollFails += 1;
          if (pollFails > delays.length) throw apiError(0, 'NO_RESPONSE', "The server didn't respond.", true);
          opts.onStatus?.({ waking: { attempt: pollFails, max: delays.length } });
          continue;
        }
        opts.onStatus?.({ stage: job.stage, percent: job.percent, pagesDone: job.pagesDone, pagesTotal: job.pagesTotal, found: job.rowsFoundSoFar || 0, fileId: job.fileId });
        if (job.status === 'done') return job.result;
        if (job.status === 'failed' || job.status === 'cancelled') {
          throw { ...apiError(job.error?.status || 500, job.error?.code || 'READ_FAILED', job.error?.message || 'Reading failed.', job.error?.retriable), fileId: job.fileId };
        }
      }
      timetableApi.cancelJob(job0.jobId);
      throw { ...apiError(504, 'timeout', "The server didn't respond in time.", true), fileId: job0.fileId };
    }
    return apiClient
      .post('/timetable/parse', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        params: {
          tz,
          today: localToday(),
          ...(opts.rescan ? { rescan: 1, strict: 1, page: opts.page } : {}),
        },
        timeout: 160000, // long timetables read page by page; the server gives up at 150 s
        signal,
        onUploadProgress: (e) => {
          if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100));
        },
      })
      .then(unwrap);
  },
  importRows: (payload) => apiClient.post('/timetable/import', payload).then(unwrap),
  undo: (payload) => apiClient.post('/timetable/undo', payload).then(unwrap),
};
