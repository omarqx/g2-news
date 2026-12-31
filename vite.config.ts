import { readFileSync } from 'node:fs'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ command, mode }) => {
  if (command === 'build') {
    // A packaged app has no local news.json, so it must know the public address, and app.json must allow it.
    const url = loadEnv(mode, process.cwd()).VITE_FEED_URL
    if (!url) throw new Error('Set VITE_FEED_URL in .env first (see README).')
    const allowed: string[] = JSON.parse(readFileSync('app.json', 'utf8')).permissions[0].whitelist
    if (!allowed.includes(new URL(url).origin)) throw new Error(`Add ${new URL(url).origin} to the whitelist in app.json.`)
  }
  return {
    base: './',
    // public/ holds the local news.json for development; it must not ship inside the app.
    publicDir: command === 'serve' ? 'public' : false,
    build: { target: 'es2022' },
  }
})
