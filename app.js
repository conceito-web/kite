/* Conceito release 160.6.2.2 */
'use strict';
const STORAGE_KEY = 'ckr_estoque_web_v2';
let ckrKnownRaw626=null,ckrWriter626='pending';
if(!navigator.locks?.request)ckrWriter626='fallback';
let data = loadData();
window.ckrRestoreBusy626=false;
function ckrStorageNotice626(message){
 if(!document.body)return;
 let el=document.getElementById('ckrStorage626');
 if(!el){el=document.createElement('div');el.id='ckrStorage626';el.setAttribute('role','alert');el.style.cssText='position:fixed;bottom:12px;left:12px;right:12px;z-index:99998;background:#fff;color:#8c1e22;border:1px solid #b84b50;border-radius:10px;padding:12px;font-size:14px;box-shadow:0 4px 22px #0002';document.body.append(el);}
 el.textContent=message; 
}
function ckrGuard626(restore=false){
 if(ckrWriter626==='pending')throw Error('Aguarde a liberação do armazenamento e tente novamente.');
 if(ckrWriter626==='reader')throw Error('Outra aba do Conceito está ativa. Feche-a e recarregue esta página.');
 if(window.ckrRestoreBusy626&&!restore)throw Error('Restauração em andamento. Aguarde.');
 if(localStorage.getItem(STORAGE_KEY)!==ckrKnownRaw626){window.ckrSaveLocked=true;throw Error('Dados alterados em outra aba. Não repita o lançamento. Recarregue e confira o histórico.');}
}
function ckrWriteRaw626(raw,restore=false){
 ckrGuard626(restore);
 if(raw===null)localStorage.removeItem(STORAGE_KEY);else localStorage.setItem(STORAGE_KEY,raw);
 if(localStorage.getItem(STORAGE_KEY)!==raw)throw Error('A gravação não pôde ser conferida.');
 ckrKnownRaw626=raw;
}
window.ckrStorageMode626=()=>ckrWriter626;
if(ckrWriter626==='pending')navigator.locks.request('conceito-ckr-writer-626',{ifAvailable:true},async lock=>{
 if(!lock){ckrWriter626='reader';ckrStorageNotice626('Somente consulta: outra aba está ativa. Feche-a e recarregue para registrar operações.');return;}
 ckrWriter626='ready';
 try{ckrGuard626();}catch(e){ckrStorageNotice626(e.message);}
 await new Promise(()=>{});
}).catch(()=>{ckrWriter626='reader';ckrStorageNotice626('Não foi possível reservar o armazenamento para gravação. Recarregue a página.');});
window.addEventListener('storage',e=>{if((e.key===STORAGE_KEY||e.key===null)&&localStorage.getItem(STORAGE_KEY)!==ckrKnownRaw626){window.ckrSaveLocked=true;ckrStorageNotice626('Dados atualizados em outra aba. Recarregue antes de registrar novas operações.');}});
let editingId = null;
let lastAutoCode = ''; // último código sugerido automaticamente (para atualizar o campo sem apagar o que o usuário digitou)
let toastTimer;
let saleCart = [];
let lastReceipt = null;
let editingSale = null; // venda sendo editada em "Registrar venda"

function emptyData(){return {version:4,products:[],movements:[],customers:[],cashSessions:[],xmlImports:[],receivables:[],quotes:[],preorders:[],productLinks:{},factoryLedger:[],factoryOrders:[],factoryCreditsManual:[],expenses:[],expenseCatalog:[],taxNotes:[],taxCfg:{},taxAdj:{},cashLedger:[],cashConfig:{},settings:{}};}
const receivables=()=>data.receivables||(data.receivables=[]);
function loadData(){try{const raw=localStorage.getItem(STORAGE_KEY);ckrKnownRaw626=raw;if(!raw)return emptyData();const parsed=JSON.parse(raw);if(!parsed||typeof parsed!=='object'||!Array.isArray(parsed.products)||!Array.isArray(parsed.movements)){window.ckrStorageCorrompido=true;return emptyData();}if(!Array.isArray(parsed.customers))parsed.customers=[];if(!Array.isArray(parsed.receivables))parsed.receivables=[];if(!Array.isArray(parsed.quotes))parsed.quotes=[];if(!Array.isArray(parsed.preorders))parsed.preorders=[];if(!parsed.productLinks||typeof parsed.productLinks!=='object'||Array.isArray(parsed.productLinks))parsed.productLinks={};if(!Array.isArray(parsed.factoryLedger))parsed.factoryLedger=[];if(!Array.isArray(parsed.expenses))parsed.expenses=[];if(!Array.isArray(parsed.taxNotes))parsed.taxNotes=[];if(!parsed.settings||typeof parsed.settings!=='object')parsed.settings={};if(!parsed.taxCfg||typeof parsed.taxCfg!=='object')parsed.taxCfg={};if(!parsed.taxAdj||typeof parsed.taxAdj!=='object')parsed.taxAdj={};return parsed;}catch(e){window.ckrStorageCorrompido=true;return emptyData();}}
// v144: persistência e atualização visual são etapas independentes.
// Bloqueia novas operações até recarregar quando uma dessas etapas falha, sem apagar dados.
function showSaveSafetyNotice(saved,error){
 window.ckrSaveLocked=true;
 console.error(saved?'Conceito: dados gravados; falha ao atualizar a interface.':'Conceito: gravação não concluída.',error);
 const heading=saved?'Registro gravado — atualização visual incompleta':'Registro NÃO gravado';
 const detail=saved?'A operação já foi salva. Não a repita. Recarregue e confira o registro no histórico.':'Não repita a operação nesta tela. Recarregue, confira o último registro salvo e verifique o espaço disponível. Alterações não gravadas serão descartadas ao recarregar.';
 try{
  let dialog=document.getElementById('ckrSaveSafetyNotice');
  if(dialog)dialog.remove();
  dialog=document.createElement('dialog');dialog.id='ckrSaveSafetyNotice';dialog.setAttribute('aria-labelledby','ckrSaveSafetyTitle');
  dialog.style.cssText='width:min(92vw,460px);max-width:92vw;box-sizing:border-box;padding:22px;border:1px solid #d1d9e6;border-radius:14px;background:white;color:#142238;box-shadow:0 20px 70px #0005;z-index:2147483647';
  const title=document.createElement('h2');title.id='ckrSaveSafetyTitle';title.textContent=heading;title.style.cssText='font-size:19px;margin:0 0 12px';
  const body=document.createElement('p');body.textContent=detail;body.style.cssText='line-height:1.5;margin:0 0 18px';
  const button=document.createElement('button');button.type='button';button.textContent='Recarregar e conferir';button.className='primary-button';button.style.cssText='padding:10px 16px;border:0;border-radius:8px;background:#2458cc;color:white;cursor:pointer';button.addEventListener('click',()=>location.reload());
  dialog.append(title,body,button);document.body.appendChild(dialog);dialog.addEventListener('cancel',e=>e.preventDefault());
  if(typeof dialog.showModal==='function')dialog.showModal();else{dialog.setAttribute('open','');dialog.style.cssText+=';position:fixed;inset:0;margin:auto;box-shadow:0 0 0 100vmax #0008';}
 }catch(_){try{alert(heading+'\n\n'+detail);}catch(__){}}
}
function saveData(){
 try{ckrGuard626();}catch(e){if(!window.ckrRestoreBusy626)window.ckrSaveLocked=true;toast(e.message,true);return false;}
 if(window.ckrStorageCorrompido){toast('Gravação bloqueada: dados locais ilegíveis. Abra Backup e transferência e restaure uma cópia válida.',true);return false;}
 if(window.ckrSaveLocked){toast('Gravação bloqueada até recarregar e conferir o último registro.',true);return false;}
 if(data.settings?.loans15912?.loans?.length&&!window.ckrLoans15912){toast('Gravação bloqueada: o controle de empréstimos não foi carregado. Reabra a versão atualizada sem apagar os dados.',true);return false;}
 if(window.ckrLoans15912){try{window.ckrLoans15912.validate(data);}catch(e){try{const raw=localStorage.getItem(STORAGE_KEY);if(raw)data=JSON.parse(raw);renderAll();}catch(_){}toast('Parcerias: '+e.message,true);return false;}}
 if(data.settings?.controladoria1605){try{if(!window.ckrControladoria1605)throw Error('Controle gerencial não carregado.');window.ckrControladoria1605.validate(data);}catch(e){toast(e.message,true);return false;}}
 if(window.ckr1582BeforeSave&&!window.ckr1582BeforeSave())return false;
 if(window.ckr153BeforeSave&&!window.ckr153BeforeSave())return false;
 try{
  const prior=ckrKnownRaw626?JSON.parse(ckrKnownRaw626):emptyData();
  const prev=new Map((prior.products||[]).map(p=>[p.id,p]));
  for(const p of data.products){const old=prev.get(p.id);if(!validLayers626(p)&&(!old||JSON.stringify([old.stock,old.layers,old.cost])!==JSON.stringify([p.stock,p.layers,p.cost])))throw Error('Alteração bloqueada: estoque/lotes inconsistentes. Confira o produto em Auditoria.');
  }
  ckrWriteRaw626(JSON.stringify(data));
 }
 catch(e){showSaveSafetyNotice(false,e);return false;}
 try{renderAll();}catch(e){showSaveSafetyNotice(true,e);}
 return true;
}
function id(){return (crypto&&crypto.randomUUID)?crypto.randomUUID():`${Date.now()}-${Math.random().toString(16).slice(2)}`;}
function money(n){return Number(n||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});}
// Converte valores digitados em centavos automaticamente: 1050 -> 10,50.
function parseMoneyInput(value){
 const raw=String(value??'').trim();
 if(!raw)return 0;
 const cleaned=raw.replace(/R\$\s?/g,'').replace(/\s/g,'');
 if(/[.,]/.test(cleaned)){
  const normalized=cleaned.replace(/\./g,'').replace(',','.');
  const n=Number(normalized);
  return Number.isFinite(n)?Math.max(0,n):0;
 }
 const digits=cleaned.replace(/\D/g,'');
 return digits?Number(digits)/100:0;
}
function parsePercentInput(value){
 const raw=String(value??'').trim();
 if(!raw)return 0;
 const n=Number(raw.replace(/\./g,'').replace(',','.'));
 return Number.isFinite(n)?Math.max(0,n):0;
}
function bindPercentInput(input){
 if(!input)return;
 input.addEventListener('focus',()=>{if(['0','0,00','0.00'].includes(input.value))input.value='';});
 input.addEventListener('blur',()=>{
  if(!input.value.trim())return;
  const n=Math.min(100,parsePercentInput(input.value));
  input.value=n.toLocaleString('pt-BR',{minimumFractionDigits:0,maximumFractionDigits:2});
 });
}
function formatMoneyDigits(value){
 const digits=String(value??'').replace(/\D/g,'');
 if(!digits)return '';
 const cents=Number(digits);
 return (cents/100).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
}
function bindMoneyMask(input, {percent=false}={}){
 if(!input||input.dataset.moneyMask==='1')return;
 input.dataset.moneyMask='1';
 input.setAttribute('inputmode','numeric');
 input.setAttribute('autocomplete','off');
 const toEnd=()=>{try{const l=input.value.length;input.setSelectionRange(l,l);}catch(e){}};
 const apply=(digits)=>{
  digits=String(digits||'').replace(/\D/g,'').replace(/^0+(?=\d)/,'').slice(0,12);
  let out=digits?formatMoneyDigits(digits):'';
  if(percent&&out&&parseMoneyInput(out)>100)out='100,00';
  input.value=out;
  toEnd();
  input.dispatchEvent(new Event('money-mask-updated',{bubbles:false}));
 };
 input.addEventListener('focus',()=>{
  if(['0','0,00','0.00'].includes(input.value))input.value='';
  setTimeout(toEnd,0);
 });
 // Sempre usa só os dígitos digitados: cada número novo entra pela direita (centavos).
 // Guarda o valor ANTES da digitação e soma o dígito novo pela direita,
 // mesmo que o teclado do celular altere o texto ou o cursor fique no meio.
 const snap=()=>{input._prev=input.value;input._sel=input.selectionStart!==input.selectionEnd;};
 input.addEventListener('beforeinput',snap);
 input.addEventListener('keydown',snap);
 input.addEventListener('input',e=>{
  const prev=String(input._prev??'').replace(/\D/g,'');
  const type=e&&e.inputType||'';
  const ch=e&&typeof e.data==='string'?e.data.replace(/\D/g,''):'';
  const hadSel=input._sel;input._prev=undefined;input._sel=false;
  if(hadSel||!input.value){apply(input.value);return;}
  if(type==='insertText'&&ch.length===1){apply(prev+ch);return;}
  if(type==='deleteContentBackward'||type==='deleteContentForward'){apply(prev.slice(0,-1));return;}
  apply(input.value);
 });
 // Colar "10,50" ou "R$ 1.234,56" mantém o valor correto.
 input.addEventListener('paste',e=>{
  const txt=(e.clipboardData||window.clipboardData).getData('text');
  if(!txt)return;
  e.preventDefault();
  const n=parseMoneyInput(txt);
  apply(String(Math.round(n*100)));
 });
 // Mantém o cursor sempre no fim (evita bagunça ao tocar no campo no celular).
 ['click','touchend','keyup'].forEach(ev=>input.addEventListener(ev,()=>setTimeout(toEnd,0)));
 input.addEventListener('blur',()=>{
  if(!input.value.trim())return;
  const n=parseMoneyInput(input.value);
  input.value=n.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
 });
}
// ===== Código automático e data de cadastro do produto =====
function todayISO(){const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
function dayText(s){const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(s||''));return m?`${m[3]}/${m[2]}/${m[1]}`:'—';}
// Próximo código no padrão CON-001, CON-002... (usa o maior número já existente, então nunca repete).
function nextProductCode(){let max=0;(data.products||[]).forEach(p=>{const m=/^CON-(\d+)$/i.exec(String(p.code||'').trim());if(m)max=Math.max(max,parseInt(m[1],10));});return 'CON-'+String(max+1).padStart(3,'0');}
function refreshAutoCode(){if(editingId)return;const el=document.getElementById('produtoCodigo');if(!el)return;const d=document.getElementById('produtoData');if(d&&!d.value)d.value=todayISO();if(!el.value||el.value===lastAutoCode){el.value=lastAutoCode=nextProductCode();}}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function toast(message,error=false){const el=document.getElementById('toast');el.textContent=message;el.classList.toggle('error',error);el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),3200);}
function productById(pid){return data.products.find(p=>p.id===pid);}
function recordMovement(type,p,qty,total,details='',extra={}){data.movements.unshift({id:id(),type,productId:p.id,productName:p.name,quantity:Number(qty),total:Number(total||0),details,date:new Date().toISOString(),...extra});}
// ===== PEPS (FIFO): primeiro que entra, primeiro que sai =====
// Cada produto guarda p.layers = [{id,qty,cost,date}] (lote mais antigo primeiro). p.stock continua sendo o total.
// Cada venda baixa dos lotes mais antigos e grava em m.fifo quais lotes usou (para devolver certo no cancelamento/edição).
function validLayers626(p){
 if(!p||p.stock==null||p.stock===''||!Number.isSafeInteger(Number(p.stock))||Number(p.stock)<0)return false;
 if(!Array.isArray(p.layers))return Number(p.stock)===0&&p.layers==null;
 const L=p.layers;
 return L.every(l=>l&&l.id&&Number.isSafeInteger(Number(l.qty))&&Number(l.qty)>0&&l.cost!=null&&l.cost!==''&&Number.isFinite(Number(l.cost))&&Number(l.cost)>=0)&&new Set(L.map(l=>l.id)).size===L.length&&L.reduce((n,l)=>n+Number(l.qty),0)===Number(p.stock);
}
function ensureLayers(p){return validLayers626(p)?(p.layers||[]).map(l=>({...l,qty:Number(l.qty),cost:Number(l.cost)})):[];}
function writableLayers626(p){if(!validLayers626(p))throw Error('Lotes PEPS inconsistentes. Confira o produto em Auditoria antes de movimentar.');if(!Array.isArray(p.layers))p.layers=[];return p.layers;}
function refreshCost(p){const l=(p.layers||[]).find(x=>x.qty>0);if(l)p.cost=l.cost;} // custo exibido = custo do próximo a sair
function stockValue(p){return ensureLayers(p).reduce((n,l)=>n+l.qty*l.cost,0);}
function stockIn(p,qty,cost){writableLayers626(p);const c=cost>0?Number(cost):Number(p.cost||0);p.layers.push({id:id(),qty,cost:c,date:new Date().toISOString()});p.stock=Number(p.stock||0)+qty;refreshCost(p);return c;}
function stockOut(p,qty,allocs){const L=writableLayers626(p);const totals=new Map();for(const a of allocs){const l=L.find(x=>x.id===a.lid);if(!l||!Number.isSafeInteger(Number(a.qty))||Number(a.qty)<=0||Number(l.cost)!==Number(a.cost))throw Error('Alocação PEPS inválida.');totals.set(a.lid,(totals.get(a.lid)||0)+Number(a.qty));}if([...totals.values()].reduce((n,q)=>n+q,0)!==Number(qty)||[...totals].some(([lid,q])=>q>Number(L.find(l=>l.id===lid).qty)))throw Error('Quantidade PEPS não confere.');for(const l of L)l.qty=Number(l.qty)-(totals.get(l.id)||0);p.layers=L.filter(l=>l.qty>0);p.stock=Number(p.stock)-Number(qty);refreshCost(p);}
function movAllocs(m,p){const A=m.fifo;if(!Array.isArray(A)||!A.length||A.some(a=>!a||!a.lid||!Number.isSafeInteger(Number(a.qty))||Number(a.qty)<=0||a.cost==null||a.cost===''||!Number.isFinite(Number(a.cost))||Number(a.cost)<0)||A.reduce((n,a)=>n+Number(a.qty),0)!==Number(m.quantity))throw Error('Movimento histórico sem alocação PEPS verificável; revisão manual necessária.');return A.map(a=>({...a,qty:Number(a.qty),cost:Number(a.cost)}));}
function restoreInto(L,allocs){allocs.forEach(a=>{const l=L.find(x=>x.id===a.lid);if(l){if(Number(l.cost)!==Number(a.cost))throw Error('Custo do lote original diverge.');l.qty=Number(l.qty)+Number(a.qty);}else L.push({id:a.lid,qty:a.qty,cost:a.cost,date:a.date||''});});L.sort((x,y)=>String(x.date||'').localeCompare(String(y.date||'')));}
function stockBack(p,m){writableLayers626(p);const L=ensureLayers(p);restoreInto(L,movAllocs(m,p));p.layers=L;p.stock=Number(p.stock||0)+Number(m.quantity||0);refreshCost(p);} // devolve ao(s) lote(s) de origem
// Simula a baixa PEPS das linhas (sem alterar nada). restoreMovs = lançamentos antigos devolvidos antes (edição de venda).
function planFifo(lines,restoreMovs=[]){
 const work={},get=pid=>{if(!work[pid]){const p=productById(pid);if(!validLayers626(p))throw Error("Lotes PEPS inconsistentes. Confira o estoque.");work[pid]=ensureLayers(p);}return work[pid];};
 restoreMovs.forEach(m=>restoreInto(get(m.productId),movAllocs(m,productById(m.productId))));
 return lines.map(it=>{
  let need=it.quantity,costTotal=0;const allocs=[];
  for(const l of get(it.productId)){if(need<=0)break;if(l.qty<=0)continue;const t=Math.min(l.qty,need);l.qty-=t;need-=t;allocs.push({lid:l.id,qty:t,cost:l.cost,date:l.date});costTotal+=t*l.cost;}
  if(need>0)throw Error('Estoque PEPS insuficiente para a operação.');
  costTotal=Math.round(costTotal*100)/100;
  return {allocs,costTotal,unitCost:it.quantity?costTotal/it.quantity:0};
 });
}
function layersText(p){if(!validLayers626(p))return 'Lotes inconsistentes: confira em Auditoria';const L=ensureLayers(p);return L.length>1&&new Set(L.map(l=>l.cost)).size>1?'Lotes (PEPS): '+L.map(l=>`${l.qty} × ${money(l.cost)}`).join(' → '):'';}
const stockExitReasons1581={retirada:'Retirada particular do sócio',brinde:'Brinde comercial',doacao:'Doação',avaria:'Avaria',extravio:'Extravio',consumo:'Consumo interno',inventario:'Divergência de inventário'};
function movementLabel1581(m){if(m.type==='emprestimo')return m.stockDelta15912>0?'Entrada por parceria':m.stockDelta15912<0?'Saída por parceria':'Posse de terceiro';if(m.type==='saida_nao_comercial')return m.canceled?'Saída estornada':'Saída não comercial';if(m.type==='venda')return m.canceled?'Venda cancelada':'Venda';if(m.type==='devolucao')return 'Devolução';return 'Entrada';}
function typePill(m){return `<span class="pill ${m.canceled?'cancelada':m.type==='saida_nao_comercial'?'venda':esc(m.type)}">${movementLabel1581(m)}</span>`;}
function stockExitPlan1581(p,qty){
 if(!p||!Number.isSafeInteger(qty)||qty<=0||qty>freeStock(p))throw Error('Quantidade inválida ou superior ao estoque livre.');
 // Não normaliza nem modifica lotes durante a prévia: inconsistências precisam de auditoria.
 const layers=p.layers;if(!Array.isArray(layers)||layers.some(l=>!l.id||!Number.isSafeInteger(Number(l.qty))||Number(l.qty)<=0||l.cost===null||l.cost===''||!Number.isFinite(Number(l.cost))||Number(l.cost)<0)||new Set(layers.map(l=>l.id)).size!==layers.length||layers.reduce((n,l)=>n+Number(l.qty),0)!==Number(p.stock))throw Error('Lotes PEPS inconsistentes. Confira o estoque antes de registrar a saída.');
 let need=qty,raw=0;const allocs=[],borrowed=window.ckrLoans15912?.borrowedIds(data)||new Set();for(const l of layers){if(!need)break;if(borrowed.has(l.id))continue;const q=Math.min(need,Number(l.qty));allocs.push({lid:l.id,qty:q,cost:Number(l.cost),date:l.date||''});raw+=q*Number(l.cost);need-=q;}
 if(need||!Number.isFinite(raw)||raw<=0)throw Error('Custo PEPS indisponível ou igual a zero. Confira o cadastro.');return {allocs,costTotal:Math.round(raw*100)/100};
}
function stockExitLocked1581(day){return !!data.settings?.accounts153?.locks?.[day.slice(0,7)];}
function stockExitCommit1581({pid,qty,reason,note,observed,owner}){
 if(!hasFullAccess()||!currentUserName()||window.ckrSaveLocked||window.ckrStorageCorrompido)throw Error('Operação indisponível para este acesso.');
 const day=todayISO(),p=productById(pid);if(stockExitLocked1581(day))throw Error('Competência encerrada. Reabra antes de registrar.');
 if(!Object.hasOwn(stockExitReasons1581,reason)||!String(note||'').trim()||reason==='retirada'&&!String(owner||'').trim())throw Error('Informe motivo, justificativa e, para retirada, o sócio.');
 if(observed&&(!/^\d{4}-\d{2}-\d{2}$/.test(observed)||observed>day))throw Error('Data da ocorrência inválida.');
 const plan=stockExitPlan1581(p,qty),before=JSON.stringify(data),now=new Date().toISOString(),by=currentUserName();
 try{stockOut(p,qty,plan.allocs);recordMovement('saida_nao_comercial',p,qty,0,`${stockExitReasons1581[reason]} · ${note.trim()}${owner&&reason==='retirada'?' · Sócio: '+owner.trim():''} · Custo PEPS: ${money(plan.costTotal)} · Responsável: ${by}${observed?' · Ocorrência: '+dayText(observed):''}`,{stockExit1581:true,reason1581:reason,note:note.trim(),owner1581:reason==='retirada'?owner.trim():'',observed1581:observed||day,recordedAt:now,recordedBy:by,date:now,unitCost:plan.costTotal/qty,costTotal:plan.costTotal,fifo:plan.allocs,stockBefore1581:Number(p.stock)+qty,stockAfter1581:Number(p.stock)});if(!saveData()){data=JSON.parse(before);return false;}return true;}catch(e){data=JSON.parse(before);throw e;}
}
function stockExitReverse1581(mid,why){
 if(!hasFullAccess()||!currentUserName()||window.ckrSaveLocked||window.ckrStorageCorrompido)throw Error('Operação indisponível.');
 const m=data.movements.find(x=>x.id===mid&&x.type==='saida_nao_comercial'&&!x.canceled),day=todayISO();
 if(!m||localDateKey(m.date)!==day||stockExitLocked1581(day)||!String(why||'').trim())throw Error('Estorno disponível somente no dia do registro, em competência aberta, com justificativa.');
 const p=productById(m.productId);if(!p||data.movements.slice(0,data.movements.indexOf(m)).some(x=>x.productId===p.id))throw Error('Há movimentação posterior deste produto ou cadastro ausente. Solicite revisão do estoque.');
 if(!Array.isArray(m.fifo)||m.fifo.reduce((n,x)=>n+Number(x.qty),0)!==m.quantity||Number(p.stock)!==m.stockAfter1581||m.fifo.some(a=>p.layers?.some(l=>l.id===a.lid&&Number(l.cost)!==Number(a.cost))))throw Error('Lotes alterados. Estorno exige revisão.');
 const before=JSON.stringify(data);try{stockBack(p,m);m.canceled=true;m.canceledAt=new Date().toISOString();m.canceledBy=currentUserName();m.cancelReason1581=why.trim();m.details+=' · Estornado: '+why.trim()+' · '+m.canceledBy;if(!saveData()){data=JSON.parse(before);return false;}return true;}catch(e){data=JSON.parse(before);throw e;}
}

function dateText(d){if(typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d))return dayText(localDateKey(d));return new Date(d).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',year:'2-digit',hour:'2-digit',minute:'2-digit'});}
// Usuários que não são ADMIN só acessam estes painéis:
const USER_PANELS=['clientes','venda','orcamentos','encomendas','promissorias','backup','simulador'];
// Perfis: admin (tudo + usuários, sem prazo) | master (tudo, menos usuários, com prazo) | usuario (só USER_PANELS, com prazo)
function isAdminRole(){return document.body.dataset.ckrRole==='admin';}
function hasFullAccess(){const r=document.body.dataset.ckrRole;return r==='admin'||r==='master';}
function canAccessPanel(name){if(document.body.dataset.ckrRole==='motorista')return name==='logistica1604';return hasFullAccess()||USER_PANELS.includes(name);}
function currentUserName(){return document.body.dataset.ckrUser||'';}
function goTo(name){if(name==='pdv')name='venda';if(!canAccessPanel(name)){toast(document.body.dataset.ckrRole==='motorista'?'Seu acesso é restrito à operação logística.':'Seu acesso permite apenas Clientes, Registrar venda, Orçamentos, Encomendas, Promissórias e Backup.',true);return;}if(name==='simulador'&&window.ckrPrecosOpen?.(name)===false)return;const target=name==='simulador'?'precos':name==='precos'?'estrategia155':name;document.querySelectorAll('.panel').forEach(p=>p.classList.toggle('active',p.id===`panel-${target}`));document.querySelectorAll('.nav-link').forEach(b=>b.classList.toggle('active',b.dataset.panel===name));const selected=document.querySelector(`.nav-link[data-panel="${name}"]`);document.getElementById('pageBreadcrumb').textContent=selected?selected.textContent.trim().replace(/\d+$/,'').trim():'Visão geral';document.getElementById('sidebar').classList.remove('open');window.scrollTo({top:0,behavior:'instant'});if(name==='precos')window.ckr155Open?.();if(name==='logistica1604')window.ckrLogistica1604?.render?.();}
document.querySelectorAll('[data-panel]').forEach(b=>b.addEventListener('click',()=>goTo(b.dataset.panel)));
document.querySelectorAll('[data-go]').forEach(b=>b.addEventListener('click',()=>goTo(b.dataset.go)));
document.getElementById('mobileMenu').addEventListener('click',()=>document.getElementById('sidebar').classList.toggle('open'));
document.getElementById('closeNotice').addEventListener('click',()=>document.querySelector('.notice').style.display='none');
document.getElementById('todayLabel').textContent=new Date().toLocaleDateString('pt-BR',{weekday:'short',day:'2-digit',month:'short',year:'numeric'});

