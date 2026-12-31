// Downloads news.json and keeps the last copy so the app still opens offline.
import type { News } from './reader.ts'

export interface Store { get(): Promise<string>; set(value: string): Promise<unknown> }

const KEEP_OFFLINE = 45

function check(value: unknown): News | null {
  const news = value as News | null
  const good = Array.isArray(news?.items) && news.items.length > 0 && news.items.every((i) => typeof i?.t === 'string' && typeof i?.s === 'string')
  return good ? news : null
}

export async function loadNews(url: string, store: Store, fetcher: typeof fetch = fetch): Promise<{ news: News; saved: boolean } | null> {
  try {
    const res = await fetcher(url, { cache: 'no-store', signal: AbortSignal.timeout(12000) })
    const news = res.ok ? check(await res.json()) : null
    if (news) {
      await store.set(JSON.stringify({ ...news, items: news.items.slice(0, KEEP_OFFLINE) })).catch(() => {})
      return { news, saved: false }
    }
  } catch { /* offline or a bad file: fall through to the saved copy */ }
  try {
    const news = check(JSON.parse(await store.get()))
    return news && { news, saved: true }
  } catch {
    return null
  }
}
