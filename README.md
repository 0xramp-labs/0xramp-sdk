# @0xramp/sdk

TypeScript SDK for wallet apps that want to offer 0xramp ZEC ↔ local-fiat ramps (Pix, UPI, …) by hosting **`0xramp.app`** in an embedded WebView. Origin visible, always. On mobile the pane can instead open in the **system browser** (browser-hosted mode; required for passkey-first products).

Your wallet signs **only** ZEC sends from its own wallet core. Everything else — identity (passkeys), the Base account, P2P.me orders, quotes, limits, fraud screening, fiat payout — runs inside `0xramp.app`, unchanged.

> [!WARNING]
> **Production use requires separate verification.** SDK 1.0.0 freezes the PSP-v1 core contract. The browser handoff encoding remains experimental. Start with the [sandbox](sandbox/), run the [shared fixtures](fixtures/psp-v1/manifest.json) and complete the [partner readiness checks](docs/partner-readiness.md) for your deployment and devices.

> **Attribution:** integrations must display **"Powered by 0xramp · P2P.me"** at the ramp entry point.

## How it works (host mode)

```
Your wallet app                 0xramp.app (pane, in WebView)        0xramp hosted API
┌───────────────────────┐       ┌───────────────────────────────┐     ┌──────────────────┐
│ SDK: createSession ───┼──────►│ partner landing route         │◄───►│ partner sessions │
│ SDK: bridge  ◄────────┼──────┤ passkeys · Base account ·     │     │ (create/status)  │
│  onZecSendRequest ────┼──────┤ P2P.me orders · quotes ·      │     │ rail sessions ·  │
│   → wallet signs ZEC  │       │ limits · fraud · fiat payout │     │ read-only recon. │
└───────────────────────┘       └───────────────────────────────┘     └──────────────────┘
```

