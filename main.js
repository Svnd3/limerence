/* ═══════════════════════════════════════════════════════
   LIMERENCE — main.js  v3
   ✅ Real username/password auth (localStorage)
   ✅ Invite link system with unique codes
   ✅ EmailJS notification to admin email
   ✅ Quest Mode / Direct Mode
   ✅ Shareable links (Instagram, WhatsApp, Twitter, SMS)
   ✅ Message + image persistence
   ═══════════════════════════════════════════════════════ */

'use strict';

// ══════════════════════════════════════════════════════════
//  EMAILJS CONFIG
//  1. Go to https://emailjs.com and create a free account
//  2. Create a Service (Gmail), get your Service ID
//  3. Create a Template, get your Template ID
//  4. Get your Public Key from Account > API Keys
//  Fill in the three values below:
// ══════════════════════════════════════════════════════════
const EMAILJS_CONFIG = {
  publicKey:  '-hGav_sUDDFoTmMMx',   // e.g. 'user_XXXXXXXXXXXXXXX'
  serviceId:  'service_dp5iifh',            // e.g. 'service_xxxxxxx'
  templateId: 'template_6cobmgl',           // e.g. 'template_xxxxxxx'
  // This is YOUR email — where crush details get sent
  adminEmail: 'lilwrld.org@gmial.com',
};

// ══════════════════════════════════════════════════════════
//  STORAGE
// ══════════════════════════════════════════════════════════
const DB = {
  get(key, fallback = null) {
    try { const v = localStorage.getItem('lmr_' + key); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem('lmr_' + key, JSON.stringify(value)); } catch(e) {
      if (e.name === 'QuotaExceededError') { DB._pruneImages(); try { localStorage.setItem('lmr_' + key, JSON.stringify(value)); } catch {} }
    }
  },
  del(key) { localStorage.removeItem('lmr_' + key); },
  _pruneImages() {
    Object.keys(localStorage).filter(k => k.startsWith('lmr_msgs_')).forEach(k => {
      try {
        const msgs = JSON.parse(localStorage.getItem(k)) || [];
        msgs.forEach(m => { if (m.image) { m.image = null; m.text = m.text || '🖼️ (photo)'; } });
        localStorage.setItem(k, JSON.stringify(msgs));
      } catch {}
    });
  }
};

// ══════════════════════════════════════════════════════════
//  AUTH HELPERS — real credential storage
// ══════════════════════════════════════════════════════════
const AUTH = {
  // Stores { passwordHash, name, email, avatar, xp, … }
  register(username, password, name, email, avatar) {
    const uname = username.toLowerCase().trim();
    if (DB.get('creds_' + uname)) return { ok: false, msg: 'Username already taken. Choose another.' };
    if (password.length < 6) return { ok: false, msg: 'Password must be at least 6 characters.' };
    if (!/^[a-z0-9_\.]{2,20}$/.test(uname)) return { ok: false, msg: 'Username: 2–20 chars, letters/numbers/_ only.' };
    const hash = AUTH._hash(password);
    DB.set('creds_' + uname, { hash, name, email, avatar, registeredAt: Date.now() });
    const profile = { username: uname, name, email, avatar, xp: 0, completedChallenges: [], bio: '', mood: '', profilePic: null, personalityTags: [] };
    DB.set('profile_' + uname, profile);
    return { ok: true, profile };
  },
  login(username, password) {
    const uname = username.toLowerCase().trim();
    const creds = DB.get('creds_' + uname);
    if (!creds) return { ok: false, msg: 'No account found with that username.' };
    if (creds.hash !== AUTH._hash(password)) return { ok: false, msg: 'Incorrect password. Try again.' };
    const profile = DB.get('profile_' + uname);
    return { ok: true, profile };
  },
  changePassword(username, currentPw, newPw) {
    const uname = username.toLowerCase();
    const creds = DB.get('creds_' + uname);
    if (!creds || creds.hash !== AUTH._hash(currentPw)) return { ok: false, msg: 'Current password is wrong.' };
    if (newPw.length < 6) return { ok: false, msg: 'New password must be at least 6 characters.' };
    creds.hash = AUTH._hash(newPw);
    DB.set('creds_' + uname, creds);
    return { ok: true };
  },
  _hash(s) {
    // Simple deterministic hash (not crypto — good enough for local demo)
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
    return (h >>> 0).toString(36) + s.length.toString(36);
  }
};

// ══════════════════════════════════════════════════════════
//  APP STATE
// ══════════════════════════════════════════════════════════
const STATE = {
  user: null,
  currentChatId: null,
  currentMode: 'quest', // 'quest' | 'direct'
  inviteData: null,     // data decoded from ?invite= URL param
  particles: [],
  activeTab: 'chats',
  activePanel: 'home',
  selectedMode: 'quest', // selected in invite form
};

// ══════════════════════════════════════════════════════════
//  STATIC DATA
// ══════════════════════════════════════════════════════════
const MOCK_USERS = [
  { id:'u1', name:'Selene Ray',   username:'selene',  avatar:'🌙', mood:'🌙 night owl'      },
  { id:'u2', name:'Ash Mercer',   username:'ash',     avatar:'⚡', mood:'⚡ electric today'  },
  { id:'u3', name:'Iris Vane',    username:'iris',    avatar:'🦋', mood:'🦋 transforming'    },
  { id:'u4', name:'Dorian Flynn', username:'dorian',  avatar:'🔮', mood:'🔮 mysterious'      },
  { id:'u5', name:'Nova Clarke',  username:'nova',    avatar:'🌊', mood:'🌊 in my flow'      },
  { id:'u6', name:'River Skye',   username:'river',   avatar:'🌸', mood:'🌸 blooming'        },
  { id:'u7', name:'Zara Wolfe',   username:'zara',    avatar:'🦄', mood:'🦄 chaotic good'    },
];

const SEED_CHATS = [
  { id:'chat1', userId:'u1', progress:65, online:true  },
  { id:'chat2', userId:'u2', progress:30, online:false },
  { id:'chat3', userId:'u4', progress:15, online:true  },
];

const SEED_MESSAGES = {
  chat1:[
    {id:'sm1',from:'crush',text:"You're different. I notice things about you.",time:'9:14 AM',reactions:['💜','😊']},
    {id:'sm2',from:'me',text:"Like what? 👀",time:'9:15 AM',reactions:[]},
    {id:'sm3',from:'crush',text:"The way you laugh. It's like a whole secret.",time:'9:17 AM',reactions:['🌹']},
    {id:'sm4',from:'me',text:"I want to know your secret too.",time:'9:18 AM',reactions:[]},
    {id:'sm5',from:'crush',text:"Complete the challenge and maybe you will 😉",time:'9:20 AM',reactions:['🔮','💫']},
  ],
  chat2:[
    {id:'sm6',from:'crush',text:"Do you believe in fate?",time:'Yesterday',reactions:[]},
    {id:'sm7',from:'me',text:"Only when it's working in my favour 😄",time:'Yesterday',reactions:['😂']},
    {id:'sm8',from:'crush',text:"Then maybe today is your day.",time:'Yesterday',reactions:['✨']},
  ],
  chat3:[{id:'sm9',from:'crush',text:"Do you believe in coincidence?",time:'Mon',reactions:[]}],
};

