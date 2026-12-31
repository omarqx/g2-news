import { createHash } from 'node:crypto'
import { XMLParser } from 'fast-xml-parser'
import { decodeHTML } from 'entities'

// The glasses hold just under 1,000 bytes per text, headline included.
const MAX_SUMMARY = 780
const parser = new XMLParser({ ignoreAttributes: true, parseTagValue: false, trimValues: true })

function tidy(text) {
  return text
    .normalize('NFC')
    .replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\uFE0E\uFE0F\u200B-\u200F\u2060\uFEFF\u00AD]/gu, (c) => (/[™®©▶]/u.test(c) ? c : ''))
    .replace(/[\u2010\u2011]/g, '-')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ *\n[\n ]*/g, '\n')
    .trim()
}

export function cleanHtml(html) {
  const text = String(html ?? '')
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/\s+/g, ' ')
    .replace(/<\/p>|<br\s*\/?>|<\/li>|<\/h\d>/gi, '\n')
    .replace(/<[^>]*>/g, '')
  return tidy(decodeHTML(text))
}

// Headlines are plain text, so only formatting tags are removed: "<canvas>" can be part of one.
export function cleanTitle(title) {
  const text = decodeHTML(String(title ?? '')).replace(/<\/?(em|i|b|strong|span|cite|q|sup|sub|code)\b[^>]*>/gi, '')
  return tidy(text.replace(/\s+/g, ' '))
}

export function clip(text, max) {
  if (text.length <= max) return text
  const cut = text.slice(0, max)
  const sentence = Math.max(...['. ', '! ', '? ', '.\n', '.” ', '." '].map((end) => {
    const at = cut.lastIndexOf(end)
    return at < 0 ? -1 : at + end.trimEnd().length
  }))
  if (sentence >= max * 0.5) return cut.slice(0, sentence)
  const space = cut.lastIndexOf(' ')
  return `${cut.slice(0, space > 0 ? space : max - 1).replace(/[\s,;:–—-]+$/, '')}…`
}

const siteOf = (url) => {
  try { return new URL(url).hostname.replace(/^www\./, '') } catch { return '' }
}

const isoDate = (value, fallback) => {
  const date = new Date(value ?? NaN)
  return (Number.isNaN(date.getTime()) ? fallback : date).toISOString()
}

const special = {
  TM(item, raw) {
    // Headline ends with "(Author/Outlet)"; the description repeats the headline before a dash.
    const byline = item.t.match(/^(.*\S)\s+\(([^()]*(?:\([^()]*\)[^()]*)*)\)$/)
    if (byline) { item.t = byline[1]; item.by = byline[2] }
    const html = String(raw.description ?? '')
    const article = html.match(/href="(https?:\/\/(?!www\.techmeme\.com)[^"]+)"/i)
    if (article) item.url = decodeHTML(article[1])
    const body = html.split(/<\/SPAN>\s*(?:&nbsp;|\s)*&mdash;/i)[1]
    item.d = clip(cleanHtml(body), MAX_SUMMARY)
  },
  HN(item, raw) {
    item.d = ''
    item.by = siteOf(item.url)
    item.comments = String(raw.comments ?? '')
  },
}

export function parseFeed(code, xml, now = new Date()) {
  const items = [parser.parse(xml)?.rss?.channel?.item ?? []].flat()
  if (!items.length) throw new Error(`${code}: no items in the feed`)
  return items.flatMap((raw) => {
    const t = cleanTitle(raw.title)
    if (!t) return []
    const url = String(raw.link ?? '')
    const item = {
      id: `${code}-${createHash('sha1').update(String(raw.guid || raw.comments || url || t)).digest('hex').slice(0, 10)}`,
      s: code,
      t,
      d: clip(cleanHtml(raw.description), MAX_SUMMARY),
      by: cleanTitle([raw['dc:creator'] ?? ''].flat().join(', ')),
      at: isoDate(raw.pubDate, now),
      url,
    }
    special[code]?.(item, raw)
    return [item]
  })
}

function articleKey(url) {
  try {
    const u = new URL(url)
    for (const key of [...u.searchParams.keys()]) if (/^utm_|^ref$|^accessToken$|^leadSource$/i.test(key)) u.searchParams.delete(key)
    return u.hostname.replace(/^www\./, '') + u.pathname.replace(/\/$/, '') + u.search
  } catch { return url }
}

// One story from each source in turn. A story two sources share goes to whichever comes up first;
// the other source uses its turn on its next story.
export function interleave(lists) {
  const queues = lists.map((list) => [...list])
  const seen = new Set()
  const out = []
  while (queues.some((q) => q.length)) {
    for (const queue of queues) {
      while (queue.length) {
        const item = queue.shift()
        const key = articleKey(item.url)
        if (seen.has(key)) continue
        seen.add(key)
        out.push(item)
        break
      }
    }
  }
  return out
}
