import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { measureTextWrap } from '@evenrealities/pretext'
import { ago, fitLines, listPage, storyPage, HEADLINE_WIDTH } from '../layout.ts'
import { loaded, start, type Item, type News } from '../reader.ts'

const now = new Date('2026-12-30T12:00:00Z')
const item = (over: Partial<Item> = {}): Item => ({ id: '1', s: 'TM', t: 'A headline', d: 'A summary.', by: 'Ann Lee/Reuters', at: '2026-12-30T10:00:00Z', url: '', ...over })
const state = (...items: Item[]) => loaded(start(), { updated: '2026-12-30T11:46:00Z', items }, false)

test('a long headline is cut to three lines at a word, a short one is untouched', () => {
  const long = 'Regulators announce a sweeping package of measures '.repeat(8).trim()
  const fitted = fitLines(long, HEADLINE_WIDTH, 3)
  assert.equal(measureTextWrap(fitted, HEADLINE_WIDTH).lineCount, 3)
  assert.match(fitted, /\w…$/)
  assert.ok(long.startsWith(fitted.slice(0, -1)))
  assert.equal(fitLines('Short', HEADLINE_WIDTH, 3), 'Short')
  assert.ok(measureTextWrap(fitLines('x'.repeat(900), HEADLINE_WIDTH, 3), HEADLINE_WIDTH).lineCount <= 3)
})

test('a line exactly as wide as the box counts as too long, because the display wraps it', () => {
  const headline = 'Documents show Chinese chipmakers rely heavily on foreign machinery and expertise; SemiAnalysis says China produced just five immersion DUV machines in 2026'
  assert.deepEqual(measureTextWrap(headline, 504).lineWidths, [454, 504, 453])
  assert.match(fitLines(headline, 504, 3), /…$/)
})

test('the list marks the selected headline and dims the others', () => {
  const page = listPage(state(item(), item({ id: '2', s: 'DN' })), now)
  assert.deepEqual(page.rows.map((r) => [r.code, r.bright]), [['TM', true], ['DN', false], ['', false]])
  assert.equal(page.footer, '1/1  ·  end  ·  updated 14 min ago')
})

test('saved news says so', () => {
  const s = loaded(start(), { updated: '2026-12-30T09:00:00Z', items: [item()] }, true)
  assert.match(listPage(s, now).footer, /offline, saved 3 h ago/)
})

test('a summary page shows source, byline, age, full headline and summary', () => {
  const page = storyPage(item(), now)
  assert.equal(page.code, 'TM')
  assert.equal(page.header, 'Ann Lee/Reuters  ·  2 h ago')
  assert.equal(page.body, 'A headline\n\nA summary.')
})

test('a story with no summary says so', () => {
  assert.match(storyPage(item({ d: '' }), now).body, /No summary for this one\.$/)
})

test('a summary never exceeds what one text box can hold', () => {
  for (const d of ['“quoted” é '.repeat(300), 'plain words '.repeat(300), 'é'.repeat(1900)]) {
    const size = new TextEncoder().encode(storyPage(item({ t: 'T'.repeat(200), d }), now).body).length
    assert.ok(size <= 999 && size > 900, String(size))
  }
})

test('ages read naturally', () => {
  const at = (min: number) => ago(new Date(now.getTime() - min * 60000).toISOString(), now)
  assert.deepEqual([at(0), at(-5), at(59), at(60), at(47 * 60), at(72 * 60)], ['just now', 'just now', '59 min ago', '1 h ago', '47 h ago', '3 days ago'])
})

test('every headline in the live file fits its three lines', { skip: !existsSync('public/news.json') }, () => {
  const news = JSON.parse(readFileSync('public/news.json', 'utf8')) as News
  let trimmed = 0
  for (const i of news.items) {
    const fitted = fitLines(i.t, HEADLINE_WIDTH, 3)
    if (fitted !== i.t) trimmed++
    assert.ok(measureTextWrap(fitted, HEADLINE_WIDTH).lineCount <= 3, i.t)
  }
  for (const i of news.items) assert.ok(new TextEncoder().encode(storyPage(i, now).body).length <= 999, i.t)
  console.log(`${trimmed} of ${news.items.length} live headlines need trimming`)
})
