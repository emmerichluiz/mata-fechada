// Base: ruído, materiais, luz, neblina e construtor de geometria
import * as T from 'three';
export const SOL = new T.Vector3(0.34, 0.60, -0.72).normalize();
export const uTempo = { value: 0 };
let semente = 4242;
export const semeia = v => { const a = semente; if (v !== undefined) semente = v; return a; };
export const rnd = () => (semente = (semente * 16807) % 2147483647) / 2147483647;
export const rr = (a, b) => a + (b - a) * rnd();
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const suave = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
// o sorteio de cada ponto da malha fica anotado: o ruído pede os mesmos pontos milhões de vezes ao construir o cenário
const hI = new Int32Array(65536).fill(0x7fffffff), hJ = new Int32Array(65536), hV = new Float64Array(65536);
const h2 = (x, y) => { const k = (x & 1023) | (y & 63) << 10; if (hI[k] === x && hJ[k] === y) return hV[k]; const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; hI[k] = x; hJ[k] = y; return hV[k] = s - Math.floor(s); };
export function ruido(x, y) { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  return lerp(lerp(h2(i, j), h2(i + 1, j), u), lerp(h2(i, j + 1), h2(i + 1, j + 1), u), v); }
export const fbm = (x, y) => ruido(x, y) * .55 + ruido(x * 2.1 + 9, y * 2.1) * .3 + ruido(x * 4.3, y * 4.3 + 5) * .15;

// valores globais lidos por todos os materiais (objetos simples não são copiados pelo three, então mudar aqui muda tudo)
export const glob = { sol: { x: SOL.x, y: SOL.y, z: SOL.z }, luz: { x: 0, y: 1, z: 0, w: 0 }, brilho: { x: .67, y: .52, z: .31 }, amb: { x: 1, y: 1, z: 1 }, nev: { x: 0, y: 0, z: 0, w: 0 }, pl: [], pc: [], mol: { x: 0, y: 0, z: 0 } }; // luz: chuva, força do sol, molhado, poças
for (const k of ['physical', 'standard', 'lambert', 'basic', 'phong']) Object.assign(T.ShaderLib[k].uniforms, { gSol: { value: glob.sol }, gLuz: { value: glob.luz }, gBri: { value: glob.brilho }, gAmb: { value: glob.amb }, gNev: { value: glob.nev }, gPl: { value: glob.pl }, gPc: { value: glob.pc }, gMol: { value: glob.mol } });
// luzes de rua sem custo de sombra: as n mais próximas iluminam tudo, com brilho no molhado
export function defPostes(n) { for (let i = 0; i < n; i++) { glob.pl.push(new T.Vector4(0, -99, 0, 0)); glob.pc.push(new T.Vector3(1, 1, 1)); } T.ShaderChunk.fog_pars_fragment = `uniform vec4 gPl[${n}]; uniform vec3 gPc[${n}];\n` + T.ShaderChunk.fog_pars_fragment;
  T.ShaderChunk.lights_fragment_end += `
#if defined(STANDARD)
{ vec3 pwp=cameraPosition-vViewPosition*mat3(viewMatrix), pwn=normal*mat3(viewMatrix), pwv=normalize(vViewPosition*mat3(viewMatrix)); float pa=max(material.roughness,.09); pa*=pa; for(int i=0;i<${n};i++){ if(abs(gPl[i].w)<.004) continue; bool lo=gPl[i].w<0.; vec3 pL=gPl[i].xyz-pwp; float pd=dot(pL,pL); if(pd>(lo?50.:900.)) continue; vec3 pl=pL*inversesqrt(pd); float at=lo?-gPl[i].w/(1.+pd*.34)*smoothstep(50.,8.,pd):gPl[i].w*(.30+.70*smoothstep(-.1,.5,pl.y))/(1.+pd*.085)*smoothstep(900.,250.,pd); float nl=dot(pwn,pl); 
#ifdef CORPO
 float nw=clamp(nl*.92+.08,0.,1.);
#else
 float nw=lo?clamp(nl*.62+.38,0.,1.):clamp(nl*.8+.2,0.,1.);
#endif
 reflectedLight.directDiffuse+=gPc[i]*at*nw*nw*1.5*cpD*material.diffuseColor; if(nl>0.){ vec3 ph=normalize(pl+pwv); float hn=max(dot(pwn,ph),0.), dd=hn*hn*(pa*pa-1.)+1.; reflectedLight.directSpecular+=gPc[i]*at*nl*min(pa*pa/(dd*dd),60.)*(lo?.022:.10)*cpS*(1.-.88*smoothstep(.62,.95,material.roughness)); } } }
#endif
`; }
T.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG
varying vec3 vNeb;
#endif`;
T.ShaderChunk.fog_vertex = `#ifdef USE_FOG
vNeb = mvPosition.xyz;
#endif`;
T.ShaderChunk.fog_pars_fragment = `uniform vec3 gSol, gBri, gAmb; uniform vec4 gLuz, gNev;
#ifdef USE_FOG
uniform vec3 fogColor; varying vec3 vNeb; uniform float fogDensity;
#endif`;
T.ShaderChunk.fog_fragment = `#ifdef USE_FOG
float nd = length(vNeb); float nf = 1.0 - exp(-fogDensity*fogDensity*nd*nd);
float ng = pow(max(dot(vNeb/nd, (viewMatrix*vec4(gSol,0.)).xyz),0.), 5.);
// neblina baixa: mais densa rente ao chão, em manchas que andam devagar
if(gNev.x>.001){ vec3 nw=vNeb*mat3(viewMatrix); float nk=.42, y0=max(cameraPosition.y-gNev.y,-.5), dy=nw.y; float od=exp(-nk*y0)*(abs(dy)>.01?(1.-exp(-nk*dy))/(nk*dy):1.)*nd; vec2 np=cameraPosition.xz+nw.xz*.8; float nn=.5+.5*sin(np.x*.17+gNev.z*.21+sin(np.y*.11)*1.7)*sin(np.y*.14-gNev.z*.16+sin(np.x*.07+1.)*1.9); nf=1.-(1.-nf)*exp(-min(od,60.)*gNev.x*(.30+1.25*nn)); }
gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor*(1.+gNev.w) + gBri*ng, nf);
#endif`;
T.ShaderChunk.lights_fragment_end += `
float cpD=1., cpS=1.;
#if defined(CORPO) && defined(STANDARD)
{ // tecido: quanto a dobra desvia da superfície lisa, mais funda e escura ela é
 float db=smoothstep(.45,.95,dot(normal,nonPerturbedNormal));  float dt2=mix(.30,1.15,db);
 float hc=dot(normal,(viewMatrix*vec4(0.,1.,0.,0.)).xyz)*.5+.5; reflectedLight.indirectDiffuse*=dt2*(.55+.75*hc*hc); reflectedLight.directDiffuse*=mix(.45,1.06,db); reflectedLight.directSpecular*=.10*db; reflectedLight.indirectSpecular*=.14*db; cpD=mix(.40,1.15,db); cpS=.05*db;
#ifdef MOLHA
 reflectedLight.directSpecular*=1.+wM*13.; reflectedLight.indirectSpecular*=1.+wM*5.; cpS=mix(cpS,.9*db,wM);
#ifdef USE_FOG
 { float nv=clamp(dot(normal,normalize(vViewPosition)),0.,1.), fr=.05+.95*pow(1.-nv,3.5); reflectedLight.indirectSpecular+=fogColor*gAmb*fr*smoothstep(.25,.95,hc)*db*wM*.42; }
#endif
#endif
 }
#endif
`; T.ShaderChunk.lights_fragment_end += '\n{ float hy=dot(normal,(viewMatrix*vec4(0.,1.,0.,0.)).xyz)*.5+.5; vec3 hem=mix(vec3(.60,.53,.44),vec3(1.14,1.18,1.26),hy); reflectedLight.indirectDiffuse*=gAmb*hem; reflectedLight.indirectSpecular*=gAmb; }\n';

