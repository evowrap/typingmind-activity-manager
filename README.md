# TypingMind Activity Manager

A local-only global Recents list, activity dashboard and status manager for TypingMind. MIT licensed, dependency-free, with no extra model calls or subscription.

## Install

Stable extension URL:

```
https://evowrap.github.io/typingmind-activity-manager/activity-manager.js
```

1. Export a backup in TypingMind **Settings → App Data & Storage → Export**.
2. Open **Settings → Advanced Settings → Extensions**.
3. Paste the URL above, install, and restart/reload TypingMind.
4. Open Chats. Activity appears near the top of the sidebar. The gear opens settings.

The verified installation uses `?v=1.0.1` on the URL to bypass previously cached development assets. The base URL above remains the stable endpoint.

The extension is executable JavaScript with full application privileges. Review `activity-manager.js` before installing. Only install this repository's verified URL. Hosting serves public source code; the extension never sends your chats to GitHub or another service.

## What it does

- **Global Recents** across all locally available folders, ordered by last activity, with relative timestamps and exact times on hover. Each link opens the original chat.
- **Dashboard** counts and filters for every status and unread responses. Filters apply to the extension's cross-folder list, leaving native folder filters/sorting untouched.
- **Folder indicators** on currently rendered chat entries, matched by stable chat ID. Collapsed/virtualized entries receive dots when TypingMind renders them.
- **Manual statuses**, automatic/manual overrides, read/unread controls and independent priority pins, available from a dot or `⋯`.
- **Unread tracking** for new or changed saved assistant responses, with optional automatic clearing when the end of the newest response is visible in the focused app for at least two seconds. A manually marked unread chat stays unread until you leave and revisit it, or explicitly mark it read.
- **Optional desktop notifications**, off by default, require browser permission. Notifications contain generic wording, never titles or message text. They are deduplicated by response and throttled to one per 15 seconds. Concurrent-tab deduplication uses the browser Locks API where available.
- Settings to enable/disable individual features, choose 3–100 Recents, include archived chats, collapse Activity/dashboard/Recents, and export/restore extension settings.

## Status meanings

| Colour | Status | Automatic behaviour |
|---|---|---|
| Red | Action required | Explicit local text rules identify requests for input/approval. Also used when an instruction is saved but no active generation can be observed, or observed generation disappears without a settled response. Inspect the reason in the status menu. |
| Yellow | In progress | Only while a generation control or changing assistant output is observed. Observation expires after navigation. Manual yellow is labelled as a manual choice. |
| Blue | Ready for review | A new saved assistant response has settled. This does **not** assert successful completion. |
| Purple | Awaiting external response | A narrow local rule finds explicit waiting for a customer, supplier, vendor or other external dependency, or a status marker says so. |
| Green | Completed | Manual choice or explicit assistant completion marker only. Never inferred from generation ending. |
| Grey | On hold | Manual choice, an explicit pause instruction, or an explicit assistant status marker. |
| Hollow dot | Unclassified | Existing chats start here; their historic work state and read history are not guessed. |

A manual status disables automatic status changes for that conversation until **Re-enable automatic classification** is selected. Unread tracking remains independent.

## Optional model instructions

The extension does not alter system prompts, internal prompts, chat messages or outgoing requests. Its settings contain optional instructions that you can add to your chosen global/agent system prompt. A final response can end with one standalone line:

```
[TMAM:ACTION_REQUIRED]
[TMAM:READY_FOR_REVIEW]
[TMAM:AWAITING_EXTERNAL]
[TMAM:COMPLETED]
[TMAM:ON_HOLD]
```

Use only one appropriate marker. `COMPLETED` means the entire task is finished, with no outstanding action, review or approval; otherwise prefer `READY_FOR_REVIEW`. Markers are model claims, not independent proof. Do not include them in examples or quotes. The extension ignores markers inside fenced code blocks and block quotes. They remain in the original message; the extension never edits conversation content.

Internal summarisation/title prompts are unsuitable for project status: they do not provide a reliable completion event or control normal assistant replies. A final-response convention is the practical optional alternative, with no additional API calls. It adds only a short line to normal responses.

## Privacy and data safety

The production script:

- Makes **no network requests**, imports no dependencies, and never reads API key settings.
- Opens the existing IndexedDB `keyval-store` / `keyval` store using **readonly** transactions, limited to `CHAT_` keys. Database creation/upgrades are aborted.
- Reads chat IDs, titles, dates and final message text locally. It does not retain full chats in extension storage, read attachment blobs, or modify core records.
- Saves only extension settings, status, pins, read/unread state, short reasons and message fingerprints under `tm-activity-manager:v1:` localStorage keys. No chat text or titles are persisted there.
- Does not rename, move, delete, duplicate or rewrite chats or folders, and does not patch network functions or internal application state.
- Uses text nodes for untrusted titles rather than inserting chat content as HTML.

