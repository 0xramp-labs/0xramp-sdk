# Partner pilot readiness

This revision is intended for **partner development and simulated integration**.
It reflects the 0xramp-issued staging Partner API as of October 2026: the
staging pane passes the shared PSP-v1 fixtures (including pending and
multi-transaction results) and preserves request IDs across reconnects.
The production pane's browser-hosted SELL path — journaled handoff link,
advisory resume evidence, one end-of-flow return navigation — has 0xramp-app
v2.0.0 (2026-11-30) as its initial deployed baseline. The v2.2.0 release review
identified no Partner SDK PSP-v1/browser-handoff wire-contract change, so
v2.2.0 is assessed compatible; see the
[partner guide compatibility matrix](partner-guide.md#compatibility-matrix).
This is a release/compatibility assessment, not deployed-pane certification:
deployed v2.2.0 PSP-v1 fixture parity and real-device/browser-hosted
conformance are not independently evidenced in this public repository. Device
drills can include that mode only after you confirm with 0xramp which
deployment you are integrating against. This document still does not establish
live API availability, Zingo device compatibility, funds movement or successful
fiat settlement. Keep the package's production warning until the checks below
have evidence.

## Recommended first pilot

One partner, one enabled corridor, SELL ZEC → BRL, a small operator-approved
amount and a native confirmation step. The public SDK remains host mode;
identity, provider eligibility, limits, quotes and fiat payout remain in the
0xramp pane. QR-PAY and a headless offramp are outside this version.

## Reproducible local verification

```sh
npm ci --ignore-scripts
npm run typecheck
npm test
npm run test:partner
npm run build
npm pack --dry-run --ignore-scripts
npm audit --omit=dev
```

`test:partner` is explicit opt-in, separate from routine CI. It tests the
same platform-independent host controller used by the RN example, with the
real SDK and synthetic API/wallet/storage/transport adapters. It does not
install or launch Expo, React Native or Electron.

| Covered in repository tests | Evidence boundary |
|---|---|
| Native JSON transport on window/document and browser object transport | Sandbox script, not a native WebView binary |
| New session replaces old bridge, close/unmount, late create response | Host-controller simulation |
| Duplicate requests, restart after broadcast, pending claims, storage failures | Durable-journal and bridge regression tests |
| Multiple transaction IDs and ambiguous broadcast failures | Synthetic wallet outputs |
| Exact custom origins, invalid ready binding, restored tickets, network deadlines | SDK unit tests |
| Advisory settlement/deep-link claims trigger ticketed status lookup | Mocked authoritative API |
| Handoff links routed by `requestId`, refused unless they match the recorded request, journaled exactly once on replay, resume link built from the verbatim session URL | Host-controller simulation (React Native example tests) |

## Pilot money parameters

- Corridor: **SELL ZEC → BRL** only. BUY fails closed server-side and is not
  a pilot surface.
- Drills run **mainnet-small**: real value, operator-approved amounts.
- **Money rules:** no partner-specific monetary policy exists or is planned —
  the existing 0xramp financial rules stay the source of truth for every
  pilot session (server-side account limits, plus the quote and
  minimum-order checks inside the pane).
- **Drill sizing guidance:** the Pix payout side requires a minimum **$5 USD**
  payout, so 0xramp runs pilot drills from at least **$5.30** USD-equivalent
  ZEC value (≈6% margin for conversion and P2P friction). This is operational
  guidance for choosing drill amounts — not a server-enforced floor.
- Drill coverage: settle, fail, expiry/late deposit, interrupted return.

**SDK availability:** the browser-handoff helpers and full mobile/web-host
recipes below require the default branch's **Unreleased** SDK; they are not in tagged SDK `0.0.3`.
See the [partner guide prerequisites](partner-guide.md#1-prerequisites).

## Required before enabling a live wallet adapter

- [ ] 0xramp issues the partner ID, exact API/pane origins and enabled corridor.
- [ ] `POST /api/partner/v0/sessions` returns a valid, loadable session; ticketed
  `GET /api/partner/v0/sessions/:sessionRef` works for that session. A homepage,
  OPTIONS response or local mock is insufficient.
- [ ] The deployed pane passes the shared PSP-v1 fixtures, including pending
  and multi-transaction results, and preserves request IDs across reconnects.
  The current staging pane does; partners confirm the deployment they target.
- [ ] Browser-hosted hosts only: the targeted deployment hands the send
  request to your registered return link and navigates back at flow end; your
  app routes links by `requestId` before treating them as returns, reopens the
  verbatim `sessionUrl` with the evidence, dedupes a repeated handoff link by
  request id, the launch of your scheme from the pane works on the target
  browsers (Android Chrome/Custom Tabs, iOS auth-session), and every handoff
  link passes `verifyZecSendHandoff` before your journal and your native sheet
  (partner guide section 9).
- [ ] Lost create responses have a server-supported reconciliation procedure:
  on idempotency-enabled deployments (the issued staging Partner API is one),
  the persisted `idempotencyKey` with the identical body returns the identical
  session (no quota consumed) and a changed body fails with
  `409 idempotency_conflict`. `partnerSessionId` alone is not an idempotency
  guarantee; unresolved creates are reconciled with 0xramp support (ticketed
  status remains readable for 90 days).
- [ ] Native adapter shows amount, destination and network fee, uses integer
  units, checks spendable balance, respects cancellation before signing and
  associates persisted requests with wallet history.
- [ ] Secure wallet-scoped journal/session storage survives process death.
  Cross-process claims are atomic; backup, reinstall, unavailable storage and
  large multi-transaction records have tested recovery behavior.
- [ ] The adapter preserves all returned transaction IDs and identifies the
  deposit transaction by its outputs. Unknown results never auto-resend.
- [ ] Real iOS and Android devices pass initial-load/redirect/popup origin
  locks, passkeys, foreground/background, registered return links and the
  agreed bank/browser handoff. Native fetch must refuse API redirects.
- [ ] A controlled real session proves both Zcash deposit and authoritative
  fiat settlement. Test failure, expiry/late deposit and interrupted return.
- [ ] Protocol/fixture CODEOWNERS approve this wire addition before merge.

The RN example deliberately returns `wallet adapter not configured` in live
mode. Fake transaction IDs are confined to the local sandbox. The Electron
example is local sandbox only; a production desktop host must use a top-level
pane rather than assume the hosted site permits iframes.

Never remove a pending journal entry or an expired session to bypass recovery.
No code change in this SDK alone can verify a partner's wallet signing adapter,
hosted passkeys, provider authorization or a bank payout.
