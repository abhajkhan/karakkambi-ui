<p align="center">
  <img src="public/icons/karakkambi.svg" width="104" alt="Karakkambi mascot">
</p>

# Karakkambi — The Living Chatroom

A little world of strangers. Karakkambi is an anonymous, real-time public chatroom with a playful Malayalam-inspired interface, text, photos and voice messages. Install it as a Progressive Web App (PWA) on supported devices.

[Open Karakkambi](https://karakkambi.vercel.app) · [Backend repository](https://github.com/abhajkhan/karakkambi-backend)

## Features

- **Living chatroom:** animated scenery, automatic or manual day/night themes, expressive mascots, optional sound effects and ambient audio.
- **Conversation starters:** tap the mascot inside the message composer to suggest a topic. Repeated taps rotate suggestions without overwriting manually edited drafts or forcing the keyboard open.
- **Messaging:** text (up to 500 characters), image attachments and recorded voice messages; swipe to reply, cancel a reply, jump to a loaded referenced message and long-press to copy text.
- **Real-time activity:** online count, typing indicators, join/leave animations, connection status and automatic reconnection.
- **History:** cursor-based loading of older messages, stable scroll positioning, bounded reconnect recovery, acknowledged sends and duplicate protection.
- **Media:** JPEG, PNG, WebP and GIF images up to **5 MiB (5,242,880 bytes)**, with matching server-side limits. Static images are optimized locally using Canvas (WebP quality 0.90, maximum target edge 1920px); the original is retained if encoding is not smaller, and animations are preserved. The actual encoded bytes and their MIME type are sent, not multipart or base64. Voice recordings use signed Cloudinary uploads; playback is coordinated so only one recording plays at a time.
- **Native PWA features:** installation, high-resolution launch artwork, share-target support, optional push notifications and supported app icon badging.

## Technology

| Area | Technology |
| --- | --- |
| UI | React 19, TypeScript, Vite 7, Tailwind CSS 3, custom CSS, Lucide |
| Network | Socket.IO Client, Axios, Fetch |
| Media | MediaRecorder, Web Audio API, HTMLAudioElement, Cloudinary |
| PWA | vite-plugin-pwa / Workbox, Web App Manifest, service-worker scripts |
| Quality | ESLint, TypeScript, Node test runner, Playwright, GitHub Actions |

## Architecture

```mermaid
flowchart LR
    U["Browser / installed PWA"] -->|"HTTPS REST: history, images, push"| B["Express backend"]
    U <-->|"Socket.IO: chat, ACKs, typing, presence"| B
    B --> M[("MongoDB")]
    B -->|"Validated image upload"| C["Cloudinary"]
    U -->|"Signed voice upload"| C
    C -->|"Media delivery"| U
    B -->|"Web Push / VAPID"| P["Push provider"]
    P --> S["Service worker"]
    S -->|"Notification / badge"| U
```

The frontend does not store the shared chat database. REST loads history; Socket.IO handles live messages and acknowledged delivery. Message IDs deduplicate overlapping history and real-time events. The server owns persistence, upload validation and push dispatch.

## Getting started

### Prerequisites

- Node.js 22 (the version used in CI)
- pnpm 9.0.0 (pinned in package.json)
- A running, compatible [Karakkambi backend](https://github.com/abhajkhan/karakkambi-backend), with MongoDB and Cloudinary configured for media features

```bash
git clone https://github.com/abhajkhan/karakkambi-ui.git
cd karakkambi-ui
corepack enable
pnpm install --frozen-lockfile
cp .env.example .env
```

Set the backend origin in `.env`:

```dotenv
VITE_SOCKET_URL=http://localhost:4000
```

Use an origin without an API path. This public build-time value is used for both REST and Socket.IO; never place credentials in a `VITE_*` variable. The backend must allow the frontend origin.

```bash
pnpm dev       # http://localhost:5173
pnpm build     # type-check and produce dist/
pnpm preview   # serve the production build locally
pnpm lint
```

For installed PWA and service-worker testing, use a production build served from HTTPS or a supported localhost secure context. Microphone access and notifications require browser permission.

## Notifications and sharing

On a supported first installed launch, the app offers a one-time notification invitation. Permission is requested only after explicit opt-in. Settings can be opened from the bell and dismissed by tapping outside or pressing Escape.

- Grouped alerts are dispatched in roughly 10-second batches, with a two-minute per-subscription cooldown; activity-only mode is available.
- Quiet hours are off for new subscriptions; when enabled, alerts are suppressed between midnight and 6 AM local time.
- New subscribers can receive message previews by default. Existing subscribers must enable previews and save preferences. Previews show the latest message in a batch (up to 120 Unicode code points plus ellipsis), or a media label for attachment-only messages. Turn previews off for lock-screen privacy.
- Foreground chat sessions are normally excluded from push delivery. Badge counts represent delivered grouped notifications, not exact unread message counts.
- Supported native share sheets accept text, links and one image up to 5 MiB. Shared content is held temporarily on the device and presented for review; it is never automatically sent.

Platform support varies. iOS push requires a supported Home Screen installation, and native share-target support on iOS is not assumed. The operating system controls splash artwork, notification display and badging. See [PWA notes](docs/PWA.md).

## Project layout

```text
public/
  icons/                   App icons and scalable launch artwork
  manifest.json            Installation and native share configuration
  push-worker.js           Notification display and click handling
  badge-worker.js          Local badge counter
  share-worker.js          Temporary native share inbox
src/
  components/              LivingWorld, ChatRoom, MessageBubble, VoiceRecorder, settings
  hooks/                   Socket connection, typing and voice recording
  services/                History, image uploads, push subscriptions, sharing, badges
  utils/                   Message merging, audio coordination, timestamps
  types/                   Message and payload types
  constants.ts             Message length, cooldown and image limit
  App.tsx / main.tsx       Application entry
tests/                     Node regression tests and Playwright browser tests
docs/                      Deployment, security, testing and PWA guidance
vite.config.ts             Build and service-worker generation
```

## Testing

```bash
pnpm install --frozen-lockfile
pnpm build
pnpm lint
node --experimental-strip-types --test tests/*.test.mjs
pnpm audit --audit-level moderate
```

Browser integration tests are intentionally restricted to the approved isolated QA backend. They build the frontend against that origin and start Vite preview on port 5173:

```bash
export VITE_SOCKET_URL=https://qa-karakkambi-backend.onrender.com
pnpm build
pnpm exec playwright install chromium
pnpm exec playwright test
```

The QA backend must be available and allow `http://localhost:5173`. Tests may create QA messages; never point them at production. On Linux CI, browser installation also provisions system dependencies. Automated browser tests do not replace physical-device checks or live media and push smoke tests. See [testing guidance](docs/TESTING.md).

## Deployment and compatibility

Deploy as a Vite static site (Vercel, output `dist`), with the matching HTTPS backend origin configured at build time. Deploy backend changes first in a coordinated release. The current client requires `POST /api/upload/image` and its verified attachment token; the obsolete image-signature endpoint has been retired. Old installed clients must update before uploading images. Voice upload signatures remain supported.

Verify the generated service worker and precache, installation, media, reconnect recovery and push delivery on staging before promoting. Cached installed artwork may need an update or reinstall. See [deployment and rollback](docs/DEPLOYMENT.md).

## Privacy and security

Karakkambi is a **public anonymous chatroom**, not an end-to-end encrypted messaging service. Do not post confidential information. The backend removes expired messages and managed media through scheduled seven-day retention cleanup; backups, third-party caches and device notifications have their own lifetimes. Image limits, media validation, rate limits, input validation and attachment authorization reduce abuse but do not guarantee complete protection. Never expose server secrets or attachment tokens in logs. Report security issues privately to the repository owner.

See [security notes](docs/SECURITY.md) and [backend security guidance](https://github.com/abhajkhan/karakkambi-backend/blob/main/docs/SECURITY.md) for limitations and remaining hardening work.
