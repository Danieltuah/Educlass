/* Profil kumpulan penyedia, untuk semakan prototaip oleh pensyarah.
   Tiada foto atau biografi direka. Ruang foto dan cerita boleh diisi kemudian. */
(function () {
  'use strict';
  const members = [
    'MUHAMMAD DANIEL ASYRAF BIN TUAH',
    'MAIZATUL EZRIN BINTI SELAMAT',
    'HUSNA INSYIRAH QHALISA BINTI MD SUBRI',
    'AISYAH ADLINA BINTI MOHAMMAD'
  ];
  const photoIcon = '<svg viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><circle cx="32" cy="23" r="11"/><path d="M12 57c0-13 8-21 20-21s20 8 20 21"/><circle cx="32" cy="32" r="29" stroke-dasharray="2 5"/></svg>';
  const esc = str => String(str).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  function init() {
    const target = document.getElementById('student');
    if (!target || document.getElementById('ecTeamIntro')) return;
    const section = document.createElement('section');
    section.id = 'ecTeamIntro';
    section.className = 'ec-team-intro';
    section.setAttribute('aria-labelledby', 'ecTeamTitle');
    section.innerHTML = `
      <div class="ec-team-eyebrow">Kenali tenaga pengajar</div>
      <h2 id="ecTeamTitle">Hello, meet <em>your teachers.</em></h2>
      <p class="ec-team-lede">Di sebalik EduClass, terdapat empat bakal pendidik yang bersama-sama membangunkan pengalaman pembelajaran ini. Kenali ahli kumpulan yang menyediakan platform, bahan pembelajaran dan aktiviti untuk anda.</p>
      <div class="ec-teachers-grid">${members.map((name,i)=>`
        <article class="ec-teacher-card" style="--rot:${[-2,2,-1.5,1.5][i]}deg">
          <div class="ec-photo" aria-label="Ruang foto ${esc(name)}"><div class="ec-photo-icon">${photoIcon}<small>Foto guru</small></div></div>
          <h3>${esc(name)}</h3><p class="ec-card-label">Penyedia EduClass ${String(i+1).padStart(2,'0')}</p>
        </article>`).join('')}</div>
      <div class="ec-team-quote">
        <p>“Setiap murid mempunyai ruang untuk meneroka, mencuba dan berkembang.”</p>
        <div class="ec-note">Ruang pengenalan diri, falsafah pengajaran dan cerita ringkas setiap guru akan dilengkapkan selepas semakan prototaip. Gambar serta kelayakan sebenar belum dimasukkan.</div>
      </div>
      <div class="ec-team-next"><span>EDUCLASS · PASUKAN PENYEDIA</span><span>4 ORANG GURU / PENYEDIA</span></div>
    `;
    const first = target.querySelector('.kq-hero');
    if(first) first.insertAdjacentElement('afterend', section);
    else target.prepend(section);
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
