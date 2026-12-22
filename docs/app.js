import { load, save } from './store.js';
import { initTracker, renderTracker } from './tracker.js';

const $ = id => document.getElementById(id);
const board = $('board'), world = $('world'), lines = $('lines');
const SVG_NS = 'http://www.w3.org/2000/svg';

const G = 24;
const SIDES = { t: [0, -1], r: [1, 0], b: [0, 1], l: [-1, 0] };
const KEYS = [...'trbl'].flatMap(s => [0, 1, 2, 3, 4].map(i => s + i));

// Discrete size steps so resizing snaps deliberately to the next size notch
const NOTE_W = [192, 240, 288, 336, 384, 480, 576, 672, 768];
const NOTE_H = [144, 192, 240, 288, 336, 432, 528, 624];
const IMG_W  = [144, 192, 240, 312, 384, 480, 576, 720, 864, 1056];
const SIZE_LABELS = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL', '6XL'];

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
  note:   '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  image:  '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.7"/><path d="m21 16-5-5L5 21"/>',
  link:   '<path d="M10 13a5 5 0 0 0 7.1 0l2.8-2.8a5 5 0 0 0-7.1-7.1L11.2 4.7"/><path d="M14 11a5 5 0 0 0-7.1 0l-2.8 2.8a5 5 0 0 0 7.1 7.1l1.6-1.6"/>',
  edit:   '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  color:  '<circle cx="12" cy="12" r="9"/><circle cx="9" cy="9" r="1.3" fill="currentColor" stroke="none"/><circle cx="15" cy="9.5" r="1.3" fill="currentColor" stroke="none"/><circle cx="10" cy="15" r="1.3" fill="currentColor" stroke="none"/>',
  dup:    '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  shrink: '<path d="M5 12h14"/>',
  grow:   '<path d="M12 5v14M5 12h14"/>',
  del:    '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>',
  undo:   '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/>',
  redo:   '<path d="M21 7v6h-6"/><path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3l3 2.7"/>',
  fit:    '<path d="M3 8V5a2 2 0 0 1 2-2h3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M21 16v3a2 2 0 0 1-2 2h-3"/>',
  zoomIn: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3M11 8v6M8 11h6"/>',
  zoomOut:'<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3M8 11h6"/>',
  reset:  '<circle cx="12" cy="12" r="9"/><path d="M12 8v4l2.5 2.5"/>',
  grid:   '<path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>',
  theme:  '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  panel:  '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M15 3v18"/>',
  export: '<path d="M12 3v12M7 10l5 5 5-5M5 20h14"/>',
  import: '<path d="M12 15V3M7 8l5-5 5 5M5 20h14"/>',
  hide:   '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  grip:   '<circle cx="8" cy="6" r="1.3" fill="currentColor" stroke="none"/><circle cx="14" cy="6" r="1.3" fill="currentColor" stroke="none"/><circle cx="8" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="14" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="8" cy="18" r="1.3" fill="currentColor" stroke="none"/><circle cx="14" cy="18" r="1.3" fill="currentColor" stroke="none"/>'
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
let linkMode = false, pendingSrc = null; // For click-to-connect mode (L)
let S = blank(), cam = { x: 0, y: 0, z: 1 }, sel = null;
const undo = [], redo = [];

function blank() {
  return { version: 2, items: [], links: [], assets: {}, tasks: [], logs: [], reminders: [], theme: 'dark', grid: 'lines' };
}
const valid = d => d && ['items', 'links', 'tasks', 'logs', 'reminders'].every(k => Array.isArray(d[k]));
const uid = () => crypto.randomUUID();
const palette = () => (THEMES[S.theme] || THEMES.dark).colors;

const persist = () => {
  clearTimeout(timer);
  timer = setTimeout(() => save(S).catch(() => say('Save failed. Export a backup.')), 280);
};
const say = t => {
  const el = $('status');
  el.textContent = t;
  clearTimeout(toastTimer);
  if (t) toastTimer = setTimeout(() => { if (el.textContent === t) el.textContent = ''; }, 2400);
};

