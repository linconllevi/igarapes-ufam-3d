import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';

/* =================================================================== utilidades */
const $ = s => document.querySelector(s);
const fmt = (n, d = 0) => Number(n).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const _hq = new URLSearchParams(location.search).has('hq');
const isMobile = !_hq && (matchMedia('(max-width:760px)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent));
const ZB = 25;                 // cota de referência da cena (m)
let EXAG = 2.5;
const step = (p, t) => { $('#loadbar').style.width = p + '%'; $('#loadstep').textContent = t; };
const rand = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(12345);

async function loadBitmap(url, half = false) {
  const blob = await (await fetch(url)).blob();
  const opt = { colorSpaceConversion: 'none', premultiplyAlpha: 'none', imageOrientation: 'flipY' };
  if (half) { const b0 = await createImageBitmap(blob); opt.resizeWidth = Math.round(b0.width / 2); opt.resizeHeight = Math.round(b0.height / 2); opt.resizeQuality = 'high'; b0.close?.(); }
  return createImageBitmap(blob, opt);
}
async function loadRaw(url) {
  const blob = await (await fetch(url)).blob();
  const bmp = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bmp, 0, 0);
  return { data: x.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height };
}

/* =================================================================== cena */
const renderer = new THREE.WebGLRenderer({ antialias: !isMobile, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, isMobile ? 1.5 : 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
$('#scene').appendChild(renderer.domElement);
const MAXANI = renderer.capabilities.getMaxAnisotropy();

const scene = new THREE.Scene();
const SKY = new THREE.Color('#c4dbe6');
scene.background = SKY;
scene.fog = new THREE.Fog(SKY, 4000, 11000);
const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 1.5, 25000);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = 0.08;
controls.maxPolarAngle = Math.PI * 0.475; controls.minDistance = 25; controls.maxDistance = 8000;
controls.screenSpacePanning = false;

scene.add(new THREE.HemisphereLight('#e4f1ff', '#4a5a34', 1.35));
const sun = new THREE.DirectionalLight('#fff1d6', 2.1); sun.position.set(-1400, 2600, -1100); scene.add(sun);
{
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color('#5a9bd6') }, bot: { value: SKY } },
    vertexShader: 'varying vec3 p; void main(){ p=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 bot; varying vec3 p; void main(){ gl_FragColor=vec4(mix(bot,top,smoothstep(-0.02,0.45,p.y)),1.); }'
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(18000, 32, 16), m));
}

/* =================================================================== relevo */
let META, Z, VALIDG;
const toScene = (x, y, z, lift = 0) => new THREE.Vector3(x, (z - ZB) * EXAG + lift, -y);
function heightAt(x, y) {
  const { W, H, L, R, B, T, CX, CY } = META;
  const gx = (x + CX - L) / ((R - L) / W) - 0.5, gy = (T - (y + CY)) / ((T - B) / H) - 0.5;
  const i = Math.max(0, Math.min(W - 2, Math.floor(gx))), j = Math.max(0, Math.min(H - 2, Math.floor(gy)));
  const fx = Math.min(1, Math.max(0, gx - i)), fy = Math.min(1, Math.max(0, gy - j)), k = j * W + i;
  return (Z[k] * (1 - fx) + Z[k + 1] * fx) * (1 - fy) + (Z[k + W] * (1 - fx) + Z[k + W + 1] * fx) * fy;
}
let terrainGroup, chunks = [], skirt, plate;
const LAYERS = { sat: null, hip: null, solos: null, zonas: null };
let currentBase = 'sat';

function buildTerrain(tp) {
  const { W, H, L, R, B, T, CX, CY, zscale, zoff, NX, NY } = META;
  const dx = (R - L) / W, dy = (T - B) / H;
  Z = new Float32Array(W * H); const VALID = new Uint8Array(W * H); VALIDG = VALID;
  for (let k = 0; k < W * H; k++) {
    VALID[k] = tp.data[k * 4 + 2] > 127 ? 1 : 0;
    Z[k] = VALID[k] ? (tp.data[k * 4] * 256 + tp.data[k * 4 + 1]) / zscale + zoff : NaN;
  }
  for (let pass = 0; pass < 8; pass++) for (let k = 0; k < W * H; k++) {
    if (Z[k] === Z[k]) continue; let s = 0, n = 0;
    for (const o of [-1, 1, -W, W]) { const v = Z[k + o]; if (v === v && v !== undefined) { s += v; n++; } }
    if (n) Z[k] = s / n;
  }
  for (let k = 0; k < W * H; k++) if (Z[k] !== Z[k]) Z[k] = META.zmin;

  const pos = new Float32Array(W * H * 3), uv = new Float32Array(W * H * 2);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i, x = L + (i + 0.5) * dx - CX, y = T - (j + 0.5) * dy - CY;
    pos[k * 3] = x; pos[k * 3 + 1] = Z[k] - ZB; pos[k * 3 + 2] = -y;
    uv[k * 2] = (i + 0.5) / W; uv[k * 2 + 1] = 1 - (j + 0.5) / H;
  }
  const idxs = Array.from({ length: NX * NY }, () => []);
  const push = (a, b, c) => {
    const cxp = (pos[a * 3] + pos[b * 3] + pos[c * 3]) / 3 + CX - L, cyp = T - (CY - (pos[a * 3 + 2] + pos[b * 3 + 2] + pos[c * 3 + 2]) / 3);
    const ci = Math.min(NX - 1, Math.max(0, Math.floor(cxp / (R - L) * NX))), cj = Math.min(NY - 1, Math.max(0, Math.floor(cyp / (T - B) * NY)));
    idxs[cj * NX + ci].push(a, b, c);
  };
  for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) {
    const a = j * W + i, b = a + 1, c = a + W, d = c + 1, n = VALID[a] + VALID[b] + VALID[c] + VALID[d];
    if (n === 4) { push(a, c, b); push(b, c, d); }
    else if (n === 3) { if (!VALID[a]) push(b, c, d); else if (!VALID[b]) push(a, c, d); else if (!VALID[c]) push(a, d, b); else push(a, c, b); }
  }
  // normais calculadas na grade inteira (sem costuras entre blocos)
  const full = new THREE.BufferGeometry();
  full.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  full.setIndex(new THREE.BufferAttribute(new Uint32Array(idxs.flat()), 1));
  full.computeVertexNormals();
  const posA = full.attributes.position, nrmA = full.attributes.normal, uvA = new THREE.BufferAttribute(uv, 2);
  buildWater(pos, full.index.array);
  terrainGroup = new THREE.Group(); terrainGroup.scale.y = EXAG; scene.add(terrainGroup);
  for (let cj = 0; cj < NY; cj++) for (let ci = 0; ci < NX; ci++) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', posA); g.setAttribute('normal', nrmA); g.setAttribute('uv', uvA);
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(idxs[cj * NX + ci]), 1));
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: '#7b8f73' }));
    mesh.userData = { ci, cj }; terrainGroup.add(mesh); chunks.push(mesh);
  }
  // laterais do bloco
  const edges = [], cnt = new Map(), ind = full.index.array;
  for (let t = 0; t < ind.length; t += 3) for (let e = 0; e < 3; e++) {
    const a = ind[t + e], b = ind[t + (e + 1) % 3], key = a < b ? a * 4194304 + b : b * 4194304 + a;
    const v = cnt.get(key); if (v) v[2]++; else cnt.set(key, [a, b, 1]);
  }
  for (const v of cnt.values()) if (v[2] === 1) edges.push(v);
  const sp = new Float32Array(edges.length * 18);
  edges.forEach(([a, b], n) => {
    const base = -8;
    sp.set([pos[a * 3], pos[a * 3 + 1], pos[a * 3 + 2], pos[b * 3], pos[b * 3 + 1], pos[b * 3 + 2], pos[a * 3], base, pos[a * 3 + 2],
      pos[b * 3], pos[b * 3 + 1], pos[b * 3 + 2], pos[b * 3], base, pos[b * 3 + 2], pos[a * 3], base, pos[a * 3 + 2]], n * 18);
  });
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  skirt = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: '#4d3d2c', side: THREE.DoubleSide }));
  terrainGroup.add(skirt);
  plate = new THREE.Mesh(new THREE.PlaneGeometry(R - L + 800, T - B + 800), new THREE.MeshBasicMaterial({ color: '#8a9a90' }));
  plate.rotation.x = -Math.PI / 2; plate.position.y = -8 * EXAG - 1; scene.add(plate);
}

async function loadLayer(name, onProgress) {
  if (LAYERS[name]) return LAYERS[name];
  const { NX, NY } = META, list = [];
  let done = 0;
  await Promise.all(chunks.map(async m => {
    const { ci, cj } = m.userData;
    const bmp = await loadBitmap(`data/tex/${name}_${ci}_${cj}.jpg`, isMobile);
    const t = new THREE.Texture(bmp);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = MAXANI; t.flipY = false;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.repeat.set(NX, NY); t.offset.set(-ci, -(NY - 1 - cj));
    t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true;
    list[cj * NX + ci] = t; onProgress && onProgress(++done / chunks.length);
  }));
  LAYERS[name] = list; return list;
}
const matCache = {};
function applyLayer(name) {
  const texs = LAYERS[name];
  chunks.forEach(m => {
    const { ci, cj } = m.userData, key = name + ci + cj;
    if (!matCache[key]) matCache[key] = name === 'sat' ? new THREE.MeshLambertMaterial({ map: texs[cj * META.NX + ci] }) : new THREE.MeshBasicMaterial({ map: texs[cj * META.NX + ci] });
    m.material = matCache[key];
  });
}

