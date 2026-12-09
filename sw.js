const CACHE = 'conceito-v152-interface-usabilidade';
const CORE = ['./', 'index.html', 'app.js?v=152', 'modulos.js?v=152', 'encomendas.js?v=152', 'despesas.js?v=152', 'caixa.js?v=152', 'impostos.js?v=152', 'dre.js?v=152', 'fluxo.js?v=152', 'style.css?v=152', 'contribuicao.js?v=152', 'dashboard.js?v=152', 'backup_seguro.js?v=152', 'precos.js?v=152', 'metas.js?v=152', 'auditoria.js?v=152', 'comparativo.js?v=152', 'blu.js?v=152', 'estoque_estrategico.js?v=152', 'reserva.js?v=152', 'servicos.js?v=152', 'interface.js?v=152', 'manifest.webmanifest',
  'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];
const JSPDF = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
const JSZIP = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(CORE.map(async u=>{ const res=await fetch(new Request(u,{cache:'reload'})); if(!res.ok) throw new Error(u); await c.put(u,res); }));   // cache:'reload' = sempre baixa a versão nova
    try { await c.add(JSPDF); } catch (_) {}
    try { await c.add(JSZIP); } catch (_) {}
    self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // APIs externas (ViaCEP, WhatsApp): sempre rede
  if (url.origin !== location.origin && req.url !== JSPDF && req.url !== JSZIP) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const versionedAsset = url.origin===location.origin && /\.(?:js|css)$/i.test(url.pathname) && url.searchParams.has('v');
    const cached = await c.match(req, { ignoreSearch: false }) || (!versionedAsset ? await c.match(req, { ignoreSearch: true }) : null);
    const important = url.origin===location.origin && (req.mode==='navigate'||/\.(?:js|html)$/i.test(url.pathname));
    const network = fetch(new Request(req,{cache:important?'no-store':'default'})).then(res => {
      if (res && res.ok) c.put(req,res.clone()).catch(()=>{});
      return res;
    }).catch(() => null);
    if(important){
      const res=await network;
      if(res&&res.ok)return res;
      if(cached)return cached;
      if(req.mode==='navigate')return c.match('index.html') || Response.error();
      return res||Response.error();
    }
    if(cached){network;return cached;}
    const res=await network;
    return res||Response.error();
  })());
});
