"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { GROUND_Y, type HoleDef, type Windmill } from "@/lib/courses";
import {
  BALL_R,
  MAX_DRAG,
  MAX_SHOT_SPEED,
  shoot,
  step,
  type BallState,
  type Phase,
} from "@/lib/physics";

type SceneProps = {
  hole: HoleDef;
  holeIndex: number;
  phase: Phase;
  ballRef: { current: BallState };
  shotStartRef: { current: { x: number; z: number } };
  onShot: () => void;
  onSplash: () => void;
  onSunk: () => void;
  onStopped: () => void;
  onHoleComplete: () => void;
};

const tmpVec = new THREE.Vector3();
const tmpColor = new THREE.Color();
const COLOR_LOW = new THREE.Color("#4ade80");
const COLOR_HIGH = new THREE.Color("#ef4444");

/* ---------------------------------- ball ---------------------------------- */

function BallMesh({ ballRef }: { ballRef: { current: BallState } }) {
  const ref = useRef<THREE.Mesh>(null);
  const spin = useRef(new THREE.Quaternion());
  useFrame((_, delta) => {
    const s = ballRef.current;
    const m = ref.current;
    if (!m || !s) return;
    m.position.set(s.x, s.y, s.z);
    const sp = Math.hypot(s.vx, s.vz);
    if (sp > 0.01) {
      tmpVec.set(s.vz, 0, -s.vx).normalize();
      spin.current.setFromAxisAngle(tmpVec, (sp * Math.min(delta, 0.05)) / BALL_R);
      m.quaternion.premultiply(spin.current);
    }
  });
  return (
    <mesh ref={ref} castShadow>
      <sphereGeometry args={[BALL_R, 32, 32]} />
      <meshStandardMaterial color="#f8f8f8" roughness={0.25} metalness={0.05} />
    </mesh>
  );
}

/* -------------------------------- aiming input ---------------------------- */

