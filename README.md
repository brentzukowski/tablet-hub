# Tablet Hub

A one-page home hub for an Android tablet: clock, next event, weather, Google Calendar, Google Tasks,
light-scene and app buttons, notes (typed or spoken) and timers. It's a PWA (a web page that installs
like an app and opens full screen). Plain HTML, CSS and JavaScript: no build step, nothing to install.

Until you sign in with Google it shows sample data, marked "Sample:".

## Files
| File | What it does |
| --- | --- |
| `index.html` | The page layout and the Settings panel |
| `styles.css` | The look (glass cards, time-of-day sky, portrait and landscape layouts) |
| `app.js` | Everything that moves: clock, weather, Google data, notes, timers |
| `sw.js` | Service worker: keeps the app usable offline |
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
Sign-in tokens last about an hour; when it lapses the status chip says "Tap to reconnect Google".

## Customizing
Everything in Settings (gear icon): name, accent colour, night dimming, weather location, the app buttons
(`Label | emoji | Android package name`), light scenes (`Name | colour | colour`) and timer presets (`Name | minutes`).

## Next steps
- [x] v0.1: Today, Home, Notes, Timers pages; Google Calendar, Tasks, Drive notes sync; hosted on GitHub Pages
- [ ] Use it for a few days; note what's annoying or missing
- [ ] Check the tree and allotment timer lengths (guesses; herb run 80 min is standard)
- [ ] Round 2 options (pick one):
  - **Real Hue control**: scene tiles actually switch scenes. Options: Hue's cloud API (free developer sign-up), or a small Android "shell" app (Stage 2) that talks to the bridge on your Wi-Fi
  - **Stage 2 launcher app**: the hub becomes your real home screen; also fixes the hourly Google reconnect and enables Hue locally (v0.2.0 built, see `android/README.md`)
  - **More tiles**: Google Home shortcuts for specific devices, a photo slideshow when idle, a habit tracker, a shopping list, a month calendar view, add calendar events from the hub
