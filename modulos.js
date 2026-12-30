/* Conceito release 160.6.0 */
'use strict';
// Conceito: recibos, histórico de sessões, importação de XML e exportação para o contador.
// Usa as funções e dados do app.js (data, money, saveData, recordMovement, getSales...).
(function(){
const $=x=>document.getElementById(x), r2=n=>Math.round(Number(n||0)*100)/100;
const brl=n=>Number(n||0).toFixed(2).replace('.',',');
const byName=(a,b)=>a.name.localeCompare(b.name,'pt-BR');
const sessions=()=>data.cashSessions||(data.cashSessions=[]);
const imports=()=>data.xmlImports||(data.xmlImports=[]);
const openSession=()=>sessions().find(s=>!s.closedAt);
let xmlNotes=[],xmlBusy=false,xmlGeneration=0;
const EMAIL_KEY='ckr_contador_email';
// ---- Fotos do cadastro de produtos ----
// Ficam no IndexedDB do navegador (limite bem maior que o localStorage) e entram no backup (campo productPhotos).
const pf=new Map();let pfDb=null;
const pfOpen=()=>new Promise((ok,no)=>{if(!window.indexedDB)return no();const r=indexedDB.open('conceito-fotos',1);r.onupgradeneeded=()=>r.result.createObjectStore('fotos');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});
const pfTx=fn=>pfDb?new Promise((ok,no)=>{const tx=pfDb.transaction('fotos','readwrite');fn(tx.objectStore('fotos'));tx.oncomplete=ok;tx.onerror=()=>no(tx.error);}):Promise.reject();
const pfWarn=()=>toast('Não foi possível gravar a foto no armazenamento do navegador. Ela vale só até fechar o sistema.',true);
function pfPut(id,url){pf.set(id,url);pfTx(s=>s.put(url,id)).catch(pfWarn);}
window.pfDelete=id=>{pf.delete(id);pfTx(s=>s.delete(id)).catch(()=>{});};
window.pfClear=()=>{pf.clear();pfTx(s=>s.clear()).catch(()=>{});};
// Operações de fotos para backup/restauração, aguardando o IndexedDB.
window.pfRestore=async obj=>{
 if(obj===undefined)return; // backup antigo sem fotos: PRESERVAR as imagens atuais
 if(!obj||typeof obj!=='object'||Array.isArray(obj))throw Error('Fotos inválidas no backup');
 await window.ckrFotosProntas;if(!pfDb)throw Error('Armazenamento de fotos indisponível');
 const entries=Object.entries(obj);
 for(const [k,v] of entries)if(typeof k!=='string'||!k||typeof v!=='string'||!/^data:image\/(?:jpeg|png|webp);base64,/i.test(v))throw Error('Foto inválida');
 await pfTx(s=>{s.clear();entries.forEach(([k,v])=>s.put(v,k));});
 pf.clear();entries.forEach(([k,v])=>pf.set(k,v));
 try{window.renderAll();}catch(_){}
};
window.pfThumb=id=>pf.has(id)?`<img class="p-thumb" src="${pf.get(id)}" alt="">`:'';
window.ckrFotosProntas=pfOpen().then(db=>{pfDb=db;return new Promise((ok,no)=>{const r=db.transaction('fotos').objectStore('fotos').openCursor();r.onsuccess=()=>{const c=r.result;if(c){pf.set(c.key,c.value);c.continue();}else ok();};r.onerror=()=>no(r.error);});}).then(()=>{if(typeof window.renderAll==='function')window.renderAll();return true;}).catch(()=>false);
window.ckrBackupFotos=async()=>{if(!await window.ckrFotosProntas)throw Error('Não foi possível acessar as fotos do navegador');return Object.fromEntries(pf);};

// formulário de produto
const pfForm={pending:undefined};
function pfFormPaint(){
 const v=pfForm.pending!==undefined?pfForm.pending:(typeof editingId!=='undefined'&&editingId?pf.get(editingId)||'':'');
 $('produtoFotoPrev').hidden=!v;$('produtoFotoRemover').hidden=!v;
 if(v)$('produtoFotoPrev').src=v;else $('produtoFotoPrev').removeAttribute('src');
 $('produtoFotoDrop').querySelector('.qphoto-txt').textContent=v?' Trocar foto':' Adicionar foto';
}
window.pfFormReset=()=>{pfForm.pending=undefined;pfFormPaint();};
window.pfFormLoad=()=>{pfForm.pending=undefined;pfFormPaint();};
window.pfFormSave=id=>{
 if(pfForm.pending===undefined)return;
 if(pfForm.pending==='')window.pfDelete(id);else pfPut(id,pfForm.pending);
 pfForm.pending=undefined;
};
$('produtoFotoInput').addEventListener('change',e=>{const f=e.target.files&&e.target.files[0];e.target.value='';if(!f)return;photoShrink(f,d=>{pfForm.pending=d;pfFormPaint();});});
$('produtoFotoRemover').addEventListener('click',()=>{pfForm.pending='';pfFormPaint();});

// fotos dos produtos que estão no carrinho (aparecem sozinhas e vão no orçamento)
const itemPhotos=items=>{const seen=new Set(),out=[];items.forEach(i=>{if(seen.has(i.productId))return;seen.add(i.productId);const v=pf.get(i.productId);if(v)out.push({v,name:i.name});});return out;};
function stripPaint(p){
 const box=$(p+'FotosProd');if(!box)return;
 const list=itemPhotos(saleCart);
 box.hidden=!list.length;
 box.querySelector('.qphoto-strip').innerHTML=list.map(x=>`<img src="${x.v}" alt="${esc(x.name)}" title="${esc(x.name)}">`).join('');
}
const baseRenderCart=window.renderCart;
if(typeof baseRenderCart==='function')window.renderCart=function(){const r=baseRenderCart.apply(this,arguments);try{stripPaint('venda');}catch(_){}return r;};


// ================= CAIXA / PDV =================
const drawerExtra=m=>{const c=Number(m.change||0);if(!(c>0)||!m.changeFrom||!m.changeTo||m.changeFrom===m.changeTo)return 0;return (m.changeTo==='dinheiro'?c:0)-(m.changeFrom==='dinheiro'?c:0);};
function sessionStats(s){
 const sales=new Map();
 data.movements.forEach(m=>{if(m.type!=='venda'||m.canceled||m.cashSessionId!==s.id)return;const k=m.saleId||m.id,x=sales.get(k)||{total:0,payments:m.payments||[],extra:drawerExtra(m)};x.total+=Number(m.total||0);sales.set(k,x);});
 let total=0,cash=0;const by={};
 sales.forEach(x=>{total+=x.total;cash+=x.extra||0;x.payments.forEach(p=>{by[p.method]=r2((by[p.method]||0)+p.amount);if(p.method==='Dinheiro')cash+=p.amount;});});
 const ops=s.ops||[],sum=t=>ops.filter(o=>o.type===t).reduce((a,o)=>a+o.amount,0);
 return {count:sales.size,total:r2(total),by,cash:r2(cash),expected:r2(Number(s.opening||0)+cash+sum('suprimento')-sum('sangria'))};
}
function printCoupon(r){
 const rows=r.items.map(i=>`<tr><td colspan="2">${esc(i.name)}</td></tr><tr><td>${i.quantity} x ${money(i.price)}</td><td class="r">${money(i.lineTotal)}</td></tr>`).join('');
 const pay=(r.payments||[]).map(p=>`<tr><td>${esc(p.method)}${p.installments>1?' '+p.installments+'x':''}</td><td class="r">${money(p.amount)}</td></tr>`+(p.method===PM.PROM?promissorySchedule(p).map(x=>`<tr><td>&nbsp;${x.n}/${x.of} venc. ${brDate(x.dueDate)}</td><td class="r">${money(x.amount)}</td></tr>`).join(''):'')).join('');
 const html=`<!doctype html><meta charset="utf-8"><style>@page{size:80mm auto;margin:3mm}body{font:12px/1.4 monospace;width:74mm;margin:0}h1{font-size:15px;text-align:center;margin:0}.c{text-align:center}.r{text-align:right}table{width:100%;border-collapse:collapse}hr{border:0;border-top:1px dashed #000}</style><h1>CKR COLCHÕES</h1><p class="c">CUPOM NÃO FISCAL<br>${esc(new Date(r.date).toLocaleString('pt-BR'))}<br>Venda ${esc(r.id)}${r.client?'<br>Cliente: '+esc(r.client):''}</p><hr><table>${rows}</table><hr><table>${r.discount>0?`<tr><td>Subtotal</td><td class="r">${money(r.subtotal)}</td></tr><tr><td>Desconto</td><td class="r">- ${money(r.discount)}</td></tr>`:''}<tr><td><b>TOTAL</b></td><td class="r"><b>${money(r.total)}</b></td></tr>${pay}${r.change>0?`<tr><td>Troco</td><td class="r">${money(r.change)}</td></tr>`:''}</table><hr><p class="c">Garantia de 3 meses (90 dias).<br>Obrigado pela preferência!</p>`;
 const f=document.createElement('iframe');
 f.style.cssText='position:fixed;right:0;bottom:0;width:0;height:0;border:0';
 document.body.appendChild(f);
 f.contentDocument.open();f.contentDocument.write(html);f.contentDocument.close();
 setTimeout(()=>{f.contentWindow.focus();f.contentWindow.print();setTimeout(()=>f.remove(),1500);},250);
}
// Sessões antigas preservadas; não há abertura de nova sessão nem segundo fluxo de venda.
function renderLegacyCash(){
 const all=sessions(),s=openSession();
 $('vendaCaixaLegado').hidden=!all.length;
 $('vendaCaixaLegadoAberto').hidden=!s;
 if(s){$('vendaCaixaLegadoInfo').textContent=`Sessão antiga aberta em ${dateText(s.openedAt)}. Encerre com a conferência da gaveta antes de prosseguir.`;}
 $('vendaCaixaLegadoHist').innerHTML=all.filter(x=>x.closedAt).slice().reverse().map(x=>`<tr><td>${esc(dateText(x.openedAt))}</td><td>${esc(x.openedBy||'—')}</td><td>${sessionStats(x).count} · ${money(sessionStats(x).total)}</td><td>${money(x.expected)}</td><td>${money(x.counted)}</td><td>${money(Number(x.counted)-Number(x.expected))}</td></tr>`).join('')||'<tr><td colspan="6" class="cart-empty">Nenhum fechamento ainda.</td></tr>';
}
$('vendaCaixaLegadoFechar').addEventListener('click',()=>{
 const s=openSession();if(!s)return;const st=sessionStats(s);
 const raw=prompt(`Encerramento da sessão antiga\nDinheiro esperado: ${money(st.expected)}\nInforme o valor contado referente a esta sessão (R$):`,'');
 if(raw===null)return;if(!raw.trim()){toast('Informe o valor contado (pode ser 0).',true);return;}
 const counted=parseMoneyInput(raw);if(!Number.isFinite(counted)||counted<0){toast('Valor inválido.',true);return;}
 Object.assign(s,{closedAt:new Date().toISOString(),closedBy:currentUserName(),counted,expected:st.expected});
 if(saveData())toast('Sessão antiga encerrada. Nenhuma movimentação financeira adicional foi criada.');
});
$('vendaCupom80').addEventListener('click',()=>{if(lastReceipt)printCoupon(lastReceipt);});

// ================= IMPORTAR XML (NF-e de compra) =================
const idb=()=>new Promise((ok,err)=>{const q=indexedDB.open('conceito_xml',1);q.onupgradeneeded=()=>q.result.createObjectStore('xml');q.onsuccess=()=>ok(q.result);q.onerror=()=>err(q.error);});
const xmlPut=async(k,v)=>{const d=await idb();return new Promise((ok,err)=>{const t=d.transaction('xml','readwrite');t.objectStore('xml').put(v,k);t.oncomplete=ok;t.onerror=()=>err(t.error);});};
const xmlGet=async k=>{const d=await idb();return new Promise((ok,err)=>{const q=d.transaction('xml').objectStore('xml').get(k);q.onsuccess=()=>ok(q.result);q.onerror=()=>err(q.error);});};
// Exporta TODOS os XML armazenados, inclusive documentos sem referência ativa no cadastro.
window.ckrBackupLerXML=async()=>{
 const d=await idb();return new Promise((ok,no)=>{
  const out=[],t=d.transaction('xml','readonly'),q=t.objectStore('xml').openCursor();
  q.onsuccess=()=>{const c=q.result;if(c){out.push({key:String(c.key),text:String(c.value)});c.continue();}};
  q.onerror=()=>no(q.error||Error('Falha ao ler XML'));
  t.oncomplete=()=>ok(out);
  t.onerror=()=>no(t.error||Error('Falha ao ler XML'));
 });
};
window.ckrBackupSubstituirXML=async entries=>{
 if(!Array.isArray(entries)||entries.some(x=>!x||typeof x.key!=='string'||!x.key||typeof x.text!=='string'||!x.text.trim().startsWith('<')))throw Error('Arquivo XML inválido');
 const d=await idb();return new Promise((ok,no)=>{
  const t=d.transaction('xml','readwrite'),s=t.objectStore('xml');s.clear();entries.forEach(x=>s.put(x.text,x.key));
  t.oncomplete=()=>ok();t.onerror=()=>no(t.error||Error('Falha ao gravar XML'));t.onabort=()=>no(t.error||Error('Transação XML abortada'));
 });
};

function allocateCents(total,weights){
 const sum=weights.reduce((x,y)=>x+y,0),cents=Math.round(total*100);
 if(!(cents>0)||!(sum>0))return weights.map(()=>0);
 const out=weights.map(w=>Math.round(cents*w/sum)),diff=cents-out.reduce((x,y)=>x+y,0);
 out[out.indexOf(Math.max(...out))]+=diff;
 return out.map(c=>c/100);
}
function parseNfe(text){
 const doc=new DOMParser().parseFromString(text,'application/xml');
 if(doc.getElementsByTagName('parsererror').length)throw Error('XML inválido');
 const g=(el,n)=>{const x=el&&el.getElementsByTagNameNS('*',n)[0];return x?x.textContent.trim():'';};
 const inf=doc.getElementsByTagNameNS('*','infNFe')[0];
 if(!inf)throw Error('Não é NF-e/NFC-e');
 const key=(inf.getAttribute('Id')||'').replace(/^NFe/,'')||g(doc.documentElement,'chNFe');
 if(!key)throw Error('Sem chave de acesso');
 const ide=inf.getElementsByTagNameNS('*','ide')[0],emit=inf.getElementsByTagNameNS('*','emit')[0],tot=inf.getElementsByTagNameNS('*','ICMSTot')[0];
 const items=[...inf.getElementsByTagNameNS('*','det')].map(d=>{
  const pr=d.getElementsByTagNameNS('*','prod')[0],n=x=>Number(g(pr,x))||0,qty=n('qCom'),ean=g(pr,'cEAN');
  const ipi=r2(Number(g(d,'vIPI'))||0),base=r2(n('vProd')-n('vDesc')),frete=n('vFrete'),seg=n('vSeg'),outro=n('vOutro'),own=r2(frete+seg+outro);
  return {code:g(pr,'cProd'),ean:/^\d{8,14}$/.test(ean)?ean:'',name:g(pr,'xProd'),un:g(pr,'uCom'),qty,base,ipi,ipiUn:qty?r2(ipi/qty):0,frete,seg,outro,cost:qty?r2((base+own)/qty):0};
 });
 // Rateio: frete, seguro e outras despesas informados só no TOTAL da nota (o que sobra depois do que já veio item a item).
 const nt=x=>Number(g(tot,x))||0,left=(k,sum)=>Math.max(0,r2(nt(k)-sum));
 const rateio={frete:left('vFrete',items.reduce((a,i)=>a+i.frete,0)),seg:left('vSeg',items.reduce((a,i)=>a+i.seg,0)),outro:left('vOutro',items.reduce((a,i)=>a+i.outro,0))};
 rateio.total=r2(rateio.frete+rateio.seg+rateio.outro);
 const weights=items.some(i=>i.base>0)?items.map(i=>i.base):items.map(i=>i.qty),shares=allocateCents(rateio.total,weights);
 items.forEach((i,k)=>{i.share=shares[k];i.costRateio=i.qty?r2((i.base+i.frete+i.seg+i.outro+i.share)/i.qty):0;});
 const cobr=inf.getElementsByTagNameNS('*','cobr')[0],prot=doc.getElementsByTagNameNS('*','infProt')[0],refs=[...new Set([...inf.getElementsByTagNameNS('*','xPed')].map(x=>x.textContent.trim()).filter(Boolean))];
 const hint=g(inf,'infCpl').match(/Pedido\s+n[ºo.]?\s*[: ]\s*([A-Za-z0-9][A-Za-z0-9.\/-]*)/i);
 const duplicates=[...(cobr?.getElementsByTagNameNS('*','dup')||[])].map(d=>({ref:g(d,'nDup'),dueDate:g(d,'dVenc'),amount:Number(g(d,'vDup'))}));
 const pay=[...inf.getElementsByTagNameNS('*','detPag')].map(d=>({type:g(d,'tPag'),amount:Number(g(d,'vPag')),indicator:g(d,'indPag')}));
 return {key,number:g(ide,'nNF'),serie:g(ide,'serie'),date:g(ide,'dhEmi')||g(ide,'dEmi'),supplier:g(emit,'xNome')||g(emit,'xFant'),cnpj:g(emit,'CNPJ')||g(emit,'CPF'),total:Number(g(inf,'vNF'))||0,items,rateio,protocol:g(prot,'cStat'),environment:g(ide,'tpAmb'),protocolKey:g(prot,'chNFe'),operation:g(ide,'tpNF'),purpose:g(ide,'finNFe'),orderReference:refs.length===1?refs[0]:!refs.length&&hint?hint[1]:'',duplicates,pay};
}
// ---- vínculos lembrados (fornecedor + código/EAN/nome do item da nota -> produto do Conceito) ----
const links=()=>data.productLinks||(data.productLinks={});
const supKey=n=>fold(n.cnpj||n.supplier||'');
const linkKeys=(n,it)=>[it.code&&`${supKey(n)}|c|${fold(it.code)}`,it.ean&&`${supKey(n)}|e|${it.ean}`,it.name&&`${supKey(n)}|n|${fold(it.name)}`].filter(Boolean);
function linkedProduct(n,it){for(const k of linkKeys(n,it)){const l=links()[k],p=l&&productById(l.productId);if(p)return productById(window.ckr159Catalog?.archived(data,p)?window.ckr159Catalog.principal(data,p.id):p.id)||p;}return null;}
function saveLink(n,it,p){const ks=linkKeys(n,it);if(!ks.length)return;const group=id();ks.forEach((k,i)=>{links()[k]={productId:p.id,group,primary:i===0,supplier:n.supplier||'',itemName:it.name||'',itemCode:it.code||it.ean||''};});}
function matchProduct(it){const c=fold(it.code),nm=fold(it.name),p=data.products.find(p=>p.code&&(fold(p.code)===c||(it.ean&&fold(p.code)===it.ean)))||data.products.find(p=>fold(p.name)===nm);return p?(productById(window.ckr159Catalog?.archived(data,p)?window.ckr159Catalog.principal(data,p.id):p.id)||p):null;}
const margin=()=>parsePercentInput($('xmlMargem').value);
bindMoneyMask($('xmlMargem')); // 0,00: os dígitos entram pela direita, como no resto do sistema (sem teto de 100%)
$('xmlMargem').placeholder='0,00';
// só libera "Confirmar entrada no estoque" com a margem preenchida
const margemOk=()=>![...document.querySelectorAll('#xmlRevisao .xml-act')].some(x=>x.value==='')||!!$('xmlMargem').value.trim();
function syncMargem(){const b=$('xmlConfirmar');b.disabled=!margemOk();b.title=margemOk()?'':'Preencha a margem para produtos novos (%) para confirmar.';}
$('xmlMargem').addEventListener('input',syncMargem);$('xmlMargem').addEventListener('money-mask-updated',syncMargem);$('xmlMargem').addEventListener('blur',syncMargem);syncMargem();
// Preço de venda sugerido = (custo unitário + IPI unitário) × (1 + margem). O IPI vem do XML (vIPI do item ÷ quantidade) e pode ser ajustado na linha.
const salePrice=(cost,ipiUn)=>r2((Number(cost||0)+Number(ipiUn||0))*(1+margin()/100));
const rateioOn=()=>$('xmlRateio').checked;
function xmlRow(ni,it,ii){
 const n=xmlNotes[ni],lp=linkedProduct(n,it),p=lp||matchProduct(it),cost=rateioOn()?it.costRateio:it.cost;
 const encIds=(window.ckrEncXmlProducts&&window.ckrEncXmlProducts())||[],hint=window.ckr159XmlHints?.(it)||[],optP=q=>`<option value="${esc(q.id)}"${p&&p.id===q.id?' selected':''}>${esc(q.name)} · ${esc(q.code||'sem código')}</option>`;
 const opts='<option value="">Cadastrar como novo</option><option value="skip">Ignorar este item</option>'+(encIds.length?`<optgroup label="⧖ Produtos da encomenda">${data.products.filter(q=>encIds.includes(q.id)).sort(byName).map(optP).join('')}</optgroup><optgroup label="Demais produtos">${data.products.filter(q=>!encIds.includes(q.id)&&window.ckr159Catalog?.active(data,q)!==false).sort(byName).map(optP).join('')}</optgroup>`:data.products.filter(q=>window.ckr159Catalog?.active(data,q)!==false).sort(byName).map(optP).join(''));
 return `<tr data-xn="${ni}" data-xi="${ii}"><td>${esc(it.name)}<br><small>${esc(it.code||it.ean)}</small><br><small class="xml-share"></small></td><td>${it.qty} ${esc(it.un)}</td><td><select class="xml-act">${opts}</select>${lp?'<br><small class="xml-linked">✓ vínculo lembrado</small>':''}${hint.length?'<br><small><b>Encomendas com identidade equivalente:</b> '+hint.map(x=>esc(x)).join(' · ')+'</small>':''}${encIds.length?'<br><small>Confira as encomendas pendentes no grupo acima. Se houver código oficial, preserve-o e vincule a encomenda após receber.</small>':''}</td><td><input class="xml-cost" inputmode="numeric" value="${brl(cost)}"></td><td><input class="xml-ipi" inputmode="numeric" value="${brl(it.ipiUn)}"></td><td><input class="xml-price" inputmode="numeric" value="${brl(p?p.price:salePrice(cost,it.ipiUn))}"${p?' disabled':''}></td></tr>`;
}
function applyRateio(){
 const on=rateioOn();
 document.querySelectorAll('#xmlRevisao tr[data-xn]').forEach(tr=>{
  const it=xmlNotes[+tr.dataset.xn].items[+tr.dataset.xi];
  tr.querySelector('.xml-cost').value=brl(on?it.costRateio:it.cost);
  tr.querySelector('.xml-ipi').value=brl(it.ipiUn);
  tr.querySelector('.xml-share').textContent=on&&it.share>0?`+ ${money(it.share)} de frete/despesas rateados`:'';
  setPrice(tr);
 });
 document.querySelectorAll('.xml-rateio-note').forEach(p=>{const t=xmlNotes[+p.dataset.ni].rateio.total;p.hidden=!(t>0);p.textContent=t>0?(on?`Frete/despesas de ${money(t)} cobrados no total da nota foram rateados entre os itens, proporcional ao valor de cada um.`:`Atenção: ${money(t)} de frete/despesas cobrados no total da nota NÃO entraram no custo dos itens.`):'';});
}
// v160.6 — review-only financial integration, never posts payments.
const rcC=v=>Math.round(Number(v)*100);
const rcDate=v=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(v||''))return false;const d=new Date(v+'T00:00:00Z');return !isNaN(d)&&d.toISOString().slice(0,10)===v;};
const rcDay=n=>String(n.date||'').slice(0,10),rcNorm=v=>fold(String(v||'')).replace(/[^a-z0-9]+/g,' ').trim();
function rcSupplier(n,o){
 const a=String(n.cnpj||'').replace(/\D/g,''),b=String(o.supplierCnpj||'').replace(/\D/g,'');
 if(a&&b)return a===b;
 const x=rcNorm(n.supplier),y=rcNorm(o.supplier);
 return !!x&&!!y&&(x===y||(y.length>=4&&x.startsWith(y+' '))||(x.length>=4&&y.startsWith(x+' ')));
}
function rcIssue(n){
 if(!/^\d{44}$/.test(n.key)||n.protocol!=='100'||n.environment!=='1'||n.protocolKey!==n.key||n.operation!=='1'||n.purpose!=='1'||!rcDate(rcDay(n))||!n.supplier||!n.cnpj)return 'Financeiro automático exige NF-e normal com protocolo e chave compatíveis.';
 if(!n.duplicates.length)return 'O XML não contém duplicatas.';
 if(!n.pay.length||n.pay.some(p=>p.type!=='15'||p.indicator==='0'||!Number.isFinite(p.amount)||p.amount<=0))return 'A integração está restrita a notas integralmente pagáveis por boleto a prazo. Outras formas exigem revisão manual.';
 if(!Number.isSafeInteger(rcC(n.total))||n.total<=0||n.duplicates.some(p=>!p.ref||!rcDate(p.dueDate)||p.dueDate<rcDay(n)||!Number.isSafeInteger(rcC(p.amount))||p.amount<=0)||new Set(n.duplicates.map(p=>p.ref)).size!==n.duplicates.length)return 'Duplicatas inválidas ou repetidas.';
 if(n.duplicates.reduce((a,p)=>a+rcC(p.amount),0)!==rcC(n.total)||n.pay.reduce((a,p)=>a+rcC(p.amount),0)!==rcC(n.total))return 'Parcelas e pagamentos não totalizam a nota.';
 return '';
}
function rcPossible(db,n){
 const ref=rcNorm(n.orderReference);
 return (db.factoryOrders||[]).find(o=>o.xmlKey===n.key||(o.xmlKeys||[]).includes(n.key)||(rcSupplier(n,o)&&((String(o.invoiceNumber||'')===String(n.number)&&(!o.invoiceSerie||String(o.invoiceSerie)===String(n.serie)))||(ref&&rcNorm(o.orderReference)===ref)||(!o.invoiceNumber&&rcC(o.total)===rcC(n.total))||(o.installments||[]).some(p=>n.duplicates.some(d=>d.dueDate===p.dueDate&&rcC(d.amount)===rcC(p.amount))))));
}
const rcQty=items=>{const m=new Map();for(const i of items){if(!i.productId||!Number.isFinite(Number(i.qty))||Number(i.qty)<=0)return null;m.set(i.productId,(m.get(i.productId)||0)+Number(i.qty));}return m;};
const rcTerms=n=>n.duplicates.slice().sort((a,b)=>a.dueDate.localeCompare(b.dueDate)||a.ref.localeCompare(b.ref));
const rcInst=o=>(o.installments||[]).slice().sort((a,b)=>a.dueDate.localeCompare(b.dueDate)||Number(a.n)-Number(b.n));
function rcDiff(n,o,rows){
 if(!o||!rcSupplier(n,o)||o.legacyObligation||o.delivered||o.xmlKey||(o.xmlKeys||[]).length)return 'Pedido indisponível, recebido ou de outro fornecedor.';
 if(o.invoiceNumber&&String(o.invoiceNumber)!==String(n.number))return 'Pedido já possui outra nota.';
 if(n.orderReference&&o.orderReference&&rcNorm(n.orderReference)!==rcNorm(o.orderReference))return 'Referência do pedido diferente da nota.';
 if(Number(o.creditUsed||0)!==0||rcC(o.total)!==rcC(n.total)||rcC(o.remainder)!==rcC(n.total))return 'Total ou crédito do pedido difere da nota.';
 const a=rcQty(o.items||[]),b=rcQty(rows.map(x=>({productId:x.act,qty:x.it.qty})));
 if(!a||!b||a.size!==b.size||[...a].some(([k,v])=>b.get(k)!==v))return 'Produtos ou quantidades diferem. Recebimento parcial exige revisão manual.';
 const lineCents=it=>rcC(it.base+it.frete+it.seg+it.outro+it.share+it.ipi);
 const amt=new Map(),invoice=new Map();
 for(const i of o.items||[]){const v=Number(i.total);if(!Number.isFinite(v))return 'Valor do item do pedido indisponível.';amt.set(i.productId,(amt.get(i.productId)||0)+rcC(v));}
 for(const x of rows)invoice.set(x.act,(invoice.get(x.act)||0)+lineCents(x.it));
 if([...amt].some(([k,v])=>invoice.get(k)!==v))return 'Valores por produto diferem da nota. Confira o pedido manualmente.';
 const p=rcInst(o),d=rcTerms(n);
 if(p.length!==d.length||p.some((x,i)=>(x.method||o.payMethod)!=='Boleto'||rcC(x.amount)!==rcC(d[i].amount)||((x.paid||x.documentStatus==='confirmado')&&x.dueDate!==d[i].dueDate)))return 'Parcelas, valores ou vencimentos confirmados diferem. Confira manualmente.';
 return '';
}
function rcPlan(db,n,rows,choice,received,today,admin){
 if(!rcDate(received)||!rcDate(rcDay(n))||received<rcDay(n)||received>today)throw Error('Data de recebimento inválida.');
 if((db.xmlImports||[]).some(i=>i.key===n.key)||(db.movements||[]).some(i=>i.xmlKey===n.key))throw Error('NF-e já registrada. Não importe novamente.');
 if(!choice)throw Error('Selecione o tratamento do pedido da NF '+n.number+'.');
 if(choice==='stock')return {mode:'stock',received};
 if(!admin)throw Error('Somente gestor pode integrar obrigações.');
 const issue=rcIssue(n);if(issue)throw Error(issue);
 if(rows.length!==n.items.length||rows.some(x=>!Number.isInteger(x.it.qty)||x.it.qty<1))throw Error('Integração exige todos os itens e quantidades inteiras; casos parciais exigem revisão manual.');
 if(choice==='new'){
  if(rows.reduce((a,x)=>a+rcC(x.it.base+x.it.frete+x.it.seg+x.it.outro+x.it.share+x.it.ipi),0)!==rcC(n.total))throw Error('Soma dos itens e encargos difere do valor total da nota. Revise manualmente.');
  if(rcPossible(db,n))throw Error('Possível pedido existente. Confira ou vincule, sem criar duplicidade.');
  if((db.expenses||[]).some(e=>!e.canceled&&n.duplicates.some(d=>[e.dueDate,e.paidDate,e.date].includes(d.dueDate)&&rcC(e.amount)===rcC(d.amount))))throw Error('Despesas com data e valor coincidentes. Confira antes de criar obrigações.');
  return {mode:'new',received};
 }
 const o=(db.factoryOrders||[]).find(o=>o.id===choice),diff=rcDiff(n,o,rows);if(diff)throw Error(diff);
 if(rcPossible({...db,factoryOrders:db.factoryOrders.filter(x=>x.id!==o.id)},n))throw Error('Outro pedido pode corresponder à nota. Confira antes de vincular.');
 if(o.date&&received<o.date)throw Error('Recebimento anterior ao pedido.');
 return {mode:'link',orderId:o.id,received};
}
function rcApply(db,n,plan,items,now,actor,makeId){
 if(plan.mode==='stock')return null;
 const d=rcTerms(n),date=rcDay(n),days=v=>Math.round((Date.parse(v+'T00:00:00Z')-Date.parse(date+'T00:00:00Z'))/86400000),ref=p=>n.key+'-'+p.ref;
 if(plan.mode==='link'){
  const o=db.factoryOrders.find(x=>x.id===plan.orderId);
  rcInst(o).forEach((x,i)=>{if(!x.paid&&x.documentStatus!=='confirmado'){Object.assign(x,{dueDate:d[i].dueDate,days:days(d[i].dueDate),documentStatus:'confirmado',documentReviewedAt:now,documentReviewedBy:actor,reference:x.reference||ref(d[i])});delete x.baseDue;}});
  Object.assign(o,{delivered:true,deliveredAt:now,receivedDate:plan.received,invoiceDate:date,invoiceNumber:n.number,invoiceSerie:n.serie,xmlKey:n.key,supplierCnpj:n.cnpj});return o;
 }
 if(rcC(items.reduce((a,i)=>a+i.total,0))!==rcC(n.total))throw Error('Total dos itens e encargos difere da NF. Revise o financeiro manualmente.');
 const installments=d.map((p,i)=>({n:i+1,of:d.length,method:'Boleto',days:days(p.dueDate),dueDate:p.dueDate,amount:p.amount,paid:false,paidAt:'',documentStatus:'confirmado',documentReviewedAt:now,documentReviewedBy:actor,reference:ref(p)}));
 const o={id:makeId(),num:Math.max(0,...(db.factoryOrders||[]).map(o=>Number(o.num)||0))+1,date,orderDateSource:'invoice',items,total:n.total,creditUsed:0,remainder:n.total,payMethod:'Boleto',payments:[{method:'Boleto',amount:n.total,terms:installments.map(p=>p.days)}],terms:installments.map(p=>p.days),installments,note:'Recebimento XML · NF '+n.number+' · data da nota usada como referência',supplier:n.supplier,supplierCnpj:n.cnpj,orderReference:n.orderReference||'',invoiceNumber:n.number,invoiceSerie:n.serie,invoiceDate:date,xmlKey:n.key,delivered:true,deliveredAt:now,receivedDate:plan.received,createdAt:now,by:actor};
 (db.factoryOrders||(db.factoryOrders=[])).push(o);return o;
}
function rcRows(){return [...document.querySelectorAll('#xmlRevisao tr[data-xn]')].map(tr=>({tr,n:xmlNotes[+tr.dataset.xn],it:xmlNotes[+tr.dataset.xn].items[+tr.dataset.xi],act:tr.querySelector('.xml-act').value,cost:parseMoneyInput(tr.querySelector('.xml-cost').value),price:parseMoneyInput(tr.querySelector('.xml-price').value)})).filter(x=>x.act!=='skip');}
function rcCard(n,ni){
 const issue=rcIssue(n),blocked=rcPossible(data,n),admin=hasFullAccess();
 const opts='<option value="">Selecione...</option><option value="stock">Somente estoque</option>'+(!issue&&admin?'<option value="new"'+(blocked?' disabled':'')+'>Criar pedido recebido e parcelas</option>'+(data.factoryOrders||[]).filter(o=>rcSupplier(n,o)&&!o.delivered&&!o.legacyObligation&&!o.xmlKey).map(o=>'<option value="'+esc(o.id)+'">Vincular pedido '+esc(o.num||'')+' · '+esc(o.orderReference||o.supplier||'')+' · '+money(o.total)+'</option>').join(''):'');
 const el=document.createElement('div');el.className='receipt660';el.dataset.rc=ni;
 el.innerHTML='<div class="rc-head"><b>Recebimento e obrigações</b><strong>'+money(n.total)+'</strong></div><p>Emissão: '+esc(rcDay(n).split('-').reverse().join('/'))+(n.orderReference?' · Pedido: '+esc(n.orderReference):'')+'</p><div class="rc-grid"><label class="field">Recebido em<input type="date" class="rc-date" value="'+todayISO()+'" min="'+esc(rcDay(n))+'" max="'+todayISO()+'"></label><label class="field">Tratamento do pedido<select class="rc-mode">'+opts+'</select></label></div>'+(n.duplicates.length?'<details open><summary>Parcelas do XML · '+n.duplicates.length+'</summary>'+rcTerms(n).map(p=>'<div class="rc-line"><span>'+esc(p.dueDate.split('-').reverse().join('/'))+'</span><strong>'+money(p.amount)+'</strong></div>').join('')+'</details>':'')+(issue?'<p>'+esc(issue)+'</p>':'')+(blocked?'<p>Possível pedido existente: nº '+esc(blocked.num||'—')+'. Confira antes de prosseguir.</p>':'')+'<p class="rc-feedback" aria-live="polite"></p><p class="rc-enc" aria-live="polite"></p>';
 return el;
}
function rcReview(){
 const rows=rcRows();
 document.querySelectorAll('#xmlRevisao [data-rc]').forEach(el=>{
  const n=xmlNotes[+el.dataset.rc],selected=rows.filter(x=>x.n===n),mode=el.querySelector('.rc-mode').value,received=el.querySelector('.rc-date').value;
  const msg=el.querySelector('.rc-feedback');if(!mode)msg.textContent='Escolha como tratar o pedido.';
  else try{rcPlan(data,n,selected,mode,received,todayISO(),hasFullAccess());msg.textContent=mode==='stock'?'Somente entrada; nenhuma obrigação criada.':mode==='new'?'Pedido recebido e boletos em aberto. Sem saída de caixa.':'Pedido compatível. As parcelas existentes serão preservadas; previsões compatíveis serão confirmadas.';}catch(e){msg.textContent=e.message;}
  const ids=new Set(selected.map(x=>x.act).filter(Boolean)),pending=(data.preorders||[]).filter(o=>o.status==='aberta'&&(o.items||[]).some(i=>ids.has(i.productId)));
  el.querySelector('.rc-enc').textContent=pending.length?'Possíveis encomendas: '+pending.map(o=>'Enc. '+String(o.number||o.id)).join(', ')+'. Confira depois em Encomendas; nenhuma entrega automática.':'';
 });
 syncMargem();
}

