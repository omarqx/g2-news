// What each gesture does. No Even SDK, network or drawing code here.

export interface Item { id: string; s: string; t: string; d: string; by: string; at: string; url: string }
export interface News { updated: string; items: Item[] }
export type Gesture = 'next' | 'prev' | 'press' | 'double'
export type Effect = 'none' | 'draw' | 'exit' | 'refresh'

export interface State {
  view: 'loading' | 'failed' | 'list' | 'story'
  items: Item[]
  /** How many stories are loaded into the scroll so far. */
  shown: number
  /** The selected story. */
  index: number
  updated: string
  /** True when these are the last saved headlines because the download failed. */
  saved: boolean
}

export const PER_PAGE = 3
export const PAGES_PER_LOAD = 5
const BATCH = PER_PAGE * PAGES_PER_LOAD

export const start = (): State => ({ view: 'loading', items: [], shown: 0, index: 0, updated: '', saved: false })

/** Loads five more pages once the reader is on the second-to-last loaded page. */
function loadAhead(state: State): State {
  let { shown } = state
  while (shown < state.items.length && Math.floor(state.index / PER_PAGE) >= Math.ceil(shown / PER_PAGE) - 2) {
    shown = Math.min(shown + BATCH, state.items.length)
  }
  return { ...state, shown }
}

export function loaded(state: State, news: News, saved: boolean): State {
  const fresh: State = { view: 'list', items: news.items, shown: Math.min(BATCH, news.items.length), index: 0, updated: news.updated, saved }
  const midRead = state.view === 'story' || (state.view === 'list' && state.index > 0)
  if (!midRead) return fresh
  const index = news.items.findIndex((i) => i.id === state.items[state.index].id)
  if (index < 0) return state
  return loadAhead({ ...fresh, view: state.view, index })
}

export const failed = (state: State): State =>
  state.items.length ? { ...state, saved: true } : { ...state, view: 'failed' }

export function gesture(state: State, move: Gesture): [State, Effect] {
  if (state.view === 'story') {
    return move === 'double' ? [{ ...state, view: 'list' }, 'draw'] : [state, 'none']
  }
  if (move === 'double') return [state, 'exit']
  if (state.view === 'loading') return [state, 'none']
  if (state.view === 'failed') return move === 'press' ? [{ ...state, view: 'loading' }, 'refresh'] : [state, 'none']
  if (move === 'press') return [{ ...state, view: 'story' }, 'draw']
  if (move === 'prev') return state.index === 0 ? [state, 'refresh'] : [{ ...state, index: state.index - 1 }, 'draw']
  if (state.index + 1 >= state.shown) return [state, 'none']
  return [loadAhead({ ...state, index: state.index + 1 }), 'draw']
}

export function pageOf(state: State) {
  const page = Math.floor(state.index / PER_PAGE)
  const total = Math.max(1, Math.ceil(state.shown / PER_PAGE))
  return {
    number: page + 1,
    total,
    selected: state.index % PER_PAGE,
    items: state.items.slice(page * PER_PAGE, Math.min((page + 1) * PER_PAGE, state.shown)),
    atEnd: page + 1 === total && state.shown === state.items.length,
  }
}
