import { cleanHtml, clip } from './parse.mjs'

const MIN_USEFUL = 25

export function pageDescription(html) {
  const found = {}
  for (const [tag] of String(html).matchAll(/<meta\b[^>]*>/gi)) {
    const name = tag.match(/\b(?:name|property)\s*=\s*["']?([\w:.-]+)/i)?.[1]?.toLowerCase()
    const content = tag.match(/\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i)
    if (name && content) found[name] ??= cleanHtml(content[1] ?? content[2])
  }
  const text = [found['og:description'], found['description'], found['twitter:description']].find((d) => d && d.length >= MIN_USEFUL)
  return text ? clip(text, 600) : ''
}

export function isPublicUrl(url) {
  let u
  try { u = new URL(url) } catch { return false }
  if (!/^https?:$/.test(u.protocol)) return false
  const host = u.hostname
  if (host.startsWith('[') || !host.includes('.') || /\.(local|internal|localhost)$/.test(host)) return false
  return !/^(0|10|127)\.|^192\.168\.|^169\.254\.|^172\.(1[6-9]|2\d|3[01])\./.test(host)
}

// Runs `work` over `list`, at most `limit` at a time.
export async function inParallel(list, limit, work) {
  const queue = [...list]
  await Promise.all(Array.from({ length: limit }, async () => {
    while (queue.length) await work(queue.shift())
  }))
}