function xmlRender(){
 $('xmlRevisao').innerHTML=xmlNotes.map((n,ni)=>`<section class="surface list-surface xml-note"><h3>${esc(n.supplier||'Fornecedor')} · NF ${esc(n.number)}/${esc(n.serie)}</h3><p class="subtitle">${esc(n.file)} · emitida em ${n.date?esc(new Date(n.date).toLocaleDateString('pt-BR')):'—'} · total ${money(n.total)}${n.dup?' · <b>já importada, será ignorada</b>':''}</p>${n.dup?'':`<p class="subtitle xml-rateio-note" data-ni="${ni}" hidden></p>`}${n.dup?'':`<div class="table-wrap"><table class="xml-table"><thead><tr><th>ITEM DA NOTA</th><th>QTD.</th><th>ENTRA COMO</th><th>CUSTO UNIT.</th><th>IPI UNIT.</th><th>PREÇO DE VENDA</th></tr></thead><tbody>${n.items.map((it,ii)=>xmlRow(ni,it,ii)).join('')}</tbody></table></div>`}</section>`).join('');
 [...$('xmlRevisao').querySelectorAll('.xml-note')].forEach((el,i)=>{if(!xmlNotes[i].dup)el.insertBefore(rcCard(xmlNotes[i],i),el.querySelector('.table-wrap'));});
 document.querySelectorAll('.xml-cost,.xml-ipi,.xml-price').forEach(i=>bindMoneyMask(i));
 applyRateio();
 $('xmlAcoes').hidden=!xmlNotes.some(n=>!n.dup);rcReview();
}
// "Data da nota" mostra a data de emissão da própria nota (lê o texto AAAA-MM-DD, sem deslocar o dia por fuso)
function noteDate(n){const mt=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(n.date||''));return mt?`${mt[3]}/${mt[2]}/${mt[1]}`:'—';}
function xmlHist(){
 $('xmlHist').innerHTML=imports().slice().reverse().map(n=>`<tr><td>${esc(dateText(n.importedAt))} ${n.receivedDate?'<br><small>Recebido em '+esc(n.receivedDate.split('-').reverse().join('/'))+'</small>':''}</td><td>${esc(noteDate(n))}</td><td>${esc(n.supplier||'—')}</td><td>${esc(n.number)}/${esc(n.serie)}</td><td>${money(n.total)}</td><td>${n.items}</td></tr>`).join('');
 $('xmlHistVazio').style.display=imports().length?'none':'block';
 const ls=Object.values(links()).filter(l=>l.primary).sort((x,y)=>(x.supplier+x.itemName).localeCompare(y.supplier+y.itemName,'pt-BR'));
 $('xmlLinks').innerHTML=ls.map(l=>{const p=productById(l.productId);return `<tr><td>${esc(l.supplier||'—')}</td><td>${esc(l.itemName)}<br><small>${esc(l.itemCode)}</small></td><td>${p?esc(p.name):'<i>produto excluído</i>'}</td><td><button type="button" class="row-action delete" data-link-group="${esc(l.group)}">Remover</button></td></tr>`;}).join('');
 $('xmlLinksVazio').style.display=ls.length?'none':'block';
}
function setPrice(tr){
 const act=tr.querySelector('.xml-act').value,pi=tr.querySelector('.xml-price'),p=productById(act);
 pi.disabled=act!==''; 
 if(p)pi.value=brl(p.price);
 else if(act==='')pi.value=brl(salePrice(parseMoneyInput(tr.querySelector('.xml-cost').value),parseMoneyInput(tr.querySelector('.xml-ipi').value)));
}
$('xmlRevisao').addEventListener('change',e=>{if(e.target.classList.contains('xml-act'))setPrice(e.target.closest('tr'));rcReview();});
$('xmlRateio').addEventListener('change',applyRateio);
// mudou o IPI da linha: recalcula o preço sugerido (só produto novo; vinculado mantém o preço atual)
['input','money-mask-updated'].forEach(ev=>$('xmlRevisao').addEventListener(ev,e=>{if(e.target.classList.contains('xml-ipi'))setPrice(e.target.closest('tr'));}));
$('xmlMargem').addEventListener('input',()=>document.querySelectorAll('#xmlRevisao tr[data-xn]').forEach(tr=>{if(tr.querySelector('.xml-act').value==='')setPrice(tr);}));
$('xmlArquivos').addEventListener('change',async e=>{
 if(xmlBusy)return;const generation=++xmlGeneration,files=[...e.target.files],notes=[];const keys=new Set(imports().map(n=>n.key)),bad=[];xmlNotes=[];xmlRender();
 for(const f of files){
  try{const text=await f.text(),n=parseNfe(text);n.file=f.name;n.text=text;n.dup=keys.has(n.key)||notes.some(x=>x.key===n.key);notes.push(n);}catch(err){bad.push(f.name);}
 }
 if(generation!==xmlGeneration)return;xmlNotes=notes;
 if(bad.length)toast(`Não foi possível ler: ${bad.join(', ')}`,true);
 xmlRender();
});
$('xmlLinks').addEventListener('click',e=>{const b=e.target.closest('[data-link-group]');if(!b)return;if(!confirm('Remover este vínculo? Na próxima nota o sistema volta a sugerir pelo código/nome.'))return;Object.keys(links()).forEach(k=>{if(links()[k].group===b.dataset.linkGroup)delete links()[k];});if(saveData())toast('Vínculo removido.');});
$('xmlCancelar').addEventListener('click',()=>{if(xmlBusy)return;++xmlGeneration;xmlNotes=[];$('xmlArquivos').value='';xmlRender();});
$('xmlConfirmar').addEventListener('click',async()=>{
 if(xmlBusy||window.ckrSaveLocked||window.ckrStorageCorrompido)return;
 if(!margemOk()){toast('Preencha a margem para produtos novos (%) antes de confirmar a entrada.',true);$('xmlMargem').focus();return;}
 const rows=rcRows(),bad=rows.find(x=>x.act===''&&(x.price<=0||!x.it.name));
 if(bad){toast('Informe o preço de venda de '+bad.it.name+'.',true);return;}
 if(!rows.length){toast('Nenhum item para importar.',true);return;}
 if(rows.some(x=>!Number.isFinite(x.it.qty)||x.it.qty<=0||!Number.isFinite(x.cost)||x.cost<=0||(x.act!==''&&!productById(x.act)))){toast('Confira o produto, a quantidade e o custo positivo.',true);return;}
 const duplicate=rows.find(x=>x.act===''&&(linkedProduct(x.n,x.it)||matchProduct(x.it)));if(duplicate){toast('Já existe cadastro para '+duplicate.it.name+'. Selecione o cadastro correto.',true);return;}
 const seenCodes=new Set();for(const x of rows.filter(r=>r.act==='')){const k=fold(x.it.code||x.it.ean||'');if(k&&seenCodes.has(k)){toast('Código repetido nas novas entradas; importe separadamente.',true);return;}if(k)seenCodes.add(k);}
 if(rows.some(x=>x.act===''&&window.ckr159Catalog?.candidates(data,{id:'new',name:x.it.name,code:x.it.code}).length)&&!confirm('Existem produtos com identidade semelhante. Confirme a necessidade de novos cadastros.'))return;
 const notes=[...new Set(rows.map(x=>x.n))],plans=new Map();
 try{
  for(const n of notes){const el=document.querySelector('[data-rc="'+xmlNotes.indexOf(n)+'"]');plans.set(n,rcPlan(data,n,rows.filter(x=>x.n===n),el.querySelector('.rc-mode').value,el.querySelector('.rc-date').value,todayISO(),hasFullAccess()));}
  const f=notes.filter(n=>plans.get(n).mode!=='stock');if(f.some((n,i)=>f.slice(0,i).some(m=>rcSupplier(n,{supplier:m.supplier,supplierCnpj:m.cnpj})||(plans.get(n).orderId&&plans.get(n).orderId===plans.get(m).orderId))))throw Error('Integre uma nota por fornecedor/pedido por vez para evitar dupla obrigação.');
 }catch(e){toast(e.message,true);return;}
 const financial=notes.filter(n=>plans.get(n).mode!=='stock').length;
 if(!confirm('Confirmar estoque: '+rows.length+' item(ns). Integrar pedidos: '+financial+' nota(s). Nenhum pagamento será criado.'))return;
 xmlBusy=true;$('xmlConfirmar').disabled=true;$('xmlArquivos').disabled=true;$('xmlCancelar').disabled=true;
 const snapshot=JSON.stringify(data);let old=null,persisted=false,novos=0;
 try{
  const savedBefore=localStorage.getItem(STORAGE_KEY);
  for(const n of notes)await xmlPut(n.key,n.text);
  if(localStorage.getItem(STORAGE_KEY)!==savedBefore||JSON.stringify(data)!==snapshot||window.ckrSaveLocked)throw Error('Dados alterados durante a leitura. Confira a operação novamente.');
  old=JSON.parse(snapshot);
  for(const n of notes){const p=plans.get(n);rcPlan(data,n,rows.filter(x=>x.n===n),p.mode==='link'?p.orderId:p.mode,p.received,todayISO(),hasFullAccess());}
  const orderItems=new Map(),now=new Date().toISOString(),actor=currentUserName();
  for(const {n,it,act,cost,price} of rows){
   let p;if(act===''){p={id:id(),name:it.name,code:it.code||it.ean||nextProductCode(),cost,price,stock:0,createdAt:todayISO()};data.products.push(p);novos++;}else p=productById(act);
   saveLink(n,it,p);const lc=stockIn(p,it.qty,cost);
   recordMovement('entrada',p,it.qty,r2(lc*it.qty),'NF-e '+n.number+'/'+n.serie+' · '+n.supplier,{xmlKey:n.key,supplier:n.supplier,supplierCnpj:n.cnpj,nfNumber:n.number,unitCost:lc,xmlItemCode:it.code,xmlLotId:p.layers.at(-1)?.id,receivedDate:plans.get(n).received});
   if(!orderItems.has(n))orderItems.set(n,[]);
   const lineTotal=r2(it.base+it.frete+it.seg+it.outro+it.share+it.ipi);
   orderItems.get(n).push({productId:p.id,name:p.name,qty:it.qty,unit:r2(lineTotal/it.qty),total:lineTotal});
  }
  for(const n of notes){
   const plan=plans.get(n),items=orderItems.get(n),order=rcApply(data,n,plan,items,now,actor,id);
   imports().push({key:n.key,number:n.number,serie:n.serie,supplier:n.supplier,cnpj:n.cnpj,date:n.date,total:n.total,importedAt:now,importedBy:actor,items:items.length,receivedDate:plan.received,factoryOrderId:order?.id||'',financeMode:plan.mode});
  }
  if(localStorage.getItem(STORAGE_KEY)!==savedBefore)throw Error('Outro dispositivo ou aba alterou os registros locais. Recarregue e confira.');
  if(!saveData())throw Error('Gravação não confirmada. Confira antes de repetir.');
  persisted=true;xmlNotes=[];$('xmlArquivos').value='';xmlRender();toast('Entrada feita: '+rows.length+' item(ns), '+novos+' novo(s), '+financial+' nota(s) integrada(s).');
  try{window.ckrEncomendaAfterXml&&window.ckrEncomendaAfterXml();}catch(_){}
 }catch(e){if(old&&!persisted&&!window.ckrSaveLocked){data=old;try{renderAll();}catch(_){}}toast(e.message||String(e),true);}
 finally{xmlBusy=false;$('xmlArquivos').disabled=false;$('xmlCancelar').disabled=false;syncMargem();}
});


// ================= EXPORTAR PARA O CONTADOR =================
async function zipMonth(){
 const ym=$('ctMes').value;
 if(!ym){toast('Escolha o mês.',true);return null;}
 if(!window.JSZip){toast('A biblioteca de ZIP não carregou. Verifique a internet.',true);return null;}
 const zip=new JSZip(),cell=v=>'"'+String(v??'').replace(/"/g,'""')+'"',csv=rows=>'\ufeff'+rows.map(r=>r.map(cell).join(';')).join('\r\n');
 const sales=getSales().filter(s=>localDateKey(s.date).slice(0,7)===ym).sort((a,b)=>new Date(a.date)-new Date(b.date));
 const vr=[['Venda','Data','Cliente','CPF','Produto','Código','Qtd.','Valor unitário','Total do item','Situação','Pagamentos']];
 sales.forEach(s=>s.items.forEach(i=>vr.push([s.id,new Date(s.date).toLocaleString('pt-BR'),s.client,s.cpf,i.name,i.code,i.quantity,brl(i.price),brl(i.lineTotal),s.canceled?'Cancelada':'Ativa',(s.payments||[]).map(p=>`${p.method} ${brl(p.amount)}`).join(' + ')])));
 const notes=imports().filter(n=>String(n.date||'').slice(0,7)===ym).sort((a,b)=>String(a.date).localeCompare(String(b.date)));
 const cr=[['Emissão','Fornecedor','CNPJ/CPF','Número','Série','Chave de acesso','Valor total']];
 const missing=[];
 for(const n of notes){
  cr.push([n.date?new Date(n.date).toLocaleDateString('pt-BR'):'',n.supplier,n.cnpj,n.number,n.serie,n.key,brl(n.total)]);
  let t=null;try{t=await xmlGet(n.key);}catch(e){}
  if(t)zip.file(`xml-compras/${n.key}.xml`,t);else missing.push(`${n.number}/${n.serie} (${n.supplier})`);
 }
 const ativas=sales.filter(s=>!s.canceled);
 zip.file(`vendas-${ym}.csv`,csv(vr));
 zip.file(`compras-${ym}.csv`,csv(cr));
 zip.file('resumo.txt',[`Conceito · pacote do contador · ${ym}`,`Vendas ativas: ${ativas.length} · ${money(ativas.reduce((a,s)=>a+s.total,0))}`,`Vendas canceladas: ${sales.length-ativas.length}`,`Notas de compra (XML): ${notes.length-missing.length} de ${notes.length}`,missing.length?`XML original ausente neste aparelho: ${missing.join('; ')}`:'','As NFC-e de venda são emitidas em outro sistema e não fazem parte deste pacote.'].filter(Boolean).join('\r\n'));
 return {blob:await zip.generateAsync({type:'blob'}),name:`conceito-contador-${ym}.zip`,ym,missing};
}
function saveBlob(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);}
function ctPreview(){
 const ym=$('ctMes').value;if(!ym){$('ctPrev').textContent='';return;}
 const s=getSales().filter(x=>!x.canceled&&localDateKey(x.date).slice(0,7)===ym),n=imports().filter(x=>String(x.date||'').slice(0,7)===ym);
 $('ctPrev').textContent=`${s.length} venda(s) · ${money(s.reduce((a,x)=>a+x.total,0))} · ${n.length} nota(s) de compra com XML`;
}
$('ctBaixar').addEventListener('click',async()=>{const z=await zipMonth();if(z){saveBlob(z.blob,z.name);toast(z.missing.length?'ZIP gerado, mas faltam XML (veja resumo.txt).':'ZIP gerado.',z.missing.length>0);}});
$('ctEnviar').addEventListener('click',async()=>{
 const email=$('ctEmail').value.trim();
 if(!email||!$('ctEmail').checkValidity()){toast('Informe um e-mail válido do contador.',true);return;}
 try{localStorage.setItem(EMAIL_KEY,email);}catch(e){}
 const z=await zipMonth();if(!z)return;
 const title=`Conceito - documentos de ${z.ym}`,text=`Olá! Segue em anexo o pacote de ${z.ym} (XML das compras e planilhas de vendas e compras).`;
 const file=new File([z.blob],z.name,{type:'application/zip'});
 if(navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file],title,text});return;}catch(e){if(e.name==='AbortError')return;}}
 saveBlob(z.blob,z.name);
 location.href=`mailto:${email}?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(text+'\n\n(Anexe o arquivo '+z.name+' que acabou de ser baixado.)')}`;
 toast('ZIP baixado. Anexe o arquivo no e-mail que abriu.');
});
$('ctMes').addEventListener('change',ctPreview);
try{$('ctEmail').value=localStorage.getItem(EMAIL_KEY)||'';}catch(e){}
{const d=new Date();$('ctMes').value=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;}

// ================= PROMISSÓRIAS (a receber) =================
const todayKey=()=>localDateKey(new Date());
const daysBetween=(a,b)=>Math.round((new Date(b+'T12:00:00')-new Date(a+'T12:00:00'))/86400000);
const rr=n=>Math.round(Number(n||0)*100)/100;
const recGot=r=>r.paid?(r.received!=null?Number(r.received):Number(r.amount)):Number(r.received||0);   // quanto já foi recebido da parcela
const recRem=r=>Math.max(0,rr(Number(r.amount||0)-recGot(r)));                                         // quanto ainda falta
const sumRem=a=>rr(a.reduce((x,r)=>x+recRem(r),0));
const REC_DEST={blu:'Caixa BLU',nubank:'Caixa NUBANK',dinheiro:'Dinheiro CAIXA',particular:'Particular (não entra em nenhum caixa)'};
const recPays=r=>Array.isArray(r.recPayments)&&r.recPayments.length?r.recPayments.map(p=>({at:p.at,amount:Number(p.amount)})):(r.paid?[{at:r.paidAt,amount:Number(r.amount)}]:[]);
function recStatus(r){
 if(r.canceled)return {k:'cancelada',t:'Cancelada'};
 if(r.paid)return {k:'recebida',t:'Recebida'};
 const d=daysBetween(todayKey(),r.dueDate),lim=Math.max(1,getSettings().promissory.remindDays);
 if(d<0)return {k:'vencida',t:`Vencida há ${-d} ${-d===1?'dia':'dias'}`,urgent:true,late:true};
 if(d===0)return {k:'avencer',t:'Vence hoje',urgent:true};
 if(d<=lim)return {k:'avencer',t:d===1?'Vence amanhã':`Vence em ${d} dias`,urgent:true};
 return {k:'aberta',t:`Vence em ${d} dias`};
}
function renderProm(){
 const lim=Math.max(1,getSettings().promissory.remindDays),all=receivables().filter(r=>!r.canceled),open=all.filter(r=>!r.paid),late=open.filter(r=>recStatus(r).late),soon=open.filter(r=>recStatus(r).urgent&&!recStatus(r).late);
 const mk=todayKey().slice(0,7),recMonth=all.flatMap(recPays).filter(p=>p.at&&localDateKey(p.at).slice(0,7)===mk);
 $('promAberto').textContent=money(sumRem(open));$('promAbertoNota').textContent=`${open.length} parcela(s) em aberto`;
 $('promVencidas').textContent=money(sumRem(late));$('promVencidasNota').textContent=`${late.length} parcela(s) vencida(s)`;
 $('promAvencer').textContent=money(sumRem(soon));$('promAvencerNota').textContent=`${soon.length} parcela(s) em até ${lim} dia(s)`;
 $('promRecebido').textContent=money(rr(recMonth.reduce((n,p)=>n+p.amount,0)));$('promRecebidoNota').textContent=`${recMonth.length} recebimento(s) neste mês`;
 const urgent=late.length+soon.length,badge=$('menuPromissorias');badge.textContent=urgent;badge.classList.toggle('alert',urgent>0);
 const al=$('promAlerta');al.hidden=!urgent;
 if(urgent)$('promAlertaTexto').textContent=[late.length?`${late.length} parcela(s) de promissória vencida(s) (${money(sumRem(late))})`:'',...[[0,'hoje'],[1,'amanhã']].map(([d,label])=>{const a=soon.filter(r=>daysBetween(todayKey(),r.dueDate)===d);return a.length?`${a.length} vence(m) ${label} (${money(sumRem(a))})`:'';}),soon.some(r=>daysBetween(todayKey(),r.dueDate)>1)?`${soon.filter(r=>daysBetween(todayKey(),r.dueDate)>1).length} em até ${lim} dias`:''].filter(Boolean).join(' · ');
 const q=fold($('promBusca').value).trim(),f=$('promStatus').value,dDe=$('promDe').value,dAte=$('promAte').value;
 const rows=receivables().filter(r=>{const st=recStatus(r);if(st.k==='cancelada')return false;if(q&&!fold(r.client+' '+r.saleId).includes(q))return false;if(dDe&&r.dueDate<dDe)return false;if(dAte&&r.dueDate>dAte)return false;return f==='todas'||(f==='abertas'&&!r.paid)||(f==='vencidas'&&st.late)||(f==='avencer'&&st.urgent&&!st.late)||(f==='recebidas'&&(r.paid||recGot(r)>0.004));}).sort((x,y)=>x.dueDate.localeCompare(y.dueDate)||String(x.client).localeCompare(String(y.client),'pt-BR'));
 $('promRows').innerHTML=rows.map(r=>{
  const st=recStatus(r),got=recGot(r),part=!r.paid&&got>0.004,hasPay=Array.isArray(r.recPayments)&&r.recPayments.length>0;
  const amountCell=money(r.amount)+(part?`<br><small>Recebido ${money(got)} · falta ${money(recRem(r))}</small>`:'');
  const acts=r.paid?`<button type="button" class="row-action" data-rec-undo="${esc(r.id)}">Desfazer</button>`
   :`<button type="button" class="row-action" data-rec-pay="${esc(r.id)}">Receber</button><button type="button" class="row-action" data-rec-date="${esc(r.id)}">Data</button><button type="button" class="row-action" data-rec-wa="${esc(r.id)}">Lembrar</button>${hasPay?`<button type="button" class="row-action" data-rec-undo="${esc(r.id)}">Desfazer</button>`:''}`;
  return `<tr><td>${esc(brDate(r.dueDate))}</td><td><span class="product-name">${esc(r.client||'—')}</span></td><td>Venda ${esc(r.saleId)}<br><small>${esc(dateText(r.saleDate))}</small></td><td>${r.n}/${r.of}</td><td>${amountCell}</td><td><span class="pill ${st.k}">${esc(st.t)}</span>${r.paid?`<br><small>${esc(dateText(r.paidAt))}</small>`:''}</td><td>${acts}</td></tr>`;
 }).join('');
 $('promVazio').style.display=rows.length?'none':'block';
 $('promSubtitulo').textContent=`${rows.length} ${rows.length===1?'parcela':'parcelas'}`;
}