// textura de ruído pequena para musgo e ferrugem
const N = 256, dados = new Uint8Array(N * N * 4);
{ const p = (x, y, f) => { const q = (a) => ((a % f) + f) % f; const i = Math.floor(x * f), j = Math.floor(y * f); let u = x * f - i, v = y * f - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    return lerp(lerp(h2(q(i), q(j) + f), h2(q(i + 1), q(j) + f), u), lerp(h2(q(i), q(j + 1) + f), h2(q(i + 1), q(j + 1) + f), u), v); };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = x / N, b = y / N, k = (y * N + x) * 4;
    dados[k] = 255 * (p(a, b, 4) * .5 + p(a, b, 9) * .3 + p(a, b, 21) * .2); dados[k + 1] = 255 * (p(a, b, 32) * .5 + p(a, b, 64) * .5); dados[k + 2] = 255 * p(a, b, 6); dados[k + 3] = 255; } }
export const texRuido = new T.DataTexture(dados, N, N); texRuido.wrapS = texRuido.wrapT = T.RepeatWrapping; texRuido.minFilter = T.LinearMipmapLinearFilter; texRuido.magFilter = T.LinearFilter; texRuido.generateMipmaps = true; texRuido.needsUpdate = true;

export const ger = new T.LoadingManager();
const IBL = new T.ImageBitmapLoader(ger); IBL.setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
export const espera = [], perfil = { movel: false, aniso: 6 };
// cada textura é carregada uma vez só; no celular usa versões menores e larga a cópia da memória depois de enviar à GPU
const NOVAS = new Set('asfalto asfalto2 calcada praca tijoloa tijolob tijoloc bloco cimento pintura xadrez granilite pisovelho laminado'.split(' ')), cacheTex = new Map(), PEQ = new Set('madeira reboco ferrugem zinco telhado tronco velha tecido ladrilho'.split(' '));
export function tex(n, cor = true, rep = true) { const ch = n + cor + rep; if (cacheTex.has(ch)) return cacheTex.get(ch); let ok; espera.push(new Promise(r => ok = r)); const p = perfil.movel && (PEQ.has(n) || n.endsWith('_n')) && !NOVAS.has(n.split('_')[0]) ? 'tl/' : 't/';
  const t = new T.Texture(); IBL.load(p + n + '.webp', im => { t.image = im; if (cor) medeCor(t, im); t.needsUpdate = true; ok(); }, undefined, ok); t.userData.volta = () => IBL.loadAsync(p + n + '.webp'); t.flipY = false; t.onUpdate = () => larga(t); if (cor) t.colorSpace = T.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = perfil.aniso; cacheTex.set(ch, t); return t; }
