import { load, save, saveCloud, signInWithGoogle, signOutUser, watchAuth, syncOnSignIn } from './store.js';
import { initTracker, renderTracker } from './tracker.js';

const $ = id => document.getElementById(id);
const board = $('board'), world = $('world'), lines = $('lines');
const panelsLayer = $('panelsLayer'), lineNotesLayer = $('lineNotesLayer');
const marqueeEl = $('marquee'), drawPreview = $('drawPreview');
const selBar = $('selBar'), lineBar = $('lineBar'), panelBar = $('panelBar');
const lineNotePop = $('lineNotePop'), lineNoteInput = $('lineNoteInput');
const SVG_NS = 'http://www.w3.org/2000/svg';

const G = 24;
const SIDES = { t: [0, -1], r: [1, 0], b: [0, 1], l: [-1, 0] };
const KEYS = [...'trbl'].flatMap(s => [0, 1, 2, 3, 4].map(i => s + i));

// Discrete size steps so resizing snaps deliberately to the next size notch
const NOTE_W = [192, 240, 288, 336, 384, 480, 576, 672, 768];
const NOTE_H = [144, 192, 240, 288, 336, 432, 528, 624];
const IMG_W  = [144, 192, 240, 312, 384, 480, 576, 720, 864, 1056];
const SIZE_LABELS = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL', '6XL'];

const PANEL_PRESETS = [
  { kind: 'ideas',   label: 'Game Ideas', color: 0 },
  { kind: 'designs', label: 'Designs',    color: 2 },
  { kind: 'props',   label: 'Props',      color: 1 },
  { kind: 'maps',    label: 'Maps',       color: 4 },
  { kind: 'refs',    label: 'References', color: 3 },
  { kind: 'custom',  label: 'Section',    color: 5 }
];

const ARROW_DIRS = [
  { id: 'end',   label: '→', title: 'Arrow to target' },
  { id: 'start', label: '←', title: 'Arrow to source' },
  { id: 'both',  label: '↔', title: 'Both directions' },
  { id: 'none',  label: '—', title: 'Plain line (no arrow)' }
];

const THEMES = {
  dark:      { name: 'Graphite',     dot: '#ffb454', bg: '#17191e', colors: ['#ffb454', '#5ad1a4', '#6aa8ff', '#ff7a90', '#c4b5fd', '#94a3b8'] },
  cinema:    { name: 'Cinema night', dot: '#e50914', bg: '#0a0809', colors: ['#e50914', '#f5c518', '#e5e7eb', '#ff6b6b', '#4cc9f0', '#a3a3a3'] },
  playlist:  { name: 'Playlist',     dot: '#1ed760', bg: '#0f1311', colors: ['#1ed760', '#38bdf8', '#facc15', '#fb7185', '#a78bfa', '#94a3b8'] },
  diner:     { name: 'Golden diner', dot: '#ffc72c', bg: '#9c1a13', colors: ['#da291c', '#f2a900', '#2a9d8f', '#e76f51', '#457b9d', '#7f4f24'] },
  candy:     { name: 'Candy park',   dot: '#e6398c', bg: '#ffe7f2', colors: ['#e6398c', '#00a896', '#ffb703', '#7b61ff', '#ff6f91', '#4ea8de'] },
  blueprint: { name: 'Blueprint',    dot: '#ffd43b', bg: '#0f4675', colors: ['#ffd43b', '#72efdd', '#ffadad', '#a9def9', '#caffbf', '#ffffff'] },
  light:     { name: 'Daylight',     dot: '#2563eb', bg: '#f1efe9', colors: ['#2563eb', '#059669', '#d97706', '#dc2626', '#7c3aed', '#475569'] }
};
const THEME_KEYS = Object.keys(THEMES);
const GRID_MODES = ['lines', 'dots', 'off'];

// Crisp inline vector icons (zero external dependencies)
const ICONS = {
  note:     '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  image:    '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.7"/><path d="m21 16-5-5L5 21"/>',
  section:  '<rect x="3" y="5" width="18" height="15" rx="2" stroke-dasharray="3 2"/><path d="M3 9h18M7 5V3h6v2"/>',
  link:     '<path d="M10 13a5 5 0 0 0 7.1 0l2.8-2.8a5 5 0 0 0-7.1-7.1L11.2 4.7"/><path d="M14 11a5 5 0 0 0-7.1 0l-2.8 2.8a5 5 0 0 0 7.1 7.1l1.6-1.6"/>',
  edit:     '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  color:    '<circle cx="12" cy="12" r="9"/><circle cx="9" cy="9" r="1.3" fill="currentColor" stroke="none"/><circle cx="15" cy="9.5" r="1.3" fill="currentColor" stroke="none"/><circle cx="10" cy="15" r="1.3" fill="currentColor" stroke="none"/>',
  dup:      '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  shrink:   '<path d="M5 12h14"/>',
  grow:     '<path d="M12 5v14M5 12h14"/>',
  del:      '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>',
  undo:     '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/>',
  redo:     '<path d="M21 7v6h-6"/><path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3l3 2.7"/>',
  fit:      '<path d="M3 8V5a2 2 0 0 1 2-2h3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M21 16v3a2 2 0 0 1-2 2h-3"/>',
  zoomIn:   '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3M11 8v6M8 11h6"/>',
  zoomOut:  '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3M8 11h6"/>',
  reset:    '<circle cx="12" cy="12" r="9"/><path d="M12 8v4l2.5 2.5"/>',
  grid:     '<path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>',
  theme:    '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  panel:    '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M15 3v18"/>',
  export:   '<path d="M12 3v12M7 10l5 5 5-5M5 20h14"/>',
  import:   '<path d="M12 15V3M7 8l5-5 5 5M5 20h14"/>',
  hide:     '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  grip:     '<circle cx="8" cy="6" r="1.3" fill="currentColor" stroke="none"/><circle cx="14" cy="6" r="1.3" fill="currentColor" stroke="none"/><circle cx="8" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="14" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="8" cy="18" r="1.3" fill="currentColor" stroke="none"/><circle cx="14" cy="18" r="1.3" fill="currentColor" stroke="none"/>',
  alignL:   '<path d="M4 3v18M8 6h10v4H8zM8 14h6v4H8z"/>',
  alignCH:  '<path d="M12 3v18M6 6h12v4H6zM8 14h8v4H8z"/>',
  alignR:   '<path d="M20 3v18M6 6h10v4H6zM10 14h6v4h-6z"/>',
  alignT:   '<path d="M3 4h18M6 8v10h4V8zM14 8v6h4V8z"/>',
  alignMV:  '<path d="M3 12h18M6 6v12h4V6zM14 8v8h4V8z"/>',
  alignB:   '<path d="M3 20h18M6 6v10h4V6zM14 10v6h4v-6z"/>',
  distH:    '<path d="M4 3v18M20 3v18M9 8h6v8H9z"/>',
  distV:    '<path d="M3 4h18M3 20h18M8 9h8v6H8z"/>',
  msg:      '<path d="M21 15a2 2 0 0 1-2 2H8l-4 4V5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2z"/>',
  chevD:    '<path d="m6 9 6 6 6-6"/>',
  chevR:    '<path d="m9 18 6-6-6-6"/>',
  selectAll:'<rect x="3" y="3" width="18" height="18" rx="2" stroke-dasharray="3 2"/><rect x="7" y="7" width="4" height="4" rx="1"/><rect x="13" y="13" width="4" height="4" rx="1"/>'
};

const THEME_EMBLEMS = {
  dark:      '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  cinema:    '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 5v14M18 5v14M2 10h4M2 14h4M18 10h4M18 14h4"/>',
  playlist:  '<circle cx="12" cy="12" r="9"/><path d="M8 10c3-1.2 6.5-1 9 .5M8.8 13c2.4-.9 5.2-.7 7.2.4M9.5 15.8c1.9-.6 4-.4 5.5.4"/>',
  diner:     '<path d="M4 19c1.2-9 3.6-13 5.2-13 1.4 0 2.4 3.5 2.8 8 .4-4.5 1.4-8 2.8-8 1.6 0 4 4 5.2 13"/>',
  candy:     '<circle cx="12" cy="9" r="6"/><path d="M12 15v7M9 9a3 3 0 0 1 6 0"/>',
  blueprint: '<circle cx="12" cy="6" r="2"/><path d="M10.8 7.6 6 20M13.2 7.6 18 20M7.5 14h9"/>',
  light:     '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'
};

const iconSvg = (name, size = 14) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;

