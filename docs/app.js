import { load, save } from './store.js';
import { initTracker, renderTracker } from './tracker.js';

const $ = id => document.getElementById(id);
const board = $('board'), world = $('world'), lines = $('lines');
const COLORS = ['#ffb454', '#5ad1a4', '#6aa8ff', '#ff7a90'];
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
  board.style.backgroundPosition = `${cam.x}px ${cam.y}px`;
  board.style.backgroundSize = `${24 * cam.z}px ${24 * cam.z}px`;
}
const toWorld = (x, y) => ({ x: (x - cam.x) / cam.z, y: (y - cam.y) / cam.z });
const el = id => world.querySelector(`[data-id="${CSS.escape(id)}"]`);
const make = (tag, props = {}) => Object.assign(document.createElement(tag), props);

function place(n, it) {
  Object.assign(n.style, { left: it.x + 'px', top: it.y + 'px', width: it.w + 'px', height: it.h + 'px' });
}

function drawLines(temp) {
  const byId = new Map(S.items.map(i => [i.id, i]));
  const curve = (a, b) => `M${a.x} ${a.y}C${(a.x + b.x) / 2} ${a.y} ${(a.x + b.x) / 2} ${b.y} ${b.x} ${b.y}`;
  const right = i => ({ x: i.x + i.w, y: i.y + i.h / 2 }), left = i => ({ x: i.x, y: i.y + i.h / 2 });
  const path = (d, n) => {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', d);
    if (n !== undefined) p.dataset.link = n;
    return p;
  };
  const out = S.links.flatMap(([a, b], n) => byId.has(a) && byId.has(b) ? [path(curve(right(byId.get(a)), left(byId.get(b))), n)] : []);
  if (temp) out.push(path(curve(right(temp.from), temp.to)));
  lines.replaceChildren(...out);
}

function render() {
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
      const c = make('button', { className: 'col', textContent: '●', title: 'Change color' });
      c.onclick = () => { mark(); it.color = ((it.color || 0) + 1) % COLORS.length; render(); persist(); };
      n.append(c);
    }
    const x = make('button', { className: 'del', textContent: '×', title: 'Delete' });
    x.onclick = () => remove(it.id);
    n.append(x, make('i', { className: 'link' }), make('i', { className: 'size' }));
    place(n, it);
    world.append(n);
  }
  $('empty').hidden = S.items.length > 0;
  drawLines();
}

function remove(id) {
  mark();
  S.items = S.items.filter(i => i.id !== id);
  S.links = S.links.filter(l => !l.includes(id));
  render(); persist();
}

board.addEventListener('pointerdown', e => {
  cancelAnimationFrame(glide);
  if (e.target.closest('button') || e.target.closest('.edit input,.edit textarea')) return;
  if (e.button === 0 && e.target.dataset.link !== undefined) {
    mark(); S.links.splice(+e.target.dataset.link, 1); drawLines(); persist(); return;
  }
  const node = e.target.closest('.item');
  const it = node && S.items.find(i => i.id === node.dataset.id);
  if (e.button === 0) {
    document.activeElement.blur();
    world.querySelectorAll('.sel,.edit').forEach(n => n.classList.remove('sel', 'edit'));
    node?.classList.add('sel');
    sel = it?.id ?? null;
  }
  const mode = e.button === 2 || e.button === 1 ? 'pan' : e.button !== 0 || !it ? null
    : e.target.classList.contains('link') ? 'link' : e.target.classList.contains('size') ? 'size' : 'move';
  if (!mode) return;
  e.preventDefault();
  board.setPointerCapture(e.pointerId);
  const before = snap(), o = it && { ...it };
  let px = e.clientX, py = e.clientY, sx = px, sy = py, vx = 0, vy = 0, t = e.timeStamp, moved = false;

  const move = m => {
    const dx = m.clientX - px, dy = m.clientY - py;
    px = m.clientX; py = m.clientY; t = m.timeStamp; vx = dx; vy = dy; moved = true;
    if (mode === 'pan') { cam.x += dx; cam.y += dy; view(); return; }
    if (mode === 'link') { drawLines({ from: it, to: toWorld(px, py) }); return; }
    if (mode === 'move') {
      const edge = (p, max) => p < 40 ? 8 : p > max - 40 ? -8 : 0;
      const ax = edge(px, innerWidth), ay = edge(py, innerHeight);
      cam.x += ax; cam.y += ay; sx += ax; sy += ay; view();
      it.x = o.x + (px - sx) / cam.z; it.y = o.y + (py - sy) / cam.z;
    } else {
      it.w = Math.max(80, o.w + (px - sx) / cam.z);
      it.h = Math.max(60, o.h + (py - sy) / cam.z);
    }
    place(node, it); drawLines();
  };

  const up = u => {
    board.removeEventListener('pointermove', move);
    board.removeEventListener('pointerup', up);
    board.removeEventListener('pointercancel', up);
    if (mode === 'link') {
      const to = document.elementFromPoint(u.clientX, u.clientY)?.closest('.item')?.dataset.id;
      if (to && to !== it.id && !S.links.some(([a, b]) => a === it.id && b === to)) { mark(before); S.links.push([it.id, to]); }
      drawLines();
    } else if (moved && mode !== 'pan') mark(before);
    if (mode === 'pan' && u.timeStamp - t < 60) {
      const slide = () => { vx *= .9; vy *= .9; cam.x += vx; cam.y += vy; view(); if (Math.hypot(vx, vy) > .5) glide = requestAnimationFrame(slide); };
      slide();
    }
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
  const z = Math.min(1, (innerWidth - 80) / w, (innerHeight - 160) / h);
  cam = { z, x: (innerWidth - w * z) / 2 - x * z, y: (innerHeight - h * z) / 2 - y * z + 30 };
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
$('addNote').onclick = () => add({ type: 'note', title: '', text: '', color: 0, w: 240, h: 160 });
$('addImg').onclick = () => $('imgFile').click();
$('imgFile').onchange = e => { addImages(e.target.files); e.target.value = ''; };
$('fit').onclick = fit;
$('theme').onclick = () => { const t = ['dark', 'light', 'blueprint']; S.theme = t[(t.indexOf(S.theme) + 1) % 3]; theme(); persist(); };
$('toggle').onclick = () => $('panel').hidden = !$('panel').hidden;
$('exp').onclick = () => download('pureref-board.json', JSON.stringify(S));
$('imp').onclick = () => $('jsonFile').click();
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
  if (e.target.matches('input,textarea,select')) return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); step(undo, redo); }
  else if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); step(redo, undo); }
  else if (k === 'delete' && sel) remove(sel);
  else if (k === 'f') fit();
});

let canSave = true;
try { const d = await load(); if (valid(d)) S = { ...blank(), ...d }; }
catch { canSave = false; }
theme(); render(); fit();
initTracker(() => S, persist, download, say);
if (!canSave) say('Browser storage is unavailable. Export to keep your work.');
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
