// Turns the reader's state into text that fits the 576 x 288 display.
import { getTextWidth, measureTextWrap, pxTruncate } from '@evenrealities/pretext'
import { PER_PAGE, pageOf, type Item, type State } from './reader.ts'

export const SCREEN_WIDTH = 576
export const LINE = 27
export const HEADLINE_LINES = 3
/** The arrow's column, then the rounded box holding the source letters, then the headline. */
export const BADGE = { x: 24, width: 42, height: 33, border: 1, padding: 2 }
export const HEADLINE_X = BADGE.x + BADGE.width + 6
export const HEADLINE_WIDTH = SCREEN_WIDTH - HEADLINE_X
export const HEADER_X = BADGE.width + 8
/**
 * The display refuses any text of 1,000 bytes or more. It counts bytes, not characters: an accented letter
 * or curly quote takes two or three. (Even's docs say updates can hold 2,000, but the simulator refuses them.)
 */
const MAX_BODY_BYTES = 990
const DOT = '  ·  '
/** The display wraps a line that only just fits, so leave a few pixels spare. */
const EDGE = 6

const bytes = (text: string) => new TextEncoder().encode(text).length

/** The longest start of `text`, cut at a word, for which `fits` holds. */
function longest(text: string, fits: (candidate: string) => boolean): string {
  if (fits(text)) return text
  const chars = [...text]
  let low = 0
  let high = chars.length
  while (low < high) {
    const mid = Math.ceil((low + high) / 2)
    if (fits(`${chars.slice(0, mid).join('')}…`)) low = mid
    else high = mid - 1
  }
  const cut = chars.slice(0, low).join('')
  const word = cut.replace(/\s+\S*$/, '')
  return `${(word.length > cut.length / 2 ? word : cut).replace(/[\s,;:–—-]+$/, '')}…`
}

export const fitLines = (text: string, width: number, lines: number) =>
  longest(text, (candidate) => measureTextWrap(candidate, width - EDGE).lineCount <= lines)

export function ago(iso: string, now: Date): string {
  const minutes = Math.floor((now.getTime() - new Date(iso).getTime()) / 60000)
  if (!(minutes >= 1)) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  if (minutes < 48 * 60) return `${Math.floor(minutes / 60)} h ago`
  return `${Math.floor(minutes / 1440)} days ago`
}

export interface Row { code: string; headline: string; bright: boolean }

export function listPage(state: State, now: Date): { rows: Row[]; footer: string } {
  const blank: Row = { code: '', headline: ' ', bright: false }
  if (state.view === 'loading') return { rows: [{ ...blank, headline: 'Loading the news…', bright: true }, blank, blank], footer: ' ' }
  if (state.view === 'failed') {
    return { rows: [{ ...blank, headline: 'Couldn’t load the news. Check the phone’s connection, then press to try again.', bright: true }, blank, blank], footer: ' ' }
  }
  const page = pageOf(state)
  const rows = Array.from({ length: PER_PAGE }, (_, i): Row => {
    const item = page.items[i]
    if (!item) return blank
    const bright = i === page.selected
    return { code: item.s, headline: fitLines(item.t, HEADLINE_WIDTH, HEADLINE_LINES), bright }
  })
  const age = ago(state.updated, now)
  const footer = [`${page.number}/${page.total}`, page.atEnd ? 'end' : '', state.saved ? `offline, saved ${age}` : `updated ${age}`]
  return { rows, footer: footer.filter(Boolean).join(DOT) }
}

export function storyPage(item: Item, now: Date): { code: string; header: string; body: string } {
  const age = ago(item.at, now)
  const byline = pxTruncate(item.by, SCREEN_WIDTH - HEADER_X - 8 - getTextWidth(DOT + age))
  const top = `${item.t}\n\n`
  const summary = longest(item.d || 'No summary for this one.', (text) => bytes(top + text) <= MAX_BODY_BYTES)
  return { code: item.s, header: [byline, age].filter(Boolean).join(DOT), body: top + summary }
}
