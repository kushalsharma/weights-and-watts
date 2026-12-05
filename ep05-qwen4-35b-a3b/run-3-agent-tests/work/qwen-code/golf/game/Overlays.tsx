'use client';

import { HOLES, PAR_TOTAL } from './course';
import { useGame } from './store';

function scoreName(diff: number): string {
  if (diff <= -3) return 'Albatross! 🦅';
  if (diff === -2) return 'Eagle! 🦅';
  if (diff === -1) return 'Birdie! 🐦';
  if (diff === 0) return 'Par 👍';
  if (diff === 1) return 'Bogey';
  if (diff === 2) return 'Double bogey';
  return `+${diff}`;
}

export default function Overlays() {
  const phase = useGame((s) => s.phase);
  const holeIndex = useGame((s) => s.holeIndex);
  const strokes = useGame((s) => s.strokes);
  const scores = useGame((s) => s.scores);
  const nextHole = useGame((s) => s.nextHole);
  const restart = useGame((s) => s.restart);

  if (phase === 'sunk') {
    const hole = HOLES[holeIndex];
    const diff = strokes - hole.par;
    const isLast = holeIndex >= HOLES.length - 1;
    return (
      <div className="overlay">
        <div className="overlay-card">
          <h2>
            Hole {holeIndex + 1} complete — {hole.name}
          </h2>
          <p className="overlay-score">
            {strokes} stroke{strokes === 1 ? '' : 's'} · par {hole.par} ·{' '}
            <strong>{scoreName(diff)}</strong>
          </p>
          <button className="btn" onClick={nextHole}>
            {isLast ? 'See scorecard →' : 'Next hole →'}
          </button>
        </div>
      </div>
    );
  }

  if (phase === 'gameover') {
    const total = scores.reduce((a: number, s) => a + (s ?? 0), 0);
    const diff = total - PAR_TOTAL;
    return (
      <div className="overlay">
        <div className="overlay-card">
          <h2>🏆 Round over!</h2>
          <table className="scorecard">
            <thead>
              <tr>
                <th>Hole</th>
                {HOLES.map((_, i) => (
                  <th key={i}>{i + 1}</th>
                ))}
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Par</td>
                {HOLES.map((h, i) => (
                  <td key={i}>{h.par}</td>
                ))}
                <td>{PAR_TOTAL}</td>
              </tr>
              <tr>
                <td>You</td>
                {HOLES.map((h, i) => (
                  <td
                    key={i}
                    className={
                      scores[i] !== null && scores[i]! < h.par ? 'under' : scores[i] !== null && scores[i]! > h.par ? 'over' : ''
                    }
                  >
                    {scores[i] ?? '—'}
                  </td>
                ))}
                <td className="total">
                  {total} ({diff === 0 ? 'E' : diff > 0 ? `+${diff}` : String(diff)})
                </td>
              </tr>
            </tbody>
          </table>
          <p className="overlay-score">
            {diff < 0
              ? 'Under par — amazing putting!'
              : diff === 0
                ? 'Right on par — solid round!'
                : 'Keep practicing those putts!'}
          </p>
          <button className="btn" onClick={restart}>
            ↺ Play again
          </button>
        </div>
      </div>
    );
  }

  return null;
}