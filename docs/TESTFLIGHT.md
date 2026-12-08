# Shipping Sacred to TestFlight

Written 7 December 2026. Facts here were read off this repo; anything about
Apple's own screens is from their documented behaviour and is worth
re-checking, because App Store Connect changes often.

## What this app is, as far as Apple is concerned

| | |
|---|---|
| Bundle id | `com.eidos.sacred-mobile-app` |
| Apple team | `64GUY28T6K` |
| Version | `1.0.0` (`app.json` → `expo.version`) |
| Build number | `1` (`app.json` → `expo.ios.buildNumber`) |
| Extensions | `DeviceActivityMonitorExtension`, `ShieldConfigurationExtension`, `ShieldActionExtension` |

Three app extensions matter more than they look. Each is a separate target
with its own bundle id and its own provisioning profile, and each needs the
Family Controls entitlement. A build that signs the app but not an extension
fails at upload, or uploads and then blocks nothing.

## Blockers to clear before any upload

### 1. Family Controls, for distribution

Screen Time blocking uses FamilyControls. The development entitlement is
granted automatically; **the distribution entitlement is not**. It has to be
requested from Apple and approved, for the app and for each of the three
extensions.

Nothing in the JavaScript can tell you it is missing. The app installs, runs,
lets a tester pick apps, and then blocks nothing. Confirm it is approved
before inviting anyone.

### 2. A privacy policy at a public URL

The app now has a privacy policy screen at Settings → Privacy Policy, and
that is not enough. App Store Connect has a Privacy Policy URL field, and a
reviewer has to be able to read the policy **without installing the app**.

Publish the same text the app shows (`lib/legal.ts`) on a web page and put
the URL in App Store Connect. The text carries a notice saying it has not
been reviewed by anyone qualified; get that review before it is public.

### 3. Account deletion

App Store Review Guideline 5.1.1(v) requires any app that lets people create
an account to let them delete it from inside the app. Sacred creates accounts
three ways — Apple, Google, email — and **has no delete path at all**. There
is no profile or user delete in `lib/database.ts`, none in
`store/useAuthStore.ts`, none in the migrations.

This needs a server-side delete (a Supabase edge function, or an admin call)
and a Settings row. Beta Review is lighter than full App Review, so this may
not stop a TestFlight build; it will stop release, and it is cheaper to build
now than after a rejection.

### 4. Export compliance

Already handled: `ITSAppUsesNonExemptEncryption` is `false` in `app.json`, so
uploads will not ask about encryption every time.

## Two ways to upload

### EAS (what this repo is set up for)

`eas.json` exists and `eas-cli` is installed.

```
eas login                       # check with: eas whoami
eas build --platform ios --profile production
eas submit --platform ios --latest
```

The `production` profile sets `autoIncrement: true`, and `cli.appVersionSource`
is `remote`, so **EAS takes the build number from App Store Connect and
increments it there**, ignoring the local `ios.buildNumber`. That is fine, and
it is why the local value only matters for the Xcode path below.

The first `eas build` asks about credentials. Letting EAS manage signing is
the easy path, and it is the one that handles the three extensions without
you creating six profiles by hand.

### Xcode / local archive

Useful when you want to see exactly what is signed.

```
cd /Users/abbottubeine/sacred-app
git fetch origin --prune
git worktree add -b release/1.0.0 ../sacred-release origin/main
cd ../sacred-release
cp /Users/abbottubeine/sacred-app/.env .
npm ci
export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
npx expo prebuild --platform ios --clean
open ios/Sacred.xcworkspace
```

Then Product → Archive, with the destination set to **Any iOS Device**, and
Distribute App → TestFlight & App Store from the Organizer.

Use **Xcode 26.6**, the one at `/Applications/Xcode.app`. Do not build this
app with Xcode 27: it has not adopted the iOS 27 UIScene life cycle and
crashes at launch.

Raise `ios.buildNumber` in `app.json` for every upload on this path. App
Store Connect rejects a build whose version and build number it has already
seen, and this path has no auto-increment.

## After the upload

1. The build appears in App Store Connect → TestFlight within about 5–15
   minutes, as "Processing".
2. Answer the export compliance question if it is asked. It should not be.
3. **Internal testers** (up to 100, on your team) need no review and can
   install immediately.
4. **External testers** need Beta App Review, and that needs the privacy
   policy URL, a description, and contact details.

## Checklist

- [ ] Family Controls distribution entitlement approved, app **and** all three extensions
- [ ] Privacy policy published at a public URL, and that URL in App Store Connect
- [ ] Privacy policy reviewed by someone qualified
- [ ] Account deletion built (required for release; do it before it blocks you)
- [ ] `APP_STORE_APP_ID` filled in at the top of `app/(tabs)/settings.tsx`, so Rate the App can link out
- [ ] Build number raised, if uploading through Xcode rather than EAS
- [ ] Blocking tested on a real iPhone, since the Simulator cannot do Screen Time

## Things that will waste your afternoon

- **The Simulator cannot test blocking.** Screen Time needs a physical device.
  A green Simulator run says nothing about whether blocking works.
- **"Launched application" is not "it is running."** Check with
  `xcrun devicectl device info processes --device <udid> | grep Sacred.app`.
- **`prebuild --clean` rewrites `ios/`.** Tracked files under `ios/` are older
  than the plugins, so the clean rebuild is required. Run
  `git checkout -- ios` after the build, never between prebuild and build.
- **An icon with an alpha channel is rejected**, even when every pixel is
  opaque. `assets/icon.png` is written without one; keep it that way if you
  replace it.
