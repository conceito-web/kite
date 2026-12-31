/* Conceito release 160.6.2.2 */
/* Conceito release 160.6.2.2 */
'use strict';
// Conceito: Despesas, lucro líquido, gráficos financeiros, previsão de gastos.
// Usa as funções e dados do app.js (data, money, saveData, localDateKey, shortMoney, ...).
// Lucro líquido = Total de Recebimentos (o que efetivamente entrou, pelas regras do Caixa) − despesas e pagamentos a fornecedores efetivamente pagos (regime de caixa, sem CMV).
// Catálogo de itens (data.expenseCatalog): a Descrição da despesa é um item do catálogo; o item define a linha da DRE e a competência padrão.
(function(){
const $=x=>document.getElementById(x), r2=n=>Math.round(Number(n||0)*100)/100;
const diag=window.ckrDespesasModuloEstado=window.ckrDespesasModuloEstado||{carregado:false,inicializado:false,erro:''};
diag.carregado=true;diag.versao=147;diag.inicializado=false;diag.erroInicial='';
function finError(err){
 const msg=String(err&&err.message||err||'Falha desconhecida');diag.erro=msg;
 const box=$('finCarregamentoAviso');
 if(box){box.hidden=false;box.style.display='block';box.textContent='Não foi possível atualizar os indicadores de despesas. Os registros NÃO foram modificados. Detalhe técnico: '+msg;}
 for(const id of ['finOpenOver53','finOpenUndated532']){const el=$(id);if(el)el.hidden=true;}
 ['finDesp','finPagas','finPend','finToday532','finNoDate532','finVenc2','finOtherOut53'].forEach(k=>{const e=$(k);if(e)e.textContent='Indisponível';});
 console.error('[Conceito / despesas] Erro ao atualizar o módulo:',err);
}

const DEFAULT_CATS=[
 ['Fixas','Aluguel, internet, contador'],
 ['Consumo','Energia, água, telefone'],
 ['Pessoal','Salários, encargos, comissões'],
 ['Operacionais','Entregas, combustível, manutenção'],
 ['Marketing','Instagram, anúncios, divulgação'],
 ['Financeiras','Tarifas bancárias, juros (a taxa de cartão já está no lucro das vendas)'],
 ['Fornecedores','Pagamentos de mercadorias já compradas (não entram novamente na DRE)'],
 ['Impostos','Impostos sobre vendas e outras obrigações (se já não estiverem no custo)'],
 ['Retiradas particulares','Pagamentos familiares assumidos pelos sócios, fora da DRE'],
 ['Outras','Materiais, reparos e gastos diversos']
];
const METHODS=['Não informada','Dinheiro','Pix','Cartão de débito','Cartão de crédito','Boleto','Transferência','Débito automático','Outro'];
const DEFAULT_ACCOUNTS=[
 ['Nubank',['Poupança','Jurídica']],
 ['Itaú',['Poupança CA*','Poupança CA','Poupança CE','Poupança AN']]
];
const SEP=' — ';
const FORNECEDOR_ITEM='it_quitacao_mercadorias';
const FAB_CAT='Pagamentos à fábrica';   // parcelas de pedidos à fábrica pagas (vêm de Pedidos à fábrica; não passam pela DRE)
// Contas do Conceito caixa (value 'caixa:<chave>'): despesa PAGA com uma delas sai do saldo da conta.
const CAIXA=[['caixa:blu','BLU'],['caixa:nubank','Nubank'],['caixa:dinheiro','Dinheiro físico'],['caixa:agenda','Agenda BLU']];
const isCaixa=a=>String(a||'').indexOf('caixa:')===0;
const PALETTE=['#3468f5','#1b9b6b','#e89b3b','#8c6be8','#d74b55','#14a3b8','#c2569e','#7a8699','#9bb23a','#e5733d'];
const MES=['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
const list=()=>data.expenses||(data.expenses=[]);
const cfg=()=>data.settings||(data.settings={});
let editId=null,catSig='',compManual=false,legacyText='',lateFeeDraft=null;

// ---------- catálogo de itens de despesa ----------
// Item = {id (código estável), name, category, line (linha da DRE), comp ('pag' mês do pagamento | 'ant' mês anterior), active}.
// O nome pode mudar sem quebrar o histórico: a despesa guarda o id do item. Item que sai de uso é desativado, nunca apagado.
const CAT_DEFAULTS=[
 ['it_simples','Simples Nacional (DAS)','Impostos','simples','ant'],
 ['it_gps','GPS','Impostos','gps','ant'],
 ['it_fgts_f','FGTS (fixo)','Impostos','fgtsF','ant'],
 ['it_fgts_op','FGTS (vendas)','Impostos','fgtsOp','ant'],
 ['it_iptu','IPTU/TMRSD','Impostos','iptu','pag'],
 ['it_alvara','Alvará e taxas','Impostos','iptu','pag'],
 ['it_juros_imp','Juros e multa de impostos','Impostos','jurosPassivos','pag'],
 ['it_parcel_imp','Parcelamento de impostos','Impostos','ignorar','pag'],
 ['it_comissao','Comissão','Pessoal','comissao','pag'],
 ['it_prolabore','Pró-labore','Pessoal','salariosF','pag'],
 ['it_13','13º salário','Pessoal','salariosF','pag'],
 ['it_ferias','Férias','Pessoal','salariosF','pag'],
 ['it_aluguel','Aluguel','Fixas','aluguel','pag'],
 ['it_contab','Serviços contábeis','Fixas','contabeis','ant'],
 ['it_nfce','Solução NF-CE','Fixas','nfce','pag'],
 ['it_servprof','Serviços profissionais','Fixas','servprof','pag'],
 ['it_energia','Energia','Consumo','energia','ant'],
 ['it_agua','Água e esgoto','Consumo','agua','ant'],
 ['it_telefone','Telefone e internet','Consumo','telefone','ant'],
 ['it_frete','Frete e entregas','Operacionais','frete','pag'],
 ['it_comb','Combustível e manutenção','Operacionais','outras','pag'],
 ['it_propaganda','Propaganda e publicidade','Marketing','propaganda','pag'],
 ['it_tarifas','Tarifas bancárias','Financeiras','despBancarias','pag'],
 ['it_juros_pagos','Juros pagos','Financeiras','jurosPassivos','pag'],
 ['it_desc_conc','Descontos concedidos','Financeiras','descontosConc','pag'],
 ['it_material','Material de consumo','Outras','material','pag'],
 ['it_quitacao_mercadorias','Quitação de compra de mercadorias (sem nova despesa na DRE)','Fornecedores','ignorar','pag'],
 ['it_devolucao','Devolução de venda','Outras','devolucoes','pag'],
 ['it_outras','Outras despesas','Outras','outras','pag']
];
function seedCatalog(){
 const now=new Date().toISOString();
 data.expenseCatalog=CAT_DEFAULTS.map(([id,name,category,line,comp])=>({id,name,category,line,comp,active:true,createdAt:now}));
 // O carregamento nao grava a base automaticamente; catalogo e salvo apenas ao confirmar uma operacao.
}
const RETIRADA_ITEM='it_retiradas_socios';
const catalog=()=>{if(!Array.isArray(data.expenseCatalog))seedCatalog();const all=data.expenseCatalog;if(!all.some(x=>x.id===RETIRADA_ITEM))all.push({id:RETIRADA_ITEM,name:'Retiradas particulares dos sócios',category:'Retiradas particulares',line:'retiradasSocios',comp:'pag',reserveClass:'none',active:true,createdAt:new Date().toISOString()});return all;};
const itemById=i=>i?(catalog().find(x=>x.id===i)||null):null;
const byNamePt=(a,b)=>String(a.name).localeCompare(String(b.name),'pt-BR');
// Migração aditiva: oferece o novo item também em bases que já possuem catálogo.
// Preserva os itens existentes e não grava dados no carregamento.
function ensureSupplierItem(){
 const all=catalog();
 if(all.some(x=>x.id===FORNECEDOR_ITEM))return;
 const spec=CAT_DEFAULTS.find(x=>x[0]===FORNECEDOR_ITEM);
 if(spec)all.push({id:spec[0],name:spec[1],category:spec[2],line:spec[3],comp:spec[4],active:true,createdAt:new Date().toISOString()});
}

// ---------- utilidades ----------
function cats(){
 const base=DEFAULT_CATS.map(c=>c[0]),extra=cfg().expenseCats||[],used=list().map(e=>e.category).filter(Boolean),fromCat=catalog().map(i=>i.category).filter(Boolean);
 return [...new Set([...base,...extra,...fromCat,...used])];
}
// ---------- contas de origem do dinheiro ----------
function accountList(){
 const map=new Map();
 DEFAULT_ACCOUNTS.forEach(([b,cs])=>map.set(b,[...cs]));
 const add=v=>{const i=String(v||'').indexOf(SEP);if(i<1)return;const b=v.slice(0,i),c=v.slice(i+SEP.length);if(!map.has(b))map.set(b,[]);if(!map.get(b).includes(c))map.get(b).push(c);};
 (cfg().expenseAccounts||[]).forEach(add);list().forEach(x=>{add(x.account);(x.payments||[]).forEach(p=>add(p.account));});
 return map;
}
function accountOptions(){
 return '<option value="">Não informar</option><optgroup label="Conceito caixa (desconta do saldo)">'+CAIXA.map(([v,n])=>`<option value="${v}">${esc(n)}</option>`).join('')+'</optgroup>'+[...accountList()].map(([b,cs])=>`<optgroup label="${esc(b)}">${cs.map(c=>`<option value="${esc(b+SEP+c)}">${esc(b)}: ${esc(c)}</option>`).join('')}</optgroup>`).join('');
}
// Campo "Saiu de qual conta?" da Nova despesa: só as 4 contas do Conceito caixa (Pedidos à fábrica continua usando accountOptions)
function expenseAccountOptions(){
 return '<option value="">Selecione a conta</option>'+CAIXA.map(([v,n])=>`<option value="${v}">${esc(n)}</option>`).join('');
}
function syncAccounts(){
 const opts=expenseAccountOptions();
 document.querySelectorAll('#finPagtos .pg-c').forEach(sel=>{const cur=sel.value;sel.innerHTML=opts;if([...sel.options].some(o=>o.value===cur))sel.value=cur;});
}
// ---------- formas de pagamento (uma despesa pode ser paga de várias formas/contas) ----------
// x.payments = [{method,account,amount}]. Despesas antigas (só x.method/x.account) viram 1 pagamento.
function payList(x){
 if(Array.isArray(x.payments)&&x.payments.length)return x.payments;
 return [{method:x.method||'',account:x.account||'',amount:Number(x.amount||0)}];
}
const payRowHtml=()=>`<div class="fin-pag-row ux53-pay"><label class="field">Conta de origem<select class="pg-c">${expenseAccountOptions()}</select></label><details class="ux53-method"><summary>Forma de pagamento (opcional)</summary><label class="field">Forma<select class="pg-m">${METHODS.map(m=>`<option>${esc(m)}</option>`).join('')}</select></label></details><label class="field pg-vbox">Valor (R$)<input class="pg-v" type="text" inputmode="numeric" placeholder="0,00"></label><button class="button button-light pg-rm" type="button" title="Remover esta forma">✕</button></div>`;
const fmtIn=v=>Number(v||0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
function addPayRow(p){
 const box=$('finPagtos');box.insertAdjacentHTML('beforeend',payRowHtml());
 const row=box.lastElementChild;
 if(p){const method=row.querySelector('.pg-m');if(p.method&&!METHODS.includes(p.method))method.add(new Option(p.method,p.method));method.value=p.method||METHODS[0];if(p.method&&p.method!==METHODS[0])row.querySelector('.ux53-method').open=true;{const sc=row.querySelector('.pg-c');sc.value=p.account||'';if(p.account&&sc.value!==p.account){const op=document.createElement('option');op.value=p.account;op.textContent=accLabel(p.account);sc.appendChild(op);sc.value=p.account;}}row.querySelector('.pg-v').value=p.amount>0?fmtIn(p.amount):'';}
 bindMoneyMask(row.querySelector('.pg-v'));
 return row;
}
function setPays(arr){
 $('finPagtos').innerHTML='';
 (arr&&arr.length?arr:[{method:METHODS[0],account:'',amount:0}]).forEach(addPayRow);
 payLayout();
}
function payLayout(){
 const rows=[...document.querySelectorAll('#finPagtos .fin-pag-row')];
 rows.forEach(r=>r.classList.toggle('single',rows.length===1));
 paySum();
}
function resolveMethod53(method,account){return (!method||method==='Não informada')?(account==='caixa:dinheiro'?'Dinheiro':'Não informada'):method;}
function readPays(){
 return [...document.querySelectorAll('#finPagtos .fin-pag-row')].map(r=>({method:resolveMethod53(r.querySelector('.pg-m').value,r.querySelector('.pg-c').value),account:r.querySelector('.pg-c').value,amount:r2(parseMoneyInput(r.querySelector('.pg-v').value))}));
}
function paySum(){
 const el=$('finPagSoma'),rows=document.querySelectorAll('#finPagtos .fin-pag-row');
 if(!el)return;
 if(rows.length<2){el.textContent='';el.className='fin-pag-soma';return;}
 const tot=r2(parseMoneyInput($('finValor').value)),sum=r2(readPays().reduce((n,p)=>n+p.amount,0)),dif=r2(tot-sum);
 if(Math.abs(dif)<0.005){el.textContent=`Soma confere: ${money(sum)}`;el.className='fin-pag-soma ok';}
 else{el.textContent=dif>0?`Falta distribuir ${money(dif)} (total ${money(tot)})`:`Passou ${money(-dif)} do total ${money(tot)}`;el.className='fin-pag-soma bad';}
}
function onAddPay(){
 const rows=document.querySelectorAll('#finPagtos .fin-pag-row'),tot=r2(parseMoneyInput($('finValor').value));
 if(rows.length>=6){toast('No máximo 6 formas de pagamento por despesa.',true);return;}
 const row=addPayRow({method:METHODS[0],account:'',amount:0});
 if(rows.length===1&&tot>0){   // 1ª vez que divide: metade em cada, ajustável
  const a=r2(tot/2),first=rows[0].querySelector('.pg-v');first.value=fmtIn(a);row.querySelector('.pg-v').value=fmtIn(r2(tot-a));
 }
 payLayout();
}
function onPagClick(ev){
 const b=ev.target.closest('.pg-rm');if(!b)return;
 b.closest('.fin-pag-row').remove();payLayout();
}
function newAccount(){
 if(denied())return;
 const v=(prompt('Nova conta. Escreva Banco: Conta\nEx.: Inter: Jurídica')||'').trim();if(!v)return;
 const i=v.indexOf(':');if(i<1||!v.slice(i+1).trim()){toast('Use o formato Banco: Conta (ex.: Inter: Jurídica).',true);return;}
 const val=v.slice(0,i).trim()+SEP+v.slice(i+1).trim();
 const ex=cfg().expenseAccounts||(cfg().expenseAccounts=[]);
 if(!ex.includes(val))ex.push(val);
 syncAccounts();const rs=[...document.querySelectorAll('#finPagtos .pg-c')],tg=rs.find(s=>!s.value)||rs[rs.length-1];if(tg)tg.value=val;saveData();
}
const accLabel=a=>String(a||'').startsWith('socio:')?'Prestação de contas · '+a.slice(6):isCaixa(a)?((CAIXA.find(c=>c[0]===a)||[])[1]||a):(a?a.replace(SEP,': '):'');
const hintOf=c=>(DEFAULT_CATS.find(x=>x[0]===c)||[])[1]||'Categoria criada por você.';
const colorOf=c=>{const i=cats().indexOf(c);return i<0?'#7a8699':PALETTE[i%PALETTE.length];};
function addMonths(key,n){
 const [y,m,d]=key.split('-').map(Number),t=new Date(y,m-1+n,1),last=new Date(t.getFullYear(),t.getMonth()+1,0).getDate();
 return localDateKey(new Date(t.getFullYear(),t.getMonth(),Math.min(d,last)));
}
function monthRange(off){
 const n=new Date(),a=new Date(n.getFullYear(),n.getMonth()+off,1),b=new Date(a.getFullYear(),a.getMonth()+1,0);
 return [localDateKey(a),localDateKey(b)];
}
const inR=(k,s,e)=>!!k&&(!s||k>=s)&&(!e||k<=e);
const profitOf=m=>{const p=numOrNaN(m.profit);if(Number.isFinite(p))return p;const c=numOrNaN(m.costTotal);return Number.isFinite(c)?Number(m.total||0)-c:NaN;};
const statusOf=(x,t)=>x.status==='pago'?'pago':(x.dueDate&&x.dueDate<t?'vencida':'pendente');
const pct=(v,d=1)=>Number(v||0).toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d})+'%';
const fmtAxis=v=>(v<0?'−':'')+shortMoney(Math.abs(v));
const signed=v=>(v<0?'−':'')+money(Math.abs(v));

// ---------- cálculo central ----------
function actualPending53(x){return x.status!=='pago'&&!x.canceled&&!x.voided&&x.forecast!==true;}
const pendingBucket532=(x,today)=>!x.dueDate?'undated':x.dueDate<today?'overdue':x.dueDate===today?'today':'future';
function pendingPosition53(rows,today){const out={overdue:0,today:0,future:0,undated:0};for(const x of rows.filter(actualPending53))out[pendingBucket532(x,today)]+=Number(x.amount||0);return Object.fromEntries(Object.entries({...out,upcoming:out.today+out.future}).map(([k,v])=>[k,r2(v)]));}
function reportCat53(c){const map={'pessoal':'Pessoal e encargos','impostos':'Tributos e obrigações fiscais'};return map[fold(c)]||c;}
function calc(s,e){
 // Faturamento (informativo): vendas e serviços lançados no período.
 let vendas=0;const sales=new Set();
 data.movements.forEach(m=>{
  if(m.type!=='venda'||m.canceled||!inR(localDateKey(m.date),s,e))return;
  vendas+=Number(m.total||0);sales.add(m.saleId||m.id);
 });
 (typeof window.ckrServicos==='function'?window.ckrServicos():[]).forEach(sv=>{if(!inR(localDateKey(sv.date),s,e))return;vendas+=Number(sv.amount||0);});
 // Total de Recebimentos: só o que efetivamente entrou, pelas regras do Caixa (sem CMV; crédito retido com a fábrica não entra).
 let recebido=typeof window.ckrRecebimentos==='function'?window.ckrRecebimentos(s,e):0;
 // Despesas: só as efetivamente pagas, na data do pagamento. As pendentes ficam à parte.
 let desp=0,pagas=0,pend=0,venc=0,qtd=0,fab=0,retiradas=0,socioOut=0,socioIn=0;const byCat={},today=todayISO();
 list().forEach(x=>{
  const v=Number(x.amount||0);
  if(x.status==='pago'){
   if(!inR(x.paidDate||x.date,s,e))return;
   if(!x.partner1582){desp+=v;qtd++;}pagas+=v;if(window.ckrEhRetiradaSocio?.(x))retiradas+=v;
   const c=x.category||'Outras';if(!x.partner1582)byCat[c]=(byCat[c]||0)+v;
  }else{
   if(!actualPending53(x)||!inR(x.date,s,e))return;
   pend+=v;if(x.dueDate&&x.dueDate<today)venc+=v;
  }
 });
 // Pagamentos a fornecedor (parcelas de pedidos à fábrica) pagos com dinheiro: entram aqui, não na DRE. Pagamento com crédito da fábrica não sai do caixa.
 (data.factoryOrders||[]).forEach(o=>(o.installments||[]).forEach(p=>{
  const pg=p&&p.paid&&p.payment;
  if(!pg||pg.credit||!inR(pg.date,s,e))return;
  const v=Number(p.amount||0);fab+=v;desp+=v;pagas+=v;qtd++;byCat[FAB_CAT]=(byCat[FAB_CAT]||0)+v;
 }));
 for(const x of window.ckr1582CashRows?.()||[]){if(!inR(x.date,s,e))continue;if(x.amount<0){desp-=x.amount;socioOut-=x.amount;qtd++;}else{recebido+=x.amount;socioIn+=x.amount;}}
 desp=r2(desp);
 return {vendas:r2(vendas),vendasQtd:sales.size,recebido:r2(recebido),desp,pagas:r2(pagas),pend:r2(pend),venc:r2(venc),qtd,fab:r2(fab),retiradas:r2(retiradas),socioOut:r2(socioOut),socioIn:r2(socioIn),byCat,
  liquido:r2(recebido-desp),margem:recebido>0?(recebido-desp)/recebido*100:null};
}

// ---------- gráficos (SVG) ----------
function niceStep(range,div){
 const raw=range/div,p=Math.pow(10,Math.floor(Math.log10(raw))),f=raw/p;
 return (f<=1?1:f<=2?2:f<=2.5?2.5:f<=5?5:10)*p;
}
function barChart(items,label){
 const vals=items.map(i=>i.value);
 let max=Math.max(0,...vals),min=Math.min(0,...vals);if(max===0&&min===0)max=1;
 const step=niceStep(max-min,4),top=Math.ceil(max/step-1e-9)*step,bot=Math.floor(min/step+1e-9)*step;
 const W=720,H=300,L=76,R=14,T=28,B=42,pw=W-L-R,ph=H-T-B,y=v=>T+ph-((v-bot)/(top-bot))*ph;
 let g='';const n=Math.round((top-bot)/step);
 for(let i=0;i<=n;i++){
  let v=bot+i*step;if(Math.abs(v)<step/1e6)v=0;const yy=y(v);
  g+=`<line x1="${L}" y1="${yy}" x2="${W-R}" y2="${yy}" stroke="${v===0?'#c9d1de':'#e9edf4'}" ${v===0?'':'stroke-dasharray="4 5"'}/><text x="${L-10}" y="${yy+4}" text-anchor="end" fill="#8290a5" font-size="11">${v===0?'R$ 0':esc(fmtAxis(v))}</text>`;
 }
 const slot=pw/items.length,bw=Math.min(slot*.62,110),showVal=items.length<=6;let bars='';
 items.forEach((it,i)=>{
  const cx=L+slot*i+slot/2,y0=y(0),y1=y(it.value),yt=Math.min(y0,y1),h=Math.max(Math.abs(y1-y0),it.value?2:0);
  const col=it.value<0&&it.negColor?it.negColor:it.color;
  bars+=`<rect x="${cx-bw/2}" y="${yt}" width="${bw}" height="${h}" rx="7" fill="${col}" opacity=".93"><title>${esc(it.label)}: ${esc(signed(it.value))}</title></rect>`;
  if(showVal)bars+=`<text x="${cx}" y="${it.value>=0?yt-7:yt+h+15}" text-anchor="middle" fill="#253249" font-size="11" font-weight="700">${esc(signed(it.value))}</text>`;
  bars+=`<text x="${cx}" y="${H-15}" text-anchor="middle" fill="#74839a" font-size="${items.length>6?10:12}">${esc(it.label)}</text>`;
 });
 return `<svg class="fin-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">${g}${bars}</svg>`;
}

// ---------- renderização ----------
function period(){return {s:$('finDe').value,e:$('finAte').value};}
function setPreset(p){
 const n=new Date();let s='',e='';
 if(p==='mes'){const r=monthRange(0);s=r[0];e=r[1];}
 else if(p==='anterior'){const r=monthRange(-1);s=r[0];e=r[1];}
 else if(p==='3m'){s=monthRange(-2)[0];e=monthRange(0)[1];}
 else if(p==='ano'){s=`${n.getFullYear()}-01-01`;e=`${n.getFullYear()}-12-31`;}
 else if(p==='tudo'){s='';e='';}
 else return;
 $('finDe').value=s;$('finAte').value=e;
}
function setMoney(idv,v,tone){
 const el=$(idv);if(!el)return;el.textContent=signed(v);el.classList.remove('fin-pos','fin-neg');
 if(tone==='sign'&&v!==0)el.classList.add(v>0?'fin-pos':'fin-neg');
}
function syncCats(){
 const cs=cats(),curItem=$('finItem').value,activeCats=[...new Set(catalog().filter(i=>i.active!==false&&i.source153!=='auto'&&i.category).map(i=>i.category))].sort((a,b)=>a.localeCompare(b,'pt-BR')),current=$('finCat').value;
 if(editId){const old=list().find(x=>x.id===editId),historical=itemById(old?.itemId)?.category||old?.category;if(historical&&!activeCats.includes(historical))activeCats.push(historical);}
 const launches=data.settings?.accounts153?.migrated?activeCats:cs;
 const sig=JSON.stringify([cs,launches,editId,catalog().map(i=>[i.id,i.name,i.category,i.active,i.source153])]);if(sig===catSig)return;catSig=sig;
 const cur=$('finCat').value,curF=$('finFiltroCat').value;
 $('finCat').innerHTML=launches.map(c=>`<option>${esc(c)}</option>`).join('');
 $('finFiltroCat').innerHTML='<option value="">Todas as categorias</option>'+cs.map(c=>`<option>${esc(c)}</option>`).join('');
 if(launches.includes(cur))$('finCat').value=cur;
 if(cs.includes(curF))$('finFiltroCat').value=curF;
 catHint();renderItems();if($('finNovaCat'))$('finNovaCat').hidden=!!data.settings?.accounts153?.migrated;
}
function catHint(){$('finCatHint').textContent='Exemplos: '+hintOf($('finCat').value);}

function renderSummary(){
 const {s,e}=period(),c=calc(s,e);
 $('finPeriodoDesc').textContent=`${s?dayText(s):'Desde o início'} até ${e?dayText(e):'hoje'} · recebimentos e pagamentos efetivos dentro deste período.`;
 setMoney('finVendas',c.vendas);setMoney('finBruto',c.recebido);setMoney('finDesp',c.desp);setMoney('finLiquido',c.liquido,'sign');
 const pos=pendingPosition53(list(),todayISO());setMoney('finPagas',c.pagas);setMoney('finPend',pos.future);setMoney('finToday532',pos.today);setMoney('finNoDate532',pos.undated);setMoney('finVenc2',pos.overdue);setMoney('finOtherOut53',r2(c.desp-c.socioOut));
 // Compatibilidade com o layout atual: alguns indicadores antigos foram removidos da interface.
 // A ausência deles não pode interromper os cálculos dos indicadores que permanecem visíveis.
 const optionalText=(id,value)=>{const el=$(id);if(el)el.textContent=value;};
 optionalText('finVendasNota',`${c.vendasQtd} venda(s) registrada(s)`);
 optionalText('finBrutoNota','Dinheiro, Pix e cartão já recebidos, mais devoluções de adiantamentos dos sócios (sem crédito com a fábrica)');
 optionalText('finSocioOut',money(c.socioOut));optionalText('finSocioIn',money(c.socioIn));optionalText('finDespNota',`${c.qtd} pagamento(s) efetuado(s) · ${c.recebido>0?pct(c.desp/c.recebido*100)+' dos recebimentos':'sem recebimentos no período'}${c.fab>0?' · inclui '+money(c.fab)+' pagos à fábrica':''}${c.socioOut>0?' · inclui '+money(c.socioOut)+' de movimentações patrimoniais de sócios':''}`);
 optionalText('finLiquidoNota','Recebimentos − pagamentos (inclui movimentações de sócios; não é lucro da DRE)');
 optionalText('finRetiradas',money(c.retiradas));
 const mg=$('finMargem');
 if(mg){mg.textContent=c.margem==null?'—':pct(c.margem);mg.classList.remove('fin-pos','fin-neg');if(c.margem!=null&&c.margem!==0)mg.classList.add(c.margem>0?'fin-pos':'fin-neg');}
 if($('finOpenOver53'))$('finOpenOver53').hidden=pos.overdue<=0;
 if($('finOpenUndated532'))$('finOpenUndated532').hidden=pos.undated<=0;
 syncPeriod53();
}
function renderFlowAnalysis53(){
 const c=calc($('fcDe')?.value||'', $('fcAte')?.value||'');
 if($('finAnalysisPeriod53'))$('finAnalysisPeriod53').textContent='Composição: '+($('fcDe')?.value?dayText($('fcDe').value):'início')+' a '+($('fcAte')?.value?dayText($('fcAte').value):'hoje')+' · base das despesas e parcelas de fábrica pagas, inclusive contas fora do fluxo das três contas.';
 const chartResultado=$('finChartResultado');
 if(chartResultado)chartResultado.innerHTML=barChart([
  {label:'Vendas',value:c.vendas,color:'#3468f5'},
  {label:'Recebimentos',value:c.recebido,color:'#1b9b6b',negColor:'#d74b55'},
  {label:'Pagamentos sem sócios',value:c.desp-c.socioOut,color:'#e89b3b'},
  {label:'Saídas sócios',value:c.socioOut,color:'#718096'},
  {label:'Saldo financeiro',value:c.liquido,color:'#8c6be8',negColor:'#d74b55'}
 ],'Vendas, recebimentos, pagamentos, saídas patrimoniais de sócios e saldo financeiro do período');
 // composição das despesas
 const grouped={};for(const [k,v] of Object.entries(c.byCat)){const key=reportCat53(k);grouped[key]=r2((grouped[key]||0)+v);}
 const rows=Object.entries(grouped).sort((a,b)=>b[1]-a[1]),tot=rows.reduce((n,x)=>n+x[1],0);
 let acc=0;const stops=rows.map(([k,v])=>{const a=acc/tot*100;acc+=v;return `${colorOf(k)} ${a}% ${acc/tot*100}%`;});
 $('finDonut').style.background=tot?`conic-gradient(${stops.join(',')})`:'#e8edf5';
 $('finDonutTotal').textContent=money(tot);
 $('finLegenda').innerHTML=rows.length?rows.map(([k,v])=>`<li><span class="fin-dot" style="background:${colorOf(k)}"></span><span class="fin-nm">${esc(k)}</span><b>${money(v)}</b><small>${pct(v/tot*100,0)}</small></li>`).join(''):'<li class="fin-empty">Nenhuma despesa neste período.</li>';
}
function renderYear(){
 const items=[];
 for(let i=11;i>=0;i--){
  const [s,e]=monthRange(-i),c=calc(s,e),d=new Date(s+'T12:00:00');
  items.push({label:`${MES[d.getMonth()]}/${String(d.getFullYear()).slice(2)}`,value:c.desp,color:'#3468f5'});
 }
 $('finChartAno').innerHTML=barChart(items,'Saídas financeiras dos últimos 12 meses');
 const total=r2(items.reduce((n,x)=>n+x.value,0));$('finAnoTotal').textContent=`Acumulado: ${signed(total)}`;
}
function renderGoalAndCompare(){
 const [cs,ce]=monthRange(0),[ps,pe]=monthRange(-1),cur=calc(cs,ce),prev=calc(ps,pe);
 // comparativo
 const var_=(a,b,badUp)=>{
  if(!b)return '<span class="fin-muted">—</span>';
  const p=(a-b)/Math.abs(b)*100,good=badUp?p<=0:p>=0;
  return `<span class="${p===0?'fin-muted':good?'fin-pos':'fin-neg'}">${p>0?'▲':p<0?'▼':''} ${pct(Math.abs(p))}</span>`;
 };
 const line=(n,a,b,badUp)=>`<tr><td>${n}</td><td>${signed(a)}</td><td>${signed(b)}</td><td>${var_(a,b,badUp)}</td></tr>`;
 $('finComparativo').innerHTML=line('Vendas',cur.vendas,prev.vendas,false)+line('Total de Recebimentos',cur.recebido,prev.recebido,false)+line('Saídas financeiras',cur.desp,prev.desp,true)+line('Saldo financeiro',cur.liquido,prev.liquido,false);
 // previsão
 const past=[-1,-2,-3].map(o=>calc(...monthRange(o)).desp).filter(v=>v>0),avg=past.length?r2(past.reduce((a,b)=>a+b,0)/past.length):0;
 const lim=localDateKey(new Date(Date.now()+30*864e5));
 const prox=r2(list().filter(x=>actualPending53(x)&&x.dueDate&&x.dueDate<=lim).reduce((n,x)=>n+Number(x.amount||0),0));
 $('finPrevisao').innerHTML=`<div><span>Média mensal de saídas (até 3 meses anteriores)</span><strong>${money(avg)}</strong></div><div><span>A pagar nos próximos 30 dias (inclui vencidas)</span><strong>${money(prox)}</strong></div>`;
}
function filtered(){
 const {s,e}=period(),cat=$('finFiltroCat').value,forma=$('finFiltroForma').value,st=$('finFiltroStatus').value,q=fold($('finBusca').value.trim()),today=todayISO();
 return list().filter(x=>{
  const mode=$('finFiltroData')?.value||'lancamento',d=mode==='vencimento'?x.dueDate:mode==='pagamento'?x.paidDate:x.date;
  if(['pendente','vencida','avencer','hoje','futuras','semdata'].includes(st)){if(!actualPending53(x))return false;}else if(!d||!inR(d,s,e))return false;
  if(cat&&x.category!==cat)return false;
  if(forma&&!payList(x).some(p=>p.method===forma))return false;
  const sit=statusOf(x,today);
  if(st==='pago'&&sit!=='pago')return false;
  if(st==='pendente'&&sit==='pago')return false;
  if(st==='vencida'&&sit!=='vencida')return false;
  if(st==='avencer'&&sit!=='pendente')return false;
  if(st==='hoje'&&pendingBucket532(x,today)!=='today')return false;
  if(st==='futuras'&&pendingBucket532(x,today)!=='future')return false;
  if(st==='semdata'&&pendingBucket532(x,today)!=='undated')return false;
  if(q&&!fold([x.description,x.category,payList(x).map(p=>p.method+' '+accLabel(p.account)).join(' '),x.note,x.document153?.reference,...(x.document153?.parts||[]).map(p=>p.name)].join(' ')).includes(q))return false;
  return true;
 }).sort((a,b)=>{const k=$('finFiltroData')?.value==='vencimento'?'dueDate':$('finFiltroData')?.value==='pagamento'?'paidDate':'date';return String(b[k]||'').localeCompare(String(a[k]||''))||String(b.createdAt||'').localeCompare(String(a.createdAt||''));});
}
function payCell(x){
 const ps=payList(x),multi=ps.length>1;
 if(!multi){const p=ps[0];return esc(p.method||'—')+(p.account?`<small class="fin-sub">${esc(accLabel(p.account))}</small>`:'');}
 return ps.map(p=>`<div>${esc(p.method||'—')} <b>${money(p.amount)}</b>${p.account?`<small class="fin-sub">${esc(accLabel(p.account))}</small>`:''}</div>`).join('');
}
function syncListControls533(){
 const st=$('finFiltroStatus').value;
 for(const b of $('finQuickFilters533').querySelectorAll('[data-fin-filter]'))b.setAttribute('aria-pressed',String(b.dataset.finFilter===st));
 const special=!['','pago','pendente'].includes(st);
 const n=Number(!!$('finFiltroCat').value)+Number(!!$('finFiltroForma').value)+Number($('finFiltroData').value!=='lancamento')+Number(special);
 $('finToggleFilters533').textContent='Mais filtros'+(n?' ('+n+')':'')+(special?' · '+($('finFiltroStatus').selectedOptions[0]?.textContent||''):'');
}
function renderList(){
 const rows=filtered(),today=todayISO(),total=r2(rows.reduce((n,x)=>n+Number(x.amount||0),0));
 $('finLista').innerHTML=rows.map(x=>{
  const sit=statusOf(x,today),dueToday=sit==='pendente'&&x.dueDate===today;
  const pill='<span class="fin533-state '+(sit==='vencida'?'overdue':dueToday?'today':'')+'">'+(sit==='pago'?'Pago':sit==='vencida'?'Vencida':dueToday?'Vence hoje':'Pendente')+'</span>';
  const stateDate=sit==='pago'?(x.paidDate?'Pago em '+dayText(x.paidDate):''):x.dueDate?'Venc. '+dayText(x.dueDate):'';
  const pay=payList(x).map(p=>[accLabel(p.account),p.method,payList(x).length>1?money(p.amount):''].filter(v=>v&&v!=='Não informada').join(' · ')).filter(Boolean).join(' / ');
  const action=(name,label,cls='',disabled=false)=>`<button type="button" class="row-action ${cls}" data-fin="${name}" data-id="${esc(x.id)}"${disabled?' disabled title="Apropriação já programada"':''}>${label}</button>`;
  return `<tr data-fin-row="${esc(x.id)}"><td>${dayText(x.date)}</td><td class="fin533-extra">${esc(x.category||'Outras')}</td><td><span class="product-name">${esc(x.description)}</span>${x.recurring?' <small class="fin-muted">↻</small>':''}<small class="fin533-summaryline fin533-compact">${esc(x.category||'Outras')}</small>${pay?`<small class="fin533-summaryline fin533-compact">${esc(pay)}</small>`:''}${x.note?`<small class="fin-sub">${esc(x.note)}</small>`:''}${x.appropriation?`<small class="fin-sub">DRE: ${esc(x.appropriation.start)} · ${esc(x.appropriation.months)} meses (pagamento único)</small>`:''}</td><td class="fin533-extra">${payCell(x)}</td><td class="fin533-extra">${dayText(x.dueDate)}</td><td>${pill}${stateDate?`<small class="fin533-summaryline">${esc(stateDate)}</small>`:''}</td><td class="fin533-value"><b>${money(x.amount)}</b></td><td class="fin-actions"><div class="fin533-actions">${x.status==='pago'||x.canceled?'':action('pay','Pagar')}<details class="fin533-menu"><summary aria-label="Ações da despesa" title="Ações">⋯</summary><div class="fin533-menu-items">${x.document153?action('edit','Consultar composição'):action('edit','Editar')+action('repeat','Repetir','',!!x.appropriation)+action('del','Excluir','delete')}</div></details></div></td></tr>`;
 }).join('');
 $('finVazio').style.display=rows.length?'none':'block';
 $('finListaTotal').textContent=`${rows.length} lançamento(s) · ${money(total)} · ${['pendente','vencida','avencer','hoje','futuras','semdata'].includes($('finFiltroStatus').value)?'todas as competências':('por '+($('finFiltroData')?.selectedOptions?.[0]?.textContent||'Lançamento'))}`;
 syncListControls533();
}
// contador no menu e alerta na Visão geral (rodam sempre)
function updateBadges(){
 const pend=list().filter(actualPending53),today=todayISO(),tomorrow=localDateKey(new Date(new Date().getFullYear(),new Date().getMonth(),new Date().getDate()+1));
 const groups=[[pend.filter(x=>x.dueDate&&x.dueDate<today),'vencida(s)'],[pend.filter(x=>x.dueDate===today),'vence(m) hoje'],[pend.filter(x=>x.dueDate===tomorrow),'vence(m) amanhã']];
 const b=$('menuDespesasPend');if(b)b.textContent=pend.length;
 const al=$('despAlerta');if(al){const text=groups.filter(([a])=>a.length).map(([a,label])=>`${a.length} despesa(s) ${label} (${money(a.reduce((n,x)=>n+Number(x.amount||0),0))})`).join(' · ');al.hidden=!text||!hasFullAccess();$('despAlertaTexto').textContent=text;}

}
function render(){
 if(!diag.inicializado)return;
 try{
  catalog();updateBadges();
  const panel=$('panel-financeiro');if($('panel-fluxo')?.classList.contains('active')){renderFlowAnalysis53();renderYear();renderGoalAndCompare();}
  if(!panel||!panel.classList.contains('active'))return;
  syncCats();renderSummary();renderList();renderSupplierInstallments();
  diag.erro='';const warn=$('finCarregamentoAviso');if(warn){warn.hidden=true;warn.style.display='none';}
 }catch(err){finError(err);}
}

// ---------- formulário ----------
function syncAdvance521(){const box=$('finAdvance521'),a=selectedItem();if(!box)return;const type=window.ckrControladoria1605?.advanceType(a)||'';box.hidden=!type;if(!type)return;const old=editId?list().find(x=>x.id===editId):null,linked=old&&window.ckrControladoria1605?.state(data).links.find(x=>!x.voided&&x.expenseId===old.id);if(linked&&!$('finBeneficiary521').value)$('finBeneficiary521').value=linked.person;box.querySelector('small').textContent=type==='proAdvance'?'Adiantamento de pró-labore: vínculo com o beneficiário ao registrar o pagamento.':'Adiantamento salarial: vínculo com o beneficiário ao registrar o pagamento.';}
function syncDue534(){
 const box=$('finVencBox534'),paid=$('finPagoBox'),options=$('finOptions534');
 if(!box||!paid||!options)return;
 const main=$('finStatus').value!=='pago'||!!$('finVenc').value;
 if(main){if(box.parentElement!==paid.parentElement)paid.before(box);}
 else if(box.parentElement!==options)options.prepend(box);
}
function syncForm(){
 syncDue534();
 $('finPagoBox').hidden=$('finStatus').value!=='pago';
 $('finRepeteBox').hidden=!($('finTipo').value==='rec'&&!editId);
 if(!$('finPagoBox').hidden&&!$('finPago').value)$('finPago').value=$('finData').value||todayISO();
 syncComp();
}
// ----- Descrição = item do catálogo (filtrado pela categoria) -----
function renderItems(selectId){
 const ct=$('finCat').value,cur=selectId!==undefined?selectId:$('finItem').value;
 const items=catalog().filter(i=>i.category===ct&&((i.active!==false&&i.source153!=='auto')||(editId&&i.id===cur))).sort(byNamePt);
 let h='<option value="">Escolha o item…</option>'+items.map(i=>`<option value="${esc(i.id)}">${esc(i.name)}${i.active===false?' (inativo)':''}</option>`).join('');
 if(legacyText)h+=`<option value="__legacy">Texto livre (lançamento antigo): ${esc(legacyText)}</option>`;
 $('finItem').innerHTML=h;
 $('finItem').value=[...$('finItem').options].some(o=>o.value===cur)?cur:'';
 supplierItemHint();renderImpact1605();syncAdvance521();
}
function renderImpact1605(){
 const x=$('finImpact1605'),d=$('finImpactDetail534');if(!x)return;
 const a=itemById($('finItem').value);if(!a){x.textContent='';if(d)d.textContent='';return;}
 const patr=a.line==='retiradasSocios'||a.line==='ignorar'||a.behavior153==='patrimonial';
 x.textContent=patr?'Movimentação patrimonial · fora do resultado direto da DRE.':'DRE: '+(window.ckrDreLines?.find(y=>y[0]===a.line)?.[1]||a.line||'Verificar');
 if(d)d.textContent=($('finStatus').value==='pago'?'Pagamento registrado: saída financeira na conta selecionada.':'Pendente: ainda não representa saída financeira.')+' · Reserva: '+(a.reserveClass==='none'||patr?'não compõe':'conferir classificação da conta')+'.';
}
function syncAdvanced534(force=false){
 const box=$('finAdvanced534'),label=$('finAdvancedStatus534');if(!box||!label)return;
 const parts=[];if($('finTipo').value==='rec')parts.push('Recorrente');if($('finAprop').value==='monthly')parts.push('Apropriação mensal');
 label.textContent=parts.length?' · '+parts.join(' · '):'';
 if(force&&parts.length)box.open=true;
}

const selectedItem=()=>{const v=$('finItem').value;return v&&v!=='__legacy'?itemById(v):null;};
function supplierItemHint(){
 const hint=$('finFornecedorAviso');if(!hint)return;
 const it=selectedItem();hint.hidden=!(it&&it.id===FORNECEDOR_ITEM);
}
// As parcelas permanecem em data.factoryOrders: este painel apenas as consulta.
// Pagar daqui abre a rotina oficial do Pedido à Fábrica, sem data.expenses.push().
function renderSupplierInstallments(){
 const panel=$('finFornecedorParcelas'),rows=$('finFornecedorLista'),summary=$('finFornecedorResumo');
 if(!panel||!rows||!summary)return;
 const show=$('finCat').value==='Fornecedores';panel.hidden=!show;
 if(!show)return;
 const open=[];
 (data.factoryOrders||[]).forEach(o=>(o.installments||[]).forEach(p=>{
  if(p&&!p.paid)open.push({o,p});
 }));
 open.sort((a,b)=>String(a.p.dueDate||'').localeCompare(String(b.p.dueDate||''))||Number(a.o.num||0)-Number(b.o.num||0)||Number(a.p.n||0)-Number(b.p.n||0));
 const total=r2(open.reduce((sum,x)=>sum+Number(x.p.amount||0),0)),confirmed=r2(open.filter(({o,p})=>window.ckrParcelaFabricaConfirmada?.(o,p)).reduce((s,x)=>s+Number(x.p.amount||0),0));
 summary.textContent=open.length?`${open.length} parcela(s) em aberto · ${money(total)} pendentes na fábrica · Confirmadas ${money(confirmed)} · Previstas / a conferir ${money(r2(total-confirmed))}`:'Nenhuma parcela pendente nos pedidos à fábrica.';
 rows.innerHTML=open.length?`<table style="width:100%"><thead><tr><th>PEDIDO</th><th>PARCELA / PRODUTOS</th><th>VENCIMENTO</th><th>VALOR</th><th>AÇÃO</th></tr></thead><tbody>${open.map(({o,p})=>{
  const products=(o.items||[]).map(i=>i.name||'').filter(Boolean).slice(0,2).join(', ');
  const extra=(o.items||[]).length>2?'…':'';
  const overdue=p.dueDate&&p.dueDate<todayISO();
  return `<tr><td><b>Nº ${esc(String(o.num||'?'))}</b>${o.invoiceNumber?`<small style="display:block">NF ${esc(String(o.invoiceNumber))}</small>`:''}</td><td>${esc(String(p.n||'?'))}/${esc(String(p.of||'?'))} · ${esc(String(p.method||o.payMethod||'Parcela'))}<small style="display:block;color:#64748b">${esc(products+extra)}</small><small>${window.ckrParcelaFabricaConfirmada?.(o,p)?'Confirmada':'Prevista / a conferir'}</small></td><td>${p.dueDate?esc(dayText(p.dueDate)):'—'}${overdue?' <small style="color:#b45309">Vencida</small>':''}</td><td><b>${money(p.amount)}</b></td><td><button type="button" class="button button-primary button-small" data-fin-fab="${esc(String(o.id))}" data-fin-inst="${esc(String(p.n))}">Pagar</button></td></tr>`;
 }).join('')}</tbody></table>`:'<p style="margin:0;color:#64748b">Os próximos pagamentos devem ser cadastrados em Pedidos à Fábrica, não duplicados aqui.</p>';
}

// Mês de competência padrão do item: mês anterior ao pagamento ('ant') ou o próprio mês do pagamento ('pag').
function formBase(){return ($('finStatus').value==='pago'?($('finPago').value||$('finData').value):$('finData').value)||todayISO();}
function compDefault(it){
 if(!it||(it.comp!=='ant'&&it.comp!=='pag'))return '';
 const b=formBase();return (it.comp==='ant'?addMonths(b,-1):b).slice(0,7);
}
function syncAprop(){
 const active=$('finAprop').value==='monthly', box=$('finApropBox');box.hidden=!active;
 syncAdvanced534(true);
 if(!active)return;
 const amount=r2(parseMoneyInput($('finValor').value)), start=$('finComp').value,n=Number($('finApropMeses').value),parts=window.ckrApropriacaoCronograma?.(amount,start,n)||[];
 const it=selectedItem();const valid=it&&window.ckrApropriacaoLinhaPermitida?.(it.line)&&$('finTipo').value==='avulsa'&&$('finStatus').value==='pago';
 $('finApropResumo').textContent=!valid?'Selecione um item da base operacional normal, pago e avulso.':!parts.length?'Informe valor, mês inicial e 2 a 120 meses válidos.':`Pagamento único: ${money(amount)} · DRE: ${money(parts[0].amount)}${parts.some(p=>p.amount!==parts[0].amount)?' (com ajuste de centavos)':''} por mês · ${parts[0].month} a ${parts[parts.length-1].month}.`;
 $('finApropLista').innerHTML=parts.map(p=>`<tr><td>${esc(p.month)}</td><td>${money(p.amount)}</td><td>${money(p.remaining)}</td></tr>`).join('');
}
function syncComp(){
 const it=selectedItem(),def=compDefault(it);
 if(!compManual)$('finComp').value=def;
 $('finCompHint').textContent=it?.line==='retiradasSocios'?'Retirada particular: fora do resultado; registrada na data do pagamento.':it?(it.comp==='ant'?($('finStatus').value==='pago'?'Padrão: mês anterior ao pagamento.':'Padrão: mês anterior à despesa.') : ($('finStatus').value==='pago'?'Padrão: mês do pagamento.':'Padrão: mês da despesa.'))+(compManual&&def&&$('finComp').value!==def?' (alterado por você)':''):'';
 syncAprop();
}
function resetForm(){
 lateFeeDraft=null;editId=null;catSig='';syncCats();$('finForm').reset();$('finAprop').value='single';$('finApropMeses').value='12';$('finData').value=todayISO();$('finPago').value='';
 if($('finFornecedorAvulsa'))$('finFornecedorAvulsa').checked=false;
 $('finFormTitulo').textContent='Nova despesa';$('finSalvar').textContent='Salvar despesa';$('finFormBadge').textContent='LANÇAMENTO';
 legacyText='';compManual=false;$('finComp').value='';renderItems('');
 setPays(null);syncForm();catHint();$('finAdvanced534').open=false;
}
function openForm(){window.ckr535HideDocuments?.();$('finDocShortcut535').closest('.ux535-switch').hidden=!!editId||!!lateFeeDraft;const c=$('finFormCard');c.style.display='';window.ckrUIReveal?.(c);renderSupplierInstallments();c.scrollIntoView({behavior:'smooth',block:'start'});setTimeout(()=>$('finItem').focus({preventScroll:true}),250);}
window.ckr535ResumeSimple=()=>{if(!denied())openForm();};
function closeForm(){$('finFormCard').style.display='none';resetForm();}
function fillForm(x){
 if(x.partner1582){toast("Despesa vinculada. Utilize Prestação de contas dos sócios.",true);return;}
 if(x.document153){window.ckr153OpenDocuments?.(x.id);return;}
 lateFeeDraft=null;editId=x.id;syncCats();$('finAdvanced534').open=false;
 $('finData').value=x.date||todayISO();const it0=itemById(x.itemId);$('finCat').value=it0?it0.category:(x.category||'Outras');$('finDesc').value=x.description||'';legacyText=it0?'':(x.description||'');
 $('finValor').value=Number(x.amount||0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
 setPays(payList(x).map(p=>({...p})));$('finStatus').value=x.status||'pendente';$('finVenc').value=x.dueDate||'';$('finPago').value=x.paidDate||'';
 $('finTipo').value=x.recurring?'rec':'avulsa';$('finObs').value=x.note||'';
 $('finFormTitulo').textContent='Editar despesa';$('finSalvar').textContent='Salvar alterações';$('finFormBadge').textContent='EDIÇÃO';
 renderItems(it0?it0.id:'__legacy');
 {const def=compDefault(it0);$('finComp').value=x.compMonth||String(x.account153?.date||'').slice(0,7);compManual=!!$('finComp').value||!!x.dreComp;}
 if(x.appropriation){$('finAprop').value='monthly';$('finApropMeses').value=x.appropriation.months;$('finComp').value=x.appropriation.start;compManual=true;}else{$('finAprop').value='single';$('finApropMeses').value='12';}
 if($('finBeneficiary521'))$('finBeneficiary521').value=x.peopleAdvance521?.person||'';syncAdvance521();syncForm();catHint();openForm();
}
function denied(){if(!diag.inicializado||diag.erro){toast('Painel de despesas indisponível. Recarregue o sistema antes de alterar registros.',true);return true;}if(hasFullAccess())return false;toast('Seu perfil não tem permissão para alterar despesas.',true);return true;}

function save(ev){
 ev.preventDefault();if(denied())return;
 const amount=r2(parseMoneyInput($('finValor').value));
 const it=selectedItem(),selV=$('finItem').value,desc=it?it.name:(selV==='__legacy'?legacyText:'');
 if(it&&it.id===FORNECEDOR_ITEM&&!editId){
  const checked=$('finFornecedorAvulsa')&&$('finFornecedorAvulsa').checked;
  if(!checked){toast('Primeiro confira as parcelas listadas acima. Para dívida não cadastrada em Pedidos à Fábrica, marque “Pagamento avulso”.',true);return;}
  const existing=(data.factoryOrders||[]).flatMap(o=>(o.installments||[]).filter(p=>Math.abs(Number(p.amount||0)-amount)<0.01).map(p=>({o,p})));
  if(existing.length){
   toast('Há parcela(s) de mesmo valor em Pedidos à Fábrica. Use a lista acima ou confira no pedido original; registro avulso bloqueado para evitar duplicidade.',true);return;
  }
  if(!confirm('CONFIRMAÇÃO DE PAGAMENTO AVULSO\n\nEsta quitação NÃO corresponde a nenhuma parcela já cadastrada em Pedidos à Fábrica?\n\nSe a dívida estiver em Pedidos à Fábrica, cancele e use Pagar na lista acima.'))return;
 }
 if(!desc){toast('Escolha o item da despesa (use “＋ Novo item” se ele ainda não existe).',true);$('finItem').focus();return;}
 const compMonth=/^\d{4}-\d{2}$/.test($('finComp').value)?$('finComp').value:'';
 if(!(amount>0)){toast('Informe o valor da despesa.',true);$('finValor').focus();return;}
 const date=$('finData').value||todayISO(),status=$('finStatus').value;
 let pays=readPays();
 if(status==='pago'&&pays.some(p=>!p.account)){toast('Selecione a conta de origem de cada pagamento.',true);return;}
 if(pays.length===1)pays[0].amount=amount;
 else{
  const blank=pays.filter(p=>!(p.amount>0));
  if(blank.length===1)blank[0].amount=r2(amount-pays.reduce((n,p)=>n+p.amount,0));   // uma linha vazia recebe o que falta
  if(pays.some(p=>!(p.amount>0))){toast('Informe o valor de cada forma de pagamento.',true);return;}
  const soma=r2(pays.reduce((n,p)=>n+p.amount,0));
  if(Math.abs(soma-amount)>0.004){toast(`A soma das formas de pagamento (${money(soma)}) precisa ser igual ao valor da despesa (${money(amount)}).`,true);return;}
 }
 // Um mesmo boleto não deve baixar o Caixa duas vezes (Pedido à Fábrica + Gestão de Despesas).
 if(it&&it.id===FORNECEDOR_ITEM){
  const payDay=status==='pago'?($('finPago').value||date):($('finVenc').value||date);
  const matches=[];
  (data.factoryOrders||[]).forEach(o=>(o.installments||[]).forEach(p=>{
   const pg=p&&p.paid&&p.payment;if(pg&&pg.credit)return;
   if(Math.abs(Number(p.amount||0)-amount)>0.009)return;
   const pdate=status==='pago'?(pg&&pg.date||p.dueDate):(p.dueDate||pg&&pg.date);
   if(String(pdate||'').slice(0,10)!==payDay)return;
   const ac=String(pg&&pg.account||'');
   if(pays.length===1&&ac&&pays[0].account&&ac!==pays[0].account)return;
   matches.push(`Pedido à fábrica nº ${o.num||'?'} · parcela ${p.n||'?'} · ${money(amount)} · ${payDay}`);
  }));
  const repeat=list().find(x=>x.id!==editId&&x.status===status&&x.itemId===FORNECEDOR_ITEM&&
   Math.abs(Number(x.amount||0)-amount)<0.01&&String(status==='pago'?(x.paidDate||x.date):(x.dueDate||x.date)).slice(0,10)===payDay&&
   (!x.account||pays.length!==1||x.account===pays[0].account));
  if(repeat)matches.push(`Outra despesa já registrada · ${money(amount)} · ${payDay}`);
  if(matches.length&& !confirm('ATENÇÃO: possível pagamento duplicado no Caixa.\n\n'+matches.join('\n')+'\n\nSe for o MESMO boleto, clique Cancelar e utilize apenas o registro original.\n\nEste pagamento é realmente DIFERENTE dos encontrados?'))return;
 }
 const rec={date,category:$('finCat').value||'Outras',description:desc,itemId:it?it.id:'',compMonth,amount,payments:pays,method:[...new Set(pays.map(p=>p.method))].join(' + '),account:pays.length===1?pays[0].account:'',status,
  dueDate:$('finVenc').value||'',paidDate:status==='pago'?($('finPago').value||date):'',recurring:$('finTipo').value==='rec',note:$('finObs').value.trim()};
 if(it&&it.id===FORNECEDOR_ITEM&&rec.recurring){toast('Quitação de mercadoria não deve ser recorrente: lance somente quando houver dívida real com o fornecedor.',true);return;}
 if(it?.line==='retiradasSocios'&&rec.recurring){toast('Registre retiradas particulares individualmente, após autorização dos sócios.',true);return;}
 rec.appropriation=null;
 if($('finAprop').value==='monthly'){
  const months=Number($('finApropMeses').value),parts=window.ckrApropriacaoCronograma?.(amount,compMonth,months)||[];
  if(!it||!window.ckrApropriacaoLinhaPermitida?.(it.line)||status!=='pago'||rec.recurring||!parts.length){toast('Apropriação requer item da base normal, pagamento avulso efetuado, mês inicial e 2 a 120 meses válidos.',true);return;}
  rec.appropriation={start:compMonth,months};
 }
 if(lateFeeDraft){
  if(list().some(x=>x.lateFeeSource===lateFeeDraft.key)){toast('Já existe um lançamento de juros vinculado a este pagamento. Edite o registro existente.',true);return;}
  if(!it||it.line!=='jurosPassivos'||rec.status!=='pago'||rec.recurring||pays.some(p=>!CAIXA.some(([a])=>a===p.account))){toast('Para os juros deste boleto, confirme o item financeiro, pagamento avulso e conta real de origem.',true);return;}
  rec.lateFeeSource=lateFeeDraft.key;
 }
 if(it?.source153==='auto'&&it.id!=='it_simples'){toast('Esta conta é integrada ao módulo de origem.',true);return;}
 if(it&&window.ckr153HasProvision?.(it.id,compMonth)&&!editId){toast('Há provisão nesta competência. Use Documentos compostos para vincular e baixar a provisão.',true);return;}
 if(it?.id==='it_outras'&&!rec.note){toast('Justifique o uso de Outras despesas.',true);return;}
 const old=editId?list().find(i=>i.id===editId):null;const autoType=window.ckrControladoria1605?.advanceType(it)||'',beneficiary=$('finBeneficiary521')?.value.trim()||'';if(autoType){if(!beneficiary||!/^\d{4}-(0[1-9]|1[0-2])$/.test(compMonth)){toast('Informe beneficiário e competência do adiantamento.',true);return;}if(rec.recurring){toast('Adiantamentos devem ser avulsos.',true);return;}rec.peopleAdvance521={person:beneficiary,type:autoType,month:compMonth};}else if(old?.peopleAdvance521){rec.peopleAdvance521=null;}const linked521=old&&window.ckrControladoria1605?.state(data).links.find(x=>!x.voided&&x.expenseId===old.id);if(linked521&&['salaryAdvance','proAdvance'].includes(linked521.type)&&(!autoType||rec.status!=='pago'||Math.round(rec.amount*100)!==linked521.cents||rec.paidDate!==linked521.paidDate||rec.compMonth!==linked521.month)){toast('Adiantamento já vinculado: estorne o vínculo na Gestão de Pessoas antes de alterar classificação, data ou valor.',true);return;}const before521=JSON.parse(JSON.stringify(data));
 if(old?.document153||old?.partner1582)return;
 if(old?.account153&&old.itemId===rec.itemId){rec.description=old.description;rec.category=old.category;rec.account153={...old.account153,date:old.compMonth===rec.compMonth?old.account153.date:''};}else if(it){rec.account153={line:it.line,comp:it.comp,name:it.name,category:it.category};}
 if(old&&old.itemId!==rec.itemId&&old.account153){delete old.dre;delete old.dreComp;}
 const lateOriginal=old&&old.status!=='pago'&&rec.status==='pago'&&rec.dueDate&&rec.paidDate>rec.dueDate&&pays.some(p=>p.method==='Boleto')&&!old.lateFeeSource?{key:'expense:'+old.id,label:rec.description,due:rec.dueDate,date:rec.paidDate,method:pays.length===1?pays[0].method:'Boleto',account:pays.length===1?pays[0].account:''}:null;
 const now=new Date().toISOString();let msg='Despesa salva.';
 let saved521;
 if(editId){
  const x=list().find(i=>i.id===editId);if(!x){toast('Despesa não encontrada.',true);return;}
  if(x.itemId!==rec.itemId&&(it?.line==='retiradasSocios'||window.ckrEhRetiradaSocio?.(x))){delete x.dre;delete x.dreComp;}
  if(rec.appropriation){delete x.dre;delete x.dreComp;}
  Object.assign(x,rec,{updatedAt:now});saved521=x;msg='Despesa atualizada.';
 }else{
  const group=rec.recurring?id():'';
  saved521={id:id(),...rec,group,createdAt:now};list().push(saved521);
  const n=rec.recurring?Math.max(0,Math.min(24,parseInt($('finRepete').value,10)||0)):0;
  for(let i=1;i<=n;i++)list().push({id:id(),...rec,date:addMonths(date,i),dueDate:rec.dueDate?addMonths(rec.dueDate,i):'',status:'pendente',paidDate:'',compMonth:rec.compMonth?addMonths(rec.compMonth+'-01',i).slice(0,7):'',group,createdAt:now});
  if(n)msg=`Despesa salva e repetida por mais ${n} mês(es) como pendente.`;
 }
 try{if(saved521?.peopleAdvance521)window.ckrControladoria1605.autoLink(data,saved521,saved521.peopleAdvance521,currentUserName(),id);if(!saveData()){if(!window.ckrSaveLocked)data=before521;return;}}catch(e){if(!window.ckrSaveLocked)data=before521;toast(e.message,true);return;}toast(msg);if(editId)closeForm();else resetForm();if(lateOriginal)window.ckrOferecerJurosBoleto(lateOriginal);
}
function onListClick(ev){
 const b=ev.target.closest('[data-fin]');if(!b||denied())return;
 const x=list().find(i=>i.id===b.dataset.id);if(!x)return;
 const act=b.dataset.fin;const menu=b.closest('.fin533-menu');if(menu)menu.open=false;
 if(x.partner1582){toast("Despesa vinculada. Utilize Prestação de contas dos sócios.",true);return;}
 if(x.document153){window.ckr153OpenDocuments?.(x.id,act==='pay');return;}
 if(act==='edit'){fillForm(x);return;}
 if(act==='pay'){
  openQuickPay15912(x.id);return;
 }
 if(act==='repeat'){
  if(x.lateFeeSource){toast('Juros vinculados a um boleto não devem ser repetidos. Registre novos encargos no pagamento correspondente.',true);return;}
  if(x.appropriation){toast('Despesa já apropriada em várias competências. Registre uma nova compra apenas quando ocorrer.',true);return;}
  const c={...x,id:id(),date:addMonths(x.date,1),dueDate:x.dueDate?addMonths(x.dueDate,1):'',status:'pendente',paidDate:'',compMonth:x.compMonth?addMonths(x.compMonth+'-01',1).slice(0,7):'',recurring:true,createdAt:new Date().toISOString()};
  if(c.account153)c.account153={...c.account153,date:''};
  x.recurring=true;list().push(c);if(saveData())toast(`Lançada de novo em ${dayText(c.date)} (pendente).`);return;
 }
 if(act==='del'){
  if(!confirm(`Excluir a despesa "${x.description}" de ${money(x.amount)}?`))return;
  data.expenses=list().filter(i=>i.id!==x.id);if(saveData()){if(editId===x.id)closeForm();toast('Despesa excluída.');}
 }
}

function revealExpense15912(eid){
 if(denied())return;const x=list().find(v=>v.id===eid);if(!x)return toast('Despesa não localizada.',true);
 if(x.partner1582)return toast('Despesa vinculada: utilize Prestação de contas dos sócios.',true);
 window.goTo('financeiro');
 if(x.document153){window.ckr153OpenDocuments?.(x.id);return;}
 $('finPreset').value='tudo';setPreset('tudo');$('finFiltroData').value='lancamento';$('finFiltroCat').value='';$('finFiltroForma').value='';$('finFiltroStatus').value='';$('finBusca').value='';render();
 const row=[...$('finLista').querySelectorAll('[data-fin-row]')].find(r=>r.dataset.finRow===eid);
 if(row){row.scrollIntoView({block:'nearest',behavior:'smooth'});row.classList.add('fin15912-highlight');setTimeout(()=>row.classList.remove('fin15912-highlight'),4000);}
 fillForm(x);
}
function prepareQuickPayment15912(cur,day,method,account,snap){
 if(!cur||cur.status==='pago'||cur.canceled||cur.forecast===true||cur.partner1582||cur.document153)throw Error('Obrigação indisponível ou já paga.');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||day>todayISO()||!METHODS.includes(method)||!CAIXA.some(([k])=>k===account)||!(Number(cur.amount)>0))throw Error('Confira a data efetiva e a conta.');
 const comp=cur.compMonth||String(snap?.date||'').slice(0,7);
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(comp))throw Error('Competência original ausente. Use Editar e confira antes da baixa.');
 return {...cur,status:'pago',paidDate:day,method,account,payments:[{method,account,amount:Number(cur.amount)}],compMonth:comp,updatedAt:new Date().toISOString()};
}
function openQuickPay15912(eid){
 if(denied()||window.ckrSaveLocked)return;
 const x=list().find(v=>v.id===eid);if(!x||x.status==='pago'||x.canceled||x.forecast===true)return toast('Obrigação indisponível ou já paga.',true);
 if(x.partner1582)return toast('Despesa vinculada: utilize Prestação de contas dos sócios.',true);
 if(x.document153){window.ckr153OpenDocuments?.(x.id,true);return;}
 if(x.itemId===FORNECEDOR_ITEM||payList(x).length>1){revealExpense15912(eid);return;}
 const old=JSON.stringify(x),dlg=document.createElement('dialog');dlg.className='loan15912-dialog';
 dlg.innerHTML=`<form class="loan15912-form"><header><div><h2>Registrar pagamento</h2><p>${esc(x.description)} · ${money(x.amount)}</p><small>Vencimento: ${dayText(x.dueDate)} · lançamento: ${dayText(x.date)}</small></div><button type="button" data-close class="button button-light">Fechar</button></header><label class="field">Data efetiva<input name="paid" type="date" value="${todayISO()}" max="${todayISO()}" required></label><label class="field">Conta de origem<select name="account" required>${expenseAccountOptions()}</select></label><details class="ux53-method"><summary>Forma de pagamento (opcional; informe se boleto)</summary><label class="field">Forma<select name="method">${METHODS.map(m=>'<option>'+esc(m)+'</option>').join('')}</select></label></details><p class="loan15912-note">Somente após o pagamento real. A data da obrigação e a competência original serão preservadas. Nenhum novo boleto será criado.</p><p class="loan15912-error" role="alert"></p><div class="loan15912-actions"><button class="button button-primary" type="submit">Confirmar baixa</button></div></form>`;
 document.body.append(dlg);const form=dlg.querySelector('form'),f=form.elements;f.method.value=METHODS.includes(x.method)?x.method:METHODS[0];if((x.method&&x.method!==METHODS[0]&&METHODS.includes(x.method))||(x.dueDate&&x.dueDate<todayISO()))dlg.querySelector('.ux53-method').open=true;f.account.value=CAIXA.some(([k])=>k===x.account)?x.account:'';
 dlg.querySelector('[data-close]').onclick=()=>dlg.close();dlg.addEventListener('close',()=>dlg.remove(),{once:true});
 form.onsubmit=e=>{e.preventDefault();const b=form.querySelector('[type=submit]'),err=form.querySelector('[role=alert]');if(b.disabled)return;b.disabled=true;try{
  const cur=list().find(v=>v.id===eid),day=f.paid.value,account=f.account.value,method=resolveMethod53(f.method.value,account);
  if(!cur||JSON.stringify(cur)!==old||cur.status==='pago')throw Error('A obrigação mudou. Feche e confira novamente.');
  const before=JSON.parse(JSON.stringify(data)),snap=window.ckr153Snapshot?.(cur);
  Object.assign(cur,prepareQuickPayment15912(cur,day,method,account,snap));
  try{if(cur.peopleAdvance521)window.ckrControladoria1605.autoLink(data,cur,cur.peopleAdvance521,currentUserName(),id);}catch(e){data=before;throw e;}
  if(!saveData()){if(!window.ckrSaveLocked)data=before;throw Error('Baixa não confirmada. Confira antes de tentar novamente.');}
  dlg.close();toast('Pagamento registrado na conta selecionada.');
  if(cur.dueDate&&day>cur.dueDate&&method==='Boleto'&&!cur.lateFeeSource)window.ckrOferecerJurosBoleto({key:'expense:'+cur.id,label:cur.description,due:cur.dueDate,date:day,method,account});
 }catch(e){err.textContent=e.message;b.disabled=false;}};
 dlg.showModal();
}
window.ckr15912Expense={view:revealExpense15912,pay:openQuickPay15912};

function exportCsv(){
 const rows=filtered(),cell=v=>{const s=String(v??'');return /[";\n\r]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;},today=todayISO();
 const head=['Data','Categoria','Descrição','Forma de pagamento','Conta de origem','Vencimento','Pagamento','Situação','Valor (R$)','Recorrente','Observação'];
 const lines=[head.join(';')].concat(rows.map(x=>[dayText(x.date),x.category,x.description,payList(x).map(p=>p.method+(payList(x).length>1?' '+money(p.amount):'')).join(' + '),payList(x).map(p=>accLabel(p.account)||'—').join(' + '),x.dueDate?dayText(x.dueDate):'',x.paidDate?dayText(x.paidDate):'',statusOf(x,today),Number(x.amount||0).toFixed(2).replace('.',','),x.recurring?'Sim':'Não',x.note].map(cell).join(';')));
 const blob=new Blob(['\ufeff'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'}),a=document.createElement('a');
 a.href=URL.createObjectURL(blob);a.download=`despesas-${todayISO()}.csv`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 toast('Planilha de despesas exportada.');
}

// ---------- gerenciar itens do catálogo ----------
function closeItems(){const m=document.getElementById('finItemsModal');if(m)m.remove();document.removeEventListener('keydown',itemsEsc);}
function itemsEsc(ev){if(ev.key==='Escape')closeItems();}
const dupItem=(name,category,exceptId)=>catalog().some(i=>i.id!==exceptId&&i.category===category&&fold(i.name)===fold(name));
function lineOptions(sel){
 const L=window.ckrDreLines||[],G=window.ckrDreGroups||[];
 return '<option value="">Escolha a linha da DRE…</option>'+G.map(([g,n])=>`<optgroup label="${esc(n)}">${L.filter(l=>l[2]===g).map(l=>`<option value="${l[0]}"${l[0]===sel?' selected':''}>${esc(l[1])}</option>`).join('')}</optgroup>`).join('');
}
const reserveClasses=[['','Não classificada'],['monthly','Essencial mensal'],['annual','Essencial anual'],['none','Não essencial']];
function reserveOptions(value){return reserveClasses.map(([k,label])=>`<option value="${k}"${k===(value||'')?' selected':''}>${label}</option>`).join('');}
function contingencyValue(raw){if(raw.trim()==='')return null;const v=Number(raw);return Number.isFinite(v)&&v>=0&&Number.isSafeInteger(Math.round(v*100))?r2(v):NaN;}
window.ckrReservaClassificacoes=()=>catalog().map(i=>({id:i.id,name:i.name,active:i.active!==false,classification:reserveClasses.some(([k])=>k===i.reserveClass)?i.reserveClass:'',contingency:i.reserveContingency==null?null:Number(i.reserveContingency)}));
function openItems(fromForm){
 if(denied())return;
 if(window.ckr153OpenCatalog){window.ckr153OpenCatalog();return;}
 if(!(window.ckrDreLines&&window.ckrDreLines.length)){toast('A DRE não carregou: recarregue a página e tente de novo.',true);return;}
 closeItems();
 const S='padding:8px 10px;border:1px solid #d9dfe9;border-radius:8px;font:inherit;font-size:13px;min-height:40px;box-sizing:border-box';
 const m=document.createElement('div');m.id='finItemsModal';m.className='users-modal';m.setAttribute('role','dialog');m.setAttribute('aria-modal','true');
 m.innerHTML=`<div class="users-card" style="width:min(100%,920px)">
  <div class="users-heading"><div><p class="auth-eyebrow">DESPESAS</p><h2>Itens do catálogo</h2><p>Cada item define a linha da DRE e a competência padrão. Renomear não quebra o histórico; item sem uso é desativado, não apagado. A classificação da reserva é independente da DRE; a contingência é opcional, na mesma periodicidade do item (mensal ou anual). Vazio utiliza o valor normal. Não altera despesas lançadas.</p></div><button type="button" class="users-close" data-it-close aria-label="Fechar">×</button></div>
  <div id="finItCriar" style="margin-top:14px;padding:12px;border:1px solid #e6eaf1;border-radius:12px;display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end">
   <label style="flex:1 1 180px;display:grid;gap:4px;font-size:12px;font-weight:700;color:#536178">Nome do item<input id="finItNome" maxlength="60" placeholder="Ex.: Salário Maria" style="${S};width:100%"></label>
   <label style="flex:1 1 140px;display:grid;gap:4px;font-size:12px;font-weight:700;color:#536178">Categoria<select id="finItCat" style="${S};width:100%">${cats().map(c=>`<option>${esc(c)}</option>`).join('')}</select></label>
   <label style="flex:1 1 220px;display:grid;gap:4px;font-size:12px;font-weight:700;color:#536178">Linha da DRE (obrigatória)<select id="finItLinha" style="${S};width:100%">${lineOptions('')}</select></label>
   <label style="flex:1 1 150px;display:grid;gap:4px;font-size:12px;font-weight:700;color:#536178">Competência padrão<select id="finItComp" style="${S};width:100%"><option value="pag">Mês do pagamento</option><option value="ant">Mês anterior</option></select></label>
   <label style="flex:1 1 170px;display:grid;gap:4px;font-size:12px;font-weight:700;color:#536178">Classificação da reserva<select id="finItReserva" style="${S};width:100%">${reserveOptions('')}</select></label>
   <label style="flex:1 1 170px;display:grid;gap:4px;font-size:12px;font-weight:700;color:#536178">Contingência (R$, opcional)<input id="finItCont" type="number" min="0" step="0.01" placeholder="Valor normal" style="${S};width:100%"></label>
   <button type="button" class="button button-primary" id="finItSalvar">＋ Criar item</button>
  </div>
  <p id="finItErro" class="auth-error" role="alert"></p>
  <div id="finItLista"></div></div>`;
 document.body.appendChild(m);
 const q=id=>m.querySelector('#'+id);
 if($('finCat').value)q('finItCat').value=$('finCat').value;
 function draw(){
  const all=catalog(),cs=cats().filter(c=>all.some(i=>i.category===c));
  q('finItLista').innerHTML=cs.map(c=>`<h4 style="margin:16px 0 4px;font-size:13px">${esc(c)}</h4>`+all.filter(i=>i.category===c).sort(byNamePt).map(i=>`<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:7px 0;border-bottom:1px solid #f0f2f6${i.active===false?';opacity:.55':''}"><input data-it="${esc(i.id)}" data-f="name" value="${esc(i.name)}" maxlength="60" style="${S};flex:1 1 200px;min-width:0"><select data-it="${esc(i.id)}" data-f="line" style="${S};flex:1 1 200px;min-width:0">${lineOptions(i.line)}</select><select data-it="${esc(i.id)}" data-f="comp" style="${S};flex:0 1 160px"><option value="pag"${i.comp!=='ant'?' selected':''}>Mês do pagamento</option><option value="ant"${i.comp==='ant'?' selected':''}>Mês anterior</option></select><label style="flex:1 1 165px;font-size:11px">Reserva<select aria-label="Classificação da reserva" data-it="${esc(i.id)}" data-f="reserveClass" style="${S};width:100%">${reserveOptions(i.reserveClass)}</select></label><label style="flex:1 1 145px;font-size:11px">Contingência (R$)<input aria-label="Valor em contingência" type="number" min="0" step="0.01" data-it="${esc(i.id)}" data-f="reserveContingency" value="${i.reserveContingency==null?'':esc(String(i.reserveContingency))}" placeholder="Valor normal" style="${S};width:100%" ${['monthly','annual'].includes(i.reserveClass)?'':'disabled'}></label><label style="display:flex;gap:5px;align-items:center;font-size:12px;white-space:nowrap"><input type="checkbox" data-it="${esc(i.id)}" data-f="active"${i.active!==false?' checked':''} style="width:18px;min-height:0;height:18px"> Ativo</label></div>`).join('')).join('');
 }
 draw();
 m.addEventListener('click',ev=>{if(ev.target===m||ev.target.closest('[data-it-close]'))closeItems();});
 m.addEventListener('change',ev=>{
  const el=ev.target,it=itemById(el.dataset.it),f=el.dataset.f;if(!it||!f)return;
  if(denied()){draw();return;}
  if(f==='reserveClass'||f==='reserveContingency'){
   const old={...it};
   if(f==='reserveClass'){
    if(!reserveClasses.some(([k])=>k===el.value)){draw();return;}
    if(it.line==='retiradasSocios'&&el.value!=='none'){toast('Retiradas particulares não integram a reserva empresarial.',true);draw();return;}
    if(it.reserveClass!==el.value)it.reserveContingency=null; // mudança de periodicidade exige novo valor explícito
    it.reserveClass=el.value;
   }else{
    if(!['monthly','annual'].includes(it.reserveClass)){draw();return;}
    const v=contingencyValue(el.value);if(Number.isNaN(v)){toast('Informe um valor de contingência válido e não negativo.',true);draw();return;}
    it.reserveContingency=v;
   }
   if(saveData()){toast('Parâmetro da reserva atualizado.');}else{delete it.reserveClass;delete it.reserveContingency;Object.assign(it,old);}
   if(m.isConnected)draw();return;
  }
  if(f==='name'){
   const n=el.value.trim().slice(0,60);
   if(!n){toast('O nome não pode ficar vazio.',true);draw();return;}
   if(dupItem(n,it.category,it.id)){toast('Já existe um item com esse nome nesta categoria.',true);draw();return;}
   if(n!==it.name){it.name=n;}   // o histórico acompanha o novo nome
  }else if(f==='line'){
   if(!el.value){toast('Escolha a linha da DRE do item.',true);draw();return;}
   if(list().some(x=>x.itemId===it.id&&x.appropriation)&&!window.ckrApropriacaoLinhaPermitida?.(el.value)){toast('Há despesas antecipadas vinculadas; revise a apropriação antes de mudar esta linha.',true);draw();return;}
   it.line=el.value;if(it.line==='retiradasSocios'){it.reserveClass='none';it.reserveContingency=null;it.comp='pag';}
  }else if(f==='comp')it.comp=el.value==='ant'?'ant':'pag';
  else if(f==='active')it.active=el.checked;
  if(saveData()){toast('Item atualizado.');if(m.isConnected)draw();}
 });
 q('finItSalvar').addEventListener('click',()=>{
  if(denied())return;
  const err=t=>{q('finItErro').textContent=t;},name=q('finItNome').value.trim(),category=q('finItCat').value,line=q('finItLinha').value,comp=q('finItComp').value==='ant'?'ant':'pag';
  err('');
  if(!name)return err('Informe o nome do item.');
  if(!category)return err('Escolha a categoria.');
  if(!line)return err('Escolha a linha da DRE: é ela que decide onde a despesa aparece.');
  if(dupItem(name,category,''))return err('Já existe um item com esse nome nesta categoria.');
  const reserveClass=q('finItReserva').value, reserveContingency=['monthly','annual'].includes(reserveClass)?contingencyValue(q('finItCont').value):null;
  if(Number.isNaN(reserveContingency))return err('Informe um valor de contingência válido e não negativo.');
  const it={reserveClass,reserveContingency,id:'it_'+id().replace(/-/g,'').slice(0,12),name,category,line,comp,active:true,createdAt:new Date().toISOString()};
  catalog().push(it);
  if(saveData()){
   toast('Item criado no catálogo.');
   if(fromForm){closeItems();$('finCat').value=category;renderItems(it.id);compManual=false;syncComp();$('finValor').focus();return;}
   q('finItNome').value='';q('finItLinha').value='';q('finItReserva').value='';q('finItCont').value='';syncNewReserve();draw();
  }
 });
 function syncNewReserve(){const enabled=['monthly','annual'].includes(q('finItReserva').value);q('finItCont').disabled=!enabled;if(!enabled)q('finItCont').value='';}
 q('finItReserva').addEventListener('change',()=>{q('finItCont').value='';syncNewReserve();});syncNewReserve();
 document.addEventListener('keydown',itemsEsc);
 setTimeout(()=>q('finItNome').focus(),50);
}

// ---------- ligações ----------
let monthStep53=false;
function togglePeriod531(open){const picker=$('finPicker531'),button=$('finDates53');picker.hidden=!open;button.setAttribute('aria-expanded',String(open));}
function syncPeriod53(){
 const {s,e}=period(),custom=$('finPreset').value==='custom';
 for(const id of ['finDe','finAte'])$(id).closest('label').hidden=!custom;
 const h=$('finMonth53');
 if(h){
  const last=s?localDateKey(new Date(Number(s.slice(0,4)),Number(s.slice(5,7)),0)):'';
  const month=s&&e&&s.endsWith('-01')&&e===last;
  const label=month?new Date(s+'T12:00:00').toLocaleDateString('pt-BR',{month:'long',year:'numeric'}):s||e?(s?dayText(s):'Início')+' – '+(e?dayText(e):'Hoje'):'Todos os períodos';
  h.textContent=label.charAt(0).toUpperCase()+label.slice(1);
 }
}
function stepMonth53(delta){const {s}=period(),base=s||todayISO(),t=new Date(base.slice(0,7)+'-01T12:00:00');t.setMonth(t.getMonth()+delta);$('finDe').value=localDateKey(t);$('finAte').value=localDateKey(new Date(t.getFullYear(),t.getMonth()+1,0));$('finPreset').value='custom';monthStep53=true;togglePeriod531(false);render();}
function init(){
 if(!$('panel-financeiro'))return;
  $('finFiltroForma').innerHTML='<option value="">Todas as formas</option>'+METHODS.map(m=>`<option>${esc(m)}</option>`).join('');
 bindMoneyMask($('finValor'));
 setPreset('mes');resetForm();syncPeriod53();
 $('finDates53').onclick=()=>togglePeriod531($('finPicker531').hidden);
 $('finCloseDates531').onclick=()=>{togglePeriod531(false);$('finDates53').focus();};
 $('finPrev53').onclick=()=>stepMonth53(-1);$('finNext53').onclick=()=>stepMonth53(1);
 for(const [id,st] of [['finOpenOver53','vencida'],['finOpenToday532','hoje'],['finOpenDue53','futuras'],['finOpenUndated532','semdata']])$(id).onclick=()=>{$('finFiltroStatus').value=st;$('finFiltroCat').value='';$('finFiltroForma').value='';$('finBusca').value='';renderList();window.ckrUIReveal?.('finLista');};
 $('finOpenAnalysis53').onclick=()=>{window.goTo('fluxo');window.ckrUIReveal?.('finAnalysis53');};
 for(const id of ['fcPreset','fcDe','fcAte'])$(id)?.addEventListener('change',()=>queueMicrotask(()=>{if($('panel-fluxo')?.classList.contains('active')){renderFlowAnalysis53();renderYear();renderGoalAndCompare();}}));
 $('finPreset').addEventListener('change',()=>{monthStep53=false;setPreset($('finPreset').value);if($('finPreset').value!=='custom')togglePeriod531(false);render();});
 ['finDe','finAte'].forEach(k=>$(k).addEventListener('change',()=>{monthStep53=false;$('finPreset').value='custom';render();}));
 ['finFiltroData','finFiltroCat','finFiltroForma','finFiltroStatus'].forEach(k=>$(k).addEventListener('change',renderList));
 $('finBusca').addEventListener('input',renderList);
 $('finQuickFilters533').addEventListener('click',e=>{const btn=e.target.closest('[data-fin-filter]');if(!btn)return;$('finFiltroStatus').value=btn.dataset.finFilter;renderList();});
 $('finToggleFilters533').addEventListener('click',()=>{const p=$('finMoreFilters533');p.hidden=!p.hidden;$('finToggleFilters533').setAttribute('aria-expanded',String(!p.hidden));});
 $('finClearFilters533').addEventListener('click',()=>{$('finFiltroData').value='lancamento';$('finFiltroCat').value='';$('finFiltroForma').value='';$('finFiltroStatus').value='';$('finBusca').value='';renderList();});
 $('finToggleColumns533').addEventListener('click',()=>{const on=$('finListCard533').classList.toggle('fin533-full');$('finToggleColumns533').setAttribute('aria-pressed',String(on));$('finToggleColumns533').textContent=on?'Voltar à lista compacta':'Exibir colunas completas';});
 $('finLista').addEventListener('click',e=>{const summary=e.target.closest('.fin533-menu>summary');if(summary)for(const d of $('finLista').querySelectorAll('.fin533-menu[open]'))if(d!==summary.parentElement)d.open=false;});

 $('finNovo').addEventListener('click',()=>{if(denied())return;resetForm();openForm();});
 $('finCancelar').addEventListener('click',closeForm);
 $('finAddPag').addEventListener('click',onAddPay);$('finPagtos').addEventListener('click',onPagClick);$('finPagtos').addEventListener('input',paySum);$('finValor').addEventListener('input',paySum);
 $('finForm').addEventListener('submit',save);$('finNovaConta').style.display='none';
 $('finFornecedorLista').addEventListener('click',e=>{
  const b=e.target.closest('[data-fin-fab][data-fin-inst]');if(!b)return;
  if(denied())return;
  if(typeof window.ckrPagarParcelaFabrica!=='function'){toast('O módulo Pedidos à Fábrica não carregou. Atualize o programa antes de pagar.',true);return;}
  window.ckrPagarParcelaFabrica(b.dataset.finFab,b.dataset.finInst);
 });
 $('finStatus').addEventListener('change',syncForm);$('finTipo').addEventListener('change',syncForm);
 $('finData').addEventListener('change',syncForm);
 $('finCat').addEventListener('change',()=>{catHint();renderItems($('finCat').value==='Fornecedores'?FORNECEDOR_ITEM:undefined);compManual=false;syncComp();renderSupplierInstallments();if($('finFornecedorAvulsa'))$('finFornecedorAvulsa').checked=false;});
 $('finStatus').addEventListener('change',renderImpact1605);
 $('finItem').addEventListener('change',()=>{compManual=false;syncComp();supplierItemHint();renderImpact1605();syncAdvance521();});
 $('finComp').addEventListener('input',()=>{compManual=true;syncComp();});
 $('finAprop').addEventListener('change',()=>{if($('finAprop').value==='monthly'&&!$('finComp').value)$('finComp').value=formBase().slice(0,7);if($('finAprop').value==='monthly')compManual=true;syncAprop();});
 $('finApropMeses').addEventListener('input',syncAprop);$('finValor').addEventListener('input',syncAprop);
 $('finPago').addEventListener('change',syncComp);
 $('finNovoItem').addEventListener('click',()=>openItems(true));
 $('finGerItens').addEventListener('click',()=>openItems(false));
 $('finNovaCat').addEventListener('click',()=>{
  if(denied())return;
  const n=(prompt('Nome da nova categoria:')||'').trim().slice(0,30);if(!n)return;
  const ex=cats().find(c=>fold(c)===fold(n));
  if(ex){$('finCat').value=ex;catHint();return;}
  cfg().expenseCats=[...(cfg().expenseCats||[]),n];
  if(saveData()){syncCats();$('finCat').value=n;catHint();toast('Categoria criada.');}
 });
 $('finLista').addEventListener('click',onListClick);
 $('finCsv').addEventListener('click',exportCsv);
}
try{
 catalog();ensureSupplierItem();
 init();
 diag.inicializado=true;
 diag.quantidadeDespesas=Array.isArray(data.expenses)?data.expenses.length:-1;
 diag.quantidadeMovimentos=Array.isArray(data.movements)?data.movements.length:-1;
}catch(err){diag.erroInicial=String(err?.message||err);finError(err);}

// Atualiza junto com o resto do sistema e ao abrir o painel.
const baseRender=window.renderAll;
window.renderAll=function(){baseRender();render();};
const baseGoTo=window.goTo;
window.goTo=function(name){baseGoTo.apply(this,arguments);if(name==='financeiro'||name==='fluxo')render();};
// Abre a despesa avulsa somente após confirmar a baixa original. Nenhuma taxa é presumida.
window.ckrOferecerJurosBoleto=function(info){
 if(!info?.key||!info.due||!(info.date>info.due)||denied()||window.ckrSaveLocked)return false;
 const existing=list().find(x=>x.lateFeeSource===info.key);
 if(existing){if(confirm('Já existem juros vinculados a este boleto. Deseja revisar a despesa existente?')){window.goTo('financeiro');fillForm(existing);}return false;}
 if(!confirm('Boleto pago após o vencimento ('+dayText(info.due)+'). Houve juros ou multa de atraso? Deseja abrir Gestão de Despesas para registrar somente o acréscimo?'))return false;
 const all=catalog();let it=all.find(x=>x.id==='it_juros_pagos'&&x.active!==false&&x.line==='jurosPassivos')||all.find(x=>x.active!==false&&x.line==='jurosPassivos');
 if(!it){toast('Não há item ativo Financeiras / Juros pagos. Cadastre ou reative um item financeiro para registrar os encargos.',true);window.goTo('financeiro');return false;}
 window.goTo('financeiro');resetForm();syncCats();lateFeeDraft=info;
 $('finCat').value=it.category;renderItems(it.id);$('finData').value=info.date;$('finPago').value=info.date;$('finStatus').value='pago';$('finVenc').value=info.date;$('finTipo').value='avulsa';
 const ac=CAIXA.some(([a])=>a===info.account)?info.account:'';
 setPays([{method:METHODS.includes(info.method)?info.method:'Boleto',account:ac,amount:0}]);
 if(!ac){const sel=$('finPagtos').querySelector('.pg-c'),opt=document.createElement('option');opt.value='';opt.textContent='Selecione a conta real dos juros';sel.prepend(opt);sel.value='';}
 $('finObs').value=('Juros/multa de atraso · '+info.label+' · vencimento '+dayText(info.due)+' · principal já lançado.').slice(0,180);
 $('finFormTitulo').textContent='Registrar juros do boleto';$('finFormBadge').textContent='ENCARGOS DE ATRASO';$('finValor').value='';syncForm();catHint();openForm();setTimeout(()=>$('finValor').focus({preventScroll:true}),300);return true;
};
window.ckrAccountOptions=accountOptions;   // usado por Pedidos à fábrica (conta de origem do pagamento)
// Usado pelo extrato do Caixa: abre a despesa para edição.
window.ckrDespesaEdit=function(eid){if(denied())return;const x=list().find(i=>i.id===eid);if(!x){toast('Despesa não encontrada.',true);return;}fillForm(x);};
setInterval(updateBadges,600000);
render();
})();
