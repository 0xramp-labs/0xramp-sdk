# `@0xramp/sdk` — Public Surface (v1)

> **Package** `@0xramp/sdk` 1.0.0 · **Protocol** Partner Session Protocol v1 (PSP-v1) · **Deployment** [Readiness checks](partner-readiness.md) required before production.
>
> Companion documents: [`DESIGN.md`](./DESIGN.md) (architecture and trust model) · sandbox pane and golden wire fixtures ship in the repository (`sandbox/`, `fixtures/`).

A TypeScript SDK for wallet apps that want to offer 0xramp ZEC ↔ local-fiat ramps (Pix, UPI, …) by hosting **`0xramp.app`** in an embedded WebView or in the system browser (origin visible either way). The wallet signs **only** Zcash sends from its own wallet core. Everything else — identity (passkeys), the Base account, P2P.me orders, quotes, limits, fraud screening, fiat payout — runs inside `0xramp.app`, unchanged.

**Hosting modes.** Desktop hosts embed the pane in a WebView with the postMessage bridge. Mobile hosts (passkey-first products) open the pane in the system browser (auth-session, e.g. `openAuthSessionAsync`); desktop web hosts open it as a top-level popup (`window.open`) — both bridge-less hosting modes: the pane hands the journaled send request to the host on the registered return link, takes the resume evidence back on its own address and navigates back on the registered link once at flow end; the ticketed status endpoint stays authoritative. The [partner guide compatibility matrix](./partner-guide.md#compatibility-matrix) records v2.0.0 as the initial deployed browser-handoff baseline and v2.2.0 as assessed compatible: the v2.2.0 release review identified no Partner SDK PSP-v1/browser-handoff wire-contract change. This assessment is not deployed-pane certification; confirm the target deployment and retain the shared-fixture, live, and real-device verification gates. See the partner guide's "Browser-hosted pane (mobile and web hosts)" section for the contract.

**Attribution:** integrations must display **"Powered by 0xramp · P2P.me"** at the ramp entry point.

## Install & config

Follow the [pinned package installation](../README.md#install) before configuring your host.

```ts
import { createRampClient, createZecSendStore } from "@0xramp/sdk";

const sendStore = createZecSendStore(secureWalletStorage); // one wallet-scoped get/set adapter

const ramp = createRampClient({
  environment: "production",        // "production" | "staging"
  partnerId: "<issued-by-0xramp>",  // public identifier; onboarding via 0xramp
  sendStore,                       // required when supplying a wallet callback
  // optional: paneOrigins (exact HTTPS origins), requestTimeoutMs (default 15000)
  // optional: fetch, logger, locale ("pt" | "en" | "es" | "hi" | "id")
});
```

`environment: "production"` selects the hosted API environment; it is not a
production-readiness certification and does not remove the status warning or any
live-pilot/go-live gate. The SDK bundles no network stack; it uses the platform
Fetch API or an injected `fetch`.

## The five functions

```ts
// 1 — open a ramp session (SELL: user sends ZEC, receives fiat; BUY: user pays fiat, receives ZEC)
const { sessionUrl, sessionRef, statusTicket, expiresAt } = await ramp.createSession({
  direction: "sell",            // "sell" | "buy"
  asset: "ZEC",                 // ZEC only
  fiat: "BRL",                  // ISO code of a corridor 0xramp serves
  amountAsset: "0.05",          // optional decimal string (display units; exact quote is made in 0xramp.app)
  zecReceiver: "t1…",           // BUY: transparent Zcash address where ZEC lands
  returnUrl: "mywallet://ramp", // register the scheme in your own app;
                                // letter-first (RFC 3986) or https — ConfigError
                                // before the POST otherwise
  partnerSessionId,             // persist before POST; correlation only, not idempotency
});

// 2 — persist the session securely. Attach the bridge before loading the WebView.

// 3 — wire the pane bridge (the pane drives; you handle)
const pane = ramp.attachPaneBridge({
  transport: /* you provide: postMessage/IPC adapter — see examples */,
  sessionRef,
  onZecSendRequest: async (request, { signal }) => {
    // SELL only. Confirm with the user in YOUR wallet UI, sign with YOUR wallet core,
    // broadcast, then return the txid.
    return myWallet.confirmAndSend(request, { signal });
  },
  onResult:  () => { void refreshAuthoritativeStatus(); }, // advisory only
  onSendRecoveryRequired: () => showRecoveryScreen(),
  onReady:    (r) => markSessionLoaded(r), // pane boot confirmation
  onClose:    () => teardownPane(),
});
if (!ramp.isAllowedPaneUrl(sessionUrl)) throw new Error("origin refused");
loadWebView(sessionUrl); // also apply the same policy to every navigation

// 4 — read authoritative status (read-only, ticketed)
const status = await ramp.getStatus(sessionRef); // { outcome, zecTxids?, fiat?, terminal, updatedAt }

// 5 — parse a return deep-link (advisory; reconcile via getStatus or your own chain view)
const result = ramp.parseReturnUrl("mywallet://ramp?…");
```

## Session lifecycle

`created → opened → user-active → { settled | failed | expired | cancelled }`

The SDK surfaces this as a small enum mapped 1:1 from the server status projection. `expired` is a **reversible** projection — hosts must not act on it irreversibly. Treat `psp/result` as immediate UX feedback and the status endpoint as the receipt.

## Bridge events (pane → host), envelope `{ v: 1, type, sessionRef, payload }`

| Event | When | Your obligation |
|---|---|---|
| `psp/ready` | pane loaded | record; no action |
| `psp/zec-send-request` | SELL, 1Click route reserved | durable claim → confirm + sign + broadcast; result/cancel/pending |
| `psp/result` | flow terminal | display; treat as advisory |
| `psp/close` | user finished | tear down pane gracefully |

Host → pane replies:

| Message | Payload | Notes |
|---|---|---|
| `psp/zec-send-result` | `{ requestId, txid, txids? }` | identified deposit transaction; optional list includes `txid` |
| `psp/zec-send-cancel` | `{ requestId, reason }` | confirmed no broadcast (for example native confirmation declined) |
| `psp/zec-send-pending` | `{ requestId, reason, txids? }` | unresolved send; reconcile, never automatically resend |

Pending reasons: `in-progress`, `broadcast-unknown`, `multiple-transactions`,
`storage-unavailable`. Transaction arrays contain 1–32 individual 64-hex IDs;
they are evidence for reconciliation, not proof of fiat settlement. A wallet
callback may return `{ txids }`, but multiple IDs without an identified
deposit `txid` stay pending. Throws and malformed wallet results also stay
pending. This is an additive PSP-v1 message; both host and pane must support
the new fixtures before a live pilot.

Rules enforced by the SDK bridge:

- Every envelope is validated **before** dispatch; malformed messages are dropped. Hosts can close on `onProtocolError` (the examples do).
- Unknown protocol `v` → `UnsupportedProtocolVersion`; the session is refused.
- `requestId` pairs request/response: same-bridge replays are rejected. Across bridge instances a durable journal replays the recorded outcome or returns pending without signing again. The pane MUST reuse the same ID and payment details after reconnect; it MUST NOT create a fresh ID to retry an unresolved payment.
- A message whose `sessionRef` does not match the host's session is dropped and counted (surfaced via the logger, never dispatched).
- `psp/ready` cannot bind the bridge unless its nested `sessionRef` matches the envelope. An explicit host session binding is preferred.
- `psp/close` closes the bridge before invoking the host callback. Queued sends do not start after close; in-flight wallet work receives an abort signal and any later outcome is persisted.

## Recovery and client additions (0.0.2)

- `createZecSendStore(storage)` supplies a journal over secure `get`/`set`
  storage. Reuse one adapter object per wallet; cross-process use requires
  an atomic implementation of `ZecSendStore.claim`. Memory storage is sandbox-only.
- `restoreSession(saved)` revalidates the full session and origin and restores
  the status ticket without a POST. Persist URLs/tickets securely.
- `isAllowedPaneUrl(url)` exposes the client origin policy. Custom deployments
  default to their exact API origin; configure explicit `paneOrigins` when needed.
- `requestTimeoutMs` bounds fetch plus body parsing; redirects and automatic
  retries are disabled. A timed-out POST is unresolved until reconciled.
- `sendZecSendResult` and `sendZecSendCancel` return `Promise<void>` and persist
  before replying. They only accept requests known to that bridge. Manual
  recovery must be backed by wallet history, and persistence failures reject.
- `onSendRecoveryRequired` receives the pending reason/known transaction IDs.
  Display recovery without launching another wallet send.

## Draft surface (unfrozen): browser-hosted handoff

**Availability:** SDK 1.0.0 includes all helpers used in the browser-hosted examples.
See the [prerequisites](./partner-guide.md#1-prerequisites) and
[compatibility matrix](./partner-guide.md#compatibility-matrix).

**Draft — pending partner confirmation; the encoding may change.** For the
browser-hosted mode, the SDK ships a draft deep-link handoff codec
(root and `@0xramp/sdk/session`: `parseZecSendHandoffUrl`,
`buildZecSendResumeUrl`, `matchZecSendHandoff`):

- `ramp.verifyZecSendHandoff(url, expected)` is the host's entry point: it
  parses the link, reads the recorded request with the status ticket
  (`ramp.getRecordedZecSendRequest`, `GET …/sessions/:sessionRef/send-request`,
  which returns `{ request: null }` or `{ request, deadline, state }`) and returns
  `{ sessionRef, request, deadline }` only if the link is exactly the recorded
  request and `state` is `sendable`. `state` is the server's verdict, on its own
  clock and financial session. Otherwise → `HandoffRefused` with `reason`
  `not-recorded`, `mismatch`, `answered` (a wallet reply is on record),
  `past-deadline` (at or within 30 s of the deadline) or `closed` (the route no
  longer accepts this deposit, and any state this SDK does not know). Any failure
  means nothing may be sent. Call it before `ZecSendStore.claim` and the native
  sheet, and bound the sheet by the returned `deadline`.
- `parseZecSendHandoffUrl(url, expected)` parses a pane → wallet handoff
  link (dedicated query params on the host's registered scheme: `sessionRef`,
  `requestId`, transparent `address`, canonical integer `amountZat`, optional
  `memo`). The expected session is **required**: a link from any other
  session → `SessionMismatch`. Fail closed: duplicated query parameters or
  malformed parameters → `SchemaViolation`, non-canonical amounts →
  `InvalidAmount`, unparseable input → `InvalidReturnUrl`; a trailing
  `#fragment` is ignored, never read as query. The result is shape-compatible
  with `ZecSendRequestPayload`, so existing `ZecSendStore` claim/journal
  semantics apply unchanged (exactly-once, replay-safe).
- `buildZecSendResumeUrl(baseUrl, evidence)` builds the wallet → pane resume
  URL: the **verbatim `sessionUrl`** (its query and `#paneToken` fragment are
  preserved; the pane cannot open without the fragment) plus advisory txid
  evidence (`txid` and/or comma-joined `txids`, 1–32 × 64-hex), consistent
  with the existing txid/txids schema constraints. The 2048-character deep-link bound binds
  first: depending on the base URL, roughly 28–30 txids fit — larger evidence
  sets fail closed (`InvalidReturnUrl`) and reconcile via the status endpoint.
- `buildZecSendReply(sessionRef, requestId, outcome)` (root and
  `@0xramp/sdk/bridge`) is the bridge's own mapping from a wallet outcome to
  the PSP-v1 reply a host stores with `ZecSendStore.complete` when it serves
  handoff links itself. A missing or malformed outcome maps to pending
  `broadcast-unknown`; never resend on it.

Draft, unfrozen, and excluded from the conformance set: draft vectors live in
`fixtures/psp-v1/draft/` (not in the frozen golden set), **no shared gate
proves pane-side conformance** although the pane targets this encoding, and
the encoding may change before it freezes.
Deep links are advisory by design; the wallet's native confirmation sheet is
the approval gate and the ticketed status endpoint stays authoritative.

## Amounts, errors & security posture

- **Amounts.** All money values are canonical decimal strings or integer-unit strings (`amountZat`: zatoshi, 10⁻⁸ ZEC). Never floats. Fiat/USDC legs use 6-decimal units.
- **Errors.** A stable enum: `UnsupportedProtocolVersion`, `OriginLockViolation`, `SessionMismatch`, `SchemaViolation`, `PartnerQuotaExceeded`, `NetworkUnavailable`, `HandoffRefused`, …
- **Partner API errors and app/proxy boundary.** Partner-session calls map HTTP
  429 to `PartnerQuotaExceeded` and every other non-2xx response, including 503,
  to `ApiError` with public `.status`; response headers/`Retry-After` are not
  exposed, there are no automatic retries, and there is no explicit response-byte
  cap. See the canonical [Errors and recovery](./partner-guide.md#8-errors-and-recovery).
  The standalone-app NEAR/Rift/Simple-KYC admission budgets, associated
  60-second and 5-second `Retry-After` values, upstream Rift HTTP 429
  normalization to HTTP 503 with `rift_rate_limited`, and 256-KiB/64-KiB proxy
  caps are outside the Partner SDK contract; never apply them to partner-session
  routes.
- **Advisory results.** Never make an irreversible decision on bridge or deep-link data. Authoritative signals: the ticketed status endpoint (`getStatus`) and your own view of the Zcash chain. Return deep-links are spoofable by design.
- **Origin lock.** Lock WebView navigation to 0xramp origins and never obscure the origin. RN WebView `postMessage` carries no origin — messages are only accepted while the navigation-lock invariant holds (checklists in the partner guide).
- **Redaction.** The SDK logger redacts `statusTicket` and hashes/omits `sessionRef`. Treat the `sessionRef + statusTicket` pair as bearer data: it grants read-only access to the session status and to the recorded send request (deposit address, exact amount, request id, deadline) until retention ends. Keep it on the device or handle it like payment data.
- **No secrets in the SDK.** `partnerId` is public. The SDK never holds keys, never signs, and never sees payout-key material (Pix/UPI keys are encrypted inside `0xramp.app`, end to end).

## Conformance

The repository's `fixtures/` directory is the golden wire set for PSP-v1 (bridge messages and session create/status shapes). SDK CI validates the host against it. The deployed pane must independently pass the same fixtures; this repository does not prove that deployment. `sandbox/sandbox-pane.html` supplies synthetic browser and React Native message paths without live 0xramp access. See the [readiness checklist](partner-readiness.md) for evidence required beyond simulations.

## Non-goals (v1)

No embedded Base/EVM signer; no passkey/identity outside `0xramp.app`; no fiat catalog (the pane owns display; corridor availability is server-authoritative); no payout-key handling (keys stay inside `0xramp.app`, encrypted to the merchant); no limits caching or invention (on-chain, read fresh, fail-closed at zero); no custody of any kind — the SDK never holds keys or funds. QR-PAY, swaps, referrals, social verification: outside v1.

## Versioning

SDK 1.0.0 freezes the PSP-v1 core defined by the [shared fixture manifest](../fixtures/psp-v1/manifest.json). Future changes to that envelope must be additive. Breaking changes require a new envelope version (`psp/v2`). Package version, envelope version and the hosted API path are independent. Existing endpoints and session data stay unchanged. The browser handoff encoding remains a draft extension with separate tests.
