import { test } from "node:test";
import assert from "node:assert/strict";
import { customSettings } from "./settings.mjs";
import { parseInput, INTERVAL } from "./rehearse.mjs";
import { DEMO_DEFAULT } from "./api-replay.mjs";

test("custom mode defaults to 10% below the open of the last completed 24 hours", () => {
  const now = 1797000123;
  const q = customSettings({}, now);
  const input = parseInput({ ...q, mint: DEMO_DEFAULT.mint }, now);
  assert.equal(input.entry, null);
  assert.equal(input.stop, null);
  assert.equal(input.stopPct, 10);
  assert.equal(input.hours, 24);
  assert.equal(input.start + 86400, now - now % INTERVAL);
});

test("custom mode preserves explicit prices or a percentage, without adding a competing stop", () => {
  const price = customSettings({ entry: "5", stop: "4" });
  assert.equal(price.entry, "5");
  assert.equal(price.stop, "4");
  assert.equal(price.stopPct, undefined);
  assert.equal(customSettings({ stopPct: "3" }).stopPct, "3");
});