/* =================================================================== simulação de cheia */
let water = null, floodLevel = 40, UFMASK = null, playing = null;
const waterMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  uniforms: {
    uTime: { value: 0 }, uLevel: { value: 40 }, uExag: { value: 2.5 },
    uSun: { value: new THREE.Vector3(-1400, 2600, -1100).normalize() },
    uSky: { value: new THREE.Color('#bcd6e6') }, uZen: { value: new THREE.Color('#6fa3cf') },
    uDeep: { value: new THREE.Color('#2b3a2c') }, uMid: { value: new THREE.Color('#5a5a3a') }, uShallow: { value: new THREE.Color('#7d7550') }
  },
  vertexShader: `
    attribute float tz; varying float vTz; varying vec3 vWorld; varying vec2 vXZ;
    void main(){ vTz = tz; vXZ = position.xz; vec4 w = modelMatrix * vec4(position,1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `
    uniform float uTime, uLevel, uExag; uniform vec3 uSun, uSky, uZen, uDeep, uMid, uShallow;
    varying float vTz; varying vec3 vWorld; varying vec2 vXZ;
    float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
    float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
      return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
    float fbm(vec2 p){ float s = 0., a = .5; for(int i=0;i<4;i++){ s += a*n2(p); p = p*2.03 + vec2(1.7,9.2); a *= .5; } return s; }
    void main(){
      float depth = uLevel - vTz;                 // profundidade real (m)
      if (depth <= 0.02) discard;
      float t = uTime;
      // ondulações em várias escalas (vento + correnteza)
      vec2 p = vXZ * 0.045;
      float e = 0.6;
      float hC = fbm(p + vec2(t*0.05, t*0.03)) + 0.5*fbm(p*3.1 - vec2(t*0.11, -t*0.07));
      float hX = fbm(p + vec2(e*0.045,0.) + vec2(t*0.05, t*0.03)) + 0.5*fbm((p + vec2(e*0.045,0.))*3.1 - vec2(t*0.11, -t*0.07));
      float hZ = fbm(p + vec2(0.,e*0.045) + vec2(t*0.05, t*0.03)) + 0.5*fbm((p + vec2(0.,e*0.045))*3.1 - vec2(t*0.11, -t*0.07));
      vec3 N = normalize(vec3((hC-hX)*2.2, 1.0, (hC-hZ)*2.2));
      vec3 V = normalize(cameraPosition - vWorld);
      // cor da água de cheia amazônica: barrenta no raso, escura no fundo
      float dN = clamp(depth / 6.0, 0., 1.);
      vec3 body = mix(uShallow, uMid, smoothstep(0., .25, dN));
      body = mix(body, uDeep, smoothstep(.25, 1., dN));
      body *= 0.9 + 0.2 * fbm(vXZ * 0.02 + t*0.01);           // manchas de sedimento
      // reflexo do céu (Fresnel) e brilho do sol
      float fres = 0.04 + 0.96 * pow(1. - max(dot(N, V), 0.), 5.);
      vec3 R = reflect(-V, N);
      vec3 sky = mix(uSky, uZen, clamp(R.y, 0., 1.));
      vec3 col = mix(body, sky, fres * 0.85);
      float spec = pow(max(dot(R, uSun), 0.), 180.) * 2.2 + pow(max(dot(R, uSun), 0.), 24.) * 0.15;
      col += vec3(1., .96, .86) * spec;
      // espuma e detritos na beira d'água
      float shore = 1. - smoothstep(0.04, 0.3, depth);
      float foam = shore * smoothstep(.45, .75, fbm(vXZ * 0.35 + vec2(t*0.2, -t*0.15)));
      col = mix(col, vec3(.8, .78, .7), foam * .45);
      float alpha = mix(0.55, 0.93, smoothstep(0., 2.5, depth));
      alpha = max(alpha, fres);
      alpha *= smoothstep(0.02, 0.25, depth);
      gl_FragColor = vec4(col, alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
});
function buildWater(pos, index) {
  const p = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 3) { p[i] = pos[i]; p[i + 1] = 0; p[i + 2] = pos[i + 2]; }
  const tz = new Float32Array(pos.length / 3); for (let i = 0; i < tz.length; i++) tz[i] = pos[i * 3 + 1] + ZB;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('tz', new THREE.BufferAttribute(tz, 1)); g.setIndex(new THREE.BufferAttribute(index, 1));
  g.computeBoundingSphere();
  water = new THREE.Mesh(g, waterMat); water.visible = false; water.renderOrder = 3; scene.add(water);
}
function buildUfamMask() {
  const { W, H, L, R, B, T, CX, CY } = META;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.beginPath();
  for (const part of LINES.ufam) part.forEach((p, i) => { const px = (p[0] + CX - L) / (R - L) * W, py = (T - (p[1] + CY)) / (T - B) * H; i ? x.lineTo(px, py) : x.moveTo(px, py); });
  x.fill(); const d = x.getImageData(0, 0, W, H).data; UFMASK = new Uint8Array(W * H);
  for (let k = 0; k < W * H; k++) UFMASK[k] = d[k * 4] > 127 ? 1 : 0;
}
function setFlood(level) {
  floodLevel = level;
  if (water) water.position.y = (level - ZB) * EXAG; waterMat.uniforms.uLevel.value = level;
  $('#floodVal').textContent = fmt(level, 1) + ' m';
  if (!UFMASK) return;
  const { W, H, R, L, T, B } = META, cell = ((R - L) / W) * ((T - B) / H);
  let wet = 0, tot = 0;
  for (let k = 0; k < W * H; k++) if (UFMASK[k]) { tot++; if (Z[k] < level) wet++; }
  const chefe = DATA.igarapes.find(g => g.nome === 'Igarapé Chefe');
  const lam = level - chefe.cota_foz;
  $('#floodInfo').innerHTML = `<div class="fi"><b>${fmt(wet * cell / 1e6, 2)} km²</b><span>área alagada na UFAM</span></div>
    <div class="fi"><b>${fmt(wet / tot * 100, 0)}%</b><span>do campus sob a água</span></div>
    <div class="fi"><b>${lam > 0 ? fmt(lam, 1) + ' m' : '—'}</b><span>de lâmina sobre a foz do Chefe</span></div>`;
}
function toggleFlood(on) { water.visible = on; for (const st of streams) st.water.forEach((m, i) => { if (i % 2 === 1) m.visible = !on && $('#tStreams').checked; }); $('#floodBox').classList.toggle('on', on); if (on) setFlood(floodLevel); }
function playFlood() {
  if (playing) { cancelAnimationFrame(playing); playing = null; $('#floodPlay').textContent = '▶ Animar a subida'; return; }
  $('#tFlood').checked = true; toggleFlood(true);
  const z0 = 33, z1 = +$('#flood').max, t0 = performance.now(), dur = 14000;
  $('#floodPlay').textContent = '■ Parar';
  const stepF = now => {
    const k = Math.min(1, (now - t0) / dur), z = z0 + (z1 - z0) * k;
    $('#flood').value = z; setFlood(z);
    if (k < 1) playing = requestAnimationFrame(stepF); else { playing = null; $('#floodPlay').textContent = '▶ Animar a subida'; }
  };
  playing = requestAnimationFrame(stepF);
}

/* =================================================================== árvores */
// tipos: 0 copa arredondada · 1 copa alta · 2 copa em cachos · 3 emergente · 4 embaúba · 5 açaizeiro (touceira) · 6 buriti · 7 palmeira solitária
let TREES = null, NT = 0;
const DENS = [0.25, 0.5, 0.75, 1], DENS_LBL = ['Baixa', 'Média', 'Alta', 'Máxima'];
const _q = new URLSearchParams(location.search).get('arvores');
let density = _q != null ? Math.max(0, Math.min(3, +_q)) : (isMobile ? 1 : 3);
const NEAR = isMobile ? 380 : 650, CLOSE2 = (isMobile ? 120 : 240) ** 2;

