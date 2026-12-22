// The traveller: running, jumping, gliding, swimming, diving and climbing.
import * as THREE from 'three';
import { Character } from './character.js';
import { pushOut, topAt } from '../world/colliders.js';
import { clamp, damp, dampAngle, wrapAngle, lerp } from '../core/math.js';

const RADIUS = 0.34;
const STEP = 0.55;
const GRAVITY = 22;
const SWIM_Y = -1.18; // feet height when floating

export class Player {
  constructor(scene, world, colliders, updrafts, events) {
    Object.assign(this, { world, colliders, updrafts, events });
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.state = 'ground';
    this.stamina = 100;
    this.maxStamina = 100;
    this.exhausted = false;
    this.rest = 0;
    this.boons = { glide: 0, sprint: 0, swim: 0, climb: 0, sense: 0, updraft: 0 };
    this.model = new Character(undefined, { hero: true });
    scene.add(this.model.root, this.model.scarfMesh);
    this.land = 0;
    this.stride = 0;
    this.wall = null;
    this.normal = { x: 0, z: 1 };
    this.climbAngle = 1.4;
    this.mantle = null;
    this.leap = 0;
    this.airTime = 0;
    this.turn = 0;
    this.diveLean = 0;
    this.animSpeed = 0;
    this.inUpdraft = false;
    this.sitting = false;
    this.visualOffset = new THREE.Vector3();
  }

  place(x, z, y = null) {
    this.pos.set(x, y ?? Math.max(this.world.groundHeight(x, z), SWIM_Y), z);
    this.vel.set(0, 0, 0);
    this.state = this.world.groundHeight(x, z) < -1.3 && this.pos.y <= SWIM_Y + 0.1 ? 'swim' : 'air';
    this.mantle = null;
    this.wall = null;
  }

  drain(rate, dt) {
    this.stamina = Math.max(0, this.stamina - rate * dt);
    this.rest = 0.7;
    if (this.stamina <= 0 && !this.exhausted) {
      this.exhausted = true;
      this.events.exhausted();
    }
  }

  regen(rate, dt) {
    if (this.rest > 0) { this.rest -= dt; return; }
    this.stamina = Math.min(this.maxStamina, this.stamina + rate * dt);
    if (this.exhausted && this.stamina > this.maxStamina * 0.35) this.exhausted = false;
  }

  // Highest thing to stand on under (x, z) that is reachable from height y.
  floorAt(x, z, y, step = STEP) {
    let h = this.world.groundHeight(x, z);
    let on = null;
    for (const k of this.colliders.query(x, z, 1.5)) {
      const top = topAt(k, x, z, 0.12);
      if (top !== null && top <= y + step && top > h) { h = top; on = k; }
    }
    return { h, on };
  }

  // Keeps the body out of walls. Returns the most head-on wall that was touched.
  collide(dirX, dirZ, step = STEP) {
    const p = this.pos;
    let hitWall = null, facing = 0;
    for (const k of this.colliders.query(p.x, p.z, 2)) {
      if (k.y0 > p.y + 1.6) continue;
      const top = k.rise ? topAt(k, p.x, p.z, RADIUS) : k.y1;
      if (top === null || top <= p.y + step) continue;
      const hit = pushOut(k, p.x, p.z, RADIUS);
      if (!hit) continue;
      p.x = hit.x;
      p.z = hit.z;
      const into = -(dirX * hit.nx + dirZ * hit.nz);
      if (k.climb && into > facing) { facing = into; hitWall = { k, nx: hit.nx, nz: hit.nz, into }; }
      const vn = this.vel.x * hit.nx + this.vel.z * hit.nz;
      if (vn < 0) { this.vel.x -= hit.nx * vn; this.vel.z -= hit.nz * vn; }
    }
    return hitWall;
  }

  grabWall(w) {
    this.state = 'wall';
    this.wall = w.k;
    this.normal = { x: w.nx, z: w.nz };
    this.vel.set(0, 0, 0);
    this.leap = 0;
    this.events.grab();
  }

  grabSlope() {
    this.state = 'climb';
    this.vel.set(0, 0, 0);
    this.leap = 0;
    this.events.grab();
  }

  splashIn() {
    if (this.vel.y < -5) this.events.splash(clamp(-this.vel.y / 16, 0.4, 1.6));
    else this.events.splash(0.35);
    this.state = 'swim';
    this.vel.y = Math.max(this.vel.y * 0.25, -4);
  }

