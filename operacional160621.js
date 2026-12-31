/* Conceito release 160.6.2.2 — somente apresentação e navegação */
(()=>{'use strict';const $=id=>document.getElementById(id);
const reveal=window.ckrUIReveal;
window.ckrUIReveal=function(target){const node=typeof target==='string'?$(target):target;for(let d=node?.closest('details');d;d=d.parentElement?.closest('details'))d.open=true;return reveal?.call(this,target);};
const hideZeros=$('dreHideZeros622');if(hideZeros){const sync=()=> $('dreCorpo')?.closest('table')?.classList.toggle('ux622-hide-zero',hideZeros.checked);hideZeros.addEventListener('change',sync);sync();}
// Open original live form and action; roles and validation remain in the original handlers.
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-ux621-reveal],[data-ux621-open],[data-ux621-log]');if(!b)return;
 if(b.dataset.ux621Reveal){const x=$(b.dataset.ux621Reveal);if(!x)return;window.ckrUIReveal(x);x.scrollIntoView({block:'start',behavior:'smooth'});x.querySelector('input:not([hidden]):not([disabled]),select:not([hidden]):not([disabled])')?.focus({preventScroll:true});return;}
 if(typeof hasFullAccess!=='function'||!hasFullAccess())return;
 if(b.dataset.ux621Open){requestAnimationFrame(()=>{if($('panel-financeiro')?.classList.contains('active'))$(b.dataset.ux621Open)?.click();});return;}
 if(b.dataset.ux621Log){requestAnimationFrame(()=>{const p=$('panel-logistica1604');if(!p?.classList.contains('active'))return;const overview=p.querySelector('[data-tab=overview]');if(overview)overview.click();const active=p.querySelector('.log-banner [data-log=operation]');(active||p.querySelector('[data-log=start]'))?.click();});}
});
// Active submenu remains expanded when navigating from shortcuts or the central.
const nav=$('sidebar');if(nav){const sync=()=>{const link=nav.querySelector('.nav-link.active:not([hidden])');const more=link?.closest('.ux621-nav-more');if(more&&!more.open)more.open=true;};new MutationObserver(sync).observe(nav,{subtree:true,attributes:true,attributeFilter:['class','hidden']});sync();}
// Show meaningful existing optional values during editing instead of hiding them.
const sale=$('formVenda');function saleDetails(){if(!sale)return;const obs=$('vendaObs');if(obs?.value.trim())obs.closest('details')?.setAttribute('open','');}
if(sale){sale.addEventListener('reset',()=>{for(const d of sale.querySelectorAll('.ux621-form-more'))d.open=false;});const observer=new MutationObserver(()=>{if(['vendaEdicaoAviso','vendaOrcAviso','vendaEncAviso'].some(id=>$(id)&&!$(id).hidden))requestAnimationFrame(saleDetails);});for(const id of ['vendaEdicaoAviso','vendaOrcAviso','vendaEncAviso']){const node=$(id);if(node)observer.observe(node,{attributes:true,attributeFilter:['hidden','style']});}}
// Keep native HTML validation focusable in disclosures.
document.addEventListener('invalid',e=>{for(let d=e.target.closest?.('details');d;d=d.parentElement?.closest('details'))d.open=true;},true);
// Hide only rows that explicitly show a zero count, never warnings or unavailable data.
const alerts=$('execAlertRows');if(alerts){const b=document.createElement('button');b.type='button';b.className='button button-light ux621-alert-more';b.setAttribute('aria-controls','execAlertRows');let expanded=false;function sync(){let zeros=0;for(const r of alerts.querySelectorAll('.exec-alert-row')){const action=r.querySelector('button');if(!action)continue;const zero=!r.classList.contains('urgent')&&/^0\s*→?$/.test(action.textContent.trim());action.dataset.ux621Zero=String(zero);if(zero)zeros++;}alerts.classList.toggle('ux621-hide-neutral',!expanded&&zeros>0);b.hidden=!zeros;b.textContent=expanded?'Ocultar itens zerados':'Mostrar itens sem pendência ('+zeros+')';b.setAttribute('aria-expanded',String(expanded));}b.onclick=()=>{expanded=!expanded;sync();};alerts.after(b);new MutationObserver(sync).observe(alerts,{childList:true,subtree:true});sync();}
// The original sorting/pagination handles responsive card labels; enable cards for cash statement only.
const ped=$('pedAgendaDe')?.closest('.form-grid');
if(ped){
 ped.classList.add('ux621-filter-grid');
 const wrap=document.createElement('details'),sum=document.createElement('summary');wrap.className='ux621-agenda-filters';wrap.open=matchMedia('(min-width:761px)').matches;wrap.append(sum);ped.before(wrap);wrap.append(ped);
 // Search remains always visible even if advanced filters are closed.
 const search=$('pedAgendaBusca')?.closest('label');if(search){wrap.after(search);search.style.marginBottom='10px';}
 const update=()=>{const format=v=>v?String(v).split('-').reverse().join('/'):'—';const status=$('pedAgendaStatus'),origin=$('pedAgendaOrigem');sum.textContent='Filtros · '+format($('pedAgendaDe')?.value)+' a '+format($('pedAgendaAte')?.value)+(status?.value&&status.value!=='todos'?' · '+status.selectedOptions[0]?.textContent:'')+(origin?.value&&origin.value!=='todos'?' · '+origin.selectedOptions[0]?.textContent:'');};
 ped.addEventListener('change',update);wrap.addEventListener('toggle',update);update();
}
})();
