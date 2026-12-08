# Weed Scout: notes for Claude

A personal THCa deal tracker for one user (in Virginia). Live site: https://rwardensky.github.io/weed-scout/
(GitHub Pages, public repo `rwardensky/weed-scout`). **The repo is public:** never commit keys, tokens, order numbers,
tracking numbers or addresses in plain text. The user's GitHub token for captures lives only in their browsers.

## How it fits together
- `scrape.mjs`: Node 20+ with no dependencies. Reads every store in `vendors.json` and writes `data.json` (items, vendors,
  medians) and `history.json` (price/stock history). Platforms: Shopify (`products.json`), WooCommerce Store API,
  Square, `jsonld` (product pages from sitemaps: Quantum Exotics on Wix, WNC on BigCommerce, Preston, Well Crafted),
  `browser` (captures). Adds shipping-aware $/g (`effPpg`, `shipPrice`), promo codes (`codePpg`), Reddit buzz,
  lab reports matched from store lab pages, strain type/effects, store shipping policy (`noShip`, `shipPolicy`).
  Online THC edibles (`isEdible`, `makeEdible`) are priced per pack and per mg (`thcMg`, `perMg`, deal vs the
  `edible:mg` median); `history.json` `since.edible` keeps ones already listed on the first day from counting as new.
  `cache/` (gitignored) holds raw catalogs, the Reddit archive and page caches. `--only a,b` and `--no-reddit` are handy.
- **Refresh**: the user's desktop PC (always on) runs `local/refresh.ps1` every 2 hours (Task Scheduler, set up with
  `local/setup-runner.ps1`, working in its own clone `~/weed-scout-runner`). The laptop (RYAN_LAPTOP) has the same task
  disabled as a spare: it sleeps, which stalls runs. GitHub's `refresh.yml` is the backup: on its schedule it only
  scrapes when data is over 4 hours old; pushes to `captures/**` always run it. GitHub skips many scheduled runs for
  this repo, so don't count on the schedule.
  `alerts.yml` sends Telegram alerts when the PC pushes `data.json`.
- **Captures** (stores behind bot checks: White Ash Reserve, Crysp, Hello Mary, and the Ayr Carytown menu on
  Dutchie): the user taps a bookmarklet (`bookmarklet.js`, `v: 3`) on the store. It opens `capture.html`, which
  commits `captures/*.json` (and Crysp photo copies in `images/crysp/`) through the GitHub API with the user's token.
  Captures older than 2 days mark items `stale` (unknown stock). **Never work around bot checks or Cloudflare**
  (no curl tricks, no proxies). Arete is left off for that reason.
- **Site**: `index.html` has three tabs (`#deals`, `#suggest`, `#orders`). `index.html` holds the order builder ("Plan an order": styles value / highest quality / budget /
  bulk, strain, store count, min grams, max items, hashmakers only, try something new, swap/remove lines, copy list).
  The main mode toggle has ✨ Best picks / 🏆 Highest quality (S/A, quality ≥ `TOP_Q` 70) / 💸 Budget / 📦 Bulk.
  `suggest.js` holds suggestions and "Shop one store" (one store's best deals plus sample orders; a code typed there is saved in
  `W.settings.codes` and wins in `promoFor`). `orders.js` holds orders and reviews: screenshot import via Tesseract.js in the browser, and an
  encrypted `vault.json` (AES-256-GCM; the key lives in each device's localStorage; the `VAULT_KEY` secret is no longer used).
  `sw.js` gives offline support (network-first, `cache: 'no-cache'`).
- **Tracking was removed on 2026-12-08 at the user's request** (`track.mjs`, `track.yml`, Ship24). The `#orders` tab is
  now "Reviews": every item in a saved order goes straight to "Ready to review". `vault-buzz.json` is frozen (no job
  writes it). **Order photos sent to Claude in chat**: read them, then give the user an add link
  `https://rwardensky.github.io/weed-scout/#add=<base64url of {"orders":[{"store":"<vendor id>","date":"YYYY-MM-DD",
  "total":n,"items":[{"name":"Product - 3.5g","qty":1,"price":n}]}]}>`. Tapping it adds them to the encrypted vault on
  that device (`takeImport` in `orders.js`). Never commit order details in plain text; no order numbers in links.
- **Alerts**: `alerts.mjs` (Telegram: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`) covers drops, restocks, targets,
  watched strains, followed hashmakers and stores, run-out reminders, and the Sunday digest. Messages lead with the
  full checkout price.

## Rules the user set
- Tiers follow the user's list: S/A are always shown, B only when 25%+ under the median. Legendary THC is a pinned D tier
  that shows in Budget/Bulk.
- Ayr prices include the user's 10% veteran discount (vendors.json `local`).
- The user doesn't type secrets into chats and Claude never enters them into websites: Claude opens the page,
  fills names, and the user pastes values.
- Design: colorful cream/gradient theme (the user disliked all-black), with an optional plum night mode.
- Write the user's commits with plain messages; push to `main` (no PR flow here).

## Working locally
- Preview: `node local/serve.mjs` serves the repo at http://localhost:8787.
- Check JS without a browser: `node --check scrape.mjs` and so on; the browser files parse with `new Function(...)`.
- GitHub Pages can serve a cached copy for about 10 minutes after a push; add `?t=` to bust the cache when checking.
