'use strict';
let olderDb, olderReq;
const olderState={q:'',vrsta:''};
const olderKind={redna:'Redna',izredna:'Izredna','korespondenčna':'Korespondenčna',preklic:'Preklicana'};
function loadOlder(){return olderReq??=fetch('starejsi.json').then(r=>{if(!r.ok)throw Error();return r.json()}).then(d=>olderDb=d)}
function olderBody(m){
 let t='';
 if(m.note)t+='<p class="notebox">'+h(m.note)+'</p>';
 if(m.pdf)t+='<p>'+h(m.title)+' · '+h(olderKind[m.vrsta]||'')+(m.pages?' · zapisnik ima '+m.pages+' str.':'')+(m.ocr?' · besedilo prepoznano iz skena':'')+'. Evidentiranih sklepov: '+m.decisions.length+'.</p>';
 if(m.agenda.length)t+='<h4>'+(m.pdf?'Dnevni red':'Napovedani dnevni red')+'</h4><ol>'+m.agenda.map(a=>'<li>'+h(a)+'</li>').join('')+'</ol>';
 if(m.pdf){
  t+='<h4>Sklepi in glasovanja</h4>';
  if(!m.decisions.length)t+='<p>V zapisniku ni bilo mogoče izluščiti oštevilčenega predloga sklepa. Preverite izvirni zapisnik.</p>';
  else t+='<div class="tablewrap"><table><thead><tr><th>Sklep</th><th>Besedilo predloga</th><th>Glasovanje</th><th>Vir</th></tr></thead><tbody>'+m.decisions.map(d=>'<tr><td><b>'+h(d.id||'—')+'</b><div class="meta">'+h(d.izid)+'</div></td><td><details><summary>'+h(d.title)+'</summary><p>'+h(d.text)+'</p></details></td><td>'+h(d.glasovanje||'ni razvidno')+'</td><td>'+(d.page?link(m.pdf+'#page='+d.page,'str. '+d.page):link(m.pdf,'dokument'))+'</td></tr>').join('')+'</tbody></table></div>';
  const remote=m.attendance.mode==='remotevote';
  t+='<h4>'+(remote?'Dopisno glasovanje':'Poimenska prisotnost')+'</h4>';
  if(!m.attendance.members.length)t+='<p>'+h(m.attendance.note||'Poimenskih podatkov ni bilo mogoče izluščiti.')+'</p>';
  else{for(const [state,label] of Object.entries(stateName)){let a=m.attendance.members.filter(x=>x.state===state);if(a.length)t+='<p><b>'+(remote&&state==='unknown'?'Brez opredelitve v roku':label)+' ('+a.length+')</b> · '+a.map(x=>h(x.name)).join(', ')+'</p>'}
   if(m.attendance.note)t+='<p class="meta">'+h(m.attendance.note)+'</p>'}
 }
 return t+'<div class="links">'+(m.url?link(m.url,'Uradna stran seje'):'')+(m.pdf?link(m.pdf,'Izvirni zapisnik'):'')+(m.docs||[]).filter(d=>d.url!==m.pdf).map(d=>link(d.url,d.name)).join('')+'</div>'
}
function olderMembers(ms){
 const a={};for(const m of ms.filter(m=>m.pdf))for(const v of m.attendance.members){const r=a[v.name]??={name:v.name,p:0,n:0,exc:0,abs:0,v:0,r:0};if(m.attendance.mode==='remotevote'){r.r++;r.v+=Number(v.state==='voted')}else{r.n++;r.p+=Number(v.state==='present');r.exc+=Number(v.state==='excused');r.abs+=Number(v.state==='absent')}}
 const rows=Object.values(a).sort((x,y)=>y.p-x.p||x.name.localeCompare(y.name,'sl'));
 return '<details class="item"><summary><span class="sumText"><span class="sumMeta">Izluščeno iz zapisnikov</span><strong>Prisotnost po svetnikih v tem mandatu</strong></span><span class="expand" aria-hidden="true"></span></summary><div class="inside"><p class="meta">Šteje samo poimenske navedbe, ki jih je bilo mogoče prepoznati. Svetniki, ki so mandat nastopili ali končali med mandatom, imajo manj sej.</p><div class="tablewrap"><table><thead><tr><th>Svetnik / svetnica</th><th>Navzočnost v živo</th><th>Opravičeno</th><th>Druga odsotnost</th><th>Dopisni odzivi</th></tr></thead><tbody>'+rows.map(x=>'<tr><td>'+h(x.name)+'</td><td>'+x.p+' / '+x.n+'</td><td>'+x.exc+'</td><td>'+x.abs+'</td><td>'+x.v+' / '+x.r+'</td></tr>').join('')+'</tbody></table></div></div></details>'
}
function olderCoverage(){
 return '<div class="tablewrap"><table><thead><tr><th>Mandat</th><th>Obdobje</th><th>Redne</th><th>Izredne</th><th>Korespondenčne</th><th>Preklicane</th><th>Zapisnik dostopen</th></tr></thead><tbody>'+olderDb.mandates.map(m=>'<tr><td>'+anchor('starejsi/'+m.key,m.label)+'</td><td>'+day(m.first)+' – '+day(m.last)+'</td><td>'+m.counts.redna+'</td><td>'+m.counts.izredna+'</td><td>'+m.counts['korespondenčna']+'</td><td>'+m.counts.preklic+'</td><td>'+m.withMinutes+' od '+m.held+'</td></tr>').join('')+'</tbody></table></div>'+
 olderDb.mandates.map(m=>'<h4>'+h(m.label)+': manjkajoči ali neustrezni zapisniki</h4>'+(m.problems.length?'<ul>'+m.problems.map(p=>'<li>'+(p.url?link(p.url,day(p.date)+' · '+p.title):h(day(p.date)+' · '+p.title))+' · '+h(p.note)+'</li>').join('')+'</ul>':'<p>Vse izvedene seje imajo objavljen zapisnik.</p>')).join('')+
 '<p class="meta">'+h(olderDb.note)+' '+link(olderDb.source,'Seznam sej ČS Bežigrad na ljubljana.si')+'</p>'
}
function showOlder(){
 f.starejsi??={q:'',vrsta:''};
 app.innerHTML='<p role="status">Nalaganje starejših mandatov …</p>';
 loadOlder().then(()=>{
  if(tab!=='starejsi')return;
  const keys=olderDb.mandates.map(m=>m.key);
  const sel=focusId==='popis'?'popis':keys.includes(focusId)?focusId:keys[0];
  const mand=olderDb.mandates.find(m=>m.key===sel);
  app.innerHTML=head('Starejši mandati','Zapisniki Sveta ČS Bežigrad pred mandatom 2022–2026, kolikor jih hrani arhiv MOL (od novembra 2010).')+
   '<div class="subtabs">'+olderDb.mandates.map(m=>'<a href="#starejsi/'+m.key+'" '+(m.key===sel?'aria-current="page"':'')+'>'+h(m.label)+'</a>').join('')+'<a href="#starejsi/popis" '+(sel==='popis'?'aria-current="page"':'')+'>Popolnost arhiva</a></div>'+
   '<p class="notebox">'+h(olderDb.method)+'</p>'+
   (sel==='popis'?olderCoverage():searchForm('starejsi',[['vrsta','Vrsta seje',[['redna','Redna'],['izredna','Izredna'],['korespondenčna','Korespondenčna'],['brez','Brez zapisnika']]]],'Npr. pošta, parkiranje, ime svetnika'));
  if(sel==='popis')return;
  const ms=olderDb.meetings.filter(m=>m.mandat.replace('–','-')===sel);
  const update=()=>{
   const v=f.starejsi,key=fold(v.q).trim();
   const shown=ms.filter(m=>(!v.vrsta||(v.vrsta==='brez'?!m.pdf:m.vrsta===v.vrsta))&&(!key||fold(JSON.stringify(m)).includes(key))).sort((a,b)=>b.date.localeCompare(a.date));
   document.querySelector('#results').innerHTML='<p class="num">'+h(mand.label)+' · prikazane seje '+shown.length+' od '+ms.length+' · zapisnik dostopen za '+mand.withMinutes+' od '+mand.held+' izvedenih sej · '+anchor('starejsi/popis','Popolnost arhiva')+'</p>'+olderMembers(ms)+'<div class="rows">'+shown.map(m=>{
    const remote=m.attendance.mode==='remotevote',n=m.attendance.members.filter(x=>x.state===(remote?'voted':'present')).length;
    return detail('o-'+m.date,day(m.date)+(m.attendance.members.length?' · '+(remote?'Oddane opredelitve ':'Evidentirani navzoči ')+n+' / '+m.attendance.members.length:''),m.title,m.vrsta==='preklic'?'Preklicana':m.pdf?'Sklepi · '+m.decisions.length:'Brez zapisnika',olderBody(m))}).join('')+'</div>';
  };
  listen('starejsi',update);
 }).catch(()=>{app.innerHTML='<p>Podatkov o starejših mandatih ni bilo mogoče naložiti.</p>'});
}

