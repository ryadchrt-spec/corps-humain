/* Moteur 3D : une seule géométrie pour tout le corps. L'état de chaque pièce (visible, transparente,
   teinte, gonflement, extraite) vit dans une petite texture lue par le vertex shader. */
let TW = 1024; const NLES = 14;
const G = { parts: [], byBase: new Map(), t: 0, ready: false };
const lerp = (a, b, k) => a + (b - a) * k, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), sst = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const lin = h => new THREE.Color(h);
const reduit = matchMedia('(prefers-reduced-motion:reduce)').matches;

/* ---- matières : [couleur, type] ---- */
const MAT = { os: ['#d8c69b', 0], dt: ['#efe6cf', 17], mu: ['#873028', 1], te: ['#d8c8ab', 2], ct: ['#a7ada0', 12], ar: ['#a3302a', 3], ve: ['#37568f', 4], np: ['#e2c565', 11], ne: ['#d69a8a', 9], co: ['#84302a', 13], re: ['#d98a86', 5], di: ['#cf8d78', 7], ur: ['#7d2f26', 8], ge: ['#c9968a', 14], en: ['#b5674f', 14], se: ['#efe9e0', 15], pe: ['#a8755a', 16], po: ['#24150e', 20], sh: ['#2c3b42', 21], li: ['#cfd3cb', 2], ly: ['#8aa95c', 14], sg: ['#a05040', 6] };
const MATV = [[/artery of (left|right) lung|^pulmonary (artery|trunk)|bifurcation of pulmonary/, '#4a5fa8', 4], [/vein of (left|right) lung|pulmonary vein/, '#b3302a', 3], [/^portal|splenic vein|mesenteric vein|colic vein|gastro-omental|sigmoid veins|jejunal and|left gastric vein|rectal vein|appendicular vein/, '#5a4a94', 4], [/meniscus|labrum|disc /, '#dfe4e2', 12], [/fat pad/, '#dcb45a', 14], [/membrane/, '#c9cdbf', 2], [/segment I$/, '#8c6bb0', 6], [/segment II$/, '#3f8fb0', 6], [/segment III$/, '#4fae8c', 6], [/segment IV$/, '#c9a13b', 6], [/segment V$/, '#c96f3b', 6], [/segment VI$/, '#b84a5e', 6], [/segment VII$/, '#7d58a8', 6], [/segment VIII$/, '#4f78c4', 6]];
const MATB = [[/^liver$/, '#6b2a20', 6], [/^gallbladder$/, '#4a7d28', 18], [/^spleen$/, '#561737', 8], [/^pancreas$/, '#dfa85a', 14], [/^stomach$/, '#d3826f', 7], [/^esophagus$/, '#bf6a60', 7], [/^colon$/, '#c9855f', 7], [/^appendix$/, '#cc8a78', 7], [/taenia/, '#dcb49d', 7], [/^rectum$/, '#b8705f', 7], [/duodenum/, '#d58a62', 7], [/jejunum/, '#dc8270', 7], [/ileum/, '#cf7167', 7],
  [/falx|tentorium/, '#d9cdb8', 12], [/(parotid|submandibular|sublingual) gland/, '#d9a888', 14], [/bile duct/, '#5f8a35', 18], [/pharynx|palate/, '#c2706a', 7], [/epiglottis/, '#d8cdb0', 12], [/renal pelvis/, '#d9b27c', 7], [/gingiva|labial/, '#c0665e', 7], [/trachea/, '#d9cdc0', 12], [/bronchus/, '#d8b9ae', 12], [/^bronchus/, '#d8b9ae', 12], [/thyroid gland/, '#a12a22', 14], [/parathyroid/, '#c99a4a', 14], [/adrenal/, '#e2a433', 14], [/thymus/, '#cf9c8c', 14], [/pituitary|pineal/, '#c98a77', 14], [/ureter|urethra|urinary bladder/, '#dc9d80', 7], [/testis/, '#dcc3b4', 14],
  [/white matter|corpus callosum|fornix|commissure|capsule|optic|septum|stria|peduncle|spinal cord|medulla|pons|midbrain|brachium|lamina/, '#e6d6bf', 10], [/ventricle$|aqueduct|foramen|central canal/, '#7fb3c4', 19], [/choroid/, '#a8434a', 14], [/substantia nigra/, '#2b1a17', 10], [/cerebellum/, '#cc8576', 9], [/hippocampus/, '#cf8f86', 9], [/caudate|putamen|pallidus|thalamus|amygdala|habenula|mammill|geniculate|collicul/, '#b77c78', 9],
  [/valve/, '#e6cdb8', 2], [/papillary/, '#93392e', 13], [/^ear$/, '#a67058', 16], [/pulmonary artery/, '#4a5fa8', 4], [/pulmonary vein/, '#b3302a', 3]];
/* mouvement : 1 cœur, 2 poumon, 3 diaphragme, 4 suit le diaphragme, 5 cage thoracique, 6 intestin, 7 pouls */
const MOV = [[/coronary artery$|cardiac vein|coronary sinus|veins of ventricle|valve|papillary|wall of heart/, 1], [/lobe of lung|bronchus|(artery|vein) of (left|right) lung|pulmonary (artery|vein)$/, 2], [/^diaphragm$/, 3], [/^(liver|gallbladder|stomach|spleen|kidney|adrenal gland|portal vein|hepatic veins|pancreas|pancreatic duct|renal artery|renal vein|splenic artery|splenic vein|common hepatic artery)$|renal (artery|vein|pelvis)|intrarenal|suprarenal|hepatic|portal|gastric artery|gastric vein|gastro|coeliac|pancreaticoduodenal|liver segment|bile duct|cystic/, 4], [/^(rib|costal|costal cartilage|manubrium|body of sternum|xiphoid process|skin|clavicle)$|pectoralis|serratus anterior|intercostal|transversus thoracis|external oblique|rectus abdominis|linea alba|thymus|musculophrenic|internal thoracic|superior epigastric/, 5], [/jejunum|ileum|^colon$|taenia|duodenum/, 6]];

/* ---------- chargement ---------- */
function decode(r) {
  const b = Uint8Array.from(atob(r.P), c => c.charCodeAt(0)), d = Uint8Array.from(atob(r.I), c => c.charCodeAt(0));
  const P = new Float32Array(r.n * 3), I = new Uint32Array(r.m); let k = 0, l = [0, 0, 0];
  const v = a => { let x = 0, s = 0, c; do { c = a[k++]; x |= (c & 127) << s; s += 7 } while (c & 128); return x };
  for (let i = 0; i < r.n; i++) for (let j = 0; j < 3; j++) { const z = v(b); l[j] += z & 1 ? -(z + 1) / 2 : z / 2; P[i * 3 + j] = (r.o[j] + l[j] * r.q) / 100 }
  k = 0; let hw = 0; for (let i = 0; i < r.m; i++) { const x = hw - v(d); I[i] = x; if (x === hw) hw++ }
  const lod = (t, n) => { if (!t) return null; const e = Uint8Array.from(atob(t), c => c.charCodeAt(0)), o = new Uint32Array(n); k = 0; let q = 0; for (let i = 0; i < n; i++) { const z = v(e); q += z & 1 ? -(z + 1) / 2 : z / 2; o[i] = q } return o };
  return { P, I, L1: lod(r.J, r.m1), L2: lod(r.K, r.m2) };
}
/* Vaisseau ou nerf : ligne centrale + rayon -> tube lisse, avec ses trois niveaux de détail */
function decodeTube(r) {
  const b = Uint8Array.from(atob(r.T), c => c.charCodeAt(0)); let k = 0; const v = () => { let x = 0, s = 0, c; do { c = b[k++]; x |= (c & 127) << s; s += 7 } while (c & 128); return x }, z = () => { const q = v(); return q & 1 ? -(q + 1) / 2 : q / 2 };
  const P = [], I = [], A = [], B = [], nl = v(), l = [0, 0, 0, 0]; r.tubes = [];
  for (let q = 0; q < nl; q++) {
    const n = v(), L = []; for (let i = 0; i < n; i++) { for (let j = 0; j < 4; j++) l[j] += z(); L.push([l[0] / 2000, l[1] / 2000, l[2] / 2000, l[3] / 2000]) } r.tubes.push(L);
    // courbe d'Hermite, plus de points dans les virages
    const C = [], S = (a, c) => [c[0] - a[0], c[1] - a[1], c[2] - a[2], c[3] - a[3]], H = a => Math.hypot(a[0], a[1], a[2]) || 1e-6;
    const T = L.map((p, i) => { const a = L[Math.max(0, i - 1)], c = L[Math.min(n - 1, i + 1)], d1 = H(S(a, p)), d2 = H(S(p, c)); if (!i || i === n - 1) { const s = S(a, c), h = H(s); return s.map(x => x / h) } return p.map((x, j) => ((x - a[j]) / d1 * d2 + (c[j] - x) / d2 * d1) / (d1 + d2)) });
    for (let i = 0; i < n - 1; i++) { const p = L[i], c = L[i + 1], d = H(S(p, c)), t0 = T[i], t1 = T[i + 1]; const cs = (t0[0] * t1[0] + t0[1] * t1[1] + t0[2] * t1[2]) / (H(t0) * H(t1)), m = Math.max(1, Math.min(5, Math.ceil(Math.acos(clamp(cs, -1, 1)) / .30))); for (let j = 0; j < m; j++) { const t = j / m, t2 = t * t, t3 = t2 * t, a = 2 * t3 - 3 * t2 + 1, e = t3 - 2 * t2 + t, f = 3 * t2 - 2 * t3, g = t3 - t2; C.push([0, 1, 2, 3].map(w => w === 3 ? lerp(p[3], c[3], t) : a * p[w] + e * d * t0[w] + f * c[w] + g * d * t1[w])) } } C.push(L[n - 1]);
    let rm = 0; for (const p of C) rm = Math.max(rm, p[3]); const sg = rm < .007 ? 6 : rm < .016 ? 8 : rm < .045 ? 12 : 20, N = C.length, v0 = P.length / 3; let nn = null;
    for (let i = 0; i < N; i++) {
      const a = C[Math.max(0, i - 1)], c = C[Math.min(N - 1, i + 1)], h = H(S(a, c)), t = [(c[0] - a[0]) / h, (c[1] - a[1]) / h, (c[2] - a[2]) / h]; if (!nn) nn = Math.abs(t[1]) > .85 ? [1, 0, 0] : [0, 1, 0]; let d = nn[0] * t[0] + nn[1] * t[1] + nn[2] * t[2]; nn = [nn[0] - d * t[0], nn[1] - d * t[1], nn[2] - d * t[2]]; d = H(nn); nn = [nn[0] / d, nn[1] / d, nn[2] / d]; const bi = [t[1] * nn[2] - t[2] * nn[1], t[2] * nn[0] - t[0] * nn[2], t[0] * nn[1] - t[1] * nn[0]], p = C[i], ra = p[3];
      for (let s = 0; s < sg; s++) { const w = s / sg * 6.283185, x = Math.cos(w) * ra, y = Math.sin(w) * ra; P.push(p[0] + nn[0] * x + bi[0] * y, p[1] + nn[1] * x + bi[1] * y, p[2] + nn[2] * x + bi[2] * y) }
    }
    const e0 = P.length / 3; P.push(...C[0].slice(0, 3), ...C[N - 1].slice(0, 3)); const peau = (O, di, ds) => { let u = 0; for (let i = 0; i < N - 1; i = u) { u = Math.min(N - 1, i + di); for (let s = 0; s < sg; s += ds) { const s2 = (s + ds) % sg, a = v0 + i * sg + s, b2 = v0 + i * sg + s2, c = v0 + u * sg + s, d = v0 + u * sg + s2; O.push(a, b2, c, b2, d, c) } } for (let s = 0; s < sg; s += ds) { const s2 = (s + ds) % sg; O.push(e0, v0 + s2, v0 + s, e0 + 1, v0 + (N - 1) * sg + s, v0 + (N - 1) * sg + s2) } };
    peau(I, 1, 1); peau(A, 2, sg === 12 || sg === 8 || sg === 20 ? 2 : sg === 6 ? 2 : 1); peau(B, 5, sg === 20 ? 5 : sg / (sg === 8 ? 4 : 3));
  }
  r.n = P.length / 3; r.m = I.length; r.m1 = A.length; r.m2 = B.length; r.o = 0; return { P: new Float32Array(P), I: new Uint32Array(I), L1: new Uint32Array(A), L2: new Uint32Array(B) };
}
async function charger(progres) {
  const lire = async (u, tot, w0, w1) => { const r = await fetch(u); if (!r.ok) throw Error(u + ' ' + r.status); if (!r.body) return r.json(); const R = r.body.getReader(), c = []; let n = 0; for (;;) { const { done, value } = await R.read(); if (done) break; c.push(value); n += value.length; progres(lerp(w0, w1, Math.min(1, n / tot))) } return JSON.parse(await new Blob(c).text()) };
  const D = window.DONNEES; const [recs, flux] = D ? [JSON.parse(D.corps.textContent), JSON.parse(D.flux.textContent)] : await Promise.all([lire('corps.json?v=2', 13.07e6, 0, .55), fetch('flux.json?v=2').then(r => r.json())]);
  G.flux = flux.t; G.sangBrut = flux; TW = Math.max(1024, Math.ceil(recs.length / 256) * 256); for (const r of recs) if (r.T) r.geo = decodeTube(r);
  let nv = 0, ni = 0; for (const r of recs) { r.v0 = nv; r.i0 = ni; nv += r.n; ni += r.m + (r.m1 || 0) + (r.m2 || 0) }
  const pos = new Float32Array(nv * 3), nrm = new Int8Array(nv * 4), pid = new Uint16Array(nv), idx = new Uint32Array(ni);
  let t0 = performance.now();
  for (let k = 0; k < recs.length; k++) {
    const r = recs[k], { P, I, L1, L2 } = r.geo || decode(r), N = new Float32Array(r.n * 3); r.geo = null; pos.set(P, r.v0 * 3);
    let area = 0;
    for (let i = 0; i < I.length; i += 3) {
      const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; area += Math.hypot(x, y, z) / 2;
      for (const q of [a, b, c]) { N[q] += x; N[q + 1] += y; N[q + 2] += z }
      idx[r.i0 + i] = I[i] + r.v0; idx[r.i0 + i + 1] = I[i + 1] + r.v0; idx[r.i0 + i + 2] = I[i + 2] + r.v0;
    }
    r.lo = [[r.i0, r.m]]; { let q = r.i0 + r.m; for (const L of [L1, L2]) if (L) { for (let i = 0; i < L.length; i++) idx[q + i] = L[i] + r.v0; r.lo.push([q, L.length]); q += L.length } }
    for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l }
    // creux et bosses : assombrit les sillons
    const cv = new Float32Array(r.n), cn = new Uint8Array(r.n);
    for (let i = 0; i < I.length; i += 3) for (let j = 0; j < 3; j++) { const a = I[i + j] * 3, b = I[i + (j + 1) % 3] * 3, dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2], l = Math.hypot(dx, dy, dz) || 1, d = (dx * N[a] + dy * N[a + 1] + dz * N[a + 2]) / l; cv[a / 3] += d; cn[a / 3]++ }
    const bx = [1e9, 1e9, 1e9], by = [-1e9, -1e9, -1e9], c = [0, 0, 0];
    for (let i = 0; i < r.n; i++) { const o = (r.v0 + i) * 4; nrm[o] = N[i * 3] * 127; nrm[o + 1] = N[i * 3 + 1] * 127; nrm[o + 2] = N[i * 3 + 2] * 127; nrm[o + 3] = clamp(cv[i] / (cn[i] || 1) * 1.6, -1, 1) * 127; pid[r.v0 + i] = k; for (let j = 0; j < 3; j++) { const x = P[i * 3 + j]; c[j] += x / r.n; if (x < bx[j]) bx[j] = x; if (x > by[j]) by[j] = x } }
    // axe principal (sens des fibres)
    let C = [0, 0, 0, 0, 0, 0]; for (let i = 0; i < r.n; i++) { const x = P[i * 3] - c[0], y = P[i * 3 + 1] - c[1], z = P[i * 3 + 2] - c[2]; C[0] += x * x; C[1] += x * y; C[2] += x * z; C[3] += y * y; C[4] += y * z; C[5] += z * z }
    let ax = [.3, 1, .2]; for (let j = 0; j < 18; j++) { const [x, y, z] = ax; ax = [C[0] * x + C[1] * y + C[2] * z, C[1] * x + C[3] * y + C[4] * z, C[2] * x + C[4] * y + C[5] * z]; const l = Math.hypot(...ax) || 1; ax = ax.map(q => q / l) }
    let hl = 0, sr = 0; for (let i = 0; i < r.n; i++) { const x = P[i * 3] - c[0], y = P[i * 3 + 1] - c[1], z = P[i * 3 + 2] - c[2], t = x * ax[0] + y * ax[1] + z * ax[2]; hl = Math.max(hl, Math.abs(t)); sr += Math.max(0, x * x + y * y + z * z - t * t) } sr = Math.sqrt(sr / r.n);
    const p = { ...r, P: 0, I: 0, J: 0, K: 0, k, c, bx, by, ax, hl, el: hl / (sr || 1), area }; delete p.P; delete p.I; delete p.T; delete p.geo; if (p.tubes) { const Lg = t => { let l = 0; for (let i = 1; i < t.length; i++) l += Math.hypot(t[i][0] - t[i - 1][0], t[i][1] - t[i - 1][1], t[i][2] - t[i - 1][2]); return l }; const l = p.tubes.map(Lg), m = l.indexOf(Math.max(...l)), rr = p.tubes[m].map(q => q[3]).sort((a, b) => a - b); p.dm = rr[rr.length >> 1] * 200; p.lg = l.reduce((a, b) => a + b, 0) * 10; p.nt = l.length; p.tb = p.tubes[m]; delete p.tubes } (G.byId ||= new Map()).set(p.i, p);
    p.sy = r.y === 'te' ? 'mu' : r.y === 'dt' ? 'os' : r.y === 'po' || r.y === 'sh' || r.b === 'ear' ? 'pe' : r.y; p.rad = Math.hypot(by[0] - bx[0], by[1] - bx[1], by[2] - bx[2]) / 2; p.mid = [(bx[0] + by[0]) / 2, (bx[1] + by[1]) / 2, (bx[2] + by[2]) / 2]; p.are = p.lo.map(l => Math.sqrt(area / (l[1] / 3) * 2.3)); p.ord = p.sy === 'pe' ? 0 : p.sy === 'mu' ? r.l || 1 : p.sy === 'os' || p.sy === 'ct' ? 4 : 5; if (r.b === 'optic nerve') p.sy = 'ne';
    G.parts.push(p); if (!G.byBase.has(r.b)) G.byBase.set(r.b, []); G.byBase.get(r.b).push(p);
    if (performance.now() - t0 > 40) { progres(.55 + .45 * k / recs.length); await new Promise(r => setTimeout(r)); t0 = performance.now() }
  }
  const mur = G.byBase.get('wall of heart')[0], co = []; for (const p of G.parts) if (/coronary artery$|cardiac vein|coronary sinus/.test(p.b)) for (let i = p.v0; i < p.v0 + p.n; i += 3) co.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
  for (let i = mur.v0; i < mur.v0 + mur.n; i++) { let m = 9; for (let j = 0; j < co.length; j += 3) { const d = (co[j] - pos[i * 3]) ** 2 + (co[j + 1] - pos[i * 3 + 1]) ** 2 + (co[j + 2] - pos[i * 3 + 2]) ** 2; if (d < m) m = d } const dh = nrm[i * 4] * (pos[i * 3] - .2) + nrm[i * 4 + 1] * (pos[i * 3 + 1] - 12.35) + nrm[i * 4 + 2] * (pos[i * 3 + 2] - 1.2); if (dh < 4) m = 9; nrm[i * 4 + 3] = clamp(1 - Math.sqrt(m) / .2) * 127 }
  Object.assign(G, { pos, nrm, pid, idx }); G.tot = G.parts.reduce((a, p) => { a[0] += p.lo[0][1]; a[1] += (p.lo[1] || p.lo[0])[1]; return a }, [0, 0]);
}
const find = (b, s) => { const l = G.byBase.get(b) || []; return (s && l.find(p => p.s === s)) || l[0] };

