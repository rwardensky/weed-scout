// Weed Scout — Suggestions tab: picks built from what you liked, the best deals right now, restock reminders,
// fresh drops and something new to try. The order builder (Plan an order) lives on this tab too.
// "Shop one store" (also here) shows one store's best deals and sample orders, with shipping and a code you add.
// Uses globals from index.html: $, esc, money, cents, shortDate, ago, D, V, W, VA, S, myQ, myV, dr, pp, total, dealWord,
// shipsToMe, shipFor, promoFor, storeTotal, variantsOf, changed, tierCls, thumb, CAT_ICON, CATS — and
// window.vaultData() from orders.js for your reviews.
(() => {
  const S2 = { cat: '' };
  const good = (i) => i.available && !i.stale && pp(i) && W.ratings[i.id]?.r !== -1 && (i.local || shipsToMe(i.vendorId));
  const mainTier = (i) => i.local || i.pinned || /^(S|A)/.test(i.tier) || (i.tier === 'B' && (i.bDeal || i.bDealCode));
  const byV = (a, b) => (myV(b) ?? 0) - (myV(a) ?? 0);
  const catOk = (i) => !S2.cat || i.category === S2.cat;
  const days = (d) => (Date.now() - new Date(d + 'T12:00:00')) / 864e5;

  // what you've liked: thumbs up, 4–5★ reviews, starred products and strains
  function likes() {
    const reviews = (window.vaultData?.().reviews || []).filter((r) => !r.deleted);
    const L = { groups: new Map(), makers: new Map(), stores: new Map(), cats: new Map(), seen: new Set() };
    const bump = (m, k, w, why) => { if (!k) return; const c = m.get(k) || { w: 0, why }; c.w += w; c.why ||= why; m.set(k, c); };
    const from = (i, w, why) => {
      if (!i) return;
      L.seen.add(i.id);
      bump(L.groups, i.group, w, why); bump(L.makers, i.hashmaker || i.thirdParty, w, why); bump(L.stores, i.vendorId, w * 0.5, why); bump(L.cats, i.category, w * 0.3, why);
    };
    const find = (id) => D.items.find((x) => x.id === id);
    for (const [id, r] of Object.entries(W.ratings)) if (r.r > 0) from(find(id), 2, `you liked ${find(id)?.title || ''}`);
    for (const r of reviews) { const i = r.productId && find(r.productId); if (i) from(i, r.stars >= 5 ? 3 : r.stars >= 4 ? 2 : r.stars <= 2 ? -2 : 0, `you gave ${i.title} ${r.stars}★`); }
    for (const id of W.items) from(find(id), 1, `you starred ${find(id)?.title || ''}`);
    for (const g of W.strains) bump(L.groups, g, 1.5, 'a strain you watch');
    for (const m of W.makers || []) bump(L.makers, m, 1.5, `you follow ${m}`);
    return L;
  }
  function picksForYou(L) {
    const out = [];
    for (const i of D.items) {
      if (!good(i) || !catOk(i) || L.seen.has(i.id)) continue;
      const g = L.groups.get(i.group), m = L.makers.get(i.hashmaker || i.thirdParty), st = L.stores.get(i.vendorId), c = L.cats.get(i.category);
      const boost = (g?.w || 0) * 12 + (m?.w || 0) * 8 + (st?.w || 0) * 4 + (c?.w || 0) * 2;
      if (boost <= 0 || !mainTier(i)) continue;
      const why = g ? `Same strain: ${g.why}` : m ? `${i.hashmaker || i.thirdParty}: ${m.why}` : st ? `From ${V[i.vendorId]?.name}: ${st.why}` : `More ${CATS[i.category]?.toLowerCase()}: ${c.why}`;
      out.push({ i, score: (myV(i) ?? 0) + boost, why });
    }
    out.sort((a, b) => b.score - a.score);
    // keep it varied: at most two per store
    const per = {}; return out.filter((x) => (per[x.i.vendorId] = (per[x.i.vendorId] || 0) + 1) <= 2).slice(0, 8);
  }
  function bestNow() {
    const cats = S2.cat ? [S2.cat] : ['rosin', 'flower', 'preroll', 'vape', 'concentrate'];
    return cats.flatMap((c) => D.items.filter((i) => i.category === c && !i.local && good(i) && mainTier(i)).sort(byV).slice(0, S2.cat ? 6 : 2).map((i) => ({ i, why: `Top ${CATS[c].toLowerCase()} right now` })));
  }
  function restock() {
    const by = {};
    for (const p of W.purchases || []) if (p.category && p.date) (by[p.category] ||= []).push(p);
    const out = [];
    for (const [cat, ps] of Object.entries(by)) {
      if (S2.cat && cat !== S2.cat) continue;
      ps.sort((a, b) => a.date.localeCompare(b.date));
      const last = ps.at(-1);
      let every = null;
      if (ps.length >= 2) { const gaps = ps.slice(1).map((p, k) => (new Date(p.date) - new Date(ps[k].date)) / 864e5).filter((g) => g > 0); if (gaps.length) every = gaps.reduce((s, g) => s + g, 0) / gaps.length; }
      const since = days(last.date);
      if (every ? since < every * 0.85 : since < 21) continue;
      const pick = D.items.filter((i) => i.category === cat && !i.local && good(i) && mainTier(i)).sort(byV).slice(0, 2);
      for (const i of pick) out.push({ i, why: every ? `You rebuy ${CATS[cat].toLowerCase()} about every ${Math.round(every)} days; last was ${Math.round(since)} days ago` : `Your last ${CATS[cat].toLowerCase()} was ${Math.round(since)} days ago` });
    }
    return out.slice(0, 6);
  }
  function fresh() {
    return D.items.filter((i) => good(i) && catOk(i) && !i.local && mainTier(i) && ((i.isNew && days(i.isNew) <= 4) || (i.restocked && days(i.restocked) <= 3) || (i.drop && days(i.drop.at) <= 3)))
      .sort(byV).slice(0, 6).map((i) => ({ i, why: i.drop ? `Dropped ${i.drop.pct}% on ${shortDate(i.drop.at)}` : i.restocked ? `Back in stock ${shortDate(i.restocked)}` : `New ${shortDate(i.isNew)}` }));
  }
  function tryNew(L) {
    const tried = new Set([...(W.purchases || []).map((p) => p.vendorId), ...(window.vaultData?.().orders || []).filter((o) => !o.deleted).map((o) => o.vid)]);
    return D.items.filter((i) => good(i) && catOk(i) && !i.local && /^(S|A)/.test(i.tier) && !tried.has(i.vendorId) && myQ(i) >= 70 && (dr(i) || 0) >= 1.15)
      .sort(byV).filter((i, k, a) => a.findIndex((x) => x.vendorId === i.vendorId) === k).slice(0, 6)
      .map((i) => ({ i, why: `${V[i.vendorId]?.name} (${i.tier} tier): you haven't ordered from them yet` }));
  }
  const img = (i) => i.image ? `<img class="thumb" loading="lazy" src="${esc(thumb(i.image))}" alt="" referrerpolicy="no-referrer" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'thumb ph c-${i.category}',textContent:'${CAT_ICON[i.category] || '🌿'}'}))">` : `<div class="thumb ph c-${i.category}">${CAT_ICON[i.category] || '🌿'}</div>`;
  function card({ i, why }) {
    const d = dealWord(dr(i)), v = V[i.vendorId] || {};
    return `<a class="scard c-${i.category}" href="${esc(i.url)}" target="_blank" rel="noopener">
      ${img(i)}
      <div class="sbody"><b>${esc(i.title)}</b><span class="note">${esc(v.name || i.vendorId)}${i.effGrams ? ` · ${i.effGrams}g` : ''}${v.scrapedAt ? ` · checked ${ago(v.scrapedAt)}` : ''}</span>
        <span class="sprice"><b>${cents(total(i))}</b> <span class="note">${money(pp(i))}/g</span>${d && d.cls !== 'even' && d.cls !== 'bad' ? ` <span class="deal ${d.cls} mini">${d.word}</span>` : ''}</span>
        <span class="swhy">${esc(why)}</span></div></a>`;
  }
  function section(title, sub, rows, empty) {
    return `<div class="ssec"><h3 class="osec">${title}</h3>${sub ? `<p class="note">${sub}</p>` : ''}${rows.length ? `<div class="sgrid">${rows.map(card).join('')}</div>` : `<p class="note empty-s">${empty}</p>`}</div>`;
  }
  function render() {
    const el = $('#suggestTab'); if (!el || !D) return;
    const L = likes();
    const mine = picksForYou(L);
    el.innerHTML = `
      <div class="ohero"><div><h2>✨ Suggestions</h2><p class="note">Picks from what you've liked and reviewed, today's best deals, and what's due for a restock. Tap a card to open it at the store.</p></div>
        <div class="row" id="sCats"><button class="chip" data-sc="" aria-pressed="${!S2.cat}">Everything</button>${['rosin', 'flower', 'preroll', 'vape', 'concentrate'].map((c) => `<button class="chip c-${c}" data-sc="${c}" aria-pressed="${S2.cat === c}">${CATS[c]}</button>`).join('')}</div></div>
      ${section('💚 Picks for you', mine.length ? 'Based on your thumbs, reviews, stars and follows.' : '', mine, 'Rate a few products (👍 on the Deals tab, or ★ reviews on Orders & reviews) and picks made for you show up here.')}
      ${section('🔁 Time to restock', '', restock(), 'Log what you buy ("Add to my stash" on a delivered order) and this tells you when you usually run low.')}
      ${section('🔥 Best deals right now', 'Best overall value in each type from your S/A list, shipping and codes included.', bestNow(), 'Nothing in stock matches.')}
      ${section('🆕 Just dropped', 'New listings, restocks and price drops from the last few days.', fresh(), 'No new drops in the last few days.')}
      ${section('🧭 Try something new', 'Highly rated stores you haven\'t ordered from yet, at a good price.', tryNew(L), 'You\'ve tried every top store. Nice.')}`;
  }
  // ---------- 🏪 Shop one store: its best deals right now and sample orders, priced with shipping and a code ----------
  // A code you add here (CYBER30 at 30%) is saved with your list (W.settings.codes) and used by every order total.
  const SHOP_CATS = ['rosin', 'flower', 'preroll', 'vape', 'concentrate'];
  const SH = { vid: '', budget: 150, cats: new Set(['rosin']) };
  try { const s = JSON.parse(localStorage.getItem('ws-shop') || '{}'); if (s.vid) SH.vid = s.vid; if (s.budget > 0) SH.budget = s.budget; if (s.cats?.length) SH.cats = new Set(s.cats); } catch {}
  const saveSH = () => { try { localStorage.setItem('ws-shop', JSON.stringify({ vid: SH.vid, budget: SH.budget, cats: [...SH.cats] })); } catch {} };
  const r2 = (n) => Math.round(n * 100) / 100;
  const lbl = (s) => String(s || '').replace(/\b(size|strain|weight|flavou?r|quantity|amount|option|grams?)\s*:\s*/gi, '').replace(/^\s*default( title)?\s*$/i, '').trim();
  const shopStores = () => D.vendors.filter((v) => v.count && v.status !== 'error' && (v.local || shipsToMe(v.id))).sort((a, b) => a.name.localeCompare(b.name));
  const inStore = (vid) => D.items.filter((i) => i.vendorId === vid && i.available && !i.stale && !(W.ratings[i.id]?.r < 0) && SH.cats.has(i.category));
  // cheapest size per gram once the code comes off
  function bestBuy(i) {
    const promo = i.local ? null : promoFor(i.vendorId);
    let best = null;
    for (const x of variantsOf(i)) {
      const after = promo ? x.price * (1 - promo.pct / 100) : x.price;
      if (!best || after / x.grams < best.ppg) best = { ...x, after: r2(after), ppg: after / x.grams };
    }
    return best;
  }
  function shopCard(i, promo) {
    const b = bestBuy(i), d = dealWord(dr(i));
    return `<a class="scard c-${i.category}" href="${esc(i.url)}" target="_blank" rel="noopener">${img(i)}
      <div class="sbody"><b>${esc(i.title)}</b><span class="note">${esc(lbl(b.label)) || `${b.grams}g`}</span>
        <span class="sprice"><b>${cents(b.after)}</b> <span class="note">${money(b.ppg)}/g${promo ? ' after code' : ''}</span>${d && d.cls !== 'even' && d.cls !== 'bad' ? ` <span class="deal ${d.cls} mini">${d.word}</span>` : ''}</span>
        <span class="swhy">Quality ${myQ(i)}${i.hashmaker || i.thirdParty ? ` · ${esc(i.hashmaker || i.thirdParty)}` : ''}${d ? ` · ${esc(d.sub)}` : ''}</span></div></a>`;
  }
  // Sample orders: the most "worth" (grams x typical $/g for the type x your quality score) that fits the budget,
  // one size of each product (or of each strain, when the sizes list strains), up to 5 lines, priced like checkout (code off the subtotal, then shipping unless the
  // order clears free shipping). An exact search over whole dollars (a small knapsack), so it finds pairs like
  // 3.5g + 3.5g that a one-at-a-time pick misses when a cheaper add-on reaches free shipping first.
  function shopOrders(vid) {
    const v = V[vid] || {}, promo = v.local ? null : promoFor(vid), off = 1 - (promo?.pct || 0) / 100;
    const med = {};
    for (const c of SHOP_CATS) { const xs = D.items.filter((i) => i.category === c && i.available && !i.local && pp(i) && /^(S|A)/.test(i.tier)).map(pp).sort((a, b) => a - b); med[c] = xs[xs.length >> 1] || 20; }
    // a product's sizes, split by strain when the size names one ("3.5g, Garlic Fields" and "1g, Cartel Candy")
    const strainOf = (label) => lbl(label).replace(/(\d+(\.\d+)?|\d+\/\d+)\s*(g|grams?|oz|ounces?)\b|\b(half|quarter|eighth|full)\s*(oz|ounces?)?\b|\b(bulk|jar|single)\b/gi, '').replace(/[\s,/|·()-]+/g, ' ').trim().toLowerCase();
    // a store's own grade counts too: "Tier 2" / "T2" rosin is worth less per gram than its unlabeled or Tier 1 line
    const grade = (s) => ({ 2: 0.85, 3: 0.7, 4: 0.6 })[(/\b(?:tier|t)\s*-?\s*([1-4])\b/i.exec(s) || [])[1]] || 1;
    const byKey = new Map();
    for (const i of inStore(vid)) {
      const q = myQ(i);
      for (const x of variantsOf(i)) {
        const gk = i.id + '|' + strainOf(x.label);
        if (!byKey.has(gk)) byKey.set(gk, []);
        byKey.get(gk).push({ ...x, gk, vid, cat: i.category, q, worth: x.grams * med[i.category] * Math.pow(q / 65, 1.5) * grade(i.title + ' ' + x.label), d: Math.max(1, Math.ceil(x.price * off - 1e-9)) });
      }
    }
    let groups = [...byKey.values()];
    if (!groups.length) return [];
    // quick even at big stores: the 40 products/strains with the most worth per dollar
    const perD = (g) => Math.max(...g.map((x) => x.worth / x.d));
    groups = groups.sort((a, b) => perD(b) - perD(a)).slice(0, 40);
    const sumW = (ls) => ls.reduce((s, l) => s + l.worth, 0);
    const tot = (lines) => ({ ...storeTotal(vid, lines), worth: sumW(lines), grams: lines.reduce((s, l) => s + l.grams, 0) });
    const MAXL = 5;
    const best = (budget, seed = [], skip = new Set()) => {
      const B = Math.floor(budget), s0 = seed.reduce((s, l) => s + l.d, 0);
      if (s0 > B || seed.length > MAXL) return null;
      // dp[k][s]: the most worth from k lines that cost s whole dollars after the code
      let dp = Array.from({ length: MAXL + 1 }, () => new Array(B + 1).fill(null));
      dp[seed.length][s0] = { w: sumW(seed), lines: seed };
      for (const g of groups) {
        if (skip.has(g[0].gk) || skip.has(g[0].item.id) || seed.some((l) => l.gk === g[0].gk)) continue;
        const nx = dp.map((row) => row.slice());
        for (let k = 0; k < MAXL; k++) for (let s = 0; s <= B; s++) {
          const cur = dp[k][s]; if (!cur) continue;
          for (const x of g) {
            const t = s + x.d; if (t > B) continue;
            const w = cur.w + x.worth, o = nx[k + 1][t];
            if (!o || w > o.w) nx[k + 1][t] = { w, lines: [...cur.lines, x] };
          }
        }
        dp = nx;
      }
      // the most worth whose real checkout total (shipping included) fits
      const ends = [];
      for (let k = 1; k <= MAXL; k++) for (let s = 0; s <= B; s++) if (dp[k][s]) ends.push(dp[k][s]);
      ends.sort((a, b) => b.w - a.w);
      for (const e of ends) if (tot(e.lines).total <= budget + 1e-9) return e.lines;
      return null;
    };
    const out = [], seen = new Set();
    const add = (name, lines) => {
      if (!lines?.length) return;
      const k = lines.map((l) => l.item.id + '|' + l.label).sort().join();
      if (seen.has(k)) return; seen.add(k);
      out.push({ name, lines: [...lines].sort((a, b) => b.worth - a.worth), ...tot(lines) });
    };
    const top = best(SH.budget);
    add('🏆 Best order', top);
    // you picked more than one type and the best order skipped one: start with the best-value size of each missing type
    const cats = SHOP_CATS.filter((c) => SH.cats.has(c) && groups.some((g) => g[0].cat === c));
    const missing = top ? cats.filter((c) => !top.some((l) => l.cat === c)) : [];
    if (missing.length) add('🧺 One of each', best(SH.budget, missing.map((c) => groups.flat().filter((x) => x.cat === c).sort((a, b) => b.worth / b.d - a.worth / a.d)[0])));
    // another mix: leave out one of the best order's products at a time (every strain of it, so it isn't just a
    // same-price strain swap) and keep the best of those
    if (top) {
      let alt = null;
      for (const l of [...top].sort((a, b) => b.worth - a.worth).slice(0, 3)) {
        const r = best(SH.budget, [], new Set([l.item.id]));
        if (r && (!alt || sumW(r) > sumW(alt))) alt = r;
      }
      add('🔁 Another mix', alt);
    }
    add('🪶 Smaller order', best(SH.budget * 0.6));
    return out;
  }
  function shopForm() {
    const stores = shopStores();
    return `<h2 class="plantitle">🏪 Shop one store</h2>
      <p class="note" style="margin:-6px 0 12px">Pick a store to see its best deals right now and a sample order, with shipping and your code counted.</p>
      <div class="planform">
        <label class="field"><span>Store</span><select id="shopStore"><option value="">Pick a store…</option>${stores.map((v) => `<option value="${esc(v.id)}"${v.id === SH.vid ? ' selected' : ''}>${esc(v.name)} · ${v.local ? 'Local' : esc(v.tier)}</option>`).join('')}</select></label>
        <label class="field"><span>Spend up to</span><span class="money-in">$<input id="shopBudget" type="number" min="10" step="5" value="${SH.budget}" inputmode="numeric" aria-label="Most to spend at this store, in dollars"></span></label>
        <div class="field"><span>I want</span><div class="row" id="shopCats">${SHOP_CATS.map((c) => `<button class="chip c-${c}" data-shc="${c}" aria-pressed="${SH.cats.has(c)}">${CATS[c]}</button>`).join('')}</div></div>
        <div class="field"><span>Promo code</span><div class="row codein"><input id="shopCode" placeholder="CODE" maxlength="30" autocomplete="off" spellcheck="false" aria-label="Promo code"><span class="money-in sm"><input id="shopPct" type="number" min="1" max="90" step="1" placeholder="%" inputmode="numeric" aria-label="Percent off"></span><span class="note">% off</span><button class="chip" id="shopCodeUse" type="button">Use code</button></div></div>
      </div>
      <div id="shopMeta" class="shopmeta note"></div>
      <div id="shopOut"></div>`;
  }
  function renderShop() {
    const el = $('#shopsec'); if (!el || !D) return;
    if (!$('#shopStore')) el.innerHTML = shopForm();
    else { // fresh data: refresh the store list but keep what you're typing
      const sel = $('#shopStore'), keep = sel.value;
      sel.innerHTML = `<option value="">Pick a store…</option>` + shopStores().map((v) => `<option value="${esc(v.id)}">${esc(v.name)} · ${v.local ? 'Local' : esc(v.tier)}</option>`).join('');
      sel.value = keep;
    }
    const vid = SH.vid && V[SH.vid] ? SH.vid : '', v = V[vid];
    if (!vid) { $('#shopMeta').innerHTML = ''; $('#shopOut').innerHTML = ''; return; }
    const mine = W.settings.codes?.[vid], promo = v.local ? null : promoFor(vid), sh = shipFor(vid);
    $('#shopCode').placeholder = mine?.code || 'CODE';
    const codeTxt = v.local ? `Your ${v.discount ? Math.round(v.discount * (v.discount < 1 ? 100 : 1)) + '% ' : ''}discount is in the prices`
      : !S.codes ? 'Promo codes are switched off (Deals filters)'
      : mine ? `Using your code <code class="promo">${esc(mine.code)}</code> ${mine.pct}% off <button class="linkbtn" id="shopCodeDel" type="button">remove</button>`
      : promo ? `Using their code <code class="promo">${esc(promo.code || 'sale')}</code> ${promo.pct}% off (from their site)` : 'No code found on their site; add one above';
    const shipTxt = v.local ? 'Pick up in store' : `${sh.cost ? `${money(sh.cost)} shipping` : 'Free shipping'}${sh.freeOver != null && sh.cost ? `, free over ${money(sh.freeOver)}` : ''}${sh.est ? ' (est.)' : ''}`;
    $('#shopMeta').innerHTML = `<span class="pill ${tierCls(v.tier)}">${v.local ? 'Local' : esc(v.tier)}</span><span>${shipTxt}</span><span>${codeTxt}</span><span>Checked ${ago(v.scrapedAt)}</span><a href="${esc(v.url)}" target="_blank" rel="noopener">Open ${esc(v.name)} ↗</a>`;
    const items = inStore(vid).filter((i) => bestBuy(i));
    if (!SH.cats.size) { $('#shopOut').innerHTML = '<p class="empty">Pick at least one product type.</p>'; return; }
    if (!items.length) {
      const what = [...SH.cats].map((c) => CATS[c].toLowerCase()).join(' or '), noSize = inStore(vid).length;
      $('#shopOut').innerHTML = `<p class="empty">${noSize ? `${esc(v.name)}'s ${what} in stock ${noSize > 1 ? 'have' : 'has'} no weight listed, so it can't be priced per gram.` : `${esc(v.name)} has nothing in stock in ${what} right now.`}</p>`;
      return;
    }
    const top = items.sort((a, b) => (myV(b) ?? myQ(b) * 0.7) - (myV(a) ?? myQ(a) * 0.7)).slice(0, 8);
    const orders = shopOrders(vid);
    const orderHtml = (o, k) => {
      const left = SH.budget - o.total, toFree = !v.local && o.ship && o.sh?.freeOver != null ? o.sh.freeOver - (o.sub - o.disc) : 0;
      return `<div class="cart ${k === 0 ? 'top' : ''}">
        <div class="carthead"><b>${o.name}</b><span class="tot">${cents(r2(o.total))}</span></div>
        <div class="note">${Math.round(o.grams * 10) / 10}g · ${money(o.total / o.grams)}/g overall · ${cents(r2(left))} left</div>
        <div class="store">${o.lines.map((l) => { const d = dealWord(dr(l.item)); return `<div class="alt"><a href="${esc(l.item.url)}" target="_blank" rel="noopener"><span class="dot c-${l.cat}"></span>${esc(l.item.title)}<span class="lbl">${esc(lbl(l.label)) || `${l.grams}g`}${(() => { const n = variantsOf(l.item).filter((x) => x.label !== l.label && x.grams === l.grams && x.price === l.price).length; return n ? ` (or ${n} other strain${n > 1 ? 's' : ''}, same price)` : ''; })()}</span></a><span>${l.grams}g · ${cents(l.price)}${d && d.cls !== 'even' && d.cls !== 'bad' ? ` <span class="deal ${d.cls} mini">${d.word}</span>` : ''}</span></div>`; }).join('')}
          <div class="note">${cents(r2(o.sub))}${o.disc ? ` − ${cents(r2(o.disc))} <code class="promo">${esc(o.promo?.code || 'code')}</code>` : ''} ${v.local ? '(in store)' : o.ship ? `+ ${cents(o.ship)} shipping` : '+ free shipping'} = <b>${cents(r2(o.total))}</b></div>
          ${toFree > 0 ? `<div class="note">💡 ${cents(r2(toFree))} more gets free shipping.</div>` : ''}</div>
      </div>`;
    };
    $('#shopOut').innerHTML = `<h3>🔥 Best deals at ${esc(v.name)}</h3><div class="sgrid">${top.map((i) => shopCard(i, promo)).join('')}</div>
      <h3>🧾 Sample order${orders.length > 1 ? 's' : ''} under ${cents(SH.budget)}</h3>
      ${orders.length ? `<div class="plans">${orders.map(orderHtml).join('')}</div><p class="note">Add these to your cart on their site${promo?.code ? ` and enter <code class="promo">${esc(promo.code)}</code> at checkout` : ''}. Prices are from the last check, so confirm the total there.</p>` : (() => { const low = Math.min(...items.flatMap((i) => variantsOf(i).map((x) => storeTotal(vid, [x]).total))); return `<p class="empty">Nothing fits under ${cents(SH.budget)}. The smallest order here is ${cents(r2(low))} with shipping.</p>`; })()}`;
  }
  let shopWired = false;
  function wireShop() {
    if (shopWired || !$('#shopsec')) return; shopWired = true;
    const el = $('#shopsec');
    el.addEventListener('change', (e) => {
      if (e.target.id === 'shopStore') { SH.vid = e.target.value; saveSH(); renderShop(); }
      if (e.target.id === 'shopBudget') { SH.budget = Math.max(10, +e.target.value || 150); saveSH(); renderShop(); }
    });
    el.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      if (e.target.id === 'shopBudget') { SH.budget = Math.max(10, +e.target.value || 150); saveSH(); renderShop(); }
      if (e.target.id === 'shopCode' || e.target.id === 'shopPct') $('#shopCodeUse').click();
    });
    el.addEventListener('click', (e) => {
      const c = e.target.closest('[data-shc]');
      if (c) { const k = c.dataset.shc; SH.cats.has(k) ? SH.cats.delete(k) : SH.cats.add(k); c.setAttribute('aria-pressed', SH.cats.has(k)); saveSH(); renderShop(); return; }
      if (e.target.id === 'shopCodeUse') {
        const code = $('#shopCode').value.trim().toUpperCase(), pct = +$('#shopPct').value;
        if (!SH.vid) { $('#shopMeta').textContent = 'Pick a store first.'; return; }
        if (!code || !(pct > 0 && pct <= 90)) { $('#shopPct').focus(); return; }
        W.settings.codes = { ...(W.settings.codes || {}), [SH.vid]: { code, pct, at: new Date().toISOString().slice(0, 10) } };
        $('#shopCode').value = ''; $('#shopPct').value = '';
        changed(); renderShop(); return;
      }
      if (e.target.id === 'shopCodeDel') { const cs = { ...(W.settings.codes || {}) }; delete cs[SH.vid]; W.settings.codes = cs; changed(); renderShop(); }
    });
  }

  let wired = false;
  window.renderSuggestTab = () => {
    if (!wired && $('#suggestTab')) { wired = true; $('#suggestTab').addEventListener('click', (e) => { const b = e.target.closest('[data-sc]'); if (b) { S2.cat = b.dataset.sc; render(); } }); }
    wireShop(); renderShop();
    render();
  };
})();
