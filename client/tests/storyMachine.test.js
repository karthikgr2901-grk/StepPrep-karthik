import { describe, it, expect } from 'vitest';
import { initialState, pageLabel, storyReducer as r } from '../src/features/landing/storyMachine';

const run = (s, ...types) => types.reduce((st, type) => r(st, typeof type === 'string' ? { type } : type), s);

describe('story state machine', () => {
  it('starts closed and flips forward one leaf at a time', () => {
    let s = initialState();
    expect(s.phase).toBe('idle');
    s = run(s, 'NEXT');
    expect(s).toMatchObject({ phase: 'flippingForward', to: 1, k: 0 });
    s = run(s, 'FLIP_END');
    expect(s).toMatchObject({ phase: 'atPage', k: 1, to: null });
  });

  it('queues at most one input while a flip is running', () => {
    let s = run(initialState(), 'NEXT', 'NEXT', 'NEXT', 'NEXT');
    expect(s.queued).toBe('next');
    s = run(s, 'FLIP_END');
    expect(s).toMatchObject({ phase: 'flippingForward', k: 1, to: 2, queued: null });
  });

  it('the latest queued direction wins, and flipping back reverses correctly', () => {
    let s = run(initialState(), 'NEXT', 'FLIP_END', 'NEXT', 'PREV');
    expect(s.queued).toBe('prev');
    s = run(s, 'FLIP_END');
    expect(s).toMatchObject({ phase: 'flippingBack', k: 2, to: 1 });
    s = run(s, 'FLIP_END');
    expect(s).toMatchObject({ phase: 'atPage', k: 1 });
  });

  it('cannot flip back from the cover or ignore a stray FLIP_END', () => {
    const s = initialState();
    expect(run(s, 'PREV')).toEqual(s);
    expect(run(s, 'FLIP_END')).toEqual(s);
  });

  it('turning past the last page starts the transformation, then the tablet demo', () => {
    let s = initialState();
    for (let i = 0; i < 4; i += 1) s = run(s, 'NEXT', 'FLIP_END');
    expect(s.k).toBe(4);
    s = run(s, 'NEXT');
    expect(s.phase).toBe('transformingToTablet');
    // input during a transform is ignored
    expect(run(s, 'NEXT', 'PREV', 'SKIP')).toEqual(s);
    s = run(s, 'TRANSFORM_END');
    expect(s.phase).toBe('tabletDemo');
  });

  it('replay reverses to the cover and resets to page 1', () => {
    let s = { ...initialState(), phase: 'tabletDemo', k: 4 };
    s = run(s, 'REPLAY');
    expect(s.phase).toBe('reversingToBook');
    expect(run(s, 'NEXT', 'REPLAY')).toEqual(s);
    s = run(s, 'REVERSE_END');
    expect(s).toMatchObject({ phase: 'idle', k: 0 });
  });

  it('skip jumps to the demo from anywhere in the book', () => {
    expect(run(initialState(), 'SKIP').phase).toBe('tabletDemo');
    expect(run(initialState(), 'NEXT', 'SKIP').phase).toBe('tabletDemo');
  });

  it('a resize mid-flip settles on the cover; the demo is left alone', () => {
    const flipping = run(initialState(), 'NEXT', 'FLIP_END', 'NEXT');
    expect(r(flipping, { type: 'SET_MODE', mode: 'single' })).toMatchObject({ phase: 'idle', k: 0, mode: 'single', queued: null });
    const demo = { ...initialState(), phase: 'tabletDemo' };
    expect(r(demo, { type: 'SET_MODE', mode: 'single' })).toMatchObject({ phase: 'tabletDemo', mode: 'single' });
  });

  it('single-page mode has 8 pages', () => {
    let s = initialState({ mode: 'single' });
    for (let i = 0; i < 7; i += 1) s = run(s, 'NEXT', 'FLIP_END');
    expect(pageLabel(s)).toBe('Page 8 of 8');
    expect(run(s, 'NEXT').phase).toBe('transformingToTablet');
  });

  it('page labels in spread mode', () => {
    expect(pageLabel(initialState())).toBe('Page 1 of 8');
    expect(pageLabel({ ...initialState(), k: 2 })).toBe('Pages 4–5 of 8');
    expect(pageLabel({ ...initialState(), k: 4 })).toBe('Page 8 of 8');
  });

  it('reduced motion can start on the tablet and offer the story back', () => {
    const s = initialState({ startOnTablet: true, mode: 'single' });
    expect(s.phase).toBe('tabletDemo');
    expect(run(s, 'SHOW_STORY').phase).toBe('idle');
  });
});
