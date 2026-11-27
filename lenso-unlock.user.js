// ==UserScript==
// @name         Lenso.ai 标题解锁（去模糊 / 去角标水印）
// @namespace    https://lenso.ai/
// @version      2.0.0
// @description  去掉 lenso.ai 标题上的付费模糊（CSS filter: blur），恢复被隐藏的结果数量，移除缩略图角标水印。v2 不再依赖固定卡片类名，改为「摘 locked 类 + 计算样式兜底扫描」，兼容不同页面布局。
// @author       小马
// @match        https://lenso.ai/*
// @match        https://*.lenso.ai/*
// @run-at       document-start
// @grant        GM_registerMenuCommand
// @grant        GM_unregisterMenuCommand
// @grant        GM_setClipboard
// @noframes
// ==/UserScript==

(function () {
  'use strict';

  /* ───────────── 样式层：!important 覆盖，不依赖具体卡片类名 ───────────── */
  const CSS = `
    [class*="title-container"].locked > [class*="title"],
    .locked > [class*="title"],
    .locked [class*="title"] {
      filter: none !important;
      -webkit-filter: none !important;
      -moz-filter: none !important;
    }
    [class*="title-container"].locked > [class*="count"] {
      display: flex !important;
    }
    [class*="thumbnail"] > .overlay,
    .result-card-thumbnail > .overlay {
      display: none !important;
    }
  `;

  /* ───────────── 可调参数 ───────────── */
  const DEBOUNCE_MS = 700;               // 页面变动后延迟重扫，避免弱机抖动
  const TITLE_SEL = '[class*="title"], [class*="name"], [class*="domain"], [class*="caption"]';
  const LOCK_SEL = '[class*="title-container"].locked, [class*="thumbnail"].locked, .result-card .locked';

  let enabled = true;
  let styleEl = null;
  let menuIds = [];
  let firstRunToast = true;
  let timer = null;

  /* ───────────── 核心：解锁 ───────────── */
  function unlockOnce(silent) {
    if (!enabled) return 0;
    let n = 0;

    // 1) 摘掉 locked 类：连带恢复 count、隐藏 overlay 角标，且不怕站点换类名前缀
    document.querySelectorAll(LOCK_SEL).forEach((el) => {
      el.classList.remove('locked');
      n++;
    });

    // 2) 计算样式兜底：任何“文本类”元素若被 blur 就清掉（覆盖换布局/换类名的情况）
    document.querySelectorAll(TITLE_SEL).forEach((el) => {
      const cs = getComputedStyle(el);
      const f = cs.filter || cs.webkitFilter;
      if (f && f !== 'none' && f.indexOf('blur') > -1) {
        el.style.setProperty('filter', 'none', 'important');
        el.style.setProperty('-webkit-filter', 'none', 'important');
        n++;
      }
    });

    if (!silent && n > 0 && firstRunToast) {
      firstRunToast = false;
      toast('已解锁 ' + n + ' 处付费模糊');
      console.log('[lenso-unlock] 解锁 ' + n + ' 处');
    }
    return n;
  }

  function schedule() {
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      unlockOnce();
    }, DEBOUNCE_MS);
  }

  /* ───────────── 样式注入 & 被删后补回 ───────────── */
  function ensureStyle() {
    if (!enabled) return;
    if (styleEl && styleEl.isConnected) return;
    styleEl = document.createElement('style');
    styleEl.id = 'lenso-unlock-style';
    styleEl.textContent = CSS;
    (document.head || document.documentElement).appendChild(styleEl);
  }

  /* ───────────── 轻量提示 ───────────── */
  function toast(msg) {
    try {
      const d = document.createElement('div');
      d.textContent = msg;
      d.style.cssText =
        'position:fixed;right:16px;bottom:16px;z-index:2147483647;padding:8px 14px;' +
        'border-radius:8px;background:#140ea8;color:#fff;font:500 13px/18px system-ui;' +
        'box-shadow:0 4px 16px rgba(20,14,168,.35);opacity:0;transition:opacity .2s';
      document.body.appendChild(d);
      requestAnimationFrame(() => { d.style.opacity = '1'; });
      setTimeout(() => {
        d.style.opacity = '0';
        setTimeout(() => d.remove(), 250);
      }, 2200);
    } catch (e) { /* noop */ }
  }

  /* ───────────── 诊断：列出还在被模糊的元素 ───────────── */
  function diagnose() {
    const rows = [];
    document.querySelectorAll('*').forEach((el) => {
      const cs = getComputedStyle(el);
      const f = cs.filter || cs.webkitFilter;
      if (f && f !== 'none' && f.indexOf('blur') > -1) {
        rows.push({
          tag: el.tagName.toLowerCase(),
          cls: el.className && el.className.toString ? el.className.toString() : '',
          filter: f,
          text: (el.textContent || '').trim().slice(0, 40)
        });
      }
    });
    console.group('[lenso-unlock] 仍被模糊的元素：' + rows.length + ' 个');
    if (rows.length) console.table(rows);
    else console.log('没有发现 blur 元素 —— 说明模糊不是 CSS filter 做的（可能是 canvas / 服务器出图）。');
    console.groupEnd();
    return rows;
  }

  /* ───────────── 强力清除：全页任何 blur 一律干掉（含诊断输出） ───────────── */
  function forceClear() {
    const rows = [];
    document.querySelectorAll('*').forEach((el) => {
      const cs = getComputedStyle(el);
      const f = cs.filter || cs.webkitFilter;
      if (f && f !== 'none' && f.indexOf('blur') > -1) {
        rows.push({
          tag: el.tagName.toLowerCase(),
          cls: el.className && el.className.toString ? el.className.toString() : '',
          filter: f,
          text: (el.textContent || '').trim().slice(0, 40)
        });
        el.style.setProperty('filter', 'none', 'important');
        el.style.setProperty('-webkit-filter', 'none', 'important');
      }
    });
    console.group('[lenso-unlock] 强力清除 ' + rows.length + ' 个 blur 元素');
    if (rows.length) console.table(rows);
    else console.log('全页没有任何 CSS blur —— 模糊不是 filter 做的（可能 canvas 绘制 / 服务器出图）。');
    console.groupEnd();
    toast(rows.length ? '强清 ' + rows.length + ' 个元素' : '全页无 CSS blur');
    return rows;
  }

  /* ───────────── 导出标题 ───────────── */
  function exportTitles() {
    const seen = new Set();
    const out = [];
    document.querySelectorAll(TITLE_SEL).forEach((el) => {
      const t = (el.textContent || '').trim();
      if (t && t.length > 2 && !seen.has(t)) {
        seen.add(t);
        out.push(t);
      }
    });
    if (!out.length) {
      console.warn('[lenso-unlock] 没找到标题，先出搜索结果再导出。');
      return;
    }
    const text = out.join('\n');
    try {
      if (typeof GM_setClipboard === 'function') GM_setClipboard(text, 'text');
      else navigator.clipboard.writeText(text);
      console.log('[lenso-unlock] 已复制 ' + out.length + ' 条：\n' + text);
    } catch (e) {
      console.log(text);
    }
  }

  /* ───────────── 菜单 ───────────── */
  function buildMenu() {
    if (typeof GM_registerMenuCommand !== 'function') return;
    if (typeof GM_unregisterMenuCommand === 'function') {
      menuIds.forEach((id) => { try { GM_unregisterMenuCommand(id); } catch (e) { /* noop */ } });
    }
    menuIds = [
      GM_registerMenuCommand('🔓 立即解锁一次（全页扫描）', () => { firstRunToast = true; unlockOnce(); }),
      GM_registerMenuCommand('🔬 强力清除：全页所有 blur', forceClear),
      GM_registerMenuCommand('🧪 诊断：列出仍被模糊的元素', diagnose),
      GM_registerMenuCommand('📋 导出本页所有标题', exportTitles),
      GM_registerMenuCommand('⚙️ 开关（当前：' + (enabled ? '开' : '关') + '）', () => {
        enabled = !enabled;
        if (enabled) { ensureStyle(); firstRunToast = true; unlockOnce(); }
        else if (styleEl) { styleEl.remove(); styleEl = null; }
        buildMenu();
        toast(enabled ? '已开启' : '已关闭（刷新页面恢复原状）');
      })
    ];
  }

  /* ───────────── 启动 ───────────── */
  function init() {
    ensureStyle();
    unlockOnce();

    const mo = new MutationObserver(() => {
      if (styleEl && !styleEl.isConnected) ensureStyle();
      schedule();
    });
    mo.observe(document.documentElement, { childList: true, subtree: true });

    // 滚动加载新结果
    window.addEventListener('scroll', schedule, { passive: true });

    buildMenu();
    console.log('[lenso-unlock] v2.0.0 已启动');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
