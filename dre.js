/* Conceito release 160.6.2.2 */
'use strict';
// Conceito: DRE — Demonstração do Resultado do Exercício, por período (De / Para).
// Competência: despesas pagas no mês seguinte entram no mês anterior (ver DEFER).
// Fontes: vendas (movimentos 'venda' ativos), serviços e despesas (painel Despesas).
// CMV = sempre o custo real gravado na venda (o crédito retido com a fábrica é ativo: aparece só como linha informativa).
// Simples Nacional = apuração por COMPETÊNCIA do painel Impostos (notas e ajuste de DAS), independentemente da quitação. Despesa de pagamento do DAS não duplica o resultado.
// Cada despesa pode ter um item do catálogo (x.itemId): o item define a linha da DRE e a competência padrão. As palavras-chave ficam só como reserva.
// Usa as funções e dados do app.js (data, money, saveData, localDateKey, todayISO, esc, fold, toast, PM, ...).
(function(){
const $=x=>document.getElementById(x), r2=n=>Math.round(Number(n||0)*100)/100;
const exps=()=>data.expenses||(data.expenses=[]);
const inR=(k,s,e)=>!!k&&(!s||k>=s)&&(!e||k<=e);
const signed=v=>(v<0?'−':'')+money(Math.abs(v));
const pct=(v,d=1)=>Number(v||0).toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d})+'%';
const numN=v=>(v===undefined||v===null||v==='')?NaN:Number(v);

// ---------- linhas da DRE que recebem despesas lançadas ----------
// [chave, rótulo, grupo]. O grupo define em qual bloco da DRE a linha aparece.
const LINES=[
 ['devolucoes','Devoluções','ded'],
 ['simples','Simples Nacional (competência)','ded'],
 ['comissao','Comissão','vend'],['salariosOp','Salários (OP)','vend'],['frete','Frete','vend'],['fgtsOp','FGTS (OP)','vend'],
 ['agua','Água e Esgoto','fixa'],['aluguel','Aluguel','fixa'],['contabeis','Serviços Contábeis','fixa'],['fgtsF','FGTS (F)','fixa'],
 ['energia','Energia','fixa'],['telefone','Telefone e Internet','fixa'],['propaganda','Propaganda e Publicidade','fixa'],['gps','Previdência — encargos e histórico','fixa'],
 ['nfce','Solução NF-CE','fixa'],['iptu','IPTU/TMRSD','fixa'],['material','Material de consumo','fixa'],['salariosF','Salários (F)','fixa'],
 ['servprof','Serviços Profissionais Contra.','fixa'],['outras','Outras despesas operacionais','fixa'],
 ['combustivel','Combustível e manutenção (base operacional)','fixa'],
 ['operVariavel','Outras despesas operacionais variáveis','var'],
 ['multas','Multas e penalidades operacionais','event'],['eventuais','Outras despesas operacionais eventuais','event'],
 ['rendimentos','Rendimentos de Aplicação Fin.','div'],['jurosAtivos','Juros Ativos','div'],['despBancarias','Despesas Bancárias','div'],
 ['jurosPassivos','Juros Passivos','div'],['descontosConc','Descontos Concedidos','div'],
 ['retiradasSocios','Retiradas particulares dos sócios (fora do resultado)','x'],
 ['ignorar','Não entra na DRE (já contado em outra linha)','x']
];
const LBL=Object.fromEntries(LINES.map(l=>[l[0],l[1]]));
const GROUPS=[['ded','Deduções'],['vend','Despesas de vendas'],['fixa','Despesas operacionais — base normal'],['var','Despesas operacionais variáveis'],['event','Despesas operacionais eventuais'],['div','Resultado financeiro e outras receitas/despesas'],['x','Outros']];
window.ckrDreLines=LINES;window.ckrDreGroups=GROUPS;   // usados pelo catálogo de itens (despesas.js)
// Classificação automática pela categoria + descrição (a ordem importa: o primeiro que casar vale).
const RULES=[
 ['ignorar',/parcelamento.*(imposto|tribut|simples|refis)|\brefis\b/],
 ['devolucoes',/devolu/],
 ['descontosConc',/desconto.*conced|conced.*desconto/],
 ['rendimentos',/rendimento|aplicacao|\bcdb\b|renda fixa/],
 ['jurosAtivos',/juros (ativo|recebido)|juros a receber/],
 ['multas',/multa.*(transito|ford|veiculo)|multas e penalidades|penalidade.*(transito|operacional)/],
 ['jurosPassivos',/juros|multa|\bmora\b|emprestimo|financiamento/],
 ['simples',/simples nacional/],
 ['despBancarias',/tarifa|bancari|\bted\b|\bdoc\b|anuidade|manutencao de conta/],
 ['comissao',/comiss/],
 ['fgtsOp',/fgts.*(\(op\)|\bop\b|vend)/],
 ['fgtsF',/fgts/],
 ['salariosOp',/(salar|folha|ordenado).*(\(op\)|\bop\b)|vendedor/],
 ['salariosF',/salar|folha|pro.?labore|\b13o\b|ferias|decimo/],
 ['frete',/frete|entrega|motoboy|transportad/],
 ['agua',/agua|esgoto|cagece|saneamento/],
 ['aluguel',/alugue|locacao/],
 ['contabeis',/contab|contador/],
 ['energia',/energia|\bluz\b|\benel\b|coelce/],
 ['telefone',/telefon|internet|celular|\bvivo\b|\bclaro\b|\btim\b|\boi\b|wi.?fi/],
 ['propaganda',/propaganda|publicidade|anuncio|marketing|instagram|facebook|google ads|divulg/],
 ['gps',/\bgps\b|\binss\b|previdenc/],
 ['nfce',/nf.?c.?e|\bnfe\b|nota fiscal|emissor|solucao nf/],
 ['iptu',/iptu|tmrsd|taxa de lixo|alvara/],
 ['servprof',/servico.*(profission|contrat|terceir)|profission|contratad|terceiriz|consultoria|assessoria|freela/],
 ['material',/material|limpeza|escritorio|papelaria|consumo/]
];
function autoLine(x){
 const t=fold([x.category,x.description].join(' '));
 for(const [k,re] of RULES)if(re.test(t))return k;
 return 'outras';
}
// Catálogo de itens de despesa (criado em despesas.js): cada item define a linha da DRE e a competência padrão.
const cat=()=>Array.isArray(data.expenseCatalog)?data.expenseCatalog:[];
const itemOf=x=>(x&&x.itemId)?(cat().find(i=>i.id===x.itemId)||null):null;
// Linha automática: a do item do catálogo; sem item, as palavras-chave (reserva para despesas antigas).
const autoLineOf=x=>{if(x.account153&&LBL[x.account153.line])return x.account153.line;const it=itemOf(x);return(it&&LBL[it.line])?it.line:autoLine(x);};
// Prioridade: 1) escolha manual na DRE, 2) item do catálogo, 3) palavras-chave.
const ret610=x=>['it16061_inss_emp','it16061_inss_pro','it16061_darf_ret'].includes(x?.itemId);
const lineOf=x=>ret610(x)?'ignorar':(x.dre&&LBL[x.dre])?x.dre:autoLineOf(x);
window.ckrEhRetiradaSocio=x=>!!x&&lineOf(x)==='retiradasSocios';
// Apropriação por competências inteiras: uma despesa original, sem criar pagamentos.
const monthOK=m=>/^\d{4}-(0[1-9]|1[0-2])$/.test(String(m||''));
const allocLine=k=>LINES.some(l=>l[0]===k&&l[2]==='fixa');
function schedule(amount,start,months){
 const n=Number(months), cents=Math.round(Number(amount)*100);
 if(!monthOK(start)||!Number.isInteger(n)||n<2||n>120||!Number.isSafeInteger(cents)||cents<n)return [];
 const [y,m]=start.split('-').map(Number);if(y<1000||y>9999||y+Math.floor((m-1+n-1)/12)>9999)return [];
 const q=Math.floor(cents/n),rem=cents%n;let left=cents;
 return Array.from({length:n},(_,i)=>{const j=m-1+i,month=String(y+Math.floor(j/12))+'-'+String(j%12+1).padStart(2,'0'),part=q+(i<rem?1:0);left-=part;return {month,date:month+'-01',amount:part/100,remaining:left/100};});
}
window.ckrApropriacaoCronograma=schedule;
window.ckrApropriacaoLinhaPermitida=allocLine;
function expenseSchedule(x){
 if(!x.appropriation)return [];
 if(x.status!=='pago'||x.recurring||!allocLine(lineOf(x)))return [];
 return schedule(x.amount,x.appropriation.start,x.appropriation.months);
}
window.ckrDespesaApropriacoes=expenseSchedule;
const isFine=x=>/multa|penalidade/.test(fold([itemOf(x)?.name,x.description,x.note].join(' ')))&&fold(x.category||'')==='operacionais';
const fixedKeys=()=>LINES.filter(l=>l[2]==='fixa').map(l=>l[0]).concat(['salariosOp','fgtsOp']);

