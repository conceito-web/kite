/* Conceito release 160.6.2.2 — Gestão logística; dados locais, sem lançamento financeiro automático. */
(function (W) {
'use strict';
const KEY='logistica1604', ZONE='America/Fortaleza', ARR=['vehicles','fuel','trips','costs','readings','events'];
const clone=x=>JSON.parse(JSON.stringify(x)), arr=x=>Array.isArray(x)?x:[], fail=m=>{throw Error(m);};
const text=x=>String(x??'').trim();
const moneyFmt=x=>x==null?'A apurar':Number(x).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const numFmt=(x,d=2)=>x==null?'A apurar':Number(x).toLocaleString('pt-BR',{maximumFractionDigits:d});
const cents=x=>Math.round(Number(x)*100), reais=x=>Math.round(x*100)/100;
const fmtLocal=(v=new Date())=>{const p=new Intl.DateTimeFormat('en-CA',{timeZone:ZONE,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(v);const get=k=>p.find(a=>a.type===k)?.value;return get('year')+'-'+get('month')+'-'+get('day')+'T'+get('hour')+':'+get('minute');};
const day=()=>fmtLocal().slice(0,10), localMs=t=>Date.parse(t.length===10?t+'T00:00:00-03:00':t+':00-03:00');
function date(v,label='data'){v=text(v);if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v+'T00:00:00Z'))||new Date(v+'T00:00:00Z').toISOString().slice(0,10)!==v)fail('Informe '+label+' válida.');return v;}
function stamp(v,label='horário',optional=false){v=text(v);if(!v&&optional)return null;if(!/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(v))fail('Informe '+label+' válido.');date(v.slice(0,10));if(v>fmtLocal())fail('O '+label+' não pode estar no futuro.');return v;}
function nonfuture(v){v=date(v);if(v>day())fail('A data não pode estar no futuro.');return v;}
function number(v,label,min=0,max=1e9,integer=false){if(v==null||text(v)==='')fail('Informe '+label+'.');const n=Number(v);if(!Number.isFinite(n)||n<min||n>max||(integer&&!Number.isInteger(n)))fail('Confira '+label+'.');return n;}
const optNum=(v,l,min=0,max=1e9,int=false)=>v==null||text(v)===''?null:number(v,l,min,max,int);
const km=v=>number(v,'a quilometragem',0,99999999,true);
const fuelTypes=['Gasolina','Etanol','Diesel','Flex/outro'];
const ownerships={unknown:'Não informado',company:'Veículo da empresa',personal:'Veículo particular'};
const routeOwnership=v=>v.ownership||'unknown';
const regimes={legacy:'Legado / confirmar',dedicated:'Dedicado à CKR — controle integral',occasional:'Uso pessoal — empresarial eventual'};
const regime=v=>v.operatingMode||'legacy',serviceTypes={collection:'Coleta',oldMattress:'Transporte de colchão antigo',assembly:'Montagem',other:'Outro serviço'};
const isService=z=>!!z.serviceType,isDelivery=z=>!isService(z),allowsStops=t=>['delivery','business'].includes(t.type);
const reimbursable=t=>t.operatingMode==='occasional'?t.vehicleOwnership==='personal'&&['delivery','business'].includes(t.type):t.operatingMode==='dedicated'?false:t.type==='delivery'&&t.vehicleOwnership==='personal';
function stopDistances(t){let last=t.startKm;return t.stops.map(z=>{const distance=z.arrivedKm!=null&&last!=null?z.arrivedKm-last:null;last=z.departedKm??null;return {id:z.id,distance};});}
function rateSnapshot(v){return {vehicleOwnership:routeOwnership(v),operatingMode:regime(v),allowanceRate:routeOwnership(v)==='personal'&&regime(v)!=='dedicated'?v.allowanceRate??null:null};}
function deliveryAllowance(t){return t.status==='closed'&&reimbursable(t)&&t.allowanceRate!=null?reais((t.endKm-t.startKm)*t.allowanceRate):null;}
const allocation=(sale,i)=>sale.allocation==null?Number(sale.items?.[i]?.quantity||0):Number(sale.allocation[i]||0);
const plannedQty=sales=>arr(sales).reduce((n,a)=>n+arr(a.items).reduce((k,x,i)=>k+allocation(a,i),0),0);
const itemSignature=sale=>JSON.stringify(arr(sale.items).map(i=>[String(i.name||''),Number(i.quantity)]));
function remainingSale(s,sale,exclude=''){const rem=arr(sale.items).map(i=>Number(i.quantity));for(const t of s.trips.filter(active))for(const z of t.stops.filter(z=>z.id!==exclude&&z.status!=='failed'))for(const a of z.sales.filter(a=>String(a.id)===String(sale.id))){if(itemSignature(a)!==itemSignature(sale))return null;for(let i=0;i<rem.length;i++)rem[i]-=allocation(a,i);}return rem;}
const types={delivery:'Entrega',business:'Empresarial (outros)',private:'Particular',unknown:'Não classificado'};
const costTypes={maintenance:'Manutenção',tires:'Pneus',insurance:'Seguro',license:'Licenciamento / tributos',depreciation:'Depreciação gerencial',other:'Outros'};
const fresh=()=>({schema:1,vehicles:[],fuel:[],trips:[],costs:[],readings:[],events:[]});
function state(db){const s=db?.settings?.[KEY];if(!s)return fresh();if(s.schema!==1||!ARR.every(k=>Array.isArray(s[k])))fail('Dados logísticos incompatíveis. Preserve o backup e solicite revisão.');return s;}
const active=r=>!r.voided;
const veh=(s,id)=>s.vehicles.find(v=>v.id===id&&active(v))||fail('Veículo não encontrado.');
const between=(x,a,b)=>Math.max(0,Math.min(x.endKm??x.startKm,b)-Math.max(x.startKm,a));
const fsort=(a,b)=>a.odo-b.odo||a.date.localeCompare(b.date)||a.seq-b.seq;
const per=(s,v,key)=>s[key].filter(x=>x.vehicleId===v.id&&active(x));
const lastOdo=(s,v)=>Math.max(v.initialKm,...per(s,v,'fuel').map(f=>f.odo),...per(s,v,'readings').map(f=>f.odo),...per(s,v,'costs').filter(c=>c.odo!=null).map(c=>c.odo),...per(s,v,'trips').flatMap(t=>[t.startKm,t.endKm??t.startKm,...t.stops.flatMap(z=>[z.arrivedKm??t.startKm,z.departedKm??t.startKm])]));
const activeTrip=(s,v)=>per(s,v,'trips').find(t=>t.status==='open');
const vehicleCosts=(s,v)=>per(s,v,'costs');
function checkDay(v,d){if(d<v.initialDate)fail('Registro anterior ao marco inicial do veículo.');}
function validate(s){
 if(s.schema!==1||!ARR.every(k=>Array.isArray(s[k])))fail('Estrutura logística inválida.');
 const ids=new Set(),saleIds=new Map(),expenseIds=new Set();
 for(const k of ['vehicles','fuel','trips','costs','readings'])for(const x of s[k]){if(!x?.id||ids.has(x.id))fail('Identificador logístico duplicado.');ids.add(x.id);}
 for(const v of s.vehicles.filter(active)){
  if(!v.name||!Number.isInteger(v.initialKm)||v.initialKm<0)fail('Cadastro de veículo inválido.');date(v.initialDate);
  for(const k of ['consumptionByFuel','referencePrice'])if(v[k]!=null){if(typeof v[k]!=='object'||Array.isArray(v[k])||Object.entries(v[k]).some(([f,n])=>!['Gasolina','Etanol','Diesel'].includes(f)||!Number.isFinite(n)||n<=0||n>100))fail('Referência de combustível inválida.');}
  if(v.estimateFuel!=null&&!['Gasolina','Etanol','Diesel'].includes(v.estimateFuel))fail('Combustível de referência inválido.');
  if(!Object.hasOwn(regimes,regime(v)))fail('Regime de utilização inválido.');
  if(!Object.hasOwn(ownerships,routeOwnership(v))||(v.allowanceRate!=null&&(!Number.isFinite(v.allowanceRate)||v.allowanceRate<=0||routeOwnership(v)!=='personal')))fail('Política de veículo inválida.');
  const ts=per(s,v,'trips'),fs=per(s,v,'fuel').sort(fsort);
  const points=[{odo:v.initialKm,date:v.initialDate}];
  if(ts.filter(t=>t.status==='open').length>1)fail('Há mais de uma rota aberta no veículo.');
  for(const t of ts){
   if(!Object.hasOwn(types,t.type)||!['open','closed'].includes(t.status)||!Array.isArray(t.stops))fail('Deslocamento inválido.');
   if(t.operatingMode!=null&&!Object.hasOwn(regimes,t.operatingMode))fail('Regime histórico inválido.');
   if(t.vehicleOwnership!=null&&!Object.hasOwn(ownerships,t.vehicleOwnership)||t.allowanceRate!=null&&(!Number.isFinite(t.allowanceRate)||t.allowanceRate<=0||t.vehicleOwnership!=='personal'))fail('Referência de reembolso inválida.');
   date(t.startDate);checkDay(v,t.startDate);if(!Number.isInteger(t.startKm)||t.startKm<v.initialKm)fail('Odômetro inicial inválido.');
   if(t.startAt&&(stamp(t.startAt,'saída')?.slice(0,10)!==t.startDate))fail('Data e horário de saída divergem.');
   points.push({odo:t.startKm,date:t.startDate});
   if(t.status==='closed'){
    date(t.endDate);if(t.endDate<t.startDate||!Number.isInteger(t.endKm)||t.endKm<t.startKm)fail('Encerramento inválido.');
    if(t.endAt&&(stamp(t.endAt,'retorno')?.slice(0,10)!==t.endDate))fail('Data e horário de retorno divergem.');
    if(t.startAt&&t.endAt&&t.endAt<t.startAt)fail('Retorno anterior à saída.');
    points.push({odo:t.endKm,date:t.endDate});
   }
   if(!allowsStops(t)&&t.stops.length)fail('Somente rotas empresariais admitem paradas.');
   const stopIds=new Set();let prevEnd=t.startAt,prevKm=t.startKm;
   for(const stop of t.stops){
    if(!stop.id||stopIds.has(stop.id)||!['pending','arrived','delivered','failed'].includes(stop.status)||!Array.isArray(stop.sales))fail('Parada inválida.');stopIds.add(stop.id);
    if(stop.arrivedAt){stamp(stop.arrivedAt,'chegada');if(stop.arrivedAt.slice(0,10)<t.startDate||(t.endDate&&stop.arrivedAt.slice(0,10)>t.endDate)||(t.startAt&&stop.arrivedAt<t.startAt)||(t.endAt&&stop.arrivedAt>t.endAt)||(prevEnd&&stop.arrivedAt<prevEnd))fail('Chegada fora da sequência da rota.');}
    if(stop.completedAt){stamp(stop.completedAt,'conclusão');if(stop.completedAt.slice(0,10)<t.startDate||(t.endDate&&stop.completedAt.slice(0,10)>t.endDate)||(t.startAt&&stop.completedAt<t.startAt)||(t.endAt&&stop.completedAt>t.endAt)||(stop.arrivedAt&&stop.completedAt<stop.arrivedAt)||(prevEnd&&stop.completedAt<prevEnd))fail('Conclusão fora da sequência da rota.');}
    if(isService(stop)){if(!Object.hasOwn(serviceTypes,stop.serviceType)||stop.sales.length||stop.quantity!==0||!stop.label)fail('Serviço complementar inválido; não pode reservar produtos.');}else if(t.type!=='delivery')fail('Entrega comercial exige rota de entrega.');
    for(const k of ['arrivedKm','departedKm'])if(stop[k]!=null){const n=stop[k];if(!Number.isInteger(n)||n<prevKm||t.endKm!=null&&n>t.endKm)fail('Odômetro da parada fora da sequência ou dos limites da rota.');prevKm=n;}
    if(stop.status==='delivered'&&isDelivery(stop)&&(!Number.isInteger(stop.quantity)||stop.quantity<1))fail('Quantidade entregue inválida.');
    if(t.status==='closed'&&['pending','arrived'].includes(stop.status))fail('Conclua ou marque as paradas como não realizadas antes de encerrar.');
    prevEnd=stop.completedAt||stop.arrivedAt||prevEnd;
    const localSaleIds=new Set();for(const sale of stop.sales){if(!sale.id||localSaleIds.has(String(sale.id))||!Array.isArray(sale.items)||!sale.items.length)fail('Venda vinculada inválida ou duplicada.');localSaleIds.add(String(sale.id));if(sale.allocation!=null&&(!Array.isArray(sale.allocation)||sale.allocation.length!==sale.items.length))fail('Distribuição dos produtos inválida.');
 const sig=itemSignature(sale),used=saleIds.get(String(sale.id))||{sig,qty:sale.items.map(()=>0)};if(stop.status!=='failed'&&used.sig!==sig)fail('Itens da venda divergentes entre paradas. Revise o vínculo.');
 let total=0;for(let i=0;i<sale.items.length;i++){const n=allocation(sale,i),q=Number(sale.items[i].quantity);if(!Number.isInteger(n)||n<0||!Number.isInteger(q)||q<1||n>q)fail('Quantidade vinculada inválida.');total+=n;if(stop.status!=='failed'){used.qty[i]+=n;if(used.qty[i]>q)fail('Produtos da venda já vinculados em outra parada; saldo insuficiente.');}}
 if(!total)fail('Selecione ao menos um produto da venda.');if(stop.status!=='failed')saleIds.set(String(sale.id),used);}
 if(stop.status==='delivered'&&stop.sales.length&&stop.quantity!==plannedQty(stop.sales))fail('Quantidade entregue diverge da quantidade vinculada.');
   }
  }
  for(const f of fs){date(f.date);checkDay(v,f.date);if(!Number.isInteger(f.odo)||f.odo<v.initialKm||!fuelTypes.includes(f.fuel)||!(f.liters>0)||!(f.unitPrice>0)||!(f.paid>0)||typeof f.full!=='boolean')fail('Abastecimento inválido.');points.push({odo:f.odo,date:f.date});}
  for(const c of vehicleCosts(s,v)){if(c.odo!=null){if(!Number.isInteger(c.odo)||c.odo<v.initialKm)fail('Odômetro de manutenção inválido.');points.push({odo:c.odo,date:c.date});}}
  const closingDates=new Set();for(const r of per(s,v,'readings')){date(r.date);checkDay(v,r.date);if(!Number.isInteger(r.odo)||r.odo<v.initialKm)fail('Leitura de odômetro inválida.');if(r.closing){if(closingDates.has(r.date)||new Date(Date.parse(r.date+'T00:00:00Z')+86400000).toISOString().slice(8,10)!=='01')fail('Fechamento deve ser único no último dia do mês.');closingDates.add(r.date);if(points.some(p=>p.date<=r.date&&p.odo>r.odo))fail('Fechamento inferior a leitura anterior.');}points.push({odo:r.odo,date:r.date});}
  // Odômetros com datas incompatíveis não podem ser gravados; no mesmo dia, a quilometragem ordena.
  points.sort((a,b)=>a.date.localeCompare(b.date)||a.odo-b.odo);
  for(let i=1;i<points.length;i++)if(points[i].odo<points[i-1].odo)fail('Odômetro retrocede entre datas. Confira os registros.');
  const closed=ts.filter(t=>t.status==='closed').sort((a,b)=>a.startKm-b.startKm||a.endKm-b.endKm);
  for(let i=1;i<closed.length;i++)if(closed[i].startKm<closed[i-1].endKm)fail('Há deslocamentos com quilometragem sobreposta.');
  const open=ts.find(t=>t.status==='open');
  if(open&&closed.some(t=>t.endKm>open.startKm||t.endDate>open.startDate||(t.endAt&&open.startAt&&t.endAt>open.startAt)))fail('A rota aberta conflita com deslocamento já encerrado.');
  const timed=closed.filter(t=>t.startAt&&t.endAt).sort((a,b)=>a.startAt.localeCompare(b.startAt));
  for(let i=1;i<timed.length;i++)if(timed[i].startAt<timed[i-1].endAt)fail('Há deslocamentos com horários sobrepostos.');
  for(const c of vehicleCosts(s,v)){date(c.date);checkDay(v,c.date);if(!Object.hasOwn(costTypes,c.type)||!(c.amount>0))fail('Custo complementar inválido.');}
 }
 for(const k of ['fuel','trips','costs','readings'])for(const x of s[k].filter(active)){
  veh(s,x.vehicleId);
  if(x.expenseId){if(expenseIds.has(x.expenseId))fail('Uma despesa financeira já está vinculada a outro registro logístico.');expenseIds.add(x.expenseId);}
 }
 return true;
}
function intervals(s,v){
 const fs=per(s,v,'fuel').sort(fsort), cycles=[];let start=null,items=[];
 for(const f of fs){
  if(!start){if(f.full){start=f;items=[];}continue;}
  items.push(f);
  if(f.full){
   const distance=f.odo-start.odo,liters=items.reduce((n,x)=>n+x.liters,0),cost=reais(items.reduce((n,x)=>n+x.paid,0));
   const consistent=distance>0&&items.every(x=>x.fuel===start.fuel);
   cycles.push({start,end:f,items:[...items],distance,liters,cost,valid:consistent,consumption:consistent?distance/liters:null,costKm:consistent?cost/distance:null,reason:consistent?'':distance<=0?'Sem km entre tanques cheios':'Combustíveis diferentes no ciclo'});
   start=f;items=[];
  }
 }
 return cycles;
}
function lastReference(s,v,odo){
 const cycles=intervals(s,v).filter(c=>c.valid&&c.end.odo<=odo);
 const price=per(s,v,'fuel').filter(f=>f.odo<=odo).sort(fsort).at(-1);
 const last=cycles.at(-1);
 if(last&&price&&price.fuel===last.end.fuel)return {eff:last.consumption,price:price.paid/price.liters,source:'Último consumo medido + preço efetivo'};
 const ref=price&&(v.consumptionByFuel?.[price.fuel]??(price.fuel===v.fuel?v.referenceConsumption:null));
 if(ref&&price)return {eff:ref,price:price.paid/price.liters,source:'Consumo de referência ('+price.fuel+') + preço efetivo'};
 // Sem abastecimento anterior, somente referência explícita de combustível + preço gerencial.
 const refFuel=v.estimateFuel,eff=v.consumptionByFuel?.[refFuel]??(refFuel===v.fuel?v.referenceConsumption:null);
 if(!price&&eff&&v.referencePrice?.[refFuel]>0)return {eff,price:v.referencePrice[refFuel],source:'Referência gerencial informada ('+refFuel+'); sem abastecimento registrado'};
 return null;
}
function tripCost(s,v,t){
 if(t.status!=='closed')return null;
 const distance=t.endKm-t.startKm, valid=intervals(s,v).filter(c=>c.valid);
 let measuredKm=0,actual=0,liters=0;
 for(const c of valid){const n=between(t,c.start.odo,c.end.odo);measuredKm+=n;actual+=n*c.costKm;liters+=n/c.consumption;}
 const remaining=distance-measuredKm,ref=lastReference(s,v,t.startKm),est=remaining&&ref?remaining*ref.price/ref.eff:0;
 const missing=remaining&&!ref?remaining:0;
 return {distance,measuredKm,estimatedKm:remaining-missing,missing,actual,estimated:est,total:missing?null:actual+est,litersMeasured:liters,litersEstimated:remaining&&ref?remaining/ref.eff:0,label:missing?'Incompleto':remaining?(measuredKm?'Misto':'Estimado'):'Ciclo medido'};
}
function duration(t){return t.startAt&&t.endAt?Math.round((localMs(t.endAt)-localMs(t.startAt))/60000):null;}
function labor(t){if(t.type!=='delivery'||t.hourlyRate==null||t.workers==null||duration(t)==null)return null;return duration(t)/60*t.hourlyRate*t.workers;}
function gapSummary(s,v){const end=lastOdo(s,v),ts=per(s,v,'trips').filter(t=>t.status==='closed');let cursor=v.initialKm;
 const gaps=[];for(const t of ts.sort((a,b)=>a.startKm-b.startKm||a.endKm-b.endKm)){if(t.startKm>cursor)gaps.push({start:cursor,end:t.startKm});cursor=Math.max(cursor,t.endKm);}
 if(end>cursor)gaps.push({start:cursor,end,open:!!activeTrip(s,v)});
 const total=gaps.reduce((n,x)=>n+x.end-x.start,0);return regime(v)==='occasional'?{end,gaps:[],total:0,outside:total,mode:'occasional'}:{end,gaps,total,outside:0,mode:regime(v)};
}
const totalDistance=ts=>ts.reduce((n,t)=>n+(t.endKm-t.startKm),0);
function monthly(s,v,month){
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))fail('Selecione a competência.');
 const fs=per(s,v,'fuel').filter(f=>f.date.slice(0,7)===month),closed=per(s,v,'trips').filter(t=>t.status==='closed'&&t.endDate.slice(0,7)===month);
 const tripAllocation={business:{actual:0,estimated:0,missing:0,measuredKm:0,estimatedKm:0},private:{actual:0,estimated:0,missing:0,measuredKm:0,estimatedKm:0},unknown:{actual:0,estimated:0,missing:0,measuredKm:0,estimatedKm:0}};
 let emp=0,priv=0,unknown=0,services=0,servicesFailed=0,deliveries=0,products=0,failed=0,routes=0,kmDelivery=0,deliveryFuel=0,deliveryMissing=false,lab=0,labKnown=0,time=0,timed=0,estTime=0,actual=0,est=0,missing=0,measuredKm=0,estimatedKm=0,cross=0;
 for(const t of closed){
  const c=tripCost(s,v,t),bucket=tripAllocation[t.type==='private'?'private':t.type==='unknown'?'unknown':'business'];bucket.actual+=c.actual;bucket.estimated+=c.estimated;bucket.missing+=c.missing;bucket.measuredKm+=c.measuredKm;bucket.estimatedKm+=c.estimatedKm;actual+=c.actual;est+=c.estimated;missing+=c.missing;measuredKm+=c.measuredKm;estimatedKm+=c.estimatedKm;
  if(t.type==='private')priv+=c.distance;else if(t.type==='unknown')unknown+=c.distance;else emp+=c.distance;
  if(t.startDate.slice(0,7)!==month)cross++;services+=t.stops.filter(z=>isService(z)&&z.status==='delivered').length;servicesFailed+=t.stops.filter(z=>isService(z)&&z.status==='failed').length;
  if(t.type==='delivery'){
   routes++;const done=t.stops.filter(x=>x.status==='delivered'&&isDelivery(x));deliveries+=done.length;products+=done.reduce((n,a)=>n+a.quantity,0);failed+=t.stops.filter(x=>x.status==='failed'&&isDelivery(x)).length;kmDelivery+=c.distance;
   if(c.total==null||t.stops.some(isService))deliveryMissing=true;else deliveryFuel+=c.total;
   const l=labor(t);if(l!=null){lab+=l;labKnown++;}
   const d=duration(t);if(d!=null){time+=d;timed++;if(t.endEstimated||t.startEstimated)estTime++;}
  }
 }
 const cycles=intervals(s,v).filter(c=>c.end.date.slice(0,7)===month), valid=cycles.filter(c=>c.valid),cycleKm=valid.reduce((n,c)=>n+c.distance,0),cycleLiters=valid.reduce((n,c)=>n+c.liters,0),cycleCost=valid.reduce((n,c)=>n+c.cost,0);
 const costs=vehicleCosts(s,v).filter(c=>c.date.slice(0,7)===month),extras=costs.reduce((n,c)=>n+c.amount,0);
 // Rateio de combustível: o custo por km de cada ciclo é distribuído entre os km observados naquele ciclo, inclusive lacunas.
 const monthlyCycles=valid.map(c=>{const parts={business:0,private:0,unknown:0,gap:0};for(const t of per(s,v,'trips').filter(t=>t.status==='closed')){const n=between(t,c.start.odo,c.end.odo);parts[t.type==='private'?'private':t.type==='unknown'?'unknown':'business']+=n;}parts.gap=Math.max(0,c.distance-parts.business-parts.private-parts.unknown);const result={...c,parts,allocation:{}};const keys=Object.keys(parts),shares=keys.map(k=>({k,exact:cents(c.cost)*parts[k]/c.distance})),base=shares.map(x=>({...x,n:Math.floor(x.exact)}));let rem=cents(c.cost)-base.reduce((n,x)=>n+x.n,0);base.sort((a,b)=>(b.exact-b.n)-(a.exact-a.n));for(let i=0;i<rem;i++)base[i%base.length].n++;for(const x of base)result.allocation[x.k]=x.n/100;return result;});
 const monthStart=month+'-01', monthEnd=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),0)).toISOString().slice(0,10), readings=per(s,v,'readings'),closing=readings.filter(r=>r.date===monthEnd&&r.closing).sort((a,b)=>b.odo-a.odo)[0],prevEnd=new Date(Date.parse(monthStart+'T00:00:00Z')-86400000).toISOString().slice(0,10),opening=v.initialDate.slice(0,7)===month?v.initialKm:readings.filter(r=>r.date===prevEnd&&r.closing).sort((a,b)=>b.odo-a.odo)[0]?.odo??null;
 const personalDeliveries=closed.filter(reimbursable),allowanceKnown=personalDeliveries.filter(t=>deliveryAllowance(t)!=null),allowanceKm=allowanceKnown.reduce((n,t)=>n+t.endKm-t.startKm,0),allowanceMissingKm=personalDeliveries.filter(t=>deliveryAllowance(t)==null).reduce((n,t)=>n+t.endKm-t.startKm,0),allowanceTotal=reais(allowanceKnown.reduce((n,t)=>n+deliveryAllowance(t),0)),ownershipUnknownKm=closed.filter(t=>t.type==='delivery'&&(!t.vehicleOwnership||t.vehicleOwnership==='unknown')).reduce((n,t)=>n+t.endKm-t.startKm,0);
 const spanning=per(s,v,'trips').some(t=>t.startDate<=monthEnd&&t.endDate&&t.endDate>monthEnd); const monthGap=regime(v)!=='occasional'&&closing&&opening!=null&&!cross&&!spanning?closing.odo-opening-totalDistance(closed):null;
 return {month,fs,closed,services,servicesFailed,allowanceKm,allowanceMissingKm,allowanceTotal,ownershipUnknownKm,tripAllocation,readings:readings.filter(r=>r.date.slice(0,7)===month),opening,closing,monthGap,emp,priv,unknown,deliveries,products,failed,routes,kmDelivery,deliveryFuel:deliveryMissing?null:deliveryFuel,lab,labKnown,time,timed,estTime,actual,est,missing,measuredKm,estimatedKm,cross,cycles,monthlyCycles,cycleKm,cycleLiters,cycleCost,extras,costs,paid:fs.reduce((n,f)=>n+f.paid,0),liters:fs.reduce((n,f)=>n+f.liters,0)};
}
function seed(s,newId){
 if(s.events.some(x=>x.kind==='Importação dos registros de 29/12/2026')||s.vehicles.some(v=>v.source==='chat-2026-12-29')||s.vehicles.some(v=>active(v)&&/hilux/i.test(v.name)))fail('A Hilux ou a importação já existe. Confira o histórico; não duplique o veículo.');
 const vehicleId=newId(),v={id:vehicleId,code:'VEI-001',name:'Toyota Hilux',plate:'',modelYear:'',owner:'',ownership:'unknown',allowanceRate:null,fuel:'Gasolina',initialDate:'2026-12-29',initialKm:120537,referenceConsumption:6,source:'chat-2026-12-29'};
 if(s.vehicles.some(x=>x.code===v.code))v.code='VEI-'+String(s.vehicles.length+1).padStart(3,'0');
 s.vehicles.push(v);
 s.fuel.push({id:newId(),vehicleId,seq:1,date:'2026-12-29',odo:120537,fuel:'Gasolina',unitPrice:6.67,liters:54.45,paid:363.2,full:true,note:'Marco inicial, deslocamentos anteriores excluídos. Diferença de arredondamento: R$ 0,02.',expenseId:null,source:'ABA-0001'});
 s.trips.push({id:newId(),vehicleId,type:'delivery',status:'closed',purpose:'Entrega de uma base, um colchão e dois travesseiros',origin:'Posto de combustível',destination:'Loja CKR',startDate:'2026-12-29',endDate:'2026-12-29',startKm:120537,endKm:120549,startAt:'2026-12-29T14:05',endAt:'2026-12-29T14:56',endEstimated:true,workers:null,hourlyRate:null,note:'Horário de retorno informado no chat (aproximado). Horário efetivo da entrega não informado.',stops:[{id:newId(),label:'Cliente não informado',address:'',sales:[],status:'delivered',quantity:4,arrivedAt:null,completedAt:null,recipient:'',note:'Uma base Somier Pop 23×188×138, um Springpocket 30×188×138 e dois travesseiros Flocos em um endereço; informação corrigida pelo usuário.'}],source:'EMP-0001'});
 return vehicleId;
}
// O núcleo é exposto para testes determinísticos e manutenção; alterações de dados passam por commit.
const API={KEY,fresh,state,validate,intervals,lastOdo,tripCost,gapSummary,monthly,seed,duration,labor,fmtLocal,remainingSale,plannedQty,stopDistances,regime,reimbursable,deliveryAllowance};
if(typeof module!=='undefined'&&module.exports){module.exports=API;return;}
W.ckrLogistica1604=API;
const $=x=>document.getElementById(x), E=x=>String(x??'').replace(/[&<>"']/g,a=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[a]));
const manager=()=>typeof hasFullAccess==='function'&&hasFullAccess()&&!!currentUserName();
const can=()=>manager()||(document.body.dataset.ckrRole==='motorista'&&!!currentUserName());
const get=()=>state(data);
let selected='',tab='overview',refMonth=day().slice(0,7),editing=null,showAll=false,stale=false;
W.addEventListener('storage',e=>{if(e.key===STORAGE_KEY||e.key===null)stale=true;});
const newId=()=>id(), findTrip=(s,id)=>s.trips.find(t=>t.id===id&&active(t))||fail('Rota não localizada.');
function commit(kind,fn,reason=''){
 if(!can()||(!manager()&&!DRIVER_KINDS.has(kind))||W.ckrSaveLocked||W.ckrStorageCorrompido)fail('Gravação indisponível.');
 const previous=clone(data), old=clone(get());
 try{
  if(stale)fail('Outra aba alterou a base. Recarregue antes de gravar.');
  const s=clone(old),result=fn(s);validate(s);
  s.events.push({id:newId(),kind,reason:text(reason),at:new Date().toISOString(),by:currentUserName(),record:clone(result??null)});
  data.settings ||= {};data.settings[KEY]=s;
  if(!saveData())fail('Alteração não gravada. Recarregue e confira o histórico.');
  return result;
 }catch(e){if(!W.ckrSaveLocked)data=previous;throw e;}
}
const F=(name,label,type='text',value='',attrs='')=>'<label class="field log-field">'+E(label)+'<input name="'+E(name)+'" type="'+type+'" value="'+E(value??'')+'" '+attrs+'></label>';
const S=(name,label,options,value='',attrs='')=>'<label class="field log-field">'+E(label)+'<select name="'+E(name)+'" '+attrs+'>'+options.map(([id,label])=>'<option value="'+E(id)+'" '+(String(id)===String(value)?'selected':'')+'>'+E(label)+'</option>').join('')+'</select></label>';
const A=(name,label,v='',attrs='')=>'<label class="field log-field">'+E(label)+'<textarea name="'+E(name)+'" rows="2" '+attrs+'>'+E(v??'')+'</textarea></label>';
const B=(title,action,attrs='',primary=false)=>'<button type="button" class="button '+(primary?'button-primary':'button-light')+'" data-log="'+E(action)+'" '+attrs+'>'+E(title)+'</button>';
const submit=t=>'<button type="submit" class="button button-primary">'+E(t)+'</button>';
const kpi=(label,val,sub='')=>'<div class="log-kpi"><small>'+E(label)+'</small><strong>'+E(val)+'</strong>'+(sub?'<span>'+E(sub)+'</span>':'')+'</div>';
const card=(title,body,subtitle='')=>'<section class="surface log-card"><div class="log-card-head"><h2>'+E(title)+'</h2>'+(subtitle?'<p>'+E(subtitle)+'</p>':'')+'</div>'+body+'</section>';
const pill=(v,cls='')=>'<span class="log-pill '+cls+'">'+E(v)+'</span>';
const dt=v=>v?v.replace('T',' · ').replace(/^(\d{4})-(\d{2})-(\d{2})/,'$3/$2/$1'):'Não informado';
const dstr=v=>v?dt(v):'—';
const kmfmt=v=>numFmt(v,0)+' km';
const asForm=f=>Object.fromEntries(new FormData(f));
const row=(label,value)=>'<div class="log-line"><span>'+E(label)+'</span><b>'+E(value)+'</b></div>';
const recordDate=(date,at)=>at?date+'T'+at:null;
const hour=v=>v?.slice(11,16)||'';
const validExpense=x=>x&&!x.canceled&&!x.cancelled&&!x.archived&&!x.forecast&&!['cancelado','cancelada','arquivado','arquivada'].includes(String(x.status||'').toLowerCase());
const paidExpense=x=>validExpense(x)&&['pago','paga','quitado','quitada'].includes(String(x.status||'').toLowerCase())||validExpense(x)&&!!(x.paidDate||x.paidAt||x.paid===true);
function expenseOptions(s,existing,amount){
 const used=new Set([...s.fuel,...s.costs].filter(active).filter(x=>x.id!==existing?.id).map(x=>x.expenseId).filter(Boolean));
 const paid=arr(data.expenses).filter(x=>paidExpense(x)&&x.id&&!used.has(String(x.id)));
 const selected=existing?.expenseId||'';
 const options=[['','Sem vínculo financeiro — não cria despesa'],...paid.sort((a,b)=>String(b.paidDate||b.date||b.dueDate||'').localeCompare(String(a.paidDate||a.date||a.dueDate||''))).map(x=>[String(x.id),[x.description||x.category||'Despesa',moneyFmt(x.amount),String(x.paidDate||x.date||x.dueDate||'').slice(0,10)].filter(Boolean).join(' · ')])];
 if(selected&&!options.some(x=>x[0]===selected))options.push([selected,'Vínculo anterior indisponível — revisar']);
 return S('expenseId','Vincular despesa já paga (opcional)',options,selected);
}
function checkExpense(s,record,expenseId){
 if(!expenseId)return null;
 const x=arr(data.expenses).find(e=>String(e.id)===String(expenseId));
 if(!paidExpense(x))fail('Escolha uma despesa existente, efetivamente paga e não cancelada.');
 const amount=record.paid??record.amount;
 if(cents(x.amount)!==cents(amount))fail('O valor pago na despesa deve coincidir com o registro logístico. Nenhuma despesa foi alterada.');
 if([...s.fuel,...s.costs].some(e=>active(e)&&e.id!==record.id&&String(e.expenseId)===String(expenseId)))fail('Despesa já vinculada a outro registro.');
 return String(expenseId);
}
function linkStatus(x){if(!x.expenseId)return 'Sem vínculo financeiro';const e=arr(data.expenses).find(q=>String(q.id)===x.expenseId);return paidExpense(e)&&cents(e.amount)===cents(x.paid??x.amount)?'Vinculado à despesa paga':'Vínculo financeiro divergente — revisar';}
function optsVehicles(s){return s.vehicles.filter(active).map(v=>[v.id,v.code+' · '+v.name]);}
function current(){const s=get(),v=s.vehicles.find(x=>active(x)&&x.id===selected)||s.vehicles.find(active);if(v)selected=v.id;return {s,v};}
function reasonFor(old){if(!old)return '';const r=prompt('Justifique a retificação. O registro anterior permanecerá no histórico:');if(!text(r))fail('Retificação cancelada: informe a justificativa.');return text(r);}
function dlg(title,body,kind,item=null){
 editing={kind,item};$('log1604DialogTitle').textContent=title;
 const f=$('log1604DialogForm');f.innerHTML=body+'<p id="logError1605" class="log-warn" role="alert" hidden></p><div class="log-actions">'+B('Cancelar','close')+submit(kind==='end'||kind==='stop'&&item?.finish?'Confirmar':item&&!item.new&&kind!=='stop'?'Salvar retificação':'Confirmar registro')+'</div>';
 $('log1604Dialog').showModal();
}
function vehicleForm(v=null){
 const next='VEI-'+String(get().vehicles.length+1).padStart(3,'0');
 dlg(v?'Retificar veículo':'Cadastrar veículo','<div class="log-form-grid">'+F('name','Identificação / modelo','text',v?.name,'required maxlength="100"')+F('plate','Placa (opcional)','text',v?.plate,'maxlength="12"')+F('modelYear','Ano / versão (opcional)','text',v?.modelYear,'maxlength="40"')+F('owner','Proprietário (opcional)','text',v?.owner,'maxlength="100"')+S('ownership','Propriedade formal',Object.entries(ownerships),v?.ownership||'unknown')+S('operatingMode','Destinação operacional',Object.entries(regimes),regime(v||{}))+F('allowanceRate','Taxa de reembolso (R$/km, uso eventual; opcional)','number',v?.allowanceRate,'min="0.0001" max="100" step="0.0001"')+S('fuel','Combustível',fuelTypes.map(t=>[t,t]),v?.fuel||'Gasolina')+F('initialDate','Data do marco inicial','date',v?.initialDate||day(),'required max="'+day()+'"')+F('initialKm','Odômetro inicial','number',v?.initialKm,'required min="0" step="1"')+F('referenceConsumption','Consumo legado (km/L; opcional, veículo não flex)','number',v?.referenceConsumption,'min="0.1" max="100" step="0.01"')+F('gasEff','Gasolina (km/L)','number',v?.consumptionByFuel?.Gasolina,'min="0.1" max="100" step="0.01"')+F('ethEff','Etanol (km/L)','number',v?.consumptionByFuel?.Etanol,'min="0.1" max="100" step="0.01"')+F('dieselEff','Diesel (km/L)','number',v?.consumptionByFuel?.Diesel,'min="0.1" max="100" step="0.01"')+S('estimateFuel','Combustível de referência (sem abastecimento)',[['','Não informado'],['Gasolina','Gasolina'],['Etanol','Etanol'],['Diesel','Diesel']],v?.estimateFuel||'')+F('gasPrice','Preço de referência gasolina (R$/L)','number',v?.referencePrice?.Gasolina,'min="0.01" max="100" step="0.01"')+F('ethPrice','Preço de referência etanol (R$/L)','number',v?.referencePrice?.Etanol,'min="0.01" max="100" step="0.01"')+F('dieselPrice','Preço de referência diesel (R$/L)','number',v?.referencePrice?.Diesel,'min="0.01" max="100" step="0.01"')+'</div><p class="log-note">O marco inicial delimita o controle; deslocamentos anteriores não entram na apuração. O proprietário pode ser informado posteriormente. Dedicado: controle integral e rateio. Eventual: apenas rotas empresariais; taxa/km copiada para novas rotas. Histórico não é alterado; retifique a rota se necessário. Nenhum pagamento é gerado. Inclua combustível e desgaste na taxa se essa for a política adotada; não some o combustível novamente.</p>', 'vehicle',v);
}
function fuelForm(v,f=null){
 const s=get();
 dlg(f?'Retificar abastecimento':'Novo abastecimento','<div class="log-form-grid">'+F('date','Data','date',f?.date||day(),'required max="'+day()+'"')+F('odo','Odômetro','number',f?.odo??lastOdo(s,v),'required min="'+v.initialKm+'" step="1"')+S('fuel','Combustível',fuelTypes.map(t=>[t,t]),f?.fuel||v.fuel)+S('full','Tipo',[['true','Tanque cheio'],['false','Parcial']],String(f?.full??true))+F('unitPrice','Preço por litro (R$)','number',f?.unitPrice,'required min="0.001" step="0.001"')+F('liters','Litros abastecidos','number',f?.liters,'required min="0.001" step="0.001"')+F('paid','Valor efetivamente pago (R$)','number',f?.paid,'required min="0.01" step="0.01"')+expenseOptions(s,f)+'</div><div id="logFuelDiff" class="log-note">Informe o valor do comprovante; o cálculo de litros × preço é apenas conferência.</div>'+A('note','Observação / comprovante',f?.note,'maxlength="500"')+'<p class="log-note">O primeiro tanque cheio estabelece referência e não é consumo de deslocamentos anteriores. Um abastecimento posterior pode fechar o ciclo.</p>','fuel',f);
}
function tripForm(v,t=null,retro=false){
 const s=get(),isClosed=t?.status==='closed'||retro;
 dlg(t?'Retificar deslocamento':retro?'Registrar deslocamento histórico':'Iniciar deslocamento','<div class="log-form-grid">'+S('type','Classificação',Object.entries(types).filter(([k])=>t||regime(v)!=='occasional'||['business','delivery'].includes(k)),t?.type||'delivery')+F('purpose','Finalidade','text',t?.purpose,'required maxlength="150"')+F('origin','Origem (opcional)','text',t?.origin||(!retro&&!t?'Loja CKR':''),'maxlength="150"')+F('startDate','Data da saída','date',t?.startDate||day(),'required max="'+day()+'"')+F('startTime','Horário de saída','time',t?hour(t.startAt):retro?'':fmtLocal().slice(11),'')+F('startKm','Odômetro inicial','number',t?.startKm??lastOdo(s,v),'required min="'+v.initialKm+'" step="1"')+
 (isClosed?F('destination','Destino final (opcional)','text',t?.destination||'','maxlength="150"')+F('endDate','Data do encerramento','date',t?.endDate||day(),'required max="'+day()+'"')+F('endTime','Horário de encerramento','time',hour(t?.endAt))+F('endKm','Odômetro final','number',t?.endKm??lastOdo(s,v),'required min="'+v.initialKm+'" step="1"')+S('endEstimated','Horário de retorno',[['false','Informado / efetivo'],['true','Aproximado']],String(t?.endEstimated??false)):'')+
 (retro||t?S('tripOwnership','Propriedade na data da rota',Object.entries(ownerships),t?.vehicleOwnership||routeOwnership(v))+S('tripMode','Destinação operacional na data da rota',Object.entries(regimes),t?.operatingMode|| (t?'legacy':regime(v)))+F('tripRate','Taxa/km acordada na data (R$; opcional)','number',t?.allowanceRate,'min="0.0001" max="100" step="0.0001"'):'')+F('workers','Pessoas na rota (opcional)','number',t?.workers,'min="1" max="50" step="1"')+F('hourlyRate','Custo por pessoa/hora (R$, opcional)','number',t?.hourlyRate,'min="0" step="0.01"')+
 '</div>'+A('note','Observações',t?.note,'maxlength="700"')+(retro&&!t?'<p class="log-note">Se foi uma entrega, adicione a(s) parada(s) e os horários depois de salvar pelo histórico. Dados ausentes permanecem em branco.</p>':'')+'<p class="log-note">O sistema detecta lacunas e sobreposição. Horários vazios não serão presumidos.</p>','trip',t||{new:true,retro});
}
function endForm(t){
 dlg('Encerrar deslocamento','<div class="log-form-grid">'+F('endDate','Data de retorno','date',day(),'required max="'+day()+'"')+F('endTime','Horário de retorno','time',fmtLocal().slice(11))+F('endKm','Odômetro final','number','','required min="'+t.startKm+'" step="1"')+F('destination','Destino final','text',t.type==='delivery'?'Loja CKR':'','maxlength="150"')+S('endEstimated','Qualidade do horário',[['false','Efetivo'],['true','Aproximado']],'false')+'</div>'+A('note','Ocorrências / observações',t.note,'maxlength="700"'),'end',t);
}
function salesSnapshot(s){try{return getSales().filter(x=>!x.canceled&&!x.movements.some(m=>m.canceled)).map(x=>{
 const c=fiscalCustomer16035(x),addr=c?formatCustomerDelivery(c).replace(/^Endereço (alternativo|cadastral): /,''):'',phones=c?[c.phone,...arr(c.additionalPhones)].filter(Boolean).join(' / '):'';
 return {id:String(x.id),date:String(x.date||'').slice(0,10),client:x.client||c?.name||'Cliente não informado',address:addr==='não informado'?'':addr,phones,items:x.items.map(i=>({name:i.name,quantity:i.quantity})),total:x.total};
 });}catch(e){console.warn('Consulta de vendas na logística:',e);return [];}}
function takenSales(s,stopId){return new Set(s.trips.filter(active).flatMap(t=>t.stops.filter(x=>x.id!==stopId&&x.status!=='failed').flatMap(x=>x.sales.map(a=>String(a.id)))));}
function serviceForm(t,stop=null,finish=false){const sales=salesSnapshot(get()),opts=[['','Sem vínculo a venda'],...sales.map(a=>[a.id,a.client+' · '+a.date])];if(stop?.serviceSaleId&&!opts.some(a=>a[0]===stop.serviceSaleId))opts.push([stop.serviceSaleId,'Venda histórica '+stop.serviceSaleId]);dlg(finish?'Concluir serviço':stop?'Retificar serviço':'Adicionar serviço complementar','<div class="log-form-grid">'+S('serviceType','Serviço',Object.entries(serviceTypes),stop?.serviceType||'collection')+F('label','Identificação / cliente','text',stop?.label,'required maxlength="120"')+F('address','Endereço específico','text',stop?.address,'maxlength="400"')+S('serviceSaleId','Venda de referência (opcional)',opts,stop?.serviceSaleId||'')+S('serviceRouteId','Rota original (opcional)',[['','Esta rota'],...get().trips.filter(x=>active(x)&&x.id!==t.id).map(x=>[x.id,x.startDate+' · '+x.purpose]),...(stop?.serviceRouteId&&!get().trips.some(x=>x.id===stop.serviceRouteId&&active(x))?[[stop.serviceRouteId,'Rota histórica']]:[])],stop?.serviceRouteId||'')+S('status','Situação',t.status==='closed'?[['delivered','Concluído'],['failed','Não realizado']]:[['pending','Planejado'],['arrived','No cliente'],['delivered','Concluído'],['failed','Não realizado']],finish?'delivered':stop?.status||(t.status==='closed'?'delivered':'pending'))+F('arrivedAt','Chegada (opcional)','datetime-local',stop?.arrivedAt)+F('completedAt','Conclusão (opcional)','datetime-local',finish?fmtLocal():stop?.completedAt)+F('arrivedKm','Odômetro na chegada (opcional)','number',stop?.arrivedKm,'min="'+t.startKm+'" step="1"')+F('departedKm','Odômetro na saída (opcional)','number',stop?.departedKm,'min="'+t.startKm+'" step="1"')+'</div>'+A('note','Descrição / observação',stop?.note,'maxlength="700"')+'<p class="log-note">Serviço vinculado à rota. A venda é apenas referência: não baixa estoque, não gera receita nem conta como entrega comercial.</p>','service',{tripId:t.id,stop,finish});}
function stopForm(t,stop=null,preSale=null,finish=false){if(stop&&isService(stop))return serviceForm(t,stop,finish);
 const s=get(),oldIds=new Set(arr(stop?.sales).map(x=>x.id));
 const options=salesSnapshot(s).filter(x=>oldIds.has(x.id)||remainingSale(s,x,stop?.id)?.some(n=>n>0));
 const list=[...arr(stop?.sales).filter(x=>!options.some(y=>y.id===x.id)),...options];
 const pre=preSale?options.find(x=>x.id===preSale):null;
 const all=list.map(sale=>{const old=arr(stop?.sales).find(x=>x.id===sale.id),rem=remainingSale(s,sale,stop?.id),selected=!!old||pre?.id===sale.id;return '<div class="log-sale-option" data-sale-text="'+E([sale.client,sale.date,sale.address,sale.id,...arr(sale.items).map(x=>x.name)].join(' ').toLowerCase())+'"><label class="field"><span><input type="checkbox" name="saleIds" value="'+E(sale.id)+'" '+(selected?'checked':'')+'> '+E(sale.client)+' · '+E(sale.date)+'</span><small>'+E(sale.address||'Endereço não informado')+'</small></label><div data-log-alloc="'+E(sale.id)+'" '+(selected?'':'hidden')+'>'+(!rem?'<p class="log-warn">Itens divergentes de outro vínculo. Revise a venda antes de distribuir.</p>':sale.items.map((x,i)=>F('alloc_'+sale.id+'_'+i,x.name+' (saldo '+rem[i]+')','number',old?allocation(old,i):Math.max(0,rem[i]),'min="0" max="'+Math.max(0,rem[i])+'" step="1"')).join(''))+'</div></div>';}).join('');
 const closed=t.status==='closed';
 dlg(finish?'Concluir parada':stop?'Retificar parada':'Adicionar parada','<div class="log-form-grid">'+F('label','Cliente / identificação da parada','text',stop?.label||pre?.client,'maxlength="120"')+F('address','Endereço de entrega (opcional)','text',stop?.address||pre?.address,'maxlength="400"')+
 S('status','Situação',closed?[['delivered','Entregue'],['failed','Não realizada']]:[['pending','Planejada'],['arrived','No cliente'],['delivered','Entregue'],['failed','Não realizada']],finish?'delivered':stop?.status||(closed?'delivered':'pending'))+
 F('quantity','Produtos efetivamente entregues','number',stop?.quantity??'','min="0" step="1"')+F('arrivedAt','Chegada ao cliente (opcional)','datetime-local',stop?.arrivedAt)+F('completedAt','Conclusão (opcional)','datetime-local',finish?fmtLocal():stop?.completedAt)+F('recipient','Recebido por (opcional)','text',stop?.recipient,'maxlength="100"')+F('arrivedKm','Odômetro na chegada (opcional)','number',stop?.arrivedKm,'min="'+t.startKm+'" step="1"')+F('departedKm','Odômetro na saída (opcional)','number',stop?.departedKm,'min="'+t.startKm+'" step="1"')+'</div>'+A('note','Ocorrência / referência do comprovante',stop?.note,'maxlength="700"')+'<details class="log-details" '+(pre||oldIds.size?'open':'')+'><summary>Vincular venda(s) registrada(s) no PDV</summary><p class="log-note">Selecione a venda e informe a quantidade de cada item destinada a esta parada. A soma deve igualar os produtos entregues. O restante fica disponível para outra parada.</p><input id="logSaleSearch" type="search" placeholder="Buscar cliente, produto, data ou endereço" aria-label="Buscar venda"><div class="log-sales-list">'+(all||'<p>Nenhuma venda disponível.</p>')+'</div></details><p class="log-note">Uma parada entregue conta como uma entrega, independentemente da quantidade de vendas ou produtos.</p>','stop',{tripId:t.id,stop,all,finish});
}
function costForm(v,c=null){
 const s=get();dlg(c?'Retificar custo complementar':'Registrar custo complementar','<div class="log-form-grid">'+S('type','Natureza do custo',Object.entries(costTypes),c?.type||'maintenance')+F('date','Data / competência','date',c?.date||day(),'required max="'+day()+'"')+F('description','Descrição','text',c?.description,'required maxlength="150"')+F('amount','Valor (R$)','number',c?.amount,'required min="0.01" step="0.01"')+F('odo','Odômetro na manutenção (opcional)','number',c?.odo,'min="'+v.initialKm+'" step="1"')+F('nextKm','Próxima revisão no odômetro (opcional)','number',c?.nextKm,'min="'+v.initialKm+'" step="1"')+F('nextDate','Próxima revisão em (opcional)','date',c?.nextDate)+expenseOptions(s,c)+'</div>'+A('note','Observação / comprovante',c?.note,'maxlength="500"')+'<p class="log-note">Custos complementares são controles gerenciais. A depreciação não representa desembolso. Não são lançados no caixa ou na DRE.</p>','cost',c);
}
function readingForm(v,r=null){
 dlg(r?'Retificar leitura':'Conferir odômetro','<div class="log-form-grid">'+F('date','Data da leitura','date',r?.date||day(),'required max="'+day()+'"')+F('odo','Odômetro observado','number',r?.odo??lastOdo(get(),v),'required min="'+v.initialKm+'" step="1"')+S('closing','Natureza',[['false','Conferência avulsa'],['true','Fechamento de fim de mês']],String(r?.closing??false))+'</div>'+A('note','Observação',r?.note,'maxlength="500"')+'<p class="log-note">Registre a leitura real ao final do expediente do último dia do mês. Isso permite conciliar a quilometragem mensal sem presumir deslocamentos.</p>','reading',r);
}
function registerForm(f){
 const val=asForm(f),{s,v}=current(),ed=editing;if(!ed)fail('Formulário inválido.');
 if(ed.kind.startsWith('driver'))return registerDriverForm(f,ed);
 if(!manager())fail('Acesso restrito à operação logística.');
 const old=ed.item?.new?null:ed.item;
 let reason='';
 if(ed.kind==='vehicle'||ed.kind==='fuel'||ed.kind==='cost'||ed.kind==='trip'||ed.kind==='reading')reason=reasonFor(old);
 if(['stop','service'].includes(ed.kind)){const t=findTrip(s,ed.item.tripId);if((ed.item.stop&&!ed.item.finish)||t.status==='closed')reason=reasonFor(true);}
 let result;
 switch(ed.kind){
 case 'vehicle':{
  const n={...(old||{}),id:old?.id||newId(),code:old?.code||'VEI-'+String(s.vehicles.length+1).padStart(3,'0'),name:text(val.name),plate:text(val.plate).toUpperCase(),modelYear:text(val.modelYear),owner:text(val.owner),ownership:val.ownership||'unknown',operatingMode:val.operatingMode||'legacy',allowanceRate:optNum(val.allowanceRate,'taxa de reembolso',0.0001,100),fuel:val.fuel,initialDate:nonfuture(val.initialDate),initialKm:km(val.initialKm),referenceConsumption:optNum(val.referenceConsumption,'consumo',0.1,100)};
  n.consumptionByFuel={};n.referencePrice={};for(const [k,f] of [['Gasolina','gas'],['Etanol','eth'],['Diesel','diesel']]){const a=optNum(val[f+'Eff'],'consumo '+k,0.1,100),b=optNum(val[f+'Price'],'preço '+k,0.01,100);if(a!=null)n.consumptionByFuel[k]=a;if(b!=null)n.referencePrice[k]=b;}n.estimateFuel=val.estimateFuel||null;
 if(!n.name)fail('Informe a identificação do veículo.');
  if(n.operatingMode==='dedicated')n.allowanceRate=null; if(n.allowanceRate!=null&&n.ownership!=='personal')fail('Taxa de reembolso somente para veículo particular.');
  if(n.plate&&s.vehicles.some(x=>active(x)&&x.id!==n.id&&text(x.plate).toUpperCase()===n.plate))fail('Placa já cadastrada.');
  if(old&&(per(s,old,'fuel').length||per(s,old,'trips').length)&&(n.initialKm!==old.initialKm||n.initialDate!==old.initialDate))fail('O marco inicial fica protegido após o primeiro registro. Solicite revisão da base.');
  result=commit(old?'Retificação de veículo':'Cadastro de veículo',x=>{if(old)x.vehicles[x.vehicles.findIndex(y=>y.id===n.id)]=n;else x.vehicles.push(n);return {before:old,after:n};},reason);selected=n.id;break;
 }
 case 'fuel':{
  const n={...(old||{}),id:old?.id||newId(),vehicleId:v.id,seq:old?.seq??Math.max(0,...s.fuel.map(x=>x.seq||0))+1,date:nonfuture(val.date),odo:km(val.odo),fuel:val.fuel,full:val.full==='true',unitPrice:number(val.unitPrice,'preço por litro',0.001,1000),liters:number(val.liters,'litros',0.001,100000),paid:reais(number(val.paid,'valor pago',0.01)),note:text(val.note)};
  n.expenseId=checkExpense(s,n,val.expenseId);const diff=Math.abs(cents(n.paid)-cents(n.unitPrice*n.liters));
  if(diff>5&&!n.note)fail('Diferença entre litros × preço e valor pago superior a R$ 0,05. Justifique na observação.');
  if(!old&&s.fuel.some(x=>active(x)&&x.vehicleId===v.id&&x.date===n.date&&x.odo===n.odo&&x.liters===n.liters&&cents(x.paid)===cents(n.paid)))fail('Abastecimento idêntico já registrado.');
  result=commit(old?'Retificação de abastecimento':'Abastecimento',x=>{if(old)x.fuel[x.fuel.findIndex(y=>y.id===n.id)]=n;else x.fuel.push(n);return {before:old,after:n};},reason);break;
 }
 case 'trip':{
  const startDate=nonfuture(val.startDate),closed=old?.status==='closed'||!!ed.item?.retro;
  if(!old&&!closed&&activeTrip(s,v))fail('Já existe deslocamento em andamento.');
  const n={...(old||{}),id:old?.id||newId(),vehicleId:v.id,type:val.type,purpose:text(val.purpose),origin:text(val.origin),startDate,startKm:km(val.startKm),startAt:stamp(recordDate(startDate,val.startTime),'saída',true),status:closed?'closed':'open',stops:old?.stops||[],workers:optNum(val.workers,'pessoas',1,50,true),hourlyRate:optNum(val.hourlyRate,'custo por pessoa/hora',0,100000),note:text(val.note)};
  if(old||closed){n.vehicleOwnership=val.tripOwnership||old?.vehicleOwnership||'unknown';n.operatingMode=val.tripMode||old?.operatingMode||'legacy';n.allowanceRate=optNum(val.tripRate,'taxa histórica',0.0001,100);if(n.operatingMode==='dedicated')n.allowanceRate=null;if(n.allowanceRate!=null&&n.vehicleOwnership!=='personal')fail('Taxa de reembolso somente para veículo particular.');}else Object.assign(n,rateSnapshot(v));
  if(!n.purpose)fail('Informe a finalidade.');if(!old&&regime(v)==='occasional'&&!['delivery','business'].includes(n.type))fail('Nesse regime, registre somente deslocamentos empresariais.');
  if(closed){n.endDate=nonfuture(val.endDate);n.endKm=km(val.endKm);n.endAt=stamp(recordDate(n.endDate,val.endTime),'retorno',true);n.endEstimated=val.endEstimated==='true';n.destination=text(val.destination);}
  if(!old&&!closed&&n.startKm<lastOdo(s,v))fail('O odômetro inicial está abaixo da última leitura. Para registrar uma lacuna anterior, use registro histórico.');
  if(!old&&!closed&&regime(v)!=='occasional'&&n.startKm>lastOdo(s,v)&&!confirm('Existe uma diferença de '+(n.startKm-lastOdo(s,v))+' km. Ela será sinalizada como não conciliada. Deseja continuar e classificar depois?'))fail('Registro cancelado.');
  result=commit(old?'Retificação de deslocamento':closed?'Deslocamento histórico':'Saída',x=>{if(old)x.trips[x.trips.findIndex(y=>y.id===n.id)]=n;else x.trips.push(n);return {before:old,after:n};},reason);tab='operation';break;
 }
 case 'end':{
  const t=findTrip(s,ed.item.id),endDate=nonfuture(val.endDate),n={...t,endDate,endKm:km(val.endKm),endAt:stamp(recordDate(endDate,val.endTime),'retorno',true),endEstimated:val.endEstimated==='true',destination:text(val.destination),note:text(val.note),status:'closed'};
  if(t.status!=='open')fail('Rota já encerrada.');
  if(n.endKm<lastOdo(s,v))fail('Odômetro final inferior à última leitura registrada.');
  if(t.type==='delivery'&&!t.stops.length)fail('Registre ao menos uma parada entregue ou não realizada.');
  result=commit('Encerramento de rota',x=>{x.trips[x.trips.findIndex(y=>y.id===n.id)]=n;return {before:t,after:n};});break;
 }
 case 'arrivestop':{const t=findTrip(s,ed.item.tripId),z=t.stops.find(a=>a.id===ed.item.stopId);if(t.status!=='open'||z?.status!=='pending')fail('Parada indisponível.');const n={...z,status:'arrived',arrivedAt:fmtLocal(),arrivedKm:optNum(val.arrivedKm,'odômetro na chegada',t.startKm,99999999,true)};result=commit('Chegada ao cliente',x=>{const q=findTrip(x,t.id);q.stops[q.stops.findIndex(y=>y.id===z.id)]=n;return {tripId:t.id,before:z,after:n};});break;}
 case 'service':{const t=findTrip(s,ed.item.tripId),before=ed.item.stop||null;if(!allowsStops(t)||!text(val.label))fail('Informe a identificação do serviço.');const n={id:before?.id||newId(),serviceType:val.serviceType,serviceSaleId:text(val.serviceSaleId),serviceRouteId:text(val.serviceRouteId),label:text(val.label),address:text(val.address),sales:[],status:val.status,quantity:0,arrivedAt:stamp(val.arrivedAt,'chegada',true),completedAt:stamp(val.completedAt,'conclusão',true),arrivedKm:optNum(val.arrivedKm,'odômetro de chegada',t.startKm,99999999,true),departedKm:optNum(val.departedKm,'odômetro de saída',t.startKm,99999999,true),recipient:'',note:text(val.note)};if(n.serviceRouteId&&n.serviceRouteId!==before?.serviceRouteId&&!s.trips.some(r=>active(r)&&r.id===n.serviceRouteId))fail('Rota de referência indisponível.');if(n.status==='failed'&&!n.note)fail('Informe o motivo do serviço não realizado.');result=commit(before?'Retificação de serviço':'Serviço complementar',x=>{const trip=findTrip(x,t.id);if(before)trip.stops[trip.stops.findIndex(y=>y.id===n.id)]=n;else trip.stops.push(n);return {tripId:t.id,before,after:n};},reason);break;}
 case 'stop':{
  const t=findTrip(s,ed.item.tripId),before=ed.item.stop||null,saleIds=new FormData(f).getAll('saleIds').map(String),latest=salesSnapshot(s);
  const sales=saleIds.map(sid=>{const sn=latest.find(x=>x.id===sid)||arr(before?.sales).find(x=>x.id===sid);if(!sn)fail('Venda deixou de estar disponível.');const rem=remainingSale(s,sn,before?.id);if(!rem)fail('Itens da venda divergentes entre paradas.');const allocation=rem.map((n,i)=>number(val['alloc_'+sid+'_'+i],'quantidade por produto',0,n,true));if(!allocation.some(n=>n>0))fail('Selecione ao menos uma unidade por venda vinculada.');return {...sn,allocation};});
  let label=text(val.label)||sales.map(x=>x.client).join(' / '),address=text(val.address)||([...new Set(sales.map(x=>x.address).filter(Boolean))].length===1?sales.find(x=>x.address)?.address:'')||'';
  if(!label)fail('Informe uma identificação ou selecione uma venda.');
  if(new Set(sales.map(x=>x.address).filter(Boolean)).size>1&&!text(val.address))fail('As vendas têm endereços diferentes. Confirme explicitamente o endereço desta parada.');
  const quantity=val.status==='delivered'?number(val.quantity,'produtos entregues',1,100000,true):0;
  const planned=plannedQty(sales);
  if(val.status==='delivered'&&planned&&quantity!==planned)fail('Quantidade entregue diferente do total selecionado. Ajuste as quantidades de cada produto na vinculação.');
  const n={id:before?.id||newId(),label,address,sales,status:val.status,quantity,arrivedAt:stamp(val.arrivedAt,'chegada',true),completedAt:stamp(val.completedAt,'conclusão',true),recipient:text(val.recipient),note:text(val.note),arrivedKm:optNum(val.arrivedKm,'odômetro de chegada',t.startKm,99999999,true),departedKm:optNum(val.departedKm,'odômetro de saída',t.startKm,99999999,true)};
  if(n.status==='failed'&&!n.note)fail('Informe o motivo da entrega não realizada.');
  result=commit(ed.item.finish?'Conclusão da parada':before?'Retificação de parada':'Parada adicionada',x=>{const trip=findTrip(x,t.id);if(before)trip.stops[trip.stops.findIndex(y=>y.id===n.id)]=n;else trip.stops.push(n);return {tripId:t.id,before,after:n};},reason);break;
 }
 case 'reading':{
  const n={...(old||{}),id:old?.id||newId(),vehicleId:v.id,date:nonfuture(val.date),odo:km(val.odo),closing:val.closing==='true',note:text(val.note)};
  if(n.closing&&activeTrip(s,v))fail('Encerre a rota em andamento antes de confirmar o fechamento.');
  result=commit(old?'Retificação de leitura':'Conferência de odômetro',x=>{if(old)x.readings[x.readings.findIndex(y=>y.id===n.id)]=n;else x.readings.push(n);return {before:old,after:n};},reason);break;
 }
 case 'cost':{
  const n={...(old||{}),id:old?.id||newId(),vehicleId:v.id,type:val.type,date:nonfuture(val.date),description:text(val.description),amount:reais(number(val.amount,'valor',0.01)),odo:optNum(val.odo,'odômetro',v.initialKm,99999999,true),nextKm:optNum(val.nextKm,'próximo odômetro',v.initialKm,99999999,true),nextDate:val.nextDate?date(val.nextDate):null,note:text(val.note)};
  if(!n.description)fail('Informe a descrição.');
  if(n.nextKm!=null&&n.odo!=null&&n.nextKm<=n.odo)fail('Próxima revisão deve ser posterior ao odômetro atual.');
  if(n.nextDate&&n.nextDate<=n.date)fail('Próxima revisão deve ser posterior à data registrada.');
  if(n.type==='depreciation'&&val.expenseId)fail('Depreciação gerencial não representa pagamento. Não vincule despesa paga.');
  n.expenseId=checkExpense(s,n,val.expenseId);
  result=commit(old?'Retificação de custo':'Custo complementar',x=>{if(old)x.costs[x.costs.findIndex(y=>y.id===n.id)]=n;else x.costs.push(n);return {before:old,after:n};},reason);break;
 }
 default:fail('Operação desconhecida.');
 }
 $('log1604Dialog').close();editing=null;draw();toast('Registro logístico salvo.');
}
function voidRecord(kind,record){
 const why=prompt('Justifique o estorno. O histórico será preservado:');if(!text(why))return;
 if(!confirm('Estornar este registro apenas no controle logístico? Nenhuma venda, despesa ou estoque será alterado.'))return;
 commit('Estorno de '+kind,s=>{const r=s[kind].find(x=>x.id===record.id);if(!r||r.voided)fail('Registro não disponível.');const before=clone(r);r.voided=true;r.voidReason=text(why);return {before,after:r};},why);draw();toast('Registro estornado no controle logístico.');
}
const stopKmText=(t,z)=>[z.arrivedKm!=null?'Chegada '+kmfmt(z.arrivedKm):'',z.departedKm!=null?'Saída '+kmfmt(z.departedKm):'',stopDistances(t).find(a=>a.id===z.id)?.distance!=null?'Deslocamento desde ponto anterior: '+kmfmt(stopDistances(t).find(a=>a.id===z.id).distance):''].filter(Boolean).join(' · ');
const nameStatus={pending:'Planejada',arrived:'No cliente',delivered:'Entregue',failed:'Não realizada'};
const attrs=(id,extra='')=>'data-id="'+E(id)+'" '+extra;
let currentSalesIds=new Set();
function stopView(t,z,i){
 const conflict=z.sales.some(a=>!currentSalesIds.has(a.id));const tv=get().vehicles.find(v=>v.id===t.vehicleId),tc=tv?tripCost(get(),tv,t):null,done=t.stops.filter(x=>x.status==='delivered'&&isDelivery(x)),share=isDelivery(z)&&z.status==='delivered'&&done.length&&tc?.total!=null?tc.total/t.stops.filter(x=>x.status==='delivered').length:null;
 const time=[z.arrivedAt?'Chegada: '+dt(z.arrivedAt):'Chegada não informada',z.completedAt?'Conclusão: '+dt(z.completedAt):'Conclusão não informada'].join(' · ');
 return '<div class="log-stop"><div class="log-flex"><b>'+E((i+1)+'. '+(isService(z)?serviceTypes[z.serviceType]+' · ':'')+z.label)+'</b>'+pill(isService(z)&&z.status==='delivered'?'Serviço concluído':nameStatus[z.status],z.status==='delivered'?'ok':z.status==='failed'?'warn':'')+'</div><p>'+E(z.address||'Endereço não informado')+'</p><p>'+E(time)+'</p>'+(stopKmText(t,z)?'<p>'+E(stopKmText(t,z))+'</p>':'')+(isService(z)&&z.serviceSaleId?'<p>Venda de referência: '+E(z.serviceSaleId)+'</p>':'')+(isService(z)&&z.serviceRouteId?'<p>Rota original: '+E(get().trips.find(x=>x.id===z.serviceRouteId)?.purpose||z.serviceRouteId)+'</p>':'')+ ''+(z.sales.length?'<p>'+E(z.sales.map(a=>a.client+' · '+a.items.map((x,i)=>allocation(a,i)?allocation(a,i)+'× '+x.name:'').filter(Boolean).join(', ')).join(' | '))+'</p>':'')+(z.sales.some(a=>a.phones)?'<p>'+E(z.sales.map(a=>a.phones).filter(Boolean).join(' | '))+'</p>':'')+(conflict?'<p class="log-warn">Venda vinculada ausente/cancelada: revisar.</p>':'')+(isDelivery(z)&&z.status==='delivered'?'<p>'+E(z.quantity+' produto(s)'+(z.recipient?' · Recebido por '+z.recipient:''))+'</p>'+(share!=null?'<p>'+E('Combustível atribuído: '+moneyFmt(share)+' ('+tc.label+'; rateio igual por parada)'+(z.sales.length?' · por venda vinculada: '+moneyFmt(share/z.sales.length):''))+'</p>':''):'')+(z.note?'<p>'+E(z.note)+'</p>':'')+'<div class="log-actions">'+
 (t.status==='open'&&z.status==='pending'?B('Cheguei','arrive',attrs(t.id,'data-stop="'+E(z.id)+'"'),true):'')+
 (t.status==='open'&&['pending','arrived'].includes(z.status)?B('Concluir / ocorrência','finishstop',attrs(t.id,'data-stop="'+E(z.id)+'"'),true):'')+
 B('Retificar','editstop',attrs(t.id,'data-stop="'+E(z.id)+'"'))+B('Estornar parada','voidstop',attrs(t.id,'data-stop="'+E(z.id)+'"'))+
 (t.status==='open'&&z.status==='pending'&&i>0&&t.stops[i-1].status==='pending'?B('Subir parada','move',attrs(t.id,'data-stop="'+E(z.id)+'"')):'')+
 (isDelivery(z)&&z.status==='delivered'?B('Comprovante','proof',attrs(t.id,'data-stop="'+E(z.id)+'"')):'')+'</div></div>';
}
function tripView(s,v,t,expanded=false){
 const c=tripCost(s,v,t),del=t.stops.filter(x=>x.status==='delivered'&&isDelivery(x)),d=duration(t),l=labor(t);
 return '<article class="log-record"><div class="log-flex"><div><b>'+E(types[t.type]+' · '+t.purpose)+'</b><small>'+E(dstr(t.startDate)+' · '+(t.source||t.id.slice(0,8)))+'</small></div>'+pill(t.status==='open'?'Em andamento':'Encerrada',t.status==='open'?'warn':'ok')+'</div><div class="log-mini-grid">'+row('Odômetro',kmfmt(t.startKm)+' → '+(t.endKm==null?'—':kmfmt(t.endKm)))+row('Distância',c?kmfmt(c.distance):'Em andamento')+row('Saída',dt(t.startAt))+row('Retorno',dt(t.endAt)+(t.endEstimated?' (aprox.)':''))+row('Tempo operacional',d==null?'A apurar':numFmt(d,0)+' min'+(t.endEstimated?' (aprox.)':''))+row('Entregas / produtos',del.length+' / '+del.reduce((n,z)=>n+z.quantity,0))+row('Serviços concluídos',String(t.stops.filter(z=>isService(z)&&z.status==='delivered').length))+row('Combustível atribuído',c?moneyFmt(c.total)+' · '+c.label:'A apurar')+(t.type==='delivery'&&del.length&&c?.total!=null?row('Combustível/entrega (rateio igual)',moneyFmt(c.total/t.stops.filter(z=>z.status==='delivered').length)):'')+(t.type==='delivery'?row('Mão de obra estimada',moneyFmt(l))+row('Propriedade na rota',ownerships[t.vehicleOwnership||'unknown'])+row('Destinação na rota',regimes[t.operatingMode||'legacy'])+(t.vehicleOwnership==='personal'?row('Taxa/km acordada',t.allowanceRate==null?'Não definida':numFmt(t.allowanceRate,4)+' R$/km')+row('Reembolso sugerido',t.operatingMode==='dedicated'?'Não se aplica':moneyFmt(deliveryAllowance(t))):''):'')+'</div>'+(t.note?'<p class="log-note">'+E(t.note)+'</p>':'')+
 (allowsStops(t)?'<details class="log-details" '+(expanded?'open':'')+'><summary>Paradas e vendas ('+t.stops.length+')</summary>'+t.stops.map((z,i)=>stopView(t,z,i)).join('')+(t.stops.length?'':'<p class="log-note">Nenhuma parada registrada.</p>')+(t.type==='delivery'?B('Adicionar parada','addstop',attrs(t.id)):'')+B('Adicionar serviço','addservice',attrs(t.id))+'</details>':'')+
 '<div class="log-actions">'+(t.status==='open'?B('Encerrar rota','end',attrs(t.id),true):'')+B('Retificar rota','edittrip',attrs(t.id))+B('Estornar','voidtrip',attrs(t.id))+'</div></article>';
}
function overview(s,v){
 const m=monthly(s,v,refMonth),gap=gapSummary(s,v),total=m.emp+m.priv+m.unknown,last=m.monthlyCycles.at(-1),allLast=intervals(s,v).filter(x=>x.valid).at(-1);
 const priceRef=lastReference(s,v,lastOdo(s,v)),estimatedCost=priceRef?priceRef.price/priceRef.eff:null;
 const closedKm=m.measuredKm+m.estimatedKm+m.missing,complete=!m.missing;
 const allocation=m.monthlyCycles.reduce((a,c)=>{for(const k of Object.keys(a))a[k]+=c.allocation[k];return a;},{business:0,private:0,unknown:0,gap:0});
 const fleet=s.vehicles.filter(activeVehicle=>activeVehicle.voided!==true).map(x=>({v:x,m:monthly(s,x,refMonth)}));
 const foldCard=(title,body,subtitle='')=>'<details class="surface ux621-disclosure"><summary>'+E(title)+'</summary><div class="ux621-disclosure-body">'+body+(subtitle?'<p class="log-note">'+E(subtitle)+'</p>':'')+'</div></details>';
 const fleetCard=foldCard('Visão consolidada da frota','<div class="log-kpis">'+kpi('Km empresariais',kmfmt(fleet.reduce((n,x)=>n+x.m.emp,0)))+kpi('Entregas',fleet.reduce((n,x)=>n+x.m.deliveries,0)+'')+kpi('Produtos',fleet.reduce((n,x)=>n+x.m.products,0)+'')+kpi('Reembolso sugerido (valores conhecidos)',moneyFmt(fleet.reduce((n,x)=>n+x.m.allowanceTotal,0)))+'</div><p class="log-note">Não soma combustível e reembolso; detalhamento por veículo. Reembolso não é pagamento.</p>');
 const active=activeTrip(s,v);
 const months=[...new Set([v.initialDate.slice(0,7),...per(s,v,'trips').filter(t=>t.status==='closed').map(t=>t.endDate.slice(0,7)),...per(s,v,'fuel').map(f=>f.date.slice(0,7)),...vehicleCosts(s,v).map(c=>c.date.slice(0,7))])].sort().reverse();
 const maint=vehicleCosts(s,v).filter(c=>c.nextKm!=null||c.nextDate).sort((a,b)=>b.date.localeCompare(a.date)), reminders=[...new Map(maint.map(c=>[c.description.toLowerCase(),c]).reverse()).values()].filter(c=>(c.nextKm!=null&&c.nextKm<=gap.end+500)||(c.nextDate&&c.nextDate<=new Date(Date.parse(day()+'T00:00:00Z')+30*86400000).toISOString().slice(0,10)));
 const saleUnique=new Map();for(const t of m.closed.filter(t=>t.type==='delivery'))for(const z of t.stops.filter(x=>x.status==='delivered'))for(const a of z.sales)saleUnique.set(a.id,a);
 const linkedRevenue=[...saleUnique.values()].reduce((n,a)=>n+Number(a.total||0),0);
 return (active?'<div class="log-banner">'+pill('Rota em andamento','warn')+'<div><b>'+E(active.purpose)+'</b><p>'+E(kmfmt(active.startKm)+' · '+dt(active.startAt))+'</p></div>'+B('Retomar','operation','',true)+'</div>':'')+
 '<div class="log-actions">'+B('Iniciar deslocamento','start','',true)+B('Abastecer','newfuel')+B('Registrar histórico','retro')+'</div>'+
 (gap.gaps.length?'<p class="log-warn">Existem intervalos de odômetro a conferir. Abra Conciliação e rateio.</p>':'')+card('Resumo mensal','<label class="field log-month">Competência<input id="logMonth" type="month" value="'+E(refMonth)+'"></label><div class="log-kpis">'+kpi('Km empresariais',kmfmt(m.emp))+kpi('Km particulares',kmfmt(m.priv))+kpi('Km não classificados',kmfmt(m.unknown))+kpi('Entregas realizadas',m.deliveries+'',m.products+' produtos')+kpi('Serviços complementares',String(m.services),m.servicesFailed+' não realizados')+kpi('Desembolso em combustível',moneyFmt(m.paid),numFmt(m.liters,3)+' L')+kpi('Combustível atribuído às rotas',closedKm?moneyFmt(complete?m.actual+m.est:null):'A apurar',closedKm?kmfmt(m.measuredKm)+' medidos · '+kmfmt(m.estimatedKm)+' estimados':'Sem rota concluída')+kpi('Consumo medido (ciclos fechados)',m.cycleKm?numFmt(m.cycleKm/m.cycleLiters)+' km/L':'A apurar')+kpi('Custo/km medido',m.cycleKm?moneyFmt(m.cycleCost/m.cycleKm):'A apurar')+kpi('Custo/entrega (combustível)',m.deliveries&&m.deliveryFuel!=null?moneyFmt(m.deliveryFuel/m.deliveries):'A apurar')+kpi('Tempo médio / rota',m.timed?numFmt(m.time/m.timed,1)+' min':'A apurar',m.timed+' de '+m.routes+' rotas cronometradas')+kpi('Mão de obra estimada',m.labKnown?moneyFmt(m.lab):'A apurar',m.labKnown+' de '+m.routes+' rotas com dados')+kpi('Custos complementares',moneyFmt(m.extras))+'</div><div class="log-note">Rotas e suas despesas gerenciais são exibidas no mês do encerramento; ciclos de consumo, no mês do abastecimento que os fecha. Desembolso inicial não é consumo. '+(m.cross?'Há '+m.cross+' rota(s) que cruzaram competências; os valores não foram fracionados arbitrariamente. ':'')+(m.missing?kmfmt(m.missing)+' sem valor calculável. ':'')+(m.estTime?m.estTime+' rota(s) com horário aproximado. ':'')+'</div>'+(priceRef?'<p class="log-note">Referência provisória: '+E(numFmt(priceRef.eff)+' km/L · '+moneyFmt(estimatedCost)+'/km · '+priceRef.source)+'</p>':'')+
 '<div class="log-actions">'+B('Exportar relatório CSV','export')+B('Imprimir relatório','print')+'</div>')+
 fleetCard+foldCard('Reembolso de veículo particular','<div class="log-kpis">'+kpi('Km empresariais com taxa',kmfmt(m.allowanceKm))+kpi('Reembolso sugerido',m.allowanceKm?moneyFmt(m.allowanceTotal):'A apurar')+kpi('Km elegíveis sem taxa',kmfmt(m.allowanceMissingKm))+kpi('Km de entrega sem vínculo definido',kmfmt(m.ownershipUnknownKm))+'</div><p class="log-note">Rotas empresariais de uso eventual com taxa na data da rota; legado mantém critério anterior. Veículo dedicado usa rateio, não taxa/km. Sem lançamento automático, sem somar combustível ao reembolso. Lacunas, uso pessoal e demais deslocamentos não entram. Confira antes de pagar; valores históricos não mudam ao editar a taxa do veículo.</p>')+
 foldCard('Conciliação e rateio','<div class="log-kpis">'+kpi('Último odômetro',kmfmt(gap.end))+kpi('Desde o marco inicial',kmfmt(gap.end-v.initialKm))+(regime(v)==='occasional'?kpi('Intervalos fora do controle',kmfmt(gap.outside),'Uso pessoal não precisa ser registrado'):kpi('Lacunas acumuladas',kmfmt(gap.total),active?'Inclui trecho ainda em andamento':'Sem presumir finalidade'))+kpi('Odômetro de fechamento',m.closing?kmfmt(m.closing.odo):'Não informado')+kpi('Km não conciliados no mês',regime(v)==='occasional'?'Não se aplica':m.monthGap==null?'A apurar':kmfmt(m.monthGap))+'</div><div class="log-actions">'+B('Conferir odômetro / fechar mês','reading')+'</div>'+m.readings.map(r=>'<div class="log-flex log-record"><div><b>'+E(dt(r.date)+' · '+kmfmt(r.odo))+'</b><small>'+E(r.closing?'Fechamento mensal':'Conferência avulsa')+'</small></div>'+B('Retificar','editreading',attrs(r.id))+B('Estornar','voidreading',attrs(r.id))+'</div>').join('')+
 (gap.gaps.length?'<div class="log-warn">'+gap.gaps.map(g=>'<p>'+E(kmfmt(g.start)+' → '+kmfmt(g.end)+' · '+kmfmt(g.end-g.start)+(g.open?' (rota aberta / lacuna)':''))+'</p>').join('')+B('Classificar via registro histórico','retro')+'</div>':(regime(v)==='occasional'?'<p class="log-note">Intervalos fora das rotas empresariais não são divergências nem geram reembolso.</p>':'<p class="log-note">Nenhuma lacuna entre o marco inicial e o último odômetro informado.</p>'))+
 (total?'<div class="log-usage"><span style="width:'+(m.emp/total*100)+'%;background:#176e5b"></span><span style="width:'+(m.priv/total*100)+'%;background:#9b6835"></span><span style="width:'+(m.unknown/total*100)+'%;background:#94a3b8"></span></div><p>'+E('Empresarial '+numFmt(m.emp/total*100,1)+'% · Particular '+numFmt(m.priv/total*100,1)+'% · Não classificado '+numFmt(m.unknown/total*100,1)+'% (sobre km registrados no mês)')+'</p>':'<p class="log-note">Sem deslocamentos concluídos no mês.</p>')+
 '<h3>Combustível atribuído aos deslocamentos do mês</h3><div class="log-mini-grid">'+Object.entries(m.tripAllocation).map(([k,a])=>row(({business:'Empresarial',private:'Particular',unknown:'Não classificado'})[k],(a.measuredKm?moneyFmt(a.actual)+' medido':'Sem ciclo medido')+' · '+(a.estimatedKm?moneyFmt(a.estimated)+' estimado':'Sem estimativa')+(a.missing?' · '+kmfmt(a.missing)+' sem valor':''))).join('')+'</div>'+
 '<h3>Rateio dos ciclos fechados no mês</h3>'+(m.monthlyCycles.length?'<div class="log-mini-grid">'+row('Empresarial',moneyFmt(allocation.business))+row('Particular',moneyFmt(allocation.private))+row('Não classificado',moneyFmt(allocation.unknown))+row(regime(v)==='occasional'?'Fora das rotas registradas':'Lacunas / residual',moneyFmt(allocation.gap))+'</div><p class="log-note">Rateio proporcional ao odômetro de cada ciclo, inclusive quilômetros sem classificação; não altera os lançamentos financeiros.</p>':'<p class="log-note">Aguardando fechamento tanque cheio a tanque cheio.</p>')+
 '<h3>Custos complementares</h3>'+(m.extras&&total&&m.monthGap===0?'<div class="log-mini-grid">'+row('Empresa (proporção mensal registrada)',moneyFmt(m.extras*m.emp/total))+row('Particular (proporção mensal registrada)',moneyFmt(m.extras*m.priv/total))+row('Não classificado',moneyFmt(m.extras*m.unknown/total))+'</div>':'<p class="log-note">Rateio complementar requer leituras de abertura e encerramento conciliadas, km e despesas. Confira odômetro e competência antes da apropriação.</p>'))+
 (reminders.length?card('Atenção à manutenção',reminders.map(c=>'<div class="log-record"><b>'+E(c.description)+'</b><p>'+E([c.nextDate?'Data: '+dt(c.nextDate):'',c.nextKm!=null?'Odômetro: '+kmfmt(c.nextKm):''].filter(Boolean).join(' · '))+'</p></div>').join('')):'')+
 foldCard('Indicadores de entregas','<div class="log-mini-grid">'+row('Rotas de entrega concluídas',String(m.routes))+row('Paradas não realizadas',String(m.failed))+row('Km por entrega',m.deliveries?numFmt(m.kmDelivery/m.deliveries)+' km':'A apurar')+row('Combustível por produto',m.products&&m.deliveryFuel!=null?moneyFmt(m.deliveryFuel/m.products):'A apurar')+row('Vendas vinculadas entregues (valor histórico)',moneyFmt(linkedRevenue))+row('Entregas/hora (rotas cronometradas)',m.time?numFmt(m.closed.filter(t=>t.type==='delivery'&&duration(t)!=null).reduce((n,t)=>n+t.stops.filter(z=>z.status==='delivered'&&isDelivery(z)).length,0)/(m.time/60)):'A apurar')+'</div><p class="log-note">O valor das vendas vinculadas não representa faturamento mensal completo. Atribuição do custo às entregas é gerencial e não modifica as vendas.</p>')+
 foldCard('Evolução mensal','<div class="table-wrap"><table class="log-table"><thead><tr><th>Mês</th><th>Km empresa</th><th>Km particular</th><th>Entregas</th><th>Desembolso</th><th>Consumo medido</th><th>Custo/km medido</th></tr></thead><tbody>'+months.map(y=>{const a=monthly(s,v,y);return '<tr>'+[y,kmfmt(a.emp),kmfmt(a.priv),a.deliveries,moneyFmt(a.paid),a.cycleKm?numFmt(a.cycleKm/a.cycleLiters)+' km/L':'A apurar',a.cycleKm?moneyFmt(a.cycleCost/a.cycleKm):'A apurar'].map(x=>'<td>'+E(x)+'</td>').join('')+'</tr>';}).join('')+'</tbody></table></div>');
}
function operation(s,v){
 const t=activeTrip(s,v),list=per(s,v,'trips').filter(q=>q.status==='closed').sort((a,b)=>b.endDate.localeCompare(a.endDate)||b.endKm-a.endKm);
 const sales=salesSnapshot(s).filter(x=>remainingSale(s,x)?.some(n=>n>0));
 return (t?card('Deslocamento em andamento',tripView(s,v,t,true),'A rota permanece aberta mesmo após fechar o aplicativo neste dispositivo.'):card('Iniciar a próxima rota','<div class="log-kpis">'+kpi('Última leitura registrada',kmfmt(lastOdo(s,v)))+kpi('Veículo',v.name)+'</div><div class="log-actions">'+B('Iniciar deslocamento','start','',true)+B('Registro histórico','retro')+'</div>'))+
 (t?.type==='delivery'?card('Selecionar vendas para esta rota','<input id="logQueueSearch" type="search" placeholder="Buscar cliente, produto ou data" aria-label="Buscar vendas"><div id="logQueue" class="log-sales-list">'+(sales.length?sales.map(a=>'<div class="log-sale-option log-queue-item" data-sale-text="'+E([a.client,a.date,a.address,a.id,...a.items.map(x=>x.name)].join(' ').toLowerCase())+'"><div><b>'+E(a.client)+'</b><small>'+E(a.date+' · '+a.items.map(i=>i.quantity+'× '+i.name).join(', '))+'</small><small>'+E(a.address||'Endereço não informado')+'</small></div>'+B('Adicionar','queue',attrs(t.id,'data-sale="'+E(a.id)+'"'))+'</div>').join(''):'<p>Nenhuma venda ativa sem vínculo.</p>')+'</div><p class="log-note">São vendas candidatas, não uma afirmação de entrega pendente. Se houver várias vendas no mesmo endereço, vincule-as a uma única parada.</p>'):'')+
 card('Deslocamentos encerrados',list.length?list.slice(0,showAll?list.length:10).map(q=>tripView(s,v,q)).join('')+(list.length>10?B(showAll?'Mostrar recentes':'Mostrar todos','toggleall'):''):'<p>Nenhum deslocamento encerrado.</p>');
}
function fuelScreen(s,v){
 const fs=per(s,v,'fuel').sort(fsort).reverse(),cycles=intervals(s,v).reverse();
 return card('Abastecimentos','<div class="log-actions">'+B('Novo abastecimento','newfuel','',true)+'</div>'+(fs.length?fs.map(f=>'<article class="log-record"><div class="log-flex"><div><b>'+E(moneyFmt(f.paid))+'</b><small>'+E(dt(f.date)+' · '+kmfmt(f.odo)+' · '+(f.source||f.fuel))+'</small></div>'+pill(f.full?'Tanque cheio':'Parcial',f.full?'ok':'')+'</div><div class="log-mini-grid">'+row('Quantidade / combustível',numFmt(f.liters,3)+' L · '+f.fuel)+row('Preço informado / L',moneyFmt(f.unitPrice))+row('Diferença comprovante × cálculo',moneyFmt((cents(f.paid)-cents(f.unitPrice*f.liters))/100))+row('Despesa',linkStatus(f))+'</div>'+(f.note?'<p class="log-note">'+E(f.note)+'</p>':'')+'<div class="log-actions">'+B('Retificar / vincular despesa','editfuel',attrs(f.id))+B('Estornar','voidfuel',attrs(f.id))+'</div></article>').join(''):'<p>Nenhum abastecimento cadastrado.</p>'))+
 card('Ciclos de consumo',cycles.length?cycles.map(c=>'<article class="log-record"><div class="log-flex"><b>'+E(kmfmt(c.start.odo)+' → '+kmfmt(c.end.odo))+'</b>'+pill(c.valid?'Ciclo medido':'Não apurável',c.valid?'ok':'warn')+'</div><small>'+E(dt(c.start.date)+' → '+dt(c.end.date))+'</small><div class="log-mini-grid">'+row('Distância',kmfmt(c.distance))+row('Litros de reposição',numFmt(c.liters,3)+' L')+row('Custo de reposição',moneyFmt(c.cost))+row('Consumo',c.valid?numFmt(c.consumption)+' km/L':c.reason)+row('Custo por km',moneyFmt(c.costKm))+row('Abastecimentos incluídos',String(c.items.length))+'</div></article>').join(''):'<p>Aguardando um segundo tanque cheio. O valor do tanque inicial é desembolso, não consumo dos deslocamentos anteriores.</p>');
}
function costsScreen(s,v){
 const costs=vehicleCosts(s,v).sort((a,b)=>b.date.localeCompare(a.date)),ref=lastReference(s,v,lastOdo(s,v)),price=ref?ref.price/ref.eff:'';
 return card('Cadastro do veículo','<div class="log-mini-grid">'+row('Veículo',v.name)+row('Placa',v.plate||'Não informada')+row('Ano / versão',v.modelYear||'Não informado')+row('Proprietário',v.owner||'Não informado')+row('Propriedade formal',ownerships[routeOwnership(v)])+row('Destinação operacional',regimes[regime(v)])+row('Taxa/km acordada',v.allowanceRate==null?'Não definida':numFmt(v.allowanceRate,4)+' R$/km')+row('Marco inicial',dt(v.initialDate)+' · '+kmfmt(v.initialKm))+row('Consumo de referência',v.referenceConsumption?numFmt(v.referenceConsumption)+' km/L':'Não informado')+'</div><div class="log-actions">'+B('Retificar cadastro','editvehicle',attrs(v.id))+B('Cadastrar outro veículo','newvehicle')+'</div>')+
 card('Manutenção, pneus e demais custos','<div class="log-actions">'+B('Novo custo','newcost','',true)+'</div>'+(costs.length?costs.map(c=>'<article class="log-record"><div class="log-flex"><div><b>'+E(c.description)+'</b><small>'+E(costTypes[c.type]+' · '+dt(c.date))+'</small></div><b>'+E(moneyFmt(c.amount))+'</b></div><div class="log-mini-grid">'+row('Odômetro',c.odo==null?'Não informado':kmfmt(c.odo))+row('Próxima revisão',[c.nextDate?dt(c.nextDate):'',c.nextKm==null?'':kmfmt(c.nextKm)].filter(Boolean).join(' · ')||'Não informada')+row('Despesa',c.type==='depreciation'?'Não monetária':linkStatus(c))+'</div>'+(c.note?'<p>'+E(c.note)+'</p>':'')+'<div class="log-actions">'+B('Retificar','editcost',attrs(c.id))+B('Estornar','voidcost',attrs(c.id))+'</div></article>').join(''):'<p>Nenhum custo complementar registrado.</p>'))+
 card('Simulador de frete','<form id="logFreight"><div class="log-form-grid">'+F('km','Distância total da rota (km)','number','','required min="0" step="0.1"')+F('unit','Custo de combustível/km (R$)','number',price===''?'':price.toFixed(4),'required min="0" step="0.0001"')+F('hours','Horas de operação','number','','required min="0" step="0.01"')+F('workers','Pessoas na rota','number','','required min="0" step="1"')+F('rate','Custo por pessoa/hora (R$)','number','','required min="0" step="0.01"')+F('extras','Outros custos (R$)','number','','required min="0" step="0.01"')+F('margin','Margem sobre o preço (%)','number','','required min="0" max="99" step="0.1"')+'</div>'+submit('Calcular frete')+'</form><div id="logFreightResult" class="log-note" aria-live="polite">Simulação exclusivamente gerencial. Informe custos e margem; nada é lançado ou incorporado ao preço de venda.</div>');
}
function history(s,v){
 const records=s.events.slice().reverse();
 return card('Histórico de auditoria',records.length?records.map(e=>'<details class="log-record log-details"><summary><b>'+E(e.kind)+'</b> · '+E(dt(fmtLocal(new Date(e.at))))+' · '+E(e.by||'Não informado')+'</summary>'+(e.reason?'<p>Justificativa: '+E(e.reason)+'</p>':'')+'<pre class="log-audit">'+E(JSON.stringify(e.record,null,2))+'</pre></details>').join(''):'<p>Sem eventos de auditoria.</p>','Inclui alterações e estornos. Os registros anteriores ficam preservados.');
}
// GL-11 — interface operacional restrita. Dados financeiros não são renderizados aqui.
function driverScreen(s,v){
 const header='<div class="log-toolbar">'+(v?S('vehicle','Veículo',optsVehicles(s),v.id,'id="logVehicle"'):'')+(manager()?B('Voltar à gestão','tab','data-tab="overview"'):'')+'</div>';
 if(!v)return header+card('Nenhum veículo cadastrado','<p>Solicite ao administrador o cadastro inicial. A operação não foi iniciada.</p>');
 const t=activeTrip(s,v);
 if(!t)return header+card('Iniciar deslocamento','<div class="log-kpis">'+kpi('Última leitura registrada',kmfmt(lastOdo(s,v)))+kpi('Veículo',v.name)+'</div><div class="log-actions">'+B('Rota de entrega','driverstart','data-type="delivery"',true)+B('Outro serviço da CKR','driverstart','data-type="business"')+(regime(v)==='occasional'?'':B('Deslocamento particular','driverstart','data-type="private"')+B('Não classificado','driverstart','data-type="unknown"'))+'</div><p class="log-note">Confira o odômetro real antes da saída, especialmente em veículo particular. No regime eventual, intervalos pessoais ficam fora do controle; nunca geram reembolso. No dedicado, lacunas são conferidas. Ex.: ida à residência para tratar de assunto pessoal é particular. Guarda ou deslocamento ainda não definido fica não classificado até revisão.</p>');
 const stops=t.stops.map((z,i)=>{
  const planned=plannedQty(z.sales);
  const actions=(z.status==='pending'?B('Cheguei','driverarrive',attrs(t.id,'data-stop="'+E(z.id)+'"'),true):'')+(['pending','arrived'].includes(z.status)?B(isService(z)?'Concluir serviço':'Concluir entrega','driverfinish',attrs(t.id,'data-stop="'+E(z.id)+'" data-outcome="delivered"'),true)+B('Não realizada','driverfinish',attrs(t.id,'data-stop="'+E(z.id)+'" data-outcome="failed"')):'');
  return '<article class="log-stop"><div class="log-flex"><b>'+E((i+1)+'. '+(isService(z)?serviceTypes[z.serviceType]+' · ':'')+z.label)+'</b>'+pill(isService(z)&&z.status==='delivered'?'Serviço concluído':nameStatus[z.status],z.status==='delivered'?'ok':z.status==='failed'?'warn':'')+'</div><p>'+E(z.address||'Endereço não informado')+'</p>'+(z.sales.length?'<p>'+E(z.sales.map(a=>a.items.map((x,i)=>allocation(a,i)?allocation(a,i)+'× '+x.name:'').filter(Boolean).join(', ')).join(' | '))+'</p>':'')+(z.sales.some(a=>a.phones)?'<p>'+E(z.sales.map(a=>a.phones).filter(Boolean).join(' / '))+'</p>':'')+row('Chegada',dt(z.arrivedAt))+row('Conclusão',dt(z.completedAt))+(stopKmText(t,z)?'<p>'+E(stopKmText(t,z))+'</p>':'')+(planned?row('Unidades previstas',String(planned)):'')+(isDelivery(z)&&z.status==='delivered'?row('Unidades entregues',String(z.quantity)):'')+(z.note?'<p>'+E(z.note)+'</p>':'')+'<div class="log-actions">'+actions+'</div></article>';
 }).join('');
 return header+card('Deslocamento em andamento','<div class="log-flex"><b>'+E(types[t.type]+' · '+t.purpose)+'</b>'+pill('Em andamento','warn')+'</div><div class="log-mini-grid">'+row('Saída',dt(t.startAt))+row('Odômetro inicial',kmfmt(t.startKm))+row('Origem',t.origin||'Não informada')+'</div><p class="log-note">A rota fica salva neste dispositivo ao fechar o sistema.</p>'+(allowsStops(t)?'<h3>Paradas</h3>'+stops+'<div class="log-actions">'+(t.type==='delivery'?B('Adicionar parada manual','driveradd',attrs(t.id)):'')+B('Adicionar serviço','driverservice',attrs(t.id))+'</div><p class="log-note">O administrador pode vincular vendas à rota. Registre manualmente a parada caso o vínculo ainda não exista.</p>':'')+'<div class="log-actions">'+B('Encerrar deslocamento','driverend',attrs(t.id),true)+'</div>');
}
const DRIVER_KINDS=new Set(['Saída operacional','Parada operacional','Chegada operacional','Conclusão operacional','Ocorrência operacional','Retorno operacional']);
const DRIVER_ACTIONS=new Set(['driverstart','driveradd','driverservice','driverarrive','driverfinish','driverend','close']);
function driverTrip(s,v,tid){
 const t=activeTrip(s,v);
 if(!t||t.id!==tid)fail('A rota não está em andamento neste veículo. Atualize a tela.');
 return t;
}
function driverStop(t,sid){
 const z=t.stops.find(q=>q.id===sid);
 if(!z||!['pending','arrived'].includes(z.status))fail('Parada já concluída ou indisponível.');
 return z;
}
function driverAction(q){
 const {s,v}=current(),a=q.dataset.log;
 if(!v)fail('Nenhum veículo cadastrado.');
 if(a==='driverstart'){
  if(activeTrip(s,v))fail('Já existe deslocamento em andamento.');
  const type=q.dataset.type;if(!Object.hasOwn(types,type))fail('Classificação inválida.');
  const purpose=type==='delivery'?'Entrega de mercadorias':type==='business'?'Serviço da CKR':type==='private'?'Deslocamento particular':'A classificar';
  dlg('Registrar saída','<div class="log-form-grid">'+F('purpose','Finalidade','text',purpose,'required maxlength="150"')+F('origin','Origem','text','Loja CKR','maxlength="150"')+F('startKm','Odômetro inicial','number',lastOdo(s,v),'required min="'+v.initialKm+'" step="1"')+'</div><p class="log-note">O horário de saída será registrado ao confirmar.</p>','driverstart',{vehicleId:v.id,type,new:true});return;
 }
 const t=driverTrip(s,v,q.dataset.id);
 if(a==='driveradd'||a==='driverservice'){
  if(!allowsStops(t)||a==='driveradd'&&t.type!=='delivery')fail('Parada indisponível.');
  dlg(a==='driverservice'?'Adicionar serviço':'Adicionar parada','<div class="log-form-grid">'+(a==='driverservice'?S('serviceType','Serviço',Object.entries(serviceTypes),'collection'):'')+F('label','Cliente ou identificação','text','','required maxlength="120"')+F('address','Endereço de entrega','text','','maxlength="400"')+'</div>'+A('note','Observação','','maxlength="700"'),'driveradd',{vehicleId:v.id,tripId:t.id,new:true,service:a==='driverservice'});return;
 }
 if(a==='driverend'){
  dlg('Registrar retorno','<div class="log-form-grid">'+F('endKm','Odômetro final','number',lastOdo(s,v),'required min="'+t.startKm+'" step="1"')+F('destination','Destino final','text',t.type==='delivery'?'Loja CKR':'','maxlength="150"')+'</div>'+A('note','Observações',t.note,'maxlength="700"')+'<p class="log-note">O horário de retorno será registrado ao confirmar.</p>','driverend',{vehicleId:v.id,tripId:t.id,new:true});return;
 }
 const z=driverStop(t,q.dataset.stop);
 if(a==='driverarrive'){
  if(z.status!=='pending')fail('Chegada já registrada.');
  dlg('Registrar chegada',F('arrivedKm','Odômetro na chegada (opcional)','number',z.arrivedKm,'min="'+t.startKm+'" step="1"'),'driverarrive',{vehicleId:v.id,tripId:t.id,stopId:z.id,new:true});return;
 }
 if(a==='driverfinish'){
  const outcome=q.dataset.outcome;if(!['delivered','failed'].includes(outcome))fail('Situação inválida.');
  const count=plannedQty(z.sales);
  dlg(outcome==='delivered'?'Confirmar entrega':'Registrar tentativa não realizada',(outcome==='delivered'&&isDelivery(z)?F('quantity','Produtos efetivamente entregues','number',count||'','required min="1" step="1"')+F('recipient','Recebido por (opcional)','text','','maxlength="100"'):'') +F('departedKm','Odômetro na saída (opcional)','number',z.departedKm,'min="'+t.startKm+'" step="1"')+A('note',outcome==='failed'?'Motivo da tentativa não realizada':'Observação',z.note,outcome==='failed'?'required maxlength="700"':'maxlength="700"')+'<p class="log-note">O horário de conclusão será registrado ao confirmar. Se não registrou a chegada, esse campo ficará em branco.</p>'+(count&&outcome==='delivered'?'<p class="log-note">Neste piloto, entrega vinculada deve corresponder à quantidade prevista. Caso seja parcial, solicite revisão do administrador.</p>':''),'driverfinish',{vehicleId:v.id,tripId:t.id,stopId:z.id,outcome,new:true});return;
 }
}
function registerDriverForm(f,ed){
 const val=asForm(f),{s,v}=current(),item=ed.item;
 if(!v||v.id!==item.vehicleId)fail('Veículo mudou. Abra o formulário novamente.');
 const now=fmtLocal(),dateNow=now.slice(0,10);
 if(ed.kind==='driverstart'){
  const type=item.type;if(regime(v)==='occasional'&&!['delivery','business'].includes(type))fail('Nesse regime, registre somente deslocamentos empresariais.');if(!Object.hasOwn(types,type)||activeTrip(s,v))fail('Deslocamento indisponível.');
  const startKm=km(val.startKm),last=lastOdo(s,v),purpose=text(val.purpose);
  if(!purpose)fail('Informe a finalidade.');
  if(startKm<last)fail('Odômetro inicial inferior à última leitura.');
  if(regime(v)!=='occasional'&&startKm>last&&!confirm('Há '+(startKm-last)+' km não conciliados. Não serão considerados entrega nem reembolso. Registrar saída e conservar a lacuna?'))fail('Registro cancelado.');
  const n={...rateSnapshot(v),id:newId(),vehicleId:v.id,type,purpose,origin:text(val.origin),startDate:dateNow,startAt:now,startKm,status:'open',stops:[],workers:null,hourlyRate:null,note:''};
  commit('Saída operacional',x=>{x.trips.push(n);return {before:null,after:n};});
 }else{
  const t=driverTrip(s,v,item.tripId);
  if(ed.kind==='driveradd'){
   if(!allowsStops(t)||!item.service&&t.type!=='delivery'||!text(val.label))fail('Informe a parada de entrega ou serviço.');
   const n={id:newId(),...(item.service?{serviceType:val.serviceType,serviceSaleId:''}:{}),label:text(val.label),address:text(val.address),sales:[],status:'pending',quantity:0,arrivedAt:null,completedAt:null,recipient:'',note:text(val.note)};
   commit('Parada operacional',x=>{driverTrip(x,veh(x,v.id),t.id).stops.push(n);return {tripId:t.id,before:null,after:n};});
  }else if(ed.kind==='driverend'){
   const endKm=km(val.endKm);if(endKm<lastOdo(s,v))fail('Odômetro final inferior à última leitura.');
   if((t.type==='delivery'&&!t.stops.length||t.stops.some(z=>['pending','arrived'].includes(z.status))))fail('Registre e conclua todas as paradas antes do retorno.');
   const n={...t,endDate:dateNow,endKm,endAt:now,endEstimated:false,destination:text(val.destination),note:text(val.note),status:'closed'};
   commit('Retorno operacional',x=>{const trip=driverTrip(x,veh(x,v.id),t.id);x.trips[x.trips.indexOf(trip)]=n;return {before:trip,after:n};});
  }else if(ed.kind==='driverarrive'){const z=driverStop(t,item.stopId);if(z.status!=='pending')fail('Chegada já registrada.');const n={...z,status:'arrived',arrivedAt:now,arrivedKm:optNum(val.arrivedKm,'odômetro na chegada',t.startKm,99999999,true)};commit('Chegada operacional',x=>{const trip=driverTrip(x,veh(x,v.id),t.id);trip.stops[trip.stops.findIndex(y=>y.id===z.id)]=n;return {tripId:t.id,before:z,after:n};});
  }else if(ed.kind==='driverfinish'){
   const z=driverStop(t,item.stopId),outcome=item.outcome;
   if(!['delivered','failed'].includes(outcome))fail('Situação inválida.');
   const count=plannedQty(z.sales),quantity=outcome==='delivered'&&isDelivery(z)?number(val.quantity,'produtos entregues',1,100000,true):0;
   if(outcome==='delivered'&&count&&quantity!==count)fail('Quantidade diferente da planejada. Solicite ao gestor que ajuste as quantidades vinculadas por produto antes de concluir.');
   if(outcome==='failed'&&!text(val.note))fail('Informe o motivo da tentativa não realizada.');
   const n={...z,status:outcome,quantity,completedAt:now,departedKm:optNum(val.departedKm,'odômetro na saída',t.startKm,99999999,true),recipient:outcome==='delivered'?text(val.recipient):'',note:text(val.note)};
   commit(outcome==='delivered'?'Conclusão operacional':'Ocorrência operacional',x=>{const trip=driverTrip(x,veh(x,v.id),t.id),old=driverStop(trip,z.id);trip.stops[trip.stops.indexOf(old)]=n;return {tripId:t.id,before:old,after:n};});
  }else fail('Operação não permitida.');
 }
 $('log1604Dialog').close();editing=null;draw();toast('Registro operacional salvo.');
}

function draw(){
 if(!can()){$('log1604Body')?.replaceChildren();return;}
 const b=$('log1604Body');if(!b)return;
 try{
 const {s,v}=current();if(!manager()||tab==='driver'){b.innerHTML=driverScreen(s,v);return;}currentSalesIds=new Set(salesSnapshot(s).map(x=>x.id));
 const start='<div class="log-toolbar">'+(v?S('vehicle','Veículo',optsVehicles(s),v.id,'id="logVehicle"'):'')+B('Novo veículo','newvehicle')+'</div>';
 if(!v){b.innerHTML=start+card('Começar o controle','<p>Cadastre um veículo com o odômetro inicial ou importe os registros reais da Hilux já coletados no chat.</p>'+B('Importar marco inicial e primeira entrega','seed','',true)+'<p class="log-note">29/12/2026 · gasolina · 120.537 km · R$ 363,20 · 1 entrega, 4 produtos · 12 km · 6 km/L de referência. Nenhum dado financeiro será criado.</p>');return;}
 const tabs=[['overview','Visão geral'],['operation','Rotas'],['driver','Modo motorista'],['fuel','Abastecimentos'],['costs','Frota e custos'],['history','Auditoria']];
 b.innerHTML=start+'<div class="log-tabs" role="navigation" aria-label="Áreas de logística">'+tabs.map(([x,y])=>B(y,'tab','data-tab="'+x+'" aria-current="'+(tab===x?'page':'false')+'"',tab===x)).join('')+'</div>'+
 (tab==='overview'?overview(s,v):tab==='operation'?operation(s,v):tab==='fuel'?fuelScreen(s,v):tab==='costs'?costsScreen(s,v):history(s,v))+
 (!s.vehicles.some(q=>/hilux/i.test(q.name))?'<div class="log-actions">'+B('Importar registros de 29/12/2026','seed')+'</div>':'');
 }catch(e){b.textContent='Não foi possível abrir a logística: '+e.message;}
}
API.render=draw;
function exportReport(s,v){
 const m=monthly(s,v,refMonth),g=gapSummary(s,v),rows=[['Relatório logístico',v.name,refMonth],['Indicador','Valor','Observação'],['Serviços complementares concluídos',m.services,'Não representam entrega comercial'],['Serviços não realizados',m.servicesFailed,'Ocorrências'],['Regime operacional',regimes[regime(v)],'Cadastro atual'],['Intervalos fora de controle',g.outside,'Sem reembolso'],['Km empresariais',m.emp,'Rotas encerradas no mês'],['Km particulares',m.priv,'Rotas encerradas no mês'],['Km entrega particular com taxa',m.allowanceKm,'Somente rota encerrada'],['Reembolso sugerido',m.allowanceKm?m.allowanceTotal:'A apurar','Não é despesa lançada'],['Km entrega particular sem taxa',m.allowanceMissingKm,'Pendente'],['Km entrega sem vínculo definido',m.ownershipUnknownKm,'Pendente'],['Km não classificados',m.unknown,'Rotas encerradas no mês'],['Lacunas acumuladas',g.total,'Desde o marco inicial'],['Leitura inicial do mês',m.opening??'Não informada',''],['Leitura final do mês',m.closing?.odo??'Não informada',''],['Km não conciliados no mês',m.monthGap??'A apurar','Requer leituras e ausência de rota cruzando mês'],['Entregas',m.deliveries,'Paradas entregues'],['Produtos entregues',m.products,''],['Desembolso combustível',m.paid,'Inclui tanque inicial'],['Litros abastecidos',m.liters,''],['Consumo dos ciclos fechados',m.cycleKm?m.cycleKm/m.cycleLiters:'A apurar','km/L'],['Custo/km medido',m.cycleKm?m.cycleCost/m.cycleKm:'A apurar','R$/km'],['Combustível estimado atribuído às rotas',m.est,'Valor estimado, R$'],['Custo de combustível medido atribuído',m.actual,'R$'],['Km sem custo calculável',m.missing,''],['Custo de combustível por entrega',m.deliveries&&m.deliveryFuel!=null?m.deliveryFuel/m.deliveries:'A apurar','R$; pode incluir estimativas'],['Custos complementares',m.extras,'Valores gerenciais'],['Mão de obra estimada',m.labKnown?m.lab:'A apurar',m.labKnown+' rotas com dados'],[],['Abastecimentos','Data','Odômetro','Combustível','Litros','Preço por litro','Valor pago','Tipo','Vínculo financeiro'],...m.fs.map(f=>[f.source||f.id,f.date,f.odo,f.fuel,f.liters,f.unitPrice,f.paid,f.full?'Completo':'Parcial',linkStatus(f)]),[],['Rotas','Classificação','Finalidade','Data saída','Horário saída','Odômetro inicial','Data retorno','Horário retorno','Odômetro final','Entregas','Produtos','Custo combustível (R$)','Natureza do custo','Horário aproximado'],...m.closed.map(t=>{const c=tripCost(s,v,t);return [t.source||t.id,types[t.type],t.purpose,t.startDate,t.startAt||'',t.startKm,t.endDate,t.endAt||'',t.endKm,t.stops.filter(z=>z.status==='delivered').length,t.stops.filter(z=>z.status==='delivered').reduce((n,z)=>n+z.quantity,0),c.total??'',c.label,t.endEstimated?'Sim':'Não informado / efetivo'];}),[],['Rateio dos ciclos fechados','Início km','Fim km','Custo empresa','Custo particular','Não classificado','Lacunas'],...m.monthlyCycles.map(c=>['Ciclo',c.start.odo,c.end.odo,c.allocation.business,c.allocation.private,c.allocation.unknown,c.allocation.gap])];
 const cell=x=>{const st=typeof x==='number'?String(x).replace('.',','):String(x??'');return '"'+(/^[=+@\-]/.test(st)&&typeof x!=='number'?"'"+st:st).replace(/"/g,'""')+'"';};
 download('Relatorio-logistico-'+v.code+'-'+refMonth+'.csv','\ufeff'+rows.map(r=>r.map(cell).join(';')).join('\r\n'),'text/csv;charset=utf-8');
}
function download(filename,contents,mime){const a=document.createElement('a'),url=URL.createObjectURL(new Blob([contents],{type:mime}));a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);}
function proof(t,z){const lines=['CKR COLCHÕES — REGISTRO OPERACIONAL DE ENTREGA','Rota: '+(t.source||t.id),'Cliente/parada: '+z.label,'Endereço: '+(z.address||'Não informado'),'Produtos entregues: '+z.quantity,'Chegada: '+dt(z.arrivedAt),'Conclusão: '+dt(z.completedAt),'Recebido por: '+(z.recipient||'Não informado'),'Vendas: '+(z.sales.map(x=>x.id).join(', ')||'Não vinculadas'),'Observação: '+(z.note||'—'),'Registro operacional, não constitui assinatura do destinatário ou documento fiscal.'];download('CKR-entrega-'+z.id.slice(0,8)+'.txt',lines.join('\r\n'),'text/plain;charset=utf-8');}
function action(q){
 const a=q.dataset.log,id=q.dataset.id,{s,v}=current(),getT=()=>findTrip(s,id),getStop=t=>t.stops.find(z=>z.id===q.dataset.stop)||fail('Parada não localizada.');
 if(!manager()&&!DRIVER_ACTIONS.has(a))fail('Acesso restrito à operação logística.');
 if(a.startsWith('driver'))return driverAction(q);
 switch(a){
 case 'close':$('log1604Dialog').close();return;
 case 'tab':tab=q.dataset.tab;showAll=false;draw();return;
 case 'operation':tab='operation';draw();return;
 case 'toggleall':showAll=!showAll;draw();return;
 case 'seed':if(!confirm('Importar os registros reais de 29/12/2026? O abastecimento e a rota serão registrados somente no módulo logístico. Confirme que ainda não foram cadastrados.'))return;selected=commit('Importação dos registros de 29/12/2026',x=>seed(x,newId));tab='overview';refMonth='2026-12';draw();toast('Registros iniciais importados.');return;
 case 'newvehicle':vehicleForm();return;
 case 'editvehicle':vehicleForm(v);return;
 case 'newfuel':fuelForm(v);return;
 case 'editfuel':fuelForm(v,s.fuel.find(f=>f.id===id&&active(f)));return;
 case 'voidfuel':voidRecord('fuel',s.fuel.find(f=>f.id===id&&active(f)));return;
 case 'start':if(activeTrip(s,v))fail('Já existe rota em andamento. Retome-a pela aba Rotas.');tripForm(v);return;
 case 'retro':tripForm(v,null,true);return;
 case 'edittrip':tripForm(v,getT());return;
 case 'end':endForm(getT());return;
 case 'voidtrip':voidRecord('trips',getT());return;
 case 'addstop':stopForm(getT());return;
 case 'addservice':serviceForm(getT());return;
 case 'editstop':{let t=getT();stopForm(t,getStop(t));return;}
 case 'finishstop':{let t=getT();stopForm(t,getStop(t),null,true);return;}
 case 'queue':stopForm(getT(),null,q.dataset.sale);return;
 case 'voidstop':{let t=getT(),z=getStop(t),why=prompt('Justifique o estorno da parada:');if(!text(why)||!confirm('Estornar esta parada somente na logística?'))return;commit('Estorno de parada',x=>{const trip=findTrip(x,t.id);const before=clone(trip.stops.find(a=>a.id===z.id));trip.stops=trip.stops.filter(a=>a.id!==z.id);return {tripId:t.id,before,after:null};},why);draw();toast('Parada estornada.');return;}
 case 'arrive':{let t=getT(),z=getStop(t);if(t.status!=='open'||z.status!=='pending')fail('Parada não está pendente.');dlg('Registrar chegada',F('arrivedKm','Odômetro na chegada (opcional)','number',z.arrivedKm,'min="'+t.startKm+'" step="1"'),'arrivestop',{tripId:t.id,stopId:z.id,new:true});return;}
 case 'move':{let t=getT(),z=getStop(t),i=t.stops.indexOf(z);if(t.status!=='open'||i===0||z.status!=='pending'||t.stops[i-1].status!=='pending')fail('Só é possível ordenar paradas ainda não iniciadas.');commit('Reordenação de paradas',x=>{const a=findTrip(x,t.id).stops;const before=a.map(q=>q.id);[a[i-1],a[i]]=[a[i],a[i-1]];return {tripId:t.id,before,after:a.map(q=>q.id)};});draw();return;}
 case 'proof':{let t=getT();proof(t,getStop(t));return;}
 case 'reading':readingForm(v);return;
 case 'editreading':readingForm(v,s.readings.find(q=>q.id===id&&active(q)));return;
 case 'voidreading':voidRecord('readings',s.readings.find(q=>q.id===id&&active(q)));return;
 case 'newcost':costForm(v);return;
 case 'editcost':costForm(v,s.costs.find(q=>q.id===id&&active(q)));return;
 case 'voidcost':voidRecord('costs',s.costs.find(q=>q.id===id&&active(q)));return;
 case 'export':exportReport(s,v);return;
 case 'print':W.print();return;
 default:return;
 }
}
function mount(){
 const b=$('log1604Body'),dialog=$('log1604Dialog');if(!b||!dialog)return;
 const safe=fn=>{try{if(can()){const er=$('logError1605');if(er){er.hidden=true;er.textContent='';}fn();}}catch(e){const er=$('logError1605');if(dialog.open&&er){er.hidden=false;er.textContent=e.message||'Erro no controle logístico.';er.scrollIntoView({block:'nearest',behavior:'smooth'});}else toast(e.message||'Erro no controle logístico.',true);}};
 b.addEventListener('click',e=>{const q=e.target.closest('[data-log]');if(q)safe(()=>action(q));});
 dialog.addEventListener('click',e=>{const q=e.target.closest('[data-log]');if(q)safe(()=>action(q));});
 dialog.addEventListener('close',()=>{editing=null;$('log1604DialogForm').replaceChildren();});
 $('log1604DialogForm').addEventListener('submit',e=>{e.preventDefault();safe(()=>registerForm(e.target));});
 $('log1604DialogForm').addEventListener('input',e=>{
  if(e.target.name==='saleIds'){for(const x of dialog.querySelectorAll('[data-log-alloc]'))if(x.dataset.logAlloc===e.target.value)x.hidden=!e.target.checked;}
  if(e.target.id==='logSaleSearch'){const x=e.target.value.toLowerCase();dialog.querySelectorAll('[data-sale-text]').forEach(a=>a.hidden=!a.dataset.saleText.includes(x));}
  if(['unitPrice','liters','paid'].includes(e.target.name)){const f=e.currentTarget,vals=asForm(f);if(vals.unitPrice&&vals.liters&&vals.paid)$('logFuelDiff').textContent='Valor calculado: '+moneyFmt(Number(vals.unitPrice)*Number(vals.liters))+' · Diferença: '+moneyFmt(Number(vals.paid)-Number(vals.unitPrice)*Number(vals.liters));}
 });
 b.addEventListener('change',e=>safe(()=>{if(e.target.id==='logVehicle'){selected=e.target.value;draw();}else if(e.target.id==='logMonth'){refMonth=e.target.value;draw();}}));
 b.addEventListener('input',e=>{if(e.target.id==='logQueueSearch'){const x=e.target.value.toLowerCase();$('logQueue').querySelectorAll('[data-sale-text]').forEach(a=>a.hidden=!a.dataset.saleText.includes(x));}});
 b.addEventListener('submit',e=>{if(!manager()||e.target.id!=='logFreight')return;e.preventDefault();safe(()=>{const a=asForm(e.target),dist=number(a.km,'quilometragem'),unit=number(a.unit,'custo/km'),hours=number(a.hours,'horas'),workers=number(a.workers,'pessoas',0,50,true),rate=number(a.rate,'custo/hora'),extras=number(a.extras,'outros custos'),margin=number(a.margin,'margem',0,99);const total=dist*unit+hours*workers*rate+extras;$('logFreightResult').textContent='Custo estimado: '+moneyFmt(total)+' · Preço para margem informada: '+moneyFmt(total/(1-margin/100))+' (sem impostos ou taxas adicionais, a menos que incluídos nos outros custos).';});});
 const panel=$('panel-logistica1604');
 new MutationObserver(()=>{if(dialog.open)dialog.close();if(!can()){b.replaceChildren();}else if(panel.classList.contains('active'))draw();}).observe(document.body,{attributes:true,attributeFilter:['data-ckr-role','data-ckr-user']});
 if(panel.classList.contains('active')&&can())draw();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);else mount();
})(typeof window==='undefined'?globalThis:window);
