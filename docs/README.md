# Sacred — Documentation

All project documentation lives here. Start with
[getting-started.md](getting-started.md), then jump to the area you need.

## Getting started

| Doc | What it covers |
| --- | --- |
| [getting-started.md](getting-started.md) | Build and run the app with native prayer interruption on iOS and Android |

## Setup

| Doc | What it covers |
| --- | --- |
| [setup/supabase-auth.md](setup/supabase-auth.md) | Create the Supabase project, configure auth providers and env vars |
| [setup/supabase-database.md](setup/supabase-database.md) | Database schema, migrations, row-level security |

## Platform

| Doc | What it covers |
| --- | --- |
| [platform/ios-screen-time.md](platform/ios-screen-time.md) | iOS app blocking via the Screen Time / FamilyControls APIs |
| [platform/android-prayer-overlay.md](platform/android-prayer-overlay.md) | Android native prayer overlay service and permissions |
| [platform/android-local-builds.md](platform/android-local-builds.md) | Building Android locally when EAS cloud builds fail |

## Features

| Doc | What it covers |
| --- | --- |
| [features/app-interruption.md](features/app-interruption.md) | How distraction interception works, and its platform limits |
| [features/prayer-lock-screen.md](features/prayer-lock-screen.md) | The prayer lock screen: scheduling, triggering, customisation |
| [features/prayer-schedule.md](features/prayer-schedule.md) | Prayer schedule feature wired to Supabase and notifications |

## Design and planning

| Doc | What it covers |
| --- | --- |
| [design-system.md](design-system.md) | Colour, type, spacing, radius, icon and component specs |
| [roadmap.md](roadmap.md) | Approved feature expansion plan — phases, data model, constraints |

## Reference

| Doc | What it covers |
| --- | --- |
| [reference/apple-entitlement-request.md](reference/apple-entitlement-request.md) | Draft of the Family Controls entitlement request to Apple |
| [reference/testing-prayer-interruption.md](reference/testing-prayer-interruption.md) | Manual test plan for the prayer interruption flow |

## Archive

Historical notes kept for context. They describe the state of the project at the
time they were written and are **not** maintained — see
[archive/README.md](archive/README.md).

## Related

- [../supabase/migrations/README.md](../supabase/migrations/README.md) — how to run and verify SQL migrations
- [../assets/README.md](../assets/README.md) — app icon and splash asset requirements
