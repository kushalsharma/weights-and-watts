// Headless physics smoke test: node scripts/smoke.ts
import { HOLES } from "../lib/courses.ts";
import { makeBall, shoot, step, MAX_SHOT_SPEED } from "../lib/physics.ts";

function simulate(
  holeIdx: number,
  power: number,
  dirX: number,
  dirZ: number,
  maxSeconds = 20,
  bladePhase = 0
) {
  const hole = HOLES[holeIdx];
  const s = makeBall(hole.tee[0], hole.tee[1], hole);
  shoot(s, dirX, dirZ, 1.5 + power * (MAX_SHOT_SPEED - 1.5));
  const dt = 1 / 240;
  let t = 0;
  let splashed = false;
  let sunk = false;
  while (t < maxSeconds) {
    const angle = hole.windmill ? hole.windmill.omega * (t + bladePhase) : 0;
    const r = step(hole, s, dt, angle);
    t += dt;
    if (r.splashed) {
      splashed = true;
      break;
    }
    if (r.sunk) {
      sunk = true;
      break;
    }
    if (r.stopped) break;
  }
  return { splashed, sunk, t, x: s.x, z: s.z };
}

const h1 = simulate(0, 1.0, 0, -1);
console.log(
  `H1 full power straight: sunk=${h1.sunk} splash=${h1.splashed} rest=(${h1.x.toFixed(2)}, ${h1.z.toFixed(2)}) t=${h1.t.toFixed(1)}s`
);

const h1b = simulate(0, 0.55, 0, -1);
console.log(
  `H1 55% power: rest=(${h1b.x.toFixed(2)}, ${h1b.z.toFixed(2)})`
);

// Hole 2: various powers aimed straight at the cup (over water, up ramp)
for (const p of [0.45, 0.6, 0.7, 0.8, 0.9, 1.0]) {
  const r = simulate(1, p, 0, -1);
  console.log(
    `H2 power ${p}: sunk=${r.sunk} splash=${r.splashed} rest=(${r.x.toFixed(2)}, ${r.z.toFixed(2)})`
  );
}

// Hole 3: many timings — the blade blocks some; count outcomes
let sunk = 0,
  blocked = 0,
  passed = 0;
for (let i = 0; i < 24; i++) {
  const r = simulate(2, 0.75, 0, -1, 12, i * 0.16);
  if (r.sunk) sunk++;
  else if (r.z > -0.6) blocked++;
  else passed++;
}
console.log(`H3 75% power x24 timings: sunk=${sunk} blocked=${blocked} passedBlade=${passed}`);

const h3 = simulate(2, 0.6, 0, -1, 15);
console.log(
  `H3 60% power: sunk=${h3.sunk} rest=(${h3.x.toFixed(2)}, ${h3.z.toFixed(2)})`
);