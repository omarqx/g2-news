import test from 'node:test'
import assert from 'node:assert/strict'
import { loadNews, type Store } from '../feed.ts'

const news = { updated: '2026-12-30T12:00:00Z', items: Array.from({ length: 60 }, (_, i) => ({ id: `${i}`, s: 'TM', t: 't', d: '', by: '', at: '2026-12-30T12:00:00Z', url: '' })) }
const memory = (initial = ''): Store & { value: string } => ({ value: initial, async get() { return this.value }, async set(v) { this.value = v } })
const reply = (body: unknown, status = 200) => async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })

test('downloads the news and keeps a copy of the first ten pages or so', async () => {
  const store = memory()
  const got = await loadNews('u', store, reply(news))
  assert.deepEqual([got?.news.items.length, got?.saved], [60, false])
  assert.equal(JSON.parse(store.value).items.length, 45)
})

test('offline: returns the saved copy, marked as saved', async () => {
  const got = await loadNews('u', memory(JSON.stringify(news)), async () => { throw new TypeError('offline') })
  assert.deepEqual([got?.saved, got?.news.items.length], [true, 60])
})

test('an error page, bad JSON or an empty list counts as a failure', async () => {
  for (const fetcher of [reply('nope', 500), reply('<html>'), reply({ updated: 'x', items: [] }), reply({})]) {
    assert.equal(await loadNews('u', memory(), fetcher), null)
  }
})

test('a damaged saved copy or broken storage does not crash', async () => {
  const offline = async () => { throw new TypeError('offline') }
  assert.equal(await loadNews('u', memory('{bad'), offline), null)
  const broken: Store = { get: async () => { throw new Error('x') }, set: async () => { throw new Error('x') } }
  assert.equal(await loadNews('u', broken, offline), null)
  assert.equal((await loadNews('u', broken, reply(news)))?.news.items.length, 60)
})
