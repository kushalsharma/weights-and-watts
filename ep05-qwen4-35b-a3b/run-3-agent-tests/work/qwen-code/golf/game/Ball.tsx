'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  BALL_R,
  HOLE_R,
  MAX_DRAG,
  MAX_SHOT_SPEED,
  type HoleDef,
} from './course';
import {
  GRAVITY,
  ROLL_C,
  ROLL_K,
  collideWalls,
  collideWindmill,
  inWater,
} from './physics';
import { useGame, usePower } from './store';

type ControlsLike = { enabled: boolean; target: THREE.Vector3; update: () => void } | null;

const _axis = new THREE.Vector3();
const _dq = new THREE.Quaternion();
const _delta = new THREE.Vector3();
const _off = new THREE.Vector3();
const _look = new THREE.Vector3();

export default function Ball({ hole }: { hole: HoleDef }) {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const controls = useThree((s) => s.controls) as unknown as ControlsLike;

  const meshRef = useRef<THREE.Mesh>(null);
  const arrowRef = useRef<THREE.Group>(null);
  const shaftRef = useRef<THREE.Mesh>(null);
  const headRef = useRef<THREE.Mesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);

  const arrowMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: '#39d353', transparent: true, opacity: 0.95 }),
    []
  );
  useEffect(() => () => arrowMat.dispose(), [arrowMat]);

  const ball = useRef({
    pos: new THREE.Vector3(hole.tee[0], BALL_R, hole.tee[1]),
    vel: new THREE.Vector3(),
    shotFrom: new THREE.Vector3(hole.tee[0], BALL_R, hole.tee[1]),
    sunkAt: -1,
  });
  const prevPos = useRef(new THREE.Vector3(hole.tee[0], BALL_R, hole.tee[1]));
  const prevTarget = useRef(new THREE.Vector3(hole.tee[0], BALL_R, hole.tee[1]));
  const drag = useRef({ active: false, point: new THREE.Vector3() });

  const aimPlane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), -BALL_R), []);

  // Reset camera when the hole changes.
  useEffect(() => {
    const [tx, tz] = hole.tee;
    camera.position.set(tx, 3.4, tz + 5.4);
    prevPos.current.set(tx, BALL_R, tz);
    prevTarget.current.set(tx, BALL_R, tz);
    if (controls) {
      controls.target.set(tx, BALL_R, tz);
      controls.update();
    }
  }, [hole, camera, controls]);

  // Slingshot input: press near the ball, drag back, release to shoot.
  useEffect(() => {
    const el = gl.domElement;
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const hit = new THREE.Vector3();

    const toGround = (e: PointerEvent): THREE.Vector3 | null => {
      const rect = el.getBoundingClientRect();
      ndc.set(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      ray.setFromCamera(ndc, camera);
      return ray.ray.intersectPlane(aimPlane, hit) ? hit : null;
    };

    const down = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (useGame.getState().phase !== 'aim') return;
      const p = toGround(e);
      if (!p) return;
      if (p.distanceTo(ball.current.pos) > 1.6) return;
      drag.current.active = true;
      drag.current.point.copy(p);
      if (controls) controls.enabled = false;
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // pointer capture is best-effort
      }
      usePower.getState().setAim(true, 0);
    };

    const move = (e: PointerEvent) => {
      if (!drag.current.active) return;
      const p = toGround(e);
      if (p) drag.current.point.copy(p);
    };

    const release = (e: PointerEvent) => {
      if (!drag.current.active) return;
      drag.current.active = false;
      if (controls) controls.enabled = true;
      usePower.getState().setAim(false, 0);
      if (e.type === 'pointercancel') return;
      if (useGame.getState().phase !== 'aim') return;

      const b = ball.current;
      const dx = drag.current.point.x - b.pos.x;
      const dz = drag.current.point.z - b.pos.z;
      const len = Math.hypot(dx, dz);
      if (len < 0.18) return; // too small: cancel the shot

      const power = Math.min(len, MAX_DRAG) / MAX_DRAG;
      const speed = 1.2 + power * (MAX_SHOT_SPEED - 1.2);
      const inv = 1 / len;
      b.vel.set(-dx * inv * speed, 0, -dz * inv * speed);
      b.shotFrom.set(b.pos.x, b.pos.y, b.pos.z);
      useGame.getState().beginShot();
    };

    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    return () => {
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
    };
  }, [gl, camera, controls, aimPlane]);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 1 / 30);
    const g = useGame.getState();
    const b = ball.current;
    const mesh = meshRef.current;
    if (!mesh) return;

    if (g.phase === 'sunk' || g.phase === 'gameover') {
      if (b.sunkAt < 0) b.sunkAt = state.clock.elapsedTime;
      const t = state.clock.elapsedTime - b.sunkAt;
      const cupH = hole.terrain(hole.cup[0], hole.cup[1]).h;
      mesh.position.set(hole.cup[0], cupH + BALL_R - Math.min(t * 0.55, 0.24), hole.cup[1]);
      mesh.visible = t < 0.7;
      if (arrowRef.current) arrowRef.current.visible = false;
      if (ringRef.current) ringRef.current.visible = false;
      return;
    }
    b.sunkAt = -1;
    mesh.visible = true;

    if (g.phase === 'rolling') {
      const steps = 2;
      const sdt = dt / steps;
      for (let s = 0; s < steps; s++) {
        const terr = hole.terrain(b.pos.x, b.pos.z);
        b.pos.y = terr.h + BALL_R;

        // Gravity along the slope.
        b.vel.x += -GRAVITY * terr.gx * sdt;
        b.vel.z += -GRAVITY * terr.gz * sdt;

        // Rolling friction.
        const sp = Math.hypot(b.vel.x, b.vel.z);
        if (sp > 0) {
          const dec = (ROLL_C + ROLL_K * sp) * sdt;
          const k = Math.max(0, sp - dec) / sp;
          b.vel.x *= k;
          b.vel.z *= k;
        }

        b.pos.x += b.vel.x * sdt;
        b.pos.z += b.vel.z * sdt;

        collideWalls(b, hole.walls);

        if (hole.windmill) {
          b.pos.y = hole.terrain(b.pos.x, b.pos.z).h + BALL_R;
          collideWindmill(b, hole.windmill, state.clock.elapsedTime);
        }

        // Water hazard: back to where the shot started, +1 penalty stroke.
        if (hole.water.length > 0 && inWater(b.pos, hole.water)) {
          b.pos.copy(b.shotFrom);
          b.pos.y = hole.terrain(b.pos.x, b.pos.z).h + BALL_R;
          b.vel.set(0, 0, 0);
          useGame
            .getState()
            .penalty('💦 Splash! Back to where you shot from (+1 stroke)');
          break;
        }

        // Cup capture / lip pull.
        const cdx = hole.cup[0] - b.pos.x;
        const cdz = hole.cup[1] - b.pos.z;
        const cd = Math.hypot(cdx, cdz);
        const sp2 = Math.hypot(b.vel.x, b.vel.z);
        if (cd < HOLE_R * 0.85 && sp2 < 3.4) {
          b.pos.set(
            hole.cup[0],
            hole.terrain(hole.cup[0], hole.cup[1]).h + BALL_R,
            hole.cup[1]
          );
          b.vel.set(0, 0, 0);
          useGame.getState().sink();
          break;
        } else if (cd < HOLE_R + BALL_R * 0.7 && sp2 < 1.7 && cd > 1e-4) {
          b.vel.x += (cdx / cd) * 6 * sdt;
          b.vel.z += (cdz / cd) * 6 * sdt;
        }

        // Coming to rest?
        if (sp2 < 0.08) {
          const gm = Math.hypot(terr.gx, terr.gz);
          if (gm < 0.04) {
            b.vel.set(0, 0, 0);
            useGame.getState().setAiming();
            break;
          }
        }
      }
    } else if (g.phase === 'aim') {
      const terr = hole.terrain(b.pos.x, b.pos.z);
      b.pos.y = terr.h + BALL_R;
      const cdx = hole.cup[0] - b.pos.x;
      const cdz = hole.cup[1] - b.pos.z;
      const cd = Math.hypot(cdx, cdz);
      if (cd < HOLE_R * 0.9) {
        b.pos.set(
          hole.cup[0],
          hole.terrain(hole.cup[0], hole.cup[1]).h + BALL_R,
          hole.cup[1]
        );
        b.vel.set(0, 0, 0);
        useGame.getState().sink();
      } else if (cd < HOLE_R + BALL_R * 0.8 && cd > 1e-4) {
        // Resting on the lip: nudge it in.
        b.vel.set((cdx / cd) * 0.5, 0, (cdz / cd) * 0.5);
        useGame.getState().setRolling();
      } else if (Math.hypot(terr.gx, terr.gz) > 0.05) {
        // Perched on a slope: start sliding.
        useGame.getState().setRolling();
      }
    }

    // Sync mesh + rolling rotation.
    const terr = hole.terrain(b.pos.x, b.pos.z);
    mesh.position.set(b.pos.x, terr.h + BALL_R, b.pos.z);
    const sp = Math.hypot(b.vel.x, b.vel.z);
    if (sp > 0.01) {
      _axis.set(b.vel.z / sp, 0, -b.vel.x / sp);
      _dq.setFromAxisAngle(_axis, (sp * dt) / BALL_R);
      mesh.quaternion.premultiply(_dq);
    }

    // Aim arrow.
    const arrow = arrowRef.current;
    if (arrow) {
      if (drag.current.active && g.phase === 'aim') {
        const dx = drag.current.point.x - b.pos.x;
        const dz = drag.current.point.z - b.pos.z;
        const len = Math.hypot(dx, dz);
        if (len > 0.06) {
          const power = Math.min(len, MAX_DRAG) / MAX_DRAG;
          arrow.visible = true;
          const y = b.pos.y + 0.03;
          arrow.position.set(b.pos.x, y, b.pos.z);
          _look.set(b.pos.x - (dx / len) * 5, y, b.pos.z - (dz / len) * 5);
          arrow.lookAt(_look);
          const L = 0.55 + power * 2.3;
          if (shaftRef.current) {
            // Cylinder length runs along local Y; rotation-x maps it to world Z.
            shaftRef.current.scale.y = L;
            shaftRef.current.position.z = L / 2;
          }
          if (headRef.current) headRef.current.position.z = L + 0.09;
          arrowMat.color.setHSL(0.34 * (1 - power), 0.95, 0.55);
          usePower.getState().setAim(true, power);
        } else {
          arrow.visible = false;
          usePower.getState().setAim(true, 0);
        }
      } else if (arrow.visible) {
        arrow.visible = false;
      }
    }

    // "Drag me" ring around the ball.
    if (ringRef.current) {
      const show = g.phase === 'aim' && !drag.current.active;
      ringRef.current.visible = show;
      if (show) {
        ringRef.current.position.set(b.pos.x, b.pos.y - BALL_R + 0.012, b.pos.z);
        const s = 1 + 0.12 * Math.sin(state.clock.elapsedTime * 3.5);
        ringRef.current.scale.setScalar(s);
      }
    }

    // Camera follows the ball, keeping the user's orbit offset.
    _delta.copy(b.pos).sub(prevPos.current);
    if (_delta.length() > 1.2) {
      // Teleport (water reset / sunk): preserve the viewing offset.
      _off.copy(camera.position).sub(prevTarget.current);
      camera.position.copy(b.pos).add(_off);
    } else {
      camera.position.add(_delta);
    }
    if (controls) controls.target.copy(b.pos);
    prevTarget.current.copy(b.pos);
    prevPos.current.copy(b.pos);
  });

  return (
    <group>
      <mesh ref={meshRef} position={[hole.tee[0], BALL_R, hole.tee[1]]} castShadow>
        <sphereGeometry args={[BALL_R, 24, 24]} />
        <meshStandardMaterial color="#f5f5f5" roughness={0.35} metalness={0.05} />
      </mesh>

      <mesh ref={ringRef} rotation-x={-Math.PI / 2} visible={false}>
        <ringGeometry args={[0.13, 0.17, 32]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.65} depthWrite={false} />
      </mesh>

      <group ref={arrowRef} visible={false}>
        <mesh ref={shaftRef} rotation-x={Math.PI / 2} material={arrowMat}>
          <cylinderGeometry args={[0.022, 0.022, 1, 8]} />
        </mesh>
        <mesh ref={headRef} rotation-x={Math.PI / 2} material={arrowMat}>
          <coneGeometry args={[0.07, 0.2, 12]} />
        </mesh>
      </group>
    </group>
  );
}