  update(dt, input, camYaw, camPitch, wind) {
    const p = this.pos;
    const fx = Math.sin(camYaw), fz = Math.cos(camYaw);
    let mx = fx * input.y - fz * input.x;
    let mz = fz * input.y + fx * input.x;
    const ml = Math.hypot(mx, mz);
    if (ml > 1) { mx /= ml; mz /= ml; }
    const moving = ml > 0.1;
    const world = this.world;
    this.land = Math.max(0, this.land - dt * 3.5);
    this.inUpdraft = false;
    let turnWas = this.yaw;
    this.visualOffset.set(0, 0, 0);
    if (this.sitting && (moving || input.jump)) this.sitting = false;

    switch (this.state) {
      case 'ground': this.onGround(dt, input, mx, mz, moving); break;
      case 'air': this.inAir(dt, input, mx, mz, moving); break;
      case 'glide': this.gliding(dt, input, mx, mz, moving, camYaw, wind); break;
      case 'swim': this.swimming(dt, input, mx, mz, moving); break;
      case 'dive': this.diving(dt, input, camYaw, camPitch); break;
      case 'climb': this.climbing(dt, input); break;
      case 'wall': this.onWall(dt, input); break;
      case 'mantle': this.mantling(dt); break;
      case 'slide': this.sliding(dt, mx, mz); break;
    }

    // never sink through the terrain
    const g = world.groundHeight(p.x, p.z);
    if (p.y < g - 0.05 && this.state !== 'wall' && this.state !== 'mantle') p.y = g;

    this.turn = damp(this.turn, clamp(wrapAngle(this.yaw - turnWas) / Math.max(dt, 0.001) * -0.35, -1, 1), 6, dt);
    this.animate(dt, wind);
  }

  steer(dt, mx, mz, speed, rate) {
    this.vel.x = damp(this.vel.x, mx * speed, rate, dt);
    this.vel.z = damp(this.vel.z, mz * speed, rate, dt);
  }

  face(dt, x, z, rate = 13) {
    if (Math.hypot(x, z) > 0.05) this.yaw = dampAngle(this.yaw, Math.atan2(x, z), rate, dt);
  }

  onGround(dt, input, mx, mz, moving) {
    const p = this.pos, world = this.world;
    const wading = p.y < -0.45;
    const sprint = input.sprint && moving && !this.exhausted && this.stamina > 0;
    let speed = sprint ? 9.4 : 6.0;
    if (wading) speed *= 0.62;
    if (this.sitting) speed = 0;
    this.steer(dt, mx, mz, speed, 11);
    this.face(dt, this.vel.x, this.vel.z);
    if (sprint) this.drain(12 / (1 + 0.4 * this.boons.sprint), dt);
    else this.regen(34, dt);

    const onTerrain = !this.floorAt(p.x, p.z, p.y).on;
    if (onTerrain) {
      const n = world.normalAt(p.x, p.z, 0.6);
      if (n.y < 0.66) {
        const l = Math.hypot(n.x, n.z) || 1;
        const up = -(mx * n.x + mz * n.z) / l;
        if (moving && up > 0.3 && !this.exhausted) { this.grabSlope(); return; }
        if (n.y < 0.58) { this.state = 'slide'; return; }
      }
      // a bank too steep to walk up: take hold of it
      if (moving) {
        const ax = p.x + mx * 0.55, az = p.z + mz * 0.55;
        if (world.groundHeight(ax, az) - p.y > 0.62 && world.normalAt(ax, az, 0.6).y < 0.66) {
          if (!this.exhausted) { p.x += mx * 0.3; p.z += mz * 0.3; p.y = world.groundHeight(p.x, p.z); this.grabSlope(); return; }
          this.vel.x = 0; this.vel.z = 0;
        }
      }
    }

    p.x += this.vel.x * dt;
    p.z += this.vel.z * dt;
    const wall = this.collide(mx, mz);
    // a moment's push before taking hold, so brushing past a house does not start a climb
    if (wall && moving && wall.into > 0.6 && !this.exhausted && wall.k.y1 + (wall.k.rise || 0) - p.y > 1.0) {
      this.pushing = (this.pushing || 0) + dt;
      if (this.pushing > 0.16) {
        this.pushing = 0;
        this.grabWall(wall);
        return;
      }
    } else this.pushing = 0;

    const floor = this.floorAt(p.x, p.z, p.y);
    if (floor.h < p.y - 0.6) {
      this.state = 'air';
      this.vel.y = 0;
      this.airTime = 0;
    } else {
      p.y = floor.h > p.y ? damp(p.y, floor.h, floor.on ? 18 : 60, dt) : floor.h;
      this.vel.y = 0;
    }
    if (input.jump && !this.sitting) {
      this.state = 'air';
      this.vel.y = 8.1;
      p.y += 0.05;
      this.airTime = 0;
      this.events.jump();
    }
    if (world.groundHeight(p.x, p.z) < -1.3 && p.y < SWIM_Y + 0.15) this.splashIn();

    const hs = Math.hypot(this.vel.x, this.vel.z);
    this.animSpeed = hs;
    if (hs > 1 && this.state === 'ground') {
      this.stride += hs * dt;
      if (this.stride > (hs > 7 ? 2.3 : 1.85)) {
        this.stride = 0;
        this.events.step(floor.on, hs);
      }
    }
  }

