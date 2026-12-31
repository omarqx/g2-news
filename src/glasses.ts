// The only file that talks to the Even SDK.
import {
  CreateStartUpPageContainer, OsEventTypeList, RebuildPageContainer, StartUpPageCreateResult,
  TextContainerProperty, TextContainerUpgrade, waitForEvenAppBridge, type EvenHubEvent,
} from '@evenrealities/even_hub_sdk'
import { BADGE, HEADER_X, HEADLINE_LINES, HEADLINE_WIDTH, HEADLINE_X, LINE, SCREEN_WIDTH, listPage, storyPage } from './layout.ts'
import type { Gesture, State } from './reader.ts'
import type { Store } from './feed.ts'

interface Box { id: number; name: string; x: number; y: number; w: number; h: number; text: string; color: number; capture?: boolean; badge?: boolean }

const BRIGHT = 4
const MEDIUM = 3
const DIM = 2
const BADGE_OUTLINE = 9
const BADGE_INSET = BADGE.border + BADGE.padding
/** Space between one headline and the next. */
const ROW_GAP = 6
const rowTop = (i: number) => BADGE_INSET + i * (LINE * HEADLINE_LINES + ROW_GAP)

/** The source letters in a rounded box. The leading space centres them; `y` is the top of the text beside it. */
const badge = (id: number, name: string, x: number, y: number, code: string, color: number): Box =>
  ({ id, name, x, y: y - BADGE_INSET, w: BADGE.width, h: BADGE.height, text: ` ${code}`, color, badge: true })

export function boxesFor(state: State, now: Date): Box[] {
  if (state.view === 'story') {
    const page = storyPage(state.items[state.index], now)
    return [
      badge(13, 'story-code', 0, BADGE_INSET, page.code, BRIGHT),
      { id: 11, name: 'story-top', x: HEADER_X, y: BADGE_INSET, w: SCREEN_WIDTH - HEADER_X, h: LINE, text: page.header, color: DIM },
      { id: 12, name: 'story-body', x: 0, y: 40, w: SCREEN_WIDTH, h: 288 - 40, text: page.body, color: BRIGHT, capture: true },
    ]
  }
  // A page holds eight text boxes at most, and a full list uses all eight. So one box holds the arrow for the
  // first two rows, and another holds the third row's arrow with the footer three lines below it.
  const page = listPage(state, now)
  const arrow = (i: number) => (page.rows[i].code && page.rows[i].bright ? '▶' : ' ')
  const height = LINE * HEADLINE_LINES
  return [
    // Three text lines are 6 pixels less than a row, so the error is split: 3 low on the first row, 3 high on the second.
    { id: 8, name: 'arrow', x: 0, y: rowTop(0) + ROW_GAP / 2, w: BADGE.x, h: height + LINE, text: `${arrow(0)}\n\n\n${arrow(1)}`, color: BRIGHT },
    // This box takes the swipes: it never overflows, so every swipe reaches the app instead of scrolling the text.
    { id: 7, name: 'footer', x: 0, y: rowTop(2), w: SCREEN_WIDTH, h: height + LINE, text: `${arrow(2)}\n\n\n${page.footer}`, color: MEDIUM, capture: true },
    ...page.rows.flatMap((row, i): Box[] => {
      const y = rowTop(i)
      const color = row.bright ? BRIGHT : DIM
      const headline: Box = { id: 4 + i, name: `head-${i}`, x: HEADLINE_X, y, w: HEADLINE_WIDTH, h: height, text: row.headline, color }
      return row.code ? [badge(1 + i, `code-${i}`, BADGE.x, y, row.code, color), headline] : [headline]
    }),
  ]
}

const container = (b: Box) => new TextContainerProperty({
  xPosition: b.x, yPosition: b.y, width: b.w, height: b.h,
  borderWidth: b.badge ? BADGE.border : 0, borderColor: BADGE_OUTLINE, borderRadius: b.badge ? 8 : 0, paddingLength: b.badge ? BADGE.padding : 0,
  containerID: b.id, containerName: b.name, content: b.text, textColor: b.color, isEventCapture: b.capture ? 1 : 0,
})

function gestureOf(event: EvenHubEvent): Gesture | 'resume' | null {
  if (event.textEvent) {
    if (event.textEvent.eventType === OsEventTypeList.SCROLL_BOTTOM_EVENT) return 'next'
    if (event.textEvent.eventType === OsEventTypeList.SCROLL_TOP_EVENT) return 'prev'
    return null
  }
  if (!event.sysEvent) return null
  // The phone app leaves out zero values, so a missing type means a press.
  switch (event.sysEvent.eventType ?? OsEventTypeList.CLICK_EVENT) {
    case OsEventTypeList.CLICK_EVENT: return 'press'
    case OsEventTypeList.DOUBLE_CLICK_EVENT: return 'double'
    case OsEventTypeList.FOREGROUND_ENTER_EVENT: return 'resume'
    default: return null
  }
}

export async function connectGlasses(first: State, onInput: (input: Gesture | 'resume') => void) {
  const bridge = await waitForEvenAppBridge()
  let onScreen = boxesFor(first, new Date())
  const created = await bridge.createStartUpPageContainer(
    new CreateStartUpPageContainer({ containerTotalNum: onScreen.length, textObject: onScreen.map(container) }),
  )
  if (created !== StartUpPageCreateResult.success) {
    // The start page can only be created once. If the phone reloaded this app while it was open, take over the existing page.
    const rebuilt = await bridge.rebuildPageContainer(new RebuildPageContainer({ containerTotalNum: onScreen.length, textObject: onScreen.map(container) }))
    if (!rebuilt) throw new Error(`The glasses refused the page (code ${created})`)
  }
  bridge.onEvenHubEvent((event) => {
    const input = gestureOf(event)
    if (input) onInput(input)
  })

  const fill = async (b: Box) => bridge.textContainerUpgrade(new TextContainerUpgrade({
    containerID: b.id, containerName: b.name, contentOffset: 0, contentLength: 0, content: b.text, textColor: b.color,
  }))

  async function show(state: State) {
    const next = boxesFor(state, new Date())
    if (next.length === onScreen.length && next.every((b, i) => b.id === onScreen[i].id) && state.view !== 'story') {
      // Same layout: change only the boxes that differ, which avoids a flicker.
      for (const [i, box] of next.entries()) {
        if (box.text !== onScreen[i].text || box.color !== onScreen[i].color) await fill(box)
      }
    } else {
      const rebuilt = await bridge.rebuildPageContainer(new RebuildPageContainer({ containerTotalNum: next.length, textObject: next.map(container) }))
      if (!rebuilt) throw new Error('The glasses refused the page')
    }
    onScreen = next
  }

  // Swipes can arrive faster than the display updates, so only the latest state is drawn.
  let waiting: State | null = null
  let drawing = false
  async function draw(state: State) {
    waiting = state
    if (drawing) return
    drawing = true
    try {
      while (waiting) {
        const next: State = waiting
        waiting = null
        await show(next)
      }
    } finally {
      drawing = false
    }
  }

  const store: Store = {
    get: () => bridge.getLocalStorage('news'),
    set: (value) => bridge.setLocalStorage('news', value),
  }
  return { draw, store, askToExit: () => bridge.shutDownPageContainer(1) }
}
