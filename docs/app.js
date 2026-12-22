import { load, save } from './store.js';
import { initTracker, renderTracker } from './tracker.js';

const $ = id => document.getElementById(id);
const board = $('board'), world = $('world'), lines = $('lines');
const COLORS = ['#ffb454', '#5ad1a4', '#6aa8ff', '#ff7a90'];
const G = 24, SIDES = { t: [0, -1], r: [1, 0], b: [0, 1], l: [-1, 0] };
const THEMES = { dark: 'Graphite', cinema: 'Cinema night', playlist: 'Playlist', diner: 'Diner', candy: 'Candy park', blueprint: 'Blueprint', light: 'Daylight' };
let mouse = { x: innerWidth / 2, y: innerHeight / 2 };
const uid = () => crypto.randomUUID();
const blank = () => ({ version: 1, items: [], links: [], assets: {}, tasks: [], logs: [], reminders: [], theme: 'dark' });
const valid = d => d && ['items', 'links', 'tasks', 'logs', 'reminders'].every(k => Array.isArray(d[k]));

let S = blank(), cam = { x: 0, y: 0, z: 1 }, sel = null, timer, glide;
const undo = [], redo = [];

const persist = () => {
  clearTimeout(timer);
  timer = setTimeout(() => save(S).catch(() => say('Save failed. Export a backup.')), 300);
};
const say = t => $('status').textContent = t;
const snap = () => JSON.stringify({ items: S.items, links: S.links });
const mark = (s = snap()) => { undo.push(s); if (undo.length > 100) undo.shift(); redo.length = 0; };
const step = (from, to) => {
  if (!from.length) return;
  to.push(snap()); Object.assign(S, JSON.parse(from.pop())); render(); persist();
};

function view() {
  world.style.transform = `translate(${cam.x}px,${cam.y}px) scale(${cam.z})`;
  for (const [k, v] of [['--x', cam.x], ['--y', cam.y], ['--s', G * cam.z * (cam.z < .5 ? 4 : 1)]]) board.style.setProperty(k, v + 'px');
}
const toWorld = (x, y) => ({ x: (x - cam.x) / cam.z, y: (y - cam.y) / cam.z });
const el = id => world.querySelector(`[data-id="${CSS.escape(id)}"]`);
const make = (tag, props = {}) => Object.assign(document.createElement(tag), props);

function place(n, it) {
  Object.assign(n.style, { left: it.x + 'px', top: it.y + 'px', width: it.w + 'px', height: it.h + 'px' });
}

// Anchor keys are side + index, e.g. "t0" to "t4".
const anchor = (it, k) => {
  const s = k[0], f = (+k[1] + 1) / 6;
  return { x: it.x + it.w * (s === 'l' ? 0 : s === 'r' ? 1 : f), y: it.y + it.h * (s === 't' ? 0 : s === 'b' ? 1 : f), n: SIDES[s] };
};
const KEYS = [...'trbl'].flatMap(s => [0, 1, 2, 3, 4].map(i => s + i));
const nearest = (it, p) => KEYS.map(k => [k, Math.hypot(anchor(it, k).x - p.x, anchor(it, k).y - p.y)]).sort((a, b) => a[1] - b[1])[0][0];
const curve = (a, b) => {
  const d = Math.max(30, Math.hypot(b.x - a.x, b.y - a.y) / 3), m = b.n || [0, 0];
  return `M${a.x} ${a.y}C${a.x + a.n[0] * d} ${a.y + a.n[1] * d} ${b.x + m[0] * d} ${b.y + m[1] * d} ${b.x} ${b.y}`;
};

function drawLines(temp) {
  const byId = new Map(S.items.map(i => [i.id, i]));
  const path = (d, n) => {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', d);
    if (n !== undefined) p.dataset.link = n;
    return p;
  };
  const out = S.links.flatMap((l, n) => byId.has(l.a) && byId.has(l.b) ? [path(curve(anchor(byId.get(l.a), l.p), anchor(byId.get(l.b), l.q)), n)] : []);
  if (temp) out.push(path(curve(temp.from, temp.to)));
  lines.replaceChildren(...out);
}

