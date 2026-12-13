import { cases, policies, expectedFor } from "./policy-cases.mjs";

function dollars(minorUnits) {
  const cents = BigInt(minorUnits);
  return `${cents / 100n}.${String(cents % 100n).padStart(2, "0")}`;
}

function checksFor(findings) {
  return findings.map(({ reason, fields }) => {
    if (reason === "no_receipt") return "receipt";
    if (reason === "amount_not_named") return "amount";
    if (reason === "row_differs" && fields?.length === 1 && fields[0] === "priceUsd") return "amount";
    throw new Error(`Unexpected report finding: ${JSON.stringify({ reason, fields })}`);
  }).sort();
}

export function testPostCaptureReports({ call, bare, answerOf, check, at, ok }) {
  for (const vector of cases) {
    const { id, input } = vector;
    const bookedUsd = Number(dollars(input.expectedAmountMinor));
    const signedCents = input.receipt?.amountMinor ?? input.receipt?.capturedAmountMinor;
    const row = call(1, at, bookedUsd, { priceUsd: signedCents == null ? null : dollars(signedCents) });
    const report = answerOf([input.receipt == null ? bare(row) : row]);
    const result = check(report);
    const findings = [...result.problems, ...result.unproven];
    const failedChecks = checksFor(findings);
    const reasons = findings.map(f => f.fields ? `${f.reason}.${f.fields.join(".")}` : f.reason);
    const state = result.proven ? "proven" : result.valid ? "unproven" : "invalid";
    const bookedCentsPreserved = BigInt(bookedUsd.toFixed(2).replace(".", "")) === BigInt(input.expectedAmountMinor);

    // A missing receipt produces one native finding even when both profile checks fail.
    const strict = expectedFor("receipt-only", vector);
    const nativeChecks = input.receipt == null ? ["receipt"] : strict.failedChecks;
    let wantedState = "proven";
    let wantedReason = "-";
    if (input.receipt == null) {
      wantedState = "unproven";
      wantedReason = "no_receipt";
    } else if (signedCents == null) {
      wantedState = "unproven";
      wantedReason = "amount_not_named";
    } else if (!strict.mayContinue) {
      wantedState = "invalid";
      wantedReason = "row_differs.priceUsd";
    }
    const nativeReason = reasons.join(",") || "-";
    ok(state === wantedState && nativeReason === wantedReason && JSON.stringify(failedChecks) === JSON.stringify(nativeChecks),
      `post-capture ${id} | ${state} | ${nativeReason} | bookedCentsPreserved=${bookedCentsPreserved}`);

    for (const policy of policies) {
      const expected = expectedFor(policy, vector);
      const gateAgrees = result.proven === expected.mayContinue;
      const checksAgree = JSON.stringify(failedChecks) === JSON.stringify(expected.failedChecks);
      console.log(`native ${policy} ${id} | ${state} | ${nativeReason} | gate=${gateAgrees} checks=${checksAgree} bookedCentsPreserved=${bookedCentsPreserved}`);
    }
  }
}
