import assert from "node:assert/strict";
import * as reference from "./fixtures/post-capture-v1/reference.mts";
import { suites, policies, expectedFor } from "./policy-cases.mjs";
import { inspect, makeReport, probe } from "./signed-probe.mjs";

const sequence = v => v.attempts ?? [v];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const rows = [];
for (const policy of policies) {
  for (const suite of suites) {
    const stats = { policy, profile: suite.profile, cases: suite.cases.length,
      gates: 0, exact: 0, attempts: 0, nativeProven: 0, policyAllows: 0, provenButHeld: 0, unprovenButAllowed: 0 };
    const differences = [];
    for (const vector of suite.cases) {
      const expected = expectedFor(policy, vector);
      const policyResult = probe(vector.input, policy, reference);
      assert.deepEqual(policyResult, expected, policy + "/" + vector.id);
      const native = probe(vector.input, policy);
      const observed = sequence(native);
      assert.equal(observed.length, sequence(expected).length);
      const steps = sequence(expected).map((decision, i) => {
        const actual = observed[i];
        stats.attempts++;
        stats.nativeProven += Number(actual.mayContinue);
        stats.policyAllows += Number(decision.mayContinue);
        stats.provenButHeld += Number(actual.mayContinue && !decision.mayContinue);
        stats.unprovenButAllowed += Number(!actual.mayContinue && decision.mayContinue);
        return { gate: actual.mayContinue === decision.mayContinue,
          checks: same(actual.failedChecks, decision.failedChecks), use: actual.use === decision.use };
      });
      const gates = steps.every(s => s.gate);
      const exact = steps.every(s => s.gate && s.checks && s.use);
      stats.gates += Number(gates);
      stats.exact += Number(exact);
      if (!exact) differences.push({ id: vector.id, steps });
    }
    rows.push({ ...stats, differences });
    console.log("SIGNED", JSON.stringify(stats));
  }
}

// Keep the native boundary observable, including missing cross-request use labels.
assert.deepEqual(rows.map(r => [r.gates, r.exact, r.attempts, r.provenButHeld, r.unprovenButAllowed]), [
  [15, 14, 16, 0, 1], [12, 6, 16, 3, 1], [3, 0, 43, 18, 2],
  [16, 14, 16, 0, 0], [13, 7, 16, 3, 0], [4, 0, 43, 17, 0],
]);
for (const row of rows) {
  const ids = row.differences.filter(d => d.steps.some(s => !s.gate)).map(d => d.id);
  console.log("GATE_DIFFERENCES", row.policy, row.profile, ids.join(",") || "-");
}
const retry = suites[2].cases.find(c => c.id === "another-operation").input;
assert.deepEqual(probe(retry, "receipt-only").attempts.map(a => a.mayContinue), [true, true, true]);
assert.deepEqual(probe(retry, "receipt-only", reference).attempts.map(a => a.use), ["first-use", "rejected", "retry"]);

// A changed summary-bound record or call cannot enter the comparison.
const bound = suites[1].cases[0].input;
const altered = makeReport(bound);
altered.report.fixturePayment.amountMinor = "999";
assert.throws(() => inspect(altered), /invalid signed fixture/);
const changed = makeReport(suites[0].cases[0].input);
changed.report.rows[0].receipt = null;
assert.throws(() => inspect(changed), /invalid signed fixture/);
assert.equal(probe(suites[0].cases.find(c=>c.id==="payment-fallback").input, "receipt-or-payment").mayContinue, false);
console.log("PROFILE PASS 52 cases per policy, modified payment and removed receipt blocked");
