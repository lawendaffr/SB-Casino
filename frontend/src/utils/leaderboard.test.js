import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_PAGE_SIZE,
  MAX_REPORT_REASON_LENGTH,
  calculateAverageNet,
  calculateWinRate,
  computeGlobalRank,
  formatCreditsDelta,
  getDeltaClassName,
  getRankTier,
  getUserInitial,
  normalizeLeaderboardResponse,
  normalizePageSize,
  validateReportReason
} from "./leaderboard.js";

test("normalizePageSize clamps invalid values to DEFAULT_PAGE_SIZE", () => {
  assert.equal(normalizePageSize(10), 10);
  assert.equal(normalizePageSize(50), 50);
  assert.equal(normalizePageSize(0), DEFAULT_PAGE_SIZE);
  assert.equal(normalizePageSize(101), DEFAULT_PAGE_SIZE);
  assert.equal(normalizePageSize("abc"), DEFAULT_PAGE_SIZE);
});

test("computeGlobalRank computes 1-based rank across pages", () => {
  assert.equal(computeGlobalRank(0, 20, 0), 1);
  assert.equal(computeGlobalRank(0, 20, 2), 3);
  assert.equal(computeGlobalRank(1, 20, 0), 21);
  assert.equal(computeGlobalRank(2, 10, 4), 25);
  assert.equal(computeGlobalRank(-1, 20, -2), 1);
});

test("getRankTier maps top three ranks to podium tiers", () => {
  assert.equal(getRankTier(1), "gold");
  assert.equal(getRankTier(2), "silver");
  assert.equal(getRankTier(3), "bronze");
  assert.equal(getRankTier(4), "standard");
});

test("formatCreditsDelta formats positive, negative, zero, and missing values", () => {
  assert.equal(formatCreditsDelta(1250), "+1,250");
  assert.equal(formatCreditsDelta(-410), "-410");
  assert.equal(formatCreditsDelta(0), "0");
  assert.equal(formatCreditsDelta(null), "—");
  assert.equal(formatCreditsDelta(undefined), "—");
});

test("getDeltaClassName returns expected semantic classes", () => {
  assert.equal(getDeltaClassName(50), "amount-positive");
  assert.equal(getDeltaClassName(-1), "amount-negative");
  assert.equal(getDeltaClassName(0), "amount-neutral");
  assert.equal(getDeltaClassName("bad"), "amount-neutral");
});

test("calculateAverageNet and calculateWinRate handle edge cases", () => {
  assert.equal(calculateAverageNet(1000, 4), 250);
  assert.equal(calculateAverageNet(-300, 2), -150);
  assert.equal(calculateAverageNet(100, 0), 0);
  assert.equal(calculateWinRate(5, 8), 62.5);
  assert.equal(calculateWinRate(0, 0), null);
  assert.equal(calculateWinRate(12, 10), 100);
});

test("normalizeLeaderboardResponse enriches entries with rank, tier, and averageNet", () => {
  const normalized = normalizeLeaderboardResponse({
    entries: [
      { userId: 10, username: "AceHunter", gamesPlayed: 10, netResult: 1500 },
      { userId: 11, username: "LuckySeven", gamesPlayed: 4, netResult: -200 }
    ],
    page: 1,
    pageSize: 10,
    totalElements: 12,
    totalPages: 2
  });

  assert.equal(normalized.page, 1);
  assert.equal(normalized.pageSize, 10);
  assert.equal(normalized.totalElements, 12);
  assert.equal(normalized.totalPages, 2);
  assert.equal(normalized.entries[0].rank, 11);
  assert.equal(normalized.entries[0].tier, "standard");
  assert.equal(normalized.entries[0].averageNet, 150);
  assert.equal(normalized.entries[1].rank, 12);
  assert.equal(normalized.entries[1].averageNet, -50);
});

test("validateReportReason enforces non-empty and max length limits", () => {
  assert.deepEqual(validateReportReason("   "), {
    valid: false,
    trimmed: "",
    error: "Please enter a reason for this report."
  });
  assert.equal(validateReportReason("Suspicious play").valid, true);
  assert.equal(validateReportReason("x".repeat(MAX_REPORT_REASON_LENGTH + 1)).valid, false);
});

test("getUserInitial returns uppercase initial or fallback", () => {
  assert.equal(getUserInitial("aceHunter"), "A");
  assert.equal(getUserInitial("  "), "P");
  assert.equal(getUserInitial(null), "P");
});
