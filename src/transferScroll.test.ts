// Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { scrollToShow } from "./transferScroll.ts";

const view = { top: 100, bottom: 700 };
const spot = (top: number) => ({ top, bottom: top + 50 });

test("doesn't scroll when every spot already shows", () => {
  assert.equal(scrollToShow([spot(100), spot(650)], view), 0);
});

test("centres spots that fit on screen", () => {
  assert.equal(scrollToShow([spot(900), spot(1000)], view), 975 - 400);
  assert.equal(scrollToShow([spot(-200)], view), -175 - 400);
});

test("goes where the most show when they don't all fit", () => {
  assert.equal(scrollToShow([spot(200), spot(2000), spot(2100), spot(2200)], view), 1900);
});
