# Assets

Generated from the Sacred flame mark. The source SVGs that produced them are
not kept here: regenerate from `icon.svg` in the design folder if the mark
changes, and keep the constraints below.

- `icon.png` — iOS/App Store icon, 1024x1024. **Must have no alpha channel.**
  App Store Connect rejects an icon with transparency, even when every pixel is
  opaque, so the mark is drawn over a full-bleed opaque background rather than
  exported with a transparent one.
- `adaptive-icon.png` — Android adaptive foreground, 1024x1024, **with** alpha.
  Android masks this to a circle, squircle or rounded square depending on the
  launcher, so the mark is kept inside the central safe zone (about 66% of the
  canvas); anything outside it can be cropped away.
- `splash.png` — 1284x2778. Drawn on #0d0d0d to match `splash.backgroundColor`
  in app.json, so the letterboxing on other aspect ratios is invisible.
- `favicon.png` — 48x48, web only.
