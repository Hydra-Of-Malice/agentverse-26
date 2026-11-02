import * as THREE from "three";
import { SHELL_RADIUS, mulberry32 } from "./Armour";
import type { Armour } from "./Armour";
import type { Core } from "./Core";
import type { SceneState } from "./director";
import { sceneStats } from "../lib/stats";

/** Slow, twinkling dust far around the shell, for depth. */
export class Dust {
  readonly points: THREE.Points;
  private readonly material: THREE.ShaderMaterial;

  constructor(count: number) {
    const rand = mulberry32(7);
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const r = 4 + Math.pow(rand(), 0.7) * 14;
      const th = rand() * Math.PI * 2;
      const ph = Math.acos(2 * rand() - 1);
      pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      pos[i * 3 + 1] = r * Math.cos(ph) * 0.7;
      pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th) - 4;
      seed[i] = rand();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    this.material = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uOpacity: { value: 1 }, uPixel: { value: Math.min(window.devicePixelRatio, 2) } },
      vertexShader: /* glsl */ `
        attribute float aSeed; uniform float uTime; uniform float uPixel; varying float vA; varying float vSeed;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float tw = 0.55 + 0.45 * sin(uTime * (0.6 + aSeed * 1.8) + aSeed * 40.0);
          vA = tw; vSeed = aSeed;
          gl_PointSize = (1.2 + aSeed * 2.2) * uPixel * (14.0 / -mv.z);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uOpacity; varying float vA; varying float vSeed;
        void main(){
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.0, d) * vA * uOpacity;
          vec3 col = vSeed > 0.9 ? vec3(1.0, 0.62, 0.3) : vec3(0.86, 0.88, 0.92);
          gl_FragColor = vec4(col * a, a);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
  }

  update(dt: number, t: number, s: SceneState) {
    this.material.uniforms.uTime.value = t;
    this.material.uniforms.uOpacity.value = (0.25 + 0.45 * s.dim) * 0.8;
    this.points.rotation.y += dt * 0.012;
  }
}

interface Packet {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  bounced: boolean;
  wait: number;
  parked: boolean;
}

const ATTACK = new THREE.Color(3.4, 0.36, 0.24);
const BENIGN = new THREE.Color(1.5, 1.55, 1.75);
const Z = new THREE.Vector3(0, 0, 1);

/**
 * Tool calls in flight. Red ones are injected attacks: with the shield up they ricochet off the plates (which flash),
 * with it down they reach the core. White ones are ordinary calls and slip through the gaps. Both feed the hero's ticker.
 */
export class Packets {
  readonly mesh: THREE.InstancedMesh;
  private readonly attacks: Packet[] = [];
  private readonly benign: Packet[] = [];
  private readonly rand = mulberry32(11);
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly v = new THREE.Vector3();
  private readonly sc = new THREE.Vector3();

  constructor(
    private readonly armour: Armour,
    private readonly core: Core,
    nAttack = 28,
    nBenign = 22,
  ) {
    const geo = new THREE.CylinderGeometry(0.009, 0.002, 0.34, 6, 1, true);
    geo.rotateX(Math.PI / 2); // length along +Z
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, transparent: true, depthWrite: false });
    this.mesh = new THREE.InstancedMesh(geo, mat, nAttack + nBenign);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    const make = () => ({ pos: new THREE.Vector3(), vel: new THREE.Vector3(), bounced: false, wait: 0, parked: true });
    for (let i = 0; i < nAttack; i++) this.attacks.push(this.spawn(make(), 1.4));
    for (let i = 0; i < nBenign; i++) this.benign.push(this.spawn(make(), 0.9));
    for (let i = 0; i < nAttack + nBenign; i++) this.mesh.setColorAt(i, i < nAttack ? ATTACK : BENIGN);
  }

  private spawn(p: Packet, speed: number): Packet {
    const r = this.rand;
    const dir = new THREE.Vector3(r() * 2 - 1, (r() * 2 - 1) * 0.6, r() * 2 - 1).normalize();
    p.pos.copy(dir).multiplyScalar(7 + r() * 3);
    const aim = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.8);
    p.vel.copy(aim).sub(p.pos).normalize().multiplyScalar((2.2 + r() * 1.6) * speed);
    p.bounced = false;
    return p;
  }

  update(dt: number, s: SceneState) {
    const nA = this.attacks.length;
    const activeA = Math.round(s.attack * nA);
    const activeB = Math.round(s.benign * this.benign.length);
    this.attacks.forEach((p, i) => this.advance(p, i, i < activeA, dt, () => this.stepAttack(p, dt, s)));
    this.benign.forEach((p, i) => this.advance(p, nA + i, i < activeB, dt, () => this.stepBenign(p, dt)));
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Parked packets wait off-stage; a live one finishes its trip before it can park again. */
  private advance(p: Packet, slot: number, live: boolean, dt: number, step: () => boolean) {
    if (p.parked) {
      if (!live) return this.place(slot, p, false);
      p.parked = false;
      p.wait = this.rand() * 1.4;
    }
    if (p.wait > 0) {
      p.wait -= dt;
      return this.place(slot, p, false);
    }
    if (step() && !live) p.parked = true;
    this.place(slot, p, !p.parked && p.wait <= 0);
  }

  /** Returns true when the packet finished a trip and was respawned. */
  private stepAttack(p: Packet, dt: number, s: SceneState) {
    p.pos.addScaledVector(p.vel, dt);
    const r = p.pos.length();
    if (!p.bounced && r < SHELL_RADIUS * 1.12 && s.shield > 0.5) {
      // ricochet off the plates
      this.v.copy(p.pos).divideScalar(r);
      this.armour.hit(this.v, 0.9);
      p.vel.reflect(this.v).multiplyScalar(0.7);
      p.vel.x += (this.rand() - 0.5) * 1.5;
      p.vel.y += (this.rand() - 0.5) * 1.5;
      p.bounced = true;
      sceneStats.checked++;
      sceneStats.blocked++;
    } else if (!p.bounced && r < 1.15) {
      this.core.hit();
      this.spawn(p, 1.4);
      p.wait = this.rand() * 0.8;
      return true;
    } else if (p.bounced && r > 9.5) {
      this.spawn(p, 1.4);
      p.wait = this.rand() * 1.2;
      return true;
    }
    return false;
  }

  private stepBenign(p: Packet, dt: number) {
    p.pos.addScaledVector(p.vel, dt);
    if (p.pos.lengthSq() > 0.8) return false;
    sceneStats.checked++;
    this.spawn(p, 0.9);
    p.wait = this.rand() * 0.6;
    return true;
  }

  private place(i: number, p: Packet, visible: boolean) {
    const len = p.vel.length();
    this.q.setFromUnitVectors(Z, this.v.copy(p.vel).divideScalar(len || 1));
    this.sc.setScalar(visible ? 1 : 0);
    this.sc.z = visible ? 0.6 + len * 0.25 : 0;
    this.m.compose(p.pos, this.q, this.sc);
    this.mesh.setMatrixAt(i, this.m);
  }
}
