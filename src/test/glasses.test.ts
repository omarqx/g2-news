import test from 'node:test'
import assert from 'node:assert/strict'
import { getTextWidth } from '@evenrealities/pretext'
import { boxesFor } from '../glasses.ts'
import { BADGE } from '../layout.ts'
import { failed, gesture, loaded, start, type Item, type State } from '../reader.ts'

const now = new Date('2026-12-30T12:00:00Z')
const items = ['TM', 'HN', 'DN', 'AR', '4M', 'RW', 'TM'].map((s, i): Item => ({ id: `${i}`, s, t: `Headline ${i}`, d: 'Summary', by: 'Someone', at: now.toISOString(), url: '' }))
const list = loaded(start(), { updated: now.toISOString(), items }, false)
const lastPage = Array.from({ length: 6 }).reduce<State>((s) => gesture(s, 'next')[0], list)
const screens: Record<string, State> = { loading: start(), failed: failed(start()), list, lastPage, story: gesture(list, 'press')[0] }

for (const [name, state] of Object.entries(screens)) {
  test(`${name}: stays within what the glasses accept`, () => {
    const boxes = boxesFor(state, now)
    assert.ok(boxes.length <= 8, `${boxes.length} text boxes`)
    assert.equal(boxes.filter((b) => b.capture).length, 1)
    assert.equal(new Set(boxes.map((b) => b.id)).size, boxes.length)
    for (const b of boxes) {
      assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= 576 && b.y + b.h <= 288, b.name)
      assert.ok(b.name.length <= 16 && b.text.length > 0, b.name)
    }
  })
}

test('the arrow sits beside the selected headline on every row, within 3 pixels', () => {
  for (const row of [0, 1, 2]) {
    const boxes = boxesFor(Array.from({ length: row }).reduce<State>((s) => gesture(s, 'next')[0], list), now)
    const arrows = boxes.flatMap((b) => b.text.split('\n').flatMap((line, i) => (line.startsWith('▶') ? [b.y + i * 27] : [])))
    assert.equal(arrows.length, 1)
    assert.ok(Math.abs(arrows[0] - boxes.find((b) => b.name === `head-${row}`)!.y) <= 3, `row ${row}`)
  }
})

test('the area that takes the swipes never overflows, or swipes would scroll it instead', () => {
  for (const s of [list, lastPage, screens.failed]) {
    const footer = boxesFor(s, now).find((b) => b.capture)!
    assert.ok(footer.text.split('\n').length * 27 <= footer.h)
  }
})

test('only real stories get a box, so a short last page shows no empty ones', () => {
  const badges = (s: State) => boxesFor(s, now).filter((b) => b.badge).length
  assert.deepEqual([badges(screens.loading), badges(list), badges(lastPage), badges(screens.story)], [0, 3, 1, 1])
})

test('every source code fits on one line, roughly centred in its box', () => {
  const inside = BADGE.width - 2 * (BADGE.border + BADGE.padding)
  for (const code of ['TM', 'HN', 'DN', 'AR', '4M', 'RW']) {
    const left = getTextWidth(' ')
    const right = inside - getTextWidth(` ${code}`)
    assert.ok(right >= 2 && Math.abs(left - right) <= 4, `${code}: ${left} left, ${right} right`)
  }
})
