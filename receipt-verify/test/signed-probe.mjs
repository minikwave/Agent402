// Synthetic fixtures only. No keys, network or settlement outside this process.
import { generateKeyPairSync, sign } from "node:crypto";
import { RECEIPT_TYP, pinKeys, requestDigest, responseDigest, verifyReceipt, verifyReport } from "../index.js";

const { publicKey, privateKey } = generateKeyPairSync("ed25519");
const kid = "fixture";
const keys = pinKeys({ keys: [{ kid, ...publicKey.export({ format: "jwk" }) }] });
const wallet = "0xaaaa00000000000000000000000000000000000a";
const day = "2026-11-20";
const at = day + "T10:00:00.000Z";
const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");
function signed(record) {
  const input = encode({ alg: "EdDSA", kid, typ: RECEIPT_TYP }) + "." + encode(record);
  return input + "." + sign(null, Buffer.from(input), privateKey).toString("base64url");
}

function usd(value) {
  if (typeof value !== "string" || !/^(0|[1-9][0-9]*)$/.test(value)) throw Error("fixture amount");
  const n = BigInt(value);
  return String(n / 100n) + "." + String(n % 100n).padStart(2, "0");
}

// One independent spend report per attempt. Native report deduplication has
// a different scope from retry handling across multiple presentations.
export function makeReport(capture) {
  const { receipt, payment, expectedAmountMinor, expectedTransactionId } = capture;
  const bound = Object.hasOwn(capture, "expectedTransactionId") ||
    [receipt, payment].some(r => r && ["transactionId", "currency", "evidenceId", "issuedAtMs"].some(k => Object.hasOwn(r, k)));
  const cents = receipt?.amountMinor ?? receipt?.capturedAmountMinor;
  // Never relabel foreign or unknown bound currency as USD. This translation
  // can yield amount_not_named. It does not add a native currency check.
  const priceUsd = cents == null || (bound && receipt?.currency !== "USD") ? null : usd(cents);
  const settlement = bound ? expectedTransactionId ?? null : "synthetic";
  const entry = {
    v: 1, iss: "https://seller.example", id: receipt?.evidenceId ?? "fixture-call", iat: at,
    method: "POST", path: "/api/hash", slug: "hash", rail: "x402", network: "eip155:8453",
    priceUsd, payer: wallet, replay: false, settlement: bound ? receipt?.transactionId ?? null : settlement,
    requestSha256: requestDigest("POST", "/api/hash", { text: "synthetic" }),
    responseSha256: responseDigest("{}"),
    // Extra signed fixture data is consumed only by the optional policy layer.
    fixtureReceipt: receipt,
  };
  const booked = Number(usd(expectedAmountMinor));
  if (!Number.isFinite(booked)) throw Error("fixture range");
  const row = {
    at, slug: entry.slug, route: "POST /api/hash", priceUsd: booked, quotedUsd: null,
    rail: entry.rail, network: "base", settlement, requestSha256: entry.requestSha256,
    responseSha256: entry.responseSha256, receiptId: receipt ? entry.id : null,
    receipt: receipt ? signed(entry) : null,
  };
  const report = {
    document: "agent402-audit-report", version: 1, wallet, window: { from: day, to: day },
    totals: { calls: 1, paidUsd: booked }, page: { after: null }, rows: [row],
    byDay: [{ day, calls: 1, usd: booked }], byTool: [{ slug: entry.slug, calls: 1, usd: booked }],
    refunds: { count: 0 }, fixturePayment: payment == null ? undefined : { ...payment },
  };
  const summaryReceipt = signed({ v: 1, iss: entry.iss, iat: at, id: "fixture-summary",
    rail: "audit-summary", slug: "audit-report", payer: wallet,
    responseSha256: responseDigest(JSON.stringify(report)) });
  return { report, summaryReceipt };
}

// Expose only findings the public verifier actually returned. No retry labels
// are inferred from successful signatures or from previous independent reports.
export function inspect(answer) {
  const result = verifyReport(answer, { keys });
  const failed = new Set();
  for (const finding of [...result.problems, ...result.unproven]) {
    if (finding.reason === "no_receipt") failed.add("receipt");
    else if (finding.reason === "amount_not_named") failed.add("amount");
    else if (finding.reason === "row_differs") {
      for (const field of finding.fields) {
        if (field === "priceUsd") failed.add("amount");
        else if (field === "settlement") failed.add("transactionId");
        else throw Error("unexpected row mismatch");
      }
    } else throw Error("invalid signed fixture");
  }
  const receipt = answer.report.rows[0].receipt;
  const verified = receipt == null ? null : verifyReceipt(receipt, { keys });
  if (verified && !verified.valid) throw Error("invalid receipt");
  return {
    native: { mayContinue: result.proven, failedChecks: [...failed].sort() },
    receipt: verified?.record.fixtureReceipt,
    payment: answer.report.fixturePayment,
  };
}

export function probe(input, policy, layer) {
  const ledger = layer?.createCaptureLedger();
  function one(capture, attempt) {
    const { native, receipt, payment } = inspect(makeReport(capture));
    if (!layer) return native;
    const normalized = { expectedAmountMinor: capture.expectedAmountMinor, receipt, payment };
    if (Object.hasOwn(capture, "expectedTransactionId")) normalized.expectedTransactionId = capture.expectedTransactionId;
    const context = attempt && { operationId: attempt.operationId, nowMs: attempt.nowMs, maxAgeMs: attempt.maxAgeMs, ledger };
    // Score authenticated synthetic fields via the pinned reference separately.
    // This does not grant permission to override a real report's verdict.
    return layer.verifyCapture(normalized, policy, "USD", context);
  }
  return Array.isArray(input.attempts)
    ? { attempts: input.attempts.map(attempt => one(attempt.capture, attempt)) }
    : one(input);
}