  inAir(dt, input, mx, mz, moving) {
    const p = this.pos;
    this.airTime += dt;
    const hs = Math.hypot(this.vel.x, this.vel.z);
    if (moving) this.steer(dt, mx, mz, Math.max(5.2, hs), 2.6);
    this.face(dt, mx || this.vel.x, mz || this.vel.z, 7);
    this.vel.y = Math.max(-42, this.vel.y - GRAVITY * dt);
    p.x += this.vel.x * dt;
    p.z += this.vel.z * dt;
    p.y += this.vel.y * dt;
    this.animSpeed = hs;

    const clearance = p.y - this.floorAt(p.x, p.z, p.y).h;
    if (input.jump && this.airTime > 0.12 && clearance > 1.4 && !this.exhausted && this.stamina > 3) {
      this.openSail();
      return;
    }
    const wall = this.collide(mx, mz, 0.2);
    if (wall && moving && wall.into > 0.5 && !this.exhausted && this.vel.y < 3 && wall.k.y1 + (wall.k.rise || 0) - p.y > 0.9) {
      this.grabWall(wall);
      return;
    }
    this.touchDown(moving, mx, mz);
  }

  openSail() {
    this.state = 'glide';
    this.vel.y = Math.max(this.vel.y * 0.2, -3);
    this.events.sail(true);
  }

  // Shared by falling and gliding: meet the ground, a cliff face or the water.
  touchDown(moving, mx, mz) {
    const p = this.pos, world = this.world;
    const floor = this.floorAt(p.x, p.z, p.y, Math.max(STEP, -this.vel.y * 0.05));
    if (world.groundHeight(p.x, p.z) < -1.3 && p.y < SWIM_Y + 0.2 && floor.h < SWIM_Y) {
      this.splashIn();
      return true;
    }
    if (p.y > floor.h) return false;
    if (!floor.on) {
      const n = world.normalAt(p.x, p.z, 0.6);
      if (n.y < 0.66) {
        p.y = floor.h;
        const up = -(mx * n.x + mz * n.z);
        if (moving && up > 0.15 && !this.exhausted) this.grabSlope();
        else this.state = 'slide';
        return true;
      }
    }
    const impact = clamp((-this.vel.y - 6) / 22, 0, 1);
    p.y = floor.h;
    this.state = 'ground';
    this.land = impact;
    this.events.land(-this.vel.y, floor.on);
    if (impact > 0.6) { this.vel.x *= 0.3; this.vel.z *= 0.3; }
    this.vel.y = 0;
    return true;
  }