const CHALLENGES=[
  {id:'c1',icon:'🌹',title:'First Compliment',desc:'Send a heartfelt compliment without revealing your identity.',xp:30,unlock:'Name Initial',difficulty:'easy'},
  {id:'c2',icon:'🎭',title:'Mystery Message',desc:'Describe yourself in exactly 3 emojis only. Nothing else.',xp:45,unlock:'Profile Silhouette',difficulty:'easy'},
  {id:'c3',icon:'💌',title:'Love Letter',desc:'Write a 3-sentence anonymous love letter. Make it poetic.',xp:60,unlock:'First Letter',difficulty:'medium'},
  {id:'c4',icon:'🎯',title:'Truth or Dare',desc:"Answer a dare — share your biggest fear.",xp:75,unlock:'Avatar Preview',difficulty:'medium'},
  {id:'c5',icon:'🌊',title:'Deep Dive',desc:'Have a 20-minute uninterrupted conversation on one topic.',xp:100,unlock:'City Reveal',difficulty:'hard'},
  {id:'c6',icon:'🔮',title:'Soul Reading',desc:'Correctly guess 3 things about your match using only vibes.',xp:120,unlock:'Full Name Reveal',difficulty:'hard'},
  {id:'c7',icon:'👁',title:'The Grand Reveal',desc:'Complete all previous challenges. Full identity unlocks.',xp:200,unlock:'Complete Identity',difficulty:'legendary'},
  {id:'c8',icon:'🎵',title:'Song Dedication',desc:'Send a song that describes how you feel about your match.',xp:50,unlock:'Mood Board',difficulty:'easy'},
  {id:'c9',icon:'🌙',title:'Midnight Confession',desc:"Share something you've never told anyone else before.",xp:90,unlock:'Voice Note Unlock',difficulty:'hard'},
  {id:'c10',icon:'⚡',title:'Rapid Fire',desc:'Answer 10 questions in under 2 minutes. No thinking!',xp:65,unlock:'Hobby Reveal',difficulty:'medium'},
];
const DAILY_CHALLENGES=[
  {text:'Send a compliment that has nothing to do with looks.',reward:'+30 XP · Name Initial Reveal'},
  {text:'Share one thing that made you smile today.',reward:'+25 XP · Emoji Mood Board'},
  {text:"Ask your match their most unpopular opinion.",reward:'+35 XP · Interest Reveal'},
  {text:"Send a GIF that sums up your current vibe.",reward:'+20 XP · Profile Colour'},
  {text:"Tell your match what song you're playing on repeat.",reward:'+30 XP · Music Taste'},
];
const VIBES=[
  {emoji:'🌹',text:'Tell them something you notice about them, anonymously.',tag:'#OpenHeart'},
  {emoji:'🦋',text:"What's a memory you want to recreate with someone special?",tag:'#Nostalgia'},
  {emoji:'⚡',text:"Name the energy you're putting into this connection.",tag:'#Intentions'},
  {emoji:'🌊',text:'If feelings were a season, what season would you be right now?',tag:'#Metaphors'},
  {emoji:'🔮',text:'Describe your crush without using any adjectives.',tag:'#CreativeWriting'},
];
const TRENDING=['#SecretAdmirer','#LateNightFeels','#AnonymousLove','#SoulConnection','#Limerence','#CrushSeason','#HeartWhispers','#MysteryMatch'];
const ACHIEVEMENTS=[
  {icon:'🌱',name:'First Spark',unlocked:true},{icon:'💌',name:'Love Letter',unlocked:false},
  {icon:'🔥',name:'7-Day Streak',unlocked:false},{icon:'🏆',name:'Challenge Master',unlocked:false},
  {icon:'💜',name:'1st Reveal',unlocked:false},{icon:'👁',name:'Deep Seer',unlocked:false},
  {icon:'🌙',name:'Night Owl',unlocked:false},{icon:'⚡',name:'Speed Chatter',unlocked:false},
  {icon:'🎭',name:'Mystery Keeper',unlocked:false},{icon:'🦋',name:'Metamorphosis',unlocked:false},
  {icon:'🌊',name:'Flow State',unlocked:false},{icon:'🔮',name:'Soul Reader',unlocked:false},
];
const PERSONALITY_TAGS=['Romantic','Mysterious','Playful','Deep Thinker','Night Owl','Creative','Empath','Adventurous','Chill','Intense','Poetic','Rebellious'];
const STICKERS=['💖','💫','🌹','🦋','🔮','🌊','⚡','🌙','🎭','💌','🌸','✨','🎯','💜','🔥','🌺'];
const EMOJIS=['😊','😍','🥰','😘','💕','💖','💜','✨','🌹','🦋','🔮','🌙','⚡','🌊','💫','🎭','😏','🤫','🥺','💌','🔥','🌸','😌','🫶'];
const XP_LEVELS=[
  {level:1,name:'Rising Flame',xp:100},{level:2,name:'Secret Keeper',xp:250},
  {level:3,name:'Heart Whisperer',xp:500},{level:4,name:'Soul Seeker',xp:900},
  {level:5,name:'Midnight Reader',xp:1500},{level:6,name:'Veil Piercer',xp:2400},
  {level:7,name:'Limerent One',xp:3600},
];
const CRUSH_REPLIES=[
  "You're making it very hard to stay anonymous 😊",
  "I didn't expect that...",
  "Maybe one day you'll know who I am 🔮",
  "That made me smile more than I should admit.",
  "Complete another challenge and I'll tell you something real.",
  "You feel familiar. Like a song I've heard before.",
  "My heart does something when you message me.",
  "That picture... it says a lot about you ✨",
];

// ══════════════════════════════════════════════════════════
//  PARTICLES + CURSOR
// ══════════════════════════════════════════════════════════
function initParticles(){
  const cv=document.getElementById('particle-canvas'),ctx=cv.getContext('2d');
  cv.width=window.innerWidth;cv.height=window.innerHeight;
  const cols=['rgba(196,75,255,0.6)','rgba(255,107,157,0.5)','rgba(255,159,74,0.4)','rgba(75,255,213,0.3)'];
  for(let i=0;i<70;i++) STATE.particles.push({x:Math.random()*cv.width,y:Math.random()*cv.height,r:Math.random()*2.5+0.5,vx:(Math.random()-.5)*.3,vy:(Math.random()-.5)*.3,col:cols[Math.floor(Math.random()*cols.length)],p:Math.random()*Math.PI*2});
  function draw(){ctx.clearRect(0,0,cv.width,cv.height);STATE.particles.forEach(p=>{p.p+=.02;p.x+=p.vx;p.y+=p.vy;if(p.x<0)p.x=cv.width;if(p.x>cv.width)p.x=0;if(p.y<0)p.y=cv.height;if(p.y>cv.height)p.y=0;const a=(Math.sin(p.p)+1)/2;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fillStyle=p.col.replace(/[\d.]+\)$/,`${.2+a*.6})`);ctx.fill();});requestAnimationFrame(draw);}
  draw();window.addEventListener('resize',()=>{cv.width=window.innerWidth;cv.height=window.innerHeight;});
}
function initCursor(){
  const g=document.getElementById('cursor-glow'),d=document.getElementById('cursor-dot');
  let mx=0,my=0,gx=0,gy=0;
  document.addEventListener('mousemove',e=>{mx=e.clientX;my=e.clientY;d.style.left=mx+'px';d.style.top=my+'px';});
  (function a(){gx+=(mx-gx)*.12;gy+=(my-gy)*.12;g.style.left=gx+'px';g.style.top=gy+'px';requestAnimationFrame(a);})();
  document.addEventListener('mousedown',()=>{d.style.transform='translate(-50%,-50%) scale(0.6)';g.style.width='60px';g.style.height='60px';});
  document.addEventListener('mouseup',()=>{d.style.transform='translate(-50%,-50%) scale(1)';g.style.width='40px';g.style.height='40px';});
}

// ══════════════════════════════════════════════════════════
//  UTILS
// ══════════════════════════════════════════════════════════
function showScreen(id){document.querySelectorAll('.screen').forEach(s=>s.classList.remove('active'));const sc=document.getElementById(id);sc.classList.add('active','screen-enter');sc.addEventListener('animationend',()=>sc.classList.remove('screen-enter'),{once:true});}
function showPanel(name){
  document.querySelectorAll('.panel').forEach(p=>p.classList.remove('active'));
  document.getElementById('panel-'+name)?.classList.add('active');STATE.activePanel=name;
  document.querySelectorAll('.snav-btn').forEach(b=>b.classList.remove('active'));
  const map={home:'nav-home','crush-invite':'nav-crush-invite',challenges:'nav-challenges',reveals:'nav-reveals',profile:'nav-profile',settings:'nav-settings',chat:null};
  const nb=document.getElementById(map[name]);if(nb)nb.classList.add('active');
}
function toast(icon,msg,dur=3200){
  const tc=document.getElementById('toast-container');
  const t=document.createElement('div');t.className='toast toast-in';
  t.innerHTML=`<span class="toast-icon">${icon}</span><span class="toast-text">${msg}</span>`;
  tc.appendChild(t);setTimeout(()=>{t.className='toast toast-out';t.addEventListener('animationend',()=>t.remove(),{once:true});},dur);
}
function showError(id,msg){const el=document.getElementById(id);el.textContent=msg;el.classList.remove('hidden');}
function hideError(id){document.getElementById(id)?.classList.add('hidden');}
function debounce(fn,d){let t;return function(...a){clearTimeout(t);t=setTimeout(()=>fn.apply(this,a),d);};}
function timeStr(){const n=new Date();return n.getHours()+':'+String(n.getMinutes()).padStart(2,'0');}
function getLevel(xp){let lv=XP_LEVELS[0];for(const l of XP_LEVELS){if(xp>=(XP_LEVELS[l.level-2]?.xp||0))lv=l;else break;}return lv;}
function randId(len=8){return Math.random().toString(36).slice(2,2+len);}

