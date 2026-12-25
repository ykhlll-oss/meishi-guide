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
  var CATS = ['全部', '飯類', '麵食', '湯與羹', '小吃', '早餐', '火鍋燒肉', '甜點飲料', '夜市'];
  var LS_KEY = 'meishi-guide-v1', MINE_KEY = 'meishi-mine-v1', MINE_CAT = '我存的';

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

  var state = { data: null, city: null, cat: '全部', sort: 'dist', anchor: null, anchorLabel: '', sel: null, sheet: 'mid' };
  var map = null, meMarker = null, protocol = null, loadedTiles = {}, mapReady = false;
  // SITE: served as an ordinary website (not embedded), where binary files and GPS are available.
  var SITE = document.documentElement.getAttribute('data-site') === '1';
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
      ? { land: '#1a211f', water: '#10303d', green: '#1f3128', edu: '#222a2b', road: '#3a4541', casing: '#242c29', mw: '#7a6527', pr: '#57503a', rail: '#59625e', bound: '#5d6a64', label: '#aab6b0', place: '#d5ddd8', halo: '#1a211f', pin: '#ff5a6e', pinInk: '#1a0a0d', pinStroke: '#1a211f', shopLabel: '#f0f4f1', mine: '#45c9a5' }
      : { land: '#eef0ea', water: '#b5d5e3', green: '#d2e5c4', edu: '#e8e6da', road: '#ffffff', casing: '#cdd2cc', mw: '#f2cf72', pr: '#fbe7ae', rail: '#a3aaa6', bound: '#93a09a', label: '#55615b', place: '#2c3a35', halo: '#ffffff', pin: '#d5233b', pinInk: '#ffffff', pinStroke: '#ffffff', shopLabel: '#17231f', mine: '#0b7a60' };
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
    return cityShops().filter(function (s) { return state.cat === '全部' || state.cat === MINE_CAT || s.cat === state.cat; });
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
      features: filtered().filter(function (s) { return s.x != null && s.pos > 0; }).map(function (s) {
        return { type: 'Feature', geometry: { type: 'Point', coordinates: [s.x, s.y] }, properties: { id: s.id, n: s.n, pos: s.pos, lab: s.pos > 1 ? String(s.pos) : '', ap: s.p === 'approx' ? 1 : 0 } };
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
    var base = ['interpolate', ['linear'], ['get', 'pos'], 1, 7, 4, 10, 10, 13.5, 25, 17];
    function rad(extra) { return ['interpolate', ['linear'], ['zoom'], 10, ['+', extra, ['*', 0.55, base]], 14, ['+', extra, base], 17, ['+', extra, ['*', 1.25, base]]]; }
    var radius = rad(0);
    try {
      map = new maplibregl.Map({
        container: 'map', attributionControl: false, dragRotate: false, pitchWithRotate: false, minZoom: 6, maxZoom: 18.4,
        maxBounds: [[118.2, 21.0], [123.4, 26.2]], center: state.anchor, zoom: 14.6,
        localIdeographFontFamily: '"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif',
        style: {
          version: 8, glyphs: 'glyph://{fontstack}/{range}',
          sources: { shops: { type: 'geojson', data: shopFeatures() }, mine: { type: 'geojson', data: mineFeatures() } },
          layers: [
            { id: 'bg', type: 'background', paint: { 'background-color': P.land } },
            { id: 'shop-approx', type: 'circle', source: 'shops', filter: ['==', ['get', 'ap'], 1], paint: { 'circle-radius': rad(5), 'circle-color': P.pin, 'circle-opacity': 0.18 } },
            { id: 'mine-ring', type: 'circle', source: 'mine', layout: { 'circle-sort-key': ['get', 'q'] }, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, ['case', ['==', ['get', 'q'], 1], 3.5, 2.5], 14, ['case', ['==', ['get', 'q'], 1], 6, 4.5], 17, ['case', ['==', ['get', 'q'], 1], 8, 6]], 'circle-color': P.halo, 'circle-opacity': ['case', ['==', ['get', 'q'], 1], 1, 0.55], 'circle-stroke-color': P.mine, 'circle-stroke-opacity': ['case', ['==', ['get', 'q'], 1], 1, 0.4], 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 10, 1.6, 14, ['case', ['==', ['get', 'q'], 1], 3, 2]] } },
            { id: 'mine-name', type: 'symbol', source: 'mine', minzoom: 15, filter: ['==', ['get', 'q'], 1], layout: { 'text-field': ['get', 'n'], 'text-font': ['Noto Sans Regular'], 'text-size': 11.5, 'text-offset': [0, 1.1], 'text-anchor': 'top', 'text-optional': true, 'text-max-width': 8 }, paint: { 'text-color': P.mine, 'text-halo-color': P.halo, 'text-halo-width': 1.6 } },
            { id: 'shop-circle', type: 'circle', source: 'shops', layout: { 'circle-sort-key': ['get', 'pos'] }, paint: { 'circle-radius': radius, 'circle-color': P.pin, 'circle-stroke-color': P.pinStroke, 'circle-stroke-width': 1.6, 'circle-opacity': ['case', ['==', ['get', 'ap'], 1], 0.6, 0.95] } },
            { id: 'shop-sel', type: 'circle', source: 'shops', filter: ['==', ['get', 'id'], ''], paint: { 'circle-radius': rad(5), 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': P.shopLabel, 'circle-stroke-width': 2.5 } },
            { id: 'shop-count', type: 'symbol', source: 'shops', minzoom: 12, layout: { 'text-field': ['get', 'lab'], 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-allow-overlap': true, 'text-ignore-placement': true }, paint: { 'text-color': P.pinInk } },
            { id: 'shop-name', type: 'symbol', source: 'shops', minzoom: 14, layout: { 'text-field': ['get', 'n'], 'text-font': ['Noto Sans Regular'], 'text-size': 12, 'text-offset': [0, 1.5], 'text-anchor': 'top', 'text-optional': true, 'symbol-sort-key': ['-', 0, ['get', 'pos']], 'text-max-width': 8 }, paint: { 'text-color': P.shopLabel, 'text-halo-color': P.halo, 'text-halo-width': 1.6 } }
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
      if (!f.length) {
        var g = map.queryRenderedFeatures(b, { layers: ['mine-ring'] });
        if (g.length) openMinePlace(minePts[g[0].properties.i], false);
        return;
      }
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
    if (s) { s.setData(shopFeatures()); refreshMine(); }
    else map.once('load', refreshMap);
  }
  function setSel(id) {
    state.sel = id;
    if (map && map.getLayer('shop-sel')) map.setFilter('shop-sel', ['==', ['get', 'id'], id || '']);
  }

  // Show the anchor together with the nearest few pinned shops, so the first view is never an empty map.
  function viewAround(animate) {
    if (!map) return;
    var near = filtered().filter(function (s) { return s.x != null && s.pos > 0; }).map(function (s) { return { s: s, d: dist(state.anchor, [s.x, s.y]) }; })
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
    state.cat = '全部'; setSel(null);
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
      box.appendChild(h('button', { type: 'button', 'aria-pressed': c === state.cat ? 'true' : 'false', on: { click: function () { state.cat = c; renderCats(); refreshMap(); showList(); renderList(); } } }, [c]));
    });
    if (minePts.length) box.appendChild(h('button', { type: 'button', class: 'minechip', 'aria-pressed': state.cat === MINE_CAT ? 'true' : 'false', on: { click: function () { state.cat = MINE_CAT; renderCats(); refreshMap(); showList(); renderList(); } } }, [MINE_CAT, h('small', { text: String(minePts.length) })]));
  }

  // ---------- list ----------
  function row(s, d) {
    var pf = platforms(s);
    var badges = [];
    if (mineMatch[s.id]) badges.push(h('span', { class: 'badge ' + (badList(mineMatch[s.id].list) ? 'minebad' : 'mine'), text: badList(mineMatch[s.id].list) ? '你標過難吃' : '你存過' }));
    if (s.loc) badges.push(h('span', { class: 'badge local', text: '自稱在地人 ' + s.loc }));
    pf.forEach(function (p) { badges.push(h('span', { class: 'badge', text: p })); });
    if (s.neg) badges.push(h('span', { class: 'badge neg', text: '負評 ' + s.neg }));
    if (s.p === 'multi') badges.push(h('span', { class: 'badge warn', text: '多家分店' }));
    if (s.note) badges.push(h('span', { class: 'badge warn', text: '可能已停業' }));
    var sub = [s.dish, s.d].filter(Boolean).join('・');
    var right;
    if (d != null) right = h('div', { class: 'dist' }, [(s.p === 'approx' ? '約 ' : '') + fmtDist(d), h('small', { text: s.p === 'approx' ? '大概位置' : walk(d) })]);
    else right = h('div', { class: 'dist' }, [h('small', { text: s.pos === 0 ? '' : s.p === 'multi' ? '未標示' : '位置待查' })]);
    return h('li', null, [h('button', { class: 'row', type: 'button', on: { click: function () { openDetail(s.id, true); } } }, [
      s.pos ? h('span', { class: 'rec' }, [h('b', { text: String(s.pos) }), h('i', { text: '則推薦' })]) : h('span', { class: 'rec zero' }, [h('b', { text: s.neg ? String(s.neg) : '–' }), h('i', { text: s.neg ? '則負評' : '僅提及' })]),
      h('span', null, [h('h3', { text: s.n }), sub ? h('p', { text: sub }) : null, h('div', { class: 'badges' }, badges)]),
      right
    ])]);
  }
  function renderList() {
    if (!state.city) return;
    if (state.cat === MINE_CAT) { renderMineList(); return; }
    var all = filtered();
    var onMap = all.filter(function (s) { return s.x != null && s.pos > 0; }).map(function (s) { return { s: s, d: dist(state.anchor, [s.x, s.y]) }; });
    var off = all.filter(function (s) { return s.x == null && s.pos > 0; }).sort(function (a, b) { return b.pos - a.pos; });
    var noRec = all.filter(function (s) { return s.pos === 0; }).sort(function (a, b) { return b.neg - a.neg; });
    onMap.sort(state.sort === 'dist' ? function (a, b) { return a.d - b.d; } : function (a, b) { return b.s.pos - a.s.pos || a.d - b.d; });
    var list = $('list'); list.textContent = '';
    onMap.forEach(function (o) { list.appendChild(row(o.s, o.d)); });
    if (off.length) {
      list.appendChild(h('li', { class: 'sep', text: '以下 ' + off.length + ' 家還沒辦法標在地圖上（報導沒寫位置，或有多家分店）' }));
      off.forEach(function (s) { list.appendChild(row(s, null)); });
    }
    if (noRec.length) {
      list.appendChild(h('li', { class: 'sep', text: '以下 ' + noRec.length + ' 家有被點名，但沒有正面推薦（只有負評或中性留言），不標在地圖上' }));
      noRec.forEach(function (s) { list.appendChild(row(s, null)); });
    }
    if (!all.length) list.appendChild(h('li', { class: 'empty', text: '這個類別目前沒有資料' }));
    var km = 1, near = onMap.filter(function (o) { return o.d <= 1000; }).length;
    if (near < 3) { var n2 = onMap.filter(function (o) { return o.d <= 2000; }).length; if (n2 > near) { km = 2; near = n2; } }
    $('count').textContent = state.sort === 'dist' ? km + ' 公里內 ' + near + ' 家，全' + state.city.name + ' ' + (onMap.length + off.length) + ' 家' : state.city.name + '共 ' + (onMap.length + off.length) + ' 家';
    $('sortDist').setAttribute('aria-pressed', state.sort === 'dist' ? 'true' : 'false');
    $('sortRec').setAttribute('aria-pressed', state.sort === 'rec' ? 'true' : 'false');
    $('listFoot').textContent = '推薦數是新聞報導中點名這家店的網友留言則數。';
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
    var pf = platforms(s), usedArts = [];
    s.m.forEach(function (m) { if (usedArts.indexOf(m.a) < 0) usedArts.push(m.a); });
    var sum = h('p', { class: 'sum' }, [h('b', { text: String(s.pos) }), ' 則推薦', s.neg ? '、' + s.neg + ' 則負評' : '', '，討論出自 ' + pf.join('、') + '（' + usedArts.length + ' 篇報導轉述）', s.loc ? '。其中 ' + s.loc + ' 則的留言者自稱在地人或常客。' : '。']);
    v.appendChild(sum);
    var q = encodeURIComponent(s.n + ' ' + state.city.full + (s.d ? ' ' + s.d : ''));
    v.appendChild(h('div', { class: 'acts' }, [h('a', { href: 'https://www.google.com/maps/search/?api=1&query=' + q, target: '_blank', rel: 'noopener', text: '在 Google 地圖查這家店' })]));
    if (mineMatch[s.id]) v.appendChild(h('p', { class: 'note minenote', text: badList(mineMatch[s.id].list) ? '你把這家放在「' + mineMatch[s.id].list + '」清單裡' + (mineMatch[s.id].note ? '：' + mineMatch[s.id].note : '') + '。' : '這家也在你存的清單裡' + (mineMatch[s.id].list ? '（' + mineMatch[s.id].list + '）' : '') + '。' }));
    if (s.note) v.appendChild(h('p', { class: 'note alert', text: s.note }));
    if (s.p === 'approx') v.appendChild(h('p', { class: 'note', text: '地圖上是大概位置（' + (s.pn || '附近') + '），報導沒有寫確切地址。' }));
    else if (s.p === 'multi') v.appendChild(h('p', { class: 'note', text: '這家有多家分店，留言沒有指明哪一家，所以沒有標在地圖上。' }));
    else if (s.p === 'none') v.appendChild(h('p', { class: 'note', text: '報導沒有寫位置，也還對不到地圖資料' + (s.hint ? '。線索：' + s.hint : '') + '。' }));
    else if (s.pn && s.pn !== s.n) v.appendChild(h('p', { class: 'note', text: '地圖位置對應的店名：' + s.pn }));
    var ql = h('ul', { class: 'quotes' });
    s.m.slice().sort(function (a, b) { return (b.s - a.s) || (b.l - a.l); }).forEach(function (m) {
      var a = arts[m.a];
      var who = [h('span', { text: (m.u ? m.u : '網友') + '・' + a.pf })];
      if (m.l) who.push(h('span', { class: 'badge local', text: '自稱在地人' }));
      if (m.s < 0) who.push(h('span', { class: 'badge neg', text: '負評' }));
      ql.appendChild(h('li', { class: m.s < 0 ? 'neg' : m.s === 0 ? 'neu' : '' }, [m.q ? h('q', { text: m.q }) : h('span', { text: m.s < 0 ? '（點名但評價不佳）' : '（點名推薦）' }), h('div', { class: 'who' }, who)]));
    });
    v.appendChild(ql);
    v.appendChild(h('h4', { class: 'sub', text: '出處' }));
    var sl = h('ul', { class: 'srcs' });
    usedArts.forEach(function (i) {
      var a = arts[i];
      var link = /^https:\/\//.test(a.u) ? h('a', { href: a.u, target: '_blank', rel: 'noopener', text: a.t || a.u }) : h('span', { text: a.t });
      sl.appendChild(h('li', null, [link, h('span', { text: [a.via + ' 報導', '轉述 ' + a.pf + ' 討論', a.dt].filter(Boolean).join('・') })]));
    });
    v.appendChild(sl);
    v.appendChild(h('p', { class: 'foot', text: '引言是從報導摘錄的留言，可能和原文略有出入。店家資訊會變動，出發前請再確認。' }));
    $('listView').hidden = true; v.hidden = false; v.scrollTop = 0;
    if (state.sheet === 'small') setSheet('mid');
    if (map && s.x != null && fly) map.flyTo({ center: [s.x, s.y], zoom: Math.max(map.getZoom(), 15.5), duration: 600 });
  }

  // ---------- sheet + about ----------
  function setSheet(v) {
    state.sheet = v;
    document.body.classList.toggle('sheet-big', v === 'big');
    document.body.classList.toggle('sheet-small', v === 'small');
    if (map) setTimeout(function () { map.resize(); }, 60);
  }
  function renderAbout() {
    var shops = 0, arts = 0, pf = {};
    state.data.cities.forEach(function (c) { shops += c.shops.length; arts += c.articles.length; c.articles.forEach(function (a) { pf[a.pf] = (pf[a.pf] || 0) + 1; }); });
    var pfs = Object.keys(pf).sort(function (a, b) { return pf[b] - pf[a]; }).map(function (k) { return k + ' ' + pf[k] + ' 篇'; }).join('、');
    var b = $('aboutBody');
    b.appendChild(h('p', { text: '目前收錄六都 ' + shops + ' 家店，來自 ' + arts + ' 篇新聞報導轉述的網友討論（' + pfs + '）。' }));
    b.appendChild(h('ul', null, [
      h('li', { text: '只收網友在討論串裡點名的店，不收部落客、網紅或媒體自己挑的名單。' }),
      h('li', { text: '這一版讀的是新聞對討論串的轉述，還不是 PTT、Dcard、Threads 的原始留言，所以每家店的推薦則數偏少。' }),
      h('li', { text: '留言者有自稱在地人或常客時，會標上「自稱在地人」；沒有標的只代表報導沒有提到。' }),
      h('li', { text: '引言是摘錄，可能和原文略有出入，請點出處看報導。' }),
      h('li', { text: '多數討論在 2015 到 2026 年之間，店家可能已經搬遷或歇業。' }),
      h('li', { text: '店家位置是用店名比對 Overture Maps 與 OpenStreetMap 的公開資料；只知道在哪個市場或夜市的，標為大概位置；對不到的只列在清單。' })
    ]));
  }

  // ---------- boot ----------
  function boot(data) {
    state.data = data;
    loadMine();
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
    $('sortRec').addEventListener('click', function () { state.sort = 'rec'; renderList(); });
    $('grip').addEventListener('click', function () { setSheet(state.sheet === 'mid' ? 'big' : state.sheet === 'big' ? 'small' : 'mid'); });
    $('aboutBtn').addEventListener('click', function () { $('about').hidden = false; $('aboutClose').focus(); });
    $('aboutClose').addEventListener('click', function () { $('about').hidden = true; $('aboutBtn').focus(); });
    $('about').addEventListener('click', function (e) { if (e.target === $('about')) $('about').hidden = true; });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { $('about').hidden = true; if ($('mine')) $('mine').hidden = true; } });
    if ($('mineBtn')) {
      $('mineBtn').addEventListener('click', function () { mineStatus(''); $('mine').hidden = false; $('mineClose').focus(); });
      $('mineClose').addEventListener('click', function () { $('mine').hidden = true; $('mineBtn').focus(); });
      $('mine').addEventListener('click', function (e) { if (e.target === $('mine')) $('mine').hidden = true; });
      $('mineFile').addEventListener('change', function () { importMineFiles($('mineFile').files); });
      $('mineClear').addEventListener('click', function () { mine = { places: [], key: '' }; saveMine(); indexMine(); if (state.cat === MINE_CAT) state.cat = '全部'; renderCats(); refreshMine(); renderList(); mineStatus('已清除。'); });
    }

    if (SITE) bootLinkedMine();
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

  // ---------- my saved places ----------
  // Places the person saved elsewhere (for example a Google Maps list). They are read from a file the person picks
  // and kept in this browser only; nothing is sent anywhere.
  var mine = { places: [] }, minePts = [], mineMatch = {};
  function normName(t) {
    t = String(t == null ? '' : t); if (t.normalize) t = t.normalize('NFKC');
    return t.replace(/臺/g, '台').replace(/[\s·・\-－—_()（）「」『』【】\[\]、,，.。!！?？'"“”\/／|｜]/g, '').toLowerCase();
  }
  function loadMine() {
    try { var j = JSON.parse(localStorage.getItem(MINE_KEY) || 'null'); if (j && Array.isArray(j.places)) mine = { places: j.places.filter(function (p) { return p && typeof p.n === 'string'; }), key: typeof j.key === 'string' ? j.key : '' }; } catch (e) { /* none stored */ }
    indexMine();
  }
  function saveMine() { try { localStorage.setItem(MINE_KEY, JSON.stringify(mine)); return true; } catch (e) { return false; } }
  // Link saved places to shops in the guide: same name and close by, or exactly the same name when the saved place has no position.
  function indexMine() {
    mineMatch = {};
    minePts = mine.places.map(function (p, i) { return { i: i, n: p.n, x: isFinite(p.x) ? +p.x : null, y: isFinite(p.y) ? +p.y : null, list: p.list || '', note: p.note || '', u: p.u || '', q: p.q ? 1 : 0, shop: null }; });
    if (!state.data) return;
    state.data.cities.forEach(function (c) { c.shops.forEach(function (s) { if (s.k == null) s.k = normName(s.n); }); });
    minePts.forEach(function (p) {
      var k = normName(p.n); if (k.length < 2) return;
      state.data.cities.forEach(function (c) {
        c.shops.forEach(function (s) {
          if (p.shop) return;
          var sk = s.k;
          var hit = sk === k || (sk.length >= 2 && k.indexOf(sk) >= 0) || (k.length >= 3 && sk.indexOf(k) >= 0);
          if (!hit) return;
          var both = p.x != null && s.x != null, dd = both ? dist([p.x, p.y], [s.x, s.y]) : null;
          // close by with a matching name, or (when the saved position is only an estimate) exactly the same name in the same area
          if (both ? (dd < 150 || (!p.q && sk === k && k.length >= 3 && dd < 15000)) : sk === k) {
            p.shop = { city: c.key, id: s.id }; mineMatch[s.id] = p;
            if (s.x != null && (p.x == null || !p.q)) { p.x = s.x; p.y = s.y; p.q = 1; }
          }
        });
      });
    });
  }
  function mineFeatures() {
    return { type: 'FeatureCollection', features: minePts.filter(function (p) { return p.x != null && !(p.shop && state.city && shopOnMap(p.shop.id)); }).map(function (p) {
      return { type: 'Feature', geometry: { type: 'Point', coordinates: [p.x, p.y] }, properties: { i: p.i, n: p.n, q: p.q } };
    }) };
  }
  // A saved place that already shows as a red pin in the current view is not drawn twice.
  function shopOnMap(id) { return cityShops().some(function (s) { return s.id === id && s.x != null && s.pos > 0; }); }
  function refreshMine() { if (map && map.getSource('mine')) map.getSource('mine').setData(mineFeatures()); }

  function parseCsv(text) {
    var rows = [], row = [], cur = '', q = false, i, ch;
    for (i = 0; i < text.length; i++) {
      ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"') q = true;
      else if (ch === ',') { row.push(cur); cur = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); cur = ''; rows.push(row); row = []; }
      else cur += ch;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    return rows;
  }
  // A Google Maps place link carries the place's map cell (an S2 cell id) in "!1s0x<hex>:0x<hex>"; its centre is the place's position.
  function s2ToLngLat(hex) {
    if (typeof BigInt !== 'function' || !/^[0-9a-f]{1,16}$/i.test(hex)) return null;
    var id = BigInt('0x' + hex), face = Number(id >> 61n);
    if (face > 5 || id === 0n) return null;
    var IJ = [[0, 1, 3, 2], [0, 2, 3, 1], [3, 2, 0, 1], [3, 1, 0, 2]], OR = [1, 0, 0, 3];
    var o = face & 1, i = 0, j = 0, k, pos, ij;
    for (k = 1; k <= 30; k++) {
      pos = Number((id >> BigInt(61 - 2 * k)) & 3n); ij = IJ[o][pos];
      i = i * 2 + (ij >> 1); j = j * 2 + (ij & 1); o ^= OR[pos];
    }
    function uv(n) { var t = (n + 0.5) / 1073741824; return t >= 0.5 ? (4 * t * t - 1) / 3 : (1 - 4 * (1 - t) * (1 - t)) / 3; }
    var u = uv(i), v = uv(j), p = [[1, u, v], [-u, 1, v], [-u, -v, 1], [-1, -v, -u], [v, -1, -u], [v, u, -1]][face];
    var d = 180 / Math.PI;
    return [Math.atan2(p[1], p[0]) * d, Math.atan2(p[2], Math.sqrt(p[0] * p[0] + p[1] * p[1])) * d];
  }
  function coordsFromUrl(u) {
    var m = /!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/.exec(u) || /[@=\/](-?\d{1,2}\.\d{3,}),\s*(-?\d{1,3}\.\d{3,})/.exec(u);
    if (m) return [parseFloat(m[2]), parseFloat(m[1]), 1];
    // The cell in a place link is where the place was first registered; for a good share of places that is kilometres off, so it only counts as an estimate.
    var f = /!1s0x([0-9a-f]+):0x[0-9a-f]+/i.exec(u), c = f ? s2ToLngLat(f[1]) : null;
    return c ? [c[0], c[1], 0] : null;
  }
  // Lists the person named as places to avoid.
  function badList(name) { return /難吃|地雷|不好吃|雷店/.test(name || ''); }
  function okLL(x, y) { return isFinite(x) && isFinite(y) && Math.abs(x) <= 180 && Math.abs(y) <= 90 && !(x === 0 && y === 0); }
  function safeUrl(u) { return typeof u === 'string' && /^https:\/\//.test(u) ? u.slice(0, 600) : ''; }
  // Accepts: a list file prepared for this guide, a Google "Saved Places.json" (GeoJSON), or a Google "Saved" list CSV.
  function parseMineFile(name, text) {
    var out = [], base = String(name || '').replace(/\.[^.]+$/, '');
    function add(n, x, y, list, note, u, q) {
      n = String(n == null ? '' : n).trim(); if (!n) return;
      var p = { n: n.slice(0, 80), list: String(list || '').slice(0, 40), note: String(note || '').trim().slice(0, 200), u: safeUrl(u) };
      if (okLL(x, y)) { p.x = Math.round(x * 1e6) / 1e6; p.y = Math.round(y * 1e6) / 1e6; p.q = q ? 1 : 0; }
      out.push(p);
    }
    var t = text.replace(/^\ufeff/, '').trim();
    if (t[0] === '{' || t[0] === '[') {
      var j = JSON.parse(t);
      if (j && Array.isArray(j.places) && Array.isArray(j.lists)) j.places.forEach(function (a) {
        // compact form: [name, lng, lat, list index, confirmed, note, place id]
        if (!Array.isArray(a)) return;
        var id = typeof a[6] === 'string' && /^[0-9a-f]+:[0-9a-f]+$/i.test(a[6]) ? a[6].split(':') : null;
        add(a[0], a[1] == null ? NaN : +a[1], a[2] == null ? NaN : +a[2], j.lists[a[3]], a[5], id ? 'https://www.google.com/maps/place/' + encodeURIComponent(String(a[0])) + '/data=!4m2!3m1!1s0x' + id[0] + ':0x' + id[1] : '', a[4]);
      });
      else if (j && Array.isArray(j.places)) j.places.forEach(function (p) { if (p) add(p.n, p.x == null ? NaN : +p.x, p.y == null ? NaN : +p.y, p.list, p.note, p.u, p.q); });
      else if (j && Array.isArray(j.features)) j.features.forEach(function (f) {
        var pr = (f && f.properties) || {}, loc = pr.location || pr.Location || {}, g = f && f.geometry, c = g && g.coordinates;
        var x = c ? +c[0] : NaN, y = c ? +c[1] : NaN, url = pr.google_maps_url || pr['Google Maps URL'] || '';
        if (!okLL(x, y)) { var geo = loc['Geo Coordinates']; if (geo) { x = +geo.Longitude; y = +geo.Latitude; } }
        if (!okLL(x, y)) { var cu = coordsFromUrl(url); if (cu) { x = cu[0]; y = cu[1]; } }
        add(loc.name || loc['Business Name'] || pr.Title || pr.name || loc.address, x, y, pr.list || base, pr.Comment || pr.note, url, 1);
      });
      else throw new Error('看不懂這個 JSON 檔的格式');
      return out;
    }
    var rows = parseCsv(t), hi = -1, col = {};
    rows.some(function (r, i) {
      var low = r.map(function (c) { return c.trim().toLowerCase(); });
      var ti = low.indexOf('title') >= 0 ? low.indexOf('title') : low.indexOf('標題');
      if (ti < 0) return false;
      hi = i; col.t = ti;
      col.n = low.indexOf('note') >= 0 ? low.indexOf('note') : low.indexOf('附註');
      col.u = low.indexOf('url') >= 0 ? low.indexOf('url') : low.indexOf('網址');
      col.c = low.indexOf('comment') >= 0 ? low.indexOf('comment') : low.indexOf('留言');
      return true;
    });
    if (hi < 0) throw new Error('這個 CSV 沒有 Title 欄位');
    rows.slice(hi + 1).forEach(function (r) {
      var u = col.u >= 0 ? (r[col.u] || '') : '', cu = coordsFromUrl(u);
      var title = r[col.t] || '';
      if (!title && u) { var m = /\/maps\/place\/([^\/]+)/.exec(u); if (m) { try { title = decodeURIComponent(m[1].replace(/\+/g, ' ')); } catch (e) { title = ''; } } }
      add(title, cu ? cu[0] : NaN, cu ? cu[1] : NaN, base, [col.n >= 0 ? r[col.n] : '', col.c >= 0 ? r[col.c] : ''].filter(Boolean).join(' '), u, cu ? cu[2] : 0);
    });
    return out;
  }
  function mineStatus(msg) {
    var sure = minePts.filter(function (p) { return p.x != null && p.q; }).length, est = minePts.filter(function (p) { return p.x != null && !p.q; }).length, both = minePts.filter(function (p) { return p.shop; }).length;
    $('mineStat').textContent = (msg ? msg + ' ' : '') + (minePts.length ? '目前有 ' + minePts.length + ' 個地點：' + sure + ' 個位置已確認' + (est ? '，' + est + ' 個位置是推算的、可能不準' : '') + '；' + both + ' 個同時是在地人點名的店。' : '目前還沒有匯入任何地點。');
    $('mineClear').hidden = !minePts.length;
  }
  function importMineFiles(files) {
    var list = Array.prototype.slice.call(files || []), added = 0, bad = [];
    if (!list.length) return;
    Promise.all(list.map(function (f) {
      return new Promise(function (res) {
        var fr = new FileReader();
        fr.onload = function () { try { res({ name: f.name, places: parseMineFile(f.name, String(fr.result)) }); } catch (e) { bad.push(f.name + '（' + e.message + '）'); res(null); } };
        fr.onerror = function () { bad.push(f.name); res(null); };
        fr.readAsText(f);
      });
    })).then(function (results) {
      var at = {}; mine.places.forEach(function (p, i) { at[normName(p.n) + '|' + (p.list || '')] = i; });
      results.forEach(function (r) { if (r) r.places.forEach(function (p) { var k = normName(p.n) + '|' + p.list; if (at[k] == null) { at[k] = mine.places.length; mine.places.push(p); added++; } else mine.places[at[k]] = p; }); });
      var kept = saveMine(); indexMine(); renderCats(); refreshMine(); renderList();
      mineStatus('新增 ' + added + ' 個地點。' + (bad.length ? '讀不了：' + bad.join('、') + '。' : '') + (kept ? '' : '這個瀏覽器不讓網頁存資料，關掉頁面後要重新匯入。'));
      $('mineFile').value = '';
    });
  }
  function mineRow(p, d) {
    var badges = [];
    if (p.list) badges.push(h('span', { class: 'badge' + (badList(p.list) ? ' minebad' : ''), text: p.list }));
    if (p.shop) badges.push(h('span', { class: 'badge local', text: '在地人也點名' }));
    return h('li', null, [h('button', { class: 'row', type: 'button', on: { click: function () { openMinePlace(p, true); } } }, [
      h('span', { class: 'rec mine' }, [h('b', { text: '存' })]),
      h('span', null, [h('h3', { text: p.n }), p.note ? h('p', { text: p.note }) : null, h('div', { class: 'badges' }, badges)]),
      h('div', { class: 'dist' }, d != null ? [(p.q ? '' : '約 ') + fmtDist(d), h('small', { text: p.q ? walk(d) : '位置未確認' })] : [h('small', { text: '位置待查' })])
    ])]);
  }
  function renderMineList() {
    function byDist(q) { return minePts.filter(function (p) { return p.x != null && p.q === q; }).map(function (p) { return { p: p, d: dist(state.anchor, [p.x, p.y]) }; }).sort(function (a, b) { return a.d - b.d; }); }
    var on = byDist(1), est = byDist(0);
    var off = minePts.filter(function (p) { return p.x == null; });
    var list = $('list'); list.textContent = '';
    on.slice(0, 120).forEach(function (o) { list.appendChild(mineRow(o.p, o.d)); });
    if (on.length > 120) list.appendChild(h('li', { class: 'sep', text: '只列出離你最近的 120 個，其餘 ' + (on.length - 120) + ' 個請在地圖上看，或移動位置後再看' }));
    if (est.length) {
      list.appendChild(h('li', { class: 'sep', text: '以下 ' + est.length + ' 個的位置是推算的，可能差到幾公里（地圖上是淡色小圈），請點進去用 Google 地圖確認' }));
      est.slice(0, 60).forEach(function (o) { list.appendChild(mineRow(o.p, o.d)); });
    }
    if (off.length) {
      list.appendChild(h('li', { class: 'sep', text: '以下 ' + off.length + ' 個地點的檔案裡沒有座標，還標不出位置' }));
      off.slice(0, 60).forEach(function (p) { list.appendChild(mineRow(p, null)); });
    }
    if (!minePts.length) list.appendChild(h('li', { class: 'empty', text: '還沒有匯入地點' }));
    var near = on.filter(function (o) { return o.d <= 2000; }).length;
    $('count').textContent = '我存的 ' + minePts.length + ' 個地點，2 公里內 ' + near + ' 個';
    $('listFoot').textContent = '這些地點只存在這個瀏覽器裡。';
  }
  function openMinePlace(p, fly) {
    if (!p) return;
    setSel(null);
    var d = p.x != null ? dist(state.anchor, [p.x, p.y]) : null;
    var v = $('detailView'); v.textContent = '';
    v.appendChild(h('button', { class: 'back', type: 'button', text: '‹ 回到清單', on: { click: showList } }));
    v.appendChild(h('div', { class: 'dhead' }, [
      h('div', null, [h('h2', { text: p.n }), h('p', { text: '你存的地點' + (p.list ? '・' + p.list : '') })]),
      d != null ? h('div', { class: 'dist' }, [(p.q ? '' : '約 ') + fmtDist(d), h('small', { text: p.q ? '離「我」' : '位置未確認' })]) : null
    ]));
    if (p.note) v.appendChild(h('p', { class: 'sum', text: p.note }));
    if (p.x != null && !p.q) v.appendChild(h('p', { class: 'note alert', text: 'Google 的匯出檔沒有座標，這個位置是從連結推算的，可能差到幾公里。請按下面的按鈕用 Google 地圖看正確位置。' }));
    var acts = [h('a', { href: p.u || 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(p.n), target: '_blank', rel: 'noopener', text: '在 Google 地圖開啟' })];
    if (p.shop) acts.push(h('button', { class: 'primary', type: 'button', text: '看在地人怎麼說', on: { click: function () {
      if (p.shop.city !== state.city.key) setCity(p.shop.city, true);
      state.cat = '全部'; renderCats(); refreshMap(); openDetail(p.shop.id, true);
    } } }));
    v.appendChild(h('div', { class: 'acts' }, acts));
    if (p.x == null) v.appendChild(h('p', { class: 'note', text: '匯入的檔案裡沒有這個地點的座標，所以沒有標在地圖上。' }));
    $('listView').hidden = true; v.hidden = false; v.scrollTop = 0;
    if (state.sheet === 'small') setSheet('mid');
    if (fly && map && p.x != null && p.q) map.easeTo({ center: [p.x, p.y], zoom: Math.max(map.getZoom(), 15.5), duration: 500 });
  }

  // ---------- private link ----------
  // The person's own list can sit on the site as an encrypted file. The key is in the link they were given (after "#mine="),
  // which browsers never send to the server; the list is decrypted here and kept in this browser.
  function b64uBytes(t) {
    t = t.replace(/-/g, '+').replace(/_/g, '/'); while (t.length % 4) t += '=';
    var bin = atob(t), u = new Uint8Array(bin.length), i;
    for (i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u;
  }
  function loadLinkedMine(key) {
    if (!window.crypto || !crypto.subtle || !window.TextDecoder) return Promise.reject(new Error('這個瀏覽器不支援解密'));
    return fetch('mine.enc', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('找不到清單檔'); return r.arrayBuffer(); }).then(function (buf) {
      var u = new Uint8Array(buf);
      return crypto.subtle.importKey('raw', b64uBytes(key), { name: 'AES-GCM' }, false, ['decrypt']).then(function (k) {
        return crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, k, u.slice(12));
      });
    }).then(function (plain) {
      var places = parseMineFile('我的清單.json', new TextDecoder().decode(plain));
      places.forEach(function (p) { p.s = 1; });
      mine = { places: mine.places.filter(function (p) { return !p.s; }).concat(places), key: key };
      saveMine(); indexMine(); renderCats(); refreshMine(); renderList();
      return places.length;
    });
  }
  function bootLinkedMine() {
    var m = /[#&]mine=([A-Za-z0-9_\-]{30,})/.exec(location.hash || ''), key = m ? m[1] : mine.key;
    if (!key) return;
    var had = minePts.length;
    loadLinkedMine(key).then(function (n) { if (m && !had) toast('已匯入你的清單，共 ' + n + ' 個地點。點「我存的」可以只看這些。', 7000); })
      .catch(function (e) { if (m) toast('你的清單沒有匯入成功（' + ((e && e.message) || '解不開') + '）。'); });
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

  fetch('shops.json').then(function (r) { if (!r.ok) throw new Error('data ' + r.status); return r.json(); }).then(boot).catch(function (e) {
    $('mapMsg').textContent = '資料沒有載入成功，請重新整理頁面';
    $('list').appendChild(h('li', { class: 'empty', text: '資料沒有載入成功（' + e.message + '）' }));
  });
})();
