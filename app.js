/* Tablet Hub: one-page home hub. Plain JavaScript, no build step.
 * Data comes from Google Calendar, Google Tasks and Google Drive (notes) once
 * you sign in; until then it shows clearly marked sample data. */
'use strict';

// ---------- Small helpers ----------
const $ = (id) => document.getElementById(id);
function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') n.className = v;
    else if (k === 'style') n.style.cssText = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v);
  }
  for (const kid of kids) if (kid != null) n.append(kid); // append() treats strings as text: safe
  return n;
}
function toast(msg, ms = 2600) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms);
}
const store = {
  get(k, d) { try { const v = localStorage.getItem('hub.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { localStorage.setItem('hub.' + k, JSON.stringify(v)); },
};
// ---------- Android app (home-screen shell) ----------
// When the hub runs inside the Tablet Hub Android app, window.HubNative exists and does what a
// web page can't: Google sign-in without the hourly reconnect, opening apps, voice notes, Hue.
const NATIVE = window.HubNative || null;
const nativeWaits = {}; let nativeSeq = 0;
window.HubNativeReply = (id, res) => { const f = nativeWaits[id]; if (f) { delete nativeWaits[id]; f(res || {}); } };
function nativeCall(method, ...args) {
  return new Promise((res) => {
    const id = 'n' + (++nativeSeq); nativeWaits[id] = res;
    try { NATIVE[method](id, ...args); } catch (e) { delete nativeWaits[id]; res({ ok: false, error: String(e) }); }
  });
}
if (NATIVE) document.documentElement.classList.add('native');
const pad = (n) => String(n).padStart(2, '0');
function fmtTime(d) { return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }
function sameDay(a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }
function dayLabel(d) {
  const today = new Date(); const tom = new Date(); tom.setDate(today.getDate() + 1);
  if (sameDay(d, today)) return 'Today';
  if (sameDay(d, tom)) return 'Tomorrow';
  return d.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
}

// ---------- Settings ----------
const DEFAULTS = {
  name: '',
  clientId: '',
  lat: '', lon: '', units: 'fahrenheit',
  autoDim: true,
  accent: '#7cc4ff',
  apps: [
    'Calendar | 📅 | com.google.android.calendar',
    'Tasks | ✅ | com.google.android.apps.tasks',
    'Google Home | 🏠 | com.google.android.apps.chromecast.app',
    'Hue | 💡 | com.philips.lighting.hue2',
    'RuneScape | ⚔️ | com.jagex.runescape.android',
    'Chrome | 🌐 | com.android.chrome',
    'YouTube | ▶️ | com.google.android.youtube',
    'Camera | 📷 | com.sec.android.app.camera',
  ].join('\n'),
  scenes: [
    'Relax | #ff9a3c | #ff5e7e',
    'Read | #fff1c1 | #ffd27a',
    'Concentrate | #bfe6ff | #6fb6ff',
    'Energize | #e8f7ff | #9fd8ff',
    'Nightlight | #ff7a2f | #6a1b0a',
    'Movie | #4b2a8a | #12204a',
  ].join('\n'),
  presets: [
    'Herb run | 80',
    'Tree run | 320',
    'Allotment run | 50',
    'Tea | 4',
    'Laundry | 45',
    'Focus block | 25',
  ].join('\n'),
};
let S = Object.assign({}, DEFAULTS, store.get('settings', {}));
// This hub's own Google client ID. It's public by design (Google only accepts it from
// https://brentzukowski.github.io), so it lives in the code and never needs pasting.
const CLIENT_ID = '339941377198-heglhric22g8db05rqmuqml5eg6cb1on.apps.googleusercontent.com';
S.clientId = CLIENT_ID;
const lines = (txt) => String(txt || '').split('\n').map((l) => l.split('|').map((p) => p.trim())).filter((p) => p[0]);

function applyLook() {
  document.documentElement.style.setProperty('--accent', S.accent || DEFAULTS.accent);
}

// ---------- Clock, greeting, sky, night dim ----------
// Sky colours by hour: [from hour, top colour, glow colour, bottom colour]
const SKY = [
  [0, '#070b18', '#1a1838', '#05070f'],
  [5, '#1d2346', '#6b3f6e', '#0c0f20'],   // dawn
  [7, '#1f4a7a', '#e08a5f', '#0f1e36'],   // sunrise
  [10, '#1b5c96', '#4aa3df', '#0e2340'],  // day
  [16, '#2a3f78', '#d9774f', '#121a33'],  // late afternoon
  [19, '#1b1c45', '#7b3f78', '#0b0c1e'],  // dusk
  [21, '#0c1026', '#2b2358', '#060813'],  // night
];
function tickClock() {
  const now = new Date();
  $('clock').textContent = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M/i, '');
  $('date').textContent = now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
  const h = now.getHours();
  const part = h < 5 ? 'Late night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : h < 22 ? 'Good evening' : 'Good night';
  $('greet').textContent = S.name ? `${part}, ${S.name}` : part;
  let sky = SKY[0]; for (const s of SKY) if (h >= s[0]) sky = s;
  const r = document.documentElement.style;
  r.setProperty('--sky-a', sky[1]); r.setProperty('--sky-b', sky[2]); r.setProperty('--sky-c', sky[3]);
  document.body.classList.toggle('night', !!S.autoDim && (h >= 22 || h < 6));
  renderNext();
}

// ---------- Battery ----------
async function initBattery() {
  if (!navigator.getBattery) return;
  try {
    const b = await navigator.getBattery();
    const show = () => {
      const chip = $('battery'); chip.hidden = false;
      chip.textContent = `${b.charging ? '⚡' : '🔋'} ${Math.round(b.level * 100)}%`;
    };
    show(); b.addEventListener('levelchange', show); b.addEventListener('chargingchange', show);
  } catch { /* not available */ }
}

// ---------- Weather (Open-Meteo: free, no account, no key) ----------
// WMO weather codes -> [icon, words]. Source: open-meteo.com/en/docs (WMO code table).
function wmo(code) {
  if (code === 0) return ['☀️', 'Clear'];
  if (code <= 2) return ['🌤️', 'Partly cloudy'];
  if (code === 3) return ['☁️', 'Cloudy'];
  if (code <= 48) return ['🌫️', 'Fog'];
  if (code <= 57) return ['🌦️', 'Drizzle'];
  if (code <= 67) return ['🌧️', 'Rain'];
  if (code <= 77) return ['❄️', 'Snow'];
  if (code <= 82) return ['🌧️', 'Showers'];
  if (code <= 86) return ['🌨️', 'Snow showers'];
  return ['⛈️', 'Thunderstorm'];
}
async function loadWeather() {
  if (!S.lat || !S.lon) return;
  const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + encodeURIComponent(S.lat) +
    '&longitude=' + encodeURIComponent(S.lon) +
    '&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min' +
    '&timezone=auto&forecast_days=4&temperature_unit=' + (S.units === 'celsius' ? 'celsius' : 'fahrenheit');
  try {
    const r = await fetch(url); if (!r.ok) throw new Error(r.status);
    const w = await r.json(); store.set('weather', w); renderWeather(w);
  } catch { const w = store.get('weather'); if (w) renderWeather(w); }
}
function renderWeather(w) {
  const [icon, words] = wmo(w.current.weather_code);
  $('wNow').hidden = false;
  $('wIcon').textContent = icon;
  $('wTemp').textContent = Math.round(w.current.temperature_2m) + '°';
  $('wDesc').textContent = `${words} · H ${Math.round(w.daily.temperature_2m_max[0])}° L ${Math.round(w.daily.temperature_2m_min[0])}°`;
  const days = $('wDays'); days.replaceChildren();
  w.daily.time.forEach((t, i) => {
    const d = new Date(t + 'T12:00');
    days.append(el('div', {}, el('b', {}, i === 0 ? 'Today' : d.toLocaleDateString([], { weekday: 'short' })),
      wmo(w.daily.weather_code[i])[0] + ' ' + Math.round(w.daily.temperature_2m_max[i]) + '°'));
  });
}

// ---------- Pages: tabs, swipe, dots ----------
function initPages() {
  const pages = $('pages'); const tabs = [...document.querySelectorAll('.tab[data-page]')];
  const dots = $('dots'); tabs.forEach(() => dots.append(el('span')));
  const go = (i) => pages.scrollTo({ left: i * pages.clientWidth, behavior: 'smooth' });
  tabs.forEach((t) => t.addEventListener('click', () => go(+t.dataset.page)));
  const mark = () => {
    const i = Math.round(pages.scrollLeft / pages.clientWidth);
    tabs.forEach((t, j) => t.classList.toggle('active', j === i));
    [...dots.children].forEach((d, j) => d.classList.toggle('on', j === i));
    store.set('page', i);
  };
  pages.addEventListener('scroll', () => { cancelAnimationFrame(mark._r); mark._r = requestAnimationFrame(mark); });
  window.addEventListener('resize', () => pages.scrollTo({ left: store.get('page', 0) * pages.clientWidth }));
  pages.scrollTo({ left: store.get('page', 0) * pages.clientWidth }); mark();
}

// ---------- Google sign-in (Google Identity Services, token model) ----------
// Scopes: read calendars, read/write tasks, and a private app folder in Drive for notes.
const SCOPES = [
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/tasks',
  'https://www.googleapis.com/auth/drive.appdata',
].join(' ');
let tokenClient = null;
let token = store.get('token', null); // { access_token, expires_at }
const live = () => token && token.expires_at > Date.now() + 30000;

function loadGis() {
  return new Promise((res, rej) => {
    if (window.google && google.accounts) return res();
    const s = el('script', { src: 'https://accounts.google.com/gsi/client' });
    s.onload = res; s.onerror = () => rej(new Error('Could not load Google sign-in'));
    document.head.append(s);
  });
}
// In the Android app a token lasts about an hour too, but the app fetches a new one quietly.
const NATIVE_TOKEN_MS = 50 * 60000;
function keepToken(t) {
  token = { access_token: t, expires_at: Date.now() + NATIVE_TOKEN_MS };
  store.set('token', token); store.set('everSignedIn', true);
}
async function ensureToken() {
  if (live()) return true;
  if (!NATIVE || !store.get('everSignedIn')) return false;
  if (!ensureToken.p) {
    ensureToken.p = nativeCall('getToken', false)
      .then((r) => { if (r.ok && r.token) keepToken(r.token); return !!(r.ok && r.token); })
      .finally(() => { ensureToken.p = null; });
  }
  return ensureToken.p;
}
async function signIn(silent = false) {
  if (NATIVE) {
    const r = await nativeCall('getToken', !silent);
    if (r.ok && r.token) { keepToken(r.token); toast('Signed in. Loading your data…'); refreshAll(); }
    else if (r.error !== 'cancelled') toast('Sign-in failed: ' + r.error, 6000);
    updateSync(); return;
  }
  if (!S.clientId) { toast('Add your Google client ID in Settings first'); openSettings(); return; }
  try { await loadGis(); } catch (e) { toast(e.message); return; }
  if (!tokenClient) {
    tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: S.clientId, scope: SCOPES,
      callback: (resp) => {
        if (resp.error) { toast('Sign-in failed: ' + resp.error, 6000); return; }
        token = { access_token: resp.access_token, expires_at: Date.now() + resp.expires_in * 1000 };
        store.set('token', token); store.set('everSignedIn', true);
        toast('Signed in. Loading your data…'); refreshAll();
      },
    });
  }
  tokenClient.requestAccessToken({ prompt: silent ? '' : (store.get('everSignedIn') ? '' : 'consent') });
}
function signOut() {
  if (token && !NATIVE && window.google && google.accounts) google.accounts.oauth2.revoke(token.access_token, () => {});
  token = null; store.set('token', null); store.set('everSignedIn', false);
  toast('Signed out'); refreshAll();
}
async function gapi(url, opts = {}) {
  if (!live() && !(await ensureToken())) throw new Error('not signed in');
  const r = await fetch(url, Object.assign({}, opts, {
    headers: Object.assign({ Authorization: 'Bearer ' + token.access_token }, opts.headers || {}),
  }));
  if (r.status === 401) {
    token = null; store.set('token', null);
    if (NATIVE && !opts.retried) return gapi(url, Object.assign({}, opts, { retried: true }));
    updateSync(); throw new Error('expired');
  }
  if (!r.ok) throw new Error('Google said ' + r.status);
  return r.status === 204 ? null : r.json();
}
function updateSync() {
  const c = $('syncState');
  if (live()) { c.textContent = '● Live'; c.className = 'chip live'; c.onclick = () => refreshAll(); }
  else if (store.get('everSignedIn')) {
    c.textContent = '↻ Tap to reconnect Google'; c.className = 'chip'; c.onclick = () => signIn(!NATIVE);
  }
  else { c.textContent = 'Sample data · tap to connect'; c.className = 'chip'; c.onclick = () => signIn(); }
}

