# PWA native integration
Installed supported share targets accept text, URLs and one JPEG/PNG/WebP/GIF up to 5 MB. POST /share-target is intercepted by the service worker; temporary origin-local cache entries are consumed on launch, with a ten-minute retrieval window and opportunistic expiry cleanup. No automatic upload or send; review first. Existing composer draft is preserved. No arbitrary video/document sharing. Manifest changes may require reinstall/update. Test Android native share sheet from YouTube/browser/photos. iOS Safari share-target support is not assumed.
Badge counts delivered grouped push notifications since last foreground visit (cap 99), not exact unread messages. Persistent worker counter, clears on foreground, notification tap and unsubscribe; API failures are nonfatal. Numeric badges depend on platform; Android Chromium generally uses notification dots rather than the Badging API; iOS installed PWA requires notification permission. Test on physical devices. Generic alerts remain the fallback for older servers and subscriptions without preview opt-in.

## Regression tests
Run node --experimental-strip-types --test tests/*.test.mjs. Worker tests execute actual scripts with simulated service-worker APIs, verifying local multipart storage, redirect, invalid files, concurrent inbox capacity, badge increments/cap/clear and manifest. These do not replace installed-device tests. Share parsing is byte-bounded (6 MiB including multipart overhead), serialized, and uses absolute same-origin redirects. A cache delete must succeed before returning a consumed draft.

## Launch artwork
The existing mascot is retained. Native launch uses SVG where supported and a directly rasterized 1024px PNG, not an enlarged 192px bitmap. The HTML startup placeholder uses SVG and disappears when React mounts. Native splash rendering and installed icon refresh are controlled by the OS/browser; update or reinstall on devices with cached artwork.

## Quiet hours
New subscriptions default to quiet hours off. Existing saved preferences remain unchanged. Quiet hours, when enabled, suppress background alerts from midnight to 6 AM local time. Grouped push notifications are batched for 10 seconds and subject to a two-minute cooldown; foreground sessions are suppressed. For testing, turn off quiet hours, background the receiving device, and send a message from a second device. The receiving OS must permit notifications.

## Notification invitation
On first supported installed launch (standalone display or iOS standalone) or the appinstalled event, users with default notification permission and no saved preferences receive a one-time invitation. Native permission is requested only on explicit Enable notifications click. Maybe later or outside dismissal persists the invitation marker per origin; storage clearing may reset it. Existing subscriptions and denied permissions are not prompted again. Notification settings also closes on outside pointer interaction and Escape.

## Message previews
New users enable previews by default when explicitly opting into notifications, with lock-screen disclosure. Existing users keep generic alerts until they enable Show message previews and save preferences. The newest message in each 10-second batch is shown, bounded to 120 Unicode code points plus ellipsis, with a batch count when applicable. Photo and voice-only messages use labels. No media URLs are included in attachment-only previews. Deploy the backend preview support first. Existing grouping, foreground suppression and cooldown remain unchanged.

## Local image optimization
Picker and shared images pass the original 5 MiB check before encoding. Static images are decoded locally, limited to 32 megapixels, resized toward a 1920px longest edge, encoded as WebP at 0.90 quality (JPEG/PNG fallback), and sent only if the candidate is smaller and within the limit; otherwise retain the original. GIF/APNG/animated WebP retain their original bytes. No HTTP body compression is needed. Server-side raw byte validation remains authoritative. Browser decoding itself may allocate memory before dimensions are checked; native decoder and provider limits still apply.
