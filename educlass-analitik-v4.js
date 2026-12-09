/* COGNIBLOOM Analytics V4 — role-aware student & teacher with integrated BBL summaries. */
(()=>{'use strict';
const URL='https://phlrzzmnqzdelqdrkiei.supabase.co';
const KEY='sb_publishable_Ok2XXcUUCPtpdWp_btmRhw_ddlBjLmi';
const $=id=>document.getElementById(id);
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const state={db:null,user:null,role:'student',classes:[],subjects:[],chapters:[],classId:'',subjectId:'',chapterId:'',busy:false};
const screenId='ec-analytics-v4';
const pct=(n,d)=>d?Math.min(100,Math.max(0,n/d*100)):0;
const average=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
function layout(){
 const root=document.querySelector('.main')||document.querySelector('main');
 const nav=$('nav')||document.querySelector('.sidebar nav');
 if(!root||!nav)return false;
 // Detach earlier add-ons, which included the unwanted BBL template.
 [...document.querySelectorAll('#ec-analytics-screen,#ec-analytics-v4,#ec-analytics-v4')].forEach(n=>n.remove());
 [...nav.querySelectorAll('button')].filter(n=>/Analitik|BBL/i.test(n.textContent||'')).forEach(n=>n.remove());
 const section=document.createElement('section');section.id=screenId;section.className='screen';root.appendChild(section);
 const btn=document.createElement('button');btn.type='button';btn.className='nav';btn.textContent='📊 Analitik Prestasi';btn.dataset.screen=screenId;nav.appendChild(btn);
 btn.addEventListener('click',()=>{document.querySelectorAll('.screen').forEach(n=>n.classList.toggle('active',n===section));nav.querySelectorAll('.nav').forEach(n=>n.classList.toggle('active',n===btn));refresh(true);});
 return true;
}
function loadScript(src){return new Promise((resolve,reject)=>{const el=document.createElement('script');el.src=src;el.onload=resolve;el.onerror=()=>reject(Error('Tidak dapat memuatkan pustaka Supabase.'));document.head.append(el);});}
async function db(){if(state.db)return state.db;
 // Use available shared client when the site exposes one.
 for(const name of ['educlassDb','supabaseClient','supabaseDb']){const c=window[name];if(c?.auth?.getUser&&typeof c.from==='function'){state.db=c;return c;}}
 if(!window.supabase?.createClient)await loadScript('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2');
 if(!window.supabase?.createClient)throw Error('Pustaka Supabase tidak tersedia.');
 state.db=window.supabase.createClient(URL,KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true},global:{headers:{'X-Client-Info':'educlass-analytics-v4'}}});
 return state.db;
}
async function query(table,filters=[]){let q=(await db()).from(table).select('*');for(const [key,val] of filters)q=q.eq(key,val);const {data,error}=await q;if(error)throw Error(`${table}: ${error.message}`);return data||[];}
async function optional(table,filters=[]){try{return await query(table,filters)}catch(e){console.warn('[EduClass Analytics]',e.message);return [];}}
async function context(){const client=await db();const {data,error}=await client.auth.getUser();if(error)throw error;
 if(!data?.user)throw Error('Sila log masuk dahulu untuk melihat analitik.');state.user=data.user;
 const profile=await optional('profiles',[['id',state.user.id]]);state.role=String(profile[0]?.role||'student').toLowerCase();
 const teacher=['teacher','guru','admin'].includes(state.role);
 if(teacher){state.classes=await optional('classes',[['teacher_id',state.user.id]]);}
 else{const {data:records,error:e}=await client.rpc('educlass_my_classes');
   if(!e&&Array.isArray(records))state.classes=records.map(r=>({id:r.id||r.class_id,name:r.name||r.class_name})).filter(r=>r.id);
   else state.classes=[];
 }
 if(!state.classes.some(c=>String(c.id)===String(state.classId)))state.classId=state.classes[0]?.id||'';
}
async function filters(){state.subjects=state.classId?await optional('ec_subjects',[['class_id',state.classId]]):[];
 state.subjects=state.subjects.filter(x=>!x.archived);
 if(!state.subjects.some(x=>String(x.id)===String(state.subjectId)))state.subjectId=state.subjects[0]?.id||'';
 state.chapters=state.subjectId?await optional('ec_chapters',[['subject_id',state.subjectId]]):[];
 state.chapters=state.chapters.filter(x=>!x.archived);
 if(!state.chapters.some(x=>String(x.id)===String(state.chapterId)))state.chapterId=state.chapters[0]?.id||'';
}
function choices(id,label,items,value){return `<label>${label}<select id="${id}">${items.map(x=>`<option value="${esc(x.id)}" ${String(x.id)===String(value)?'selected':''}>${esc(x.name||x.title||x.class_name||'Tanpa nama')}</option>`).join('')}</select></label>`;}
function bar(label,value){return `<div class="eav-bar"><span>${esc(label)}</span><div class="eav-track"><div class="eav-fill" style="width:${pct(value,100).toFixed(2)}%"></div></div><b>${value.toFixed(1)}%</b></div>`;}
function card(name,value){return `<div class="eav-card"><small>${esc(name)}</small><strong>${esc(value)}</strong></div>`;}
const bblTopicNames={'3.1':'Maksud Zaman Prasejarah','3.2':'Lokasi Zaman Prasejarah di Dunia','3.3':'Ciri-ciri Kehidupan Manusia Zaman Prasejarah','3.4':'Kesinambungan Sumbangan Zaman Prasejarah','3.5':'Zaman Prasejarah di Malaysia'};
function isBblChapter(){const c=state.chapters.find(x=>String(x.id)===String(state.chapterId));const title=String(c?.title||'').toLowerCase();return /prasejarah/.test(title)||/bab\s*0?3\b/.test(title);}
function bblAnswered(r){const a=r.answers||{};return Array.isArray(a)?a.filter(v=>String(v??'').trim()).length:Object.values(a).filter(v=>String(v??'').trim()).length;}
function bblReflectionLabel(v){if(v===null||v===undefined||v==='')return 'Belum direkodkan';const labels=['Masih keliru','Mula faham','Boleh terangkan'];return (typeof v==='number'||/^\d+$/.test(String(v)))?(labels[Number(v)]||String(v)):String(v);}
async function readBblRecords(teacher){if(!isBblChapter())return {records:[],roster:[]};const client=await db();if(teacher){const rosterResult=await client.rpc('ec_class_roster',{p_class_id:state.classId});if(rosterResult.error)throw Error('Senarai murid untuk analitik BBL tidak dapat dibaca: '+rosterResult.error.message);const roster=Array.isArray(rosterResult.data)?rosterResult.data:[];const ids=roster.map(x=>x.id||x.user_id).filter(Boolean);if(!ids.length)return {records:[],roster};const response=await client.from('ec_bbl_responses').select('*').in('student_id',ids).order('updated_at',{ascending:false});if(response.error)throw Error('Rekod BBL tidak dapat dibaca: '+response.error.message);return {records:response.data||[],roster};}const response=await client.from('ec_bbl_responses').select('*').eq('student_id',state.user.id).order('updated_at',{ascending:false});if(response.error)throw Error('Rekod BBL sendiri tidak dapat dibaca: '+response.error.message);return {records:response.data||[],roster:[]};}
function renderBblAnalytics(records,teacher,roster=[]){if(!isBblChapter())return '';const topics=['3.1','3.2','3.3','3.4','3.5'];if(!teacher){const byTopic=topics.map(topic=>records.find(r=>String(r.topic_id)===topic)).filter(Boolean);let h='<section class="eav-card eav-bbl"><h3>🧠 Kemajuan Brain-Based Learning</h3><p class="eav-muted">Ringkasan aktiviti BBL bagi akaun anda dalam Bab 3 – Zaman Prasejarah.</p><div class="eav-bbl-grid">';h+=`<div><strong>${records.length}</strong><span>Subtopik direkodkan</span></div><div><strong>${records.filter(r=>r.completed).length}</strong><span>Subtopik selesai</span></div><div><strong>${records.reduce((n,r)=>n+bblAnswered(r),0)}</strong><span>Respons rangsangan</span></div><div><strong>${records.filter(r=>String(r.recall_text||'').trim()).length}</strong><span>Cabaran ingat semula</span></div></div><div style="overflow:auto"><table><thead><tr><th>Subtopik</th><th>Respons</th><th>Ingat semula</th><th>Kuiz</th><th>Refleksi</th><th>Status</th></tr></thead><tbody>`;for(const t of topics){const r=byTopic.find(x=>String(x.topic_id)===t);h+=`<tr><td>${esc(t+' · '+(bblTopicNames[t]||''))}</td><td>${r?bblAnswered(r)+'/5':'Belum bermula'}</td><td>${r&&String(r.recall_text||'').trim()?'Direkodkan':'—'}</td><td>${r&&r.quiz_answer!==null&&r.quiz_answer!==undefined?'Dijawab':'—'}</td><td>${r?esc(bblReflectionLabel(r.reflection)):'—'}</td><td>${r?.completed?'Selesai':r?'Dalam proses':'Belum bermula'}</td></tr>`;}h+='</tbody></table></div></section>';return h;}
 const distinctStudents=new Set(records.map(r=>String(r.student_id))).size;const answered=records.reduce((n,r)=>n+bblAnswered(r),0);const reflectionCount=records.filter(r=>r.reflection!==null&&r.reflection!==undefined&&r.reflection!=='').length;let h='<section class="eav-card eav-bbl"><h3>🧠 Analitik Brain-Based Learning</h3><p class="eav-muted">Rekod BBL bagi Bab 3 – Zaman Prasejarah, berdasarkan kelas yang dipilih. Setiap subtopik dilaporkan secara berasingan.</p><div class="eav-bbl-grid">';h+=`<div><strong>${records.length}</strong><span>Rekod subtopik</span></div><div><strong>${distinctStudents}</strong><span>Murid mempunyai rekod</span></div><div><strong>${answered}</strong><span>Respons rangsangan</span></div><div><strong>${reflectionCount}</strong><span>Refleksi direkodkan</span></div></div><div style="overflow:auto"><table><thead><tr><th>Subtopik</th><th>Rekod</th><th>Selesai</th><th>Purata respons / 5</th><th>Ingat semula</th><th>Kuiz</th><th>Refleksi</th></tr></thead><tbody>`;for(const t of topics){const rr=records.filter(r=>String(r.topic_id)===t);const total=rr.reduce((n,r)=>n+bblAnswered(r),0);const recall=rr.filter(r=>String(r.recall_text||'').trim()).length;const quiz=rr.filter(r=>r.quiz_answer!==null&&r.quiz_answer!==undefined).length;const refl=rr.filter(r=>r.reflection!==null&&r.reflection!==undefined&&r.reflection!=='').length;h+=`<tr><td>${esc(t+' · '+(bblTopicNames[t]||''))}</td><td>${rr.length}</td><td>${rr.filter(r=>r.completed).length}</td><td>${rr.length?(total/rr.length).toFixed(1):'—'}</td><td>${recall}</td><td>${quiz}</td><td>${refl}</td></tr>`;}h+='</tbody></table></div><p class="eav-muted">Bilangan respons ialah jumlah medan jawapan yang tidak kosong. Statistik ini menunjukkan rekod aktiviti, bukan dakwaan peningkatan keberkesanan atau tahap penguasaan yang belum diuji.</p></section>';return h;}
