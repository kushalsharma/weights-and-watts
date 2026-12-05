'use client';

import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { WindmillDef } from './course';

export default function Windmill({ wm }: { wm: WindmillDef }) {
  const bladesRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    if (bladesRef.current) {
      bladesRef.current.rotation.z = wm.speed * state.clock.elapsedTime + wm.phase;
    }
  });

  const towerZ = wm.z - 1.35;

  return (
    <group>
      {/* Tower behind the passage */}
      <mesh position={[wm.x, 1.1, towerZ]} castShadow receiveShadow>
        <boxGeometry args={[1.9, 2.2, 1.2]} />
        <meshStandardMaterial color="#a9744f" roughness={0.9} />
      </mesh>
      <mesh position={[wm.x, 2.6, towerZ]} rotation-y={Math.PI / 4} castShadow>
        <coneGeometry args={[1.5, 0.9, 4]} />
        <meshStandardMaterial color="#7c4a2d" roughness={0.9} />
      </mesh>
      {/* Door */}
      <mesh position={[wm.x, 0.55, towerZ + 0.61]}>
        <boxGeometry args={[0.5, 1.0, 0.02]} />
        <meshStandardMaterial color="#5b3a22" roughness={0.9} />
      </mesh>
      {/* Axle from tower to blade plane */}
      <mesh position={[wm.x, wm.y, wm.z - 0.65]} rotation-x={Math.PI / 2} castShadow>
        <cylinderGeometry args={[0.06, 0.06, 1.3, 12]} />
        <meshStandardMaterial color="#4a3524" roughness={0.8} />
      </mesh>

      {/* Rotating blades */}
      <group ref={bladesRef} position={[wm.x, wm.y, wm.z]}>
        {Array.from({ length: wm.bladeCount }, (_, i) => (
          <group key={i} rotation-z={(i * 2 * Math.PI) / wm.bladeCount}>
            <mesh position={[wm.hubR + wm.bladeLen / 2, 0, 0]} castShadow>
              <boxGeometry args={[wm.bladeLen, wm.bladeW * 2, wm.bladeT * 2]} />
              <meshStandardMaterial color="#d64541" roughness={0.6} />
            </mesh>
            {/* White sail tip */}
            <mesh position={[wm.hubR + wm.bladeLen * 0.78, 0, 0]} castShadow>
              <boxGeometry args={[wm.bladeLen * 0.4, wm.bladeW * 2.4, wm.bladeT * 1.6]} />
              <meshStandardMaterial color="#f4ede1" roughness={0.7} />
            </mesh>
          </group>
        ))}
        <mesh rotation-x={Math.PI / 2} castShadow>
          <cylinderGeometry args={[wm.hubR, wm.hubR, 0.34, 16]} />
          <meshStandardMaterial color="#5b4636" roughness={0.7} />
        </mesh>
      </group>
    </group>
  );
}