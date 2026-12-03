import { useState, useEffect, useRef, useCallback } from "react";
import { soundFx } from "../../../lib/soundFx";
import { useOS } from "../../../store/useOS";
import { API_URL } from "../../../lib/config";
import { getEffectiveChatName, saveChatName } from "../../../lib/chatSession";
import GameConfirmModal from "./GameConfirmModal";
import {
  GIconTrophy,
  GIconSliders,
  GIconCheck,
  GIconFlag,
  GIconRotateRight,
  GIconSmile,
  GIconVolume,
  GIconVolumeMute,
} from "../../icons/GravityIcons";

type Difficulty = "beginner" | "intermediate" | "expert";

interface DifficultyConfig {
  rows: number;
  cols: number;
  mines: number;
  label: string;
}

const DIFFICULTIES: Record<Difficulty, DifficultyConfig> = {
  beginner: { rows: 9, cols: 9, mines: 10, label: "Beginner (9x9 · 10 mines)" },
  intermediate: { rows: 16, cols: 16, mines: 40, label: "Intermediate (16x16 · 40 mines)" },
  expert: { rows: 16, cols: 30, mines: 99, label: "Expert (16x30 · 99 mines)" },
};

interface Cell {
  row: number;
  col: number;
  isMine: boolean;
  revealed: boolean;
  flagged: boolean;
  neighborMines: number;
  exploded?: boolean;
}

const NUMBER_COLORS: Record<number, string> = {
  1: "text-blue-400 font-extrabold",
  2: "text-emerald-400 font-extrabold",
  3: "text-rose-400 font-extrabold",
  4: "text-purple-400 font-extrabold",
  5: "text-amber-400 font-extrabold",
  6: "text-cyan-400 font-extrabold",
  7: "text-pink-400 font-extrabold",
  8: "text-red-500 font-black",
};

// Procedural Audio Engine for Minesweeper
function useMinesAudio(enabled: boolean) {
  const ctxRef = useRef<AudioContext | null>(null);

  const getCtx = () => {
    if (!enabled || typeof window === "undefined") return null;
    if (!ctxRef.current) {
      try {
        const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
        ctxRef.current = new AudioContextClass();
      } catch {
        return null;
      }
    }
    if (ctxRef.current.state === "suspended") ctxRef.current.resume().catch(() => {});
    return ctxRef.current;
  };

  const tone = (freq: number, dur: number, type: OscillatorType = "sine", gainVal = 0.08, delay = 0) => {
    const ctx = getCtx();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      const t = ctx.currentTime + delay;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(gainVal, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur);
    } catch {}
  };

  return {
    dig: () => tone(480, 0.05, "triangle", 0.06),
    flag: () => {
      tone(600, 0.04, "sine", 0.05);
      tone(800, 0.06, "sine", 0.06, 0.02);
    },
    chord: () => {
      tone(400, 0.08, "sine", 0.06);
      tone(500, 0.08, "sine", 0.06, 0.04);
      tone(600, 0.1, "sine", 0.07, 0.08);
    },
    explode: () => {
      tone(180, 0.35, "sawtooth", 0.12);
      tone(90, 0.5, "sawtooth", 0.14, 0.08);
    },
    win: () => {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        tone(f, 0.25, "sine", 0.09, i * 0.08);
      });
    },
  };
}

