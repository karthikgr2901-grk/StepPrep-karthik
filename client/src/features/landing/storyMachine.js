/**
 * Explicit state machine for the notebook -> tablet story. Pure, so it can be unit tested.
 *
 * phase: 'idle'                 book closed on the cover (k = 0)
 *        'atPage'               settled on a spread / page (k > 0)
 *        'flippingForward'      a leaf is turning forward (target in `to`)
 *        'flippingBack'         a leaf is turning back
 *        'transformingToTablet' book -> tablet morph
 *        'tabletDemo'           live app demo
 *        'reversingToBook'      tablet -> book
 *
 * At most one input is queued while a flip is in progress; everything else during animations is ignored,
 * so double clicks, rapid arrows and resizing can never produce an invalid state.
 */
export const FLIP_MS = 900;
export const SPREAD_MAX_K = 4; // cover + 4 leaves
export const SINGLE_MAX_K = 7; // 8 single pages

export const maxKFor = (mode) => (mode === 'single' ? SINGLE_MAX_K : SPREAD_MAX_K);

export function initialState({ mode = 'spread', startOnTablet = false } = {}) {
  return {
    phase: startOnTablet ? 'tabletDemo' : 'idle',
    k: 0,
    to: null,
    queued: null,
    mode,
  };
}

const FLIPPING = new Set(['flippingForward', 'flippingBack']);
const SETTLED = new Set(['idle', 'atPage']);

function begin(state, dir) {
  const max = maxKFor(state.mode);
  if (dir === 'next') {
    if (state.k < max) return { ...state, phase: 'flippingForward', to: state.k + 1, queued: null };
    return { ...state, phase: 'transformingToTablet', to: null, queued: null };
  }
  if (state.k > 0) return { ...state, phase: 'flippingBack', to: state.k - 1, queued: null };
  return state;
}

export function storyReducer(state, action) {
  switch (action.type) {
    case 'NEXT':
    case 'PREV': {
      const dir = action.type === 'NEXT' ? 'next' : 'prev';
      if (SETTLED.has(state.phase)) return begin(state, dir);
      if (FLIPPING.has(state.phase)) return { ...state, queued: dir };
      return state;
    }
    case 'FLIP_END': {
      if (!FLIPPING.has(state.phase)) return state;
      const k = state.to;
      const settled = { ...state, k, to: null, phase: k === 0 ? 'idle' : 'atPage', queued: null };
      return state.queued ? begin(settled, state.queued) : settled;
    }
    case 'TRANSFORM_END':
      return state.phase === 'transformingToTablet' ? { ...state, phase: 'tabletDemo' } : state;
    case 'REPLAY':
      return state.phase === 'tabletDemo' ? { ...state, phase: 'reversingToBook' } : state;
    case 'REVERSE_END':
      return state.phase === 'reversingToBook' ? { ...state, phase: 'idle', k: 0, to: null, queued: null } : state;
    case 'SKIP':
      if (SETTLED.has(state.phase) || FLIPPING.has(state.phase)) return { ...state, phase: 'tabletDemo', to: null, queued: null };
      return state;
    case 'SHOW_STORY':
      return state.phase === 'tabletDemo' ? { ...state, phase: 'idle', k: 0, to: null, queued: null } : state;
    case 'SET_MODE': {
      if (action.mode === state.mode) return state;
      // A resize mid-flip must never leave a half-turned leaf: settle back on the cover.
      if (SETTLED.has(state.phase) || FLIPPING.has(state.phase)) {
        return { phase: 'idle', k: 0, to: null, queued: null, mode: action.mode };
      }
      return { ...state, mode: action.mode };
    }
    default:
      return state;
  }
}

/** Human text for the page indicator / aria-live region. */
export function pageLabel(state) {
  const { k, mode } = state;
  if (mode === 'single') return `Page ${Math.min(k, SINGLE_MAX_K) + 1} of 8`;
  if (k === 0) return 'Page 1 of 8';
  if (k >= SPREAD_MAX_K) return 'Page 8 of 8';
  return `Pages ${2 * k}–${2 * k + 1} of 8`;
}