/* ---------- shaders ---------- */
const NOISE = `
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float ns(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
const NTEX = `
uniform highp sampler3D tN;
float ns(vec3 x){return texture(tN,x*.0625,-.8).r;}float fb(vec3 p){return texture(tN,p*.0625,-.8).g;}
vec2 wor(vec3 p){return vec2(0.,texture(tN,p*.125,-.8).b);}`;
function bruit3D() {
  const n = 64, L = new Float32Array(4096), d = new Uint8Array(n * n * n * 4); let sd = 7; const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 4096; i++) L[i] = rn();
  const va = (x, y, z) => { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let a = x - X, b = y - Y, c = z - Z; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); c = c * c * (3 - 2 * c); const g = (i, j, k) => L[((X + i) & 15) | ((Y + j) & 15) << 4 | ((Z + k) & 15) << 8]; return lerp(lerp(lerp(g(0, 0, 0), g(1, 0, 0), a), lerp(g(0, 1, 0), g(1, 1, 0), a), b), lerp(lerp(g(0, 0, 1), g(1, 0, 1), a), lerp(g(0, 1, 1), g(1, 1, 1), a), b), c) };
  const C = Array.from({ length: 512 }, () => [rn(), rn(), rn()]);
  for (let z = 0, o = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, o += 4) {
    const X = x / 4, Y = y / 4, Z = z / 4, a = va(X, Y, Z); d[o] = a * 255; d[o + 1] = (a * .55 + va(X * 2 + 3, Y * 2 + 3, Z * 2 + 3) * .28 + va(X * 4 + 7, Y * 4 + 7, Z * 4 + 7) * .17) * 255;
    const u = x / 8, v = y / 8, w = z / 8, iu = u | 0, iv = v | 0, iw = w | 0; let f1 = 9, f2 = 9; for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const c = C[((iu + i) & 7) | ((iv + j) & 7) << 3 | ((iw + k) & 7) << 6], e = Math.hypot(iu + i + c[0] - u, iv + j + c[1] - v, iw + k + c[2] - w); if (e < f1) { f2 = f1; f1 = e } else if (e < f2) f2 = e } d[o + 2] = Math.min(1, f2 - f1) * 255; d[o + 3] = 255
  }
  const t = new THREE.Data3DTexture(d, n, n, n); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
const EXT = `
uniform vec3 uSC,uSO;uniform float uAng,uSS;
vec3 ry(vec3 v){float c=cos(uAng),s=sin(uAng);return vec3(c*v.x+s*v.z,v.y,-s*v.x+c*v.z);}`;
const VS = `precision highp float;precision highp int;precision highp sampler2D;
uniform mat4 modelViewMatrix,projectionMatrix;uniform sampler2D tS,tD;uniform float uT,uBV,uBA,uPump,uBr,uEx,uPh,uTrem,uAsc;
in vec3 position;in vec4 nrm;in float pid;
out vec3 vP,vN,vV;out float vCav;flat out int vId;flat out vec4 vD0,vD1,vD2,vS0,vS1,vS2;
${EXT}${NOISE}
vec4 S(int i,int r){return texelFetch(tS,ivec2(i,r),0);}vec4 D(int i,int r){return texelFetch(tD,ivec2(i,r),0);}
void main(){int id=int(pid+.5);vec4 d0=D(id,0);
if((PASS==1&&d0.y<.004)||(PASS!=1&&d0.x<.01)){gl_Position=vec4(0.,0.,9.,1.);return;}
vec4 d1=D(id,1),d2=D(id,2),d3=D(id,3),s0=S(id,0),s1=S(id,1),s2=S(id,2),s3=S(id,3);
vec3 p=position,n=normalize(nrm.xyz);float mo=s3.w;vP=p;
p+=n*d2.x;if(d2.y>.001)p+=n*d2.y*(ns(p*7.5)*1.5-.55);p+=d3.xyz*(d3.w>.5?1.:1.);
if(uAsc>0.&&(mo==5.||s0.w==1.)){float w=exp(-pow((p.y-10.1)/.95,2.))*smoothstep(.4,1.5,p.z);p.z+=uAsc*w*.75;p.x*=1.+uAsc*w*.22;}
if(mo==1.){vec3 c=vec3(.16,12.42,1.2),q=p-c;float v=smoothstep(12.62,12.15,p.y);float k=uBV*v*.15*uPump+uBA*(1.-v)*.08;q*=1.-k;vec3 a=normalize(vec3(.5,-.55,.4));float t=uBV*v*.16*uPump;q=q*cos(t)+cross(a,q)*sin(t)+a*dot(a,q)*(1.-cos(t));p=c+q;}
else if(mo==2.){vec3 c=vec3(p.x>0.?.35:-.3,12.9,.8);p=c+(p-c)*(1.+vec3(.05,.035,.06)*uBr);}
else if(mo==3.)p.y-=uBr*.14*smoothstep(10.8,11.9,p.y);
else if(mo==4.)p.y-=uBr*.075*smoothstep(10.1,11.4,p.y);
else if(mo==5.){float w=smoothstep(10.2,11.7,p.y)*(1.-smoothstep(13.3,14.,p.y))*(1.-smoothstep(1.5,1.9,abs(p.x)));p.z+=uBr*.06*w*smoothstep(.5,1.5,p.z);p.x*=1.+.016*uBr*w;}
else if(mo==6.)p+=n*.028*sin(p.x*6.+p.y*5.+p.z*3.-uT*1.7);
if(s0.w==3.&&mo!=1.){float ph=fract(uPh-distance(p,vec3(.2,12.6,1.2))*.022-.36);p+=n*.014*exp(-ph*5.)*smoothstep(0.,.06,ph);}
if(uTrem>0.){float w=smoothstep(10.6,8.2,p.y)*step(1.75,abs(p.x));p.x+=w*uTrem*.05*sin(uT*31.+p.x);p.z+=w*uTrem*.07*sin(uT*31.);}
p+=s3.xyz*uEx;
if(d0.w>.0005){vec3 q=ry((p-uSC)*uSS)+uSC+uSO;p=mix(p,q,d0.w);n=normalize(mix(n,ry(n),d0.w));}
vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;vV=-mv.xyz;vN=mat3(modelViewMatrix)*n;vCav=nrm.w;vId=id;vD0=d0;vD1=d1;vD2=d2;vS0=s0;vS1=s1;vS2=s2;}`;
const FS = `precision highp float;precision highp int;
uniform float uT,uCutE,uHalf,uRev[20];uniform vec4 uClip,uFen;uniform int uNL,uHS;uniform vec4 uL[${NLES}],uLC[${NLES}];uniform vec3 uSC;uniform vec3 uCutN;
in vec3 vP,vN,vV;in float vCav;flat in int vId;flat in vec4 vD0,vD1,vD2,vS0,vS1,vS2;out vec4 o;
${NTEX}
float ridge(vec3 p){return 1.-abs(2.*ns(p)-1.);}
vec3 tone(vec3 x){x*=1.02;float l=dot(x,vec3(.3,.55,.15));x=max(vec3(0.),mix(vec3(l),x,.93));x=(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14);return pow(clamp(x,0.,1.),vec3(1./2.2));}
void main(){
int sy=int(vS2.w+.5);float rev=99.;
#ifdef DISC
rev=uRev[sy];if(vP.y>rev)discard;
if(uHalf>-9.&&sy==uHS&&vP.x<uHalf)discard;
if(vD0.w<.5&&dot(vP,uClip.xyz)>uClip.w)discard;
#if PASS!=1
if(uFen.w>0.&&distance(vP,uFen.xyz)>uFen.w)discard;
#endif
if(vD0.w>=.5&&uCutE>-8.&&dot(vP-uSC,uCutN)>uCutE)discard;
#endif
vec3 V=normalize(vV),N=normalize(vN);float NV=dot(N,V);
#if PASS==1
{float f=1.-abs(NV);vec3 c=sy==0||sy==2?vec3(.10,.33,.52):pow(vS0.rgb,vec3(.55))*.82;c=mix(c,pow(vD1.rgb,vec3(.5)),min(1.,vD1.a*1.3));float a=clamp((pow(f,2.3)*.72+.035)*vD0.y,0.,.85);if(sy==0)a*=.72;o=vec4(c*a,a);}
#else
#ifdef DISC
if(vD0.x<.99){float g=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));if(g>vD0.x)discard;}
#endif
#if PASS==2
o=vec4(float(vId%256)/255.,float(vId/256)/255.,1.,1.);
#else
bool back=false;
#ifdef DISC
back=!gl_FrontFacing;
#endif
if(NV<0.){N=-N;NV=-NV;}
int m=int(vS0.w+.5);vec3 a=vS0.rgb,q=vP-vS2.xyz;float gl=26.,wet=.35,sss=.5;float cav=vCav;float hg=0.;
float n1=ns(vP*5.),n2=ns(vP*21.);
if(m==1||m==2){float t=dot(q,vS1.xyz);vec3 r=q-vS1.xyz*t;float f=ns(r*44.+vS1.xyz*t*2.6),g2=ns(r*120.+vS1.xyz*t*6.);
 if(m==1){a*=.50+.62*f+.24*g2;a=mix(a,a*vec3(1.12,.82,.76),n1*.5);hg=(f*.7+g2*.3)*.014;float te=smoothstep(.70,.96,abs(t)/vS1.w)*vD2.w;a=mix(a,vec3(.62,.50,.36)*(.75+.4*f),te*.85);a=mix(a,vec3(.55,.36,.27),smoothstep(.70,.98,g2)*.10);gl=22.;wet=.24;}
 else{a*=.70+.4*f;hg=f*.008;gl=40.;wet=.4;sss=.3;}}
