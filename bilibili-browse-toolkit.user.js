// ==UserScript==
// @name         Bilibili 浏览增强
// @namespace    https://github.com/222zj/bilibili-browse-toolkit
// @version      1.0.1
// @description  B站增强：视频长按左键临时加速，倍速菜单插入自定义档位；首页「换一换」旁新增「查历史」按钮，回看被换掉的推荐。倍数、延时等均可配置。
// @author       cyzi
// @license      MIT
// @match        *://www.bilibili.com/
// @match        *://www.bilibili.com/index.html
// @match        *://www.bilibili.com/video/*
// @match        *://www.bilibili.com/bangumi/play/*
// @match        *://www.bilibili.com/list/*
// @match        *://www.bilibili.com/medialist/play/*
// @match        *://www.bilibili.com/cheese/play/*
// @match        *://www.bilibili.com/festival/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addStyle
// @run-at       document-idle
// @noframes
// ==/UserScript==

/* ==UserConfig==
Config:
  multiplier:
    title: 长按倍速
    description: 按住时使用的播放倍速，松开自动恢复。直接填数字，如 2 或 2.5，最小 0.1
    type: text
    default: '2'
    unit: 倍
  delay:
    title: 触发延时
    description: 按住多久才触发倍速，0 表示按下立即触发
    type: number
    default: 300
    min: 0
    max: 5000
    unit: 毫秒
  showBadge:
    title: 显示倍速角标
    description: 长按加速时在视频上方显示当前倍数
    type: checkbox
    default: true
  moveTolerance:
    title: 移动容差
    description: 按住后指针抖动超过此像素即取消长按
    type: number
    default: 12
    min: 2
    max: 80
    unit: 像素
  playIfPaused:
    title: 暂停时自动播放
    description: 视频处于暂停状态时长按会临时播放，松开还原暂停
    type: checkbox
    default: true
  menuExtraEnabled:
    title: 在倍速菜单里加自定义项
    description: 打开后把下面四个自定义倍速按倍率由大到小插进播放器自带的「倍速」菜单，点一下即用（不锁定原生倍速）
    type: checkbox
    default: true
  p1Rate:
    title: 自定义倍速 1
    description: 直接填数字，如 2.5；最小 0.1，填 0 会被修正为 0.1
    type: text
    default: '2.5'
    unit: 倍
  p2Rate:
    title: 自定义倍速 2
    description: 直接填数字，如 3；最小 0.1，填 0 会被修正为 0.1
    type: text
    default: '3'
    unit: 倍
  p3Rate:
    title: 自定义倍速 3
    description: 直接填数字，如 3.5；最小 0.1，填 0 会被修正为 0.1
    type: text
    default: '3.5'
    unit: 倍
  p4Rate:
    title: 自定义倍速 4
    description: 直接填数字，如 4；最小 0.1，填 0 会被修正为 0.1
    type: text
    default: '4'
    unit: 倍
  homeHistoryEnabled:
    title: 首页刷新历史
    description: 在首页「换一换」旁显示「查历史」按钮，记录被换掉的每一屏推荐；关闭后按钮与记录一起停用
    type: checkbox
    default: true
  historyRetentionHours:
    title: 记录保留时长
    description: 刷新记录保存多少小时，过期的自动丢弃。直接填数字，如 24 表示一天、168 表示一周
    type: number
    default: 24
    min: 1
    max: 720
    unit: 小时
==/UserConfig== */

