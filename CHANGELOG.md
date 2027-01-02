# Changelog

All notable changes to this project are documented here. Format based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versioning follows
[semver](https://semver.org/).

## [Unreleased]

## [1.0.0] — 2027-01-02

### Partner upgrade

- The package remains `@0xramp/sdk`. SDK 1.0.0 establishes the additive
  PSP-v1 core contract for sessions, the WebView bridge and return URLs.
  Existing envelope version 1, HTTP paths and fixture values are unchanged.
- Upgrade from 0.0.3 with the [installation steps](README.md#install).
  Keep your existing wallet journal and saved sessions. Run the [partner
  checklist](docs/partner-readiness.md) before enabling a live adapter.
- Browser-hosted SELL helpers now ship in the package. The deep-link
  encoding remains a draft extension outside the shared fixture set.
  A release alone cannot certify any individual pane or device.
- The release check installs the compiled tarball into an empty consumer,
  verifies its ESM and TypeScript entry points and checks packaged fixtures.
  Distribution is via GitHub. npm registry publication remains deferred.

### Fixed

- `buildZecSendResumeUrl` keeps the evidence in the query under React Native's own
  URL class, which appended it after the fragment, where the pane could not read
  it. The example host routes links on the string, since that class has an empty
  hostname for a custom scheme.

### Added

- Handoff link verification (draft): `ramp.verifyZecSendHandoff(url, { sessionRef })`
  parses a pane → wallet link and returns `{ sessionRef, request, deadline }` only
  if it is exactly the request 0xramp recorded for the session and the server calls
  it sendable, read with the status ticket the pane never holds
  (`ramp.getRecordedZecSendRequest`, `GET …/sessions/:sessionRef/send-request`).
  New `HandoffRefused` error code and `ZecSendHandoffRefusedError` with `reason`
  (`not-recorded`, `mismatch`, `answered`, `past-deadline`, `closed`); pure helpers
  `matchZecSendHandoff` and `parseRecordedZecSendRequest`; draft vectors
  `recorded.*.json`. Needs a deployment that serves the read.
- `buildZecSendReply(sessionRef, requestId, outcome)` (root and
  `@0xramp/sdk/bridge`): the bridge's own mapping from a wallet outcome to the
  PSP-v1 reply, for hosts that serve handoff links themselves. A missing or
  malformed outcome maps to pending `broadcast-unknown`.
- Draft vectors for the pane's actual link shapes: `handoff.registered-base.json`
  (the registered return URL itself is the handoff base — no path segment, no
  memo for SELL deposits) and `resume.fragment.json` (the resume link is the
  verbatim `sessionUrl`, `#paneToken` fragment preserved after the appended
  evidence); `buildZecSendResumeUrl` tests pin the fragment behaviour. The
  React Native host example routes links carrying `requestId` as handoffs
  through the same wallet-scoped journal as the bridge (`handleReturn` →
  `runHandoff`, new `sendStore` option, `onResumeLink` hook for the resume
  link) before falling back to `parseReturnUrl`. A link reaches the wallet only
  after `verifyZecSendHandoff` matched it, before the journal is touched, and is
  re-checked after the claim as the bridge does; a repeated link never reaches the
  wallet again and hands recorded evidence back; terminal status and the verified
  deadline abort an open sheet. The web host example reports a handoff
  link it cannot serve instead of treating it as a return, and routes its
  registered URL by exact origin and path instead of a query marker the
  registration rules refuse.
- Web host example (`examples/web-host/`): a zero-install browser reference
  for the bridge-less **popup hosting mode** (create → open popup → advisory
  return link → ticketed status), mirroring the React Native host controller
  and covered by the opt-in partner test suite. Sandbox mode is fully
  synthetic; live mode requires issued partner configuration and never falls
  back to fake success. Serves as the reference integration shape for web
  partners; see the partner guide §9.
- Browser-hosted pane support for mobile hosts: the pane can open in the
  system browser (an OS auth-session, e.g. `openAuthSessionAsync`) — a
  supported hosting mode required for passkey-first products, which WebViews
  cannot serve (no WebAuthn on Android WebView; iOS WKWebView would need a
  `webcredentials` association file 0xramp does not serve). The partner guide
  gains a "Browser-hosted pane (mobile and web hosts)" recipe (create → open
  → handoff link → native send → resume link → return link → authoritative
  status; the guide states the deployment status); DESIGN and SPEC name the
  hosting modes.
- Draft zec-send deep-link handoff codec for that mode — **unfrozen, pending
  partner confirmation; the encoding may change**: `parseZecSendHandoffUrl` (pane → wallet payment request; the
  expected session is required — a link from any other session throws
  `SessionMismatch`; fail-closed on duplicated query parameters, malformed
  parameters, and non-canonical amounts; a trailing `#fragment` is ignored;
  output is `ZecSendRequestPayload`-compatible so the existing
  `sendStore` claim/journal semantics apply unchanged) and
  `buildZecSendResumeUrl` (wallet → pane resume URL with advisory txid
  evidence, 1–32 × 64-hex; the 2048-character deep-link bound binds first —
  roughly 28–30 txids fit on realistic pane URLs, larger sets reconcile via
  the status endpoint). Exported from the root package and
  `@0xramp/sdk/session`. Draft vectors live in `fixtures/psp-v1/draft/`
  (excluded from the frozen PSP-v1 conformance set by layout, documented in
  its README) and are regression-protected by a colocated draft-vector test.
  The sandbox pane gains a browser-mode handoff simulation.

### Changed

- Browser-hosted pane contract: the partner guide §9, DESIGN, SPEC and README
  now describe what the pane implements for this mode — the send request is
  handed to the host on the registered return link (same `requestId` may be
  offered again while no wallet reply is on record; no QR/copy fallback), resume evidence is
  taken back on the verbatim `sessionUrl`, and the pane returns once per
  terminal outcome (`settled`, `failed`, `cancelled`; `expired` never
  navigates) — instead of calling it planned pane-side work; partners confirm
  the deployment they target. The deployed pane (0xramp-app v2.0.0,
  2026-11-30) ships this contract; the guide's recipe branches on
  `requestId` before `parseReturnUrl`, states the registered return URL must
  contain no `?`/`#` and stay within 1600 characters because it doubles as
  the handoff base, notes that an iOS auth-session sheet also closes on the
  handoff navigation, and requires `verifyZecSendHandoff` before the journal
  and the native sheet. Readiness gains the matching checklist item and
  test-evidence row. The docs no longer say the status ticket grants status
  and nothing more: it also reads the recorded send request.
- Partner guide corrections: the iOS initial-load attribution is fixed
  (CHANGELOG 0.0.1 recorded the iOS gap; the guide wrongly attributed it to
  Android — the create/restore origin lock already covers the initial load),
  the `idempotency-key` deployment contract is documented as verified against
  the issued staging Partner API (identical key + body → identical session,
  changed body → `409 idempotency_conflict`, no quota consumption), and the
  onboarding section now states explicitly that partners receive a public
  partner ID + origins — never a secret API key.
- Partner-readiness refresh: documents the verified staging Partner API state
  (pane at PSP-v1 fixture parity, request-ID stability), the idempotent
  lost-create reconciliation path (200 identical-session recovery, 409 on a
  changed body, 90-day ticketed support window), and the pilot money
  parameters (BRL/Pix example for small SELL drills, with amounts from
  $5.30 USD-equivalent as operational guidance — the existing
  server-authoritative 0xramp financial rules stay the source of truth, with
  no partner-specific floor or cap).
- `createSession` now rejects a `returnUrl` whose scheme is not letter-first
  per RFC 3986 with `ConfigError` before any POST — digit-first schemes and
  values without a scheme prefix fail closed; `https:` URLs and schemes
  without `//` are accepted; an absent `returnUrl` stays a no-op. Register
  the exact string: the server's return-link allowlist compares the full
  value exactly — a query string or fragment makes session create fail with
  403. Enforced client-side: the wire schema and golden fixtures are
  unchanged.
- The tag workflow verifies the package version, dated changelog, tests,
  build, clean installation and publication dry run. Maintainers attach
  the verified archive and checksum to the corresponding GitHub release.

### Security

- Raise the pinned `zod` to 4.6.7 for GHSA-mrhx-c7xc-m3w5 (memory exhaustion while
  validating oversized constrained collections), which `npm audit` now reports
  against the previous pin.

### Fixed

- Web host example: the sandbox session pointed at a path that does not exist,
  so its popup returned 404, and a return landing rebuilt the sandbox client
  even for a live session, answering it with synthetic status. The landing now
  restores the mode and public config that created the saved session.
- `parseReturnUrl` no longer reads a `#fragment` as part of the query in
  scheme-without-`//` links (e.g. `zingo:ramp?…#f`): the fragment is ignored,
  matching the URL standard.

## [0.0.3] — 2026-10-22 (security floor)

### Security

- **Node.js runtime floor raised to a patched line:** `engines.node` is now
  `>=22.23.4` (was `>=20`). Node 20 is end-of-life since 2026-04-30 and receives
  no security fixes. 22.23.4 is one of the Node.js October 2026 security-release
  lines (22.23.4 / 24.22.1 / 26.12.1), which fix the high-severity Brotli
  decoder out-of-bounds write (CVE-2026-111497), TLS hostname-verification
  bypasses (CVE-2026-105483, CVE-2026-106069), DNS `resolve` truncation
  (CVE-2026-105482) and more, and refresh the embedded CA store for the eMudhra
  intermediate-CA compromise. Hosts on 24.x should run `>=24.22.1`. The SDK core
  bundles no network stack; it uses the platform or injected Fetch API, so this
  is a runtime-floor change for hosts and CI, not an SDK code fix:
  the patched runtime matters wherever the SDK runs inside an app that does
  talk to the network.
- **CI now runs on patched lines only:** matrix moved from Node 20/22 to
  22/24, the publish dry-run and the release workflow pin `24.22.1` exactly,
  and a new `.nvmrc` pins local development to `24.22.1`.
- **Dev-only dependency fixes** (not shipped in the published package):
  vitest 5.0.1 → 5.0.5, resolving the @vitest/mocker advisories
  (GHSA-qxg6-89mg-rqv8 unauthenticated mock registration code injection,
  GHSA-xp26-3454-mjgp Windows backslash traversal), the source-map-js
  event-loop DoS (GHSA-68fv-2mgg-jv7q) and the vite 8.3.x advisory set
  (launch-editor argument injection GHSA-698v-4r3x-3vcv /
  GHSA-r825-w8mm-5pxw / GHSA-587h-7wmj-h5pm; cross-origin middleware
  GHSA-9jrq-w75r-8gcw; fs-bypass GHSA-rq7h-c2jc-7f22;
  `?vite-wasm-instance` leak GHSA-vfpm-58rq-9qcg). Lockfile now resolves
  vitest 5.0.5 / vite 8.3.5 / source-map-js 1.2.2, and `npm audit` is clean
  including devDependencies.

### Changed

- Electron example pins `electron` to `45.0.0` (was `^33.0.0`): Electron 33
  bundles a Node 20.x runtime, which is EOL and carries a stale CA store. The
  example stays opt-in and is not installed or run by SDK CI.

## [0.0.2] — 2026-09-22 (partner integration hardening)

### Fixed

- Queued wallet callbacks no longer start after bridge closure; close messages
  detach listeners before host callbacks. In-flight confirmation receives an
  abort signal and late broadcast outcomes are persisted for recovery.
- Ready payloads cannot bind a different envelope session. Custom deployments
  no longer trust sibling tenants derived from a shared parent hostname.
- The sandbox uses the React Native JSON bridge and receives string replies
  on both native event targets, while retaining browser object transport.
- RN host lifecycle now attaches each session before load, restores securely
  saved tickets, checks authoritative status and blocks uncertain creation or
  expiry. Live failures never become sandbox success; the unimplemented live
  wallet adapter explicitly refuses sends.
- Electron's local-only demo uses the real SDK with validated IPC senders,
  exact fixture navigation and cleanup. Live iframe/PANE_URL claims and raw
  envelope logging were removed.

### Added

- Optional `createSession` `idempotencyKey` carried only in the HTTP header for
  explicit recovery on deployments that support idempotent creation. The SDK
  never retries automatically; persist the random key and identical input first.
- `createZecSendStore`, `createMemoryZecSendStore` (sandbox only), and journal
  interfaces. Durable claims precede signing; verified outcomes precede replies.
  Stored outcomes survive bridge recreation; unresolved claims never auto-resend.
- Additive PSP-v1 `psp/zec-send-pending` plus optional result `txids`, schemas
  and golden fixtures. Wallet adapters can preserve multiple transaction IDs
  without guessing which one paid the deposit. Deployed panes must adopt the
  fixtures before a live pilot; protocol changes require CODEOWNERS review.
- `restoreSession`, `isAllowedPaneUrl`, exact `paneOrigins`, configurable
  network deadlines covering response bodies and refusal of API redirects.
- Regression tests, opt-in `test:partner` host simulation, and explicit
  partner-readiness gates for API, native device and real settlement tests.

### Migration (host API changes in this v0 release)

- Supply a persistent wallet-scoped `sendStore` with `onZecSendRequest`.
  Cross-process storage requires atomic claims; memory is not live replay protection.
- Wallet handler throws/invalid output now mean pending reconciliation rather
  than cancellation. Return cancel only after proving no broadcast occurred.
- `sendZecSendResult` and `sendZecSendCancel` now return promises; await them
  and handle persistence failures. `onSendRecoveryRequired` surfaces pending work.
- Configure exact pane origins when using a separate API host. Validate
  native fetch redirect behavior. Never automatically retry creation POSTs.
- This release is for development/pilot review, not a production certification.

## [0.0.1] — 2026-09-21 (scaffold)

### Added

- PSP-v1 protocol module (`@0xramp/sdk/protocol`): envelope/message types, zod
  schemas, stable error taxonomy, redaction helpers (`sessionRef` hashed,
  `statusTicket` fully redacted in logs).
- Session client (`@0xramp/sdk/session`): `createRampClient` with
  `createSession` (ticketed, stateful), `getStatus` (read-only, ticketed),
  `parseReturnUrl` (advisory), and `attachPaneBridge` wiring. Production base
  URL built-in; staging requires an onboarding-issued `apiBaseUrl`.
- Host-side pane bridge (`@0xramp/sdk/bridge`): typed dispatch of
  `psp/ready`, `psp/zec-send-request`, `psp/result`, `psp/close`; replies
  `psp/zec-send-result` / `psp/zec-send-cancel`; fail-closed on unknown
  envelope versions, schema violations, session mismatches; single-use
  `requestId`; origin-lock helpers for WebView navigation.
- Integer money helpers (`@0xramp/sdk/units`): canonical decimal string ↔
  bigint, zatoshi (10⁻⁸ ZEC) and 6-decimal fiat/USDC formatting, no-float guards.
- Golden wire fixtures (`fixtures/psp-v1/`) + fixture-parity test — the
  cross-repo conformance set shared with the pane implementation.
- Sandbox pane (`sandbox/sandbox-pane.html`): pane half of PSP-v1 against
  canned responses for host development and CI.
- Example hosts: `examples/electron-host/`, `examples/react-native-host/`.
- CI: strict typecheck, tests, audit, publish dry-run on Node 20/22.

### Fixed

- `@0xramp/sdk/session` subpath export: `src/session/index.ts` was missing,
  so the documented subpath import failed at runtime (export map pointed at a
  file `tsc` never emitted).
- `requestId` is now single-use **forever**: a replayed `psp/zec-send-request`
  after the first request completed was previously dispatched again (double
  wallet-sign risk). In-flight replays were already rejected.
- Electron example: `main.js` loaded the pane directly as the top-level
  window, so `host.html` (the host bridge half) never ran. It now loads
  `host.html?paneUrl=…` (via `pathToFileURL`, Windows-safe) and the origin
  lock uses `will-frame-navigate` to cover iframe navigations too.
- `ApiError` messages no longer contain the raw `sessionRef` (redacted, per
  the logging contract).

### Changed

- `createSession` now refuses (fail closed) any `sessionUrl` returned by the
  API outside the pane origin allowlist (derived from the configured API
  origin) — defense in depth against a hijacked create response, and cover
  for the iOS initial-load gap where `onShouldStartLoadWithRequest` is not
  called.
- The bridge binds only on the first accepted `psp/ready`; any other message
  on an unbound bridge is rejected instead of binding (matches the documented
  contract).
- A missing `fetch` in the runtime now raises `ConfigError` at construction
  instead of an opaque `TypeError`.
- Status tickets held in memory are capped (most recent 16 sessions).
- Release workflow gates the tag against `package.json` version and a dated
  CHANGELOG entry; the CI publish dry-run mirrors `--access public`.
- RN example actually calls `createSession` (with sandbox fallback), aligns
  `originWhitelist` with the partner guide, and validates the session URL
  before first load; partner guide documents the iOS initial-load gap.

### Out of v0 (explicit descope)

- Variant A stateless URL builder (plan §4.1 channel 2): deferred until the
  partner landing route exists server-side (sibling ticket S1); hosts use the
  server-issued `sessionUrl` only.
- Canonical serialization helpers: deferred — v0 has no signed digests;
  return-URL parsing ships instead.
- Playwright e2e for `examples/electron-host` (plan §10.3): deferred to M3;
  the example is runnable manually (`npm start`) and conformance is carried
  by the vitest fixture-parity suite.

### Notes

- v0 scope: session opener, bridge, status reader. No signer, no orchestrator,
  no custody — the wallet signs only ZEC sends (SELL leg).
- "Powered by 0xramp · P2P.me" attribution is required in integrations.

[0.0.1]: https://github.com/0xramp-labs/0xramp-sdk/releases/tag/v0.0.1
[0.0.2]: https://github.com/0xramp-labs/0xramp-sdk/compare/v0.0.1...v0.0.2
[0.0.3]: https://github.com/0xramp-labs/0xramp-sdk/compare/v0.0.2...v0.0.3
[1.0.0]: https://github.com/0xramp-labs/0xramp-sdk/compare/v0.0.3...v1.0.0
[Unreleased]: https://github.com/0xramp-labs/0xramp-sdk/compare/v1.0.0...HEAD
