// ══════════════════════════════════════════════════
//  app.js — VoteChain Core App Module
//  i18n · Theme · Toast · Scroll Reveal · Counters
//  NOTE: Vanta is initialized INLINE in each HTML page
//        (plain <script> after THREE + Vanta CDN loads)
//        This module only handles the toggle button state.
// ══════════════════════════════════════════════════

// ── i18n ───────────────────────────────────────────
let _translations = {};
let _lang = localStorage.getItem('vc_lang') || 'en';

export async function loadTranslations(lang) {
  try {
    const res = await fetch(`i18n/${lang}.json`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    _translations = await res.json();
    _lang = lang;
    localStorage.setItem('vc_lang', lang);
    applyTranslations();
    _updateLangBtn();
  } catch (e) {
    console.warn('i18n load failed:', e.message);
  }
}

function applyTranslations() {
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.dataset.i18n;
    const val = _translations[key];
    if (!val) return;
    if (el.tagName === 'INPUT' && el.placeholder !== undefined) el.placeholder = val;
    else el.textContent = val;
  });
  document.body.classList.toggle('ta-font', _lang === 'ta');
}

function _updateLangBtn() {
  const btn = document.getElementById('langBtn');
  if (btn) btn.textContent = _translations['lang_toggle'] || (_lang === 'en' ? 'தமிழ்' : 'English');
}

export function t(key) { return _translations[key] || key; }
export function getLang() { return _lang; }

// ── Theme ───────────────────────────────────────────
export function initTheme() {
  const saved = localStorage.getItem('vc_theme') || 'dark';
  _applyTheme(saved, false);
}

export function toggleTheme() {
  const cur = document.documentElement.getAttribute('data-theme') || 'dark';
  _applyTheme(cur === 'dark' ? 'light' : 'dark');
}

function _applyTheme(theme, save = true) {
  document.documentElement.setAttribute('data-theme', theme);
  if (save) localStorage.setItem('vc_theme', theme);
  const btn = document.getElementById('themeBtn');
  if (btn) btn.textContent = theme === 'dark' ? '☀️' : '🌙';
}

// ── Animation Toggle ─────────────────────────────────
// The actual Vanta start/stop is handled by window._vcVantaStart / _vcVantaStop
// which are set by the inline <script> in each HTML page.
// This function just toggles the CSS class + calls those hooks if available.
export function initAnimationToggle() {
  const isOff = localStorage.getItem('vc_animations') === 'off';
  if (isOff) document.body.classList.add('no-animations');
  _syncAnimBtn(isOff);

  const btn = document.getElementById('animToggleBtn');
  if (!btn) return;

  // Remove any duplicate listeners by cloning
  const fresh = btn.cloneNode(true);
  btn.parentNode.replaceChild(fresh, btn);

  fresh.addEventListener('click', () => {
    const nowOff = document.body.classList.toggle('no-animations');
    localStorage.setItem('vc_animations', nowOff ? 'off' : 'on');
    _syncAnimBtn(nowOff);

    // Call page-level Vanta hooks (set by inline scripts)
    if (nowOff) {
      if (typeof window._vcVantaStop  === 'function') window._vcVantaStop();
      if (typeof window._vcFog   !== 'undefined' && window._vcFog)   { window._vcFog.destroy();   window._vcFog   = null; }
      if (typeof window._vcGlobe !== 'undefined' && window._vcGlobe) { window._vcGlobe.destroy(); window._vcGlobe = null; }
      if (typeof window._vcWaves !== 'undefined' && window._vcWaves) { window._vcWaves.destroy(); window._vcWaves = null; }
    } else {
      if (typeof window._vcVantaStart === 'function') window._vcVantaStart();
    }

    showToast(nowOff ? '⏸ Animations disabled' : '▶ Animations enabled', 'info');
  });
}

function _syncAnimBtn(isOff) {
  const btn = document.getElementById('animToggleBtn');
  if (btn) btn.textContent = isOff ? '▶ Enable Animations' : '⏸ Disable Animations';
}

// ── Toast ───────────────────────────────────────────
export function showToast(msg, type = 'info', duration = 3500) {
  let container = document.getElementById('toastContainer');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toastContainer';
    document.body.appendChild(container);
  }
  const ICONS = { success: '✅', error: '❌', info: 'ℹ️', warning: '⚠️' };
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<span>${ICONS[type] || '💬'}</span><span>${msg}</span>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.transition = 'opacity .3s, transform .3s';
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(8px)';
    setTimeout(() => toast.remove(), 350);
  }, duration);
}