function AimControl({
  ballRef,
  phase,
  controlsRef,
  shotStartRef,
  onShot,
}: {
  ballRef: { current: BallState };
  phase: Phase;
  controlsRef: { current: any };
  shotStartRef: { current: { x: number; z: number } };
  onShot: () => void;
}) {
  const drag = useRef({ active: false, px: 0, pz: 0 });
  const arrowRef = useRef<THREE.Group>(null);
  const shaftRef = useRef<THREE.Mesh>(null);
  const headRef = useRef<THREE.Mesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const arrowMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#4ade80" }),
    []
  );

  const pointAtBallHeight = (ray: THREE.Ray) => {
    const s = ballRef.current;
    if (Math.abs(ray.direction.y) < 1e-6) return null;
    const t = (s.y - ray.origin.y) / ray.direction.y;
    if (t < 0) return null;
    return {
      x: ray.origin.x + ray.direction.x * t,
      z: ray.origin.z + ray.direction.z * t,
    };
  };

  const onPointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (phase !== "aim") return;
    const s = ballRef.current;
    const p = pointAtBallHeight(e.ray);
    if (!p || Math.hypot(p.x - s.x, p.z - s.z) > 1.6) return;
    drag.current = { active: true, px: p.x, pz: p.z };
    if (controlsRef.current) controlsRef.current.enabled = false;
    const target = e.target as unknown as {
      setPointerCapture?: (id: number) => void;
    };
    target.setPointerCapture?.(e.pointerId);
  };

  const onPointerMove = (e: ThreeEvent<PointerEvent>) => {
    if (!drag.current.active) return;
    const p = pointAtBallHeight(e.ray);
    if (!p) return;
    drag.current.px = p.x;
    drag.current.pz = p.z;
  };

  const finishDrag = (e: ThreeEvent<PointerEvent>) => {
    if (!drag.current.active) return;
    drag.current.active = false;
    if (controlsRef.current) controlsRef.current.enabled = true;
    const target = e.target as unknown as {
      releasePointerCapture?: (id: number) => void;
    };
    target.releasePointerCapture?.(e.pointerId);

    const s = ballRef.current;
    const dx = s.x - drag.current.px;
    const dz = s.z - drag.current.pz;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.25) return; // too short: cancel
    const power = Math.min(dist / MAX_DRAG, 1);
    shotStartRef.current = { x: s.x, z: s.z };
    shoot(s, dx, dz, 1.5 + power * (MAX_SHOT_SPEED - 1.5));
    onShot();
  };

  useFrame((state) => {
    const s = ballRef.current;
    const arrow = arrowRef.current;
    const ring = ringRef.current;
    if (ring) {
      const showRing = phase === "aim" && s !== null && s !== undefined;
      ring.visible = showRing;
      if (showRing) {
        ring.position.set(s.x, s.y - BALL_R + 0.015, s.z);
        const pulse = 1 + Math.sin(state.clock.elapsedTime * 3) * 0.08;
        ring.scale.setScalar(pulse);
      }
    }
    if (!arrow) return;
    if (!drag.current.active || phase !== "aim" || !s) {
      arrow.visible = false;
      return;
    }
    const dx = s.x - drag.current.px;
    const dz = s.z - drag.current.pz;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.05) {
      arrow.visible = false;
      return;
    }
    const power = Math.min(dist / MAX_DRAG, 1);
    const len = 0.5 + power * 2.6;
    arrow.visible = true;
    arrow.position.set(s.x, s.y + 0.02, s.z);
    arrow.rotation.y = Math.atan2(dx, dz);
    const shaft = shaftRef.current;
    const head = headRef.current;
    if (shaft) {
      shaft.position.z = len / 2;
      shaft.scale.z = len;
    }
    if (head) head.position.z = len + 0.16;
    tmpColor.copy(COLOR_LOW).lerp(COLOR_HIGH, power);
    arrowMat.color.copy(tmpColor);
  });

  return (
    <group>
      {/* invisible event catcher covering the whole backyard */}
      <mesh
        rotation-x={-Math.PI / 2}
        position-y={0}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
      >
        <planeGeometry args={[300, 300]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* aim arrow */}
      <group ref={arrowRef} visible={false}>
        <mesh ref={shaftRef} material={arrowMat}>
          <boxGeometry args={[0.08, 0.08, 1]} />
        </mesh>
        <mesh ref={headRef} material={arrowMat} rotation-x={Math.PI / 2}>
          <coneGeometry args={[0.17, 0.34, 16]} />
        </mesh>
      </group>

      {/* pulsing "drag me" ring around the ball */}
      <mesh ref={ringRef} rotation-x={-Math.PI / 2} visible={false}>
        <ringGeometry args={[0.22, 0.3, 32]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.85} />
      </mesh>
    </group>
  );
}

/* ------------------------------ physics driver ---------------------------- */

function PhysicsDriver({
  hole,
  ballRef,
  phase,
  onSplash,
  onSunk,
  onStopped,
  onHoleComplete,
}: {
  hole: HoleDef;
  ballRef: { current: BallState };
  phase: Phase;
  onSplash: () => void;
  onSunk: () => void;
  onStopped: () => void;
  onHoleComplete: () => void;
}) {
  const sunkFired = useRef(false);
  const sinkT = useRef(0);

  useEffect(() => {
    if (phase === "aim") {
      sunkFired.current = false;
      sinkT.current = 0;
    }
  }, [phase]);

  useFrame((state, delta) => {
    const s = ballRef.current;
    if (!s) return;
    const dt = Math.min(delta, 1 / 30);

    if (phase === "rolling" && !sunkFired.current) {
      const wm = hole.windmill;
      const angle = wm ? wm.omega * state.clock.elapsedTime : 0;
      const substeps = Math.max(1, Math.ceil(dt / (1 / 240)));
      const h = dt / substeps;
      for (let i = 0; i < substeps; i++) {
        const r = step(hole, s, h, angle);
        if (r.splashed) {
          onSplash();
          return;
        }
        if (r.sunk) {
          s.vx = 0;
          s.vy = 0;
          s.vz = 0;
          sunkFired.current = true;
          onSunk();
          return;
        }
        if (r.stopped) {
          onStopped();
          return;
        }
      }
    } else if (sunkFired.current) {
      // sink animation: drop the ball into the cup
      sinkT.current += dt;
      const [cx, cz] = hole.cup;
      const k = Math.min(1, dt * 10);
      s.x += (cx - s.x) * k;
      s.z += (cz - s.z) * k;
      s.y += (hole.heightAt(cx, cz) - 0.12 - s.y) * k;
      if (sinkT.current > 0.8) {
        sunkFired.current = false;
        sinkT.current = 0;
        onHoleComplete();
      }
    }
  });

  return null;
}

