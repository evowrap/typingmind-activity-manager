# Changelog

## 1.0.1 — 2026-12-11

- Removed the floating-panel fallback that covered TypingMind Settings navigation.
- Activity now stays in the native chat sidebar and detaches in other sections; open extension dialogs close when leaving Chats.
- Returning to Chats restores the same panel without duplicating it or changing statuses, pins or core chat data.
- Added seven browser regression checks for section navigation and starting outside Chats.

## 1.0.0 — 2026-12-10

- Global Recents across folders with timestamps and original-chat links.
- Six colour-coded statuses, plus an honest unclassified baseline for existing chats.
- Dashboard counts and cross-folder status/unread filters.
- Manual overrides, automatic mode restoration, read/unread controls and priority pins.
- Read-only local data adapter; separate extension-only storage.
- Conservative generation observation, response settling and local status classification.
- Optional final-response status markers; no prompt/content modifications or extra model calls.
- Optional generic desktop notifications with deduplication and throttling.
- Feature controls, collapsible panels, metadata export/restore, disable/uninstall guidance.
- Unit tests and isolated synthetic browser integration fixture.

- Fixed concurrent refresh requests and matched light/dark sidebar colours.
- Published on GitHub Pages, passed 22 unit tests and 26 browser checks, and verified installation in the Mac PWA.
