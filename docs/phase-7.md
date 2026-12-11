# Phase 7 baseline
Branch created from visible main 3e736ee; incorporates newer redesign head fa2ab32 (main is its ancestor), including user image support and deliberate removal of mascot mood text. Remove unused mood variables without restoring caption. No production changes. Use pnpm frozen lockfile for checks; secondary npm lockfile reviewed separately.

## Regression testing
Node 22 type stripping runs pure message merge tests without adding dependencies. CI also audits the pnpm lockfile, including development dependencies. Preserve existing draft when selecting a suggested topic. Browser-level testing follows separately.

## Dependency remediation
CI-generated manifest and lockfile committed after clean candidate audit and passing tests. Frozen installs restored; no audit exemptions. Patched Terser is explicitly pinned to resolve the Vite optional peer. pnpm is the authoritative package manager.

## Browser testing
Playwright Chromium tests run the production frontend build against a pinned backend commit and disposable loopback MongoDB. Covers multi-session messages/typing, reload, draft protection, theme persistence, absent mood caption, mobile composer bounds, manifest and reconnect recovery. Real push delivery and hardware media capture are not covered. The browser test dependency is temporarily resolved in CI and will be locked after verification.
