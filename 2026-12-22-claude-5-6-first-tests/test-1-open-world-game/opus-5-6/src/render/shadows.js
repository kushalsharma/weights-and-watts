// Four stabilised shadow cascades packed into one depth atlas. Far cascades refresh less often.
import * as THREE from '../../vendor/three.module.js';
import { U } from './glsl.js';

const FAR = [16, 58, 210, 1050];
export class Shadows {
  constructor(renderer, size = 4096) {
    this.r = renderer; this.size = size;
    const dt = new THREE.DepthTexture(size, size, THREE.UnsignedIntType); dt.compareFunction = THREE.LessEqualCompare; dt.minFilter = dt.magFilter = THREE.LinearFilter;
    this.rt = new THREE.WebGLRenderTarget(size, size, { depthTexture: dt, depthBuffer: true, format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.cams = FAR.map((_, i) => { const c = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); c.layers.set(i + 1); c.matrixAutoUpdate = false; return c; });
    U.tShadow.value = dt; U.uShadowT.value.w = 1 / size; this.frame = 0; this.casters = new Set();
    this.lastDir = new THREE.Vector3();
  }
  /** Registers a mesh. cascades: list of cascade indices it should be drawn into. */
  add(mesh, cascades, main = true) { mesh.layers.disableAll(); if (main) mesh.layers.enable(0); for (const c of cascades) mesh.layers.enable(c + 1); this.casters.add(mesh); mesh.userData.main = mesh.material; return mesh; }
  remove(mesh) { this.casters.delete(mesh); }
  invalidate() { this.frame = 0; }

  render(scene, camera) {
    if (!U.uShadowOn.value) return;
    const r = this.r, dir = U.uSunDir.value, S = this.size / 2, f = this.frame++;
    let swapped = false;
    const auto = r.autoClear; r.autoClear = false;
    for (let i = 0; i < 4; i++) {
      if (f > 3 && ((i === 2 && f % 2) || (i === 3 && f % 4 !== 1))) continue;
      if (!swapped) { swapped = true; for (const m of this.casters) { m.userData.main = m.material; m.material = m.userData.depth || m.material.userData.depth; } }
      const near = i ? FAR[i - 1] * 0.6 : 0.3, far = FAR[i], t = Math.tan(camera.fov * Math.PI / 360), k = t * t * (1 + camera.aspect * camera.aspect);
      // bounding sphere of the view slice
      let c = (near + far) / 2 * (1 + k), rad; if (c > far) { c = far; rad = far * Math.sqrt(k); } else rad = Math.hypot(far - c, far * Math.sqrt(k)); rad = Math.ceil(rad * 8) / 8;
      const cam = this.cams[i], tx = rad * 2 / S;
      ctr.set(0, 0, -1).applyQuaternion(camera.quaternion).multiplyScalar(c).add(camera.position);
      zAx.copy(dir); xAx.set(0, 1, 0).cross(zAx).normalize(); yAx.copy(zAx).cross(xAx);
      const px = Math.round(ctr.dot(xAx) / tx) * tx, py = Math.round(ctr.dot(yAx) / tx) * tx, pz = ctr.dot(zAx), back = rad + (i < 2 ? 160 : 700);
      cam.left = -rad; cam.right = rad; cam.top = rad; cam.bottom = -rad; cam.near = 0; cam.far = back + rad + (i === 3 ? 300 : 20); cam.updateProjectionMatrix();
      cam.matrixWorld.makeBasis(xAx, yAx, zAx).setPosition(xAx.x * px + yAx.x * py + zAx.x * (pz + back), xAx.y * px + yAx.y * py + zAx.y * (pz + back), xAx.z * px + yAx.z * py + zAx.z * (pz + back));
      cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); cam.matrixWorldAutoUpdate = false;
      U.uShadowM.value[i].copy(bias).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
      if (i < 3) U.uShadowT.value.setComponent(i, tx); else this.t3 = tx;
      const vx = (i & 1) * S, vy = (i >> 1) * S; this.rt.viewport.set(vx, vy, S, S); this.rt.scissor.set(vx, vy, S, S); this.rt.scissorTest = true;
      r.setRenderTarget(this.rt); r.clear(true, true, false); this.current = i; if (this.onCascade) this.onCascade(i, cam); r.render(scene, cam);
    }
    if (swapped) for (const m of this.casters) m.material = m.userData.main;
    r.autoClear = auto; r.setRenderTarget(null);
  }
}
const ctr = new THREE.Vector3(), xAx = new THREE.Vector3(), yAx = new THREE.Vector3(), zAx = new THREE.Vector3();
const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
