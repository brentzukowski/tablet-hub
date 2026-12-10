/* Tablet Hub: one-page home hub. Plain JavaScript, no build step.
 * Data comes from Google Calendar, Google Tasks and Google Drive (notes) once
 * you sign in; until then it shows made-up sample data and says so.
 * The look is the "Daily Print": see styles.css. The wording and sums live in print-core.js. */
'use strict';

const VERSION = '0.3.1';
const PC = window.PrintCore;
const root = document.documentElement;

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
  set(k, v) { try { localStorage.setItem('hub.' + k, JSON.stringify(v)); } catch { /* storage full or off */ } },
};

// ---------- Drawings ----------
// Line icons (24 x 24). These are fixed strings written here, never text from outside, so innerHTML is safe.
const ICONS = {
  grid: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"></path>',
  sliders: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"></path><circle cx="16" cy="7" r="2"></circle><circle cx="8" cy="17" r="2"></circle>',
  battery: '<rect x="2" y="8" width="18" height="9" rx="2"></rect><path d="M22 11v3"></path>',
  bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"></path>',
  bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"></path>',
  thermo: '<path d="M14 14.8V5a2 2 0 0 0-4 0v9.8a4 4 0 1 0 4 0z"></path>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"></path><circle cx="12" cy="13" r="3.5"></circle>',
  home: '<path d="M4 11l8-7 8 7v9H4zM10 20v-6h4v6"></path>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"></rect><path d="M5 11a7 7 0 0 0 14 0M12 18v3"></path>',
  plus: '<path d="M12 5v14M5 12h14"></path>',
  tick: '<path d="M5 12.5l4.5 4.5L19 7"></path>',
};
const SVGNS = 'http://www.w3.org/2000/svg';
function svg(viewBox, size, inner, attrs = {}) {
  const s = document.createElementNS(SVGNS, 'svg');
  s.setAttribute('viewBox', viewBox); s.setAttribute('width', size); s.setAttribute('height', size); s.setAttribute('aria-hidden', 'true');
  for (const [k, v] of Object.entries(attrs)) s.setAttribute(k, v);
  s.innerHTML = inner;
  return s;
}
const icon = (name, size = 24, width = 2.4) => svg('0 0 24 24', size, ICONS[name],
  { fill: 'none', stroke: 'currentColor', 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });

// The dock's own drawings (52 x 52): two inks that overprint plus a dark line. Own drawings, not app logos.
// Classes: iy = yellow ink, ik = pink ink, in = dark fill, il = dark line, im = overprints what is under it, it = the date.
const SWORD = '<path d="M50 0 L58 15 V64 H42 V15 Z"></path><rect x="27" y="63" width="46" height="10" rx="5"></rect>' +
  '<rect x="45" y="72" width="10" height="18"></rect><circle cx="50" cy="94" r="6.5"></circle>';
const DOCK_ART = {
  calendar: (day) => '<rect x="7" y="13" width="34" height="32" rx="4" class="ik"></rect><rect x="12" y="7" width="34" height="15" rx="4" class="iy im"></rect>' +
    `<text x="24" y="40" text-anchor="middle" class="it">${Number(day) || ''}</text>`,
  tasks: () => '<circle cx="22" cy="29" r="17" class="iy"></circle><circle cx="31" cy="22" r="17" class="ik im"></circle>' +
    '<path d="M17 26 l7 7 13-15" class="il" stroke-width="4.5"></path>',
  home: () => '<path d="M5 27 L26 6 L47 27 Z" class="iy"></path><rect x="11" y="22" width="30" height="24" rx="2" class="ik im"></rect>' +
    '<rect x="22" y="32" width="8" height="14" rx="1" class="in"></rect>',
  lights: () => '<rect x="18" y="29" width="16" height="17" rx="4" class="ik"></rect><circle cx="26" cy="21" r="16" class="iy im"></circle>' +
    '<path d="M20 22 q6 -9 12 0" class="il" stroke-width="3"></path>',
  game: () => '<rect x="11" y="11" width="30" height="30" rx="4" transform="rotate(45 26 26)" class="ik"></rect><circle cx="33" cy="19" r="12" class="iy im"></circle>' +
    `<g transform="translate(9 9) scale(.34) rotate(45 50 50)" class="in">${SWORD}</g>`,
  web: () => '<circle cx="26" cy="26" r="20" class="iy"></circle><ellipse cx="26" cy="26" rx="9" ry="20" class="ik im"></ellipse>' +
    '<path d="M6 26 H46" class="il" stroke-width="3"></path>',
  video: () => '<circle cx="37" cy="15" r="12" class="iy"></circle><rect x="5" y="13" width="40" height="28" rx="7" class="ik im"></rect>' +
    '<path d="M20 19 L33 27 L20 35 Z" class="in"></path>',
  camera: () => '<rect x="29" y="8" width="13" height="10" rx="2" class="iy"></rect><rect x="5" y="15" width="42" height="29" rx="6" class="ik im"></rect>' +
    '<circle cx="26" cy="30" r="10" class="iy im"></circle><circle cx="26" cy="30" r="4" class="in"></circle>',
};
// Which drawing an app gets, from its Android package name. Anything else gets its first letter on a disc.
function dockArtFor(pkg) {
  const p = String(pkg).toLowerCase();
  if (p.includes('calendar')) return 'calendar';
  if (p.includes('tasks')) return 'tasks';
  if (p.includes('chromecast') || p.includes('nest')) return 'home';
  if (p.includes('hue') || p.includes('lighting')) return 'lights';
  if (p.includes('jagex') || p.includes('runescape')) return 'game';
  if (p.includes('youtube')) return 'video';
  if (p.includes('camera')) return 'camera';
  if (p.includes('chrome') || p.includes('browser') || p.includes('firefox')) return 'web';
  return '';
}
const isGamePkg = (pkg) => dockArtFor(pkg) === 'game';

