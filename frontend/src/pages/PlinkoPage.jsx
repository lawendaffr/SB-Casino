import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest, notifyDataSync } from "../api.js";
import { useApp } from "../AppContext.jsx";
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
} from "../utils/plinko.js";

const RISK_LABELS = {
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High"
};

const TIER_COLORS = {
  jackpot: { fill: "#69203b", stroke: "#ff6b9d", text: "#ffd7e6", glow: "rgba(255, 107, 157, 0.55)" },
  high: { fill: "#5a3216", stroke: "#ffae52", text: "#ffe2bc", glow: "rgba(255, 174, 82, 0.5)" },
  win: { fill: "#133f36", stroke: "#58d6b0", text: "#c8ffef", glow: "rgba(88, 214, 176, 0.45)" },
  push: { fill: "#282e4d", stroke: "#91a7ff", text: "#e2e9ff", glow: "rgba(145, 167, 255, 0.4)" },
  low: { fill: "#232533", stroke: "#484c63", text: "#b6bacb", glow: "rgba(145, 152, 184, 0.25)" }
};

function createAudioEngine() {
  let ctx = null;
  function ensureContext() {
    if (typeof window === "undefined") return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) ctx = new AudioCtx();
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  }

  return {
    playPegHit(row, rows) {
      try {
        const audio = ensureContext();
        if (!audio) return;
        const now = audio.currentTime;
        const osc = audio.createOscillator();
        const gain = audio.createGain();
        const progress = rows > 1 ? row / (rows - 1) : 0;
        osc.type = "triangle";
        osc.frequency.setValueAtTime(520 + progress * 240, now);
        gain.gain.setValueAtTime(0.032, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
        osc.connect(gain);
        gain.connect(audio.destination);
        osc.start(now);
        osc.stop(now + 0.05);
      } catch {
        // Ignore audio errors
      }
    },
    playLanding(multiplier) {
      try {
        const audio = ensureContext();
        if (!audio) return;
        const now = audio.currentTime;
        const baseFreq = multiplier >= 4 ? 784 : multiplier > 1 ? 659 : multiplier === 1 ? 523 : 330;
        const osc = audio.createOscillator();
        const gain = audio.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(baseFreq, now);
        if (multiplier > 1) {
          osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.25, now + 0.14);
        }
        gain.gain.setValueAtTime(multiplier >= 4 ? 0.065 : 0.042, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
        osc.connect(gain);
        gain.connect(audio.destination);
        osc.start(now);
        osc.stop(now + 0.24);
      } catch {
        // Ignore audio errors
      }
    }
  };
}