// ----- Receber: valor livre, abate do total do cliente e escolhe o destino -----
let recAtual=null;
const recGet=k=>receivables().find(r=>r.id===k);
const recFmt=v=>Number(v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
const grpKey=r=>r.customerId?'c:'+r.customerId:'n:'+fold(r.client||'');
// Parcelas em aberto do mesmo cliente (a parcela clicada vem primeiro, depois por vencimento).
function clientOpen(r){
 const same=x=>x.id===r.id||((r.customerId||fold(r.client||'')!=='')&&grpKey(x)===grpKey(r));
 return receivables().filter(x=>!x.canceled&&!x.paid&&recRem(x)>0.004&&same(x))
  .sort((a,b)=>(a.id===r.id?-1:b.id===r.id?1:0)||String(a.dueDate).localeCompare(String(b.dueDate))||a.n-b.n);
}
function recPlano(r,valor){
 const lista=clientOpen(r),out=[];let resta=rr(valor);
 for(const x of lista){if(resta<=0.004)break;const v=rr(Math.min(resta,recRem(x)));out.push({r:x,v});resta=rr(resta-v);}
 return {lista,out,total:sumRem(lista)};
}
function recPreview(){
 const r=recGet(recAtual);if(!r)return;
 const v=rr(parseMoneyInput($('recValor').value)),p=recPlano(r,v);
 let t=`Total em aberto de ${r.client||'cliente'}: ${money(p.total)}`;
 if(v>0&&v<=p.total+0.009){
  t+=` · depois deste recebimento: ${money(Math.max(0,rr(p.total-v)))}`;
  t+=p.out.map(({r:x,v:val})=>`\n• Parcela ${x.n}/${x.of} (venc. ${brDate(x.dueDate)}): abate ${money(val)}${rr(recRem(x)-val)<=0.004?' — quitada':` — resta ${money(rr(recRem(x)-val))}`}`).join('');
 }else if(v>p.total+0.009)t+=' · o valor é maior que o total em aberto';
 $('recResumo').textContent=t;$('recResumo').style.whiteSpace='pre-line';
}
function recAbrir(r){
 recAtual=r.id;
 $('recCliente').textContent=`${r.client||'Cliente'} · parcela ${r.n}/${r.of} · venc. ${brDate(r.dueDate)} · falta ${money(recRem(r))}`;
 $('recValor').value=recFmt(recRem(r));$('recDestino').value='';$('recErro').textContent='';
 recPreview();$('recModal').hidden=false;setTimeout(()=>{$('recValor').focus();$('recValor').select();},50);
}
function recFechar(){$('recModal').hidden=true;recAtual=null;}
// Recalcula o recebido/pago de uma parcela a partir dos recebimentos registrados nela.
function recalc(x){
 const ps=x.recPayments||[],got=rr(ps.reduce((n,p)=>n+Number(p.amount||0),0));
 x.received=got;
 if(ps.length&&got>=rr(x.amount)-0.004){const l=ps[ps.length-1];x.paid=true;x.paidAt=l.at;x.paidBy=l.by||'';}
 else{x.paid=false;delete x.paidAt;delete x.paidBy;}
}
function recSalvar(e){
 e.preventDefault();
 const r=recGet(recAtual);if(!r){recFechar();return;}
 const v=rr(parseMoneyInput($('recValor').value)),dest=$('recDestino').value,p=recPlano(r,v),err=t=>{$('recErro').textContent=t;};
 if(!(v>0))return err('Informe o valor recebido.');
 if(!REC_DEST[dest])return err('Escolha para onde vai o pagamento.');
 if(v>p.total+0.009)return err(`O valor é maior que o total em aberto do cliente (${money(p.total)}).`);
 const gid=id(),at=new Date().toISOString(),by=currentUserName();
 p.out.forEach(({r:x,v:val})=>{(x.recPayments=x.recPayments||[]).push({gid,at,amount:val,dest,by});recalc(x);});
 if(dest!=='particular'){
  (data.cashLedger||(data.cashLedger=[])).push({id:id(),date:todayISO(),account:dest,amount:v,kind:'entrada',pair:'',note:`Promissória: ${r.client||'cliente'} (venda ${r.saleId})`,recGid:gid,by,createdAt:at});
 }
 if(saveData()){recFechar();toast(`Recebimento de ${money(v)} registrado${dest==='particular'?' (particular, fora do caixa)':' em '+REC_DEST[dest]}.`);}
}
function recDesfazer(r){
 const ps=r.recPayments||[];
 if(!ps.length){   // recebimento antigo (antes do valor livre)
  if(!confirm('Desfazer o recebimento desta parcela?'))return;
  r.paid=false;delete r.paidAt;delete r.paidBy;delete r.received;
  if(saveData())toast('Recebimento desfeito.');return;
 }
 const last=ps[ps.length-1],gid=last.gid,afet=receivables().filter(x=>(x.recPayments||[]).some(q=>q.gid===gid));
 const total=rr(afet.reduce((n,x)=>n+x.recPayments.filter(q=>q.gid===gid).reduce((s,q)=>s+Number(q.amount||0),0),0));
 if(!confirm(`Desfazer o último recebimento de ${money(total)} (${REC_DEST[last.dest]||last.dest})${afet.length>1?`, abatido em ${afet.length} parcelas`:''}?${last.dest&&last.dest!=='particular'?'\n\nA entrada correspondente no caixa também será removida.':''}`))return;
 afet.forEach(x=>{x.recPayments=x.recPayments.filter(q=>q.gid!==gid);recalc(x);});
 data.cashLedger=(data.cashLedger||[]).filter(e=>e.recGid!==gid);
 if(saveData())toast('Recebimento desfeito.');
}
// Altera o vencimento de uma parcela em aberto (e grava também na venda, para o recibo sair com a data nova).
function recMudarData(r){
 if(!r||r.paid)return;
 const raw=prompt(`Novo vencimento da parcela ${r.n}/${r.of} (${r.client||'cliente'}).\nDigite no formato dd/mm/aaaa:`,brDate(r.dueDate));
 if(raw===null)return;
 const mt=/^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\s*$/.exec(raw);
 const nd=mt?`${mt[3]}-${mt[2].padStart(2,'0')}-${mt[1].padStart(2,'0')}`:'';
 const chk=new Date(nd+'T12:00:00');
 if(!mt||isNaN(chk)||localDateKey(chk)!==nd){toast('Data inválida. Use dd/mm/aaaa.',true);return;}
 r.dueDate=nd;
 const movs=data.movements.filter(x=>x.type==='venda'&&(x.saleId||x.id)===r.saleId);
 const proms=movs.length?(movs[0].payments||[]).filter(p=>p.method===PM.PROM):[];
 if(proms.length===1)movs.forEach(x=>(x.payments||[]).forEach(p=>{if(p.method===PM.PROM){const arr=promissorySchedule(p).map(s=>s.dueDate);arr[r.n-1]=nd;p.dueDates=arr;}}));
 if(saveData())toast('Vencimento alterado.');
}
$('promRows').addEventListener('click',e=>{
 const pay=e.target.closest('[data-rec-pay]'),undo=e.target.closest('[data-rec-undo]'),wa=e.target.closest('[data-rec-wa]'),dt=e.target.closest('[data-rec-date]');
 if(dt){recMudarData(recGet(dt.dataset.recDate));return;}
 if(pay){const r=recGet(pay.dataset.recPay);if(r)recAbrir(r);}
 else if(undo){const r=recGet(undo.dataset.recUndo);if(r)recDesfazer(r);}
 else if(wa){
  const r=recGet(wa.dataset.recWa);if(!r)return;
  const c=r.customerId?customerById(r.customerId):null,ph=c?digits(c.phone):'',num=ph&&ph.length<=11?'55'+ph:ph,late=recStatus(r).late;
  const msg=`Olá${r.client?' '+r.client:''}! Passando para lembrar da parcela ${r.n}/${r.of} da sua compra na Conceito, no valor de ${money(recRem(r))}, que ${late?'venceu':'vence'} em ${brDate(r.dueDate)}. Qualquer dúvida, é só chamar.`;
  window.open(`https://wa.me/${num}?text=${encodeURIComponent(msg)}`,'_blank','noopener');
  if(!num)toast('Cliente sem telefone cadastrado: escolha a conversa no WhatsApp.');
 }
});
bindMoneyMask($('recValor'));
$('recValor').addEventListener('input',recPreview);
$('recForm').addEventListener('submit',recSalvar);
$('recFechar').addEventListener('click',recFechar);
$('recModal').addEventListener('click',e=>{if(e.target===$('recModal'))recFechar();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('recModal').hidden)recFechar();});
['promBusca'].forEach(k=>$(k).addEventListener('input',renderProm));['promDe','promAte'].forEach(k=>$(k).addEventListener('change',renderProm));$('promLimparData').addEventListener('click',()=>{$('promDe').value='';$('promAte').value='';renderProm();});$('promStatus').addEventListener('change',renderProm);
setInterval(renderProm,600000);

