/* Mantém apenas edições locais no aparelho. Não guarda senhas nem acessa a planilha. */
(()=>{'use strict';
 const KEY='gsp9132_localdata_v1';
 const original=window.SHIFT_PREVIEW_SNAPSHOT;
 if(!original||!Array.isArray(original.people))return;
 try{
  const parsed=JSON.parse(localStorage.getItem(KEY)||'null');
  if(!parsed||!Array.isArray(parsed.people)||!parsed.people.length||parsed.people.length>500)return;
  const people=parsed.people.filter(x=>x&&typeof x.name==='string'&&Array.isArray(x.days)).map(x=>({
   name:String(x.name).slice(0,100),
   shift:['1º Turno','2º Turno','3º Turno'].includes(x.shift)?x.shift:'1º Turno',
   regime:String(x.regime||'').slice(0,60),
   days:Array.from({length:31},(_,i)=>String(x.days[i]||'').slice(0,50)),
   saturdays:x.saturdays&&typeof x.saturdays==='object'?x.saturdays:{}
  }));
  if(!people.length)return;
  window.SHIFT_PREVIEW_SNAPSHOT={...original,people,config:{...original.config,...parsed.config,published:false},source:'Prévia alterada neste aparelho',preview:true};
  window.SHIFT9132_LOCAL_ONLY=true;
 }catch(e){/* Dados locais malformados: conserva prévia original. */}
})();