// ---------- Android app (home-screen shell) ----------
// When the hub runs inside the Tablet Hub Android app, window.HubNative exists and does what a
// web page can't: Google sign-in without the hourly reconnect, opening apps, voice notes.
const NATIVE = window.HubNative || null;
const nativeWaits = {}; let nativeSeq = 0;
window.HubNativeReply = (id, res) => { const f = nativeWaits[id]; if (f) { delete nativeWaits[id]; f(res || {}); } };
function nativeCall(method, ...args) {
  return new Promise((res) => {
    const id = 'n' + (++nativeSeq); nativeWaits[id] = res;
    try { NATIVE[method](id, ...args); } catch (e) { delete nativeWaits[id]; res({ ok: false, error: String(e) }); }
  });
}
if (NATIVE) root.classList.add('native');
function dayLabel(d) {
  const diff = PC.dayDiff(new Date(), d);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  return `${PC.dayName(d)}, ${PC.dateText(d)}`;
}

// ---------- Settings ----------
const DEFAULTS = {
  name: '',
  clientId: '',
  lat: '', lon: '', units: 'fahrenheit',
  autoDim: true,
  grain: true,
  apps: [
    'Calendar | app | com.google.android.calendar',
    'Tasks | app | com.google.android.apps.tasks',
    'Google Home | app | com.google.android.apps.chromecast.app',
    'Hue | app | com.philips.lighting.hue2',
    'RuneScape | app | com.jagex.runescape.android',
    'Chrome | app | com.android.chrome',
    'YouTube | app | com.google.android.youtube',
    'Camera | app | com.sec.android.app.camera',
  ].join('\n'),
  home: [
    'Lights | lights | com.philips.lighting.hue2',
    'Thermostat | heat | com.google.android.apps.chromecast.app',
    'Cameras | camera | com.google.android.apps.chromecast.app',
  ].join('\n'),
  presets: [
    'Tea | 4',
    'Laundry | 45',
    'Focus block | 25',
  ].join('\n'),
  runs: [
    'Herb run | 80',
    'Tree run | 320',
    'Allotment run | 50',
  ].join('\n'),
};
function loadSettings() {
  const saved = store.get('settings', {}) || {};
  // Before 0.3.0 the game runs sat among the timer presets. Move them to their own list once.
  if (saved.presets != null && saved.runs == null) {
    const split = PC.splitRuns(saved.presets);
    saved.presets = split.presets; saved.runs = split.runs;
  }
  delete saved.accent; delete saved.scenes; // the old look's settings
  return Object.assign({}, DEFAULTS, saved);
}
let S = loadSettings();
// This hub's own Google client ID. It's public by design (Google only accepts it from
// https://brentzukowski.github.io), so it lives in the code and never needs pasting.
const CLIENT_ID = '339941377198-heglhric22g8db05rqmuqml5eg6cb1on.apps.googleusercontent.com';
S.clientId = CLIENT_ID;
const lines = (txt) => String(txt || '').split('\n').map((l) => l.split('|').map((p) => p.trim())).filter((p) => p[0]);

function applyLook() { root.classList.toggle('no-grain', S.grain === false); }

// ---------- Fit the print to the screen ----------
// The page is drawn at a fixed size and scaled as one piece, so the poster looks the same on any screen.
// Lying down it is 1280 wide and 720 to 880 tall; standing up it is 800 wide and 1180 to 1420 tall.
let page = 0; let fitW = 0; let fitH = 0; let fitScale = 1;
function fit() {
  const vw = window.innerWidth; const vh = window.innerHeight;
  if (isTyping() && vw === fitW && vh < fitH) { setKeyboard(fitH - vh); return; } // the on-screen keyboard came up: keep the layout as it is
  fitW = vw; fitH = vh;
  const port = vh > vw;
  const W = port ? 800 : 1280; const minH = port ? 1180 : 720; const maxH = port ? 1420 : 880;
  let s = vw / W; let H = vh / s;
  if (H < minH) { H = minH; s = vh / H; } else if (H > maxH) H = maxH;
  root.classList.toggle('port', port);
  root.style.setProperty('--cut', (port ? 0 : Math.max(0, 800 - H)) + 'px'); // how far short of the 800 design height
  const st = $('stage').style;
  st.width = W + 'px'; st.height = H + 'px';
  st.transform = `translate(${(vw - W * s) / 2}px, ${(vh - H * s) / 2}px) scale(${s})`;
  fitScale = s; setKeyboard(0);
  const pages = $('pages'); pages.scrollLeft = page * pages.clientWidth;
  fitClock();
}
const isTyping = () => !!document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName);
// How much of the page the on-screen keyboard covers, in design pixels. The Notes page uses it to keep the last line in view.
function setKeyboard(px) { root.style.setProperty('--kb', Math.round(Math.max(0, px) / fitScale) + 'px'); }
// A four-digit time (10:05) is wider than the space the poster gives the clock, so it is scaled down to fit.
// Widths are in design pixels: 590 lying down (up to the Today column), 744 standing up (the full sheet).
function fitClock() {
  const c = $('clock'); const max = root.classList.contains('port') ? 744 : 590;
  const w = c.offsetWidth; // the unscaled width
  root.style.setProperty('--clockfit', w > max ? (max / w).toFixed(3) : '1');
}