function drawRoundedRect(ctx, x, y, width, height, radius) {
  if (typeof ctx.roundRect === "function") {
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
    return;
  }
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function getBoardGeometry(width, height, rows) {
  const topPad = Math.max(26, height * 0.075);
  const bottomPad = Math.max(52, height * 0.145);
  const sidePad = Math.max(16, width * 0.045);
  const availWidth = Math.max(180, width - sidePad * 2);
  const availHeight = Math.max(180, height - topPad - bottomPad);

  const dx = Math.min(availWidth / (rows + 2), availHeight / ((rows + 0.85) * 0.88));
  const dy = dx * 0.88;
  const totalHeight = (rows - 1) * dy + dy * 0.95;
  const startPegY = topPad + Math.max(dy * 0.72, (availHeight - totalHeight) * 0.5 + dy * 0.45);
  const centerX = width / 2;
  const pegRadius = Math.max(2.6, Math.min(5.6, dx * 0.125));
  const ballRadius = Math.max(4.6, Math.min(10.5, dx * 0.245));
  const bucketTopY = startPegY + (rows - 1) * dy + dy * 0.92;
  const bucketHeight = Math.max(24, Math.min(36, height - bucketTopY - 10));

  return {
    centerX,
    dx,
    dy,
    startPegY,
    pegRadius,
    ballRadius,
    bucketTopY,
    bucketHeight
  };
}

function evaluateBallPosition(ball, geom, elapsedMs, prefersReducedMotion) {
  const { path, rows, jitterSeed } = ball;
  const introMs = prefersReducedMotion ? 18 : 100;
  const hopMs = prefersReducedMotion ? 16 : rows === 8 ? 112 : rows === 12 ? 88 : 72;
  const totalFlightMs = introMs + rows * hopMs;
  const { centerX, dx, dy, startPegY, pegRadius, ballRadius, bucketTopY } = geom;
  const crownOffset = pegRadius + ballRadius;

  if (elapsedMs < introMs) {
    const t = Math.max(0, Math.min(1, elapsedMs / introMs));
    const startY = startPegY - dy * 0.9;
    const endY = startPegY - crownOffset;
    return {
      x: centerX,
      y: startY + (endY - startY) * (t * t),
      currentRow: -1,
      landed: false
    };
  }

  const flightTime = elapsedMs - introMs;
  if (flightTime >= rows * hopMs) {
    const finalCol = ball.slotIndex - rows / 2;
    return {
      x: centerX + finalCol * dx,
      y: bucketTopY - ballRadius * 0.35,
      currentRow: rows,
      landed: true
    };
  }

  const stepIndex = Math.min(rows - 1, Math.floor(flightTime / hopMs));
  const t = Math.max(0, Math.min(1, (flightTime - stepIndex * hopMs) / hopMs));

  const colStart = ball.columns[stepIndex];
  const colEnd = ball.columns[stepIndex + 1];
  const x0 = centerX + colStart * dx;
  const x1 = centerX + colEnd * dx;
  const y0 = startPegY + stepIndex * dy - crownOffset;
  const y1 = stepIndex + 1 < rows
    ? startPegY + (stepIndex + 1) * dy - crownOffset
    : bucketTopY - ballRadius * 0.35;

  const jitter = ((jitterSeed + stepIndex * 17) % 7 - 3) * 0.014 * dx;
  const horizProgress = 1 - Math.pow(1 - t, 1.75);
  const x = x0 + (x1 - x0) * horizProgress + jitter * Math.sin(Math.PI * t);

  const bounceLift = prefersReducedMotion ? 0 : Math.min(dy * 0.25, 11);
  const y = y0 - bounceLift * t + ((y1 - y0) + bounceLift) * t * t;

  return {
    x,
    y,
    currentRow: stepIndex,
    landed: false
  };
}

export default function PlinkoPage() {
  const { balance, setBalance, setBalanceSyncPaused, isAuthenticated, refreshUser } = useApp();
  const [config, setConfig] = useState(null);
  const [bet, setBet] = useState("100");
  const [risk, setRisk] = useState("MEDIUM");
  const [rows, setRows] = useState(12);
  const [message, setMessage] = useState("Choose your risk level and rows, then drop a ball.");
  const [messageTone, setMessageTone] = useState("info");
  const [recentDrops, setRecentDrops] = useState([]);
  const [lastDrop, setLastDrop] = useState(null);
  const [activeBallCount, setActiveBallCount] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [themeVersion, setThemeVersion] = useState(0);

  const boardWrapRef = useRef(null);
  const canvasRef = useRef(null);
  const canvasSizeRef = useRef({ width: 640, height: 520 });
  const ballsRef = useRef([]);
  const pegHitsRef = useRef(new Map());
  const bucketHitsRef = useRef(new Map());
  const floatingTagsRef = useRef([]);
  const soundEnabledRef = useRef(true);
  const audioRef = useRef(null);
  const pendingPayoutRef = useRef(0);
  const latestServerBalanceRef = useRef(null);
  const nextBallUidRef = useRef(1);
  const onBallLandRef = useRef(null);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    const observer = new MutationObserver(() => setThemeVersion((v) => v + 1));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!audioRef.current) {
      audioRef.current = createAudioEngine();
    }
  }, []);

  useEffect(() => {
    let active = true;
    if (!isAuthenticated) {
      setConfig({
        enabled: true,
        maxBet: 1000000,
        supportedRows: SUPPORTED_ROWS,
        multipliers: DEFAULT_MULTIPLIERS
      });
      setRecentDrops([]);
      setMessage("Log in to play with credits, or try a free preview drop.");
      setMessageTone("info");
      return () => { active = false; };
    }

    Promise.all([
      apiRequest("/api/games/plinko/config"),
      apiRequest("/api/games/plinko/history?limit=15")
    ])
      .then(([cfg, history]) => {
        if (!active) return;
        setConfig(cfg);
        const list = Array.isArray(history) ? history : [];
        setRecentDrops(list);
        if (!cfg.enabled) {
          setMessage("Plinko is currently disabled by an administrator.");
          setMessageTone("error");
        } else {
          setMessage("Ready to drop. Good luck!");
          setMessageTone("info");
        }
      })
      .catch((error) => {
        if (!active) return;
        setMessage(`Could not load Plinko settings: ${error.message}`);
        setMessageTone("error");
      });

    return () => { active = false; };
  }, [isAuthenticated]);

  useEffect(() => {
    return () => {
      pendingPayoutRef.current = 0;
      setBalanceSyncPaused(false);
    };
  }, [setBalanceSyncPaused]);

  const maxBet = config?.maxBet || 1000000;
  const gameEnabled = config ? config.enabled !== false : true;
  const multipliers = useMemo(
    () => getMultipliers(config?.multipliers, risk, rows),
    [config?.multipliers, risk, rows]
  );

  const handleBallLanded = useCallback(
    (ball) => {
      bucketHitsRef.current.set(ball.slotIndex, performance.now());
      floatingTagsRef.current.push({
        id: ball.uid,
        slotIndex: ball.slotIndex,
        label: formatMultiplier(ball.multiplier),
        tier: getBucketTier(ball.multiplier),
        createdAt: performance.now()
      });

      if (soundEnabledRef.current) {
        audioRef.current?.playLanding(ball.multiplier);
      }

      if (!ball.isPreview) {
        pendingPayoutRef.current = Math.max(0, pendingPayoutRef.current - Number(ball.payout || 0));
        if (latestServerBalanceRef.current != null) {
          setBalance(Math.max(0, latestServerBalanceRef.current - pendingPayoutRef.current));
        }

        const settledItem = {
          gameId: ball.gameId,
          bet: ball.bet,
          risk: ball.risk,
          rows: ball.rows,
          slotIndex: ball.slotIndex,
          multiplier: ball.multiplier,
          payout: ball.payout,
          netResult: ball.netResult,
          result: ball.result,
          createdAt: ball.createdAt
        };
        setLastDrop(settledItem);
        setRecentDrops((prev) => [settledItem, ...prev.filter((d) => d.gameId !== settledItem.gameId)].slice(0, 15));

        if (ball.netResult > 0) {
          setMessage(`Landed on ${formatMultiplier(ball.multiplier)}! Won ${ball.payout.toLocaleString()} credits.`);
          setMessageTone("win");
        } else if (ball.netResult === 0) {
          setMessage(`Landed on ${formatMultiplier(ball.multiplier)}. Your bet of ${ball.bet.toLocaleString()} credits was returned.`);
          setMessageTone("push");
        } else {
          setMessage(`Landed on ${formatMultiplier(ball.multiplier)}. Returned ${ball.payout.toLocaleString()} credits.`);
          setMessageTone("loss");
        }
      } else {
        setMessage(`Preview drop landed on ${formatMultiplier(ball.multiplier)}. Log in to play with credits!`);
        setMessageTone("info");
      }

      const remainingReal = ballsRef.current.filter((b) => !b.isPreview).length;
      if (remainingReal === 0 && !ball.isPreview) {
        setBalanceSyncPaused(false);
        notifyDataSync({ path: "/api/games/plinko/drop", method: "POST" });
        refreshUser().catch(() => {});
      }
      setActiveBallCount(ballsRef.current.length);
    },
    [refreshUser, setBalance, setBalanceSyncPaused]
  );

  useEffect(() => {
    onBallLandRef.current = handleBallLanded;
  }, [handleBallLanded]);

  // Keep canvas size synced to container
  useEffect(() => {
    const wrap = boardWrapRef.current;
    if (!wrap) return undefined;

    const updateSize = () => {
      const rect = wrap.getBoundingClientRect();
      const width = Math.max(280, Math.floor(rect.width));
      const height = Math.max(340, Math.min(560, Math.round(width * 0.8)));
      canvasSizeRef.current = { width, height };
      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
      }
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, []);

  // Main 60fps canvas animation loop
  useEffect(() => {
    let rafId = 0;
    const reducedMotionQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)");

    const renderFrame = (now) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        rafId = window.requestAnimationFrame(renderFrame);
        return;
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const { width, height } = canvasSizeRef.current;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const isLight = document.documentElement.dataset.theme === "light";
      const prefersReducedMotion = Boolean(reducedMotionQuery?.matches);
      const geom = getBoardGeometry(width, height, rows);
      const { centerX, dx, dy, startPegY, pegRadius, ballRadius, bucketTopY, bucketHeight } = geom;

      // Subtle launcher nozzle above center peg
      ctx.save();
      ctx.fillStyle = isLight ? "rgba(82, 107, 208, 0.14)" : "rgba(165, 186, 255, 0.14)";
      ctx.strokeStyle = isLight ? "rgba(82, 107, 208, 0.4)" : "rgba(165, 186, 255, 0.35)";
      ctx.lineWidth = 1.25;
      const nozzleW = Math.max(24, ballRadius * 3.1);
      const nozzleH = 11;
      const nozzleY = startPegY - dy * 1.05;
      drawRoundedRect(ctx, centerX - nozzleW / 2, nozzleY, nozzleW, nozzleH, 5);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Update active balls and detect peg/landing events
      const remainingBalls = [];
      const landedBalls = [];
      for (const ball of ballsRef.current) {
        const elapsed = now - ball.startTime;
        const pos = evaluateBallPosition(ball, geom, elapsed, prefersReducedMotion);

        if (pos.currentRow >= 0 && pos.currentRow < ball.rows && pos.currentRow !== ball.lastTriggeredRow) {
          for (let r = Math.max(0, ball.lastTriggeredRow + 1); r <= pos.currentRow; r++) {
            const rightsBefore = ball.rightsPrefix[r];
            const pegKey = `${r}-${rightsBefore + 1}`;
            pegHitsRef.current.set(pegKey, now);
            if (soundEnabledRef.current && r === pos.currentRow) {
              audioRef.current?.playPegHit(r, ball.rows);
            }
          }
          ball.lastTriggeredRow = pos.currentRow;
        }

        if (pos.landed) {
          landedBalls.push(ball);
          continue;
        }

        ball.trail.push({ x: pos.x, y: pos.y });
        if (ball.trail.length > 8) ball.trail.shift();
        ball.currentPos = pos;
        remainingBalls.push(ball);
      }
      ballsRef.current = remainingBalls;
      for (const landed of landedBalls) {
        onBallLandRef.current?.(landed);
      }

      // Draw pegs + hit ripples
      for (let r = 0; r < rows; r++) {
        const count = r + 3;
        const py = startPegY + r * dy;
        for (let j = 0; j < count; j++) {
          const px = centerX + (j - (count - 1) / 2) * dx;
          const hitTime = pegHitsRef.current.get(`${r}-${j}`);
          const hitAge = hitTime ? now - hitTime : Infinity;

          if (hitAge < 280) {
            const t = hitAge / 280;
            ctx.beginPath();
            ctx.arc(px, py, pegRadius + t * pegRadius * 2.4, 0, Math.PI * 2);
            ctx.strokeStyle = isLight
              ? `rgba(82, 107, 208, ${(1 - t) * 0.55})`
              : `rgba(182, 198, 255, ${(1 - t) * 0.6})`;
            ctx.lineWidth = 1.5;
            ctx.stroke();
          } else if (hitTime && hitAge >= 280) {
            pegHitsRef.current.delete(`${r}-${j}`);
          }

          const activeGlow = hitAge < 160 ? 1 - hitAge / 160 : 0;
          ctx.beginPath();
          ctx.arc(px, py, pegRadius + activeGlow * 1.1, 0, Math.PI * 2);
          if (activeGlow > 0) {
            ctx.fillStyle = isLight ? "#445ec7" : "#ffffff";
          } else {
            ctx.fillStyle = isLight ? "#505975" : "#d8dcf0";
          }
          ctx.fill();
        }
      }

      // Draw multiplier buckets along the bottom
      const bucketCount = multipliers.length;
      const bucketGap = Math.max(3, dx * 0.12);
      const bucketWidth = Math.max(14, dx - bucketGap);
      const fontSize = bucketCount >= 17 ? 9.5 : bucketCount >= 13 ? 10.5 : 11.5;

      for (let idx = 0; idx < bucketCount; idx++) {
        const mult = multipliers[idx];
        const tier = getBucketTier(mult);
        const palette = TIER_COLORS[tier];
        const bx = centerX + (idx - (bucketCount - 1) / 2) * dx - bucketWidth / 2;

        const hitTime = bucketHitsRef.current.get(idx);
        const hitAge = hitTime ? now - hitTime : Infinity;
        let bounceOffsetY = 0;
        let hitFlash = 0;
        if (hitAge < 260) {
          const t = hitAge / 260;
          bounceOffsetY = Math.sin(t * Math.PI) * 5;
          hitFlash = 1 - t;
        } else if (hitTime) {
          bucketHitsRef.current.delete(idx);
        }

        const by = bucketTopY + bounceOffsetY;
        ctx.save();
        if (hitFlash > 0) {
          ctx.shadowColor = palette.glow;
          ctx.shadowBlur = 14 * hitFlash;
        }
        ctx.fillStyle = isLight && tier === "low" ? "#e9ecf5" : palette.fill;
        ctx.strokeStyle = hitFlash > 0 ? "#ffffff" : palette.stroke;
        ctx.lineWidth = hitFlash > 0 ? 1.6 : 1.1;
        drawRoundedRect(ctx, bx, by, bucketWidth, bucketHeight, 5);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = isLight && tier === "low" ? "#3b4054" : palette.text;
        ctx.font = `700 ${fontSize}px Manrope, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const label = formatMultiplier(mult);
        ctx.fillText(label, bx + bucketWidth / 2, by + bucketHeight / 2 + 0.5, bucketWidth - 3);
        ctx.restore();
      }

      // Draw active balls + trails
      for (const ball of ballsRef.current) {
        for (let i = 0; i < ball.trail.length; i++) {
          const pt = ball.trail[i];
          const alpha = ((i + 1) / ball.trail.length) * 0.25;
          const r = ballRadius * (0.45 + 0.5 * ((i + 1) / ball.trail.length));
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
          ctx.fillStyle = ball.isPreview
            ? `rgba(165, 186, 255, ${alpha})`
            : `rgba(255, 192, 92, ${alpha})`;
          ctx.fill();
        }

        const pos = ball.currentPos;
        if (pos) {
          ctx.save();
          ctx.shadowColor = ball.isPreview ? "rgba(165, 186, 255, 0.7)" : "rgba(255, 184, 77, 0.8)";
          ctx.shadowBlur = 12;
          const grad = ctx.createRadialGradient(
            pos.x - ballRadius * 0.3,
            pos.y - ballRadius * 0.3,
            ballRadius * 0.15,
            pos.x,
            pos.y,
            ballRadius
          );
          if (ball.isPreview) {
            grad.addColorStop(0, "#ffffff");
            grad.addColorStop(0.55, "#b7c8ff");
            grad.addColorStop(1, "#5c76db");
          } else {
            grad.addColorStop(0, "#fff8db");
            grad.addColorStop(0.55, "#ffbe55");
            grad.addColorStop(1, "#d9731b");
          }
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, ballRadius, 0, Math.PI * 2);
          ctx.fillStyle = grad;
          ctx.fill();
          ctx.restore();
        }
      }

      // Draw floating multiplier popups when balls land
      const activeTags = [];
      for (const tag of floatingTagsRef.current) {
        const age = now - tag.createdAt;
        if (age > 780) continue;
        const t = age / 780;
        const tx = centerX + (tag.slotIndex - (bucketCount - 1) / 2) * dx;
        const ty = bucketTopY - 8 - t * 24;
        const palette = TIER_COLORS[tag.tier] || TIER_COLORS.low;
        ctx.save();
        ctx.globalAlpha = 1 - t;
        ctx.font = "800 12px Manrope, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = isLight && tag.tier === "low" ? "#1e2230" : palette.text;
        ctx.fillText(tag.label, tx, ty);
        ctx.restore();
        activeTags.push(tag);
      }
      floatingTagsRef.current = activeTags;

      ctx.restore();
      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [rows, multipliers, themeVersion]);

  function launchBall(dropData, isPreview = false) {
    const { columns, slotIndex } = computeBallColumnSteps(dropData.path);
    const rightsPrefix = [0];
    let rCount = 0;
    for (let i = 0; i < dropData.path.length; i++) {
      if (dropData.path[i] === "R") rCount++;
      rightsPrefix.push(rCount);
    }

    const uid = nextBallUidRef.current++;
    ballsRef.current.push({
      uid,
      gameId: dropData.gameId || uid,
      bet: dropData.bet || 0,
      risk: dropData.risk || risk,
      rows: dropData.rows || rows,
      path: dropData.path,
      columns,
      rightsPrefix,
      slotIndex,
      multiplier: dropData.multiplier,
      payout: dropData.payout || 0,
      netResult: dropData.netResult || 0,
      result: dropData.result || "PREVIEW",
      createdAt: dropData.createdAt || new Date().toISOString(),
      startTime: performance.now(),
      lastTriggeredRow: -1,
      trail: [],
      currentPos: null,
      jitterSeed: uid * 13,
      isPreview
    });
    setActiveBallCount(ballsRef.current.length);
  }

  async function handleDrop(event) {
    event?.preventDefault();
    if (!isAuthenticated) {
      setMessage("Please log in to drop balls with credits.");
      setMessageTone("error");
      return;
    }
    if (!gameEnabled) {
      setMessage("Plinko is currently disabled by an administrator.");
      setMessageTone("error");
      return;
    }
    const betValue = Number(bet);
    if (!Number.isInteger(betValue) || betValue < 1 || betValue > maxBet) {
      setMessage(`Enter a whole-number bet between 1 and ${maxBet.toLocaleString()}.`);
      setMessageTone("error");
      return;
    }
    if (balance != null && betValue > Number(balance)) {
      setMessage("Insufficient balance for that bet.");
      setMessageTone("error");
      return;
    }

    setSubmitting(true);
    try {
      const response = await apiRequest("/api/games/plinko/drop", {
        method: "POST",
        skipSync: true,
        body: JSON.stringify({ bet: betValue, risk, rows })
      });

      setBalanceSyncPaused(true);
      latestServerBalanceRef.current = Number(response.balance);
      pendingPayoutRef.current += Number(response.payout || 0);
      setBalance(Math.max(0, latestServerBalanceRef.current - pendingPayoutRef.current));
      setMessage(`Ball dropped for ${betValue.toLocaleString()} credits...`);
      setMessageTone("info");
      launchBall(response, false);
    } catch (error) {
      setMessage(`Drop failed: ${error.message}`);
      setMessageTone("error");
    } finally {
      setSubmitting(false);
    }
  }

  function handlePreviewDrop() {
    const { path, slotIndex } = generatePreviewPath(rows);
    const multiplier = multipliers[slotIndex] ?? 1;
    setMessage("Dropping preview ball...");
    setMessageTone("info");
    launchBall({ path, slotIndex, multiplier, rows, risk }, true);
  }

  const controlsLocked = activeBallCount > 0;
  const messageClass =
    messageTone === "win"
      ? "amount-positive"
      : messageTone === "error" || messageTone === "loss"
      ? "amount-negative"
      : messageTone === "push"
      ? "amount-neutral"
      : "";
  const lastOutcomeClass = !lastDrop
    ? ""
    : lastDrop.netResult > 0
    ? "outcome-win"
    : lastDrop.netResult === 0
    ? "outcome-push"
    : "outcome-loss";
  const lastAmountClass = !lastDrop
    ? ""
    : lastDrop.netResult > 0
    ? "amount-positive"
    : lastDrop.netResult === 0
    ? "amount-neutral"
    : "amount-negative";

  return (
    <main className="page-main plinko-page">
      <header className="page-heading plinko-header">
        <div>
          <p className="page-eyebrow">GAME 02 · ARCADE</p>
          <h1>Plinko</h1>
        </div>
        <button
          type="button"
          className="sound-toggle"
          aria-pressed={soundEnabled}
          onClick={() => setSoundEnabled((prev) => !prev)}
        >
          Sound: {soundEnabled ? "On" : "Off"}
        </button>
      </header>

      <div className="plinko-layout">
        <section className="panel bet-panel plinko-controls-panel">
          <h2>Drop Settings</h2>
          <p className="balance-line">
            Your balance{" "}
            <strong>
              {!isAuthenticated
                ? "Guest"
                : balance == null
                ? "Unavailable"
                : `${Number(balance).toLocaleString()} credits`}
            </strong>
          </p>

          <form id="plinko-form" onSubmit={handleDrop}>
            <div className="control-block">
              <div className="bet-label-row">
                <label htmlFor="plinko-bet">Bet Amount</label>
                <span className="max-bet-hint">Max {Number(maxBet).toLocaleString()}</span>
              </div>
              <input
                id="plinko-bet"
                type="number"
                min="1"
                max={maxBet}
                step="1"
                value={bet}
                onChange={(event) => setBet(event.target.value)}
                disabled={!isAuthenticated || !gameEnabled}
                required
              />
              <div className="bet-modifiers">
                <button
                  type="button"
                  disabled={!isAuthenticated || !gameEnabled}
                  onClick={() => setBet(String(adjustBetValue(bet, 0.5, { max: maxBet, balance })))}
                >
                  ½
                </button>
                <button
                  type="button"
                  disabled={!isAuthenticated || !gameEnabled}
                  onClick={() => setBet(String(adjustBetValue(bet, 2, { max: maxBet, balance })))}
                >
                  2×
                </button>
                <button
                  type="button"
                  disabled={!isAuthenticated || !gameEnabled}
                  onClick={() => setBet("1")}
                >
                  Min
                </button>
                <button
                  type="button"
                  disabled={!isAuthenticated || !gameEnabled || !balance}
                  onClick={() =>
                    setBet(String(Math.max(1, Math.min(maxBet, Math.floor(Number(balance || 1))))))
                  }
                >
                  Max
                </button>
              </div>
            </div>

            <div className="control-block">
              <span className="control-label">Risk Level</span>
              <div className="segmented-control" role="group" aria-label="Risk level">
                {RISK_LEVELS.map((level) => (
                  <button
                    key={level}
                    type="button"
                    aria-pressed={risk === level}
                    disabled={controlsLocked}
                    onClick={() => setRisk(level)}
                  >
                    {RISK_LABELS[level]}
                  </button>
                ))}
              </div>
            </div>

            <div className="control-block">
              <span className="control-label">Peg Rows</span>
              <div className="segmented-control" role="group" aria-label="Peg rows">
                {SUPPORTED_ROWS.map((rowCount) => (
                  <button
                    key={rowCount}
                    type="button"
                    aria-pressed={rows === rowCount}
                    disabled={controlsLocked}
                    onClick={() => setRows(rowCount)}
                  >
                    {rowCount}
                  </button>
                ))}
              </div>
            </div>

            {isAuthenticated ? (
              <button
                type="submit"
                id="drop-button"
                disabled={submitting || !gameEnabled}
              >
                {submitting ? "Dropping..." : "Drop Ball"}
              </button>
            ) : (
              <div className="guest-actions">
                <Link className="button-primary guest-login-link" to="/login">
                  Log in to Play
                </Link>
                <button type="button" onClick={handlePreviewDrop}>
                  Preview Drop
                </button>
              </div>
            )}
          </form>

          {controlsLocked && (
            <p className="board-lock-hint">
              {activeBallCount} {activeBallCount === 1 ? "ball" : "balls"} in play — wait for landing to change rows or risk.
            </p>
          )}
        </section>

        <section className={`panel plinko-board-panel ${lastOutcomeClass}`}>
          <div className="board-topbar">
            <p id="plinko-message" className={messageClass} role="status">
              {message}
            </p>
            <div className="recent-pills" aria-label="Recent multipliers">
              {recentDrops.slice(0, 7).map((drop) => (
                <span
                  key={drop.gameId}
                  className={`multiplier-pill tier-${getBucketTier(drop.multiplier)}`}
                  title={`Bet ${drop.bet} → Payout ${drop.payout}`}
                >
                  {formatMultiplier(drop.multiplier)}
                </span>
              ))}
            </div>
          </div>

          <div className="plinko-canvas-wrap" ref={boardWrapRef}>
            <canvas
              ref={canvasRef}
              className="plinko-canvas"
              aria-label={`Plinko board with ${rows} rows and ${RISK_LABELS[risk]} risk`}
            />
          </div>

          <div className="round-summary plinko-summary">
            <p>
              Bet <strong>{lastDrop ? lastDrop.bet.toLocaleString() : "-"}</strong>
            </p>
            <p>
              Multiplier{" "}
              <strong className={lastDrop ? lastAmountClass : ""}>
                {lastDrop ? formatMultiplier(lastDrop.multiplier) : "-"}
              </strong>
            </p>
            <p>
              Payout <strong>{lastDrop ? lastDrop.payout.toLocaleString() : "-"}</strong>
            </p>
            <p>
              Net{" "}
              <strong className={lastDrop ? lastAmountClass : ""}>
                {lastDrop
                  ? `${lastDrop.netResult > 0 ? "+" : ""}${lastDrop.netResult.toLocaleString()}`
                  : "-"}
              </strong>
            </p>
          </div>
        </section>
      </div>

      {isAuthenticated && (
        <section className="panel plinko-history-panel">
          <header className="panel-heading">
            <h2>Recent Drops</h2>
            <span className="history-count">{recentDrops.length} shown</span>
          </header>
          {recentDrops.length === 0 ? (
            <p className="empty-drops">No Plinko drops recorded yet. Drop a ball above to start!</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Config</th>
                    <th>Bet</th>
                    <th>Multiplier</th>
                    <th>Payout</th>
                    <th>Net</th>
                  </tr>
                </thead>
                <tbody>
                  {recentDrops.map((drop) => (
                    <tr key={drop.gameId}>
                      <td>#{drop.gameId}</td>
                      <td>
                        {RISK_LABELS[drop.risk] || drop.risk} · {drop.rows} rows
                      </td>
                      <td>{Number(drop.bet).toLocaleString()}</td>
                      <td>
                        <span className={`multiplier-pill tier-${getBucketTier(drop.multiplier)}`}>
                          {formatMultiplier(drop.multiplier)}
                        </span>
                      </td>
                      <td>{Number(drop.payout).toLocaleString()}</td>
                      <td
                        className={
                          drop.netResult > 0
                            ? "amount-positive"
                            : drop.netResult < 0
                            ? "amount-negative"
                            : "amount-neutral"
                        }
                      >
                        {drop.netResult > 0 ? "+" : ""}
                        {Number(drop.netResult).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
