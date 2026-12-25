/* 美食指南：在地人推薦地圖。資料在 shops.json，底圖在 tiles/*.json（PMTiles 向量圖磚以 base64 存放，載入記憶體後由 MapLibre 繪製）。 */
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
  var CATS = ['全部', '飯類', '麵食', '湯與羹', '小吃', '早餐', '火鍋燒肉', '餐廳', '甜點飲料', '夜市'];
  // Comment filters: what the collected comments say about a shop.
  var RATES = [['all', '全部'], ['s4', '4 星以上'], ['has', '有評論'], ['neg', '有低分評論'], ['low', '低分店']];
  var POST = '網友分享文'; // an ordinary user's own post, as opposed to a news report relaying a thread
  var PAGE = 80, ENOUGH = 5; // fewer comments than ENOUGH give no stars and no verdict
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

  var state = { data: null, city: null, cat: '全部', rate: 'all', shown: PAGE, sort: 'dist', anchor: null, anchorLabel: '', sel: null, sheet: 'mid' };
  var map = null, meMarker = null, protocol = null, loadedTiles = {}, mapReady = false;
  // SITE: served as an ordinary website (not embedded), where binary files and GPS are available.
  var SITE = document.documentElement.getAttribute('data-site') === '1';
  var VER = document.documentElement.getAttribute('data-v') || '';
  var GPS_LABEL = '目前位置', gps = { busy: false, last: 0, ok: false };

  function saved() { try { return JSON.parse(localStorage.getItem(LS_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function save() {
    try { localStorage.setItem(LS_KEY, JSON.stringify({ city: state.city.key, anchor: state.anchor, label: state.anchorLabel })); } catch (e) { /* storage may be unavailable */ }
  }

  function dark() {
    var t = document.documentElement.getAttribute('data-theme');
    if (t === 'dark') return true;
    if (t === 'light') return false;
    return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  }
  function palette() {
    return dark()
      ? { land: '#1a211f', water: '#10303d', green: '#1f3128', edu: '#222a2b', road: '#3a4541', casing: '#242c29', mw: '#7a6527', pr: '#57503a', rail: '#59625e', bound: '#5d6a64', label: '#aab6b0', place: '#d5ddd8', halo: '#1a211f', pin: '#ff5a6e', pinInk: '#1a0a0d', pinStroke: '#1a211f', shopLabel: '#f0f4f1', low: '#93a19b' }
      : { land: '#eef0ea', water: '#b5d5e3', green: '#d2e5c4', edu: '#e8e6da', road: '#ffffff', casing: '#cdd2cc', mw: '#f2cf72', pr: '#fbe7ae', rail: '#a3aaa6', bound: '#93a09a', label: '#55615b', place: '#2c3a35', halo: '#ffffff', pin: '#d5233b', pinInk: '#ffffff', pinStroke: '#ffffff', shopLabel: '#17231f', low: '#66736d' };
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
    return cityShops().filter(function (s) { return (state.cat === '全部' || s.cat === state.cat) && rateOk(s, state.rate); });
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
  function platforms(s) {
    var arts = state.city.data.articles, seen = [];
    s.m.forEach(function (m) { var p = arts[m.a].pf; if (seen.indexOf(p) < 0) seen.push(p); });
    return seen;
  }

  // ---------- map ----------
  function BufSource(key, buf) { this.key = key; this.buf = buf; }
  BufSource.prototype.getKey = function () { return this.key; };
  BufSource.prototype.getBytes = function (offset, length) { return Promise.resolve({ data: this.buf.slice(offset, offset + length) }); };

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

  // Binary files (map tiles, label glyphs) are shipped as base64 inside JSON, because the host only serves text types to the page.
  function fetchBin(url) {
    if (SITE) return fetch(url.replace(/\.json$/, '.pbf')).then(function (r) { if (!r.ok) throw new Error(url + ' ' + r.status); return r.arrayBuffer(); });
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error(url + ' ' + r.status);
      return r.json();
    }).then(function (j) {
      var bin = atob(j.d), n = bin.length, u = new Uint8Array(n);
      for (var i = 0; i < n; i++) u[i] = bin.charCodeAt(i);
      return u.buffer;
    });
  }

  function loadTiles(name) {
    if (loadedTiles[name]) return loadedTiles[name];
    // On a website the tile archive is read piece by piece (range requests); embedded, the whole archive is loaded once.
    var ready = SITE ? (function () { var p = new pmtiles.PMTiles('tiles/' + name + '.pmtiles'); protocol.add(p); return p.getHeader().then(function () { return 'tiles/' + name + '.pmtiles'; }); })()
      : fetchBin('tiles/' + name + '.json').then(function (buf) { protocol.add(new pmtiles.PMTiles(new BufSource(name, buf))); return name; });
    loadedTiles[name] = ready.then(function (key) {
      var z = TILESETS[name];
      map.addSource(name, { type: 'vector', tiles: ['pmtiles://' + key + '/{z}/{x}/{y}'], minzoom: z[0], maxzoom: z[1] });
      baseLayers(name, palette()).forEach(function (l) { map.addLayer(l, 'shop-approx'); });
      return true;
    });
    return loadedTiles[name];
  }

  function shopFeatures() {
    return {
      type: 'FeatureCollection',
      features: filtered().filter(function (s) { return s.x != null; }).map(function (s) {
        var v = stars(s), k = !s.m.length ? 'none' : s.neg > s.pos ? 'low' : 'good';
        return { type: 'Feature', geometry: { type: 'Point', coordinates: [s.x, s.y] }, properties: { id: s.id, n: s.n, pos: s.pos, k: k, w: s.pos + s.neg, lab: v == null ? '' : v.toFixed(1), ap: s.p === 'approx' ? 1 : 0 } };
      })
    };
  }

  function initMap() {
    if (!window.maplibregl || !window.pmtiles) { $('mapMsg').textContent = '地圖元件沒有載入成功，下方清單仍可使用'; return; }
    var P = palette();
    var glyphs = fetchBin('glyph0.json').catch(function () { return new ArrayBuffer(0); });
    maplibregl.addProtocol('glyph', function (params) {
      return /\/0-255(\.pbf)?$/.test(params.url) ? glyphs.then(function (b) { return { data: b.slice(0) }; }) : Promise.resolve({ data: new ArrayBuffer(0) });
    });
    protocol = new pmtiles.Protocol();
    maplibregl.addProtocol('pmtiles', protocol.tile);
    var base = ['interpolate', ['linear'], ['get', 'w'], 0, 5, 1, 7.5, 2, 11, 10, 14, 25, 17];
    function rad(extra) { return ['interpolate', ['linear'], ['zoom'], 10, ['+', extra, ['*', 0.55, base]], 14, ['+', extra, base], 17, ['+', extra, ['*', 1.25, base]]]; }
    var radius = rad(0);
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
            { id: 'shop-approx', type: 'circle', source: 'shops', filter: ['==', ['get', 'ap'], 1], paint: { 'circle-radius': rad(5), 'circle-color': P.pin, 'circle-opacity': 0.18 } },
            { id: 'shop-circle', type: 'circle', source: 'shops', layout: { 'circle-sort-key': ['get', 'w'] }, paint: { 'circle-radius': radius, 'circle-color': ['match', ['get', 'k'], 'none', P.halo, 'low', P.low, P.pin], 'circle-stroke-color': ['match', ['get', 'k'], 'none', P.pin, P.pinStroke], 'circle-stroke-width': ['match', ['get', 'k'], 'none', 2.4, 1.6], 'circle-opacity': ['case', ['==', ['get', 'ap'], 1], 0.6, 0.95] } },
            { id: 'shop-sel', type: 'circle', source: 'shops', filter: ['==', ['get', 'id'], ''], paint: { 'circle-radius': rad(5), 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': P.shopLabel, 'circle-stroke-width': 2.5 } },
            { id: 'shop-count', type: 'symbol', source: 'shops', minzoom: 12, layout: { 'text-field': ['get', 'lab'], 'text-font': ['Noto Sans Regular'], 'text-size': 10.5, 'text-allow-overlap': true, 'text-ignore-placement': true }, paint: { 'text-color': P.pinInk } },
            { id: 'shop-name', type: 'symbol', source: 'shops', minzoom: 14, layout: { 'text-field': ['get', 'n'], 'text-font': ['Noto Sans Regular'], 'text-size': 12, 'text-offset': [0, 1.5], 'text-anchor': 'top', 'text-optional': true, 'symbol-sort-key': ['-', 0, ['get', 'w']], 'text-max-width': 8 }, paint: { 'text-color': P.shopLabel, 'text-halo-color': P.halo, 'text-halo-width': 1.6 } }
          ]
        }
      });
    } catch (e) { console.error('map init failed', e && e.message); $('mapMsg').textContent = '這個裝置無法顯示地圖，下方清單仍可使用'; map = null; return; }
    map.touchZoomRotate.disableRotation();
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    var el = h('div', { class: 'me', title: '我的位置，可拖曳' });
    meMarker = new maplibregl.Marker({ element: el, draggable: true }).setLngLat(state.anchor).addTo(map);
    meMarker.on('dragend', function () { var p = meMarker.getLngLat(); setAnchor([p.lng, p.lat], '自訂位置', false); });
    map.on('load', function () {
      mapReady = true;
      Promise.all([loadTiles('ov'), loadTiles(state.city.tiles)]).then(function () { $('mapMsg').hidden = true; }).catch(function () { $('mapMsg').textContent = '底圖沒有載入成功，店家位置仍可查看'; });
    });
    map.on('click', function (e) {
      var b = [[e.point.x - 14, e.point.y - 14], [e.point.x + 14, e.point.y + 14]];
      var f = map.queryRenderedFeatures(b, { layers: ['shop-circle'] });
      if (!f.length) return;
      f.sort(function (a, c) {
        var pa = map.project(a.geometry.coordinates), pc = map.project(c.geometry.coordinates);
        return Math.hypot(pa.x - e.point.x, pa.y - e.point.y) - Math.hypot(pc.x - e.point.x, pc.y - e.point.y);
      });
      openDetail(f[0].properties.id, false);
    });
    if (window.ResizeObserver) new ResizeObserver(function () { if (map) map.resize(); }).observe($('mapWrap'));
  }

  function refreshMap() {
    if (!map) return;
    var s = map.getSource('shops');
    if (s) s.setData(shopFeatures());
    else map.once('load', refreshMap);
  }
  function setSel(id) {
    state.sel = id;
    if (map && map.getLayer('shop-sel')) map.setFilter('shop-sel', ['==', ['get', 'id'], id || '']);
  }

  // Show the anchor together with the nearest few pinned shops, so the first view is never an empty map.
  function viewAround(animate) {
    if (!map) return;
    var near = filtered().filter(function (s) { return s.x != null; }).map(function (s) { return { s: s, d: dist(state.anchor, [s.x, s.y]) }; })
      .sort(function (a, b) { return a.d - b.d; }).filter(function (o, i) { return i < 3 || (i < 7 && o.d < 2500); }).filter(function (o) { return o.d < 15000; });
    if (!near.length) { map.jumpTo({ center: state.anchor, zoom: 14 }); return; }
    var b = new maplibregl.LngLatBounds(state.anchor, state.anchor);
    near.forEach(function (o) { b.extend([o.s.x, o.s.y]); });
    map.fitBounds(b, { padding: { top: 50, bottom: 50, left: 45, right: 60 }, maxZoom: 15.2, duration: animate ? 600 : 0 });
  }

  // ---------- anchor ("我的位置") ----------
  function setAnchor(ll, label, fly) {
    state.anchor = [ll[0], ll[1]]; state.anchorLabel = label;
    if (meMarker) meMarker.setLngLat(state.anchor);
    if (fly) viewAround(true);
    var sel = $('landmark'), found = false;
    Array.prototype.forEach.call(sel.options, function (o) { if (o.textContent === label) { sel.value = o.value; found = true; } });
    if (!found && label === GPS_LABEL && sel.querySelector('option[value="gps"]')) { sel.value = 'gps'; found = true; }
    if (!found) sel.value = 'custom';
    $('whereNote').textContent = found ? '附近' : '（藍色圓點，可拖曳）';
    save(); renderList();
  }

  // ---------- city ----------
  function setCity(key, keepAnchor) {
    state.city = CITIES.filter(function (c) { return c.key === key; })[0] || CITIES[4];
    state.city.data = state.data.cities.filter(function (c) { return c.key === state.city.key; })[0];
    state.cat = '全部'; state.rate = 'all'; setSel(null);
    Array.prototype.forEach.call($('cities').children, function (b) { b.setAttribute('aria-pressed', b.dataset.key === state.city.key ? 'true' : 'false'); });
    var sel = $('landmark'); sel.textContent = '';
    if (gpsAvailable()) sel.appendChild(h('option', { value: 'gps', text: '目前位置（GPS）' }));
    state.city.lm.forEach(function (l, i) { sel.appendChild(h('option', { value: String(i), text: l[0] })); });
    sel.appendChild(h('option', { value: 'custom', text: '地圖上的自訂位置' }));
    renderCats(); showList();
    if (!keepAnchor) { var l = state.city.lm[0]; state.anchor = [l[1], l[2]]; state.anchorLabel = l[0]; }
    if (map) {
      viewAround(false);
      if (mapReady) { $('mapMsg').hidden = false; $('mapMsg').textContent = '地圖載入中…'; loadTiles(state.city.tiles).then(function () { $('mapMsg').hidden = true; }).catch(function () { $('mapMsg').textContent = '底圖沒有載入成功，店家位置仍可查看'; }); }
    }
    refreshMap();
    setAnchor(state.anchor, state.anchorLabel, false);
  }

  function renderCities() {
    var box = $('cities');
    CITIES.forEach(function (c) {
      var n = state.data.cities.filter(function (d) { return d.key === c.key; })[0].shops.length;
      box.appendChild(h('button', { type: 'button', 'data-key': c.key, 'aria-pressed': 'false', on: { click: function () { setCity(c.key, false); } } }, [c.name, h('small', { text: String(n) })]));
    });
  }
  function renderCats() {
    var box = $('cats'); box.textContent = '';
    var counts = {}; cityShops().forEach(function (s) { counts[s.cat] = (counts[s.cat] || 0) + 1; });
    CATS.forEach(function (c) {
      if (c !== '全部' && !counts[c]) return;
      box.appendChild(h('button', { type: 'button', 'aria-pressed': c === state.cat ? 'true' : 'false', on: { click: function () { state.cat = c; refilter(); } } }, [c]));
    });
var rb = $('rates'); rb.textContent = '';
    RATES.forEach(function (r) {
      var n = cityShops().filter(function (s) { return rateOk(s, r[0]); }).length;
      if (r[0] !== 'all' && !n) return;
      rb.appendChild(h('button', { type: 'button', 'aria-pressed': r[0] === state.rate ? 'true' : 'false', on: { click: function () { state.rate = r[0]; refilter(); } } }, [r[1], r[0] === 'all' ? null : h('small', { text: String(n) })]));
    });
  }

  function refilter() { state.shown = PAGE; renderCats(); refreshMap(); showList(); renderList(); $('listView').scrollTop = 0; viewAround(true); }

  // ---------- list ----------
  function row(s, d) {
    var badges = [], v = stars(s), n = s.pos + s.neg;
    if (isLow(s)) badges.push(h('span', { class: 'badge lowshop', text: '低分評論較多' }));
    if (s.loc) badges.push(h('span', { class: 'badge local', text: '自稱在地人 ' + s.loc }));
    platforms(s).forEach(function (p) { badges.push(h('span', { class: 'badge', text: p })); });
    if (!s.m.length) badges.push(h('span', { class: 'badge', text: '還沒有評論' }));
    if (s.p === 'multi') badges.push(h('span', { class: 'badge warn', text: '多家分店' }));
    if (s.note) badges.push(h('span', { class: 'badge warn', text: '可能已停業' }));
    var hi = hoursAt(s, new Date());
    if (hi) badges.unshift(h('span', { class: 'badge ' + (hi.open ? 'open' : 'shut'), text: hi.open ? '營業中，到 ' + hi.close : hi.opens ? '休息中，' + hi.opens + ' 開' : s.h[(new Date().getDay() + 6) % 7].length ? '今天已休息' : '今天公休' }));
    var sub = [s.dish || (s.m.length ? '' : s.cat), s.d].filter(Boolean).join('・');
    var score = v != null ? [h('b', { class: 'num', text: v.toFixed(1) }), starBar(v)] : [];
    if (s.pos) score.push(h('span', { class: 'good', text: '高分 ' + s.pos }));
    if (s.neg) score.push(h('span', { class: 'low', text: '低分 ' + s.neg }));
    if (n && v == null) score.push(h('span', { class: 'bad', text: '評論還少' }));
    if (!n && s.m.length) score.push(h('span', { class: 'bad', text: '只被提到，沒有評價' }));
    var right;
    if (d != null) right = h('div', { class: 'dist' }, [(s.p === 'approx' ? '約 ' : '') + fmtDist(d), h('small', { text: s.p === 'approx' ? '大概位置' : walk(d) })]);
    else right = h('div', { class: 'dist' }, [h('small', { text: s.p === 'multi' ? '未標示' : '位置待查' })]);
    return h('li', null, [h('button', { class: 'row', type: 'button', on: { click: function () { openDetail(s.id, true); } } }, [
      h('span', null, [h('h3', { text: s.n }), score.length ? h('div', { class: 'score' }, score) : null, sub ? h('p', { text: sub }) : null, badges.length ? h('div', { class: 'badges' }, badges) : null]),
      right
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
    onMap.slice(0, state.shown).forEach(function (o) { list.appendChild(row(o.s, o.d)); });
    if (onMap.length > state.shown) {
      list.appendChild(h('li', { class: 'more' }, [h('button', { type: 'button', class: 'ghost', text: '再看 ' + Math.min(PAGE, onMap.length - state.shown) + ' 家（還有 ' + (onMap.length - state.shown) + ' 家）', on: { click: function () { state.shown += PAGE; renderList(); } } })]));
    } else if (off.length) {
      list.appendChild(h('li', { class: 'sep', text: '以下 ' + off.length + ' 家還沒辦法標在地圖上（報導沒寫位置，或有多家分店）' }));
      off.forEach(function (s) { list.appendChild(row(s, null)); });
    }
    var hid = state.rate === 'all' || state.rate === 's4' || state.rate === 'has' ? cityShops().filter(function (s) { return isLow(s) && (state.cat === '全部' || s.cat === state.cat); }) : [];
    if (hid.length) list.appendChild(h('li', { class: 'more' }, [h('button', { type: 'button', class: 'ghost', text: '另有 ' + hid.length + ' 家低分評論較多，點這裡看', on: { click: function () { state.rate = 'low'; refilter(); } } })]));
    if (!all.length) list.appendChild(h('li', { class: 'empty', text: '這個條件目前沒有店家，換一個篩選看看' }));
    var km = 1, near = onMap.filter(function (o) { return o.d <= 1000; }).length;
    if (near < 3) { var n2 = onMap.filter(function (o) { return o.d <= 2000; }).length; if (n2 > near) { km = 2; near = n2; } }
    $('count').textContent = state.sort === 'dist' ? km + ' 公里內 ' + near + ' 家（共 ' + all.length + '）' : state.city.name + '共 ' + all.length + ' 家';
    [['sortDist', 'dist'], ['sortStar', 'star'], ['sortRec', 'rec']].forEach(function (x) { $(x[0]).setAttribute('aria-pressed', state.sort === x[1] ? 'true' : 'false'); });
    $('listFoot').textContent = '星等是依這裡收集到的網友評論計算，不是 Google 的評分；至少 ' + ENOUGH + ' 則評論才會顯示。';
  }
  function srcCount(list) {
    var posts = list.filter(function (a) { return a.via === POST; }).length, news = list.length - posts;
    return [news ? news + ' 篇報導轉述' : '', posts ? posts + ' 篇網友分享文' : ''].filter(Boolean).join('、');
  }
  function showList() { $('detailView').hidden = true; $('listView').hidden = false; setSel(null); }

  // ---------- detail ----------
  function openDetail(id, fly) {
    var s = cityShops().filter(function (x) { return x.id === id; })[0];
    if (!s) return;
    var arts = state.city.data.articles;
    setSel(id);
    var d = s.x != null ? dist(state.anchor, [s.x, s.y]) : null;
    var v = $('detailView'); v.textContent = '';
    v.appendChild(h('button', { class: 'back', type: 'button', text: '‹ 回到清單', on: { click: showList } }));
    var where = [s.d, s.addr].filter(Boolean).join(' ');
    v.appendChild(h('div', { class: 'dhead' }, [
      h('div', null, [h('h2', { text: s.n }), h('p', { text: [s.dish, where].filter(Boolean).join('・') || state.city.full })]),
      d != null ? h('div', { class: 'dist' }, [(s.p === 'approx' ? '約 ' : '') + fmtDist(d), h('small', { text: '離「我」' })]) : null
    ]));
    var pf = platforms(s), usedArts = [], sv = stars(s);
    s.m.forEach(function (m) { if (usedArts.indexOf(m.a) < 0) usedArts.push(m.a); });
    if (s.m.length) v.appendChild(h('div', { class: 'sum' }, [
      h('div', { class: 'score big' }, [sv != null ? h('b', { class: 'num', text: sv.toFixed(1) }) : null, sv != null ? starBar(sv) : null, h('span', { class: s.pos ? 'good' : 'bad', text: '高分 ' + s.pos + ' 則' }), h('span', { class: s.neg ? 'low' : 'bad', text: '低分 ' + s.neg + ' 則' })]),
      s.pos + s.neg ? h('div', { class: 'split', role: 'img', 'aria-label': '高分 ' + s.pos + ' 則，低分 ' + s.neg + ' 則' }, [h('i', { class: 'hi', style: 'flex:' + s.pos }), h('i', { class: 'lo', style: 'flex:' + s.neg })]) : null,
      h('p', { text: (sv == null ? '評論不到 ' + ENOUGH + ' 則，先不給星等。' : isLow(s) ? '低分評論比高分多。' : '') + '討論出自 ' + pf.join('、') + '（' + srcCount(usedArts.map(function (i) { return arts[i]; })) + '）' + (s.loc ? '，其中 ' + s.loc + ' 則的留言者自稱在地人或常客。' : '。') })
    ]));
    else v.appendChild(h('p', { class: 'sum', text: '這家是網友推薦的口袋名單，還沒有收集到評論，所以沒有星等。' }));
    var q = encodeURIComponent(s.n + ' ' + state.city.full + (s.d ? ' ' + s.d : ''));
    v.appendChild(h('div', { class: 'acts' }, [h('a', { href: 'https://www.google.com/maps/search/?api=1&query=' + q, target: '_blank', rel: 'noopener', text: s.h ? '看 Google 地圖的評論與星等' : '看 Google 地圖的評論、星等與營業時間' })]));
    if (s.h) { var hn = hoursAt(s, new Date()); v.appendChild(h('p', { class: 'note hours' }, [h('b', { text: hn.open ? '營業中' : '休息中' }), '　今天 ' + todayHours(s), h('small', { text: '營業時間來自 ' + hoursSource(s) + '，可能已變動，出發前請再確認。' })])); }
    if (s.note) v.appendChild(h('p', { class: 'note alert', text: s.note }));
    if (s.p === 'approx') v.appendChild(h('p', { class: 'note', text: '地圖上是大概位置（' + (s.pn || '附近') + '），報導沒有寫確切地址。' }));
    else if (s.p === 'multi') v.appendChild(h('p', { class: 'note', text: '這家有多家分店，留言沒有指明哪一家，所以沒有標在地圖上。' }));
    else if (s.p === 'none') v.appendChild(h('p', { class: 'note', text: '報導沒有寫位置，也還對不到地圖資料' + (s.hint ? '。線索：' + s.hint : '') + '。' }));
    else if (s.pn && s.pn !== s.n) v.appendChild(h('p', { class: 'note', text: '地圖位置對應的店名：' + s.pn }));
    [[1, '高分評論', ''], [-1, '低分評論', 'neg'], [0, '其他提到', 'neu']].forEach(function (g) {
      var ms = s.m.filter(function (m) { return m.s === g[0]; }).sort(function (a, b) { return (b.l - a.l) || ((b.q ? 1 : 0) - (a.q ? 1 : 0)); });
      if (!ms.length) return;
      v.appendChild(h('h4', { class: 'sub', text: g[1] + '（' + ms.length + '）' }));
      var ql = h('ul', { class: 'quotes' });
      ms.forEach(function (m) {
        var a = arts[m.a], who = [h('span', { text: (m.u ? m.u : '網友') + '・' + a.pf })];
        if (m.l) who.push(h('span', { class: 'badge local', text: '自稱在地人' }));
        ql.appendChild(h('li', { class: g[2] }, [m.q ? h('q', { text: m.q }) : h('span', { text: g[0] < 0 ? '（點名但評價不佳）' : g[0] ? '（點名推薦）' : '（提到這家店）' }), h('div', { class: 'who' }, who)]));
      });
      v.appendChild(ql);
    });
    if (s.m.length) {
      v.appendChild(h('h4', { class: 'sub', text: '出處' }));
      var sl = h('ul', { class: 'srcs' });
      usedArts.forEach(function (i) {
        var a = arts[i];
        var link = /^https:\/\//.test(a.u) ? h('a', { href: a.u, target: '_blank', rel: 'noopener', text: a.t || a.u }) : h('span', { text: a.t });
        sl.appendChild(h('li', null, [link, h('span', { text: (a.via === POST ? ['網友在 ' + a.pf + ' 寫的分享文', a.dt] : [a.via + ' 報導', '轉述 ' + a.pf + ' 討論', a.dt]).filter(Boolean).join('・') })]));
      });
      v.appendChild(sl);
      v.appendChild(h('p', { class: 'foot', text: '引言是從報導摘錄的留言，可能和原文略有出入。店家資訊會變動，出發前請再確認。' }));
    }
    $('listView').hidden = true; v.hidden = false; v.scrollTop = 0;
    if (state.sheet === 'small') setSheet('mid');
    if (map && s.x != null && fly) map.flyTo({ center: [s.x, s.y], zoom: Math.max(map.getZoom(), 15.5), duration: 600 });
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

  // ---------- wheel: 今天吃什麼 ----------
  // One tap picks a meal by the clock; the pool is shops that are open when you get there and stay open long enough to eat.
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
  var SLICES = 12, SPIN_MS = 4200;
  // off: types tapped away; seen: shops shown in earlier batches; no: shops turned down with 再轉一次
  // now: look for shops open now; otherwise at the meal's usual hour
  var wz = { meal: null, now: true, off: {}, more: false, range: 1500, auto: true, unk: false, slices: [], rot: 0, busy: false, pick: null, seen: {}, no: {} };
  try { wz.unk = localStorage.getItem('meishi-unk') === '1'; } catch (e) { /* private mode */ }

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
  function wzWhen() { return wz.now ? { now: true, t: new Date() } : wzLater(); }
  function wzLater() {
    var t = new Date(); t.setHours(Math.floor(wz.meal.at / 60), wz.meal.at % 60, 0, 0);
    var tomorrow = t.getTime() < Date.now();
    if (tomorrow) t.setDate(t.getDate() + 1);
    return { now: false, t: t, label: (tomorrow ? '明天 ' : '今天 ') + hhmm(wz.meal.at) };
  }
  function wzPool(range) {
    var base = wzWhen(), out = { ok: [], unk: [], types: {} }, tm = minOf(base.t), early = tm >= 300 && tm < 780;
    state.data.cities.forEach(function (c) {
      c.shops.forEach(function (s) {
        // not on the wheel: no position, may have closed, or the comments so far lean negative
        if (s.x == null || isLow(s) || s.note || s.neg > s.pos) return;
        var k = s.t;
        if (wz.meal.kinds.indexOf(k) < 0) return;
        var d = dist(state.anchor, [s.x, s.y]);
        if (d > range) return;
        var tr = travel(d), hi = hoursAt(s, new Date(base.t.getTime() + (base.now ? tr.min * 60000 : 0))), need = SLOW.indexOf(k) >= 0 ? 60 : 40;
        var o = { s: s, c: c.key, d: d, tr: tr, hi: hi, k: k };
        var yes = hi && ((hi.open && hi.left >= need) || (!hi.open && hi.wait != null && hi.wait <= 20 && hi.span >= need));
        if (!yes && (hi || (wz.meal.guess || wz.meal.kinds).indexOf(k) < 0)) return;
        if (!yes && k === '早餐店' && early === false) return;   // hours unknown: breakfast shops are mostly closed by the afternoon
        out.types[k] = (out.types[k] || 0) + 1;   // counted even when tapped away, so its chip stays
        if (!wz.off[k]) (yes ? out.ok : out.unk).push(o);
        else out.closed++;
      });
    });
    return out;
  }
  function svg(tag, attrs, text) {
    var el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.keys(attrs || {}).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    if (text != null) el.textContent = text;
    return el;
  }
  // Chinese reads best top to bottom, so each character stands upright along its spoke, starting at the rim:
  // the name under the pointer can be read without tilting your head. The name is shrunk a little before it is cut.
  function wheelLabel(name, base) {
    var outer = 91.5, room = outer - 34, chars = Array.from(name.replace(/\s+/g, ' ').trim());
    function advs(fs) { var p = fs * 1.055; return chars.map(function (ch) { return ch === ' ' ? p * 0.35 : ch.charCodeAt(0) > 0x2e7f ? p : p * 0.7; }); }
    function sum(a) { return a.reduce(function (x, y) { return x + y; }, 0); }
    var fs = [base, 9, 8.3].filter(function (v) { return v <= base && sum(advs(v)) <= room; })[0];
    var cut = fs == null; if (cut) fs = Math.min(base, 9);
    var adv = advs(fs), pitch = fs * 1.055, out = [], r = outer;
    if (cut) room -= pitch * 0.8;
    for (var i = 0; i < chars.length && outer - r + adv[i] <= room; i++) {
      if (chars[i] !== ' ') out.push({ ch: chars[i], r: r - adv[i] / 2, fs: fs });
      r -= adv[i];
    }
    if (cut) [0.22, 0.44, 0.66].forEach(function (k) { out.push({ dot: true, r: r - pitch * k }); });
    return out;
  }
  function drawWheel() {
    var g = $('wzSvg'), n = wz.slices.length; g.textContent = '';
    g.appendChild(svg('circle', { r: 102, class: 'wz-rim' }));
    if (!n) {
      g.appendChild(svg('circle', { r: 96, class: 'wz-none' }));
      g.appendChild(svg('text', { y: -44, class: 'wz-nonetext', 'text-anchor': 'middle' }, '這個條件沒有店'));
    }
    var step = 360 / Math.max(n, 1), r = 96, rad = Math.PI / 180;
    if (n && !wz.busy && (!wz.spun || wz.lastN !== n)) {
      // At rest, one name stands upright under the pointer instead of a dividing line. Set it without the spin animation.
      wz.rot = 270 - step / 2 - (n > 1 ? 6 : 0);
      g.style.transition = 'none'; g.style.transform = 'rotate(' + wz.rot + 'deg)'; g.getBoundingClientRect(); g.style.transition = '';
    }
    wz.lastN = n;
    wz.slices.forEach(function (o, i) {
      var a0 = i * step, a1 = a0 + step, col = n % 2 && i === n - 1 && n > 1 ? 2 : i % 2;
      var d = n === 1 ? 'M-' + r + ' 0A' + r + ' ' + r + ' 0 1 1 ' + r + ' 0A' + r + ' ' + r + ' 0 1 1 -' + r + ' 0Z'
        : 'M0 0L' + (r * Math.cos(a0 * rad)).toFixed(2) + ' ' + (r * Math.sin(a0 * rad)).toFixed(2) + 'A' + r + ' ' + r + ' 0 ' + (step > 180 ? 1 : 0) + ' 1 ' + (r * Math.cos(a1 * rad)).toFixed(2) + ' ' + (r * Math.sin(a1 * rad)).toFixed(2) + 'Z';
      g.appendChild(svg('path', { d: d, class: 'sl' + col }));
      var mid = a0 + step / 2;
      wheelLabel(o.s.n, n > 6 ? 9 : n > 3 ? 9.8 : 10.6).forEach(function (c) {
        g.appendChild(c.dot ? svg('circle', { transform: 'rotate(' + mid + ')', cx: c.r.toFixed(1), cy: 0, r: 0.85, class: 'st' + col })
          : svg('text', { transform: 'rotate(' + mid + ') translate(' + c.r.toFixed(1) + ' 0) rotate(90)', class: 'st' + col, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': c.fs }, c.ch));
      });
      if (!o.hi) {   // no opening hours on record for this one: a small question mark beside the name
        var q = svg('g', { transform: 'rotate(' + (mid + Math.min(step * 0.3, 13)) + ') translate(85 0) rotate(90)' });
        q.appendChild(svg('circle', { r: 4.3, class: 'wz-q' }));
        q.appendChild(svg('text', { class: 'wz-qt', 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': 6.4 }, '?'));
        g.appendChild(q);
      }
    });
    for (var b = 0; b < 16; b++) g.appendChild(svg('circle', { cx: (99 * Math.cos(b * 22.5 * rad)).toFixed(2), cy: (99 * Math.sin(b * 22.5 * rad)).toFixed(2), r: 1.6, class: 'wz-bulb' }));
  }
  function wzCand() {
    var p = wz.pool = wzPool(wz.range), all = p.ok.concat(wz.unk ? p.unk : []), left = all.filter(function (o) { return !wz.no[o.s.id]; });
    if (all.length && !left.length) { wz.no = {}; left = all; }
    return left;
  }
  // Better-rated and closer shops are a little more likely to be drawn, and no kind of food crowds out the others.
  function wzDraw(from, n) {
    var cand = from.slice(), by = {}, out = [];
    cand.forEach(function (o) { by[o.k] = (by[o.k] || 0) + 1; });
    cand.forEach(function (o) { var v = stars(o.s); o.w = (v != null ? Math.max(0.5, v - 2) : o.s.pos > o.s.neg ? 2 : 1.4) * (1 + 1 / (1 + o.d / 800)) * (o.hi ? 1.5 : 1) / Math.sqrt(by[o.k]); });
    while (out.length < n && cand.length) {
      var tot = cand.reduce(function (a, o) { return a + o.w; }, 0), x = Math.random() * tot, i = 0;
      while (i < cand.length - 1 && (x -= cand[i].w) > 0) i++;
      out.push(cand.splice(i, 1)[0]);
    }
    return out;
  }
  function wzFill() {
    var all = wzCand(), fresh = all.filter(function (o) { return !wz.seen[o.s.id]; }), picked = wzDraw(fresh, SLICES);
    if (picked.length < Math.min(SLICES, all.length)) {   // every shop has had its turn: start over
      wz.seen = {}; picked = picked.concat(wzDraw(all.filter(function (o) { return picked.indexOf(o) < 0; }), SLICES - picked.length));
    }
    wz.slices = picked;
    $('wzSwap').hidden = all.length <= picked.length;
    drawWheel();
  }
  function wzSwap() {
    if (wz.busy) return;
    wz.slices.forEach(function (o) { wz.seen[o.s.id] = 1; });
    wzFill();
    var st = $('wzSvg').parentNode; st.classList.remove('swap'); st.getBoundingClientRect(); st.classList.add('swap');
  }
  // Turned down: only that slice changes, the rest of the wheel stays as it was.
  function wzAgain() {
    var at = wz.slices.indexOf(wz.pick), on = {}; wz.no[wz.pick.s.id] = 1;
    wz.slices.forEach(function (o) { on[o.s.id] = 1; });
    var next = wzDraw(wzCand().filter(function (o) { return !on[o.s.id]; }), 1)[0];
    if (next) wz.slices[at] = next; else wz.slices.splice(at, 1);
    if (wz.slices.length) drawWheel(); else { wz.no = {}; wzFill(); }
    wzSpin();
  }
  function wzRender() {
    var base = wzWhen();
    var mb = $('wzMeals'); mb.textContent = '';
    MEALS.forEach(function (m) {
      mb.appendChild(h('button', { type: 'button', 'aria-pressed': m === wz.meal ? 'true' : 'false', on: { click: function () { wzMeal(m); wzAuto(); wzRender(); } } }, [m.name, going(m) ? h('small', { text: '現在' }) : null]));
    });
    var on = mb.querySelector('[aria-pressed="true"]');   // keep the chosen meal in sight on narrow screens
    if (on) mb.scrollLeft = Math.max(0, on.offsetLeft - mb.offsetLeft - mb.clientWidth + on.offsetWidth + 24);
    var tb = $('wzTime'), later = wzLater(); tb.textContent = ''; tb.hidden = going(wz.meal);
    [[true, '現在就吃'], [false, later.label + ' 吃']].forEach(function (o) {
      tb.appendChild(h('button', { type: 'button', 'aria-pressed': o[0] === wz.now ? 'true' : 'false', on: { click: function () { wz.now = o[0]; wz.auto = true; wz.seen = {}; wz.no = {}; wzAuto(); wzRender(); } } }, [o[1]]));
    });
    $('wzAll').hidden = !Object.keys(wz.off).length;
    var rb = $('wzRange'); rb.textContent = '';
    RANGES.forEach(function (r) {
      rb.appendChild(h('button', { type: 'button', 'aria-pressed': r[0] === wz.range ? 'true' : 'false', on: { click: function () { wz.range = r[0]; wz.auto = false; wz.seen = {}; wzRender(); } } }, [r[1]]));
    });
    wzFill();
    wzChips();
    var p = wz.pool, km = (wz.range / 1000) + ' 公里內', place = state.anchorLabel === GPS_LABEL ? '你附近 ' : '「' + state.anchorLabel + '」';
    var allOff = Object.keys(p.types).length && Object.keys(p.types).every(function (k) { return wz.off[k]; }), txt;
    if (allOff) txt = '每一種都點掉了，留一種想吃的吧。';
    else if (p.ok.length) txt = place + km + (base.now ? '，現在去來得及吃的有 ' : '，' + base.label + ' 會開著的有 ') + p.ok.length + ' 家。';
    else txt = place + km + '沒有確認' + (base.now ? '現在有開' : base.label + ' 有開') + '的店' + (p.unk.length && wz.unk ? '，轉盤上這些要先查營業時間。' : p.unk.length ? '。可以放寬距離，或勾選下面那一項。' : wz.range < 10000 ? '。可以放寬距離試試。' : '。');
    $('wzStatus').textContent = txt;
    $('wzUnkRow').hidden = !p.unk.length;
    $('wzUnk').checked = wz.unk;
    $('wzUnkText').textContent = '也加入 ' + p.unk.length + ' 家沒有營業時間資料的店（轉到請先查一下）';
    $('wzResult').hidden = true; $('wzGo').hidden = false; $('wzLine').hidden = false;
    $('wzGo').disabled = $('wzHub').disabled = !wz.slices.length;
    $('wzGo').textContent = '轉一下';
  }
  // Only types with a shop in range get a chip. Folded, they take two rows; 更多 opens the full list.
  function wzChips() {
    var kb = $('wzKinds'), types = wz.pool.types, list = TYPES.filter(function (t) { return types[t]; });
    kb.textContent = ''; $('wzLab').hidden = !list.length;
    var btns = list.map(function (k) {
      var hold = null, held = false;
      function stop() { clearTimeout(hold); }
      return kb.appendChild(h('button', { type: 'button', 'aria-pressed': wz.off[k] ? 'false' : 'true', class: wz.off[k] ? 'off' : null, on: {
        click: function () { if (held) { held = false; return; } if (wz.off[k]) delete wz.off[k]; else wz.off[k] = 1; wz.seen = {}; wzRender(); },
        // press and hold: only this kind
        pointerdown: function () { held = false; stop(); hold = setTimeout(function () { held = true; wz.off = {}; TYPES.forEach(function (x) { if (x !== k) wz.off[x] = 1; }); wz.seen = {}; wzRender(); }, 480); },
        pointerup: stop, pointerleave: stop, pointercancel: stop, contextmenu: function (e) { e.preventDefault(); }
      } }, [k]));
    });
    if (btns.length < 2) return;
    var more = kb.appendChild(h('button', { type: 'button', class: 'more', 'aria-expanded': wz.more ? 'true' : 'false', on: { click: function () { wz.more = !wz.more; wzChips(); } } }, [wz.more ? '收起' : '更多']));
    var tall = btns[0].offsetHeight, hid = 0;
    function fits(el) { return el.offsetTop - kb.offsetTop < tall * 1.8; }   // in the first two rows (the sheet itself moves as it shrinks)
    if (fits(btns[btns.length - 1])) { more.remove(); return; }
    if (wz.more) return;
    // The first to fold are the types with the fewest shops; the ones you singled out (tapped away, or the only ones left) stay.
    var offN = list.filter(function (t) { return wz.off[t]; }).length, few = offN * 2 <= list.length;
    var order = list.map(function (t, i) { return { i: i, r: types[t] + (!!wz.off[t] === few && offN ? 1e6 : 0) }; }).sort(function (x, y) { return x.r - y.r; });
    while (hid < order.length - 1 && !fits(more)) { btns[order[hid].i].hidden = true; hid++; more.textContent = '更多 ' + hid + ' 種'; }
  }
  // Pick the distance the wheel starts with.
  function wzAuto() {
    if (!wz.auto) return;
    // walking distance only when it gives a real choice; otherwise ride, and go far only when even that finds hardly anything
    var n = RANGES.map(function (r) { return wzPool(r[0]).ok.length; });
    wz.range = RANGES[n[0] >= 8 || (n[0] >= 3 && n[1] === n[0]) ? 0 : n[1] >= 3 || n[2] < 3 ? 1 : 2][0];
  }
  function wzOpen() {
    wzMeal(currentMeal()); wz.more = false; wz.busy = false; $('wzBox').classList.remove('busy');
    $('wheel').hidden = false;   // shown first: the chips are folded by measuring them
    wzAuto(); wzRender();
    $('wzGo').focus({ preventScroll: true });
  }
  function wzClose() { $('wheel').hidden = true; $('wheelBtn').focus(); }
  function wzSpin() {
    var n = wz.slices.length;
    if (wz.busy || !n) return;
    wz.busy = true; wz.spun = true; $('wzBox').classList.add('busy'); $('wzResult').hidden = true; $('wzGo').hidden = false; $('wzLine').hidden = false; $('wzUnkRow').hidden = !wz.pool.unk.length;
    $('wzGo').disabled = $('wzHub').disabled = true; $('wzGo').textContent = '轉轉轉…';
    var i = Math.floor(Math.random() * n), step = 360 / n, mid = (i + 0.5) * step + (Math.random() - 0.5) * step * 0.6;
    var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // The pointer sits at the top (270 degrees); keep turning the same way, at least five full turns.
    var target = 270 - mid, turns = Math.ceil((wz.rot - target) / 360) + 5;
    wz.rot = target + turns * 360;
    $('wzSvg').style.transform = 'rotate(' + wz.rot.toFixed(2) + 'deg)';
    var won = wz.slices[i];
    setTimeout(function () { wz.busy = false; $('wzBox').classList.remove('busy'); wzShow(won); }, still ? 250 : SPIN_MS + 150);
  }
  function wzShow(o) {
    wz.pick = o;
    var s = o.s, v = stars(s), box = $('wzResult'), base = wzWhen(); box.textContent = '';
    var city = CITIES.filter(function (c) { return c.key === o.c; })[0];
    var line = [s.dish || (o.k === '其他餐廳' ? '餐廳' : o.k), (s.p === 'approx' ? '約 ' : '') + fmtDist(o.d), o.tr.how + '約 ' + o.tr.min + ' 分'].join('・');
    var hours;
    if (!o.hi) hours = h('p', { class: 'wz-hours warn', text: '沒有這家的營業時間資料，出發前請先查 Google 地圖。' });
    else if (o.hi.open) hours = h('p', { class: 'wz-hours', text: (base.now ? '到的時候有開' : base.label + ' 有開') + '，營業到 ' + o.hi.close + '。' });
    else hours = h('p', { class: 'wz-hours', text: o.hi.opens + ' 開門，營業到 ' + o.hi.close + '。' });
    var score = [];
    if (v != null) { score.push(h('b', { class: 'num', text: v.toFixed(1) })); score.push(starBar(v)); }
    if (s.pos) score.push(h('span', { class: 'good', text: '高分 ' + s.pos }));
    if (s.neg) score.push(h('span', { class: 'low', text: '低分 ' + s.neg }));
    if (!s.m.length) score.push(h('span', { class: 'bad', text: '網友推薦，還沒有評論' }));
    var q = encodeURIComponent(s.n + ' ' + city.full + (s.d ? ' ' + s.d : ''));
    box.appendChild(h('p', { class: 'wz-kicker', text: '就吃這家' }));
    box.appendChild(h('h3', { text: s.n }));
    box.appendChild(h('p', { class: 'wz-meta', text: line }));
    if (score.length) box.appendChild(h('div', { class: 'score' }, score));
    box.appendChild(hours);
    if (o.hi) box.appendChild(h('p', { class: 'wz-src', text: '營業時間來自 ' + hoursSource(s) + '，可能已變動。' }));
    box.appendChild(h('div', { class: 'wz-acts' }, [
      h('button', { type: 'button', class: 'primary', text: '好，看這家', on: { click: function () { wzClose(); if (o.c !== state.city.key) setCity(o.c, true); openDetail(s.id, true); } } }),
      h('button', { type: 'button', class: 'ghost', text: '再轉一次', on: { click: wzAgain } }),
      h('a', { class: 'ghost', href: 'https://www.google.com/maps/search/?api=1&query=' + q, target: '_blank', rel: 'noopener', text: 'Google 地圖' })
    ]));
    box.hidden = false; $('wzGo').hidden = true; $('wzLine').hidden = true; $('wzUnkRow').hidden = true;
    $('wzGo').disabled = $('wzHub').disabled = false;
    if (navigator.vibrate) { try { navigator.vibrate(30); } catch (e) { /* not allowed */ } }
    if (box.scrollIntoView) box.scrollIntoView({ block: 'nearest' });
  }

  // An app on the home screen is resumed rather than reloaded, and the host lets phones keep old files for a while.
  // So after a long time in the background, ask for the current release number and reload when it has changed.
  function checkUpdate() {
    fetch('version.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !j.v || j.v === VER) return;
      if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) navigator.serviceWorker.getRegistration().then(function (reg) { if (reg) reg.update(); }).catch(function () { /* not available */ });
      if ($('wheel').hidden && $('about').hidden) location.reload();
    }).catch(function () { /* offline: keep what is on screen */ });
  }

  // ---------- install as an app ----------
  var installEvt = null;
  function standalone() { return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; }
  function isIOS() { return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  function renderInstall() {
    var b = $('installBox'); if (!b) return;
    b.textContent = '';
    if (!SITE || standalone()) { b.hidden = true; return; }
    b.hidden = false;
    b.appendChild(h('h3', { text: '裝成 App' }));
    if (installEvt) {
      b.appendChild(h('p', { text: '裝到手機桌面，之後點圖示就能全螢幕打開。' }));
      b.appendChild(h('button', { type: 'button', class: 'primary', text: '安裝美食指南', on: { click: function () { var e = installEvt; installEvt = null; e.prompt(); if (e.userChoice) e.userChoice.then(renderInstall, renderInstall); } } }));
    } else if (isIOS()) {
      b.appendChild(h('p', { text: 'iPhone 請用 Safari 打開這個網站，按下方中間的分享鍵，往下找到「加入主畫面」，再按「新增」。桌面就會多一個美食指南的圖示。' }));
    } else {
      b.appendChild(h('p', { text: '請用 Chrome 打開，在右上角選單選「安裝應用程式」或「加到主畫面」。' }));
    }
  }
  function openAbout() {
    renderInstall(); $('about').hidden = false;
    try { $('aboutClose').focus({ preventScroll: true }); } catch (e) { $('aboutClose').focus(); }
    $('about').firstElementChild.scrollTop = 0;
  }
  function installTip() {
    if (!SITE || standalone()) return;
    var seen = 0; try { seen = +localStorage.getItem('meishi-tip') || 0; } catch (e) { /* storage may be unavailable */ }
    if (seen >= 3) return;
    try { localStorage.setItem('meishi-tip', String(seen + 1)); } catch (e) { /* storage may be unavailable */ }
    var tip = h('div', { class: 'tip', id: 'installTip' }, [
      h('span', { text: '加到主畫面，就能像 App 一樣打開。' }),
      h('button', { type: 'button', class: 'link', text: '怎麼裝', on: { click: openAbout } }),
      h('button', { type: 'button', class: 'link', 'aria-label': '不再提示', text: '✕', on: { click: function () { tip.remove(); try { localStorage.setItem('meishi-tip', '9'); } catch (e) { /* storage may be unavailable */ } } } })
    ]);
    $('listView').insertBefore(tip, $('listView').firstChild);
  }

  // ---------- sheet + about ----------
  function setSheet(v) {
    state.sheet = v;
    document.body.classList.toggle('sheet-big', v === 'big');
    document.body.classList.toggle('sheet-small', v === 'small');
    if (map) setTimeout(function () { map.resize(); }, 60);
  }
  function renderAbout() {
    var shops = 0, arts = 0, posts = 0, com = 0, pf = {};
    state.data.cities.forEach(function (c) { shops += c.shops.length; c.shops.forEach(function (s) { com += s.m.length; }); c.articles.forEach(function (a) { if (a.via === POST) posts++; else { arts++; pf[a.pf] = (pf[a.pf] || 0) + 1; } }); });
    var pfs = Object.keys(pf).sort(function (a, b) { return pf[b] - pf[a]; }).map(function (k) { return k + ' ' + pf[k] + ' 篇'; }).join('、');
    var b = $('aboutBody');
    var withHours = 0; state.data.cities.forEach(function (c) { c.shops.forEach(function (s) { if (s.h) withHours++; }); });
    b.appendChild(h('p', { text: '目前收錄六都 ' + shops + ' 家店、' + com + ' 則網友留言，留言來自 ' + arts + ' 篇新聞報導轉述的討論（' + pfs + '）' + (posts ? '，以及 ' + posts + ' 篇網友自己寫的分享文' : '') + '。' }));
    b.appendChild(h('ul', null, [
      h('li', { text: '收的是網友和小型美食帳號自己吃過的推薦，不收業配、網美打卡文，也不收媒體自己挑的名單。' }),
      h('li', { text: '少數地區（例如內湖、東湖）新聞沒有轉述網友討論，改收一般網友在 PopDaily、方格子寫的分享文，一篇對一家店算一則評論，出處會標明是分享文。' }),
      h('li', { text: '網友留言多半沒有打星，所以依內容分成兩種：推薦、覺得好吃的算高分（4 到 5 分），不推、覺得普通或還好的算低分（3 分以下）。有褒有貶的列在「其他提到」，不計分。' }),
      h('li', { text: '星等是把高分算 5 分、低分算 1 分，再加上 2 票 3 分取平均。評論不到 ' + ENOUGH + ' 則的不給星等。這不是 Google 的評分，Google 的星等與評論請按店家頁的按鈕查看。' }),
      h('li', { text: '評論滿 ' + ENOUGH + ' 則、而且低分比高分多的店，預設不顯示，點「低分店」可以看到。' }),
      h('li', { text: '地圖上紅色是高分較多的店，灰色是低分較多的店，空心圓是網友推薦但還沒有評論的店。' }),
      h('li', { text: '這一版讀的是新聞對討論串的轉述，還不是 PTT、Dcard、Threads 的原始留言，所以每家店的推薦則數偏少。' }),
      h('li', { text: '留言者有自稱在地人或常客時，會標上「自稱在地人」；沒有標的只代表報導沒有提到。' }),
      h('li', { text: '引言是摘錄，可能和原文略有出入，請點出處看報導。' }),
      h('li', { text: '多數討論在 2015 到 2026 年之間，店家可能已經搬遷或歇業。' }),
      h('li', { text: '「今天吃什麼」轉盤只會轉到查得到營業時間、而且你到的時候還開著至少 40 分鐘的店（火鍋、燒肉、牛排和吃到飽算 60 分鐘）。目前 ' + withHours + ' 家有營業時間，來自 OpenStreetMap、臺南市與桃園市觀光旅遊局的開放資料、近年報導和少數網友文章，可能已變動；其他店要勾選才會加入轉盤。' }),
      h('li', { text: '店家位置是用店名比對 Overture Maps 與 OpenStreetMap 的公開資料；只知道在哪個市場或夜市的，標為大概位置；對不到的只列在清單。' })
    ]));
  }

  // ---------- boot ----------
  function boot(data) {
    state.data = data;
    // An earlier version kept a private list in the browser; it is no longer used, so clear it and drop the old link's key.
    try { localStorage.removeItem('meishi-mine-v1'); } catch (e) { /* storage may be unavailable */ }
    if (/[#&]mine=/.test(location.hash || '') && window.history && history.replaceState) history.replaceState(null, '', location.pathname + location.search);
    renderCities(); renderAbout();
    var sv = saved();
    var key = CITIES.some(function (c) { return c.key === sv.city; }) ? sv.city : 'tainan';
    var c0 = CITIES.filter(function (c) { return c.key === key; })[0];
    var okAnchor = sv.anchor && sv.anchor.length === 2 && isFinite(sv.anchor[0]) && isFinite(sv.anchor[1]) && sv.label;
    state.anchor = okAnchor ? sv.anchor : [c0.lm[0][1], c0.lm[0][2]];
    state.anchorLabel = okAnchor ? sv.label : c0.lm[0][0];
    state.city = c0;
    state.city.data = data.cities.filter(function (c) { return c.key === c0.key; })[0];
    initMap();
    setCity(key, true);

    $('landmark').addEventListener('change', function () {
      var v = $('landmark').value;
      if (v === 'gps') { locate(true); return; }
      if (v === 'custom') { if (map) { var c = map.getCenter(); setAnchor([c.lng, c.lat], '自訂位置', false); } return; }
      var l = state.city.lm[+v]; setAnchor([l[1], l[2]], l[0], true);
    });
    $('hereBtn').addEventListener('click', function () { if (!map) return; var c = map.getCenter(); setAnchor([c.lng, c.lat], '自訂位置', false); state.sort = 'dist'; showList(); renderList(); });
    $('sortDist').addEventListener('click', function () { state.sort = 'dist'; renderList(); });
    $('sortStar').addEventListener('click', function () { state.sort = 'star'; state.shown = PAGE; renderList(); });
    $('sortRec').addEventListener('click', function () { state.sort = 'rec'; state.shown = PAGE; renderList(); });
    $('grip').addEventListener('click', function () { setSheet(state.sheet === 'mid' ? 'big' : state.sheet === 'big' ? 'small' : 'mid'); });
    $('aboutBtn').addEventListener('click', openAbout);
    $('aboutClose').addEventListener('click', function () { $('about').hidden = true; $('aboutBtn').focus(); });
    $('about').addEventListener('click', function (e) { if (e.target === $('about')) $('about').hidden = true; });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { $('about').hidden = true; if (!$('wheel').hidden && !wz.busy) wzClose(); } });
    $('wheelBtn').addEventListener('click', wzOpen);
    $('wheelClose').addEventListener('click', function () { if (!wz.busy) wzClose(); });
    $('wheel').addEventListener('click', function (e) { if (e.target === $('wheel') && !wz.busy) wzClose(); });
    $('wzGo').addEventListener('click', wzSpin); $('wzHub').addEventListener('click', wzSpin);
    $('wzAll').addEventListener('click', function () { wz.off = {}; wz.seen = {}; wzRender(); });
    $('wzSwap').addEventListener('click', wzSwap);
    $('wzUnk').addEventListener('change', function () { wz.unk = $('wzUnk').checked; wz.seen = {}; try { localStorage.setItem('meishi-unk', wz.unk ? '1' : '0'); } catch (e) { /* private mode */ } wzRender(); });
    renderInstall(); installTip();
    window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); installEvt = e; renderInstall(); });
    window.addEventListener('appinstalled', function () { installEvt = null; renderInstall(); var t = $('installTip'); if (t) t.remove(); });
    if (SITE && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () { /* the site still works without it */ });
    var hiddenAt = 0;
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { hiddenAt = Date.now(); return; }
      if (SITE && VER && hiddenAt && Date.now() - hiddenAt > 10 * 60000) checkUpdate();
    });
    if (gpsAvailable()) {
      $('gpsBtn').hidden = false; $('gpsBtn').textContent = '用 GPS 定位';
      $('gpsBtn').addEventListener('click', function () { locate(true); });
      // Opening the site asks for the position right away, so the first screen is already "what is near me".
      if (SITE) {
        locate(false);
        document.addEventListener('visibilitychange', function () {
          if (!document.hidden && gps.ok && state.anchorLabel === GPS_LABEL && Date.now() - gps.last > 120000) locate(false);
        });
      }
    }
  }

  // ---------- GPS ----------
  // An embedded page is not given location access, so GPS is offered only when the page is opened directly.
  function gpsAvailable() {
    var framed = false; try { framed = window.self !== window.top; } catch (e) { framed = true; }
    return !framed && !!navigator.geolocation;
  }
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
      var cd = state.data.cities.filter(function (x) { return x.key === c.key; })[0];
      (cd ? cd.shops : []).forEach(function (s) { if (s.x != null) { var d = dist(ll, [s.x, s.y]); if (d < bd) { bd = d; best = c; } } });
    });
    return { city: best, d: bd };
  }
  function locate(manual) {
    if (gps.busy || !gpsAvailable()) return;
    gps.busy = true; $('gpsBtn').textContent = '定位中…';
    navigator.geolocation.getCurrentPosition(function (p) {
      gps.busy = false; gps.ok = true; gps.last = Date.now(); $('gpsBtn').textContent = '重新定位';
      var ll = [p.coords.longitude, p.coords.latitude], n = nearestCity(ll);
      if (!n.city || n.d > 30000) {
        toast('你現在的位置不在六都的資料範圍內，先顯示' + state.city.name + '。');
        setAnchor(state.anchor, state.anchorLabel === GPS_LABEL ? '自訂位置' : state.anchorLabel, false);
        return;
      }
      if (n.city.key !== state.city.key) { state.anchor = ll; state.anchorLabel = GPS_LABEL; setCity(n.city.key, true); }
      state.sort = 'dist'; showList();
      setAnchor(ll, GPS_LABEL, true);
      if (p.coords.accuracy > 300) toast('定位誤差約 ' + Math.round(p.coords.accuracy / 50) * 50 + ' 公尺，可以拖曳藍色圓點修正。', 5000);
    }, function (err) {
      gps.busy = false; $('gpsBtn').textContent = '用 GPS 定位';
      if (state.anchorLabel === GPS_LABEL) setAnchor(state.anchor, state.anchorLabel, false);
      if (err && err.code === 1) { if (manual) toast('沒有拿到定位權限。請到 iPhone 的「設定 > 隱私權與安全性 > 定位服務」確認瀏覽器可以使用位置，再按一次。', 9000); }
      else toast('暫時抓不到位置，請稍後再按一次「用 GPS 定位」。');
    }, { enableHighAccuracy: true, timeout: 12000, maximumAge: manual ? 0 : 30000 });
  }

  fetch('shops.json' + (VER ? '?v=' + VER : '')).then(function (r) { if (!r.ok) throw new Error('data ' + r.status); return r.json(); }).then(boot).catch(function (e) {
    $('mapMsg').textContent = '資料沒有載入成功，請重新整理頁面';
    $('list').appendChild(h('li', { class: 'empty', text: '資料沒有載入成功（' + e.message + '）' }));
  });
})();