function render() {
  S.links = S.links.map(l => Array.isArray(l) ? { a: l[0], p: 'r2', b: l[1], q: 'l2' } : l);
  world.querySelectorAll('.item').forEach(n => n.remove());
  for (const it of S.items) {
    const n = make('div', { className: `item ${it.type}${it.id === sel ? ' sel' : ''}` });
    n.dataset.id = it.id;
    if (it.type === 'image') {
      const src = String(S.assets[it.asset] || '');
      n.append(make('img', { src: src.startsWith('data:image/') ? src : '', alt: 'Reference image', draggable: false }));
    } else {
      n.style.setProperty('--c', COLORS[it.color || 0]);
      for (const [key, tag, hint] of [['title', 'input', 'Title'], ['text', 'textarea', 'Double-click to write']]) {
        const f = make(tag, { value: it[key] || '', placeholder: hint });
        let before;
        f.onfocus = () => before = snap();
        f.oninput = () => { it[key] = f.value; persist(); };
        f.onchange = () => mark(before);
        n.append(f);
      }
    }
    for (const k of KEYS) {
      const dot = make('i', { className: 'pt' }), f = (+k[1] + 1) / 6 * 100 + '%';
      dot.dataset.k = k;
      Object.assign(dot.style, { left: k[0] === 'l' ? '0' : k[0] === 'r' ? '100%' : f, top: k[0] === 't' ? '0' : k[0] === 'b' ? '100%' : f });
      n.append(dot);
    }
    n.append(make('i', { className: 'size' }));
    place(n, it);
    world.append(n);
  }
  $('empty').hidden = S.items.length > 0;
  drawLines();
}

function remove(id) {
  mark();
  S.items = S.items.filter(i => i.id !== id);
  S.links = S.links.filter(l => l.a !== id && l.b !== id);
  render(); persist();
}

board.addEventListener('pointerdown', e => {
  cancelAnimationFrame(glide);
  $('menu').hidden = true;
  if (e.target.closest('button') || e.target.closest('.edit input,.edit textarea')) return;
  if (e.button === 0 && e.target.dataset.link !== undefined) {
    mark(); S.links.splice(+e.target.dataset.link, 1); drawLines(); persist(); return;
  }
  const node = e.target.closest('.item');
  const it = node && S.items.find(i => i.id === node.dataset.id);
  if (e.button !== 1) {
    document.activeElement.blur();
    world.querySelectorAll('.sel,.edit').forEach(n => n.classList.remove('sel', 'edit'));
    node?.classList.add('sel');
    sel = it?.id ?? null;
  }
  const mode = e.button === 2 || e.button === 1 ? 'pan' : e.button !== 0 || !it ? null
    : e.target.classList.contains('pt') ? 'link' : e.target.classList.contains('size') ? 'size' : 'move';
  if (!mode) return;
  e.preventDefault();
  board.setPointerCapture(e.pointerId);
  board.classList.toggle('linking', mode === 'link');
  const from = e.target.dataset.k;
  const before = snap(), o = it && { ...it };
  let px = e.clientX, py = e.clientY, sx = px, sy = py, vx = 0, vy = 0, t = e.timeStamp, moved = false;

  const move = m => {
    const dx = m.clientX - px, dy = m.clientY - py;
    px = m.clientX; py = m.clientY; t = m.timeStamp; vx = dx; vy = dy; moved = true;
    if (mode === 'pan') { cam.x += dx; cam.y += dy; view(); return; }
    if (mode === 'link') { drawLines({ from: anchor(it, from), to: toWorld(px, py) }); return; }
    if (mode === 'move') {
      const edge = (p, max) => p < 40 ? 8 : p > max - 40 ? -8 : 0;
      const ax = edge(px, innerWidth), ay = edge(py, innerHeight);
      cam.x += ax; cam.y += ay; sx += ax; sy += ay; view();
      it.x = o.x + (px - sx) / cam.z; it.y = o.y + (py - sy) / cam.z;
    } else {
      const snapG = v => Math.round(v / G) * G;
      it.w = Math.max(it.type === 'note' ? 168 : 96, snapG(o.w + (px - sx) / cam.z));
      it.h = it.type === 'note' ? Math.max(120, snapG(o.h + (py - sy) / cam.z)) : it.w * o.h / o.w;
    }
    place(node, it); drawLines();
  };

  const up = u => {
    board.removeEventListener('pointermove', move);
    board.removeEventListener('pointerup', up);
    board.removeEventListener('pointercancel', up);
    if (mode === 'link') {
      board.classList.remove('linking');
      const id = document.elementFromPoint(u.clientX, u.clientY)?.closest('.item')?.dataset.id;
      const target = S.items.find(i => i.id === id);
      if (target && id !== it.id) { mark(before); S.links.push({ a: it.id, p: from, b: id, q: nearest(target, toWorld(u.clientX, u.clientY)) }); }
      drawLines();
    } else if (moved && mode !== 'pan') mark(before);
    if (mode === 'pan' && u.timeStamp - t < 60) {
      const slide = () => { vx *= .9; vy *= .9; cam.x += vx; cam.y += vy; view(); if (Math.hypot(vx, vy) > .5) glide = requestAnimationFrame(slide); };
      slide();
    }
    if (u.button === 2 && Math.hypot(u.clientX - sx, u.clientY - sy) < 5) openMenu(u.clientX, u.clientY);
    persist();
  };
  board.addEventListener('pointermove', move);
  board.addEventListener('pointerup', up);
  board.addEventListener('pointercancel', up);
});

