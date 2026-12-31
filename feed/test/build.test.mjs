import test from 'node:test'
import assert from 'node:assert/strict'
import { buildNews } from '../build.mjs'
import { SOURCES } from '../sources.mjs'
import { pageDescription, isPublicUrl } from '../summaries.mjs'

const now = new Date('2026-12-30T12:00:00Z')
const feedXml = (code) => `<rss><channel>${[1, 2].map((n) => `<item><title>${code} story ${n}</title>
  <link>https://${code.toLowerCase()}.example/${n}</link><pubDate>Wed, 30 Dec 2026 0${n}:00:00 GMT</pubDate>
  <comments>https://news.ycombinator.com/item?id=${n}</comments>
  <description>${code === 'HN' ? 'Comments' : `About ${code} ${n}`}</description></item>`).join('')}</channel></rss>`
const byUrl = (url) => SOURCES.find((s) => s.url === url)?.code
const hnExtra = `<rss><channel><item><title>x</title><comments>https://news.ycombinator.com/item?id=1</comments>
  <description><![CDATA[<p>Points: 66</p> <p># Comments: 1</p>]]></description></item></channel></rss>`

const fakeFetch = (broken = []) => async (url) => {
  const code = byUrl(url)
  if (!code) return hnExtra
  if (broken.includes(code)) throw new Error('down')
  return feedXml(code)
}

test('all sources are present, taking turns, newest first', async () => {
  const news = await buildNews({ fetchText: fakeFetch(), fetchPage: async () => '', now })
  assert.equal(news.items.length, 12)
  assert.equal(new Set(news.items.slice(0, 6).map((i) => i.s)).size, 6)
  assert.equal(news.items.find((i) => i.s === 'TM').t, 'TM story 2')
  assert.equal(news.updated, now.toISOString())
})

test('Hacker News gets the page description, points and comments', async () => {
  const page = '<html><head><meta property="og:description" content="What the linked page says about itself."></head></html>'
  const news = await buildNews({ fetchText: fakeFetch(), fetchPage: async () => page, now })
  const hn = news.items.find((i) => i.t === 'HN story 1')
  assert.equal(hn.d, 'What the linked page says about itself.')
  assert.equal(hn.by, 'hn.example · 66 points · 1 comment')
  assert.equal('comments' in hn, false)
})

test('a summary already fetched is reused instead of fetched again', async () => {
  const page = '<meta name="description" content="A description long enough to use.">'
  const prev = await buildNews({ fetchText: fakeFetch(), fetchPage: async () => page, now })
  let calls = 0
  const next = await buildNews({ fetchText: fakeFetch(), fetchPage: async () => { calls++; return '' }, prev, now })
  assert.equal(calls, 0)
  assert.equal(next.items.find((i) => i.s === 'HN').d, 'A description long enough to use.')
})

test('one feed down: its old stories stay and it is marked', async () => {
  const prev = await buildNews({ fetchText: fakeFetch(), fetchPage: async () => '', now })
  const next = await buildNews({ fetchText: fakeFetch(['DN']), fetchPage: async () => '', prev, now })
  assert.equal(next.sources.DN.ok, false)
  assert.equal(next.items.filter((i) => i.s === 'DN').length, 2)
  assert.equal(next.sources.TM.ok, true)
})

test('every feed down: the job fails instead of writing an old file as new', async () => {
  const prev = await buildNews({ fetchText: fakeFetch(), fetchPage: async () => '', now })
  await assert.rejects(buildNews({ fetchText: fakeFetch(SOURCES.map((s) => s.code)), fetchPage: async () => '', prev, now }), /every feed failed/i)
})

test('a linked page that fails does not break the story', async () => {
  const news = await buildNews({ fetchText: fakeFetch(), fetchPage: async () => { throw new Error('timeout') }, now })
  assert.equal(news.items.find((i) => i.s === 'HN').d, '')
})

test('pageDescription handles either attribute order and ignores very short text', () => {
  assert.equal(pageDescription(`<meta content='It&#39;s a long enough description.' property='og:description'/>`), "It's a long enough description.")
  assert.equal(pageDescription('<meta name="description" content="Home">'), '')
  assert.equal(pageDescription('<p>none</p>'), '')
})

test('only public web addresses are fetched for summaries', () => {
  for (const bad of ['http://localhost/x', 'http://127.0.0.1/', 'http://192.168.1.1/', 'http://10.0.0.2/', 'http://169.254.169.254/', 'file:///etc/hosts', 'http://[::1]/', 'nonsense']) assert.equal(isPublicUrl(bad), false, bad)
  assert.equal(isPublicUrl('https://example.com/a'), true)
})