  gliding(dt, input, mx, mz, moving, camYaw, wind) {
    const p = this.pos;
    const heading = moving ? Math.atan2(mx, mz) : camYaw;
    this.yaw = dampAngle(this.yaw, heading, 2.6, dt);
    const push = input.y > 0.1 ? 1 : input.y < -0.1 ? -1 : 0;
    this.diveLean = damp(this.diveLean, Math.max(0, push), 4, dt);
    const fast = 1 + 0.15 * Math.min(3, this.boons.updraft);
    const speed = (push > 0 ? 14.5 : push < 0 ? 6.5 : 10.5) * fast;
    this.vel.x = damp(this.vel.x, Math.sin(this.yaw) * speed + wind.x * 1.3, 1.8, dt);
    this.vel.z = damp(this.vel.z, Math.cos(this.yaw) * speed + wind.y * 1.3, 1.8, dt);
    let sink = (push > 0 ? 3.7 : push < 0 ? 1.7 : 2.3) / (1 + 0.28 * Math.min(4, this.boons.glide));
    for (const u of this.updrafts) {
      if ((p.x - u.x) ** 2 + (p.z - u.z) ** 2 < (u.radius + 0.6) ** 2 && p.y > u.y - 1 && p.y < u.y + u.height) {
        const k = 1 - clamp((p.y - u.y) / u.height, 0, 1) ** 3;
        sink = -u.strength * k;
        this.inUpdraft = true;
      }
    }
    this.vel.y = damp(this.vel.y, -sink, this.inUpdraft ? 2.2 : 3.2, dt);
    p.x += this.vel.x * dt;
    p.z += this.vel.z * dt;
    p.y += this.vel.y * dt;
    this.animSpeed = speed;
    this.drain(this.inUpdraft ? 1 : 5.2, dt);
    this.events.glided(Math.hypot(this.vel.x, this.vel.z) * dt);

    if (input.jump || input.drop || this.exhausted) {
      this.state = 'air';
      this.airTime = 0;
      this.events.sail(false);
      return;
    }
    const wall = this.collide(Math.sin(this.yaw), Math.cos(this.yaw), 0.2);
    if (wall && wall.into > 0.6 && wall.k.y1 + (wall.k.rise || 0) - p.y > 0.9) {
      this.events.sail(false);
      this.grabWall(wall);
      return;
    }
    if (this.touchDown(true, Math.sin(this.yaw), Math.cos(this.yaw))) this.events.sail(false);
  }

  swimming(dt, input, mx, mz, moving) {
    const p = this.pos, world = this.world;
    const tired = this.exhausted;
    const sprint = input.sprint && moving && !tired && this.stamina > 0;
    const speed = tired ? 1.3 : sprint ? 5.6 : 3.3;
    this.steer(dt, mx, mz, speed, 4);
    this.face(dt, this.vel.x, this.vel.z, 7);
    const ease = 1 + 0.4 * this.boons.swim;
    if (sprint) this.drain(14 / ease, dt);
    else if (moving && !tired) this.drain(3.2 / ease, dt);
    else this.regen(moving ? 4 : 11, dt);
    p.x += this.vel.x * dt;
    p.z += this.vel.z * dt;
    const t = this.events.time();
    if (p.y > SWIM_Y + 0.25 || this.vel.y > 0.5) {
      this.vel.y -= GRAVITY * dt;
      p.y += this.vel.y * dt;
    } else {
      this.vel.y = damp(this.vel.y, 0, 3, dt);
      p.y = damp(p.y, SWIM_Y + Math.sin(t * 2.1) * 0.05, 3.2, dt) + this.vel.y * dt;
    }
    this.animSpeed = Math.hypot(this.vel.x, this.vel.z);
    if (moving) {
      this.stride += this.animSpeed * dt;
      if (this.stride > 1.9) { this.stride = 0; this.events.stroke(); }
    }
    const wall = this.collide(mx, mz, 0.3);
    if (wall && moving && wall.into > 0.6 && !tired && wall.k.y1 > 0.1) { this.grabWall(wall); return; }
    const floor = this.floorAt(p.x, p.z, p.y, 0.9);
    if (floor.h > SWIM_Y + 0.05 && p.y <= floor.h + 0.4) {
      this.state = 'ground';
      p.y = floor.h;
      return;
    }
    if (input.jump && p.y < SWIM_Y + 0.2) {
      this.vel.y = 6.2;
      this.state = 'air';
      this.airTime = 0;
      this.events.splash(0.3);
    }
    if (input.drop && world.groundHeight(p.x, p.z) < -2.2 && this.stamina > 8) {
      this.state = 'dive';
      this.vel.y = -3.2;
      this.events.splash(0.4);
    }
  }

  diving(dt, input, camYaw, camPitch) {
    const p = this.pos;
    const fx = Math.sin(camYaw), fz = Math.cos(camYaw);
    const cp = Math.cos(camPitch), sp = Math.sin(camPitch);
    const sprint = input.sprint && !this.exhausted;
    const speed = sprint ? 5.4 : 3.4;
    const tx = (fx * input.y * cp - fz * input.x) * speed;
    const tz = (fz * input.y * cp + fx * input.x) * speed;
    let ty = -sp * input.y * speed + (input.jumpHeld ? 3 : 0) - (input.dropHeld ? 3 : 0);
    if (this.exhausted) ty = 3.6;
    this.vel.x = damp(this.vel.x, tx, 3.5, dt);
    this.vel.z = damp(this.vel.z, tz, 3.5, dt);
    this.vel.y = damp(this.vel.y, ty, 3.5, dt);
    p.x += this.vel.x * dt;
    p.y += this.vel.y * dt;
    p.z += this.vel.z * dt;
    this.face(dt, this.vel.x, this.vel.z, 7);
    this.drain((sprint ? 13 : 6) / (1 + 0.4 * this.boons.swim), dt);
    this.collide(0, 0, 0.3);
    const floor = this.floorAt(p.x, p.z, p.y, 0.8).h;
    if (p.y < floor + 0.05) p.y = floor + 0.05;
    this.animSpeed = this.vel.length();
    this.stride += this.animSpeed * dt;
    if (this.stride > 2.6) { this.stride = 0; this.events.stroke(); }
    if (p.y > SWIM_Y - 0.05) {
      this.state = 'swim';
      this.vel.y = 0;
      this.events.splash(0.35);
    }
  }

