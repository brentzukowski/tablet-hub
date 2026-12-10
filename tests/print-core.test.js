// Run with: node --test tests/*.test.js
// Expected values are worked out by hand in the comment beside each one. All data here is made up.
const test = require('node:test');
const assert = require('node:assert');
const P = require('../print-core.js');

const at = (y, mo, d, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi);
const ev = (name, start, mins, allDay = false) => ({ name, start, end: new Date(start.getTime() + mins * 60000), allDay });

test('clock and date wording', () => {
  assert.equal(P.clockText(at(2026, 12, 9, 14, 47)), '2:47');
  assert.equal(P.clockText(at(2026, 12, 9, 0, 5)), '12:05');
  assert.equal(P.timeText(at(2026, 12, 9, 17, 30)), '5:30 pm');
  assert.equal(P.timeText(at(2026, 12, 9, 12, 0)), '12:00 pm');
  assert.equal(P.timeText(at(2026, 12, 9, 0, 0)), '12:00 am');
  assert.equal(P.dayName(at(2026, 12, 9)), 'Wednesday'); // 9 December 2026 is a Wednesday
  assert.equal(P.shortDate(at(2026, 12, 9)), 'Wed, Dec 9');
  assert.equal(P.shortDate(at(2027, 1, 1)), 'Fri, Jan 1'); // 1 January 2027 is a Friday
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

test('what is next, under the clock', () => {
  const p = P.nextParts(day, now);
  assert.deepEqual([p.title, p.sub], ['Gym 5:30 pm', 'in 2 h 43 min']);
  assert.equal(p.ref, day[1]);
  const on = P.nextParts(day, at(2026, 12, 9, 17, 45));
  assert.deepEqual([on.title, on.sub], ['Gym', 'now, until 6:30 pm']);
  // 9:12 pm: today is over, so the dentist tomorrow is next
  const late = P.nextParts(day, at(2026, 12, 9, 21, 12));
  assert.deepEqual([late.title, late.sub], ['Dentist', 'tomorrow 8:00 am']);
  const fri = P.nextParts(day.slice(4), now);
  assert.deepEqual([fri.title, fri.sub], ['Lunch', 'Friday 12:00 pm']); // 11 December 2026 is a Friday
  assert.deepEqual(P.nextParts([], now), { title: 'Nothing coming up', sub: '', ref: null });
});

test('the rows that follow it', () => {
  // At 2:47 pm: coffee is over, the gym is the "next" line, so the rows start at game night.
  assert.deepEqual(P.thenRows(day, now, 2), [{ when: '7:00 pm', name: 'Game night' }, { when: 'Tomorrow', name: '8:00 am Dentist' }]);
  assert.deepEqual(P.thenRows(day, now, 3)[2], { when: 'Fri', name: '12:00 pm Lunch' });
  // An all-day event today comes first; one already under way that is not the "next" line says Now.
  const holiday = ev('Holiday', at(2026, 12, 9), 1440, true);
  assert.deepEqual(P.thenRows([holiday, ...day], now, 1), [{ when: 'All day', name: 'Holiday' }]);
  const two = [ev('Open house', at(2026, 12, 9, 14, 0), 120), ev('Call', at(2026, 12, 9, 14, 30), 60)];
  // Open house (2:00 to 4:00) is the one "on now"; the call (2:30 to 3:30) is also under way.
  assert.deepEqual(P.thenRows(two, now, 2), [{ when: 'Now', name: 'Call' }]);
  assert.deepEqual(P.thenRows([], now, 2), []);
});

const near = (got, want) => assert.ok(Math.abs(got - want) < 0.005, `${got} is not ${want}`);
test('the day ruler: 6 am is 0 %, midnight is 100 %', () => {
  near(P.rulerPct(at(2026, 12, 9, 6, 0), now), 0);
  near(P.rulerPct(at(2026, 12, 9, 15, 0), now), 50);       // (15 - 6) / 18 = 0.5
  near(P.rulerPct(at(2026, 12, 9, 12, 0), now), 33.333);   // (12 - 6) / 18 = 0.33333
  near(P.rulerPct(now, now), 48.796);                      // 2:47 pm = 14.7833 h; (14.7833 - 6) / 18 = 0.48796
  near(P.rulerPct(at(2026, 12, 9, 3, 0), now), 0);         // before 6 am: held at the left end
  near(P.rulerPct(at(2026, 12, 8, 20, 0), now), 0);        // yesterday
  near(P.rulerPct(at(2026, 12, 10, 0, 0), now), 100);      // midnight tonight is the start of tomorrow
});

test('events as blocks on the ruler', () => {
  const b = P.rulerBlocks(day, now);
  assert.deepEqual(b.map((x) => [x.name, x.past]), [['Coffee', true], ['Gym', false], ['Game night', false]]); // tomorrow's and Friday's are left off
  near(b[0].left, 16.667); near(b[0].width, 2.778);   // 9:00 to 9:30: (9 - 6) / 18 = 0.16667; 0.5 / 18 = 0.02778
  near(b[1].left, 63.889); near(b[1].width, 5.556);   // 5:30 to 6:30 pm: 11.5 / 18 = 0.63889; 1 / 18 = 0.05556
  near(b[2].left, 72.222); near(b[2].width, 11.111);  // 7:00 to 9:00 pm: 13 / 18 = 0.72222; 2 / 18 = 0.11111
  // Clipped at both ends: 5 to 7 am shows only 6 to 7 (1 / 18); 11 pm to 1 am shows only 11 to midnight (left 17 / 18 = 0.94444).
  const clip = P.rulerBlocks([ev('Early', at(2026, 12, 9, 5, 0), 120), ev('Late', at(2026, 12, 9, 23, 0), 120)], now);
  near(clip[0].left, 0); near(clip[0].width, 5.556);
  near(clip[1].left, 94.444); near(clip[1].width, 5.556);
  assert.deepEqual(P.rulerBlocks([ev('Holiday', at(2026, 12, 9), 1440, true)], now), []); // all-day events are not blocks
});

test('weather words and the outlook rows', () => {
  assert.deepEqual([0, 2, 3, 45, 55, 63, 73, 81, 86, 95].map(P.weatherWord),
    ['Clear', 'Partly cloudy', 'Cloudy', 'Fog', 'Drizzle', 'Rain', 'Snow', 'Showers', 'Snow showers', 'Storms']);
  assert.equal(P.weatherWord(undefined), '');
  const w = { daily: { time: ['2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12'], weather_code: [73, 3, 0, 61],
    temperature_2m_max: [31.4, 34.5, 28.6, 40.2], temperature_2m_min: [22.5, 19.4, 15.0, 30.7] } };
  // Rounded to whole degrees: 31.4 -> 31, 22.5 -> 23, 34.5 -> 35, 19.4 -> 19, 28.6 -> 29. 10 December 2026 is a Thursday.
  assert.deepEqual(P.outlook(w, now, 3), [
    { day: 'Today', word: 'Snow', hi: 31, lo: 23 },
    { day: 'Thu', word: 'Cloudy', hi: 35, lo: 19 },
    { day: 'Fri', word: 'Clear', hi: 29, lo: 15 }]);
  assert.deepEqual(P.outlook(w, at(2026, 12, 20), 3), []); // a saved report from another week shows nothing
  assert.deepEqual(P.outlook(null, now, 3), []);
});

test('light levels: the bridge counts 1 to 254, the fader shows 1 to 100', () => {
  assert.equal(P.briToPct(254), 100);
  assert.equal(P.briToPct(127), 50);   // 127 / 254 = 0.5
  assert.equal(P.briToPct(178), 70);   // 178 / 254 = 0.7008
  assert.equal(P.briToPct(1), 1);      // 1 / 254 = 0.0039 rounds to 0, held at 1 (the light is on)
  assert.equal(P.pctToBri(100), 254);
  assert.equal(P.pctToBri(70), 178);   // 0.70 x 254 = 177.8
  assert.equal(P.pctToBri(40), 102);   // 0.40 x 254 = 101.6
  assert.equal(P.pctToBri(1), 3);      // 0.01 x 254 = 2.54
  assert.equal(P.pctToBri(0), 1);      // held at the bridge's lowest level
  // Every fader position comes back as itself after a trip through the bridge's scale
  // (one bridge step is 100 / 254 = 0.39 %, so rounding moves a value by 0.2 % at most).
  for (let p = 1; p <= 100; p++) assert.equal(P.briToPct(P.pctToBri(p)), p);
});

test('rooms from the bridge, and its error replies (made-up rooms)', () => {
  const groups = {
    1: { name: 'Living room', type: 'Room', state: { any_on: true, all_on: false }, action: { on: true, bri: 178 } },
    2: { name: 'Bedroom', type: 'Room', state: { any_on: false, all_on: false }, action: { on: false, bri: 102 } },
    3: { name: 'Downstairs', type: 'Zone', state: { any_on: true }, action: { on: true, bri: 254 } },
    4: { name: 'Hall', type: 'Room', state: { any_on: true }, action: { on: true } },
  };
  assert.deepEqual(P.hueRooms(groups), [
    { id: '2', name: 'Bedroom', on: false, bri: 102 },
    { id: '4', name: 'Hall', on: true, bri: 254 },        // plain on/off lights report no brightness: shown as full
    { id: '1', name: 'Living room', on: true, bri: 178 }]); // the zone is left out; sorted by name
  assert.deepEqual(P.hueRooms(null), []);
  assert.deepEqual(P.hueFault([{ error: { type: 101, address: '', description: 'link button not pressed' } }]), { type: 101, description: 'link button not pressed' });
  assert.equal(P.hueFault([{ success: { username: 'made-up-key' } }]), null);
  assert.equal(P.hueFault(groups), null);
  assert.deepEqual(['192.168.1.20', '10.0.0.5', '172.16.0.1', '172.32.0.1', '8.8.8.8', '192.168.1.999', 'hub.local'].map(P.isHomeIp),
    [true, true, true, false, false, false, false]);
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
