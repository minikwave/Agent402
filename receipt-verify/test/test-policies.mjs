import assert from "node:assert/strict";
import { verifyCapture } from "./fixtures/post-capture-v1/reference.mts";
import { cases, policies, expectedFor, evidenceFor } from "./policy-cases.mjs";

for (const policy of policies) {
  let allowed = 0;
  for (const vector of cases) {
    const actual = verifyCapture(evidenceFor(policy, vector.input));
    assert.deepEqual(actual, expectedFor(policy, vector), `${policy}/${vector.id}`);
    if (actual.mayContinue) allowed++;
    console.log(`profile ${policy} ${vector.id} | ${actual.mayContinue ? "allow" : "hold"} | ${actual.failedChecks.join(",") || "-"}`);
  }
  console.log(`${policy}: ${cases.length}/${cases.length} passed; ${allowed} allow, ${cases.length - allowed} hold`);
}