// ================= TAXAS E CRÉDITO DA FÁBRICA =================
const RATE_ROWS=[['debit','Débito'],['cash','Crédito à vista'],['r2','Crédito 2x a 6x'],['r7','Crédito 7x a 12x'],['r13','Crédito 13x a 17x'],['r18','Crédito 18x a 21x']];
$('taxasTabela').innerHTML=RATE_ROWS.map(([k,l])=>`<tr><td>${l}</td><td><input class="rate-input" data-rate="vm.${k}" inputmode="decimal" autocomplete="off" aria-label="${l} Visa e Master"></td><td><input class="rate-input" data-rate="ae.${k}" inputmode="decimal" autocomplete="off" aria-label="${l} Amex e Elo"></td></tr>`).join('');
document.querySelectorAll('#panel-taxas .rate-input,#bluOnline,#bluExtraParcela,#fabCreditoPct').forEach(bindPercentInput);
let taxasDirty=false;
const fmtPct=v=>Number(v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
function fabInfo(){const p=Math.min(100,parsePercentInput($('fabCreditoPct').value));$('fabLucroInfo').textContent=`${fmtPct(p)}% vira crédito com a fábrica e ${fmtPct(100-p)}% entra como lucro da loja. Ex.: venda de R$ 1.000,00 → ${money(p*10)} de crédito e ${money((100-p)*10)} de lucro.`;}
function loadTaxasForm(){
 const st=getSettings();
 document.querySelectorAll('#panel-taxas [data-rate]').forEach(i=>{const [b,k]=i.dataset.rate.split('.');i.value=fmtPct(st.rates[b][k]);});
 $('bluOnline').value=fmtPct(st.blu.online);$('bluExtraDe').value=st.blu.extraFrom;$('bluExtraParcela').value=fmtPct(st.blu.extraPerInstallment);
 $('fabCreditoPct').value=fmtPct(st.factoryCreditPct);$('promLembreteDias').value=st.promissory.remindDays;
 fabInfo();taxasDirty=false;
}
$('taxasForm').addEventListener('input',()=>{taxasDirty=true;fabInfo();});
$('taxasForm').addEventListener('submit',e=>{
 e.preventDefault();
 const st={rates:{vm:{},ae:{}}};
 document.querySelectorAll('#panel-taxas [data-rate]').forEach(i=>{const [b,k]=i.dataset.rate.split('.');st.rates[b][k]=parsePercentInput(i.value);});
 st.blu={online:parsePercentInput($('bluOnline').value),extraFrom:Math.max(1,Math.round(Number($('bluExtraDe').value)||10)),extraPerInstallment:parsePercentInput($('bluExtraParcela').value)};
 st.factoryCreditPct=Math.min(100,parsePercentInput($('fabCreditoPct').value));
 st.promissory={remindDays:Math.max(1,Math.round(Number($('promLembreteDias').value)||1))};
 // Atualiza somente os parâmetros desta tela, sem apagar preferências de outros módulos (ex.: quoteDays).
 const atual=data.settings&&typeof data.settings==='object'&&!Array.isArray(data.settings)?data.settings:{};
 data.settings={...atual,
  rates:{...(atual.rates||{}),vm:{...((atual.rates||{}).vm||{}),...st.rates.vm},ae:{...((atual.rates||{}).ae||{}),...st.rates.ae}},
  blu:{...(atual.blu||{}),...st.blu},
  factoryCreditPct:st.factoryCreditPct,
  promissory:{...(atual.promissory||{}),...st.promissory}
 };
 if(saveData()){loadTaxasForm();toast('Configurações salvas. Valem para as próximas vendas.');}
});
$('taxasPadrao').addEventListener('click',()=>{
 if(!confirm('Voltar todas as taxas e percentuais para os valores padrão?'))return;
 const atual=data.settings&&typeof data.settings==='object'&&!Array.isArray(data.settings)?data.settings:{};
 // Exclui apenas as propriedades que esta tela controla. getSettings() recupera os padrões de DEFAULT_SETTINGS.
 // Outras configurações (ex.: quoteDays) e chaves futuras são preservadas.
 const novo={...atual};
 for(const k of ['rates','blu','factoryCreditPct'])delete novo[k];
 if(atual.promissory&&typeof atual.promissory==='object'&&!Array.isArray(atual.promissory)){
  novo.promissory={...atual.promissory};delete novo.promissory.remindDays;
  if(!Object.keys(novo.promissory).length)delete novo.promissory;
 }
 data.settings=novo;
 if(saveData()){loadTaxasForm();toast('Valores padrão restaurados.');}
});
const ledger=()=>data.factoryLedger||(data.factoryLedger=[]);
const manual=()=>data.factoryCreditsManual||(data.factoryCreditsManual=[]);
const orders=()=>data.factoryOrders||(data.factoryOrders=[]);
// v138: confirmação documental independente do recebimento e do pagamento.
const pedDoc=(o,p)=>p.paid||p.documentStatus==='confirmado'?'confirmado':p.documentStatus==='previsto'?'previsto':o.legacyObligation?'confirmado':'previsto';
window.ckrParcelaFabricaConfirmada=(o,p)=>pedDoc(o,p)==='confirmado';
const pedFornecedor=o=>o.supplier||(/zeflex/i.test(o.note||'')?'Zeflex':/\bsoft\b/i.test(o.note||'')?'Soft':'Ortobom');
const pedLog=o=>o.legacyObligation?'legado':o.delivered?'entregues':(['fabricacao','transporte'].includes(o.logisticsStatus)?o.logisticsStatus:'aguardando');
const pedLogLabel=o=>({legado:'Obrigação anterior',entregues:'Recebido integralmente',fabricacao:'Em fabricação',transporte:'Em transporte',aguardando:'Pedido realizado'})[pedLog(o)];
const pedInRange=(day,from,to)=>(!from||day>=from)&&(!to||day<=to);
const pedSearch=(o,p,q)=>!q||fold([o.num,'Nº '+o.num,o.date,brDate(o.date),pedFornecedor(o),o.orderReference,o.invoiceNumber,o.note,o.payMethod,pedLogLabel(o),o.legacyObligation?'obrigação anterior manual':'',...(o.items||[]).map(i=>i.name),...(p?[p]:(o.installments||[])).flatMap(x=>[x.reference,x.dueDate,brDate(x.dueDate),x.amount,money(x.amount),x.method])].join(' ')).includes(fold(q).trim());
const pedDocPill=(o,p)=>`<span class="pill ${pedDoc(o,p)==='confirmado'?'recebida':'avencer'}">${pedDoc(o,p)==='confirmado'?'Confirmado':'Previsto / a conferir'}</span>`;
const pedDocButton=(o,p)=>p.paid?'':`<button type="button" class="row-action" data-ped-doc="${esc(o.id)}|${p.n}">${pedDoc(o,p)==='confirmado'?'Revisar boleto':'Confirmar boleto'}</button>`;
function pedOpenDoc(btn){
 if(!hasFullAccess()){toast('Somente administrador pode confirmar boletos.',true);return;}
 const [oid,n]=btn.dataset.pedDoc.split('|'),o=orders().find(x=>x.id===oid),p=o?.installments.find(x=>String(x.n)===n);if(!p||p.paid)return;
 const ov=document.createElement('div');ov.className='ped-modal';ov.innerHTML=`<div class="ped-modal-box" role="dialog" aria-modal="true"><h3>Conferência documental da parcela</h3><p>${esc(pedFornecedor(o))} · Pedido nº ${o.num} · ${p.n}/${p.of}</p><label class="field">Situação<select class="pdStatus"><option value="confirmado">Confirmado pelo fornecedor</option><option value="previsto">Previsto / a conferir</option></select></label><label class="field">Vencimento<input type="date" class="pdDue" value="${esc(p.dueDate)}"></label><label class="field">Valor (R$)<input class="pdAmount" inputmode="numeric" value="${fmtBR(p.amount)}"></label><label class="field">Identificador do boleto (opcional)<input class="pdRef" maxlength="100" value="${esc(p.reference||'')}"></label><p class="payment-notice">Confirmação não é pagamento. Vencimentos confirmados não serão recalculados na chegada.</p><div class="form-actions"><button class="button button-primary pdSave" type="button">Salvar</button><button class="button button-light pdClose" type="button">Cancelar</button></div></div>`;
 document.body.appendChild(ov);const q=s=>ov.querySelector(s);q('.pdStatus').value='confirmado';bindMoneyMask(q('.pdAmount'));q('.pdClose').onclick=()=>ov.remove();ov.onclick=e=>{if(e.target===ov)ov.remove();};
 q('.pdSave').onclick=()=>{const due=q('.pdDue').value,amount=r2(parseMoneyInput(q('.pdAmount').value)),status=q('.pdStatus').value,reference=q('.pdRef').value.trim();if(!due||!(amount>0)){toast('Informe vencimento e valor positivo.',true);return;}if(reference&&!/^\d+\s*\/\s*\d+$/.test(reference)&&orders().some(x=>x.installments.some(y=>y!==p&&fold(y.reference).trim()===fold(reference).trim()))){toast('Identificador de boleto já cadastrado.',true);return;}if((due!==p.dueDate||amount!==p.amount)&&!confirm('Alterar o vencimento ou valor registrado da parcela?'))return;
 p.documentStatus=status;p.documentReviewedAt=new Date().toISOString();p.documentReviewedBy=currentUserName();p.reference=reference;p.dueDate=due;p.days=keyDiff(pedBaseFor(o,p),due);p.amount=amount;delete p.baseDue;if(o.legacyObligation)o.total=o.remainder=r2(o.installments.reduce((s,x)=>s+Number(x.amount),0));ov.remove();if(saveData())toast(status==='confirmado'?'Boleto confirmado, sem lançamento financeiro.':'Parcela mantida como previsão.');};
}
function pedEditLog(o){
 if(!hasFullAccess()||o.legacyObligation||o.delivered)return;
 const ov=document.createElement('div');ov.className='ped-modal';ov.innerHTML=`<div class="ped-modal-box" role="dialog" aria-modal="true"><h3>Acompanhamento do pedido nº ${o.num}</h3><label class="field">Fornecedor<input class="plSupplier" value="${esc(pedFornecedor(o))}"></label><label class="field">Referência<input class="plRef" value="${esc(o.orderReference||'')}"></label><label class="field">Situação logística<select class="plStatus"><option value="aguardando">Pedido realizado</option><option value="fabricacao">Em fabricação</option><option value="transporte">Em transporte</option></select></label><label class="field">Previsão de chegada<input type="date" class="plEta" value="${esc(o.expectedArrival||'')}"></label><p class="payment-notice">Não altera o estoque nem confirma boletos.</p><div class="form-actions"><button type="button" class="button button-primary plSave">Salvar</button><button type="button" class="button button-light plClose">Cancelar</button></div></div>`;document.body.appendChild(ov);const q=s=>ov.querySelector(s);q('.plStatus').value=pedLog(o);q('.plClose').onclick=()=>ov.remove();ov.onclick=e=>{if(e.target===ov)ov.remove();};q('.plSave').onclick=()=>{const eta=q('.plEta').value;if(eta&&eta<o.date){toast('A previsão não pode anteceder o pedido.',true);return;}o.supplier=q('.plSupplier').value.trim()||'Ortobom';o.orderReference=q('.plRef').value.trim();o.logisticsStatus=q('.plStatus').value;o.expectedArrival=eta;ov.remove();if(saveData())toast('Acompanhamento atualizado.');};
}
function factoryStats(){
 const sales=r2(data.movements.filter(m=>m.type==='venda'&&!m.canceled).reduce((x,m)=>x+Number(m.factoryCredit||0),0)+(typeof window.ckrServicoCredito==='function'?window.ckrServicoCredito():0)+(typeof window.ckrEncomendaCredito==='function'?window.ckrEncomendaCredito():0)),man=r2(manual().reduce((x,e)=>x+Number(e.amount||0),0));
 const acc=r2(sales+man),used=r2(ledger().reduce((x,e)=>x+Number(e.amount||0),0));
 return {sales,man,acc,used,bal:r2(acc-used)};
}
function renderFactory(){
 const f=factoryStats();
 $('fabAcumulado').textContent=money(f.acc);$('fabUtilizado').textContent=money(f.used);$('fabSaldo').textContent=money(f.bal);
 $('fabLinhas').innerHTML=ledger().slice().reverse().map(e=>`<tr><td>${esc(dateText(e.date))}</td><td>${esc(e.note||'—')}</td><td>${money(e.amount)}</td><td>${e.orderId?'<span class="pill aberta">Pedido</span>':`<button type="button" class="row-action delete" data-fab-del="${esc(e.id)}">Desfazer</button>`}</td></tr>`).join('');
 $('fabVazio').style.display=ledger().length?'none':'block';
 renderCreditos();
}
$('fabUsar').addEventListener('click',()=>{
 const f=factoryStats(),raw=prompt(`Uso de crédito com a fábrica (saldo ${money(f.bal)}). Valor em R$ — digite 1050 para R$ 10,50:`,'');
 if(raw===null)return;const v=parseMoneyInput(raw);
 if(v<=0){toast('Informe um valor maior que zero.',true);return;}
 if(v>f.bal+0.009){toast(`O valor é maior que o saldo disponível (${money(f.bal)}).`,true);return;}
 const note=prompt('Descrição (ex.: compra de colchões, pedido 123):','')||'';
 ledger().push({id:id(),date:new Date().toISOString(),amount:v,note,by:currentUserName()});
 if(saveData())toast(`Uso de ${money(v)} registrado.`);
});
$('fabLinhas').addEventListener('click',e=>{const b=e.target.closest('[data-fab-del]');if(!b||!confirm('Desfazer este lançamento e devolver o valor ao saldo?'))return;data.factoryLedger=ledger().filter(x=>x.id!==b.dataset.fabDel);if(saveData())toast('Lançamento desfeito.');});

// ================= TODOS OS CRÉDITOS (qualquer data) =================
const keyToIso=k=>new Date(k+'T12:00:00').toISOString();
function creditRows(){
 const sales=new Map();
 data.movements.forEach(mv=>{
  if(mv.type!=='venda'||mv.canceled)return;
  const k=mv.saleId||mv.id;let x=sales.get(k);
  if(!x){x={kind:'venda',key:k,date:mv.date,client:mv.client||'',total:0,credit:0,payments:mv.payments||[]};sales.set(k,x);}
  x.total+=Number(mv.total||0);x.credit+=Number(mv.factoryCredit||0);
 });
 const rows=[];
 sales.forEach(x=>{
  const card=x.payments.some(p=>p.method===PM.DEBIT||p.method===PM.CREDIT||p.method===PM.BLU);
  const base={...x,credit:r2(x.credit),total:r2(x.total),text:`Venda ${x.key} · ${x.client||'sem cliente'} · total ${money(x.total)} · ${x.payments.map(payLabel).join(' | ')}`};
  if(base.credit>0.004)rows.push(base);else if(card)rows.push({...base,noCredit:true});
 });
 (typeof window.ckrServicos==='function'?window.ckrServicos():[]).forEach(sv=>{const c=r2(Number((sv.payment||{}).factoryCredit||0));if(c>0.004)rows.push({kind:'venda',key:sv.id,date:sv.date,credit:c,text:`Serviço · ${sv.description||''} · ${sv.client||'sem cliente'} · total ${money(sv.amount)} · ${payLabel(sv.payment)}`});});
 (typeof window.ckrEncomendaCreditos==='function'?window.ckrEncomendaCreditos():[]).forEach(x=>rows.push({kind:'venda',key:x.key,date:keyToIso(x.date),credit:x.credit,text:`${x.label} (produto ainda não entregue) · ${x.client||'sem cliente'}`}));
 manual().forEach(e=>rows.push({kind:'manual',key:e.id,date:e.date,credit:Number(e.amount),adjustment:e.kind==='balanceAdjustment',text:`${e.note||'Crédito lançado manualmente'}${e.by?' · por '+e.by:''}`}));
 return rows.sort((a,b)=>new Date(b.date)-new Date(a.date));
}
function renderCreditos(){
 const org=$('fabFiltroOrigem').value,q=fold($('fabFiltroBusca').value),de=$('fabFiltroDe').value,ate=$('fabFiltroAte').value,sem=$('fabFiltroSem').checked;
 const rows=creditRows().filter(r=>{
  if(r.noCredit&&!sem)return false;
  if(org==='venda'&&r.kind!=='venda')return false;
  if(org==='manual'&&r.kind!=='manual')return false;
  const d=localDateKey(r.date);if(de&&d<de)return false;if(ate&&d>ate)return false;
  return !q||fold(r.text).includes(q);
 });
 const sum=r2(rows.reduce((s,r)=>s+r.credit,0));
 $('fabCredLinhas').innerHTML=rows.map(r=>`<tr><td>${esc(dateText(r.date))}</td><td>${r.kind==='venda'?(r.noCredit?'<span class="pill cancelada">Venda sem crédito</span>':'<span class="pill entrada">Venda · cartão fábrica</span>'):(r.adjustment?'<span class="pill aberta">Ajuste de saldo</span>':'<span class="pill aberta">Manual</span>')}</td><td>${esc(r.text)}</td><td>${r.noCredit?'—':money(r.credit)}</td><td>${r.kind==='manual'&&!r.adjustment?`<button type="button" class="row-action delete" data-fab-man-del="${esc(r.key)}">Excluir</button>`:''}</td></tr>`).join('');
 $('fabCredVazio').style.display=rows.length?'none':'block';
 $('fabCredResumo').textContent=`${rows.length} lançamento(s) · total ${money(sum)}${de||ate?'':' · sem filtro de data: aparecem todos os créditos, de qualquer dia'}`;
}
['fabFiltroOrigem','fabFiltroDe','fabFiltroAte','fabFiltroSem'].forEach(k=>$(k).addEventListener('change',renderCreditos));
$('fabFiltroBusca').addEventListener('input',renderCreditos);
bindMoneyMask($('fabManValor'));$('fabManData').value=localDateKey(new Date());
$('fabManAdd').addEventListener('click',()=>{
 const key=$('fabManData').value||localDateKey(new Date()),v=r2(parseMoneyInput($('fabManValor').value)),note=$('fabManDesc').value.trim();
 if(v<=0){toast('Informe o valor do crédito.',true);return;}
 manual().push({id:id(),date:keyToIso(key),amount:v,note:note||'Crédito lançado manualmente',by:currentUserName()});
 if(saveData()){$('fabManValor').value='';$('fabManDesc').value='';toast(`Crédito de ${money(v)} adicionado.`);}
});
$('fabCredLinhas').addEventListener('click',e=>{
 const b=e.target.closest('[data-fab-man-del]');if(!b)return;
 const x=manual().find(c=>c.id===b.dataset.fabManDel);if(!x||x.kind==='balanceAdjustment')return;
 if(factoryStats().bal-Number(x.amount)<-0.009){toast('Não dá para excluir: esse crédito já foi usado em parte (o saldo ficaria negativo).',true);return;}
 if(!confirm(`Excluir o crédito de ${money(x.amount)}?`))return;
 data.factoryCreditsManual=manual().filter(c=>c.id!==x.id);if(saveData())toast('Crédito excluído.');
});

// ================= PEDIDOS À FÁBRICA =================
const PED_PAY=['Pix','Boleto','Transferência','Dinheiro','Cartão de crédito','Cartão de débito','Outro'];
// Pagamento imediato: as parcelas já ficam como pagas. Boleto, cartão de crédito e outro: ficam em aberto, com lembrete.
const PED_IMEDIATO=['Pix','Dinheiro','Transferência','Cartão de débito'];
const PED_PRAZOS=[['0','À vista'],['30','30 dias'],['30/60','30/60'],['30/60/90','30/60/90'],['30/60/90/120','30/60/90/120'],['custom','Personalizado…']];
const addDaysKey=(key,n)=>{const [y,mo,d]=key.split('-').map(Number);return localDateKey(new Date(y,mo-1,d+n));};
const keyDiff=(a,b)=>{const [y1,m1,d1]=a.split('-').map(Number),[y2,m2,d2]=b.split('-').map(Number);return Math.round((new Date(y2,m2-1,d2)-new Date(y1,m1-1,d1))/86400000);};
const parseTerms=raw=>[...new Set(String(raw).split(/[^\d]+/).filter(Boolean).map(Number))].filter(n=>n>=0&&n<=720).sort((a,b)=>a-b);
// Boleto: prazo conta a partir da data da nota (quando o pedido foi entregue); demais formas, a partir da data do pedido
const pedIsBoleto=(o,p)=>(p.method||o.payMethod)==='Boleto';
const pedBaseFor=(o,p)=>(o.invoiceDate&&pedIsBoleto(o,p))?o.invoiceDate:o.date;
// Número do pedido: pedidos novos recebem o próximo número; os antigos são numerados pela ordem de criação (e o número fica guardado)
function pedEnsureNums(){
 const all=orders();let max=Math.max(0,...all.map(o=>o.num||0));
 all.filter(o=>!o.num).sort((a,b)=>String(a.createdAt||a.date).localeCompare(String(b.createdAt||b.date))).forEach(o=>{o.num=++max;});
 return max;
}
const pedNextNum=()=>pedEnsureNums()+1;
const termsText=t=>(t.length===1&&t[0]===0)?'À vista':t.join('/')+' dias';
const fmtBR=v=>v>0?v.toLocaleString('pt-BR',{minimumFractionDigits:2}):'';
function pedItemRow(prod){
 const tr=document.createElement('tr');
 if(prod)tr.dataset.pid=prod.id;
 tr.innerHTML=`<td><input class="pedNome" list="pedProdutos" autocomplete="off" placeholder="Produto (digite o nome)">${prod?`<small class="ped-est">Estoque atual: ${Number(prod.stock||0)}</small>`:''}</td><td><input class="pedQtd" type="number" min="1" step="1" value="1"></td><td><input class="pedUnit" type="text" inputmode="numeric" autocomplete="off" placeholder="0,00"></td><td class="pedLinha">R$ 0,00</td><td><button type="button" class="cart-remove pedDel" aria-label="Remover produto">×</button></td>`;
 $('pedItens').appendChild(tr);
 bindMoneyMask(tr.querySelector('.pedUnit'));
 if(prod){const nm=tr.querySelector('.pedNome');nm.value=prod.name;nm.readOnly=true;tr.querySelector('.pedUnit').value=fmtBR(Number(prod.cost||0));}
 tr.querySelector('.pedUnit').addEventListener('money-mask-updated',pedSync);
 tr.querySelector('.pedQtd').addEventListener('input',pedSync);
 return tr;
}
// Lista vertical de produtos do estoque (com estoque atual) para marcar o que comprar
function pedPickRender(){
 const q=fold($('pedPickBusca').value),sel=new Set([...$('pedItens').querySelectorAll('tr[data-pid]')].map(t=>t.dataset.pid));
 const list=data.products.filter(p=>window.ckr159Catalog?.active(data,p)!==false&&(!q||(window.ckr159Catalog?window.ckr159Catalog.matches(data,p,q):fold(p.name+' '+(p.code||'')).includes(q)))).sort(byName);
 $('pedPickLista').innerHTML=list.length?list.map(p=>{const st=Number(p.stock||0),cls=st<=0?'zero':st<=2?'low':'';return `<label class="ped-pick-row"><input type="checkbox" data-pick="${esc(p.id)}"${sel.has(p.id)?' checked':''}><span class="nm">${esc(p.name)}${p.code?` <small>· ${esc(p.code)}</small>`:''}</span><span class="est ${cls}">Estoque atual: <b>${st}</b>${st<=0?' · sem estoque':st<=2?' · baixo':''}</span></label>`;}).join(''):'<p class="ped-pick-empty">Nenhum produto encontrado.</p>';
}
function pedState(){
 const items=[...$('pedItens').querySelectorAll('tr')].map(tr=>{
  const name=tr.querySelector('.pedNome').value.trim(),qty=Math.floor(Number(tr.querySelector('.pedQtd').value)||0),unit=r2(parseMoneyInput(tr.querySelector('.pedUnit').value));
  return {tr,pid:tr.dataset.pid||'',name,qty,unit,total:r2(qty*unit)};
 });
 const total=r2(items.reduce((s,i)=>s+i.total,0)),f=factoryStats(),use=$('pedUsarCredito').checked;
 const credit=use?r2(parseMoneyInput($('pedCredito').value)):0;
 const rest=Math.max(0,r2(total-Math.min(credit,total)));
 return {items,total,f,use,credit,rest};
}
// ---- Formas de pagamento do restante (uma ou mais linhas) ----
function pedPixAccounts1574(){const t=document.createElement('select');t.innerHTML=window.ckrAccountOptions?.()||'';return [...t.options].filter(o=>o.value.startsWith('caixa:')&&o.value!=='caixa:agenda');}
function pedPays(){
 return [...$('pedPagamentos').querySelectorAll('.ped-pag')].map(r=>{
  const method=r.querySelector('.pagForma').value,imm=PED_IMEDIATO.includes(method);
  const sel=r.querySelector('.pagPrazo').value,raw=sel==='custom'?r.querySelector('.pagCustom').value:sel;
  return {row:r,method,imm,account:r.querySelector('.pagPixAccount')?.value||'',terms:imm?[0]:parseTerms(raw),amount:r2(parseMoneyInput(r.querySelector('.pagValor').value))};
 });
}
function pedPagRow(){
 const d=document.createElement('div');d.className='ped-pag';
 d.innerHTML=`<label class="field">Forma de pagamento<select class="pagForma"><option value="">Selecione...</option>${PED_PAY.map(x=>`<option>${esc(x)}</option>`).join('')}</select></label><label class="field">Valor (R$)<input class="pagValor" type="text" inputmode="numeric" autocomplete="off" placeholder="0,00"></label><label class="field pagPixBox" hidden>Conta de origem do PIX<select class="pagPixAccount"><option value="">Selecione a conta</option></select></label><label class="field pagPrazoBox">Prazo<select class="pagPrazo">${PED_PRAZOS.map(([v,t])=>`<option value="${v}"${v==='30'?' selected':''}>${t}</option>`).join('')}</select></label><label class="field pagCustomBox" hidden>Dias das parcelas<input class="pagCustom" type="text" autocomplete="off" placeholder="Ex.: 30/45/60"></label><button type="button" class="cart-remove pagDel" aria-label="Remover forma de pagamento">×</button>`;
 $('pedPagamentos').appendChild(d);const acc=d.querySelector('.pagPixAccount');for(const o of pedPixAccounts1574())acc.appendChild(new Option(o.textContent,o.value));
 const v=d.querySelector('.pagValor');
 v.addEventListener('input',()=>{v.dataset.manual='1';pedSync();});   // registrado ANTES da máscara
 bindMoneyMask(v);
 v.addEventListener('change',pedAutoAdd);
 d.querySelector('.pagForma').addEventListener('change',e=>{
  const rows=[...$('pedPagamentos').querySelectorAll('.ped-pag')];
  // Escolheu Pix na última linha: digita o valor do Pix e abre outra linha para a forma/prazo do que sobrar
  if(e.target.value!=='Pix')d.querySelector('.pagPixAccount').value='';
  pedSync();
 });
 d.querySelector('.pagPrazo').addEventListener('change',pedSync);
 d.querySelector('.pagCustom').addEventListener('input',pedSync);
 d.querySelector('.pagDel').addEventListener('click',()=>{d.remove();pedSync();});
 return d;
}
// Se digitou um valor menor que o restante, abre automaticamente outra forma de pagamento para o que falta
function pedAutoAdd(){
 const s=pedState(),pays=pedPays();if(!pays.length||s.rest<=0.004)return;
 const falta=r2(s.rest-pays.reduce((a,p)=>a+p.amount,0)),last=pays[pays.length-1].row;
 if(falta>0.004&&last.querySelector('.pagValor').dataset.manual)pedPagRow();
 pedSync();
}
function pedSync(){
 let s=pedState();
 if(s.use&&!$('pedCredito').dataset.manual){$('pedCredito').value=fmtBR(Math.min(s.f.bal,s.total));s=pedState();}
 s.items.forEach(i=>{i.tr.querySelector('.pedLinha').textContent=money(i.total);});
 $('pedTotal').textContent=money(s.total);$('pedItensVazio').hidden=s.items.length>0;
 $('pedCreditoBox').hidden=!s.use;
 $('pedSaldoInfo').textContent=`Saldo disponível: ${money(s.f.bal)}`;
 const hasRest=s.rest>0.004,box=$('pedPagamentos');
 $('pedRestoBox').hidden=!hasRest;
 $('pedRestoInfo').textContent=s.total<=0?'Adicione os produtos para ver o total.':(hasRest?`Crédito usado: ${money(Math.min(s.credit,s.total))} · Restante a pagar: ${money(s.rest)}`:`Pedido totalmente pago com o crédito da fábrica (${money(s.total)}).`);
 if(!hasRest){box.innerHTML='';$('pedFalta').textContent='';$('pedPreview').innerHTML='';return;}
 if(!box.querySelector('.ped-pag'))pedPagRow();
 let rows=[...box.querySelectorAll('.ped-pag')];
 const last=rows[rows.length-1],lv=last.querySelector('.pagValor');
 if(!lv.dataset.manual){   // a última linha sem valor digitado recebe sozinha o que falta
  const others=r2(rows.slice(0,-1).reduce((a,r)=>a+r2(parseMoneyInput(r.querySelector('.pagValor').value)),0));
  lv.value=fmtBR(Math.max(0,r2(s.rest-others)));
 }
 const pays=pedPays();
 pays.forEach(p=>{
  p.row.querySelector('.pagPixBox').hidden=p.method!=='Pix';p.row.querySelector('.pagPrazoBox').hidden=p.imm;
  p.row.querySelector('.pagCustomBox').hidden=p.imm||p.row.querySelector('.pagPrazo').value!=='custom';
  p.row.querySelector('.pagDel').hidden=pays.length<2;
 });
 const sum=r2(pays.reduce((a,p)=>a+p.amount,0)),falta=r2(s.rest-sum),fl=$('pedFalta');
 fl.textContent=Math.abs(falta)<0.005?`Formas de pagamento conferem com o restante (${money(s.rest)}).`:(falta>0?`Falta distribuir ${money(falta)}. Use outra forma de pagamento abaixo.`:`As formas passam ${money(-falta)} do restante.`);
 fl.style.color=Math.abs(falta)<0.005?'#0f7b4d':'#b3261e';
 const date=$('pedData').value||localDateKey(new Date());
 const ok=pays.filter(p=>p.method&&p.amount>0.004&&p.terms.length);
 const inst=pedBuild(ok,date,'');
 const temBoleto=ok.some(p=>p.method==='Boleto');
 $('pedPreview').innerHTML=inst.length?inst.map(p=>`${esc(p.method)} · ${p.days===0?'À vista':p.days+' dias'} · ${brDate(p.dueDate)} · <b>${money(p.amount)}</b>${p.paid?' · paga':' · em aberto'}`).join('<br>')+(temBoleto?'<br><i>Quando o pedido for entregue, você informa a data da nota e os boletos passam a contar a partir dela. Também dá para mudar data e valor de cada boleto em "Pedidos registrados" (os dias se ajustam sozinhos).</i>':''):(ok.length===0?'Escolha a forma de pagamento e o valor.':'Informe os dias das parcelas, ex.: 30/60/90.');
}
// Monta as parcelas de todas as formas de pagamento, ordenadas por vencimento
function pedBuild(pays,date,now){
 const raw=[];
 pays.forEach(p=>{const parts=splitInstallments(p.amount,p.terms.length);p.terms.forEach((t,i)=>{const paid=p.imm||t===0;raw.push({method:p.method,days:t,dueDate:addDaysKey(date,t),amount:parts[i],paid,paidAt:paid?now:'',...(p.method==='Pix'&&p.account&&now?{payment:{date,method:'Pix',account:p.account,credit:false,by:currentUserName(),at:now},paidAt:keyToIso(date)}:{})});});});
 raw.sort((a,b)=>a.dueDate.localeCompare(b.dueDate)||a.method.localeCompare(b.method));
 return raw.map((x,i)=>({n:i+1,of:raw.length,...x}));
}
$('pedAddItem').addEventListener('click',()=>{const pk=$('pedPicker');pk.hidden=!pk.hidden;if(!pk.hidden){pedPickRender();$('pedPickBusca').focus();}});
$('pedPickFechar').addEventListener('click',()=>{$('pedPicker').hidden=true;});
$('pedPickBusca').addEventListener('input',pedPickRender);
$('pedAddLivre').addEventListener('click',()=>{const tr=pedItemRow();pedSync();tr.querySelector('.pedNome').focus();});
$('pedPickLista').addEventListener('change',e=>{
 const cb=e.target.closest('[data-pick]');if(!cb)return;
 const pid=cb.dataset.pick;
 if(cb.checked){const p=productById(pid);if(p&&![...$('pedItens').querySelectorAll('tr[data-pid]')].some(t=>t.dataset.pid===pid))pedItemRow(p);}
 else[...$('pedItens').querySelectorAll('tr[data-pid]')].filter(t=>t.dataset.pid===pid).forEach(t=>t.remove());
 pedSync();
});
$('pedItens').addEventListener('click',e=>{const b=e.target.closest('.pedDel');if(!b)return;b.closest('tr').remove();if(!$('pedPicker').hidden)pedPickRender();pedSync();});
$('pedUsarCredito').addEventListener('change',()=>{delete $('pedCredito').dataset.manual;if(!$('pedUsarCredito').checked)$('pedCredito').value='';pedSync();});
$('pedUsarTodo').addEventListener('click',()=>{delete $('pedCredito').dataset.manual;pedSync();});
bindMoneyMask($('pedCredito'));
$('pedCredito').addEventListener('input',()=>{$('pedCredito').dataset.manual='1';pedSync();});
$('pedCredito').addEventListener('money-mask-updated',pedSync);
$('pedData').addEventListener('change',pedSync);
$('pedAddPag').addEventListener('click',()=>{
 const rows=[...$('pedPagamentos').querySelectorAll('.ped-pag')];
 if(rows.length)rows[rows.length-1].querySelector('.pagValor').dataset.manual='1';
 pedPagRow();pedSync();
});
function pedReset(){window.ckrUIClearDraft?.("pedItens");
 $('pedItens').innerHTML='';$('pedPicker').hidden=true;$('pedPickBusca').value='';
 $('pedData').value=localDateKey(new Date());$('pedObs').value='';$('pedFornecedor').value='Ortobom';$('pedReferencia').value='';$('pedEta').value='';$('pedEntregue').checked=false;$('pedUsarCredito').checked=false;$('pedCredito').value='';delete $('pedCredito').dataset.manual;
 $('pedPagamentos').innerHTML='';pedSync();
}
$('pedLimpar').addEventListener('click',pedReset);
// Valida o formulário e devolve os dados do pedido (ou {err})
function pedCollect(){
 const s=pedState(),date=$('pedData').value;
 if(!date)return {err:'Informe a data do pedido.'};
 if($('pedEta').value&&$('pedEta').value<date)return {err:'A previsão de chegada não pode anteceder o pedido.'};
 const filled=s.items.filter(i=>i.name||i.unit>0);
 if(!filled.length)return {err:'Adicione ao menos um produto.'};
 if(filled.some(i=>!i.name||i.qty<1||i.unit<=0))return {err:'Cada produto precisa de nome, quantidade e valor unitário.'};
 const total=r2(filled.reduce((a,i)=>a+i.total,0));
 if(s.credit>s.f.bal+0.009)return {err:`O crédito informado é maior que o saldo disponível (${money(s.f.bal)}).`};
 if(s.credit>total+0.009)return {err:'O crédito informado é maior que o total do pedido.'};
 const credit=s.use?r2(s.credit):0,rest=r2(total-credit),hasRest=rest>0.004,now=new Date().toISOString();
 let pays=[],installments=[];
 if(hasRest){
  pays=pedPays().filter(p=>p.method||p.amount>0.004);
  if(!pays.length)return {err:'Escolha a forma de pagamento do restante.'};
  if(pays.some(p=>!p.method))return {err:'Escolha a forma de pagamento em todas as linhas.'};
  if(pays.some(p=>p.amount<=0.004))return {err:'Informe o valor de cada forma de pagamento.'};
  if(pays.some(p=>!p.terms.length))return {err:'Informe o prazo do pagamento (ex.: 30/60/90).'};
  const sum=r2(pays.reduce((a,p)=>a+p.amount,0));
  if(Math.abs(sum-rest)>0.009)return {err:`A soma das formas de pagamento (${money(sum)}) precisa ser igual ao restante (${money(rest)}).`};
  installments=pedBuild(pays,date,now);
 }
 return {date,now,filled,total,credit,rest,hasRest,pays,installments};
}
function pedMakeOrder(c){
 return {num:pedNextNum(),date:c.date,items:c.filled.map(i=>({productId:i.pid,name:i.name,qty:i.qty,unit:i.unit,total:i.total})),total:c.total,creditUsed:c.credit,remainder:c.hasRest?c.rest:0,
  payMethod:[...new Set(c.pays.map(p=>p.method))].join(' + '),payments:c.pays.map(p=>({method:p.method,amount:p.amount,terms:p.terms})),
  terms:[...new Set(c.installments.map(i=>i.days))].sort((a,b)=>a-b),installments:c.installments.map(p=>({...p,documentStatus:p.paid?'confirmado':'previsto'})),note:$('pedObs').value.trim(),supplier:$('pedFornecedor').value.trim()||'Ortobom',orderReference:$('pedReferencia').value.trim(),expectedArrival:$('pedEta').value,logisticsStatus:'aguardando'};
}
// v123: obrigação anterior, sem entrada de estoque, crédito ou pagamento.
$('pedLegadoAbrir').addEventListener('click',()=>{
 if(!hasFullAccess()){toast('Somente administrador pode cadastrar obrigações.',true);return;}
 const ov=document.createElement('div');ov.className='ped-modal';
 ov.innerHTML=`<div class="ped-modal-box" role="dialog" aria-modal="true" aria-label="Cadastrar boletos anteriores" style="max-height:85vh;overflow:auto;width:min(720px,94vw);max-width:720px"><h3>Cadastrar boletos anteriores</h3><p class="ped-modal-sub">Informe apenas parcelas ainda não pagas e já emitidas. Não altera estoque, DRE ou caixa.</p><details style="margin-bottom:14px"><summary>Pesquisar boletos anteriores já cadastrados</summary><div class="form-grid"><label class="field">Vencimento de<input type="date" class="legSearchDe"></label><label class="field">Até<input type="date" class="legSearchAte"></label><label class="field field-wide">Buscar cabeçalho, fornecedor, NF ou referência<input type="search" class="legSearchQ"></label></div><div class="legSearchResults" style="max-height:180px;overflow:auto" aria-live="polite"></div></details><label class="field">Fornecedor<input class="legSupplier" value="Ortobom" maxlength="100"></label><label class="field">Número da nota / referência (opcional)<input class="legNF" maxlength="100"></label><label class="field">Data da compra (opcional)<input type="date" class="legData"></label><label class="field">Observação<input class="legObs" maxlength="300" placeholder="Ex.: dívida anterior ao Conceito"></label><h4>Parcelas em aberto</h4><div class="legRows"></div><button type="button" class="button button-light legAdd">+ Adicionar parcela</button><p class="legTotal" aria-live="polite"></p><p class="legError" role="alert" style="color:#b42318;font-weight:700" hidden></p><div class="form-actions"><button type="button" class="button button-primary legSave">Cadastrar obrigação</button><button type="button" class="button button-light legCancel">Cancelar</button></div></div>`;
 document.body.appendChild(ov);
 const rows=ov.querySelector('.legRows'),q=s=>ov.querySelector(s),close=()=>{ov.remove();document.removeEventListener('keydown',escKey);},escKey=e=>{if(e.key==='Escape')close();};
 const searchLegacy=()=>{const from=q('.legSearchDe').value,to=q('.legSearchAte').value,query=q('.legSearchQ').value;const found=orders().filter(o=>o.legacyObligation).flatMap(o=>o.installments.filter(p=>pedInRange(p.dueDate,from,to)&&pedSearch(o,p,query)).map(p=>({o,p})));q('.legSearchResults').innerHTML=found.length?found.map(({o,p})=>`<p style="margin:6px 0"><b>${esc(pedFornecedor(o))} · ${esc(o.invoiceNumber||o.num)}</b> · ${esc(brDate(p.dueDate))} · ${money(p.amount)} · ${p.paid?'Pago':'Em aberto'} ${esc(p.reference||'')}</p>`).join(''):'<p>Nenhum boleto anterior encontrado.</p>';};['.legSearchDe','.legSearchAte','.legSearchQ'].forEach(k=>q(k).addEventListener('input',searchLegacy));searchLegacy();
 const fail=msg=>{const el=q('.legError');el.hidden=false;el.textContent=msg;el.scrollIntoView({block:'nearest'});};
 const values=()=>[...rows.children].map(r=>({dueDate:r.querySelector('.legDue').value,amount:r2(parseMoneyInput(r.querySelector('.legAmount').value)),reference:r.querySelector('.legRef').value.trim().replace(/^\d+\s*\/\s*\d+$/,'')}));
 const total=()=>{q('.legTotal').textContent='Total pendente: '+money(r2(values().reduce((n,p)=>n+p.amount,0)));};
 const add=()=>{const r=document.createElement('div');r.style.cssText='display:grid;grid-template-columns:1fr 1fr 1fr auto;gap:8px;align-items:end;margin:10px 0';r.innerHTML='<label class="field">Vencimento<input type="date" class="legDue"></label><label class="field">Valor (R$)<input inputmode="numeric" class="legAmount" placeholder="0,00"></label><label class="field">Identificador único do boleto (opcional)<input class="legRef" maxlength="100" placeholder="Não precisa informar 1/4"></label><button type="button" class="button button-light legRemove" aria-label="Remover parcela">×</button>';rows.append(r);bindMoneyMask(r.querySelector('.legAmount'));r.addEventListener('input',total);r.addEventListener('money-mask-updated',total);r.querySelector('.legRemove').onclick=()=>{if(rows.children.length>1){r.remove();total();}};total();};
 add();q('.legAdd').onclick=add;q('.legCancel').onclick=close;document.addEventListener('keydown',escKey);ov.addEventListener('click',e=>{if(e.target===ov)close();});
 q('.legSave').onclick=()=>{
  if(!hasFullAccess())return;q('.legError').hidden=true;const ps=values(),nf=q('.legNF').value.trim(),purchase=q('.legData').value,now=new Date().toISOString(),today=localDateKey(new Date());
  if(!ps.length||ps.some(x=>!x.dueDate||!Number.isFinite(x.amount)||x.amount<=0)){fail('Preencha vencimento e valor positivo de todas as parcelas.');return;}
  if(purchase&&(purchase>today||ps.some(x=>x.dueDate<purchase))){fail('A data da compra não pode ser futura nem posterior ao vencimento.');return;}
  const norm=x=>String(x||'').trim().toLowerCase(),key=x=>x.dueDate+'|'+x.amount.toFixed(2)+'|'+norm(x.reference);
  if(new Set(ps.map(key)).size!==ps.length||new Set(ps.filter(x=>x.reference).map(x=>norm(x.reference))).size!==ps.filter(x=>x.reference).length){fail('Há parcelas repetidas no formulário. Informe referências distintas se forem boletos diferentes.');return;}
  const existing=orders().flatMap(o=>o.installments.map(p=>({o,p})));
  if(ps.some(x=>x.reference&&existing.some(({p})=>norm(p.reference)===norm(x.reference)))){fail('Número de boleto já cadastrado. Confira os pedidos registrados.');return;}
  const suspects=ps.filter(x=>existing.some(({o,p})=>p.dueDate===x.dueDate&&Math.abs(Number(p.amount)-x.amount)<.01)|| (data.expenses||[]).some(e=>Math.abs(Number(e.amount)-x.amount)<.01&&[e.dueDate,e.paidDate,e.date].includes(x.dueDate)));
  if(suspects.length&&!confirm('Possível duplicidade: '+suspects.length+' parcela(s) coincidem em data e valor com pedidos ou despesas existentes. Confira os registros. Continuar somente se forem dívidas distintas?'))return;
  if(nf&&orders().some(o=>norm(o.invoiceNumber)===norm(nf))&&!confirm('Já existe registro com essa nota/referência. Confirma que estas parcelas ainda não foram cadastradas?'))return;
  const amount=r2(ps.reduce((n,x)=>n+x.amount,0));if(!confirm('Cadastrar '+ps.length+' boleto(s), total '+money(amount)+'? Nenhum pagamento será registrado.'))return;
  const base=purchase||today, installments=ps.sort((a,b)=>a.dueDate.localeCompare(b.dueDate)).map((x,i)=>({...x,n:i+1,of:ps.length,method:'Boleto',days:keyDiff(base,x.dueDate),paid:false,paidAt:'',documentStatus:'confirmado'}));
  const o={id:id(),num:Math.max(0,...orders().map(x=>Number(x.num)||0))+1,date:base,legacyObligation:true,supplier:q('.legSupplier').value.trim()||'Ortobom',purchaseDate:purchase,invoiceNumber:nf,items:[],total:amount,creditUsed:0,remainder:amount,payMethod:'Boleto',payments:[],terms:[],installments,note:q('.legObs').value.trim(),delivered:true,deliveredAt:'',by:currentUserName(),createdAt:now};
  // Não chamar saveData para evitar rollback ambíguo caso renderAll falhe depois de persistir.
  if(window.ckrStorageCorrompido){fail('Gravação bloqueada: restaure um backup válido.');return;}
  orders().push(o);try{localStorage.setItem(STORAGE_KEY,JSON.stringify(data));}catch(e){orders().pop();fail('Não foi possível salvar a obrigação.');return;}
  close();try{renderAll();}catch(e){console.error(e);}toast('Obrigação anterior cadastrada.');
 };
});

$('pedSalvar').addEventListener('click',()=>{
 const c=pedCollect();if(c.err){toast(c.err,true);return;}const pix=c.pays.filter(p=>p.method==='Pix');if(pix.length){if(!hasFullAccess())return toast('Somente gestor pode confirmar a saída financeira do PIX.',true);const accounts=pedPixAccounts1574().map(o=>o.value);if(pix.some(p=>!accounts.includes(p.account)))return toast('Selecione a conta de origem de cada PIX.',true);if(c.date>todayISO())return toast('Informe a data efetiva do pagamento, não uma data futura.',true);if(!confirm('Confirmar pagamento via PIX de '+money(pix.reduce((a,p)=>a+p.amount,0))+' nas contas selecionadas?'))return;}
 const o={id:id(),...pedMakeOrder(c),delivered:$('pedEntregue').checked,deliveredAt:$('pedEntregue').checked?c.now:'',receivedDate:$('pedEntregue').checked?c.date:'',by:currentUserName(),createdAt:c.now};
 orders().push(o);
 if(c.credit>0.004)ledger().push({id:id(),date:c.now,amount:c.credit,note:`Pedido de ${brDate(c.date)}${o.note?' · '+o.note:''}`,by:currentUserName(),orderId:o.id});
 if(saveData()){pedReset();toast(`Pedido nº ${o.num} registrado.`);}else{data.factoryOrders=orders().filter(x=>x.id!==o.id);data.factoryLedger=ledger().filter(x=>x.orderId!==o.id);}
});
// ---- PDF para a fábrica: conferência de valores antes de fechar o pedido ----
function pedDraft(){
 const c=pedCollect();if(c.err){toast(c.err,true);return null;}
 return pedMakeOrder(c);
}
function buildOrderPdf(o){
 if(!window.jspdf||!window.jspdf.jsPDF){toast('A biblioteca de PDF não carregou. Verifique a internet e tente novamente.',true);return null;}
 const doc=new window.jspdf.jsPDF({unit:'mm',format:'a4'});let y=18;
 const room=h=>{if(y+h>272){doc.addPage();y=18;}};
 doc.setFont('helvetica','bold');doc.setFontSize(17);doc.text('CONCEITO - PEDIDO À FÁBRICA',15,y);y+=7;
 doc.setFontSize(11);doc.text('Conferência de valores antes do fechamento',15,y);y+=8;
 doc.setFont('helvetica','normal');doc.setFontSize(10);doc.text(`${o.num?'Pedido nº '+o.num+' - ':''}Data do pedido: ${brDate(o.date)}`,15,y);y+=6;
 if(o.note){const ls=doc.splitTextToSize(`Observação: ${o.note}`,180);doc.text(ls,15,y);y+=ls.length*5;}
 y+=4;
 doc.setFont('helvetica','bold');doc.text('PRODUTO',15,y);doc.text('QTD.',122,y,{align:'right'});doc.text('VALOR UNIT.',160,y,{align:'right'});doc.text('VALOR TOTAL',195,y,{align:'right'});y+=3;doc.line(15,y,195,y);y+=6;doc.setFont('helvetica','normal');
 o.items.forEach((it,i)=>{const nm=doc.splitTextToSize(`${i+1}. ${it.name}`,98);room(Math.max(7,nm.length*5));doc.text(nm,15,y);doc.text(String(it.qty),122,y,{align:'right'});doc.text(money(it.unit),160,y,{align:'right'});doc.text(money(it.total),195,y,{align:'right'});y+=Math.max(7,nm.length*5);});
 y+=1;doc.line(15,y,195,y);y+=7;
 const units=o.items.reduce((a,i)=>a+i.qty,0);
 room(40);doc.setFontSize(10);doc.text(`${o.items.length} item(ns) · ${units} unidade(s)`,15,y);
 doc.setFont('helvetica','bold');doc.setFontSize(13);doc.text('TOTAL DO PEDIDO:',125,y);doc.text(money(o.total),195,y,{align:'right'});y+=9;
 doc.setFont('helvetica','normal');doc.setFontSize(10);
 if(o.creditUsed>0){doc.text('Crédito com a fábrica a abater:',125,y);doc.text('- '+money(o.creditUsed),195,y,{align:'right'});y+=6;doc.setFont('helvetica','bold');doc.text('Restante a pagar:',125,y);doc.text(money(o.remainder),195,y,{align:'right'});doc.setFont('helvetica','normal');y+=8;}
 else y+=1;
 if(o.remainder>0){
  const pays=(o.payments&&o.payments.length)?o.payments:[{method:o.payMethod||'a combinar',amount:o.remainder,terms:o.terms||[]}];
  pays.forEach(p=>{room(6);doc.text(`Forma de pagamento: ${p.method} - ${money(p.amount)}${p.terms&&p.terms.length?' ('+termsText(p.terms)+')':''}`,15,y);y+=6;});
  o.installments.forEach(p=>{room(6);doc.text(`   ${p.method?p.method+' - ':''}Parcela ${p.n}/${p.of}: ${p.days===0?'à vista':'vencimento '+brDate(p.dueDate)} - ${money(p.amount)}`,15,y);y+=5;});
 }else if(o.creditUsed>0){doc.text('Pedido totalmente abatido com o crédito da fábrica.',15,y);y+=6;}
 y+=8;room(60);
 doc.setDrawColor(120);doc.rect(15,y,180,52);y+=8;
 doc.setFont('helvetica','bold');doc.setFontSize(11);doc.text('CONFIRMAÇÃO DA FÁBRICA',20,y);y+=7;
 doc.setFont('helvetica','normal');doc.setFontSize(10);
 const ls=doc.splitTextToSize('Por favor, confira os produtos, quantidades e valores acima e responda antes de fecharmos o pedido.',170);doc.text(ls,20,y);y+=ls.length*5+4;
 doc.rect(20,y-3.5,4.5,4.5);doc.text('Os valores conferem.',27,y);y+=8;
 doc.rect(20,y-3.5,4.5,4.5);doc.text('Há divergência. Valores corretos / observações:',27,y);y+=7;
 doc.line(20,y,190,y);y+=7;doc.line(20,y,190,y);y+=9;
 doc.text('Responsável: ______________________________   Data: ____/____/______',20,y);
 doc.setFontSize(8);doc.setTextColor(110);doc.text('Documento para conferência de valores. Não é nota fiscal.',15,287);doc.setTextColor(0);
 return doc;
}
async function pedPdf(o){
 const doc=buildOrderPdf(o);if(!doc)return;
 const name=`pedido-fabrica-${o.date}.pdf`,file=new File([doc.output('blob')],name,{type:'application/pdf'});
 if(navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file],title:'Pedido à fábrica - conferência de valores',text:'Segue o pedido para conferência dos valores.'});return;}catch(e){if(e.name==='AbortError')return;}}
 doc.save(name);toast('PDF gerado. Envie para a fábrica pedindo a confirmação.');
}
$('pedPdf').addEventListener('click',()=>{const o=pedDraft();if(o)pedPdf(o);});
const todayDiff=k=>{const [y,mo,d]=k.split('-').map(Number),[a,b,c]=localDateKey(new Date()).split('-').map(Number);return Math.round((new Date(y,mo-1,d)-new Date(a,b-1,c))/86400000);};
function pedStatus(p,lim){
 if(p.paid)return {k:'recebida',t:'Paga',late:false,urgent:false};
 const d=todayDiff(p.dueDate);
 if(d<0)return {k:'vencida',t:`Vencida há ${-d} dia(s)`,late:true,urgent:true};
 if(d<=lim)return {k:'avencer',t:d===0?'Vence hoje':d===1?'Vence amanhã':`Vence em ${d} dia(s)`,late:false,urgent:true};
 return {k:'aberta',t:`Vence em ${d} dia(s)`,late:false,urgent:false};
}
function renderPedidos(){
 pedEnsureNums();
 const f=factoryStats(),lim=Math.max(1,getSettings().promissory.remindDays),q=fold($('pedBusca').value);
 const all=orders().slice().sort((a,b)=>b.date.localeCompare(a.date)||String(b.createdAt).localeCompare(String(a.createdAt)));
 const open=[];all.forEach(o=>o.installments.forEach(p=>{if(!p.paid)open.push({o,p,st:pedStatus(p,lim)});}));
 open.sort((a,b)=>a.p.dueDate.localeCompare(b.p.dueDate));
 const sum=l=>r2(l.reduce((s,x)=>s+x.p.amount,0)),late=open.filter(x=>x.st.late),soon=open.filter(x=>x.st.urgent&&!x.st.late),urgent=late.length+soon.length;
 $('pedStatSaldo').textContent=f.bal>=0?money(f.bal):money(0);
 $('pedStatPedidos').textContent=`${all.filter(o=>!o.legacyObligation).length} · ${money(r2(all.filter(o=>!o.legacyObligation).reduce((s,o)=>s+o.total,0)))}`;
 $('pedStatPendente').textContent=money(sum(open));
 $('pedStatEntrega').textContent=all.filter(o=>!o.delivered).length;
 const badge=$('menuPedidos');badge.textContent=urgent;badge.classList.toggle('alert',urgent>0);
 const dueToday=soon.filter(x=>todayDiff(x.p.dueDate)===0),dueTomorrow=soon.filter(x=>todayDiff(x.p.dueDate)===1),later=soon.filter(x=>todayDiff(x.p.dueDate)>1);
 
 const txt=[late.length?`${late.length} boleto(s)/parcela(s) da fábrica vencido(s) (${money(sum(late))})`:'',dueToday.length?`${dueToday.length} vence(m) hoje (${money(sum(dueToday))})`:'',dueTomorrow.length?`${dueTomorrow.length} vence(m) amanhã (${money(sum(dueTomorrow))})`:'',later.length?`${later.length} em até ${lim} dias (${money(sum(later))})`:''].filter(Boolean).join(' · ');
 $('pedAlerta').hidden=!urgent;$('pedAlertaPainel').hidden=!urgent;$('pedAlertaTexto').textContent=txt;$('pedAlertaPainelTexto').textContent=txt;
 const aFrom=$('pedAgendaDe').value,aTo=$('pedAgendaAte').value,aQ=$('pedAgendaBusca').value,aSt=$('pedAgendaStatus').value,aOrg=$('pedAgendaOrigem').value;
 const shown=open.filter(({o,p})=>pedInRange(p.dueDate,aFrom,aTo)&&pedSearch(o,p,aQ)&&(aSt==='todos'||pedDoc(o,p)===aSt)&&(aOrg==='todos'||(aOrg==='legado')===!!o.legacyObligation));
 const confirmed=shown.filter(({o,p})=>pedDoc(o,p)==='confirmado'),predicted=shown.filter(({o,p})=>pedDoc(o,p)!=='confirmado');
 $('pedAgendaResumo').textContent=`${shown.length} parcela(s) no filtro · Confirmadas: ${money(sum(confirmed))} · Previstas / a conferir: ${money(sum(predicted))} · Total: ${money(sum(shown))}`;
 $('pedAgenda').innerHTML=shown.map(({o,p,st})=>`<tr><td><b>${esc(brDate(p.dueDate))}</b></td><td><span class="pill ${st.k}">${esc(st.t)}</span><br>${pedDocPill(o,p)}</td><td><b>${money(p.amount)}</b></td><td>${p.n}/${p.of} · ${esc(p.method||o.payMethod||'')} · ${o.legacyObligation?esc(p.reference||'Vencimento manual'):keyDiff(pedBaseFor(o,p),p.dueDate)+' dias'}</td><td><b>${o.legacyObligation?'Obrigação anterior nº':'Pedido nº'} ${o.num}</b> · ${esc(brDate(o.date))}${o.invoiceNumber?` · NF ${esc(o.invoiceNumber)}`:''}<br><small>${esc([pedFornecedor(o),o.orderReference,o.note,...o.items.map(i=>i.name)].filter(Boolean).join(' · '))}</small></td><td>${pedDocButton(o,p)} <button type="button" class="row-action" data-ped-pay="${esc(o.id)}|${p.n}">Marcar paga</button></td></tr>`).join('');
 $('pedAgendaVazio').style.display=shown.length?'none':'block';
 $('pedAgendaVazio').querySelector('b').textContent=open.length?'Nenhuma parcela corresponde aos filtros':'Nenhuma parcela em aberto';
 $('pedProdutos').innerHTML=data.products.filter(p=>window.ckr159Catalog?.active(data,p)!==false).map(p=>`<option value="${esc(p.name)}"></option>`).join('');
 const fe=$('pedFiltroEntrega').value;
 const list=all.filter(o=>(fe==='todos'||(fe==='aguardando'&&!o.delivered&&!o.legacyObligation)||pedLog(o)===fe)&&pedInRange(o.date,$('pedFiltroDe').value,$('pedFiltroAte').value)&&pedSearch(o,null,q));
 $('pedListaResumo').textContent=`${list.length} registro(s) · Total dos pedidos / obrigações: ${money(r2(list.reduce((s,o)=>s+Number(o.total||0),0)))}`;
 $('pedLista').innerHTML=list.map(o=>{
  const prods=o.legacyObligation?'<b>Obrigação anterior · manual</b>':o.items.map(i=>`${i.qty}× ${esc(i.name)} (${money(i.unit)})`).join('<br>');
  const ds=`data-oid="${esc(o.id)}"`;
  const parc=o.installments.length?o.installments.map(p=>{
   const st=pedStatus(p,lim),dias=keyDiff(pedBaseFor(o,p),p.dueDate),m=p.method||o.payMethod||'';
   const edit=p.paid||pedDoc(o,p)==='confirmado'?`${esc(brDate(p.dueDate))} · <b>${money(p.amount)}</b>`:`<input type="date" class="ped-inline pedInstData" value="${esc(p.dueDate)}" ${ds} data-n="${p.n}" aria-label="Vencimento"> <input type="text" inputmode="numeric" autocomplete="off" class="ped-inline pedInstVal" value="${fmtBR(p.amount)}" ${ds} data-n="${p.n}" aria-label="Valor da parcela">`;
   return `<span class="p">${p.n}/${p.of} · ${esc(m)} · ${o.legacyObligation?esc(p.reference||'Vencimento manual'):p.paid&&dias===0?'à vista':`<b>${dias} dias</b>`} · ${edit} <span class="pill ${st.k}">${esc(st.t)}</span> ${pedDocPill(o,p)} ${pedDocButton(o,p)}<button type="button" class="row-action" data-ped-pay="${esc(o.id)}|${p.n}">${p.paid?'Desmarcar':'Marcar paga'}</button></span>`;
  }).join(''):'<span class="p">Pago totalmente com crédito da fábrica</span>';
  const somaP=r2(o.installments.reduce((a,p)=>a+p.amount,0)),dif=r2(somaP-(o.remainder||0));
  const difHtml=(o.installments.length&&Math.abs(dif)>0.009)?`<span class="p"><span class="pill vencida">Parcelas somam ${money(somaP)}: ${dif>0?'acima':'abaixo'} do restante do pedido em ${money(Math.abs(dif))}</span></span>`:'';
  const restoTxt=o.remainder>0?((o.payments&&o.payments.length)?o.payments.map(x=>`${money(x.amount)} · <b>${esc(x.method)}</b>`).join('<br>'):`${money(o.remainder)} · <b>${esc(o.payMethod)}</b>`):'—';
  const prazoTxt=(o.payments&&o.payments.length)?o.payments.map(x=>termsText(x.terms)).join('<br>'):(o.terms.length?termsText(o.terms):'—');
  return `<tr><td><b>Nº ${o.num}</b><br>${esc(brDate(o.date))}</td><td><small><b>${esc(pedFornecedor(o))}</b>${o.orderReference?` · ${esc(o.orderReference)}`:''}${o.invoiceNumber?` · NF ${esc(o.invoiceNumber)}`:''}</small><br>${prods}${o.note?`<br><small>${esc(o.note)}</small>`:''}</td><td><b>${money(o.total)}</b></td><td>${o.creditUsed>0?money(o.creditUsed):'—'}</td><td>${restoTxt}</td><td>${prazoTxt}</td><td>${o.legacyObligation?'<span class="pill recebida">Sem movimento de estoque</span>':o.delivered?`<span class="pill recebida">Entregue</span>${o.receivedDate?`<br><small>Recebimento: ${esc(brDate(o.receivedDate))}</small>`:o.deliveredAt?`<br><small>${esc(dateText(o.deliveredAt))}</small>`:''}${o.invoiceDate?`<br><small>Nota: ${esc(brDate(o.invoiceDate))}${o.invoiceNumber?` · nº ${esc(o.invoiceNumber)}`:''}</small>`:''}<br><button type="button" class="row-action" data-ped-ent="${esc(o.id)}">Desmarcar</button>`:`<span class="pill aberta">${esc(pedLogLabel(o))}</span>${o.expectedArrival?`<br><small>Previsão: ${esc(brDate(o.expectedArrival))}</small>`:''}<br><button type="button" class="row-action" data-ped-log="${esc(o.id)}">Acompanhar</button><br><button type="button" class="row-action" data-ped-ent="${esc(o.id)}">Marcar entregue</button>`}</td><td>${o.legacyObligation?'':`<button type="button" class="row-action" data-ped-pdf="${esc(o.id)}">PDF</button>`}<button type="button" class="row-action delete" data-ped-del="${esc(o.id)}">Excluir</button></td></tr><tr class="ped-sub"><td></td><td colspan="7"><div class="ped-parc">${parc}${difHtml}</div></td></tr>`;
 }).join('');
 $('pedLista').querySelectorAll('.pedInstVal').forEach(el=>bindMoneyMask(el));
 $('pedVazio').style.display=list.length?'none':'block';
}
$('pedBusca').addEventListener('input',renderPedidos);$('pedFiltroEntrega').addEventListener('change',renderPedidos);
['pedAgendaDe','pedAgendaAte','pedAgendaStatus','pedAgendaOrigem','pedAgendaBusca','pedFiltroDe','pedFiltroAte'].forEach(k=>$(k).addEventListener('input',renderPedidos));
$('pedAgendaLimpar').onclick=()=>{['pedAgendaDe','pedAgendaAte','pedAgendaBusca'].forEach(k=>$(k).value='');$('pedAgendaStatus').value=$('pedAgendaOrigem').value='todos';renderPedidos();};
$('pedFiltroLimpar').onclick=()=>{['pedFiltroDe','pedFiltroAte','pedBusca'].forEach(k=>$(k).value='');$('pedFiltroEntrega').value='todos';renderPedidos();};
// Marcar paga: pede data, forma de pagamento e conta de origem. A saída entra no extrato da conta (Caixa) e em Gestão de Despesas (não na DRE).
// Pago com crédito da fábrica: não sai dinheiro do caixa; só baixa o saldo de crédito. Desmarcar reverte tudo.
const PED_CRED='Crédito da fábrica';
function pedAskPayment(o,inst){
 if(pedDoc(o,inst)!=='confirmado'&&!confirm('Esta parcela ainda está prevista / a conferir. Confirma que existe uma obrigação real a pagar?'))return;
 const ov=document.createElement('div');ov.className='ped-modal';
 const metodos=[...PED_PAY,PED_CRED],def=metodos.includes(inst.method)?inst.method:PED_PAY[0];
 const opts=(()=>{const t=document.createElement('select');t.innerHTML=typeof window.ckrAccountOptions==='function'?window.ckrAccountOptions():'';[...t.options].forEach(o=>{if(o.value&&o.value.indexOf('caixa:')!==0)o.remove();});t.querySelectorAll('optgroup').forEach(g=>{if(!g.children.length)g.remove();});return '<option value="">Selecione a conta…</option>'+[...t.children].filter(c=>c.tagName==='OPTGROUP').map(g=>g.outerHTML).join('');})();
 ov.innerHTML=`<div class="ped-modal-box" role="dialog" aria-modal="true"><h3>Marcar parcela como paga</h3><p class="ped-modal-sub">Pedido nº ${o.num} · parcela ${inst.n}/${inst.of} · ${money(inst.amount)}</p><label class="field">Data do pagamento<input type="date" class="pedPagData" value="${localDateKey(new Date())}"></label><label class="field" style="margin-top:10px">Forma de pagamento<select class="pedPagForma">${metodos.map(m=>`<option${m===def?' selected':''}>${esc(m)}</option>`).join('')}</select></label><label class="field pedPagContaBox" style="margin-top:10px">Conta financeira de origem<select class="pedPagConta">${opts}</select></label><p class="ped-modal-prev"></p><div class="form-actions"><button class="button button-primary pedPagOk" type="button">Confirmar pagamento</button><button class="button button-light pedPagCancel" type="button">Cancelar</button></div></div>`;
 document.body.appendChild(ov);
 const forma=ov.querySelector('.pedPagForma'),box=ov.querySelector('.pedPagContaBox'),conta=ov.querySelector('.pedPagConta'),prev=ov.querySelector('.ped-modal-prev');
 const fechar=()=>{ov.remove();document.removeEventListener('keydown',onEsc);};
 const onEsc=e=>{if(e.key==='Escape')fechar();};
 const mostra=()=>{
  const cred=forma.value===PED_CRED;box.hidden=cred;
  prev.innerHTML=cred?`Pago com crédito da fábrica: <b>não sai dinheiro do caixa</b>. O valor é descontado do saldo de crédito (disponível: ${money(factoryStats().bal)}).`:'A saída será lançada no extrato da conta escolhida (se for uma conta do Caixa) e entra em Fluxo de Caixa. Não afeta a DRE.';
 };
 forma.addEventListener('change',mostra);mostra();
 document.addEventListener('keydown',onEsc);
 ov.addEventListener('click',e=>{if(e.target===ov)fechar();});
 ov.querySelector('.pedPagCancel').addEventListener('click',fechar);
 ov.querySelector('.pedPagOk').addEventListener('click',()=>{
  const date=ov.querySelector('.pedPagData').value,method=forma.value,cred=method===PED_CRED,account=cred?'':conta.value;
  if(!date){toast('Informe a data do pagamento.',true);return;}
  if(!cred&&!account){toast('Escolha a conta financeira de origem.',true);return;}
  if(cred&&inst.amount>factoryStats().bal+0.009){toast(`O crédito da fábrica disponível (${money(factoryStats().bal)}) é menor que a parcela (${money(inst.amount)}).`,true);return;}
  if(!cred&&account==='caixa:agenda'&&typeof window.ckrAgendaResumo==='function'){const ag=window.ckrAgendaResumo();if(inst.amount>ag.disponivel+0.009){toast(`O saldo disponível da Agenda BLU (${money(Math.max(0,ag.disponivel))}) é menor que a parcela (${money(inst.amount)}).`,true);return;}}   // Agenda BLU: não deixa pagar além do disponível
  const now=new Date().toISOString(),by=currentUserName(),led=cred?{id:id(),date:keyToIso(date),amount:inst.amount,note:`Pedido nº ${o.num} · parcela ${inst.n}/${inst.of}`,by,orderId:o.id,instN:inst.n}:null;
  inst.paid=true;inst.paidAt=keyToIso(date);inst.payment={date,method,account,credit:cred,by,at:now};
  if(!cred&&account==='caixa:agenda'){inst.payment.agendaConciliacao='pendente';inst.payment.agendaValorUtilizado=inst.amount;}   // Agenda BLU: marca para conciliação futura e guarda o valor usado (sem escolher recebíveis)
  if(led)ledger().push(led);
  fechar();
  if(saveData()){
   toast(cred?'Parcela paga com crédito da fábrica. Nenhuma saída de caixa foi lançada.':'Parcela marcada como paga. A saída foi lançada na conta e em Fluxo de Caixa.');
   if(pedIsBoleto(o,inst)&&inst.dueDate&&date>inst.dueDate){
    if(typeof window.ckrOferecerJurosBoleto==='function')window.ckrOferecerJurosBoleto({key:'factory:'+o.id+':'+inst.n,label:`${pedFornecedor(o)} · pedido nº ${o.num} · parcela ${inst.n}/${inst.of}${o.invoiceNumber?' · NF '+o.invoiceNumber:''}`,due:inst.dueDate,date,method:cred?'Boleto':method,account});
    else toast('Boleto pago em atraso. Confira os juros em Gestão de Despesas.',true);
   }
  }
  else{inst.paid=false;inst.paidAt='';delete inst.payment;if(led)data.factoryLedger=ledger().filter(x=>x.id!==led.id);}
 });
 ov.querySelector('.pedPagData').focus();
}
// O formulário Gestão de Despesas abre EXATAMENTE o mesmo pagamento do Pedido à Fábrica.
// Este acesso não cria um segundo registro de despesa nem duplica a saída do caixa.
window.ckrPagarParcelaFabrica=function(orderId,installmentN){
 if(typeof hasFullAccess==='function'&&!hasFullAccess()){toast('Você não tem permissão para pagar parcelas da fábrica.',true);return false;}
 const o=orders().find(x=>String(x.id)===String(orderId));
 const p=o&&(o.installments||[]).find(x=>String(x.n)===String(installmentN));
 if(!p){toast('Esta parcela não existe mais no pedido. Atualize a tela.',true);return false;}
 if(p.paid){toast('Esta parcela já está paga no Pedido à Fábrica.',true);return false;}
 pedAskPayment(o,p);
 return true;
};
function pedTogglePay(btn){
 const [oid,n]=btn.dataset.pedPay.split('|'),o=orders().find(x=>x.id===oid),inst=o&&o.installments.find(x=>String(x.n)===n);if(!inst)return;if(o.legacyObligation&&!hasFullAccess())return;
 if(!inst.paid){pedAskPayment(o,inst);return;}
 const had=!!inst.payment;
 if((data.expenses||[]).some(x=>x.lateFeeSource==='factory:'+o.id+':'+inst.n)&&!confirm('Há juros registrados para esta parcela. Reabrir o principal NÃO estorna os juros. Confira a despesa financeira separadamente. Deseja continuar?'))return;
 inst.paid=false;inst.paidAt='';delete inst.payment;
 data.factoryLedger=ledger().filter(x=>!(x.orderId===o.id&&x.instN===inst.n));   // devolve o crédito, se a parcela tinha sido paga com ele
 if(saveData())toast(had?'Parcela reaberta. A saída financeira foi revertida.':'Parcela reaberta.');
}
$('pedAgenda').addEventListener('click',e=>{const doc=e.target.closest('[data-ped-doc]');if(doc){pedOpenDoc(doc);return;}const p=e.target.closest('[data-ped-pay]');if(p)pedTogglePay(p);});
// Mudar a data ou o valor de um boleto/parcela em aberto: os dias são recalculados a partir da data base (nota ou pedido)
$('pedLista').addEventListener('change',e=>{
 const dt=e.target.closest('.pedInstData'),vl=e.target.closest('.pedInstVal'),el=dt||vl;if(!el)return;
 const o=orders().find(x=>x.id===el.dataset.oid),inst=o&&o.installments.find(x=>String(x.n)===el.dataset.n);
 if(!inst||inst.paid||(o.legacyObligation&&!hasFullAccess()))return;
 if(pedDoc(o,inst)==='confirmado'){toast('Use Revisar boleto para modificar uma parcela confirmada.',true);renderPedidos();return;}
 if(dt){
  if(!dt.value){renderPedidos();return;}
  inst.dueDate=dt.value;inst.days=keyDiff(pedBaseFor(o,inst),dt.value);
  if(saveData())toast(`Vencimento alterado para ${brDate(inst.dueDate)} (${inst.days} dias).`);
 }else{
  const v=r2(parseMoneyInput(vl.value));
  if(v<=0){toast('Informe um valor maior que zero.',true);renderPedidos();return;}
  inst.amount=v;
  if(o.legacyObligation){o.total=o.remainder=r2(o.installments.reduce((n,p)=>n+Number(p.amount),0));}
  if(saveData())toast('Valor da parcela atualizado.');
 }
});
// Ao marcar entregue: pede a data (e o número) da nota e recalcula os boletos em aberto a partir dela (mantendo os prazos: 30/60/90...)
function pedAskInvoiceDate(o){
 const ov=document.createElement('div');ov.className='ped-modal';
 const bol=o.installments.filter(p=>!p.paid&&pedIsBoleto(o,p)&&pedDoc(o,p)!=='confirmado');
 ov.innerHTML=`<div class="ped-modal-box" role="dialog" aria-modal="true"><h3>Registrar recebimento integral</h3><p class="ped-modal-sub">Pedido nº ${o.num} de ${esc(brDate(o.date))} · ${money(o.total)}</p><label class="field">Data efetiva de recebimento<input type="date" class="pedRecebData" value="${localDateKey(new Date())}"></label><label class="field">Data da nota<input type="date" class="pedNotaData" value="${localDateKey(new Date())}"></label><label class="field" style="margin-top:10px">Número da nota (opcional)<input type="text" class="pedNotaNum" autocomplete="off" placeholder="Ex.: 12345"></label><p class="ped-modal-prev"></p><div class="form-actions"><button class="button button-primary pedNotaOk" type="button">Confirmar entrega</button><button class="button button-light pedNotaCancel" type="button">Cancelar</button></div></div>`;
 document.body.appendChild(ov);
 const inp=ov.querySelector('.pedNotaData'),prev=ov.querySelector('.ped-modal-prev');
 const fechar=()=>ov.remove();
 const mostra=()=>{
  prev.innerHTML=!bol.length?'Nenhum boleto previsto para recalcular. Os confirmados mantêm seus vencimentos.':'Somente boletos previstos serão recalculados; os confirmados mantêm seus vencimentos:<br>'+bol.map(p=>`${p.n}/${p.of} · ${p.days} dias · ${esc(brDate(p.dueDate))} → <b>${inp.value?esc(brDate(addDaysKey(inp.value,p.days))):'—'}</b> · ${money(p.amount)}`).join('<br>');
 };
 inp.addEventListener('input',mostra);inp.addEventListener('change',mostra);mostra();
 ov.addEventListener('click',e=>{if(e.target===ov)fechar();});
 ov.querySelector('.pedNotaCancel').addEventListener('click',fechar);
 ov.querySelector('.pedNotaOk').addEventListener('click',()=>{
  const nota=inp.value;if(!nota){toast('Informe a data da nota.',true);return;}
  const received=ov.querySelector('.pedRecebData').value;if(!received||received<o.date||received>localDateKey(new Date())){toast('Informe uma data de recebimento válida.',true);return;}
  o.delivered=true;o.deliveredAt=new Date().toISOString();o.receivedDate=received;o.invoiceDate=nota;o.invoiceNumber=ov.querySelector('.pedNotaNum').value.trim();
  let n=0;
  o.installments.forEach(p=>{if(!p.paid&&pedIsBoleto(o,p)&&pedDoc(o,p)!=='confirmado'){p.baseDue=p.dueDate;p.dueDate=addDaysKey(nota,p.days);n++;}});
  fechar();
  if(saveData())toast(n?`Entrega registrada. ${n} boleto(s) recalculado(s) a partir de ${brDate(nota)}.`:'Pedido marcado como entregue.');
 });
 inp.focus();
}
$('pedLista').addEventListener('click',e=>{
 const doc=e.target.closest('[data-ped-doc]');if(doc){pedOpenDoc(doc);return;}const log=e.target.closest('[data-ped-log]');if(log){const o=orders().find(x=>x.id===log.dataset.pedLog);if(o)pedEditLog(o);return;}
 const pf=e.target.closest('[data-ped-pdf]');if(pf){const o=orders().find(x=>x.id===pf.dataset.pedPdf);if(o)pedPdf(o);return;}
 const d=e.target.closest('[data-ped-del]'),p=e.target.closest('[data-ped-pay]'),en=e.target.closest('[data-ped-ent]');
 if(d){
  const o=orders().find(x=>x.id===d.dataset.pedDel);if(!o)return;
  if(o.legacyObligation&&(!hasFullAccess()||o.installments.some(p=>p.paid))){toast('Reabra os pagamentos antes de excluir uma obrigação anterior.',true);return;}
  if(!confirm(`Excluir o pedido nº ${o.num} de ${brDate(o.date)} (${money(o.total)})?${o.creditUsed>0?` O crédito de ${money(o.creditUsed)} volta para o saldo.`:''}`))return;
  data.factoryOrders=orders().filter(x=>x.id!==o.id);data.factoryLedger=ledger().filter(x=>x.orderId!==o.id);
  if(saveData())toast('Pedido excluído.');
 }else if(en){
  const o=orders().find(x=>x.id===en.dataset.pedEnt);if(!o)return;
  if(o.legacyObligation)return;if(!o.delivered){pedAskInvoiceDate(o);return;}
  const volta=o.installments.some(p=>p.baseDue&&!p.paid&&pedDoc(o,p)!=='confirmado');
  if(!confirm(volta?'Desmarcar a entrega? Os boletos em aberto voltam às datas anteriores à nota.':'Desmarcar a entrega?'))return;
  o.installments.forEach(p=>{if(p.baseDue){if(!p.paid&&pedDoc(o,p)!=='confirmado'){p.dueDate=p.baseDue;p.days=keyDiff(o.date,p.dueDate);}delete p.baseDue;}});
  o.delivered=false;o.deliveredAt='';o.receivedDate='';o.invoiceDate='';o.invoiceNumber='';
  if(saveData())toast('Entrega desmarcada.');
 }else if(p)pedTogglePay(p);
});
setInterval(renderPedidos,600000);

