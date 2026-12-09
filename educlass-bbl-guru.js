/* COGNIBLOOM – Rekod BBL Guru
   Paparan rekod diasingkan mengikut Bab -> Subtopik. Akses data sebenar tetap dikawal oleh RLS Supabase. */
(()=>{'use strict';
const css=document.createElement('style');css.textContent=`
#bblTeacherBtn{position:relative;z-index:1;flex-shrink:0;box-sizing:border-box;display:block;line-height:1.35;background:#e9c47825;color:#214465;font-weight:750;border:1px solid #d6b278;border-radius:12px;cursor:pointer;padding:12px;width:100%;text-align:left;margin:7px 0}
#bblTeacherDialog{border:0;border-radius:22px;padding:0;max-width:min(1180px,96vw);width:96vw;max-height:92vh;background:#f8f9f7;color:#172e36;box-shadow:0 20px 90px #0007;font:15px 'Outfit',Arial,sans-serif}
#bblTeacherDialog::backdrop{background:#0d2035bb}
#bblTeacherDialog .bh{background:linear-gradient(120deg,#123047,#1d5260);color:#fff;padding:20px 26px;display:flex;gap:15px;align-items:center;justify-content:space-between}
#bblTeacherDialog .bh h2{margin:0;font-size:23px;color:#f8d593}
#bblTeacherDialog .bh p{margin:4px 0 0;color:#d4e2e7;font-size:12px}
#bblTeacherDialog .bh button{font:inherit;background:#f8d593;color:#193248;border:0;border-radius:9px;padding:9px 13px;cursor:pointer;font-weight:700}
#bblTeacherDialog .bb{padding:22px;overflow:auto;max-height:calc(92vh - 76px)}
#bblTeacherDialog .bbl-toolbar{display:grid;grid-template-columns:1fr 1fr minmax(180px,1.3fr) auto;gap:10px;align-items:end;margin:14px 0 18px}
#bblTeacherDialog .bbl-field label{display:block;font-size:12px;font-weight:750;color:#52656c;margin:0 0 6px}
#bblTeacherDialog input,#bblTeacherDialog select{width:100%;box-sizing:border-box;padding:11px 12px;border:1px solid #c7d3cf;border-radius:10px;background:white;color:#172e36;margin:0;max-width:100%;font:inherit}
#bblTeacherDialog .bbl-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
#bblTeacherDialog .bbl-stat{background:#edf3f0;border:1px solid #dbe6e0;border-radius:13px;padding:13px}
#bblTeacherDialog .bbl-stat strong{display:block;font-size:23px;color:#17465a}
#bblTeacherDialog .bbl-stat span{font-size:12px;color:#60736c}
#bblTeacherDialog .bbl-table-wrap{overflow:auto;border:1px solid #dbe3df;border-radius:13px;background:white}
#bblTeacherDialog table{width:100%;border-collapse:collapse;font-size:13px;min-width:820px}
#bblTeacherDialog th,#bblTeacherDialog td{border-bottom:1px solid #e4ebe7;padding:12px 10px;vertical-align:top;text-align:left}
#bblTeacherDialog th{background:#edf3f0;color:#244653;position:sticky;top:0;z-index:1}
#bblTeacherDialog tr:last-child td{border-bottom:0}
#bblTeacherDialog .bbl-btn{background:#19475a;color:white;border:0;border-radius:8px;padding:8px 11px;cursor:pointer;font-weight:700}
#bblTeacherDialog .bbl-btn.secondary{background:#e8efeb;color:#244653;border:1px solid #cfddd5}
#bblTeacherDialog .bbl-pill{display:inline-block;border-radius:30px;padding:4px 8px;background:#e7f2ec;color:#256044;font-size:11px;font-weight:800}
#bblTeacherDialog .bbl-muted{color:#71817b;font-size:12px}
#bblTeacherDialog .bbl-detail{margin-top:18px;background:#f0f5f2;border:1px solid #dbe7df;border-radius:15px;padding:17px}
#bblTeacherDialog .bbl-detail h3{margin:0 0 10px;color:#17465a}
#bblTeacherDialog .bbl-answer{background:#fff;border:1px solid #e0e8e3;border-radius:10px;padding:11px;margin:8px 0;overflow-wrap:anywhere}
#bblTeacherDialog .bbl-answer strong{display:block;color:#244653;margin-bottom:5px}
#bblTeacherDialog .bbl-empty{padding:24px;text-align:center;color:#60736c;background:#f5f8f6;border:1px dashed #c8d8ce;border-radius:13px}
@media(max-width:760px){#bblTeacherDialog .bbl-toolbar{grid-template-columns:1fr 1fr}#bblTeacherDialog .bbl-stats{grid-template-columns:1fr 1fr}#bblTeacherDialog .bb{padding:14px}}
#bblTeacherDialog th{white-space:nowrap}#bblTeacherDialog table{table-layout:auto}#bblTeacherDialog td{line-height:1.55;word-break:normal;overflow-wrap:break-word}#bblTeacherDialog td:first-child{min-width:180px}#bblTeacherDialog td:nth-child(5){min-width:140px}#bblTeacherDialog tr:nth-child(even) td{background:#f6f9f8}#bblTeacherDialog .bbl-btn{white-space:nowrap}
`;document.head.appendChild(css);
let dbClient=null,rows=[],profiles=new Map(),selectedBab='',selectedTopic='',searchTerm='',profileWarning='';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const topicNames={'3.1':'Maksud Zaman Prasejarah','3.2':'Lokasi Zaman Prasejarah di Dunia','3.3':'Ciri-ciri Kehidupan Manusia Zaman Prasejarah','3.4':'Kesinambungan Sumbangan Zaman Prasejarah','3.5':'Zaman Prasejarah di Malaysia'};
const babNames={'3':'Zaman Prasejarah'};
function client(){if(dbClient)return dbClient;const cfg=window.EDUCLASS_CONFIG||{};if(!window.supabase?.createClient)throw Error('Pustaka Supabase tidak tersedia.');if(!cfg.url||!cfg.publishableKey)throw Error('Konfigurasi Supabase tidak lengkap.');dbClient=window.supabase.createClient(cfg.url,cfg.publishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});return dbClient;}
function topicId(r){return String(r.topic_id??'').trim();}
function babId(topic){return topic.includes('.')?topic.split('.')[0]:topic;}
function labelBab(id){return `Bab ${id}${babNames[id]?' – '+babNames[id]:''}`;}
function labelTopic(id){return `${id}${topicNames[id]?' – '+topicNames[id]:''}`;}
function displayValue(value){if(value===null||value===undefined||value==='')return 'Belum direkodkan';if(typeof value==='object')return JSON.stringify(value,null,2);return String(value);}
function quizAnswerLabel(value){if(value===null||value===undefined||value==='')return 'Belum dijawab';if(Number.isInteger(Number(value))&&Number(value)>=0&&Number(value)<=3)return `${'ABCD'[Number(value)]} (pilihan kuiz)`;return String(value);}
function reflectionLabel(value){if(value===null||value===undefined||value==='')return 'Belum direkodkan';if(typeof value==='number'||/^\d+$/.test(String(value))){const labels=['Keliru','Mula faham','Boleh terangkan'];return labels[Number(value)]||String(value);}return String(value);}
function answerEntries(value){if(value===null||value===undefined)return[];if(Array.isArray(value))return value.map((v,i)=>[`Rangsangan ${i+1}`,v]);if(typeof value==='object')return Object.entries(value).map(([k,v])=>[/^\d+$/.test(String(k))?`Rangsangan ${Number(k)+1}`:String(k),v]);return [['Respons',value]];}
async function open(){const dlg=$('bblTeacherDialog');if(!dlg.open)dlg.showModal();$('bblTeacherBody').innerHTML='<div class="bbl-empty">Sedang memuatkan rekod BBL…</div>';try{
 const db=client();const {data:{user},error:authError}=await db.auth.getUser();if(authError)throw authError;if(!user)throw Error('Sila log masuk menggunakan akaun guru.');
 const {data:profile,error:profileRoleError}=await db.from('profiles').select('role').eq('id',user.id).maybeSingle();if(profileRoleError)throw profileRoleError;const role=String(profile?.role||'').toLowerCase();if(!['guru','teacher','admin'].includes(role))throw Error('Akses ini hanya untuk akaun guru.');
 const {data,error}=await db.from('ec_bbl_responses').select('*').order('updated_at',{ascending:false}).limit(2000);if(error)throw error;rows=data||[];
 profiles=new Map();profileWarning='';const ids=[...new Set(rows.map(r=>String(r.student_id||'')).filter(Boolean))];
 // Utamakan RPC roster kelas sedia ada supaya nama hanya dipadankan daripada kelas yang dikendalikan guru.
 const cls=await db.from('classes').select('id').eq('teacher_id',user.id);
 if(!cls.error){for(const c of (cls.data||[])){const roster=await db.rpc('ec_class_roster',{p_class_id:c.id});if(!roster.error){(roster.data||[]).forEach(x=>{const id=String(x.id||x.user_id||'');if(id&&ids.includes(id))profiles.set(id,x.name||x.full_name||'Nama tidak diisi');});}}}
 // Fallback kepada profil hanya bagi ID yang masih belum dipadankan.
 const missing=ids.filter(id=>!profiles.has(id));
 if(missing.length){const p=await db.from('profiles').select('id,full_name').in('id',missing);if(p.error){profileWarning='Sebahagian nama murid belum dapat dibaca. Semak kebenaran baca profil guru: '+p.error.message;}else (p.data||[]).forEach(x=>profiles.set(String(x.id),x.full_name||'Nama tidak diisi'));}const stillMissing=ids.filter(id=>!profiles.has(id));if(stillMissing.length)profileWarning=`${stillMissing.length} nama murid belum dapat dipadankan daripada senarai kelas/profil.`;
 const babList=[...new Set(rows.map(r=>babId(topicId(r))).filter(Boolean))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
 if(!babList.includes(selectedBab))selectedBab=babList[0]||'';selectedTopic='';searchTerm='';draw();
 }catch(e){$('bblTeacherBody').innerHTML=`<div class="bbl-empty">Tidak dapat membaca rekod: ${esc(e.message)}<br><span class="bbl-muted">Semak sesi log masuk, polisi RLS dan kebenaran Data API.</span></div>`;}}
function draw(){const body=$('bblTeacherBody');if(!body)return;const babList=[...new Set(rows.map(r=>babId(topicId(r))).filter(Boolean))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));if(!babList.includes(selectedBab))selectedBab=babList[0]||'';const topics=[...new Set(rows.map(r=>topicId(r)).filter(t=>t&&babId(t)===selectedBab))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));if(!topics.includes(selectedTopic))selectedTopic='';
 const matching=selectedTopic?rows.filter(r=>topicId(r)===selectedTopic):[];const term=searchTerm.toLowerCase();const filtered=matching.filter(r=>{const name=profiles.get(String(r.student_id))||'';return !term||(name+' '+JSON.stringify(r.answers||{})+' '+String(r.recall_text||'')+' '+String(r.reflection||'')).toLowerCase().includes(term);});
 const completed=filtered.filter(r=>r.completed).length;const answered=filtered.reduce((n,r)=>n+answerEntries(r.answers).filter(([,v])=>String(v??'').trim()).length,0);
 body.innerHTML=`<div class="bbl-stats"><div class="bbl-stat"><strong>${rows.length}</strong><span>Jumlah rekod BBL tersimpan</span></div><div class="bbl-stat"><strong>${filtered.length}</strong><span>Rekod subtopik dipilih</span></div><div class="bbl-stat"><strong>${completed}</strong><span>Rekod selesai</span></div></div>
 <div class="bbl-toolbar"><div class="bbl-field"><label for="bblTeacherBab">1. Pilih Bab</label><select id="bblTeacherBab">${babList.map(b=>`<option value="${esc(b)}" ${b===selectedBab?'selected':''}>${esc(labelBab(b))}</option>`).join('')||'<option value="">Tiada bab</option>'}</select></div>
 <div class="bbl-field"><label for="bblTeacherTopic">2. Pilih Subtopik</label><select id="bblTeacherTopic" ${topics.length?'':'disabled'}><option value="">Pilih subtopik dahulu</option>${topics.map(t=>`<option value="${esc(t)}" ${t===selectedTopic?'selected':''}>${esc(labelTopic(t))}</option>`).join('')}</select></div>
 <div class="bbl-field"><label for="bblTeacherSearch">Cari murid atau respons</label><input id="bblTeacherSearch" placeholder="Taip nama atau kata kunci" value="${esc(searchTerm)}" ${selectedTopic?'':'disabled'}></div>
 <button class="bbl-btn" id="bblRefresh">Muat semula</button></div>
 ${profileWarning?`<p class="bbl-muted">${esc(profileWarning)}</p>`:''}
 ${!selectedTopic?'<div class="bbl-empty">Pilih Bab, kemudian pilih satu subtopik. Rekod daripada subtopik lain tidak akan dicampurkan.</div>':filtered.length?`<p class="bbl-muted">Memaparkan rekod khusus untuk <strong>${esc(labelTopic(selectedTopic))}</strong>. Setiap baris mewakili satu rekod murid.</p><div class="bbl-table-wrap"><table><thead><tr><th>Nama murid</th><th>Subtopik</th><th>Respons dijawab</th><th>Kuiz</th><th>Refleksi</th><th>Kemajuan</th><th>Kemaskini</th><th>Butiran</th></tr></thead><tbody>${filtered.map(r=>{const name=profiles.get(String(r.student_id))||'Nama tidak tersedia';const count=answerEntries(r.answers).filter(([,v])=>String(v??'').trim()).length;return `<tr><td><strong>${esc(name)}</strong></td><td>${esc(topicId(r))}</td><td>${count}</td><td>${r.quiz_correct===null||r.quiz_correct===undefined?'—':r.quiz_correct?'Betul':'Perlu ulang'}</td><td>${esc(reflectionLabel(r.reflection))}</td><td><span class="bbl-pill">${r.completed?'Selesai':'Dalam proses'}</span></td><td>${esc(r.updated_at?new Date(r.updated_at).toLocaleString('ms-MY'):'—')}</td><td><button class="bbl-btn secondary" data-bbl-id="${esc(r.id)}">Lihat</button></td></tr>`}).join('')}</tbody></table></div><div id="bblResponseDetail"></div>`:'<div class="bbl-empty">Tiada rekod untuk subtopik ini. Rekod subtopik lain tidak dipaparkan di sini.</div>'}`;
 body.querySelector('#bblTeacherBab')?.addEventListener('change',e=>{selectedBab=e.target.value;selectedTopic='';draw();});body.querySelector('#bblTeacherTopic')?.addEventListener('change',e=>{selectedTopic=e.target.value;draw();});body.querySelector('#bblTeacherSearch')?.addEventListener('input',e=>{searchTerm=e.target.value;const pos=e.target.selectionStart;draw();const input=$('bblTeacherSearch');input?.focus();input?.setSelectionRange(pos,pos);});body.querySelector('#bblRefresh')?.addEventListener('click',open);body.querySelectorAll('[data-bbl-id]').forEach(btn=>btn.addEventListener('click',()=>details(rows.find(r=>String(r.id)===btn.dataset.bblId))));
}
function details(r){if(!r)return;const name=profiles.get(String(r.student_id))||'Nama tidak tersedia';const answers=answerEntries(r.answers);let html=`<div class="bbl-detail"><h3>${esc(name)} · ${esc(labelTopic(topicId(r)))}</h3><p class="bbl-muted">Rekod terperinci respons BBL. ID teknikal murid tidak dipaparkan.</p><h4>Jawapan murid</h4>`;
 if(answers.length)html+=answers.map(([key,value])=>`<div class="bbl-answer"><strong>${esc(key)}</strong>${esc(displayValue(value))}</div>`).join('');else html+='<p>Belum ada jawapan direkodkan.</p>';
 html+=`<div class="bbl-answer"><strong>Cabaran ingat semula</strong>${esc(displayValue(r.recall_text))}</div><div class="bbl-answer"><strong>Jawapan kuiz</strong>${esc(quizAnswerLabel(r.quiz_answer))} · ${r.quiz_correct===null||r.quiz_correct===undefined?'Belum disemak':r.quiz_correct?'Betul':'Perlu ulang'}</div><div class="bbl-answer"><strong>Refleksi</strong>${esc(reflectionLabel(r.reflection))}</div><div class="bbl-answer"><strong>Justifikasi / alasan (jika disimpan dalam respons)</strong>${esc(displayValue(r.justification??r.reason??r.rationale))}</div><p><strong>Misi berjaya:</strong> ${Number(r.mission_count||0)} &nbsp; <strong>Status:</strong> ${r.completed?'Selesai':'Dalam proses'}</p><p class="bbl-muted">Dikemas kini: ${esc(r.updated_at?new Date(r.updated_at).toLocaleString('ms-MY'):'—')}</p></div>`;
 const target=$('bblResponseDetail');if(target)target.innerHTML=html;
}
function mount(){if($('bblTeacherBtn'))return;const nav=document.querySelector('#nav')||document.querySelector('aside nav');if(!nav)return;const btn=document.createElement('button');btn.id='bblTeacherBtn';btn.textContent='🧠 Rekod BBL Murid';btn.onclick=open;const logout=[...nav.querySelectorAll('button,a')].find(el=>/log\s*keluar|logout|sign\s*out/i.test(el.textContent||'')||/logout|signout/i.test(el.id||''));if(logout)logout.parentNode.insertBefore(btn,logout);else nav.appendChild(btn);const sidebar=nav.closest('aside')||nav;if(sidebar){sidebar.style.overflowY='auto';sidebar.style.minHeight='0';sidebar.style.scrollbarGutter='stable';}nav.style.paddingBottom='92px';const d=document.createElement('dialog');d.id='bblTeacherDialog';d.innerHTML='<div class="bh"><div><h2>🧠 Rekod Pembelajaran BBL</h2><p>COGNIBLOOM · Paparan guru mengikut Bab dan Subtopik</p></div><button id="bblClose">Tutup ✕</button></div><div class="bb" id="bblTeacherBody"></div>';document.body.appendChild(d);d.querySelector('#bblClose').onclick=()=>d.close();}
async function init(){try{const db=client();const {data:{user},error}=await db.auth.getUser();if(error||!user)return;const r=await db.from('profiles').select('role').eq('id',user.id).maybeSingle();const role=String(r.data?.role||'').toLowerCase();if(['guru','teacher','admin'].includes(role))mount();}catch(e){console.warn('[COGNIBLOOM BBL]',e.message);}}
window.addEventListener('load',()=>{void init();setTimeout(()=>void init(),1800);});
})();