function finalize(parts) {
  // une geometrias simples (position, normal, color)
  let n = 0; for (const g of parts) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3); let o = 0;
  for (const g of parts) {
    const gi = g.index ? g.toNonIndexed() : g;
    pos.set(gi.attributes.position.array, o * 3); nor.set(gi.attributes.normal.array, o * 3);
    col.set(gi.attributes.color ? gi.attributes.color.array : new Float32Array(gi.attributes.position.count * 3).fill(1), o * 3);
    o += gi.attributes.position.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, o * 3), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor.subarray(0, o * 3), 3));
  g.setAttribute('color', new THREE.BufferAttribute(col.subarray(0, o * 3), 3));
  g.computeBoundingSphere(); return g;
}
function tint(g, f) { // f(x,y,z,nx,ny,nz) -> [r,g,b]
  g = g.index ? g.toNonIndexed() : g;
  const p = g.attributes.position, n = g.attributes.normal, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) c.set(f(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i)), i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
}
function lobe(detail, cx, cy, cz, rx, ry, rz, seed) {
  const g = new THREE.IcosahedronGeometry(1, detail).toNonIndexed();
  const p = g.attributes.position, nrm = new Float32Array(p.count * 3), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = 0.86 + 0.22 * Math.abs(Math.sin(v.x * 7.3 + seed) * Math.cos(v.z * 6.1 - seed) + Math.sin(v.y * 5.7 + seed * 2) * 0.5);
    const n = v.clone().normalize();
    nrm.set([n.x, n.y * 1.1 + 0.15, n.z], i * 3);
    p.setXYZ(i, cx + v.x * rx * k, cy + v.y * ry * k, cz + v.z * rz * k);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.attributes.normal.normalize?.();
  return g;
}
const aoCrown = (x, y, z) => { const t = THREE.MathUtils.clamp(0.55 + 0.45 * (y + 0.7) / 1.4, 0.45, 1.05); return [t, t * 1.01, t * 0.97]; };
function crownGeo(kind, near, D = 1) {
  const parts = [];
  if (!near) {
    const ry = kind === 1 ? 0.95 : kind === 3 ? 0.5 : 0.72;
    parts.push(lobe(1, 0, 0, 0, 1, ry, 1, kind * 3.1));
    return finalize(parts.map(g => tint(g, aoCrown)));
  }
  if (kind === 0) { // copa arredondada: 5 lóbulos
    parts.push(lobe(D, 0, 0.12, 0, 0.62, 0.55, 0.62, 1));
    for (let k = 0; k < 4; k++) { const a = k * 1.57 + 0.4; parts.push(lobe(D, Math.cos(a) * 0.45, -0.08 + (k % 2) * 0.12, Math.sin(a) * 0.45, 0.52, 0.45, 0.52, k + 2)); }
  } else if (kind === 1) { // alta/oval
    parts.push(lobe(D, 0, 0.25, 0, 0.55, 0.62, 0.55, 3));
    for (let k = 0; k < 3; k++) { const a = k * 2.1; parts.push(lobe(D, Math.cos(a) * 0.36, -0.25, Math.sin(a) * 0.36, 0.5, 0.55, 0.5, k + 7)); }
  } else if (kind === 2) { // couve-flor (cachos)
    for (let k = 0; k < 7; k++) { const a = k * 0.9, r = k === 0 ? 0 : 0.5 + (k % 2) * 0.12; parts.push(lobe(D, Math.cos(a) * r, (k === 0 ? 0.2 : -0.05 + (k % 3) * 0.08), Math.sin(a) * r, 0.42, 0.38, 0.42, k + 11)); }
  } else if (kind === 3) { // emergente em guarda-chuva
    parts.push(lobe(D, 0, 0.12, 0, 0.55, 0.32, 0.55, 21));
    for (let k = 0; k < 6; k++) { const a = k * 1.047 + 0.3; parts.push(lobe(D, Math.cos(a) * 0.62, -0.02 + (k % 2) * 0.08, Math.sin(a) * 0.62, 0.45, 0.28, 0.45, k + 22)); }
  }
  return finalize(parts.map(g => tint(g, aoCrown)));
}
function cyl(r0, r1, h, seg, x, y, z, ax = 0, az = 0, col = [0.42, 0.34, 0.26]) {
  const g = new THREE.CylinderGeometry(r1, r0, h, seg, 1, true); g.translate(0, h / 2, 0);
  g.rotateX(ax); g.rotateZ(az); g.translate(x, y, z);
  return tint(g, () => col);
}
// fronde pinada pendente (açaí, patauá) — gerada em metros
function frond(len, droop, angle, tilt, wid, base, col) {
  const pos = [], seg = 7, ca = Math.cos(angle), sa = Math.sin(angle);
  const P = s => { const t = s / seg, h = Math.cos(tilt) * len * t, v = Math.sin(tilt) * len * t - droop * t * t * len; return [base[0] + ca * h, base[1] + v, base[2] + sa * h]; };
  for (let s = 0; s < seg; s++) {
    const a = P(s), b = P(s + 1), w = wid * Math.sin(Math.PI * (s + 0.5) / seg) + 0.05, hang = 0.55 * w;
    // folíolos caindo para os dois lados
    for (const side of [1, -1]) {
      const ox = -sa * w * side, oz = ca * w * side;
      pos.push(...a, ...b, b[0] + ox, b[1] - hang, b[2] + oz);
      pos.push(...a, b[0] + ox, b[1] - hang, b[2] + oz, a[0] + ox * 0.8, a[1] - hang * 0.8, a[2] + oz * 0.8);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  return tint(g, (x, y) => col.map(c => c * (0.85 + 0.15 * Math.random())));
}
function fan(r, angle, tilt, base, col) { // folha em leque (buriti)
  const pos = [], n = 10, ca = Math.cos(angle), sa = Math.sin(angle);
  const center = [base[0] + ca * Math.cos(tilt) * 1.6, base[1] + Math.sin(tilt) * 1.6, base[2] + sa * Math.cos(tilt) * 1.6];
  for (let k = 0; k < n; k++) {
    const a0 = -1.25 + 2.5 * k / n, a1 = -1.25 + 2.5 * (k + 1) / n;
    const pt = (a, rr, up) => {
      const dx = Math.cos(a) * rr, dy = Math.sin(a) * rr; // no plano do leque
      const fx = ca * Math.cos(tilt) * dx - sa * dy, fz = sa * Math.cos(tilt) * dx + ca * dy, fy = Math.sin(tilt) * dx + up;
      return [center[0] + fx, center[1] + fy - 0.25 * rr * rr / r, center[2] + fz];
    };
    const pleat = (k % 2 ? 0.18 : -0.1);
    pos.push(...center, ...pt(a0, r, pleat), ...pt(a1, r, -pleat));
  }
  pos.push(...base, ...center, center[0], center[1] - 0.1, center[2] + 0.1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  return tint(g, () => col);
}
const REFH = { 4: 15, 5: 15, 6: 21, 7: 19 };
function plantGeo(kind) {
  const parts = [], H = REFH[kind], R = rand;
  if (kind === 4) { // embaúba: tronco claro, galhos em candelabro, folhas em umbela prateadas
    parts.push(cyl(0.22, 0.14, H * 0.72, 6, 0, 0, 0, 0, 0, [0.78, 0.76, 0.7]));
    for (let k = 0; k < 4; k++) {
      const a = k * 1.57 + 0.5, bx = Math.cos(a), bz = Math.sin(a);
      const y0 = H * (0.62 + 0.04 * k);
      const g = cyl(0.09, 0.06, 4.2, 5, 0, 0, 0, 0, 0, [0.78, 0.76, 0.7]); g.rotateZ(-0.75); g.rotateY(-a); g.translate(0, y0, 0); parts.push(g);
      const tip = [bx * 3, y0 + 3, bz * 3];
      for (let m = 0; m < 3; m++) {
        const l = new THREE.CylinderGeometry(1.5, 0.15, 0.35, 9, 1); l.translate(tip[0] + (m - 1) * 0.6 * bz, tip[1] + m * 0.35, tip[2] - (m - 1) * 0.6 * bx);
        parts.push(tint(l, (x, y, z, nx, ny) => ny > 0.3 ? [0.86, 0.95, 0.82] : [1.15, 1.18, 1.12]));
      }
    }
    const top = new THREE.CylinderGeometry(1.7, 0.2, 0.4, 9, 1); top.translate(0, H * 0.78, 0); parts.push(tint(top, (x, y, z, nx, ny) => ny > 0.3 ? [0.86, 0.95, 0.82] : [1.15, 1.18, 1.12]));
  } else if (kind === 5) { // açaizeiro: touceira com 4 estipes finos e coroas pendentes
    const G = [0.55, 0.85, 0.45];
    for (let s = 0; s < 4; s++) {
      const a = s * 1.7 + 0.3, lean = 0.06 + 0.05 * s, h = H * (0.72 + 0.1 * (s % 3));
      const bx = Math.cos(a) * 0.5, bz = Math.sin(a) * 0.5;
      const st = cyl(0.09, 0.07, h, 5, 0, 0, 0, 0, 0, [0.55, 0.52, 0.4]); st.rotateZ(lean); st.rotateY(-a); st.translate(bx, 0, bz); parts.push(st);
      const top = [bx + Math.cos(a) * Math.sin(lean) * h, h * Math.cos(lean), bz + Math.sin(a) * Math.sin(lean) * h];
      parts.push(cyl(0.11, 0.09, 1.2, 5, top[0], top[1] - 1.2, top[2], 0, 0, [0.62, 0.7, 0.42]));
      for (let f = 0; f < 8; f++) parts.push(frond(3.1, 0.95, f * 0.785 + s, 0.75, 0.55, top, G));
    }
  } else if (kind === 6) { // buriti: estipe grosso e coroa de folhas em leque
    const C = [0.62, 0.82, 0.42];
    parts.push(cyl(0.32, 0.27, H, 8, 0, 0, 0, 0, 0, [0.55, 0.5, 0.42]));
    for (let f = 0; f < 13; f++) parts.push(fan(2.6, f * 2.4, 0.15 + (f % 4) * 0.28, [0, H, 0], C));
  } else if (kind === 7) { // palmeira solitária (patauá / bacaba)
    const G = [0.52, 0.8, 0.42];
    parts.push(cyl(0.18, 0.15, H, 6, 0, 0, 0, 0, 0, [0.58, 0.55, 0.45]));
    for (let f = 0; f < 11; f++) parts.push(frond(4.2, 0.8, f * 0.571, 0.95 - (f % 3) * 0.2, 0.65, [0, H, 0], G));
  }
  return finalize(parts);
}

let treeSets = {};
const crownMat = new THREE.MeshLambertMaterial({ vertexColors: true });
// textura procedural de folhagem: aglomerados de folhas claros/escuros na copa
crownMat.onBeforeCompile = sh => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLeaf;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLeaf = position * 3.2 + vec3(instanceMatrix[3].x * 0.37, 0.0, instanceMatrix[3].z * 0.29);');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vLeaf;
float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
float lf = n3(vLeaf) * 0.6 + n3(vLeaf * 2.7) * 0.4;
diffuseColor.rgb *= 0.62 + 0.75 * smoothstep(0.2, 0.85, lf);`);
};
const plantMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
const trunkMat = new THREE.MeshLambertMaterial({ color: '#6b5a48' });
function trunkGeo(buttress) {
  const SEG = 14, ys = [0, 0.01, 0.025, 0.045, 0.07, 0.1, 0.14, 0.2, 0.3, 0.45, 0.6, 0.78, 1];
  const pos = [], uv = [], idx = [];
  for (let j = 0; j < ys.length; j++) {
    const y = ys[j];
    for (let i = 0; i <= SEG; i++) {
      const t = i / SEG * Math.PI * 2;
      let r = 1 - 0.42 * y; // afina para cima
      r *= 1 + 0.05 * Math.sin(t * 3 + y * 9) + 0.03 * Math.sin(t * 7 - y * 17); // irregularidade
      if (buttress) {
        const fin = Math.pow(Math.max(0, Math.cos(t * 2.5 + 0.6)), 4) + 0.6 * Math.pow(Math.max(0, Math.cos(t * 2.5 + 2.2)), 6);
        r += (2.6 * fin + 0.35) * Math.exp(-y / 0.07);
      } else r += 0.25 * Math.exp(-y / 0.03);
      const bend = 0.12 * Math.sin(y * 2.6), x = Math.cos(t) * r + bend, z = Math.sin(t) * r;
      pos.push(x, y, z); uv.push(i / SEG, y);
    }
  }
  for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < SEG; i++) {
    const a = j * (SEG + 1) + i, b = a + SEG + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
const BARKC = ['#f2efe6', '#d9cbb8', '#c9a98e', '#b8a48c', '#e6e3d2', '#a99c8a', '#cfd2bc'].map(c => new THREE.Color(c));
const FLUSH = ['#b5c24a', '#c98a4a', '#d8c23a', '#9a6b8e'].map(c => new THREE.Color(c));
const _bc = new THREE.Color();
function buildTrees(buf) {
  TREES = new Float32Array(buf); NT = TREES.length / 8;
  const count = new Array(8).fill(0); for (let k = 0; k < NT; k++) count[TREES[k * 8 + 6]]++;
  const mk = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, Math.max(1, n)); m.count = 0; m.frustumCulled = false; scene.add(m); return m; };
  for (let k = 0; k < 4; k++) treeSets[k] = { close: mk(crownGeo(k, true, 2), crownMat, count[k]), near: mk(crownGeo(k, true, 1), crownMat, count[k]), far: mk(crownGeo(k, false), crownMat, count[k]) };
  for (let k = 4; k < 8; k++) treeSets[k] = { near: mk(plantGeo(k), plantMat, count[k]) };
  // troncos: liso (levemente torto) e com sapopemas (raízes tabulares das árvores grandes)
  const nT = count[0] + count[1] + count[2] + count[3];
  treeSets.trunk = { near: mk(trunkGeo(false), trunkMat, nT), close: mk(trunkGeo(true), trunkMat, nT) };
  placeTrees(true);
}
const _o = new THREE.Object3D(), _c = new THREE.Color(), _palm = new THREE.Color('#5d8f3c');
const LEAF = ['#3f6f2f', '#4d7a33', '#365f2c', '#5a7f3a', '#44702f'].map(c => new THREE.Color(c));
let lastPlace = null, TREE_MAX2 = Infinity;
function placeTrees(force) {
  if (!TREES) return;
  const cam = camera.position, tgt = controls.target;
  if (!force && lastPlace && lastPlace.distanceTo(cam) < 25) return;
  lastPlace = cam.clone();
  const keep = DENS[density], near2 = NEAR * NEAR;
  const idx = {}; for (const k in treeSets) { treeSets[k].near.count = 0; if (treeSets[k].far) treeSets[k].far.count = 0; if (treeSets[k].close) treeSets[k].close.count = 0; }
  let it = 0;
  for (let k = 0; k < NT; k++) {
    const kind = TREES[k * 8 + 6];
    if (kind < 4 && ((k * 0.6180339) % 1) >= keep) continue;
    const x = TREES[k * 8], y = TREES[k * 8 + 1], z = TREES[k * 8 + 2], h = TREES[k * 8 + 3], r = TREES[k * 8 + 4], rot = TREES[k * 8 + 5], rgb = TREES[k * 8 + 7];
    const base = (z - ZB) * EXAG - 0.4;
    _c.setRGB(((rgb >> 16) & 255) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255, THREE.SRGBColorSpace);
    _c.multiplyScalar(1.75).lerp(LEAF[k % 5], 0.3);
    const hv = (k * 0.7548776) % 1, hv2 = (k * 0.5698403) % 1; // variação por árvore
    _c.multiplyScalar(0.8 + 0.4 * hv2);
    if (kind < 4 && hv < 0.025) _c.lerp(FLUSH[k % 4], 0.55); // copas com folhas novas / floridas
    const dx = x - cam.x, dz = -y - cam.z, dy = base - cam.y, d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > TREE_MAX2) continue;
    if (CBLOCK && campusAt(x, y)) continue;
    const set = treeSets[kind];
    if (kind < 4) {
      const isNear = d2 < near2, m = d2 < CLOSE2 ? set.close : isNear ? set.near : set.far, rr = r * 1.22, ry = kind === 3 ? 0.62 : kind === 1 ? 1.15 : 0.95;
      const cy = base + h - rr * ry * 0.7;
      _o.position.set(x, cy, -y); _o.rotation.set(0, rot, 0); _o.scale.set(rr * (0.9 + 0.2 * hv), rr * ry * (0.82 + 0.36 * hv2), rr * (0.9 + (rot % 0.2))); _o.updateMatrix();
      m.setMatrixAt(m.count, _o.matrix); m.setColorAt(m.count, _c); m.count++;
      if (isNear) {
        const tr = kind === 3 ? 0.95 : 0.4 + r * 0.035;
        const tm = (kind === 3 || r > 8.2) && hv2 > 0.2 ? treeSets.trunk.close : treeSets.trunk.near;
        _o.position.set(x, base, -y); _o.rotation.set((hv - 0.5) * 0.06, rot * 3.7, (hv2 - 0.5) * 0.06); _o.scale.set(tr, cy - base, tr); _o.updateMatrix();
        _bc.copy(BARKC[k % 7]).multiplyScalar(0.85 + 0.25 * hv);
        tm.setMatrixAt(tm.count, _o.matrix); tm.setColorAt(tm.count, _bc); tm.count++;
      }
    } else {
      const s = h / REFH[kind];
      _o.position.set(x, base, -y); _o.rotation.set(0, rot, 0); _o.scale.set(s, s, s); _o.updateMatrix();
      if (kind >= 5) _c.lerp(_palm, 0.55);
      set.near.setMatrixAt(set.near.count, _o.matrix); set.near.setColorAt(set.near.count, _c); set.near.count++;
    }
  }
  for (const k in treeSets) {
    const list = [treeSets[k].close, treeSets[k].near, treeSets[k].far].filter(Boolean);
    for (const m of list) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }
}
let placeTimer = null;
controls.addEventListener('change', () => { clearTimeout(placeTimer); placeTimer = setTimeout(() => placeTrees(false), 180); });
function treesVisible(on) { for (const k in treeSets) for (const m of [treeSets[k].close, treeSets[k].near, treeSets[k].far]) if (m) m.visible = on; }

/* =================================================================== igarapés */
let DATA, streams = [], selected = null, hovered = null;
const waterUniforms = { uTime: { value: 0 } };
// ---- água dos igarapés: superfície plana no nível d'água, fluxo variável, folhas, brilho e ondulações que interferem
const RIP_N = 12, ripples = Array.from({ length: RIP_N }, () => new THREE.Vector4(0, 0, -100, 0)); let ripK = 0;
function addRipple(x, y, amp = 1) { ripples[ripK].set(x, -y, waterUniforms.uTime.value, amp); ripK = (ripK + 1) % RIP_N; }
const igSun = { value: new THREE.Vector3(-0.45, 0.78, -0.42).normalize() };
const igVS = `attribute float along; attribute float across; attribute float speed; attribute float hw;
  varying float vA; varying float vC; varying float vS; varying float vHW; varying vec3 vW;
  void main(){ vA = along; vC = across; vS = speed; vHW = hw; vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const igFS = `uniform float uTime; uniform vec3 uColor; uniform float uHi; uniform float uDim; uniform vec3 uSun; uniform vec4 uRip[${RIP_N}]; uniform float uAdv;
  varying float vA; varying float vC; varying float vS; varying float vHW; varying vec3 vW;
  float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
  float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
  float fbm(vec2 p){ float s = 0., a = .5; for(int i=0;i<4;i++){ s += a*n2(p); p = mat2(1.6,1.2,-1.2,1.6)*p; a *= .5; } return s; }
  // altura das marolas num ponto do canal (coordenadas em metros, já deslocadas pelo fluxo)
  float surf(vec2 q, float turb){ return fbm(q*vec2(1.1,2.2)) * .6 + fbm(q*vec2(3.3,5.) + 4.1) * .3 * (.6 + turb) + n2(q*vec2(9.,13.)) * .1 * turb; }
  float leaf(vec2 q){ vec2 g = floor(q / vec2(2.6, 1.3)); vec2 f = fract(q / vec2(2.6, 1.3)) - .5; float r = h2(g); if (r > .28) return 0.;
    float a = r * 40.; f = mat2(cos(a), -sin(a), sin(a), cos(a)) * (f + (vec2(h2(g+3.), h2(g+7.)) - .5) * .5); return smoothstep(.2, .16, length(f * vec2(1., 2.3))); }
  void main(){
    float c = vC * 2. - 1., ac = abs(c);
    float prof = 1. - ac * ac;                       // mais rápido no meio, lento nas margens
    float sp = vS * (.25 + .75 * prof);
    vec2 q = vec2(vA, c * vHW);
    // fluxo em duas fases (sem esticar a textura com o tempo)
    float T = 3.0, t = uTime / T, p0 = fract(t), p1 = fract(t + .5), wb = abs(p0 - .5) * 2.;
    vec2 qa = q - vec2(sp * p0 * T * 1.6, 0.), qb = q - vec2(sp * p1 * T * 1.6, 0.) + vec2(17.3, 3.1);
    float turb = clamp(vS * 1.2 - .25, 0., 1.);
    float e = .06;
    float ha = surf(qa, turb), hb = surf(qb, turb), hh = mix(ha, hb, wb);
    float hx = mix(surf(qa + vec2(e,0.), turb), surf(qb + vec2(e,0.), turb), wb) - hh;
    float hy = mix(surf(qa + vec2(0.,e), turb), surf(qb + vec2(0.,e), turb), wb) - hh;
    float amp = .05 + .22 * turb + .06 * (1. - prof);
    vec3 N = normalize(vec3(-hx / e * amp, 1., -hy / e * amp));
    // ondulações circulares (passos, gotas, peixes): somam e interferem entre si
    vec2 gr = vec2(0.);
    for (int i = 0; i < ${RIP_N}; i++) {
      vec4 R = uRip[i]; float age = uTime - R.z; if (age < 0. || age > 4.5 || R.w <= 0.) continue;
      vec2 d = vW.xz - R.xy; float r = length(d) + 1e-3;
      float front = smoothstep(age * 1.7 + .35, age * 1.7 - .25, r);
      float k = 9.;
      float a = R.w * exp(-age * .9) * exp(-r * .35) * front;
      gr += d / r * cos(k * r - age * 11.) * a * .9;
    }
    N = normalize(N + vec3(gr.x, 0., gr.y));
    vec3 V = normalize(cameraPosition - vW);
    float fres = .03 + .97 * pow(1. - max(dot(N, V), 0.), 5.);
    // cor: água preta de igarapé (chá), rasa e dourada nas margens
    float depthC = smoothstep(.15, .95, prof);
    vec3 deep = vec3(.028, .02, .01), shallow = vec3(.16, .11, .05);
    vec3 col = mix(shallow, deep, depthC);
    col += vec3(.06, .045, .02) * (hh - .5) * (1. - depthC);          // fundo de areia/folhas visto pela água rasa
    vec3 R3 = reflect(-V, N);
    float gap = smoothstep(.55, .8, n2(vW.xz * .045 + R3.xz * 2.5)) * smoothstep(.3, .9, R3.y);   // clareiras no dossel refletidas
    vec3 sky = mix(vec3(.035, .06, .035) + vec3(.03, .05, .02) * n2(vW.xz * .2 + R3.xz * 6.), vec3(.5, .6, .66), gap * mix(1., .35, uAdv * 0.));
    col = mix(col, sky, fres * .75);
    float lf = mix(leaf(qa), leaf(qb), wb) * (1. - turb * .8);
    col = mix(col, vec3(.24, .13, .05) * (.7 + .6 * h2(floor(qa / vec2(2.6,1.3)))), lf * .9);
    float spec = pow(max(dot(R3, uSun), 0.), 180.) * 2.2 + pow(max(dot(R3, uSun), 0.), 24.) * .12;
    col += vec3(1., .94, .8) * spec * (1. - lf);
    float foam = smoothstep(.62, .86, mix(fbm(qa * vec2(2.5, 6.)), fbm(qb * vec2(2.5, 6.)), wb)) * turb * (.4 + .6 * prof);
    foam += smoothstep(.82, .98, ac) * .25 * turb;
    col = mix(col, vec3(.86, .84, .76), clamp(foam, 0., .8));
    col += vec3(.75, .8, .8) * clamp(length(gr) * .5, 0., .35);        // cristas das ondulações
    // visto de longe, o traço fica azul para a rede de drenagem continuar legível
    float far = smoothstep(260., 900., length(cameraPosition - vW)) * (1. - uAdv);
    col = mix(col, uColor * 1.05, far);
    col = mix(col, mix(col, vec3(.8, .95, 1.), .35), uHi * (.35 + .65 * far));
    float a = mix(.82, .97, depthC) * mix(smoothstep(1., .62, ac), smoothstep(1., .8, ac), far);
    gl_FragColor = vec4(col, a * uDim);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
function igMat(color) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: waterUniforms.uTime, uSun: igSun, uRip: { value: ripples }, uAdv: igAdv, uColor: { value: new THREE.Color(color) }, uHi: { value: 0 }, uDim: { value: 1 } },
    vertexShader: igVS, fragmentShader: igFS, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
  });
}
const igAdv = { value: 0 };
// faixa d'água: horizontal em cada seção, no nível d'água do ponto (pts[i][2]); as margens escavadas recortam a lâmina
function waterGeo(pts, hwBase) {
  const n = pts.length, pos = new Float32Array(n * 6), along = new Float32Array(n * 2), across = new Float32Array(n * 2), speed = new Float32Array(n * 2), hw = new Float32Array(n * 2), idx = [];
  const dist = [0]; for (let i = 1; i < n; i++) dist.push(dist[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = dist[n - 1] || 1;
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    // declividade média em ~24 m define a velocidade (corredeiras x remansos)
    let j0 = i, j1 = i; while (j0 > 0 && dist[i] - dist[j0] < 12) j0--; while (j1 < n - 1 && dist[j1] - dist[i] < 12) j1++;
    const slope = Math.max(0, (pts[j0][2] - pts[j1][2]) / Math.max(1, dist[j1] - dist[j0]));
    const wv = 0.75 + 0.5 * Math.sin(dist[i] * 0.045 + p[0] * 0.01) * Math.sin(dist[i] * 0.013);
    const sp = Math.min(1.5, 0.12 + slope * 38) * (0.8 + 0.4 * Math.sin(dist[i] * 0.03 + 1.7));
    const W = hwBase * (0.55 + 0.45 * Math.min(1, dist[i] / Math.min(400, L))) * wv + 1.5;
    const nx = -ty * W, ny = tx * W, y = (p[2] - ZB) * EXAG - 0.03;
    // a lâmina não flutua: nas bordas encosta no terreno se ele estiver abaixo do nível d'água
    const yA = Math.min(y, (heightAt(p[0] + nx, p[1] + ny) - ZB) * EXAG + 0.04), yB = Math.min(y, (heightAt(p[0] - nx, p[1] - ny) - ZB) * EXAG + 0.04);
    pos.set([p[0] + nx, yA, -(p[1] + ny), p[0] - nx, yB, -(p[1] - ny)], i * 6);
    along.set([dist[i], dist[i]], i * 2); across.set([0, 1], i * 2); speed.set([sp, sp], i * 2); hw.set([W, W], i * 2);
    if (i < n - 1) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  for (const [k, v] of [['along', along], ['across', across], ['speed', speed], ['hw', hw]]) g.setAttribute(k, new THREE.BufferAttribute(v, 1));
  g.setIndex(idx); g.computeBoundingSphere(); return g;
}
// gotas, folhas e peixes fazendo ondulações perto de quem está olhando
let ripT = 0;
function ambientRipples(now) {
  if (now - ripT < 380) return; ripT = now;
  const cx = ADV ? camera.position.x : controls.target.x, cz = ADV ? camera.position.z : controls.target.z;
  if (!ADV && camera.position.distanceTo(controls.target) > 450) return;
  for (let tries = 0; tries < 6; tries++) {
    const s = streams[Math.floor(Math.random() * streams.length)]; if (!s) return;
    const line = [s.g.pts, ...(s.g.ramos || [])][0]; const p = line[Math.floor(Math.random() * line.length)];
    if ((p[0] - cx) ** 2 + (-p[1] - cz) ** 2 < (ADV ? 60 : 160) ** 2) { addRipple(p[0] + (Math.random() - 0.5) * 2, p[1] + (Math.random() - 0.5) * 2, 0.25 + Math.random() * 0.5); return; }
  }
}
const waterVS = `attribute float along; attribute float across; varying float vAlong; varying float vAcross;
  void main(){ vAlong=along; vAcross=across; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const waterFS = `uniform float uTime; uniform vec3 uColor; uniform float uHi; uniform float uDim; uniform float uGlow;
  varying float vAlong; varying float vAcross;
  void main(){
    float edge=smoothstep(0.0,0.28,vAcross)*smoothstep(1.0,0.72,vAcross);
    float flow=0.5+0.5*sin(vAlong*0.16-uTime*2.4+sin(vAcross*6.2831)*0.8);
    float spark=smoothstep(0.82,1.0,flow);
    vec3 col=mix(uColor*0.75,vec3(0.92,0.98,1.0),spark*0.65+uHi*0.25);
    float a=edge*(0.92+uHi*0.08)*uDim;
    if(uGlow>0.5){ a=edge*0.12*uDim+uHi*edge*0.34; col=mix(uColor,vec3(1.),0.25+uHi*0.3); }
    gl_FragColor=vec4(col,a);
  }`;
function ribbonGeo(pts, width, lift) {
  const n = pts.length, pos = new Float32Array(n * 6), along = new Float32Array(n * 2), across = new Float32Array(n * 2), idx = [];
  let d = 0;
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    if (i > 0) d += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
    const nx = -ty * width / 2, ny = tx * width / 2;
    const zc = heightAt(p[0], p[1]);
    const yA = (Math.max(zc, heightAt(p[0] + nx, p[1] + ny)) - ZB) * EXAG + lift, yB = (Math.max(zc, heightAt(p[0] - nx, p[1] - ny)) - ZB) * EXAG + lift;
    pos.set([p[0] + nx, yA, -(p[1] + ny), p[0] - nx, yB, -(p[1] - ny)], i * 6);
    along.set([d, d], i * 2); across.set([0, 1], i * 2);
    if (i < n - 1) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('along', new THREE.BufferAttribute(along, 1));
  g.setAttribute('across', new THREE.BufferAttribute(across, 1));
  g.setIndex(idx); g.computeBoundingSphere(); return g;
}
function buildStreams() {
  for (const s of streams) for (const m of s.meshes) { scene.remove(m); m.geometry.dispose(); }
  streams = [];
  DATA.igarapes.forEach((g, i) => {
    const main = g.tipo === 'principal', w = main ? 4.5 : 3;
    const uni = glow => ({ uTime: waterUniforms.uTime, uColor: { value: new THREE.Color(g.cor) }, uHi: { value: 0 }, uDim: { value: 1 }, uGlow: { value: glow ? 1 : 0 } });
    const mats = [
      igMat(g.cor),
      new THREE.ShaderMaterial({ uniforms: uni(true), vertexShader: waterVS, fragmentShader: waterFS, transparent: true, depthWrite: false, depthTest: false })
    ];
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const s = { g, main, meshes: [], water: [], hits: [] };
    for (const line of [g.pts, ...(g.ramos || [])]) {
      if (line.length < 2) continue;
      const wm = new THREE.Mesh(waterGeo(line, main ? 2.4 : 1.6), mats[0]); wm.renderOrder = 5;
      const gm = new THREE.Mesh(ribbonGeo(line, w * 1.7, 1.2), mats[1]); gm.renderOrder = 6;
      const hm = new THREE.Mesh(ribbonGeo(line, 34, 3), hitMat); hm.userData.idx = i;
      scene.add(wm, gm, hm); s.meshes.push(wm, gm, hm); s.water.push(wm, gm); s.hits.push(hm);
    }
    s.mats = mats; s.mid = g.pts[Math.floor(g.pts.length * 0.45)];
    streams.push(s);
  });
  applyStreamState(); toggleStreams($('#tStreams').checked);
}
function applyStreamState() {
  for (const s of streams) {
    const sel = selected === s.g.id, hov = hovered === s.g.id, dim = selected != null && !sel ? 0.45 : 1;
    for (const m of s.mats) { m.uniforms.uHi.value = sel ? 1 : hov ? 0.6 : 0; m.uniforms.uDim.value = dim; }
  }
  document.querySelectorAll('.stream-list li').forEach(li => li.classList.toggle('sel', +li.dataset.id === selected));
}
function toggleStreams(on) { for (const s of streams) for (const m of s.meshes) m.visible = on; labelsVisible.streams = on; }

/* =================================================================== campus: estradas, trilhas e prédios */
let CAMPUS = null, campusGroup = null, CBLOCK = null, CBW = 0, CBH = 0;
const CB_RES = 2; // m por célula da máscara de bloqueio
function campusTex(kind) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 512; const x = c.getContext('2d');
  let seed = kind.length * 97 + 13; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const speck = (n, cols, a0, a1, s0, s1) => { for (let i = 0; i < n; i++) { x.globalAlpha = a0 + r() * (a1 - a0); x.fillStyle = cols[Math.floor(r() * cols.length)]; const s = s0 + r() * (s1 - s0); x.fillRect(r() * 128, r() * 512, s, s); } x.globalAlpha = 1; };
  if (kind === 'T' || kind === 'S') { // asfalto
    x.fillStyle = '#3b3d40'; x.fillRect(0, 0, 128, 512); speck(5000, ['#2c2e31', '#4a4c50', '#56585c', '#34363a'], 0.4, 0.9, 1, 2.5);
    for (let i = 0; i < 6; i++) { x.strokeStyle = 'rgba(20,20,22,.35)'; x.lineWidth = 1 + r() * 2; x.beginPath(); const y0 = r() * 512; x.moveTo(r() * 128, y0); x.lineTo(r() * 128, y0 + 20 + r() * 60); x.stroke(); }
    x.fillStyle = 'rgba(235,235,225,.85)'; x.fillRect(5, 0, 3, 512); x.fillRect(120, 0, 3, 512);
    if (kind === 'T') { x.fillStyle = 'rgba(240,196,40,.9)'; for (let y = 0; y < 512; y += 128) x.fillRect(62, y, 4, 64); }
  } else if (kind === 'Sp') { // bloquete
    x.fillStyle = '#8d877c'; x.fillRect(0, 0, 128, 512);
    for (let y = 0; y < 512; y += 16) for (let i = 0; i < 128; i += 24) { x.fillStyle = ['#9a9488', '#857f74', '#a39d90', '#7c766b'][Math.floor(r() * 4)]; x.fillRect(i + ((y / 16) % 2) * 12 + 1, y + 1, 22, 14); }
  } else if (kind === 'F') { // calçada de concreto
    x.fillStyle = '#b9b5ac'; x.fillRect(0, 0, 128, 512); speck(3000, ['#a9a59c', '#c6c2b9', '#9d998f'], 0.3, 0.8, 1, 2);
    x.fillStyle = 'rgba(80,80,80,.35)'; for (let y = 0; y < 512; y += 64) x.fillRect(0, y, 128, 2);
  } else { // trilha de terra
    x.fillStyle = '#6e5437'; x.fillRect(0, 0, 128, 512); speck(4000, ['#5c452c', '#7d6040', '#8a6d4b', '#4d3a25'], 0.4, 0.9, 1, 4);
    speck(300, ['#3d4a26', '#56602f', '#6b5a3a'], 0.5, 0.9, 3, 7);
    const g = x.createLinearGradient(0, 0, 128, 0); g.addColorStop(0, 'rgba(60,72,36,.85)'); g.addColorStop(0.22, 'rgba(60,72,36,0)'); g.addColorStop(0.78, 'rgba(60,72,36,0)'); g.addColorStop(1, 'rgba(60,72,36,.85)'); x.fillStyle = g; x.fillRect(0, 0, 128, 512);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = MAXANI; return t;
}
function wallTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#e9e4d8'; x.fillRect(0, 0, 256, 128);
  x.fillStyle = '#8c8578'; x.fillRect(0, 118, 256, 10); // rodapé
  for (let i = 0; i < 4; i++) { const wx = 14 + i * 62; x.fillStyle = '#2f3b42'; x.fillRect(wx, 38, 40, 42); x.fillStyle = 'rgba(160,190,205,.35)'; x.fillRect(wx + 2, 40, 17, 38); x.fillStyle = '#d8d2c4'; x.fillRect(wx + 19, 38, 2, 42); x.fillRect(wx - 2, 80, 44, 4); }
  const g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(70,60,40,.18)'); x.fillStyle = g; x.fillRect(0, 0, 256, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = MAXANI; return t;
}
const ROADW = { T: 8, S: 5, Sp: 4, F: 2.2, P: 1.8 }, ROADLIFT = { T: 0.35, S: 0.33, Sp: 0.31, F: 0.3, P: 0.25 };
let campusMats = null;
function roadGeo(pts, width, lift, rep) {
  const n = pts.length, pos = [], uv = [], idx = []; let d = 0;
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    if (i > 0) d += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
    const nx = -ty * width / 2, ny = tx * width / 2, zc = heightAt(p[0], p[1]);
    const yA = (Math.max(zc, heightAt(p[0] + nx, p[1] + ny)) - ZB) * EXAG + lift, yB = (Math.max(zc, heightAt(p[0] - nx, p[1] - ny)) - ZB) * EXAG + lift;
    pos.push(p[0] + nx, yA, -(p[1] + ny), p[0] - nx, yB, -(p[1] - ny)); uv.push(0, d / rep, 1, d / rep);
    if (i < n - 1) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  return { pos, uv, idx };
}
function mergeGeo(parts) {
  const pos = [], uv = [], idx = []; let off = 0;
  for (const p of parts) { pos.push(...p.pos); uv.push(...p.uv); for (const i of p.idx) idx.push(i + off); off += p.pos.length / 3; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere(); return g;
}
function buildingParts(b) {
  const P = b.p[0][0] === b.p[b.p.length - 1][0] && b.p[0][1] === b.p[b.p.length - 1][1] ? b.p.slice(0, -1) : b.p.slice();
  let zmin = Infinity, zmax = -Infinity; for (const p of P) { const z = heightAt(p[0], p[1]); zmin = Math.min(zmin, z); zmax = Math.max(zmax, z); }
  const y0 = (zmin - ZB) * EXAG - 0.6, yb = (zmax - ZB) * EXAG + 0.2, y1 = yb + b.h;
  const walls = { pos: [], uv: [], idx: [] }, roof = { pos: [], uv: [], idx: [] };
  // sentido anti-horário visto de cima (x, -y)
  let area = 0; for (let i = 0; i < P.length; i++) { const a = P[i], c = P[(i + 1) % P.length]; area += a[0] * c[1] - c[0] * a[1]; }
  if (area < 0) P.reverse();
  if (!b.cov) for (let i = 0; i < P.length; i++) {
    const a = P[i], c = P[(i + 1) % P.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]), k = walls.pos.length / 3, u = L / 11;
    walls.pos.push(a[0], y0, -a[1], c[0], y0, -c[1], c[0], y1, -c[1], a[0], y1, -a[1]);
    walls.uv.push(0, (y0 - yb) / 4.2, u, (y0 - yb) / 4.2, u, b.h / 4.2, 0, b.h / 4.2);
    walls.idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  if (b.pav && P.length === 4) { // telhado de duas águas ao longo do eixo maior
    let [A, B, C, D] = P; if (Math.hypot(B[0] - A[0], B[1] - A[1]) < Math.hypot(C[0] - B[0], C[1] - B[1])) [A, B, C, D] = [B, C, D, A];
    const o = 0.7, mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], cx = (A[0] + C[0]) / 2, cy = (A[1] + C[1]) / 2;
    const ex = p => { const dx = p[0] - cx, dy = p[1] - cy, l = Math.hypot(dx, dy); return [p[0] + dx / l * o, p[1] + dy / l * o]; };
    const a = ex(A), bb = ex(B), c = ex(C), d = ex(D), m1 = mid(a, d), m2 = mid(bb, c), yr = y1 + 1.3, ye = y1 - 0.15, L = Math.hypot(bb[0] - a[0], bb[1] - a[1]) / 4;
    const quad = (p, q, r, s, yp, yq, yr2, ys) => { const k = roof.pos.length / 3; roof.pos.push(p[0], yp, -p[1], q[0], yq, -q[1], r[0], yr2, -r[1], s[0], ys, -s[1]); roof.uv.push(0, 0, L, 0, L, 1, 0, 1); roof.idx.push(k, k + 2, k + 1, k, k + 3, k + 2); };
    quad(a, bb, m2, m1, ye, ye, yr, yr); quad(c, d, m1, m2, ye, ye, yr, yr);
    // oitões
    for (const [p, q, m] of [[d, a, m1], [bb, c, m2]]) { const k = walls.pos.length / 3; walls.pos.push(p[0], y1, -p[1], q[0], y1, -q[1], m[0], yr, -m[1]); walls.uv.push(0.02, 0.05, 0.08, 0.05, 0.05, 0.1); walls.idx.push(k, k + 1, k + 2); }
  } else {
    const shape = P.map(p => new THREE.Vector2(p[0], p[1])); const tri = THREE.ShapeUtils.triangulateShape(shape, []);
    const k = roof.pos.length / 3; for (const p of P) { roof.pos.push(p[0], y1, -p[1]); roof.uv.push(p[0] / 6, p[1] / 6); }
    for (const t of tri) roof.idx.push(k + t[0], k + t[2], k + t[1]);
    if (b.cov) for (const p of P) { // pilares da cobertura
      const q = { pos: [], uv: [], idx: [] }; const s = 0.25;
      for (const [dx, dy] of [[-s, -s], [s, -s], [s, s], [-s, s]]) q.pos.push(p[0] + dx, 0, 0);
      const kk = walls.pos.length / 3; const c4 = [[-s, -s], [s, -s], [s, s], [-s, s]];
      for (let i = 0; i < 4; i++) { const a = c4[i], c = c4[(i + 1) % 4], k2 = walls.pos.length / 3; walls.pos.push(p[0] + a[0], y0, -(p[1] + a[1]), p[0] + c[0], y0, -(p[1] + c[1]), p[0] + c[0], y1, -(p[1] + c[1]), p[0] + a[0], y1, -(p[1] + a[1])); walls.uv.push(0.02, 0.9, 0.03, 0.9, 0.03, 0.95, 0.02, 0.95); walls.idx.push(k2, k2 + 1, k2 + 2, k2, k2 + 2, k2 + 3); }
    }
  }
  return { walls, roof, cov: b.cov };
}
function buildCampus() {
  if (!CAMPUS) return;
  if (campusGroup) { scene.remove(campusGroup); campusGroup.traverse(o => o.geometry && o.geometry.dispose()); }
  if (!campusMats) campusMats = {
    road: Object.fromEntries(['T', 'S', 'Sp', 'F', 'P'].map(k => [k, new THREE.MeshLambertMaterial({ map: campusTex(k), polygonOffset: true, polygonOffsetFactor: -2 - (k === 'T' ? 2 : 0), polygonOffsetUnits: -2 })])),
    wall: new THREE.MeshLambertMaterial({ map: wallTex(), side: THREE.DoubleSide }),
    roof: new THREE.MeshLambertMaterial({ color: '#8e8a84', side: THREE.DoubleSide }),
    roofPav: new THREE.MeshLambertMaterial({ color: '#8a5a44', side: THREE.DoubleSide }),
    roofCov: new THREE.MeshLambertMaterial({ color: '#e6e8ea', side: THREE.DoubleSide })
  };
  campusGroup = new THREE.Group(); campusGroup.name = 'campus';
  const byK = {};
  for (const r of CAMPUS.roads) (byK[r.k] = byK[r.k] || []).push(roadGeo(r.p, ROADW[r.k], ROADLIFT[r.k], r.k === 'P' ? 6 : ROADW[r.k] * 4));
  for (const k in byK) { const m = new THREE.Mesh(mergeGeo(byK[k]), campusMats.road[k]); m.receiveShadow = true; m.renderOrder = 1; campusGroup.add(m); }
  const W = [], R = [], RP = [], RC = [];
  for (const b of CAMPUS.bld) { const p = buildingParts(b); W.push(p.walls); (b.cov ? RC : b.pav ? RP : R).push(p.roof); }
  for (const [parts, mat] of [[W, campusMats.wall], [R, campusMats.roof], [RP, campusMats.roofPav], [RC, campusMats.roofCov]]) {
    if (!parts.length) continue; const m = new THREE.Mesh(mergeGeo(parts), mat); m.castShadow = m.receiveShadow = true; campusGroup.add(m);
  }
  campusGroup.visible = $('#tTrilha').checked; scene.add(campusGroup);
}
// máscara: 1 = estrada/trilha, 2 = prédio (árvores e vegetação não nascem aí)
function buildCampusBlock() {
  const { L, R, B, T, CX, CY } = META; CBW = Math.ceil((R - L) / CB_RES); CBH = Math.ceil((T - B) / CB_RES);
  const c = document.createElement('canvas'); c.width = CBW; c.height = CBH; const x = c.getContext('2d');
  const P = p => [(p[0] + CX - L) / CB_RES, (T - (p[1] + CY)) / CB_RES];
  x.lineCap = x.lineJoin = 'round'; x.strokeStyle = '#ff0000';
  for (const r of CAMPUS.roads) { if (r.k === 'P') continue; x.lineWidth = (ROADW[r.k] + 3) / CB_RES; x.beginPath(); r.p.forEach((p, i) => { const q = P(p); i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1]); }); x.stroke(); }
  x.strokeStyle = '#ff0000'; x.lineWidth = 2.5 / CB_RES;
  for (const r of CAMPUS.roads) { if (r.k !== 'P') continue; x.beginPath(); r.p.forEach((p, i) => { const q = P(p); i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1]); }); x.stroke(); }
  x.fillStyle = '#00ff00'; x.strokeStyle = '#00ff00'; x.lineWidth = 3 / CB_RES;
  for (const b of CAMPUS.bld) { x.beginPath(); b.p.forEach((p, i) => { const q = P(p); i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1]); }); x.closePath(); x.fill(); x.stroke(); }
  const d = x.getImageData(0, 0, CBW, CBH).data; CBLOCK = new Uint8Array(CBW * CBH);
  for (let i = 0; i < CBW * CBH; i++) CBLOCK[i] = d[i * 4 + 1] > 100 ? 2 : d[i * 4] > 100 ? 1 : 0;
}
function campusAt(x, y) {
  if (!CBLOCK) return 0; const { L, T, CX, CY } = META;
  const i = Math.floor((x + CX - L) / CB_RES), j = Math.floor((T - (y + CY)) / CB_RES);
  return i < 0 || j < 0 || i >= CBW || j >= CBH ? 0 : CBLOCK[j * CBW + i];
}