// ================= ORÇAMENTOS =================
// Orçamento = cliente + itens + desconto gravados SEM baixar estoque e SEM lançar no financeiro.
// Situação: aberto → vendido (ao finalizar a venda convertida) ou cancelado.
const quotes=()=>data.quotes||(data.quotes=[]);
let direct155=null;let pendingQuote=null; // {id,target:'venda'|'pdv'} orçamento carregado no carrinho, aguardando finalizar
const qNum=q=>'Nº '+String(q.number).padStart(4,'0');
const qDays=()=>Math.max(1,Math.round(Number((data.settings||{}).quoteDays))||7);
const qUntil=q=>new Date(new Date(q.revalidatedAt||q.date).getTime()+(q.validDays||7)*864e5);
const qExpired=q=>q.status==='aberto'&&qUntil(q).getTime()<Date.now();
const qFmt=v=>v>0?Number(v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}):'';
// Parcelamento do orçamento: valor total dividido em n parcelas (sem acréscimo). A última absorve os centavos.
const qInst=q=>{const n=Math.max(1,Math.min(12,Math.round(Number(q.installments))||1));return n>1&&q.total>0?splitInstallments(q.total,n):[];};
const qInstText=q=>{const p=qInst(q);return p.length?window.ckr154.installmentLabel(q.total,p.length,money):'';};
const qMonth=d=>{const x=new Date(d);return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0');};


// ---- Foto do produto no orçamento ----
// A foto é reduzida (máx. 700 px, JPEG) para caber no armazenamento do navegador e seguir leve no WhatsApp.
const qPhoto={venda:''};
function photoShrink(file,cb){
 const r=new FileReader();
 r.onerror=()=>toast('Não foi possível ler a foto.',true);
 r.onload=()=>{const im=new Image();
  im.onerror=()=>toast('Arquivo de imagem inválido.',true);
  im.onload=()=>{const M=700,k=Math.min(1,M/Math.max(im.width,im.height)),cv=document.createElement('canvas');cv.width=Math.max(1,Math.round(im.width*k));cv.height=Math.max(1,Math.round(im.height*k));
   const x=cv.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,cv.width,cv.height);x.drawImage(im,0,0,cv.width,cv.height);cb(cv.toDataURL('image/jpeg',0.72));};
  im.src=r.result;};
 r.readAsDataURL(file);
}
function photoPaint(p){
 const v=qPhoto[p];
 $(p+'FotoPrev').hidden=!v;$(p+'FotoRemover').hidden=!v;
 if(v)$(p+'FotoPrev').src=v;else $(p+'FotoPrev').removeAttribute('src');
 $(p+'FotoDrop').querySelector('.qphoto-txt').textContent=v?' Trocar foto':' Adicionar foto';
}
function photoSet(p,v){qPhoto[p]=v||'';photoPaint(p);}
['venda'].forEach(p=>{
 $(p+'FotoInput').addEventListener('change',e=>{const f=e.target.files&&e.target.files[0];e.target.value='';if(!f)return;photoShrink(f,d=>photoSet(p,d));});
 $(p+'FotoRemover').addEventListener('click',()=>photoSet(p,''));
});
// A foto é do orçamento: ao concluir a venda (carrinho esvaziado) o quadro volta vazio.
$('formVenda').addEventListener('submit',()=>setTimeout(()=>{if(!saleCart.length)photoSet('venda','');},300));

function saveQuote(src,target){
 // src: {client,note,items:[{productId,name,quantity,price,cost}],subtotal,discountCash,discountPercent,total}
 if(!src.items.length){toast('Adicione pelo menos um produto antes de salvar o orçamento.',true);return;}
 let alloc=0;
 const items=src.items.map((it,i)=>{let lt;if(i===src.items.length-1)lt=r2(src.total-alloc);else{lt=src.subtotal?r2(r2(it.quantity*it.price)*(src.total/src.subtotal)):0;alloc+=lt;}return {productId:it.productId,name:it.name,quantity:it.quantity,price:it.price,cost:Number(it.cost||0),lineTotal:lt};});
 const base={client:src.client,note:src.note||'',items,subtotal:src.subtotal,discountCash:src.discountCash,discountPercent:src.discountPercent,discount:r2(src.subtotal-src.total),total:src.total,installments:Math.max(1,Math.min(12,Math.round(Number(src.installments))||1)),photo:src.photo||''};
 const old=pendingQuote&&pendingQuote.target===target?quotes().find(x=>x.id===pendingQuote.id&&x.status==='aberto'&&!x.conditions?.length&&!qExpired(x)):null;
 if(Object.prototype.hasOwnProperty.call(src,'customerId'))base.customerId=src.customerId||'';else if(old?.customerId&&old.client!==src.client)base.customerId='';
 let q;
 if(old){Object.assign(old,base,{editedAt:new Date().toISOString()});q=old;}
 else{q={id:id(),number:quotes().reduce((n,x)=>Math.max(n,x.number||0),0)+1,date:new Date().toISOString(),validDays:qDays(),status:'aberto',createdBy:currentUserName(),...base};quotes().push(q);}
 pendingQuote=null;
 if(saveData()){toast(`Orçamento ${qNum(q)} ${old?'atualizado':'salvo'}. Estoque e financeiro não foram alterados.`);return q;}
}
function markQuoteSold(saleId,target){
 if(!pendingQuote||pendingQuote.target!==target)return;
 const q=quotes().find(x=>x.id===pendingQuote.id);
 if(q&&q.status==='aberto'){q.status='vendido';q.saleId=saleId;q.soldAt=new Date().toISOString();q.chosenCondition=pendingQuote.condition?JSON.parse(JSON.stringify(pendingQuote.condition)):null;q.actualSaleTotal=r2(data.movements.filter(m=>m.type==='venda'&&(m.saleId||m.id)===saleId&&!m.canceled).reduce((a,m)=>a+Number(m.total||0),0));}
 pendingQuote=null;
}
window.markQuoteSold=markQuoteSold;window.ckrQuoteIsPending=()=>!!pendingQuote;window.ckrQuoteDetach=()=>{pendingQuote=null;direct155=null;qBanners();};$('formVenda').addEventListener('reset',()=>window.ckrQuoteDetach());