board.addEventListener('contextmenu', e => { if (!e.target.closest('.edit')) e.preventDefault(); });
board.addEventListener('dblclick', e => {
  const n = document.elementFromPoint(e.clientX, e.clientY)?.closest('.note');
  if (n) { n.classList.add('edit'); n.querySelector('textarea').focus(); }
});
board.addEventListener('wheel', e => {
  e.preventDefault(); cancelAnimationFrame(glide);
  const z = Math.min(8, Math.max(.05, cam.z * Math.exp(-e.deltaY * .0015))), w = toWorld(e.clientX, e.clientY);
  cam = { z, x: e.clientX - w.x * z, y: e.clientY - w.y * z };
  view();
}, { passive: false });

function fit() {
  if (!S.items.length) { cam = { x: 0, y: 0, z: 1 }; return view(); }
  const x = Math.min(...S.items.map(i => i.x)), y = Math.min(...S.items.map(i => i.y));
  const w = Math.max(...S.items.map(i => i.x + i.w)) - x, h = Math.max(...S.items.map(i => i.y + i.h)) - y;
  const z = Math.min(1, (innerWidth - 80) / w, (innerHeight - 80) / h);
  cam = { z, x: (innerWidth - w * z) / 2 - x * z, y: (innerHeight - h * z) / 2 - y * z };
  view();
}

function add(item, at = toWorld(innerWidth / 2, innerHeight / 2)) {
  mark();
  S.items.push({ id: uid(), x: at.x - item.w / 2, y: at.y - item.h / 2, ...item });
  render(); persist();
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
        const c = make('canvas', { width: bmp.width * k, height: bmp.height * k });
        c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
        data = c.toDataURL('image/webp', .9);
      }
      const id = uid(), w = 320, p = at || toWorld(innerWidth / 2, innerHeight / 2);
      S.assets[id] = data;
      add({ type: 'image', asset: id, w, h: w * bmp.height / bmp.width }, { x: p.x + offset, y: p.y + offset });
      offset += 30;
    } catch { say(`Could not read ${file.name}`); }
  }
}

