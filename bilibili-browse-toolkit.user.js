// ==UserScript==
// @name         Bilibili 浏览增强
// @namespace    https://github.com/222zj/bilibili-browse-toolkit
// @version      1.2.0
// @description  B站增强：视频长按左键临时加速，倍速菜单插入自定义档位；首页「换一换」旁新增「查历史」按钮，回看被换掉的推荐（刷新、关闭页面时也会保存当前屏），记录卡片显示封面、视频时长、UP 主与发布时间；可选把播放器弹幕开关从「开启→精简→关闭」三态恢复成开/关两态（d 键同步）；可选合并短时重复的同内容弹幕（显示「⨯次数」）。倍数、延时、历史、弹幕合并等均可配置。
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
// @match        *://player.bilibili.com/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addStyle
// @grant        unsafeWindow
// @run-at       document-start
// ==/UserScript==

/* ==UserConfig==
Config:
  danmakuTwoState:
    title: 去除精简弹幕
    description: B 站弹幕开关原本是「完整弹幕 → 精简弹幕 → 关闭弹幕」三态。勾选后去除中间的「精简弹幕」，只保留开 / 关两态，点一下直接切换，快捷键 d 同步。取消勾选则保留站点原始三态（已钉死的实验开关需要刷新页面才会恢复）
    type: checkbox
    default: true
  danmakuMergeEnabled:
    title: 合并重复弹幕
    description: 一段时间内重复出现的相同弹幕只保留一条，后面标上「⨯次数」正常飘过；取消则完全恢复原生弹幕
    type: checkbox
    default: true
  danmakuMergeWindow:
    title: 合并窗口
    description: 以一组弹幕的第一条为起点，往后多少秒内的相同弹幕算作「同一段时间」。默认 15 秒
    type: number
    default: 15
    min: 1
    max: 120
    unit: 秒
  danmakuMergeThreshold:
    title: 至少多少条才合并
    description: 同一窗口内的相同弹幕达到这个条数才合并，不足则原样播放。默认 2 条
    type: number
    default: 2
    min: 2
    max: 200
    unit: 条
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
  const VERSION = '1.2.0';
  // 沿用旧脚本的存储命名空间，升级后原有配置和记录不回丢
  const CFG_NS = 'bl_longpress_speed';
  const CFG_GROUP = 'Config';
  const CFG_KEY = 'config';

  const DEFAULTS = {
    danmakuTwoState: true,
    danmakuMergeEnabled: true,
    danmakuMergeWindow: 15,
    danmakuMergeThreshold: 2,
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
      danmakuTwoState: toBool(o.danmakuTwoState, DEFAULTS.danmakuTwoState),
      danmakuMergeEnabled: toBool(o.danmakuMergeEnabled, DEFAULTS.danmakuMergeEnabled),
      danmakuMergeWindow: Math.min(120, Math.max(1, Math.round(toNum(o.danmakuMergeWindow, DEFAULTS.danmakuMergeWindow)))),
      danmakuMergeThreshold: Math.min(200, Math.max(2, Math.round(toNum(o.danmakuMergeThreshold, DEFAULTS.danmakuMergeThreshold)))),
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
    const prev = cfg;
    cfg = normalizeCfg(Object.assign({}, cfg, patch));
    if (prev.danmakuMergeEnabled !== cfg.danmakuMergeEnabled ||
        prev.danmakuMergeWindow !== cfg.danmakuMergeWindow ||
        prev.danmakuMergeThreshold !== cfg.danmakuMergeThreshold) {
      resetMerged();
    }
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
    const prev = cfg;
    cfg = fresh;
    if (prev.danmakuMergeEnabled !== cfg.danmakuMergeEnabled ||
        prev.danmakuMergeWindow !== cfg.danmakuMergeWindow ||
        prev.danmakuMergeThreshold !== cfg.danmakuMergeThreshold) {
      resetMerged();
    }
    return true;
  }

  /* ============================== 公共 UI ============================== */

  const PATH = (typeof location !== 'undefined' && location.pathname) || '/';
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
      // 旧版本打过分隔线标记，升级后清掉，免得残留一条旧横线
      for (const c of childArray(menu)) {
        if (!isExtraItem(c)) continue;
        c.classList.remove(`${NS}-rate-first`);
        c.classList.remove(`${NS}-rate-last`);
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
    '.bpx-player-dm-switch',              // 弹幕开关（三态/两态都别让长按抢走）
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
  const DRAFT_KEY = 'bl_home_history:last';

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

  const UP_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"' +
      ' width="14" height="14" fill="currentColor"' +
      ' aria-hidden="true" focusable="false">' +
      '<rect x="1.15" y="1.15" width="13.7" height="13.7" rx="3.4" fill="none"' +
        ' stroke="currentColor" stroke-width="1.15"/>' +
      '<text x="8" y="8.5" text-anchor="middle" font-size="6.4" font-weight="700"' +
        ' fill="currentColor" stroke="none">UP</text>' +
    '</svg>';

  // 首页卡片自带的 UP 角标优先复用，取不到再退回内置矢量
  let upIconHTML = '';
  function upBadgeHTML() {
    if (upIconHTML) return upIconHTML;

    // 复用站点的图标必须先把 class/style 洗掉：站点的规则会按 em 尺寸、
    // 负外边距覆盖我们写的 14px，图标就会溢出压到 UP 名字上。
    const site = document.querySelector('.bili-video-card__info--owner__up');
    const box = document.createElement('div');
    let svg = null;
    if (site) {
      box.innerHTML = site.outerHTML || '';
      svg = box.querySelector('svg');
    }
    if (svg && svg.children && svg.children.length) {
      svg.removeAttribute('class');
      svg.removeAttribute('style');
      svg.setAttribute('width', '14');
      svg.setAttribute('height', '14');
      // 再把尺寸写成内联样式，避免站点任何全局 svg 规则把它撑大
      svg.setAttribute('style', 'width:14px;height:14px;display:block;flex:none');
      svg.removeAttribute('focusable');
      upIconHTML = svg.outerHTML;
    } else {
      upIconHTML = UP_SVG;
    }
    return upIconHTML;
  }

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

  function storeGet(key) {
    let v;
    try {
      if (typeof GM_getValue === 'function') v = GM_getValue(key, null);
    } catch (_) { /* ignore */ }
    if (v === undefined || v === null) v = lsGet(key);
    return v;
  }

  function storeSet(key, value) {
    try {
      if (typeof GM_setValue === 'function') { GM_setValue(key, value); return; }
    } catch (_) { /* ignore */ }
    lsSet(key, value);
  }

  function recGet() { return storeGet(REC_KEY); }
  function recSet(value) { storeSet(REC_KEY, value); }
  // 卸载时兜底用的「最后一屏」：GM_setValue 是异步消息，页面卸载后不一定来得及落盘；
  // localStorage.setItem 是同步的，所以额外同步写一份，下次打开时再并回历史。
  function draftGet() {
    const ls = lsGet(DRAFT_KEY);
    if (ls && typeof ls === 'object') return ls;
    return storeGet(DRAFT_KEY);
  }
  function draftSet(value) {
    lsSet(DRAFT_KEY, value);
    storeSet(DRAFT_KEY, value);
  }
  function draftClear() {
    try { localStorage.removeItem(DRAFT_KEY); } catch (_) { /* ignore */ }
    storeSet(DRAFT_KEY, null);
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
    const out = { title: '', href: '', cover: '', up: '', date: '', dur: '' };
    if (!card || typeof card.querySelector !== 'function') return out;

    const titEl = card.querySelector('.bili-video-card__info--tit') ||
                  card.querySelector('h3') ||
                  card.querySelector('[title]');
    if (titEl) out.title = attr(titEl, 'title') || textOf(titEl);
    if (!out.title) out.title = textOf(card).slice(0, 80);

    out.href = fixUrl(attr(card.querySelector('a'), 'href'));

    const img = card.querySelector('img');
    if (img) out.cover = fixUrl(attr(img, 'src') || attr(img, 'data-src'));

    const owner = card.querySelector('.bili-video-card__info--author');
    if (owner) out.up = attr(owner, 'title') || textOf(owner);
    if (!out.up) {
      const any = card.querySelector('.bili-video-card__info--owner');
      if (any) out.up = textOf(any);
    }

    const dateEl = card.querySelector('.bili-video-card__info--date');
    if (dateEl) out.date = textOf(dateEl).replace(/^[·\s]+/, '');

    // 时长：首页卡片的角标，形如 12:34 / 1:02:03
    const durEl = card.querySelector('.bili-video-card__stats__duration') ||
                  card.querySelector('.bili-video-card__info--duration') ||
                  card.querySelector('[class*="duration"]');
    if (durEl) out.dur = normDur(textOf(durEl));
    return out;
  }

  // 只接受 mm:ss / h:mm:ss 形式，防止把「3 小时前」之类的文案当时长
  function normDur(s) {
    const t = String(s || '').replace(/\s+/g, '');
    const m = t.match(/(\d{1,2}:\d{2}(?::\d{2})?)$/);
    return m ? m[1] : '';
  }

  function readVideos() {
    const out = [];
    const seen = {};
    for (const card of getCards()) {
      const m = readCard(card);
      if (!m.href || seen[m.href]) continue;
      seen[m.href] = 1;
      out.push({ title: m.title, href: m.href, cover: m.cover, up: m.up, date: m.date, dur: m.dur });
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
  let clickBound = false;
  let historyStarted = false;
  let bootTimer = 0;
  let remountTimer = 0;
  let refreshTimer = 0;
  let leaveBound = false;
  let pendingRefresh = null;
  let suppressCloseSig = '';

  function normalize(rec) {
    if (!rec || typeof rec.t !== 'number') return null;
    const src = Array.isArray(rec.videos) ? rec.videos : (Array.isArray(rec.meta) ? rec.meta : null);
    if (!src || !src.length) return null;
    const videos = [];
    for (const v of src) {
      if (!v) continue;
      const href = fixUrl(v.href);
      if (!href) continue;
      videos.push({
        title: v.title || '',
        href: href,
        cover: fixUrl(v.cover || ''),
        up: v.up || '',
        date: v.date || '',
        dur: normDur(v.dur) || ''
      });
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
    // 上一次页面关闭 / 刷新时卸载事件里同步存下的「最后一屏」，
    // 如果历史里还没有它（GM 异步写入没来得及落盘），这里补进去。
    let recovered = false;
    const rawDraft = draftGet();
    const draft = normalize(rawDraft);
    if (draft) {
      const dup = records.some((r) => r.sig && r.sig === draft.sig);
      const expired = now() - draft.t >= retentionMs();
      if (!dup && !expired) { records.push(draft); recovered = true; }
      else draftClear();
    } else if (rawDraft) {
      draftClear();
    }
    prune();
    if (recovered) save();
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

  function setCurrent(batch) {
    current = batch || null;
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

  // 关闭页面 / 浏览器刷新时，当前还挂在首页的这一屏也要入库：
  // 原来只有点「换一换」才会保存，直接关闭或浏览器刷新就丢了。
  function flushCurrent() {
    if (!historyStarted) return null;
    let lastRec = null;
    if (pendingRefresh) {
      const p = pendingRefresh;
      pendingRefresh = null;
      if (!(suppressCloseSig && p.sig === suppressCloseSig)) {
        const rec = commitBatch(p);
        if (rec) lastRec = rec;
      }
    }
    // 卸载事件触发时 DOM 通常还在，现抓一份最准；抓不到再用内存里的当前屏
    const live = captureBatch(now());
    const src = live || current;
    if (!src || !src.videos || !src.videos.length) return lastRec;
    if (suppressCloseSig && src.sig === suppressCloseSig) return lastRec;
    const batch = {
      t: (current && current.sig === src.sig) ? current.t : src.t,
      sig: src.sig,
      videos: src.videos
    };
    const rec = commitBatch(batch);
    if (rec) lastRec = rec;
    setCurrent(batch);
    draftSet(batch);
    return lastRec;
  }

  function onHistoryLeave(e) {
    if (e && e.persisted) return;   // 进了往返缓存（bfcache），页面不算关闭
    try { flushCurrent(); } catch (_) { /* ignore */ }
  }

  function clearRecords() {
    records = [];
    save();
    suppressCloseSig = signature();
    pendingRefresh = null;
    setCurrent(null);
    draftClear();
    renderList();
  }

  // 轮询兜底：首屏没抓到时补抓；站点自己把推荐换掉时同步「当前屏」，
  // 保证关闭 / 刷新页面时存下的就是眼前这一屏（这里不写历史）
  function ensureCurrent() {
    if (!historyStarted || refreshTimer || pendingRefresh) return;
    const sig = signature();
    if (!sig) return;
    if (suppressCloseSig && sig === suppressCloseSig) return;
    if (current && current.sig === sig) return;
    const videos = readVideos();
    if (!videos.length) return;
    setCurrent({ t: now(), sig: sig, videos: videos });
    if (panelOpen) renderList();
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
      const thumb = mk('span', 'bltk-hh-thumb');
      const img = document.createElement('img');
      img.className = 'bltk-hh-cover';
      img.setAttribute('src', v.cover);
      img.setAttribute('loading', 'lazy');
      img.setAttribute('alt', '');
      thumb.appendChild(img);
      if (v.dur) thumb.appendChild(mk('span', 'bltk-hh-dur', v.dur));
      a.appendChild(thumb);
    } else {
      const thumb = mk('span', 'bltk-hh-thumb');
      thumb.appendChild(mk('span', 'bltk-hh-cover is-empty'));
      if (v.dur) thumb.appendChild(mk('span', 'bltk-hh-dur', v.dur));
      a.appendChild(thumb);
    }

    const body = mk('div', 'bltk-hh-body');
    body.appendChild(mk('span', 'bltk-hh-vtitle', v.title || '（无标题）'));

    if (v.up || v.date) {
      const meta = mk('div', 'bltk-hh-meta');
      if (v.up) {
        const up = mk('span', 'bltk-hh-up');
        const icon = mk('span', 'bltk-hh-up-icon');
        icon.innerHTML = upBadgeHTML();
        up.appendChild(icon);
        up.appendChild(mk('span', 'bltk-hh-upname', v.up));
        meta.appendChild(up);
      }
      if (v.date) meta.appendChild(mk('span', 'bltk-hh-date', v.date));
      body.appendChild(meta);
    }

    a.appendChild(body);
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
    // 用户主动点了「换一换」：即使刚清空过历史，这一屏也该重新记进去
    suppressCloseSig = '';

    const clickAt = now();
    const pending = {
      t: current ? current.t : clickAt,
      sig: before,
      videos: readVideos()
    };
    if (!pending.videos.length) return;
    pendingRefresh = pending;

    let tries = 0;
    refreshTimer = setInterval(() => {
      tries++;
      const after = signature();

      if (after && after !== before) {
        clearInterval(refreshTimer);
        refreshTimer = 0;
        setTimeout(() => {
          if (!historyStarted) return;
          if (signature() === before) {
            if (pendingRefresh === pending) pendingRefresh = null;
            return;
          }
          // 页面在这 260ms 内被关掉时 flushCurrent 已经把上一屏存过了，这里别再存一次
          if (pendingRefresh === pending) {
            if (!(suppressCloseSig && pending.sig === suppressCloseSig)) commitBatch(pending);
            pendingRefresh = null;
          }
          const next = captureBatch(now());
          if (next && !(suppressCloseSig && next.sig === suppressCloseSig)) setCurrent(next);
          if (panelOpen) renderList();
        }, SETTLE_MS);
      } else if (tries >= REFRESH_POLL_MAX) {
        clearInterval(refreshTimer);
        refreshTimer = 0;
        if (pendingRefresh === pending) pendingRefresh = null;
      }
    }, REFRESH_POLL_MS);
  }

  function mount() {
    const roll = findRollBtn();
    if (!roll) return false;
    ensureButton(roll);
    ensureCurrent();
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
          ensureCurrent();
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
    if (!leaveBound) {
      leaveBound = true;
      try { window.addEventListener('pagehide', onHistoryLeave); } catch (_) { /* ignore */ }
      try { window.addEventListener('beforeunload', onHistoryLeave); } catch (_) { /* ignore */ }
    }
    bootHome();
  }

  function stopHomeHistory() {
    if (!historyStarted) return;
    historyStarted = false;
    clearInterval(bootTimer); bootTimer = 0;
    clearInterval(remountTimer); remountTimer = 0;
    clearInterval(refreshTimer); refreshTimer = 0;
    if (leaveBound) {
      leaveBound = false;
      try { window.removeEventListener('pagehide', onHistoryLeave); } catch (_) { /* ignore */ }
      try { window.removeEventListener('beforeunload', onHistoryLeave); } catch (_) { /* ignore */ }
    }
    closePanel();
    const btn = document.getElementById(BTN_ID);
    if (btn) removeEl(btn);
    setCurrent(null);
    draftClear();
    suppressCloseSig = '';
    pendingRefresh = null;
  }

  /* ============================== 弹幕两态化 ============================== */

  // 站方把播放器弹幕开关改成了「开启 → 精简 → 关闭」三态（实验位 dm_three_state_switch），
  // 这里把它恢复成「开 / 关」两态，四层防线（前一层生效，后面几层就不动手）：
  //   1. 钉死实验开关 —— window.webAbTest.dm_three_state_switch 只读 false，
  //      播放器自己就退回原生两态开关，后面的层压根不用干活。
  //   2. 清理本地配置 —— localStorage 里 bilibili_player_kv_config 也有同名字段，
  //      是实验开关读不到时的回落值，一并抹掉。
  //   3. 接管点击与 d 键 —— 万一实验还在（开关被拦、站方换了实现），捕获阶段拦下
  //      点击 / d，直接用播放器 API 做一次纯两态切换，跳过「精简」。
  //   4. 看门狗 —— 挂在已有的 1s 轮询上，一旦某个环节漏进来落到了「精简」，就地纠正。
  //
  // 逆向结论：三态枚举 Unset=0 / Open=1 / Concise=2 / Closed=3；点一次走
  // nextDmSwitchState()（1→2、2→3、其余→1）；三态 UI 容器 class 带 `*-danmaku-switch-new`，
  // 处于精简态时勾选框渲染成 indeterminate（aria-checked="mixed"）并带 `*-danmaku-switch-state-2`。
  // 官方 API 是 window.player.danmaku 的 open() / close() / isOpen()。

  const DM_AB_KEY = 'dm_three_state_switch';
  const DM_KV_KEY = 'bilibili_player_kv_config';
  // 撞见「精简」时落到哪一态：true = 弹幕开启（与站方关掉该实验时一致）
  const DM_FALLBACK_OPEN = true;
  const DM_TAG = '[bltk:dm]';

  let dmStarted = false;
  let dmDebugOn = false;

  // 主脚本申请了 @grant，代码跑在沙箱里，页面真正的 window 是 unsafeWindow
  // （webAbTest / player 都挂在它上面）。
  const PW = (function () {
    try {
      if (typeof unsafeWindow !== 'undefined' && unsafeWindow) return unsafeWindow;
    } catch (_) { /* ignore */ }
    return window;
  })();

  function dmLog() {
    if (!dmDebugOn) return;
    try {
      console.log.apply(console, [DM_TAG].concat(Array.prototype.slice.call(arguments)));
    } catch (_) { /* ignore */ }
  }

  function dmWarn() {
    try {
      console.warn.apply(console, [DM_TAG].concat(Array.prototype.slice.call(arguments)));
    } catch (_) { /* ignore */ }
  }

  function dmDesc(obj, key) {
    try { return Object.getOwnPropertyDescriptor(obj, key); } catch (_) { return null; }
  }

  /* ---------- 第 1 层：钉死实验开关 ---------- */

  function dmPinFlag(obj) {
    if (!obj || typeof obj !== 'object') return obj;
    const d = dmDesc(obj, DM_AB_KEY);
    if (d && typeof d.get === 'function') {
      let already = false;
      try { already = d.get() === false; } catch (_) { /* ignore */ }
      if (already) return obj;                        // 已经钉过了
    }
    try {
      Object.defineProperty(obj, DM_AB_KEY, {
        configurable: true,
        enumerable: true,
        get() { return false; },
        set() { dmLog('拦下对 ' + DM_AB_KEY + ' 的赋值'); }
      });
      dmLog('已钉死 ' + DM_AB_KEY + ' = false');
    } catch (e) {
      // 对象被冻结之类的极端情况：退化成写一次普通值
      try { obj[DM_AB_KEY] = false; } catch (_) { /* ignore */ }
      dmWarn('钉死失败，退化为直接赋值', e);
    }
    return obj;
  }

  function dmPinGlobal(name) {
    let cur;
    const d = dmDesc(PW, name);
    // 注意用 PW[name] 而不是 d.value：我们自己已经接管过时 d 是 accessor，
    // 它的 .value 恒为 undefined，再读一次会把页面上的对象弄丢。
    try { cur = PW[name]; } catch (_) { cur = undefined; }
    if (cur) dmPinFlag(cur);
    try {
      Object.defineProperty(PW, name, {
        configurable: true,
        // 页面本来就有的属性保持它原来的可枚举性；我们凭空补的则设为不可枚举，
        // 免得凭空多出一个会被 Object.keys(window) 看到的键。
        enumerable: d ? !!d.enumerable : false,
        get() { return cur; },
        // 页面重新赋值时再钉一次，避免只在启动那一瞬间有效
        set(v) {
          cur = dmPinFlag(v);
          dmLog(name + ' 被重新赋值，已重新钉死');
        }
      });
      dmLog('已接管 window.' + name);
    } catch (e) {
      dmWarn('接管 window.' + name + ' 失败', e);
    }
  }

  function dmReadAbFlag() {
    try {
      const t = PW.webAbTest;
      return t ? t[DM_AB_KEY] : undefined;
    } catch (_) { return undefined; }
  }

  /* ---------- 第 2 层：清理本地回落配置 ---------- */

  function dmStripKvObject(raw) {
    if (typeof raw !== 'string' || raw.indexOf(DM_AB_KEY) === -1) return raw;
    let obj;
    try { obj = JSON.parse(raw); } catch (_) { return raw; }
    if (!obj || typeof obj !== 'object') return raw;
    // 已知落在 dash_config 里；若站方挪到顶层，也一并认
    const holders = [obj.dash_config, obj];
    let hit = false;
    for (let i = 0; i < holders.length; i++) {
      const h = holders[i];
      if (!h || typeof h !== 'object') continue;
      if (!Object.prototype.hasOwnProperty.call(h, DM_AB_KEY)) continue;
      try { delete h[DM_AB_KEY]; hit = true; } catch (_) { /* ignore */ }
    }
    if (!hit) return raw;
    dmLog('已清掉 kv 配置里的 ' + DM_AB_KEY);
    try { return JSON.stringify(obj); } catch (_) { return raw; }
  }

  // hook 之前的原始 getItem：清理落盘那份时必须绕过自己的 hook，
  // 否则读到的已经是清好的值，永远不会真的写回去。
  let dmRawGetItem = null;
  let dmHookedTarget = null;

  function dmHookStorage() {
    if (dmRawGetItem) return;
    try {
      const proto = PW.Storage && PW.Storage.prototype;
      const target = proto || PW.localStorage;
      const rawGet = target.getItem;
      if (typeof rawGet !== 'function') return;
      dmRawGetItem = rawGet;
      dmHookedTarget = target;
      target.getItem = function (k) {
        const v = rawGet.call(this, k);
        return k === DM_KV_KEY ? dmStripKvObject(v) : v;
      };
      dmLog('已 hook getItem');
    } catch (e) {
      dmWarn('hook getItem 失败', e);
    }
  }

  function dmUnhookStorage() {
    if (!dmRawGetItem || !dmHookedTarget) return;
    try { dmHookedTarget.getItem = dmRawGetItem; } catch (_) { /* ignore */ }
    dmRawGetItem = null;
    dmHookedTarget = null;
  }

  // 光 hook 只挡得住运行时的读取，落盘的那份也顺手改掉
  function dmSanitizeKvOnce() {
    try {
      const ls = PW.localStorage;
      if (!ls || !dmRawGetItem) return;
      const raw = dmRawGetItem.call(ls, DM_KV_KEY);
      const next = dmStripKvObject(raw);
      if (next !== raw) {
        ls.setItem(DM_KV_KEY, next);
        dmLog('已清理落盘的 kv 配置');
      }
    } catch (_) { /* ignore */ }
  }

  /* ---------- 播放器 API ---------- */

  function dmApi() {
    try {
      const p = PW.player;
      if (p && p.danmaku && typeof p.danmaku === 'object') return p.danmaku;
    } catch (_) { /* ignore */ }
    return null;
  }

  function dmApiIsOpen() {
    const a = dmApi();
    if (!a || typeof a.isOpen !== 'function') return null;
    try { return !!a.isOpen(); } catch (_) { return null; }
  }

  function dmApiSet(open) {
    const a = dmApi();
    if (!a) return false;
    try {
      if (open && typeof a.open === 'function') { a.open(); return true; }
      if (!open && typeof a.close === 'function') { a.close(); return true; }
    } catch (e) {
      dmWarn('调用弹幕 API 失败', e);
    }
    return false;
  }

  /* ---------- 第 3 层：DOM 判定 ---------- */

  const DM_SWITCH_SELECTORS = [
    '.bpx-player-dm-switch',
    '.bilibili-player-video-btn-danmaku',
    '[class*="dm-switch"]'
  ];
  const DM_CONCISE_RE = /danmaku-switch-state-2|dm-switch-state-2/;
  const DM_THREE_UI_RE = /danmaku-switch-new|dm-switch-new/;

  function dmFindSwitch() {
    for (let i = 0; i < DM_SWITCH_SELECTORS.length; i++) {
      let n = null;
      try { n = document.querySelector(DM_SWITCH_SELECTORS[i]); } catch (_) { n = null; }
      if (n) return n;
    }
    return null;
  }

  function dmClassOf(node) {
    try { return typeof node.className === 'string' ? node.className : ''; } catch (_) { return ''; }
  }

  function dmSwitchBox(node) {
    try { return node && node.querySelector ? node.querySelector('input[type="checkbox"]') : null; } catch (_) { return null; }
  }

  // 当前是不是「精简弹幕」：勾选框 indeterminate，或某层祖先带 state-2
  function dmIsConcise(node) {
    if (!node) return false;
    const box = dmSwitchBox(node);
    if (box) {
      if (box.indeterminate === true) return true;
      let aria = '';
      try { aria = box.getAttribute ? (box.getAttribute('aria-checked') || '') : ''; } catch (_) { aria = ''; }
      if (aria === 'mixed') return true;
    }
    let cur = node;
    for (let i = 0; i < 3 && cur; i++) {
      if (DM_CONCISE_RE.test(dmClassOf(cur))) return true;
      cur = cur.parentElement || null;
    }
    return false;
  }

  // 三态组件是否还在（容器带 `*-danmaku-switch-new`，或勾选框是 mixed）
  function dmHasThreeStateUI() {
    try {
      if (document.querySelector('[class*="danmaku-switch-new"]')) return true;
    } catch (_) { /* ignore */ }
    const node = dmFindSwitch();
    if (!node) return false;
    if (DM_THREE_UI_RE.test(dmClassOf(node))) return true;
    return dmIsConcise(node);
  }

  /* ---------- 切换动作 ---------- */

  // 尽力把开关上的「中间态」痕迹擦掉：真站点会按播放器状态自行重绘，
  // 这里只是防止某些情况下站点不重绘、UI 永远卡在 indeterminate。
  function dmSyncSwitchUI(open) {
    const box = dmSwitchBox(dmFindSwitch());
    if (!box) return;
    try {
      if (box.indeterminate) box.indeterminate = false;
      const aria = box.getAttribute ? box.getAttribute('aria-checked') : null;
      if (aria === 'mixed' && box.setAttribute) box.setAttribute('aria-checked', open ? 'true' : 'false');
    } catch (_) { /* ignore */ }
  }

  // 落到指定的两态之一。调用播放器 API 之后，如果站点没有跟着重绘，
  // 就把勾选框上的「中间态」痕迹擦掉，保证 UI 上永远只剩开 / 关两种样子。
  // 注意：这里刻意不为了“逼站点更新”去做一次反向切换——那会让弹幕闪一下。
  function dmApplyState(open) {
    const ok = dmApiSet(open);
    dmSyncSwitchUI(open);
    return ok;
  }

  function dmToggle() {
    const node = dmFindSwitch();
    if (node && dmIsConcise(node)) {
      // 精简态没有“取反”的说法，直接落到配置的那一态
      return dmApplyState(DM_FALLBACK_OPEN);
    }
    const open = dmApiIsOpen();
    if (open === null) return false;
    return dmApplyState(!open);
  }

  function dmForceTwoState(reason) {
    const node = dmFindSwitch();
    if (!node || !dmIsConcise(node)) return false;
    dmLog('撞见「精简」态，纠正为 ' + (DM_FALLBACK_OPEN ? 'open' : 'closed') + '（' + reason + '）');
    return dmApplyState(DM_FALLBACK_OPEN);
  }

  // 只在自动接管下用：放站点自己处理，稍后回来看有没有落进精简
  let dmSettleToken = 0;
  function dmScheduleSettle(reason) {
    const token = ++dmSettleToken;
    [0, 80, 300].forEach(function (ms) {
      try {
        setTimeout(function () {
          if (token !== dmSettleToken) return;      // 已经有更新的一次调度
          if (!dmStarted) return;
          dmForceTwoState(reason);
        }, ms);
      } catch (_) { /* ignore */ }
    });
  }

  function dmShouldHardTakeOver() {
    // 只有确认三态 UI 还活着、且播放器 API 可用，才硬接管（最不打扰原生行为）
    return dmHasThreeStateUI() && !!dmApi();
  }

  /* ---------- 第 3 层：接管点击与 d 键 ---------- */

  function dmOnClickCapture(e) {
    if (!dmStarted || !cfg.danmakuTwoState) return;
    if (e.button !== undefined && e.button !== 0) return;
    const node = dmFindSwitch();
    if (!node) return;
    let inside = false;
    try { inside = !!(node.contains && node.contains(e.target)); } catch (_) { inside = false; }
    if (!inside) return;

    if (dmShouldHardTakeOver()) {
      // 先试着切，切不动就把事件还给站点，免得开关变成死键
      if (!dmToggle()) return;
      try {
        e.preventDefault();
        e.stopImmediatePropagation();
      } catch (_) { /* ignore */ }
      dmLog('点击已接管');
      return;
    }
    dmScheduleSettle('click');
  }

  function dmIsEditable(node) {
    if (!node) return false;
    try {
      if (node.isContentEditable) return true;
      const tag = String(node.tagName || '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
      if (node.closest && node.closest('[contenteditable="true"], .bpx-player-dm-input, .reply-box-container, .comment-container')) {
        return true;
      }
    } catch (_) { /* ignore */ }
    return false;
  }

  function dmIsHotkeyD(e) {
    if (e.key === 'd' || e.key === 'D') return true;
    if (!e.key) return e.keyCode === 68 || e.which === 68;
    return false;
  }

  function dmOnKeyDownCapture(e) {
    if (!dmStarted || !cfg.danmakuTwoState) return;
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.isComposing || e.keyCode === 229) return;      // 输入法组字时别抢
    if (!dmIsHotkeyD(e)) return;
    if (dmIsEditable(e.target) || dmIsEditable(document.activeElement)) return;
    if (!dmFindSwitch()) return;                          // 没有播放器开关，d 还是 d

    if (dmShouldHardTakeOver()) {
      if (!dmToggle()) return;
      try {
        e.preventDefault();
        e.stopImmediatePropagation();
      } catch (_) { /* ignore */ }
      dmLog('d 键已接管');
      return;
    }
    dmScheduleSettle('hotkey');
  }

  /* ---------- 第 4 层：看门狗 ---------- */

  let dmObserver = null;
  let dmObservedNode = null;
  let dmListeners = [];

  function dmAttachObserver() {
    const node = dmFindSwitch();
    if (!node || node === dmObservedNode) return;
    dmObservedNode = node;
    try {
      if (dmObserver) dmObserver.disconnect();
      dmObserver = new MutationObserver(function () { if (dmStarted) dmForceTwoState('mutation'); });
      dmObserver.observe(node, {
        attributes: true,
        attributeFilter: ['class', 'aria-checked'],
        subtree: true,
        childList: true
      });
    } catch (_) { /* ignore */ }
  }

  // 由脚本自己的 1s 轮询调用：只做一次 querySelector + class 判定，开销可忽略
  function dmWatchTick() {
    if (!dmStarted || !cfg.danmakuTwoState) return;
    dmAttachObserver();
    dmForceTwoState('interval');
  }

  function dmBind(node, type, fn) {
    try { node.addEventListener(type, fn, true); dmListeners.push([node, type, fn]); } catch (_) { /* ignore */ }
  }

  function dmStart() {
    if (dmStarted || !cfg.danmakuTwoState) return;
    dmStarted = true;
    // 1、2 层必须在 document-start 就跑完——赶在播放器 bundle 之前
    dmPinGlobal('webAbTest');
    dmPinGlobal('abtest');
    dmHookStorage();
    dmSanitizeKvOnce();
    // 3 层：站点监听器可能挂在任意一层，window + document 都先注册
    dmBind(window, 'click', dmOnClickCapture);
    dmBind(window, 'keydown', dmOnKeyDownCapture);
    dmBind(document, 'click', dmOnClickCapture);
    dmBind(document, 'keydown', dmOnKeyDownCapture);
    dmLog('已启动，当前实验开关 =', dmReadAbFlag());
  }

  function dmStop() {
    if (!dmStarted) return;
    dmStarted = false;
    for (const [node, type, fn] of dmListeners) {
      try { node.removeEventListener(type, fn, true); } catch (_) { /* ignore */ }
    }
    dmListeners = [];
    try { if (dmObserver) { dmObserver.disconnect(); dmObserver = null; } } catch (_) { /* ignore */ }
    dmObservedNode = null;
    dmUnhookStorage();
    // 实验开关已经被 defineProperty 钉死，撤销不回来；
    // 关掉开关后刷新页面才是彻底恢复站方三态（面板描述里写了这一点）
  }

  function dmState() {
    const node = dmFindSwitch();
    return {
      enabled: !!cfg.danmakuTwoState,
      started: dmStarted,
      hasSwitch: !!node,
      threeStateUI: dmHasThreeStateUI(),
      concise: node ? dmIsConcise(node) : false,
      open: dmApiIsOpen(),
      abFlag: dmReadAbFlag()
    };
  }

  /* ============================== 弹幕合并 ============================== */

  const COUNT_MARK = '⨯';
  const MARK_CLASS = 'bdm-merge-dm';
  const COUNT_CLASS = 'bdm-merge-count';
  const TIP_BG_CLASS = 'bdm-merge-tip-bg';
  const TIP_HOST_CLASS = 'bdm-merge-tip-host';
  const SEEK_PRE_SEC = 10;
  const COMPACT_TIP_SVG = '<svg xmlns="http://www.w3.org/2000/svg" fill="none" data-pointer="none" viewBox="0 0 60 48"><g clip-path="url(#__lRjKKzE__a)"><path fill="#000" fill-opacity=".703" fill-rule="evenodd" d="M0 27.075C0 16.07 8.92 7.149 19.925 7.149h4.91L29.523 1l4.741 6.15h4.812C50.079 7.15 59 16.07 59 27.074 59 38.079 50.079 47 39.075 47h-19.15C8.921 47 0 38.08 0 27.075Z" clip-rule="evenodd"></path><path stroke="#fff" stroke-linejoin="round" stroke-opacity=".496" d="M29.918.695a.5.5 0 0 0-.794.002l-4.536 5.952h-3.663C9.645 6.65.5 15.794.5 27.075.5 38.355 9.645 47.5 20.925 47.5h18.15c11.28 0 20.425-9.145 20.425-20.425 0-11.281-9.145-20.426-20.425-20.426h-4.566L29.918.695Z"></path></g><defs><clipPath id="__lRjKKzE__a"><path fill="#fff" d="M0 0h60v48H0z"></path></clipPath></defs></svg>';

  /* ---------- 条目字段与合并规则 ---------- */

  function stimeOf(item) {
    const v = (item && item.stime != null) ? item.stime : (item && item.progress);
    if (typeof v === 'number') {
      if (v !== v || v === Infinity || v === -Infinity) return 0;
      return v > 100000 ? v / 1000 : v;
    }
    if (v == null) return 0;
    const n = Number(v);
    if (!Number.isFinite(n)) return 0;
    return n > 100000 ? n / 1000 : n;
  }

  function origTextOf(item) {
    if (!item) return '';
    const v = (item._bdmOrigText != null) ? item._bdmOrigText : item.text;
    if (typeof v === 'string') return v.trim();
    return String(v == null ? '' : v).trim();
  }

  function dmidOf(item) {
    const v = (item && item.dmid != null) ? item.dmid : '';
    return typeof v === 'string' ? v : String(v);
  }
  function modeOf(item) {
    const m = item && item.mode;
    if (typeof m === 'number') return m;
    return m == null ? 0 : (+m || 0);
  }
  function colorOf(item) {
    const v = item && item.color;
    if (v === undefined || v === null || v === '') return 16777215;
    if (typeof v === 'number') return Number.isFinite(v) ? v : 16777215;
    const n = Number(v);
    return Number.isFinite(n) ? n : 16777215;
  }

  function mergeKeyOf(item) {
    if (!item || typeof item !== 'object') return '';
    const text = origTextOf(item);
    if (!text) return '';
    const mode = modeOf(item);
    if (mode !== 1 && mode !== 4 && mode !== 5 && mode !== 6) return '';
    if (item.animation || item.picture || item.head || item.tail) return '';
    if (item.border || item.likes || item.canvas) return '';
    if (item.isHighLike || item.resource || item.resUrl || item.colorfulImg) return '';
    if (Number(item.attr) === 2) return '';
    const base = mode + '\u0001' + text;
    if (mode === 4 || mode === 5) return base + '\u0001' + colorOf(item);
    return base;
  }

  function isMergeable(item) {
    return mergeKeyOf(item) !== '';
  }

  function mergeText(text, count) {
    return String(text) + ' ' + COUNT_MARK + count;
  }

  const NO_MEMBERS = [];

  function bucketTimes(arr) {
    const cached = arr.__bdmTimes;
    if (cached && cached.length === arr.length) return cached;
    const n = arr.length;
    const times = new Array(n);
    for (let i = 0; i < n; i++) times[i] = stimeOf(arr[i]);
    try { arr.__bdmTimes = times; } catch (e) { /* ignore */ }
    return times;
  }

  /* ---------- 窗口计数 ---------- */

  function countAhead(list, anchor, config, floorSec, isTaken, beforeSec, anchorSecHint) {
    const c = config || cfg;
    const win = Number(c.danmakuMergeWindow != null ? c.danmakuMergeWindow : c.windowSec) || 15;
    const floor = (Number.isFinite(floorSec) ? Number(floorSec) : 0);
    const anchorSec = Number.isFinite(anchorSecHint) ? anchorSecHint : stimeOf(anchor);
    const hasBefore = Number.isFinite(beforeSec);

    const endSec = hasBefore ? beforeSec - 1e-6 : anchorSec + win;

    const taken = (typeof isTaken === 'function') ? isTaken : function () { return false; };

    let count = 0;
    let members = null;
    const arr = Array.isArray(list) ? list : [];

    if (anchorSec < floor - 1e-6) return { count: 0, members: NO_MEMBERS };

    const times = bucketTimes(arr);
    const startSec = Math.max(anchorSec, floor) - 1e-6;
    let lo = 0, hi = arr.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (times[mid] < startSec) lo = mid + 1;
      else hi = mid;
    }

    for (let i = lo; i < arr.length; i++) {
      const it = arr[i];
      if (!it) continue;
      if (it !== anchor && taken(it)) continue;

      const s = times[i];
      if (s > endSec + 1e-6) break;
      if (hasBefore && s >= beforeSec - 1e-6) break;
      if (s < floor) continue;
      if (s < anchorSec - 1e-6) continue;

      count++;
      if (it !== anchor) {
        if (!members) members = [];
        members.push(it);
      }
    }
    return { count: count, members: members || NO_MEMBERS };
  }

  /* ---------- 运行时状态 ---------- */

  let curGp = null;
  let curFp = null;
  let curNano = null;
  let curNanoMgr = null;

  let taken = new Set();

  let takenItems = new WeakSet();

  let applied = new Set();

  let seekFloorSec = null;

  let seekBaseSec = null;

  const stat = { batches: 0, items: 0, groups: 0, mergedItems: 0 };

  let hoverMergedModel = null;
  let hoverMergedEl = null;

  let hoverItem = null;
  let lastItem = null;

  let hoverSource = '';

  function floorSec() {
    if (seekFloorSec === null) return 0;
    return Math.max(0, seekFloorSec);
  }

  function clearMarkClass(item) {
    if (!item) return;
    const cur = String(item.divClassName || '');
    if (cur.indexOf(MARK_CLASS) < 0) return;
    item.divClassName = cur
      .split(/\s+/)
      .filter(function (s) { return s && s !== MARK_CLASS; })
      .join(' ');
  }

  function restoreOne(item) {
    if (!item) return;
    if (item._bdmOrigText != null) item.text = item._bdmOrigText;
    clearMarkClass(item);
    try {
      item._bdmMerged = false;
      item._bdmMergeCount = 0;
      item._bdmMergeBase = '';
      item._bdmMergeText = '';
    } catch (e) { /* ignore */ }
  }

  function resetMerged() {
    applied.forEach(restoreOne);
    applied = new Set();
    taken = new Set();
    takenItems = new WeakSet();
    clearHover();
  }

  function isTakenMember(it) {
    if (!it) return false;
    if (takenItems.has(it)) return true;
    if (!taken.size) return false;
    return taken.has(dmidOf(it));
  }

  function resetAll() {
    resetMerged();
    seekFloorSec = null;
    seekBaseSec = null;
    stat.batches = 0;
    stat.items = 0;
    stat.groups = 0;
    stat.mergedItems = 0;
  }

  /* ---------- 分桶索引 ---------- */

  function compareItems(a, b) {
    const d = stimeOf(a) - stimeOf(b);
    if (d !== 0) return d;
    const da = dmidOf(a), db = dmidOf(b);
    return da < db ? -1 : (da > db ? 1 : 0);
  }

  function sortBucketWithTimes(bucket, times) {
    const n = bucket.length;
    if (n < 2) return;
    const idx = new Array(n);
    for (let i = 0; i < n; i++) idx[i] = i;
    idx.sort(function (ia, ib) {
      const d = times[ia] - times[ib];
      if (d !== 0) return d;
      const da = dmidOf(bucket[ia]), db = dmidOf(bucket[ib]);
      return da < db ? -1 : (da > db ? 1 : 0);
    });
    const items = new Array(n);
    const ts = new Array(n);
    for (let i = 0; i < n; i++) {
      items[i] = bucket[idx[i]];
      ts[i] = times[idx[i]];
    }
    for (let i = 0; i < n; i++) bucket[i] = items[i];
    try { bucket.__bdmTimes = ts; } catch (e) { /* ignore */ }
  }

  function ensureBucketTimes(bucket) {
    let times = bucket.__bdmTimes;
    if (times && times.length === bucket.length) return times;
    times = new Array(bucket.length);
    for (let i = 0; i < bucket.length; i++) times[i] = stimeOf(bucket[i]);
    try { bucket.__bdmTimes = times; } catch (e) { /* ignore */ }
    return times;
  }

  function indexForArr(holder, arr) {
    if (!arr || typeof arr.length !== 'number') return null;
    if (!holder) return null;

    let cache = holder.__bdmIndex;
    if (cache && cache.arr === arr && cache.len === arr.length && !cache.dirty) return cache.map;

    if (cache && arr.length > cache.len &&
      (cache.len === 0 || arr[cache.len - 1] === cache.lastItem)) {

      const map = cache.map;
      if (!cache.itemBucket) cache.itemBucket = new WeakMap();
      if (!cache.itemTime) cache.itemTime = new WeakMap();
      const itemBucket = cache.itemBucket;
      const itemTime = cache.itemTime;
      const touched = new Map();
      for (let i = cache.len; i < arr.length; i++) {
        const it = arr[i];
        const key = mergeKeyOf(it);
        if (!key) continue;
        let bucket = map.get(key);
        const s = stimeOf(it);
        itemTime.set(it, s);
        if (!bucket) {
          bucket = [it];
          map.set(key, bucket);
          itemBucket.set(it, bucket);
          continue;
        }
        itemBucket.set(it, bucket);
        let info = touched.get(bucket);
        if (!info) {
          const times = ensureBucketTimes(bucket);
          info = { bucket: bucket, needsSort: false, times: times };
          touched.set(bucket, info);
          itemTime.set(bucket[0], times[0]);
        }
        if (bucket.length) {
          const lastSec = info.times[info.times.length - 1];
          if (lastSec > s || (lastSec === s && compareItems(bucket[bucket.length - 1], it) > 0)) {
            info.needsSort = true;
          }
        }
        bucket.push(it);
        info.times.push(s);
      }
      touched.forEach(function (info) {
        if (info.needsSort) sortBucketWithTimes(info.bucket, info.times);
      });
      cache.len = arr.length;
      cache.arr = arr;
      cache.lastItem = arr.length ? arr[arr.length - 1] : null;
      cache.dirty = false;
      return map;
    }

    const map = new Map();
    const itemBucket = new WeakMap();
    const itemTime = new WeakMap();
    const toSort = new Map();
    for (let i = 0; i < arr.length; i++) {
      const it = arr[i];
      const key = mergeKeyOf(it);
      if (!key) continue;
      let bucket = map.get(key);
      const s = stimeOf(it);
      itemTime.set(it, s);
      if (!bucket) {
        bucket = [it];
        map.set(key, bucket);
        itemBucket.set(it, bucket);
        continue;
      }
      itemBucket.set(it, bucket);
      let times = toSort.get(bucket);
      if (!times) {
        times = ensureBucketTimes(bucket);
        toSort.set(bucket, times);
        itemTime.set(bucket[0], times[0]);
      }
      if (bucket.length) {
        const last = bucket[bucket.length - 1];
        const lastSec = times[times.length - 1];
        if (lastSec > s || (lastSec === s && compareItems(last, it) > 0)) {
          times.__needsSort = true;
        }
      }
      bucket.push(it);
      times.push(s);
    }
    toSort.forEach(function (times, bucket) {
      if (times.__needsSort) sortBucketWithTimes(bucket, times);
    });

    cache = {
      arr: arr,
      len: arr.length,
      lastItem: arr.length ? arr[arr.length - 1] : null,
      dirty: false,
      map: map,
      itemBucket: itemBucket,
      itemTime: itemTime
    };
    try { holder.__bdmIndex = cache; } catch (e) { /* ignore */ }
    return map;
  }

  function invalidateIndex(holder) {
    try {
      const cache = holder && holder.__bdmIndex;
      if (cache) cache.dirty = true;
    } catch (e) { /* ignore */ }
  }

  function lookupBucket(holder, item, arr) {
    const map = indexForArr(holder, arr);
    if (!map) return null;
    const cache = holder && holder.__bdmIndex;
    const ib = cache && cache.itemBucket;
    let bucket = ib ? ib.get(item) : undefined;
    let time = (cache && cache.itemTime) ? cache.itemTime.get(item) : undefined;
    if (!bucket) {
      const key = mergeKeyOf(item);
      if (!key) return null;
      bucket = map.get(key) || null;
    }
    if (!bucket) return null;
    if (typeof time !== 'number') time = stimeOf(item);
    return { bucket: bucket, time: time };
  }

  /* ---------- 渲染时判定 ---------- */

  function decideMerge(item, holder, arr) {
    if (!item) return false;
    if (takenItems.has(item)) return true;

    if (taken.size) {
      const id = dmidOf(item);
      if (id && taken.has(id)) return true;
    }

    if (applied.size && applied.has(item)) return false;

    const stale = item._bdmOrigText != null || item._bdmMerged === true;

    if (!cfg.danmakuMergeEnabled) {
      if (stale) { restoreOne(item); applied.delete(item); }
      return false;
    }

    const info = lookupBucket(holder, item, arr);
    if (!info) {
      if (stale) { restoreOne(item); applied.delete(item); }
      return false;
    }

    const bucket = info.bucket;
    if (bucket.length < cfg.danmakuMergeThreshold) {
      if (stale) { restoreOne(item); applied.delete(item); }
      return false;
    }

    const anchorSec = info.time;
    const inPreZone = seekBaseSec !== null && anchorSec < seekBaseSec - 1e-6;
    const res = countAhead(bucket, item, cfg, floorSec(), isTakenMember,
      inPreZone ? seekBaseSec : null, anchorSec);
    if (res.count < cfg.danmakuMergeThreshold) {
      if (stale) { restoreOne(item); applied.delete(item); }
      return false;
    }

    const base = origTextOf(item);
    if (item._bdmOrigText == null) item._bdmOrigText = base;
    const merged = mergeText(base, res.count);
    if (item.text !== merged) item.text = merged;
    try {
      item._bdmMerged = true;
      item._bdmMergeCount = res.count;
      item._bdmMergeBase = base;
      item._bdmMergeText = merged;
    } catch (e) { /* ignore */ }

    const cls = String(item.divClassName || '');
    if (cls.indexOf(MARK_CLASS) < 0) {
      item.divClassName = (cls ? cls + ' ' : '') + MARK_CLASS;
    }
    applied.add(item);

    let hidden = 0;
    for (let i = 0; i < res.members.length; i++) {
      const m = res.members[i];
      takenItems.add(m);
      const mid = dmidOf(m);
      if (!mid) continue;
      taken.add(mid);
      hidden++;
    }

    stat.groups++;
    stat.mergedItems += hidden + 1;
        return false;
  }

  function applySeek(target) {
    if (!Number.isFinite(target) || target < 0) return;
    const floor = Math.max(0, target - SEEK_PRE_SEC);

    if (seekFloorSec === null || Math.abs(seekFloorSec - floor) > 0.05 ||
      seekBaseSec === null || Math.abs(seekBaseSec - target) > 0.05) {
      seekFloorSec = floor;
      seekBaseSec = target;
      resetMerged();
    }
  }

  function maybeMerge(fp, item) {
    const gp = (fp && fp.core) || curGp;
    return decideMerge(item, gp, gp && gp.danmakuArray);
  }

  /* ---------- 旧版内核挂载 ---------- */

  const hookedGpProto = new WeakSet();
  const hookedFpProto = new WeakSet();

  function looksLikeGp(o) {
    return !!(o && typeof o === 'object' &&
      typeof o.multipleAdd === 'function' &&
      o.timeLine && typeof o.timeLine.insert === 'function');
  }

  function looksLikeFp(o) {
    return !!(o && typeof o === 'object' &&
      typeof o.start === 'function' &&
      typeof o.onTime === 'function');
  }

  function digGp(p) {
    if (!p) return null;
    if (looksLikeGp(p)) return p;
    const a = p.danmaku;
    if (looksLikeGp(a)) return a;
    const b = a && a.danmaku;
    if (looksLikeGp(b)) return b;
    const c = b && b.danmaku;
    if (looksLikeGp(c)) return c;
    const m = p.manager;
    if (looksLikeFp(m) && looksLikeGp(m.core)) return m.core;
    return null;
  }

  function findGp() {
    const roots = [PW.player, PW.bilibiliPlayer, PW.__bdmPlayer, PW.player && PW.player.core];
    for (let i = 0; i < roots.length; i++) {
      const gp = digGp(roots[i]);
      if (gp) return gp;
    }
    return null;
  }

  function bdmInstallGp(gp) {
    const proto = Object.getPrototypeOf(gp);
    if (!proto || hookedGpProto.has(proto)) return true;

    const origMultipleAdd = proto.multipleAdd;
    if (typeof origMultipleAdd === 'function') {
      proto.multipleAdd = function (list) {
        try {
          if (Array.isArray(list) && list.length) {
            stat.batches++;
            stat.items += list.length;
            invalidateIndex(this);
          }
        } catch (e) {
          dmWarn('multipleAdd hook 出错', e);
        }
        return origMultipleAdd.apply(this, arguments);
      };
    }

    const origAdd = proto.add;
    if (typeof origAdd === 'function') {
      proto.add = function () {
        try { invalidateIndex(this); } catch (e) { /* ignore */ }
        return origAdd.apply(this, arguments);
      };
    }

    const origReload = proto.reload;
    if (typeof origReload === 'function') {
      proto.reload = function (time) {
        try {
          if (!time) { resetAll(); invalidateIndex(this); }
        } catch (e) {
          dmWarn('reload hook 出错', e);
        }
        return origReload.apply(this, arguments);
      };
    }

    hookedGpProto.add(proto);
    return true;
  }

  function bdmInstallFp(fp) {
    const proto = Object.getPrototypeOf(fp);
    if (!proto || hookedFpProto.has(proto)) return true;

    const origStart = proto.start;
    const origOnTime = proto.onTime;

    let cur = proto, guard = 0, getTextProto = null;
    while (cur && guard++ < 12 && !getTextProto) {
      if (Object.prototype.hasOwnProperty.call(cur, 'getText') && typeof cur.getText === 'function') {
        getTextProto = cur;
      } else cur = Object.getPrototypeOf(cur);
    }
    if (getTextProto) {

      if (!hookedGetTextProto.has(getTextProto)) {
        const origGetText = getTextProto.getText;
        getTextProto.getText = function (item) {
          const model = origGetText.apply(this, arguments);
          try {
            if (model && typeof model === 'object') {
              const mp = Object.getPrototypeOf(model);
              if (model.textData && model.textData._bdmMerged) {
                decorateCount(model.element, model.textData);
              }
              installModelHover(mp);
installOldTextRender(mp);
            }
          } catch (e) { /* ignore */ }
          return model;
        };
        hookedGetTextProto.add(getTextProto);
      }
    }

    proto.start = function (item, time) {
      if (cfg.danmakuMergeEnabled && item) {
        try {
          if (maybeMerge(this, item)) return;   // 被吞掉的重复弹幕：不上屏
        } catch (e) {
          dmWarn('start hook 出错', e);
        }
      } else if (!cfg.danmakuMergeEnabled && item && applied.size) {
        resetMerged();
      }
      return origStart.apply(this, arguments);
    };

    if (typeof origOnTime === 'function') {
      proto.onTime = function (time, seek) {
        try {

          const isSeek = seek !== undefined && seek !== null && +seek >= 0;
          if (isSeek) applySeek(Math.max(0, +seek));
        } catch (e) {
          dmWarn('onTime hook 出错', e);
        }
        return origOnTime.apply(this, arguments);
      };
    }

    hookedFpProto.add(proto);
    return true;
  }

  function wrapCtor(C) {
    if (typeof C !== 'function') return C;
    if (C.__bdmWrapped) return C;
    const wrapped = function () {
      const inst = new.target
        ? Reflect.construct(C, arguments, C)
        : C.apply(this, arguments);
      try {
        PW.__bdmPlayer = inst;
        attachAny(inst);
      } catch (e) { /* ignore */ }
      return inst;
    };
    try {
      Object.setPrototypeOf(wrapped, C);
      wrapped.prototype = C.prototype;
      wrapped.__bdmWrapped = true;
    } catch (e) { /* ignore */ }
    return wrapped;
  }

  function pinCtor() {
    try {
      if (typeof PW.BilibiliPlayer === 'function') {
        PW.BilibiliPlayer = wrapCtor(PW.BilibiliPlayer);
        return;
      }
      let inner = PW.BilibiliPlayer;
      Object.defineProperty(PW, 'BilibiliPlayer', {
        configurable: true,
        enumerable: false,
        get: function () { return inner; },
        set: function (v) { inner = wrapCtor(v); }
      });
    } catch (e) {
      dmWarn('拦截 BilibiliPlayer 失败，改为轮询', e);
    }
  }

  function attach(root) {
    const gp = digGp(root) || (looksLikeGp(root) ? root : null);
    if (!gp) return false;
    if (gp !== curGp) {
      curGp = gp;
      resetAll();
      invalidateIndex(gp);
    }
    const okGp = bdmInstallGp(gp);
    const fp = looksLikeFp(gp.manager) ? gp.manager : null;
    if (fp) {
      curFp = fp;
      bdmInstallFp(fp);
    }
    return okGp;
  }

  /* ---------- 新版内核挂载 ---------- */

  const hookedNanoProto = new WeakSet();
  const hookedNanoMgrProto = new WeakSet();
  const hookedNanoModelProto = new WeakSet();

  function looksLikeNanoEngine(o) {
    return !!(o && typeof o === 'object' &&
      o.manager && typeof o.manager === 'object' &&
      o.manager.dataBase &&
      typeof o.manager.dataBase === 'object' &&
      typeof o.manager.multipleAdd === 'function' &&
      typeof o.addList === 'function' &&
      typeof o.seek === 'function');
  }

  function engineFromNamespace(ns) {
    try {
      if (!ns || typeof ns !== 'object') return null;
      if (typeof ns.getDanmakuX === 'function') {
        const dx = ns.getDanmakuX();
        if (looksLikeNanoEngine(dx)) return dx;
      }
      if (looksLikeNanoEngine(ns)) return ns;
    } catch (e) { /* ignore */ }
    return null;
  }

  function findNanoEngine(root) {
    const p = root || PW.player;
    if (!p) return null;

    let found = engineFromNamespace(p.danmaku);
    if (found) return found;

    try {
      if (p.api && typeof p.api === 'object') {
        found = engineFromNamespace(p.api.danmaku);
        if (found) return found;

        const keys = Object.keys(p.api);
        for (let i = 0; i < keys.length; i++) {
          found = engineFromNamespace(p.api[keys[i]]);
          if (found) return found;
        }
      }
    } catch (e) { /* ignore */ }

    try {
      if (looksLikeNanoEngine(p.danmaku)) return p.danmaku;
      if (looksLikeNanoEngine(p.danmakuX)) return p.danmakuX;
    } catch (e) { /* ignore */ }
    return null;
  }

  function installNanoModel(mgr) {
    try {
      const mm = mgr && mgr.modeMap;
      if (!mm) return;

      const keys = Object.keys(mm);
      for (let i = 0; i < keys.length; i++) {
        const entry = mm[keys[i]];
        const Model = entry && entry.model;
        if (!Model || !Model.prototype || typeof Model.prototype.render !== 'function') continue;
        const proto = Model.prototype;
        if (hookedNanoModelProto.has(proto)) continue;

        const origRender = proto.render;
        proto.render = function () {
          const ret = origRender.apply(this, arguments);
          try {
            if (this.textData && this.textData._bdmMerged && this.element && this.element.classList) {
              this.element.classList.add(MARK_CLASS);
              decorateCount(this.element, this.textData);
            }
          } catch (e) { /* ignore */ }
          return ret;
        };
        hookedNanoModelProto.add(proto);
        installModelHover(proto);
      }
    } catch (e) {
      dmWarn('nano 模型 hook 出错', e);
    }
  }

  function installNano(engine) {
    const proto = Object.getPrototypeOf(engine);
    if (proto && !hookedNanoProto.has(proto)) {

      const origSeek = proto.seek;
      if (typeof origSeek === 'function') {
        proto.seek = function (time, force) {
          try {
            const t = Number(time);
            const moved = Number.isFinite(t) && this && typeof this.renderTime === 'number' &&
              Math.abs(this.renderTime - t) > 0.8;
            if (moved && t >= 0) {
              applySeek(t);
              confirmSeekReset(this);
            }
          } catch (e) {
            dmWarn('nano seek hook 出错', e);
          }
          return origSeek.apply(this, arguments);
        };
      }

      const origAddList = proto.addList;
      if (typeof origAddList === 'function') {
        proto.addList = function (list) {
          try {
            if (Array.isArray(list) && list.length) {
              stat.batches++;
              stat.items += list.length;
              invalidateIndex(this.manager);
            }
          } catch (e) { dmWarn('nano addList hook 出错', e); }
          return origAddList.apply(this, arguments);
        };
      }
      const origAdd = proto.add;
      if (typeof origAdd === 'function') {
        proto.add = function (item) {
          try {
            if (item && typeof item === 'object') {
              stat.batches++;
              stat.items += 1;
            }
            invalidateIndex(this.manager);
          } catch (e) { /* ignore */ }
          return origAdd.apply(this, arguments);
        };
      }
      const origRemove = proto.remove;
      if (typeof origRemove === 'function') {
        proto.remove = function (dmid) {
          try { invalidateIndex(this.manager); } catch (e) { /* ignore */ }
          return origRemove.apply(this, arguments);
        };
      }

      const origReset = proto.reset;
      if (typeof origReset === 'function') {
        proto.reset = function (keep) {
          try {
            if (!keep) { resetAll(); invalidateIndex(this.manager); }
          } catch (e) { /* ignore */ }
          return origReset.apply(this, arguments);
        };
      }

      const origSearch = proto.searchAreaDanmaku;
      if (typeof origSearch === 'function') {
        proto.searchAreaDanmaku = function () {
          const res = origSearch.apply(this, arguments);
          try { noteNanoSearchResult(res); } catch (e) { /* ignore */ }
          return res;
        };
      }
      hookedNanoProto.add(proto);
    }

    const mgr = engine.manager;
    const mproto = mgr && Object.getPrototypeOf(mgr);
    if (mproto && !hookedNanoMgrProto.has(mproto)) {
      const origMultipleAdd = mproto.multipleAdd;
      if (typeof origMultipleAdd === 'function') {
        mproto.multipleAdd = function (list) {
          try {
            if (Array.isArray(list) && list.length) {
              invalidateIndex(this);
            }
          } catch (e) { dmWarn('nano multipleAdd hook 出错', e); }
          return origMultipleAdd.apply(this, arguments);
        };
      }
      const origMgrAddList = mproto.addList;
      if (typeof origMgrAddList === 'function') {
        mproto.addList = function (list) {
          try {
            if (Array.isArray(list) && list.length) {
              invalidateIndex(this);
            }
          } catch (e) { /* ignore */ }
          return origMgrAddList.apply(this, arguments);
        };
      }

      const origInitRender = mproto.initRender;
      if (typeof origInitRender === 'function') {
        mproto.initRender = function (item) {
          try {
            const eng = this.danmaku || this.__bdmEngine || curNano;
            const db = this.dataBase;
            const arr = (db && db.dmArray) || (eng && eng.manager && eng.manager.dataBase && eng.manager.dataBase.dmArray);
            if (cfg.danmakuMergeEnabled && item) {
              const suppress = decideMerge(item, this, arr);
              if (suppress) {

                try { item.on = false; } catch (e) { /* ignore */ }
                return;
              }
            } else if (!cfg.danmakuMergeEnabled && applied.size) {
              resetMerged();
            }
          } catch (e) {
            dmWarn('nano initRender hook 出错', e);
          }
          return origInitRender.apply(this, arguments);
        };
      }
      hookedNanoMgrProto.add(mproto);
    }
    installNanoModel(mgr);
    return true;
  }

  function confirmSeekReset(engine) {
    try { invalidateIndex(engine.manager); } catch (e) { /* ignore */ }
  }

  function attachNano(engine) {
    if (!looksLikeNanoEngine(engine)) return false;
    if (engine !== curNano) {
      curNano = engine;
      curNanoMgr = engine.manager;
      resetAll();
      invalidateIndex(engine.manager);
    }
    installNano(engine);
    return true;
  }

  function attachAny(root) {
    let ok = false;
    try {
      const dx = findNanoEngine(root);
      if (dx) ok = attachNano(dx) || ok;
    } catch (e) { /* ignore */ }
    try { if (attach(root)) ok = true; } catch (e) { /* ignore */ }
    return ok;
  }

  /* ---------- 悬停小窗只保留复制 ---------- */

  function classTokens(el) {
    let s = String((el && el.className) || '');
    if (!s && el && el.getAttribute) {
      try { s = String(el.getAttribute('class') || ''); } catch (e) { /* ignore */ }
    }
    return (' ' + s + ' ').split(/\s+/).filter(Boolean);
  }

  function isTipRoot(el) {
    const toks = classTokens(el);
    for (let i = 0; i < toks.length; i++) {
      if (toks[i] === 'bpx-player-dm-tip' || toks[i] === 'bilibili-player-dm-tip') return true;
    }
    return false;
  }

  function isTipShown(tip) {
    const toks = classTokens(tip);
    let shown = false;
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i];
      if (/-hide$/.test(t)) return false;
      if (/-show[A-Za-z]+/.test(t)) shown = true;
    }
    return shown;
  }

  function findTipRoot() {
    if (!document || !document.querySelectorAll) return null;
    let list;
    try { list = document.querySelectorAll('[class*="-dm-tip"]'); } catch (e) { return null; }
    if (!list || !list.length) return null;
    let fallback = null;
    for (let i = 0; i < list.length; i++) {
      if (!isTipRoot(list[i])) continue;
      if (isTipShown(list[i])) return list[i];
      if (!fallback) fallback = list[i];
    }
    return fallback;
  }

  function findTipBg(tip) {
    if (!tip) return null;
    try {
      if (typeof tip.querySelector === 'function') {
        const el = tip.querySelector('.bpx-player-dm-tip-svgm, .bilibili-player-dm-tip-svgm');
        if (el) return el;
      }
    } catch (e) { /* ignore */ }

    const stack = [tip];
    while (stack.length) {
      const cur = stack.pop();
      const toks = classTokens(cur);
      for (let i = 0; i < toks.length; i++) {
        if (toks[i] === 'bpx-player-dm-tip-svgm' || toks[i] === 'bilibili-player-dm-tip-svgm') return cur;
      }
      const kids = cur && cur.children;
      if (kids && kids.length) for (let i = 0; i < kids.length; i++) stack.push(kids[i]);
    }
    return null;
  }

  let tipBg = null;

  let activeTipRoot = null;

  let tipObserver = null;

  let activeTipHost = null;

  function restoreTipBg() {
    try {
      if (tipObserver) {
        try { tipObserver.disconnect(); } catch (e) { /* ignore */ }
        tipObserver = null;
      }
      if (tipBg && tipBg.el) {
        if (tipBg.el.classList) tipBg.el.classList.remove(TIP_BG_CLASS);
        if (typeof tipBg.orig === 'string') tipBg.el.innerHTML = tipBg.orig;
      }
    } catch (e) { /* ignore */ }
    tipBg = null;
  }

  function clearTipHost() {
    try {
      if (activeTipHost && activeTipHost.classList) activeTipHost.classList.remove(TIP_HOST_CLASS);
    } catch (e) { /* ignore */ }
    activeTipHost = null;
    activeTipRoot = null;
    restoreTipBg();
  }

  function compactTip() {
    if (!cfg.danmakuMergeEnabled) return;

    if (activeTipHost && activeTipRoot && tipBg &&
      activeTipHost.classList && activeTipHost.classList.contains(TIP_HOST_CLASS) &&
      (activeTipRoot.parentNode || activeTipRoot.parentElement) === activeTipHost) {
      return;
    }
    const tip = findTipRoot();
    if (!tip) return;
    const host = tip.parentNode || tip.parentElement;
    if (!host || !host.classList) return;
    if (activeTipHost && activeTipHost !== host) clearTipHost();
    if (!host.classList.contains(TIP_HOST_CLASS)) host.classList.add(TIP_HOST_CLASS);
    activeTipHost = host;
    activeTipRoot = tip;

    const bg = findTipBg(tip);
    if (!bg) return;
    if (tipBg && tipBg.el === bg) return;
    if (tipBg) restoreTipBg();
    tipBg = { el: bg, orig: bg.innerHTML };
    try {
      bg.innerHTML = COMPACT_TIP_SVG;
      if (bg.classList) bg.classList.add(TIP_BG_CLASS);
    } catch (e) { /* ignore */ }

    try {
      if (!tipObserver && typeof MutationObserver === 'function') {
        tipObserver = new MutationObserver(function () {
          try {
            if (!tipBg || tipBg.el !== bg) return;

            const cur = String(bg.innerHTML || '');
            if (cur.indexOf('viewBox="0 0 60 48"') < 0) bg.innerHTML = COMPACT_TIP_SVG;
          } catch (e) { /* ignore */ }
        });
        tipObserver.observe(bg, { childList: true, subtree: true });
      }
    } catch (e) { /* ignore */ }
  }

  function clearHover() {
    clearTipHost();
    hoverMergedModel = null;
    hoverMergedEl = null;
    hoverItem = null;
    lastItem = null;
    hoverSource = '';
  }

  function noteModelEnter(model) {
    if (!model || !model.textData) return;
    const td = model.textData;
    hoverSource = 'mouse';
    hoverMergedModel = model;
    hoverMergedEl = model.element || null;
    if (td._bdmMerged) {
      hoverItem = td;
      lastItem = td;
      compactTip();
    } else {
      hoverItem = null;
      lastItem = null;
      clearTipHost();
    }
  }

  function noteModelLeave(model) {

    if (hoverSource !== 'mouse' && (!model || model !== hoverMergedModel)) return;
    clearTipHost();
    hoverMergedModel = null;
    hoverMergedEl = null;
    hoverItem = null;
    hoverSource = '';
  }

  function pickNanoCandidate(list) {
    if (!Array.isArray(list) || !list.length) return null;

    const SPECIAL = { 2011: 1, 2013: 1, 2016: 1, 2019: 1 };
    let best = null;
    let bestKey = -Infinity;
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      const td = m && m.textData;
      if (!td || typeof m.mouseEnter !== 'function') continue;
      if (td.likes && !td.isHighLike) continue;
      if (td.mode === 8 || td.mode === 9 || SPECIAL[Number(td.mode)] || SPECIAL[Number(td.rawMode)]) continue;
      if (td.modeInfo && td.modeInfo.isUpSlogan) continue;
      const key = m.index2hover != null ? Number(m.index2hover) : Number(m.showTime);
      const k = Number.isFinite(key) ? key : 0;
      if (best === null || k >= bestKey) { best = m; bestKey = k; }
    }
    return best;
  }

  function noteNanoSearchResult(list) {
    if (hoverSource === 'mouse') return;
    const cand = pickNanoCandidate(list);
    if (!cand) {
      if (hoverSource === 'search') {
        clearTipHost();
        hoverSource = '';
        hoverMergedModel = null;
        hoverMergedEl = null;
        hoverItem = null;
      }
      return;
    }
    const td = cand.textData || {};
    const merged = !!td._bdmMerged;
    hoverSource = 'search';
    hoverMergedModel = cand;
    hoverMergedEl = cand.element || null;
    if (merged) {
      hoverItem = td;
      lastItem = td;
      compactTip();
    } else {
      hoverItem = null;
      lastItem = null;
      clearTipHost();
    }
  }

  /* ---------- ⨯N 小字号 ---------- */

  function decorateCount(el, item) {
    try {
      if (!el || !item || !item._bdmMerged) return;
      const count = Number(item._bdmMergeCount) || 0;
      if (!count) return;
      const suffix = ' ' + COUNT_MARK + count;
      if (el.classList) el.classList.add(MARK_CLASS);
      if (!el.nodeType && !el.childNodes) { if (el.classList) el.classList.add(MARK_CLASS); return; }

      const texts = [];
      const walk = function (n) {
        if (!n) return;
        const nt0 = n.nodeType;
        if (nt0 === 3) { texts.push(n); return; }
        if (nt0 !== 1 && nt0 !== 9 && nt0 !== 11) return;
        const kids = n.childNodes || n.children;
        if (!kids || !kids.length) return;
        for (let i = 0; i < kids.length; i++) {
          const c = kids[i];
          const nt = c.nodeType;
          if (nt === 3) texts.push(c);
          else if (nt === 1) walk(c);
        }
      };
      walk(el);
      let target = null;
      for (let i = texts.length - 1; i >= 0; i--) {
        const s = String(texts[i].nodeValue != null ? texts[i].nodeValue : texts[i].data || '');
        if (s.length >= suffix.length && s.slice(-suffix.length) === suffix) { target = texts[i]; break; }
      }
      if (!target) return;

      const parent = target.parentNode;
      if (parent) {
        const siblings = parent.childNodes || parent.children;
        if (siblings) {
          for (let i = 0; i < siblings.length; i++) {
            const sib = siblings[i];
            if (sib && sib !== target && sib.nodeType === 1 && classTokens(sib).indexOf(COUNT_CLASS) >= 0) return;
          }
        }
      }

      const txt = String(target.nodeValue != null ? target.nodeValue : target.data || '');
      const head = txt.slice(0, txt.length - suffix.length);
      const node = target;
      if (node.data != null) node.data = head + ' ';
      if (node.nodeValue != null) node.nodeValue = head + ' ';

      if (!document || typeof document.createElement !== 'function' || !parent) return;
      const span = document.createElement('span');
      span.className = COUNT_CLASS;
      span.textContent = COUNT_MARK + count;
      try {
        if (typeof parent.insertBefore === 'function') parent.insertBefore(span, node.nextSibling || null);
        else if (typeof parent.appendChild === 'function') parent.appendChild(span);
      } catch (e) { /* ignore */ }
    } catch (e) { /* ignore */ }
  }

  /* ---------- 模型悬停钩子 ---------- */

  const hookedHoverProto = new WeakSet();
  const hookedGetTextProto = new WeakSet();
  const hookedTextRenderProto = new WeakSet();

  
  function installOldTextRender(model) {
    let cur = model;
    let guard = 0;
    while (cur && guard++ < 12) {
      if (Object.prototype.hasOwnProperty.call(cur, 'textRender') && typeof cur.textRender === 'function') {
        if (!hookedTextRenderProto.has(cur)) {
          const orig = cur.textRender;
          cur.textRender = function (item) {
            const el = orig.apply(this, arguments);
            try {
              if (this && this.textData && this.textData._bdmMerged) {
                decorateCount(el, this.textData);
              }
            } catch (e) { /* ignore */ }
            return el;
          };
          hookedTextRenderProto.add(cur);
        }
        return;
      }
      cur = Object.getPrototypeOf(cur);
    }
  }

  function wrapHoverMethod(proto, name, before) {
    if (!proto || hookedHoverProto.has(proto)) return;
    if (!Object.prototype.hasOwnProperty.call(proto, name)) return;
    const orig = proto[name];
    if (typeof orig !== 'function') return;
    proto[name] = function () {
      try { before(this); } catch (e) { /* ignore */ }
      return orig.apply(this, arguments);
    };
  }

  function installModelHover(proto) {

    let cur = proto;
    let guard = 0;
    while (cur && guard++ < 12) {
      if (hookedHoverProto.has(cur)) break;
      wrapHoverMethod(cur, 'mouseEnter', noteModelEnter);
      wrapHoverMethod(cur, 'mouseLeave', noteModelLeave);
      if (Object.prototype.hasOwnProperty.call(cur, 'mouseEnter') ||
        Object.prototype.hasOwnProperty.call(cur, 'mouseLeave')) {
        hookedHoverProto.add(cur);
      }
      cur = Object.getPrototypeOf(cur);
    }
  }

  function isCopyButton(el) {
    let cur = el;
    for (let d = 0; cur && d < 8; d++) {
      const toks = classTokens(cur);
      for (let i = 0; i < toks.length; i++) {
        if (toks[i].length > 12 && toks[i].slice(-12) === '-dm-tip-copy') return true;
      }
      cur = cur.parentNode || cur.parentElement;
    }
    return false;
  }

  function onCopyClickCapture(e) {
    try {
      if (!e || !isCopyButton(e.target)) return;
      let item = hoverItem;
      if (!item) item = lastItem;
      if (!item || !item._bdmMerged) return;
      const orig = (item._bdmOrigText != null) ? String(item._bdmOrigText) : String(item.text || '');
      if (item.text === orig) return;
      item.text = orig;
      const restore = function () {
        try {
          if (item._bdmMerged && item._bdmMergeText) item.text = item._bdmMergeText;
        } catch (err) { /* ignore */ }
      };
      try {
        if (typeof setTimeout === 'function') setTimeout(restore, 0);
        else restore();
      } catch (err) { restore(); }
    } catch (err) { /* ignore */ }
  }

  let mergeCtorPinned = false;
  let mergeCopyBound = false;

  function mergeTick() {
    if (!cfg.danmakuMergeEnabled) {
      if (applied.size) resetMerged();
      return;
    }
    if (!mergeCtorPinned) {
      mergeCtorPinned = true;
      try { pinCtor(); } catch (e) { /* ignore */ }
    }
    try {
      const dx = findNanoEngine(PW.player);
      if (dx) attachNano(dx);
    } catch (e) { /* ignore */ }
    try {
      const gp = findGp();
      if (gp) attach(gp);
    } catch (e) { /* ignore */ }
  }

  function bindMergeCopyCapture() {
    if (mergeCopyBound || !document || typeof document.addEventListener !== 'function') return;
    try {
      document.addEventListener('click', onCopyClickCapture, true);
      mergeCopyBound = true;
    } catch (e) { /* ignore */ }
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

  .bltk-hh-panel { position: fixed; top: 0; right: 0; height: 100vh; width: 420px; max-width: 94vw;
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

  .bltk-hh-video { display: flex; align-items: flex-start; gap: 10px; padding: 8px 6px; border-radius: 6px;
    text-decoration: none; color: inherit; }
  .bltk-hh-video:hover { background: #f2f8fc; }
  .bltk-hh-video:hover .bltk-hh-vtitle { color: #00a1d6; }
  .bltk-hh-cover { width: 132px; height: 74px; flex: none; object-fit: cover; border-radius: 5px;
    display: block; background: #e3e5e7; }
  .bltk-hh-cover.is-empty { display: block; }
  .bltk-hh-thumb { position: relative; flex: none; width: 132px; height: 74px; }
  .bltk-hh-dur { position: absolute; right: 4px; bottom: 4px; padding: 1px 5px; border-radius: 3px;
    background: rgba(0,0,0,.55); color: #fff; font-size: 11px; line-height: 1.5;
    font-variant-numeric: tabular-nums; pointer-events: none; }
  .bltk-hh-body { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
  .bltk-hh-vtitle { font-size: 13px; line-height: 20px; color: #61666d;
    display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
    overflow: hidden; padding-bottom: 2px; letter-spacing: 0; }
  .bltk-hh-meta { display: flex; align-items: center; gap: 8px; font-size: 12px; color: #9499a0;
    min-width: 0; flex-wrap: nowrap; }
  .bltk-hh-up { display: inline-flex; align-items: center; gap: 5px; min-width: 0; flex: 0 1 auto;
    color: #9499a0; }
  .bltk-hh-up-icon { display: inline-flex; flex: 0 0 14px; width: 14px; height: 14px;
    margin: 0; overflow: hidden; font-size: 0; line-height: 0; }
  .bltk-hh-up-icon svg { display: block; width: 14px; height: 14px; margin: 0; flex: none; }
  .bltk-hh-upname { overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    padding-left: 1px; }
  .bltk-hh-date { flex: none; margin-left: auto; color: #c9ccd0; }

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

  .bdm-merge-count { font-size: .85em; }
  .bdm-merge-tip-host .bpx-player-dm-tip { width: 60px !important; }
  .bdm-merge-tip-host .bpx-player-dm-tip-copy { left: 14px !important; }
  .bdm-merge-tip-host .bpx-player-dm-tip .bpx-player-dm-tip-svgl { display: none !important; }
  .bdm-merge-tip-host .bpx-player-dm-tip .bpx-player-dm-tip-svgm { opacity: 1 !important; }
  .bdm-merge-tip-host .bpx-player-dm-tip-like,
  .bdm-merge-tip-host .bpx-player-dm-tip-like-num,
  .bdm-merge-tip-host .bpx-player-dm-tip-like-animate,
  .bdm-merge-tip-host .bpx-player-dm-tip-recall,
  .bdm-merge-tip-host .bpx-player-dm-tip-back,
  .bdm-merge-tip-host .bilibili-player-dm-tip-like,
  .bdm-merge-tip-host .bilibili-player-dm-tip-like-num,
  .bdm-merge-tip-host .bilibili-player-dm-tip-like-animate,
  .bdm-merge-tip-host .bilibili-player-dm-tip-recall,
  .bdm-merge-tip-host .bilibili-player-dm-tip-back { display: none !important; }
  .bdm-merge-tip-host .bilibili-player-dm-tip { width: 60px !important; }
  .bdm-merge-tip-host .bilibili-player-dm-tip-copy { left: 20px !important; }
  .bdm-merge-tip-host .bilibili-player-dm-tip .bilibili-player-dm-tip-svgl { display: none !important; }
  .bdm-merge-tip-host .bilibili-player-dm-tip .bilibili-player-dm-tip-svgm { opacity: 1 !important; }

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

  // 第 1、2 层必须赶在播放器 bundle 之前（@run-at document-start），
  // 所以这里不看 IS_VIDEO：首页也可能预载播放器，钉死实验位没有副作用。
  if (cfg.danmakuTwoState) dmStart();

  if (IS_VIDEO) {
    bindSpeed();
    syncMenus();
  }

  if (IS_HOME && cfg.homeHistoryEnabled) startHomeHistory();

  flushPendingWarns();

  // 配置面板改动不会通知页面，轮询回读
  setInterval(() => {
    dmWatchTick();                       // 弹幕看门狗，挂在同一条轮询上
    mergeTick();                         // 弹幕合并：低频兜底挂载 + 关开关时还原
    if (!syncCfgFromStore()) return;
    if (IS_VIDEO) syncMenus();
    if (cfg.danmakuTwoState) dmStart(); else dmStop();
    mergeTick();
    if (IS_HOME) {
      if (cfg.homeHistoryEnabled && !historyStarted) startHomeHistory();
      else if (!cfg.homeHistoryEnabled && historyStarted) stopHomeHistory();
      else if (historyStarted) applyRetention();
    }
  }, 1000);

  // 弹幕合并：抢在播放器 bundle 前接管 BilibiliPlayer 构造，并打开复制捕获。
  try { pinCtor(); mergeCtorPinned = true; } catch (_) { /* ignore */ }
  bindMergeCopyCapture();
  mergeTick();

  try {
    window.__blToolkit = {
      version: VERSION,
      get config() { return Object.assign({}, cfg); },
      set(patch) {
        updateCfg(patch);
        if (IS_VIDEO) syncMenus();
        if (historyStarted) applyRetention();
        if (cfg.danmakuTwoState) dmStart(); else dmStop();
        mergeTick();
        return cfg;
      },
      rates: extraRates,
      syncMenus,
      danmaku: {
        get state() { return dmState(); },
        toggle: dmToggle,
        start: dmStart,
        stop: dmStop,
        setDebug(on) { dmDebugOn = !!on; return dmDebugOn; }
      },
      danmakuMerge: {
        get config() {
          return {
            enabled: cfg.danmakuMergeEnabled,
            windowSec: cfg.danmakuMergeWindow,
            threshold: cfg.danmakuMergeThreshold
          };
        },
        get gp() { return curGp; },
        get fp() { return curFp; },
        get nano() { return curNano; },
        get nanoManager() { return curNanoMgr; },
        get stat() { return stat; },
        get takenSize() { return taken.size; },
        get appliedSize() { return applied.size; },
        get seekFloor() { return seekFloorSec; },
        get seekBase() { return seekBaseSec; },
        countAhead,
        mergeText,
        isMergeable,
        attach(root) { return attachAny(root); },
        resetMerged,
        resetAll
      },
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
