import { test } from "node:test";
import assert from "node:assert/strict";
import { toLocalInput, fromLocalInput } from "./time.mjs";

test("form date helpers never throw on bad input", () => {
  assert.equal(toLocalInput(1795176000), "2026-11-20T12:00");
  assert.equal(toLocalInput("1795176000"), "2026-11-20T12:00");
  for (const bad of ["abc", NaN, "1e999", undefined, null, ""]) assert.equal(toLocalInput(bad), "", String(bad));
  assert.equal(fromLocalInput("2026-11-20T12:00"), "1795176000");
  assert.equal(fromLocalInput(""), "");
  assert.equal(fromLocalInput("nope"), "");
});
