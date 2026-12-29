// Guarda os arquivos do jogo no aparelho. Cada arquivo tem uma impressão digital em lista.json:
// se ela não mudou, o jogo usa a cópia guardada; se mudou, baixa só aquele arquivo.
const COFRE = 'zecker-v1', RAIZ = new URL('./', self.location).href, LISTA = RAIZ + 'lista.json';
const FORA = /^https:\/\/(cdn\.jsdelivr\.net\/npm\/three@|fonts\.googleapis\.com|fonts\.gstatic\.com)/;
let lista = null;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(Promise.all([self.clients.claim(), caches.delete('mata-fechada-v1')])));
const cofre = () => caches.open(COFRE);
const caminho = u => { u = u.split(/[?#]/)[0]; return u.startsWith(RAIZ) ? decodeURIComponent(u.slice(RAIZ.length)) || 'index.html' : null; };
const chave = (p, h) => RAIZ + p + '?h=' + h;
const PROX = LISTA + '?prox', textoDe = async r => r ? r.text() : null;
// abre na hora com o que já está guardado: espera pouco pela lista nova. Se ela demorar, os arquivos mudados são
// baixados por trás e a versão nova entra inteira na próxima vez que o jogo abrir
async function leLista(nova, evento) {
  if (!nova && lista) return lista;
  const c = await cofre();
  if (!nova) { const v = await textoDe(await c.match(LISTA)); return lista = v ? JSON.parse(v) : null; }
  const prox = await textoDe(await c.match(PROX)), velha = await textoDe(await c.match(LISTA)), base = prox || velha;
  const usa = async txt => { lista = JSON.parse(txt); if (txt !== velha) { await c.put(LISTA, new Response(txt)); limpa(c, lista).catch(() => {}); } if (prox) await c.delete(PROX); return lista; };
  const rede = fetch(LISTA, { cache: 'no-store', signal: AbortSignal.timeout(20000) }).then(async r => { if (!r.ok) throw 0; const t = await r.text(); JSON.parse(t); return t; }).catch(() => null);
  const txt = await (base ? Promise.race([rede, new Promise(r => setTimeout(r, 1200, null))]) : rede);
  if (txt) return usa(txt); if (!base) return lista = null;
  const L = await usa(base); evento?.waitUntil(rede.then(async t => { if (!t || t === base) return; const N = JSON.parse(t); for (const p in N) if (N[p] !== L[p] && (!L[p] || await c.match(chave(p, L[p])))) { if (!await pega(p, N[p]).then(r => r.ok)) return; } await c.put(PROX, new Response(t)); }).catch(() => {})); return L;
}
async function limpa(c, L) { const boas = new Set(Object.entries(L).map(([p, h]) => new URL(chave(p, h)).href)); for (const q of await c.keys()) if (q.url.startsWith(RAIZ) && q.url !== LISTA && q.url !== PROX && !boas.has(q.url)) await c.delete(q); }
const digital = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].slice(0, 8).map(v => v.toString(16).padStart(2, '0')).join('');
async function pega(p, h) {
  const c = await cofre(), k = chave(p, h), g = await c.match(k); if (g) return g;
  let r, b;
  for (const cache of ['default', 'reload']) { r = await fetch(RAIZ + p, { cache }); if (!r.ok) return r; b = await r.arrayBuffer(); if (await digital(b) === h) { const cab = { 'content-type': r.headers.get('content-type') || 'application/octet-stream' }; try { await c.put(k, new Response(b, { headers: cab })); } catch {} return new Response(b, { headers: cab }); } }
  return new Response(b, { headers: { 'content-type': r.headers.get('content-type') || 'application/octet-stream' } });
}
// vídeo do menu: o celular pede em pedaços; se já está guardado, corta daqui, senão deixa vir da internet
async function pedaco(q, p) { const L = await leLista(false), g = L?.[p] && await (await cofre()).match(chave(p, L[p])); if (!g) return fetch(q); const b = await g.blob(), m = /bytes=(\d*)-(\d*)/.exec(q.headers.get('range')), n = b.size, i = m[1] ? +m[1] : n - +m[2], f = m[1] && m[2] ? Math.min(+m[2], n - 1) : n - 1; return new Response(b.slice(i, f + 1), { status: 206, headers: { 'content-type': 'video/mp4', 'content-range': `bytes ${i}-${f}/${n}`, 'content-length': String(f + 1 - i), 'accept-ranges': 'bytes' } }); }
async function deFora(u) { const c = await cofre(), g = await c.match(u); if (g) return g; const r = await fetch(u, { mode: 'cors', credentials: 'omit' }); if (r.ok) try { await c.put(u, r.clone()); } catch {} return r; }
self.addEventListener('fetch', e => {
  const q = e.request; if (q.method !== 'GET') return; if (q.headers.has('range')) { const p = caminho(q.url); if (p?.endsWith('.mp4')) e.respondWith(pedaco(q, p).catch(() => fetch(q))); return; }
  if (FORA.test(q.url)) return e.respondWith(deFora(q.url).catch(() => fetch(q)));
  const p = caminho(q.url); if (p === null || p === 'lista.json' || p === 'sw.js') return;
  e.respondWith((async () => { const L = await leLista(q.mode === 'navigate', e); return L?.[p] ? pega(p, L[p]) : fetch(q); })().catch(() => fetch(q)));
});
// na primeira visita o jogo carrega antes deste guardião existir: a página manda a relação do que já baixou
self.addEventListener('message', e => { if (e.data?.guarda) e.waitUntil((async () => { const L = await leLista(false) || await leLista(true) || {}; for (const u of e.data.guarda) try { if (FORA.test(u)) await deFora(u); else { const p = caminho(u); if (p && L[p]) await pega(p, L[p]); } } catch {} e.source?.postMessage({ guardado: 1 }); })()); });
// o que ainda falta guardar para este aparelho (a versão leve ou a completa de cada modelo), oito arquivos por vez
self.addEventListener('message', e => { if (e.data?.resto) e.waitUntil((async () => { const L = await leLista(false); if (!L) return; const c = await cofre(), tem = new Set((await c.keys()).map(q => q.url)), par = { c: 'cl', m: 'ml', t: 'tl' }; let falta = 0, n = 0;
  for (const p in L) { const [d, ...f] = p.split('/'), fora = e.data.leve ? par[d] && L[par[d] + '/' + f.join('/')] : /^(cl|ml|tl)$/.test(d); if (fora || /^(divulga|creditos|rocketbox)/.test(p) || tem.has(new URL(chave(p, L[p])).href)) continue; if (n < 8) { n++; try { await pega(p, L[p]); } catch { falta++; } } else falta++; }
  e.source?.postMessage({ falta }); })().catch(() => {})); });
