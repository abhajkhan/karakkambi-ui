# Release candidate — Phase 7
Branch phase-7/release-hardening. Status: not approved for production. No version tag or production promotion. 
## Scope
Refined anonymous chat UI, day/night theme, mascot interactions (mood caption deliberately absent), typing/presence, acknowledged messaging, reconnect recovery, image/voice attachments, notification settings, PWA and dependency hardening.
## Evidence
Frozen frontend CI 48693430545 and backend CI 48693452215 passed with zero audit findings. Later quality runs 48693969196 and 48693926409 passed. Browser run 48693969199 failed before tests because the frontend repository's token lacks backend checkout access. New changes need fresh CI. See TESTING.md.
## Release gate
- [ ] All checks green on exact release SHAs, including Playwright.
- [ ] Live staging media upload/playback/retry and retention verified; attachment replay/legacy migration addressed.
- [ ] Android and iOS installed PWA, permission, delivery, mute/unsubscribe, mic/keyboard tested.
- [ ] Staging load/performance results recorded.
- [ ] Backend-first deployment and rollback verified; release approval obtained.
See DEPLOYMENT.md. No production credentials in client or test configuration.

- [ ] Native share target (text, URL, image, discard, existing draft) and badge lifecycle tested on supported physical devices. See PWA.md.
