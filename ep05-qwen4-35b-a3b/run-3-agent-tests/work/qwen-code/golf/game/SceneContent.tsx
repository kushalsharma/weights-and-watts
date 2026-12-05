'use client';

import { useMemo } from 'react';
import * as THREE from 'three';
import { OrbitControls, Sky } from '@react-three/drei';
import { HOLE_R, courseBounds, type HoleDef, type Rect } from './course';
import Windmill from './Windmill';
import Ball from './Ball';

const TREE_SPOTS: [number, number, number][] = [
  [-5.8, -2, 1.0],
  [6.2, -4, 1.2],
  [-6.5, -9, 0.9],
  [6.8, -10, 1.1],
  [-5.2, -14.5, 1.15],
  [5.6, -15, 0.95],
  [-7.5, 2.5, 1.0],
  [7.8, 1.5, 1.2],
  [-4.9, 5.0, 0.85],
  [5.2, 5.5, 1.0],
];

function Tree({ x, z, s }: { x: number; z: number; s: number }) {
  return (
    <group position={[x, 0, z]} scale={s}>
      <mesh position={[0, 0.5, 0]} castShadow>
        <cylinderGeometry args={[0.11, 0.16, 1.0, 8]} />
        <meshStandardMaterial color="#6b4a2f" roughness={1} />
      </mesh>
      <mesh position={[0, 1.5, 0]} castShadow>
        <coneGeometry args={[0.78, 1.5, 8]} />
        <meshStandardMaterial color="#3e7d33" roughness={1} />
      </mesh>
      <mesh position={[0, 2.35, 0]} castShadow>
        <coneGeometry args={[0.52, 1.0, 8]} />
        <meshStandardMaterial color="#4c9440" roughness={1} />
      </mesh>
    </group>
  );
}

/** Hedge wall segments that follow the terrain height along their length. */
function WallSegments({ rect, hole }: { rect: Rect; hole: HoleDef }) {
  const boxes = useMemo(() => {
    const wX = rect.maxX - rect.minX;
    const wZ = rect.maxZ - rect.minZ;
    const alongZ = wZ >= wX;
    const len = Math.max(wX, wZ);
    const n = Math.max(1, Math.ceil(len / 0.7));
    const out: { pos: [number, number, number]; size: [number, number, number] }[] = [];
    for (let i = 0; i < n; i++) {
      const t0 = i / n;
      const t1 = (i + 1) / n;
      const cx = alongZ ? (rect.minX + rect.maxX) / 2 : rect.minX + wX * (t0 + t1) / 2;
      const cz = alongZ ? rect.minZ + wZ * (t0 + t1) / 2 : (rect.minZ + rect.maxZ) / 2;
      const sx = alongZ ? wX : wX * (t1 - t0) + 0.02;
      const sz = alongZ ? wZ * (t1 - t0) + 0.02 : wZ;
      const h = hole.terrain(cx, cz).h;
      out.push({ pos: [cx, h + 0.22, cz], size: [sx, 0.78, sz] });
    }
    return out;
  }, [rect, hole]);

  return (
    <group>
      {boxes.map((b, i) => (
        <mesh key={i} position={b.pos} castShadow receiveShadow>
          <boxGeometry args={b.size} />
          <meshStandardMaterial color="#3f7d33" roughness={1} />
        </mesh>
      ))}
    </group>
  );
}

