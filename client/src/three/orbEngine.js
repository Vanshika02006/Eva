// Eva's 3D presence: a noise-displaced shader sphere with a soft halo and drifting particles.
// Framework-free so it can be lazy-loaded; React talks to it through the returned handle.
import * as THREE from 'three';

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

const ORB_VERT = /* glsl */ `
uniform float uTime; uniform float uAmp; uniform float uFreq;
varying float vNoise; varying vec3 vNormal; varying vec3 vView;
${NOISE}
void main(){
  float n = snoise(normal * uFreq + vec3(uTime * 0.35, uTime * 0.22, uTime * 0.28));
  float n2 = snoise(normal * uFreq * 2.1 - vec3(uTime * 0.2));
  vNoise = n * 0.88 + n2 * 0.12;
  vec3 displaced = position + normal * vNoise * uAmp;
  vec4 mv = modelViewMatrix * vec4(displaced, 1.0);
  vNormal = normalize(normalMatrix * normal);
  vView = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const ORB_FRAG = /* glsl */ `
uniform vec3 uColorA; uniform vec3 uColorB; uniform float uGlow;
varying float vNoise; varying vec3 vNormal; varying vec3 vView;
void main(){
  vec3 N = normalize(vNormal);
  vec3 L = normalize(vec3(-0.45, 0.65, 0.6));
  float diff = clamp(dot(N, L), 0.0, 1.0);
  vec3 H = normalize(L + vView);
  float spec = pow(max(dot(N, H), 0.0), 48.0);
  float fres = pow(1.0 - max(dot(N, vView), 0.0), 2.4);
  float t = smoothstep(-0.7, 0.9, vNoise * 0.8 + N.y * 0.45 - N.x * 0.15);
  vec3 col = mix(uColorB, uColorA, t);
  col *= 0.62 + 0.5 * diff;                                   // soft form shading
  col = mix(col, vec3(1.0), smoothstep(0.35, 1.0, diff) * 0.12); // light-side lift
  col += spec * 0.55;                                         // glossy highlight
  col += fres * mix(uColorA, vec3(1.0), 0.55) * (0.45 + uGlow * 0.5);
  gl_FragColor = vec4(col, 1.0);
}`;

const HALO_VERT = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const HALO_FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uGlow; varying vec2 vUv;
void main(){ float d = distance(vUv, vec2(0.5)); float a = smoothstep(0.5, 0.12, d) * 0.55 * uGlow; gl_FragColor = vec4(uColor, a); }`;

