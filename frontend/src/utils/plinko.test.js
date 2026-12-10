import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_MULTIPLIERS,
  RISK_LEVELS,
  SUPPORTED_ROWS,
  adjustBetValue,
  computeBallColumnSteps,
  formatMultiplier,
  generatePreviewPath,
  getBucketTier,
  getMultipliers
} from "./plinko.js";

test("all default multipliers match row counts and symmetry", () => {
  for (const risk of RISK_LEVELS) {
    for (const rows of SUPPORTED_ROWS) {
      const list = getMultipliers(DEFAULT_MULTIPLIERS, risk, rows);
      assert.equal(list.length, rows + 1);
      for (let i = 0; i <= rows / 2; i++) {
        assert.equal(list[i], list[rows - i]);
      }
    }
  }
});

test("formatMultiplier formats integers and decimals cleanly", () => {
  assert.equal(formatMultiplier(1000), "1000x");
  assert.equal(formatMultiplier(1.5), "1.5x");
  assert.equal(formatMultiplier(1), "1x");
  assert.equal(formatMultiplier(0.2), "0.2x");
});

test("getBucketTier maps multipliers to expected tiers", () => {
  assert.equal(getBucketTier(100), "jackpot");
  assert.equal(getBucketTier(8.1), "high");
  assert.equal(getBucketTier(1.5), "win");
  assert.equal(getBucketTier(1), "push");
  assert.equal(getBucketTier(0.3), "low");
});

test("adjustBetValue clamps between min, max, and balance", () => {
  assert.equal(adjustBetValue(100, 0.5, { max: 1000000, balance: 500 }), 50);
  assert.equal(adjustBetValue(400, 2, { max: 1000000, balance: 500 }), 500);
  assert.equal(adjustBetValue(1, 0.5, { min: 1, max: 1000000, balance: 500 }), 1);
});

test("computeBallColumnSteps aligns final column with bucket coordinate", () => {
  const { columns, slotIndex } = computeBallColumnSteps(["L", "R", "R", "L", "R", "R", "L", "R"]);
  assert.equal(columns.length, 9);
  assert.equal(columns[0], 0);
  assert.equal(slotIndex, 5);
  assert.equal(columns[8], 5 - 8 / 2);
});

test("generatePreviewPath produces valid path and slotIndex", () => {
  const { path, slotIndex } = generatePreviewPath(12);
  assert.equal(path.length, 12);
  assert.equal(path.filter((step) => step === "R").length, slotIndex);
});
