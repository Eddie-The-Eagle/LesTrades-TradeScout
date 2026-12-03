// ==UserScript==
// @name         Lestrades Trade Scout
// @namespace    https://lestrades.com/
// @author       eddie-the-eagle
// @version      1.3
// @description  Finds fair trades on lestrades.com, sorted by how close they are to an even swap (ratio = what you get ÷ what you give). Match Radar on offer and matches pages: trades per trader, By my item / By their item, and a Picker to build 1, 2, 3 or "up to" N games per side with best combos and a live ratio. Queue several offers to one trader, combine them, and preview each in its own tab. Never sends an offer for you.
// @match        https://lestrades.com/*
// @match        https://www.lestrades.com/*
// @homepageURL  https://github.com/Eddie-The-Eagle/LesTrades-TradeScout
// @updateURL    https://raw.githubusercontent.com/Eddie-The-Eagle/LesTrades-TradeScout/main/LesTrades-TradeScout.user.js
// @downloadURL  https://raw.githubusercontent.com/Eddie-The-Eagle/LesTrades-TradeScout/main/LesTrades-TradeScout.user.js
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_addStyle
// @grant        GM_openInTab
// ==/UserScript==

(function () {
    'use strict';

    console.log("[Trade Scout] Script initialized (v1.3).");

    // =====================================================================
    // Shared helpers
    // =====================================================================

    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const byId = id => document.getElementById(id);

    // Lestrade's own stylesheet hides plain <select> boxes (it swaps them for its custom dropdowns),
    // centres text and restyles checkboxes. Undo that inside our panel and results window only.
    const ST_CSS = `
        #smart-trade-panel, #st-trade-modal { text-align: left !important; line-height: 1.35; }
        #smart-trade-panel *, #st-trade-modal * { box-sizing: border-box; text-align: inherit; }
        #smart-trade-panel select, #st-trade-modal select {
            display: inline-block !important; visibility: visible !important; opacity: 1 !important;
            position: static !important; height: auto !important; min-height: 24px;
            -webkit-appearance: menulist !important; appearance: auto !important;
            background: #1a1a2b !important; color: #fff !important; border: 1px solid #555 !important;
            border-radius: 4px; padding: 3px 4px; font-size: 12px; max-width: 100%;
        }
        #smart-trade-panel select { display: block !important; width: 100% !important; }
        #smart-trade-panel select option, #st-trade-modal select option { background: #1a1a2b; color: #fff; }
        #smart-trade-panel input[type="checkbox"], #st-trade-modal input[type="checkbox"] {
            display: inline-block !important; visibility: visible !important; opacity: 1 !important;
            position: relative !important; -webkit-appearance: none !important; appearance: none !important;
            width: 14px !important; height: 14px !important; margin: 0 5px 0 0 !important; top: 0 !important; flex: none; vertical-align: middle; align-self: center;
            background: #1a1a2b !important; border: 1px solid #556 !important; border-radius: 3px !important;
            cursor: pointer; transition: background .12s, border-color .12s;
        }
        #smart-trade-panel input[type="checkbox"]:hover, #st-trade-modal input[type="checkbox"]:hover { border-color: #4e9af1 !important; }
        #smart-trade-panel input[type="checkbox"]:checked, #st-trade-modal input[type="checkbox"]:checked {
            background: #4e9af1 url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'%3E%3Cpath d='M2.5 6.5l2.5 2.5 4.5-5' fill='none' stroke='white' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") center / 10px 10px no-repeat !important;
            border-color: #4e9af1 !important;
        }
        #smart-trade-panel input[type="number"], #st-trade-modal input[type="number"] {
            display: inline-block !important; visibility: visible !important;
        }
        #st-trade-modal label { display: flex; }
        /* Lestrade's stylesheet draws its own checkmarks with ::before/::after; those escape to the corner of our window */
        #smart-trade-panel *::before, #smart-trade-panel *::after,
        #st-trade-modal *::before, #st-trade-modal *::after { content: none !important; display: none !important; }
        #st-trade-modal .st-inline-label, #smart-trade-panel .st-inline-label { display: inline-flex !important; align-items: center; gap: 4px; }
        /* a label that holds a checkbox: box and text on one centred line */
        #smart-trade-panel label:has(> input[type="checkbox"]) { display: flex !important; align-items: center; line-height: 1.2; }
        /* a game / trade / card that is already used by the offer: a striped, "disabled" looking box (clicking it still swaps) */
        #st-trade-modal input.st-clash:not(:checked) {
            border: 1px solid #445 !important;
            background: repeating-linear-gradient(135deg, #2c2c40 0 3px, #14141f 3px 6px) !important;
        }
        /* best-combo rows: lighter than the card behind them, and a clear hover */
        #st-trade-modal .st-free-combo:hover { background: #3b3b60 !important; border-color: #4e9af1 !important; }
        /* the combo that is ticked right now */
        #st-trade-modal .st-free-combo.on { background: #1f4170 !important; border-color: #4e9af1 !important; box-shadow: inset 4px 0 0 #4e9af1; font-weight: bold; }
        #st-queue .st-queue-edit { color: #777; cursor: pointer; font-size: 13px; line-height: 1; padding: 2px 4px; border-radius: 3px; user-select: none; }
        #st-queue .st-queue-edit:hover { color: #fff; background: #4e9af1; }
        #st-queue .st-queue-del { color: #777; cursor: pointer; font-size: 13px; line-height: 1; padding: 2px 4px; border-radius: 3px; user-select: none; }
        #st-queue .st-queue-del:hover { color: #fff; background: #e74c3c; }
        #st-queue button:disabled { opacity: 0.4; cursor: default !important; }
        .st-q-fold { display: none; }
        .st-q-row { display: flex; justify-content: space-between; }
        a.st-steam { color: inherit; text-decoration: none; border-bottom: 1px dotted currentColor; cursor: pointer; }
        a.st-gg { margin-left: 4px; padding: 0 3px; font-size: 9px; font-weight: bold; color: #8ab4f8; border: 1px solid #556; border-radius: 3px; text-decoration: none; vertical-align: middle; }
        button.st-edit { background: none; border: none; padding: 0 2px; margin-left: 2px; cursor: pointer; font-size: 11px; color: #777; }
        .st-fr-l { display: flex; align-items: center; gap: 6px; min-width: 0; }
        .st-fr-l input.st-free { width: 15px; height: 15px; cursor: pointer; flex: none; }
        .st-fr-n { font-size: 12px; color: #fff; }
        .st-fr-p.m { color: #28a745; } .st-fr-p.t { color: #e74c3c; }
        .st-free-proj { display: inline-block; min-width: 46px; text-align: right; font-size: 10px; color: #888; white-space: nowrap; }
        .st-free-row { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 4px; background: #1a1a2b; padding: 6px 8px; border-radius: 4px; border: 1px solid #2a2a40; cursor: pointer;
            content-visibility: auto; contain-intrinsic-size: auto 34px; }
        @media (max-width: 1740px) {
            #st-queue { right: auto !important; left: 8px; top: 48px !important; margin: 0 !important; z-index: 5; max-height: calc(100% - 120px) !important; box-shadow: 0 6px 24px rgba(0,0,0,.6); }
            #st-queue .st-q-head { cursor: pointer; }
            #st-queue .st-q-fold { display: inline; color: #888; margin-left: 6px; }
            #st-queue:not(.st-open) { width: auto !important; padding: 6px 10px !important; }
            #st-queue:not(.st-open) .st-q-body, #st-queue:not(.st-open) #st-queue-clear { display: none; }
            #st-queue:not(.st-open) .st-q-head { margin-bottom: 0 !important; }
        }
        #st-radar-body.st-fill { display: flex; flex-direction: column; }
        #st-radar-body.st-fill > div:not(#st-radar-loadnote) { flex: 1; min-height: 0; display: flex; flex-direction: column; }
        .st-fill .st-free-wrap, .st-fill .st-fp-main, .st-fill .st-fp-box { flex: 1; min-height: 0; display: flex; flex-direction: column; }
        .st-fill .st-fp-cols { flex: 1; min-height: 200px; align-items: stretch !important; }
        .st-fill .st-fp-col { display: flex; flex-direction: column; min-height: 0; }
        /* too little room: the window scrolls instead of the lists squashing into what is below them */
        .st-fill .st-free-list { height: auto !important; flex: 1; min-height: 120px; }
        #st-radar-body.st-fill > div.st-free-wrap, .st-fill .st-free-wrap { min-height: 520px !important; }
        #st-radar-body.st-fill > div:has(> .st-free-wrap) { min-height: 520px !important; }
        .st-fill #st-free-chips, .st-fill #st-free-chips-title, .st-fill #st-free-live { flex-shrink: 0; }
        .st-fill .st-fp-main { margin-bottom: 0 !important; }
        #st-radar-body.st-fill > div#st-xp-results { flex: 0 0 auto; max-height: 38%; overflow-y: auto; }
        .st-unavail { display: none !important; } /* hide options that are not available */
        [data-collapsed="1"] { display: none !important; }
        .st-collapse { cursor: pointer; user-select: none; }
    `;
    if (typeof GM_addStyle === 'function') {
        GM_addStyle(ST_CSS);
    } else {
        const style = document.createElement('style');
        style.textContent = ST_CSS;
        (document.head || document.documentElement).appendChild(style);
    }

    let customPrices = GM_getValue('st_custom_prices', {});
    // offer page: hide what cannot be used instead of greying it – split in "already selected elsewhere" and "out of ratio / no longer fits"
    const hideOn = () => isOfferPage() && !!(radarSettings.hideRatio || radarSettings.hideSelected);
    const hideBy = (selected, ratio) => (isOfferPage() || radarTab === 'xpicker') && ((!!selected && !!radarSettings.hideSelected) || (!!ratio && !!radarSettings.hideRatio));
    const COMBO_SHOW = 5; // best combos shown (with hide-unavailable, the next ones in the ratio take the place of hidden ones)
    let conflictKeys = new Set(); // offer page: games ('m'/'t' + id) already used by the current selection
    // ---------- Custom prices ----------

    function normTitle(t) {
        return (t || '').toLowerCase().replace(/\s+/g, ' ').trim();
    }

    // Normalised lookup map, rebuilt only after a price changes
    let priceMap = null;
    const buildPriceMap = () => (priceMap = new Map(Object.entries(customPrices).map(([k, v]) => [normTitle(k), v])));

    // Exact (case-insensitive) title match only, so a price for "Half-Life 2"
    // never leaks onto "Half-Life 2: Episode One"
    function getCustomPrice(title) {
        const t = normTitle(title);
        if (!t) return null;
        const v = (priceMap || buildPriceMap()).get(t);
        return v === undefined ? null : v;
    }

    // Sets (number) or removes (null) the custom price for a title and saves it
    function setCustomPrice(title, val) {
        const t = normTitle(title);
        Object.keys(customPrices).forEach(k => { if (normTitle(k) === t) delete customPrices[k]; });
        if (val !== null) customPrices[title] = val;
        priceMap = null;
        GM_setValue('st_custom_prices', customPrices);
    }

    function getRatioLimits() {
        return {
            min: parseFloat(byId('st-min-ratio')?.value) || 0.7,
            max: parseFloat(byId('st-max-ratio')?.value) || 1.3
        };
    }

    // How far a ratio is from a perfectly even trade (1.00); used for sorting
    const comboRowStyle = 'display: flex; align-items: center; gap: 8px; width: 100%; box-sizing: border-box; text-align: left; background: #2e2e4a; color: #fff; border: 1px solid #45456b; border-radius: 4px; padding: 6px 10px; margin-bottom: 4px; cursor: pointer; font-size: 11px;';
    const comboFit = ratio => { const r = parseFloat(ratio); return `<span style="flex: none; min-width: 34px; text-align: right; font-weight: bold; color: ${Math.abs(r - 1) <= 0.05 ? '#4cc07a' : '#e0b040'};">${r.toFixed(2)}</span>`; };
    const comboCut = 'min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;';

    function closeness(ratio) {
        return Math.abs(parseFloat(ratio) - 1);
    }

    // Titles are stable for a row, so they are computed once
    const titleCache = new WeakMap();
    function getCleanTitle(el) {
        let t = titleCache.get(el);
        if (t === undefined) {
            t = computeCleanTitle(el);
            titleCache.set(el, t);
        }
        return t;
    }

    function computeCleanTitle(el) {
        let text = "";

        const c999 = el.querySelector('.c999');
        if (c999) {
            const clone = c999.cloneNode(true);
            clone.querySelectorAll('a, table, span.store, span.cred, i, br, div').forEach(node => node.remove());
            text = clone.textContent.trim();
        }

        if (!text || text.length < 2) {
            const gdata = el.querySelector('.gdata');
            if (gdata) {
                const strong = gdata.querySelector('strong');
                text = strong ? strong.innerText : gdata.innerText;
            } else {
                const label = el.querySelector('label') || el;
                const clone = label.cloneNode(true);
                clone.querySelectorAll('a, table, span, input, br, i, div').forEach(node => node.remove());
                text = clone.textContent.trim();
            }
        }

        if (!text || text.length < 2) {
            const link = el.querySelector('a[href*="/game/"]');
            if (link) text = link.innerText.trim();
        }

        return text.replace(/[↗★⇄]/g, '').replace(/\s*\d+\.\d+\s*$/, '').replace(/\(\s*\)/g, '').trim();
    }

    // Price shown on the page itself (data-rv or data-gg), ignoring custom prices
    function getSitePrice(el) {
        const rv = el.getAttribute('data-rv');
        if (rv) {
            const cents = parseInt(rv, 10);
            if (!isNaN(cents) && cents > 0) return cents / 100;
        }

        const link = el.querySelector('a[data-gg]');
        if (link) {
            const gg = link.getAttribute('data-gg');
            const parts = gg.split(',');
            if (parts.length > 0) {
                const cents = parseInt(parts[0], 10);
                if (!isNaN(cents) && cents > 0) return cents / 100;
            }
        }
        return 0;
    }

    // A row is a game if it links to a game/app page; anything else (TF2 keys, gems, gift cards…) is an item
    // On Lestrade's every real game's ↗ link carries data-appid / data-gg; items such as
    // "TF2 key" link to /game/… too but have neither, and show their amount as <span class="qs">x4</span>.
    const appIdCache = { t: 0, v: false };
    function pageHasAppIds() {
        if (Date.now() - appIdCache.t > 2000) {
            appIdCache.t = Date.now();
            appIdCache.v = !!document.querySelector('#new-offer [data-appid], .tradside [data-appid], .wishside [data-appid]');
        }
        return appIdCache.v;
    }
    function isGameElement(el) {
        if (el.querySelector('[data-appid], a[data-gg], a[href*="store.steampowered.com/"]')) return true;
        if (el.querySelector('.qs')) return false;
        if (pageHasAppIds()) return false;
        // Other layouts: fall back to "has a game link and no amount box"
        if (el.querySelector('a[href*="/game/"], a[href*="/app/"]')) return true;
        return !el.querySelector('input[type="number"], select');
    }

    // The amount field for a row: one inside the row, or Lestrade's form field amount[ID] / dol[ID]
    // (ID = the row's checkbox value), which the site adds once the item is ticked.
    // The form's amount[ID] / dol[ID] fields are indexed once (searching the whole form for every row was quadratic).
    // The index is short-lived because the site adds a field when a row is ticked; code that ticks rows resets it.
    const qtyMap = { t: 0, form: null, map: null };
    function qtyFieldFor(form, id) {
        const now = Date.now();
        if (qtyMap.form !== form || !qtyMap.map || now - qtyMap.t > 1000) {
            const map = new Map();
            form.querySelectorAll('[name^="amount["], [name^="dol["]').forEach(f => {
                if (f.classList.contains('st-amount')) return;
                const m = /^(?:amount|dol)\[(.*)\]$/.exec(f.name);
                if (m && !map.has(m[1])) map.set(m[1], f);
            });
            qtyMap.form = form; qtyMap.map = map; qtyMap.t = now;
        }
        return qtyMap.map.get(id) || null;
    }
    function getQtyControl(el) {
        const own = el.querySelector('input[type="number"], select');
        if (own) return own;
        const id = getRowCheckbox(el)?.value;
        if (!id) return null;
        return qtyFieldFor(el.closest('form') || document, id);
    }

    // How many of this item are available
    function getAmount(el) {
        // Lestrade's shows the amount as <span class="qs">x4</span>
        const qs = el.querySelector('.qs');
        if (qs) {
            const m = qs.textContent.match(/(\d+)/);
            if (m && +m[1] > 0) return +m[1];
        }
        const ctrl = getQtyControl(el);
        if (ctrl) {
            if (ctrl.tagName === 'SELECT') {
                const nums = [...ctrl.options].map(o => parseInt(o.value || o.textContent, 10)).filter(n => !isNaN(n));
                if (nums.length) return Math.max(1, ...nums);
            } else {
                const max = parseInt(ctrl.getAttribute('max'), 10);
                if (!isNaN(max) && max > 0) return max;
            }
        }
        const text = (el.textContent || '').replace(/\s+/g, ' ');
        const m = text.match(/(?:^|[^a-z0-9])[x×]\s?(\d{1,4})\b/i) ||
                  text.match(/\b(\d{1,4})\s?[x×](?:\s|$)/i) ||
                  text.match(/\b(?:qty|quantity|amount|count)\s*[:=]?\s*(\d{1,4})\b/i);
        const n = m ? parseInt(m[1], 10) : 1;
        return n > 0 ? n : 1;
    }

    // Steam store link for a row: a store link on the page, else an app/sub id found in any link,
    // data attribute or Steam image on the row. Null if none (we fall back to a Steam search).
    function getSteamUrl(el) {
        const store = el.querySelector('a[href*="store.steampowered.com/app/"], a[href*="store.steampowered.com/sub/"]');
        if (store) return store.href;
        for (const a of el.querySelectorAll('a[href]')) {
            const m = a.href.match(/\/(app|sub|bundle)\/(\d+)/);
            if (m) return `https://store.steampowered.com/${m[1]}/${m[2]}/`;
        }
        const idEl = el.matches('[data-appid]') ? el : el.querySelector('[data-appid]');
        if (idEl && /^\d+$/.test(idEl.getAttribute('data-appid'))) return `https://store.steampowered.com/app/${idEl.getAttribute('data-appid')}/`;
        for (const img of el.querySelectorAll('img[src]')) {
            const m = img.src.match(/\/(apps|subs)\/(\d+)\//);
            if (m) return `https://store.steampowered.com/${m[1] === 'apps' ? 'app' : 'sub'}/${m[2]}/`;
        }
        return null;
    }

    function steamUrlFor(g) {
        return g.steamUrl || `https://store.steampowered.com/search/?term=${encodeURIComponent(g.title)}`;
    }

    // Game name that opens its Steam page in a new tab (styled like the surrounding text)
    function gameLink(g) {
        const exact = !!g.steamUrl;
        const lt = !exact && g.lestradesUrl ? ` data-lt="${esc(g.lestradesUrl)}"` : '';
        return `<a href="${esc(steamUrlFor(g))}"${lt} data-exact="${exact ? 1 : 0}" target="_blank" rel="noopener noreferrer" class="st-steam" title="Open on Steam (new tab)">${esc(g.title)}</a>${ggLink(g)}`;
    }

    // ---- GG.deals link: exact page when the site gives us the slug, otherwise looked up from the game's Lestrade's page ----
    const ggLookup = GM_getValue('st_gg_lookup', {});
    function ggLink(g) {
        if (!g || g.isGame === false) return '';
        const cached = g.lestradesUrl && ggLookup[g.lestradesUrl];
        const href = g.ggu ? `https://gg.deals/game/${g.ggu}/` : cached || `https://gg.deals/games/?title=${encodeURIComponent(g.title)}`;
        const lt = !g.ggu && !cached && g.lestradesUrl ? ` data-lt="${esc(g.lestradesUrl)}"` : '';
        return `<a href="${esc(href)}"${lt} class="st-gg" target="_blank" rel="noopener noreferrer" title="Open on GG.deals (new tab)">gg</a>`;
    }

    // Opens a link whose real target must be looked up from the game's Lestrade's page first (result cached)
    function openLookup(link, cache, cacheKey, extract) {
        const lt = link.dataset.lt;
        if (!lt || (cacheKey === 'st_steam_lookup' && link.dataset.exact === '1')) { window.open(link.href, '_blank', 'noopener'); return; }
        if (cache[lt]) { window.open(cache[lt], '_blank', 'noopener'); return; }
        const win = window.open('about:blank', '_blank'); // opened now so the popup blocker allows it
        fetch(lt, { credentials: 'same-origin' })
            .then(r => r.text())
            .then(html => {
                const url = extract(html) || link.href; // nothing found: search page
                if (url !== link.href) { cache[lt] = url; GM_setValue(cacheKey, cache); }
                if (win) { try { win.opener = null; } catch (e) {} win.location.href = url; }
                else window.open(url, '_blank', 'noopener');
            })
            .catch(() => { if (win) win.location.href = link.href; });
    }
    const steamLookup = GM_getValue('st_steam_lookup', {});
    const extractGg = html => {
        const m1 = html.match(/https?:\/\/(?:www\.)?gg\.deals\/game\/[a-z0-9-]+\/?/i);
        const m2 = html.match(/data-ggu="([a-z0-9-]+)"/i);
        return m1 ? m1[0] : m2 ? `https://gg.deals/game/${m2[1]}/` : null;
    };
    const extractSteam = html => {
        const store = html.match(/store\.steampowered\.com\/(app|sub|bundle)\/(\d+)/);
        const appid = html.match(/data-appid="(\d+)"/);
        return store ? `https://store.steampowered.com/${store[1]}/${store[2]}/` : appid ? `https://store.steampowered.com/app/${appid[1]}/` : null;
    };
    // One click handler for both kinds of look-up links
    function handleLookupClick(e) {
        const link = e.target.closest && e.target.closest('a.st-steam, a.st-gg');
        if (!link) return false;
        e.preventDefault();
        e.stopPropagation();
        if (link.classList.contains('st-gg')) openLookup(link, ggLookup, 'st_gg_lookup', extractGg);
        else openLookup(link, steamLookup, 'st_steam_lookup', extractSteam);
        return true;
    }

    // ---- Price with a small ✎ that edits the custom price right there ----
    let afterPriceEdit = () => {};
    function pTag(title, shown, unit) {
        if (unit === undefined) unit = shown;
        const custom = getCustomPrice(title) !== null;
        return `($<span class="st-pv">${shown.toFixed(2)}</span><button type="button" class="st-edit" data-title="${esc(title)}" data-unit="${unit}" title="${custom ? 'Custom price (click to change)' : 'Edit price'}"${custom ? ' style="color:#f39c12"' : ''}>✎</button>)`;
    }
    function startPriceEdit(btn) {
        const pv = btn.previousElementSibling;
        if (!pv || !pv.classList.contains('st-pv')) return;
        const title = btn.dataset.title, unit = parseFloat(btn.dataset.unit) || 0;
        const input = document.createElement('input');
        input.type = 'number'; input.step = '0.01'; input.min = '0'; input.value = unit.toFixed(2); input.placeholder = 'price';
        input.style.cssText = 'width:66px; padding:1px 3px; background:#1a1a2b; color:#fff; border:1px solid #4e9af1; border-radius:3px; font-size:12px;';
        pv.replaceWith(input);
        btn.style.display = 'none';
        let done = false;
        const finish = save => {
            if (done) return;
            done = true;
            const raw = input.value.trim();
            const val = parseFloat(raw);
            const had = getCustomPrice(title) !== null;
            const unchanged = !save || (raw !== '' && val === unit && !had) || (raw === '' && !had);
            if (unchanged) { input.replaceWith(pv); btn.style.display = ''; return; }
            setCustomPrice(title, raw !== '' && !isNaN(val) && val >= 0 ? val : null);
            afterPriceEdit(title);
        };
        input.addEventListener('keydown', ev => { ev.stopPropagation(); if (ev.key === 'Enter') finish(true); else if (ev.key === 'Escape') finish(false); });
        input.addEventListener('click', ev => ev.stopPropagation());
        input.addEventListener('blur', () => finish(true));
        input.focus(); input.select();
    }
    document.addEventListener('click', e => {
        const btn = e.target.classList && e.target.classList.contains('st-edit') ? e.target : null;
        if (!btn) return;
        e.preventDefault(); e.stopPropagation();
        startPriceEdit(btn);
    }, true);

    function getSideElements(isMySide) {
        // A game row is any row with a price attribute OR its own checkbox,
        // so games without a price (no data-rv) are still found
        // ...and rows with an amount selector, so items like keys are included too
        const isGameRow = el => el.hasAttribute('data-rv') || el.querySelector('input[type="checkbox"], input[type="number"], select');

        const userSides = document.querySelectorAll('#new-offer .user-side');
        if (userSides.length >= 2) {
            const targetSideContainer = userSides[isMySide ? 1 : 0];
            if (targetSideContainer) {
                return Array.from(targetSideContainer.querySelectorAll('tr, li')).filter(isGameRow);
            }
        }

        const rows = isMySide
            ? [...document.querySelectorAll('.tradside tr')].filter(isGameRow).concat([...document.querySelectorAll('fieldset.tradables li')])
            : [...document.querySelectorAll('.wishside tr')].filter(isGameRow);
        return [...new Set(rows)];
    }

    function getRowCheckbox(el) {
        return el.querySelector('input[type="checkbox"]') || el.closest('tr, li')?.querySelector('input[type="checkbox"]') || null;
    }

    // Skip groups with an extreme price gap between their cheapest and most expensive game
    function hasExtremeDisparity(group) {
        if (group.length < 2) return false;
        let hi = -Infinity, lo = Infinity;
        for (const g of group) { if (g.price > hi) hi = g.price; if (g.price < lo) lo = g.price; }
        return hi > lo * 3.2 && (hi - lo) > 4.50;
    }

    // All combinations of exactly k items
    function combinationsExact(arr, k) {
        const out = [];
        const cur = [];
        const walk = start => {
            if (cur.length === k) { out.push([...cur]); return; }
            for (let i = start; i <= arr.length - (k - cur.length); i++) {
                cur.push(arr[i]);
                walk(i + 1);
                cur.pop();
            }
        };
        walk(0);
        return out;
    }

    function nCr(n, r) {
        if (r > n) return 0;
        let x = 1;
        for (let i = 1; i <= r; i++) x = x * (n - r + i) / i;
        return Math.round(x);
    }

    // First index in a sorted array whose value is >= v
    function lowerBound(arr, v) {
        let lo = 0, hi = arr.length;
        while (lo < hi) {
            const mid = (lo + hi) >> 1;
            if (arr[mid] < v) lo = mid + 1; else hi = mid;
        }
        return lo;
    }

    // Indices of the k values closest to target (sorted array), staying inside [lo, hi]
    function nearestK(sorted, target, lo, hi, k) {
        let r = lowerBound(sorted, target), l = r - 1;
        const out = [];
        while (out.length < k) {
            const lOk = l >= 0 && sorted[l] >= lo;
            const rOk = r < sorted.length && sorted[r] <= hi;
            if (!lOk && !rOk) break;
            if (lOk && (!rOk || target - sorted[l] <= sorted[r] - target)) out.push(l--);
            else out.push(r++);
        }
        return out;
    }

    // Finds the site's own "Preview offer" button (never one of ours)
    function findPreviewButton() {
        const exact = document.querySelector('#new-offer button.preview-offer, button.preview-offer');
        if (exact) return exact;
        const panel = byId('smart-trade-panel');
        const candidates = [...document.querySelectorAll('button, input[type="submit"], input[type="button"], a')]
            .filter(el => !(panel && panel.contains(el)) && !el.closest('#st-trade-modal'))
            .filter(el => /preview/i.test((el.value || el.textContent || '').trim()));
        return candidates.find(el => /preview\s*offer/i.test(el.value || el.textContent)) || candidates[0] || null;
    }

    // Every game checkbox on both sides of the page (unique)
    function getAllPageGameCheckboxes() {
        const boxes = new Set();
        [true, false].forEach(side => getSideElements(side).forEach(el => {
            const cb = el.querySelector('input[type="checkbox"]') || el.closest('tr, li')?.querySelector('input[type="checkbox"]');
            if (cb) boxes.add(cb);
        }));
        return boxes;
    }

    // Unticks everything else, ticks exactly these games/items (with amounts) and clicks Preview offer.
    // Used by the results window and by "Prepare offer" from the Match Radar.
    async function setupOfferOnPage(myGames, theirGames) {
        const status = byId('st-status') || { innerText: '' };
        status.innerText = "Setting up the offer...";

        const allGames = [...myGames, ...theirGames];

        // Group copies of the same page row: row element -> how many we need
        const rows = new Map();
        allGames.forEach(g => {
            const key = g.element || g;
            if (!rows.has(key)) rows.set(key, { game: g, count: 0 });
            rows.get(key).count++;
        });

        const wanted = new Set(allGames.map(g => g.checkbox).filter(Boolean));
        const wantedRows = new Set([...rows.keys()]);
        const missing = [];
        const amountWarnings = [];

        const fire = el => {
            el.dispatchEvent(new Event('input', { bubbles: true }));
            el.dispatchEvent(new Event('change', { bubbles: true }));
        };
        const setQty = (ctrl, n) => {
            if (ctrl.tagName === 'SELECT') {
                const opt = [...ctrl.options].find(o => parseInt(o.value || o.textContent, 10) === n);
                if (!opt) return false;
                ctrl.value = opt.value;
            } else {
                ctrl.value = String(n);
            }
            fire(ctrl);
            return true;
        };

        qtyMap.t = 0;
        // 1. Untick every other game/item on the page (and zero out other amount selectors)
        for (const cb of getAllPageGameCheckboxes()) {
            if (cb.checked && !wanted.has(cb)) {
                cb.click();
                await sleep(40);
            }
        }
        [true, false].forEach(side => getSideElements(side).forEach(el => {
            if (wantedRows.has(el) || getRowCheckbox(el)) return;
            const ctrl = getQtyControl(el);
            if (ctrl && parseInt(ctrl.value, 10) > 0) {
                const min = ctrl.getAttribute && ctrl.getAttribute('min');
                if (ctrl.tagName === 'SELECT' || min === null || min === '' || +min <= 0) setQty(ctrl, 0);
            }
        }));

        // 2. Tick exactly this trade's games/items and set amounts
        document.querySelectorAll('input.st-amount').forEach(i => i.remove()); // amounts from an earlier preview
        for (const { game, count } of rows.values()) {
            if (!game.checkbox && !(game.element && getQtyControl(game.element))) {
                missing.push(game.title);
                continue;
            }
            if (game.checkbox && !game.checkbox.checked) {
                game.checkbox.click();
                await sleep(80);
            }
            // Look again after ticking: the site may add its own amount field now
            qtyMap.t = 0;
            const ctrl = game.element ? getQtyControl(game.element) : game.qtyControl;
            if (ctrl) {
                if (!setQty(ctrl, count)) amountWarnings.push(`${game.title} ×${count}`);
            } else if (count > 1) {
                // No amount field on the page: send Lestrade's amount[ID] with the form ourselves
                const form = byId('new-offer');
                const id = game.checkbox?.value;
                if (form && id) {
                    const hidden = document.createElement('input');
                    hidden.type = 'hidden';
                    hidden.className = 'st-amount';
                    hidden.name = `amount[${id}]`;
                    hidden.value = String(count);
                    form.appendChild(hidden);
                } else {
                    amountWarnings.push(`${game.title} ×${count}`);
                }
            }
        }

        // The site may redraw rows or drop a tick while we work (a 3-game offer ended up as 2/3): check that every
        // wanted box is really ticked, looking the box up again by its value if the page replaced it, and retry
        const liveBox = g => {
            const cb = g.checkbox;
            if (!cb) return null;
            if (cb.isConnected) return cb;
            return cb.value ? document.querySelector(`#new-offer input[type="checkbox"][value="${CSS.escape(cb.value)}"]`) : null;
        };
        const stillOff = () => [...rows.values()].map(r => r.game).filter(g => { const cb = liveBox(g); return g.checkbox && !(cb && cb.checked); });
        for (let pass = 0; pass < 3 && stillOff().length; pass++) {
            await sleep(200);
            for (const g of stillOff()) { const cb = liveBox(g); if (cb) { cb.click(); await sleep(150); } }
        }
        const off = stillOff();
        if (off.length) {
            status.innerText = `Couldn't keep these ticked: ${off.map(g => g.title).join(', ')}. Tick them yourself, then click Preview offer.`;
            return;
        }

        // Each side has a "N of the M items above" dropdown (select[name=quant_from] / quant_to): the site only offers
        // that many of the ticked games, so set it to all of them (otherwise 3 ticked games become "2 of the 3")
        const setQuant = (isMine, n) => {
            const sides = document.querySelectorAll('#new-offer .user-side');
            let sel = sides.length >= 2 ? sides[isMine ? 1 : 0].querySelector('.quants select') : null;
            sel = sel || document.querySelector(`#new-offer select[name="${isMine ? 'quant_from' : 'quant_to'}"]`);
            if (!sel || !n) return;
            const opts = [...sel.options].map(o => parseInt(o.value, 10)).filter(v => !isNaN(v));
            const v = opts.includes(n) ? n : Math.max(...opts.filter(x => x <= n), 0);
            if (!v || String(v) === sel.value) return;
            sel.value = String(v);
            fire(sel);
            const shown = sel.parentElement && sel.parentElement.querySelector('.sbox .display .text'); // the site's styled copy of the dropdown
            if (shown) { shown.textContent = String(v); shown.title = String(v); }
        };
        await sleep(150);
        setQuant(true, new Set(myGames.map(g => g.element || g)).size);
        setQuant(false, new Set(theirGames.map(g => g.element || g)).size);

        if (missing.length) {
            status.innerText = `Couldn't find a checkbox for: ${missing.join(', ')}. Tick it yourself, then click Preview offer.`;
            return;
        }
        if (amountWarnings.length) {
            status.innerText = `Couldn't set the amount for: ${amountWarnings.join(', ')}. Set it yourself, then click Preview offer.`;
            return;
        }

        // 3. Open the site's preview
        await sleep(250);
        const previewBtn = findPreviewButton();
        if (!previewBtn) {
            status.innerText = "Games ticked, but the Preview offer button wasn't found. Click it on the page yourself.";
            return;
        }
        const label = list => {
            const counts = new Map();
            list.forEach(g => counts.set(g.title, (counts.get(g.title) || 0) + 1));
            return [...counts].map(([t, n]) => n > 1 ? `${t} ×${n}` : t).join(' + ');
        };
        status.innerText = `Opening preview: ${label(myGames)} ⇄ ${label(theirGames)}`;
        previewBtn.click();
    }

    // =====================================================================
    // Match Radar: /matches/ pages (one trader or the big list of everyone)
    // =====================================================================

    const RADAR_KEY = 'st_radar_settings';
    const radarSettings = Object.assign(
        { min: 0.7, max: 1.3, maxSide: 2, hideShady: true, hideRatio: true, hideSelected: true, skipLocked: false, onlyItems: false, onlyGames: false, excludeWords: '', sort: 'best', search: '' },
        GM_getValue(RADAR_KEY, {})
    );
    let radarTraders = [];
    let radarTab = 'traders';
    let radarItemResults = [];
    const radarItemChoice = { id: '', qty: 1 };
    const radarTheirChoice = { id: '', qty: 1 };
    let radarFind = '', radarPrevTab = null;
    let radarItemShown = 25, radarItemSort = 'fit', radarItemFilter = '', radarTraderShown = 40;

    function saveRadarSettings() { GM_setValue(RADAR_KEY, radarSettings); }

    // Game / item filter: names containing any of the comma-separated words are left out everywhere
    let excludeList = [];
    function setExclude() {
        excludeList = String(radarSettings.excludeWords || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
    }
    const gameExcluded = e => excludeList.length > 0 && excludeList.some(w => e.title.toLowerCase().includes(w));
    // Short summary next to the collapsed "Game / item filter" header
    function updateItemsNote() {
        const el = byId('st-items-note');
        if (!el) return;
        const n = [radarSettings.skipLocked, radarSettings.onlyItems, radarSettings.onlyGames, excludeList.length > 0].filter(Boolean).length;
        el.textContent = n ? `${n} active` : 'nothing hidden';
    }
    const hasValue = e => priceOf(e) > 0; // anything without a value is left out of the matches

    // ---- Trader filters (remembered) ----
    // Hides whole traders everywhere: badges on the page, trader cards, item results, progress counts.
    // radarShady() is the single "is this trader hidden" check, so extending it covers every view.
    const FILTER_KEY = 'st_trader_filters';
    const KIND_DEFS = [
        { key: 'retrader', label: 'Retraders', color: '#8e44ad' },
        { key: 'reseller', label: 'Resellers', color: '#d35400' },
        { key: 'likely',   label: 'Likely resellers', color: '#b9770e' },
        { key: 'nostatus', label: 'No status', color: '#3d566e' },
        { key: 'other',    label: 'Other statuses', color: '#2e7d5b' }
    ];
    // kinds = hidden kind keys, blocked = { traderId: name } hidden by hand
    const savedFilters = GM_getValue(FILTER_KEY, {});
    const trFilters = {
        kinds: Array.isArray(savedFilters.kinds) ? savedFilters.kinds : ['nostatus'], // first run: traders without a status start hidden
        blocked: savedFilters.blocked && typeof savedFilters.blocked === 'object' ? savedFilters.blocked : {}
    };
    function filteredOut(t) {
        if (t.isOffer) return false; // the single trader of an offer page is never filtered out
        return !!trFilters.blocked[t.u] || trFilters.kinds.includes(traderKind(t).key);
    }

    // Collapsible sections (remembered). The header text always stays visible.
    const colState = Object.assign({ filters: false, prices: false, items: false }, GM_getValue('st_collapsed', {}));
    function applyCollapse() {
        document.querySelectorAll('[data-sec-body]').forEach(el => {
            if (colState[el.dataset.secBody]) el.setAttribute('data-collapsed', '1'); else el.removeAttribute('data-collapsed');
        });
        document.querySelectorAll('[data-sec-ico]').forEach(el => { el.textContent = colState[el.dataset.secIco] ? '▸' : '▾'; });
    }
    document.addEventListener('click', e => {
        const h = e.target.closest && e.target.closest('.st-collapse');
        if (!h || e.target.closest('button, input, select')) return;
        const sec = h.dataset.sec;
        colState[sec] = !colState[sec];
        GM_setValue('st_collapsed', colState);
        applyCollapse();
    });
    const radarShady = t => filteredOut(t);

    function renderFilterControls() {
        const counts = {};
        radarTraders.forEach(t => { const k = traderKind(t).key; counts[k] = (counts[k] || 0) + 1; });
        const chips = KIND_DEFS.map(d => {
            const off = trFilters.kinds.includes(d.key);
            return `<button type="button" class="st-flt" data-act="kind" data-k="${d.key}" title="${off ? 'Hidden – click to show' : 'Shown – click to hide'}" style="margin:2px 4px 2px 0; padding:2px 8px; border-radius:12px; cursor:pointer; font-size:11px; border:1px solid ${d.color}; border-left:3px solid ${d.color}; background:${off ? '#2a1a1a' : '#2a2a40'}; color:${off ? '#e07b7b' : '#fff'}; ${off ? 'text-decoration:line-through;' : ''}">${off ? '🚫 ' : ''}${d.label} · ${counts[d.key] || 0}</button>`;
        }).join('');
        const blocked = Object.entries(trFilters.blocked);
        const hiddenN = radarTraders.filter(filteredOut).length;
        const btn = 'padding:2px 8px; background:#33334d; color:#8ab4f8; border:1px solid #556; border-radius:4px; cursor:pointer; font-size:11px;';
        return `<div style="margin-bottom:8px; font-size:12px;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:3px;">
                <b class="st-collapse" data-sec="filters" title="Click to collapse / expand"><span data-sec-ico="filters">${colState.filters ? '▸' : '▾'}</span> Trader filter</b>
                <span style="color:#aaa; font-size:11px;">${hiddenN ? `hiding ${hiddenN} of ${radarTraders.length}` : 'nothing hidden'}</span>
            </div>
            <div data-sec-body="filters" ${colState.filters ? 'data-collapsed="1"' : ''} style="background:#2a2a40; border:1px solid #444; border-radius:4px; padding:4px;">
            <div>${chips}</div>
            ${blocked.length ? `<div style="margin-top:4px; color:#aaa; font-size:11px;">Hidden by you:
                ${blocked.map(([u, n]) => `<button type="button" class="st-flt" data-act="unblock" data-u="${esc(u)}" title="Click to show again" style="margin:2px 3px 2px 0; padding:1px 7px; background:#2a1a1a; color:#e07b7b; border:1px solid #633; border-radius:10px; cursor:pointer; font-size:11px;">✕ ${esc(n)}</button>`).join('')}
                <button type="button" class="st-flt" data-act="unblock-all" style="${btn}">Clear</button></div>` : ''}
            </div>
        </div>`;
    }
    function renderFilterBars() {
        const el = byId('st-radar-filters'); // the side panel copy; the results window redraws its own with its body
        if (el) el.innerHTML = renderFilterControls();
    }
    function saveFilters() {
        GM_setValue(FILTER_KEY, trFilters);
        updateRadarBadges();
        renderFilterBars();
        const visible = radarTraders.filter(t => !radarShady(t));
        const status = byId('st-status');
        if (status) status.innerText = `${visible.filter(t => t.dealCount).length} of ${visible.length} traders have trades in your ratio.`;
        updateProgress();
        refreshLoadButton();
        if (byId('st-trade-modal')) renderRadarBodyKeep();
    }
    document.addEventListener('click', e => {
        const b = e.target.closest && e.target.closest('button.st-flt');
        if (!b) return;
        const act = b.dataset.act;
        if (act === 'kind') {
            const i = trFilters.kinds.indexOf(b.dataset.k);
            if (i >= 0) trFilters.kinds.splice(i, 1); else trFilters.kinds.push(b.dataset.k);
        } else if (act === 'unblock') delete trFilters.blocked[b.dataset.u];
        else if (act === 'unblock-all') trFilters.blocked = {};
        else if (act === 'block') trFilters.blocked[b.dataset.u] = b.dataset.name;
        else return;
        e.preventDefault();
        saveFilters();
    });

    // Custom price wins over the site (GG.deals) price
    function priceOf(e) {
        const c = getCustomPrice(e.title);
        return c !== null ? c : e.sitePrice;
    }

    // One column of a trader's match table ("Wished" = theirs, "Tradables" = mine)
    function parseMatchCell(td, isMine) {
        const entries = new Map();
        if (!td) return { entries: [], more: null };
        td.querySelectorAll('a[href*="/game/"]').forEach(a => {
            if (a.closest('.cusnote, .show-more')) return;
            const m = (a.getAttribute('href') || '').match(/\/game\/(\d+)/);
            if (!m) return;
            const gameId = m[1];
            const title = a.textContent.replace(/\s+/g, ' ').trim();
            const gg = a.getAttribute('data-gg');
            const cents = gg ? parseInt(gg, 10) : NaN;
            const appid = a.getAttribute('data-appid');
            const subid = a.getAttribute('data-subid');

            // Tags after the link, up to the line break: amount, estimated value, notes, region locks…
            let qty = 1, cusval = null;
            const notes = [], flags = [], warns = [];
            for (let n = a.nextSibling; n && n.nodeName !== 'BR'; n = n.nextSibling) {
                if (n.nodeType !== 1) continue;
                if (n.matches('a[href*="/game/"]')) break;
                const cl = n.classList;
                if (cl.contains('qs')) { qty = parseInt(n.textContent.replace(/\D/g, ''), 10) || 1; continue; }
                if (cl.contains('qinf')) continue;
                if (cl.contains('cusval')) { cusval = parseFloat(n.textContent.replace(/[^\d.]/g, '')) || null; continue; }
                if (cl.contains('cusnote')) {
                    const t = n.textContent.replace(/\s+/g, ' ').trim();
                    if (t) notes.push({ text: t, byThem: cl.contains('tag-want') });
                    continue;
                }
                if (cl.contains('cred')) { warns.push(n.textContent.replace(/\s+/g, ' ').trim()); continue; }
                n.querySelectorAll('span[title]').forEach(sp => flags.push(sp.textContent.replace(/\s+/g, ' ').trim()));
            }

            if (entries.has(gameId)) { entries.get(gameId).amount += qty; return; } // listed twice = more copies
            entries.set(gameId, {
                gameId, title, isMine,
                sitePrice: cents > 0 ? cents / 100 : 0,
                isGame: !!(gg || appid || subid),
                amount: qty, cusval, notes, flags, warns,
                ggu: a.getAttribute('data-ggu') || null,
                locked: flags.some(f => /lock/i.test(f)),
                steamUrl: appid ? `https://store.steampowered.com/app/${appid}/` : subid ? `https://store.steampowered.com/sub/${subid}/` : null,
                lestradesUrl: new URL(a.getAttribute('href'), location.origin).href
            });
        });
        const more = td.querySelector('.show-more');
        const moreLink = more?.querySelector('a');
        return {
            entries: [...entries.values()],
            more: moreLink ? { url: new URL(moreLink.getAttribute('href'), location.origin).href, count: +((more.textContent.match(/(\d+)\s+more/) || [])[1] || 0) } : null
        };
    }

    function parseTraders(root) {
        return [...root.querySelectorAll('h1.trader')].map((h1, idx) => {
            let table = h1.nextElementSibling;
            while (table && !table.matches('table.matches')) {
                if (table.matches('h1.trader')) { table = null; break; }
                table = table.nextElementSibling;
            }
            if (!table) return null;
            const offerA = h1.querySelector('a[href*="/offer/?u="]');
            const u = offerA ? ((offerA.getAttribute('href') || '').match(/u=(\d+)/) || [])[1] : null;
            const profA = h1.querySelector('a[href^="/@"]');
            const text = h1.textContent.replace(/\s+/g, ' ');
            const rows = table.querySelectorAll('tr');
            const cells = rows[0] ? rows[0].children : [];
            const theirs = parseMatchCell(cells[0], false);
            const mine = parseMatchCell(cells[1], true);
            return {
                idx, u, h1, iconKey: iconKeyOf(h1),
                name: profA ? profA.textContent.trim() : `User ${u}`,
                profile: profA ? new URL(profA.getAttribute('href'), location.origin).href : null,
                done: +((text.match(/\((\d+) offers? completed/) || [])[1] || 0),
                last: ((text.match(/last (.+?)\)/) || [])[1] || '').trim(),
                status: (() => {
                    // any element in the header whose tooltip talks about the status; else the words themselves in the header text
                    const el = [...h1.querySelectorAll('[title]')].find(x => /status/i.test(x.getAttribute('title')));
                    let s = (el ? el.getAttribute('title') : '').replace(/^\s*Trader status:?\s*/i, '').trim();
                    if (s) learnIcon(iconKeyOf(h1), s);
                    if (!s) {
                        // widest net: the whole header's HTML (text, tooltips, class names, icon names), minus the trader's own profile link
                        let html = h1.outerHTML;
                        if (profA) html = html.replace(profA.outerHTML, '');
                        const m = html.match(/re-?trader|resell(?:er)?/i);
                        if (m) s = /^re-?trader/i.test(m[0]) ? 'Retrader' : 'Reseller';
                    }
                    return s;
                })(),
                balance: (text.match(/Lest balance: \$([\d.]+)/) || [])[1] || null,
                shady: /Didn't set a trader status/.test(text) || table.classList.contains('hide'),
                history: rows[1] ? rows[1].textContent.replace(/\s+/g, ' ').trim() : '',
                theirs: theirs.entries, mine: mine.entries,
                theirsMore: theirs.more, mineMore: mine.more,
                host: cells[1] || table, // where our badge lives: never inside the site's own header
                deep: false, deals: [], families: [], dealCount: 0, closest: null,
                stale: true, _keys: null
            };
        }).filter(t => t && t.u);
    }

    // Normalised titles a trader's lists contain (lets a price edit recompute only the traders it touches)
    function traderTitleKeys(t) {
        if (!t._keys) t._keys = new Set([...t.mine, ...t.theirs].map(e => normTitle(e.title)));
        return t._keys;
    }

    // Everything one side could put in a trade: single games, item amounts, and (optionally) pairs
    function bundleOptions(entries, maxSide, filter) {
        const singles = [];
        entries.forEach(e => {
            const p = priceOf(e);
            if (!(p > 0) || (filter && !filter(e)) || gameExcluded(e)) return;
            if (radarSettings.onlyGames && !e.isGame) return;
            const maxQ = e.isGame ? 1 : Math.min(e.amount || 1, 10);
            for (let q = 1; q <= maxQ; q++) singles.push({ parts: [{ e, q }], value: p * q, hasItem: !e.isGame });
        });
        const out = singles.slice();
        if (maxSide >= 2 && singles.length <= 60) {
            for (let i = 0; i < singles.length; i++) {
                for (let j = i + 1; j < singles.length; j++) {
                    const a = singles[i], b = singles[j];
                    if (a.parts[0].e === b.parts[0].e) continue;
                    out.push({ parts: [a.parts[0], b.parts[0]], value: a.value + b.value, hasItem: a.hasItem || b.hasItem });
                }
            }
        }
        return out;
    }

    const bundleSig = b => b.parts.map(p => p.e.gameId + 'x' + p.q).sort().join('+');

    // Keeps the list narrow: per thing you give, a few single games first, and a pair only when it is very close to 1.00
    function pruneOptions(cands, maxSingles = 3, maxPairs = 2, pairTight = 0.08, sigOf = d => bundleSig(d.get)) {
        cands.sort((a, b) => a.score - b.score);
        const out = [], used = new Set();
        let singles = 0, pairs = 0;
        for (const d of cands) {
            const sig = sigOf(d);
            if (used.has(sig)) continue;
            if (d.get.parts.length + d.give.parts.length > 2) {
                if (pairs >= maxPairs || closeness(d.ratio) > pairTight) continue;
                pairs++;
            } else {
                if (singles >= maxSingles) continue;
                singles++;
            }
            used.add(sig);
            out.push(d);
        }
        return out;
    }

    function computeTraderDeals(t) {
        const { min, max } = getRatioLimits();
        const maxSide = isOfferPage() ? 1 : radarSettings.maxSide; // offer page: pairs live in the 🎯 pickers
        const give = bundleOptions(t.mine, maxSide);
        const get = bundleOptions(t.theirs, maxSide, e => !(radarSettings.skipLocked && e.locked)).sort((a, b) => a.value - b.value);
        const values = new Float64Array(get.map(g => g.value));
        const families = [];
        let closest = null;

        for (const g of give) {
            if (!(g.value > 0)) continue;
            const lo = g.value * min, hi = g.value * max;
            const i = lowerBound(values, lo);
            const cands = [];
            for (let k = Math.max(0, i - 1); k < get.length && values[k] <= hi; k++) {
                const r = get[k].value / g.value;
                const deal = { give: g, get: get[k], ratio: r };
                if (!closest || closeness(r) < closeness(closest.ratio)) closest = deal;
                if (r < min || r > max) continue;
                if (radarSettings.onlyItems && !g.hasItem && !get[k].hasItem) continue;
                deal.score = closeness(r) + 0.04 * (g.parts.length + get[k].parts.length - 2);
                cands.push(deal);
            }
            if (!closest && get.length) {
                const j = Math.min(i, get.length - 1);
                closest = { give: g, get: get[j], ratio: get[j].value / g.value };
            }
            const options = pruneOptions(cands);
            if (options.length) families.push({ give: g, options });
        }
        families.sort((a, b) => a.options[0].score - b.options[0].score);
        t.families = families.slice(0, 40);
        t.deals = t.families.flatMap(f => f.options); // flat list, in display order (Prepare buttons point into it)
        t.dealCount = t.deals.length;
        t.closest = t.dealCount ? null : closest;
        t.stale = false;
    }

    // scope: undefined = every trader (settings changed), a normalised title = only traders listing it (price edit),
    // 'stale' = only traders that were loaded but not computed yet
    function radarRecompute(scope) {
        radarTraders.forEach(t => {
            if (scope === undefined || (scope === 'stale' ? t.stale : traderTitleKeys(t).has(scope))) computeTraderDeals(t);
        });
        updateRadarBadges();
        renderRadarPriceList();
        const visible = radarTraders.filter(t => !radarShady(t));
        const withDeals = visible.filter(t => t.dealCount);
        const status = byId('st-status');
        if (status) status.innerText = `${withDeals.length} of ${visible.length} traders have trades in your ratio.`;
        renderFilterBars();
        updateProgress();
        refreshLoadButton();
        if (byId('st-trade-modal')) renderRadarBodyKeep();
    }

    // ---------- Badges next to each trader on the page ----------

    function updateRadarBadges() {
        radarTraders.forEach(t => {
            // The badge floats in the top-right corner of the trader's table. It is absolutely positioned, so it takes no
            // space and the site's header (Send Offer / Skip …) keeps its original layout.
            const host = t.host || t.h1;
            let b = host.querySelector(':scope > .st-radar-badge');
            if (!b) {
                b = document.createElement('span');
                b.className = 'st-radar-badge';
                b.style.cssText = 'position:absolute; top:6px; right:10px; z-index:3; padding:2px 8px; border-radius:10px; font-size:11px; font-weight:bold; cursor:pointer; font-family:sans-serif; white-space:nowrap; line-height:1.4;';
                b.addEventListener('click', e => { e.preventDefault(); openRadarModal('traders', t.u); });
                if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
                host.appendChild(b);
            }
            b.style.display = radarShady(t) ? 'none' : '';
            const best = t.deals[0];
            if (t.dealCount) {
                b.textContent = `📡 ${t.dealCount} trade${t.dealCount === 1 ? '' : 's'} · best ${best.ratio.toFixed(2)}`;
                b.style.background = '#1e6b34'; b.style.color = '#fff';
            } else {
                b.textContent = t.closest ? `📡 none in ratio (closest ${t.closest.ratio.toFixed(2)})` : '📡 no priced trade';
                b.style.background = '#444'; b.style.color = '#ccc';
            }
            b.title = t.dealCount ? 'Open this trader in Match Radar' : 'No trade inside your ratio range';
        });
    }

    // ---------- Floating panel ----------

    // Everything on this page that needs (or has) a custom price. Saved prices for games that aren't
    // on this page stay stored, they're just not listed here.
    function radarPriceRows(showAll) {
        const map = new Map();
        radarTraders.forEach(t => [...t.mine, ...t.theirs].forEach(e => {
            const k = normTitle(e.title);
            if (!map.has(k)) map.set(k, { title: e.title, isGame: e.isGame, sitePrice: e.sitePrice, traders: new Set(), amount: e.amount });
            const r = map.get(k);
            r.sitePrice = r.sitePrice || e.sitePrice;
            r.isGame = r.isGame || e.isGame;
            r.traders.add(t.u);
        }));
        return [...map.values()]
            .map(r => ({ ...r, custom: getCustomPrice(r.title) }))
            .filter(r => showAll || r.sitePrice <= 0 || r.custom !== null || !r.isGame)
            .sort((a, b) => {
                const an = a.sitePrice <= 0 && a.custom === null, bn = b.sitePrice <= 0 && b.custom === null;
                return an !== bn ? (an ? -1 : 1) : a.title.localeCompare(b.title);
            });
    }

    function renderRadarPriceList() {
        const box = byId('st-radar-prices');
        if (!box) return;
        const showAll = byId('st-radar-allprices')?.checked;
        const rows = radarPriceRows(showAll);
        const missing = rows.filter(r => r.sitePrice <= 0 && r.custom === null).length;
        const warn = byId('st-prices-warn');
        if (warn) warn.textContent = missing ? ` ⚠ ${missing} missing` : '';
        box.innerHTML = rows.length ? (missing ? `<div style="color:#f39c12; font-size:11px; padding:2px 0;">${missing} without a price (left out of the matches until you set one)</div>` : '') + rows.map(r => {
            const needs = r.sitePrice <= 0 && r.custom === null;
            return `<div style="display:flex; align-items:center; gap:5px; margin-top:3px;">
                <span style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:${needs ? '#f39c12' : '#fff'};" title="${esc(r.title)}">${r.isGame ? '' : '🔑 '}${esc(r.title)}</span>
                <span style="font-size:10px; color:#888;" title="Traders on this page with it">${r.traders.size}</span>
                <span style="color:#aaa;">$</span>
                <input type="number" step="0.01" min="0" class="st-radar-price" data-title="${esc(r.title)}" value="${r.custom !== null ? r.custom : ''}" placeholder="${r.sitePrice > 0 ? r.sitePrice.toFixed(2) : 'price'}"
                    style="width:66px; background:#1a1a2b; color:#fff; border:1px solid ${needs ? '#f39c12' : '#555'}; border-radius:4px; padding:3px;">
            </div>`;
        }).join('') : '<div style="color:#777;">Every game on this page has a price. Tick "All" to override one.</div>';
    }

    function initRadar() {
        if (byId('smart-trade-panel')) return;
        const offer = isOfferPage(); // one trader, offer layout
        const realOffer = realOfferPage(); // on the offer page the two lists are read as one "trader" (see buildOfferTrader)
        radarTraders = realOffer ? [buildOfferTrader()] : parseTraders(document);
        radarTraders.forEach(t => { t.onCurrentPage = true; if (offer) t.isOffer = true; });

        const panel = document.createElement('div');
        panel.id = 'smart-trade-panel';
        panel.style.cssText = 'position:fixed; top:80px; right:20px; z-index:2147483647; width:290px; background:#1e1e2f; color:#fff; padding:12px 14px; border-radius:8px; box-shadow:0 5px 20px rgba(0,0,0,0.8); font-family:sans-serif; font-size:12px; border:1px solid #555;';
        const inp = 'width:100%; background:#1a1a2b; color:#fff; border:1px solid #555; border-radius:4px; padding:4px;';
        panel.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center;">
                <b style="font-size:14px; color:#4e9af1;">📡 Match Radar</b>
                <button id="st-radar-min" title="Minimise" style="background:none; border:none; color:#aaa; cursor:pointer; font-size:16px;">–</button>
            </div>
            <div id="st-radar-panel-body">
                <div id="st-radar-count" style="color:#aaa; margin:4px 0 8px;">${offer ? `This offer: ${radarTraders[0].mine.length} of yours, ${radarTraders[0].theirs.length} of theirs.` : `${radarTraders.length} trader${radarTraders.length === 1 ? '' : 's'} on this page.`} Ratio = what you get ÷ what you give.</div>
                <div style="display:flex; gap:8px;">
                    <label style="flex:1;">Min ratio<input id="st-min-ratio" type="number" step="0.05" value="${radarSettings.min}" style="${inp}"></label>
                    <label style="flex:1;">Max ratio<input id="st-max-ratio" type="number" step="0.05" value="${radarSettings.max}" style="${inp}"></label>
                </div>
                <label style="display:block; margin-top:6px;">Games per side
                    <select id="st-radar-side"><option value="1">1 (simple swaps)</option><option value="2">up to 2</option></select>
                </label>
                <div style="margin-top:8px;">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:3px;">
                        <b class="st-collapse" data-sec="items" title="Click to collapse / expand"><span data-sec-ico="items">▾</span> Game / item filter</b>
                        <span id="st-items-note" style="color:#aaa; font-size:11px;"></span>
                    </div>
                    <div data-sec-body="items" style="background:#2a2a40; border:1px solid #444; border-radius:4px; padding:4px;">
                        <label style="display:flex; align-items:center; cursor:pointer;"><input type="checkbox" id="st-radar-locked">Skip region-locked games</label>
                        <label style="display:flex; align-items:center; margin-top:4px; cursor:pointer;"><input type="checkbox" id="st-radar-items">Only trades with keys / items</label>
                        <label style="display:flex; align-items:center; margin-top:4px; cursor:pointer;" title="Leaves keys and other non-game items out completely"><input type="checkbox" id="st-radar-games">Only trades with games (no items)</label>
                        <label style="display:block; margin-top:6px; color:#aaa;" title="Games or items whose name contains one of these words are left out everywhere">Hide names containing (comma separated)
                            <input id="st-radar-exclude" type="text" placeholder="e.g. soundtrack, dlc" style="${inp}"></label>
                    </div>
                </div>
                <div id="st-radar-filters" style="margin-top:8px;"></div>
                <div style="display:flex; justify-content:space-between; align-items:center; margin-top:8px; margin-bottom:3px;">
                    <b class="st-collapse" data-sec="prices" title="Click to collapse / expand"><span data-sec-ico="prices">▾</span> Custom prices<span id="st-prices-warn" style="color:#f39c12; font-weight:normal; font-size:11px;"></span></b>
                    <label data-sec-body="prices" title="Also list games that already have a price, so you can override them" style="font-size:11px; color:#aaa; display:flex; align-items:center; cursor:pointer;"><input type="checkbox" id="st-radar-allprices">Show all</label>
                </div>
                <div id="st-radar-prices" data-sec-body="prices" style="max-height:170px; overflow-y:auto; background:#2a2a40; border:1px solid #444; border-radius:4px; padding:4px;"></div>
                <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; margin-top:10px; width:100%; box-sizing:border-box;">
                    <button id="st-radar-open" style="grid-column:1 / -1; box-sizing:border-box; width:100%; margin:0; min-width:0; padding:8px; background:#4e9af1; color:#fff; border:none; font-weight:bold; border-radius:4px; cursor:pointer;">📡 Show trades</button>
                    
                    
                    
                    
                    
                    
                    <button id="st-radar-keys" style="box-sizing:border-box; width:100%; margin:0; min-width:0; padding:8px; background:#e67e22; color:#fff; border:none; font-weight:bold; border-radius:4px; cursor:pointer;">🔑 By my item</button>
                    <button id="st-radar-theirs" style="box-sizing:border-box; width:100%; margin:0; min-width:0; padding:8px; background:#8e44ad; color:#fff; border:none; font-weight:bold; border-radius:4px; cursor:pointer;">🎮 By their item</button>
                    <button id="st-radar-picker" style="grid-column:1 / -1; box-sizing:border-box; width:100%; margin:0; min-width:0; padding:8px; background:#2c7a7b; color:#fff; border:none; font-weight:bold; border-radius:4px; cursor:pointer;">🎯 Picker (all traders)</button>
                    <div style="grid-column:1 / -1; display:flex; gap:6px; width:100%; box-sizing:border-box;">
                        <button id="st-radar-load" title="Loads more trades from the next pages. Nothing loads until you click." style="flex:1; min-width:0; box-sizing:border-box; margin:0; padding:8px; background:#6c5ce7; color:#fff; border:none; font-weight:bold; border-radius:4px; cursor:pointer; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">⬇ Load more trades</button>
                        <button id="st-radar-refresh" title="Clear the cache (data is kept 24 hours) and start over. Use it after you change your own wishes or tradables." style="flex:none; box-sizing:border-box; margin:0; padding:8px 10px; background:#33334d; color:#8ab4f8; border:1px solid #556; border-radius:4px; cursor:pointer; font-size:11px; white-space:nowrap;">🗑 Clear cache</button>
                    </div>
                    <div id="st-radar-progress" style="grid-column:1 / -1; font-size:11px; color:#aaa; text-align:center;"></div>
                </div>
                <div id="st-status" style="margin-top:8px; font-style:italic; color:#aaa; text-align:center;"></div>
            </div>`;
        document.body.appendChild(panel);
        if (offer) {
            // one trader, nothing to page through or filter by trader type
            byId('st-radar-load').parentElement.remove();
            if (realOffer) byId('st-radar-progress').remove(); // /matches/?u= still loads this trader's full lists
            byId('st-radar-filters').remove();
            byId('st-radar-side').parentElement.style.display = 'none'; // pairs come from the 🎯 pickers here
        }

        byId('st-radar-side').value = String(radarSettings.maxSide);
        byId('st-radar-locked').checked = radarSettings.skipLocked;
        byId('st-radar-items').checked = radarSettings.onlyItems;
        byId('st-radar-games').checked = radarSettings.onlyGames;
        byId('st-radar-exclude').value = radarSettings.excludeWords || '';
        setExclude();
        updateItemsNote();

        const onSettings = ev => {
            radarSettings.min = parseFloat(byId('st-min-ratio').value) || 0.7;
            radarSettings.max = parseFloat(byId('st-max-ratio').value) || 1.3;
            radarSettings.maxSide = +byId('st-radar-side').value;
            radarSettings.skipLocked = byId('st-radar-locked').checked;
            radarSettings.excludeWords = byId('st-radar-exclude').value;
            setExclude();
            // games-only and items-only exclude each other
            if (ev && ev.target && ev.target.id === 'st-radar-games' && byId('st-radar-games').checked) byId('st-radar-items').checked = false;
            if (ev && ev.target && ev.target.id === 'st-radar-items' && byId('st-radar-items').checked) byId('st-radar-games').checked = false;
            radarSettings.onlyItems = byId('st-radar-items').checked;
            radarSettings.onlyGames = byId('st-radar-games').checked;
            saveRadarSettings();
            updateItemsNote();
            radarRecompute();
        };
        ['st-min-ratio', 'st-max-ratio', 'st-radar-side', 'st-radar-exclude', 'st-radar-locked', 'st-radar-items', 'st-radar-games']
            .map(id => byId(id)).filter(Boolean).forEach(el => el.addEventListener('change', onSettings));
        byId('st-radar-prices').addEventListener('change', e => {
            if (!e.target.classList.contains('st-radar-price')) return;
            const title = e.target.dataset.title;
            const raw = e.target.value.trim();
            let v = null;
            if (raw !== '') {
                v = parseFloat(raw);
                if (isNaN(v) || v < 0) { alert('Please enter a valid price (0 or higher).'); return; }
            }
            setCustomPrice(title, v);
            radarRecompute(normTitle(title));
        });
        byId('st-radar-allprices').addEventListener('change', renderRadarPriceList);
        afterPriceEdit = title => radarRecompute(normTitle(title));
        byId('st-radar-min').addEventListener('click', () => {
            const body = byId('st-radar-panel-body');
            const hide = body.style.display !== 'none';
            body.style.display = hide ? 'none' : '';
            byId('st-radar-min').textContent = hide ? '+' : '–';
        });
        byId('st-radar-open').addEventListener('click', () => openRadarModal('traders'));
        if (offer) { // the offer page has the picker inside its Trades tab
            byId('st-radar-picker').remove(); byId('st-radar-keys').remove(); byId('st-radar-theirs').remove();
        } else {
            byId('st-radar-keys').addEventListener('click', () => openRadarModal('items'));
            byId('st-radar-theirs').addEventListener('click', () => openRadarModal('theirs'));
            byId('st-radar-picker').addEventListener('click', () => openRadarModal('xpicker'));
        }
        byId('st-radar-refresh')?.addEventListener('click', async () => {
            if (radarLoading) return;
            await cacheClear();
            location.reload();
        });
        // /matches/?wid=ID (a game I want) or ?tid=ID (a game I have that they want): open the matching item view straight away
        const qs = new URLSearchParams(location.search);
        const wid = qs.get('wid'), tid = qs.get('tid');
        if (!offer && (wid || tid)) {
            if (wid) Object.assign(radarTheirChoice, { id: wid, qty: 1 }); else Object.assign(radarItemChoice, { id: tid, qty: 1 });
            setTimeout(() => openRadarModal(wid ? 'theirs' : 'items'), 700);
        }
        // Pages and lists fetched earlier (cache, 24 h) are merged for free. Only the page you opened loads by itself.
        if (!realOffer) { cachePrune(); radarPaging = initPaging(); }
        if (!realOffer && !isSingleTrader() && radarTraders.length) {
            // The page you are on counts as loaded for every other page too (cached like a fetched page)
            cacheSet('page:' + pageUrl(radarPaging.curStart), { traders: radarTraders.map(slimTrader), links: findOtherPageLinks(document, location.href) });
            radarTraders.forEach(t => { t.idx += radarPaging.curStart; });
            radarPaging.pageU.set(radarPaging.curStart, radarTraders.map(t => t.u));
        }
        byId('st-radar-load')?.addEventListener('click', loadMore);
        applyCollapse();
        radarRecompute();
        // Opening a page loads that page's traders completely (cache first, two workers). Further pages wait for the button.
        if (!realOffer) mergeCached().then(() => guardedLoad(() => deepLoadRun(radarTraders.filter(t => t.onCurrentPage), false, 0), false));

        if (radarPriceRows(false).some(r => r.sitePrice <= 0 && r.custom === null)) {
            byId('st-status').innerText += ' Items with no price are left out: set one under Custom prices to include them.';
        }
    }

    // The site's own script ("myhover") strips the tooltip from the status icon once it has run, so on some pages
    // (e.g. /matches/?wid=… and ?tid=…) the status text can't be read from the live page. The icon itself (the smiley)
    // stays, so every time a status IS readable (normal pages, pages we load anyway) we remember "this icon = this status"
    // and use that when the text is missing. No extra requests to the site.
    const statusByIcon = GM_getValue('st_status_icons', {});
    function iconKeyOf(h1) {
        const i = h1.querySelector('.ggd i, .ggd img');
        return i ? ((i.className || '') + '|' + (i.textContent || i.getAttribute('alt') || '')).trim() : '';
    }
    function learnIcon(key, status) {
        if (!key || !status) return;
        const known = statusByIcon[key];
        if (known === status || known === '?') return;
        statusByIcon[key] = known === undefined ? status : '?'; // same icon, different statuses: don't trust it
        GM_setValue('st_status_icons', statusByIcon);
    }
    function statusOf(t) {
        if (t.status) return t.status;
        const s = statusByIcon[t.iconKey];
        return s && s !== '?' ? s : '';
    }

    // ---------- Cache (IndexedDB) ----------
    // Fetched /matches/ pages and trader lists are kept for CACHE_TTL (24 hours) so a reload doesn't hit the server again.
    // Prices are NOT baked in: custom prices are applied live on top of the cached data.
    // Stale after you change your own wishes/tradables: use "Refresh data" in the panel.
    const CACHE_TTL = 24 * 60 * 60 * 1000, CACHE_VER = 3; // bumped: older cached traders had no/incorrect status
    let dbPromise = null;
    function cacheDb() {
        if (!dbPromise) {
            dbPromise = new Promise(res => {
                try {
                    const r = indexedDB.open('trade-scout', 1);
                    r.onupgradeneeded = () => r.result.createObjectStore('kv');
                    r.onsuccess = () => res(r.result);
                    r.onerror = r.onblocked = () => res(null);
                } catch (e) { res(null); }
            });
        }
        return dbPromise;
    }
    // Runs one request against the store; always resolves (null when IndexedDB is unavailable)
    async function cacheOp(mode, fn) {
        const db = await cacheDb();
        if (!db) return null;
        return new Promise(res => {
            try {
                const tx = db.transaction('kv', mode);
                const q = fn(tx.objectStore('kv'));
                if (q) { q.onsuccess = () => res(q.result === undefined ? null : q.result); q.onerror = () => res(null); }
                else tx.oncomplete = () => res(true);
                tx.onerror = tx.onabort = () => res(null);
            } catch (e) { res(null); }
        });
    }
    async function cacheGet(key) {
        const v = await cacheOp('readonly', st => st.get(key));
        return v && v.v === CACHE_VER && Date.now() - v.ts < CACHE_TTL ? v : null;
    }
    const cacheSet = (key, val) => cacheOp('readwrite', st => st.put({ v: CACHE_VER, ts: Date.now(), ...val }, key));
    const cacheClear = () => cacheOp('readwrite', st => st.clear());
    // Drops expired records (runs once when the radar starts)
    async function cachePrune() {
        const db = await cacheDb();
        if (!db) return;
        try {
            const tx = db.transaction('kv', 'readwrite');
            tx.objectStore('kv').openCursor().onsuccess = e => {
                const c = e.target.result;
                if (!c) return;
                if (!c.value || c.value.v !== CACHE_VER || Date.now() - c.value.ts >= CACHE_TTL) c.delete();
                c.continue();
            };
        } catch (e) { /* cache is optional */ }
    }

    // Only plain data goes into the cache (no DOM nodes, no computed deals)
    const slimTrader = t => ({
        idx: t.idx, u: t.u, iconKey: t.iconKey, name: t.name, profile: t.profile, done: t.done, last: t.last, status: t.status,
        balance: t.balance, shady: t.shady, history: t.history,
        theirs: t.theirs, mine: t.mine, theirsMore: t.theirsMore, mineMore: t.mineMore
    });
    const rehydrateTrader = r => Object.assign({}, r, {
        h1: document.createElement('h1'), // traders from other pages are not on this page anyway
        host: document.createElement('div'),
        deep: false, deals: [], families: [], dealCount: 0, closest: null, stale: true, _keys: null
    });

    // Each worker waits a random gap after ITS previous request finished: list pages use one worker (1.5–3.5 s),
    // single trader pages (full lists) use two workers (0.75–1.75 s each).
    // Stops when the server keeps asking us to slow down (429 / 503). Cached data costs nothing.
    let radarAbort = false, radarStopMsg = '';
    const mainWorker = { last: 0, min: 1500, max: 3500 };
    async function politeFetch(url, w = mainWorker) {
        for (let attempt = 0; ; attempt++) {
            if (radarAbort) throw new Error('aborted');
            const wait = w.last + w.min + Math.random() * (w.max - w.min) - Date.now();
            if (wait > 0) await sleep(wait);
            const r = await fetch(url, { credentials: 'same-origin' });
            w.last = Date.now();
            if (r.ok) return r.text();
            if (r.status !== 429 && r.status !== 503) throw new Error(`HTTP ${r.status}`);
            if (attempt >= 2) {
                radarAbort = true;
                radarStopMsg = `Stopped loading: the server is asking us to slow down (HTTP ${r.status}). What is already loaded is kept. Try again in a few minutes.`;
                const st = byId('st-status');
                if (st) st.innerText = radarStopMsg;
                setLoadNote(radarStopMsg);
                throw new Error('rate limited');
            }
            const ra = r.headers.get('Retry-After');
            let wait2 = parseInt(ra, 10);
            if (isNaN(wait2)) { const d = Date.parse(ra); wait2 = isNaN(d) ? NaN : Math.ceil((d - Date.now()) / 1000); }
            wait2 = Math.min(60, Math.max(1, isNaN(wait2) ? 5 * 2 ** attempt : wait2));
            setLoadNote(`The server asked us to slow down (HTTP ${r.status}). Waiting ${wait2}s…`);
            await sleep(wait2 * 1000);
        }
    }

    // ---------- Other pages of the list (page 2, 3 …) ----------
    // The pagination markup isn't known for sure, so this looks for links to /matches/ that carry a page number
    function findOtherPageLinks(doc, baseUrl) {
        const here = new URL(baseUrl);
        const out = new Set();
        doc.querySelectorAll('a[href]').forEach(a => {
            if (a.closest('#smart-trade-panel, #st-trade-modal')) return;
            let u;
            try { u = new URL(a.getAttribute('href'), here); } catch (err) { return; }
            if (u.origin !== here.origin || !/^\/matches(\/|$)/.test(u.pathname)) return;
            const pageParam = ['page', 'p', 'pg', 'offset', 'start'].some(k => u.searchParams.has(k));
            const pathPage = /^\/matches\/(?:page\/)?\d+\/?$/.test(u.pathname);
            if (!pageParam && !pathPage) return;
            u.hash = '';
            if (u.href !== here.href) out.add(u.href);
        });
        return [...out];
    }

    // ---------- Loading more: manual, small batches, one request at a time ----------
    const PAGE_BATCH = 3;   // pages fetched from the server per click
    let radarPaging = { curStart: 0, step: 100, maxStart: 0, done: new Set(), pageU: new Map() };
    let radarLoading = false, radarLoadNote = '';

    function setLoadNote(msg) {
        radarLoadNote = msg;
        const el = byId('st-radar-loadnote');
        if (el) { el.textContent = msg; el.style.display = msg ? 'block' : 'none'; }
    }

    // Page geometry from the pagination links on the current page ("Page: 1 2 3 … 8", ?start=0,100,200…)
    function initPaging() {
        const here = new URL(location.href);
        const starts = findOtherPageLinks(document, location.href)
            .map(l => parseInt(new URL(l).searchParams.get('start'), 10)).filter(n => n > 0);
        const curStart = parseInt(here.searchParams.get('start'), 10) || 0;
        const gcd = (a, b) => b ? gcd(b, a % b) : a;
        const step = [...starts, curStart].filter(n => n > 0).reduce(gcd, 0) || 100;
        return { curStart, step, maxStart: Math.max(curStart, ...starts, 0), done: new Set(), pageU: new Map() };
    }
    const pageNo = off => Math.round(off / radarPaging.step) + 1;
    const pageUrl = off => { const u = new URL(location.href); u.searchParams.set('start', off); u.hash = ''; return u.href; };
    const isSingleTrader = () => radarTraders.length < 2 && /[?&]u=\d+/.test(location.search);

    // Pages that are not loaded yet (the current page counts as loaded)
    function pendingPageOffsets() {
        const p = radarPaging, out = [];
        for (let off = 0; off <= p.maxStart; off += p.step) if (off !== p.curStart && !p.done.has(off)) out.push(off);
        return out;
    }

    function mergePage(found, links, off) {
        const known = new Set(radarTraders.map(t => t.u));
        found.forEach(t => {
            if (!known.has(t.u)) { known.add(t.u); t.idx += off; radarTraders.push(t); }
        });
        links.forEach(l => {
            const st = parseInt(new URL(l).searchParams.get('start'), 10);
            if (st > radarPaging.maxStart) radarPaging.maxStart = st;
        });
        radarPaging.done.add(off);
        radarPaging.pageU.set(off, found.map(t => t.u));
    }

    function applyFull(t, full) {
        t.theirs = full.theirs; t.mine = full.mine;
        t.theirsMore = full.theirsMore; t.mineMore = full.mineMore;
        // the trader's own page is the most reliable place for the status: fill it in when this page didn't show one
        if (full.status && !t.status) t.status = full.status;
        t._keys = null; t.deep = true; t.stale = true;
    }

    // Cache only, no server requests: pages and full trader lists fetched earlier (within 24 h) are merged for free
    async function mergeCached() {
        const p = radarPaging;
        for (let off = 0; off <= p.maxStart; off += p.step) {
            if (off === p.curStart || p.done.has(off)) continue;
            const hit = await cacheGet('page:' + pageUrl(off));
            if (hit) mergePage(hit.traders.map(rehydrateTrader), hit.links, off);
        }
        for (const t of radarTraders) {
            if (t.deep || !(t.theirsMore || t.mineMore)) continue;
            const hit = await cacheGet('trader:' + t.u);
            if (hit) applyFull(t, hit);
        }
        radarRecompute('stale');
    }

    function setLoadButtonText(msg) { const b = byId('st-radar-load'); if (b) b.textContent = msg; }

    // Up to PAGE_BATCH pages from the server. Pages found in the cache are merged on the way and don't count.
    async function loadPagesBatch() {
        const p = radarPaging;
        let fetched = 0;
        for (let off = 0; off <= p.maxStart && !radarAbort; off += p.step) {
            if (off === p.curStart || p.done.has(off)) continue;
            const url = pageUrl(off);
            const hit = await cacheGet('page:' + url);
            if (!hit && fetched >= PAGE_BATCH) break;
            let found, links;
            if (hit) {
                found = hit.traders.map(rehydrateTrader);
                links = hit.links;
            } else {
                const msg = 'Loading more trades…';
                setLoadButtonText('⏳ ' + msg);
                setLoadNote(msg);
                const doc = new DOMParser().parseFromString(await politeFetch(url), 'text/html');
                found = parseTraders(doc);
                links = findOtherPageLinks(doc, url);
                fetched++;
                if (!found.length) { p.maxStart = Math.max(p.curStart, off - p.step); break; } // ran past the last page
                cacheSet('page:' + url, { traders: found.map(slimTrader), links });
            }
            mergePage(found, links, off);
            // finish this page's traders before moving on, so a page only counts once it is completely loaded
            const ids = new Set(found.map(t => t.u));
            await deepLoadRun(radarTraders.filter(t => ids.has(t.u)), false, 0);
            radarRecompute('stale'); // results fill in page by page
        }
    }

    // Full lists of partial traders with 2 workers. Cached lists are applied for free; at most `cap` come from the server
    // (0 = no cap). Nothing is redrawn while it runs: only the progress text changes, and guardedLoad redraws once at the end.
    async function deepLoadRun(list, manual, cap) {
        const todo = list.filter(t => !t.deep && (t.theirsMore || t.mineMore) && (manual || !radarShady(t)))
            .sort((a, b) => (b.dealCount > 0) - (a.dealCount > 0) || b.done - a.done);
        let next = 0, net = 0, finished = 0;
        const worker = async w => {
            while (!radarAbort) {
                const t = todo[next++];
                if (!t) break;
                try {
                    let full = await cacheGet('trader:' + t.u);
                    if (!full) {
                        if (cap && net >= cap) continue;
                        net++;
                        const doc = new DOMParser().parseFromString(await politeFetch(`${location.origin}/matches/?u=${t.u}`, w), 'text/html');
                        const parsed = parseTraders(doc).find(x => x.u === t.u);
                        if (!parsed) continue;
                        full = { theirs: parsed.theirs, mine: parsed.mine, theirsMore: parsed.theirsMore, mineMore: parsed.mineMore, status: parsed.status };
                        cacheSet('trader:' + t.u, full);
                    }
                    applyFull(t, full);
                    computeTraderDeals(t);
                } catch (err) {
                    console.warn('[Match Radar] could not load', t.name, err);
                }
                finished++;
                const msg = 'Loading more trades…';
                setLoadButtonText('⏳ ' + msg);
                setLoadNote(msg);
                updateProgress();
            }
        };
        // two workers; the second starts one gap later so they don't fire together
        await Promise.all([worker({ last: 0, min: 750, max: 1750 }), worker({ last: Date.now(), min: 750, max: 1750 })]);
    }

    // Wraps a run: the lock is taken synchronously (before any await) and always released in finally
    async function guardedLoad(run, manual) {
        if (radarLoading) return;
        radarLoading = true;
        if (manual) { radarAbort = false; radarStopMsg = ''; }
        setLoadUi();
        try { await run(); }
        catch (err) { console.warn('[Match Radar] loading stopped', err); }
        finally {
            radarLoading = false;
            setLoadNote('');
            radarRecompute('stale');
            if (radarAbort && radarStopMsg) { const st = byId('st-status'); if (st) st.innerText = radarStopMsg; }
            setLoadUi();
            refreshLoadButton();
            updateProgress();
        }
    }

    // The panel button: first completes the page you are on, then loads up to 3 more pages, each one together with its
    // traders' complete data. When no pages are left it completes whatever is still missing.
    const loadMore = () => guardedLoad(async () => {
        radarAbort = false;
        const pagesLeft = !isSingleTrader() && pendingPageOffsets().length > 0;
        if (pagesLeft) {
            await deepLoadRun(radarTraders.filter(t => t.onCurrentPage), false, 0);
            if (!radarAbort) await loadPagesBatch();
        } else {
            await deepLoadRun(radarTraders, false, 0);
        }
    }, true);

    // "Load full list" next to one trader
    const deepLoad = (list, manual) => guardedLoad(() => deepLoadRun(list, manual, 0), manual);

    function setLoadUi() {
        ['st-radar-load', 'st-radar-refresh'].forEach(id => {
            const b = byId(id);
            if (!b) return;
            b.disabled = radarLoading;
            b.style.opacity = radarLoading ? '0.5' : '';
            b.style.cursor = radarLoading ? 'not-allowed' : 'pointer';
        });
        document.querySelectorAll('.st-radar-load').forEach(b => { b.disabled = radarLoading; });
    }

    // Idle label: what the next click will do
    function refreshLoadButton() {
        const btn = byId('st-radar-load');
        if (!btn || radarLoading) return;
        const pending = isSingleTrader() ? [] : pendingPageOffsets();
        const partial = radarTraders.filter(t => !t.deep && (t.theirsMore || t.mineMore) && !radarShady(t)).length;
        let label, off = false;
        if (pending.length || partial) label = 'Load more trades';
        else { label = 'All trades loaded'; off = true; }
        btn.textContent = '⬇ ' + label;
        btn.disabled = off;
        btn.style.opacity = off ? '0.5' : '';
        btn.style.cursor = off ? 'default' : 'pointer';
    }

    // "Pages loaded: 6 of 12 · 140 traders". A page counts once every trader on it is completely loaded
    // (hidden traders are ignored while they are hidden).
    function updateProgress() {
        const el = byId('st-radar-progress');
        if (!el) return;
        const p = radarPaging;
        const total = pageNo(p.maxStart);
        const byU = new Map(radarTraders.map(t => [t.u, t]));
        const complete = u => { const t = byU.get(u); return !t || t.deep || !(t.theirsMore || t.mineMore) || radarShady(t); };
        let loaded = 0;
        p.pageU.forEach(us => { if (us.every(complete)) loaded++; });
        const bits = [];
        if (!isSingleTrader() && total > 1) bits.push(`Pages loaded: ${loaded} of ${total}`);
        bits.push(`${radarTraders.length} trader${radarTraders.length === 1 ? '' : 's'}`);
        el.textContent = bits.join(' · ');
    }

    // ---------- Results window ----------

    function radarLink(e) {
        const exact = !!e.steamUrl;
        const href = e.steamUrl || `https://store.steampowered.com/search/?term=${encodeURIComponent(e.title)}`;
        const lt = !exact && e.lestradesUrl ? ` data-lt="${esc(e.lestradesUrl)}"` : '';
        return `<a href="${esc(href)}"${lt} data-exact="${exact ? 1 : 0}" class="st-steam" target="_blank" rel="noopener noreferrer" title="Open on Steam (new tab)" style="color:inherit; text-decoration:none; border-bottom:1px dotted currentColor;">${esc(e.title)}</a>${ggLink(e)}`;
    }

    // pivot = 'mine' | 'theirs': adds a small ⇆ that jumps to "By my item" / "By their item" for that game
    function partsHtml(b, _pivot) {
        const pivot = isOfferPage() ? '' : _pivot; // the jump to By my item / By their item (matches pages)
        return b.parts.map(({ e, q }) => {
            const p = priceOf(e) * q;
            const pv = pivot ? ` <button class="st-pivot" data-id="${esc(e.gameId)}" data-side="${pivot}" title="Show every trader for this ${pivot === 'mine' ? 'item of yours' : 'game'}" style="background:none; border:1px solid #445; border-radius:3px; color:#8ab4f8; cursor:pointer; font-size:10px; padding:0 3px; line-height:14px;">⇆</button>` : '';
            return `<span data-gk="${e.isMine ? 'm' : 't'}${esc(e.gameId)}">${e.isGame ? '' : '🔑 '}${e.isGame ? radarLink(e) : esc(e.title)}${q > 1 ? ` ×${q}` : ''} <span style="color:#888;">${pTag(e.title, p, priceOf(e))}</span>${pv}</span>`;
        }).join(' + ');
    }

    // Small print the trader added: region locks, "may keep", their own value, notes like "4 TF2"
    function dealNoteParts(d, giveToo = true) {
        const out = [];
        d.get.parts.forEach(({ e }) => {
            const bits = [...e.flags, ...e.notes.map(n => n.text), ...(e.cusval ? [`they value it at $${e.cusval}`] : []), ...e.warns];
            if (bits.length) out.push(`<b>${esc(e.title)}</b>: ${esc(bits.join(' · '))}`);
        });
        if (giveToo) d.give.parts.forEach(({ e }) => {
            const bits = [...e.notes.filter(n => n.byThem).map(n => n.text), ...(e.cusval ? [`they value yours at $${e.cusval}`] : [])];
            if (bits.length) out.push(`their note on your <b>${esc(e.title)}</b>: ${esc(bits.join(' · '))}`);
        });
        return out;
    }
    function dealNotes(d, giveToo = true) {
        const out = dealNoteParts(d, giveToo);
        return out.length ? `<div style="font-size:11px; color:#999; margin-top:3px;">${out.join('<br>')}</div>` : '';
    }
    // Notes inside a button row become a small icon (hover for the text, click to open it on its own line under the row),
    // so they never push the ratio and the Prepare offer button out of place.
    function noteIcon(parts) {
        if (!parts.length) return { icon: '', body: '' };
        const plain = parts.join(' · ').replace(/<[^>]+>/g, '');
        const warn = /region|lock/i.test(plain);
        return {
            icon: `<button type="button" class="st-note" title="${esc(plain)}" style="background:none; border:1px solid #445; border-radius:10px; padding:0 5px; cursor:pointer; font-size:11px; line-height:16px; color:${warn ? '#f39c12' : '#8ab4f8'};">${warn ? '⚠' : '📝'}</button>`,
            body: `<div class="st-note-body" style="display:none; flex:0 0 100%; font-size:11px; color:#aaa; padding:2px 0 0 4px;">${parts.join('<br>')}</div>`
        };
    }

    function ratioBadge(r, ok = true) {
        return `<span style="font-size:11px; font-weight:bold; color:${ok ? '#4e9af1' : '#f39c12'}; background:#33334d; padding:2px 6px; border-radius:3px; white-space:nowrap;">${r.toFixed(2)}</span>`;
    }

    // Offer page: a tick box on the LEFT of the row (the footer's Preview opens the combined offer, so no per-row button).
    // Elsewhere: the Prepare offer button on the right.
    const comboBox = (d, attrs) => isOfferPage()
        ? `<input type="checkbox" class="st-combo-pick" ${attrs} ${comboSel.has(dealSig(d)) ? 'checked' : ''} title="Add to the offer (tick several that don't share a game)" style="flex:none; margin:0 2px 0 0;">` : '';
    const prepButton = attrs => isOfferPage() ? ''
        : `<button class="st-radar-prep" ${attrs} style="padding:4px 8px; background:#28a745; color:#fff; border:none; border-radius:4px; cursor:pointer; font-size:11px; white-space:nowrap;">Prepare offer ↗</button>`;

    function dealRow(d, attrs) {
        return `<div data-dealrow="1" style="background:#1a1a2b; border:1px solid #2a2a40; border-radius:4px; padding:6px 8px; margin-top:5px;">
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                ${comboBox(d, attrs)}<span style="color:#28a745; font-weight:bold; font-size:10px;">YOU GIVE</span><span>${partsHtml(d.give, 'mine')}</span>
                <span style="color:#aaa;">⇄</span>
                <span style="color:#e74c3c; font-weight:bold; font-size:10px;">THEY GIVE</span><span>${partsHtml(d.get, 'theirs')}</span>
                <span style="margin-left:auto; display:flex; gap:6px; align-items:center;">
                    ${ratioBadge(d.ratio, d.score !== undefined)}
                    ${prepButton(attrs)}
                </span>
            </div>
            ${dealNotes(d)}
        </div>`;
    }

    function traderHeader(t) {
        if (t.isOffer) return `<div style="font-weight:bold; font-size:14px;">Trades with ${esc(t.name)}</div>`;
        const bits = [
            statusOf(t) && `<span title="Trader status">${esc(statusOf(t))}</span>`,
            `${t.done} offers done`,
            t.last && `last seen ${esc(t.last)}`,
            t.balance && `Lest $${esc(t.balance)}`
        ].filter(Boolean).join(' · ');
        return `<div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                <a href="${esc(t.profile || '#')}" target="_blank" style="color:#fff; font-weight:bold; font-size:14px; text-decoration:none;">${esc(t.name)}</a>
                ${t.shady ? '<span style="color:#e74c3c; font-size:11px; font-weight:bold;">⚠ no trader status – be careful</span>' : ''}
                <span style="color:#999; font-size:11px;">${bits}</span>
                <button type="button" class="st-flt" data-act="block" data-u="${t.u}" data-name="${esc(t.name)}" title="Hide this trader everywhere (undo from the filter bar)" style="margin-left:auto; padding:1px 7px; background:none; color:#e07b7b; border:1px solid #633; border-radius:4px; cursor:pointer; font-size:11px;">🚫 Hide</button>
                <a href="${location.origin}/offer/?u=${t.u}" target="_blank" style="margin-left:8px; color:#4e9af1; font-size:11px;">Open offer page ↗</a>
            </div>
            ${t.history ? `<div style="color:#888; font-size:11px; margin-top:2px;">${esc(t.history)}</div>` : ''}`;
    }

    function sortedVisibleTraders() {
        const q = normTitle(radarSettings.search);
        const list = radarTraders.filter(t => !radarShady(t))
            .filter(t => !q || normTitle(t.name).includes(q) || [...t.theirs, ...t.mine].some(e => normTitle(e.title).includes(q)));
        const by = {
            best: (a, b) => (b.dealCount > 0) - (a.dealCount > 0) || (a.deals[0]?.score ?? 9) - (b.deals[0]?.score ?? 9),
            most: (a, b) => b.dealCount - a.dealCount,
            value: (a, b) => (b.deals[0] ? b.deals[0].get.value : 0) - (a.deals[0] ? a.deals[0].get.value : 0),
            reliable: (a, b) => b.done - a.done,
            page: (a, b) => a.idx - b.idx
        }[radarSettings.sort] || (() => 0);
        return list.sort(by);
    }

    const radarExpanded = new Set();

    function optionRow(o, attrs) {
        const n = noteIcon(dealNoteParts(o, false));
        return `<div class="st-deal-row" style="display:flex; align-items:center; gap:8px; padding:4px 0 2px 14px; border-top:1px solid #2a2a40; margin-top:4px; flex-wrap:wrap;">
            ${comboBox(o, attrs)}<span style="color:#e74c3c; font-weight:bold; font-size:10px;">THEY GIVE</span><span>${partsHtml(o.get, 'theirs')}</span>
            <span style="margin-left:auto; display:flex; gap:6px; align-items:center; flex:none;">
                ${n.icon}${ratioBadge(o.ratio, true)}
                ${prepButton(attrs)}
            </span>
            ${n.body}
        </div>`;
    }

    // One thing you give, a short pick-one list of what you can get for it
    function familyHtml(f, attrsFor) {
        const giveNotes = dealNotes({ give: f.give, get: { parts: [] } }, true);
        return `<div data-gives="${f.give.parts.map(p => 'm' + p.e.gameId).join(' ')}" style="background:#1a1a2b; border:1px solid #2a2a40; border-radius:4px; padding:6px 8px; margin-top:6px;">
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                <span style="color:#28a745; font-weight:bold; font-size:10px;">YOU GIVE</span><span>${partsHtml(f.give, 'mine')}</span>
                <span style="color:#aaa; font-size:11px;">⇄ for one of ${f.options.length}:</span>
            </div>
            ${giveNotes}
            ${f.options.map(o => optionRow(o, attrsFor(o))).join('')}
        </div>`;
    }

    function renderTradersTab() {
        const list = sortedVisibleTraders();
        const sel = (v, l) => `<option value="${v}" ${radarSettings.sort === v ? 'selected' : ''}>${l}</option>`;
        const top = `<div style="display:flex; gap:8px; align-items:center; margin-bottom:8px; flex-wrap:wrap;">
            <input id="st-radar-search" type="text" placeholder="Filter by trader or game…" value="${esc(radarSettings.search)}" style="flex:1; min-width:180px; background:#1a1a2b; color:#fff; border:1px solid #555; border-radius:4px; padding:5px;">
            <span style="color:#aaa;">Sort</span>
            <select id="st-radar-sort">${sel('best', 'Best trade first')}${sel('most', 'Most trades')}${sel('value', 'Biggest trade value')}${sel('reliable', 'Most completed offers')}${sel('page', 'Page order')}</select>
        </div>`;
        if (!list.length) return top + '<div style="color:#aaa; padding:20px; text-align:center;">No traders match.</div>';
        const pageList = list.slice(0, radarTraderShown);
        const moreBtn = list.length > pageList.length ? `<button class="st-radar-moretraders" style="width:100%; padding:8px; background:#33334d; color:#8ab4f8; border:1px solid #556; border-radius:4px; cursor:pointer;">Show ${Math.min(40, list.length - pageList.length)} more traders (${list.length - pageList.length} left)</button>` : '';
        return top + pageList.map(t => {
            const partial = (t.theirsMore || t.mineMore) && !t.deep;
            const FAM_SHOWN = 4;
            // Offer page (one trader): the search box can't remove a trader, so it moves the matching trades to the
            // top and greys out the rest
            const q = t.isOffer ? normTitle(radarSettings.search) : '';
            const famHit = f => [...f.give.parts, ...f.options.flatMap(o => o.get.parts)].some(p => normTitle(p.e.title).includes(q));
            const fams = q ? [...t.families.filter(famHit), ...t.families.filter(f => !famHit(f))] : t.families;
            const open = radarExpanded.has(t.u) || !!q;
            const famList = open ? fams : fams.slice(0, FAM_SHOWN);
            const dealIdx = new Map(t.deals.map((d, i) => [d, i]));
            const deals = t.deals.length
                ? famList.map(f => { const h = familyHtml(f, o => `data-u="${t.u}" data-k="${dealIdx.get(o)}"`); return q && !famHit(f) ? `<div style="opacity:0.35;">${h}</div>` : h; }).join('') +
                  (t.families.length > FAM_SHOWN ? `<button class="st-radar-more" data-u="${t.u}" style="margin-top:6px; padding:4px 10px; background:#33334d; color:#8ab4f8; border:1px solid #556; border-radius:4px; cursor:pointer; font-size:11px;">${open ? 'Show fewer' : `Show all ${t.families.length} ways to trade with ${esc(t.name)}`}</button>` : '')
                : t.closest
                    ? `<div style="color:#f39c12; font-size:12px; margin-top:6px;">Nothing within ${radarSettings.min}–${radarSettings.max}. Closest:</div>${dealRow(t.closest, `data-u="${t.u}" data-k="closest"`)}`
                    : `<div style="color:#888; font-size:12px; margin-top:6px;">No priced games to compare${t.mine.some(e => !e.isGame) ? ' – set a price for your items in the panel' : ''}.</div>`;
            return `<div id="st-rt-${t.u}" style="background:#222235; border:1px solid #333; border-radius:6px; padding:10px 12px; margin-bottom:10px;">
                ${traderHeader(t)}
                <div style="color:#aaa; font-size:11px; margin-top:4px;">
                    They have ${t.theirs.filter(hasValue).length} of your wishes · want ${t.mine.filter(hasValue).length} of your tradables
                    ${t.dealCount ? ` · <b style="color:#28a745;">${t.dealCount} trade${t.dealCount === 1 ? '' : 's'} in ratio</b>` : ''}
                    ${partial ? ` · <span style="color:#f39c12;">more trades available</span> <button class="st-radar-load" data-u="${t.u}" style="padding:1px 6px; font-size:11px; background:#6c5ce7; color:#fff; border:none; border-radius:3px; cursor:pointer;">Load more</button>` : ''}
                </div>
                ${t.isOffer && t.deals.length ? '<div style="font-size:12px; font-weight:bold; color:#4e9af1; margin:10px 0 0;">1:1 – you give 1 game, they give 1</div>' : ''}
                ${deals}
            </div>`;
        }).join('') + moreBtn;
    }

    // Every item you could pick: your tradables ('mine') or the games the traders have ('theirs')
    function itemOptions(mode) {
        const map = new Map();
        radarTraders.filter(t => !radarShady(t)).forEach(t => (mode === 'mine' ? t.mine : t.theirs).forEach(e => {
            if (!hasValue(e) || gameExcluded(e)) return; // no value, no match
            if (radarSettings.onlyGames && !e.isGame) return;
            if (mode === 'theirs' && radarSettings.skipLocked && e.locked) return;
            const k = e.gameId;
            if (!map.has(k)) map.set(k, { e, amount: e.amount, traders: 0 });
            const o = map.get(k);
            o.traders++;
            o.amount = Math.max(o.amount, e.amount);
        }));
        return [...map.values()].sort((a, b) => (a.e.isGame - b.e.isGame) || b.traders - a.traders || a.e.title.localeCompare(b.e.title));
    }

    // Every trader's games you could get for one of your tradables (e.g. 3 TF2 keys), or the reverse
    function computeItemResults(mode) {
        const mine = mode === 'mine';
        const choice = mine ? radarItemChoice : radarTheirChoice;
        const opts = itemOptions(mode);
        if (!opts.length) return { mode, opts, rows: [], groups: [], itemGroups: [] };
        let opt = opts.find(o => o.e.gameId === choice.id);
        if (!opt) { opt = opts[0]; choice.id = opt.e.gameId; choice.qty = 1; }
        const qty = Math.min(choice.qty, opt.e.isGame ? 1 : Math.min(opt.amount, 10));
        const price = priceOf(opt.e);
        const { min, max } = getRatioLimits();
        const groups = [];
        if (price > 0) {
            radarTraders.filter(t => !radarShady(t)).forEach(t => {
                const fixedE = (mine ? t.mine : t.theirs).find(e => e.gameId === opt.e.gameId);
                if (!fixedE) return;
                const fixed = { parts: [{ e: fixedE, q: qty }], value: price * qty, hasItem: !fixedE.isGame };
                const cands = [];
                const others = mine ? bundleOptions(t.theirs, radarSettings.maxSide, e => !(radarSettings.skipLocked && e.locked))
                                    : bundleOptions(t.mine, radarSettings.maxSide);
                others.forEach(other => {
                    const give = mine ? fixed : other, get = mine ? other : fixed;
                    const r = get.value / give.value;
                    if (r < min || r > max) return;
                    cands.push({ give, get, ratio: r, score: closeness(r) + 0.04 * (other.parts.length - 1) });
                });
                const options = pruneOptions(cands, 5, 2, 0.08, mine ? (d => bundleSig(d.get)) : (d => bundleSig(d.give)));
                if (options.length) groups.push({ t, fixed, options, total: cands.length });
            });
        }
        // Regroup by the other side: one block per game (or pair), the traders offering it behind it
        const byOther = new Map();
        groups.forEach(g => g.options.forEach(o => {
            const other = mine ? o.get : o.give;
            const k = bundleSig(other);
            if (!byOther.has(k)) byOther.set(k, { other, fixed: g.fixed, entries: [] });
            byOther.get(k).entries.push({ t: g.t, d: o });
        }));
        const itemGroups = [...byOther.values()];
        itemGroups.forEach(ig => ig.entries.sort((x, y) => x.d.score - y.d.score));
        itemGroups.sort((x, y) => x.entries[0].d.score - y.entries[0].d.score || y.entries.length - x.entries.length);
        const rows = [];
        itemGroups.forEach(ig => { ig.off = rows.length; ig.entries.forEach(en => rows.push(en)); });

        return { mode, opts, opt, qty, price, rows, groups, itemGroups };
    }

    function renderItemsTab(mode) {
        const mine = mode === 'mine';
        const { opts, opt, qty, price, rows, groups, itemGroups } = computeItemResults(mode);
        radarItemResults = rows;
        if (!opts.length) return `<div style="color:#aaa; padding:20px; text-align:center;">${mine ? 'None of your tradables with a price are wanted on this page. Set prices under Custom prices.' : 'No priced game from the traders on this page. Set prices under Custom prices.'}</div>`;
        const find = radarFind.trim().toLowerCase();
        let visible = find ? opts.filter(o => o.e.title.toLowerCase().includes(find)) : opts;
        const total = visible.length;
        visible = visible.slice(0, 400);
        if (!visible.includes(opt)) visible.unshift(opt);
        const maxQ = opt.e.isGame ? 1 : Math.min(opt.amount, 10);
        const qtyOpts = [];
        for (let q = 1; q <= maxQ; q++) qtyOpts.push(`<option value="${q}" ${q === qty ? 'selected' : ''}>${q} × ${esc(opt.e.title)}${price > 0 ? ` ($${(price * q).toFixed(2)})` : ''}</option>`);
        const tabNames = { traders: 'Traders', items: 'By my item', theirs: 'By their item' };
        const head = `<div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; margin-bottom:8px;">
            ${radarPrevTab && radarPrevTab !== radarTab ? `<button class="st-radar-back" style="padding:3px 10px; background:#33334d; color:#8ab4f8; border:1px solid #556; border-radius:4px; cursor:pointer;">← ${tabNames[radarPrevTab]}</button>` : ''}
            <span style="color:#aaa;">${mine ? 'I want to trade away' : 'I want to get'}</span>
            <input id="st-radar-itemfind" placeholder="Find a game…" value="${esc(radarFind)}" style="width:150px; padding:4px 8px; background:#1a1a2b; color:#fff; border:1px solid #444; border-radius:4px;">
            <select id="${mine ? 'st-radar-item' : 'st-radar-titem'}" style="max-width:360px;">${visible.map(o => `<option value="${o.e.gameId}" ${o === opt ? 'selected' : ''}>${o.e.isGame ? '' : '🔑 '}${esc(o.e.title)} – ${mine ? 'wanted by' : 'offered by'} ${o.traders}</option>`).join('')}</select>
            ${total > 400 ? `<span style="color:#888; font-size:11px;">(first 400 of ${total}: type to find)</span>` : ''}
            ${maxQ > 1 ? `<select id="st-radar-qty">${qtyOpts.join('')}</select>` : ''}
        </div>`;
        if (!(price > 0)) return head + `<div style="color:#f39c12; padding:10px;">Set a price for ${esc(opt.e.title)} in the panel first.</div>`;
        if (!groups.length) return head + `<div style="color:#f39c12; padding:10px;">${mine ? `No trader has anything within ${radarSettings.min}–${radarSettings.max} for ${qty} × ${esc(opt.e.title)}.` : `Nothing of yours is within ${radarSettings.min}–${radarSettings.max} of ${qty} × ${esc(opt.e.title)} for any trader who has it.`} Try another amount, or widen the ratio.</div>`;
        const list = itemGroups.slice().sort((x, y) => radarItemSort === 'many'
            ? y.entries.length - x.entries.length || x.entries[0].d.score - y.entries[0].d.score
            : x.entries[0].d.score - y.entries[0].d.score);
        const fl = radarItemFilter.trim().toLowerCase();
        const matching = fl ? list.filter(ig => ig.other.parts.some(p => p.e.title.toLowerCase().includes(fl))) : list;
        const { min: rMin, max: rMax } = getRatioLimits();
        const chip = (en, idx, hidden) => {
            const k = traderKind(en.t);
            const tr = theirRatio(en.d);
            const notes = dealNotes(en.d, true).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
            const tip = `${en.t.name} · ${k.label}${k.why ? ' (' + k.why + ')' : ''} · ${en.t.done} offers done${tr !== null ? ' · their own ratio ' + tr.toFixed(2) : ''}${notes ? ' · ' + notes : ''}${en.t.shady ? ' · no trader status' : ''}`;
            const trHtml = tr !== null ? ` <span style="color:${tr >= rMin && tr <= rMax ? '#7bd88f' : '#f39c12'};" title="Ratio using the values this trader set">their ${tr.toFixed(2)}</span>` : '';
            return `<button class="st-radar-prep st-chip" data-item="${idx}" title="${esc(tip)}" style="display:${hidden ? 'none' : 'inline-block'}; margin:2px 4px 2px 0; padding:2px 8px; background:#2a2a40; color:#fff; border:1px solid #444; border-left:3px solid ${k.color}; border-radius:12px; cursor:pointer; font-size:11px;">${esc(en.t.name)} <span style="color:#888;">${en.t.done}</span>${trHtml}${notes || en.t.shady ? ' <span style="color:#f39c12;">⚠</span>' : ''}</button>`;
        };
        // One line per game: the game, a "Show N traders" button (or the trader when there is only one), the ratio
        const isRes = k => /reseller|retrader/i.test(k.label);
        const rowHTML = ig => {
            const all = ig.entries.map((en, i) => ({ en, idx: ig.off + i, k: traderKind(en.t) }))
                .sort((x, y) => (isRes(x.k) - isRes(y.k)) || y.en.t.done - x.en.t.done);
            const multi = all.length > 1;
            const quick = multi ? '' : chip(all[0].en, all[0].idx, false);
            const byKind = new Map();
            all.forEach(x => {
                if (!byKind.has(x.k.label)) byKind.set(x.k.label, { k: x.k, arr: [] });
                byKind.get(x.k.label).arr.push(x);
            });
            const full = [...byKind.values()].map(({ k, arr }) => `<span style="display:inline-flex; align-items:center; flex-wrap:wrap; margin-right:12px;">
                <span title="${esc(k.why)}" style="font-size:10px; padding:2px 7px; border-radius:8px; background:${k.color}; color:#fff; margin-right:5px;">${esc(k.label)} · ${arr.length}</span>${arr.map(x => chip(x.en, x.idx, false)).join('')}</span>`).join('');
            return `<div class="st-item-row" style="background:#1a1a2b; border:1px solid #2a2a40; border-radius:4px; padding:4px 8px; margin-bottom:3px;">
                <div style="display:flex; align-items:center; gap:10px; white-space:nowrap;">
                    <span style="flex:1 1 auto; min-width:0; overflow:hidden; text-overflow:ellipsis; font-size:12px; color:#fff;">${partsHtml(ig.other, mine ? 'theirs' : 'mine')}</span>
                    <span style="flex:none;">${multi ? `<button class="st-radar-rowmore" data-n="${all.length}" style="padding:2px 10px; background:#2a2a40; color:#8ab4f8; border:1px solid #556; border-radius:12px; cursor:pointer; font-size:11px;">Show ${all.length} traders ▾</button>` : quick}</span>
                    <span style="flex:none;">${ratioBadge(ig.entries[0].d.ratio, true)}</span>
                </div>
                ${multi ? `<div class="st-item-full" style="display:none; margin:4px 0 2px 4px; padding-top:4px; border-top:1px solid #2a2a40;">${full}</div>` : ''}
            </div>`;
        };
        const fixedLabel = mine ? 'YOU GIVE:' : 'YOU GET:';
        const fixedColor = mine ? '#28a745' : '#e74c3c';
        const otherColor = mine ? '#e74c3c' : '#28a745';
        const section = (title, label, items) => {
            if (!items.length) return '';
            const part = items.slice(0, radarItemShown);
            return `<h4 style="margin:14px 0 6px; color:#f39c12; border-bottom:1px solid #444; padding-bottom:4px;">${title} (${items.length})</h4>
            <div style="display:flex; align-items:flex-start; gap:12px; background:#222235; padding:10px 12px; border-radius:6px; border:1px solid #333;">
                <div style="flex:0 0 200px; position:sticky; top:0;">
                    <div style="font-size:10px; font-weight:bold; color:${fixedColor}; margin-bottom:4px;">${fixedLabel}</div>
                    <span style="color:${fixedColor}; font-weight:bold;">${partsHtml(groups[0].fixed)}</span>
                </div>
                <span style="color:#aaa; font-size:16px;">⇄</span>
                <div style="flex:1; min-width:0;">
                    <div style="font-size:10px; font-weight:bold; color:${otherColor}; margin-bottom:4px;">${label} (PICK ONE, ${items.length} OPTION${items.length === 1 ? '' : 'S'}):</div>
                    ${part.map(rowHTML).join('')}
                    ${items.length > part.length ? `<button class="st-radar-moregames" style="margin-top:6px; padding:6px 14px; background:#33334d; color:#8ab4f8; border:1px solid #556; border-radius:4px; cursor:pointer;">Show ${Math.min(25, items.length - part.length)} more (${items.length - part.length} left)</button>` : ''}
                </div>
            </div>`;
        };
        return head + `<div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; margin:4px 0 8px;">
                <input id="st-radar-itemfilter" placeholder="Filter the list…" value="${esc(radarItemFilter)}" style="width:170px; padding:4px 8px; background:#1a1a2b; color:#fff; border:1px solid #444; border-radius:4px;">
                <select id="st-radar-itemsort"><option value="fit" ${radarItemSort === 'fit' ? 'selected' : ''}>Closest to 1.00 first</option><option value="many" ${radarItemSort === 'many' ? 'selected' : ''}>Most traders first</option></select>
                <span style="color:#888; font-size:11px;">⇆ next to a game shows every trader for that game. Click a trader to prepare the offer · number = offers done · "their" = ratio with the values they set · ⚠ = note or no status</span>
            </div>
            ${section('1:1 Trades', mine ? 'YOU GET ONE GAME' : 'YOU GIVE ONE GAME', matching.filter(ig => ig.other.parts.length === 1))}
            ${section(mine ? '1:2 Trades' : '2:1 Trades', mine ? 'YOU GET TWO GAMES' : 'YOU GIVE TWO GAMES', matching.filter(ig => ig.other.parts.length > 1))}`;
    }

    // What kind of trader this is: the site's own status, or a guess when the status doesn't say.
    // `key` is what the trader filter works with.
    function traderKind(t) {
        if (t.isOffer) return { key: 'offer', label: 'This trader', color: '#3d566e', why: '' };
        const st = statusOf(t);
        if (/re-?trader/i.test(st)) return { key: 'retrader', label: 'Retrader', color: '#8e44ad', why: "Trader status: retrader" };
        if (/resell/i.test(st)) return { key: 'reseller', label: 'Reseller', color: '#d35400', why: 'Trader status: reseller' };
        const stock = t.theirs.length + (t.theirsMore ? t.theirsMore.count : 0);
        if (stock >= 80 || t.done >= 1000) return { key: 'likely', label: `${st || 'No status'} · likely reseller`, color: '#b9770e', why: stock >= 80 ? `Has ${stock} games matching your wishes: a very large stock` : `${t.done} offers done` };
        return st ? { key: 'other', label: st, color: '#2e7d5b', why: '' } : { key: 'nostatus', label: 'No status', color: '#3d566e', why: "Didn't set a trader status" };
    }

    // The ratio from the trader's side, using the values they set (only when they set any for this trade)
    function theirRatio(d) {
        let any = false;
        const val = ({ e, q }) => { if (e.cusval) { any = true; return e.cusval * q; } return priceOf(e) * q; };
        const receive = d.give.parts.reduce((x, p) => x + val(p), 0);
        const give = d.get.parts.reduce((x, p) => x + val(p), 0);
        return any && give > 0 ? receive / give : null;
    }

    // Re-renders the results window while keeping the scroll position and the caret of a box being typed in
    // (used when loading adds results in the background)
    function renderRadarBodyKeep() {
        const b = byId('st-radar-body');
        const top = b ? b.scrollTop : 0;
        const a = document.activeElement;
        const fid = a && a.id && b && b.contains(a) ? a.id : null;
        const pos = fid && a.selectionStart != null ? a.selectionStart : null;
        renderRadarBody();
        if (b) b.scrollTop = top;
        if (fid) {
            const box = byId(fid);
            if (box) {
                box.focus();
                if (pos != null) { try { box.setSelectionRange(pos, pos); } catch (e) { /* not a text box */ } }
            }
        }
    }

    let lastBodyTab = null;
    function renderRadarBody() {
        const body = byId('st-radar-body');
        if (!body) return;
        const keepTop = lastBodyTab === radarTab ? body.scrollTop : 0;
        body.classList.toggle('st-fill', radarTab === 'xpicker');
        lastBodyTab = radarTab;
        body.innerHTML = `<div id="st-radar-loadnote" style="display:${radarLoadNote ? 'block' : 'none'}; margin-bottom:8px; padding:6px 10px; background:#2d2a3a; color:#c9b8ff; border-radius:4px; font-size:12px;">${esc(radarLoadNote)}</div>` + (radarTab === 'xpicker' && !isOfferPage() ? renderCrossPicker()
            : !isOfferPage() && (radarTab === 'items' || radarTab === 'theirs') ? renderItemsTab(radarTab === 'theirs' ? 'theirs' : 'mine')
            : radarTab === 'xpicker' ? renderPickerTab() : renderTradersTab());
        document.querySelectorAll('.st-radar-tab').forEach(b => {
            const on = b.dataset.tab === radarTab;
            b.style.background = on ? '#4e9af1' : '#2a2a40';
            b.style.color = on ? '#fff' : '#aaa';
        });
        const xf = byId('st-xp-footer'); if (xf) xf.style.display = radarTab === 'xpicker' ? 'flex' : 'none';
        if (radarTab === 'xpicker') updateFreeUi();
        updateComboBar();
        setLoadUi();
        body.scrollTop = keepTop;
    }

    function openRadarModal(tab, scrollToU) {
        if (tab) { radarTab = tab; radarPrevTab = null; }
        let modal = byId('st-trade-modal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'st-trade-modal';
            modal.style.cssText = 'position:fixed; top:50%; left:50%; transform:translate(-50%,-50%); z-index:2147483648; width:1000px; max-width:95vw; height:85vh; max-height:85vh; background:#181824; color:#fff; border:1px solid #555; border-radius:8px; box-shadow:0 10px 40px rgba(0,0,0,0.9); font-family:sans-serif; font-size:13px; display:flex; flex-direction:column;';
            modal.innerHTML = `
                <div style="display:flex; align-items:center; gap:8px; padding:12px 16px; border-bottom:1px solid #333;">
                    <b style="font-size:16px; color:#4e9af1; margin-right:8px;">📡 Match Radar</b>
                    <button class="st-radar-tab" data-tab="traders" style="padding:6px 12px; border:none; border-radius:4px; cursor:pointer; font-weight:bold;">${isOfferPage() ? 'Trades' : 'Traders'}</button>
                    ${!isOfferPage() ? `<button class="st-radar-tab" data-tab="items" style="padding:6px 12px; border:none; border-radius:4px; cursor:pointer; font-weight:bold;">🔑 By my item</button><button class="st-radar-tab" data-tab="theirs" style="padding:6px 12px; border:none; border-radius:4px; cursor:pointer; font-weight:bold;">🎮 By their item</button>` : ''}
                    <button class="st-radar-tab" data-tab="xpicker" style="padding:6px 12px; border:none; border-radius:4px; cursor:pointer; font-weight:bold;">🎯 Picker</button>
                    <button id="st-radar-close" style="margin-left:auto; background:#e74c3c; color:#fff; border:none; border-radius:4px; padding:6px 12px; cursor:pointer;">Close</button>
                </div>
                <div id="st-radar-body" style="padding:12px 16px; overflow-y:auto; flex:1; min-height:0; overflow-anchor:none;"></div>
                ${isOfferPage() ? `<div id="st-queue" style="display:none; position:absolute; right:100%; top:0; margin-right:10px; width:360px; max-height:100%; overflow-y:auto; box-sizing:border-box; padding:10px 12px; background:#181824; border:1px solid #555; border-radius:8px; box-shadow:0 10px 40px rgba(0,0,0,0.9);"></div><div style="display:flex; justify-content:space-between; align-items:center; gap:12px; padding:10px 16px; border-top:1px solid #333;">
                    <span style="display:flex; flex-direction:column; gap:4px; min-width:0;">
                        <span style="display:flex; gap:14px; flex-wrap:wrap;">
                            <label style="display:flex; align-items:center; cursor:pointer; font-size:12px; color:#ddd;" title="Hide games, trades and combos that no longer fit the ratio range with what you ticked, instead of greying them out"><input type="checkbox" id="st-modal-hide-ratio" ${radarSettings.hideRatio ? 'checked' : ''}>Hide out of ratio</label>
                            <label style="display:flex; align-items:center; cursor:pointer; font-size:12px; color:#ddd;" title="Hide games, trades and combos that use a game already in your trade (or a queued one), instead of greying them out"><input type="checkbox" id="st-modal-hide-sel" ${radarSettings.hideSelected ? 'checked' : ''}>Hide in trade</label>
                        </span>
                    </span>
                    <span id="st-trades-sum" style="flex:1; min-width:0; text-align:center; font-size:12px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;"></span>
                    <span style="display:flex; gap:8px; flex:none;">
                        <button id="st-combo-clear" style="padding:8px 12px; background:#444; color:#fff; border:none; border-radius:4px; cursor:pointer;">Clear</button>
                        <button type="button" id="st-queue-add" title="Keep this trade in the queue and build another one" style="padding:8px 12px; background:#8e6b1f; color:#fff; border:none; border-radius:4px; cursor:pointer; font-weight:bold; white-space:nowrap;">＋ Add to queue</button>
                        <button id="st-combo-preview" style="padding:8px 16px; background:#28a745; color:#fff; border:none; font-weight:bold; border-radius:4px; cursor:pointer; white-space:nowrap;">👁 Preview</button>
                    </span>
                </div>` : `<div id="st-xp-footer" style="display:none; align-items:center; gap:14px; padding:10px 16px; border-top:1px solid #333;">
                    <label style="display:flex; align-items:center; cursor:pointer; font-size:12px; color:#ddd;" title="Hide games and combos that no longer fit the ratio range with what you ticked, instead of greying them out"><input type="checkbox" id="st-modal-hide-ratio" ${radarSettings.hideRatio ? 'checked' : ''}>Hide out of ratio</label>
                    <button id="st-xp-clear" style="margin-left:auto; padding:8px 12px; background:#444; color:#fff; border:none; border-radius:4px; cursor:pointer;">Clear</button>
                </div>`}`;
            document.body.appendChild(modal);

            modal.addEventListener('click', e => {
                const t = e.target;
                if (handleLookupClick(e)) return;
                if (t.id === 'st-radar-close') { modal.remove(); return; }
                if (t.id === 'st-modal-hide-ratio' || t.id === 'st-modal-hide-sel') {
                    radarSettings[t.id === 'st-modal-hide-ratio' ? 'hideRatio' : 'hideSelected'] = t.checked;
                    saveRadarSettings();
                    radarRecompute();
                    return;
                }
                if (t.id === 'st-queue-add') { addToQueue(); return; }
                if (t.id === 'st-queue-clear') { queueMarked.clear(); saveQueue([]); updateComboBar(); return; }
                if (t.classList && t.classList.contains('st-queue-del')) { queueMarked.clear(); const items = queueItems().filter((_, i) => i !== +t.dataset.i); saveQueue(items); updateComboBar(); return; }
                if (t.classList && t.classList.contains('st-queue-edit')) { editQueued(+t.dataset.i); return; }
                if (t.classList && t.classList.contains('st-queue-mark')) { if (t.checked) queueMarked.add(+t.dataset.i); else queueMarked.delete(+t.dataset.i); renderQueue(); return; }
                if (t.closest && t.closest('#st-queue-merge')) { mergeQueued(); updateComboBar(); return; }
                if (t.id === 'st-combo-clear') { clearAllSelections(); return; }
                if (t.id === 'st-xp-clear') { freeSel.m.clear(); freeSel.t.clear(); document.querySelectorAll('.st-free-filter').forEach(i => { i.value = ''; }); document.querySelectorAll('input.st-free:checked').forEach(b => { b.checked = false; }); updateFreeLive(); scheduleFreeUi(); return; }
                if (t.id === 'st-combo-preview' || t.id === 'st-queue-preview') { previewCombined(); return; }
                const fcombo = t.closest && t.closest('.st-free-combo');
                if (fcombo) {
                    if (fcombo.classList.contains('on')) { freeSel.m.clear(); freeSel.t.clear(); updateFreeUi(); return; } // second click clears it
                    freeSel.m = new Set(fcombo.dataset.m.split(','));
                    freeSel.t = new Set(fcombo.dataset.t.split(','));
                    dropConflicts(freeKeys(), 'free');
                    updateFreeUi();
                    return;
                }
                if (t.classList.contains('st-radar-tab')) { radarTab = t.dataset.tab; radarPrevTab = null; radarFind = ''; radarItemShown = 25; renderRadarBody(); return; }
                if (t.classList.contains('st-pivot')) {
                    // jump to every trader for this game (their item or one of yours), with a way back
                    const mineSide = t.dataset.side === 'mine';
                    radarPrevTab = radarTab;
                    Object.assign(mineSide ? radarItemChoice : radarTheirChoice, { id: t.dataset.id, qty: 1 });
                    radarTab = mineSide ? 'items' : 'theirs';
                    radarFind = ''; radarItemFilter = ''; radarItemShown = 25;
                    renderRadarBody();
                    byId('st-radar-body').scrollTop = 0;
                    return;
                }
                if (t.classList.contains('st-radar-back')) { radarTab = radarPrevTab || 'traders'; radarPrevTab = null; radarFind = ''; renderRadarBody(); return; }
                if (t.classList.contains('st-radar-rowmore')) {
                    const panel = t.closest('.st-item-row').querySelector('.st-item-full');
                    const open = panel.style.display === 'none';
                    panel.style.display = open ? 'block' : 'none';
                    t.textContent = open ? 'Hide traders ▴' : `Show ${t.dataset.n} traders ▾`;
                    return;
                }
                if (t.classList.contains('st-radar-moregames')) { radarItemShown += 25; renderRadarBody(); return; }
                if (t.classList.contains('st-radar-moretraders')) { radarTraderShown += 40; renderRadarBody(); return; }
                if (t.classList.contains('st-radar-more')) {
                    if (radarExpanded.has(t.dataset.u)) radarExpanded.delete(t.dataset.u); else radarExpanded.add(t.dataset.u);
                    renderRadarBody();
                    return;
                }
                if (t.classList.contains('st-radar-load')) {
                    const tr = radarTraders.find(x => x.u === t.dataset.u);
                    if (tr && !radarLoading) { t.disabled = true; t.textContent = 'Loading…'; deepLoad([tr], true); }
                    return;
                }
                const noteBtn = t.closest && t.closest('.st-note');
                if (noteBtn) {
                    const body = noteBtn.closest('.st-deal-row')?.querySelector(':scope > .st-note-body');
                    if (body) body.style.display = body.style.display === 'none' ? 'block' : 'none';
                    return;
                }
                if (t.classList.contains('st-radar-prep') || t.closest('.st-radar-prep')) {
                    const btn = t.classList.contains('st-radar-prep') ? t : t.closest('.st-radar-prep');
                    let trader, deal;
                    if (btn.dataset.xp !== undefined) {
                        const r = xpDeals.get(btn.dataset.xp);
                        if (r) { trader = r.t; deal = r.d; }
                    } else if (btn.dataset.item !== undefined) {
                        const r = radarItemResults[+btn.dataset.item];
                        if (r) { trader = r.t; deal = r.d; }
                    } else {
                        trader = radarTraders.find(x => x.u === btn.dataset.u);
                        deal = trader && (btn.dataset.k === 'closest' ? trader.closest : trader.deals[+btn.dataset.k]);
                    }
                    if (trader && deal) prepareOffer(trader, deal);
                }
            });
            modal.addEventListener('change', e => {
                const t = e.target;
                if (t.classList && t.classList.contains('st-combo-pick')) { toggleCombo(t); return; }
                if (t.classList && t.classList.contains('st-free-count')) {
                    freeUp[t.dataset.side] = t.value[0] === 'u';
                    freeShape[t.dataset.side] = +t.value.replace('u', '');
                    freeSel.m.clear(); freeSel.t.clear();
                    renderRadarBody();
                    return;
                }
                if (t.classList && t.classList.contains('st-free')) {
                    const set = freeSel[t.dataset.side];
                    if (t.checked) set.add(t.dataset.id); else set.delete(t.dataset.id);
                    if (t.checked) dropConflicts(freeKeys(), 'free');
                    updateFreeLive();
                    scheduleFreeUi();
                    return;
                }
                if (t.id === 'st-radar-sort') { radarSettings.sort = t.value; radarTraderShown = 40; saveRadarSettings(); renderRadarBody(); }
                else if (t.id === 'st-radar-item') { Object.assign(radarItemChoice, { id: t.value, qty: 1 }); radarItemShown = 25; renderRadarBody(); }
                else if (t.id === 'st-radar-itemsort') { radarItemSort = t.value; radarItemShown = 25; renderRadarBody(); }
                else if (t.id === 'st-radar-titem') { Object.assign(radarTheirChoice, { id: t.value, qty: 1 }); radarItemShown = 25; renderRadarBody(); }
                else if (t.id === 'st-radar-qty') { (radarTab === 'theirs' ? radarTheirChoice : radarItemChoice).qty = +t.value; renderRadarBody(); }
            });
            let searchTimer = null;
            // Debounced re-render that keeps the caret in the box being typed in
            const typing = (e, id, apply) => {
                apply(e.target.value);
                clearTimeout(searchTimer);
                searchTimer = setTimeout(() => {
                    const pos = e.target.selectionStart;
                    renderRadarBody();
                    const box = byId(id);
                    if (box) { box.focus(); box.setSelectionRange(pos, pos); }
                }, 250);
            };
            modal.addEventListener('input', e => {
                if (e.target.classList && e.target.classList.contains('st-free-filter')) {
                    const side = e.target.dataset.side, list = document.querySelector(`.st-free-list[data-side="${side}"]`), t = pickerTrader();
                    if (list && t && freeInfo[side].full > FREE_CAP) {
                        clearTimeout(freeTypeTimer);
                        freeTypeTimer = setTimeout(() => { list.innerHTML = freeRowsHTML(t, side === 'm', freeQuery(side)); list.scrollTop = 0; syncFree(); }, 200);
                        return;
                    }
                    syncFree();
                    return;
                }
                const id = e.target.id;
                if (id === 'st-radar-itemfind') {
                    typing(e, id, v => {
                        radarFind = v;
                        const mode = radarTab === 'theirs' ? 'theirs' : 'mine';
                        const q = radarFind.trim().toLowerCase();
                        const first = q ? itemOptions(mode).find(o => o.e.title.toLowerCase().includes(q)) : null;
                        if (first) Object.assign(mode === 'mine' ? radarItemChoice : radarTheirChoice, { id: first.e.gameId, qty: 1 });
                        radarItemShown = 25;
                    });
                } else if (id === 'st-radar-itemfilter') {
                    typing(e, id, v => { radarItemFilter = v; radarItemShown = 25; });
                } else if (id === 'st-radar-search') {
                    typing(e, id, v => { radarSettings.search = v; radarTraderShown = 40; });
                }
            });
        }
        if (scrollToU) {
            const at = sortedVisibleTraders().findIndex(x => x.u === scrollToU);
            if (at >= radarTraderShown) radarTraderShown = at + 1;
        }
        renderRadarBody();
        if (scrollToU) {
            const card = byId(`st-rt-${scrollToU}`);
            if (card) {
                card.scrollIntoView({ block: 'start' });
                card.style.outline = '2px solid #4e9af1';
            } else {
                const status = byId('st-status');
                if (status) status.innerText = 'That trader is hidden by your filters.';
            }
        }
    }

    // ---------- Offer page: the two game lists read as ONE trader, so the same panel works there ----------

    const realOfferPage = () => !!byId('new-offer') || /^\/offer\//.test(location.pathname); // the page with the offer form
    const singleMatches = () => /^\/matches\/?$/.test(location.pathname) && /[?&]u=\d+/.test(location.search); // one trader's matches: same view, no form
    const isOfferPage = () => realOfferPage() || singleMatches(); // "offer layout": one trader, picker in the Trades tab, tick boxes + Preview + queue
    const pageU = () => new URLSearchParams(location.search).get('u');

    function readOfferSide(isMine) {
        const entries = new Map();
        getSideElements(isMine).forEach((el, idx) => {
            const a = el.querySelector('a[href*="/game/"]');
            const m = a && (a.getAttribute('href') || '').match(/\/game\/(\d+)/);
            const gameId = m ? m[1] : (isMine ? 'm' : 't') + idx;
            const amount = getAmount(el);
            if (entries.has(gameId)) { entries.get(gameId).amount += amount; return; }
            entries.set(gameId, {
                gameId, title: getCleanTitle(el), isMine, el,
                checkbox: getRowCheckbox(el), qtyControl: getQtyControl(el),
                sitePrice: getSitePrice(el), isGame: isGameElement(el), amount,
                cusval: null, notes: [], flags: [], warns: [], locked: false,
                ggu: a ? a.getAttribute('data-ggu') : null,
                steamUrl: getSteamUrl(el),
                lestradesUrl: a ? new URL(a.getAttribute('href'), location.origin).href : null
            });
        });
        return [...entries.values()];
    }

    function buildOfferTrader() {
        const first = document.querySelector('#new-offer .user-side');
        const prof = (first && first.querySelector('a[href^="/@"]')) || document.querySelector('#new-offer a[href^="/@"]') || document.querySelector('a[href^="/@"]');
        // the link text can be just "Profile": then the user name is in the address (/@name)
        const slug = prof ? decodeURIComponent(((prof.getAttribute('href') || '').match(/^\/@([^/?#]+)/) || [])[1] || '') : '';
        const text = prof ? prof.textContent.replace(/\s+/g, ' ').trim() : '';
        return {
            idx: 0, u: pageU(), isOffer: true,
            name: (text && !/^(view\s+)?(their\s+)?profile$/i.test(text) ? text : slug) || 'this trader',
            profile: null, done: 0, last: '', status: '', iconKey: '', balance: null, shady: false, history: '',
            mine: readOfferSide(true), theirs: readOfferSide(false), theirsMore: null, mineMore: null,
            h1: document.createElement('h1'), host: document.createElement('div'),
            deep: true, deals: [], families: [], dealCount: 0, closest: null, stale: true, _keys: null
        };
    }

    // --- combined offer: tick several trades that don't share a game ---
    const comboSel = new Map(); // dealSig -> deal
    const dealSig = d => bundleSig(d.give) + '>' + bundleSig(d.get);
    const dealKeys = d => [...d.give.parts.map(p => 'm' + p.e.gameId), ...d.get.parts.map(p => 't' + p.e.gameId)];
    const rowRef = e => ({ title: e.title, element: e.el, checkbox: e.el ? getRowCheckbox(e.el) : null, qtyControl: e.el ? getQtyControl(e.el) : null });
    const partRefs = parts => parts.flatMap(({ e, q }) => Array.from({ length: q }, () => rowRef(e)));

    function findDeal(u, k) {
        const t = radarTraders.find(x => String(x.u) === String(u)) || radarTraders[0];
        if (!t) return null;
        return k === 'closest' ? t.closest : t.deals[+k] || null; // same index the Prepare button uses
    }

    // The deal a ☑ box stands for (a Trades-tab row: data-u / data-k)
    const boxDeal = b => findDeal(b.dataset.u, b.dataset.k);

    // Drops every selected trade (and the picker ticks) that use one of these games. Trades only ever replace each other
    // when they share an ACTUAL game (same side). keep = 'free' while the picker itself is being edited.
    function dropConflicts(keys, keep) {
        [...comboSel.entries()].forEach(([sig, d]) => { if (dealKeys(d).some(k => keys.has(k))) comboSel.delete(sig); });
        document.querySelectorAll('.st-combo-pick').forEach(b => { const d = boxDeal(b); b.checked = !!d && comboSel.has(dealSig(d)); });
        if (keep !== 'free' && [...freeKeys()].some(k => keys.has(k))) { freeSel.m.clear(); freeSel.t.clear(); }
    }

    function toggleCombo(cb) {
        const deal = boxDeal(cb);
        if (!deal) return;
        const sig = dealSig(deal);
        if (!cb.checked) { comboSel.delete(sig); updateComboBar(); return; }
        if (dealKeys(deal).some(k => queueKeys().has(k))) { cb.checked = false; updateComboBar(); return; } // already in a queued offer
        dropConflicts(new Set(dealKeys(deal)), null);
        comboSel.set(sig, deal);
        cb.checked = true;
        updateComboBar();
    }

    // ---- queue: several separate offers to the same trader, sent one after the other ----
    const QUEUE_KEY = 'st_trade_queue';
    const offerU = () => new URLSearchParams(location.search).get('u') || '';
    let queueCache = null;
    const queueItems = () => {
        if (!queueCache) {
            const q = GM_getValue(QUEUE_KEY, null);
            queueCache = q && String(q.u) === String(offerU()) && Array.isArray(q.items) ? q.items : [];
        }
        return queueCache;
    };
    const saveQueue = items => { queueCache = items; GM_setValue(QUEUE_KEY, { u: offerU(), items }); };
    const queueKeys = () => {
        const k = new Set();
        queueItems().forEach(it => { it.mine.forEach(g => k.add('m' + g.gameId)); it.theirs.forEach(g => k.add('t' + g.gameId)); });
        return k;
    };

    const queueMarked = new Set(); // queued offers ticked to be combined
    function renderQueue() {
        const box = byId('st-queue');
        if (!box) return;
        if (!box.dataset.fold) { box.dataset.fold = '1'; box.addEventListener('click', e => { if (e.target.closest('.st-q-head') && !e.target.closest('button')) { box.classList.toggle('st-open'); renderQueue(); } }); }
        const items = queueItems();
        box.style.display = items.length ? 'block' : 'none';
        [...queueMarked].forEach(i => { if (i >= items.length) queueMarked.delete(i); });
        if (!items.length) { box.innerHTML = ''; return; }
        const { min, max } = getRatioLimits();
        const rc = r => r >= min && r <= max ? '#28a745' : '#e74c3c';
        const names = list => list.map(g => `<div style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${esc(g.title)}">${esc(g.title)}${g.qty > 1 ? ' ×' + g.qty : ''}</div>`).join('');
        const give = items.reduce((a, it) => a + it.give, 0), get = items.reduce((a, it) => a + it.get, 0);
        const tr = give > 0 ? get / give : 0;
        const marked = [...queueMarked];
        const mg = marked.reduce((a, i) => a + items[i].give, 0), mt = marked.reduce((a, i) => a + items[i].get, 0);
        box.innerHTML = `<div class="st-q-head" style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                <b style="font-size:13px; color:#f39c12;" title="Each one becomes its own offer. Preview opens one tab per offer.">📋 Queued offers (${items.length})<span class="st-q-fold">${box.classList.contains('st-open') ? '▴' : '▾'}</span></b>
                <button id="st-queue-clear" style="padding:4px 10px; background:#444; color:#fff; border:none; border-radius:4px; cursor:pointer; font-size:11px;">Clear</button></div><div class="st-q-body">
            `
            + items.map((it, i) => { const r = it.give > 0 ? it.get / it.give : 0; return `<div style="background:#222235; border:1px solid ${queueMarked.has(i) ? '#4e9af1' : '#333'}; border-radius:6px; padding:6px 8px; margin-bottom:6px; font-size:12px;">
                <div style="display:flex; align-items:center; gap:6px; margin-bottom:4px;">
                    <input type="checkbox" class="st-queue-mark" data-i="${i}" ${queueMarked.has(i) ? 'checked' : ''} title="Tick two or more to combine them into one offer">
                    <b style="color:#aaa;">#${i + 1}</b>
                    <span style="margin-left:auto; font-weight:bold; color:${rc(r)};">${r.toFixed(2)}</span>
                    <span class="st-queue-edit" data-i="${i}" title="Edit: take this offer out of the queue and back into the picker">✎</span><span class="st-queue-del" data-i="${i}" title="Remove from the queue">✕</span>
                </div>
                <div style="display:grid; grid-template-columns:1fr 18px 1fr; column-gap:6px; align-items:start;">
                    <div style="font-size:10px; font-weight:bold; color:#28a745;">YOU GIVE $${it.give.toFixed(2)}</div>
                    <span style="grid-row:span 2; align-self:center; text-align:center; color:#8a8aa3; font-size:14px;">⇄</span>
                    <div style="font-size:10px; font-weight:bold; color:#e74c3c;">THEY GIVE $${it.get.toFixed(2)}</div>
                    <div style="min-width:0;">${names(it.mine)}</div>
                    <div style="min-width:0;">${names(it.theirs)}</div>
                </div></div>`; }).join('')
            + `<button id="st-queue-merge" ${marked.length >= 2 ? '' : 'disabled'} title="Tick two or more offers above to combine them into one" style="width:100%; padding:6px; margin-bottom:6px; background:#4e9af1; color:#fff; border:none; border-radius:4px; cursor:pointer; font-size:12px; font-weight:bold;">${marked.length >= 2 ? `Combine ${marked.length} into one offer · ratio ${(mg > 0 ? mt / mg : 0).toFixed(2)}` : 'Combine ticked offers'}</button>`
            + `<div style="border-top:1px solid #333; padding-top:6px; font-size:12px;">
                <div class="st-q-row"><span style="color:#aaa;">You give in total</span><b style="color:#28a745;">$${give.toFixed(2)}</b></div>
                <div class="st-q-row"><span style="color:#aaa;">They give in total</span><b style="color:#e74c3c;">$${get.toFixed(2)}</b></div>
                <div class="st-q-row"><span style="color:#aaa;">Total ratio</span><b style="color:${rc(tr)};">${tr.toFixed(2)}</b></div>
                <div class="st-q-row"><span style="color:#aaa;" title="How far the total is from an even trade">Value left over</span><b style="color:#ccc;">${get - give >= 0 ? '+' : '−'}$${Math.abs(get - give).toFixed(2)}</b></div>
            </div></div>`;
    }

    // A queued offer goes back into the picker (shape set to fit it), so it can be changed and queued again
    function editQueued(i) {
        const items = queueItems(), it = items[i];
        if (!it) return;
        queueMarked.clear();
        saveQueue(items.filter((_, j) => j !== i));
        clearOtherSelections();
        const ids = list => list.map(g => String(g.gameId));
        freeShape.m = Math.min(3, Math.max(1, it.mine.length)); freeShape.t = Math.min(3, Math.max(1, it.theirs.length));
        freeUp.m = freeUp.t = false;
        freeSel.m = new Set(ids(it.mine).slice(0, 3)); freeSel.t = new Set(ids(it.theirs).slice(0, 3));
        renderRadarBody();
        const fw = document.querySelector('.st-free-wrap'); if (fw && fw.scrollIntoView) fw.scrollIntoView({ block: 'start' });
    }

    // Several queued offers become one (same games add up their amounts)
    function mergeQueued() {
        const items = queueItems(), idx = [...queueMarked].sort((a, b) => a - b);
        if (idx.length < 2) return;
        const add = (list, g) => { const x = list.find(y => String(y.gameId) === String(g.gameId)); if (x) x.qty += g.qty; else list.push({ ...g }); };
        const merged = { mine: [], theirs: [], give: 0, get: 0 };
        idx.forEach(i => { const it = items[i]; it.mine.forEach(g => add(merged.mine, g)); it.theirs.forEach(g => add(merged.theirs, g)); merged.give += it.give; merged.get += it.get; });
        const rest = items.filter((_, i) => !queueMarked.has(i));
        rest.splice(idx[0], 0, merged);
        queueMarked.clear();
        saveQueue(rest);
    }

    function addToQueue() {
        const sel = offerSelection();
        const el = byId('st-combo-sum');
        if (!sel || !sel.pack.mine.length || !sel.pack.theirs.length) { if (el) { el.style.color = '#e74c3c'; el.textContent = 'Select games on both sides first, then add the trade to the queue.'; } return; }
        saveQueue([...queueItems(), { mine: sel.pack.mine, theirs: sel.pack.theirs, give: sel.give, get: sel.get }]);
        clearAllSelections();
    }

    // One new tab per offer: each tab ticks its own trade and clicks the site's Preview (the trade travels under a short id in the #hash)
    function openOffersInTabs(offers) {
        const base = `${location.origin}/offer/?u=${offerU()}`;
        offers.forEach((o, i) => {
            const id = Date.now().toString(36) + i;
            GM_setValue('st_pending_' + id, { u: offerU(), ts: Date.now(), mine: o.mine, theirs: o.theirs });
            const url = base + '#st=' + id;
            if (typeof GM_openInTab === 'function') GM_openInTab(url, { active: false, insert: true });
            else window.open(url, '_blank');
        });
    }

    // Everything chosen right now: the picker ticks plus every ticked trade (they never share a game)
    function offerSelection() {
        const my = [], their = [], pm = [], pt = [];
        const packAdd = (list, id, title, q) => { const x = list.find(y => String(y.gameId) === String(id)); if (x) x.qty += q; else list.push({ gameId: id, title, qty: q }); };
        let n = 0, give = 0, get = 0;
        if (freeCount() > 0) {
            const mine = [...freeSel.m].map(id => freeEntry('m', id)).filter(Boolean), theirs = [...freeSel.t].map(id => freeEntry('t', id)).filter(Boolean);
            my.push(...mine.map(rowRef)); their.push(...theirs.map(rowRef)); n++;
            mine.forEach(e => packAdd(pm, e.gameId, e.title, 1)); theirs.forEach(e => packAdd(pt, e.gameId, e.title, 1));
            give += mine.reduce((x, e) => x + priceOf(e), 0); get += theirs.reduce((x, e) => x + priceOf(e), 0);
        }
        comboSel.forEach(d => {
            my.push(...partRefs(d.give.parts)); their.push(...partRefs(d.get.parts)); n++;
            d.give.parts.forEach(({ e, q }) => packAdd(pm, e.gameId, e.title, q)); d.get.parts.forEach(({ e, q }) => packAdd(pt, e.gameId, e.title, q));
            give += d.give.value; get += d.get.value;
        });
        return n ? { my, their, give, get, n, pack: { mine: pm, theirs: pt } } : null;
    }

    // Every game ('m' + id = yours, 't' + id = theirs) that the current selection already uses
    function selectedKeys() {
        const keys = new Set();
        comboSel.forEach(d => dealKeys(d).forEach(k => keys.add(k)));
        freeKeys().forEach(k => keys.add(k));
        queueKeys().forEach(k => keys.add(k)); // games of queued offers count as taken
        return keys;
    }

    // Anything that uses a game that is already selected somewhere else is greyed out (not hidden)
    function applyConflicts() {
        { const nk = selectedKeys(); if (nk.size !== conflictKeys.size || [...nk].some(k => !conflictKeys.has(k))) conflictKeys = nk; } // same games: keep the same Set, so the cached lists stay valid
        // only the game that is already selected is greyed (its name), plus the tick box of every trade that uses it
        document.querySelectorAll('.st-combo-pick').forEach(b => {
            const deal = boxDeal(b);
            const clash = !!deal && !b.checked && dealKeys(deal).some(k => conflictKeys.has(k));
            b.classList.toggle('st-clash', clash);
            b.title = clash ? 'Uses a game that is already in the offer – ticking this swaps the other trade out' : 'Add to the offer (tick several that do not share a game)';
            const rowEl = b.closest('.st-deal-row, .st-item-row, [data-dealrow]');
            if (rowEl) rowEl.classList.toggle('st-unavail', hideBy(clash, false));
        });
        document.querySelectorAll('[data-gives]').forEach(f => { // a group whose every trade is hidden goes too
            const rows = [...f.querySelectorAll('.st-deal-row')];
            f.classList.toggle('st-unavail', hideOn() && rows.length > 0 && rows.every(r => r.classList.contains('st-unavail')));
        });
        document.querySelectorAll('[data-gk]').forEach(n => {
            let own = false;
            const row = n.closest('.st-deal-row, .st-item-row, [data-dealrow]');
            const fam = n.closest('[data-gives]');
            if (row) own = !!row.querySelector('.st-combo-pick:checked');
            else if (fam) own = !!fam.querySelector('.st-combo-pick:checked');
            const clash = !own && conflictKeys.has(n.dataset.gk);
            n.style.opacity = clash ? '0.35' : '';
        });
        // 2:2-style combos: the ones that still fit come first, the greyed ones sink below them (up to COMBO_SHOW in all)
        refreshFreeChips();
        const ownFree = freeKeys();
        const chips = [...document.querySelectorAll('.st-free-combo')].map(btn => {
            const ms = new Set(btn.dataset.m.split(',')), ts = new Set(btn.dataset.t.split(','));
            const keys = [...ms].map(i => 'm' + i).concat([...ts].map(i => 't' + i));
            const clashed = keys.some(k => conflictKeys.has(k) && !ownFree.has(k)), mism = ![...freeSel.m].every(i => ms.has(i)) || ![...freeSel.t].every(i => ts.has(i));
            return { btn, clashed, mism, off: clashed || mism };
        });
        let shownFree = 0;
        [...chips.filter(c => !c.off), ...chips.filter(c => c.mism && !c.clashed), ...chips.filter(c => c.clashed)].forEach(c => {
            const hidden = hideBy(c.clashed, c.mism) || shownFree >= COMBO_SHOW;
            if (!hidden) shownFree++;
            c.btn.style.order = c.clashed ? '3' : c.mism ? '1' : '';
            c.btn.style.opacity = !hidden && c.off ? '0.35' : '';
            c.btn.classList.toggle('st-unavail', hidden);
        });
        syncFree();
    }

    function updateComboBar() {
        if (!byId('st-combo-preview')) return; // offer layout only
        applyConflicts();
        renderQueue();
        const sel = offerSelection();
        const pb = byId('st-combo-preview');
        if (pb) {
            const n = queueItems().length + (sel && sel.pack.mine.length && sel.pack.theirs.length ? 1 : 0);
            pb.textContent = n > 1 ? `👁 Preview ${n} offer${n > 1 ? 's' : ''} (one tab each)` : '👁 Preview';
        }
        const qa = byId('st-queue-add');
        if (qa) { const ready = !!sel && sel.pack.mine.length > 0 && sel.pack.theirs.length > 0; qa.disabled = !ready; qa.style.opacity = ready ? '' : '0.4'; }
        const ts = byId('st-trades-sum');
        if (ts) {
            let give = 0, get = 0;
            comboSel.forEach(d => { give += d.give.value; get += d.get.value; });
            if (radarTab === 'xpicker' || !comboSel.size) { ts.textContent = ''; ts.style.display = 'none'; }
            else {
                const { min, max } = getRatioLimits(), r = give > 0 ? get / give : 0, ok = r >= min && r <= max;
                ts.style.display = '';
                ts.style.color = ok ? '#28a745' : '#e74c3c';
                ts.textContent = `${comboSel.size} trade${comboSel.size > 1 ? 's' : ''} ticked · you give $${give.toFixed(2)} ⇄ they give $${get.toFixed(2)} · ratio ${r.toFixed(2)}${ok ? '' : ` (outside ${min}–${max})`}`;
            }
        }
    }

    function previewCombined() {
        const sel = offerSelection();
        const queued = queueItems();
        const hasSel = !!sel && sel.pack.mine.length > 0 && sel.pack.theirs.length > 0;
        if (queued.length) { // several offers: every one gets its own tab
            const offers = hasSel ? [...queued, { mine: sel.pack.mine, theirs: sel.pack.theirs }] : [...queued];
            if (offers.length === 1 && realOfferPage()) { // just one: right here
                saveQueue([]);
                clearOtherSelections();
                byId('st-trade-modal')?.remove();
                applyPendingOffer({ mine: offers[0].mine, theirs: offers[0].theirs });
                return;
            }
            saveQueue([]);
            clearOtherSelections();
            byId('st-trade-modal')?.remove();
            openOffersInTabs(offers);
            return;
        }
        if (!sel) { updateComboBar(); return; }
        byId('st-trade-modal')?.remove();
        if (!realOfferPage()) { // /matches/?u=: there is no offer form here, so the offer page opens in a new tab and sets it up
            if (hasSel) openOffersInTabs([{ mine: sel.pack.mine, theirs: sel.pack.theirs }]);
            return;
        }
        setupOfferOnPage(sel.my, sel.their);
    }

    function clearOtherSelections() {
        comboSel.clear();
        freeSel.m.clear(); freeSel.t.clear();
        document.querySelectorAll('.st-combo-pick').forEach(b => { b.checked = false; });
    }

    function clearAllSelections() {
        clearOtherSelections();
        updateComboBar();
    }

    // --- 2:2 card: tick two of yours and two of theirs (a picker on both sides, two columns) ---
    const freeSel = { m: new Set(), t: new Set() };
    const freeShape = { m: 1, t: 2 }; // how many games each side gives: 1:2, 2:1 or 2:2
    const freeUp = { m: false, t: false }; // "up to N" instead of exactly N games on that side
    const freeMax = side => freeShape[side];
    const freeMin = side => freeUp[side] ? 1 : freeShape[side];
    const freeLabel = side => (freeUp[side] ? 'up to ' : '') + freeShape[side];
    const freeCount = () => freeSel.m.size + freeSel.t.size;
    const freeKeys = () => freeCount() > 0 ? new Set([...[...freeSel.m].map(i => 'm' + i), ...[...freeSel.t].map(i => 't' + i)]) : new Set();
    const idxCache = new WeakMap();
    const entryIndex = arr => {
        let m = idxCache.get(arr);
        if (!m || m.n !== arr.length) {
            m = new Map();
            for (const e of arr) { const k = String(e.gameId); if (!m.has(k)) m.set(k, e); }
            m.n = arr.length;
            idxCache.set(arr, m);
        }
        return m;
    };
    const freeEntry = (side, id) => {
        const k = String(id), list = x => side === 'm' ? x.mine : x.theirs;
        const t = pickerTrader();
        const f = t ? entryIndex(list(t)).get(k) : undefined;
        if (f || isOfferPage()) return f;
        for (const x of radarTraders) { const e = entryIndex(list(x)).get(k); if (e) return e; }
        return undefined;
    };
    const freePrice = (side, id) => { const e = freeEntry(side, id); return e ? priceOf(e) : 0; };

    // The closest trades of the current shape (1, 2, 3 or "up to N" games per side) for one trader's lists.
    // Every combo has to contain the games in needM / needT, and games the block functions refuse are not used.
    const setsCache = new WeakMap();
    function findCombos(t, needM, needT, blockM, blockT, limit, lim) {
        const { min, max } = getRatioLimits();
        let tc = setsCache.get(t);
        if (!tc || tc.priceMap !== priceMap || tc.cSig !== conflictSig() || tc.sig !== excludeList.join(',') + !!radarSettings.skipLocked + t.mine.length + ',' + t.theirs.length) {
            tc = { priceMap, cSig: conflictSig(), sig: excludeList.join(',') + !!radarSettings.skipLocked + t.mine.length + ',' + t.theirs.length, m: new Map() };
            setsCache.set(t, tc);
        }
        const cachedSets = (arr, side, need, blocked) => {
            const k = [side, [...need].sort().join(','), freeMin(side), freeMax(side), lim[side], String(blocked)].join('|');
            if (!tc.m.has(k)) { if (tc.m.size > 40) tc.m.clear(); tc.m.set(k, sets(arr(), side, need, blocked)); }
            return tc.m.get(k);
        };
        const list = (arr, isMine) => arr.filter(e => e.isGame && priceOf(e) > 0 && !gameExcluded(e) && !(!isMine && radarSettings.skipLocked && e.locked))
            .map(e => ({ id: String(e.gameId), title: e.title, price: priceOf(e), e })).sort((a, b) => a.price - b.price);
        const sets = (arr, side, need, blocked) => {
            const req = [...need].map(id => arr.find(g => g.id === String(id)));
            if (req.some(g => !g)) return [];
            let all = [], any = false;
            for (let k = freeMin(side); k <= freeMax(side); k++) {
                if (req.length > k) continue;
                const pool = arr.filter(g => !req.includes(g) && !blocked(g)), pick = k - req.length;
                if (pick >= 2 && nCr(pool.length, pick) > lim[side]) continue;
                any = true;
                const base = pick === 0 ? [[]] : pick === 1 ? pool.map(g => [g]) : combinationsExact(pool, pick);
                const built = base.map(x => req.length ? req.concat(x) : x).filter(x => req.length > 0 || !hasExtremeDisparity(x)) /* a set with a game you ticked is your choice, however far apart the prices are (the picker already offers those games) */.map(x => ({ gs: x, v: x.reduce((a, g) => a + g.price, 0) }));
                for (const b of built) all.push(b);
            }
            return any ? all.sort((x, y) => x.v - y.v) : null;
        };
        const ms = cachedSets(() => list(t.mine, true), 'm', needM, blockM), ts = cachedSets(() => list(t.theirs, false), 't', needT, blockT);
        if (!ms || !ts) return [];
        const vals = ts.map(o => o.v);
        const out = [];
        // few sets on one side (games ticked): take more partners for each, so the list is not stuck on 2 even though more fit the range
        const per = Math.max(2, Math.ceil(limit * 2 / Math.max(1, ms.length)));
        ms.forEach(mp => nearestK(vals, mp.v, mp.v * min, mp.v * max, per).forEach(i => out.push({ my: mp.gs, their: ts[i].gs, ratio: ts[i].v / mp.v })));
        out.sort((a, b) => closeness(a.ratio) - closeness(b.ratio));
        return out.slice(0, limit);
    }

    // The closest trades that contain what is ticked in the picker. Offer page: the one trader. Matches page: every trader
    // that can still do it, each combo tagged with its trader.
    function freeCombos() {
        if (isOfferPage()) {
            const t = radarTraders[0];
            if (!t) return [];
            return findCombos(t, freeSel.m, freeSel.t, g => conflictKeys.has('m' + g.id), g => conflictKeys.has('t' + g.id), 15, { m: 20000, t: 200000 });
        }
        const out = [];
        qualifyingTraders().slice(0, 60).forEach(t => traderCombos(t).forEach(c => out.push({ ...c, trader: t })));
        out.sort((a, b) => closeness(a.ratio) - closeness(b.ratio));
        const seen = new Set();
        return out.filter(c => { const k = c.my.map(g => g.id).sort().join(',') + '>' + c.their.map(g => g.id).sort().join(','); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 5); // the same trade from several traders counts once
    }

    const countSel = (side, label) => `<label style="font-size:12px; color:#ccc; display:flex; align-items:center; gap:4px;">${label}<select class="st-free-count" data-side="${side}" style="padding:3px 6px; background:#1a1a2b; color:#fff; border:1px solid #444; border-radius:4px; font-size:12px;">${[[1, 1, 0], [2, 2, 0], [3, 3, 0], [4, 2, 1], [5, 3, 1]].map(([, n, up]) => `<option value="${up ? 'u' : ''}${n}"${freeShape[side] === n && !!freeUp[side] === !!up ? ' selected' : ''}>${up ? 'up to ' : ''}${n}</option>`).join('')}</select></label>`;

    function freeChipsHTML() {
        return freeCombos().map(c => { const my = c.my.map(g => esc(g.title)).join(' + '), th = c.their.map(g => esc(g.title)).join(' + '); return `<button type="button" class="st-free-combo" data-m="${c.my.map(g => esc(g.id)).join(',')}" data-t="${c.their.map(g => esc(g.id)).join(',')}" title="${my} ⇄ ${th} – tick exactly these games" style="${comboRowStyle}"><span style="flex: 1; ${comboCut}">${my}</span><span style="flex: none; color: #8a8aa3;">⇄</span><span style="flex: 1; ${comboCut}">${th}</span>${comboFit(c.ratio)}</button>`; }).join('');
    }

    // Rebuilds the best combos when the ticks (or what other selections took) changed: always the closest trades that include what is ticked
    function refreshFreeChips() {
        const box = byId('st-free-chips');
        if (!box) return;
        const own = freeKeys();
        const sig = JSON.stringify([freeShape, freeUp, [...freeSel.m].sort(), [...freeSel.t].sort(), [...conflictKeys].filter(k => !own.has(k)).sort()]);
        if (box.dataset.sig === sig) return;
        box.dataset.sig = sig;
        const html = freeChipsHTML();
        box.innerHTML = html || '<div style="color:#666; font-size:11px;">No trade in your ratio with this.</div>';
        const ttl = byId('st-free-chips-title');
        if (ttl) { ttl.textContent = freeCount() > 0 ? 'BEST COMBOS WITH YOUR PICKS:' : 'BEST COMBOS:'; }
    }

    // The rows of one picker list: most expensive first, up to 1500, ticked games always included
    const FREE_CAP = 1500;
    let freeTypeTimer = null;
    const freeInfo = { m: { full: 0, total: 0, shown: 0 }, t: { full: 0, total: 0, shown: 0 } };
    const freeQuery = side => (document.querySelector(`.st-free-filter[data-side="${side}"]`)?.value || '').trim().toLowerCase();
    function freeRowsHTML(t, isMine, q = '') {
        const side = isMine ? 'm' : 't', color = isMine ? '#28a745' : '#e74c3c';
        const priced = (isMine ? t.mine : t.theirs).filter(e => e.isGame && priceOf(e) > 0 && !gameExcluded(e) && !(!isMine && radarSettings.skipLocked && e.locked));
        const all = (q ? priced.filter(e => e.title.toLowerCase().includes(q) || freeSel[side].has(String(e.gameId))) : priced).sort((a, b) => priceOf(b) - priceOf(a));
        const list = all.slice(0, FREE_CAP);
        all.slice(FREE_CAP).forEach(e => { if (freeSel[side].has(String(e.gameId))) list.push(e); });
        Object.assign(freeInfo[side], { full: priced.length, total: all.length, shown: list.length });
        return list.map(e => {
                const g = pickerGame(e);
                return `<label class="st-free-row" data-t="${esc(g.title.toLowerCase())}">
<span class="st-fr-l"><input type="checkbox" class="st-free" data-side="${side}" data-id="${esc(e.gameId)}"><span class="st-fr-n">${gameLink(g)} <b class="st-fr-p ${side}">${pTag(g.title, g.price)}</b></span></span><span class="st-free-proj"></span></label>`;
        }).join('') || '<div style="color: #888; font-size: 12px;">Nothing with a price.</div>';
    }

    let freeListKey = '';
    function renderFreePicker() {
        const t = pickerTrader();
        if (!t) return '';
        freeListKey = vtKey;
        const chips = freeChipsHTML();
        const col = (isMine, title, color) => {
            const side = isMine ? 'm' : 't';
            const rows = freeRowsHTML(t, isMine);
            return `<div class="st-fp-col" style="flex: 1; min-width: 0;">
                <div style="display: flex; justify-content: space-between; gap: 6px; font-size: 10px; font-weight: bold; color: ${color}; margin-bottom: 4px;"><span>${title}</span><span class="st-free-n" data-side="${side}" style="color: #888; font-weight: normal;"></span></div>
                <input type="text" class="st-free-filter" data-side="${side}" placeholder="Filter by name…" style="width: 100%; box-sizing: border-box; margin-bottom: 6px; padding: 6px 8px; background: #1a1a2b; color: #fff; border: 1px solid #444; border-radius: 4px; font-size: 12px;">
                <div class="st-free-list" data-side="${side}" style="display: flex; flex-direction: column; height: 300px; overflow-y: auto; overflow-anchor: none;">${rows}</div>
            </div>`;
        };
        return `<div class="st-free-wrap"><div style="display:flex; align-items:center; gap:6px; margin: 10px 0 6px;"><span style="font-size: 12px; font-weight: bold; color: #4e9af1; margin-right:4px;">🎯 Pick your own</span>${countSel('m', 'You give')}<span style="color:#888;">⇄</span>${countSel('t', 'They give')}</div>
            <div class="st-fp-main" style="margin-bottom: 12px;">
                <div class="st-fp-box" style="background: #222235; padding: 10px 12px; border-radius: 6px; border: 1px solid #333;">
                    <div id="st-free-chips-title" style="font-size: 10px; font-weight: bold; color: #aaa; margin-bottom: 4px;">${freeCount() > 0 ? 'BEST COMBOS WITH YOUR PICKS:' : 'BEST COMBOS:'}</div><div id="st-free-chips" style="display: flex; flex-direction: column; margin-bottom: 8px; height: 170px; overflow: hidden;">${chips || '<div style="color:#666; font-size:11px;">No trade in your ratio with this.</div>'}</div>
                    <div class="st-fp-cols" style="display: flex; align-items: flex-start; gap: 12px;">
                        ${col(true, `YOU GIVE (tick ${freeLabel('m')}):`, '#28a745')}
                        <span style="color: #aaa; font-size: 16px; align-self: center;">⇄</span>
                        ${col(false, `THEY GIVE (tick ${freeLabel('t')}):`, '#e74c3c')}
                    </div>
                </div>
                <div style="display: flex; align-items: stretch; gap: 8px; margin-top: 6px;">
                    <div id="st-free-live" style="flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding: 6px 8px; background: #1a1a2b; border-radius: 4px; font-size: 12px; color: #888;">Tick games on each side to see the live ratio.</div>
                </div>
            </div></div>`;
    }

    // With something already ticked: can this game still be part of ANY 2:2 trade inside the ratio range?
    // (the other game of its pair and the two games of the other side are free to choose, but must not be used elsewhere)
    const conflictSig = () => [...conflictKeys].filter(k => !freeSel[k[0]] || !freeSel[k[0]].has(k.slice(1))).sort().join(',');
    const feasCache = new WeakMap();
    function freeFeasibility(t = pickerTrader()) {
        if (!t) return () => true;
        const { min, max } = getRatioLimits();
        const cSig = conflictSig();
        const selSig = [...freeSel.m].join(',') + '|' + [...freeSel.t].join(',');
        const listSig = [t.mine.length, t.theirs.length, excludeList.join(','), !!radarSettings.skipLocked, cSig ? selSig : ''].join('#');
        const fullSig = [selSig, min, max, freeShape.m, freeShape.t, freeUp.m, freeUp.t].join('#');
        const hit = feasCache.get(t);
        if (hit && hit.priceMap === priceMap && hit.cSig === cSig && hit.listSig === listSig && hit.fullSig === fullSig) return hit.fn;
        const usable = (arr, isMine, side) => arr.filter(e => e.isGame && priceOf(e) > 0 && !gameExcluded(e) && !(!isMine && radarSettings.skipLocked && e.locked)
            && (freeSel[side].has(String(e.gameId)) || !conflictKeys.has(side + e.gameId))).map(e => ({ id: String(e.gameId), price: priceOf(e) }));
        const mk = list => {
            const byPrice = [...list].sort((a, b) => a.price - b.price);
            const pairs = byPrice.length >= 2 && nCr(byPrice.length, 2) <= 20000
                ? combinationsExact(byPrice, 2).map(x => x[0].price + x[1].price).sort((a, b) => a - b) : null; // null = too many to check: assume possible
            return { byPrice, ids: new Map(byPrice.map(g => [g.id, g])), prices: byPrice.map(g => g.price), pairs };
        };
        const sameLists = hit && hit.priceMap === priceMap && hit.cSig === cSig && hit.listSig === listSig;
        const myL = sameLists ? hit.myL : mk(usable(t.mine, true, 'm')), thL = sameLists ? hit.thL : mk(usable(t.theirs, false, 't'));
        // is there a pair on side L, containing the games in selIds, whose total is inside [lo, hi]?
        const exists = (L, selIds, lo, hi, kind) => {
            const sel = [...selIds].map(id => L.ids.get(id)).filter(Boolean);
            if (kind === 1) {
                if (sel.length) return sel[0].price >= lo && sel[0].price <= hi;
                const j = lowerBound(L.prices, lo);
                return j < L.prices.length && L.prices[j] <= hi;
            }
            if (sel.length >= 2) { const v = sel[0].price + sel[1].price; return v >= lo && v <= hi; }
            if (sel.length === 1) {
                const s0 = sel[0];
                for (let k = lowerBound(L.prices, lo - s0.price); k < L.prices.length && L.prices[k] <= hi - s0.price; k++) if (L.byPrice[k].id !== s0.id) return true;
                return false;
            }
            if (!L.pairs) return true;
            const k = lowerBound(L.pairs, lo);
            return k < L.pairs.length && L.pairs[k] <= hi;
        };
        // fallback when there are too many combinations: only check that the possible totals can still meet
        const approx = (side, id) => {
            const mine = side === 'm';
            const own = mine ? myL : thL, other = mine ? thL : myL;
            const g = own.ids.get(String(id));
            if (!g) return true;
            const range = (L, selIds, kmin, kmax, extra) => {
                const key = [...selIds].join(','); // the list without the ticked games, with running totals from both ends
                let R = L.rangeCache && L.rangeCache.key === key ? L.rangeCache : null;
                if (!R) {
                    const chosen = [...selIds].map(i => L.ids.get(i)).filter(Boolean), taken = new Set(chosen.map(x => x.id));
                    const rest = L.byPrice.filter(x => !taken.has(x.id)), pos = new Map(rest.map((x, i) => [x.id, i]));
                    const lo = [0], hi = [0];
                    rest.forEach((x, i) => { lo.push(lo[i] + x.price); hi.push(hi[i] + rest[rest.length - 1 - i].price); });
                    R = L.rangeCache = { key, n: chosen.length, base: chosen.reduce((a, x) => a + x.price, 0), rest, pos, lo, hi };
                }
                const ex = extra && R.pos.has(extra.id) ? extra : null, n = R.n + (ex ? 1 : 0), len = R.rest.length - (ex ? 1 : 0);
                const needMin = Math.max(0, kmin - n), needMax = Math.min(kmax - n, len);
                if (kmax - n < 0 || len < needMin) return null;
                const i = ex ? R.pos.get(ex.id) : -1, j = ex ? R.rest.length - 1 - i : -1; // its place from the cheap end / the dear end
                const cheap = i >= 0 && i < needMin ? R.lo[needMin + 1] - ex.price : R.lo[needMin];
                const dear = j >= 0 && j < needMax ? R.hi[needMax + 1] - ex.price : R.hi[needMax];
                const base = R.base + (ex ? ex.price : 0);
                return [base + cheap, base + dear];
            };
            const oSide = side, tSide = mine ? 't' : 'm';
            const o = range(own, freeSel[oSide], freeMin(oSide), freeMax(oSide), g), t = range(other, freeSel[tSide], freeMin(tSide), freeMax(tSide), null);
            if (!o || !t) return false;
            return mine ? t[1] >= o[0] * min && t[0] <= o[1] * max : o[1] >= t[0] * min && o[0] <= t[1] * max;
        };
        // 3 per side / "up to": list every way to fill each side (when that is not too many) and keep the games that appear in a working trade
        const COMBO_LIMIT = 60000;
        const fills = side => { // all totals for the rest of this side: [{ sum, ids }] or null when too many
            const L = side === 'm' ? myL : thL;
            const chosen = [...freeSel[side]].map(i => L.ids.get(i)).filter(Boolean), taken = new Set(chosen.map(x => x.id));
            const rest = L.byPrice.filter(x => !taken.has(x.id)), base = chosen.reduce((a, x) => a + x.price, 0);
            const lo = Math.max(0, freeMin(side) - chosen.length), hi = Math.min(freeMax(side) - chosen.length, rest.length);
            if (hi < lo) return [];
            let n = 0; for (let c = lo; c <= hi; c++) { n += nCr(rest.length, c); if (n > COMBO_LIMIT) return null; }
            const out = [];
            for (let c = lo; c <= hi; c++) (c ? combinationsExact(rest, c) : [[]]).forEach(x => out.push({ sum: base + x.reduce((a, y) => a + y.price, 0), ids: x.map(y => y.id) }));
            return out;
        };
        let exact;
        const exactOk = () => {
            if (exact !== undefined) return exact;
            const fm = fills('m'), ft = fills('t');
            if (!fm || !ft) return (exact = null);
            const tSums = ft.map(f => f.sum).sort((a, b) => a - b), mSums = fm.map(f => f.sum).sort((a, b) => a - b);
            const has = (arr, lo, hi) => { const j = lowerBound(arr, lo); return j < arr.length && arr[j] <= hi + 1e-9; };
            const ok = { m: new Set(), t: new Set() };
            fm.forEach(f => { if (has(tSums, f.sum * min - 1e-9, f.sum * max)) f.ids.forEach(i => ok.m.add(i)); });
            ft.forEach(f => { if (has(mSums, f.sum / max - 1e-9, f.sum / min)) f.ids.forEach(i => ok.t.add(i)); });
            return (exact = ok);
        };
        const memo = new Map();
        const fn = (side, id) => { const k = side + id; if (!memo.has(k)) memo.set(k, check(side, id)); return memo.get(k); };
        feasCache.set(t, { priceMap, cSig, listSig, fullSig, myL, thL, fn });
        return fn;
        function check(side, id) {
            if (freeShape.m > 2 || freeShape.t > 2 || freeUp.m || freeUp.t) {
                if (freeSel[side].has(String(id))) return true;
                const ok = exactOk();
                return ok ? ok[side].has(String(id)) : approx(side, id);
            }
            const mine = side === 'm';
            const own = mine ? myL : thL, other = mine ? thL : myL, ownSel = freeSel[side], otherSel = freeSel[mine ? 't' : 'm'];
            const g = own.ids.get(String(id));
            if (!g) return true;
            const kOwn = freeShape[side], kOther = freeShape[mine ? 't' : 'm'];
            const mates = kOwn === 1 ? [0] : ownSel.size ? [...ownSel].map(i => own.ids.get(i)).filter(Boolean).map(x => x.price)
                : own.byPrice.filter(y => y.id !== g.id).map(y => y.price);
            return mates.some(m => {
                const total = g.price + m; // the pair this game would belong to
                return mine ? exists(other, otherSel, total * min, total * max, kOther) : exists(other, otherSel, total / max, total / min, kOther);
            });
        }
    }

    // Ticks, the 2-per-side limit, name filter (matches first, the rest greyed), clashes with other selections,
    // the "→ ratio" next to every game and the live line of the 2:2 card
    function updateFreeCounts() {
        document.querySelectorAll('.st-free-n').forEach(el => {
            const i = freeInfo[el.dataset.side];
            el.style.color = i.shown < i.total ? '#f39c12' : '#888';
            el.textContent = i.shown < i.total ? `showing ${i.shown} of ${i.total} games – type a name to find the rest` : `${i.total} game${i.total === 1 ? '' : 's'}${i.total < i.full ? ` (of ${i.full})` : ''}`;
            el.title = i.shown < i.total ? 'Only the most expensive games are listed; the name filter searches all of them' : '';
        });
    }

    const setSt = (el, k, v) => { if (el.style[k] !== v) el.style[k] = v; };
    const setTx = (el, v) => { if (el.textContent !== v) el.textContent = v; };
    function syncFree() {
        updateFreeCounts();
        const { min, max } = getRatioLimits();
        const sum = side => [...freeSel[side]].reduce((x, id) => x + freePrice(side, id), 0);
        const give = sum('m'), get = sum('t');
        document.querySelectorAll('.st-free-combo').forEach(btn => {
            const same = (set, list) => set.size === list.length && list.every(i => set.has(i));
            btn.classList.toggle('on', same(freeSel.m, btn.dataset.m.split(',')) && same(freeSel.t, btn.dataset.t.split(',')));
        });
        // also with nothing ticked: a game with no partner in ratio on the other side can not be picked.
        // Matches page: ONE trader has to be able to do the whole trade (that game, what is ticked, and the rest in ratio)
        let feas = freeFeasibility();
        if (!isOfferPage()) {
            const ts = qualifyingTraders().slice(0, 60), per = new Map();
            feas = (side, id) => ts.some(t => {
                if (!hasGame(side === 'm' ? t.mine : t.theirs, id)) return false;
                if (!per.has(t)) per.set(t, freeFeasibility(t));
                return per.get(t)(side, id);
            });
        }
        const qk = queueKeys();
        const pt = isOfferPage() ? null : pickerTrader(); // matches page: what the traders who still qualify have together
        const noTrader = (side, id) => !!pt && !entryIndex(side === 'm' ? pt.mine : pt.theirs).has(String(id));
        const q = { m: '', t: '' };
        document.querySelectorAll('.st-free-filter').forEach(i => { q[i.dataset.side] = i.value.trim().toLowerCase(); });
        document.querySelectorAll('.st-free-row').forEach(row => {
            const b = row.querySelector('input.st-free');
            const side = b.dataset.side, set = freeSel[side];
            b.checked = set.has(b.dataset.id);
            const full = !b.checked && set.size >= freeMax(side);
            const clash = !b.checked && conflictKeys.has(side + b.dataset.id);
            const queued = !b.checked && qk.has(side + b.dataset.id);
            b.classList.toggle('st-clash', clash);
            const hit = !q[side] || row.dataset.t.includes(q[side]);
            const proj = row.querySelector('.st-free-proj');
            const g2 = side === 'm' ? give + freePrice('m', b.dataset.id) : give, t2 = side === 't' ? get + freePrice('t', b.dataset.id) : get;
            let over = false;
            if (b.checked || full || !(freeSel.m.size || freeSel.t.size) || !(g2 > 0 && t2 > 0)) setTx(proj, '');
            else {
                const r = t2 / g2;
                setTx(proj, `→ ${r.toFixed(2)}`);
                setSt(proj, 'color', r >= min && r <= max ? '#28a745' : '#666');
                const otherSide = side === 'm' ? 't' : 'm';
                over = !pt && (side === 'm' ? r < min : r > max) && freeSel[otherSide].size >= freeMax(otherSide); // matches page: traders can price a game differently, so there the per-trader check below decides; more games only push it further the same way; the other side can not make up for it any more
            }
            const dead = !b.checked && !full && (noTrader(side, b.dataset.id) || (!!feas && !feas(side, b.dataset.id))); // no 2:2 trade with this game is possible any more
            setSt(row, 'opacity', hit && !clash && !full && !over && !dead ? '' : '0.35');
            setSt(row, 'order', b.checked ? '-1' : clash ? '3' : !hit ? '2' : (full || over || dead) ? '1' : ''); // ticked on top, then available in ratio, then out of ratio, last the ones a chosen trade took (each group: highest price first)
            const dis = queued || (!b.checked && (full || over || dead)); // no valid 2:2 trade left with this game: not selectable
            if (b.disabled !== dis) b.disabled = dis;
            row.classList.toggle('st-unavail', !b.checked && hideBy(clash, full || over || dead));
        });
        // the whole 2:2 card goes (with hide-unavailable) when a side can not be completed any more
        const wrapFree = document.querySelector('.st-free-wrap');
        if (wrapFree) {
            const ok = feas ? (side => freeSel[side].size >= freeMax(side) || [...document.querySelectorAll(`input.st-free[data-side="${side}"]`)].some(b => !b.checked && feas(side, b.dataset.id))) : null;
            wrapFree.classList.toggle('st-unavail', hideOn() && !!feas && !(ok('m') && ok('t')));
        }
        updateFreeLive(give, get);
    }

    let freeUiTimer = 0;
    function scheduleFreeUi() {
        if (freeUiTimer) return;
        freeUiTimer = requestAnimationFrame(() => setTimeout(() => { freeUiTimer = 0; updateFreeUi(); }, 0));
    }

    function updateFreeLive(give, get) {
        const { min, max } = getRatioLimits();
        if (give === undefined) { const sum = side => [...freeSel[side]].reduce((x, id) => x + freePrice(side, id), 0); give = sum('m'); get = sum('t'); }
        const live = byId('st-free-live');
        if (!live) return;
        if (freeCount() <= 0) { live.style.color = '#888'; live.textContent = `Tick ${freeLabel('m')} of your games and ${freeLabel('t')} of theirs to see the live ratio.`; return; }
        const r = give > 0 ? get / give : 0;
        const ok = give > 0 && get > 0 && r >= min && r <= max;
        live.style.color = ok ? '#28a745' : '#e74c3c';
        live.innerHTML = `Selected: You Give $${give.toFixed(2)} (${freeSel.m.size}) ⇄ They Give $${get.toFixed(2)} (${freeSel.t.size}) — <b>Live Ratio: ${r.toFixed(2)}</b>${ok || !give || !get ? '' : ` (outside ${min}–${max})`}`;
    }

    // A list entry in the shape gameLink / pTag expect
    const pickerGame = e => ({
        title: e.title, price: priceOf(e), baseId: e.gameId, id: e.gameId, isGame: e.isGame,
        checkbox: e.el ? getRowCheckbox(e.el) : null, element: e.el, qtyControl: e.el ? getQtyControl(e.el) : null,
        steamUrl: e.steamUrl, lestradesUrl: e.lestradesUrl, ggu: e.ggu, amount: e.amount
    });

    // ---------- Matches page: the same picker, over every trader ----------
    // Same picker as on the offer page. Its lists and best combos come from the traders who can still do what is ticked;
    // once a game of THEIRS is ticked, those traders are listed below with their own trades.
    let xpDeals = new Map(); // "u:index" -> { t, d } for the Prepare buttons
    const hasGame = (arr, id) => entryIndex(arr).has(String(id));
    // One picker update asks for these several times: worked out once per tick (and per state of the ticks)
    let tickMemo = null;
    const tickCache = () => {
        const { min, max } = getRatioLimits();
        const key = [...freeSel.m].join(',') + '|' + [...freeSel.t].join(',') + '|' + radarTraders.length + '|' + freeShape.m + freeShape.t + freeUp.m + freeUp.t + '|' + min + '|' + max;
        if (!tickMemo || tickMemo.key !== key) {
            if (!tickMemo) queueMicrotask(() => { tickMemo = null; });
            tickMemo = { key, combos: new Map() };
        }
        return tickMemo;
    };
    function qualifyingTraders() {
        const c = tickCache();
        if (!c.qual) {
            const ms = [...freeSel.m], ts = [...freeSel.t];
            c.qual = radarTraders.filter(t => !radarShady(t) && ms.every(id => hasGame(t.mine, id)) && ts.every(id => hasGame(t.theirs, id)));
        }
        return c.qual;
    }
    // A trader's closest trades with the ticked games (matches page: shared by the best combos and the trader list)
    function traderCombos(t) {
        const c = tickCache();
        if (!c.combos.has(t)) c.combos.set(t, findCombos(t, freeSel.m, freeSel.t, () => false, () => false, 6, { m: 3000, t: 20000 }));
        return c.combos.get(t);
    }
    let vtKey = '', vtVal = null;
    // The "trader" the picker reads its two lists from: the offer page's trader, or everything the qualifying traders have together
    function pickerTrader() {
        if (isOfferPage()) return radarTraders[0];
        const q = qualifyingTraders();
        const key = q.map(t => t.u + ':' + t.mine.length + ':' + t.theirs.length).join(',') + '|' + radarTraders.length; // lists grow while loading
        if (key !== vtKey) {
            const union = side => { const m = new Map(); q.forEach(t => t[side].forEach(e => { if (!m.has(String(e.gameId))) m.set(String(e.gameId), e); })); return [...m.values()]; };
            vtVal = { mine: union('mine'), theirs: union('theirs'), name: '', u: '' };
            vtKey = key;
        }
        return vtVal;
    }

    // Ticks, best combos, greying and (matches page) the trader list
    function updateFreeUi() {
        if (isOfferPage()) { updateComboBar(); return; }
        const t = pickerTrader();
        if (t && vtKey !== freeListKey) { // other traders qualify now: their games make up the lists
            freeListKey = vtKey;
            document.querySelectorAll('.st-free-list').forEach(l => { const top = l.scrollTop; l.innerHTML = freeRowsHTML(t, l.dataset.side === 'm', freeQuery(l.dataset.side)); l.scrollTop = top; });
        }
        refreshFreeChips();
        syncFree();
        renderTraderResults();
    }

    function renderCrossPicker() {
        return `${renderFreePicker()}<div id="st-xp-results" style="margin-top: 10px;"></div>`;
    }

    function renderTraderResults() {
        const box = byId('st-xp-results');
        if (!box) return;
        xpDeals = new Map();
        if (!freeSel.t.size) { box.innerHTML = '<div style="color: #888; padding: 10px; text-align: center;">Tick a game from their side to see the traders who have it, with the trades they can do.</div>'; return; }
        const CAP = 60;
        const qual = qualifyingTraders();
        const found = [];
        qual.slice(0, CAP).forEach(t => {
            const combos = traderCombos(t).slice(0, 3);
            if (combos.length) found.push({ t, combos });
        });
        const sideOf = gs => ({ parts: gs.map(g => ({ e: g.e, q: 1 })), value: gs.reduce((x, g) => x + g.price, 0), hasItem: false });
        // one block per trade (what you give / what they give); the traders who can do it are the rows
        const groups = new Map();
        found.forEach(({ t, combos }) => combos.forEach(c => {
            const d = { give: sideOf(c.my), get: sideOf(c.their), ratio: c.ratio, score: closeness(c.ratio) };
            const sig = dealSig(d);
            if (!groups.has(sig)) groups.set(sig, { d, rows: [] });
            groups.get(sig).rows.push({ t, d });
        }));
        const list = [...groups.values()].sort((x, y) => x.d.score - y.d.score || y.rows.length - x.rows.length).slice(0, 40);
        const traderRow = ({ t, d }, key) => {
            xpDeals.set(key, { t, d });
            const meta = [statusOf(t) && esc(statusOf(t)), `${t.done} offers done`, t.last && `last seen ${esc(t.last)}`].filter(Boolean).join(' · ');
            return `<div data-dealrow="1" style="background:#1a1a2b; border:1px solid #2a2a40; border-radius:4px; padding:6px 8px; margin-top:5px;">
                <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                    <a href="${esc(t.profile || '#')}" target="_blank" style="color:#fff; font-weight:bold; text-decoration:none;">${esc(t.name)}</a>
                    <span style="color:#999; font-size:11px;">${meta}</span>
                    <a href="${location.origin}/offer/?u=${t.u}" target="_blank" style="color:#4e9af1; font-size:11px;">Open offer page ↗</a>
                    <span style="margin-left:auto; display:flex; gap:6px; align-items:center;">${ratioBadge(d.ratio, true)}${prepButton(`data-xp="${key}"`)}</span>
                </div>
                ${dealNotes(d)}
            </div>`;
        };
        box.innerHTML = `<div style="font-size: 12px; color: #aaa; margin-bottom: 6px;"><b style="color: ${found.length ? '#28a745' : '#e74c3c'};">${found.length}</b> of ${qual.length} trader${qual.length === 1 ? '' : 's'} with ${freeSel.t.size > 1 ? 'these games' : 'this game'} have a trade in your ratio${qual.length > CAP ? ` (checked the first ${CAP})` : ''}.</div>`
            + list.map((g, gi) => `<div style="background: #222235; border: 1px solid #333; border-radius: 6px; padding: 10px 12px; margin-bottom: 10px;">
                <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                    <span style="color:#28a745; font-weight:bold; font-size:10px;">YOU GIVE</span><span>${partsHtml(g.d.give, 'mine')}</span>
                    <span style="color:#aaa;">⇄</span>
                    <span style="color:#e74c3c; font-weight:bold; font-size:10px;">THEY GIVE</span><span>${partsHtml(g.d.get, 'theirs')}</span>
                    <span style="margin-left:auto; color:#aaa; font-size:11px;">${g.rows.length} trader${g.rows.length === 1 ? '' : 's'}</span>
                </div>
                ${g.rows.sort((x, y) => y.t.done - x.t.done).map(r => traderRow(r, `${gi}:${r.t.u}`)).join('')}
            </div>`).join('');
    }

    // The picker under the trades on the offer page
    function renderPickerTab() {
        if (!radarTraders[0]) return '';
        return `<div>${renderFreePicker()}</div>`;
    }

    // ---------- Handing a trade over to the offer page ----------

    function prepareOffer(trader, deal) {
        if (realOfferPage()) {
            // already on the offer page: tick the games here and open the site's preview
            byId('st-trade-modal')?.remove();
            setupOfferOnPage(partRefs(deal.give.parts), partRefs(deal.get.parts));
            return;
        }
        const pack = parts => parts.map(({ e, q }) => ({ gameId: e.gameId, title: e.title, qty: q }));
        GM_setValue('st_pending_offer', {
            u: trader.u, ts: Date.now(),
            mine: pack(deal.give.parts), theirs: pack(deal.get.parts)
        });
        window.open(`${location.origin}/offer/?u=${trader.u}`, '_blank');
        const status = byId('st-status');
        if (status) status.innerText = `Opened the offer page for ${trader.name} – it will tick the trade and open the preview.`;
    }

    // On the offer page: tick the trade chosen in the Match Radar, then open the preview
    async function applyPendingOffer(direct) { // direct = { mine, theirs } to set up right away (no stored hand-over)
        const hid = (location.hash.match(/st=([a-z0-9]+)/) || [])[1];
        const pendKey = hid ? 'st_pending_' + hid : 'st_pending_offer';
        const p = direct || GM_getValue(pendKey, null);
        if (!p) return;
        const u = new URLSearchParams(location.search).get('u');
        if (!direct) {
            if (String(p.u) !== String(u) || Date.now() - p.ts > 15 * 60 * 1000) return;
            GM_setValue(pendKey, null);
        }

        const status = byId('st-status');
        for (let i = 0; i < 40 && !getSideElements(true).length && !getSideElements(false).length; i++) await sleep(250);

        const missing = [];
        const resolve = (list, isMine) => {
            const rows = getSideElements(isMine);
            const used = new Set();
            const out = [];
            list.forEach(w => {
                let cands = rows.filter(el => el.querySelector(`a[href*="/game/${w.gameId}/"]`));
                if (!cands.length) cands = rows.filter(el => normTitle(getCleanTitle(el)) === normTitle(w.title));
                if (!cands.length) { missing.push(w.title); return; }
                for (let q = 0; q < w.qty; q++) {
                    // games: use a different row per copy if there is one; items: same row, amount goes up
                    const el = cands.find(c => !used.has(c)) || cands[0];
                    used.add(el);
                    out.push({ title: getCleanTitle(el) || w.title, element: el, checkbox: getRowCheckbox(el), qtyControl: getQtyControl(el) });
                }
            });
            return out;
        };
        const myGames = resolve(p.mine, true);
        const theirGames = resolve(p.theirs, false);
        if (missing.length || !myGames.length || !theirGames.length) {
            if (status) status.innerText = `Match Radar trade: couldn't find ${missing.join(', ') || 'the games'} on this page. Tick them yourself.`;
            return;
        }
        await setupOfferOnPage(myGames, theirGames);
    }

    function initScript() {
        if (/^\/matches\/?/.test(location.pathname) && document.querySelector('h1.trader')) {
            initRadar();
            return;
        }
        // Offer page: the same panel, with the two game lists read as one trader
        if (isOfferPage()) {
            initRadar();
            applyPendingOffer();
        }
    }

    if (document.readyState === 'loading') {
        window.addEventListener('DOMContentLoaded', initScript);
    } else {
        initScript();
    }
})();
