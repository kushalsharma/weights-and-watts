'use client';

import { Canvas } from '@react-three/fiber';
import { HOLES } from './course';
import { useGame } from './store';
import SceneContent from './SceneContent';
import HUD from './HUD';
import Overlays from './Overlays';

export default function Game() {
  const holeIndex = useGame((s) => s.holeIndex);

  return (
    <div className="game-root">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ fov: 50, near: 0.1, far: 250, position: [0, 3.4, 5.4] }}
        gl={{ antialias: true }}
      >
        <SceneContent key={holeIndex} hole={HOLES[holeIndex]} />
      </Canvas>
      <HUD />
      <Overlays />
    </div>
  );
}