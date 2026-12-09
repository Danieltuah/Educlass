/* EduClass Analytics V3 — read-only; no BBL notes. */
(()=>{'use strict';
const URL='https://phlrzzmnqzdelqdrkiei.supabase.co';
const KEY='sb_publishable_Ok2XXcUUCPtpdWp_btmRhw_ddlBjLmi';
const $=id=>document.getElementById(id);
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const state={db:null,user:null,role:'student',classes:[],subjects:[],chapters:[],classId:'',subjectId:'',chapterId:'',busy:false};
const screenId='ec-analytics-v3';
const pct=(n,d)=>d?Math.min(100,Math.max(0,n/d*100)):0;
const average=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
function layout(){
 const root=document.querySelector('.main')||document.querySelector('main');
 const nav=$('nav')||document.querySelector('.sidebar nav');
 if(!root||!nav)return false;
 // Detach earlier add-ons, which included the unwanted BBL template.
 [...document.querySelectorAll('#ec-analytics-screen,#ec-analytics-v3')].forEach(n=>n.remove());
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
 state.db=window.supabase.createClient(URL,KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true},global:{headers:{'X-Client-Info':'educlass-analytics-v3'}}});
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
async function results(){if(!state.classId)return '<div class="eav-card">Tiada kelas dapat dibaca untuk akaun ini. Semak rekod kelas dan polisi Supabase (RLS).</div>';
 if(!state.chapterId)return '<div class="eav-card">Pilih subjek dan bab untuk melihat statistik.</div>';
 const teacher=['teacher','guru','admin'].includes(state.role);
 let assignments=await optional('ec_assignments',[['chapter_id',state.chapterId]]);
 assignments=assignments.filter(a=>teacher||a.published);
 const published=assignments.filter(a=>a.published);const ids=assignments.map(a=>a.id);
 let submissions=[];
 if(ids.length){const res=await (await db()).from('ec_submissions').select('*').in('assignment_id',ids);if(res.error)throw Error(`ec_submissions: ${res.error.message}`);submissions=res.data||[];}
 if(!teacher)submissions=submissions.filter(x=>String(x.student_id||x.user_id)===String(state.user.id));
 let students=null;
 if(teacher){const r=await (await db()).rpc('ec_class_roster',{p_class_id:state.classId});if(!r.error&&Array.isArray(r.data))students=r.data.length;}
 const possible=students===null?(teacher?null:published.length):published.length*students;
 const graded=submissions.filter(x=>x.grade!==null&&x.grade!==undefined&&Number.isFinite(+x.grade));
 const mean=average(graded.map(x=>+x.grade));const rate=possible===null?null:pct(submissions.length,possible);
 let h='<div class="eav-summary">'+card('Latihan diterbitkan',published.length)+card('Penghantaran direkodkan',submissions.length)+card('Purata markah',mean===null?'Belum dinilai':mean.toFixed(1)+'/100')+card('Kadar penghantaran',rate===null?'Data murid belum tersedia':rate.toFixed(1)+'%')+'</div>';
 h+='<div class="eav-grid"><section class="eav-card"><h3>📊 Purata markah mengikut latihan</h3>';
 let bars=0;
 for(const a of assignments){const rows=graded.filter(x=>String(x.assignment_id)===String(a.id));const v=average(rows.map(x=>+x.grade));if(v!==null){h+=bar(a.title||a.name||'Latihan',v);bars++;}}
 if(!bars)h+='<p>Belum ada markah yang dinilai.</p>';
 h+='</section><section class="eav-card"><h3>📈 Status penghantaran</h3>';
 if(rate===null)h+='<p>Bilangan murid kelas belum dapat dibaca. Peratus tidak akan direka.</p>';
 else if(possible===0)h+='<p>Belum ada latihan diterbitkan untuk dikira.</p>';
 else h+=bar('Sudah menghantar',rate)+bar('Belum menghantar',100-rate);
 h+='</section></div><section class="eav-card"><h3>Perincian latihan</h3><div style="overflow:auto"><table><thead><tr><th>Latihan</th><th>Penghantaran</th><th>Purata markah</th></tr></thead><tbody>';
 for(const a of assignments){const ss=submissions.filter(x=>String(x.assignment_id)===String(a.id));const ssGrade=ss.filter(x=>x.grade!==null&&x.grade!==undefined&&Number.isFinite(+x.grade));const v=average(ssGrade.map(x=>+x.grade));h+=`<tr><td>${esc(a.title||a.name||'Latihan')}</td><td>${ss.length}${students!==null?' / '+students:''}</td><td>${v===null?'Belum dinilai':v.toFixed(1)+'/100'}</td></tr>`;}
 h+='</tbody></table></div></section><p class="eav-muted">Data dibaca terus daripada Supabase mengikut kebenaran akaun. Analitik ini tidak mengubah rekod asal dan tidak mencampurkan markah Krono dengan bab lain.</p>';
 return h;
}
async function refresh(all){if(state.busy)return;const root=$(screenId);if(!root)return;state.busy=true;
 root.innerHTML='<div class="eav-wrap"><h2>📊 Analitik Prestasi</h2><p>Sedang membaca data sebenar…</p></div>';
 try{if(all||!state.user)await context();await filters();
 root.innerHTML=`<div class="eav-wrap"><h2>📊 Analitik Prestasi COGNIBLOOM</h2><p class="eav-muted">Statistik latihan dan penghantaran mengikut kelas, subjek dan bab.</p><div class="eav-selects">${choices('eav-class','Kelas',state.classes,state.classId)}${choices('eav-subject','Subjek',state.subjects,state.subjectId)}${choices('eav-chapter','Bab',state.chapters,state.chapterId)}<button id="eav-reload">Muat semula</button></div><div id="eav-results">Memuatkan…</div></div>`;
 $('eav-class').addEventListener('change',e=>{state.classId=e.target.value;state.subjectId='';state.chapterId='';refresh(false)});
 $('eav-subject').addEventListener('change',e=>{state.subjectId=e.target.value;state.chapterId='';refresh(false)});
 $('eav-chapter').addEventListener('change',e=>{state.chapterId=e.target.value;refresh(false)});
 $('eav-reload').addEventListener('click',()=>refresh(true));
 $('eav-results').innerHTML=await results();
 }catch(e){console.error('[COGNIBLOOM Analitik v3]',e);root.innerHTML=`<div class="eav-wrap"><h2>📊 Analitik Prestasi</h2><p class="eav-error">${esc(e.message)}</p><button id="eav-retry">Cuba lagi</button></div>`;$('eav-retry')?.addEventListener('click',()=>refresh(true));}finally{state.busy=false;}
}
function style(){const css=`#${screenId} .eav-wrap{background:#1a3043;border:1px solid #c49b58;border-radius:18px;padding:24px;color:#f8f1e4}#${screenId} h2{color:#f0bd71;font-size:29px;margin:0 0 12px}#${screenId} h3{color:#f0c78a}#${screenId} .eav-muted{color:#b8c9d3;font-size:13px}#${screenId} .eav-error{color:#ffb0a8}#${screenId} .eav-selects,#${screenId} .eav-summary,#${screenId} .eav-grid{display:grid;gap:14px;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));margin:20px 0}#${screenId} label{display:grid;gap:7px;color:#d8e2e8;font-size:13px}#${screenId} select,#${screenId} button{background:#15283a;color:#fff;border:1px solid #667e92;padding:10px;border-radius:9px;max-width:100%}#${screenId} button{cursor:pointer;background:#c69a59;color:#15283a;font-weight:bold;align-self:end}#${screenId} .eav-card{background:#13283a;border:1px solid #4f687b;border-radius:13px;padding:18px;min-width:0}#${screenId} .eav-card strong{display:block;font-size:25px;color:#e9b66b;margin-top:9px}#${screenId} .eav-bar{display:grid;grid-template-columns:minmax(75px,1fr) 2fr 55px;align-items:center;gap:10px;margin:14px 0;font-size:12px}#${screenId} .eav-track{height:13px;border-radius:20px;background:#3f5161;overflow:hidden}#${screenId} .eav-fill{height:100%;background:linear-gradient(90deg,#c79850,#ebca8d);border-radius:20px}#${screenId} table{width:100%;border-collapse:collapse;text-align:left}#${screenId} th,#${screenId} td{padding:12px;border-bottom:1px solid #405768;font-size:13px}`;const s=document.createElement('style');s.textContent=css;document.head.appendChild(s);}
function init(){if(!layout())return;style();console.info('[COGNIBLOOM] Analitik v3 dipasang — tanpa nota BBL');}
if(document.readyState==='complete')init();else window.addEventListener('load',init);
})();
