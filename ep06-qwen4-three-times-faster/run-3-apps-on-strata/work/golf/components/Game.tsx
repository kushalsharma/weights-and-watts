"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { HOLES } from "@/lib/courses";
import {
  makeBall,
  resetBall,
  type BallState,
  type Phase,
} from "@/lib/physics";

const Scene = dynamic(() => import("./Scene"), {
  ssr: false,
  loading: () => <div className="scene-loading">Loading course…</div>,
});

function scoreLabel(diff: number): string {
  if (diff <= -3) return "Albatross!";
  if (diff === -2) return "Eagle!";
  if (diff === -1) return "Birdie!";
  if (diff === 0) return "Par";
  if (diff === 1) return "Bogey";
  if (diff === 2) return "Double Bogey";
  return `+${diff}`;
}

export default function Game() {
  const [holeIndex, setHoleIndex] = useState(0);
  const [strokes, setStrokes] = useState(0);
  const [results, setResults] = useState<(number | null)[]>(() =>
    HOLES.map(() => null)
  );
  const [phase, setPhase] = useState<Phase>("aim");
  const [message, setMessage] = useState<{ text: string; id: number } | null>(
    null
  );

  const hole = HOLES[holeIndex];
  const ballRef = useRef<BallState>(
    makeBall(HOLES[0].tee[0], HOLES[0].tee[1], HOLES[0])
  );
  const shotStartRef = useRef({ x: HOLES[0].tee[0], z: HOLES[0].tee[1] });
  const strokesRef = useRef(0);

  const showMessage = useCallback((text: string) => {
    setMessage({ text, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(null), 2600);
    return () => clearTimeout(t);
  }, [message]);

  const addStroke = useCallback(() => {
    strokesRef.current += 1;
    setStrokes(strokesRef.current);
  }, []);

  const handleShot = useCallback(() => {
    addStroke();
    setPhase("rolling");
  }, [addStroke]);

  const handleSplash = useCallback(() => {
    const start = shotStartRef.current;
    resetBall(ballRef.current, start.x, start.z, hole);
    addStroke(); // penalty stroke
    setPhase("aim");
    showMessage("Splash! Back to where you shot from (+1 penalty)");
  }, [hole, addStroke, showMessage]);

  const handleSunk = useCallback(() => setPhase("sunk"), []);
  const handleStopped = useCallback(() => setPhase("aim"), []);

  const handleHoleComplete = useCallback(() => {
    setResults((prev) => {
      const next = [...prev];
      next[holeIndex] = strokesRef.current;
      return next;
    });
    setPhase("card");
  }, [holeIndex]);

  const startHole = useCallback((index: number) => {
    const h = HOLES[index];
    resetBall(ballRef.current, h.tee[0], h.tee[1], h);
    shotStartRef.current = { x: h.tee[0], z: h.tee[1] };
    strokesRef.current = 0;
    setStrokes(0);
    setHoleIndex(index);
    setPhase("aim");
  }, []);

  const handleNextHole = useCallback(() => {
    if (holeIndex + 1 >= HOLES.length) {
      setPhase("final");
    } else {
      startHole(holeIndex + 1);
    }
  }, [holeIndex, startHole]);

  const handlePlayAgain = useCallback(() => {
    setResults(HOLES.map(() => null));
    startHole(0);
  }, [startHole]);

  const parTotal = HOLES.reduce((a, h) => a + h.par, 0);
  const scoreTotal = results.reduce((a: number, r) => a + (r ?? 0), 0);

  return (
    <div className="game-root">
      <Scene
        hole={hole}
        holeIndex={holeIndex}
        phase={phase}
        ballRef={ballRef}
        shotStartRef={shotStartRef}
        onShot={handleShot}
        onSplash={handleSplash}
        onSunk={handleSunk}
        onStopped={handleStopped}
        onHoleComplete={handleHoleComplete}
      />

      <div className="hud hud-top-left">
        <div className="hud-hole">
          Hole {holeIndex + 1}
          <span className="hud-name"> · {hole.name}</span>
        </div>
        <div className="hud-stats">
          <span className="hud-chip">Par {hole.par}</span>
          <span className="hud-chip hud-chip-strokes">Strokes: {strokes}</span>
        </div>
      </div>

      <div className="hud hud-top-right">
        Drag back from the ball to aim — longer drag, harder shot.
        <br />
        Drag elsewhere to orbit · scroll to zoom.
      </div>

      {message && (
        <div className="toast" key={message.id}>
          {message.text}
        </div>
      )}

      {(phase === "card" || phase === "final") && (
        <div className="overlay">
          <div className="scorecard">
            <h2>
              {phase === "final"
                ? "Final Scorecard"
                : `Hole ${holeIndex + 1} complete!`}
            </h2>
            {phase === "card" && (
              <p className="score-caption">
                {strokes} stroke{strokes === 1 ? "" : "s"} on {hole.name} (par{" "}
                {hole.par}) — {scoreLabel(strokes - hole.par)}
              </p>
            )}
            <table>
              <thead>
                <tr>
                  <th>Hole</th>
                  <th>Par</th>
                  <th>Score</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {HOLES.map((h, i) => {
                  const r = results[i];
                  return (
                    <tr key={i} className={i === holeIndex ? "row-current" : ""}>
                      <td>{i + 1}</td>
                      <td>{h.par}</td>
                      <td>{r ?? "—"}</td>
                      <td className="score-label">
                        {r !== null ? scoreLabel(r - h.par) : ""}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              {phase === "final" && (
                <tfoot>
                  <tr>
                    <td>Total</td>
                    <td>{parTotal}</td>
                    <td>{scoreTotal}</td>
                    <td className="score-label">
                      {scoreLabel(scoreTotal - parTotal)}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
            <button
              className="btn"
              onClick={phase === "final" ? handlePlayAgain : handleNextHole}
            >
              {phase === "final"
                ? "Play again"
                : holeIndex + 1 >= HOLES.length
                  ? "See final score"
                  : "Next hole"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}