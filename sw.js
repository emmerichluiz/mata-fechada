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
async function leLista(nova) {
  if (nova) try {
    const r = await fetch(LISTA, { cache: 'no-store', signal: AbortSignal.timeout(4000) });
    if (r.ok) { const txt = await r.text(), L = JSON.parse(txt), c = await cofre(), a = await c.match(LISTA), velha = a && await a.text(); lista = L; if (velha !== txt) { await c.put(LISTA, new Response(txt)); limpa(c, L).catch(() => {}); } return lista; }
  } catch {}
  if (lista) return lista;
  const a = await (await cofre()).match(LISTA); return lista = a ? await a.json() : null;
}
async function limpa(c, L) { const boas = new Set(Object.entries(L).map(([p, h]) => new URL(chave(p, h)).href)); for (const q of await c.keys()) if (q.url.startsWith(RAIZ) && q.url !== LISTA && !boas.has(q.url)) await c.delete(q); }
const digital = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].slice(0, 8).map(v => v.toString(16).padStart(2, '0')).join('');
async function pega(p, h) {
  const c = await cofre(), k = chave(p, h), g = await c.match(k); if (g) return g;
  let r, b;
  for (const cache of ['default', 'reload']) { r = await fetch(RAIZ + p, { cache }); if (!r.ok) return r; b = await r.arrayBuffer(); if (await digital(b) === h) { const cab = { 'content-type': r.headers.get('content-type') || 'application/octet-stream' }; try { await c.put(k, new Response(b, { headers: cab })); } catch {} return new Response(b, { headers: cab }); } }
  return new Response(b, { headers: { 'content-type': r.headers.get('content-type') || 'application/octet-stream' } });
}
// vídeo do menu: o celular pede em pedaços; se já está guardado, corta daqui, senão deixa vir da internet
async function pedaco(q, p) { const L = await leLista(false), g = L?.[p] && await (await cofre()).match(chave(p, L[p])); if (!g) return fetch(q); const b = await g.arrayBuffer(), m = /bytes=(\d*)-(\d*)/.exec(q.headers.get('range')), n = b.byteLength, i = m[1] ? +m[1] : n - +m[2], f = m[1] && m[2] ? Math.min(+m[2], n - 1) : n - 1; return new Response(b.slice(i, f + 1), { status: 206, headers: { 'content-type': 'video/mp4', 'content-range': `bytes ${i}-${f}/${n}`, 'content-length': String(f + 1 - i), 'accept-ranges': 'bytes' } }); }
async function deFora(u) { const c = await cofre(), g = await c.match(u); if (g) return g; const r = await fetch(u, { mode: 'cors', credentials: 'omit' }); if (r.ok) try { await c.put(u, r.clone()); } catch {} return r; }
self.addEventListener('fetch', e => {
  const q = e.request; if (q.method !== 'GET') return; if (q.headers.has('range')) { const p = caminho(q.url); if (p?.endsWith('.mp4')) e.respondWith(pedaco(q, p).catch(() => fetch(q))); return; }
  if (FORA.test(q.url)) return e.respondWith(deFora(q.url).catch(() => fetch(q)));
  const p = caminho(q.url); if (p === null || p === 'lista.json' || p === 'sw.js') return;
  e.respondWith((async () => { const L = await leLista(q.mode === 'navigate'); return L?.[p] ? pega(p, L[p]) : fetch(q); })().catch(() => fetch(q)));
});
// na primeira visita o jogo carrega antes deste guardião existir: a página manda a relação do que já baixou
self.addEventListener('message', e => { if (e.data?.guarda) e.waitUntil((async () => { const L = await leLista(true) || {}; for (const u of e.data.guarda) try { if (FORA.test(u)) await deFora(u); else { const p = caminho(u); if (p && L[p]) await pega(p, L[p]); } } catch {} e.source?.postMessage({ guardado: 1 }); })()); });