// ── TX Status ───────────────────────────────────────
export function setTxStatus(state, msg) {
  let el = document.getElementById('txStatus');
  if (!el) { el = document.createElement('div'); el.id = 'txStatus'; document.body.appendChild(el); }
  const labels = {
    pending: '⏳ ' + (msg || 'Transaction pending…'),
    success: '✅ ' + (msg || 'Transaction confirmed!'),
    error:   '❌ ' + (msg || 'Transaction failed'),
  };
  el.className = state;
  el.textContent = labels[state] || msg;
  el.style.display = 'flex';
  if (state !== 'pending') setTimeout(() => { el.style.display = 'none'; }, 5000);
}

// ── Scroll Reveal ───────────────────────────────────
function initScrollReveal() {
  const io = new IntersectionObserver((entries) => {
    entries.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('visible'); io.unobserve(e.target); }
    });
  }, { threshold: 0.08 });
  document.querySelectorAll('.reveal').forEach(el => io.observe(el));
}

// ── Counter Animation ───────────────────────────────
function initCounters() {
  const io = new IntersectionObserver((entries) => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      const el = e.target;
      const target   = parseInt(el.dataset.count, 10);
      const suffix   = el.dataset.suffix || '';
      const duration = 1400;
      const start    = performance.now();
      function step(now) {
        const t = Math.min((now - start) / duration, 1);
        const eased = 1 - Math.pow(1 - t, 3); // ease-out-cubic
        el.textContent = Math.floor(eased * target).toLocaleString() + suffix;
        if (t < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
      io.unobserve(el);
    });
  }, { threshold: 0.3 });
  document.querySelectorAll('[data-count]').forEach(el => io.observe(el));
}

// ── Ticker Bar ──────────────────────────────────────
export function initTicker(extra = []) {
  const track = document.getElementById('tickerTrack');
  if (!track) return;
  const ITEMS = [
    '🗳️ General Election 2026 — Polling is OPEN',
    '🔒 All votes blockchain-secured · tamper-proof',
    '📊 65% voter turnout as of 14:00 IST',
    '🌐 8 polling centers active across Chennai',
    '✅ Zero double-votes detected on-chain',
    '🤖 AI chatbot available 24/7 in Tamil & English',
    '⛓️ Smart contract: 0x…VoteChain deployed on Hardhat',
    ...extra,
  ];
  // Duplicate for seamless CSS loop
  const combined = [...ITEMS, ...ITEMS];
  track.innerHTML = combined.map(i => `
    <span class="ticker-item"><span class="ticker-dot"></span>${i}</span>
  `).join('');
}

// ── Typewriter ──────────────────────────────────────
export function typeWriter(el, text, speed = 55) {
  if (!el) return;
  el.textContent = '';
  let i = 0;
  (function next() {
    if (i < text.length) { el.textContent += text[i++]; setTimeout(next, speed); }
  })();
}

// ── Navbar scroll tint ──────────────────────────────
function initNavbarScroll() {
  const nav = document.querySelector('.navbar');
  if (!nav) return;
  const isLight = () => document.documentElement.getAttribute('data-theme') === 'light';
  window.addEventListener('scroll', () => {
    nav.style.background = window.scrollY > 20
      ? (isLight() ? 'rgba(240,244,255,.97)' : 'rgba(8,11,20,.97)')
      : '';
  }, { passive: true });
}

// ── globalInit ──────────────────────────────────────
// Call at the top of each page's <script type="module">
// vantaEffect is now always null — Vanta is inited inline
export async function globalInit({ vantaEffect = null } = {}) {
  initTheme();
  initAnimationToggle();
  initScrollReveal();
  initCounters();
  initNavbarScroll();
  initTicker();

  // i18n
  await loadTranslations(_lang);

  // Theme btn
  document.getElementById('themeBtn')?.addEventListener('click', toggleTheme);

  // Lang btn
  document.getElementById('langBtn')?.addEventListener('click', () => {
    loadTranslations(_lang === 'en' ? 'ta' : 'en');
  });

  // Unused vantaEffect param kept for backward compat — no-op
  void vantaEffect;
}

// Global exposure for non-module scripts
window.showToast   = showToast;
window.setTxStatus = setTxStatus;