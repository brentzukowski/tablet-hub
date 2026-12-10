/* Tablet Hub: the wording and sums behind the screen (clock wording, the day ruler, light levels).
 * No page access in here, so the tests in tests/ can run these in Node as well as in the browser.
 * (The file keeps its first name, print-core.js, so the hub's self-update finds it.) */
(function (root) {
  'use strict';
  const pad = (n) => String(n).padStart(2, '0');
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const midnight = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  // Whole days from a to b by the calendar (rounding copes with the clocks changing).
  const dayDiff = (a, b) => Math.round((midnight(b) - midnight(a)) / 86400000);

  function clockText(d) { return `${d.getHours() % 12 || 12}:${pad(d.getMinutes())}`; }
  function timeText(d) { return `${clockText(d)} ${d.getHours() < 12 ? 'am' : 'pm'}`; }
  function dayName(d) { return DAYS[d.getDay()]; }
  function dateText(d) { return `${MONTHS[d.getMonth()]} ${d.getDate()}`; }
  const shortDay = (d) => DAYS[d.getDay()].slice(0, 3);
  // "Wed, Dec 9"
  function shortDate(d) { return `${shortDay(d)}, ${MONTHS[d.getMonth()].slice(0, 3)} ${d.getDate()}`; }

  // "in 43 min", "in 2 h 43 min". Minutes are rounded to the nearest whole minute.
  function inText(ms) {
    const mins = Math.max(0, Math.round(ms / 60000));
    return mins < 60 ? `in ${mins} min` : `in ${Math.floor(mins / 60)} h ${mins % 60} min`;
  }
  // Time left on a timer as a clock: "12:40", "1:02:40". Seconds are rounded up, so it never shows 0:00 early.
  function leftClock(ms) {
    const s = Math.ceil(Math.max(0, ms) / 1000);
    return `${s >= 3600 ? Math.floor(s / 3600) + ':' + pad(Math.floor(s / 60) % 60) : Math.floor(s / 60)}:${pad(s % 60)}`;
  }
  // Time left in words: "22 min", "3 h 10 min". Rounded up to the next whole minute.
  function leftWords(ms) {
    const mins = Math.ceil(Math.max(0, ms) / 60000);
    return mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)} h ${mins % 60} min`;
  }

  // ---- What is next ----
  // The line under the clock: what is on now, or what comes next. `ref` is the event it is about.
  function nextParts(events, now) {
    const timed = events.filter((e) => !e.allDay);
    const on = timed.find((e) => e.start <= now && e.end > now);
    if (on) return { title: on.name, sub: `now, until ${timeText(on.end)}`, ref: on };
    const next = timed.find((e) => e.start > now);
    if (!next) return { title: 'Nothing coming up', sub: '', ref: null };
    const days = dayDiff(now, next.start);
    if (days === 0) return { title: `${next.name} ${timeText(next.start)}`, sub: inText(next.start - now), ref: next };
    if (days === 1) return { title: next.name, sub: `tomorrow ${timeText(next.start)}`, ref: next };
    return { title: next.name, sub: `${dayName(next.start)} ${timeText(next.start)}`, ref: next };
  }
  // Up to `max` rows for what follows it: "7:00 pm | Game night", "Tomorrow | 8:00 am Dentist", "Fri | 12:00 pm Lunch".
  function thenRows(events, now, max) {
    const skip = nextParts(events, now).ref;
    const rows = [];
    for (const e of events) {
      if (e === skip || e.end <= now) continue;
      const days = dayDiff(now, e.start);
      if (days <= 0) rows.push({ when: e.allDay ? 'All day' : e.start <= now ? 'Now' : timeText(e.start), name: e.name });
      else rows.push({ when: days === 1 ? 'Tomorrow' : shortDay(e.start), name: e.allDay ? e.name : `${timeText(e.start)} ${e.name}` });
      if (rows.length >= max) break;
    }
    return rows;
  }

  // ---- The day ruler: 6 am at the left end, midnight at the right end (18 hours) ----
  // Where a moment sits along it, in percent: (hours since midnight - 6) / 18 x 100, kept inside 0 to 100.
  // A moment on an earlier day counts as the left end, one on a later day as the right end.
  function rulerPct(t, day) {
    const d = dayDiff(day, t);
    if (d < 0) return 0;
    if (d > 0) return 100;
    const hours = t.getHours() + t.getMinutes() / 60;
    return Math.min(100, Math.max(0, (hours - 6) / 18 * 100));
  }
  // Today's timed events as blocks on the ruler: { left, width } in percent, the name, and whether it is over.
  function rulerBlocks(events, now) {
    const out = [];
    for (const e of events) {
      if (e.allDay) continue;
      const left = rulerPct(e.start, now); const right = rulerPct(e.end, now);
      if (right - left <= 0) continue;
      out.push({ left, width: right - left, name: e.name, past: e.end <= now });
    }
    return out;
  }

  // ---- Weather ----
  // WMO weather codes, as Open-Meteo reports them (table at open-meteo.com/en/docs), as one or two words.
  function weatherWord(code) {
    if (code == null) return '';
    if (code === 0) return 'Clear';
    if (code <= 2) return 'Partly cloudy';
    if (code === 3) return 'Cloudy';
    if (code <= 48) return 'Fog';
    if (code <= 57) return 'Drizzle';
    if (code <= 67) return 'Rain';
    if (code <= 77) return 'Snow';
    if (code <= 82) return 'Showers';
    if (code <= 86) return 'Snow showers';
    return 'Storms';
  }
  // Today and the next days from an Open-Meteo answer: [{ day: 'Today' | 'Thu', word, hi, lo }]. Temperatures are rounded to whole degrees.
  function outlook(w, now, max) {
    const d = w && w.daily; const rows = [];
    if (!d || !d.time) return rows;
    const pad2 = (n) => String(n).padStart(2, '0');
    const key = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
    const i0 = d.time.indexOf(key);
    if (i0 < 0) return rows;
    for (let i = i0; i < d.time.length && rows.length < max; i++) {
      const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (i - i0));
      rows.push({ day: i === i0 ? 'Today' : shortDay(day), word: weatherWord(d.weather_code[i]),
        hi: Math.round(d.temperature_2m_max[i]), lo: Math.round(d.temperature_2m_min[i]) });
    }
    return rows;
  }

  // ---- Lights (Philips Hue bridge, local API version 1) ----
  // The bridge counts brightness from 1 to 254. The fader shows 1 to 100.
  //   percent = bri / 254 x 100, rounded, never below 1
  //   bri     = percent / 100 x 254, rounded, kept inside 1 to 254
  function briToPct(bri) { return Math.min(100, Math.max(1, Math.round(bri / 254 * 100))); }
  function pctToBri(pct) { return Math.min(254, Math.max(1, Math.round(pct / 100 * 254))); }
  // The bridge's list of groups, cut down to the rooms: [{ id, name, on, bri }], sorted by name.
  // A room counts as on when any of its lights is on.
  function hueRooms(groups) {
    const rooms = [];
    for (const [id, g] of Object.entries(groups || {})) {
      if (!g || g.type !== 'Room') continue;
      const on = !!(g.state ? g.state.any_on : g.action && g.action.on);
      const bri = g.action && g.action.bri > 0 ? g.action.bri : 254;
      rooms.push({ id: String(id), name: String(g.name || 'Room ' + id), on, bri });
    }
    return rooms.sort((a, b) => a.name.localeCompare(b.name));
  }
  // The bridge reports a problem as a list holding { error: { type, description } }. Returns the first one, or null.
  function hueFault(reply) {
    if (!Array.isArray(reply)) return null;
    const hit = reply.find((x) => x && x.error);
    return hit ? { type: Number(hit.error.type), description: String(hit.error.description || 'The bridge refused') } : null;
  }
  // A home-network address such as 192.168.1.20 (the only kind the tablet app will call).
  function isHomeIp(s) {
    const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(String(s).trim());
    if (!m || m.slice(1).some((n) => +n > 255)) return false;
    const a = +m[1]; const b = +m[2];
    return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  }

  // Game runs used to live among the timer presets. Lines whose name ends in "run" move to their own list.
  function splitRuns(presetsText) {
    const keep = []; const runs = [];
    for (const line of String(presetsText || '').split('\n')) {
      if (!line.trim()) continue;
      (/\brun\s*$/i.test(line.split('|')[0]) ? runs : keep).push(line.trim());
    }
    return { presets: keep.join('\n'), runs: runs.join('\n') };
  }

  // Should the hub reload itself? Yes when the published version differs from the one running (older counts too,
  // so an undo arrives as well), unless it already tried that same version in the last 15 minutes (no reload loops).
  function shouldUpdate(running, published, tried, nowMs) {
    if (!published || published === running) return false;
    if (tried && tried.version === published && nowMs - tried.at < 15 * 60000) return false;
    return true;
  }

  const api = { dayDiff, clockText, timeText, dayName, dateText, shortDay, shortDate, inText, leftClock, leftWords,
    nextParts, thenRows, rulerPct, rulerBlocks, weatherWord, outlook, briToPct, pctToBri, hueRooms, hueFault, isHomeIp, splitRuns, shouldUpdate };
  root.PrintCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