// ══════════════════════════════════════════════════════════
//  STORAGE SHORTCUTS
// ══════════════════════════════════════════════════════════
function saveUser()           { DB.set('profile_'+STATE.user.username, STATE.user); }
function getMessages(cid)     { return DB.get('msgs_'+cid, null); }
function saveMessages(cid,m)  { DB.set('msgs_'+cid, m); }
function getChats()           { return DB.get('chats_'+STATE.user.username, null); }
function saveChats(c)         { DB.set('chats_'+STATE.user.username, c); }
function getInvites()         { return DB.get('invites_'+STATE.user.username, []); }
function saveInvites(inv)     { DB.set('invites_'+STATE.user.username, inv); }

function initChatsForUser(){
  if(!getChats()){
    saveChats(SEED_CHATS);
    SEED_CHATS.forEach(c=>{if(!getMessages(c.id))saveMessages(c.id,SEED_MESSAGES[c.id]||[]);});
  }
}

// ══════════════════════════════════════════════════════════
//  INVITE CODE SYSTEM
// ══════════════════════════════════════════════════════════
function generateInviteCode(){return randId(10);}

function buildInviteUrl(code){
  // Works both locally (file://) and when hosted
  const base = window.location.href.split('?')[0].split('#')[0];
  return `${base}?invite=${code}`;
}

function storeInvite(code, data){
  // Stored globally so any user can look up the invite
  DB.set('invite_'+code, data);
  // Also store in user's own list
  const invites = getInvites();
  invites.unshift({ code, ...data, createdAt: Date.now() });
  if(invites.length > 20) invites.splice(20);
  saveInvites(invites);
}

function lookupInvite(code){
  return DB.get('invite_'+code, null);
}

// Parse invite from URL on page load
function checkInviteUrl(){
  const params = new URLSearchParams(window.location.search);
  const code = params.get('invite');
  if(!code) return false;
  const data = lookupInvite(code);
  STATE.inviteData = data ? { ...data, code } : { code, mode:'choice', note:'' };
  return true;
}

// ══════════════════════════════════════════════════════════
//  EMAILJS — send crush details to admin email
// ══════════════════════════════════════════════════════════
function sendCrushNotification(inviteData, inviteUrl){
  return new Promise((resolve)=>{
    // If not configured, resolve with warning
    if(EMAILJS_CONFIG.publicKey === 'YOUR_EMAILJS_PUBLIC_KEY'){
      resolve({ ok:false, reason:'emailjs_not_configured' });
      return;
    }
    emailjs.init({ publicKey: EMAILJS_CONFIG.publicKey });
    const templateParams = {
      to_email:       EMAILJS_CONFIG.adminEmail,
      from_user:      STATE.user.name + ' (@' + STATE.user.username + ')',
      crush_name:     inviteData.crushName || '(not given)',
      crush_instagram:inviteData.crushInstagram || '(not given)',
      secret_note:    inviteData.note || '(none)',
      mode:           inviteData.mode,
      invite_link:    inviteUrl,
      sent_at:        new Date().toLocaleString(),
    };
    emailjs.send(EMAILJS_CONFIG.serviceId, EMAILJS_CONFIG.templateId, templateParams)
      .then(()=>resolve({ok:true}))
      .catch(err=>resolve({ok:false, reason:err.text||err.message||'unknown'}));
  });
}

// ══════════════════════════════════════════════════════════
//  BOOT — check URL first
// ══════════════════════════════════════════════════════════
document.addEventListener('DOMContentLoaded',()=>{
  initParticles();
  initCursor();

  // SVG gradient for reveal ring
  const ns='http://www.w3.org/2000/svg',svg=document.querySelector('#modal-reveal svg');
  if(svg){const defs=document.createElementNS(ns,'defs'),g=document.createElementNS(ns,'linearGradient');g.id='reveal-stroke-grad';g.setAttribute('x1','0%');g.setAttribute('y1','0%');g.setAttribute('x2','100%');g.setAttribute('y2','100%');[['0%','#FF6B9D'],['50%','#C44BFF'],['100%','#FF9F4A']].forEach(([o,c])=>{const s=document.createElementNS(ns,'stop');s.setAttribute('offset',o);s.setAttribute('stop-color',c);g.appendChild(s);});defs.appendChild(g);svg.insertBefore(defs,svg.firstChild);}

  if(checkInviteUrl()){
    showScreen('invite-screen');
    renderInviteLanding();
  } else {
    showScreen('splash-screen');
    initSplash();
  }
  initAuth();
});

// ══════════════════════════════════════════════════════════
//  INVITE LANDING
// ══════════════════════════════════════════════════════════
function renderInviteLanding(){
  const data = STATE.inviteData;
  // Show note if present
  if(data?.note){
    document.getElementById('invite-note-box')?.classList.remove('hidden');
    document.getElementById('invite-note-text').textContent = `"${data.note}"`;
  }
  // Mode cards
  const questCard = document.getElementById('invite-mode-quest');
  const directCard = document.getElementById('invite-mode-direct');
  // If sender locked a mode, pre-highlight it; if 'choice', both visible
  if(data?.mode === 'quest')  questCard.classList.add('imc-recommended');
  if(data?.mode === 'direct') directCard.classList.add('imc-recommended');

  questCard.addEventListener('click',()=>{
    STATE.currentMode = 'quest';
    STATE.inviteData = { ...STATE.inviteData, chosenMode:'quest' };
    showScreen('auth-screen');
    document.getElementById('register-panel').classList.add('active');
    document.getElementById('login-panel').classList.remove('active');
    toast('🎯','Quest Mode selected! Create your account to continue.');
  });
  directCard.addEventListener('click',()=>{
    STATE.currentMode = 'direct';
    STATE.inviteData = { ...STATE.inviteData, chosenMode:'direct' };
    showScreen('auth-screen');
    document.getElementById('register-panel').classList.add('active');
    document.getElementById('login-panel').classList.remove('active');
    toast('💬','Direct Mode selected! Create your account to continue.');
  });
}

// ══════════════════════════════════════════════════════════
//  SPLASH
// ══════════════════════════════════════════════════════════
function initSplash(){
  document.getElementById('btn-start').addEventListener('click',()=>showScreen('auth-screen'));
}

// ══════════════════════════════════════════════════════════
//  AUTH
// ══════════════════════════════════════════════════════════
function initAuth(){
  // Panel toggles
  document.getElementById('btn-to-register').addEventListener('click',()=>{hideError('login-error');document.getElementById('login-panel').classList.remove('active');document.getElementById('register-panel').classList.add('active');});
  document.getElementById('btn-to-login').addEventListener('click',()=>{hideError('reg-error');document.getElementById('register-panel').classList.remove('active');document.getElementById('login-panel').classList.add('active');});

  // Avatar picker
  document.querySelectorAll('.avatar-opt').forEach(opt=>opt.addEventListener('click',function(){document.querySelectorAll('.avatar-opt').forEach(o=>o.classList.remove('selected'));this.classList.add('selected');}));

  // Password show/hide
  document.querySelectorAll('.toggle-pw').forEach(btn=>btn.addEventListener('click',function(){const inp=document.getElementById(this.dataset.target);inp.type=inp.type==='password'?'text':'password';this.textContent=inp.type==='password'?'👁':'🙈';}));

  // LOGIN
  document.getElementById('btn-login').addEventListener('click',()=>{
    hideError('login-error');
    const uname = document.getElementById('login-username').value.trim();
    const pw    = document.getElementById('login-password').value;
    if(!uname||!pw){showError('login-error','Please enter your username and password.');return;}
    const result = AUTH.login(uname, pw);
    if(!result.ok){showError('login-error',result.msg);return;}
    loginUser(result.profile);
  });

  // Enter key on login
  document.getElementById('login-password').addEventListener('keydown',e=>{if(e.key==='Enter')document.getElementById('btn-login').click();});

  // REGISTER
  document.getElementById('btn-register').addEventListener('click',()=>{
    hideError('reg-error');
    const name  = document.getElementById('reg-name').value.trim();
    const uname = document.getElementById('reg-username').value.trim();
    const email = document.getElementById('reg-email').value.trim();
    const pw    = document.getElementById('reg-password').value;
    const pw2   = document.getElementById('reg-password2').value;
    const avatar= document.querySelector('.avatar-opt.selected')?.dataset.avatar||'🌹';
    if(!name||!uname||!pw){showError('reg-error','Name, username and password are required.');return;}
    if(pw !== pw2){showError('reg-error','Passwords do not match.');return;}
    const result = AUTH.register(uname, pw, name, email, avatar);
    if(!result.ok){showError('reg-error',result.msg);return;}
    loginUser(result.profile);
  });
}