function useFloorGeometry(hole: HoleDef) {
  return useMemo(() => {
    const b = courseBounds(hole);
    const minX = b.minX - 0.6;
    const maxX = b.maxX + 0.6;
    const minZ = b.minZ - 0.6;
    const maxZ = b.maxZ + 0.6;
    const nx = 72;
    const nz = 72;
    const positions = new Float32Array((nx + 1) * (nz + 1) * 3);
    let p = 0;
    for (let iz = 0; iz <= nz; iz++) {
      const z = minZ + ((maxZ - minZ) * iz) / nz;
      for (let ix = 0; ix <= nx; ix++) {
        const x = minX + ((maxX - minX) * ix) / nx;
        positions[p++] = x;
        positions[p++] = hole.terrain(x, z).h;
        positions[p++] = z;
      }
    }
    const indices: number[] = [];
    for (let iz = 0; iz < nz; iz++) {
      for (let ix = 0; ix < nx; ix++) {
        const a = iz * (nx + 1) + ix;
        const bIdx = a + 1;
        const c = a + (nx + 1);
        const d = c + 1;
        indices.push(a, c, bIdx, bIdx, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }, [hole]);
}

export default function SceneContent({ hole }: { hole: HoleDef }) {
  const floorGeo = useFloorGeometry(hole);
  const b = courseBounds(hole);
  const fenceX = b.maxX + 1.7;
  const fenceFront = b.maxZ + 1.7;
  const fenceBack = b.minZ - 1.7;
  const fenceLenZ = fenceFront - fenceBack;
  const fenceLenX = fenceX * 2;
  const cupH = hole.terrain(hole.cup[0], hole.cup[1]).h;

  return (
    <group>
      <color attach="background" args={['#8ecdf2']} />
      <fog attach="fog" args={['#bfe3f7', 32, 95]} />
      <Sky sunPosition={[60, 35, 25]} turbidity={5} rayleigh={0.6} distance={200} />

      <hemisphereLight args={['#cfe6ff', '#3f6b34', 0.55]} />
      <directionalLight
        position={[10, 20, 8]}
        intensity={1.7}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-22}
        shadow-camera-right={22}
        shadow-camera-top={22}
        shadow-camera-bottom={-22}
        shadow-camera-near={1}
        shadow-camera-far={60}
        shadow-bias={-0.0004}
      />

      {/* Backyard lawn */}
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.04, -6]} receiveShadow>
        <circleGeometry args={[60, 48]} />
        <meshStandardMaterial color="#4e9440" roughness={1} />
      </mesh>

      {/* Perimeter fence */}
      <mesh position={[fenceX, 0.45, (fenceFront + fenceBack) / 2]} castShadow>
        <boxGeometry args={[0.12, 0.9, fenceLenZ]} />
        <meshStandardMaterial color="#8a6a4f" roughness={1} />
      </mesh>
      <mesh position={[-fenceX, 0.45, (fenceFront + fenceBack) / 2]} castShadow>
        <boxGeometry args={[0.12, 0.9, fenceLenZ]} />
        <meshStandardMaterial color="#8a6a4f" roughness={1} />
      </mesh>
      <mesh position={[0, 0.45, fenceFront]} castShadow>
        <boxGeometry args={[fenceLenX, 0.9, 0.12]} />
        <meshStandardMaterial color="#8a6a4f" roughness={1} />
      </mesh>
      <mesh position={[0, 0.45, fenceBack]} castShadow>
        <boxGeometry args={[fenceLenX, 0.9, 0.12]} />
        <meshStandardMaterial color="#8a6a4f" roughness={1} />
      </mesh>

      {TREE_SPOTS.map(([x, z, s], i) => (
        <Tree key={i} x={x} z={z} s={s} />
      ))}

      {/* Course floor */}
      <mesh geometry={floorGeo} receiveShadow>
        <meshStandardMaterial color="#5aa449" roughness={1} />
      </mesh>

      {/* Hedge walls */}
      {hole.walls.map((w, i) => (
        <WallSegments key={i} rect={w} hole={hole} />
      ))}

      {/* Water hazards */}
      {hole.water.map((w, i) => {
        const cx = (w.minX + w.maxX) / 2;
        const cz = (w.minZ + w.maxZ) / 2;
        return (
          <group key={i}>
            <mesh position={[cx, -0.02, cz]}>
              <boxGeometry args={[w.maxX - w.minX, 0.08, w.maxZ - w.minZ]} />
              <meshStandardMaterial color="#1d4e79" roughness={1} />
            </mesh>
            <mesh position={[cx, 0.015, cz]}>
              <boxGeometry args={[w.maxX - w.minX - 0.04, 0.06, w.maxZ - w.minZ - 0.04]} />
              <meshStandardMaterial
                color="#2e78b5"
                transparent
                opacity={0.85}
                roughness={0.15}
                metalness={0.1}
              />
            </mesh>
          </group>
        );
      })}

      {/* Tee marker */}
      <mesh
        rotation-x={-Math.PI / 2}
        position={[hole.tee[0], hole.terrain(hole.tee[0], hole.tee[1]).h + 0.006, hole.tee[1]]}
      >
        <circleGeometry args={[0.3, 24]} />
        <meshStandardMaterial color="#3f7d33" roughness={1} />
      </mesh>

      {/* Cup + flag */}
      <mesh rotation-x={-Math.PI / 2} position={[hole.cup[0], cupH + 0.008, hole.cup[1]]}>
        <circleGeometry args={[HOLE_R, 32]} />
        <meshStandardMaterial color="#141414" roughness={1} />
      </mesh>
      <mesh position={[hole.cup[0] + HOLE_R + 0.07, cupH + 0.42, hole.cup[1]]} castShadow>
        <cylinderGeometry args={[0.012, 0.012, 0.85, 8]} />
        <meshStandardMaterial color="#dddddd" roughness={0.5} />
      </mesh>
      <mesh position={[hole.cup[0] + HOLE_R + 0.17, cupH + 0.76, hole.cup[1]]} castShadow>
        <boxGeometry args={[0.2, 0.13, 0.015]} />
        <meshStandardMaterial color="#e33b3b" roughness={0.7} />
      </mesh>

      {hole.windmill && <Windmill wm={hole.windmill} />}

      <Ball hole={hole} />

      <OrbitControls
        makeDefault
        enablePan={false}
        enableDamping
        dampingFactor={0.12}
        minDistance={2.2}
        maxDistance={9}
        maxPolarAngle={1.45}
      />
    </group>
  );
}