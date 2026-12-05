'use strict';
/* Pregled starejših mandatov ČS Bežigrad (2010–2022): isti razdelki in isti slog kot pregled 2022–2026,
   podatki so strojno izluščeni iz skeniranih zapisnikov (OCR). */
const app=document.querySelector('#app');
const V=document.currentScript?.dataset.v||'';
const DATA='/zapisnik/starejsi/';
const h=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fold=s=>String(s??'').toLocaleLowerCase('sl').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
const day=s=>s?new Intl.DateTimeFormat('sl-SI',{day:'numeric',month:'numeric',year:'numeric',timeZone:'Europe/Ljubljana'}).format(new Date(s+'T12:00:00+01:00')):'';
const nf=(v,k=1)=>v.toLocaleString('sl-SI',{maximumFractionDigits:k,minimumFractionDigits:k});
const link=(u,t)=>/^https:\/\//.test(u||'')?'<a href="'+h(u)+'" target="_blank" rel="noopener noreferrer">'+h(t)+'</a>':'';
const a=(path,t)=>'<a href="#'+h(path)+'">'+h(t)+'</a>';
const NONE='ni zanesljivega podatka';
const SECTIONS=[['seje','Seje in prisotnost'],['sklepi','Sklepi'],['savsko','Savsko naselje'],['zapisniki','Zapisniki'],['finance','Finance in delovanje']];
const stateName={present:'Navzoči',partial:'Delna navzočnost',absent:'Odsotni',excused:'Opravičeno odsotni',voted:'Oddali opredelitev',unknown:'Brez potrjene opredelitve'};
const izidName={sprejet:'Sprejet',zavrnjen:'Zavrnjen predlog','ni razvidno':'Izid: '+NONE};
const kindName={redna:'Redna seja',izredna:'Izredna seja',korespondenčna:'Korespondenčna seja',preklic:'Preklicana seja'};
const savskoKinds={sklep:'Sprejet sklep',omemba:'Omemba v zapisniku (OCR)'};
const finKinds={nacrt:'Finančni ali izvedbeni načrt',sejnine:'Sejnine',sredstva:'Sredstva in zneski'};
let index,mand,key;const cache={};let filters={};
const route=()=>{const [p,q]=location.hash.slice(1).split('?');return {parts:p.split('/').filter(Boolean).map(decodeURIComponent),params:new URLSearchParams(q||'')}};
const fetchJson=u=>fetch(u,{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error(u);return r.json()});
const isRemote=m=>m.attendance.mode==='remotevote';
const dkey=(date,id)=>date+'-'+String(id).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const pageLink=(m,p)=>m.pdf&&p&&m.format!=='docx'?m.pdf+'#page='+p:m.pdf;
const count=(m,s)=>m.attendance.members.filter(v=>s.includes(v.state)).length;
const head=(t,d)=>'<h1 class="view-title">'+h(t)+'</h1><p class="lead">'+h(d)+'</p>';
const pill=s=>'<span class="pill'+(/ni zanesljivega|Brez zapisnika|Preklic/.test(s)?' amber':'')+'">'+h(s)+'</span>';
function detail(id,meta,title,status,body,open){return '<details class="item" id="'+h(id)+'"'+(open?' open':'')+'><summary><span class="sumText"><span class="sumMeta">'+h(meta)+'</span><strong>'+h(title)+'</strong></span>'+pill(status)+'<span class="expand" aria-hidden="true"></span></summary><div class="inside">'+body+'</div></details>'}
const OCR='<div class="notebox ocr-note"><b>Podatki iz skeniranih zapisnikov (OCR).</b> Besedilo je samodejno prepoznano in lahko vsebuje napake. Polja, ki jih ni bilo mogoče zanesljivo izluščiti, so označena kot »'+NONE+'«. Za verodostojen podatek vedno odprite izvirni zapisnik. Odstranjeni so telefoni, e-pošta, hišne številke in identifikacijske številke (EMŠO, davčna), če se pojavijo.</div>';
function filterForm(st,fields,placeholder,label){
  let selects='';
  for(const [name,lab,choices,all] of fields)selects+='<label>'+h(lab)+'<select id="'+name+'"><option value="">'+h(all||'Vse možnosti')+'</option>'+choices.map(v=>{const [val,desc]=Array.isArray(v)?v:[v,v];return '<option value="'+h(val)+'"'+(st[name]===val?' selected':'')+'>'+h(desc)+'</option>'}).join('')+'</select></label>';
  const open=fields.some(([n])=>st[n]&&!(n==='order'&&st[n]==='count'));
  return '<div class="tools"><label>'+h(label||'Iskanje')+'<input type="search" id="q" autocomplete="off" placeholder="'+h(placeholder)+'" value="'+h(st.q||'')+'"></label>'+(selects?'<details class="filter-drawer"'+(open?' open':'')+'><summary>Dodatni filtri</summary><div class="filter-fields">'+selects+'</div></details>':'')+'</div><div id="results"></div>';
}
function bind(st,update){for(const el of app.querySelectorAll('.tools input,.tools select'))el.addEventListener(el.tagName==='INPUT'?'input':'change',()=>{st[el.id]=el.value;update()});update()}
const years=ms=>[...new Set(ms.map(m=>m.date.slice(0,4)))].sort();
const words=q=>fold(q).split(/\s+/).filter(Boolean);

