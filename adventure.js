// =====================================================================
// Modo aventura — Igarapés da UFAM
// Percorra os igarapés sobre o relevo real, recolha o lixo e desvie
// dos jacarés e das cobras.
// =====================================================================
let A, T;            // API do app e THREE
let G = null;        // estado do jogo em andamento
window.__advState = () => G;

const $ = s => document.querySelector(s);
const fmt = (n, d = 0) => Number(n).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } }
};

const FACTS = [
  'A UFAM guarda 17 nascentes dentro do campus.',
  'Quase todos os igarapés do campus correm para o Igarapé do Quarenta.',
  'O Igarapé Chefe é o maior do campus: cerca de 1,6 km dentro da UFAM.',
  'O leito do Igarapé das Cobras é o mais arenoso da UFAM.',
  'Uma garrafa PET pode levar centenas de anos para se decompor.',
  'Sacolas plásticas entopem os canais e prendem folhas e sedimentos.',
  'A mata ciliar protege as margens contra a erosão.',
  'O jacaré-coroa (Paleosuchus trigonatus) vive nos igarapés de floresta.',
  'O platô central da UFAM, entre 75 e 90 m, separa as bacias do Quarenta e do Mindu.',
  'A água cor de chá vem da matéria orgânica das folhas da floresta.'
];

// ------------------------------------------------------------------ estilos
function injectCSS() {
  if ($('#advCSS')) return;
  const st = document.createElement('style'); st.id = 'advCSS';
  st.textContent = `
  .adv-ov{position:fixed;inset:0;z-index:40;display:grid;place-items:center;background:radial-gradient(ellipse at 50% 30%,rgba(18,48,38,.88),rgba(4,10,8,.95));font-family:Inter,system-ui,sans-serif;color:#eef6f1;overflow:auto;padding:24px 14px}
  .adv-box{width:min(760px,100%)}
  .adv-k{font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#b9f0c7;font-weight:600}
  .adv-t{font-family:Fraunces,serif;font-size:clamp(30px,6vw,46px);line-height:1.05;margin:6px 0 8px}
  .adv-p{color:#cfe0d8;line-height:1.55;margin:0 0 18px;max-width:620px}
  .adv-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px}
  .adv-opt{border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.05);border-radius:14px;padding:14px;color:inherit;font:inherit;text-align:left;cursor:pointer;transition:transform .12s,background .12s;min-height:44px}
  .adv-opt:hover,.adv-opt:focus-visible{background:rgba(255,255,255,.1);transform:translateY(-2px);outline:none}
  .adv-opt b{display:block;font-size:16px;margin-bottom:4px}
  .adv-opt span{display:block;font-size:12.5px;color:#a9c0b6;line-height:1.45}
  .adv-opt .tag{display:inline-block;margin-top:8px;font-size:11px;font-weight:600;padding:3px 8px;border-radius:999px;background:rgba(125,211,252,.16);color:#bae6fd}
  .adv-opt.free{border-color:rgba(250,204,21,.45);background:linear-gradient(135deg,rgba(250,204,21,.16),rgba(52,211,153,.12))}
  .adv-row{display:flex;gap:10px;flex-wrap:wrap;margin-top:18px}
  .adv-b{border:0;border-radius:12px;padding:12px 18px;font:inherit;font-weight:600;cursor:pointer;min-height:44px}
  .adv-b.pri{background:#facc15;color:#1c1a05}.adv-b.sec{background:rgba(255,255,255,.1);color:#eef6f1;border:1px solid rgba(255,255,255,.16)}
  .adv-keys{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;margin:14px 0 4px;font-size:13px;color:#cfe0d8}
  .adv-keys div{background:rgba(255,255,255,.05);border-radius:10px;padding:9px 11px}
  .adv-keys kbd{font-family:inherit;font-weight:700;color:#fde68a}
  .adv-hud{position:fixed;inset:0;z-index:20;pointer-events:none;font-family:Inter,system-ui,sans-serif;color:#fff}
  .adv-top{position:absolute;left:14px;top:12px;right:200px;display:flex;flex-direction:column;gap:8px;max-width:440px}
  .adv-panel{background:rgba(6,16,13,.72);backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,.12);border-radius:14px;padding:10px 12px}
  .adv-name{font-weight:700;font-size:15px}.adv-sub{font-size:12px;color:#b6cbc1;margin-top:2px}
  .adv-bar{height:8px;border-radius:5px;background:rgba(255,255,255,.12);overflow:hidden;margin-top:8px}
  .adv-bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#34d399,#38bdf8);transition:width .25s}
  .adv-stats{display:flex;gap:8px;flex-wrap:wrap}
  .adv-st{background:rgba(6,16,13,.72);backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,.12);border-radius:12px;padding:7px 11px;font-size:14px;font-weight:600;font-variant-numeric:tabular-nums}
  .adv-st small{font-weight:500;color:#b6cbc1;font-size:11.5px;margin-left:4px}
  .adv-map{position:absolute;right:12px;top:12px;width:176px;height:176px;border-radius:14px;border:1px solid rgba(255,255,255,.16);background:rgba(6,16,13,.75)}
  .adv-exit{position:absolute;right:12px;top:196px;pointer-events:auto;border:1px solid rgba(255,255,255,.2);background:rgba(6,16,13,.75);color:#fff;border-radius:10px;padding:8px 12px;font:inherit;font-size:13px;cursor:pointer;min-height:40px}
  .adv-toast{position:absolute;left:50%;top:22%;transform:translateX(-50%);background:rgba(6,16,13,.85);border:1px solid rgba(255,255,255,.16);border-radius:14px;padding:10px 16px;font-size:15px;max-width:min(520px,88vw);text-align:center;opacity:0;transition:opacity .3s}
  .adv-toast.on{opacity:1}.adv-toast.warn{border-color:#f87171;background:rgba(60,10,10,.85)}.adv-toast.good{border-color:#34d399}
  .adv-hint{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);font-size:12.5px;color:#d4e3dc;background:rgba(6,16,13,.6);padding:7px 12px;border-radius:10px;white-space:nowrap}
  .adv-vig{position:absolute;inset:0;box-shadow:inset 0 0 0 0 rgba(239,68,68,0);transition:box-shadow .25s}
  .adv-vig.hit{box-shadow:inset 0 0 160px 40px rgba(239,68,68,.55)}
  .adv-vig.danger{box-shadow:inset 0 0 120px 10px rgba(239,68,68,.25)}
  .adv-joy{position:absolute;left:22px;bottom:26px;width:130px;height:130px;border-radius:50%;background:rgba(255,255,255,.1);border:2px solid rgba(255,255,255,.25);pointer-events:auto;touch-action:none}
  .adv-joy i{position:absolute;left:50%;top:50%;width:56px;height:56px;margin:-28px 0 0 -28px;border-radius:50%;background:rgba(255,255,255,.55)}
  .adv-btns{position:absolute;right:20px;bottom:30px;display:flex;flex-direction:column;gap:12px;pointer-events:auto}
  .adv-btns button{width:66px;height:66px;border-radius:50%;border:2px solid rgba(255,255,255,.35);background:rgba(6,16,13,.6);color:#fff;font:inherit;font-size:12px;font-weight:700;touch-action:none}
  .adv-btns button.on{background:rgba(250,204,21,.55);color:#1c1a05}
  .adv-stars{font-size:42px;letter-spacing:6px;margin:6px 0 10px}
  .adv-stars .off{opacity:.2}
  .adv-res{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;margin:10px 0 16px}
  .adv-res div{background:rgba(255,255,255,.06);border-radius:12px;padding:10px 12px}
  .adv-res b{display:block;font-size:22px;font-variant-numeric:tabular-nums}.adv-res span{font-size:12px;color:#b6cbc1}
  .adv-story{background:linear-gradient(135deg,rgba(56,189,248,.12),rgba(127,209,139,.1));border:1px solid rgba(255,255,255,.12);border-radius:12px;padding:12px 14px;line-height:1.55;color:#e6f1eb;font-size:14.5px}
  @media (max-width:760px){.adv-top{right:130px}.adv-map{width:112px;height:112px}.adv-exit{top:130px}.adv-hint{display:none}.adv-name{font-size:14px}}
  @media (prefers-reduced-motion:reduce){.adv-opt,.adv-toast,.adv-vig{transition:none}}
  `;
  document.head.appendChild(st);
}

