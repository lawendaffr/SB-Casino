export const DEFAULT_PAGE_SIZE = 20;
export const PAGE_SIZE_OPTIONS = Object.freeze([10, 20, 50]);
export const MAX_REPORT_REASON_LENGTH = 500;

const numberFormatter = new Intl.NumberFormat("en-US");

/**
 * Normalizes a requested page size to the backend's allowed [1, 100] range.
 * @param {unknown} size
 * @returns {number}
 */
export function normalizePageSize(size) {
  const parsed = Number(size);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 100) {
    return DEFAULT_PAGE_SIZE;
  }
  return parsed;
}

/**
 * Computes the 1-based global rank for an entry on a paginated leaderboard.
 * @param {number} page Zero-based page index
 * @param {number} pageSize Items per page
 * @param {number} index Zero-based row index on the current page
 * @returns {number}
 */
export function computeGlobalRank(page, pageSize, index) {
  const safePage = Number.isInteger(page) && page >= 0 ? page : 0;
  const safeSize = normalizePageSize(pageSize);
  const safeIndex = Number.isInteger(index) && index >= 0 ? index : 0;
  return safePage * safeSize + safeIndex + 1;
}

/**
 * Returns the podium tier identifier for a 1-based rank.
 * @param {number} rank
 * @returns {"gold" | "silver" | "bronze" | "standard"}
 */
export function getRankTier(rank) {
  if (rank === 1) return "gold";
  if (rank === 2) return "silver";
  if (rank === 3) return "bronze";
  return "standard";
}

/**
 * Formats a signed credit delta (e.g. "+1,250", "-410", "0").
 * @param {unknown} value
 * @returns {string}
 */
export function formatCreditsDelta(value) {
  if (value === null || value === undefined || value === "") return "—";
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return "—";
  if (numeric > 0) return `+${numberFormatter.format(numeric)}`;
  if (numeric < 0) return `-${numberFormatter.format(Math.abs(numeric))}`;
  return "0";
}

/**
 * Maps a numeric net result to the shared CSS utility class.
 * @param {unknown} value
 * @returns {"amount-positive" | "amount-negative" | "amount-neutral"}
 */
export function getDeltaClassName(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric === 0) return "amount-neutral";
  return numeric > 0 ? "amount-positive" : "amount-negative";
}

/**
 * Computes average net credits per completed game.
 * @param {number} netResult
 * @param {number} gamesPlayed
 * @returns {number}
 */
export function calculateAverageNet(netResult, gamesPlayed) {
  const games = Number(gamesPlayed);
  const net = Number(netResult);
  if (!Number.isFinite(games) || games <= 0 || !Number.isFinite(net)) return 0;
  return Math.round(net / games);
}

/**
 * Computes win rate percentage rounded to one decimal place.
 * @param {number} wins
 * @param {number} gamesPlayed
 * @returns {number | null}
 */
export function calculateWinRate(wins, gamesPlayed) {
  const games = Number(gamesPlayed);
  const winCount = Number(wins);
  if (!Number.isFinite(games) || games <= 0 || !Number.isFinite(winCount) || winCount < 0) {
    return null;
  }
  const boundedWins = Math.min(winCount, games);
  return Math.round((boundedWins / games) * 1000) / 10;
}

/**
 * Normalizes a `/api/users/leaderboard` payload into a consistent view model.
 * @param {unknown} data
 * @param {number} [fallbackPage=0]
 * @param {number} [fallbackSize=DEFAULT_PAGE_SIZE]
 */
export function normalizeLeaderboardResponse(
  data,
  fallbackPage = 0,
  fallbackSize = DEFAULT_PAGE_SIZE
) {
  const payload = data && typeof data === "object" ? data : {};
  const page = Number.isInteger(payload.page) && payload.page >= 0 ? payload.page : Math.max(0, fallbackPage);
  const pageSize = normalizePageSize(payload.pageSize ?? fallbackSize);
  const totalElements =
    Number.isFinite(Number(payload.totalElements)) && Number(payload.totalElements) >= 0
      ? Number(payload.totalElements)
      : 0;
  const totalPages =
    Number.isInteger(payload.totalPages) && payload.totalPages >= 0
      ? payload.totalPages
      : totalElements === 0
      ? 0
      : Math.ceil(totalElements / pageSize);

  const rawEntries = Array.isArray(payload.entries) ? payload.entries : [];
  const entries = rawEntries.map((entry, index) => {
    const gamesPlayed = Number(entry?.gamesPlayed ?? 0);
    const netResult = Number(entry?.netResult ?? 0);
    const rank = computeGlobalRank(page, pageSize, index);
    return {
      userId: entry?.userId ?? null,
      username: String(entry?.username || "Unknown player"),
      gamesPlayed: Number.isFinite(gamesPlayed) ? gamesPlayed : 0,
      netResult: Number.isFinite(netResult) ? netResult : 0,
      averageNet: calculateAverageNet(netResult, gamesPlayed),
      rank,
      tier: getRankTier(rank)
    };
  });

  return {
    entries,
    page,
    pageSize,
    totalElements,
    totalPages
  };
}

/**
 * Validates a user report reason against backend constraints.
 * @param {unknown} reason
 * @returns {{ valid: boolean, trimmed: string, error: string }}
 */
export function validateReportReason(reason) {
  const trimmed = String(reason ?? "").trim();
  if (!trimmed) {
    return { valid: false, trimmed, error: "Please enter a reason for this report." };
  }
  if (trimmed.length > MAX_REPORT_REASON_LENGTH) {
    return {
      valid: false,
      trimmed,
      error: `Reason must be at most ${MAX_REPORT_REASON_LENGTH} characters.`
    };
  }
  return { valid: true, trimmed, error: "" };
}

/**
 * Extracts a single-character uppercase avatar initial from a username.
 * @param {unknown} username
 * @returns {string}
 */
export function getUserInitial(username) {
  const clean = String(username ?? "").trim();
  return clean ? clean.slice(0, 1).toUpperCase() : "P";
}