// ---------- Clock, greeting, day or night ----------
let sun = {};        // { rise, set, next } as Dates, from the weather service
let wxCode = null;   // today's weather code, for the snow and rain marks
let lastMinute = -1; let lastDate = -1; let lastMarks = '';
function tickClock(force) {
  const now = new Date();
  const minute = now.getHours() * 60 + now.getMinutes();
  if (!force && minute === lastMinute) return;
  lastMinute = minute;
  const clock = PC.clockText(now);
  $('clock').textContent = clock; $('clockGhost').textContent = clock; $('dockClock').textContent = clock;
  fitClock();
  $('dayName').textContent = PC.dayName(now);
  $('greet').textContent = PC.greetLine(now, S.name);
  $('edition').textContent = PC.edition(now);
  const night = PC.isNight(now, sun.rise, sun.set);
  root.classList.toggle('night', night);
  document.body.classList.toggle('dimmed', !!S.autoDim && (now.getHours() >= 22 || now.getHours() < 6));
  if (now.getDate() !== lastDate) { lastDate = now.getDate(); renderDock(); }
  renderMarks();
  renderToday();
  renderRuns();
}

// ---------- Battery ----------
async function initBattery() {
  if (!navigator.getBattery) return;
  try {
    const b = await navigator.getBattery();
    const show = () => {
      const chip = $('battery'); chip.hidden = false;
      chip.replaceChildren(icon(b.charging ? 'bolt' : 'battery', 22), `${Math.round(b.level * 100)}%`);
    };
    show(); b.addEventListener('levelchange', show); b.addEventListener('chargingchange', show);
  } catch { /* not available */ }
}

// ---------- Weather (Open-Meteo: free, no account, no key) ----------
async function loadWeather() {
  if (!S.lat || !S.lon) { $('wxLine').textContent = 'Set a weather location in Settings.'; return; }
  const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + encodeURIComponent(S.lat) +
    '&longitude=' + encodeURIComponent(S.lon) +
    '&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset' +
    '&timezone=auto&forecast_days=4&temperature_unit=' + (S.units === 'celsius' ? 'celsius' : 'fahrenheit');
  try {
    const r = await fetch(url); if (!r.ok) throw new Error(r.status);
    const w = await r.json(); store.set('weather', w); renderWeather(w);
  } catch { renderWeather(store.get('weather')); }
}
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const asDate = (s) => { const d = s ? new Date(s) : null; return d && !isNaN(d) ? d : null; };
function renderWeather(w) {
  const now = new Date();
  const i = w && w.daily && w.daily.time ? w.daily.time.indexOf(ymd(now)) : -1;
  if (i < 0 || !w.current) { // nothing saved, or what is saved is from another day
    sun = {}; wxCode = null; $('wxLine').textContent = 'No weather yet.';
  } else {
    const d = w.daily;
    sun = { rise: asDate(d.sunrise && d.sunrise[i]), set: asDate(d.sunset && d.sunset[i]), next: asDate(d.sunrise && d.sunrise[i + 1]) };
    wxCode = w.current.weather_code;
    $('wxLine').textContent = PC.weatherLine(w.current.temperature_2m, wxCode, now, sun.rise, sun.set, sun.next);
  }
  tickClock(true);
}
// The weather is printed into the picture: snow is dots, rain is strokes. A clear night gets a few stars.
// Places are in design pixels inside the picture: [across, down]. Upper ones hang from the top edge, lower ones sit on the bottom edge.
const MARKS_LAND = [[690, 318], [610, 330], [1160, 120], [1190, 300], [1100, 50], [560, 440], [470, 430], [250, 440], [120, 470], [590, 468]];
const MARKS_PORT = [[90, 470], [170, 560], [60, 640], [240, 420], [700, 300], [640, 250], [730, 420], [420, 400], [300, 690], [120, 720], [480, 850], [250, 830]];
function renderMarks() {
  const kind = PC.marksFor(wxCode);
  const mode = kind !== 'none' ? kind : root.classList.contains('night') ? 'stars' : 'none';
  if (mode === lastMarks) return;
  lastMarks = mode;
  const box = $('marks'); box.replaceChildren();
  if (mode === 'none') return;
  const add = (pts, cls, height, split) => pts.forEach(([x, y], n) => {
    const size = mode === 'stars' ? 4 + (n % 3) : 7 + (n % 3) * 2;
    let css = `left:${x}px;` + (y < split ? `top:${y}px;` : `bottom:${height - y}px;`);
    if (mode !== 'rain') css += `width:${size}px;height:${size}px;`;
    box.append(el('i', { class: cls + (mode === 'rain' ? ' rain' : ''), style: css }));
  });
  add(MARKS_LAND, 'm-land', 672, 350);
  add(MARKS_PORT, 'm-port', 1132, 700);
}

