import { useCallback, useState } from "react";
import { apiRequest } from "../api.js";
import { useApp } from "../AppContext.jsx";
import { useLeaderboard } from "../hooks/useLeaderboard.js";
import {
  DEFAULT_PAGE_SIZE,
  PAGE_SIZE_OPTIONS,
  formatCreditsDelta,
  getDeltaClassName,
  getUserInitial,
  validateReportReason
} from "../utils/leaderboard.js";

/* ─────────────────────────── small helper components ─────────────────────── */

const TIER_LABEL = { gold: "🥇", silver: "🥈", bronze: "🥉" };

function RankBadge({ rank, tier }) {
  if (tier === "standard") {
    return <span className="lb-rank lb-rank-standard">{rank}</span>;
  }
  return (
    <span className={`lb-rank lb-rank-${tier}`} title={`#${rank}`} aria-label={`Rank ${rank}`}>
      {TIER_LABEL[tier]}
    </span>
  );
}

function PlayerAvatar({ username, tier }) {
  const initial = getUserInitial(username);
  return (
    <span className={`lb-avatar lb-avatar-${tier}`} aria-hidden="true">
      {initial}
    </span>
  );
}

function StatCell({ value, className }) {
  return <td className={`lb-stat ${className ?? ""}`}>{value}</td>;
}

/* ─────────────────────────── Report modal ──────────────────────────────────── */

