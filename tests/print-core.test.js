// Run with: node --test tests/*.test.js
// Expected values are worked out by hand in the comment beside each one. All data here is made up.
const test = require('node:test');
const assert = require('node:assert');
const P = require('../print-core.js');

const at = (y, mo, d, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi);
const ev = (name, start, mins, allDay = false) => ({ name, start, end: new Date(start.getTime() + mins * 60000), allDay });

test('day number and edition', () => {
  assert.equal(P.dayOfYear(at(2026, 1, 1)), 1);
  // 2026 is not a leap year. Jan 31 + Feb 28 + Mar 31 + Apr 30 + May 31 + Jun 30 + Jul 31 + Aug 31 + Sep 30 + Oct 31 + Nov 30 = 334, + 9 = 343
  assert.equal(P.dayOfYear(at(2026, 12, 9)), 343);
  assert.equal(P.edition(at(2026, 12, 9, 14, 47)), 'No. 343 of 365');
  // 2028 is a leap year (divides by 4, not a century): 31 + 29 + 1 = 61
  assert.equal(P.dayOfYear(at(2028, 3, 1)), 61);
  assert.equal(P.daysInYear(2028), 366);
  assert.equal(P.daysInYear(2100), 365); // a century that does not divide by 400
  assert.equal(P.daysInYear(2000), 366); // divides by 400
  assert.equal(P.dayOfYear(at(2028, 12, 31)), 366);
});

test('clock and greeting wording', () => {
  assert.equal(P.clockText(at(2026, 12, 9, 14, 47)), '2:47');
  assert.equal(P.clockText(at(2026, 12, 9, 0, 5)), '12:05');
  assert.equal(P.timeText(at(2026, 12, 9, 17, 30)), '5:30 pm');
  assert.equal(P.timeText(at(2026, 12, 9, 12, 0)), '12:00 pm');
  assert.equal(P.timeText(at(2026, 12, 9, 0, 0)), '12:00 am');
  assert.equal(P.dayName(at(2026, 12, 9)), 'Wednesday'); // 9 December 2026 is a Wednesday
  assert.equal(P.greetLine(at(2026, 12, 9, 14, 47), 'Sam'), 'December 9. Good afternoon, Sam.');
  assert.equal(P.greetLine(at(2026, 12, 9, 21, 12), ''), 'December 9. Good evening.');
});

test('time until, and time left', () => {
  // 2:47 pm to 5:30 pm = 13 min to 3:00, then 2 h 30 min = 2 h 43 min
  assert.equal(P.inText(at(2026, 12, 9, 17, 30) - at(2026, 12, 9, 14, 47)), 'in 2 h 43 min');
  assert.equal(P.inText(43 * 60000), 'in 43 min');
  assert.equal(P.inText(60 * 60000), 'in 1 h 0 min');
  assert.equal(P.leftClock(12 * 60000 + 40 * 1000), '12:40');
  assert.equal(P.leftClock(3600000 + 2 * 60000 + 40 * 1000), '1:02:40');
  assert.equal(P.leftClock(400), '0:01');   // 0.4 s left still shows a second, not zero
  assert.equal(P.leftClock(0), '0:00');
  assert.equal(P.leftWords(22 * 60000), '22 min');
  assert.equal(P.leftWords(190 * 60000), '3 h 10 min'); // 190 = 3 x 60 + 10
  assert.equal(P.leftWords(21 * 60000 + 1000), '22 min'); // rounded up
});

const now = at(2026, 12, 9, 14, 47);
const day = [ev('Coffee', at(2026, 12, 9, 9, 0), 30), ev('Gym', at(2026, 12, 9, 17, 30), 60), ev('Game night', at(2026, 12, 9, 19, 0), 120),
  ev('Dentist', at(2026, 12, 10, 8, 0), 60), ev('Lunch', at(2026, 12, 11, 12, 0), 60)];

test('the next line', () => {
  assert.equal(P.nextLine(day, now), 'Gym at 5:30 pm, in 2 h 43 min');
  assert.equal(P.nextLine(day, at(2026, 12, 9, 17, 45)), 'Gym now, until 6:30 pm');
  // 9:12 pm: today is over, so the dentist tomorrow is next
  assert.equal(P.nextLine(day, at(2026, 12, 9, 21, 12)), 'Dentist tomorrow at 8:00 am');
  assert.equal(P.nextLine(day.slice(4), now), 'Lunch Friday at 12:00 pm'); // 11 December 2026 is a Friday
  assert.equal(P.nextLine([], now), 'Nothing coming up.');
});