// ---------- competência ----------
// Despesas lançadas pela data do PAGAMENTO, mas que se referem ao mês anterior (conta de luz, contador, internet...),
// entram na DRE do mês anterior. Para mudar quais linhas fazem isso, edite a lista abaixo.
// Em cada despesa dá para escolher manualmente: "Mês do pagamento" ou "Mês anterior".
const DEFER=['contabeis','telefone','energia','agua','gps','fgtsF','fgtsOp','simples'];   // só vale para despesas SEM item do catálogo (o item traz a sua competência padrão)
function prevMonthDate(iso){
 const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso||''));if(!m)return iso;
 let y=+m[1],mo=+m[2]-1;const dia=+m[3];
 if(mo<1){mo=12;y--;}
 const ult=new Date(y,mo,0).getDate();
 return `${y}-${String(mo).padStart(2,'0')}-${String(Math.min(dia,ult)).padStart(2,'0')}`;
}
// Data-base da competência: data do pagamento (quando a despesa já está paga) ou data da despesa.
const baseDate=x=>(x.status==='pago'&&x.paidDate)?x.paidDate:x.date;
const compAuto=x=>{if(x.account153?.comp)return x.account153.comp;const it=itemOf(x);if(it&&(it.comp==='ant'||it.comp==='pag'))return it.comp;return DEFER.includes(lineOf(x))?'ant':'pag';};
window.ckr153Snapshot=x=>({line:lineOf(x),comp:compAuto(x),name:x.description||'',category:x.category||'',date:compDate(x)});
const compMode=x=>(x.dreComp==='ant'||x.dreComp==='pag')?x.dreComp:compAuto(x);
// 1º: o mês de competência gravado na despesa (campo editável); 2º: escolha antiga "mês do pagamento / mês anterior"; 3º: padrão do item.
function compDate(x){
 const base=baseDate(x);
 if(/^\d{4}-\d{2}$/.test(x.compMonth||'')){
  const y=+x.compMonth.slice(0,4),m=+x.compMonth.slice(5,7),d=+String(base||'').slice(8,10)||1,last=new Date(y,m,0).getDate();
  return `${x.compMonth}-${String(Math.min(d,last)).padStart(2,'0')}`;
 }
 if(x.account153?.date&&!x.dreComp)return x.account153.date;
 return compMode(x)==='ant'?prevMonthDate(base):base;
}
const COMP_LBL={pag:'Mês do pagamento',ant:'Mês anterior'};

