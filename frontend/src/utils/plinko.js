export const RISK_LEVELS = ["LOW", "MEDIUM", "HIGH"];
export const SUPPORTED_ROWS = [8, 12, 16];

export const DEFAULT_MULTIPLIERS = {
  LOW: {
    8: [5.6, 2.1, 1.1, 1.0, 0.5, 1.0, 1.1, 2.1, 5.6],
    12: [10, 3, 1.6, 1.4, 1.1, 1, 0.5, 1, 1.1, 1.4, 1.6, 3, 10],
    16: [16, 9, 2, 1.4, 1.4, 1.2, 1.1, 1, 0.5, 1, 1.1, 1.2, 1.4, 1.4, 2, 9, 16]
  },
  MEDIUM: {
    8: [13, 3, 1.3, 0.7, 0.4, 0.7, 1.3, 3, 13],
    12: [33, 11, 4, 2, 1.1, 0.6, 0.3, 0.6, 1.1, 2, 4, 11, 33],
    16: [110, 41, 10, 5, 3, 1.5, 1, 0.5, 0.3, 0.5, 1, 1.5, 3, 5, 10, 41, 110]
  },
  HIGH: {
    8: [29, 4, 1.5, 0.3, 0.2, 0.3, 1.5, 4, 29],
    12: [170, 24, 8.1, 2, 0.7, 0.2, 0.2, 0.2, 0.7, 2, 8.1, 24, 170],
    16: [1000, 130, 26, 9, 4, 2, 0.2, 0.2, 0.2, 0.2, 0.2, 2, 4, 9, 26, 130, 1000]
  }
};

export function getMultipliers(multipliersMap, risk, rows) {
  const source = multipliersMap || DEFAULT_MULTIPLIERS;
  const byRisk = source[risk] || DEFAULT_MULTIPLIERS[risk] || DEFAULT_MULTIPLIERS.MEDIUM;
  return byRisk[rows] || byRisk[String(rows)] || DEFAULT_MULTIPLIERS.MEDIUM[12];
}

export function formatMultiplier(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return "0x";
  if (num >= 100) return `${Math.round(num)}x`;
  return `${Number(num.toFixed(2))}x`;
}

export function getBucketTier(multiplier) {
  const value = Number(multiplier);
  if (value >= 20) return "jackpot";
  if (value >= 4) return "high";
  if (value > 1) return "win";
  if (value === 1) return "push";
  return "low";
}

export function adjustBetValue(currentBet, factor, { min = 1, max = 1000000, balance = null } = {}) {
  const parsed = Number(currentBet);
  const base = Number.isFinite(parsed) && parsed >= min ? parsed : min;
  const cap = balance != null && Number.isFinite(Number(balance)) && Number(balance) > 0
    ? Math.min(max, Math.floor(Number(balance)))
    : max;
  const next = Math.round(base * factor);
  return Math.max(min, Math.min(cap, next));
}

export function computeBallColumnSteps(path) {
  if (!Array.isArray(path) || path.length === 0) {
    return { columns: [0], slotIndex: 0 };
  }
  const columns = [0];
  let rights = 0;
  for (let i = 0; i < path.length; i++) {
    if (path[i] === "R") rights++;
    const rowAfterBounce = i + 1;
    columns.push(rights - rowAfterBounce / 2);
  }
  return { columns, slotIndex: rights };
}

export function generatePreviewPath(rows) {
  const path = [];
  let slotIndex = 0;
  for (let i = 0; i < rows; i++) {
    const right = Math.random() >= 0.5;
    if (right) {
      slotIndex++;
      path.push("R");
    } else {
      path.push("L");
    }
  }
  return { path, slotIndex };
}