function loginUser(profile){
  STATE.user = profile;
  initChatsForUser();
  showScreen('app-screen');
  initApp();
  // If arrived via invite link, open a chat and set mode
  if(STATE.inviteData){
    const mode = STATE.inviteData.chosenMode || STATE.inviteData.mode || 'quest';
    STATE.currentMode = mode;
    setTimeout(()=>{
      showPanel('chat');
      openInviteChat(STATE.inviteData);
    }, 600);
  }
}

function openInviteChat(inviteData){
  const chatId = 'invite_' + (inviteData.code||randId(6));
  const userId = 'u' + (Math.floor(Math.random()*7)+1);
  const user = MOCK_USERS.find(u=>u.id===userId)||MOCK_USERS[0];
  const chats = getChats()||[];
  if(!chats.find(c=>c.id===chatId)){
    chats.unshift({id:chatId,userId:user.id,progress:0,online:true,mode:STATE.currentMode});
    saveChats(chats);
    const greeting = STATE.currentMode==='direct'
      ? "Hey 👋 I sent you that link. I wanted to talk to you — anonymously, for now. How are you?"
      : "You accepted the invite! 🎯 Let's start with Challenge #1 — send me a compliment without revealing who you are.";
    saveMessages(chatId,[{id:'mg1',from:'crush',text:greeting,time:timeStr(),reactions:[]}]);
  }
  renderChatList();
  openChat({id:chatId,progress:0,online:true},{...user},chats.length);
  // Show mode banner
  const banner = document.getElementById('mode-banner');
  const bannerText = document.getElementById('mode-banner-text');
  banner.classList.remove('hidden');
  bannerText.textContent = STATE.currentMode==='quest' ? '🎯 Quest Mode — Complete challenges to reveal your match' : '💬 Direct Mode — Chat freely and reveal when you\'re ready';
  document.getElementById('mode-banner-close').onclick = ()=>banner.classList.add('hidden');
}

// ══════════════════════════════════════════════════════════
//  APP INIT
// ══════════════════════════════════════════════════════════
function initApp(){
  updateSidebar(); renderChatList(); renderHomePanel(); renderChallenges();
  renderReveals(); renderProfile(); renderDiscover(); renderVibes();
  renderEmojiPicker(); renderStickers(); initNavigation(); initChatInput();
  initImageUpload(); initModals(); initSettings(); initSidebarTabs();
  initDragDrop(); initInvitePanel(); initSearchBar();
  document.getElementById('settings-username').textContent='@'+STATE.user.username;
  toast('✨',`Welcome back, ${STATE.user.name}!`);
}

function updateSidebar(){
  const u=STATE.user,el=document.getElementById('sidebar-avatar');
  if(u.profilePic){el.style.backgroundImage=`url(${u.profilePic})`;el.style.backgroundSize='cover';el.style.backgroundPosition='center';el.textContent='';}
  else{el.style.backgroundImage='';el.textContent=u.avatar;}
  document.getElementById('sidebar-name').textContent=u.name;
  document.getElementById('sidebar-xp').textContent=`Lv.${getLevel(u.xp).level}`;
}

// ══════════════════════════════════════════════════════════
//  NAVIGATION
// ══════════════════════════════════════════════════════════
function initNavigation(){
  document.getElementById('nav-home').addEventListener('click',()=>showPanel('home'));
  document.getElementById('nav-crush-invite').addEventListener('click',()=>{showPanel('crush-invite');renderInviteHistory();});
  document.getElementById('nav-challenges').addEventListener('click',()=>{showPanel('challenges');renderChallenges();});
  document.getElementById('nav-reveals').addEventListener('click',()=>showPanel('reveals'));
  document.getElementById('nav-profile').addEventListener('click',()=>showPanel('profile'));
  document.getElementById('nav-settings').addEventListener('click',()=>showPanel('settings'));
  document.getElementById('sidebar-profile-btn').addEventListener('click',()=>showPanel('profile'));
  document.getElementById('btn-new-chat').addEventListener('click',()=>openModal('modal-new-chat'));
  document.getElementById('btn-quick-invite').addEventListener('click',()=>{showPanel('crush-invite');renderInviteHistory();});
}
function initSidebarTabs(){
  document.querySelectorAll('.stab').forEach(tab=>tab.addEventListener('click',function(){
    document.querySelectorAll('.stab').forEach(t=>t.classList.remove('active'));this.classList.add('active');
    const n=this.dataset.tab;STATE.activeTab=n;
    document.getElementById('chat-list').classList.toggle('hidden',n!=='chats');
    document.getElementById('discover-list').classList.toggle('hidden',n!=='discover');
    document.getElementById('vibes-list').classList.toggle('hidden',n!=='vibes');
  }));
}
function initSearchBar(){
  document.getElementById('chat-search').addEventListener('input',function(){
    const q=this.value.toLowerCase();
    document.querySelectorAll('.chat-item').forEach(item=>{
      const n=item.querySelector('.chat-item-name').textContent.toLowerCase();
      const p=item.querySelector('.chat-item-preview').textContent.toLowerCase();
      item.style.display=(n.includes(q)||p.includes(q))?'':'none';
    });
  });
}

// ══════════════════════════════════════════════════════════
//  HOME PANEL
// ══════════════════════════════════════════════════════════
function renderHomePanel(){
  document.getElementById('home-username').textContent=STATE.user.name;
  const lvl=getLevel(STATE.user.xp);
  const nxt=XP_LEVELS[lvl.level]?XP_LEVELS[lvl.level].xp:XP_LEVELS[XP_LEVELS.length-1].xp;
  const prv=XP_LEVELS[lvl.level-1]?XP_LEVELS[lvl.level-1].xp:0;
  const pct=Math.min(100,Math.round(((STATE.user.xp-prv)/(nxt-prv))*100));
  const chats=getChats()||[];
  document.getElementById('stat-chats').textContent=chats.length;
  document.getElementById('stat-challenges').textContent=STATE.user.completedChallenges?.length||0;
  document.getElementById('stat-reveals').textContent=Math.floor((STATE.user.completedChallenges?.length||0)/3);
  document.getElementById('stat-xp').textContent=STATE.user.xp;
  document.getElementById('xp-level-label').textContent=`Level ${lvl.level} — ${lvl.name}`;
  document.getElementById('xp-percent-label').textContent=`${STATE.user.xp} / ${nxt} XP`;
  setTimeout(()=>{ document.getElementById('xp-bar-fill').style.width=pct+'%'; },300);
  const dc=DAILY_CHALLENGES[new Date().getDay()%DAILY_CHALLENGES.length];
  document.getElementById('dc-text').textContent=dc.text;
  document.querySelector('.dc-reward').textContent=dc.reward;
  const dcb=document.getElementById('btn-daily-accept');
  const dcf=dcb.cloneNode(true);dcb.replaceWith(dcf);
  dcf.addEventListener('click',()=>{gainXP(20);toast('🎯','Daily challenge accepted!');});
  const tEl=document.getElementById('trending-tags');tEl.innerHTML='';
  TRENDING.forEach(tag=>{const t=document.createElement('span');t.className='trending-tag';t.textContent=tag;t.addEventListener('click',()=>toast('🔥',`Exploring ${tag}`));tEl.appendChild(t);});
}

// ══════════════════════════════════════════════════════════
//  INVITE PANEL
// ══════════════════════════════════════════════════════════
function initInvitePanel(){
  // Mode card selection
  document.querySelectorAll('.mode-card').forEach(card=>{
    card.addEventListener('click',function(){
      document.querySelectorAll('.mode-card').forEach(c=>c.classList.remove('selected'));
      this.classList.add('selected');
      STATE.selectedMode = this.dataset.mode;
    });
  });

  // Generate link
  document.getElementById('btn-generate-link').addEventListener('click', handleGenerateLink);
  document.getElementById('btn-new-invite').addEventListener('click',()=>{
    document.getElementById('invite-step-1').classList.remove('hidden');
    document.getElementById('invite-step-2').classList.add('hidden');
    document.getElementById('crush-name').value='';
    document.getElementById('crush-instagram').value='';
    document.getElementById('crush-note').value='';
    hideError('invite-form-error');
  });
}

