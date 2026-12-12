# Two evidence policies for USD post-capture checks

Agent402's public `verifyReport()` checks a signed spend report and signed per-call receipts. This comparison asks which receipt and amount claims a consumer could confirm after a fixed-price capture. The inputs assume authentic evidence for the same capture, currency and operation. Authentication and transaction binding are prerequisites for using a supplementary payment record.

| Policy | Where the amount can come from |
| --- | --- |
| `receipt-or-payment` (published v1 behavior) | First non-null value in receipt amount, captured amount alias, then supplementary payment amount |
| `receipt-only` | First non-null value in receipt amount or its captured amount alias |

Both policies require the receipt itself. Both report every missing or mismatched check, treat zero as an amount, and compare canonical integer strings in minor units. A present conflicting amount wins precedence and fails the amount check. The supplementary record can fill a missing amount but can never replace a missing receipt.

The original [MIT corpus and TypeScript reference](https://github.com/minikwave/verification-core/tree/2bc880c1feae36251ec0bbb0944deacb3839e2c9/conformance/post-capture-v1) are copied verbatim in this directory with their license. `cases.json` supplies the 16 input vectors and default expected results. `policy-overrides.json` lists the two expected results changed by restricting the amount source. These expectations are independent of the reference calculation. The test runs the original `verifyCapture()` on the evidence admitted by each policy.

## Reproduce

Use the Node version in the repository's `.nvmrc` (24.24.0 at the tested revision). Run both commands from the repository root:

```sh
node receipt-verify/test/test-policies.mjs
node receipt-verify/test.js
```

The first command checks 32 decisions and their failed checks. The second signs 16 one-row reports using the package's existing test keys and builders, verifies each using the package's actual verifier, and compares each native result to both policies. Both commands exit nonzero on a regression in the asserted outcomes. The policy step and the native step run in the offline receipt PR workflow.

| Policy | Reference matches | Allow / hold | Native decision agrees | Decision and failed checks agree |
| --- | ---: | ---: | ---: | ---: |
| `receipt-or-payment` | 16/16 | 6 / 10 | 15/16 | 14/16 |
| `receipt-only` | 16/16 | 5 / 11 | 16/16 | 14/16 |

| Case | Receipt or payment | Receipt only | Agent402 |
| --- | --- | --- | --- |
| `payment-fallback` (receipt has no amount) | Allow | Hold for amount | Unproven, `amount_not_named` |
| `payment-alone` (no receipt) | Hold for receipt | Hold for amount and receipt | Unproven, `no_receipt` |
| `receipt-absent` (neither record exists) | Hold for amount and receipt | Hold for amount and receipt | Unproven, `no_receipt` |

The adapter puts booked USD in the report row and signed decimal USD in the call receipt. It resolves the receipt alias before signing. It never inserts the supplementary payment amount into a signed receipt. In the output, `proven` confirms the report, `unproven` means a valid report lacks evidence, and `invalid` includes a row amount that differs from its receipt. The two large-value rows produce the expected decisions. In both, the booked USD number fails to preserve the original cent amount, as shown by `bookedCentsPreserved=false`.
