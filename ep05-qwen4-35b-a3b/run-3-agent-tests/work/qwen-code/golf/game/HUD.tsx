'use client';

import { useEffect } from 'react';
import { HOLES, PAR_TOTAL } from './course';
import { useGame, usePower } from './store';

function PowerBar() {
  const aiming = usePower((s) => s.aiming);
  const power = usePower((s) => s.power);
  if (!aiming) return null;
  const hue = 120 * (1 - power);
  return (
    <div className="power-bar">
      <div className="power-label">Power</div>
      <div className="power-track">
        <div
          className="power-fill"
          style={{ width: `${Math.round(power * 100)}%`, background: `hsl(${hue}, 90%, 50%)` }}
        />
      </div>
    </div>
  );
}

export default function HUD() {
  const holeIndex = useGame((s) => s.holeIndex);
  const strokes = useGame((s) => s.strokes);
  const scores = useGame((s) => s.scores);
  const toast = useGame((s) => s.toast);
  const clearToast = useGame((s) => s.clearToast);

  const hole = HOLES[holeIndex];
  const completed = scores.filter((s): s is number => s !== null);
  const total = completed.reduce((a, b) => a + b, 0);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => clearToast(), 2800);
    return () => clearTimeout(t);
  }, [toast, clearToast]);

  return (
    <div className="hud">
      <div className="hud-card hud-top-left">
        <div className="hud-hole">
          Hole {holeIndex + 1} <span className="hud-name">· {hole.name}</span>
        </div>
        <div className="hud-row">
          <span>Par {hole.par}</span>
          <span className="hud-strokes">Strokes: {strokes}</span>
        </div>
        <div className="hud-row hud-muted">
          <span>Round: {total}{completed.length > 0 ? ` over ${completed.length} hole${completed.length > 1 ? 's' : ''}` : ''}</span>
          <span>Course par {PAR_TOTAL}</span>
        </div>
      </div>

      <div className="hud-card hud-top-right">
        🏌️ Drag back from the ball, release to shoot
        <br />
        Drag elsewhere to orbit · scroll to zoom
      </div>

      <PowerBar />

      {toast && (
        <div className="toast" key={toast.id}>
          {toast.msg}
        </div>
      )}
    </div>
  );
}