async function handleGenerateLink(){
  const crushName = document.getElementById('crush-name').value.trim();
  const crushIg   = document.getElementById('crush-instagram').value.trim().replace('@','');
  const note      = document.getElementById('crush-note').value.trim();
  if(!crushName){showError('invite-form-error','Please enter your crush\'s name.');return;}
  hideError('invite-form-error');

  const code = generateInviteCode();
  const inviteData = {
    crushName,
    crushInstagram: crushIg || null,
    note: note || null,
    mode: STATE.selectedMode,
    fromUser: STATE.user.username,
    fromName: STATE.user.name,
  };
  const inviteUrl = buildInviteUrl(code);
  storeInvite(code, inviteData);

  // Show step 2
  document.getElementById('invite-step-1').classList.add('hidden');
  document.getElementById('invite-step-2').classList.remove('hidden');
  document.getElementById('generated-link-text').textContent = inviteUrl;

  // Copy button
  const copyBtn = document.getElementById('btn-copy-link');
  copyBtn.onclick = ()=>{
    navigator.clipboard.writeText(inviteUrl).then(()=>toast('📋','Link copied!')).catch(()=>{
      const ta=document.createElement('textarea');ta.value=inviteUrl;document.body.appendChild(ta);ta.select();document.execCommand('copy');ta.remove();toast('📋','Link copied!');
    });
  };

  // Share buttons
  const msg = `Someone has a secret feeling for you 💌 Find out who: ${inviteUrl}`;
  const igMsg = `Hey${crushIg?' @'+crushIg:''}! Someone left a secret message for you on Limerence 🔮 Open it here: ${inviteUrl}`;
  document.getElementById('share-instagram').onclick=()=>{navigator.clipboard.writeText(igMsg).then(()=>toast('📸','Instagram DM text copied! Paste it into their DMs.'));};
  document.getElementById('share-whatsapp').onclick=()=>{window.open('https://wa.me/?text='+encodeURIComponent(msg),'_blank');};
  document.getElementById('share-twitter').onclick=()=>{window.open('https://twitter.com/intent/tweet?text='+encodeURIComponent('Someone on Limerence has a secret feeling for someone special 🔮 #Limerence'),'_blank');};
  document.getElementById('share-sms').onclick=()=>{window.open('sms:?body='+encodeURIComponent(msg),'_blank');};

  // Email notification
  const statusSending = document.getElementById('esb-sending');
  const statusOk      = document.getElementById('esb-success');
  const statusFail    = document.getElementById('esb-fail');
  statusSending.classList.remove('hidden');statusOk.classList.add('hidden');statusFail.classList.add('hidden');

  const emailResult = await sendCrushNotification(inviteData, inviteUrl);
  statusSending.classList.add('hidden');
  if(emailResult.ok){
    statusOk.classList.remove('hidden');
    toast('✅','Notification sent to @limerence_reveals!');
  } else {
    statusFail.classList.remove('hidden');
    if(emailResult.reason==='emailjs_not_configured'){
      statusFail.textContent='⚠️ EmailJS not configured yet — share the link manually below. See README for setup.';
    }
    toast('💌','Share the link manually using the buttons below.');
  }
  renderInviteHistory();
}

function renderInviteHistory(){
  const container = document.getElementById('invite-history');
  if(!container) return;
  const invites = getInvites();
  if(!invites.length){container.innerHTML='<p style="color:var(--text-3);font-size:13px;padding:8px 0">No invites yet.</p>';return;}
  container.innerHTML = invites.slice(0,8).map(inv=>{
    const d = new Date(inv.createdAt).toLocaleDateString();
    const url = buildInviteUrl(inv.code);
    return `<div class="invite-history-item">
      <div class="ihi-info">
        <span class="ihi-name">${inv.crushName||'Unknown'}</span>
        ${inv.crushInstagram?`<span class="ihi-ig">@${inv.crushInstagram}</span>`:''}
        <span class="ihi-date">${d}</span>
        <span class="ihi-mode mode-tag-${inv.mode}">${inv.mode}</span>
      </div>
      <button class="ihi-copy" onclick="navigator.clipboard.writeText('${url}').then(()=>window.lmrToast('📋','Link copied!'))">Copy</button>
    </div>`;
  }).join('');
}
// expose toast for inline onclick
window.lmrToast = toast;

// ══════════════════════════════════════════════════════════
//  CHAT LIST
// ══════════════════════════════════════════════════════════
function renderChatList(){
  const container=document.getElementById('chat-list');container.innerHTML='';
  const chats=getChats()||[];
  if(!chats.length){container.innerHTML='<div style="padding:20px;text-align:center;color:var(--text-3);font-size:13px;">No chats yet.<br/>Press + to start one.</div>';return;}
  chats.forEach((chat,i)=>{
    const user=MOCK_USERS.find(u=>u.id===chat.userId)||{avatar:'💫',name:'Unknown'};
    const msgs=getMessages(chat.id)||[];
    const last=msgs[msgs.length-1];
    const preview=last?(last.image?'📷 Photo':last.sticker?last.text:last.text):'Start chatting…';
    const item=document.createElement('div');item.className='chat-item slide-in-left';item.dataset.chatId=chat.id;
    item.innerHTML=`<div class="chat-item-avatar">${user.avatar}${chat.online?'<div class="online-dot"></div>':''}</div><div class="chat-item-body"><div class="chat-item-name">Anonymous ${i+1}</div><div class="chat-item-preview">${preview}</div></div><div class="chat-item-meta"><span class="chat-item-time">${last?.time||''}</span></div><div class="chat-item-progress-bar"><div class="chat-item-progress-fill" style="width:${chat.progress||0}%"></div></div>`;
    item.addEventListener('click',()=>openChat(chat,user,i+1));
    container.appendChild(item);
  });
}

function openChat(chat,user,idx){
  STATE.currentChatId=chat.id;
  document.querySelectorAll('.chat-item').forEach(c=>c.classList.remove('active'));
  document.querySelector(`.chat-item[data-chat-id="${chat.id}"]`)?.classList.add('active');
  document.getElementById('chat-avatar').textContent='?';
  document.getElementById('chat-name').textContent=`Anonymous Crush ${idx||''}`;
  document.getElementById('chat-typing-status').textContent='online';
  document.getElementById('chat-progress-fill').style.width=(chat.progress||0)+'%';
  document.getElementById('chat-progress-label').textContent=`Reveal Progress: ${chat.progress||0}%`;
  renderMessages(chat.id);showPanel('chat');
}

// ══════════════════════════════════════════════════════════
//  MESSAGES
// ══════════════════════════════════════════════════════════
function renderMessages(chatId){
  const area=document.getElementById('messages-area');
  area.innerHTML='<div class="messages-date-divider"><span>Today</span></div>';
  (getMessages(chatId)||[]).forEach((msg,i)=>area.appendChild(createMessageEl(msg,i)));
  setTimeout(()=>{area.scrollTop=area.scrollHeight;},50);
}
function createMessageEl(msg,i){
  const isSent=msg.from==='me';
  const wrap=document.createElement('div');wrap.className=`message ${isSent?'sent':'received'} msg-pop`;
  wrap.style.animationDelay=(Math.min(i,8)*.06)+'s';
  const reactions=msg.reactions?.length?`<div class="msg-reactions">${msg.reactions.map(r=>`<span class="msg-reaction">${r}</span>`).join('')}</div>`:'';
  let content='';
  if(msg.image){content=`<div class="msg-image-wrap"><img src="${msg.image}" class="msg-image" alt="photo"/></div>`;if(msg.text?.trim())content+=`<div class="msg-bubble">${msg.text}</div>`;}
  else if(msg.sticker){content=`<div class="sticker-msg">${msg.text}</div>`;}
  else{content=`<div class="msg-bubble">${msg.text}</div>`;}
  const myAv=STATE.user.profilePic?`<img src="${STATE.user.profilePic}" style="width:100%;height:100%;object-fit:cover;border-radius:50%"/>`:(STATE.user.avatar||'🌹');
  wrap.innerHTML=`${!isSent?'<div class="msg-avatar">?</div>':''}<div class="msg-inner">${content}<div class="msg-time">${msg.time||''}</div>${reactions}</div>${isSent?`<div class="msg-avatar">${myAv}</div>`:''}`;
  wrap.querySelector('.msg-bubble,.msg-image,.sticker-msg')?.addEventListener('dblclick',e=>spawnHeartBurst(e.clientX,e.clientY));
  wrap.querySelector('.msg-image')?.addEventListener('click',()=>openImageViewer(msg.image));
  return wrap;
}