// ---------- cálculo ----------
// Permite reconhecimento por competências inteiras ao usar DAS registrado como fonte auxiliar (na ausência de notas).
function mesInteiro(mes,s,e){
 const y=+mes.slice(0,4),m=+mes.slice(5,7),ini=`${mes}-01`,fim=localDateKey(new Date(y,m,0));
 return (!s||s<=ini)&&(!e||e>=fim);
}
function compute(s,e){
 const C={gross:0,desc:0,cmv:0,credFab:0,fee:0,sem:0,vendasQtd:0};
 const vendas=new Set();
 data.movements.forEach(m=>{
  if(m.type!=='venda'||m.canceled||!inR(localDateKey(m.date),s,e))return;
  const k=m.saleId||m.id,t=Number(m.total||0),qty=Number(m.quantity||0),unit=numN(m.unitPrice);
  let gross=Number.isFinite(unit)?r2(unit*qty):t;if(gross<t)gross=t;
  C.gross+=gross;C.desc+=gross-t;vendas.add(k);
  C.fee+=Number(m.fee||0);
  C.credFab+=Number(m.factoryCredit||0);   // só informativo (ativo): não entra no CMV nem no resultado
  const c=numN(m.costTotal);
  if(Number.isFinite(c)&&c>=0){C.cmv+=c;if(qty>0&&c===0)C.sem++;}else C.sem++;   // CMV = custo real do produto (PEPS) gravado na venda
 });
 C.vendasQtd=vendas.size;
 // receitas de serviços (janela "Serviço"): entram como receita; a taxa do cartão vai para a despesa com taxa de cartão
 C.servico=0;
 (typeof window.ckrServicos==='function'?window.ckrServicos():[]).forEach(sv=>{if(!inR(localDateKey(sv.date),s,e))return;C.servico+=Number(sv.amount||0);C.fee+=Number((sv.payment||{}).fee||0);C.credFab+=Number((sv.payment||{}).factoryCredit||0);});   // serviço não tem CMV; o crédito da fábrica do serviço também é só informativo
 // despesas lançadas (pela data de competência)
 const L={};LINES.forEach(l=>L[l[0]]=0);
 const itens=[],dasPend=[],dasPago={},dasRegistrados={},dasParc={},apropriacoes=[],apropriacoesInvalidas=[];
 (window.ckr153EconomicRows?.(data)||exps()).forEach(x=>{
  if(x.forecast===true||x.canceled===true)return; // previsões não entram na DRE
  if(x.appropriation){
   const parts=expenseSchedule(x),k=lineOf(x);
   if(parts.length){
    const selected=parts.filter(p=>inR(p.date,s,e)),v=r2(selected.reduce((n,p)=>n+p.amount,0));
    if(selected.length){L[k]+=v;itens.push({x,k,v,cd:selected[0].date,apropr:selected});}
    if(selected.length||((!e||parts[0].date<=e)&&(!s||parts[parts.length-1].date>=s)))apropriacoes.push({id:x.id,description:x.description,total:Number(x.amount),start:parts[0].month,end:parts[parts.length-1].month,amount:v,remaining:r2(parts.filter(p=>e&&p.date>e).reduce((n,p)=>n+p.amount,0))});
    return;
   }
   apropriacoesInvalidas.push(x.description||x.id); // preserva cálculo normal e avisa, não esconde despesa inválida
  }
  const cd=lineOf(x)==='retiradasSocios'?(x.status==='pago'?(x.paidDate||x.date):x.date):compDate(x);
  if(!inR(cd,s,e))return;
  const k=lineOf(x),v=Number(x.amount||0);
  if(k==='simples'){
   // O pagamento/conta a pagar do DAS controla a QUITAÇÃO, não é uma segunda despesa.
   // Recorrência automática pendente é apenas previsão, não comprovação de DAS apurado.
   const mes=String(cd||'').slice(0,7);
   if(x.recurring===true&&x.status!=='pago'){
    itens.push({x,k,v,cd,fora:'previsão automática de DAS, sem efeito na DRE'});
    return;
   }
   if(/^\d{4}-\d{2}$/.test(mes)){
    const a=dasRegistrados[mes]||(dasRegistrados[mes]={pago:0,pendente:0,qtde:0});
    a.qtde++;
    if(x.status==='pago'){
     a.pago=r2(a.pago+v);
     dasPago[mes]=r2((dasPago[mes]||0)+v);
    }else{
     a.pendente=r2(a.pendente+v);
     dasPend.push(v);
    }
   }
   itens.push({x,k,v,cd,fora:'DAS em Contas a Pagar/Caixa; competência calculada separadamente na DRE'});
   return;
  }
  if(k==='retiradasSocios'){L[k]+=x.status==='pago'?v:0;itens.push({x,k,v,cd,fora:'retirada particular dos sócios, fora do resultado'});return;}
  L[k]+=v;itens.push({x,k,v,cd});
 });
 // MC-064: saídas não comerciais, custo PEPS sem desembolso e sem receita.
 const stockExits={retirada:0,brinde:0,doacao:0,avaria:0,extravio:0,consumo:0,inventario:0};
 for(const m of data.movements||[]){if(m.type!=='saida_nao_comercial'||m.canceled||!inR(localDateKey(m.date),s,e)||!Object.hasOwn(stockExits,m.reason1581))continue;const v=Number(m.costTotal);if(!Number.isFinite(v)||v<0)continue;stockExits[m.reason1581]+=v;}
 // Retirada patrimonial fora do resultado; outras saídas reconhecidas pelo custo, sem CMV de vendas.
 const exitEvent=r2(stockExits.doacao+stockExits.avaria+stockExits.extravio+stockExits.inventario);
 const exitVend=r2(stockExits.brinde),exitVar=r2(stockExits.consumo);
 // Rendimentos líquidos efetivamente creditados na reserva: receita financeira, não aporte.
 const rendReserva=r2((data.cashLedger||[]).filter(x=>x.kind==='rendimento'&&x.account==='reserva'&&Number(x.amount)>0&&inR(/^\d{4}-\d{2}-\d{2}$/.test(String(x.date))?x.date:localDateKey(x.date),s,e)).reduce((n,x)=>n+Number(x.amount),0));
 L.rendimentos=r2(L.rendimentos+rendReserva);
 // Fonte prioritária: a apuração do painel Impostos, inclusive correções manuais salvas.
 // A apuração é independente de a guia ter sido paga ou não.
 const sn=typeof window.ckrSimplesPeriodo==='function'?window.ckrSimplesPeriodo(s,e):{total:0,meses:[]};
 const simplesFonte={};
 let totalSimples=0;
 (sn.meses||[]).forEach(m=>{
  const valor=r2(Number(m.valor||0));
  simplesFonte[m.mes]={valor,origem:m.ajustado?'ajuste em Impostos':'apuração em Impostos',parcial:!!m.parcial};
  totalSimples+=valor;
 });
 // Compatibilidade: se NÃO houver notas/apuração para a competência, um DAS real
 // individualmente lançado (não uma recorrência projetada) pode ser base provisória.
 // Nunca somar esse DAS sobre a apuração já existente: evita dupla dedução.
 const extras=new Set([...Object.keys(dasRegistrados),
  ...Object.keys(data.taxAdj||{}).filter(k=>/^\d{4}-\d{2}$/.test(k))]);
 extras.forEach(mes=>{
  if(simplesFonte[mes]||!mesInteiro(mes,s,e))return;
  const manual=(data.taxAdj||{})[mes],a=dasRegistrados[mes]||{pago:0,pendente:0};
  let valor=0,origem='';
  if(manual!==null&&manual!==undefined&&manual!==''&&Number.isFinite(Number(manual))&&Number(manual)>=0){
   valor=r2(Number(manual));origem='ajuste salvo em Impostos, sem notas cadastradas';
  }else if(a.pago>0.004){
   valor=r2(a.pago);origem='DAS quitado, sem notas cadastradas';
  }else if(a.pendente>0.004){
   valor=r2(a.pendente);origem='DAS pendente individual, sem notas cadastradas';
  }
  if(origem){simplesFonte[mes]={valor,origem,parcial:false};totalSimples+=valor;}
 });
 L.simples=r2(totalSimples);
 const R={};
 R.gross=r2(C.gross);R.servico=r2(C.servico);R.rec=r2(R.gross+R.servico);
 R.dev=r2(L.devolucoes);R.simples=r2(L.simples);R.desc=r2(C.desc);R.ded=r2(R.dev+R.simples+R.desc);
 R.liq=r2(R.rec-R.ded);
 R.faturamento=r2(R.rec-R.desc-R.dev);
 R.loanVariance15912=Number(window.ckrLoans15912?.variance(data,s,e)||0);R.cmv=r2(C.cmv+R.loanVariance15912);R.credFab=r2(C.credFab);
 R.bruto=r2(R.liq-R.cmv);
 R.taxa=r2(C.fee);
 R.vend=r2(L.comissao+L.salariosOp+L.frete+L.fgtsOp+R.taxa+exitVend);R.stockExits=stockExits;
 const fixas=LINES.filter(l=>l[2]==='fixa').map(l=>l[0]);
 R.fixas=r2(fixas.reduce((n,k)=>n+L[k],0));
 R.variaveis=r2(L.operVariavel+exitVar);
 R.eventuais=r2(L.multas+L.eventuais+exitEvent);
 R.folhaVendas=r2(L.salariosOp+L.fgtsOp);
 R.baseFixa=r2(R.fixas+R.folhaVendas);
 R.operNormal=r2(R.bruto-R.vend-R.fixas-R.variaveis);
 R.oper=r2(R.operNormal-R.eventuais);
 R.financeiro=r2(L.rendimentos+L.jurosAtivos-L.despBancarias-L.jurosPassivos);
 R.divers=r2(R.financeiro-L.descontosConc);
 R.res=r2(R.oper+R.divers);
 R.margemGerencial=R.faturamento>0?r2(100*R.res/R.faturamento):null;
 R.margemContabil=R.liq>0?r2(100*R.res/R.liq):null;
 R.rendReserva=rendReserva;R.L=L;R.itens=itens;R.sem=C.sem;R.vendasQtd=C.vendasQtd;R.meses=sn.meses;R.ignorado=r2(L.ignorar);R.retiradasSocios=r2(L.retiradasSocios);
 R.apropriacoes=apropriacoes;R.apropriacoesInvalidas=apropriacoesInvalidas;R.dasPago=dasPago;R.dasParc=dasParc;R.dasPend=dasPend;R.simplesFonte=simplesFonte;
 // Conferência gerencial: notas da aba Impostos podem não coincidir com as vendas
 // devido a diferença de competência, vendas sem nota ou ajustes fiscais.
 const notas=Array.isArray(data.taxNotes)?data.taxNotes.filter(n=>n&&n.fiscalStatus!=='cancelada'):[];
 R.baseNotas=r2(notas.filter(n=>inR(String(n.date||''),s,e)).reduce((n,x)=>n+Number(x.value||0),0));
 R.diferencaBase=r2((R.rec-R.desc-R.dev)-R.baseNotas);
 const returns=data.movements.filter(m=>m.type==='devolucao'&&!m.canceled&&inR(localDateKey(m.date),s,e));
 R.devMov=r2(returns.reduce((n,m)=>n+Number(m.total||0),0));
 R.devCount=returns.length;
 R.finesReview=itens.filter(o=>!o.fora&&isFine(o.x)&&o.k!=='multas'&&o.k!=='eventuais');
 R.noCatalog=itens.filter(o=>!itemOf(o.x)).length;
 R.otherNormal=r2(L.outras);
 R.pending=r2(itens.filter(o=>!o.fora&&o.k!=='ignorar'&&o.x.status!=='pago').reduce((n,o)=>n+o.v,0));
 return R;
}

