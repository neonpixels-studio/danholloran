import { readFileSync, writeFileSync } from "node:fs";
import { PLATFORMS } from "./config.mjs";

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// Throws rather than defaulting to empty: an unreadable ledger treated as "never
// posted" would announce the whole archive again.
export function parseLedger(json) {
  const ledger = JSON.parse(json);
  const missing = PLATFORMS.filter(
    (platform) => !isPlainObject(ledger?.[platform]),
  );
  if (missing.length > 0) {
    throw new Error(`The posted ledger has no entries for: ${missing}`);
  }
  return ledger;
}

export function serializeLedger(ledger) {
  return `${JSON.stringify(ledger, null, 2)}\n`;
}

export function readLedger(path) {
  return parseLedger(readFileSync(path, "utf8"));
}

export function writeLedger(path, ledger) {
  writeFileSync(path, serializeLedger(ledger));
}

// Union of both ledgers. On a conflict `saved` wins, because it is already on
// the state branch.
export function mergeLedgers(saved, local) {
  const entries = PLATFORMS.map((platform) => [
    platform,
    { ...local[platform], ...saved[platform] },
  ]);
  return Object.fromEntries(entries);
}

export function recordPosted(ledger, platform, slug, entry) {
  return { ...ledger, [platform]: { ...ledger[platform], [slug]: entry } };
}
