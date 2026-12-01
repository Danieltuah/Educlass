/* EduClass LMS: multi-subject catalog, real assignments, submissions and teacher reports.
   Uses existing Supabase Auth and classes; all permissions enforced by Supabase RLS. */
(()=>{'use strict';
const E={db:null,user:null,role:null,classes:[],classId:'',subjects:[],subjectId:'',chapters:[],chapterId:'',notes:[],assignments:[],submissions:[],reads:[],roster:[],allAssignments:[],allSubmissions:[],allReads:[],chapterMap:{},editingNote:null,editingAssignment:null,ready:false};
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const val=id=>$(id)?.value?.trim()??'';
const teacher=()=>E.role==='teacher'||E.role==='admin';
// Aktiviti khas hanya dipaparkan untuk Bab 3 Zaman Prasejarah dalam subjek Sejarah.
const isPrasejarahChapter=()=>{
 const subject=E.subjects.find(x=>x.id===E.subjectId);
 const chapter=E.chapters.find(x=>x.id===E.chapterId);
 if(!subject||!chapter||subject.archived||chapter.archived)return false;
 const sn=String(subject.name||'').trim().toLowerCase();
 const cn=String(chapter.title||'').trim().toLowerCase();
 return /\bsejarah\b/.test(sn) && (/zaman\s+prasejarah/.test(cn)||(/bab\s*0?3\b/.test(cn)&&/prasejarah/.test(cn)));
};
const date=s=>s?new Date(s).toLocaleString('ms-MY',{dateStyle:'medium',timeStyle:'short'}):'Tiada tarikh akhir';
const shortDate=s=>s?new Date(s).toLocaleDateString('ms-MY'):'—';
const msg=(text,bad=false)=>{let target=$('ec-message');if(!target)return;target.textContent=text;target.classList.toggle('error',bad);target.hidden=false;};
function wrap(title,subtitle,body){return `<div class="ec-shell"><header class="ec-hero"><h1>${esc(title)}</h1><p>${esc(subtitle)}</p></header>${body}</div>`;}
function empty(message){return `<div class="ec-empty">${esc(message)}</div>`;}
function options(list,chosen,show){return list.map(x=>`<option value="${esc(x.id)}" ${x.id===chosen?'selected':''}>${esc(show(x))}</option>`).join('');}
function bindButton(target,action,args=''){return `<button class="ec-btn secondary" type="button" data-ec-action="${action}" ${args}>`+esc(target)+'</button>';}
function validateLink(u){if(!u)return null;try{const url=new URL(u);return ['https:','http:'].includes(url.protocol)?url.href:null;}catch{return null;}}
async function read(table,filters=[],order='created_at'){
 let q=E.db.from(table).select('*');for(const [col,value] of filters)q=q.eq(col,value);
 if(order)q=q.order(order,{ascending:true});let {data,error}=await q;if(error)throw error;return data||[];
}
async function upsert(table,row){const {data,error}=await E.db.from(table).upsert(row).select('*').single();if(error)throw error;return data;}
async function patch(table,id,values){const {error}=await E.db.from(table).update(values).eq('id',id);if(error)throw error;}
async function drop(table,id){const {error}=await E.db.from(table).delete().eq('id',id);if(error)throw error;}
async function fileUpload(inputId,type){const input=$(inputId),file=input?.files?.[0];if(!file)return null;
 if(file.size>10*1024*1024)throw new Error('Saiz fail maksimum 10 MB.');
 const allow=['application/pdf','image/png','image/jpeg','image/webp','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
 if(!allow.includes(file.type))throw new Error('Hanya PDF, imej, DOC atau DOCX dibenarkan.');
 const filename=file.name.replace(/[^a-zA-Z0-9._-]/g,'_').slice(-100);
 const path=type==='submissions'?`${E.classId}/submissions/${E.user.id}/${crypto.randomUUID()}-${filename}`:`${E.classId}/${type}/${crypto.randomUUID()}-${filename}`;
 const {error}=await E.db.storage.from('educlass-files').upload(path,file,{contentType:file.type,upsert:false});if(error)throw error;
 return path;
}
async function signed(path){if(!path)return null;const {data,error}=await E.db.storage.from('educlass-files').createSignedUrl(path,300);if(error)throw error;return data.signedUrl;}
async function openFile(path){try{const url=await signed(path);if(url)window.open(url,'_blank','noopener,noreferrer');}catch(e){msg('Gagal membuka fail: '+e.message,true)}}
function fileButton(path){return path?bindButton('📎 Buka lampiran','file',`data-path="${esc(path)}"`):'';}
function newNav(){
 document.querySelector('.micro')?.replaceChildren(document.createTextNode('PORTAL PEMBELAJARAN'));
 const bar=document.querySelector('.top');if(bar)bar.innerHTML='<strong>EDUCLASS <span style="color:#bc955c">/ PORTAL PEMBELAJARAN</span></strong><span class="pill">MULTISUBJEK · GURU & MURID</span>';
 const nav=$('nav');if(!nav)return;
 const rename=(from,id,label)=>{const node=nav.querySelector(`[data-screen="${from}"]`);if(node){node.dataset.screen=id;node.textContent=label;}};
 rename('museum','ec-notes','📚 Nota Pembelajaran');rename('quiz','ec-assignments','📝 Latihan Guru');rename('upload','ec-submissions','📤 Penghantaran');
 for(const id of ['build','games','score']){let n=nav.querySelector(`[data-screen="${id}"]`);if(n)n.style.display='none';}
 let explorer=nav.querySelector('[data-screen="explore"]');if(explorer)explorer.textContent='⏳ Krono Quest · Bab 3';
 // Muzium Digital asal ialah nota interaktif Bab 3; menu lama 'museum' sudah dijadikan Nota Pembelajaran.
 if(explorer){const museumLink=document.createElement('button');museumLink.className='nav';museumLink.dataset.screen='museum';museumLink.textContent='🏛️ Muzium Digital · Bab 3';museumLink.style.display='none';explorer.before(museumLink);museumLink.addEventListener('click',()=>navigate('museum'));}
 let before=nav.querySelector('[data-screen="ec-notes"]');if(before){const course=document.createElement('button');course.className='nav';course.dataset.screen='ec-courses';course.textContent='🗂️ Subjek & Bab';before.before(course);course.addEventListener('click',()=>navigate('ec-courses'));}
 for(const [id,html] of [['ec-courses',''],['ec-notes',''],['ec-assignments',''],['ec-submissions','']]){let sec=document.createElement('section');sec.id=id;sec.className='screen';sec.innerHTML=html;document.querySelector('.main').appendChild(sec);}
 let main=document.querySelector('.main');let toolbar=document.createElement('div');toolbar.className='ec-toolbar';toolbar.id='ec-toolbar';toolbar.innerHTML='<strong>🏫 Kelas</strong><select class="ec-select" id="ec-class-choice" aria-label="Pilih kelas"></select><span id="ec-current-label" class="ec-muted"></span><span id="ec-class-notification"></span>';main.insertBefore(toolbar,main.querySelector('#home'));
 let info=document.createElement('div');info.id='ec-message';info.className='ec-info';info.hidden=true;toolbar.after(info);
 let home=$('home');let childNodes=[...home.children];childNodes.forEach(c=>c.classList.add('ec-legacy-home'));let cover=document.createElement('div');cover.id='ec-home';home.prepend(cover);
 const style=document.createElement('style');style.textContent='.ec-legacy-home{display:none!important}';document.head.appendChild(style);
 const student=$('student');if(student){let block=document.createElement('div');block.id='ec-student-overview';student.insertBefore(block,$('kqStudentBoard'));}
 const guru=$('teacher');if(guru){let block=document.createElement('div');block.id='ec-teacher-overview';guru.insertBefore(block,$('kqTeacherBoard'));}
 document.querySelectorAll('#explore .kq-alert').forEach(n=>n.textContent='Misi Sejarah: jawapan dan refleksi disimpan ke akaun murid melalui sambungan Supabase.');
 document.querySelectorAll('#teacher [onclick*="kqExportCSV"],#teacher [onclick*="kqResetAll"]').forEach(n=>n.style.display='none');
}
async function init(){
 try{E.db=typeof ecSB!=='undefined'?ecSB:null;
 if(!E.db){console.warn('EduClass LMS: SDK unavailable');return;}
 const {data:{user},error}=await E.db.auth.getUser();if(error)throw error;E.user=user;
 newNav();
 if(!user){msg('Sila log masuk untuk mengurus nota, latihan dan penghantaran.');$('ec-home').innerHTML=wrap('EduClass','Pembelajaran pelbagai mata pelajaran',`<div class="ec-card"><p>Guru dan murid perlu log masuk untuk menggunakan ruang kelas.</p><a class="ec-btn" href="login.html">Log masuk</a></div>`);return;}
 const {data:profile,error:pErr}=await E.db.from('profiles').select('role,full_name').eq('id',user.id).single();if(pErr)throw pErr;E.role=profile.role;
 if(teacher())E.classes=await read('classes',[['teacher_id',user.id]],'name');
 else {const {data, error:clsErr}=await E.db.rpc('educlass_my_classes');if(clsErr)throw clsErr;E.classes=(Array.isArray(data)?data:[]).map(x=>({id:x.id||x.class_id,name:x.name||x.class_name,form_level:x.form_level})).filter(x=>x.id);}
 E.classId=E.classes[0]?.id||'';
 E.ready=true;
 $('ec-class-choice').addEventListener('change',async ev=>{E.classId=ev.target.value;E.subjectId='';E.chapterId='';await refresh();});
 await refresh();
 }catch(e){console.error('EduClass LMS',e);msg('Modul kelas: '+e.message,true);}
}
async function refresh(){try{
 $('ec-class-choice').innerHTML=options(E.classes,E.classId,c=>`${c.name} · Tingkatan ${c.form_level||'—'}`)||'<option value="">Tiada kelas</option>';
 $('ec-current-label').textContent=teacher()?'Mod guru — urus kandungan & semak penghantaran':'Mod murid — bahan & latihan kelas';
 const courseLink=document.querySelector('#nav [data-screen="ec-courses"]'); if(courseLink)courseLink.style.display=teacher()?'':'none';
 if(!E.classId){emptyState();return;}
 E.subjects=await read('ec_subjects',[['class_id',E.classId]]);
 if(!E.subjects.some(s=>s.id===E.subjectId))E.subjectId=E.subjects.find(s=>!s.archived)?.id||E.subjects[0]?.id||'';
 E.chapters=E.subjectId?await read('ec_chapters',[['subject_id',E.subjectId]],'ordering'):[];
 if(!E.chapters.some(s=>s.id===E.chapterId))E.chapterId=E.chapters.find(c=>!c.archived)?.id||E.chapters[0]?.id||'';
 E.notes=E.chapterId?await read('ec_notes',[['chapter_id',E.chapterId]]):[];
 E.assignments=E.chapterId?await read('ec_assignments',[['chapter_id',E.chapterId]]):[];
 await refreshReports();
 await refreshClassWide();
 render();
 }catch(e){console.error(e);msg('Gagal memuatkan kandungan: '+e.message,true);}
}
function emptyState(){const message=teacher()?'Cipta kelas dalam halaman Pengurusan Kelas terlebih dahulu.':'Sertai kelas menggunakan kod yang diberi guru.';for(const id of ['ec-home','ec-courses','ec-notes','ec-assignments','ec-submissions'])$(id).innerHTML=wrap('EduClass','Pembelajaran pelbagai mata pelajaran',empty(message));}
function selectors(){return `<div class="ec-card ec-row"><label>Subjek<select class="ec-select" id="ec-subject-choice"><option value="">Pilih subjek</option>${options(E.subjects.filter(s=>!s.archived||teacher()),E.subjectId,s=>s.name+(s.archived?' (Arkib)':''))}</select></label><label>Bab / Topik<select class="ec-select" id="ec-chapter-choice"><option value="">Pilih bab</option>${options(E.chapters.filter(c=>!c.archived||teacher()),E.chapterId,c=>c.title+(c.archived?' (Arkib)':''))}</select></label></div>`;}
function render(){
 const current=E.subjects.find(x=>x.id===E.subjectId),chapter=E.chapters.find(x=>x.id===E.chapterId);
 const showSpecial=isPrasejarahChapter();
 document.querySelectorAll('.nav[data-screen="explore"],.nav[data-screen="museum"]').forEach(x=>x.style.display=showSpecial?'':'none');
 // Jika pengguna menukar bab ketika berada dalam nota interaktif / permainan, kembali ke nota bab baharu.
 if(!showSpecial && ['explore','museum'].includes(document.querySelector('.screen.active')?.id))navigate('ec-notes');
 $('ec-home').innerHTML=wrap('Selamat kembali ke EduClass','Urus kelas, subjek, bab, nota dan latihan dalam satu ruang pembelajaran.',
 `<div class="ec-overview"><div class="ec-stat"><strong>${E.subjects.filter(s=>!s.archived).length}</strong>Subjek aktif</div><div class="ec-stat"><strong>${E.chapters.filter(c=>!c.archived).length}</strong>Bab bagi subjek dipilih</div><div class="ec-stat"><strong>${E.assignments.filter(a=>a.published).length}</strong>Latihan diterbitkan dalam bab</div></div><div class="ec-card"><h2>📚 Mulakan pembelajaran</h2><p class="ec-muted">${teacher()?'Urus subjek dan bab melalui menu Subjek & Bab.':'Pilih subjek dan bab terus melalui Nota Pembelajaran.'} Nota serta latihan dipaparkan mengikut kelas yang dipilih. ${showSpecial?'Bab ini turut menyediakan Muzium Digital interaktif dan Krono Quest.':''}</p><button class="ec-btn" data-ec-action="go" data-to="${teacher()?'ec-courses':'ec-notes'}">${teacher()?'Urus Subjek & Bab':'Buka Nota Pembelajaran'} →</button></div>`);
 $('ec-courses').innerHTML=wrap('Subjek & Bab','Pilih mata pelajaran dan urus kandungan setiap topik.',selectors()+renderCourses());
 $('ec-notes').innerHTML=wrap('Nota Pembelajaran','Bahan yang diterbitkan oleh guru untuk kelas dan bab ini.',selectors()+(showSpecial?'<div class="ec-card"><h2>🏛️ Penerokaan Interaktif: Zaman Prasejarah</h2><p>Teroka empat zaman prasejarah melalui Muzium Digital, kemudian gunakan pengetahuan untuk menyelesaikan Krono Quest (20 cabaran Bab 3).</p><div class="ec-actions"><button class="ec-btn" data-ec-action="go" data-to="museum">Buka Muzium Digital →</button><button class="ec-btn secondary" data-ec-action="go" data-to="explore">Main Krono Quest →</button></div></div>':'')+renderNotes());
 $('ec-assignments').innerHTML=wrap('Latihan Guru','Baca arahan latihan dan bahan guru di sini. Penghantaran jawapan dibuat pada menu Penghantaran.',selectors()+renderAssignments());
 $('ec-submissions').innerHTML=wrap('Penghantaran & Penilaian','Hantar latihan, semak status, markah, komen dan PDF semakan guru.',selectors()+renderSubmissions());
 renderDash();
}
function renderCourses(){let html=`<div class="ec-card"><h2>📚 Mata pelajaran kelas ini</h2>`;
 if(!E.subjects.length)html+=empty('Belum ada subjek. Guru boleh mencipta subjek pertama.');
 for(const s of E.subjects){html+=`<div class="ec-card"><div class="ec-row"><strong>${esc(s.name)}</strong>${s.archived?'<span class="ec-pill">Diarkibkan</span>':''}${bindButton('Pilih','subject',`data-id="${s.id}"`)}</div><p class="ec-muted">${esc(s.description)}</p>${teacher()?`<div class="ec-actions">${bindButton(s.archived?'Aktifkan':'Arkib','archive-subject',`data-id="${s.id}" data-flag="${s.archived?'0':'1'}"`)}</div>`:''}</div>`;}
 html+='</div>';
 if(teacher())html+=`<form id="ec-subject-form" class="ec-card"><h2>+ Tambah subjek</h2><div class="ec-field"><label>Nama mata pelajaran<input class="ec-input" name="subject_name" required maxlength="100" placeholder="Contoh: Bahasa Melayu"></label><label>Keterangan ringkas<textarea class="ec-area" name="subject_description" maxlength="500" placeholder="Contoh: Tingkatan 2 — Bahasa Melayu"></textarea></label></div><button class="ec-btn" type="submit">Simpan Subjek</button></form>`;
 if(E.subjectId){html+=`<div class="ec-card"><h2>📖 Bab / Topik — ${esc(E.subjects.find(s=>s.id===E.subjectId)?.name)}</h2>`;
 if(!E.chapters.length)html+=empty('Belum ada bab untuk subjek ini.');
 for(const c of E.chapters){html+=`<div class="ec-row"><span class="ec-pill">${esc(c.title)} ${c.archived?'(Arkib)':''}</span>${bindButton('Pilih','chapter',`data-id="${c.id}"`)}${teacher()?bindButton(c.archived?'Aktifkan':'Arkib','archive-chapter',`data-id="${c.id}" data-flag="${c.archived?'0':'1'}"`):''}</div>`;}
 html+='</div>';
 if(teacher())html+=`<form id="ec-chapter-form" class="ec-card"><h2>+ Tambah bab / topik</h2><label>Tajuk bab / topik<input class="ec-input" name="chapter_title" required maxlength="150" placeholder="Contoh: Kata Adjektif"></label><label>Susunan bab<input class="ec-input" name="chapter_order" type="number" min="0" value="${E.chapters.length+1}"></label><button class="ec-btn" type="submit">Simpan Bab</button></form>`;
 }
 return html;
}
function renderNotes(){if(!E.chapterId)return empty('Pilih subjek dan bab melalui pilihan di atas.');let html='';
 if(!E.notes.length)html+=empty('Belum ada nota bagi bab ini.');
 for(const n of E.notes){html+=`<article class="ec-card"><h2>${esc(n.title)}</h2>${teacher()?`<span class="ec-pill ${n.published?'green':'red'}">${n.published?'Diterbitkan':'Disembunyikan'}</span>`:''}<p class="ec-note-text">${esc(n.content)}</p>${validateLink(n.resource_url)?`<p><a class="ec-link" href="${esc(validateLink(n.resource_url))}" target="_blank" rel="noopener noreferrer">🔗 Buka bahan rujukan</a></p>`:''}${fileButton(n.file_path)}${teacher()?`<div class="ec-actions">${bindButton('Edit nota','edit-note',`data-id="${n.id}"`)}${bindButton(n.published?'Sembunyikan':'Terbitkan','publish-note',`data-id="${n.id}" data-flag="${n.published?'0':'1'}"`)}<button class="ec-btn danger" data-ec-action="delete-note" data-id="${n.id}">Padam</button></div>`:''}</article>`;}
 if(teacher())html+=`<form id="ec-note-form" class="ec-card"><h2 id="ec-note-form-title">➕ Tambah Nota</h2><label>Tajuk nota<input class="ec-input" name="note_title" maxlength="150" required></label><label>Kandungan nota<textarea class="ec-area" name="note_content" rows="7" placeholder="Tulis nota, penerangan dan contoh di sini"></textarea></label><label>Pautan rujukan (pilihan)<input class="ec-input" name="note_url" type="url" placeholder="https://..."></label><label>Lampiran PDF/imej/Word (pilihan, maksimum 10 MB)<input class="ec-input" id="ec-note-file" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx"></label><button class="ec-btn" type="submit">Simpan Nota</button><button class="ec-btn secondary" data-ec-action="cancel-note" type="button">Kosongkan</button></form>`;
 return html;
}
function status(a,sub){if(sub)return sub.grade!=null?'Dinilai':'Sudah hantar';return a.due_at&&Date.now()>new Date(a.due_at).getTime()?'Lewat / belum hantar':'Belum hantar';}
function renderAssignments(){if(!E.chapterId)return empty('Pilih subjek dan bab melalui pilihan di atas.');let html='';
 if(!E.assignments.length)html+=empty('Guru belum menerbitkan latihan untuk bab ini.');
 for(const a of E.assignments){let sub=E.submissions.find(s=>s.assignment_id===a.id&&s.student_id===E.user.id);
 html+=`<article class="ec-card"><h2>📝 ${esc(a.title)}</h2><span class="ec-pill">Tarikh akhir: ${esc(date(a.due_at))}</span><span class="ec-pill ${sub?'green':'red'}">${esc(teacher()?(a.published?'Diterbitkan':'Draf'):status(a,sub))}</span><p class="ec-note-text">${esc(a.instructions)}</p>${validateLink(a.resource_url)?`<p><a class="ec-link" href="${esc(validateLink(a.resource_url))}" target="_blank" rel="noopener noreferrer">🔗 Buka bahan latihan</a></p>`:''}${fileButton(a.file_path)}`;
 if(teacher())html+=`<div class="ec-actions">${bindButton('Edit latihan','edit-assignment',`data-id="${a.id}"`)}${bindButton(a.published?'Nyahterbit':'Terbitkan','publish-assignment',`data-id="${a.id}" data-flag="${a.published?'0':'1'}"`)}${bindButton('Semak penghantaran','report',`data-id="${a.id}"`)}<button class="ec-btn danger" type="button" data-ec-action="delete-assignment" data-id="${a.id}">Padam</button></div>`;
 else html+=`<div class="ec-actions">${bindButton('📤 Ke ruang Penghantaran','submit-open',`data-id="${a.id}"`)}</div>`;
 html+='</article>';
 }
 if(teacher())html+=`<form id="ec-assignment-form" class="ec-card"><h2 id="ec-assignment-form-title">➕ Cipta Latihan Guru</h2><label>Tajuk latihan<input class="ec-input" name="assignment_title" required maxlength="150"></label><label>Arahan latihan<textarea class="ec-area" name="assignment_instructions" rows="5" placeholder="Nyatakan kehendak soalan, bentuk jawapan dan kriteria penilaian"></textarea></label><label>Tarikh akhir (pilihan)<input class="ec-input" name="assignment_due" type="datetime-local"></label><label>Pautan bahan latihan (pilihan)<input class="ec-input" name="assignment_url" type="url" placeholder="https://..."></label><label>Fail latihan (pilihan)<input class="ec-input" id="ec-assignment-file" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx"></label><label><input type="checkbox" name="assignment_published" checked> Terbitkan kepada murid sekarang</label><div class="ec-actions"><button class="ec-btn" type="submit">Simpan Latihan</button><button class="ec-btn secondary" type="button" data-ec-action="cancel-assignment">Kosongkan</button></div></form>`;
 return html;
}
function submissionForm(a,s){return `<form class="ec-submit-form" data-assignment="${a.id}"><label>Jawapan / penerangan<textarea class="ec-area" name="answer" placeholder="Tulis jawapan atau refleksi di sini">${esc(s?.answer||'')}</textarea></label><label>Lampirkan hasil kerja (pilihan, maksimum 10 MB)<input class="ec-input" type="file" name="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx"></label>${s?.file_path?`<p class="ec-muted">Lampiran terdahulu: ${fileButton(s.file_path)}</p>`:''}<button class="ec-btn" type="submit">${s?'Hantar Semula':'Hantar Latihan'}</button></form>`;}
function renderSubmissions(){let html='';
 if(teacher()){html+=`<div class="ec-card"><h2>📊 Status penghantaran murid</h2><label>Pilih latihan<select id="ec-report-choice" class="ec-select"><option value="">Pilih latihan</option>${options(E.assignments,'',a=>a.title)}</select></label><div id="ec-report-detail">${empty('Pilih latihan untuk melihat siapa yang sudah hantar dan belum hantar.')}</div></div>`;}
 else{
 if(!E.assignments.length)html+=empty('Belum ada latihan bagi bab ini.');
 for(const a of E.assignments){const s=E.submissions.find(x=>x.assignment_id===a.id&&x.student_id===E.user.id);
 html+=`<div class="ec-card" id="ec-submission-${a.id}"><h2>📤 ${esc(a.title)}</h2><span class="ec-pill ${s?'green':'red'}">${esc(status(a,s))}</span><p class="ec-muted">Tarikh akhir: ${esc(date(a.due_at))}</p><p class="ec-note-text">${esc(a.instructions)}</p>${s?`<p class="ec-muted">Dihantar: ${esc(date(s.submitted_at))}</p><p><strong>Markah:</strong> ${s.grade==null?'Belum dinilai':esc(s.grade)+'/100'}</p><p><strong>Maklum balas guru:</strong> ${esc(s.feedback||'Belum tersedia')}</p>${s.feedback_file_path?`<p><strong>Fail jawapan yang disemak oleh guru:</strong> ${bindButton('📄 Buka PDF Semakan','file',`data-path="${esc(s.feedback_file_path)}"`)}</p>`:''}`:''}${submissionForm(a,s)}</div>`;
 }
 }
 return html;
}
async function refreshReports(){E.submissions=[];E.reads=[];E.roster=[];
 if(!E.classId)return;
 if(E.assignments.length){
 const ids=E.assignments.map(a=>a.id);
 let q=E.db.from('ec_submissions').select('*').in('assignment_id',ids);let {data,error}=await q;if(error)throw error;E.submissions=data||[];
 if(!teacher()){let {data:r,error:e}=await E.db.from('ec_assignment_reads').select('*').in('assignment_id',ids);if(e)throw e;E.reads=r||[];}
 }
 if(teacher()){const {data,error}=await E.db.rpc('ec_class_roster',{p_class_id:E.classId});if(error)throw error;E.roster=Array.isArray(data)?data:[];}
}
async function refreshClassWide(){
 E.allAssignments=[];E.allSubmissions=[];E.allReads=[];E.chapterMap={};
 const subjects=E.subjects.filter(x=>!x.archived);
 if(!subjects.length)return;
 const {data:chapters,error:errC}=await E.db.from('ec_chapters').select('id,subject_id,title,archived').in('subject_id',subjects.map(s=>s.id));
 if(errC)throw errC;
 const visible=(chapters||[]).filter(c=>!c.archived);
 for(const c of visible)E.chapterMap[c.id]=c;
 if(!visible.length)return;
 const {data:assignments,error:errA}=await E.db.from('ec_assignments').select('*').in('chapter_id',visible.map(c=>c.id));
 if(errA)throw errA;E.allAssignments=assignments||[];
 if(!E.allAssignments.length)return;
 const ids=E.allAssignments.map(a=>a.id);
 const {data:subs,error:errS}=await E.db.from('ec_submissions').select('*').in('assignment_id',ids);
 if(errS)throw errS;E.allSubmissions=subs||[];
 if(!teacher()){
  const {data:reads,error:errR}=await E.db.from('ec_assignment_reads').select('*').in('assignment_id',ids);
  if(errR)throw errR;E.allReads=reads||[];
 }
}
function assignmentContext(a){const chapter=E.chapterMap[a.chapter_id];const subject=E.subjects.find(s=>s.id===chapter?.subject_id);return (subject?.name||'Subjek')+' · '+(chapter?.title||'Bab');}
async function focusAssignment(id,showTeacher=false){const a=E.allAssignments.find(x=>x.id===id);if(!a)return;
 const c=E.chapterMap[a.chapter_id];if(c){E.subjectId=c.subject_id;E.chapterId=c.id;await refresh();}
 if(showTeacher)await showReport(id);else await openAssignment(id);
}
function renderDash(){
 const bell=$('ec-class-notification');
 if(!teacher()){
 const pending=E.allAssignments.filter(a=>a.published&&!E.allSubmissions.some(s=>s.assignment_id===a.id&&s.student_id===E.user.id));
 const unread=pending.filter(a=>!E.allReads.some(r=>r.assignment_id===a.id));
 bell.innerHTML=unread.length?`<span class="ec-alert-count">🔔 ${unread.length} latihan baharu</span>`:'<span class="ec-muted">Tiada latihan baharu</span>';
 $('ec-student-overview').innerHTML=`<div class="ec-card"><h2>🔔 Latihan & Notifikasi</h2>${unread.length?unread.map(a=>`<div class="ec-info"><strong>Latihan baharu: ${esc(a.title)}</strong><br>${esc(assignmentContext(a))}<br>Tarikh akhir: ${esc(date(a.due_at))}<br>${bindButton('Buka latihan','open-assignment',`data-id="${a.id}"`)}</div>`).join(''):'<p class="ec-muted">Tiada pemberitahuan baharu untuk bab yang dipilih.</p>'}<p class="ec-muted">Notifikasi muncul dalam aplikasi apabila guru menerbitkan latihan. Ia bukan notifikasi SMS atau WhatsApp.</p></div>`;
 }else{
 bell.innerHTML='<span class="ec-muted">Akses guru</span>';
 const published=E.allAssignments.filter(a=>a.published);
 const rows=published.map(a=>{const count=E.allSubmissions.filter(s=>s.assignment_id===a.id).length;return `<tr><td>${esc(a.title)}<br><span class=\"ec-muted\">${esc(assignmentContext(a))}</span></td><td>${count} / ${E.roster.length}</td><td>${E.roster.length-count}</td><td>${bindButton('Semak','report',`data-id="${a.id}"`)}</td></tr>`}).join('');
 $('ec-teacher-overview').innerHTML=`<div class="ec-card"><h2>📋 Pemantauan penghantaran latihan</h2><div class="ec-overview"><div class="ec-stat"><strong>${E.roster.length}</strong>Murid dalam kelas</div><div class="ec-stat"><strong>${published.length}</strong>Latihan semua subjek</div></div><div class="ec-table-wrap"><table class="ec-table"><tr><th>Latihan</th><th>Sudah hantar</th><th>Belum hantar</th><th>Tindakan</th></tr>${rows||'<tr><td colspan="4">Belum ada latihan diterbitkan dalam bab ini.</td></tr>'}</table></div></div>`;
 }
}
async function showReport(id){const a=E.assignments.find(x=>x.id===id);if(!a||!teacher())return;
 navigate('ec-submissions');const select=$('ec-report-choice');if(select)select.value=id;
 const body=$('ec-report-detail');if(!body)return;
 let html=`<div class="ec-info">Latihan: ${esc(a.title)} · Tarikh akhir: ${esc(date(a.due_at))}</div><div class="ec-table-wrap"><table class="ec-table"><tr><th>Murid</th><th>Status</th><th>Jawapan / Lampiran</th><th>Penilaian</th></tr>`;
 for(const p of E.roster){const s=E.submissions.find(z=>z.assignment_id===id&&z.student_id===p.id);
 html+=`<tr><td>${esc(p.name)}</td><td><span class="ec-pill ${s?'green':'red'}">${esc(status(a,s))}</span>${s?'<br>'+esc(date(s.submitted_at)):''}</td><td>${s?`<p class="ec-note-text">${esc(s.answer)}</p>${fileButton(s.file_path)}`:'Belum menghantar'}</td><td>${s?`<form class="ec-grade-form" data-id="${s.id}"><label>Markah /100<input class="ec-input" type="number" min="0" max="100" step="0.5" name="grade" value="${s.grade??''}"></label><label>Maklum balas<textarea class="ec-area" name="feedback">${esc(s.feedback)}</textarea></label><label>PDF jawapan yang telah disemak (pilihan, maksimum 10 MB)<input class="ec-input" type="file" name="feedback_pdf" accept=".pdf,application/pdf"></label>${s.feedback_file_path?`<p>PDF semakan terdahulu: ${fileButton(s.feedback_file_path)}</p>`:''}<button class="ec-btn" type="submit">Simpan Penilaian</button></form>`:'—'}</td></tr>`;
 }
 html+='</table></div>';
 body.innerHTML=html;
}
async function openAssignment(id){const a=E.assignments.find(x=>x.id===id);if(!a)return;
 if(!teacher()){
 const {error}=await E.db.from('ec_assignment_reads').upsert({assignment_id:id,student_id:E.user.id,seen_at:new Date().toISOString()});if(error)msg('Tidak dapat kemas kini notifikasi: '+error.message,true);
 E.reads=E.reads.filter(r=>r.assignment_id!==id);E.reads.push({assignment_id:id,student_id:E.user.id});E.allReads=E.allReads.filter(r=>r.assignment_id!==id);E.allReads.push({assignment_id:id,student_id:E.user.id});
 }
 renderDash();navigate('ec-submissions');const form=document.querySelector(`.ec-submit-form[data-assignment="${id}"]`);form?.scrollIntoView({behavior:'smooth',block:'center'});
}
function editNote(id){let n=E.notes.find(x=>x.id===id);if(!n)return;E.editingNote=id;navigate('ec-notes');let f=$('ec-note-form');f.elements.note_title.value=n.title;f.elements.note_content.value=n.content;f.elements.note_url.value=n.resource_url||'';$('ec-note-form-title').textContent='✏️ Edit Nota';f.scrollIntoView({behavior:'smooth',block:'center'});}
function editAssignment(id){let a=E.assignments.find(x=>x.id===id);if(!a)return;E.editingAssignment=id;navigate('ec-assignments');let f=$('ec-assignment-form');f.elements.assignment_title.value=a.title;f.elements.assignment_instructions.value=a.instructions;f.elements.assignment_url.value=a.resource_url||'';f.elements.assignment_due.value=a.due_at?new Date(new Date(a.due_at).getTime()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16):'';f.elements.assignment_published.checked=a.published;$('ec-assignment-form-title').textContent='✏️ Edit Latihan';f.scrollIntoView({behavior:'smooth',block:'center'});}
async function action(button){const op=button.dataset.ecAction,id=button.dataset.id,flag=button.dataset.flag==='1';
 try{button.disabled=true;
 switch(op){
 case 'go':navigate(button.dataset.to);return;
 case 'subject':E.subjectId=id;E.chapterId='';await refresh();return;
 case 'chapter':E.chapterId=id;await refresh();return;
 case 'archive-subject':await patch('ec_subjects',id,{archived:flag});E.subjectId='';await refresh();msg(flag?'Subjek diarkibkan. Data tidak dipadam.':'Subjek diaktifkan.');return;
 case 'archive-chapter':await patch('ec_chapters',id,{archived:flag});E.chapterId='';await refresh();msg('Status bab dikemas kini.');return;
 case 'publish-note':await patch('ec_notes',id,{published:flag});await refresh();msg('Status nota dikemas kini.');return;
 case 'publish-assignment':await patch('ec_assignments',id,{published:flag});await refresh();msg(flag?'Latihan diterbitkan kepada murid.':'Latihan dinyahterbitkan.');return;
 case 'edit-note':editNote(id);return;
 case 'edit-assignment':editAssignment(id);return;
 case 'cancel-note':E.editingNote=null;$('ec-note-form')?.reset();$('ec-note-form-title').textContent='➕ Tambah Nota';return;
 case 'cancel-assignment':E.editingAssignment=null;$('ec-assignment-form')?.reset();$('ec-assignment-form-title').textContent='➕ Cipta Latihan Guru';return;
 case 'delete-note':if(!confirm('Padam nota ini secara kekal?'))return;await drop('ec_notes',id);await refresh();msg('Nota dipadam.');return;
 case 'delete-assignment':if(!confirm('Padam latihan ini SECARA KEKAL, termasuk SEMUA penghantaran dan markah murid? Gunakan Nyahterbit untuk menyembunyikannya tanpa memadam rekod.'))return;await drop('ec_assignments',id);await refresh();msg('Latihan dan rekodnya dipadam.');return;
 case 'file':await openFile(button.dataset.path);return;
 case 'report':await focusAssignment(id,true);return;
 case 'open-assignment':await focusAssignment(id,false);return;
 case 'submit-open':navigate('ec-submissions');document.getElementById('ec-submission-'+id)?.scrollIntoView({behavior:'smooth',block:'start'});return;
 }
 }catch(e){console.error(e);msg('Tindakan gagal: '+e.message,true)}finally{button.disabled=false;}
}
async function handleSubmit(form){try{
 const button=form.querySelector('[type="submit"]');if(button)button.disabled=true;
 if(form.id==='ec-subject-form'){
 const name=form.elements.subject_name.value.trim();if(!name)throw Error('Nama subjek diperlukan.');
 const {error}=await E.db.from('ec_subjects').insert({class_id:E.classId,name,description:form.elements.subject_description.value.trim()});if(error)throw error;
 E.subjectId='';await refresh();msg('Subjek berjaya ditambah.');
 }else if(form.id==='ec-chapter-form'){
 if(!E.subjectId)throw Error('Pilih subjek dahulu.');
 const {error}=await E.db.from('ec_chapters').insert({subject_id:E.subjectId,title:form.elements.chapter_title.value.trim(),ordering:Number(form.elements.chapter_order.value)||0});if(error)throw error;
 E.chapterId='';await refresh();msg('Bab berjaya ditambah.');
 }else if(form.id==='ec-note-form'){
 const file=await fileUpload('ec-note-file','notes');const row={chapter_id:E.chapterId,title:form.elements.note_title.value.trim(),content:form.elements.note_content.value.trim(),resource_url:validateLink(form.elements.note_url.value),...(file?{file_path:file}:{})};
 if(E.editingNote)row.id=E.editingNote;
 await upsert('ec_notes',row);E.editingNote=null;await refresh();msg('Nota berjaya disimpan.');
 }else if(form.id==='ec-assignment-form'){
 const file=await fileUpload('ec-assignment-file','assignments');const due=form.elements.assignment_due.value;
 const row={chapter_id:E.chapterId,title:form.elements.assignment_title.value.trim(),instructions:form.elements.assignment_instructions.value.trim(),resource_url:validateLink(form.elements.assignment_url.value),due_at:due?new Date(due).toISOString():null,published:form.elements.assignment_published.checked,...(file?{file_path:file}:{})};
 if(E.editingAssignment)row.id=E.editingAssignment;
 await upsert('ec_assignments',row);E.editingAssignment=null;await refresh();msg('Latihan berjaya disimpan dan status penerbitan dikemas kini.');
 }else if(form.classList.contains('ec-submit-form')){
 const input=form.querySelector('input[type="file"]');const file=input?.files?.[0];let path=null;
 if(file){if(file.size>10*1024*1024)throw Error('Fail melebihi 10 MB.');const filename=file.name.replace(/[^a-zA-Z0-9._-]/g,'_').slice(-100);
 path=`${E.classId}/submissions/${E.user.id}/${crypto.randomUUID()}-${filename}`;
 const allowed=['application/pdf','image/png','image/jpeg','image/webp','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document'];if(!allowed.includes(file.type))throw Error('Format fail tidak disokong.');
 const {error}=await E.db.storage.from('educlass-files').upload(path,file,{contentType:file.type});if(error)throw error;
 }
 const ans=form.elements.answer.value.trim();const {error}=await E.db.rpc('ec_submit_assignment',{p_assignment:form.dataset.assignment,p_answer:ans,p_file_path:path});if(error)throw error;
 await refresh();msg('✅ Latihan berjaya dihantar dan disimpan dalam Supabase.');
 }else if(form.classList.contains('ec-grade-form')){
 const gradeInput=form.elements.grade.value;const pdf=form.elements.feedback_pdf.files?.[0];
 let feedbackPath=null;
 if(pdf){if(pdf.type!=='application/pdf'||!pdf.name.toLowerCase().endsWith('.pdf'))throw Error('Hanya fail PDF dibenarkan untuk semakan guru.');if(pdf.size>10*1024*1024)throw Error('PDF melebihi 10 MB.');
 const record=E.submissions.find(s=>s.id===form.dataset.id);if(!record)throw Error('Rekod murid tidak ditemui.');
 feedbackPath=`${E.classId}/feedback/${record.student_id}/${crypto.randomUUID()}-semakan.pdf`;
 const {error:upError}=await E.db.storage.from('educlass-files').upload(feedbackPath,pdf,{contentType:'application/pdf',upsert:false});if(upError)throw upError;
 }
 const values={grade:gradeInput===''?null:Number(gradeInput),feedback:form.elements.feedback.value.trim(),graded_at:gradeInput===''?null:new Date().toISOString()};if(feedbackPath)values.feedback_file_path=feedbackPath;
 const {error}=await E.db.from('ec_submissions').update(values).eq('id',form.dataset.id);
 if(error)throw error;await refresh();msg('Penilaian guru berjaya disimpan.');
 }
 }catch(e){console.error(e);msg('Gagal menyimpan: '+e.message,true)}finally{const b=form.querySelector('[type="submit"]');if(b)b.disabled=false;}
}
function onNavigate(){const original=navigate;navigate=function(id){
 if(E.ready && (id==='museum'||id==='explore') && !isPrasejarahChapter()){
   original('ec-notes');msg('Muzium Digital dan Krono Quest hanya untuk Sejarah — Bab 3: Zaman Prasejarah. Pilih bab tersebut dahulu.');return;
 }
 original(id);if(id==='teacher'&&teacher()){renderDash();}if(id==='student'&&!teacher()){renderDash();}
};}
window.addEventListener('load',()=>{onNavigate();init();
 window.addEventListener('focus',()=>{if(E.ready&&!teacher())refreshClassWide().then(renderDash).catch(console.warn)});
 setInterval(()=>{if(E.ready&&!teacher()&&document.visibilityState==='visible')refreshClassWide().then(renderDash).catch(console.warn)},60000);
});
document.addEventListener('click',e=>{const button=e.target.closest('[data-ec-action]');if(button)action(button)});
document.addEventListener('submit',e=>{const form=e.target;if(form.matches('#ec-subject-form,#ec-chapter-form,#ec-note-form,#ec-assignment-form,.ec-submit-form,.ec-grade-form')){e.preventDefault();handleSubmit(form)}});
document.addEventListener('change',async e=>{
 try{if(e.target.id==='ec-subject-choice'){E.subjectId=e.target.value;E.chapterId='';await refresh()}
 if(e.target.id==='ec-chapter-choice'){E.chapterId=e.target.value;await refresh()}
 if(e.target.id==='ec-report-choice'&&e.target.value)await showReport(e.target.value);
 }catch(ex){msg(ex.message,true)}
});
})();
