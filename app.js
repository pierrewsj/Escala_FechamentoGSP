(()=>{'use strict';
const $=id=>document.getElementById(id);
const state={reg:'',teamCode:'',person:null,config:null,selectedDay:1,adminToken:'',adminPeople:[],adminPosts:[],publicPeople:[],publicConfig:null,preview:false,snapshotLoaded:false,busy:false,timer:null};
const WEEK=['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'];
const ZONE='America/Sao_Paulo';
const api=()=>String(window.SHIFT_CONFIG?.API_URL||'').trim();
const todayISO=()=>{const parts=new Intl.DateTimeFormat('en-US',{timeZone:ZONE,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const data=Object.fromEntries(parts.filter(p=>p.type!=='literal').map(p=>[p.type,p.value]));return data.year+'-'+data.month+'-'+data.day;};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const monthLabel=m=>{if(!/^\d{4}-\d{2}$/.test(m||''))return 'Escala de referência • D01 a D31';const [y,mm]=m.split('-').map(Number);return new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric'}).format(new Date(y,mm-1,1,12));};
const validMonth=m=>/^20\d{2}-(0[1-9]|1[0-2])$/.test(m||'');
const numDays=m=>validMonth(m)?new Date(+m.slice(0,4),+m.slice(5,7),0).getDate():31;
const info=message=>{const t=$('toast');t.textContent=message;t.classList.add('show');clearTimeout(info.t);info.t=setTimeout(()=>t.classList.remove('show'),4300);};
const setConnection=(kind,txt)=>renderStatus(txt,kind);
const feedback=(id,message,good=false)=>{const el=$(id);el.textContent=message;el.className='feedback '+(good?'good':'');};
function checkConfig(){const url=api();if(!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec(?:\?.*)?$/.test(url)){throw new Error('Falta configurar assets/config.js com o URL /exec do Apps Script.');}return url;}
// Leitura JSONP: GET somente para consultar informações, nunca altera dados.
function requestOnce(action,params={},timeout=18000){
  const url=checkConfig();const name='shiftCb_'+Date.now()+'_'+Math.floor(Math.random()*1e9);
  return new Promise((resolve,reject)=>{
    let complete=false;
    const script=document.createElement('script');
    const cleanup=()=>{if(complete)return;complete=true;clearTimeout(timer);delete window[name];script.remove();};
    const timer=setTimeout(()=>{cleanup();reject(new Error('Tempo esgotado. Verifique o Apps Script e a internet.'));},timeout);
    window[name]=res=>{cleanup();resolve(res);};
    script.onerror=()=>{cleanup();reject(new Error('Falha de conexão. Verifique o link /exec e as permissões de implantação.'));};
    const qp=new URLSearchParams({action,callback:name,...params});
    script.src=url+(url.includes('?')?'&':'?')+qp.toString();
    script.async=true;document.head.appendChild(script);
  });
}
const pause=ms=>new Promise(r=>setTimeout(r,ms));
// Em falhas de redirecionamento do ContentService, repete apenas consultas GET.
// Ações de gravação (POST) nunca são reenviadas automaticamente.
async function request(action,params={},timeout=18000){
  const attempts=(action==='status'||action==='publicRoster')?1:3;
  let last;
  for(let i=0;i<attempts;i++){
    try{return await requestOnce(action,params,timeout);}
    catch(err){last=err;if(i+1<attempts)await pause(600+i*900);}
  }
  throw last;
}
const newRid=()=>window.crypto?.randomUUID?.()||('shift'+Date.now()+Math.random().toString(36).slice(2).padEnd(22,'0'));
// Envio POST cross-origin: não há acesso direto à resposta (mode:no-cors).
// Confirmamos resultado consultando um identificador aleatório no servidor.
async function submitAdmin(action,payload={}){
  if(!state.adminToken&&action!=='auth')throw new Error('Acesse a área administrativa primeiro.');
  const rid=newRid(),body={rid,action,token:state.adminToken,...payload};
  const data=JSON.stringify(body),url=checkConfig();
  let queued=false,usedBeacon=false,statusResponded=false,transportError='';
  // Primeiro tenta um envio simples pelo navegador; o PIN nunca entra no URL.
  if(action==='auth'&&typeof navigator.sendBeacon==='function'){
    try{
      usedBeacon=navigator.sendBeacon(url,new Blob([data],{type:'text/plain;charset=UTF-8'}));
      queued=usedBeacon;
    }catch(e){transportError=String(e?.message||e);}
  }
  if(!queued){
    try{
      await fetch(url,{method:'POST',mode:'no-cors',headers:{'Content-Type':'text/plain;charset=utf-8'},body:data,redirect:'follow',cache:'no-store'});
      queued=true;
    }catch(e){transportError=String(e?.message||e);}
  }
  async function poll(times){
    for(let k=0;k<times;k++){
      await pause(k<5?900:1400);
      let result;
      try{result=await request('status',{rid},7500);}
      catch{continue;}
      statusResponded=true;
      if(result?.pending)continue;
      if(result?.ok===true)return result;
      if(String(result?.error||'').includes('Ação desconhecida'))throw new Error('O Apps Script publicado não reconheceu a consulta de confirmação. Atualize a implantação para a versão do código mais recente.');
      throw new Error(result?.error||'O servidor recusou a solicitação.');
    }
    return null;
  }
  let result=await poll(action==='auth'?7:13);
  if(result)return result;
  // Segunda rota de entrega somente para autenticação, que não altera a planilha.
  // Nunca repetir automaticamente comandos administrativos para evitar duplicação.
  if(action==='auth'&&usedBeacon){
    try{
      await fetch(url,{method:'POST',mode:'no-cors',headers:{'Content-Type':'text/plain;charset=utf-8'},body:data,redirect:'follow',cache:'no-store'});
      queued=true;
    }catch(e){transportError=String(e?.message||e);}
    result=await poll(9);
    if(result)return result;
  }
  if(!queued)throw new Error('O navegador não conseguiu enviar a tentativa de acesso ao Apps Script. Confira a implantação e a conexão.');
  if(!statusResponded)throw new Error('A consulta de confirmação do Apps Script não respondeu. Verifique em Apps Script > Execuções se aparecem as funções doPost e doGet.');
  throw new Error('O Apps Script respondeu às consultas, mas não registrou a autenticação. Verifique se doPost aparece em Apps Script > Execuções e se a implantação está atualizada.');
}
function withButton(el,fn){el.addEventListener('click',async ev=>{
 ev.preventDefault();if(state.busy)return;
 state.busy=true;el.disabled=true;feedback('adminMessage','');
 const isLogin=el.id==='adminLoginBtn',oldText=el.textContent;
 if(isLogin){el.textContent='Verificando acesso...';$('adminLoginStatus').textContent='Conferindo a senha e a resposta do Apps Script...';$('adminLoginStatus').className='admin-login-status pending';}
 try{await fn();}
 catch(e){
   const msg=String(e?.message||'Não foi possível validar o acesso.');
   feedback('adminMessage',msg);
   if(isLogin){$('adminLoginStatus').textContent=msg+(msg.includes('confirmar a gravação')?' O servidor não confirmou a tentativa; isso não comprova que a senha está incorreta.':'');$('adminLoginStatus').className='admin-login-status error';}
 }
 finally{state.busy=false;el.disabled=false;if(isLogin)el.textContent=oldText;}
});}


function normalizePublicPerson(p){
 return {name:String(p.name||''),shift:String(p.shift||''),reg:String(p.reg||''),regime:String(p.regime||''),days:Array.isArray(p.days)?p.days:[],saturdays:p.saturdays||{}};
}
function matches(p,shift,q,day){
 const pass=shift==='all'||p.shift===shift;
 const v=(p.name+' '+p.shift+' '+(day?String(p.days[day-1]||''):' '+p.days.join(' '))).toLocaleLowerCase('pt-BR');
 return pass&&v.includes(q.toLocaleLowerCase('pt-BR'));
}
const activeDay=()=>Math.min(31,Math.max(1,Number($('dayInput').value)||1));
const pDay=(p,d)=>String(p.days?.[d-1]||'').trim();
function headerMonth(){
 const m=state.publicConfig?.month||'';
 return validMonth(m)?monthLabel(m):'Mês a confirmar';
}
function renderStatus(text,kind=''){
 $('syncIndicator').textContent=text;
 $('syncIndicator').className='connect-pill '+kind;
}
function setPublicData(people,config,preview){
 state.publicPeople=people.map(normalizePublicPerson).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
 state.publicConfig=config||{};state.preview=!!preview;
 renderAll();
 renderStatus(preview?'Prévia em conferência':'Atualizado',preview?'preview':'online');
 $('statusNotice').textContent=preview
 ?(state.snapshotLoaded?(window.SHIFT9132_LOCAL_ONLY?'EDIÇÕES LOCAIS • Salvas apenas neste aparelho. Exporte backup pela área Admin.':'PRÉVIA SALVA (17/12/2026) • A programação está em conferência e pode estar desatualizada.'):'PRÉVIA NÃO OFICIAL • Mês, regimes e postos ainda sujeitos a conferência. Não utilizar como escala definitiva.')
 :'Escala publicada • '+headerMonth();
 $('statusNotice').className='notice-banner '+(preview?'notice-warning':'notice-success');
}
function renderAll(){
 const all=state.publicPeople,day=activeDay();
 $('countAll').textContent=all.length||'—';
 $('countFirst').textContent=all.filter(p=>p.shift==='1º Turno').length||'—';
 $('countSecond').textContent=all.filter(p=>p.shift==='2º Turno').length||'—';
 $('dayReference').textContent='D'+pad(day);
 $('referenceMonth').textContent=headerMonth();
 renderToday();renderMonth();renderSaturdays();renderLoads();
}

function postLocation(code){const d=window.SHIFT_PREVIEW_SNAPSHOT?.postMap?.[String(code||'').toUpperCase()];if(!d)return '';return [...new Set([d.local,d.sector].filter(Boolean).map(t=>String(t).replace(/Pensilina/gi,'Pencilina')))].join(' • ');}
function renderToday(){
 const day=activeDay(),shift=$('todayShift').value,q=$('todaySearch').value.trim();
 const lst=state.publicPeople.filter(p=>matches(p,shift,q,day)).sort((a,b)=>{
   const missing=p=>!pDay(p,day)||pDay(p,day)==='A DEFINIR';
   return Number(missing(b))-Number(missing(a))||a.name.localeCompare(b.name,'pt-BR');
 });
 $('dayReference').textContent='D'+pad(day);$('todayTitle').textContent='Escala do dia '+pad(day);
 $('daySubtitle').textContent=shift==='all'?'Todos os turnos':shift;
 $('todayCount').textContent=lst.length+' colaboradores';
 $('todayBody').innerHTML=lst.length?lst.map(p=>{
  const post=pDay(p,day),missing=!post||post==='A DEFINIR';
  const name=(p.name||'').trim().split(/\s+/)[0].toUpperCase();
  const detail=missing?'Posto ainda não confirmado':postLocation(post)||'Distribuição de postos';
  return '<article class="staff-card'+(missing?' missing':'')+'"><div class="staff-name" title="'+esc(p.name)+'">'+esc(name)+'</div><div class="staff-code">'+esc(missing?'—':post)+'</div><div class="staff-sub">'+esc(p.shift+(p.regime?' • '+p.regime:''))+'</div><div class="staff-location">'+esc(detail)+'</div></article>';
 }).join(''):'<div class="empty-state">'+(state.publicPeople.length?(shift==='3º Turno'?'3º turno ainda não cadastrado na planilha.':'Nenhum colaborador encontrado.'):'Carregando a escala...')+'</div>';
}
function renderMonth(){
 const q=$('monthSearch').value.trim(),shift=$('monthShift').value,m=state.publicConfig?.month||'';
 const size=validMonth(m)?numDays(m):31;
 const list=state.publicPeople.filter(p=>matches(p,shift,q,0));
 $('monthTitle').textContent=validMonth(m)?'Escala • '+monthLabel(m):'Distribuição D01–D31 • mês não definido';
 $('monthCount').textContent=list.length+' colaboradores';
 const days=Array.from({length:size},(_,i)=>i+1);
 const header='<thead><tr><th class="first-column">Colaborador</th><th>Turno</th>'+days.map(d=>'<th class="'+(d===activeDay()?'today-col':'')+'">D'+pad(d)+'</th>').join('')+'</tr></thead>';
 const body=list.length?list.map(p=>'<tr><td class="first-column staff-name">'+esc(p.name)+'</td><td>'+esc(p.shift.replace(' Turno',''))+'</td>'+days.map(d=>{const post=pDay(p,d),missing=!post||post==='A DEFINIR';return '<td class="day-cell '+(missing?'missing-cell':'')+'" data-open-day="'+d+'" title="'+esc(p.name+' • Dia '+d+' • '+(post||'Sem posto'))+'">'+esc(missing?'—':post)+'</td>'}).join('')+'</tr>').join(''):'<tr><td class="empty-row" colspan="'+(size+2)+'">Nenhuma escala carregada.</td></tr>';
 $('monthTable').innerHTML=header+'<tbody>'+body+'</tbody>';
}
function renderSaturdays(){
 const q=$('satSearch').value.trim().toLocaleLowerCase('pt-BR'),rows=[];
 for(const p of state.publicPeople){
  for(const [date,v] of Object.entries(p.saturdays||{})){
   if(v&&v.status==='PUBLICADA'){
    const row={date,name:p.name,shift:p.shift,post:v.post||''};
    if((row.date+' '+row.name+' '+row.shift+' '+row.post).toLocaleLowerCase('pt-BR').includes(q))rows.push(row);
   }
  }
 }
 rows.sort((a,b)=>a.date.localeCompare(b.date)||a.name.localeCompare(b.name,'pt-BR'));
 $('satCount').textContent=rows.length+' registros';
 $('satBody').innerHTML=rows.length?rows.map(r=>'<tr><td>'+esc(r.date.split('-').reverse().join('/'))+'</td><td class="staff-name">'+esc(r.name)+'</td><td>'+esc(r.shift)+'</td><td><span class="post-pill">'+esc(r.post)+'</span></td></tr>').join(''):'<tr><td colspan="4" class="empty-row">Nenhum sábado HE publicado.</td></tr>';
}

function renderLoads(){
 const day=activeDay(),shift=$('todayShift').value;const map={};
 for(const p of state.publicPeople.filter(p=>matches(p,shift,'',day))){const post=pDay(p,day);if(post&&post!=='A DEFINIR')map[post]=(map[post]||0)+1;}
 const rows=Object.entries(map).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'pt-BR'));
 $('loadsCount').textContent=rows.length+' postos';
 $('loadsBody').innerHTML=rows.length?rows.map(([post,n])=>'<div class="legend-item"><strong>'+esc(post)+' <span style="float:right;color:#4decc7">'+n+'</span></strong><p>'+esc(postLocation(post)||'Posto na distribuição')+'</p></div>').join(''):'<div class="empty-state">Nenhum posto disponível.</div>';
}
function showSection(name){
 for(const el of document.querySelectorAll('.legacy-section'))el.classList.toggle('active',el.id==='view'+name[0].toUpperCase()+name.slice(1));
 document.querySelectorAll('[data-view]').forEach(el=>el.classList.toggle('active',el.dataset.view===name));
}
async function loadPublicRoster(){
 if(window.SHIFT9132_LOCAL_ONLY){state.snapshotLoaded=true;setPublicData(window.SHIFT_PREVIEW_SNAPSHOT.people||[],window.SHIFT_PREVIEW_SNAPSHOT.config||{},true);return;}
 const res=await request('publicRoster',{},11000);
 if(!res?.ok)throw new Error(res?.error||'Não foi possível carregar a escala.');
 state.snapshotLoaded=false;setPublicData(res.people||[],res.config||{},!!res.preview||!res.config?.published);
}
async function refresh(silent=false){
 try{
  renderStatus('Consultando...');
  if(state.adminToken)await loadAdmin();else await loadPublicRoster();
  if(!silent)info('Escala atualizada.');
 }catch(e){
  renderStatus(state.snapshotLoaded?'Prévia da escala':'Sem conexão',state.snapshotLoaded?'preview':'offline');
  const detail=String(e.message||'');
  $('statusNotice').textContent=state.snapshotLoaded
  ?'PRÉVIA SALVA • Dados copiados em 17/12/2026. A sincronização automática não está disponível; confirme a escala antes de utilizá-la.'
  :(detail.includes('Ação desconhecida')?'Atualize o Apps Script para habilitar a consulta sem login.':'Falha ao consultar a planilha: '+detail);
  $('statusNotice').className='notice-banner '+(state.snapshotLoaded?'notice-warning':'notice-error');
  renderAll();
  if(!silent)info('Falha na atualização.');
 }
}
function openCloudAdmin(){feedback('adminMessage','');$('adminModal').classList.remove('hidden');$('adminLogin').classList.toggle('hidden',!!state.adminToken);$('adminTools').classList.toggle('hidden',!state.adminToken);if(state.adminToken)loadAdmin().catch(e=>feedback('adminMessage',e.message));}
window.SHIFT9132OpenCloudAdmin=openCloudAdmin;
function openAdmin(){if(window.SHIFT9132LocalAdmin?.open){window.SHIFT9132LocalAdmin.open();return;}openCloudAdmin();}
async function loginAdmin(){
 const pin=$('adminPin').value.trim();
 if(pin.length<8)throw new Error('Informe a senha administrativa cadastrada nas propriedades do script (mínimo de 8 caracteres).');
 const res=await submitAdmin('auth',{pin});
 if(!res?.token)throw new Error('O servidor não retornou uma sessão administrativa válida.');
 state.adminToken=res.token;
 $('adminLoginStatus').textContent='Senha aceita. Carregando os dados administrativos...';
 $('adminLoginStatus').className='admin-login-status pending';
 await loadAdmin();
 $('adminPin').value='';
 $('adminLogin').classList.add('hidden');
 $('adminTools').classList.remove('hidden');
 $('adminLoginStatus').textContent='Acesso administrativo autorizado.';
 $('adminLoginStatus').className='admin-login-status good';
 info('Acesso administrativo autorizado.');
}
async function loadAdmin(){const r=await request('adminRoster',{token:state.adminToken});if(!r.ok)throw new Error(r.error||'Falha ao carregar cadastro.');state.adminPeople=r.people||[];state.config=r.config;state.adminPosts=r.posts||[];setPublicData(r.people||[],r.config||{},true);
  $('monthInput').value=validMonth(r.config?.month)?r.config.month:'';$('confirmPosts').checked=!!r.config?.confirmedPosts;
  $('pubStatus').textContent=r.config?.published?'Postos publicados para '+monthLabel(r.config.month):'Prévia não publicada';
  $('publishBtn').disabled=!!r.config?.published;$('unpublishBtn').disabled=!r.config?.published;
  fillAdminOptions();
}
function fillAdminOptions(){const staff=state.adminPeople;
  const posts=state.adminPosts.length?state.adminPosts:['69','70','CMP','71','72','73','74','75','76','77','G38','G15','G76','66AU','INT-89','FPT/CX','RÁDIO','Pens.','Ilha','FPT-CX','Int-89'];
  $('satPost').innerHTML=posts.map(p=>'<option value="'+esc(p)+'">'+esc(p)+'</option>').join('');
  $('satPerson').innerHTML=staff.map(p=>'<option value="'+esc(p.reg)+'">'+esc(p.name)+' • '+esc(p.shift)+'</option>').join('');
  changeShiftOptions();
}
function changeShiftOptions(){const group=state.adminPeople.filter(p=>p.shift===$('swapTurn').value);
  const html=group.map(p=>'<option value="'+esc(p.reg)+'">'+esc(p.name)+' ('+esc(p.reg)+')</option>').join('');
  const oldA=$('swapA').value,oldB=$('swapB').value;$('swapA').innerHTML=html;$('swapB').innerHTML=html;
  if(group.some(x=>x.reg===oldA))$('swapA').value=oldA;
  if(group.some(x=>x.reg===oldB))$('swapB').value=oldB;
  else if(group.length>1)$('swapB').selectedIndex=1;
}
async function saveThenReload(action,payload,description){await submitAdmin(action,payload);await loadAdmin();await refresh(true);feedback('adminMessage',description,true);info(description);}

function bind(){
 document.querySelectorAll('[data-view]').forEach(el=>el.addEventListener('click',()=>showSection(el.dataset.view)));
 $('prevDay').addEventListener('click',()=>{let n=activeDay();$('dayInput').value=n>1?n-1:31;renderAll()});
 $('nextDay').addEventListener('click',()=>{$('dayInput').value=activeDay()<31?activeDay()+1:1;renderAll()});
 $('dayInput').addEventListener('change',()=>{$('dayInput').value=activeDay();renderAll()});
 $('todayShift').addEventListener('change',()=>{$('monthShift').value=$('todayShift').value;renderAll();});
 $('todaySearch').addEventListener('input',renderToday);
 $('monthShift').addEventListener('change',renderMonth);
 $('monthSearch').addEventListener('input',renderMonth);
 $('satSearch').addEventListener('input',renderSaturdays);
 $('monthTable').addEventListener('click',ev=>{const td=ev.target.closest('[data-open-day]');if(td){$('dayInput').value=td.dataset.openDay;renderAll();showSection('today')}});
 $('refreshGlobal').addEventListener('click',()=>refresh());
 $('adminEntry').addEventListener('click',openAdmin);
 $('adminTestApi').addEventListener('click',async()=>{
   const el=$('adminLoginStatus'),btn=$('adminTestApi');
   btn.disabled=true;el.className='admin-login-status pending';el.textContent='Verificando se a API responde à consulta de diagnóstico...';
   try{
     const result=await request('health',{},11000);
     if(!result?.ok){
       el.className='admin-login-status error';
       el.textContent=String(result?.error||'Resposta incompatível.')+' O Apps Script publicado pode estar desatualizado.';
     }else if(!result.configured){
       el.className='admin-login-status error';
       el.textContent='A API respondeu, porém as propriedades TEAM_CODE ou ADMIN_PIN não estão configuradas nesta implantação.';
     }else{
       el.className='admin-login-status good';
       el.textContent='API respondeu ao diagnóstico ('+String(result.version||'versão não informada')+'). Agora podemos verificar o envio da autenticação.';
     }
   }catch(err){
     el.className='admin-login-status error';
     el.textContent='A API não respondeu ao teste: '+String(err?.message||'falha de conexão')+'.';
   }finally{btn.disabled=false;}
 });
 $('adminPin').addEventListener('keydown',ev=>{if(ev.key==='Enter'){ev.preventDefault();$('adminLoginBtn').click();}});
 $('closeAdmin').addEventListener('click',()=>{$('adminModal').classList.add('hidden')});
 $('adminModal').addEventListener('click',e=>{if(e.target===$('adminModal'))$('adminModal').classList.add('hidden')});
 $('swapTurn').addEventListener('change',changeShiftOptions);
 withButton($('adminLoginBtn'),loginAdmin);
 withButton($('saveMonth'),async()=>{const month=$('monthInput').value;if(!validMonth(month))throw new Error('Escolha um mês válido.');await saveThenReload('setMonth',{month},'Mês de referência salvo.')});
 withButton($('saveConfirm'),async()=>{await saveThenReload('confirmPosts',{confirmed:$('confirmPosts').checked},'Confirmação dos postos registrada.')});
 withButton($('swapBtn'),async()=>{const day=Number($('swapDay').value),regA=$('swapA').value,regB=$('swapB').value;if(!Number.isInteger(day)||day<1||day>31||!regA||!regB||regA===regB)throw new Error('Escolha dia e dois colaboradores diferentes.');if(!confirm('Confirma a troca de postos no dia '+day+'?'))return;await saveThenReload('swap',{day,regA,regB},'Troca gravada no Google Sheets.')});
 withButton($('publishBtn'),async()=>{if(!confirm('Publicar a distribuição de postos? Isto não valida as folgas.'))return;await saveThenReload('publish',{},'Distribuição publicada.')});
 withButton($('unpublishBtn'),async()=>{if(!confirm('Retirar a publicação da escala?'))return;await saveThenReload('unpublish',{},'Publicação retirada.')});
 withButton($('satSave'),async()=>{const date=$('satDate').value,reg=$('satPerson').value,post=$('satPost').value,status=$('satStatus').value;if(!date||!reg||!post)throw new Error('Preencha data, colaborador e posto.');if(new Date(date+'T12:00:00Z').getUTCDay()!==6)throw new Error('Escolha um sábado.');if(!confirm('Salvar sábado '+date+'?'))return;await saveThenReload('saturday',{date,reg,post,status},'Sábado salvo.')});
 withButton($('adminRefresh'),async()=>{await loadAdmin();feedback('adminMessage','Dados atualizados.',true)});
 $('adminLogout').addEventListener('click',()=>{state.adminToken='';state.adminPeople=[];state.adminPosts=[];$('adminModal').classList.add('hidden');$('adminTools').classList.add('hidden');$('adminLogin').classList.remove('hidden');$('adminPin').value='';refresh(true)});
 $('adminPreview').addEventListener('click',()=>{$('adminModal').classList.add('hidden')});
 window.addEventListener('online',()=>refresh(true));
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh(true)});
}
async function start(){
 bind();$('dayInput').value=Number(todayISO().slice(-2));
 if('serviceWorker' in navigator)navigator.serviceWorker.getRegistrations().then(rs=>rs.forEach(reg=>reg.unregister())).catch(()=>{});
 const snap=window.SHIFT_PREVIEW_SNAPSHOT;
 if(snap?.people?.length){state.snapshotLoaded=true;setPublicData(snap.people,snap.config||{},true);renderStatus('Prévia da escala','preview');}
 else renderAll();
 if(window.SHIFT9132_LOCAL_ONLY){renderStatus('Prévia local','preview');return;}
 if(!api()){renderStatus('Prévia da escala','preview');return;}
 await refresh(true);
 state.timer=setInterval(()=>{if(!document.hidden)refresh(true);},120000);
}

start();
})();
