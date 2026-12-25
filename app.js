/* 巷口轉轉：在地人推薦的美食地圖，加上「今天吃什麼」圓桌。
   資料在 shops.json，照片在 p/（示意圖，出處在 photos.json），底圖是 tiles/*.pmtiles 向量圖磚，由 MapLibre 繪製。 */
(function () {
  'use strict';

  var CITIES = [
    { key: 'taipei', name: '台北', full: '台北市', tiles: 'north', lm: [['台北車站', 121.51747, 25.04624], ['西門町', 121.50835, 25.04188], ['龍山寺', 121.49988, 25.03727], ['士林夜市', 121.5251, 25.08834], ['寧夏夜市', 121.51522, 25.05618], ['公館', 121.53374, 25.01551], ['饒河街夜市', 121.57597, 25.05067], ['南機場夜市', 121.50602, 25.02851], ['市政府站', 121.56655, 25.04121]] },
    { key: 'newtaipei', name: '新北', full: '新北市', tiles: 'north', lm: [['板橋車站', 121.464, 25.01426], ['三重台北橋', 121.50055, 25.06317], ['淡水站', 121.44667, 25.16718], ['永和樂華夜市', 121.51226, 25.0085], ['新莊廟街', 121.45335, 25.03633], ['蘆洲站', 121.46378, 25.09153]] },
    { key: 'taoyuan', name: '桃園', full: '桃園市', tiles: 'north', lm: [['中壢車站', 121.2256, 24.9537], ['桃園車站', 121.31356, 24.98934], ['中壢夜市', 121.21515, 24.96002], ['忠貞市場', 121.25334, 24.92918], ['高鐵桃園站', 121.21487, 25.01302], ['南崁', 121.29711, 25.04213]] },
    { key: 'taichung', name: '台中', full: '台中市', tiles: 'taichung', lm: [['台中車站', 120.68687, 24.1371], ['第二市場', 120.67874, 24.14236], ['一中街', 120.68686, 24.15374], ['逢甲夜市', 120.6466, 24.17735], ['勤美綠園道', 120.66388, 24.1514], ['高鐵台中站', 120.61584, 24.11167], ['豐原車站', 120.72356, 24.25431]] },
    { key: 'tainan', name: '台南', full: '台南市', tiles: 'tainan', lm: [['台南火車站', 120.21354, 22.99827], ['赤崁樓', 120.2027, 22.99727], ['永樂市場（國華街）', 120.19888, 22.99775], ['神農街', 120.19601, 22.9978], ['成功大學', 120.21796, 23.00088], ['安平古堡', 120.16056, 23.00161], ['永康車站', 120.25343, 23.03832], ['新營車站', 120.32306, 23.30672]] },
    { key: 'kaohsiung', name: '高雄', full: '高雄市', tiles: 'kaohsiung', lm: [['高雄車站', 120.30402, 22.63944], ['美麗島站', 120.302, 22.6314], ['六合夜市', 120.29981, 22.63231], ['駁二（鹽埕）', 120.28161, 22.61952], ['瑞豐夜市', 120.29936, 22.66624], ['高鐵左營站', 120.30781, 22.68712], ['鳳山車站', 120.35667, 22.63159], ['旗津輪渡站', 120.26975, 22.61391]] }
  ];
  var TILESETS = { ov: [5, 9], north: [10, 14], taichung: [10, 14], tainan: [10, 14], kaohsiung: [10, 14] };
  var CATS = [['全部', ''], ['飯類', '🍚'], ['麵食', '🍜'], ['湯與羹', '🥣'], ['小吃', '🍢'], ['早餐', '🍳'], ['火鍋燒肉', '🍲'], ['餐廳', '🍽️'], ['甜點飲料', '🍧'], ['夜市', '🏮']];
  // Every shop carries a finer type (s.t, set by kinds/fine.py): its emoji on the map and wherever there is no picture.
  var EMO = { '早餐店': '🍳', '便當': '🍱', '滷肉飯': '🍚', '雞肉飯': '🍚', '飯類': '🍛', '麵、米粉': '🍜', '牛肉麵': '🍜', '拉麵': '🍜', '水餃湯包': '🥟', '粥與湯': '🥣', '小吃': '🍢', '炸雞滷味': '🍗', '鵝鴨羊肉': '🦆', '火鍋': '🍲', '燒肉串燒': '🍖', '牛排鐵板': '🥩',
    '日式': '🍣', '韓式': '🌶️', '南洋咖哩': '🍛', '港式': '🥡', '西式': '🍝', '中菜熱炒': '🥘', '海鮮': '🦐', '素食': '🥬', '吃到飽': '🍽️', '其他餐廳': '🍴', '夜市': '🏮', '咖啡廳': '☕', '甜點麵包': '🍰', '冰與豆花': '🍧', '飲料': '🧋', '酒吧': '🍺' };
  // Comment filters: what the collected comments say about a shop.
  var RATES = [['all', '全部評價'], ['s4', '4 星以上'], ['has', '有評論'], ['neg', '有低分評論'], ['low', '低分店']];
  var POST = '網友分享文'; // an ordinary user's own post, as opposed to a news report relaying a thread
  var PAGE = 40, ENOUGH = 5; // fewer comments than ENOUGH give no stars and no verdict
  var LS_KEY = 'meishi-guide-v1';

  var $ = function (id) { return document.getElementById(id); };
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (attrs[k] == null || attrs[k] === false) return;
      if (k === 'text') el.textContent = attrs[k];
      else if (k === 'on') Object.keys(attrs.on).forEach(function (ev) { el.addEventListener(ev, attrs.on[ev]); });
      else el.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c != null && c !== false) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }
  var ICON = { x: 'M6 6l12 12M18 6L6 18', back: 'M14.5 5.5L8 12l6.5 6.5' };
  function icon(k) { var s = svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }); s.appendChild(svg('path', { d: ICON[k] })); return s; }
  function svg(tag, attrs) {
    var el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.keys(attrs || {}).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    return el;
  }
  function still() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }

  var state = { data: null, city: null, cat: '全部', rate: 'all', shown: PAGE, sort: 'dist', anchor: null, anchorLabel: '', sel: null, sheet: 'mid', scroll: 0 };
  var map = null, meMarker = null, protocol = null, loadedTiles = {}, mapReady = false;
  var VER = document.documentElement.getAttribute('data-v') || '';
  var GPS_LABEL = '目前位置', gps = { busy: false, last: 0, ok: false };

  // Open layers (shop page, wheel, about), newest last, so the phone's back gesture closes them one at a time.
  var layers = [];
  function open(close) { layers.push(close); try { history.pushState({ n: layers.length }, ''); } catch (e) { /* still closes with its button */ } }
  function back() { if (!layers.length) return; if (history.state && history.state.n) history.back(); else layers.pop()(); }
  window.addEventListener('popstate', function () { var c = layers.pop(); if (c) c(); });

  function saved() { try { return JSON.parse(localStorage.getItem(LS_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function save() {
    try { localStorage.setItem(LS_KEY, JSON.stringify({ city: state.city.key, anchor: state.anchor, label: state.anchorLabel })); } catch (e) { /* storage may be unavailable */ }
  }

  function dark() { return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches); }
  function palette() {
    return dark()
      ? { land: '#171513', water: '#1c2c35', green: '#1d231a', edu: '#201d1a', road: '#373129', casing: '#1f1c18', mw: '#5e4d2b', pr: '#483e31', rail: '#4f4841', bound: '#5a534c', label: '#a59b90', place: '#ddd4c9', halo: '#171513', shop: '#fbf6ef', chip: '#28231f', ring: '#5b5249', hot: '#ffb627', low: '#ff8a73' }
      : { land: '#f1efec', water: '#c2dbe7', green: '#dce8cf', edu: '#ebe7e0', road: '#ffffff', casing: '#d8d3cb', mw: '#f3d48a', pr: '#fbeac2', rail: '#b1aaa2', bound: '#a39b92', label: '#6a625a', place: '#3b342d', halo: '#ffffff', shop: '#221c17', chip: '#ffffff', ring: '#cbc3b9', hot: '#f0a000', low: '#c8452f' };
  }

  function dist(a, b) {
    var R = 6371000, r = Math.PI / 180;
    var dy = (b[1] - a[1]) * r, dx = (b[0] - a[0]) * r;
    var s = Math.sin(dy / 2) * Math.sin(dy / 2) + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dx / 2) * Math.sin(dx / 2);
    return 2 * R * Math.asin(Math.sqrt(s));
  }
  function fmtDist(m) {
    if (m < 950) return Math.round(m / 10) * 10 + ' 公尺';
    if (m < 10000) return (m / 1000).toFixed(1) + ' 公里';
    return Math.round(m / 1000) + ' 公里';
  }
  function walk(m) { return m <= 1500 ? '步行約 ' + Math.max(1, Math.round(m / 75)) + ' 分' : ''; }

  // ---------- data helpers ----------
  function cityShops() { return state.city.data.shops; }
  function filtered() {
    return cityShops().filter(function (s) { return (state.cat === '全部' || s.cat === state.cat) && (!state.price || s.pr === state.price) && rateOk(s, state.rate); });
  }
  // Stars come only from the comments collected here: a high comment counts 5, a low one 1, and two neutral 3-star votes are
  // added so that a handful of comments cannot reach either end. Too few comments give no stars.
  function stars(s) {
    var n = s.pos + s.neg;
    return n < ENOUGH ? null : Math.round((6 + 5 * s.pos + s.neg) / (2 + n) * 10) / 10;
  }
  // A low-rated shop has enough comments and more low ones than high ones. It is left out unless asked for.
  function isLow(s) { return s.pos + s.neg >= ENOUGH && s.neg > s.pos; }
  function rateOk(s, r) {
    if (r === 'low') return isLow(s);
    if (r === 'neg') return s.neg > 0;
    if (isLow(s)) return false;
    if (r === 'all') return true;
    if (r === 'has') return s.pos + s.neg > 0;
    return (stars(s) || 0) >= 4;
  }
  function starBar(v) {
    return h('span', { class: 'stars', role: 'img', 'aria-label': v.toFixed(1) + ' 顆星，滿分 5 顆' }, [h('span', { class: 'on', style: 'width:' + (v / 5 * 100).toFixed(1) + '%', text: '★★★★★' }), h('span', { class: 'off', text: '★★★★★' })]);
  }
  function platforms(s, city) {
    var arts = city.data.articles, seen = [];
    s.m.forEach(function (m) { var p = arts[m.a].pf; if (seen.indexOf(p) < 0) seen.push(p); });
    return seen;
  }
  function scoreLine(s) {
    var v = stars(s), out = [];
    if (v != null) out.push(h('b', { class: 'num', text: v.toFixed(1) }), starBar(v));
    if (s.pos) out.push(h('span', { class: 'good', text: '高分 ' + s.pos }));
    if (s.neg) out.push(h('span', { class: 'low', text: '低分 ' + s.neg }));
    if (!s.pos && !s.neg && s.m.length) out.push(h('span', { class: 'bad', text: '被提到 ' + s.m.length + ' 次' }));
    return out;
  }
  // Rough price per person (s.pr = place in this list), estimated from the dish and from articles, never from Google.
  var BANDS = [null, '200 以下', '200–400', '400–600', '600–800', '800–1000', '1000–2000', '2000 以上'];
  function price(s) { return !s.pr ? null : s.pr === 1 ? '約 200 元以下' : s.pr === 7 ? '約 2000 元以上' : '約 ' + BANDS[s.pr] + ' 元'; }
  function kindOf(s) { return s.dish || s.kd || (s.t === '其他餐廳' ? '餐廳' : s.t); }
  // A picture of the food (not of the shop), or the emoji of its type when no fitting picture is at hand.
  function pic(s, big, eager) {
    var el = h('span', { class: s.ph ? 'ph' : 'ph em', 'aria-hidden': 'true' });
    if (!s.ph) { el.textContent = EMO[s.t] || '🍴'; return el; }
    var img = h('img', { alt: '', decoding: 'async', loading: eager ? null : 'lazy', src: 'p/' + s.ph + (big ? '.l' : '.s') + '.webp' });
    img.addEventListener('error', function () { el.className = 'ph em'; el.textContent = EMO[s.t] || '🍴'; });
    el.appendChild(img); return el;
  }
  // Who took the pictures. Fetched when a shop page or the about page first needs it.
  var credits = null;
  function loadCredits() { return credits || (credits = fetch('photos.json' + (VER ? '?v=' + VER : '')).then(function (r) { return r.json(); }).catch(function () { credits = null; return {}; })); }
  function caption(s) {
    if (!s.ph) return null;
    var by = h('a', { target: '_blank', rel: 'noopener' });
    loadCredits().then(function (c) { var p = c[s.ph]; if (p) { by.href = p[1]; by.textContent = '攝影 ' + p[0] + '・' + p[3]; } });
    return h('div', { class: 'cap' }, [h('span', { text: '示意圖：' + s.pl }), by]);
  }
  function gmap(s, city, dir) {
    var q = encodeURIComponent(s.n + ' ' + city.full + (s.d ? ' ' + s.d : '') + (s.addr ? ' ' + s.addr : ''));
    return (dir ? 'https://www.google.com/maps/dir/?api=1&destination=' + q : 'https://www.google.com/maps/search/?api=1&query=' + q) + (s.g ? (dir ? '&destination_place_id=' : '&query_place_id=') + s.g : '');
  }

  // ---------- Google's own card for a shop ----------
  // Places UI Kit: photos of the shop, its rating with the number of reviews, and a summary of them. Google draws the card; its
  // terms let us show it but not keep or rework what it says. Every shop looked at counts against the daily limit, so the card is
  // asked for only when somebody opens a shop, and used again while the app stays open. Without it the dish picture stays.
  // Where we have no hours of our own, Google's are shown too. Google then sorts the card into two tabs, with the summary under 評論.
  var GKEY = document.documentElement.getAttribute('data-gkey') || '', gApi = null, gOff = !GKEY, gCards = {};
  var GPARTS = ['media', 'rating', 'price', 'review-summary', 'attribution'], GHOURS = ['media', 'rating', 'price', 'opening-hours', 'review-summary', 'reviews', 'attribution'];
  function googleApi() {
    return gApi || (gApi = new Promise(function (ok, no) {
      var sc = document.createElement('script');
      window.gm_authFailure = function () { gOff = true; no(new Error('key refused')); };
      window.gReady = function () { window.google.maps.importLibrary('places').then(ok, no); };
      sc.src = 'https://maps.googleapis.com/maps/api/js?key=' + encodeURIComponent(GKEY) + '&v=weekly&loading=async&language=zh-TW&region=TW&callback=gReady';
      sc.onerror = function () { gApi = null; sc.remove(); no(new Error('no connection')); };   // may work next time
      document.head.appendChild(sc);
    }));
  }
  // Puts the card into host; the class "real" on box (the page around it) then swaps the dish picture for it. Its five reviews are
  // long, so they stay folded: more adds a button that unfolds them (Google redraws the card without counting it again).
  function googleCard(s, box, host, more) {
    if (gOff || !s.g) return;
    function show(el) {
      var rv = el.querySelector('gmp-place-reviews'), go = box.querySelector('[data-go]'); if (rv && s.h) rv.remove();
      el.querySelector('gmp-place-attribution').setAttribute('light-scheme-color', more ? 'gray' : 'white');   // the wheel is dark whatever the phone says, and the card would follow the phone
      if (el.parentNode !== host) host.appendChild(el);
      box.classList.add('real');
      if (go) { go.href = go.dataset.go; go.textContent = '帶我去'; }   // the card says whether it is open, so no detour to the map
      if (more && s.h) host.appendChild(h('button', { type: 'button', class: 'plain gmore', text: '看 Google 評論', on: { click: function () {
        var on = el.querySelector('gmp-place-reviews');
        if (on) { on.remove(); host.scrollIntoView({ block: 'start' }); } else el.appendChild(document.createElement('gmp-place-reviews'));
        this.textContent = on ? '看 Google 評論' : '收起 Google 評論';
      } } }));
    }
    var g = s.g;   // a chain's place changes with the anchor
    if (gCards[g]) return show(gCards[g]);
    googleApi().then(function () {
      if (!host.isConnected || host.firstChild) return;   // left meanwhile
      var el = document.createElement('gmp-place-details'), rq = document.createElement('gmp-place-details-place-request');
      rq.setAttribute('place', g); el.appendChild(rq);
      (s.h ? GPARTS : GHOURS).forEach(function (k) { var x = document.createElement('gmp-place-' + k); if (k === 'media') x.setAttribute('lightbox-preferred', ''); el.appendChild(x); });
      el.addEventListener('gmp-load', function () { gCards[g] = el; if (el.parentNode === host) show(el); });
      el.addEventListener('gmp-error', function () { el.remove(); });
      host.appendChild(el);
    }).catch(function () { /* the dish picture stays */ });
  }

  // ---------- map ----------
  function baseLayers(src, P) {
    var z = TILESETS[src], lo = src === 'ov';
    var range = lo ? { maxzoom: 10 } : { minzoom: 10 };
    function L(o) { o.source = src; if (o.minzoom == null && range.minzoom != null) o.minzoom = range.minzoom; if (o.maxzoom == null && range.maxzoom != null) o.maxzoom = range.maxzoom; o.id = src + '-' + o.id; return o; }
    var k = ['get', 'k'];
    var isRoad = ['in', k, ['literal', ['mw', 'tr', 'p', 's', 't', 'm']]];
    var rank = ['match', k, 'mw', 6, 'tr', 5, 'p', 4, 's', 3, 't', 2, 1];
    var w = ['interpolate', ['exponential', 1.5], ['zoom'],
      6, ['match', k, 'mw', 1, 'tr', 0.7, 0.5],
      10, ['match', k, 'mw', 1.8, 'tr', 1.4, 'p', 1.1, 's', 0.7, 0.4],
      14, ['match', k, 'mw', 5, 'tr', 4.2, 'p', 3.6, 's', 3, 't', 2.4, 1.3],
      18, ['match', k, 'mw', 22, 'tr', 20, 'p', 18, 's', 16, 't', 13, 9]];
    var font = ['Noto Sans Regular'];
    var out = [
      L({ id: 'water', type: 'fill', 'source-layer': 'water', paint: { 'fill-color': P.water } }),
      L({ id: 'waterline', type: 'line', 'source-layer': 'waterline', paint: { 'line-color': P.water, 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.7, 14, 1.6, 18, 5] } }),
      L({ id: 'green', type: 'fill', 'source-layer': 'green', paint: { 'fill-color': ['match', k, 'edu', P.edu, P.green] } }),
      L({ id: 'bound-c', type: 'line', 'source-layer': 'bound', filter: ['==', k, 'c'], paint: { 'line-color': P.bound, 'line-width': 1, 'line-opacity': 0.7 } }),
      L({ id: 'bound-d', type: 'line', 'source-layer': 'bound', filter: ['==', k, 'd'], minzoom: 11, paint: { 'line-color': P.bound, 'line-width': 0.8, 'line-dasharray': [3, 3], 'line-opacity': 0.6 } }),
      L({ id: 'rail', type: 'line', 'source-layer': 'road', filter: ['==', k, 'rail'], paint: { 'line-color': P.rail, 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.7, 14, 1.1, 18, 2] } }),
      L({ id: 'subway', type: 'line', 'source-layer': 'road', filter: ['==', k, 'sub'], minzoom: 11, paint: { 'line-color': P.rail, 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 0.8, 14, 1.4, 18, 2.5], 'line-dasharray': [3, 2], 'line-opacity': 0.8 } })
    ];
    if (!lo) out.push(L({ id: 'road-case', type: 'line', 'source-layer': 'road', filter: isRoad, minzoom: 12, layout: { 'line-cap': 'round', 'line-join': 'round', 'line-sort-key': rank }, paint: { 'line-color': P.casing, 'line-gap-width': w, 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.5, 16, 1] } }));
    out.push(L({ id: 'road', type: 'line', 'source-layer': 'road', filter: isRoad, layout: { 'line-cap': 'round', 'line-join': 'round', 'line-sort-key': rank }, paint: { 'line-color': ['match', k, 'mw', P.mw, 'tr', P.pr, 'p', P.pr, P.road], 'line-width': w } }));
    if (!lo) {
      [['big', ['mw', 'tr', 'p'], 12], ['mid', ['s', 't'], 13.5], ['min', ['m'], 15.5]].forEach(function (g) {
        out.push(L({ id: 'road-name-' + g[0], type: 'symbol', 'source-layer': 'road', minzoom: g[2], filter: ['all', ['has', 'n'], ['in', k, ['literal', g[1]]]],
          layout: { 'symbol-placement': 'line', 'text-field': ['get', 'n'], 'text-font': font, 'text-size': ['interpolate', ['linear'], ['zoom'], 12, 10.5, 17, 13], 'symbol-spacing': 320, 'text-max-angle': 35, 'text-letter-spacing': 0.08 },
          paint: { 'text-color': P.label, 'text-halo-color': P.halo, 'text-halo-width': 1.4 } }));
      });
      out.push(L({ id: 'place-d', type: 'symbol', 'source-layer': 'place', filter: ['==', k, 'd'], minzoom: 10.5, maxzoom: 15,
        layout: { 'text-field': ['get', 'n'], 'text-font': font, 'text-size': ['interpolate', ['linear'], ['zoom'], 10.5, 11, 14, 15], 'text-letter-spacing': 0.1 },
        paint: { 'text-color': P.place, 'text-halo-color': P.halo, 'text-halo-width': 1.6, 'text-opacity': 0.85 } }));
    } else {
      out.push(L({ id: 'place-c', type: 'symbol', 'source-layer': 'place', filter: ['==', k, 'c'],
        layout: { 'text-field': ['get', 'n'], 'text-font': font, 'text-size': ['interpolate', ['linear'], ['zoom'], 6, 12, 10, 16], 'text-letter-spacing': 0.08 },
        paint: { 'text-color': P.place, 'text-halo-color': P.halo, 'text-halo-width': 1.8 } }));
    }
    void z;
    return out;
  }

  function fetchBin(url) { return fetch(url).then(function (r) { if (!r.ok) throw new Error(url + ' ' + r.status); return r.arrayBuffer(); }); }
  function loadTiles(name) {
    if (loadedTiles[name]) return loadedTiles[name];
    var p = new pmtiles.PMTiles('tiles/' + name + '.pmtiles'); protocol.add(p);   // read piece by piece with range requests
    loadedTiles[name] = p.getHeader().then(function () {
      var z = TILESETS[name];
      map.addSource(name, { type: 'vector', tiles: ['pmtiles://tiles/' + name + '.pmtiles/{z}/{x}/{y}'], minzoom: z[0], maxzoom: z[1] });
      baseLayers(name, palette()).forEach(function (l) { map.addLayer(l, 'shop-dot'); });
      return true;
    });
    return loadedTiles[name];
  }

  function shopFeatures() {
    return {
      type: 'FeatureCollection',
      features: filtered().filter(function (s) { return s.x != null; }).map(function (s) {
        var v = stars(s), k = !s.m.length ? 'n' : s.neg > s.pos ? 'l' : 'h';
        return { type: 'Feature', geometry: { type: 'Point', coordinates: [s.x, s.y] }, properties: { id: s.id, n: s.n, k: k, e: k + '-' + s.t, w: s.pos + s.neg + (s.m.length ? 1 : 0), lab: v == null ? '' : v.toFixed(1) } };
      })
    };
  }
  // The marker: the food's emoji in a small round badge. The ring tells recommended, low-rated and not yet commented apart.
  function badge(emoji, fill, ring) {
    var k = 2, d = 36 * k, c = document.createElement('canvas'); c.width = c.height = d;
    var g = c.getContext('2d'); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 3 * k; g.shadowOffsetY = k;
    g.beginPath(); g.arc(d / 2, d / 2, 14.5 * k, 0, 7); g.fillStyle = fill; g.fill(); g.shadowColor = 'transparent';
    g.lineWidth = 1.7 * k; g.strokeStyle = ring; g.stroke();
    g.font = 16.5 * k + 'px "Apple Color Emoji","Noto Color Emoji","Segoe UI Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#000'; g.fillText(emoji, d / 2, d / 2 + 1.2 * k);
    return g.getImageData(0, 0, d, d);
  }

  function initMap() {
    if (!window.maplibregl || !window.pmtiles) { $('mapMsg').textContent = '地圖元件沒有載入成功，下方清單仍可使用'; return; }
    var P = palette(), font = ['Noto Sans Regular'];
    if (!protocol) {
      var glyphs = fetchBin('glyph0.pbf').catch(function () { return new ArrayBuffer(0); });
      maplibregl.addProtocol('glyph', function (params) {
        return /\/0-255(\.pbf)?$/.test(params.url) ? glyphs.then(function (b) { return { data: b.slice(0) }; }) : Promise.resolve({ data: new ArrayBuffer(0) });
      });
      protocol = new pmtiles.Protocol();
      maplibregl.addProtocol('pmtiles', protocol.tile);
    }
    var mark = { 'icon-image': ['get', 'e'], 'icon-size': ['interpolate', ['linear'], ['zoom'], 10, 0.62, 13, 0.82, 15.5, 1] };
    var name = ['format', ['get', 'n'], {}, ['case', ['==', ['get', 'lab'], ''], '', ['concat', '  ', ['get', 'lab']]], { 'text-color': P.hot }];
    try {
      map = new maplibregl.Map({
        container: 'map', attributionControl: false, dragRotate: false, pitchWithRotate: false, minZoom: 6, maxZoom: 18.4,
        maxBounds: [[118.2, 21.0], [123.4, 26.2]], center: state.anchor, zoom: 14.6,
        localIdeographFontFamily: '"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif',
        style: {
          version: 8, glyphs: 'glyph://{fontstack}/{range}',
          sources: { shops: { type: 'geojson', data: shopFeatures() } },
          layers: [
            { id: 'bg', type: 'background', paint: { 'background-color': P.land } },
            { id: 'shop-dot', type: 'circle', source: 'shops', layout: { 'circle-sort-key': ['get', 'w'] }, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 2.2, 14, 4.2, 17, 6], 'circle-color': ['match', ['get', 'k'], 'h', P.hot, 'l', P.low, P.label], 'circle-stroke-color': P.halo, 'circle-stroke-width': 1 } },
            { id: 'shop-emoji', type: 'symbol', source: 'shops', layout: Object.assign({ 'symbol-sort-key': ['-', 0, ['get', 'w']], 'icon-padding': 1, 'text-field': ['step', ['zoom'], '', 14.4, name], 'text-font': font, 'text-size': 12, 'text-offset': [0, 1.45], 'text-anchor': 'top', 'text-optional': true, 'text-max-width': 8 }, mark), paint: { 'text-color': P.shop, 'text-halo-color': P.halo, 'text-halo-width': 1.6 } },
            { id: 'shop-ring', type: 'circle', source: 'shops', filter: ['==', ['get', 'id'], ''], paint: { 'circle-radius': 23, 'circle-color': P.hot, 'circle-stroke-color': P.halo, 'circle-stroke-width': 2 } },
            { id: 'shop-sel', type: 'symbol', source: 'shops', filter: ['==', ['get', 'id'], ''], layout: { 'icon-image': ['get', 'e'], 'icon-size': 1.18, 'icon-allow-overlap': true, 'text-field': name, 'text-font': font, 'text-size': 13.5, 'text-offset': [0, 1.9], 'text-anchor': 'top', 'text-allow-overlap': true, 'text-max-width': 9 }, paint: { 'text-color': P.shop, 'text-halo-color': P.halo, 'text-halo-width': 2 } }
          ]
        }
      });
    } catch (e) { console.error('map init failed', e && e.message); $('mapMsg').textContent = '這個裝置無法顯示地圖，下方清單仍可使用'; map = null; return; }
    var m0 = map;
    map.on('styleimagemissing', function (e) {
      var i = e.id.indexOf('-'), k = e.id.slice(0, i), t = e.id.slice(i + 1);
      if (EMO[t] && !m0.hasImage(e.id)) m0.addImage(e.id, badge(EMO[t], P.chip, k === 'h' ? P.hot : k === 'l' ? P.low : P.ring), { pixelRatio: 2 });
    });
    map.touchZoomRotate.disableRotation();
    var el = h('div', { class: 'me', title: '我的位置，可拖曳' });
    meMarker = new maplibregl.Marker({ element: el, draggable: true }).setLngLat(state.anchor).addTo(map);
    meMarker.on('dragend', function () { var p = meMarker.getLngLat(); setAnchor([p.lng, p.lat], '自訂位置', false); });
    map.on('load', function () {
      if (map !== m0) return;
      mapReady = true;
      Promise.all([loadTiles('ov'), loadTiles(state.city.tiles)]).then(function () { $('mapMsg').hidden = true; }).catch(function () { $('mapMsg').textContent = '底圖沒有載入成功，店家位置仍可查看'; });
    });
    // After moving the map away by hand, offer to list what is around the new middle.
    map.on('dragend', function () { var c = map.getCenter(); $('hereBtn').hidden = dist(state.anchor, [c.lng, c.lat]) < 350; });
    map.on('click', function (e) {
      var b = [[e.point.x - 16, e.point.y - 16], [e.point.x + 16, e.point.y + 16]];
      var f = map.queryRenderedFeatures(b, { layers: ['shop-emoji', 'shop-dot'] });
      if (!f.length) return;
      f.sort(function (a, c) {
        var pa = map.project(a.geometry.coordinates), pc = map.project(c.geometry.coordinates);
        return Math.hypot(pa.x - e.point.x, pa.y - e.point.y) - Math.hypot(pc.x - e.point.x, pc.y - e.point.y);
      });
      showShop(f[0].properties.id, false);
    });
  }
  if (window.ResizeObserver) new ResizeObserver(function () { if (map) map.resize(); }).observe($('mapWrap'));

  function refreshMap() {
    if (!map) return;
    var s = map.getSource('shops');
    if (s) s.setData(shopFeatures());
    else map.once('load', refreshMap);
  }
  function setSel(id) {
    state.sel = id;
    if (map && map.getLayer('shop-sel')) ['shop-ring', 'shop-sel'].forEach(function (l) { map.setFilter(l, ['==', ['get', 'id'], id || '']); });
  }

  // Show the anchor together with the nearest few pinned shops, so the first view is never an empty map.
  function viewAround(animate) {
    if (!map) return;
    var near = filtered().filter(function (s) { return s.x != null; }).map(function (s) { return { s: s, d: dist(state.anchor, [s.x, s.y]) }; })
      .sort(function (a, b) { return a.d - b.d; }).filter(function (o, i) { return i < 3 || (i < 9 && o.d < 2500); }).filter(function (o) { return o.d < 15000; });
    if (!near.length) { map.jumpTo({ center: state.anchor, zoom: 14 }); return; }
    var b = new maplibregl.LngLatBounds(state.anchor, state.anchor);
    near.forEach(function (o) { b.extend([o.s.x, o.s.y]); });
    map.fitBounds(b, { padding: { top: 34, bottom: 46, left: 34, right: 34 }, maxZoom: 15.4, duration: animate ? 600 : 0 });
  }

  // ---------- anchor ("我的位置") ----------
  // The comments on a chain do not say which branch they mean, so it carries all of them (s.br: position, district, address,
  // Google place). The one nearest to the anchor stands for the shop on the map, in the list and on the wheel.
  function nearestBranches() {
    var moved = false;
    CITIES.forEach(function (c) {
      c.data.shops.forEach(function (s) {
        if (!s.br) return;
        var best = null, bd = Infinity;
        s.br.forEach(function (b) { var d = dist(state.anchor, b); if (d < bd) { bd = d; best = b; } });
        if (s.x === best[0] && s.y === best[1]) return;
        s.x = best[0]; s.y = best[1]; s.d = best[2]; s.addr = best[3]; s.g = best[4]; moved = true;
      });
    });
    return moved;
  }
  function setAnchor(ll, label, fly) {
    state.anchor = [ll[0], ll[1]]; state.anchorLabel = label; $('hereBtn').hidden = true;
    if (nearestBranches()) refreshMap();
    if (meMarker) meMarker.setLngLat(state.anchor);
    if (fly) viewAround(true);
    var sel = $('landmark'), found = false;
    Array.prototype.forEach.call(sel.options, function (o) { if (o.textContent === label) { sel.value = o.value; found = true; } });
    if (!found) sel.value = 'custom';
    $('gpsBtn').classList.toggle('on', label === GPS_LABEL);
    save(); renderList(); renderHero();
  }

  // ---------- city ----------
  function setCity(key, keepAnchor) {
    state.city = CITIES.filter(function (c) { return c.key === key; })[0] || CITIES[4];
    state.cat = '全部'; state.rate = 'all'; state.price = 0; setSel(null);
    $('citySel').value = state.city.key;
    var sel = $('landmark'); sel.textContent = '';
    if (gpsAvailable()) sel.appendChild(h('option', { value: 'gps', text: GPS_LABEL }));
    state.city.lm.forEach(function (l, i) { sel.appendChild(h('option', { value: String(i), text: l[0] })); });
    sel.appendChild(h('option', { value: 'custom', text: '地圖上選的位置' }));
    renderFilters();
    if (!keepAnchor) { var l = state.city.lm[0]; state.anchor = [l[1], l[2]]; state.anchorLabel = l[0]; }
    nearestBranches();
    if (map) {
      viewAround(false);
      if (mapReady) { $('mapMsg').hidden = false; $('mapMsg').textContent = '地圖載入中…'; loadTiles(state.city.tiles).then(function () { $('mapMsg').hidden = true; }).catch(function () { $('mapMsg').textContent = '底圖沒有載入成功，店家位置仍可查看'; }); }
    }
    refreshMap();
    setAnchor(state.anchor, state.anchorLabel, false);
  }
  function renderFilters() {
    var box = $('cats'); box.textContent = '';
    var counts = {}; cityShops().forEach(function (s) { counts[s.cat] = (counts[s.cat] || 0) + 1; });
    CATS.forEach(function (c) {
      if (c[1] && !counts[c[0]]) return;
      box.appendChild(h('button', { type: 'button', 'aria-pressed': c[0] === state.cat ? 'true' : 'false', on: { click: function () { state.cat = c[0]; refilter(); } } }, [c[1] ? h('i', { text: c[1] }) : null, c[0]]));
    });
    var rs = $('rateSel'); rs.textContent = '';
    RATES.forEach(function (r) {
      var n = cityShops().filter(function (s) { return rateOk(s, r[0]); }).length;
      if (r[0] === 'all' || n) rs.appendChild(h('option', { value: r[0], text: r[1] + (r[0] === 'all' ? '' : '（' + n + '）') }));
    });
    var ps = $('priceSel'); ps.textContent = '';
    BANDS.forEach(function (b, i) {
      var n = i && cityShops().filter(function (s) { return s.pr === i; }).length;
      if (!i || n) ps.appendChild(h('option', { value: String(i), text: i ? '每人 ' + b + '（' + n + '）' : '不限價位' }));
    });
    rs.value = state.rate; ps.value = String(state.price);
    face(rs, state.rate === 'all' ? '評價' : RATES.filter(function (r) { return r[0] === state.rate; })[0][1], state.rate !== 'all');
    face(ps, state.price ? BANDS[state.price] : '價位', !!state.price);
  }
  function face(sel, text, on) { sel.previousElementSibling.textContent = text; sel.parentNode.classList.toggle('on', !!on); }   // what the pill over a picker says
  function refilter() { state.shown = PAGE; renderFilters(); refreshMap(); renderList(); viewAround(true); }

  // ---------- list ----------
  function row(s, d) {
    var tags = [], hi = hoursAt(s, new Date()), score = scoreLine(s);
    if (d != null) tags.push(h('span', null, [h('b', { text: (s.p === 'approx' ? '約 ' : '') + fmtDist(d) })]));
    else tags.push(h('span', { text: s.p === 'multi' ? '分店很多' : '位置待查' }));
    if (s.br && s.br.length > 1) tags.push(h('span', { text: '最近的分店' }));
    if (s.note) tags.push(h('span', { class: 'warn', text: /重新開張/.test(s.note) ? '暫停營業' : '可能已停業' }));
    else if (hi) tags.push(h('span', { class: hi.open ? 'open' : '', text: hi.open ? '營業到 ' + hi.close : hi.opens ? hi.opens + ' 開' : s.h[(new Date().getDay() + 6) % 7].length ? '今天已打烊' : '今天公休' }));
    if (isLow(s)) tags.push(h('span', { class: 'warn', text: '低分比高分多' }));
    if (s.m.length) tags.push(h('span', { text: platforms(s, state.city).join('、') }));
    if (s.loc) tags.push(h('span', { text: '在地人推' }));
    return h('li', null, [h('button', { class: 'row', type: 'button', on: { click: function () { showShop(s.id, true); } } }, [
      pic(s),
      h('span', null, [h('h3', { text: s.n }), score.length ? h('div', { class: 'score' }, score) : null, h('div', { class: 'sub', text: [kindOf(s), s.d, price(s)].filter(Boolean).join('・') }), h('div', { class: 'tags' }, tags)])
    ])]);
  }
  function renderList() {
    if (!state.city) return;
    var all = filtered();
    function val(s) { var v = stars(s); return v != null ? v : s.pos > s.neg ? 0.9 : s.pos ? 0.7 : s.m.length ? 0.1 : 0.5; }
    function byStars(a, b) { return val(b) - val(a) || b.pos - a.pos; }
    function byCount(a, b) { return b.pos - a.pos || b.neg - a.neg; }
    var onMap = all.filter(function (s) { return s.x != null; }).map(function (s) { return { s: s, d: dist(state.anchor, [s.x, s.y]) }; });
    var off = all.filter(function (s) { return s.x == null; }).sort(state.sort === 'star' ? byStars : byCount);
    onMap.sort(state.sort === 'dist' ? function (a, b) { return a.d - b.d; } : function (a, b) { return (state.sort === 'star' ? byStars : byCount)(a.s, b.s) || a.d - b.d; });
    var list = $('list'); list.textContent = '';
    function more(text, fn) { list.appendChild(h('li', { class: 'more' }, [h('button', { type: 'button', class: 'plain', text: text, on: { click: fn } })])); }
    onMap.slice(0, state.shown).forEach(function (o) { list.appendChild(row(o.s, o.d)); });
    if (onMap.length > state.shown) more('再看 ' + Math.min(PAGE, onMap.length - state.shown) + ' 家（還有 ' + (onMap.length - state.shown) + ' 家）', function () { state.shown += PAGE; renderList(); });
    else if (off.length) {
      list.appendChild(h('li', { class: 'sep', text: '以下 ' + off.length + ' 家還沒辦法標在地圖上（討論沒寫位置，或是全國到處都有的連鎖店）' }));
      off.forEach(function (s) { list.appendChild(row(s, null)); });
    }
    var hid = state.rate === 'all' || state.rate === 's4' || state.rate === 'has' ? cityShops().filter(function (s) { return isLow(s) && (state.cat === '全部' || s.cat === state.cat) && (!state.price || s.pr === state.price); }) : [];
    if (hid.length) more('另有 ' + hid.length + ' 家低分評論較多', function () { state.rate = 'low'; refilter(); });
    if (!all.length) list.appendChild(h('li', { class: 'empty', text: '這個條件目前沒有店家，換一個篩選看看' }));
    var km = 1, near = onMap.filter(function (o) { return o.d <= 1000; }).length;
    if (near < 3) { var n2 = onMap.filter(function (o) { return o.d <= 2000; }).length; if (n2 > near) { km = 2; near = n2; } }
    $('count').textContent = state.sort === 'dist' ? km + ' 公里內 ' + near + ' 家' : state.city.name + '共 ' + all.length + ' 家';
    $('sortSel').value = state.sort; face($('sortSel'), $('sortSel').selectedOptions[0].textContent);
    $('listFoot').textContent = '星等依這裡收集到的網友評論計算，不是 Google 的評分，至少 ' + ENOUGH + ' 則評論才會顯示。照片是同類餐點的示意圖。';
  }

  // The card above the list: the round table with dishes that are around you right now.
  function renderHero() {
    var t = $('heroTable'), p = null; t.textContent = '';
    var q = { meal: currentMeal(), now: true, off: {}, sure: false }; q.range = pickRange(q); p = pool(q);
    var n = p.ok.length, seen = {}, some = p.ok.concat(p.unk).filter(function (o) { return o.s.ph && !seen[o.s.ph] && (seen[o.s.ph] = 1); }).slice(0, 8);
    $('heroSub').textContent = n >= 3 ? '附近 ' + n + ' 家現在有開' : n + p.unk.length ? '附近 ' + (n + p.unk.length) + ' 家可以選' : '讓圓桌幫你選一家';
    t.appendChild(h('span', { class: 'hero-hub' }));
    some.forEach(function (o, i) {
      var a = i / some.length * 2 * Math.PI;
      t.appendChild(h('span', { class: 'plate', style: 'left:' + (50 + 35 * Math.sin(a)).toFixed(1) + '%;top:' + (50 - 35 * Math.cos(a)).toFixed(1) + '%' }, [pic(o.s, false, true)]));
    });
  }

  // ---------- one shop ----------
  function showShop(id, fly) {
    var opened = !$('detailView').hidden;
    if (!opened) state.scroll = $('listView').scrollTop;
    if (!openDetail(id)) return;
    if (!opened) { var was = state.sheet; open(function () { closeDetail(was); }); }
    if (fly) setSheet('big'); else if (state.sheet === 'small') setSheet('mid');
    var s = state.cur;
    if (map && s.x != null && fly) setTimeout(function () { if (map) map.easeTo({ center: [s.x, s.y], zoom: Math.max(map.getZoom(), 15.2), duration: 500 }); }, 80);
  }
  function closeDetail(sheet) {
    $('detailView').hidden = true; $('listView').hidden = false; document.body.classList.remove('detail'); setSel(null);
    if (sheet) setSheet(sheet);
    $('listView').scrollTop = state.scroll;
  }
  function more5(ul, items, make) {   // the first five, then a button for the rest
    items.slice(0, 5).forEach(function (m) { ul.appendChild(make(m)); });
    if (items.length <= 5) return null;
    var b = h('button', { type: 'button', class: 'link', style: 'margin-top:4px', text: '再看 ' + (items.length - 5) + ' 則', on: { click: function () { items.slice(5).forEach(function (m) { ul.appendChild(make(m)); }); b.remove(); } } });
    return b;
  }
  function openDetail(id) {
    var s = cityShops().filter(function (x) { return x.id === id; })[0];
    if (!s) return false;
    var arts = state.city.data.articles, v = $('detailView'), sv = stars(s), pf = platforms(s, state.city), used = [];
    state.cur = s; setSel(id); v.textContent = '';
    function add(el) { if (el) v.appendChild(el); }
    s.m.forEach(function (m) { if (used.indexOf(m.a) < 0) used.push(m.a); });
    add(h('div', { class: s.ph ? 'shot' : 'shot none' }, [pic(s, true, true), caption(s), h('button', { class: 'round back', type: 'button', 'aria-label': '回到清單', on: { click: back } }, [icon('back')])]));
    add(h('h2', { class: 'dname', text: s.n }));
    var real = h('div', { class: 'gcard' });
    var d = s.x != null ? dist(state.anchor, [s.x, s.y]) : null;
    add(h('p', { class: 'dsub', text: [kindOf(s), d != null ? (s.p === 'approx' ? '約 ' : '') + fmtDist(d) : null, d != null ? walk(d) : null].filter(Boolean).join('・') }));
    add(h('p', { class: 'dsub', text: [[s.d, s.addr].filter(Boolean).join(' ') || state.city.full, s.pr ? '每人' + price(s) + '（估計）' : null].filter(Boolean).join('・') }));
    if (s.br && s.br.length > 1) add(h('p', { class: 'dsub', text: '這裡收錄' + state.city.name + ' ' + s.br.length + ' 家分店，這是離你最近的一家' }));
    if (s.h) { var hn = hoursAt(s, new Date()); add(h('p', { class: 'dopen' + (hn.open ? '' : ' shut') }, [h('b', { text: hn.open ? '營業中' : '休息中' }), '　今天 ' + todayHours(s)])); }
    if (s.note) add(h('p', { class: 'note alert', text: s.note }));
    if (s.mv) add(h('p', { class: 'note moved', text: s.mv }));
    add(real);
    add(h('div', { class: 'acts' }, [h('a', { class: 'primary', href: gmap(s, state.city), target: '_blank', rel: 'noopener', text: '在 Google 地圖中開啟' }), h('a', { class: 'plain', href: gmap(s, state.city, true), target: '_blank', rel: 'noopener', text: '導航' })]));
    if (s.m.length) add(h('div', { class: 'panel' }, [
      h('div', { class: 'score' }, [sv != null ? h('b', { class: 'num', text: sv.toFixed(1) }) : null, sv != null ? starBar(sv) : null, h('span', { class: s.pos ? 'good' : 'bad', text: '高分 ' + s.pos + ' 則' }), h('span', { class: s.neg ? 'low' : 'bad', text: '低分 ' + s.neg + ' 則' })]),
      s.pos + s.neg ? h('div', { class: 'split', 'aria-hidden': 'true' }, [s.pos ? h('i', { class: 'hi', style: 'flex:' + s.pos }) : null, s.neg ? h('i', { class: 'lo', style: 'flex:' + s.neg }) : null]) : null,
      h('p', null, [h('b', { text: s.m.length + ' 位網友提到' }), '，來自 ' + pf.join('、') + (s.loc ? '，其中 ' + s.loc + ' 位自稱在地人或常客' : '') + '。' + (sv == null ? '評論不到 ' + ENOUGH + ' 則，先不給星等。' : isLow(s) ? '低分評論比高分多。' : '')])
    ]));
    else add(h('p', { class: 'panel', text: '這家是網友推薦的口袋名單，還沒有收集到評論，所以沒有星等。' }));
    if (s.top) { add(h('h3', { class: 'sub-h', text: '大家最常提到' })); add(h('div', { class: 'topics' }, s.top.map(function (t) { return h('span', null, [t[0], h('b', { text: String(t[1]) })]); }))); }
    [[1, '高分評論', ''], [-1, '低分評論', 'neg'], [0, '其他提到', '']].forEach(function (g) {
      var ms = s.m.filter(function (m) { return m.s === g[0]; }).sort(function (a, b) { return (b.l - a.l) || ((b.q ? 1 : 0) - (a.q ? 1 : 0)); });
      if (!ms.length) return;
      add(h('h3', { class: 'sub-h' }, [g[1], h('small', { text: ms.length + ' 則' })]));
      var ul = h('ul', { class: 'quotes' }); add(ul);
      add(more5(ul, ms, function (m) {
        return h('li', { class: g[2] || null }, [m.q ? h('q', { text: m.q }) : h('span', { text: g[0] < 0 ? '點名，但評價不佳' : g[0] ? '點名推薦' : '提到這家店' }),
          h('div', { class: 'who' }, [(m.u || '網友') + '・' + arts[m.a].pf, m.l ? h('b', { text: '　自稱在地人' }) : null])]);
      }));
    });
    var notes = [];
    if (s.h) notes.push('營業時間來自 ' + hoursSource(s) + '，可能已變動，出發前請再確認。'); else {
      add(h('p', { class: 'note nohrs', style: 'margin-top:20px', text: '還沒有這家的營業時間，出發前請先看 Google 地圖。' }));
      add(h('p', { class: 'note ghrs', style: 'margin-top:20px', text: '營業時間看上面 Google 的資料。那裡沒有寫時間的話，可能是店家沒填，也可能已經歇業，出發前先點開 Google 地圖確認。' }));
    }
    if (s.p === 'approx') notes.push('地圖上是大概位置（' + (s.pn || '附近') + '），討論沒有寫確切地址。');
    else if (s.br && s.br.length > 1) notes.push('留言沒有指明是哪一家分店，各家的味道和服務可能不一樣。');
    else if (s.p === 'multi' && !s.br) notes.push('這是全國到處都有的連鎖店，留言沒有指明哪一家，所以沒有標在地圖上。');
    else if (s.p === 'none') notes.push('討論沒有寫位置，也還對不到地圖資料' + (s.hint ? '。線索：' + s.hint : '') + '。');
    else if (s.pn && s.pn !== s.n) notes.push('地圖位置對應的店名：' + s.pn + '。');
    notes.forEach(function (t, i) { add(h('p', { class: 'note', style: i ? null : 'margin-top:20px', text: t })); });
    if (s.m.length) add(h('details', { class: 'srcs' }, [h('summary', { text: '留言出處（' + used.length + ' 篇）' }), h('ul', null, used.map(function (i) {
      var a = arts[i];
      return h('li', null, [/^https:\/\//.test(a.u) ? h('a', { href: a.u, target: '_blank', rel: 'noopener', text: a.t || a.u }) : a.t, h('span', { text: (a.via === POST ? ['網友在 ' + a.pf + ' 寫的分享文', a.dt] : [a.via + ' 報導', '轉述 ' + a.pf + ' 討論', a.dt]).filter(Boolean).join('・') })]);
    })), h('p', { class: 'note', text: '引言是摘錄，可能和原文略有出入。' })]));
    $('listView').hidden = true; v.hidden = false; v.scrollTop = 0; document.body.classList.add('detail');
    v.classList.remove('real'); googleCard(s, v, real, true);
    return true;
  }

  // ---------- opening hours ----------
  // s.h is a weekly table from open data: seven lists (Monday first) of [open, close] in minutes; close may run past midnight.
  function minOf(d) { return d.getHours() * 60 + d.getMinutes(); }
  function hhmm(m) { m = ((m % 1440) + 1440) % 1440; return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + m % 60).slice(-2); }
  // null when the hours are not known. Otherwise open/left/close, or for a closed shop the next opening today (wait/opens/span).
  function hoursAt(s, when) {
    if (!s.h) return null;
    var day = (when.getDay() + 6) % 7, m = minOf(when), i, iv, y = s.h[(day + 6) % 7], t = s.h[day];
    for (i = 0; i < y.length; i++) { iv = y[i]; if (iv[1] > 1440 && m < iv[1] - 1440) return { open: true, left: iv[1] - 1440 - m, close: hhmm(iv[1]) }; }
    for (i = 0; i < t.length; i++) { iv = t[i]; if (m >= iv[0] && m < iv[1]) return { open: true, left: iv[1] - m, close: hhmm(iv[1]) }; }
    for (i = 0; i < t.length; i++) { iv = t[i]; if (iv[0] > m) return { open: false, wait: iv[0] - m, opens: hhmm(iv[0]), span: iv[1] - iv[0], close: hhmm(iv[1]) }; }
    return { open: false };
  }
  function hoursSource(s) { // osm, tnYYYY / tyYYYY (city tourism office, year of the record), nYYYY|medium (article), YYYY (netizen post)
    var m = /^(tn|ty|n)?(\d{4})(?:\|(.+))?$/.exec(s.hs || '');
    if (!m) return 'OpenStreetMap';
    if (m[1] === 'n') return m[3] + ' ' + m[2] + ' 年的文章';
    if (m[1]) return (m[1] === 'tn' ? '臺南市' : '桃園市') + '觀光旅遊局 ' + m[2] + ' 年更新的開放資料';
    return m[2] + ' 年的網友文章';
  }
  function todayHours(s) {
    var t = s.h[(new Date().getDay() + 6) % 7];
    return t.length ? t.map(function (iv) { return hhmm(iv[0]) + ' 到 ' + hhmm(iv[1]); }).join('、') : '公休';
  }

  // ---------- the wheel: 今天吃什麼 ----------
  // A round table under a stall bulb. Twelve dishes sit on it; the one that stops under the light is what you eat.
  // Every shop carries a finer type (s.t, set by kinds/fine.py). TYPES is also the order the chips are shown in.
  var TYPES = ['早餐店', '便當', '滷肉飯', '雞肉飯', '飯類', '麵、米粉', '牛肉麵', '拉麵', '水餃湯包', '粥與湯', '小吃', '炸雞滷味', '鵝鴨羊肉', '火鍋', '燒肉串燒', '牛排鐵板',
    '日式', '韓式', '南洋咖哩', '港式', '西式', '中菜熱炒', '海鮮', '素食', '吃到飽', '其他餐廳', '夜市', '咖啡廳', '甜點麵包', '冰與豆花', '飲料', '酒吧'];
  function but(list) { return TYPES.filter(function (t) { return list.indexOf(t) < 0; }); }
  // from-to: when the wheel opens on this meal; it still counts as going on until till.
  // kinds: types that suit the meal. guess: the ones still fair to suggest for it when a shop's hours are unknown.
  var MEALS = [
    { k: 'bf', name: '早餐', from: 300, to: 600, till: 660, at: 480, kinds: ['早餐店', '便當', '滷肉飯', '雞肉飯', '飯類', '麵、米粉', '牛肉麵', '水餃湯包', '粥與湯', '小吃', '鵝鴨羊肉', '南洋咖哩', '西式', '咖啡廳', '甜點麵包'],
      guess: ['早餐店', '滷肉飯', '飯類', '麵、米粉', '水餃湯包', '粥與湯', '小吃'] },
    { k: 'br', name: '早午餐', from: 600, to: 660, till: 840, at: 630, kinds: ['早餐店', '咖啡廳', '西式', '港式', '甜點麵包'], guess: ['早餐店', '咖啡廳', '西式', '港式'] },
    { k: 'lu', name: '午餐', from: 660, to: 840, at: 720, kinds: but(['早餐店', '夜市', '甜點麵包', '冰與豆花', '飲料', '酒吧']), guess: but(['早餐店', '夜市', '甜點麵包', '冰與豆花', '飲料', '酒吧', '燒肉串燒', '炸雞滷味']) },
    { k: 'tea', name: '下午茶', from: 840, to: 1020, at: 900, kinds: ['咖啡廳', '甜點麵包', '冰與豆花', '飲料', '小吃', '炸雞滷味', '港式', '西式'], guess: ['咖啡廳', '甜點麵包', '冰與豆花', '飲料', '小吃'] },
    { k: 'di', name: '晚餐', from: 1020, to: 1260, at: 1110, kinds: but(['早餐店', '咖啡廳', '甜點麵包', '冰與豆花', '飲料', '酒吧']) },
    { k: 'late', name: '宵夜', from: 1260, to: 1740, at: 1320, kinds: but(['咖啡廳', '甜點麵包', '吃到飽']), guess: ['滷肉飯', '麵、米粉', '粥與湯', '小吃', '炸雞滷味', '火鍋', '燒肉串燒', '中菜熱炒', '海鮮', '夜市', '冰與豆花', '酒吧'] }
  ];
  var SLOW = ['火鍋', '燒肉串燒', '牛排鐵板', '吃到飽'];   // needs an hour before closing instead of 40 minutes
  var RANGES = [[1500, '走路就到'], [4000, '騎車可到'], [10000, '遠一點也行']];
  var SEATS = 12, SPIN_MS = 4600;
  // off: types tapped away; seen: shops shown on earlier tables; no: shops turned down; sure: only shops known to be open
  // now: look for shops open now; otherwise at the meal's usual hour
  var wz = { meal: null, now: true, off: {}, pr: {}, more: false, range: 1500, auto: true, sure: false, deck: [], els: [], rot: 0, top: -1, busy: false, pick: null, seen: {}, no: {}, peek: false };
  try { wz.sure = localStorage.getItem('meishi-sure') === '1'; } catch (e) { /* private mode */ }

  function currentMeal() {
    var m = minOf(new Date());
    return MEALS.filter(function (x) { return (m >= x.from && m < x.to) || (x.k === 'late' && m < 300); })[0];
  }
  function going(x) { var m = minOf(new Date()); return x === currentMeal() || (m >= x.from && m < (x.till || x.to)); }
  // Breakfast picked at eleven means "breakfast food, now". Only a meal still to come starts at its own hour.
  function wzMeal(x) {
    var m = minOf(new Date());
    wz.meal = x; wz.now = going(x) || (m >= x.from && m >= 300); wz.off = {}; wz.auto = true; wz.seen = {}; wz.no = {};
  }
  function travel(d) { return d <= 1200 ? { min: Math.max(2, Math.round(d / 75)), how: '步行' } : { min: Math.round(4 + d / 350), how: '騎車' }; }
  // Time is counted from now plus the trip, or from the meal's usual hour when that is what was asked for.
  function later(meal) {
    var t = new Date(); t.setHours(Math.floor(meal.at / 60), meal.at % 60, 0, 0);
    var tomorrow = t.getTime() < Date.now();
    if (tomorrow) t.setDate(t.getDate() + 1);
    return { t: t, label: (tomorrow ? '明天 ' : '今天 ') + hhmm(meal.at) };
  }
  // ok: known to be open when you get there, and long enough to eat. unk: no hours on record, but fair to suggest for the meal.
  function pool(q, range) {
    var t0 = q.now ? new Date() : later(q.meal).t, out = { ok: [], unk: [], types: {}, bands: {} }, budget = q.pr && Object.keys(q.pr).length, tm = minOf(t0), early = tm >= 300 && tm < 780;
    range = range || q.range;
    CITIES.forEach(function (c) {
      c.data.shops.forEach(function (s) {
        // not on the table: no position, may have closed, or the comments so far lean negative
        if (s.x == null || isLow(s) || s.note || s.neg > s.pos) return;
        if (!s.h && !s.g) return;   // neither hours of ours nor a card of Google's: nothing would tell whether it still exists
        var k = s.t;
        if (q.meal.kinds.indexOf(k) < 0) return;
        var d = dist(state.anchor, [s.x, s.y]);
        if (d > range) return;
        var tr = travel(d), hi = hoursAt(s, new Date(t0.getTime() + (q.now ? tr.min * 60000 : 0))), need = SLOW.indexOf(k) >= 0 ? 60 : 40;
        var yes = hi && ((hi.open && hi.left >= need) || (!hi.open && hi.wait != null && hi.wait <= 20 && hi.span >= need));
        if (!yes && (hi || (q.meal.guess || q.meal.kinds).indexOf(k) < 0)) return;
        if (!yes && k === '早餐店' && !early) return;   // hours unknown: breakfast shops are mostly closed by the afternoon
        if (s.pr && !q.off[k]) out.bands[s.pr] = 1;
        if (budget && !q.pr[s.pr]) return;
        out.types[k] = (out.types[k] || 0) + 1;   // counted even when tapped away, so its chip stays
        if (!q.off[k]) (yes ? out.ok : out.unk).push({ s: s, c: c, d: d, tr: tr, hi: hi, k: k });
      });
    });
    // Near a city border a chain is listed in both cities: one plate is enough, the nearer one.
    ['ok', 'unk'].forEach(function (g) {
      out[g] = out[g].filter(function (o) { return !o.s.br || !out[g].some(function (x) { return x !== o && x.s.br && x.s.n === o.s.n && x.d < o.d; }); });
    });
    return out;
  }
  // A table is only worth turning with about ten dishes on it: go as far as it takes to find ten that are surely open, but no
  // further than a ride. When there are not that many, stay close and fill up with shops whose hours are not known.
  function pickRange(q) {
    var p = RANGES.map(function (r) { return pool(q, r[0]); }), ok = p.map(function (x) { return x.ok.length; }), i;
    if (ok[0] >= 10) i = 0; else if (ok[1] >= 10) i = 1;
    else if (q.sure) i = ok[2] > ok[1] ? 2 : ok[1] > ok[0] ? 1 : 0;
    else { i = ok[1] > ok[0] ? 1 : 0; while (i < 2 && ok[i] + p[i].unk.length < 10) i++; }
    return RANGES[i][0];
  }
  // Better-rated and closer shops, and ones with a picture, are a little more likely; no kind of food crowds out the others.
  function wzDraw(from, n) {
    var cand = from.slice(), by = {}, out = [];
    cand.forEach(function (o) { by[o.k] = (by[o.k] || 0) + 1; });
    cand.forEach(function (o) { var v = stars(o.s); o.w = (v != null ? Math.max(0.5, v - 2) : o.s.pos > o.s.neg ? 2 : 1.3) * (1 + 1 / (1 + o.d / 800)) * (o.s.ph ? 1.4 : 1) / Math.sqrt(by[o.k]); });
    while (out.length < n && cand.length) {
      var tot = cand.reduce(function (a, o) { return a + o.w; }, 0), x = Math.random() * tot, i = 0;
      while (i < cand.length - 1 && (x -= cand[i].w) > 0) i++;
      out.push(cand.splice(i, 1)[0]);
    }
    return out;
  }
  function without(list, taken) { return list.filter(function (o) { return !taken.some(function (t) { return t.s === o.s; }); }); }
  function wzCand() {
    var p = wz.pool = pool(wz); function left(l) { return l.filter(function (o) { return !wz.no[o.s.id]; }); }
    var c = { ok: left(p.ok), unk: wz.sure ? [] : left(p.unk) };
    if (!c.ok.length && !c.unk.length && Object.keys(wz.no).length) { wz.no = {}; return wzCand(); }   // all turned down: start over
    return c;
  }
  function wzDeal() {
    var c = wzCand(); function fresh(l) { return l.filter(function (o) { return !wz.seen[o.s.id]; }); }
    var a = wzDraw(fresh(c.ok), SEATS), half = Math.min(SEATS / 2, c.ok.length);
    if (a.length < half) a = a.concat(wzDraw(without(c.ok, a), half - a.length));   // every table keeps some that are surely open
    a = a.concat(wzDraw(without(fresh(c.unk), a), SEATS - a.length));
    if (a.length < SEATS) { wz.seen = {}; a = a.concat(wzDraw(without(c.ok.concat(c.unk), a), SEATS - a.length)); }
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
    wz.deck = wzSpread(a); wz.total = c.ok.length + c.unk.length;
    wzTable();
  }
  // Two plates side by side should not look the same: swap seats while that helps.
  function wzSpread(a) {
    function look(o) { return o.s.ph || o.s.t; }
    function twins() { return a.filter(function (o, i) { return look(o) === look(a[(i + 1) % a.length]); }).length; }
    for (var i = 0, n = twins(); n && i < 120; i++) {
      var p = Math.floor(Math.random() * a.length), q = Math.floor(Math.random() * a.length), t = a[p];
      a[p] = a[q]; a[q] = t;
      var m = twins(); if (m > n) { a[q] = a[p]; a[p] = t; } else n = m;
    }
    return a;
  }
  function wzSwap() {
    if (wz.busy) return;
    wz.deck.forEach(function (o) { wz.seen[o.s.id] = 1; });
    wzDeal(); $('wzCards').scrollLeft = 0;
  }
  // Take one shop off the table and seat another in its place.
  function wzOut(o) {
    var at = wz.deck.indexOf(o), c; if (at < 0) return;
    wz.no[o.s.id] = 1; c = wzCand();
    var next = wzDraw(without(c.ok, wz.deck), 1)[0] || wzDraw(without(c.unk, wz.deck), 1)[0];
    if (next) wz.deck[at] = next; else wz.deck.splice(at, 1);
    if (!wz.deck.length) { wz.no = {}; wzDeal(); return; }
    var x = $('wzCards').scrollLeft; wzTable(); $('wzCards').scrollLeft = x;
  }
  function wzTime(o) { return !o.hi ? '營業時間未知' : o.hi.open ? '營業到 ' + o.hi.close : o.hi.opens + ' 開門'; }

  function wzTable() {
    var box = $('wzPlates'), hub = $('wzHubPics'), n = wz.deck.length;
    box.textContent = ''; hub.textContent = ''; wz.top = -1; wz.peek = false;
    wz.els = wz.deck.map(function (o, i) {
      hub.appendChild(pic(o.s, false, true));
      return box.appendChild(h('button', { type: 'button', class: o.hi ? 'plate' : 'plate q', 'aria-label': o.s.n + '，' + kindOf(o.s) + '，' + wzTime(o), on: { click: function () { wzPeek(i); } } }, [pic(o.s, false, true), h('b', { text: o.s.n })]));
    });
    $('wzStage').hidden = $('wzNow').hidden = $('wzGo').hidden = false; $('wzStage').classList.remove('pics', 'lit');
    $('wzGo').disabled = $('wzHub').disabled = !n;
    if (n) wz.rot = -Math.round(-wz.rot / (360 / n)) * (360 / n);   // settle on a plate
    wzPlace(); wzNote(); wzCards();
  }
  function wzPlace() {
    var n = wz.els.length, step = 2 * Math.PI / Math.max(n, 1), R = $('wzStage').offsetWidth * 0.374, best = -1, bd = 9;
    wz.els.forEach(function (el, i) {
      var a = wz.rot * Math.PI / 180 + i * step, d = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))), near = Math.max(0, 1 - d / step);
      if (d < bd) { bd = d; best = i; }
      el.style.transform = 'translate3d(' + (R * Math.sin(a)).toFixed(1) + 'px,' + (-R * Math.cos(a)).toFixed(1) + 'px,0) scale(' + (1 + 0.28 * near).toFixed(3) + ')';
      el.style.zIndex = near > 0 ? 3 : 1;
      el.lastChild.style.opacity = n > 7 && d > step / 2 ? Math.min(1, Math.max(0, d / step - 1)).toFixed(2) : 1;   // names beside the light make room for the lit one
    });
    if (best === wz.top) return;
    if (wz.top >= 0 && wz.els[wz.top]) { wz.els[wz.top].classList.remove('lit'); $('wzHubPics').children[wz.top].classList.remove('on'); }
    wz.top = best;
    if (best >= 0) { wz.els[best].classList.add('lit'); $('wzHubPics').children[best].classList.add('on'); if (wz.busy) wzName(wz.deck[best]); }
  }
  function wzName(o, full) {
    var p = $('wzNow'); p.textContent = '';
    p.appendChild(h('b', { text: o.s.n }));
    p.appendChild(h('span', { text: full ? [kindOf(o.s), fmtDist(o.d), wzTime(o)].join('・') : kindOf(o.s) }));
  }
  function wzNote() {
    var p = $('wzNow'), n = wz.deck.length, sure = wz.deck.filter(function (o) { return o.hi; }).length, when = wz.now ? '現在' : later(wz.meal).label + ' ';
    p.textContent = '';
    if (!n) {
      p.appendChild(h('b', { text: '這個條件沒有店' }));
      p.appendChild(h('button', { type: 'button', class: 'link', text: '放寬條件', on: { click: wzWiden } }));
      return;
    }
    p.appendChild(h('span', { text: n === 1 ? '桌上只有 1 家，' + (sure ? '確定' + when + '有開' : '還沒有營業時間資料') : sure === n ? '桌上 ' + n + ' 家都確定' + when + '有開' : sure ? '桌上 ' + n + ' 家，' + sure + ' 家確定' + when + '有開' : '桌上 ' + n + ' 家都還沒有營業時間資料' }));
    if (n < 10 && (wz.sure || wz.range < 10000 || Object.keys(wz.off).length || Object.keys(wz.pr).length)) p.appendChild(h('span', null, ['選擇有點少，', h('button', { type: 'button', class: 'link', text: '多加幾家', on: { click: wzWiden } })]));
    else p.appendChild(h('span', { text: sure === n ? '點盤子可以先看是什麼' : '有「?」的轉到要先查一下，點盤子可以先看' }));
  }
  function wzWiden() {
    if (wz.busy) return;
    if (wz.sure) wzSure(false); else if (wz.range < 10000) { wz.auto = false; wz.range = RANGES[wz.range < 4000 ? 1 : 2][0]; } else if (Object.keys(wz.off).length) wz.off = {}; else wz.pr = {};
    wz.seen = {}; wzRender();
  }
  function wzSure(on) { wz.sure = on; try { localStorage.setItem('meishi-sure', on ? '1' : '0'); } catch (e) { /* private mode */ } }
  function wzCards() {
    var box = $('wzCards'); box.textContent = '';
    $('wzDeck').textContent = '桌上的 ' + wz.deck.length + ' 家'; $('wzSwap').hidden = wz.total <= wz.deck.length; $('wzDeck').parentNode.hidden = !wz.deck.length;
    wz.deck.forEach(function (o) {
      box.appendChild(h('li', null, [
        h('button', { type: 'button', class: 'open-shop', 'aria-label': '看 ' + o.s.n, on: { click: function () { wzShop(o); } } }, [pic(o.s), h('strong', { text: o.s.n }), h('small', { text: kindOf(o.s) }), o.s.pr ? h('small', { text: price(o.s) }) : null, h('small', { text: fmtDist(o.d) + '・' + o.tr.how + ' ' + o.tr.min + ' 分' }), h('small', { class: o.hi ? 'open' : 'ask', text: wzTime(o) })]),
        h('button', { type: 'button', class: 'round x', 'aria-label': '不要 ' + o.s.n, on: { click: function () { if (!wz.busy) wzOut(o); } } }, [icon('x')])
      ]));
    });
  }
  // A plate that is tapped comes round to the light and says what it is.
  function wzPeek(i) {
    if (wz.busy) return;
    var step = 360 / wz.deck.length, from = wz.rot, d = (((-i * step - from) % 360) + 540) % 360 - 180;
    wzTurn(from, from + d, still() ? 0 : 420, function (p) { return 1 - Math.pow(1 - p, 3); }, function () { wzName(wz.deck[i], true); });
    wzName(wz.deck[i], true);
  }
  function wzTurn(from, to, ms, ease, done) {
    var t0 = null, id = wz.turn = {};
    function tick(t) {
      if (wz.turn !== id) return;   // a newer turn took over
      if (t0 == null) t0 = t;
      var p = ms ? Math.min(1, (t - t0) / ms) : 1;
      wz.rot = from + (to - from) * ease(p); wzPlace();
      if (p < 1) requestAnimationFrame(tick); else { wz.rot = to % 360; wzPlace(); done(); }
    }
    requestAnimationFrame(tick);
  }
  function wzSpin(left) {
    var n = wz.deck.length; if (wz.busy || !n) return;
    left = left === true;
    // A shop known to be open is twice as likely to be served as one whose hours nobody knows.
    var w = wz.deck.map(function (o) { return o.hi ? 1 : 0.5; }), x = Math.random() * w.reduce(function (a, b) { return a + b; }, 0), i = 0;
    while (i < n - 1 && (x -= w[i]) > 0) i++;
    wz.busy = true; $('wzBox').parentNode.classList.add('busy'); $('wzStage').classList.add('pics'); $('wzStage').classList.remove('lit');
    $('wzNow').setAttribute('aria-live', 'off'); $('wzGo').disabled = $('wzHub').disabled = true; $('wzGo').textContent = '轉轉轉…';
    if ($('wheel').scrollTop > 60) $('wheel').scrollTop = 0;
    if (wz.deck[i].s.ph) new Image().src = 'p/' + wz.deck[i].s.ph + '.l.webp';   // have the big picture ready when it stops
    var from = wz.rot, to = -i * (360 / n); to += left ? Math.floor((from - to) / 360 - 5) * 360 : Math.ceil((from - to) / 360 + 5) * 360;   // five full turns or more
    wzTurn(from, to, still() ? 0 : SPIN_MS, function (p) { return 1 - Math.pow(1 - p, 3.3); }, function () {
      $('wzStage').classList.add('lit'); if (navigator.vibrate) { try { navigator.vibrate(30); } catch (e) { /* not allowed */ } }
      setTimeout(function () { wz.busy = false; $('wheel').classList.remove('busy'); $('wzGo').disabled = $('wzHub').disabled = false; $('wzGo').textContent = '轉一下'; $('wzNow').setAttribute('aria-live', 'polite'); wzShow(wz.deck[i]); }, still() ? 200 : 750);
    });
  }
  // The table can be turned by hand: a slow drag moves it along, a flick spins it.
  function wzHand() {
    var st = $('wzStage'), on = null;
    function angle(e) { var r = st.getBoundingClientRect(); return Math.atan2(e.clientX - r.left - r.width / 2, r.bottom - r.width / 2 - e.clientY) * 180 / Math.PI; }
    function turn(a, b) { return ((b - a) % 360 + 540) % 360 - 180; }
    st.addEventListener('pointerdown', function (e) { if (!wz.busy && wz.deck.length > 1) on = { a: angle(e), t: e.timeStamp, x: e.clientX, y: e.clientY, go: false, v: 0 }; });
    st.addEventListener('pointermove', function (e) {
      if (!on || wz.busy) return;
      if (!on.go) { if (Math.hypot(e.clientX - on.x, e.clientY - on.y) < 9) return; on.go = true; on.a = angle(e); on.t = e.timeStamp; wz.turn = null; try { st.setPointerCapture(e.pointerId); } catch (x) { /* fine without */ } return; }
      var a = angle(e), d = turn(on.a, a), dt = Math.max(1, e.timeStamp - on.t);
      on.v = on.v * 0.6 + d / dt * 0.4; on.a = a; on.t = e.timeStamp; wz.rot += d; wzPlace();
    });
    function end(e) {
      if (!on) return; var o = on; on = null; if (!o.go) return;
      st.dataset.drag = '1'; setTimeout(function () { delete st.dataset.drag; }, 80);   // this was no tap on a plate
      if (e.type === 'pointerup' && Math.abs(o.v) > 0.22 && e.timeStamp - o.t < 120) wzSpin(o.v < 0); else wzPeek(wz.top);
    }
    st.addEventListener('pointerup', end); st.addEventListener('pointercancel', end);
    st.addEventListener('click', function (e) { if (st.dataset.drag) { e.stopPropagation(); e.preventDefault(); } }, true);
  }
  // One comment that says something about the food, for the result card.
  function bestQuote(s) {
    var q = s.m.filter(function (m) { return m.s === 1 && m.q && m.q.length > 6; });
    return q.sort(function (a, b) { return (b.l - a.l) || (Math.abs(a.q.length - 26) - Math.abs(b.q.length - 26)); })[0] || null;
  }
  function wzShow(o) {
    wz.pick = o;
    var s = o.s, box = $('wzResult'), q = bestQuote(s), score = scoreLine(s), list = h('ul', { class: 'facts' });
    function fact(e, kids) { list.appendChild(h('li', null, [h('span', { 'aria-hidden': 'true', text: e }), h('div', null, kids)])); }
    box.textContent = '';
    box.appendChild(h('div', { class: 'dish' }, [pic(s, true, true), caption(s), h('div', { class: 'dish-t' }, [h('p', { class: 'kick', text: '就吃這家' }), h('h3', { text: s.n }), h('p', { text: [kindOf(s), s.d].filter(Boolean).join('・') })])]));
    var real = h('div', { class: 'gcard' }); box.appendChild(real);
    fact(o.tr.how === '步行' ? '🚶' : '🛵', [o.tr.how + '約 ' + o.tr.min + ' 分，' + (s.p === 'approx' ? '約 ' : '') + fmtDist(o.d)]);
    if (!o.hi) fact('🕐', [h('span', { class: 'ask nohrs', text: '還沒有這家的營業時間，出發前先看一下 Google 地圖。' }), h('span', { class: 'ghrs', text: '現在有沒有開，看上面 Google 的營業時間。那裡沒有寫時間的話，先點開 Google 地圖確認。' })]);
    else fact('🕐', [(o.hi.open ? (wz.now ? '到的時候有開，' : later(wz.meal).label + ' 有開，') + '營業到 ' + o.hi.close : o.hi.opens + ' 開門，營業到 ' + o.hi.close), h('small', { text: '來自 ' + hoursSource(s) + '，可能已變動' })]);
    if (s.mv) fact('📦', [s.mv]);
    if (s.pr) fact('💰', ['每人' + price(s) + '（估計）']);
    if (score.length) fact('⭐', [h('div', { class: 'score' }, score)]);
    if (s.top) fact('💬', ['大家常提到 ' + s.top.slice(0, 3).map(function (t) { return t[0]; }).join('、')]);
    box.appendChild(list);
    if (q) box.appendChild(h('div', { class: 'say' }, [q.q, h('small', { text: (q.u || '網友') + '・' + o.c.data.articles[q.a].pf + (q.l ? '・自稱在地人' : '') })]));
    else if (!s.m.length) box.appendChild(h('div', { class: 'say' }, ['網友推薦的口袋名單，還沒有收集到評論。']));
    box.appendChild(h('div', { class: 'wz-acts' }, [
      h('a', { class: 'primary', href: gmap(s, o.c, !!o.hi), 'data-go': o.hi ? null : gmap(s, o.c, true), target: '_blank', rel: 'noopener', text: o.hi ? '帶我去' : '先看 Google 地圖' }),
      h('button', { type: 'button', class: 'plain', text: '看評論', on: { click: function () { wzShop(o); } } }),
      h('button', { type: 'button', class: 'plain', text: '再轉一次', on: { click: function () { wzBack(); wzOut(o); wzSpin(); } } })
    ]));
    box.appendChild(h('p', { style: 'text-align:center;margin-top:16px' }, [h('button', { type: 'button', class: 'link', text: '回到圓桌換條件', on: { click: function () { wzBack(); wzNote(); } } })]));
    $('wzTop').hidden = $('wzMore').hidden = true; box.hidden = false; $('wheel').scrollTop = 0;
    box.classList.remove('real'); googleCard(s, box, real);
  }
  function wzBack() { $('wzResult').hidden = true; $('wzTop').hidden = $('wzMore').hidden = false; $('wzStage').classList.remove('pics', 'lit'); $('wheel').scrollTop = 0; wzPlace(); }
  // The shop page opens over the wheel; going back returns to the table or the result as it was.
  function wzShop(o) {
    var y = $('wheel').scrollTop;
    if (o.c !== state.city) setCity(o.c.key, true);
    $('wheel').hidden = true;
    state.scroll = $('listView').scrollTop; var was = state.sheet;
    openDetail(o.s.id); setSheet('big');
    if (map && o.s.x != null) setTimeout(function () { if (map) map.jumpTo({ center: [o.s.x, o.s.y], zoom: 15.4 }); }, 80);
    open(function () {
      closeDetail(was); $('wheel').hidden = false; $('wheel').scrollTop = y;
      var host = $('wzResult').querySelector('.gcard'); if (host && wz.pick === o && !host.firstChild) googleCard(o.s, $('wzResult'), host);   // the shop page had borrowed the card
    });
  }

  function wzRender() {
    var mb = $('wzMeals'); mb.textContent = '';
    MEALS.forEach(function (m) {
      mb.appendChild(h('button', { type: 'button', 'aria-pressed': m === wz.meal ? 'true' : 'false', on: { click: function () { wzMeal(m); wzRender(); } } }, [m.name, going(m) ? h('small', { text: '現在' }) : null]));
    });
    var on = mb.querySelector('[aria-pressed="true"]');   // keep the chosen meal in sight on narrow screens
    if (on) mb.scrollLeft = Math.max(0, on.offsetLeft - (mb.clientWidth - on.offsetWidth) / 2);
    var tb = $('wzTime'); tb.textContent = ''; tb.hidden = going(wz.meal);
    [[true, '現在就吃'], [false, later(wz.meal).label + ' 吃']].forEach(function (o) {
      tb.appendChild(h('button', { type: 'button', 'aria-pressed': o[0] === wz.now ? 'true' : 'false', on: { click: function () { wz.now = o[0]; wz.auto = true; wz.seen = {}; wz.no = {}; wzRender(); } } }, [o[1]]));
    });
    if (wz.auto) wz.range = pickRange(wz);
    $('wzAll').hidden = !Object.keys(wz.off).length;
    var rb = $('wzRange'); rb.textContent = '';
    RANGES.forEach(function (r) {
      rb.appendChild(h('button', { type: 'button', 'aria-pressed': r[0] === wz.range ? 'true' : 'false', on: { click: function () { wz.range = r[0]; wz.auto = false; wz.seen = {}; wzRender(); } } }, [r[1]]));
    });
    wzDeal(); wzPrice(); wzChips();
    $('wzSure').checked = wz.sure;
    $('wzSureNote').textContent = '附近確定有開的有 ' + wz.pool.ok.length + ' 家，另有 ' + wz.pool.unk.length + ' 家沒有營業時間資料';
  }
  // Only types with a shop in range get a chip. Folded, they take two rows; 更多 opens the full list.
  // Budget per person: nothing chosen means any price, and several bands can be chosen together.
  function wzPrice() {
    var box = $('wzPrice'), x = box.scrollLeft, any = !Object.keys(wz.pr).length; box.textContent = '';
    function chip(text, on, fn) { box.appendChild(h('button', { type: 'button', 'aria-pressed': on ? 'true' : 'false', text: text, on: { click: function () { if (wz.busy) return; fn(); wz.auto = true; wz.seen = {}; wzRender(); } } })); }
    chip('不限', any, function () { wz.pr = {}; });
    BANDS.forEach(function (b, i) { if (i && (wz.pool.bands[i] || wz.pr[i])) chip(b, !!wz.pr[i], function () { if (wz.pr[i]) delete wz.pr[i]; else wz.pr[i] = 1; }); });
    box.scrollLeft = x;
  }
  function wzChips() {
    var kb = $('wzKinds'), types = wz.pool.types, list = TYPES.filter(function (t) { return types[t]; });
    kb.textContent = ''; $('wzLab').hidden = !list.length;
    var btns = list.map(function (k) {
      var hold = null, held = false;
      function stop() { clearTimeout(hold); }
      return kb.appendChild(h('button', { type: 'button', 'aria-pressed': wz.off[k] ? 'false' : 'true', on: {
        click: function () { if (held) { held = false; return; } if (wz.off[k]) delete wz.off[k]; else wz.off[k] = 1; wz.seen = {}; wzRender(); },
        // press and hold: only this kind
        pointerdown: function () { held = false; stop(); hold = setTimeout(function () { held = true; wz.off = {}; TYPES.forEach(function (x) { if (x !== k) wz.off[x] = 1; }); wz.seen = {}; wzRender(); }, 480); },
        pointerup: stop, pointerleave: stop, pointercancel: stop, contextmenu: function (e) { e.preventDefault(); }
      } }, [h('i', { text: EMO[k] }), k === '其他餐廳' ? '餐廳' : k]));
    });
    if (btns.length < 2) return;
    var more = kb.appendChild(h('button', { type: 'button', class: 'more', 'aria-expanded': wz.more ? 'true' : 'false', on: { click: function () { wz.more = !wz.more; wzChips(); } } }, [wz.more ? '收起' : '更多']));
    var tall = btns[0].offsetHeight, hid = 0;
    function fits(el) { return el.offsetTop - kb.offsetTop < tall * 1.8; }   // in the first two rows
    if (fits(btns[btns.length - 1])) { more.remove(); return; }
    if (wz.more) return;
    // The first to fold are the types with the fewest shops; the ones you singled out (tapped away, or the only ones left) stay.
    var offN = list.filter(function (t) { return wz.off[t]; }).length, few = offN * 2 <= list.length;
    var order = list.map(function (t, i) { return { i: i, r: types[t] + (!!wz.off[t] === few && offN ? 1e6 : 0) }; }).sort(function (x, y) { return x.r - y.r; });
    while (hid < order.length - 1 && !fits(more)) { btns[order[hid].i].hidden = true; hid++; more.textContent = '更多 ' + hid + ' 種'; }
  }
  function wzOpen() {
    wzMeal(currentMeal()); wz.more = false; wz.busy = false; $('wheel').classList.remove('busy'); $('wzGo').textContent = '轉一下';
    $('wheel').hidden = false; $('wzResult').hidden = true; $('wzTop').hidden = $('wzMore').hidden = false; $('wheel').scrollTop = 0;   // shown first: the chips are folded by measuring them
    wzRender();
    open(function () { wz.turn = null; wz.busy = false; $('wheel').hidden = true; });
    $('wzGo').focus({ preventScroll: true });
  }

  // An app on the home screen is resumed rather than reloaded, and the host lets phones keep old files for a while.
  // So after a long time in the background, ask for the current release number and reload when it has changed.
  function checkUpdate() {
    fetch('version.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !j.v || j.v === VER) return;
      if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) navigator.serviceWorker.getRegistration().then(function (reg) { if (reg) reg.update(); }).catch(function () { /* not available */ });
      if (!layers.length) location.reload();
    }).catch(function () { /* offline: keep what is on screen */ });
  }

  // ---------- install as an app ----------
  var installEvt = null;
  function standalone() { return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; }
  function isIOS() { return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  function renderInstall() {
    var b = $('installBox'); b.textContent = '';
    b.hidden = standalone(); if (b.hidden) return;
    b.appendChild(h('h3', { text: '裝成 App' }));
    if (installEvt) {
      b.appendChild(h('p', { text: '裝到手機桌面，之後點圖示就能全螢幕打開。' }));
      b.appendChild(h('button', { type: 'button', class: 'primary', text: '安裝巷口轉轉', on: { click: function () { var e = installEvt; installEvt = null; e.prompt(); if (e.userChoice) e.userChoice.then(renderInstall, renderInstall); } } }));
    } else if (isIOS()) {
      b.appendChild(h('p', { text: 'iPhone 請用 Safari 打開這個網站，按下方的分享鍵，往下找到「加入主畫面」，再按「新增」。桌面就會多一個巷口轉轉的圖示。之前裝過「美食指南」的，把舊圖示刪掉重新加一次，名字和圖示才會換新。' }));
    } else {
      b.appendChild(h('p', { text: '請用 Chrome 打開，在右上角選單選「安裝應用程式」或「加到主畫面」。' }));
    }
  }
  function openAbout() {
    if (!$('about').hidden) return;
    renderAbout(); renderInstall(); $('about').hidden = false; $('about').firstElementChild.scrollTop = 0;
    open(function () { $('about').hidden = true; });
  }
  function installTip() {
    if (standalone()) return;
    var seen = 0; try { seen = +localStorage.getItem('meishi-tip') || 0; } catch (e) { /* storage may be unavailable */ }
    if (seen >= 3) return;
    try { localStorage.setItem('meishi-tip', String(seen + 1)); } catch (e) { /* storage may be unavailable */ }
    var tip = h('div', { class: 'tip', id: 'installTip' }, [
      h('span', { text: '加到主畫面，就能像 App 一樣打開。' }),
      h('button', { type: 'button', class: 'link', text: '怎麼裝', on: { click: openAbout } }),
      h('button', { type: 'button', class: 'x', 'aria-label': '不再提示', text: '✕', on: { click: function () { tip.remove(); try { localStorage.setItem('meishi-tip', '9'); } catch (e) { /* storage may be unavailable */ } } } })
    ]);
    $('listView').appendChild(tip);
  }

  // ---------- sheet + about ----------
  function setSheet(v) {
    state.sheet = v;
    document.body.classList.toggle('sheet-big', v === 'big');
    document.body.classList.toggle('sheet-small', v === 'small');
  }
  function renderAbout() {
    var shops = 0, arts = 0, posts = 0, com = 0, hrs = 0, pf = {}, b = $('aboutBody');
    if (b.firstChild) return;
    state.data.cities.forEach(function (c) { shops += c.shops.length; c.shops.forEach(function (s) { com += s.m.length; if (s.h) hrs++; }); c.articles.forEach(function (a) { if (a.via === POST) posts++; else { arts++; pf[a.pf] = (pf[a.pf] || 0) + 1; } }); });
    var pfs = Object.keys(pf).sort(function (x, y) { return pf[y] - pf[x]; }).map(function (k) { return k + ' ' + pf[k] + ' 篇'; }).join('、');
    function sec(t, ps) { b.appendChild(h('h3', { text: t })); ps.forEach(function (p) { b.appendChild(typeof p === 'string' ? h('p', { text: p }) : p); }); }
    sec('資料怎麼來的', ['目前有六都 ' + shops + ' 家店、' + com + ' 則網友留言。留言來自 ' + arts + ' 篇新聞報導轉述的討論（' + pfs + '），以及 ' + posts + ' 篇網友自己寫的分享文。',
      '收的是網友和小型美食帳號自己吃過的推薦，不收業配、網美打卡文，也不收媒體自己挑的名單。這裡讀的是報導對討論串的轉述，不是 PTT、Dcard、Threads 的原始留言，所以每家店的則數偏少。引言是摘錄，可能和原文略有出入，請點出處查看。',
      '多數討論在 2015 到 2026 年之間，店家可能已經搬遷或歇業。']);
    sec('星等怎麼算', ['網友留言多半沒有打星，所以依內容分：推薦、好吃算高分（4 到 5 分），不推、普通、還好算低分（3 分以下）。有褒有貶的不計分。',
      '高分算 5 分、低分算 1 分，再加上 2 票 3 分取平均。不到 ' + ENOUGH + ' 則評論不給星等。滿 ' + ENOUGH + ' 則而且低分比高分多的店預設不顯示，在評價選單選「低分店」可以看到。這不是 Google 的評分。',
      '地圖上黃色外框是網友推薦的店，紅色外框是低分較多的店，灰色外框是還沒有評論的店。']);
    sec('圓桌怎麼轉', ['先放確定來得及吃的店：你到的時候還開著至少 40 分鐘，火鍋、燒肉、牛排和吃到飽算 60 分鐘。不到 12 家時，用附近沒有營業時間資料的店補滿，盤子上會有「?」，被轉到的機會也只有一半。',
      '目前 ' + hrs + ' 家有營業時間，來自 OpenStreetMap、臺南市與桃園市觀光旅遊局的開放資料、近年報導和少數網友文章，可能已變動。']);
    sec('價位怎麼來的', ['每人價位是依餐點種類和公開報導估的大概範圍，不是店家公告的價格，也不是 Google 的資料。看不出賣什麼的店沒有價位，選了預算就不會出現。']);
    sec('地圖位置', ['用店名比對 Overture Maps 與 OpenStreetMap 的公開資料，再用財政部財政資訊中心的「全國營業(稅籍)登記資料集」核對地址（依政府資料開放授權條款第 1 版使用）。只知道在哪個市場或夜市的標為大概位置，對不到的只列在清單。',
      '留言提到連鎖店時，多半沒說是哪一家分店，所以地圖、清單和圓桌都顯示離你最近的那一家。']);
    if (GKEY) sec('Google 的資料', [h('p', null, ['店家的實拍照片、Google 星等、評論總數、評論總結、價位，還有我們沒有查到的營業時間，由 Google 地圖提供，點開店家時才向 Google 讀取，這裡不儲存。使用時適用 ', h('a', { href: 'https://maps.google.com/help/terms_maps/', target: '_blank', rel: 'noopener', text: 'Google 地圖服務條款' }), ' 和 ', h('a', { href: 'https://policies.google.com/privacy?hl=zh-TW', target: '_blank', rel: 'noopener', text: 'Google 隱私權政策' }), '。'])]);
    var ul = h('ul'), det = h('details', { class: 'credits' }, [h('summary', { text: '照片出處' }), ul]);
    sec('照片', ['照片是同類餐點的示意圖，不是那家店的實拍。它們是 Flickr 攝影者用創用 CC 授權分享的作品，這裡都裁切、縮小過，並沿用原本的授權。對不到餐點的店用圖示代替。店名字體改自昭源環方（Chiron GoRound TC，SIL Open Font License 1.1）。', det]);
    det.addEventListener('toggle', function () {
      if (!det.open || ul.firstChild) return;
      loadCredits().then(function (c) { Object.keys(c).forEach(function (k) { var p = c[k]; ul.appendChild(h('li', null, [h('a', { href: p[1], target: '_blank', rel: 'noopener', text: p[2] || '照片' }), '，' + p[0] + '，', h('a', { href: p[4], target: '_blank', rel: 'noopener', text: p[3] })])); }); });
    });
  }

  // ---------- boot ----------
  function boot(data) {
    state.data = data;
    // An earlier version kept a private list in the browser; it is no longer used, so clear it and drop the old link's key.
    try { localStorage.removeItem('meishi-mine-v1'); } catch (e) { /* storage may be unavailable */ }
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* not allowed */ }
    CITIES.forEach(function (c) {
      c.data = data.cities.filter(function (d) { return d.key === c.key; })[0];
      $('citySel').appendChild(h('option', { value: c.key, text: c.name }));
    });
    var sv = saved();
    var key = CITIES.some(function (c) { return c.key === sv.city; }) ? sv.city : 'taipei';
    var c0 = CITIES.filter(function (c) { return c.key === key; })[0];
    var okAnchor = sv.anchor && sv.anchor.length === 2 && isFinite(sv.anchor[0]) && isFinite(sv.anchor[1]) && sv.label;
    state.anchor = okAnchor ? sv.anchor : [c0.lm[0][1], c0.lm[0][2]];
    state.anchorLabel = okAnchor ? sv.label : c0.lm[0][0];
    state.city = c0;
    initMap();
    setCity(key, true);

    $('citySel').addEventListener('change', function () { setCity($('citySel').value, false); });
    $('landmark').addEventListener('change', function () {
      var v = $('landmark').value;
      if (v === 'gps') { locate(true); return; }
      if (v === 'custom') { if (map) { var c = map.getCenter(); setAnchor([c.lng, c.lat], '自訂位置', false); } return; }
      var l = state.city.lm[+v]; setAnchor([l[1], l[2]], l[0], true);
    });
    $('hereBtn').addEventListener('click', function () { var c = map.getCenter(); state.sort = 'dist'; setAnchor([c.lng, c.lat], '自訂位置', false); if (!$('detailView').hidden) back(); $('listView').scrollTop = 0; });
    $('rateSel').addEventListener('change', function () { state.rate = $('rateSel').value; refilter(); });
    $('priceSel').addEventListener('change', function () { state.price = +$('priceSel').value; refilter(); });
    $('sortSel').addEventListener('change', function () { state.sort = $('sortSel').value; state.shown = PAGE; renderList(); });
    $('grip').addEventListener('click', function () { setSheet(state.sheet === 'mid' ? 'big' : state.sheet === 'big' ? 'small' : 'mid'); });
    dragSheet();
    $('aboutBtn').addEventListener('click', openAbout);
    $('aboutClose').addEventListener('click', back);
    $('about').addEventListener('click', function (e) { if (e.target === $('about')) back(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !wz.busy) back(); });
    $('wheelBtn').addEventListener('click', wzOpen); $('hero').addEventListener('click', wzOpen);
    $('wheelClose').addEventListener('click', back);
    $('wzGo').addEventListener('click', wzSpin); $('wzHub').addEventListener('click', wzSpin);
    wzHand();
    $('wzAll').addEventListener('click', function () { wz.off = {}; wz.seen = {}; wzRender(); });
    $('wzSwap').addEventListener('click', wzSwap);
    $('wzSure').addEventListener('change', function () { wzSure($('wzSure').checked); wz.seen = {}; wz.auto = true; wzRender(); });
    window.addEventListener('resize', function () { if (!$('wheel').hidden && !wz.busy) wzPlace(); });
    // The button in the header steps in when the card above the list is out of sight.
    if (window.IntersectionObserver) new IntersectionObserver(function (es) { $('wheelBtn').classList.toggle('rest', es[es.length - 1].isIntersecting); }, { threshold: 0.4 }).observe($('hero'));
    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-color-scheme: dark)');
      if (mq.addEventListener) mq.addEventListener('change', function () { if (!map) return; var c = map.getCenter(), z = map.getZoom(); map.remove(); map = null; loadedTiles = {}; mapReady = false; initMap(); if (map) { map.jumpTo({ center: c, zoom: z }); if (state.sel) map.once('load', function () { setSel(state.sel); }); } });
    }
    installTip();
    window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); installEvt = e; renderInstall(); });
    window.addEventListener('appinstalled', function () { installEvt = null; renderInstall(); var t = $('installTip'); if (t) t.remove(); });
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () { /* the site still works without it */ });
    var hiddenAt = 0;
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { hiddenAt = Date.now(); return; }
      if (VER && hiddenAt && Date.now() - hiddenAt > 10 * 60000) checkUpdate();
      if (gps.ok && state.anchorLabel === GPS_LABEL && Date.now() - gps.last > 120000 && !layers.length) locate(false);
    });
    if (gpsAvailable()) {
      $('gpsBtn').hidden = false;
      $('gpsBtn').addEventListener('click', function () { locate(true); });
      locate(false);   // ask right away, so the first screen is already "what is near me"
    }
  }
  // The handle can be dragged as well as tapped.
  function dragSheet() {
    var g = $('grip'), y0 = null, moved = 0;
    g.addEventListener('pointerdown', function (e) { y0 = e.clientY; moved = 0; try { g.setPointerCapture(e.pointerId); } catch (x) { /* fine without */ } });
    g.addEventListener('pointermove', function (e) { if (y0 != null) moved = e.clientY - y0; });
    g.addEventListener('pointerup', function () {
      if (y0 == null) return; y0 = null;
      if (Math.abs(moved) < 24) return;
      var o = ['small', 'mid', 'big'], i = o.indexOf(state.sheet) + (moved < 0 ? 1 : -1);
      setSheet(o[Math.max(0, Math.min(2, i))]); g.dataset.drag = '1'; setTimeout(function () { delete g.dataset.drag; }, 60);
    });
    g.addEventListener('click', function (e) { if (g.dataset.drag) { e.stopImmediatePropagation(); } }, true);
  }

  // ---------- GPS ----------
  function gpsAvailable() { return !!navigator.geolocation; }
  function toast(text, ms) {
    var t = $('toast');
    if (!t) { t = h('div', { id: 'toast', class: 'toast', role: 'status' }); $('mapWrap').appendChild(t); }
    t.textContent = text; t.hidden = false;
    clearTimeout(toast.timer); toast.timer = setTimeout(function () { t.hidden = true; }, ms || 6000);
  }
  // The city whose landmarks or pinned shops are closest to a position.
  function nearestCity(ll) {
    var best = null, bd = 1e12;
    CITIES.forEach(function (c) {
      c.lm.forEach(function (l) { var d = dist(ll, [l[1], l[2]]); if (d < bd) { bd = d; best = c; } });
      c.data.shops.forEach(function (s) { if (s.x != null) { var d = dist(ll, [s.x, s.y]); if (d < bd) { bd = d; best = c; } } });
    });
    return { city: best, d: bd };
  }
  function locate(manual) {
    if (gps.busy || !gpsAvailable()) return;
    gps.busy = true; $('gpsBtn').classList.add('busy');
    function done() { gps.busy = false; $('gpsBtn').classList.remove('busy'); }
    navigator.geolocation.getCurrentPosition(function (p) {
      done(); gps.ok = true; gps.last = Date.now();
      var ll = [p.coords.longitude, p.coords.latitude], n = nearestCity(ll);
      if (!n.city || n.d > 30000) {
        toast('你現在的位置不在六都的資料範圍內，先顯示' + state.city.name + '。');
        setAnchor(state.anchor, state.anchorLabel === GPS_LABEL ? '自訂位置' : state.anchorLabel, false);
        return;
      }
      if (n.city.key !== state.city.key) { state.anchor = ll; state.anchorLabel = GPS_LABEL; setCity(n.city.key, true); }
      if (state.sort !== 'dist') state.sort = 'dist';
      setAnchor(ll, GPS_LABEL, true);
      if (p.coords.accuracy > 300) toast('定位誤差約 ' + Math.round(p.coords.accuracy / 50) * 50 + ' 公尺，可以拖曳藍色圓點修正。', 5000);
    }, function (err) {
      done();
      setAnchor(state.anchor, state.anchorLabel === GPS_LABEL ? '自訂位置' : state.anchorLabel, false);
      if (err && err.code === 1) { if (manual) toast('沒有拿到定位權限。請到 iPhone 的「設定 > 隱私權與安全性 > 定位服務」確認瀏覽器可以使用位置，再按一次。', 9000); }
      else toast('暫時抓不到位置，請稍後再按一次定位鍵。');
    }, { enableHighAccuracy: true, timeout: 12000, maximumAge: manual ? 0 : 30000 });
  }

  fetch('shops.json' + (VER ? '?v=' + VER : '')).then(function (r) { if (!r.ok) throw new Error('data ' + r.status); return r.json(); }).then(boot).catch(function (e) {
    $('mapMsg').textContent = '資料沒有載入成功，請重新整理頁面'; console.error(e);
    $('list').appendChild(h('li', { class: 'empty', text: '資料沒有載入成功（' + e.message + '）' }));
  });
})();