export default function MinesweeperRetro({
  onOpenLeaderboard,
  onPlayingChange,
  externalPaused = false,
}: {
  onOpenLeaderboard?: () => void;
  onPlayingChange?: (playing: boolean) => void;
  externalPaused?: boolean;
}) {
  const { notify } = useOS();
  const [diff, setDiff] = useState<Difficulty>("beginner");
  const config = DIFFICULTIES[diff];

  const [grid, setGrid] = useState<Cell[][]>([]);
  const [status, setStatus] = useState<"idle" | "playing" | "won" | "lost">("idle");
  const [pendingAction, setPendingAction] = useState<
    { type: "restart" } | { type: "difficulty"; nextDiff: Difficulty } | null
  >(null);
  const [flagsLeft, setFlagsLeft] = useState(config.mines);
  const [elapsed, setElapsed] = useState(0);
  const [flagMode, setFlagMode] = useState(false);
  const [faceState, setFaceState] = useState<"normal" | "surprised" | "won" | "lost">("normal");
  const [soundOn, setSoundOn] = useState(() => localStorage.getItem("os_mines_sound") !== "off");

  // Persistent Best Time per difficulty
  const [bestTime, setBestTime] = useState<number | null>(() => {
    try {
      const saved = localStorage.getItem(`os_mines_best_${diff}`);
      return saved ? parseInt(saved, 10) : null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    try {
      const saved = localStorage.getItem(`os_mines_best_${diff}`);
      setBestTime(saved ? parseInt(saved, 10) : null);
    } catch {
      setBestTime(null);
    }
  }, [diff]);

  // Leaderboard submission dialog
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [playerName, setPlayerName] = useState(() => getEffectiveChatName());
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isLongPressRef = useRef(false);
  const sfx = useMinesAudio(soundOn);

  useEffect(() => {
    localStorage.setItem("os_mines_sound", soundOn ? "on" : "off");
  }, [soundOn]);

  useEffect(() => {
    onPlayingChange?.(status === "playing");
    return () => onPlayingChange?.(false);
  }, [status, onPlayingChange]);

  const initBoard = useCallback((difficultyKey: Difficulty) => {
    const cfg = DIFFICULTIES[difficultyKey];
    const initialGrid: Cell[][] = [];
    for (let r = 0; r < cfg.rows; r++) {
      const row: Cell[] = [];
      for (let c = 0; c < cfg.cols; c++) {
        row.push({
          row: r,
          col: c,
          isMine: false,
          revealed: false,
          flagged: false,
          neighborMines: 0,
        });
      }
      initialGrid.push(row);
    }
    setGrid(initialGrid);
    setStatus("idle");
    setFlagsLeft(cfg.mines);
    setElapsed(0);
    setFaceState("normal");
    setShowSubmitModal(false);
    setSubmitted(false);
    if (timerRef.current) clearInterval(timerRef.current);
  }, []);

  useEffect(() => {
    initBoard(diff);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [diff, initBoard]);

  // Timer runner (pauses while confirmation warning modal is open)
  useEffect(() => {
    if (status === "playing" && !pendingAction && !externalPaused) {
      timerRef.current = setInterval(() => {
        setElapsed((e) => Math.min(999, e + 1));
      }, 1000);
    } else if (timerRef.current) {
      clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [status, pendingAction, externalPaused]);

  const requestRestart = () => {
    if (status === "playing") {
      setPendingAction({ type: "restart" });
      return;
    }
    initBoard(diff);
  };

  const requestDifficultyChange = (nextDiff: Difficulty) => {
    if (nextDiff === diff) return;
    if (status === "playing") {
      setPendingAction({ type: "difficulty", nextDiff });
      return;
    }
    setDiff(nextDiff);
  };

  const handleConfirmPendingAction = () => {
    if (!pendingAction) return;
    const action = pendingAction;
    setPendingAction(null);
    if (action.type === "difficulty") {
      setDiff(action.nextDiff);
    } else {
      initBoard(diff);
    }
  };

  // Place mines ensuring first clicked cell is always safe
  const placeMines = (firstR: number, firstC: number, board: Cell[][]) => {
    const cfg = config;
    let placed = 0;
    while (placed < cfg.mines) {
      const r = Math.floor(Math.random() * cfg.rows);
      const c = Math.floor(Math.random() * cfg.cols);
      // Guarantee safe spot + 3x3 surrounding radius for comfortable start
      const isNeighbor = Math.abs(r - firstR) <= 1 && Math.abs(c - firstC) <= 1;
      if (!board[r][c].isMine && !isNeighbor) {
        board[r][c].isMine = true;
        placed++;
      }
    }

    // Calculate neighboring mine counts
    for (let r = 0; r < cfg.rows; r++) {
      for (let c = 0; c < cfg.cols; c++) {
        if (board[r][c].isMine) continue;
        let count = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr >= 0 && nr < cfg.rows && nc >= 0 && nc < cfg.cols) {
              if (board[nr][nc].isMine) count++;
            }
          }
        }
        board[r][c].neighborMines = count;
      }
    }
  };

  // Toggle flag on cell
  const toggleFlag = (r: number, c: number, e?: React.MouseEvent | React.TouchEvent) => {
    if (e && "preventDefault" in e) e.preventDefault();
    if (status === "won" || status === "lost") return;

    const currentGrid = grid.map((row) => row.map((cell) => ({ ...cell })));
    const target = currentGrid[r][c];

    if (target.revealed) return;

    sfx.flag();
    if (typeof navigator !== "undefined" && navigator.vibrate) {
      navigator.vibrate(25);
    }

    if (target.flagged) {
      target.flagged = false;
      setFlagsLeft((f) => f + 1);
    } else {
      if (flagsLeft <= 0) return;
      target.flagged = true;
      setFlagsLeft((f) => f - 1);
    }

    setGrid(currentGrid);
  };

  // Batch Reveal cell cascade (single pass for instant responsiveness and chording)
  const revealCells = (initialCoords: [number, number][]) => {
    if (status === "won" || status === "lost") return;

    let currentGrid = grid.map((row) => row.map((cell) => ({ ...cell })));

    // First click: generate mines safely
    if (status === "idle" && initialCoords.length > 0) {
      placeMines(initialCoords[0][0], initialCoords[0][1], currentGrid);
      setStatus("playing");
    }

    const validTargets = initialCoords.filter(([r, c]) => {
      const cell = currentGrid[r]?.[c];
      return cell && !cell.flagged && !cell.revealed;
    });

    if (validTargets.length === 0) return;

    // Check if any target is a mine
    const hitMine = validTargets.find(([r, c]) => currentGrid[r][c].isMine);
    if (hitMine) {
      // Stepped on a mine!
      currentGrid[hitMine[0]][hitMine[1]].exploded = true;
      currentGrid.forEach((row) =>
        row.forEach((cell) => {
          if (cell.isMine) cell.revealed = true;
        })
      );
      setGrid(currentGrid);
      setStatus("lost");
      setFaceState("lost");
      sfx.explode();
      if (typeof navigator !== "undefined" && navigator.vibrate) {
        navigator.vibrate([60, 40, 100]);
      }
      notify("Mine Detonated!", `You survived ${elapsed} seconds in ${config.label}.`, "warning");
      return;
    }

    sfx.dig();

    // High performance $O(N)$ BFS flood fill
    const queue: [number, number][] = [];
    for (const [tr, tc] of validTargets) {
      currentGrid[tr][tc].revealed = true;
      queue.push([tr, tc]);
    }

    let head = 0;
    while (head < queue.length) {
      const [currR, currC] = queue[head++];
      const cell = currentGrid[currR][currC];

      if (cell.neighborMines === 0) {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = currR + dr;
            const nc = currC + dc;
            if (nr >= 0 && nr < config.rows && nc >= 0 && nc < config.cols) {
              const neighbor = currentGrid[nr][nc];
              if (!neighbor.revealed && !neighbor.flagged && !neighbor.isMine) {
                neighbor.revealed = true;
                if (neighbor.neighborMines === 0) {
                  queue.push([nr, nc]);
                }
              }
            }
          }
        }
      }
    }

    // Check victory condition
    let unrevealedSafeCells = 0;
    currentGrid.forEach((row) =>
      row.forEach((cell) => {
        if (!cell.isMine && !cell.revealed) unrevealedSafeCells++;
      })
    );

    setGrid(currentGrid);

    if (unrevealedSafeCells === 0) {
      const finalTime = Math.max(1, elapsed);
      setStatus("won");
      setFaceState("won");
      setFlagsLeft(0);
      setShowSubmitModal(true);
      sfx.win();
      notify("Clear Victory!", `All mines defused in ${finalTime}s!`, "success");

      // Save Best Time locally
      if (!bestTime || finalTime < bestTime) {
        setBestTime(finalTime);
        try {
          localStorage.setItem(`os_mines_best_${diff}`, String(finalTime));
        } catch {}
      }

      // Auto-submit victory clear time in real-time
      const cleanName = getEffectiveChatName();
      saveChatName(cleanName);
      const timeStr = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

      fetch(`${API_URL}/api/games/leaderboard`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          game: "minesweeper",
          player: cleanName,
          score: finalTime,
          details: `${config.label.split(" ")[0]} Clear (${finalTime}s)`,
          time: timeStr,
          ts: Date.now(),
        }),
      })
        .then((r) => {
          if (r.ok) setSubmitted(true);
        })
        .catch(() => {});
    }
  };

  const revealCell = (r: number, c: number) => {
    revealCells([[r, c]]);
  };

  // Chording: clicking an already revealed cell whose neighbor flags match
  const handleChord = (r: number, c: number) => {
    const cell = grid[r][c];
    if (!cell.revealed || cell.neighborMines === 0) return;

    let flagCount = 0;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < config.rows && nc >= 0 && nc < config.cols) {
          if (grid[nr][nc].flagged) flagCount++;
        }
      }
    }

    if (flagCount === cell.neighborMines) {
      sfx.chord();
      const neighborsToReveal: [number, number][] = [];
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < config.rows && nc >= 0 && nc < config.cols) {
            if (!grid[nr][nc].revealed && !grid[nr][nc].flagged) {
              neighborsToReveal.push([nr, nc]);
            }
          }
        }
      }
      if (neighborsToReveal.length > 0) {
        revealCells(neighborsToReveal);
      }
    }
  };

  const handleCellClick = (r: number, c: number) => {
    if (isLongPressRef.current) {
      isLongPressRef.current = false;
      return;
    }
    if (flagMode) {
      toggleFlag(r, c);
    } else {
      const cell = grid[r][c];
      if (cell.revealed) {
        handleChord(r, c);
      } else {
        revealCell(r, c);
      }
    }
  };

  // Mobile Touch Long Press to Flag
  const handleTouchStart = (r: number, c: number) => {
    isLongPressRef.current = false;
    longPressTimerRef.current = setTimeout(() => {
      isLongPressRef.current = true;
      toggleFlag(r, c);
    }, 280);
  };

  const handleTouchEnd = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  // Submit high score to backend
  const handleSubmitScore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!playerName.trim() || submitting) return;

    setSubmitting(true);
    const cleanName = playerName.trim() || getEffectiveChatName();
    saveChatName(cleanName);
    localStorage.setItem("os_player_name", cleanName);
    const finalTime = Math.max(1, elapsed);
    const timeStr = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

    if (!bestTime || finalTime < bestTime) {
      setBestTime(finalTime);
      try {
        localStorage.setItem(`os_mines_best_${diff}`, String(finalTime));
      } catch {}
    }

    try {
      const res = await fetch(`${API_URL}/api/games/leaderboard`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          game: "minesweeper",
          player: cleanName,
          score: finalTime,
          details: `${config.label.split(" ")[0]} Clear (${finalTime}s)`,
          time: timeStr,
          ts: Date.now(),
        }),
      });

      if (res.ok) {
        setSubmitted(true);
        notify("Score Recorded!", `Your ${finalTime}s record was posted to the Arcade Leaderboard!`, "success");
        if (onOpenLeaderboard) {
          setTimeout(onOpenLeaderboard, 1200);
        }
      } else {
        setSubmitted(true);
        notify("Saved Locally!", `Your ${finalTime}s record is saved on this device.`, "success");
      }
    } catch {
      setSubmitted(true);
      notify("Saved Locally!", `Your ${finalTime}s record is saved on this device.`, "success");
    }
    setSubmitting(false);
  };

  // Dynamic responsive cell sizing: computes optimal cell size to fit cleanly on screen
  const getCellSizeClass = () => {
    if (diff === "beginner") return "w-8 h-8 sm:w-9 sm:h-9 text-xs sm:text-sm";
    if (diff === "intermediate") return "w-6 h-6 sm:w-7 sm:h-7 text-[10px] sm:text-xs";
    return "w-5 h-5 sm:w-6 sm:h-6 text-[9px] sm:text-[10px]";
  };

  return (
    <div className="flex flex-col items-center justify-start min-h-full p-3 sm:p-4 pb-14 sm:pb-20 select-none h-full overflow-y-auto thin-scroll">
      {/* Top Controls Bar */}
      <div className="w-full max-w-xl flex flex-wrap items-center justify-between gap-2 mb-3 bg-white/5 border border-white/10 rounded-2xl px-3 py-2 backdrop-blur-md shrink-0">
        <div className="flex items-center gap-1.5 text-xs">
          <GIconSliders size={14} className="text-accent" />
          <span className="text-white/60 font-semibold hidden xs:inline">Difficulty:</span>
          {(["beginner", "intermediate", "expert"] as Difficulty[]).map((d) => (
            <button
              key={d}
              onClick={() => requestDifficultyChange(d)}
              className={`px-2 py-0.5 rounded-lg text-[10.5px] font-semibold capitalize transition cursor-pointer ${
                diff === d
                  ? "bg-accent text-accent-contrast shadow-sm"
                  : "bg-white/5 hover:bg-white/10 text-white/70 hover:text-white"
              }`}
            >
              {d}
            </button>
          ))}
          <div
            className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/15 border border-amber-500/25 text-[10.5px] text-amber-300 font-mono font-bold ml-1"
            title="Personal Best Time on this difficulty"
          >
            <GIconTrophy size={11} className="text-amber-400" />
            <span>{bestTime !== null ? `${bestTime}s` : "--"}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Audio Toggle */}
          <button
            onClick={() => setSoundOn(!soundOn)}
            className="p-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-white/70 hover:text-white transition cursor-pointer"
            title={soundOn ? "Mute" : "Unmute"}
          >
            {soundOn ? <GIconVolume size={14} /> : <GIconVolumeMute size={14} className="text-white/40" />}
          </button>

          {/* Mode Toggle between Dig and Flag */}
          <button
            onClick={() => {
              soundFx.playClick();
              setFlagMode(!flagMode);
            }}
            className={`px-2.5 py-1 rounded-xl text-xs flex items-center gap-1.5 font-semibold transition cursor-pointer ${
              flagMode
                ? "bg-rose-500 text-white shadow-md shadow-rose-500/30 ring-2 ring-rose-400/50"
                : "bg-white/10 hover:bg-white/15 text-white/80"
            }`}
            title="Toggle click mode between Dig and Flag"
          >
            <GIconFlag size={12} className={flagMode ? "text-white" : "text-rose-400"} />
            <span>{flagMode ? "Mode: Flag 🚩" : "Mode: Dig ⛏️"}</span>
          </button>

          {onOpenLeaderboard && (
            <button
              onClick={onOpenLeaderboard}
              className="px-2.5 py-1 rounded-xl text-xs flex items-center gap-1 font-semibold bg-amber-500/20 border border-amber-500/30 text-amber-300 hover:bg-amber-500/30 transition cursor-pointer"
              title="View Global Arcade High Scores"
            >
              <GIconTrophy size={13} />
              <span className="hidden xs:inline">Scores</span>
            </button>
          )}
        </div>
      </div>

      {/* Retro Arcade Board Enclosure */}
      <div className="bg-[#181d29] p-3 rounded-2xl border-4 border-slate-700/80 shadow-2xl inline-flex flex-col items-center max-w-full overflow-x-auto thin-scroll shrink-0">
        {/* Header: Digital LED Mines Count, Smiley Face, Digital LED Timer */}
        <div className="w-full flex items-center justify-between px-3 py-2 mb-3 bg-[#0d1017] rounded-xl border border-white/10">
          {/* Mines remaining counter */}
          <div className="bg-black/90 px-2.5 py-1 rounded-lg border border-rose-950/80 font-mono text-xl font-black text-rose-500 tracking-widest shadow-inner drop-shadow-[0_0_8px_rgba(244,63,94,0.4)]">
            {String(Math.max(-99, flagsLeft)).padStart(3, "0")}
          </div>

          {/* Reset / Smiley Status Button */}
          <button
            onClick={requestRestart}
            onMouseDown={() => setFaceState("surprised")}
            onMouseUp={() => setFaceState(status === "won" ? "won" : status === "lost" ? "lost" : "normal")}
            className="w-10 h-10 rounded-xl bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 hover:brightness-110 active:scale-95 flex items-center justify-center shadow-lg border-2 border-amber-600 transition text-slate-950 cursor-pointer"
            title="End / Restart Game"
          >
            {faceState === "won" ? (
              <GIconTrophy size={20} className="text-slate-950" />
            ) : faceState === "lost" ? (
              <GIconRotateRight size={20} className="text-slate-950" />
            ) : (
              <GIconSmile size={20} className="text-slate-950" />
            )}
          </button>

          {/* Elapsed Timer */}
          <div className="bg-black/90 px-2.5 py-1 rounded-lg border border-rose-950/80 font-mono text-xl font-black text-rose-500 tracking-widest shadow-inner drop-shadow-[0_0_8px_rgba(244,63,94,0.4)]">
            {String(elapsed).padStart(3, "0")}
          </div>
        </div>

        {/* Minesweeper Grid */}
        <div
          className="grid gap-[2.5px] bg-slate-950/90 p-2 rounded-xl border border-white/10 select-none overflow-x-auto thin-scroll max-w-full"
          style={{
            gridTemplateColumns: `repeat(${config.cols}, minmax(0, 1fr))`,
          }}
        >
          {grid.map((row, r) =>
            row.map((cell, c) => {
              const isRevealed = cell.revealed;
              const isMine = cell.isMine;
              const isExploded = cell.exploded;

              return (
                <button
                  key={`${r}-${c}`}
                  onClick={() => handleCellClick(r, c)}
                  onContextMenu={(e) => toggleFlag(r, c, e)}
                  onTouchStart={() => handleTouchStart(r, c)}
                  onTouchEnd={handleTouchEnd}
                  disabled={status === "won" || (status === "lost" && !cell.isMine)}
                  className={`${getCellSizeClass()} flex items-center justify-center font-mono font-bold transition-colors duration-100 rounded-[4px] cursor-pointer select-none ${
                    isRevealed
                      ? isMine
                        ? isExploded
                          ? "bg-rose-600 text-white shadow-inner scale-95"
                          : "bg-rose-950/80 text-rose-400"
                        : "bg-[#131722] shadow-inner text-white border border-white/5"
                      : "bg-[#283042] hover:bg-[#343e54] active:bg-[#1e2432] border-t-2 border-l-2 border-white/25 border-b-2 border-r-2 border-black/50 shadow-sm"
                  }`}
                >
                  {isRevealed ? (
                    isMine ? (
                      <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.9)]" />
                    ) : cell.neighborMines > 0 ? (
                      <span className={NUMBER_COLORS[cell.neighborMines]}>
                        {cell.neighborMines}
                      </span>
                    ) : null
                  ) : cell.flagged ? (
                    <GIconFlag size={12} className="text-rose-400 drop-shadow" />
                  ) : null}
                </button>
              );
            })
          )}
        </div>
      </div>

      <p className="text-[10px] text-white/40 mt-2 font-mono text-center">
        Left-click to reveal · Right-click or hold to flag · Click revealed numbers to chord
      </p>

      {/* End / Restart Confirmation Warning */}
      <GameConfirmModal
        open={pendingAction !== null}
        title={pendingAction?.type === "difficulty" ? "Change Difficulty?" : "End Current Game?"}
        message={
          pendingAction?.type === "difficulty"
            ? `Switching to ${pendingAction.nextDiff} will end your current Minesweeper game (${elapsed}s elapsed).`
            : `Your Minesweeper match (${elapsed}s elapsed) is still in progress. Ending now will reset the minefield.`
        }
        confirmLabel={pendingAction?.type === "difficulty" ? "Switch & Reset" : "End Game"}
        cancelLabel="Keep Playing"
        onConfirm={handleConfirmPendingAction}
        onCancel={() => setPendingAction(null)}
      />

      {/* Game Over / Victory Modal */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4 animate-in fade-in duration-200">
          <div className="bg-[#181e2b] border border-white/15 rounded-2xl p-6 max-w-sm w-full shadow-2xl text-center">
            <div className="w-12 h-12 rounded-2xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center mx-auto mb-3 text-amber-300">
              <GIconTrophy size={26} />
            </div>
            <h3 className="text-lg font-bold text-white mb-1">Minefield Defused!</h3>
            <p className="text-white/60 text-xs mb-4">
              All mines cleared in <span className="text-emerald-400 font-bold">{elapsed}s</span> on{" "}
              <span className="text-accent font-semibold">{config.label.split(" ")[0]}</span>!
            </p>

            {submitted ? (
              <div className="p-3 bg-emerald-500/15 border border-emerald-500/30 rounded-xl text-emerald-300 text-xs flex items-center justify-center gap-2 font-medium">
                <GIconCheck size={16} />
                <span>Score posted to Global Leaderboard!</span>
              </div>
            ) : (
              <form onSubmit={handleSubmitScore} className="space-y-3">
                <div className="text-left">
                  <label className="text-[11px] font-medium text-white/70 block mb-1">Your Pilot Call-Sign:</label>
                  <input
                    type="text"
                    maxLength={20}
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    placeholder="Enter call-sign"
                    className="w-full px-3 py-2 bg-black/40 border border-white/10 rounded-xl text-white text-xs outline-none focus:border-[#0091ff] focus:ring-2 focus:ring-[#0091ff]/40 transition-all font-mono"
                    required
                  />
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowSubmitModal(false)}
                    className="flex-1 py-2 rounded-xl text-xs bg-white/5 hover:bg-white/10 text-white/70 transition cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 py-2 rounded-xl text-xs font-bold bg-accent hover:brightness-110 active:scale-95 text-accent-contrast shadow-lg shadow-accent/25 transition flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {submitting ? "Posting..." : "Post Score"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
