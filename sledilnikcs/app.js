(function(){
  const $=s=>document.querySelector(s), esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const IME={statut:'Statut MOL',poslovnik:'Poslovnik MS MOL',zls:'ZLS',zgodovina:'Zgodovina'};
  const POM={visoka:'Zelo pomembno za ČS',srednja:'Pomembno za ČS',nizka:''};
  const RAZ={obrazlozitev:'Razlog iz besedila akta',sklepanje:'Sklepanje (ni uradna obrazložitev)',ni_podatka:'Razloga nismo našli'};
  let D, stanje={p:'',q:'',vrsta:'',pom:false,prim:false,r:''};
  const STANJE={preverjeno:'Preverjeno v viru',delno:'Delno preverjeno',ni_vira:'Ni vira / vrzel'};
  const leto=x=>{const m=/^\d{4}/.exec(String(x.datum||''));if(m)return m[0];const u=/\/(\d\d)\b/.exec(x.ul||'');return u?(+u[1]>40?'19':'20')+u[1]:'?';};
  const fmt=d=>{if(!d||/^\d{4}$/.test(d))return (d?'leto '+d+', ':'')+'točen datum ni preverjen';const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(d);return m?`${+m[3]}. ${+m[2]}. ${m[1]}`:d;};
  const link=u=>u?`<a href="${esc(u)}" target="_blank" rel="noopener">${esc(u.replace(/^https?:\/\//,'').slice(0,70))}${u.length>78?'…':''}</a>`:'';

  function lcsDiff(a,b){
    const A=a.split(/(\s+)/), B=b.split(/(\s+)/);
    const n=A.length,m=B.length;
    if(n*m>400000){return esc(b);} // fallback
    const dp=Array.from({length:n+1},()=>new Uint16Array(m+1));
    for(let i=n-1;i>=0;i--) for(let j=m-1;j>=0;j--) dp[i][j]=A[i]===B[j]?dp[i+1][j+1]+1:Math.max(dp[i+1][j],dp[i][j+1]);
    let i=0,j=0,h='';
    while(i<n&&j<m){
      if(A[i]===B[j]){h+=esc(A[i]);i++;j++;}
      else if(dp[i+1][j]>=dp[i][j+1]){if(A[i].trim())h+=`<del class="diff-old">${esc(A[i])}</del>`;else h+=esc(A[i]);i++;}
      else {if(B[j].trim())h+=`<ins class="diff-new">${esc(B[j])}</ins>`;else h+=esc(B[j]);j++;}
    }
    while(i<n){if(A[i].trim())h+=`<del class="diff-old">${esc(A[i])}</del>`;else h+=esc(A[i]);i++;}
    while(j<m){if(B[j].trim())h+=`<ins class="diff-new">${esc(B[j])}</ins>`;else h+=esc(B[j]);j++;}
    return h;
  }
  function primerjava(p){
    const manjka=p.prej_manjka || /nismo odprli|ni preverjeno|urejal drugo vsebino/i.test(p.prej||'');
    const nov=(/^\(\s*člena ni bilo/i.test(p.prej||''));
    const crtan=/črtan/i.test(p.potem||'');
    let telo;
    if(manjka){
      telo=`<div class="ni-besedila"><b>Besedila prej nismo odprli.</b> ${esc(p.prej)} ${p.opis_prej?`<br><small>${esc(p.opis_prej)}</small>`:''}</div>
        <div class="diff-telo"><span class="diff-legenda">POTEM (kar imamo)</span>${esc(p.potem)}${p.opis_potem?`<small style="display:block;color:var(--dim);margin-top:6px">${esc(p.opis_potem)}</small>`:''}</div>`;
    } else {
      telo=`<p class="diff-legenda"><del class="diff-old">staro prečrtano</del> · <ins class="diff-new">novo poudarjeno</ins></p>
        <div class="diff-telo">${nov?'<p><i>Tega člena prej ni bilo.</i></p>':''}${crtan?'':''}${lcsDiff(nov?"":p.prej,p.potem)}</div>`;
      telo+=`<details class="pp-src"><summary>Celotno besedilo prej in potem</summary><div class="pp"><div class="prej"><span class="lbl">PREJ</span>${esc(p.prej)}${p.opis_prej?`<small>${esc(p.opis_prej)}</small>`:''}${p.vir_prej?`<small>Vir: ${link(p.vir_prej)}</small>`:''}</div>
        <div class="potem"><span class="lbl">POTEM</span>${esc(p.potem)}${p.opis_potem?`<small>${esc(p.opis_potem)}</small>`:''}${p.vir_potem?`<small>Vir: ${link(p.vir_potem)}</small>`:''}</div></div></details>`;
    }
    return `<div class="diff-okvir"><h4>${esc(p.clen)}</h4>${telo}</div>`;
  }
  function vrstice(x){
    const prim=(x.primerjave||[]).length?(x.primerjave.map(primerjava).join('')):`<div class="ni-besedila">Pri tem vnosu ni primerjave prej in potem. ${
      x.vrsta==='uradno prečiščeno besedilo'?'Gre za prečiščeno besedilo, ne za novo spremembo.'
      :x.vrsta==='popravek'?'Gre za popravek objave.'
      :'Besedil prej in potem še nismo odprli oziroma za ta vnos niso na voljo.'}</div>`;
    const oznake=(x.vpliv_podrocja||[]).map(t=>`<span class="tag">${esc(t)}</span>`).join('');
    return `<details class="item" id="${esc(x.id)}"><summary><div class="sumText">
      <span class="sumMeta"><span class="tag ${x.predpis}">${IME[x.predpis]}</span>${POM[x.pomembnost]?`<span class="tag visoka">${POM[x.pomembnost]}</span>`:''}${x.primerjave&&x.primerjave.length?'<span class="tag">prej / potem</span>':''}<span class="ul">${esc(x.ul)} · ${fmt(x.datum)}</span></span>
      <strong>${esc(x.naslov)}</strong></div><span class="expand" aria-hidden="true"></span></summary>
      <div class="body"><dl>
      <dt>Vrsta</dt><dd>${esc(x.vrsta)}</dd>
      ${x.cleni?`<dt>Členi</dt><dd>${esc(x.cleni)}</dd>`:''}
      <dt>Kaj se je spremenilo</dt><dd>${esc(x.povzetek||'Povzetka vsebine še nimamo.')}</dd></dl>
      <p class="ai">AI povzetek, ni uradno besedilo</p>
      ${x.razlog?`<div class="razlog"><b>${esc(RAZ[x.razlog_tip]||'Razlog')}:</b> ${esc(x.razlog)}</div>`:''}
      ${x.vpliv?`<div class="vpliv"><b>Na kaj je to vplivalo:</b> ${esc(x.vpliv)}${oznake?`<div class="oznake">${oznake}</div>`:''}</div>`:''}
      ${x.pomen_za_cs && !x.vpliv?`<div class="pomen"><b>Pomen za četrtne skupnosti in prebivalce:</b> ${esc(x.pomen_za_cs)}</div>`:''}
      ${prim}
      ${x.opomba?`<p class="prever"><b>Opomba:</b> ${esc(x.opomba)}</p>`:''}
      <p class="prever"><b>Preverjeno:</b> ${esc(x.preverjeno)}</p>
      <p class="prever"><b>Vir:</b> ${link(x.vir)}</p></div></details>`;
  }
  function pregled(){
    const p=D.pregled_cs; if(!p) return;
    const hide=stanje.p&&stanje.p!=='poslovnik'&&stanje.p!=='';
    // always show when all or when relevant; show full on all/statut/zls/poslovnik, hide only? Show always - it's the key overview.
    $('#pregled').innerHTML=`<h3 id="pregled-naslov">Najpomembnejše za ČS Bežigrad</h3>
      <p class="ai">${esc(p.opozorilo)}</p>
      <p>${esc(p.uvod)}</p>
      <ol class="tocnica">${p.tocnica.map(t=>`<li><time>${esc(t.leto)}</time><div><a href="#${esc(t.id)}">${esc(t.ul)}</a> — ${esc(t.kratko)}</div></li>`).join('')}</ol>`;
  }
  function rodovnik(){
    const R=D.rodovnik; if(!R) return;
    const tabs=[['','Skupaj'],['statut','Statut MOL'],['poslovnik','Poslovnik MS MOL'],['zls','ZLS']];
    const k=R.koraki.filter(x=>!stanje.r||x.predpisi.includes(stanje.r));
    let zadnje='';
    const li=k.map(x=>{const ob=x.obdobje!==zadnje?`<li class="obd">${esc(x.obdobje)}</li>`:'';zadnje=x.obdobje;
      return ob+`<li class="rk st-${esc(x.stanje)}" id="${esc(x.id)}"><time>${esc(x.leto)}</time><div class="rk-telo">
        <div class="sumMeta">${x.predpisi.map(p=>`<span class="tag ${p}">${IME[p]}</span>`).join('')}<span class="tag st">${esc(STANJE[x.stanje]||x.stanje)}</span></div>
        <h4>${esc(x.akt)}</h4><p class="ul">${esc(x.objava)}</p>
        <p><b>Kaj je urejal:</b> ${esc(x.ureja)}</p>
        <div class="vpliv"><b>Kaj je prešlo v današnja pravila</b> <span class="ai">${esc(R.opozorilo)}</span><br>${esc(x.preslo)}</div>
        ${x.opomba?`<p class="prever"><b>Opomba:</b> ${esc(x.opomba)}</p>`:''}
        <p class="prever"><b>Vir:</b> ${x.viri.map(v=>`<a href="${esc(v.url)}" target="_blank" rel="noopener">${esc(v.ime)}</a>`).join(' · ')}${x.vnos?` · <a href="#${esc(x.vnos)}" class="na-vnos">vnos v sledilniku</a>`:''}</p>
      </div></li>`;}).join('');
    $('#rodovnik').innerHTML=`<h3 id="rodovnik-naslov">Rodovnik / Zgodovinske korenine</h3>
      <p class="ai">${esc(R.opozorilo)}</p><p>${esc(R.opis)}</p>
      <div class="rtabs" role="group" aria-label="Rodovnik po predpisu">${tabs.map(([v,t])=>`<button type="button" data-r="${v}" aria-pressed="${stanje.r===v}">${t} (${R.koraki.filter(x=>!v||x.predpisi.includes(v)).length})</button>`).join('')}</div>
      <ol class="rcas">${li}</ol>
      <details class="vrzeli"><summary>Česar nismo našli (${R.vrzeli.length})</summary><ul>${R.vrzeli.map(v=>`<li>${esc(v)}</li>`).join('')}</ul><p class="prever">${esc(R.tfl)}</p></details>`;
  }
  function izris(){
    const q=stanje.q.toLowerCase();
    const s=D.spremembe.filter(x=>(!stanje.p||x.predpis===stanje.p)&&(!stanje.vrsta||x.vrsta===stanje.vrsta)
      &&(!stanje.pom||x.pomembnost!=='nizka')&&(!stanje.prim||(x.primerjave||[]).length)
      &&(!q||JSON.stringify(x).toLowerCase().includes(q)));
    s.sort((a,b)=>(/^\d{4}-/.test(a.datum)?a.datum:leto(a)).localeCompare(/^\d{4}-/.test(b.datum)?b.datum:leto(b)));
    $('#num').textContent=`Prikazanih ${s.length} od ${D.spremembe.length} vnosov`;
    let h='',zadnje='';
    for(const x of s){const l=leto(x);if(l!==zadnje){h+=`<h3 class="leto">${l}</h3>`;zadnje=l}h+=vrstice(x)}
    $('#app').innerHTML=h?`<div class="rows">${h}</div>`:'<p>Ni zadetkov.</p>';
    const p=D.predpisi.find(p=>p.id===stanje.p);
    $('#opis').innerHTML=p&&p.veljavno?`<div class="zgod"><b>${esc(p.ime)}</b> · veljavno besedilo: ${esc(p.veljavno)} · ${link(p.vir)}</div>`
      :stanje.p==='zgodovina'?`<div class="zgod"><b>Zgodovina.</b> Do leta 1994 je bilo mesto Ljubljana skupnost petih občin: Bežigrad, Center, Moste-Polje, Šiška in Vič-Rudnik. Pod občinami so delovale krajevne skupnosti, skupščine pa so imele po ustavi SRS iz leta 1974 tri zbore (delegatski sistem). Z Ustavo RS 1991 in ZLS 1993 so nastale nove občine, Mestna občina Ljubljana pa je ožje dele (četrtne skupnosti) dokončno uredila s statutom 2001. Česar nismo našli, je izrecno navedeno v vnosih.</div>`:'';
    document.querySelectorAll('#sections button').forEach(b=>b.setAttribute('aria-current',String(b.dataset.p===stanje.p)));
    pregled();
    const hsh=location.hash.slice(1); if(hsh&&document.getElementById(hsh)){const el=document.getElementById(hsh);el.open=true;el.scrollIntoView({block:'start'});}
  }
  fetch('podatki.json?v=6').then(r=>r.json()).then(d=>{D=d;
    const st={};d.spremembe.forEach(x=>st[x.predpis]=(st[x.predpis]||0)+1);
    const obd=k=>{const l=d.spremembe.filter(x=>x.predpis===k).map(leto).filter(x=>x!=='?').sort();return l.length?`${l[0]}–${l[l.length-1]}`:''};
    $('#stevci').innerHTML=Object.keys(IME).map(k=>`<div class="stevec"><b>${st[k]||0}</b>${IME[k]} · ${obd(k)}</div>`).join('');
    $('#sections').innerHTML=[['','Vse'],...Object.entries(IME)].map(([k,v])=>`<button type="button" data-p="${k}">${v}${k?` (${st[k]||0})`:''}</button>`).join('');
    $('#sections').addEventListener('click',e=>{const b=e.target.closest('button');if(b){stanje.p=b.dataset.p;history.replaceState(null,'',b.dataset.p?`?predpis=${b.dataset.p}`:location.pathname);izris();}});
    $('#pregled').addEventListener('click',e=>{const a=e.target.closest('a[href^="#"]');if(!a)return;e.preventDefault();const id=a.getAttribute('href').slice(1);stanje.p='';stanje.pom=false;stanje.prim=false;$('#pomembno').checked=false;$('#primerjave').checked=false;history.replaceState(null,'','#'+id);izris();});
    [...new Set(d.spremembe.map(x=>x.vrsta))].sort().forEach(v=>$('#vrsta').insertAdjacentHTML('beforeend',`<option>${esc(v)}</option>`));
    $('#q').addEventListener('input',e=>{stanje.q=e.target.value;izris();});
    $('#vrsta').addEventListener('change',e=>{stanje.vrsta=e.target.value;izris();});
    $('#pomembno').addEventListener('change',e=>{stanje.pom=e.target.checked;izris();});
    $('#primerjave').addEventListener('change',e=>{stanje.prim=e.target.checked;izris();});
    const u=new URLSearchParams(location.search).get('predpis');if(u&&IME[u])stanje.p=u;
    $('#rodovnik').addEventListener('click',e=>{const b=e.target.closest('button[data-r]');if(b){stanje.r=b.dataset.r;rodovnik();return;}
      const a=e.target.closest('a.na-vnos');if(!a)return;e.preventDefault();const id=a.getAttribute('href').slice(1);stanje.p='';stanje.q='';stanje.vrsta='';stanje.pom=false;stanje.prim=false;$('#q').value='';$('#vrsta').value='';$('#pomembno').checked=false;$('#primerjave').checked=false;history.replaceState(null,'','#'+id);izris();});
    rodovnik();
    izris();
  }).catch(()=>{$('#app').innerHTML='<p>Podatkov ni bilo mogoče naložiti.</p>'});
})();
