// Tela inicial ao vivo: a casa da mata à noite, com a câmera rente ao barro, chuva, respingos e reflexos do próprio jogo.
// Não cria luz nova (isso obrigaria a refazer os materiais ao começar): usa as luzes do jogo em outro lugar e devolve tudo na saída.
import * as T from 'three';
import { glob, rr, lerp } from './base.js';
import { altura } from './terreno.js';
import { clareira, bandos } from './bando.js';
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export function criaMenu(X) { const { E, cam, cena } = X, M = { on: false }; let t = 0, ant = null, cortados = [], casa = null, junta = 0;
  // tira só o mato que fica em cima da lente e no caminho de barro
  const caminho = (x, z) => { const dx = 3 - x, dz = z + 3.3; return Math.hypot(dx, dz) < 1.6 || dx > 0 && dx < 4.6 && dz > -(.35 + dx * .42) && dz < .3 + dx * .26; };
  M.entra = () => { if (M.on) return; casa = X.casas[0]; const l = X.lanterna; ant = { cor: l.color.clone(), alvo: l.target.position.clone(), pen: l.penumbra, dec: l.decay, dist: l.distance, ang: l.angle }; M.on = true; document.body.classList.add('menu'); clareira.f = caminho; for (const b of bandos) b.x = 1e9;
    cena.traverse(o => { if (!o.isInstancedMesh || !o.instanceColor || o.instanceMatrix.usage === T.DynamicDrawUsage) return; const m = o.instanceMatrix.array; let c = null; for (let i = 0; i < m.length; i += 16) if (caminho(m[i + 12], m[i + 14])) { c ||= m.slice(); for (let k = 0; k < 11; k++) m[i + k] = 0; } if (c) { cortados.push([o, c]); o.instanceMatrix.needsUpdate = true; } }); };
  M.sai = () => { if (!M.on) return; for (const z of X.Zu.lista) z.g.visible = true; M.on = false; X.C.up.mx.value = 1; document.body.classList.remove('menu'); clareira.f = null; for (const b of bandos) b.x = 1e9; for (const [o, c] of cortados) { o.instanceMatrix.array.set(c); o.instanceMatrix.needsUpdate = true; } cortados = []; const l = X.lanterna; l.color.copy(ant.cor); l.target.position.copy(ant.alvo); l.target.updateMatrixWorld(); l.penumbra = ant.pen; l.decay = ant.dec; l.distance = ant.dist; l.angle = ant.ang; for (const v of glob.pl) v.set(0, -99, 0, 0); X.H.raiz.visible = true; X.restaura(); };
  const olho = V(3, .36, -3.3), alvo = V(-8, 1.75, -3.4), q = V();
  M.passo = (dt, C, pos) => { t += dt; const pe = innerHeight > innerWidth, cl = 1 + .035 * Math.sin(t * 7.1) * Math.sin(t * 2.3) - (Math.sin(t * .9) > .985 ? .35 * Math.random() : 0), noite = C.noite ?? 1;
    // respiração da câmera
    cam.position.set(olho.x + Math.sin(t * .23) * .05, olho.y + Math.sin(t * .31) * .018, olho.z + Math.sin(t * .17) * .10); q.copy(alvo); q.y += pe ? .9 : 0; cam.up.set(0, 1, 0); cam.lookAt(q); cam.fov = pe ? 74 : 52; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    X.H.raiz.visible = false; for (const k in X.Mao.M) X.Mao.M[k].visible = false; for (const z of X.Zu.lista) z.g.visible = false;
    if (noite > .5) { const K = C.chuva, w = casa.paraMundo; cena.fog.color.lerp(X.corMenu, .9); const u = C.ceu.material.uniforms; u.topo.value.set(.005, .010, .020); u.hor.value.set(.022, .038, .062); u.neb.value.set(.013, .022, .036); C.dir.set(-14, 9, -12).normalize(); C.forca = 1.05; X.sol.intensity = 1.05; X.sol.color.setRGB(.42, .62, 1); C.ug.cor.value.multiplyScalar(1 + 5 * K); }
    { const w = casa.paraMundo, lc = X.luzCasa, [cx, cz] = w(0, 1.2); lc.position.set(cx, casa.F2 + .35, cz); lc.color.setRGB(1, .33, .07); lc.intensity = (X.Q.movel ? 105 : 80) * cl * noite; lc.distance = 11; const [ax, az] = w(0, 5.6); const l = X.lanterna, [bx, bz] = w(-.3, 11.5); l.position.set(ax, casa.F1 + 2.35, az); l.target.position.set(bx, 0, bz); l.target.updateMatrixWorld(); l.color.setRGB(1, .60, .27); l.intensity = (X.Q.movel ? 34 : 20) * cl * noite; l.angle = .95; l.penumbra = .9; l.decay = 1.3; l.distance = 22; const P = [[-2.8, 4.7, 1.5], [2.8, 4.7, 1.5], [-2.8, 4.6, 4.3], [2.8, 4.6, 4.3]]; for (let i = 0; i < Math.min(4, glob.pl.length); i++) { const [x, z] = w(P[i][0], P[i][1]); glob.pl[i].set(x, P[i][2] + .3, z, .34 * cl * noite); glob.pc[i].set(1, .46, .15); } }
    C.ug.lp.value.copy(X.lanterna.position); C.ug.ld.value.copy(X.lanterna.target.position).sub(X.lanterna.position).normalize(); C.ug.lf.value = .0;
    C.up.mx.value = 1 + 8 * noite;
    // respingos na lama e na água, mais perto da câmera
    junta += dt * (X.Q.movel ? 420 : 700) * C.chuva; while (junta > 1) { junta--; const d = .8 + Math.pow(Math.random(), 1.4) * 8, a = Math.PI + (Math.random() - .5) * 1.5, x = olho.x + Math.cos(a) * d, z = olho.z + Math.sin(a) * d; C.solta(x, altura(x, z) + .015, z, 0, 0, 0, rr(.20, .30), 0, rr(.10, .19)); }
    const U = pos.fim.uniforms; U.k.value = 0; U.e.value = 1.7 * C.exp; U.nv.value = .35 * noite; U.df.value = .020 * noite; pos.raios = .22; };
  return M; }