- **SELL (ZEC → fiat):** the pane reserves a NEAR Intents deposit route and asks your app to send the exact ZEC amount to a transparent deposit address. Your wallet signs that send — **the only signature you ever make**.
- **BUY (fiat → ZEC):** the schema accepts a transparent ZEC destination. The wallet pilot enables SELL only. BUY requires explicit server support. See the [shielded delivery research](docs/research/shielded-address-path.md).
- Bridge results are **advisory**; authoritative state is the ticketed status endpoint plus your own view of the Zcash chain.
- **Mobile:** the pane can also open in the **system browser** (browser-hosted mode) — required for passkey-first products, which WebViews cannot serve. See [Browser-hosted pane (mobile and web hosts)](docs/partner-guide.md#9-browser-hosted-pane-mobile-and-web-hosts).

Details: [`docs/DESIGN.md`](docs/DESIGN.md) · full surface: [`docs/SPEC.md`](docs/SPEC.md).

## Install

Use Node.js 22.23.4 or a supported newer version. GitHub Releases is the
distribution channel for `@0xramp/sdk`. npm registry publication is deferred.

Download `0xramp-sdk-1.0.0.tgz` and its `.sha256` file from the
[v1.0.0 release](https://github.com/0xramp-labs/0xramp-sdk/releases/tag/v1.0.0).
In your app directory, check the archive and install it locally.

```sh
shasum -a 256 -c 0xramp-sdk-1.0.0.tgz.sha256
npm install --ignore-scripts --save-exact ./0xramp-sdk-1.0.0.tgz
node --input-type=module -e 'import { createRampClient } from "@0xramp/sdk"; console.log(typeof createRampClient)'
```

Keep the archive available at the same relative path for repeat installs.
To build the archive from the matching source tag, run the following in a
separate directory.

```sh
git clone --depth 1 --branch v1.0.0 https://github.com/0xramp-labs/0xramp-sdk.git
cd 0xramp-sdk
npm ci --ignore-scripts
npm run build
npm run test:package -- --output
```

The last command writes the tested archive and its checksum under `release/`.
The following examples are pinned to this version for
[React Native](https://github.com/0xramp-labs/0xramp-sdk/tree/v1.0.0/examples/react-native-host),
[Electron](https://github.com/0xramp-labs/0xramp-sdk/tree/v1.0.0/examples/electron-host)
and the [web](https://github.com/0xramp-labs/0xramp-sdk/tree/v1.0.0/examples/web-host).

Pure ESM, strictly typed, React-free. Targets React Native, Electron, and browsers. Zero runtime dependencies besides schema validation.

## Quickstart

```ts
import { createRampClient, createZecSendStore } from "@0xramp/sdk";

// One durable, secure storage namespace per unlocked wallet.
const sendStore = createZecSendStore({
  get: key => secureWalletStorage.get(key),
  set: (key, value) => secureWalletStorage.set(key, value),
});

const ramp = createRampClient({
  environment: "production",
  partnerId: "<issued-by-0xramp>", // public id — no secret API key is issued
  sendStore,
});

// 1 — open a session
await secureSessionStorage.saveCreationIntent(partnerSessionId);
const session = await ramp.createSession({
  direction: "sell", asset: "ZEC", fiat: "BRL",
  partnerSessionId, // correlation, not a guarantee of server idempotency
});
await secureSessionStorage.save(session);

// 2 — attach before loading the pane; explicitly bind each new session
const bridge = ramp.attachPaneBridge({
  sessionRef: session.sessionRef,
  transport: myTransport, // postMessage/IPC adapter — see examples/
  onZecSendRequest: (request, { signal }) =>
    myWallet.confirmAndSend(request, { signal }),
  onSendRecoveryRequired: showRecoveryScreen,
  onResult: () => { void refreshAuthoritativeStatus(); },
  onClose: teardownPane,
});

// 3 — use this policy for the initial source AND every navigation
if (!ramp.isAllowedPaneUrl(session.sessionUrl)) throw new Error("origin refused");
loadWebView(session.sessionUrl);

// 4 — authoritative status; never turn advisory bridge data into a receipt
const status = await ramp.getStatus(session.sessionRef);

// 5 — close detaches listeners and aborts pending confirmation, not broadcasts
bridge.close();

// App restart: restore the secure session, check status, attach a fresh bridge.
ramp.restoreSession(await secureSessionStorage.load());
```

`environment: "production"` selects the hosted API environment; it is not a
production-readiness certification and does not remove the warning above or any
live-pilot/go-live gate. The SDK bundles no network stack; it uses the platform
Fetch API or an injected `fetch`.

**Availability:** SDK 1.0.0 includes the browser handoff helpers used in the mobile and web examples.
See the [prerequisites](docs/partner-guide.md#1-prerequisites) and
[compatibility matrix](docs/partner-guide.md#compatibility-matrix).

On mobile, skip the WebView: open `session.sessionUrl` in the system browser
(browser-hosted mode, no bridge). In that mode the pane hands the journaled
send request to your app on your registered return link, records the
transaction evidence your app brings back on the pane address, and returns to
your app on the registered link once at flow end (SELL only). The
[compatibility matrix](docs/partner-guide.md#compatibility-matrix) records
v2.0.0 as the initial deployed browser-handoff baseline and v2.2.0 as assessed
compatible: its release review identified no Partner SDK
PSP-v1/browser-handoff wire-contract change. This is not deployed-pane
certification; confirm the target deployment and retain the fixture, live, and
real-device verification gates in the guide.

`myWallet`, storage and UI methods above are partner-owned ports. An approved
send returns `{ txid }`; use `{ cancel: true, reason }` only when no broadcast
occurred. Errors, ambiguous multiple transaction IDs and interrupted sends stay
pending for reconciliation. Never retry a send or session-creation POST blindly.

The [partner guide](docs/partner-guide.md) explains exact origins, native
transport, durable recovery and multiple transaction IDs. The
[readiness checklist](docs/partner-readiness.md) separates simulated coverage
from live API/device/settlement evidence. **QR-PAY is outside this SDK's v1
scope.** The RN example's live wallet adapter is deliberately disabled; the
Electron example is local sandbox only.

## What the SDK never does

Signs or moves funds · holds keys or custody · stores or transits payout keys · invents limits/corridors/catalogs · hides origins · trusts client-declared completion for irreversible decisions.

## Repository map

| Path | Contents |
|---|---|
| `docs/` | [`SPEC.md`](docs/SPEC.md) (public surface), [`DESIGN.md`](docs/DESIGN.md) (architecture), [partner guide](docs/partner-guide.md) (RN + Electron recipes, browser-hosted mode for mobile and web) |
| `src/` | `protocol/` (PSP-v1 types + validation) · `session/` (client) · `bridge/` (host-side bridge, origin lock) · `units/` (integer money math) |
| `fixtures/` | PSP-v1 golden wire vectors (conformance set — both sides of the bridge validate against these) |
| `sandbox/` | `sandbox-pane.html` — pane half of PSP-v1 against canned responses; develop hosts with zero 0xramp access |
| `examples/` | Minimal Electron, React Native, and web (popup-mode) hosts |

## Development

```bash
npm ci --ignore-scripts # pinned dependencies, no lifecycle scripts
npm run build   # tsc → dist/ (ESM + .d.ts)
npm test        # vitest (includes golden-fixture parity)
npm run test:partner # simulated host lifecycle, no Expo/Electron installation
npm run test:package # clean consumer install after build
npm run audit   # npm audit --omit=dev
```

License: MIT (see [LICENSE](LICENSE)) — "Powered by 0xramp · P2P.me" attribution is a term of use.
