/* Tablet Hub: one-page home hub. Plain JavaScript, no build step.
 * Data comes from Google Calendar, Google Tasks and Google Drive (notes) once
 * you sign in; until then it shows made-up sample data and says so.
 * The look is the "Console": see styles.css. The wording and sums live in print-core.js. */
'use strict';

const VERSION = '0.4.0';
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
  cam: '<rect x="3" y="7" width="12" height="10" rx="2"></rect><path d="M15 11l6-3v8l-6-3"></path>',
  home: '<path d="M4 11l8-7 8 7v9H4zM10 20v-6h4v6"></path>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"></rect><path d="M5 11a7 7 0 0 0 14 0M12 18v3"></path>',
  plus: '<path d="M12 5v14M5 12h14"></path>',
  tick: '<path d="M5 12.5l4.5 4.5L19 7"></path>',
  x: '<path d="M6 6l12 12M18 6L6 18"></path>',
  power: '<path d="M12 3v8M6.5 6.5a8 8 0 1 0 11 0"></path>',
  calendar: '<rect x="4" y="5" width="16" height="15" rx="2"></rect><path d="M8 3v4M16 3v4M4 10h16"></path>',
  tasks: '<circle cx="12" cy="12" r="9"></circle><path d="M8 12.5l3 3 5-6.5"></path>',
  globe: '<circle cx="12" cy="12" r="9"></circle><path d="M3 12h18M12 3c3.2 3 3.2 15 0 18M12 3c-3.2 3-3.2 15 0 18"></path>',
  video: '<rect x="3" y="5" width="18" height="14" rx="3"></rect><path d="M10 9l5 3-5 3z"></path>',
  sword: '<path d="M20.5 3.5l-4.2.7-8.8 8.8 3.5 3.5 8.8-8.8z"></path><path d="M5.5 11l7.5 7.5M8.7 15.3L4 20"></path>',
};
const SVGNS = 'http://www.w3.org/2000/svg';
function icon(name, size = 24, width = 2.2) {
  const s = document.createElementNS(SVGNS, 'svg');
  const attrs = { viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': 'true', fill: 'none', stroke: 'currentColor',
    'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
  for (const [k, v] of Object.entries(attrs)) s.setAttribute(k, v);
  s.innerHTML = ICONS[name] || ICONS.grid;
  return s;
}
// Which drawing a dock app gets, from its Android package name. Simple line drawings, not app logos.
// Anything else gets its first letter.
function dockIconFor(pkg) {
  const p = String(pkg).toLowerCase();
  if (p.includes('calendar')) return 'calendar';
  if (p.includes('tasks')) return 'tasks';
  if (p.includes('chromecast') || p.includes('nest')) return 'home';
  if (p.includes('hue') || p.includes('lighting')) return 'bulb';
  if (p.includes('jagex') || p.includes('runescape')) return 'sword';
  if (p.includes('youtube')) return 'video';
  if (p.includes('camera')) return 'camera';
  if (p.includes('chrome') || p.includes('browser') || p.includes('firefox')) return 'globe';
  return '';
}
const isGamePkg = (pkg) => dockIconFor(pkg) === 'sword';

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
  clientId: '',
  lat: '', lon: '', units: 'fahrenheit',
  autoDim: true,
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
  delete saved.accent; delete saved.scenes; // settings of the first look
  return Object.assign({}, DEFAULTS, saved);
}
let S = loadSettings();
// This hub's own Google client ID. It's public by design (Google only accepts it from
// https://brentzukowski.github.io), so it lives in the code and never needs pasting.
const CLIENT_ID = '339941377198-heglhric22g8db05rqmuqml5eg6cb1on.apps.googleusercontent.com';
S.clientId = CLIENT_ID;
const lines = (txt) => String(txt || '').split('\n').map((l) => l.split('|').map((p) => p.trim())).filter((p) => p[0]);

// ---------- Fit the faceplate to the screen ----------
// The screen is drawn at a fixed size and scaled as one piece, so it looks the same on any screen.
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
  const st = $('stage').style;
  st.width = W + 'px'; st.height = H + 'px';
  st.transform = `translate(${(vw - W * s) / 2}px, ${(vh - H * s) / 2}px) scale(${s})`;
  fitScale = s; setKeyboard(0);
  const pages = $('pages'); pages.scrollLeft = page * pages.clientWidth;
  fitClock(); renderRuler(); renderTasks(); renderOutlook();
}
const isTyping = () => !!document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName);
// How much of the page the on-screen keyboard covers, in design pixels. The Notes page uses it to keep the last line in view.
function setKeyboard(px) { root.style.setProperty('--kb', Math.round(Math.max(0, px) / fitScale) + 'px'); }
// A four-digit time (12:47) is wider than a three-digit one. If it would not fit its module, the clock is scaled down to fit.
function fitClock() {
  const c = $('clock'); root.style.setProperty('--clockfit', '1');
  const max = c.parentElement.clientWidth - 64; // the module's width less its 32 px padding on each side
  const w = c.offsetWidth;
  if (w > max && max > 0) root.style.setProperty('--clockfit', (max / w).toFixed(3));
}

