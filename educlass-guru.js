/* EduClass - biodata empat guru; disimpan mengikut kelas dalam Supabase.
   Memerlukan ecSB, #home dan #ec-class-choice daripada EduClass sedia ada. */
(()=>{'use strict';
const defaults=[
 'MUHAMMAD DANIEL ASYRAF BIN TUAH',
 'MAIZATUL EZRIN BINTI SELAMAT',
 'HUSNA INSYIRAH QHALISA BINTI MD SUBRI',
 'AISYAH ADLINA BINTI MOHAMMAD'
];
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon='<svg viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><circle cx="32" cy="23" r="11"/><path d="M12 57c0-13 8-21 20-21s20 8 20 21"/><circle cx="32" cy="32" r="29" stroke-dasharray="2 5"/></svg>';
let sb=null, user=null, isTeacher=false, classId='', rows=[], loadedClass='', initialized=false, initializing=false, busy=false;
function status(s,bad=false){const n=$('ecShowcaseStatus');if(n){n.textContent=s;n.style.color=bad?'#9b3030':'#325d48';}}
function section(){
 let root=$('ecTeamIntro');if(root)return root;
 const home=$('home');if(!home)return null;
 root=document.createElement('section');root.id='ecTeamIntro';root.className='ec-team-intro';
 root.innerHTML=`<div class="ec-team-eyebrow">Kenali tenaga pengajar</div><h2>Hello, meet <em>your teachers.</em></h2>
 <p class="ec-team-lede">Empat pendidik di sebalik COGNIBLOOM. Kenali pasukan yang menyediakan pengalaman pembelajaran anda.</p>
 <div class="ec-teachers-grid" id="ecTeacherCards"></div><div class="ec-team-quote"><p>“Setiap murid mempunyai ruang untuk meneroka, mencuba dan berkembang.”</p><div class="ec-note">Kenali inspirasi dan pendekatan pengajaran pasukan kami.</div></div>
 <div class="ec-teacher-editor" id="ecShowcaseEditor" hidden>
 <h3>Kemaskini profil guru kelas</h3><p>Maklumat ini dipaparkan kepada murid kelas berkenaan. Gunakan foto yang telah mendapat persetujuan pemiliknya.</p>
 <form id="ecShowcaseForm">
 <label for="ecShowcaseSlot">Pilih guru (1–4)</label><select id="ecShowcaseSlot" required>${defaults.map((n,i)=>`<option value="${i+1}">Guru ${i+1} — ${esc(n)}</option>`).join('')}</select>
 <label for="ecShowcaseName">Nama penuh guru</label><input id="ecShowcaseName" required maxlength="150">
 <label for="ecShowcaseTagline">Peranan atau tagline ringkas</label><input id="ecShowcaseTagline" maxlength="180" placeholder="Contoh: Guru Sejarah | Pembelajaran kreatif">
 <label for="ecShowcaseAbout">Cerita ringkas / About Me</label><textarea id="ecShowcaseAbout" maxlength="2500" placeholder="Ceritakan tentang minat, pengalaman atau perjalanan menjadi pendidik..."></textarea>
 <label for="ecShowcasePhilosophy">Falsafah atau mesej kepada murid</label><textarea id="ecShowcasePhilosophy" maxlength="1200" placeholder="Contoh: Saya percaya setiap murid mampu berkembang..."></textarea>
 <label for="ecShowcasePhoto">Gambar guru (JPG, PNG atau WebP; maksimum 3MB)</label><input id="ecShowcasePhoto" type="file" accept="image/jpeg,image/png,image/webp"><p style="font-size:12px">Kosongkan pilihan fail untuk mengekalkan gambar sedia ada.</p>
 <button type="submit" id="ecShowcaseSave">Simpan Profil</button><div class="ec-edit-status" id="ecShowcaseStatus" role="status" aria-live="polite"></div>
 </form></div><div class="ec-team-next"><span>COGNIBLOOM · TENAGA PENGAJAR</span><span>4 GURU / PENYEDIA</span></div>`;
 const cover=$('ec-home');if(cover)cover.insertAdjacentElement('afterend',root);else home.prepend(root);
 $('ecShowcaseSlot').addEventListener('change',fillForm);
 $('ecShowcaseForm').addEventListener('submit',save);
 return root;
}
function current(){return rows.find(r=>Number(r.slot)===Number($('ecShowcaseSlot')?.value));}
function fillForm(){let idx=Number($('ecShowcaseSlot').value)-1,r=current();$('ecShowcaseName').value=r?.display_name||defaults[idx];$('ecShowcaseTagline').value=r?.tagline||'';$('ecShowcaseAbout').value=r?.about||'';$('ecShowcasePhilosophy').value=r?.philosophy||'';$('ecShowcasePhoto').value='';status('');}
function render(){
 const cards=$('ecTeacherCards');if(!cards)return;
 cards.innerHTML=defaults.map((n,i)=>{let r=rows.find(x=>Number(x.slot)===i+1),name=r?.display_name||n;
 let src=r?.photo_path?sb.storage.from('educlass-teacher-photos').getPublicUrl(r.photo_path).data.publicUrl:null;
 const photo=src?`<img loading="lazy" src="${esc(src)}" alt="Foto ${esc(name)}">`:`<div class="ec-photo-icon">${icon}<small>Foto belum dimuat naik</small></div>`;
 return `<article class="ec-teacher-card" style="--rot:${[-2,2,-1.5,1.5][i]}deg"><div class="ec-photo">${photo}</div>
 <h3>${esc(name)}</h3><p class="ec-card-label">Guru / Penyedia ${String(i+1).padStart(2,'0')}</p>
 ${r?.tagline?`<p class="ec-tagline">${esc(r.tagline)}</p>`:''}${r?.about?`<p class="ec-about">${esc(r.about)}</p>`:''}
 ${r?.philosophy?`<p class="ec-about"><em>“${esc(r.philosophy)}”</em></p>`:''}</article>`;
 }).join('');
 $('ecShowcaseEditor').hidden=!isTeacher||!classId;
 if(isTeacher)fillForm();
}
async function load(){
 if(busy||!sb)return;
 const selected=$('ec-class-choice')?.value||'';
 if(!selected)return;
 if(selected===loadedClass)return;
 busy=true;
 try{
  const {data,error}=await sb.from('ec_teacher_showcase').select('*').eq('class_id',selected).order('slot');
  if(error)throw error;classId=selected;rows=data||[];loadedClass=selected;render();status('');
 }catch(e){classId=selected;loadedClass='';render();status('Profil guru: '+e.message,true);console.error(e);}
 finally{busy=false;}
}
async function save(e){e.preventDefault();if(!isTeacher||!classId)return;
 const btn=$('ecShowcaseSave');btn.disabled=true;status('Menyimpan profil...');
 let newPath=null;
 try{
  const slot=Number($('ecShowcaseSlot').value),photo=$('ecShowcasePhoto').files[0];
  const existing=rows.find(r=>Number(r.slot)===slot);
  let path=existing?.photo_path||null;
  if(photo){
   if(!['image/jpeg','image/png','image/webp'].includes(photo.type))throw new Error('Hanya JPG, PNG atau WebP dibenarkan.');
   if(photo.size>3*1024*1024)throw new Error('Gambar mesti tidak melebihi 3MB.');
   const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[photo.type];
   newPath=`${classId}/${slot}-${crypto.randomUUID()}.${ext}`;
   const {error}=await sb.storage.from('educlass-teacher-photos').upload(newPath,photo,{contentType:photo.type,upsert:false});
   if(error)throw error;path=newPath;
  }
  const record={class_id:classId,slot,display_name:$('ecShowcaseName').value.trim(),tagline:$('ecShowcaseTagline').value.trim(),about:$('ecShowcaseAbout').value.trim(),philosophy:$('ecShowcasePhilosophy').value.trim(),photo_path:path,updated_at:new Date().toISOString()};
  if(record.display_name.length<2)throw new Error('Masukkan nama guru yang sah.');
  const {error}=await sb.from('ec_teacher_showcase').upsert(record,{onConflict:'class_id,slot'});if(error)throw error;
  loadedClass='';await load();status('Profil guru berjaya disimpan dan dikemas kini pada Dashboard utama.');
 }catch(err){status('Gagal menyimpan: '+err.message,true);console.error(err);}
 finally{btn.disabled=false;}
}
async function init(){
 // Papar 4 kad default tanpa menunggu autentikasi, RLS atau pilihan kelas.
 section();
 if(!initialized)render();
 if(initialized||initializing)return;
 // index.html memulakan ecSB pada window.load; skrip defer boleh berjalan lebih awal.
 const candidate=typeof ecSB!=='undefined'?ecSB:null;
 if(!candidate)return;
 sb=candidate; initializing=true;
 try{
  const {data:{user:u},error}=await sb.auth.getUser();if(error)throw error;user=u;
  if(u){
   const {data:p,error:pe}=await sb.from('profiles').select('role').eq('id',u.id).maybeSingle();
   if(pe)throw pe;
   isTeacher=p?.role==='teacher'||p?.role==='admin';
  }
  // Kemas kini UI peranan walaupun pilihan kelas masih belum tersedia.
  render();
  initialized=true;
  // LMS mencipta #ec-class-choice dalam async init: jangan andaikan ia sudah wujud.
  await load();
 }catch(e){status('Tidak dapat memuat profil: '+e.message,true);console.error('COGNIBLOOM profil guru:',e);initialized=false;}
 finally{initializing=false;}
}
function watchClass(){
 const picker=$('ec-class-choice');
 if(!picker)return;
 if(!picker.dataset.ecTeacherWatcher){
  picker.addEventListener('change',()=>{loadedClass='';rows=[];classId='';render();load();});
  picker.dataset.ecTeacherWatcher='1';
 }
 const selected=picker.value||'';
 if(selected&&selected!==loadedClass&&!busy)load();
 if(!selected&&classId){classId='';loadedClass='';rows=[];render();}
}
// Kekalkan komponen baharu pada Dashboard utama selepas LMS menandakan kandungan lama.
// Observer hanya bertindak apabila perlu, supaya tidak mempengaruhi menu/latihan.
function keepOnHome(){
 const home=$('home');
 const root=$('ecTeamIntro');
 if(!home||!root)return;
 const cover=$('ec-home');
 if(root.parentElement!==home){
  if(cover&&cover.parentElement===home)cover.insertAdjacentElement('afterend',root);
  else home.appendChild(root);
 }
 if(root.classList.contains('ec-legacy-home'))root.classList.remove('ec-legacy-home');
 if(root.style.getPropertyValue('display')!=='block'||root.style.getPropertyPriority('display')!=='important'){
  root.style.setProperty('display','block','important');
 }
 if(root.hidden)root.hidden=false;
}
function boot(){
 section();
 render(); // Empat kad guru sentiasa kelihatan walaupun data belum siap.
 init();
 keepOnHome();
 const home=$('home');
 if(!home)return;
 const observer=new MutationObserver(()=>keepOnHome());
 observer.observe(home,{childList:true,attributes:true,subtree:false,attributeFilter:['class','style','hidden']});
 const root=$('ecTeamIntro');
 if(root)observer.observe(root,{attributes:true,attributeFilter:['class','style','hidden']});
 // Modul LMS boleh selesai dimuatkan selepas profil: semak sekali ketika window load.
 window.addEventListener('load',()=>{keepOnHome();init();watchClass();},{once:true});
 // Pemerhatian ringan semasa modul LMS dan auth melengkapkan init asinkron.
 const timer=setInterval(()=>{init();watchClass();keepOnHome();if(initialized&&loadedClass)clearInterval(timer);},500);
 setTimeout(()=>clearInterval(timer),90000);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();
