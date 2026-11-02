import * as THREE from "three";
import type { SceneState } from "./director";

export const SHELL_RADIUS = 1.6;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const X_AXIS = new THREE.Vector3(1, 0, 0);

const TITANIUM = new THREE.Color("#8e939b");
const ANODISED = new THREE.Color("#c9773a");
const SAFFRON = new THREE.Color("#ff8a2a");
const RED = new THREE.Color("#ff4a14");

/**
 * The kavach: one Blender-modelled plate, instanced on golden-angle points of a sphere. Each plate hangs toward the
 * south pole like a pangolin's scales and hinges outward on `open`, under the cursor, and when an attack hits it.
 * The plate geometry hinges at its origin, hangs along -Y and faces +Z (see blender/build_models.py).
 */
export class Armour {
  readonly mesh: THREE.InstancedMesh;
  private readonly count: number;
  private readonly home: THREE.Vector3[] = [];
  private readonly homeQ: THREE.Quaternion[] = [];
  private readonly dirs: THREE.Vector3[] = [];
  private readonly scatter: THREE.Vector3[] = [];
  private readonly scatterQ: THREE.Quaternion[] = [];
  private readonly delay: Float32Array;
  private readonly heat: Float32Array;
  private readonly glow: THREE.InstancedBufferAttribute;
  private readonly size: number;
  private readonly material: THREE.MeshPhysicalMaterial;

  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly qLift = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();

  constructor(geometry: THREE.BufferGeometry, count: number) {
    this.count = count;
    this.size = Math.sqrt((1.8 * 4 * Math.PI * SHELL_RADIUS * SHELL_RADIUS) / count / 1.05);
    this.delay = new Float32Array(count);
    this.heat = new Float32Array(count);

    this.material = new THREE.MeshPhysicalMaterial({
      color: TITANIUM.clone(),
      metalness: 1,
      roughness: 0.3,
      clearcoat: 0.5,
      clearcoatRoughness: 0.2,
      envMapIntensity: 1.35,
    });
    // Per-plate glow (cursor warmth, impact flashes) goes straight into emissive light so bloom picks it up.
    this.material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec3 aGlow;\nvarying vec3 vGlow;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGlow = aGlow;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vGlow;")
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vGlow;");
    };

    this.glow = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
    this.glow.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("aGlow", this.glow);

    this.mesh = new THREE.InstancedMesh(geometry, this.material, count);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;

    const down = new THREE.Vector3();
    const xAxis = new THREE.Vector3();
    const yAxis = new THREE.Vector3();
    const basis = new THREE.Matrix4();
    const rand = mulberry32(26);
    for (let i = 0; i < count; i++) {
      const y = 1 - (2 * (i + 0.5)) / count;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const th = i * GOLDEN_ANGLE;
      const n = new THREE.Vector3(r * Math.cos(th), y, r * Math.sin(th));
      down.set(0, -1, 0).addScaledVector(n, n.y);
      if (down.lengthSq() < 1e-6) down.set(1, 0, 0);
      down.normalize();
      yAxis.copy(down).negate();
      xAxis.crossVectors(yAxis, n).normalize();
      basis.makeBasis(xAxis, yAxis, n);

      this.dirs.push(n);
      this.home.push(n.clone().multiplyScalar(SHELL_RADIUS));
      this.homeQ.push(new THREE.Quaternion().setFromRotationMatrix(basis));

      // Intro: plates start scattered in a loose spiral and fly home top-to-bottom.
      const swirl = new THREE.Vector3().copy(n).applyAxisAngle(new THREE.Vector3(0, 1, 0), 1.8 + rand() * 1.2);
      this.scatter.push(swirl.multiplyScalar(SHELL_RADIUS + 3.5 + rand() * 6).add(new THREE.Vector3(0, (rand() - 0.3) * 4, 0)));
      this.scatterQ.push(new THREE.Quaternion().setFromEuler(new THREE.Euler(rand() * 6.3, rand() * 6.3, rand() * 6.3)));
      this.delay[i] = (i / count) * 0.55 + rand() * 0.12;
    }
  }

  /** An impact near `dirLocal` (unit vector in shell space) makes nearby plates jump and flash. */
  hit(dirLocal: THREE.Vector3, strength = 1) {
    for (let i = 0; i < this.count; i++) {
      const d = this.dirs[i].distanceToSquared(dirLocal);
      if (d < 0.09) this.heat[i] = Math.min(1.4, this.heat[i] + strength * (1 - d / 0.09));
    }
  }

  update(dt: number, t: number, s: SceneState, assemble: number, cursor: THREE.Vector3 | null, hover: number) {
    const cool = Math.exp(-dt * 3);
    this.material.color.copy(TITANIUM).lerp(ANODISED, s.gold * 0.85);
    this.material.roughness = 0.3 - s.gold * 0.06;
    const glowArr = this.glow.array as Float32Array;

    for (let i = 0; i < this.count; i++) {
      const n = this.dirs[i];
      this.heat[i] *= cool;
      const heat = this.heat[i];

      let ripple = 0;
      if (cursor && hover > 0.001) {
        const d = this.home[i].distanceToSquared(cursor);
        ripple = hover * Math.exp(-d / 0.32);
      }
      const lift =
        s.open * 1.05 * (0.55 + 0.45 * (1 - Math.abs(n.y))) +
        0.07 * Math.sin(t * 1.25 + i * 0.13) * (0.35 + s.open) +
        ripple * 0.95 +
        heat * 0.55;

      this.qLift.setFromAxisAngle(X_AXIS, -lift);
      this.q.copy(this.homeQ[i]).multiply(this.qLift);
      this.p.copy(this.home[i]).multiplyScalar(1 + heat * 0.05 + ripple * 0.04);
      let k = this.size;

      if (assemble < 1) {
        const local = Math.min(1, Math.max(0, (assemble - this.delay[i]) / 0.33));
        const e = 1 - Math.pow(1 - local, 3);
        this.p.lerpVectors(this.scatter[i], this.p, e);
        this.q.slerpQuaternions(this.scatterQ[i], this.q, e);
        k *= 0.35 + 0.65 * e;
        if (local <= 0) k = 0;
      }

      this.s.setScalar(k);
      this.m.compose(this.p, this.q, this.s);
      this.mesh.setMatrixAt(i, this.m);

      const w = ripple > 0.01 ? ripple * 1.6 : 0;
      const h = heat > 0.01 ? heat * 1.5 : 0;
      glowArr[i * 3] = SAFFRON.r * w + RED.r * h;
      glowArr[i * 3 + 1] = SAFFRON.g * w + RED.g * h;
      glowArr[i * 3 + 2] = SAFFRON.b * w + RED.b * h;
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.glow.needsUpdate = true;
  }
}

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export { mulberry32 };
