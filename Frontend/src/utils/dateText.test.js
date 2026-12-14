import test from "node:test";
import assert from "node:assert/strict";
import { formatDate, parseTyped } from "./dateText.js";

const ref = new Date(2026, 9, 8);

test("typed dates are read Tally style", () => {
  assert.equal(parseTyped("8", "date", ref), "2026-10-08");
  assert.equal(parseTyped("15-3", "date", ref), "2026-03-15");
  assert.equal(parseTyped("1/4/25", "date", ref), "2025-04-01");
  assert.equal(parseTyped("31.03.2027", "date", ref), "2027-03-31");
  assert.equal(parseTyped("5 Jan 2026", "date", ref), "2026-01-05");
  assert.equal(parseTyped("2026-10-08", "date", ref), "2026-10-08");
  assert.equal(parseTyped("", "date", ref), "");
});

test("impossible dates are rejected", () => {
  assert.equal(parseTyped("31-2-2026", "date", ref), null);
  assert.equal(parseTyped("29-2-2025", "date", ref), null);
  assert.equal(parseTyped("29-2-2028", "date", ref), "2028-02-29");
  assert.equal(parseTyped("hello", "date", ref), null);
});

test("months", () => {
  assert.equal(parseTyped("Mar 2026", "month", ref), "2026-03");
  assert.equal(parseTyped("3-26", "month", ref), "2026-03");
  assert.equal(parseTyped("10-2026", "month", ref), "2026-10");
  assert.equal(parseTyped("2026-04", "month", ref), "2026-04");
  assert.equal(parseTyped("13-2026", "month", ref), null);
});

test("display format", () => {
  assert.equal(formatDate("2026-10-08"), "08 Oct 2026");
  assert.equal(formatDate("2026-04", "month"), "Apr 2026");
  assert.equal(formatDate("2026-10-08T14:30", "datetime-local"), "08 Oct 2026, 14:30");
  assert.equal(formatDate(""), "");
});
