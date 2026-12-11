import { useEffect, useState } from 'react';
import { Badge, Button, GlassSurface, Input } from '../../components';

export function FocusTimer({
  defaultStudyMin = 50,
  defaultBreakMin = 10,
  onElapsedChange,
  compact = false,
}) {
  const [studyMin, setStudyMin] = useState(defaultStudyMin);
  const [breakMin, setBreakMin] = useState(defaultBreakMin);
  const [mode, setMode] = useState('study');
  const [secondsLeft, setSecondsLeft] = useState(defaultStudyMin * 60);
  const [running, setRunning] = useState(false);
  const [totalStudiedSeconds, setTotalStudiedSeconds] = useState(0);

  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          const nextMode = mode === 'study' ? 'break' : 'study';
          setMode(nextMode);
          return (nextMode === 'study' ? studyMin : breakMin) * 60;
        }
        return prev - 1;
      });
      if (mode === 'study') {
        setTotalStudiedSeconds((s) => {
          const next = s + 1;
          if (onElapsedChange) onElapsedChange(Math.max(1, Math.round(next / 60)));
          return next;
        });
      }
    }, 1000);
    return () => clearInterval(id);
  }, [running, mode, studyMin, breakMin, onElapsedChange]);

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  const handleReset = (nextStudy = studyMin, nextBreak = breakMin, nextMode = 'study') => {
    setRunning(false);
    setMode(nextMode);
    setSecondsLeft((nextMode === 'study' ? nextStudy : nextBreak) * 60);
  };

  return (
    <GlassSurface level="clear" refract className="p-4 stack-3 rounded-panel">
      <div className="row-between">
        <h3 style={{ marginBottom: 0 }}>Focus timer</h3>
        <Badge tone={mode === 'study' ? 'accent' : 'success'}>
          {mode === 'study' ? 'Study block' : 'Break'}
        </Badge>
      </div>

      <div className="mono text-ink-strong" style={{ fontSize: '34px', fontWeight: 600 }}>
        {mins}:{secs}
      </div>

      <div className="row-wrap">
        <Button variant="primary" size="sm" onClick={() => setRunning((r) => !r)}>
          {running ? 'Pause' : 'Start timer'}
        </Button>
        <Button size="sm" onClick={() => handleReset(studyMin, breakMin, 'study')}>
          Reset
        </Button>
        <Button size="sm" onClick={() => handleReset(studyMin, breakMin, 'break')}>
          Break
        </Button>
      </div>

      {!compact && (
        <div className="grid-2">
          <Input
            label="Study (min)"
            type="number"
            min={5}
            max={180}
            value={studyMin}
            onChange={(e) => {
              const val = Number(e.target.value) || 25;
              setStudyMin(val);
              if (!running && mode === 'study') setSecondsLeft(val * 60);
            }}
          />
          <Input
            label="Break (min)"
            type="number"
            min={1}
            max={60}
            value={breakMin}
            onChange={(e) => {
              const val = Number(e.target.value) || 5;
              setBreakMin(val);
              if (!running && mode === 'break') setSecondsLeft(val * 60);
            }}
          />
        </div>
      )}

      <div className="text-xs text-muted mono">
        Logged: {Math.floor(totalStudiedSeconds / 60)}m {totalStudiedSeconds % 60}s
      </div>
    </GlassSurface>
  );
}
