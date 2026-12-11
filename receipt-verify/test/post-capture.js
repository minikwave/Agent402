import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";

const fixture = new URL("./fixtures/post-capture-v1/cases.json", import.meta.url);
const fixtureDigest = "042d9fc800b43ce4a8d6643bac6eeb6535d6ecd3ac7b5e481af36423481ea82e";

function dollars(minorUnits) {
  const cents = BigInt(minorUnits);
  return `${cents / 100n}.${String(cents % 100n).padStart(2, "0")}`;
}

// These are the two intentionally different evidence rules. A change to either
// rule should be explicit in review, even if it brings the profiles closer.
const nativeExceptions = {
  "receipt-absent": { mayContinue: false, failedChecks: ["receipt"] },
  "payment-fallback": { mayContinue: false, failedChecks: ["amount"] },
};

function checksFor(findings) {
  return findings.map(({ reason, fields }) => {
    if (reason === "no_receipt") return "receipt";
    if (reason === "amount_not_named") return "amount";
    if (reason === "row_differs" && fields?.length === 1 && fields[0] === "priceUsd") return "amount";
    throw new Error(`Unexpected report finding: ${JSON.stringify({ reason, fields })}`);
  }).sort();
}

export function testPostCaptureReports({ call, bare, answerOf, check, at, ok }) {
  // Git may check text files out with CRLF. Verify the upstream LF content.
  const source = readFileSync(fixture, "utf8").replaceAll("\r\n", "\n");
  assert.equal(createHash("sha256").update(source).digest("hex"), fixtureDigest);
  const corpus = JSON.parse(source);
  assert.equal(corpus.currency, "USD");
  assert.equal(corpus.cases.length, 16);
  for (const { id, input, expected } of corpus.cases) {
    const bookedUsd = Number(dollars(input.expectedAmountMinor));
    const signedCents = input.receipt?.amountMinor ?? input.receipt?.capturedAmountMinor;
    const signedUsd = signedCents == null ? null : dollars(signedCents);
    const row = call(1, at, bookedUsd, { priceUsd: signedUsd });
    const report = answerOf([input.receipt == null ? bare(row) : row]);
    const result = check(report);
    const findings = [...result.problems, ...result.unproven];
    const actual = { mayContinue: result.proven, failedChecks: checksFor(findings) };
    const wanted = nativeExceptions[id] ?? expected;
    const actualState = result.proven ? "proven" : result.valid ? "unproven" : "invalid";
    let wantedState = "proven";
    if (!wanted.mayContinue) wantedState = signedCents == null ? "unproven" : "invalid";
    const gateAgrees = actual.mayContinue === expected.mayContinue;
    const checksAgree = JSON.stringify(actual.failedChecks) === JSON.stringify(expected.failedChecks);
    const bookedCentsPreserved = BigInt(bookedUsd.toFixed(2).replace(".", "")) === BigInt(input.expectedAmountMinor);
    const reasons = findings.map(f => f.fields ? `${f.reason}.${f.fields.join(".")}` : f.reason);
    ok(actualState === wantedState && actual.mayContinue === wanted.mayContinue
      && JSON.stringify(actual.failedChecks) === JSON.stringify(wanted.failedChecks),
      `post-capture ${id} | ${actualState} | ${reasons.join(",") || "-"} | gate=${gateAgrees} checks=${checksAgree} bookedCentsPreserved=${bookedCentsPreserved}`);
  }
}