  climbing(dt, input) {
    const p = this.pos, world = this.world;
    const n = world.normalAt(p.x, p.z, 0.8);
    const l = Math.hypot(n.x, n.z);
    if (l < 0.05) { this.state = 'ground'; return; }
    const ux = -n.x / l, uz = -n.z / l;
    const angle = Math.acos(clamp(n.y, 0, 1));
    this.climbAngle = angle;
    this.yaw = dampAngle(this.yaw, Math.atan2(ux, uz), 10, dt);
    const speed = 2.55 * (1 + 0.22 * Math.min(4, this.boons.climb));
    let up = input.y, side = input.x;
    let k = speed;
    if (this.leap > 0) { this.leap -= dt; up = 1; k = speed * 3.4; }
    const along = Math.max(0.22, Math.cos(angle));
    p.x += (ux * up * along - uz * side) * k * dt;
    p.z += (uz * up * along + ux * side) * k * dt;
    this.collide(0, 0, 1.0);
    p.y = world.groundHeight(p.x, p.z);
    const moving = Math.abs(up) + Math.abs(side) > 0.1;
    this.animSpeed = moving ? k : 0;
    this.drain(moving ? 8.5 : 1.6, dt);
    if (moving) {
      this.stride += k * dt;
      if (this.stride > 0.95) { this.stride = 0; this.events.scrape(); }
    }
    // hold the body against the face rather than inside it
    const t = Math.max(0.5, Math.tan(angle));
    const off = clamp(0.9 / t - 0.36 / Math.max(0.5, Math.sin(angle)), -0.35, 0.55);
    this.visualOffset.set(ux * off, 0, uz * off);

    const here = world.normalAt(p.x, p.z, 0.8);
    if (here.y > 0.73) {
      // over the lip
      this.state = 'ground';
      p.x += ux * (input.y > 0 ? 0.35 : 0);
      p.z += uz * (input.y > 0 ? 0.35 : 0);
      p.y = world.groundHeight(p.x, p.z);
      this.vel.set(0, 0, 0);
      return;
    }
    if (input.jump && this.stamina > 10 && this.leap <= 0) {
      this.leap = 0.22;
      this.stamina = Math.max(0, this.stamina - 11);
      this.events.jump();
    }
    if (input.drop) {
      this.state = 'air';
      this.vel.set(-ux * 3.4, 1, -uz * 3.4);
      p.x -= ux * 0.5;
      p.z -= uz * 0.5;
      p.y += 0.25;
      this.airTime = 0;
    } else if (this.exhausted) {
      this.state = 'slide';
    }
    if (p.y < SWIM_Y && world.groundHeight(p.x, p.z) < -1.3) this.splashIn();
  }