// cor média de uma textura, medida uma vez quando a imagem chega
let cv1 = null; const medias = new WeakMap(); export const medeCor = (t, im) => { try { if (!im || !(im.width > 1)) return; cv1 ||= Object.assign(document.createElement('canvas'), { width: 8, height: 8 }).getContext('2d', { willReadFrequently: true }); cv1.clearRect(0, 0, 8, 8); cv1.drawImage(im, 0, 0, 8, 8); const d = cv1.getImageData(0, 0, 8, 8).data; let r = 0, g = 0, b = 0, p = 0; for (let i = 0; i < 256; i += 4) { const a = d[i + 3] / 255; r += d[i] * a; g += d[i + 1] * a; b += d[i + 2] * a; p += a; } p = Math.max(p, .01) * 255; medias.set(t.source, [r / p, g / p, b / p]); } catch {} }; export const corMedia = t => medias.get(t.source) || (medeCor(t, t.source.data), medias.get(t.source));
export function larga(t) { const im = t.source.data; if (im && (im.close || window.HTMLImageElement && im instanceof HTMLImageElement)) { const w = im.width, h = im.height; t.userData.naPlaca = true; setTimeout(() => { im.close?.(); if (t.source.data === im) t.source.data = { width: w, height: h }; }, 0); } }
// letreiro pintado uma vez só: depois de ir para a placa, o desenho sai da memória
export function largaTela(t) { medeCor(t, t.source.data); t.onUpdate = () => { const c = t.source.data; if (!c?.getContext) return; setTimeout(() => { t.source.data = { width: c.width, height: c.height }; c.width = c.height = 0; }, 0); }; return t; }
// modelo 3D: guarda de onde veio cada textura, para poder tirar da memória e buscar de novo
export function marcaTex(cena, busca) { const L = [], anda = (raiz, f) => { const v = new Set(); raiz.traverse(o => { if (o.isMesh) for (const m of [o.material].flat()) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) { const t = m[k]; if (t && !v.has(t)) { v.add(t); f(t); } } }); }; let pend = null; anda(cena, t => { const i = L.length; L.push(t); t.anisotropy = perfil.aniso; t.onUpdate = () => larga(t); t.userData.volta = async () => { pend ||= busca().then(g => { const N = []; anda(g.scene, q => N.push(q.source.data)); setTimeout(() => { pend = null; N.forEach(im => im?.usada || im?.close?.()); }, 4000); return N; }); const im = (await pend)[i]; if (im) im.usada = true; return im; }; }); }
// tira da placa de vídeo o que o trecho novo não usa. Se algo daqui voltar a aparecer, a textura é buscada de novo sozinha
export function soltaTex(t) { if (!t.userData.volta) return false; const s = t.source; if (!t.userData.naPlaca) { if (Object.getOwnPropertyDescriptor(s, 'data')?.get || !s.data?.close || !s.data.width) return false; s.data.close(); } t.userData.naPlaca = false; t.dispose(); let vaz = null; const poe = v => Object.defineProperty(s, 'data', { value: v, writable: true, configurable: true, enumerable: true });
  Object.defineProperty(s, 'data', { configurable: true, enumerable: true, set: poe, get() { if (!vaz) { vaz = document.createElement('canvas'); vaz.width = vaz.height = 1; const g = vaz.getContext('2d'); g.fillStyle = '#555'; g.fillRect(0, 0, 1, 1); t.userData.volta().then(im => { if (!im) return; t.dispose(); poe(im); t.needsUpdate = true; }).catch(() => { setTimeout(() => { vaz = null; t.dispose(); t.needsUpdate = true; }, 5000); }); } return vaz; } }); return true; }

