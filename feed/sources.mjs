// The order here is the order the sources take turns in.
export const SOURCES = [
  { code: 'TM', name: 'Techmeme', url: 'https://www.techmeme.com/feed.xml' },
  { code: 'HN', name: 'Hacker News', url: 'https://news.ycombinator.com/rss', ranked: true },
  { code: 'DN', name: 'Democracy Now!', url: 'https://www.democracynow.org/democracynow.rss' },
  { code: 'AR', name: 'Ars Technica', url: 'https://feeds.arstechnica.com/arstechnica/index' },
  { code: '4M', name: '404 Media', url: 'https://www.404media.co/rss/' },
  { code: 'RW', name: 'Rest of World', url: 'https://restofworld.org/feed/latest' },
]

// Hacker News' own feed has no points or comment counts; this one does.
export const HN_EXTRA_URL = 'https://hnrss.org/frontpage?count=50'