function renderAll(){renderStats();renderProducts();renderSelects();renderHistory();renderRecent();renderCustomers();renderDashboardInsights();renderDateReport();renderSaleSearch();}
function renderStats(){
 document.getElementById('totalProdutos').textContent=data.products.length;
 document.getElementById('menuProdutos').textContent=data.products.length;
  document.getElementById('menuClientes').textContent=(data.customers||[]).length;
 document.getElementById('totalUnidades').textContent=data.products.reduce((s,p)=>s+Number(p.stock||0),0);
 document.getElementById('totalVendas').textContent=data.movements.filter(m=>m.type==='venda'&&!m.canceled).length;
 document.getElementById('valorEstoque').textContent=money(data.products.reduce((s,p)=>s+stockValue(p),0))+(data.products.some(p=>!validLayers626(p))?' (parcial — conferir PEPS)':'');
 // O lucro só usa vendas que guardam o custo real da época da venda.
 // Vendas antigas sem esse registro não podem ser recalculadas com segurança.
 const vendas=data.movements.filter(m=>m.type==='venda'&&!m.canceled);
 const profitOf=m=>{const p=numOrNaN(m.profit);if(Number.isFinite(p))return p;const c=numOrNaN(m.costTotal);return Number.isFinite(c)?Number(m.total||0)-c:NaN;};
 const vendasComCusto=vendas.filter(m=>Number.isFinite(profitOf(m)));
 const receitaHistorica=vendasComCusto.reduce((s,m)=>s+Number(m.total||0),0);
 const lucro=Math.round(vendasComCusto.reduce((s,m)=>s+profitOf(m),0)*100)/100;
 const margem=receitaHistorica>0?(lucro/receitaHistorica)*100:0;
 const lucroEl=document.getElementById('lucroTotal');
 const margemEl=document.getElementById('margemLucro');
 const notaEl=document.getElementById('lucroHistoricoNota');
 if(lucroEl)lucroEl.textContent=money(lucro);
 if(margemEl)margemEl.textContent=`${margem.toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1})}%`;
 if(notaEl){const antigas=vendas.length-vendasComCusto.length;notaEl.textContent=antigas>0?`${antigas} venda(s) antiga(s) sem custo histórico não incluída(s)`:'Já desconta custo, taxas de cartão e crédito da fábrica';}
}
function renderProducts(){
 const q=document.getElementById('buscaProduto').value.trim().toLowerCase();
 const soPositivos=document.getElementById('filtroEstoquePositivo').checked;
 const items=data.products.filter(p=>(document.getElementById('filtroHistoricos1591')?.checked||window.ckr159Catalog?.active(data,p)!==false)&&(window.ckr159Catalog?window.ckr159Catalog.matches(data,p,q):(p.name.toLowerCase().includes(q)||String(p.code||'').toLowerCase().includes(q)))&&(!soPositivos||Number(p.stock)>0)).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
 document.getElementById('listaProdutos').innerHTML=items.map(p=>`<tr><td><span class="product-name">${window.pfThumb?pfThumb(p.id):''}${esc(p.name)}</span></td><td>${esc(p.code||'—')}</td><td>${dayText(p.createdAt)}</td><td class="${p.stock<=2?'stock-low':''}">${Number(p.stock)}${window.ckrLoans15912?.borrowedQty(data,p.id)>0?`<br><small>Recebido de parceiro: ${window.ckrLoans15912.borrowedQty(data,p.id)} · próprio: ${Number(p.stock)-window.ckrLoans15912.borrowedQty(data,p.id)}</small>`:''}${reservedQuantity(p.id)>0||window.ckrLoans15912?.reserved(data,p.id)>0?`<br><small>Livre: ${freeStock(p)}</small>`:''}</td><td title="${esc(layersText(p))}">${money(p.cost)}${layersText(p)?' *':''}</td><td>${money(p.price)}</td><td><button class="row-action" data-edit="${esc(p.id)}">Editar</button><button class="row-action" type="button" data-stock-exit="${esc(p.id)}">Saída</button><button class="row-action delete" data-delete="${esc(p.id)}">Excluir</button></td></tr>`).join('');
 const totQtd=items.reduce((s,p)=>s+Number(p.stock||0),0),totCusto=items.reduce((s,p)=>s+stockValue(p),0),totVenda=items.reduce((s,p)=>s+Number(p.price||0)*Number(p.stock||0),0);
 document.getElementById('totalQtdProdutos').textContent=totQtd;document.getElementById('totalCustoProdutos').textContent=money(totCusto)+(items.some(p=>!validLayers626(p))?' (parcial)':'');document.getElementById('totalVendaProdutos').textContent=money(totVenda);
 document.getElementById('semProdutos').style.display=items.length?'none':'block';refreshAutoCode();
 document.getElementById('produtoSubtitulo').textContent=`${items.length} ${items.length===1?'item encontrado':'itens encontrados'}`;
}
function renderSelects(){
 const options=data.products.filter(p=>window.ckr159Catalog?.active(data,p)!==false).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')).map(p=>`<option value="${esc(p.id)}">${esc(p.name)} — estoque: ${Number(p.stock)}</option>`).join('');
 ['entradaProduto'].forEach(key=>{const el=document.getElementById(key),current=el.value;el.innerHTML='<option value="">Selecione um produto...</option>'+options;if([...el.options].some(p=>p.value===current))el.value=current;});
 renderVendaProdutoSelect(false);
 updateSalePreview();
}
// Busca de produto na venda: ao digitar parte do nome (ou código), aparece uma lista de sugestões para clicar.
// Ignora acentos e maiúsculas; várias palavras valem em qualquer ordem (ex.: "casal colchao").
// v148: identidade comercial derivada do nome e dimensões; IDs e lotes permanecem intactos.
function commercialIdentity(p){
 const raw=String(p.name||'').trim().replace(/\(\d{1,2}\/\d{1,2}\/\d{2,4}\)/g,' ').trim();
 const s=fold(raw).toUpperCase();let model='',dims=null;
 // XML Ortobom: altura em centésimos de cm, comprimento e largura em mm.
 const f=/^(.*?)(0\d{2}00|\d{2}00)\s*[X×]\s*(\d{3,4})\s*[X×]\s*(\d{3,4})(?!\d)(.*)$/.exec(s);
 if(f&&Number(f[2])/100<=80){const len=Number(f[3])/(f[3].length===4?10:1),wid=Number(f[4])/(f[4].length===4?10:1);if(len>=100&&len<=250&&wid>=40&&wid<=230){dims=[wid,len,Number(f[2])/100];model=(f[1]+' '+f[5]).trim();}}
 // Cadastro manual: largura × comprimento × altura, em cm.
 if(!dims){const m=/^(.*?)(\d{2,3})\s*[X×]\s*(\d{2,3})\s*[X×]\s*(\d{1,3})(?!\d)(.*)$/.exec(s);if(m&&Number(m[2])>=40&&Number(m[2])<=230&&Number(m[3])>=100&&Number(m[3])<=250&&Number(m[4])<=80){dims=[+m[2],+m[3],+m[4]];model=(m[1]+' '+m[5]).trim();}}
 if(!dims||!model)return {key:'id:'+p.id,name:raw||p.name};
 model=model.replace(/\bAIRTECH\s+1\s*0\s*0\b/g,'AIRTECH 100').replace(/\bAIRTECH\s+1\s*5\s*0\b/g,'AIRTECH 150').replace(/SPRING\s*POCKET/g,'SPRING POCKET').replace(/\s+/g,' ').trim();
 const norm=model.replace(/[^A-Z0-9]/g,'');if(!norm)return {key:'id:'+p.id,name:raw||p.name};
 return {key:'g:'+norm+':'+dims.join('x'),name:model+' — '+dims.join(' × ')+' cm'};
}
function commercialGroups(stockFn=freeStock,includeEmpty=false){
 const map=new Map();for(const p of data.products){const k=commercialIdentity(p);if(!map.has(k.key))map.set(k.key,{id:k.key,name:k.name,members:[],stock:0,physical:0,price:0});const g=map.get(k.key);const free=stockFn(p);g.members.push(p);g.stock+=free;g.physical+=Math.max(0,Number(p.stock)||0);if(free>0)g.price=Math.max(g.price,Number(p.price)||0);}
 return [...map.values()].filter(g=>includeEmpty||g.stock>0).map(g=>{const active=g.members.filter(p=>window.ckr159Catalog?.active(data,p)!==false);if(!g.stock)g.price=Math.max(0,...active.map(p=>Number(p.price)||0));g.members.sort((a,b)=>Number(window.ckr159Catalog?.active(data,b)!==false)-Number(window.ckr159Catalog?.active(data,a)!==false));return g;}).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
}
function commercialFind(key,stockFn=freeStock){return commercialGroups(stockFn,true).find(g=>g.id===key);}
function commercialMatch(g,q){const words=fold(q).split(/\s+/).filter(Boolean),compact=s=>fold(s).replace(/[^a-z0-9]/g,'');return words.every(w=>[g.name,...g.members.flatMap(p=>[p.name,p.code||''])].some(v=>fold(v).includes(w)||(compact(w)&&compact(v).includes(compact(w)))));}
function commercialWork(p,restore=[]){
 if(!validLayers626(p))return [];
 const layers=ensureLayers(p);
 try{for(const m of restore.filter(m=>m.productId===p.id))restoreInto(layers,movAllocs(m,p));}catch(_){return [];}
 return layers;
}
// Aloca entre códigos pela data do primeiro lote de cada código. Respeita estoque livre e ordem PEPS interna.
function commercialPlan(lines,{stockFn=freeStock,restore=[],cheapest=false}={}){
 const work=new Map();const get=p=>{if(!work.has(p.id))work.set(p.id,{p,free:stockFn(p),layers:commercialWork(p,restore)});return work.get(p.id);};
 const result=[];for(const line of lines){let need=Number(line.quantity),cost=0;const pieces=new Map();if(!Number.isInteger(need)||need<1)return null;
 const members=line.groupKey?data.products.filter(p=>commercialIdentity(p).key===line.groupKey):[productById(line.productId)].filter(Boolean);
 const states=members.map(get);while(need>0){const candidates=[];for(const w of states){if(w.free<=0)continue;const available=w.layers.filter(l=>l.qty>0);if(!available.length)continue;
 if(cheapest){for(const l of available)candidates.push({w,l});}else candidates.push({w,l:available[0]});}
 candidates.sort((a,b)=>cheapest?(a.l.cost-b.l.cost||String(a.w.p.id).localeCompare(String(b.w.p.id))):String(a.l.date||a.w.p.createdAt||'').localeCompare(String(b.l.date||b.w.p.createdAt||''))||String(a.w.p.id).localeCompare(String(b.w.p.id)));
 const c=candidates[0];if(!c||!Number.isFinite(c.l.cost)||c.l.cost<0)return null;const t=Math.min(need,c.w.free,c.l.qty);if(t<=0)return null;c.l.qty-=t;c.w.free-=t;need-=t;cost+=t*c.l.cost;const pid=c.w.p.id;const existing=pieces.get(pid);if(existing)existing.quantity+=t;else pieces.set(pid,{productId:pid,name:c.w.p.name,quantity:t,price:line.price,gift154:!!line.gift154,cost:Number(c.w.p.cost||0)});
 }result.push({cost:Math.round(cost*100)/100,pieces:[...pieces.values()]});}return result;
}
function commercialSaleMode(){return !window.ckrEncomendaOn?.()&&!window.ckrEncomendaEntregaId?.()&&!editingSale;}
function commercialSaleSelection(key){return commercialSaleMode()?commercialFind(key,availableStock):productById(key);}
function expandSaleCart(lines,restore=[]){if(!lines.some(x=>x.groupKey))return lines;const plan=commercialPlan(lines,{stockFn:availableStock,restore});return plan?plan.flatMap(x=>x.pieces):null;}
function renderVendaProdutoSelect(){
 const el=document.getElementById('vendaProduto'),current=el.value;
 const soPos=document.getElementById('filtroVendaEstoque')?.checked;
 const list=commercialSaleMode()?commercialGroups(availableStock,!soPos):data.products.filter(p=>(window.ckr159Catalog?.active(data,p)!==false||p.id===current)&&(!soPos||availableStock(p)>0||p.id===current)).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
 el.innerHTML='<option value="">Selecione um produto...</option>'+list.map(p=>`<option value="${esc(p.id)}">${esc(p.name)} — livre: ${commercialSaleMode()?p.stock:availableStock(p)} / físico: ${commercialSaleMode()?p.physical:Number(p.stock)}</option>`).join('');
 if(list.some(p=>p.id===current))el.value=current;
}
(function(){
 const box=document.getElementById('vendaBuscaProduto'),list=document.getElementById('vendaSugestoes'),sel=document.getElementById('vendaProduto');
 if(!box||!list||!sel)return;
 let items=[],active=-1;
 const close=()=>{list.hidden=true;active=-1;};
 const setActive=i=>{active=i;[...list.children].forEach((c,k)=>c.classList.toggle('active',k===i));const c=list.children[i];if(c&&c.scrollIntoView)c.scrollIntoView({block:'nearest'});};
 function render(){
  const words=fold(box.value).split(/\s+/).filter(Boolean);
  if(!words.length){items=[];close();return;}
  const soPos=document.getElementById('filtroVendaEstoque').checked;
  items=(commercialSaleMode()?commercialGroups(availableStock,!soPos).filter(g=>commercialMatch(g,box.value)):data.products.filter(p=>window.ckr159Catalog?.active(data,p)!==false).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')).filter(p=>(!soPos||availableStock(p)>0)&&words.every(w=>window.ckr159Catalog?window.ckr159Catalog.matches(data,p,w):fold(p.name).includes(w)||fold(p.code||'').includes(w)))).slice(0,30);
  list.innerHTML=items.length?items.map((p,i)=>`<button type="button" data-i="${i}"><span>${esc(p.name)}</span><small>${(commercialSaleMode()?p.stock:availableStock(p))>0?'livre: '+(commercialSaleMode()?p.stock:availableStock(p)):'sem estoque livre'} · ${money(p.price)}</small></button>`).join(''):'<div class="empty">Nenhum produto encontrado</div>';
  list.hidden=false;active=-1;
 }
 function pick(i){
  const p=items[i];if(!p)return;
  if(sel.value!==p.id)clearVendaDiscount();sel.value=p.id;box.value=p.name;close();updateSalePreview();
  document.getElementById('vendaQuantidade').focus();
 }
 box.addEventListener('input',()=>{
  if(sel.value){const cur=commercialSaleSelection(sel.value);if(!cur||cur.name!==box.value){sel.value='';clearVendaDiscount();updateSalePreview();}}
  render();
 });
 box.addEventListener('focus',()=>{if(box.value.trim()&&!sel.value)render();});
 document.getElementById('filtroVendaEstoque').addEventListener('change',()=>{renderVendaProdutoSelect();if(box.value.trim()&&!sel.value)render();});
 box.addEventListener('keydown',e=>{
  if(e.key==='Enter'){e.preventDefault();if(!list.hidden&&items.length)pick(active>=0?active:0);return;}
  if(e.key==='Escape'){close();return;}
  if((e.key==='ArrowDown'||e.key==='ArrowUp')&&items.length){
   e.preventDefault();if(list.hidden)render();
   setActive(e.key==='ArrowDown'?Math.min(items.length-1,active+1):Math.max(0,active-1));
  }
 });
 list.addEventListener('mousedown',e=>e.preventDefault());
 list.addEventListener('click',e=>{const b=e.target.closest('button[data-i]');if(b)pick(Number(b.dataset.i));});
 document.addEventListener('click',e=>{if(!e.target.closest('.product-search'))close();});
})();
function renderHistory(){
 const filter=document.getElementById('filtroTipo').value;
 const list=data.movements.filter(m=>filter==='todos'||m.type===filter);
 document.getElementById('listaHistorico').innerHTML=list.map(m=>`<tr${m.canceled?' class="row-canceled"':''}><td>${esc(dateText(m.date))}</td><td>${typePill(m)}</td><td><span class="product-name">${esc(m.productName)}</span></td><td>${Number(m.quantity)}</td><td>${m.type==='saida_nao_comercial'?'Custo: '+money(m.costTotal):money(m.total)}</td><td>${esc(m.details||'—')}${m.type==='saida_nao_comercial'&&!m.canceled&&localDateKey(m.date)===todayISO()&&hasFullAccess()?` <button type="button" class="row-action" data-exit-reverse="${esc(m.id)}">Estornar</button>`:''}</td></tr>`).join('');
 document.getElementById('semHistorico').style.display=list.length?'none':'block';
}
function renderRecent(){
 const list=data.movements.slice(0,5);
 document.getElementById('recentRows').innerHTML=list.map(m=>`<tr><td>${typePill(m)}</td><td><span class="product-name">${esc(m.productName)}</span></td><td>${(m.type==='venda'||m.type==='saida_nao_comercial'||m.type==='emprestimo'&&m.stockDelta15912<0)&&!m.canceled?'−':m.canceled||m.type==='emprestimo'&&!m.stockDelta15912?'':'+'}${Number(m.quantity)}</td><td>${m.type==='saida_nao_comercial'?'Custo: '+money(m.costTotal):money(m.total)}</td><td>${esc(dateText(m.date))}</td></tr>`).join('');
 document.getElementById('recentEmpty').style.display=list.length?'none':'block';
}

function localDateKey(value){
 if(value===null||value===undefined||value==='')return '';
 // Uma data civil ISO não é um instante UTC; não deve recuar um dia no fuso local.
 if(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)){
  const civil=new Date(value+'T00:00:00Z');
  return !Number.isNaN(civil.getTime())&&civil.toISOString().slice(0,10)===value?value:'';
 }
 const d=new Date(value);if(Number.isNaN(d.getTime()))return '';
 return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function renderDashboardInsights(){
 const now=new Date(),days=[];
 for(let i=6;i>=0;i--){const d=new Date(now);d.setHours(0,0,0,0);d.setDate(d.getDate()-i);const key=localDateKey(d);const total=data.movements.filter(m=>m.type==='venda'&&!m.canceled&&localDateKey(m.date)===key).reduce((s,m)=>s+Number(m.total||0),0);days.push({key,label:d.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'}),total});}
 const max=Math.max(1,...days.map(x=>x.total)),w=700,h=250,left=58,right=18,top=22,bottom=42,plotW=w-left-right,plotH=h-top-bottom;
 const x=i=>left+(days.length===1?plotW/2:i*plotW/(days.length-1));
 const y=v=>top+plotH-(v/max)*plotH;
 const grid=[0,.25,.5,.75,1].map(fr=>{const val=max*fr,yy=top+plotH-plotH*fr;return `<line x1="${left}" y1="${yy}" x2="${w-right}" y2="${yy}" stroke="#e8edf5" stroke-width="1"/><text x="${left-10}" y="${yy+4}" text-anchor="end" fill="#8290a5" font-size="11">${fr===0?'R$ 0':esc(shortMoney(val))}</text>`}).join('');
 const points=days.map((d,i)=>`${x(i)},${y(d.total)}`).join(' ');
 const area=`${x(0)},${top+plotH} ${points} ${x(days.length-1)},${top+plotH}`;
 const marks=days.map((d,i)=>`<circle cx="${x(i)}" cy="${y(d.total)}" r="5" fill="#fff" stroke="#3568f5" stroke-width="3"><title>${d.label}: ${esc(money(d.total))}</title></circle><text x="${x(i)}" y="${h-15}" text-anchor="middle" fill="#74839a" font-size="11">${d.label}</text>`).join('');
 document.getElementById('dashboardSalesChart').innerHTML=`<svg class="sales-line-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-label="Vendas por dia">${grid}<polygon points="${area}" fill="#3568f5" opacity=".09"/><polyline points="${points}" fill="none" stroke="#3568f5" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>${marks}</svg>`;
 document.getElementById('dashboardVendasTotal').textContent=money(days.reduce((s,d)=>s+d.total,0));
 const zero=data.products.filter(p=>Number(p.stock)<=0).length,low=data.products.filter(p=>Number(p.stock)>0&&Number(p.stock)<=2).length,ok=data.products.filter(p=>Number(p.stock)>2).length,total=data.products.length;
 document.getElementById('estoqueZerado').textContent=zero;document.getElementById('estoqueBaixo').textContent=low;document.getElementById('estoqueEmDia').textContent=ok;
 document.getElementById('stockDonutTotal').textContent=total;
 const okPct=total?ok/total*100:0,lowPct=total?low/total*100:0,zeroPct=total?zero/total*100:0;
 document.getElementById('stockDonut').style.background=total?`conic-gradient(#16a36a 0 ${okPct}%, #f59e0b ${okPct}% ${okPct+lowPct}%, #ef4444 ${okPct+lowPct}% 100%)`:'#e8edf5';
}
function shortMoney(n){const v=Number(n||0);if(v>=1000000)return `R$ ${(v/1000000).toLocaleString('pt-BR',{maximumFractionDigits:1})} mi`;if(v>=1000)return `R$ ${(v/1000).toLocaleString('pt-BR',{maximumFractionDigits:1})} mil`;return `R$ ${Math.round(v).toLocaleString('pt-BR')}`;}

function relNorm(v){return String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();}
function relPayMatch(m,f){
 if(!f)return true;
 if(m.type!=='venda')return false;
 const ps=Array.isArray(m.payments)?m.payments.filter(p=>p&&p.method):[];
 if(!ps.length)return false;
 const fab=p=>p.responsible==='fabrica';
 switch(f){
  case 'pix':return ps.some(p=>p.method==='Pix');
  case 'dinheiro':return ps.some(p=>p.method==='Dinheiro');
  case 'debito':return ps.some(p=>p.method===PM.DEBIT&&!fab(p));
  case 'debito-fabrica':return ps.some(p=>p.method===PM.DEBIT&&fab(p));
  case 'credito-loja':return ps.some(p=>p.method===PM.CREDIT&&!fab(p));
  case 'credito-fabrica':return ps.some(p=>p.method===PM.CREDIT&&fab(p));
  case 'cartao':return ps.some(p=>p.method===PM.DEBIT||p.method===PM.CREDIT||p.method===PM.BLU);
  case 'blu-loja':return ps.some(p=>p.method===PM.BLU&&!fab(p));
  case 'blu-fabrica':return ps.some(p=>p.method===PM.BLU&&fab(p));
  case 'promissoria':return ps.some(p=>p.method===PM.PROM);
  case 'outras':return ps.some(p=>['Transferência','Boleto','Outro'].includes(p.method));
  case 'multi':return new Set(ps.map(p=>p.method)).size>1;
 }
 return true;
}
function relPayText(m){return (m.type==='venda'&&Array.isArray(m.payments)&&m.payments.length)?m.payments.filter(p=>p&&p.method).map(payLabel).join(' + '):'';}
function getDateReportRows(){
 const g=id=>{const e=document.getElementById(id);return e?e.value:'';};
 const start=g('relatorioDataInicio'),end=g('relatorioDataFim'),type=g('relatorioTipo'),prod=relNorm(g('relatorioProduto')),cli=relNorm(g('relatorioCliente')),pay=g('relatorioPagamento');
 return data.movements.filter(m=>{const day=localDateKey(m.date);return (!start||day>=start)&&(!end||day<=end)&&(type==='todos'||m.type===type)&&(!prod||relNorm(m.productName).includes(prod))&&(!cli||relNorm(m.client).includes(cli))&&relPayMatch(m,pay);}).sort((a,b)=>new Date(b.date)-new Date(a.date));
}
function renderDateReport(){
 const rows=getDateReportRows(),sales=rows.filter(m=>m.type==='venda'&&!m.canceled).reduce((s,m)=>s+Number(m.total||0),0),entries=rows.filter(m=>m.type==='entrada').reduce((s,m)=>s+Number(m.total||0),0);
 const el=id=>document.getElementById(id);if(!el('relatorioRows'))return;
 // Lucro: só aparece quando o tipo é "Somente vendas". Usa o lucro gravado em cada venda (já com taxas); vendas antigas sem custo registrado ficam de fora.
 const cardLucro=el('relatorioCardLucro');if(cardLucro){const onlySales=el('relatorioTipo').value==='venda';cardLucro.hidden=!onlySales;el('relatorioCardLucro').parentElement.classList.toggle('com-lucro',onlySales);
  if(onlySales){const act=rows.filter(m=>m.type==='venda'&&!m.canceled),pOf=m=>{const p=numOrNaN(m.profit);if(Number.isFinite(p))return p;const c=numOrNaN(m.costTotal);return Number.isFinite(c)?Number(m.total||0)-c:NaN;},known=act.filter(m=>Number.isFinite(pOf(m))),lucro=Math.round(known.reduce((s,m)=>s+pOf(m),0)*100)/100,rec=known.reduce((s,m)=>s+Number(m.total||0),0),sem=act.length-known.length;
   el('relatorioLucro').textContent=money(lucro);el('relatorioLucroNota').textContent=(rec>0?`Margem: ${(lucro/rec*100).toFixed(1).replace('.',',')}%`:'')+(sem>0?`${rec>0?' · ':''}${sem} venda(s) antiga(s) sem custo registrado, fora do cálculo`:'');}}
 el('relatorioTotalVendas').textContent=money(sales);el('relatorioTotalEntradas').textContent=money(entries);el('relatorioQtd').textContent=rows.length;
 const start=el('relatorioDataInicio').value,end=el('relatorioDataFim').value;el('relatorioDescricao').textContent=`${start?new Date(start+'T12:00:00').toLocaleDateString('pt-BR'):'Desde o início'} até ${end?new Date(end+'T12:00:00').toLocaleDateString('pt-BR'):'hoje'} · ${rows.length} registro(s)`;
 el('relatorioRows').innerHTML=rows.map(m=>`<tr><td>${esc(dateText(m.date))}</td><td>${typePill(m)}</td><td><span class="product-name">${esc(m.productName)}</span></td><td>${Number(m.quantity)}</td><td>${m.type==='saida_nao_comercial'?'Custo: '+money(m.costTotal):money(m.total)}</td><td>${esc(relPayText(m)||'—')}</td><td>${esc([m.client?`Cliente: ${m.client}`:'',m.details||''].filter(Boolean).join(' · ')||'—')}</td></tr>`).join('');el('relatorioVazio').style.display=rows.length?'none':'block';
}

let saleRecentOpen622=false, saleNewCustomer622=false;
let editingCustomerId = null;
function customerById(cid){return (data.customers||[]).find(c=>c.id===cid);}
function digits(v){return String(v||'').replace(/\D/g,'');}
function maskCpf(v){const d=digits(v).slice(0,11);return d.replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})\.(\d{3})(\d)/,'$1.$2.$3').replace(/(\d{3})\.(\d{3})\.(\d{3})(\d{1,2})$/,'$1.$2.$3-$4');}
// v160.6.2.1: documento fiscal genérico, preservando os campos históricos cpf/clientCpf.
function fiscalDocKey(v){return String(v??'').toUpperCase().replace(/[^A-Z0-9]/g,'');}
function validFiscalDoc(v,type){const d=fiscalDocKey(v);return type==='PJ'?/^[A-Z0-9]{12}[0-9]{2}$/.test(d):/^\d{11}$/.test(d);}
function fiscalDocType(v){return validFiscalDoc(v,'PJ')?'PJ':'PF';}
function customerPersonType(c){return c?.personType==='PJ'||validFiscalDoc(c?.cpf,'PJ')?'PJ':'PF';}
function maskCnpj(v){const d=fiscalDocKey(v).slice(0,14);return d.slice(0,2)+(d.length>2?'.'+d.slice(2,5):'')+(d.length>5?'.'+d.slice(5,8):'')+(d.length>8?'/'+d.slice(8,12):'')+(d.length>12?'-'+d.slice(12):'');}
function syncCustomerPersonType(){const pj=document.getElementById('clienteTipoPessoa').value==='PJ',doc=document.getElementById('clienteCpf'),name=document.getElementById('clienteNome');document.getElementById('clienteNomeLabel').textContent=pj?'Razão social':'Nome completo';document.getElementById('clienteDocLabel').textContent=pj?'CNPJ':'CPF';doc.inputMode=pj?'text':'numeric';doc.maxLength=pj?18:14;doc.placeholder=pj?'00.000.000/0000-00':'000.000.000-00';doc.required=pj;name.placeholder=pj?'Razão social da empresa':'Nome completo do cliente';for(const [field,input] of [['clienteFantasiaField','clienteFantasia'],['clienteIEField','clienteIE']]){document.getElementById(field).hidden=!pj;document.getElementById(input).disabled=!pj;}}
function maskPhone(v){const d=digits(v).slice(0,11);if(d.length<=10)return d.replace(/^(\d{2})(\d)/,'($1) $2').replace(/(\d{4})(\d{1,4})$/,'$1-$2');return d.replace(/^(\d{2})(\d{5})(\d{1,4})$/,'($1) $2-$3');}
function resetCustomerForm(){window.ckrUIClearDraft?.('formCliente');document.getElementById('clienteCadastroSucesso').hidden=true;editingCustomerId=null;document.getElementById('formCliente').reset();syncCustomerPersonType();resetDeliveryFields();fillAdditionalCustomerPhones({});document.getElementById('formClienteTitulo').textContent='Cadastrar cliente';document.getElementById('salvarClienteBtn').textContent=saleNewCustomer622?'Salvar e voltar à venda':'Salvar cliente';document.getElementById('cancelarClienteEdicao').hidden=true;}
// v149: clientes com identidade individual; datas antigas não são preenchidas por inferência.
function customerOrder(order='recent'){
 // O cadastro sempre acrescenta ao final; a sequência é mais confiável que datas antigas importadas.
 // A ordem não muda em uma edição, e datas ausentes ou futuras importadas não deslocam os novos clientes.
 const entries=(data.customers||[]).map((c,i)=>({c,i}));
 return entries.sort((a,b)=>order==='az'?a.c.name.localeCompare(b.c.name,'pt-BR')||a.i-b.i:order==='old'?a.i-b.i:b.i-a.i).map(x=>x.c);
}
function customerDateLabel(c){
 const value=c.createdAt||c.date;const d=new Date(value||'');if(!value||!Number.isFinite(+d))return 'Não registrada';
 if(!c.createdAt)return /^\d{4}-\d{2}-\d{2}/.test(value)?String(value).slice(0,10).split('-').reverse().join('/'):d.toLocaleDateString('pt-BR');
 return d.toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'});
}
function customerPhoneText(v){return typeof v==='string'||typeof v==='number'&&Number.isFinite(v)?String(v).trim():'';}
function customerAdditionalPhones(c){return Array.isArray(c?.additionalPhones)?c.additionalPhones.map(customerPhoneText).filter(Boolean):[];}
function customerContactPhones(c){return [customerPhoneText(c?.phone),...customerAdditionalPhones(c)].filter(Boolean);}
function customerSearchMatch(c,q){const f=fold(q).trim(),n=digits(q),d=fiscalDocKey(q),phones=customerContactPhones(c);return [c.name,c.tradeName,c.cpf,...phones,c.city,c.state].some(v=>fold(v).includes(f))||!!(d&&fiscalDocKey(c.cpf).includes(d))||!!(n&&/^[+().\d\s-]+$/.test(q)&&phones.some(v=>digits(v).includes(n)));}
function customerIdentity(c){return [customerContactPhones(c).join(' / ')||'Sem telefone',c.cpf?(customerPersonType(c)==='PJ'?'CNPJ':'CPF')+' final '+fiscalDocKey(c.cpf).slice(-4):'Sem documento','ID '+String(c.id).slice(-8)].join(' · ');}
function exactCustomers(name){return (data.customers||[]).filter(c=>fold(c.name).trim()===fold(name).trim());}
function renderSaleCustomerOptions(){
 const input=document.getElementById('vendaCliente'),box=document.getElementById('vendaClientesRecentes');if(!input||!box)return;
 const selected=customerById(input.dataset.customerId);const valid=selected&&input.value.trim()===input.dataset.selectedName;
 const q=input.value.trim(),all=customerOrder(),matches=q?all.filter(c=>customerSearchMatch(c,q)):all.slice(0,5);
 const exact=q?exactCustomers(q):[];const rows=valid?[]:(exact.length>1?exact:matches.slice(0,8));
 document.getElementById('vendaClienteStatus').textContent=valid?'Cliente selecionado: '+customerIdentity(selected):exact.length>1?'Há clientes com o mesmo nome. Selecione o cadastro correto.':q?(rows.length?'Selecione um cadastro encontrado.':'Nenhum cadastro encontrado. Use Novo cliente, se necessário.'):'';
 const recent=document.getElementById('vendaRecentes622');if(recent){recent.hidden=!!q||!!valid||!rows.length;box.hidden=!!valid||(!q&&!saleRecentOpen622);recent.setAttribute('aria-expanded',String(!box.hidden));recent.textContent=saleRecentOpen622?'Ocultar clientes recentes':'Clientes recentes ('+rows.length+')';}
 const delivery=document.getElementById('vendaClienteEntrega');if(delivery){delivery.hidden=!valid;delivery.textContent=valid?'Entrega (cadastro atual): '+formatCustomerDelivery(selected):'';}
 box.innerHTML=rows.map(c=>`<button type="button" class="row-action ckr-customer-pick" data-sale-customer="${esc(c.id)}"><b>${esc(c.name)}</b><small>${esc(customerIdentity(c))}</small></button>`).join('');
}
function setSaleCustomer(name='',cid=''){
 const input=document.getElementById('vendaCliente');input.value=name;input.dataset.customerId=cid||'';input.dataset.selectedName=name;renderSaleCustomerOptions();
}
function chooseSaleCustomer(cid){const c=customerById(cid);if(!c)return;setSaleCustomer(c.name,c.id);updateSalePreview();}
// undefined = ambiguidade: não salvar; null = atendimento sem cadastro ou vínculo histórico inexistente.
function resolveSaleCustomer(){
 const el=document.getElementById('vendaCliente'),name=el.value.trim(),saved=el.dataset.customerId;
 if(saved&&name===el.dataset.selectedName){const c=customerById(saved);if(c)return c;toast('O cadastro selecionado não existe mais. Selecione outro cliente.',true);return undefined;}
 if(editingSale&&name===editingSale.client&&!editingSale.customerId)return null;
 if(name&&((/^[-+().\d\s]+$/.test(name)&&digits(name).length>=3)||validFiscalDoc(name,'PJ')&&(data.customers||[]).some(x=>fiscalDocKey(x.cpf)===fiscalDocKey(name)))){toast('Selecione o cliente encontrado pelo CPF/CNPJ ou telefone; não grave o número como nome.',true);return undefined;}
 const matches=exactCustomers(name);if(matches.length>1){toast('Há mais de um cliente com este nome. Selecione o cadastro correto abaixo do campo Cliente.',true);renderSaleCustomerOptions();el.focus();return undefined;}
 return matches[0]||null;
}
function openCustomerSale(cid){
 const c=customerById(cid);if(!c)return;if(editingSale||document.getElementById('vendaEncomenda')?.checked||window.ckrEncomendaEntregaId?.()){toast('Conclua ou cancele a edição/encomenda atual antes de iniciar outro atendimento.',true);return;}
 const el=document.getElementById('vendaCliente');if(el.value.trim()&&(el.value.trim()!==c.name||el.dataset.customerId&&el.dataset.customerId!==cid)&&!confirm('Já há um cliente no formulário de venda. Deseja substituí-lo? Os itens e pagamentos serão mantidos.'))return;
 chooseSaleCustomer(cid);goTo('venda');window.ckrUIReveal?.('formVenda');
}
function customerPurchaseHistory(c){
 const cpf=fiscalDocKey(c.cpf),cpfUnique=validFiscalDoc(cpf,customerPersonType(c))&&(data.customers||[]).filter(x=>fiscalDocKey(x.cpf)===cpf).length===1;
 const sales=getSales().filter(s=>!s.canceled&&s.movements.every(m=>!m.canceled&&(m.customerId?m.customerId===c.id:cpfUnique&&fiscalDocKey(m.clientCpf)===cpf)));
 const saleIds=new Set(sales.map(s=>s.id)),returns=(data.movements||[]).filter(m=>m.type==='devolucao'&&!m.canceled&&!m.cancelled&&saleIds.has(m.saleId));
 const total=sales.reduce((n,s)=>n+s.total,0),returned=returns.reduce((n,m)=>n+Math.abs(Number(m.total||0)),0);
 return {sales,total,returned};
}
function showCustomerHistory(cid){
 const c=customerById(cid);if(!c)return;const {sales,total,returned}=customerPurchaseHistory(c),dialog=document.getElementById('clienteHistoricoDialog');
 document.getElementById('clienteHistoricoNome').textContent=c.name;
 document.getElementById('clienteHistoricoEntrega').textContent='Entrega (cadastro atual): '+formatCustomerDelivery(c);
 document.getElementById('clienteHistoricoTelefones').textContent='Telefones (cadastro atual): '+(customerContactPhones(c).join(' / ')||'não informados');
 document.getElementById('clienteHistoricoResumo').textContent=`${sales.length} compra(s) · Vendas: ${money(total)} · Devoluções vinculadas: ${money(returned)} · Líquido: ${money(total-returned)}${sales.length?' · Última compra: '+localDateKey(sales[0].date).split('-').reverse().join('/'):''}`;
 document.getElementById('clienteHistoricoLinhas').innerHTML=sales.map(s=>`<tr><td>${esc(localDateKey(s.date).split('-').reverse().join('/'))}</td><td>${esc(s.id)}</td><td>${s.items.map(i=>esc(i.quantity+' × '+i.name)).join('<br>')}</td><td>${esc(money(s.total))}</td></tr>`).join('')||'<tr><td colspan="4">Nenhuma compra com vínculo individual encontrado.</td></tr>';
 const rs=(data.receivables||[]).filter(r=>!r.canceled&&!r.paid&&(r.customerId?r.customerId===c.id:sales.some(s=>s.id===r.saleId)));
 document.getElementById('clienteHistoricoReceber').textContent='Promissórias em aberto: '+money(rs.reduce((n,r)=>n+Math.max(0,Number(r.amount||0)-Number(r.received||0)),0));
 if(!dialog.open)dialog.showModal();
}
function renderCustomers(){
 const customers=data.customers||[],q=(document.getElementById('buscaCliente')?.value||'').trim(),order=document.getElementById('ordemCliente')?.value||'recent';
 const filtered=customerOrder(order).filter(c=>customerSearchMatch(c,q));
 document.getElementById('listaClientes').innerHTML=filtered.map(c=>`<tr><td><span class="product-name">${esc(c.name)}</span></td><td>${esc(customerDateLabel(c))}</td><td>${esc(c.cpf||'—')}</td><td>${esc(customerContactPhones(c).join(' / ')||'—')}</td><td>${esc(([c.city,c.state].filter(Boolean).join(' / ')||'—')+(c.deliverySameAddress===false?' · Entrega diferente':''))}</td><td><button type="button" class="row-action" data-customer-sale="${esc(c.id)}">Registrar venda</button><button type="button" class="row-action" data-customer-history="${esc(c.id)}">Histórico</button><button type="button" class="row-action" data-customer-edit="${esc(c.id)}">Editar</button><button type="button" class="row-action delete" data-customer-delete="${esc(c.id)}">Excluir</button></td></tr>`).join('');
 document.getElementById('semClientes').style.display=filtered.length?'none':'block';
 document.getElementById('clienteSubtitulo').textContent=`${filtered.length} ${filtered.length===1?'cliente encontrado':'clientes encontrados'}`;
 document.getElementById('clientesSugestoes').innerHTML=customers.slice().sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')).map(c=>`<option value="${esc(c.name)}"></option>`).join('');
 renderSaleCustomerOptions();
}
const customerFields={name:'clienteNome',tradeName:'clienteFantasia',stateRegistration:'clienteIE',cep:'clienteCep',street:'clienteLogradouro',number:'clienteNumero',complement:'clienteComplemento',neighborhood:'clienteBairro',city:'clienteCidade',state:'clienteEstado',cpf:'clienteCpf',phone:'clienteTelefone'};
function renumberAdditionalCustomerPhones(){const rows=document.getElementById('clienteTelefonesAdicionais').querySelectorAll('.ckr-client-phone-row');rows.forEach((row,i)=>{row.querySelector('span').textContent='Telefone adicional '+(i+1);row.querySelector('button').setAttribute('aria-label','Remover telefone adicional '+(i+1));});}
function addAdditionalCustomerPhone(value='',focus=true){const box=document.getElementById('clienteTelefonesAdicionais'),row=document.createElement('div');row.className='ckr-client-phone-row';const label=document.createElement('label');label.className='field';const caption=document.createElement('span'),input=document.createElement('input');input.type='tel';input.inputMode='tel';input.maxLength=15;input.autocomplete='off';input.placeholder='(00) 00000-0000';input.value=value;input.dataset.customerAdditionalPhone='true';input.addEventListener('input',()=>input.value=maskPhone(input.value));label.append(caption,input);const remove=document.createElement('button');remove.type='button';remove.className='button button-light';remove.textContent='Remover';remove.addEventListener('click',()=>{row.remove();renumberAdditionalCustomerPhones();box.dispatchEvent(new Event('change',{bubbles:true}));});row.append(label,remove);box.append(row);renumberAdditionalCustomerPhones();if(focus){input.focus();box.dispatchEvent(new Event('change',{bubbles:true}));}return input;}
function fillAdditionalCustomerPhones(c){const box=document.getElementById('clienteTelefonesAdicionais');box.replaceChildren();customerAdditionalPhones(c).forEach(p=>addAdditionalCustomerPhone(p,false));}
function readAdditionalCustomerPhones(){return [...document.getElementById('clienteTelefonesAdicionais').querySelectorAll('[data-customer-additional-phone]')].map(x=>x.value.trim()).filter(Boolean);}
function validateCustomerPhones(c){const phones=customerContactPhones(c),normalized=phones.map(digits);if(normalized.some(n=>n.length!==10&&n.length!==11))return 'Confira os telefones: informe o DDD e um número com 10 ou 11 dígitos.';if(new Set(normalized).size!==normalized.length)return 'O mesmo telefone foi informado mais de uma vez.';return '';}
function customerPhoneOverlap(a,b){const known=new Set(customerContactPhones(a).map(digits).filter(n=>n.length===10||n.length===11));return customerContactPhones(b).some(p=>known.has(digits(p)));}
document.getElementById('clienteAdicionarTelefone').addEventListener('click',()=>addAdditionalCustomerPhone());
const deliveryFields={cep:'clienteEntregaCep',street:'clienteEntregaLogradouro',number:'clienteEntregaNumero',complement:'clienteEntregaComplemento',neighborhood:'clienteEntregaBairro',city:'clienteEntregaCidade',state:'clienteEntregaEstado',reference:'clienteEntregaReferencia'};
let deliveryLookupSeq=0;
function customerDeliveryAddress(c){return c.deliverySameAddress===false?(c.deliveryAddress&&typeof c.deliveryAddress==='object'?c.deliveryAddress:{}):c;}
function formatCustomerDelivery(c){const d=customerDeliveryAddress(c);const addr=[[d.street,d.number].filter(Boolean).join(', '),d.complement,d.neighborhood,[d.city,d.state].filter(Boolean).join(' / '),d.cep,d.reference?'Referência: '+d.reference:''].filter(Boolean).join(' · ');return (c.deliverySameAddress===false?'Endereço alternativo: ':'Endereço cadastral: ')+(addr||'não informado');}
function syncDeliveryFields(){deliveryLookupSeq++;const same=document.getElementById('clienteEntregaIgual').checked,fields=document.getElementById('clienteEntregaCampos'),btn=document.getElementById('buscarEntregaCep');fields.hidden=same;fields.disabled=same;btn.disabled=false;btn.textContent='Buscar CEP';}
function resetDeliveryFields(){document.getElementById('clienteEntregaIgual').checked=true;for(const field of Object.values(deliveryFields))document.getElementById(field).value='';syncDeliveryFields();}
function fillDeliveryFields(c){document.getElementById('clienteEntregaIgual').checked=c.deliverySameAddress!==false;const d=c.deliverySameAddress===false?customerDeliveryAddress(c):{};for(const [key,field] of Object.entries(deliveryFields))document.getElementById(field).value=d[key]||'';syncDeliveryFields();}
function readCustomerForm(){const c={personType:document.getElementById('clienteTipoPessoa').value};for(const [key,field] of Object.entries(customerFields))c[key]=document.getElementById(field).value.trim();c.state=c.state.toUpperCase();if(c.personType!=='PJ'){c.tradeName='';c.stateRegistration='';}if(c.cpf&&validFiscalDoc(c.cpf,c.personType))c.cpf=c.personType==='PJ'?maskCnpj(c.cpf):maskCpf(c.cpf);c.additionalPhones=readAdditionalCustomerPhones();if(!c.phone&&c.additionalPhones.length)c.phone=c.additionalPhones.shift();c.deliverySameAddress=document.getElementById('clienteEntregaIgual').checked;c.deliveryAddress=null;if(!c.deliverySameAddress){const d={};for(const [key,field] of Object.entries(deliveryFields))d[key]=document.getElementById(field).value.trim();d.state=d.state.toUpperCase();c.deliveryAddress=d;}return c;}
function validateDeliveryAddress(c){if(c.deliverySameAddress)return '';const d=c.deliveryAddress||{};if(!d.street||!d.number||!d.city||!['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'].includes(d.state))return 'Informe logradouro, número (ou S/N), cidade e uma UF válida para a entrega.';if(d.cep&&digits(d.cep).length!==8)return 'Confira o CEP do endereço de entrega.';return '';}
async function buscarEntregaCep(){const field=document.getElementById('clienteEntregaCep'),btn=document.getElementById('buscarEntregaCep'),cep=digits(field.value);if(document.getElementById('clienteEntregaIgual').checked)return;if(cep.length!==8){toast('Informe um CEP de entrega válido com 8 números.',true);return;}const seq=++deliveryLookupSeq;btn.disabled=true;btn.textContent='Buscando...';const current=()=>seq===deliveryLookupSeq&&!document.getElementById('clienteEntregaIgual').checked&&digits(field.value)===cep;try{const response=await fetch('https://viacep.com.br/ws/'+cep+'/json/');if(!response.ok)throw Error('Falha na consulta');const d=await response.json();if(!current())return;if(d.erro){toast('CEP de entrega não encontrado.',true);return;}for(const [key,value] of Object.entries({street:d.logradouro,neighborhood:d.bairro,city:d.localidade,state:d.uf}))if(value)document.getElementById(deliveryFields[key]).value=value;document.getElementById('clienteEntregaNumero').focus();toast('Endereço de entrega preenchido pelo CEP.');}catch(e){if(current())toast('Não foi possível consultar o CEP de entrega. Preencha manualmente.',true);}finally{if(seq===deliveryLookupSeq){btn.disabled=false;btn.textContent='Buscar CEP';}}}
document.getElementById('clienteEntregaIgual').addEventListener('change',syncDeliveryFields);
document.getElementById('clienteEntregaCep').addEventListener('input',e=>{const d=digits(e.target.value).slice(0,8);e.target.value=d.length>5?d.slice(0,5)+'-'+d.slice(5):d;deliveryLookupSeq++;const btn=document.getElementById('buscarEntregaCep');btn.disabled=false;btn.textContent='Buscar CEP';});
document.getElementById('buscarEntregaCep').addEventListener('click',buscarEntregaCep);
document.getElementById('clienteEntregaCep').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();buscarEntregaCep();}});
function fillCustomerForm(c){window.ckrUIReveal?.("formCliente");document.getElementById('clienteCadastroSucesso').hidden=true;document.getElementById('clienteTipoPessoa').value=customerPersonType(c);syncCustomerPersonType();for(const [key,field] of Object.entries(customerFields))document.getElementById(field).value=c[key]||'';fillDeliveryFields(c);fillAdditionalCustomerPhones(c);document.getElementById('formClienteTitulo').textContent='Editar cliente';document.getElementById('salvarClienteBtn').textContent='Salvar alterações';document.getElementById('cancelarClienteEdicao').hidden=false;document.getElementById('formCliente').scrollIntoView({behavior:'smooth',block:'start'});}
document.getElementById('clienteTipoPessoa').addEventListener('change',syncCustomerPersonType);
document.getElementById('clienteCpf').addEventListener('input',e=>e.target.value=document.getElementById('clienteTipoPessoa').value==='PJ'?maskCnpj(e.target.value):maskCpf(e.target.value));
syncCustomerPersonType();
document.getElementById('clienteTelefone').addEventListener('input',e=>e.target.value=maskPhone(e.target.value));
document.getElementById('clienteCep').addEventListener('input',e=>{const d=digits(e.target.value).slice(0,8);e.target.value=d.length>5?d.slice(0,5)+'-'+d.slice(5):d;});
async function buscarEnderecoCep(){
 const cep=digits(document.getElementById('clienteCep').value);
 if(cep.length!==8){toast('Informe um CEP válido com 8 números.',true);return;}
 const btn=document.getElementById('buscarCep');btn.disabled=true;btn.textContent='Buscando...';
 try{
  const response=await fetch(`https://viacep.com.br/ws/${cep}/json/`);
  if(!response.ok)throw new Error('Falha na consulta');
  const address=await response.json();if(address.erro){toast('CEP não encontrado. Confira o número informado.',true);return;}
  document.getElementById('clienteLogradouro').value=address.logradouro||'';
  document.getElementById('clienteBairro').value=address.bairro||'';
  document.getElementById('clienteCidade').value=address.localidade||'';
  document.getElementById('clienteEstado').value=address.uf||'';
  document.getElementById('clienteNumero').focus();toast('Endereço preenchido pelo CEP.');
 }catch(err){toast('Não foi possível consultar o CEP. Verifique a conexão e tente novamente.',true);}
 finally{btn.disabled=false;btn.textContent='Buscar CEP';}
}
document.getElementById('buscarCep').addEventListener('click',buscarEnderecoCep);
document.getElementById('clienteCep').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();buscarEnderecoCep();}});
document.getElementById('formCliente').addEventListener('submit',e=>{
 e.preventDefault();const c=readCustomerForm();
 if(!c.name){toast('Informe o nome do cliente.',true);return;}
 const deliveryError=validateDeliveryAddress(c);if(deliveryError){toast(deliveryError,true);return;}
 const cpfDigits=fiscalDocKey(c.cpf);
 if((c.personType==='PJ'||c.cpf)&&!validFiscalDoc(c.cpf,c.personType)){toast(c.personType==='PJ'?'Informe um CNPJ de 14 caracteres, com os dois últimos numéricos.':'O CPF deve conter 11 números.',true);return;}
 const phoneError=validateCustomerPhones(c);if(phoneError){toast(phoneError,true);return;}
 if(c.cpf&&(data.customers||[]).some(x=>x.id!==editingCustomerId&&fiscalDocKey(x.cpf)===cpfDigits)){toast('Já existe um cliente cadastrado com este CPF/CNPJ.',true);return;}
 const possible=(data.customers||[]).filter(x=>x.id!==editingCustomerId&&(fold(x.name).trim()===fold(c.name).trim()||customerPhoneOverlap(x,c)));
 if(possible.length){const dialog=document.getElementById('clienteDuplicadoDialog');document.getElementById('clienteDuplicadoLinhas').innerHTML=possible.slice(0,10).map(x=>`<li><b>${esc(x.name)}</b><br><small>${esc(customerIdentity(x))}</small></li>`).join('');pendingCustomerDuplicate={record:c,editId:editingCustomerId};dialog.showModal();return;}
 saveCustomerRecord(c);
});
let pendingCustomerDuplicate=null;
function saveCustomerRecord(c){
 const wasEdit=!!editingCustomerId;
 if(wasEdit){const old=customerById(editingCustomerId);if(!old)return;Object.assign(old,c);c.id=old.id;}
 else{c.id=id();c.createdAt=new Date().toISOString();data.customers.push(c);}
 if(saveData()){const returnToSale=saleNewCustomer622&&!wasEdit&&document.getElementById('panel-clientes').classList.contains('active');resetCustomerForm();if(!wasEdit){document.getElementById('buscaCliente').value='';document.getElementById('ordemCliente').value='recent';renderCustomers();const box=document.getElementById('clienteCadastroSucesso');box.hidden=false;document.getElementById('clienteCadastroSucessoNome').textContent=c.name;document.getElementById('clienteCadastroVenda').dataset.customerSale=c.id;}toast(wasEdit?'Cadastro do cliente atualizado.':'Cliente cadastrado com sucesso.');if(returnToSale){endSaleCustomer622();chooseSaleCustomer(c.id);goTo('venda');window.ckrUIReveal?.('formVenda');document.getElementById('vendaCliente').focus({preventScroll:true});}}
}
document.getElementById('clienteDuplicadoContinuar').addEventListener('click',()=>{const pending=pendingCustomerDuplicate;pendingCustomerDuplicate=null;document.getElementById('clienteDuplicadoDialog').close();if(pending&&pending.editId===editingCustomerId)saveCustomerRecord(pending.record);});
document.getElementById('clienteDuplicadoDialog').addEventListener('close',()=>{pendingCustomerDuplicate=null;});
document.getElementById('cancelarClienteEdicao').addEventListener('click',resetCustomerForm);
document.getElementById('limparClienteBtn').addEventListener('click',()=>{resetCustomerForm();const b=document.getElementById('buscaCliente');b.value='';renderCustomers();document.getElementById('clienteNome').focus();});
document.getElementById('buscaCliente').addEventListener('input',renderCustomers);
document.getElementById('ordemCliente').addEventListener('change',renderCustomers);
document.getElementById('clienteCadastroVenda').addEventListener('click',e=>openCustomerSale(e.currentTarget.dataset.customerSale));
document.getElementById('clienteCadastroFechar').addEventListener('click',()=>{document.getElementById('clienteCadastroSucesso').hidden=true;});
function endSaleCustomer622(){saleNewCustomer622=false;document.getElementById('clienteVendaFluxo622').hidden=true;document.getElementById('salvarClienteBtn').textContent=editingCustomerId?'Salvar alterações':'Salvar cliente';}
document.getElementById('vendaRecentes622').addEventListener('click',()=>{saleRecentOpen622=!saleRecentOpen622;renderSaleCustomerOptions();});
document.getElementById('vendaNovoCliente622').addEventListener('click',()=>{
 if(!canAccessPanel('clientes')||!canAccessPanel('venda')||!document.body.dataset.ckrRole)return;
 if(editingSale||window.ckrEncomendaEntregaId?.()||!document.getElementById('vendaOrcAviso').hidden){toast('Conclua ou desvincule a venda vinculada antes de cadastrar outro cliente.',true);return;}
 if(editingCustomerId){toast('Conclua ou cancele a edição de cliente em Clientes antes de iniciar um novo cadastro.',true);return;}
 const f=document.getElementById('formCliente');if([...f.querySelectorAll('input:not([type=checkbox]):not([type=hidden])')].some(x=>x.value.trim())&&!confirm('Já existe um cadastro de cliente em preenchimento. Deseja continuar esse cadastro e selecionar o cliente ao salvar?'))return;
 if(document.getElementById('vendaCliente').dataset.customerId&&!confirm('Ao salvar o novo cadastro, o cliente selecionado nesta venda será substituído. Continuar?'))return;
 saleNewCustomer622=true;goTo('clientes');window.ckrUIReveal?.(f);document.getElementById('clienteVendaFluxo622').hidden=false;document.getElementById('salvarClienteBtn').textContent='Salvar e voltar à venda';document.getElementById('clienteNome').focus({preventScroll:true});f.scrollIntoView({block:'start'});
});
document.getElementById('clienteVoltarVenda622').addEventListener('click',()=>{endSaleCustomer622();goTo('venda');window.ckrUIReveal?.('formVenda');});
// Se o operador navegar para outro painel ou editar cadastro existente, cancela apenas o retorno automático.
new MutationObserver(()=>{if(saleNewCustomer622&&!document.getElementById('panel-clientes').classList.contains('active'))endSaleCustomer622();}).observe(document.getElementById('panel-clientes'),{attributes:true,attributeFilter:['class']});
document.addEventListener('click',e=>{if(!saleNewCustomer622)return;const n=e.target.closest('[data-panel],[data-go]');if((n&&(n.dataset.panel||n.dataset.go)!=='clientes')||e.target.closest('#ckrLogout,[data-customer-edit],[data-customer-sale]'))endSaleCustomer622();},true);
document.getElementById('vendaClientesRecentes').addEventListener('click',e=>{const btn=e.target.closest('[data-sale-customer]');if(btn)chooseSaleCustomer(btn.dataset.saleCustomer);});
document.getElementById('formVenda').addEventListener('reset',()=>{saleRecentOpen622=false;const el=document.getElementById('vendaCliente');delete el.dataset.customerId;delete el.dataset.selectedName;queueMicrotask(renderSaleCustomerOptions);});
document.getElementById('listaClientes').addEventListener('click',e=>{
 const edit=e.target.dataset.customerEdit,del=e.target.dataset.customerDelete;
 if(e.target.dataset.customerSale)openCustomerSale(e.target.dataset.customerSale);
 if(e.target.dataset.customerHistory)showCustomerHistory(e.target.dataset.customerHistory);
 if(edit){const c=customerById(edit);if(c){editingCustomerId=c.id;fillCustomerForm(c);}}
 if(del){const c=customerById(del);if(!c)return;if(!confirm(`Excluir o cadastro de "${c.name}"? O histórico de vendas será mantido.`))return;data.customers=data.customers.filter(x=>x.id!==del);if(document.getElementById('clienteCadastroVenda').dataset.customerSale===del)document.getElementById('clienteCadastroSucesso').hidden=true;if(editingCustomerId===del)resetCustomerForm();if(saveData())toast('Cliente excluído.');}
});
['produtoCusto','produtoPreco','entradaCusto'].forEach(k=>bindMoneyMask(document.getElementById(k)));
function resetProductForm(){window.ckrUIClearDraft?.('formProduto');editingId=null;document.getElementById('formProduto').reset();document.getElementById('produtoEstoque').disabled=false;document.getElementById('produtoEstoque').title='';document.getElementById('produtoCusto').value='0,00';document.getElementById('produtoPreco').value='0,00';document.getElementById('produtoEstoque').value='0';document.getElementById('formProdutoTitulo').textContent='Adicionar produto';document.getElementById('produtoFormCard').style.display='none';document.getElementById('salvarProdutoBtn').textContent='Salvar produto';document.getElementById('cancelarEdicao').hidden=true;lastAutoCode='';document.getElementById('produtoCodigo').value=lastAutoCode=nextProductCode();document.getElementById('produtoData').value=todayISO();window.pfFormReset&&pfFormReset();}
document.getElementById('gerarCodigo').addEventListener('click',()=>{document.getElementById('produtoCodigo').value=lastAutoCode=nextProductCode();});
document.getElementById('formProduto').addEventListener('submit',e=>{
 e.preventDefault();const name=document.getElementById('produtoNome').value.trim();let code=document.getElementById('produtoCodigo').value.trim();const cost=parseMoneyInput(document.getElementById('produtoCusto').value),price=parseMoneyInput(document.getElementById('produtoPreco').value),stock=Number(document.getElementById('produtoEstoque').value);let createdAt=document.getElementById('produtoData').value||todayISO();const nf=document.getElementById('produtoNota').value.trim();
 if(!name||!Number.isFinite(cost)||!Number.isFinite(price)||cost<0||price<0||!Number.isInteger(stock)||stock<0){toast('Confira os dados informados.',true);return;}
 if(!code)code=nextProductCode(); // campo vazio = gera automático
 if(code&&data.products.some(p=>p.id!==editingId&&(p.code||'').toLowerCase()===code.toLowerCase())){toast('Já existe um produto com esse código.',true);return;}
 if(!editingId&&window.ckr159Catalog?.candidates(data,{id:"new",name,code}).length&&!confirm("Já existe cadastro de identidade comercial semelhante. Confira o catálogo antes de criar outro. Criar mesmo assim?"))return;
 if(editingId){const p=productById(editingId);if(!p)return;if(window.ckrLoans15912?.protectProduct(data,p.id)&&(p.name!==name||p.code!==code||Math.abs(cost-Number(p.cost||0))>0.004)){toast('Produto vinculado a empréstimo: identidade e custo não podem ser alterados até conferir a parceria.',true);return;}if(window.ckr159Catalog?.isProtected(data,p.id)&&(p.name!==name||p.code!==code)){toast("Desfaça o vínculo antes de alterar a identidade do produto.",true);return;}
  if(Math.abs(cost-Number(p.cost||0))>0.004){if(!validLayers626(p)){toast('Confira os lotes PEPS antes de alterar o custo.',true);return;}if(Number(p.stock)>0&&!confirm('Alterar o custo aqui CORRIGE o custo de todas as unidades em estoque. Para registrar uma compra com custo novo, use Entrada. Continuar?'))return;(p.layers||[]).forEach(l=>l.cost=cost);p.cost=cost;}
  p.name=name;p.code=code;p.price=price;p.createdAt=createdAt;p.nfNumber=nf;window.pfFormSave&&pfFormSave(p.id);toast('Produto atualizado. O estoque foi mantido.');}
 else{const p={id:id(),name,code,cost,price,stock:0,createdAt,nfNumber:nf};data.products.push(p);window.pfFormSave&&pfFormSave(p.id);if(stock>0){stockIn(p,stock,cost);recordMovement('entrada',p,stock,cost*stock,nf?`Estoque inicial · NF ${nf}`:'Estoque inicial',{unitCost:cost,nfNumber:nf});}toast('Produto cadastrado com sucesso.');}
 if(saveData())resetProductForm();
});
document.getElementById('cancelarEdicao').addEventListener('click',resetProductForm);
// ================= CADASTRO EM LOTE (vários produtos com a mesma nota) =================
(function(){
 const body=document.getElementById('loteLinhas');if(!body)return;
 const $l=id=>document.getElementById(id);
 function addRow(v={}){
  const tr=document.createElement('tr');
  tr.innerHTML='<td><input class="l-nome" maxlength="120" placeholder="Nome do produto"></td><td><input class="l-cod" maxlength="60" placeholder="Automático"></td><td><input class="l-qtd" type="number" min="0" step="1" value="1"></td><td><input class="l-custo" type="text" inputmode="numeric" autocomplete="off" value="0,00"></td><td><input class="l-preco" type="text" inputmode="numeric" autocomplete="off" value="0,00"></td><td><button class="row-action delete" type="button" data-rm title="Remover linha">✕</button></td>';
  body.appendChild(tr);
  bindMoneyMask(tr.querySelector('.l-custo'));bindMoneyMask(tr.querySelector('.l-preco'));
  if(v.focus)tr.querySelector('.l-nome').focus();
 }
 const MKEY='conceito_lote_margem';
 function margem(){const n=Number(String($l('loteMargem').value).replace(/\./g,'').replace(',','.'));return Number.isFinite(n)&&n>=0?n:0;}
 function fmt(n){return n.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});}
 function calc(cost){return Math.round(cost*(1+margem()/100)*100)/100;}
 function autoPrice(tr){const c=parseMoneyInput(tr.querySelector('.l-custo').value);tr.querySelector('.l-preco').value=fmt(calc(c));}
 try{const s=localStorage.getItem(MKEY);if(s)$l('loteMargem').value=s;}catch(_){}
 function reset(){body.innerHTML='';for(let i=0;i<5;i++)addRow();$l('loteNota').value='';$l('loteFornecedor').value='';$l('loteData').value=todayISO();resumo();}
 function rows(){return [...body.querySelectorAll('tr')].map(tr=>({tr,name:tr.querySelector('.l-nome').value.trim(),code:tr.querySelector('.l-cod').value.trim(),qty:Number(tr.querySelector('.l-qtd').value),cost:parseMoneyInput(tr.querySelector('.l-custo').value),price:parseMoneyInput(tr.querySelector('.l-preco').value)}));}
 function resumo(){const f=rows().filter(r=>r.name);const t=f.reduce((s,r)=>s+(Number.isFinite(r.qty)?r.qty:0)*r.cost,0);$l('loteResumo').textContent=f.length?`${f.length} produto(s) · custo total ${money(t)}`:'';}
 body.addEventListener('input',e=>{
  const t=e.target,tr=t.closest('tr');
  if(tr&&t.classList.contains('l-custo')&&!tr.dataset.manual)autoPrice(tr);
  if(tr&&t.classList.contains('l-preco')){if(parseMoneyInput(t.value)>0)tr.dataset.manual='1';else{delete tr.dataset.manual;autoPrice(tr);}}
  resumo();
 });
 $l('loteMargem').addEventListener('input',()=>{try{localStorage.setItem(MKEY,$l('loteMargem').value);}catch(_){}body.querySelectorAll('tr').forEach(tr=>{if(!tr.dataset.manual)autoPrice(tr);});});
 $l('loteRecalc').addEventListener('click',()=>{body.querySelectorAll('tr').forEach(tr=>{delete tr.dataset.manual;autoPrice(tr);});toast(`Preços recalculados com margem de ${fmt(margem())}%.`);});
 body.addEventListener('click',e=>{if(!e.target.closest('[data-rm]'))return;e.target.closest('tr').remove();if(!body.children.length)addRow();resumo();});
 body.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.classList.contains('l-preco')){e.preventDefault();const last=body.lastElementChild;if(e.target.closest('tr')===last)addRow({focus:true});else e.target.closest('tr').nextElementSibling.querySelector('.l-nome').focus();}});
 $l('loteAddLinha').addEventListener('click',()=>addRow({focus:true}));
 $l('loteSalvar').addEventListener('click',()=>{
  body.querySelectorAll('.erro').forEach(x=>x.classList.remove('erro'));
  const list=rows().filter(r=>r.name||r.code);
  if(!list.length){toast('Preencha ao menos um produto.',true);return;}
  const bad=(r,cls,msg)=>{const el=r.tr.querySelector(cls);el.classList.add('erro');el.focus();toast(msg,true);};
  const seen=new Set();
  for(const r of list){
   if(!r.name){bad(r,'.l-nome','Informe o nome do produto.');return;}
   if(!Number.isInteger(r.qty)||r.qty<0){bad(r,'.l-qtd','Quantidade inválida em "'+r.name+'".');return;}
   if(r.code){const k=r.code.toLowerCase();
    if(seen.has(k)){bad(r,'.l-cod','Código repetido no lote: '+r.code);return;}
    if(data.products.some(p=>(p.code||'').toLowerCase()===k)){bad(r,'.l-cod','Já existe produto com o código '+r.code);return;}
    seen.add(k);}
  }
  const candidates=list.map((r,i)=>({id:'new-'+i,name:r.name,code:r.code}));if(window.ckr159Catalog&&(candidates.some(p=>window.ckr159Catalog.candidates(data,p).length)||candidates.some((p,i)=>commercialIdentity(p).key.startsWith('g:')&&candidates.slice(i+1).some(q=>commercialIdentity(q).key===commercialIdentity(p).key)))&&!confirm('Há cadastros de identidade comercial semelhante no catálogo ou neste lote. Confira se é necessário criar novos produtos. Continuar?'))return;
  const nf=$l('loteNota').value.trim(),sup=$l('loteFornecedor').value.trim(),createdAt=$l('loteData').value||todayISO();
  const created=[];
  list.forEach(r=>{
   let code=r.code;
   if(!code){code=nextProductCode();while(seen.has(code.toLowerCase())){const n=parseInt(code.slice(4),10)+1;code='CON-'+String(n).padStart(3,'0');}seen.add(code.toLowerCase());
    // nextProductCode olha data.products; como o produto é adicionado abaixo, o próximo código sai correto
   }
   const p={id:id(),name:r.name,code,cost:r.cost,price:r.price,stock:0,createdAt,nfNumber:nf};
   data.products.push(p);
   if(r.qty>0){stockIn(p,r.qty,r.cost);recordMovement('entrada',p,r.qty,r.cost*r.qty,`Cadastro em lote${nf?` · NF ${nf}`:''}${sup?` · ${sup}`:''}`,{unitCost:r.cost,nfNumber:nf,supplier:sup});}
   created.push(p);
  });
  if(saveData()){toast(`${created.length} produto(s) cadastrado(s) no lote.`);reset();goTo('produtos');}
 });
 reset();
})();

