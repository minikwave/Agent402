# USD post-capture cases for spend reports

Run `node receipt-verify/test.js` from the repository root. Each case uses the existing report builders, fresh local Ed25519 keys and the package's public `verifyReport()` function. The output gives the native state and finding, agreement with the profile on the decision and failed checks, and whether the expected cents survive conversion to the report's numeric USD field.

The input file and its MIT license come from [verification-core at 2bc880c](https://github.com/minikwave/verification-core/tree/2bc880c1feae36251ec0bbb0944deacb3839e2c9/conformance/post-capture-v1). The runner checks the LF-normalized SHA-256 of the file before using it.

| Corpus input | Signed spend report fixture |
| --- | --- |
| Expected USD cents | Booked amount in the report row, expressed in USD |
| Receipt | A separately signed call receipt. An absent receipt produces a bare row. |
| Receipt amount or captured amount alias | Decimal USD in the signed receipt, in that order. An absent or null amount with no alias leaves the amount unnamed. The adapter resolves the alias before signing. |
| Supplementary payment record | The report format has no separately attested input for this record. The adapter never copies it into the signed call receipt. |
| May continue | The verifier returned `proven` for the signed report. This is a report-evidence decision after capture. |

On the 16 supplied vectors the decision agrees on 15, and the complete projected result agrees on 14. For `payment-fallback` the profile accepts the supplementary amount. Agent402 returns a valid report with an unproven row and the finding `amount_not_named`. For `receipt-absent` both withhold confirmation. Agent402 reports `no_receipt` and the profile lists both receipt and amount. The test asserts these differences explicitly and checks all native verification states.

Both large-value rows take the expected branch for this particular pair of inputs. The receipt can carry a decimal string, while the report row and the verifier's comparison use JavaScript numbers. In both rows the booked 9007199254740993 cents fail the round trip through numeric USD. The two results establish branch agreement for these examples. They do not establish cent-exact verification at that size.
