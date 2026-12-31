import { connectGlasses } from './glasses.ts'
import { loadNews } from './feed.ts'
import { failed, gesture, loaded, start, type Gesture, type State } from './reader.ts'

const FEED_URL = import.meta.env.VITE_FEED_URL || '/news.json'
const STALE_MS = 30 * 60 * 1000

const status = document.querySelector<HTMLParagraphElement>('#status')!
let state: State = start()
let refreshing = false

const glasses = await connectGlasses(state, onInput).catch((error: unknown) => {
  status.textContent = 'Could not start on the glasses. Close the app and open it again.'
  throw error
})

async function draw() {
  await glasses.draw(state).catch((error: unknown) => console.error('draw failed', error))
}

async function refresh() {
  if (refreshing) return
  refreshing = true
  await draw()
  const result = await loadNews(FEED_URL, glasses.store)
  // A saved copy only helps when there is nothing on screen yet.
  if (result && (!result.saved || !state.items.length)) state = loaded(state, result.news, result.saved)
  else state = failed(state)
  refreshing = false
  await draw()
  const problem = state.view === 'failed' ? 'The news could not be loaded.' : state.saved ? 'Offline: showing the last saved headlines.' : ''
  status.textContent = problem || `${state.items.length} stories are ready on your glasses.`
  console.log(`news ready: view=${state.view} stories=${state.items.length} saved=${state.saved}`)
}

function onInput(input: Gesture | 'resume') {
  if (input === 'resume') {
    const stale = Date.now() - new Date(state.updated || 0).getTime() > STALE_MS
    if (state.view !== 'loading' && stale) void refresh()
    return
  }
  const [next, effect] = gesture(state, input)
  state = next
  if (effect === 'draw') void draw()
  if (effect === 'refresh') void refresh()
  if (effect === 'exit') void glasses.askToExit()
}

await refresh()
