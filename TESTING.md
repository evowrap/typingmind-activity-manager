# Validation record

Date: 10 December 2026. Release: 1.0.0.

## Passed

- Official TypingMind extension documentation reviewed.
- Live TypingMind DOM selectors, original-chat navigation hash and stored chat schema inspected read-only.
- Existing application data backed up through TypingMind's own Export control before installation.
- Syntax check and **22 Node unit/security tests** passed.
- **26 browser integration assertions** passed against the exact versioned release asset on GitHub Pages.
- Hosted script returns HTTP success, a JavaScript MIME type, and `Access-Control-Allow-Origin: *`.
- Global ordering, folder dots, manual status locking, priority pins, read/unread, dashboard filtering and restart persistence verified in the synthetic fixture.
- Synthetic core chat records compared byte-for-byte before/after manual actions and automatic detection: unchanged.
- Concurrent forced refresh, untrusted title escaping, disable, cleanup and re-enable tested.
- A simulated streamed response was observed as yellow while active, then blue and unread after settling. No completion status was inferred.
- Focused, visible latest-response end automatically cleared unread; the other conversation stayed unread.
- Final release loaded with adaptive theme. Light and dark presentation inspected.
- Installed into the Mac TypingMind PWA with user approval, then restarted successfully.
- Live dashboard/Recents, correct mounting point, original conversation navigation and existing folder preservation verified.
- A temporary priority pin survived a full live application reload, then was removed to restore the original preference.
- A single Activity Manager panel remained after reload; native Mac application accessibility confirmed Activity Manager, Recents and folders present.
- No model requests were sent during development/testing and no chat content was published.

## Installation URL

The installed URL includes a cache-version suffix to avoid retaining an earlier development asset:

```
https://evowrap.github.io/typingmind-activity-manager/activity-manager.js?v=1.0.0-final
```

The stable unversioned endpoint is also available:

```
https://evowrap.github.io/typingmind-activity-manager/activity-manager.js
```

## Limits of this verification

There is no documented stable TypingMind generation event contract. Yellow relies on observed UI activity; saved response detection uses polling and a settling period. Synthetic streaming was tested; a new paid provider request was deliberately not sent merely to test status colours.

Desktop notifications are implemented and off by default. Actual macOS notification delivery was not tested because it requires browser/OS notification permission. They can be enabled in Activity Manager settings.

Optional model status instructions are documented and available in extension settings. Existing system/internal prompts were not changed. Natural-language classification and assistant-supplied status markers are not independent proof of successful task completion.

Future TypingMind schema/DOM changes may require an adapter update. Cross-device status synchronization is not implemented.
