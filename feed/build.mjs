import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { SOURCES, HN_EXTRA_URL } from './sources.mjs'
import { cleanHtml, interleave, parseFeed } from './parse.mjs'
import { inParallel, isPublicUrl, pageDescription } from './summaries.mjs'

const plural = (n, word) => `${n} ${word}${Number(n) === 1 ? '' : 's'}`

async function hackerNewsCounts(fetchText) {
  const counts = new Map()
  try {
    const xml = await fetchText(HN_EXTRA_URL)
    for (const [item] of xml.matchAll(/<item>[\s\S]*?<\/item>/g)) {
      const link = item.match(/<comments>([^<]+)/)?.[1]
      const text = cleanHtml(item.match(/<description><!\[CDATA\[([\s\S]*?)\]\]>/)?.[1])
      const points = text.match(/Points: (\d+)/)?.[1]
      const comments = text.match(/# Comments: (\d+)/)?.[1]
      if (link && points && comments) counts.set(link, `${plural(points, 'point')} · ${plural(comments, 'comment')}`)
    }
  } catch { /* counts are a bonus; the stories work without them */ }
  return counts
}

async function finishHackerNews(items, { fetchText, fetchPage, prev }) {
  const known = new Map((prev?.items ?? []).filter((i) => i.s === 'HN' && i.d).map((i) => [i.id, i.d]))
  const counts = await hackerNewsCounts(fetchText)
  await inParallel(items, 8, async (item) => {
    item.by = [item.by, counts.get(item.comments)].filter(Boolean).join(' · ')
    item.d = known.get(item.id) ?? ''
    if (!item.d && isPublicUrl(item.url) && item.url !== item.comments) {
      item.d = await fetchPage(item.url).then(pageDescription).catch(() => '')
    }
    delete item.comments
  })
}

export async function buildNews({ fetchText, fetchPage, prev = null, now = new Date() }) {
  const sources = {}
  const lists = await Promise.all(SOURCES.map(async ({ code, name, url, ranked }) => {
    let items
    let ok = true
    try {
      items = parseFeed(code, await fetchText(url), now)
      if (!ranked) items.sort((a, b) => b.at.localeCompare(a.at))
      if (code === 'HN') await finishHackerNews(items, { fetchText, fetchPage, prev })
    } catch (error) {
      console.error(`${code} failed: ${error.message}`)
      ok = false
      items = (prev?.items ?? []).filter((i) => i.s === code)
    }
    sources[code] = { name, ok, count: items.length }
    return items
  }))
  if (Object.values(sources).every((s) => !s.ok)) throw new Error('Every feed failed; keeping the old file.')
  return { updated: now.toISOString(), sources, items: interleave(lists) }
}

const HEADERS = { 'user-agent': 'Mozilla/5.0 (compatible; g2-news feed reader)', accept: '*/*' }

async function fetchText(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(15000) })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return await res.text()
    } catch (error) {
      if (attempt === 2) throw error
    }
  }
}

// Only the start of a page is read: descriptions are in its head.
async function fetchPage(url) {
  const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(8000) })
  if (!res.ok || !/html/i.test(res.headers.get('content-type') ?? '') || !isPublicUrl(res.url)) return ''
  const decoder = new TextDecoder()
  let html = ''
  for await (const chunk of res.body) {
    html += decoder.decode(chunk, { stream: true })
    if (html.length > 300_000 || /<\/head>/i.test(html)) break
  }
  return html
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const out = resolve(process.argv[2] ?? 'public/news.json')
  const prev = await readFile(out, 'utf8').then(JSON.parse).catch(() => null)
  const news = await buildNews({ fetchText, fetchPage, prev })
  await mkdir(dirname(out), { recursive: true })
  await writeFile(`${out}.tmp`, JSON.stringify(news))
  await rename(`${out}.tmp`, out)
  for (const [code, s] of Object.entries(news.sources)) console.log(`${code} ${s.ok ? 'ok    ' : 'FAILED'} ${s.count} ${s.name}`)
  console.log(`${news.items.length} stories written`)
}
