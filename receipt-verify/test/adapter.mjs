// The fixture CLI never accepts a key or a URL. The default is native only.
import { readFileSync } from "node:fs";
import { probe } from "./signed-probe.mjs";

try {
  const mode = process.argv[2] ?? "--native";
  const policy = process.env.VERIFICATION_CORE_CAPTURE_POLICY ?? "receipt-or-payment";
  if (process.argv.length > 3 || !["--native", "--with-policy"].includes(mode) ||
      !["receipt-only", "receipt-or-payment"].includes(policy)) throw Error();
  const input = JSON.parse(readFileSync(0, "utf8"));
  const layer = mode === "--with-policy" ? await import("./fixtures/post-capture-v1/reference.mts") : null;
  process.stdout.write(JSON.stringify(probe(input, policy, layer)) + "\n");
} catch {
  process.stderr.write("Invalid synthetic input, signature or comparison mode\n");
  process.exitCode = 2;
}