function download(name, text) {
  const a = make('a', { href: URL.createObjectURL(new Blob([text])), download: name });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

const theme = () => document.documentElement.dataset.theme = S.theme;
const setTheme = t => { S.theme = t; theme(); say(THEMES[t]); persist(); };
const selected = () => S.items.find(i => i.id === sel);
const CMDS = [
  ['N', 'New note', () => add({ type: 'note', title: '', text: '', color: 0, w: 240, h: 168 }, toWorld(mouse.x, mouse.y))],
  ['I', 'Add images', () => $('imgFile').click()],
  ['C', 'Note color', () => { const i = selected(); if (i?.type === 'note') { mark(); i.color = ((i.color || 0) + 1) % COLORS.length; render(); persist(); } }],
  ['Ctrl+D', 'Duplicate', () => { const i = selected(); if (i) add({ ...i, id: uid() }, { x: i.x + i.w / 2 + G, y: i.y + i.h / 2 + G }); }],
  ['Del', 'Delete', () => sel && remove(sel)],
  ['Ctrl+Z', 'Undo', () => step(undo, redo)],
  ['Ctrl+Y', 'Redo', () => step(redo, undo)],
  ['F', 'Fit all', fit],
  ['T', 'Next theme', () => { const t = Object.keys(THEMES); setTheme(t[(t.indexOf(S.theme) + 1) % t.length]); }],
  ['P', 'Tracker', () => $('panel').hidden = !$('panel').hidden],
  ['E', 'Export', () => download('pureref-board.json', JSON.stringify(S))],
  ['O', 'Import', () => $('jsonFile').click()],
  ['H', 'Hide shortcuts', () => $('help').hidden = !$('help').hidden]
];
const entry = (key, label, fn) => {
  const b = make('button', { onclick: () => { $('menu').hidden = true; fn(); } });
  b.append(make('span', { textContent: label }), make('kbd', { textContent: key }));
  return b;
};
function openMenu(x, y) {
  const m = $('menu');
  mouse = { x, y };
  m.replaceChildren(...CMDS.map(c => entry(...c)), make('hr'), ...Object.entries(THEMES).map(([k, v]) => entry('', v, () => setTheme(k))));
  m.hidden = false;
  m.style.left = Math.max(4, Math.min(x, innerWidth - m.offsetWidth - 4)) + 'px';
  m.style.top = Math.max(4, Math.min(y, innerHeight - m.offsetHeight - 4)) + 'px';
}
$('help').append(...['Left drag: move', 'Right drag: pan', 'Right click: menu', 'Wheel: zoom', 'Double-click: write', 'Edge dot: connect', 'Click line: remove'].map(t => make('p', { textContent: t })), ...CMDS.map(c => entry(...c)));
addEventListener('pointermove', e => { if (e.target.closest?.('#board')) mouse = { x: e.clientX, y: e.clientY }; });
$('imgFile').onchange = e => { addImages(e.target.files); e.target.value = ''; };
$('jsonFile').onchange = async e => {
  try {
    const data = JSON.parse(await e.target.files[0].text());
    if (!valid(data)) throw 0;
    download('pureref-before-import.json', JSON.stringify(S));
    S = { ...blank(), ...data }; undo.length = redo.length = 0;
    theme(); render(); renderTracker(); fit(); persist();
  } catch { say('That file is not a PureRef Advanced export.'); }
  e.target.value = '';
};
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); addImages(e.dataTransfer.files, toWorld(e.clientX, e.clientY)); });
addEventListener('paste', e => addImages(e.clipboardData.files));
addEventListener('keydown', e => {
  if (e.key === 'Escape') { $('menu').hidden = true; document.activeElement.blur(); return; }
  if (e.target.matches('input,textarea,select') || e.altKey) return;
  const key = (e.ctrlKey || e.metaKey ? 'Ctrl+' : '') + (e.key === 'Delete' ? 'Del' : e.key.toUpperCase());
  const cmd = CMDS.find(c => c[0] === key);
  if (cmd) { e.preventDefault(); cmd[2](); }
});

let canSave = true;
try { const d = await load(); if (valid(d)) S = { ...blank(), ...d }; }
catch { canSave = false; }
theme(); render(); fit();
initTracker(() => S, persist, download, say);
if (!canSave) say('Browser storage is unavailable. Export to keep your work.');
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