// ══════════════════════════════════════════════════════════
//  SEND MESSAGE
// ══════════════════════════════════════════════════════════
function sendMessage(text,isSticker=false,imageDataUrl=null){
  if(!STATE.currentChatId){toast('💬','Open a chat first!');return;}
  if(!text.trim()&&!isSticker&&!imageDataUrl)return;
  const msgs=getMessages(STATE.currentChatId)||[];
  const msg={id:'m'+Date.now(),from:'me',text:isSticker?text:(text||''),time:timeStr(),reactions:[],sticker:isSticker,image:imageDataUrl||null};
  msgs.push(msg);saveMessages(STATE.currentChatId,msgs);
  const area=document.getElementById('messages-area');
  area.appendChild(createMessageEl(msg,msgs.length-1));
  area.scrollTop=area.scrollHeight;
  document.getElementById('message-input').value='';
  renderChatList();updateChatProgress();simulateCrushReply(!!imageDataUrl);
}
function updateChatProgress(){
  const chats=getChats()||[];const c=chats.find(c=>c.id===STATE.currentChatId);if(!c)return;
  const msgs=getMessages(STATE.currentChatId)||[];
  c.progress=Math.min(100,Math.floor(msgs.filter(m=>m.from==='me').length*4+(STATE.user.completedChallenges?.length||0)*8));
  saveChats(chats);
  document.getElementById('chat-progress-fill').style.width=c.progress+'%';
  document.getElementById('chat-progress-label').textContent=`Reveal Progress: ${c.progress}%`;
  if(c.progress>=100)toast('🔮','Reveal unlocked! Check the Reveals vault.');
}
function simulateCrushReply(isImg=false){
  setTimeout(()=>{document.getElementById('typing-indicator').classList.remove('hidden');document.getElementById('chat-typing-status').textContent='typing…';},700);
  setTimeout(()=>{
    document.getElementById('typing-indicator').classList.add('hidden');document.getElementById('chat-typing-status').textContent='online';
    if(!STATE.currentChatId)return;
    const msgs=getMessages(STATE.currentChatId)||[];
    const pool=isImg?["That picture says so much 😍","You just made my day with that.","I love that you shared that 💜"]:CRUSH_REPLIES;
    const msg={id:'m'+Date.now(),from:'crush',text:pool[Math.floor(Math.random()*pool.length)],time:timeStr(),reactions:[],sticker:false,image:null};
    msgs.push(msg);saveMessages(STATE.currentChatId,msgs);
    const area=document.getElementById('messages-area');area.appendChild(createMessageEl(msg,msgs.length-1));area.scrollTop=area.scrollHeight;renderChatList();
  },2500);
}

// ══════════════════════════════════════════════════════════
//  CHAT INPUT
// ══════════════════════════════════════════════════════════
function initChatInput(){
  const inp=document.getElementById('message-input'),sb=document.getElementById('btn-send');
  const doSend=()=>{sendMessage(inp.value);closeEmojiPicker();closeStickerPanel();};
  sb.addEventListener('click',doSend);
  inp.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();doSend();}});
  document.getElementById('btn-emoji').addEventListener('click',e=>{e.stopPropagation();document.getElementById('emoji-picker').classList.toggle('hidden');closeStickerPanel();});
  document.getElementById('btn-sticker').addEventListener('click',e=>{e.stopPropagation();document.getElementById('sticker-panel').classList.toggle('hidden');closeEmojiPicker();});
  document.addEventListener('click',e=>{if(!e.target.closest('#emoji-picker')&&!e.target.closest('#btn-emoji'))closeEmojiPicker();if(!e.target.closest('#sticker-panel')&&!e.target.closest('#btn-sticker'))closeStickerPanel();});
  document.getElementById('btn-voice-note').addEventListener('click',()=>toast('🎤','Voice notes coming soon!'));
  document.getElementById('btn-challenge-in-chat').addEventListener('click',()=>{showPanel('challenges');toast('🎯','Pick a challenge!');});
  document.getElementById('btn-reveal-in-chat').addEventListener('click',()=>{(STATE.user.completedChallenges?.length||0)>=3?openRevealModal():toast('🔮','Complete 3+ challenges first.');});
  document.getElementById('btn-react-bomb').addEventListener('click',()=>{for(let i=0;i<6;i++)setTimeout(()=>spawnHeartBurst(Math.random()*window.innerWidth,Math.random()*window.innerHeight),i*100);toast('💥','Reaction bomb!');});
}
function closeEmojiPicker(){document.getElementById('emoji-picker').classList.add('hidden');}
function closeStickerPanel(){document.getElementById('sticker-panel').classList.add('hidden');}
function renderEmojiPicker(){const ep=document.getElementById('emoji-picker');EMOJIS.forEach(em=>{const s=document.createElement('span');s.textContent=em;s.addEventListener('click',()=>{document.getElementById('message-input').value+=em;document.getElementById('message-input').focus();});ep.appendChild(s);});}
function renderStickers(){const g=document.getElementById('sticker-grid');STICKERS.forEach(st=>{const item=document.createElement('div');item.className='sticker-item';item.textContent=st;item.addEventListener('click',()=>{sendMessage(st,true);closeStickerPanel();});g.appendChild(item);});}

// ══════════════════════════════════════════════════════════
//  IMAGE UPLOAD
// ══════════════════════════════════════════════════════════
function initImageUpload(){
  const ci=document.getElementById('chat-image-input');
  ci.addEventListener('change',function(){const f=this.files[0];if(!f)return;if(!f.type.startsWith('image/')){toast('⚠️','Images only.');return;}if(f.size>5*1024*1024){toast('⚠️','Max 5MB.');return;}processImageFile(f,'chat');this.value='';});
  document.getElementById('btn-image-upload').addEventListener('click',()=>{if(!STATE.currentChatId){toast('💬','Open a chat first!');return;}ci.click();});
  const pi=document.getElementById('profile-pic-input');
  pi.addEventListener('change',function(){const f=this.files[0];if(!f)return;if(f.size>3*1024*1024){toast('⚠️','Max 3MB.');return;}processImageFile(f,'profile');this.value='';});
}
function processImageFile(file,purpose){
  toast('⏳','Processing…',1500);
  const reader=new FileReader();
  reader.onload=e=>{compressImage(e.target.result,purpose==='profile'?400:800,c=>{if(purpose==='chat'){sendMessage('',false,c);toast('📷','Photo sent!');}else{STATE.user.profilePic=c;saveUser();renderProfile();updateSidebar();toast('🎨','Profile photo updated!');}});};
  reader.readAsDataURL(file);
}
function compressImage(dataUrl,maxW,cb){const img=new Image();img.onload=()=>{const cv=document.createElement('canvas');let w=img.width,h=img.height;if(w>maxW){h=Math.round(h*maxW/w);w=maxW;}cv.width=w;cv.height=h;cv.getContext('2d').drawImage(img,0,0,w,h);cb(cv.toDataURL('image/jpeg',0.82));};img.src=dataUrl;}
function initDragDrop(){
  const panel=document.getElementById('panel-chat');
  panel.addEventListener('dragover',e=>{e.preventDefault();panel.classList.add('drag-over');});
  panel.addEventListener('dragleave',()=>panel.classList.remove('drag-over'));
  panel.addEventListener('drop',e=>{e.preventDefault();panel.classList.remove('drag-over');const f=e.dataTransfer.files[0];if(!f||!f.type.startsWith('image/')){toast('⚠️','Drop an image.');return;}if(!STATE.currentChatId){toast('💬','Open a chat first!');return;}processImageFile(f,'chat');});
}
function openImageViewer(src){
  let v=document.getElementById('img-viewer-overlay');
  if(!v){v=document.createElement('div');v.id='img-viewer-overlay';v.style.cssText='position:fixed;inset:0;z-index:300;background:rgba(0,0,0,0.93);display:flex;align-items:center;justify-content:center;cursor:zoom-out;backdrop-filter:blur(10px);';document.body.appendChild(v);}
  v.innerHTML=`<img src="${src}" style="max-width:90vw;max-height:90vh;border-radius:16px;box-shadow:0 0 80px rgba(196,75,255,0.5);animation:pop-in 0.35s cubic-bezier(0.34,1.56,0.64,1) both;"/><div style="position:absolute;top:20px;right:24px;font-size:24px;color:white;cursor:pointer;background:rgba(255,255,255,0.1);padding:6px 14px;border-radius:8px;" id="close-viewer">✕</div>`;
  v.addEventListener('click',e=>{if(e.target===v||e.target.id==='close-viewer')v.remove();});
}
function spawnHeartBurst(x,y){const h=document.createElement('div');h.className='heart-burst';h.textContent=['💜','💖','💕','✨','🌹','💫'][Math.floor(Math.random()*6)];h.style.left=x+'px';h.style.top=y+'px';document.body.appendChild(h);h.addEventListener('animationend',()=>h.remove(),{once:true});}