/* --------------------------------- camera --------------------------------- */

function CameraRig({
  hole,
  holeIndex,
  ballRef,
  controlsRef,
}: {
  hole: HoleDef;
  holeIndex: number;
  ballRef: { current: BallState };
  controlsRef: { current: any };
}) {
  const { camera } = useThree();
  const prev = useRef(new THREE.Vector3());

  useEffect(() => {
    const [tx, tz] = hole.tee;
    camera.position.set(tx, 6.5, tz + 8.5);
    const c = controlsRef.current;
    if (c) {
      c.target.set(tx, 0.3, tz);
      c.update();
    }
    const s = ballRef.current;
    prev.current.set(s.x, s.y, s.z);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [holeIndex]);

  useFrame(() => {
    const s = ballRef.current;
    if (!s) return;
    tmpVec.set(s.x, s.y, s.z);
    const dx = tmpVec.x - prev.current.x;
    const dy = tmpVec.y - prev.current.y;
    const dz = tmpVec.z - prev.current.z;
    camera.position.x += dx;
    camera.position.y += dy;
    camera.position.z += dz;
    const c = controlsRef.current;
    if (c) {
      c.target.x += (s.x - c.target.x) * 0.12;
      c.target.y += (s.y + 0.2 - c.target.y) * 0.12;
      c.target.z += (s.z - c.target.z) * 0.12;
    }
    prev.current.copy(tmpVec);
  });

  return null;
}

/* ------------------------------ course meshes ----------------------------- */

function CourseMesh({ hole }: { hole: HoleDef }) {
  const rampGeo = useMemo(() => {
    if (!hole.ramp) return null;
    const { z1, z2, h1, h2, halfWidth } = hole.ramp;
    const shape = new THREE.Shape();
    shape.moveTo(z1, h1);
    shape.lineTo(z2, h2);
    shape.lineTo(z2, GROUND_Y);
    shape.lineTo(z1, GROUND_Y);
    shape.closePath();
    return new THREE.ExtrudeGeometry(shape, {
      depth: halfWidth * 2,
      bevelEnabled: false,
    });
  }, [hole]);

  const [cupX, cupZ] = hole.cup;
  const cupY = hole.heightAt(cupX, cupZ);
  const [teeX, teeZ] = hole.tee;
  const teeY = hole.heightAt(teeX, teeZ);

  return (
    <group>
      {hole.patches.map((p, i) => {
        const depth = p.h - GROUND_Y;
        return (
          <mesh
            key={`patch-${i}`}
            position={[
              (p.x1 + p.x2) / 2,
              GROUND_Y + depth / 2,
              (p.z1 + p.z2) / 2,
            ]}
            receiveShadow
          >
            <boxGeometry args={[p.x2 - p.x1, depth, p.z2 - p.z1]} />
            <meshStandardMaterial color={p.color ?? "#4caf50"} roughness={0.9} />
          </mesh>
        );
      })}

      {hole.walls
        .filter((w) => !w.hide)
        .map((w, i) => {
          const y0 = w.bottom ?? GROUND_Y;
          const depth = w.top - y0;
          return (
            <mesh
              key={`wall-${i}`}
              position={[
                (w.x1 + w.x2) / 2,
                y0 + depth / 2,
                (w.z1 + w.z2) / 2,
              ]}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[w.x2 - w.x1, depth, w.z2 - w.z1]} />
              <meshStandardMaterial color="#8d6e63" roughness={0.85} />
            </mesh>
          );
        })}

      {rampGeo && (
        <mesh
          geometry={rampGeo}
          rotation-y={-Math.PI / 2}
          position-x={hole.ramp!.halfWidth}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial color="#66bb6a" roughness={0.9} side={THREE.DoubleSide} />
        </mesh>
      )}

      {hole.waters.map((w, i) => (
        <mesh
          key={`water-${i}`}
          position={[
            (w.x1 + w.x2) / 2,
            w.surface - 0.25,
            (w.z1 + w.z2) / 2,
          ]}
        >
          <boxGeometry args={[w.x2 - w.x1, 0.5, w.z2 - w.z1]} />
          <meshStandardMaterial
            color="#29b6f6"
            transparent
            opacity={0.75}
            roughness={0.15}
            metalness={0.1}
          />
        </mesh>
      ))}

      {/* cup */}
      <mesh position={[cupX, cupY - 0.028, cupZ]}>
        <cylinderGeometry args={[0.24, 0.24, 0.06, 24]} />
        <meshStandardMaterial color="#1b1b1b" roughness={1} />
      </mesh>
      {/* flag */}
      <mesh position={[cupX, cupY + 0.55, cupZ]} castShadow>
        <cylinderGeometry args={[0.02, 0.02, 1.1, 8]} />
        <meshStandardMaterial color="#eeeeee" />
      </mesh>
      <mesh position={[cupX + 0.16, cupY + 1.0, cupZ]} castShadow>
        <boxGeometry args={[0.3, 0.18, 0.02]} />
        <meshStandardMaterial color="#e53935" />
      </mesh>

      {/* tee marker */}
      <mesh position={[teeX, teeY + 0.012, teeZ]}>
        <boxGeometry args={[0.6, 0.02, 0.35]} />
        <meshStandardMaterial color="#e0e0e0" />
      </mesh>
    </group>
  );
}