/* =================================================================== linhas */
let lines = {}, LINES;
function buildLines() {
  for (const k in lines) scene.remove(lines[k]);
  lines = {};
  const mk = (arr, color, lift, dashed) => {
    const grp = new THREE.Group();
    for (const part of arr) {
      if (part.length < 2) continue;
      const pts = part.map(p => toScene(p[0], p[1], heightAt(p[0], p[1]), lift));
      const g = new THREE.BufferGeometry().setFromPoints(pts);
      const m = dashed ? new THREE.LineDashedMaterial({ color, dashSize: 14, gapSize: 9, transparent: true, opacity: 0.95, depthTest: false })
        : new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.95, depthTest: false });
      const l = new THREE.Line(g, m); if (dashed) l.computeLineDistances(); l.renderOrder = 4; grp.add(l);
    }
    scene.add(grp); return grp;
  };
  lines.ufam = mk(LINES.ufam, '#fde047', 2.5, false);
  lines.vias = mk(LINES.vias, '#f8fafc', 1.5, false);
  lines.trilha = mk(LINES.trilha, '#fb923c', 1.5, true);
  lines.ufam.visible = $('#tUfam').checked;
  lines.vias.visible = lines.trilha.visible = false;
}

/* =================================================================== rótulos */
const labelsEl = $('#labels'), labelsVisible = { streams: true, nasc: true };
let labelItems = [];
function buildLabels() {
  labelsEl.innerHTML = ''; labelItems = [];
  for (const s of streams) if (s.main) {
    const el = document.createElement('div'); el.className = 'lbl';
    el.innerHTML = `<i style="background:${s.g.cor}"></i>${esc(s.g.nome.replace('Igarapé ', ''))}`;
    el.onclick = () => select(s.g.id);
    labelsEl.appendChild(el); labelItems.push({ el, kind: 'streams', p: () => toScene(s.mid[0], s.mid[1], heightAt(s.mid[0], s.mid[1]), 30) });
  }
  for (const n of DATA.nascentes) {
    const el = document.createElement('div'); el.className = 'drop';
    el.onmouseenter = e => showHover(`Nascente · ${n.igarape} · cota ${fmt(n.z, 1)} m`, e);
    el.onmouseleave = hideHover;
    el.onclick = () => { const s = DATA.igarapes.find(g => g.nome === n.igarape); if (s) select(s.id); };
    labelsEl.appendChild(el); labelItems.push({ el, kind: 'nasc', p: () => toScene(n.x, n.y, heightAt(n.x, n.y), 3) });
  }
}
const _v = new THREE.Vector3();
function updateLabels() {
  const w = innerWidth, h = innerHeight, boxes = [];
  for (const it of labelItems) {
    if (!labelsVisible[it.kind]) { it.el.style.display = 'none'; continue; }
    _v.copy(it.p()).project(camera);
    const vis = _v.z < 1 && Math.abs(_v.x) < 1.1 && Math.abs(_v.y) < 1.1;
    it.el.style.display = vis ? '' : 'none'; if (!vis) continue;
    const sx = (_v.x + 1) / 2 * w, sy = (1 - _v.y) / 2 * h;
    if (it.kind === 'streams') {
      const bw = it.el.offsetWidth || 90, b = [sx - bw / 2, sy - 24, sx + bw / 2, sy];
      if (boxes.some(o => !(b[2] < o[0] || b[0] > o[2] || b[3] < o[1] || b[1] > o[3]))) { it.el.style.display = 'none'; continue; }
      boxes.push(b);
    }
    it.el.style.left = sx + 'px'; it.el.style.top = sy + 'px';
  }
}
const hoverEl = $('#hover');
function showHover(t, e) { hoverEl.textContent = t; hoverEl.classList.add('on'); hoverEl.style.left = (e.clientX + 14) + 'px'; hoverEl.style.top = (e.clientY + 14) + 'px'; }
function hideHover() { hoverEl.classList.remove('on'); }

