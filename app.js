(()=>{'use strict';
const $=id=>document.getElementById(id);
const state={reg:'',teamCode:'',person:null,config:null,selectedDay:1,adminToken:'',adminPeople:[],adminPosts:[],publicPeople:[],publicConfig:null,preview:false,busy:false,timer:null};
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
const setConnection=(kind,txt)=>{$('connection').className='connection '+kind;$('connectionText').textContent=txt;};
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
  const attempts=action==='status'?1:3;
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
  try {await fetch(checkConfig(),{method:'POST',mode:'no-cors',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(body),redirect:'follow'});}catch(e){/* O POST pode ter chegado; a consulta abaixo confirma se foi processado. */}
  for(let k=0;k<17;k++){
    await pause(k<5?700:1200);
    let result;try{result=await request('status',{rid},9000);}catch{continue;}
    if(result?.pending)continue;
    if(result?.ok===true)return result;
    throw new Error(result?.error||'Operação não foi concluída.');
  }
  throw new Error('Não foi possível confirmar a gravação. Confira a planilha antes de tentar novamente.');
}
function withButton(el,fn){el.addEventListener('click',async ev=>{ev.preventDefault();if(state.busy)return;state.busy=true;el.disabled=true;feedback('adminMessage','');try{await fn();}catch(e){feedback('adminMessage',e.message);}finally{state.busy=false;el.disabled=false;}});}

function normalizePublicPerson(p) {
  return {name:String(p.name||''),shift:String(p.shift||''),reg:p.reg||'',regime:p.regime||'',days:Array.isArray(p.days)?p.days:[],saturdays:p.saturdays||{}};
}
function renderTeamList() {
  const q=String($('teamSearch').value||'').trim().toLocaleLowerCase('pt-BR');
  const list=state.publicPeople.map((p,i)=>({...p,index:i})).filter(p=>(p.name+' '+p.shift).toLocaleLowerCase('pt-BR').includes(q));
  $('teamList').innerHTML=list.length?list.map(p=>'<button type="button" class="team-person" data-person="'+p.index+'"><strong>'+esc(p.name)+'</strong><span>'+esc(p.shift)+'</span></button>').join(''):'<p class="muted">Nenhum colaborador disponível.</p>';
}
function setPublicData(people,config,preview=false) {
  state.publicPeople=people.map(normalizePublicPerson).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
  state.publicConfig=config||{};
  state.preview=preview;
  const n=state.publicPeople.length;
  $('teamStatus').textContent=preview?(n?'PRÉVIA NÃO OFICIAL • '+n+' colaboradores • mês '+(state.publicConfig.month||'a confirmar'):'Escala em conferência • carregamento ainda não concluído'):(n?n+' colaboradores disponíveis • '+(state.publicConfig.month||'mês ainda não informado'):'Escala ainda não publicada.');
  renderTeamList();
}
async function loadPublicRoster() {
  const res=await request('publicRoster');
  if(!res?.ok)throw new Error(res?.error||'Falha ao carregar escala pública.');
  setPublicData(res.people||[],res.config||{},!!res.preview||!res.config?.published);
  setConnection('online',res.config?.published?'Escala publicada':'Prévia de escala');
}
function showPerson(person) {
  state.person=person;
  state.config=state.publicConfig||{};
  $('loginView').classList.add('hidden');
  $('appView').classList.remove('hidden');
  const today=todayISO(),m=state.config?.month||'';
  state.selectedDay=validMonth(m)&&today.slice(0,7)===m?+today.slice(-2):1;
  render();
  setConnection('online',state.preview?'Prévia em conferência':'Consulta disponível');
}
async function refresh(silent=false) {
  const was=state.person?state.person.name+'|'+state.person.shift:'';
  try {
    if(state.adminToken) await loadAdmin();
    else await loadPublicRoster();
    if(was) {
      const p=state.publicPeople.find(p=>p.name+'|'+p.shift===was);
      if(p)showPerson(p);
      else viewTeam();
    }
    if(!silent)info('Escala atualizada.');
  } catch(e) {
    setConnection('offline','Conexão indisponível');
    $('teamStatus').textContent='Não foi possível consultar a escala: '+e.message;
    if(!silent)info('Falha de atualização: '+e.message);
  }
}
function viewTeam() {
  state.person=null;
  state.config=state.publicConfig;
  $('loginView').classList.remove('hidden');
  $('appView').classList.add('hidden');
  $('adminModal').classList.add('hidden');
  renderTeamList();
}
function logout(){viewTeam();}
function effectivePost(day){
  const p=state.person,c=state.config||{},m=c.month;
  if(!p)return {label:'—',note:''};
  if(validMonth(m)&&day>numDays(m))return{label:'Sem data',note:'O mês escolhido não tem esse dia.'};
  const date=validMonth(m)?m+'-'+pad(day):'';
  if(date){const saturday=new Date(+date.slice(0,4),+date.slice(5,7)-1,day,12).getDay()===6;
    if(saturday){const v=p.saturdays?.[date];return v?{label:v.post||'Sem posto',note:'Sábado HE • designação publicada',special:true}:{label:'Sem HE publicada',note:'Sábado: designação manual pela administração',special:true};}}
  const post=String(p.days?.[day-1]||'');
  if(!post||post==='A DEFINIR')return{label:'Não definido',note:'Posto não informado',special:true};
  return{label:post,note:c.published?'Distribuição publicada':'Prévia de distribuição'};
}
function render(){const p=state.person,c=state.config||{};if(!p)return;
  $('welcome').textContent='Olá, '+p.name.split(' ')[0]+'!';
  $('identity').textContent=p.name+' • Registro '+p.reg;
  $('myShift').textContent=p.shift;
  $('myReg').textContent='Equipe 9132';
  $('myRegime').textContent=p.regime||'A confirmar';
  $('lastFetch').textContent=new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:ZONE});
  $('publicationWarning').className='warning '+(c.published?'published':'');
  $('publicationWarning').textContent=c.published?'POSTOS PUBLICADOS • '+monthLabel(c.month)+'. A consulta mostra designações de postos, não confirmação de folga ou presença.':'EM CONFERÊNCIA • '+(validMonth(c.month)?'mês '+monthLabel(c.month):'mês de referência ainda não informado')+'. Os postos são uma proposta e não devem ser considerados escala oficial.';
  const month=c.month||'';$('monthTitle').textContent=monthLabel(month);
  $('monthSubtitle').textContent=validMonth(month)?'Dias do mês selecionado • sábados HE por publicação manual.':'Sequência D01–D31 sem mês/ano confirmado.';
  const today=todayISO();
  if(validMonth(month)&&today.slice(0,7)===month){
    const v=effectivePost(+today.slice(-2));$('todayPost').textContent=v.label;$('todaySub').textContent=v.note;$('todayDate').textContent='HOJE • '+today.split('-').reverse().join('/');
  }else{
    $('todayPost').textContent='Sem referência';$('todaySub').textContent='O mês da escala não corresponde ao mês atual ou não foi definido.';$('todayDate').textContent='CONSULTE A SEQUÊNCIA ABAIXO';
  }
  renderCalendar();renderSelected();
}
function renderCalendar(){const month=state.config?.month||'',hasMonth=validMonth(month),count=numDays(month),today=todayISO();
  $('weekHeaders').classList.toggle('hidden',!hasMonth);
  $('weekHeaders').innerHTML=WEEK.map(d=>'<span>'+d+'</span>').join('');
  let html='';if(hasMonth){const d=new Date(+month.slice(0,4),+month.slice(5,7)-1,1,12).getDay();const padLeft=(d+6)%7;html+=Array(padLeft).fill('<span class="cal blank" aria-hidden="true"></span>').join('');}
  for(let day=1;day<=count;day++){
    const v=effectivePost(day),cur=hasMonth&&today===month+'-'+pad(day);
    html+='<button type="button" class="cal '+(v.special?'missing ':'')+(cur?'today ':'')+(state.selectedDay===day?'selected':'')+'" data-day="'+day+'" aria-label="Dia '+day+': '+esc(v.label)+'"><span class="date">'+pad(day)+'</span><span class="post">'+esc(v.label)+'</span></button>';
  }
  $('calendar').innerHTML=html;
}
function renderSelected(){const day=state.selectedDay,m=state.config?.month||'',v=effectivePost(day);$('selectedTitle').textContent='Dia '+pad(day)+(validMonth(m)?'/'+m.split('-')[1]+'/'+m.split('-')[0]:'');$('selectedPost').textContent=v.label;$('selectedInfo').textContent=v.note;}
function openAdmin(){feedback('adminMessage','');$('adminModal').classList.remove('hidden');$('adminLogin').classList.toggle('hidden',!!state.adminToken);$('adminTools').classList.toggle('hidden',!state.adminToken);if(state.adminToken)loadAdmin().catch(e=>feedback('adminMessage',e.message));}
async function loginAdmin(){const pin=$('adminPin').value.trim();if(pin.length<8)throw new Error('Digite a senha administrativa (mínimo de 8 caracteres).');const res=await submitAdmin('auth',{pin});$('adminPin').value='';state.adminToken=res.token;$('adminLogin').classList.add('hidden');$('adminTools').classList.remove('hidden');await loadAdmin();info('Acesso administrativo autorizado.');}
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
  $('teamSearch').addEventListener('input',renderTeamList);
  $('teamList').addEventListener('click',ev=>{const btn=ev.target.closest('[data-person]');if(!btn)return;const p=state.publicPeople[Number(btn.dataset.person)];if(p)showPerson(p);});
  $('teamRefresh').addEventListener('click',()=>refresh());
  $('refreshBtn').addEventListener('click',()=>refresh());$('logoutBtn').addEventListener('click',logout);
  $('calendar').addEventListener('click',ev=>{const el=ev.target.closest('[data-day]');if(!el)return;state.selectedDay=Number(el.dataset.day);renderCalendar();renderSelected();});
  $('adminOpen').addEventListener('click',openAdmin);$('adminEntry').addEventListener('click',openAdmin);$('closeAdmin').addEventListener('click',()=>$('adminModal').classList.add('hidden'));
  $('adminLogout').addEventListener('click',async()=>{state.adminToken='';state.adminPeople=[];state.adminPosts=[];$('adminLogin').classList.remove('hidden');$('adminTools').classList.add('hidden');$('adminPin').value='';feedback('adminMessage','Sessão administrativa encerrada.',true);viewTeam();await refresh(true);});
  $('adminPreview').addEventListener('click',viewTeam);
  $('adminModal').addEventListener('click',e=>{if(e.target===$('adminModal'))$('adminModal').classList.add('hidden');});
  $('swapTurn').addEventListener('change',changeShiftOptions);
  withButton($('adminLoginBtn'),loginAdmin);
  withButton($('saveMonth'),async()=>{const month=$('monthInput').value;if(!validMonth(month))throw new Error('Escolha um mês válido.');await saveThenReload('setMonth',{month},'Mês de referência salvo.');});
  withButton($('saveConfirm'),async()=>{await saveThenReload('confirmPosts',{confirmed:$('confirmPosts').checked},'Confirmação dos postos registrada.');});
  withButton($('swapBtn'),async()=>{const day=Number($('swapDay').value),regA=$('swapA').value,regB=$('swapB').value;if(!Number.isInteger(day)||day<1||day>31||!regA||!regB||regA===regB)throw new Error('Escolha dia e dois colaboradores diferentes.');if(!confirm('Confirma a troca de postos entre os colaboradores no dia '+day+'?'))return;await saveThenReload('swap',{day,regA,regB},'Troca gravada no Google Sheets.');});
  withButton($('publishBtn'),async()=>{if(!confirm('Publicar a distribuição de postos? Isso NÃO valida automaticamente as folgas.'))return;await saveThenReload('publish',{},'Postos publicados para consulta.');});
  withButton($('unpublishBtn'),async()=>{if(!confirm('Retirar a publicação dos postos?'))return;await saveThenReload('unpublish',{},'Publicação retirada; escala voltou à prévia.');});
  withButton($('satSave'),async()=>{const date=$('satDate').value,reg=$('satPerson').value,post=$('satPost').value,status=$('satStatus').value;if(!date||!reg||!post)throw new Error('Preencha data, colaborador e posto.');if(new Date(date+'T12:00:00Z').getUTCDay()!==6)throw new Error('Escolha um sábado.');if(!confirm('Salvar sábado '+date+' para o colaborador selecionado?'))return;await saveThenReload('saturday',{date,reg,post,status},'Sábado salvo na planilha.');});
  withButton($('adminRefresh'),async()=>{await loadAdmin();feedback('adminMessage','Dados administrativos atualizados.',true);});
  window.addEventListener('online',()=>refresh(true));
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh(true);});
}
async function start(){bind();
  if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('./sw.js').catch(()=>{});
  if(!api()){setConnection('offline','Configuração pendente');$('teamStatus').textContent='Falta configurar a URL da API.';return;}
  try{await loadPublicRoster();}catch(e){setConnection('offline','API indisponível');$('teamStatus').textContent='Não foi possível carregar a escala. '+(String(e.message||'').includes('Ação desconhecida')?'Atualize o código e a implantação do Apps Script para aceitar a ação publicRoster.':e.message);}
  state.timer=setInterval(()=>{if(!document.hidden)refresh(true);},120000);
}

start();
})();