// ---------- Clock and the day ruler ----------
let sun = {};        // { rise, set, next } as Dates, from the weather service
let lastMinute = -1; let lastDate = -1;
function tickClock(force) {
  const now = new Date();
  const minute = now.getHours() * 60 + now.getMinutes();
  if (!force && minute === lastMinute) return;
  lastMinute = minute;
  $('clockT').textContent = PC.clockText(now); $('clockAp').textContent = now.getHours() < 12 ? 'AM' : 'PM';
  fitClock();
  $('dateLine').textContent = PC.shortDate(now);
  document.body.classList.toggle('dimmed', !!S.autoDim && (now.getHours() >= 22 || now.getHours() < 6));
  if (now.getDate() !== lastDate) { lastDate = now.getDate(); renderOutlook(); }
  renderToday();
  renderRuns();
}
// The ruler's fixed marks: a tick every half hour from 6 am to midnight, a label every two hours.
// Position along the ruler in percent = (hour - 6) / 18 x 100.
function initRuler() {
  const box = $('rulerTicks');
  for (let h = 6; h <= 24; h += 0.5) {
    const left = `left:${((h - 6) / 18 * 100).toFixed(3)}%`;
    box.append(el('i', { class: h % 1 ? '' : 'h', style: left }));
    if (h % 2 === 0) box.append(el('em', { style: left }, h === 6 ? '6 am' : h === 12 ? 'noon' : h === 18 ? '6 pm' : String(h % 12 || 12)));
  }
}
function renderRuler() {
  const now = new Date();
  const wide = $('ruler').clientWidth || 820;
  const blocks = $('rulerBlocks'); blocks.replaceChildren();
  for (const b of PC.rulerBlocks(events, now)) {
    const px = b.width / 100 * wide;
    const roomy = px >= 36 && !b.past; // a block narrower than 36 px shows no name; a long name is cut with "..."
    blocks.append(el('b', { class: (b.past ? 'past ' : '') + (!roomy ? 'tight' : px < 60 ? 'snug' : ''), style: `left:${b.left.toFixed(3)}%;width:${b.width.toFixed(3)}%`, title: b.name }, roomy ? b.name : null));
  }
  const s = $('rulerSun'); s.hidden = !sun.set;
  if (sun.set) s.style.left = PC.rulerPct(sun.set, now).toFixed(3) + '%';
  $('rulerNow').style.left = PC.rulerPct(now, now).toFixed(3) + '%';
  $('rulerTime').textContent = PC.clockText(now);
}

// ---------- Battery ----------
async function initBattery() {
  if (!navigator.getBattery) return;
  try {
    const b = await navigator.getBattery();
    const show = () => {
      const chip = $('battery'); chip.hidden = false;
      chip.replaceChildren(icon(b.charging ? 'bolt' : 'battery', 20), `${Math.round(b.level * 100)}%`);
    };
    show(); b.addEventListener('levelchange', show); b.addEventListener('chargingchange', show);
  } catch { /* not available */ }
}

