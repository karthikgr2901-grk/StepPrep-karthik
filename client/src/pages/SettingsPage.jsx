import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Badge,
  Button,
  ConfirmDialog,
  GlassSurface,
  Input,
  Select,
  SkeletonLines,
  Switch,
  useToast,
} from '../components';
import { useAuth } from '../features/auth/AuthContext';
import { useTheme } from '../hooks/useTheme';
import { authApi } from '../api/authApi';
import { notificationsApi } from '../api/notificationsApi';
import { AiAppsSettings } from '../features/library/AiAppsSettings';
import { ResetDialog } from '../features/reset/ResetDialog';
import { notifyDataChanged } from '../features/reminders/RemindersContext';

const DAYS = [
  { key: 'mon', label: 'Monday' },
  { key: 'tue', label: 'Tuesday' },
  { key: 'wed', label: 'Wednesday' },
  { key: 'thu', label: 'Thursday' },
  { key: 'fri', label: 'Friday' },
  { key: 'sat', label: 'Saturday' },
  { key: 'sun', label: 'Sunday' },
];

export default function SettingsPage() {
  const { user, updateProfile, clearAuth } = useAuth();
  const { setTheme, setDensity, glassMode, setGlassMode } = useTheme();
  const toast = useToast();
  const navigate = useNavigate();

  const [availability, setAvailability] = useState(
    user?.availability || { mon: 3, tue: 3, wed: 3, thu: 3, fri: 3, sat: 4, sun: 2 }
  );
  const [blackoutDates, setBlackoutDates] = useState(user?.blackoutDates || []);
  const [newBlackout, setNewBlackout] = useState('');
  const [sessionLength, setSessionLength] = useState(user?.sessionLength || 50);
  const [breakLength, setBreakLength] = useState(user?.breakLength || 10);
  const [preferredTime, setPreferredTime] = useState(user?.preferredTime || 'evening');
  const [themePref, setThemePref] = useState(user?.theme || 'light');
  const [densityPref, setDensityPref] = useState(user?.density || 'comfortable');
  const [notifPrefs, setNotifPrefs] = useState(
    user?.notificationPrefs || {
      dailySessions: true,
      missedSessions: true,
      examReminders: true,
      emailReminders: false,
    }
  );
  const [savingPrefs, setSavingPrefs] = useState(false);

  // Notifications list
  const [notifications, setNotifications] = useState([]);
  const [loadingNotifs, setLoadingNotifs] = useState(true);

  // Password form
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);

  // Delete account
  const [deletePassword, setDeletePassword] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [resetScope, setResetScope] = useState(null);

  const loadNotifications = useCallback(async () => {
    setLoadingNotifs(true);
    try {
      const data = await notificationsApi.list({ limit: 30 });
      setNotifications(data.notifications || []);
    } catch {
      setNotifications([]);
    } finally {
      setLoadingNotifs(false);
    }
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSavingPrefs(true);
    try {
      await updateProfile({
        availability: Object.fromEntries(
          DAYS.map((d) => [d.key, Number(availability[d.key]) || 0])
        ),
        blackoutDates,
        sessionLength: Number(sessionLength),
        breakLength: Number(breakLength),
        preferredTime,
        theme: themePref,
        density: densityPref,
        notificationPrefs: notifPrefs,
      });
      setTheme(themePref);
      setDensity(densityPref);
      toast.success('Settings saved');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleMarkRead = async (id) => {
    try {
      await notificationsApi.markRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? { ...n, readAt: new Date().toISOString() } : n))
      );
      toast.success('Marked as read');
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleExportJson = async () => {
    try {
      const data = await authApi.exportData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'stepprep-export.json';
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Exported JSON archive');
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setSavingPwd(true);
    try {
      await authApi.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      toast.success('Password updated');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingPwd(false);
    }
  };

  const handleDeleteAccount = async () => {
    setDeleting(true);
    try {
      await authApi.deleteAccount({ password: deletePassword });
      clearAuth();
      toast.success('Account and all study data deleted');
      navigate('/', { replace: true });
    } catch (err) {
      toast.error(err.message);
      setConfirmDeleteOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  const apiBase = import.meta.env.VITE_API_URL || '/api/v1';

  return (
    <div className="stack-6">
      <div>
        <h1>Settings, Reminders & Exports</h1>
        <p className="text-sm text-muted" style={{ marginBottom: 0 }}>
          Configure weekly availability, blackout dates, appearance, reminders, and data exports.
        </p>
      </div>

      <form onSubmit={handleSaveSettings} className="surface-panel surface-panel--dense stack-6">
        <h2>Weekly study availability (hours)</h2>
        <div className="grid-2">
          {DAYS.map((day) => (
            <Input
              key={day.key}
              label={day.label}
              type="number"
              min={0}
              max={16}
              step={0.5}
              value={availability[day.key]}
              onChange={(e) =>
                setAvailability((prev) => ({ ...prev, [day.key]: Number(e.target.value) }))
              }
            />
          ))}
        </div>

        <hr />

        <div className="stack-3">
          <h2>Blackout dates (days off)</h2>
          <div className="row-wrap">
            <Input
              aria-label="Add blackout date"
              type="date"
              value={newBlackout}
              onChange={(e) => setNewBlackout(e.target.value)}
            />
            <Button
              onClick={() => {
                if (newBlackout && !blackoutDates.includes(newBlackout)) {
                  setBlackoutDates((prev) => [...prev, newBlackout].sort());
                  setNewBlackout('');
                }
              }}
            >
              Add blackout date
            </Button>
          </div>
          {blackoutDates.length > 0 && (
            <div className="row-wrap">
              {blackoutDates.map((dk) => (
                <span key={dk} className="sp-badge mono">
                  {dk}{' '}
                  <button
                    type="button"
                    aria-label={`Remove ${dk}`}
                    onClick={() => setBlackoutDates((prev) => prev.filter((d) => d !== dk))}
                    style={{ background: 'none', border: 0, cursor: 'pointer', padding: 0 }}
                  >
                    x
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        <hr />

        <div className="grid-2">
          <Input
            label="Session length (minutes)"
            type="number"
            min={15}
            max={180}
            value={sessionLength}
            onChange={(e) => setSessionLength(e.target.value)}
          />
          <Input
            label="Break length (minutes)"
            type="number"
            min={5}
            max={60}
            value={breakLength}
            onChange={(e) => setBreakLength(e.target.value)}
          />
          <Select
            label="Preferred study time"
            value={preferredTime}
            onChange={(e) => setPreferredTime(e.target.value)}
            options={[
              { value: 'morning', label: 'Morning' },
              { value: 'afternoon', label: 'Afternoon' },
              { value: 'evening', label: 'Evening' },
              { value: 'night', label: 'Night' },
            ]}
          />
          <Select
            label="Theme"
            value={themePref}
            onChange={(e) => setThemePref(e.target.value)}
            options={[
              { value: 'light', label: 'Paper (Light)' },
              { value: 'dark', label: 'Dark' },
            ]}
          />
          <Select
            label="Layout density"
            value={densityPref}
            onChange={(e) => setDensityPref(e.target.value)}
            options={[
              { value: 'comfortable', label: 'Comfortable' },
              { value: 'compact', label: 'Compact' },
            ]}
          />
          <Select
            label="Glass effects"
            value={glassMode}
            onChange={(e) => setGlassMode(e.target.value)}
            hint="Defaults to Reduced below 768px or on low-memory devices."
            options={[
              { value: 'full', label: 'Full (blur + signature refraction)' },
              { value: 'reduced', label: 'Reduced (lightweight blur)' },
              { value: 'off', label: 'Off (solid opaque surfaces)' },
            ]}
          />
        </div>

        <div className="stack-3">
          <h3>Reminder preferences</h3>
          <Switch
            id="pref-daily"
            checked={Boolean(notifPrefs.dailySessions)}
            onCheckedChange={(checked) =>
              setNotifPrefs((p) => ({ ...p, dailySessions: checked }))
            }
            label="Remind about today's scheduled sessions"
          />
          <Switch
            id="pref-missed"
            checked={Boolean(notifPrefs.missedSessions)}
            onCheckedChange={(checked) =>
              setNotifPrefs((p) => ({ ...p, missedSessions: checked }))
            }
            label="Remind about missed sessions awaiting reschedule"
          />
          <Switch
            id="pref-exam"
            checked={Boolean(notifPrefs.examReminders)}
            onCheckedChange={(checked) =>
              setNotifPrefs((p) => ({ ...p, examReminders: checked }))
            }
            label="Exam countdown alerts at 7, 3, and 1 days before exam"
          />
          <Switch
            id="pref-email"
            checked={Boolean(notifPrefs.emailReminders)}
            onCheckedChange={(checked) =>
              setNotifPrefs((p) => ({ ...p, emailReminders: checked }))
            }
            label="Send optional email reminders (when SMTP is configured)"
          />
        </div>

        <div>
          <Button type="submit" variant="primary" loading={savingPrefs}>
            Save settings
          </Button>
        </div>
      </form>

      <section className="surface-panel stack-3">
        <div className="row-between">
          <h2 style={{ marginBottom: 0 }}>Notification centre</h2>
          <Button size="sm" onClick={loadNotifications}>
            Refresh
          </Button>
        </div>
        {loadingNotifs ? (
          <SkeletonLines count={3} />
        ) : notifications.length === 0 ? (
          <p className="text-sm text-muted" style={{ marginBottom: 0 }}>
            No reminders yet.
          </p>
        ) : (
          <ul className="divider-list text-sm">
            {notifications.map((n) => (
              <li key={n._id} className="row-between">
                <div>
                  <div>{n.message}</div>
                  <div className="text-xs text-muted mono">
                    {new Date(n.createdAt).toLocaleString()}
                  </div>
                </div>
                {n.readAt ? (
                  <Badge tone="neutral">Read</Badge>
                ) : (
                  <Button size="sm" onClick={() => handleMarkRead(n._id)}>
                    Mark read
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <AiAppsSettings />

      <section className="surface-panel stack-3">
        <h2>Exports</h2>
        <p className="text-sm text-muted" style={{ marginBottom: 0 }}>
          Download your study calendar (.ics), printable plan (.pdf), or full account archive (.json).
        </p>
        <div className="row-wrap">
          <a href={`${apiBase}/calendar.ics`} className="sp-btn" download="stepprep-schedule.ics">
            Export calendar (.ics)
          </a>
          <a href={`${apiBase}/plans/export.pdf`} className="sp-btn" download="stepprep-study-plan.pdf">
            Export plan (.pdf)
          </a>
          <Button onClick={handleExportJson}>Export all data (.json)</Button>
        </div>
      </section>

      <section className="surface-panel stack-3" aria-label="Data">
        <h2>Data</h2>
        <p className="text-sm text-muted" style={{ marginBottom: 0 }}>
          Subjects, syllabus or exams entered wrongly? Clear them and start again. You always see exact counts first, can export a backup, and can undo for 15 seconds. Your account, settings, Library files and notes stay.
        </p>
        <div className="row-wrap">
          <Button onClick={() => setResetScope('exams')}>Clear exam timetable</Button>
          <Button onClick={() => setResetScope('syllabus')}>Clear syllabus</Button>
          <Button variant="danger" onClick={() => setResetScope('everything')}>
            Reset everything for a fresh start
          </Button>
        </div>
      </section>
      <ResetDialog isOpen={Boolean(resetScope)} scope={resetScope || 'exams'} onClose={() => setResetScope(null)} onDone={() => notifyDataChanged()} />

      <div className="grid-2">
        <form onSubmit={handleChangePassword} className="surface-panel stack-4">
          <h2>Change password</h2>
          <Input
            label="Current password"
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
          />
          <Input
            label="New password"
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
          <div>
            <Button type="submit" loading={savingPwd}>
              Update password
            </Button>
          </div>
        </form>

        <section className="surface-panel stack-4" style={{ borderColor: 'var(--danger)' }}>
          <h2>Delete account</h2>
          <p className="text-sm text-muted" style={{ marginBottom: 0 }}>
            Permanently deletes your account and all subjects, exams, syllabus topics, notes,
            sessions, and test records.
          </p>
          <Input
            label="Confirm password"
            type="password"
            value={deletePassword}
            onChange={(e) => setDeletePassword(e.target.value)}
            placeholder="Enter password to delete account"
          />
          <div>
            <Button
              variant="danger"
              disabled={!deletePassword}
              onClick={() => setConfirmDeleteOpen(true)}
            >
              Delete account
            </Button>
          </div>
        </section>
      </div>

      <ConfirmDialog
        isOpen={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={handleDeleteAccount}
        title="Confirm account deletion"
        message="This action is permanent and removes every study record in your account. Continue?"
        confirmLabel="Permanently delete"
        danger
        loading={deleting}
      />
    </div>
  );
}
