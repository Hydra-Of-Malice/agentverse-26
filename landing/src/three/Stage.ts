import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { BloomEffect, EffectComposer, EffectPass, RenderPass, ToneMappingEffect, ToneMappingMode, VignetteEffect } from "postprocessing";
import { gsap, coarsePointer, reducedMotion, scroll } from "../lib/motion";
import { pointer } from "../lib/pointer";
import { Armour, SHELL_RADIUS } from "./Armour";
import { Core } from "./Core";
import { Dust, Packets } from "./Particles";
import { intro, updateDirector } from "./director";

const damp = (a: number, b: number, lambda: number, dt: number) => a + (b - a) * (1 - Math.exp(-lambda * dt));

/** WebGL drivers that run on the CPU. The scene would starve scrolling and clicks there, so the poster is used. */
const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|software rasterizer|microsoft basic render/i;

export function softwareRenderer(gl: WebGLRenderingContext | WebGL2RenderingContext): string | null {
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? "");
  return SOFTWARE_RENDERER.test(name) ? name : null;
}

/** Frames slower than this (under 10 fps) count as crawling. */
const CRAWL_FRAME_S = 1 / 10;
/** Rendered frames ignored at start-up while shaders compile and assets upload. */
const WARMUP_FRAMES = 12;
/** Net crawling frames after which the scene gives up and the poster is shown. */
const CRAWL_LIMIT = 20;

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
  private fade = -1;
  private slowFrames = 0;
  private renderedFrames = 0;
  private crawlFrames = 0;
  private tooSlow?: () => void;
  private running = false;
  private disposed = false;
  /** Reduced motion: frames are only drawn while something actually changes (scroll, resize). */
  private settleUntil = 0;
  private lastScrollY = -1;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: false, depth: false, powerPreference: "high-performance" });
    const software = softwareRenderer(this.renderer.getContext());
    if (software) {
      this.renderer.dispose();
      throw new Error(`software WebGL renderer (${software})`);
    }
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene.background = new THREE.Color("#060607");
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.7;
    pmrem.dispose();

    this.camera.position.set(0, 0, 9.5);

    // white key, cool rim, and a saffron kicker from below that catches the plate edges
    const key = new THREE.DirectionalLight("#ffffff", 2.3);
    key.position.set(-4, 5, 4);
    const rim = new THREE.DirectionalLight("#d4dcff", 2.6);
    rim.position.set(5, 2, -4);
    const under = new THREE.DirectionalLight("#ff7a1a", 1.7);
    under.position.set(0.5, -5, 2.5);
    for (const l of [key, rim, under]) {
      this.scene.add(l);
      this.lights.push({ light: l, base: l.intensity });
    }

    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTexture(), color: "#ff8a2a", transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.glow.scale.setScalar(9);
    this.glow.position.z = -1.2;

    this.dust = new Dust(coarsePointer ? 500 : 1100);
    this.scene.add(this.dust.points);
    this.scene.add(this.root);
    this.root.add(this.glow, this.shell, this.core.group);
    this.buildRings();

    this.composer = new EffectComposer(this.renderer, {
      frameBufferType: THREE.HalfFloatType,
      multisampling: coarsePointer ? 0 : Math.min(4, this.renderer.capabilities.maxSamples),
    });
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new BloomEffect({ intensity: 0.85, luminanceThreshold: 0.72, luminanceSmoothing: 0.25, mipmapBlur: true, radius: 0.7 });
    this.composer.addPass(
      new EffectPass(this.camera, this.bloom, new ToneMappingEffect({ mode: ToneMappingMode.AGX }), new VignetteEffect({ darkness: 0.5, offset: 0.32 })),
    );

    this.resize();
    window.addEventListener("resize", this.resize);
  }

  /** Called with true if the GPU drops the WebGL context, so the page can show the poster instead. */
  onContextLost(fn: () => void) {
    this.renderer.domElement.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.stop();
      fn();
    });
  }

  /** Called once if frames still crawl after the start-up, so the page can show the poster instead. */
  onTooSlow(fn: () => void) {
    this.tooSlow = fn;
  }

  stop() {
    if (!this.running) return;
    this.running = false;
    gsap.ticker.remove(this.tick);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.stop();
    window.removeEventListener("resize", this.resize);
    this.timer.dispose();
    disposeObject(this.scene);
    this.scene.environment?.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }

  private buildRings() {
    const specs = [
      { r: 2.3, tilt: [1.35, 0.15, 0], speed: 0.1, op: 0.16 },
      { r: 2.9, tilt: [1.45, -0.35, 0.25], speed: -0.06, op: 0.09 },
    ];
    for (const s of specs) {
      const mesh = new THREE.Mesh(
        new THREE.TorusGeometry(s.r, 0.0045, 6, 220),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(1.1, 1.1, 1.15), transparent: true, opacity: s.op, toneMapped: false, depthWrite: false }),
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
    if (this.disposed) {
      disposeObject(scale.scene);
      disposeObject(emblem.scene);
      return;
    }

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
      // same material language as the chrome icons: titanium body, saffron strap, polished buckle
      mesh.material =
        name === "strap"
          ? new THREE.MeshPhysicalMaterial({ color: "#ff7a1a", emissive: "#ff5a00", emissiveIntensity: 0.55, metalness: 0.3, roughness: 0.3, clearcoat: 1 })
          : name === "buckle"
            ? new THREE.MeshPhysicalMaterial({ color: "#f4f4f5", metalness: 1, roughness: 0.12 })
            : new THREE.MeshPhysicalMaterial({ color: "#9aa0a8", metalness: 1, roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.12 });
    });
    this.emblem.scale.setScalar(0);
    this.scene.add(this.emblem);
    this.resize();
  }

  start() {
    if (this.running || this.disposed) return;
    this.running = true;
    this.timer.connect(document);
    gsap.ticker.add(this.tick);
  }

  private resize = () => {
    this.settleUntil = performance.now() + 1500;
    // A hidden or collapsed window reports 0; zero-sized render targets make every draw call fail.
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
  };

  private tick = () => {
    this.timer.update();
    const raw = this.timer.getDelta();
    let dt = Math.min(raw, 1 / 20);
    if (reducedMotion) {
      // no idle animation: let the scene settle after a scroll or resize, then stop drawing
      const now = performance.now();
      if (scroll.y !== this.lastScrollY) {
        this.lastScrollY = scroll.y;
        this.settleUntil = now + 1500;
      }
      // Wall time bounds the work even when a slow GPU advances very few simulation frames.
      if (now > this.settleUntil) return;
      dt = Math.min(dt, 1 / 30);
    }
    this.t += dt;
    const s = updateDirector(dt);
    const aspect = this.camera.aspect;
    const fit = aspect < 1 ? THREE.MathUtils.clamp(aspect * 1.15, 0.52, 1) : 1;
    const xs = aspect < 1.2 ? THREE.MathUtils.clamp(aspect / 1.6, 0.18, 1) : 1;

    // shell transform. On portrait screens there's no side column to park it in, so behind dense sections it
    // sinks further back instead of sitting under the text.
    // Where desktop parks it to one side, it drops below the text instead.
    const portrait = aspect < 0.9;
    const back = portrait ? (1 - s.dim) * 3.2 : 0;
    const drop = portrait ? Math.min(Math.abs(s.x), 3.5) * 0.7 : 0;
    this.root.position.set(s.x * xs * (portrait ? 0.4 : 1), s.y - drop, s.z - back);
    this.root.scale.setScalar(s.scale * fit);
    if (!reducedMotion) this.spin += dt * (0.07 + s.spin * 0.22 + Math.min(Math.abs(scroll.velocity) * 0.004, 0.6));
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

    this.glow.material.opacity = (0.1 + s.open * 0.16 + s.gold * 0.1) * s.dim * intro.assemble;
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
    this.scene.environmentIntensity = 0.7 * (0.4 + 0.6 * s.dim);
    this.bloom.intensity = 0.85 * (0.6 + 0.4 * s.dim);

    // behind dense sections the canvas itself fades back (cheap: compositor opacity, no extra pass)
    const fade = Math.round(THREE.MathUtils.clamp(0.12 + s.dim * 1.05, 0.3, 1) * 100) / 100;
    if (fade !== this.fade) {
      this.fade = fade;
      this.renderer.domElement.style.opacity = String(fade);
    }
    // the light sheet covers the whole canvas: keep the state moving but skip the draw
    if (s.dim < 0.02) return;
    this.composer.render(dt);
    this.adapt(dt, raw);
  };

  /** If frames run slow for a while, render fewer pixels; if they crawl, give up on the scene. */
  private adapt(dt: number, raw: number) {
    this.renderedFrames++;
    if (this.renderedFrames > WARMUP_FRAMES && !reducedMotion) {
      // One long frame (a tab switch, a GC pause) is forgiven; a steady crawl is not.
      this.crawlFrames = raw > CRAWL_FRAME_S ? this.crawlFrames + 1 : Math.max(0, this.crawlFrames - 2);
      if (this.crawlFrames > CRAWL_LIMIT) {
        this.stop();
        this.tooSlow?.();
        return;
      }
    }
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

function disposeObject(root: THREE.Object3D) {
  const resources = new Set<{ dispose(): void }>();
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (mesh.geometry) resources.add(mesh.geometry);
    const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const material of materials) {
      resources.add(material);
      for (const value of Object.values(material)) {
        if (value instanceof THREE.Texture) resources.add(value);
      }
    }
  });
  for (const resource of resources) resource.dispose();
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
