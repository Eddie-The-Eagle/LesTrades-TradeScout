# 🔭 Lestrades Trade Scout

A userscript for [lestrades.com](https://lestrades.com) that finds fair trades for you, sorts them by how close they are to an even swap, and sets up the offer so you only have to look at the preview and send it.

> **Unofficial. Not affiliated with Lestrades.** It only reads the pages you are already looking at (plus other match pages on the same site) and ticks checkboxes on the offer form. It never sends an offer for you.

<p align="center">
  <img width="900" alt="The Picker on an offer page, with two queued offers on the left" src="screenshots/offer-picker.png" />
</p>

> All screenshots show only the script's own panel and windows, filled with **mock data**: real game names with made-up prices and made-up traders. No real traders or accounts are shown.

---

## What's new in 1.3

- **Auto-update.** Tampermonkey now picks up new versions from this repository by itself.
- **Faster Picker.** Ticking a game responds right away, even with hundreds of games on a side; long lists scroll and filter more smoothly.
- **Exact check for 3 per side and *up to*.** Only games that really appear in a trade within your ratio can be picked.
- **Ticked trades total.** The Trades tab's bottom bar shows how many trades are ticked, what each side gives and the combined ratio.
- **Queue on narrow windows** folds into a small "📋 Queued offers" tab inside the window; click it to open.
- The hide checkboxes in the bottom bar no longer move when you tick something.

## What's new in 1.1

- **One window everywhere.** The offer page now uses the same Match Radar window as the matches pages, with a **Trades** tab and a **🎯 Picker** tab.
- **🎯 Picker.** Choose how many games each side gives (1, 2, 3, *up to 2* or *up to 3*), tick games, and see the best combos and a live ratio as you go. Games that can no longer make a trade in your range are greyed out, or hidden with *Hide out of ratio*.
- **Picker across all traders** on the matches page: tick a game you want and see every trader who can do a trade with it, grouped by trade.
- **Queue several offers** to the same trader. The queue sits next to the window with each trade's ratio, the totals and the value left over. Tick two or more to **combine** them, ✎ to edit one, ✕ to remove one.
- **Preview** sets the offer up on the same page when there is one, and opens one tab per offer when there are several.
- `/matches/?u=…` (one trader's matches) uses the same layout as the offer page.
- Less jumping around: the window keeps its size and the lists keep their place while you tick.

---

## Features

### Match Radar window

| Tab | Where | What it does |
|---|---|---|
| **Trades** / **Traders** | everywhere | The best trades in your ratio range. On an offer page: the trades with this trader, grouped by the game you give. On the matches page: one card per trader. Tick several trades (☑) that don't share a game to put them in one offer. |
| **🎯 Picker** | everywhere | Pick your own trade: 1, 2, 3, *up to 2* or *up to 3* games per side, best combos for what you ticked, live ratio. |
| **🔑 By my item** | matches pages | Pick one of your games or items and see everything you could get for it, and which traders offer it. |
| **🎮 By their item** | matches pages | Pick a game you want and see what you could give for it. |

Every trade shows its ratio, *what you get ÷ what you give*, and lists are sorted closest to 1.00 (an even swap) first. The range is yours to set (default 0.7–1.3).

**Trades** on an offer page:

<img width="800" alt="Trades tab on an offer page" src="screenshots/offer-trades.png" />

**🎯 Picker on the matches page**: tick a game you want; the traders who can do a trade with it are listed underneath, grouped by trade:

<img width="800" alt="Picker across all traders on the matches page" src="screenshots/radar-picker.png" />

**Traders** ranks every trader by their best trade:

<img width="800" alt="Traders tab" src="screenshots/radar-traders.png" />

**🔑 By my item** / **🎮 By their item**:

<img width="800" alt="By my item tab" src="screenshots/radar-by-my-item.png" />

<img width="800" alt="By their item tab" src="screenshots/radar-by-their-item.png" />

### The Picker in detail

- **Shape**: *You give* and *They give* each take 1, 2, 3, *up to 2* or *up to 3*. *Up to 2* on both sides covers 1:1, 1:2, 2:1 and 2:2 at once.
- **Best combos** are the closest trades that include what you ticked. Click one to tick exactly those games; click it again to clear.
- **→ 1.08** next to a game is the ratio you'd get by adding it.
- **Sort order** in each list: ticked first, then games that still fit, then name-filter misses, then out of ratio, then games already used by another selection. Highest price first within each group.
- **Greyed out** means the game can't be part of a trade in your range any more. On the matches page this is checked per trader: a game only stays pickable if one trader can do the whole trade.
- **Game counts** next to each list. When a long list is cut off it says so, and typing a name searches all of them.

### Queue and Preview (offer page)

- **＋ Add to queue** keeps the current trade and lets you build the next one for the same trader.
- The queue shows every offer with its own ratio, plus *you give / they give in total*, the total ratio and the value left over.
- **Combine ticked offers** merges two or more queued offers into one. **✎** puts an offer back into the Picker to change it. **✕** removes it.
- **👁 Preview**: one offer is ticked on this page and the site's own *Preview offer* opens. Several offers open one tab each.

### Panel

<p align="center">
  <img width="320" alt="Match Radar panel" src="screenshots/radar-panel.png" />
</p>

- Ratio range and games per side.
- **Game / item filter**: skip region-locked games, only trades with keys/items, only trades with games, hide names containing words (e.g. *soundtrack, dlc*).
- **Trader filter**: hide retraders, resellers, likely resellers, traders with no status, or other statuses. Remembered.
- **Custom prices** for games without one, or to override one. A small ✎ next to any price edits it on the spot.
- Every game name opens its Steam page; the small `gg` badge opens it on GG.deals; ⇆ jumps to every trader for that game.

---

## Install

1. Install a userscript manager, for example [Tampermonkey](https://www.tampermonkey.net/) or [Violentmonkey](https://violentmonkey.github.io/).
2. Open the script and let the manager install it:

   **[`LesTrades-TradeScout.user.js`](LesTrades-TradeScout.user.js)**

3. Open any offer page or matches page on lestrades.com. A panel appears on the right.

The script only runs on `lestrades.com`.

---

## Using it

### Offer page

1. Click **📡 Show trades**.
2. Either tick one or more trades in **Trades**, or build your own in **🎯 Picker**.
3. Optional: **＋ Add to queue** and build the next offer.
4. Press **👁 Preview**, check the site's preview and send the offer yourself.

### Matches page

1. Open the matches page. The page you opened loads by itself.
2. Click **⬇ Load more trades** to bring in more pages. It loads a few pages at a time; the line underneath shows how many pages and traders are loaded.
3. Browse with **📡 Show trades**, **🔑 By my item**, **🎮 By their item** or **🎯 Picker (all traders)**.
4. **Prepare offer ↗** opens that trader's offer page with the trade ticked, ready to preview.

---

## Loading and the cache

Match Radar loads trader lists one after another, slowly and on purpose, so it stays gentle on the site. Loading a page of traders takes a few minutes. If the site ever asks it to slow down, it stops and tells you; what is already loaded is kept.

To avoid loading the same things twice, the script remembers what it has loaded for about a day. Opening a page you've already seen is quick.

If you change your own wishes or tradables on Lestrades, press **🗑 Clear cache** so the next load starts fresh. Your custom prices are never affected.

---

## Good to know

- **Prices** come from the page. Games without a price are skipped until you give them a custom price. Two traders' pages can show a slightly different price for the same game (for example when one was loaded earlier); each trade uses that trader's own prices.
- **Trader type** (reseller, retrader and so on) uses the status the site shows. If a trader has none, the script may mark them *likely reseller* when they have a very large stock or a lot of finished offers. That is a guess.
- Very large lists are trimmed to keep the page responsive. The Picker tells you when that happens.
- The script depends on how Lestrades currently looks. If the site changes, parts of it may stop working.

---

## FAQ

<details>
<summary><b>Does it send offers for me?</b></summary>

No. It ticks the boxes and opens the site's own preview. You check it and send the offer yourself.
</details>

<details>
<summary><b>What does the ratio mean?</b></summary>

Ratio = what you get ÷ what you give. 1.00 is an even swap. Above 1 you receive more value than you give, below 1 you receive less.
</details>

<details>
<summary><b>A game I expected is missing or greyed out. Why?</b></summary>

Usually one of these:

- It has no price yet. Set a custom price in the panel.
- No trade with it fits your ratio range and the shape you picked. Widen Min/Max, or try *up to 2* / *up to 3*.
- It's already used by another selected or queued trade (*Hide in trade*).
- The trade would mix a very cheap and a very expensive game, which the script leaves out unless you ticked them yourself.
- On the matches page: the trader is hidden by the trader filter, or the game is region-locked and *Skip region-locked games* is on.
</details>

<details>
<summary><b>Why does Match Radar take a while?</b></summary>

It loads each trader's list slowly on purpose so it doesn't put load on the site. Anything already loaded is remembered, so going back to it is quick.
</details>

<details>
<summary><b>The results look out of date after I changed my wishes or tradables.</b></summary>

Press **🗑 Clear cache** in the Match Radar panel. The script can't see changes you make on the site until it loads things again. The same applies if you switch accounts in the same browser.
</details>

<details>
<summary><b>Prepare offer or Preview opened the page but nothing was ticked.</b></summary>

The status line on the offer page says what it couldn't find. Tick the games yourself and click Preview offer. This can happen if the trader's lists changed since you loaded them. Press **Clear cache** and try again.
</details>

<details>
<summary><b>Is it allowed to use a script like this?</b></summary>

I can't speak for the site. The script only reads pages you open and never submits anything for you, but check Lestrades' own rules if you are unsure.
</details>

<details>
<summary><b>It stopped working after a site update.</b></summary>

The script depends on Lestrades' current layout, so a redesign can break parts of it. When you report a problem, say which page it was (offer or matches), which options you used, and include any message from the status line.
</details>

---

## Privacy

Everything runs in your browser. The script only talks to `lestrades.com` and opens Steam or GG.deals only when you click a link. Your settings, custom prices, queue and the remembered data stay on your computer. Nothing is sent anywhere else.

---

## Author

Made by **eddie-the-eagle**.

## License

Licensed under the **GNU General Public License v3.0 or later** (GPL-3.0-or-later). See [LICENSE](LICENSE).

In short: you are free to use, modify and share this script. If you share a modified version, it has to stay under the same license and come with its source. It comes with no warranty.