The extension's metadata is local to this browser/origin. TypingMind may sync the installed extension URL as a preference, but **this extension does not implement cross-device status sync**. Use Export/Restore in its settings if you want to transfer status metadata. Extension backups contain chat IDs and activity metadata; keep them private.

## Compatibility and honest limitations

Verified against TypingMind's current DOM and stored chat schema on 10 December 2026:

- `sidebar-beginning-part` is the mounting point.
- `sidebar-chat-item` and `data-element-key` identify existing chat rows.
- `ai-response` / `data-message-uuid` identify rendered assistant output.
- `#chat=<ID>` opens the original conversation.
- Chat records use `chatTitle`, `updatedAt`, `createdAt`, `messages`, `archivedAt`, `deletedAt`, and message `uuid`/`role`/`content`.

TypingMind documents DOM identifiers and local storage access, but **does not document a stable generation event API**. Generation-control selectors are guarded capability checks, not a guaranteed event contract. This version uses observed UI activity plus read-only polling of saved chat data. A settled saved reply is available for review; it may have been interrupted and is not proof the task finished.

- Current chat polling is around 1.5 seconds; full cross-folder scans around 15 seconds (30 seconds when hidden). A changed response must be stable for at least eight seconds before new-response processing. Background browser throttling may make updates slower.
- When activity can no longer be observed, yellow expires; no background job is invented. This extension cannot make models continue working after a response or when the application is closed/asleep.
- External tools, third-party replies, remote jobs and another device's unsynced chats cannot be observed independently.
- Local language rules are deliberately narrow and English-oriented. Use manual overrides for ambiguous cases.
- Multi-model/branched messages are represented by the latest saved top-level assistant response; individual branches are not separately managed.
- Initial installation baselines historic responses as read/unclassified. It cannot recover previous unread history.
- A TypingMind schema/DOM change may require an adapter update. Missing storage fails visibly without creating or writing a database. Activity appears only inside the native chat sidebar. In Settings and other sections without that sidebar, its panel and dialogs are hidden; returning to Chats restores the panel.
- The extension is available while the app is open. Desktop notification delivery depends on browser/macOS permission and background restrictions.

## Disable, uninstall and recovery

**Immediate disable:** Activity gear → **Disable now**. This stops processing and removes folder dots. Click the visible Enable control to resume.

**Uninstall:** remove/disable the extension URL in TypingMind Settings → Extensions and reload. Existing chats and folders are unaffected. Extension metadata is retained, allowing reinstall to recover your statuses.

**Recovery:** open [TypingMind Safe Mode](https://www.typingmind.com/?safe_mode=1), then remove the extension from Extensions settings. Safe Mode prevents extension loading.

An advanced developer can use `TypingMindActivityManager.destroy()` to remove the running UI/timers. To erase only extension metadata after uninstalling, delete localStorage keys beginning `tm-activity-manager:v1:` using DevTools. Never clear all TypingMind storage. Export extension metadata first if you may want it again.

## Development and testing

No build step or dependencies:

```sh
npm test
npm run check
```

`activity-manager.test.js` covers state transitions, conservative classification, unread baselines, manual overrides, ordering, malformed input, readonly database access, and creation prevention.

`test-fixture.html` is an isolated synthetic workspace with integration checks and a streamed-response simulator. It intentionally writes fixture data **only on its separate test origin** and refuses to run on typingmind.com. Never import real chat exports into this fixture or commit them to this repository.

Open the [isolated browser test](https://evowrap.github.io/typingmind-activity-manager/test-fixture.html) and click **Run integration tests**. The tests compare core chat records before/after extension actions, exercise status controls, pins, persistence, unread filtering, automatic response classification, text escaping, disable and re-enable. The simulator uses no API calls.

## Hosting and updates

GitHub Pages serves the root of the `main` branch. The `.js` resource must return JavaScript MIME type and cross-origin permission. Do not use raw.githubusercontent.com as the install URL: raw responses may have the wrong MIME type for an executable extension.

Updates to `main` update the stable script URL after Pages deployment. After updating, reload TypingMind. If it retains a cached version, reinstall with a version query such as `?v=1.0.1`. Review public changes before upgrading. The script has no remote loader or runtime dependency.

## References

- [Official TypingMind extension documentation](https://docs.typingmind.com/typingmind-extensions)
- [Source repository](https://github.com/evowrap/typingmind-activity-manager)

See `CHANGELOG.md` for release history and `TESTING.md` for validation results and remaining limits.
