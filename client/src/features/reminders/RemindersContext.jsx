import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { format } from 'date-fns';
import { apiClient, unwrap } from '../../api/client';
import { useAuth } from '../auth/AuthContext';

const RemindersContext = createContext(null);

const POLL_MS = 60 * 1000;

function readKey(userId) {
  return `stepprep_read_reminders_${userId || 'anon'}`;
}

function loadRead(userId) {
  try {
    return new Set(JSON.parse(localStorage.getItem(readKey(userId)) || '[]'));
  } catch {
    return new Set();
  }
}

/**
 * Single source of truth for reminders. The dashboard list and the notification bell badge both read from here,
 * so the badge always equals the number of unread reminders. Data comes from the server (real exams and sessions).
 */
export function RemindersProvider({ children }) {
  const { user } = useAuth();
  const userId = user?._id || user?.id;
  const [reminders, setReminders] = useState([]);
  const [readIds, setReadIds] = useState(() => loadRead(userId));
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const inflight = useRef(false);

  useEffect(() => {
    setReadIds(loadRead(userId));
  }, [userId]);

  const refresh = useCallback(async () => {
    if (inflight.current) return;
    inflight.current = true;
    try {
      const data = await apiClient
        .get('/reminders', { params: { today: format(new Date(), 'yyyy-MM-dd') } })
        .then(unwrap);
      setReminders(data.reminders || []);
      setError('');
    } catch (err) {
      setError(err.message || 'Could not load reminders');
    } finally {
      inflight.current = false;
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    refresh();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') refresh();
    }, POLL_MS);
    const onVisible = () => document.visibilityState === 'visible' && refresh();
    const onChanged = () => refresh();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('stepprep:data-changed', onChanged);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('stepprep:data-changed', onChanged);
    };
  }, [refresh]);

  const persist = useCallback(
    (next) => {
      setReadIds(next);
      try {
        localStorage.setItem(readKey(userId), JSON.stringify([...next].slice(-400)));
      } catch {
        // storage full or unavailable: read state just lasts for this visit
      }
    },
    [userId]
  );

  const markRead = useCallback(
    (id) => {
      if (readIds.has(id)) return;
      persist(new Set([...readIds, id]));
    },
    [readIds, persist]
  );

  const markAllRead = useCallback(() => {
    persist(new Set([...readIds, ...reminders.map((r) => r.id)]));
  }, [readIds, reminders, persist]);

  const value = useMemo(() => {
    const items = reminders.map((r) => ({ ...r, unread: !readIds.has(r.id) }));
    return {
      reminders: items,
      unreadCount: items.filter((r) => r.unread).length,
      loaded,
      error,
      refresh,
      markRead,
      markAllRead,
    };
  }, [reminders, readIds, loaded, error, refresh, markRead, markAllRead]);

  return <RemindersContext.Provider value={value}>{children}</RemindersContext.Provider>;
}

const EMPTY_REMINDERS = {
  reminders: [],
  unreadCount: 0,
  loaded: true,
  error: '',
  refresh: async () => {},
  markRead: () => {},
  markAllRead: () => {},
};

/** Outside a provider (e.g. isolated tests) this returns an inert, empty state instead of throwing. */
export function useReminders() {
  return useContext(RemindersContext) || EMPTY_REMINDERS;
}

/** Call after completing a session or changing exams so reminders and badges update without a reload. */
export function notifyDataChanged() {
  window.dispatchEvent(new Event('stepprep:data-changed'));
}