const PART_VERT = /* glsl */ `
uniform float uTime; uniform float uSize; attribute float aSeed; varying float vAlpha;
void main(){
  vec3 p = position;
  float a = uTime * (0.04 + aSeed * 0.05);
  p.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * p.xz;
  p.y += sin(uTime * 0.4 + aSeed * 6.28) * 0.12;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = uSize * (0.6 + aSeed) * (3.0 / -mv.z);
  vAlpha = 0.25 + 0.6 * aSeed;
  gl_Position = projectionMatrix * mv;
}`;
const PART_FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uOpacity; varying float vAlpha;
void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(uColor, smoothstep(0.5, 0.0, d) * vAlpha * uOpacity); }`;

export const DEFAULT_TARGET = {
  colorA: '#a08bff', colorB: '#4f6bff', amp: 0.12, freq: 1.1, speed: 1, scale: 1, glow: 0.8,
  x: 0, y: 0, particles: 1, ease: 2.5,
};

/**
 * @returns handle or null if WebGL is unavailable.
 */
export function createOrb(canvas, { particles = false, particleCount = 700, interactive = true, maxDpr = 2 } = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  } catch {
    return null;
  }
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  camera.position.set(0, 0, 6);

  const group = new THREE.Group();
  scene.add(group);

  const orbMat = new THREE.ShaderMaterial({
    vertexShader: ORB_VERT, fragmentShader: ORB_FRAG,
    uniforms: { uTime: { value: 0 }, uAmp: { value: DEFAULT_TARGET.amp }, uFreq: { value: DEFAULT_TARGET.freq }, uColorA: { value: new THREE.Color(DEFAULT_TARGET.colorA) }, uColorB: { value: new THREE.Color(DEFAULT_TARGET.colorB) }, uGlow: { value: DEFAULT_TARGET.glow } },
  });
  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 64), orbMat);
  group.add(orb);

  const haloMat = new THREE.ShaderMaterial({
    vertexShader: HALO_VERT, fragmentShader: HALO_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: new THREE.Color(DEFAULT_TARGET.colorA) }, uGlow: { value: DEFAULT_TARGET.glow } },
  });
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6), haloMat);
  halo.position.z = -0.6;
  group.add(halo);

  let points = null;
  let partMat = null;
  if (particles) {
    const pos = new Float32Array(particleCount * 3);
    const seed = new Float32Array(particleCount);
    for (let i = 0; i < particleCount; i++) {
      const r = 1.8 + Math.random() * 3.2;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      pos.set([r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph) * 0.7, r * Math.sin(ph) * Math.sin(th) - 1], i * 3);
      seed[i] = Math.random();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    partMat = new THREE.ShaderMaterial({
      vertexShader: PART_VERT, fragmentShader: PART_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uSize: { value: 7 * renderer.getPixelRatio() }, uColor: { value: new THREE.Color(DEFAULT_TARGET.colorA) }, uOpacity: { value: 1 } },
    });
    points = new THREE.Points(geo, partMat);
    scene.add(points);
  }

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cur = { ...DEFAULT_TARGET, colorA: new THREE.Color(DEFAULT_TARGET.colorA), colorB: new THREE.Color(DEFAULT_TARGET.colorB) };
  const tgt = { ...DEFAULT_TARGET, colorA: new THREE.Color(DEFAULT_TARGET.colorA), colorB: new THREE.Color(DEFAULT_TARGET.colorB) };
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  let time = 0;
  let last = performance.now();
  let raf = 0;
  let running = false;
  let visible = true;
  let settled = false;

  function resize() {
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Keep the orb fully in frame on narrow/portrait canvases.
    camera.position.z = w / h < 1 ? 6 / Math.max(0.55, w / h) : 6;
    camera.updateProjectionMatrix();
    settled = false;
    if (!running) renderOnce();
  }

  function step(dt) {
    const k = 1 - Math.exp(-dt * cur.ease);
    let delta = 0;
    for (const key of ['amp', 'freq', 'speed', 'scale', 'glow', 'x', 'y', 'particles']) {
      const d = tgt[key] - cur[key];
      cur[key] += d * k;
      delta += Math.abs(d);
    }
    cur.ease = tgt.ease;
    cur.colorA.lerp(tgt.colorA, k);
    cur.colorB.lerp(tgt.colorB, k);
    pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 3);
    pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 3);
    if (!reduced) time += dt * cur.speed;

    orbMat.uniforms.uTime.value = time;
    orbMat.uniforms.uAmp.value = cur.amp;
    orbMat.uniforms.uFreq.value = cur.freq;
    orbMat.uniforms.uColorA.value.copy(cur.colorA);
    orbMat.uniforms.uColorB.value.copy(cur.colorB);
    orbMat.uniforms.uGlow.value = cur.glow;
    haloMat.uniforms.uColor.value.copy(cur.colorA).lerp(cur.colorB, 0.35);
    haloMat.uniforms.uGlow.value = cur.glow;
    group.scale.setScalar(cur.scale);
    group.position.set(cur.x, cur.y, 0);
    orb.rotation.y = time * 0.08 + pointer.x * 0.35;
    orb.rotation.x = pointer.y * 0.25;
    if (points) {
      partMat.uniforms.uTime.value = time;
      partMat.uniforms.uColor.value.copy(cur.colorA);
      partMat.uniforms.uOpacity.value = cur.particles;
      points.rotation.y = pointer.x * 0.15;
      points.rotation.x = pointer.y * 0.1;
    }
    return delta < 0.001 && cur.colorA.equals(tgt.colorA);
  }

  function renderOnce() {
    step(0.016);
    renderer.render(scene, camera);
  }

  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const done = step(dt);
    renderer.render(scene, camera);
    // With reduced motion, stop once transitions settle.
    if (reduced && done) { settled = true; stop(); }
  }

  function start() {
    if (running || !visible || document.hidden || (reduced && settled)) return;
    running = true;
    last = performance.now();
    raf = requestAnimationFrame(loop);
  }
  function stop() { running = false; cancelAnimationFrame(raf); }

  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); else stop(); });
  io.observe(canvas);
  const onVis = () => (document.hidden ? stop() : start());
  document.addEventListener('visibilitychange', onVis);
  const onMove = (e) => {
    pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.ty = (e.clientY / window.innerHeight) * 2 - 1;
  };
  if (interactive) window.addEventListener('pointermove', onMove, { passive: true });

  resize();
  start();

  return {
    setTarget(patch) {
      for (const [k, v] of Object.entries(patch)) {
        if (v === undefined) continue;
        if (k === 'colorA' || k === 'colorB') tgt[k].set(v);
        else if (k in tgt) tgt[k] = v;
      }
      settled = false;
      start();
    },
    /** Jump instantly (no easing), e.g. on first mount. */
    snap(patch) {
      this.setTarget(patch);
      for (const k of Object.keys(tgt)) if (k !== 'colorA' && k !== 'colorB') cur[k] = tgt[k];
      cur.colorA.copy(tgt.colorA);
      cur.colorB.copy(tgt.colorB);
    },
    dispose() {
      stop();
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pointermove', onMove);
      scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
      renderer.dispose();
    },
  };
}