// Consulta de leitura para a Visão Geral: a mesma DRE usada na tela financeira.
window.ckr153DreDetail=(s,e)=>compute(s,e);
window.ckrDreResumoPeriodo=function(inicio,fim){
 const R=compute(inicio,fim);
 return {receitaBruta:R.rec,descontos:R.desc,devolucoes:R.dev,receitaLiquida:R.liq,
   faturamento:R.faturamento,lucro:R.res,cmv:R.cmv,despesasOperacionais:r2(R.fixas+R.variaveis+R.eventuais),despesasVendas:R.vend,resultadoBruto:R.bruto,
   despesasFixas:R.baseFixa,despesasEventuais:R.eventuais,despesasOperacionaisVariaveis:R.variaveis,resultadoOperacional:R.oper,resultadoOperacionalNormal:R.operNormal,resultadoFinanceiro:R.financeiro,
   apropriacoes:R.apropriacoes,rendimentosReserva:R.rendReserva,retiradasSocios:R.retiradasSocios,margem:R.margemGerencial,margemGerencial:R.margemGerencial,margemContabil:R.margemContabil,vendas:R.vendasQtd,semCusto:R.sem};
};

// API SOMENTE LEITURA v117 — fonte única de despesas fixas do ponto de equilíbrio.
// Reaproveita compute() da DRE para manter competência e critérios idênticos.
window.ckrDrePontoEquilibrioPeriodo=function(inicio,fim){
 const R=compute(inicio,fim);
 const keys=fixedKeys();
 const lines=LINES.filter(l=>keys.includes(l[0])).map(l=>({key:l[0],name:l[1],value:r2(R.L[l[0]]||0)}));
 const bases=R.itens.filter(it=>!it.fora&&keys.includes(it.k));
 return {
   fixed:R.baseFixa,lines,registeredFixedCount:bases.length,operatingVariable:R.variaveis,eventualExpenses:R.eventuais,unreviewedOther:R.otherNormal,
   salesCommission:r2(R.L.comissao||0),sellingFreight:r2(R.L.frete||0),
   salesPayroll:r2((R.L.salariosOp||0)+(R.L.fgtsOp||0)),
   financialExpenses:r2((R.L.despBancarias||0)+(R.L.jurosPassivos||0)+(R.L.descontosConc||0)),
   serviceRevenue:r2(R.servico||0),
   warnings:[],periodStart:inicio,periodEnd:fim
 };
};