// ---------- Weather (Open-Meteo: free, no account, no key) ----------
async function loadWeather() {
  if (!S.lat || !S.lon) return renderWeather(null);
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
let weather = null;
function renderWeather(w) {
  const now = new Date();
  const i = w && w.daily && w.daily.time ? w.daily.time.indexOf(ymd(now)) : -1;
  if (i < 0 || !w.current) { // nothing saved, or what is saved is from another day
    sun = {}; weather = null;
    $('wxLine').textContent = S.lat && S.lon ? 'No weather yet' : 'Set weather in Settings';
  } else {
    const d = w.daily; weather = w;
    sun = { rise: asDate(d.sunrise && d.sunrise[i]), set: asDate(d.sunset && d.sunset[i]), next: asDate(d.sunrise && d.sunrise[i + 1]) };
    $('wxLine').textContent = `${Math.round(w.current.temperature_2m)}° ${PC.weatherWord(w.current.weather_code)}`;
  }
  renderOutlook();
  tickClock(true);
}
// Today and the next two days (one fewer standing up, where the module is shorter), and the next sunrise or sunset.
function renderOutlook() {
  const now = new Date();
  const ul = $('outlook'); ul.replaceChildren();
  for (const r of PC.outlook(weather, now, root.classList.contains('port') ? 2 : 3)) {
    ul.append(el('li', {}, el('span', { class: 'd' }, r.day), el('span', { class: 'w' }, r.word), el('span', { class: 'hi' }, r.hi + '°'), el('span', { class: 'lo' }, r.lo + '°')));
  }
  if (!ul.children.length) ul.append(el('li', { class: 'empty' }, S.lat && S.lon ? 'No weather yet.' : 'Set a weather location in Settings.'));
  let line = '';
  if (sun.rise && now < sun.rise) line = 'Sunrise ' + PC.timeText(sun.rise);
  else if (sun.set && now < sun.set) line = 'Sunset ' + PC.timeText(sun.set);
  else if (sun.next) line = 'Sunrise ' + PC.timeText(sun.next);
  $('sunLine').textContent = line;
}

// ---------- Pages: tabs and swipe ----------
const LAST_PAGE = 2;
function setPage(i) {
  page = i; store.set('page', i);
  document.querySelectorAll('.tab[data-page]').forEach((t) => {
    const on = +t.dataset.page === i; t.classList.toggle('active', on); t.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  if (i === 0) { renderTimers(); loadLights(); }
  if (i === 2) renderRuns();
  updateBadges();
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
  setPage(Math.min(LAST_PAGE, Math.max(0, store.get('page', 0) | 0)));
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
// Top right: whether the calendar and to-dos are live. A second, fuller line sits under the clock when they are not.
function updateSync() {
  const c = $('syncState'); const note = $('syncNote');
  const dot = (off) => el('i', { class: 'dot' + (off ? ' off' : '') });
  if (live()) {
    c.replaceChildren(dot(false), 'Google live'); note.hidden = true;
    c.onclick = () => { toast('Checking for new data'); refreshAll(); loadWeather(); loadLights(); checkForUpdate(true); };
    return;
  }
  note.hidden = false;
  if (store.get('everSignedIn')) {
    const at = store.get('syncedAt', 0);
    c.replaceChildren(dot(true), 'Reconnect');
    note.textContent = at ? `Last checked ${PC.timeText(new Date(at))}. Tap to reconnect.` : 'Tap to reconnect Google.';
    c.onclick = note.onclick = () => signIn(!NATIVE);
  } else {
    c.replaceChildren(dot(true), 'Sample data');
    note.textContent = 'Sample data. Tap to connect Google.';
    c.onclick = note.onclick = () => signIn();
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
// The full list (next 7 days), shown when you tap the date.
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
// Under the clock: what is next, then the two things after it. The ruler shows the same day as blocks.
function renderToday() {
  const now = new Date();
  const p = PC.nextParts(events, now);
  $('nextTitle').textContent = p.title; $('nextSub').textContent = p.sub;
  $('thenRows').replaceChildren(...PC.thenRows(events, now, 2).map((r) => el('li', {}, el('span', { class: 'w' }, r.when), el('span', { class: 'n' }, r.name))));
  renderRuler();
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
function dueText(due) {
  const diff = PC.dayDiff(new Date(), new Date(due.slice(0, 10) + 'T12:00'));
  return diff < 0 ? 'Late' : diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : PC.shortDate(new Date(due.slice(0, 10) + 'T12:00'));
}
function renderTasks() {
  const open = tasks.filter((t) => t.status !== 'completed');
  const doneRecent = tasks.filter((t) => t.status === 'completed').slice(0, 5);
  // On the screen: as many rows as the module has room for (50 px each). Open ones first, then recently done ones.
  const rows = $('todoRows'); const more = $('todoMore');
  rows.replaceChildren(); more.hidden = true;
  let room = Math.max(1, Math.floor(rows.clientHeight / 50));
  if (open.length > room) { more.hidden = false; room = Math.max(1, Math.floor(rows.clientHeight / 50)); more.textContent = `+${open.length - room} more`; }
  for (const t of [...open, ...doneRecent].slice(0, room)) {
    const done = t.status === 'completed';
    const li = el('li', { class: done ? 'done' : '' }, el('button', { type: 'button', 'aria-label': (done ? 'Mark not done: ' : 'Mark done: ') + t.title, onclick: () => {
      if (done) return toggleTask(t);
      if (li.classList.contains('done')) return;
      li.classList.add('done'); li.querySelector('.sq').append(icon('tick', 18, 3.4)); // show the tick for a moment before the list reorders
      setTimeout(() => toggleTask(t), 450);
    } }, el('span', { class: 'sq' }, done ? icon('tick', 18, 3.4) : null), el('span', { class: 'n' }, t.title),
    !done && t.due ? el('span', { class: 'due' }, dueText(t.due)) : null));
    rows.append(li);
  }
  if (!tasks.length) rows.append(el('li', { class: 'empty' }, 'Nothing to do. Tap Add to start a list.'));
  $('todoCount').textContent = open.length ? `${open.length} open` : tasks.length ? 'All done' : '';
  // In the sheet: the whole list.
  const sel = $('taskList'); sel.replaceChildren(...taskLists.map((l) => el('option', { value: l.id }, l.title)));
  sel.value = listId;
  const ul = $('tasks'); ul.replaceChildren();
  for (const t of [...open, ...doneRecent]) {
    const done = t.status === 'completed';
    ul.append(el('li', { class: 'task' + (done ? ' done' : '') },
      el('button', { class: 'check', type: 'button', 'aria-label': done ? 'Mark not done' : 'Mark done', onclick: () => toggleTask(t) }, done ? icon('tick', 18, 3.4) : null),
      el('span', { class: 'tt' }, t.title),
      t.due && !done ? el('span', { class: 'due' }, dueText(t.due)) : null));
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
  const mic = $('micBtn'); mic.prepend(icon('mic', 20));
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
  if (!SR) { mic.hidden = true; return; }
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

// ---------- Home keys and the dock ----------
// An Android "intent" link opens an installed app by its package name.
const appLink = (pkg) => `intent:#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=${encodeURIComponent(pkg)};end`;
function openApp(e, pkg) {
  if (!NATIVE) return; // the browser follows the intent: link instead
  e.preventDefault();
  if (!NATIVE.launchApp(pkg)) toast('That app is not installed');
}
const appKey = (pkg, cls, ...kids) => el('a', { class: cls, href: appLink(pkg), onclick: (e) => openApp(e, pkg) }, ...kids);
const HOME_ICONS = { heat: 'thermo', camera: 'cam' };
let lightsPkg = ''; // the lights app named in the Home keys setting: the Lights module can open it
function renderHome() {
  const box = $('homeBtns'); box.replaceChildren(); lightsPkg = '';
  for (const [name, kind, pkg] of lines(S.home)) {
    if (!pkg) continue;
    if (kind === 'lights') { lightsPkg = lightsPkg || pkg; continue; } // lights have their own faders now
    box.append(appKey(pkg, 'key', icon(HOME_ICONS[kind] || 'home', 20), name));
  }
  // Until the hub can set the heat and show the cameras itself, say plainly what these keys do.
  $('homeNote').textContent = box.children.length ? 'For now these keys open their apps.' : '';
}
function renderDock() {
  const la = $('launch'); la.replaceChildren();
  let game = null;
  for (const [name, , pkg] of lines(S.apps)) {
    if (!pkg) continue;
    if (!game && isGamePkg(pkg)) game = { name, pkg };
    if (la.children.length >= 8) continue;
    const art = dockIconFor(pkg);
    const a = appKey(pkg, 'key', art ? icon(art, 24) : el('span', { class: 'letter' }, name.slice(0, 1).toUpperCase()));
    a.title = name; a.setAttribute('aria-label', name);
    la.append(a);
  }
  // The big Play key in Game mode opens the first game in the dock list.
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
// How far along a timer is, for its bar: share gone = 1 - left / total, as a percent.
const gonePct = (left, total) => (total > 0 ? Math.min(100, Math.max(0, (1 - left / total) * 100)) : 100).toFixed(1) + '%';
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
    p.append(el('button', { class: 'key', type: 'button', 'aria-label': `Start ${name}, ${minsText(m)}`, onclick: () => startTimer(name, m) }, name, el('small', {}, minsText(m).replace(' min', ''))));
  }
  if (!p.children.length) p.append(el('button', { class: 'key', type: 'button', onclick: openSettings }, 'Add timer presets in Settings'));
}
function startTimer(name, mins, kind) {
  if (kind === 'run') timers = timers.filter((t) => !(t.kind === 'run' && t.name === name)); // one of each run at a time
  timers.push({ id: Date.now(), name, end: Date.now() + mins * 60000, total: mins * 60000, rang: false, kind: kind || '' });
  saveTimers(); renderTimers(); renderRuns(); updateBadges(); toast(`${name} started`);
}
function dropTimer(id) { timers = timers.filter((x) => x.id !== id); saveTimers(); renderTimers(); renderRuns(); updateBadges(); }
function renderTimers() {
  const ul = $('timers'); ul.replaceChildren();
  const now = Date.now();
  const mine = timers.filter((t) => t.kind !== 'run');
  for (const t of mine) {
    const left = Math.max(0, t.end - now);
    ul.append(el('li', { class: left ? '' : 'done', 'data-id': t.id },
      el('span', { class: 'tn' }, t.name),
      el('span', { class: 'time' }, left ? PC.leftClock(left) : 'Done'),
      el('button', { class: 'key', type: 'button', 'aria-label': (left ? 'Stop ' : 'Clear ') + t.name, onclick: () => dropTimer(t.id) }, icon('x', 20)),
      el('div', { class: 'bar' }, el('i', { style: `--p:${gonePct(left, t.total)}` }))));
  }
  if (!mine.length) ul.append(el('li', { class: 'empty' }, 'None running. Tap one to start it.'));
  const going = mine.filter((t) => t.end > now).length;
  $('timerCount').textContent = going ? `${going} running` : '';
}
function renderRuns() {
  const ul = $('runs'); ul.replaceChildren();
  const now = Date.now(); let ready = 0;
  for (const [name, mins] of lines(S.runs)) {
    const m = parseFloat(mins); if (!(m > 0)) continue;
    const t = timers.find((x) => x.kind === 'run' && x.name === name);
    const left = t ? Math.max(0, t.end - now) : 0;
    const state = !t ? 'idle' : left ? 'going' : 'ready';
    if (state === 'ready') ready++;
    const words = state === 'idle' ? `Takes ${minsText(m)}` : state === 'going' ? `${PC.leftWords(left)} left, ready ${PC.timeText(new Date(t.end))}` : 'Ready now';
    ul.append(el('li', {},
      el('div', {}, el('div', { class: 'rn' }, name), el('div', { class: 'rs' + (state === 'ready' ? ' ready' : '') }, words)),
      el('button', { class: 'key' + (state === 'going' ? '' : ' on'), type: 'button', onclick: () => (state === 'going' ? dropTimer(t.id) : startTimer(name, m, 'run')) },
        state === 'idle' ? 'Start' : state === 'going' ? 'Stop' : 'Start again'),
      el('div', { class: 'bar' }, el('i', { style: `--p:${state === 'idle' ? '0%' : gonePct(left, t.total)}` }))));
  }
  if (!ul.children.length) ul.append(el('li', { class: 'empty' }, 'No runs yet. Add them in Settings.'));
  $('runCount').textContent = ready ? `${ready} ready` : '';
}
// Small counts on the tabs: timers running (shown while you are on another page) and game runs that are ready.
function updateBadges() {
  const now = Date.now();
  const going = timers.filter((t) => t.kind !== 'run' && t.end > now).length;
  const ready = timers.filter((t) => t.kind === 'run' && t.end <= now).length;
  const tb = $('timerBadge'); tb.hidden = !going || page === 0; tb.textContent = going;
  const rb = $('runBadge'); rb.hidden = !ready; rb.textContent = ready;
}
// Once a second: ring anything that just finished. The timer rows are only touched while Today is showing,
// and then only their numbers and bars change, so a tap on a key is never lost.
function tickTimers() {
  const now = Date.now(); let rang = false;
  for (const t of timers) {
    if (t.end <= now && !t.rang) {
      t.rang = true; rang = true; chime();
      toast(t.kind === 'run' ? `${t.name} is ready` : `${t.name} is done`, 6000);
    }
  }
  if (rang) { saveTimers(); renderTimers(); renderRuns(); updateBadges(); return; }
  if (page !== 0 || document.hidden) return;
  for (const row of $('timers').querySelectorAll('li[data-id]:not(.done)')) {
    const t = timers.find((x) => String(x.id) === row.dataset.id); if (!t) continue;
    const left = Math.max(0, t.end - now);
    row.querySelector('.time').textContent = PC.leftClock(left);
    row.querySelector('.bar i').style.setProperty('--p', gonePct(left, t.total));
  }
}

// ---------- Lights (Philips Hue bridge on the home Wi-Fi) ----------
// The tablet app can send one request at a time to an address on the home network (HubNative.hue). The hub uses the
// bridge's local API, version 1: the key the bridge hands out at pairing is part of the address, so no extra headers are needed.
//   pair:   POST https://<bridge>/api                         { devicetype }   after pressing the bridge's button
//   rooms:  GET  https://<bridge>/api/<key>/groups
//   set:    PUT  https://<bridge>/api/<key>/groups/<id>/action { on, bri }     (group 0 is every light)
// The bridge address and key stay on this tablet (hub.hue). Nothing about the lights is sent anywhere else.
const CAN_HUE = !!(NATIVE && NATIVE.hue);
let hue = store.get('hue', null);   // { ip, user } once paired
let rooms = null;                    // [{ id, name, on, bri }] once the bridge has answered
let lightsState = 'idle';            // 'browser' | 'unpaired' | 'loading' | 'ok' | 'error'
let lightsError = '';
let dragRoom = null;                 // the room whose fader a finger is on
const holdUntil = {};                // room id -> until when a bridge report must not overwrite what was just set here
const sentAt = {}; const sendTimer = {};
const HUE_GAP_MS = 1000;             // Philips asks for about one room command a second at most

async function hueCall(method, path, body, ip) {
  const call = nativeCall('hue', method, `https://${ip || hue.ip}/api${path}`, body ? JSON.stringify(body) : '');
  const quiet = new Promise((res) => setTimeout(() => res({ ok: false, error: 'no answer' }), 13000));
  const r = await Promise.race([call, quiet]);
  let data = null;
  try { data = JSON.parse(r.body); } catch { /* not JSON, or nothing came back */ }
  const fault = PC.hueFault(data);
  if (fault) { const e = new Error(fault.description); e.type = fault.type; throw e; }
  if (!r.ok || data == null) throw new Error(r.error || (r.status ? 'the bridge answered ' + r.status : 'no answer'));
  return data;
}
async function loadLights() {
  if (!CAN_HUE) { lightsState = 'browser'; return renderLights(); }
  if (!hue) { lightsState = 'unpaired'; return renderLights(); }
  if (loadLights.busy) return;
  loadLights.busy = true;
  if (!rooms) { lightsState = 'loading'; renderLights(); }
  try {
    const fresh = PC.hueRooms(await hueCall('GET', `/${hue.user}/groups`));
    const now = Date.now();
    // A room just changed here keeps what was set until the bridge has had time to catch up.
    rooms = fresh.map((r) => (holdUntil[r.id] > now && rooms && rooms.find((x) => x.id === r.id)) || r);
    lightsState = 'ok'; lightsError = '';
  } catch (e) {
    if (e.type === 1) { // the bridge no longer knows this key
      hue = null; store.set('hue', null); rooms = null; lightsState = 'unpaired'; lightsError = 'The bridge no longer knows this tablet. Connect it again.';
    } else { lightsError = e.message; if (!rooms) lightsState = 'error'; }
  }
  loadLights.busy = false;
  renderLights(); renderHueStatus();
}
const roomPct = (r) => (r.on ? PC.briToPct(r.bri) : 0);
function paintFader(f, r) {
  const pct = roomPct(r);
  const val = f.querySelector('.val'); val.textContent = r.on ? pct : 'Off'; val.classList.toggle('off', !r.on);
  const track = f.querySelector('.track'); track.style.setProperty('--p', pct + '%');
  track.setAttribute('aria-valuenow', pct); track.setAttribute('aria-valuetext', r.on ? pct + ' percent' : 'Off');
  const key = f.querySelector('.key'); key.classList.toggle('on', r.on); key.lastChild.textContent = r.on ? 'On' : 'Off';
  key.setAttribute('aria-pressed', r.on ? 'true' : 'false');
}
function paintCount() {
  const on = rooms ? rooms.filter((r) => r.on).length : 0;
  $('lightsCount').textContent = lightsState === 'ok' && rooms.length ? `${on} of ${rooms.length} on` : '';
}
// Send a room's current state to the bridge, no more often than once a second. What goes out is whatever the
// fader shows at that moment, so the last position always arrives.
function queueRoom(r) {
  holdUntil[r.id] = Date.now() + 5000;
  clearTimeout(sendTimer[r.id]);
  sendTimer[r.id] = setTimeout(() => sendRoom(r), Math.max(0, (sentAt[r.id] || 0) + HUE_GAP_MS - Date.now()));
}
async function sendRoom(r) {
  sentAt[r.id] = Date.now(); holdUntil[r.id] = Date.now() + 5000;
  try { await hueCall('PUT', `/${hue.user}/groups/${r.id}/action`, r.on ? { on: true, bri: r.bri } : { on: false }); }
  catch (e) { holdUntil[r.id] = 0; toast('The lights did not answer: ' + e.message, 5000); loadLights(); }
}
function setRoomLevel(f, r, pct) {
  if (pct <= 0) r.on = false; else { r.on = true; r.bri = PC.pctToBri(pct); }
  paintFader(f, r); paintCount(); queueRoom(r);
}
function buildFader(r) {
  const track = el('div', { class: 'track', role: 'slider', tabindex: '0', 'aria-orientation': 'vertical', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-label': r.name + ' brightness' },
    ...[0, 25, 50, 75, 100].map((p) => el('span', { class: 'tk', style: `bottom:${p}%` })), el('div', { class: 'fill' }), el('div', { class: 'cap' }));
  const key = el('button', { class: 'key', type: 'button', 'aria-label': r.name + ' on or off', onclick: () => { r.on = !r.on; paintFader(f, r); paintCount(); queueRoom(r); } }, el('span', { class: 'led' }), 'On');
  const f = el('div', { class: 'fader' }, el('div', { class: 'val' }), track, el('div', { class: 'rname' }, r.name), key);
  // Dragging: the level is how far up the track the finger is. Below 3 % snaps to Off. A sideways swipe is left to the page.
  let startY = null; let moved = false;
  const level = (e) => {
    const box = track.getBoundingClientRect();
    const pct = Math.round((box.bottom - e.clientY) / box.height * 100);
    return pct < 3 ? 0 : Math.min(100, pct);
  };
  track.addEventListener('pointerdown', (e) => { startY = e.clientY; moved = false; try { track.setPointerCapture(e.pointerId); } catch { /* fine without */ } });
  track.addEventListener('pointermove', (e) => {
    if (startY == null) return;
    if (!moved && Math.abs(e.clientY - startY) < 6) return;
    moved = true; dragRoom = r.id; f.classList.add('drag');
    setRoomLevel(f, r, level(e));
  });
  const end = (e, tap) => {
    if (startY == null) return;
    if (tap && !moved) setRoomLevel(f, r, level(e)); // a tap on the track jumps there
    startY = null; moved = false; dragRoom = null; f.classList.remove('drag');
  };
  track.addEventListener('pointerup', (e) => end(e, true));
  track.addEventListener('pointercancel', (e) => end(e, false));
  track.addEventListener('keydown', (e) => {
    const step = { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5 }[e.key];
    if (!step) return;
    e.preventDefault(); setRoomLevel(f, r, Math.min(100, Math.max(0, roomPct(r) + step)));
  });
  paintFader(f, r);
  return f;
}
function renderLights() {
  if (dragRoom != null) return; // never rebuild a fader under a finger
  const faders = $('faders'); const msg = $('lightsMsg'); const keys = $('lightsKeys');
  const showFaders = lightsState === 'ok' && rooms && rooms.length > 0;
  faders.hidden = !showFaders; msg.hidden = showFaders; $('allOff').hidden = !showFaders;
  paintCount();
  if (showFaders) { faders.replaceChildren(...rooms.map(buildFader)); return; }
  faders.replaceChildren(); keys.replaceChildren();
  const hueApp = lightsPkg ? appKey(lightsPkg, 'key', icon('bulb', 20), 'Open the Hue app') : null;
  const connect = (label) => el('button', { class: 'key on', type: 'button', onclick: openHueSheet }, label);
  let text = '';
  if (lightsState === 'browser') { text = 'The light faders work in the tablet app, where the hub can reach your Hue bridge over the home Wi-Fi.'; keys.append(...[hueApp].filter(Boolean)); }
  else if (lightsState === 'unpaired') { text = lightsError || 'Connect your Hue bridge once and every room gets a fader here.'; keys.append(...[connect('Connect the bridge'), hueApp].filter(Boolean)); }
  else if (lightsState === 'error') {
    text = `The bridge did not answer (${lightsError}).`;
    keys.append(...[el('button', { class: 'key on', type: 'button', onclick: loadLights }, 'Try again'), el('button', { class: 'key', type: 'button', onclick: openHueSheet }, 'Bridge address'), hueApp].filter(Boolean));
  } else if (lightsState === 'ok') { text = 'The bridge has no rooms yet. Add rooms in the Hue app and they show up here.'; keys.append(...[hueApp].filter(Boolean)); }
  else text = 'Asking the bridge for your rooms.';
  $('lightsText').textContent = text;
}
async function allLightsOff() {
  if (!rooms) return;
  const now = Date.now();
  for (const r of rooms) { r.on = false; holdUntil[r.id] = now + 5000; }
  renderLights();
  try { await hueCall('PUT', `/${hue.user}/groups/0/action`, { on: false }); }
  catch (e) { for (const r of rooms) holdUntil[r.id] = 0; toast('The lights did not answer: ' + e.message, 5000); loadLights(); }
}
// Pairing: done once. Press the button on the bridge, then Connect; the bridge hands back a key for this tablet.
function openHueSheet() {
  $('hueIp').value = (hue && hue.ip) || store.get('hueIp', '') || '';
  $('hueMsg').textContent = '';
  if ($('settings').open) $('settings').close('cancel');
  $('hueSheet').showModal();
  if (!$('hueIp').value) findBridge();
}
async function findBridge() {
  const msg = $('hueMsg'); msg.textContent = 'Looking for the bridge.';
  try {
    const r = await fetch('https://discovery.meethue.com/', { cache: 'no-store' });
    if (!r.ok) throw new Error(r.status);
    const list = await r.json();
    const ips = (Array.isArray(list) ? list : []).map((b) => b && b.internalipaddress).filter(PC.isHomeIp);
    if (!ips.length) throw new Error('none');
    $('hueIp').value = ips[0];
    msg.textContent = ips.length > 1 ? `Found ${ips.length} bridges. Using the first one, ${ips[0]}.` : `Found the bridge at ${ips[0]}.`;
  } catch {
    msg.textContent = 'Could not find it automatically. Type the bridge address here (the Hue app shows it in its bridge settings).';
  }
}
async function pairBridge() {
  const ip = $('hueIp').value.trim(); const msg = $('hueMsg');
  if (!PC.isHomeIp(ip)) { msg.textContent = 'That does not look like a home network address. It should look like 192.168.1.20.'; return; }
  if (!CAN_HUE) { msg.textContent = 'The bridge can only be connected from the tablet app.'; return; }
  $('huePair').disabled = true; msg.textContent = 'Asking the bridge.';
  try {
    const r = await hueCall('POST', '', { devicetype: 'tablet_hub#tablet' }, ip);
    const ok = Array.isArray(r) && r.find((x) => x && x.success && x.success.username);
    if (!ok) throw new Error('the bridge sent something unexpected');
    hue = { ip, user: String(ok.success.username) }; store.set('hue', hue); store.set('hueIp', ip);
    rooms = null; lightsError = '';
    $('hueSheet').close(); toast('Lights connected'); loadLights();
  } catch (e) {
    msg.textContent = e.type === 101 ? 'The bridge button was not pressed in time. Press it, then tap Connect again.' : `Could not connect: ${e.message}.`;
  }
  $('huePair').disabled = false;
}
function renderHueStatus() {
  $('hueStatus').textContent = !CAN_HUE ? 'Light control works in the tablet app.' : hue ? `Connected to the bridge at ${hue.ip}.` : 'Not connected yet.';
  $('hueForget').hidden = !hue; $('hueConnect').textContent = hue ? 'Connect again' : 'Connect the bridge';
}
function initLights() {
  $('allOff').append(icon('power', 20), 'All off');
  $('allOff').addEventListener('click', allLightsOff);
  $('hueFind').addEventListener('click', findBridge);
  $('hueForm').addEventListener('submit', (e) => { e.preventDefault(); pairBridge(); });
  $('hueConnect').addEventListener('click', openHueSheet);
  $('hueForget').addEventListener('click', () => {
    hue = null; rooms = null; lightsError = ''; store.set('hue', null);
    renderHueStatus(); loadLights(); toast('Bridge forgotten');
  });
  renderHueStatus();
  // Other switches and apps change the lights too, so look again every 30 seconds while Today is showing.
  setInterval(() => { if (page === 0 && !document.hidden && hue && dragRoom == null) loadLights(); }, 30000);
}

// ---------- Sheets and Settings ----------
function openSettings() {
  const f = $('settingsForm');
  for (const k of ['clientId', 'lat', 'lon', 'apps', 'home', 'presets', 'runs']) f.elements[k].value = S[k] || '';
  f.elements.autoDim.checked = !!S.autoDim;
  for (const r of f.elements.units) r.checked = r.value === S.units;
  renderHueStatus();
  $('settings').showModal();
}
function initSheets() {
  $('openSettings').append(icon('sliders', 24));
  $('openSettings').addEventListener('click', openSettings);
  $('hubVersion').textContent = 'Tablet Hub ' + VERSION;
  $('settings').addEventListener('close', () => {
    if ($('settings').returnValue !== 'save') return;
    const f = $('settingsForm');
    for (const k of ['lat', 'lon', 'apps', 'home', 'presets', 'runs']) S[k] = f.elements[k].value.trim();
    S.autoDim = f.elements.autoDim.checked; S.units = f.elements.units.value;
    S.clientId = CLIENT_ID;
    store.set('settings', S);
    renderHome(); renderDock(); renderPresets(); renderRuns(); renderLights(); tickClock(true); loadWeather();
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

  // The 7-day list opens from the date; the full to-do list from its heading.
  const agenda = $('agendaSheet'); const todo = $('tasksSheet');
  $('openAgenda').addEventListener('click', () => agenda.showModal());
  $('openTasks').addEventListener('click', () => todo.showModal());
  $('todoMore').addEventListener('click', () => todo.showModal());
  $('addTaskBtn').append(icon('plus', 20, 2.6), 'Add');
  $('addTaskBtn').addEventListener('click', () => { todo.showModal(); $('newTask').focus(); });
  document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
  // A tap on the dimmed area outside a sheet closes it (not Settings, so typed changes are not lost by a stray tap).
  for (const d of [agenda, todo, $('drawer'), $('hueSheet')]) d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  $('addTaskForm').addEventListener('submit', (e) => {
    e.preventDefault(); const v = $('newTask').value.trim(); if (!v) return;
    $('newTask').value = ''; addTask(v);
  });
  $('taskList').addEventListener('change', (e) => { listId = e.target.value; store.set('taskList', listId); loadTasks(); });
  $('editRuns').addEventListener('click', openSettings);
  $('playIcon').append(icon('sword', 72, 1.6));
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
  $('allApps').prepend(icon('grid', 22));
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
  window.addEventListener('hubresume', () => { allApps = null; tickClock(true); checkForUpdate(); if (page === 0) loadLights(); });
  window.addEventListener('hubtoast', (e) => toast(e.detail));
}

// ---------- Self-update ----------
// The hub is a home screen, and Android never closes a home screen, so without this the page would stay on
// whatever version it first loaded. version.json is a tiny file that names the published version. When it
// differs from the version running here, the hub fetches the new files and reloads itself.
// It checks when you come back to the hub, every 30 minutes, and when you tap the status in the top right corner.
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
  initRuler(); fit(); initPages(); initSheets(); initNotes(); initBattery(); initLights();
  renderHome(); renderDock(); renderPresets(); renderTimers(); updateBadges();
  renderWeather(store.get('weather'));   // also draws the clock, the ruler and the runs
  loadLights();
  window.addEventListener('resize', fit);
  // Some browsers lay the keyboard over the page instead of resizing it; this catches that case.
  if (window.visualViewport) window.visualViewport.addEventListener('resize', () => {
    if (window.innerHeight === fitH) setKeyboard(isTyping() ? window.innerHeight - window.visualViewport.height : 0);
  });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { fitClock(); renderTasks(); }); // measure again once the font is in
  setInterval(tickClock, 5000);          // only redraws when the minute changes
  setInterval(tickTimers, 1000);
  setInterval(updateBadges, 15000);
  loadWeather(); setInterval(loadWeather, 30 * 60000);
  refreshAll(); setInterval(() => (live() || NATIVE) && refreshAll(), 5 * 60000);
  // Refresh when you come back to the app
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    tickClock(true); renderTimers(); checkForUpdate(); if (page === 0) loadLights();
    if (live() || NATIVE) refreshAll(); else updateSync();
  });
  if (NATIVE) initNative();
  announceUpdate(); setTimeout(checkForUpdate, 8000); setInterval(checkForUpdate, 30 * 60000);
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
start();
