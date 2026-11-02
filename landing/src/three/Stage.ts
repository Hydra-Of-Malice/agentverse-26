import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
  BlendFunction,
  BloomEffect,
  ChromaticAberrationEffect,
  EffectComposer,
  EffectPass,
  NoiseEffect,
  RenderPass,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from "postprocessing";
import { gsap, coarsePointer, scroll } from "../lib/motion";
import { pointer } from "../lib/pointer";
import { Armour, SHELL_RADIUS } from "./Armour";
import { Core } from "./Core";
import { Dust, Packets } from "./Particles";
import { intro, updateDirector } from "./director";

const damp = (a: number, b: number, lambda: number, dt: number) => a + (b - a) * (1 - Math.exp(-lambda * dt));

export class Stage {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(32, 1, 0.1, 80);
  private readonly composer: EffectComposer;
  private readonly bloom: BloomEffect;
  private readonly root = new THREE.Group();
  private readonly shell = new THREE.Group();
  private readonly lights: { light: THREE.Light; base: number }[] = [];
  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private readonly inv = new THREE.Matrix4();
  private readonly localRay = new THREE.Ray();
  private readonly hitPoint = new THREE.Vector3();
  private readonly hitSphere = new THREE.Sphere(new THREE.Vector3(), SHELL_RADIUS * 1.05);
  private readonly timer = new THREE.Timer();

  private armour!: Armour;
  private core = new Core();
  private dust: Dust;
  private packets!: Packets;
  private word!: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private glow: THREE.Sprite;
  private rings: THREE.Mesh[] = [];
  private emblem?: THREE.Object3D;

  private t = 0;
  private spin = 0;
  private hover = 0;
  private rx = 0;
  private ry = 0;
  private camX = 0;
  private camY = 0;
  private dpr = Math.min(window.devicePixelRatio, coarsePointer ? 1.5 : 1.75);
  private slowFrames = 0;
  private running = false;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: false, depth: false, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene.background = new THREE.Color("#07070a");
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    pmrem.dispose();

    this.camera.position.set(0, 0, 9.5);

    const key = new THREE.DirectionalLight("#ffd3a3", 2.4);
    key.position.set(-4, 5, 4);
    const rim = new THREE.DirectionalLight("#6f7cff", 3.2);
    rim.position.set(5, 2, -4);
    const under = new THREE.DirectionalLight("#ff6a2a", 0.8);
    under.position.set(0, -5, 2);
    for (const l of [key, rim, under]) {
      this.scene.add(l);
      this.lights.push({ light: l, base: l.intensity });
    }

    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTexture(), color: "#ff8c3a", transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.glow.scale.setScalar(9);
    this.glow.position.z = -1.2;

    this.dust = new Dust(coarsePointer ? 700 : 1500);
    this.scene.add(this.dust.points);
    this.scene.add(this.root);
    this.root.add(this.glow, this.shell, this.core.group);
    this.buildRings();

    this.composer = new EffectComposer(this.renderer, {
      frameBufferType: THREE.HalfFloatType,
      multisampling: coarsePointer ? 0 : Math.min(4, this.renderer.capabilities.maxSamples),
    });
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new BloomEffect({ intensity: 1.15, luminanceThreshold: 0.62, luminanceSmoothing: 0.3, mipmapBlur: true, radius: 0.72 });
    this.composer.addPass(new EffectPass(this.camera, this.bloom, new ToneMappingEffect({ mode: ToneMappingMode.AGX })));
    const noise = new NoiseEffect({ blendFunction: BlendFunction.OVERLAY, premultiply: true });
    noise.blendMode.opacity.value = 0.32;
    const ca = new ChromaticAberrationEffect({ offset: new THREE.Vector2(0.0007, 0.0005), radialModulation: true, modulationOffset: 0.35 });
    this.composer.addPass(new EffectPass(this.camera, ca, noise, new VignetteEffect({ darkness: 0.62, offset: 0.28 })));