  onWall(dt, input) {
    const p = this.pos;
    const w = this.wall;
    const { x: nx, z: nz } = this.normal;
    const speed = 2.45 * (1 + 0.22 * Math.min(4, this.boons.climb));
    let up = input.y, k = speed;
    if (this.leap > 0) { this.leap -= dt; up = 1; k = speed * 3.4; }
    p.y += up * k * dt;
    p.x += nz * input.x * speed * dt;
    p.z += -nx * input.x * speed * dt;
    // stick to the face: press slightly inwards and let the shape push back out
    const hit = pushOut(w, p.x - nx * 0.14, p.z - nz * 0.14, RADIUS);
    if (hit) {
      p.x = hit.x;
      p.z = hit.z;
      this.normal = { x: hit.nx, z: hit.nz };
    } else {
      this.state = 'air';
      this.airTime = 0;
      this.vel.set(0, 0, 0);
      return;
    }
    this.yaw = dampAngle(this.yaw, Math.atan2(-hit.nx, -hit.nz), 16, dt);
    const moving = Math.abs(up) + Math.abs(input.x) > 0.1;
    this.animSpeed = moving ? k : 0;
    this.climbAngle = Math.PI / 2;
    this.drain(moving ? 8.5 : 1.6, dt);
    if (moving) {
      this.stride += k * dt;
      if (this.stride > 0.95) { this.stride = 0; this.events.scrape(); }
    }
    const top = topAt(w, p.x - hit.nx * (RADIUS + 0.05), p.z - hit.nz * (RADIUS + 0.05), 0.1) ?? w.y1;
    if (p.y + 1.15 >= top) {
      // haul up over the edge, unless something stands on top
      const depth = w.kind === 'cyl' ? Math.min(0.75, w.r) : 0.7;
      const tx = p.x - hit.nx * (RADIUS + depth), tz = p.z - hit.nz * (RADIUS + depth);
      const ty = this.floorAt(tx, tz, top, 0.8).h;
      this.mantle = { t: 0, from: p.clone(), to: new THREE.Vector3(tx, Math.max(ty, top - 0.1), tz) };
      this.state = 'mantle';
      this.events.jump();
      return;
    }
    const floor = this.floorAt(p.x, p.z, p.y, 0.1).h;
    if (up < 0 && p.y <= floor + 0.02) {
      p.y = floor;
      this.state = 'ground';
      return;
    }
    if (p.y < SWIM_Y && this.world.groundHeight(p.x, p.z) < -1.3) { this.splashIn(); return; }
    if (input.jump && this.stamina > 10 && this.leap <= 0) {
      this.leap = 0.22;
      this.stamina = Math.max(0, this.stamina - 11);
      this.events.jump();
    }
    if (input.drop || this.exhausted) {
      this.state = 'air';
      this.airTime = 0;
      this.vel.set(hit.nx * 3, 0.5, hit.nz * 3);
    }
  }

  mantling(dt) {
    const m = this.mantle;
    m.t += dt / 0.38;
    const t = Math.min(1, m.t);
    const up = Math.min(1, t * 1.6);
    const over = Math.max(0, (t - 0.35) / 0.65);
    this.pos.set(lerp(m.from.x, m.to.x, over), lerp(m.from.y, m.to.y, up) + Math.sin(t * Math.PI) * 0.12, lerp(m.from.z, m.to.z, over));
    this.animSpeed = 3;
    if (t >= 1) {
      this.state = 'ground';
      this.vel.set(0, 0, 0);
      this.land = 0.25;
    }
  }

  sliding(dt, mx, mz) {
    const p = this.pos, world = this.world;
    const n = world.normalAt(p.x, p.z, 0.8);
    const l = Math.hypot(n.x, n.z) || 1;
    this.vel.x = damp(this.vel.x, (n.x / l) * 9 + mx * 3, 2.5, dt);
    this.vel.z = damp(this.vel.z, (n.z / l) * 9 + mz * 3, 2.5, dt);
    p.x += this.vel.x * dt;
    p.z += this.vel.z * dt;
    this.collide(0, 0);
    const g = world.groundHeight(p.x, p.z);
    this.animSpeed = Math.hypot(this.vel.x, this.vel.z);
    this.face(dt, this.vel.x, this.vel.z, 6);
    this.regen(12, dt);
    if (g < p.y - 0.8) { this.state = 'air'; this.vel.y = -3; this.airTime = 0; return; }
    p.y = g;
    if (g < -1.3 && p.y < SWIM_Y) { this.splashIn(); return; }
    if (world.normalAt(p.x, p.z, 0.8).y > 0.72) this.state = 'ground';
    // still holding uphill with breath to spare: catch the slope again
    else if ((mx || mz) && -(mx * n.x + mz * n.z) / l > 0.6 && !this.exhausted && this.stamina > this.maxStamina * 0.2) this.grabSlope();
  }

  animate(dt, wind) {
    const m = this.model;
    m.root.position.copy(this.pos).add(this.visualOffset);
    m.root.rotation.y = this.yaw;
    let state = this.state;
    if (state === 'wall' || state === 'mantle') state = 'climb';
    if (this.sitting) state = 'sit';
    m.animate(dt, {
      state,
      speed: this.animSpeed,
      vy: this.vel.y,
      land: this.land,
      turn: this.turn,
      dive: this.diveLean,
      pitch: clamp(this.vel.y / 4, -0.9, 0.9),
      lean: this.state === 'climb' ? clamp(Math.PI / 2 - this.climbAngle, -0.1, 0.8) : 0,
    });
    m.updateScarf(dt, wind, this.vel);
  }
}
