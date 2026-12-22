# Mobile release

Builds are managed with **EAS Build** (`mobile/eas.json`). Profiles:

| Profile | Output | Use |
|---|---|---|
| `development` | dev client APK/IPA | local development with native modules |
| `preview` | signed **APK** (Android), internal iOS | direct install / testers |
| `production` | AAB (Android), App Store build (iOS) | stores |

## Direct Android APK (no Play Store)

```bash
cd mobile
npm i -g eas-cli
eas login
eas init                      # links the Expo project id
eas build -p android --profile preview
```

EAS prints a download URL; install the APK on the phone (allow "install unknown apps"). This is the fastest way to distribute internally.

## Keystore / credentials

- `eas credentials` manages the Android keystore. **Back it up.** Losing it means existing installs cannot update in place (they must be uninstalled).
- Keep the keystore, its password and the Expo account in a password manager.
- `ANDROID_SHA256_CERT_FINGERPRINTS` on the backend must contain the release keystore fingerprint for App Links.

## iOS

- A real-device install requires an Apple Developer account, a provisioning profile and a registered device (ad hoc) or TestFlight/App Store.
- Simulator builds do not need an Apple account but cannot receive APNs push.

## EAS Update (JS-only OTA)

```bash
eas update --branch preview --message "fix statement labels"
```

Only JavaScript/asset changes can ship this way. New native modules, permissions, SDK upgrades or app config changes require a new build. Runtime versions are pinned by `app.config.ts` `version`.

## Versioning and force update

`GET /api/mobile/v1/app-config` returns `minAppVersion`, `latestAppVersion` and `maintenanceMode`. The app should block when its version is below `minAppVersion` and show a maintenance screen while the flag is set. Set them on the backend:

```bash
MOBILE_MIN_APP_VERSION=1.0.0
MOBILE_LATEST_APP_VERSION=1.2.0
MOBILE_MAINTENANCE_MODE=false
```

## CI

`.github/workflows/ci.yml` runs the mobile job: `npm ci`, lint, typecheck, i18n key parity and Jest. An EAS preview build on a tag can be added once `EXPO_TOKEN` is stored as a repository secret:

```yaml
- run: eas build -p android --profile preview --non-interactive
  env: { EXPO_TOKEN: ${{ secrets.EXPO_TOKEN }} }
  working-directory: mobile
```

## Checklist before publishing

- [ ] `EXPO_PUBLIC_API_URL` / `EXPO_PUBLIC_APP_URL` point at the production HTTPS domain
- [ ] `MOBILE_MIN_APP_VERSION` updated if force-update is needed
- [ ] Push credentials (FCM/APNs) configured and `PUSH_PROVIDER=expo`
- [ ] App Links fingerprints and `APPLE_TEAM_ID` set on the backend
- [ ] Keystore backed up
- [ ] `npm run typecheck`, `npm run lint`, `npm test`, `npm run i18n:check` pass
- [ ] Bangla rendering checked on a small Android screen
