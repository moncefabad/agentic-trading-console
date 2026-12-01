// Added by Moncef Abad, 2026: axis tick rules.
import { test } from "node:test";
import assert from "node:assert/strict";
import { niceStep, dayTicks, valueAxis, priceAxisValues } from "../../simulator/static/js/axes.js";

test("nice steps", () => {
  assert.equal(niceStep(100), 100);
  assert.equal(niceStep(24), 25);
  assert.equal(niceStep(8.5), 10);
  assert.equal(niceStep(1250), 2000);
});

test("day ticks start at day 1 and end on N", () => {
  assert.deepEqual(dayTicks(500), [1, 100, 200, 300, 400, 500]);
  assert.deepEqual(dayTicks(100), [1, 20, 40, 60, 80, 100]);
  assert.deepEqual(dayTicks(1000), [1, 200, 400, 600, 800, 1000]);
  assert.deepEqual(dayTicks(500, 2), [1, 250, 500]);
  assert.deepEqual(dayTicks(150), [1, 50, 100, 150]);
});

test("price axis for seed 1234 covers prices and cap with clean steps", () => {
  const { range, ticks } = valueAxis(priceAxisValues([86.2, 137.4, 120], 100));
  assert.deepEqual(range, [80, 140]);
  assert.deepEqual(ticks, [80, 90, 100, 110, 120, 130, 140]);
});

test("a cap far above every price is left out of the range", () => {
  assert.deepEqual(priceAxisValues([90, 110], 10000), [90, 110]);
  assert.deepEqual(priceAxisValues([90, 110], 130), [90, 110, 130]);
});
