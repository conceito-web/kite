'use strict';
// Conceito: PDV (caixa), importação de XML de compra e exportação para o contador.
// Usa as funções e dados do app.js (data, money, saveData, recordMovement, getSales...).
(function(){
const $=x=>document.getElementById(x), r2=n=>Math.round(Number(n||0)*100)/100;
const brl=n=>Number(n||0).toFixed(2).replace('.',',');
const byName=(a,b)=>a.name.localeCompare(b.name,'pt-BR');
const sessions=()=>data.cashSessions||(data.cashSessions=[]);
const imports=()=>data.xmlImports||(data.xmlImports=[]);
const openSession=()=>sessions().find(s=>!s.closedAt);
let cart=[],pays=[],xmlNotes=[];
// Somente sugestão para a forma de pagamento do serviço em cadastro.
window.ckrPdvServicePayments=()=>pays.length?pays.map(p=>({...p})):( $('pdvPagMetodo').value?[readPayExtra($('pdvPagExtra'),$('pdvPagMetodo').value,parseMoneyInput($('pdvPagValor').value))]:[] );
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
 const list=itemPhotos(p==='pdv'?cart:saleCart);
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
function totals(){
 const sub=r2(cart.reduce((a,i)=>a+i.quantity*i.price,0));
 const dc=Math.min(sub,Math.max(0,parseMoneyInput($('pdvDescReais').value)));
 const dp=Math.min(100,Math.max(0,parsePercentInput($('pdvDescPct').value)));
 const total=r2((sub-dc)*(1-dp/100)),paid=r2(pays.reduce((a,p)=>a+p.amount,0));
 return {sub,dc,dp,total,paid,rest:r2(total-paid),change:r2(paid-total)};
}
function render(){
 const s=openSession();
 try{stripPaint('pdv');}catch(_){}
 $('pdvFechado').hidden=!!s;$('pdvAberto').hidden=!s;
 if(!s){
  $('pdvHistCaixa').innerHTML=sessions().filter(x=>x.closedAt).slice(-6).reverse().map(x=>`<tr><td>${esc(dateText(x.openedAt))}</td><td>${esc(x.openedBy||'—')}</td><td>${sessionStats(x).count} · ${money(sessionStats(x).total)}</td><td>${money(x.expected)}</td><td>${money(x.counted)}</td><td>${money(x.counted-x.expected)}</td></tr>`).join('')||'<tr><td colspan="6" class="cart-empty">Nenhum fechamento ainda.</td></tr>';
  return;
 }
 $('pdvCaixaInfo').textContent=`Caixa aberto por ${s.openedBy||'—'} em ${dateText(s.openedAt)} · troco inicial ${money(s.opening)}`;
 $('pdvLinhas').innerHTML=cart.length?cart.map((it,i)=>`<tr><td>${esc(it.name)}</td><td><span class="pdv-qty"><button type="button" data-q="${i}" data-d="-1" aria-label="Diminuir">−</button>${it.quantity}<button type="button" data-q="${i}" data-d="1" aria-label="Aumentar">+</button></span></td><td><button type="button" class="sale-price-edit" data-pdv-price="${i}" title="Editar valor unitário">${money(it.price)} · Editar</button></td><td>${money(it.quantity*it.price)}</td><td><button type="button" class="cart-remove" data-x="${i}" aria-label="Remover ${esc(it.name)}">×</button></td></tr>`).join(''):'<tr><td colspan="5" class="cart-empty">Bipe ou busque um produto para começar.</td></tr>';
 const t=totals();
 $('pdvSub').textContent=money(t.sub);$('pdvTotal').textContent=money(t.total);
 try{showProfitPct('pdvLucroPct',saleProfitPct(cart.map(i=>({productId:i.productId,quantity:i.quantity,price:i.price})),t.total,pays));}catch(_){}
 $('pdvChips').innerHTML=pays.map((p,i)=>`<span class="pdv-chip">${esc(p.method)}${p.installments>1?' '+p.installments+'x':''}${p.responsible==='fabrica'?' (fábrica)':''} ${money(p.amount)}<button type="button" data-px="${i}" aria-label="Remover pagamento">×</button></span>`).join('');
 $('pdvRestoLabel').textContent=t.change>0.009?'Troco':'Falta receber';
 $('pdvResto').textContent=money(t.change>0.009?t.change:Math.max(0,t.rest));
 try{const bx=$('pdvTrocoBox');if(bx){const on=t.change>0.009;bx.hidden=!on;if(on)trocoNota(t.change);}}catch(_){}
}
const TROCO_NOME={dinheiro:'Dinheiro CAIXA',nubank:'Caixa NUBANK',blu:'Caixa BLU'};
function trocoNota(change){
 const k=$('pdvTrocoConta').value,L=typeof window.ckrCaixaLinhas==='function'?window.ckrCaixaLinhas():null,sd=L?Number(L.saldos[k]):NaN;
 $('pdvTrocoNota').textContent=k==='dinheiro'?'O troco sai da gaveta (Dinheiro CAIXA).':`Ao finalizar, ${money(change)} serão descontados de ${TROCO_NOME[k]}${Number.isFinite(sd)?' (saldo atual '+money(sd)+')':''} e o valor recebido a mais fica na conta onde o pagamento entrou.`;
}
function clearPdvDiscount(){$('pdvDescReais').value='';$('pdvDescPct').value='';}
function add(p,q=1){
 if(!p||q<1)return;
 const have=cart.filter(x=>x.productId===p.id).reduce((n,x)=>n+x.quantity,0);
 if(have+q>freeStock(p)){toast(`Estoque insuficiente para ${p.name}. Disponível: ${freeStock(p)}.`,true);return;}
 clearPdvDiscount();const it=cart.find(x=>x.productId===p.id);
 if(it)it.quantity+=q;else cart.push({productId:p.id,name:p.name,quantity:q,price:r2(p.price),cost:Number(p.cost||0)});
 render();
}
// Busca do PDV: ignora acentos/maiúsculas; várias palavras valem em qualquer ordem.
// Com o quadrinho "Mostrar só produtos com estoque" marcado, produtos com estoque zerado não aparecem.
const search=q=>{const w=fold(q).split(/\s+/).filter(Boolean),so=$('pdvSoEstoque')&&$('pdvSoEstoque').checked;return w.length?data.products.filter(p=>(!so||freeStock(p)>0)&&w.every(x=>fold(p.name+' '+(p.code||'')).includes(x))).sort(byName).slice(0,8):[];};
const parseQuery=()=>{const m=$('pdvBusca').value.match(/^\s*(?:(\d+)\s*\*\s*)?(.*?)\s*$/);return {q:Math.max(1,Number(m[1]||1)),text:m[2]};};
function showSug(){
 const l=search(parseQuery().text),box=$('pdvSug');
 box.hidden=!l.length;
 box.innerHTML=l.map(p=>`<button type="button" data-p="${esc(p.id)}"${freeStock(p)<1?' disabled':''}><span>${esc(p.name)}${p.code?' · '+esc(p.code):''}</span><b>${money(p.price)} · livre ${freeStock(p)}</b></button>`).join('');
}
function finish(){
 const s=openSession();
 if(!s){toast('Abra o caixa primeiro.',true);return;}
 if(!cart.length){toast('O carrinho está vazio.',true);return;}
 if(!$('pdvCliente').value.trim()){toast('Informe o cliente para finalizar a venda.',true);$('pdvCliente').focus();return;}
 const t=totals();
 for(const it of cart){const p=productById(it.productId);if(!p||it.quantity>freeStock(p)){toast(`Estoque insuficiente ou produto removido: ${it.name}.`,true);return;}}
 if(t.rest>0.009){toast(`Falta receber ${money(t.rest)}.`,true);return;}
 const change=t.change>0.009?t.change:0;
 const pay=pays.map(p=>({...p}));
 let trocoInfo=null;
 if(change){
  const src=($('pdvTrocoConta')&&$('pdvTrocoConta').value)||'dinheiro',pixA=typeof window.ckrPixConta==='function'?window.ckrPixConta():'nubank';
  const accOf=p=>p.method==='Dinheiro'?'dinheiro':p.method==='Pix'?pixA:'';
  const cands=pay.filter(p=>accOf(p)&&p.amount>=change-0.009);
  const cp=[...cands].reverse().find(p=>accOf(p)===src)||cands[cands.length-1];
  if(!cp){toast('O valor a mais precisa estar em um pagamento em dinheiro ou Pix para gerar troco.',true);return;}
  const to=accOf(cp);
  if(src!==to){
   const L=typeof window.ckrCaixaLinhas==='function'?window.ckrCaixaLinhas():null,sd=L?Number(L.saldos[src]):NaN;
   if(Number.isFinite(sd)&&sd<change-0.009&&!confirm(`${TROCO_NOME[src]} tem só ${money(sd)}. Pagar troco de ${money(change)} mesmo assim? A conta ficará negativa.`))return;
   trocoInfo={from:src,to};
  }
  cp.amount=r2(cp.amount-change);
 }
 const payments=pay.filter(p=>p.amount>0.009);
 const client=$('pdvCliente').value.trim(),saleId=Date.now().toString(36).toUpperCase(),date=saleDateISO('pdvData'),customer=findCustomerForSale(client,''),discount=r2(t.sub-t.total);
 if(payments.length){const perr=validatePayments(payments,client);if(perr){toast(perr,true);return;}}
 let alloc=0;
 const plan=planFifo(cart);
 const items=cart.map((it,i)=>{let lt;if(i===cart.length-1)lt=r2(t.total-alloc);else{lt=t.sub?r2(r2(it.quantity*it.price)*(t.total/t.sub)):0;alloc+=lt;}return {...it,cost:plan[i].unitCost,lineTotal:lt};});
 const fin=calcSaleFinance(items.map(it=>({lineTotal:it.lineTotal,quantity:it.quantity,unitCost:it.cost})),t.total,payments),payDet=payments.map(payLabel).join(' | ');
 const prefix=[client?`Cliente: ${client}`:'',`Venda ${saleId}`,'PDV',`Subtotal: ${money(t.sub)}`,discount?`Desconto total: ${money(discount)}`:'',`Pagamentos: ${payDet}`,change?`Troco: ${money(change)}${trocoInfo?' (sai de '+TROCO_NOME[trocoInfo.from]+')':''}`:''].filter(Boolean).join(' · ');
 cart.forEach((it,i)=>{
  const p=productById(it.productId),costTotal=plan[i].costTotal;
  stockOut(p,it.quantity,plan[i].allocs);
  recordMovement('venda',p,it.quantity,items[i].lineTotal,`${prefix} · Item ${i+1}/${cart.length}`,{client,clientCpf:customer?customer.cpf||'':'',customerId:customer?customer.id:'',note:'',taxNoteId:(window.ckrTaxNoteAtual?window.ckrTaxNoteAtual('pdv'):''),payments:fin.payments,subtotal:t.sub,discountCash:t.dc,discountPercent:t.dp,unitPrice:it.price,unitCost:items[i].cost,fifo:plan[i].allocs,costTotal,profit:fin.items[i].profit,fee:fin.items[i].fee,factoryCredit:fin.items[i].factoryCredit,saleId,date,cashSessionId:s.id,source:'pdv',cashReceived:t.paid,change,changeFrom:trocoInfo?trocoInfo.from:'',changeTo:trocoInfo?trocoInfo.to:''});
 });
 const rec={id:saleId,date,client,note:'',items,subtotal:t.sub,discount,total:t.total,payments:fin.payments,paid:t.paid,change};
 receivables().push(...buildReceivables(saleId,client,customer,fin.payments,date));markQuoteSold(saleId,'pdv');
 cart=[];pays=[];['pdvCliente','pdvDescReais','pdvDescPct','pdvPagValor','pdvBusca'].forEach(k=>$(k).value='');setSaleDateToday();$('pdvPagMetodo').value='';pdvSync();
 if(trocoInfo&&typeof window.ckrRegistrarTroco==='function')window.ckrRegistrarTroco({saleId,client,date,amount:change,from:trocoInfo.from,to:trocoInfo.to});
 if($('pdvTrocoConta'))$('pdvTrocoConta').value='dinheiro';
 if(saveData()){
  lastReceipt=rec;
  $('pdvPos').hidden=false;
  $('pdvPosTexto').textContent=`Venda ${saleId} registrada${change?` · troco ${money(change)}${trocoInfo?' pago por '+TROCO_NOME[trocoInfo.from]:''}`:''}.`;
  toast('Venda registrada e estoque atualizado.');
 }
 render();$('pdvBusca').focus();
}
function printCoupon(r){
 const rows=r.items.map(i=>`<tr><td colspan="2">${esc(i.name)}</td></tr><tr><td>${i.quantity} x ${money(i.price)}</td><td class="r">${money(i.lineTotal)}</td></tr>`).join('');
 const pay=(r.payments||[]).map(p=>`<tr><td>${esc(p.method)}${p.installments>1?' '+p.installments+'x':''}</td><td class="r">${money(p.amount)}</td></tr>`+(p.method===PM.PROM?promissorySchedule(p).map(x=>`<tr><td>&nbsp;${x.n}/${x.of} venc. ${brDate(x.dueDate)}</td><td class="r">${money(x.amount)}</td></tr>`).join(''):'')).join('');
 const html=`<!doctype html><meta charset="utf-8"><style>@page{size:80mm auto;margin:3mm}body{font:12px/1.4 monospace;width:74mm;margin:0}h1{font-size:15px;text-align:center;margin:0}.c{text-align:center}.r{text-align:right}table{width:100%;border-collapse:collapse}hr{border:0;border-top:1px dashed #000}</style><h1>CONCEITO</h1><p class="c">CUPOM NÃO FISCAL<br>${esc(new Date(r.date).toLocaleString('pt-BR'))}<br>Venda ${esc(r.id)}${r.client?'<br>Cliente: '+esc(r.client):''}</p><hr><table>${rows}</table><hr><table>${r.discount>0?`<tr><td>Subtotal</td><td class="r">${money(r.subtotal)}</td></tr><tr><td>Desconto</td><td class="r">- ${money(r.discount)}</td></tr>`:''}<tr><td><b>TOTAL</b></td><td class="r"><b>${money(r.total)}</b></td></tr>${pay}${r.change>0?`<tr><td>Troco</td><td class="r">${money(r.change)}</td></tr>`:''}</table><hr><p class="c">Garantia de 3 meses (90 dias).<br>Obrigado pela preferência!</p>`;
 const f=document.createElement('iframe');
 f.style.cssText='position:fixed;right:0;bottom:0;width:0;height:0;border:0';
 document.body.appendChild(f);
 f.contentDocument.open();f.contentDocument.write(html);f.contentDocument.close();
 setTimeout(()=>{f.contentWindow.focus();f.contentWindow.print();setTimeout(()=>f.remove(),1500);},250);
}
function cashOp(type){
 const s=openSession();if(!s)return;
 const raw=prompt(type==='sangria'?'Sangria (retirada de dinheiro) em R$ — digite 1050 para R$ 10,50:':'Suprimento (entrada de dinheiro) em R$ — digite 1050 para R$ 10,50:','');
 if(raw===null)return;
 const v=parseMoneyInput(raw);if(v<=0){toast('Informe um valor maior que zero.',true);return;}
 const note=prompt('Motivo (opcional):','')||'';
 (s.ops=s.ops||[]).push({type,amount:v,note,date:new Date().toISOString(),by:currentUserName()});
 if(saveData())toast(`${type==='sangria'?'Sangria':'Suprimento'} de ${money(v)} registrado.`);
}
function closeCash(){
 const s=openSession();if(!s)return;
 if(cart.length&&!confirm('Há itens no carrinho. Eles serão descartados. Fechar o caixa mesmo assim?'))return;
 const st=sessionStats(s);
 const raw=prompt(`Fechamento do caixa\nVendas: ${st.count} · ${money(st.total)}\nDinheiro esperado na gaveta: ${money(st.expected)}\n\nDigite o dinheiro contado (R$):`,'');
 if(raw===null)return;
 if(!raw.trim()){toast('Informe o valor contado (pode ser 0).',true);return;}
 const counted=parseMoneyInput(raw);
 Object.assign(s,{closedAt:new Date().toISOString(),closedBy:currentUserName(),counted,expected:st.expected});
 cart=[];pays=[];
 if(saveData())alert(`Caixa fechado.\n\n${Object.entries(st.by).map(([k,v])=>`${k}: ${money(v)}`).join('\n')||'Sem vendas.'}\n\nEsperado em dinheiro: ${money(st.expected)}\nContado: ${money(counted)}\nDiferença: ${money(counted-st.expected)}`);
}
['pdvAbertura','pdvDescReais','pdvPagValor'].forEach(k=>bindMoneyMask($(k)));
bindPercentInput($('pdvDescPct'));
['pdvDescReais','pdvDescPct'].forEach(k=>{$(k).addEventListener('input',render);$(k).addEventListener('money-mask-updated',render);});
$('pdvAbrir').addEventListener('click',()=>{sessions().push({id:id(),openedAt:new Date().toISOString(),openedBy:currentUserName(),opening:parseMoneyInput($('pdvAbertura').value),ops:[]});if(saveData()){$('pdvPos').hidden=true;toast('Caixa aberto.');setTimeout(()=>$('pdvBusca').focus(),50);}});
$('pdvSangria').addEventListener('click',()=>cashOp('sangria'));
$('pdvSuprimento').addEventListener('click',()=>cashOp('suprimento'));
$('pdvFechar').addEventListener('click',closeCash);
$('pdvFinalizar').addEventListener('click',finish);
$('pdvTrocoConta').addEventListener('change',render);
$('pdvImprimir').addEventListener('click',()=>{if(lastReceipt)printCoupon(lastReceipt);});
$('pdvPdf').addEventListener('click',()=>{if(lastReceipt)createReceiptPdf(lastReceipt);});
$('pdvCliente').addEventListener('input',()=>{clearPdvDiscount();render();});
$('pdvBusca').addEventListener('input',()=>{$('pdvPos').hidden=true;showSug();});
$('pdvSoEstoque').addEventListener('change',showSug);
$('pdvBusca').addEventListener('keydown',e=>{
 if(e.key==='Escape'){$('pdvBusca').value='';$('pdvSug').hidden=true;return;}
 if(e.key!=='Enter')return;
 e.preventDefault();
 const {q,text}=parseQuery();if(!text)return;
 const exact=data.products.find(p=>p.code&&fold(p.code)===fold(text)),l=search(text),p=exact||(l.length===1?l[0]:null);
 if(!p){toast(l.length?'Escolha o produto na lista.':'Produto não encontrado.',true);return;}
 add(p,q);$('pdvBusca').value='';$('pdvSug').hidden=true;
});
$('pdvSug').addEventListener('click',e=>{const b=e.target.closest('[data-p]');if(!b)return;add(productById(b.dataset.p),parseQuery().q);$('pdvBusca').value='';$('pdvSug').hidden=true;$('pdvBusca').focus();});
$('pdvLinhas').addEventListener('click',e=>{
 const edit=e.target.closest('[data-pdv-price]');if(edit){const it=cart[Number(edit.dataset.pdvPrice)];if(!it)return;const v=askSaleUnitPrice(it);if(v!==null){it.price=v;render();}return;}
 const q=e.target.closest('[data-q]'),x=e.target.closest('[data-x]');
 if(q){const it=cart[+q.dataset.q],n=it.quantity+Number(q.dataset.d),p=productById(it.productId);if(n<1){cart.splice(+q.dataset.q,1);clearPdvDiscount();}else if(!p||n>freeStock(p)){toast('Estoque insuficiente.',true);return;}else it.quantity=n;render();}
 else if(x){cart.splice(+x.dataset.x,1);clearPdvDiscount();render();}
});
$('pdvChips').addEventListener('click',e=>{const b=e.target.closest('[data-px]');if(b){pays.splice(+b.dataset.px,1);render();}});
function pdvSync(){const t=totals();syncPayExtra($('pdvPagExtra'),$('pdvPagMetodo').value,r2(parseMoneyInput($('pdvPagValor').value)||Math.max(0,t.rest)));}
$('pdvPagExtra').innerHTML=payExtraHtml();
['pagamentoBandeira','pagamentoResponsavel','pagamentoVencimento','pagamentoExtendido'].forEach(c=>$('pdvPagExtra').querySelector('.'+c).addEventListener('change',pdvSync));
$('pdvPagExtra').querySelector('.pagamentoParcelas').addEventListener('input',pdvSync);
$('pdvPagValor').addEventListener('input',pdvSync);$('pdvPagValor').addEventListener('money-mask-updated',pdvSync);
$('pdvPagMetodo').addEventListener('change',()=>{const t=totals();$('pdvPagValor').value=t.rest>0?t.rest.toLocaleString('pt-BR',{minimumFractionDigits:2}):'';pdvSync();});
$('pdvPagAdd').addEventListener('click',()=>{
 const method=$('pdvPagMetodo').value,t=totals(),amount=parseMoneyInput($('pdvPagValor').value)||Math.max(0,t.rest);
 if(!method){toast('Escolha a forma de pagamento.',true);return;}
 if(amount<=0){toast('Informe o valor pago.',true);return;}
 const px=readPayExtra($('pdvPagExtra'),method,r2(amount)),perr=validatePayments([px],$('pdvCliente').value.trim());
 if(perr){toast(perr,true);return;}
 pays.push(px);$('pdvPagValor').value='';$('pdvPagMetodo').value='';$('pdvPagExtra').querySelector('.pagamentoParcelas').value='1';$('pdvPagExtra').querySelector('.pagamentoVencimento').value='';$('pdvPagExtra').querySelector('.pagamentoResponsavel').value='loja';$('pdvPagExtra').querySelector('.pagamentoBandeira').value='vm';$('pdvPagExtra').querySelector('.pagamentoExtendido').checked=true;pdvSync();render();
});
document.addEventListener('keydown',e=>{if(e.key==='F2'&&$('panel-pdv').classList.contains('active')&&!$('pdvAberto').hidden){e.preventDefault();finish();}});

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
 return {key,number:g(ide,'nNF'),serie:g(ide,'serie'),date:g(ide,'dhEmi')||g(ide,'dEmi'),supplier:g(emit,'xNome')||g(emit,'xFant'),cnpj:g(emit,'CNPJ')||g(emit,'CPF'),total:Number(g(inf,'vNF'))||0,items,rateio};
}
// ---- vínculos lembrados (fornecedor + código/EAN/nome do item da nota -> produto do Conceito) ----
const links=()=>data.productLinks||(data.productLinks={});
const supKey=n=>fold(n.cnpj||n.supplier||'');
const linkKeys=(n,it)=>[it.code&&`${supKey(n)}|c|${fold(it.code)}`,it.ean&&`${supKey(n)}|e|${it.ean}`,it.name&&`${supKey(n)}|n|${fold(it.name)}`].filter(Boolean);
function linkedProduct(n,it){for(const k of linkKeys(n,it)){const l=links()[k],p=l&&productById(l.productId);if(p)return p;}return null;}
function saveLink(n,it,p){const ks=linkKeys(n,it);if(!ks.length)return;const group=id();ks.forEach((k,i)=>{links()[k]={productId:p.id,group,primary:i===0,supplier:n.supplier||'',itemName:it.name||'',itemCode:it.code||it.ean||''};});}
function matchProduct(it){const c=fold(it.code),nm=fold(it.name);return data.products.find(p=>p.code&&(fold(p.code)===c||(it.ean&&fold(p.code)===it.ean)))||data.products.find(p=>fold(p.name)===nm)||null;}
const margin=()=>parsePercentInput($('xmlMargem').value);
bindMoneyMask($('xmlMargem')); // 0,00: os dígitos entram pela direita, como no resto do sistema (sem teto de 100%)
$('xmlMargem').placeholder='0,00';
// só libera "Confirmar entrada no estoque" com a margem preenchida
const margemOk=()=>!!$('xmlMargem').value.trim();
function syncMargem(){const b=$('xmlConfirmar');b.disabled=!margemOk();b.title=margemOk()?'':'Preencha a margem para produtos novos (%) para confirmar.';}
$('xmlMargem').addEventListener('input',syncMargem);$('xmlMargem').addEventListener('money-mask-updated',syncMargem);$('xmlMargem').addEventListener('blur',syncMargem);syncMargem();
// Preço de venda sugerido = (custo unitário + IPI unitário) × (1 + margem). O IPI vem do XML (vIPI do item ÷ quantidade) e pode ser ajustado na linha.
const salePrice=(cost,ipiUn)=>r2((Number(cost||0)+Number(ipiUn||0))*(1+margin()/100));
const rateioOn=()=>$('xmlRateio').checked;
function xmlRow(ni,it,ii){
 const n=xmlNotes[ni],lp=linkedProduct(n,it),p=lp||matchProduct(it),cost=rateioOn()?it.costRateio:it.cost;
 const encIds=(window.ckrEncXmlProducts&&window.ckrEncXmlProducts())||[],optP=q=>`<option value="${esc(q.id)}"${p&&p.id===q.id?' selected':''}>${esc(q.name)}</option>`;
 const opts='<option value="">Cadastrar como novo</option><option value="skip">Ignorar este item</option>'+(encIds.length?`<optgroup label="⧖ Produtos da encomenda">${data.products.filter(q=>encIds.includes(q.id)).sort(byName).map(optP).join('')}</optgroup><optgroup label="Demais produtos">${data.products.filter(q=>!encIds.includes(q.id)).sort(byName).map(optP).join('')}</optgroup>`:data.products.slice().sort(byName).map(optP).join(''));
 return `<tr data-xn="${ni}" data-xi="${ii}"><td>${esc(it.name)}<br><small>${esc(it.code||it.ean)}</small><br><small class="xml-share"></small></td><td>${it.qty} ${esc(it.un)}</td><td><select class="xml-act">${opts}</select>${lp?'<br><small class="xml-linked">✓ vínculo lembrado</small>':''}</td><td><input class="xml-cost" inputmode="numeric" value="${brl(cost)}"></td><td><input class="xml-ipi" inputmode="numeric" value="${brl(it.ipiUn)}"></td><td><input class="xml-price" inputmode="numeric" value="${brl(p?p.price:salePrice(cost,it.ipiUn))}"${p?' disabled':''}></td></tr>`;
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
function xmlRender(){
 $('xmlRevisao').innerHTML=xmlNotes.map((n,ni)=>`<section class="surface list-surface xml-note"><h3>${esc(n.supplier||'Fornecedor')} · NF ${esc(n.number)}/${esc(n.serie)}</h3><p class="subtitle">${esc(n.file)} · emitida em ${n.date?esc(new Date(n.date).toLocaleDateString('pt-BR')):'—'} · total ${money(n.total)}${n.dup?' · <b>já importada, será ignorada</b>':''}</p>${n.dup?'':`<p class="subtitle xml-rateio-note" data-ni="${ni}" hidden></p>`}${n.dup?'':`<div class="table-wrap"><table class="xml-table"><thead><tr><th>ITEM DA NOTA</th><th>QTD.</th><th>ENTRA COMO</th><th>CUSTO UNIT.</th><th>IPI UNIT.</th><th>PREÇO DE VENDA</th></tr></thead><tbody>${n.items.map((it,ii)=>xmlRow(ni,it,ii)).join('')}</tbody></table></div>`}</section>`).join('');
 document.querySelectorAll('.xml-cost,.xml-ipi,.xml-price').forEach(i=>bindMoneyMask(i));
 applyRateio();
 $('xmlAcoes').hidden=!xmlNotes.some(n=>!n.dup);syncMargem();
}
// "Data da nota" mostra a data de emissão da própria nota (lê o texto AAAA-MM-DD, sem deslocar o dia por fuso)
function noteDate(n){const mt=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(n.date||''));return mt?`${mt[3]}/${mt[2]}/${mt[1]}`:'—';}
function xmlHist(){
 $('xmlHist').innerHTML=imports().slice().reverse().map(n=>`<tr><td>${esc(dateText(n.importedAt))}</td><td>${esc(noteDate(n))}</td><td>${esc(n.supplier||'—')}</td><td>${esc(n.number)}/${esc(n.serie)}</td><td>${money(n.total)}</td><td>${n.items}</td></tr>`).join('');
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
$('xmlRevisao').addEventListener('change',e=>{if(e.target.classList.contains('xml-act'))setPrice(e.target.closest('tr'));});
$('xmlRateio').addEventListener('change',applyRateio);
// mudou o IPI da linha: recalcula o preço sugerido (só produto novo; vinculado mantém o preço atual)
['input','money-mask-updated'].forEach(ev=>$('xmlRevisao').addEventListener(ev,e=>{if(e.target.classList.contains('xml-ipi'))setPrice(e.target.closest('tr'));}));
$('xmlMargem').addEventListener('input',()=>document.querySelectorAll('#xmlRevisao tr[data-xn]').forEach(tr=>{if(tr.querySelector('.xml-act').value==='')setPrice(tr);}));
$('xmlArquivos').addEventListener('change',async e=>{
 xmlNotes=[];const keys=new Set(imports().map(n=>n.key)),bad=[];
 for(const f of e.target.files){
  try{const text=await f.text(),n=parseNfe(text);n.file=f.name;n.text=text;n.dup=keys.has(n.key)||xmlNotes.some(x=>x.key===n.key);xmlNotes.push(n);}catch(err){bad.push(f.name);}
 }
 if(bad.length)toast(`Não foi possível ler: ${bad.join(', ')}`,true);
 xmlRender();
});
$('xmlLinks').addEventListener('click',e=>{const b=e.target.closest('[data-link-group]');if(!b)return;if(!confirm('Remover este vínculo? Na próxima nota o sistema volta a sugerir pelo código/nome.'))return;Object.keys(links()).forEach(k=>{if(links()[k].group===b.dataset.linkGroup)delete links()[k];});if(saveData())toast('Vínculo removido.');});
$('xmlCancelar').addEventListener('click',()=>{xmlNotes=[];$('xmlArquivos').value='';xmlRender();});
$('xmlConfirmar').addEventListener('click',async()=>{
 if(!margemOk()){toast('Preencha a margem para produtos novos (%) antes de confirmar a entrada.',true);$('xmlMargem').focus();return;}
 const rows=[...document.querySelectorAll('#xmlRevisao tr[data-xn]')].map(tr=>({tr,n:xmlNotes[+tr.dataset.xn],it:xmlNotes[+tr.dataset.xn].items[+tr.dataset.xi],act:tr.querySelector('.xml-act').value,cost:parseMoneyInput(tr.querySelector('.xml-cost').value),price:parseMoneyInput(tr.querySelector('.xml-price').value)})).filter(x=>x.act!=='skip');
 const bad=rows.find(x=>x.act===''&&(x.price<=0||!x.it.name));
 if(bad){toast(`Informe o preço de venda de "${bad.it.name}".`,true);return;}
 if(!rows.length){toast('Nenhum item para importar.',true);return;}
 if(!confirm(`Dar entrada em ${rows.length} item(ns) no estoque?`))return;
 const upd=$('xmlAtualizaCusto').checked,done=new Set();let novos=0;
 try{for(const n of xmlNotes)if(!n.dup&&rows.some(x=>x.n===n)){await xmlPut(n.key,n.text);}}
 catch(err){toast('Não foi possível guardar os arquivos XML neste navegador.',true);return;}
 rows.forEach(({n,it,act,cost,price})=>{
  let p;
  if(act===''){p={id:id(),name:it.name,code:it.code||it.ean||nextProductCode(),cost,price,stock:0,createdAt:todayISO()};data.products.push(p);novos++;}
  else{p=productById(act);}
  saveLink(n,it,p);
  const lc=stockIn(p,it.qty,cost); // PEPS: novo lote com o custo da nota
  recordMovement('entrada',p,it.qty,r2(lc*it.qty),`NF-e ${n.number}/${n.serie} · ${n.supplier}`,{xmlKey:n.key,supplier:n.supplier,supplierCnpj:n.cnpj,nfNumber:n.number,unitCost:lc});
  done.add(n);
 });
 done.forEach(n=>imports().push({key:n.key,number:n.number,serie:n.serie,supplier:n.supplier,cnpj:n.cnpj,date:n.date,total:n.total,importedAt:new Date().toISOString(),importedBy:currentUserName(),items:rows.filter(x=>x.n===n).length}));
 xmlNotes=[];$('xmlArquivos').value='';
 if(saveData()){xmlRender();toast(`Entrada feita: ${rows.length} item(ns), ${novos} produto(s) novo(s).`);try{window.ckrEncomendaAfterXml&&window.ckrEncomendaAfterXml();}catch(_){}}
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
 const list=data.products.filter(p=>!q||fold(p.name+' '+(p.code||'')).includes(q)).sort(byName);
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
function pedPays(){
 return [...$('pedPagamentos').querySelectorAll('.ped-pag')].map(r=>{
  const method=r.querySelector('.pagForma').value,imm=PED_IMEDIATO.includes(method);
  const sel=r.querySelector('.pagPrazo').value,raw=sel==='custom'?r.querySelector('.pagCustom').value:sel;
  return {row:r,method,imm,terms:imm?[0]:parseTerms(raw),amount:r2(parseMoneyInput(r.querySelector('.pagValor').value))};
 });
}
function pedPagRow(){
 const d=document.createElement('div');d.className='ped-pag';
 d.innerHTML=`<label class="field">Forma de pagamento<select class="pagForma"><option value="">Selecione...</option>${PED_PAY.map(x=>`<option>${esc(x)}</option>`).join('')}</select></label><label class="field">Valor (R$)<input class="pagValor" type="text" inputmode="numeric" autocomplete="off" placeholder="0,00"></label><label class="field pagPrazoBox">Prazo<select class="pagPrazo">${PED_PRAZOS.map(([v,t])=>`<option value="${v}"${v==='30'?' selected':''}>${t}</option>`).join('')}</select></label><label class="field pagCustomBox" hidden>Dias das parcelas<input class="pagCustom" type="text" autocomplete="off" placeholder="Ex.: 30/45/60"></label><button type="button" class="cart-remove pagDel" aria-label="Remover forma de pagamento">×</button>`;
 $('pedPagamentos').appendChild(d);
 const v=d.querySelector('.pagValor');
 v.addEventListener('input',()=>{v.dataset.manual='1';pedSync();});   // registrado ANTES da máscara
 bindMoneyMask(v);
 v.addEventListener('change',pedAutoAdd);
 d.querySelector('.pagForma').addEventListener('change',e=>{
  const rows=[...$('pedPagamentos').querySelectorAll('.ped-pag')];
  // Escolheu Pix na última linha: digita o valor do Pix e abre outra linha para a forma/prazo do que sobrar
  if(e.target.value==='Pix'&&rows[rows.length-1]===d){v.value='';v.dataset.manual='1';pedPagRow();}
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
  p.row.querySelector('.pagPrazoBox').hidden=p.imm;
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
 pays.forEach(p=>{const parts=splitInstallments(p.amount,p.terms.length);p.terms.forEach((t,i)=>{const paid=p.imm||t===0;raw.push({method:p.method,days:t,dueDate:addDaysKey(date,t),amount:parts[i],paid,paidAt:paid?now:''});});});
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
function pedReset(){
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
 const c=pedCollect();if(c.err){toast(c.err,true);return;}
 const o={id:id(),...pedMakeOrder(c),delivered:$('pedEntregue').checked,deliveredAt:$('pedEntregue').checked?c.now:'',receivedDate:$('pedEntregue').checked?c.date:'',by:currentUserName(),createdAt:c.now};
 orders().push(o);
 if(c.credit>0.004)ledger().push({id:id(),date:c.now,amount:c.credit,note:`Pedido de ${brDate(c.date)}${o.note?' · '+o.note:''}`,by:currentUserName(),orderId:o.id});
 if(saveData()){pedReset();toast(`Pedido nº ${o.num} registrado.`);}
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
 $('pedProdutos').innerHTML=data.products.map(p=>`<option value="${esc(p.name)}"></option>`).join('');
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
let pendingQuote=null; // {id,target:'venda'|'pdv'} orçamento carregado no carrinho, aguardando finalizar
const qNum=q=>'Nº '+String(q.number).padStart(4,'0');
const qDays=()=>Math.max(1,Math.round(Number((data.settings||{}).quoteDays))||7);
const qUntil=q=>new Date(new Date(q.date).getTime()+(q.validDays||7)*864e5);
const qExpired=q=>q.status==='aberto'&&qUntil(q).getTime()<Date.now();
const qFmt=v=>v>0?Number(v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}):'';
// Parcelamento do orçamento: valor total dividido em n parcelas (sem acréscimo). A última absorve os centavos.
const qInst=q=>{const n=Math.max(1,Math.min(12,Math.round(Number(q.installments))||1));return n>1&&q.total>0?splitInstallments(q.total,n):[];};
const qInstText=q=>{const p=qInst(q);if(!p.length)return '';const n=p.length,a=p[0],b=p[n-1];return a===b?`${n}x de ${money(a)}`:`${n-1}x de ${money(a)} + 1x de ${money(b)}`;};
const qMonth=d=>{const x=new Date(d);return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0');};


// ---- Foto do produto no orçamento ----
// A foto é reduzida (máx. 700 px, JPEG) para caber no armazenamento do navegador e seguir leve no WhatsApp.
const qPhoto={venda:'',pdv:''};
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
['venda','pdv'].forEach(p=>{
 $(p+'FotoInput').addEventListener('change',e=>{const f=e.target.files&&e.target.files[0];e.target.value='';if(!f)return;photoShrink(f,d=>photoSet(p,d));});
 $(p+'FotoRemover').addEventListener('click',()=>photoSet(p,''));
});
// A foto é do orçamento: ao concluir a venda (carrinho esvaziado) o quadro volta vazio.
$('pdvFinalizar').addEventListener('click',()=>setTimeout(()=>{if(!cart.length)photoSet('pdv','');},300));
$('formVenda').addEventListener('submit',()=>setTimeout(()=>{if(!saleCart.length)photoSet('venda','');},300));

function saveQuote(src,target){
 // src: {client,note,items:[{productId,name,quantity,price,cost}],subtotal,discountCash,discountPercent,total}
 if(!src.items.length){toast('Adicione pelo menos um produto antes de salvar o orçamento.',true);return;}
 let alloc=0;
 const items=src.items.map((it,i)=>{let lt;if(i===src.items.length-1)lt=r2(src.total-alloc);else{lt=src.subtotal?r2(r2(it.quantity*it.price)*(src.total/src.subtotal)):0;alloc+=lt;}return {productId:it.productId,name:it.name,quantity:it.quantity,price:it.price,cost:Number(it.cost||0),lineTotal:lt};});
 const base={client:src.client,note:src.note||'',items,subtotal:src.subtotal,discountCash:src.discountCash,discountPercent:src.discountPercent,discount:r2(src.subtotal-src.total),total:src.total,installments:Math.max(1,Math.min(12,Math.round(Number(src.installments))||1)),photo:src.photo||''};
 const old=pendingQuote&&pendingQuote.target===target?quotes().find(x=>x.id===pendingQuote.id&&x.status==='aberto'):null;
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
 if(q&&q.status==='aberto'){q.status='vendido';q.saleId=saleId;q.soldAt=new Date().toISOString();}
 pendingQuote=null;
}
window.markQuoteSold=markQuoteSold;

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
// ---- salvar a partir do PDV ----
$('pdvOrcamento').addEventListener('click',()=>{
 const t=totals();
 const q=saveQuote({client:$('pdvCliente').value.trim(),note:'',items:cart.map(x=>({...x})),subtotal:t.sub,discountCash:t.dc,discountPercent:t.dp,total:t.total,installments:$('pdvOrcParcelas').value,photo:qPhoto.pdv},'pdv');
 if(!q)return;
 photoSet('pdv','');cart=[];pays=[];['pdvCliente','pdvDescReais','pdvDescPct','pdvPagValor','pdvBusca'].forEach(k=>$(k).value='');$('pdvPagMetodo').value='';$('pdvOrcParcelas').value='1';pdvSync();render();goTo('orcamentos');
});

// ---- converter em venda ----
function qLines(q){
 const out=[],missing=[];
 q.items.forEach(it=>{const p=productById(it.productId);if(!p){missing.push(it.name);return;}out.push({productId:p.id,name:p.name,quantity:it.quantity,price:it.price,cost:Number(p.cost||0)});});
 if(missing.length)toast('Produto(s) não encontrado(s) no catálogo e ignorado(s): '+missing.join(', '),true);
 return out;
}
function qToSale(q){
 if(editingSale){toast('Termine ou cancele a edição da venda antes de converter um orçamento.',true);return;}
 if(saleCart.length&&!confirm('O carrinho de Registrar venda tem itens. Substituí-los pelos do orçamento?'))return;
 const lines=qLines(q);if(!lines.length)return;
 saleCart=lines;setSaleCustomer(q.client||'',q.customerId||'');$('vendaObs').value=q.note||'';$('vendaDescontoReais').value=qFmt(q.discountCash);$('vendaDescontoPercentual').value=qFmt(q.discountPercent);$('vendaOrcParcelas').value=String(q.installments||1);photoSet('venda',q.photo);
 pendingQuote={id:q.id,target:'venda'};renderCart();updateSalePreview();qBanners();goTo('venda');
 toast(`Orçamento ${qNum(q)} carregado. Ajuste o que precisar e confirme a venda.`);
}
function qToPdv(q){
 if(!openSession()){toast('Abra o caixa no PDV antes de levar o orçamento para lá.',true);goTo('pdv');return;}
 if(cart.length&&!confirm('O carrinho do PDV tem itens. Substituí-los pelos do orçamento?'))return;
 const lines=qLines(q);if(!lines.length)return;
 cart=lines;pays=[];$('pdvCliente').value=q.client||'';$('pdvDescReais').value=qFmt(q.discountCash);$('pdvDescPct').value=qFmt(q.discountPercent);$('pdvOrcParcelas').value=String(q.installments||1);photoSet('pdv',q.photo);
 pendingQuote={id:q.id,target:'pdv'};$('pdvPos').hidden=true;pdvSync();render();qBanners();goTo('pdv');
 toast(`Orçamento ${qNum(q)} carregado no PDV.`);
}
function qBanners(){
 const q=pendingQuote&&quotes().find(x=>x.id===pendingQuote.id),on=t=>!!(q&&pendingQuote.target===t);
 $('vendaOrcAviso').hidden=!on('venda');$('pdvOrcAviso').hidden=!on('pdv');
 if(q){$('vendaOrcTitulo').textContent=`Convertendo orçamento ${qNum(q)}`;$('pdvOrcAviso').textContent=`Convertendo orçamento ${qNum(q)}. Ao finalizar, ele passa para “Vendido”.`;}
}
$('cancelarOrcVenda').addEventListener('click',()=>{pendingQuote=null;qBanners();toast('Orçamento desvinculado. O carrinho continua como está.');});

// ---- PDF, cupom 80 mm e WhatsApp ----
const qPhotos=q=>[...(q.photo?[q.photo]:[]),...itemPhotos(q.items).map(x=>x.v)].slice(0,6);
const qItemsText=q=>q.items.map(x=>`${x.name} | Qtd.: ${x.quantity} | Unit.: ${money(x.price)} | Total: ${money(x.lineTotal)}`);
function qPdf(q){
 if(!window.jspdf||!window.jspdf.jsPDF){toast('A biblioteca de PDF não carregou. Verifique a internet e tente novamente.',true);return;}
 const doc=new window.jspdf.jsPDF({unit:'mm',format:'a4'});let y=18;
 doc.setFont('helvetica','bold');doc.setFontSize(18);doc.text('CONCEITO - ORÇAMENTO '+qNum(q),15,y);y+=10;
 doc.setFont('helvetica','normal');doc.setFontSize(10);
 doc.text(`Data: ${new Date(q.date).toLocaleDateString('pt-BR')}   |   Válido até: ${qUntil(q).toLocaleDateString('pt-BR')}`,15,y);y+=6;
 doc.text(`Cliente: ${q.client||'Não informado'}`,15,y);y+=9;
 doc.setFont('helvetica','bold');doc.text('PRODUTO',15,y);doc.text('QTD.',108,y);doc.text('VALOR UNIT.',126,y);doc.text('VALOR TOTAL',166,y);y+=3;doc.line(15,y,195,y);y+=6;doc.setFont('helvetica','normal');
 q.items.forEach(it=>{const nm=doc.splitTextToSize(it.name,88),h=Math.max(7,nm.length*5);if(y+h>265){doc.addPage();y=18;}doc.text(nm,15,y);doc.text(String(it.quantity),108,y);doc.text(money(it.price),126,y);doc.text(money(it.lineTotal),166,y);y+=h;});
 y+=2;doc.line(15,y,195,y);y+=8;
 if(q.discount>0){doc.text('Subtotal:',135,y);doc.text(money(q.subtotal),195,y,{align:'right'});y+=6;doc.text('Desconto:',135,y);doc.text('- '+money(q.discount),195,y,{align:'right'});y+=7;}
 doc.setFont('helvetica','bold');doc.setFontSize(13);doc.text('TOTAL:',125,y);doc.text(money(q.total),195,y,{align:'right'});y+=(qInst(q).length?7:11);
 if(qInst(q).length){doc.setFontSize(11);doc.text('Parcelamento: '+qInstText(q),195,y,{align:'right'});y+=9;}
 doc.setFont('helvetica','normal');doc.setFontSize(10);if(y>255){doc.addPage();y=18;}
 const phs=qPhotos(q);
 if(phs.length){try{let x=15,rowH=0;phs.forEach(u=>{const ip=doc.getImageProperties(u),k=Math.min(56/ip.width,56/ip.height),w=ip.width*k,h=ip.height*k;if(x+w>196){x=15;y+=rowH+4;rowH=0;}if(y+h>272){doc.addPage();y=18;x=15;rowH=0;}doc.addImage(u,'JPEG',x,y,w,h);x+=w+4;rowH=Math.max(rowH,h);});y+=rowH+6;}catch(_){}}
 if(q.note){const l=doc.splitTextToSize('Obs.: '+q.note,175);doc.text(l,15,y);y+=l.length*5+2;}
 const f=doc.splitTextToSize(`Orçamento válido por ${q.validDays} dias (até ${qUntil(q).toLocaleDateString('pt-BR')}). Não é documento fiscal e não reserva estoque; preços e disponibilidade podem mudar após a validade.`,175);doc.text(f,15,y);
 doc.save(`orcamento-conceito-${String(q.number).padStart(4,'0')}.pdf`);
}
function qCoupon(q){
 const rows=q.items.map(i=>`<tr><td colspan="2">${esc(i.name)}</td></tr><tr><td>${i.quantity} x ${money(i.price)}</td><td class="r">${money(i.lineTotal)}</td></tr>`).join('');
 const html=`<!doctype html><meta charset="utf-8"><style>@page{size:80mm auto;margin:3mm}body{font:12px/1.4 monospace;width:74mm;margin:0}h1{font-size:15px;text-align:center;margin:0}.c{text-align:center}.r{text-align:right}table{width:100%;border-collapse:collapse}hr{border:0;border-top:1px dashed #000}</style><h1>CONCEITO</h1><p class="c">Tel.: (85) 98743-1390</p><p class="c"><b>ORÇAMENTO ${esc(qNum(q))}</b><br>NÃO É DOCUMENTO FISCAL<br>${esc(new Date(q.date).toLocaleDateString('pt-BR'))}<br>Válido até ${esc(qUntil(q).toLocaleDateString('pt-BR'))}${q.client?'<br>Cliente: '+esc(q.client):''}</p><hr><table>${rows}</table><hr><table>${q.discount>0?`<tr><td>Subtotal</td><td class="r">${money(q.subtotal)}</td></tr><tr><td>Desconto</td><td class="r">- ${money(q.discount)}</td></tr>`:''}<tr><td><b>TOTAL</b></td><td class="r"><b>${money(q.total)}</b></td></tr></table>${qInst(q).length?`<hr><p class="c"><b>PARCELAMENTO</b><br>${qInst(q).length}x de <b>${money(qInst(q)[0])}</b>${qInst(q)[0]!==qInst(q).slice(-1)[0]?`<br>(última parcela: ${money(qInst(q).slice(-1)[0])})`:''}</p>`:''}<hr><p class="c">Orçamento válido por ${q.validDays} dias.<br>Não reserva estoque.<br>Dúvidas: (85) 98743-1390</p>`;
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
 const L=[`Olá${q.client?' '+q.client:''}! Segue o *ORÇAMENTO ${qNum(q)}* da Conceito.`,`Data: ${new Date(q.date).toLocaleDateString('pt-BR')} · Válido até ${qUntil(q).toLocaleDateString('pt-BR')}`,...qItemsText(q)];
 if(q.discount>0)L.push(`Subtotal: ${money(q.subtotal)}`,`Desconto: ${money(q.discount)}`);
 L.push(`TOTAL: ${money(q.total)}`);if(qInst(q).length)L.push(`Parcelamento: ${qInstText(q)}`);if(q.note)L.push(`Observação: ${q.note}`);L.push('Orçamento sem valor fiscal e sem reserva de estoque.');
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

// ---- painel: relatório mensal + lista ----
if(!$('orcMes').value)$('orcMes').value=qMonth(new Date());
function renderQuotes(){
 const open=quotes().filter(q=>q.status==='aberto').length;$('menuOrcamentos').textContent=open;
 if(document.activeElement!==$('orcValidade'))$('orcValidade').value=qDays();
 const mes=$('orcMes').value,list=quotes().filter(q=>!mes||qMonth(q.date)===mes).sort((a,b)=>b.number-a.number);
 const c=s=>list.filter(q=>q.status===s),sum=a=>r2(a.reduce((t,q)=>t+q.total,0)),sold=c('vendido'),done=list.length-c('aberto').length;
 const conv=list.length?(sold.length/list.length*100).toLocaleString('pt-BR',{maximumFractionDigits:1})+'%':'—';
 const row=(l,v)=>`<div class="sale-total"><span>${l}</span><strong>${v}</strong></div>`;
 $('orcResumo').innerHTML=row('Orçamentos feitos',list.length)+row('Viraram venda',`${sold.length} (${money(sum(sold))})`)+row('Em aberto',c('aberto').length)+row('Cancelados',c('cancelado').length)+row('Valor total orçado',money(sum(list)))+row('Taxa de conversão (vendidos ÷ feitos)',conv);
 qBanners();
 const pill=q=>q.status==='vendido'?`<span class="pill ativa">Vendido</span>${q.saleId?`<br><small>Venda ${esc(q.saleId)}</small>`:''}`:q.status==='cancelado'?'<span class="pill cancelada">Cancelado</span>':`<span class="pill">Aberto</span>${qExpired(q)?'<br><small>vencido</small>':''}`;
 const btn=(a,t,i)=>`<button type="button" class="row-action" data-q-act="${a}" data-q-id="${esc(i)}">${t}</button>`;
 $('orcLista').innerHTML=list.map(q=>`<tr${q.status==='cancelado'?' class="row-canceled"':''}><td>${esc(qNum(q))}${qPhotos(q).length?`<img class="q-thumb" src="${qPhotos(q)[0]}" alt="Foto">`:''}</td><td>${esc(new Date(q.date).toLocaleDateString('pt-BR'))}</td><td>${esc(q.client||'—')}</td><td>${money(q.total)}</td><td class="sale-status">${pill(q)}</td><td>${btn('pdf','PDF',q.id)}${btn('cup','Cupom 80 mm',q.id)}${btn('wa','WhatsApp',q.id)}${q.status==='aberto'?btn('venda','Converter em venda',q.id)+btn('pdv','Levar ao PDV',q.id)+btn('cancel','Cancelar',q.id):''}${q.status==='cancelado'?btn('reabrir','Reabrir',q.id):''}</td></tr>`).join('')||'<tr><td colspan="6" class="cart-empty">Nenhum orçamento neste período.</td></tr>';
}
window.renderQuotes=renderQuotes;
$('orcMes').addEventListener('input',renderQuotes);
$('orcValidade').addEventListener('change',()=>{data.settings=data.settings||{};data.settings.quoteDays=Math.max(1,Math.min(365,Math.round(Number($('orcValidade').value))||7));saveData();});
$('orcLista').addEventListener('click',e=>{
 const b=e.target.closest('[data-q-act]');if(!b)return;
 const q=quotes().find(x=>x.id===b.dataset.qId);if(!q)return;
 switch(b.dataset.qAct){
  case 'pdf':qPdf(q);break;case 'cup':qCoupon(q);break;case 'wa':qWhats(q);break;
  case 'venda':qToSale(q);break;case 'pdv':qToPdv(q);break;
  case 'cancel':if(confirm(`Cancelar o orçamento ${qNum(q)}?`)){q.status='cancelado';q.canceledAt=new Date().toISOString();if(pendingQuote&&pendingQuote.id===q.id)pendingQuote=null;if(saveData())toast('Orçamento cancelado.');}break;
  case 'reabrir':q.status='aberto';q.canceledAt='';if(saveData())toast('Orçamento reaberto.');break;
 }
});

// ================= integração =================
const baseRender=window.renderAll;
window.renderAll=function(){baseRender();render();try{stripPaint('venda');}catch(_){}renderQuotes();xmlHist();ctPreview();renderProm();renderFactory();renderPedidos();pedSync();if(!taxasDirty)loadTaxasForm();};
render();xmlHist();ctPreview();renderProm();renderFactory();loadTaxasForm();pedReset();renderPedidos();renderQuotes();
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
