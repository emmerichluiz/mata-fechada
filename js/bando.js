// Bando: milhares de plantas guardadas em blocos; só as que estão perto e à frente da câmera vão para a placa de vídeo
import * as T from 'three';
const TB = 16, todos = new Set(), F = new T.Vector3();
// clareira temporária: na abertura, o capim não tapa a câmera
export const clareira = { x: 0, z: 0, r: 0, x2: 0, z2: 0, r2: 0 };
// onde uma explosão ou o fogo comeu o capim: x, z, raio
export const queimados = Array.from({ length: 4 }, () => new T.Vector3(0, 0, 0)); let nQm = 0; export const queimaCapim = (x, z, r) => { const q = queimados[nQm++ % 4]; q.set(x, z, r); };
// dentro do carro, o mato não atravessa a cabine
export const cabine = { r2: .3 };
export class Bando {
  // partes: [{g: geometria, m: material, sombra}], alc: alcance em metros, perto: raio que aparece mesmo atrás da câmera (sombras)
  constructor(cena, partes, o) { Object.assign(this, { alc: 60, perto: 16, max: 600, cor: false, dens: 1, raio: 3 }, o); this.mole = !!this.some; this.cel = new Map(); this.total = 0;
    this.im = new T.InstancedBufferAttribute(new Float32Array(this.max * 16), 16); this.im.setUsage(T.DynamicDrawUsage); if (this.cor) { this.ic = new T.InstancedBufferAttribute(new Float32Array(this.max * 3), 3); this.ic.setUsage(T.DynamicDrawUsage); }
    this.q = partes.map(p => { const q = new T.InstancedMesh(p.g, p.m, 1); q.instanceMatrix = this.im; if (this.cor) q.instanceColor = this.ic; q.count = 0; q.castShadow = !!p.sombra; q.receiveShadow = p.recebe !== false; q.frustumCulled = false; q.userData.refl = !!this.refl; cena.add(q); return q; }); this.x = 1e9; todos.add(this); }
  add(m, cor, chave) { const e = m.elements || m, k = chave ?? (Math.floor(e[12] / TB) + '_' + Math.floor(e[14] / TB)); let c = this.cel.get(k); if (!c) this.cel.set(k, c = { m: [], c: [], x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 }); if (!Array.isArray(c.m)) { c.m = Array.from(c.m); c.c = Array.from(c.c); } for (let i = 0; i < 16; i++) c.m.push(e[i]); if (this.cor) c.c.push(cor.r, cor.g, cor.b); c.x0 = Math.min(c.x0, e[12]); c.x1 = Math.max(c.x1, e[12]); c.z0 = Math.min(c.z0, e[14]); c.z1 = Math.max(c.z1, e[14]); this.total++; this.x = 1e9; }
  filtra(ok) { for (const c of this.cel.values()) { const m = c.m, L = m.length / 16; let f = 0; for (let i = 0; i < L; i++) if (!ok(m[i * 16 + 12], m[i * 16 + 14])) { f = 1; break; } if (!f) continue; const a = [], q = []; for (let i = 0; i < L; i++) if (ok(m[i * 16 + 12], m[i * 16 + 14])) { for (let k = 0; k < 16; k++) a.push(m[i * 16 + k]); if (this.cor) q.push(c.c[i * 3], c.c[i * 3 + 1], c.c[i * 3 + 2]); } c.m = a; c.c = q; } this.x = 1e9; }
  tira(k) { if (this.cel.delete(k)) this.x = 1e9; }
  passo(cam, yaw, abre) { const X = cam.position.x, Z = cam.position.z; let dy = Math.abs(yaw - this.yaw); if (!clareira.r && dy < .05 && Math.hypot(X - this.x, Z - this.z) < .5) return; this.x = X; this.z = Z; this.yaw = yaw; const fx = -Math.sin(yaw), fz = -Math.cos(yaw), co = Math.cos(abre), R = this.alc, R2 = R * R, P2 = this.perto * this.perto, r = this.raio, A = this.im.array, B = this.ic?.array, de = this.dens; let n = 0;
    for (const c of this.cel.values()) { const qx = Math.max(c.x0 - X, 0, X - c.x1), qz = Math.max(c.z0 - Z, 0, Z - c.z1); if (qx * qx + qz * qz > R2) continue; const mx = (c.x0 + c.x1) / 2 - X, mz = (c.z0 + c.z1) / 2 - Z, mr = Math.hypot(c.x1 - c.x0, c.z1 - c.z0) / 2 + this.perto; if (mx * fx + mz * fz < -mr) continue; if (!(c.m instanceof Float32Array)) { c.m = new Float32Array(c.m); c.c = new Float32Array(c.c); }
      const m = c.m, L = Math.ceil(m.length / 16 * de) * 16; for (let i = 0; i < L; i += 16) { const dx = m[i + 12] - X, dz = m[i + 14] - Z, d2 = dx * dx + dz * dz; if (d2 > R2 || this.mole && d2 < cabine.r2) continue; if (clareira.r && this.mole && (Math.hypot(m[i + 12] - clareira.x, m[i + 14] - clareira.z) < clareira.r || Math.hypot(m[i + 12] - clareira.x2, m[i + 14] - clareira.z2) < clareira.r2)) continue; if (d2 > P2) { const d = Math.sqrt(d2); if (dx * fx + dz * fz < d * co - r) continue; }
        if (n >= this.max) break; const j = n * 16; for (let k = 0; k < 16; k++) A[j + k] = m[i + k]; if (this.some && d2 > R2 * .6) { const s = Math.max(.02, (1 - Math.sqrt(d2) / R) / .2254); A[j + 4] *= s; A[j + 5] *= s; A[j + 6] *= s; } if (B) { const u = i / 16 * 3; B[n * 3] = c.c[u]; B[n * 3 + 1] = c.c[u + 1]; B[n * 3 + 2] = c.c[u + 2]; } n++; } }
    for (const q of this.q) { q.count = n; q.visible = n > 0; } this.im.clearUpdateRanges(); this.im.addUpdateRange(0, n * 16); this.im.needsUpdate = true; if (B) { this.ic.clearUpdateRanges(); this.ic.addUpdateRange(0, n * 3); this.ic.needsUpdate = true; } }
  solta() { todos.delete(this); this.cel.clear(); for (const q of this.q) q.removeFromParent(); }
}
export const bandos = todos;
export function passaBandos(cam) { cam.getWorldDirection(F); const yaw = Math.atan2(-F.x, -F.z), v = Math.tan(cam.fov * Math.PI / 360) * cam.aspect, ab = Math.min(2.6, Math.atan(v) + .16 + Math.abs(F.y) * .5); for (const b of todos) b.passo(cam, yaw, ab); }
