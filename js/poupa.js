// Poupa: tira do quadro tudo o que não aparece nele, sem mudar a imagem.
// 1) posição no mundo só é recalculada para o que está visível, e uma vez por quadro (a cidade tem quase 30 mil peças, a maioria escondida dentro das casas)
// 2) gente e zumbi fora da vista não são desenhados
// 3) peça pequena que a neblina já cobriu por completo também não. Prédio, casa e árvore ficam: a silhueta deles aparece contra o céu
import * as T from 'three';
const olho = new T.Vector3(), esf = new T.Sphere(); let lim = 0;
const F = T.Frustum.prototype, objeto = F.intersectsObject, esfera = F.intersectsSphere;
F.intersectsSphere = function (s) { return !(lim && s.radius < 3 && s.center.distanceTo(olho) - s.radius > lim) && esfera.call(this, s); };
// corpo: a bacia (ou o tronco) manda, porque caído ele fica longe do ponto de origem
F.intersectsObject = function (o) { const b = o.isSkinnedMesh && o.corpo9; if (!b) return objeto.call(this, o); esf.center.setFromMatrixPosition(b.matrixWorld); esf.radius = 2.4; return this.intersectsSphere(esf); };
export const corpoVisto = raiz => { raiz.traverse(o => { if (!o.isSkinnedMesh) return; const B = o.skeleton.bones; o.corpo9 = B.find(b => /pelvis|hips/i.test(b.name)) || B.find(b => /spine/i.test(b.name)); o.frustumCulled = !!o.corpo9; }); };
export function criaPoupa(cena) { let pronto = false; const todo = cena.updateMatrixWorld;
  const anda = (o, f) => { if (!o.visible) return; if (o.matrixAutoUpdate) o.updateMatrix(); if (o.matrixWorldNeedsUpdate || f) { if (o.matrixWorldAutoUpdate) o.parent ? o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix) : o.matrixWorld.copy(o.matrix); o.matrixWorldNeedsUpdate = false; f = true; } const L = o.children; for (let i = 0; i < L.length; i++) { const c = L[i]; c.updateMatrixWorld === padrao ? anda(c, f) : c.visible && c.updateMatrixWorld(f); } }, padrao = T.Object3D.prototype.updateMatrixWorld;
  cena.updateMatrixWorld = function (f) { if (f || !dentro) return todo.call(this, f); if (pronto) return; pronto = true; anda(this, false); }; let dentro = false;
  // neblina: e^-(d·x)² abaixo de 0,0003 já não muda nem um tom da tela
  return { abre(cam) { dentro = true; pronto = false; olho.copy(cam.position); const d = cena.fog?.density || 0; lim = d > .004 ? 2.9 / d : 0; }, fecha() { dentro = false; lim = 0; } }; }
