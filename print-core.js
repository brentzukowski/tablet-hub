/* Tablet Hub: the wording and sums behind the Today screen.
 * No page access in here, so the tests in tests/ can run these in Node as well as in the browser. */
(function (root) {
  'use strict';
  const pad = (n) => String(n).padStart(2, '0');
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const midnight = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  // Whole days from a to b by the calendar (rounding copes with the clocks changing).
  const dayDiff = (a, b) => Math.round((midnight(b) - midnight(a)) / 86400000);

  // Day number in the year: 1 January is 1.
  function dayOfYear(d) { return dayDiff(new Date(d.getFullYear(), 0, 1), d) + 1; }
  // Leap year rule (Gregorian calendar): every 4th year, except centuries, except every 400th.
  function daysInYear(y) { return ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0) ? 366 : 365; }
  function edition(d) { return `No. ${dayOfYear(d)} of ${daysInYear(d.getFullYear())}`; }

  function clockText(d) { return `${d.getHours() % 12 || 12}:${pad(d.getMinutes())}`; }
  function timeText(d) { return `${clockText(d)} ${d.getHours() < 12 ? 'am' : 'pm'}`; }
  function dayName(d) { return DAYS[d.getDay()]; }
  function dateText(d) { return `${MONTHS[d.getMonth()]} ${d.getDate()}`; }
  function greeting(h) { return h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : h < 22 ? 'Good evening' : 'Good night'; }
  function greetLine(d, name) { return `${dateText(d)}. ${greeting(d.getHours())}${name ? ', ' + name : ''}.`; }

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

  // The highlighted line under the date: what is on now, or what is next.
  function nextLine(events, now) {
    const timed = events.filter((e) => !e.allDay);
    const on = timed.find((e) => e.start <= now && e.end > now);
    if (on) return `${on.name} now, until ${timeText(on.end)}`;
    const next = timed.find((e) => e.start > now);
    if (!next) return 'Nothing coming up.';
    const days = dayDiff(now, next.start);
    if (days === 0) return `${next.name} at ${timeText(next.start)}, ${inText(next.start - now)}`;
    if (days === 1) return `${next.name} tomorrow at ${timeText(next.start)}`;
    return `${next.name} ${dayName(next.start)} at ${timeText(next.start)}`;
  }

  // Up to `max` of today's events for the sun. If there are more, the ones still to come win.
  function todayRows(events, now, max) {
    const today = events.filter((e) => dayDiff(now, e.start) === 0);
    const past = today.filter((e) => e.end <= now);
    const ahead = today.filter((e) => e.end > now);
    let pick; let more = 0;
    if (today.length <= max) pick = today;
    else if (ahead.length >= max) { pick = ahead.slice(0, max); more = ahead.length - max; }
    else pick = past.slice(past.length - (max - ahead.length)).concat(ahead);
    const hot = ahead.find((e) => !e.allDay);
    return {
      rows: pick.map((e) => ({ time: e.allDay ? 'All day' : timeText(e.start), name: e.name, past: e.end <= now, hot: e === hot })),
      more,
    };
  }
  // The first thing on a later day: "Tomorrow 8:00 am Dentist".
  function laterLine(events, now) {
    const e = events.find((x) => dayDiff(now, x.start) >= 1);
    if (!e) return null;
    return { day: dayDiff(now, e.start) === 1 ? 'Tomorrow' : dayName(e.start), time: e.allDay ? '' : timeText(e.start), name: e.name };
  }

  // WMO weather codes, as Open-Meteo reports them (table at open-meteo.com/en/docs).
  function weatherWords(code) {
    if (code === 0) return 'and clear';
    if (code <= 2) return 'and partly cloudy';
    if (code === 3) return 'and cloudy';
    if (code <= 48) return 'with fog';
    if (code <= 57) return 'with drizzle';
    if (code <= 67) return 'with rain';
    if (code <= 77) return 'with snow';
    if (code <= 82) return 'with showers';
    if (code <= 86) return 'with snow showers';
    return 'with thunderstorms';
  }
  // What the print adds for the weather: 'snow' dots, 'rain' strokes or nothing.
  function marksFor(code) {
    if (code == null || code <= 48) return 'none';
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
    return 'rain';
  }
  // Dark paper between sunset and sunrise. Without sun times it falls back to 6 pm to 7 am.
  function isNight(now, sunrise, sunset) {
    if (sunrise && sunset) return now < sunrise || now >= sunset;
    return now.getHours() < 7 || now.getHours() >= 18;
  }
  // "31° with snow. Sunset 5:04 pm." After sunset it gives tomorrow's sunrise.
  function weatherLine(temp, code, now, sunrise, sunset, sunriseNext) {
    let sun = '';
    if (sunrise && now < sunrise) sun = ` Sunrise ${timeText(sunrise)}.`;
    else if (sunset && now < sunset) sun = ` Sunset ${timeText(sunset)}.`;
    else if (sunriseNext) sun = ` Sunrise ${timeText(sunriseNext)}.`;
    return `${Math.round(temp)}° ${weatherWords(code)}.${sun}`;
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

  const api = { dayDiff, dayOfYear, daysInYear, edition, clockText, timeText, dayName, dateText, greeting, greetLine, inText, leftClock, leftWords,
    nextLine, todayRows, laterLine, weatherWords, marksFor, isNight, weatherLine, splitRuns, shouldUpdate };
  root.PrintCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
