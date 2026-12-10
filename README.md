# Tablet Hub

A one-page home hub for an Android tablet: clock, next event, weather, Google Calendar, Google Tasks,
home and app buttons, notes (typed or spoken), timers and a game mode. It's a PWA (a web page that installs
like an app and opens full screen). Plain HTML, CSS and JavaScript: no build step, nothing to install.

Until you sign in with Google it shows made-up sample data, with a notice on the Today screen that says so.

## The look: "Daily Print" (since v0.3.0)
The hub is drawn as an overprinted poster: three inks on paper.
- By day: paper `#F2EEE3`, navy `#1B2466`, pink `#FF5F7E`, yellow `#FFD93B`. Where inks overlap they darken (CSS `mix-blend-mode: multiply`).
- After sunset the paper goes dark (`#14132B`) and the inks are printed light, so overlaps brighten (`screen`). Sunset and sunrise come from the weather service; without a weather location it falls back to 6 pm and 7 am.
- Game mode has its own inks: gold, green and red on dark paper.
- The layout never moves, so your thumbs learn it. Only the paper (day or night) and the marks change: snow is dots, rain is strokes, a clear night gets stars.
- Every word and button sits on its own clean layer above the paper texture.
- Timers and game runs are two discs that slide together. When they line up, it is done.

How it fits any screen: the page is drawn at a fixed size (1280 wide lying down, 800 wide standing up) and scaled as one piece.
The top group (clock, date, Today) hangs from the top edge and the bottom group (To do, Home) sits on the bottom edge, so a taller or shorter screen only changes the gap between them.

Fonts are bundled in `fonts/` (Dela Gothic One and Instrument Sans, both under the SIL Open Font License; the licence texts sit beside them).
The paper textures in `tex/` were generated for this project.

## Files
| File | What it does |
| --- | --- |
| `index.html` | The page layout and the Settings panel |
| `styles.css` | The look: inks, paper, the poster layout lying down and standing up |
| `print-core.js` | The wording and sums behind the screen (edition number, "in 2 h 43 min", which events show). No page access, so it can be tested |
| `tests/` | Tests for `print-core.js`, with made-up data. Run `node --test tests/*.test.js` (Node 18 or newer; nothing to install) |
| `app.js` | Everything that moves: clock, weather, Google data, notes, timers, the dock |
| `fonts/`, `tex/` | The two typefaces and the paper textures |
| `sw.js` | Service worker: keeps the app usable offline |
| `version.json` | The published version number. The hub reads it to know when to reload itself |
| `manifest.webmanifest`, `icons/` | What makes it installable, and its icon |
| `android/` | The Android home-screen app that shows this page (see `android/README.md`) |

## Where data lives
- Settings, notes, timers and the sign-in token: on the tablet only (browser storage).
- Calendar and Tasks: read from and written to your Google account directly. No server in between.
- Notes sync: one file, `hub-notes.txt`, in a hidden app-only folder in your Google Drive that only this app can see.
- Weather: Open-Meteo (free, no account). Only the rounded latitude and longitude are sent.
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
Sign-in tokens last about an hour; when it lapses in the browser, the Today screen shows "Last checked 3:12 pm. Tap to reconnect."
(The Android app renews it quietly.)

## How updates reach the tablet (since v0.3.1)
The hub is the tablet's home screen, and Android never closes a home-screen app, so the page would otherwise stay on the version it first loaded.
So the hub checks for itself: `version.json` names the published version, and when it differs from the version running, the hub fetches the new files and reloads.
It checks when you come back to the hub, every 30 minutes, and when you tap the edition number. It waits if you are typing or have a panel open,
and after an update it shows "Updated to version x.y.z". Settings, notes, timers and the sign-in are kept.

Every release must change the version in three places, and a test fails if they disagree: `VERSION` in `app.js`, `CACHE` in `sw.js` and `version.json`.

Versions before 0.3.1 cannot update themselves. To move a tablet off one of those, restart the tablet once.

## Customizing
Everything in Settings (the sliders icon in the dock): name, weather location, paper grain, night dimming, and four lists, one item per line:
- Dock apps: `Label | anything | Android package name`. The first 8 show. Known apps get a drawn icon; others get their first letter.
- Home buttons: `Label | lights, heat or camera | Android package name`.
- Timer presets: `Name | minutes`.
- Game runs: `Name | minutes`. These only show in Game mode.

Handy taps: the **Today** heading opens the next 7 days, the **To do** heading opens the whole list, and the edition number ("No. 343 of 365") checks for new data.

## Next steps
- [x] v0.1: Today, Home, Notes, Timers pages; Google Calendar, Tasks, Drive notes sync; hosted on GitHub Pages
- [x] v0.2: the Android home-screen app (`android/`)
- [x] v0.3: the "Daily Print" look, step 1: the Today screen as a poster, the dock with drawn icons, Game mode; Notes and Timers restyled
- [ ] Use it for a few days; note what's annoying or missing
- [ ] Android app: match the status and navigation bar colours to the paper (they are still the old dark blue; needs a new app build)
- [ ] Daily Print, later steps: real room and light control (Hue), thermostat and cameras (Google Device Access), a "leave by" line,
      a pinned note, the moon in its real phase, season ink sets, Month and Week views, the morning edition, several notes, a typed All apps list
- [ ] Check the tree and allotment timer lengths (guesses; herb run 80 min is standard)
- [ ] Round 2 options (pick one):
  - **Real Hue control**: scene tiles actually switch scenes. Options: Hue's cloud API (free developer sign-up), or a small Android "shell" app (Stage 2) that talks to the bridge on your Wi-Fi
  - **Stage 2 launcher app**: the hub becomes your real home screen; also fixes the hourly Google reconnect and enables Hue locally (v0.2.0 built, see `android/README.md`)
  - **More tiles**: Google Home shortcuts for specific devices, a photo slideshow when idle, a habit tracker, a shopping list, a month calendar view, add calendar events from the hub