document.getElementById('listaProdutos').addEventListener('click',e=>{
 const edit=e.target.dataset.edit,del=e.target.dataset.delete;
 if(edit){const p=productById(edit);if(!p)return;editingId=p.id;document.getElementById('produtoNome').value=p.name;document.getElementById('produtoCodigo').value=p.code||'';document.getElementById('produtoData').value=String(p.createdAt||'').slice(0,10)||todayISO();document.getElementById('produtoCusto').value=Number(p.cost||0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});document.getElementById('produtoPreco').value=Number(p.price||0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});document.getElementById('produtoNota').value=p.nfNumber||'';document.getElementById('produtoEstoque').value=p.stock;document.getElementById('produtoEstoque').disabled=true;document.getElementById('formProdutoTitulo').textContent='Editar produto';document.getElementById('salvarProdutoBtn').textContent='Salvar alterações';document.getElementById('cancelarEdicao').hidden=false;document.getElementById('produtoEstoque').title='Para alterar estoque, use Entrada ou Venda.';document.getElementById('produtoFormCard').style.display='';window.pfFormLoad&&pfFormLoad(p.id);document.getElementById('formProduto').scrollIntoView({behavior:'smooth',block:'start'});}
 if(del){const p=productById(del);if(!p)return;if(Number(p.stock)>0||!validLayers626(p)){toast('Não exclua um produto com estoque ou lotes inconsistentes. Confira o inventário primeiro.',true);return;}if(window.ckrLoans15912?.protectProduct(data,p.id)){toast('Produto vinculado a empréstimo em aberto.',true);return;}if(window.ckr159Catalog?.isProtected(data,p.id)){toast("Cadastro vinculado: preserve o histórico; desfaça o vínculo antes de alterar.",true);return;}if(!confirm(`Excluir "${p.name}" do catálogo? O histórico será mantido.`))return;data.products=data.products.filter(x=>x.id!==del);window.pfDelete&&pfDelete(del);if(editingId===del)resetProductForm();if(saveData())toast('Produto excluído.');}
});
document.getElementById('buscaProduto').addEventListener('input',renderProducts);document.getElementById('filtroHistoricos1591')?.addEventListener('change',renderProducts);
document.getElementById('filtroEstoquePositivo').addEventListener('change',renderProducts);
document.getElementById('formEntrada').addEventListener('submit',e=>{e.preventDefault();const p=productById(document.getElementById('entradaProduto').value),qty=Number(document.getElementById('entradaQuantidade').value),note=document.getElementById('entradaObs').value.trim();if(!p){toast('Cadastre e selecione um produto primeiro.',true);return;}if(!Number.isInteger(qty)||qty<1){toast('Informe uma quantidade inteira maior que zero.',true);return;}const uc=parseMoneyInput(document.getElementById('entradaCusto').value)||Number(p.cost||0);if(!validLayers626(p)){toast('Confira os lotes PEPS em Auditoria antes da entrada.',true);return;}stockIn(p,qty,uc);recordMovement('entrada',p,qty,uc*qty,note,{unitCost:uc});if(saveData()){e.target.reset();toast('Entrada registrada com sucesso.');}});
// Edita somente o preço negociado no carrinho; não altera o cadastro do produto.
function askSaleUnitPrice(item){
 const raw=prompt('Valor unitário negociado de '+item.name+' (R$). Pode ser maior ou menor que o preço de tabela.',Number(item.price).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}));
 if(raw===null)return null;
 const txt=raw.trim();if(!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(txt)){toast('Informe um valor válido, por exemplo 1250,50.',true);return null;}
 const v=Number(txt.replace(/\./g,'').replace(',','.'));if(!Number.isFinite(v)||v<0||v>9999999999.99){toast('Informe um preço válido.',true);return null;}return Math.round(v*100)/100;
}
function clearVendaDiscount(){document.getElementById('vendaDescontoReais').value='';document.getElementById('vendaDescontoPercentual').value='';}
function cartSubtotal(){return Math.round(saleCart.reduce((sum,item)=>sum+item.quantity*item.price,0)*100)/100;}
function saleTotals(){
 const subtotal=saleCart.length?cartSubtotal():Math.round(Number(document.getElementById('vendaQuantidade').value||0)*parseMoneyInput(document.getElementById('vendaPreco').value)*100)/100;
 const discountCash=Math.min(subtotal,Math.max(0,parseMoneyInput(document.getElementById('vendaDescontoReais').value)));
 const afterCash=Math.max(0,subtotal-discountCash);
 const discountPercent=Math.min(100,Math.max(0,parsePercentInput(document.getElementById('vendaDescontoPercentual').value)));
 const total=Math.round(afterCash*(1-discountPercent/100)*100)/100;
 return {subtotal,discountCash,discountPercent,total};
}
function renderCart(){
 const body=document.getElementById('carrinhoLinhas');
 document.getElementById('carrinhoQuantidade').textContent=`${saleCart.reduce((n,x)=>n+x.quantity,0)} item(ns)`;
 if(!saleCart.length){body.innerHTML='<tr><td colspan="5" class="cart-empty">O carrinho está vazio.</td></tr>';}
 else body.innerHTML=saleCart.map((item,i)=>`<tr class="sale-cart-item"><td class="sale-cart-name">${esc(item.name)}</td><td class="sale-cart-qty"><span class="sale-mobile-label">Quantidade</span>${item.quantity}</td><td class="sale-cart-unit"><span class="sale-mobile-label">Unitário</span><button type="button" class="sale-price-edit" data-cart-price="${i}" title="Editar valor unitário">${item.gift154?'BRINDE':money(item.price)+' · Editar'}</button></td><td class="sale-cart-total"><span class="sale-mobile-label">Total</span>${money(item.quantity*item.price)}</td><td class="sale-cart-action"><button type="button" class="cart-remove" data-cart-remove="${i}" aria-label="Remover ${esc(item.name)}">×</button></td></tr>`).join('');
 document.getElementById('subtotalVendaPreview').textContent=money(saleTotals().subtotal);
 document.getElementById('totalVendaPreview').textContent=money(saleTotals().total);
 updatePaymentSummary();
}
document.getElementById('carrinhoLinhas').addEventListener('click',e=>{const edit=e.target.closest('[data-cart-price]');if(edit){const it=saleCart[Number(edit.dataset.cartPrice)];if(!it)return;if(it.gift154){toast('Brinde: preço zero. Retorne à proposta para alterar a modalidade.',true);return;}const v=askSaleUnitPrice(it);if(v!==null){it.price=v;renderCart();}return;}const b=e.target.closest('[data-cart-remove]');if(!b)return;saleCart.splice(Number(b.dataset.cartRemove),1);clearVendaDiscount();renderCart();});
document.getElementById('adicionarAoCarrinho').addEventListener('click',()=>{
 const p=commercialSaleSelection(document.getElementById('vendaProduto').value),qty=Number(document.getElementById('vendaQuantidade').value),price=parseMoneyInput(document.getElementById('vendaPreco').value);
 if(!p){toast('Selecione um produto.',true);return;}if(!Number.isInteger(qty)||qty<1){toast('Informe uma quantidade inteira maior que zero.',true);return;}if(!Number.isFinite(price)||price<0){toast('Informe um preço válido.',true);return;}
 if(commercialSaleMode()){
  const row={groupKey:p.id,productId:p.members[0].id,name:p.name,quantity:qty,price:Math.round(price*100)/100,cost:0};
  const planned=commercialPlan([...saleCart,row],{stockFn:availableStock});if(!planned){toast(`Estoque livre insuficiente para ${p.name}. Disponível: ${p.stock}.`,true);return;}
  row.cost=planned[planned.length-1].cost/qty;row.productId=planned[planned.length-1].pieces[0].productId;const existing=saleCart.find(x=>x.groupKey===p.id&&x.price===row.price);clearVendaDiscount();if(existing)existing.quantity+=qty;else saleCart.push(row);
 }else{
  const already=saleCart.filter(x=>x.productId===p.id).reduce((n,x)=>n+x.quantity,0);
  if(!window.ckrEncomendaOn?.()&&already+qty>availableStock(p)){toast(`Estoque insuficiente para ${p.name}. Disponível: ${availableStock(p)}.`,true);return;}
  const existing=saleCart.find(x=>!x.groupKey&&x.productId===p.id&&x.price===Math.round(price*100)/100);clearVendaDiscount();if(existing)existing.quantity+=qty;else saleCart.push({productId:p.id,name:p.name,quantity:qty,price:Math.round(price*100)/100,cost:Number(p.cost||0)});
 }
 document.getElementById('vendaQuantidade').value='1';document.getElementById('vendaBuscaProduto').value='';document.getElementById('vendaProduto').value='';renderVendaProdutoSelect(false);updateSalePreview();renderCart();toast(`${p.name} adicionado ao carrinho.`);
});
// ===== Pagamentos: formas, taxas, crédito da fábrica e promissória =====
const PM={DEBIT:'Cartão de débito',CREDIT:'Cartão de crédito',BLU:'Link de pagamento (Blu)',PROM:'Promissória'};
const PAY_METHODS=['Pix','Dinheiro',PM.DEBIT,PM.CREDIT,PM.BLU,PM.PROM,'Transferência','Boleto','Outro'];
const BRAND_NAMES={vm:'Visa/Master',ae:'Amex/Elo'};
const round2=n=>Math.round(Number(n||0)*100)/100;
// Taxas padrão (editáveis no painel "Taxas e crédito"). Valem para as vendas feitas DEPOIS de alteradas.
const DEFAULT_SETTINGS={rates:{vm:{debit:1.76,cash:2.56,r2:2.96,r7:3.16,r13:3.49,r18:3.69},ae:{debit:3.26,cash:4.06,r2:4.46,r7:4.66,r13:4.99,r18:5.19}},blu:{online:1.49,extraFrom:10,extraPerInstallment:0.3},factoryCreditPct:60,promissory:{remindDays:3}};
function getSettings(){
 const s=data.settings||{},D=DEFAULT_SETTINGS,num=(v,d)=>(v!==''&&v!==null&&v!==undefined&&Number.isFinite(Number(v)))?Number(v):d,out={rates:{vm:{},ae:{}},blu:{},promissory:{}};
 for(const b of ['vm','ae'])for(const k of Object.keys(D.rates[b]))out.rates[b][k]=num(s.rates&&s.rates[b]&&s.rates[b][k],D.rates[b][k]);
 for(const k of Object.keys(D.blu))out.blu[k]=num(s.blu&&s.blu[k],D.blu[k]);
 out.factoryCreditPct=Math.min(100,Math.max(0,num(s.factoryCreditPct,D.factoryCreditPct)));
 out.promissory.remindDays=Math.max(0,Math.round(num(s.promissory&&s.promissory.remindDays,D.promissory.remindDays)));
 return out;
}
function cardRate(brand,kind,n){
 const t=getSettings().rates[brand==='ae'?'ae':'vm'];
 if(kind==='debit')return t.debit;
 n=Math.max(1,Math.floor(n)||1);
 return n===1?t.cash:n<=6?t.r2:n<=12?t.r7:n<=17?t.r13:t.r18;
}
// Link Blu = custo da venda online + taxa administrativa (a mesma tabela da maquininha, por bandeira e parcelas) + prazo estendido (a partir de 10x, por parcela).
function bluRate(brand,n,extended){const b=getSettings().blu;n=Math.max(1,Math.floor(n)||1);return Math.round((b.online+cardRate(brand,'credit',n)+(extended!==false&&n>=b.extraFrom?b.extraPerInstallment*n:0))*10000)/10000;}
const maxInstallments=method=>method===PM.PROM?12:21;
function payRules(method,responsible){
 const parc=method===PM.CREDIT||method===PM.BLU,card=parc||method===PM.DEBIT,fab=card&&responsible==='fabrica';   // débito também pode ser "pela fábrica"
 return {brand:card&&!fab,inst:parc||method===PM.PROM,resp:card,due:method===PM.PROM,ext:method===PM.BLU&&!fab};
}
function addMonthsKey(key,k){const [y,m,d]=String(key).split('-').map(Number),t=new Date(y,m-1+k,1),last=new Date(t.getFullYear(),t.getMonth()+1,0).getDate();return `${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,'0')}-${String(Math.min(d,last)).padStart(2,'0')}`;}
function brDate(key){const [y,m,d]=String(key||'').split('-');return d?`${d}/${m}/${y}`:'—';}
function splitInstallments(amount,n){const cents=Math.round(amount*100),base=Math.floor(cents/n),out=Array(n).fill(base);out[n-1]+=cents-base*n;return out.map(c=>c/100);}
function promissorySchedule(p){const n=Math.max(1,Math.min(12,Number(p.installments)||1));return splitInstallments(p.amount,n).map((amount,i)=>({n:i+1,of:n,amount,dueDate:(Array.isArray(p.dueDates)&&p.dueDates[i])||addMonthsKey(p.dueDate,i)}));}
// Data da venda editável: o campo vem com a data de hoje; se mudar, usa a data escolhida (mantendo a hora atual).
function saleDateISO(inputId,keepISO){const v=(document.getElementById(inputId)||{}).value||'';if(!/^\d{4}-\d{2}-\d{2}$/.test(v))return keepISO||new Date().toISOString();if(keepISO&&localDateKey(keepISO)===v)return keepISO;const [y,m,d]=v.split('-').map(Number),n=new Date();return new Date(y,m-1,d,n.getHours(),n.getMinutes(),n.getSeconds()).toISOString();}
function setSaleDateToday(){['vendaData'].forEach(k=>{const el=document.getElementById(k);if(el)el.value=todayISO();});}
function buildReceivables(saleId,client,customer,payments,date){
 const out=[];
 payments.filter(p=>p.method===PM.PROM).forEach(p=>promissorySchedule(p).forEach(x=>out.push({id:id(),saleId,client,customerId:customer?customer.id:'',n:x.n,of:x.of,amount:x.amount,dueDate:x.dueDate,saleDate:date,paid:false})));
 return out;
}
// Calcula taxa, crédito da fábrica e lucro de cada pagamento/item.
// - Cartão loja, débito e link Blu: a taxa é descontada do lucro.
// - Cartão fábrica: X% do valor vira crédito com a fábrica (padrão 60%) e o restante entra como lucro (40%); nessa parte o custo do produto não é descontado de novo.
function enrichPayment(p){
 // Pagamento antecipado já registrado: não recalcular tarifa nem crédito na entrega.
 if(p.preorderPaymentKey&&[p.fee,p.feeRate,p.factoryCredit].every(v=>v!=null&&Number.isFinite(Number(v))))return {...p,fee:Number(p.fee),feeRate:Number(p.feeRate),factoryCredit:Number(p.factoryCredit)};
 const x={...p,fee:0,feeRate:0,factoryCredit:0},n=Number(x.installments)||1;
 if(x.method===PM.DEBIT||x.method===PM.CREDIT||x.method===PM.BLU){
  if(x.responsible==='fabrica')x.factoryCredit=round2(x.amount*getSettings().factoryCreditPct/100);
  else if(x.method===PM.DEBIT)x.feeRate=cardRate(x.brand,'debit',1);
  else x.feeRate=x.method===PM.BLU?bluRate(x.brand,n,x.extended):cardRate(x.brand,'credit',n);
 }
 x.fee=round2(x.amount*x.feeRate/100);
 return x;
}
function calcSaleFinance(lines,total,payments){
 const pays=payments.map(enrichPayment),pct=getSettings().factoryCreditPct;
 const fabAmount=pays.filter(p=>(p.method===PM.CREDIT||p.method===PM.BLU||p.method===PM.DEBIT)&&p.responsible==='fabrica').reduce((s,p)=>s+p.amount,0);
 const f=total>0?Math.min(1,fabAmount/total):0,totalFee=pays.reduce((s,p)=>s+p.fee,0);
 const frozen=pays.some(x=>x.preorderPaymentKey),creditTotal=round2(pays.reduce((n,x)=>n+Number(x.factoryCredit||0),0));let allocatedCredit=0,allocatedFee=0;
 const items=lines.map((l,i)=>{
  const L=Number(l.lineTotal||0),costTotal=round2(Number(l.unitCost||0)*Number(l.quantity||0));
  const fabRev=L*f;
  const credit=frozen?(i===lines.length-1?round2(creditTotal-allocatedCredit):round2(total>0?creditTotal*L/total:0)):fabRev*pct/100;
  const fee=frozen?(i===lines.length-1?round2(totalFee-allocatedFee):round2(total>0?totalFee*L/total:0)):(total>0?totalFee*L/total:0);
  allocatedCredit+=credit;allocatedFee+=fee;
  const profit=(fabRev-credit)+(L-fabRev-costTotal*(1-f))-fee;
  return {costTotal,fee:round2(fee),factoryCredit:round2(credit),profit:round2(profit)};
 });
 return {payments:pays,items,totalFee:round2(totalFee),totalFactoryCredit:round2(items.reduce((s,i)=>s+i.factoryCredit,0))};
}
function payLabel(x){
 const n=x.installments,brand=x.brand&&BRAND_NAMES[x.brand]?` · ${BRAND_NAMES[x.brand]}`:'';
 if(x.method===PM.CREDIT)return `${x.method}: ${money(x.amount)} em ${n||1}x (${x.responsible==='fabrica'?'fábrica':'loja'+brand})`;
 if(x.method===PM.DEBIT)return `${x.method}: ${money(x.amount)}${x.responsible==='fabrica'?' (fábrica)':(x.brand&&BRAND_NAMES[x.brand]?' ('+BRAND_NAMES[x.brand]+')':'')}`;
 if(x.method===PM.BLU)return `${x.method}: ${money(x.amount)} em ${n||1}x (${x.responsible==='fabrica'?'fábrica':'loja'+brand+(x.extended===false?' · sem taxa extra por parcela':'')})`;
 if(x.method===PM.PROM)return `${x.method}: ${money(x.amount)} em ${n||1}x (1º venc. ${brDate(x.dueDate)})`;
 return `${x.method}: ${money(x.amount)}`;
}
function describePayInfo(pm){
 if(!pm.method)return '';
 const amount=Number(pm.amount)||0,n=Math.max(1,Math.min(maxInstallments(pm.method),Number(pm.installments)||1)),e=enrichPayment({...pm,amount,installments:n}),pct=v=>v.toLocaleString('pt-BR',{maximumFractionDigits:2})+'%';
 if((pm.method===PM.CREDIT||pm.method===PM.BLU||pm.method===PM.DEBIT)&&pm.responsible==='fabrica'){const c=getSettings().factoryCreditPct;return amount>0?`${pm.method===PM.DEBIT?'Débito':n+'x'} pela fábrica · crédito com a fábrica: ${money(e.factoryCredit)} (${pct(c)}) · entra no BLU: ${money(amount-e.factoryCredit)}`:`${pct(c)} vira crédito com a fábrica e ${pct(100-c)} entra no BLU`;}
 if(pm.method===PM.DEBIT||pm.method===PM.CREDIT||pm.method===PM.BLU){
  let t=(n>1&&amount>0?`${n}x de ${money(amount/n)} · `:'')+`Taxa ${pct(e.feeRate)}`+(amount>0?` · ${money(e.fee)} descontados do lucro`:'');
  if(pm.method===PM.BLU)t+=' · recebimento em 30 dias por parcela';
  return t;
 }
 if(pm.method===PM.PROM){
  if(!(amount>0))return 'Até 12x · o painel Promissórias avisa os vencimentos';
  if(!/^\d{4}-\d{2}-\d{2}$/.test(pm.dueDate||''))return '';
  const sch=promissorySchedule({...pm,amount,installments:n});
  return `${n}x de ${money(sch[0].amount)} · 1º venc. ${brDate(sch[0].dueDate)}${n>1?' · último '+brDate(sch[n-1].dueDate):''}`;
 }
 return '';
}
function payExtraHtml(){return `<label class="field"><span>Bandeira</span><select class="pagamentoBandeira"><option value="vm">Visa / Master</option><option value="ae">Amex / Elo</option></select></label><label class="field"><span>Parcelas</span><input class="pagamentoParcelas" type="number" min="1" step="1" value="1"></label><label class="field"><span>Parcelamento</span><select class="pagamentoResponsavel"><option value="loja">Pela loja</option><option value="fabrica">Pela fábrica</option></select></label><label class="field"><span>1º vencimento</span><input class="pagamentoVencimento" type="date"></label><label class="check-filter pf-ext"><input type="checkbox" class="pagamentoExtendido" checked><span>Link com taxa extra por parcela (prazo estendido, a partir de 10x)</span></label><p class="pay-hint pagamentoInfo" hidden></p>`;}
function readPayExtra(box,method,amount){
 const q=sel=>box.querySelector(sel),rules=payRules(method,q('.pagamentoResponsavel').value);
 return {method,amount,installments:rules.inst?Number(q('.pagamentoParcelas').value||0):null,responsible:rules.resp?q('.pagamentoResponsavel').value:null,brand:rules.brand?q('.pagamentoBandeira').value:null,dueDate:rules.due?(q('.pagamentoVencimento').value||''):null,extended:rules.ext?q('.pagamentoExtendido').checked:null};
}
function syncPayExtra(box,method,amount){
 const q=sel=>box.querySelector(sel),rules=payRules(method,q('.pagamentoResponsavel').value);
 const show=(sel,on)=>{q(sel).closest('label').hidden=!on;};
 show('.pagamentoBandeira',rules.brand);show('.pagamentoParcelas',rules.inst);show('.pagamentoResponsavel',rules.resp);show('.pagamentoVencimento',rules.due);show('.pagamentoExtendido',rules.ext);
 {const rl=q('.pagamentoResponsavel').closest('label').querySelector('span');if(rl)rl.textContent=method===PM.DEBIT?'Débito':'Parcelamento';}
 q('.pagamentoParcelas').max=maxInstallments(method);
 if(rules.due&&!q('.pagamentoVencimento').value)q('.pagamentoVencimento').value=addMonthsKey(localDateKey(new Date()),1);
 const info=q('.pagamentoInfo'),txt=describePayInfo(readPayExtra(box,method,amount));
 info.textContent=txt;info.hidden=!txt;
 box.hidden=!(rules.brand||rules.inst||rules.resp||rules.due);
}
function validatePayments(payments,client){
 if(!payments.length||payments.some(x=>!x.method||x.amount<=0))return 'Informe a forma e o valor de cada pagamento.';
 for(const x of payments){
  if(x.installments!==null&&x.installments!==undefined){const max=maxInstallments(x.method);if(!Number.isInteger(x.installments)||x.installments<1||x.installments>max)return `${x.method}: informe de 1 a ${max} parcelas.`;}
  if(x.method===PM.PROM){
   if(!client)return 'Para vender na promissória, informe o cliente.';
   if(!/^\d{4}-\d{2}-\d{2}$/.test(x.dueDate||''))return 'Informe o 1º vencimento da promissória.';
  }
 }
 return '';
}
function updatePaymentRow(row){syncPayExtra(row.querySelector('.payment-card-options'),row.querySelector('.pagamentoMetodo').value,round2(parseMoneyInput(row.querySelector('.pagamentoValor').value)));}
function addPaymentRow(){
 const wrap=document.getElementById('linhasPagamento'),row=document.createElement('div');row.className='payment-row';
 row.innerHTML=`<div class="payment-row-main"><label class="field">Forma de pagamento<select class="pagamentoMetodo"><option value="">Selecione...</option>${PAY_METHODS.map(m=>`<option>${esc(m)}</option>`).join('')}</select></label><label class="field">Valor pago (R$)<input class="pagamentoValor" type="text" inputmode="numeric" autocomplete="off" placeholder="0,00"></label><button type="button" class="payment-remove" aria-label="Remover pagamento" title="Remover pagamento">×</button></div><div class="payment-card-options" hidden>${payExtraHtml()}</div>`;
 wrap.appendChild(row);bindMoneyMask(row.querySelector('.pagamentoValor'));
 const refresh=()=>{updatePaymentRow(row);updatePaymentSummary();};
 ['pagamentoMetodo','pagamentoResponsavel','pagamentoBandeira','pagamentoVencimento','pagamentoExtendido'].forEach(c=>row.querySelector('.'+c).addEventListener('change',refresh));
 ['pagamentoValor','pagamentoParcelas'].forEach(c=>row.querySelector('.'+c).addEventListener('input',refresh));
 row.querySelector('.pagamentoValor').addEventListener('money-mask-updated',refresh);
 row.querySelector('.payment-remove').addEventListener('click',()=>{row.remove();updatePaymentSummary();});
 updatePaymentRow(row);updatePaymentSummary();return row;
}
function readPayments(){
 return [...document.querySelectorAll('.payment-row')].map(row=>{const method=row.querySelector('.pagamentoMetodo').value,amount=round2(parseMoneyInput(row.querySelector('.pagamentoValor').value));const px=readPayExtra(row.querySelector('.payment-card-options'),method,amount);if(row.dataset.paidDate)px.paidDate=row.dataset.paidDate;if(row.dataset.preorderPaymentKey)px.preorderPaymentKey=row.dataset.preorderPaymentKey;return px;}).filter(x=>x.method||x.amount>0);   // paidDate: data em que o cliente realmente pagou (sinal de encomenda)
}
// Lucro % da venda (só exibição): mesmo cálculo do lucro gravado (custo PEPS + taxas), dividido pelo total com desconto.
function saleProfitPct(lines,total,payments,restoreMovs){ window.saleProfitDetail=null;
 try{
  if(!lines.length||!(total>0))return null;
  const r=n=>Math.round(Number(n||0)*100)/100,sub=r(lines.reduce((s,i)=>s+i.quantity*i.price,0));
  const plan=planFifo(lines,restoreMovs||[]);let alloc=0;
  const giftAllocation=lines.some(x=>x.gift154)?window.ckr154.allocate(lines,total):null;const items=lines.map((it,i)=>{let lt;if(giftAllocation)lt=giftAllocation[i];else if(i===lines.length-1)lt=r(total-alloc);else{lt=sub?r(r(it.quantity*it.price)*(total/sub)):0;alloc+=lt;}return {lineTotal:lt,quantity:it.quantity,unitCost:plan[i].unitCost};});
  const payDisp=(payments||[]).filter(x=>x.method&&x.amount>0).map(x=>((x.method===PM.CREDIT||x.method===PM.BLU||x.method===PM.DEBIT)&&x.responsible==='fabrica')?{method:'Dinheiro',amount:x.amount}:x);const fin=calcSaleFinance(items,total,payDisp);
  const profitSum=fin.items.reduce((s,x)=>s+x.profit,0);window.saleProfitDetail={total,cost:r(fin.items.reduce((s,x)=>s+x.costTotal,0)),fee:Number(fin.totalFee||0),profit:profitSum};return profitSum/total*100; // saleProfitDetail: só para o "?" do rótulo Lucro (%)
 }catch(_){return null;}
}
function showProfitPct(id,v){const el=document.getElementById(id);if(!el)return;const ok=v!==null&&Number.isFinite(v);el.textContent=ok?v.toFixed(1).replace('.',',')+'%':'—';el.style.color=(ok&&Math.round(v*10)/10<=39)?'#dc2626':'#1f2a44';}
function updateSaleProfitLabel(){
 let lines=saleCart.map(i=>({...i}));
 if(!lines.length){const p=commercialSaleSelection(document.getElementById('vendaProduto').value),q=Number(document.getElementById('vendaQuantidade').value),pr=parseMoneyInput(document.getElementById('vendaPreco').value);if(p&&q>0&&Number.isFinite(pr))lines=[commercialSaleMode()?{groupKey:p.id,productId:p.members[0].id,quantity:q,price:pr}:{productId:p.id,quantity:q,price:pr}];}
 let old=[];if(editingSale)old=data.movements.filter(m=>m.type==='venda'&&(m.saleId||m.id)===editingSale.saleId&&!m.canceled);
 lines=expandSaleCart(lines,old);showProfitPct('vendaLucroPct',lines?saleProfitPct(lines,saleTotals().total,readPayments(),old):null);
}
const CHANGE_ACC_NAME={dinheiro:'Dinheiro físico',nubank:'Nubank',blu:'BLU'};
// Troco da venda: o valor a mais precisa estar em um pagamento em dinheiro ou Pix. Retorna qual pagamento será reduzido e de onde o troco sai.
function saleChangeInfo(payments,change){
 const pixA=typeof window.ckrPixConta==='function'?window.ckrPixConta():'nubank';
 const accOf=p=>p.method==='Dinheiro'?'dinheiro':p.method==='Pix'?pixA:'';
 const sel=document.getElementById('vendaTrocoConta'),src=(sel&&sel.value)||'dinheiro';
 const cands=payments.filter(p=>accOf(p)&&p.amount>=change-0.009);
 const cp=[...cands].reverse().find(p=>accOf(p)===src)||cands[cands.length-1];
 return {ok:!!cp,cp,src,to:cp?accOf(cp):''};
}
function syncSaleChangeBox(on,change){
 const box=document.getElementById('vendaTrocoBox');if(!box)return;
 box.hidden=!on;if(!on)return;
 const k=document.getElementById('vendaTrocoConta').value,L=typeof window.ckrCaixaLinhas==='function'?window.ckrCaixaLinhas():null,sd=L?Number(L.saldos[k]):NaN;
 document.getElementById('vendaTrocoNota').textContent=k==='dinheiro'?'O troco sai da gaveta (Dinheiro físico).':`Ao confirmar, ${money(change)} serão descontados de ${CHANGE_ACC_NAME[k]}${Number.isFinite(sd)?' (saldo atual '+money(sd)+')':''} e o valor recebido a mais fica na conta onde o pagamento entrou.`;
}
function updatePaymentSummary(){
 const total=saleTotals().total,payments=readPayments(),received=Math.round(payments.reduce((s,x)=>s+x.amount,0)*100)/100,remaining=Math.round((total-received)*100)/100;
 document.getElementById('totalRecebido').textContent=money(received);document.getElementById('saldoRestante').textContent=money(Math.max(0,remaining));
 const notice=document.getElementById('avisoPagamento');
 if(total<=0.009&&received<=0.009){notice.textContent='Adicione os produtos e informe o pagamento para conferir a venda.';notice.classList.remove('payment-ok','payment-error');}
 else if(remaining>0.009){notice.textContent=`Falta receber ${money(remaining)} para completar a venda.`;notice.classList.remove('payment-ok','payment-error');}
 else if(remaining< -0.009){const ci=saleChangeInfo(payments,-remaining);if(ci.ok){notice.textContent=`Troco de ${money(-remaining)}: escolha abaixo de qual conta ele sai.`;notice.classList.remove('payment-error');notice.classList.add('payment-ok');}else{notice.textContent=`Os pagamentos ultrapassam o total em ${money(-remaining)}. O valor a mais precisa estar em um pagamento em dinheiro ou Pix para virar troco.`;notice.classList.remove('payment-ok');notice.classList.add('payment-error');}}
 else{notice.textContent='Pagamento completo: o total da venda foi quitado.';notice.classList.add('payment-ok');notice.classList.remove('payment-error');}
 try{syncSaleChangeBox(remaining< -0.009&&saleChangeInfo(payments,-remaining).ok,-remaining);}catch(_){}
 const fin=document.getElementById('resumoFinanceiro');
 if(fin){
  const done=payments.filter(x=>x.method&&x.amount>0).map(enrichPayment),fee=round2(done.reduce((s,x)=>s+x.fee,0)),fab=round2(done.reduce((s,x)=>s+x.factoryCredit,0)),prom=round2(done.filter(x=>x.method===PM.PROM).reduce((s,x)=>s+x.amount,0));
  const parts=[fee>0?`Taxas descontadas do lucro: ${money(fee)}`:'',fab>0?`Crédito com a fábrica: ${money(fab)}`:'',prom>0?`A receber em promissória: ${money(prom)}`:''].filter(Boolean);
  fin.textContent=parts.join(' · ');fin.hidden=!parts.length;
 }
 updateSaleProfitLabel();
}
{const tc=document.getElementById('vendaTrocoConta');if(tc)tc.addEventListener('change',()=>updatePaymentSummary());}
function updateSalePreview(){
 const p=commercialSaleSelection(document.getElementById('vendaProduto').value),priceEl=document.getElementById('vendaPreco');
 // Preço de tabela é uma sugestão inicial, não um teto. Não sobrescrever ao trocar quantidade, cliente ou desconto.
 if(p&&priceEl.dataset.productId!==String(p.id)){priceEl.value=Number(p.price).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});priceEl.dataset.productId=String(p.id);}
 else if(!p){priceEl.value='';delete priceEl.dataset.productId;}
 const t=saleTotals();document.getElementById('subtotalVendaPreview').textContent=money(t.subtotal);document.getElementById('totalVendaPreview').textContent=money(t.total);updatePaymentSummary();
}
document.getElementById('vendaProduto').addEventListener('change',()=>{clearVendaDiscount();updateSalePreview();});
document.getElementById('vendaCliente').addEventListener('input',e=>{delete e.target.dataset.customerId;delete e.target.dataset.selectedName;renderSaleCustomerOptions();clearVendaDiscount();updateSalePreview();});
['vendaQuantidade','vendaPreco','vendaDescontoReais','vendaDescontoPercentual'].forEach(key=>document.getElementById(key).addEventListener('input',updateSalePreview));
['vendaPreco','vendaDescontoReais'].forEach(key=>bindMoneyMask(document.getElementById(key)));bindPercentInput(document.getElementById('vendaDescontoPercentual'));
['vendaPreco','vendaDescontoReais'].forEach(key=>document.getElementById(key).addEventListener('money-mask-updated',updateSalePreview));
document.getElementById('adicionarPagamento').addEventListener('click',addPaymentRow);
function createReceiptPdf(receipt){
 if(!window.jspdf||!window.jspdf.jsPDF){toast('A biblioteca de PDF não carregou. Verifique a internet e tente novamente.',true);return false;}
 const {jsPDF}=window.jspdf;const doc=new jsPDF({unit:'mm',format:'a4'});let y=18;
 doc.setFont('helvetica','bold');doc.setFontSize(18);doc.text('CONCEITO - RECIBO DE VENDA',15,y);y+=10;
 doc.setFont('helvetica','normal');doc.setFontSize(10);doc.text(`Data: ${dateText(receipt.date)}`,15,y);y+=6;doc.text(`Cliente: ${receipt.client||'Não informado'}`,15,y);y+=9;
 doc.setFont('helvetica','bold');doc.text('PRODUTO',15,y);doc.text('QTD.',108,y);doc.text('VALOR UNIT.',126,y);doc.text('VALOR TOTAL',166,y);y+=3;doc.line(15,y,195,y);y+=6;doc.setFont('helvetica','normal');
 receipt.items.forEach(item=>{const name=doc.splitTextToSize(item.name,88);if(y+Math.max(7,name.length*5)>265){doc.addPage();y=18;}doc.text(name,15,y);doc.text(String(item.quantity),108,y);doc.text(money(item.price),126,y);doc.text(money(item.lineTotal),166,y);y+=Math.max(7,name.length*5);});
 y+=2;doc.line(15,y,195,y);y+=8;if(receipt.discount>0){doc.text('Subtotal:',135,y);doc.text(money(receipt.subtotal),195,y,{align:'right'});y+=6;doc.text('Desconto:',135,y);doc.text('- '+money(receipt.discount),195,y,{align:'right'});y+=7;}
 doc.setFont('helvetica','bold');doc.setFontSize(13);doc.text('TOTAL GERAL:',125,y);doc.text(money(receipt.total),195,y,{align:'right'});y+=11;
 doc.setFont('helvetica','normal');doc.setFontSize(10);
 (receipt.payments||[]).forEach(p=>{const ls=doc.splitTextToSize('Pagamento: '+payLabel(p),180);if(y+ls.length*5>270){doc.addPage();y=18;}doc.text(ls,15,y);y+=ls.length*5;if(p.method===PM.PROM)promissorySchedule(p).forEach(x=>{if(y>270){doc.addPage();y=18;}doc.text(`   Parcela ${x.n}/${x.of}: vence em ${brDate(x.dueDate)} - ${money(x.amount)}`,15,y);y+=5;});});y+=4;
 doc.setFont('helvetica','normal');doc.setFontSize(10);if(y>265){doc.addPage();y=18;}doc.text('Observação: garantia de 3 meses (90 dias).',15,y);y+=7;if(receipt.note){const lines=doc.splitTextToSize(`Obs. do pedido: ${receipt.note}`,175);doc.text(lines,15,y);}
 doc.save(`recibo-conceito-${receipt.id}.pdf`);return true;
}
function receiptWhatsappText(receipt){
 const lines=[`Olá${receipt.client?' '+receipt.client:''}! Segue o resumo da sua compra na Conceito.`,`Data: ${dateText(receipt.date)}`,...receipt.items.map(x=>`${x.name} | Qtd.: ${x.quantity} | Unit.: ${money(x.price)} | Total: ${money(x.lineTotal)}`)];
 if(receipt.discount>0){lines.push(`Subtotal: ${money(receipt.subtotal)}`,`Desconto: ${money(receipt.discount)}`);}
 lines.push(`TOTAL GERAL: ${money(receipt.total)}`);(receipt.payments||[]).forEach(p=>{lines.push('Pagamento: '+payLabel(p));if(p.method===PM.PROM)promissorySchedule(p).forEach(x=>lines.push(`  Parcela ${x.n}/${x.of}: vence em ${brDate(x.dueDate)} - ${money(x.amount)}`));});lines.push('Garantia: 3 meses (90 dias).');if(receipt.note)lines.push(`Observação: ${receipt.note}`);lines.push('O recibo em PDF será anexado nesta conversa.');return lines.join('\n');
}
// Abre o WhatsApp com o resumo do recibo. Usado logo após a venda e também pelas vendas antigas (Movimentações).
// Sugere o telefone do cliente cadastrado; números com 10 ou 11 dígitos recebem o código do Brasil (55) automaticamente.
function sendReceiptWhatsapp(receipt){
 if(!receipt)return;
 const cid=receipt.customerId||(data.movements||[]).find(m=>m.type==='venda'&&(m.saleId||m.id)===receipt.id)?.customerId;
 const cust=cid?customerById(cid):null,contacts=cust?customerContactPhones(cust):[],suggested=digits(contacts[0]||'');
 const phone=prompt('Digite o WhatsApp do cliente com DDD (somente números), ou deixe vazio para escolher uma conversa:'+(contacts.length>1?'\nTelefones cadastrados: '+contacts.join(' / '):''),suggested);
 if(phone===null)return;
 let number=phone.replace(/\D/g,'');
 if(number&&number.length<10){toast('Informe um número com DDD válido.',true);return;}
 if(number&&number.length<=11)number='55'+number;
 const url=`https://wa.me/${number}?text=${encodeURIComponent(receiptWhatsappText(receipt))}`;
 window.open(url,'_blank','noopener');
 toast('WhatsApp aberto. Anexe o PDF baixado para enviar o recibo completo.');
}
// Monta o recibo a partir de uma venda já registrada (qualquer data).
// Os preços vêm gravados na própria venda, então não mudam se o produto for reajustado depois.
function receiptFromSale(s){
 const ref=s.movements[0],sub=numOrNaN(ref.subtotal),subtotal=Number.isFinite(sub)?sub:s.total;
 // Vendas novas guardam a observação separada; as antigas têm que ser extraídas do texto de detalhes.
 let note=ref.note;
 if(note===undefined){note=String(ref.details||'').split(' · ').filter(part=>!/^(Cliente:|Venda |Subtotal:|Desconto total:|Pagamentos:|Item \d+\/\d+|Venda editada|PDV|Troco:)/.test(part)).join(' · ');}
 return {id:s.id,date:s.date,client:s.client,customerId:s.customerId,note:note||'',items:s.items,subtotal,discount:Math.max(0,round2(subtotal-s.total)),total:s.total,payments:s.payments||[]};
}
document.getElementById('baixarReciboPdf').addEventListener('click',()=>{if(lastReceipt)createReceiptPdf(lastReceipt);});
document.getElementById('enviarReciboWhatsapp').addEventListener('click',()=>sendReceiptWhatsapp(lastReceipt));
document.getElementById('formVenda').addEventListener('submit',e=>{
 e.preventDefault();
 if(window.ckr154OrderPending?.()&&!window.ckrEncomendaOn?.()){toast('Proposta destinada a encomenda: retorne ao modo Encomenda ou desvincule.',true);return;}
 if(window.ckrEncomendaOn?.()&&window.ckrQuoteIsPending?.()&&!window.ckr154OrderPending?.()){toast('Desvincule o orçamento antes de registrar encomenda.',true);return;}if(window.ckrEncomendaSubmit&&window.ckrEncomendaSubmit())return; // modo Encomenda: só guarda, não baixa estoque
 if(!saleCart.length){toast('Adicione pelo menos um produto ao carrinho antes de confirmar.',true);return;}
 const client=document.getElementById('vendaCliente').value.trim();
 if(!client){toast('Informe o cliente para registrar a venda.',true);document.getElementById('vendaCliente').focus();return;}
 const note=document.getElementById('vendaObs').value.trim(),totals=saleTotals(),payments=readPayments(),received=Math.round(payments.reduce((s,x)=>s+x.amount,0)*100)/100;
 // Em edição: localiza os lançamentos originais (ainda ativos) e soma de volta o estoque que eles já baixaram.
 let oldMovements=[];
 if(editingSale){
  oldMovements=data.movements.filter(m=>m.type==='venda'&&(m.saleId||m.id)===editingSale.saleId&&!m.canceled);
  if(!oldMovements.length){toast('A venda original não está mais disponível para edição.',true);cancelSaleEdit();return;}
 }
 if(editingSale&&receivables().some(r=>r.saleId===editingSale.saleId&&(r.paid||r.received>0)&&!r.canceled)){toast('Esta venda tem parcelas de promissória já recebidas e não pode ser editada. Cancele a venda ou desfaça os recebimentos no painel Promissórias.',true);return;}
 const saleLines=expandSaleCart(saleCart,oldMovements);if(!saleLines){toast('Estoque livre insuficiente ou custo do lote inválido. Confira o carrinho.',true);return;}
 const oldQty={};oldMovements.forEach(m=>{oldQty[m.productId]=(oldQty[m.productId]||0)+Number(m.quantity||0);});
 const need={};saleLines.forEach(item=>{need[item.productId]=(need[item.productId]||0)+item.quantity;});
 for(const item of saleLines){const p=productById(item.productId);if(!p||need[item.productId]>freeStock(p,(!editingSale&&window.ckrEncomendaEntregaId?.())||'',oldQty[item.productId]||0)){toast(`Estoque insuficiente ou produto removido: ${item.name}.`,true);return;}}
 {const perr=validatePayments(payments,client);if(perr){toast(perr,true);return;}}
 let trocoInfo=null,change=0;
 if(received-totals.total>0.009){
  change=Math.round((received-totals.total)*100)/100;
  const ci=saleChangeInfo(payments,change);
  if(!ci.ok){toast('O valor a mais precisa estar em um pagamento em dinheiro ou Pix para gerar troco.',true);return;}
  if(ci.src!==ci.to){
   const L=typeof window.ckrCaixaLinhas==='function'?window.ckrCaixaLinhas():null,sd=L?Number(L.saldos[ci.src]):NaN;
   if(Number.isFinite(sd)&&sd<change-0.009&&!confirm(`${CHANGE_ACC_NAME[ci.src]} tem só ${money(sd)}. Pagar troco de ${money(change)} mesmo assim? A conta ficará negativa.`))return;
   trocoInfo={from:ci.src,to:ci.to};
  }
  ci.cp.amount=Math.round((ci.cp.amount-change)*100)/100;
  for(let i=payments.length-1;i>=0;i--)if(payments[i].amount<=0.009)payments.splice(i,1);
 }else if(Math.abs(received-totals.total)>0.009){toast(`Os pagamentos devem somar exatamente ${money(totals.total)}. Saldo: ${money(totals.total-received)}.`,true);return;}
 if(window.ckrQuoteValidateSale&&!window.ckrQuoteValidateSale(totals,payments))return;
 if(editingSale&&window.ckr093CardSignature(oldMovements[0]?.payments||[])!==window.ckr093CardSignature(payments)){toast('Use Retificar pagamento na venda original e autorize por senha.',true);return;}
 const paymentDetails=payments.map(payLabel).join(' | ');
 const discount= Math.round((totals.subtotal-totals.total)*100)/100;let allocated=0;
 const qLineTotals=window.ckrQuoteLineTotals?.(saleLines,totals)||window.ckr154DeliveryTotals?.(saleLines,totals)||(saleLines.some(x=>x.gift154)?window.ckr154.allocate(saleLines,totals.total):null);const receiptItems=saleLines.map((item,index)=>{const raw=Math.round(item.quantity*item.price*100)/100;let lineTotal;if(qLineTotals)lineTotal=qLineTotals[index];else if(index===saleLines.length-1)lineTotal=Math.round((totals.total-allocated)*100)/100;else{lineTotal=totals.subtotal?Math.round(raw*(totals.total/totals.subtotal)*100)/100:0;allocated+=lineTotal;}return {...item,lineTotal};});
 if(window.ckrValidarEntrega&&!window.ckrValidarEntrega(totals,client,payments))return;
 // Edição da venda entregue: preserve os pagamentos antecipados já transferidos.
 if(editingSale){const saved=oldMovements[0]?.payments||[];for(const original of saved.filter(x=>x.preorderPaymentKey)){
  const matches=payments.filter(x=>x.preorderPaymentKey===original.preorderPaymentKey);
  if(matches.length!==1||!samePrepaidPayment(matches[0],original)){toast('Pagamento antecipado vinculado à encomenda: não altere nem remova no registro de entrega. Concilie a origem antes.',true);return;}
  Object.assign(matches[0],original);
 }}
 if(saleLines.some(x=>x.gift154)&&!confirm('A venda inclui brinde. Confirme que o tratamento fiscal da saída foi conferido com a contabilidade; o Conceito não emite nem valida o documento fiscal.'))return;
 let plan;try{plan=planFifo(saleLines,oldMovements);}catch(e){toast(e.message,true);return;} // PEPS: custo real de cada linha, vindo dos lotes mais antigos
 const governedEdit=!!editingSale&&oldMovements.some(m=>m.policy155?.total157!=null);
 if(governedEdit){const itemsBefore=oldMovements.map(m=>JSON.stringify([m.productId,Number(m.quantity),Number(m.unitPrice),Number(m.total),!!m.gift154,Number(m.costTotal)])).sort();const itemsAfter=receiptItems.map((m,i)=>JSON.stringify([m.productId,Number(m.quantity),Number(m.price),Number(m.lineTotal),!!m.gift154,Number(plan[i].costTotal)])).sort();const ps=xs=>JSON.stringify(xs.map(p=>[p.method,Number(p.amount),p.responsible||'',p.brand||'',Number(p.installments||1),p.extended!==false,p.dueDate||'',p.preorderPaymentKey||'']).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))));if(JSON.stringify(itemsBefore)!==JSON.stringify(itemsAfter)||ps(oldMovements[0].payments||[])!==ps(payments)){toast('Venda com política auditada: alterações econômicas exigem revisão formal. Preserve o histórico e não altere a condição diretamente.',true);return;}}
 let manual1554=null;
 if(!editingSale&&!window.ckrEncomendaEntregaId?.()&&!window.ckr155HasSaleContext?.()&&window.ckr155){const rates=window.ckr155.rates(todayISO().slice(0,7)),cost=plan.reduce((a,x)=>a+x.costTotal,0),fees=payments.reduce((a,x)=>a+enrichPayment(x).fee,0),items=receiptItems.map(it=>{const p=productById(it.productId);return {groupKey:commercialIdentity(p).key,quantity:it.quantity,gift154:!!it.gift154,referencePrice155:Number(p.price),lineTotal:it.lineTotal};}),margin=(totals.total*(1-rates.t/100)-fees-cost-window.ckr155.variableCost(totals.total))/totals.total,c={items,payments,total:totals.total,merch:totals.total,margin,eq:rates.eq,ideal:rates.ideal};if(!window.ckr155.approve(c))return;manual1554=c;}
 const fin=calcSaleFinance(receiptItems.map((it,i)=>({lineTotal:it.lineTotal,quantity:it.quantity,unitCost:plan[i].unitCost})),totals.total,payments);
 const wasEditing=!!editingSale;
 const saleId=wasEditing?editingSale.saleId:Date.now().toString(36).toUpperCase();
 const date=saleDateISO('vendaData',wasEditing?editingSale.date:null);
 const customer=resolveSaleCustomer();if(customer===undefined)return;
 const detailPrefix=[client?`Cliente: ${client}`:'',`Venda ${saleId}`,wasEditing?'Venda editada':'',`Subtotal: ${money(totals.subtotal)}`,discount?`Desconto total: ${money(discount)}`:'',`Pagamentos: ${paymentDetails}`,change?`Troco: ${money(change)}${trocoInfo?' (sai de '+CHANGE_ACC_NAME[trocoInfo.from]+')':''}`:'',note].filter(Boolean).join(' · ');
 const snapshot={id:saleId,date,client,customerId:customer?.id||'',note,items:receiptItems,subtotal:totals.subtotal,discount,total:totals.total,payments:fin.payments,paid:received,change};
 // A partir daqui os dados são alterados (todas as validações já passaram).
 let insertAt=0;
 if(wasEditing){
  insertAt=Math.max(0,data.movements.findIndex(m=>oldMovements.includes(m)));
  oldMovements.forEach(m=>{const p=productById(m.productId);if(p)stockBack(p,m);}); // devolve o estoque da versão antiga aos lotes de origem
  data.movements=data.movements.filter(m=>!oldMovements.includes(m));
 }
 saleLines.forEach((item,index)=>{
  const p=productById(item.productId);
  const unitCost=plan[index].unitCost,costTotal=plan[index].costTotal;
  stockOut(p,item.quantity,plan[index].allocs);
  const detail=[detailPrefix,`Item ${index+1}/${saleLines.length}`].filter(Boolean).join(' · ');
  const extra={client,clientCpf:customer?customer.cpf||'':'',customerId:customer?customer.id:'',note,payments:fin.payments,subtotal:totals.subtotal,discountCash:totals.discountCash,discountPercent:totals.discountPercent,unitPrice:item.price,gift154:!!item.gift154,unitCost,costTotal,profit:fin.items[index].profit,fee:fin.items[index].fee,factoryCredit:fin.items[index].factoryCredit,saleId,date,fifo:plan[index].allocs,taxNoteId:(window.ckrTaxNoteAtual?window.ckrTaxNoteAtual('venda'):''),cashReceived:received,change,changeFrom:trocoInfo?trocoInfo.from:'',changeTo:trocoInfo?trocoInfo.to:''};
  if(wasEditing){extra.editedAt=new Date().toISOString();extra.editedBy=currentUserName();if(governedEdit){const prior=oldMovements.find(m=>m.productId===item.productId);for(const k of ['seller155','reference155','policy155','authorization155','quote155'])if(prior&&Object.hasOwn(prior,k))extra[k]=prior[k];}}else{extra.seller155=currentUserName();const meta=window.ckr155SaleMeta?.(item);if(meta)Object.assign(extra,meta);else if(manual1554)Object.assign(extra,{reference155:item.gift154?0:manual1554.items[index].referencePrice155,policy155:manual1554.policy155,authorization155:manual1554.authorization155||null});}
  recordMovement('venda',p,item.quantity,receiptItems[index].lineTotal,detail,extra);
 });
 // Edição: os lançamentos novos voltam para a posição da venda original no histórico.
 if(wasEditing){const created=data.movements.splice(0,saleLines.length);data.movements.splice(insertAt,0,...created);}
 data.receivables=receivables().filter(r=>r.saleId!==saleId);
 receivables().push(...buildReceivables(saleId,client,customer,fin.payments,date));if(window.markQuoteSold)window.markQuoteSold(saleId,'venda');if(window.ckrEncomendaDone)window.ckrEncomendaDone(saleId,date);
 // Remove o par anterior inclusive se o novo pagamento não gera troco ou usa a própria conta.
 if(wasEditing&&typeof window.ckrRemoverTroco==='function')window.ckrRemoverTroco(saleId);
 if(change>0&&trocoInfo&&typeof window.ckrRegistrarTroco==='function')window.ckrRegistrarTroco({saleId,client,date,amount:change,from:trocoInfo.from,to:trocoInfo.to});
 if(saveData()){
  lastReceipt=snapshot;saleCart=[];exitSaleEdit();e.target.reset();setSaleDateToday();document.getElementById('linhasPagamento').innerHTML='';addPaymentRow();document.getElementById('reciboAcoes').hidden=false;
  document.getElementById('reciboStatus').textContent=wasEditing?`Venda ${saleId} atualizada. Baixe o PDF atualizado e envie ao cliente.`:`Venda ${saleId} registrada. Baixe o PDF e envie ao cliente.`;
  renderCart();updateSalePreview();toast(wasEditing?'Venda atualizada. Estoque, valores e lucro foram recalculados.':'Venda registrada, estoque atualizado e recibo disponível.');
 }
});

