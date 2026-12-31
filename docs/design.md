# G2 News: design

Approved in conversation on 2026-12-30.

## What it is

An Even Hub app for Even G2 glasses. It shows headlines from six RSS feeds,
three at a time, each marked with a two-letter source code. Pressing a headline
opens its summary.

| Code | Source |
|---|---|
| HN | Hacker News |
| TM | Techmeme |
| DN | Democracy Now! |
| AR | Ars Technica |
| 4M | 404 Media |
| RW | Rest of World |

## Behaviour

| Gesture | In the list | In a summary |
|---|---|---|
| Swipe | next/previous headline, then the next page | scrolls the text |
| Press | opens the summary | nothing |
| Double press | system exit dialog (Even requires it) | back to the same headline |

- Three headlines per page. Five pages (15 headlines) load at first, and five
  more each time the reader gets near the end, until the feeds run out.
- Sources take turns, so a busy feed cannot bury a quiet one.
- Hacker News has no summaries in its feed. The job uses the linked page's own
  description. If there is none, the app shows the site, points and comments.

## Approaches considered

- **Dashboard widget:** no taps or scrolling, so it cannot do this.
- **App reading feeds directly:** the phone's browser engine blocks five of the six.
- **App plus a hosted server:** works, but it is one more thing to look after.
- **App plus a scheduled GitHub job (chosen):** the job writes one `news.json`,
  and the app reads it. Headlines can be 30 minutes old or more.

## Parts

- `feed/`: Node job. Fetches, cleans and interleaves the feeds, then writes `news.json`.
- `src/reader.ts`: what each gesture does. No SDK or network code.
- `src/layout.ts`: fits text to the display using the glasses' font metrics.
- `src/feed.ts`: downloads `news.json` and keeps the last copy for offline use.
- `src/glasses.ts`: the only file that talks to the Even SDK.
- `src/main.ts`: connects the parts.
- `.github/workflows/feed.yml`: runs the job about every 30 minutes.

## `news.json`

```
{ updated: ISO time,
  sources: { TM: { name, ok, count }, ... },
  items: [ { id, s: "TM", t: headline, d: summary, by: byline, at: ISO time, url } ] }
```

## What must not break

1. One feed is down: keep that source's previous headlines; the others update.
2. Every feed is down: leave the old file alone and fail the job.
3. The phone is offline: show the last saved headlines and say so.
4. A headline is too long: trim it on the page and show it in full in the summary.
5. Fast swiping while the display is still updating: end on the right headline.
