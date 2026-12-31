import test from 'node:test'
import assert from 'node:assert/strict'
import { failed, gesture, loaded, pageOf, start, type Gesture, type Item, type News, type State } from '../reader.ts'

const news = (n: number, prefix = 'a'): News => ({
  updated: '2026-12-30T12:00:00Z',
  items: Array.from({ length: n }, (_, i): Item => ({ id: `${prefix}${i}`, s: 'TM', t: `T${i}`, d: '', by: '', at: '2026-12-30T12:00:00Z', url: '' })),
})
const ready = (n = 40) => loaded(start(), news(n), false)
const play = (state: State, ...moves: Gesture[]) => moves.reduce((s, g) => gesture(s, g)[0], state)
const times = (n: number, g: Gesture) => Array<Gesture>(n).fill(g)

test('opens on the first headline with five pages of three loaded', () => {
  const s = ready()
  assert.deepEqual([s.view, s.index, s.shown, pageOf(s).number, pageOf(s).total], ['list', 0, 15, 1, 5])
  assert.deepEqual(pageOf(s).items.map((i) => i.id), ['a0', 'a1', 'a2'])
})

test('swiping goes through the three headlines, then to the next page, and back', () => {
  const s = play(ready(), ...times(3, 'next'))
  assert.deepEqual([s.index, pageOf(s).number, pageOf(s).selected], [3, 2, 0])
  const back = play(s, 'prev')
  assert.deepEqual([back.index, pageOf(back).number, pageOf(back).selected], [2, 1, 2])
})

test('five more pages load on reaching the fourth page, not before', () => {
  assert.equal(play(ready(), ...times(8, 'next')).shown, 15)
  const s = play(ready(), ...times(9, 'next'))
  assert.deepEqual([pageOf(s).number, s.shown, pageOf(s).total], [4, 30, 10])
})

test('scrolling stops on the very last story, with a short last page', () => {
  const s = play(ready(40), ...times(60, 'next'))
  assert.deepEqual([s.index, s.shown, pageOf(s).number, pageOf(s).total, pageOf(s).items.length, pageOf(s).atEnd], [39, 40, 14, 14, 1, true])
  assert.equal(gesture(s, 'next')[1], 'none')
})

test('press opens the summary; double press returns to the same headline', () => {
  const s = play(ready(), ...times(4, 'next'), 'press')
  assert.deepEqual([s.view, s.index], ['story', 4])
  const back = play(s, 'next', 'press', 'double')
  assert.deepEqual([back.view, back.index], ['list', 4])
})

test('double press in the list asks to exit; swiping up at the top refreshes', () => {
  assert.equal(gesture(ready(), 'double')[1], 'exit')
  assert.equal(gesture(ready(), 'prev')[1], 'refresh')
})

test('fresh news keeps the reader on the story they were on', () => {
  const s = play(ready(), ...times(20, 'next'))
  const fresh = news(40); fresh.items.unshift({ ...fresh.items[0], id: 'new' })
  const after = loaded(s, fresh, false)
  assert.equal(after.items[after.index].id, 'a20')
  assert.ok(after.shown > after.index)
})

test('fresh news shows the new top story when the reader is at the top', () => {
  assert.equal(pageOf(loaded(ready(), news(20, 'b'), false)).items[0].id, 'b0')
})

test('fresh news never swaps out the summary being read', () => {
  const s = play(ready(), 'press')
  const after = loaded(s, news(20, 'b'), false)
  assert.equal(after.items[after.index].id, 'a0')
  assert.equal(after.view, 'story')
})

test('a failed first load can be retried; a failed refresh keeps the headlines', () => {
  const s = failed(start())
  assert.equal(s.view, 'failed')
  assert.equal(gesture(s, 'press')[1], 'refresh')
  assert.equal(gesture(s, 'double')[1], 'exit')
  const kept = failed(ready())
  assert.deepEqual([kept.view, kept.saved, kept.items.length], ['list', true, 40])
})

test('gestures before the news arrives do nothing except exit', () => {
  for (const g of ['next', 'prev', 'press'] as const) assert.equal(gesture(start(), g)[1], 'none')
  assert.equal(gesture(start(), 'double')[1], 'exit')
})
