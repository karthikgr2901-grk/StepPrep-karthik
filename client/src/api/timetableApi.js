import { apiClient, unwrap } from './client';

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
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(t);
      reject(Object.assign(new Error('aborted'), { code: 'ERR_CANCELED' }));
    }, { once: true });
  });

export const timetableApi = {
  parse: async (file, onProgress, signal, opts = {}) => {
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
      // Background job: the upload returns at once, then we poll for per-page progress.
      const startUpload = () => apiClient
        .post('/timetable/parse', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
          params: { tz, today: localToday(), async: 1 },
          timeout: 60000,
          signal,
          onUploadProgress: (e) => {
            if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100));
          },
        })
        .then(unwrap);
      // Server asleep? Retry only the start of the upload (network error, 502/503/504) with short backoff; the prepared file is reused.
      let started;
      for (let attempt = 0; ; attempt += 1) {
        try {
          started = await startUpload();
          break;
        } catch (err) {
          const st = err?.status;
          const cold = st === 0 || st === 502 || st === 503 || st === 504;
          if (!cold || attempt >= 4 || signal?.aborted) throw err;
          opts.onStatus?.({ waking: true });
          await sleep(1500 * (attempt + 1), signal);
        }
      }
      const deadline = Date.now() + 170000;
      let delay = 600;
      while (Date.now() < deadline) {
        await sleep(delay, signal);
        delay = Math.min(1500, delay + 200);
        const job = await apiClient.get(`/timetable/jobs/${started.jobId}`, { signal }).then(unwrap);
        opts.onStatus?.({ pagesDone: job.pagesDone, pagesTotal: job.pagesTotal, found: job.rows?.length || 0 });
        if (job.status === 'done') return job.result;
        if (job.status === 'failed') {
          throw {
            isNormalizedApiError: true,
            status: job.error?.status || 500,
            code: job.error?.code || 'READ_FAILED',
            message: job.error?.message || 'Reading failed.',
            details: { retriable: job.error?.retriable },
          };
        }
      }
      throw { isNormalizedApiError: true, status: 504, code: 'REQUEST_FAILED', message: 'Reading took too long. Please try again.', details: { retriable: true } };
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
