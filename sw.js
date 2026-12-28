/* Conceito release 160.3.5 */
const CACHE='conceito-v160.3.5-dados-fiscais';
const CORE=["index.html", "style.css?v=159.1.3", "propostas154.js?v=159.1.3", "app.js?v=160.3.5", "retificacao093.js?v=159.1.3", "governanca159.js?v=159.1.3", "fiscal1583.js?v=159.1.3", "modulos.js?v=159.1.3", "encomendas.js?v=160.3.5", "despesas.js?v=159.1.3", "caixa.js?v=159.1.3", "impostos.js?v=159.1.3", "dre.js?v=159.1.3", "fluxo.js?v=159.1.3", "dashboard.js?v=159.1.3", "contribuicao.js?v=159.1.3", "backup_seguro.js?v=159.1.3", "estrategia155.js?v=159.1.3", "precos.js?v=159.1.3", "metas.js?v=159.1.3", "auditoria.js?v=159.1.3", "comparativo.js?v=159.1.3", "blu.js?v=159.1.3", "estoque_estrategico.js?v=159.1.3", "reserva.js?v=159.1.3", "servicos.js?v=159.1.3", "contas153.js?v=159.1.3", "interface.js?v=159.1.3", "versao1556.js?v=160.3.5"];
const OPTIONAL=['manifest.webmanifest','icon-192.png','icon-512.png','icon-maskable-512.png','apple-touch-icon.png','https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js','https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js'];
const MARKED=new Set(['precos.js','estrategia155.js','interface.js','versao1556.js','modulos.js','app.js','encomendas.js','socios1582.js','fiscal1583.js','retificacao093.js','governanca159.js']);
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const c=await caches.open(CACHE);
 try{for(const u of CORE){const res=await fetch(new Request(new URL(u,self.registration.scope),{cache:'reload'}));if(!res.ok)throw new Error(u);const name=u.split('?')[0];if(name==='index.html'||MARKED.has(name)){const body=await res.clone().text();if(name==='index.html'?(!body.includes('name="conceito-version" content="160.3.5"')||!body.includes('id="ckrGovernancaInline1572"')||!body.includes('id="ckrSociosInline15831"')||!body.includes('id="ckrLoansInline15915"')||!body.includes('id="ckrAnalyticsInline160"')||!body.includes('/* ckrGerencial1601 */')||!body.includes('function reserveReceipt1601(')||!body.includes('id="ckrAnnualInline1602"')||!body.includes('id="ckrPeopleInline1603"')||!body.includes('id="clienteEntregaIgual"')||!body.includes('id="clienteTelefonesAdicionais"')||!body.includes('id="dueEntry16032"')||!body.includes('id="xmlEntradaArea16033"')||!body.includes('id="vendaDataRotulo16034"')||!body.includes('id="fiscalSaleDialog16035"')):!body.includes('Conceito release '+new URL(u,self.registration.scope).searchParams.get('v')))throw new Error('Arquivos de versões diferentes: '+u);}await c.put(new URL(u,self.registration.scope),res);} }catch(e){await caches.delete(CACHE);throw e;}
 await Promise.all(OPTIONAL.map(u=>c.add(new URL(u,self.registration.scope)).catch(()=>{})));
 // Aguardar fechamento das janelas da versão anterior. Não usar skipWaiting.
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k!==CACHE&&k.startsWith('conceito-v'))await caches.delete(k);await self.clients.claim();})()));
self.addEventListener('fetch',e=>{const req=e.request;if(req.method!=='GET')return;const url=new URL(req.url),same=url.origin===location.origin,external=OPTIONAL.includes(req.url);if(!same&&!external)return;
 const scope=new URL(self.registration.scope);if(same&&!url.pathname.startsWith(scope.pathname))return;
 e.respondWith((async()=>{const c=await caches.open(CACHE);if(same&&req.mode==='navigate'){const index=await c.match(new URL('index.html',scope));if(index)return index;return Response.error();}
 const hit=await c.match(req);if(hit)return hit;
 // Nunca misturar scripts de uma release futura/antiga com o HTML desta release.
 if(same&&/\.(?:js|css)$/i.test(url.pathname)&&url.searchParams.has('v'))return Response.error();
 try{const res=await fetch(req);if(res.ok&&(external||OPTIONAL.some(u=>new URL(u,scope).href===req.url)))await c.put(req,res.clone());return res;}catch(_){return Response.error();}
 })());});