// ------------------------------------------------------------------ menu
export function open(api, id) {
  A = api; T = api.THREE; injectCSS();
  if (G) return;
  showMenu(id);
}
function difficulty(g) { return g.comprimento_mde < 450 ? 'Fácil' : g.comprimento_mde < 1000 ? 'Médio' : 'Difícil'; }
function showMenu(preId) {
  closeOverlay();
  const mains = A.DATA.igarapes.filter(g => g.tipo === 'principal' && g.pts.length > 10);
  const card = g => {
    const best = store.get('ufam3d_adv_' + g.id);
    return `<button class="adv-opt" data-id="${g.id}"><b>${esc(g.nome)}</b><span>${fmt(g.comprimento_mde)} m de trilha · ${difficulty(g)}</span>
      <span class="tag">${best ? '★'.repeat(best.stars) + '☆'.repeat(3 - best.stars) + ' · recorde ' + best.lixo + ' lixos' : 'Nascente → foz'}</span></button>`;
  };
  const ov = overlay(`<div class="adv-box">
    <div class="adv-k">Modo aventura</div>
    <div class="adv-t">Aventura nos igarapés da UFAM</div>
    <p class="adv-p">Percorra um igarapé da nascente até a foz sobre o relevo real do campus. Recolha o lixo espalhado pelo canal e pelas margens, e fique longe dos jacarés e das cobras: três mordidas e a missão acaba.</p>
    <div class="adv-grid">
      <button class="adv-opt free" data-id="free"><b>🧭 Exploração livre</b><span>Cruze todo o campus, descubra as 17 nascentes e limpe os igarapés no seu ritmo.</span><span class="tag">Mundo aberto</span></button>
      ${mains.map(card).join('')}
    </div>
    <div class="adv-keys">${A.isMobile
      ? '<div>🕹️ Joystick: andar</div><div>Arraste a tela: girar a câmera</div><div>Botões: correr e pular</div>'
      : '<div><kbd>W A S D</kbd> ou setas: andar</div><div><kbd>Shift</kbd>: correr · <kbd>Espaço</kbd>: pular</div><div>Arraste o mouse: girar a câmera · roda: zoom</div>'}</div>
    <div class="adv-row"><button class="adv-b sec" id="advBack">← Voltar ao mapa</button></div>
  </div>`);
  ov.querySelectorAll('.adv-opt').forEach(b => b.onclick = () => { unlockAudio(); start(b.dataset.id === 'free' ? null : +b.dataset.id); });
  $('#advBack').onclick = () => closeOverlay();
  if (preId != null) { const b = ov.querySelector(`.adv-opt[data-id="${preId}"]`); if (b) b.focus(); }
}
function overlay(html) {
  closeOverlay();
  const d = document.createElement('div'); d.className = 'adv-ov'; d.id = 'advOv'; d.innerHTML = html;
  document.body.appendChild(d); return d;
}
function closeOverlay() { const o = $('#advOv'); if (o) o.remove(); }

// ------------------------------------------------------------------ áudio (efeitos simples)
let AC = null;
function unlockAudio() { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); AC.resume(); } catch { AC = null; } }
function beep(freqs, dur = 0.09, type = 'triangle', vol = 0.12) {
  if (!AC) return;
  freqs.forEach((f, i) => {
    const o = AC.createOscillator(), g = AC.createGain(), t0 = AC.currentTime + i * dur;
    o.type = type; o.frequency.value = f; g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + dur * 1.6);
    o.connect(g).connect(AC.destination); o.start(t0); o.stop(t0 + dur * 1.8);
  });
}

// ------------------------------------------------------------------ geometria auxiliar
const ground = (x, y) => (A.heightAt(x, y) - A.ZB) * A.EXAG;
const V = (x, y, h = 0) => new T.Vector3(x, ground(x, y) + h, -y);
function lam(c, o = {}) { return new T.MeshLambertMaterial({ color: c, ...o }); }
function box(w, h, d, c) { return new T.Mesh(new T.BoxGeometry(w, h, d), lam(c)); }

function std(c, o = {}) { return new T.MeshStandardMaterial({ color: c, roughness: 0.85, metalness: 0, ...o }); }
function cap(r, len, c, seg = 10) { const m = new T.Mesh(new T.CapsuleGeometry(r, len, 4, seg), c.isMaterial ? c : std(c)); return m; }
function shadowAll(g, cast = true) { g.traverse(o => { if (o.isMesh) { o.castShadow = cast; o.receiveShadow = true; } }); return g; }

