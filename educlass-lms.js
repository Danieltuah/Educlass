/* EduClass LMS: multi-subject catalog, real assignments, submissions and teacher reports.
   Uses existing Supabase Auth and classes; all permissions enforced by Supabase RLS. */
(()=>{'use strict';
const E={db:null,user:null,role:null,classes:[],classId:'',subjects:[],subjectId:'',chapters:[],chapterId:'',notes:[],assignments:[],submissions:[],reads:[],roster:[],allAssignments:[],allSubmissions:[],allReads:[],chapterMap:{},editingNote:null,editingAssignment:null,ready:false};
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const val=id=>$(id)?.value?.trim()??'';
const teacher=()=>E.role==='teacher'||E.role==='admin';
const BANNER_TITLE='[EDUCLASS_BAB_BANNER]';
const bannerNote=()=>E.notes.find(n=>n.title===BANNER_TITLE&&n.file_path&&(teacher()||n.published));
async function hydrateChapterBanners(){
 const items=[...document.querySelectorAll('[data-ec-chapter-banner]')];
 for(const img of items){const path=img.dataset.ecChapterBanner;if(!path)continue;try{const url=await signed(path);if(img.isConnected&&url){img.src=url;img.closest('.ec-chapter-cover')?.classList.add('has-image');}}catch(err){console.warn('Banner bab:',err);}}
}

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
function wrap(title,subtitle,body){return `<div class="ec-shell"><header class="ec-hero"><h1>${esc(title)}</h1>${subtitle?`<p>${esc(subtitle)}</p>`:''}</header>${body}</div>`;}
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
 const bar=document.querySelector('.top');if(bar)bar.innerHTML='<strong>COGNIBLOOM <span style="color:#bc955c">/ PORTAL PEMBELAJARAN</span></strong><span class="pill">MULTISUBJEK · GURU & MURID</span>';
 const nav=$('nav');if(!nav)return;
 const rename=(from,id,label)=>{const node=nav.querySelector(`[data-screen="${from}"]`);if(node){node.dataset.screen=id;node.textContent=label;}};
 rename('museum','ec-notes','📚 Nota Pembelajaran');rename('quiz','ec-assignments','📝 Latihan Guru');rename('upload','ec-submissions','📤 Penghantaran');
 for(const id of ['build','games','score']){let n=nav.querySelector(`[data-screen="${id}"]`);if(n)n.style.display='none';}
 let explorer=nav.querySelector('[data-screen="explore"]');if(explorer)explorer.textContent='⏳ Krono Quest · Bab 3';
 // Muzium lama tidak digunakan lagi: nota interaktif baharu diurus melalui Nota Pembelajaran.
 // Jangan buat menu Muzium Digital atau memautkan murid kembali ke nota lama.
 let before=nav.querySelector('[data-screen="ec-notes"]');if(before){const course=document.createElement('button');course.className='nav';course.dataset.screen='ec-courses';course.textContent='🗂️ Subjek & Bab';before.before(course);course.addEventListener('click',()=>navigate('ec-courses'));}
 for(const [id,html] of [['ec-courses',''],['ec-notes',''],['ec-assignments',''],['ec-submissions','']]){let sec=document.createElement('section');sec.id=id;sec.className='screen';sec.innerHTML=html;document.querySelector('.main').appendChild(sec);}
 let main=document.querySelector('.main');let toolbar=document.createElement('div');toolbar.className='ec-toolbar';toolbar.id='ec-toolbar';toolbar.innerHTML='<strong>🏫 Kelas</strong><select class="ec-select" id="ec-class-choice" aria-label="Pilih kelas"></select><span id="ec-current-label" class="ec-muted"></span><span id="ec-class-notification"></span>';main.insertBefore(toolbar,main.querySelector('#home'));
 let info=document.createElement('div');info.id='ec-message';info.className='ec-info';info.hidden=true;toolbar.after(info);
 let home=$('home');let childNodes=[...home.children];childNodes.filter(c=>c.id!=='ecTeamIntro').forEach(c=>c.classList.add('ec-legacy-home'));let cover=document.createElement('div');cover.id='ec-home';home.prepend(cover);
 // Susunan Dashboard: ucapan -> guru -> kelas -> ringkasan. Toolbar dikekalkan bersama semua event/ID asalnya.
 home.appendChild(toolbar);
 const team=document.getElementById('ecTeamIntro');if(team){team.classList.remove('ec-legacy-home');team.hidden=false;cover.insertAdjacentElement('afterend',team);}
 // Jika profil guru dimuatkan kemudian, skrip profil akan memasukkannya selepas #ec-home.

 const style=document.createElement('style');style.textContent='.ec-legacy-home{display:none!important}';document.head.appendChild(style);
 const student=$('student');if(student){let block=document.createElement('div');block.id='ec-student-overview';student.insertBefore(block,$('kqStudentBoard'));}
 const guru=$('teacher');if(guru){let block=document.createElement('div');block.id='ec-teacher-overview';guru.insertBefore(block,$('kqTeacherBoard'));}
 // Hasil Krono ialah submodul pilihan, bukannya penilaian automatik untuk semua bab.
 for(const [sectionId, boardId, panelId, label] of [
   ['student','kqStudentBoard','ec-krono-student-details','Lihat pencapaian Krono Quest'],
   ['teacher','kqTeacherBoard','ec-krono-teacher-details','Buka laporan penilaian Krono Quest']
 ]){
   const board=$(boardId);if(!board)continue;
   const panel=document.createElement('details');panel.id=panelId;panel.className='ec-krono-details';panel.hidden=true;
   const summary=document.createElement('summary');summary.textContent='⏳ '+label+' · Zaman Prasejarah';
   panel.append(summary);board.parentNode.insertBefore(panel,board);panel.appendChild(board);
 }
 const museum=$('museum');if(museum)museum.remove();
 // Kosmetik: sembunyikan arahan demo yang bukan lagi relevan untuk LMS sebenar.
 document.querySelectorAll('.ec-legacy-home').forEach(n=>n.setAttribute('aria-hidden','true'));
 const css=document.createElement('style');css.textContent=`
  .ec-krono-details{margin:20px 0;background:#172c3e;border:1px solid #b89761;border-radius:14px;padding:16px;color:#f7efdf}
  .ec-krono-details>summary{cursor:pointer;font-weight:750;padding:8px;list-style:disclosure-closed}
  .ec-krono-details[open]>summary{margin-bottom:18px;list-style:disclosure-open}
  .ec-krono-details[hidden]{display:none!important}
  #student>.kq-hero,#student>.kq-alert,#teacher>.kq-hero,#teacher>.kq-alert{display:none!important}
 `;document.head.appendChild(css);
 document.querySelectorAll('#explore .kq-alert').forEach(n=>n.textContent='Misi Sejarah: jawapan dan refleksi disimpan ke akaun murid melalui sambungan Supabase.');
 document.querySelectorAll('#teacher [onclick*="kqExportCSV"],#teacher [onclick*="kqResetAll"]').forEach(n=>n.style.display='none');
}
async function init(){
 try{E.db=typeof ecSB!=='undefined'?ecSB:null;
 if(!E.db){console.warn('COGNIBLOOM LMS: SDK unavailable');return;}
 const {data:{user},error}=await E.db.auth.getUser();if(error)throw error;E.user=user;
 newNav();
 if(!user){msg('Sila log masuk untuk mengurus nota, latihan dan penghantaran.');$('ec-home').innerHTML=wrap('COGNIBLOOM','Pembelajaran berasaskan Brain-Based Learning',`<div class="ec-card"><p>Guru dan murid perlu log masuk untuk menggunakan ruang kelas.</p><a class="ec-btn" href="login.html">Log masuk</a></div>`);return;}
 const {data:profile,error:pErr}=await E.db.from('profiles').select('role,full_name').eq('id',user.id).single();if(pErr)throw pErr;E.role=profile.role;E.fullName=(profile.full_name||user.user_metadata?.full_name||user.email?.split('@')[0]||'').trim();
 if(teacher())E.classes=await read('classes',[['teacher_id',user.id]],'name');
 else {const {data, error:clsErr}=await E.db.rpc('educlass_my_classes');if(clsErr)throw clsErr;E.classes=(Array.isArray(data)?data:[]).map(x=>({id:x.id||x.class_id,name:x.name||x.class_name,form_level:x.form_level})).filter(x=>x.id);}
 E.classId=E.classes[0]?.id||'';
 E.ready=true;
 $('ec-class-choice').addEventListener('change',async ev=>{E.classId=ev.target.value;E.subjectId='';E.chapterId='';await refresh();});
 await refresh();
 }catch(e){console.error('COGNIBLOOM LMS',e);msg('Modul kelas: '+e.message,true);}
}
async function refresh(){try{
 $('ec-class-choice').innerHTML=options(E.classes,E.classId,c=>`${c.name} · Tingkatan ${c.form_level||'—'}`)||'<option value="">Tiada kelas</option>';
 $('ec-current-label').textContent=teacher()?'Ruang guru':'Ruang murid';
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
function emptyState(){const message=teacher()?'Cipta kelas dalam halaman Pengurusan Kelas terlebih dahulu.':'Sertai kelas menggunakan kod yang diberi guru.';for(const id of ['ec-home','ec-courses','ec-notes','ec-assignments','ec-submissions'])$(id).innerHTML=wrap('COGNIBLOOM','Pembelajaran berasaskan Brain-Based Learning',empty(message));}
function selectors(){return `<div class="ec-card ec-row"><label>Subjek<select class="ec-select" id="ec-subject-choice"><option value="">Pilih subjek</option>${options(E.subjects.filter(s=>!s.archived||teacher()),E.subjectId,s=>s.name+(s.archived?' (Arkib)':''))}</select></label><label>Bab / Topik<select class="ec-select" id="ec-chapter-choice"><option value="">Pilih bab</option>${options(E.chapters.filter(c=>!c.archived||teacher()),E.chapterId,c=>c.title+(c.archived?' (Arkib)':''))}</select></label></div>`;}
function render(){
 const current=E.subjects.find(x=>x.id===E.subjectId),chapter=E.chapters.find(x=>x.id===E.chapterId);
 const showSpecial=isPrasejarahChapter();
 document.querySelectorAll('.nav[data-screen="explore"]').forEach(x=>x.style.display=showSpecial?'':'none');
 for(const id of ['ec-krono-student-details','ec-krono-teacher-details']){
   const panel=$(id);if(panel){if(!showSpecial)panel.open=false;panel.hidden=!showSpecial;}
 }
 // Bila bab bertukar, tutup Krono dan pulangkan murid ke nota untuk bab semasa.
 if(!showSpecial && ['explore','museum'].includes(document.querySelector('.screen.active')?.id))navigate('ec-notes');
 document.body.classList.toggle('ec-authenticated',Boolean(E.user));
 const currentClass=E.classes.find(c=>String(c.id)===String(E.classId));
 const classSummary=currentClass?`${currentClass.name}${currentClass.form_level?' · Tingkatan '+currentClass.form_level:''}`:'';
 const friendlyName=(E.fullName||'').split(/\s+/).slice(0,3).join(' ');
 const welcome=friendlyName?`Selamat datang, ${friendlyName}!`:'Selamat datang ke COGNIBLOOM';
 const welcomeDetail=classSummary?(teacher()?`Kelas yang sedang diurus: ${classSummary}`:`Kelas anda: ${classSummary}`):'Terokai nota, kuiz dan tugasan anda.';
 $('ec-home').innerHTML=wrap(welcome,welcomeDetail,
 `<div class="ec-overview"><div class="ec-stat"><strong>${E.subjects.filter(s=>!s.archived).length}</strong>Subjek</div><div class="ec-stat"><strong>${E.chapters.filter(c=>!c.archived).length}</strong>Bab</div><div class="ec-stat"><strong>${E.assignments.filter(a=>a.published).length}</strong>Latihan</div></div><div class="ec-card ec-start-card"><h2>Ruang pembelajaran</h2><p class="ec-muted">${teacher()?'Urus kandungan kelas.':'Baca nota, jawab kuiz dan semak penilaian.'}</p><button class="ec-btn" data-ec-action="go" data-to="${teacher()?'ec-courses':'ec-notes'}">${teacher()?'Subjek & Bab':'Buka Nota'} →</button></div>`);
 // Pindahkan statistik dan tindakan keluar daripada hero: empat guru terus selepas ucapan.
 let extras=$('ec-home-extras');
 if(!extras){extras=document.createElement('div');extras.id='ec-home-extras';$('home').appendChild(extras);}
 extras.replaceChildren();
 for(const selector of ['.ec-overview','.ec-start-card']){
   const node=$('ec-home').querySelector(selector);if(node)extras.appendChild(node);
 }
 $('ec-courses').innerHTML=wrap('Subjek & Bab','',selectors()+renderCourses());
 $('ec-notes').innerHTML=wrap('Nota Pembelajaran','',selectors()+renderNotes());
 $('ec-assignments').innerHTML=wrap('Latihan','',selectors()+renderAssignments());
 $('ec-submissions').innerHTML=wrap('Penghantaran','Hantar kerja dan semak penilaian guru.',selectors()+renderSubmissions());
 renderDash();
 hydrateChapterBanners();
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
function renderNotes(){if(!E.chapterId)return empty('Pilih subjek dan bab.');let html='';
 const chapter=E.chapters.find(c=>c.id===E.chapterId),banner=bannerNote();
 html+=`<div class="ec-chapter-cover"><div class="ec-chapter-cover-image">${banner?`<img data-ec-chapter-banner="${esc(banner.file_path)}" alt="Gambar bagi ${esc(chapter?.title||'bab ini')}" loading="lazy">`:''}</div><div class="ec-chapter-cover-content"><span class="ec-cover-eyebrow">${esc(E.subjects.find(s=>s.id===E.subjectId)?.name||'NOTA')}</span><h2>${esc(chapter?.title||'Bab')}</h2></div></div>`;
 if(teacher())html+=`<form id="ec-chapter-banner-form" class="ec-card ec-banner-editor"><h3>Gambar bab</h3><p class="ec-muted">Muat naik JPG, PNG atau WebP. Gambar akan menjadi banner untuk semua murid.</p><label>Pilih gambar<input class="ec-input" id="ec-banner-file" type="file" accept="image/jpeg,image/png,image/webp" required></label><div class="ec-actions"><button type="submit" class="ec-btn">${banner?'Tukar gambar':'Tambah gambar bab'}</button>${banner?bindButton('Buang banner','delete-note',`data-id="${banner.id}"`):''}</div></form>`;
 const visible=E.notes.filter(n=>n.title!==BANNER_TITLE&&(teacher()||n.published));
 if(!visible.length)html+=empty('Belum ada nota untuk bab ini.');
 for(const n of visible){html+=`<article class="ec-card ec-content-note"><div class="ec-card-heading"><h2>${esc(n.title)}</h2>${teacher()?`<span class="ec-pill ${n.published?'green':'red'}">${n.published?'Aktif':'Draf'}</span>`:''}</div><p class="ec-note-text">${esc(n.content)}</p>${validateLink(n.resource_url)?`<p><a class="ec-link" href="${esc(validateLink(n.resource_url))}" target="_blank" rel="noopener noreferrer">Buka rujukan</a></p>`:''}${fileButton(n.file_path)}${teacher()?`<div class="ec-actions">${bindButton('Edit','edit-note',`data-id="${n.id}"`)}${bindButton(n.published?'Sembunyikan':'Terbitkan','publish-note',`data-id="${n.id}" data-flag="${n.published?'0':'1'}"`)}<button class="ec-btn danger" data-ec-action="delete-note" data-id="${n.id}">Padam</button></div>`:''}</article>`;}
 if(teacher())html+=`<details class="ec-form-details" ${!visible.length?'open':''}><summary>+ Tambah atau kemas kini nota</summary><form id="ec-note-form" class="ec-card"><h2 id="ec-note-form-title">Tambah Nota</h2><label>Tajuk nota<input class="ec-input" name="note_title" maxlength="150" required></label><label>Kandungan nota<textarea class="ec-area" name="note_content" rows="7" placeholder="Tulis nota atau penerangan di sini"></textarea></label><label>Pautan rujukan (pilihan)<input class="ec-input" name="note_url" type="url" placeholder="https://..."></label><label>Lampiran PDF, gambar atau Word (maksimum 10 MB)<input class="ec-input" id="ec-note-file" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx"></label><div class="ec-actions"><button class="ec-btn" type="submit">Simpan Nota</button><button class="ec-btn secondary" data-ec-action="cancel-note" type="button">Kosongkan</button></div></form></details>`;

if (chapter && /zaman prasejarah/i.test(chapter.title || '')) {
  html += `
    <div class="ec-card" style="padding:22px;margin:18px 0;text-align:center">
      <h3>🌍 Ekspedisi Zaman Prasejarah</h3>
      <p>Terokai Nota Brain-Based Learning Bab 3
      melalui video, aktiviti dan cabaran interaktif.</p>
      <a href="EduClass_ATLAS_3_2_VIDEO_OFFLINE.html"
         class="ec-btn"
         style="display:inline-block;padding:14px 22px;
         background:#c99b58;color:#142536;
         border-radius:12px;text-decoration:none;
         font-weight:700">
        🚀 Mulakan Ekspedisi
      </a>
    </div>
  `;
}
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
 if(teacher()){html+=`<div class="ec-card ec-report-selector"><h2>Semakan penghantaran</h2><label>Latihan<select id="ec-report-choice" class="ec-select"><option value="">Pilih latihan</option>${options(E.assignments,'',a=>a.title)}</select></label><div id="ec-report-detail">${empty('Pilih latihan untuk menyemak penghantaran, markah dan komen.')}</div></div>`;}
 else{
 if(!E.assignments.length)html+=empty('Belum ada latihan untuk bab ini.');
 for(const a of E.assignments){const s=E.submissions.find(x=>x.assignment_id===a.id&&x.student_id===E.user.id),graded=s?.grade!=null;
 html+=`<article class="ec-card ec-submission-card" id="ec-submission-${a.id}"><div class="ec-card-heading"><div><h2>${esc(a.title)}</h2><p class="ec-muted">Tarikh akhir: ${esc(date(a.due_at))}</p></div><span class="ec-pill ${s?'green':'red'}">${esc(status(a,s))}</span></div><p class="ec-note-text">${esc(a.instructions)}</p><div class="ec-submission-review"><div class="ec-review-score"><span>Markah</span><strong>${graded?esc(s.grade)+'/100':s?'Belum dinilai':'—'}</strong></div><div class="ec-review-comment"><strong>Komen guru</strong><p>${esc(s?.feedback||'Belum ada komen.')}</p>${s?.feedback_file_path?`<div>${bindButton('Lihat PDF semakan','file',`data-path="${esc(s.feedback_file_path)}"`)}</div>`:''}</div></div>${s?`<p class="ec-muted ec-submitted-date">Dihantar: ${esc(date(s.submitted_at))} ${s.file_path?` · ${fileButton(s.file_path)}`:''}</p>`:''}<details class="ec-form-details ec-submission-details" ${!s?'open':''}><summary>${s?'Hantar semula / kemas kini jawapan':'Hantar jawapan'}</summary>${submissionForm(a,s)}</details></article>`;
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
 $('ec-student-overview').innerHTML=`<div class="ec-card"><h2>Latihan baharu</h2>${unread.length?unread.map(a=>`<div class="ec-info"><strong>Latihan baharu: ${esc(a.title)}</strong><br>${esc(assignmentContext(a))}<br>Tarikh akhir: ${esc(date(a.due_at))}<br>${bindButton('Buka latihan','open-assignment',`data-id="${a.id}"`)}</div>`).join(''):'<p class="ec-muted">Tiada pemberitahuan baharu untuk bab yang dipilih.</p>'}</div>`;
 }else{
 bell.innerHTML='<span class="ec-muted">Akses guru</span>';
 const published=E.allAssignments.filter(a=>a.published);
 const rows=published.map(a=>{const count=E.allSubmissions.filter(s=>s.assignment_id===a.id).length;return `<tr><td>${esc(a.title)}<br><span class=\"ec-muted\">${esc(assignmentContext(a))}</span></td><td>${count} / ${E.roster.length}</td><td>${E.roster.length-count}</td><td>${bindButton('Semak','report',`data-id="${a.id}"`)}</td></tr>`}).join('');
 $('ec-teacher-overview').innerHTML=`<div class="ec-card"><h2>Status penghantaran</h2><div class="ec-overview"><div class="ec-stat"><strong>${E.roster.length}</strong>Murid dalam kelas</div><div class="ec-stat"><strong>${published.length}</strong>Latihan semua subjek</div></div><div class="ec-table-wrap"><table class="ec-table"><tr><th>Latihan</th><th>Sudah hantar</th><th>Belum hantar</th><th>Tindakan</th></tr>${rows||'<tr><td colspan="4">Belum ada latihan diterbitkan dalam bab ini.</td></tr>'}</table></div></div>`;
 }
}
async function showReport(id){const a=E.assignments.find(x=>x.id===id);if(!a||!teacher())return;
 navigate('ec-submissions');const select=$('ec-report-choice');if(select)select.value=id;
 const body=$('ec-report-detail');if(!body)return;
 let html=`<div class="ec-info">Latihan: ${esc(a.title)} · Tarikh akhir: ${esc(date(a.due_at))}</div><div class="ec-table-wrap"><table class="ec-table"><tr><th>Murid</th><th>Status</th><th>Jawapan / Lampiran</th><th>Penilaian</th></tr>`;
 for(const p of E.roster){const s=E.submissions.find(z=>z.assignment_id===id&&z.student_id===p.id);
 html+=`<tr><td>${esc(p.name)}</td><td><span class="ec-pill ${s?'green':'red'}">${esc(status(a,s))}</span>${s?'<br>'+esc(date(s.submitted_at)):''}</td><td>${s?`<p class="ec-note-text">${esc(s.answer)}</p>${fileButton(s.file_path)}`:'Belum menghantar'}</td><td>${s?`<details class="ec-grade-details"><summary>${s.grade==null?'Beri markah':'Markah: '+esc(s.grade)+'/100 · Edit'}</summary><form class="ec-grade-form" data-id="${s.id}"><label>Markah /100<input class="ec-input" type="number" min="0" max="100" step="0.5" name="grade" value="${s.grade??''}"></label><label>Maklum balas<textarea class="ec-area" name="feedback">${esc(s.feedback)}</textarea></label><label>PDF jawapan yang telah disemak (pilihan, maksimum 10 MB)<input class="ec-input" type="file" name="feedback_pdf" accept=".pdf,application/pdf"></label>${s.feedback_file_path?`<p>PDF semakan terdahulu: ${fileButton(s.feedback_file_path)}</p>`:''}<button class="ec-btn" type="submit">Simpan Penilaian</button></form></details>`:'—'}</td></tr>`;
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
function editNote(id){let n=E.notes.find(x=>x.id===id);if(!n)return;E.editingNote=id;navigate('ec-notes');let f=$('ec-note-form');f.closest('details').open=true;f.elements.note_title.value=n.title;f.elements.note_content.value=n.content;f.elements.note_url.value=n.resource_url||'';$('ec-note-form-title').textContent='✏️ Edit Nota';f.scrollIntoView({behavior:'smooth',block:'center'});}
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
 }else if(form.id==='ec-chapter-banner-form'){
 if(!teacher()||!E.chapterId)throw Error('Sila pilih bab.');
 const input=$('ec-banner-file'),file=input?.files?.[0];if(!file)throw Error('Pilih gambar dahulu.');
 if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Hanya JPG, PNG atau WebP dibenarkan.');
 const path=await fileUpload('ec-banner-file','notes');const existing=bannerNote();
 const row={chapter_id:E.chapterId,title:BANNER_TITLE,content:'',file_path:path,published:true};if(existing)row.id=existing.id;
 await upsert('ec_notes',row);await refresh();msg('Gambar bab berjaya dikemas kini.');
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
 if(id==='museum'){original('ec-notes');return;}
 if(E.ready && id==='explore' && !isPrasejarahChapter()){
   original('ec-notes');msg('Krono Quest hanya tersedia untuk Sejarah — Zaman Prasejarah. Pilih bab tersebut dahulu.');return;
 }
 original(id);if(id==='teacher'&&teacher()){renderDash();}if(id==='student'&&!teacher()){renderDash();}
};}
window.addEventListener('load',()=>{onNavigate();init();
 window.addEventListener('focus',()=>{if(E.ready&&!teacher())refreshClassWide().then(renderDash).catch(console.warn)});
 setInterval(()=>{if(E.ready&&!teacher()&&document.visibilityState==='visible')refreshClassWide().then(renderDash).catch(console.warn)},60000);
});
document.addEventListener('click',e=>{const button=e.target.closest('[data-ec-action]');if(button)action(button)});
document.addEventListener('submit',e=>{const form=e.target;if(form.matches('#ec-subject-form,#ec-chapter-form,#ec-chapter-banner-form,#ec-note-form,#ec-assignment-form,.ec-submit-form,.ec-grade-form')){e.preventDefault();handleSubmit(form)}});
document.addEventListener('change',async e=>{
 try{if(e.target.id==='ec-subject-choice'){E.subjectId=e.target.value;E.chapterId='';await refresh()}
 if(e.target.id==='ec-chapter-choice'){E.chapterId=e.target.value;await refresh()}
 if(e.target.id==='ec-report-choice'&&e.target.value)await showReport(e.target.value);
 }catch(ex){msg(ex.message,true)}
});
})();

/* --- EduClass Kuiz v1 integrated module --- */
/* EduClass Kuiz v1: modular, does not overwrite core LMS or teacher profiles.
   Native quizzes are scored by Supabase RPC. External quiz URLs are link-only unless integrated by their provider. */
(()=>{'use strict';
const S={db:null,user:null,teacher:false,classId:'',subjects:[],subjectId:'',chapters:[],chapterId:'',quizzes:[],attempts:[],roster:[],allQuizzes:[],allAttempts:[],busy:false,ready:false,selectedQuiz:null,questions:[],krono:null};
const $=id=>document.getElementById(id);
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const name=x=>String(x??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
const htmlSelect=(items,id,txt)=>items.map(x=>`<option value="${esc(x.id)}" ${id===x.id?'selected':''}>${esc(txt(x))}</option>`).join('');
const msg=(s,bad=false)=>{const t=$('eq-message');if(t){t.textContent=s;t.hidden=false;t.style.color=bad?'#d94e57':'#4cad8e';}};
const query=async(tbl,filters=[])=>{let q=S.db.from(tbl).select('*');for(const [k,v] of filters)q=q.eq(k,v);let {data,error}=await q;if(error)throw error;return data||[];};
function isPra(c){const sub=S.subjects.find(s=>s.id===c.subject_id);return /sejarah/.test(name(sub?.name)) && /zaman\s+prasejarah/.test(name(c.title));}
function currentChapter(){return S.chapters.find(c=>c.id===S.chapterId);}
function section(){
 if(!$('nav')||!document.querySelector('.main'))return false;
 if(!$('ec-quizzes')){const n=document.createElement('button');n.type='button';n.className='nav';n.dataset.screen='ec-quizzes';n.textContent='🧠 Kuiz';const before=document.querySelector('#nav [data-screen="ec-assignments"]')||document.querySelector('#nav [data-screen="ec-submissions"]');if(before)before.before(n);else $('nav').append(n);const sec=document.createElement('section');sec.id='ec-quizzes';sec.className='screen';document.querySelector('.main').append(sec);}
 // The original index.html binds navigation only to .nav items present at page load.
 // The Quiz button is created later, so it needs its own navigation binding.
 const quizNav=document.querySelector('#nav [data-screen="ec-quizzes"]');
 if(quizNav&&!quizNav.dataset.eqNavBound){
   quizNav.dataset.eqNavBound='1';
   quizNav.addEventListener('click',()=>{
     if(typeof navigate==='function')navigate('ec-quizzes');
     else{
       document.querySelectorAll('.screen').forEach(n=>n.classList.toggle('active',n.id==='ec-quizzes'));
       document.querySelectorAll('#nav .nav').forEach(n=>n.classList.toggle('active',n===quizNav));
     }
     if(S.ready)render();
   });
 }
 if(!$('eq-message')){let info=document.createElement('div');info.id='eq-message';info.hidden=true;info.className='ec-info';$('ec-quizzes').before(info);}
 for(const [screen,id] of [['student','eq-student'],['teacher','eq-teacher']]){const sec=$(screen);if(sec&&!$(id)){const div=document.createElement('div');div.id=id;div.className='ec-card';sec.insertBefore(div,sec.querySelector('.ec-krono-details')||sec.firstChild);}}
 if(!$('eq-style')){const css=document.createElement('style');css.id='eq-style';css.textContent=`#nav [data-screen="explore"],#ec-krono-student-details,#ec-krono-teacher-details{display:none!important}#ec-quizzes .eq-box{padding:20px;margin:15px 0;border:1px solid #b99d75;border-radius:14px;background:#203449;color:#f9f3e5}#ec-quizzes .eq-box h2{margin:0 0 12px}#ec-quizzes .eq-select,#ec-quizzes .eq-input,#ec-quizzes .eq-area{width:100%;max-width:100%;padding:11px;border:1px solid #ab9b82;border-radius:8px;background:#fdfaf4;color:#182637;box-sizing:border-box}#ec-quizzes .eq-area{min-height:110px}#ec-quizzes .eq-line{display:flex;gap:12px;flex-wrap:wrap;align-items:end}#ec-quizzes .eq-line>label{flex:1;min-width:180px}#ec-quizzes label{display:block;margin:9px 0}#ec-quizzes button{cursor:pointer;margin:6px 8px 6px 0}#ec-quizzes .eq-btn{padding:10px 15px;background:#d8af64;color:#1c2935;border:0;border-radius:8px;font-weight:750}#ec-quizzes .eq-btn.secondary{background:#eff3f8}#ec-quizzes .eq-muted{opacity:.8;font-size:.93em}#ec-quizzes .eq-question{padding:14px;border:1px solid #8b9caa;border-radius:10px;margin:12px 0}#ec-quizzes .eq-option{display:block;padding:8px;margin:5px 0;cursor:pointer}#ec-quizzes .eq-option input{width:auto;margin-right:8px}#ec-quizzes table{width:100%;border-collapse:collapse}#ec-quizzes td,#ec-quizzes th,#eq-teacher td,#eq-teacher th{border-bottom:1px solid #607182;padding:8px;text-align:left}#eq-student,#eq-teacher{margin:15px 0}#ec-quizzes [hidden],#eq-student [hidden],#eq-teacher [hidden]{display:none!important}`;document.head.append(css);}
 return true;
}
function panel(html){$('ec-quizzes').innerHTML=`<div class="ec-shell"><header class="ec-hero"><h1>🧠 Kuiz</h1><p>Pilih subjek dan bab, jawab kuiz dan semak markah sebenar.</p></header>${html}</div>`;}
function selectors(){return `<div class="eq-box"><div class="eq-line"><label>Subjek<select id="eq-subject" class="eq-select">${htmlSelect(S.subjects,S.subjectId,s=>s.name)}</select></label><label>Bab / Topik<select id="eq-chapter" class="eq-select">${htmlSelect(S.chapters,S.chapterId,c=>c.title)}</select></label></div></div>`;}
function parseQuestions(raw){const rows=String(raw||'').split('\n').map(r=>r.trim()).filter(Boolean);if(rows.length<1||rows.length>100)throw Error('Masukkan 1 hingga 100 soalan.');return rows.map((row,i)=>{const bits=row.split('|').map(x=>x.trim());if(bits.length!==6||!bits.slice(0,5).every(Boolean)||!['A','B','C','D'].includes(bits[5].toUpperCase()))throw Error('Format salah pada baris '+(i+1)+'. Guna: Soalan | A | B | C | D | Jawapan (A/B/C/D)');return {ord:i+1,prompt:bits[0],choices:bits.slice(1,5),correct_index:'ABCD'.indexOf(bits[5].toUpperCase())};});}
function quizList(){const list=S.quizzes.filter(q=>q.chapter_id===S.chapterId && (S.teacher||q.published));const chapter=currentChapter();const pra=chapter&&isPra(chapter);let html='';if(pra){html+=`<div class="eq-box"><h2>Kuiz 1 – Krono</h2><p>20 misi Zaman Prasejarah. Kemajuan disimpan menggunakan modul Krono Quest sedia ada.</p><button class="eq-btn" data-eq="krono">Main Kuiz 1 – Krono</button></div>`;}
 for(const q of list){const a=S.attempts.find(x=>x.quiz_id===q.id);html+=`<div class="eq-box"><h2>${esc(q.title)}</h2><div class="eq-muted">${q.kind==='native'?'Auto-semak dalam COGNIBLOOM':'Pautan kuiz luar'} · ${S.teacher?(q.published?'Diterbitkan':'Draf'):a?'Telah dijawab':'Belum dijawab'}</div>${a?`<p>Keputusan: <b>${a.score}%</b> · Betul ${a.correct}/${a.total} · Salah ${a.wrong}/${a.total}</p>`:''}${q.kind==='native'?`<button class="eq-btn" data-eq="play" data-id="${esc(q.id)}">${S.teacher?'Lihat kuiz':'Jawab kuiz'}</button>`:`<button class="eq-btn" data-eq="external" data-id="${esc(q.id)}">Buka pautan kuiz</button><p class="eq-muted">Markah daripada laman luar memerlukan integrasi penyedia kuiz; pautan semata-mata tidak menghantar keputusan.</p>`}${S.teacher?`<button class="eq-btn secondary" data-eq="publish" data-id="${esc(q.id)}" data-flag="${q.published?'0':'1'}">${q.published?'Nyahterbit':'Terbitkan'}</button><button class="eq-btn secondary" data-eq="delete" data-id="${esc(q.id)}">Padam</button>`:''}</div>`;}
 return html||'<div class="eq-box"><p>Tiada kuiz bagi bab ini.</p></div>';
}
function editor(){return `<div class="eq-box"><h2>➕ Tambah Kuiz</h2><form id="eq-create"><label>Nama kuiz<input class="eq-input" name="title" required maxlength="150" placeholder="Contoh: Kuiz 2 – Zaman Air Batu"></label><label>Jenis kuiz<select id="eq-kind" name="kind" class="eq-select"><option value="native">Kuiz auto-semak COGNIBLOOM</option><option value="external">Pautan kuiz luar</option></select></label><div id="eq-native-field"><label>Soalan (satu baris satu soalan, pisahkan dengan simbol |)<textarea class="eq-area" name="questions" placeholder="Apakah zaman paling awal? | Paleolitik | Neolitik | Logam | Mesolitik | A"></textarea></label><p class="eq-muted">Format: Soalan | Pilihan A | Pilihan B | Pilihan C | Pilihan D | Jawapan betul (A/B/C/D). Guru boleh tampal banyak baris serentak.</p></div><div id="eq-external-field" hidden><label>Pautan kuiz<input class="eq-input" name="url" type="url" placeholder="https://..."></label><p class="eq-muted">Pautan luar boleh dibuka, tetapi markah auto hanya jika penyedia diintegrasikan. Untuk auto-semak terus, pilih Kuiz COGNIBLOOM.</p></div><button class="eq-btn" type="submit">Simpan Kuiz</button></form></div>`;}
function render(){if(!S.ready||!$('ec-quizzes'))return;const c=currentChapter();let html=selectors();if(!c)html+='<div class="eq-box">Pilih subjek dan bab dahulu.</div>';else html+=quizList()+(S.teacher?editor():'');panel(html);renderDashboard();}
function kronoSummary(rec){const vals=Object.values(rec||{});let completed=vals.filter(x=>x?.done).length;let mistake=vals.reduce((n,r)=>{const attempts=Array.isArray(r?.attempts)?r.attempts:null;return n+(attempts?attempts.filter(a=>a.correct===false).length:Math.max(0,Number(r?.tries||0)-(r?.done?1:0)));},0);let xp=vals.reduce((n,r)=>n+Number(r?.xp||0),0);return {completed,wrongQuestionCount:mistake,xp};}
async function loadDashboard(){if(!S.ready||!S.classId)return;try{const allChapters=await query('ec_chapters');const validSubjects=new Set(S.subjects.map(s=>s.id));const chapters=allChapters.filter(c=>validSubjects.has(c.subject_id));const chapterIds=new Set(chapters.map(c=>c.id));S.allQuizzes=(await query('ec_quizzes')).filter(q=>chapterIds.has(q.chapter_id)&&q.published);S.allAttempts=await query('ec_quiz_attempts');if(S.teacher){const {data,error}=await S.db.rpc('ec_class_roster',{p_class_id:S.classId});if(error)throw error;S.roster=Array.isArray(data)?data:[];}
 // Krono is loaded separately: not treated as a score in unrelated chapters.
 const prs=chapters.filter(c=>isPra(c));S.krono=null;
 if(prs.length){if(S.teacher){const {data,error}=await S.db.rpc('educlass_teacher_krono_report',{p_class_id:S.classId});if(!error)S.krono=Array.isArray(data)?data:[];}else{const {data,error}=await S.db.from('educlass_krono_state').select('records').eq('user_id',S.user.id).maybeSingle();if(!error)S.krono=data?.records||{};}}
 renderDashboard();}catch(e){console.warn('EduClass Kuiz dashboard:',e);msg('Laporan kuiz: '+e.message,true);}}
function renderDashboard(){if(!S.ready)return;const dest=$(S.teacher?'eq-teacher':'eq-student');if(!dest)return;let html='<h2>🧠 Keputusan Kuiz</h2>';
 if(S.teacher){const cMap=new Map(S.chapters.map(c=>[c.id,c]));html+=`<details><summary style="cursor:pointer;font-weight:700">Lihat markah murid mengikut kuiz (${S.allQuizzes.length} kuiz)</summary><div style="overflow:auto"><table><thead><tr><th>Kuiz</th><th>Murid</th><th>Markah</th><th>Betul</th><th>Salah</th></tr></thead><tbody>`;
 for(const q of S.allQuizzes){for(const p of S.roster){const a=S.allAttempts.find(x=>x.quiz_id===q.id&&x.student_id===p.id);html+=`<tr><td>${esc(q.title)} · ${esc(cMap.get(q.chapter_id)?.title||'Bab')}</td><td>${esc(p.name||'Murid')}</td><td>${a?esc(a.score)+'%':'Belum jawab'}</td><td>${a?esc(a.correct):'—'}</td><td>${a?esc(a.wrong):'—'}</td></tr>`;}}
 if(Array.isArray(S.krono)){for(const p of S.krono){const r=kronoSummary(p.records);html+=`<tr><td>Kuiz 1 – Krono · Zaman Prasejarah</td><td>${esc(p.name||'Murid')}</td><td>${r.completed}/20 selesai · ${r.xp} XP</td><td>${r.completed} selesai</td><td>${r.wrongQuestionCount} cubaan salah direkod</td></tr>`;}}
 html+='</tbody></table></div><p style="font-size:.85em;opacity:.8">Krono memaparkan jumlah cubaan salah yang direkodkan; cubaan semula tidak dianggap sebagai soalan berbeza.</p></details>';
 }else{const mine=S.allAttempts.filter(a=>a.student_id===S.user.id);html+=`<details><summary style="cursor:pointer;font-weight:700">Lihat markah setiap kuiz (${mine.length} telah dijawab)</summary><div style="overflow:auto"><table><thead><tr><th>Kuiz</th><th>Markah</th><th>Betul</th><th>Salah</th></tr></thead><tbody>`;for(const q of S.allQuizzes){const a=mine.find(x=>x.quiz_id===q.id);html+=`<tr><td>${esc(q.title)}</td><td>${a?esc(a.score)+'%':'Belum jawab'}</td><td>${a?esc(a.correct):'—'}</td><td>${a?esc(a.wrong):'—'}</td></tr>`;}if(S.krono){const r=kronoSummary(S.krono);html+=`<tr><td>Kuiz 1 – Krono (Zaman Prasejarah)</td><td>${r.completed}/20 selesai · ${r.xp} XP</td><td>${r.completed} selesai</td><td>${r.wrongQuestionCount} cubaan salah direkod</td></tr>`;}html+='</tbody></table></div><p style="font-size:.85em;opacity:.8">Krono menunjukkan misi siap dan misi yang pernah salah; bukan peratus MCQ.</p></details>';}
 dest.innerHTML=html;}
async function loadClass(){if(!S.db||!S.user)return;const id=$('ec-class-choice')?.value||S.classId;if(!id)return;S.classId=id;const subjects=await query('ec_subjects',[['class_id',id]]);S.subjects=subjects.filter(s=>S.teacher||!s.archived);if(!S.subjects.some(s=>s.id===S.subjectId))S.subjectId=S.subjects[0]?.id||'';await loadSubject();await loadDashboard();}
async function loadSubject(){S.chapters=S.subjectId?await query('ec_chapters',[['subject_id',S.subjectId]]):[];S.chapters=S.chapters.filter(c=>S.teacher||!c.archived).sort((a,b)=>(a.ordering||0)-(b.ordering||0));if(!S.chapters.some(c=>c.id===S.chapterId))S.chapterId=S.chapters[0]?.id||'';await loadChapter();}
async function loadChapter(){S.quizzes=S.chapterId?await query('ec_quizzes',[['chapter_id',S.chapterId]]):[];S.attempts=await query('ec_quiz_attempts');render();}
async function initialise(){if(S.busy||S.ready)return;const sb=typeof ecSB!=='undefined'?ecSB:null;if(!sb||!$('ec-class-choice'))return;S.busy=true;try{S.db=sb;const {data:{user},error}=await sb.auth.getUser();if(error||!user){S.busy=false;return;}S.user=user;const {data:profile,error:pErr}=await sb.from('profiles').select('role').eq('id',user.id).single();if(pErr)throw pErr;S.teacher=['teacher','admin'].includes(profile.role);if(!section()){S.busy=false;return;}S.ready=true;await loadClass();}catch(e){msg('Modul Kuiz: '+e.message,true);console.error(e);}finally{S.busy=false;}}
async function runKrono(){const chapter=currentChapter();if(!chapter||!isPra(chapter))return;const notes=$('ec-notes');const sub=notes?.querySelector('#ec-subject-choice');if(sub){sub.value=S.subjectId;sub.dispatchEvent(new Event('change',{bubbles:true}));await new Promise(r=>setTimeout(r,250));}const c=document.querySelector('#ec-notes #ec-chapter-choice');if(c){c.value=S.chapterId;c.dispatchEvent(new Event('change',{bubbles:true}));await new Promise(r=>setTimeout(r,350));}if(typeof navigate==='function')navigate('explore');}
async function play(id){const q=S.quizzes.find(x=>x.id===id);if(!q||q.kind!=='native')return;if(S.teacher){const own=await query('ec_quiz_questions',[['quiz_id',id]]);msg(`${q.title}: ${own.length} soalan. Jawapan betul hanya boleh dibaca oleh guru.`);return;}const {data,error}=await S.db.rpc('ec_quiz_public_questions',{p_quiz:id});if(error)throw error;S.selectedQuiz=id;S.questions=data||[];if(!S.questions.length)throw Error('Kuiz belum mempunyai soalan.');let content=`<form id="eq-answer"><h2>${esc(q.title)}</h2>`;for(let i=0;i<S.questions.length;i++){const x=S.questions[i];content+=`<fieldset class="eq-question"><legend><b>${i+1}. ${esc(x.prompt)}</b></legend>${(x.choices||[]).map((t,j)=>`<label class="eq-option"><input type="radio" name="${esc(x.id)}" value="${j}" required> ${'ABCD'[j]}. ${esc(t)}</label>`).join('')}</fieldset>`;}content+='<button type="submit" class="eq-btn">Hantar & Semak Markah</button> <button type="button" class="eq-btn secondary" data-eq="back">Kembali</button></form>';$('ec-quizzes').innerHTML=`<div class="ec-shell"><header class="ec-hero"><h1>Kuiz COGNIBLOOM</h1></header><div class="eq-box">${content}</div></div>`;}
async function act(el){const a=el.dataset.eq,id=el.dataset.id;try{el.disabled=true;if(a==='krono')await runKrono();if(a==='back')render();if(a==='play')await play(id);if(a==='external'){const q=S.quizzes.find(x=>x.id===id);if(q?.url){const u=new URL(q.url);if(!['http:','https:'].includes(u.protocol))throw Error('Pautan tidak selamat.');window.open(u.href,'_blank','noopener,noreferrer');}}if(a==='publish'&&S.teacher){const {error}=await S.db.from('ec_quizzes').update({published:el.dataset.flag==='1'}).eq('id',id);if(error)throw error;await loadChapter();msg('Status kuiz dikemas kini.');}if(a==='delete'&&S.teacher&&confirm('Padam kuiz dan semua keputusan murid bagi kuiz ini?')){const {error}=await S.db.from('ec_quizzes').delete().eq('id',id);if(error)throw error;await loadChapter();await loadDashboard();msg('Kuiz dipadam.');}}catch(e){msg('Kuiz: '+e.message,true);}finally{el.disabled=false;}}
async function submit(f){const btn=f.querySelector('[type=submit]');if(btn)btn.disabled=true;try{if(f.id==='eq-create'){if(!S.teacher||!S.chapterId)throw Error('Pilih bab dahulu.');const title=f.elements.title.value.trim(),kind=f.elements.kind.value;const url=kind==='external'?f.elements.url.value.trim():null;const questions=kind==='native'?parseQuestions(f.elements.questions.value):[];if(kind==='external'){const u=new URL(url);if(!['https:','http:'].includes(u.protocol))throw Error('Pautan mesti HTTPS/HTTP.');}const {data,error}=await S.db.from('ec_quizzes').insert({chapter_id:S.chapterId,title,kind,url,published:false}).select('id').single();if(error)throw error;let quizId=data.id;try{if(questions.length){const {error:e2}=await S.db.from('ec_quiz_questions').insert(questions.map(q=>({quiz_id:quizId,...q})));if(e2)throw e2;}}catch(e){await S.db.from('ec_quizzes').delete().eq('id',quizId);throw e;}await loadChapter();msg('Kuiz disimpan sebagai draf. Klik Terbitkan untuk murid.');}
 else if(f.id==='eq-answer'){const answers={};for(const q of S.questions){const chosen=f.querySelector(`input[name="${q.id}"]:checked`);if(!chosen)throw Error('Jawab semua soalan.');answers[q.id]=chosen.value;}const {data,error}=await S.db.rpc('ec_quiz_submit',{p_quiz:S.selectedQuiz,p_answers:answers});if(error)throw error;await loadChapter();await loadDashboard();msg(`✅ Markah direkod: ${data.score}% · Betul ${data.correct} · Salah ${data.wrong}`);if(typeof navigate==='function')navigate('ec-quizzes');}}
 catch(e){msg('Gagal menghantar: '+e.message,true);}finally{if(btn)btn.disabled=false;}}
// Bind only our new controls. Existing teacher profiles, notes and submissions remain untouched.
document.addEventListener('click',e=>{const target=e.target.closest('[data-eq]');if(target)act(target);});
document.addEventListener('submit',e=>{if(e.target.matches('#eq-create,#eq-answer')){e.preventDefault();submit(e.target);}});
document.addEventListener('change',async e=>{try{if(e.target.id==='eq-subject'){S.subjectId=e.target.value;S.chapterId='';await loadSubject();}else if(e.target.id==='eq-chapter'){S.chapterId=e.target.value;await loadChapter();}else if(e.target.id==='eq-kind'){const native=e.target.value==='native';$('eq-native-field').hidden=!native;$('eq-external-field').hidden=native;}else if(e.target.id==='ec-class-choice'&&S.ready){S.subjectId='';S.chapterId='';await loadClass();}}catch(err){msg(err.message,true);}});
window.addEventListener('load',()=>{let counter=0;const timer=setInterval(()=>{if(S.ready){clearInterval(timer);return;}initialise();if(++counter>35)clearInterval(timer);},350);});
document.addEventListener('click',e=>{if(S.ready&&e.target.closest('[data-screen="teacher"],[data-screen="student"]'))loadDashboard().catch(console.warn);});
window.addEventListener('focus',()=>{if(S.ready)loadDashboard().catch(console.warn);});
})();

