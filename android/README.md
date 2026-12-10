# Tablet Hub Android app (home-screen shell)

A tiny Android app that makes the hub your real home screen. It shows the live hub page
(https://brentzukowski.github.io/tablet-hub/) full screen and adds a "bridge" (`window.HubNative`)
for things a web page can't do:

| Bridge call | What it does |
| --- | --- |
| `getToken(cb, interactive)` | Google access token from Android's own sign-in. Renews quietly, so no hourly "Reconnect Google" |
| `listApps()`, `appIcon(pkg)`, `launchApp(pkg)` | The All apps panel and the hub's app buttons |
| `speech(cb)` | Voice notes through Android's voice typing (web speech doesn't work inside apps) |
| `openHomeSettings()` | Opens Android's "Default home app" screen (to switch back to Lawnchair) |
| `hue(cb, method, url, body)` | Groundwork: one request to the Hue bridge on the home Wi-Fi. Home-network IPs only; the bridge's certificate is remembered on first use and refused if it changes |
| `version()` | App version |

Only pages under `https://brentzukowski.github.io/tablet-hub` can use the bridge. Every other link
opens outside the app. Back closes the top panel; Home jumps to the first page.

## How it's built
- Plain Java, one screen, no AndroidX code. Package `io.github.brentzukowski.tablethub`, Android 8+.
- GitHub Actions (`.github/workflows/android.yml`) builds an **unsigned** APK on every push that touches `android/`.
  Download it from the run's "tablet-hub-apk" artifact.
- It is then signed with the hub's own key, which is **not** on GitHub (kept in Brent's private project files
  and PC). Every update must use the same key, or Android refuses it. Signing uses Google's `apksig` library:
  `java -cp apksig.jar:. Sign <key.jks> <password> hub <unsigned.apk> <signed.apk>`.
- Key fingerprint (public, safe to show): SHA-1 `2D:CA:EB:4E:9B:14:E9:34:45:99:CD:30:CC:BB:D2:99:6A:89:9A:D7`.

## Google sign-in setup for the app (one time)
In Google Cloud (project "Tablet Hub") > Google Auth Platform > Clients > Create client:
type **Android**, package name `io.github.brentzukowski.tablethub`, SHA-1 as above. No ID needs copying
into the code: Android matches the app by package name and fingerprint.

## Install / update (from the PC, tablet on wireless debugging)
`adb install -r tablet-hub-v0.2.0.apk`, then on the tablet press Home and pick **Tablet Hub**, "Always".
Back to Lawnchair any time: hub Settings > "Change home app", or Android Settings > Apps > Default apps > Home app.