// ---- salvar a partir de Registrar venda ----
$('salvarOrcamentoVenda').addEventListener('click',()=>{
 if(editingSale){toast('Termine ou cancele a edição da venda antes de salvar um orçamento.',true);return;}
 const t=saleTotals();
 const quoteLines=expandSaleCart(saleCart);if(!quoteLines){toast('Confira o estoque livre dos itens do orçamento.',true);return;}
 const customer=resolveSaleCustomer();if(customer===undefined)return;
 const q=saveQuote({client:$('vendaCliente').value.trim(),customerId:customer?.id||'',note:$('vendaObs').value.trim(),items:quoteLines.map(x=>({...x})),subtotal:t.subtotal,discountCash:t.discountCash,discountPercent:t.discountPercent,total:t.total,installments:$('vendaOrcParcelas').value,photo:qPhoto.venda},'venda');
 if(!q)return;
 photoSet('venda','');saleCart=[];$('formVenda').reset();$('vendaOrcParcelas').value='1';$('linhasPagamento').innerHTML='';addPaymentRow();renderCart();updateSalePreview();goTo('orcamentos');
});
// ---- converter em venda ----
function qToSale(q){
 if(q.status!=='aberto'){toast('Somente orçamentos em aberto podem ser convertidos.',true);return;}
 if(qExpired(q)){toast('Orçamento vencido. Use Revalidar antes de converter.',true);return;}
 const opts=q151Options(q);if(opts.length===1){q151LoadSale(opts[0],q.client,q.customerId,q);return;}
 q151Choose(q,'Escolher conjunto e condição aprovados pelo cliente',`<label class="field">Condição<select id="q151Chosen">${opts.map((c,i)=>`<option value="${i}">${esc(q1542OptionLabel(c,i))}</option>`).join('')}</select></label>`,()=>q151LoadSale(opts[Number($('q151Chosen').value)],q.client,q.customerId,q));
}
function qBanners(){
 const q=pendingQuote&&quotes().find(x=>x.id===pendingQuote.id),on=t=>!!(q&&(pendingQuote.target===t||pendingQuote.target==='encomenda'&&t==='venda'));
 $('vendaOrcAviso').hidden=!on('venda');
 if(q){const d=pendingQuote.condition?.delivery||0;$('vendaOrcTitulo').textContent=`Convertendo orçamento ${qNum(q)}${d?' · registrar entrega separadamente em Serviços: '+money(d):''}`;}
}
$('cancelarOrcVenda').addEventListener('click',()=>{pendingQuote=null;qBanners();toast('Orçamento desvinculado. O carrinho continua como está.');});

// ---- PDF, cupom 80 mm e WhatsApp ----
const qPhotos=q=>[...(q.photo?[q.photo]:[]),...itemPhotos(q.items.map(i=>({...i,productId:i.productId||commercialFind(i.groupKey)?.members.find(p=>pf.get(p.id))?.id}))).map(x=>x.v)].slice(0,6);
const qItemsText=q=>q.items.map(x=>`${x.name} | Qtd.: ${x.quantity} | Unit.: ${money(x.price)} | Total: ${money(x.lineTotal)}`);
function qPdf(q,share=false){
 if(!window.jspdf||!window.jspdf.jsPDF){toast('A biblioteca de PDF não carregou. Verifique a internet e tente novamente.',true);return;}
 const doc=new window.jspdf.jsPDF({unit:'mm',format:'a4'});let y=18;
 doc.setFont('helvetica','bold');doc.setFontSize(18);doc.setTextColor(25,45,72);doc.text('CKR COLCHÕES - ORÇAMENTO '+qNum(q),15,y);doc.setTextColor(35,35,35);y+=10;
 doc.setFont('helvetica','normal');doc.setFontSize(10);doc.text('Contato: (85) 98743-1390',15,y);y+=6;
 doc.text(`Data: ${new Date(q.date).toLocaleDateString('pt-BR')}   |   Válido até: ${qUntil(q).toLocaleDateString('pt-BR')}`,15,y);y+=6;
 doc.text(`Cliente: ${q.client||'Não informado'}`,15,y);y+=9;
 if(q.conditions?.length){doc.text('Itens e valores da condição 1',15,y);y+=7;}doc.setFont('helvetica','bold');doc.text('PRODUTO',15,y);doc.text('QTD.',108,y);doc.text('VALOR UNIT.',126,y);doc.text('TOTAL C/ DESC.',165,y);y+=3;doc.line(15,y,195,y);y+=6;doc.setFont('helvetica','normal');
 q.items.forEach(it=>{const nm=doc.splitTextToSize(it.name,88),h=Math.max(7,nm.length*5);if(y+h>265){doc.addPage();y=18;}doc.text(nm,15,y);doc.text(String(it.quantity),108,y);doc.text(money(it.price),126,y);doc.text(money(it.lineTotal),166,y);y+=h;});
 if(y>220){doc.addPage();y=18;}y+=2;doc.line(15,y,195,y);y+=8;
 if(q.discount>0){doc.text('Subtotal:',135,y);doc.text(money(q.subtotal),195,y,{align:'right'});y+=6;doc.text('Desconto:',135,y);doc.text('- '+money(q.discount),195,y,{align:'right'});y+=7;}
 if(q.conditions?.[0]?.delivery>0){doc.text('Entrega:',135,y);doc.text(money(q.conditions[0].delivery),195,y,{align:'right'});y+=6;}doc.setFont('helvetica','bold');doc.setFontSize(13);doc.text(q.conditions?.length?'OPÇÃO 1:':'TOTAL:',125,y);doc.text(money(q.total),195,y,{align:'right'});y+=(qInst(q).length?7:11);
 if(qInst(q).length){doc.setFontSize(11);doc.text('Parcelamento: '+qInstText(q),195,y,{align:'right'});y+=9;}
 if(q.conditions?.length){doc.setFont('helvetica','normal');doc.setFontSize(10);for(const [i,c] of q.conditions.entries()){const l=doc.splitTextToSize('Condição '+(i+1)+': '+q151CondText(c),175);if(y+l.length*5>258){doc.addPage();y=18;}doc.text(l,15,y);y+=l.length*5+3;} } doc.setFont('helvetica','normal');doc.setFontSize(10);if(y>255){doc.addPage();y=18;}
 const phs=qPhotos(q);
 if(phs.length){try{let x=15,rowH=0;phs.forEach(u=>{const ip=doc.getImageProperties(u),k=Math.min(56/ip.width,56/ip.height),w=ip.width*k,h=ip.height*k;if(x+w>196){x=15;y+=rowH+4;rowH=0;}if(y+h>272){doc.addPage();y=18;x=15;rowH=0;}doc.addImage(u,'JPEG',x,y,w,h);x+=w+4;rowH=Math.max(rowH,h);});y+=rowH+6;}catch(_){}}
 if(q.note){const l=doc.splitTextToSize('Obs.: '+q.note,175);if(y+l.length*5>265){doc.addPage();y=18;}doc.text(l,15,y);y+=l.length*5+2;}if(y>258){doc.addPage();y=18;}
 const f=doc.splitTextToSize(`Orçamento válido por ${q.validDays} dias (até ${qUntil(q).toLocaleDateString('pt-BR')}). Não é documento fiscal e não reserva estoque; preços e disponibilidade podem mudar após a validade.`,175);doc.text(f,15,y);
 const filename=`orcamento-ckr-${String(q.number).padStart(4,'0')}.pdf`;if(share&&navigator.share&&navigator.canShare){const file=new File([doc.output('blob')],filename,{type:'application/pdf'});if(navigator.canShare({files:[file]})){navigator.share({files:[file],title:'Orçamento CKR Colchões'}).catch(e=>{if(e.name!=='AbortError')toast('Falha ao compartilhar. Use o botão PDF.',true);});return;}}doc.save(filename);
}
function qCoupon(q){
 const rows=q.items.map(i=>`<tr><td colspan="2">${esc(i.name)}</td></tr><tr><td>${i.quantity} x ${money(i.price)}</td><td class="r">${money(i.lineTotal)}</td></tr>`).join('');
 const html=`<!doctype html><meta charset="utf-8"><style>@page{size:80mm auto;margin:3mm}body{font:12px/1.4 monospace;width:74mm;margin:0}h1{font-size:15px;text-align:center;margin:0}.c{text-align:center}.r{text-align:right}table{width:100%;border-collapse:collapse}hr{border:0;border-top:1px dashed #000}</style><h1>CKR COLCHÕES</h1><p class="c">Tel.: (85) 98743-1390</p><p class="c"><b>ORÇAMENTO ${esc(qNum(q))}</b><br>NÃO É DOCUMENTO FISCAL<br>${esc(new Date(q.date).toLocaleDateString('pt-BR'))}<br>Válido até ${esc(qUntil(q).toLocaleDateString('pt-BR'))}${q.client?'<br>Cliente: '+esc(q.client):''}</p><hr><table>${rows}</table><hr><table>${q.discount>0?`<tr><td>Subtotal</td><td class="r">${money(q.subtotal)}</td></tr><tr><td>Desconto</td><td class="r">- ${money(q.discount)}</td></tr>`:''}${q.conditions?.[0]?.delivery>0?`<tr><td>Entrega</td><td class="r">${money(q.conditions[0].delivery)}</td></tr>`:''}<tr><td><b>${q.conditions?.length?'OPÇÃO 1':'TOTAL'}</b></td><td class="r"><b>${money(q.total)}</b></td></tr></table>${qInst(q).length?`<hr><p class="c"><b>PARCELAMENTO</b><br>${qInst(q).length}x de <b>${money(qInst(q)[0])}</b>${qInst(q)[0]!==qInst(q).slice(-1)[0]?`<br>(última parcela: ${money(qInst(q).slice(-1)[0])})`:''}</p>`:''}${q.conditions?.length?'<hr>'+q.conditions.map((c,i)=>`<p>Condição ${i+1}: ${esc(q151CondText(c))}</p>`).join(''):''}<hr><p class="c">Orçamento válido por ${q.validDays} dias.<br>Não reserva estoque.<br>Dúvidas: (85) 98743-1390</p>`;
 const f=document.createElement('iframe');f.style.cssText='position:fixed;right:0;bottom:0;width:0;height:0;border:0';document.body.appendChild(f);
 f.contentDocument.open();f.contentDocument.write(html);f.contentDocument.close();
 setTimeout(()=>{f.contentWindow.focus();f.contentWindow.print();setTimeout(()=>f.remove(),1500);},250);
}
const qDataFile=(url,name)=>{const b=atob(url.split(',')[1]),a=new Uint8Array(b.length);for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return new File([a],name,{type:'image/jpeg'});};
// Junta as fotos lado a lado em uma só imagem (PNG) — usado no computador, onde só dá para colar uma imagem.
function qCollage(urls){
 return Promise.all(urls.map(u=>new Promise((ok,no)=>{const im=new Image();im.onload=()=>ok(im);im.onerror=no;im.src=u;}))).then(ims=>{
  const H=ims.length===1?ims[0].height:360,ws=ims.map(i=>Math.round(i.width*H/i.height)),cv=document.createElement('canvas');
  cv.width=ws.reduce((a,b)=>a+b,0)+(ims.length-1)*8;cv.height=H;
  const x=cv.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,cv.width,H);let px=0;ims.forEach((im,i)=>{x.drawImage(im,px,0,ws[i],H);px+=ws[i]+8;});
  return new Promise((ok,no)=>cv.toBlob(b=>b?ok(b):no(),'image/png'));
 });
}
function qWhats(q){
 const L=[`Olá${q.client?' '+q.client:''}! Segue o *ORÇAMENTO ${qNum(q)}* da CKR Colchões.`,`Data: ${new Date(q.date).toLocaleDateString('pt-BR')} · Válido até ${qUntil(q).toLocaleDateString('pt-BR')}`,...qItemsText(q)];
 if(q.discount>0)L.push(`Subtotal: ${money(q.subtotal)}`,`Desconto: ${money(q.discount)}`);
 if(q.conditions?.[0]?.delivery>0)L.push(`Entrega: ${money(q.conditions[0].delivery)}`);L.push(`${q.conditions?.length?'OPÇÃO 1':'TOTAL'}: ${money(q.total)}`);if(q.conditions?.length)q.conditions.forEach((c,i)=>L.push(`Condição ${i+1}: ${q151CondText(c)}`));if(qInst(q).length)L.push(`Parcelamento: ${qInstText(q)}`);if(q.note)L.push(`Observação: ${q.note}`);L.push('Orçamento sem valor fiscal e sem reserva de estoque.');
 const text=L.join('\n'),photos=qPhotos(q),num=String(q.number).padStart(4,'0');
 // Celular: abre a lista de compartilhamento com as FOTOS + texto; é só escolher o WhatsApp e o cliente.
 if(photos.length&&navigator.canShare&&navigator.share){
  const files=photos.map((u,i)=>qDataFile(u,`orcamento-${num}-${i+1}.jpg`));
  if(navigator.canShare({files})){
   navigator.share({files,text}).catch(e=>{if(e&&e.name!=='AbortError')toast('Não foi possível compartilhar as fotos. Tente novamente.',true);});
   return;
  }
 }
 // Computador: abre o WhatsApp com o texto e deixa a foto (ou as fotos juntas numa imagem) copiada para colar (Ctrl+V).
 let collage=null,copied=Promise.resolve(false);
 if(photos.length){collage=qCollage(photos);copied=(navigator.clipboard&&window.ClipboardItem)?navigator.clipboard.write([new ClipboardItem({'image/png':collage})]).then(()=>true).catch(()=>false):Promise.resolve(false);}
 const cust=q.customerId?customerById(q.customerId):null,phone=prompt('Digite o WhatsApp do cliente com DDD (somente números), ou deixe vazio para escolher uma conversa:',cust?digits(cust.phone):'');
 if(phone===null)return;
 let n=phone.replace(/\D/g,'');if(n&&n.length<10){toast('Informe um número com DDD válido.',true);return;}if(n&&n.length<=11)n='55'+n;
 window.open(`https://wa.me/${n}?text=${encodeURIComponent(text)}`,'_blank','noopener');
 if(photos.length)copied.then(ok=>{if(ok){toast('Foto copiada. Na conversa do WhatsApp, cole com Ctrl+V para enviar junto.');return;}collage.then(b=>{const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=`orcamento-${num}.png`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000);toast('Foto baixada. Anexe-a na conversa do WhatsApp.');}).catch(()=>toast('Não foi possível preparar a foto.',true));});
 else if(!n)toast('Cliente sem telefone cadastrado: escolha a conversa no WhatsApp.');
}

// v151 — inteligência comercial: dados prospectivos em settings, sem lançamentos financeiros.
const q151=()=>{data.settings=data.settings||{};return data.settings.commercial151||(data.settings.commercial151={demand:[],campaigns:[]});};
const q151Reasons=['Preço elevado','Comprou na concorrência','Produto indisponível','Condição de pagamento','Prazo de entrega','Cliente adiou a compra','Não informou o motivo','Outros motivos'];
const q151Options=q=>Array.isArray(q.conditions)&&q.conditions.length?q.conditions:[{items:q.items,subtotal:q.subtotal,merch:q.total,total:q.total,delivery:0,discount:q.discount,payments:null,installments:q.installments}];
const q151Label=p=>{const n=Number(p.installments)||1;return `${p.method}: ${money(p.amount)}${n>1?' · '+window.ckr154.installmentLabel(p.amount,n,money):''}${p.dueDate?' · 1º venc. '+brDate(p.dueDate):''}`;};
const q155DiscountText=c=>{const d=window.ckr155Math?.discountInfo(c);return d?`Desconto: ${d.percent.toFixed(2).replace('.',',')}% · economia de ${money(d.value)} (referência ${money(d.base)})`:'';};
const q151CondText=c=>`${money(c.total)}${q155DiscountText(c)?' · '+q155DiscountText(c):''}${c.delivery>0?' (entrega '+money(c.delivery)+')':''} — ${c.payments?.length?c.payments.map(q151Label).join(' + '):c.installments>1?window.ckr154.installmentLabel(c.total,Number(c.installments),money)+' · forma a confirmar':'Pagamento a combinar'}`;
let q151Draft=[],q151Action=null,q151CampDraft=[];const draftUI1574=new WeakMap();let editingOption1574=null;window.ckr1574CancelEdit=()=>{editingOption1574=null;q151DraftRender();};
const q151Basket=c=>JSON.stringify(c.items.map(i=>[i.groupKey||i.productId,i.quantity,!!i.gift154,i.supply154||'ready']).sort((a,b)=>String(a[0]).localeCompare(String(b[0]))));
function q151Snapshot(){const raw=window.ckrPPDSnapshot?.();if(!raw){toast(window.ckr155SimulationErrors?.()?.join(' ')||'Confira os dados do Simulador de Vendas.',true);return null;}const c=JSON.parse(JSON.stringify(raw));const optionName=$('pc156OptionName')?.value.trim();if(optionName)c.optionName156=optionName.slice(0,60);if(c.month!==todayISO().slice(0,7)){toast('Selecione o mês atual da política para emitir orçamento.',true);return null;}if(c.margin<0){toast('Contribuição negativa: reveja o preço antes de emitir.',true);return null;}if(window.ckr155){if(!window.ckr155.approve(c))return null;}else if(c.margin<c.ideal&&!confirm('A condição está abaixo da margem ideal. Confirma a negociação?'))return null;const values=window.ckr154.allocate(c.items.map(x=>({...x,weight:x.lineTotal})),c.merch);c.items.forEach((x,i)=>x.lineTotal=values[i]);if(c.items.some(x=>x.lineTotal<0||(!x.gift154&&x.lineTotal<=0)))return null;return c;}
const q1542BasketLabel=c=>(c.items||[]).map(it=>it.quantity+' × '+it.name+(it.gift154?' (brinde)':'')+(it.supply154==='order'?' (sob encomenda)':'')).join(' + ');
const q156Name=(c,i)=>'Opção '+(i+1)+(c.optionName156?' · '+String(c.optionName156).slice(0,60):'');
const q1542OptionLabel=(c,i)=>q156Name(c,i)+' — '+q1542BasketLabel(c)+' | '+q151CondText(c);
function q151DraftRender(){const el=$('q151Draft');if(!el)return;el.innerHTML=q151Draft.length?'<p>Opções guardadas (o cliente escolhe uma):</p>'+(editingOption1574?'<p role="status">Editando uma opção. Guarde para substituir a versão anterior.</p><button type="button" class="button button-light" data-q1574-cancel>Cancelar edição (preservar original)</button>':'')+q151Draft.map((c,i)=>`<div class="sale-total"><span><label>Opção ${i+1}<input class="q156-draft-name" data-q156-name="${i}" maxlength="60" placeholder="Nome opcional" value="${esc(c.optionName156||'')}"></label><br>${esc(q1542BasketLabel(c))}<br><small>${esc(q151CondText(c))}</small></span><div class="pc1574-draft-actions"><button type="button" class="row-action" data-q1574-edit="${i}">Editar</button><button type="button" class="row-action" data-q1574-copy="${i}">Duplicar</button><button type="button" class="row-action" data-q151-remove="${i}">Remover</button></div></div>`).join(''):'';}
window.ckrQuoteDraftCount=()=>q151Draft.length;
window.ckrQuoteDraftReset=()=>{q151Draft=[];editingOption1574=null;q151DraftRender();};
$('q151Draft').addEventListener('input',e=>{const ix=e.target.dataset.q156Name;if(ix!=null&&q151Draft[Number(ix)]){const name=e.target.value.trim().slice(0,60);if(name)q151Draft[Number(ix)].optionName156=name;else delete q151Draft[Number(ix)].optionName156;}});
$('q151Draft').addEventListener('click',e=>{const cancel=e.target.closest('[data-q1574-cancel]');if(cancel){editingOption1574=null;q151DraftRender();return;}const edit=e.target.closest('[data-q1574-edit],[data-q1574-copy]');if(edit){const isEdit=edit.dataset.q1574Edit!==undefined,c=q151Draft[Number(isEdit?edit.dataset.q1574Edit:edit.dataset.q1574Copy)],state=c&&draftUI1574.get(c);if(!state)return toast('Esta opção não está disponível para edição nesta sessão.',true);if(!confirm('Carregar esta opção no simulador? A composição atual não guardada será substituída.'))return;if(!window.ckr1574Restore?.({...state,fields:{...state.fields,pc156OptionName:isEdit?(c.optionName156||''):''}}))return;editingOption1574=isEdit?c:null;q151DraftRender();return;}const b=e.target.closest('[data-q151-remove]');if(b){if(q151Draft[+b.dataset.q151Remove]===editingOption1574)editingOption1574=null;q151Draft.splice(+b.dataset.q151Remove,1);q151DraftRender();}});
function q151Add(c){const state=window.ckr1574Capture?.();if(state)draftUI1574.set(c,state);if(editingOption1574){const i=q151Draft.indexOf(editingOption1574);if(i<0)return false;q151Draft[i]=c;editingOption1574=null;q151DraftRender();return true;}const key=x=>JSON.stringify({...x,policy155:undefined,authorization155:undefined,optionName156:undefined});if(!q151Draft.some(x=>key(x)===key(c))){if(q151Draft.length>=6){toast('Limite de seis opções por orçamento.',true);return false;}q151Draft.push(c);}q151DraftRender();return true;}
window.ckrQuoteFromPPD=mode=>{const before=JSON.stringify(window.ckrPPDSnapshot?.());window.ckr1574Resume=()=>{if(!document.getElementById('panel-precos').classList.contains('active')||JSON.stringify(window.ckrPPDSnapshot?.())!==before)return toast('Negociação alterada. Solicite nova autorização.',true);window.ckrQuoteFromPPD(mode);};let c;try{c=q151Snapshot();}finally{window.ckr1574Resume=null;}if(!c)return;if(mode==='add'||mode==='duplicate'){if(q151Add(c)&&mode==='duplicate'){if($('pc156OptionName'))$('pc156OptionName').value='';toast('Opção guardada. Altere a composição atual para criar a próxima.');}return;}if(mode==='sale'){if(!confirm('Abrir Registrar venda com a condição atual, sem emitir orçamento?'))return;q151LoadSale(c,'','',null);return;}if(!q151Add(c))return;const el=$('q151Customer');el.innerHTML='<option value="">Sem cadastro vinculado</option>'+customerOrder().map(x=>`<option value="${esc(x.id)}">${esc(x.name+' · '+customerIdentity(x))}</option>`).join('');$('q151Days').value=qDays();$('q151Next').value='';$('q151Client').value='';$('q151Client').readOnly=false;$('q151Note').value='';$('q154Internal').value='';$('q154Delivery').value='';$('q154Warranty').value='';$('q154Revision').innerHTML='<option value="">Nova proposta</option>'+quotes().filter(x=>x.status==='aberto'&&x.id!==pendingQuote?.id).map(x=>`<option value="${esc(x.id)}">${esc(qNum(x)+' · '+x.client)}</option>`).join('');$('q151DialogSummary').innerHTML=q151Draft.map((c,i)=>`<p>${esc(q1542OptionLabel(c,i))}</p>`).join('');$('q151Dialog').showModal();};
$('q151Customer').addEventListener('change',()=>{const c=customerById($('q151Customer').value);$('q151Client').value=c?.name||'';$('q151Client').readOnly=!!c;});
$('q151Close').addEventListener('click',()=>$('q151Dialog').close());
$('q151QuoteForm').addEventListener('submit',e=>{e.preventDefault();if(!q151Draft.length)return;const c=customerById($('q151Customer').value),client=c?.name||$('q151Client').value.trim()||'Cliente de balcão',days=Number($('q151Days').value),next=$('q151Next').value;if(!c&&exactCustomers(client).length>1){toast('Selecione o cadastro correto do cliente homônimo.',true);return;}if(!Number.isInteger(days)||days<1||days>365||next&&next<todayISO()){toast('Confira validade e próximo contato.',true);return;}if(q151Draft.some(c=>!q154QuotePlan(c))){toast('Confira estoque livre, preços e custo previsto em todas as condições. Atualize a simulação.',true);return;}const conditions=JSON.parse(JSON.stringify(q151Draft));for(const option of conditions){const plan=q154QuotePlan(option),cost=plan?.reduce((a,x)=>a+x.cost,0),r=window.ckr155?.rates(todayISO().slice(0,7));if(!plan||!r||!Number.isFinite(r.t)||!Number.isFinite(r.ideal))return toast('Política ou custo não disponível. Revise as opções.',true);const fees=(option.payments||[]).reduce((a,x)=>a+enrichPayment(x).fee,0),margin=(option.total*(1-r.t/100)-fees-cost-window.ckr155.variableCost(option.total,option.delivery,option.logistics157))/option.total;const status=window.ckr155.condition(option,margin,r.eq,r.ideal);if(status.status==='blocked')return toast('Uma opção não atende ao limite econômico atual.',true);if(!window.ckr155.approve(option,margin,r.eq,r.ideal))return;option.margin=margin;option.ideal=status.ideal;option.eq=r.eq;}const first=conditions[0];const q={id:id(),number:quotes().reduce((n,x)=>Math.max(n,Number(x.number)||0),0)+1,date:new Date().toISOString(),validDays:days,status:'aberto',createdBy:currentUserName(),client,customerId:c?.id||'',note:$('q151Note').value.trim(),nextContact:next,items:first.items,subtotal:first.subtotal,total:first.total,discount:first.discount,discountCash:first.discount,discountPercent:0,installments:1,conditions,source:'ppd',revision154:1,stage154:'emitido',internal154:$('q154Internal').value.trim(),delivery154:$('q154Delivery').value.trim(),warranty154:$('q154Warranty').value.trim()};const revise=quotes().find(x=>x.id===$('q154Revision').value);if(revise&&(revise.status!=='aberto'||(revise.customerId||'')!==(q.customerId||'')||revise.client!==q.client)){toast('Revisão deve manter a mesma identificação do cliente e proposta aberta.',true);return;}const before=JSON.parse(JSON.stringify(data.quotes||[])),oldDemand=JSON.parse(JSON.stringify(q151().demand||[]));if(revise){if(!confirm('Criar nova revisão da proposta '+qNum(revise)+' preservando a anterior?'))return;const {revisions154,...snapshot}=revise;Object.assign(q,{id:revise.id,number:revise.number,date:revise.date,revalidatedAt:new Date().toISOString(),revision154:(revise.revision154||1)+1,revisions154:[...(revisions154||[]),JSON.parse(JSON.stringify(snapshot))]});quotes().splice(quotes().indexOf(revise),1,q);}else quotes().push(q);if($('q154Demand').checked){const list=q151().demand||(q151().demand=[]);for(const it of window.ckr154.alternativeDemand(conditions)){if(!list.some(d=>d.quote154===q.id&&d.key===it.groupKey&&!d.canceledAt))list.push({id:id(),date:todayISO(),name:it.name,key:it.groupKey,quantity:it.quantity,reason:'Produto indisponível / encomenda',note:'Procura vinculada a '+qNum(q)+'; não equivale a venda perdida.',quote154:q.id,by:currentUserName()});}}if(!saveData()){data.quotes=before;q151().demand=oldDemand;return;}$('q151Dialog').close();window.ckrUIClearDraft?.('q151QuoteForm');window.ckrQuoteDraftReset();goTo('orcamentos');window.ckrUIReveal?.('orcLista');toast('Orçamento emitido. Não houve movimentação de estoque ou caixa.');});
function q151Choose(q,title,fields,cb){q151Action=cb;$('q151ActionTitle').textContent=title;$('q151ActionFields').innerHTML=fields;$('q151ActionDialog').showModal();}
$('q151ActionClose').addEventListener('click',()=>$('q151ActionDialog').close());$('q151ActionForm').addEventListener('submit',e=>{e.preventDefault();if(q151Action?.()!==false)$('q151ActionDialog').close();});
function q154QuotePlan(c){if(!c.items?.some(x=>Object.hasOwn(x,'gift154')||x.supply154))return q151Plan(c);const items=(c.items||[]).map(it=>({...it,price:Number(it.price),quantity:Number(it.quantity),estimate154:Number(it.estimate154)}));if(!items.length||items.some(it=>!commercialFind(it.groupKey||commercialIdentity(productById(it.productId)||{}).key,availableStock)))return null;return window.ckr154.plan(items,ls=>commercialPlan(ls,{stockFn:availableStock}),true);}
function q151Plan(c){if(c.items?.some(x=>x.supply154==='order'))return null;const lines=[];for(const it of c.items||[]){const p=productById(it.productId),key=it.groupKey||(p&&commercialIdentity(p).key),g=key&&commercialFind(key,availableStock);if(!g||!Number.isInteger(Number(it.quantity))||it.quantity<=0||!Number.isFinite(Number(it.price))||it.price<0||(it.gift154&&Number(it.price)!==0))return null;lines.push({groupKey:key,productId:g.members[0].id,name:g.name,quantity:Number(it.quantity),price:Number(it.price),gift154:!!it.gift154,cost:0});}const plan=commercialPlan(lines,{stockFn:availableStock});return plan?{lines,plan,cost:r2(plan.reduce((a,x)=>a+x.cost,0))}:null;}
function q151Check(c,actualPays=null,actualTotal=null,lines=null){const p=lines?{plan:commercialPlan(lines,{stockFn:availableStock})}:q151Plan(c);if(!p||!p.plan)return {error:'Estoque livre insuficiente ou produto não localizado. Nenhum item foi ignorado.'};const cost=p.plan.reduce((a,x)=>a+x.cost,0),m=todayISO().slice(0,7),policy=window.ckrPoliticaMensal?.(m),tax=policy?.tax??window.ckrAliquotaPrecos?.(m),goal=Number(policy?.base)*(1+Number(policy?.growth)/100),ideal=Number(policy?.fixed)/goal+Number(policy?.profit)/100,total=actualTotal??c.total,pays=actualPays??c.payments;if(!pays?.length)return {warning:'Condição de pagamento antiga ou não definida: confira a margem na PPD antes de finalizar.'};if(tax==null||!Number.isFinite(Number(tax))||!Number.isFinite(ideal)||!(total>0))return {error:'Política mensal ou imposto indisponível. Confira com a controladoria.'};const fees=pays.reduce((a,x)=>a+enrichPayment(x).fee,0),margin=(total*(1-Number(tax)/100)-fees-cost-(window.ckr155?.variableCost(total,c.delivery,c.logistics157)||0))/total,eq=Number(policy?.fixed)/goal;if(window.ckr155){const check={...c,total,payments:pays};if(actualTotal!=null&&c.merch>0&&Math.abs(total-c.merch)>.009)check.items=c.items.map(i=>({...i,lineTotal:r2(i.lineTotal*total/c.merch)}));const status=window.ckr155.condition(check,margin,eq,ideal).status;if(status==='blocked')return {error:'Margem no equilíbrio ou abaixo, ou política incompleta. Confira com a controladoria.'};return {margin,ideal,eq,condition:check,warning:status==='profit'?'Condição especial fora da política padrão. Confirma continuar para autorização?':status==='critical'?'Desconto acima da autonomia. Confirme autorização gerencial.':''};}return {margin,ideal,eq,warning:margin<ideal?'Margem atual abaixo da meta: '+(margin*100).toFixed(2)+'%. Confirma?':''};}
function q151LoadSale(c,client,cid,q){if(c.items?.some(x=>x.supply154==='order'))return q154LoadOrder(c,client,cid,q);if(editingSale||window.ckrEncomendaOn?.()||window.ckrEncomendaEntregaId?.()){toast('Conclua ou cancele a operação atual antes de converter.',true);return false;}const p=q151Plan(c);if(!p){toast('Estoque livre insuficiente ou produto não localizado. Nenhum item foi ignorado.',true);return false;}const check=q151Check(c);if(check.error){toast(check.error,true);return false;}if(check.warning&&!c.authorization155&&!confirm(check.warning))return false;if(saleCart.length&&!confirm('Substituir os itens atuais do carrinho?'))return false;
 const merch=Number(c.merch??c.total),subtotal=r2(p.lines.reduce((s,x)=>s+x.quantity*x.price,0));if(!Number.isFinite(merch)||merch<0||merch>subtotal+.009){toast('Valor de mercadorias inválido. Refaça o orçamento.',true);return false;}
 if(c.delivery>0&&!confirm('O orçamento inclui '+money(c.delivery)+' de entrega. A venda registrará somente as mercadorias. Registre a entrega separadamente em Serviços, vinculada à venda e sem duplicar o pagamento. Continuar?'))return false;
 saleCart=p.lines;setSaleDateToday();setSaleCustomer(client||'',cid||'');$('vendaObs').value=q?.note||'';$('vendaDescontoReais').value=qFmt(r2(subtotal-merch));$('vendaDescontoPercentual').value='0';$('vendaOrcParcelas').value=String(c.installments||1);photoSet('venda',q?.photo||'');$('linhasPagamento').innerHTML='';let allocated=0;const pays=c.payments||[];pays.forEach((x,i)=>{const amount=i===pays.length-1?r2(merch-allocated):r2(merch*x.amount/c.total);allocated+=amount;if(amount<=0)return;const row=addPaymentRow(),set=(k,v)=>{const el=row.querySelector('.'+k);if(v!=null)el.value=v;};set('pagamentoMetodo',x.method);set('pagamentoValor',qFmt(amount));set('pagamentoResponsavel',x.responsible);set('pagamentoBandeira',x.brand);set('pagamentoParcelas',x.installments||1);set('pagamentoVencimento',x.dueDate);row.querySelector('.pagamentoExtendido').checked=x.extended!==false;updatePaymentRow(row);});if(!$('linhasPagamento').children.length)addPaymentRow();pendingQuote=q?{id:q.id,target:'venda',condition:JSON.parse(JSON.stringify(c))}:null;direct155=q?null:JSON.parse(JSON.stringify(c));renderCart();updateSalePreview();qBanners();goTo('venda');window.ckrUIReveal?.('formVenda');toast('Condição carregada. Confira pagamento e confirme a venda somente após o fechamento.');return true;}