// ---------- montagem da tabela ----------
function rows(R){
 const L=R.L,out=[];
 const head=(label,val)=>out.push({t:'head',label,val});
 const sub=(label,val,key)=>out.push({t:'sub',label,val,key});
 const tot=(label,val)=>out.push({t:'total',label,val});
 head('(+) Receita de vendas',R.rec);
 sub('Receita com vendas',R.gross);sub('Venda de serviço',R.servico);
 head('(−) Deduções',R.ded);
 sub('Devoluções',R.dev);sub('Simples Nacional',R.simples);sub('Descontos e Abatimentos',R.desc);
 tot('(=) Receita Líquida',R.liq);
 head('(−) CMV',R.cmv);if(R.loanVariance15912){sub('CMV reconhecido nas vendas',r2(R.cmv-R.loanVariance15912));sub('Diferença gerencial de reposição de empréstimos',R.loanVariance15912);}
 tot('(=) Lucro Bruto',R.bruto);
 head('(−) Despesa de Vendas',R.vend);
 ['comissao','salariosOp','frete','fgtsOp'].forEach(k=>sub(LBL[k],L[k],k));
 sub('Despesa com taxa de cartão',R.taxa);if(R.stockExits.brinde)sub('Brindes — baixa não comercial',R.stockExits.brinde);
 head('(−) Despesas operacionais — base normal',R.fixas);
 LINES.filter(l=>l[2]==='fixa').forEach(l=>sub(l[1],L[l[0]],l[0]));
 head('(−) Despesas operacionais variáveis',R.variaveis);
 sub(LBL.operVariavel,L.operVariavel);if(R.stockExits.consumo)sub('Consumo interno de estoque',R.stockExits.consumo);
 tot('(=) Resultado operacional antes dos eventuais',R.operNormal);
 head('(−) Despesas operacionais eventuais',R.eventuais);
 sub(LBL.multas,L.multas);sub(LBL.eventuais,L.eventuais);for(const [k,n] of [['doacao','Doações'],['avaria','Avarias'],['extravio','Extravios'],['inventario','Divergências de inventário']])if(R.stockExits[k])sub(n+' — baixa de estoque',R.stockExits[k]);
 tot('(=) Resultado operacional após eventuais',R.oper);
 head('(+/−) Resultado financeiro',R.financeiro);
 sub('(+) '+LBL.rendimentos,L.rendimentos);sub('(+) '+LBL.jurosAtivos,L.jurosAtivos);
 sub('(−) '+LBL.despBancarias,L.despBancarias);sub('(−) '+LBL.jurosPassivos,L.jurosPassivos);
 head('(−) Outras despesas — descontos concedidos',L.descontosConc);
 sub(LBL.descontosConc,L.descontosConc);
 tot('(=) Lucro/Prejuízo',R.res);
 out.push({t:'info',label:'Informativo: retiradas particulares dos sócios pagas (fora do resultado)',val:R.retiradasSocios});
 if(R.stockExits.retirada)out.push({t:'info',label:'Informativo: retiradas de mercadoria dos sócios (fora do resultado, sem caixa)',val:R.stockExits.retirada});
 out.push({t:'info',label:'Informativo: crédito retido com a fábrica no período (ativo, fora do resultado)',val:R.credFab});
 return out;
}

// ---------- tela ----------
function monthRange(off){
 const n=new Date(),a=new Date(n.getFullYear(),n.getMonth()+off,1),b=new Date(a.getFullYear(),a.getMonth()+1,0);
 return [localDateKey(a),localDateKey(b)];
}
function setPreset(p){
 const n=new Date();let s='',e='';
 if(p==='mes'){[s,e]=monthRange(0);}
 else if(p==='anterior'){[s,e]=monthRange(-1);}
 else if(p==='3m'){s=monthRange(-2)[0];e=monthRange(0)[1];}
 else if(p==='ano'){s=`${n.getFullYear()}-01-01`;e=`${n.getFullYear()}-12-31`;}
 else if(p==='tudo'){s='';e='';}
 else return;
 $('dreDe').value=s;$('dreAte').value=e;
}
const period=()=>({s:$('dreDe').value,e:$('dreAte').value});
function tone(el,v){el.classList.remove('fin-pos','fin-neg');if(v>0)el.classList.add('fin-pos');else if(v<0)el.classList.add('fin-neg');}