const matches=(text,q)=>{const f=fold(text);return words(q).every(w=>f.includes(w))};
function searchFormOf(text){return fold(text).replace(/endlihh?erj/g,'endliherj').replace(/(\p{L})[-‐]\s*\n\s*(?=\p{Ll})/gu,'$1').replace(/\s+/g,' ').trim()}
function queryWords(query){return [...new Set(searchFormOf(query).split(' ').filter(Boolean))]}
function markedPassage(text,query,snippet=false){
  const pieces=queryWords(query);
  if(!pieces.length||!text)return h(text);
  const plain=fold(text);
  const pattern=pieces.map(word=>word.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g,'\\$&').replace(/endliherj/g,'endlihh?erj')).join('|');
  const re=new RegExp(pattern,'giu');
  const first=re.exec(plain);
  const start=snippet?Math.max(0,(first?.index||0)-72):0;
  const end=snippet?Math.min(text.length,start+235):text.length;
  let last=start,html=start?'… ':'';
  re.lastIndex=start;
  for(let found;(found=re.exec(plain))&&found.index<end;){
    html+=h(text.slice(last,found.index))+'<mark>'+h(text.slice(found.index,Math.min(end,re.lastIndex)))+'</mark>';
    last=Math.min(end,re.lastIndex);
  }
  return html+h(text.slice(last,end))+(end<text.length?' …':'');
}
function zHref(date='',part='',params){
  const q=params?.toString();
  return key+'/zapisniki'+(date?'/'+date:'')+(part?'/'+part:'')+(q?'?'+q:'');
}
const corpora={};
function loadCorpus(k){
  if(corpora[k]?.pages)return Promise.resolve(corpora[k]);
  if(!corpora[k+'_p'])corpora[k+'_p']=fetchJson(DATA+'prepisi-'+k+'.json?v='+V).then(d=>{
    const index={};
    for(const [date,pages] of Object.entries(d))index[date]=pages.map(p=>searchFormOf(p.text||''));
    return corpora[k]={pages:d,index};
  }).finally(()=>{delete corpora[k+'_p']});
  return corpora[k+'_p'];
}
const meetingOf=date=>mand.meetings.find(m=>m.date===date);
const surname=n=>n.split(' ').slice(-1)[0];
function crumbs(section,sub,part){
  const c=['<a href="/zapisnik/">Začetna stran</a>'];
  if(!mand)c.push('<span>Starejši mandati</span>');
  else{
    const lab=mand.label+' · '+SECTIONS.find(x=>x[0]===section)[1];
    c.push(a('','Starejši mandati'));
    if(sub){c.push(a(key+'/'+section,lab));c.push(part&&section==='zapisniki'?a(key+'/zapisniki/'+sub,h((app.querySelector('h1')?.textContent||'').split(' · ')[0]||sub))+'<span>'+h(part==='vse'?'Vse strani':'Stran '+part)+'</span>':'<span>'+h(section==='finance'&&sub==='sklepi'?'Finančni sklepi':(app.querySelector('h1')?.textContent||'').slice(0,70))+'</span>')}
    else c.push('<span>'+h(lab)+'</span>');
  }
  document.getElementById('breadcrumbs').innerHTML='<div class="crumbs">'+c.join('<span aria-hidden="true">/</span>')+'</div>';
}
function nav(section){
  const el=document.getElementById('sections');
  if(!mand){el.innerHTML=index.mandates.map(m=>a(m.key+'/seje',m.label)).join('')+'<a href="/zapisnik/#seje">Mandat 2022–2026</a>';return}
  el.innerHTML=SECTIONS.map(([id,t])=>'<a href="#'+key+'/'+id+'"'+(id===section?' aria-current="page"':'')+'>'+h(t)+'</a>').join('');
}
function switcher(section){
  return '<div class="subtabs mandate-switch" aria-label="Izbira mandata">'+index.mandates.map(m=>'<a href="#'+m.key+'/'+section+'"'+(m.key===key?' aria-current="page"':'')+'>'+h(m.label)+'</a>').join('')+'<a href="/zapisnik/#seje">Mandat 2022–2026 →</a></div>';
}
/* ---------- izbira mandata ---------- */
function showChooser(){
  app.innerHTML=head('Starejši mandati','Zapisniki Sveta ČS Bežigrad pred mandatom 2022–2026, kolikor jih hrani arhiv MOL (od novembra 2010). Vsak mandat se odpre v enakem pregledu kot sedanji: seje in prisotnost, sklepi, Savsko naselje, zapisniki ter finance in delovanje.')+OCR+
  '<div class="mandate-grid">'+index.mandates.map(m=>{
    const c=m.counts;
    return '<section class="mandate-card"><h2>'+h(m.label)+'</h2><p class="meta">'+day(m.first)+' – '+day(m.last)+'</p><dl>'+
    '<div><dt>Seje</dt><dd>'+m.meetings+' ('+c.redna+' rednih, '+c.izredna+' izrednih, '+c['korespondenčna']+' korespondenčnih'+(c.preklic?', '+c.preklic+' preklicane':'')+')</dd></div>'+
    '<div><dt>Zapisnik v arhivu MOL</dt><dd>'+m.withMinutes+' od '+m.held+' izvedenih sej</dd></div>'+
    '<div><dt>Izluščeni sklepi</dt><dd>'+m.decisions+'</dd></div>'+
    '<div><dt>Savsko naselje</dt><dd>'+m.savsko+' obravnav</dd></div>'+
    '<div><dt>Finančni sklepi</dt><dd>'+m.finance+'</dd></div></dl>'+
    '<div class="links">'+SECTIONS.map(([id,t])=>a(m.key+'/'+id,t)).join('')+'</div></section>'}).join('')+
  '<section class="mandate-card current"><h2>Mandat 2022–2026</h2><p class="meta">Sedanji mandat, urejeno pregledan arhiv</p><div class="links"><a href="/zapisnik/#seje">Odpri pregled 2022–2026 →</a></div></section></div>'+
  '<p class="meta">Arhiv MOL za ČS Bežigrad sega do 1. seje 10. 11. 2010. Zapisnikov mandata 2006–2010 in starejših v arhivu MOL ni. Uradni arhiv: '+link(index.source,'Seje svetov četrtnih skupnosti (MOL)')+'.</p>';
}
/* ---------- seje in prisotnost ---------- */
function reliability(ms){
  const lists=ms.filter(m=>m.pdf&&!isRemote(m)&&m.attendance.members.length).map(m=>m.attendance.members.length);
  const max=Math.max(0,...lists);
  return {max,full:m=>m.attendance.members.length>=0.75*max};
}
function meetingBody(m){
  let t='';
  if(m.problem||m.note)t+='<p class="notebox">'+h(m.note||'')+'</p>';
  t+='<div class="links">'+(m.pdf?a(key+'/zapisniki/'+m.date,'Zapisnik po straneh in sklepi'):a(key+'/zapisniki/manjkajo','Pokritost arhiva'))+a(key+'/sklepi?seja='+m.date,'Išči po sklepih te seje')+(m.savskoCount?a(key+'/savsko?seja='+m.date,'Savsko naselje na tej seji ('+m.savskoCount+')'):'')+'</div>';
  t+='<h4>Dnevni red</h4>'+(m.agenda.length?'<ol>'+m.agenda.map(x=>'<li>'+h(String(x).replace(/^\s*\d+\.\s*/,''))+'</li>').join('')+'</ol>':'<p>Dnevni red: '+NONE+'.</p>');
  t+='<h4>Sprejeti oštevilčeni sklepi</h4>';
  if(!m.pdf)t+='<p>Zapisnika ni v arhivu, zato sklepov ni mogoče preveriti.</p>';
  else if(!m.decisions.length)t+='<p>Iz zapisnika ni bil izluščen noben oštevilčen sklep (zapisnik jih morda ne vsebuje ali pa jih OCR ni prepoznal).</p>';
  else t+='<div class="tablewrap"><table><thead><tr><th>Sklep</th><th>Kaj je svet sprejel</th><th>Vir</th></tr></thead><tbody>'+m.decisions.map(d=>'<tr><td><b>'+a(key+'/sklepi/'+dkey(m.date,d.id),d.id)+'</b></td><td>'+h(d.title)+'<div class="meta">'+h((izidName[d.izid]||d.izid)+' · glasovanje: '+(d.glasovanje||NONE))+'</div></td><td>'+(d.page?link(pageLink(m,d.page),'str. '+d.page):'')+'</td></tr>').join('')+'</tbody></table></div>';
  t+='<h4>'+(isRemote(m)?'Dopisno glasovanje':'Poimenska prisotnost')+'</h4>';
  if(!m.pdf)t+='<p>Poimenski podatki: '+NONE+'.</p>';
  else if(!m.attendance.members.length)t+='<p>Poimenska prisotnost: '+NONE+' (seznama članov ni bilo mogoče zanesljivo prebrati).</p>';
  else for(const [s,label] of Object.entries(stateName)){const l=m.attendance.members.filter(x=>x.state===s);if(l.length)t+='<p><b>'+label+' ('+l.length+')</b> · '+l.map(x=>'<a href="#'+key+'/seje/osebe?q='+encodeURIComponent(surname(x.name))+'">'+h(x.name)+'</a>').join(', ')+'</p>'}
  if(m.attendance.note)t+='<p class="meta">'+h(m.attendance.note)+'</p>';
  t+='<div class="links">'+link(m.url,'Uradna stran seje')+(m.pdf?link(m.pdf,'Izvirni zapisnik'):'')+(m.docs||[]).filter(d=>d.url!==m.pdf).slice(0,4).map(d=>link(d.url,d.name)).join('')+a(key+'/seje/'+m.date,'Povezava do seje')+'</div>';
  return t;
}
function membersTable(ms,q){
  const rel=reliability(mand.meetings);
  const rows={};
  for(const m of ms.filter(m=>m.pdf))for(const v of m.attendance.members){
    const r=rows[v.name]??={name:v.name,p:0,n:0,exc:0,abs:0,v:0,r:0,days:[]};
    if(isRemote(m)){r.r++;r.v+=Number(v.state==='voted')}
    else if(['present','partial','absent','excused'].includes(v.state)){r.n++;r.p+=Number(['present','partial'].includes(v.state));r.abs+=Number(v.state==='absent');r.exc+=Number(v.state==='excused')}
    r.days.push({date:m.date,state:v.state})}
  const by=filters.seje.order==='share';
  const val=r=>by?(r.n?r.p/r.n:0):r.p;
  const ranked=Object.values(rows).sort((x,y)=>val(y)-val(x)||y.p-x.p||x.name.localeCompare(y.name,'sl'));
  let rank=0,prev=null;ranked.forEach((r,i)=>{const s=val(r);if(s!==prev){rank=i+1;prev=s}r.rank=rank});
  const shown=ranked.filter(r=>fold(r.name).includes(fold(q)));
  const inP=ms.filter(m=>m.pdf&&!isRemote(m)&&m.attendance.members.length),weak=inP.filter(m=>!rel.full(m)).length,live=ms.filter(m=>!isRemote(m)&&m.vrsta!=='preklic'&&m.pdf).length;
  let nP=0,dP=0;for(const r of ranked){nP+=r.p;dP+=r.n}
  const unk=ms.filter(m=>m.pdf).reduce((t,m)=>t+m.attendance.members.filter(x=>x.state==='unknown').length,0);
  const max=Math.max(0,...ranked.map(r=>r.p));
  return (max?'<p><b>Največ udeležb na sejah v živo</b> · '+ranked.filter(r=>r.p===max).map(r=>h(r.name)).join(', ')+' ('+max+').</p>':'')+
  '<div class="notebox"><b>Skupna navzočnost '+(dP?nf(nP*100/dP,1)+' %':'—')+'</b> · '+nP+' navzočnosti pri '+dP+' poimenskih vnosih na '+inP.length+' sejah v živo, pri katerih je bil seznam članov razbran (od '+live+' sej v živo z zapisnikom). '+(weak?'Pri '+weak+' sejah je seznam nepopoln (manj kot tri četrtine članov), zato so deleži približni. ':'')+'Pri sejah brez razbranega seznama je prisotnost: '+NONE+'.'+(unk?' Pri '+unk+' vnosih status ni bil razbran (prikazani kot »Brez potrjene opredelitve«) in niso všteti v delež.':'')+'</div>'+
  '<p>Delež je izračunan samo za seje v živo, pri katerih je oseba v zapisniku navedena z razbranim statusom. Opravičene odsotnosti so prikazane posebej. Pri dopisnem glasovanju sta navedena število odzivov in število poimenskih evidenc.</p>'+
  '<div class="tablewrap"><table><thead><tr><th>Mesto</th><th>Svetnik / svetnica</th><th>Navzočnost</th><th>Delež</th><th>Opravičeno</th><th>Druga odsotnost</th><th>Dopisni odzivi</th></tr></thead><tbody>'+shown.map(x=>'<tr><td>'+x.rank+'.</td><td><details><summary>'+h(x.name)+'</summary><div class="memberDates">'+x.days.map(d=>'<div>'+a(key+'/seje/'+d.date,day(d.date))+' · '+h(stateName[d.state])+'</div>').join('')+'</div></details></td><td>'+x.p+' / '+x.n+'</td><td>'+(x.n?nf(x.p/x.n*100,0)+' %':'—')+'</td><td>'+x.exc+'</td><td>'+x.abs+'</td><td>'+x.v+' / '+x.r+'</td></tr>').join('')+'</tbody></table></div>';
}
function showSeje(sub,params){
  const selected=sub&&sub!=='osebe'&&meetingOf(sub);
  if(selected){app.innerHTML=head(selected.title,day(selected.date)+' · '+mand.label)+OCR+'<article class="meeting-detail">'+meetingBody(selected)+'</article>';return}
  const people=sub==='osebe';
  const st=filters.seje;
  if(st.view!==(people?'osebe':'seje')||params.has('q')){Object.assign(st,{q:params.get('q')||'',year:'',mode:'',order:'count',view:people?'osebe':'seje'})}
  app.innerHTML=head(people?'Prisotnost po svetnikih':'Seje in prisotnost',people?'Poglejte, kolikokrat se je posamezni svetnik v mandatu '+mand.label.replace('Mandat ','')+' udeležil seje ali glasoval dopisno.':'Arhiv mandata '+mand.label.replace('Mandat ','')+'. Pri vsaki seji najdete dnevni red, sklepe in podatek, kdo je sodeloval.')+OCR+
   '<div class="subtabs"><a href="#'+key+'/seje"'+(!people?' aria-current="page"':'')+'>Časovnica sej</a><a href="#'+key+'/seje/osebe"'+(people?' aria-current="page"':'')+'>Prisotnost po svetnikih</a></div>'+
   filterForm(st,people?[['year','Leto',years(mand.meetings),'Vsa leta'],['order','Razvrstitev',[['count','Največ udeležb v živo'],['share','Najvišji delež udeležbe']],'Največ udeležb v živo']]:[['year','Leto',years(mand.meetings),'Vsa leta'],['mode','Vrsta seje',[['redna','Redna'],['izredna','Izredna'],['korespondenčna','Korespondenčna'],['preklic','Preklicana'],['brez','Brez zapisnika']]]],people?'Priimek svetnika ali svetnice':'Npr. parkiranje, sejnine, ime svetnika');
  const update=()=>{
    const ms=mand.meetings.filter(m=>!st.year||m.date.startsWith(st.year)),dest=document.getElementById('results');
    if(people){dest.innerHTML=membersTable(ms,st.q);return}
    const shown=ms.filter(m=>(!st.mode||(st.mode==='brez'?(!m.pdf&&m.vrsta!=='preklic'):m.vrsta===st.mode))&&(!st.q||matches([m.title,m.date,day(m.date),m.agenda.join(' '),m.decisions.map(d=>d.id+' '+d.text).join(' ')].join(' '),st.q))).sort((x,y)=>y.date.localeCompare(x.date));
    const rel=reliability(mand.meetings);
    dest.innerHTML='<div class="links">'+a(key+'/zapisniki/manjkajo','Pokritost arhiva')+'</div><p class="num">Prikazane seje · '+shown.length+' od '+mand.meetings.length+'</p><div class="rows">'+shown.map(m=>{
      const n=count(m,['present','partial']),total=m.attendance.members.length;
      const meta=day(m.date)+' · '+(m.vrsta==='preklic'?'preklicana seja':!m.pdf?'zapisnika ni':!total?'prisotnost: '+NONE:isRemote(m)?'Oddane opredelitve '+count(m,['voted'])+' / '+total:'Evidentirani navzoči '+n+' / '+total+(rel.full(m)?'':' (nepopoln seznam)'));
      return detail('m-'+m.date,meta,m.title,m.vrsta==='preklic'?'Preklic':m.pdf?'Sklepi · '+m.count:'Brez zapisnika',meetingBody(m),false);
    }).join('')+'</div>';
  };
  bind(st,update);
}
/* ---------- sklepi ---------- */
function decisionRows(){
  if(mand._rows)return mand._rows;
  return mand._rows=mand.meetings.flatMap(m=>m.decisions.map(d=>({m,d,k:dkey(m.date,d.id),ix:fold([d.id,d.title,d.text,m.title,day(m.date)].join(' '))}))).sort((x,y)=>y.m.date.localeCompare(x.m.date)||x.d.id.localeCompare(y.d.id,'sl',{numeric:true}));
}
function showSklepi(sub,params){
  const rows=decisionRows(),sel=sub&&rows.find(r=>r.k===sub);
  if(sub&&sel){return showDecision(sel,rows)}
  const st=filters.sklepi;
  if(params.has('seja')||params.has('q')){Object.assign(st,{q:params.get('q')||'',year:'',izid:'',seja:params.get('seja')||''})}
  app.innerHTML=head('Sklepi','Poiščite sklep po temi ali številki. Odprite naslov in poglejte glasovanje, izvirnik ter povezano sejo.')+OCR+
   filterForm(st,[['year','Leto',years(mand.meetings),'Vsa leta'],['izid','Izid',[['sprejet','Sprejet'],['zavrnjen','Zavrnjen predlog'],['ni razvidno','Izid: '+NONE]]],['seja','Seja',mand.meetings.filter(m=>m.decisions.length).sort((x,y)=>y.date.localeCompare(x.date)).map(m=>[m.date,day(m.date)+' · '+m.title])]],'Npr. sejnine, finančni načrt, 3/3','Iskanje po sklepih');
  const update=()=>{
    const shown=rows.filter(r=>(!st.year||r.m.date.startsWith(st.year))&&(!st.izid||r.d.izid===st.izid)&&(!st.seja||r.m.date===st.seja)&&words(st.q||'').every(w=>r.ix.includes(w)));
    const all=rows.length;
    document.getElementById('results').innerHTML='<p class="num">Izluščeni oštevilčeni sklepi · '+shown.length+' / '+all+'</p>'+(shown.length?shown.map(r=>{
      const {m,d}=r;
      return '<article class="decision-row"><div class="decision-row-main"><p class="when">Sklep '+h(d.id)+' · '+day(m.date)+' · '+h(m.title)+'</p><h3>'+a(key+'/sklepi/'+r.k,d.title)+'</h3><div class="decision-tags"><span class="decision-state state-odloceno">'+h(izidName[d.izid]||d.izid)+'</span></div>'+
        '<details class="decision-guide"><summary>Kaj točno je svet sprejel?</summary><p>'+h(d.text)+'</p></details><p class="meta">Glasovanje: '+h(d.glasovanje||NONE)+'</p>'+
        '<div class="links">'+a(key+'/sklepi/'+r.k,'Odpri pregled sklepa '+d.id)+(d.page?link(pageLink(m,d.page),'Izvirnik · str. '+d.page):'')+a(key+'/seje/'+m.date,'Seja')+'</div></div></article>';
    }).join(''):'<p class="notebox">Ni zadetkov. Poskusite z delom besede ali izberite drugo sejo.</p>');
  };
  bind(st,update);
}
function showDecision(r,rows){
  const {m,d}=r,i=rows.findIndex(x=>x.k===r.k);
  const same=rows.filter(x=>x.m.date===m.date).sort((x,y)=>x.d.id.localeCompare(y.d.id,'sl',{numeric:true}));
  const sav=mand.savsko.filter(s=>s.date===m.date&&s.decision===d.id);
  const fin=mand.finance.find(f=>f.date===m.date&&f.id===d.id);
  app.innerHTML='<div class="decision-heading"><div><p class="when">'+day(m.date)+' · '+h(m.title)+'</p><h1 class="view-title">Sklep '+h(d.id)+'</h1><p class="lead">'+h(d.title)+'</p></div></div>'+OCR+
   '<dl class="decision-facts"><div><dt>Seja</dt><dd>'+a(key+'/seje/'+m.date,m.title+' · '+day(m.date))+'</dd></div>'+
   '<div><dt>Izid</dt><dd>'+h(izidName[d.izid]||d.izid)+'</dd></div>'+
   '<div><dt>Glasovanje</dt><dd>'+h(d.glasovanje||NONE)+'</dd></div>'+
   '<div><dt>Zapisnik</dt><dd>'+a(zHref(m.date,d.page||''),'Zapisnik po straneh')+(d.page?' · '+link(pageLink(m,d.page),'izvirnik, str. '+d.page):'')+'</dd></div>'+
   (sav.length?'<div><dt>Savsko naselje</dt><dd>'+a(key+'/savsko?seja='+m.date,'Povezana obravnava ('+sav.map(s=>s.places.join(', ')).join('; ')+')')+'</dd></div>':'')+
   (fin?'<div><dt>Finance</dt><dd>'+a(key+'/finance/sklepi','Finančni sklep'+(fin.amounts.length?' · zneski v besedilu: '+fin.amounts.join(', ')+' (OCR)':' · znesek: '+NONE))+'</dd></div>':'')+'</dl>'+
   '<h2>Besedilo sklepa (OCR)</h2><p class="decision-text">'+h(d.text)+'</p>'+
   '<p class="notebox">Za starejše mandate poznejša izvedba sklepov ni spremljana: v zapisnikih ni dokazil o stanju po sprejetju, zato stanje izvedbe: '+NONE+'.</p>'+
   '<h3>Drugi sklepi te seje</h3><ul>'+same.map(x=>'<li>'+(x.k===r.k?'<b>'+h(x.d.id)+'</b>':a(key+'/sklepi/'+x.k,x.d.id))+' · '+h(x.d.title)+'</li>').join('')+'</ul>'+
   '<div class="links">'+a(key+'/sklepi?seja='+m.date,'Vsi sklepi te seje')+a(key+'/sklepi','Vsi sklepi mandata')+'</div>';
}
/* ---------- Savsko naselje ---------- */
function showSavsko(sub,params){
  const st=filters.savsko;
  if(params.has('seja')||params.has('q')){Object.assign(st,{q:params.get('q')||'',place:'',kind:'',year:'',seja:params.get('seja')||''})}
  const entries=[...mand.savsko].sort((x,y)=>y.date.localeCompare(x.date)||(x.page||0)-(y.page||0));
  const places=[...new Set(entries.flatMap(e=>e.places))].sort((x,y)=>x.localeCompare(y,'sl'));
  app.innerHTML=head('Savsko naselje na sejah','Kdaj je svet ČS Bežigrad v mandatu '+mand.label.replace('Mandat ','')+' obravnaval Savsko naselje in ulice v njegovi bližini ter o čem je odločil. Izvlečki so samodejno poiskani v zapisnikih po imenih naselja in ulic; teme niso razvrščene in poznejša izvedba ni spremljana.')+OCR+
   '<div class="links">'+a(key+'/zapisniki/manjkajo','Pokritost arhiva')+'</div>'+
   filterForm(st,[['place','Kraj',places,'Vsi kraji'],['kind','Vrsta obravnave',Object.entries(savskoKinds),'Vse vrste'],['year','Leto',years(mand.meetings),'Vsa leta'],['seja','Seja',[...new Set(entries.map(e=>e.date))].map(d=>[d,day(d)+' · '+meetingOf(d).title]),'Vse seje']],'Npr. Linhartova, igrišče, OŠ','Ulica ali zadeva');
  const update=()=>{
    const shown=entries.filter(e=>(!st.place||e.places.includes(st.place))&&(!st.kind||e.kind===st.kind)&&(!st.year||e.date.startsWith(st.year))&&(!st.seja||e.date===st.seja)&&matches(e.places.join(' ')+' '+e.text,st.q||''));
    let html='<p class="num">Obravnave · '+shown.length+' / '+entries.length+' &nbsp; | &nbsp; Različne seje · '+new Set(shown.map(e=>e.date)).size+' · od najnovejše do najstarejše</p>',prev='';
    for(const e of shown){
      const m=meetingOf(e.date);
      if(prev!==e.date.slice(0,4)){prev=e.date.slice(0,4);html+='<h3 class="groupTitle">'+prev+'</h3>'}
      html+='<article class="event"><div><time class="when" datetime="'+h(e.date)+'">'+day(e.date)+'</time><div class="meta">'+h(m.title)+'</div></div><div><span class="meta">'+h(savskoKinds[e.kind])+'</span><h4>'+h(e.places.slice(0,3).join(', '))+'</h4><p>'+h(e.text)+'</p><div class="links">'+
        (e.decision?a(key+'/sklepi/'+dkey(e.date,e.decision),'Odpri pregled sklepa '+e.decision):'')+a(zHref(e.date,e.page||''),'Zapisnik'+(e.page?' · str. '+e.page:''))+(m.pdf?link(pageLink(m,e.page),'Izvirnik'+(e.page?' · str. '+e.page:'')):'')+a(key+'/seje/'+e.date,'Seja')+'</div></div></article>';
    }
    document.getElementById('results').innerHTML=html+(shown.length?'':'<p class="notebox">Ni obravnav za ta izbor.</p>');
  };
  bind(st,update);
}
/* ---------- zapisniki ---------- */
function coverage(){
  const c=mand.counts,missing=mand.meetings.filter(m=>m.problem||(!m.pdf&&m.vrsta!=='preklic'));
  const docx=mand.meetings.filter(m=>m.format==='docx').length;
  const corp=corpora[key],pages=corp?Object.values(corp.pages).reduce((n,p)=>n+p.length,0):0;
  return '<section class="notebox completeness" aria-label="Popolnost arhiva zapisnikov"><h2>Popolnost arhiva · '+h(mand.label)+'</h2>'+
   '<p>Na seznamu MOL je '+mand.meetings.length+' sej: '+c.redna+' rednih, '+c.izredna+' izrednih in '+c['korespondenčna']+' korespondenčnih'+(c.preklic?' ter '+c.preklic+' preklicane':'')+'. Izvedenih je bilo '+mand.held+' sej, zapisnik je dostopen za '+mand.withMinutes+' od njih'+(pages?' (OCR prepis za '+Object.keys(corp.pages).length+' zapisnikov, '+pages+' strani)':'')+'.</p>'+
   (mand.problems.length||missing.length?'<h3>Seje z manjkajočim ali spornim zapisnikom</h3><ul>'+missing.map(m=>'<li><b>'+day(m.date)+' · '+h(m.title)+'</b>: '+h(m.note||NONE)+'</li>').join('')+'</ul>':'')+
   (docx?'<p class="meta">'+docx+' zapisnikov je v obliki Word, zato strani niso oštevilčene in je prepis prikazan kot celota.</p>':'')+
   '<p class="meta">Vsi zapisniki so skenirani; besedilo je prebrano z OCR. Arhiv MOL: '+link(index.source,'seje svetov četrtnih skupnosti')+'.</p></section>';
}
function kindLabel(p,word){
  if(!p||!p.text)return 'Prazna stran v izvirniku.';
  if(word||p.kind==='docx')return 'Prepis dokumenta Word (strani niso oštevilčene). Samodejni OCR ni potreben; prepis je iz datoteke in lahko vsebuje napake pri pretvorbi.';
  if(p.kind==='text')return 'Strojni prepis vgrajenega besedila v PDF. Lahko vsebuje napake; verodostojen je izvirnik.';
  return 'Samodejni OCR prepis skeniranega zapisnika. Lahko vsebuje napake; verodostojen je izvirnik.';
}
function drawMinute(m,pages,part,params){
  const query=params.get('q')||'';
  const word=m.format==='docx'||pages.every(p=>p.kind==='docx');
  const all=word||part==='vse';
  const number=Math.max(1,Math.min(Number.parseInt(part,10)||1,pages.length));
  const move=(n,t)=>a(zHref(m.date,String(n),params),t);
  const nav=word?'':'<div class="docpages">'+(!all&&number>1?move(number-1,'Prejšnja stran'):'')+
    '<label>Prikaz <select id="docpage">'+pages.map(p=>'<option value="'+p.n+'" '+(!all&&p.n===number?'selected':'')+'>Stran '+p.n+'</option>').join('')+'<option value="vse" '+(all?'selected':'')+'>Vse strani</option></select></label>'+
    (!all&&number<pages.length?move(number+1,'Naslednja stran'):'')+'</div>';
  const shown=all?pages:[pages[number-1]];
  const transNote='<div class="notebox ocr-note"><b>Samodejni '+(word?'prepis dokumenta':'OCR prepis')+'.</b> Besedilo je strojno razpoznano in lahko vsebuje napake (številke, imena, razpored v tabelah). Verodostojen je izvirnik'+(word?' (povezava do dokumenta)':' — primerjajte z isto stranjo PDF')+'. Odstranjeni so telefoni, e-pošta, hišne številke in identifikacijske številke (EMŠO, davčna), če se pojavijo.</div>';
  app.innerHTML='<div class="links">'+a(zHref('', '', params),query?'Nazaj na zadetke':'Vsi zapisniki')+a(key+'/seje/'+m.date,'Povzetek, sklepi in navzočnost')+link(m.pdf,word?'Izvirni zapisnik (Word)':'Izvirni zapisnik')+(m.docs||[]).filter(d=>d.url!==m.pdf).map(d=>link(d.url,d.name)).join('')+link(m.url,'Uradna stran seje')+'</div>'+
    head(m.title+' · '+day(m.date),word?'Prepis uradnega zapisnika (dokument Word, prikazan kot celota).':'Prepis uradnega zapisnika po straneh. Skenirane preglednice ohranijo številko strani, vrstni red celic v prepisu pa se lahko razlikuje od izvirnika.')+
    transNote+nav+
    shown.map(p=>{
      const ds=m.decisions.filter(d=>Number(d.page)===p.n);
      return '<section class="doc-sheet"><div class="sheet-head"><h3>'+(word?'Celoten prepis':('Stran '+p.n+' od '+pages.length))+'</h3>'+(word?link(m.pdf,'Odpri izvirnik'):link(pageLink(m,p.n),'Primerjaj z izvirnikom PDF'))+'</div><p class="meta">'+h(kindLabel(p,word))+'</p>'+
        (ds.length?'<div class="links">'+ds.map(d=>a(key+'/sklepi/'+dkey(m.date,d.id),'Odpri pregled sklepa '+d.id)).join('')+'</div>':'')+
        (p.text?'<div class="sheet-text">'+markedPassage(p.text,query)+'</div>':'')+'</section>';
    }).join('')+
    (!word&&!all&&number<pages.length?'<div class="links">'+move(number+1,'Nadaljuj na stran '+(number+1))+'</div>':'');
  const sel=document.getElementById('docpage');
  if(sel)sel.onchange=e=>{location.hash='#'+zHref(m.date,e.target.value,params)};
}
function showZapisniki(sub,params,part){
  if(sub==='manjkajo'){app.innerHTML=head('Pokritost arhiva','Kaj hrani arhiv MOL za '+mand.label+' in česa ni.')+OCR+coverage()+'<div class="links">'+a(key+'/zapisniki','Vsi zapisniki')+'</div>';return}
  const m=sub&&meetingOf(sub);
  const q=params.get('q')||filters.zapisniki.q||'';
  const need=m||!!q;
  if(need&&!corpora[key]?.pages){
    app.innerHTML='<p role="status">Odpiram prepise zapisnikov …</p>';
    loadCorpus(key).then(()=>{const r=route();if(r.parts[0]===key&&r.parts[1]==='zapisniki'){showZapisniki(r.parts[2],r.params,r.parts[3]);finishView('zapisniki',r.parts[2],r.parts[3])}}).catch(()=>{app.innerHTML='<p>Prepisov ni bilo mogoče naložiti. Osvežite stran ali odprite '+link(index.source,'uradni arhiv MOL')+'.</p>'});
    return;
  }
  if(m){
    const pages=corpora[key].pages[m.date];
    if(pages){drawMinute(m,pages,part||'',params);return}
    app.innerHTML=head(m.title,day(m.date)+' · '+mand.label)+OCR+'<p>Prepis tega zapisnika ni na voljo.</p><div class="links">'+link(m.pdf,'Izvirni zapisnik')+a(key+'/seje/'+m.date,'Seja')+'</div>';
    return;
  }
  const st=filters.zapisniki;
  if(params.has('q'))st.q=params.get('q');
  const corp=corpora[key];
  const pagesTotal=corp?Object.values(corp.pages).reduce((n,p)=>n+p.length,0):0;
  app.innerHTML=head('Iskanje po zapisnikih','Preiščite celotna besedila zapisnikov mandata '+mand.label.replace('Mandat ','')+'. Vpišite del imena ulice, temo ali številko sklepa. Več iskalnih izrazov se mora pojaviti na isti strani. Iščete lahko tudi brez šumnikov.')+OCR+
   '<div class="links">'+a(key+'/zapisniki/manjkajo','Pokritost arhiva')+'</div>'+
   filterForm(st,[['year','Leto',years(mand.meetings),'Vsa leta'],['mode','Vrsta seje',[['redna','Redna'],['izredna','Izredna'],['korespondenčna','Korespondenčna'],['brez','Brez zapisnika']]]],'Npr. Linhartova, sejnine, 3/3','Iskanje po besedilu')+
   '<p class="meta" id="corpus-meta">Viri so skenirani zapisniki MOL. Pri številkah, imenih in tabelah besedilo preverite na isti strani izvirnika.'+(pagesTotal?' V arhivu je '+pagesTotal+' strani prepisov, vključno s praznimi stranmi in zapisi Word kot eno enoto.':' Prepis se naloži, ko začnete iskati.')+'</p>';
  const update=()=>{
    const dest=document.getElementById('results');
    if(st.q&&!corpora[key]?.pages){
      dest.innerHTML='<p role="status">Nalaganje prepisov za iskanje …</p>';
      loadCorpus(key).then(()=>{const r=route();if(r.parts[0]===key&&r.parts[1]==='zapisniki'&&!r.parts[2]){showZapisniki(undefined,r.params);finishView('zapisniki')}}).catch(()=>{dest.innerHTML='<p>Prepisov ni bilo mogoče naložiti.</p>'});
      return;
    }
    const qw=queryWords(st.q||'');
    const meta=[...mand.meetings].sort((x,y)=>y.date.localeCompare(x.date));
    const shown=meta.filter(m=>(!st.year||m.date.startsWith(st.year))&&(!st.mode||(st.mode==='brez'?(!m.pdf&&m.vrsta!=='preklic'):m.vrsta===st.mode)));
    if(!qw.length){
      dest.innerHTML='<p class="num">Zapisniki · '+shown.filter(m=>m.pdf).length+' / '+mand.withMinutes+' &nbsp; | &nbsp; Seje na seznamu · '+shown.length+' / '+mand.meetings.length+'</p>'+shown.map(m=>{
        const pages=corp?.pages[m.date];
        const n=pages?pages.length:m.pages;
        const word=m.format==='docx';
        return '<article class="minute-hit"><span class="when">'+day(m.date)+'</span><div><h3>'+(m.pdf?a(zHref(m.date,word?'':'1'),m.title):h(m.title))+'</h3><p class="meta">'+(m.pdf?(word?'Prepis kot celota (dokument Word)':(n?'Strani v dokumentu · '+n:'Število strani: '+NONE))+' · sklepi · '+m.count:h(m.note||'Zapisnika ni.'))+'</p><div class="links">'+(m.pdf?link(m.pdf,'Izvirni zapisnik'):'')+a(key+'/seje/'+m.date,'Seja')+'</div></div></article>';
      }).join('');
      return;
    }
    let list=[],matched=0;
    for(const meet of shown){
      if(!meet.pdf||!corp?.pages[meet.date])continue;
      const pages=corp.pages[meet.date],ix=corp.index[meet.date];
      const found=pages.filter((p,i)=>qw.every(w=>ix[i].includes(w)));
      if(!found.length)continue;
      matched+=found.length;
      const word=meet.format==='docx'||pages.every(p=>p.kind==='docx');
      list.push('<article class="minute-hit"><span class="when">'+day(meet.date)+'</span><div><h3>'+a(zHref(meet.date,word?'':String(found[0].n),new URLSearchParams({q:st.q})),meet.title)+'</h3>'+
        '<p class="meta">Strani z zadetki · '+found.length+'</p>'+
        '<p class="passage">'+markedPassage(found[0].text,st.q,true)+'</p><div class="page-links">'+found.map(p=>a(zHref(meet.date,word?'':String(p.n),new URLSearchParams({q:st.q})),word?'Prepis':'Str. '+p.n)).join('')+'</div></div></article>');
    }
    dest.innerHTML='<p class="num">Zapisniki z zadetki · '+list.length+' / '+shown.filter(m=>m.pdf).length+' &nbsp; | &nbsp; Strani z zadetki · '+matched+'</p>'+(list.length?list.join(''):'<p class="notebox">Ni zadetkov. Poskusite s krajšim delom besede ali odstranite filter.</p>');
  };
  bind(st,update);
}

