/* Conceito release 160.5.3.7 */
'use strict';
// Conceito: ENCOMENDAS — venda de produto que ainda não chegou.
// A encomenda guarda cliente + itens + desconto + o que o cliente já pagou (sinal ou valor total),
// SEM baixar estoque (o que o cliente pagou entra no Caixa e no crédito com a fábrica, já liberado; DRE e lucro só na entrega). Quando o produto chega e é dado entrada
// no estoque, o botão "Entregar" carrega tudo em "Registrar venda": o sinal já vem preenchido nos pagamentos,
// o saldo vem numa linha à parte, e ao confirmar a venda a encomenda passa para "Entregue".
// Usa as funções e dados do app.js (data, saleCart, readPayments, saveData...).
(function(){
const $=x=>document.getElementById(x), r2=n=>Math.round(Number(n||0)*100)/100;
const list=()=>data.preorders||(data.preorders=[]);
let pending=null; // {id}: encomenda carregada em "Registrar venda" (para entregar ou editar)
const num=o=>'Enc. '+String(o.number).padStart(4,'0');
const paidOf=o=>r2((o.payments||[]).reduce((s,p)=>s+Number(p.amount||0),0));
const restOf=o=>Math.max(0,r2(o.total-paidOf(o)));
const fmt=v=>Number(v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
const fmtOpt=v=>Number(v)>0?fmt(v):'';
const isOn=()=>!!$('vendaEncomenda')&&$('vendaEncomenda').checked;
window.ckrEncomendaOn=isOn;

// Todas as unidades da encomenda já estão no estoque?
function ready(o){
 const need={};o.items.forEach(i=>{need[i.productId]=(need[i.productId]||0)+Number(i.quantity||0);});
 return Object.keys(need).every(pid=>{const p=productById(pid);return !!p&&freeStock(p,o.id)>=need[pid];});
}

// v159.1.3: reconciliação de identidade de encomenda sem reimportar ou movimentar estoque.
// v160.3.6: cadastro provisório legado com altura de três dígitos (023×198×158).
// Fallback restrito ao padrão inequívoco altura × comprimento × largura em cm.
function dims1584(p){
 const k=commercialIdentity(p).key;
 if(k.startsWith('g:'))return k.split(':').at(-1);
 if(!/^CON-/i.test(p.code||''))return '';
 const m=/^(.*?)(?:\s|^)(0\d{2})\s*[X×]\s*(\d{3})\s*[X×]\s*(\d{2,3})\s*$/i.exec(String(p.name||'').trim());
 if(!m||!m[1].trim())return '';
 const h=Number(m[2]),l=Number(m[3]),w=Number(m[4]);
 return h>0&&h<=80&&l>=100&&l<=250&&w>=40&&w<=230?[w,l,h].join('x'):'';
}
function compatible1584(a,b){return !!a&&!!b&&!!dims1584(a)&&dims1584(a)===dims1584(b);}
function xmlEntries1584(db,pid){return (db.movements||[]).filter(m=>m.productId===pid&&m.type==='entrada'&&!m.canceled&&m.xmlKey&&(db.xmlImports||[]).some(n=>n.key===m.xmlKey));}
function candidates1584(db,o,it){const a=db.products.find(p=>p.id===it.productId);if(!a)return [];return db.products.filter(b=>b.id!==a.id&&!/^CON-/i.test(b.code||'')&&compatible1584(a,b)&&Number(b.stock)>0&&xmlEntries1584(db,b.id).length).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));}
function applyLinks1584(db,oid,choices,why,by,at,factoryId=''){
 const o=(db.preorders||[]).find(x=>x.id===oid);if(!o||o.status!=='aberta'||o.quote154||o.policy157)throw Error('Somente encomendas abertas sem proposta ou política vinculada. As demais exigem revisão contratual específica.');
 if(!String(why||'').trim()||!String(by||'').trim())throw Error('Informe responsável e justificativa.');
 if(!Array.isArray(choices)||!choices.length||new Set(choices.map(x=>x.index)).size!==choices.length)throw Error('Selecione pelo menos uma linha distinta.');
 const items=o.items.map(x=>({...x})),log=[];for(const c of choices){const i=items[c.index],a=i&&db.products.find(p=>p.id===i.productId),b=db.products.find(p=>p.id===c.target);if(!a||!b||!/^CON-/i.test(a.code||'')||Number(a.stock)!==0||a.id===b.id||!candidates1584(db,o,i).some(p=>p.id===b.id))throw Error('Vínculo não elegível: '+(i?.name||'item')+'. Confira código provisório, dimensões e XML.');
 const m=xmlEntries1584(db,b.id);log.push({index:c.index,original:{...i},from:a.id,to:b.id,fromCode:a.code,toCode:b.code,xmlKeys:[...new Set(m.map(x=>x.xmlKey))],nf:[...new Set(m.map(x=>x.nfNumber))]});i.productId=b.id; // nome contratado e preço permanecem intactos
 }
 const need={};for(const i of items)need[i.productId]=(need[i.productId]||0)+Number(i.quantity);for(const pid of new Set(log.map(x=>x.to))){const b=db.products.find(p=>p.id===pid),other=(db.preorders||[]).filter(x=>x.id!==o.id&&x.status==='aberta').flatMap(x=>x.items||[]).filter(x=>x.productId===pid).reduce((n,x)=>n+Number(x.quantity),0);if(!Number.isInteger(need[pid])||need[pid]<1||Number(b.stock)-other-Number(window.ckrLoans15912?.reserved(db,pid)||0)<need[pid])throw Error('Estoque livre insuficiente ou reservado para outra encomenda: '+b.name);}
 if(factoryId&&!(db.factoryOrders||[]).some(x=>x.id===factoryId))throw Error('Pedido à fábrica não localizado.');
 o.items=items;o.identityAudit1584=[...(o.identityAudit1584||[]),{at,by,why:String(why).trim(),factoryId,links:log}];return o;
}
window.ckr1584OrderModel={apply:applyLinks1584,candidates:candidates1584};
window.ckr159XmlHints=it=>{const k=commercialIdentity({id:'xml',name:it.name}).key;if(!k.startsWith('g:'))return [];return list().filter(o=>o.status==='aberta'&&(o.items||[]).some(i=>{const p=productById(i.productId);return p&&commercialIdentity(p).key===k;})).map(o=>num(o)+' — '+o.client);};
window.ckrEncXmlProducts=()=>[...new Set(list().filter(o=>o.status==='aberta').flatMap(o=>o.items.map(i=>i.productId)))];
function openLinks1584(o){
 if(!hasFullAccess()||window.ckrSaveLocked)return;
 if(pending||editingSale||saleCart.length){toast('Finalize ou limpe o carrinho antes de corrigir a encomenda.',true);return;}
 if(o.quote154||o.policy157){toast('Encomenda com política/proposta vinculada: revisão específica necessária.',true);return;}
 const d=document.createElement('dialog');d.className='q154-preview';d.style.cssText='width:min(94vw,760px);max-height:90vh;overflow:auto;padding:18px';
 const rows=o.items.map((i,n)=>{const a=productById(i.productId),cs=a&&/^CON-/i.test(a.code||'')&&Number(a.stock)===0?candidates1584(data,o,i):[];return `<label class="field">${esc(i.name)} · ${esc(a?.code||'')} · ${i.quantity} un.<select data-link-index="${n}"><option value="">Manter cadastro</option>${cs.map(b=>`<option value="${esc(b.id)}">${esc(b.name)} · ${esc(b.code)} · livre ${freeStock(b)} · NF ${esc(xmlEntries1584(data,b.id).map(m=>m.nfNumber).join(', '))}</option>`).join('')}</select></label>`;}).join('');
 d.innerHTML=`<form class="form-stack"><h2>Vincular mercadoria recebida — ${esc(num(o))}</h2><p>Confirme modelo, medidas, cor e demais características. A lista inclui cadastros oficiais com entrada XML e medidas iguais, mas não comprova equivalência do modelo. Não altera estoque, custo, pagamentos nem preço contratado.</p>${rows}<label class="field">Pedido à fábrica (referência opcional; não altera o pedido)<select id="e1584Factory"><option value="">Sem referência</option>${(data.factoryOrders||[]).slice().reverse().map(x=>`<option value="${esc(x.id)}">Pedido ${esc(x.num)} · ${esc(x.date)} · ${money(x.total)} · ${esc((x.items||[]).map(i=>i.name).join(' / '))}</option>`).join('')}</select></label><label class="field">Justificativa<textarea required maxlength="500" id="e1584Why"></textarea></label><label class="field">Senha individual do administrador<input type="password" id="e159Pw" required autocomplete="off"></label><label><input type="checkbox" required> Conferi a equivalência física de todos os itens selecionados e a referência do pedido, se informada.</label><div><button class="button button-light" type="button" data-close>Cancelar</button> <button class="button button-primary" type="submit">Confirmar vinculação</button></div></form>`;
 document.body.append(d);d.querySelector('[data-close]').onclick=()=>d.close();d.addEventListener('close',()=>d.remove());d.querySelector('form').onsubmit=e=>{e.preventDefault();if(!hasFullAccess()||window.ckrSaveLocked)return;const choices=[...d.querySelectorAll('[data-link-index]')].filter(s=>s.value).map(s=>({index:Number(s.dataset.linkIndex),target:s.value}));const old=JSON.parse(JSON.stringify(data.preorders));try{const pw=d.querySelector('#e159Pw'),auth=window.ckr093VerifyPassword?.(pw.value);pw.value='';if(!auth?.by)throw Error(auth?.error||'Autorização indisponível.');applyLinks1584(data,o.id,choices,d.querySelector('#e1584Why').value,auth.by,new Date().toISOString(),d.querySelector('#e1584Factory').value);o.identityAudit1584.at(-1).operator=currentUserName();if(!saveData()){if(!window.ckrSaveLocked)data.preorders=old;return;}d.close();toast('Vínculo registrado. Confira a disponibilidade antes de entregar.');}catch(e){data.preorders=old;toast(e.message,true);}};d.showModal();
}

// ---------- modo "Encomenda" no formulário de venda ----------
function sync(skipSummary){
 const box=$('vendaEncomenda');if(!box)return;
 if(editingSale&&box.checked)box.checked=false;
 box.disabled=!!editingSale;
 const on=box.checked,o=pending&&list().find(x=>x.id===pending.id&&x.status==='aberta');
 if(pending&&!o)pending=null;
 // Com a encomenda carregada, os campos de produto/qtd/preço ficam vazios (os itens já estão no carrinho): a validação é feita no envio.
 $('formVenda').noValidate=!!pending;
 $('vendaEncExtra').hidden=!on;
 const so=$('filtroVendaEstoque');
 if(so){if(on&&so.checked){so.checked=false;so.dispatchEvent(new Event('change'));}so.disabled=on;}
 const lbl=$('confirmarVendaTexto');
 if(lbl){if(on)lbl.textContent=pending?'Salvar alterações da encomenda':'Salvar encomenda (não baixa estoque)';else if(!editingSale)lbl.textContent='Confirmar venda e baixar estoque';}
 // v160.3.4: rótulo contextual; não modifica o valor nem a regra de competência.
 const dateLabel=$('vendaDataRotulo16034');
 const deliveredEdit=!!editingSale&&list().some(x=>x.status==='entregue'&&x.saleId===editingSale.saleId);
 if(dateLabel)dateLabel.textContent=on?'Data da contratação':((o&&!on)||deliveredEdit)?'Data da entrega':'Data da venda';
 const ban=$('vendaEncAviso');
 ban.hidden=!o;
 if(o){
  $('vendaEncTitulo').textContent=(on?'Editando a encomenda ':'Entregando a encomenda ')+num(o)+' — '+o.client;
  $('vendaEncTexto').textContent=on?'Ajuste itens, valores ou o que o cliente já pagou e salve. Nada é baixado do estoque.':'O produto precisa estar no estoque (menu Entrada de estoque). Complete o pagamento do saldo e confirme: a encomenda passa para “Entregue”.';
 }
 if(!skipSummary)updatePaymentSummary();
}
const baseRenderCart=window.renderCart;
if(typeof baseRenderCart==='function')window.renderCart=function(){const r=baseRenderCart.apply(this,arguments);try{sync(true);}catch(_){}return r;};

const baseUPS=window.updatePaymentSummary;
if(typeof baseUPS==='function')window.updatePaymentSummary=function(){
 const r=baseUPS.apply(this,arguments);
 try{
  if(isOn()){
   const total=saleTotals().total,got=r2(readPayments().reduce((s,x)=>s+x.amount,0)),rem=r2(total-got),n=$('avisoPagamento');
   n.classList.remove('payment-ok','payment-error');
   if(rem<-0.009){n.textContent=`O valor recebido ultrapassa o total em ${money(-rem)}.`;n.classList.add('payment-error');}
   else if(got<=0.009)n.textContent='Sem sinal: o valor total fica para receber na entrega. Se o cliente já pagou algo, adicione a forma de pagamento acima.';
   else if(rem>0.009)n.textContent=`Já recebido: ${money(got)} · falta ${money(rem)} para receber na entrega.`;
   else{n.textContent='Pagamento total recebido. Na entrega só falta baixar o estoque.';n.classList.add('payment-ok');}
  }
 }catch(_){}
 return r;
};

// Se o usuário começar a editar uma venda, solta a encomenda que estava carregada.
const baseStartEdit=window.startSaleEdit;
if(typeof baseStartEdit==='function')window.startSaleEdit=function(){
 const r=baseStartEdit.apply(this,arguments);
 if(editingSale)pending=null;
 try{sync();}catch(_){}
 return r;
};

// ---------- salvar encomenda (chamado pelo submit de "Registrar venda") ----------
window.ckrEncomendaSubmit=function(){
 if(!isOn())return false;
 const err=m=>{toast(m,true);return true;};
 if(editingSale)return err('Termine ou cancele a edição da venda antes de salvar uma encomenda.');
 if(!saleCart.length)return err('Adicione pelo menos um produto ao carrinho antes de salvar a encomenda.');
 if(saleCart.some(x=>x.groupKey))return err('Para uma encomenda, remova os itens agrupados do carrinho e selecione os códigos exatos no modo Encomenda.');
 const client=$('vendaCliente').value.trim();
 if(!client)return err('Informe o cliente da encomenda.');
 const customer=resolveSaleCustomer();if(customer===undefined)return true;
 const t=saleTotals();const q154info=window.ckr154OrderInfo?.(saleCart,t.total,client,customer?.id||'');if(q154info===false)return true;
 if(!(t.total>0))return err('O total da encomenda precisa ser maior que zero.');
 const pays=readPayments();
 if(pays.some(p=>p.method===PM.PROM))return err('Na encomenda, informe só o que o cliente já pagou. A promissória do saldo é escolhida na entrega.');
 if(pays.some(p=>!p.method||!(p.amount>0)))return err('Informe a forma e o valor de cada pagamento, ou remova a linha em branco.');
 const got=r2(pays.reduce((s,p)=>s+p.amount,0));
 if(got>t.total+0.009)return err(`O valor recebido (${money(got)}) é maior que o total (${money(t.total)}).`);
 const perr=pays.length?validatePayments(pays,client):'';
 if(perr)return err(perr);
 const now=new Date().toISOString(),by=currentUserName();
 const old=pending?list().find(x=>x.id===pending.id&&x.status==='aberta'):null;if(old?.quote154&&(old.client!==client||old.customerId!==(customer?.id||'')||Math.abs(old.total-t.total)>.009||old.items.length!==saleCart.length||saleCart.some((x,i)=>['productId','quantity','price'].some(k=>x[k]!==old.items[i][k])||!!x.gift154!==!!old.items[i].gift154)))return err('Encomenda vinculada a proposta: preserve cliente, produtos e valores. Revise formalmente antes de alterar.');
 const amounts=q154info?q154info.condition.items.map(x=>x.lineTotal):old?.quote154?old.items.map(x=>x.lineTotal):saleCart.some(x=>x.gift154)?window.ckr154.allocate(saleCart,t.total):(()=>{let alloc=0;return saleCart.map((it,i)=>{const lt=i===saleCart.length-1?r2(t.total-alloc):t.subtotal?r2(r2(it.quantity*it.price)*(t.total/t.subtotal)):0;alloc+=lt;return lt;});})();
 const items=saleCart.map((it,i)=>({productId:it.productId,name:it.name,quantity:it.quantity,price:it.price,gift154:!!it.gift154,cost:Number(it.cost||0),lineTotal:amounts[i]}));
 // Confirmação explícita do custo garantido, sem substituir o custo PEPS da entrega.
 for(const it of items){const previous=old?.items?.find(x=>x.productId===it.productId&&Number(x.price)===Number(it.price)&&Number(x.quantity)===Number(it.quantity));
  if(previous?.contractCostConfirmed&&Number(previous.cost)>0){it.cost=Number(previous.cost);it.contractCostConfirmed=true;continue;}
  const answer=prompt('Custo unitário garantido pela fábrica — '+it.name+' (R$). Confirme ou corrija:',Number(previous?.cost??it.cost??0).toFixed(2).replace('.',','));
  if(answer===null)return true;
  const raw=answer.trim(),value=raw.includes(',')?Number(raw.replace(/\./g,'').replace(',','.')):Number(raw);
  if(!raw||!Number.isFinite(value)||value<=0)return err('Informe um custo unitário garantido maior que zero.');
  it.cost=r2(value);it.contractCostConfirmed=true;
 }
 if(q154info&&!window.ckr157Ready)return err('Governança indisponível. Reabra a versão atualizada.');
 if(q154info&&!window.ckr157.paymentPlanMatches(pays,q154info.condition.payments))return err('O adiantamento diverge do pagamento planejado na proposta. Revise a condição antes de contratar.');
 if(q154info&&!window.ckr154OrderCostCheck?.(items,q154info))return true;
 let manual157=null;
 if(!q154info&&!old){if(Math.abs(got-t.total)>.009)return err('Encomenda com saldo futuro: utilize o Simulador e a proposta vinculada para definir o pagamento integral planejado, sem lançar recebimentos fictícios.');const rates=window.ckr155.rates(todayISO().slice(0,7)),cost=items.reduce((a,x)=>a+x.quantity*x.cost,0),fees=pays.reduce((a,x)=>a+enrichPayment(x).fee,0),margin=(t.total*(1-rates.t/100)-cost-fees-window.ckr155.variableCost(t.total))/t.total;const c={items:items.map(x=>({groupKey:commercialIdentity(productById(x.productId)).key,quantity:x.quantity,price:x.price,gift154:x.gift154,referencePrice155:Number(productById(x.productId).price),lineTotal:x.lineTotal})),total:t.total,merch:t.total,payments:pays,margin,ideal:rates.ideal,eq:rates.eq};if(!window.ckr155.approve(c))return true;manual157=c;}
 if(old&&!q154info){const sig=xs=>JSON.stringify(xs.map(x=>[x.productId,x.quantity,x.price,!!x.gift154,x.lineTotal,x.cost]));if(sig(old.items)!==sig(items)||Math.abs(old.total-t.total)>.009)return err('Alteração econômica de encomenda contratada: revise pelo Simulador em nova proposta, preservando o histórico.');}
 const date=saleDateISO('vendaData',old?.date);if(old&&localDateKey(date)!==localDateKey(old.date)&&!confirm('Corrigir a data original da contratação? Os indicadores comerciais serão recalculados.'))return true;
 if(old&&window.ckr093CardSignature(old.payments||[])!==window.ckr093CardSignature(pays))return err('Use Retificar pagamento na encomenda original e autorize por senha.');
 const payments=pays.map((p,i)=>({...p,...enrichPayment(p),id:id(),date:p.paidDate||(old&&old.payments&&old.payments[i]&&old.payments[i].date)||date,by}));
 const base={client,customerId:customer?.id||'',note:$('vendaObs').value.trim(),eta:$('vendaEncPrevisao').value||'',items,subtotal:t.subtotal,discountCash:t.discountCash,discountPercent:t.discountPercent,discount:r2(t.subtotal-t.total),total:t.total,payments};
 let o;
 if(old){Object.assign(old,base,{editedAt:now,editedBy:by});o=old;}
 else{o={id:id(),number:list().reduce((n,x)=>Math.max(n,x.number||0),0)+1,date,status:'aberta',createdAt:now,createdBy:by,...base};list().push(o);}
 if(manual157){o.policy157=manual157.policy155;o.authorization157=manual157.authorization155||null;}window.ckr154OrderSaved?.(o,q154info);pending=null;
 saleCart=[];$('formVenda').reset();setSaleDateToday();$('linhasPagamento').innerHTML='';addPaymentRow();renderVendaProdutoSelect(false);
 renderCart();updateSalePreview();
 if(saveData()){toast(`Encomenda ${num(o)} ${old?'atualizada':'salva'}. Estoque não foi alterado; o valor pago segue as regras do Caixa: cartão fábrica imediato e cartão loja conforme vencimento das parcelas.`);goTo('encomendas');}
 return true;
};

// ---------- entrega: a venda foi confirmada, encomenda vira "Entregue" ----------
window.ckrEncomendaEntregaId=()=>!isOn()&&pending?pending.id:'';
window.ckr154DeliveryTotals=(lines,totals)=>{const o=list().find(x=>x.id===window.ckrEncomendaEntregaId());if(!o?.quote154||Math.abs(totals.total-o.total)>.009||lines.length!==o.items.length||lines.some((x,i)=>x.productId!==o.items[i].productId||x.quantity!==o.items[i].quantity||x.price!==o.items[i].price))return null;return o.items.map(x=>x.lineTotal);};
window.ckrValidarEntrega=function(totals,client,payments){
 if(!pending||isOn()||editingSale)return true;
 const o=list().find(x=>x.id===pending.id&&x.status==='aberta');if(!o){toast('Encomenda não está aberta.',true);return false;}
 const signature=items=>items.map(x=>[x.productId,Number(x.quantity),Number(x.price),!!x.gift154].join('|')).sort().join(';');
 if(signature(o.items)!==signature(saleCart)||Math.abs(Number(o.total)-totals.total)>.009||String(o.client).trim()!==client||(o.customerId&&resolveSaleCustomer()?.id!==o.customerId)){toast('Para alterar cliente, itens ou valor, edite primeiro a encomenda original. Depois registre a entrega.',true);return false;}
 const d=$('vendaData').value;if(!d||d<localDateKey(commercialDate(o.date))||d>todayISO()){toast('Informe a data efetiva da entrega, entre a contratação e hoje.',true);return false;}
 for(const [i,original] of (o.payments||[]).entries()){
  const key='enc-'+o.id+'-'+i,matches=payments.filter(x=>x.preorderPaymentKey===key);
  if(matches.length!==1||!samePrepaidPayment(matches[0],original)){toast('Não altere nem remova os pagamentos anteriores na entrega. Corrija a encomenda de origem, se necessário.',true);return false;}
  const historical=original.fee!=null&&original.factoryCredit!=null&&original.feeRate!=null?original:enrichPayment(original);
  const paidDate=localDateKey(commercialDate(original.date||o.date));if(!paidDate||paidDate>d){toast('Data do pagamento antecipado inválida ou posterior à entrega.',true);return false;}
  Object.assign(matches[0],historical,{paidDate,preorderPaymentKey:key});
 }
 return true;
};
window.ckrEncomendaDone=function(saleId,date){
 if(!pending||editingSale)return;
 const o=list().find(x=>x.id===pending.id);
 if(o&&o.status==='aberta'){o.status='entregue';o.saleId=saleId;o.deliveredAt=date||new Date().toISOString();o.deliveryRecordedAt=new Date().toISOString();o.deliveredBy=currentUserName();window.ckr154OrderDelivered?.(o,saleId);if(o.policy157||o.quote154?.condition?.policy155){const planned=o.items.reduce((sum,x)=>sum+Number(x.cost)*Number(x.quantity),0),actual=data.movements.filter(x=>x.type==='venda'&&x.saleId===saleId&&!x.canceled).reduce((sum,x)=>sum+Number(x.costTotal||0),0);o.costAudit157={planned:r2(planned),actual:r2(actual),difference:r2(actual-planned),at:new Date().toISOString()};}}
 pending=null;
};

// ---------- carregar a encomenda em "Registrar venda" ----------
function load(o,deliver){
 if(editingSale){toast('Termine ou cancele a edição da venda antes de abrir uma encomenda.',true);return;}
 if(saleCart.length&&!confirm('O carrinho de Registrar venda tem itens. Substituí-los pelos da encomenda?'))return;
 const lines=[],missing=[];
 o.items.forEach(it=>{const p=productById(it.productId);if(!p){missing.push(it.name);return;}lines.push({productId:p.id,name:p.name,quantity:it.quantity,price:it.price,gift154:!!it.gift154,cost:Number(it.cost||0)});});
 if(missing.length){toast('Produto(s) não encontrado(s) no catálogo: '+missing.join(', ')+'. Regularize antes de continuar.',true);return;}
 if(!lines.length)return;
 if(deliver&&!ready(o)&&!confirm('O estoque ainda não tem todas as unidades desta encomenda.\n\nAntes de confirmar a venda, dê entrada do produto em "Entrada de estoque". Abrir mesmo assim?'))return;
 saleCart=lines;pending={id:o.id};
 $('vendaEncomenda').checked=!deliver;
 setSaleCustomer(o.client,o.customerId||'');$('vendaObs').value=o.note||'';
 $('vendaDescontoReais').value=fmtOpt(o.discountCash);$('vendaDescontoPercentual').value=fmtOpt(o.discountPercent);
 $('vendaEncPrevisao').value=o.eta||'';
 $('vendaData').value=deliver?todayISO():localDateKey(o.date);
 $('linhasPagamento').innerHTML='';
 const pays=o.payments||[];
 pays.forEach((pm,pi)=>{
  const row=addPaymentRow();
  row.querySelector('.pagamentoMetodo').value=pm.method||'';
  row.querySelector('.pagamentoValor').value=fmt(pm.amount||0);
  row.querySelector('.pagamentoParcelas').value=pm.installments||1;
  row.querySelector('.pagamentoResponsavel').value=pm.responsible||'loja';
  row.querySelector('.pagamentoBandeira').value=pm.brand||'vm';
  row.querySelector('.pagamentoVencimento').value=pm.dueDate||'';
  row.querySelector('.pagamentoExtendido').checked=pm.extended!==false;
  if(deliver)row.dataset.preorderPaymentKey='enc-'+o.id+'-'+pi;
  if(pm.date)row.dataset.paidDate=/^\d{4}-\d{2}-\d{2}$/.test(pm.date)?pm.date:localDateKey(pm.date);   // na entrega o sinal continua com a data em que foi pago
  updatePaymentRow(row);
 });
 const rem=restOf(o);
 if(deliver&&rem>0.009){const row=addPaymentRow();row.querySelector('.pagamentoValor').value=fmt(rem);}
 else if(!pays.length)addPaymentRow();
 $('reciboAcoes').hidden=true;
 renderVendaProdutoSelect(false);renderCart();updateSalePreview();goTo('venda');window.ckrUIReveal?.('formVenda');
 toast(deliver?`Encomenda ${num(o)} carregada. Escolha como o saldo foi pago e confirme a venda.`:`Encomenda ${num(o)} carregada para edição.`);
}

// ---------- receber pagamento (sinal extra) ----------
let payId=null;
function openPay(o){
 payId=o.id;
 $('encModalInfo').textContent=`${o.client} · ${num(o)} · total ${money(o.total)} · falta ${money(restOf(o))}`;
 $('encModalValor').value=fmt(restOf(o));
 $('encModalForma').innerHTML='<option value="">Selecione...</option>'+PAY_METHODS.filter(m=>m!==PM.PROM).map(m=>`<option>${esc(m)}</option>`).join('');
 $('encModalData').value=todayISO();$('encModalErro').textContent='';
 $('encModalExtra').innerHTML=payExtraHtml();syncPay();$('encModal').hidden=false;
 setTimeout(()=>{$('encModalValor').focus();$('encModalValor').select();},50);
}
// bandeira, parcelas e "pela loja / pela fábrica" conforme a forma escolhida (mesmas regras de Registrar venda)
function syncPay(){syncPayExtra($('encModalExtra'),$('encModalForma').value,r2(parseMoneyInput($('encModalValor').value)));}
$('encModalForma').addEventListener('change',syncPay);
$('encModalValor').addEventListener('input',syncPay);
$('encModalValor').addEventListener('money-mask-updated',syncPay);
$('encModalExtra').addEventListener('input',syncPay);
$('encModalExtra').addEventListener('change',syncPay);
function closePay(){$('encModal').hidden=true;payId=null;}
bindMoneyMask($('encModalValor'));
$('encModalFechar').addEventListener('click',closePay);
$('encModal').addEventListener('click',e=>{if(e.target===$('encModal'))closePay();});
$('encModalForm').addEventListener('submit',e=>{
 e.preventDefault();
 const o=list().find(x=>x.id===payId&&x.status==='aberta'),err=m=>{$('encModalErro').textContent=m;};
 if(!o){closePay();return;}
 const v=r2(parseMoneyInput($('encModalValor').value)),m=$('encModalForma').value;
 if(!(v>0))return err('Informe o valor recebido.');
 if(!m)return err('Escolha a forma de pagamento.');
 if(v>restOf(o)+0.009)return err(`O valor é maior que o que falta receber (${money(restOf(o))}).`);
 const px=readPayExtra($('encModalExtra'),m,v),perr=validatePayments([px],o.client);
 if(perr)return err(perr);
 (o.payments=o.payments||[]).push({...enrichPayment(px),id:id(),date:saleDateISO('encModalData'),by:currentUserName()});
 if(saveData()){closePay();toast(`Recebimento de ${money(v)} registrado na encomenda ${num(o)}.`);}
});

// ---------- comprovante em PDF ----------
function pdf(o){
 if(!window.jspdf||!window.jspdf.jsPDF){toast('A biblioteca de PDF não carregou. Verifique a internet e tente novamente.',true);return;}
 const doc=new window.jspdf.jsPDF({unit:'mm',format:'a4'});let y=18;
 doc.setFont('helvetica','bold');doc.setFontSize(17);doc.text('CONCEITO - COMPROVANTE DE ENCOMENDA',15,y);y+=9;
 doc.setFont('helvetica','normal');doc.setFontSize(10);
 doc.text(`${num(o)}   |   Data: ${new Date(o.date).toLocaleDateString('pt-BR')}${o.eta?`   |   Previsão de chegada: ${brDate(o.eta)}`:''}`,15,y);y+=6;
 doc.text(`Cliente: ${o.client}`,15,y);y+=9;
 doc.setFont('helvetica','bold');doc.text('PRODUTO',15,y);doc.text('QTD.',108,y);doc.text('VALOR UNIT.',126,y);doc.text('VALOR TOTAL',166,y);y+=3;doc.line(15,y,195,y);y+=6;doc.setFont('helvetica','normal');
 o.items.forEach(it=>{const nm=doc.splitTextToSize(it.name,88),h=Math.max(7,nm.length*5);if(y+h>265){doc.addPage();y=18;}doc.text(nm,15,y);doc.text(String(it.quantity),108,y);doc.text(money(it.price),126,y);doc.text(money(it.lineTotal),166,y);y+=h;});
 y+=2;doc.line(15,y,195,y);y+=8;
 if(y>235){doc.addPage();y=18;}
 if(o.discount>0){doc.text('Subtotal:',135,y);doc.text(money(o.subtotal),195,y,{align:'right'});y+=6;doc.text('Desconto:',135,y);doc.text('- '+money(o.discount),195,y,{align:'right'});y+=7;}
 doc.setFont('helvetica','bold');doc.setFontSize(13);doc.text('TOTAL:',125,y);doc.text(money(o.total),195,y,{align:'right'});y+=9;
 doc.setFontSize(10);
 if((o.payments||[]).length){doc.text('Pagamentos recebidos',15,y);y+=6;doc.setFont('helvetica','normal');
  o.payments.forEach(p=>{if(y>270){doc.addPage();y=18;}doc.text(`${brDate(localDateKey(p.date))}  -  ${p.method}`,20,y);doc.text(money(p.amount),195,y,{align:'right'});y+=6;});
  y+=2;doc.setFont('helvetica','bold');}
 doc.text('TOTAL PAGO:',125,y);doc.text(money(paidOf(o)),195,y,{align:'right'});y+=7;
 doc.setFontSize(13);doc.text('FALTA PAGAR:',125,y);doc.text(money(restOf(o)),195,y,{align:'right'});y+=11;
 doc.setFont('helvetica','normal');doc.setFontSize(10);
 const ls=doc.splitTextToSize('Produto sob encomenda: a entrega será combinada quando ele chegar. O valor restante é pago na entrega. Este comprovante não é documento fiscal.',175);
 if(y+ls.length*5>280){doc.addPage();y=18;}doc.text(ls,15,y);y+=ls.length*5+3;
 if(o.note){const nl=doc.splitTextToSize(`Observação: ${o.note}`,175);doc.text(nl,15,y);}
 doc.save(`encomenda-${String(o.number).padStart(4,'0')}.pdf`);
}

// ---------- painel Encomendas ----------
function render(){
 const L=list(),open=L.filter(o=>o.status==='aberta'),pronta=open.filter(ready);
 const badge=$('menuEncomendas');if(badge){badge.textContent=open.length;badge.classList.toggle('alert',pronta.length>0);}
 if(!$('encLista'))return;
 const sum=a=>r2(a.reduce((s,x)=>s+x,0));
 $('encStatAbertas').textContent=open.length;$('encStatAbertasNota').textContent=open.length?`Total encomendado: ${money(sum(open.map(o=>o.total)))}`:'Nenhuma encomenda esperando';
 $('encStatRecebido').textContent=money(sum(open.map(paidOf)));
 $('encStatReceber').textContent=money(sum(open.map(restOf)));
 $('encStatProntas').textContent=pronta.length;$('encStatProntasNota').textContent=pronta.length?'Produto já no estoque: pode entregar':'Aguardando chegada do produto';
 const f=$('encFiltro').value,q=fold($('encBusca').value);
 let rows=L.filter(o=>f==='todas'||(f==='abertas'&&o.status==='aberta')||(f==='entregues'&&o.status==='entregue')||(f==='canceladas'&&o.status==='cancelada'));
 if(q)rows=rows.filter(o=>fold(o.client+' '+num(o)+' '+o.items.map(i=>i.name).join(' ')).includes(q));
 rows.sort((a,b)=>b.number-a.number);
 const btn=(a,t,i,cls)=>`<button type="button" class="row-action${cls?' '+cls:''}" data-enc-act="${a}" data-enc-id="${esc(i)}">${t}</button>`;
 const pill=o=>o.status==='entregue'?`<span class="pill ativa">Entregue</span>${o.saleId?`<br><small>Venda ${esc(o.saleId)}</small>`:''}`:o.status==='cancelada'?'<span class="pill cancelada">Cancelada</span>':`<span class="pill aguardando">Aguardando</span><br>${ready(o)?'<small class="enc-ok">Produto já no estoque</small>':'<small>Produto não chegou</small>'}`;
 $('encLista').innerHTML=rows.map(o=>{
  const pays=(o.payments||[]).map(p=>`${esc(p.method)} ${money(p.amount)} (${esc(brDate(localDateKey(p.date)))})`).join('<br>');
  const actions=btn('pdf','Comprovante PDF',o.id)+(o.status==='aberta'?btn('entregar','Entregar (virar venda)',o.id,'enc-main')+(restOf(o)>0.009?btn('pagar','Receber pagamento',o.id):'')+(hasFullAccess()&&!o.quote154&&!o.policy157?btn('vincular','Vincular mercadoria recebida',o.id):'')+btn('editar','Editar',o.id)+btn('cancelar','Cancelar',o.id,'delete'):'')+(o.status==='cancelada'?btn('reabrir','Reabrir',o.id):btn('retify093','Retificar pagamento',o.id));
  return `<tr${o.status==='cancelada'?' class="row-canceled"':''}><td>${esc(num(o))}</td><td>${esc(new Date(o.date).toLocaleDateString('pt-BR'))}</td><td>${esc(o.client)}</td><td class="enc-items">${o.items.map(i=>`${i.quantity}× ${esc(i.name)}${o.identityAudit1584?.some(a=>a.links.some(l=>l.to===i.productId))?`<br><small>Vinculado: ${esc(productById(i.productId)?.code||'')}</small>`:''}`).join('<br>')}</td><td>${money(o.total)}${hasFullAccess()?`<br><small>Custo contratado: ${o.items.every(i=>Number(i.cost)>0)?money(o.items.reduce((n,i)=>n+Number(i.cost)*Number(i.quantity),0)):'A conferir'}${o.items.every(i=>i.contractCostConfirmed)?'':' · histórico a conferir'}</small>${o.costAudit157?`<br><small>Desvio PEPS na entrega: ${money(o.costAudit157.difference)} (real ${money(o.costAudit157.actual)})</small>`:''}`:''}${o.status==='entregue'&&o.deliveredAt?`<br><small>Entrega: ${esc(brDate(localDateKey(o.deliveredAt)))}</small>`:''}</td><td>${money(paidOf(o))}${pays?`<br><small>${pays}</small>`:''}</td><td><b>${o.status==='aberta'?money(restOf(o)):'—'}</b></td><td>${o.eta?esc(brDate(o.eta)):'—'}</td><td class="sale-status">${pill(o)}</td><td>${actions}</td></tr>`;
 }).join('')||'<tr><td colspan="10" class="cart-empty">Nenhuma encomenda encontrada.</td></tr>';
}
$('encFiltro').addEventListener('change',render);$('encBusca').addEventListener('input',render);
$('encLista').addEventListener('click',e=>{
 const b=e.target.closest('[data-enc-act]');if(!b)return;
 const o=list().find(x=>x.id===b.dataset.encId);if(!o)return;
 const full=()=>{if(hasFullAccess())return true;toast('Seu perfil não tem permissão para esta ação.',true);return false;};
 switch(b.dataset.encAct){
  case 'pdf':pdf(o);break;
  case 'retify093':window.ckr093Open('order',o.id);break;
  case 'entregar':if(o.status==='aberta')load(o,true);break;
  case 'pagar':if(o.status==='aberta')openPay(o);break;
  case 'vincular':if(full()&&o.status==='aberta')openLinks1584(o);break;
  case 'editar':if(full()&&o.status==='aberta'){if(o.paymentCorrection093)toast('Encomenda retificada: utilize Retificar pagamento. Outras alterações exigem revisão específica.',true);else load(o,false);}break;
  case 'cancelar':
   if(!full()||o.status!=='aberta')break;
   if(!confirm(`Cancelar a encomenda ${num(o)} de ${o.client}?`+(paidOf(o)>0?`\n\nO cliente já pagou ${money(paidOf(o))}. Combine a devolução com ele, se for o caso. Esse valor sai do Caixa do sistema ao cancelar.`:'')))break;
   o.status='cancelada';o.canceledAt=new Date().toISOString();window.ckr154OrderCanceled?.(o);if(pending&&pending.id===o.id)pending=null;
   if(saveData())toast('Encomenda cancelada.');break;
  case 'reabrir':if(full()){o.status='aberta';o.canceledAt='';window.ckr154OrderReopened?.(o);if(saveData())toast('Encomenda reaberta.');}break;
 }
});
$('vendaEncomenda').addEventListener('change',()=>{renderVendaProdutoSelect();$('vendaBuscaProduto').value='';$('vendaProduto').value='';sync();updateSalePreview();});
$('cancelarEncVenda').addEventListener('click',()=>{pending=null;renderVendaProdutoSelect();sync();toast('Encomenda desvinculada. O carrinho continua como está.');});

// Usado pelo extrato do Caixa: abre a encomenda em aberto para edição.
window.ckrEncomendaEdit=function(eid){
 if(!hasFullAccess()){toast('Seu perfil não tem permissão para editar encomendas.',true);return;}
 const o=list().find(x=>x.id===eid);if(!o){toast('Encomenda não encontrada.',true);return;}
 if(o.status!=='aberta'){toast('Esta encomenda já foi entregue ou cancelada. Edite a venda gerada.',true);return;}
 load(o,false);
};

// ---------- integração ----------
const baseRenderAll=window.renderAll;
window.renderAll=function(){baseRenderAll();render();try{sync(true);}catch(_){}};
// Atualiza as ações da encomenda quando a sessão troca de perfil, inclusive
// quando o módulo renderizou inicialmente antes da autenticação.
new MutationObserver(()=>render()).observe(document.body,{attributes:true,attributeFilter:['data-ckr-role']});
render();sync(true);
})();