else if(m==0){float bq=ns(vP*60.);hg=n2*.012+n1*.01+bq*.003;a*=.74+.22*n1+.16*n2+.10*bq;a=mix(a,vec3(.48,.27,.17),smoothstep(.1,-.6,cav)*.35);gl=14.;wet=.10;sss=.2;}
else if(m==17){gl=70.;wet=.55;sss=.15;}
else if(m==5){vec2 w=wor(vP*12.);float e=smoothstep(.17,.02,w.y);float b=fb(vP*3.1),c=fb(vP*11.);a*=.66+.40*b+.26*c;a=mix(a,vec3(.36,.10,.13),smoothstep(.48,.74,b)*.34);a=mix(a,vec3(.16,.05,.08),e*(.07+.26*smoothstep(.42,.75,ns(vP*4.+3.))));a=mix(a,vec3(.09,.05,.07),smoothstep(.68,.86,ns(vP*19.))*.30);float v=ridge(vP*6.+b);a=mix(a,vec3(.45,.04,.05),smoothstep(.89,1.,v)*.24);hg=-e*.0015+c*.009;wet=.50;gl=46.;}
else if(m==6){float b=fb(vP*5.),c=fb(vP*17.);vec2 w=wor(vP*26.);a*=.56+.46*b+.26*c;a=mix(a,a*vec3(1.42,1.05,.80),smoothstep(.5,.78,b)*.40);a*=1.-.07*smoothstep(.22,.0,w.y);float v=ridge(vP*3.2+b*1.4);a=mix(a,a*vec3(.62,.50,.55),smoothstep(.90,1.,v)*.30);hg=c*.0045;wet=.62;gl=64.;}
else if(m==7){float b=fb(vP*4.),c=fb(vP*15.);a*=.58+.44*b+.26*c;a=mix(a,a*vec3(1.12,.72,.66),smoothstep(.45,.72,ns(vP*3.+2.))*.5);float v=ridge(vP*7.+b*1.6),v2=ridge(vP*17.+b*2.);a=mix(a,vec3(.47,.07,.06),smoothstep(.88,1.,v)*.42);a=mix(a,vec3(.52,.11,.09),smoothstep(.86,1.,v2)*.24);a=mix(a,vec3(.82,.56,.26),smoothstep(.62,.80,ns(vP*4.+7.))*.26);hg=c*.010;wet=.60;gl=60.;}
else if(m==8){float b=fb(vP*6.),c=fb(vP*22.);a*=.52+.50*b+.30*c;float v=ridge(vP*vec3(11.,9.,11.)+b*1.4);a=mix(a,vec3(.30,.04,.04),smoothstep(.88,1.,v)*.30);hg=c*.008;wet=.66;gl=70.;}
else if(m==9){float b=fb(vP*4.),c=fb(vP*18.);a*=.66+.36*b+.18*c;float v=ridge(vP*vec3(13.,11.,13.)+n1*2.2),v2=ridge(vP*30.+n1*3.);a=mix(a,vec3(.42,.055,.06),smoothstep(.89,1.,v)*.46);a=mix(a,vec3(.52,.13,.12),smoothstep(.86,1.,v2)*.24);a=mix(a,vec3(.33,.045,.05),smoothstep(.16,-.42,cav)*.82);hg=c*.006;wet=.60;gl=60.;}
else if(m==10){a*=.9+.14*n2;wet=.3;gl=36.;}
else if(m==3||m==4){a*=.70+.42*n1+.12*n2;hg=n2*.004;wet=.56;gl=60.;}
else if(m==11){a*=.85+.25*n2;wet=.3;}
else if(m==12){a*=.9+.14*n1;wet=.3;gl=36.;sss=.25;}
else if(m==13){vec3 k=vP-vec3(.16,12.4,1.2);float ta=k.x*.7-k.y*.7;float f=ns(vec3(atan(k.z,k.x)*9.+ta*7.,ta*30.,k.z*9.));float b=fb(vP*7.);a*=.42+.62*f+.44*b;float fat=smoothstep(.30,.85,max(0.,vCav)*1.15+(b-.5)*.9)*step(.001,vCav);a=mix(a,vec3(.70,.46,.20)*(.62+.35*n2+.3*b),fat*.84);hg=f*.010+fat*(n2*.022+ns(vP*48.)*.010);cav=0.;wet=.70;gl=60.;}
else if(m==14){vec2 w=wor(vP*15.);float e=w.y-w.x;a*=.48+.55*smoothstep(0.,.35,e)+.24*n2;a=mix(a,vec3(.55,.09,.07),smoothstep(.88,1.,ridge(vP*9.+n1))*.28);hg=smoothstep(0.,.4,e)*.018;wet=.52;gl=44.;}
else if(m==18){wet=.65;gl=70.;a*=.85+.2*n1;}
else if(m==19){wet=.6;gl=70.;}
else if(m==16){float b=fb(vP*3.),pz=ns(vP*95.);a*=.86+.22*b+.07*pz;a=mix(a,a*vec3(1.10,.80,.72),smoothstep(.45,.75,ns(vP*1.7+5.))*.12);
 float ax=abs(vP.x);float jo=smoothstep(.42,.05,distance(vec3(ax,vP.yz),vec3(.40,14.92,1.62)))+smoothstep(.22,.04,distance(vP,vec3(0.,14.98,2.02)));a=mix(a,a*vec3(1.16,.70,.64),clamp(jo,0.,1.)*.20);
 float lv=1.-smoothstep(.72,1.08,length(vec2(vP.x/.285,(vP.y-14.672+.03*cos(vP.x*11.))/.118)));lv*=step(1.55,vP.z);a=mix(a,vec3(.42,.135,.115)*(.8+.35*ns(vP*vec3(70.,14.,30.))),lv*.78);
 float ba=smoothstep(14.98,14.78,vP.y)*smoothstep(14.02,14.28,vP.y)*smoothstep(.75,1.25,vP.z)*(1.-lv)*smoothstep(.70,.52,ax);a=mix(a,a*vec3(.62,.64,.68),ba*(.22+.28*smoothstep(.45,.7,pz)));
 float ye=distance(vec3(ax,vP.yz),vec3(.283,15.276,1.586));a=mix(a,vec3(.10,.045,.035),smoothstep(.205,.172,ye)*step(1.5,vP.z)*.75);
 float vn=ridge(vP*2.6+b);a=mix(a,a*vec3(.80,.86,.95),smoothstep(.95,.997,vn)*.10);hg=pz*.0022+n2*.004+lv*ns(vP*vec3(60.,10.,20.))*.004;gl=24.+lv*26.;wet=.20+lv*.22+.10*smoothstep(.25,.1,ax)*step(14.7,vP.y);sss=.36;}