// ---------------- explorador (estilizado, com proporções naturais)
function makePlayer() {
  const g = new T.Group();
  const skin = std('#b97a52', { roughness: 0.7 }), shirt = std('#8f8a5a'), pants = std('#4d4a35'), boot = std('#2e2318', { roughness: 0.6 }), hatM = std('#cdb98a'), strap = std('#3b2f20');
  const hip = new T.Group(); hip.position.y = 0.92; g.add(hip);
  const legs = [-0.1, 0.1].map(x => {
    const top = new T.Group(); top.position.set(x, 0, 0); hip.add(top);
    const thigh = cap(0.085, 0.32, pants); thigh.position.y = -0.22; top.add(thigh);
    const knee = new T.Group(); knee.position.y = -0.44; top.add(knee);
    const shin = cap(0.072, 0.3, pants); shin.position.y = -0.2; knee.add(shin);
    const b = new T.Mesh(new T.BoxGeometry(0.13, 0.11, 0.27), boot); b.position.set(0, -0.42, -0.05); knee.add(b);
    const cuff = cap(0.078, 0.05, boot); cuff.position.y = -0.34; knee.add(cuff);
    return { top, knee };
  });
  const torso = cap(0.19, 0.34, shirt, 14); torso.scale.set(1, 1, 0.72); torso.position.y = 1.28; g.add(torso);
  const belt = new T.Mesh(new T.CylinderGeometry(0.17, 0.17, 0.06, 16), strap); belt.scale.z = 0.75; belt.position.y = 1.0; g.add(belt);
  const neck = cap(0.055, 0.06, skin); neck.position.y = 1.6; g.add(neck);
  const head = new T.Mesh(new T.SphereGeometry(0.115, 20, 16), skin); head.scale.set(0.92, 1.08, 1); head.position.y = 1.74; g.add(head);
  const nose = new T.Mesh(new T.SphereGeometry(0.02, 8, 6), skin); nose.position.set(0, 1.735, -0.112); g.add(nose);
  for (const x of [-0.042, 0.042]) { const e = new T.Mesh(new T.SphereGeometry(0.014, 8, 6), std('#1a1410', { roughness: 0.3 })); e.position.set(x, 1.765, -0.1); g.add(e); }
  const hair = new T.Mesh(new T.SphereGeometry(0.118, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), std('#1d1712')); hair.position.y = 1.755; hair.scale.set(0.93, 1, 1.02); g.add(hair);
  const brim = new T.Mesh(new T.CylinderGeometry(0.27, 0.28, 0.018, 28), hatM); brim.position.y = 1.83; g.add(brim);
  const crown = new T.Mesh(new T.CylinderGeometry(0.12, 0.135, 0.11, 22), hatM); crown.position.y = 1.89; g.add(crown);
  const band = new T.Mesh(new T.CylinderGeometry(0.137, 0.137, 0.028, 22), strap); band.position.y = 1.85; g.add(band);
  const arms = [-1, 1].map(sd => {
    const sh = new T.Group(); sh.position.set(sd * 0.23, 1.5, 0); g.add(sh);
    const up = cap(0.06, 0.24, shirt); up.position.y = -0.16; sh.add(up);
    const el = new T.Group(); el.position.y = -0.32; sh.add(el);
    const fo = cap(0.05, 0.22, skin); fo.position.y = -0.14; el.add(fo);
    const hand = new T.Mesh(new T.SphereGeometry(0.048, 10, 8), skin); hand.scale.set(0.8, 1.1, 0.6); hand.position.y = -0.3; el.add(hand);
    return { sh, el };
  });
  const pack = new T.Mesh(new T.BoxGeometry(0.3, 0.4, 0.16), std('#2f5a44')); pack.position.set(0, 1.3, 0.18); g.add(pack);
  const flap = new T.Mesh(new T.BoxGeometry(0.31, 0.12, 0.17), std('#264a38')); flap.position.set(0, 1.47, 0.18); g.add(flap);
  const roll = new T.Mesh(new T.CylinderGeometry(0.055, 0.055, 0.34, 12), std('#7a3424')); roll.rotation.z = Math.PI / 2; roll.position.set(0, 1.56, 0.2); g.add(roll);
  for (const x of [-0.1, 0.1]) { const st = new T.Mesh(new T.BoxGeometry(0.035, 0.42, 0.015), strap); st.position.set(x, 1.33, -0.135); g.add(st); }
  const bag = new T.Mesh(new T.SphereGeometry(0.13, 14, 10), std('#d9dcd6', { roughness: 0.4 })); bag.scale.set(1, 1.25, 0.85); bag.position.set(0, -0.42, 0); arms[1].el.add(bag);
  const shadow = new T.Mesh(new T.CircleGeometry(0.42, 24), new T.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.22, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.03; g.add(shadow);
  shadowAll(g); shadow.castShadow = false;
  g.userData = { legs, arms, shadow };
  return g;
}

// ---------------- superfícies procedurais
function scuteTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512; const x = c.getContext('2d');
  // u = volta ao redor do corpo (0 e 1 = dorso, 0.5 = ventre), v = comprimento
  for (let u = 0; u < 512; u += 2) {
    const a = u / 512, belly = Math.cos((a - 0.5) * Math.PI * 2) * 0.5 + 0.5; // 1 no ventre
    const k = Math.pow(belly, 2.2);
    const r = 46 + k * 150, gg = 52 + k * 138, b = 30 + k * 95;
    x.fillStyle = `rgb(${r},${gg},${b})`; x.fillRect(u, 0, 2, 512);
  }
  let seed = 5; const rn = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let v = 0; v < 512; v += 11) for (let u = 0; u < 512; u += 13) {
    const a = u / 512, back = Math.abs(a - 0.5) > 0.3;
    x.strokeStyle = back ? 'rgba(12,14,8,.75)' : 'rgba(90,80,50,.35)'; x.lineWidth = back ? 1.6 : 1;
    x.strokeRect(u + (v / 11 % 2) * 6, v, 12, 10);
    if (back && rn() < 0.5) { x.fillStyle = `rgba(${20 + rn() * 30},${26 + rn() * 30},${14 + rn() * 14},.55)`; x.fillRect(u + 2 + (v / 11 % 2) * 6, v + 2, 8, 6); }
  }
  // faixas escuras transversais na cauda
  for (let v = 330; v < 512; v += 34) { x.fillStyle = 'rgba(8,10,6,.45)'; x.fillRect(0, v, 512, 12); }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = T.RepeatWrapping; t.anisotropy = 8; return t;
}
function snakeTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 1024; const x = c.getContext('2d');
  x.fillStyle = '#8a6a44'; x.fillRect(0, 0, 256, 1024);
  for (let u = 0; u < 256; u++) { const a = u / 256, belly = Math.pow(Math.cos((a - 0.5) * Math.PI * 2) * 0.5 + 0.5, 3); x.fillStyle = `rgba(230,214,170,${belly})`; x.fillRect(u, 0, 1, 1024); }
  for (let v = 20; v < 1000; v += 58) for (const side of [0, 1]) {
    x.save(); x.translate(side ? 192 : 64, v); x.fillStyle = '#3a2614'; x.beginPath(); x.moveTo(-40, 0); x.lineTo(40, 0); x.lineTo(14, 34); x.lineTo(-14, 34); x.closePath(); x.fill();
    x.strokeStyle = '#d9c79a'; x.lineWidth = 3; x.stroke(); x.restore();
  }
  for (let i = 0; i < 3000; i++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`; x.fillRect(Math.random() * 256, Math.random() * 1024, 3, 2); }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = T.RepeatWrapping; t.anisotropy = 8; return t;
}
// malha tubular ao longo de um eixo, com seção elíptica variável
function sweep(nAlong, nRound) {
  const pos = new Float32Array((nAlong + 1) * (nRound + 1) * 3), uv = new Float32Array((nAlong + 1) * (nRound + 1) * 2), idx = [];
  for (let i = 0; i <= nAlong; i++) for (let j = 0; j <= nRound; j++) { const k = i * (nRound + 1) + j; uv[k * 2] = j / nRound; uv[k * 2 + 1] = i / nAlong; }
  for (let i = 0; i < nAlong; i++) for (let j = 0; j < nRound; j++) { const a = i * (nRound + 1) + j, b = a + nRound + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}
// ---------------- jacaré
const GATOR_PROFILE = [ // z (m, negativo = focinho), meia-largura, meia-altura, elevação do centro
  [-1.05, 0.03, 0.025, 0.1], [-0.95, 0.06, 0.04, 0.1], [-0.8, 0.08, 0.05, 0.11], [-0.65, 0.11, 0.07, 0.13], [-0.55, 0.13, 0.085, 0.15],
  [-0.45, 0.12, 0.08, 0.15], [-0.35, 0.17, 0.11, 0.17], [-0.15, 0.24, 0.14, 0.18], [0.05, 0.26, 0.145, 0.18], [0.22, 0.22, 0.13, 0.18],
  [0.35, 0.15, 0.12, 0.17], [0.55, 0.11, 0.11, 0.16], [0.8, 0.08, 0.095, 0.15], [1.05, 0.055, 0.075, 0.14], [1.3, 0.035, 0.05, 0.13], [1.5, 0.012, 0.02, 0.12]
];
let GATOR_TEX = null, SNAKE_TEX = null;
function gatorBody() {
  const nA = 60, nR = 18, g = sweep(nA, nR), p = g.attributes.position, base = new Float32Array(p.count * 3);
  const prof = t => { const z = -1.05 + t * 2.55; let i = 0; while (i < GATOR_PROFILE.length - 2 && GATOR_PROFILE[i + 1][0] < z) i++; const a = GATOR_PROFILE[i], b = GATOR_PROFILE[i + 1], f = (z - a[0]) / (b[0] - a[0]); return [z, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, a[3] + (b[3] - a[3]) * f]; };
  for (let i = 0; i <= nA; i++) {
    const [z, w, h, cy] = prof(i / nA);
    for (let j = 0; j <= nR; j++) {
      const th = j / nR * Math.PI * 2, s = Math.sin(th), c = Math.cos(th);
      const flat = c < 0 ? 0.75 : 1; // ventre achatado
      const k = i * (nR + 1) + j; base.set([s * w, cy + c * h * flat, z], k * 3);
    }
  }
  p.array.set(base); g.computeVertexNormals();
  g.userData.base = base;
  return g;
}
function makeGator() {
  if (!GATOR_TEX) GATOR_TEX = scuteTexture();
  const g = new T.Group();
  const mat = std('#ffffff', { map: GATOR_TEX, roughness: 0.5 });
  const body = new T.Mesh(gatorBody(), mat); g.add(body);
  // cristas dorsais (escamas em fileira dupla)
  const crest = new T.InstancedMesh(new T.ConeGeometry(0.025, 0.06, 4), std('#262b18', { roughness: 0.6 }), 44); g.add(crest);
  // olhos salientes
  const eyes = [];
  for (const x of [-0.07, 0.07]) {
    const e = new T.Mesh(new T.SphereGeometry(0.03, 12, 10), std('#c9a227', { roughness: 0.2, emissive: '#2a1e00' })); e.position.set(x, 0.235, -0.52); g.add(e);
    const pu = new T.Mesh(new T.BoxGeometry(0.006, 0.03, 0.01), std('#050505')); pu.position.set(x * 1.05, 0.237, -0.55); g.add(pu); eyes.push(e);
    const lid = new T.Mesh(new T.SphereGeometry(0.034, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45), std('#2f3a20')); lid.position.set(x, 0.24, -0.515); g.add(lid);
  }
  for (const x of [-0.025, 0.025]) { const n = new T.Mesh(new T.SphereGeometry(0.012, 8, 6), std('#1c2112')); n.position.set(x, 0.135, -1.0); g.add(n); }
  // dentes na lateral da boca
  const teeth = new T.InstancedMesh(new T.ConeGeometry(0.008, 0.025, 4), std('#e8e2cc', { roughness: 0.4 }), 16); g.add(teeth);
  const _o = new T.Object3D(); let ti = 0;
  for (const sd of [-1, 1]) for (let i = 0; i < 8; i++) { const z = -0.98 + i * 0.06, w = 0.04 + i * 0.012; _o.position.set(sd * w, 0.085, z); _o.rotation.set(Math.PI, 0, 0); _o.updateMatrix(); teeth.setMatrixAt(ti++, _o.matrix); }
  // pernas (coxa + canela + pé com dedos)
  const legs = [];
  for (const [sd, z] of [[-1, -0.3], [1, -0.3], [-1, 0.28], [1, 0.28]]) {
    const hip = new T.Group(); hip.position.set(sd * 0.2, 0.15, z); g.add(hip);
    const up = cap(0.045, 0.14, mat); up.rotation.z = sd * 1.1; up.position.set(sd * 0.07, -0.02, 0); hip.add(up);
    const lo = cap(0.035, 0.1, mat); lo.position.set(sd * 0.16, -0.08, 0); hip.add(lo);
    const foot = new T.Group(); foot.position.set(sd * 0.17, -0.14, -0.02); hip.add(foot);
    for (let t = -2; t <= 2; t++) { const toe = cap(0.012, 0.06, '#2a2f1c', 6); toe.rotation.x = Math.PI / 2; toe.rotation.z = t * 0.28; toe.position.set(t * 0.018, 0, -0.04); foot.add(toe); }
    legs.push({ hip, sd });
  }
  shadowAll(g);
  g.userData = { body, crest, legs, t: 0 };
  g.scale.setScalar(1.3);
  bendGator(g, 0, 0);
  return g;
}
// curva lateral da cauda e do tronco (animação sem esqueleto)
function bendGator(g, phase, amp) {
  const body = g.userData.body, p = body.geometry.attributes.position, base = body.geometry.userData.base;
  const off = z => { if (z < -0.1) return 0; const t = (z + 0.1) / 1.6; return Math.sin(phase - z * 3.2) * amp * t * t * 1.6; };
  for (let k = 0; k < p.count; k++) { const z = base[k * 3 + 2]; p.array[k * 3] = base[k * 3] + off(z); p.array[k * 3 + 1] = base[k * 3 + 1]; p.array[k * 3 + 2] = z; }
  p.needsUpdate = true; body.geometry.computeVertexNormals();
  const crest = g.userData.crest, _o = new T.Object3D(); let i = 0;
  for (let n = 0; n < 22; n++) {
    const z = -0.3 + n * 0.08, h = n < 8 ? 0.31 + (n < 4 ? 0.01 : 0) : 0.3 - (n - 8) * 0.011;
    for (const sd of [-1, 1]) { const w = n < 8 ? 0.07 : Math.max(0.005, 0.06 - (n - 8) * 0.004); _o.position.set(off(z) + sd * w, h, z); _o.scale.setScalar(n < 8 ? 1 : Math.max(0.5, 1.4 - n * 0.03)); _o.updateMatrix(); crest.setMatrixAt(i++, _o.matrix); }
  }
  crest.instanceMatrix.needsUpdate = true;
}
// ---------------- cobra
function makeSnake() {
  if (!SNAKE_TEX) SNAKE_TEX = snakeTexture();
  const nA = 56, nR = 10, geo = sweep(nA, nR);
  const m = new T.Mesh(geo, std('#ffffff', { map: SNAKE_TEX, roughness: 0.45 }));
  const g = new T.Group(); g.add(m);
  const eyes = [-1, 1].map(() => { const e = new T.Mesh(new T.SphereGeometry(0.009, 8, 6), std('#d4a017', { roughness: 0.2 })); g.add(e); return e; });
  const tongue = new T.Mesh(new T.CylinderGeometry(0.002, 0.002, 0.06, 4), std('#a0122a')); tongue.rotation.x = Math.PI / 2; g.add(tongue);
  shadowAll(g);
  g.userData = { m, nA, nR, eyes, tongue };
  g.scale.setScalar(1.8);
  return g;
}
// posiciona o corpo da cobra seguindo uma ondulação (local: cabeça em 0, corpo para +z)
function poseSnake(g, t, coil) {
  const { m, nA, nR, eyes, tongue } = g.userData, p = m.geometry.attributes.position, L = 1.3;
  const spine = [];
  for (let i = 0; i <= nA; i++) {
    const s = i / nA, z = s * L * (1 - coil * 0.45);
    const x = Math.sin(t * 5 - s * 11) * (0.06 + s * 0.05) * (1 - coil) + Math.sin(s * 9) * coil * 0.12;
    spine.push([x, z]);
  }
  for (let i = 0; i <= nA; i++) {
    const s = i / nA, a = spine[Math.max(0, i - 1)], b = spine[Math.min(nA, i + 1)];
    let tx = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    const r = s < 0.05 ? 0.018 + s * 0.35 : s < 0.09 ? 0.028 - (s - 0.05) * 0.1 : 0.028 - (s - 0.09) * 0.03;
    const rr = Math.max(0.003, s > 0.85 ? r * (1 - (s - 0.85) / 0.15) : r);
    const headW = s < 0.06 ? 1.25 : 1;
    for (let j = 0; j <= nR; j++) {
      const th = j / nR * Math.PI * 2, c = Math.cos(th), sn = Math.sin(th);
      const k = i * (nR + 1) + j;
      p.array[k * 3] = spine[i][0] + tz * sn * rr * headW;
      p.array[k * 3 + 1] = rr + c * rr * (c < 0 ? 0.7 : 1);
      p.array[k * 3 + 2] = spine[i][1] - tx * sn * rr * headW;
    }
  }
  p.needsUpdate = true; m.geometry.computeVertexNormals(); m.geometry.computeBoundingSphere();
  eyes[0].position.set(spine[2][0] - 0.016, 0.03, spine[2][1] + 0.005); eyes[1].position.set(spine[2][0] + 0.016, 0.03, spine[2][1] + 0.005);
  tongue.position.set(spine[0][0], 0.02, -0.03 - Math.abs(Math.sin(t * 9)) * 0.03); tongue.visible = Math.sin(t * 3) > 0.2;
}

// ---------------- sub-bosque, troncos caídos, partículas e borboletas
function fernGeo() {
  const pos = [], col = [];
  const F = 7;
  for (let f = 0; f < F; f++) {
    const a = f / F * Math.PI * 2 + 0.3, ca = Math.cos(a), sa = Math.sin(a), len = 0.75 + (f % 3) * 0.15, seg = 8;
    const P = s => { const t = s / seg, h = len * t, v = 0.55 * t - 0.6 * t * t; return [ca * h, v, sa * h]; };
    for (let s = 0; s < seg; s++) {
      const A0 = P(s), B0 = P(s + 1), w = 0.11 * Math.sin(Math.PI * (s + 0.6) / seg) + 0.015;
      for (const sd of [1, -1]) {
        const ox = -sa * w * sd, oz = ca * w * sd;
        pos.push(...A0, ...B0, B0[0] + ox + ca * 0.02, B0[1] - 0.02, B0[2] + oz + sa * 0.02);
        pos.push(...A0, B0[0] + ox + ca * 0.02, B0[1] - 0.02, B0[2] + oz + sa * 0.02, A0[0] + ox, A0[1] - 0.015, A0[2] + oz);
        const sh = 0.75 + 0.25 * (s / seg); for (let q = 0; q < 6; q++) col.push(0.33 * sh, 0.55 * sh, 0.2 * sh);
      }
    }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}
function leafPlantGeo() {
  const pos = [], col = [];
  const N = 5;
  for (let f = 0; f < N; f++) {
    const a = f / N * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), h0 = 0.15 + f * 0.09, L = 0.55, W = 0.16, seg = 5;
    // pecíolo
    pos.push(0, 0, 0, ca * 0.15, h0, sa * 0.15, ca * 0.15 + 0.01, h0, sa * 0.15 + 0.01); for (let q = 0; q < 3; q++) col.push(0.3, 0.42, 0.18);
    for (let s = 0; s < seg; s++) {
      const t0 = s / seg, t1 = (s + 1) / seg;
      const P = (t, side) => { const w = W * Math.sin(Math.PI * Math.min(1, t * 1.05)) * side, r = 0.15 + L * t, y = h0 + 0.12 * t - 0.3 * t * t; return [ca * r - sa * w, y - Math.abs(w) * 0.3, sa * r + ca * w]; };
      const a0 = P(t0, 0), b0 = P(t1, 0), a1 = P(t0, 1), b1 = P(t1, 1), a2 = P(t0, -1), b2 = P(t1, -1);
      pos.push(...a0, ...b0, ...b1, ...a0, ...b1, ...a1, ...a0, ...b2, ...b0, ...a0, ...a2, ...b2);
      for (let q = 0; q < 12; q++) col.push(0.22 + t0 * 0.08, 0.42 + t0 * 0.1, 0.14);
    }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}
function hash(i, j, s = 0) { const h = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453; return h - Math.floor(h); }
function buildUndergrowth() {
  const ferns = new T.InstancedMesh(fernGeo(), new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), 5200);
  const plants = new T.InstancedMesh(leafPlantGeo(), new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), 2600);
  for (const m of [ferns, plants]) { m.frustumCulled = false; m.receiveShadow = true; m.count = 0; A.scene.add(m); G.objs.push(m); }
  G.under = { ferns, plants, cx: 1e9, cy: 1e9 };
}
function placeUndergrowth() {
  const U = G.under; if (Math.hypot(G.px - U.cx, G.py - U.cy) < 14) return;
  U.cx = G.px; U.cy = G.py;
  const R = A.isMobile ? 55 : 80, cell = 2.3, o = new T.Object3D(), c = new T.Color();
  let nf = 0, np = 0;
  const i0 = Math.floor((G.px - R) / cell), i1 = Math.floor((G.px + R) / cell), j0 = Math.floor((G.py - R) / cell), j1 = Math.floor((G.py + R) / cell);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    const h = hash(i, j); if (h > 0.62) continue;
    const x = (i + hash(i, j, 1)) * cell, y = (j + hash(i, j, 2)) * cell;
    if ((x - G.px) ** 2 + (y - G.py) ** 2 > R * R || !A.valid(x, y) || (A.campusAt && A.campusAt(x, y))) continue;
    const dw = nearestOnLines(x, y); if (dw < 2.2) continue;
    o.position.set(x, ground(x, y) - 0.03, -y); o.rotation.set(0, hash(i, j, 3) * 6.28, 0);
    const s = 0.7 + hash(i, j, 4) * 0.9 * (dw < 15 ? 1.3 : 1);
    o.scale.set(s, s * (0.8 + hash(i, j, 5) * 0.5), s); o.updateMatrix();
    c.setHSL(0.2 + hash(i, j, 6) * 0.09, 0.28 + hash(i, j, 7) * 0.2, 0.3 + hash(i, j, 8) * 0.14);
    if (h < 0.42 && nf < 5200) { U.ferns.setMatrixAt(nf, o.matrix); U.ferns.setColorAt(nf++, c); }
    else if (np < 2600) { U.plants.setMatrixAt(np, o.matrix); U.plants.setColorAt(np++, c); }
  }
  U.ferns.count = nf; U.plants.count = np;
  for (const m of [U.ferns, U.plants]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
}
function addLogs() {
  const bark = std('#6e5a44', { roughness: 0.95 }), moss = std('#56703a', { roughness: 1 });
  for (const P of G.lines) along(P, G.free ? 90 : 45, (x, y, nx, ny) => {
    const off = rnd(4, 14) * (Math.random() < 0.5 ? -1 : 1), lx = x + nx * off, ly = y + ny * off;
    if (!A.valid(lx, ly) || (A.campusAt && A.campusAt(lx, ly))) return;
    const len = rnd(3, 8), r = rnd(0.12, 0.3), g = new T.Group();
    const log = new T.Mesh(new T.CylinderGeometry(r * 0.85, r, len, 12), bark); log.rotation.z = Math.PI / 2; g.add(log);
    const m = new T.Mesh(new T.CylinderGeometry(r * 0.87, r * 1.02, len * 0.6, 12, 1, true, -0.6, 1.2), moss); m.rotation.z = Math.PI / 2; g.add(m);
    g.position.copy(V(lx, ly, r * 0.7)); g.rotation.y = rnd(0, 3.14);
    shadowAll(g); A.scene.add(g); G.objs.push(g);
  }, rnd(10, 30));
}
function buildAmbience() {
  // partículas de poeira e insetos na luz
  const N = 420, pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) pos.set([rnd(-30, 30), rnd(0.3, 9), rnd(-30, 30)], i * 3);
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  const motes = new T.Points(geo, new T.PointsMaterial({ color: '#fff6d8', size: 0.05, transparent: true, opacity: 0.7, depthWrite: false, blending: T.AdditiveBlending }));
  A.scene.add(motes); G.objs.push(motes);
  // borboletas-azuis (morpho)
  const wingMat = std('#2f7fe0', { roughness: 0.25, metalness: 0.35, emissive: '#0b2a66', side: T.DoubleSide });
  const flies = [];
  for (let i = 0; i < 7; i++) {
    const b = new T.Group(); const wg = new T.CircleGeometry(0.07, 10); wg.scale(1, 0.75, 1);
    const L = new T.Mesh(wg, wingMat), R = new T.Mesh(wg, wingMat); L.position.x = -0.06; R.position.x = 0.06;
    const lw = new T.Group(), rw = new T.Group(); lw.add(L); rw.add(R); b.add(lw, rw);
    const bd = cap(0.008, 0.06, '#1a1a1a', 6); bd.rotation.x = Math.PI / 2; b.add(bd);
    A.scene.add(b); G.objs.push(b); flies.push({ b, lw, rw, ph: rnd(0, 10), ox: rnd(-20, 20), oy: rnd(-20, 20) });
  }
  G.amb = { motes, flies };
}
function updateAmbience(t) {
  const { motes, flies } = G.amb, gy = ground(G.px, G.py);
  motes.position.set(G.px, gy, -G.py); motes.rotation.y = t * 0.02;
  for (const f of flies) {
    const x = G.px + f.ox + Math.sin(t * 0.4 + f.ph) * 6, y = G.py + f.oy + Math.cos(t * 0.33 + f.ph) * 6;
    f.b.position.set(x, ground(x, y) + 1.2 + Math.sin(t * 2 + f.ph) * 0.5, -y); f.b.rotation.y = t * 0.4 + f.ph;
    const flap = Math.sin(t * 16 + f.ph) * 1.1; f.lw.rotation.z = flap; f.rw.rotation.z = -flap;
    if (Math.hypot(f.ox, f.oy) > 0) { /* segue o jogador de longe */ }
  }
}

const TRASH = [
  () => { const g = new T.Group(); const b = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 0.26, 12), lam('#9fd3ea', { transparent: true, opacity: 0.8 })); const c = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 0.05, 8), lam('#d33')); c.position.y = 0.15; g.add(b, c); g.rotation.z = Math.PI / 2; g.position.y = 0.06; return [g, 'Garrafa PET']; },
  () => { const g = new T.Group(); const c = new T.Mesh(new T.CylinderGeometry(0.04, 0.04, 0.13, 12), lam('#c0262d')); g.add(c); g.rotation.set(Math.PI / 2, 0, 0.6); g.position.y = 0.04; return [g, 'Lata de alumínio']; },
  () => { const g = new T.Group(); const s = new T.Mesh(new T.IcosahedronGeometry(0.18, 1), lam('#f1f1ee')); s.scale.set(1.2, 0.45, 1); g.add(s); g.position.y = 0.05; return [g, 'Sacola plástica']; },
  () => { const g = new T.Group(); const s = box(0.22, 0.03, 0.16, '#e8d9b0'); g.add(s); g.position.y = 0.02; return [g, 'Embalagem']; },
  () => { const g = new T.Group(); const t = new T.Mesh(new T.TorusGeometry(0.2, 0.08, 8, 16), lam('#222')); t.rotation.x = Math.PI / 2; g.add(t); g.position.y = 0.08; return [g, 'Pneu velho']; }
];
function beacon(color, h, r = 0.09, op = 0.32) {
  const g = new T.Group();
  const beam = new T.Mesh(new T.CylinderGeometry(r, r * 1.6, h, 10, 1, true), new T.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, depthTest: false, blending: T.AdditiveBlending, side: T.DoubleSide, fog: false }));
  beam.position.y = h / 2; beam.renderOrder = 8; g.add(beam);
  const ring = new T.Mesh(new T.TorusGeometry(0.75, 0.05, 8, 28), new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.25; g.add(ring);
  g.userData = { ring, beam };
  return g;
}

// ------------------------------------------------------------------ início da partida
function polyLen(P) { let d = 0; for (let i = 1; i < P.length; i++) d += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return d; }
function along(P, spacing, fn, start = 0) {
  let acc = 0, next = start;
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    while (next <= acc + l) {
      const t = (next - acc) / l, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
      const nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
      fn(x, y, nx, ny, next); next += spacing;
    }
    acc += l;
  }
}
function start(id) {
  closeOverlay();
  const free = id == null;
  const S = free ? null : A.DATA.igarapes.find(g => g.id === id);
  G = {
    free, S, id, t0: performance.now(), time: 0, lives: 3, inv: 0, hits: 0,
    items: [], animals: [], nascentes: [], objs: [], lines: [],
    keys: {}, joy: { x: 0, y: 0 }, run: false, yaw: 0, pitch: 0.32, dist: 6.5, lastDrag: 0,
    px: 0, py: 0, pz: 0, vz: 0, heading: 0, walk: 0, collected: 0, found: 0, done: false, paused: false, toastT: 0, placeT: 0, mapT: 0
  };
  // guarda o estado do mapa
  G.saved = { exag: A.EXAG, fog: [A.scene.fog.near, A.scene.fog.far, A.scene.fog.color.getHex()], cam: A.camera.position.clone(), tgt: A.controls.target.clone() };
  A.controls.enabled = false;
  A.labelsEl.style.display = 'none';
  for (const sel of ['#side', '#brand', '#compass', '#hint', '#card']) { const e = $(sel); if (e) e.style.visibility = 'hidden'; }
  if (A.EXAG !== 1) A.setExag(1);
  A.enter();
  A.setFog(60, 420, '#b7c9b8');
  A.camera.near = 0.3; A.camera.updateProjectionMatrix();

  // linhas de referência (trilhas para itens)
  const lines = free ? A.DATA.igarapes.filter(g => g.tipo === 'principal').flatMap(g => [g.pts, ...(g.ramos || [])]) : [S.pts, ...(S.ramos || [])];
  G.lines = lines;
  // lixo
  const spacing = free ? 60 : clamp(polyLen(S.pts) / 30, 22, 40);
  for (const P of lines) along(P, spacing, (x, y, nx, ny) => {
    const off = Math.random() < 0.45 ? rnd(-1.2, 1.2) : rnd(2.5, 6) * (Math.random() < 0.5 ? -1 : 1);
    const ix = x + nx * off, iy = y + ny * off;
    if (!A.valid(ix, iy)) return;
    const [mesh, nome] = TRASH[Math.floor(Math.random() * TRASH.length)]();
    const g = new T.Group(); g.add(mesh); mesh.scale.setScalar(1.7); shadowAll(mesh);
    const b = beacon('#fde68a', 3.2, 0.035, 0.16); g.add(b);
    g.position.copy(V(ix, iy, 0)); g.rotation.y = rnd(0, 6.28);
    A.scene.add(g); G.items.push({ g, x: ix, y: iy, nome, b, alive: true }); G.objs.push(g);
  }, rnd(12, 20));
  // jacarés (dentro do canal) e cobras (nas margens)
  for (const P of lines) {
    along(P, free ? 280 : 170, (x, y, nx, ny) => {
      if (!A.valid(x, y)) return;
      const m = makeGator(); A.scene.add(m); G.objs.push(m);
      G.animals.push({ type: 'jacare', m, hx: x, hy: y, x, y, h: rnd(0, 6.28), sp: 0, nome: Math.random() < 0.6 ? 'Jacaré-coroa (Paleosuchus trigonatus)' : 'Jacaretinga (Caiman crocodilus)' });
    }, free ? 140 : 110);
    along(P, free ? 200 : 130, (x, y, nx, ny) => {
      const side = Math.random() < 0.5 ? -1 : 1, off = rnd(5, 12) * side, sx = x + nx * off, sy = y + ny * off;
      if (!A.valid(sx, sy)) return;
      const m = makeSnake(); A.scene.add(m); G.objs.push(m);
      G.animals.push({ type: 'cobra', m, hx: sx, hy: sy, x: sx, y: sy, h: rnd(0, 6.28), ph: rnd(0, 6) });
    }, free ? 90 : 60);
  }
  // nascentes (exploração livre) e linha de chegada (missão)
  if (free) {
    for (const n of A.DATA.nascentes) {
      const b = beacon('#38bdf8', 16, 0.14, 0.38); b.position.copy(V(n.x, n.y, 0)); A.scene.add(b); G.objs.push(b);
      G.nascentes.push({ ...n, b, found: false });
    }
    const chefe = A.DATA.igarapes.find(g => g.nome === 'Igarapé Chefe');
    G.px = chefe.pts[0][0] + 3; G.py = chefe.pts[0][1] + 3;
  } else {
    const P = S.pts; G.len = polyLen(P);
    G.px = P[0][0]; G.py = P[0][1];
    let k = Math.min(P.length - 1, 6); G.heading = Math.atan2(P[k][0] - P[0][0], P[k][1] - P[0][1]);
    const end = P[P.length - 1]; G.end = { x: end[0], y: end[1] };
    const fb = beacon('#34d399', 22, 0.22, 0.45); fb.position.copy(V(end[0], end[1], 0)); A.scene.add(fb); G.objs.push(fb); G.finish = fb;
    const pole = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 4, 8), lam('#ddd')); pole.position.copy(V(end[0] + 1.5, end[1], 2)); A.scene.add(pole); G.objs.push(pole);
    const flag = new T.Mesh(new T.PlaneGeometry(1.4, 0.9), lam('#34d399', { side: T.DoubleSide })); flag.position.copy(V(end[0] + 2.2, end[1], 3.5)); A.scene.add(flag); G.objs.push(flag); G.flag = flag;
  }
  G.yaw = G.heading;
  G.player = makePlayer(); A.scene.add(G.player); G.objs.push(G.player);
  buildUndergrowth(); addLogs(); buildAmbience(); placeUndergrowth();
  G.total = G.items.length;
  buildHUD(); bindInput(); buildMinimap();
  A.setADV({ update });
  toast(free ? 'Explore o campus: encontre as nascentes (pilares azuis) e recolha o lixo (pilares amarelos).' : `Siga o ${S.nome} até a foz (pilar verde). Recolha o lixo pelo caminho!`, 'good', 5);
}

// ------------------------------------------------------------------ HUD
function buildHUD() {
  const h = document.createElement('div'); h.className = 'adv-hud'; h.id = 'advHud';
  h.innerHTML = `
    <div class="adv-vig" id="advVig"></div>
    <div class="adv-top">
      <div class="adv-panel"><div class="adv-name">${G.free ? '🧭 Exploração livre' : esc(G.S.nome)}</div>
        <div class="adv-sub" id="advSub"></div><div class="adv-bar"><i id="advProg"></i></div></div>
      <div class="adv-stats">
        <div class="adv-st" id="advLives"></div>
        <div class="adv-st">🗑️ <span id="advTrash">0</span><small>/ ${G.total}</small></div>
        ${G.free ? `<div class="adv-st">💧 <span id="advNasc">0</span><small>/ ${G.nascentes.length} nascentes</small></div>` : ''}
        <div class="adv-st">⏱️ <span id="advTime">0:00</span></div>
      </div>
    </div>
    <canvas class="adv-map" id="advMap" width="352" height="352"></canvas>
    <button class="adv-exit" id="advExit">⏸ Pausar</button>
    <div class="adv-toast" id="advToast"></div>
    <div class="adv-hint">WASD/setas andar · Shift correr · Espaço pular · arraste para girar a câmera · Esc pausa</div>
    ${A.isMobile ? `<div class="adv-joy" id="advJoy"><i></i></div><div class="adv-btns"><button id="advRun">Correr</button><button id="advJump">Pular</button></div>` : ''}`;
  document.body.appendChild(h);
  $('#advExit').onclick = pause;
  updateHUD(true);
}
function updateHUD(force) {
  $('#advLives').textContent = '❤️'.repeat(G.lives) + '🤍'.repeat(3 - G.lives);
  $('#advTrash').textContent = G.collected;
  if (G.free) { $('#advNasc').textContent = G.found; $('#advProg').style.width = (G.found / G.nascentes.length * 100) + '%'; }
  const s = Math.floor(G.time); $('#advTime').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
let toastTimer = null;
function toast(msg, kind = '', secs = 3) {
  const t = $('#advToast'); if (!t) return;
  t.textContent = msg; t.className = 'adv-toast on ' + kind;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), secs * 1000);
}

// ------------------------------------------------------------------ minimapa
function buildMinimap() {
  let pts = G.free ? A.LINES.ufam.flat() : [G.S.pts, ...(G.S.ramos || [])].flat();
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const p of pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  const m = G.free ? 60 : 90, s = Math.max(x1 - x0, y1 - y0) + m * 2, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  G.map = { x0: cx - s / 2, y0: cy - s / 2, s };
  const c = document.createElement('canvas'); c.width = c.height = 352; const x = c.getContext('2d');
  const P = (px, py) => [(px - G.map.x0) / s * 352, 352 - (py - G.map.y0) / s * 352];
  x.fillStyle = '#123026'; x.fillRect(0, 0, 352, 352);
  x.strokeStyle = 'rgba(253,224,71,.8)'; x.lineWidth = 2; x.beginPath();
  for (const part of A.LINES.ufam) part.forEach((p, i) => { const [a, b] = P(p[0], p[1]); i ? x.lineTo(a, b) : x.moveTo(a, b); }); x.stroke();
  x.strokeStyle = '#38bdf8'; x.lineCap = 'round';
  for (const g of A.DATA.igarapes) for (const line of [g.pts, ...(g.ramos || [])]) {
    x.lineWidth = (!G.free && g.id === G.S.id) ? 5 : 2.5; x.globalAlpha = (!G.free && g.id !== G.S.id) ? 0.45 : 1;
    x.beginPath(); line.forEach((p, i) => { const [a, b] = P(p[0], p[1]); i ? x.lineTo(a, b) : x.moveTo(a, b); }); x.stroke();
  }
  x.globalAlpha = 1; G.mapBg = c; G.mapP = P;
}
function drawMinimap() {
  const c = $('#advMap'); if (!c) return; const x = c.getContext('2d'), P = G.mapP;
  x.drawImage(G.mapBg, 0, 0);
  x.fillStyle = '#facc15'; for (const it of G.items) if (it.alive) { const [a, b] = P(it.x, it.y); x.fillRect(a - 3, b - 3, 6, 6); }
  if (G.free) for (const n of G.nascentes) { const [a, b] = P(n.x, n.y); x.fillStyle = n.found ? '#38bdf8' : '#e0f2fe'; x.beginPath(); x.arc(a, b, n.found ? 6 : 4, 0, 7); x.fill(); }
  else { const [a, b] = P(G.end.x, G.end.y); x.fillStyle = '#34d399'; x.beginPath(); x.arc(a, b, 8, 0, 7); x.fill(); }
  x.fillStyle = '#ef4444'; for (const an of G.animals) { const [a, b] = P(an.x, an.y); x.beginPath(); x.arc(a, b, 3.5, 0, 7); x.fill(); }
  const [a, b] = P(G.px, G.py);
  x.save(); x.translate(a, b); x.rotate(G.heading); x.fillStyle = '#fff'; x.strokeStyle = '#000'; x.lineWidth = 2;
  x.beginPath(); x.moveTo(0, -12); x.lineTo(8, 9); x.lineTo(0, 4); x.lineTo(-8, 9); x.closePath(); x.stroke(); x.fill(); x.restore();
}

// ------------------------------------------------------------------ entrada
const handlers = [];
function on(el, ev, fn, opt) { el.addEventListener(ev, fn, opt); handlers.push([el, ev, fn, opt]); }
function bindInput() {
  const k = G.keys;
  on(window, 'keydown', e => {
    if (G.paused || G.done) return;
    const c = e.code; k[c] = true;
    if (c === 'Space') { jump(); e.preventDefault(); }
    if (c === 'Escape') pause();
    if (c.startsWith('Arrow')) e.preventDefault();
  });
  on(window, 'keyup', e => { k[e.code] = false; });
  const cv = A.renderer.domElement; let drag = null;
  on(cv, 'pointerdown', e => { if (e.target !== cv) return; drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; });
  on(window, 'pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    G.yaw += (e.clientX - drag.x) * 0.006; G.pitch = clamp(G.pitch + (e.clientY - drag.y) * 0.004, 0.12, 1.2);
    drag.x = e.clientX; drag.y = e.clientY; G.lastDrag = performance.now();
  });
  on(window, 'pointerup', e => { if (drag && e.pointerId === drag.id) drag = null; });
  on(cv, 'wheel', e => { G.dist = clamp(G.dist * (e.deltaY > 0 ? 1.1 : 0.9), 4, 30); e.preventDefault(); }, { passive: false });
  const joy = $('#advJoy');
  if (joy) {
    const knob = joy.querySelector('i'); let jid = null;
    const set = e => { const r = joy.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; let dx = (e.clientX - cx) / (r.width / 2), dy = (e.clientY - cy) / (r.height / 2); const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } G.joy.x = dx; G.joy.y = -dy; knob.style.transform = `translate(${dx * 38}px,${dy * 38}px)`; };
    on(joy, 'pointerdown', e => { jid = e.pointerId; joy.setPointerCapture(jid); set(e); e.stopPropagation(); });
    on(joy, 'pointermove', e => { if (e.pointerId === jid) set(e); });
    const endJ = e => { if (e.pointerId !== jid) return; jid = null; G.joy.x = G.joy.y = 0; knob.style.transform = ''; };
    on(joy, 'pointerup', endJ); on(joy, 'pointercancel', endJ);
    const rb = $('#advRun'); on(rb, 'pointerdown', e => { G.run = !G.run; rb.classList.toggle('on', G.run); e.stopPropagation(); });
    on($('#advJump'), 'pointerdown', e => { jump(); e.stopPropagation(); });
  }
}
function unbindInput() { for (const [el, ev, fn, opt] of handlers.splice(0)) el.removeEventListener(ev, fn, opt); }
function jump() { if (G.pz <= 0.001) { G.vz = 5.2; } }

// ------------------------------------------------------------------ laço do jogo
function waterY(x, y) { // nível d'água mais próximo (cena) ou null
  let best = 1e9, z = null;
  for (const P of G.lines) for (let i = 0; i < P.length; i += 2) { const d = (P[i][0] - x) ** 2 + (P[i][1] - y) ** 2; if (d < best) { best = d; z = P[i][2]; } }
  return best < 3.2 * 3.2 && z != null ? (z - A.ZB) * A.EXAG : null;
}
const moving0 = an => an.sp0 !== undefined ? an.sp0 : true;
function nearestOnLines(x, y) {
  let best = 1e9;
  for (const P of G.lines) for (let i = 0; i < P.length; i += 2) { const d = (P[i][0] - x) ** 2 + (P[i][1] - y) ** 2; if (d < best) best = d; }
  return Math.sqrt(best);
}
function progress() {
  const P = G.S.pts; let bi = 0, bd = 1e9;
  for (let i = 0; i < P.length; i++) { const d = (P[i][0] - G.px) ** 2 + (P[i][1] - G.py) ** 2; if (d < bd) { bd = d; bi = i; } }
  let d = 0; for (let i = 1; i <= bi; i++) d += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
  return d / G.len;
}
function update(dt, now) {
  if (!G || G.paused || G.done) { if (G) cameraFollow(0); return; }
  G.time += dt;
  const k = G.keys;
  let ix = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0) + G.joy.x;
  let iy = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0) + G.joy.y;
  const il = Math.hypot(ix, iy); if (il > 1) { ix /= il; iy /= il; }
  const running = G.run || k.ShiftLeft || k.ShiftRight;
  const inWater = nearestOnLines(G.px, G.py) < 2.4;
  const speed = (running ? 7.5 : 4.2) * (inWater && G.pz < 0.1 ? 0.62 : 1);
  if (il > 0.05) {
    const fx = Math.sin(G.yaw), fy = Math.cos(G.yaw), rx = Math.cos(G.yaw), ry = -Math.sin(G.yaw);
    const mx = fx * iy + rx * ix, my = fy * iy + ry * ix;
    const nx = G.px + mx * speed * dt, ny = G.py + my * speed * dt;
    if (A.valid(nx, ny)) { G.px = nx; G.py = ny; }
    else if (A.valid(nx, G.py)) G.px = nx; else if (A.valid(G.px, ny)) G.py = ny;
    const th = Math.atan2(mx, my); let dh = th - G.heading; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    G.heading += dh * Math.min(1, dt * 10);
    G.walk += dt * speed * 1.9;
    // câmera acompanha o personagem quando o jogador não está girando
    if (performance.now() - G.lastDrag > 1500 && iy > 0.2) { let dy = G.heading - G.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); G.yaw += dy * Math.min(1, dt * 1.2); }
  } else G.walk *= 0.9;
  // pulo
  const wasAir = G.pz > 0.05;
  G.vz -= 14 * dt; G.pz = Math.max(0, G.pz + G.vz * dt); if (G.pz === 0) G.vz = Math.max(0, G.vz);
  // ondulações na água: passos dentro do igarapé e queda de um pulo
  if (A.ripple && inWater) {
    G.ripT = (G.ripT || 0) - dt;
    if (wasAir && G.pz === 0) { A.ripple(G.px, G.py, 2.2); G.ripT = 0.25; }
    else if (il > 0.05 && G.pz < 0.05 && G.ripT <= 0) { A.ripple(G.px, G.py, running ? 1.4 : 0.9); G.ripT = running ? 0.22 : 0.34; }
    else if (il <= 0.05 && G.ripT <= -1.6) { A.ripple(G.px, G.py, 0.3); G.ripT = 0; }
  }
  // personagem
  const p = G.player, gy = ground(G.px, G.py);
  p.position.set(G.px, gy + G.pz - (inWater && G.pz < 0.1 ? 0.18 : 0), -G.py);
  p.rotation.y = -G.heading;
  const amp = il > 0.05 ? (running ? 0.9 : 0.6) : 0, sw = Math.sin(G.walk) * amp;
  const L = p.userData.legs, Ar = p.userData.arms;
  L[0].top.rotation.x = sw; L[1].top.rotation.x = -sw;
  L[0].knee.rotation.x = Math.max(0, -Math.sin(G.walk - 0.6)) * amp * 1.3; L[1].knee.rotation.x = Math.max(0, Math.sin(G.walk - 0.6)) * amp * 1.3;
  Ar[0].sh.rotation.x = -sw * 0.75; Ar[1].sh.rotation.x = sw * 0.75 * 0.6;
  Ar[0].el.rotation.x = -0.25 - Math.max(0, sw) * 0.5; Ar[1].el.rotation.x = -0.15;
  p.position.y += Math.abs(Math.sin(G.walk)) * 0.04 * (amp > 0 ? 1 : 0);
  if (G.pz > 0.05) { L[0].knee.rotation.x = L[1].knee.rotation.x = 0.7; }
  p.userData.shadow.position.y = 0.03 - G.pz;
  A.sunFollow(G.px, gy, -G.py);
  p.visible = G.inv <= 0 || Math.floor(now / 90) % 2 === 0;
  if (G.inv > 0) G.inv -= dt;
  // itens
  const t = now / 1000;
  for (const it of G.items) {
    if (!it.alive) continue;
    it.b.userData.ring.rotation.z = t * 1.5; it.b.userData.ring.position.y = 0.25 + Math.sin(t * 3 + it.x) * 0.12;
    const d = Math.hypot(it.x - G.px, it.y - G.py);
    if (d < 2.3 && G.pz < 1.5) collect(it);
  }
  // nascentes
  if (G.free) for (const n of G.nascentes) {
    if (n.found) continue; n.b.userData.ring.rotation.z = -t;
    if (Math.hypot(n.x - G.px, n.y - G.py) < 7) {
      n.found = true; G.found++; n.b.userData.beam.material.opacity = 0.12; n.b.userData.ring.material.color.set('#34d399');
      beep([523, 659, 784, 1047], 0.08); toast(`💧 Nascente descoberta: ${n.igarape} · cota ${fmt(n.z, 1)} m`, 'good', 4); updateHUD();
      if (G.found === G.nascentes.length) finish(true);
    }
  }
  // animais
  let danger = false;
  for (const an of G.animals) {
    const d = Math.hypot(an.x - G.px, an.y - G.py);
    if (an.type === 'jacare') {
      const homeD = Math.hypot(G.px - an.hx, G.py - an.hy);
      let tx = an.hx, ty = an.hy, sp = 0.8;
      if (d < 12 && homeD < 18 && !G.freeze) { tx = G.px; ty = G.py; sp = 3.3; danger = true; }
      if (G.freeze) { tx = an.x; ty = an.y; }
      const dx = tx - an.x, dy = ty - an.y, dl = Math.hypot(dx, dy);
      if (dl > 0.4) {
        const th = Math.atan2(dx, dy); let dh = th - an.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); an.h += dh * Math.min(1, dt * 3);
        const stp = Math.min(dl, sp * dt); an.x += Math.sin(an.h) * stp; an.y += Math.cos(an.h) * stp;
      }
      { const gy2 = ground(an.x, an.y), wy = waterY(an.x, an.y); an.m.position.set(an.x, wy != null ? Math.max(gy2, wy - 0.12) : gy2, -an.y); }
      if (moving0(an) && waterY(an.x, an.y) != null && Math.random() < dt * 2.5) A.ripple && A.ripple(an.x, an.y, 0.8); an.m.rotation.y = -an.h;
      const moving = dl > 0.4;
      if (d < 70) {
        an.ph = (an.ph || 0) + dt * (moving ? sp * 2.6 : 0.8);
        bendGator(an.m, an.ph, moving ? 0.09 + sp * 0.02 : 0.035);
        for (const lg of an.m.userData.legs) lg.hip.rotation.x = moving ? Math.sin(an.ph + (lg.sd > 0 ? 0 : Math.PI)) * 0.5 : 0;
      }
      if (d < 1.9 && G.pz < 0.8 && !G.freeze) hurt(an, 'Mordida de jacaré! ' + an.nome.split(' (')[0] + ' vive nos igarapés — mantenha distância das margens.');
    } else {
      an.ph += dt;
      const r = 1.6, cx = an.hx + Math.sin(an.ph * 0.35) * r, cy = an.hy + Math.cos(an.ph * 0.35) * r;
      an.h = Math.atan2(cx - an.x, cy - an.y); an.x = cx; an.y = cy;
      an.m.position.set(an.x, ground(an.x, an.y) + 0.01, -an.y); an.m.rotation.y = -an.h;
      if (d < 50) poseSnake(an.m, t + an.hx, d < 4 ? 0.6 : 0);
      if (d < 6) danger = true;
      if (d < 1.6 && G.pz < 0.6 && !G.freeze) hurt(an, 'Picada de cobra! Nas trilhas, olhe sempre onde pisa.');
    }
  }
  $('#advVig').classList.toggle('danger', danger && G.inv <= 0);
  // progresso da missão
  if (!G.free) {
    const pr = progress(); $('#advProg').style.width = (pr * 100) + '%';
    $('#advSub').textContent = `${fmt(pr * 100)}% do percurso · próximo lixo a ${nextTrash()} m`;
    G.flag.rotation.y = Math.sin(t * 2) * 0.3;
    if (Math.hypot(G.px - G.end.x, G.py - G.end.y) < 9) finish(true);
  } else $('#advSub').textContent = `Nascentes encontradas: ${G.found} de ${G.nascentes.length} · próximo lixo a ${nextTrash()} m`;
  // HUD, árvores e minimapa em ritmo menor
  G.mapT -= dt; if (G.mapT <= 0) { G.mapT = 0.12; drawMinimap(); updateHUD(); }
  G.placeT -= dt; if (G.placeT <= 0) { G.placeT = 0.6; A.placeTrees(false); placeUndergrowth(); }
  updateAmbience(t); A.streamMat.uniforms.uTime.value = t;
  cameraFollow(dt);
}
function nextTrash() { let b = 1e9; for (const it of G.items) if (it.alive) b = Math.min(b, Math.hypot(it.x - G.px, it.y - G.py)); return b < 1e8 ? fmt(b) : '—'; }
function cameraFollow(dt) {
  const py = ground(G.px, G.py) + G.pz;
  const hd = G.dist * Math.cos(G.pitch), vd = G.dist * Math.sin(G.pitch);
  let cx = G.px - Math.sin(G.yaw) * hd, cy = G.py - Math.cos(G.yaw) * hd, cz = py + 1.6 + vd;
  cz = Math.max(cz, ground(cx, cy) + 1.2);
  const want = new T.Vector3(cx, cz, -cy);
  if (dt === 0 || !G.camInit) { A.camera.position.copy(want); G.camInit = true; } else A.camera.position.lerp(want, Math.min(1, dt * 6));
  A.camera.lookAt(G.px + Math.sin(G.yaw) * 2, py + 1.5, -(G.py + Math.cos(G.yaw) * 2));
}
function collect(it) {
  it.alive = false; G.collected++;
  burst(it.g.position.clone().add(new T.Vector3(0, 0.6, 0)), '#facc15');
  A.scene.remove(it.g);
  beep([660, 990], 0.07);
  const msg = `🗑️ ${it.nome} recolhida (${G.collected}/${G.total})`;
  if (G.collected % 5 === 0) toast(msg + ' · ' + FACTS[(G.collected / 5 - 1) % FACTS.length], 'good', 5); else toast(msg, 'good', 1.6);
  updateHUD();
  if (G.free && G.collected === G.total && G.found === G.nascentes.length) finish(true);
}
function hurt(an, msg) {
  if (G.inv > 0) return;
  G.lives--; G.hits++; G.inv = 2.2;
  const dx = G.px - an.x, dy = G.py - an.y, l = Math.hypot(dx, dy) || 1;
  const nx = G.px + dx / l * 3.5, ny = G.py + dy / l * 3.5; if (A.valid(nx, ny)) { G.px = nx; G.py = ny; }
  G.vz = 4;
  const v = $('#advVig'); v.classList.add('hit'); setTimeout(() => v.classList.remove('hit'), 450);
  beep([180, 120], 0.14, 'sawtooth', 0.1);
  toast('⚠️ ' + msg, 'warn', 3.5); updateHUD();
  if (G.lives <= 0) finish(false);
}
function burst(pos, color) {
  const parts = [];
  for (let i = 0; i < 14; i++) {
    const m = new T.Mesh(new T.SphereGeometry(0.07, 6, 4), new T.MeshBasicMaterial({ color }));
    m.position.copy(pos); A.scene.add(m); parts.push({ m, v: new T.Vector3(rnd(-2, 2), rnd(2, 5), rnd(-2, 2)) });
  }
  let life = 0.8; const t0 = performance.now();
  const step = () => {
    const dt = 0.016; life -= dt;
    for (const p of parts) { p.v.y -= 9 * dt; p.m.position.addScaledVector(p.v, dt); p.m.scale.setScalar(Math.max(0.01, life)); }
    if (life > 0 && performance.now() - t0 < 1500) requestAnimationFrame(step); else parts.forEach(p => { A.scene.remove(p.m); p.m.geometry.dispose(); });
  };
  requestAnimationFrame(step);
}

// ------------------------------------------------------------------ pausa e fim
function pause() {
  if (G.done) return;
  G.paused = true; G.keys = {};
  const ov = overlay(`<div class="adv-box"><div class="adv-k">Pausa</div><div class="adv-t">${G.free ? 'Exploração livre' : esc(G.S.nome)}</div>
    <p class="adv-p">Lixo recolhido: ${G.collected} de ${G.total}${G.free ? ` · Nascentes: ${G.found} de ${G.nascentes.length}` : ''}. Vidas: ${G.lives}.</p>
    <div class="adv-row"><button class="adv-b pri" id="advCont">▶ Continuar</button>${G.free ? '<button class="adv-b sec" id="advEnd">Encerrar e ver resultado</button>' : ''}<button class="adv-b sec" id="advMenu">Escolher outro igarapé</button><button class="adv-b sec" id="advQuit">Sair para o mapa</button></div></div>`);
  $('#advCont').onclick = () => { closeOverlay(); G.paused = false; };
  if ($('#advEnd')) $('#advEnd').onclick = () => { closeOverlay(); G.paused = false; finish(true); };
  $('#advMenu').onclick = () => { const id = G.id; cleanup(); showMenu(id); };
  $('#advQuit').onclick = () => { cleanup(); closeOverlay(); };
}
function finish(win) {
  if (G.done) return; G.done = true; G.keys = {};
  const pct = G.total ? G.collected / G.total : 1;
  const stars = win ? (pct >= 0.3 ? 1 : 0) + (pct >= 0.8 ? 1 : 0) + (G.hits === 0 && pct >= 0.3 ? 1 : 0) : 0;
  const s = Math.floor(G.time), tempo = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  if (win) { beep([523, 659, 784, 1047, 1319], 0.11); const key = 'ufam3d_adv_' + (G.free ? 'free' : G.id), old = store.get(key); if (!old || stars > old.stars || (stars === old.stars && G.collected > old.lixo)) store.set(key, { stars, lixo: G.collected, tempo }); }
  else beep([300, 220, 160], 0.18, 'sawtooth', 0.1);
  const story = !G.free && G.S.historia ? `<div class="adv-story"><b>${G.S.historia_titulo || 'De onde vem o nome'}</b><br>${esc(G.S.historia)}</div>` : '';
  setTimeout(() => {
    const ov = overlay(`<div class="adv-box">
      <div class="adv-k">${win ? 'Missão concluída' : 'Fim de jogo'}</div>
      <div class="adv-t">${win ? (G.free ? 'Exploração encerrada!' : `Você chegou à foz do ${esc(G.S.nome)}!`) : 'Os bichos venceram desta vez'}</div>
      ${win ? `<div class="adv-stars">${[0, 1, 2].map(i => `<span class="${i < stars ? '' : 'off'}">★</span>`).join('')}</div>` : '<p class="adv-p">Você perdeu as três vidas. Jacarés e cobras fazem parte da fauna dos igarapés: observe de longe e siga em frente.</p>'}
      <div class="adv-res">
        <div><b>${G.collected} / ${G.total}</b><span>lixos recolhidos</span></div>
        ${G.free ? `<div><b>${G.found} / ${G.nascentes.length}</b><span>nascentes descobertas</span></div>` : `<div><b>${fmt(G.S.comprimento_mde)} m</b><span>de igarapé percorrido</span></div>`}
        <div><b>${tempo}</b><span>tempo</span></div><div><b>${G.hits}</b><span>encontros com animais</span></div>
      </div>
      ${win ? story : ''}
      <div class="adv-row"><button class="adv-b pri" id="advAgain">↻ Jogar de novo</button><button class="adv-b sec" id="advMenu">Outro igarapé</button><button class="adv-b sec" id="advQuit">Voltar ao mapa</button></div>
    </div>`);
    const id = G.id;
    $('#advAgain').onclick = () => { cleanup(); start(id); };
    $('#advMenu').onclick = () => { cleanup(); showMenu(id); };
    $('#advQuit').onclick = () => { cleanup(); closeOverlay(); };
  }, win ? 600 : 900);
}
function cleanup() {
  if (!G) return;
  unbindInput();
  for (const o of G.objs) { A.scene.remove(o); o.traverse(c => { if (c.geometry) c.geometry.dispose(); }); }
  const h = $('#advHud'); if (h) h.remove();
  A.setADV(null);
  A.labelsEl.style.display = '';
  for (const sel of ['#side', '#brand', '#compass', '#hint', '#card']) { const e = $(sel); if (e) e.style.visibility = ''; }
  const sv = G.saved;
  A.camera.near = 1.5; A.camera.updateProjectionMatrix();
  A.setFog(sv.fog[0], sv.fog[1], sv.fog[2]);
  A.exit();
  if (sv.exag !== A.EXAG) A.setExag(sv.exag);
  A.camera.position.copy(sv.cam); A.controls.target.copy(sv.tgt);
  A.controls.enabled = true; A.controls.update(); A.placeTrees(true);
  G = null;
}
// usado só para inspecionar os modelos isoladamente
export function _models(THREE) { T = THREE; return { makeGator, makeSnake, makePlayer, poseSnake, bendGator }; }