function renderTable(R){
 const base=R.rec;
 $('dreCorpo').innerHTML=rows(R).map(r=>{
  if(r.t==='info')return `<tr class="dre-sub dre-info" style="font-style:italic"><td>${esc(r.label)}</td><td class="dre-num">${signed(r.val)}</td><td class="dre-pct">—</td></tr>`;
  const cls=r.t==='head'?'dre-head':r.t==='total'?'dre-total':'dre-sub'+(Math.abs(r.val)<0.005?' dre-zero':'');
  const p=base>0?pct(r.val/base*100):'—';
  const neg=r.t==='total'&&r.val<0?' fin-neg':(r.t==='total'&&r.val>0?' fin-pos':'');
  let label=esc(r.label);
  // Subtotais originais; detalhe estritamente informativo de contas da própria linha e seleção.
  if(r.t==='sub'&&['salariosF','salariosOp','fgtsF','fgtsOp','gps'].includes(r.key)&&Math.abs(r.val)>0.004){
   const byAccount=new Map();for(const o of R.itens.filter(o=>!o.fora&&o.k===r.key)){const name=o.x.account153?.name||itemOf(o.x)?.name||o.x.description||'Sem descrição';byAccount.set(name,r2((byAccount.get(name)||0)+o.v));}
   if(byAccount.size&&Math.abs(r2([...byAccount.values()].reduce((n,v)=>n+v,0))-r.val)<0.005)label+=`<details class="ux622-dre-detail"><summary>Ver contas</summary>${[...byAccount].map(([n,v])=>`<div><span>${esc(n)}</span><strong>${signed(v)}</strong></div>`).join('')}</details>`;
  }
  return `<tr class="${cls}"><td>${label}</td><td class="dre-num${neg}">${signed(r.val)}</td><td class="dre-pct">${p}</td></tr>`;
 }).join('');
}
function renderCards(R){
 $('dreRec').textContent=money(R.rec);
 if($('dreFaturamento622'))$('dreFaturamento622').textContent=money(R.faturamento);
 $('dreRecNota').textContent=`${R.vendasQtd} venda(s) no período`;
 $('dreBruto').textContent=signed(R.bruto);tone($('dreBruto'),R.bruto);
 $('dreBrutoNota').textContent=R.rec>0?`Margem bruta sobre receita antes das deduções: ${pct(R.bruto/R.rec*100)}`:'Sem vendas no período';
 $('dreOper').textContent=signed(R.oper);tone($('dreOper'),R.oper);
 $('dreOperNota').textContent=R.rec>0?`Margem operacional sobre receita antes das deduções: ${pct(R.oper/R.rec*100)}`:'';
 $('dreRes').textContent=signed(R.res);tone($('dreRes'),R.res);
 $('dreResNota').textContent=`Margem após descontos e devoluções: ${R.margemGerencial==null?'—':pct(R.margemGerencial,2)} · Sobre receita líquida: ${R.margemContabil==null?'—':pct(R.margemContabil,2)}`;
 const set=(id,v)=>{const el=$(id);if(el){el.textContent=signed(v);tone(el,v);}};
 set('dreNormal',R.operNormal);set('dreFinanceiro',R.financeiro);
 if($('dreRetiradas'))$('dreRetiradas').textContent=money(R.retiradasSocios);
 if($('dreEventuais'))$('dreEventuais').textContent=money(R.eventuais);
 if($('drePendentes'))$('drePendentes').textContent=money(R.pending);
 if($('dreQualidade'))$('dreQualidade').textContent=`${R.sem} linha(s) com custo ausente/zero/inválido · ${R.noCatalog} despesa(s) sem item · ${R.finesReview.length} possível(is) multa(s) a reclassificar. Conferir também impostos, devoluções e provisões antes do fechamento.`;
}
function renderAvisos(R,s,e){
 const av=[];
 const pendingPayroll=R.itens.filter(o=>!o.fora&&!o.x.virtual153&&['salariosF','salariosOp'].includes(o.k)&&o.x.status!=='pago');
 if(pendingPayroll.length)av.push('Remunerações a pagar: '+money(r2(pendingPayroll.reduce((n,o)=>n+o.v,0)))+' registradas na DRE. Confira se o bruto, as retenções e as provisões da competência já foram reconhecidos. O valor de uma obrigação líquida não comprova o reconhecimento do bruto. Nenhum complemento automático foi criado.');
 if(R.apropriacoes.length)av.push('Despesas antecipadas: '+R.apropriacoes.map(a=>`${a.description}: ${money(a.amount)} nesta seleção; ${money(a.remaining)} a apropriar após o fim do período (${a.start} a ${a.end}).`).join(' · ')+' Apropriação por competências inteiras, na data inicial de cada mês; use meses completos para análise mensal. O pagamento permanece único no Caixa.');
 if(R.apropriacoesInvalidas.length)av.push('ATENÇÃO: apropriação inválida; aplicada regra integral de segurança. Revise na Gestão de Despesas: '+R.apropriacoesInvalidas.join(', '));
 if(R.sem)av.push(`ATENÇÃO: ${R.sem} lançamento(s) de venda com custo ausente, zero ou inválido. CMV incompleto; o resultado pode estar superestimado.`);
 if(R.devCount||R.dev>0)av.push(`Devoluções: ${R.devCount} movimento(s) de estoque, ${money(R.devMov)}; dedução registrada em despesas: ${money(R.dev)}. Confira correspondência e estorno do CMV; a DRE ainda não reconcilia automaticamente devoluções físicas com despesas.`);
 if(R.finesReview.length)av.push(`${R.finesReview.length} possível(is) multa(s) operacional(is) fora da linha de eventuais (${money(r2(R.finesReview.reduce((n,o)=>n+o.v,0)))}). Revise o item do catálogo ou a linha manual; nenhuma classificação foi alterada automaticamente.`);
 if(R.otherNormal>0)av.push(`${money(R.otherNormal)} em Outras despesas operacionais na base normal: revise se há custos variáveis ou eventuais.`);
 av.push('Resultado antes dos eventuais é um subtotal gerencial, não lucro distribuível nem EBITDA. Não há provisão automática de depreciação, férias ou 13º; confira a competência e eventuais retiradas pessoais com o contador.');
 if(R.credFab>0.004)av.push(`Crédito retido com a fábrica no período: ${money(R.credFab)}. É um ativo (valor a usar em compras na fábrica), não custo: o CMV usa sempre o custo real do produto. A divisão dinheiro/crédito aparece no Caixa (DFC), não na DRE.`);
 {
  const mm=k=>k.slice(5)+'/'+k.slice(0,4),fontes=R.simplesFonte||{};
  Object.keys(fontes).sort().forEach(k=>{
   const f=fontes[k],pago=R.dasPago[k]||0;
   if(f.parcial)av.push(`Simples ${mm(k)}: apuração parcial de ${money(f.valor)}, referente às notas incluídas no período selecionado.`);
   if(/sem notas cadastradas/.test(f.origem))av.push(`Simples ${mm(k)}: valor ${money(f.valor)} utilizado provisoriamente de ${f.origem}. Confirme a apuração no painel Impostos e com o contador.`);
   if(pago>0.004&&Math.abs(pago-f.valor)>0.01)av.push(`Simples ${mm(k)}: DAS quitado ${money(pago)} difere da apuração na DRE ${money(f.valor)}. Diferença ${money(Math.abs(pago-f.valor))}. Confira o ajuste na aba Impostos; o pagamento não foi somado novamente à DRE.`);
   else if(pago<=0.004&&f.valor>0.004)av.push(`Simples ${mm(k)}: ${money(f.valor)} reconhecido por competência na DRE, mesmo sem pagamento de DAS registrado.`);
  });
  Object.keys(R.dasPago).filter(k=>!fontes[k]).sort().forEach(k=>av.push(`Simples ${mm(k)}: pagamento de ${money(R.dasPago[k])} registrado, mas o período selecionado não contém uma apuração completa dessa competência. Verifique o filtro da DRE.`));
  if(R.rec>0.004&&(!R.meses||!R.meses.length))av.push('Há receitas no período, mas nenhuma nota do período foi localizada no painel Impostos. O Simples poderá estar subestimado; confira os registros fiscais.');
  if(R.rec>0.004&&Math.abs(R.diferencaBase)>1)av.push(`Conferência fiscal: receita de vendas/serviços após descontos e devoluções ${money(r2(R.rec-R.desc-R.dev))}; notas registradas em Impostos ${money(R.baseNotas)}. A diferença ${money(Math.abs(R.diferencaBase))} pode refletir datas de emissão distintas, serviços ou notas faltantes. Verifique antes de considerar o Simples definitivo.`);
  av.push('Simples Nacional: a DRE usa a apuração por competência da aba Impostos, com eventuais ajustes salvos. O DAS pago é quitação e não é deduzido uma segunda vez. Confira notas e RBT12 com o contador.');
 }
 {const sem=R.itens.filter(o=>!o.x.virtual153&&!itemOf(o.x)).length;if(sem)av.push(`${sem} despesa(s) do período ainda sem item do catálogo (classificadas pelas palavras-chave). Veja a lista “Despesas sem item do catálogo” abaixo para reclassificar.`);}
 if(R.retiradasSocios>0)av.push(`${money(R.retiradasSocios)} em retiradas particulares pagas no período: não são despesas da DRE. Confira a natureza patrimonial e tributária com o contador.`);
 if(R.ignorado>0)av.push(`${money(R.ignorado)} em despesas marcadas como “Não entra na DRE” (ex.: parcelamento de impostos, que não é despesa do período).`);
 av.push('Contas pagas no mês seguinte (contador, internet, luz, água, GPS, FGTS) podem entrar no mês anterior; o mês de competência de cada despesa pode ser ajustado ao lançá-la em Fluxo de Caixa. Por isso o mês atual pode mostrar essas contas zeradas até o pagamento ser lançado.');
 if(R.rendReserva>0)av.push(`${money(R.rendReserva)} em rendimentos da reserva efetivamente creditados (Conceito Caixa). Aportes, resgates e ajustes não entram no resultado. Não registre o mesmo rendimento em Despesas.`);
 av.push('Devoluções, comissões, frete, salários, FGTS e as demais linhas vêm das despesas lançadas. Confira na lista abaixo em qual linha cada despesa caiu.');
 $('dreAvisos').innerHTML=av.map(t=>`<p>${esc(t)}</p>`).join('');
 $('drePeriodoDesc').textContent=`${s?dayText(s):'Desde o início'} até ${e?dayText(e):'hoje'} · vendas e Simples pelo mês da venda/nota (competência); despesas pelo mês a que se referem.`;
}
function groupedOptions(){
 return GROUPS.map(([g,n])=>`<optgroup label="${esc(n)}">${LINES.filter(l=>l[2]===g).map(l=>`<option value="${l[0]}">${esc(l[1])}</option>`).join('')}</optgroup>`).join('');
}
function renderClassif(R){
 const opts=groupedOptions();
 const itens=R.itens.slice().sort((a,b)=>String(b.cd).localeCompare(String(a.cd)));
 $('dreDespLista').innerHTML=itens.map(({x,k,v,cd,fora,apropr})=>{
  const manual=!!(x.dre&&LBL[x.dre]);
  const comp=`${cd.slice(5,7)}/${cd.slice(0,4)}`;
  if(x.virtual153||x.partner1582)return `<tr><td>${esc(cd)}</td><td>${esc(x.description)}<small class="fin-sub">Lançamento econômico · consulte a origem</small></td><td>${money(v)}</td><td>${esc(LBL[k])}</td></tr>`;
  if(apropr)return `<tr><td>${dayText(x.date)}<small class="fin-sub">Apropriação ${esc(apropr[0].month)}${apropr.length>1?' a '+esc(apropr[apropr.length-1].month):''}</small></td><td>${esc(x.description||'')}<small class="fin-sub">${esc(LBL[k])} · valor original ${money(x.amount)}</small></td><td><b>${money(v)}</b></td><td><button type="button" class="button button-light button-small" data-dre-aprop="${esc(x.id)}">Editar apropriação</button></td></tr>`;
  return `<tr><td>${dayText(x.date)}<small class="fin-sub">Competência ${comp}${fora?' · fora do resultado ('+esc(fora)+')':''}</small></td><td>${esc(x.description||'')}<small class="fin-sub">${esc(x.category||'Outras')}</small></td><td><b>${money(v)}</b></td><td><select class="dre-sel" data-dre-id="${esc(x.id)}"><option value="">Automático: ${esc(LBL[autoLineOf(x)])}</option>${opts}</select><input type="month" class="dre-sel dre-month" data-dre-id="${esc(x.id)}" value="${esc(x.compMonth||'')}" title="Competência explícita (vazio usa a regra automática)" aria-label="Mês de competência explícito"><select class="dre-sel dre-comp" data-dre-id="${esc(x.id)}" title="Em qual mês a despesa entra na DRE"><option value="">Competência automática: ${COMP_LBL[compAuto(x)]}</option><option value="pag">${COMP_LBL.pag}</option><option value="ant">${COMP_LBL.ant}</option></select></td></tr>`;
 }).join('')||'<tr><td colspan="4" class="cart-empty">Nenhuma despesa lançada neste período.</td></tr>';
 $('dreDespLista').querySelectorAll('select.dre-sel').forEach(sel=>{
  const x=exps().find(i=>i.id===sel.dataset.dreId);
  if(sel.classList.contains('dre-comp'))sel.value=x&&(x.dreComp==='ant'||x.dreComp==='pag')?x.dreComp:'';
  else sel.value=x&&x.dre&&LBL[x.dre]?x.dre:'';
 });
 $('dreDespResumo').textContent=`${itens.length} despesa(s) no período · total ${money(itens.reduce((n,i)=>n+i.v,0))}`;
}
function itemOptions(){
 const items=cat().filter(i=>i.active!==false),cs=[...new Set(items.map(i=>i.category))];
 return '<option value="">— escolher item —</option>'+cs.map(c=>`<optgroup label="${esc(c)}">${items.filter(i=>i.category===c).map(i=>`<option value="${esc(i.id)}">${esc(i.name)}</option>`).join('')}</optgroup>`).join('');
}
// Despesas antigas (texto livre) sem item do catálogo: o usuário escolhe o item e a DRE passa a seguir a linha e a competência dele.
function renderSemItem(R){
 const el=$('dreSemItemLista');if(!el)return;
 const list=R.itens.filter(o=>!itemOf(o.x)).sort((a,b)=>String(b.cd).localeCompare(String(a.cd))),opts=itemOptions();
 el.innerHTML=list.map(({x,v})=>`<tr><td>${dayText(x.date)}</td><td>${esc(x.description||'')}<small class="fin-sub">${esc(x.category||'Outras')} · hoje cai em: ${esc(LBL[lineOf(x)])}</small></td><td><b>${money(v)}</b></td><td><select class="dre-sel dre-item" data-dre-id="${esc(x.id)}">${opts}</select></td></tr>`).join('')||'<tr><td colspan="4" class="cart-empty">Todas as despesas do período já têm item do catálogo.</td></tr>';
 $('dreSemItemResumo').textContent=`${list.length} despesa(s) do período sem item · total ${money(r2(list.reduce((n,o)=>n+o.v,0)))}`;
}
function render(){
 const panel=$('panel-dre');if(!panel||!panel.classList.contains('active'))return;
 if(!hasFullAccess())return;
 const {s,e}=period(),R=compute(s,e);
 renderCards(R);renderTable(R);renderAvisos(R,s,e);
 // não redesenha a lista enquanto o usuário escolhe uma linha (evita perder o foco)
 if(!(document.activeElement&&document.activeElement.classList&&document.activeElement.classList.contains('dre-sel'))){renderClassif(R);renderSemItem(R);}
}

