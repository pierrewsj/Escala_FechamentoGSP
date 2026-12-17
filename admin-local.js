/* 9132 • Administração funcional da prévia no aparelho, sem backend e sem PIN corporativo.
   Altera somente localStorage do navegador. Para uso oficial, religar a API segura. */
(()=>{'use strict';
const KEY='gsp9132_localdata_v1';
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const shifts=['1º Turno','2º Turno','3º Turno'];
const initial=window.SHIFT_PREVIEW_SNAPSHOT||{people:[],config:{month:'',published:false}};
let data=JSON.parse(JSON.stringify(initial)),tab='staff',editingIndex=0;
const defaultDate=()=>new Date().toLocaleDateString('en-CA',{timeZone:'America/Sao_Paulo'});
const css=`
#localAdminOverlay{position:fixed;inset:0;background:#010812e8;z-index:10000;display:none;align-items:center;justify-content:center;padding:12px}
#localAdminOverlay.visible{display:flex}
#localAdminWindow{width:min(860px,100%);max-height:94dvh;overflow:auto;background:linear-gradient(150deg,#132d43,#071a2c);color:#edfaff;border:1px solid #2183a1;border-radius:24px;box-shadow:0 20px 90px #000a;padding:20px;font-family:system-ui,"Segoe UI",sans-serif;font-size:14px}
#localAdminWindow *,#localAdminWindow *:before{box-sizing:border-box}
#localAdminWindow .la-head{display:flex;justify-content:space-between;align-items:start;gap:12px}
#localAdminWindow h2{font-size:22px;color:#fff;margin:3px 0}
#localAdminWindow h3{font-size:17px;color:#dff9ff;margin:0 0 13px}
#localAdminWindow p{line-height:1.5}
#localAdminWindow .la-kicker{color:#45e2d9;letter-spacing:2px;font-size:10px;font-weight:800}
#localAdminWindow .la-notice{border-radius:12px;background:#4c361c;border:1px solid #937035;padding:12px 14px;color:#ffe2a8;font-size:12px;margin:13px 0;line-height:1.5}
#localAdminWindow .la-tabs{display:flex;gap:7px;overflow:auto;margin:14px 0;padding-bottom:6px}
#localAdminWindow button{cursor:pointer;min-height:40px;border-radius:10px;padding:9px 13px;border:1px solid #267d93;color:#efffff;background:#144259;font-weight:750}
#localAdminWindow button:hover{background:#20667b}
#localAdminWindow button.la-primary{background:#0c8f87;color:#fff;border-color:#0c8f87}
#localAdminWindow button.la-danger{background:#6e2c3d;border-color:#bd4b65}
#localAdminWindow button.la-close{background:#173047;border:0;font-size:24px;line-height:1;min-width:44px}
#localAdminWindow .la-tab.active{background:#06746f}
#localAdminWindow .la-panel{display:none}
#localAdminWindow .la-panel.active{display:block}
#localAdminWindow .la-block{background:#092034;border:1px solid #23516b;border-radius:14px;padding:16px;margin:12px 0}
#localAdminWindow .la-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
#localAdminWindow label{font-size:12px;font-weight:750;color:#b6d7e8;display:block;margin:4px 0}
#localAdminWindow input,#localAdminWindow select{display:block;width:100%;min-height:43px;background:#041522;color:#f7ffff;border:1px solid #2c6c85;border-radius:10px;padding:9px;margin-top:6px;font:inherit}
#localAdminWindow .la-inline{display:flex;align-items:end;flex-wrap:wrap;gap:9px}
#localAdminWindow .la-inline>label{flex:1;min-width:130px}
#localAdminWindow .la-stack{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}
#localAdminWindow .la-status{font-size:12px;font-weight:720;min-height:21px;color:#7ceaca;margin:10px 0}
#localAdminWindow .la-muted{color:#8fb4ca;font-size:12px}
#localAdminWindow .la-row{display:flex;justify-content:space-between;align-items:center;gap:8px}
@media(max-width:570px){#localAdminOverlay{padding:6px}#localAdminWindow{max-height:96dvh;padding:15px;border-radius:18px}#localAdminWindow .la-grid{grid-template-columns:1fr}#localAdminWindow .la-block{padding:12px}#localAdminWindow .la-tabs{gap:5px}#localAdminWindow .la-tab{white-space:nowrap;font-size:12px;padding:8px 9px}}
`;
const style=document.createElement('style');style.textContent=css;document.head.appendChild(style);
const wrap=document.createElement('div');wrap.id='localAdminOverlay';wrap.setAttribute('role','dialog');wrap.setAttribute('aria-modal','true');wrap.setAttribute('aria-label','Administração da prévia local');
wrap.innerHTML=`
<div id="localAdminWindow">
 <div class="la-head"><div><div class="la-kicker">EQUIPE 9132 • MODO LOCAL</div><h2>Administração da prévia</h2><div class="la-muted">Use a escala no aplicativo, sem abrir a planilha.</div></div><button type="button" class="la-close" id="laClose" aria-label="Fechar administração">×</button></div>
 <div class="la-notice">As alterações feitas aqui funcionam <strong>neste aparelho</strong>, inclusive sem internet. <strong>Não são enviadas ao Google Sheets nem aparecem em outros aparelhos.</strong> Exporte um backup para preservar o trabalho. O painel online com PIN só funcionará após restaurar a conexão com o Apps Script.</div>
 <nav class="la-tabs">
  <button class="la-tab active" type="button" data-latab="staff">Colaboradores</button>
  <button class="la-tab" type="button" data-latab="posts">Postos</button>
  <button class="la-tab" type="button" data-latab="saturdays">Sábado HE</button>
  <button class="la-tab" type="button" data-latab="settings">Configuração</button>
  <button class="la-tab" type="button" data-latab="backup">Backup</button>
 </nav>
 <section class="la-panel active" data-lapanel="staff">
 <div class="la-block">
   <h3>Selecionar colaborador</h3>
   <label>Colaborador<select id="laPerson"></select></label>
   <div class="la-grid">
    <label>Nome completo<input type="text" id="laName" maxlength="100" placeholder="Nome do colaborador"></label>
    <label>Turno<select id="laShift"></select></label>
    <label>Regime de escala<select id="laRegime" aria-label="Selecionar regime de escala"><option value="">Não definido</option><option value="6x1">6x1</option><option value="4x2">4x2</option><option value="4x1">4x1</option><option value="5x2">5x2</option><option value="5x1">5x1</option><option value="6x2">6x2</option><option value="3x1">3x1</option><option value="Personalizada">Personalizada</option></select></label>
   </div>
   <div class="la-stack"><button type="button" class="la-primary" id="laSaveStaff">Salvar colaborador</button><button type="button" id="laNewStaff">Adicionar novo</button><button type="button" class="la-danger" id="laRemoveStaff">Excluir selecionado</button></div>
 </div></section>
 <section class="la-panel" data-lapanel="posts">
 <div class="la-block"><h3>Distribuição de postos</h3>
  <label>Colaborador<select id="laPostPerson"></select></label>
  <div class="la-grid">
   <label>Dia (01–31)<input type="number" id="laPostDay" min="1" max="31" value="1"></label>
   <label>Posto / local<input id="laPostName" type="text" maxlength="50" placeholder="Ex.: G38, 71, Pencilina"></label>
  </div>
  <div class="la-stack"><button type="button" class="la-primary" id="laSavePost">Salvar posto do dia</button><button type="button" id="laAllPosts">Aplicar posto aos 31 dias</button></div>
  <div class="la-muted" id="laPostInfo">—</div>
 </div>
 <div class="la-block"><h3>Trocar postos</h3>
  <div class="la-grid"><label>Colaborador A<select id="laSwapA"></select></label><label>Colaborador B<select id="laSwapB"></select></label></div>
  <div class="la-inline"><label>Dia<input type="number" id="laSwapDay" min="1" max="31" value="1"></label><button id="laSwap" type="button">Trocar postos do dia</button></div>
 </div></section>
 <section class="la-panel" data-lapanel="saturdays">
 <div class="la-block"><h3>Cadastro de sábado HE</h3>
 <label>Colaborador<select id="laSatPerson"></select></label>
 <div class="la-grid"><label>Data<input id="laSatDate" type="date"></label><label>Posto<input id="laSatPost" type="text" maxlength="50" placeholder="Posto de atendimento"></label>
 <label>Status<select id="laSatStatus"><option value="RASCUNHO">Rascunho</option><option value="PUBLICADA">Publicada nesta prévia</option></select></label></div>
 <div class="la-stack"><button type="button" class="la-primary" id="laSaveSat">Salvar sábado</button><button type="button" class="la-danger" id="laDelSat">Remover sábado</button></div></div>
 </section>
 <section class="la-panel" data-lapanel="settings">
  <div class="la-block"><h3>Mês de referência</h3>
   <label>Mês <input type="month" id="laMonth"></label><p class="la-muted">A data correta é essencial para associar D01–D31 ao calendário. A alteração não transforma esta prévia em escala oficial.</p>
   <button type="button" class="la-primary" id="laSaveMonth">Salvar mês</button>
  </div>
  <div class="la-block"><h3>Situação da conexão</h3><p>O Google Apps Script ainda não respondeu à verificação. Os dados atuais são uma prévia e as edições serão armazenadas apenas neste dispositivo.</p><p class="la-muted">Para sincronização entre aparelhos, é necessário corrigir a implantação do serviço Google.</p><button type="button" id="laCloudAdmin">Tentar administração online com PIN</button></div>
 </section>
 <section class="la-panel" data-lapanel="backup">
 <div class="la-block"><h3>Salvar uma cópia</h3>
  <p class="la-muted">Baixe um arquivo JSON com as alterações locais, para restaurar em outro aparelho ou compartilhar a versão a ser integrada.</p>
  <div class="la-stack"><button class="la-primary" type="button" id="laExport">Exportar backup JSON</button><button type="button" id="laExportCsv">Exportar escala CSV</button></div>
 </div>
 <div class="la-block"><h3>Importar um backup</h3><label>Arquivo JSON<input id="laImport" type="file" accept=".json,application/json"></label>
  <button type="button" id="laImportBtn">Restaurar backup</button></div>
 <div class="la-block"><h3>Voltar à prévia original</h3><button class="la-danger" type="button" id="laReset">Limpar edições deste aparelho</button></div>
 </section>
 <div class="la-status" id="laStatus" role="status" aria-live="polite"></div>
 <div class="la-row"><span class="la-muted" id="laCounter">—</span><button type="button" id="laDone">Ver escala</button></div>
</div>`;
document.body.appendChild(wrap);
const fillSelect=(id,options,selected)=>{const el=$(id);el.innerHTML=options.map(([v,l])=>'<option value="'+esc(v)+'">'+esc(l)+'</option>').join('');if(selected!==undefined)el.value=String(selected);};
const staffList=()=>data.people.map((p,i)=>[i,p.name+' • '+p.shift]);
const safeDay=val=>{const n=Number(val);if(!Number.isInteger(n)||n<1||n>31)throw Error('Escolha um dia entre 1 e 31.');return n;};
const status=(v,error=false)=>{const el=$('laStatus');el.textContent=v;el.style.color=error?'#ff9fae':'#7ceaca';};
const reload=()=>window.location.reload();
function persist(){
 const clean={config:{month:String(data.config?.month||''),published:false},people:data.people.map(p=>({name:p.name,shift:p.shift,regime:p.regime||'',days:p.days,saturdays:p.saturdays||{}}))};
 try{localStorage.setItem(KEY,JSON.stringify(clean));}catch{throw Error('O navegador bloqueou o armazenamento local. Libere espaço ou permita armazenamento para o site.');}
 status('Alterações salvas neste aparelho.');
 reload();
}
function selected(i){const p=data.people[Number(i)];if(!p)throw Error('Selecione um colaborador.');return p;}
function refill(){
 const options=staffList();
 ['laPerson','laPostPerson','laSwapA','laSwapB','laSatPerson'].forEach(id=>fillSelect(id,options,editingIndex));
 fillSelect('laShift',shifts.map(x=>[x,x]));
 $('laPerson').value=String(editingIndex);
 $('laPostDay').value='1';
 $('laSatDate').value=defaultDate();
 $('laMonth').value=data.config?.month||'';
 $('laCounter').textContent=data.people.length+' colaboradores nesta prévia';
 displayPerson();
 displayPost();
}
function displayPerson(){
 const p=data.people[editingIndex];if(!p)return;
 $('laName').value=p.name;$('laShift').value=p.shift;
 const regime=$('laRegime'),saved=String(p.regime||'').trim();
 regime.querySelectorAll('[data-original-regime]').forEach(x=>x.remove());
 if(saved&&![...regime.options].some(o=>o.value===saved)){
   const opt=document.createElement('option');opt.value=saved;opt.textContent=saved+' (cadastrado anteriormente)';opt.dataset.originalRegime='true';regime.appendChild(opt);
 }
 regime.value=saved;
}
function displayPost(){
 try{$('laPostName').value=selected($('laPostPerson').value).days[safeDay($('laPostDay').value)-1]||'';
 $('laPostInfo').textContent='Posto cadastrado: '+($('laPostName').value||'não definido');}catch(e){$('laPostInfo').textContent=e.message;}
}
function useTab(t){
 tab=t;document.querySelectorAll('.la-tab').forEach(x=>x.classList.toggle('active',x.dataset.latab===t));
 document.querySelectorAll('.la-panel').forEach(x=>x.classList.toggle('active',x.dataset.lapanel===t));
 status('');
}
function download(name,text,type){
 const blob=new Blob([text],{type});const url=URL.createObjectURL(blob);
 const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),1500);
}
const action=fn=>async()=>{try{await fn();}catch(e){status(String(e.message||e),true);}};
const on=(id,ev,fn)=>$(id).addEventListener(ev,action(fn));
on('laClose','click',()=>wrap.classList.remove('visible'));
on('laDone','click',()=>wrap.classList.remove('visible'));
wrap.addEventListener('click',ev=>{if(ev.target===wrap)wrap.classList.remove('visible');});
on('laPerson','change',()=>{editingIndex=Number($('laPerson').value);displayPerson();});
on('laNewStaff','click',()=>{
 data.people.push({name:'NOVO COLABORADOR',shift:'3º Turno',regime:'',days:Array(31).fill(''),saturdays:{}});
 editingIndex=data.people.length-1;refill();status('Preencha nome e turno. Depois clique em Salvar colaborador.');
});
on('laSaveStaff','click',()=>{
 const p=selected(editingIndex),name=$('laName').value.trim().replace(/\s+/g,' '),shift=$('laShift').value;
 if(name.length<2)throw Error('Informe o nome completo do colaborador.');
 if(!shifts.includes(shift))throw Error('Turno inválido.');
 p.name=name.toUpperCase();p.shift=shift;p.regime=$('laRegime').value.trim();
 persist();
});
on('laRemoveStaff','click',()=>{
 const p=selected(editingIndex);
 if(!confirm('Excluir '+p.name+' somente desta prévia local?'))return;
 data.people.splice(editingIndex,1);if(!data.people.length)throw Error('Mantenha ao menos um colaborador.');
 editingIndex=0;persist();
});
on('laPostPerson','change',displayPost);on('laPostDay','change',displayPost);
on('laSavePost','click',()=>{const p=selected($('laPostPerson').value),day=safeDay($('laPostDay').value);p.days[day-1]=$('laPostName').value.trim();persist();});
on('laAllPosts','click',()=>{
 const p=selected($('laPostPerson').value),post=$('laPostName').value.trim();
 if(!confirm('Aplicar "'+(post||'sem posto')+'" aos 31 dias de '+p.name+'?'))return;
 p.days=Array(31).fill(post);persist();
});
on('laSwap','click',()=>{
 const a=Number($('laSwapA').value),b=Number($('laSwapB').value),d=safeDay($('laSwapDay').value)-1;
 if(a===b)throw Error('Escolha dois colaboradores diferentes.');
 const p=selected(a),q=selected(b);[p.days[d],q.days[d]]=[q.days[d],p.days[d]];persist();
});
on('laSatPerson','change',()=>{const p=selected($('laSatPerson').value),date=$('laSatDate').value;const v=p.saturdays?.[date]||{};$('laSatPost').value=v.post||'';$('laSatStatus').value=v.status||'RASCUNHO';});
on('laSatDate','change',()=>{const p=selected($('laSatPerson').value),v=p.saturdays?.[$('laSatDate').value]||{};$('laSatPost').value=v.post||'';$('laSatStatus').value=v.status||'RASCUNHO';});
on('laSaveSat','click',()=>{
 const date=$('laSatDate').value,p=selected($('laSatPerson').value),post=$('laSatPost').value.trim(),st=$('laSatStatus').value;
 if(!date||new Date(date+'T12:00:00Z').getUTCDay()!==6)throw Error('Selecione uma data que seja sábado.');
 if(!post)throw Error('Informe o posto de sábado.');
 p.saturdays=p.saturdays||{};p.saturdays[date]={post,status:st};persist();
});
on('laDelSat','click',()=>{
 const p=selected($('laSatPerson').value),date=$('laSatDate').value;
 if(p.saturdays)delete p.saturdays[date];persist();
});
on('laCloudAdmin','click',()=>{
 wrap.classList.remove('visible');
 if(typeof window.SHIFT9132OpenCloudAdmin==='function')window.SHIFT9132OpenCloudAdmin();
 else throw Error('Módulo online indisponível.');
});
on('laSaveMonth','click',()=>{
 const m=$('laMonth').value;if(!/^20\d\d-(0[1-9]|1[0-2])$/.test(m))throw Error('Selecione um mês válido.');
 data.config={...data.config,month:m,published:false};persist();
});
on('laExport','click',()=>download('9132_escala_previa_backup.json',JSON.stringify({exportedAt:new Date().toISOString(),config:{...data.config,published:false},people:data.people},null,2),'application/json'));
on('laExportCsv','click',()=>{
 const q=x=>'"'+String(x??'').replace(/"/g,'""')+'"';
 const rows=[['Nome','Turno','Regime',...Array.from({length:31},(_,i)=>'D'+String(i+1).padStart(2,'0'))]];
 for(const p of data.people)rows.push([p.name,p.shift,p.regime||'',...p.days]);
 download('9132_escala_previa.csv','\ufeff'+rows.map(r=>r.map(q).join(';')).join('\r\n'),'text/csv;charset=utf-8');
});
on('laImportBtn','click',async()=>{
 const f=$('laImport').files?.[0];if(!f)throw Error('Selecione um backup JSON.');
 if(f.size>2e6)throw Error('Arquivo acima do limite de 2 MB.');
 let parsed;try{parsed=JSON.parse(await f.text())}catch{throw Error('JSON inválido.');}
 if(!Array.isArray(parsed.people)||!parsed.people.length||parsed.people.length>500)throw Error('Backup sem colaboradores válidos.');
 for(const p of parsed.people){if(typeof p.name!=='string'||!shifts.includes(p.shift)||!Array.isArray(p.days)||p.days.length!==31)throw Error('O backup contém registros inválidos.');}
 if(!confirm('Substituir as edições locais pelo backup importado?'))return;
 data={...data,people:parsed.people,config:{...(parsed.config||{}),published:false}};persist();
});
on('laReset','click',()=>{if(!confirm('Apagar todas as edições desta prévia armazenadas neste aparelho?'))return;localStorage.removeItem(KEY);reload();});
document.querySelectorAll('.la-tab').forEach(btn=>btn.addEventListener('click',()=>useTab(btn.dataset.latab)));
window.SHIFT9132LocalAdmin={
 open(){data=JSON.parse(JSON.stringify(window.SHIFT_PREVIEW_SNAPSHOT||initial));editingIndex=0;wrap.classList.add('visible');refill();useTab('staff');},
 isLocal:true
};
})();