# Shielded address path research

**Date:** 2027-01-02  
**Revision:** 4  
**Status:** Research, not shipped support  
**Grant:** [Zcash Community Grants #454](https://github.com/ZcashCommunityGrants/zcashcommunitygrants/issues/454)  
**Tracking issue:** [0xramp-sdk #9](https://github.com/0xramp-labs/0xramp-sdk/issues/9)  
**Attribution:** Powered by 0xramp · P2P.me

## Plain English summary

This research asks whether someone buying ZEC through 0xramp could receive it directly into a shielded Zcash address. Shielded receipt can reduce what the public transaction graph reveals about the recipient. It does not remove every privacy risk.

We consider three approaches. The provider could pay a shielded receiver directly. A wallet could receive transparent ZEC first and then shield it in a separate, user-selected action. A 0xramp-operated service could receive and forward the funds. The last approach would add custody or custody-like trust and does not belong in the SDK.

An address that looks shielded is not enough. A unified address can contain several kinds of receivers, including a transparent receiver. A wallet or provider chooses which receiver to pay, and its fallback rules matter. A successful address-format check therefore does not prove where the money will land.

The immediate challenge is conflicting evidence. The 0xramp SDK and the official NEAR chain-support pages currently describe transparent ZEC addresses only. SwapKit, Zingo, and ZODL provide evidence of shielded-address designs, but their claims and code apply to particular routes and versions. They do not prove that the exact route used by 0xramp pays a shielded receiver, lands in the intended Zcash pool, or avoids transparent fallback.

Refunds need the same scrutiny as purchases. Receipts and status responses also need clear meanings: a transaction ID or a NEAR operation hash is not automatically proof of ZEC settlement. Privacy can also be weakened by address reuse, public connector metadata, amount and timing correlation, or an extra transparent receipt. None of these options permits the SDK to hold keys, sign transfers, or take custody.

Our main recommendation is a fresh unified address carrying an Orchard-protocol receiver, with no transparent receiver on the native path and no Sapling receiver in newly generated unified addresses. Before implementation, the exact 0xramp route must prove which receiver it pays, that post-NU6.3 delivery lands in Ironwood, and that it never silently falls back to transparent delivery. Wallet-managed shielding can remain available only as a separately explained choice. If the route cannot meet those conditions, the native path should refuse the operation.

The rest of this document explains the protocol changes, the evidence and its limits, the available options, and the tests required before any implementation.

This is the M3 deliverable named in ZCG #454: "Shielded-first delivery research published (constraints of the current hop, options, roadmap, explicit non-goals)".

The grant also requires research, a recap, and a report on the Zcash Forum. This repository artifact can be linked from that required Forum publication. Forum posting is outside this change. The public grant discussion is on the [0xramp grant application thread](https://forum.zcashcommunity.com/t/grant-application-0xramp-zec-payments-and-wallet-integrations-revision-of-408/57892).

## AI-assisted research attribution

Kimi K3.1 Pro supported orchestration, source review, and document editing. DeepSeek 4.1 Flash 1214 supported research assistance. Grok provided external review and research leads. Vini reviewed and directed the revisions. These roles describe research assistance, not independent proof or production endorsement. The evidence labels in this document distinguish directly checked sources from attributed review input.

## 1. Executive answer

Zancas asked for BUY delivery to `u1...` or `zs...`, a shielded last hop, and a `zecTxid` in [0xramp-sdk #9](https://github.com/0xramp-labs/0xramp-sdk/issues/9). The current public 0xramp SDK cannot provide that delivery contract. Its BUY receiver schema accepts transparent addresses only, and its tests explicitly reject Sapling and unified address examples.

Zcash now gives wallet implementers a clearer receiver policy than when the first revision of this research was written. NU6.3 activated Ironwood on 2026-07-28, and NU8 activated on 2026-12-17. Orchard-protocol receivers remain usable, but post-NU6.3 external payments to them route to Ironwood under ZIP-326 wallet rules. NU8 prevents new value from entering Sapling, and wallets should not create new unified addresses with Sapling receivers.

The recommended native destination is therefore a **fresh unified address carrying an Orchard-protocol receiver, with post-NU6.3 payments routed to Ironwood**. On the native 0xramp path, that address should have no transparent receiver. Newly generated unified addresses should also exclude Sapling receivers.

That recommendation is not a production-support claim:

- Official NEAR chain-support documentation still lists transparent ZEC addresses only.
- SwapKit documentation describes unified-address support for particular integrator routes, but it does not establish Ironwood pool landing.
- Zingo and ZODL provide concrete implementation evidence, bounded by source revision, release, app layer, and access date.
- No inspected source establishes the deployed receiver selection, fallback behavior, or Ironwood landing of the exact 0xramp route.

A future implementation must pass written and deployed-route conformance before enablement. It must establish the payable receiver, prohibit transparent fallback, prove the actual pool landing, define refund and memo behavior, and preserve authoritative status and receipt semantics. Client validation is not server acceptance, and server acceptance is not route behavior.

Provider-native delivery is the preferred direction after those gates. Wallet-managed transparent receipt followed by shielding is a separate, non-native option that requires explicit disclosure and user choice. A 0xramp-managed forwarding hop requires a separate trust-model review and must not put signing keys or custody in the SDK.

No production feasibility or shipped-support claim follows from this research.

## 2. Protocol status and address semantics

### 2.1 Activated upgrades and guidance

| Item | Status and design consequence |
| --- | --- |
| NU6.3 and Ironwood | NU6.3 activated on 2026-07-28 at block 3,428,143. The [upgrade page](https://z.cash/upgrade/nu6.3/) and Final [ZIP-258](https://zips.z.cash/zip-0258) are the cited protocol sources. |
| Orchard after NU6.3 | Final [ZIP-2006](https://zips.z.cash/zip-2006), deployed by ZIP-258, prevents new value entering the Orchard pool and restricts each Orchard-pool Action to the spent note’s expanded receiver. A provider without the recipient’s spending key therefore cannot use that pool to pay the recipient. Existing value can leave the pool. Check other receivers separately, including transparent outputs and Sapling-to-Sapling payments. |
| ZIP-326 | [ZIP-326](https://zips.z.cash/zip-0326) remains Draft wallet guidance. It describes active post-NU6.3 behavior, but it is not a Final ZIP or the consensus activation itself. |
| ZIP-318 | [ZIP-318](https://zips.z.cash/zip-0318) is wallet migration guidance, not consensus. Do not use it as proof that a provider follows a particular receiver policy. |
| NU8 and Sapling | NU8 activated on 2026-12-17 at block 3,685,000, according to the [Zcash Foundation announcement](https://zfnd.org/nu8-is-live-post-quantum-signatures-arrive-on-zcash-mainnet/) and Draft [ZIP-219](https://zips.z.cash/zip-0219). New value cannot enter Sapling. Existing Sapling notes remain spendable, Sapling-to-Sapling transfers remain possible, and there is no consensus spend deadline. |
| New Sapling receivers | Wallets SHOULD NOT create new unified addresses with Sapling receivers. A standalone `zs...` address is not invalidated by consensus. The correct distinction is a deprecation process and a recommendation against new use, not formal address invalidity. |
| Quantum recovery | Final [ZIP-2005](https://zips.z.cash/zip-2005) defines quantum-recoverable Ironwood notes and outlines a future Recovery Protocol. It does not make Zcash quantum-safe or post-quantum private and spendable today. Funds left in older pools are not covered by that future recovery guarantee. |

Sources for activated behavior and wallet guidance must remain distinct. A wallet SHOULD recommendation is not a consensus prohibition, and a Draft ZIP is not promoted to Final status because the behavior it describes is active.

### 2.2 Orchard protocol, Ironwood pool, and unified addresses

Orchard receivers and incoming viewing keys are scoped to the **Orchard protocol**, not only to the historical Orchard pool. There is no separate Ironwood receiver type to add to a unified address.

The same appropriately derived incoming viewing key can trial-decrypt Orchard-pool and Ironwood-pool ciphertexts when the applicable derivation and `use_qsk` rules allow it. This does not mean that every viewing key or every wallet automatically supports both pools.

Existing `u1...` addresses carrying Orchard-protocol receivers remain usable. Under ZIP-326 wallet rules, post-NU6.3 external payments to those receivers route to Ironwood. The recommended terminology is:

> unified address carrying an Orchard-protocol receiver, with post-NU6.3 payments routed to Ironwood

For a newly generated native-path destination, prefer a fresh unified address carrying an Orchard-protocol receiver, with no transparent receiver and no newly created Sapling receiver. Sender preference and fallback remain wallet or provider policy, not consensus rules.

| Term | Meaning for this research |
| --- | --- |
| Transparent address | A transparent Zcash address such as the `t1...` or `t3...` form. Its transaction outputs are publicly visible. |
| Sapling address | A standalone Sapling address uses the `zs...` form. Sapling receivers can also appear in unified addresses, subject to the new-use policy above. |
| Orchard-protocol receiver | A receiver carried in a unified address. Current protocol material does not define an individual Bech32 raw Orchard address. Post-NU6.3 wallet routing, not a new address type, determines Ironwood delivery. |
| Unified address | A container of one or more Zcash receivers. Revision 0 addresses use `u1...`. A unified address can contain shielded and transparent receivers. |
| Revision 2 Unified Addresses | [ZIP-316 Revision 2](https://zips.z.cash/zip-0316) is Active. It defines `zu` for shielded-only and `tu` for transparent-enabled mainnet addresses. Verify provider support for each form. |

Sources: [ZIP-316](https://zips.z.cash/zip-0316), [ZIP-326](https://zips.z.cash/zip-0326), and the [NU6.3 protocol specification](https://zips.z.cash/protocol/nu6_3.pdf).

ZIP-316 describes receiver priority as Orchard, then Sapling, then transparent, with a sender using the most preferred receiver it supports. That sender-side rule does not prove which receiver a particular bridge or provider will pay.

### 2.3 Address roles

| Role | Meaning |
| --- | --- |
| User destination | The address where the user expects final BUY or swap proceeds. This is the relevant role for a native shielded last hop. |
| Route deposit | The address to which a wallet sends funds for SELL or another routed operation. It is not the user's final receiving address. |
| Refund address | The address used if a route returns funds. It needs its own support and privacy analysis. |
| Source funds | The wallet funds used for an outgoing payment. Shielded source funds do not make a transparent deposit or transparent final output shielded. |

A validator accepting a unified address proves only that the validator accepts that string or structure. A mixed unified address can contain transparent receivers, and client validation does not choose the receiver paid by a bridge. A native shielded design must establish both the accepted address forms and the actual payable receiver policy.

## 3. Current 0xramp constraints

### 3.1 Public API and address behavior

- [`createSessionRequestSchema`](../../src/protocol/schema.ts#L226-L236) permits only `sell` and `buy`, with `ZEC` as the asset. Its optional `zecReceiver` uses the transparent-address schema. The public examples identify it as the BUY destination in [`docs/SPEC.md`](../SPEC.md#L37-L48).
- [`transparentZcashAddressSchema`](../../src/protocol/schema.ts#L77-L84) accepts only the transparent `t1`, `t3`, and `tm` forms through a regular expression. It performs no host-side checksum validation. Its comment states that shielded and unified addresses are rejected in v0.
- The colocated tests reject `zs...` and `u1...` examples in [`src/protocol/schema.test.ts`](../../src/protocol/schema.test.ts#L73-L82).
- The wallet send request also uses the transparent-address schema. It carries a canonical integer `amountZat` and an optional memo in [`src/protocol/schema.ts`](../../src/protocol/schema.ts#L121-L126).
- The design describes SELL as a wallet-signed send to a transparent route deposit and BUY as delivery to a transparent receiver in [`docs/DESIGN.md`](../DESIGN.md#L21-L23) and [`README.md`](../../README.md#L24-L26).

### 3.2 Status, authority, and trust boundaries

- Pane results and return links are advisory. The ticketed status endpoint and the integrator's own chain view are the authoritative signals described in [`docs/SPEC.md`](../SPEC.md#L187-L204).
- The status response can contain optional `zecTxids` in [`src/protocol/schema.ts`](../../src/protocol/schema.ts#L245-L264). Transaction IDs remain reconciliation evidence; they do not make an advisory message authoritative.
- The SDK never signs or moves funds, holds keys or custody, or handles payout keys. It must preserve origin lock, integer money math, fail-closed validation, and server-authoritative corridors and limits. See [`docs/SPEC.md`](../SPEC.md#L187-L204), [`docs/SPEC.md`](../SPEC.md#L210-L216), and [`docs/DESIGN.md`](../DESIGN.md#L52-L54).
- The core is pure ESM, strictly typed, DOM-free, and React-free. Future address or capability semantics must remain platform-neutral; wallet and host behavior belongs outside the core. See [`CONTRIBUTING.md`](../../CONTRIBUTING.md#L30-L40).

### 3.3 Refunds and out-of-scope paths

The partner guide requires a transparent refund address before a sale, but describes showing that address for the user to copy. It says the create-session call has no refund field yet in [`docs/partner-guide.md`](../partner-guide.md#L648-L651). A refund address must not be presented as an existing `createSession` parameter.

The PSP bridge is a session and message transport between the pane and host. It is not a general asset bridge. No general ZEC asset-bridge support can be inferred from PSP messages.

There is no PAY direction in the public session schema. QR-PAY and swaps are explicit v0 non-goals, and the SDK exposes no general asset-bridge API. See [`docs/partner-guide.md`](../partner-guide.md#L927-L935) and [`docs/SPEC.md`](../SPEC.md#L210-L212).

## 4. External evidence and evidence classes

All external sources in this section were accessed on 2026-12-28 unless a different historical merge, release, or article-update date is stated. Each evidence class has a limited evidentiary scope.

| Evidence class | Examples used here | What it can establish | What it cannot establish |
|---|---|---|---|
| Primary protocol and official Zcash documentation | Protocol specification, Unified Address standards, network-upgrade documentation | Address and receiver semantics, consensus rules, upgrade timing, and the meaning of protocol pools | A provider's deployed receiver policy, route behavior, refund behavior, or actual receipt pool |
| Official NEAR documentation, OpenAPI, and client source | Chain-support pages, 1Click changelog, API schemas, official client validators | Published support statements, API shapes, field names, and source-level validation behavior at the inspected revision | Deployed route behavior, receiver selection, fallback behavior, or successful on-chain settlement |
| Official integrator source and release notes | Commit-pinned Zingo source, Zingo releases, dated ZODL source observations | What an implementation attempted at a specific revision and what its authors later announced | App-store availability, production deployment, backend address uniqueness, or on-chain receipt |
| Vendor support claims | ZODL support articles | The vendor's published instructions and product claims at the article-update date | Independent proof of deployment, absence of intermediate steps, or actual pool landing |
| Secondary analysis | L2BEAT's Zcash and NEAR Intents report | An independent description of the named reference implementation and its risks | Primary connector-code behavior, ZODL behavior, or 0xramp behavior |
| External review inputs and research leads | Grok-attributed quotations, source references, and proposed follow-up checks | Valuable attributed review evidence, questions, contradictions, missing evidence, and areas requiring primary confirmation | Independent verification, deployed behavior, or provider facts without supporting evidence |

### 4.1 NEAR, 1Click, and SwapKit

- **Independently verified:** An independent re-fetch on 2026-12-28 again found that the official [NEAR chain-support page](https://docs.near-intents.org/resources/chain-support) and [chain-address-support page](https://docs.near-intents.org/near-intents/chain-address-support) render identical `Supported Chains` content for ZEC, including `Partially supported - Transparent addresses only` and `ZEC (Zcash, transparent only)`, with no unified-address or `u1` wording. No last-update metadata was visible in the inspected rendering. This does not establish that no earlier version of either page existed. Grok's latest claim of current inconsistency between the pages was not reproduced, and its earlier second-page fetch is not evidence of current drift.
- Generic OpenAPI schemas and client-side address validators still do not establish deployed support. A validator can accept an address family that a particular asset, route, quote, refund, or operational deployment rejects. The pinned official client evidence retained from v1 is therefore evidence of client validation only.
- **Independently verified integrator guidance:** The official [SwapKit Zcash guide](https://docs.swapkit.dev/guides/chain-specific-guides/zcash-shielded-and-unified-addresses) says that `u1` is supported as sender, refund, and destination, while raw `zs` is unsupported. It states `NEAR can't pay Sapling, and pays the Orchard receiver even when the address also offers a transparent one`. This is integrator and provider-specific guidance. It does not establish Ironwood landing, current 0xramp behavior, or universal NEAR behavior.
- SwapKit's [NEAR Intents marketing page](https://www.swapkit.dev/near-intents/) instead describes transparent-address support through NEAR and `u1` support through Maya. That conflicts with the guide's route description. The marketing page is useful only to demonstrate route-specific or version-specific claims; it cannot resolve the conflict.
- **Independently verified:** The official [1Click confidential-settlement changelog](https://docs.near-intents.org/changelog/entries/2026-10-27-1click-confidential) says settlement moved to the NEAR Private Shard on 2026-10-27. It says quote, status, and deposit APIs remain unchanged and states `nearTxHashes has no hash for the swap. It has the hashes for the shield and the unshield instead`. Swap data remains available on Explorer. This is not evidence of shielded ZEC settlement and is not a blanket privacy guarantee.
- No inspected official NEAR evidence establishes deployed Orchard-over-transparent receiver selection or proves that transparent fallback is disabled. Those behaviors require written provider confirmation and deployed canary evidence.

### 4.2 Zingo integrator case study

[Zingo mobile PR 1969](https://github.com/zingolabs/zingo-mobile/pull/1969) merged into `dev` on 2026-11-28 as [`5375bfd1e5130066f301b40b0534237e706adf02`](https://github.com/zingolabs/zingo-mobile/commit/5375bfd1e5130066f301b40b0534237e706adf02). The [official releases](https://github.com/zingolabs/zingo-mobile/releases) identify that change in `zingo-3.1.0-325`. These facts establish source and release history only, not app-store availability or production deployment.

The following findings are bounded to that merged revision:

| Commit-pinned source | Bounded finding |
|---|---|
| [`app/context/contextSwapService.tsx`](https://github.com/zingolabs/zingo-mobile/blob/5375bfd1e5130066f301b40b0534237e706adf02/app/context/contextSwapService.tsx) | Calls `createNewUnifiedAddress(ReceiverEnum.o + ReceiverEnum.z)`, creating an Orchard plus Sapling address, and injects `newShieldedAddress` separately for each order. This supports one application-layer call per order, not a backend uniqueness guarantee. |
| [`app/swap/SwapService.ts`](https://github.com/zingolabs/zingo-mobile/blob/5375bfd1e5130066f301b40b0534237e706adf02/app/swap/SwapService.ts) | Uses the new address as NEAR purchase `destinationAddress` and as sale `sourceAddress` and `refundAddress`. |
| [`app/walletBackend/utils/walletUtils.ts`](https://github.com/zingolabs/zingo-mobile/blob/5375bfd1e5130066f301b40b0534237e706adf02/app/walletBackend/utils/walletUtils.ts) | Shows the application calling address-generation functionality through FFI into zingolib. It does not establish wallet-backend or server-side uniqueness beyond the inspected call structure. |
| [`app/swap/shieldedPurchase.ts`](https://github.com/zingolabs/zingo-mobile/blob/5375bfd1e5130066f301b40b0534237e706adf02/app/swap/shieldedPurchase.ts), [`app/swap/SwapService.ts`](https://github.com/zingolabs/zingo-mobile/blob/5375bfd1e5130066f301b40b0534237e706adf02/app/swap/SwapService.ts), and [`__tests__/swap/commitRoute.test.ts`](https://github.com/zingolabs/zingo-mobile/blob/5375bfd1e5130066f301b40b0534237e706adf02/__tests__/swap/commitRoute.test.ts) | Provide capability labels, routing behavior, and tests. The `shieldedPool` value hardcodes the label `Ironwood`; a source label or test expectation is not proof of an on-chain pool. |
| [`screens/Swap/components/RoutesSheet.tsx`](https://github.com/zingolabs/zingo-mobile/blob/5375bfd1e5130066f301b40b0534237e706adf02/screens/Swap/components/RoutesSheet.tsx) and [`screens/SwapResult/SwapResult.tsx`](https://github.com/zingolabs/zingo-mobile/blob/5375bfd1e5130066f301b40b0534237e706adf02/screens/SwapResult/SwapResult.tsx) | Show how shielded capabilities and results are presented in the interface. They do not prove receipt or refund behavior. |

Additional version boundaries matter:

- **Independently verified PR text and test scope:** [PR 1969](https://github.com/zingolabs/zingo-mobile/pull/1969) asserts `NEAR pays the Orchard receiver, and the ZEC lands in Ironwood` and reports SwapKit route and order acceptance. The same PR explicitly says `no deposit sent` and that a real NEAR refund to a Unified Address was untested. The Ironwood statement is the PR author's assertion, not an on-chain result. The verified evidence is route construction and API acceptance, not on-chain settlement or tested refund behavior. Source support for `refundAddress` must not be presented as a tested refund result.
- At this 3.1.0-era revision, certain SwapKit Unified Address 4xx responses other than 429, or memo-too-long errors, caused a retry using the quoted transparent address. This is a version-specific anti-pattern, not a claim about current Zingo. It demonstrates why automatic transparent fallback must be prohibited explicitly.
- **Independently verified at the release tag:** The official [`zingo-3.1.1-326` release](https://github.com/zingolabs/zingo-mobile/releases/tag/zingo-3.1.1-326) has release commit [`93070bec37b4efd0eb5fed02a740b015917a5fcc`](https://github.com/zingolabs/zingo-mobile/commit/93070bec37b4efd0eb5fed02a740b015917a5fcc) and was published on 2026-12-16. Its notes say that NEAR purchases and refunds use fresh Unified Addresses without a Sapling receiver. At that exact tag, [`app/swap/SwapService.ts`](https://github.com/zingolabs/zingo-mobile/blob/93070bec37b4efd0eb5fed02a740b015917a5fcc/app/swap/SwapService.ts) and [`app/swap/shieldedPurchase.ts`](https://github.com/zingolabs/zingo-mobile/blob/93070bec37b4efd0eb5fed02a740b015917a5fcc/app/swap/shieldedPurchase.ts) still retry with the quoted transparent address pair for SwapKit Unified Address responses with status `>= 400` and `< 500`, except `429`, and for memo-too-long errors. This verifies the release-tag tree only, not app-store deployment, a binary, or current `dev` or `main` behavior.
- No official on-chain canary link was located in the inspected release and tag material. This is a bounded absence in that material, not proof that no canary exists.
- [zingolib](https://github.com/zingolabs/zingolib) is relevant Rust light-wallet SDK and Unified Address FFI technology. It is not an indexer. [zaino](https://github.com/zingolabs/zaino) and [zingod](https://github.com/zingolabs/zingod) are receipt, indexing, and light-wallet infrastructure, not Unified Address generators. None of these projects is proposed here as a new 0xramp dependency.

### 4.3 ZODL vendor material and current source observations

- **Vendor wording, not route proof:** [ZODL article 26](https://support.zodl.com/article/26-swapping-into-zec), updated 2026-09-06, says `deposited directly to a fresh shielded address in Zodl`. This wording is retained as the vendor's product claim, not independently verified route, deployment, intermediate-step, or pool evidence.
- [ZODL article 36](https://support.zodl.com/article/36-shielding-transparent-zec), updated 2026-10-19, separately describes transparent receipt followed by internal Orchard shielding, with 0.001 ZEC and 10 confirmations. The two articles describe different flows and must not be merged into one claim. Article 26 does not prove that article 36's transparent-receive flow never occurs.
- The mutable `zodl-android` `main` source checked on 2026-12-28 uses `UnifiedAddressRequest.Orchard`, contains comments describing newly created addresses as Orchard-only without Sapling, and creates fresh destination and refund addresses in `RequestSwapQuoteUseCase`. This is a dated, mutable, unpinned source observation, not a release or deployment claim. The historical `99bd8b324b8e8ae33b296a99def165023fded6c0` pin, where cited in v1, remains evidence only of that older source state. Current NEAR quote code was not re-fetched.

### 4.4 Near-One primary connector review and L2BEAT secondary applicability

#### Primary Near-One connector code

**Independently verified:** The primary review is bounded to Near-One [`btc-bridge` commit `4711c2f1d035a208464b9729bb24e45ed9ab7831`](https://github.com/near-one/btc-bridge/commit/4711c2f1d035a208464b9729bb24e45ed9ab7831). It establishes code behavior at that revision only, not deployment, route use, or applicability to Vizor, ZODL, or 0xramp.

- [`orchard_policy.rs` L11-L15](https://github.com/near-one/btc-bridge/blob/4711c2f1d035a208464b9729bb24e45ed9ab7831/contracts/satoshi-bridge/src/zcash_utils/orchard_policy.rs#L11-L15) defines `BRIDGE_OVK` as `[0u8;32]`, a public fixed all-zero outgoing viewing key. The source comments are `Bridge OVK used to recover outputs for policy checks.` and `Hardcoded to all zeroes for now; can be made configurable later.` The verified constants and reference are:

  ```text
  BRIDGE_OVK = [0u8;32]
  EXPECTED_ACTIONS_NUMBER = 1
  recover_output_with_ovk(0, ...)
  ```

  The call reference is part of the recovery behavior described below, not a claim that this abbreviated rendering is the complete source line.
- For an absent optional bundle, [`orchard_policy.rs` L37-L81](https://github.com/near-one/btc-bridge/blob/4711c2f1d035a208464b9729bb24e45ed9ab7831/contracts/satoshi-bridge/src/zcash_utils/orchard_policy.rs#L37-L81) returns `Ok(None)`. Otherwise, it handles a v5 or v6/Ironwood bundle, rejects an empty action set, requires exactly one action, recovers output index `0` with the all-zero OVK, rejects recovery failure or zero value, ignores the memo, and stores the amount and raw Orchard recipient.
- [`orchard_policy.rs` L83-L120](https://github.com/near-one/btc-bridge/blob/4711c2f1d035a208464b9729bb24e45ed9ab7831/contracts/satoshi-bridge/src/zcash_utils/orchard_policy.rs#L83-L120) compares the expected recipient's Orchard receiver with the recovered raw address and requires Orchard `value_balance` to equal `-amount` represented as `i64`.
- The comments describe recovering all outputs, exactly one non-zero output, and dust adjustment. The implementation instead recovers one action at output index `0`, has no dust-range check in this file, and does not validate the memo or transparent or Sapling outputs. This file does not establish full-transaction transparent-output validation.
- In [`psbt_wrapper.rs`](https://github.com/near-one/btc-bridge/blob/4711c2f1d035a208464b9729bb24e45ed9ab7831/contracts/satoshi-bridge/src/zcash_utils/psbt_wrapper.rs), `new` calls extraction at L75-L79, validation calls the policy and panics on a missing bundle or validation failure at L92-L103, `from_original_psbt` also extracts at L128-L132, and `has_orchard_bundle` appears at L162-L164.
- In [`contract_methods.rs`](https://github.com/near-one/btc-bridge/blob/4711c2f1d035a208464b9729bb24e45ed9ab7831/contracts/satoshi-bridge/src/zcash_utils/contract_methods.rs), `ft_on_transfer` passes the bundle to `new` at L120-L131, and `check_psbt_chain_specific` validates when a bundle is present at L205-L208. Active UTXO management passes `None` and skips this validation at L140-L161. The full call chain from `ft_on_transfer` to `check_psbt_chain_specific` was not inspected and is not asserted.

Because the OVK is public and fixed to all-zero values, anyone who obtains the bundle can reproduce recovery of the address and amount. The recovered address and amount therefore have no OVK-based confidentiality. This is not a spending-key disclosure. The inference is scoped to the pinned Near-One code.

**Independently verified Vizor source limit:** At [`chainapsis/vizor-wallet` commit `c4724921633f784a6086babc045b03a83a8d8d75`](https://github.com/chainapsis/vizor-wallet/commit/c4724921633f784a6086babc045b03a83a8d8d75), [`swap_zec_staging_address_service.dart` L186-L205](https://github.com/chainapsis/vizor-wallet/blob/c4724921633f784a6086babc045b03a83a8d8d75/lib/src/features/swap/providers/swap_zec_staging_address_service.dart#L186-L205) only reserves a fresh Orchard/private staging address. It does not reference Near-One, a connector, `orchard_policy`, or `BRIDGE_OVK`, and does not establish that Vizor uses this exact policy. Any Grok applicability statement remains attributed review input and cannot replace that missing call-path evidence.

#### Secondary L2BEAT applicability

[L2BEAT's Zcash and NEAR Intents report](https://l2beat.com/privacy/projects/zcash-near-intents) remains secondary analysis, and its reference application is Vizor, not ZODL. The bounded statement is: **L2BEAT reports about its Vizor reference flow**.

Within that boundary, L2BEAT reports:

- Shielded connector payouts.
- A burn message publishing an address.
- An all-zero outgoing viewing key that makes the payout address and amount publicly decryptable.
- Operator custody, screening, and upgrade risks.
- A transparent or otherwise public exit.

The primary Near-One findings do not resolve whether L2BEAT's Vizor reference flow used this exact connector policy. This research makes no connector-behavior inference for ZODL or 0xramp. L2BEAT's ZODL row concerns sync leakage, not recipient validation.

The reported publicly decryptable connector metadata remains in tension with broad vendor wording that no on-chain information is exposed. This research records that tension without resolving it or assigning the reference connector's behavior to another wallet or route.

## 5. Path matrix

This matrix records research direction and evidence gates, not production support. Every native path must fail closed rather than automatically retry with a transparent address.

| Path | Native address direction | Evidence boundary | PSP transport and SDK v0 | Fallback rule | Required gate |
|---|---|---|---|---|---|
| BUY | Prefer a fresh Unified Address carrying an Orchard-protocol receiver, without a transparent receiver or newly created Sapling receiver. | Zingo source shows application-level destination wiring; SwapKit documents a specific `u1` policy. Neither proves 0xramp deployment or Ironwood receipt. | SDK v0 creates BUY sessions but does not implement their money flow; PSP bridge messages remain advisory. | No automatic transparent fallback. | Written receiver rules and deployed Orchard-to-Ironwood conformance on the exact 0xramp route. |
| SELL | Reassess fresh Unified Address use for source and refund roles separately. | Zingo wires `sourceAddress` and `refundAddress`, but source evidence, release notes, and untested-refund disclosures do not prove current deployed behavior. | No headless SELL orchestration or wallet signing belongs in SDK v0. | No automatic transparent fallback or silent address substitution. | Written plus deployed source/refund semantics and a separate later pilot decision. |
| PAY | No new native payment path is approved by this research. | No PAY-specific provider conformance was established. | PSP transport is not authorization to add PAY to SDK v0. | Refuse rather than substitute another path. | A separately approved product and protocol proposal. |
| Swap | No general asset-swap orchestration is approved. | Integrator swap examples do not create SDK scope or prove a route. | Out of SDK v0 scope. | No conversion into another asset path to bypass a failure. | A separately approved product and security review. |
| Bridge | PSP-v1 remains message transport, not an asset bridge. | Pane messages and return deep links are advisory; ticketed status remains the partner-visible authority. | Existing bridge transport only, with origin, envelope, and session checks unchanged. | Never treat transport data as proof of asset settlement. | No new asset-bridge work under this research. |
| Refund | A fresh native refund address requires role-specific confirmation and receipt verification. | Zingo and SwapKit provide bounded source and documentation leads; neither proves current 0xramp refunds. | The `createSession` field for a native refund address remains absent. Adding one would be future PSP governance work, not a documentation-only change. | No automatic transparent refund fallback. | Written rules, expired/failed-refund canaries, and any required PSP/fixture/CODEOWNERS change. |

## 6. Options and tradeoffs

### Option A: Provider-native shielded route

This is the preferred direction only after written and deployed conformance.

The required address policy is exact: create a fresh Unified Address carrying an Orchard-protocol receiver, with no transparent receiver and no newly created Sapling receiver. A post-NU6.3 payment must be shown to land in Ironwood. Accepting any syntactically valid `u1` is rejected because address validity alone does not establish receiver policy, route support, or receipt pool.

The research-level control flow is:

1. Create a fresh address under the policy above.
2. Request the exact intended route and record its receiver, refund, memo, expiry, and fallback rules.
3. Require explicit route support rather than inferring support from address parsing.
4. Keep bridge messages and return deep links advisory.
5. Use the ticketed status endpoint as the authoritative partner-visible status signal.
6. Verify the resulting wallet receipt and chain context independently rather than treating a success label as receipt proof.
7. Abort on unsupported receivers, origin drift, session mismatch, schema violations, or transparent substitution.

Tradeoffs are additional provider dependencies, route-specific conformance work, address-lifecycle complexity, and the need to validate refunds independently.

### Option B: Wallet receives transparent ZEC, then shields

This is a separate, non-native flow and an explicit user choice. It must not be presented as provider-native shielded delivery.

The wallet or integrator would disclose the transparent intermediate receipt, additional fees, confirmation delay, shielding transaction, privacy differences, and failure states. Vendor-specific figures such as ZODL's 0.001 ZEC and 10 confirmations cannot be generalized to another wallet or provider.

### Option C: 0xramp-operated forwarding

Forwarding would introduce a separate operational and trust review covering custody, screening, availability, metadata, refunds, key management, and upgrade control. It is not a shortcut around native route conformance.

The SDK must never custody funds, hold signing keys, construct money-leg calldata, or sign transfers. Any forwarding proposal therefore requires separate owner approval and architecture review; it is not approved by this research.

## 7. SDK-only and app-global policy

The policy must be layered and fail closed:

1. **Protocol and wallet layer:** Construct the approved form of Unified Address and preserve receiver intent. Do not equate parsing success with route support.
2. **Provider integration layer:** Require current written and deployed receiver, refund, memo, status, and fallback semantics for the exact route.
3. **PSP and fixture layer:** Any future SDK wire semantics, new address fields, or envelope behavior must go through PSP versioning, `fixtures/psp-v1/`, schema updates, tests, and CODEOWNERS approval. PSP-v1 remains additive after its freeze.
4. **Application-global layer:** The integrator must disclose whether shielding is native, internal after transparent receipt, or forwarding-based. It must also disclose relevant fees, confirmations, privacy limitations, and refund behavior.
5. **Enforcement layer:** An application may further restrict or disable a route, but it cannot weaken the SDK's origin, schema, address, fallback, or status guarantees.

There is no forwarding shortcut around these requirements. zingolib may be studied as an implementation reference, but it is not a required SDK dependency. zaino and zingod are outside this research's implementation scope.

## 8. Threats and mitigations

| Threat | Required mitigation |
|---|---|
| Transparent downgrade or silent address substitution | Prohibit automatic transparent fallback. Reject a route whose returned instructions differ from the approved receiver policy. |
| Valid Unified Address with an unsupported or unintended receiver | Validate receiver composition and route policy separately; require deployed canaries for the exact route. |
| Shielded label mistaken for receipt proof | Treat provider `Shielded` labels, routing labels, UI text, and hardcoded `Ironwood` strings as claims only. Verify the actual pool independently. |
| Address reuse and order correlation | Request a fresh address for each approved order and refund role. Do not claim backend uniqueness without backend evidence. |
| Origin drift, session mismatch, unknown envelope versions, or schema violations | Retain fail-closed PSP checks and the `0xramp.app` origin allowlist. Drop or abort rather than degrade. |
| Pane messages or return deep links treated as settlement authority | Keep them advisory and use ticketed status for the partner-visible result; independently verify wallet receipt. |
| Stale quotes, expiry, memo errors, and failed refunds | Record expiry and memo behavior explicitly, stop on ambiguity, and test refund roles separately before any pilot. |
| Publicly decryptable connector metadata | The pinned Near-One code uses a public all-zero OVK, so anyone with the bundle can reproduce recovery of the address and amount; this is not spending-key disclosure. Do not transfer that finding to Vizor, ZODL, or 0xramp without route-applicability evidence. Keep L2BEAT as secondary Vizor analysis, and require full payout-transaction transparent-output inspection for any future 0xramp canary. |
| Misinterpreted Private Shard transaction hashes | Preserve `nearTxHashes` shield and unshield hashes separately. Do not treat either as a ZEC payout txid, blanket privacy, or proof of shielded ZEC settlement. Explorer swap data remains relevant. |
| Mutable-main and source-version drift | Pin reviewed revisions where possible, date every mutable observation, distinguish release notes from inspected code, and repeat conformance before a pilot. |
| Version-bounded transparent retry behavior | The fallback is independently verified in the inspected Zingo 3.1.0 merge and `zingo-3.1.1-326` tag. Treat it as a version-specific warning, not a claim about current `dev`, `main`, app-store deployment, or production behavior, and do not reproduce it in 0xramp. The separately attributed current-dev README wording remains a documentation lead, not deployed evidence. |
| Custody, key leakage, or signing-scope expansion | Keep payout keys off the bridge and preserve the invariant that the SDK never signs or moves funds. |

These mitigations are research controls, not production guarantees.

## 9. Roadmap and non-goals

### R0: Written and deployed conformance

Obtain current written receiver, selection, fallback, refund, memo, expiry, and transaction-hash rules. Execute the disposable canary matrix only under a separately approved test task. R0 is complete only when the exact intended 0xramp route has demonstrated the required Ironwood receipt behavior without transparent substitution.

### R1: PSP and address governance

Only after R0, decide whether future SDK address or refund semantics require PSP fields or versioned messages. Land any approved wire change with schemas, conformance fixtures, tests, changelog material, and CODEOWNERS review. The current absence of a native refund field in `createSession` remains unchanged in this documentation task.

### R2: Limited BUY wallet pilot

After R0 and any necessary R1 governance, consider a limited BUY wallet pilot with explicit rollback, restricted route scope, disposable initial canaries, independent receipt verification, and no automatic transparent fallback. R2 is a decision gate, not approval for production support.

### R3: SELL, refund, and application-only reassessment

Reassess SELL and refund roles independently after their own written and deployed checks. Determine which responsibilities belong to an integrating wallet or application rather than the SDK. No SELL or refund pilot is pre-approved.

### Non-goals

- Implementing a route or claiming production support.
- SDK custody, signing, money-leg construction, or key handling.
- Automatic transparent fallback.
- Adding PAY, general swaps, asset bridging, or other new product scope to SDK v0.
- Treating this dated research snapshot as frozen protocol policy or preserving outdated protocol claims.
- Collecting private data or using production user activity as research material.
- Replacing the necessary public Forum or owner governance discussions.
- Requiring zingolib, zaino, or zingod integration.

## 10. Required confirmations and disposable canary matrix

These are action items for a separately approved future test task. No live route test, credential use, or production transaction is part of this documentation task.

### 10.1 Address and role matrix

Use newly created disposable canary addresses and the minimum separately approved value. Run the purchase-destination check and refund-address check independently. Never reuse a real user address.

| Address case | Purchase destination confirmation | Refund role confirmation | Evidence required |
|---|---|---|---|
| Orchard-only Unified Address | Record acceptance or rejection, returned route instructions, selected receiver, and any fallback. Native conformance requires no transparent substitution. | Record whether the same address is accepted for an explicit refund role and whether the returned refund instructions preserve that role. | Quote and status records, supplied-address fingerprint, payout or refund txid where available, and independent pool receipt evidence. |
| Mixed Orchard and transparent Unified Address | Determine which receiver is selected and whether transparent payment can occur despite the Orchard receiver. This case does not replace the Orchard-only policy. | Determine refund receiver selection and any fallback independently. | Written selection rule plus transaction-level evidence showing the actual selected output or rejection. |
| Transparent-only address | Establish the provider's behavior without counting transparent success as native shielded conformance. | Establish transparent refund behavior separately; it is a failure of the native policy, not an acceptable fallback. | Explicit response and transaction evidence, with no promotion of this case to the native path. |
| Sapling-only Unified Address | Record acceptance or rejection and receiver selection. Do not treat Sapling support as Orchard or Ironwood support. | Record refund acceptance or rejection independently. | Response, status, and actual receipt-pool evidence when a transaction is approved and produced. |
| Raw `zs` address | Record parsing and route acceptance or rejection. SwapKit's documented rejection is not universal deployed evidence. | Record refund parsing and acceptance or rejection separately. | Exact request and response classification without inferring behavior for Unified Addresses. |
| Expiring Revision 2 UA (`zu` or `tu`) | Record acceptance or rejection for expiry height (`0xE0`), time (`0xE1`) and both together. If accepted, check expiry again immediately before payout. | Repeat independently at refund registration and immediately before a delayed refund. Include an address that expires between acceptance and payment in each role. | Record limits, observed height and time, proposed transaction expiry and outcome for each role, including refusal, recovery and any fallback. |

For every case, preserve the exact rejection, timeout, or fallback behavior. An absent response or unreproduced claim is an evidence gap, not proof that the behavior is universally impossible.

Revision 0 (`u1`) excludes these expiry items. Under [ZIP-316](https://zips.z.cash/zip-0316), an unknown MUST-understand item makes the entire address unsupported. A sender must refuse a known-expired address. For an address with a height limit, a Revision 2 sender must use a nonzero `nExpiryHeight` and refuse to send if its normal transaction expiry would exceed that limit. When both fields are present, apply both checks. Record any attempt to strip expiry metadata or substitute a transparent receiver as a failure.

### 10.2 Failure and memo scenarios

| Scenario | Required confirmation |
|---|---|
| Memo absent | Record quote, deposit, refund, and payout behavior without a memo, including whether any route silently changes address selection. |
| Memo present | Record the accepted memo location, encoding, length limit, status behavior, and resulting transaction-linkage fields. |
| Memo too long | Record the exact error, retry rule, and whether any retry changes the address. Transparent retry is disqualifying for the native path. |
| Expired quote or deposit | Record expiry status, recovery instructions, refund-address use, and terminal status behavior. |
| Failed or delayed route | Record failure status, refund initiation, refund txid, and actual refund receipt or non-receipt. Do not equate a refund label with receipt. |

### 10.3 Receipt and correlation evidence

For each approved disposable canary that produces a transaction:

1. Identify the actual ZEC payout transaction for the quote and correlate the payout txid with the quote and all receipt evidence. Do not identify a payout only by an expected amount or block window.
2. Inspect that actual payout transaction's complete transparent output set for payments to supplied, embedded, or substitute transparent receivers. Native conformance requires no transparent output paying any of those receivers. Never use the absence of an expected amount or the absence of a candidate in an expected block window as proof that no transparent payment occurred.
3. Recover the note locally using the controlled wallet’s incoming viewing key. Check the recipient and value against the payout or refund. Record the transaction ID, version, bundle and Action index that yielded the note. For v6, Ironwood uses `vActionsIronwood` ([ZIP-229](https://zips.z.cash/zip-0229)). For v7, both pools use the field `vActionsOrchard`. Require `bundleType = 4` for Ironwood (`3` denotes Orchard) under [ZIP-248](https://zips.z.cash/zip-0248). Retain the block height, hash and upgrade context as supporting evidence. Keep viewing keys private.
4. Record `correlationId`, all status transitions, deposit txid, and ZEC payout or refund txid as separate values.
5. Record `nearTxHashes` shield and unshield hashes separately from the ZEC transaction identifiers. Do not collapse them into one swap hash.
6. Record the exact intended 0xramp route, including its route identifier and version or other supplied route coordinates. A NEAR, 1Click, SwapKit, or other provider brand alone is insufficient to identify the route.
7. Treat Near-One policy validation as connector-local evidence only. It does not replace inspection of the actual payout transaction's complete transparent output set.

For future separately approved disposable canaries, retain viewing-key and proof material securely long enough for independent review. Do not publish it or discard it before review. Public artifacts must be redacted and must not include addresses or viewing keys.

### 10.4 Written confirmations to retain

- Current NEAR and exact-route receiver-selection rules for Orchard-only, mixed, transparent-only, Sapling-only, and raw `zs` inputs.
- Current fallback and retry rules for destination and refund roles.
- Expiry, failure, memo, and refund processing rules.
- The meanings and cardinality of `zecTxid`, `zecTxids`, `nearTxHashes`, deposit identifiers, and payout identifiers.
- Current Zcash protocol and upgrade policy used to interpret Orchard, Sapling, and Ironwood receipt claims.
- Repetition of the relevant written and deployed checks immediately before any pilot.

## 11. Evidence limits

- Public sources do not establish the exact deployed behavior of 0xramp or its precise 1Click route.
- Source code, release notes, capability labels, tests, and UI text do not independently establish on-chain receipt, app-store availability, or production deployment.
- A mutable `main` observation is not equivalent to a commit-pinned source review, release, or deployed version.
- The pinned Near-One review is primary evidence for that connector revision only. It does not establish deployment or use by the exact 0xramp route. The pinned Vizor staging source does not establish that Vizor uses that policy. L2BEAT remains secondary evidence about its Vizor reference flow and cannot be transferred to ZODL or 0xramp.
- Grok-attributed quotations and references remain valuable review input, but their labels must not be silently changed into independent verification, current support, deployment, or on-chain evidence.
- Protocol specifications establish protocol semantics, not provider receiver policy, deployed support, refund behavior, or privacy guarantees.
- All source observations are bounded to the stated access, merge, release, or article-update dates.
- Repository CI, type checks, package checks, and fixture tests can verify SDK behavior only; they cannot verify provider deployment or on-chain route behavior.
- Claims that were not reproduced, sources that were not re-fetched, and behaviors that were insufficiently checked are not thereby universally false. They remain unconfirmed within the limits stated here. The separate review section expands on this distinction.
- Written confirmation and disposable canaries reduce specific uncertainties but do not create blanket production or privacy guarantees.

No real user addresses, credentials, production transactions, or live route tests were used for this research.

## Grok review and remaining research leads

This section records issues raised through external review inputs, including Grok. These inputs are valuable review aids, but their evidentiary status must remain visible. **Independently verified** labels findings checked against cited sources in this research. **Attributed to Grok, not independently verified** labels useful review evidence whose source, wording, or claim was not directly checked here. Attributed material must not be silently promoted to primary, current, deployed, or on-chain evidence.

Two situations must remain distinct. Some claims were contradicted, overstated, or not reproduced by the inspected trusted sources, so this paper corrects or qualifies the specific claim. Other claims were not independently checked because the required source access or research step was insufficient. Those remain attributed research leads. Neither situation proves universal falsity.

| Review lead | What this review established or retained | How it is used |
| --- | --- | --- |
| Official NEAR historical `u1...` partial-support listing | **Independently verified:** Both current official pages render identical transparent-only ZEC guidance with no `u1` wording, and no last-update metadata was visible. **Attributed to Grok, not independently verified:** The separate [chain-address-support page](https://docs.near-intents.org/near-intents/chain-address-support) `listed both transparent and unified under partial support` and `was not re-fetched in this pass`. Grok's latest assertion of current page inconsistency was not reproduced. | Retain the quotation only as an attributed historical documentation lead. It is not current unified-address support, proof that the historical entry was false, or evidence of current drift. |
| ZIP-326 active behavior and Final wording | **Independently verified:** ZIP-326 remains Draft wallet guidance. The post-NU6.3 wallet behavior it describes remains relevant. | Retain the active-behavior discussion while correcting Final-status and consensus-activation wording. |
| Orchard sealing and Ironwood-specific address terminology | **Independently verified:** Orchard is sealed to new value and cross-address transfers, while existing notes remain spendable under the stated conditions. Receivers belong to the Orchard protocol, and there is no separate Ironwood receiver type. | Retain the qualified protocol facts and remove misleading encoding terminology rather than discarding Orchard or Ironwood migration as research subjects. |
| Sapling deprecation and quantum recovery | **Independently verified:** NU8 blocks new value from entering Sapling but does not invalidate standalone `zs...` addresses, impose a consensus spend deadline, or stop every Sapling-to-Sapling transfer. ZIP-2005 defines future recovery for covered Ironwood notes, not present quantum safety. | Use these qualified corrections in policy and threat analysis. Do not treat misunderstanding of either subject as a reason to omit it. |
| SwapKit Orchard payment behavior | **Independently verified integrator guidance:** The guide says `NEAR can't pay Sapling, and pays the Orchard receiver even when the address also offers a transparent one`. It does not establish Ironwood landing. | Use as route-specific implementation evidence and as input to canary design, not as an official NEAR or pool-landing guarantee. |
| Zingo production and Ironwood behavior | **Independently verified:** PR 1969 asserts Ironwood landing but also says `no deposit sent` and leaves a real NEAR Unified Address refund untested. Transparent retry is verified at the 3.1.0 merge and 3.1.1 tag. UI labels, hardcoded pool names, routing tests, and release presence do not prove on-chain pool landing or deployment. No official on-chain canary link was located in the inspected release and tag material, which is a bounded absence rather than proof none exists. | Preserve the version-bounded case study and the assertion-versus-test distinction. Do not use it for current production, app-store, binary, refund-success, on-chain settlement, or Ironwood-landing claims. |
| Current Zingo `dev` README fallback wording | **Attributed to Grok, not independently verified:** The [current `dev` README](https://github.com/zingolabs/zingo-mobile/blob/dev/README.md) says `When SwapKit refuses the unified address, the swap goes ahead with the transparent one`. This wording was not checked against the README in this pass. | Retain only as an attributed current-dev documentation lead. It is separate from the independently verified 3.1.0 merge and 3.1.1 tag code and is not binary, app-store, production, or deployment evidence. |
| Primary connector `orchard_policy.rs` and all-zero OVK behavior | **Independently verified:** Near-One `btc-bridge` at commit `4711c2f1d035a208464b9729bb24e45ed9ab7831` uses a fixed public all-zero OVK, permitting reproduction of recovered address and amount without spending-key disclosure. The reviewed call sites and validation limits are bounded to that revision. The pinned Vizor staging file does not itself prove the Near-One policy call path. | Use as primary Near-One code evidence only. Any Grok applicability statement remains attributed review input. Vizor route applicability remains unconfirmed, and no ZODL or 0xramp behavior follows. L2BEAT remains secondary Vizor analysis. |
| Current `zodl-android` NEAR quote code and current main commit pin | The quote code was not re-fetched, and the mutable-main observations were not pinned to a current commit. Their access date is 2026-12-28. | Retain dated mutable-main observations separately from pinned history. Future work should pin and revalidate the relevant source before relying on it. |
| Deployed ZODL behavior and exact fallback behavior | **Not assessed in this review.** Support articles and app-layer source do not establish every deployed intermediate step or fallback decision. | Retain as a future deployed-route evidence lead, including destination, refund, receiver-selection, and fallback checks. |
| Zingo app-store deployment and backend address uniqueness beyond FFI | **Not assessed in this review beyond the cited release and inspected app-layer call.** The release list does not prove app-store deployment, and one app-layer generation call does not establish backend uniqueness beyond the FFI boundary. | Retain as future deployment and wallet-backend evidence leads where useful. Neither gap is evidence that the underlying claims are false. |

### Additional attributed references and leads

These compact references remain external review input, not replacements for primary protocol, release, or route evidence. Where exact wording was not supplied, the claim is deliberately paraphrased rather than quoted. Their URLs are the references supplied by Grok; retention does not mean they were independently evaluated.

| Source retained from Grok | Bounded snippet or claim | Status and use |
| --- | --- | --- |
| [ztrash transparent-only guide](https://ztrash.com/guides/buy-zcash-with-near-intents) | Grok attributed transparent-only ZEC guidance to this guide. | **Attributed to Grok, not independently verified, and not independently evaluated in this pass.** Retain for context only. Current official NEAR pages are the stronger source for current published NEAR guidance. |
| [zecstats secondary Ironwood material](https://zecstats.org/ironwood) | Grok supplied this as secondary explanatory material about Ironwood. | **Attributed to Grok, not independently verified, and not independently evaluated in this pass.** Retain for context rather than as needed proof; primary protocol sources already establish the activated behavior used here. |
| [zec.guide secondary Ironwood material](https://zec.guide/zcash-ironwood) | Grok supplied this as secondary explanatory material about Ironwood. | **Attributed to Grok, not independently verified, and not independently evaluated in this pass.** Retain for context rather than as needed proof; it does not replace ZIP-258, ZIP-326, or the protocol specification. |
| [ZecHub secondary Ironwood material](https://zechub.wiki) | Grok supplied the ZecHub site as secondary explanatory material about Ironwood. No specific article or quotation was supplied. | **Attributed to Grok, not independently verified, and not independently evaluated in this pass.** Retain for context rather than as needed proof of protocol behavior or provider receipt. |
| [icobench NU8 article](https://icobench.com/news/zcash-nu8-bonsai-quantum-upgrade/) | Grok supplied this as secondary reporting about NU8. | **Attributed to Grok, not independently verified, and not independently evaluated in this pass.** Retain for context rather than as needed proof; the Zcash Foundation announcement and ZIP-219 remain the cited activation and Sapling-behavior sources. |
| Zingo X links: [shielded-swap announcement](https://x.com/ZingoLabs/status/2132876654225641681) and [NU8 announcement](https://x.com/ZingoLabs/status/2135777263987683344) | Grok supplied project-announcement references concerning Zingo shielded-swap and Ironwood work. | **Attributed to Grok, not independently verified, and not independently evaluated in this pass.** Retain only for announcement context. The PR, release, and tag-pinned code are stronger code-history evidence, and none of these references proves deployment or on-chain settlement. |

These leads do not change the recommendation by themselves. Native 0xramp delivery still requires exact-route deployment evidence, actual Ironwood landing, no transparent output, and no transparent fallback. This research makes no production-support claim.

## 12. Sources

### Zcash protocol

- [NU6.3 upgrade](https://z.cash/upgrade/nu6.3/).
- [ZIP-258: Ironwood activation and Orchard turnstile](https://zips.z.cash/zip-0258).
- [ZIP-2006: Orchard pool restrictions](https://zips.z.cash/zip-2006).
- [ZIP-229: v6 Ironwood Actions](https://zips.z.cash/zip-0229).
- [ZIP-248: v7 bundle types](https://zips.z.cash/zip-0248).
- [ZIP-326: NU6.3 wallet guidance](https://zips.z.cash/zip-0326).
- [ZIP-318: wallet migration guidance](https://zips.z.cash/zip-0318).
- [Zcash Foundation: NU8 is live](https://zfnd.org/nu8-is-live-post-quantum-signatures-arrive-on-zcash-mainnet/).
- [ZIP-219: NU8 and Sapling](https://zips.z.cash/zip-0219).
- [ZIP-2005: quantum-recoverable Ironwood notes](https://zips.z.cash/zip-2005).
- [ZIP-316: Unified Addresses](https://zips.z.cash/zip-0316).
- [NU6.3 protocol specification](https://zips.z.cash/protocol/nu6_3.pdf).

### NEAR, 1Click, and SwapKit

- [NEAR Intents chain support](https://docs.near-intents.org/resources/chain-support).
- [NEAR Intents chain address support](https://docs.near-intents.org/near-intents/chain-address-support).
- [1Click OpenAPI 0.1.10](https://1click.chaindefuser.com/docs/v0/openapi.yaml).
- [1Click changelog: confidential settlement, 2026-10-27](https://docs.near-intents.org/changelog/entries/2026-10-27-1click-confidential).
- [Official client SDK pinned revision](https://github.com/defuse-protocol/sdk-monorepo/commit/2d25af20ebda671185849b0870699708e08092b6).
- [Pinned `validateAddress.ts`](https://github.com/defuse-protocol/sdk-monorepo/blob/2d25af20ebda671185849b0870699708e08092b6/packages/intents-sdk/src/lib/validateAddress.ts).
- [Pinned `zcash-unified-address.ts`](https://github.com/defuse-protocol/sdk-monorepo/blob/2d25af20ebda671185849b0870699708e08092b6/packages/intents-sdk/src/lib/zcash-unified-address.ts).
- [SwapKit guide: Zcash shielded and Unified Addresses](https://docs.swapkit.dev/guides/chain-specific-guides/zcash-shielded-and-unified-addresses).
- [SwapKit NEAR Intents marketing page](https://www.swapkit.dev/near-intents/).

### Zingo

- [PR 1969](https://github.com/zingolabs/zingo-mobile/pull/1969).
- [Merged revision `5375bfd1e5130066f301b40b0534237e706adf02`](https://github.com/zingolabs/zingo-mobile/commit/5375bfd1e5130066f301b40b0534237e706adf02).
- [Official Zingo releases](https://github.com/zingolabs/zingo-mobile/releases).
- [`zingo-3.1.1-326` release notes](https://github.com/zingolabs/zingo-mobile/releases/tag/zingo-3.1.1-326), published 2026-12-16.
- [`zingo-3.1.1-326` release commit `93070bec37b4efd0eb5fed02a740b015917a5fcc`](https://github.com/zingolabs/zingo-mobile/commit/93070bec37b4efd0eb5fed02a740b015917a5fcc).
- Commit-pinned application sources:
  - [`app/context/contextSwapService.tsx`](https://github.com/zingolabs/zingo-mobile/blob/5375bfd1e5130066f301b40b0534237e706adf02/app/context/contextSwapService.tsx).
  - [`app/swap/SwapService.ts`](https://github.com/zingolabs/zingo-mobile/blob/5375bfd1e5130066f301b40b0534237e706adf02/app/swap/SwapService.ts).
  - [`app/walletBackend/utils/walletUtils.ts`](https://github.com/zingolabs/zingo-mobile/blob/5375bfd1e5130066f301b40b0534237e706adf02/app/walletBackend/utils/walletUtils.ts).
  - [`app/swap/shieldedPurchase.ts`](https://github.com/zingolabs/zingo-mobile/blob/5375bfd1e5130066f301b40b0534237e706adf02/app/swap/shieldedPurchase.ts).
  - [`__tests__/swap/commitRoute.test.ts`](https://github.com/zingolabs/zingo-mobile/blob/5375bfd1e5130066f301b40b0534237e706adf02/__tests__/swap/commitRoute.test.ts).
  - [`screens/Swap/components/RoutesSheet.tsx`](https://github.com/zingolabs/zingo-mobile/blob/5375bfd1e5130066f301b40b0534237e706adf02/screens/Swap/components/RoutesSheet.tsx).
  - [`screens/SwapResult/SwapResult.tsx`](https://github.com/zingolabs/zingo-mobile/blob/5375bfd1e5130066f301b40b0534237e706adf02/screens/SwapResult/SwapResult.tsx).
  - [3.1.1 tag-pinned `app/swap/SwapService.ts`](https://github.com/zingolabs/zingo-mobile/blob/93070bec37b4efd0eb5fed02a740b015917a5fcc/app/swap/SwapService.ts).
  - [3.1.1 tag-pinned `app/swap/shieldedPurchase.ts`](https://github.com/zingolabs/zingo-mobile/blob/93070bec37b4efd0eb5fed02a740b015917a5fcc/app/swap/shieldedPurchase.ts).
- [zingolib](https://github.com/zingolabs/zingolib), [zaino](https://github.com/zingolabs/zaino), and [zingod](https://github.com/zingolabs/zingod).

### ZODL

- [Article 26: Swapping into ZEC](https://support.zodl.com/article/26-swapping-into-zec), updated 2026-09-06.
- [Article 36: Shielding transparent ZEC](https://support.zodl.com/article/36-shielding-transparent-zec), updated 2026-10-19.
- [Mutable `AccountDataSource.kt` on `main`](https://github.com/zodl-inc/zodl-android/blob/main/ui-lib/src/main/java/co/electriccoin/zcash/ui/common/datasource/AccountDataSource.kt), inspected 2026-12-28.
- [Mutable `RequestSwapQuoteUseCase.kt` on `main`](https://github.com/zodl-inc/zodl-android/blob/main/ui-lib/src/main/java/co/electriccoin/zcash/ui/common/usecase/RequestSwapQuoteUseCase.kt), inspected 2026-12-28.
- [Historical pinned `AccountDataSource.kt`](https://github.com/zodl-inc/zodl-android/blob/99bd8b324b8e8ae33b296a99def165023fded6c0/ui-lib/src/main/java/co/electriccoin/zcash/ui/common/datasource/AccountDataSource.kt), evidence of that older source state only.

### Near-One and Vizor primary sources

- Near-One `btc-bridge` at commit [`4711c2f1d035a208464b9729bb24e45ed9ab7831`](https://github.com/near-one/btc-bridge/commit/4711c2f1d035a208464b9729bb24e45ed9ab7831):
  - [`contracts/satoshi-bridge/src/zcash_utils/orchard_policy.rs`, L11-L15](https://github.com/near-one/btc-bridge/blob/4711c2f1d035a208464b9729bb24e45ed9ab7831/contracts/satoshi-bridge/src/zcash_utils/orchard_policy.rs#L11-L15), [L37-L81](https://github.com/near-one/btc-bridge/blob/4711c2f1d035a208464b9729bb24e45ed9ab7831/contracts/satoshi-bridge/src/zcash_utils/orchard_policy.rs#L37-L81), and [L83-L120](https://github.com/near-one/btc-bridge/blob/4711c2f1d035a208464b9729bb24e45ed9ab7831/contracts/satoshi-bridge/src/zcash_utils/orchard_policy.rs#L83-L120).
  - [`contracts/satoshi-bridge/src/zcash_utils/psbt_wrapper.rs`, L75-L79](https://github.com/near-one/btc-bridge/blob/4711c2f1d035a208464b9729bb24e45ed9ab7831/contracts/satoshi-bridge/src/zcash_utils/psbt_wrapper.rs#L75-L79), [L92-L103](https://github.com/near-one/btc-bridge/blob/4711c2f1d035a208464b9729bb24e45ed9ab7831/contracts/satoshi-bridge/src/zcash_utils/psbt_wrapper.rs#L92-L103), [L128-L132](https://github.com/near-one/btc-bridge/blob/4711c2f1d035a208464b9729bb24e45ed9ab7831/contracts/satoshi-bridge/src/zcash_utils/psbt_wrapper.rs#L128-L132), and [L162-L164](https://github.com/near-one/btc-bridge/blob/4711c2f1d035a208464b9729bb24e45ed9ab7831/contracts/satoshi-bridge/src/zcash_utils/psbt_wrapper.rs#L162-L164).
  - [`contracts/satoshi-bridge/src/zcash_utils/contract_methods.rs`, L120-L131](https://github.com/near-one/btc-bridge/blob/4711c2f1d035a208464b9729bb24e45ed9ab7831/contracts/satoshi-bridge/src/zcash_utils/contract_methods.rs#L120-L131), [L140-L161](https://github.com/near-one/btc-bridge/blob/4711c2f1d035a208464b9729bb24e45ed9ab7831/contracts/satoshi-bridge/src/zcash_utils/contract_methods.rs#L140-L161), and [L205-L208](https://github.com/near-one/btc-bridge/blob/4711c2f1d035a208464b9729bb24e45ed9ab7831/contracts/satoshi-bridge/src/zcash_utils/contract_methods.rs#L205-L208).
- Vizor at commit [`c4724921633f784a6086babc045b03a83a8d8d75`](https://github.com/chainapsis/vizor-wallet/commit/c4724921633f784a6086babc045b03a83a8d8d75):
  - [`lib/src/features/swap/providers/swap_zec_staging_address_service.dart`, L186-L205](https://github.com/chainapsis/vizor-wallet/blob/c4724921633f784a6086babc045b03a83a8d8d75/lib/src/features/swap/providers/swap_zec_staging_address_service.dart#L186-L205).

### Secondary analysis

- [L2BEAT: Zcash and NEAR Intents](https://l2beat.com/privacy/projects/zcash-near-intents), used only for the bounded Vizor and ZODL-row statements above.

### Public 0xramp repository

- [`docs/SPEC.md`](../SPEC.md).
- [`docs/DESIGN.md`](../DESIGN.md).
- [`docs/partner-guide.md`](../partner-guide.md).
- [PSP-v1 conformance fixtures](../../fixtures/psp-v1/).
- [Protocol source](../../src/protocol/).
- [Origin allowlist](../../src/bridge/origin.ts).
- [`CONTRIBUTING.md`](../../CONTRIBUTING.md).
- [Public SDK README](../../README.md).