/* =================================================================== seleção */
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
function pick(e) {
  const r = renderer.domElement.getBoundingClientRect();
  mouse.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
  ray.setFromCamera(mouse, camera);
  const hits = ray.intersectObjects(streams.flatMap(s => s.hits.filter(h => h.visible)), false);
  return hits.length ? streams[hits[0].object.userData.idx] : null;
}
let lastMove = 0;
renderer.domElement.addEventListener('pointermove', e => {
  if (ADV) return;
  if (e.pointerType !== 'mouse') return;
  const now = performance.now(); if (now - lastMove < 40) return; lastMove = now;
  const s = pick(e), id = s ? s.g.id : null;
  if (id !== hovered) { hovered = id; applyStreamState(); renderer.domElement.style.cursor = s ? 'pointer' : ''; }
  if (s) showHover(`${s.g.nome} · ${fmt(s.g.comprimento_ufam)} m na UFAM`, e); else hideHover();
});
let downAt = null;
renderer.domElement.addEventListener('pointerdown', e => { downAt = [e.clientX, e.clientY, performance.now()]; });
renderer.domElement.addEventListener('pointerup', e => {
  if (ADV) return;
  if (!downAt) return; const [x, y, t] = downAt; downAt = null;
  if (Math.hypot(e.clientX - x, e.clientY - y) > 6 || performance.now() - t > 600) return;
  const s = pick(e); if (s) select(s.g.id); else if (selected != null) closeCard();
});