// ---------- Calendar ----------
let events = [];
function sampleEvents() {
  const at = (dayOff, h, m, len, name, color) => {
    const s = new Date(); s.setDate(s.getDate() + dayOff); s.setHours(h, m, 0, 0);
    return { name, start: s, end: new Date(s.getTime() + len * 60000), color, allDay: false };
  };
  return [
    at(0, 9, 0, 30, 'Sample: Coffee with Sam', '#7cc4ff'),
    at(0, 17, 30, 60, 'Sample: Gym', '#a6f4c5'),
    at(0, 19, 0, 120, 'Sample: Game night', '#ffb86b'),
    at(1, 8, 0, 60, 'Sample: Dentist', '#ff8fa3'),
    at(2, 12, 0, 60, 'Sample: Lunch with family', '#c3a6ff'),
  ];
}
async function loadCalendar() {
  if (!live()) { events = sampleEvents(); return renderAgenda(); }
  try {
    const now = new Date(); const start = new Date(now); start.setHours(0, 0, 0, 0);
    const end = new Date(start); end.setDate(end.getDate() + 7);
    const cals = await gapi('https://www.googleapis.com/calendar/v3/users/me/calendarList?minAccessRole=reader');
    const chosen = (cals.items || []).filter((c) => c.selected !== false && !c.hidden);
    const all = await Promise.all(chosen.map(async (c) => {
      const q = new URLSearchParams({ timeMin: start.toISOString(), timeMax: end.toISOString(), singleEvents: 'true', orderBy: 'startTime', maxResults: '50' });
      const r = await gapi(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(c.id)}/events?${q}`).catch(() => ({ items: [] }));
      return (r.items || []).filter((e) => e.status !== 'cancelled').map((e) => ({
        name: e.summary || '(No title)',
        start: new Date(e.start.dateTime || e.start.date + 'T00:00'),
        end: new Date(e.end.dateTime || e.end.date + 'T00:00'),
        allDay: !e.start.dateTime,
        color: c.backgroundColor || S.accent,
      }));
    }));
    events = all.flat().sort((a, b) => a.start - b.start);
    store.set('eventsCache', events);
  } catch (e) {
    events = (store.get('eventsCache', []) || []).map((x) => Object.assign(x, { start: new Date(x.start), end: new Date(x.end) }));
  }
  renderAgenda();
}
function renderAgenda() {
  const list = $('agenda'); list.replaceChildren();
  const now = new Date(); let lastDay = '';
  if (!events.length) list.append(el('li', { class: 'muted' }, 'Nothing in the next 7 days.'));
  for (const e of events) {
    const dl = dayLabel(e.start);
    if (dl !== lastDay) { list.append(el('li', { class: 'day' }, dl)); lastDay = dl; }
    list.append(el('li', { class: 'ev' + (e.end < now ? ' past' : '') },
      el('span', { class: 't' }, e.allDay ? 'All day' : fmtTime(e.start)),
      el('span', { class: 'bar', style: `background:${/^#[0-9a-f]{3,8}$/i.test(e.color) ? e.color : S.accent}` }),
      el('span', { class: 'n' }, e.name)));
  }
  renderNext();
}
function renderNext() {
  const now = new Date();
  const nowOn = events.find((e) => !e.allDay && e.start <= now && e.end > now);
  const next = events.find((e) => !e.allDay && e.start > now);
  const pick = nowOn || next;
  if (!pick) { $('nextTitle').textContent = 'Nothing scheduled'; $('nextWhen').textContent = 'Enjoy the free time'; return; }
  $('nextTitle').textContent = pick.name;
  if (nowOn) { $('nextWhen').textContent = `Now · until ${fmtTime(pick.end)}`; return; }
  const mins = Math.round((pick.start - now) / 60000);
  const inTxt = mins < 60 ? `in ${mins} min` : mins < 24 * 60 ? `in ${Math.floor(mins / 60)} h ${pad(mins % 60)} min` : dayLabel(pick.start);
  $('nextWhen').textContent = `${inTxt} · ${fmtTime(pick.start)}`;
}

// ---------- Tasks ----------
let taskLists = []; let tasks = []; let listId = store.get('taskList', '');
const SAMPLE_TASKS = [
  { id: 's1', title: 'Sample: Take out recycling', status: 'needsAction' },
  { id: 's2', title: 'Sample: Order printer ink', status: 'needsAction', due: new Date().toISOString() },
  { id: 's3', title: 'Sample: Call the vet', status: 'completed' },
];
async function loadTasks() {
  if (!live()) {
    taskLists = [{ id: 'sample', title: 'Sample list' }]; listId = 'sample';
    tasks = store.get('sampleTasks', SAMPLE_TASKS); return renderTasks();
  }
  try {
    const l = await gapi('https://tasks.googleapis.com/tasks/v1/users/@me/lists?maxResults=100');
    taskLists = l.items || [];
    if (!taskLists.find((x) => x.id === listId)) listId = taskLists[0] ? taskLists[0].id : '';
    store.set('taskList', listId);
    if (!listId) { tasks = []; return renderTasks(); }
    const t = await gapi(`https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(listId)}/tasks?showCompleted=true&showHidden=true&maxResults=100`);
    tasks = (t.items || []).filter((x) => x.title)
      .sort((a, b) => (a.status === 'completed') - (b.status === 'completed') || String(a.position).localeCompare(String(b.position)));
  } catch { /* keep what we have */ }
  renderTasks();
}
function renderTasks() {
  const sel = $('taskList'); sel.replaceChildren(...taskLists.map((l) => el('option', { value: l.id }, l.title)));
  sel.value = listId;
  const ul = $('tasks'); ul.replaceChildren();
  const open = tasks.filter((t) => t.status !== 'completed');
  const doneRecent = tasks.filter((t) => t.status === 'completed').slice(0, 5);
  for (const t of [...open, ...doneRecent]) {
    const done = t.status === 'completed';
    ul.append(el('li', { class: 'task' + (done ? ' done' : '') },
      el('button', { class: 'check', 'aria-label': done ? 'Mark not done' : 'Mark done', onclick: () => toggleTask(t) }, done ? '✓' : ''),
      el('span', { class: 'tt' }, t.title),
      t.due ? el('span', { class: 'due' }, dayLabel(new Date(t.due.slice(0, 10) + 'T12:00'))) : null));
  }
  if (!open.length) ul.prepend(el('li', { class: 'task muted' }, 'All done. Nice.'));
}
async function toggleTask(t) {
  const done = t.status !== 'completed';
  t.status = done ? 'completed' : 'needsAction'; renderTasks();
  if (done && navigator.vibrate) navigator.vibrate(30);
  if (listId === 'sample') return store.set('sampleTasks', tasks);
  try {
    await gapi(`https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(listId)}/tasks/${encodeURIComponent(t.id)}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(done ? { status: 'completed' } : { status: 'needsAction', completed: null }),
    });
  } catch (e) { toast('Could not save: ' + e.message); loadTasks(); }
}
async function addTask(title) {
  if (listId === 'sample') {
    tasks.unshift({ id: 's' + Date.now(), title, status: 'needsAction' });
    store.set('sampleTasks', tasks); return renderTasks();
  }
  try {
    const t = await gapi(`https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(listId)}/tasks`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title }),
    });
    tasks.unshift(t); renderTasks();
  } catch (e) { toast('Could not add: ' + e.message); }
}

// ---------- Notes (saved on the tablet; synced to a private Drive app folder when signed in) ----------
let notesFileId = store.get('notesFileId', '');
let notesTimer = null;
function initNotes() {
  const ta = $('notes'); ta.value = store.get('notes', '');
  ta.addEventListener('input', () => {
    store.set('notes', ta.value); store.set('notesAt', Date.now());
    $('notesState').textContent = 'Saved on tablet';
    clearTimeout(notesTimer); notesTimer = setTimeout(pushNotes, 2500);
  });
  // Voice notes with the browser's speech recognition (Chrome on Android supports it)
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const mic = $('micBtn');
  const addSaid = (said) => {
    const stamp = new Date().toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });
    ta.value = (ta.value ? ta.value.replace(/\s*$/, '\n') : '') + `• ${said}  (${stamp})`;
    ta.dispatchEvent(new Event('input'));
  };
  if (NATIVE) { // the Android app uses Android's own voice typing
    mic.addEventListener('click', async () => {
      const r = await nativeCall('speech');
      if (r.ok && r.text && r.text.trim()) addSaid(r.text.trim());
      else if (r.error && r.error !== 'cancelled') toast(r.error);
    });
    return;
  }
  if (!SR) { mic.hidden = true; return; }
  let rec = null;
  mic.addEventListener('click', () => {
    if (rec) { rec.stop(); return; }
    rec = new SR(); rec.lang = navigator.language || 'en-US'; rec.interimResults = false;
    rec.onresult = (ev) => {
      const said = [...ev.results].map((r) => r[0].transcript).join(' ').trim();
      if (said) addSaid(said);
    };
    rec.onend = () => { rec = null; mic.classList.remove('on'); mic.textContent = '🎤 Speak'; };
    rec.start(); mic.classList.add('on'); mic.textContent = '■ Stop';
  });
}
async function findNotesFile() {
  if (notesFileId) return notesFileId;
  const q = new URLSearchParams({ spaces: 'appDataFolder', q: "name='hub-notes.txt'", fields: 'files(id,modifiedTime)' });
  const r = await gapi('https://www.googleapis.com/drive/v3/files?' + q);
  if (r.files && r.files[0]) { notesFileId = r.files[0].id; store.set('notesFileId', notesFileId); }
  return notesFileId;
}
async function pullNotes() {
  if (!live()) return;
  try {
    const id = await findNotesFile(); if (!id) return pushNotes();
    const meta = await gapi(`https://www.googleapis.com/drive/v3/files/${id}?fields=modifiedTime`);
    if (new Date(meta.modifiedTime).getTime() > store.get('notesAt', 0)) {
      const r = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`, { headers: { Authorization: 'Bearer ' + token.access_token } });
      if (r.ok) { const txt = await r.text(); $('notes').value = txt; store.set('notes', txt); store.set('notesAt', Date.now()); }
    }
    $('notesState').textContent = 'Synced to Google Drive';
  } catch { $('notesState').textContent = 'Saved on tablet (sync paused)'; }
}
async function pushNotes() {
  if (!live()) return;
  const body = $('notes').value;
  try {
    let id = await findNotesFile();
    if (!id) {
      const boundary = 'hub' + Date.now();
      const meta = JSON.stringify({ name: 'hub-notes.txt', parents: ['appDataFolder'] });
      const multi = `--${boundary}\r\nContent-Type: application/json\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: text/plain\r\n\r\n${body}\r\n--${boundary}--`;
      const r = await gapi('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
        method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + boundary }, body: multi,
      });
      notesFileId = r.id; store.set('notesFileId', notesFileId);
    } else {
      await gapi(`https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=media`, {
        method: 'PATCH', headers: { 'Content-Type': 'text/plain' }, body,
      });
    }
    $('notesState').textContent = 'Synced to Google Drive';
  } catch { $('notesState').textContent = 'Saved on tablet (sync paused)'; }
}

// ---------- Home: light scenes and app buttons ----------
// An Android "intent" link opens an installed app by its package name.
const appLink = (pkg) => `intent:#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=${encodeURIComponent(pkg)};end`;
function openApp(e, pkg) {
  if (!NATIVE) return; // the browser follows the intent: link instead
  e.preventDefault();
  if (!NATIVE.launchApp(pkg)) toast('That app is not installed');
}
const safeColor = (c, d) => (/^#[0-9a-f]{3,8}$/i.test(c || '') ? c : d);
function renderHome() {
  const sc = $('scenes'); sc.replaceChildren();
  for (const [name, c1, c2] of lines(S.scenes)) {
    const a = safeColor(c1, '#555'); const b = safeColor(c2, a);
    sc.append(el('a', { class: 'scene', href: appLink('com.philips.lighting.hue2'), onclick: (e) => openApp(e, 'com.philips.lighting.hue2'), style: `background:linear-gradient(135deg, ${a}, ${b})` }, name));
  }
  const la = $('launch'); la.replaceChildren();
  for (const [name, emoji, pkg] of lines(S.apps)) {
    if (!pkg) continue;
    la.append(el('a', { class: 'app', href: appLink(pkg), onclick: (e) => openApp(e, pkg) }, el('span', { class: 'e' }, emoji || '▫️'), name));
  }
  if (NATIVE) la.append(el('button', { class: 'app all-apps', type: 'button', onclick: openDrawer }, el('span', { class: 'e' }, '▦'), 'All apps'));
}

// ---------- Timers (kept on the tablet; survive closing the app) ----------
let timers = store.get('timers', []); // { id, name, end, total }
let audioCtx = null;
function chime() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.25, 0.5].forEach((t, i) => {
      const o = audioCtx.createOscillator(); const g = audioCtx.createGain();
      o.frequency.value = [660, 880, 990][i]; o.connect(g); g.connect(audioCtx.destination);
      g.gain.setValueAtTime(0.0001, audioCtx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.3, audioCtx.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + t + 0.4);
      o.start(audioCtx.currentTime + t); o.stop(audioCtx.currentTime + t + 0.45);
    });
  } catch { /* sound not allowed */ }
  if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
}
function renderPresets() {
  const p = $('presets'); p.replaceChildren();
  for (const [name, mins] of lines(S.presets)) {
    const m = parseFloat(mins); if (!(m > 0)) continue;
    const h = Math.floor(m / 60);
    p.append(el('button', { class: 'preset', onclick: () => startTimer(name, m) }, name,
      el('small', {}, h ? `${h} h ${m % 60 ? (m % 60) + ' min' : ''}` : `${m} min`)));
  }
}
function startTimer(name, mins) {
  timers.push({ id: Date.now(), name, end: Date.now() + mins * 60000, total: mins * 60000, rang: false });
  store.set('timers', timers); renderTimers(); toast(`${name} started`);
}
function renderTimers() {
  const ul = $('timers'); ul.replaceChildren();
  const now = Date.now();
  for (const t of timers) {
    const left = Math.max(0, t.end - now);
    if (!left && !t.rang) { t.rang = true; store.set('timers', timers); chime(); toast(`⏰ ${t.name} is done`, 6000); }
    const s = Math.ceil(left / 1000);
    const txt = left ? `${Math.floor(s / 3600) ? Math.floor(s / 3600) + ':' : ''}${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}` : 'Done';
    ul.append(el('li', { class: 'timer' + (left ? '' : ' done') },
      el('div', {}, el('div', {}, t.name), el('div', { class: 'left' }, txt)),
      el('span', { class: 'muted small' }, 'ends ' + fmtTime(new Date(t.end))),
      el('button', { class: 'btn ghost', onclick: () => { timers = timers.filter((x) => x.id !== t.id); store.set('timers', timers); renderTimers(); } }, left ? 'Cancel' : 'Clear'),
      el('div', { class: 'prog' }, el('i', { style: `width:${100 - (left / t.total) * 100}%` }))));
  }
  if (!timers.length) ul.append(el('li', { class: 'muted' }, 'No timers running.'));
  // Mirror running timers in the always-visible left column
  $('glanceTimers').hidden = !timers.length;
  $('glanceTimerList').replaceChildren(...timers.map((t) => {
    const s = Math.ceil(Math.max(0, t.end - now) / 1000);
    return el('li', { class: s ? '' : 'done' }, el('span', {}, t.name),
      el('b', {}, s ? `${Math.floor(s / 3600) ? Math.floor(s / 3600) + ':' : ''}${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}` : 'Done'));
  }));
}

// ---------- Settings dialog ----------
function openSettings() {
  const f = $('settingsForm');
  for (const k of ['name', 'clientId', 'lat', 'lon', 'accent', 'apps', 'scenes', 'presets']) f.elements[k].value = S[k] || '';
  f.elements.autoDim.checked = !!S.autoDim;
  for (const r of f.elements.units) r.checked = r.value === S.units;
  $('settings').showModal();
}
function initSettings() {
  $('openSettings').addEventListener('click', openSettings);
  $('settings').addEventListener('close', () => {
    if ($('settings').returnValue !== 'save') return;
    const f = $('settingsForm');
    const oldClient = S.clientId;
    for (const k of ['name', 'clientId', 'lat', 'lon', 'accent', 'apps', 'scenes', 'presets']) S[k] = f.elements[k].value.trim();
    S.autoDim = f.elements.autoDim.checked; S.units = f.elements.units.value;
    S.clientId = CLIENT_ID;
    store.set('settings', S);
    if (oldClient !== S.clientId) tokenClient = null;
    applyLook(); tickClock(); renderHome(); renderPresets(); loadWeather();
    toast('Saved');
  });
  $('signIn').addEventListener('click', () => signIn());
  $('signOut').addEventListener('click', signOut);
  $('useLocation').addEventListener('click', () => {
    if (!navigator.geolocation) return toast('Location not available');
    navigator.geolocation.getCurrentPosition((p) => {
      const f = $('settingsForm');
      // Two decimals is about 1 km: plenty for weather, and less exact than your home address.
      f.elements.lat.value = p.coords.latitude.toFixed(2);
      f.elements.lon.value = p.coords.longitude.toFixed(2);
    }, () => toast('Location was not allowed'));
  });
  $('addTaskForm').addEventListener('submit', (e) => {
    e.preventDefault(); const v = $('newTask').value.trim(); if (!v) return;
    $('newTask').value = ''; addTask(v);
  });
  $('taskList').addEventListener('change', (e) => { listId = e.target.value; store.set('taskList', listId); loadTasks(); });
}

// ---------- Android app extras: All apps drawer, Home/Back buttons ----------
let allApps = null;
const iconCache = {};
function openDrawer() {
  if (!allApps) { try { allApps = JSON.parse(NATIVE.listApps()); } catch { allApps = []; } }
  $('drawerSearch').value = ''; renderDrawer();
  $('drawer').showModal();
}
function renderDrawer() {
  const q = $('drawerSearch').value.trim().toLowerCase();
  const grid = $('drawerApps'); grid.replaceChildren();
  const pinned = new Set(lines(S.apps).map((p) => p[2]));
  for (const a of allApps.filter((x) => !q || x.label.toLowerCase().includes(q))) {
    if (!(a.pkg in iconCache)) iconCache[a.pkg] = NATIVE.appIcon(a.pkg);
    const icon = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(iconCache[a.pkg])
      ? el('img', { src: iconCache[a.pkg], alt: '' }) : el('span', { class: 'e' }, '▫️');
    const pin = el('button', { class: 'pin', type: 'button', title: 'Add to hub', 'aria-label': 'Add ' + a.label + ' to hub' }, pinned.has(a.pkg) ? '★' : '☆');
    pin.addEventListener('click', (e) => {
      e.stopPropagation();
      if (pinned.has(a.pkg)) return toast('Already on the hub (remove it in Settings)');
      const label = a.label.replace(/[|\n]/g, ' ');
      S.apps = (S.apps ? S.apps.replace(/\s*$/, '\n') : '') + `${label} | 📱 | ${a.pkg}`;
      store.set('settings', S); renderHome(); renderDrawer(); toast(label + ' added to Home');
    });
    grid.append(el('div', { class: 'drawer-app', role: 'button', tabindex: '0', onclick: () => { $('drawer').close(); if (!NATIVE.launchApp(a.pkg)) toast('Could not open it'); } },
      icon, el('span', {}, a.label), pin));
  }
}
function initNative() {
  $('drawerSearch').addEventListener('input', renderDrawer);
  $('drawerClose').addEventListener('click', () => $('drawer').close());
  $('appVersion').textContent = 'Android app ' + NATIVE.version();
  $('homeApp').addEventListener('click', () => NATIVE.openHomeSettings());
  // Home button while the hub is open: close panels, go to the first page.
  window.addEventListener('hubhome', () => {
    document.querySelectorAll('dialog[open]').forEach((d) => d.close());
    $('pages').scrollTo({ left: 0, behavior: 'smooth' });
  });
  // Back button: close the top panel if one is open; otherwise do nothing (it's the home screen).
  window.addEventListener('hubback', () => { const d = [...document.querySelectorAll('dialog[open]')].pop(); if (d) d.close(); });
  window.addEventListener('hubresume', () => { allApps = null; tickClock(); });
  window.addEventListener('hubtoast', (e) => toast(e.detail));
}

// ---------- Start ----------
async function refreshAll() {
  await ensureToken();
  updateSync();
  await Promise.all([loadCalendar(), loadTasks(), pullNotes()]);
  updateSync();
}
function start() {
  applyLook(); initPages(); initSettings(); initNotes(); initBattery();
  renderHome(); renderPresets(); renderTimers();
  tickClock(); setInterval(tickClock, 15000);
  setInterval(renderTimers, 1000);
  loadWeather(); setInterval(loadWeather, 30 * 60000);
  refreshAll(); setInterval(() => (live() || NATIVE) && refreshAll(), 5 * 60000);
  // Refresh when you come back to the app
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { tickClock(); if (live() || NATIVE) refreshAll(); else updateSync(); } });
  if (NATIVE) initNative();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
start();