// ---------- Pages: tabs and swipe ----------
function setPage(i) {
  page = i; store.set('page', i);
  document.querySelectorAll('.tab[data-page]').forEach((t) => {
    const on = +t.dataset.page === i; t.classList.toggle('active', on); t.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  root.classList.toggle('game', i === 3);  // Game mode has its own inks
  root.classList.toggle('inner', i > 0);   // the dock shows the clock on every page but Today
  if (i === 2) renderTimers();
  if (i === 3) renderRuns();
}
function initPages() {
  const pages = $('pages');
  const go = (i, smooth = true) => pages.scrollTo({ left: i * pages.clientWidth, behavior: smooth ? 'smooth' : 'auto' });
  document.querySelectorAll('.tab[data-page]').forEach((t) => t.addEventListener('click', () => go(+t.dataset.page)));
  let frame = 0;
  pages.addEventListener('scroll', () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => { const i = Math.round(pages.scrollLeft / pages.clientWidth); if (i !== page) setPage(i); });
  });
  setPage(Math.min(3, Math.max(0, store.get('page', 0) | 0)));
  go(page, false);
  initPages.go = go;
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
    if (r.ok && r.token) { keepToken(r.token); toast('Signed in. Loading your data.'); refreshAll(); }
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
        toast('Signed in. Loading your data.'); refreshAll();
      },
    });
  }
  tokenClient.requestAccessToken({ prompt: silent ? '' : (store.get('everSignedIn') ? '' : 'consent') });
}
function signOut() {
  if (token && !NATIVE && window.google && google.accounts) google.accounts.oauth2.revoke(token.access_token, () => {});
  token = null; store.set('token', null); store.set('everSignedIn', false); store.set('syncedAt', 0);
  store.set('eventsCache', []); store.set('tasksCache', null); // signed out: nothing of the account stays on the tablet's hub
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
// The notice under Today. It only shows when the data is not live.
function updateSync() {
  const c = $('syncState');
  if (live()) { c.hidden = true; return; }
  c.hidden = false;
  if (store.get('everSignedIn')) {
    const at = store.get('syncedAt', 0);
    c.textContent = at ? `Last checked ${PC.timeText(new Date(at))}. Tap to reconnect.` : 'Tap to reconnect Google.';
    c.onclick = () => signIn(!NATIVE);
  } else {
    c.textContent = 'Sample data. Tap to connect Google.';
    c.onclick = () => signIn();
  }
}

// ---------- Calendar ----------
let events = [];
function sampleEvents() {
  const at = (dayOff, h, m, len, name) => {
    const s = new Date(); s.setDate(s.getDate() + dayOff); s.setHours(h, m, 0, 0);
    return { name, start: s, end: new Date(s.getTime() + len * 60000), allDay: false };
  };
  return [
    at(0, 9, 0, 30, 'Coffee with Sam'),
    at(0, 17, 30, 60, 'Gym'),
    at(0, 19, 0, 120, 'Game night'),
    at(1, 8, 0, 60, 'Dentist'),
    at(2, 12, 0, 60, 'Lunch with family'),
  ];
}
async function loadCalendar() {
  if (!live()) {
    if (!store.get('everSignedIn')) events = sampleEvents();
    else events = (store.get('eventsCache', []) || []).map((x) => Object.assign(x, { start: new Date(x.start), end: new Date(x.end) }));
    return renderAgenda();
  }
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
      }));
    }));
    events = all.flat().sort((a, b) => a.start - b.start);
    store.set('eventsCache', events); store.set('syncedAt', Date.now());
  } catch (e) {
    events = (store.get('eventsCache', []) || []).map((x) => Object.assign(x, { start: new Date(x.start), end: new Date(x.end) }));
  }
  renderAgenda();
}
// The full list (next 7 days), shown when you tap "Today".
function renderAgenda() {
  const list = $('agenda'); list.replaceChildren();
  const now = new Date(); let lastDay = '';
  if (!events.length) list.append(el('li', { class: 'muted' }, 'Nothing in the next 7 days.'));
  for (const e of events) {
    const dl = dayLabel(e.start);
    if (dl !== lastDay) { list.append(el('li', { class: 'day' }, dl)); lastDay = dl; }
    list.append(el('li', { class: 'ev' + (e.end < now ? ' past' : '') },
      el('span', { class: 't' }, e.allDay ? 'All day' : PC.timeText(e.start)),
      el('span', { class: 'n' }, e.name)));
  }
  renderToday();
}
// The Today block in the sun, and the highlighted "what's next" line under the date.
function renderToday() {
  const now = new Date();
  $('nextLine').textContent = PC.nextLine(events, now);
  const t = PC.todayRows(events, now, 3);
  const ol = $('todayRows'); ol.replaceChildren();
  for (const r of t.rows) {
    ol.append(el('li', { class: (r.past ? 'past' : '') + (r.hot ? ' hot' : '') }, el('span', { class: 't' }, r.time), el('span', { class: 'n' }, r.name)));
  }
  if (!t.rows.length) ol.append(el('li', { class: 'empty' }, 'Nothing on. The day is yours.'));
  const more = $('todayMore'); more.hidden = !t.more; more.textContent = `+${t.more} more today`;
  const later = PC.laterLine(events, now); const ll = $('laterLine'); ll.hidden = !later;
  if (later) ll.replaceChildren(el('b', {}, later.day), ` ${later.time ? later.time + ' ' : ''}${later.name}`);
}

