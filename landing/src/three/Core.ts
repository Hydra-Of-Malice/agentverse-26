import * as THREE from "three";
import type { SceneState } from "./director";

const NOISE = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0);const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.0-g;vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857;vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z);vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0;vec4 s1=floor(b1)*2.0+1.0;vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}`;

/** The agent itself: a molten, breathing core. Turns red when an attack gets through. */
export class Core {
  readonly group = new THREE.Group();
  readonly light: THREE.PointLight;
  private readonly material: THREE.ShaderMaterial;
  private pulse = 0;

  constructor(radius = 1.18) {
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 1 },
        uDanger: { value: 0 },
        uPulse: { value: 0 },
      },
      vertexShader: /* glsl */ `
        uniform float uTime; uniform float uPulse;
        varying vec3 vNormal; varying vec3 vView; varying float vNoise;
        ${NOISE}
        void main(){
          float n = snoise(position * 1.35 + vec3(0.0, uTime * 0.35, uTime * 0.2));
          float n2 = snoise(position * 3.1 - uTime * 0.5) * 0.35;
          vNoise = n + n2;
          vec3 p = position + normal * (vNoise * 0.075 + uPulse * 0.12);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vView = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uIntensity; uniform float uDanger; uniform float uPulse;
        varying vec3 vNormal; varying vec3 vView; varying float vNoise;
        void main(){
          float f = pow(1.0 - max(dot(vNormal, vView), 0.0), 2.2);
          vec3 hot = vec3(1.0, 0.42, 0.08);
          vec3 white = vec3(1.0, 0.86, 0.62);
          vec3 cool = vec3(0.36, 0.42, 1.0);
          vec3 col = mix(hot, white, smoothstep(-0.2, 0.9, vNoise));
          col = mix(col, cool, f * 0.55);
          col = mix(col, vec3(1.0, 0.07, 0.05), clamp(uDanger + uPulse, 0.0, 1.0));
          gl_FragColor = vec4(col * uIntensity * (0.9 + f * 2.4 + uPulse * 2.0), 1.0);
        }`,
    });
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(radius, 40), this.material);
    this.group.add(mesh);

    this.light = new THREE.PointLight("#ff8a33", 20, 0, 2);
    this.group.add(this.light);
  }

  /** An attack reached the agent. */
  hit() {
    this.pulse = Math.min(1, this.pulse + 0.55);
  }

  update(dt: number, t: number, s: SceneState) {
    this.pulse *= Math.exp(-dt * 4);
    const u = this.material.uniforms;
    u.uTime.value = t;
    u.uIntensity.value = s.core * (0.55 + 0.45 * s.dim);
    u.uDanger.value = s.danger * 0.8;
    u.uPulse.value = this.pulse;
    this.light.intensity = (14 + s.open * 26) * s.core * (0.4 + 0.6 * s.dim);
    this.light.color.setRGB(1, 0.54 - s.danger * 0.35, 0.2 - s.danger * 0.12);
  }
}
