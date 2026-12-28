# Shielded address path research

**Date:** 2026-12-28  
**Status:** Research, not shipped support  
**Grant:** [Zcash Community Grants #454](https://github.com/ZcashCommunityGrants/zcashcommunitygrants/issues/454)  
**Tracking issue:** [0xramp-sdk #9](https://github.com/0xramp-labs/0xramp-sdk/issues/9)  
**Attribution:** Powered by 0xramp · P2P.me

This is the M3 deliverable named in ZCG #454: "Shielded-first delivery research published (constraints of the current hop, options, roadmap, explicit non-goals)".

The grant also requires research, a recap, and a report on the Zcash Forum. This repository artifact can be linked from that required Forum publication. Forum posting is outside this change. The public grant discussion is on the [0xramp grant application thread](https://forum.zcashcommunity.com/t/grant-application-0xramp-zec-payments-and-wallet-integrations-revision-of-408/57892).

## 1. Executive answer

Zancas asked for BUY delivery to `u1...` or `zs...`, a shielded last hop, and a `zecTxid` in [0xramp-sdk #9](https://github.com/0xramp-labs/0xramp-sdk/issues/9). The current public 0xramp SDK cannot provide that delivery contract. Its BUY receiver schema accepts transparent addresses only, and its tests explicitly reject Sapling and unified address examples.

Zcash supports shielded receivers, and the inspected ZODL app-layer source demonstrates a native shielded destination design for an into-ZEC swap. That is useful design evidence. It is not evidence that the deployed route used by 0xramp supports the same behavior.

The published NEAR chain-support documentation currently describes ZEC as partially supported and lists transparent `t1...` and `t3...` addresses only. The inspected official NEAR client SDK revision accepts several unified address forms, but client-side validation does not establish deployed 1Click route support or which receiver a bridge will pay.

The answer is therefore:

- Native shielded delivery is a credible design direction, not a current 0xramp production capability.
- Accepting a `u1...` string is not enough. A future implementation must establish the payable receiver, prohibit transparent fallback on the native path, and pass written and deployed-route conformance.
- Shielded source funds sent to a transparent route deposit are unshielded at that hop. That flow is not native shielded delivery.
- The current status schema has optional `zecTxids`, but the existence of that field does not define the transaction or receipt semantics of a shielded route. Those semantics require provider confirmation and authoritative status behavior.

No production feasibility or shipped-support claim follows from this research.

## 2. Terminology and address roles

### Address and receiver terminology

| Term | Meaning for this research |
| --- | --- |
| Transparent address | A transparent Zcash address such as the `t1...` or `t3...` form. Its transaction outputs are publicly visible. |
| Sapling | The Sapling shielded pool. A standalone Sapling address uses the `zs...` form. |
| Orchard | The Orchard shielded pool. Current Zcash protocol material does not define an individual Bech32 raw Orchard address; Orchard receivers are carried in unified addresses. |
| Unified address | A container of one or more Zcash receivers. Revision 0 addresses use `u1...`. A unified address can contain shielded and transparent receivers. |
| Shielded-only unified form | Draft ZIP-316 Revision 2 defines `zu...` for shielded-only unified addresses and `tu...` for transparent-enabled forms. Draft encodings and provider support must not be assumed to be the same thing. |

Sources: [ZIP-316](https://zips.z.cash/zip-0316), [ZIP-326](https://zips.z.cash/zip-0326), and the [NU6.3 protocol specification](https://zips.z.cash/protocol/nu6_3.pdf).

ZIP-316 describes receiver priority as Orchard, then Sapling, then transparent, with a sender using the most preferred receiver it supports. That sender-side rule does not prove which receiver a particular bridge or provider will pay.

ZIP-326 is draft NU6.3 guidance. It says external Orchard sends migrate to Ironwood after activation. It does not mandate rejecting Sapling-only addresses. Current activated protocol guidance, wallet capabilities, and provider policy must be checked again at implementation time.

The inspected ZODL source uses Orchard-only unified addresses in its observed address-generation path. The 0xramp issue also contains different proposals: Zancas names `u1...` or `zs...`, while comments from danielgorgonha discuss unified-address delivery and an Orchard-only policy that refuses Sapling-only addresses. These are proposals, not maintainer agreement or adopted SDK policy. Orchard-only behavior from one inspected source revision must not be hardcoded as a timeless recommendation.

### Address roles

| Role | Meaning |
| --- | --- |
| User destination | The address where the user expects final BUY or swap proceeds. This is the relevant role for a native shielded last hop. |
| Route deposit | The address to which a wallet sends funds for SELL or another routed operation. It is not the user's final receiving address. |
| Refund address | The address used if a route returns funds. It needs its own support and privacy analysis. |
| Source funds | The wallet funds used for an outgoing payment. Shielded source funds do not make a transparent deposit or transparent final output shielded. |

A validator accepting a unified address proves only that the validator accepts that string or structure. A mixed unified address can contain transparent receivers, and client validation does not choose the receiver paid by a bridge. A native shielded design must establish both the accepted address forms and the actual payable receiver policy.

## 3. Current 0xramp constraints

### Public API and address behavior

- [`createSessionRequestSchema`](../../src/protocol/schema.ts#L226-L236) permits only `sell` and `buy`, with `ZEC` as the asset. Its optional `zecReceiver` uses the transparent-address schema. The public examples identify it as the BUY destination in [`docs/SPEC.md`](../SPEC.md#L37-L48).
- [`transparentZcashAddressSchema`](../../src/protocol/schema.ts#L77-L84) accepts only the transparent `t1`, `t3`, and `tm` forms through a regular expression. It performs no host-side checksum validation. Its comment states that shielded and unified addresses are rejected in v0.
- The colocated tests reject `zs...` and `u1...` examples in [`src/protocol/schema.test.ts`](../../src/protocol/schema.test.ts#L73-L82).
- The wallet send request also uses the transparent-address schema. It carries a canonical integer `amountZat` and an optional memo in [`src/protocol/schema.ts`](../../src/protocol/schema.ts#L121-L126).
- The design describes SELL as a wallet-signed send to a transparent route deposit and BUY as delivery to a transparent receiver in [`docs/DESIGN.md`](../DESIGN.md#L21-L23) and [`README.md`](../../README.md#L24-L26).

### Status, authority, and trust boundaries

- Pane results and return links are advisory. The ticketed status endpoint and the integrator's own chain view are the authoritative signals described in [`docs/SPEC.md`](../SPEC.md#L187-L204).
- The status response can contain optional `zecTxids` in [`src/protocol/schema.ts`](../../src/protocol/schema.ts#L245-L264). Transaction IDs remain reconciliation evidence; they do not make an advisory message authoritative.
- The SDK never signs or moves funds, holds keys or custody, or handles payout keys. It must preserve origin lock, integer money math, fail-closed validation, and server-authoritative corridors and limits. See [`docs/SPEC.md`](../SPEC.md#L187-L204), [`docs/SPEC.md`](../SPEC.md#L210-L216), and [`docs/DESIGN.md`](../DESIGN.md#L52-L54).
- The core is pure ESM, strictly typed, DOM-free, and React-free. Future address or capability semantics must remain platform-neutral; wallet and host behavior belongs outside the core. See [`CONTRIBUTING.md`](../../CONTRIBUTING.md#L30-L40).

### Refunds and out-of-scope paths

The partner guide requires a transparent refund address before a sale, but describes showing that address for the user to copy. It says the create-session call has no refund field yet in [`docs/partner-guide.md`](../partner-guide.md#L648-L651). A refund address must not be presented as an existing `createSession` parameter.

The PSP bridge is a session and message transport between the pane and host. It is not a general asset bridge. No general ZEC asset-bridge support can be inferred from PSP messages.

There is no PAY direction in the public session schema. QR-PAY and swaps are explicit v0 non-goals, and the SDK exposes no general asset-bridge API. See [`docs/partner-guide.md`](../partner-guide.md#L927-L935) and [`docs/SPEC.md`](../SPEC.md#L210-L212).

## 4. External evidence and evidence classes

All external evidence below was accessed on 2026-12-28.

| Evidence class | What the inspected evidence says | What it does not establish |
| --- | --- | --- |
| Published NEAR chain documentation | The [chain-support page](https://docs.near-intents.org/resources/chain-support#bitcoin-%26-forks) describes ZEC as partially supported and lists transparent `t1...` and `t3...` addresses only. | It does not document shielded recipient support, ZEC memo rules, or shielded refund behavior. |
| Generic 1Click API documentation and OpenAPI | The [quote documentation](https://docs.near-intents.org/api-reference/oneclick/request-a-swap-quote), [OpenAPI 0.1.10 document](https://1click.chaindefuser.com/docs/v0/openapi.yaml), and [request quickstart](https://docs.near-intents.org/integration/distribution-channels/1click-api/quickstart/making-a-request) describe generic `recipient`, `refundTo`, deposit, deadline, status, and refund mechanics. | Generic fields and `DESTINATION_CHAIN` or `ORIGIN_CHAIN` roles do not prove ZEC shielded-address acceptance or payable receiver selection. |
| Official NEAR client SDK source at a pinned revision | The inspected [client revision](https://github.com/defuse-protocol/sdk-monorepo/commit/2d25af20ebda671185849b0870699708e08092b6) accepts transparent, TEX, `u1...`, `zu1...`, and `tu1...` forms. It rejects standalone Sapling and Sapling-only unified addresses, and can accept unified addresses containing both shielded and transparent receivers. See the pinned [`validateAddress.ts`](https://github.com/defuse-protocol/sdk-monorepo/blob/2d25af20ebda671185849b0870699708e08092b6/packages/intents-sdk/src/lib/validateAddress.ts) and [`zcash-unified-address.ts`](https://github.com/defuse-protocol/sdk-monorepo/blob/2d25af20ebda671185849b0870699708e08092b6/packages/intents-sdk/src/lib/zcash-unified-address.ts). | Client validation is not server acceptance, route liquidity, deployed 1Click behavior, or proof that a shielded receiver will be paid. |
| ZODL support articles | ZODL says it supports [swapping into shielded ZEC](https://support.zodl.com/article/26-swapping-into-zec) through NEAR. A separate article describes [shielding transparent ZEC](https://support.zodl.com/article/36-shielding-transparent-zec), including a 0.001 ZEC minimum, 10 confirmations, and amount and timing linkability for that wallet action. | These are vendor statements about ZODL. The separate shielding article is not evidence that every swap uses an extra transaction, and its values are not general protocol constants or 0xramp route guarantees. |
| Commit-pinned ZODL app-layer source | The inspected source requests fresh Orchard-only unified addresses, passes a fresh shielded destination into the observed into-ZEC quote flow, and does not create a separate shielding proposal in that flow. Details and links follow below. | Source at a revision is not deployed behavior. It also does not establish uninspected wallet SDK internals or general provider support. |

In the pinned ZODL revision:

- [`AccountDataSource.kt`, lines 357-380](https://github.com/zodl-inc/zodl-android/blob/99bd8b324b8e8ae33b296a99def165023fded6c0/ui-lib/src/main/java/co/electriccoin/zcash/ui/common/datasource/AccountDataSource.kt#L357-L380) and [lines 566-578](https://github.com/zodl-inc/zodl-android/blob/99bd8b324b8e8ae33b296a99def165023fded6c0/ui-lib/src/main/java/co/electriccoin/zcash/ui/common/datasource/AccountDataSource.kt#L566-L578) show `requestNextShieldedAddress` fallback and rotation calling `getCustomUnifiedAddress` with `UnifiedAddressRequest.Orchard`. The app comment describes new addresses as Orchard-only.
- [`RequestSwapQuoteUseCase.kt`, lines 91-111](https://github.com/zodl-inc/zodl-android/blob/99bd8b324b8e8ae33b296a99def165023fded6c0/ui-lib/src/main/java/co/electriccoin/zcash/ui/common/usecase/RequestSwapQuoteUseCase.kt#L91-L111) and [lines 144-150](https://github.com/zodl-inc/zodl-android/blob/99bd8b324b8e8ae33b296a99def165023fded6c0/ui-lib/src/main/java/co/electriccoin/zcash/ui/common/usecase/RequestSwapQuoteUseCase.kt#L144-L150) show the into-ZEC path passing a fresh shielded destination with `createProposal=false`.
- [`CreateSwapProposalUseCase.kt`, lines 276-316](https://github.com/zodl-inc/zodl-android/blob/99bd8b324b8e8ae33b296a99def165023fded6c0/ui-lib/src/main/java/co/electriccoin/zcash/ui/common/usecase/CreateSwapProposalUseCase.kt#L276-L316) shows the connected proposal path for ZEC deposits and its rejection of `FLEX_INPUT`. Together with the quote source, this bounds the inspected finding: the observed into-ZEC quote flow does not create a separate shielding proposal.
- A separate [pinned `NearSwapDataSource` revision](https://github.com/zodl-inc/zodl-android/commit/9bba6b98f2e047367eeedb14349c22912bf5975d) uses standard `QuoteRequest` recipient and refund roles, including `DESTINATION_CHAIN` and `ORIGIN_CHAIN`, with referral, app-fee, and OHTTP parameters. It has no custom shielded recipient type. Those generic roles still do not identify the receiver paid by a deployed route.

Source code is design and implementation evidence at a particular revision. It is never equivalent to deployed service behavior.

## 5. Path matrix

| Path | Current public surface | Address role | Evidence-backed shielded status | Possible future option | Constraints |
| --- | --- | --- | --- | --- | --- |
| BUY | `createSession` supports BUY with a transparent `zecReceiver`. | User destination. | Current SDK rejects shielded and unified receivers. Published NEAR documentation is transparent-only. ZODL provides design evidence, not 0xramp deployed-route evidence. | Prefer provider-native shielded delivery after R0 conformance, or offer a separately disclosed wallet-managed receive-and-shield flow. | No automatic transparent fallback on the native path. Confirm payable receiver, refund, memo, status, and transaction evidence. |
| SELL | The wallet receives a transparent deposit address and exact `amountZat` in a send request. | Route deposit and source funds. | Shielded wallet funds sent to a transparent deposit are unshielded at that hop. Current public sources do not establish shielded SELL deposits. | Reassess only after provider confirmation of shielded deposits, memo rules, refunds, and a future protocol proposal. | The wallet signs the ZEC send, not the SDK. No blind resend, custody expansion, or silent change to the deposit contract. |
| PAY | No PAY session direction or PAY address contract exists in SDK v0. | Not defined. A future payment recipient would need a role distinct from deposit and refund. | No current public PAY surface or shielded PAY support is established. | A separate owner-approved proposal could evaluate PAY after the address policy and provider evidence exist. | Do not add PAY scope through this research or infer it from BUY. |
| Swap | No public SDK swap API exists. ZODL documents and source concern its own app flow. | Hypothetical output recipient and source deposit, not current SDK fields. | ZODL demonstrates an app-layer shielded destination design and makes a vendor support claim. This does not establish general deployed 1Click or 0xramp support. | An app-specific proposal could be assessed after deployed-route conformance. | Swaps remain outside SDK v0. Do not reuse ZODL behavior as a 0xramp guarantee. |
| Bridge | PSP transports pane and host messages. It is not an asset-bridge API. | No general asset-bridge address role is defined by PSP. | No general ZEC asset-bridge support follows from PSP transport, generic OpenAPI fields, or the inspected client validator. | A separate owner-approved architecture and provider proposal would be required. | Do not add an asset bridge to the SDK or confuse transport messages with asset routing. |
| Refund | The partner guide describes a transparent address copied into the pane. `createSession` has no refund field. | Route refund, distinct from user destination and deposit. | Generic `refundTo` fields do not establish ZEC shielded refund support or its privacy behavior. | Reassess shielded refunds during R0 and R3, with fresh-address and linkability requirements. | No automatic transparent refund fallback, address reuse assumption, or new session field without protocol governance. |

## 6. Options and tradeoffs

### Option A: Provider-native shielded last hop

This is the preferred direction after deployed conformance.

At a research-level data and control flow:

1. The integrator wallet creates a fresh shielded-only or policy-approved unified destination.
2. The app binds that exact destination and its address role to the requested operation.
3. The provider must establish the accepted receiver set, the receiver it will pay, and that it will not fall back to a transparent receiver.
4. The wallet shows the destination and delivery mode for user confirmation.
5. The ticketed status endpoint and the wallet's own chain view remain authoritative for settlement and receipt reconciliation.
6. Unknown capabilities, schema changes, session mismatches, or route behavior outside the confirmed policy fail closed.

The accepted address set must be selected at implementation time using current Zcash migration guidance and provider policy. A mixed unified address cannot be treated as shielded delivery merely because it contains an Orchard or Sapling receiver.

**Benefits:** No transparent receipt at the final ramp hop, no additional wallet shielding transaction, and a direct shielded destination user experience.

**Costs and dependencies:** Deployed provider support, explicit receiver-selection semantics, new conformance evidence, protocol governance, refund design, and clear status behavior.

### Option B: Integrator or wallet-managed transparent receipt followed by shielding

The wallet receives transparent ZEC and later performs a separate wallet-controlled shielding action.

This is not native shielded delivery at the ramp hop. It must be presented as a distinct flow, not silently substituted for Option A.

Tradeoffs include:

- A transparent receipt and its amount remain visible.
- Amount and timing correlation can link the receipt and later shielding action.
- The user pays an additional network fee and waits for the required confirmations and wallet shielding process.
- The wallet must explain minimums, fees, pending states, and failure recovery for its own flow.
- The user must explicitly choose this behavior rather than receiving it as an undisclosed fallback.

ZODL's separate shielding article illustrates that a wallet may impose its own minimum and confirmation policy. Those values must not be copied into 0xramp as universal requirements.

### Option C: 0xramp-managed forwarding hop

A 0xramp-managed service could conceptually receive funds and forward them to a shielded destination. That introduces new signing, key-management, custody or custody-like trust, operational, and compromise risks.

This option is not suitable for the SDK and is not recommended without a separate owner-approved architecture and trust-model review. The SDK must not hold keys, sign forwarding transactions, or custody funds.

### Rejected shortcut: accept any `u1...`

Accepting every unified address is not a sufficient design. It would confuse syntax with route capability, permit mixed receiver sets without a payable-receiver policy, and risk silent transparent delivery. Address validation, provider capability, receiver selection, and fallback behavior are separate requirements.

## 7. SDK-only and app-global recommendation

Use a layered rollout with one fail-closed policy across layers.

1. **Research and policy first.** Define the address roles, accepted receiver policy, capability evidence, no-fallback rule, and authoritative receipt semantics. This document defines those requirements, not a code API.
2. **Future SDK semantics after governance.** If an SDK change is later approved, represent the confirmed address and capability semantics through the normal PSP and fixture governance process. Keep capabilities server-authoritative and the core platform-neutral.
3. **Wallet-integrator shielding.** An integrator may implement Option B in its own wallet experience. It must disclose the transparent receipt and extra shielding step and must not describe it as native provider shielded delivery.
4. **App-global behavior.** An app that supports several ramp or swap paths must reuse the same fail-closed receiver and fallback policy. It cannot silently weaken SDK guarantees or relabel an app-only path as an SDK guarantee.
5. **No app-managed forwarding shortcut.** An app-managed forwarding service requires the same separate owner-approved trust-model review as Option C. It is not a way around the SDK custody boundary.

This recommendation does not define function names, schema fields, UI components, or an implementation state machine.

## 8. Threats and required mitigations

| Threat or risk | Required design mitigation |
| --- | --- |
| Transparent fallback | Require an explicit provider no-fallback contract for the native path. Fail the operation when the confirmed shielded route is unavailable. Present wallet-managed shielding only as a separately selected flow. |
| Receiver downgrade | Validate the unified receiver set against current policy, require deployed proof of payable receiver selection, and reject routes that can pay a transparent receiver on the native path. |
| Address substitution | Bind the destination and address role to the session or quote, show the exact destination in the wallet confirmation, preserve origin and session checks, and reconcile with authoritative status and the wallet's chain view. |
| Amount and timing correlation | Use fresh addresses where supported, avoid unnecessary address reuse, disclose residual correlation, and make no claim that a shielded output removes all cross-hop linkability. |
| Refund linkability | Treat the refund address as a separate role, prefer a fresh supported refund address, avoid default reuse of the destination, and disclose that provider-side correlation may remain. |
| Memo or metadata leakage | Confirm ZEC memo support and exact route semantics before use. Minimize metadata, never place secrets or personal data in memos, and fail closed if a required memo behavior is unsupported. |
| Confirmation, fee, or latency surprises | Display route and wallet fees, minimums, confirmation expectations, and pending states. Do not turn an unresolved payment into an automatic retry or blind resend. |
| Extra-hop custody or key compromise | Keep forwarding and signing out of the SDK. Require a separate owner-approved architecture, key threat model, and operational review before any forwarding proposal. |
| Stale documentation or source versus deployed drift | Pin inspected source revisions, date the evidence, obtain written deployed-route conformance, recheck current policy before enablement, and disable the capability on a contract mismatch. |
| Transaction ID or advisory-message misuse | Treat pane messages, return links, and supplied transaction IDs as advisory evidence. Use ticketed status and the wallet's own chain view for authoritative reconciliation. |
| Schema, version, origin, or session failure | Reject unknown versions, malformed payloads, origin drift, unsupported capabilities, and session mismatches. Never degrade these failures into transparent delivery. |

## 9. Roadmap and non-goals

### R0: Written and deployed provider conformance

Obtain dated evidence for recipient, refund, and deposit address support; payable receiver selection; fallback behavior; memo handling; and status semantics. Use disposable canaries and redacted evidence rather than real user credentials, real addresses, or production funds.

### R1: Future PSP and address proposal

If R0 supports a native path, prepare a separate owner-reviewed proposal for address and capability semantics. Wire-format changes must include matching `fixtures/psp-v1/` vectors and CODEOWNERS review. The current governance rules assign protocol and fixture review in [`.github/CODEOWNERS`](../../.github/CODEOWNERS#L1-L8), and [`docs/SPEC.md`](../SPEC.md#L214-L216) requires additive PSP-v1 changes after `0.1.0`, with breaking changes moved to a new envelope version.

### R2: BUY wallet-integrator pilot

After R0 and R1, run a limited BUY pilot with an integrator wallet. Verify the actual shielded output, no transparent fallback, refund behavior, transaction evidence, and authoritative ticketed status. Keep production support disabled until those gates pass.

### R3: Reassess SELL, refunds, and app-only paths

Reassess SELL deposits and shielded refunds using the same policy. Evaluate any app-only PAY, swap, or asset-route proposal separately without expanding SDK v0 by implication.

### Explicit non-goals

This research does not:

- Implement shielded addresses or claim production support.
- Add SDK signing, key custody, or 0xramp-managed forwarding.
- Recommend automatic transparent fallback.
- Add PAY, QR-PAY, swaps, or an asset bridge to SDK v0.
- Define payout-key handling, fiat catalogs, or provider limits in the SDK.
- Freeze an Orchard-only, Sapling-only, or unified-address policy without current protocol and provider review.
- Disclose private architecture, private source, operational details, real user data, real addresses, or real transaction payloads.
- Replace the required Zcash Forum publication.

## 10. Confirmations required before implementation

These are action items for R0, not statements of existing provider behavior:

- [ ] Obtain written NEAR/1Click confirmation and deployed evidence for the exact ZEC recipient forms accepted, including standalone Sapling, shielded-only unified addresses, and mixed unified addresses.
- [ ] Obtain the same confirmation for ZEC deposit and refund roles, including the address forms and memo behavior supported by each role.
- [ ] Demonstrate with disposable canaries which receiver in a unified address the deployed route pays, including Orchard, Sapling, and transparent selection behavior.
- [ ] Demonstrate that the proposed native route refuses transparent fallback and returns a fail-closed error when the confirmed shielded receiver cannot be paid.
- [ ] Specify ZEC memo requirements, size or encoding constraints, relationship to deposits and refunds, and behavior when a required memo is absent or unsupported.
- [ ] Define `zecTxid` and `zecTxids` semantics for shielded BUY delivery, multiple transactions, pending states, failure, and refunds. Confirm that ticketed status exposes an authoritative receipt without relying on advisory pane messages.
- [ ] Recheck current Zcash receiver and migration policy, including Orchard, Ironwood activation, Sapling handling, unified-address revisions, and wallet support. Record the resulting provider and owner-approved receiver policy in the future implementation proposal.
- [ ] Repeat the checks against the intended deployment immediately before a pilot. Preserve only dated, redacted, disposable conformance evidence in public material.

## 11. Evidence limits

The inspected public sources do not establish deployed 1Click behavior for ZEC shielded recipients, deposits, or refunds. They also do not establish that 0xramp can deliver BUY to a shielded destination today.

The ZODL findings describe specific public app-layer revisions and vendor support statements. They do not certify ZODL deployment, uninspected wallet internals, NEAR deployment, or 0xramp behavior. The NEAR client findings describe validation at one source revision, not server-side acceptance.

Protocol specifications define address and receiver semantics. They do not establish provider policy. Draft migration guidance must be rechecked rather than treated as frozen implementation policy.

The repository line links describe the public SDK state at the access date. Future implementation work must reread the then-current contract and governance rules.

Repository CI checks typechecking, tests, audit, build, and package contents on Node 22 and 24 in [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml#L3-L36). The `docs` directory is included in package contents by [`package.json`](../../package.json#L52-L69). Neither CI nor packaging is evidence of deployed provider behavior.

No real user addresses, credentials, production transactions, or production route tests were used for this document.

## 12. Sources

### Grant and tracking

- [ZCG #454](https://github.com/ZcashCommunityGrants/zcashcommunitygrants/issues/454)
- [0xramp-sdk issue #9](https://github.com/0xramp-labs/0xramp-sdk/issues/9)
- [Zcash Forum grant application](https://forum.zcashcommunity.com/t/grant-application-0xramp-zec-payments-and-wallet-integrations-revision-of-408/57892)

### Zcash protocol

- [ZIP-316: Unified Addresses and Unified Viewing Keys](https://zips.z.cash/zip-0316)
- [ZIP-326: NU6.3 guidance](https://zips.z.cash/zip-0326)
- [NU6.3 protocol specification](https://zips.z.cash/protocol/nu6_3.pdf)

### NEAR and 1Click

- [Chain support](https://docs.near-intents.org/resources/chain-support#bitcoin-%26-forks)
- [Request a swap quote](https://docs.near-intents.org/api-reference/oneclick/request-a-swap-quote)
- [1Click OpenAPI 0.1.10](https://1click.chaindefuser.com/docs/v0/openapi.yaml)
- [Making a request](https://docs.near-intents.org/integration/distribution-channels/1click-api/quickstart/making-a-request)
- [Official client SDK pinned revision](https://github.com/defuse-protocol/sdk-monorepo/commit/2d25af20ebda671185849b0870699708e08092b6)
- [Pinned `validateAddress.ts`](https://github.com/defuse-protocol/sdk-monorepo/blob/2d25af20ebda671185849b0870699708e08092b6/packages/intents-sdk/src/lib/validateAddress.ts)
- [Pinned `zcash-unified-address.ts`](https://github.com/defuse-protocol/sdk-monorepo/blob/2d25af20ebda671185849b0870699708e08092b6/packages/intents-sdk/src/lib/zcash-unified-address.ts)

### ZODL

- [Swapping into ZEC](https://support.zodl.com/article/26-swapping-into-zec)
- [Shielding transparent ZEC](https://support.zodl.com/article/36-shielding-transparent-zec)
- [Pinned `AccountDataSource.kt`, address generation](https://github.com/zodl-inc/zodl-android/blob/99bd8b324b8e8ae33b296a99def165023fded6c0/ui-lib/src/main/java/co/electriccoin/zcash/ui/common/datasource/AccountDataSource.kt#L357-L380)
- [Pinned `AccountDataSource.kt`, fallback and rotation](https://github.com/zodl-inc/zodl-android/blob/99bd8b324b8e8ae33b296a99def165023fded6c0/ui-lib/src/main/java/co/electriccoin/zcash/ui/common/datasource/AccountDataSource.kt#L566-L578)
- [Pinned `RequestSwapQuoteUseCase.kt`, into-ZEC destination](https://github.com/zodl-inc/zodl-android/blob/99bd8b324b8e8ae33b296a99def165023fded6c0/ui-lib/src/main/java/co/electriccoin/zcash/ui/common/usecase/RequestSwapQuoteUseCase.kt#L91-L111)
- [Pinned `RequestSwapQuoteUseCase.kt`, quote construction](https://github.com/zodl-inc/zodl-android/blob/99bd8b324b8e8ae33b296a99def165023fded6c0/ui-lib/src/main/java/co/electriccoin/zcash/ui/common/usecase/RequestSwapQuoteUseCase.kt#L144-L150)
- [Pinned `CreateSwapProposalUseCase.kt`](https://github.com/zodl-inc/zodl-android/blob/99bd8b324b8e8ae33b296a99def165023fded6c0/ui-lib/src/main/java/co/electriccoin/zcash/ui/common/usecase/CreateSwapProposalUseCase.kt#L276-L316)
- [Pinned `NearSwapDataSource` revision](https://github.com/zodl-inc/zodl-android/commit/9bba6b98f2e047367eeedb14349c22912bf5975d)

### Public 0xramp repository

- [`docs/SPEC.md`](../SPEC.md)
- [`docs/DESIGN.md`](../DESIGN.md)
- [`docs/partner-guide.md`](../partner-guide.md)
- [`README.md`](../../README.md)
- [`src/protocol/schema.ts`](../../src/protocol/schema.ts)
- [`src/protocol/schema.test.ts`](../../src/protocol/schema.test.ts)
- [`package.json`](../../package.json)
- [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml)
- [`CONTRIBUTING.md`](../../CONTRIBUTING.md)
- [`.github/CODEOWNERS`](../../.github/CODEOWNERS)