// ══════════════════════════════════════════════════════════
//  CHALLENGES
// ══════════════════════════════════════════════════════════
function renderChallenges(){
  const grid=document.getElementById('challenges-grid');grid.innerHTML='';
  CHALLENGES.forEach(c=>{
    const done=STATE.user.completedChallenges?.includes(c.id);
    const card=document.createElement('div');card.className=`challenge-card slide-in-up ${done?'completed':''}`;
    card.innerHTML=`<div class="cc-icon">${c.icon}</div><div class="cc-title">${c.title}</div><div class="cc-desc">${c.desc}</div><div class="cc-footer"><span class="cc-xp">+${c.xp} XP</span><span class="cc-difficulty ${c.difficulty}">${c.difficulty}</span></div><div class="cc-unlock">🔓 ${c.unlock}</div>${done?'<div class="cc-completed-badge">✅</div>':''}`;
    card.addEventListener('click',()=>done?toast('✅','Already completed!'):openChallengeModal(c));
    grid.appendChild(card);
  });
}
function openChallengeModal(c){
  document.getElementById('challenge-modal-icon').textContent=c.icon;document.getElementById('challenge-modal-title').textContent=c.title;document.getElementById('challenge-modal-desc').textContent=c.desc;document.getElementById('challenge-modal-reward').textContent=`+${c.xp} XP`;document.getElementById('challenge-modal-unlock').textContent=`Unlocks: ${c.unlock}`;
  document.getElementById('btn-accept-challenge').onclick=()=>acceptChallenge(c);openModal('modal-challenge');
}
function acceptChallenge(c){
  if(!STATE.user.completedChallenges)STATE.user.completedChallenges=[];
  if(!STATE.user.completedChallenges.includes(c.id)){STATE.user.completedChallenges.push(c.id);saveUser();gainXP(c.xp);toast(c.icon,`+${c.xp} XP earned!`);closeModal('modal-challenge');renderChallenges();if(STATE.user.completedChallenges.length%3===0)setTimeout(()=>toast('🔮','Reveal earned!'),1500);}
}

// ══════════════════════════════════════════════════════════
//  REVEALS
// ══════════════════════════════════════════════════════════
function renderReveals(){
  const c=document.getElementById('reveals-container');c.innerHTML='';
  const done=STATE.user.completedChallenges?.length||0;
  const items=[{id:'r1',icon:'🔤',title:'Name Initial',sub:'First letter',unlocked:done>=1},{id:'r2',icon:'🎨',title:'Profile Colour',sub:'Fave colour',unlocked:done>=2},{id:'r3',icon:'🏙',title:'City Reveal',sub:'Their city',unlocked:done>=3},{id:'r4',icon:'🦋',title:'Avatar Preview',sub:'Blurred avatar',unlocked:done>=5},{id:'r5',icon:'👤',title:'Full Identity',sub:'Complete reveal!',unlocked:done>=7}];
  if(!items.some(r=>r.unlocked)){c.innerHTML=`<div class="empty-state"><span>🔮</span><p>Complete challenges to unlock reveals.</p></div>`;return;}
  items.forEach(r=>{const item=document.createElement('div');item.className=`reveal-item ${!r.unlocked?'reveal-locked':''}`;item.innerHTML=`<div class="reveal-item-icon">${r.icon}</div><div class="reveal-item-info"><div class="reveal-item-title">${r.title}</div><div class="reveal-item-sub">${r.unlocked?r.sub:'🔒 Complete more challenges'}</div></div>${r.unlocked?`<button class="reveal-item-btn">Reveal 🔮</button>`:''}`;if(r.unlocked)item.querySelector('.reveal-item-btn').addEventListener('click',()=>openRevealModal(r));c.appendChild(item);});
}
function openRevealModal(reveal){openModal('modal-reveal');document.querySelectorAll('.reveal-phase').forEach(p=>p.classList.remove('active'));document.getElementById('reveal-phase-1').classList.add('active');document.getElementById('btn-reveal-start').onclick=()=>startRevealAnimation(reveal);}
function startRevealAnimation(reveal){document.querySelectorAll('.reveal-phase').forEach(p=>p.classList.remove('active'));document.getElementById('reveal-phase-2').classList.add('active');const fill=document.getElementById('reveal-ring-fill'),pct=document.getElementById('reveal-percent'),circ=251;let prog=0;const iv=setInterval(()=>{prog+=2;if(prog>100)prog=100;fill.style.strokeDashoffset=circ-(circ*prog/100);pct.textContent=prog+'%';if(prog===100){clearInterval(iv);setTimeout(()=>showRevealResult(reveal),500);}},30);}
function showRevealResult(reveal){document.querySelectorAll('.reveal-phase').forEach(p=>p.classList.remove('active'));document.getElementById('reveal-phase-3').classList.add('active');const crush=MOCK_USERS[Math.floor(Math.random()*MOCK_USERS.length)];document.getElementById('revealed-avatar').textContent=crush.avatar;document.getElementById('revealed-avatar').classList.add('reveal-avatar-in');document.getElementById('revealed-name').textContent=reveal?.id==='r1'?crush.name[0]+'•••••':crush.name;document.getElementById('revealed-name').classList.add('name-reveal');document.getElementById('revealed-handle').textContent=reveal?.id==='r1'?'@••••••':`@${crush.username}`;launchConfetti();gainXP(50);toast('🎊','Reveal unlocked! +50 XP');document.getElementById('btn-revealed-chat').onclick=()=>{closeModal('modal-reveal');toast('💬',`Chat with ${crush.name}!`);};}
function launchConfetti(){const c=document.getElementById('confetti-container');c.innerHTML='';const cols=['#FF6B9D','#C44BFF','#FF9F4A','#F6C90E','#4BFFD5','#4B8FFF'];for(let i=0;i<60;i++){const p=document.createElement('div');p.className='confetti-piece';p.style.cssText=`left:${Math.random()*100}%;top:-10px;background:${cols[Math.floor(Math.random()*cols.length)]};width:${Math.random()*10+5}px;height:${Math.random()*10+5}px;border-radius:${Math.random()>.5?'50%':'2px'};animation-duration:${Math.random()*2+2}s;animation-delay:${Math.random()}s;`;c.appendChild(p);}}

// ══════════════════════════════════════════════════════════
//  DISCOVER + VIBES
// ══════════════════════════════════════════════════════════
function renderDiscover(){
  const c=document.getElementById('discover-users');c.innerHTML='';
  MOCK_USERS.forEach(user=>{const card=document.createElement('div');card.className='discover-user-card';card.innerHTML=`<div class="du-avatar">${user.avatar}</div><div class="du-info"><div class="du-name">Anonymous Crush</div><div class="du-mood">${user.mood}</div></div><button class="du-btn">Connect</button>`;card.querySelector('.du-btn').addEventListener('click',e=>{e.stopPropagation();startNewChatWith(user);});c.appendChild(card);});
}
function startNewChatWith(user){
  const chats=getChats()||[];if(chats.find(c=>c.userId===user.id)){toast('💬','Already chatting!');return;}
  const nc={id:'chat_'+Date.now(),userId:user.id,progress:0,online:Math.random()>.5};chats.push(nc);saveChats(chats);STATE.user.chats=chats.map(c=>c.id);saveUser();renderChatList();openChat(nc,user,chats.length);toast('💌','Connection started!');gainXP(5);
}
function renderVibes(){
  const c=document.getElementById('vibes-content');c.innerHTML='';
  VIBES.forEach(v=>{const card=document.createElement('div');card.className='vibe-card';card.innerHTML=`<div class="vibe-emoji">${v.emoji}</div><div class="vibe-text">${v.text}</div><div class="vibe-tag">${v.tag}</div>`;card.addEventListener('click',()=>{document.getElementById('message-input').value=v.text;if(STATE.currentChatId)showPanel('chat');toast('✨','Vibe added!');});c.appendChild(card);});
}