const snap = () => JSON.stringify({ items: S.items, links: S.links });
const mark = (s = snap()) => { undo.push(s); if (undo.length > 100) undo.shift(); redo.length = 0; };
const step = (from, to) => {
  if (!from.length) return;
  to.push(snap());
  Object.assign(S, JSON.parse(from.pop()));
  if (sel && !S.items.some(i => i.id === sel)) sel = null;
  pendingSrc = null;
  render();
  persist();
};

/* =====================================================================
   Camera & Multi-Tier Grid Sync
   ===================================================================== */

function view() {
  world.style.transform = `translate(${cam.x}px,${cam.y}px) scale(${cam.z})`;
  const s = G * cam.z;
  const sMaj = s * 4;
  // Smoothly fade minor grid as user zooms out instead of jumping abruptly
  const minorAlpha = Math.max(0, Math.min(1, (s - 9) / 14));
  board.style.setProperty('--x', cam.x + 'px');
  board.style.setProperty('--y', cam.y + 'px');
  board.style.setProperty('--s', s + 'px');
  board.style.setProperty('--s-maj', sMaj + 'px');
  board.style.setProperty('--grid-minor', minorAlpha < 0.05 ? 'transparent' : `color-mix(in srgb, var(--grid) ${Math.round(minorAlpha * 100)}%, transparent)`);
  board.style.setProperty('--grid-minor-dot', minorAlpha < 0.05 ? 'transparent' : `color-mix(in srgb, var(--grid) ${Math.round(minorAlpha * 100)}%, transparent)`);
  $('zoomHud').textContent = Math.round(cam.z * 100) + '%';
}

const toWorld = (x, y) => ({ x: (x - cam.x) / cam.z, y: (y - cam.y) / cam.z });
const toScreen = (wx, wy) => ({ x: wx * cam.z + cam.x, y: wy * cam.z + cam.y });
const itemEl = id => world.querySelector(`[data-id="${CSS.escape(id)}"]`);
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
   Discrete Size Snapping Helpers
   ===================================================================== */