// ===== Movimentações: busca, edição e cancelamento de vendas =====
const numOrNaN=v=>(v===undefined||v===null||v==='')?NaN:Number(v);
function fold(s){return String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();}
// v137: visão comercial por contratação, sem criar movimentos contábeis ou de estoque.
function samePrepaidPayment(a,b){return ['method','responsible','brand','installments','extended'].every(k=>String(a[k]??'')===String(b[k]??''))&&Math.abs(Number(a.amount)-Number(b.amount))<.009;}
function commercialDate(value){return /^\d{4}-\d{2}-\d{2}$/.test(String(value))?value+'T12:00:00':value;}
function commercialRows(source=data){
 const orders=Array.isArray(source.preorders)?source.preorders:[], movements=Array.isArray(source.movements)?source.movements:[];
 const active=new Map();for(const m of movements){if(m.type==='venda'&&!m.canceled){const k=m.saleId||m.id;if(!active.has(k))active.set(k,[]);active.get(k).push(m);}}
 const linked=new Set(), out=[];
 for(const o of orders){if(o.status==='cancelada')continue;const delivered=o.status==='entregue', actual=delivered?active.get(o.saleId):null;
  if(delivered&&(!actual||linked.has(o.saleId)))continue;
  if(!delivered&&o.status!=='aberta')continue;
  if(delivered)linked.add(o.saleId);
  const items=o.items||[], pays=delivered?(actual[0].payments||[]):(o.payments||[]), total=Number(o.total||0);
  const paid=pays.reduce((n,x)=>n+Number(x.amount||0),0);
  const knownFees=Math.abs(paid-total)<.011&&pays.length>0&&pays.every(x=>x.fee!=null&&Number.isFinite(Number(x.fee))||!['Cartão de débito','Cartão de crédito','Link de pagamento (Blu)'].includes(x.method)||x.responsible==='fabrica');
  const fees=knownFees?pays.reduce((n,x)=>n+Number(x.fee||0),0):null;
  let allocated=0, feeAllocated=0;
  items.forEach((it,i)=>{const quantity=Number(it.quantity||0),unit=Number(it.cost),line=i===items.length-1?round2(total-allocated):round2(it.lineTotal??(quantity*Number(it.price||0)*(total/Number(o.subtotal||total||1))));allocated+=line;
   const fee=fees===null?null:i===items.length-1?round2(fees-feeAllocated):round2(fees*line/(total||1));feeAllocated+=fee||0;
   out.push({id:`enc:${o.id}:${i}`,saleId:delivered?o.saleId:'enc:'+o.id,date:commercialDate(o.date),type:'venda',client:o.client,productId:it.productId,productName:it.name,quantity,total:line,unitPrice:it.price,costTotal:quantity>0&&Number.isFinite(unit)&&unit>0?round2(quantity*unit):null,fee,payments:pays,taxNoteId:delivered?actual[0].taxNoteId:'',contracted:true,contractPending:!delivered,contractCostConfirmed:it.contractCostConfirmed===true,contractMismatch:!!(delivered&&Math.abs(actual.reduce((n,x)=>n+Number(x.total||0),0)-total)>.009),deliveryDate:delivered?actual[0].date:null});
  });
 }
 for(const m of movements){if(m.canceled)continue;if(m.type==='devolucao'||m.type==='venda'&&!linked.has(m.saleId||m.id))out.push(m);}
 return out;
}
window.ckrVendasComerciais=()=>commercialRows();
// Reservas por código exato. Na entrega, prioridade cronológica das encomendas abertas.
function reservedQuantity(productId,orderId=''){
 const open=(data.preorders||[]).filter(o=>o.status==='aberta').slice().sort((a,b)=>String(a.date).localeCompare(String(b.date))||Number(a.number||0)-Number(b.number||0));
 let n=0;for(const o of open){if(o.id===orderId)break;for(const it of o.items||[])if(it.productId===productId)n+=Math.max(0,Number(it.quantity)||0);}return n;
}
function freeStock(p,orderId='',restore=0){return Math.max(0,Number(p.stock||0)+restore-reservedQuantity(p.id,orderId)-Number(window.ckrLoans15912?.reserved(data,p.id)||0));}
window.ckrEstoqueLivre=freeStock;
function availableStock(p){return freeStock(p,window.ckrEncomendaEntregaId?.()||'',editingSale?(editingSale.qtyByProduct[p.id]||0):0);}
function findCustomerForSale(client,customerId){
 const list=data.customers||[];
 if(customerId){const c=list.find(x=>x.id===customerId);if(c)return c;}
 const name=fold(client).trim();
 return name?(list.find(x=>fold(x.name).trim()===name)||null):null;
}
// Agrupa os lançamentos (um por item) em vendas completas pelo saleId.
function getSales(){
 const map=new Map();
 data.movements.forEach(m=>{
  if(m.type!=='venda')return;
  const key=m.saleId||m.id;
  let s=map.get(key);
  if(!s){s={id:key,date:m.date,client:m.client||'',customerId:m.customerId||'',clientCpf:m.clientCpf||'',movements:[],total:0,profit:0,profitKnown:true,payments:Array.isArray(m.payments)?m.payments:[]};map.set(key,s);}
  s.movements.push(m);
  if(new Date(m.date)<new Date(s.date))s.date=m.date;
  s.total+=Number(m.total||0);
  if(Number.isFinite(numOrNaN(m.profit)))s.profit+=Number(m.profit);
  else if(Number.isFinite(numOrNaN(m.costTotal)))s.profit+=Number(m.total||0)-Number(m.costTotal);
  else s.profitKnown=false;
 });
 return [...map.values()].map(s=>{
  s.total=Math.round(s.total*100)/100;s.profit=Math.round(s.profit*100)/100;
  s.canceled=s.movements.every(m=>m.canceled);
  s.canceledAt=s.canceled?((s.movements.find(m=>m.canceledAt)||{}).canceledAt||''):'';
  s.edited=s.movements.some(m=>m.editedAt);
  s.taxNoteId=(s.movements.find(m=>m.taxNoteId)||{}).taxNoteId||'';
  s.taxNote=s.taxNoteId?((data.taxNotes||[]).find(n=>n.id===s.taxNoteId)||null):null; // nota de "Informações de imposto" (lida ao vivo)
  const cust=s.customerId?customerById(s.customerId):null;
  s.cpf=s.clientCpf||(cust&&cust.cpf)||'';
  s.items=s.movements.slice().reverse().map(m=>{
   const qty=Number(m.quantity||0),unit=numOrNaN(m.unitPrice);
   return {productId:m.productId,name:m.productName,code:(productById(m.productId)||{}).code||'',quantity:qty,price:Number.isFinite(unit)?unit:(qty?Number(m.total||0)/qty:0),cost:m.unitCost,gift154:!!m.gift154,lineTotal:Number(m.total||0)};
  });
  return s;
 }).sort((a,b)=>new Date(b.date)-new Date(a.date));
}
function saleMatches(s,tokens){
 if(!tokens.length)return true;
 const hay=fold([s.client,s.cpf,new Date(s.date).toLocaleDateString('pt-BR'),localDateKey(s.date),s.items.map(i=>`${i.name} ${i.code}`).join(' '),s.taxNote?`nota nf ${s.taxNote.number}`:''].join(' '));
 const cpfDigits=fiscalDocKey(s.cpf),idFold=fold(s.id);
 return tokens.every(t=>hay.includes(t)||(t.length>=4&&idFold.includes(t))||(fiscalDocKey(t).length>=3&&cpfDigits.includes(fiscalDocKey(t))));
}
function noteDateBR(iso){const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(iso||'');return m?`${m[3]}/${m[2]}/${m[1]}`:'—';}
// v160.3.5: dados de emissão em uma única consulta; nenhuma gravação fiscal.
const fiscalEl16035=id=>document.getElementById(id);
function fiscalCustomer16035(s){
 const cpf=fiscalDocKey(s.clientCpf||s.cpf);
 if(s.customerId){
  const c=customerById(s.customerId);
  if(!c)return null;
  if(cpf&&fiscalDocKey(c.cpf)&&cpf!==fiscalDocKey(c.cpf))return null;
  return c;
 }
 if(validFiscalDoc(cpf,fiscalDocType(cpf))){const list=(data.customers||[]).filter(c=>fiscalDocKey(c.cpf)===cpf);if(list.length===1)return list[0];}
 return null;
}
function fiscalSaleRows16035(s){
 const c=fiscalCustomer16035(s),value=v=>String(v??'').trim()||'Não informado';
 const doc=s.clientCpf||s.cpf||c?.cpf||'',pj=doc?fiscalDocType(doc)==='PJ':customerPersonType(c)==='PJ';
 const items=(s.items||[]).map(i=>`${i.quantity}× ${i.name||'Produto sem descrição'} — ${money(i.lineTotal)}`).join('\n');
 const pays=(s.payments||[]).filter(x=>x&&x.method).map(payLabel).join('\n');
 return [
  [pj?'Razão social':'Nome',value(s.client||c?.name)],[pj?'CNPJ':'CPF',value(doc)],
  ...(pj?[['Inscrição estadual (se houver)',value(c?.stateRegistration)]]:[]),
  ['CEP',value(c?.cep)],['Logradouro',value(c?.street)],['Número do endereço',value(c?.number)],
  ['Complemento',value(c?.complement)==='Não informado'?'Não cadastrado (opcional)':value(c?.complement)],
  ['Bairro',value(c?.neighborhood)],['Município',value(c?.city)],['UF',value(c?.state)],
  ['Produto(s)',value(items)],['Valor da venda',money(s.total)],
  ['Modo de pagamento',value(pays)]
 ];
}
function openFiscalSale16035(saleId){
 if(!hasFullAccess()){toast('Seu perfil não tem permissão para consultar dados fiscais.',true);return;}
 const s=getSales().find(x=>String(x.id)===String(saleId));
 if(!s||s.canceled){toast('Venda ativa não encontrada.',true);return;}
 const rows=fiscalSaleRows16035(s);
 fiscalEl16035('fiscalSaleMeta16035').textContent='Venda de '+dateText(s.date)+' · '+String(s.id);
 const box=fiscalEl16035('fiscalSaleRows16035');box.replaceChildren();
 rows.forEach(([key,value])=>{
  const dt=document.createElement('dt'),dd=document.createElement('dd');
  dt.textContent=key;dd.textContent=value;
  if(value==='Não informado')dd.className='ckr-fiscal-missing16035';
  box.append(dt,dd);
 });
 fiscalEl16035('fiscalSaleNotice16035').textContent=(rows.some(r=>r[1]==='Não informado')?'Há dados não informados. Confira o cadastro e a venda antes de emitir. ':'')+'Endereço cadastral atual do cliente (não o endereço alternativo de entrega).';
 fiscalEl16035('fiscalSaleText16035').value=rows.map(([k,v])=>k+': '+v).join('\n');
 fiscalEl16035('fiscalSaleText16035').hidden=true;
 fiscalEl16035('fiscalSaleDialog16035').showModal();
}
fiscalEl16035('fiscalSaleClose16035').addEventListener('click',()=>fiscalEl16035('fiscalSaleDialog16035').close());
fiscalEl16035('fiscalSaleDialog16035').addEventListener('close',()=>{
 fiscalEl16035('fiscalSaleRows16035').replaceChildren();fiscalEl16035('fiscalSaleText16035').value='';fiscalEl16035('fiscalSaleMeta16035').textContent='';fiscalEl16035('fiscalSaleNotice16035').textContent='';
});
fiscalEl16035('fiscalSaleCopy16035').addEventListener('click',async()=>{
 if(!hasFullAccess())return;
 const field=fiscalEl16035('fiscalSaleText16035'),value=field.value;
 if(!value)return;
 try{await navigator.clipboard.writeText(value);toast('Dados fiscais copiados.');return;}catch(_){}
 field.hidden=false;field.focus();field.select();
 try{if(document.execCommand('copy')){field.hidden=true;toast('Dados fiscais copiados.');return;}}catch(_){}
 toast('Selecione e copie os dados exibidos.');
});
// Reaproveita o fluxo de vinculação de notas já existente; não cria nem vincula notas automaticamente.
let fiscalLinkSale16035=null;
function suggestNoteValue16035(s){
 if(!s||s.canceled||!hasFullAccess()||fiscalEl16035('impostoModal').hidden)return;
 if(!Number.isFinite(s.total)||s.total<=0)return;
 fiscalEl16035('impValor').value=s.total.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
 const hint=fiscalEl16035('impSugestao16035');hint.textContent='Valor sugerido da venda: '+money(s.total)+'. Edite se o valor da nota for diferente.';hint.hidden=false;
 if(!fiscalEl16035('impData').value)fiscalEl16035('impData').value=localDateKey(new Date());
 if(!fiscalEl16035('impNumero').value)fiscalEl16035('impNumero').focus();
}
function openLinkNote16035(saleId){
 fiscalLinkSale16035=getSales().find(s=>String(s.id)===String(saleId)&&!s.canceled)||null;
 if(!fiscalLinkSale16035||typeof window.ckrVincularNota!=='function')return;
 const s=fiscalLinkSale16035;fiscalEl16035('impSugestao16035').hidden=true;
 window.ckrVincularNota(saleId);
 // Algumas versões abrem diretamente o formulário de uma nota nova.
 if(!s.taxNote&&!s.taxNoteId&&!fiscalEl16035('impostoModal').hidden)suggestNoteValue16035(s);
}
// O módulo de impostos é carregado depois de app.js. Captura a ação explícita
// antes do manipulador nativo, e só sugere o valor depois que ele abre o formulário.
fiscalEl16035('vincNova').addEventListener('click',()=>{
 const s=fiscalLinkSale16035;
 if(!s||fiscalEl16035('vincNotaModal').hidden||!hasFullAccess())return;
 queueMicrotask(()=>{suggestNoteValue16035(s);fiscalLinkSale16035=null;});
},true);
new MutationObserver(()=>{if(fiscalEl16035('impostoModal').hidden)fiscalEl16035('impSugestao16035').hidden=true;}).observe(fiscalEl16035('impostoModal'),{attributes:true,attributeFilter:['hidden']});
new MutationObserver(()=>{if(fiscalEl16035('vincNotaModal').hidden)fiscalLinkSale16035=null;}).observe(fiscalEl16035('vincNotaModal'),{attributes:true,attributeFilter:['hidden']});
function renderSaleSearch(){
 const body=document.getElementById('listaVendasBusca');if(!body)return;
 const tokens=fold(document.getElementById('buscaVenda').value).split(/\s+/).filter(Boolean);
 const start=document.getElementById('buscaVendaInicio').value,end=document.getElementById('buscaVendaFim').value,status=document.getElementById('buscaVendaStatus').value,notaFiltro=document.getElementById('buscaVendaNota').value;
 const sales=getSales().filter(s=>{
  const day=localDateKey(s.date);
  if(start&&day<start)return false;if(end&&day>end)return false;
  if(status==='ativas'&&s.canceled)return false;if(status==='canceladas'&&!s.canceled)return false;
  if(notaFiltro==='com'&&!s.taxNote)return false;if(notaFiltro==='sem'&&s.taxNote)return false;
  return saleMatches(s,tokens);
 });
 // Receitas de serviços (servicos.js) aparecem junto das vendas; não têm nota, cancelamento nem recibo.
 const svc=(typeof window.ckrServicos==='function'&&status!=='canceladas'&&notaFiltro!=='com'?window.ckrServicos():[]).map(v=>({isService:true,id:v.id,date:v.date,client:v.client||'',saleId:v.saleId||'',description:v.description||'',total:Number(v.amount||0),profit:Math.round((Number(v.amount||0)-Number((v.payment||{}).fee||0))*100)/100,profitKnown:true,canceled:false,edited:!!v.editedAt}))
  .filter(v=>{const day=localDateKey(v.date);if(start&&day<start)return false;if(end&&day>end)return false;
   return !tokens.length||tokens.every(t=>fold([v.client,v.description,'servico',new Date(v.date).toLocaleDateString('pt-BR'),day].join(' ')).includes(t));});
 const all=[...sales,...svc].sort((a,b)=>new Date(b.date)-new Date(a.date));
 // Vínculo explícito por ID da venda; nunca inferir pelo nome do cliente.
 const svcBySale=new Map();(typeof window.ckrServicos==='function'?window.ckrServicos():[]).forEach(v=>{if(!v.saleId)return;const k=String(v.saleId),o=svcBySale.get(k)||{n:0,total:0};o.n++;o.total+=Number(v.amount||0);svcBySale.set(k,o);});
 const active=all.filter(s=>!s.canceled),LIMIT=100;
 const totalAtivas=active.reduce((n,s)=>n+s.total,0),lucroAtivas=active.filter(s=>s.profitKnown).reduce((n,s)=>n+s.profit,0);
 const comNota=active.filter(s=>s.taxNote),totalNotas=comNota.reduce((n,s)=>n+Number(s.taxNote.value||0),0);
 document.getElementById('vendasResumo').innerHTML=`<span><b>${sales.length}</b> ${sales.length===1?'venda encontrada':'vendas encontradas'}${svc.length?` + <b>${svc.length}</b> ${svc.length===1?'serviço':'serviços'}`:''}</span><span>Total das ativas: <b>${esc(money(totalAtivas))}</b></span><span>Lucro das ativas: <b>${esc(money(lucroAtivas))}</b></span><span>Canceladas: <b>${all.length-active.length}</b></span><span>Total das notas: <b>${esc(money(totalNotas))}</b> (${comNota.length} ${comNota.length===1?'nota':'notas'})</span>${all.length>LIMIT?`<span>Mostrando as ${LIMIT} mais recentes — refine a busca para ver as demais.</span>`:''}`;
 body.innerHTML=all.slice(0,LIMIT).map(s=>s.isService?(`<tr>`
  +`<td>${esc(dateText(s.date))}<br><small>Serviço ${esc(String(s.id).slice(-6))}${s.saleId?` · Venda ${esc(s.saleId)}`:' · Sem vínculo com venda'}</small></td>`
  +`<td><span class="product-name">${esc(s.client||'Sem cliente')}</span></td>`
  +`<td><ul class="sale-items"><li>Serviço: ${esc(s.description)}</li></ul></td>`
  +`<td>${esc(money(s.total))}</td><td>${esc(money(s.profit))}</td>`
  +`<td class="sale-status"><span class="pill ativa">Ativa</span><br><small>Receita de serviço${s.edited?' · editada':''}</small></td>`
  +`<td><button type="button" class="row-action" data-svc-edit="${esc(s.id)}">Editar</button><button type="button" class="row-action delete" data-svc-delete="${esc(s.id)}">Excluir serviço</button></td></tr>`):(`<tr class="${s.canceled?'row-canceled':''}">`
  +`<td>${esc(dateText(s.date))}<br><small>Venda ${esc(s.id)}</small></td>`
  +`<td><span class="product-name">${esc(s.client||'Sem cliente')}</span>${s.cpf?`<br><small> ${fiscalDocType(s.cpf)==='PJ'?'CNPJ':'CPF'} ${esc(s.cpf)}</small>`:''}${(()=>{const o=svcBySale.get(String(s.id));return o?`<br><small class="nota-badge com" title="Serviços vinculados exclusivamente a esta venda; contabilizados separadamente">${o.n} ${o.n===1?'serviço':'serviços'} · ${esc(money(o.total))}</small>`:'';})()}</td>`
  +`<td><ul class="sale-items">${s.items.map(i=>`<li>${i.quantity}× ${esc(i.name)}</li>`).join('')}</ul></td>`
  +`<td class="${s.canceled?'sale-money-canceled':''}">${esc(money(s.total))}</td>`
  +`<td>${s.canceled||!s.profitKnown?'—':esc(money(s.profit))}</td>`
  +`<td class="sale-status">${s.canceled?`<span class="pill cancelada">Cancelada</span>${s.canceledAt?`<br><small>${esc(dateText(s.canceledAt))}</small>`:''}`:'<span class="pill ativa">Ativa</span>'}${s.canceled?(s.taxNote?`<br><small>NF ${esc(s.taxNote.number)} · ${s.taxNote.fiscalStatus==='cancelada'?'cancelada fiscalmente':'vigente na apuração fiscal'}</small>`:''):(s.taxNote?`<br><button type="button" class="nota-badge com" data-sale-nota="${esc(s.id)}" title="Clique para trocar ou remover a nota desta venda">✓ Com nota</button><br><small>Nota ${esc(s.taxNote.number)} · emitida em ${esc(noteDateBR(s.taxNote.date))}</small>`:`<br><button type="button" class="nota-badge sem" data-sale-nota="${esc(s.id)}" title="Clique para vincular uma nota a esta venda">✕ Sem nota</button>`)}${s.edited?'<br><small>editada</small>':''}</td>`
  +`<td>${s.canceled?'—':`${hasFullAccess()?`<button type="button" class="row-action" data-sale-fiscal16035="${esc(s.id)}">Dados para NF</button>`:''}<button type="button" class="row-action" data-sale-receipt="${esc(s.id)}">Recibo PDF</button><button type="button" class="row-action" data-sale-whatsapp="${esc(s.id)}">WhatsApp</button><button type="button" class="row-action" data-sale-service="${esc(s.id)}">Serviço</button><button type="button" class="row-action" data-sale-edit="${esc(s.id)}">Editar</button><button type="button" class="row-action" data-sale-retify093="${esc(s.id)}">Retificar pagamento</button>${s.movements.some(m=>m.paymentCorrection093)?'<br><small>Pagamento retificado · histórico disponível</small>':''}<button type="button" class="row-action delete" data-sale-cancel="${esc(s.id)}">Cancelar venda</button>`}</td></tr>`)).join('');
 document.getElementById('semVendasBusca').style.display=all.length?'none':'block';
}
function exitSaleEdit(){
 editingSale=null;
 const banner=document.getElementById('vendaEdicaoAviso');if(banner)banner.hidden=true;
 const label=document.getElementById('confirmarVendaTexto');if(label)label.textContent='Confirmar venda e baixar estoque';
}
function cancelSaleEdit(){
 exitSaleEdit();saleCart=[];if(window.ckrTaxNoteSet)window.ckrTaxNoteSet('venda',null);
 document.getElementById('formVenda').reset();setSaleDateToday();renderVendaProdutoSelect(false);document.getElementById('linhasPagamento').innerHTML='';addPaymentRow();
 renderCart();updateSalePreview();
}
function startSaleEdit(saleId){
 if(!hasFullAccess()){toast('Seu perfil não tem permissão para editar vendas.',true);return;}
 const s=getSales().find(x=>x.id===saleId);if(!s||s.canceled)return;
 if(window.ckrLoans15912?.saleLocked(data,s.movements)){toast('Venda vinculada a empréstimo já reposto. Outras alterações exigem revisão do custo; use Retificar pagamento.',true);return;}
 if(s.movements.some(m=>m.paymentCorrection093)||(data.preorders||[]).some(o=>o.saleId===saleId&&o.paymentCorrection093)){toast('Venda com retificação registrada: utilize Retificar pagamento. Outras alterações exigem revisão específica.',true);return;}
 if(!editingSale&&saleCart.length&&!confirm('O carrinho da venda em andamento será substituído pelos itens desta venda. Continuar?'))return;
 window.ckrQuoteDetach?.();const refChange=s.movements[0],editPayments=s.payments.map(p=>({...p}));
 let editChangeFrom='dinheiro';
 if(Number(refChange.change)>0&&refChange.changeFrom&&refChange.changeTo){
  const pixA=typeof window.ckrPixConta==='function'?window.ckrPixConta():'nubank';
  const method=refChange.changeTo==='dinheiro'?'Dinheiro':refChange.changeTo===pixA?'Pix':'';
  if(!method||!CHANGE_ACC_NAME[refChange.changeFrom]){toast('A conta original do troco não corresponde à configuração atual. Concilie antes de editar esta venda.',true);return;}
  // Os pagamentos salvos são líquidos do troco; reconstitui o valor entregue pelo cliente.
  let pm=[...editPayments].reverse().find(p=>p.method===method&&!p.preorderPaymentKey);
  if(!pm){pm={method,amount:0};editPayments.push(pm);}
  pm.amount=round2(Number(pm.amount||0)+Number(refChange.change));
  editChangeFrom=refChange.changeFrom;
 }
 const qtyByProduct={};s.movements.forEach(m=>{qtyByProduct[m.productId]=(qtyByProduct[m.productId]||0)+Number(m.quantity||0);});
 editingSale={saleId:s.id,date:s.date,qtyByProduct,client:s.client,customerId:s.customerId};
 if(window.ckrTaxNoteSet)window.ckrTaxNoteSet('venda',s.taxNoteId);
 const ref=s.movements[0],fmt=n=>Number(n).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
 saleCart=s.items.map(i=>({productId:i.productId,name:i.name,quantity:i.quantity,price:Math.round(i.price*100)/100,gift154:!!i.gift154,cost:Number.isFinite(numOrNaN(i.cost))?Number(i.cost):Number((productById(i.productId)||{}).cost||0)}));
 // Observação: vendas novas guardam a nota separada; as antigas têm que ser extraídas do texto de detalhes.
 let note=ref.note;
 if(note===undefined){note=String(ref.details||'').split(' · ').filter(part=>!/^(Cliente:|Venda |Subtotal:|Desconto total:|Pagamentos:|Item \d+\/\d+)/.test(part)).join(' · ');}
 setSaleCustomer(s.client,s.customerId);
 document.getElementById('vendaObs').value=note||'';
 document.getElementById('vendaBuscaProduto').value='';renderVendaProdutoSelect(false);document.getElementById('vendaProduto').value='';document.getElementById('vendaQuantidade').value='';document.getElementById('vendaPreco').value='';delete document.getElementById('vendaPreco').dataset.productId;
 document.getElementById('vendaData').value=localDateKey(s.date);document.getElementById('vendaDescontoReais').value=Number(ref.discountCash)>0?fmt(ref.discountCash):'';
 document.getElementById('vendaDescontoPercentual').value=Number(ref.discountPercent)>0?Number(ref.discountPercent).toLocaleString('pt-BR',{maximumFractionDigits:2}):'';
 document.getElementById('linhasPagamento').innerHTML='';
 document.getElementById('vendaTrocoConta').value=editChangeFrom;
 (editPayments.length?editPayments:[null]).forEach(pm=>{
  const row=addPaymentRow();if(!pm)return;
  row.querySelector('.pagamentoMetodo').value=pm.method||'';
  row.querySelector('.pagamentoValor').value=fmt(pm.amount||0);
  row.querySelector('.pagamentoParcelas').value=pm.installments||1;
  row.querySelector('.pagamentoResponsavel').value=pm.responsible||'loja';
  row.querySelector('.pagamentoBandeira').value=pm.brand||'vm';
  row.querySelector('.pagamentoVencimento').value=pm.dueDate||'';
  row.querySelector('.pagamentoExtendido').checked=pm.extended!==false;
  if(pm.paidDate)row.dataset.paidDate=pm.paidDate;if(pm.preorderPaymentKey)row.dataset.preorderPaymentKey=pm.preorderPaymentKey;
  updatePaymentRow(row);
 });
 document.getElementById('vendaEdicaoTitulo').textContent=`Editando a venda ${s.id}${s.client?' — '+s.client:''}`;
 document.getElementById('vendaEdicaoAviso').hidden=false;
 document.getElementById('confirmarVendaTexto').textContent='Salvar alterações da venda';
 document.getElementById('reciboAcoes').hidden=true;
 renderCart();goTo('venda');window.ckrUIReveal?.('formVenda');
 toast('Venda carregada. Altere o que precisar e salve.');
}
async function cancelSale(saleId){
 if(!hasFullAccess()){toast('Seu perfil não tem permissão para cancelar vendas.',true);return;}
 const s=getSales().find(x=>x.id===saleId);if(!s||s.canceled)return;
 if(window.ckrLoans15912?.saleLocked(data,s.movements)){toast('Venda vinculada a reposição já liquidada. Cancelamento exige revisão específica para não duplicar estoque/custo.',true);return;}
 const paidProm=receivables().filter(r=>r.saleId===s.id&&(r.paid||r.received>0)&&!r.canceled),promWarn=paidProm.length?`\n\nAtenção: ${paidProm.length} parcela(s) de promissória já recebida(s) (${money(paidProm.reduce((n,r)=>n+(r.received!=null?Number(r.received):Number(r.amount)),0))}). Devolva ao cliente, se for o caso.`:'';
 const lines=s.items.map(i=>`• ${i.quantity}× ${i.name}`).join('\n');
 if(!confirm(`Cancelar a venda ${s.id}${s.client?' de '+s.client:''}?\n\n${lines}\n\nOs produtos voltarão ao estoque e ${money(s.total)} será retirado do total de vendas e do lucro.${promWarn}`))return;
 // Cancelamento comercial e cancelamento fiscal são eventos distintos.
 // A pergunta só é feita quando a venda tem uma nota cadastrada e vinculada.
 const nota=s.taxNote;
 let notaFoiCancelada=null;
 if(nota){
  if(typeof window.ckrPerguntarCancelamentoFiscal!=='function'){
   toast('O módulo fiscal não está disponível. Para proteger a nota, o cancelamento foi interrompido.',true);return;
  }
  notaFoiCancelada=await window.ckrPerguntarCancelamentoFiscal({saleId:s.id,number:nota.number,date:nota.date,value:nota.value});
  if(notaFoiCancelada===null)return; // "Voltar": não altera venda, estoque nem nota.
 }
 // Não prosseguir se a venda foi alterada enquanto a pergunta estava aberta.
 const current=getSales().find(x=>x.id===saleId);
 if(!current||current.canceled||window.ckrLoans15912?.saleLocked(data,current.movements)||!!(nota&&current.taxNoteId!==nota.id)){
  toast('A venda ou sua nota mudou durante a confirmação. Reabra o cancelamento.',true);return;
 }
 const when=new Date().toISOString(),who=currentUserName(),missing=[];
 // Salva um instantâneo apenas dos campos que esta operação modifica para desfazer em caso de falha.
 const snapshotMov=s.movements.map(m=>({m,canceled:m.canceled,canceledAt:m.canceledAt,canceledBy:m.canceledBy,fiscalNoteOnCancel:m.fiscalNoteOnCancel}));
 const snapshotRece=receivables().filter(r=>r.saleId===s.id).map(r=>({r,canceled:r.canceled}));
 const snapNote=nota?{fiscalStatus:nota.fiscalStatus,fiscalStatusCheckedAt:nota.fiscalStatusCheckedAt,fiscalStatusCheckedBy:nota.fiscalStatusCheckedBy,fiscalStatusSaleId:nota.fiscalStatusSaleId,events:Array.isArray(nota.fiscalStatusEvents)?nota.fiscalStatusEvents.slice():undefined}:null;
 const snapProducts=[];let trocoBack=[];
 try{
  if(typeof window.ckrRemoverTroco==='function')trocoBack=window.ckrRemoverTroco(s.id);
  receivables().forEach(r=>{if(r.saleId===s.id)r.canceled=true;});
  s.movements.forEach(m=>{
   if(m.canceled)return;
   const p=productById(m.productId);
   if(p){snapProducts.push({p,stock:p.stock,cost:p.cost,layers:p.layers===undefined?undefined:JSON.parse(JSON.stringify(p.layers))});stockBack(p,m);}else missing.push(m.productName);
   m.canceled=true;m.canceledAt=when;m.canceledBy=who;
   if(nota)m.fiscalNoteOnCancel=notaFoiCancelada?'cancelada':'vigente';
  });
  if(nota){
   nota.fiscalStatus=notaFoiCancelada?'cancelada':'vigente';
   nota.fiscalStatusCheckedAt=when;nota.fiscalStatusCheckedBy=who;nota.fiscalStatusSaleId=s.id;
   if(!Array.isArray(nota.fiscalStatusEvents))nota.fiscalStatusEvents=[];
   nota.fiscalStatusEvents.push({at:when,by:who,saleId:s.id,status:nota.fiscalStatus,reason:'Cancelamento comercial da venda; situação da nota informada pelo usuário'});
  }
  if(saveData()!==true)throw Error('Não foi possível gravar o cancelamento.');
 }catch(err){
  if(typeof window.ckrRestaurarTroco==='function')window.ckrRestaurarTroco(trocoBack);
  snapshotRece.forEach(x=>{if(x.canceled===undefined)delete x.r.canceled;else x.r.canceled=x.canceled;});
  snapshotMov.forEach(x=>{for(const f of ['canceled','canceledAt','canceledBy','fiscalNoteOnCancel']){if(x[f]===undefined)delete x.m[f];else x.m[f]=x[f];}});
  snapProducts.forEach(x=>{x.p.stock=x.stock;if(x.cost===undefined)delete x.p.cost;else x.p.cost=x.cost;if(x.layers===undefined)delete x.p.layers;else x.p.layers=x.layers;});
  if(nota&&snapNote){
   for(const f of ['fiscalStatus','fiscalStatusCheckedAt','fiscalStatusCheckedBy','fiscalStatusSaleId']){if(snapNote[f]===undefined)delete nota[f];else nota[f]=snapNote[f];}
   if(snapNote.events===undefined)delete nota.fiscalStatusEvents;else nota.fiscalStatusEvents=snapNote.events;
  }
  toast('Cancelamento não concluído: '+(err.message||err),true);return;
 }
 if(editingSale&&editingSale.saleId===s.id)cancelSaleEdit();
 const fiscal=nota?(notaFoiCancelada?'Nota registrada como cancelada fiscalmente e excluída da apuração do Simples.':'Nota fiscal permanece vigente e continua considerada na aba Impostos/Simples.'):'';
 toast((missing.length?`Venda cancelada. Estoque não atualizado para: ${missing.join(', ')}. `:'Venda comercial cancelada. Estoque atualizado. ')+fiscal,missing.length>0);
}
document.getElementById('listaVendasBusca').addEventListener('click',e=>{
 const fiscal=e.target.closest('[data-sale-fiscal16035]');if(fiscal){openFiscalSale16035(fiscal.dataset.saleFiscal16035);return;}
 const fix=e.target.closest('[data-sale-retify093]');if(fix){window.ckr093Open('sale',fix.dataset.saleRetify093);return;}
 const sc=e.target.closest('[data-sale-service]');
 if(sc){window.ckrServicoNovaVenda?.(sc.dataset.saleService);return;}
 const se=e.target.closest('[data-svc-edit]'),sd=e.target.closest('[data-svc-delete]');
 if(se){if(window.ckrServicoEdit)window.ckrServicoEdit(se.dataset.svcEdit);return;}
 if(sd){if(window.ckrServicoDelete)window.ckrServicoDelete(sd.dataset.svcDelete);return;}
 const nota=e.target.closest('[data-sale-nota]');if(nota){if(!hasFullAccess()){toast('Seu perfil não tem permissão para vincular notas.',true);return;}openLinkNote16035(nota.dataset.saleNota);return;}
 const edit=e.target.closest('[data-sale-edit]'),cancel=e.target.closest('[data-sale-cancel]'),pdf=e.target.closest('[data-sale-receipt]'),wa=e.target.closest('[data-sale-whatsapp]');
 if(pdf||wa){
  const s=getSales().find(x=>x.id===(pdf||wa).dataset[pdf?'saleReceipt':'saleWhatsapp']);
  if(!s)return;
  const receipt=receiptFromSale(s);
  if(pdf)createReceiptPdf(receipt);else sendReceiptWhatsapp(receipt);
  return;
 }
 if(edit)startSaleEdit(edit.dataset.saleEdit);else if(cancel)cancelSale(cancel.dataset.saleCancel);
});
['buscaVenda'].forEach(k=>document.getElementById(k).addEventListener('input',renderSaleSearch));
['buscaVendaInicio','buscaVendaFim','buscaVendaStatus','buscaVendaNota'].forEach(k=>document.getElementById(k).addEventListener('change',renderSaleSearch));
document.getElementById('limparBuscaVenda').addEventListener('click',()=>{['buscaVenda','buscaVendaInicio','buscaVendaFim'].forEach(k=>document.getElementById(k).value='');document.getElementById('buscaVendaStatus').value='todas';document.getElementById('buscaVendaNota').value='todas';renderSaleSearch();});
document.getElementById('cancelarEdicaoVenda').addEventListener('click',()=>{cancelSaleEdit();toast('Edição cancelada. Nada foi alterado.');});
document.getElementById('filtroTipo').addEventListener('change',renderHistory);
document.getElementById('limparHistorico').addEventListener('click',()=>{if(data.movements.some(m=>m.type==='saida_nao_comercial'||m.type==='emprestimo'))return toast('Histórico protegido: existem saídas não comerciais auditáveis.',true);if(!confirm('Apagar o histórico? Os produtos e quantidades em estoque serão mantidos.'))return;data.movements=[];if(saveData())toast('Histórico apagado.');});
// ---------- Backup: navegador (download), celular/PWA (compartilhar) e APK (Capacitor: salva em Documentos ou abre "Compartilhar") ----------
function ckrToB64(text){const bytes=new TextEncoder().encode(text);let bin='';for(let i=0;i<bytes.length;i+=0x8000)bin+=String.fromCharCode.apply(null,bytes.subarray(i,i+0x8000));return btoa(bin);}
function ckrFromB64(b64){const bin=atob(b64.replace(/\s+/g,'')),bytes=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);return new TextDecoder().decode(bytes);}
// Aceita o backup em JSON puro (.json) ou em "código de texto" (CKR1:...), com ou sem BOM/espaços.
function ckrParseBackup(raw){let t=String(raw||'').replace(/^\uFEFF/,'').trim();if(!t)throw Error('vazio');if(t[0]!=='{'){if(t.startsWith('CKR1:'))t=t.slice(5);t=ckrFromB64(t).replace(/^\uFEFF/,'').trim();}return JSON.parse(t);}
async function ckrSaveFile(name,text,mime){
 const toB64=async value=>{if(!(value instanceof Blob))return ckrToB64(value);const bytes=new Uint8Array(await value.arrayBuffer());let bin='';for(let i=0;i<bytes.length;i+=0x8000)bin+=String.fromCharCode.apply(null,bytes.subarray(i,i+0x8000));return btoa(bin);};
 const Cap=window.Capacitor,P=(Cap&&Cap.Plugins)||{},native=!!(Cap&&Cap.isNativePlatform&&Cap.isNativePlatform());
 if(native&&P.Filesystem){   // APK (Capacitor)
  try{await P.Filesystem.writeFile({path:'Conceito/'+name,data:await toB64(text),directory:'DOCUMENTS',recursive:true});return 'Backup salvo na pasta Documentos/Conceito do celular.';}catch(_){}
  try{const w=await P.Filesystem.writeFile({path:name,data:await toB64(text),directory:'CACHE'});if(P.Share){await P.Share.share({title:'Backup Conceito',url:w.uri,dialogTitle:'Salvar backup'});return 'Escolha "Salvar em Downloads" (ou Drive/WhatsApp) na janela que abriu.';}}catch(e){if(e&&/cancel/i.test(e.message||''))return 'Backup cancelado.';}
 }
 const file=new File([text],name,{type:mime}),ua=navigator.userAgent,isWebView=/Android/.test(ua)&&/; wv\)/.test(ua);
 if((native||isWebView)&&navigator.canShare&&navigator.canShare({files:[file]})){   // WebView/app: janela "Compartilhar"
  try{await navigator.share({files:[file],title:'Backup Conceito'});return 'Backup gerado. Escolha onde salvar (Arquivos, Drive, WhatsApp...).';}catch(e){if(e&&e.name==='AbortError')return 'Backup cancelado.';}
 }
 const url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);
 return 'Backup exportado para a pasta Downloads. Guarde o arquivo em local seguro.';
}
// Backup seguro é implementado em backup_seguro.js e carregado após modulos.js.
document.getElementById('fazerBackup').addEventListener('click',()=>window.ckrExportarBackupCompleto?window.ckrExportarBackupCompleto():toast('Módulo de backup seguro não carregou. Não exporte um arquivo incompleto.',true));
document.getElementById('backupJsonLegado').addEventListener('click',()=>window.ckrExportarBackupJson?window.ckrExportarBackupJson():toast('Módulo de backup não carregou.',true));
// Controle legado 'Copiar backup como texto' removido da interface na correção v97.
// Não tentar vincular um botão que não existe: interromperia a inicialização e o login.
const botaoBackupTextoLegado=document.getElementById('copiarBackupTexto');
if(botaoBackupTextoLegado)botaoBackupTextoLegado.addEventListener('click',()=>window.ckrCopiarBackupTexto?window.ckrCopiarBackupTexto():toast('Módulo de backup não carregou.',true));
document.getElementById('verificarBackup').addEventListener('click',()=>window.ckrVerificarBackupSeguro?window.ckrVerificarBackupSeguro():toast('Módulo de verificação não carregou.',true));
document.getElementById('restaurarBackup').addEventListener('click',()=>window.ckrRestaurarBackupSeguro?window.ckrRestaurarBackupSeguro():toast('Módulo de restauração segura não carregou.',true));
document.getElementById('apagarTudo').addEventListener('click',()=>{if(!isAdminRole()){toast('Somente o ADMIN pode apagar os dados.',true);return;}if(!confirm('Isso apagará todos os produtos, clientes, entradas e vendas deste navegador. Continuar?'))return;if(!confirm('Confirme mais uma vez. Só será possível recuperar com backup.'))return;data=emptyData();window.pfClear&&pfClear();if(saveData()){resetProductForm();toast('Dados locais apagados.');}});
document.getElementById('gerarRelatorio').addEventListener('click',()=>{const a=document.getElementById('relatorioDataInicio').value,b=document.getElementById('relatorioDataFim').value;if(a&&b&&a>b){toast('A data inicial não pode ser posterior à data final.',true);return;}renderDateReport();});
['relatorioDataInicio','relatorioDataFim','relatorioTipo','relatorioPagamento'].forEach(k=>document.getElementById(k).addEventListener('change',renderDateReport));['relatorioProduto','relatorioCliente'].forEach(k=>document.getElementById(k).addEventListener('input',renderDateReport));
document.getElementById('exportarRelatorioCsv').addEventListener('click',()=>{const rows=getDateReportRows();const cell=v=>'"'+String(v??'').replace(/"/g,'""')+'"';const lines=[['Data e hora','Tipo','Produto','Quantidade','Valor','Custo da saída não comercial','Pagamento','Cliente','Detalhes'].map(cell).join(';'),...rows.map(m=>[dateText(m.date),movementLabel1581(m),m.productName,m.quantity,Number(m.total||0).toFixed(2).replace('.',','),m.type==='saida_nao_comercial'?Number(m.costTotal||0).toFixed(2).replace('.',','):'',relPayText(m),m.client||'',m.details||''].map(cell).join(';'))];const blob=new Blob(['\ufeff'+lines.join('\r\n')],{type:'text/csv;charset=utf-8;'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`conceito-relatorio-${document.getElementById('relatorioDataInicio').value||'inicio'}-${document.getElementById('relatorioDataFim').value||'hoje'}.csv`;document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);});
document.getElementById('imprimirRelatorio').addEventListener('click',()=>{renderDateReport();window.print();});
// Período padrão: mês atual
const reportToday=new Date();document.getElementById('relatorioDataInicio').value=`${reportToday.getFullYear()}-${String(reportToday.getMonth()+1).padStart(2,'0')}-01`;document.getElementById('relatorioDataFim').value=localDateKey(reportToday);
renderAll();
addPaymentRow();


// MC — alerta de contas a pagar na entrada (consulta, sem alterar os registros).
function dueAlertDay16032(now=new Date()){
 const p=new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Fortaleza',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 const find=t=>p.find(x=>x.type===t).value;
 return find('year')+'-'+find('month')+'-'+find('day');
}
function dueAlertRows16032(db,today){
 const arr=v=>Array.isArray(v)?v:[], status=x=>String(x.status||'').toLowerCase();
 const real=x=>x&&!x.canceled&&!x.cancelled&&!x.archived&&x.forecast!==true&&!['cancelado','cancelada','arquivado','arquivada','pago','paga','quitado','quitada'].includes(status(x));
 const valid=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
 const rows=[];
 function add(x,origin,title,detail,estimated=false){
  if(!real(x)||x.paid||x.paidDate||x.paidAt||!valid(x.dueDate)||x.dueDate>today)return;
  const amount=Number(x.amount);
  if(!Number.isFinite(amount)||amount<=0)return;
  rows.push({origin,title,detail,due:x.dueDate,cents:Math.round(amount*100),estimated});
 }
 for(const x of arr(db.expenses)){
  if(!real(x))continue;
  add(x,'financeiro',x.description||x.category||'Despesa', [x.category,x.method].filter(Boolean).join(' · '));
 }
 for(const o of arr(db.factoryOrders)){
  if(!real(o))continue;
  for(const p of arr(o.installments)){
   if(!p)continue;
   const ref=p.reference||[o.invoiceNumber?'NF '+o.invoiceNumber:'',o.orderReference||'',o.num?'Pedido '+o.num:'',p.n&&p.of?'Parcela '+p.n+'/'+p.of:''].filter(Boolean).join(' · ');
   const method=p.method||o.payMethod||'Parcela';
   add(p,'pedidos',[method,o.supplier||''].filter(Boolean).join(' · '),ref||'Parcela de fornecedor',p.documentStatus==='previsto');
  }
 }
 return rows.sort((a,b)=>a.due.localeCompare(b.due)||a.title.localeCompare(b.title,'pt-BR')||a.detail.localeCompare(b.detail,'pt-BR'));
}
let dueAlertEntryToken16032=0;
function dueAlertClose16032(){
 ++dueAlertEntryToken16032;
 const d=document.getElementById('dueEntry16032');
 if(!d)return;
 if(d.open)d.close();
 document.getElementById('dueEntryGroups16032').replaceChildren();
 document.getElementById('dueEntrySummary16032').replaceChildren();
}
function dueAlertOnEntry16032(){
 dueAlertClose16032();
 if(!hasFullAccess())return;
 const token=dueAlertEntryToken16032;
 const show=()=>{
  if(token!==dueAlertEntryToken16032||!hasFullAccess())return;
  try{
   const today=dueAlertDay16032(),rows=dueAlertRows16032(data,today),dialog=document.getElementById('dueEntry16032');
   if(!dialog||!rows.length||window.ckrStorageCorrompido)return;
   const $=id=>document.getElementById(id),late=rows.filter(x=>x.due<today),due=rows.filter(x=>x.due===today);
   const total=xs=>money(xs.reduce((a,x)=>a+x.cents,0)/100);
   $('dueEntryDate16032').textContent='Posição de '+dayText(today)+' · Fortaleza';
   $('dueEntrySummary16032').innerHTML='<div><small>Vencidos · '+late.length+'</small><strong>'+esc(total(late))+'</strong></div><div><small>Vencem hoje · '+due.length+'</small><strong>'+esc(total(due))+'</strong></div><div><small>Total em aberto</small><strong>'+esc(total(rows))+'</strong></div>';
   const group=(xs,title,cls)=>'<section class="due-entry-group '+cls+'"><h3>'+title+' <span>'+xs.length+'</span></h3>'+(xs.length?xs.map(x=>'<article class="due-entry-row"><div><strong>'+esc(x.title)+'</strong><span>'+esc(x.detail)+'</span><small>Vencimento: '+esc(dayText(x.due))+(x.estimated?' · <b>Previsto — confira o boleto</b>':'')+'</small></div><b>'+esc(money(x.cents/100))+'</b></article>').join(''):'<p class="due-entry-empty">Nenhuma pendência.</p>')+'</section>';
   $('dueEntryGroups16032').innerHTML=group(late,'Em atraso','is-late')+group(due,'Vencem hoje','is-today');
   $('dueEntryForecast16032').hidden=!rows.some(x=>x.estimated);
   $('dueEntryOrders16032').hidden=!rows.some(x=>x.origin==='pedidos');
   $('dueEntryExpenses16032').hidden=!rows.some(x=>x.origin==='financeiro');
   if(!dialog.open)dialog.showModal();
  }catch(e){console.warn('Conceito: alerta de vencimentos indisponível',e);toast('Não foi possível consultar os vencimentos. Confira Pedidos à fábrica e Gestão de Despesas.',true);}
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',show,{once:true});else show();
}
(function bindDueAlert16032(){
 const $=id=>document.getElementById(id),dialog=$('dueEntry16032');
 if(!dialog)return;
 $('dueEntryContinue16032').addEventListener('click',dueAlertClose16032);
 dialog.addEventListener('cancel',e=>{e.preventDefault();dueAlertClose16032();});
 function openPanel(name,target){
  dueAlertClose16032();
  if(!hasFullAccess())return;
  goTo(name);
  requestAnimationFrame(()=>$(target)?.closest('section.surface')?.scrollIntoView({block:'start',behavior:'smooth'}));
 }
 $('dueEntryOrders16032').addEventListener('click',()=>openPanel('pedidos','pedAgenda'));
 $('dueEntryExpenses16032').addEventListener('click',()=>openPanel('financeiro','finLista'));
})();

// Login local com perfil ADMIN e usuários temporários. Não substitui autenticação no servidor.
(function setupLocalLogin(){
 const AUTH_KEY='ckr_web_local_admin_v1', SESSION_KEY='ckr_web_local_session_v1', USERS_KEY='ckr_web_local_users_v1';
 const gate=document.getElementById('ckrAuthGate'), shell=document.getElementById('ckrAppShell');
 const loginForm=document.getElementById('ckrLoginForm'), setupForm=document.getElementById('ckrSetupForm'), showSetupButton=document.getElementById('ckrShowSetup');
 const desc=document.getElementById('authDescription'), error=document.getElementById('ckrAuthError'), setupError=document.getElementById('ckrSetupError');
 const userInput=document.getElementById('ckrLoginUser'), passInput=document.getElementById('ckrLoginPassword');
 const manageButton=document.getElementById('ckrManageUsers'), manageSidebar=document.getElementById('ckrManageUsersSidebar'), usersModal=document.getElementById('ckrUsersModal');
 // ===== ADMIN PADRÃO =====
 // Usuário e senha já vêm prontos no sistema (não precisa mais do "primeiro acesso").
 // Padrão: usuário  admin  /  senha  contador123
 // A senha fica guardada só como "hash" (SHA-256), nunca em texto puro no código.
 // Para trocar a senha padrão: entre como admin > Gerenciar usuários > Alterar senha.
 const DEFAULT_ADMIN={username:'admin',password:'sha256:517e4e086d8298b5a78075f5b17b862999154ab8f6c243304a4442f55801e093'};
 function sha256hex(str){
   const msg=unescape(encodeURIComponent(str)),K=[],H=[];
   const frac=x=>Math.floor((x-Math.floor(x))*4294967296);
   for(let n=2,c=0;c<64;n++){let p=true;for(let d=2;d*d<=n;d++)if(n%d===0){p=false;break;}if(p){if(c<8)H[c]=frac(Math.pow(n,1/2));K[c]=frac(Math.pow(n,1/3));c++;}}
   const bytes=[];for(let i=0;i<msg.length;i++)bytes.push(msg.charCodeAt(i));
   const bitLen=bytes.length*8;bytes.push(0x80);while(bytes.length%64!==56)bytes.push(0);
   for(let i=7;i>=0;i--)bytes.push(i>=4?0:(bitLen>>>(i*8))&255);
   const rotr=(x,n)=>(x>>>n)|(x<<(32-n));
   for(let off=0;off<bytes.length;off+=64){
     const w=[];for(let i=0;i<16;i++)w[i]=(bytes[off+i*4]<<24)|(bytes[off+i*4+1]<<16)|(bytes[off+i*4+2]<<8)|bytes[off+i*4+3];
     for(let i=16;i<64;i++){const s0=rotr(w[i-15],7)^rotr(w[i-15],18)^(w[i-15]>>>3),s1=rotr(w[i-2],17)^rotr(w[i-2],19)^(w[i-2]>>>10);w[i]=(w[i-16]+s0+w[i-7]+s1)|0;}
     let [a,b,c,d,e,f,g,hh]=H;
     for(let i=0;i<64;i++){const S1=rotr(e,6)^rotr(e,11)^rotr(e,25),ch=(e&f)^(~e&g),t1=(hh+S1+ch+K[i]+w[i])|0,S0=rotr(a,2)^rotr(a,13)^rotr(a,22),mj=(a&b)^(a&c)^(b&c),t2=(S0+mj)|0;hh=g;g=f;f=e;e=(d+t1)|0;d=c;c=b;b=a;a=(t1+t2)|0;}
     H[0]=(H[0]+a)|0;H[1]=(H[1]+b)|0;H[2]=(H[2]+c)|0;H[3]=(H[3]+d)|0;H[4]=(H[4]+e)|0;H[5]=(H[5]+f)|0;H[6]=(H[6]+g)|0;H[7]=(H[7]+hh)|0;
   }
   return H.map(x=>(x>>>0).toString(16).padStart(8,'0')).join('');
 }
 const hashPw=password=>'sha256:'+sha256hex('conceito-v3|'+password);
 const passOk=(stored,password)=>String(stored||'').startsWith('sha256:')?stored===hashPw(password):stored===password;
 let admin=null, users=[], currentUser=null;
 try{admin=JSON.parse(localStorage.getItem(AUTH_KEY)||'null');}catch(e){admin=null;}
 try{users=JSON.parse(localStorage.getItem(USERS_KEY)||'[]');if(!Array.isArray(users))users=[];}catch(e){users=[];}
 if(!admin||!admin.username||!admin.password)admin={...DEFAULT_ADMIN};
 // ===== USUÁRIO PADRÃO (com prazo) =====
 // Padrão: usuário  user  /  senha  user123  -> acesso por tempo determinado (começa a contar no 1º uso neste navegador).
 // O ADMIN pode editar o prazo, trocar a senha ou excluir este usuário (depois de excluído ele não volta).
 const DEFAULT_USER={username:'user',password:'sha256:a8e15d73ede61437977070225d9ebb266ff0875deb8063c3593e78d86c7f218f',days:182.5};
 const SEED_KEY='ckr_web_default_user_seeded_v1';
 try{
   if(!localStorage.getItem(SEED_KEY)){
     if(!users.some(u=>String(u.username||'').trim().toLowerCase()===DEFAULT_USER.username)&&DEFAULT_USER.username!==String(admin.username).trim().toLowerCase()){
       const now=Date.now();
       users.push({username:DEFAULT_USER.username,password:DEFAULT_USER.password,createdAt:new Date(now).toISOString(),expiresAt:new Date(now+DEFAULT_USER.days*86400000).toISOString()});
       localStorage.setItem(USERS_KEY,JSON.stringify(users));
     }
     localStorage.setItem(SEED_KEY,'1');
   }
 }catch(e){}
 // ===== USUÁRIO MASTER PADRÃO (com prazo) =====
 // Padrão: usuário  master  /  senha  master 123  (com espaço)  -> todas as funções, MENOS "Gerenciar usuários".
 // Tem prazo de uso como os demais (começa a contar no 1º uso neste navegador). O ADMIN pode renovar, trocar a senha ou excluir.
 const DEFAULT_MASTER={username:'master',password:'sha256:7d0b5dd249519af18f5e986b20303dcd5e29ee57e88bf73bfd90c4c34b715d7f',days:182.5};
 const MASTER_SEED_KEY='ckr_web_default_master_seeded_v1';
 try{
   if(!localStorage.getItem(MASTER_SEED_KEY)){
     const taken=users.some(u=>String(u.username||'').trim().toLowerCase()===DEFAULT_MASTER.username)||DEFAULT_MASTER.username===String(admin.username).trim().toLowerCase();
     if(!taken){
       const now=Date.now();
       users.push({username:DEFAULT_MASTER.username,password:DEFAULT_MASTER.password,role:'master',createdAt:new Date(now).toISOString(),expiresAt:new Date(now+DEFAULT_MASTER.days*86400000).toISOString()});
       localStorage.setItem(USERS_KEY,JSON.stringify(users));
     }
     localStorage.setItem(MASTER_SEED_KEY,'1');
   }
 }catch(e){}
 const saveUsers=()=>localStorage.setItem(USERS_KEY,JSON.stringify(users));
 const normalized=s=>String(s||'').trim().toLowerCase();
 function showLogin(){dueAlertClose16032();gate.hidden=false;shell.hidden=true;loginForm.hidden=false;setupForm.hidden=true;showSetupButton.hidden=!!(admin&&admin.username&&admin.password);desc.textContent='Informe seu usuário e senha para continuar.';error.textContent='';userInput.focus();}
 function showSetup(){dueAlertClose16032();gate.hidden=false;shell.hidden=true;loginForm.hidden=true;setupForm.hidden=false;showSetupButton.hidden=true;desc.textContent='Crie o usuário ADMIN e uma senha para este navegador.';setupError.textContent='';document.getElementById('ckrSetupUser').focus();}
 showSetupButton.addEventListener('click',()=>{showSetup();});
 function updateExpiryStatus(){const el=document.getElementById('ckrExpiryStatus');if(!el)return;if(!currentUser||currentUser.role==='admin'){el.hidden=true;el.textContent='';return;}const found=users.find(u=>normalized(u.username)===normalized(currentUser.username));if(!found||!found.expiresAt){el.hidden=true;el.textContent='';return;}const remaining=new Date(found.expiresAt).getTime()-Date.now();if(remaining<=0){el.textContent='◷ Acesso expirado';el.hidden=false;el.classList.add('expired');return;}const days=Math.ceil(remaining/(24*60*60*1000));el.textContent='◷ '+days+' '+(days===1?'dia':'dias');el.hidden=false;el.classList.remove('expired');}
 function enter(user){currentUser=user;document.body.dataset.ckrRole=user.role;document.body.dataset.ckrUser=user.username;sessionStorage.setItem(SESSION_KEY,JSON.stringify({username:user.username,role:user.role}));gate.hidden=true;shell.hidden=false;document.getElementById('ckrUserAvatar').textContent=(user.username||'AD').trim().slice(0,2).toUpperCase();manageButton.hidden=user.role!=='admin';if(manageSidebar)manageSidebar.hidden=user.role!=='admin';document.querySelectorAll('[data-panel],[data-go]').forEach(el=>{const target=el.dataset.panel||el.dataset.go;el.hidden=!canAccessPanel(target);});updateExpiryStatus();['cardRestaurar','zonaApagar','avisoRestaurar'].forEach(i=>{const e=document.getElementById(i);if(e)e.hidden=user.role!=='admin';});{const act=document.querySelector('.panel.active');if(!act||!canAccessPanel(act.id.replace('panel-','')))goTo(hasFullAccess()?'dashboard':user.role==='motorista'?'logistica1604':USER_PANELS[0]);}renderSaleSearch();dueAlertOnEntry16032();}
 function getValidUser(username,password){
   if(admin&&normalized(username)===normalized(admin.username)&&passOk(admin.password,password)){
     if(!String(admin.password).startsWith('sha256:')){admin={...admin,password:hashPw(password)};try{localStorage.setItem(AUTH_KEY,JSON.stringify(admin));}catch(e){}}
     return {username:admin.username,role:'admin'};
   }
   const found=users.find(u=>normalized(u.username)===normalized(username));
   if(!found||!passOk(found.password,password))return null;
   if(found.expiresAt && Date.now()>=new Date(found.expiresAt).getTime())return {expired:true,username:found.username};
   if(!String(found.password).startsWith('sha256:')){found.password=hashPw(password);try{saveUsers();}catch(e){}}
   return {username:found.username,role:found.role==='master'?'master':found.role==='motorista'?'motorista':'usuario'};
 }
 window.ckr157VerifyManager=(username,password)=>{const u=getValidUser(username,password);return u&&!u.expired&&['admin','master'].includes(u.role)?u.username:null;};
 // MC-093: autorização por senha individual; não altera a sessão atual.
 const approvers093=()=>[admin,...users.filter(u=>u.role==='master'&&u.paymentApprover093===true)].filter(Boolean);
 const duplicate093=(password,except)=>[admin,...users].filter(Boolean).some(u=>normalized(u.username)!==normalized(except)&&passOk(u.password,password));
 const sameStored093=(a,b)=>a===b||(!String(a).startsWith('sha256:')&&passOk(b,a))||(!String(b).startsWith('sha256:')&&passOk(a,b));
 let failures093=0,until093=0;
 window.ckr093VerifyPassword=password=>{
  if(!currentUser||!password||Date.now()<until093)return {error:'Autorização indisponível. Aguarde 60 segundos após cinco tentativas inválidas.'};
  const matches=approvers093().filter(u=>passOk(u.password,password));
  const valid=matches.length===1&&[admin,...users].filter(Boolean).filter(u=>passOk(u.password,password)).length===1&&(!matches[0].expiresAt||Date.now()<new Date(matches[0].expiresAt).getTime())&&!passOk(DEFAULT_ADMIN.password,password)&&!passOk(DEFAULT_MASTER.password,password);
  if(!valid){if(++failures093>=5){until093=Date.now()+60000;failures093=0;}return {error:'Senha inválida, padrão, expirada ou compartilhada. Use uma senha individual não padrão de administrador autorizador.'};}
  failures093=0;return {by:matches[0].username};
 };

 const changePasswordForm=document.getElementById('ckrChangePasswordForm');
 function hidePasswordChange(){
   changePasswordForm.hidden=true;
   changePasswordForm.style.display='none';
   changePasswordForm.reset();
   document.getElementById('ckrPasswordError').textContent='';
   delete changePasswordForm.dataset.username;
 }
 function openPasswordChange(username){
   if(!currentUser||currentUser.role!=='admin'){
     toast('Somente o ADMIN pode alterar senhas.',true);
     return;
   }
   if(typeof hideEditUser==='function')hideEditUser();
   changePasswordForm.reset();
   document.getElementById('ckrPasswordTarget').textContent=username;
   document.getElementById('ckrPasswordError').textContent='';
   changePasswordForm.dataset.username=username;
   changePasswordForm.hidden=false;
   changePasswordForm.style.display='grid';
   document.getElementById('ckrAdminNewPassword').focus();
 }
 function renderUsers(){
   const list=document.getElementById('ckrUsersList');
   list.innerHTML='';

   // A conta ADMIN também pode ter a senha redefinida por aqui.
   if(admin&&admin.username){
     const row=document.createElement('div');
     row.className='users-row';
     const info=document.createElement('div');
     const name=document.createElement('strong');
     name.textContent=admin.username+' (ADMIN)';
     const meta=document.createElement('small');
     meta.textContent='Administrador • acesso permanente';
     info.append(name,meta);
     const change=document.createElement('button');
     change.type='button';
     change.className='button';
     change.textContent='Alterar senha';
     change.addEventListener('click',()=>openPasswordChange(admin.username));
     row.append(info,change);
     list.append(row);
   }

   if(!users.length){
     if(!admin) list.innerHTML='<div class="users-empty">Nenhum usuário cadastrado.</div>';
     return;
   }

   users.forEach((u,i)=>{
     const row=document.createElement('div');
     row.className='users-row';
     const info=document.createElement('div');
     const name=document.createElement('strong');
     name.textContent=u.username+(u.role==='master'?(u.paymentApprover093?' (MASTER · ADMIN AUTORIZADOR)':' (MASTER)'):u.role==='motorista'?' (MOTORISTA)':'');
     const meta=document.createElement('small');
     meta.textContent=(u.role==='master'?'Master • ':u.role==='motorista'?'Motorista • ':'Usuário • ')+(u.expiresAt?((Date.now()>=new Date(u.expiresAt).getTime()?'EXPIRADO em ':'Expira em ')+new Date(u.expiresAt).toLocaleString('pt-BR')):'Prazo não definido');
     info.append(name,meta);

     const actions=document.createElement('div');
     const change=document.createElement('button');
     change.type='button';
     change.className='button';
     change.textContent='Alterar senha';
     change.addEventListener('click',()=>openPasswordChange(u.username));

     const edit=document.createElement('button');
     edit.type='button';
     edit.className='button';
     edit.textContent='Editar';
     edit.addEventListener('click',()=>openEditUser(u.username));

     const del=document.createElement('button');
     del.type='button';
     del.className='button button-danger-light';
     del.textContent='Excluir';
     del.addEventListener('click',()=>{
       if(currentUser?.role!=='admin')return;
       if(!confirm('Excluir o usuário '+u.username+'?'))return;
       users.splice(i,1);
       saveUsers();
       renderUsers();
       toast('Usuário excluído.');
     });
     actions.append(edit,change,del);
     row.append(info,actions);
     list.append(row);
   });
 }
 document.getElementById('ckrCancelPasswordChange').addEventListener('click',hidePasswordChange);
 changePasswordForm.addEventListener('submit',e=>{
   e.preventDefault();
   const err=document.getElementById('ckrPasswordError');
   err.textContent='';
   if(!currentUser||currentUser.role!=='admin'){
     err.textContent='Somente o ADMIN pode alterar senhas.';
     return;
   }
   const username=changePasswordForm.dataset.username;
   const newPassword=document.getElementById('ckrAdminNewPassword').value;
   const confirmPassword=document.getElementById('ckrAdminConfirmPassword').value;
   if(!username){err.textContent='Selecione um usuário.';return;}
   if(newPassword.length<6){err.textContent='A senha precisa ter pelo menos 6 caracteres.';return;}
   if(newPassword!==confirmPassword){err.textContent='As senhas não coincidem.';return;}
   if(((normalized(username)===normalized(admin.username)||users.some(u=>normalized(u.username)===normalized(username)&&u.paymentApprover093))&&(duplicate093(newPassword,username)||passOk(DEFAULT_ADMIN.password,newPassword)||passOk(DEFAULT_MASTER.password,newPassword)))||approvers093().some(u=>normalized(u.username)!==normalized(username)&&passOk(u.password,newPassword))){err.textContent='Use uma senha individual, diferente das demais senhas de autorização e das senhas padrão.';return;}
   try{
     if(admin&&normalized(username)===normalized(admin.username)){
       const updatedAdmin={...admin,password:hashPw(newPassword)};
       localStorage.setItem(AUTH_KEY,JSON.stringify(updatedAdmin));
       admin=updatedAdmin;
     }else{
       const user=users.find(u=>normalized(u.username)===normalized(username));
       if(!user){err.textContent='Usuário não encontrado.';return;}
       const oldPassword=user.password;
       user.password=hashPw(newPassword);
       try{saveUsers();}catch(saveError){user.password=oldPassword;throw saveError;}
     }
     hidePasswordChange();
     renderUsers();
     toast('Senha alterada com sucesso.');
   }catch(ex){
     err.textContent='Não foi possível salvar a nova senha neste navegador.';
   }
 });
 const editForm=document.getElementById('ckrEditUserForm');
 const pad2=n=>String(n).padStart(2,'0');
 const toLocalInput=iso=>{const d=new Date(iso);return isNaN(d)?'':`${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;};
 function hideEditUser(){editForm.hidden=true;editForm.style.display='none';editForm.reset();document.getElementById('ckrEditError').textContent='';delete editForm.dataset.username;}
 function openEditUser(username){
   if(!currentUser||currentUser.role!=='admin'){toast('Somente o ADMIN pode editar usuários.',true);return;}
   const u=users.find(x=>normalized(x.username)===normalized(username));if(!u)return;
   hidePasswordChange();
   editForm.dataset.username=u.username;
   document.getElementById('ckrEditTarget').textContent=u.username;
   document.getElementById('ckrEditUsername').value=u.username;
   document.getElementById('ckrEditExpiry').value=toLocalInput(u.expiresAt);
   document.getElementById('ckrEditRole').value=u.role==='master'?(u.paymentApprover093?'approver093':'master'):u.role==='motorista'?'motorista':'usuario';
   document.getElementById('ckrEditError').textContent='';
   editForm.hidden=false;editForm.style.display='grid';
   document.getElementById('ckrEditUsername').focus();
 }
 document.getElementById('ckrCancelEditUser').addEventListener('click',hideEditUser);
 document.querySelectorAll('[data-renew-days]').forEach(btn=>btn.addEventListener('click',()=>{document.getElementById('ckrEditExpiry').value=toLocalInput(new Date(Date.now()+Number(btn.dataset.renewDays)*86400000).toISOString());}));
 editForm.addEventListener('submit',e=>{
   e.preventDefault();
   const err=document.getElementById('ckrEditError');err.textContent='';
   if(!currentUser||currentUser.role!=='admin'){err.textContent='Somente o ADMIN pode editar usuários.';return;}
   const old=editForm.dataset.username,u=users.find(x=>normalized(x.username)===normalized(old));
   if(!u){err.textContent='Usuário não encontrado.';return;}
   const name=document.getElementById('ckrEditUsername').value.trim(),exp=document.getElementById('ckrEditExpiry').value;
   if(name.length<3){err.textContent='O usuário precisa ter pelo menos 3 caracteres.';return;}
   if(!exp||isNaN(new Date(exp))){err.textContent='Informe a data e hora de validade.';return;}
   if(normalized(name)===normalized(admin.username)||users.some(x=>x!==u&&normalized(x.username)===normalized(name))){err.textContent='Esse nome de usuário já está cadastrado.';return;}
   const role093=document.getElementById('ckrEditRole').value;
   if(role093==='approver093'&&([admin,...users].filter(Boolean).some(x=>x!==u&&sameStored093(x.password,u.password))||sameStored093(u.password,DEFAULT_ADMIN.password)||sameStored093(u.password,DEFAULT_MASTER.password))){err.textContent='Altere a senha para uma senha individual não padrão antes de habilitar a autorização.';return;}
   const backup={username:u.username,expiresAt:u.expiresAt,role:u.role,paymentApprover093:u.paymentApprover093};
   u.username=name;u.expiresAt=new Date(exp).toISOString();u.role=role093==='motorista'?'motorista':role093==='master'||role093==='approver093'?'master':'usuario';u.paymentApprover093=role093==='approver093';
   try{saveUsers();hideEditUser();renderUsers();toast('Usuário atualizado.');}catch(ex){u.username=backup.username;u.expiresAt=backup.expiresAt;u.role=backup.role;u.paymentApprover093=backup.paymentApprover093;err.textContent='Não foi possível salvar neste navegador.';}
 });
 function openUsers(){
   if(!currentUser||currentUser.role!=='admin'){
     toast('Somente o ADMIN pode gerenciar usuários.',true);
     return;
   }
   hidePasswordChange();hideEditUser();
   document.getElementById('ckrUsersError').textContent='';
   document.getElementById('ckrCreateUserForm').reset();
   renderUsers();
   usersModal.hidden=false;
   document.getElementById('ckrNewUsername').focus();
 }
 function closeUsers(){hidePasswordChange();hideEditUser();usersModal.hidden=true;}
 manageButton.addEventListener('click',openUsers);if(manageSidebar)manageSidebar.addEventListener('click',openUsers);document.getElementById('ckrCloseUsers').addEventListener('click',closeUsers);usersModal.addEventListener('click',e=>{if(e.target===usersModal)closeUsers();});
 document.getElementById('ckrCreateUserForm').addEventListener('submit',e=>{e.preventDefault();const err=document.getElementById('ckrUsersError');err.textContent='';if(!currentUser||currentUser.role!=='admin'){err.textContent='Somente o ADMIN pode criar usuários.';return;}
   const username=document.getElementById('ckrNewUsername').value.trim(),password=document.getElementById('ckrNewPassword').value,confirmPassword=document.getElementById('ckrNewPasswordConfirm').value;
   if(username.length<3){err.textContent='O usuário precisa ter pelo menos 3 caracteres.';return;}if(password.length<6){err.textContent='A senha precisa ter pelo menos 6 caracteres.';return;}if(password!==confirmPassword){err.textContent='As senhas não coincidem.';return;}
   if(normalized(username)===normalized(admin.username)||users.some(u=>normalized(u.username)===normalized(username))){err.textContent='Esse nome de usuário já está cadastrado.';return;}
   const days=Number(document.getElementById('ckrNewValidity').value)||182.5;
   const role093=document.getElementById('ckrNewRole').value;if((role093==='approver093'&&(duplicate093(password,username)||passOk(DEFAULT_ADMIN.password,password)||passOk(DEFAULT_MASTER.password,password)))||approvers093().some(u=>passOk(u.password,password))){err.textContent='Use uma senha individual não padrão para autorização.';return;}
   const created=Date.now(), expiry=new Date(created+days*24*60*60*1000).toISOString();users.push({username,password:hashPw(password),role:role093==='motorista'?'motorista':role093==='master'||role093==='approver093'?'master':'usuario',paymentApprover093:role093==='approver093',createdAt:new Date(created).toISOString(),expiresAt:expiry});
   try{saveUsers();renderUsers();e.target.reset();toast('Usuário criado. Acesso até '+new Date(expiry).toLocaleDateString('pt-BR')+'.');}catch(ex){users.pop();err.textContent='Não foi possível salvar o usuário neste navegador.';}
 });
 if(!admin||!admin.username||!admin.password){showSetup();}
 else if(sessionStorage.getItem(SESSION_KEY)){try{const sess=JSON.parse(sessionStorage.getItem(SESSION_KEY));let u=null;if(sess.role==='admin'&&normalized(sess.username)===normalized(admin.username))u={username:admin.username,role:'admin'};else{const f=users.find(x=>normalized(x.username)===normalized(sess.username));if(f&&!(f.expiresAt&&Date.now()>=new Date(f.expiresAt).getTime()))u={username:f.username,role:f.role==='master'?'master':f.role==='motorista'?'motorista':'usuario'};}if(u)enter(u);else{sessionStorage.removeItem(SESSION_KEY);showLogin();}}catch(e){showLogin();}}
 else{showLogin();}
 setupForm.addEventListener('submit',e=>{e.preventDefault();setupError.textContent='';const username=document.getElementById('ckrSetupUser').value.trim(),password=document.getElementById('ckrSetupPassword').value,confirmPassword=document.getElementById('ckrSetupConfirm').value;if(username.length<3){setupError.textContent='O usuário deve ter pelo menos 3 caracteres.';return;}if(password.length<6){setupError.textContent='A senha precisa ter pelo menos 6 caracteres.';return;}if(password!==confirmPassword){setupError.textContent='As senhas não são iguais.';return;}try{localStorage.setItem(AUTH_KEY,JSON.stringify({username,password}));admin={username,password};enter({username,role:'admin'});toast('Administrador criado neste navegador.');}catch(err){setupError.textContent='Não foi possível salvar as credenciais neste navegador.';}});
 // ===== Botão "Mostrar/Ocultar" em todos os campos de senha (útil no celular) =====
 document.querySelectorAll('input[type="password"]').forEach(inp=>{
  if(inp.parentElement.classList.contains('pw-wrap'))return;
  const wrap=document.createElement('div'),btn=document.createElement('button');
  wrap.className='pw-wrap';inp.parentNode.insertBefore(wrap,inp);wrap.appendChild(inp);
  btn.type='button';btn.className='pw-toggle';btn.textContent='Mostrar';btn.setAttribute('aria-label','Mostrar senha');btn.setAttribute('aria-pressed','false');
  btn.addEventListener('click',()=>{const show=inp.type==='password';inp.type=show?'text':'password';btn.textContent=show?'Ocultar':'Mostrar';btn.setAttribute('aria-label',show?'Ocultar senha':'Mostrar senha');btn.setAttribute('aria-pressed',show?'true':'false');});
  wrap.appendChild(btn);
 });
 // ===== Captcha: aparece depois de 3 erros de senha seguidos (a contagem fica salva no navegador até acertar o login) =====
 const FAILS_KEY='ckr_web_login_fails_v1', MAX_FAILS=3;
 const captchaBox=document.getElementById('ckrCaptchaBox'), captchaCanvas=document.getElementById('ckrCaptchaCanvas'), captchaInput=document.getElementById('ckrCaptchaInput');
 let captchaCode='';
 const getFails=()=>{try{return Number(localStorage.getItem(FAILS_KEY))||0;}catch(e){return 0;}};
 const setFails=n=>{try{if(n>0)localStorage.setItem(FAILS_KEY,String(n));else localStorage.removeItem(FAILS_KEY);}catch(e){}};
 const rnd=n=>{try{const a=new Uint32Array(1);crypto.getRandomValues(a);return a[0]%n;}catch(e){return Math.floor(Math.random()*n);}};
 function newCaptcha(){
  const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  captchaCode=Array.from({length:5},()=>chars[rnd(chars.length)]).join('');
  const ctx=captchaCanvas.getContext('2d'),w=captchaCanvas.width,h=captchaCanvas.height;
  ctx.clearRect(0,0,w,h);ctx.fillStyle='#f1f5fb';ctx.fillRect(0,0,w,h);
  for(let k=0;k<7;k++){ctx.strokeStyle=`hsla(${rnd(360)},45%,55%,.55)`;ctx.lineWidth=1+rnd(2);ctx.beginPath();ctx.moveTo(rnd(w),rnd(h));ctx.bezierCurveTo(rnd(w),rnd(h),rnd(w),rnd(h),rnd(w),rnd(h));ctx.stroke();}
  for(let k=0;k<45;k++){ctx.fillStyle=`hsla(${rnd(360)},40%,50%,.5)`;ctx.fillRect(rnd(w),rnd(h),2,2);}
  const step=w/(captchaCode.length+1);
  [...captchaCode].forEach((ch,k)=>{ctx.save();ctx.translate(step*(k+1),h/2+(rnd(10)-5));ctx.rotate((rnd(50)-25)*Math.PI/180);ctx.font=`bold ${28+rnd(8)}px Manrope, Arial, sans-serif`;ctx.fillStyle=`hsl(${rnd(360)},55%,30%)`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(ch,0,0);ctx.restore();});
  captchaInput.value='';
 }
 function syncCaptcha(){const need=getFails()>=MAX_FAILS;captchaBox.hidden=!need;captchaInput.required=need;if(need){if(!captchaCode)newCaptcha();}else{captchaCode='';captchaInput.value='';}}
 document.getElementById('ckrCaptchaRefresh').addEventListener('click',()=>{newCaptcha();captchaInput.focus();});
 syncCaptcha();
 loginForm.addEventListener('submit',e=>{
  e.preventDefault();error.textContent='';
  if(getFails()>=MAX_FAILS&&captchaInput.value.trim().toUpperCase()!==captchaCode){error.textContent='Código de verificação incorreto. Tente novamente.';newCaptcha();captchaInput.focus();return;}
  const username=userInput.value.trim(),password=passInput.value,u=getValidUser(username,password);
  if(u&&u.expired){error.textContent='O prazo de uso deste usuário terminou. Solicite ao ADMIN um novo acesso.';passInput.value='';return;}
  if(u){setFails(0);syncCaptcha();passInput.value='';enter(u);}
  else{
   const n=getFails()+1;setFails(n);
   error.textContent=n===MAX_FAILS?'Usuário ou senha incorretos. Digite também o código de verificação para continuar.':'Usuário ou senha incorretos.';
   passInput.value='';if(n>=MAX_FAILS){captchaCode='';}syncCaptcha();passInput.focus();
  }
 });
 function doLogout(){if(fiscalEl16035('fiscalSaleDialog16035').open)fiscalEl16035('fiscalSaleDialog16035').close();fiscalLinkSale16035=null;if(editingSale||saleCart.length)cancelSaleEdit();sessionStorage.removeItem(SESSION_KEY);currentUser=null;updateExpiryStatus();delete document.body.dataset.ckrRole;delete document.body.dataset.ckrUser;closeUsers();showLogin();passInput.value='';}
 // Master e Usuário perdem o acesso assim que o prazo termina, mesmo com o sistema aberto. O ADMIN nunca expira.
 function checkExpiry(){if(!currentUser||currentUser.role==='admin')return;const f=users.find(u=>normalized(u.username)===normalized(currentUser.username));if(!f||(f.expiresAt&&Date.now()>=new Date(f.expiresAt).getTime())){const removed=!f;doLogout();error.textContent=removed?'Este usuário não existe mais. Solicite acesso ao ADMIN.':'O prazo de uso deste usuário terminou. Solicite ao ADMIN um novo acesso.';}}
 setInterval(()=>{checkExpiry();updateExpiryStatus();},60000);
 document.getElementById('ckrLogout').addEventListener('click',doLogout);
})();
setSaleDateToday();
// MC-064 — saída física sem venda ou pagamento.
(()=>{const $=id=>document.getElementById(id),dlg=$('stockExit1581'),f=$('stockExitForm1581');if(!dlg||!f)return;
 function preview(){const p=productById($('stockExitProduct1581').value),qty=Number($('stockExitQty1581').value),reason=$('stockExitReason1581').value;$('stockExitOwnerWrap1581').hidden=reason!=='retirada';$('stockExitOwner1581').required=reason==='retirada';try{const z=stockExitPlan1581(p,qty);$('stockExitPreview1581').textContent=`Estoque: ${p.stock} → ${p.stock-qty} | Livre: ${freeStock(p)} | Custo PEPS: ${money(z.costTotal)} | Caixa: R$ 0,00`;return z;}catch(e){$('stockExitPreview1581').textContent=e.message;return null;}}
 function open(pid=''){if(!hasFullAccess())return;f.reset();$('stockExitProduct1581').innerHTML='<option value="">Selecione...</option>'+data.products.filter(p=>Number(p.stock)>0).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')).map(p=>`<option value="${esc(p.id)}">${esc(p.name)} · ${esc(p.code||'')} · livre ${freeStock(p)}</option>`).join('');$('stockExitProduct1581').value=pid;$('stockExitObserved1581').max=todayISO();$('stockExitObserved1581').value=todayISO();preview();dlg.showModal();}
 $('stockExitOpen1581').addEventListener('click',()=>open());$('listaProdutos').addEventListener('click',e=>{const b=e.target.closest('[data-stock-exit]');if(b)open(b.dataset.stockExit);});f.addEventListener('input',preview);f.addEventListener('change',preview);$('stockExitClose1581').addEventListener('click',()=>dlg.close());
 f.addEventListener('submit',e=>{e.preventDefault();if(!preview())return;const b=$('stockExitSave1581');if(b.disabled)return;const v={pid:$('stockExitProduct1581').value,qty:Number($('stockExitQty1581').value),reason:$('stockExitReason1581').value,note:$('stockExitNote1581').value,owner:$('stockExitOwner1581').value,observed:$('stockExitObserved1581').value};if(!confirm('Confirmar baixa não comercial? Não gera nota fiscal nem movimentação de caixa.'))return;b.disabled=true;try{if(stockExitCommit1581(v)){dlg.close();toast('Saída não comercial registrada. Estoque atualizado.');}}catch(e){toast(e.message,true);}finally{b.disabled=false;}});
 $('listaHistorico').addEventListener('click',e=>{const b=e.target.closest('[data-exit-reverse]');if(!b)return;const why=prompt('Justificativa para estornar a saída:','');if(!why?.trim())return;try{if(stockExitReverse1581(b.dataset.exitReverse,why))toast('Saída estornada; lote restaurado.');}catch(e){toast(e.message,true);}});
})();

window.ckrLoanCoreVersion='159.1.3';