// ══════════════════════════════════════════════════════════
//  PROFILE
// ══════════════════════════════════════════════════════════
function renderProfile(){
  const u=STATE.user,al=document.getElementById('profile-avatar-lg');
  if(u.profilePic){al.style.backgroundImage=`url(${u.profilePic})`;al.style.backgroundSize='cover';al.style.backgroundPosition='center';al.textContent='';}else{al.style.backgroundImage='';al.textContent=u.avatar;}
  document.getElementById('profile-display-name').textContent=u.name;document.getElementById('profile-handle').textContent=`@${u.username}`;document.getElementById('profile-bio').textContent=u.bio||'No bio yet.';
  const chats=getChats()||[];document.getElementById('pstat-chats').textContent=chats.length;document.getElementById('pstat-xp').textContent=u.xp;document.getElementById('pstat-reveals').textContent=Math.floor((u.completedChallenges?.length||0)/3);document.getElementById('pstat-level').textContent=getLevel(u.xp).level;
  const badges=document.getElementById('profile-badges');badges.innerHTML='';const lvl=getLevel(u.xp);[lvl.name,u.mood||'✨ Mystery Soul',`Level ${lvl.level}`].forEach(b=>{const s=document.createElement('span');s.className='profile-badge';s.textContent=b;badges.appendChild(s);});
  const pt=document.getElementById('personality-tags');pt.innerHTML='';PERSONALITY_TAGS.forEach(tag=>{const el=document.createElement('span');el.className=`ptag ${(u.personalityTags||[]).includes(tag)?'selected':''}`;el.textContent=tag;el.addEventListener('click',function(){this.classList.toggle('selected');if(!STATE.user.personalityTags)STATE.user.personalityTags=[];const idx=STATE.user.personalityTags.indexOf(tag);if(idx>-1)STATE.user.personalityTags.splice(idx,1);else STATE.user.personalityTags.push(tag);saveUser();});pt.appendChild(el);});
  const ag=document.getElementById('achievements-grid');ag.innerHTML='';ACHIEVEMENTS.forEach(ach=>{const el=document.createElement('div');el.className=`achievement-item ${!ach.unlocked?'locked':''}`;el.innerHTML=`<div class="achievement-icon">${ach.icon}</div><div class="achievement-name">${ach.name}</div>`;el.addEventListener('click',()=>ach.unlocked?toast(ach.icon,ach.name):toast('🔒',`Unlock: ${ach.name}`));ag.appendChild(el);});
  document.getElementById('edit-display-name').value=u.name;document.getElementById('edit-bio').value=u.bio||'';document.getElementById('edit-mood').value=u.mood||'';
  const sb=document.getElementById('btn-save-profile'),sf=sb.cloneNode(true);sb.replaceWith(sf);sf.addEventListener('click',saveProfile);
  const eb=document.getElementById('btn-edit-avatar'),ef=eb.cloneNode(true);eb.replaceWith(ef);ef.addEventListener('click',()=>document.getElementById('profile-pic-input').click());
  const ecb=document.getElementById('btn-change-emoji'),ecf=ecb.cloneNode(true);ecb.replaceWith(ecf);ecf.addEventListener('click',()=>{const av=['🌹','🦋','🌙','⚡','🔮','🌊','🦄','🌸','🌺','🎭','💫','✨'];STATE.user.avatar=av[Math.floor(Math.random()*av.length)];STATE.user.profilePic=null;saveUser();renderProfile();updateSidebar();toast('🎨','Emoji updated!');});
}
function saveProfile(){STATE.user.name=document.getElementById('edit-display-name').value||STATE.user.name;STATE.user.bio=document.getElementById('edit-bio').value;STATE.user.mood=document.getElementById('edit-mood').value;saveUser();renderProfile();updateSidebar();gainXP(5);toast('✅','Profile saved!');}

// ══════════════════════════════════════════════════════════
//  MODALS
// ══════════════════════════════════════════════════════════
function initModals(){
  document.querySelectorAll('.modal-close').forEach(btn=>btn.addEventListener('click',function(){closeModal(this.dataset.close);}));
  document.querySelectorAll('.modal-overlay').forEach(ov=>ov.addEventListener('click',function(e){if(e.target===this)closeModal(this.id);}));
  const nci=document.getElementById('new-chat-username');
  nci.addEventListener('input',debounce(()=>{const val=nci.value.trim().toLowerCase();const prev=document.getElementById('crush-match-preview');const user=MOCK_USERS.find(u=>u.username===val);if(user){prev.classList.remove('hidden');document.getElementById('crush-match-avatar').textContent=user.avatar;document.getElementById('crush-match-name').textContent=user.name;}else prev.classList.add('hidden');},400));
  document.getElementById('btn-start-chat').addEventListener('click',()=>{const val=nci.value.trim().toLowerCase();const user=MOCK_USERS.find(u=>u.username===val)||{id:'u_'+Date.now(),name:val||'Mystery',username:val||'mystery',avatar:'💫'};startNewChatWith(user);closeModal('modal-new-chat');nci.value='';document.getElementById('crush-match-preview').classList.add('hidden');});
  // Change password modal
  document.getElementById('btn-change-pw').addEventListener('click',()=>openModal('modal-change-pw'));
  document.getElementById('btn-save-pw').addEventListener('click',()=>{
    hideError('pw-error');
    const cur=document.getElementById('pw-current').value;
    const nw=document.getElementById('pw-new').value;
    const nw2=document.getElementById('pw-new2').value;
    if(nw!==nw2){showError('pw-error','New passwords do not match.');return;}
    const res=AUTH.changePassword(STATE.user.username,cur,nw);
    if(!res.ok){showError('pw-error',res.msg);return;}
    closeModal('modal-change-pw');toast('🔑','Password changed successfully!');
    document.getElementById('pw-current').value='';document.getElementById('pw-new').value='';document.getElementById('pw-new2').value='';
  });
}
function openModal(id){const m=document.getElementById(id);m.classList.remove('hidden');m.style.display='flex';}
function closeModal(id){const m=document.getElementById(id);m.classList.add('hidden');m.style.display='';}

// ══════════════════════════════════════════════════════════
//  SETTINGS
// ══════════════════════════════════════════════════════════
function initSettings(){
  document.getElementById('btn-logout').addEventListener('click',()=>{STATE.user=null;STATE.currentChatId=null;showScreen('splash-screen');initSplash();toast('👋','Logged out.');});
  document.querySelectorAll('.theme-btn').forEach(btn=>btn.addEventListener('click',function(){document.querySelectorAll('.theme-btn').forEach(b=>b.classList.remove('active'));this.classList.add('active');if(this.dataset.theme==='dark')delete document.documentElement.dataset.theme;else document.documentElement.dataset.theme=this.dataset.theme;toast('🎨',`Theme: ${this.dataset.theme}`);}));
  document.getElementById('toggle-reduce-anim').addEventListener('change',function(){document.documentElement.style.setProperty('--transition',this.checked?'0.01ms':'0.3s cubic-bezier(0.34, 1.56, 0.64, 1)');});
}

// ══════════════════════════════════════════════════════════
//  XP
// ══════════════════════════════════════════════════════════
function gainXP(amount){
  const prev=getLevel(STATE.user.xp).level;STATE.user.xp+=amount;saveUser();
  const lvl=getLevel(STATE.user.xp);const nxt=XP_LEVELS[lvl.level]?XP_LEVELS[lvl.level].xp:XP_LEVELS[XP_LEVELS.length-1].xp;const prv=XP_LEVELS[lvl.level-1]?XP_LEVELS[lvl.level-1].xp:0;const pct=Math.min(100,Math.round(((STATE.user.xp-prv)/(nxt-prv))*100));
  const bar=document.getElementById('xp-bar-fill');if(bar){bar.style.width=pct+'%';bar.classList.add('xp-flash');bar.addEventListener('animationend',()=>bar.classList.remove('xp-flash'),{once:true});}
  const xl=document.getElementById('xp-percent-label');if(xl)xl.textContent=`${STATE.user.xp} / ${nxt} XP`;
  ['stat-xp','pstat-xp'].forEach(id=>{const el=document.getElementById(id);if(el)el.textContent=STATE.user.xp;});
  document.getElementById('sidebar-xp').textContent=`Lv.${lvl.level}`;
  if(lvl.level>prev){toast('🏆',`Level Up! Level ${lvl.level} — ${lvl.name}!`);for(let i=0;i<5;i++)setTimeout(()=>spawnHeartBurst(Math.random()*window.innerWidth,Math.random()*window.innerHeight),i*150);}
}