let tween = null;
function flyTo(target, dist, az = null, pol = 0.95) {
  const t0 = performance.now(), dur = 1500, fromT = controls.target.clone(), fromP = camera.position.clone();
  const cur = new THREE.Spherical().setFromVector3(fromP.clone().sub(fromT));
  const toP = target.clone().add(new THREE.Vector3().setFromSpherical(new THREE.Spherical(dist, pol, az ?? cur.theta)));
  tween = now => {
    let k = Math.min(1, (now - t0) / dur); k = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    controls.target.lerpVectors(fromT, target, k); camera.position.lerpVectors(fromP, toP, k);
    camera.position.y += Math.sin(k * Math.PI) * dist * 0.25;
    if (k >= 1) { tween = null; placeTrees(true); }
  };
}
function flyToStream(g) {
  const all = [g.pts, ...(g.ramos || [])].flat();
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const p of all) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  flyTo(toScene(cx, cy, heightAt(cx, cy)), Math.max(x1 - x0, y1 - y0, 120) * 1.2 + 170, null, 0.92);
}
let UC = [0, 0];
const HOME = () => { const off = innerWidth > 760 ? -260 : 0; flyTo(toScene(UC[0] + off, UC[1] + 150, 45), innerWidth > 760 ? 3300 : 4300, 0, 0.86); };