// ---------- Tasks ----------
let taskLists = []; let tasks = []; let listId = store.get('taskList', '');
const SAMPLE_TASKS = [
  { id: 's1', title: 'Take out recycling', status: 'needsAction' },
  { id: 's2', title: 'Order printer ink', status: 'needsAction', due: new Date().toISOString() },
  { id: 's3', title: 'Call the vet', status: 'completed' },
];
async function loadTasks() {
  if (!live()) {
    const kept = store.get('everSignedIn') ? store.get('tasksCache', null) : null;
    if (kept && kept.lists) { // the sign-in lapsed: show what was there at the last check, not sample data
      taskLists = kept.lists; listId = kept.listId; tasks = kept.tasks || [];
    } else {
      taskLists = [{ id: 'sample', title: 'Sample list' }]; listId = 'sample';
      tasks = (store.get('sampleTasks', SAMPLE_TASKS) || []).map((t) => Object.assign(t, { title: String(t.title).replace(/^Sample: /, '') }));
    }
    return renderTasks();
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
    store.set('tasksCache', { lists: taskLists, listId, tasks });
  } catch { /* keep what we have */ }
  renderTasks();
}
function renderTasks() {
  const open = tasks.filter((t) => t.status !== 'completed');
  // On the print: the first three still to do.
  const rows = $('todoRows'); rows.replaceChildren();
  for (const t of open.slice(0, 3)) {
    const li = el('li', {}, el('button', { type: 'button', 'aria-label': 'Mark done: ' + t.title, onclick: () => {
      if (li.classList.contains('done')) return;
      li.classList.add('done'); li.querySelector('.box').append(icon('tick', 16, 4)); // show the tick for a moment, then it leaves the list
      setTimeout(() => toggleTask(t), 450);
    } }, el('span', { class: 'box' }), el('span', { class: 'n' }, t.title)));
    rows.append(li);
  }
  if (!open.length) rows.append(el('li', { class: 'empty' }, 'All done. Nice.'));
  const more = $('todoMore'); more.hidden = open.length <= 3; more.textContent = `+${open.length - 3} more`;
  // In the sheet: the whole list.
  const sel = $('taskList'); sel.replaceChildren(...taskLists.map((l) => el('option', { value: l.id }, l.title)));
  sel.value = listId;
  const ul = $('tasks'); ul.replaceChildren();
  const doneRecent = tasks.filter((t) => t.status === 'completed').slice(0, 5);
  for (const t of [...open, ...doneRecent]) {
    const done = t.status === 'completed';
    ul.append(el('li', { class: 'task' + (done ? ' done' : '') },
      el('button', { class: 'check', type: 'button', 'aria-label': done ? 'Mark not done' : 'Mark done', onclick: () => toggleTask(t) }, done ? icon('tick', 18, 4) : null),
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
let notesDirty = false; // typed since the last save to Drive
function initNotes() {
  const ta = $('notes'); ta.value = store.get('notes', '');
  ta.addEventListener('input', () => {
    store.set('notes', ta.value); store.set('notesAt', Date.now()); notesDirty = true;
    $('notesState').textContent = 'Saved on tablet';
    clearTimeout(notesTimer); notesTimer = setTimeout(pushNotes, 2500);
  });
  // Voice notes with the browser's speech recognition (Chrome on Android supports it)
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const mic = $('micBtn'); mic.append(icon('mic', 30));
  const addSaid = (said) => {
    const now = new Date();
    const stamp = `${PC.dayName(now).slice(0, 3)} ${PC.timeText(now)}`;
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
  if (!SR) { mic.parentElement.hidden = true; return; }
  let rec = null;
  const listening = (on) => {
    mic.classList.toggle('on', on); mic.setAttribute('aria-label', on ? 'Stop listening' : 'Say a note');
    $('micLabel').textContent = on ? 'Listening. Tap to stop.' : 'Say a note';
  };
  mic.addEventListener('click', () => {
    if (rec) { rec.stop(); return; }
    rec = new SR(); rec.lang = navigator.language || 'en-US'; rec.interimResults = false;
    rec.onresult = (ev) => {
      const said = [...ev.results].map((r) => r[0].transcript).join(' ').trim();
      if (said) addSaid(said);
    };
    rec.onend = () => { rec = null; listening(false); };
    rec.onerror = () => { rec = null; listening(false); };
    try { rec.start(); listening(true); } catch { rec = null; toast('Voice notes are not available here'); }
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
    if ($('notes').value === body) notesDirty = false;
    $('notesState').textContent = 'Synced to Google Drive';
  } catch { $('notesState').textContent = 'Saved on tablet (sync paused)'; }
}

// ---------- Home buttons and the dock ----------
// An Android "intent" link opens an installed app by its package name.
const appLink = (pkg) => `intent:#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=${encodeURIComponent(pkg)};end`;
function openApp(e, pkg) {
  if (!NATIVE) return; // the browser follows the intent: link instead
  e.preventDefault();
  if (!NATIVE.launchApp(pkg)) toast('That app is not installed');
}
const HOME_ICONS = { lights: 'bulb', heat: 'thermo', camera: 'camera' };
function renderHome() {
  const box = $('homeBtns'); box.replaceChildren();
  for (const [name, kind, pkg] of lines(S.home)) {
    if (!pkg) continue;
    box.append(el('a', { class: 'pill', href: appLink(pkg), onclick: (e) => openApp(e, pkg) }, icon(HOME_ICONS[kind] || 'home', 22), name));
  }
  // Until the hub can switch lights and set the heat itself, say plainly what these buttons do.
  $('homeNote').textContent = box.children.length ? 'For now these open the Hue and Google Home apps.' : 'Add home buttons in Settings.';
}
function renderDock() {
  const la = $('launch'); la.replaceChildren();
  let game = null;
  for (const [name, , pkg] of lines(S.apps)) {
    if (!pkg) continue;
    if (!game && isGamePkg(pkg)) game = { name, pkg };
    if (la.children.length >= 8) continue;
    const art = dockArtFor(pkg);
    const a = el('a', { class: 'app', href: appLink(pkg), title: name, 'aria-label': name, onclick: (e) => openApp(e, pkg) });
    if (art) a.append(svg('0 0 52 52', 52, DOCK_ART[art](new Date().getDate())));
    else a.append(el('span', { class: 'letter' }, name.slice(0, 1).toUpperCase()));
    la.append(a);
  }
  // The big Play disc in Game mode opens the first game in the dock list.
  const play = $('playBtn');
  if (game) {
    play.href = appLink(game.pkg); play.onclick = (e) => openApp(e, game.pkg);
    $('playName').textContent = game.name;
  } else {
    play.href = '#'; play.onclick = (e) => { e.preventDefault(); openSettings(); };
    $('playName').textContent = 'Add your game to the dock apps in Settings';
  }
}

// ---------- Timers and game runs (kept on the tablet; survive closing the app) ----------
let timers = store.get('timers', []) || []; // { id, name, end, total, rang, kind } where kind 'run' is a game run
const saveTimers = () => store.set('timers', timers);
const minsText = (m) => { const h = Math.floor(m / 60); return h ? `${h} h${m % 60 ? ' ' + (m % 60) + ' min' : ''}` : `${m} min`; };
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
    p.append(el('button', { class: 'pill', type: 'button', onclick: () => startTimer(name, m) }, name, el('small', {}, minsText(m))));
  }
  if (!p.children.length) p.append(el('button', { class: 'pill', type: 'button', onclick: openSettings }, 'Add timer presets in Settings'));
}
function startTimer(name, mins, kind) {
  if (kind === 'run') timers = timers.filter((t) => !(t.kind === 'run' && t.name === name)); // one of each run at a time
  timers.push({ id: Date.now(), name, end: Date.now() + mins * 60000, total: mins * 60000, rang: false, kind: kind || '' });
  saveTimers(); renderTimers(); renderRuns(); updateBadges(); toast(`${name} started`);
}
function dropTimer(id) { timers = timers.filter((x) => x.id !== id); saveTimers(); renderTimers(); renderRuns(); updateBadges(); }
// Each timer is two discs. They start apart and slide together; when they line up exactly, it is done.
// The pink disc sits `reach` pixels away at the start, scaled by the share of time still left: offset = reach x left / total.
function markStyle(left, total, reach, dx, dy) {
  const d = total > 0 ? reach * Math.min(1, Math.max(0, left / total)) : 0;
  return `transform:translate(${(dx * d).toFixed(1)}px,${(dy * d).toFixed(1)}px)`;
}
function renderTimers() {
  const ul = $('timers'); ul.replaceChildren();
  const now = Date.now();
  const mine = timers.filter((t) => t.kind !== 'run');
  for (const t of mine) {
    const left = Math.max(0, t.end - now);
    ul.append(el('li', { class: 'trow' + (left ? '' : ' done'), 'data-id': t.id },
      el('span', { class: 'mark' }, el('i', { class: 'p', style: markStyle(left, t.total, 40, 0.78, 0.62) }), el('i', { class: 'y' })),
      el('span', { class: 'time' }, left ? PC.leftClock(left) : 'Done'),
      el('div', { class: 'what' }, el('div', { class: 'tname' }, t.name), el('div', { class: 'tends' }, (left ? 'ends ' : 'ended ') + PC.timeText(new Date(t.end)))),
      el('button', { class: 'pill', type: 'button', onclick: () => dropTimer(t.id) }, left ? 'Stop' : 'Clear')));
  }
  if (!mine.length) ul.append(el('li', { class: 'empty' }, 'No timers running. Tap one below to start it.'));
}
function renderRuns() {
  const ul = $('runs'); if (!ul) return;
  ul.replaceChildren();
  const now = Date.now();
  for (const [name, mins] of lines(S.runs)) {
    const m = parseFloat(mins); if (!(m > 0)) continue;
    const t = timers.find((x) => x.kind === 'run' && x.name === name);
    const left = t ? Math.max(0, t.end - now) : 0;
    const state = !t ? 'idle' : left ? 'going' : 'ready';
    const words = state === 'idle' ? `Takes ${minsText(m)}` : state === 'going' ? `${PC.leftWords(left)} left, ready ${PC.timeText(new Date(t.end))}` : 'Ready now';
    ul.append(el('li', { class: 'trow' },
      el('span', { class: 'mark' }, el('i', { class: 'p', style: state === 'idle' ? markStyle(1, 1, 26, 1, 0.5) : markStyle(left, t.total, 26, 1, 0.5) }), el('i', { class: 'y' })),
      el('div', { class: 'what' }, el('div', { class: 'tname' }, name), el('div', { class: 'tends' + (state === 'ready' ? ' ready' : '') }, words)),
      el('button', { class: 'pill' + (state === 'going' ? '' : ' fill'), type: 'button', onclick: () => (state === 'going' ? dropTimer(t.id) : startTimer(name, m, 'run')) },
        state === 'idle' ? 'Start' : state === 'going' ? 'Stop' : 'Start again')));
  }
  if (!ul.children.length) ul.append(el('li', { class: 'empty' }, 'No runs yet. Add them in Settings.'));
}
function updateBadges() {
  const now = Date.now();
  const going = timers.filter((t) => t.kind !== 'run' && t.end > now).length;
  const ready = timers.filter((t) => t.kind === 'run' && t.end <= now).length;
  const tb = $('timerBadge'); tb.hidden = !going; tb.textContent = going;
  const rb = $('runBadge'); rb.hidden = !ready; rb.textContent = ready;
}
// Once a second: ring anything that just finished. The Timers page is only redrawn while it is showing,
// and then only its numbers and discs change, so a tap on Stop is never lost.
function tickTimers() {
  const now = Date.now(); let rang = false;
  for (const t of timers) {
    if (t.end <= now && !t.rang) {
      t.rang = true; rang = true; chime();
      toast(t.kind === 'run' ? `${t.name} is ready` : `${t.name} is done`, 6000);
    }
  }
  if (rang) { saveTimers(); renderTimers(); renderRuns(); updateBadges(); return; }
  if (page !== 2 || document.hidden) return;
  for (const row of $('timers').querySelectorAll('.trow:not(.done)')) {
    const t = timers.find((x) => String(x.id) === row.dataset.id); if (!t) continue;
    const left = Math.max(0, t.end - now);
    row.querySelector('.time').textContent = PC.leftClock(left);
    row.querySelector('.mark .p').style.cssText = markStyle(left, t.total, 40, 0.78, 0.62);
  }
}

// ---------- Sheets and Settings ----------
function openSettings() {
  const f = $('settingsForm');
  for (const k of ['name', 'clientId', 'lat', 'lon', 'apps', 'home', 'presets', 'runs']) f.elements[k].value = S[k] || '';
  f.elements.autoDim.checked = !!S.autoDim; f.elements.grain.checked = S.grain !== false;
  for (const r of f.elements.units) r.checked = r.value === S.units;
  $('settings').showModal();
}
function initSheets() {
  $('openSettings').append(icon('sliders', 26));
  $('openSettings').addEventListener('click', openSettings);
  $('hubVersion').textContent = 'Tablet Hub ' + VERSION;
  $('settings').addEventListener('close', () => {
    if ($('settings').returnValue !== 'save') return;
    const f = $('settingsForm');
    for (const k of ['name', 'lat', 'lon', 'apps', 'home', 'presets', 'runs']) S[k] = f.elements[k].value.trim();
    S.autoDim = f.elements.autoDim.checked; S.grain = f.elements.grain.checked; S.units = f.elements.units.value;
    S.clientId = CLIENT_ID;
    store.set('settings', S);
    applyLook(); renderHome(); renderDock(); renderPresets(); renderRuns(); tickClock(true); loadWeather();
    toast('Saved');
  });
  $('signIn').addEventListener('click', () => signIn());
  $('signOut').addEventListener('click', signOut);
  $('useLocation').addEventListener('click', () => {
    if (!navigator.geolocation) return toast('Location not available');
    navigator.geolocation.getCurrentPosition((p) => {
      const f = $('settingsForm');
      // Two decimals is about 1 km: plenty for weather, and less exact than a home address.
      f.elements.lat.value = p.coords.latitude.toFixed(2);
      f.elements.lon.value = p.coords.longitude.toFixed(2);
    }, () => toast('Location was not allowed'));
  });

  // The 7-day list and the full to-do list open from the print's headings.
  const agenda = $('agendaSheet'); const todo = $('tasksSheet');
  $('openAgenda').addEventListener('click', () => agenda.showModal());
  $('todayMore').addEventListener('click', () => agenda.showModal());
  $('openTasks').addEventListener('click', () => todo.showModal());
  $('todoMore').addEventListener('click', () => todo.showModal());
  $('addTaskBtn').append(icon('plus', 24, 3));
  $('addTaskBtn').addEventListener('click', () => { todo.showModal(); $('newTask').focus(); });
  document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
  // A tap on the dimmed area outside a sheet closes it (not Settings, so typed changes are not lost by a stray tap).
  for (const d of [agenda, todo, $('drawer')]) d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  $('addTaskForm').addEventListener('submit', (e) => {
    e.preventDefault(); const v = $('newTask').value.trim(); if (!v) return;
    $('newTask').value = ''; addTask(v);
  });
  $('taskList').addEventListener('change', (e) => { listId = e.target.value; store.set('taskList', listId); loadTasks(); });

  // Tapping the edition number checks for new data now.
  $('edition').addEventListener('click', () => { toast('Checking for new data'); refreshAll(); loadWeather(); checkForUpdate(true); });
  $('editRuns').addEventListener('click', openSettings);
  $('playIcon').append(svg('0 0 100 100', 96, SWORD, { fill: 'currentColor' }));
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
    const pic = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(iconCache[a.pkg])
      ? el('img', { src: iconCache[a.pkg], alt: '' }) : el('span', { class: 'e' }, a.label.slice(0, 1).toUpperCase());
    const pin = el('button', { class: 'pin', type: 'button', title: 'Add to the dock list', 'aria-label': 'Add ' + a.label + ' to the dock list' }, pinned.has(a.pkg) ? '★' : '☆');
    pin.addEventListener('click', (e) => {
      e.stopPropagation();
      if (pinned.has(a.pkg)) return toast('Already in the dock list (remove it in Settings)');
      const label = a.label.replace(/[|\n]/g, ' ');
      S.apps = (S.apps ? S.apps.replace(/\s*$/, '\n') : '') + `${label} | app | ${a.pkg}`;
      store.set('settings', S); renderDock(); renderDrawer(); toast(label + ' added to the dock list');
    });
    grid.append(el('div', { class: 'drawer-app', role: 'button', tabindex: '0', onclick: () => { $('drawer').close(); if (!NATIVE.launchApp(a.pkg)) toast('Could not open it'); } },
      pic, el('span', {}, a.label), pin));
  }
}
function initNative() {
  $('allApps').prepend(icon('grid', 24));
  $('allApps').addEventListener('click', openDrawer);
  $('drawerSearch').addEventListener('input', renderDrawer);
  $('drawerClose').addEventListener('click', () => $('drawer').close());
  $('appVersion').textContent = 'Android app ' + NATIVE.version();
  $('homeApp').addEventListener('click', () => NATIVE.openHomeSettings());
  // Home button while the hub is open: close panels, go to the first page.
  window.addEventListener('hubhome', () => {
    document.querySelectorAll('dialog[open]').forEach((d) => d.close());
    initPages.go(0);
  });
  // Back button: close the top panel if one is open; otherwise do nothing (it's the home screen).
  window.addEventListener('hubback', () => { const d = [...document.querySelectorAll('dialog[open]')].pop(); if (d) d.close(); });
  window.addEventListener('hubresume', () => { allApps = null; tickClock(true); checkForUpdate(); });
  window.addEventListener('hubtoast', (e) => toast(e.detail));
}

// ---------- Self-update ----------
// The hub is a home screen, and Android never closes a home screen, so without this the page would stay on
// whatever version it first loaded. version.json is a tiny file that names the published version. When it
// differs from the version running here, the hub fetches the new files and reloads itself.
// It checks when you come back to the hub, every 30 minutes, and when you tap the edition number.
const CODE_FILES = ['./', 'index.html', 'styles.css', 'print-core.js', 'app.js', 'manifest.webmanifest'];
let updateCheckedAt = 0;
async function checkForUpdate(force) {
  const now = Date.now();
  if (location.protocol === 'file:' || (!force && now - updateCheckedAt < 2 * 60000)) return;
  updateCheckedAt = now;
  let latest = '';
  try {
    const r = await fetch('version.json', { cache: 'no-store' });
    if (r.ok) latest = String((await r.json()).version || '');
  } catch { return; } // offline, or the file is not there: nothing to do
  if (!PC.shouldUpdate(VERSION, latest, store.get('updateTried', null), now)) return;
  if (isTyping() || document.querySelector('dialog[open]')) { updateCheckedAt = 0; return; } // not while you are in the middle of something
  store.set('updateTried', { version: latest, at: now });
  if (notesDirty) { try { await pushNotes(); } catch { /* the note is saved on the tablet either way */ } }
  // Fetch the new files past the browser's own short-term copy, so the reload cannot bring the old ones back.
  try { await Promise.all(CODE_FILES.map((f) => fetch(f, { cache: 'reload' }))); } catch { /* the reload still tries */ }
  location.reload();
}
function announceUpdate() {
  const tried = store.get('updateTried', null);
  if (tried && tried.version === VERSION) { store.set('updateTried', null); toast('Updated to version ' + VERSION, 5000); }
}

// ---------- Start ----------
async function refreshAll() {
  await ensureToken();
  updateSync();
  await Promise.all([loadCalendar(), loadTasks(), pullNotes()]);
  updateSync();
}
function start() {
  applyLook(); fit(); initPages(); initSheets(); initNotes(); initBattery();
  renderHome(); renderPresets(); renderTimers(); updateBadges();
  renderWeather(store.get('weather'));   // also draws the clock, the dock and the runs
  if (!S.lat || !S.lon) $('wxLine').textContent = 'Set a weather location in Settings.';
  window.addEventListener('resize', fit);
  // Some browsers lay the keyboard over the page instead of resizing it; this catches that case.
  if (window.visualViewport) window.visualViewport.addEventListener('resize', () => {
    if (window.innerHeight === fitH) setKeyboard(isTyping() ? window.innerHeight - window.visualViewport.height : 0);
  });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitClock); // measure again once the poster font is in
  setInterval(tickClock, 5000);          // only redraws when the minute changes
  setInterval(tickTimers, 1000);
  setInterval(updateBadges, 15000);
  loadWeather(); setInterval(loadWeather, 30 * 60000);
  refreshAll(); setInterval(() => (live() || NATIVE) && refreshAll(), 5 * 60000);
  // Refresh when you come back to the app
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { tickClock(true); renderTimers(); checkForUpdate(); if (live() || NATIVE) refreshAll(); else updateSync(); } });
  if (NATIVE) initNative();
  announceUpdate(); setTimeout(checkForUpdate, 8000); setInterval(checkForUpdate, 30 * 60000);
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
start();
