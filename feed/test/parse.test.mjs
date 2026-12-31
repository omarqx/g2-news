import test from 'node:test'
import assert from 'node:assert/strict'
import { cleanHtml, cleanTitle, clip, interleave, parseFeed } from '../parse.mjs'

const rss = (items) => `<?xml version="1.0"?><rss version="2.0"><channel><title>x</title>${items}</channel></rss>`

test('cleanHtml keeps paragraphs, drops tags and decodes entities', () => {
  assert.equal(cleanHtml('<p>One &amp; two&nbsp;&hellip;</p>\n <p>It&#8217;s <b>three</b></p>'), 'One & two …\nIt’s three')
})

test('cleanHtml drops emoji and invisible characters the glasses cannot draw', () => {
  assert.equal(cleanHtml('Launch 🚀 day\u200b ❤️ now'), 'Launch day now')
})

test('cleanTitle keeps angle brackets that are part of the headline', () => {
  assert.equal(cleanTitle('Using &lt;canvas&gt; in <em>2026</em>'), 'Using <canvas> in 2026')
})

test('clip cuts at a sentence when it can, otherwise at a word', () => {
  assert.equal(clip('First sentence here. Second sentence is long.', 30), 'First sentence here.')
  assert.equal(clip('alpha beta gamma delta', 13), 'alpha beta…')
  assert.equal(clip('short', 30), 'short')
})

test('Techmeme: byline leaves the headline, summary loses the repeated headline', () => {
  const [item] = parseFeed('TM', rss(`<item><title>Big &quot;deal&quot; (EU) signed (Ann Lee/Reuters)</title>
    <link>https://www.techmeme.com/1/p1#a1</link><pubDate>Wed, 30 Dec 2026 23:15:01 -0500</pubDate>
    <description><![CDATA[<A HREF="https://news.example/a?x=1"><IMG SRC="i.jpg"></A> <P>Ann Lee / <A HREF="https://r.example/">Reuters</A>:<BR>
    <SPAN STYLE="x"><B><A HREF="https://news.example/a?x=1">Big deal signed</A></B></SPAN>&nbsp; &mdash;&nbsp; The deal is done &hellip; </P>]]></description></item>`))
  assert.equal(item.t, 'Big "deal" (EU) signed')
  assert.equal(item.by, 'Ann Lee/Reuters')
  assert.equal(item.d, 'The deal is done …')
  assert.equal(item.url, 'https://news.example/a?x=1')
  assert.equal(item.at, '2026-12-31T04:15:01.000Z')
  assert.equal(item.s, 'TM')
})

test('Democracy Now: double-escaped paragraphs become plain text', () => {
  const [item] = parseFeed('DN', rss(`<item><title>A title</title><link>http://d.example/1</link>
    <pubDate>Wed, 30 Dec 2026 08:36:03 -0500</pubDate>
    <description>First part.&lt;/p&gt; &lt;p&gt;Trump&amp;#8217;s plan &amp;amp; more.</description></item>`))
  assert.equal(item.d, 'First part.\nTrump’s plan & more.')
})

test('Hacker News: the "Comments" link is not a summary', () => {
  const [item] = parseFeed('HN', rss(`<item><title>Show HN: Thing</title><link>https://www.thing.example/x</link>
    <pubDate>Wed, 30 Dec 2026 22:47:32 +0000</pubDate><comments>https://news.ycombinator.com/item?id=7</comments>
    <description><![CDATA[<a href="https://news.ycombinator.com/item?id=7">Comments</a>]]></description></item>`))
  assert.equal(item.d, '')
  assert.equal(item.by, 'thing.example')
  assert.equal(item.comments, 'https://news.ycombinator.com/item?id=7')
})

test('items with no title are skipped and a missing date does not crash', () => {
  const items = parseFeed('RW', rss(`<item><title></title><link>https://a.example/1</link></item>
    <item><title>Kept</title><link>https://a.example/2</link></item>`), new Date('2026-12-30T00:00:00Z'))
  assert.equal(items.length, 1)
  assert.equal(items[0].at, '2026-12-30T00:00:00.000Z')
})

test('a page that is not a feed throws', () => {
  assert.throws(() => parseFeed('AR', '<html><body>Blocked</body></html>'), /no items/)
})

test('interleave takes turns and drops the same article from a second source', () => {
  const mk = (s, n, url) => ({ s, t: `${s}${n}`, url: url ?? `https://${s}.example/${n}` })
  const out = interleave([
    [mk('TM', 1), mk('TM', 2, 'https://same.example/story?utm_source=rss'), mk('TM', 3)],
    [mk('4M', 1, 'https://same.example/story/')],
    [mk('RW', 1), mk('RW', 2)],
  ])
  assert.deepEqual(out.map((i) => i.t), ['TM1', '4M1', 'RW1', 'TM3', 'RW2'])
})