    this.resize();
    window.addEventListener("resize", this.resize);
  }

  private buildRings() {
    const specs = [
      { r: 2.35, tilt: [1.2, 0.2, 0], speed: 0.12, op: 0.34 },
      { r: 2.75, tilt: [1.45, -0.5, 0.3], speed: -0.08, op: 0.22 },
      { r: 3.3, tilt: [1.1, 0.7, -0.2], speed: 0.05, op: 0.14 },
    ];
    for (const s of specs) {
      const mesh = new THREE.Mesh(
        new THREE.TorusGeometry(s.r, 0.0045, 6, 220),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 0.6, 2.2), transparent: true, opacity: s.op, toneMapped: false, depthWrite: false }),
      );
      mesh.rotation.set(s.tilt[0], s.tilt[1], s.tilt[2]);
      mesh.userData = { speed: s.speed, op: s.op };
      this.rings.push(mesh);
      this.root.add(mesh);
    }
  }

  async load(onProgress: (p: number) => void) {
    const manager = new THREE.LoadingManager();
    manager.onProgress = (_url, loaded, total) => onProgress(loaded / total);
    const loader = new GLTFLoader(manager);
    const [scale, emblem] = await Promise.all([loader.loadAsync("/models/scale.glb"), loader.loadAsync("/models/emblem.glb")]);

    let geometry: THREE.BufferGeometry | null = null;
    scale.scene.traverse((o) => {
      if (!geometry && (o as THREE.Mesh).isMesh) geometry = (o as THREE.Mesh).geometry;
    });
    if (!geometry) throw new Error("scale.glb has no mesh");
    this.armour = new Armour(geometry, coarsePointer ? 440 : 640);
    this.shell.add(this.armour.mesh);
    this.packets = new Packets(this.armour, this.core);
    this.root.add(this.packets.mesh);

    this.emblem = emblem.scene;
    this.emblem.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const old = mesh.material as THREE.MeshStandardMaterial;
      const name = old.name;
      mesh.material =
        name === "strap"
          ? new THREE.MeshPhysicalMaterial({ color: "#ff9933", emissive: "#ff6a00", emissiveIntensity: 0.9, metalness: 0.3, roughness: 0.35, clearcoat: 1 })
          : name === "buckle"
            ? new THREE.MeshPhysicalMaterial({ color: "#f4f1ea", metalness: 1, roughness: 0.16 })
            : new THREE.MeshPhysicalMaterial({ color: "#1d2577", metalness: 0.75, roughness: 0.26, clearcoat: 1, clearcoatRoughness: 0.15 });
    });
    this.emblem.scale.setScalar(0);
    this.scene.add(this.emblem);

    await document.fonts.ready;
    this.word = wordPlane();
    this.scene.add(this.word);
    this.resize();
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.timer.connect(document);
    gsap.ticker.add(this.tick);
  }

  private resize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    if (this.word) {
      const dist = this.camera.position.z - this.word.position.z;
      const viewW = 2 * dist * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * this.camera.aspect;
      const s = Math.max(viewW * 0.98, 7);
      this.word.scale.set(s, s, 1);
    }
  };

  private tick = () => {
    this.timer.update();
    const dt = Math.min(this.timer.getDelta(), 1 / 20);
    this.t += dt;
    const s = updateDirector(dt);
    const aspect = this.camera.aspect;
    const fit = aspect < 1 ? THREE.MathUtils.clamp(aspect * 1.15, 0.52, 1) : 1;
    const xs = aspect < 1.2 ? THREE.MathUtils.clamp(aspect / 1.6, 0.18, 1) : 1;

    // shell transform
    this.root.position.set(s.x * xs, s.y, s.z);
    this.root.scale.setScalar(s.scale * fit);
    this.spin += dt * (0.07 + s.spin * 0.22 + Math.min(Math.abs(scroll.velocity) * 0.004, 0.6));
    this.ry = damp(this.ry, pointer.nx * 0.35, 2.5, dt);
    this.rx = damp(this.rx, -pointer.ny * 0.2 + s.tilt, 2.5, dt);
    this.shell.rotation.set(this.rx, this.spin + this.ry, 0);
    for (const ring of this.rings) {
      ring.rotation.z += dt * ring.userData.speed * (1 + s.spin);
      (ring.material as THREE.MeshBasicMaterial).opacity = ring.userData.op * (0.3 + 0.7 * s.dim) * intro.assemble;
    }

    // camera drifts with the pointer
    this.camX = damp(this.camX, pointer.nx * 0.35, 2, dt);
    this.camY = damp(this.camY, pointer.ny * 0.22, 2, dt);
    this.camera.position.set(this.camX, this.camY, 9.5);
    this.camera.lookAt(0, 0, 0);

    // cursor → point on the shell, in shell space
    let cursor: THREE.Vector3 | null = null;
    if (pointer.active && !coarsePointer && this.armour) {
      this.ndc.set(pointer.nx, pointer.ny);
      this.raycaster.setFromCamera(this.ndc, this.camera);
      this.shell.updateWorldMatrix(true, false);
      this.inv.copy(this.shell.matrixWorld).invert();
      this.localRay.copy(this.raycaster.ray).applyMatrix4(this.inv);
      const hit = this.localRay.intersectSphere(this.hitSphere, this.hitPoint);
      if (hit) cursor = this.hitPoint;
    }
    this.hover = damp(this.hover, cursor ? s.dim : 0, cursor ? 6 : 2, dt);

    if (this.armour) {
      this.armour.update(dt, this.t, s, intro.assemble, cursor, this.hover);
      this.packets.update(dt, s);
    }
    this.core.update(dt, this.t, s);
    this.core.group.scale.setScalar(0.25 + 0.75 * intro.assemble);
    this.dust.update(dt, this.t, s);

    if (this.word) {
      this.word.material.opacity = s.word * intro.assemble * 0.95;
      this.word.position.y = (1 - intro.assemble) * -0.6 + scroll.y * 0.0012;
      this.word.visible = this.word.material.opacity > 0.002;
    }
    this.glow.material.opacity = (0.16 + s.open * 0.22 + s.gold * 0.12) * s.dim * intro.assemble;
    this.glow.material.color.setRGB(1, 0.55 - s.danger * 0.35, 0.23 - s.danger * 0.15);

    if (this.emblem) {
      // the badge waits until the finale is nearly centred, then rises
      const e = THREE.MathUtils.smoothstep(s.emblem, 0.55, 1);
      this.emblem.visible = e > 0.01;
      this.emblem.position.set(this.root.position.x, this.root.position.y + 0.05 + Math.sin(this.t * 1.2) * 0.06, this.root.position.z + 2.1 * fit);
      this.emblem.scale.setScalar(e * 0.8 * fit * (0.6 + 0.4 * s.scale));
      this.emblem.rotation.set(-this.rx * 0.6, Math.sin(this.t * 0.7) * 0.45 + this.ry, 0);
    }

    for (const { light, base } of this.lights) light.intensity = base * (0.35 + 0.65 * s.dim);
    this.scene.environmentIntensity = 0.55 * (0.4 + 0.6 * s.dim);
    this.bloom.intensity = 1.15 * (0.6 + 0.4 * s.dim);

    this.composer.render(dt);
    this.adapt(dt);
  };

  /** If frames run slow for a while, render fewer pixels. */
  private adapt(dt: number) {
    if (this.t < 2.5 || this.dpr <= 1) return;
    this.slowFrames = dt > 1 / 40 ? this.slowFrames + 1 : Math.max(0, this.slowFrames - 2);
    if (this.slowFrames > 45) {
      this.dpr = Math.max(1, this.dpr - 0.25);
      this.renderer.setPixelRatio(this.dpr);
      this.resize();
      this.slowFrames = 0;
    }
  }
}

function radialTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.25, "rgba(255,255,255,0.35)");
  grad.addColorStop(0.6, "rgba(255,255,255,0.06)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** The giant word behind the shell, drawn once into a texture so the armour can sit in front of it. */
function wordPlane() {
  const W = 2600;
  const H = 640;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  g.font = `760 520px "Bricolage Grotesque Variable", "Bricolage Grotesque", system-ui, sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  if ("letterSpacing" in g) (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = "-26px";
  const grad = g.createLinearGradient(0, 90, 0, H - 40);
  grad.addColorStop(0, "rgba(236,232,223,0.92)");
  grad.addColorStop(0.62, "rgba(236,232,223,0.38)");
  grad.addColorStop(1, "rgba(236,232,223,0.04)");
  g.fillStyle = grad;
  g.fillText("KAVACH", W / 2, H / 2 + 18, W - 40);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1, H / W),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }),
  );
  mesh.position.z = -3.2;
  mesh.renderOrder = -1;
  return mesh;
}