// geometria parada: depois de ir para a placa, a cópia da memória comum não serve para mais nada
const some = function () { this.array = new this.array.constructor(0); };
const ehLisa = m => m.isMeshStandardMaterial && !m.isMeshPhysicalMaterial && !m.map && !m.normalMap && !m.roughnessMap && !m.metalnessMap && !m.emissiveMap && !m.alphaMap && !m.aoMap && !m.bumpMap && !m.transparent && !m.vertexColors && !m.userData.ei && !(m.emissive.r + m.emissive.g + m.emissive.b) && m.side === T.FrontSide && !m.polygonOffset && !Object.hasOwn(m, 'onBeforeCompile');
let ML9 = null; export const matLisas = () => ML9 ||= (() => { const m = luzAmb(new T.MeshStandardMaterial({ vertexColors: true }), 1); m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 rmk; varying vec3 vRM9;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRM9=rmk;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRM9;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vRM9.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vRM9.y;').replace('#include <envmap_physical_pars_fragment>', T.ShaderChunk.envmap_physical_pars_fragment.replaceAll('envMapIntensity', '(envMapIntensity*vRM9.z*2.)').replace(/uniform float \(envMapIntensity\*vRM9\.z\*2\.\);/, 'uniform float envMapIntensity;')); }; m.customProgramCacheKey = () => 'lisas9'; m.name = 'lisas9'; return m; })();
export function enxuga(g) { if (!perfil.movel) return g; g.boundingSphere || g.computeBoundingSphere(); g.boundingBox || g.computeBoundingBox(); for (const a of [...Object.values(g.attributes), g.index]) if (a && !a.isInterleavedBufferAttribute) a.onUpload(some); return g; }
export const amb = { env: null, lista: [] };
T.ShaderChunk.normal_fragment_maps += `
#if defined(FINO) && defined(USE_MAP)
{ float fd=length(vViewPosition), ff=smoothstep(8.,1.6,fd); if(ff>.01){ vec2 fu=vMapUv*FINO; float fa=dot(texture2D(map,fu).rgb,vec3(.4,.4,.2)), fb=dot(texture2D(map,fu,3.5).rgb,vec3(.4,.4,.2)), fh=clamp(fa/max(fb,.012)-1.,-.7,.9); diffuseColor.rgb*=1.+fh*.55*ff; roughnessFactor=clamp(roughnessFactor-fh*.22*ff,.04,1.);
 vec3 px=dFdx(-vViewPosition), py=dFdy(-vViewPosition), r1=cross(py,normal), r2=cross(normal,px); float de=dot(px,r1); vec3 gr=sign(de)*(dFdx(fh)*r1+dFdy(fh)*r2); normal=normalize(abs(de)*normal-gr*.0016*ff); } }
#endif
`;
// roupa molhada: o tecido encharca em manchas a partir dos ombros, escurece, ganha brilho úmido, gotinhas presas e filetes escorrendo
T.ShaderChunk.common += `
#ifdef MOLHA
varying vec3 vPb;
#endif
`;
T.ShaderChunk.begin_vertex += `
#ifdef MOLHA
vPb = MOLHA;
#endif
`;
T.ShaderChunk.lights_physical_pars_fragment += `
#ifdef MOLHA
uniform vec3 gMol; float h9(vec2 p){ p=fract(p*vec2(.1031,.1130)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
float n9(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h9(i),h9(i+vec2(1.,0.)),f.x),mix(h9(i+vec2(0.,1.)),h9(i+vec2(1.,1.)),f.x),f.y); }
float fo9(vec2 l){ vec2 pl=vec2(l.x*7.+n9(l*5.)*2.4,l.y*16.+n9(l*8.+3.)*3.2); float a=1.-abs(2.*n9(pl)-1.), b=1.-abs(2.*n9(pl.yx*1.9+7.)-1.); return max(a*a*a,b*b*b*b*.7); }
#endif
`;
T.ShaderChunk.normal_fragment_maps += `
#ifdef MOLHA
float wM=0.;
if(gMol.x>.01){ vec3 q=vPb; float md=length(vViewPosition), pt=smoothstep(7.,2.2,md); vec2 lado=vec2(q.x+q.z*.83,q.y); float ma=n9(lado*9.)*.6+n9(lado*27.)*.4;
 wM=smoothstep(ma*.75,ma*.75+.45,gMol.x*1.35);
 float hw=0.; if(pt>.01){ float cx=lado.x*46.+sin(q.y*23.)*.35+sin(q.y*61.)*.12, id=floor(cx), r=h9(vec2(id,3.7)), fx=abs(fract(cx)-.5); float ve=.10+.22*r, fy=fract(q.y*1.7+gMol.y*ve+r*7.3), tr=smoothstep(.0,.03,fy)*smoothstep(.55,.05,fy); hw=step(.52,r)*smoothstep(.24,.04,fx)*tr;
  vec2 g=lado*150.; vec2 gi=floor(g); float hr=h9(gi+floor(gMol.y*.35+h9(gi)*4.)); vec2 gf=fract(g)-.5-(vec2(h9(gi+7.),h9(gi+13.))-.5)*.5; hw=max(hw,step(.88,hr)*smoothstep(.24,.02,length(gf))*.55); hw*=pt*wM; }
 // pano encharcado gruda e franze: vincos finos que somem conforme seca
 float vi=0., vx=0., vy=0.; if(pt>.01){ vi=fo9(lado); vx=fo9(lado+dFdx(lado))-vi; vy=fo9(lado+dFdy(lado))-vi; float fk=pt*wM; vi*=fk; vx*=fk; vy*=fk; diffuseColor.rgb*=1.-.30*fk+vi*.55; }
 float lu=dot(diffuseColor.rgb,vec3(.3,.59,.11)); diffuseColor.rgb=max(vec3(0.),mix(vec3(lu),diffuseColor.rgb,1.+.22*wM))*mix(1.,.50,wM); diffuseColor.rgb*=1.+hw*.9;
 roughnessFactor=mix(roughnessFactor,.34+.22*ma,wM); roughnessFactor=mix(roughnessFactor,.12,hw);
 if(pt>.01){ vec3 px=dFdx(-vViewPosition), py=dFdy(-vViewPosition), r1=cross(py,normal), r2=cross(normal,px); float de=dot(px,r1); vec3 gr=sign(de)*(dFdx(hw)*r1+dFdy(hw)*r2); vec3 g2=sign(de)*(vx*r1+vy*r2); normal=normalize(abs(de)*normal-gr*.0009-g2*.0034); }
 wM=clamp(wM*(.35+.45*ma)+hw*.7,0.,1.); }
#endif
`;
// gente e zumbi: luz que vem de trás não vaza pelas dobras da malha
T.ShaderChunk.lights_fragment_begin = T.ShaderChunk.lights_fragment_begin.replaceAll('RE_Direct( directLight,', 'CORPOLUZ RE_Direct( directLight,');
T.ShaderChunk.lights_physical_pars_fragment += `
#ifdef CORPO
#define CORPOLUZ directLight.color*=smoothstep(-.02,.22,dot(normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition))),directLight.direction));
#else
#define CORPOLUZ
#endif
`;
T.ShaderChunk.lights_phong_pars_fragment += '\n#define CORPOLUZ\n'; T.ShaderChunk.lights_lambert_pars_fragment += '\n#define CORPOLUZ\n'; T.ShaderChunk.lights_toon_pars_fragment += '\n#define CORPOLUZ\n';
export const molhaRoupa = (m, eixo) => { (m.defines ||= {}).MOLHA = eixo; m.needsUpdate = true; return m; };
export const corpoLuz = m => { (m.defines ||= {}).CORPO = ''; delete m.defines.FINO; m.needsUpdate = true; return m; };
export function luzAmb(m, k = 1) { m.envMapIntensity = k; m.userData.k = k; amb.lista.push(m); if (amb.env) m.envMap = amb.env; return m; }

// materiais: musgo cresce com o ruído do mundo, no topo das faces e perto do chão
export function musgar(m, q = .5, ferrugem = 0, tinta = null) {
  const tf = ferrugem ? tex('ferrugem') : null;
  m.onBeforeCompile = s => {
    s.uniforms.tR = { value: texRuido }; if (tf) s.uniforms.tF = { value: tf };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN; varying vec3 vOP;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvec4 wq=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwq=instanceMatrix*wq;\n#endif\nvWP=(modelMatrix*wq).xyz; vOP=transformed; vWN=inverseTransformDirection(transformedNormal,viewMatrix);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN; varying vec3 vOP; uniform sampler2D tR; float gM; float gF;' + (tf ? 'uniform sampler2D tF;' : ''))
      .replace('#include <map_fragment>', `#include <map_fragment>
      vec2 q1 = vec2(vWP.x+vWP.z*.83, vWP.y*.7+vWP.z*.31); vec2 q2=vWP.xz;
      float up=clamp(normalize(vWN).y,0.,1.);
      vec4 r1=mix(texture2D(tR,q1*.11),texture2D(tR,q2*.13),step(.6,up)); vec4 r2=mix(texture2D(tR,q1*.9),texture2D(tR,q2*.9),step(.6,up));
      gF=0.; ${tf ? `{ vec2 qa=abs(vWN.y)>.6?vOP.xz:(abs(vWN.x*.5)>abs(vWN.z)?vOP.zy:vOP.xy); vec3 fe=texture2D(tF,vOP.xy*.55+vOP.z*.5).rgb;
        float rr2=texture2D(tR,vOP.xy*.33+vOP.zz*.27).r*.75+r2.g*.35; gF=smoothstep(${(1.02 - ferrugem * .62).toFixed(3)},${(1.14 - ferrugem * .62).toFixed(3)},rr2+(.75-vOP.y)*.22);
        fe=mix(fe*vec3(.62,.5,.45),vec3(.17,.075,.035)*(.5+r2.g),.45); diffuseColor.rgb*=.62+.6*r1.r; diffuseColor.rgb=mix(diffuseColor.rgb,fe,gF); }` : ''}
      gM=smoothstep(.50,.72,r1.r*.72+r2.g*.24+up*.17+(1.-smoothstep(0.,2.6,vWP.y))*.16+${(q * .42 - .2).toFixed(3)})*${clamp(q * 1.5, 0, 1).toFixed(2)};
      vec3 cm=mix(vec3(.028,.043,.010),vec3(.095,.125,.030),r2.g); diffuseColor.rgb=mix(diffuseColor.rgb,cm,gM*.92);
      diffuseColor.rgb*=mix(.72,1.,smoothstep(0.,1.2,vWP.y+r1.r*.6)); diffuseColor.rgb*=1.-.34*gLuz.z;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.96,max(gM,gF*.8)); roughnessFactor*=1.-.42*gLuz.z*(.4+.6*up);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor*=1.-max(gM,gF);');
  };
  m.customProgramCacheKey = () => 'mg' + q + '_' + ferrugem; return m;
}
export const TAM = { tabua: 2.4, piso: 2.2, madeira: 1.6, papel: 2.5, reboco: 3, zinco: 2.4, telhado: 3.2, tronco: 1.4, velha: 1.4, tecido: .5, ladrilho: 2.2, casca: 2, ferrugem: 1.6, liso: 1, vidro: 1, escuro: 1, rust: 1.2 };
const cacheT = {};
export function mat(n, o = {}) {
  const c = cacheT[n] ||= { map: tex(n), normalMap: tex(n + '_n', false), ...(perfil.movel || NOVAS.has(n) ? {} : { roughnessMap: tex(n + '_r', false) }) };
  const m = new T.MeshStandardMaterial({ ...c, color: o.cor ?? '#fff', roughness: perfil.movel ? Math.min(o.rug ?? 1, .9) : o.rug ?? 1, metalness: o.metal ?? 0, side: o.lado ?? T.FrontSide });
  if (o.normal) m.normalScale.setScalar(o.normal); if (perfil.fino) m.defines = { ...m.defines, FINO: ({ tijoloa: '3.3', tijolob: '3.3', tijoloc: '3.1', ladrilho: '3.', xadrez: '3.', tecido: '2.1', praca: '3.7' }[n] || '4.7') };
  luzAmb(m, o.k ?? 1); if (o.musgo !== undefined) musgar(m, o.musgo, o.ferrugem || 0); return m;
}
export const liso = (cor, o = {}) => luzAmb(new T.MeshStandardMaterial({ color: cor, roughness: o.rug ?? .85, metalness: o.metal ?? 0, side: o.lado ?? T.FrontSide }), o.k ?? 1);

// construtor: junta caixas e faces por material, com UV em metros
const ESC = {}, LISO9 = /^(vidro|led|painel|neon|tela|espelho|carpete|pintura|gesso|xadrez|granilite|pisovelho|laminado|parq|marmore$|acesa|cortina|arame|escuro|livro)/;
export class Obra {
  constructor() { this.p = new Map(); }
  g(m) { let q = this.p.get(m); if (!q) this.p.set(m, q = { v: [], n: [], u: [], i: [] }); return q; }
  // peça girada: tudo o que for posto entre 'em' e o fim dela roda em volta do ponto (x, z) e sobe para y
  em(x, y, z, ry, f) { const a = this.rot; this.rot = { x, y, z, c: Math.cos(ry), s: Math.sin(ry) }; f(this); this.rot = a || null; return this; }
  R(p) { const r = this.rot; return r ? [r.x + p[0] * r.c + p[2] * r.s, r.y + p[1], r.z - p[0] * r.s + p[2] * r.c] : p; }
  // superfície curva com normais lisas: f(u, v) devolve o ponto. Guardada em quatros, como o resto
  malha(m, f, nu, nv, su = 1, sv = 1, dv = null) { const P = [], N = [], L = nu + 1; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(f(i / nu, j / nv)); const at = (i, j) => P[j * L + i], fu = dv?.fu, fv = dv?.fv; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = at(i ? i - 1 : fu ? nu - 1 : 0, j), b = at(i < nu ? i + 1 : fu ? 1 : nu, j), c = at(i, j ? j - 1 : fv ? nv - 1 : 0), d = at(i, j < nv ? j + 1 : fv ? 1 : nv), ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z); if (l < 1e-9) { const q = dv?.pol?.(i / nu, j / nv) || [0, j ? 1 : -1, 0]; [x, y, z] = q; N.push([x, y, z]); } else N.push([x / l, y / l, z / l]); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = [j * L + i, j * L + i + 1, (j + 1) * L + i + 1, (j + 1) * L + i]; this.quad(m, k.map(q => P[q]), k.map(q => N[q]), [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(q => [q[0] / nu * su, q[1] / nv * sv])); } }
  quad(m, p, n, u) { const g = this.g(m), k = g.v.length / 3, r = this.rot; for (let i = 0; i < 4; i++) { const q = this.R(p[i]), w = n[i]; g.v.push(q[0], q[1], q[2]); r ? g.n.push(w[0] * r.c + w[2] * r.s, w[1], -w[0] * r.s + w[2] * r.c) : g.n.push(w[0], w[1], w[2]); g.u.push(u[i][0], u[i][1]); } g.i.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  // almofada: caixa de cantos redondos, com ou sem barriga. e = quão quadrada (perto de 0 é caixa, 1 é elipse)
  almofada(m, x0, y0, z0, x1, y1, z1, o = {}) { const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2, a = (x1 - x0) / 2, b = (y1 - y0) / 2, c = (z1 - z0) / 2, e = o.e ?? .28, ev = o.ev ?? e, am = o.am || 0, sg = (v, k) => Math.abs(v) < 1e-6 ? 0 : Math.sign(v) * Math.abs(v) ** k, nu = o.nu || 20, nv = o.nv || 10, tam = o.tam || .5; this.malha(m, (u, v) => { const A = u * Math.PI * 2, V = (v - .5) * Math.PI, cv = sg(Math.cos(V), ev), px = sg(Math.sin(A), e) * cv, pz = sg(Math.cos(A), e) * cv, py = sg(Math.sin(V), ev), r = am ? am * (ruido(px * 2.3 + x0 * 5 + 9, pz * 2.1 + z0 * 7 + py * 3 + 9) - .5) : 0; return [cx + px * (a + r), cy + py * (b + r) + (o.arco ? o.arco * (1 - px * px) * (py > 0 ? 1 : 0) : 0), cz + pz * (c + r)]; }, nu, nv, Math.max(.2, (a + c) * 4 / tam * .25), Math.max(.2, b * 2 / tam * .5 + c / tam * .5), { fu: 1 }); }
  // torneado: perfil [raio, altura] girado em volta do eixo vertical
  torno(m, x, y, z, pf, n = 14, su = 1) { let L = 0; const D = pf.map((p, i) => i ? L += Math.hypot(p[0] - pf[i - 1][0], p[1] - pf[i - 1][1]) : 0); this.malha(m, (u, v) => { const k = Math.round(v * (pf.length - 1)), a = u * Math.PI * 2; return [x + Math.sin(a) * pf[k][0], y + pf[k][1], z + Math.cos(a) * pf[k][0]]; }, n, pf.length - 1, su, Math.max(.1, L * 2), { fu: 1, pol: (u, v) => [0, v > .5 ? 1 : -1, 0] }); void D; }
  // cano que passa pelos pontos
  tubo(m, pts, r, n = 8, seg) { const c = new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p)), false, 'centripetal'), s = seg || Math.max(1, pts.length === 2 ? 1 : (pts.length - 1) * 4), F = c.computeFrenetFrames(s, false); this.malha(m, (u, v) => { const k = Math.round(v * s), p = c.getPointAt(k / s), a = -u * Math.PI * 2, x = Math.cos(a) * r, y = Math.sin(a) * r, N = F.normals[k], B = F.binormals[k]; return [p.x + N.x * x + B.x * y, p.y + N.y * x + B.y * y, p.z + N.z * x + B.z * y]; }, n, s, 1, 1, { fu: 1 }); }
  face(m, a, b, c, d, gira = false, des = 0) { if (this.rot) { a = this.R(a); b = this.R(b); c = this.R(c); d = this.R(d); } const g = this.g(m), k = g.v.length / 3; let s = ESC[m]; if (s === undefined) s = ESC[m] = TAM[m.split('_')[0]] || 1;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    let ax, ay, az, bx, by, bz; if (gira === 2) { const p = Math.hypot(ux, uy, uz) || 1, q = Math.hypot(vx, vy, vz) || 1; ax = ux / p; ay = uy / p; az = uz / p; bx = vx / q; by = vy / q; bz = vz / q; } else if (Math.abs(ny) > .7) { ax = 1; ay = az = bx = by = 0; bz = -1; } else if (Math.abs(nx) > Math.abs(nz)) { ax = ay = bx = bz = 0; az = -Math.sign(nx); by = 1; } else { ax = Math.sign(nz) || 1; ay = az = bx = bz = 0; by = 1; }
    for (const p of [a, b, c, d]) { g.v.push(p[0], p[1], p[2]); g.n.push(nx, ny, nz); const x = (p[0] * ax + p[1] * ay + p[2] * az) / s + des, y = (p[0] * bx + p[1] * by + p[2] * bz) / s + des * .37; gira === true ? g.u.push(y, x) : g.u.push(x, y); }
    g.i.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  // móvel de perto não tem quina viva: as arestas são chanfradas e pegam a luz
  chanfra(m, x0, y0, z0, x1, y1, z1, c, gira, des) { const X0 = x0 + c, X1 = x1 - c, Y0 = y0 + c, Y1 = y1 - c, Z0 = z0 + c, Z1 = z1 - c, F = (...q) => this.face(m, ...q, gira, des), T3 = (p, q, r) => this.tri(m, p, q, r);
    F([X0, Y0, z1], [X1, Y0, z1], [X1, Y1, z1], [X0, Y1, z1]); F([X1, Y0, z0], [X0, Y0, z0], [X0, Y1, z0], [X1, Y1, z0]); F([x1, Y0, Z1], [x1, Y0, Z0], [x1, Y1, Z0], [x1, Y1, Z1]); F([x0, Y0, Z0], [x0, Y0, Z1], [x0, Y1, Z1], [x0, Y1, Z0]); F([X0, y1, Z1], [X1, y1, Z1], [X1, y1, Z0], [X0, y1, Z0]); F([X0, y0, Z0], [X1, y0, Z0], [X1, y0, Z1], [X0, y0, Z1]);
    F([X1, Y0, z1], [x1, Y0, Z1], [x1, Y1, Z1], [X1, Y1, z1]); F([x0, Y0, Z1], [X0, Y0, z1], [X0, Y1, z1], [x0, Y1, Z1]); F([x1, Y0, Z0], [X1, Y0, z0], [X1, Y1, z0], [x1, Y1, Z0]); F([X0, Y0, z0], [x0, Y0, Z0], [x0, Y1, Z0], [X0, Y1, z0]);
    F([X0, Y1, z1], [X1, Y1, z1], [X1, y1, Z1], [X0, y1, Z1]); F([X1, Y1, z0], [X0, Y1, z0], [X0, y1, Z0], [X1, y1, Z0]); F([x1, Y1, Z1], [x1, Y1, Z0], [X1, y1, Z0], [X1, y1, Z1]); F([x0, Y1, Z0], [x0, Y1, Z1], [X0, y1, Z1], [X0, y1, Z0]);
    T3([X1, Y1, z1], [x1, Y1, Z1], [X1, y1, Z1]); T3([x0, Y1, Z1], [X0, Y1, z1], [X0, y1, Z1]); T3([x1, Y1, Z0], [X1, Y1, z0], [X1, y1, Z0]); T3([X0, Y1, z0], [x0, Y1, Z0], [X0, y1, Z0]);
    if (y0 > .05 && y1 - y0 < .12) { F([X0, y0, Z1], [X1, y0, Z1], [X1, Y0, z1], [X0, Y0, z1]); F([X1, y0, Z0], [X0, y0, Z0], [X0, Y0, z0], [X1, Y0, z0]); F([X1, y0, Z1], [X1, y0, Z0], [x1, Y0, Z0], [x1, Y0, Z1]); F([X0, y0, Z0], [X0, y0, Z1], [x0, Y0, Z1], [x0, Y0, Z0]); } }
  // f: material único ou {px,nx,py,ny,pz,nz,t}
  caixa(f, x0, y0, z0, x1, y1, z1, gira = false, des = 0) { if (this.ch && typeof f === 'string' && !LISO9.test(f)) { const a = x1 - x0, b = y1 - y0, c = z1 - z0, e = Math.min(a, b, c); if (e >= .026 && Math.max(a, c) < 3.4 && b < 2.5) return this.chanfra(f, x0, y0, z0, x1, y1, z1, Math.min(.014, e * .24), gira, des); } const m = k => typeof f === 'string' ? f : (f[k] ?? f.t);
    const F = (k, ...q) => { const w = m(k); if (w) this.face(w, ...q, gira, des); };
    F('pz', [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]); F('nz', [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
    F('px', [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]); F('nx', [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
    F('py', [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]); F('ny', [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]); }
  // barra entre dois pontos
  barra(m, a, b, l, e, gira = true) { const A = new T.Vector3(...a), B = new T.Vector3(...b), d = B.clone().sub(A), L = d.length(); d.normalize(); const up = Math.abs(d.y) > .9 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0);
    const s = d.clone().cross(up).normalize().multiplyScalar(l / 2), u = s.clone().cross(d).normalize().multiplyScalar(e / 2); const P = (q, i, j) => q.clone().addScaledVector(s, i).addScaledVector(u, j).toArray();
    const c = [P(A, -1, -1), P(A, 1, -1), P(A, 1, 1), P(A, -1, 1), P(B, -1, -1), P(B, 1, -1), P(B, 1, 1), P(B, -1, 1)];
    for (const [i, j, k, n] of [[0, 1, 2, 3], [5, 4, 7, 6], [1, 5, 6, 2], [4, 0, 3, 7], [3, 2, 6, 7], [4, 5, 1, 0]]) this.face(m, c[i], c[j], c[k], c[n], gira); }
  tri(m, a, b, c) { this.face(m, a, b, c, c); const g = this.g(m); g.i.length -= 3; }
  // por dentro das casas, todas as peças lisas (metal, tinta, plástico) viram uma malha só: cor, brilho e metal vão em cada ponto
  junta9(mats) { const L = []; for (const [k, g] of this.p) { const m = mats[k]; if (m && g.v.length && ehLisa(m)) L.push([k, m, g]); } if (L.length < 3) return null; let nv = 0, ni = 0; for (const [, , g] of L) { nv += g.v.length / 3; ni += g.i.length; } const J = { v: new Float32Array(nv * 3), n: new Float32Array(nv * 3), u: [], i: new Uint32Array(ni), c: new Uint16Array(nv * 3), r: new Uint8Array(nv * 3), pal: [] }; let b = 0, q = 0; for (const [k, m, g] of L) { const n = g.v.length / 3, r = Math.round(clamp(m.roughness, 0, 1) * 255), t = Math.round(clamp(m.metalness, 0, 1) * 255), e = Math.round(clamp(m.envMapIntensity / 2, 0, 1) * 255), cr = clamp(m.color.r, 0, 1) * 65535, cg = clamp(m.color.g, 0, 1) * 65535, cb = clamp(m.color.b, 0, 1) * 65535; J.v.set(g.v, b * 3); J.n.set(g.n, b * 3); for (const x of g.i) J.i[q++] = x + b; for (let i = b * 3, z = (b + n) * 3; i < z; i += 3) { J.c[i] = cr; J.c[i + 1] = cg; J.c[i + 2] = cb; J.r[i] = r; J.r[i + 1] = t; J.r[i + 2] = e; } b += n; J.pal.push([b / 4, m.color.r, m.color.g, m.color.b, r, t, e]); this.p.delete(k); } return J; }
  monta(mats, sombra = true) { const g = Obra.prototype.montaAos.call(this, mats, sombra, 1e9); let r = g.next(); while (!r.done) r = g.next(); return r.value; }
  // o mesmo, devolvendo a vez a cada poucos milésimos
  *montaAos(mats, sombra = true, ms = 5) { let t9 = performance.now(); const G = new T.Group(); const j9 = !sombra || this.quebra ? this.junta9?.(mats) ?? Obra.prototype.junta9.call(this, mats) : null; if (j9 && performance.now() - t9 > ms) { yield; t9 = performance.now(); } if (j9) { this.p.set('lisas9', j9); mats = { __proto__: mats, lisas9: matLisas() }; } for (const [k, g] of this.p) { const b = new T.BufferGeometry(); b.setAttribute('position', new T.Float32BufferAttribute(g.v, 3)); if (perfil.movel) { const q = new Int8Array(g.n.length); for (let i = 0; i < q.length; i++) q[i] = Math.round(clamp(g.n[i], -1, 1) * 127); b.setAttribute('normal', new T.BufferAttribute(q, 3, true)); } else b.setAttribute('normal', new T.Float32BufferAttribute(g.n, 3)); if (g.c) { b.setAttribute('color', new T.BufferAttribute(g.c, 3, true)); b.setAttribute('rmk', new T.BufferAttribute(g.r, 3, true)); b.userData.pal = g.pal; } else b.setAttribute('uv', new T.Float32BufferAttribute(g.u, 2)); b.setIndex(g.c ? new T.BufferAttribute(g.i, 1) : g.i); b.userData.obra = 1; if (!sombra || this.quebra) { const n = g.v.length / 12, q = new Int16Array(n * 6), t = []; for (let i = 0; i < n; i++) { const o = i * 12; for (let k = 0; k < 3; k++) { const V9 = g.v, v0 = V9[o + k], v1 = V9[o + 3 + k], v2 = V9[o + 6 + k], v3 = V9[o + 9 + k]; q[i * 6 + k] = Math.round(Math.min(v0, v1, v2, v3) * 500); q[i * 6 + 3 + k] = Math.round(Math.max(v0, v1, v2, v3) * 500); } if (g.v[o + 6] === g.v[o + 9] && g.v[o + 7] === g.v[o + 10] && g.v[o + 8] === g.v[o + 11]) t.push(i); } b.userData.qd = q; b.userData.tr = t; } enxuga(b);
      const m = new T.Mesh(b, mats[k]); if (!mats[k]) console.log('sem material', k); m.castShadow = sombra && !mats[k].transparent; m.receiveShadow = true; m.name = k; G.add(m); if (performance.now() - t9 > ms) { yield; t9 = performance.now(); } } this.p.clear(); return G; } // as listas de montagem são o que mais ocupa memória: somem assim que viram malha
}
// balanço do vento para plantas
export function vento(m, amp, base = 0, luz = .35) { const ab = m.userData.amb; m.onBeforeCompile = s => { s.uniforms.uT = uTempo;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;')
      .replace('#include <project_vertex>', `vec4 wo=vec4(0.,0.,0.,1.);
      #ifdef USE_INSTANCING
      wo=instanceMatrix*wo;
      #endif
      wo=modelMatrix*wo; float al=max(0.,position.y-${base.toFixed(2)}); float vv=sin(uT*1.3+wo.x*.35+wo.z*.22+position.x*.5)+.5*sin(uT*3.1+wo.x+position.z*1.3);
      transformed.x+=vv*al*${amp.toFixed(4)}; transformed.z+=vv*al*${(amp * .6).toFixed(4)};
      #include <project_vertex>`);
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal; float faceDirection=1.;').replace('#include <opaque_fragment>', `{ vec3 sv=(viewMatrix*vec4(gSol,0.)).xyz; float tr=pow(max(dot(-normalize(vViewPosition),sv),0.),3.); float sh=clamp(dot(reflectedLight.directDiffuse,vec3(.4)),0.,1.);
      ${ab ? `float ny=inverseTransformDirection(normal,viewMatrix).y*.5+.5; outgoingLight+=diffuseColor.rgb*mix(vec3(.10,.11,.075),vec3(.62,.72,.64),ny)*gAmb*${ab.toFixed(2)};` : ''}
      outgoingLight+=diffuseColor.rgb*vec3(1.,.92,.55)*gLuz.y*(tr*2.2+.25)*(.25+sh*2.)*${luz.toFixed(2)}; }
      #include <opaque_fragment>`); if (m.map) s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `{ vec2 ts=vec2(textureSize(map,0)), dx9=dFdx(vMapUv)*ts, dy9=dFdy(vMapUv)*ts; float mp=max(0.,.5*log2(max(max(dot(dx9,dx9),dot(dy9,dy9)),1e-6))); vec4 t9=texture2D(map,vMapUv,-.8); t9.a=clamp(t9.a*(1.+mp*.20),0.,1.); vec3 su=texture2D(map,vMapUv,1.6).rgb; t9.rgb=max(vec3(0.),t9.rgb+(t9.rgb-su)*.45); diffuseColor*=t9; }`); }; m.customProgramCacheKey = () => 'v2' + amp + base + luz + (ab || ''); return m; }

// folhas: no computador, material completo; no celular, um bem mais barato com luz ambiente calculada na conta
export function matFolha(o, k = 1) { if (!perfil.movel) return luzAmb(new T.MeshStandardMaterial(o), k); const { roughness, ...r } = o; const m = new T.MeshLambertMaterial(r); m.userData.amb = k; return m; }
// madeira velha e retratos só existem na estrada: na cidade saem da placa, e voltam sozinhos se precisar
export const soltaCache = () => { for (const [k, t] of cacheTex) if (/^(velha|retratos)/.test(k)) soltaTex(t); };
