# G2 News

Headlines from six RSS feeds on Even G2 glasses, three at a time. Each has a
two-letter source code. Press a headline to read its summary.

| Gesture | In the list | In a summary |
|---|---|---|
| Swipe | next or previous headline | scroll |
| Press | open the summary | |
| Double press | exit | back to the list |
| Swipe up at the very top | check for new stories | |

Sources: TM Techmeme, HN Hacker News, DN Democracy Now!, AR Ars Technica,
4M 404 Media, RW Rest of World.

## Try it on this computer

```bash
npm install
npm run feed    # downloads the news into public/news.json
npm run dev     # leave this running
npm run sim     # in a second terminal: opens the glasses simulator
```

## Try it on your glasses

The phone and this computer must be on the same Wi-Fi.

1. Sign in at https://hub.evenrealities.com/login with your Even account, then
   close the Even phone app fully and open it again.
2. Run `npm run feed`, then `npm run dev`, and leave it running.
3. In a second terminal, run `npm run qr`.
4. In the phone app, open the Even Hub tab, tap Scan QR and scan the code.

This only works while the computer is on, and the news is as old as your last
`npm run feed`.

## Use it anywhere

1. Put this folder in a **public** GitHub repository, on a branch named `main`.
   The job in `.github/workflows/feed.yml` then runs about every 30 minutes and
   saves the news to a branch named `feed`.
2. In the repository's Actions tab, check that "Update the news" has finished.
3. Copy `.env.example` to `.env` and put in your GitHub name and repository.
4. If this is your own copy, change `package_id` in `app.json` to something like
   `com.yourname.news` (lowercase letters and numbers only).
5. Run `npm run pack`. It creates `g2-news.ehpk`.
6. Upload that file in the Even Hub developer portal and promote it to Beta with
   yourself as a tester. Private builds do not appear in the glasses menu.

GitHub can pause scheduled jobs in a public repository after 60 days without
activity. If the news stops updating, turn the job back on in the Actions tab.

## Change the sources

Edit `feed/sources.mjs`. The order there is the order the sources take turns in.
RSS 2.0 feeds work; Atom feeds, such as The Register's, do not yet.

## Check it

```bash
npm test
npm run check
```
