/* Conceito release 159.1.2 */
(function(W){'use strict';
const clone=x=>JSON.parse(JSON.stringify(x)), card=p=>[PM.CREDIT,PM.DEBIT,PM.BLU].includes(p?.method), cents=n=>Math.round(Number(n)*100), r=n=>cents(n)/100;
const sig=p=>[p.method,Number(p.amount),p.responsible||'',Number(p.installments||1),p.responsible==='fabrica'?'':p.brand||'',p.method===PM.BLU&&p.responsible!=='fabrica'?p.extended!==false:null];
W.ckr093CardSignature=ps=>JSON.stringify(ps.filter(card).map(sig));
const fail=m=>{throw Error(m);}, valid=n=>n!==null&&n!==undefined&&n!==''&&Number.isFinite(Number(n));
function context(db,kind,key){
 let order=kind==='order'?(db.preorders||[]).find(o=>o.id===key):null;
 if(kind==='order'&&(!order||!['aberta','entregue'].includes(order.status)))fail('Encomenda não disponível.');
 let sid=kind==='sale'?key:order.saleId, ms=sid?(db.movements||[]).filter(m=>m.type==='venda'&&(m.saleId||m.id)===sid):[];
 if(sid&&(!ms.length||ms.some(m=>m.canceled)))fail('Venda indisponível ou cancelada.');
 if(sid){const linked=(db.preorders||[]).filter(o=>o.saleId===sid&&o.status==='entregue');if(linked.length>1)fail('Mais de uma encomenda vinculada.');order=linked[0]||order;}
 const open=order?.status==='aberta', ps=open?order.payments:ms[0]?.payments;
 if(!Array.isArray(ps)||!ps.some(card))fail('Não há pagamento de cartão para retificar.');
 if(ms.some(m=>JSON.stringify(m.payments)!==JSON.stringify(ps)))fail('Pagamentos divergentes entre itens. Solicite auditoria.');
 if(sid&&(db.movements||[]).some(m=>!m.canceled&&m.type==='devolucao'&&m.saleId===sid))fail('Venda com devolução: exige conciliação específica.');
 const day=localDateKey(open?order.date:ms[0].date),total=open?Number(order.total):r(ms.reduce((a,m)=>a+Number(m.total),0));
 if(!(total>0)||!day||day>todayISO())fail('Data ou valor inválido.');
 if(!open&&ms.some(m=>!valid(m.costTotal)||Number(m.costTotal)<0))fail('CMV histórico não disponível.');
 if(!open&&cents(ps.reduce((a,p)=>a+Number(p.amount),0))!==cents(total))fail('Total de pagamentos divergente da venda.');
 return {order,open,sid,ms,ps,day,total,client:open?order.client:ms[0].client};
}
function guard(db,c,i){const p=c.ps[i];if(!card(p)||!(Number(p.amount)>0))fail('Selecione um cartão válido.');
 const orderIndex=c.open?i:p.preorderPaymentKey&&c.order?(c.order.payments||[]).findIndex((_,j)=>p.preorderPaymentKey==='enc-'+c.order.id+'-'+j):-1;
 if(p.preorderPaymentKey&&!c.open&&orderIndex<0)fail('Origem do pagamento antecipado não localizada.');
 if(orderIndex>=0&&!c.open&&!samePrepaidPayment(p,c.order.payments[orderIndex]))fail('Pagamento da encomenda diverge da venda. Solicite auditoria.');
 const d=localDateKey(c.open?(p.date||c.day):(p.paidDate||c.day));
 if(!d||d>todayISO())fail('Data do pagamento inválida.');
 for(const x of [d,c.day,c.order&&localDateKey(c.order.date)].filter(Boolean))if(db.settings?.accounts153?.locks?.[x.slice(0,7)])fail('Competência encerrada. Reabra antes de retificar.');
 if(db.cashConfig?.start&&d<db.cashConfig.start)fail('Pagamento anterior ao início do caixa: exige auditoria histórica.');
 const prefix=c.open?'enc-'+c.order.id+'-'+i+':0:':p.preorderPaymentKey?p.preorderPaymentKey+':0:':c.sid+(d===c.day?'':'@'+d)+':'+i+':';
 if(Object.keys(db.cashConfig?.parcelas||{}).some(k=>k.startsWith(prefix)))fail('Existem parcelas ajustadas manualmente. Restaure o padrão após conferir o extrato antes de retificar.');
 if((db.factoryOrders||[]).some(o=>(o.installments||[]).some(x=>x.paid&&(x.payment?.agendaRecebiveis||[]).some(y=>String(y.pkey).startsWith(prefix)))))fail('Recebíveis já utilizados em conciliação da Agenda BLU. Regularize a conciliação primeiro.');
 return {orderIndex,d};
}
function prepare(db,kind,key,i,opts){const c=context(db,kind,key),g=guard(db,c,i),p=c.ps[i],n=Number(opts.installments),owner=opts.responsible,brand=opts.brand;
 if(!['fabrica','loja'].includes(owner)||!Number.isInteger(n)||n<1||n>maxInstallments(p.method)||p.method===PM.DEBIT&&n!==1||owner==='loja'&&!Object.hasOwn(BRAND_NAMES,brand))fail('Confira responsável, parcelas e bandeira.');
 const next={...p,responsible:owner,installments:p.method===PM.DEBIT?null:n,brand:owner==='fabrica'?null:brand,extended:p.method===PM.BLU&&owner==='loja'?opts.extended!==false:null};
 if(JSON.stringify(sig(p))===JSON.stringify(sig(next)))fail('Nenhuma alteração de pagamento.');
 const feeRate=owner==='fabrica'?0:Number(opts.rate),pct=owner==='fabrica'?Number(opts.rate):0;
 if(!valid(opts.rate)||!Number.isFinite(feeRate)||!Number.isFinite(pct)||feeRate<0||feeRate>=100||pct<0||pct>100)fail('Confira a taxa ou o percentual de crédito conforme comprovante.');
 next.feeRate=feeRate;next.fee=r(Number(p.amount)*feeRate/100);next.factoryCredit=r(Number(p.amount)*pct/100);
 const inferred=c.open&&p.responsible==='fabrica'&&(!valid(p.fee)||!valid(p.factoryCredit));const historical=inferred?enrichPayment(p):p;
 const oldFee=valid(historical.fee)?Number(historical.fee):NaN,oldCredit=valid(historical.factoryCredit)?Number(historical.factoryCredit):NaN;
 if(!Number.isFinite(oldFee)||!Number.isFinite(oldCredit))fail('Taxa ou crédito original ausente. Solicite auditoria.');
 const pays=c.ps.map((x,j)=>j===i?next:clone(x));
 if(pays.some(x=>!valid(x.amount)||!valid(x.fee)||!valid(x.factoryCredit)))fail('Há pagamentos sem valores financeiros históricos. Solicite auditoria.');
 const fee=r(pays.reduce((a,x)=>a+Number(x.fee),0)),credit=r(pays.reduce((a,x)=>a+Number(x.factoryCredit),0));
 const fabAmount=pays.filter(x=>card(x)&&x.responsible==='fabrica').reduce((a,x)=>a+Number(x.amount),0),frac=fabAmount/c.total;
 let af=0,ac=0;const fin=c.ms.map((m,j)=>{const L=Number(m.total),last=j===c.ms.length-1,f=last?r(fee-af):r(fee*L/c.total),cr=last?r(credit-ac):r(credit*L/c.total);af+=f;ac+=cr;return {fee:f,factoryCredit:cr,profit:r(L-cr-Number(m.costTotal)*(1-frac)-f)};});
 // Preserve original commercial approval, but expose revised historical contribution from the fee delta.
 const policies=[...c.ms.map(m=>m.policy155),c.order?.policy157].filter(Boolean),policy=policies[0]||c.order?.quote154?.condition?.policy155;
 const previousMargin=c.ms[0]?.paymentCorrection093?.margin??c.order?.paymentCorrection093?.margin??policy?.margin;const margin=valid(previousMargin)?Number(previousMargin)+(oldFee-next.fee)/c.total:null;
 return {c,g,p,next,pays,fin,fee,credit,margin,oldFee,oldCredit,inferred};
}
function apply(db,t,by,why){if(!by||!why.trim())fail('Autorização e justificativa obrigatórias.');const {c,g,p,next,pays,fin}=t;
 const beforePolicy=c.ms[0]?.policy155||c.order?.policy157||c.order?.quote154?.condition?.policy155||null;
 const event={id:id(),at:new Date().toISOString(),operator:currentUserName(),authorizedBy:by,reason:why.trim().slice(0,500),saleId:c.sid||null,orderId:c.order?.id||null,paymentIndex:c.ps.indexOf(p),paymentDate:g.d,before:clone(p),after:clone(next),originalPolicy:clone(beforePolicy),revisedMargin:t.margin,policyReviewRequired:!!beforePolicy,originalValuesInferred:t.inferred,feeDelta:r(next.fee-t.oldFee),creditDelta:r(next.factoryCredit-t.oldCredit)};
 const stamp={at:event.at,by,eventId:event.id,margin:t.margin,policyReviewRequired:!!beforePolicy};
 if(c.open)c.order.payments=clone(pays);
 else{c.ms.forEach((m,j)=>{m.payments=clone(pays);Object.assign(m,fin[j]);m.paymentCorrection093=stamp;m.details=String(m.details||'').split(' · ').map(x=>x.startsWith('Pagamentos:')?'Pagamentos: '+pays.map(payLabel).join(' | '):x).join(' · ');});
 if(g.orderIndex>=0){const orig=c.order.payments[g.orderIndex];const {preorderPaymentKey,paidDate,...fields}=next;c.order.payments[g.orderIndex]={...orig,...fields,date:orig.date,id:orig.id,by:orig.by};}}
 if(c.order)c.order.paymentCorrection093=stamp;
 (db.paymentCorrections093||(db.paymentCorrections093=[])).push(event);return event;
}
function open(kind,key){let initial;try{if(!currentUserName()||W.ckrSaveLocked)fail('Operação indisponível.');if(editingSale||W.ckrEncomendaEntregaId?.())fail('Saia da edição ou da entrega e abra a retificação na origem.');initial=context(data,kind,key);}catch(e){return toast(e.message,true);}
 const dlg=document.createElement('dialog');dlg.className='ckr159-retify';dlg.setAttribute('aria-labelledby','ckr159RetifyTitle');
 const records=(hasFullAccess()?data.paymentCorrections093||[]:[]).filter(a=>initial.sid&&a.saleId===initial.sid||initial.order&&a.orderId===initial.order.id);
 dlg.innerHTML=`<form class="r159-form"><header class="r159-header"><div><span class="r159-kicker">CORREÇÃO FINANCEIRA</span><h2 id="ckr159RetifyTitle">Retificar pagamento</h2><p>${esc(initial.client||'Cliente')} · ${esc(money(initial.total))} · ${esc(brDate(initial.day))}</p></div><button type="button" class="r159-close" aria-label="Fechar" data-cancel>×</button></header><div class="r159-scroll"><div class="r159-columns"><section class="r159-card"><span class="r159-kicker">01 · REGISTRO ORIGINAL</span><label ${initial.ps.filter(card).length===1?'hidden':''}>Pagamento a corrigir<select name="idx">${initial.ps.map((p,i)=>card(p)?`<option value="${i}">${esc(payLabel(p))}</option>`:'').join('')}</select></label><div class="r159-original" data-original></div><p class="r159-muted">Valor contratado, estoque, data e nota fiscal não serão alterados.</p></section><section class="r159-card"><span class="r159-kicker">02 · CORREÇÃO</span><label>Responsável pelo cartão<select name="owner"><option value="fabrica">Fábrica (Blu)</option><option value="loja">Loja</option></select></label><div class="r159-fields"><label>Parcelas<input name="n" type="number" inputmode="numeric" min="1" max="21" required></label><label data-brand>Bandeira<select name="brand"><option value="vm">Visa/Master</option><option value="ae">Amex/Elo</option></select></label></div><label class="r159-check" data-extended><input type="checkbox" name="extended" checked> Taxa extra de parcelamento (link Blu)</label><label><span data-rate-label></span><input name="rate" type="number" inputmode="decimal" min="0" max="100" step="0.0001" required></label><p class="r159-muted">Confira o percentual com o comprovante. A sugestão pode usar a tabela atual.</p></section></div><section class="r159-card r159-impact"><span class="r159-kicker">03 · IMPACTO DA CORREÇÃO</span><div data-preview aria-live="polite"></div></section><section class="r159-card"><span class="r159-kicker">04 · AUTORIZAÇÃO</span><div class="r159-fields r159-auth"><label>Justificativa<textarea name="why" required maxlength="500" rows="3" placeholder="Motivo da correção"></textarea></label><label>Senha individual do administrador<input name="password" type="password" autocomplete="off" required placeholder="Senha do autorizador"></label></div><p class="r159-muted">A sessão atual será preservada. Ajustes e transferências manuais não serão alterados.</p></section>${records.length?`<details class="r159-card"><summary>Histórico (${records.length})</summary>${records.map(a=>`<p>${esc(a.at)} · ${esc(a.authorizedBy)}<br>${esc(payLabel(a.before))} → ${esc(payLabel(a.after))}<br>${esc(a.reason)}</p>`).join('')}</details>`:''}</div><footer class="r159-footer"><p data-error role="alert"></p><div class="r159-actions"><button type="button" class="button button-light" data-cancel>Cancelar</button><button type="submit" class="button button-primary">Autorizar e retificar</button></div></footer></form>`;
 document.body.append(dlg);const f=dlg.querySelector('form'),e=f.elements,preview=dlg.querySelector('[data-preview]'),error=dlg.querySelector('[data-error]');
 const opt=()=>({responsible:e.owner.value,installments:Number(e.n.value),brand:e.brand.value,extended:e.extended.checked,rate:e.rate.value});

 function suggested(){const p=initial.ps[Number(e.idx.value)],owner=e.owner.value;e.brand.disabled=owner==='fabrica';dlg.querySelector('[data-brand]').hidden=e.brand.disabled;dlg.querySelector('[data-brand]').parentElement.classList.toggle('r159-single',e.brand.disabled);e.n.disabled=p.method===PM.DEBIT;e.extended.disabled=p.method!==PM.BLU||owner==='fabrica';dlg.querySelector('[data-extended]').hidden=e.extended.disabled;e.n.max=maxInstallments(p.method);dlg.querySelector('[data-rate-label]').textContent=owner==='fabrica'?'Crédito com a fábrica (%)':'Taxa efetiva do cartão (%)';const v=owner==='fabrica'?(p.responsible==='fabrica'&&valid(p.factoryCredit)?Number(p.factoryCredit)/Number(p.amount)*100:getSettings().factoryCreditPct):p.responsible==='loja'&&Number(p.installments||1)===Number(e.n.value)&&p.brand===e.brand.value&&(p.extended!==false)===e.extended.checked&&valid(p.feeRate)?Number(p.feeRate):enrichPayment({method:p.method,responsible:owner,brand:e.brand.value,installments:Number(e.n.value),extended:e.extended.checked,amount:p.amount}).feeRate;e.rate.value=Number(v.toFixed(4));}
 function reset(){const p=initial.ps[Number(e.idx.value)];e.owner.value=p.responsible==='fabrica'?'fabrica':'loja';e.n.value=p.method===PM.DEBIT?1:p.installments||1;e.brand.value=p.brand||'vm';e.extended.checked=p.extended!==false;suggested();draw();}
 function draw(){const p=initial.ps[Number(e.idx.value)];dlg.querySelector('[data-original]').innerHTML=`<strong>${esc(money(p.amount))}</strong><span>${esc(payLabel(p))}</span>`;const submit=f.querySelector('[type=submit]');try{const t=prepare(data,kind,key,Number(e.idx.value),opt());const oldBlu=t.p.responsible==='fabrica'?r(Number(t.p.amount)-t.oldCredit):0,newBlu=t.next.responsible==='fabrica'?r(Number(t.next.amount)-t.next.factoryCredit):0;const line=(label,a,b)=>`<div class="r159-impact-row"><span>${esc(label)}</span><span>${esc(money(a))} → <b>${esc(money(b))}</b></span></div>`;preview.dataset.valid='yes';preview.innerHTML=`<p class="r159-change">${esc(payLabel(t.p))} → ${esc(payLabel(t.next))}</p>`+(hasFullAccess()?line('Taxa',t.oldFee,t.next.fee)+line('Crédito da fábrica',t.oldCredit,t.next.factoryCredit)+line('Caixa Blu (fábrica)',oldBlu,newBlu)+(t.inferred?'<p class="r159-muted">Valores originais estimados; confira o extrato.</p>':'')+(t.margin!==null?`<p class="r159-muted">Margem histórica estimada: ${(100*t.margin).toFixed(2)}%. Requer revisão gerencial.</p>`:''):'<p class="r159-muted">O gestor deve conferir o comprovante. Dados internos ficam reservados ao perfil administrativo.</p>');submit.disabled=false;return t;}catch(ex){preview.dataset.valid='no';preview.textContent=ex.message;submit.disabled=true;return null;}}
 e.idx.onchange=reset;for(const x of [e.owner,e.n,e.brand,e.extended])x.onchange=()=>{suggested();draw();};e.rate.oninput=draw;reset();
 dlg.querySelectorAll('[data-cancel]').forEach(b=>b.onclick=()=>dlg.close());dlg.addEventListener('close',()=>{e.password.value='';dlg.remove();});
 const original=JSON.stringify(initial.ps);let busy=false;
 f.onsubmit=ev=>{ev.preventDefault();if(busy)return;error.textContent='';const pw=e.password.value;e.password.value='';try{if(!e.why.value.trim())fail('Informe a justificativa.');const t=prepare(data,kind,key,Number(e.idx.value),opt());if(JSON.stringify(t.c.ps)!==original)fail('Pagamento mudou. Reabra a retificação.');if(W.ckrSaveLocked||W.ckrStorageCorrompido)fail('Gravação bloqueada.');const auth=W.ckr093VerifyPassword?.(pw);if(!auth?.by)fail(auth?.error||'Autorização indisponível.');busy=true;const backup=clone(data);try{apply(data,t,auth.by,e.why.value);if(!saveData()){data=backup;fail('Não foi possível salvar. Confira antes de repetir.');}}catch(ex){data=backup;throw ex;}dlg.close();toast('Pagamento retificado. Confira Caixa, Agenda e crédito da fábrica.');}catch(ex){error.textContent=ex.message;busy=false;}};
 dlg.showModal();}
W.ckr093Open=open;
const findBtn=typeof document!=='undefined'&&document.getElementById('ckr093FindSale');if(findBtn)findBtn.onclick=()=>{const key=prompt('Informe o código exato da venda (consta no recibo ou em Movimentações).',lastReceipt?.id||'');if(key?.trim())open('sale',key.trim());};
// Funções puras expostas somente para o roteiro de testes quando solicitado no ambiente isolado.
if(W.__ckr093Test)W.__ckr093Test={context,guard,prepare,apply};
})(window);