/* =================================================================== cartão */
const card = $('#card'), cardBody = $('#cardBody');
function select(id) {
  const g = DATA.igarapes.find(x => x.id === id); if (!g) return;
  selected = id; applyStreamState(); openStreamCard(g); flyToStream(g);
  $('#hint').classList.add('gone');
  $('#tFlood').onchange = e => toggleFlood(e.target.checked);
  $('#flood').oninput = e => { if (!$('#tFlood').checked) { $('#tFlood').checked = true; toggleFlood(true); } setFlood(+e.target.value); };
  $('#floodPlay').onclick = playFlood;
  $('#advBtn').onclick = () => openAdventure(null);
  if (isMobile) $('#side').classList.add('closed');
}
function closeCard() { card.classList.remove('open'); card.setAttribute('aria-hidden', 'true'); selected = null; applyStreamState(); }
$('#cardClose').onclick = closeCard;
function profileSVG(g) {
  const pts = g.pts; let d = 0; const P = [[0, pts[0][2]]];
  for (let i = 1; i < pts.length; i++) { d += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); P.push([d, pts[i][2]]); }
  const zmin = Math.floor(Math.min(...P.map(p => p[1])) - 1), zmax = Math.ceil(Math.max(...P.map(p => p[1])) + 1);
  const W = 360, H = 140, ml = 34, mb = 22, mt = 8, mr = 8;
  const X = v => ml + v / d * (W - ml - mr), Y = v => mt + (1 - (v - zmin) / (zmax - zmin)) * (H - mt - mb);
  const line = P.map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ',' + Y(p[1]).toFixed(1)).join('');
  const area = line + `L${X(d)},${H - mb}L${ml},${H - mb}Z`;
  const ty = [zmin, Math.round((zmin + zmax) / 2), zmax].map(v => `<text x="${ml - 5}" y="${Y(v) + 4}" text-anchor="end">${v}</text><line x1="${ml}" x2="${W - mr}" y1="${Y(v)}" y2="${Y(v)}" class="gr"/>`).join('');
  const stepX = d > 1000 ? 500 : d > 400 ? 200 : 100; let tx = '';
  for (let v = 0; v <= d; v += stepX) tx += `<text x="${X(v)}" y="${H - 6}" text-anchor="middle">${fmt(v)}</text>`;
  return `<svg viewBox="0 0 ${W} ${H}" font-size="10" fill="#9fb3aa"><defs><linearGradient id="pg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${g.cor}" stop-opacity=".55"/><stop offset="1" stop-color="${g.cor}" stop-opacity=".05"/></linearGradient></defs>
    <style>.gr{stroke:rgba(255,255,255,.08)}</style>${ty}<path d="${area}" fill="url(#pg)"/><path d="${line}" fill="none" stroke="${g.cor}" stroke-width="2"/>
    <circle cx="${X(0)}" cy="${Y(P[0][1])}" r="3.5" fill="#e0f7ff"/>${tx}<text x="${W - mr}" y="${mt + 10}" text-anchor="end">nascente → foz (m)</text></svg>`;
}
const thumb = src => src.replace(/\.jpg$/, '_t.jpg');
function openStreamCard(g) {
  const main = g.tipo === 'principal';
  const kick = main ? `Igarapé de ${g.ordem}ª ordem` : `Drenagem de ${g.ordem}ª ordem`;
  const destino = g.destino || (g.afluente_de ? `Afluente do ${g.afluente_de}` : 'Segue para o Igarapé do Quarenta');
  const trecho = g.comprimento_ufam < g.comprimento - 5 ? `${fmt(g.comprimento)} m no percurso total` : 'Inteiramente dentro da UFAM';
  const larg = g.largura_min != null ? `<div class="stat"><div class="k">Largura (campo)</div><div class="v">${fmt(g.largura_min)}–${fmt(g.largura_max)}<small>cm</small></div><div class="n">Estação seca</div></div>
      <div class="stat"><div class="k">Profundidade (campo)</div><div class="v">${fmt(g.prof_min, g.prof_min % 1 ? 1 : 0)}–${fmt(g.prof_max, g.prof_max % 1 ? 1 : 0)}<small>cm</small></div><div class="n">Lâmina d'água</div></div>` : '';
  let tabela = '';
  if (g.campo && g.campo.length) {
    const mx = Math.max(...g.campo.map(r => r.largura));
    tabela = `<h3>Medidas de campo</h3><table class="field"><thead><tr><th>Ponto</th><th>Trecho</th><th>Largura</th><th>Prof.</th></tr></thead><tbody>${g.campo.map(r =>
      `<tr><td>${r.ponto}</td><td>${esc(r.trecho)}</td><td><span class="bars" style="width:${Math.max(3, r.largura / mx * 44)}px;background:${g.cor}"></span> ${fmt(r.largura)} cm</td><td>${fmt(r.profundidade, r.profundidade % 1 ? 1 : 0)} cm</td></tr>`).join('')}</tbody></table>`;
  }
  const fotos = g.fotos && g.fotos.length ? `<h3>Fotos</h3><div class="gallery">${g.fotos.map((f, i) => `<img loading="lazy" src="${thumb(f.src)}" alt="${esc(f.legenda)}" data-i="${i}">`).join('')}</div>` : '';
  cardBody.innerHTML = `
    <div class="kick" style="color:${g.cor}">${kick}</div>
    <h2>${esc(g.nome)}</h2>
    <div class="sub">${esc(destino)}</div>
    ${g.historia ? `<div class="story"><div class="story-k">${g.historia_titulo || 'De onde vem o nome'}</div><p>${esc(g.historia)}</p></div>` : ''}
    <div class="stats">
      <div class="stat"><div class="k">Extensão na UFAM</div><div class="v">${fmt(g.comprimento_ufam)}<small>m</small></div><div class="n">${trecho}</div></div>
      <div class="stat"><div class="k">Sinuosidade</div><div class="v">${fmt(g.sinuosidade, 2)}</div><div class="n">${g.sinuosidade_classe}</div></div>
      <div class="stat"><div class="k">Nascente → foz</div><div class="v">${fmt(g.cota_nascente, 0)}→${fmt(g.cota_foz, 0)}<small>m</small></div><div class="n">Desnível de ${fmt(g.desnivel, 1)} m</div></div>
      <div class="stat"><div class="k">Declividade média</div><div class="v">${fmt(g.declividade, 2)}<small>%</small></div><div class="n">${g.declividade < 1 ? 'Canal suave' : g.declividade < 3 ? 'Moderada' : 'Forte'}</div></div>
      ${larg}
    </div>
    ${g.substrato ? `<h3>Substrato do leito</h3><div class="sub-box">${esc(g.substrato)}</div>` : ''}
    ${fotos}
    ${g.texto && g.texto.length ? `<h3>Sobre o igarapé</h3>${g.texto.map(t => `<p>${esc(t)}</p>`).join('')}` : ''}
    <h3>Perfil longitudinal</h3><div class="profile">${profileSVG(g)}</div>
    ${tabela}
    <div class="card-btns"><button class="fly" id="flyBtn">◎ Centralizar no mapa</button>${main ? '<button class="fly adv" id="advHere">🎮 Aventura neste igarapé</button>' : ''}</div>
    <div class="src">Extensão, cotas, sinuosidade e declividade calculadas no MDE de 1 m${g.campo && g.campo.length ? '; largura, profundidade e substrato medidos em campo (PIBIC 2019–2020)' : ''}.</div>`;
  cardBody.querySelectorAll('.gallery img').forEach(im => im.onclick = () => openLightbox(g.fotos, +im.dataset.i));
  $('#flyBtn').onclick = () => flyToStream(g);
  const ab = $('#advHere'); if (ab) ab.onclick = () => openAdventure(g.id);
  card.classList.add('open'); card.setAttribute('aria-hidden', 'false'); card.scrollTop = 0;
}

/* =================================================================== galeria */
let lbList = [], lbI = 0;
function openLightbox(list, i) { lbList = list; lbI = i; showLb(); $('#lightbox').classList.add('open'); }
function showLb() { const f = lbList[lbI]; $('#lbImg').src = f.src; $('#lbCap').textContent = f.legenda; $('#lbPrev').style.display = $('#lbNext').style.display = lbList.length > 1 ? '' : 'none'; }
$('#lbClose').onclick = () => $('#lightbox').classList.remove('open');
$('#lbPrev').onclick = () => { lbI = (lbI - 1 + lbList.length) % lbList.length; showLb(); };
$('#lbNext').onclick = () => { lbI = (lbI + 1) % lbList.length; showLb(); };
$('#lightbox').onclick = e => { if (e.target.id === 'lightbox') $('#lightbox').classList.remove('open'); };
addEventListener('keydown', e => {
  if ($('#lightbox').classList.contains('open')) { if (e.key === 'Escape') $('#lbClose').click(); if (e.key === 'ArrowLeft') $('#lbPrev').click(); if (e.key === 'ArrowRight') $('#lbNext').click(); }
  else if (e.key === 'Escape') { $('#about').classList.remove('open'); closeCard(); }
});

/* =================================================================== painel */
function buildList() {
  const main = DATA.igarapes.filter(g => g.tipo === 'principal'), minor = DATA.igarapes.filter(g => g.tipo !== 'principal');
  const li = g => `<li data-id="${g.id}"><span class="dot" style="color:${g.cor};background:${g.cor}"></span><span class="nm">${esc(g.nome)}</span><span class="len">${fmt(g.comprimento_ufam)} m</span></li>`;
  $('#streamList').innerHTML = main.map(li).join('');
  $('#minorList').innerHTML = minor.map(li).join('');
  $('#minorCount').textContent = `(${minor.length})`;
  document.querySelectorAll('.stream-list li').forEach(el => el.onclick = () => select(+el.dataset.id));
}
const TREELEG = `<div class="row"><span class="sw" style="background:#3f7a3a;border-radius:50%"></span>Árvores do dossel e emergentes</div><div class="row"><span class="sw" style="background:#c9d8c2;border-radius:50%"></span>Embaúbas nas bordas da mata</div><div class="row"><span class="sw" style="background:#7fae45;border-radius:50%"></span>Açaizais, buritis e palmeiras nos baixios</div>`;
const LEG = {
  sat: () => `<div class="row"><span class="sw" style="background:#38bdf8"></span>Igarapés</div><div class="row"><span class="sw" style="background:#7dd3fc;border-radius:50%"></span>Nascentes (${DATA.nascentes.length})</div><div class="row"><span class="sw" style="background:#fde047"></span>Limite do campus</div>${TREELEG}<div style="margin-top:6px">Imagem de satélite: Google Earth</div>`,
  hip: () => `<div class="row" style="display:block"><div style="height:10px;border-radius:5px;background:linear-gradient(90deg,#266e54,#629c54,#bac470,#e8ce80,#d0965a,#a0684a)"></div><div style="display:flex;justify-content:space-between;margin-top:3px"><span>30 m</span><span>Cota (MDE 1 m)</span><span>90 m</span></div></div><div>Curvas de nível a cada 5 m (mestras a cada 25 m)</div>`,
  solos: () => `<div class="row"><span class="sw" style="background:#deaa46"></span>Latossolo Amarelo Álico (platôs)</div><div class="row"><span class="sw" style="background:#c8603e"></span>Argissolo Amarelo Distrófico (encostas)</div><div class="row"><span class="sw" style="background:#eee0b2"></span>Neossolo Quartzarênico (fundos de vale)</div>`,
  zonas: () => `<div class="row"><span class="sw" style="background:#f4c828"></span>ZH1 · Platô (1,55 km²)</div><div class="row"><span class="sw" style="background:#ee7e2c"></span>ZH2 · Encostas com drenagem (2,67 km²)</div><div class="row"><span class="sw" style="background:#9664dc"></span>ZH3 · Encostas sem drenagem (1,28 km²)</div><div class="row"><span class="sw" style="background:#3caae6"></span>ZH4 · Planície aluvial (0,32 km²)</div>`
};
async function setBase(b) {
  currentBase = b;
  document.querySelectorAll('#baseSeg button').forEach(x => x.classList.toggle('on', x.dataset.base === b));
  $('#legend').innerHTML = LEG[b]();
  if (!LAYERS[b]) { $('#layerLoad').classList.add('on'); await loadLayer(b, p => $('#layerLoadBar').style.width = (p * 100) + '%'); $('#layerLoad').classList.remove('on'); }
  if (currentBase === b) applyLayer(b);
}
function bindUI() {
  document.querySelectorAll('#baseSeg button').forEach(b => b.onclick = () => setBase(b.dataset.base));
  $('#tTrees').onchange = e => treesVisible(e.target.checked);
  $('#tStreams').onchange = e => toggleStreams(e.target.checked);
  $('#tNasc').onchange = e => labelsVisible.nasc = e.target.checked;
  $('#tUfam').onchange = e => lines.ufam.visible = e.target.checked;
  $('#tTrilha').onchange = e => { if (campusGroup) campusGroup.visible = e.target.checked; };
  const ex = $('#exag');
  ex.oninput = () => { $('#exagVal').textContent = fmt(+ex.value, 1).replace(',0', '') + '×'; };
  ex.onchange = () => setExag(+ex.value);
  const de = $('#dens'); de.value = density; $('#densVal').textContent = DENS_LBL[density];
  de.oninput = () => { density = +de.value; $('#densVal').textContent = DENS_LBL[density]; placeTrees(true); };
  $('#sideToggle').onclick = () => $('#side').classList.toggle('closed');
  $('#aboutBtn').onclick = () => $('#about').classList.add('open');
  $('#aboutClose').onclick = () => $('#about').classList.remove('open');
  $('#about').onclick = e => { if (e.target.id === 'about') $('#about').classList.remove('open'); };
  $('#tFlood').onchange = e => toggleFlood(e.target.checked);
  $('#flood').oninput = e => { if (!$('#tFlood').checked) { $('#tFlood').checked = true; toggleFlood(true); } setFlood(+e.target.value); };
  $('#floodPlay').onclick = playFlood;
  $('#advBtn').onclick = () => openAdventure(null);
  if (isMobile) $('#side').classList.add('closed');
}
function setExag(v) {
  const k = v / EXAG; EXAG = v;
  terrainGroup.scale.y = EXAG; plate.position.y = -8 * EXAG - 1; if (water) water.position.y = (floodLevel - ZB) * EXAG;
  controls.target.y *= k; camera.position.y *= k;
  placeTrees(true); buildStreams(); buildLines(); buildCampus();
}