else if(m==20){vec3 k=vP-vec3(0.,15.6,.9);float f=ns(vec3(atan(k.x,k.z)*22.,k.y*5.+length(k.xz)*7.,3.)),g2=ns(vec3(atan(k.x,k.z)*46.,k.y*7.+length(k.xz)*11.,9.));a*=.55+.75*f+.45*g2;hg=f*.012+g2*.004;gl=16.;wet=.16;sss=.1;}
else if(m==21){float w=ns(vP*vec3(150.,60.,150.)),v2=ns(vP*vec3(60.,150.,60.));a*=.72+.28*w+.28*v2;a=mix(a,a*1.55,smoothstep(9.045,9.055,vP.y));a*=1.-.45*smoothstep(.012,.0,abs(vP.y-9.05))-.35*smoothstep(.010,0.,abs(vP.y-7.06));hg=(w+v2)*.004;wet=.03;gl=8.;sss=.05;}
else if(m==15){vec3 ec=vec3(vP.x>0.?.285:-.285,15.275,1.585);vec3 d=normalize(vP-ec);float g=acos(clamp(dot(d,normalize(vec3(0.,-.02,1.))),-1.,1.));float ir=smoothstep(.50,.47,g);float ang=atan(d.y,d.x);a=mix(a*(.62+.08*n2),mix(vec3(.10,.17,.19),vec3(.20,.32,.31),ns(vec3(ang*9.,g*9.,1.))),ir);a=mix(a,vec3(.012),smoothstep(.21,.18,g));wet=.95;gl=160.;}
// maladies
if(vD1.a>.001){float k=vD1.a*clamp(.62+.75*n1+.2*n2,0.,1.);a=mix(a,vD1.rgb*(.7+.5*n2),k);wet*=1.-.3*k;}
for(int i=0;i<uNL;i++){if(uL[i].w<=0.)continue;float d=distance(vP,uL[i].xyz)/uL[i].w+(n1-.5)*.5+(n2-.5)*.18;float k=smoothstep(1.,.55,d)*uLC[i].a;float rg=smoothstep(.35,0.,abs(d-.95))*uLC[i].a;a=mix(a,uLC[i].rgb*(.7+.5*n2),k);a=mix(a,vec3(.55,.05,.04),rg*.4);}
if(back&&(uClip.w<900.||uCutE>-8.||uHalf>-9.||uFen.w>0.)){vec3 c=a*(.62+.25*n2);if(m==9)c=mix(vec3(.62,.50,.40),a,.35);if(m==0)c=a*vec3(.85,.62,.5);o=vec4(tone(c*.95),1.);return;}
if(hg!=0.){vec3 dx=dFdx(vV),dy=dFdy(vV);float hx=dFdx(hg),hy=dFdy(hg);vec3 r1=cross(dy,N),r2=cross(N,dx);float dt=dot(dx,r1);float lod=clamp(1.35-length(dx)*42.,0.,1.);vec3 g=sign(dt)*(hx*r1+hy*r2);N=normalize(abs(dt)*N+g*lod);NV=dot(N,V);}
NV=max(NV,.10);float occ=mix(1.,smoothstep(-.75,.25,cav),.75);
vec3 L1=normalize(vec3(-.5,.72,.62)),L2=normalize(vec3(.85,.05,.35)),L3=normalize(vec3(.35,.5,-.8));
float d1=dot(N,L1),d2=dot(N,L2);
vec3 c=a*max(0.,(d1+.22)/1.22)*vec3(1.,.965,.91)*1.86*mix(.75,1.,occ);
c+=a*vec3(.95,.20,.10)*sss*exp(-d1*d1*12.)*.55;
c+=a*max(0.,(d2+.3)/1.3)*vec3(.52,.68,.86)*.50;
c+=a*mix(vec3(.15,.15,.17),vec3(.36,.41,.47),N.y*.5+.5)*occ;
vec3 H=normalize(L1+V),H2=normalize(L2+V);float F=.05+.95*pow(1.-NV,5.);
float bump=.75+.5*n2;
c+=vec3(1.,.96,.9)*pow(max(0.,dot(N,H)),gl*2.2)*wet*1.15*occ*bump;c+=vec3(.6,.8,.85)*pow(max(0.,dot(N,H2)),gl)*wet*.4*occ;
vec3 R=reflect(-V,N);float sb=smoothstep(.35,.62,R.y)*smoothstep(.75,.45,abs(R.x+.15))*step(-.3,R.z);float sb2=smoothstep(.25,.4,-R.x)*smoothstep(.9,.7,-R.x)*smoothstep(.55,.3,abs(R.y-.05));c+=vec3(.94,.98,1.)*(sb*(.10+F*.6)+sb2*(.035+F*.35))*wet*occ;
c+=vec3(.66,.84,1.)*pow(1.-NV,3.2)*max(0.,dot(N,L3)+.55)*(m==20||m==21?.08:.38);
float eg=smoothstep(.22,0.,rev-vP.y);c+=vec3(1.,.72,.45)*eg*2.2;
c+=vD0.z*(vec3(1.,.86,.62)*(pow(1.-NV,2.)*1.1+.10)+a*.35);
c+=vD1.rgb*vD2.z;
o=vec4(tone(c),1.);
#endif
#endif
}`;

/* ---------- scène ---------- */
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const cam = { th: -.5, ph: 1.42, d: 30, t: V3(0, 8.1, .9), tth: -.5, tph: 1.42, td: 30, tt: V3(0, 8.1, .9), k: 3.2, auto: 0 };
const inset = { l: 0, r: 0, t: 0, b: 0, L: 0, R: 0, T: 0, B: 0 };
const U = {};
const etat = { sang: 0, sangT: 0, fc: 68, fr: 14, effort: 0, spin: 0, ext: null, extK: 0, xt: 0, half: -10, clip: null, ex: 0, exT: 0 };

function initGL(cv) {
  const R = G.R = new THREE.WebGLRenderer({ canvas: cv, antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  R.outputColorSpace = THREE.LinearSRGBColorSpace; R.autoClear = false; R.info.autoReset = false;
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); G.stop = 1; G.perdu?.() });
  G.scene = new THREE.Scene(); G.cam = new THREE.PerspectiveCamera(28, 1, .3, 140);
  const n = G.parts.length; const S = new Float32Array(TW * 4 * 4), D = G.D = new Float32Array(TW * 4 * 4);
  const C = new THREE.Color();
  for (const p of G.parts) {
    let [h, m] = MAT[p.y]; for (const [re, hh, mm] of /^(ar|ve|np|li|ly|sg)$/.test(p.y) ? MATV : MATB) if (re.test(p.b) && !(p.y === 'os') && !(p.y === 'mu') && p.y !== 'np') { h = hh; m = mm; break }
    p.mt = m; p.si = SYS.findIndex(s => s[0] === p.sy); C.set(h); const v = .92 + .16 * ((p.k * 7919 % 101) / 101); const o = p.k * 4;
    S.set([C.r * v, C.g * v, C.b * v, m], o); S.set([...p.ax, Math.max(.01, p.hl)], TW * 4 + o); S.set([...p.c, p.si], TW * 8 + o);
    let mo = 0; for (const [re, k] of MOV) if (re.test(p.b)) { mo = k; break } if (p.b === 'vertebra') mo = 0;
    const x = p.c[0], y = p.c[1], z = p.c[2]; let cx = 0, cz = .85; const bras = Math.abs(x) > 1.42 + Math.max(0, 0) && y > 6.2 && y < 13.9 && !(y > 9.3 && Math.abs(x) < 1.5), jb = y < 8.2 && !bras;
    if (bras) { cx = Math.sign(x) * (1.5 + (13.2 - y) * .2); cz = .75 + (13 - y) * .07 } else if (jb) { cx = Math.sign(x) * .88; cz = .7 }
    let dx = x - cx, dz = z - cz; const l = Math.hypot(dx, dz) || .01; const out = p.sy === 'mu' ? (4 - (p.l || 2)) * .32 + .35 : p.sy === 'pe' ? 0 : p.sy === 'os' ? .35 : .5;
    let ex = dx / l * (out + l * .9), ez = dz / l * (out + l * .9), ey = (y - 8.2) * .11; if (/di|co|re|ur|en/.test(p.sy) && p.sy !== 'ne') { ez += 1.5; } if (p.y === 'ne' && y > 14.6) { ex = x * 1.1; ey += (y - 15.6) * .9 + .5; ez = (z - .95) * 1.1 } else if (y > 14.3) { ey += .5; ez *= 1.5; ex *= 1.6 }
    if (bras) ex += Math.sign(x) * .7;
    if (p.sy === 'ar' || p.sy === 've' || p.sy === 'np' || p.sy === 'pe') ex = ez = 0;
    S.set([ex, ey, ez, mo], TW * 12 + o); p.mo = mo;
    Object.assign(p, { a: 0, g: 0, h: 0, e: 0, ta: 0, tg: 0, th: 0, te: 0, tc: [0, 0, 0], tk: 0, ck: 0, cc: [0, 0, 0], dd: 0, td: 0, gg: 0, tgg: 0, of: [0, 0, 0], tof: [0, 0, 0], ten: clamp((p.el - 5) / 5) });
  }
  const tex = a => { const t = new THREE.DataTexture(a, TW, 4, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t };
  const tS = tex(S), tD = G.tD = tex(D);
  Object.assign(U, { tS: { value: tS }, tD: { value: tD }, uT: { value: 0 }, uBV: { value: 0 }, uBA: { value: 0 }, uPump: { value: 1 }, uBr: { value: 0 }, uEx: { value: 0 }, uPh: { value: 0 }, uTrem: { value: 0 }, uAsc: { value: 0 }, uHS: { value: 1 }, tN: { value: bruit3D() }, uSC: { value: V3(0, 0, 0) }, uSO: { value: V3(0, 0, 0) }, uAng: { value: 0 }, uSS: { value: 1 }, uCutE: { value: -9 }, uCutN: { value: V3(0, 0, 1) }, uHalf: { value: -10 }, uRev: { value: new Float32Array(20).fill(99) }, uClip: { value: new THREE.Vector4(0, 0, 1, 999) }, uFen: { value: new THREE.Vector4(0, 0, 0, 0) }, uNL: { value: 0 }, uL: { value: Array.from({ length: NLES }, () => new THREE.Vector4()) }, uLC: { value: Array.from({ length: NLES }, () => new THREE.Vector4()) } });
  const geo = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', G.aPos); g.setAttribute('nrm', G.aN); g.setAttribute('pid', G.aI); return g };
  G.aPos = new THREE.BufferAttribute(G.pos, 3); G.aN = new THREE.BufferAttribute(G.nrm, 4, true); G.aI = new THREE.BufferAttribute(G.pid, 1);
  const mat = (pass, disc, x = {}) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: FS, uniforms: U, defines: { PASS: pass, ...(disc ? { DISC: 1 } : {}) }, side: disc ? THREE.DoubleSide : THREE.FrontSide, ...x });
  const mk = (pass, disc, cap, x) => { const g = geo(); g.setIndex(new THREE.BufferAttribute(new Uint32Array(cap), 1)); g.index.setUsage(THREE.DynamicDrawUsage); g.setDrawRange(0, 0); const o = new THREE.Mesh(g, mat(pass, disc, x)); o.frustumCulled = false; o.visible = false; return o };
  G.op = mk(0, 0, Math.min(G.tot[0], 3.6e6)); G.od = mk(0, 1, Math.min(G.tot[0], 3e6)); G.od.renderOrder = 1; G.gh = mk(1, 1, G.tot[1], { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.FrontSide }); G.gh.renderOrder = 5;
  G.scene.add(G.op, G.od, G.gh);
  G.pickS = new THREE.Scene(); G.picks = [G.op, G.od].map((o, i) => { const m = new THREE.Mesh(o.geometry, mat(2, i, i ? {} : { side: THREE.DoubleSide })); m.frustumCulled = false; G.pickS.add(m); return m }); G.pickRT = new THREE.WebGLRenderTarget(1, 1);
  G.peau = find('skin'); G.temoin = find('external oblique', 'G');
  initSang(); initLiens(); initPost(); initSol();
  G.clots = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 4), new THREE.ShaderMaterial({ transparent: true, depthTest: false, uniforms: { uT: U.uT }, vertexShader: `varying vec3 n;uniform float uT;${NOISE}void main(){n=normalize(normalMatrix*normal);vec3 p=position*(1.+.35*(ns(position*3.)-.5));gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`, fragmentShader: `varying vec3 n;uniform float uT;void main(){float f=1.-abs(normalize(n).z);vec3 c=mix(vec3(.38,.03,.05),vec3(1.,.55,.25),pow(f,1.5)*(.75+.25*sin(uT*5.)));c+=.35*pow(max(0.,dot(normalize(n),normalize(vec3(-.4,.7,.6)))),12.);gl_FragColor=vec4(c,1.);}` })); m.renderOrder = 9; m.visible = false; G.scene.add(m); return m });
}
function initSol() {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { k: { value: 1 } }, vertexShader: 'varying vec2 u;void main(){u=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform float k;void main(){float r=length(u*26.);float a=smoothstep(.07,0.,abs(r-4.7))*.30;float sh=exp(-pow(length((u*26.-vec2(0.,-.9))*vec2(.55,.9)),2.)*.42)*.42+exp(-r*r*.10)*.10;vec3 c=vec3(.16,.38,.56);float t=clamp(sh+a,0.,1.)*k;gl_FragColor=vec4(c*t,t);}', blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
  m.rotation.x = -Math.PI / 2; m.position.y = -.08; m.renderOrder = -1; G.sol = m; G.scene.add(m);
}

/* ---------- sang ----------
   Chaque vaisseau a sa ligne centrale. Les globules avancent dessus, jamais à côté : ils suivent la même
   respiration, la même pulsation et la même extraction que le vaisseau qui les contient. */
const LP2 = 1024;
function initSang() {
  const Z = G.sangBrut, b = Uint8Array.from(atob(Z.c), c => c.charCodeAt(0)); let k = 0; const v = () => { let x = 0, s = 0, c; do { c = b[k++]; x += (c & 127) * 2 ** s; s += 7 } while (c & 128); return x % 2 ? -(x + 1) / 2 : x / 2 };
  const R = G.runs = [], pts = []; G.codes = Z.codes.map(([id, r, e]) => ({ id, r, e, sp: 1, dn: 1, tsp: 1, tdn: 1 })); G.codes.push({ id: 'poumonE', r: 7, e: 7, sp: 1, dn: 1, tsp: 1, tdn: 1 });
  for (let i = 0; i < Z.n; i++) { const c = v(), a = v(), p = v(), n = v(), o = pts.length / 4, l = [0, 0, 0, 0]; let L = 0, rm = 0; for (let j = 0; j < n; j++) { const q = [...l]; for (let w = 0; w < 4; w++) l[w] += v(); if (j) L += Math.hypot(l[0] - q[0], l[1] - q[1], l[2] - q[2]) / 1000; rm = Math.max(rm, l[3] / 1000); pts.push(l[0] / 1000, l[1] / 1000, l[2] / 1000, l[3] / 1000) } let s = 0; for (let j = 0; j < n; j++) s += pts[(o + j) * 4 + 3]; R.push({ c, a, p, n, o, L: Math.max(.02, L), r: s / n, ph: Math.random() * 7 }) }
  const H = Math.ceil(pts.length / 4 / LP2), T = new Float32Array(LP2 * H * 4); T.set(pts); const n = R.length, RW = 512, RH = Math.ceil(n / RW), W = new Float32Array(RW * RH * 4), M = new Float32Array(RW * RH * 4);
  R.forEach((r, i) => { M.set([r.o, r.n, r.p, r.a], i * 4); r.v = r.a ? .55 + 30 * Math.min(r.r, .1) : .4 + 17 * Math.min(r.r, .1) });
  const tx = (a, w, h) => { const t = new THREE.DataTexture(a, w, h, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t }; G.tW = tx(W, RW, RH);
  const A = [], B = []; R.forEach((r, i) => { const c = Math.max(1, Math.round(r.L * (r.r < .004 ? 5 : 8 + 330 * Math.min(r.r, .1)))); for (let j = 0; j < c; j++) { const a = Math.random() * 6.283, q = Math.sqrt(Math.random()); A.push(Math.cos(a) * q, Math.sin(a) * q, Math.random()); B.push(i, (j + Math.random()) / c, Math.random()) } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(A, 3)); g.setAttribute('b', new THREE.Float32BufferAttribute(B, 3)); G.nGlob = A.length / 3;
  G.uB = { tP: { value: tx(T, LP2, H) }, tM: { value: tx(M, RW, RH) }, tW: { value: G.tW }, tS: U.tS, tD: U.tD, uK: { value: 0 }, uPx: { value: 800 }, uExt: { value: 0 }, uT: U.uT, uSC: U.uSC, uSO: U.uSO, uAng: U.uAng, uSS: U.uSS, uRevB: { value: 99 }, uEx: U.uEx, uBr: U.uBr, uClip: U.uClip };
  const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: G.uB, transparent: true, depthWrite: false, depthTest: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `precision highp float;precision highp int;precision highp sampler2D;uniform mat4 modelViewMatrix,projectionMatrix;uniform sampler2D tP,tM,tW,tS,tD;uniform float uK,uPx,uExt,uRevB,uEx,uBr,uT;uniform vec4 uClip;${EXT}
in vec3 position,b;out vec3 vC,vD;out float vA,vS;
vec4 pt(int i){return texelFetch(tP,ivec2(i%${LP2},i/${LP2}),0);}
void main(){int i=int(b.x+.5);ivec2 ir=ivec2(i%${512},i/${512});vec4 w=texelFetch(tW,ir,0),m=texelFetch(tM,ir,0);int o=int(m.x+.5),n=int(m.y+.5),id=int(m.z+.5);
float ro=length(position.xy);float t=fract(b.y+w.x*(1.-.55*ro*ro))*float(n-1);int k=min(int(t),n-2);vec4 p0=pt(o+k),p1=pt(o+k+1);vec4 q=mix(p0,p1,fract(t));
vec3 d=p1.xyz-p0.xyz;d=d/max(1e-5,length(d));vec3 N=normalize(cross(d,abs(d.y)>.9?vec3(1.,0.,0.):vec3(0.,1.,0.))),B=cross(d,N);
vec3 p=q.xyz+(N*position.x+B*position.y)*q.w*.66;
vec4 d0=texelFetch(tD,ivec2(id,0),0),s3=texelFetch(tS,ivec2(id,3),0);float mo=s3.w;
if(mo==2.){vec3 c=vec3(p.x>0.?.35:-.3,12.9,.8);p=c+(p-c)*(1.+vec3(.05,.035,.06)*uBr);}
else if(mo==4.)p.y-=uBr*.075*smoothstep(10.1,11.4,p.y);
else if(mo==5.){float e=smoothstep(10.2,11.7,p.y)*(1.-smoothstep(13.3,14.,p.y))*(1.-smoothstep(1.5,1.9,abs(p.x)));p.z+=uBr*.06*e*smoothstep(.5,1.5,p.z);p.x*=1.+.016*uBr*e;}
float cp=dot(p,uClip.xyz);p+=s3.xyz*uEx;p+=texelFetch(tD,ivec2(id,3),0).xyz;
vA=b.z<w.y?1.:0.;if(q.y>uRevB||cp>uClip.w)vA=0.;if(max(d0.x,d0.y)<.01)vA=0.;
if(d0.w>.0005)p=mix(p,ry((p-uSC)*uSS)+uSC+uSO,d0.w);vA*=mix(1.,d0.w,uExt);
vA*=uK;float e=min(t,float(n-1)-t);vA*=smoothstep(0.,.5,e+.12);vC=mix(vec3(.10,.22,.80),vec3(.86,.045,.035),m.w);
vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=vA<.01?vec4(0.,0.,9.,1.):projectionMatrix*mv;float R=max(.0036,min(q.w*.40,.030));vS=uPx*R*2./-mv.z;gl_PointSize=clamp(vS,1.7,64.);
float a=b.z*40.+uT*(.6+b.y*1.8),c2=position.z*6.28;vD=normalize(vec3(sin(a)*cos(c2),cos(a),sin(a)*sin(c2)));}`,
    /* disque biconcave en relief dès qu'il est assez grand à l'écran */
    fragmentShader: `precision highp float;in vec3 vC,vD;in float vA,vS;out vec4 o;void main(){vec2 q=gl_PointCoord*2.-1.;q.y=-q.y;float r=dot(q,q);
if(vS<5.){if(r>1.)discard;float h=smoothstep(1.,.55,r)*.92;float c=exp(-dot(q-vec2(-.3,.35),q-vec2(-.3,.35))*7.);o=vec4(mix(vC*(1.05-.45*r),vec3(1.),c*.45)*h*vA,h*vA);return;}
const float T=.36;vec3 D=vD;float k=1./(T*T)-1.;float A=1.+k*D.z*D.z,Bq=k*(q.x*D.x+q.y*D.y)*D.z,C=r+k*pow(q.x*D.x+q.y*D.y,2.)-1.;float dl=Bq*Bq-A*C;if(dl<0.)discard;float z=(-Bq+sqrt(dl))/A;vec3 P=vec3(q,z);float ax=dot(P,D);vec3 rd=P-D*ax;float ra=length(rd);vec3 n=normalize(rd+D*ax/(T*T));
float cr=smoothstep(.72,.10,ra);n=normalize(n-rd/max(ra,1e-3)*sin(clamp(ra/.72,0.,1.)*3.1416)*.85*step(0.,1.));
vec3 L=normalize(vec3(-.45,.7,.6));float df=max(0.,dot(n,L));vec3 c=vC*(.34+.95*df)*(1.-.30*cr);c+=vec3(1.,.85,.8)*pow(max(0.,dot(n,normalize(L+vec3(0.,0.,1.)))),26.)*.45;c+=vC*pow(1.-abs(n.z),2.)*.35;float ed=smoothstep(0.,.10,dl);o=vec4(c*ed*vA,ed*vA);}` });
  G.blood = new THREE.Points(g, m); G.blood.frustumCulled = false; G.blood.renderOrder = 6; G.scene.add(G.blood);
}
function fluxPos(f, u) { const N = f.p.length / 3, t = clamp(u) * (N - 1), k = Math.min(N - 2, Math.floor(t)), w = t - k, p = f.p; return V3(lerp(p[k * 3], p[k * 3 + 3], w), lerp(p[k * 3 + 1], p[k * 3 + 4], w), lerp(p[k * 3 + 2], p[k * 3 + 5], w)) }

/* ---------- arcs entre organes ---------- */
function ancre(id) { const o = ORG[id]; if (o.at) return V3(...o.at); const l = G.byBase.get(o.m) || []; const p = l.find(p => p.s === 'G') || l[0]; if (id === 'muscles') return V3(p.c[0], p.c[1], p.c[2] + .3); return V3(...p.c) }
function initLiens() {
  G.arcs = LIENS.map(([a, b, ty], i) => {
    const A = ancre(a), B = ancre(b), d = A.distanceTo(B), M = A.clone().add(B).multiplyScalar(.5); const s = i % 2 ? 1 : -1; M.z += .9 + d * .34; M.x += s * (.35 + d * .20);
    const g = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(A, M, B), 48, .042, 6); const c = lin(LT[ty][1]);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uT: U.uT, c: { value: c }, k: { value: 0 }, L: { value: d }, uR: G.uR ||= { value: .042 } }, vertexShader: 'varying float u;uniform float uR;void main(){u=uv.x;gl_Position=projectionMatrix*modelViewMatrix*vec4(position+normal*(uR-.042),1.);}', fragmentShader: 'varying float u;uniform float uT,k,L;uniform vec3 c;void main(){float f=fract(u*max(1.,L*.6)-uT*.55);float p=smoothstep(.55,1.,f);vec3 q=sqrt(c);float a=min(1.,.38+p*.8)*k*smoothstep(0.,.04,u)*smoothstep(1.,.96,u);gl_FragColor=vec4(mix(q,vec3(1.),p*p*.12)*a,a);}' }));
    m.visible = false; m.renderOrder = 8; G.scene.add(m); return { m, a, b, ty, i, k: 0, tk: 0 };
  });
}

/* ---------- post-traitement : occlusion ambiante, fond, vignette ---------- */
function initPost() {
  const q = f => { const s = new THREE.Scene(), m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), f); m.frustumCulled = false; s.add(m); return s };
  G.oc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); const v = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
  G.uA = { tZ: { value: null }, pi: { value: new THREE.Matrix4() }, pr: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() }, rad: { value: .3 } };
  G.ao = q(new THREE.ShaderMaterial({ uniforms: G.uA, vertexShader: v, depthTest: false, fragmentShader: `varying vec2 u;uniform highp sampler2D tZ;uniform mat4 pr;uniform vec2 px;uniform float rad;
float dz(vec2 c){float n=texture2D(tZ,c).x*2.-1.;return pr[3][2]/(n+pr[2][2]);}
vec3 vp(vec2 c){float d=dz(c);vec2 n=c*2.-1.;return vec3((n.x+pr[2][0])*d/pr[0][0],(n.y+pr[2][1])*d/pr[1][1],-d);}
void main(){if(texture2D(tZ,u).x>=1.){gl_FragColor=vec4(1.,1.,0.,1.);return;}vec3 p=vp(u);vec3 r1=vp(u+vec2(px.x,0.))-p,r2=p-vp(u-vec2(px.x,0.)),t1=vp(u+vec2(0.,px.y))-p,t2=p-vp(u-vec2(0.,px.y));vec3 n=normalize(cross(abs(r1.z)<abs(r2.z)?r1:r2,abs(t1.z)<abs(t2.z)?t1:t2));
vec2 gq=mod(floor(gl_FragCoord.xy),4.);float a0=mod(gq.x*5.+gq.y*11.+floor(gq.y*.5)*2.,16.)/16.*6.283;float R=rad*-p.z*.036;float s=clamp(pr[1][1]*R/-p.z*.5,px.y*3.,.12);float asp=px.x/px.y;float oc=0.;
for(int i=0;i<9;i++){float f=(float(i)+.5)/9.;float a=a0+float(i)*2.4;vec3 d=vp(u+vec2(cos(a)*asp,sin(a))*s*sqrt(f))-p;float l=length(d);oc+=max(0.,dot(n,d)/(l+.0001)-.12)*smoothstep(R*1.6,R*.25,l);}
gl_FragColor=vec4(clamp(1.-oc/9.*2.5,0.,1.),clamp(-p.z/80.,0.,1.),0.,1.);}` }));
  G.uC = { tC: { value: null }, tA: { value: null }, px: { value: new THREE.Vector2() }, asp: { value: 1 }, ctr: { value: new THREE.Vector2(.5, .5) }, kA: { value: 1 }, uT: U.uT, fade: { value: 0 }, teinte: { value: V3(1, 1, 1) } };
  G.comp = q(new THREE.ShaderMaterial({ uniforms: G.uC, vertexShader: v, depthTest: false, fragmentShader: `varying vec2 u;uniform sampler2D tC,tA;uniform vec2 px,ctr;uniform float asp,kA,uT,fade;uniform vec3 teinte;
void main(){vec4 c=texture2D(tC,u);{vec2 q=px*.5;vec4 b=(texture2D(tC,u+vec2(q.x,0.))+texture2D(tC,u-vec2(q.x,0.))+texture2D(tC,u+vec2(0.,q.y))+texture2D(tC,u-vec2(0.,q.y)))*.25;if(c.a>.99&&b.a>.99)c.rgb=clamp(c.rgb+clamp((c.rgb-b.rgb)*.75,-.12,.12),0.,1.);}vec4 a0=texture2D(tA,u);float s=0.,w=0.;vec2 co=floor(u/px+.5)*px;if(kA>0.)for(int y=0;y<2;y++)for(int x=0;x<2;x++){vec4 a=texture2D(tA,co+(vec2(float(x),float(y))*2.-1.)*px);float k=1./(1.+abs(a.y-a0.y)*900.);s+=a.x*k;w+=k;}float ao=kA>0.?pow(s/w,1.5):1.;
vec2 d=(u-ctr)*vec2(asp,1.);float r=length(d*vec2(1.,.72));vec3 bg=mix(vec3(.985,.995,1.),vec3(.655,.845,.965),smoothstep(.05,.95,r));bg=mix(bg,vec3(.80,.915,.985),.35*smoothstep(.2,1.,u.y));bg*=teinte;
vec3 k=c.rgb*mix(vec3(ao),mix(vec3(.50,.16,.14),vec3(1.),ao)*mix(ao,1.,.25),.55);k+=bg*(1.-c.a);
float g=fract(sin(dot(gl_FragCoord.xy+fract(uT)*61.,vec2(12.9898,78.233)))*43758.5453);k+=(g-.5)*.008;
gl_FragColor=vec4(mix(vec3(.90,.96,.995),k,fade),1.);}` }));
}
function taille() {
  const cv = G.R.domElement, w = innerWidth, h = innerHeight; G.w = w; G.h = h; const dpr = Math.min(devicePixelRatio || 1, G.q ?? 2); G.R.setPixelRatio(1); const W = Math.max(2, Math.round(w * dpr)), H = Math.max(2, Math.round(h * dpr)); G.R.setSize(W, H, false); cv.style.width = w + 'px'; cv.style.height = h + 'px'; G.dpr = dpr;
  G.rt?.dispose(); G.rt?.depthTexture?.dispose(); G.rta?.dispose();
  G.rt = new THREE.WebGLRenderTarget(W, H, { samples: dpr >= 1.9 ? 2 : 4, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); G.rt.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType);
  const aw = Math.max(1, W >> 1), ah = Math.max(1, H >> 1); G.rta = new THREE.WebGLRenderTarget(aw, ah, { depthBuffer: false });
  G.uA.tZ.value = G.rt.depthTexture; G.uA.px.value.set(1 / aw, 1 / ah); G.uC.tC.value = G.rt.texture; G.uC.tA.value = G.rta.texture; G.uC.px.value.set(1 / aw, 1 / ah); G.uC.asp.value = w / h; G.uB.uPx.value = H / (2 * Math.tan(14 * Math.PI / 180));
}

/* ---------- état des pièces ---------- */
let dernier = 0, tic = 0;
function majPieces(dt, t) {
  const k = 1 - Math.exp(-dt * 6.5), kk = 1 - Math.exp(-dt * 4), kh = 1 - Math.exp(-dt * 10), D = G.D; let bouge = false;
  for (const p of G.parts) {
    if (p.ini && p.a === p.ta && p.g === p.tg && p.h === p.th && p.e === p.te && p.ck === p.tk && p.dd === p.td && p.gg === p.tgg && p.of[0] === p.tof[0] && p.of[1] === p.tof[1] && p.of[2] === p.tof[2] && p.cc[0] === p.tc[0] && p.cc[1] === p.tc[1] && p.cc[2] === p.tc[2]) continue;
    let b = false; const f = (c, tg, q) => { const d = tg - p[c]; if (d === 0) return; p[c] = Math.abs(d) < .0015 ? tg : p[c] + d * q; b = true };
    f('a', p.ta, k); f('g', p.tg, k); f('h', p.th, kh); f('e', p.te, kk); f('ck', p.tk, k); f('dd', p.td, k); f('gg', p.tgg, k);
    for (let j = 0; j < 3; j++) { const d = p.tof[j] - p.of[j]; if (d) { p.of[j] = Math.abs(d) < .0005 ? p.tof[j] : p.of[j] + d * k; b = true } if (p.tc[j] !== p.cc[j]) { p.cc[j] = p.ck < .02 ? p.tc[j] : lerp(p.cc[j], p.tc[j], .2); if (Math.abs(p.cc[j] - p.tc[j]) < .002) p.cc[j] = p.tc[j]; b = true } }
    if (!b && p.ini) continue; p.ini = 1; bouge = true;
    const o = p.k * 4; D[o] = p.a; D[o + 1] = p.g; D[o + 2] = p.h; D[o + 3] = p.e; const o1 = o + TW * 4; D[o1] = p.cc[0]; D[o1 + 1] = p.cc[1]; D[o1 + 2] = p.cc[2]; D[o1 + 3] = p.ck; const o2 = o + TW * 8; D[o2] = p.dd; D[o2 + 1] = p.gg; D[o2 + 2] = 0; D[o2 + 3] = p.ten; const o3 = o + TW * 12; D[o3] = p.of[0]; D[o3 + 1] = p.of[1]; D[o3 + 2] = p.of[2];
  }
  if (bouge) G.tD.needsUpdate = true;
  if (bouge || ++tic % 5 === 0 || U.uHalf.value > -9) trier(t);
}
/* Quelle pièce dessiner, avec quel shader et quel niveau de détail. */
const _c = new THREE.Vector3();
function trier(t) {
  const rev = U.uRev.value, H = U.uHalf.value, HS = U.uHS.value, cl = U.uClip.value, fen = U.uFen.value, cut = U.uCutE.value > -8, ech = G.h / (2 * Math.tan(14 * Math.PI / 180)), cam3 = G.cam, eclate = etat.ex > .02, clip = cl.w < 900, tol = G.tol || 4.6;
  const nu = !clip && !(fen.w > 0) && !eclate && H < -9 && rev[2] > 50 && !etat.ext; const demi = H > -.05 && HS === G.peau.si && !clip && !(fen.w > 0) && !eclate && rev[2] > 50 && !etat.ext && G.peau.a > .995; const peau = nu && G.peau && G.peau.a > .995, mus = nu && G.temoin && G.temoin.a > .995 && !G.creux;
  let plus = false, diff = false; const cul = !eclate && cam.d < 26; if (cul) cam3.updateMatrixWorld();
  for (const p of G.parts) {
    let c = p.a > .01 ? (p.a < .995 ? 2 : 1) : 0, g = p.g > .004 ? 1 : 0; const sy = p.si;
    if (c) {
      if (rev[sy] < 50) { if (rev[sy] < p.bx[1]) c = 0; else if (rev[sy] < p.by[1] + .3) c = 2 }
      if (c && H > -9 && sy === HS) { if (p.by[0] < H) c = 0; else if (p.bx[0] < H) c = 2 }
      if (c && clip && p.e < .5) { const lo = cl.x * p.bx[0] + cl.y * p.bx[1] + cl.z * p.bx[2], hi = cl.x * p.by[0] + cl.y * p.by[1] + cl.z * p.by[2]; if (lo > cl.w) c = 0; else if (hi > cl.w) c = 2 }
      if (c && fen.w > 0) { const dx = p.mid[0] - fen.x, dy = p.mid[1] - fen.y, dz = p.mid[2] - fen.z, e = Math.sqrt(dx * dx + dy * dy + dz * dz); if (e - p.rad * 1.05 > fen.w) c = 0; else if (e + p.rad * 1.05 > fen.w) c = 2 } if (c && cut && p.e > .5) c = 2; if (c && peau && p.sy !== 'pe' && p.sy !== 'se') c = 0; if (c && mus && /co|re|di|ur|en|ne|li/.test(p.sy)) c = 0; if (c && demi && (p.bx[0] > H + .02 || p.sy === 'li' || p.sy === 'ly') && !/^(pe|se|mu|os)$/.test(p.sy)) c = 0; if (c && demi && p.bx[0] > H + .02 && (p.sy === 'mu' || p.sy === 'os')) c = 0;
    }
    let l = 0; if (c || g) {
      _c.set(p.mid[0], p.mid[1], p.mid[2]); if (p.e > .01) { _c.add(U.uSO.value) } const tl = p.e > .3 ? tol * .5 : p.rad < 1.6 && p.ord === 5 ? tol * .7 : tol, ds = Math.max(.3, _c.distanceTo(cam3.position) - p.rad), px = ech / ds;
      if (cul && p.e < .01) { _c.applyMatrix4(cam3.matrixWorldInverse); const m = p.rad * 1.5 + .5, z = -_c.z, tx = .2493 * G.w / G.h * 1.0, ox = (G.off?.[0] || 0) / G.h * .4986, oy = (G.off?.[1] || 0) / G.h * .4986; if (z + m < 0 || Math.abs(_c.x - ox * z) > tx * z + m * 1.1 || Math.abs(_c.y + oy * z) > .2493 * z + m * 1.1) c = g = 0 }
      l = p.lo.length - 1; if (p.dm) { const w = p.dm * .01 * px; if (w < .30 && p.e < .01 && !p.h) c = g = 0; else l = w < 3.2 ? l : w < 11 ? Math.min(1, l) : 0 } else while (l > 0 && p.are[l] * px > tl) l--;
    }
    const gl = g ? Math.max(Math.min(1, p.lo.length - 1), Math.min(p.lo.length - 1, l)) : 0, key = c * 100 + g * 10 + l + gl * .1;
    if (key !== p.key) { diff = true; if ((c && !p.nc) || (g && !p.ng) || (c !== p.nc && c === 2)) plus = true } p.nk = key; p.xc = c; p.xg = g; p.xl = l; p.xgl = gl;
  }
  if (!plus && !(diff && t - dernier > .3)) return; dernier = t; const L = G.ordre ||= [...G.parts].sort((a, b) => a.ord - b.ord);
  let n0 = 0, n1 = 0, n2 = 0; const a0 = G.op.geometry.index.array, a1 = G.od.geometry.index.array, a2 = G.gh.geometry.index.array;
  for (const p of L) { p.key = p.nk; p.nc = p.xc; p.ng = p.xg; if (p.xc) { let q = p.xl; const dest = p.xc === 1 ? a0.length - n0 : a1.length - n1; while (q < p.lo.length - 1 && p.lo[q][1] > dest) q++; const [i, m] = p.lo[q]; if (m > dest) continue; if (p.xc === 1) { a0.set(G.idx.subarray(i, i + m), n0); n0 += m } else { a1.set(G.idx.subarray(i, i + m), n1); n1 += m } } if (p.xg) { const [i, m] = p.lo[p.xgl]; if (n2 + m <= a2.length) { a2.set(G.idx.subarray(i, i + m), n2); n2 += m } } }
  for (const [m, n] of [[G.op, n0], [G.od, n1], [G.gh, n2]]) { const x = m.geometry.index; if (n) { x.clearUpdateRanges(); x.addUpdateRange(0, n); x.needsUpdate = true } m.geometry.setDrawRange(0, n); m.visible = n > 0 } G.picks[0].visible = n0 > 0; G.picks[1].visible = n1 > 0; G.nt = [n0 / 3, n1 / 3, n2 / 3];
}

/* ---------- caméra ---------- */
function boite(ps) { const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (const p of ps) for (let j = 0; j < 3; j++) { a[j] = Math.min(a[j], p.bx[j]); b[j] = Math.max(b[j], p.by[j]) } return { c: V3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), h: (b[1] - a[1]) / 2, w: Math.max(b[0] - a[0], b[2] - a[2]) / 2, a, b } }
function cadrer(c, h, w, o = {}) {
  cam.cad = { h, w, pad: o.pad || 1.16 }; const d = recul(cam.cad); cam.rec = d; cam.tt.copy(c); cam.td = clamp(d, 1.2, 170); if (o.th != null) { let th = o.th; while (th - cam.th > Math.PI) th -= 2 * Math.PI; while (th - cam.th < -Math.PI) th += 2 * Math.PI; cam.tth = th } if (o.ph != null) cam.tph = o.ph; cam.auto = o.auto || 0; cam.k = o.k || 3.2;
}
/* distance qui fait tenir le sujet dans la zone libre de l'écran */
function recul({ h, w, pad }) { const H = Math.max(120, G.h - inset.T - inset.B), W = Math.max(120, G.w - inset.L - inset.R), t = Math.tan(14 * Math.PI / 180); return Math.max(h * pad / (t * H / G.h), w * pad / (t * W / G.h)) + w * .8 }
/* la zone libre a changé (tiroir ouvert ou fermé) : on garde le zoom choisi, à l'échelle */
function reajuster(net) { if (!cam.cad) return; const d = recul(cam.cad), r = d / cam.rec; cam.rec = d; cam.td = clamp(cam.td * r, .9, 170); if (net) { cam.d *= r; inset.b = inset.B } }
function majCam(dt) {
  const k = 1 - Math.exp(-dt * cam.k); if (cam.auto && !cam.drag) cam.tth += cam.auto * dt;
  cam.th = lerp(cam.th, cam.tth, cam.drag ? 1 - Math.exp(-dt * 18) : k); cam.ph = lerp(cam.ph, cam.tph, cam.drag ? 1 - Math.exp(-dt * 18) : k); cam.d = lerp(cam.d, cam.td, k); cam.t.lerp(cam.tt, k);
  const ki = 1 - Math.exp(-dt * 6); inset.l = lerp(inset.l, inset.L, ki); inset.r = lerp(inset.r, inset.R, ki); inset.t = lerp(inset.t, inset.T, ki); inset.b = lerp(inset.b, inset.B, ki);
  const c = G.cam; c.position.set(cam.t.x + cam.d * Math.sin(cam.ph) * Math.sin(cam.th), cam.t.y + cam.d * Math.cos(cam.ph), cam.t.z + cam.d * Math.sin(cam.ph) * Math.cos(cam.th)); c.lookAt(cam.t); c.aspect = G.w / G.h; c.near = Math.max(.05, cam.d * .03); c.far = cam.d + 60;
  const ox = -(inset.l - inset.r) / 2, oy = -(inset.t - inset.b) / 2; G.off = [ox, oy]; c.setViewOffset(G.w, G.h, ox, oy, G.w, G.h); c.updateMatrixWorld(); G.uR.value = .012 + cam.d * .0016;
  G.uC.ctr.value.set(.5 - ox / G.w, .5 + oy / G.h);
}
function piquer(x, y) {
  const c = G.cam; c.setViewOffset(G.w, G.h, G.off[0] + x, G.off[1] + y, 1, 1); G.R.setRenderTarget(G.pickRT); G.R.setClearColor(0, 0); G.R.clear(); G.R.render(G.pickS, c); const b = new Uint8Array(4); G.R.readRenderTargetPixels(G.pickRT, 0, 0, 1, 1, b); G.R.setRenderTarget(null); c.setViewOffset(G.w, G.h, G.off[0], G.off[1], G.w, G.h);
  return b[2] > 128 ? G.parts[b[0] + b[1] * 256] : null;
}
/* position à l'écran d'un point au repos (suit l'organe extrait) */
const _v = new THREE.Vector3();
function ecran(p, ext) { _v.copy(p); if (ext) { const e = etat.extK, s = U.uSS.value, a = U.uAng.value, q = _v.clone().sub(U.uSC.value).multiplyScalar(s), x = Math.cos(a) * q.x + Math.sin(a) * q.z, z = -Math.sin(a) * q.x + Math.cos(a) * q.z; q.set(x, q.y, z).add(U.uSC.value).add(U.uSO.value); _v.lerp(q, e) } const dz = _v.distanceTo(G.cam.position); _v.project(G.cam); return { x: (_v.x * .5 + .5) * G.w, y: (-_v.y * .5 + .5) * G.h, z: dz } }

/* ---------- battement ---------- */
let phase = 0, rr = 1, souffle = 0;
const bosse = (x, a, b, c) => sst(a, b, x) * (1 - sst(b, c, x));
function majVie(dt) {
  const f = (etat.fc / 60) / rr; phase += dt * f; if (phase >= 1) { phase -= 1; rr = etat.fa ? .6 + Math.random() * .9 : .98 + Math.random() * .04; G.surBattement?.() }
  U.uPh.value = phase; U.uBV.value = bosse(phase, .34, .5, .82); U.uBA.value = etat.fa ? .25 + .2 * Math.sin(G.t * 40) : bosse(phase, .1, .24, .4);
  souffle += dt * etat.fr / 60; U.uBr.value = (.5 - .5 * Math.cos(souffle * 6.283)) * (1 + etat.effort * 1.1) * (etat.amp ?? 1);
}
function majSang(dt) {
  if (etat.sang < .005 && !etat.sangT) { etat.sang = 0; G.uB.uK.value = 0; G.blood.visible = false; return }
  const W = G.tW.image.data, base = 1.15 * (etat.fc / 68) ** .85, sys = .35 + 1.75 * bosse(phase, .36, .46, .8), vei = .82 + .3 * U.uBr.value; for (const c of G.codes) { c.sp = lerp(c.sp, c.tsp, dt * 2); c.dn = lerp(c.dn, c.tdn, dt * 2) }
  const R = G.runs; for (let i = 0; i < R.length; i++) { const r = R[i], c = G.codes[r.c]; r.ph += dt * base * (r.a ? lerp(1, sys, clamp(r.r * 40, .25, 1)) : vei) * r.v * (.3 + .7 * c.sp) / r.L; if (r.ph > 4000) r.ph = 0; W[i * 4] = r.ph; W[i * 4 + 1] = c.dn } G.tW.needsUpdate = true;
  etat.sang = lerp(etat.sang, etat.sangT, 1 - Math.exp(-dt * 3)); G.uB.uK.value = etat.sang; G.blood.visible = etat.sang > .01;
}

/* ---------- extraction d'un organe ---------- */
function extraire(ps, o = {}) {
  const set = new Set(ps), b = boite(ps); for (const p of G.parts) if (!set.has(p) && p.e > 0) { p.e = 0; p.te = 0; p.a = 0 }
  U.uSC.value.copy(b.c); etat.ext = set; etat.extB = b; const r = Math.max(b.h, b.w); etat.scale = 1; const th = o.th ?? cam.tth, dir = V3(Math.sin(th), 0, Math.cos(th)); const av = o.sur ? 0 : clamp(1.2 + r * 1.1, 1.4, 5); etat.so = dir.multiplyScalar(av); etat.so.y = o.sur ? 0 : (b.c.y < 3 ? .6 : 0);
  for (const p of ps) p.e = 0; U.uAng.value = 0; U.uSO.value.set(0, 0, 0); etat.extK = 0; etat.xt = 1; etat.spin = reduit || o.sur ? 0 : .38; U.uCutE.value = -9; U.uCutN.value.set(0, 0, 1);
  const R = Math.hypot(b.w, b.h * .6); cadrer(b.c.clone().add(etat.so), Math.max(b.h, R * .7), R, { th, ph: 1.4, pad: 1.12, k: 3.6 });
}
function ranger() { etat.xt = 0; etat.spin = 0; U.uCutE.value = -9; etat.quit = 1; }
function majExt(dt) {
  etat.extK = lerp(etat.extK, etat.xt, 1 - Math.exp(-dt * 4)); if (Math.abs(etat.extK - etat.xt) < .002) etat.extK = etat.xt;
  if (etat.xt) { U.uAng.value += etat.spin * dt; U.uSO.value.lerp(etat.so, 1 - Math.exp(-dt * 4)) } else if (etat.extK > 0) { const t = Math.round(U.uAng.value / 6.283185) * 6.283185; U.uAng.value = lerp(U.uAng.value, t, 1 - Math.exp(-dt * 5)) } else if (etat.ext) { etat.ext = null }
  G.uB.uExt.value = etat.ext ? etat.extK : 0;
}

/* ---------- boucle ---------- */
let tPrec = 0, lent = 0, nf = 0;
function image(now) {
  requestAnimationFrame(image); if (!G.ready || G.stop) return; let dt = Math.min(.05, (now - tPrec) / 1000 || .016); const brut = now - tPrec; tPrec = now; if (document.hidden) return;
  G.t += dt; U.uT.value = G.t % 1000;
  // Qualité constante. Seule exception : si l'appareil peine vraiment, la netteté baisse pendant que le doigt bouge, et revient dès qu'il se lève.
  if (!G.fixe && G.t > 1.2 && brut < 400) { G.ms = lerp(G.ms || 16, brut, .05); const q = G.ms > 38 && cam.drag ? 1.4 : 2; if (cam.drag || G.t - (G.tl || 0) > .25) { if (cam.drag) G.tl = G.t; if (q !== (G.q ?? 2) && devicePixelRatio > 1.4) { G.q = q; taille() } } }
  pas(dt); if (G.plongee?.on) { G.plongee.image(dt); return } rendre(); G.apres?.(dt);
}
function pas(dt) {
  G.avant?.(dt); majVie(dt); etat.ex = lerp(etat.ex, etat.exT, 1 - Math.exp(-dt * 5)); U.uEx.value = etat.ex; if (G.plongee?.on) return;
  majExt(dt); majPieces(dt, G.t); majSang(dt); for (const a of G.arcs) { a.k = lerp(a.k, a.tk, 1 - Math.exp(-dt * 5)); a.m.visible = a.k > .01; a.m.material.uniforms.k.value = a.k } majCam(dt);
}
function rendre() {
  const R = G.R, c = G.cam; R.info.reset(); R.setRenderTarget(G.rt); R.setClearColor(0, 0); R.clear(); R.render(G.scene, c);
  if (G.uC.kA.value > 0) { G.uA.pi.value.copy(c.projectionMatrixInverse); G.uA.pr.value.copy(c.projectionMatrix); R.setRenderTarget(G.rta); R.render(G.ao, G.oc) } R.setRenderTarget(null); R.render(G.comp, G.oc);
}

/* ---------- plongée dans un vaisseau ---------- */
/* grandeurs usuelles de l'adulte au repos : [vitesse moyenne cm/s, pression mmHg, saturation %] */
function mesures(g, mm) {
  const n = g[0], a = g[1];
  if (/Oreillette gauche/.test(n)) return ['8', 98, 'cavité']; if (/Ventricule gauche/.test(n)) return ['120 / 8', 98, 'cavité']; if (/Oreillette droite/.test(n)) return ['4', 72, 'cavité']; if (/Ventricule droit/.test(n)) return ['25 / 4', 72, 'cavité'];
  if (a === 'c') return /alvéoles/.test(n) ? ['10', null, 'cap'] : /foie/.test(n) ? ['5', 65, 'sin'] : /rein/.test(n) ? ['50', 97, 'cap'] : ['30 à 15', null, 'cap']; if (a === 'c0') return ['5', 65, 'sin'];
  if (/ulmon|poumon|lingul/.test(n) || /segmentaire|lobaire/.test(n)) return a === 'a' ? ['8', 98] : ['25 / 10', 72]; if (/porte|mésentérique|splénique|colique|jéjunal|sigmoïde/.test(n) && a === 'v') return ['5 à 10', 80]; if (/rénale/.test(n) && a === 'v') return ['5', 85]; if (/Sinus coronaire|du cœur/.test(n)) return ['5', 30];
  if (a === 'a') return [mm > 5 ? '120 / 78' : mm > 2.4 ? '115 / 75' : mm > 1.2 ? '100 / 70' : '80 / 60', 98]; return [/cave/.test(n) ? '2 à 6' : mm > 6 ? '4 à 8' : '8 à 15', 72];
}
function vitesse(g, mm) { if (g[1] === 'c') return '0,05 à 0,1 cm/s'; if (g[1] === 'c0') return '0,05 cm/s'; if (/Oreil|Ventr/.test(g[0])) return 'remplissage puis éjection'; const v = g[1] === 'a' ? (/orte|Tronc pulm/.test(g[0]) ? 20 : mm > 5 ? 30 : mm > 2.5 ? 20 : mm > 1.2 ? 12 : 6) : /cave/.test(g[0]) ? 15 : mm > 6 ? 12 : mm > 2.5 ? 7 : 3; return '≈ ' + v + ' cm/s' }
function creerPlongee() {
  const sc = new THREE.Scene(), cm = new THREE.PerspectiveCamera(74, 1, .02, 90), P = { on: false, u: 0, v: 1, lx: 0, ly: 0 }; const K = 17;
  const uni = { uT: U.uT, uPh: U.uPh, uOn: { value: 1 }, uPar: { value: 0 } };
  const wall = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: uni, vertexShader: `attribute float ox,rr;attribute vec2 st;varying vec3 w,n,v,tt;varying float o,R;varying vec2 s;uniform float uPh,uOn;attribute vec3 tg;void main(){o=ox;w=position;s=st;R=rr;vec3 p=position+normal*rr*.055*exp(-uPh*4.)*step(.5,ox)*uOn;vec4 m=modelViewMatrix*vec4(p,1.);v=m.xyz;gl_Position=projectionMatrix*m;n=mat3(modelViewMatrix)*normal;tt=mat3(modelViewMatrix)*tg;}`, fragmentShader: `varying vec3 w,n,v,tt;varying float o,R;varying vec2 s;uniform float uT;${NOISE}
/* cellules endothéliales : allongées dans le sens du courant */
vec3 cel(vec2 p){vec2 i=floor(p),f=fract(p);float a=9.,b=9.;vec2 c0=vec2(0.);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(float(x),float(y));vec2 q=i+g;float h=fract(sin(dot(q,vec2(127.1,311.7)))*43758.5),k=fract(sin(dot(q,vec2(269.5,183.3)))*43758.5);vec2 r=g+vec2(h,k)*.72+.14-f;float d=dot(r,r);if(d<a){b=a;a=d;c0=r;}else if(d<b)b=d;}return vec3(sqrt(b)-sqrt(a),c0);}
void main(){float d=length(v);vec2 e=vec2(s.x*1.15,s.y*max(5.,floor(R*15.)));e.y=mod(e.y,max(5.,floor(R*15.)));vec3 c=cel(vec2(e.x+.35*sin(e.y),e.y));float jo=smoothstep(.0,.13,c.x),no=exp(-dot(c.yz*vec2(1.,1.6),c.yz*vec2(1.,1.6))*26.);
float g=ns(w*17.),b=ns(w*4.);vec3 a=mix(vec3(.105,.026,.080),vec3(.23,.024,.018),o)*(.55+.55*b+.30*g);a*=.62+.38*jo;a=mix(a,a*vec3(1.75,1.35,1.25),no*.55);vec3 N=normalize(-n);vec3 V=normalize(-v);
float fo=o>.5?.10*sin(s.y*6.2832*9.+b*2.)*smoothstep(.75,1.1,R):0.;float h=no*.050+jo*.030+g*.012+fo*.5;vec3 dx=dFdx(v),dy=dFdy(v);vec3 r1=cross(dy,N),r2=cross(N,dx);float dt=dot(dx,r1);N=normalize(abs(dt)*N-sign(dt)*(dFdx(h)*r1+dFdy(h)*r2)*clamp(1.5-d*.10,0.,1.));
float li=1./(1.+d*d*.050);vec3 L=normalize(V+vec3(.25,.45,0.));float nv=max(0.,dot(N,V));vec3 k=a*(.06+1.85*max(0.,dot(N,L))*li)+mix(vec3(.55,.45,.85),vec3(1.,.58,.42),o)*pow(max(0.,dot(N,normalize(L+V))),38.)*.30*li+a*pow(1.-nv,2.)*.7*li;vec3 f=mix(vec3(.012,.005,.020),vec3(.045,.005,.005),o);k=mix(f,k,exp(-d*.125));k=k/(k+.62)*1.45;gl_FragColor=vec4(pow(k,vec3(1./2.2)),1.);}` }));
  wall.frustumCulled = false; sc.add(wall);
  /* globule rouge : profil biconcave mesuré par Evans et Fung (1972) */
  const profil = m => { const o = []; for (let i = 0; i <= m; i++) { const r = Math.sin(i / m * Math.PI / 2), z = .5 * Math.sqrt(Math.max(0, 1 - r * r)) * (.207 + 2.003 * r * r - 1.123 * r ** 4) * 1.02; o.push(new THREE.Vector2(r, z)) } for (let i = m - 1; i >= 0; i--) o.push(new THREE.Vector2(o[i].x, -o[i].y)); return o };
  const matC = new THREE.ShaderMaterial({ uniforms: uni, side: THREE.DoubleSide, vertexShader: `varying vec3 n,v,c;varying float rd;uniform float uPar;void main(){c=instanceColor;vec3 p=position;float r=length(p.xz);rd=r;vec3 nn=normal;p.y+=uPar*(.85*r*r-.30);nn=normalize(nn-vec3(p.x,0.,p.z)*uPar*1.7*nn.y);p.xz*=1.-.24*uPar;vec4 m=modelViewMatrix*instanceMatrix*vec4(p,1.);v=m.xyz;n=mat3(modelViewMatrix*instanceMatrix)*nn;gl_Position=projectionMatrix*m;}`, fragmentShader: `varying vec3 n,v,c;varying float rd;void main(){vec3 N=normalize(n),V=normalize(-v);if(dot(N,V)<0.)N=-N;vec3 L=normalize(vec3(-.4,.8,.7));float d=max(0.,dot(N,L)*.8+.2);float q=length(v);float li=1./(1.+q*q*.040);float f=1.-abs(dot(N,V));vec3 k=c*(.14+1.35*d)*(.38+li)*mix(.78,1.08,smoothstep(.15,.75,rd));k+=c*vec3(1.35,.42,.30)*pow(f,2.2)*1.25*li;vec3 H=normalize(L+V);k+=vec3(1.,.82,.74)*pow(max(0.,dot(N,H)),58.)*.50*li;k+=vec3(.9,.55,.5)*smoothstep(.30,.75,reflect(-V,N).y)*.055*li;k=mix(vec3(.028,.004,.007),k,exp(-q*.105));k=k/(k+.62)*1.45;gl_FragColor=vec4(pow(k,vec3(1./2.2)),1.);}` });
  const NP = 130, NL = 560, NC = NP + NL, NB = 7, NQ = 70; const mk = (g, m, n) => { const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; sc.add(o); return o };
  const pres = mk(new THREE.LatheGeometry(profil(13), 30), matC, NC), loin = mk(new THREE.LatheGeometry(profil(6), 13), matC, NC); const cc = new THREE.Color(); for (const m of [pres, loin]) for (let i = 0; i < NC; i++) m.setColorAt(i, cc);
  const wbc = mk(new THREE.IcosahedronGeometry(1, 6), new THREE.ShaderMaterial({ uniforms: uni, vertexShader: `varying vec3 n,v,p0;${NOISE}uniform float uT;float H(vec3 q){return .20*(ns(q*3.2+uT*.25)-.5)+.11*pow(1.-abs(2.*ns(q*7.)-1.),2.);}void main(){vec3 q=normalize(position);p0=q;float e=.03;vec3 t=normalize(cross(q,vec3(.3,1.,.2))),b=cross(q,t);float h=H(q);vec3 a=q*(1.+h),a1=normalize(q+t*e)*(1.+H(normalize(q+t*e))),a2=normalize(q+b*e)*(1.+H(normalize(q+b*e)));vec3 nn=normalize(cross(a1-a,a2-a));if(dot(nn,q)<0.)nn=-nn;vec4 m=modelViewMatrix*instanceMatrix*vec4(a,1.);v=m.xyz;n=mat3(modelViewMatrix*instanceMatrix)*nn;gl_Position=projectionMatrix*m;}`, fragmentShader: `varying vec3 n,v,p0;${NOISE}void main(){vec3 N=normalize(n),V=normalize(-v);float d=max(0.,dot(N,normalize(vec3(-.4,.8,.7))));float f=1.-abs(dot(N,V));float nu=smoothstep(.45,.62,ns(p0*1.7+4.));vec3 a=mix(vec3(.82,.80,.90),vec3(.50,.40,.74),nu*.65);vec3 k=a*(.25+.85*d)+vec3(.50,.40,.80)*pow(f,2.)*.8;k*=.58;k=mix(vec3(.02,.004,.01),k,exp(-length(v)*.10));gl_FragColor=vec4(pow(k,vec3(1./2.2)),1.);}` }), NB);
  const plq = mk(new THREE.SphereGeometry(1, 12, 8), new THREE.ShaderMaterial({ uniforms: uni, vertexShader: `varying vec3 n,v;void main(){vec4 m=modelViewMatrix*instanceMatrix*vec4(position*vec3(1.,.42,1.),1.);v=m.xyz;n=mat3(modelViewMatrix*instanceMatrix)*normal;gl_Position=projectionMatrix*m;}`, fragmentShader: `varying vec3 n,v;void main(){vec3 N=normalize(n),V=normalize(-v);float d=max(0.,dot(N,normalize(vec3(-.4,.8,.7))));vec3 k=vec3(.74,.56,.40)*(.25+.9*d)+vec3(.6,.4,.5)*pow(1.-abs(dot(N,V)),2.)*.5;k*=.55;k=mix(vec3(.02,.004,.01),k,exp(-length(v)*.11));gl_FragColor=vec4(pow(k,vec3(1./2.2)),1.);}` }), NQ);
  /* valvules veineuses : deux nids de pigeon face à face */
  const valv = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: uni, vertexShader: `attribute float fl;attribute vec3 vers;varying vec3 n,v;varying float f;uniform float uT;void main(){f=fl;vec3 p=position+vers*fl*fl*(.16+.10*sin(uT*2.4));vec4 m=modelViewMatrix*vec4(p,1.);v=m.xyz;n=mat3(modelViewMatrix)*normal;gl_Position=projectionMatrix*m;}`, fragmentShader: `varying vec3 n,v;varying float f;void main(){vec3 N=normalize(n),V=normalize(-v);if(dot(N,V)<0.)N=-N;float d=max(0.,dot(N,normalize(vec3(-.3,.7,.8))));float q=length(v);vec3 k=vec3(.17,.050,.115)*(.20+1.1*d)/(1.+q*q*.03)+vec3(.5,.28,.42)*pow(1.-abs(dot(N,V)),2.5)*.22+vec3(.34,.16,.24)*smoothstep(.90,1.,f)*.30;k=mix(vec3(.012,.005,.020),k,exp(-q*.125));k=k/(k+.62)*1.45;gl_FragColor=vec4(pow(k,vec3(1./2.2)),1.);}` })); valv.frustumCulled = false; sc.add(valv);
  const rnd = Array.from({ length: NC + NB + NQ }, (_, i) => ({ d: Math.random(), a: Math.random() * 6.28, r: Math.sqrt(Math.random()), s: .92 + Math.random() * .16, q: new THREE.Quaternion().random(), w: V3(Math.random() - .5, Math.random() - .5, Math.random() - .5).normalize(), v: Math.random() * 1.1 + .25 })); let N = 1500;
  P.ouvrir = id => {
    const a = G.flux.find(f => f.id === id), b = G.flux.find(f => f.id === 'poumon0'); const pts = [], tag = [], ray = [], dec = V3(0, 0, 0); let av = null; const add = f => { const n = f.p.length / 3; av = null; for (let k = 0; k < n; k++) { const u = k / (n - 1), g = f.g.find(g => u <= g[3]) || f.g.at(-1); const q = V3(f.p[k * 3], f.p[k * 3 + 1], f.p[k * 3 + 2]).multiplyScalar(K); /* le capillaire est étiré pour qu'on ait le temps d'y passer */ if (g[1][0] === 'c' && av) { const m = Math.max(1, 17 / Math.max(1, (g[3] - g[2]) * f.L / 100 * K)); dec.addScaledVector(q.clone().sub(av), m - 1) } av = q.clone(); q.add(dec); if (pts.length && pts.at(-1).distanceTo(q) < .15) continue; if (pts.length && g[1][0] === 'c') { const p0 = pts.at(-1).clone(), d = p0.distanceTo(q), c = Math.max(1, Math.round(d / 2.2)); for (let j = 1; j < c; j++) { pts.push(p0.clone().lerp(q, j / c).add(V3(Math.sin(pts.length * 1.7), Math.cos(pts.length * 1.3), Math.sin(pts.length * .9)).multiplyScalar(.55))); tag.push(g); ray.push(f.q[k]) } } pts.push(q); tag.push(g); ray.push(f.q[k]) } };
    add(a); if (!/^poumon/.test(id)) add(b); for (let it = 0; it < 14; it++) for (let i = 1; i < pts.length - 1; i++) pts[i].lerp(pts[i - 1].clone().add(pts[i + 1]).multiplyScalar(.5), .5);
    const cu = new THREE.CatmullRomCurve3(pts, false, 'centripetal'); cu.arcLengthDivisions = 1500; const L = cu.getLength(); N = Math.round(clamp(L * 3.4, 700, 2200)); P.C = cu.getSpacedPoints(N); P.L = L;
    const ut = P.C.map((_, i) => cu.getUtoTmapping(i / N) * (pts.length - 1)); P.tag = ut.map(u => tag[clamp(Math.round(u), 0, tag.length - 1)]); P.mm = ut.map(u => ray[clamp(Math.round(u), 0, ray.length - 1)] * 2); P.segs = []; P.tag.forEach((g, i) => { if (!P.segs.length || P.segs.at(-1).g !== g) P.segs.push({ g, a: i / N, b: i / N }); P.segs.at(-1).b = (i + 1) / N });
    /* le calibre à l'écran suit le vrai calibre, en échelle comprimée */
    let r = P.tag.map((g, i) => /Oreil|Ventr/.test(g[0]) ? 2.1 : g[1][0] === 'c' ? .40 : clamp(.62 + .43 * Math.sqrt(P.mm[i] / 2.2), .68, 1.75)), ox = P.tag.map(g => g[1] === 'a' ? 1 : g[1] === 'v' || g[1] === 'c0' ? 0 : null);
    for (let i = 0; i <= N; i++) if (ox[i] == null) { const s = P.segs.find(s => i / N >= s.a && i / N < s.b) || P.segs.at(-1), w = (i / N - s.a) / (s.b - s.a), av = /alvéoles/.test(s.g[0]) ? 0 : 1; ox[i] = av ? 1 - w : w }
    const liss = (a, n) => { for (let k = 0; k < n; k++) a = a.map((x, i) => (x * 2 + (a[i - 1] ?? x) + (a[i + 1] ?? x)) / 4); return a }; r = liss(r, 24); ox = liss(ox, 8); P.r = r; P.ox = ox;
    P.T = P.C.map((p, i) => (P.C[Math.min(N, i + 1)].clone().sub(P.C[Math.max(0, i - 1)])).normalize()); P.N = []; let n = Math.abs(P.T[0].y) > .9 ? V3(1, 0, 0) : V3(0, 1, 0); for (let i = 0; i <= N; i++) { n = n.clone().addScaledVector(P.T[i], -n.dot(P.T[i])).normalize(); P.N.push(n) } P.B = P.T.map((t, i) => t.clone().cross(P.N[i]));
    const M = 32, A = [], O = [], I = [], NN = [], RR = [], ST = [], TG = [], ds = L / N; for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) { const a = j / M * 6.28318, q = P.N[i].clone().multiplyScalar(Math.cos(a)).addScaledVector(P.B[i], Math.sin(a)); const e = r[i] * (1 + (ox[i] < .5 ? .10 : .035) * Math.sin(a * 2 + i * .05) + .025 * Math.sin(i * .21)); const p = P.C[i].clone().addScaledVector(q, e); A.push(p.x, p.y, p.z); NN.push(q.x, q.y, q.z); O.push(ox[i]); RR.push(r[i]); ST.push(i * ds, j / M); TG.push(P.T[i].x, P.T[i].y, P.T[i].z); if (i < N && j < M) { const v = i * (M + 1) + j; I.push(v, v + 1, v + M + 1, v + 1, v + M + 2, v + M + 1) } } P.M = M;
    const g = new THREE.BufferGeometry(), f = (k, a, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); f('position', A, 3); f('normal', NN, 3); f('ox', O, 1); f('rr', RR, 1); f('st', ST, 2); f('tg', TG, 3); g.setIndex(I); wall.geometry.dispose(); wall.geometry = g;
    /* valvules : dans les veines des membres seulement */
    const vA = [], vI = [], vF = [], vV = []; let der = -9; for (let i = 20; i < N - 20; i++) { const t = P.tag[i]; if (t[1] !== 'v' || !/saph|fémor|poplit|tibial|plantaire|fibulaire|brachial|radiale|ulnaire|céphalique$|basilique|axillaire|digital|perforante/i.test(t[0]) || /cave|iliaque/.test(t[0]) || i * ds - der < 11) continue; der = i * ds; const l = Math.round(1.5 * r[i] / ds); for (const s of [0, 1]) { const b0 = vA.length / 3; for (let u = 0; u <= 7; u++) for (let w = 0; w <= 12; w++) { const an = s * 3.14159 + (w / 12 - .5) * 3.05, k = Math.min(N, i + Math.round(l * u / 7 * (.55 + .45 * Math.cos((w / 12 - .5) * 2.4)))), q = P.N[k].clone().multiplyScalar(Math.cos(an)).addScaledVector(P.B[k], Math.sin(an)), di = P.N[k].clone().multiplyScalar(Math.cos(s * 3.14159)).addScaledVector(P.B[k], Math.sin(s * 3.14159)); const p = P.C[k].clone().addScaledVector(q, r[k] * .985); vA.push(p.x, p.y, p.z); vF.push(u / 7); const h = -r[k] * 1.15 * Math.max(0, Math.cos((w / 12 - .5) * 3.05)); vV.push(di.x * h, di.y * h, di.z * h); if (u < 7 && w < 12) { const o = b0 + u * 13 + w; vI.push(o, o + 1, o + 13, o + 1, o + 14, o + 13) } } } }
    const h = new THREE.BufferGeometry(); if (vA.length) { const p2 = vA.map((x, j) => x + vV[j] * vF[Math.floor(j / 3)] ** 2 * .21); h.setAttribute('position', new THREE.Float32BufferAttribute(p2, 3)); h.setIndex(vI); h.computeVertexNormals(); h.setAttribute('position', new THREE.Float32BufferAttribute(vA, 3)); h.setAttribute('fl', new THREE.Float32BufferAttribute(vF, 1)); h.setAttribute('vers', new THREE.Float32BufferAttribute(vV, 3)) } valv.geometry.dispose(); valv.geometry = h; valv.visible = vA.length > 0; P.valves = vA.length;
    P.u = .002; P.on = true; P.lx = P.ly = 0; P.vv = 1;
  };
  const at = (arr, u) => { const t = clamp(u, 0, .9999) * N, i = Math.floor(t), w = t - i; return arr[i].clone().lerp(arr[i + 1], w) }, num = (a, u) => { const t = clamp(u, 0, .9999) * N, i = Math.floor(t); return lerp(a[i], a[i + 1], t - i) };
  const M4 = new THREE.Matrix4(), S3 = V3(1, 1, 1), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), Y = V3(0, 1, 0); const look = V3(0, 0, 0);
  P.image = dt => {
    const i0 = clamp(P.u) * N | 0, ta = P.tag[i0], cap = ta[1][0] === 'c', pas = P.pause ? 0 : P.v; const ia = Math.max(0, Math.floor((P.u - 16 / P.L) * N)), ib = Math.min(N, Math.ceil((P.u + 32 / P.L) * N)); wall.geometry.setDrawRange(ia * P.M * 6, (ib - ia) * P.M * 6);
    /* artère : à-coups du pouls ; veine : courant presque continu ; capillaire : très lent */
    const ar = num(P.ox, P.u) > .5 && !cap ? 1 : 0, pul = ar ? .35 + 1.75 * bosse(phase, .36, .46, .8) : .85 + .2 * U.uBr.value; P.vv = lerp(P.vv ?? 1, cap ? .30 : ar ? 1.15 : .72, dt * 2); P.par = lerp(P.par || 0, cap ? 1 : 0, dt * 2.4); uni.uPar.value = P.par * .85; P.u += dt * 6 * pul * pas * P.vv / P.L * (etat.fc / 68); if (P.u >= .985) P.u = .002;
    const win = 24 / P.L, c = at(P.C, P.u), f = at(P.C, P.u + 2.6 / P.L), T0 = at(P.T, P.u), N0 = at(P.N, P.u), B0 = at(P.B, P.u); const R0 = num(P.r, P.u), sw = R0 * .14 * (1 - P.par * .6); c.addScaledVector(N0, Math.sin(G.t * .5) * sw + P.par * R0 * .42).addScaledVector(B0, Math.cos(G.t * .37) * sw); cm.position.copy(c); if (!P.init) { look.copy(f); P.init = 1 } look.lerp(f, 1 - Math.exp(-dt * 9)); cm.up.lerp(N0, dt * 1.2).normalize(); cm.lookAt(look); if (P.lx || P.ly) { cm.rotateY(P.lx); cm.rotateX(P.ly) } cm.aspect = G.w / G.h; cm.fov = cm.aspect < 1 ? 82 : 68; cm.updateProjectionMatrix();
    let np = 0, nl = 0, nw = 0, nq = 0; const op = P.pause ? 0 : 1;
    for (let i = 0; i < rnd.length; i++) {
      const e = rnd[i], bl = i >= NC && i < NC + NB, pq = i >= NC + NB; const u = P.u + (e.d - .10) * win; const R = num(P.r, u); if (u > .999 || u < 0) { e.d = Math.random(); continue }
      const kc = P.tag[clamp(u) * N | 0][1][0] === 'c' ? 1 : 0; e.k = lerp(e.k ?? kc, kc, Math.min(1, dt * 3)); if (kc && !bl && !pq && i % 9) { if (e.k > .5) { e.d = (e.d + dt * .02) % 1; continue } } if (kc && bl) continue;
      /* profil parabolique : rapide au centre, lent près de la paroi ; blancs et plaquettes roulent contre la paroi */
      const ro = bl ? (ar ? .5 : .74) : pq ? .86 + .06 * Math.sin(e.a * 7) : .84 * e.r * (1 - e.k), vit = (bl ? .28 : pq ? .45 : 1.45 * (1 - .82 * ro * ro)) - 1; e.d += op * dt * 6 * pul * P.v * P.vv * vit * (1 - e.k) / 24; if (e.d > 1) e.d -= 1; else if (e.d < 0) e.d += 1;
      const p = at(P.C, u).addScaledVector(at(P.N, u), Math.cos(e.a) * R * ro).addScaledVector(at(P.B, u), Math.sin(e.a) * R * ro); const dc = p.distanceTo(cm.position); let s = (bl ? .30 : pq ? .052 : .170) * e.s * Math.min(1, Math.max(0, (dc - .34) * 2.4)) * Math.min(1, (1 - Math.abs(e.d - .5) * 2) * 9); if (s < .004) continue;
      Q.setFromAxisAngle(e.w, op * dt * e.v * (1 - e.k) * (ar ? 1 : .7)); e.q.premultiply(Q); Q2.copy(e.q); if (e.k > .02) { Q.setFromUnitVectors(Y, at(P.T, u).negate()); Q2.slerp(Q, e.k) } S3.setScalar(s); M4.compose(p, Q2, S3);
      if (bl) wbc.setMatrixAt(nw++, M4); else if (pq) plq.setMatrixAt(nq++, M4); else { const o = num(P.ox, u), h = .9 + .2 * ((i * 37 % 100) / 100); cc.setRGB(lerp(.185, .46, o) * h, lerp(.009, .017, o) * h, lerp(.030, .012, o) * h); if (dc < 4.6 && np < 260) { pres.setMatrixAt(np, M4); pres.setColorAt(np++, cc) } else { loin.setMatrixAt(nl, M4); loin.setColorAt(nl++, cc) } }
    }
    pres.count = np; loin.count = nl; wbc.count = nw; plq.count = nq; for (const m of [pres, loin, wbc, plq]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.visible = m.count > 0 }
    const Rr = G.R; Rr.info.reset(); Rr.setRenderTarget(null); Rr.setClearColor(0x120406, 1); Rr.clear(); Rr.render(sc, cm); P.sur?.(ta, num(P.ox, P.u), P.u, P.mm[i0]);
  };
  return P;
}
