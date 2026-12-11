import { useState } from 'react';
import { ArrowDown, ArrowUp, Trash } from '@phosphor-icons/react';
import { Button, GlassSurface, Input, Switch, useToast } from '../../components';
import { useAuth } from '../auth/AuthContext';
import { DEFAULT_AI_APPS, resolveAiApps, stripForSave } from './aiApps';

export function AiAppsSettings() {
  const { user, updateProfile } = useAuth();
  const toast = useToast();
  const [apps, setApps] = useState(() => resolveAiApps(user));
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [slogans, setSlogans] = useState(user?.slogansEnabled !== false);

  const move = (i, d) =>
    setApps((prev) => {
      const next = [...prev];
      const j = i + d;
      if (j < 0 || j >= next.length) return prev;
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  const addCustom = () => {
    setError('');
    if (!name.trim()) return setError('Enter a name for the AI app');
    let parsed;
    try {
      parsed = new URL(url.trim());
      if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('bad');
    } catch {
      return setError('Enter a valid address starting with https://');
    }
    setApps((prev) => [...prev, { id: `custom-${Date.now()}`, name: name.trim().slice(0, 40), url: parsed.toString() }]);
    setName('');
    setUrl('');
    return undefined;
  };

  const save = async () => {
    setSaving(true);
    try {
      await updateProfile({ aiApps: stripForSave(apps), slogansEnabled: slogans });
      toast.success('Library and dashboard preferences saved');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <GlassSurface level="base" className="p-6 stack-4 rounded-panel" as="section" aria-labelledby="ai-apps-heading">
      <div>
        <h2 id="ai-apps-heading">AI shortcuts and dashboard quotes</h2>
        <p className="text-sm text-muted" style={{ marginBottom: 0 }}>
          Choose which AI apps appear in the Library “Ask AI” bar. StepPrep only opens them in a new tab; no account details are stored.
        </p>
      </div>
      <ul className="divider-list text-sm">
        {apps.map((app, i) => (
          <li key={app.id} className="row-between">
            <span>
              <strong>{app.name}</strong> <span className="text-xs text-muted mono">{app.url}</span>
            </span>
            <span className="row-wrap">
              <Button size="sm" variant="ghost" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${app.name} up`}>
                <ArrowUp size={14} aria-hidden="true" />
              </Button>
              <Button size="sm" variant="ghost" onClick={() => move(i, 1)} disabled={i === apps.length - 1} aria-label={`Move ${app.name} down`}>
                <ArrowDown size={14} aria-hidden="true" />
              </Button>
              <Button size="sm" variant="danger" onClick={() => setApps((p) => p.filter((a) => a.id !== app.id))} aria-label={`Remove ${app.name}`}>
                <Trash size={14} aria-hidden="true" />
              </Button>
            </span>
          </li>
        ))}
        {apps.length === 0 && <li className="text-muted">No AI apps. Save to restore the default list.</li>}
      </ul>
      <div className="grid-2">
        <Input label="Custom AI app name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Mistral Le Chat" />
        <Input label="Address (URL)" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://chat.mistral.ai" error={error} />
      </div>
      <div className="row-wrap">
        <Button onClick={addCustom}>Add custom app</Button>
        <Button variant="ghost" onClick={() => setApps(DEFAULT_AI_APPS)}>
          Reset to defaults
        </Button>
      </div>
      <label className="row text-sm" style={{ cursor: 'pointer' }}>
        <Switch checked={slogans} onCheckedChange={setSlogans} aria-label="Show motivational quotes on the dashboard" />
        <span>Show motivational quotes on the dashboard</span>
      </label>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <Button variant="primary" onClick={save} loading={saving}>
          Save these preferences
        </Button>
      </div>
    </GlassSurface>
  );
}
