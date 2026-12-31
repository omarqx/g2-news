// The only file that talks to the Even SDK.
import {
  CreateStartUpPageContainer, OsEventTypeList, RebuildPageContainer, StartUpPageCreateResult,
  TextContainerProperty, TextContainerUpgrade, waitForEvenAppBridge, type EvenHubEvent,
} from '@evenrealities/even_hub_sdk'
import { CODE_WIDTH, HEADLINE_LINES, HEADLINE_WIDTH, LINE, SCREEN_WIDTH, listPage, storyPage } from './layout.ts'
import type { Gesture, State } from './reader.ts'
import type { Store } from './feed.ts'

interface Box { id: number; name: string; x: number; y: number; w: number; h: number; text: string; color: number; capture?: boolean }

const BRIGHT = 4
const DIM = 2

function boxesFor(state: State, now: Date): Box[] {
  if (state.view === 'story') {
    const page = storyPage(state.items[state.index], now)
    return [
      { id: 11, name: 'story-top', x: 0, y: 0, w: SCREEN_WIDTH, h: LINE, text: page.header, color: DIM },
      { id: 12, name: 'story-body', x: 0, y: 34, w: SCREEN_WIDTH, h: 288 - 34, text: page.body, color: BRIGHT, capture: true },
    ]
  }
  const page = listPage(state, now)
  const height = LINE * HEADLINE_LINES
  return [
    ...page.rows.flatMap((row, i): Box[] => {
      const y = i * (height + 6)
      const color = row.bright ? BRIGHT : DIM
      return [
        { id: 1 + i, name: `code-${i}`, x: 0, y, w: CODE_WIDTH, h: LINE, text: row.code, color },
        { id: 4 + i, name: `head-${i}`, x: CODE_WIDTH, y, w: HEADLINE_WIDTH, h: height, text: row.headline, color },
      ]
    }),
    // The one-line footer takes the swipes: it never overflows, so every swipe reaches the app.
    { id: 7, name: 'footer', x: 0, y: 288 - LINE, w: SCREEN_WIDTH, h: LINE, text: page.footer, color: DIM, capture: true },
  ]
}

const container = (b: Box) => new TextContainerProperty({
  xPosition: b.x, yPosition: b.y, width: b.w, height: b.h, borderWidth: 0, paddingLength: 0,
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
