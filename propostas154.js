/* Conceito v154: funções puras para propostas. */
(function(){'use strict';
const cent=v=>Math.round(Number(v)*100), round=v=>cent(v)/100;
function allocate(rows,total){const T=cent(total),weights=rows.map(x=>x.gift154?0:cent(x.weight??(x.quantity*x.price)));const sum=weights.reduce((a,b)=>a+b,0);if(!Number.isSafeInteger(T)||T<0||weights.some(v=>!Number.isSafeInteger(v)||v<0)||(!sum&&T))throw Error('Distribuição monetária inválida.');if(!sum)return rows.map(()=>0);let a=0,b=0;return weights.map(w=>{a+=w;const next=Math.round(T*a/sum),v=next-b;b=next;return v/100;});}
function plan(items,planFn,estimate=false){const ready=[],idx=[];for(const [i,x] of items.entries()){if(!Number.isInteger(x.quantity)||x.quantity<1||!Number.isFinite(x.price)||x.price<0||(x.gift154?x.price!==0:x.price<=0))return null;if(x.supply154==='order'){if(!estimate||!Number.isFinite(x.estimate154)||x.estimate154<=0)return null;}else{ready.push(x);idx.push(i);}}const p=ready.length?planFn(ready):[];if(!p||p.some(x=>!Number.isFinite(x.cost)||x.cost<=0))return null;const result=items.map(x=>x.supply154==='order'?{cost:round(x.quantity*x.estimate154),estimated:true}:null);idx.forEach((i,j)=>result[i]=p[j]);return result;}
// Apresentação apenas: não altera a distribuição efetiva dos recebíveis.
function installmentLabel(amount,n,format){const cents=cent(amount);if(!Number.isSafeInteger(cents)||cents<0||!Number.isInteger(n)||n<2)return '';return `${n}x de ${cents%n?'aprox. ':''}${format(Math.round(cents/n)/100)}`;}
function supply(quantity,free,manual){return manual==='order'?'order':manual==='ready'?'ready':Number(quantity)>Number(free)||Number(free)<=0?'order':'ready';}
// Cada alternativa é uma escolha independente. A procura representa o máximo por produto, não a soma de escolhas mutuamente exclusivas.
function alternativeDemand(options){const max=new Map();for(const c of options){const local=new Map();for(const it of c.items||[]){if(it.supply154!=='order'||!it.groupKey)continue;const old=local.get(it.groupKey);local.set(it.groupKey,{...it,quantity:(old?.quantity||0)+Number(it.quantity)});}for(const [key,it] of local)if(!max.has(key)||max.get(key).quantity<it.quantity)max.set(key,it);}return [...max.values()];}
function optionRange(options,format){const values=options.map(c=>Number(c.total)).filter(Number.isFinite);if(!values.length)return '—';const lo=Math.min(...values),hi=Math.max(...values);return lo===hi?format(lo):format(lo)+' a '+format(hi);}
window.ckr154={allocate,plan,installmentLabel,supply,alternativeDemand,optionRange};
})();
