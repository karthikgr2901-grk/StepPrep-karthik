import { useRef, useState } from 'react';
import { CalendarBlank, Gauge, Books, UploadSimple } from '@phosphor-icons/react';
import { LogoMark } from '../../components';
import { FEATURE_TABS } from './demoData';
import { DemoDashboard, DemoLibrary, DemoPlan, DemoTimetable } from './demos';
import './tablet.css';

const ICONS = { plan: CalendarBlank, timetable: UploadSimple, dashboard: Gauge, library: Books };

/**
 * A tablet built from real DOM. `stage` drives the morph from the notebook:
 * hidden -> leather (book-shaped) -> boot (bezel + boot logo) -> live (app demo).
 * Tabs auto-advance every 6 s via a CSS-animated progress bar (paused on hover/touch/focus/off-screen).
 */
export function Tablet({ stage, active, cycle, onChange, paused, reduced }) {
  const [hover, setHover] = useState(false);
  const [focused, setFocused] = useState(false);
  const touchTimer = useRef(null);
  const tabRefs = useRef([]);
  const live = stage === 'live';
  const mounted = stage === 'boot' || stage === 'live';
  const holding = hover || focused || paused || !live;

  const onPointerEnter = (e) => {
    if (e.pointerType !== 'touch') setHover(true);
  };
  const onPointerLeave = (e) => {
    if (e.pointerType !== 'touch') setHover(false);
  };
  const onPointerDown = (e) => {
    if (e.pointerType === 'touch') {
      setHover(true);
      clearTimeout(touchTimer.current);
      touchTimer.current = setTimeout(() => setHover(false), 6000);
    }
  };

  const onKeyDown = (e) => {
    const n = FEATURE_TABS.length;
    let next = null;
    if (e.key === 'ArrowRight') next = (active + 1) % n;
    else if (e.key === 'ArrowLeft') next = (active - 1 + n) % n;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = n - 1;
    if (next === null) return;
    e.preventDefault();
    onChange(next);
    tabRefs.current[next]?.focus();
  };

  const tab = FEATURE_TABS[active];

  return (
    <div className="tb" data-stage={stage} data-paused={holding ? 'true' : 'false'}>
      <div className="tb__shadow" aria-hidden="true" />
      <div
        className="tb__body"
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
        onPointerDown={onPointerDown}
        onFocus={() => setFocused(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
        }}
      >
        <span className="tb__cam" aria-hidden="true" />
        <div className="tb__screen">
          <div className="tb__boot" aria-hidden="true">
            <LogoMark size={64} />
            <span>StepPrep</span>
          </div>

          {mounted && (
            <div className="tb__ui">
              <div className="td-top">
                <div className="td-brand" aria-hidden="true">
                  <LogoMark size={26} />
                  <strong>StepPrep</strong>
                </div>
                <div role="tablist" aria-label="StepPrep features" className="td-tabs" onKeyDown={onKeyDown}>
                  {FEATURE_TABS.map((t, i) => {
                    const Icon = ICONS[t.id];
                    const on = i === active;
                    return (
                      <button
                        key={t.id}
                        ref={(el) => {
                          tabRefs.current[i] = el;
                        }}
                        id={`td-tab-${t.id}`}
                        role="tab"
                        type="button"
                        aria-selected={on}
                        aria-controls={`td-panel-${t.id}`}
                        tabIndex={on ? 0 : -1}
                        className={`td-tab ${on ? 'is-active' : ''}`}
                        onClick={() => onChange(i)}
                      >
                        <Icon size={16} weight={on ? 'fill' : 'regular'} aria-hidden="true" />
                        <span>{t.label}</span>
                        {on && !reduced && (
                          <span
                            key={`${active}-${cycle}`}
                            className="td-tab__bar"
                            onAnimationEnd={() => onChange((active + 1) % FEATURE_TABS.length)}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div
                key={tab.id}
                role="tabpanel"
                id={`td-panel-${tab.id}`}
                aria-labelledby={`td-tab-${tab.id}`}
                className="td-main"
              >
                {tab.id === 'plan' && <DemoPlan />}
                {tab.id === 'timetable' && <DemoTimetable reduced={reduced} />}
                {tab.id === 'dashboard' && <DemoDashboard />}
                {tab.id === 'library' && <DemoLibrary />}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