/* =================================================================== laço */
let ADV = null;

// ---- API para o modo aventura (carregado sob demanda)
const ADVAPI = {
  THREE, scene, camera, renderer, controls, heightAt, toScene,
  get EXAG() { return EXAG; }, get DATA() { return DATA; }, get LINES() { return LINES; }, get META() { return META; }, get ZB() { return ZB; },
  setExag: v => { $('#exag').value = v; $('#exagVal').textContent = fmt(v, 1).replace(',0', '') + '×'; setExag(v); },
  placeTrees, setADV: a => { ADV = a; }, labelsEl, closeCard, isMobile,
  setFog: (n, f, c) => { scene.fog.near = n; scene.fog.far = f; if (c) { scene.fog.color.set(c); } },
  home: HOME, streams: () => streams,
  enter: advEnter, exit: advExit, sun, streamMat: { uniforms: { uTime: { value: 0 } } }, ripple: addRipple,
  sunFollow: (x, y, z) => { sun.position.set(x - 60, y + 110, z - 45); sun.target.position.set(x, y, z); },
  campusAt: (x, y) => campusAt(x, y),
  valid: (x, y) => { if (campusAt(x, y) === 2) return false; const { W, H, L, R, B, T, CX, CY } = META; const i = Math.floor((x + CX - L) / (R - L) * W), j = Math.floor((T - (y + CY)) / (T - B) * H); return i >= 0 && j >= 0 && i < W && j < H && VALIDG[j * W + i] === 1; }
};
// chão de floresta (serapilheira) gerado por código, usado no modo aventura
let litterMat = null, advSaved = null;
// chão e casca do modo aventura: texturas fotorrealistas geradas no Tripo AI (data/adv)
const texLoader = new THREE.TextureLoader();
function advTex(url, srgb, rx, ry) {
  const t = texLoader.load(url); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = MAXANI;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.repeat.set(rx || 1, ry || 1); return t;
}
function makeLitter() {
  const m = new THREE.MeshLambertMaterial({ map: advTex('data/adv/litter.jpg', true), normalMap: advTex('data/adv/litter_n.jpg', false), normalScale: new THREE.Vector2(1.1, 1.1) });
  // UV pelo plano (metros): 1 ladrilho = 2,4 m; duas amostras giradas misturadas por ruído para não repetir
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGW;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvGW = position.xz;\nvMapUv = position.xz / 2.4;\nvNormalMapUv = vMapUv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vGW;
float gh(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float gn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(gh(i),gh(i+vec2(1,0)),f.x),mix(gh(i+vec2(0,1)),gh(i+vec2(1,1)),f.x),f.y); }`)
      .replace('#include <map_fragment>', `
vec2 uA = vMapUv;
vec2 uB = mat2(0.62, -0.78, 0.78, 0.62) * (vGW / 3.1) + vec2(0.37, 0.71);
vec3 cA = texture2D(map, uA).rgb, cB = texture2D(map, uB).rgb;
float w = smoothstep(0.3, 0.7, gn(vGW * 0.35) * 0.7 + gn(vGW * 1.1) * 0.3);
diffuseColor.rgb *= mix(cA, cB, w);
float big = gn(vGW * 0.05) * 0.6 + gn(vGW * 0.19) * 0.4;
diffuseColor.rgb *= 0.78 + 0.42 * big;
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.82, 1.0, 0.78), smoothstep(0.55, 0.8, gn(vGW * 0.09 + 7.)));`);
  };
  return m;
}
function makeBark() { return { map: advTex('data/adv/bark.jpg', true, 2, 5), normalMap: advTex('data/adv/bark_n.jpg', false, 2, 5) }; }
const streamAdvMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  uniforms: { uTime: { value: 0 }, uSun: { value: new THREE.Vector3(-60, 110, -45).normalize() } },
  vertexShader: `attribute float along; attribute float across; varying float vA; varying float vC; varying vec3 vW;
    void main(){ vA = along; vC = across; vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `uniform float uTime; uniform vec3 uSun; varying float vA; varying float vC; varying vec3 vW;
    float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
    float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
    void main(){
      float c = abs(vC - .5) * 2.;
      float edge = 1. - smoothstep(.55, 1., c);
      vec2 q = vec2(vC * 5., vA * .55 - uTime * 1.1);
      float r = n2(q) * .6 + n2(q * 2.7 + 3.1) * .4;
      vec3 N = normalize(vec3((r - .5) * .5, 1., (n2(q + .7) - .5) * .5));
      vec3 V = normalize(cameraPosition - vW);
      float fres = .04 + .96 * pow(1. - max(dot(N, V), 0.), 4.);
      vec3 deep = vec3(.035, .028, .014), shallow = vec3(.16, .12, .06);
      vec3 col = mix(deep, shallow, smoothstep(.45, 1., c));
      vec3 refl = mix(vec3(.07, .09, .07), vec3(.3, .37, .36), smoothstep(.55, .95, r));
      col = mix(col, refl, fres * .75);
      vec3 R = reflect(-V, N); col += vec3(1., .95, .8) * pow(max(dot(R, uSun), 0.), 120.) * 1.6;
      col += vec3(.5, .55, .5) * smoothstep(.9, .99, n2(q * 3.3 + 1.7)) * .08 * (1. - c);
      gl_FragColor = vec4(col, edge * mix(.75, .95, 1. - c));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
});
let barkTex = null;
function advEnter() {
  if (!litterMat) litterMat = makeLitter();
  advSaved = { mats: chunks.map(m => m.material), lines: Object.fromEntries(Object.entries(lines).map(([k, v]) => [k, v.visible])), water: water ? water.visible : false };
  chunks.forEach(m => { m.material = litterMat; m.receiveShadow = true; });
  for (const k in lines) lines[k].visible = false;
  // sombras e casca das árvores
  if (!barkTex) barkTex = makeBark();
  trunkMat.map = barkTex.map; trunkMat.normalMap = barkTex.normalMap; trunkMat.color.set('#ffffff');
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  sun.castShadow = true; const S = sun.shadow; S.mapSize.set(isMobile ? 1024 : 2048, isMobile ? 1024 : 2048);
  Object.assign(S.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 400 }); S.camera.updateProjectionMatrix(); S.bias = -0.0006; S.normalBias = 0.6;
  scene.add(sun.target);
  for (const k in treeSets) { const arr = [treeSets[k].close, treeSets[k].near].filter(Boolean); arr.forEach(m => m.castShadow = true); }
  for (const m of [crownMat, plantMat, trunkMat, litterMat]) m.needsUpdate = true;
  TREE_MAX2 = 460 * 460; igAdv.value = 1;
  if (water) water.visible = false;
  for (const s of streams) s.meshes.forEach((m, i) => {
    const kind = i % 3; // 0 água, 1 brilho, 2 área de clique
    if (kind === 1) m.visible = false;
    if (kind === 0) { m.visible = true; }
  });
}
function advExit() {
  if (!advSaved) return;
  chunks.forEach((m, i) => { m.material = advSaved.mats[i]; m.receiveShadow = false; });
  renderer.shadowMap.enabled = false; sun.castShadow = false; trunkMat.map = null; trunkMat.normalMap = null; trunkMat.color.set('#6b5a48');
  sun.position.set(-1400, 2600, -1100); sun.target.position.set(0, 0, 0);
  for (const k in treeSets) { const arr = [treeSets[k].close, treeSets[k].near].filter(Boolean); arr.forEach(m => m.castShadow = false); }
  for (const m of [crownMat, plantMat, trunkMat]) m.needsUpdate = true;
  TREE_MAX2 = Infinity;
  for (const k in lines) lines[k].visible = advSaved.lines[k];
  if (water) water.visible = advSaved.water;
  igAdv.value = 0;
  for (const s of streams) s.meshes.forEach((m, i) => { if (i % 3 !== 2) m.visible = $('#tStreams').checked && !(i % 3 === 1 && water && water.visible); });
  advSaved = null;
}
async function openAdventure(id) {
  closeCard(); $('#side').classList.add('closed');
  const m = await import('./adventure.js?v=4');
  m.open(ADVAPI, id);
}
const clock = new THREE.Clock(), compass = $('#compassRose');
$('#compass').onclick = () => { const t = controls.target.clone(), d = camera.position.distanceTo(t); flyTo(t, d, 0, controls.getPolarAngle()); };
const STILL = new URLSearchParams(location.search).has('still');
function loop(now) {
  if (!STILL) requestAnimationFrame(loop);
  waterUniforms.uTime.value = clock.getElapsedTime(); waterMat.uniforms.uTime.value = waterUniforms.uTime.value;
  const dt = Math.min(0.05, Math.max(0, (now - (loop.last || now)) / 1000)); loop.last = now;
  ambientRipples(now);
  if (ADV) { ADV.update(dt, now); renderer.render(scene, camera); return; }
  if (tween) tween(now);
  controls.update();
  compass.style.transform = `rotate(${controls.getAzimuthalAngle()}rad)`;
  renderer.render(scene, camera);
  updateLabels();
}
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

(async () => {
  try {
    step(4, 'Lendo metadados');
    META = await (await fetch('data/meta.json')).json();
    step(10, 'Carregando o Modelo Digital de Elevação');
    const tp = await loadRaw('data/terrain.png');
    step(25, 'Montando o relevo 3D');
    buildTerrain(tp);
    step(30, 'Carregando a imagem de satélite');
    await loadLayer('sat', p => step(30 + p * 35, 'Carregando a imagem de satélite'));
    applyLayer('sat');
    step(68, 'Plantando a floresta');
    const [treesBuf, data, lin, campus] = await Promise.all([fetch('data/trees.bin').then(r => r.arrayBuffer()), fetch('data/igarapes.json').then(r => r.json()), fetch('data/linhas.json').then(r => r.json()), fetch('data/campus.json').then(r => r.json())]);
    DATA = data; LINES = lin; CAMPUS = campus; buildCampusBlock();
    { let sx = 0, sy = 0, n = 0; for (const part of lin.ufam) for (const p of part) { sx += p[0]; sy += p[1]; n++; } UC = [sx / n, sy / n]; }
    camera.position.set(0, 2600, 3600); controls.target.set(0, 0, 0);
    await new Promise(r => setTimeout(r, 20));
    buildTrees(treesBuf);
    step(88, 'Traçando os igarapés');
    buildStreams(); buildLines(); buildCampus(); buildLabels(); buildList(); bindUI(); buildUfamMask(); setFlood(floodLevel);
    $('#legend').innerHTML = LEG.sat();
    step(100, 'Pronto');
    requestAnimationFrame(loop);
    setTimeout(() => { $('#loading').classList.add('done'); HOME(); }, 250);
    setTimeout(() => $('#hint').classList.add('gone'), 14000);
  } catch (err) { console.error(err); step(100, 'Erro ao carregar: ' + err.message); }
})();
// atalho para links diretos: #igarape-<id>
window.UFAM3D = { select, ripple: (x, y, a) => addRipple(x, y, a), view: (x, y, dist, pol = 1.1, az = Math.PI * 0.85) => { tween = null; const t = toScene(x, y, heightAt(x, y)); controls.target.copy(t); camera.position.copy(t.clone().add(new THREE.Vector3().setFromSpherical(new THREE.Spherical(dist, pol, az)))); controls.update(); placeTrees(true); }, frame: t => { waterUniforms.uTime.value = t || 3; waterMat.uniforms.uTime.value = t || 3; controls.update(); compass.style.transform = `rotate(${controls.getAzimuthalAngle()}rad)`; renderer.render(scene, camera); updateLabels(); }, flood: v => { $('#tFlood').checked = true; toggleFlood(true); $('#flood').value = v; setFlood(v); return $('#floodInfo').innerText; }, base: b => setBase(b), trees: on => treesVisible(on), dens: d => { density = d; placeTrees(true); } };