(function () {
  'use strict';

  /* ============================== 配置 ============================== */

  const NS = 'bltk';
  // 沿用旧脚本的存储命名空间，升级后原有配置和记录不回丢
  const CFG_NS = 'bl_longpress_speed';
  const CFG_GROUP = 'Config';
  const CFG_KEY = 'config';

  const DEFAULTS = {
    multiplier: 2.0,
    delay: 300,
    showBadge: true,
    moveTolerance: 12,
    playIfPaused: true,
    menuExtraEnabled: true,
    p1Rate: 2.5,
    p2Rate: 3.0,
    p3Rate: 3.5,
    p4Rate: 4.0,
    homeHistoryEnabled: true,
    historyRetentionHours: 24
  };
  const CFG_KEYS = Object.keys(DEFAULTS);
  const SLOTS = [1, 2, 3, 4];
  const RATE_MIN = 0.1;
  const RATE_MAX = 16;

  function lsGet(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? undefined : JSON.parse(raw);
    } catch (_) { return undefined; }
  }

  function lsSet(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) { /* ignore */ }
  }

  function cfgRead(key) {
    let v;
    try {
      if (typeof GM_getValue === 'function') v = GM_getValue(`${CFG_GROUP}.${key}`, null);
    } catch (_) { /* ignore */ }
    if (v !== undefined && v !== null) return v;
    return lsGet(`${CFG_NS}:${CFG_GROUP}.${key}`);
  }

  function cfgWrite(key, value) {
    try {
      if (typeof GM_setValue === 'function') { GM_setValue(`${CFG_GROUP}.${key}`, value); return; }
    } catch (_) { /* ignore */ }
    lsSet(`${CFG_NS}:${CFG_GROUP}.${key}`, value);
  }

  function clampRate(n) {
    if (!Number.isFinite(n)) return DEFAULTS.multiplier;
    return Math.min(RATE_MAX, Math.max(RATE_MIN, Math.round(n * 100) / 100));
  }

  function toBool(v, fallback) {
    if (v === undefined || v === null || v === '') return fallback;
    if (typeof v === 'string') {
      const s = v.trim().toLowerCase();
      if (s === 'false' || s === '0' || s === 'no' || s === 'off') return false;
      if (s === 'true' || s === '1' || s === 'yes' || s === 'on') return true;
      return fallback;
    }
    return !!v;
  }

  function toNum(v, fallback) {
    if (v === undefined || v === null || v === '') return fallback;
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }

  function normalizeCfg(o) {
    const cfg = {
      multiplier: clampRate(toNum(o.multiplier, DEFAULTS.multiplier)),
      delay: Math.min(5000, Math.max(0, Math.round(toNum(o.delay, DEFAULTS.delay)))),
      showBadge: toBool(o.showBadge, DEFAULTS.showBadge),
      moveTolerance: Math.max(2, Math.min(80, Math.round(toNum(o.moveTolerance, DEFAULTS.moveTolerance)))),
      playIfPaused: toBool(o.playIfPaused, DEFAULTS.playIfPaused),
      menuExtraEnabled: toBool(o.menuExtraEnabled, DEFAULTS.menuExtraEnabled),
      homeHistoryEnabled: toBool(o.homeHistoryEnabled, DEFAULTS.homeHistoryEnabled),
      historyRetentionHours: Math.max(1, Math.min(720,
        Math.round(toNum(o.historyRetentionHours, DEFAULTS.historyRetentionHours) * 10) / 10))
    };
    for (const i of SLOTS) {
      cfg[`p${i}Rate`] = clampRate(toNum(o[`p${i}Rate`], DEFAULTS[`p${i}Rate`]));
    }
    return cfg;
  }

  const clampedWarned = new Set();
  const pendingWarns = [];
  let bootReady = false;

  function warnClampedRates(raw, fixed) {
    const msgs = [];
    const checks = [['multiplier', '长按倍速']];
    for (const i of SLOTS) checks.push([`p${i}Rate`, `自定义倍速${i}`]);
    for (const [key, label] of checks) {
      const rv = raw[key];
      if (rv === undefined || rv === null || rv === '') continue;
      const n = Number(rv);
      if (!Number.isFinite(n)) continue;
      if (n >= RATE_MIN && n <= RATE_MAX) { clampedWarned.delete(`${key}:${rv}`); continue; }
      const tag = `${key}:${rv}`;
      if (clampedWarned.has(tag)) continue;
      clampedWarned.add(tag);
      const why = n <= 0
        ? `不能填 ${rv}（0 或负数会让视频卡死）`
        : `超出 ${RATE_MIN}×–${RATE_MAX}× 范围`;
      msgs.push(`${label} ${why}，已按 ${fmtRate(fixed[key])} 生效`);
    }
    if (!msgs.length) return;
    if (!bootReady) { pendingWarns.push(...msgs); return; }
    toast(msgs.join('；'), 3200);
  }

  function flushPendingWarns() {
    bootReady = true;
    if (!pendingWarns.length) return;
    toast(pendingWarns.splice(0, pendingWarns.length).join('；'), 3200);
  }

  function readCfg() {
    const obj = {};
    let found = false;
    for (const k of CFG_KEYS) {
      const v = cfgRead(k);
      if (v !== undefined && v !== null) { obj[k] = v; found = true; }
    }
    // 旧版把全部配置塞在一条 JSON 里
    if (!found) {
      let legacy = null;
      try {
        if (typeof GM_getValue === 'function') legacy = GM_getValue(CFG_KEY, null);
      } catch (_) { /* ignore */ }
      if (legacy === undefined || legacy === null) legacy = lsGet(`${CFG_NS}:${CFG_KEY}`);
      let old = null;
      if (typeof legacy === 'string') {
        try { old = JSON.parse(legacy) || null; } catch (_) { old = null; }
      } else if (legacy && typeof legacy === 'object') {
        old = legacy;
      }
      if (old) Object.assign(obj, old);
    }
    const fixed = normalizeCfg(obj);
    warnClampedRates(obj, fixed);
    return fixed;
  }

  let cfg = readCfg();

  function updateCfg(patch) {
    cfg = normalizeCfg(Object.assign({}, cfg, patch));
    for (const k of CFG_KEYS) cfgWrite(k, cfg[k]);
    return cfg;
  }

  function syncCfgFromStore() {
    const fresh = readCfg();
    let changed = false;
    for (const k of CFG_KEYS) {
      if (cfg[k] !== fresh[k]) { changed = true; break; }
    }
    if (!changed) return false;
    cfg = fresh;
    return true;
  }

  /* ============================== 公共 UI ============================== */

  const PATH = (location && location.pathname) || '/';
  const IS_HOME = PATH === '/' || PATH === '/index.html';
  const IS_VIDEO = /^\/(video|bangumi\/play|list|medialist\/play|cheese\/play|festival)\//.test(PATH);

  function defer(fn) {
    try { setTimeout(fn, 0); return; } catch (_) { /* ignore */ }
    try {
      if (typeof Promise === 'function') Promise.resolve().then(fn).catch(() => {});
    } catch (_) { /* ignore */ }
  }

  function mk(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function getFullscreenEl() {
    return (
      document.fullscreenElement ||
      document.webkitFullscreenElement ||
      document.mozFullScreenElement ||
      document.msFullscreenElement ||
      null
    );
  }

  // 全屏时只有全屏元素的子树会被渲染，浮层必须挂在它内部
  function getHost() {
    const fs = getFullscreenEl();
    if (fs && fs !== document.documentElement && fs.tagName !== 'VIDEO') return fs;
    return document.documentElement;
  }

  function ensureOverlay(node, id) {
    if (!node) {
      node = document.createElement('div');
      node.id = id;
    }
    const host = getHost();
    if (node.parentNode !== host || host.lastChild !== node) host.appendChild(node);
    return node;
  }

  let toastEl = null;
  let toastTimer = 0;

  function toast(msg, ms) {
    toastEl = ensureOverlay(toastEl, `${NS}-toast`);
    toastEl.textContent = msg;
    toastEl.classList.add(`${NS}-on`);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (toastEl) toastEl.classList.remove(`${NS}-on`);
    }, Math.max(600, Number(ms) || 1800));
  }

  function fmtRate(rate) {
    const s = Number(rate).toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
    return `${s}×`;
  }

  /* ============================== 长按倍速 ============================== */

  const RATE_MENU_SEL = '.bpx-player-ctrl-playbackrate-menu, .bilibili-player-video-btn-speed-menu';
  const RATE_BTN_SEL = '.bpx-player-ctrl-playbackrate, .bilibili-player-video-btn-speed';
  const EXTRA_ATTR = 'data-bltk-rate';

  let pointerDown = false;

  function extraRates() {
    if (!cfg.menuExtraEnabled) return [];
    const out = [];
    for (const i of SLOTS) {
      const r = clampRate(cfg[`p${i}Rate`]);
      if (!out.includes(r)) out.push(r);
    }
    return out.sort((a, b) => b - a);
  }

  function itemRate(node) {
    if (!node) return NaN;
    for (const attrName of ['data-value', 'data-rate', 'value']) {
      let raw = '';
      try { raw = node.getAttribute ? (node.getAttribute(attrName) || '') : ''; } catch (_) { raw = ''; }
      if (String(raw).trim() !== '') {
        const n = Number(String(raw).trim());
        if (Number.isFinite(n)) return n;
      }
    }
    const m = String(node.textContent || '').match(/\d+(?:\.\d+)?/);
    return m ? Number(m[0]) : NaN;
  }

  function childArray(node) {
    try { return Array.from((node && node.children) || []); } catch (_) { return []; }
  }

  function removeEl(node) {
    try {
      if (node && typeof node.remove === 'function') node.remove();
      else if (node && node.parentNode) node.parentNode.removeChild(node);
    } catch (_) { /* ignore */ }
  }

  function isExtraItem(node) {
    return !!(node && typeof node.hasAttribute === 'function' && node.hasAttribute(EXTRA_ATTR));
  }

  // 自定义项按倍率由大到小插入原生档位之间
  function placeByRate(menu, li, rate) {
    const kids = childArray(menu);
    let anchor = null;
    for (const c of kids) {
      if (!c || c === li || isExtraItem(c)) continue;
      const r = itemRate(c);
      if (!Number.isFinite(r)) continue;
      if (r < rate - 1e-9) { anchor = c; break; }
    }
    let next = null;
    try {
      next = li.nextSibling || null;
      while (next && next.nodeType === 3) next = next.nextSibling || null;
    } catch (_) { next = null; }
    if (next === anchor) return;
    try {
      if (anchor && typeof menu.insertBefore === 'function') menu.insertBefore(li, anchor);
      else menu.appendChild(li);
    } catch (_) { /* ignore */ }
  }

  function buildExtraItem(menu, rate) {
    const isBpx = menu.classList.contains('bpx-player-ctrl-playbackrate-menu');
    const li = document.createElement('li');
    li.className = isBpx
      ? 'bpx-player-ctrl-playbackrate-menu-item'
      : 'bilibili-player-video-btn-speed-menu-list';
    li.setAttribute(EXTRA_ATTR, String(rate));
    // 写 data-value，让播放器自己的委托处理器认得这次点击
    li.setAttribute('data-value', String(rate));
    li.setAttribute('title', `自定义倍速 ${fmtRate(rate)}`);
    li.textContent = fmtRate(rate);
    // 先自己设，再让播放器处理；宏任务里复核，防止被夹回原生档位
    li.addEventListener('click', () => {
      applyRateFromMenu(rate, true);
      defer(() => {
        const v = pickVideo();
        if (!v) return;
        if (Math.abs(Number(v.playbackRate) - clampRate(rate)) < 0.01) { markActiveRate(); return; }
        applyRateFromMenu(rate, true);
      });
    }, true);
    return li;
  }

  function applyRateFromMenu(rate, quiet) {
    const v = pickVideo();
    const r = clampRate(rate);
    if (!v) {
      if (!quiet) toast('没找到视频，暂时无法切换倍速');
      return;
    }
    try { v.playbackRate = r; } catch (_) { /* ignore */ }
    markActiveRate();
  }

  function markActiveRate() {
    const v = pickVideo();
    const cur = v ? (Number(v.playbackRate) || 1) : 0;
    let items = [];
    try { items = document.querySelectorAll(`[${EXTRA_ATTR}]`); } catch (_) { items = []; }
    for (const node of items) {
      const r = Number(node.getAttribute(EXTRA_ATTR));
      if (Math.abs(r - cur) < 0.01) node.classList.add(`${NS}-rate-on`);
      else node.classList.remove(`${NS}-rate-on`);
    }
  }

  // 老版播放器外层容器也带同样的类名，过滤掉被包含的包裹层
  function findMenus() {
    let list = [];
    try { list = document.querySelectorAll(RATE_MENU_SEL); } catch (_) { return []; }
    const all = Array.from(list || []);
    return all.filter((m) => {
      if (!m || typeof m.contains !== 'function') return true;
      return !all.some((o) => o !== m && typeof o.contains === 'function' && o.contains(m));
    });
  }

  function syncMenus() {
    // 按住鼠标时不动 DOM，否则 click 会被浏览器判定为失败
    if (pointerDown) return;
    const menus = findMenus();
    if (!menus.length) return;
    const rates = extraRates();
    const wantKeys = new Set(rates.map(String));
    for (const menu of menus) {
      const mine = childArray(menu).filter(isExtraItem);
      const seen = new Set();
      for (const c of mine) {
        const key = String(c.getAttribute(EXTRA_ATTR));
        if (!wantKeys.has(key) || seen.has(key)) { removeEl(c); continue; }
        seen.add(key);
      }
      const byRate = new Map();
      for (const c of childArray(menu)) {
        if (isExtraItem(c)) byRate.set(String(c.getAttribute(EXTRA_ATTR)), c);
      }
      for (const r of rates) {
        if (byRate.has(String(r))) continue;
        try { byRate.set(String(r), buildExtraItem(menu, r)); } catch (_) { /* ignore */ }
      }
      for (const r of rates) {
        const li = byRate.get(String(r));
        if (!li) continue;
        try { if (!li.parentNode) menu.appendChild(li); } catch (_) { /* ignore */ }
        placeByRate(menu, li, r);
      }
    }
    markActiveRate();
  }

  /* ============================== 播放器定位 ============================== */

  function pickVideo() {
    const list = document.querySelectorAll('video');
    let best = null;
    let bestArea = 0;
    for (const v of list) {
      const r = v.getBoundingClientRect();
      if (r.width < 80 || r.height < 45) continue;
      if (r.bottom <= 0 || r.top >= window.innerHeight) continue;
      if (r.right <= 0 || r.left >= window.innerWidth) continue;
      const area = r.width * r.height;
      if (area > bestArea) { best = v; bestArea = area; }
    }
    return best;
  }

  function videoAtPoint(x, y) {
    const v = pickVideo();
    if (!v) return null;
    const r = v.getBoundingClientRect();
    if (x < r.left || x > r.right || y < r.top || y > r.bottom) return null;
    return v;
  }

  // 控制条、按钮、倍速菜单等区域不接管长按
  const EXCLUDE_SEL = [
    '.bpx-player-ctrl-playbackrate',
    '.bpx-player-ctrl-playbackrate-menu',
    '.bilibili-player-video-btn-speed',
    '.bilibili-player-video-btn-speed-menu',
    '.bpx-player-control-wrap',
    '.bpx-player-control-bottom',
    '.bpx-player-control-top',
    '.bpx-player-ctrl',
    '.bpx-player-progress',
    '.bpx-player-progress-area',
    '.bpx-player-dm-wrap',
    '.bpx-player-dm-input',
    '.bpx-player-sending-area',
    '.bpx-player-context-menu',
    '.bpx-player-pbp',
    '.bpx-player-toast',
    '.bpx-player-mirror',
    '.bili-player-video-control',
    '.bilibili-player-video-control',
    '.squirtle-video-control',
    '.bpx-player-video-preview',
    'button', 'a', 'input', 'textarea', 'select',
    '[contenteditable="true"]', '[role="slider"]', '[role="button"]'
  ].join(',');

  const UI_SEL = [
    '.bpx-player-ctrl-playbackrate',
    '.bpx-player-ctrl-playbackrate-menu',
    '.bilibili-player-video-btn-speed',
    '.bilibili-player-video-btn-speed-menu',
    '.bpx-player-control-wrap',
    '.bpx-player-control-bottom',
    '.bpx-player-control-top'
  ].join(',');

  function isUiTarget(target) {
    if (!target || typeof target.closest !== 'function') return false;
    try { return !!target.closest(UI_SEL); } catch (_) { return false; }
  }

  function isExcluded(target) {
    if (!target || typeof target.closest !== 'function') return false;
    try { return !!target.closest(EXCLUDE_SEL); } catch (_) { return false; }
  }

  /* ============================== 角标 ============================== */

  let badge = null;

  function ensureBadge() {
    badge = ensureOverlay(badge, `${NS}-badge`);
    return badge;
  }

  // 父级带 transform 会改变 fixed 定位基准，这里实测一次原点做换算
  function badgeOrigin() {
    const node = ensureBadge();
    const prevLeft = node.style.left;
    const prevTop = node.style.top;
    const prevTransform = node.style.transform;
    node.style.transform = 'none';
    node.style.left = '0px';
    node.style.top = '0px';
    const r = node.getBoundingClientRect();
    node.style.left = prevLeft;
    node.style.top = prevTop;
    node.style.transform = prevTransform;
    return { x: r.left, y: r.top };
  }

  function placeBadge() {
    if (!activeVideo || !activeVideo.isConnected) return;
    const node = ensureBadge();
    const r = activeVideo.getBoundingClientRect();
    const targetX = r.left + r.width / 2;
    const targetY = r.top + Math.max(56, r.height * 0.16);
    const o = badgeOrigin();
    node.style.left = `${Math.round(targetX - o.x)}px`;
    node.style.top = `${Math.round(targetY - o.y)}px`;
  }

  function showBadge(rate) {
    if (!cfg.showBadge) return;
    const node = ensureBadge();
    node.textContent = fmtRate(rate);
    node.classList.add(`${NS}-on`);
    placeBadge();
    requestAnimationFrame(() => { if (speeding) placeBadge(); });
  }

  function hideBadge() {
    if (badge) badge.classList.remove(`${NS}-on`);
  }

  /* ============================== 长按状态机 ============================== */

  let pressTimer = 0;
  let pressing = false;
  let speeding = false;
  let activeVideo = null;
  let baseRate = null;
  let wasPaused = false;
  let downX = 0;
  let downY = 0;
  let lastX = -1;
  let lastY = -1;

  let swallowClick = false;
  let swallowTimer = 0;

  function clearPressTimer() {
    if (pressTimer) { clearTimeout(pressTimer); pressTimer = 0; }
  }

  function cancelPending() {
    clearPressTimer();
    pressing = false;
  }

  function armClickSwallow() {
    swallowClick = true;
    clearTimeout(swallowTimer);
    swallowTimer = setTimeout(() => { swallowClick = false; }, 600);
  }

  function startSpeed(video) {
    if (speeding || !video || !video.isConnected) return;
    baseRate = Number(video.playbackRate);
    if (!Number.isFinite(baseRate) || baseRate <= 0) baseRate = 1;
    wasPaused = !!video.paused;
    const target = clampRate(cfg.multiplier);
    try {
      video.playbackRate = target;
      if (wasPaused && cfg.playIfPaused) {
        const p = video.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    } catch (_) { return; }
    activeVideo = video;
    speeding = true;
    showBadge(target);
  }

  function endSpeed() {
    if (!speeding) return;
    const v = activeVideo;
    speeding = false;
    try {
      if (v && v.isConnected) {
        v.playbackRate = baseRate === null ? 1 : baseRate;
        if (wasPaused && cfg.playIfPaused && !v.paused) v.pause();
      }
    } catch (_) { /* ignore */ }
    hideBadge();
    baseRate = null;
    wasPaused = false;
    activeVideo = null;
  }

  function watchMenus() {
    try {
      const mo = new MutationObserver(() => scheduleSync());
      mo.observe(document.documentElement, { childList: true, subtree: true });
    } catch (_) { /* ignore */ }
    for (const evt of ['mouseover', 'mouseenter', 'click', 'focusin']) {
      document.addEventListener(evt, (e) => {
        const t = e && e.target;
        if (!t || typeof t.closest !== 'function') return;
        if (t.closest(RATE_BTN_SEL)) scheduleSync();
      }, true);
    }
    document.addEventListener('ratechange', (e) => {
      if (speeding) return;
      if (e && e.target && e.target.tagName === 'VIDEO') markActiveRate();
    }, true);
    document.addEventListener('loadeddata', () => scheduleSync(), true);
  }

  let syncTimer = 0;
  function scheduleSync() {
    if (syncTimer) return;
    syncTimer = setTimeout(() => {
      syncTimer = 0;
      try { syncMenus(); } catch (_) { /* ignore */ }
    }, 200);
  }

  function hardStop() {
    pointerDown = false;
    cancelPending();
    endSpeed();
    clearTimeout(swallowTimer);
    swallowClick = false;
  }

  function swallow(ev) {
    if (!ev) return;
    if (typeof ev.preventDefault === 'function') ev.preventDefault();
    if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation();
    if (typeof ev.stopPropagation === 'function') ev.stopPropagation();
  }

  function onMouseDown(e) {
    pointerDown = e.button === 0;
    if (e.button !== 0) return;
    if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
    if (speeding || pressing) return;
    if (isExcluded(e.target)) return;

    const video = videoAtPoint(e.clientX, e.clientY);
    if (!video) return;

    if (typeof e.preventDefault === 'function') e.preventDefault();

    cancelPending();
    pressing = true;
    activeVideo = video;
    downX = e.clientX;
    downY = e.clientY;
    lastX = e.clientX;
    lastY = e.clientY;

    const delay = Math.max(0, cfg.delay);
    if (delay === 0) {
      startSpeed(video);
    } else {
      pressTimer = setTimeout(() => {
        pressTimer = 0;
        if (!pressing) return;
        const v = videoAtPoint(lastX, lastY) || (activeVideo && activeVideo.isConnected ? activeVideo : null);
        if (v) startSpeed(v);
      }, delay);
    }
  }

  function onMouseMove(e) {
    lastX = e.clientX;
    lastY = e.clientY;
    if (!pressing || speeding) return;
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > cfg.moveTolerance) cancelPending();
  }

  function onMouseUp(e) {
    if (e.button !== 0) return;
    pointerDown = false;
    scheduleSync();
    const wasSpeeding = speeding;
    cancelPending();
    if (!wasSpeeding) return;

    endSpeed();
    if (isUiTarget(e.target)) return;
    armClickSwallow();
    swallow(e);
  }

  function onClick(e) {
    if (isUiTarget(e && e.target)) return;
    if (speeding || swallowClick) {
      swallowClick = false;
      clearTimeout(swallowTimer);
      swallow(e);
    }
  }

  function onDblClick(e) {
    if (isUiTarget(e && e.target)) return;
    if (speeding || swallowClick) {
      swallowClick = false;
      clearTimeout(swallowTimer);
      swallow(e);
    }
  }

  function onDragStart(e) {
    if (isUiTarget(e && e.target)) return;
    if (pressing || speeding) swallow(e);
  }

  function onFullscreenChange() {
    try {
      ensureBadge();
      if (toastEl) ensureOverlay(toastEl, `${NS}-toast`);
    } catch (_) { /* ignore */ }
    for (const t of [0, 60, 200, 400]) {
      setTimeout(() => {
        if (speeding) {
          try { ensureBadge(); placeBadge(); } catch (_) { /* ignore */ }
        }
      }, t);
    }
  }

  function onScrollOrResize() {
    if (speeding) placeBadge();
  }

  function bindSpeed() {
    window.addEventListener('mousedown', onMouseDown, true);
    window.addEventListener('mousemove', onMouseMove, true);
    window.addEventListener('mouseup', onMouseUp, true);
    window.addEventListener('click', onClick, true);
    window.addEventListener('dblclick', onDblClick, true);
    window.addEventListener('dragstart', onDragStart, true);
    window.addEventListener('blur', hardStop, true);
    window.addEventListener('resize', onScrollOrResize, true);
    document.addEventListener('scroll', onScrollOrResize, true);
    document.addEventListener('visibilitychange', () => { if (document.hidden) hardStop(); });
    for (const evt of ['fullscreenchange', 'webkitfullscreenchange', 'mozfullscreenchange', 'MSFullscreenChange']) {
      document.addEventListener(evt, onFullscreenChange, true);
    }
    watchMenus();
  }

  /* ============================== 首页刷新历史 ============================== */

  const REC_KEY = 'bl_home_history:records';

  const MAX_RECORDS = 300;
  const MAX_VIDEOS = 60;

  // 保留时长由配置决定，改动后下次 prune 立即生效
  function retentionMs() {
    const h = Number(cfg.historyRetentionHours);
    return (Number.isFinite(h) && h > 0 ? h : 24) * 60 * 60 * 1000;
  }

  function retentionLabel() {
    const h = Number(cfg.historyRetentionHours) || 24;
    if (h >= 48 && h % 24 === 0) return (h / 24) + ' 天';
    return (Math.round(h * 10) / 10) + ' 小时';
  }

  const MOUNT_POLL_MS = 200;
  const MOUNT_POLL_MAX = 300;
  const REFRESH_POLL_MS = 120;
  const REFRESH_POLL_MAX = 50;
  const SETTLE_MS = 260;

  const BTN_ID = 'bltk-hh-open';
  const PANEL_ID = 'bltk-hh-panel';
  const MASK_ID = 'bltk-hh-mask';
  const LIST_ID = 'bltk-hh-list';
  const ROLL_FLAG = 'data-bltk-hh-roll';
  const FOREIGN_ATTR = 'data-bltk-hh-foreign';

  const CLOCK_BOX = '0 0 16 16';
  const CLOCK_GLYPH =
    '<circle cx="8" cy="8" r="5.95" fill="none" stroke="currentColor" stroke-width="1.55"' +
      ' style="fill:none;stroke:currentColor;stroke-width:1.55"/>' +
    '<path d="M8 4.549v3.451l2.737 2.023" fill="none" stroke="currentColor" stroke-width="1.55"' +
      ' stroke-linecap="round" stroke-linejoin="round"' +
      ' style="fill:none;stroke:currentColor;stroke-width:1.55;stroke-linecap:round;stroke-linejoin:round"/>' +
    '<circle cx="8" cy="8" r="0.95" fill="currentColor" stroke="none"' +
      ' style="fill:currentColor;stroke:none"/>';
  const CLOCK_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + CLOCK_BOX + '"' +
      ' width="16" height="16" fill="currentColor"' +
      ' aria-hidden="true" focusable="false">' + CLOCK_GLYPH + '</svg>';

  function now() { return Date.now(); }

  function textOf(node) {
    if (!node) return '';
    return String(node.textContent == null ? '' : node.textContent).replace(/\s+/g, ' ').trim();
  }

  function attr(node, name) {
    if (!node || typeof node.getAttribute !== 'function') return '';
    const v = node.getAttribute(name);
    return v == null ? '' : String(v);
  }

  function escAttr(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/"/g, '&quot;')
      .replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function fixUrl(u) {
    if (!u) return '';
    if (u.indexOf('//') === 0) return 'https:' + u;
    return u;
  }

  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  function formatClock(t) {
    const d = new Date(t);
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
  }

  function formatDay(t) {
    const d = new Date(t);
    const n = new Date(now());
    if (d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate()) {
      return '今天';
    }
    return (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }

  function formatRel(t) {
    const diff = now() - t;
    if (diff < 60 * 1000) return '刚刚';
    if (diff < 60 * 60 * 1000) return Math.floor(diff / 60000) + ' 分钟前';
    if (diff < 24 * 60 * 60 * 1000) return Math.floor(diff / 3600000) + ' 小时前';
    return Math.floor(diff / 86400000) + ' 天前';
  }

  function recGet() {
    let v;
    try {
      if (typeof GM_getValue === 'function') v = GM_getValue(REC_KEY, null);
    } catch (_) { /* ignore */ }
    if (v === undefined || v === null) v = lsGet(REC_KEY);
    return v;
  }

  function recSet(value) {
    try {
      if (typeof GM_setValue === 'function') { GM_setValue(REC_KEY, value); return; }
    } catch (_) { /* ignore */ }
    lsSet(REC_KEY, value);
  }

  const ROLL_SELECTORS = [
    '.recommended-container_floor-aside .roll-btn',
    '.feed-roll-btn',
    '#feed-roll-btn',
    '.roll-btn'
  ];

  function findRollBtn() {
    for (const sel of ROLL_SELECTORS) {
      const list = document.querySelectorAll(sel);
      if (!list || !list.length) continue;
      for (const node of list) {
        if (node && !isOurButton(node) && !isForeignRollBtn(node)) return node;
      }
    }
    return null;
  }

  function isOurButton(node) {
    return !!(node && node.id === BTN_ID);
  }

  // 其它「换一换增强」脚本也会往这里塞 .roll-btn，跳过它们
  function isForeignRollBtn(node) {
    if (!node) return false;
    const id = node.id || '';
    if (id && id !== BTN_ID && id !== 'feed-roll-btn') {
      if (id === 'feed-roll-back-btn' || id === 'feed-roll-next-btn' ||
          id === 'clear-history-btn' || id === 'bch-settings-btn') return true;
      if (id.indexOf('bl-') === 0) return true;
    }
    return node.hasAttribute && node.hasAttribute(FOREIGN_ATTR);
  }

  function getCards() {
    let list = document.querySelectorAll('.feed-card');
    if (!list || !list.length) list = document.querySelectorAll('.bili-video-card');
    return list ? Array.prototype.slice.call(list) : [];
  }

  function readCard(card) {
    const out = { title: '', href: '', cover: '' };
    if (!card || typeof card.querySelector !== 'function') return out;

    const titEl = card.querySelector('.bili-video-card__info--tit') ||
                  card.querySelector('h3') ||
                  card.querySelector('[title]');
    if (titEl) out.title = attr(titEl, 'title') || textOf(titEl);
    if (!out.title) out.title = textOf(card).slice(0, 80);

    out.href = fixUrl(attr(card.querySelector('a'), 'href'));

    const img = card.querySelector('img');
    if (img) out.cover = fixUrl(attr(img, 'src') || attr(img, 'data-src'));
    return out;
  }

  function readVideos() {
    const out = [];
    const seen = {};
    for (const card of getCards()) {
      const m = readCard(card);
      if (!m.href || seen[m.href]) continue;
      seen[m.href] = 1;
      out.push({ title: m.title, href: m.href, cover: m.cover });
      if (out.length >= MAX_VIDEOS) break;
    }
    return out;
  }

  // 卡片数 + 前 20 个链接当指纹，内容没变就不算刷新
  function signature() {
    const cards = getCards();
    if (!cards.length) return '';
    const parts = [String(cards.length)];
    const n = Math.min(cards.length, 20);
    for (let i = 0; i < n; i++) {
      const m = readCard(cards[i]);
      parts.push(m.href || m.title);
    }
    return parts.join('\u0001');
  }

  let records = [];
  let current = null;
  let panelOpen = false;
  let mounted = false;
  let captured = false;
  let clickBound = false;
  let historyStarted = false;
  let bootTimer = 0;
  let remountTimer = 0;
  let refreshTimer = 0;

  function normalize(rec) {
    if (!rec || typeof rec.t !== 'number') return null;
    const src = Array.isArray(rec.videos) ? rec.videos : (Array.isArray(rec.meta) ? rec.meta : null);
    if (!src || !src.length) return null;
    const videos = [];
    for (const v of src) {
      if (!v) continue;
      const href = fixUrl(v.href);
      if (!href) continue;
      videos.push({ title: v.title || '', href: href, cover: fixUrl(v.cover || '') });
      if (videos.length >= MAX_VIDEOS) break;
    }
    if (!videos.length) return null;
    return { id: rec.id || ('r' + rec.t), t: rec.t, sig: rec.sig || '', videos: videos };
  }

  function loadRecords() {
    const data = recGet();
    const arr = data && Array.isArray(data.records) ? data.records : [];
    records = [];
    for (const item of arr) {
      const r = normalize(item);
      if (r) records.push(r);
    }
    prune();
  }

  function prune() {
    const t = now();
    records.sort((a, b) => a.t - b.t);
    records = records.filter((r) => t - r.t < retentionMs());
    if (records.length > MAX_RECORDS) records = records.slice(records.length - MAX_RECORDS);
  }

  function save() {
    prune();
    recSet({ v: 2, records: records });
  }

  // 保留时长改动后立刻清掉过期记录并刷新界面文案
  function applyRetention() {
    const before = records.length;
    prune();
    if (records.length !== before) save();
    if (panelOpen) renderList();
    const btn = document.getElementById(BTN_ID);
    if (btn) btn.title = '查看最近 ' + retentionLabel() + '的首页推荐刷新记录';
  }

  function captureBatch(t) {
    const videos = readVideos();
    if (!videos.length) return null;
    return { t: t, sig: signature(), videos: videos };
  }

  function commitBatch(batch) {
    if (!batch || !batch.videos || !batch.videos.length) return null;
    const last = records[records.length - 1];
    if (last && last.sig && batch.sig && last.sig === batch.sig) return null;
    const rec = {
      id: 'r' + batch.t + '_' + Math.random().toString(36).slice(2, 7),
      t: batch.t,
      sig: batch.sig || '',
      videos: batch.videos
    };
    records.push(rec);
    save();
    return rec;
  }

  function clearRecords() {
    records = [];
    save();
    renderList();
  }

  function buildButtonInner(rollBtn) {
    const siteSvg = rollBtn && typeof rollBtn.querySelector === 'function'
      ? rollBtn.querySelector('svg') : null;

    let svg;
    if (siteSvg) {
      const attrs = ['class', 'width', 'height', 'viewBox', 'fill', 'xmlns', 'aria-hidden']
        .map((k) => {
          const v = attr(siteSvg, k);
          return v ? ' ' + k + '="' + escAttr(v) + '"' : '';
        }).join('');
      svg = '<svg' + attrs + ' focusable="false">' + CLOCK_GLYPH + '</svg>';
      if (!attr(siteSvg, 'viewBox')) svg = svg.replace('<svg', '<svg viewBox="' + CLOCK_BOX + '"');
    } else {
      svg = CLOCK_SVG;
    }

    let label = '';
    const kids = rollBtn && rollBtn.children ? rollBtn.children : [];
    for (const k of kids) {
      if (!k || !k.tagName) continue;
      const tag = String(k.tagName).toLowerCase();
      if (tag === 'svg' || tag === 'img') continue;
      if (!textOf(k)) continue;
      const cls = attr(k, 'class');
      label = '<' + tag + (cls ? ' class="' + escAttr(cls) + '"' : '') + '>查历史</' + tag + '>';
      break;
    }
    if (!label) label = '<span class="roll-btn-text">查历史</span>';
    return svg + label;
  }

  function ensureButton(rollBtn) {
    if (document.getElementById(BTN_ID)) {
      if (rollBtn && !rollBtn.hasAttribute(ROLL_FLAG)) {
        rollBtn.setAttribute(ROLL_FLAG, '1');
        markForeignSiblings(rollBtn);
      }
      return;
    }

    const btn = document.createElement('button');
    btn.id = BTN_ID;
    btn.type = 'button';

    const siteCls = String(rollBtn.className || 'roll-btn').split(/\s+/)
      .filter((c) => c && c !== BTN_ID);
    if (siteCls.indexOf('roll-btn') < 0) siteCls.push('roll-btn');
    btn.className = siteCls.join(' ');

    // 抄 data-v-* 才能拿到站点给 .roll-btn 的作用域样式
    if (rollBtn.attributes) {
      for (const a of rollBtn.attributes) {
        if (!a || !a.name) continue;
        if (a.name.indexOf('data-v-') === 0) btn.setAttribute(a.name, a.value || '');
      }
    }

    btn.title = '查看最近 ' + retentionLabel() + '的首页推荐刷新记录';
    btn.innerHTML = buildButtonInner(rollBtn);

    const parent = rollBtn.parentNode;
    if (parent) parent.insertBefore(btn, rollBtn.nextSibling);
    else document.body.appendChild(btn);

    rollBtn.setAttribute(ROLL_FLAG, '1');
    markForeignSiblings(rollBtn);
  }

  function markForeignSiblings(rollBtn) {
    const parent = rollBtn.parentNode;
    if (!parent || !parent.children) return;
    for (const node of parent.children) {
      if (!node || node === rollBtn || isOurButton(node)) continue;
      if (node.classList && node.classList.contains('roll-btn')) node.setAttribute(FOREIGN_ATTR, '1');
    }
  }

  let panelEl = null;
  let maskEl = null;
  let listEl = null;
  let countEl = null;
  let tipEl = null;
  let clearBtn = null;
  let clearArmed = false;
  let clearTimer = 0;

  function ensurePanel() {
    if (panelEl) return;

    maskEl = mk('div', 'bltk-hh-mask');
    maskEl.id = MASK_ID;

    panelEl = mk('aside', 'bltk-hh-panel');
    panelEl.id = PANEL_ID;
    panelEl.setAttribute('role', 'dialog');
    panelEl.setAttribute('aria-label', '首页推荐刷新历史');

    const head = mk('div', 'bltk-hh-head');
    const logo = mk('span', 'bltk-hh-logo');
    logo.innerHTML = CLOCK_SVG;
    const title = mk('span', 'bltk-hh-title', '刷新历史');
    countEl = mk('span', 'bltk-hh-count', '近 ' + retentionLabel());
    const closeBtn = mk('button', 'bltk-hh-close', '×');
    closeBtn.type = 'button';
    closeBtn.title = '关闭';
    closeBtn.addEventListener('click', closePanel);

    head.appendChild(logo);
    head.appendChild(title);
    head.appendChild(countEl);
    head.appendChild(closeBtn);

    listEl = mk('div', 'bltk-hh-list');
    listEl.id = LIST_ID;

    const foot = mk('div', 'bltk-hh-foot');
    clearBtn = mk('button', 'bltk-hh-clear', '清空历史');
    clearBtn.type = 'button';
    clearBtn.addEventListener('click', onClearClick);
    foot.appendChild(clearBtn);
    tipEl = mk('span', 'bltk-hh-tip', '记录保留 ' + retentionLabel() + '，仅存在本机');
    foot.appendChild(tipEl);

    panelEl.appendChild(head);
    panelEl.appendChild(listEl);
    panelEl.appendChild(foot);

    document.body.appendChild(maskEl);
    document.body.appendChild(panelEl);

    maskEl.addEventListener('click', closePanel);
    document.addEventListener('keydown', onKeyDown, true);
  }

  function onKeyDown(e) {
    if (!panelOpen) return;
    if (e.key === 'Escape' || e.keyCode === 27) closePanel();
  }

  function onClearClick() {
    if (!records.length) { toast('还没有记录'); return; }
    if (!clearArmed) {
      clearArmed = true;
      clearBtn.textContent = '再点一次确认清空';
      clearBtn.classList.add('is-armed');
      clearTimer = setTimeout(() => {
        clearArmed = false;
        clearBtn.textContent = '清空历史';
        clearBtn.classList.remove('is-armed');
      }, 3000);
      return;
    }
    clearTimeout(clearTimer);
    clearArmed = false;
    clearBtn.textContent = '清空历史';
    clearBtn.classList.remove('is-armed');
    clearRecords();
    toast('历史记录已清空');
  }

  function openPanel() {
    ensurePanel();
    prune();
    renderList();
    panelEl.classList.add('bltk-hh-open');
    maskEl.classList.add('bltk-hh-open');
    panelOpen = true;
  }

  function closePanel() {
    if (!panelEl) { panelOpen = false; return; }
    panelEl.classList.remove('bltk-hh-open');
    maskEl.classList.remove('bltk-hh-open');
    panelOpen = false;
  }

  function togglePanel() {
    if (panelOpen) closePanel(); else openPanel();
  }

  function renderList() {
    if (!listEl) return;

    while (listEl.firstChild) listEl.removeChild(listEl.firstChild);

    const n = records.length;
    if (countEl) countEl.textContent = n
      ? '近 ' + retentionLabel() + ' · ' + n + ' 次刷新'
      : '近 ' + retentionLabel();
    if (tipEl) tipEl.textContent = '记录保留 ' + retentionLabel() + '，仅存在本机';

    if (!n) {
      const empty = mk('div', 'bltk-hh-empty');
      empty.appendChild(mk('div', 'bltk-hh-empty-icon')).innerHTML = CLOCK_SVG;
      empty.appendChild(mk('div', 'bltk-hh-empty-txt', '还没有记录'));
      empty.appendChild(mk('div', 'bltk-hh-empty-sub', '点一次首页的「换一换」，被换掉的那一屏就会记到这里'));
      listEl.appendChild(empty);
      return;
    }

    for (let i = n - 1; i >= 0; i--) listEl.appendChild(buildGroup(records[i]));
  }

  function buildGroup(rec) {
    const g = mk('div', 'bltk-hh-group');
    g.setAttribute('data-t', String(rec.t));

    const head = mk('div', 'bltk-hh-group-head');
    head.appendChild(mk('span', 'bltk-hh-time', formatClock(rec.t)));
    head.appendChild(mk('span', 'bltk-hh-when', formatDay(rec.t) + ' · ' + formatRel(rec.t)));
    head.appendChild(mk('span', 'bltk-hh-num', rec.videos.length + ' 个视频'));
    g.appendChild(head);

    for (const v of rec.videos) g.appendChild(buildVideo(v));
    return g;
  }

  function buildVideo(v) {
    const a = mk('a', 'bltk-hh-video');
    a.setAttribute('href', v.href);
    a.setAttribute('target', '_blank');
    a.setAttribute('rel', 'noopener noreferrer');
    a.setAttribute('title', v.title || '');
    a.setAttribute('data-href', v.href);

    if (v.cover) {
      const img = document.createElement('img');
      img.className = 'bltk-hh-cover';
      img.setAttribute('src', v.cover);
      img.setAttribute('loading', 'lazy');
      img.setAttribute('alt', '');
      a.appendChild(img);
    } else {
      a.appendChild(mk('span', 'bltk-hh-cover is-empty'));
    }

    a.appendChild(mk('span', 'bltk-hh-vtitle', v.title || '（无标题）'));
    return a;
  }

  function onDocClick(e) {
    if (!cfg.homeHistoryEnabled) return;
    const target = e && e.target;
    if (!target || typeof target.closest !== 'function') return;

    const own = target.closest('#' + BTN_ID);
    if (own) {
      if (e.preventDefault) e.preventDefault();
      if (e.stopPropagation) e.stopPropagation();
      togglePanel();
      return;
    }

    if (target.closest('[data-bltk-hh-roll="1"]')) watchRefresh();
  }

  function watchRefresh() {
    if (refreshTimer) return;

    const before = signature();
    if (!before) return;

    const clickAt = now();
    const pending = {
      t: current ? current.t : clickAt,
      sig: before,
      videos: readVideos()
    };
    if (!pending.videos.length) return;

    let tries = 0;
    refreshTimer = setInterval(() => {
      tries++;
      const after = signature();

      if (after && after !== before) {
        clearInterval(refreshTimer);
        refreshTimer = 0;
        setTimeout(() => {
          if (!historyStarted) return;
          if (signature() === before) return;
          commitBatch(pending);
          current = captureBatch(now());
          if (panelOpen) renderList();
        }, SETTLE_MS);
      } else if (tries >= REFRESH_POLL_MAX) {
        clearInterval(refreshTimer);
        refreshTimer = 0;
      }
    }, REFRESH_POLL_MS);
  }

  function mount() {
    const roll = findRollBtn();
    if (!roll) return false;
    ensureButton(roll);

    if (!captured) {
      captured = true;
      setTimeout(() => {
        if (!historyStarted) return;
        current = captureBatch(now());
        if (panelOpen) renderList();
      }, 400);
    }
    return true;
  }

  function bootHome() {
    let tries = 0;
    if (bootTimer) clearInterval(bootTimer);
    bootTimer = setInterval(() => {
      if (!historyStarted) { clearInterval(bootTimer); bootTimer = 0; return; }
      tries++;
      if (mount()) {
        clearInterval(bootTimer);
        bootTimer = 0;
        if (remountTimer) clearInterval(remountTimer);
        // 按钮被站点重渲染掉时补回来
        remountTimer = setInterval(() => {
          if (!historyStarted) { clearInterval(remountTimer); remountTimer = 0; return; }
          if (!document.getElementById(BTN_ID)) mount();
        }, 1000);
      } else if (tries >= MOUNT_POLL_MAX) {
        clearInterval(bootTimer);
        bootTimer = 0;
      }
    }, MOUNT_POLL_MS);
  }

  function startHomeHistory() {
    if (!IS_HOME || historyStarted) return;
    historyStarted = true;
    loadRecords();
    if (!clickBound) {
      clickBound = true;
      document.addEventListener('click', onDocClick, true);
    }
    bootHome();
  }

  function stopHomeHistory() {
    if (!historyStarted) return;
    historyStarted = false;
    clearInterval(bootTimer); bootTimer = 0;
    clearInterval(remountTimer); remountTimer = 0;
    clearInterval(refreshTimer); refreshTimer = 0;
    closePanel();
    const btn = document.getElementById(BTN_ID);
    if (btn) removeEl(btn);
    mounted = false;
    captured = false;
    current = null;
  }

  /* ============================== 样式 ============================== */

  const CSS = `
  #${NS}-badge {
    position: fixed;
    z-index: 2147483647;
    pointer-events: none;
    padding: 6px 14px;
    border-radius: 999px;
    background: rgba(0, 0, 0, .68);
    color: #fff;
    font: 600 22px/1.25 -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
    font-variant-numeric: tabular-nums;
    letter-spacing: .5px;
    box-shadow: 0 4px 16px rgba(0, 0, 0, .35);
    -webkit-backdrop-filter: blur(6px);
    backdrop-filter: blur(6px);
    opacity: 0;
    transform: translate(-50%, -50%) scale(.9);
    transition: opacity .12s ease, transform .12s ease;
    user-select: none;
  }
  #${NS}-badge.${NS}-on {
    opacity: 1;
    transform: translate(-50%, -50%) scale(1);
  }
  #${NS}-toast {
    position: fixed;
    left: 50%;
    bottom: 40px;
    z-index: 2147483647;
    transform: translateX(-50%) translateY(8px);
    padding: 9px 18px;
    border-radius: 18px;
    background: rgba(0, 0, 0, .82);
    color: #fff;
    font: 500 14px/1.5 -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
    pointer-events: none;
    opacity: 0;
    transition: opacity .18s ease, transform .18s ease;
  }
  #${NS}-toast.${NS}-on { opacity: 1; transform: translateX(-50%) translateY(0); }

  [${EXTRA_ATTR}] {
    position: relative;
    cursor: pointer;
    border-top: 0 !important;
    border-bottom: 0 !important;
    box-shadow: none !important;
  }
  [${EXTRA_ATTR}]::before,
  [${EXTRA_ATTR}]::after {
    content: none !important;
    display: none !important;
    border: 0 !important;
    height: 0 !important;
  }
  [${EXTRA_ATTR}].${NS}-rate-on {
    color: #00aeec !important;
    font-weight: 700;
  }

  #bltk-hh-open { margin-top: 8px; }

  .bltk-hh-mask { position: fixed; inset: 0; background: rgba(0,0,0,.28); opacity: 0;
    pointer-events: none; transition: opacity .22s ease; z-index: 99990; }
  .bltk-hh-mask.bltk-hh-open { opacity: 1; pointer-events: auto; }

  .bltk-hh-panel { position: fixed; top: 0; right: 0; height: 100vh; width: 380px; max-width: 92vw;
    background: #fff; color: #18191c; z-index: 99991; display: flex; flex-direction: column;
    box-shadow: -8px 0 24px rgba(0,0,0,.14); transform: translateX(102%);
    transition: transform .26s cubic-bezier(.22,.61,.36,1);
    font: 14px/1.6 -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif; }
  .bltk-hh-panel.bltk-hh-open { transform: translateX(0); }

  .bltk-hh-head { display: flex; align-items: center; gap: 8px; padding: 16px 18px 12px;
    border-bottom: 1px solid #f1f2f3; flex: none; }
  .bltk-hh-logo { display: inline-flex; color: #00a1d6; }
  .bltk-hh-title { font-size: 16px; font-weight: 600; }
  .bltk-hh-count { font-size: 12px; color: #9499a0; margin-left: auto; margin-right: 8px; }
  .bltk-hh-close { border: none; background: none; font-size: 22px; line-height: 1; color: #9499a0;
    cursor: pointer; padding: 0 4px; border-radius: 4px; }
  .bltk-hh-close:hover { background: #f1f2f3; color: #18191c; }

  .bltk-hh-list { flex: 1 1 auto; overflow-y: auto; padding: 8px 12px 16px; scrollbar-width: thin; }

  .bltk-hh-group { padding: 10px 0 4px; border-bottom: 1px dashed #f1f2f3; }
  .bltk-hh-group:last-child { border-bottom: none; }
  .bltk-hh-group-head { display: flex; align-items: baseline; gap: 8px; padding: 0 2px 4px;
    position: sticky; top: 0; background: #fff; z-index: 1; }
  .bltk-hh-time { font-size: 14px; font-weight: 600; color: #00a1d6;
    font-variant-numeric: tabular-nums; }
  .bltk-hh-when { font-size: 11px; color: #9499a0; }
  .bltk-hh-num { margin-left: auto; font-size: 11px; color: #c9ccd0; }

  .bltk-hh-video { display: flex; align-items: flex-start; gap: 10px; padding: 6px 6px; border-radius: 6px;
    text-decoration: none; color: inherit; }
  .bltk-hh-video:hover { background: #f2f8fc; }
  .bltk-hh-video:hover .bltk-hh-vtitle { color: #00a1d6; }
  .bltk-hh-cover { width: 88px; height: 50px; flex: none; object-fit: cover; border-radius: 4px;
    background: #e3e5e7; }
  .bltk-hh-cover.is-empty { display: inline-block; }
  .bltk-hh-vtitle { font-size: 12px; color: #61666d; line-height: 1.5;
    display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }

  .bltk-hh-empty { text-align: center; padding: 56px 12px; color: #9499a0; }
  .bltk-hh-empty-icon { display: inline-flex; color: #d9dde1; margin-bottom: 10px; }
  .bltk-hh-empty-icon svg { width: 32px; height: 32px; }
  .bltk-hh-empty-txt { font-size: 14px; color: #61666d; }
  .bltk-hh-empty-sub { font-size: 12px; margin-top: 6px; line-height: 1.7; }

  .bltk-hh-foot { flex: none; display: flex; align-items: center; gap: 10px; padding: 12px 18px;
    border-top: 1px solid #f1f2f3; }
  .bltk-hh-clear { border: 1px solid #e3e5e7; background: #fff; color: #61666d; border-radius: 6px;
    padding: 5px 12px; font-size: 12px; cursor: pointer; }
  .bltk-hh-clear:hover { border-color: #f25d8e; color: #f25d8e; }
  .bltk-hh-clear.is-armed { border-color: #f25d8e; color: #f25d8e; }
  .bltk-hh-tip { font-size: 11px; color: #c9ccd0; margin-left: auto; }

  @media (prefers-color-scheme: dark) {
    .bltk-hh-panel { background: #18191c; color: #e3e5e7; box-shadow: -8px 0 24px rgba(0,0,0,.5); }
    .bltk-hh-head, .bltk-hh-foot { border-color: #2a2b30; }
    .bltk-hh-close:hover { background: #2a2b30; color: #e3e5e7; }
    .bltk-hh-group { border-color: #2a2b30; }
    .bltk-hh-group-head { background: #18191c; }
    .bltk-hh-video:hover { background: #24262b; }
    .bltk-hh-vtitle { color: #b6bac0; }
    .bltk-hh-video:hover .bltk-hh-vtitle { color: #00a1d6; }
    .bltk-hh-clear { background: #1f2024; border-color: #2a2b30; color: #b6bac0; }
    .bltk-hh-empty-icon { color: #3a3c42; }
  }
  `;

  function injectStyle() {
    try {
      if (typeof GM_addStyle === 'function') { GM_addStyle(CSS); return; }
    } catch (_) { /* ignore */ }
    const style = document.createElement('style');
    style.id = `${NS}-style`;
    style.textContent = CSS;
    (document.head || document.documentElement).appendChild(style);
  }

  /* ============================== 启动 ============================== */

  injectStyle();

  if (IS_VIDEO) {
    bindSpeed();
    syncMenus();
  }

  if (IS_HOME && cfg.homeHistoryEnabled) startHomeHistory();

  flushPendingWarns();

  // 配置面板改动不会通知页面，轮询回读
  setInterval(() => {
    if (!syncCfgFromStore()) return;
    if (IS_VIDEO) syncMenus();
    if (IS_HOME) {
      if (cfg.homeHistoryEnabled && !historyStarted) startHomeHistory();
      else if (!cfg.homeHistoryEnabled && historyStarted) stopHomeHistory();
      else if (historyStarted) applyRetention();
    }
  }, 1000);

  try {
    window.__blToolkit = {
      version: '1.0.2',
      get config() { return Object.assign({}, cfg); },
      set(patch) {
        updateCfg(patch);
        if (IS_VIDEO) syncMenus();
        if (historyStarted) applyRetention();
        return cfg;
      },
      rates: extraRates,
      syncMenus,
      history: {
        get records() { return records; },
        get current() { return current; },
        get isOpen() { return panelOpen; },
        open: openPanel,
        close: closePanel,
        clear: clearRecords
      }
    };
  } catch (_) { /* ignore */ }
})();