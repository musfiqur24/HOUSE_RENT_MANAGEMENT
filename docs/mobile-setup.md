# Mobile setup

This document covers running the Expo app against the Next.js backend, including the cases where a phone cannot reach `localhost`.

## 1. Backend

```bash
# repo root
npm install
npm run dev:web        # http://localhost:3000
```

The mobile API lives at `http://localhost:3000/api/mobile/v1`. OpenAPI is at `/api/mobile/v1/docs` (non-production) and `docs/api/openapi.json`.

Required web env: `MONGODB_URI`, `AUTH_SECRET`, `APP_URL` (must be the public origin used in SMS links and deep links). See `.env.example`.

## 2. API URL per device

| Where the app runs | `EXPO_PUBLIC_API_URL` |
|---|---|
| Android emulator | `http://10.0.2.2:3000` |
| iOS simulator | `http://localhost:3000` |
| Physical phone on the same Wi-Fi | `http://<your-LAN-IP>:3000` |
| Tunnel / remote | `https://<tunnel-or-domain>` |

For a physical phone, the web server must listen on all interfaces:

```bash
npx next dev -H 0.0.0.0
```

and the firewall must allow port 3000. A tunnel (`ngrok http 3000`, Cloudflare Tunnel) is the simplest option when LAN access is blocked.

**Real devices need a public HTTPS domain for production.** App Links/Universal Links, push and SMS invoice links only work reliably with HTTPS.

## 3. App

```bash
cd mobile
npm install
cp .env.example .env.local
# edit EXPO_PUBLIC_API_URL and EXPO_PUBLIC_APP_URL
npx expo start
```

Create a development build for native modules:

```bash
npx expo run:android      # needs Android Studio/SDK + a device or emulator
# or
eas build -p android --profile development
```

## 4. Push notifications

1. `eas init` to attach an Expo project id (`EAS_PROJECT_ID` / `extra.eas.projectId`).
2. Firebase project with FCM credentials uploaded to Expo for Android.
3. APNs key uploaded for iOS (Apple Developer account).
4. Backend: set `PUSH_PROVIDER=expo` and configure nothing else (Expo relays to FCM/APNs). The default `mock` logs messages.
5. Device registration happens automatically after sign-in (`POST /api/mobile/v1/devices`).

## 5. Deep links / App Links

- Custom scheme: `rentapp://` (payment return, dev).
- HTTPS App Links: the backend serves `/.well-known/assetlinks.json` and `/.well-known/apple-app-site-association`.
  - Set `ANDROID_PACKAGE_NAME`, `ANDROID_SHA256_CERT_FINGERPRINTS` (release keystore fingerprint), `IOS_BUNDLE_ID`, `APPLE_TEAM_ID`.
- `EXPO_PUBLIC_APP_URL` must match the domain in `app.config.ts` (`intentFilters` / `associatedDomains`).

SMS invoice links use `https://<domain>/i/<token>`; when the app is installed the OS opens the app route, which shows the public web receipt in an in-app browser.

## 6. Payment proof uploads

The backend stores uploaded proof files under `public/uploads/claims` (gitignored). In production use object storage behind the same endpoint; size/type limits (5 MB, PNG/JPEG/WebP/PDF) are enforced server-side.

## 7. Testing the APK

### Option A - local emulator (what this machine has)

The Android SDK and an AVD are installed:

```powershell
$sdk = "$env:LOCALAPPDATA\Android\Sdk"
& "$sdk\emulator\emulator.exe" -avd Medium_Phone_API_36.0
& "$sdk\platform-tools\adb.exe" devices          # emulator-5554  device
```

Build a **release APK** locally (bundled JS, no Metro needed):

```bash
cd mobile
npx expo prebuild -p android
cd android
$env:ANDROID_HOME="$env:LOCALAPPDATA\Android\Sdk"
./gradlew assembleRelease
adb install -r app/build/outputs/apk/release/app-release.apk
adb shell am start -n com.homerental.app/.MainActivity
```

For a **debug APK** instead, run `npx expo run:android` (starts Metro and installs) or `./gradlew assembleDebug` plus `adb reverse tcp:8081 tcp:8081` while Metro runs.

The app must reach the backend:

- emulator: `EXPO_PUBLIC_API_URL=http://10.0.2.2:3000` (host machine's localhost)
- physical phone: `http://<your-LAN-IP>:3000` and `npx next dev -H 0.0.0.0`
- production: an HTTPS domain

### Option B - physical Android phone

1. Enable Developer options → USB debugging, connect via USB, accept the prompt (`adb devices` shows it).
2. `adb install -r app-release.apk`
3. Open **Rent Portal**, sign in as a tenant or admin.

Or send the APK file to the phone and install it directly (allow "install unknown apps").

### Option C - EAS cloud build

```bash
cd mobile
eas build -p android --profile preview   # signed APK, no local Android SDK
```

### What to test on device

- Sign in as admin and tenant; forced password change on first login.
- Dashboard, invoices, pay now, statement, notifications, announcements.
- Language switch **EN | বাং** - check conjunct letters, wrapping and line height.
- Record a manual payment on the web and see it in the app; approve a tenant claim.
- Push (foreground/background/killed) and a notification deep link.
- Airplane mode: cached screens still render, payment actions are blocked.
- Rotate/one-hand use, large font scaling, dark mode.

Automated UI smoke (what I run here): `adb shell uiautomator dump` to locate elements, `adb shell input tap/text` to drive the flow, `adb exec-out screencap` for screenshots, and `adb logcat` for crashes. Maestro flows live in `mobile/e2e/`.

## 8. Common problems

- **Network request failed**: wrong API URL, server bound to localhost only, or firewall. Try the tunnel.
- **401 loop**: device clock skew or `AUTH_SECRET` changed (all tokens invalid) - sign in again.
- **Push not arriving**: using Expo Go, missing FCM/APNs credentials, or permission denied.
- **Bangla not rendering**: the app falls back to the system font; a device without a Bengali font needs a bundled font (tracked follow-up).
