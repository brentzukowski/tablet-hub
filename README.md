# Tablet Hub

A one-page home hub for an Android tablet: clock, next event, a ruler of the day, weather, Google Calendar, Google Tasks,
a fader for each room's lights (Philips Hue), timers, home and app keys, notes (typed or spoken) and a game mode. It's a PWA (a web page that installs
like an app and opens full screen). Plain HTML, CSS and JavaScript: no build step, nothing to install.

Until you sign in with Google it shows made-up sample data, with a notice on the Today screen that says so.

## The look: "Console" (since v0.4.0)
The hub is drawn as one dark faceplate, like a piece of hardware. It is always dark.
- Colours: body `#17181B`, keys `#26282D`, seams `#35373D`, text `#ECEBE7`, and one accent, amber `#FFB224`. Amber only ever means "now", "on" or "needs you".
- Thin seams divide the screen into modules. There are no cards and no decoration.
- Keys look pressable and are at least 48 px tall. A light key is "on", or the main thing to press.
- Top band, on every page: the date and weather, a ruler of the day from 6 am to midnight with your events as blocks, a dotted mark at sunset
  and an amber needle at "now", then the Google status and battery.
- Today: the clock, what is next and the two things after it, to-dos you can tick; a fader and an On/Off key for each room's lights;
  timers, a three-day outlook and the Thermostat and Cameras keys.
- Notes: one pad. Game: a big Play key and the runs, each with a bar that fills as it gets ready.
- Dock: the three tabs, 8 app keys with simple line drawings (not app logos), All apps and Settings.

How it fits any screen: the page is drawn at a fixed size (1280 wide lying down, 800 wide standing up) and scaled as one piece.
Standing up, the clock and timers sit side by side and the lights run across the full width below them.

The font is Archivo, bundled in `fonts/` under the SIL Open Font License (the licence text sits beside it).

## Lights (Philips Hue)
The light faders need the Android app (`android/`), because a web page on its own cannot reach a Hue bridge on the home network.
1. On Today, tap **Connect the bridge**. The hub looks the bridge's address up through Philips' lookup service (discovery.meethue.com); you can also type it.
2. Press the round button on the bridge, then tap **Connect** within 30 seconds. This is done once.
3. Each room on the bridge gets a fader (1 to 100) and an On/Off key. Dragging a fader to the bottom turns the room off. **All off** switches every light off.