function exportCsv(){
 const {s,e}=period(),R=compute(s,e),cell=v=>{const t=String(v??'');return /[";\n\r]/.test(t)?'"'+t.replace(/"/g,'""')+'"':t;};
 const lines=[['DRE',`${s?dayText(s):'Início'} a ${e?dayText(e):'hoje'}`].join(';'),['Descrição','Valor (R$)','% da receita bruta'].join(';')];
 rows(R).forEach(r=>lines.push([r.label,r.val.toFixed(2).replace('.',','),(R.rec>0&&r.t!=='info')?(r.val/R.rec*100).toFixed(1).replace('.',','):''].map(cell).join(';')));
 lines.push('', 'Indicador;Percentual');
 for(const [label,value] of [['Margem líquida gerencial (lucro / faturamento após descontos e devoluções)',R.margemGerencial],['Margem líquida contábil (lucro / receita líquida)',R.margemContabil]])lines.push([label,value==null?'':value.toFixed(2).replace('.',',')].map(cell).join(';'));
 const blob=new Blob(['\ufeff'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'}),a=document.createElement('a');
 a.href=URL.createObjectURL(blob);a.download=`dre-${s||'inicio'}_a_${e||todayISO()}.csv`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 toast('DRE exportada.');
}

function init(){
 if(!$('panel-dre'))return;
 setPreset('mes');
 $('drePreset').addEventListener('change',()=>{setPreset($('drePreset').value);render();});
 ['dreDe','dreAte'].forEach(k=>$(k).addEventListener('change',()=>{$('drePreset').value='custom';render();}));
 $('dreCsv').addEventListener('click',exportCsv);
 $('dreDespLista').addEventListener('click',ev=>{const b=ev.target.closest('[data-dre-aprop]');if(!b||!hasFullAccess())return;goTo('financeiro');window.ckrDespesaEdit?.(b.dataset.dreAprop);});
 $('dreDespLista').addEventListener('change',ev=>{
  const sel=ev.target.closest('select.dre-sel,input.dre-month');if(!sel||!hasFullAccess())return;
  const x=exps().find(i=>i.id===sel.dataset.dreId);if(!x)return;
  const month=sel.classList.contains('dre-month'),comp=sel.classList.contains('dre-comp');
  const old={...x};
  if(x.document153||x.partner1582)return;
  if(ret610(x)&&!month&&!comp){toast('Retenção previdenciária não é uma segunda despesa. Corrija a conta em Gestão de despesas, se necessário.',true);render();return;}
  if(month||comp){if(x.account153)x.account153={...x.account153,date:''};}else if(x.account153)x.account153={...x.account153,line:sel.value||itemOf(x)?.line||autoLine(x)};
  if(month){if(sel.value&&!/^\d{4}-(0[1-9]|1[0-2])$/.test(sel.value)){toast('Competência inválida.',true);return;}if(sel.value)x.compMonth=sel.value;else delete x.compMonth;}
  else if(comp){if(sel.value)x.dreComp=sel.value;else delete x.dreComp;delete x.compMonth;}
  else{if(sel.value)x.dre=sel.value;else delete x.dre;}
  sel.blur();
  if(saveData())toast(month||comp?'Competência da despesa atualizada.':'Linha da DRE atualizada.');else{for(const key of ['compMonth','dreComp','dre'])delete x[key];Object.assign(x,old);render();}
 });
 // vincular despesa antiga (texto livre) a um item do catálogo
 if($('dreSemItemLista'))$('dreSemItemLista').addEventListener('change',ev=>{
  const sel=ev.target.closest('select.dre-item');if(!sel||!hasFullAccess()||!sel.value)return;
  const x=exps().find(i=>i.id===sel.dataset.dreId);if(!x)return;
  x.itemId=sel.value;sel.blur();
  if(saveData())toast('Item do catálogo vinculado à despesa.');
 });
}
init();

// Atualiza junto com o resto do sistema e ao abrir o painel.
const baseRender=window.renderAll;
window.renderAll=function(){baseRender();render();};
const baseGoTo=window.goTo;
window.goTo=function(name){baseGoTo.apply(this,arguments);if(name==='dre')render();};
})();
// Receitas de serviços: carregadas uma única vez pelo index.html.
