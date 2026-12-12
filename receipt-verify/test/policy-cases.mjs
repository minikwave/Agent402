import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

function fixtureText(name) {
  return readFileSync(new URL(`./fixtures/post-capture-v1/${name}`, import.meta.url), "utf8").replaceAll("\r\n", "\n");
}

const source = fixtureText("cases.json");
assert.equal(createHash("sha256").update(source).digest("hex"), "042d9fc800b43ce4a8d6643bac6eeb6535d6ecd3ac7b5e481af36423481ea82e");
const corpus = JSON.parse(source);
export const cases = corpus.cases;
assert.equal(corpus.currency, "USD");
assert.equal(cases.length, 16);

const overrides = JSON.parse(fixtureText("policy-overrides.json"));
export const policies = ["receipt-or-payment", "receipt-only"];
assert.deepEqual(Object.keys(overrides).sort(), [...policies].sort());

export function expectedFor(policy, vector) {
  return overrides[policy][vector.id] ?? vector.expected;
}

// Only normalized, authenticated evidence for the same capture and currency enters this adapter.
export function evidenceFor(policy, input) {
  switch (policy) {
    case "receipt-or-payment": return input;
    case "receipt-only": {
      const { payment, ...receiptEvidence } = input;
      return receiptEvidence;
    }
    default: throw new RangeError(`Unknown evidence policy: ${policy}`);
  }
}
