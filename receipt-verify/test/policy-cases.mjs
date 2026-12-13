import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

function fixtureText(name) {
  return readFileSync(new URL(`./fixtures/post-capture-v1/${name}`, import.meta.url), "utf8").replaceAll("\r\n", "\n");
}

const digests = {
  "cases.json": "042d9fc800b43ce4a8d6643bac6eeb6535d6ecd3ac7b5e481af36423481ea82e",
  "binding-cases.json": "9b2182eae52a900a2595e8146a14fdf33634d9314c0ae0f80e9c2ad9571e9e6c",
  "reuse-cases.json": "85350717858aba7b3ed01ec046adcf01d3b812797e8eb2fe7fc2ae872226fda5",
  "policy-overrides.json": "6e23751c0e47ceb113b9c30ae3f711e71851b92a22a481929853409e738a5e42"
};

function load(name) {
  const text = fixtureText(name);
  assert.equal(createHash("sha256").update(text).digest("hex"), digests[name], name);
  return JSON.parse(text);
}

export const suites = ["cases.json", "binding-cases.json", "reuse-cases.json"].map(load);
export const cases = suites[0].cases;
assert.deepEqual(suites.map(s => s.cases.length), [16, 16, 20]);
assert.ok(suites.every(s => s.currency === "USD"));
assert.equal(new Set(suites.flatMap(s => s.cases.map(c => c.id))).size, 52);
const overrides = load("policy-overrides.json");
export const policies = ["receipt-or-payment", "receipt-only"];
assert.deepEqual(Object.keys(overrides).sort(), [...policies].sort());

export function expectedFor(policy, vector) {
  return overrides[policy][vector.id] ?? vector.expected;
}
