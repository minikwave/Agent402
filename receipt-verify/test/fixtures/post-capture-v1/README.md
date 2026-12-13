# A signed spend report and a capture policy answer different questions

Run these offline tests from the repository root with Node 24.24.0. They use
synthetic Ed25519 keys in memory. No credentials or dependencies are needed.

```sh
node receipt-verify/test.js
node receipt-verify/test/test-policies.mjs
```

The first command includes the original 16 cases using the package's existing
test helpers. The second runs 52 cases for each policy, including 43 individual
presentations across 20 retry sequences. Both commands use the package's
unchanged verifyReport function. The second prints the first-class results and
the IDs of cases with different gate decisions by profile.

## Read the comparison

| Profile | Cases | Receipt only gate / exact | Receipt or payment gate / exact |
| --- | ---: | ---: | ---: |
| Original | 16 | 16 / 14 | 15 / 14 |
| Transaction and currency | 16 | 13 / 7 | 12 / 6 |
| Evidence reuse | 20 | 4 / 0 | 3 / 0 |
| Total | 52 | 33 / 21 | 30 / 20 |

Gate agreement compares the native proven flag to the policy's mayContinue at
every step. Exact agreement also requires the same failed checks and use labels.
Native findings describe an individual spend report. They do not classify
cross-request retries, so zero sequences have exact parity. The comparison
counts cases, not payments, and is specific to this synthetic mapping.

- payment-fallback has a receipt without an amount. The native report is
  unproven. A separate, authenticated payment can supply the missing amount
  only under receipt-or-payment. Both policies require the receipt itself.
- extra-payment-wrong-currency has a matching USD call receipt. Native
  verification does not examine the additional payment. Both policies reject it.
- another-operation presents an otherwise valid receipt across three independent
  reports. Each is proven separately. The policy ledger grants first use,
  refuses the new operation, then recognizes a retry of the original operation.
  Native duplicate rows within a single report are covered by test.js.

## Mapping and limitations

The signed call maps the receipt's transaction ID to settlement and the signed
row uses the expected transaction ID. The native amount is a USD decimal.
Original cases assume USD. A missing or non-USD currency in a bound receipt
leaves priceUsd unnamed. That translation cannot demonstrate native currency
support. The report's numeric USD loses exact cents on both large examples.
The report date is a constant test clock. The freshness clock is separate.

The optional comparison signs exact minor-unit strings, currency, evidence ID
and time as extra test fields. The receipt data is covered by the call signature.
The synthetic payment is covered by the report summary with the same test signer.
This is a synthetic trust assumption. There is no external payment provider.
Unexpected signature or structural failures abort the adapter. The reference
scores these authenticated fields independently. It never replaces the report
verdict. The in-memory ledger lasts one fixture document.

## Use the external harness

From this checkout, replace KIT with the absolute path to a trusted checkout
of [verification-core](https://github.com/minikwave/verification-core/tree/9e35c0138b2563a9d631045fd99bc1df5496978b).
Use fresh output directories each time. The adapter reads one fixture document
on stdin and writes only the decision. Never use live inputs.

```sh
python3 -I -B KIT/examples/check_adapter.py --output native -- node receipt-verify/test/adapter.mjs --native
python3 -I -B KIT/examples/check_adapter.py --output layered -- node receipt-verify/test/adapter.mjs --with-policy
```

The native run exits 1 with the expected diagnostic differences. The layered
run exits 0 for both sets of 52. It imports the pinned TypeScript reference,
so this is a reference integration, not independent third-party conformance.
Neither command changes production behavior. The four JSON files and
reference.mts in this directory come from the pinned MIT revision above.
The license travels with the fixtures.