/* --------------------------------- windmill -------------------------------- */

function WindmillHouse({ wm }: { wm: Windmill }) {
  const bladeRef = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (bladeRef.current) {
      bladeRef.current.rotation.z = wm.omega * state.clock.elapsedTime;
    }
  });

  const brick = "#bf5b45";
  return (
    <group>
      {/* pillars */}
      <mesh position={[-1.5, 1.4, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.8, 3.0, 1.0]} />
        <meshStandardMaterial color={brick} roughness={0.9} />
      </mesh>
      <mesh position={[1.5, 1.4, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.8, 3.0, 1.0]} />
        <meshStandardMaterial color={brick} roughness={0.9} />
      </mesh>
      {/* lintel above the gate */}
      <mesh position={[0, 2.4, 0]} castShadow receiveShadow>
        <boxGeometry args={[3.8, 1.0, 1.0]} />
        <meshStandardMaterial color={brick} roughness={0.9} />
      </mesh>
      {/* roof */}
      <mesh position={[0, 3.5, 0]} rotation-y={Math.PI / 4} castShadow>
        <coneGeometry args={[2.75, 1.2, 4]} />
        <meshStandardMaterial color="#6d4c41" roughness={0.8} />
      </mesh>

      {/* spinning blade */}
      <group ref={bladeRef} position={[wm.x, wm.y, wm.z]}>
        <mesh castShadow>
          <boxGeometry args={[0.32, wm.len * 2, 0.12]} />
          <meshStandardMaterial color="#e53935" roughness={0.6} />
        </mesh>
        <mesh rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.1, 0.1, 0.3, 12]} />
          <meshStandardMaterial color="#4e342e" />
        </mesh>
      </group>
    </group>
  );
}

/* --------------------------------- scenery -------------------------------- */

function Tree({
  position,
  scale = 1,
}: {
  position: [number, number, number];
  scale?: number;
}) {
  return (
    <group position={position} scale={scale}>
      <mesh position-y={0.6} castShadow>
        <cylinderGeometry args={[0.18, 0.26, 1.2, 8]} />
        <meshStandardMaterial color="#7a5230" roughness={1} />
      </mesh>
      <mesh position-y={1.8} castShadow>
        <coneGeometry args={[1.05, 2.0, 8]} />
        <meshStandardMaterial color="#2e7d32" roughness={1} />
      </mesh>
      <mesh position-y={2.8} castShadow>
        <coneGeometry args={[0.72, 1.5, 8]} />
        <meshStandardMaterial color="#388e3c" roughness={1} />
      </mesh>
    </group>
  );
}

