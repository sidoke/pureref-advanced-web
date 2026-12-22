const $ = id => document.getElementById(id);
const STATUS = ['To do', 'In progress', 'Blocked', 'Done'];
const day = (d = new Date()) => d.toLocaleDateString('en-CA');
const hours = m => (m / 60).toFixed(2) + ' h';
let get, persist, download, say;

const option = (text, value = text) => new Option(text, value);
const button = (text, fn) => Object.assign(document.createElement('button'), { textContent: text, onclick: fn });
const row = (text, ...controls) => {
  const li = document.createElement('li'), s = document.createElement('span');
  s.textContent = text; li.append(s, ...controls); return li;
};
const changed = () => { renderTracker(); persist(); };
const drop = (key, item) => button('×', () => { get()[key] = get()[key].filter(x => x !== item); changed(); });

export function renderTracker() {
  const S = get(), done = S.tasks.filter(t => t.status === 'Done').length;
  const pct = S.tasks.length ? Math.round(done / S.tasks.length * 100) : 0;
  $('prog').value = pct; $('pct').textContent = `${pct}% (${done} of ${S.tasks.length})`;
  $('tasks').replaceChildren(...S.tasks.map(t => {
    const s = document.createElement('select');
    s.append(...STATUS.map(x => option(x))); s.value = t.status;
    s.onchange = () => { t.status = s.value; changed(); };
    return row(t.name, s, drop('tasks', t));
  }));
  const keep = $('logTask').value;
  $('logTask').replaceChildren(option('General', ''), ...S.tasks.map(t => option(t.name)));
  $('logTask').value = keep;
  const week = day(new Date(Date.now() - 6 * 864e5));
  const sum = f => hours(S.logs.filter(f).reduce((a, l) => a + l.min, 0));
  $('totals').textContent = `Today ${sum(l => l.date === day())}. Last 7 days ${sum(l => l.date >= week && l.date <= day())}. All ${sum(() => true)}.`;
  $('logs').replaceChildren(...S.logs.slice(-15).reverse().map(l => row(`${l.date}, ${l.task || 'General'}, ${l.cat}, ${hours(l.min)}`, drop('logs', l))));
  $('rems').replaceChildren(...S.reminders.map(r => row(`${r.text} (${new Date(r.at).toLocaleString()}, ${r.repeat})${r.done ? ' - due' : ''}`, drop('reminders', r))));
}

function check() {
  let fired = false;
  for (const r of get().reminders) {
    if (r.done || r.at > Date.now()) continue;
    fired = true;
    say('Reminder: ' + r.text);
    try { if (Notification.permission === 'granted') new Notification('PureRef Advanced', { body: r.text }); } catch {}
    if (r.repeat === 'once') r.done = true;
    else {
      const next = new Date(r.at);
      do next.setDate(next.getDate() + (r.repeat === 'daily' ? 1 : 7)); while (next <= Date.now());
      r.at = next.getTime();
    }
  }
  if (fired) { changed(); $('panel').hidden = false; }
}

export function initTracker(...deps) {
  [get, persist, download, say] = deps;
  $('logCat').append(...['Code', 'Art', 'Design', 'Audio', 'Testing'].map(x => option(x)));
  $('logMin').append(...[15, 30, 45, 60, 90, 120, 180, 240, 300, 360, 420, 480].map(m => option(m < 60 ? `${m} min` : `${m / 60} h`, m)));
  $('logDate').value = day();
  $('addTask').onclick = () => {
    const name = $('taskName').value.trim();
    if (!name) return;
    get().tasks.push({ name, status: 'To do' }); $('taskName').value = ''; changed();
  };
  $('taskName').addEventListener('keydown', e => { if (e.key === 'Enter') $('addTask').click(); });
  $('addLog').onclick = () => {
    if (!$('logDate').value) return say('Pick a date first.');
    get().logs.push({ date: $('logDate').value, task: $('logTask').value, cat: $('logCat').value, min: +$('logMin').value }); changed();
  };
  $('addRem').onclick = () => {
    const text = $('remText').value.trim(), at = new Date($('remAt').value).getTime();
    if (!text || !at) return say('Enter reminder text and time.');
    get().reminders.push({ text, at, repeat: $('remRep').value }); $('remText').value = '';
    if ('Notification' in window) Notification.requestPermission();
    changed();
  };
  $('remText').addEventListener('keydown', e => { if (e.key === 'Enter') $('addRem').click(); });
  $('csv').onclick = () => {
    const cell = v => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
    download('time-log.csv', [['date', 'task', 'category', 'minutes'], ...get().logs.map(l => [l.date, l.task, l.cat, l.min])].map(r => r.map(cell).join(',')).join('\n'));
  };
  renderTracker(); check(); setInterval(check, 30000);
}