window.ckrQuoteValidateSale=(totals,payments)=>{if(!pendingQuote&&direct155){const c=direct155;if(!c.items.every(i=>saleCart.some(x=>x.groupKey===i.groupKey&&x.quantity===i.quantity&&x.price===i.price&&!!x.gift154===!!i.gift154))||saleCart.length!==c.items.length){toast('Composição modificada. Retorne ao Simulador para revisar a condição.',true);return false;}const check=q151Check(c,payments,totals.total,saleCart);if(check.error){toast(check.error,true);return false;}if(!Number.isFinite(check.margin)||!window.ckr155.approve(check.condition||c,check.margin,check.eq,check.ideal))return false;direct155={...c,policy155:check.condition?.policy155,authorization155:check.condition?.authorization155||null};return true;}if(!pendingQuote)return true;const q=quotes().find(x=>x.id===pendingQuote.id);if(!q||q.status!=='aberto'||qExpired(q)){toast('Orçamento não está vigente. Revalide na aba Orçamentos antes de confirmar.',true);return false;}const c=pendingQuote.condition||q151Options(q)[0];if(!c.items.every(i=>saleCart.some(x=>x.groupKey===(i.groupKey||commercialIdentity(productById(i.productId)||{}).key)&&x.quantity===i.quantity&&x.price===i.price&&!!x.gift154===!!i.gift154))||saleCart.length!==c.items.length){toast('Itens da opção aprovada foram modificados. Revise a proposta antes de vender.',true);return false;}const expected=Number(c.merch??c.total);if(Math.abs(totals.total-expected)>.009&&!confirm('Valor final diferente do orçamento. Registrar o valor efetivamente negociado?'))return false;const check=q151Check(c,payments,totals.total,saleCart);if(check.error){toast(check.error,true);return false;}if(window.ckr155&&Number.isFinite(check.margin)){if(!window.ckr155.approve(check.condition||c,check.margin,check.eq,check.ideal))return false;Object.assign(c,{policy155:check.condition?.policy155||c.policy155,authorization155:check.condition?.authorization155||null});}else if(check.warning&&!confirm(check.warning))return false;return true;};
window.ckr155HasSaleContext=()=>!!(pendingQuote||direct155);
window.ckr155SaleMeta=(item)=>{const c=pendingQuote?.condition||direct155;if(!c)return null;const p=productById(item.productId),key=p&&commercialIdentity(p).key,i=c.items.find(x=>x.groupKey===key);if(!i||!Number.isFinite(i.referencePrice155))return null;return {reference155:i.gift154?0:i.referencePrice155,policy155:c.policy155||null,authorization155:c.authorization155||null,quote155:pendingQuote?.id||null};};
window.ckrQuoteLineTotals=(saleLines,totals)=>{const c=pendingQuote?.condition||direct155;if(!c?.items?.every(x=>x.groupKey)||Math.abs(totals.total-Number(c.merch))>.009||saleCart.length!==c.items.length)return null;const match=saleCart.every(x=>c.items.some(i=>i.groupKey===x.groupKey&&i.quantity===x.quantity&&Math.abs(i.price-x.price)<.009));if(!match)return null;const by=new Map(c.items.map(i=>[i.groupKey,{qty:i.quantity,left:i.lineTotal}])),out=[];for(const item of saleLines){const p=productById(item.productId),k=p&&commercialIdentity(p).key,w=by.get(k);if(!w||item.quantity>w.qty)return null;const amt=item.quantity===w.qty?w.left:r2(w.left*item.quantity/w.qty);w.left=r2(w.left-amt);w.qty-=item.quantity;out.push(amt);}return [...by.values()].every(w=>w.qty===0)&&Math.abs(out.reduce((a,b)=>a+b,0)-totals.total)<.009?out:null;};
function q151Metrics(list){const saleMap=new Map(getSales().map(s=>[s.id,s]));const sold=list.filter(q=>q.status==='vendido'&&saleMap.has(q.saleId)&&!saleMap.get(q.saleId).canceled);const lost=list.filter(q=>q.status==='cancelado'||q.status==='perdido');const expired=list.filter(qExpired),open=list.filter(q=>q.status==='aberto'&&!qExpired(q));return {sold,lost,expired,open,actual:r2(sold.reduce((a,q)=>a+saleMap.get(q.saleId).total,0)),canceledSales:list.filter(q=>q.status==='vendido'&&!sold.includes(q))};}
function q156OpportunityStats(list,metrics){
 const bySeller=new Map(),byBand=new Map(),reasons=new Map(),soldSet=new Set(metrics.sold.map(q=>q.id)),lostSet=new Set(metrics.lost.map(q=>q.id));
 const add=(map,k,q)=>{const row=map.get(k)||{total:0,sold:0,lost:0};row.total++;if(soldSet.has(q.id))row.sold++;if(lostSet.has(q.id))row.lost++;map.set(k,row);};
 const band=c=>{if(c.reference155==null||c.merch==null||!(Number(c.reference155)>0)||!Number.isFinite(Number(c.merch))||Number(c.merch)<0)return 'Sem referência confiável';const d=100*(Number(c.reference155)-Number(c.merch))/Number(c.reference155);return d< -1e-9?'Acima da referência':Math.abs(d)<1e-9?'0%':d<=10+1e-9?'Até 10%':d<=20+1e-9?'Acima de 10% até 20%':d<=30+1e-9?'Acima de 20% até 30%':'Acima de 30%';};
 const times=[];for(const q of list){add(bySeller,q.createdBy||'Não identificado',q);const bands=[...new Set(q151Options(q).map(band))];add(byBand,bands.length===1?bands[0]:'Múltiplas faixas (alternativas)',q);if(lostSet.has(q.id)){const reason=q.lossReason||'Não informado / histórico';reasons.set(reason,(reasons.get(reason)||0)+1);}if(soldSet.has(q.id)&&q.soldAt){const t=(Date.parse(q.soldAt)-Date.parse(q.date))/864e5;if(Number.isFinite(t)&&t>=0)times.push(t);}}
 return {bySeller,byBand,reasons,closed:metrics.sold.length+metrics.lost.length,avgDays:times.length?times.reduce((a,b)=>a+b,0)/times.length:null,timeCoverage:times.length};
}
function q156RenderOpportunity(list,x){const el=$('q156Opportunity');if(!el)return;const a=q156OpportunityStats(list,x),rate=(n,d)=>d?(100*n/d).toFixed(1).replace('.',',')+'%':'—';const rows=map=>[...map].sort((a,b)=>b[1].total-a[1].total).map(([k,v])=>`<div class="pc156-row"><span><b>${esc(k)}</b><small>${v.total} oportunidade(s) · ${v.sold} convertida(s) · ${v.lost} não concretizada(s)</small></span><strong>${rate(v.sold,v.total)}</strong></div>`).join('')||'<p>Sem registros no período.</p>';
 el.innerHTML=`<h2>Análise de oportunidades</h2><p>Uma proposta representa uma oportunidade, independentemente do número de alternativas. Mês de emissão; expiradas continuam separadas.</p><div class="q151-kpis">${[['Conversão sobre encerradas',rate(x.sold.length,a.closed)],['Cobertura de data de conversão',a.timeCoverage+' / '+x.sold.length]].map(([k,v])=>`<div><small>${esc(k)}</small><strong>${esc(v)}</strong></div>`).join('')}</div><h3>Conversão por responsável da proposta</h3>${rows(a.bySeller)}<h3>Conversão por faixa de desconto ofertada</h3>${rows(a.byBand)}<p class="pc156-note">Propostas com alternativas em faixas diferentes ficam em grupo próprio. A faixa é da oferta, não uma atribuição causal do desconto à venda.</p><h3>Motivos de não conversão</h3>${[...a.reasons].sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<div class="pc156-row"><span>${esc(k)}</span><b>${v} · ${rate(v,x.lost.length)}</b></div>`).join('')||'<p>Nenhuma perda registrada.</p>'}<p class="pc156-note">Atendimentos sem proposta não são mensurados por este relatório. Demandas não atendidas continuam no cadastro existente. Registros anteriores a dezembro de 2026 são preliminares.</p>`;
}
function q151RenderExtra(list){const x=q151Metrics(list),fmtPct=n=>list.length?(100*n/list.length).toFixed(1).replace('.',',')+'%':'—',sum=a=>r2(a.reduce((s,q)=>s+Number(q.total||0),0));$('q151Funnel').innerHTML=`<h3>Funil de propostas (por mês de emissão)</h3><div class="q151-kpis">${[['Emitidos',list.length],['Encomendas vinculadas',list.filter(q=>q.status==='encomendado').length],['Enviados / negociação',list.filter(q=>q.status==='aberto'&&['enviado','negociacao','aprovado'].includes(q.stage154)).length],['Ticket médio convertido',money(x.sold.length?x.actual/x.sold.length:0)],['Ticket médio orçado (1ª opção)',money(list.length?sum(list)/list.length:0)],['Tempo médio até a venda',x.sold.some(q=>q.soldAt&&Date.parse(q.soldAt)>=Date.parse(q.date))?(q156OpportunityStats(list,x).avgDays.toFixed(1)+' dias'):'—'],['Custo de brindes em vendas vinculadas',money(data.movements.filter(m=>m.type==='venda'&&!m.canceled&&m.gift154&&x.sold.some(q=>q.saleId===(m.saleId||m.id))).reduce((a,m)=>a+Number(m.costTotal||0),0))],['Em aberto válidos',x.open.length],['Expirados',x.expired.length],['Não concretizados',x.lost.length],['Convertidos ativos',x.sold.length],['Conversão',fmtPct(x.sold.length)],['Valor efetivamente vendido',money(x.actual)],['Valor em aberto (1ª opção)',money(sum(x.open))]].map(([k,v])=>`<div><small>${k}</small><strong>${v}</strong></div>`).join('')}</div><p class="pc-muted">Alternativas não são somadas. Atendimentos sem orçamento não entram na taxa. ${x.canceledSales.length} conversões sem venda ativa.</p>`;
 q156RenderOpportunity(list,x);
 const due=quotes().filter(q=>q.status==='aberto'&&q.nextContact&&q.nextContact<=todayISO()); // próximos contatos listados também na tabela
 $('q151Follow').innerHTML='<h3>Retornos pendentes (todos os meses)</h3>'+due.map(q=>`<p>${esc(qNum(q)+' · '+(q.client||'Cliente de balcão')+' · '+brDate(q.nextContact))}</p>`).join('')+(due.length?'':'<p>Nenhum retorno vencido ou previsto para hoje.</p>');$('q151Home').hidden=!due.length;$('q151HomeText').textContent=due.length+' orçamento(s) com retorno previsto para hoje ou em atraso.';q151RenderManagement();q151StockDemand();}
function q151RenderManagement(){const state=q151(),mes=$('orcMes').value,groups=commercialGroups(freeStock,true),catalog=$('q151Catalog'),select=$('q151CampProduct'),prev=select.value;catalog.innerHTML=groups.map(g=>`<option value="${esc(g.name)}"></option>`).join('');select.innerHTML='<option value="">Selecione</option>'+groups.map(g=>`<option value="${esc(g.id)}">${esc(g.name)}</option>`).join('');select.value=prev;const demand=(state.demand||[]).filter(d=>!d.canceledAt&&(!mes||d.date.slice(0,7)===mes)),map={};demand.forEach(d=>{const k=d.name+' · '+d.reason;map[k]=(map[k]||0)+d.quantity;});$('q151DemandList').innerHTML='<h3>Procura registrada no período</h3>'+Object.entries(map).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<div class="sale-total"><span>${esc(k)}</span><strong>${v} un.</strong></div>`).join('')+(demand.length?'':'<p>Sem registros de demanda não atendida.</p>')+(hasFullAccess()&&demand.length?'<details><summary>Registros individuais / corrigir</summary>'+demand.slice().reverse().map(d=>`<div class="sale-total"><span>${esc(brDate(d.date)+' · '+d.name+' · '+d.quantity+' un. · '+d.reason+(d.note?' · '+d.note:''))}</span><button type="button" class="row-action" data-q151-demand-cancel="${esc(d.id)}">Estornar</button></div>`).join('')+'</details>':'');$('q151Campaign').hidden=!hasFullAccess();if(!hasFullAccess())return;const rows=window.ckrVendasComerciais?.()||[];const taxFn=m=>{const p=window.ckrPoliticaMensal?.(m);return Number(p?.tax??window.ckrAliquotaPrecos?.(m));};$('q151CampList').innerHTML=(state.campaigns||[]).slice().reverse().map(c=>{const keys=new Set(c.items.map(i=>i.key));const matched=rows.filter(m=>{const p=productById(m.productId),key=p&&commercialIdentity(p).key,d=localDateKey(m.date);return keys.has(key)&&d>=c.start&&d<=c.end&&!m.canceled;});let rev=0,mc=0,known=true,qty=0,table=0,raw=0;const by={};for(const m of matched){const sign=m.type==='devolucao'?-1:1,v=Math.abs(Number(m.total||0)),q=Math.abs(Number(m.quantity||0)),p=productById(m.productId),k=commercialIdentity(p).key;rev+=sign*v;qty+=sign*q;by[k]=(by[k]||0)+sign*q;const tax=taxFn(localDateKey(m.date).slice(0,7)),cost=Number(m.costTotal),fee=Number(m.fee);if(m.costTotal==null||m.fee==null||!Number.isFinite(cost)||!Number.isFinite(fee)||!Number.isFinite(tax)||m.type==='devolucao'){known=false;}else mc+=sign*(v*(1-tax/100)-cost-fee);if(sign>0){const reference=c.items.find(x=>x.key===k)?.tablePrice||0;table+=q*reference;raw+=v;}}return `<article class="q151-camp"><h3>${esc(c.name)}</h3><p>${brDate(c.start)} a ${brDate(c.end)}</p><div class="q151-kpis"><div><small>Faturamento observado / meta</small><strong>${money(rev)} / ${money(c.goal)}</strong></div><div><small>Contribuição estimada / meta</small><strong>${known?money(mc):'Dados insuficientes'} / ${money(c.mc)}</strong></div><div><small>Unidades líquidas</small><strong>${qty}</strong></div><div><small>Desconto vs. tabela da campanha (vendas)</small><strong>${table>0?(100*(1-raw/table)).toFixed(1)+'%':'—'}</strong></div></div>${c.items.map(i=>`<div class="sale-total"><span>${esc(i.name)} · ${i.discount}% planejado</span><strong>${by[i.key]||0} / ${i.qty} un.</strong></div>`).join('')}<p class="pc-muted">Vendas comerciais dos produtos no período, não necessariamente originadas pela campanha. Não somar campanhas sobrepostas. Contribuição sem despesas variáveis não registradas.</p><p>Estado: ${c.revokedAt?'Revogada':!c.approvedAt?'Rascunho / legado':c.start>todayISO()?'Programada':c.end<todayISO()?'Encerrada':'Vigente'}</p>${!c.approvedAt&&!c.revokedAt?`<button type="button" class="row-action" data-camp155-approve="${esc(c.id)}">Aprovar campanha</button>`:''}${!c.revokedAt?`<button type="button" class="row-action" data-q151-camp-delete="${esc(c.id)}">Revogar campanha</button>`:''}</article>`;}).join('')||'<p>Nenhuma campanha cadastrada.</p>';}
$('q151DemandForm').addEventListener('submit',e=>{e.preventDefault();const name=$('q151DemandName').value.trim(),qty=Number($('q151DemandQty').value);if(!name||!Number.isInteger(qty)||qty<1)return;const group=commercialGroups(freeStock,true).find(g=>g.name===name);const list=q151().demand||(q151().demand=[]);list.push({id:id(),date:todayISO(),name,key:group?.id||'',quantity:qty,reason:$('q151DemandReason').value,note:$('q151DemandNote').value.trim(),by:currentUserName()});if(saveData()){e.target.reset();toast('Procura registrada.');}else list.pop();});
$('q151DemandList').addEventListener('click',e=>{const b=e.target.closest('[data-q151-demand-cancel]');if(!b||!hasFullAccess()||!confirm('Estornar somente este registro de procura?'))return;const d=q151().demand.find(x=>x.id===b.dataset.q151DemandCancel);if(!d||d.canceledAt)return;d.canceledAt=new Date().toISOString();d.canceledBy=currentUserName();saveData();});
function q151StockDemand(){const el=$('q151StockDemand');if(!el||!hasFullAccess())return;const month=$('seMonth')?.value||todayISO().slice(0,7),rows=(q151().demand||[]).filter(d=>!d.canceledAt&&d.date.slice(0,7)===month),sum={};rows.forEach(d=>{const k=d.name+' · '+d.reason;sum[k]=(sum[k]||0)+d.quantity;});el.innerHTML='<h2>Demanda não atendida · '+esc(month)+'</h2><p>Considere estas procuras junto do giro e do estoque em trânsito. Não são pedidos automáticos.</p>'+Object.entries(sum).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<div class="sale-total"><span>${esc(k)}</span><b>${v} un.</b></div>`).join('')+(rows.length?'':'<p>Sem registros no período.</p>');}
$('rpTabStrategy')?.addEventListener('click',()=>setTimeout(q151StockDemand,0));$('seMonth')?.addEventListener('change',q151StockDemand);$('seRefresh')?.addEventListener('click',()=>setTimeout(q151StockDemand,0));
window.ckr155CampaignRender=q151RenderManagement;
function q151CampDraftRender(){$('q151CampDraft').innerHTML=q151CampDraft.map((i,j)=>`<div class="sale-total"><span>${esc(i.name)} · ${i.qty} un. · ${i.discount}%</span><button type="button" class="row-action" data-q151-camp-remove="${j}">Remover</button></div>`).join('');}
$('q151CampAdd').addEventListener('click',()=>{if(!hasFullAccess())return;const g=commercialFind($('q151CampProduct').value),qty=Number($('q151CampQty').value),discount=Number($('q151CampDiscount').value);if(!g||!Number.isInteger(qty)||qty<1||!Number.isFinite(discount)||discount<0||discount>100){toast('Confira produto, quantidade e desconto.',true);return;}if(q151CampDraft.some(x=>x.key===g.id)){toast('Produto já adicionado.',true);return;}q151CampDraft.push({key:g.id,name:g.name,qty,discount,tablePrice:g.price});q151CampDraftRender();});$('q151CampDraft').addEventListener('click',e=>{const b=e.target.closest('[data-q151-camp-remove]');if(b){q151CampDraft.splice(+b.dataset.q151CampRemove,1);q151CampDraftRender();}});
$('q151CampaignForm').addEventListener('submit',e=>{e.preventDefault();if(!hasFullAccess())return;const name=$('q151CampName').value.trim(),start=$('q151CampStart').value,end=$('q151CampEnd').value,goal=Number($('q151CampGoal').value),mc=Number($('q151CampMC').value);if(!name||!start||!end||start>end||!q151CampDraft.length||goal<0||mc<0||![goal,mc].every(Number.isFinite)){toast('Confira os dados e adicione produtos.',true);return;}const list=q151().campaigns||(q151().campaigns=[]);if(list.some(c=>c.start<=end&&c.end>=start&&c.items.some(i=>q151CampDraft.some(j=>j.key===i.key)))&&!confirm('Há produtos em campanhas com períodos sobrepostos. Continuar?'))return;list.push({id:id(),name,start,end,goal,mc,items:JSON.parse(JSON.stringify(q151CampDraft)),createdAt:new Date().toISOString(),by:currentUserName()});if(saveData()){q151CampDraft=[];q151CampDraftRender();e.target.reset();toast('Campanha salva.');}else list.pop();});$('q151CampList').addEventListener('click',e=>{const b=e.target.closest('[data-q151-camp-delete],[data-camp155-approve]');if(!b||!hasFullAccess())return;const st=q151(),c=st.campaigns.find(x=>x.id===(b.dataset.q151CampDelete||b.dataset.camp155Approve));if(!c||c.revokedAt)return;const old=JSON.parse(JSON.stringify(c));if(b.dataset.camp155Approve){if(c.approvedAt)return;if(st.campaigns.some(x=>x.id!==c.id&&x.approvedAt&&!x.revokedAt&&x.start<=c.end&&x.end>=c.start&&x.items.some(i=>c.items.some(j=>j.key===i.key))))return toast('Campanhas aprovadas com vigência sobreposta.',true);if(!confirm('Aprovar campanha? O desconto será um limite autorizado, sujeito à margem e ao estoque.'))return;c.approvedAt=new Date().toISOString();c.approvedBy=currentUserName();}else{const why=prompt('Motivo da revogação:','');if(!why?.trim())return;c.revokedAt=new Date().toISOString();c.revokedBy=currentUserName();c.revocationWhy=why;}if(!saveData()){Object.keys(c).forEach(k=>delete c[k]);Object.assign(c,old);}window.ckr155Refresh?.();});

// v154: apresentação exclusivamente comercial. Nunca exporta custo, margem ou observações internas.
const q154Version=q=>q.revision154||1;
const q154Number=q=>q.number===0?'RASCUNHO — não emitido':qNum(q);
const q154Date=q=>new Date(q.revalidatedAt||q.date).toLocaleDateString('pt-BR');
const q154ItemPhoto=it=>{const g=it.groupKey&&commercialFind(it.groupKey);const u=pf.get(it.productId)||g?.members.map(p=>pf.get(p.id)).find(Boolean);return typeof u==='string'&&/^data:image\/(png|jpeg|jpg|webp);base64,/i.test(u)?u:'';};
const q154ItemLabel=i=>i.gift154?'BRINDE — R$ 0,00':money(i.lineTotal??i.quantity*i.price);
const q154Availability=i=>i.supply154==='order'?'Sob encomenda':i.supply154==='ready'?'Pronta entrega na emissão':'Disponibilidade a confirmar';
const q154Footer=q=>['Entrega: '+(q.delivery154||'Condições e prazo a confirmar.'),'Garantia: '+(q.warranty154||'Condições aplicáveis ao produto, a confirmar.'),q.note||'','Proposta sem valor fiscal; não reserva estoque.','CKR Colchões · (85) 98743-1390'].filter(Boolean);
const q154Conditions=q=>q151Options(q).map((c,i)=>({title:'OPÇÃO '+String(i+1).padStart(2,'0')+(c.optionName156?' · '+String(c.optionName156).slice(0,60):'')+' · '+money(c.total),items:c.items,lines:[...(c.delivery>0?['Entrega cobrada: '+money(c.delivery)]:[]),...(q155DiscountText(c)?[q155DiscountText(c)]:[]),...(c.payments?.length?c.payments.map(q151Label):[c.installments>1?window.ckr154.installmentLabel(c.total,Number(c.installments),money)+' · forma a confirmar':'Pagamento a combinar'])]}));
const q1542ItemText=it=>`${it.quantity} × ${it.name} — ${q154ItemLabel(it)} · ${q154Availability(it)}${it.details154?' · '+it.details154:''}`;
const q1542ChoiceText='Escolha uma das opções. Os conjuntos e valores não são cumulativos.';
function q154Text(q){return [`CKR COLCHÕES | PROPOSTA ${qNum(q)} · REV. ${q154Version(q)}`,`Olá, ${q.client||'cliente'}!`,`Emissão: ${q154Date(q)} · Válida até: ${qUntil(q).toLocaleDateString('pt-BR')}`,...q154Conditions(q).flatMap(o=>['',o.title,...o.items.map(q1542ItemText),...o.lines]),...(q151Options(q).length>1?[q1542ChoiceText]:[]),...q154Footer(q),'Fale conosco para confirmar seu pedido.'].join('\n');}
function q154Preview(q){const d=document.createElement('dialog');d.className='q154-preview';d.innerHTML=`<div style="display:flex;justify-content:space-between;gap:12px;align-items:center"><div><b style="font-size:28px;color:#193652">CKR COLCHÕES</b><p>PROPOSTA ${esc(q154Number(q))} · REV. ${q154Version(q)}</p></div><button type="button" class="button button-light">Fechar</button></div><hr><h2>Uma proposta para ${esc(q.client||'você')}</h2><p>${esc(q154Date(q))} · Válida até ${esc(qUntil(q).toLocaleDateString('pt-BR'))}</p>${q154Conditions(q).map(o=>`<div class="q154-option"><h3>${esc(o.title)}</h3>${o.items.map(it=>`<article style="display:flex;gap:12px">${q154ItemPhoto(it)?`<img src="${esc(q154ItemPhoto(it))}" alt="Foto do produto">`:''}<div><strong>${esc(it.name)}</strong><p>${it.quantity} un. · ${esc(q154Availability(it))}</p><p>${esc(it.details154||'')}</p><p>${esc(q154ItemLabel(it))}</p></div></article>`).join('')}${o.lines.map(x=>`<p>${esc(x)}</p>`).join('')}</div>`).join('')}${q151Options(q).length>1?`<p>${q1542ChoiceText}</p>`:''}${q154Footer(q).map(x=>`<p>${esc(x)}</p>`).join('')}`;d.querySelector('button').onclick=()=>d.close();d.addEventListener('close',()=>d.remove());document.body.append(d);d.showModal();}
function q154DraftPreview(){if(!q151Draft.length)return;const first=q151Draft[0];q154Preview({number:0,date:new Date().toISOString(),client:$('q151Client').value,validDays:Number($('q151Days').value)||7,items:first.items,conditions:q151Draft,total:first.total,note:$('q151Note').value,delivery154:$('q154Delivery').value,warranty154:$('q154Warranty').value});}
$('q154PreviewDraft').addEventListener('click',q154DraftPreview);
$('q154Revision').addEventListener('change',()=>{const q=quotes().find(x=>x.id===$('q154Revision').value);if(!q)return;$('q151Customer').value=q.customerId||'';$('q151Client').value=q.client||'';$('q151Client').readOnly=!!q.customerId;$('q151Note').value=q.note||'';$('q154Internal').value=q.internal154||'';$('q154Delivery').value=q.delivery154||'';$('q154Warranty').value=q.warranty154||'';});
// v158 — formatos de apresentação. Apenas leitura do orçamento salvo.
function q158BuildPdf(q,format='premium'){
 const doc=new window.jspdf.jsPDF({unit:'mm',format:'a4',compress:true});
 const premium=format!=='compact', navy=[23,53,80], ink=[33,45,56], muted=[89,104,117], green=[40,112,76], pale=[241,244,247], rule=[218,226,233], white=[255,255,255];
 const L=14,R=196,W=R-L,bottom=272,options=q151Options(q);let y=0,current=0,part=1;
 function font(size,bold=false,color=ink){doc.setFont('helvetica',bold?'bold':'normal');doc.setFontSize(size);doc.setTextColor(...color);}
 function wrap(t,size,bold,width){font(size,bold);return doc.splitTextToSize(String(t??''),width);}
 function txt(t,x,at,size=10,bold=false,color=ink,align='left'){font(size,bold,color);doc.text(String(t),x,at,{align});}
 function rect(x,at,w,h,color){doc.setFillColor(...color);doc.rect(x,at,w,h,'F');}
 function divider(at){doc.setDrawColor(...rule);doc.setLineWidth(.25);doc.line(L,at,R,at);}
 function header(){
  if(premium)rect(0,0,210,3,navy);
  txt('CKR',L,18,25,true,navy);txt('C O L C H Õ E S',L,24,7.5,true,navy);
  txt('PROPOSTA COMERCIAL',R,15,10,true,navy,'right');txt(q154Number(q)+'  |  Rev. '+q154Version(q),R,21,9,false,muted,'right');
  txt('Emissão: '+q154Date(q)+'  |  Validade: '+qUntil(q).toLocaleDateString('pt-BR'),R,27,8,false,muted,'right');divider(30);
  y=36;
  const label='OPÇÃO '+String(current+1).padStart(2,'0')+(options[current].optionName156?' - '+String(options[current].optionName156).slice(0,60):'')+(part>1?' (continuação)':'');
  const lines=wrap(label,11,true,W-8),h=lines.length*5+7;
  if(premium)rect(L,y-4,W,h,pale);
  lines.forEach((s,i)=>txt(s,L+(premium?4:0),y+2+i*5,11,true,navy));y+=h+1;
 }
 function next(){doc.addPage();part++;header();}
 function ensure(h){if(y+h>bottom)next();}
 function line(t,size=10,bold=false,color=ink,x=L,width=W){const step=size*.39+1.3;for(const s of wrap(t,size,bold,width)){ensure(step+1);txt(s,x,y,size,bold,color);y+=step;}}
 function section(t){ensure(15);y+=3;line(t,10,true,navy);divider(y-1);y+=4;}
 function priceRow(label,value,{color=ink,strike=false}={}){ensure(9);txt(label,L,y,9,false,muted);txt(value,R,y,11,true,color,'right');if(strike){font(11,true,color);doc.setDrawColor(...muted);doc.line(R-doc.getTextWidth(value),y-1.3,R,y-1.3);}y+=7;}
 function item(it){
  const photo=premium?q154ItemPhoto(it):'',size=premium?11:10,details=String(it.details154||''),x=photo?L+36:L,width=R-x-2;
  const nameLines=wrap(it.name,size,true,width), meta=wrap(`${it.quantity} un. | ${q154Availability(it)}`,9,false,width), detailLines=details?wrap(details,9,false,width):[];
  const h=Math.max(photo?34:0,nameLines.length*5+meta.length*4.5+detailLines.length*4.3+14);
  ensure(Math.min(h,202));const start=y, startPage=doc.getNumberOfPages();
  if(photo){try{const ip=doc.getImageProperties(photo),k=Math.min(30/ip.width,25/ip.height);doc.addImage(photo,ip.fileType||'JPEG',L+(30-ip.width*k)/2,y-3,ip.width*k,ip.height*k);}catch(_){/* texto continua legível mesmo se a foto estiver indisponível */}}
  for(const s of nameLines){ensure(6);txt(s,x,y,size,true,navy);y+=5;}
  for(const s of meta){ensure(6);txt(s,x,y,9,false,muted);y+=4.3;}
  for(const s of detailLines){ensure(6);txt(s,x,y,9,false,ink);y+=4.3;}
  const label=it.gift154?'BRINDE — R$ 0,00':q154ItemLabel(it);for(const t of wrap(label,11,true,width)){ensure(7);txt(t,x,y,11,true,it.gift154?green:ink);y+=5.5;}
  if(doc.getNumberOfPages()===startPage&&photo)y=Math.max(y,start+27);ensure(4);divider(y);y+=5;
 }
 for(const [i,c] of options.entries()){
  if(i)doc.addPage();current=i;part=1;header();
  line('Preparado para: '+(q.client||'Cliente'),10,true,navy);y+=2;
  section('PRODUTOS SELECIONADOS');for(const it of c.items||[])item(it);
  const d=window.ckr155Math?.discountInfo(c),delivery=Number(c.delivery||0);
  const payments=c.payments?.length?c.payments.map(q151Label):[c.installments>1?window.ckr154.installmentLabel(c.total,Number(c.installments),money)+' | forma a confirmar':'Pagamento a combinar'];
  // Agrupa total e pagamento sempre que o conjunto couber numa página; evita preço órfão.
  const payHeight=payments.reduce((n,t)=>n+wrap(t,10,true,W).length*5.2,0);
  const summaryHeight=(d&&d.value>0?14:0)+(delivery>0?7:0)+29+13+payHeight+3;
  ensure(Math.min(summaryHeight,205));y+=2;
  if(d&&d.value>0){priceRow('Valor de referência dos produtos',money(d.base),{color:muted,strike:true});priceRow('Economia ('+d.percent.toFixed(2).replace('.',',')+'%)','- '+money(d.value),{color:green});}
  if(delivery>0)priceRow('Entrega cobrada',money(delivery));
  const h=25; if(premium)rect(L,y-4,W,h,navy);else{doc.setDrawColor(...navy);doc.setLineWidth(.4);doc.rect(L,y-4,W,h,'S');}
  const tc=premium?white:navy;txt('VALOR FINAL DESTA OPÇÃO',L+5,y+2,9,true,tc);txt(money(c.total),L+5,y+15,24,true,tc);y+=27;
  section('CONDIÇÕES DE PAGAMENTO');
  for(const s of payments)line(s,10,true,navy);
  if(options.length>1){y+=3;line(q1542ChoiceText,9,false,muted);}
  y+=3;ensure(9);divider(y-2);
  for(const s of q154Footer(q).filter(x=>!x.startsWith('CKR Colchões ·')))line(s,8.5,false,muted);
 }
 const n=doc.getNumberOfPages();for(let i=1;i<=n;i++){doc.setPage(i);divider(281);txt('CKR Colchões  |  WhatsApp (85) 98743-1390',L,287,8,true,navy);txt(i+'/'+n,R,287,8,false,muted,'right');}
 return doc;
}
function q154Pdf(q,share=false,format){
 if(!window.jspdf?.jsPDF){toast('Biblioteca PDF indisponível. Use a prévia ou o texto.',true);return;}
 if(!format){const dialog=document.createElement('dialog');dialog.className='q154-preview';dialog.innerHTML='<h2>Formato da proposta em PDF</h2><p>Escolha o formato. Os produtos, valores e condições permanecem iguais.</p><div style="display:grid;gap:12px"><button type="button" class="button" data-format="premium">Comercial premium — com fotos do catálogo</button><button type="button" class="button button-light" data-format="compact">Comercial compacto — sem fotos, econômico para imprimir</button><button type="button" class="button button-light" data-close>Cancelar</button></div>';dialog.addEventListener('close',()=>dialog.remove());dialog.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const f=b.dataset.format;dialog.close();if(f)q154Pdf(q,share,f);});document.body.append(dialog);dialog.showModal();return;}
 try{const doc=q158BuildPdf(q,format),name=`proposta-${qNum(q)}-r${q154Version(q)}-${format==='compact'?'compacta':'premium'}.pdf`;if(share&&navigator.canShare&&navigator.share){const f=new File([doc.output('blob')],name,{type:'application/pdf'});if(navigator.canShare({files:[f]})){navigator.share({files:[f],title:'Proposta CKR Colchões'}).catch(e=>{if(e.name!=='AbortError')doc.save(name);});return;}}doc.save(name);}catch(e){toast('Não foi possível gerar o PDF: '+e.message,true);}
}
function q154Coupon(q){const html='<!doctype html><meta charset="utf-8"><style>@page{size:80mm auto;margin:3mm}body{width:74mm;font:12px/1.4 monospace;white-space:pre-wrap;overflow-wrap:anywhere}h1{font-size:16px;text-align:center}</style><h1>CKR COLCHÕES</h1>'+esc(q154Text(q));const f=document.createElement('iframe');f.style.cssText='position:fixed;right:0;bottom:0;width:0;height:0;border:0';document.body.append(f);f.contentDocument.open();f.contentDocument.write(html);f.contentDocument.close();setTimeout(()=>{f.contentWindow.focus();f.contentWindow.print();setTimeout(()=>f.remove(),1500);},250);}
function q154Whats(q){const c=q.customerId&&customerById(q.customerId),p=prompt('WhatsApp com DDD; deixe vazio para selecionar a conversa:',c?digits(c.phone):'');if(p===null)return;let n=p.replace(/\D/g,'');if(n&&n.length<10){toast('Informe DDD e telefone válidos.',true);return;}if(n&&n.length<=11)n='55'+n;window.open('https://wa.me/'+n+'?text='+encodeURIComponent(q154Text(q)),'_blank','noopener');}
async function q154Image(q){try{const cv=document.createElement('canvas'),ctx=cv.getContext('2d');cv.width=1080;const blocks=[];const add=(t,size=30,bold=false,color='#193652')=>{ctx.font=`${bold?'bold ':''}${size}px Arial`;for(const raw of String(t).split('\n')){let line='';for(const w of raw.split(/\s+/)){const candidate=line?line+' '+w:w;if(line&&ctx.measureText(candidate).width>960){blocks.push({line,size,bold,color});line=w;}else line=candidate;}blocks.push({line,size,bold,color});}};add('CKR COLCHÕES',54,true);add('PROPOSTA '+qNum(q)+' · REV. '+q154Version(q),28,true);add('Para '+(q.client||'você'),40,true);add('Válida até '+qUntil(q).toLocaleDateString('pt-BR'),28);for(const o of q154Conditions(q)){add(o.title,42,true);for(const it of o.items){const url=q154ItemPhoto(it);if(url){const im=await new Promise(ok=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>ok(null);i.src=url;});if(im)blocks.push({image:im,h:220});}add(it.quantity+' × '+it.name,35,true);add(q154Availability(it)+' · '+q154ItemLabel(it),29,false,it.gift154?'#245d45':'#193652');if(it.details154)add(it.details154,28);}o.lines.forEach(x=>add(x,30));}if(q151Options(q).length>1)add(q1542ChoiceText,25);q154Footer(q).forEach(x=>add(x,26));const h=120+blocks.reduce((s,x)=>s+(x.h||x.size*1.45),0);if(h>15000){toast('Proposta extensa: use PDF para garantir leitura.',true);return;}cv.height=Math.ceil(h);ctx.fillStyle='#fff';ctx.fillRect(0,0,1080,cv.height);ctx.fillStyle='#193652';ctx.fillRect(0,0,1080,20);let y=65;for(const b of blocks){if(b.image){const k=Math.min(960/b.image.width,210/b.image.height);ctx.drawImage(b.image,60,y,b.image.width*k,b.image.height*k);y+=b.h;}else{ctx.fillStyle=b.color;ctx.font=`${b.bold?'bold ':''}${b.size}px Arial`;ctx.textBaseline='top';ctx.fillText(b.line,60,y,960);y+=b.size*1.45;}}cv.toBlob(blob=>{if(!blob){toast('Não foi possível gerar a imagem.',true);return;}const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=`proposta-${qNum(q)}-r${q154Version(q)}.png`;a.click();setTimeout(()=>URL.revokeObjectURL(u),10000);},'image/png');}catch(e){toast('Falha ao gerar imagem: '+e.message,true);}}
function q154History(q){const rows=[...(q.revisions154||[]),q];q151Choose(q,'Histórico de revisões',`<label class="field">Revisão<select id="q154Hist">${rows.map((x,i)=>`<option value="${i}">Rev. ${q154Version(x)} · ${esc(q154Date(x))} · ${esc(money(x.total))}</option>`).join('')}</select></label>`,()=>{q154Preview(rows[Number($('q154Hist').value)]);return true;});}
function q154Stage(q){if(q.status!=='aberto')return;const stages={emitido:'Emitido',enviado:'Enviado (confirmação manual)',negociacao:'Em negociação',aprovado:'Aprovado pelo cliente'};q151Choose(q,'Etapa da proposta',`<label class="field">Etapa<select id="q154Stage">${Object.entries(stages).map(([k,v])=>`<option value="${k}" ${q.stage154===k?'selected':''}>${v}</option>`).join('')}</select></label>`,()=>{const old=q.stage154;const oldLog=q.stageLog154||[];q.stage154=$('q154Stage').value;q.stageLog154=[...oldLog,{from:old||'emitido',to:q.stage154,at:new Date().toISOString(),by:currentUserName()}];if(!saveData()){q.stage154=old;q.stageLog154=oldLog;return false;}return true;});}
function q154LoadOrder(c,client,cid,q){if(!q||q.status!=='aberto'||qExpired(q)){toast('Emita e selecione uma proposta vigente para converter em encomenda.',true);return false;}if(editingSale||window.ckrEncomendaOn?.()||window.ckrEncomendaEntregaId?.()){toast('Conclua a operação atual antes de converter.',true);return false;}if(c.delivery>0){toast('Para encomenda, revise a entrega cobrada separadamente antes da conversão.',true);return false;}if(!q154QuotePlan(c)){toast('Confira disponibilidade e custo estimado na proposta.',true);return false;}if(saleCart.length&&!confirm('Substituir o carrinho atual?'))return false;if(!confirm('Abrir encomenda com códigos exatos? Informe apenas pagamentos efetivamente recebidos; confirme custos com a fábrica.'))return false;const lines=[];for(const it of c.items){const g=commercialFind(it.groupKey,availableStock);if(!g)return false;const activeMembers=g.members.filter(p=>window.ckr159Catalog?.active(data,p)!==false);let p=activeMembers[0];if(!p)return false;if(activeMembers.length>1){const a=prompt('Selecione o código exato de '+it.name+'\n'+activeMembers.map((p,i)=>`${i+1}: ${p.code||p.id} · ${p.name} · livre ${availableStock(p)}`).join('\n'),'1');if(a===null||!activeMembers[Number(a)-1])return false;p=activeMembers[Number(a)-1];}lines.push({productId:p.id,name:p.name,quantity:it.quantity,price:it.price,gift154:!!it.gift154,cost:it.supply154==='order'?Number(it.estimate154):Number(p.cost||0)});}const sub=r2(lines.reduce((a,x)=>a+x.price*x.quantity,0));if(!(c.merch>0)||c.merch>sub+.009)return false;saleCart=lines;$('vendaEncomenda').checked=true;$('vendaEncomenda').dispatchEvent(new Event('change'));setSaleDateToday();setSaleCustomer(client||'',cid||'');$('vendaObs').value=q.note||'';$('vendaDescontoReais').value=qFmt(r2(sub-c.merch));$('vendaDescontoPercentual').value='0';$('linhasPagamento').innerHTML='';direct155=null;pendingQuote={id:q.id,target:'encomenda',condition:JSON.parse(JSON.stringify(c)),lines:JSON.parse(JSON.stringify(lines))};goTo('venda');renderCart();updateSalePreview();window.ckrUIReveal?.('formVenda');toast('Encomenda preparada. Confira códigos, custos e pagamentos recebidos.');return true;}
window.ckr154OrderPending=()=>pendingQuote?.target==='encomenda';
window.ckr154OrderInfo=(cart,total,client,cid)=>{if(!window.ckr154OrderPending())return null;const q=quotes().find(x=>x.id===pendingQuote.id),p=pendingQuote,c=p.condition;if(!q||q.status!=='aberto'||qExpired(q)||q.client!==client||(q.customerId||'')!==(cid||'')||Math.abs(total-c.merch)>.009||cart.length!==p.lines.length||cart.some((x,i)=>['productId','quantity','price','gift154'].some(k=>x[k]!==p.lines[i][k]))){toast('Encomenda divergente da proposta. Revise ou desvincule antes de salvar.',true);return false;}return {quoteId:q.id,revision:q154Version(q),condition:JSON.parse(JSON.stringify(c))};};
window.ckr154OrderCostCheck=(items,info)=>{if(!info)return true;const c=info.condition,m=todayISO().slice(0,7),policy=window.ckrPoliticaMensal?.(m),tax=Number(policy?.tax??window.ckrAliquotaPrecos?.(m)),goal=Number(policy?.base)*(1+Number(policy?.growth)/100),ideal=Number(policy?.fixed)/goal+Number(policy?.profit)/100,fees=(c.payments||[]).reduce((a,x)=>a+enrichPayment(x).fee,0),cost=items.reduce((a,x)=>a+x.quantity*x.cost,0),margin=(c.total*(1-tax/100)-fees-cost-(window.ckr155?.variableCost(c.total,c.delivery,c.logistics157)||0))/c.total;if(!Number.isFinite(margin)||!Number.isFinite(ideal)||margin<0){toast('Custo confirmado: margem negativa ou política indisponível. Revise a proposta.',true);return false;}return window.ckr155?window.ckr155.approve(c,margin,Number(policy?.fixed)/goal,ideal):margin>=ideal||confirm('Custo confirmado: margem abaixo da meta. Confirmar exceção?');};
window.ckr154OrderSaved=(order,info)=>{if(!info)return;const q=quotes().find(x=>x.id===info.quoteId);if(!q)return;order.quote154=info;q.status='encomendado';q.order154=order.id;q.stage154='aprovado';pendingQuote=null;};
window.ckr154OrderDelivered=(o,saleId)=>{const q=quotes().find(x=>x.id===o?.quote154?.quoteId&&x.order154===o.id);if(q){q.status='vendido';q.saleId=saleId;q.soldAt=new Date().toISOString();q.chosenCondition=o.quote154.condition;q.actualSaleTotal=o.total;}};
window.ckr154OrderCanceled=o=>{const q=quotes().find(x=>x.id===o?.quote154?.quoteId&&x.order154===o.id);if(q){q.status='cancelado';q.lossReason='Encomenda cancelada';q.canceledAt=new Date().toISOString();}};
window.ckr154OrderReopened=o=>{const q=quotes().find(x=>x.id===o?.quote154?.quoteId&&x.order154===o.id);if(q){q.status='encomendado';q.lossReason='';q.canceledAt='';}};
window.ckr154QuoteTest={text:q154Text,conditions:q154Conditions,quotePlan:q154QuotePlan,preview:q154Preview,pdf:q154Pdf,buildPdf:q158BuildPdf,image:q154Image};

// ---- painel: relatório mensal + lista ----
if(!$('orcMes').value)$('orcMes').value=qMonth(new Date());
function renderQuotes(){
 const open=quotes().filter(q=>q.status==='aberto'&&!qExpired(q)).length;$('menuOrcamentos').textContent=open;
 if(document.activeElement!==$('orcValidade'))$('orcValidade').value=qDays();
 const mes=$('orcMes').value,list=quotes().filter(q=>!mes||qMonth(q.date)===mes).sort((a,b)=>b.number-a.number);
 const c=s=>list.filter(q=>q.status===s),sum=a=>r2(a.reduce((t,q)=>t+q.total,0)),sold=c('vendido'),done=list.length-c('aberto').length;
 const conv=list.length?(q151Metrics(list).sold.length/list.length*100).toLocaleString('pt-BR',{maximumFractionDigits:1})+'%':'—';
 const row=(l,v)=>`<div class="sale-total"><span>${l}</span><strong>${v}</strong></div>`;
 $('orcResumo').hidden=true;$('orcResumo').innerHTML=row('Orçamentos feitos',list.length)+row('Vendas ativas vinculadas',`${q151Metrics(list).sold.length} (${money(q151Metrics(list).actual)})`)+row('Em aberto válidos',c('aberto').filter(q=>!qExpired(q)).length)+row('Cancelados',c('cancelado').length)+row('Valor orçado (primeira opção)',money(sum(list)))+row('Taxa de conversão (vendidos ÷ feitos)',conv);
 qBanners();q151RenderExtra(list);
 const pill=q=>q.status==='encomendado'?'<span class="pill">Encomenda vinculada</span>':q.status==='vendido'?`<span class="pill ativa">Vendido</span>${q.saleId?`<br><small>Venda ${esc(q.saleId)}</small>`:''}`:q.status==='cancelado'?'<span class="pill cancelada">Não concretizado</span>':qExpired(q)?'<span class="pill aguardando">Expirado</span>':`<span class="pill">${esc(({emitido:'Emitido',enviado:'Enviado',negociacao:'Em negociação',aprovado:'Aprovado'})[q.stage154]||'Aberto')}</span>`;
 const btn=(a,t,i)=>`<button type="button" class="row-action" data-q-act="${a}" data-q-id="${esc(i)}">${t}</button>`;
 $('orcLista').innerHTML=list.map(q=>`<tr${q.status==='cancelado'?' class="row-canceled"':''}><td>${esc(qNum(q))}${qPhotos(q).length?`<img class="q-thumb" src="${qPhotos(q)[0]}" alt="Foto">`:''}</td><td>${esc(new Date(q.date).toLocaleDateString('pt-BR'))}</td><td>${esc(q.client||'—')}</td><td>${esc(window.ckr154.optionRange(q151Options(q),money))}${q.conditions?.length>1?`<br><small>${q.conditions.length} opções · não cumulativas</small>`:''}</td><td class="sale-status">${pill(q)}${q.nextContact?`<br><small>Retorno: ${esc(brDate(q.nextContact))}</small>`:''}${q.lossReason?`<br><small>${esc(q.lossReason)}</small>`:''}</td><td>${btn('preview154','Prévia',q.id)}${btn('image154','Imagem',q.id)}${btn('history154','Revisões',q.id)}${q.status==='aberto'?btn('stage154','Etapa',q.id):''}${btn('pdf','PDF',q.id)}${btn('sharepdf','Compartilhar PDF',q.id)}${btn('cup','Cupom 80 mm',q.id)}${btn('wa','WhatsApp',q.id)}${q.status==='aberto'?(qExpired(q)?btn('revalidar','Revalidar',q.id):btn('venda','Converter em venda',q.id))+btn('follow','Próximo contato',q.id)+btn('cancel','Não concretizado',q.id):''}${q.status==='cancelado'?btn('reabrir','Reabrir',q.id):''}</td></tr>`).join('')||'<tr><td colspan="6" class="cart-empty">Nenhum orçamento neste período.</td></tr>';
}
window.renderQuotes=renderQuotes;window.ckrQuote151Test={plan:q151Plan,check:q151Check,options:q151Options,metrics:q151Metrics,load:q151LoadSale};
$('orcMes').addEventListener('input',renderQuotes);
$('orcValidade').addEventListener('change',()=>{data.settings=data.settings||{};data.settings.quoteDays=Math.max(1,Math.min(365,Math.round(Number($('orcValidade').value))||7));saveData();});
$('orcLista').addEventListener('click',e=>{
 const b=e.target.closest('[data-q-act]');if(!b)return;
 const q=quotes().find(x=>x.id===b.dataset.qId);if(!q)return;
 switch(b.dataset.qAct){
  case 'preview154':q154Preview(q);break;case 'image154':q154Image(q);break;case 'history154':q154History(q);break;case 'stage154':q154Stage(q);break;case 'pdf':q154Pdf(q);break;case 'sharepdf':q154Pdf(q,true);break;case 'cup':q154Coupon(q);break;case 'wa':q154Whats(q);break;
  case 'venda':qToSale(q);break;
  case 'follow':q151Choose(q,'Agendar próximo contato',`<label class="field">Data<input id="q151FollowDate" type="date" value="${esc(q.nextContact||todayISO())}"></label><label class="field">Observação interna<input id="q151FollowNote" maxlength="200" value="${esc(q.followNote||'')}"></label>`,()=>{q.nextContact=$('q151FollowDate').value;q.followNote=$('q151FollowNote').value.trim();return saveData();});break;
  case 'cancel':q151Choose(q,'Encerrar negociação',`<label class="field">Motivo<select id="q151Loss" required><option value="">Selecione o motivo</option>${q151Reasons.map(x=>`<option>${esc(x)}</option>`).join('')}</select></label><label class="field">Observação interna<textarea id="q151LossNote" maxlength="300"></textarea></label>`,()=>{if(!$('q151Loss').value)return false;q.status='cancelado';q.canceledAt=new Date().toISOString();q.lossReason=$('q151Loss').value;q.lossNote=$('q151LossNote').value.trim();if(pendingQuote?.id===q.id)pendingQuote=null;return saveData();});break;
  case 'revalidar':case 'reabrir':{if(q.order154){toast('Proposta vinculada a encomenda: regularize no módulo Encomendas.',true);break;}const opts=q151Options(q);if(opts.some(c=>!q154QuotePlan(c))){toast('Estoque insuficiente. Gere novo orçamento quando houver disponibilidade.',true);break;}if(opts.some(c=>c.items?.some(x=>x.supply154==='order')||q151Check(c).warning)&&!confirm('Uma condição está abaixo da margem ideal ou precisa de conferência. Revise na PPD. Deseja continuar?'))break;if(!confirm('Revalidar preços e condições por '+qDays()+' dias? Confira a PPD e o custo atual antes de confirmar.'))break;const {revisions154,...snapshot}=q;q.revisions154=[...(revisions154||[]),JSON.parse(JSON.stringify(snapshot))];q.revision154=(q.revision154||1)+1;q.status='aberto';q.stage154='emitido';q.revalidatedAt=new Date().toISOString();q.validDays=qDays();q.canceledAt='';q.lossHistory=[...(q.lossHistory||[]),...(q.lossReason?[{reason:q.lossReason,note:q.lossNote}]:[])];q.lossReason='';q.lossNote='';saveData();break;}

 }
});

// ================= integração =================
const baseRender=window.renderAll;
window.renderAll=function(){baseRender();renderLegacyCash();try{stripPaint('venda');}catch(_){}renderQuotes();xmlHist();ctPreview();renderProm();renderFactory();renderPedidos();pedSync();if(!taxasDirty)loadTaxasForm();};
renderLegacyCash();xmlHist();ctPreview();renderProm();renderFactory();loadTaxasForm();pedReset();renderPedidos();renderQuotes();const q151Go=window.goTo;window.goTo=function(name){q151Go.apply(this,arguments);if(name==='orcamentos'||name==='dashboard')renderQuotes();};
})();

// ================= PRODUTOS: PDF da lista "Só com estoque" =================
(function(){
 const $=x=>document.getElementById(x);
 const chk=$('filtroEstoquePositivo');
 let btn=$('prodPdfBtn');
 if(!btn){btn=document.createElement('button');btn.type='button';btn.id='prodPdfBtn';btn.className='button button-light';btn.textContent='Imprimir PDF';btn.hidden=true;chk.closest('label').insertAdjacentElement('afterend',btn);}   // cria o botão mesmo se o index.html for o antigo
 const sync=()=>{btn.hidden=!chk.checked;};
 chk.addEventListener('change',sync);sync();
 btn.addEventListener('click',()=>{
  if(!window.jspdf||!window.jspdf.jsPDF){toast('A biblioteca de PDF não carregou. Verifique a internet e tente novamente.',true);return;}
  const q=fold($('buscaProduto').value).trim();
  const items=data.products.filter(p=>Number(p.stock)>0&&(!q||fold(p.name+' '+(p.code||'')).includes(q))).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
  if(!items.length){toast('Nenhum produto com estoque para imprimir.',true);return;}
  const {jsPDF}=window.jspdf,doc=new jsPDF({unit:'mm',format:'a4'}),W=210,L=12,R=W-12;
  const xCode=110,xQtd=150,xPrice=R;   // colunas: produto | código | estoque | preço
  let y=0;
  const head=()=>{
   doc.setFont('helvetica','bold');doc.setFontSize(9);doc.setFillColor(235,238,245);doc.rect(L,y-4.5,R-L,7,'F');
   doc.text('PRODUTO',L+1,y);doc.text('CÓDIGO',xCode,y);doc.text('ESTOQUE',xQtd,y,{align:'right'});doc.text('PREÇO DE VENDA',xPrice-1,y,{align:'right'});
   y+=7;doc.setFont('helvetica','normal');
  };
  const top=()=>{
   y=16;doc.setFont('helvetica','bold');doc.setFontSize(15);doc.text('Conceito — Produtos com estoque',L,y);
   y+=6;doc.setFont('helvetica','normal');doc.setFontSize(9);
   doc.text(`Gerado em ${new Date().toLocaleString('pt-BR')} · ${items.length} ${items.length===1?'produto':'produtos'}${q?' · busca: "'+$('buscaProduto').value.trim()+'"':''}`,L,y);
   y+=9;head();
  };
  top();
  doc.setFontSize(9);
  items.forEach((p,i)=>{
   const nm=doc.splitTextToSize(String(p.name||''),xCode-L-4),h=Math.max(1,nm.length)*4.2+1.8;
   if(y+h>284){doc.addPage();top();doc.setFontSize(9);}
   if(i%2===0){doc.setFillColor(248,249,252);doc.rect(L,y-3.8,R-L,h,'F');}
   doc.text(nm,L+1,y);
   doc.text(String(p.code||'—'),xCode,y);
   doc.text(String(Number(p.stock)),xQtd,y,{align:'right'});
   doc.text(money(p.price),xPrice-1,y,{align:'right'});
   y+=h;
  });
  if(y+10>284){doc.addPage();y=16;}
  y+=2;doc.setDrawColor(150);doc.line(L,y-3,R,y-3);doc.setFont('helvetica','bold');
  doc.text('TOTAL DE PEÇAS',L+1,y+1);doc.text(String(items.reduce((s,p)=>s+Number(p.stock||0),0)),xQtd,y+1,{align:'right'});
  const n=doc.getNumberOfPages();doc.setFont('helvetica','normal');doc.setFontSize(8);
  for(let i=1;i<=n;i++){doc.setPage(i);doc.text(`Página ${i} de ${n}`,R,291,{align:'right'});}
  doc.save(`produtos-com-estoque-${localDateKey(new Date())}.pdf`);
  toast('PDF gerado.');
 });
})();