function Scenery() {
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position-y={GROUND_Y} receiveShadow>
        <planeGeometry args={[90, 90]} />
        <meshStandardMaterial color="#6aa84f" roughness={1} />
      </mesh>

      {/* fence */}
      {[-11.5, 11.5].map((x) => (
        <mesh key={`fence-x-${x}`} position={[x, GROUND_Y + 0.45, 0]} castShadow>
          <boxGeometry args={[0.15, 0.9, 31]} />
          <meshStandardMaterial color="#f5f0e6" roughness={0.9} />
        </mesh>
      ))}
      {[-15.5, 15.5].map((z) => (
        <mesh key={`fence-z-${z}`} position={[0, GROUND_Y + 0.45, z]} castShadow>
          <boxGeometry args={[23.15, 0.9, 0.15]} />
          <meshStandardMaterial color="#f5f0e6" roughness={0.9} />
        </mesh>
      ))}

      <Tree position={[-6, GROUND_Y, -6]} scale={1.3} />
      <Tree position={[-7.5, GROUND_Y, 4]} />
      <Tree position={[6.5, GROUND_Y, -9]} scale={1.15} />
      <Tree position={[7, GROUND_Y, 6]} scale={0.9} />
      <Tree position={[-5, GROUND_Y, 12]} scale={1.1} />
      <Tree position={[5.5, GROUND_Y, 13]} />

      {/* bushes */}
      {[
        [-3.2, GROUND_Y + 0.25, -11],
        [3.4, GROUND_Y + 0.2, -11.5],
        [-9, GROUND_Y + 0.3, 0],
        [9.5, GROUND_Y + 0.25, -2],
      ].map((p, i) => (
        <mesh key={`bush-${i}`} position={p as [number, number, number]} castShadow>
          <sphereGeometry args={[0.45, 12, 12]} />
          <meshStandardMaterial color="#33691e" roughness={1} />
        </mesh>
      ))}
    </group>
  );
}

/* ---------------------------------- scene ---------------------------------- */

export default function Scene(props: SceneProps) {
  const { hole, holeIndex, phase, ballRef, shotStartRef } = props;
  const controlsRef = useRef<any>(null);

  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: [0, 7, 16], fov: 50 }}
    >
      <color attach="background" args={["#8ec9ee"]} />
      <fog attach="fog" args={["#8ec9ee", 35, 80]} />
      <ambientLight intensity={0.7} />
      <directionalLight
        position={[10, 16, 8]}
        intensity={1.5}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-22}
        shadow-camera-right={22}
        shadow-camera-top={22}
        shadow-camera-bottom={-22}
        shadow-camera-far={50}
      />

      <Scenery />
      <CourseMesh key={holeIndex} hole={hole} />
      {hole.windmill && <WindmillHouse wm={hole.windmill} />}
      <BallMesh ballRef={ballRef} />
      <AimControl
        ballRef={ballRef}
        phase={phase}
        controlsRef={controlsRef}
        shotStartRef={shotStartRef}
        onShot={props.onShot}
      />
      <PhysicsDriver
        hole={hole}
        ballRef={ballRef}
        phase={phase}
        onSplash={props.onSplash}
        onSunk={props.onSunk}
        onStopped={props.onStopped}
        onHoleComplete={props.onHoleComplete}
      />
      <CameraRig
        hole={hole}
        holeIndex={holeIndex}
        ballRef={ballRef}
        controlsRef={controlsRef}
      />
      <OrbitControls
        ref={controlsRef}
        makeDefault
        enablePan={false}
        enableDamping
        dampingFactor={0.12}
        minDistance={2.5}
        maxDistance={18}
        maxPolarAngle={Math.PI * 0.47}
      />
    </Canvas>
  );
}