function snapToSteps(target, steps, origin) {
  let best = steps[0];
  if (target >= origin) {
    // Moving larger: pick the nearest step >= origin that the cursor reaches (stick to next size)
    for (let i = 0; i < steps.length; i++) {
      const prev = steps[Math.max(0, i - 1)];
      const threshold = prev + Math.min(18, (steps[i] - prev) * 0.28);
      if (target >= threshold) best = steps[i];
    }
  } else {
    // Moving smaller: step down cleanly when pulled past a small threshold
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

function stepSize(it, dir) {
  if (it.type === 'note') {
    const wi = Math.max(0, NOTE_W.indexOf(nearestStep(it.w, NOTE_W)));
    const hi = Math.max(0, NOTE_H.indexOf(nearestStep(it.h, NOTE_H)));
    const nw = NOTE_W[Math.max(0, Math.min(NOTE_W.length - 1, wi + dir))];
    const nh = NOTE_H[Math.max(0, Math.min(NOTE_H.length - 1, hi + dir))];
    mark();
    it.w = nw; it.h = nh;
  } else {
    const wi = Math.max(0, IMG_W.indexOf(nearestStep(it.w, IMG_W)));
    const nw = IMG_W[Math.max(0, Math.min(IMG_W.length - 1, wi + dir))];
    mark();
    const ratio = it.h / it.w;
    it.w = nw; it.h = Math.round(nw * ratio);
  }
  const n = itemEl(it.id);
  if (n) place(n, it);
  drawLines();
  showSizeHud(it);
  setTimeout(hideSizeHud, 850);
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
   20-Point Connector Anchor Math (5 points × 4 sides)
   ===================================================================== */

const anchor = (it, k) => {
  const s = k[0];
  const idx = Math.max(0, Math.min(4, +k[1] || 2));
  const f = (idx + 1) / 6;
  return {
    x: it.x + it.w * (s === 'l' ? 0 : s === 'r' ? 1 : f),
    y: it.y + it.h * (s === 't' ? 0 : s === 'b' ? 1 : f),
    n: SIDES[s],
    s
  };
};

// World-coordinate nearest anchor lookup (never broken by SVG paths or borders)
function findSnapTarget(wx, wy, excludeItemId, excludeKey) {
  let best = null;
  const maxDist = Math.max(38, 44 / cam.z);

  for (let i = S.items.length - 1; i >= 0; i--) {
    const it = S.items[i];
    const inside = wx >= it.x && wx <= it.x + it.w && wy >= it.y && wy <= it.y + it.h;
    for (const k of KEYS) {
      if (it.id === excludeItemId && k === excludeKey) continue;
      const a = anchor(it, k);
      const dist = Math.hypot(a.x - wx, a.y - wy);
      // Prioritize direct proximity or nearest dot when cursor is inside the target card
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

function clearSnapHighlights() {
  world.querySelectorAll('.pt.snap-target').forEach(d => d.classList.remove('snap-target'));
}

function highlightSnap(snapInfo) {
  clearSnapHighlights();
  if (!snapInfo) return;
  const dot = world.querySelector(`[data-id="${CSS.escape(snapInfo.item.id)}"] .pt[data-k="${snapInfo.key}"]`);
  if (dot) dot.classList.add('snap-target');
}

function curve(a, b) {
  const dist = Math.hypot(b.x - a.x, b.y - a.y);
  const bn = b.n || [0, 0];
  let d = Math.max(36, Math.min(180, dist * 0.42));
  // Ensure same-side / very close connectors bow cleanly outward instead of collapsing
  if (a.s && b.s && a.s === b.s && dist < 140) d = Math.max(54, d);
  const c1x = a.x + a.n[0] * d, c1y = a.y + a.n[1] * d;
  const c2x = b.x + bn[0] * d,  c2y = b.y + bn[1] * d;
  const mid = {
    x: 0.125 * a.x + 0.375 * c1x + 0.375 * c2x + 0.125 * b.x,
    y: 0.125 * a.y + 0.375 * c1y + 0.375 * c2y + 0.125 * b.y
  };
  return { d: `M${a.x} ${a.y}C${c1x} ${c1y} ${c2x} ${c2y} ${b.x} ${b.y}`, mid };
}

function drawLines(temp, skipIdx = -1) {
  const byId = new Map(S.items.map(i => [i.id, i]));
  const out = [];

  S.links.forEach((l, idx) => {
    if (idx === skipIdx) return;
    const itA = byId.get(l.a), itB = byId.get(l.b);
    if (!itA || !itB) return;
    const a = anchor(itA, l.p || 'r2');
    const b = anchor(itB, l.q || 'l2');
    const { d, mid } = curve(a, b);

    const g = svgEl('g', { class: 'link-group', 'data-link': idx });
    g.append(
      svgEl('path', { d, class: 'link-hit', 'data-link': idx }),
      svgEl('path', { d, class: 'link-vis' }),
      svgEl('circle', { cx: a.x, cy: a.y, r: 4, class: 'link-cap' }),
      svgEl('circle', { cx: b.x, cy: b.y, r: 4, class: 'link-cap' }),
      svgEl('circle', { cx: a.x, cy: a.y, r: 10, class: 'link-end', 'data-link': idx, 'data-end': 'a' }),
      svgEl('circle', { cx: b.x, cy: b.y, r: 10, class: 'link-end', 'data-link': idx, 'data-end': 'b' })
    );
    const del = svgEl('g', { class: 'link-del', transform: `translate(${mid.x},${mid.y})`, 'data-link': idx });
    del.append(svgEl('circle', { r: 9 }), Object.assign(svgEl('text'), { textContent: '×' }));
    g.append(del);
    out.push(g);
  });

  if (temp) {
    const { d } = curve(temp.from, temp.to);
    out.push(svgEl('path', { d, class: 'link-vis temp' }));
    out.push(svgEl('circle', { cx: temp.from.x, cy: temp.from.y, r: 4.5, class: 'link-cap' }));
    if (temp.snapped) {
      out.push(svgEl('circle', { cx: temp.to.x, cy: temp.to.y, r: 5, class: 'link-cap' }));
    }
  }
  lines.replaceChildren(...out);
}

/* =====================================================================
   Render Items (Mathematically Matched Corners & Sturdy Notes)
   ===================================================================== */

const wordCount = txt => {
  const w = (txt || '').trim();
  return w ? `${w.split(/\s+/).length}w` : 'empty';
};

function render() {
  // Upgrade legacy array links cleanly
  S.links = S.links.map(l => Array.isArray(l) ? { a: l[0], p: 'r2', b: l[1], q: 'l2' } : l);
  world.querySelectorAll('.item').forEach(n => n.remove());

  const colors = palette();
  for (const it of S.items) {
    const n = make('div', { className: `item ${it.type}${it.id === sel ? ' sel' : ''}` });
    n.dataset.id = it.id;

    const inner = make('div', { className: 'item-inner' });

    if (it.type === 'image') {
      const src = String(S.assets[it.asset] || '');
      inner.append(make('img', { src: src.startsWith('data:image/') ? src : '', alt: 'Reference image', draggable: false }));
      const tools = make('div', { className: 'img-tools' });
      const dupBtn = make('button', { type: 'button', className: 'note-act', title: 'Duplicate (Ctrl+D)', innerHTML: iconSvg('dup', 12) });
      dupBtn.onclick = e => { e.stopPropagation(); duplicateItem(it); };
      const delBtn = make('button', { type: 'button', className: 'note-act del', title: 'Delete (Del)', innerHTML: '×' });
      delBtn.onclick = e => { e.stopPropagation(); remove(it.id); };
      tools.append(dupBtn, delBtn);
      inner.append(tools);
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
    }

    n.append(inner);

    // 20 anchor dots placed on outer .item so positions align strictly with the border edge
    for (const k of KEYS) {
      const dot = make('i', { className: 'pt', title: 'Drag or click to connect' });
      dot.dataset.k = k;
      if (pendingSrc && pendingSrc.id === it.id && pendingSrc.k === k) dot.classList.add('pending-src');
      const f = ((+k[1] + 1) / 6 * 100) + '%';
      Object.assign(dot.style, {
        left: k[0] === 'l' ? '0' : k[0] === 'r' ? '100%' : f,
        top:  k[0] === 't' ? '0' : k[0] === 'b' ? '100%' : f
      });
      n.append(dot);
    }

    // Concentric resize corner handle
    n.append(make('i', { className: 'size', title: 'Drag to snap size ([ / ])' }));
    place(n, it);
    world.append(n);
  }

  $('empty').hidden = S.items.length > 0;
  drawLines();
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
  world.querySelectorAll('.sel').forEach(x => x.classList.remove('sel'));
  n.classList.add('sel', 'edit');
  n.querySelectorAll('.note-title, .note-text').forEach(f => {
    f.readOnly = false;
    f.tabIndex = 0;
  });
  sel = n.dataset.id;
  const target = n.querySelector(focusTitle ? '.note-title' : '.note-text');
  target?.focus();
}

function cycleColor(it) {
  if (!it || it.type !== 'note') return;
  mark();
  const colors = palette();
  it.color = ((it.color || 0) + 1) % colors.length;
  const n = itemEl(it.id);
  if (n) n.style.setProperty('--c', colors[it.color]);
  persist();
}

function duplicateItem(it) {
  if (!it) return;
  const copy = { ...it, id: uid() };
  add(copy, { x: it.x + it.w / 2 + G, y: it.y + it.h / 2 + G });
}

function remove(id) {
  mark();
  S.items = S.items.filter(i => i.id !== id);
  S.links = S.links.filter(l => l.a !== id && l.b !== id);
  if (sel === id) sel = null;
  if (pendingSrc?.id === id) pendingSrc = null;
  render();
  persist();
}

/* =====================================================================
   Pointer Interactions (Move, Pan, 20-Point Link, Re-attach, Snap Resize)
   ===================================================================== */

board.addEventListener('pointerdown', e => {
  cancelAnimationFrame(glide);
  $('menu').hidden = true;

  if (e.target.closest('button') || e.target.closest('.edit input,.edit textarea')) return;

  // Click on existing link endpoint handle -> detach & re-attach that end freely
  if (e.button === 0 && e.target.classList?.contains('link-end')) {
    e.preventDefault();
    const linkIdx = +e.target.dataset.link;
    const end = e.target.dataset.end; // 'a' or 'b'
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
      snappedTarget = findSnapTarget(w.x, w.y, fixedId, fixedKey);
      highlightSnap(snappedTarget);
      const fromPt = anchor(fixedIt, fixedKey);
      const toPt = snappedTarget ? snappedTarget.pos : { x: w.x, y: w.y, n: [0, 0] };
      drawLines({ from: fromPt, to: toPt, snapped: !!snappedTarget }, linkIdx);
    };
    const up = () => {
      board.removeEventListener('pointermove', move);
      board.removeEventListener('pointerup', up);
      board.removeEventListener('pointercancel', up);
      board.classList.remove('linking');
      clearSnapHighlights();
      if (snappedTarget) {
        mark(before);
        if (end === 'a') { link.a = snappedTarget.item.id; link.p = snappedTarget.key; }
        else { link.b = snappedTarget.item.id; link.q = snappedTarget.key; }
        say(`Line snapped (${snappedTarget.key.toUpperCase()})`);
      }
      drawLines();
      persist();
    };
    board.addEventListener('pointermove', move);
    board.addEventListener('pointerup', up);
    board.addEventListener('pointercancel', up);
    return;
  }

  // Click on link line or its hover delete badge -> remove link (undoable)
  const linkTarget = e.target.closest?.('[data-link]');
  if (e.button === 0 && linkTarget && !e.target.classList?.contains('link-end')) {
    const idx = +linkTarget.dataset.link;
    if (!Number.isNaN(idx) && S.links[idx]) {
      mark();
      S.links.splice(idx, 1);
      drawLines();
      persist();
      say('Line removed · Ctrl+Z to undo');
      return;
    }
  }

  const node = e.target.closest('.item');
  const it = node && S.items.find(i => i.id === node.dataset.id);

  // Click-to-connect mode (L)
  if (linkMode && e.button === 0 && e.target.classList.contains('pt') && it) {
    e.preventDefault();
    const k = e.target.dataset.k;
    if (!pendingSrc) {
      pendingSrc = { id: it.id, k };
      e.target.classList.add('pending-src');
      say(`Pick target dot (${k.toUpperCase()} selected)`);
    } else if (pendingSrc.id === it.id && pendingSrc.k === k) {
      pendingSrc = null;
      world.querySelectorAll('.pending-src').forEach(x => x.classList.remove('pending-src'));
    } else {
      mark();
      S.links.push({ a: pendingSrc.id, p: pendingSrc.k, b: it.id, q: k });
      pendingSrc = null;
      world.querySelectorAll('.pending-src').forEach(x => x.classList.remove('pending-src'));
      drawLines();
      persist();
      say('Connected!');
    }
    return;
  }

  if (e.button !== 1) {
    exitAllEdit();
    world.querySelectorAll('.sel').forEach(n => n.classList.remove('sel'));
    node?.classList.add('sel');
    sel = it?.id ?? null;
  }

  const mode = e.button === 2 || e.button === 1 ? 'pan'
    : e.button !== 0 || !it ? null
    : e.target.classList.contains('pt') ? 'link'
    : e.target.classList.contains('size') ? 'size'
    : 'move';
  if (!mode) return;

  e.preventDefault();
  board.setPointerCapture(e.pointerId);
  board.classList.toggle('linking', mode === 'link');
  if (mode === 'size') node.classList.add('resizing');

  const from = e.target.dataset.k;
  const before = snap(), o = it && { ...it };
  let px = e.clientX, py = e.clientY, sx = px, sy = py, vx = 0, vy = 0, t = e.timeStamp, moved = false;
  let snappedTarget = null;

  const move = m => {
    const dx = m.clientX - px, dy = m.clientY - py;
    px = m.clientX; py = m.clientY; t = m.timeStamp; vx = dx; vy = dy;
    if (Math.hypot(px - sx, py - sy) > 1) moved = true;

    if (mode === 'pan') {
      cam.x += dx; cam.y += dy; view(); return;
    }
    if (mode === 'link') {
      const w = toWorld(px, py);
      snappedTarget = findSnapTarget(w.x, w.y, it.id, from);
      highlightSnap(snappedTarget);
      const toPt = snappedTarget ? snappedTarget.pos : { x: w.x, y: w.y, n: [0, 0] };
      drawLines({ from: anchor(it, from), to: toPt, snapped: !!snappedTarget });
      return;
    }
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
      it.x = nx; it.y = ny;
    } else {
      // Strictly snap to discrete size steps ("stick to next size")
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
      showSizeHud(it);
    }
    place(node, it);
    drawLines();
  };

  const up = u => {
    board.removeEventListener('pointermove', move);
    board.removeEventListener('pointerup', up);
    board.removeEventListener('pointercancel', up);
    node?.classList.remove('resizing');

    if (mode === 'link') {
      board.classList.remove('linking');
      clearSnapHighlights();
      if (snappedTarget) {
        mark(before);
        S.links.push({ a: it.id, p: from, b: snappedTarget.item.id, q: snappedTarget.key });
        say(`Connected ${from.toUpperCase()} → ${snappedTarget.key.toUpperCase()}`);
      }
      drawLines();
    } else if (mode === 'size') {
      hideSizeHud();
      if (moved) mark(before);
    } else if (moved && mode !== 'pan') {
      mark(before);
    }

    if (mode === 'pan' && u.timeStamp - t < 60 && moved) {
      const slide = () => {
        vx *= 0.9; vy *= 0.9; cam.x += vx; cam.y += vy; view();
        if (Math.hypot(vx, vy) > 0.5) glide = requestAnimationFrame(slide);
      };
      slide();
    }
    if (u.button === 2 && Math.hypot(u.clientX - sx, u.clientY - sy) < 5) {
      openMenu(u.clientX, u.clientY, it);
    }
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
  if (!S.items.length) { cam = { x: 0, y: 0, z: 1 }; return view(); }
  const padL = $('help').hidden ? 48 : 200;
  const padR = $('panel').hidden ? 48 : 376;
  const padY = 64;
  const availW = Math.max(200, innerWidth - padL - padR);
  const availH = Math.max(200, innerHeight - padY * 2);
  const x = Math.min(...S.items.map(i => i.x));
  const y = Math.min(...S.items.map(i => i.y));
  const w = Math.max(...S.items.map(i => i.x + i.w)) - x;
  const h = Math.max(...S.items.map(i => i.y + i.h)) - y;
  const z = Math.min(1, availW / w, availH / h);
  cam = { z, x: padL + (availW - w * z) / 2 - x * z, y: padY + (availH - h * z) / 2 - y * z };
  view();
}

function add(item, at = toWorld(innerWidth / 2, innerHeight / 2)) {
  mark();
  const created = { id: uid(), x: Math.round(at.x - item.w / 2), y: Math.round(at.y - item.h / 2), ...item };
  S.items.push(created);
  sel = created.id;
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
      add({ type: 'image', asset: id, w, h: Math.round(w * bmp.height / bmp.width) }, { x: p.x + offset, y: p.y + offset });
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
  // Refresh note accent palette for the active theme
  const colors = palette();
  world.querySelectorAll('.note').forEach(n => {
    const it = S.items.find(i => i.id === n.dataset.id);
    if (it) n.style.setProperty('--c', colors[(it.color || 0) % colors.length]);
  });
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
  board.classList.toggle('link-mode', linkMode);
  if (!linkMode) {
    pendingSrc = null;
    world.querySelectorAll('.pending-src').forEach(x => x.classList.remove('pending-src'));
  }
  const btn = $('help').querySelector('[data-cmd="L"]');
  btn?.classList.toggle('active', linkMode);
  say(linkMode ? 'Link mode: click two dots' : 'Link mode off');
}

function toggleHelp() {
  const hidden = !$('help').hidden;
  $('help').hidden = hidden;
  $('helpToggle').hidden = !hidden;
}

const selected = () => S.items.find(i => i.id === sel);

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
        if (n) enterEdit(n, true);
      }],
      ['I', 'Add image', 'image', () => $('imgFile').click()],
      ['L', 'Link mode', 'link', () => toggleLinkMode()]
    ]
  },
  {
    label: 'Edit',
    cmds: [
      ['Enter', 'Edit note', 'edit', () => { const i = selected(); if (i?.type === 'note') enterEdit(itemEl(i.id), false); }],
      ['C', 'Note color', 'color', () => { const i = selected(); if (i?.type === 'note') cycleColor(i); else say('Select a note first'); }],
      ['Ctrl+D', 'Duplicate', 'dup', () => { const i = selected(); if (i) duplicateItem(i); }],
      ['[', 'Smaller', 'shrink', () => { const i = selected(); if (i) stepSize(i, -1); }],
      [']', 'Larger', 'grow', () => { const i = selected(); if (i) stepSize(i, 1); }],
      ['Del', 'Delete', 'del', () => sel && remove(sel)]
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
  b.dataset.cmd = key;
  const left = make('span', { className: 'act-left' });
  left.innerHTML = iconSvg(ico, 13);
  left.append(make('span', { textContent: label }));
  b.append(left, make('kbd', { textContent: key }));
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
    kids.push(...g.cmds.map(c => railBtn(...c)));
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
  ['Drag', 'Move (Shift snap)', 'R-drag', 'Pan board', 'Wheel', 'Zoom', 'Dot', 'Snap 20 pts', 'End pt', 'Re-attach line', 'R-click', 'Menu'].forEach(txt => {
    hints.append(make('span', { textContent: txt }));
  });
  kids.push(hints);

  help.replaceChildren(...kids);
}

function openMenu(x, y, targetItem) {
  const m = $('menu');
  mouse = { x, y };
  const parts = [];

  if (targetItem) {
    parts.push(make('div', { className: 'menu-head', textContent: targetItem.type === 'note' ? 'Note actions' : 'Image actions' }));
    if (targetItem.type === 'note') {
      const colRow = make('div', { className: 'menu-row' });
      palette().forEach((c, idx) => {
        const dot = make('button', { type: 'button', className: 'menu-dot', title: `Color ${idx + 1}` });
        dot.style.setProperty('--dot-bg', c);
        dot.style.background = c;
        dot.onclick = () => {
          mark(); targetItem.color = idx;
          const n = itemEl(targetItem.id);
          if (n) n.style.setProperty('--c', c);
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
    parts.push(make('hr'));
  }

  parts.push(...ALL_CMDS.map(([k, l, , fn]) => {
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
$('closePanel').onclick = () => $('panel').hidden = true;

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
    undo.length = redo.length = 0;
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
    if (linkMode) toggleLinkMode(false);
    exitAllEdit();
    return;
  }
  if (e.target.matches?.('input:not([readonly]),textarea:not([readonly]),select') || e.altKey) return;

  // Number keys 1-7 jump directly to each theme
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

  // Ctrl+Shift+Z also triggers Redo
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && k === 'Z') {
    e.preventDefault(); step(redo, undo); return;
  }

  const combo = (e.ctrlKey || e.metaKey ? 'Ctrl+' : '') + k;
  const cmd = ALL_CMDS.find(c => c[0] === combo);
  if (cmd) { e.preventDefault(); cmd[3](); }
});

/* =====================================================================
   Boot
   ===================================================================== */

let canSave = true;
try { const d = await load(); if (valid(d)) S = { ...blank(), ...d }; }
catch { canSave = false; }

buildHelpRail();
applyTheme();
applyGrid();
render();
fit();
initTracker(() => S, persist, download, say);
if (!canSave) say('Browser storage is unavailable. Export to keep your work.');
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
