import { useCallback, useEffect, useReducer, useRef } from "react";
import { apiRequest } from "../api.js";
import {
  DEFAULT_PAGE_SIZE,
  normalizeLeaderboardResponse,
  normalizePageSize
} from "../utils/leaderboard.js";

/** @typedef {"idle" | "loading" | "success" | "error"} LoadStatus */

/**
 * @typedef {Object} LeaderboardEntry
 * @property {number | null} userId
 * @property {string} username
 * @property {number} gamesPlayed
 * @property {number} netResult
 * @property {number} averageNet
 * @property {number} rank
 * @property {"gold" | "silver" | "bronze" | "standard"} tier
 */

/**
 * @typedef {Object} LeaderboardState
 * @property {LeaderboardEntry[]} entries
 * @property {number} page        Zero-based page index (mirrors server response)
 * @property {number} pageSize
 * @property {number} totalElements
 * @property {number} totalPages
 * @property {LoadStatus} status
 * @property {string} error
 */

const ACTIONS = Object.freeze({
  FETCH_START: "FETCH_START",
  FETCH_SUCCESS: "FETCH_SUCCESS",
  FETCH_ERROR: "FETCH_ERROR"
});

/** @param {number} initialSize @returns {LeaderboardState} */
function makeInitialState(initialSize) {
  return {
    entries: [],
    page: 0,
    pageSize: normalizePageSize(initialSize),
    totalElements: 0,
    totalPages: 0,
    status: "idle",
    error: ""
  };
}

function leaderboardReducer(state, action) {
  switch (action.type) {
    case ACTIONS.FETCH_START:
      return { ...state, status: "loading", error: "" };
    case ACTIONS.FETCH_SUCCESS:
      return { ...state, status: "success", error: "", ...action.payload };
    case ACTIONS.FETCH_ERROR:
      return { ...state, status: "error", error: action.error };
    default:
      return state;
  }
}

/**
 * Fetches and manages paginated leaderboard data from `/api/users/leaderboard`.
 *
 * @param {Object} [options]
 * @param {number} [options.initialPage=0]
 * @param {number} [options.initialSize=DEFAULT_PAGE_SIZE]
 * @returns {{
 *   entries: LeaderboardEntry[],
 *   page: number,
 *   pageSize: number,
 *   totalElements: number,
 *   totalPages: number,
 *   status: LoadStatus,
 *   error: string,
 *   isLoading: boolean,
 *   goToPage: (page: number) => void,
 *   goToPrev: () => void,
 *   goToNext: () => void,
 *   refresh: () => void
 * }}
 */
export function useLeaderboard({ initialPage = 0, initialSize = DEFAULT_PAGE_SIZE } = {}) {
  const [state, dispatch] = useReducer(leaderboardReducer, initialSize, makeInitialState);

  // The requested page is controlled separately from the response page so we
  // can optimistically navigate before the fetch resolves.
  const requestedPage = useRef(Math.max(0, Number.isInteger(initialPage) ? initialPage : 0));
  const requestedSize = useRef(normalizePageSize(initialSize));
  const abortRef = useRef(null);

  const fetch = useCallback(() => {
    // Cancel any in-flight request
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const page = requestedPage.current;
    const size = requestedSize.current;

    dispatch({ type: ACTIONS.FETCH_START });

    apiRequest(`/api/users/leaderboard?page=${page}&size=${size}`)
      .then((data) => {
        if (controller.signal.aborted) return;
        const normalized = normalizeLeaderboardResponse(data, page, size);
        dispatch({ type: ACTIONS.FETCH_SUCCESS, payload: normalized });
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        dispatch({
          type: ACTIONS.FETCH_ERROR,
          error: error?.message || "Could not load leaderboard."
        });
      });
  }, []);

  // Initial load
  useEffect(() => {
    fetch();
    return () => abortRef.current?.abort();
  }, [fetch]);

  const goToPage = useCallback(
    (page) => {
      const target = Math.max(0, Number.isInteger(page) ? page : 0);
      requestedPage.current = target;
      fetch();
    },
    [fetch]
  );

  const goToPrev = useCallback(() => {
    goToPage(requestedPage.current - 1);
  }, [goToPage]);

  const goToNext = useCallback(() => {
    goToPage(requestedPage.current + 1);
  }, [goToPage]);

  const refresh = useCallback(() => {
    fetch();
  }, [fetch]);

  return {
    ...state,
    isLoading: state.status === "loading",
    goToPage,
    goToPrev,
    goToNext,
    refresh
  };
}
