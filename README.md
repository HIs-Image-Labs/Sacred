# Sacred — Prayer App

Transform distraction into devotion. Sacred intercepts your phone distractions and invites you to pray.

Built with React Native, Expo Router and TypeScript, with native modules for
system-level app blocking on iOS (Screen Time / FamilyControls) and Android
(overlay service).

---

## Quick start

**Prerequisites:** Node.js 18+, npm, and either Expo Go (for the JS-only demo)
or Xcode / Android Studio (for the native build).

```bash
npm install
npx expo start
```

Then press `i` for the iOS simulator, `a` for the Android emulator, or scan the
QR code with Expo Go.

> The prayer interruption features need a native build, not Expo Go.
> See **[docs/getting-started.md](docs/getting-started.md)**.

---

## Documentation

All docs live in **[docs/](docs/README.md)**. The most useful entry points:

| I want to… | Read |
| --- | --- |
| Build and run with native interruption | [docs/getting-started.md](docs/getting-started.md) |
| Set up the backend | [docs/setup/supabase-auth.md](docs/setup/supabase-auth.md), [docs/setup/supabase-database.md](docs/setup/supabase-database.md) |
| Understand iOS app blocking | [docs/platform/ios-screen-time.md](docs/platform/ios-screen-time.md) |
| Understand Android app blocking | [docs/platform/android-prayer-overlay.md](docs/platform/android-prayer-overlay.md) |
| Work on a feature | [docs/features/](docs/README.md#features) |
| Match the visual language | [docs/design-system.md](docs/design-system.md) |
| See what's planned | [docs/roadmap.md](docs/roadmap.md) |

---

## Features

- **Onboarding** — welcome, value proposition, app selection, frequency settings
- **Home dashboard** — today's prayer count, streak, quick actions, prayer log
- **Prayer intercept** — full-screen takeover with breathing animations
- **Active prayer** — timer, rotating scriptures, progress tracking
- **Prayer complete** — celebration with stats
- **Journey / stats** — weekly chart, streak, total time with God
- **Prayer schedule** — scheduled prayers backed by Supabase with notifications
- **App blocking** — native blocking of selected apps during prayer windows
- **Settings** — apps, duration, goals
- **Premium upgrade** — subscription flow (UI only; integrate RevenueCat for production)

---

## Project structure

```
sacred-app/
├── app/                  # Expo Router screens
│   ├── (onboarding)/     #   onboarding flow
│   ├── (tabs)/           #   main tab navigation
│   ├── (modals)/         #   modal screens
│   └── prayer-session.tsx
├── components/           # UI components (ui/, home/, PrayerLockScreen)
├── services/             # Screen Time, notifications, prayer interruption
├── store/                # Zustand state
├── hooks/                # Shared React hooks
├── lib/                  # Supabase client and helpers
├── config/               # App configuration
├── constants/            # Colours, prayers, scripture data
├── types/                # TypeScript types
├── ios-native/           # Native iOS modules (Screen Time, prayer overlay)
├── android-native/       # Native Android modules (overlay service)
├── plugins/              # Expo config plugins for the native modules
├── scripts/              # Build and native file-sync scripts
├── supabase/             # SQL migrations
├── __tests__/            # Jest tests
├── assets/               # Icons, images, fonts
└── docs/                 # Project documentation
```

---

## Development

```bash
npx expo start           # start the dev server
npx expo start -c        # start with a cleared cache
npx expo run:ios         # native iOS build
npx expo run:android     # native Android build
npx expo install <pkg>   # add a dependency
npx expo-doctor          # check for project issues
npm test                 # run the Jest suite
```

### Building for production

```bash
npm install -g eas-cli
eas login
eas build:configure
eas build --platform ios
eas build --platform android
```

If EAS cloud builds fail for Android, see
[docs/platform/android-local-builds.md](docs/platform/android-local-builds.md).

---

## Tech stack

| Layer | Choice |
| --- | --- |
| Framework | React Native + Expo |
| Routing | Expo Router (file-based) |
| State | Zustand |
| Backend | Supabase (auth, database) |
| Animation | React Native Reanimated |
| Native (iOS) | Swift — FamilyControls, ManagedSettings, DeviceActivity |
| Native (Android) | Java — overlay activity, service and bridge module |
| Language | TypeScript |

---

## Design

- **Theme:** dark mode, Hallow-inspired
- **Colours:** true black background (`#0d0d0d`), teal / purple / amber gradients
- **Type:** bold headlines, clean sans-serif
- **Motion:** smooth transitions via Reanimated

Full specification: [docs/design-system.md](docs/design-system.md).

---

## Notes

- iOS app blocking requires the Family Controls entitlement from Apple — see
  [docs/reference/apple-entitlement-request.md](docs/reference/apple-entitlement-request.md).
- The subscription flow is UI-only; integrate RevenueCat before shipping.

## Credits

Inspired by Hallow, the Catholic prayer app.

---

Built with ❤️ and faith.