function ReportModal({ target, onClose, currentUserId }) {
  const [reason, setReason] = useState("");
  const [status, setStatus] = useState("idle"); // "idle" | "submitting" | "success" | "error"
  const [errorMsg, setErrorMsg] = useState("");
  const isSelf = target?.userId != null && target.userId === currentUserId;

  const submit = useCallback(
    async (event) => {
      event.preventDefault();
      const { valid, trimmed, error } = validateReportReason(reason);
      if (!valid) { setErrorMsg(error); return; }
      setStatus("submitting");
      setErrorMsg("");
      try {
        await apiRequest("/api/users/reports", {
          method: "POST",
          body: JSON.stringify({ targetUserId: target.userId, reason: trimmed })
        });
        setStatus("success");
      } catch (err) {
        setStatus("error");
        setErrorMsg(err?.message || "Could not submit report.");
      }
    },
    [reason, target]
  );

  return (
    <div className="lb-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="report-modal-title">
      <div className="lb-modal">
        <header className="lb-modal-header">
          <h2 id="report-modal-title">Report player</h2>
          <button type="button" className="lb-modal-close" aria-label="Close" onClick={onClose}>×</button>
        </header>

        {status === "success" ? (
          <div className="lb-modal-body">
            <p className="lb-report-success">
              ✓ Report submitted. Our moderation team will review it.
            </p>
            <button type="button" className="button-primary" onClick={onClose}>Close</button>
          </div>
        ) : isSelf ? (
          <div className="lb-modal-body">
            <p className="lb-report-error">You cannot report your own account.</p>
            <button type="button" className="button-primary" onClick={onClose}>Close</button>
          </div>
        ) : (
          <form className="lb-modal-body" onSubmit={submit}>
            <p className="lb-modal-target">
              Reporting <strong>{target?.username}</strong>
            </p>
            <label htmlFor="report-reason">Reason</label>
            <textarea
              id="report-reason"
              className="lb-textarea"
              rows={4}
              maxLength={500}
              placeholder="Describe the issue (required)"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={status === "submitting"}
            />
            <small className="lb-char-count">
              {reason.trim().length} / 500
            </small>
            {errorMsg && <p className="lb-report-error" role="alert">{errorMsg}</p>}
            <div className="lb-modal-actions">
              <button type="button" onClick={onClose} disabled={status === "submitting"}>Cancel</button>
              <button type="submit" className="button-primary" disabled={status === "submitting"}>
                {status === "submitting" ? "Submitting…" : "Submit report"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

/* ─────────────────────────── Profile drawer ────────────────────────────────── */

function ProfileDrawer({ target, onClose, onReport }) {
  return (
    <div className="lb-drawer-backdrop" onClick={onClose}>
      <aside
        className="lb-drawer"
        role="complementary"
        aria-label={`${target.username}'s profile`}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="lb-drawer-header">
          <div className="lb-drawer-identity">
            <PlayerAvatar username={target.username} tier={target.tier} />
            <div>
              <span className="lb-drawer-name">{target.username}</span>
              <span className={`lb-drawer-rank lb-rank-${target.tier}`}>#{target.rank}</span>
            </div>
          </div>
          <button type="button" className="lb-modal-close" aria-label="Close profile" onClick={onClose}>×</button>
        </header>
        <dl className="lb-drawer-stats">
          <div>
            <dt>Games played</dt>
            <dd>{Number(target.gamesPlayed).toLocaleString()}</dd>
          </div>
          <div>
            <dt>Net result</dt>
            <dd className={getDeltaClassName(target.netResult)}>
              {formatCreditsDelta(target.netResult)} credits
            </dd>
          </div>
          <div>
            <dt>Avg. per game</dt>
            <dd className={getDeltaClassName(target.averageNet)}>
              {formatCreditsDelta(target.averageNet)} credits
            </dd>
          </div>
        </dl>
        <button
          type="button"
          className="lb-drawer-report"
          onClick={() => { onClose(); onReport(target); }}
        >
          Report this player
        </button>
      </aside>
    </div>
  );
}

/* ─────────────────────────── Skeleton row ──────────────────────────────────── */

function SkeletonRow({ index }) {
  return (
    <tr className="lb-skeleton-row" aria-hidden="true">
      <td><span className="lb-skeleton lb-skeleton-sm" /></td>
      <td>
        <span className="lb-row-player">
          <span className="lb-skeleton lb-skeleton-avatar" />
          <span className="lb-skeleton lb-skeleton-name" />
        </span>
      </td>
      <td><span className="lb-skeleton lb-skeleton-num" /></td>
      <td><span className="lb-skeleton lb-skeleton-num" /></td>
      <td><span className="lb-skeleton lb-skeleton-num" /></td>
    </tr>
  );
}

/* ─────────────────────────── Leaderboard row ───────────────────────────────── */

function LeaderboardRow({ entry, onClick }) {
  return (
    <tr
      className={`lb-row lb-row-${entry.tier}`}
      onClick={() => onClick(entry)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(entry); } }}
      aria-label={`View ${entry.username}'s profile`}
    >
      <td className="lb-col-rank">
        <RankBadge rank={entry.rank} tier={entry.tier} />
      </td>
      <td className="lb-col-player">
        <span className="lb-row-player">
          <PlayerAvatar username={entry.username} tier={entry.tier} />
          <span className="lb-player-name">{entry.username}</span>
        </span>
      </td>
      <StatCell value={Number(entry.gamesPlayed).toLocaleString()} />
      <StatCell
        value={`${formatCreditsDelta(entry.netResult)} cr`}
        className={getDeltaClassName(entry.netResult)}
      />
      <StatCell
        value={`${formatCreditsDelta(entry.averageNet)} cr`}
        className={getDeltaClassName(entry.averageNet)}
      />
    </tr>
  );
}

/* ─────────────────────────── Pagination bar ────────────────────────────────── */

function PaginationBar({ page, totalPages, totalElements, pageSize, isLoading, goToPrev, goToNext, goToPage }) {
  const displayPage = totalPages === 0 ? 0 : page + 1;

  return (
    <div className="lb-pagination">
      <p id="lb-page-info">
        Page {displayPage} of {totalPages} · {Number(totalElements).toLocaleString()} players
      </p>
      <div className="lb-pagination-controls">
        <button
          type="button"
          disabled={page <= 0 || isLoading}
          onClick={goToPrev}
          aria-label="Previous page"
        >
          ← Prev
        </button>
        {totalPages <= 7
          ? Array.from({ length: totalPages }, (_, i) => (
              <button
                key={i}
                type="button"
                className={i === page ? "lb-page-active" : ""}
                aria-current={i === page ? "page" : undefined}
                onClick={() => goToPage(i)}
                disabled={isLoading}
              >
                {i + 1}
              </button>
            ))
          : null}
        <button
          type="button"
          disabled={page + 1 >= totalPages || isLoading}
          onClick={goToNext}
          aria-label="Next page"
        >
          Next →
        </button>
      </div>
    </div>
  );
}

/* ─────────────────────────── Main page ─────────────────────────────────────── */

export default function LeaderboardPage() {
  const { user, isAuthenticated } = useApp();
  const {
    entries,
    page,
    pageSize,
    totalElements,
    totalPages,
    status,
    error,
    isLoading,
    goToPage,
    goToPrev,
    goToNext,
    refresh
  } = useLeaderboard({ initialPage: 0, initialSize: DEFAULT_PAGE_SIZE });

  const [profileTarget, setProfileTarget] = useState(null);
  const [reportTarget, setReportTarget] = useState(null);

  const skeletonCount = pageSize || DEFAULT_PAGE_SIZE;
  const hasData = status === "success" && entries.length > 0;
  const isEmpty = status === "success" && entries.length === 0;

  return (
    <main className="page-main lb-page">
      {/* Page header */}
      <header className="page-heading lb-heading">
        <div>
          <p className="page-eyebrow">CASINO</p>
          <h1>Leaderboard</h1>
          <p className="lb-subtitle">Top players ranked by all-time net winnings</p>
        </div>
        <button type="button" onClick={refresh} disabled={isLoading} className="lb-refresh-btn">
          {isLoading ? "Loading…" : "↻ Refresh"}
        </button>
      </header>

      {/* Top-3 podium (page 1 only) */}
      {hasData && page === 0 && entries.length >= 1 && (
        <section className="lb-podium" aria-label="Top 3 players">
          {["silver", "gold", "bronze"]
            .map((tier) => entries.find((e) => e.tier === tier))
            .filter(Boolean)
            .map((entry) => (
              <article
                key={entry.userId}
                className={`lb-podium-card lb-podium-${entry.tier}`}
                onClick={() => setProfileTarget(entry)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setProfileTarget(entry); } }}
                aria-label={`${entry.username}, rank ${entry.rank}`}
              >
                <div className="lb-podium-avatar">
                  <PlayerAvatar username={entry.username} tier={entry.tier} />
                </div>
                <span className="lb-podium-medal">{TIER_LABEL[entry.tier]}</span>
                <strong className="lb-podium-name">{entry.username}</strong>
                <span className={`lb-podium-net ${getDeltaClassName(entry.netResult)}`}>
                  {formatCreditsDelta(entry.netResult)} cr
                </span>
                <span className="lb-podium-games">{Number(entry.gamesPlayed).toLocaleString()} games</span>
              </article>
            ))}
        </section>
      )}

      {/* Table panel */}
      <section className="panel lb-panel" aria-label="Full rankings table">
        {!isAuthenticated && (
          <div className="lb-auth-banner" role="alert">
            <span>🔒</span>
            <span>
              <strong>Log in to view the leaderboard.</strong>{" "}
              Rankings are available to registered players.
            </span>
          </div>
        )}

        {error && (
          <p className="lb-error-msg" role="alert">{error}</p>
        )}

        {isEmpty && (
          <p className="lb-empty-msg" role="status">
            No ranked players yet. Play some games to appear here!
          </p>
        )}

        {(isLoading || hasData || (status === "idle")) && (
          <>
            <div className="table-wrap">
              <table className="lb-table">
                <thead>
                  <tr>
                    <th scope="col" className="lb-col-rank">Rank</th>
                    <th scope="col" className="lb-col-player">Player</th>
                    <th scope="col">Games</th>
                    <th scope="col">Net result</th>
                    <th scope="col">Avg / game</th>
                  </tr>
                </thead>
                <tbody>
                  {isLoading
                    ? Array.from({ length: skeletonCount }, (_, i) => <SkeletonRow key={i} index={i} />)
                    : entries.map((entry) => (
                        <LeaderboardRow
                          key={entry.userId ?? entry.username}
                          entry={entry}
                          onClick={setProfileTarget}
                        />
                      ))}
                </tbody>
              </table>
            </div>

            {!isLoading && totalPages > 1 && (
              <PaginationBar
                page={page}
                totalPages={totalPages}
                totalElements={totalElements}
                pageSize={pageSize}
                isLoading={isLoading}
                goToPrev={goToPrev}
                goToNext={goToNext}
                goToPage={goToPage}
              />
            )}
          </>
        )}
      </section>

      {/* Profile drawer */}
      {profileTarget && (
        <ProfileDrawer
          target={profileTarget}
          onClose={() => setProfileTarget(null)}
          onReport={(t) => { setProfileTarget(null); setReportTarget(t); }}
        />
      )}

      {/* Report modal */}
      {reportTarget && (
        <ReportModal
          target={reportTarget}
          onClose={() => setReportTarget(null)}
          currentUserId={user?.id ?? null}
        />
      )}
    </main>
  );
}