test("today's rows", () => {
  const r = P.todayRows(day, now, 3);
  assert.deepEqual(r.rows.map((x) => [x.time, x.name, x.past, x.hot]),
    [['9:00 am', 'Coffee', true, false], ['5:30 pm', 'Gym', false, true], ['7:00 pm', 'Game night', false, false]]);
  assert.equal(r.more, 0);
  // five things today, three slots: at 8 am all five are ahead, so the first three show and two are "more"
  const busy = [8, 10, 12, 14, 16].map((h) => ev('E' + h, at(2026, 12, 9, h + 1, 0), 30));
  const early = P.todayRows(busy, at(2026, 12, 9, 8, 0), 3);
  assert.deepEqual(early.rows.map((x) => x.name), ['E8', 'E10', 'E12']);
  assert.equal(early.more, 2);
  // at 2:47 pm only E14 (3 pm) and E16 (5 pm) are ahead, so the last finished one fills the third slot
  const late = P.todayRows(busy, now, 3);
  assert.deepEqual(late.rows.map((x) => x.name), ['E12', 'E14', 'E16']);
  assert.equal(late.more, 0);
  assert.deepEqual(P.todayRows([], now, 3), { rows: [], more: 0 });
  const allDay = P.todayRows([ev('Holiday', at(2026, 12, 9), 1440, true)], now, 3);
  assert.equal(allDay.rows[0].time, 'All day');
  assert.equal(allDay.rows[0].hot, false);
});

test('the first thing on a later day', () => {
  assert.deepEqual(P.laterLine(day, now), { day: 'Tomorrow', time: '8:00 am', name: 'Dentist' });
  assert.deepEqual(P.laterLine(day.slice(4), now), { day: 'Friday', time: '12:00 pm', name: 'Lunch' });
  assert.equal(P.laterLine(day.slice(0, 3), now), null);
});

test('weather wording, marks and night', () => {
  assert.equal(P.weatherWords(0), 'and clear');
  assert.equal(P.weatherWords(73), 'with snow');
  assert.equal(P.weatherWords(63), 'with rain');
  assert.equal(P.marksFor(73), 'snow');
  assert.equal(P.marksFor(86), 'snow');
  assert.equal(P.marksFor(61), 'rain');
  assert.equal(P.marksFor(95), 'rain');
  assert.equal(P.marksFor(3), 'none');
  assert.equal(P.marksFor(undefined), 'none');
  const rise = at(2026, 12, 9, 7, 58); const set = at(2026, 12, 9, 17, 4); const riseNext = at(2026, 12, 10, 7, 59);
  assert.equal(P.isNight(now, rise, set), false);
  assert.equal(P.isNight(at(2026, 12, 9, 17, 4), rise, set), true);  // sunset itself counts as night
  assert.equal(P.isNight(at(2026, 12, 9, 6, 0), rise, set), true);
  assert.equal(P.isNight(at(2026, 12, 9, 12, 0)), false);            // no sun times: 6 pm to 7 am
  assert.equal(P.isNight(at(2026, 12, 9, 18, 0)), true);
  assert.equal(P.weatherLine(30.6, 73, now, rise, set, riseNext), '31° with snow. Sunset 5:04 pm.'); // 30.6 rounds to 31
  assert.equal(P.weatherLine(24.2, 0, at(2026, 12, 9, 21, 12), rise, set, riseNext), '24° and clear. Sunrise 7:59 am.');
  assert.equal(P.weatherLine(20, 0, at(2026, 12, 9, 6, 0), rise, set, riseNext), '20° and clear. Sunrise 7:58 am.');
});

test('game runs move out of the timer presets', () => {
  const r = P.splitRuns('Herb run | 80\nTree run | 320\nTea | 4\nRunning shoes | 5\n\nLaundry | 45');
  assert.equal(r.runs, 'Herb run | 80\nTree run | 320');
  assert.equal(r.presets, 'Tea | 4\nRunning shoes | 5\nLaundry | 45');
});

test('shouldUpdate: reload when the published version differs, but never loop', () => {
  const now = 1000000000;
  assert.strictEqual(P.shouldUpdate('0.3.1', '0.3.1', null, now), false);            // same version
  assert.strictEqual(P.shouldUpdate('0.3.1', '', null, now), false);                 // could not read it
  assert.strictEqual(P.shouldUpdate('0.3.1', '0.3.2', null, now), true);             // newer is out
  assert.strictEqual(P.shouldUpdate('0.3.2', '0.3.1', null, now), true);             // an undo is out
  // Tried 0.3.2 five minutes ago (5 x 60000 = 300000 ms) and it did not take: wait.
  assert.strictEqual(P.shouldUpdate('0.3.1', '0.3.2', { version: '0.3.2', at: now - 300000 }, now), false);
  // Tried 16 minutes ago (16 x 60000 = 960000 ms, past the 15-minute wait): try again.
  assert.strictEqual(P.shouldUpdate('0.3.1', '0.3.2', { version: '0.3.2', at: now - 960000 }, now), true);
  // Tried a different version: go.
  assert.strictEqual(P.shouldUpdate('0.3.1', '0.3.3', { version: '0.3.2', at: now - 300000 }, now), true);
});
