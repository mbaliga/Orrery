# Orrery on Android, iPhone and iPad

A [Capacitor](https://capacitorjs.com) shell around the built page. `web/` is the source of truth; nothing here forks it. One plugin of
our own, `OrreryShell`, in Java and in Swift, lends the page what it cannot have: secrets, the save sheet, a copy of the workspace
outside the web view, and the back gesture ([`native/README.md`](../native/README.md)).

```bash
(cd ../web/fonts && npm install)
npm ci
npm run sync            # builds the page as a public build, stages www/index.html, runs cap sync
npm run open:android    # Android Studio
npm run open:ios        # Xcode, on a Mac
```

| | |
|---|---|
| Android applicationId | `com.asoc.orrery` (permanent once uploaded to Play) |
| iOS bundle id | `com.asoc.orrery` |
| Version | `../web/VERSION` on Android; the same number in `ios/App/App.xcodeproj` (the lane compares them) |
| Permissions | `INTERNET`, nothing else |
| Home screen widgets | nine, on Android ([docs/WIDGETS.md](../docs/WIDGETS.md)) |

## What proves it

- `mobile-android.yml`: lint, a debug APK, an unsigned bundle, then the app on an API 36 emulator
  (`android/app/src/androidTest`): start empty, add a task, close it, the back gesture, a secret in the keystore, the largest text.
- `mobile-ios.yml`: the app in an iPhone and an iPad simulator with `native/check.js`, then a release compile for a device, unsigned.

## Releasing on Android

1. Save the four signing secrets in the repository settings. The names are at the top of `mobile-android-release.yml`.
2. Run that workflow by hand. It gives you the signed bundle and an APK. It never uploads.
3. Go through [the device checks](../docs/DEVICE_CHECKS.md) with the APK.
4. Upload the bundle; the words are in `fastlane/metadata/android/en-US`, the answers in [`docs/PLAY_STORE.md`](../docs/PLAY_STORE.md).
5. Raise `versionCode` in `android/app/build.gradle` before the next upload.

## Releasing on iPhone and iPad

Needs an Apple developer account: choose the team in Xcode, archive, upload. `PrivacyInfo.xcprivacy` declares no tracking and no
collected data; the only encryption is https and the system's own, which is why `ITSAppUsesNonExemptEncryption` is false.