How it talks to the bridge: the bridge's local API, version 1, over HTTPS on the home Wi-Fi (`/api/<key>/groups`). The key the bridge hands out at
pairing is kept on the tablet only. Brightness on the bridge runs from 1 to 254, so percent = bri / 254 x 100 and bri = percent / 100 x 254, both rounded.
The hub sends a room at most one command a second (Philips' guidance for room commands), and always finishes with the position you let go at.
It reads the rooms again every 30 seconds while Today is showing, so changes made at a wall switch or in the Hue app show up.

Not yet tested on a real bridge (as of v0.4.0): everything above was checked against a pretend bridge only.

## Files
| File | What it does |
| --- | --- |
| `index.html` | The page layout and the Settings panel |
| `styles.css` | The look: colours, keys, faders, and the layout lying down and standing up |
| `print-core.js` | The wording and sums behind the screen ("in 2 h 43 min", where things sit on the day ruler, light levels). No page access, so it can be tested |
| `tests/` | Tests for `print-core.js`, with made-up data. Run `node --test tests/*.test.js` (Node 18 or newer; nothing to install) |
| `app.js` | Everything that moves: clock, ruler, weather, Google data, lights, notes, timers, the dock |
| `fonts/` | The typeface |
| `sw.js` | Service worker: keeps the app usable offline |
| `version.json` | The published version number. The hub reads it to know when to reload itself |
| `manifest.webmanifest`, `icons/` | What makes it installable, and its icon |
| `android/` | The Android home-screen app that shows this page (see `android/README.md`) |

## Where data lives
- Settings, notes, timers, the sign-in token and the Hue bridge address and key: on the tablet only (browser storage).
- Calendar and Tasks: read from and written to your Google account directly. No server in between.
- Notes sync: one file, `hub-notes.txt`, in a hidden app-only folder in your Google Drive that only this app can see.
- Weather: Open-Meteo (free, no account). Only the rounded latitude and longitude are sent.
- Lights: commands go straight from the tablet to the bridge on the home Wi-Fi. Finding the bridge asks discovery.meethue.com once.
- This repo holds code only, never personal data.

## Google sign-in setup (one time, about 10 minutes)
1. Go to console.cloud.google.com, signed in with your personal Google account. Create a project named "Tablet Hub".
2. APIs and services > Library: turn on **Google Calendar API**, **Google Tasks API** and **Google Drive API**.
3. APIs and services > OAuth consent screen (Google Auth Platform): User type **External**, app name "Tablet Hub",
   your email as support and developer contact. Under **Audience**, leave it in **Testing** and add your own Gmail as a **test user**.
4. Clients > Create client > **Web application**. Under **Authorized JavaScript origins** add the site's address
   (for example `https://<github-user>.github.io`). No redirect URI needed.
5. Put the **Client ID** (ends in `.apps.googleusercontent.com`) in `CLIENT_ID` near the top of `app.js`. It is public by design;
   Google only accepts it from the origin in step 4. Then tap "Sign in with Google" in the hub's Settings.

Status: done 2026-12-10. The live site is https://brentzukowski.github.io/tablet-hub/ and sign-in works.

Testing mode is fine for a personal app; Google shows an "unverified app" warning you can click through because you made it.
Sign-in tokens last about an hour; when it lapses in the browser, a line under the clock says "Last checked 3:12 pm. Tap to reconnect."
(The Android app renews it quietly.)

## How updates reach the tablet (since v0.3.1)
The hub is the tablet's home screen, and Android never closes a home-screen app, so the page would otherwise stay on the version it first loaded.
So the hub checks for itself: `version.json` names the published version, and when it differs from the version running, the hub fetches the new files and reloads.
It checks when you come back to the hub, every 30 minutes, and when you tap the Google status in the top right corner. It waits if you are typing or have a panel open,
and after an update it shows "Updated to version x.y.z". Settings, notes, timers and the sign-in are kept.

Every release must change the version in three places, and a test fails if they disagree: `VERSION` in `app.js`, `CACHE` in `sw.js` and `version.json`.

Versions before 0.3.1 cannot update themselves. To move a tablet off one of those, restart the tablet once.

## Customizing
Everything in Settings (the sliders icon in the dock): weather location, the Hue bridge, night dimming, and four lists, one item per line:
- Dock apps: `Label | anything | Android package name`. The first 8 show. Known apps get a line drawing; others get their first letter.
- Home keys: `Label | lights, heat or camera | Android package name`. The heat and camera lines become keys that open that app; the lights line names the app the Lights module can open.
- Timer presets: `Name | minutes`.
- Game runs: `Name | minutes`. These only show on the Game page.

Handy taps: the **date** opens the next 7 days, the **To do** heading opens the whole list, the Google status in the top right corner checks for new data,
and a tap anywhere on a fader's track jumps that room to that level.

## Next steps
- [x] v0.1: Today, Home, Notes, Timers pages; Google Calendar, Tasks, Drive notes sync; hosted on GitHub Pages
- [x] v0.2: the Android home-screen app (`android/`)
- [x] v0.3: the "Daily Print" poster look (replaced in v0.4: it looked good in pictures but felt like a magazine in use)
- [x] v0.4: the "Console" look: always dark, real light faders (Hue), timers on the first screen, three tabs
- [ ] Try the lights on the real bridge; use it for a day and note what's annoying or missing
- [ ] Android app: match the status and navigation bar colours to the faceplate (they are still dark blue `#101626`; needs a new app build)
- [ ] If the bridge refuses the version 1 API: a small app update so the hub can use version 2 (it needs a request header the app cannot send yet)
- [ ] Thermostat and cameras inside the hub (Google Device Access, a one-time US$5 fee to Google)
- [ ] Ideas parked: a "leave by" line, a pinned note, several notes, Month and Week views, single lights inside a room
- [ ] Check the tree and allotment timer lengths (guesses; herb run 80 min is standard)