/* ---------- finance in delovanje ---------- */
function showFinance(sub){
  const tab=sub==='sklepi'?'sklepi':'delovanje';
  const rel=reliability(mand.meetings);
  const tabs='<div class="subtabs"><a href="#'+key+'/finance"'+(tab==='delovanje'?' aria-current="page"':'')+'>Delovanje po letih</a><a href="#'+key+'/finance/sklepi"'+(tab==='sklepi'?' aria-current="page"':'')+'>Finančni sklepi</a></div>';
  let body='';
  if(tab==='delovanje'){
    const ys=years(mand.meetings);
    body='<h2>Koliko je svet delal?</h2><p>Številke so izračunane iz seznama sej in izluščenih zapisnikov. Pri sejah brez zapisnika sklepov in prisotnosti ni mogoče šteti.</p><div class="tablewrap"><table><thead><tr><th>Leto</th><th>Seje (redne / izredne / korespondenčne)</th><th>Zapisnik dostopen</th><th>Izluščeni sklepi</th><th>Povprečna navzočnost na sejah v živo</th><th>Finančni sklepi</th></tr></thead><tbody>'+ys.map(y=>{
      const ms=mand.meetings.filter(m=>m.date.startsWith(y)&&m.vrsta!=='preklic');
      const live=ms.filter(m=>m.pdf&&!isRemote(m)&&m.attendance.members.length);
      let p=0,n=0;for(const m of live)for(const v of m.attendance.members)if(['present','partial','absent','excused'].includes(v.state)){n++;p+=Number(['present','partial'].includes(v.state))}
      return '<tr><td><b>'+y+'</b></td><td>'+ms.length+' ('+ms.filter(m=>m.vrsta==='redna').length+' / '+ms.filter(m=>m.vrsta==='izredna').length+' / '+ms.filter(m=>m.vrsta==='korespondenčna').length+')</td><td>'+ms.filter(m=>m.pdf).length+' / '+ms.length+'</td><td>'+ms.reduce((s,m)=>s+m.count,0)+'</td><td>'+(n?nf(p*100/n,0)+' % ('+live.length+' sej)':NONE)+'</td><td>'+mand.finance.filter(f=>f.date.startsWith(y)).length+'</td></tr>';
    }).join('')+'</tbody></table></div><p class="meta">Povprečje upošteva samo seje v živo z razbranim seznamom članov'+(rel.max?'; popoln seznam pomeni vsaj '+Math.ceil(0.75*rel.max)+' članov':'')+'.</p>'+
      '<div class="notebox"><b>Kaj zapisniki povedo o financah?</b> V zapisnikih so običajno le sklepi o potrditvi finančnega načrta, rebalansa, izvedbenega načrta in sejnin, pogosto s številkami v prilogah, ki niso del zapisnika. Zato tu ni letne primerjave načrta in porabe kot pri mandatu 2022–2026: ta podatek je '+NONE+'. Odprite '+a(key+'/finance/sklepi','finančne sklepe')+' ali izvirnik.</div>';
  }else{
    const rows=[...mand.finance].sort((x,y)=>y.date.localeCompare(x.date)||x.id.localeCompare(y.id,'sl',{numeric:true}));
    const withAmt=rows.filter(f=>f.amounts.length).length;
    body='<h2>Sklepi z denarno vsebino</h2><p>Sklepi, v katerih se pojavijo finančni načrt, rebalans, sredstva, sejnine ali zneski. Zneski so prepisani iz besedila sklepa po OCR in niso preverjeni; seštevkov namenoma ni.</p><p class="num">Finančni sklepi · '+rows.length+' &nbsp; | &nbsp; z razbranim zneskom · '+withAmt+' &nbsp; | &nbsp; brez zneska v besedilu · '+(rows.length-withAmt)+'</p><div class="tablewrap"><table><thead><tr><th>Datum</th><th>Sklep</th><th>Vrsta</th><th>Zneski v besedilu (OCR)</th></tr></thead><tbody>'+rows.map(f=>'<tr><td>'+a(key+'/seje/'+f.date,day(f.date))+'</td><td><b>'+a(key+'/sklepi/'+dkey(f.date,f.id),f.id)+'</b> · '+h(f.title)+'</td><td>'+h(finKinds[f.kind])+'</td><td>'+(f.amounts.length?h(f.amounts.join(' · '))+' (EUR)':NONE+' (znesek ni naveden ali je v prilogi)')+'</td></tr>').join('')+'</tbody></table></div>';
  }
  app.innerHTML=head('Finance in delovanje','Delovanje sveta ČS Bežigrad in sklepi z denarno vsebino v mandatu '+mand.label.replace('Mandat ','')+', kolikor jih zapisniki res vsebujejo.')+OCR+tabs+body;
}
/* ---------- usmerjanje ---------- */
function finishView(section,sub,part){
  crumbs(section,sub,part);
  if(!app.querySelector('.mandate-switch'))app.insertAdjacentHTML('afterbegin',switcher(section));
  document.title=(app.querySelector('h1')?.textContent||'Pregled')+' · '+mand.label+' · Savski zapisnik';
}
const views={seje:showSeje,sklepi:showSklepi,savsko:showSavsko,zapisniki:showZapisniki,finance:showFinance};
function load(k){return cache[k]?Promise.resolve(cache[k]):fetchJson(DATA+k+'.json?v='+V).then(d=>cache[k]=d)}
async function render(scroll){
  const {parts,params}=route();
  let [first,section,sub,part]=parts;
  if(first==='popis'){location.replace('#2018-2022/zapisniki/manjkajo');return}
  if(first&&!index.mandates.some(m=>m.key===first)){location.replace('#');return}
  if(first&&!section){location.replace('#'+first+'/seje');return}
  if(first&&!views[section]){location.replace('#'+first+'/seje');return}
  if(!first){mand=null;key=null;nav('');showChooser();crumbs();document.title='Starejši mandati · Savski zapisnik'}
  else{
    app.innerHTML='<p role="status">Nalaganje pregleda …</p>';
    mand=await load(first);
    if(mand.key!==first)return;
    if(key!==first){key=first;filters={seje:{q:'',year:'',mode:'',order:'count',view:'seje'},sklepi:{q:'',year:'',izid:'',seja:''},savsko:{q:'',place:'',kind:'',year:'',seja:''},zapisniki:{q:'',year:'',mode:''}}}
    nav(section);
    if(section==='zapisniki'&&sub&&sub!=='manjkajo'&&!corpora[first]?.pages){await loadCorpus(first)}
    views[section](sub,params,part);
    crumbs(section,sub,part);
    app.insertAdjacentHTML('afterbegin',switcher(section));
    document.title=(app.querySelector('h1')?.textContent||'Pregled')+' · '+mand.label+' · Savski zapisnik';
  }
  if(scroll){document.getElementById('vsebina').focus({preventScroll:true});window.scrollTo({top:0,behavior:'instant'})}
}
function setupNavigation(){
  const button=document.getElementById('menu-toggle'),sections=document.getElementById('sections');
  const menu=o=>{button.setAttribute('aria-expanded',String(o));sections.classList.toggle('menu-open',o)};
  button.onclick=()=>menu(button.getAttribute('aria-expanded')!=='true');
  sections.addEventListener('click',e=>{if(e.target.closest('a'))menu(false)});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&button.getAttribute('aria-expanded')==='true'){menu(false);button.focus()}});
  window.addEventListener('hashchange',()=>menu(false));
  document.querySelector('.skip').onclick=e=>{e.preventDefault();document.getElementById('vsebina').focus()};
}
setupNavigation();
fetchJson(DATA+'mandati.json?v='+V).then(d=>{index=d;render(false);window.addEventListener('hashchange',()=>render(true))}).catch(()=>{app.innerHTML='<p>Podatkov ni bilo mogoče naložiti. Osvežite stran ali odprite <a href="https://www.ljubljana.si/sl/seje-mestnega-sveta-odborov-in-komisij-mestnega-sveta-svetov-cetrtnih-skupnosti?c=3&amp;d=15">uradni arhiv sej</a>.</p>'});