const emblemSvg = (themeKey, size = 22) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${THEME_EMBLEMS[themeKey] || THEME_EMBLEMS.dark}</svg>`;

let mouse = { x: innerWidth / 2, y: innerHeight / 2 };
let toastTimer, timer, glide;
let linkMode = false, pendingSrc = null;
let panelMode = false, activePanelPreset = 'ideas';
let S = blank(), cam = { x: 0, y: 0, z: 1 };
let selIds = new Set();     // Multi-select item IDs
let selLink = -1;           // Currently selected link index
let selPanelId = null;      // Currently selected section panel ID
let editingImgNoteId = null;
let editingPanelNoteId = null;
let editingLineNoteIdx = -1;
const undo = [], redo = [];

function blank() {
  return {
    version: 3,
    items: [],
    links: [],
    panels: [],
    assets: {},
    tasks: [],
    logs: [],
    reminders: [],
    theme: 'dark',
    grid: 'lines',
    updatedAt: 0
  };
}
const valid = d => d && ['items', 'links', 'tasks', 'logs', 'reminders'].every(k => Array.isArray(d[k]));
const uid = () => crypto.randomUUID();
const palette = () => (THEMES[S.theme] || THEMES.dark).colors;
const panelColor = p => palette()[(p.color ?? 0) % palette().length];
const presetInfo = kind => PANEL_PRESETS.find(x => x.kind === kind) || PANEL_PRESETS[5];

let currentUser = null;
let cloudTimer = null;
let cloudSaving = false;
let lastCloudSavedAt = 0;

function setSyncState(state, text, title = '') {
  const pill = $('syncPill'), label = $('syncText');
  if (!pill || !label) return;
  pill.dataset.state = state;
  label.textContent = text;
  if (title) pill.title = title;
  const meta = $('authMenuMeta');
  if (meta) {
    meta.textContent = lastCloudSavedAt
      ? `Last cloud save: ${new Date(lastCloudSavedAt).toLocaleTimeString()}`
      : 'Project: planner-eb249';
  }
}

function showAuthBanner(msg, showBrowserLink = false) {
  const b = $('authBanner'), t = $('authBannerText'), link = $('authBrowserLink');
  if (!b || !t) return;
  t.textContent = msg;
  if (showBrowserLink && link) {
    const standalone = new URL(location.href);
    if (standalone.hostname === '127.0.0.1') standalone.hostname = 'localhost';
    link.href = standalone.toString();
    link.hidden = false;
  } else if (link) {
    link.hidden = true;
  }
  b.hidden = false;
}

function hideAuthBanner() {
  const b = $('authBanner');
  if (b) b.hidden = true;
}

function friendlyFirebaseError(err) {
  const code = err?.code || '';
  const msg = err?.rawMessage || err?.message || String(err);
  if (code === 'auth/configuration-not-found' || code === 'auth/operation-not-allowed') {
    return 'Enable Google Sign-In in Firebase Console → Authentication → Sign-in method (planner-eb249).';
  }
  if (code === 'auth/unauthorized-domain') {
    return `Add "${location.hostname}" to Firebase Console → Authentication → Settings → Authorized domains.`;
  }
  if (code === 'auth/popup-blocked' || code === 'auth/cancelled-popup-request' || code === 'auth/popup-closed-by-user') {
    return 'Sign-in popup was blocked or closed. Allow popups or open in a full browser tab.';
  }
  if (code === 'permission-denied' || msg.includes('Missing or insufficient permissions')) {
    return 'Firestore permission denied. Release firestore.rules in planner-eb249.';
  }
  if (msg.includes('not been used in project') || msg.includes('SERVICE_DISABLED') || code === 'failed-precondition') {
    return 'Create the Firestore database / enable Cloud Firestore API in planner-eb249 to sync.';
  }
  if (code === 'unavailable' || !navigator.onLine) {
    return 'Offline — changes are safely autosaved locally.';
  }
  return `Sync error: ${msg.slice(0, 140)}`;
}

async function flushCloudSave(manual = false) {
  if (!currentUser) return;
  if (!navigator.onLine) {
    setSyncState('offline', 'Offline', 'Changes saved locally; will sync when back online');
    if (manual) say('Offline — saved locally');
    return;
  }
  if (cloudSaving) return;
  cloudSaving = true;
  setSyncState('saving', 'Saving…', 'Autosaving to Firebase Firestore');
  try {
    const savedAt = await saveCloud(currentUser.uid, S);
    lastCloudSavedAt = savedAt || Date.now();
    setSyncState('saved', 'Saved', `Autosaved to planner-eb249 at ${new Date(lastCloudSavedAt).toLocaleTimeString()}`);
    hideAuthBanner();
    if (manual) say('Synced to Firebase');
  } catch (err) {
    const text = friendlyFirebaseError(err);
    setSyncState(navigator.onLine ? 'error' : 'offline', navigator.onLine ? 'Sync error' : 'Offline', text);
    if (manual || err?.code === 'permission-denied' || text.includes('Firestore')) {
      showAuthBanner(text, false);
    }
  } finally {
    cloudSaving = false;
  }
}

const persist = () => {
  S.updatedAt = Date.now();
  clearTimeout(timer);
  timer = setTimeout(() => save(S).catch(() => say('Save failed. Export a backup.')), 280);
  if (currentUser) {
    setSyncState('saving', 'Saving…', 'Pending cloud autosave');
    clearTimeout(cloudTimer);
    cloudTimer = setTimeout(() => flushCloudSave(false), 1200);
  }
};
const say = t => {
  const el = $('status');
  el.textContent = t;
  clearTimeout(toastTimer);
  if (t) toastTimer = setTimeout(() => { if (el.textContent === t) el.textContent = ''; }, 2400);
};

const snap = () => JSON.stringify({ items: S.items, links: S.links, panels: S.panels });
const mark = (s = snap()) => { undo.push(s); if (undo.length > 100) undo.shift(); redo.length = 0; };
const step = (from, to) => {
  if (!from.length) return;
  to.push(snap());
  Object.assign(S, JSON.parse(from.pop()));
  if (!Array.isArray(S.panels)) S.panels = [];
  for (const id of [...selIds]) if (!S.items.some(i => i.id === id)) selIds.delete(id);
  if (selLink >= S.links.length) selLink = -1;
  if (selPanelId && !S.panels.some(p => p.id === selPanelId)) selPanelId = null;
  pendingSrc = null;
  closeLineNotePop();
  render();
  persist();
};

/* =====================================================================
   Selection Helpers
   ===================================================================== */

const selectedItems = () => S.items.filter(i => selIds.has(i.id));
const primarySelected = () => {
  const list = selectedItems();
  return list.length ? list[list.length - 1] : null;
};

function syncSelectionUI() {
  world.querySelectorAll('.item').forEach(n => n.classList.toggle('sel', selIds.has(n.dataset.id)));
  panelsLayer.querySelectorAll('.section-panel').forEach(n => n.classList.toggle('sel', n.dataset.panel === selPanelId));
  renderSelBar();
  renderLineBar();
}

function setSelection(ids, { keepLink = false, keepPanel = false } = {}) {
  selIds = new Set(ids);
  if (!keepLink) selLink = -1;
  if (!keepPanel) selPanelId = null;
  syncSelectionUI();
  drawLines();
}

function clearSelection() {
  selIds.clear();
  selLink = -1;
  selPanelId = null;
  closeLineNotePop();
  syncSelectionUI();
  drawLines();
}

/* =====================================================================
   Camera & Multi-Tier Grid Sync
   ===================================================================== */

function view() {
  world.style.transform = `translate(${cam.x}px,${cam.y}px) scale(${cam.z})`;
  const s = G * cam.z;
  const sMaj = s * 4;
  const minorAlpha = Math.max(0, Math.min(1, (s - 9) / 14));
  board.style.setProperty('--x', cam.x + 'px');
  board.style.setProperty('--y', cam.y + 'px');
  board.style.setProperty('--s', s + 'px');
  board.style.setProperty('--s-maj', sMaj + 'px');
  board.style.setProperty('--grid-minor', minorAlpha < 0.05 ? 'transparent' : `color-mix(in srgb, var(--grid) ${Math.round(minorAlpha * 100)}%, transparent)`);
  board.style.setProperty('--grid-minor-dot', minorAlpha < 0.05 ? 'transparent' : `color-mix(in srgb, var(--grid) ${Math.round(minorAlpha * 100)}%, transparent)`);
  $('zoomHud').textContent = Math.round(cam.z * 100) + '%';
  positionLineNotePop();
}

const toWorld = (x, y) => ({ x: (x - cam.x) / cam.z, y: (y - cam.y) / cam.z });
const toScreen = (wx, wy) => ({ x: wx * cam.z + cam.x, y: wy * cam.z + cam.y });
const itemEl = id => world.querySelector(`[data-id="${CSS.escape(id)}"]`);
const panelEl = id => panelsLayer.querySelector(`[data-panel="${CSS.escape(id)}"]`);
const make = (tag, props = {}) => Object.assign(document.createElement(tag), props);
const svgEl = (tag, attrs = {}) => {
  const n = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
};

function place(n, it) {
  Object.assign(n.style, { left: it.x + 'px', top: it.y + 'px', width: it.w + 'px', height: it.h + 'px' });
}

/* =====================================================================
   Section Panels Helpers (containment, collapse visibility, live counts)
   ===================================================================== */

const itemCenter = it => ({ x: it.x + it.w / 2, y: it.y + it.h / 2 });
const pointInPanel = (pt, p) => pt.x >= p.x && pt.x <= p.x + p.w && pt.y >= p.y && pt.y <= p.y + p.h;

function itemsInPanel(p) {
  return S.items.filter(it => pointInPanel(itemCenter(it), p));
}

function hiddenItemIds() {
  const hidden = new Set();
  for (const p of S.panels) {
    if (!p.collapsed) continue;
    for (const it of itemsInPanel(p)) hidden.add(it.id);
  }
  return hidden;
}

function findPanelAtPoint(wx, wy) {
  for (let i = S.panels.length - 1; i >= 0; i--) {
    const p = S.panels[i];
    if (!p.collapsed && pointInPanel({ x: wx, y: wy }, p)) return p;
  }
  return null;
}

function clearDropHighlights() {
  panelsLayer.querySelectorAll('.drop-target').forEach(el => el.classList.remove('drop-target'));
}

function updatePanelCounts() {
  for (const p of S.panels) {
    const el = panelEl(p.id);
    if (!el) continue;
    const cnt = itemsInPanel(p).length;
    const badge = el.querySelector('.panel-count');
    if (badge) badge.textContent = cnt ? `${cnt}` : '0';
  }
}

/* =====================================================================
   Discrete Size Snapping Helpers
   ===================================================================== */

function snapToSteps(target, steps, origin) {
  let best = steps[0];
  if (target >= origin) {
    for (let i = 0; i < steps.length; i++) {
      const prev = steps[Math.max(0, i - 1)];
      const threshold = prev + Math.min(18, (steps[i] - prev) * 0.28);
      if (target >= threshold) best = steps[i];
    }
  } else {
    best = steps[steps.length - 1];
    for (let i = steps.length - 1; i >= 0; i--) {
      const next = steps[Math.min(steps.length - 1, i + 1)];
      const threshold = next - Math.min(18, (next - steps[i]) * 0.28);
      if (target <= threshold) best = steps[i];
    }
  }
  return best;
}

function nearestStep(val, steps) {
  return steps.reduce((a, b) => Math.abs(b - val) < Math.abs(a - val) ? b : a, steps[0]);
}

function stepSize(items, dir) {
  const list = Array.isArray(items) ? items : [items];
  if (!list.length) return;
  mark();
  for (const it of list) {
    if (it.type === 'note') {
      const wi = Math.max(0, NOTE_W.indexOf(nearestStep(it.w, NOTE_W)));
      const hi = Math.max(0, NOTE_H.indexOf(nearestStep(it.h, NOTE_H)));
      it.w = NOTE_W[Math.max(0, Math.min(NOTE_W.length - 1, wi + dir))];
      it.h = NOTE_H[Math.max(0, Math.min(NOTE_H.length - 1, hi + dir))];
    } else {
      const wi = Math.max(0, IMG_W.indexOf(nearestStep(it.w, IMG_W)));
      const nw = IMG_W[Math.max(0, Math.min(IMG_W.length - 1, wi + dir))];
      const ratio = it.h / it.w;
      it.w = nw; it.h = Math.round(nw * ratio);
    }
    const n = itemEl(it.id);
    if (n) place(n, it);
  }
  drawLines();
  updatePanelCounts();
  showSizeHud(list[list.length - 1]);
  sizeHudTimer = setTimeout(hideSizeHud, 850);
  persist();
}

function applyPresetSize(it, idx) {
  mark();
  if (it.type === 'note') {
    it.w = NOTE_W[Math.min(idx, NOTE_W.length - 1)];
    it.h = NOTE_H[Math.min(idx, NOTE_H.length - 1)];
  } else {
    const ratio = it.h / it.w;
    it.w = IMG_W[Math.min(idx, IMG_W.length - 1)];
    it.h = Math.round(it.w * ratio);
  }
  const n = itemEl(it.id);
  if (n) place(n, it);
  drawLines();
  updatePanelCounts();
  persist();
  say(`Size: ${SIZE_LABELS[idx] || ''} (${Math.round(it.w)}×${Math.round(it.h)})`);
}

let sizeHudTimer;
function showSizeHud(it) {
  const hud = $('sizeHud');
  const arr = it.type === 'note' ? NOTE_W : IMG_W;
  const idx = arr.indexOf(Math.round(it.w));
  const tag = idx >= 0 ? `${SIZE_LABELS[idx]} · ` : '';
  hud.textContent = `${tag}${Math.round(it.w)}×${Math.round(it.h)}`;
  const p = toScreen(it.x + it.w, it.y + it.h);
  hud.style.left = Math.min(innerWidth - 110, Math.max(12, p.x + 10)) + 'px';
  hud.style.top = Math.min(innerHeight - 34, Math.max(12, p.y + 10)) + 'px';
  hud.hidden = false;
  clearTimeout(sizeHudTimer);
}
function hideSizeHud() {
  clearTimeout(sizeHudTimer);
  $('sizeHud').hidden = true;
}

/* =====================================================================
   Invisible 20-Point Anchor Math (corner index 0 bug fixed!)
   ===================================================================== */

const anchor = (it, k) => {
  const s = k?.[0] || 'r';
  // Bugfix: Number('0') is falsy — previously `+k[1] || 2` forced t0/r0/b0/l0 to center (idx=2)!
  const raw = Number(k?.[1]);
  const idx = Number.isInteger(raw) ? Math.max(0, Math.min(4, raw)) : 2;
  const f = (idx + 1) / 6;
  return {
    x: it.x + it.w * (s === 'l' ? 0 : s === 'r' ? 1 : f),
    y: it.y + it.h * (s === 't' ? 0 : s === 'b' ? 1 : f),
    n: SIDES[s] || [1, 0],
    s
  };
};

// Pick the exact closest invisible anchor on a specific item's border
function nearestAnchorOnItem(it, wx, wy) {
  let best = null;
  for (const k of KEYS) {
    const pos = anchor(it, k);
    const dist = Math.hypot(pos.x - wx, pos.y - wy);
    if (!best || dist < best.dist) best = { item: it, key: k, pos, dist };
  }
  return best;
}

// World-coordinate nearest invisible anchor lookup (skips hidden items in collapsed panels)
function findSnapTarget(wx, wy, excludeItemId, excludeKey, allowSameItem = false) {
  let best = null;
  const maxDist = Math.min(60, Math.max(18, 42 / cam.z));
  const hidden = hiddenItemIds();

  for (let i = S.items.length - 1; i >= 0; i--) {
    const it = S.items[i];
    if (hidden.has(it.id)) continue;
    if (!allowSameItem && it.id === excludeItemId) continue;

    const inside = wx >= it.x && wx <= it.x + it.w && wy >= it.y && wy <= it.y + it.h;
    for (const k of KEYS) {
      if (it.id === excludeItemId && k === excludeKey) continue;
      const a = anchor(it, k);
      const dist = Math.hypot(a.x - wx, a.y - wy);
      if (dist <= maxDist || (inside && (!best || dist < best.dist))) {
        if (!best || dist < best.dist) {
          best = { item: it, key: k, pos: a, dist };
        }
      }
    }
    if (inside && best && best.item.id === it.id) break;
  }
  return best;
}

function curve(a, b) {
  const dist = Math.hypot(b.x - a.x, b.y - a.y);
  const bn = b.n || [0, 0];
  let d = Math.max(36, Math.min(180, dist * 0.42));
  if (a.s && b.s && a.s === b.s && dist < 140) d = Math.max(54, d);
  const c1x = a.x + a.n[0] * d, c1y = a.y + a.n[1] * d;
  const c2x = b.x + bn[0] * d,  c2y = b.y + bn[1] * d;
  const mid = {
    x: 0.125 * a.x + 0.375 * c1x + 0.375 * c2x + 0.125 * b.x,
    y: 0.125 * a.y + 0.375 * c1y + 0.375 * c2y + 0.125 * b.y
  };
  return { d: `M${a.x} ${a.y}C${c1x} ${c1y} ${c2x} ${c2y} ${b.x} ${b.y}`, mid };
}

function makeArrowDefs() {
  const defs = svgEl('defs');
  const mEnd = svgEl('marker', {
    id: 'arrow-end',
    viewBox: '0 0 10 10',
    refX: '8.5',
    refY: '5',
    markerWidth: '6.5',
    markerHeight: '6.5',
    orient: 'auto',
    markerUnits: 'strokeWidth'
  });
  mEnd.append(svgEl('path', { d: 'M 0 1.2 L 9 5 L 0 8.8 z', fill: 'var(--accent)' }));

  const mStart = svgEl('marker', {
    id: 'arrow-start',
    viewBox: '0 0 10 10',
    refX: '8.5',
    refY: '5',
    markerWidth: '6.5',
    markerHeight: '6.5',
    orient: 'auto-start-reverse',
    markerUnits: 'strokeWidth'
  });
  mStart.append(svgEl('path', { d: 'M 0 1.2 L 9 5 L 0 8.8 z', fill: 'var(--accent)' }));

  defs.append(mEnd, mStart);
  return defs;
}

function drawLines(temp, skipIdx = -1) {
  const byId = new Map(S.items.map(i => [i.id, i]));
  const hidden = hiddenItemIds();
  const out = [makeArrowDefs()];
  const noteBadges = [];

  S.links.forEach((l, idx) => {
    if (idx === skipIdx) return;
    const itA = byId.get(l.a), itB = byId.get(l.b);
    if (!itA || !itB) return;
    if (hidden.has(itA.id) || hidden.has(itB.id)) return;
    const a = anchor(itA, l.p || 'r2');
    const b = anchor(itB, l.q || 'l2');
    const { d, mid } = curve(a, b);
    const dir = l.dir || 'end';

    const visAttrs = {
      d,
      class: `link-vis${dir === 'start' ? ' dir-back' : dir === 'none' ? ' dir-none' : dir === 'both' ? ' dir-both' : ''}`
    };
    if (dir === 'end' || dir === 'both') visAttrs['marker-end'] = 'url(#arrow-end)';
    if (dir === 'start' || dir === 'both') visAttrs['marker-start'] = 'url(#arrow-start)';

    const g = svgEl('g', { class: `link-group${idx === selLink ? ' sel' : ''}`, 'data-link': idx });
    g.append(
      svgEl('path', { d, class: 'link-hit', 'data-link': idx }),
      svgEl('path', visAttrs),
      svgEl('circle', { cx: a.x, cy: a.y, r: 4.2, class: 'link-cap' }),
      svgEl('circle', { cx: b.x, cy: b.y, r: 4.2, class: 'link-cap' }),
      svgEl('circle', { cx: a.x, cy: a.y, r: 12, class: 'link-end', 'data-link': idx, 'data-end': 'a' }),
      svgEl('circle', { cx: b.x, cy: b.y, r: 12, class: 'link-end', 'data-link': idx, 'data-end': 'b' })
    );
    const delOffsetY = l.note ? -22 : 0;
    const del = svgEl('g', { class: 'link-del', transform: `translate(${mid.x},${mid.y + delOffsetY})`, 'data-link': idx, 'data-del': '1' });
    del.append(svgEl('circle', { r: 9 }), Object.assign(svgEl('text'), { textContent: '×' }));
    g.append(del);
    out.push(g);

    if (l.note && l.note.trim()) {
      const badge = make('div', {
        className: `line-note-badge${idx === selLink ? ' sel' : ''}`,
        textContent: l.note.trim(),
        title: 'Click to edit line note'
      });
      badge.dataset.link = String(idx);
      badge.style.left = mid.x + 'px';
      badge.style.top = mid.y + 'px';
      badge.onclick = e => {
        e.stopPropagation();
        selIds.clear();
        selPanelId = null;
        selLink = idx;
        syncSelectionUI();
        drawLines();
        openLineNotePop(idx);
      };
      noteBadges.push(badge);
    }
  });

  if (temp) {
    const { d } = curve(temp.from, temp.to);
    const vis = svgEl('path', {
      d,
      class: 'link-vis temp',
      'marker-end': 'url(#arrow-end)'
    });
    out.push(vis);
    out.push(svgEl('circle', { cx: temp.from.x, cy: temp.from.y, r: 4.5, class: 'link-cap temp-cap' }));
    if (temp.snapped) {
      out.push(svgEl('circle', { cx: temp.to.x, cy: temp.to.y, r: 9, class: 'link-snap-ring' }));
    }
  }
  lines.replaceChildren(...out);
  lineNotesLayer.replaceChildren(...noteBadges);
  positionLineNotePop();
}

function linkMidWorld(idx) {
  const l = S.links[idx];
  if (!l) return null;
  const itA = S.items.find(i => i.id === l.a);
  const itB = S.items.find(i => i.id === l.b);
  if (!itA || !itB) return null;
  return curve(anchor(itA, l.p || 'r2'), anchor(itB, l.q || 'l2')).mid;
}

/* =====================================================================
   Inline Line Note Editor Popover
   ===================================================================== */

function openLineNotePop(idx) {
  const l = S.links[idx];
  if (!l) return;
  editingLineNoteIdx = idx;
  lineNoteInput.value = l.note || '';
  lineNotePop.hidden = false;
  positionLineNotePop();
  setTimeout(() => lineNoteInput.focus(), 0);
}

function positionLineNotePop() {
  if (lineNotePop.hidden || editingLineNoteIdx < 0) return;
  const mid = linkMidWorld(editingLineNoteIdx);
  if (!mid) { closeLineNotePop(); return; }
  const s = toScreen(mid.x, mid.y);
  const w = lineNotePop.offsetWidth || 244;
  const h = lineNotePop.offsetHeight || 150;
  lineNotePop.style.left = Math.max(10, Math.min(innerWidth - w - 10, s.x - w / 2)) + 'px';
  lineNotePop.style.top = Math.max(54, Math.min(innerHeight - h - 10, s.y + 18)) + 'px';
}

function closeLineNotePop() {
  editingLineNoteIdx = -1;
  lineNotePop.hidden = true;
}

function saveLineNote() {
  if (editingLineNoteIdx < 0 || !S.links[editingLineNoteIdx]) return closeLineNotePop();
  mark();
  const val = lineNoteInput.value.trim();
  if (val) S.links[editingLineNoteIdx].note = val;
  else delete S.links[editingLineNoteIdx].note;
  closeLineNotePop();
  drawLines();
  renderLineBar();
  persist();
  say(val ? 'Line note saved' : 'Line note removed');
}

/* =====================================================================
   Floating Toolbars (Multi-Select Align, Line Options, Panel Presets)
   ===================================================================== */

function alignSelected(mode) {
  const items = selectedItems();
  if (items.length < 2) return;
  if ((mode === 'distH' || mode === 'distV') && items.length < 3) {
    return say('Select 3+ items to distribute');
  }
  mark();
  if (mode === 'left') {
    const x = Math.min(...items.map(i => i.x));
    items.forEach(i => i.x = x);
  } else if (mode === 'centerH') {
    const minX = Math.min(...items.map(i => i.x));
    const maxR = Math.max(...items.map(i => i.x + i.w));
    const cx = (minX + maxR) / 2;
    items.forEach(i => i.x = Math.round(cx - i.w / 2));
  } else if (mode === 'right') {
    const r = Math.max(...items.map(i => i.x + i.w));
    items.forEach(i => i.x = r - i.w);
  } else if (mode === 'top') {
    const y = Math.min(...items.map(i => i.y));
    items.forEach(i => i.y = y);
  } else if (mode === 'middleV') {
    const minY = Math.min(...items.map(i => i.y));
    const maxB = Math.max(...items.map(i => i.y + i.h));
    const cy = (minY + maxB) / 2;
    items.forEach(i => i.y = Math.round(cy - i.h / 2));
  } else if (mode === 'bottom') {
    const b = Math.max(...items.map(i => i.y + i.h));
    items.forEach(i => i.y = b - i.h);
  } else if (mode === 'distH') {
    const sorted = [...items].sort((a, b) => (a.x + a.w / 2) - (b.x + b.w / 2));
    const first = sorted[0].x;
    const last = sorted[sorted.length - 1].x + sorted[sorted.length - 1].w;
    const sumW = sorted.reduce((acc, i) => acc + i.w, 0);
    const gap = (last - first - sumW) / (sorted.length - 1);
    let cur = first;
    for (const it of sorted) { it.x = Math.round(cur); cur += it.w + gap; }
  } else if (mode === 'distV') {
    const sorted = [...items].sort((a, b) => (a.y + a.h / 2) - (b.y + b.h / 2));
    const first = sorted[0].y;
    const last = sorted[sorted.length - 1].y + sorted[sorted.length - 1].h;
    const sumH = sorted.reduce((acc, i) => acc + i.h, 0);
    const gap = (last - first - sumH) / (sorted.length - 1);
    let cur = first;
    for (const it of sorted) { it.y = Math.round(cur); cur += it.h + gap; }
  }
  items.forEach(it => { const n = itemEl(it.id); if (n) place(n, it); });
  drawLines();
  updatePanelCounts();
  persist();
}

function barBtn(ico, title, fn, cls = '', text = '') {
  const b = make('button', { type: 'button', title, className: cls });
  if (ico) b.innerHTML = iconSvg(ico, 14);
  if (text) b.append(make('span', { textContent: text }));
  b.onclick = e => { e.stopPropagation(); fn(); };
  return b;
}

function renderSelBar() {
  const items = selectedItems();
  if (items.length < 2 || panelMode) { selBar.hidden = true; return; }
  const parts = [
    make('span', { className: 'float-bar-label', textContent: `${items.length} selected` }),
    make('span', { className: 'float-bar-sep' }),
    barBtn('alignL',  'Align left', () => alignSelected('left')),
    barBtn('alignCH', 'Align center horizontally', () => alignSelected('centerH')),
    barBtn('alignR',  'Align right', () => alignSelected('right')),
    ...(items.length >= 3 ? [barBtn('distH', 'Distribute horizontally', () => alignSelected('distH'))] : []),
    make('span', { className: 'float-bar-sep' }),
    barBtn('alignT',  'Align top', () => alignSelected('top')),
    barBtn('alignMV', 'Align middle vertically', () => alignSelected('middleV')),
    barBtn('alignB',  'Align bottom', () => alignSelected('bottom')),
    ...(items.length >= 3 ? [barBtn('distV', 'Distribute vertically', () => alignSelected('distV'))] : []),
    make('span', { className: 'float-bar-sep' }),
    barBtn('section', 'Wrap selection in a section panel', () => wrapSelectionInPanel(), '', 'Panel'),
    barBtn('dup', 'Duplicate selected (Ctrl+D)', () => duplicateSelected()),
    barBtn('del', 'Delete selected (Del)', () => removeSelected(), 'danger')
  ];
  selBar.replaceChildren(...parts);
  selBar.hidden = false;
}

function renderLineBar() {
  if (selLink < 0 || !S.links[selLink] || selectedItems().length >= 2 || panelMode) {
    lineBar.hidden = true;
    return;
  }
  const l = S.links[selLink];
  const curDir = l.dir || 'end';
  const parts = [
    make('span', { className: 'float-bar-label', textContent: 'Line' }),
    make('span', { className: 'float-bar-sep' }),
    ...ARROW_DIRS.map(d => {
      const b = make('button', {
        type: 'button',
        title: d.title,
        textContent: d.label,
        className: curDir === d.id ? 'active' : ''
      });
      b.onclick = e => {
        e.stopPropagation();
        mark();
        l.dir = d.id;
        drawLines();
        renderLineBar();
        persist();
      };
      return b;
    }),
    make('span', { className: 'float-bar-sep' }),
    barBtn('msg', 'Add or edit note for this line', () => openLineNotePop(selLink), l.note ? 'active' : '', l.note ? 'Edit note' : 'Note'),
    barBtn('del', 'Delete line (Del)', () => removeLink(selLink), 'danger')
  ];
  lineBar.replaceChildren(...parts);
  lineBar.hidden = false;
}

function renderPanelBar() {
  if (!panelMode) { panelBar.hidden = true; return; }
  const colors = palette();
  const parts = [
    make('span', { className: 'float-bar-label', textContent: 'Drag on canvas to draw panel' }),
    make('span', { className: 'float-bar-sep' }),
    ...PANEL_PRESETS.map(pr => {
      const b = make('button', {
        type: 'button',
        className: activePanelPreset === pr.kind ? 'active' : ''
      });
      const dot = make('span', { className: 'cat-dot' });
      dot.style.background = colors[pr.color % colors.length];
      b.append(dot, make('span', { textContent: pr.label }));
      b.onclick = e => {
        e.stopPropagation();
        activePanelPreset = pr.kind;
        renderPanelBar();
      };
      return b;
    }),
    make('span', { className: 'float-bar-sep' }),
    barBtn('', 'Cancel draw panel mode (Esc)', () => togglePanelMode(false), 'danger', 'Done')
  ];
  panelBar.replaceChildren(...parts);
  panelBar.hidden = false;
}

/* =====================================================================
   Render Section Panels
   ===================================================================== */

function renderPanels() {
  const nodes = [];
  for (const p of S.panels) {
    const col = panelColor(p);
    const pr = presetInfo(p.kind);
    const cnt = itemsInPanel(p).length;
    const el = make('div', {
      className: `section-panel${p.id === selPanelId ? ' sel' : ''}${p.collapsed ? ' collapsed' : ''}`
    });
    el.dataset.panel = p.id;
    el.style.setProperty('--pc', col);
    el.style.left = p.x + 'px';
    el.style.top = p.y + 'px';
    el.style.width = p.w + 'px';
    el.style.height = p.h + 'px';

    const chrome = make('div', { className: 'panel-chrome', title: 'Drag header to move panel & items inside (Alt = panel only)' });
    const dot = make('span', { className: 'panel-cat-dot' });

    const titleInp = make('input', {
      className: 'panel-title-inp',
      value: p.title || pr.label,
      readOnly: true,
      tabIndex: -1,
      title: 'Double-click to rename panel'
    });
    // Size input nicely to content
    const fitTitleWidth = () => { titleInp.style.width = Math.max(7, Math.min(26, (titleInp.value || pr.label).length + 1)) + 'ch'; };
    fitTitleWidth();

    let tBefore;
    titleInp.onfocus = () => { tBefore = snap(); };
    titleInp.oninput = () => { p.title = titleInp.value; fitTitleWidth(); persist(); };
    titleInp.onchange = () => mark(tBefore);
    titleInp.onkeydown = e => {
      if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); titleInp.blur(); }
    };
    titleInp.onblur = () => {
      titleInp.readOnly = true;
      titleInp.tabIndex = -1;
      try { titleInp.setSelectionRange(0, 0); } catch {}
      window.getSelection?.()?.removeAllRanges?.();
    };

    const catPill = make('button', {
      type: 'button',
      className: 'panel-cat-pill',
      textContent: pr.label,
      title: 'Click to change section category'
    });
    catPill.onclick = e => {
      e.stopPropagation();
      mark();
      const idx = PANEL_PRESETS.findIndex(x => x.kind === p.kind);
      const next = PANEL_PRESETS[(idx + 1) % PANEL_PRESETS.length];
      p.kind = next.kind;
      p.color = next.color;
      if (!p.title || PANEL_PRESETS.some(x => x.label === p.title)) p.title = next.label;
      renderPanels();
      persist();
    };

    const countBadge = make('span', { className: 'panel-count', textContent: String(cnt), title: 'Items inside panel' });

    const tools = make('div', { className: 'panel-tools' });
    const noteBtn = make('button', {
      type: 'button',
      className: `note-act${p.note ? ' has-note' : ''}`,
      title: p.note ? 'Edit panel note' : 'Add note to panel',
      innerHTML: iconSvg('msg', 11)
    });
    noteBtn.onclick = e => {
      e.stopPropagation();
      editingPanelNoteId = editingPanelNoteId === p.id ? null : p.id;
      renderPanels();
      if (editingPanelNoteId === p.id) {
        setTimeout(() => panelEl(p.id)?.querySelector('.panel-note-input')?.focus(), 0);
      }
    };

    const colBtn = make('button', { type: 'button', className: 'note-act', title: 'Cycle panel color' });
    const sw = make('span', { className: 'note-swatch' });
    sw.style.background = col;
    colBtn.append(sw);
    colBtn.onclick = e => {
      e.stopPropagation();
      mark();
      p.color = ((p.color ?? 0) + 1) % palette().length;
      renderPanels();
      persist();
    };

    const foldBtn = make('button', {
      type: 'button',
      className: 'note-act',
      title: p.collapsed ? 'Expand panel' : 'Collapse panel',
      innerHTML: iconSvg(p.collapsed ? 'chevR' : 'chevD', 12)
    });
    foldBtn.onclick = e => {
      e.stopPropagation();
      mark();
      p.collapsed = !p.collapsed;
      render();
      persist();
    };

    const delBtn = make('button', { type: 'button', className: 'note-act del', title: 'Remove panel (keeps items)', innerHTML: '×' });
    delBtn.onclick = e => { e.stopPropagation(); removePanel(p.id, false); };

    tools.append(noteBtn, colBtn, foldBtn, delBtn);
    chrome.append(dot, titleInp, catPill, countBadge, tools);
    el.append(chrome);

    // Optional panel note (editor or saved badge)
    if (editingPanelNoteId === p.id) {
      const wrap = make('div', { className: 'panel-note-wrap' });
      const ta = make('textarea', {
        className: 'panel-note-input',
        value: p.note || '',
        placeholder: `Note for ${p.title || pr.label}...`
      });
      let nBefore = snap();
      ta.oninput = () => { p.note = ta.value; persist(); };
      ta.onblur = () => {
        if (snap() !== nBefore) mark(nBefore);
        editingPanelNoteId = null;
        p.note = (p.note || '').trim();
        renderPanels();
        persist();
      };
      ta.onkeydown = e => {
        if (e.key === 'Escape') { e.preventDefault(); ta.blur(); }
      };
      wrap.append(ta);
      el.append(wrap);
    } else if (p.note && p.note.trim()) {
      const wrap = make('div', { className: 'panel-note-wrap' });
      const badge = make('div', {
        className: 'panel-note-badge',
        textContent: p.note.trim(),
        title: 'Click to edit panel note'
      });
      badge.onclick = e => {
        e.stopPropagation();
        editingPanelNoteId = p.id;
        renderPanels();
        setTimeout(() => panelEl(p.id)?.querySelector('.panel-note-input')?.focus(), 0);
      };
      wrap.append(badge);
      el.append(wrap);
    }

    el.append(make('i', { className: 'panel-resize', title: 'Drag to resize panel' }));
    nodes.push(el);
  }
  panelsLayer.replaceChildren(...nodes);
}

/* =====================================================================
   Render Items (Cards, Images with Attached Notes, Sturdy Notes)
   ===================================================================== */

const wordCount = txt => {
  const w = (txt || '').trim();
  return w ? `${w.split(/\s+/).length}w` : 'empty';
};

function render() {
  // Upgrade legacy array links and ensure panels array exists
  S.links = S.links.map(l => Array.isArray(l) ? { a: l[0], p: 'r2', b: l[1], q: 'l2', dir: 'end' } : { dir: 'end', ...l });
  if (!Array.isArray(S.panels)) S.panels = [];

  renderPanels();
  world.querySelectorAll('.item').forEach(n => n.remove());

  const hidden = hiddenItemIds();
  const colors = palette();
  for (const it of S.items) {
    if (hidden.has(it.id)) continue;
    const n = make('div', { className: `item ${it.type}${selIds.has(it.id) ? ' sel' : ''}` });
    n.dataset.id = it.id;

    const inner = make('div', { className: 'item-inner' });

    if (it.type === 'image') {
      const src = String(S.assets[it.asset] || '');
      inner.append(make('img', { src: src.startsWith('data:image/') ? src : '', alt: 'Reference image', draggable: false }));
      const tools = make('div', { className: 'img-tools' });

      const noteBtn = make('button', {
        type: 'button',
        className: `note-act${it.note ? ' has-note' : ''}`,
        title: it.note ? 'Edit note for this image' : 'Attach note to this image',
        innerHTML: iconSvg('msg', 12)
      });
      noteBtn.onclick = e => {
        e.stopPropagation();
        editingImgNoteId = editingImgNoteId === it.id ? null : it.id;
        render();
        if (editingImgNoteId === it.id) {
          setTimeout(() => itemEl(it.id)?.querySelector('.img-note-input')?.focus(), 0);
        }
      };

      const dupBtn = make('button', { type: 'button', className: 'note-act', title: 'Duplicate (Ctrl+D)', innerHTML: iconSvg('dup', 12) });
      dupBtn.onclick = e => { e.stopPropagation(); duplicateItem(it); };
      const delBtn = make('button', { type: 'button', className: 'note-act del', title: 'Delete (Del)', innerHTML: '×' });
      delBtn.onclick = e => { e.stopPropagation(); remove(it.id); };
      tools.append(noteBtn, dupBtn, delBtn);
      inner.append(tools);
      n.append(inner);

      // Docked note directly attached beneath the image card
      if (editingImgNoteId === it.id) {
        const dock = make('div', { className: 'img-note-dock' });
        const ta = make('textarea', {
          className: 'img-note-input',
          value: it.note || '',
          placeholder: 'Write a note for this image...'
        });
        const before = snap();
        ta.oninput = () => { it.note = ta.value; persist(); };
        ta.onkeydown = e => { if (e.key === 'Escape') { e.preventDefault(); ta.blur(); } };
        ta.onblur = () => {
          it.note = (it.note || '').trim();
          if (snap() !== before) mark(before);
          editingImgNoteId = null;
          render();
          persist();
        };
        dock.append(ta);
        n.append(dock);
      } else if (it.note && it.note.trim()) {
        const dock = make('div', { className: 'img-note-dock', title: 'Click to edit image note' });
        const txt = make('div', { className: 'img-note-dock-text', textContent: it.note.trim() });
        dock.onclick = e => {
          e.stopPropagation();
          editingImgNoteId = it.id;
          render();
          setTimeout(() => itemEl(it.id)?.querySelector('.img-note-input')?.focus(), 0);
        };
        dock.append(txt);
        n.append(dock);
      }
    } else {
      const col = colors[(it.color || 0) % colors.length];
      n.style.setProperty('--c', col);

      const bar = make('div', { className: 'note-bar' });
      const head = make('div', { className: 'note-head' });
      const grip = make('span', { className: 'note-grip', innerHTML: iconSvg('grip', 12) });

      const title = make('input', { className: 'note-title', value: it.title || '', placeholder: 'Untitled note', readOnly: true, tabIndex: -1 });
      let tBefore;
      title.onfocus = () => { tBefore = snap(); modeTag.textContent = 'editing · esc'; };
      title.oninput = () => { it.title = title.value; persist(); };
      title.onchange = () => mark(tBefore);
      title.onblur = () => {
        modeTag.textContent = 'dbl-click to edit';
        setTimeout(() => { if (!n.contains(document.activeElement)) lockNote(n); }, 0);
      };

      const tools = make('div', { className: 'note-tools' });
      const colBtn = make('button', { type: 'button', className: 'note-act', title: 'Cycle color (C)' });
      colBtn.append(make('span', { className: 'note-swatch' }));
      colBtn.onclick = e => { e.stopPropagation(); cycleColor(it); };

      const editBtn = make('button', { type: 'button', className: 'note-act', title: 'Edit note (Enter)', innerHTML: iconSvg('edit', 12) });
      editBtn.onclick = e => { e.stopPropagation(); enterEdit(n, false); };

      const delBtn = make('button', { type: 'button', className: 'note-act del', title: 'Delete (Del)', innerHTML: '×' });
      delBtn.onclick = e => { e.stopPropagation(); remove(it.id); };

      tools.append(colBtn, editBtn, delBtn);
      head.append(grip, title, tools);

      const body = make('div', { className: 'note-body' });
      const text = make('textarea', { className: 'note-text', value: it.text || '', placeholder: 'Double-click to write...', readOnly: true, tabIndex: -1 });
      const foot = make('div', { className: 'note-foot' });
      const meta = make('span', { textContent: wordCount(it.text) });
      const modeTag = make('span', { className: 'note-mode-tag', textContent: 'dbl-click to edit' });

      let bBefore;
      text.onfocus = () => { bBefore = snap(); modeTag.textContent = 'editing · esc'; };
      text.oninput = () => { it.text = text.value; meta.textContent = wordCount(it.text); persist(); };
      text.onchange = () => mark(bBefore);
      text.onblur = () => {
        modeTag.textContent = 'dbl-click to edit';
        setTimeout(() => { if (!n.contains(document.activeElement)) lockNote(n); }, 0);
      };

      body.append(text);
      foot.append(meta, modeTag);
      inner.append(bar, head, body, foot);
      n.append(inner);
    }

    // Concentric resize corner handle
    n.append(make('i', { className: 'size', title: 'Drag to snap size ([ / ])' }));
    place(n, it);
    world.append(n);
  }

  $('empty').hidden = S.items.length > 0 || S.panels.length > 0;
  drawLines();
  renderSelBar();
  renderLineBar();
}

function lockNote(n) {
  if (!n) return;
  n.classList.remove('edit');
  n.querySelectorAll('.note-title, .note-text').forEach(f => {
    f.readOnly = true;
    f.tabIndex = -1;
  });
}

function exitAllEdit() {
  world.querySelectorAll('.edit').forEach(lockNote);
  document.activeElement?.blur?.();
}

function enterEdit(n, focusTitle) {
  if (!n || !n.classList.contains('note')) return;
  exitAllEdit();
  setSelection([n.dataset.id]);
  n.classList.add('sel', 'edit');
  n.querySelectorAll('.note-title, .note-text').forEach(f => {
    f.readOnly = false;
    f.tabIndex = 0;
  });
  const target = n.querySelector(focusTitle ? '.note-title' : '.note-text');
  target?.focus();
}

function cycleColor(items) {
  const list = (Array.isArray(items) ? items : [items]).filter(i => i?.type === 'note');
  if (!list.length) return say('Select a note first');
  mark();
  const colors = palette();
  for (const it of list) {
    it.color = ((it.color || 0) + 1) % colors.length;
    const n = itemEl(it.id);
    if (n) n.style.setProperty('--c', colors[it.color]);
  }
  persist();
}

function duplicateItem(it) {
  if (!it) return;
  const copy = { ...it, id: uid() };
  add(copy, { x: it.x + it.w / 2 + G, y: it.y + it.h / 2 + G });
}

function duplicateSelected() {
  const items = selectedItems();
  if (!items.length) return;
  mark();
  const newIds = [];
  for (const it of items) {
    const created = { ...it, id: uid(), x: it.x + G, y: it.y + G };
    S.items.push(created);
    newIds.push(created.id);
  }
  setSelection(newIds);
  render();
  persist();
  say(`Duplicated ${newIds.length} item${newIds.length > 1 ? 's' : ''}`);
}

function remove(id) {
  mark();
  S.items = S.items.filter(i => i.id !== id);
  S.links = S.links.filter(l => l.a !== id && l.b !== id);
  selIds.delete(id);
  if (pendingSrc?.id === id) pendingSrc = null;
  render();
  persist();
}

function removeSelected() {
  if (selLink >= 0) return removeLink(selLink);
  if (selPanelId && !selIds.size) return removePanel(selPanelId, false);
  const items = selectedItems();
  if (!items.length) return;
  mark();
  const drop = new Set(items.map(i => i.id));
  S.items = S.items.filter(i => !drop.has(i.id));
  S.links = S.links.filter(l => !drop.has(l.a) && !drop.has(l.b));
  selIds.clear();
  if (pendingSrc && drop.has(pendingSrc.id)) pendingSrc = null;
  render();
  persist();
  say(`Deleted ${drop.size} item${drop.size > 1 ? 's' : ''}`);
}

function removeLink(idx) {
  if (idx < 0 || !S.links[idx]) return;
  mark();
  S.links.splice(idx, 1);
  selLink = -1;
  closeLineNotePop();
  drawLines();
  renderLineBar();
  persist();
  say('Line removed · Ctrl+Z to undo');
}

function removePanel(id, withItems = false) {
  const p = S.panels.find(x => x.id === id);
  if (!p) return;
  mark();
  if (withItems) {
    const drop = new Set(itemsInPanel(p).map(i => i.id));
    S.items = S.items.filter(i => !drop.has(i.id));
    S.links = S.links.filter(l => !drop.has(l.a) && !drop.has(l.b));
    for (const d of drop) selIds.delete(d);
  }
  S.panels = S.panels.filter(x => x.id !== id);
  if (selPanelId === id) selPanelId = null;
  render();
  persist();
  say(withItems ? 'Panel and items deleted' : 'Panel removed (items kept)');
}

function createPanel(rect, kind = activePanelPreset) {
  const pr = presetInfo(kind);
  const p = {
    id: uid(),
    title: pr.label,
    note: '',
    kind: pr.kind,
    color: pr.color,
    x: Math.round(rect.x),
    y: Math.round(rect.y),
    w: Math.max(216, Math.round(rect.w)),
    h: Math.max(144, Math.round(rect.h)),
    collapsed: false
  };
  mark();
  S.panels.push(p);
  selPanelId = p.id;
  selIds.clear();
  selLink = -1;
  render();
  persist();
  return p;
}

function wrapSelectionInPanel(kind = activePanelPreset) {
  const items = selectedItems();
  if (!items.length) return say('Select items first');
  const pad = 28;
  const minX = Math.min(...items.map(i => i.x)) - pad;
  const minY = Math.min(...items.map(i => i.y)) - pad;
  const maxR = Math.max(...items.map(i => i.x + i.w)) + pad;
  const maxB = Math.max(...items.map(i => i.y + i.h)) + pad;
  const p = createPanel({ x: minX, y: minY, w: maxR - minX, h: maxB - minY }, kind);
  say(`Created panel "${p.title}"`);
}

function spawnLinkedNoteFor(it) {
  const noteX = it.x + it.w + 72 + 120;
  const noteY = it.y + it.h / 2;
  const note = add({ type: 'note', title: 'Note', text: '', color: 0, w: 240, h: 144 }, { x: noteX, y: noteY });
  S.links.push({ a: it.id, p: 'r2', b: note.id, q: 'l2', dir: 'end' });
  setSelection([note.id]);
  render();
  const n = itemEl(note.id);
  if (n) enterEdit(n, false);
  persist();
}

/* =====================================================================
   Pointer Interactions
   (Pan, Marquee Multi-Select, Draw Panels, Move Panel+Items, Invisible Link Snap, Resize)
   ===================================================================== */

board.addEventListener('pointerdown', e => {
  cancelAnimationFrame(glide);
  $('menu').hidden = true;

  if (
    e.target.closest('button') ||
    e.target.closest('.edit input,.edit textarea') ||
    e.target.closest('.img-note-input') ||
    e.target.closest('.img-note-dock') ||
    e.target.closest('.panel-note-input') ||
    e.target.closest('.panel-note-badge') ||
    e.target.closest('.panel-title-inp:not([readonly])') ||
    e.target.closest('.line-note-badge')
  ) return;

  // 1. Right/middle click pans board
  if (e.button === 2 || e.button === 1) {
    e.preventDefault();
    board.setPointerCapture(e.pointerId);
    const node = e.target.closest('.item');
    const it = node && S.items.find(i => i.id === node.dataset.id);
    const pNode = !it && e.target.closest('.section-panel');
    const panel = pNode && S.panels.find(p => p.id === pNode.dataset.panel);
    const linkHit = !it && !panel && e.target.closest?.('[data-link]');
    const linkIdx = linkHit ? +linkHit.dataset.link : -1;

    let px = e.clientX, py = e.clientY, sx = px, sy = py, vx = 0, vy = 0, t = e.timeStamp, moved = false;
    const move = m => {
      const dx = m.clientX - px, dy = m.clientY - py;
      px = m.clientX; py = m.clientY; t = m.timeStamp; vx = dx; vy = dy;
      if (Math.hypot(px - sx, py - sy) > 2) moved = true;
      cam.x += dx; cam.y += dy; view();
    };
    const up = u => {
      board.removeEventListener('pointermove', move);
      board.removeEventListener('pointerup', up);
      board.removeEventListener('pointercancel', up);
      if (u.timeStamp - t < 60 && moved) {
        const slide = () => {
          vx *= 0.9; vy *= 0.9; cam.x += vx; cam.y += vy; view();
          if (Math.hypot(vx, vy) > 0.5) glide = requestAnimationFrame(slide);
        };
        slide();
      }
      if (u.button === 2 && !moved) {
        openMenu(u.clientX, u.clientY, it, panel, linkIdx);
      }
    };
    board.addEventListener('pointermove', move);
    board.addEventListener('pointerup', up);
    board.addEventListener('pointercancel', up);
    return;
  }

  if (e.button !== 0) return;

  // 2. Draw Panel mode (B): drag directly on canvas to draw a section panel
  if (panelMode) {
    e.preventDefault();
    exitAllEdit();
    closeLineNotePop();
    const startW = toWorld(e.clientX, e.clientY);
    const sx = Math.round(startW.x / G) * G;
    const sy = Math.round(startW.y / G) * G;
    let curX = sx, curY = sy, moved = false;
    board.setPointerCapture(e.pointerId);
    drawPreview.hidden = false;

    const updatePreview = (x1, y1, x2, y2) => {
      const x = Math.min(x1, x2), y = Math.min(y1, y2);
      const w = Math.max(G * 4, Math.abs(x2 - x1));
      const h = Math.max(G * 3, Math.abs(y2 - y1));
      Object.assign(drawPreview.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
      drawPreview.dataset.label = `${presetInfo(activePanelPreset).label} · ${Math.round(w)}×${Math.round(h)}`;
      return { x, y, w, h };
    };
    updatePreview(sx, sy, sx + G * 12, sy + G * 8);

    const move = m => {
      const w = toWorld(m.clientX, m.clientY);
      curX = Math.round(w.x / G) * G;
      curY = Math.round(w.y / G) * G;
      if (Math.hypot(curX - sx, curY - sy) > G) moved = true;
      updatePreview(sx, sy, curX, curY);
    };
    const up = () => {
      board.removeEventListener('pointermove', move);
      board.removeEventListener('pointerup', up);
      board.removeEventListener('pointercancel', up);
      drawPreview.hidden = true;
      const rect = moved
        ? { x: Math.min(sx, curX), y: Math.min(sy, curY), w: Math.max(216, Math.abs(curX - sx)), h: Math.max(144, Math.abs(curY - sy)) }
        : { x: sx - 240, y: sy - 168, w: 480, h: 336 };
      const p = createPanel(rect, activePanelPreset);
      togglePanelMode(false);
      // Focus title so user can immediately name their new section
      const inp = panelEl(p.id)?.querySelector('.panel-title-inp');
      if (inp) { inp.readOnly = false; inp.tabIndex = 0; inp.focus(); inp.select(); }
      say(`Panel drawn — drag items into "${p.title}"`);
    };
    board.addEventListener('pointermove', move);
    board.addEventListener('pointerup', up);
    board.addEventListener('pointercancel', up);
    return;
  }

  // 3. Re-attach existing line endpoint handle to any invisible anchor point
  if (e.target.classList?.contains('link-end')) {
    e.preventDefault();
    const linkIdx = +e.target.dataset.link;
    const end = e.target.dataset.end;
    const link = S.links[linkIdx];
    if (!link) return;
    const byId = new Map(S.items.map(i => [i.id, i]));
    const fixedId = end === 'a' ? link.b : link.a;
    const fixedKey = end === 'a' ? link.q : link.p;
    const fixedIt = byId.get(fixedId);
    if (!fixedIt) return;

    const before = snap();
    board.setPointerCapture(e.pointerId);
    board.classList.add('linking');
    let snappedTarget = null;

    const move = m => {
      const w = toWorld(m.clientX, m.clientY);
      snappedTarget = findSnapTarget(w.x, w.y, fixedId, fixedKey, false);
      const fromPt = anchor(fixedIt, fixedKey);
      const toPt = snappedTarget ? snappedTarget.pos : { x: w.x, y: w.y, n: [0, 0] };
      drawLines(end === 'a'
        ? { from: toPt, to: fromPt, snapped: !!snappedTarget }
        : { from: fromPt, to: toPt, snapped: !!snappedTarget },
        linkIdx
      );
    };
    const up = () => {
      board.removeEventListener('pointermove', move);
      board.removeEventListener('pointerup', up);
      board.removeEventListener('pointercancel', up);
      board.classList.remove('linking');
      if (snappedTarget) {
        mark(before);
        if (end === 'a') { link.a = snappedTarget.item.id; link.p = snappedTarget.key; }
        else { link.b = snappedTarget.item.id; link.q = snappedTarget.key; }
        say('Line re-attached');
      }
      drawLines();
      persist();
    };
    board.addEventListener('pointermove', move);
    board.addEventListener('pointerup', up);
    board.addEventListener('pointercancel', up);
    return;
  }

  // 4. Delete badge on hover of line
  const delEl = e.target.closest?.('.link-del');
  if (delEl) {
    removeLink(+delEl.dataset.link);
    return;
  }

  // 5. Click on connector line selects it & opens arrow/note toolbar
  const linkTarget = e.target.closest?.('.link-hit');
  if (linkTarget) {
    e.preventDefault();
    exitAllEdit();
    closeLineNotePop();
    const idx = +linkTarget.dataset.link;
    if (!Number.isNaN(idx) && S.links[idx]) {
      selIds.clear();
      selPanelId = null;
      selLink = idx;
      syncSelectionUI();
      drawLines();
    }
    return;
  }

  // 6. Section panel resize corner
  if (e.target.classList?.contains('panel-resize')) {
    const pNode = e.target.closest('.section-panel');
    const p = pNode && S.panels.find(x => x.id === pNode.dataset.panel);
    if (!p) return;
    e.preventDefault();
    exitAllEdit();
    selIds.clear(); selLink = -1; selPanelId = p.id;
    syncSelectionUI();
    const before = snap(), ow = p.w, oh = p.h, sx = e.clientX, sy = e.clientY;
    let moved = false;
    board.setPointerCapture(e.pointerId);
    const move = m => {
      const dw = (m.clientX - sx) / cam.z, dh = (m.clientY - sy) / cam.z;
      if (Math.hypot(dw, dh) > 2) moved = true;
      p.w = Math.max(216, Math.round((ow + dw) / G) * G);
      p.h = Math.max(144, Math.round((oh + dh) / G) * G);
      pNode.style.width = p.w + 'px';
      pNode.style.height = p.h + 'px';
      updatePanelCounts();
    };
    const up = () => {
      board.removeEventListener('pointermove', move);
      board.removeEventListener('pointerup', up);
      board.removeEventListener('pointercancel', up);
      if (moved) mark(before);
      persist();
    };
    board.addEventListener('pointermove', move);
    board.addEventListener('pointerup', up);
    board.addEventListener('pointercancel', up);
    return;
  }

  // 7. Drag section panel header -> moves panel AND all items inside it (Alt = panel only)
  const panelChrome = e.target.closest('.panel-chrome');
  if (panelChrome) {
    const pNode = panelChrome.closest('.section-panel');
    const p = pNode && S.panels.find(x => x.id === pNode.dataset.panel);
    if (!p) return;
    e.preventDefault();
    exitAllEdit();
    closeLineNotePop();
    selIds.clear(); selLink = -1; selPanelId = p.id;
    syncSelectionUI();

    const moveItems = !e.altKey ? itemsInPanel(p) : [];
    const origItems = moveItems.map(it => ({ it, x: it.x, y: it.y }));
    const before = snap(), ox = p.x, oy = p.y, sx = e.clientX, sy = e.clientY;
    let moved = false;
    board.setPointerCapture(e.pointerId);
    const move = m => {
      const dx = (m.clientX - sx) / cam.z, dy = (m.clientY - sy) / cam.z;
      if (Math.hypot(m.clientX - sx, m.clientY - sy) > 2) moved = true;
      let nx = ox + dx, ny = oy + dy;
      if (m.shiftKey) {
        nx = Math.round(nx / G) * G;
        ny = Math.round(ny / G) * G;
      }
      const rdx = nx - ox, rdy = ny - oy;
      p.x = nx; p.y = ny;
      pNode.style.left = p.x + 'px';
      pNode.style.top = p.y + 'px';
      for (const o of origItems) {
        o.it.x = o.x + rdx;
        o.it.y = o.y + rdy;
        const n = itemEl(o.it.id);
        if (n) place(n, o.it);
      }
      drawLines();
    };
    const up = () => {
      board.removeEventListener('pointermove', move);
      board.removeEventListener('pointerup', up);
      board.removeEventListener('pointercancel', up);
      if (moved) mark(before);
      persist();
    };
    board.addEventListener('pointermove', move);
    board.addEventListener('pointerup', up);
    board.addEventListener('pointercancel', up);
    return;
  }

  const node = e.target.closest('.item');
  const it = node && S.items.find(i => i.id === node.dataset.id);

  // 8. Link Mode (L) OR Alt+Drag on any card -> connect using invisible perimeter anchors!
  if (it && (linkMode || (e.altKey && !e.target.classList.contains('size')))) {
    e.preventDefault();
    exitAllEdit();
    closeLineNotePop();
    const startW = toWorld(e.clientX, e.clientY);
    const startAnchor = nearestAnchorOnItem(it, startW.x, startW.y);

    // Click-to-connect fallback if user clicks A then clicks B
    if (linkMode && pendingSrc && pendingSrc.id !== it.id) {
      mark();
      const targetAnchor = nearestAnchorOnItem(it, startW.x, startW.y);
      S.links.push({ a: pendingSrc.id, p: pendingSrc.k, b: it.id, q: targetAnchor.key, dir: 'end' });
      pendingSrc = null;
      selLink = S.links.length - 1;
      drawLines();
      renderLineBar();
      persist();
      say('Connected!');
      return;
    }

    const before = snap();
    board.setPointerCapture(e.pointerId);
    board.classList.add('linking');
    let snappedTarget = null, moved = false;
    const sx = e.clientX, sy = e.clientY;

    const move = m => {
      if (Math.hypot(m.clientX - sx, m.clientY - sy) > 4) moved = true;
      const w = toWorld(m.clientX, m.clientY);
      // Dynamically adjust source anchor side as you pull outward
      const dynamicFrom = moved ? nearestAnchorOnItem(it, w.x, w.y) : startAnchor;
      snappedTarget = findSnapTarget(w.x, w.y, it.id, dynamicFrom.key, false);
      const toPt = snappedTarget ? snappedTarget.pos : { x: w.x, y: w.y, n: [0, 0] };
      drawLines({ from: dynamicFrom.pos, to: toPt, snapped: !!snappedTarget });
    };
    const up = m => {
      board.removeEventListener('pointermove', move);
      board.removeEventListener('pointerup', up);
      board.removeEventListener('pointercancel', up);
      board.classList.remove('linking');
      if (moved && snappedTarget) {
        const w = toWorld(m.clientX, m.clientY);
        const srcA = nearestAnchorOnItem(it, w.x, w.y);
        mark(before);
        S.links.push({ a: it.id, p: srcA.key, b: snappedTarget.item.id, q: snappedTarget.key, dir: 'end' });
        pendingSrc = null;
        selLink = S.links.length - 1;
        renderLineBar();
        say('Line connected!');
      } else if (linkMode && !moved) {
        pendingSrc = { id: it.id, k: startAnchor.key };
        say('Click another card to connect');
      }
      drawLines();
      persist();
    };
    board.addEventListener('pointermove', move);
    board.addEventListener('pointerup', up);
    board.addEventListener('pointercancel', up);
    return;
  }

  // 9. Empty canvas click/drag -> Marquee multi-selection
  if (!it) {
    e.preventDefault();
    exitAllEdit();
    closeLineNotePop();
    const baseSel = e.shiftKey || e.ctrlKey || e.metaKey ? new Set(selIds) : new Set();
    if (!e.shiftKey && !e.ctrlKey && !e.metaKey) {
      selIds.clear(); selLink = -1; selPanelId = null;
      syncSelectionUI(); drawLines();
    }
    const sx = e.clientX, sy = e.clientY;
    let moved = false;
    board.setPointerCapture(e.pointerId);

    const move = m => {
      const x1 = Math.min(sx, m.clientX), y1 = Math.min(sy, m.clientY);
      const x2 = Math.max(sx, m.clientX), y2 = Math.max(sy, m.clientY);
      if (x2 - x1 > 4 || y2 - y1 > 4) moved = true;
      if (!moved) return;
      marqueeEl.hidden = false;
      Object.assign(marqueeEl.style, { left: x1 + 'px', top: y1 + 'px', width: (x2 - x1) + 'px', height: (y2 - y1) + 'px' });
      const w1 = toWorld(x1, y1), w2 = toWorld(x2, y2);
      const hidden = hiddenItemIds();
      const next = new Set(baseSel);
      for (const item of S.items) {
        if (hidden.has(item.id)) continue;
        const overlaps = item.x < w2.x && item.x + item.w > w1.x && item.y < w2.y && item.y + item.h > w1.y;
        if (overlaps) next.add(item.id);
      }
      selIds = next;
      syncSelectionUI();
    };
    const up = () => {
      board.removeEventListener('pointermove', move);
      board.removeEventListener('pointerup', up);
      board.removeEventListener('pointercancel', up);
      marqueeEl.hidden = true;
      if (moved) {
        syncSelectionUI();
        drawLines();
      }
    };
    board.addEventListener('pointermove', move);
    board.addEventListener('pointerup', up);
    board.addEventListener('pointercancel', up);
    return;
  }

  // 10. Item selection (Shift/Ctrl toggles multi-select)
  exitAllEdit();
  closeLineNotePop();
  selLink = -1;
  selPanelId = null;

  const toggling = e.shiftKey || e.ctrlKey || e.metaKey;
  let narrowOnClick = false;
  if (toggling) {
    if (selIds.has(it.id)) selIds.delete(it.id);
    else selIds.add(it.id);
    syncSelectionUI();
    drawLines();
    if (!selIds.has(it.id)) return;
  } else if (selIds.has(it.id) && selIds.size > 1) {
    narrowOnClick = true; // Keep group selected for dragging; narrow only if released without moving
  } else {
    setSelection([it.id]);
  }

  const mode = e.target.classList.contains('size') ? 'size' : 'move';
  e.preventDefault();
  board.setPointerCapture(e.pointerId);
  if (mode === 'size') node.classList.add('resizing');

  const before = snap();
  const group = mode === 'move' ? selectedItems().map(item => ({ item, x: item.x, y: item.y })) : [];
  const o = { ...it };
  let px = e.clientX, py = e.clientY, sx = px, sy = py, moved = false;

  const move = m => {
    px = m.clientX; py = m.clientY;
    if (Math.hypot(px - sx, py - sy) > 2) moved = true;

    if (mode === 'move') {
      const edge = (p, max) => p < 36 ? 8 : p > max - 36 ? -8 : 0;
      const ax = edge(px, innerWidth), ay = edge(py, innerHeight);
      cam.x += ax; cam.y += ay; sx += ax; sy += ay; view();

      let nx = o.x + (px - sx) / cam.z;
      let ny = o.y + (py - sy) / cam.z;
      if (m.shiftKey) {
        nx = Math.round(nx / G) * G;
        ny = Math.round(ny / G) * G;
      }
      const dx = nx - o.x, dy = ny - o.y;
      for (const g of group) {
        g.item.x = g.x + dx;
        g.item.y = g.y + dy;
        const el = itemEl(g.item.id);
        if (el) place(el, g.item);
      }
      // Highlight drop target panel beneath lead item's center
      clearDropHighlights();
      const c = itemCenter(it);
      const targetPanel = findPanelAtPoint(c.x, c.y);
      if (targetPanel) panelEl(targetPanel.id)?.classList.add('drop-target');
      updatePanelCounts();
    } else {
      const rawW = o.w + (px - sx) / cam.z;
      const rawH = o.h + (py - sy) / cam.z;
      if (it.type === 'note') {
        it.w = snapToSteps(rawW, NOTE_W, o.w);
        it.h = snapToSteps(rawH, NOTE_H, o.h);
      } else {
        const nw = snapToSteps(rawW, IMG_W, o.w);
        it.w = nw;
        it.h = Math.round(nw * o.h / o.w);
      }
      place(node, it);
      showSizeHud(it);
    }
    drawLines();
  };

  const up = () => {
    board.removeEventListener('pointermove', move);
    board.removeEventListener('pointerup', up);
    board.removeEventListener('pointercancel', up);
    node?.classList.remove('resizing');
    clearDropHighlights();

    if (mode === 'size') {
      hideSizeHud();
      if (moved) mark(before);
    } else if (moved) {
      mark(before);
    } else if (narrowOnClick) {
      setSelection([it.id]);
    }
    updatePanelCounts();
    persist();
  };

  board.addEventListener('pointermove', move);
  board.addEventListener('pointerup', up);
  board.addEventListener('pointercancel', up);
});

addEventListener('contextmenu', e => {
  if (e.target.closest?.('input:not([readonly]), textarea:not([readonly])')) return;
  e.preventDefault();
}, true);

board.addEventListener('dblclick', e => {
  // Double-click panel title to rename
  const pChrome = e.target.closest('.panel-chrome');
  if (pChrome && !e.target.closest('button')) {
    const inp = pChrome.querySelector('.panel-title-inp');
    if (inp) { inp.readOnly = false; inp.tabIndex = 0; inp.focus(); inp.select(); }
    return;
  }
  // Double-click connector line opens attached note editor
  const linkHit = e.target.closest?.('.link-hit');
  if (linkHit) {
    const idx = +linkHit.dataset.link;
    if (!Number.isNaN(idx) && S.links[idx]) {
      selIds.clear(); selPanelId = null; selLink = idx;
      syncSelectionUI(); drawLines();
      openLineNotePop(idx);
    }
    return;
  }
  // Double-click note card to edit
  const n = document.elementFromPoint(e.clientX, e.clientY)?.closest('.note');
  if (!n) return;
  const onTitle = !!e.target.closest('.note-head');
  enterEdit(n, onTitle);
});

board.addEventListener('wheel', e => {
  e.preventDefault();
  cancelAnimationFrame(glide);
  zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0014));
}, { passive: false });

function zoomAt(cx, cy, factor) {
  const z = Math.min(6, Math.max(0.1, cam.z * factor));
  const w = toWorld(cx, cy);
  cam = { z, x: cx - w.x * z, y: cy - w.y * z };
  view();
}

function resetZoom() {
  zoomAt(innerWidth / 2, innerHeight / 2, 1 / cam.z);
  say('Zoom 100%');
}

function fit() {
  const boxes = [
    ...S.items.map(i => ({ x: i.x, y: i.y, r: i.x + i.w, b: i.y + i.h })),
    ...S.panels.map(p => ({ x: p.x, y: p.y - 34, r: p.x + p.w, b: p.y + (p.collapsed ? 24 : p.h) }))
  ];
  if (!boxes.length) { cam = { x: 0, y: 0, z: 1 }; return view(); }
  const padL = $('help').hidden ? 48 : 200;
  const padR = $('panel').hidden ? 48 : 376;
  const padY = 64;
  const availW = Math.max(200, innerWidth - padL - padR);
  const availH = Math.max(200, innerHeight - padY * 2);
  const x = Math.min(...boxes.map(i => i.x));
  const y = Math.min(...boxes.map(i => i.y));
  const w = Math.max(...boxes.map(i => i.r)) - x;
  const h = Math.max(...boxes.map(i => i.b)) - y;
  const z = Math.min(1, availW / Math.max(1, w), availH / Math.max(1, h));
  cam = { z, x: padL + (availW - w * z) / 2 - x * z, y: padY + (availH - h * z) / 2 - y * z };
  view();
}

function add(item, at = toWorld(innerWidth / 2, innerHeight / 2)) {
  mark();
  const created = { id: uid(), x: Math.round(at.x - item.w / 2), y: Math.round(at.y - item.h / 2), ...item };
  S.items.push(created);
  selIds = new Set([created.id]);
  selLink = -1;
  selPanelId = null;
  render();
  persist();
  return created;
}

async function addImages(files, at) {
  let offset = 0;
  for (const file of [...files].filter(f => f.type.startsWith('image/'))) {
    try {
      const bmp = await createImageBitmap(file);
      const k = Math.min(1, 2048 / Math.max(bmp.width, bmp.height));
      let data;
      if (file.type === 'image/gif') {
        data = await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(file); });
      } else {
        const c = make('canvas', { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
        c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
        data = c.toDataURL('image/webp', 0.9);
      }
      const id = uid(), w = 312, p = at || toWorld(innerWidth / 2, innerHeight / 2);
      S.assets[id] = data;
      add({ type: 'image', asset: id, note: '', w, h: Math.round(w * bmp.height / bmp.width) }, { x: p.x + offset, y: p.y + offset });
      offset += 28;
    } catch { say(`Could not read ${file.name}`); }
  }
}

function download(name, text) {
  const a = make('a', { href: URL.createObjectURL(new Blob([text])), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* =====================================================================
   Themes, Grid Modes, Shortcuts Rail & Context Menu
   ===================================================================== */

function applyTheme() {
  if (!THEMES[S.theme]) S.theme = 'dark';
  document.documentElement.dataset.theme = S.theme;
  $('emptyBadge').innerHTML = emblemSvg(S.theme, 26);
  const brandIcon = $('help').querySelector('.rail-brand-ico');
  if (brandIcon) brandIcon.innerHTML = emblemSvg(S.theme, 15);
  $('help').querySelectorAll('.t-dot').forEach(b => b.classList.toggle('current', b.dataset.theme === S.theme));
  const colors = palette();
  world.querySelectorAll('.note').forEach(n => {
    const it = S.items.find(i => i.id === n.dataset.id);
    if (it) n.style.setProperty('--c', colors[(it.color || 0) % colors.length]);
  });
  renderPanels();
  if (panelMode) renderPanelBar();
}

function setTheme(t) {
  S.theme = t;
  applyTheme();
  say(`Theme: ${THEMES[t].name}`);
  persist();
}

function applyGrid() {
  if (!GRID_MODES.includes(S.grid)) S.grid = 'lines';
  board.dataset.grid = S.grid;
}

function cycleGrid() {
  S.grid = GRID_MODES[(GRID_MODES.indexOf(S.grid) + 1) % GRID_MODES.length];
  applyGrid();
  say(`Grid: ${S.grid === 'lines' ? 'Drafting lines' : S.grid === 'dots' ? 'Dot matrix' : 'Clean canvas'}`);
  persist();
}

function toggleLinkMode(force) {
  linkMode = force !== undefined ? force : !linkMode;
  if (linkMode) togglePanelMode(false);
  board.classList.toggle('link-mode', linkMode);
  if (!linkMode) pendingSrc = null;
  $('help').querySelector('[data-cmd="L"]')?.classList.toggle('active', linkMode);
  say(linkMode ? 'Link mode: drag or click two cards (arrows)' : 'Link mode off');
}

function togglePanelMode(force) {
  panelMode = force !== undefined ? force : !panelMode;
  if (panelMode && linkMode) toggleLinkMode(false);
  board.classList.toggle('panel-mode', panelMode);
  $('help').querySelector('[data-cmd="B"]')?.classList.toggle('active', panelMode);
  renderPanelBar();
  renderSelBar();
  renderLineBar();
  if (panelMode) say('Draw panel: click & drag on canvas');
}

function toggleHelp() {
  const hidden = !$('help').hidden;
  $('help').hidden = hidden;
  $('helpToggle').hidden = !hidden;
}

const GROUPS = [
  {
    label: 'Create',
    cmds: [
      ['N', 'New note', 'note', () => {
        const minX = ($('help').hidden ? 24 : 206) + 144;
        const maxX = innerWidth - ($('panel').hidden ? 24 : 374) - 144;
        const sx = Math.max(minX, Math.min(maxX, mouse.x));
        const sy = Math.max(120, Math.min(innerHeight - 120, mouse.y));
        const it = add({ type: 'note', title: '', text: '', color: 0, w: 288, h: 192 }, toWorld(sx, sy));
        const n = itemEl(it.id);
        if (n) {
          let focused = false;
          const focusNew = () => { if (!focused && document.contains(n)) { focused = true; enterEdit(n, true); } };
          addEventListener('keyup', focusNew, { once: true });
          setTimeout(focusNew, 120);
        }
      }],
      ['I', 'Add image', 'image', () => $('imgFile').click()],
      ['B', 'Draw panel', 'section', () => togglePanelMode()],
      ['L', 'Link arrow', 'link', () => toggleLinkMode()]
    ]
  },
  {
    label: 'Edit',
    cmds: [
      ['Enter', 'Edit note', 'edit', () => { const i = primarySelected(); if (i?.type === 'note') enterEdit(itemEl(i.id), false); }],
      ['C', 'Note color', 'color', () => cycleColor(selectedItems())],
      ['Ctrl+A', 'Select all', 'selectAll', () => {
        const hidden = hiddenItemIds();
        setSelection(S.items.filter(i => !hidden.has(i.id)).map(i => i.id));
      }],
      ['Ctrl+D', 'Duplicate', 'dup', duplicateSelected],
      ['[', 'Smaller', 'shrink', () => stepSize(selectedItems(), -1)],
      [']', 'Larger', 'grow', () => stepSize(selectedItems(), 1)],
      ['Del', 'Delete', 'del', removeSelected]
    ]
  },
  {
    label: 'Align',
    cmds: [
      ['', 'Align left',   'alignL',  () => alignSelected('left')],
      ['', 'Center horiz', 'alignCH', () => alignSelected('centerH')],
      ['', 'Align right',  'alignR',  () => alignSelected('right')],
      ['', 'Align top',    'alignT',  () => alignSelected('top')],
      ['', 'Middle vert',  'alignMV', () => alignSelected('middleV')],
      ['', 'Align bottom', 'alignB',  () => alignSelected('bottom')]
    ]
  },
  {
    label: 'Canvas',
    cmds: [
      ['F', 'Fit all', 'fit', fit],
      ['+', 'Zoom in', 'zoomIn', () => zoomAt(innerWidth / 2, innerHeight / 2, 1.25)],
      ['-', 'Zoom out', 'zoomOut', () => zoomAt(innerWidth / 2, innerHeight / 2, 0.8)],
      ['0', 'Reset zoom', 'reset', resetZoom],
      ['G', 'Grid style', 'grid', cycleGrid],
      ['T', 'Next theme', 'theme', () => setTheme(THEME_KEYS[(THEME_KEYS.indexOf(S.theme) + 1) % THEME_KEYS.length])]
    ]
  },
  {
    label: 'Board',
    cmds: [
      ['Ctrl+Z', 'Undo', 'undo', () => step(undo, redo)],
      ['Ctrl+Y', 'Redo', 'redo', () => step(redo, undo)],
      ['P', 'Tracker', 'panel', () => $('panel').hidden = !$('panel').hidden],
      ['E', 'Export', 'export', () => download('pureref-board.json', JSON.stringify(S))],
      ['O', 'Import', 'import', () => $('jsonFile').click()],
      ['H', 'Hide keys', 'hide', toggleHelp]
    ]
  }
];

const ALL_CMDS = GROUPS.flatMap(g => g.cmds);

const railBtn = (key, label, ico, fn) => {
  const b = make('button', { type: 'button', onclick: () => { $('menu').hidden = true; fn(); } });
  if (key) b.dataset.cmd = key;
  const left = make('span', { className: 'act-left' });
  left.innerHTML = iconSvg(ico, 13);
  left.append(make('span', { textContent: label }));
  b.append(left);
  if (key) b.append(make('kbd', { textContent: key }));
  return b;
};

function buildHelpRail() {
  const help = $('help');
  const head = make('div', { className: 'rail-head' });
  const brand = make('span', { className: 'rail-brand' });
  brand.append(make('span', { className: 'rail-brand-ico', innerHTML: emblemSvg(S.theme, 15) }), make('span', { textContent: 'PureRef' }));
  head.append(brand);

  const kids = [head];
  for (const g of GROUPS) {
    kids.push(make('p', { className: 'rail-label', textContent: g.label }));
    if (g.label === 'Align') {
      const row = make('div', { className: 'rail-align-row' });
      for (const [, label, ico, fn] of g.cmds) {
        const b = make('button', { type: 'button', title: label, innerHTML: iconSvg(ico, 13), onclick: () => { $('menu').hidden = true; fn(); } });
        row.append(b);
      }
      kids.push(row);
    } else {
      kids.push(...g.cmds.map(c => railBtn(...c)));
    }
  }

  kids.push(make('p', { className: 'rail-label', textContent: 'Themes (1–7)' }));
  const swatches = make('div', { className: 'theme-swatches' });
  THEME_KEYS.forEach((k, idx) => {
    const t = THEMES[k];
    const dot = make('button', { type: 'button', className: 't-dot', title: `${t.name} (${idx + 1})` });
    dot.dataset.theme = k;
    dot.style.setProperty('--dot-bg', t.dot);
    dot.style.background = `linear-gradient(135deg, ${t.bg} 35%, ${t.dot} 100%)`;
    dot.onclick = () => setTheme(k);
    swatches.append(dot);
  });
  kids.push(swatches);

  const hints = make('div', { className: 'rail-hints' });
  [
    'Drag empty', 'Box select',
    'Shift+click', 'Multi-select',
    'Alt+drag', 'Quick arrow',
    'B', 'Draw panel',
    'R-drag', 'Pan board',
    'Wheel', 'Zoom'
  ].forEach(txt => hints.append(make('span', { textContent: txt })));
  kids.push(hints);

  help.replaceChildren(...kids);
}

function openMenu(x, y, targetItem, targetPanel, targetLinkIdx = -1) {
  const m = $('menu');
  mouse = { x, y };
  const parts = [];

  if (targetLinkIdx >= 0 && S.links[targetLinkIdx]) {
    const l = S.links[targetLinkIdx];
    selIds.clear(); selPanelId = null; selLink = targetLinkIdx;
    syncSelectionUI(); drawLines();
    parts.push(make('div', { className: 'menu-head', textContent: 'Line actions' }));
    const dirRow = make('div', { className: 'menu-row' });
    ARROW_DIRS.forEach(d => {
      const chip = make('button', { type: 'button', className: 'menu-chip', textContent: d.label, title: d.title });
      chip.onclick = () => { mark(); l.dir = d.id; drawLines(); renderLineBar(); persist(); m.hidden = true; };
      dirRow.append(chip);
    });
    parts.push(dirRow);
    const noteB = make('button', { type: 'button', onclick: () => { m.hidden = true; openLineNotePop(targetLinkIdx); } });
    noteB.append(make('span', { textContent: l.note ? 'Edit line note' : 'Add note to line' }));
    const delB = make('button', { type: 'button', onclick: () => { m.hidden = true; removeLink(targetLinkIdx); } });
    delB.append(make('span', { textContent: 'Delete line' }), make('kbd', { textContent: 'Del' }));
    parts.push(noteB, delB, make('hr'));
  } else if (targetPanel) {
    selIds.clear(); selLink = -1; selPanelId = targetPanel.id;
    syncSelectionUI();
    parts.push(make('div', { className: 'menu-head', textContent: `Panel: ${targetPanel.title}` }));
    const noteB = make('button', { type: 'button', onclick: () => {
      m.hidden = true;
      editingPanelNoteId = targetPanel.id;
      renderPanels();
      setTimeout(() => panelEl(targetPanel.id)?.querySelector('.panel-note-input')?.focus(), 0);
    }});
    noteB.append(make('span', { textContent: targetPanel.note ? 'Edit panel note' : 'Add note to panel' }));
    const delOnly = make('button', { type: 'button', onclick: () => { m.hidden = true; removePanel(targetPanel.id, false); } });
    delOnly.append(make('span', { textContent: 'Remove panel (keep items)' }));
    const delAll = make('button', { type: 'button', onclick: () => { m.hidden = true; removePanel(targetPanel.id, true); } });
    delAll.append(make('span', { textContent: 'Delete panel + items' }));
    parts.push(noteB, delOnly, delAll, make('hr'));
  } else if (targetItem) {
    if (!selIds.has(targetItem.id)) setSelection([targetItem.id]);
    parts.push(make('div', { className: 'menu-head', textContent: selIds.size > 1 ? `${selIds.size} items selected` : (targetItem.type === 'note' ? 'Note actions' : 'Image actions') }));
    if (targetItem.type === 'note') {
      const colRow = make('div', { className: 'menu-row' });
      palette().forEach((c, idx) => {
        const dot = make('button', { type: 'button', className: 'menu-dot', title: `Color ${idx + 1}` });
        dot.style.setProperty('--dot-bg', c);
        dot.style.background = c;
        dot.onclick = () => {
          mark();
          for (const it of selectedItems()) {
            if (it.type !== 'note') continue;
            it.color = idx;
            const n = itemEl(it.id);
            if (n) n.style.setProperty('--c', c);
          }
          persist(); m.hidden = true;
        };
        colRow.append(dot);
      });
      parts.push(colRow);
    }
    const sizeRow = make('div', { className: 'menu-row' });
    ['S', 'M', 'L', 'XL'].forEach((lbl, i) => {
      const chip = make('button', { type: 'button', className: 'menu-chip', textContent: lbl });
      chip.onclick = () => { applyPresetSize(targetItem, i + 1); m.hidden = true; };
      sizeRow.append(chip);
    });
    parts.push(sizeRow);

    if (targetItem.type === 'image') {
      const attB = make('button', { type: 'button', onclick: () => {
        m.hidden = true;
        editingImgNoteId = targetItem.id;
        render();
        setTimeout(() => itemEl(targetItem.id)?.querySelector('.img-note-input')?.focus(), 0);
      }});
      attB.append(make('span', { textContent: targetItem.note ? 'Edit attached note' : 'Attach note to image' }));
      parts.push(attB);
    }
    const linkNoteB = make('button', { type: 'button', onclick: () => { m.hidden = true; spawnLinkedNoteFor(targetItem); } });
    linkNoteB.append(make('span', { textContent: 'Add linked sticky note' }));
    const connB = make('button', { type: 'button', onclick: () => {
      m.hidden = true;
      toggleLinkMode(true);
      pendingSrc = { id: targetItem.id, k: 'r2' };
      say('Click target card to connect arrow');
    }});
    connB.append(make('span', { textContent: 'Connect arrow from here' }));
    const wrapB = make('button', { type: 'button', onclick: () => { m.hidden = true; wrapSelectionInPanel(); } });
    wrapB.append(make('span', { textContent: 'Wrap in section panel' }));
    parts.push(linkNoteB, connB, wrapB, make('hr'));

    if (selIds.size >= 2) {
      parts.push(make('div', { className: 'menu-head', textContent: 'Align' }));
      const aRow1 = make('div', { className: 'menu-row' });
      [['Left', 'left'], ['Center H', 'centerH'], ['Right', 'right']].forEach(([lbl, k]) => {
        const chip = make('button', { type: 'button', className: 'menu-chip', textContent: lbl });
        chip.onclick = () => { alignSelected(k); m.hidden = true; };
        aRow1.append(chip);
      });
      const aRow2 = make('div', { className: 'menu-row' });
      [['Top', 'top'], ['Middle V', 'middleV'], ['Bottom', 'bottom']].forEach(([lbl, k]) => {
        const chip = make('button', { type: 'button', className: 'menu-chip', textContent: lbl });
        chip.onclick = () => { alignSelected(k); m.hidden = true; };
        aRow2.append(chip);
      });
      parts.push(aRow1, aRow2, make('hr'));
    }
  }

  parts.push(...ALL_CMDS.filter(c => c[0]).map(([k, l, , fn]) => {
    const b = make('button', { type: 'button', onclick: () => { m.hidden = true; fn(); } });
    b.append(make('span', { textContent: l }), make('kbd', { textContent: k }));
    return b;
  }));

  parts.push(make('hr'), make('div', { className: 'menu-head', textContent: 'Themes' }));
  THEME_KEYS.forEach((k, idx) => {
    const t = THEMES[k];
    const b = make('button', { type: 'button', onclick: () => { m.hidden = true; setTheme(k); } });
    const left = make('span', { style: 'display:flex;align-items:center;gap:7px' });
    const dot = make('span', { style: `width:10px;height:10px;border-radius:50%;background:${t.dot};display:inline-block` });
    left.append(dot, make('span', { textContent: t.name }));
    b.append(left, make('kbd', { textContent: String(idx + 1) }));
    parts.push(b);
  });

  m.replaceChildren(...parts);
  m.hidden = false;
  m.style.left = Math.max(8, Math.min(x, innerWidth - m.offsetWidth - 8)) + 'px';
  m.style.top = Math.max(8, Math.min(y, innerHeight - m.offsetHeight - 8)) + 'px';
}

/* =====================================================================
   Global Event Bindings
   ===================================================================== */

$('helpToggle').onclick = toggleHelp;
$('zoomHud').onclick = resetZoom;
$('emptyNote').onclick = () => {
  const it = add({ type: 'note', title: '', text: '', color: 0, w: 288, h: 192 }, toWorld(innerWidth / 2, innerHeight / 2));
  const n = itemEl(it.id);
  if (n) enterEdit(n, true);
};
$('emptyImg').onclick = () => $('imgFile').click();
$('emptyPanel').onclick = () => togglePanelMode(true);
$('closePanel').onclick = () => $('panel').hidden = true;

$('lineNoteClose').onclick = closeLineNotePop;
$('lineNoteSave').onclick = saveLineNote;
$('lineNoteClear').onclick = () => { lineNoteInput.value = ''; saveLineNote(); };
lineNoteInput.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); saveLineNote(); }
  if (e.key === 'Escape') { e.preventDefault(); closeLineNotePop(); }
});

addEventListener('pointermove', e => {
  if (e.target.closest?.('#board')) mouse = { x: e.clientX, y: e.clientY };
});

$('imgFile').onchange = e => { addImages(e.target.files); e.target.value = ''; };
$('jsonFile').onchange = async e => {
  try {
    const data = JSON.parse(await e.target.files[0].text());
    if (!valid(data)) throw 0;
    download('pureref-before-import.json', JSON.stringify(S));
    S = { ...blank(), ...data };
    if (!Array.isArray(S.panels)) S.panels = [];
    undo.length = redo.length = 0;
    clearSelection();
    applyTheme(); applyGrid(); render(); renderTracker(); fit(); persist();
  } catch { say('That file is not a PureRef Advanced export.'); }
  e.target.value = '';
};

addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); addImages(e.dataTransfer.files, toWorld(e.clientX, e.clientY)); });
addEventListener('paste', e => addImages(e.clipboardData.files));

addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    $('menu').hidden = true;
    closeLineNotePop();
    if (linkMode) toggleLinkMode(false);
    if (panelMode) togglePanelMode(false);
    exitAllEdit();
    return;
  }
  if (e.target.matches?.('input:not([readonly]),textarea:not([readonly]),select') || e.altKey) return;

  if (!e.ctrlKey && !e.metaKey && /^[1-7]$/.test(e.key)) {
    const tk = THEME_KEYS[+e.key - 1];
    if (tk) { e.preventDefault(); setTheme(tk); }
    return;
  }

  let k = e.key;
  if (k === 'Delete' || k === 'Backspace') k = 'Del';
  else if (k === '=') k = '+';
  else if (k === '_') k = '-';
  else if (k.length === 1) k = k.toUpperCase();

  if ((e.ctrlKey || e.metaKey) && e.shiftKey && k === 'Z') {
    e.preventDefault(); step(redo, undo); return;
  }

  const combo = (e.ctrlKey || e.metaKey ? 'Ctrl+' : '') + k;
  const cmd = ALL_CMDS.find(c => c[0] && c[0] === combo);
  if (cmd) { e.preventDefault(); cmd[3](); }
});

/* =====================================================================
   Google Sign-In & Cloud Autosave Wiring
   ===================================================================== */

function renderAuthUI(user) {
  const signInBtn = $('signInBtn');
  const userBtn = $('userBtn');
  const avatar = $('userAvatar');
  const initial = $('userInitial');
  const menuName = $('authMenuName');
  const menuEmail = $('authMenuEmail');
  if (!signInBtn || !userBtn) return;

  if (!user) {
    signInBtn.hidden = false;
    userBtn.hidden = true;
    $('authMenu').hidden = true;
    setSyncState('local', 'Local', 'Autosaving locally in this browser (sign in to sync to Firebase)');
    return;
  }

  signInBtn.hidden = true;
  userBtn.hidden = false;
  const displayName = user.displayName || user.email || 'Account';
  menuName.textContent = displayName;
  menuEmail.textContent = user.email || '';
  initial.textContent = (displayName[0] || '?').toUpperCase();
  if (user.photoURL) {
    avatar.src = user.photoURL;
    avatar.hidden = false;
    initial.hidden = true;
    avatar.onerror = () => { avatar.hidden = true; initial.hidden = false; };
  } else {
    avatar.hidden = true;
    initial.hidden = false;
  }
}

$('signInBtn')?.addEventListener('click', async () => {
  try {
    setSyncState('saving', 'Signing in…', 'Opening Google Sign-In');
    await signInWithGoogle();
  } catch (err) {
    const code = err?.code || '';
    const needBrowser = code === 'auth/popup-blocked' || code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request' || code === 'auth/unauthorized-domain';
    const text = friendlyFirebaseError(err);
    setSyncState('local', 'Local', text);
    showAuthBanner(text, needBrowser);
  }
});

$('userBtn')?.addEventListener('click', e => {
  e.stopPropagation();
  const m = $('authMenu');
  if (m) m.hidden = !m.hidden;
});

$('syncNowBtn')?.addEventListener('click', async () => {
  $('authMenu').hidden = true;
  await flushCloudSave(true);
});

$('signOutBtn')?.addEventListener('click', async () => {
  $('authMenu').hidden = true;
  clearTimeout(cloudTimer);
  try {
    await signOutUser();
    currentUser = null;
    lastCloudSavedAt = 0;
    hideAuthBanner();
    renderAuthUI(null);
    say('Signed out · local copy kept');
  } catch (err) {
    say(friendlyFirebaseError(err));
  }
});

$('authBannerClose')?.addEventListener('click', hideAuthBanner);

addEventListener('pointerdown', e => {
  const m = $('authMenu');
  if (m && !m.hidden && !e.target.closest('#authMenu') && !e.target.closest('#userBtn')) {
    m.hidden = true;
  }
});

addEventListener('online', () => {
  if (currentUser) flushCloudSave(false);
});
addEventListener('offline', () => {
  if (currentUser) setSyncState('offline', 'Offline', 'Offline — changes are saved locally');
});

/* =====================================================================
   Boot
   ===================================================================== */

let canSave = true;
try { const d = await load(); if (valid(d)) S = { ...blank(), ...d }; }
catch { canSave = false; }
if (!Array.isArray(S.panels)) S.panels = [];

buildHelpRail();
applyTheme();
applyGrid();
render();
fit();
initTracker(() => S, persist, download, say);
renderAuthUI(null);
if (!canSave) say('Browser storage is unavailable. Export to keep your work.');
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');

// Lazy-connect Firebase Auth & Firestore without delaying offline boot
watchAuth(async user => {
  currentUser = user || null;
  renderAuthUI(currentUser);
  if (!currentUser) return;

  setSyncState('saving', 'Syncing…', `Syncing with planner-eb249 as ${currentUser.email || ''}`);
  try {
    const res = await syncOnSignIn(currentUser.uid, S);
    if (res.action === 'pulled' && valid(res.data)) {
      S = { ...blank(), ...res.data };
      if (!Array.isArray(S.panels)) S.panels = [];
      undo.length = redo.length = 0;
      clearSelection();
      applyTheme(); applyGrid(); render(); renderTracker(); fit();
      await save(S).catch(() => {});
      lastCloudSavedAt = S.updatedAt || Date.now();
      say('Loaded board from Firebase');
    } else if (res.action === 'pushed') {
      lastCloudSavedAt = res.data.updatedAt || Date.now();
      say('Board synced to Firebase');
    } else {
      lastCloudSavedAt = S.updatedAt || Date.now();
    }
    setSyncState('saved', 'Saved', `Cloud autosave active (${currentUser.email || 'signed in'})`);
    hideAuthBanner();
  } catch (err) {
    const text = friendlyFirebaseError(err);
    setSyncState(navigator.onLine ? 'error' : 'offline', navigator.onLine ? 'Sync error' : 'Offline', text);
    showAuthBanner(text, false);
  }
}).catch(() => {
  // Offline or CDN unreachable — keep local IndexedDB mode silently
  setSyncState('local', 'Local', 'Offline mode — autosaving locally in browser');
});
