import { apiClient, unwrap } from './client';

function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const timetableApi = {
  parse: (file, onProgress, signal, opts = {}) => {
    const formData = new FormData();
    formData.append('file', file);
    let tz = 'UTC';
    try {
      tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    } catch {
      // keep UTC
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
