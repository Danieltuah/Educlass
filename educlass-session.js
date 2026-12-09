/* COGNIBLOOM | Log Keluar + Auto Log Out selepas 60 minit tidak aktif.
   Perlindungan antaramuka frontend: bukan pengganti kepada polisi RLS backend. */
(function () {
  'use strict';
  const IDLE_MS = 60 * 60 * 1000;
  const WARN_MS = 2 * 60 * 1000;
  const STORE_KEY = 'educlass:idle:lastActivity:v1';
  const LOGIN = 'login.html';
  const STARTED_AT = Date.now();
  let client = null;
  let signedIn = false;
  let busy = false;
  let lastActivity = STARTED_AT;
  let lastWrite = 0;
  let warningShown = false;
  let elements = null;

  const styles = `
  #ec-session-logout{position:fixed;z-index:9000;bottom:18px;left:18px;border:1px solid #d5a95f;border-radius:12px;background:#182d40;color:#ffe5b5;padding:11px 17px;font:600 14px system-ui;box-shadow:0 7px 20px #0005;cursor:pointer}
  #ec-session-logout:hover{background:#28445b}
  #ec-session-shade{position:fixed;z-index:2147483600;inset:0;display:none;align-items:center;justify-content:center;background:#040c16d9;padding:20px;color:#f8eedc;font-family:system-ui,sans-serif}
  #ec-session-shade.open{display:flex}
  #ec-session-panel{width:min(100%,440px);background:#172a3c;border:1px solid #d6ad65;border-radius:20px;padding:27px;box-shadow:0 20px 70px #0009}
  #ec-session-panel h2{font-size:23px;margin:0 0 12px;color:#f8d397}
  #ec-session-panel p{line-height:1.65;font-size:15px}
  #ec-session-panel strong{color:#fff}
  #ec-session-actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:24px}
  #ec-session-actions button{flex:1;min-width:140px;border-radius:10px;padding:13px;font-size:14px;font-weight:700;cursor:pointer}
  #ec-session-continue{border:0;background:#d6ad65;color:#182838}
  #ec-session-exit{border:1px solid #d6ad65;background:transparent;color:#f9ddaa}
  `;

  function createUI() {
    if (elements) return;
    const style = document.createElement('style');style.textContent=styles;document.head.append(style);
    const logout = document.createElement('button');logout.id='ec-session-logout';logout.type='button';logout.textContent='⎋ Log Keluar';
    logout.addEventListener('click',()=>signOut('manual'));document.body.append(logout);
    const shade = document.createElement('div');shade.id='ec-session-shade';shade.setAttribute('role','dialog');shade.setAttribute('aria-modal','true');shade.setAttribute('aria-labelledby','ec-session-title');
    shade.innerHTML='<div id="ec-session-panel"><h2 id="ec-session-title">⏳ Sesi hampir tamat</h2><p>Tiada aktiviti dikesan hampir <strong>60 minit</strong>. Sesi anda akan dilog keluar secara automatik dalam <strong id="ec-session-countdown">2:00</strong>.</p><p>Jika anda sedang menulis jawapan, pastikan jawapan disimpan atau dihantar sebelum sesi tamat.</p><div id="ec-session-actions"><button type="button" id="ec-session-continue">Teruskan Sesi</button><button type="button" id="ec-session-exit">Log Keluar</button></div></div>';
    document.body.append(shade);
    shade.querySelector('#ec-session-continue').addEventListener('click',()=>{recordActivity(true);closeWarning();});
    shade.querySelector('#ec-session-exit').addEventListener('click',()=>signOut('manual'));
    elements={logout,shade,count:shade.querySelector('#ec-session-countdown')};
  }
  function persistedTime(){try{return Number(localStorage.getItem(STORE_KEY))||0}catch{return 0}}
  function recordActivity(force=false){
    if(!signedIn || busy)return;
    const now=Date.now();lastActivity=now;
    if(force || now-lastWrite>15000){lastWrite=now;try{localStorage.setItem(STORE_KEY,String(now))}catch{}}
    if(warningShown)closeWarning();
  }
  function closeWarning(){warningShown=false;elements?.shade.classList.remove('open')}
  function openWarning(){if(warningShown)return;warningShown=true;elements?.shade.classList.add('open');elements?.shade.querySelector('#ec-session-continue')?.focus()}
  function queryIdle(){return Date.now()-Math.max(lastActivity,persistedTime())}
  async function signOut(reason){
    if(busy)return;busy=true;closeWarning();
    try {if(client)await client.auth.signOut({scope:'local'});} catch(e){console.warn('EduClass signOut:',e)}
    try{localStorage.removeItem(STORE_KEY)}catch{}
    const destination=reason==='idle'?LOGIN+'?session=expired':LOGIN+'?session=logout';
    location.replace(destination);
  }
  function tick(){
    if(!signedIn||busy)return;
    const idle=queryIdle();
    if(idle>=IDLE_MS){signOut('idle');return}
    if(idle>=IDLE_MS-WARN_MS){openWarning();const remaining=Math.max(0,Math.ceil((IDLE_MS-idle)/1000));elements.count.textContent=`${Math.floor(remaining/60)}:${String(remaining%60).padStart(2,'0')}`;}
    else closeWarning();
  }
  async function init(){
    const cfg=window.EDUCLASS_CONFIG||{};
    // Other protected pages create their own `db`; use matching project key if needed.
    const url=cfg.url||'https://phlrzzmnqzdelqdrkiei.supabase.co';
    const key=cfg.publishableKey||'sb_publishable_Ok2XXcUUCPtpdWp_btmRhw_ddlBjLmi';
    if(!window.supabase?.createClient){console.warn('EduClass session guard: SDK missing');return;}
    client=window.supabase.createClient(url,key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
    const {data:{session},error}=await client.auth.getSession();
    if(error||!session?.user){return}
    signedIn=true;lastActivity=persistedTime()||Date.now();
    createUI();
    // Start fresh only for a session without an activity timestamp.
    if(!persistedTime())recordActivity(true);
    const activityEvents=['pointerdown','keydown','touchstart','scroll','input'];
    for(const evt of activityEvents){document.addEventListener(evt,()=>recordActivity(),{passive:true});}
    window.addEventListener('storage',e=>{if(e.key===STORE_KEY && e.newValue){lastActivity=Math.max(lastActivity,Number(e.newValue)||0);tick();}});
    window.addEventListener('focus',tick);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick()});
    client.auth.onAuthStateChange((event)=>{if(event==='SIGNED_OUT'&&!busy)location.replace(LOGIN)});
    setInterval(tick,1000);tick();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