async function results(){
 if(!state.classId)return '<div class="eav-card">Tiada kelas dapat dibaca untuk akaun ini. Semak pendaftaran kelas.</div>';
 if(!state.chapterId)return '<div class="eav-card">Pilih subjek dan bab dahulu.</div>';
 const teacher=['teacher','guru','admin'].includes(state.role);
 let assignments=await optional('ec_assignments',[['chapter_id',state.chapterId]]);
 assignments=assignments.filter(a=>teacher||a.published);
 const published=assignments.filter(a=>a.published);
 const ids=assignments.map(a=>a.id);
 let submissions=[];
 if(ids.length){
   const client=await db();
   if(teacher){
     const res=await client.from('ec_submissions').select('*').in('assignment_id',ids);
     if(res.error)throw Error('Tidak dapat membaca penghantaran kelas: '+res.error.message);
     submissions=res.data||[];
   }else{
     // Restrict the database query by the authenticated student's ID.
     let res=await client.from('ec_submissions').select('*')
       .in('assignment_id',ids).eq('student_id',state.user.id);
     if(res.error && /column|does not exist/i.test(res.error.message)){
       res=await client.from('ec_submissions').select('*')
         .in('assignment_id',ids).eq('user_id',state.user.id);
     }
     if(res.error)throw Error('Tidak dapat membaca penghantaran sendiri: '+res.error.message);
     submissions=(res.data||[]).filter(x=>
       String(x.student_id||x.user_id)===String(state.user.id));
   }
 }
 const graded=submissions.filter(x=>x.grade!==null&&x.grade!==undefined&&Number.isFinite(+x.grade));
 if(!teacher){
   // A submission may be resubmitted; use the most recent entry per assignment.
   const latest=new Map();
   for(const s of submissions){
      const key=String(s.assignment_id);
      const prev=latest.get(key);
      const timestamp=x=>Date.parse(x.updated_at||x.submitted_at||x.created_at||'')||0;
      if(!prev||timestamp(s)>=timestamp(prev))latest.set(key,s);
   }
   const own=[...latest.values()];
   const ownGraded=own.filter(x=>x.grade!==null&&x.grade!==undefined&&Number.isFinite(+x.grade));
   const mean=average(ownGraded.map(x=>+x.grade));
   const rate=pct(own.length,published.length);
   let h='<p class="eav-muted">Paparan peribadi: hanya keputusan dan penghantaran akaun anda.</p>';
   h+='<div class="eav-summary">'+card('Latihan tersedia',published.length)+
      card('Latihan saya dihantar',own.length)+
      card('Purata markah saya',mean===null?'Belum dinilai':mean.toFixed(1)+'/100')+
      card('Kemajuan penghantaran saya',published.length?rate.toFixed(1)+'%':'Tiada latihan')+'</div>';
   h+='<div class="eav-grid"><section class="eav-card"><h3>📊 Markah saya mengikut latihan</h3>';
   let bars=0;
   for(const a of published){
     const s=latest.get(String(a.id));
     if(s&&s.grade!==null&&s.grade!==undefined&&Number.isFinite(+s.grade)){
       h+=bar(a.title||a.name||'Latihan',+s.grade);bars++;
     }
   }
   if(!bars)h+='<p>Belum ada markah yang dinilai.</p>';
   h+='</section><section class="eav-card"><h3>📈 Status penghantaran saya</h3>';
   if(!published.length)h+='<p>Belum ada latihan diterbitkan.</p>';
   else h+=bar('Sudah saya hantar',rate)+bar('Belum saya hantar',100-rate);
   h+='</section></div><section class="eav-card"><h3>Keputusan dan penghantaran saya</h3><div style="overflow:auto"><table><thead><tr><th>Latihan</th><th>Status saya</th><th>Markah saya</th></tr></thead><tbody>';
   for(const a of published){
     const s=latest.get(String(a.id));
     const value=s&&s.grade!==null&&s.grade!==undefined&&Number.isFinite(+s.grade)?(+s.grade).toFixed(1)+'/100':'Belum dinilai';
     h+=`<tr><td>${esc(a.title||a.name||'Latihan')}</td><td>${s?'Sudah dihantar':'Belum dihantar'}</td><td>${s?value:'—'}</td></tr>`;
   }
   h+='</tbody></table></div></section><p class="eav-muted">Markah Krono tidak digabungkan dengan latihan bab lain.</p>';
   if(isBblChapter()){try{const bbl=await readBblRecords(false);h+=renderBblAnalytics(bbl.records,false);}catch(err){h+=`<section class="eav-card"><h3>🧠 Kemajuan Brain-Based Learning</h3><p class="eav-error">${esc(err.message)}</p></section>`;}}
   return h;
 }
 let students=null;
 const r=await (await db()).rpc('ec_class_roster',{p_class_id:state.classId});
 if(!r.error&&Array.isArray(r.data))students=r.data.length;
 const possible=students===null?null:published.length*students;
 const mean=average(graded.map(x=>+x.grade));
 const rate=possible===null?null:pct(submissions.length,possible);
 let h='<p class="eav-muted">Paparan guru: statistik keseluruhan kelas.</p>';
 h+='<div class="eav-summary">'+card('Latihan diterbitkan',published.length)+card('Penghantaran direkodkan',submissions.length)+card('Purata markah kelas',mean===null?'Belum dinilai':mean.toFixed(1)+'/100')+card('Kadar penghantaran kelas',rate===null?'Data murid belum tersedia':rate.toFixed(1)+'%')+'</div>';
 h+='<div class="eav-grid"><section class="eav-card"><h3>📊 Purata markah mengikut latihan</h3>';
 let bars=0;
 for(const a of assignments){
   const rows=graded.filter(x=>String(x.assignment_id)===String(a.id));
   const v=average(rows.map(x=>+x.grade));
   if(v!==null){h+=bar(a.title||a.name||'Latihan',v);bars++;}
 }
 if(!bars)h+='<p>Belum ada markah yang dinilai.</p>';
 h+='</section><section class="eav-card"><h3>📈 Status penghantaran kelas</h3>';
 if(rate===null)h+='<p>Bilangan murid kelas belum dapat dibaca. Peratus tidak akan direka.</p>';
 else if(possible===0)h+='<p>Belum ada latihan diterbitkan untuk dikira.</p>';
 else h+=bar('Sudah menghantar',rate)+bar('Belum menghantar',100-rate);
 h+='</section></div><section class="eav-card"><h3>Perincian latihan kelas</h3><div style="overflow:auto"><table><thead><tr><th>Latihan</th><th>Penghantaran</th><th>Purata markah</th></tr></thead><tbody>';
 for(const a of assignments){
   const ss=submissions.filter(x=>String(x.assignment_id)===String(a.id));
   const ssGrade=ss.filter(x=>x.grade!==null&&x.grade!==undefined&&Number.isFinite(+x.grade));
   const v=average(ssGrade.map(x=>+x.grade));
   h+=`<tr><td>${esc(a.title||a.name||'Latihan')}</td><td>${ss.length}${students!==null?' / '+students:''}</td><td>${v===null?'Belum dinilai':v.toFixed(1)+'/100'}</td></tr>`;
 }
 h+='</tbody></table></div></section><p class="eav-muted">Data dibaca terus daripada Supabase mengikut kebenaran akaun.</p>';
 if(isBblChapter()){try{const bbl=await readBblRecords(true);h+=renderBblAnalytics(bbl.records,true,bbl.roster);}catch(err){h+=`<section class="eav-card"><h3>🧠 Analitik Brain-Based Learning</h3><p class="eav-error">${esc(err.message)}</p></section>`;}}
 return h;
}
async function refresh(all){if(state.busy)return;const root=$(screenId);if(!root)return;state.busy=true;
 root.innerHTML='<div class="eav-wrap"><h2>📊 Analitik Prestasi</h2><p>Sedang membaca data sebenar…</p></div>';
 try{if(all||!state.user)await context();await filters();
 root.innerHTML=`<div class="eav-wrap"><h2>📊 Analitik Prestasi COGNIBLOOM</h2><p class="eav-muted">${['teacher','guru','admin'].includes(state.role)?'Statistik kelas mengikut subjek dan bab.':'Prestasi peribadi mengikut subjek dan bab.'}</p><div class="eav-selects">${choices('eav-class','Kelas',state.classes,state.classId)}${choices('eav-subject','Subjek',state.subjects,state.subjectId)}${choices('eav-chapter','Bab',state.chapters,state.chapterId)}<button id="eav-reload">Muat semula</button></div><div id="eav-results">Memuatkan…</div></div>`;
 $('eav-class').addEventListener('change',e=>{state.classId=e.target.value;state.subjectId='';state.chapterId='';refresh(false)});
 $('eav-subject').addEventListener('change',e=>{state.subjectId=e.target.value;state.chapterId='';refresh(false)});
 $('eav-chapter').addEventListener('change',e=>{state.chapterId=e.target.value;refresh(false)});
 $('eav-reload').addEventListener('click',()=>refresh(true));
 $('eav-results').innerHTML=await results();
 }catch(e){console.error('[COGNIBLOOM Analitik v4]',e);root.innerHTML=`<div class="eav-wrap"><h2>📊 Analitik Prestasi</h2><p class="eav-error">${esc(e.message)}</p><button id="eav-retry">Cuba lagi</button></div>`;$('eav-retry')?.addEventListener('click',()=>refresh(true));}finally{state.busy=false;}
}
function style(){const css=`#${screenId} .eav-wrap{background:#1a3043;border:1px solid #c49b58;border-radius:18px;padding:24px;color:#f8f1e4}#${screenId} h2{color:#f0bd71;font-size:29px;margin:0 0 12px}#${screenId} h3{color:#f0c78a}#${screenId} .eav-muted{color:#b8c9d3;font-size:13px}#${screenId} .eav-error{color:#ffb0a8}#${screenId} .eav-selects,#${screenId} .eav-summary,#${screenId} .eav-grid{display:grid;gap:14px;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));margin:20px 0}#${screenId} label{display:grid;gap:7px;color:#d8e2e8;font-size:13px}#${screenId} select,#${screenId} button{background:#15283a;color:#fff;border:1px solid #667e92;padding:10px;border-radius:9px;max-width:100%}#${screenId} button{cursor:pointer;background:#c69a59;color:#15283a;font-weight:bold;align-self:end}#${screenId} .eav-card{background:#13283a;border:1px solid #4f687b;border-radius:13px;padding:18px;min-width:0}#${screenId} .eav-card strong{display:block;font-size:25px;color:#e9b66b;margin-top:9px}#${screenId} .eav-bar{display:grid;grid-template-columns:minmax(75px,1fr) 2fr 55px;align-items:center;gap:10px;margin:14px 0;font-size:12px}#${screenId} .eav-track{height:13px;border-radius:20px;background:#3f5161;overflow:hidden}#${screenId} .eav-fill{height:100%;background:linear-gradient(90deg,#c79850,#ebca8d);border-radius:20px}#${screenId} .eav-bbl{margin-top:18px}#${screenId} .eav-bbl-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin:16px 0}#${screenId} .eav-bbl-grid>div{background:#1b3549;border:1px solid #4f687b;border-radius:11px;padding:13px}#${screenId} .eav-bbl-grid strong{display:block;font-size:23px;color:#e9b66b}#${screenId} .eav-bbl-grid span{font-size:12px;color:#b8c9d3}#${screenId} table{width:100%;border-collapse:collapse;text-align:left}#${screenId} th,#${screenId} td{padding:12px;border-bottom:1px solid #405768;font-size:13px}`;const s=document.createElement('style');s.textContent=css;document.head.appendChild(s);}
function init(){if(!layout())return;style();console.info('[COGNIBLOOM] Analitik v4 dipasang — BBL diintegrasikan dalam laporan bab yang berkaitan');}
if(document.readyState==='complete')init();else window.addEventListener('load',init);
})();
