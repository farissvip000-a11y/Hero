const D=window.HERO_DATA,app=document.getElementById('app'),banner=document.getElementById('banner');
document.getElementById('ver').textContent='أكاديمية الأبطال إصدار '+D.version+' تجريبي — بناء '+D.build+' — '+D.totals.lessons+' درساً من '+D.totals.books+' كتب';
const stars=JSON.parse(localStorage.getItem('hero-stars')||'{}');
const saveStars=()=>localStorage.setItem('hero-stars',JSON.stringify(stars));
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function showBanner(msg,cls){banner.textContent=msg;banner.className=cls||'';banner.hidden=!msg}
const flat=[];D.subjects.forEach((s,si)=>s.units.forEach((u,ui)=>u.lessons.forEach((l,li)=>flat.push({si,ui,li,s,u,l}))));
const byId={};flat.forEach(f=>byId[f.l.id]=f);
// navigation stack: back / home / next / continue
let stack=[];
function go(view,push=true){if(push)stack.push(view);view()}
document.getElementById('backBtn').onclick=()=>{stopAudio();stack.pop();const v=stack[stack.length-1];if(v)v();else home(false)};
document.getElementById('homeBtn').onclick=()=>{stopAudio();stack=[];home(false)};
// IndexedDB Fariss voice per lesson (overrides generated)
function db(){return new Promise((res,rej)=>{const r=indexedDB.open('hero-voice',1);r.onupgradeneeded=()=>r.result.createObjectStore('v');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
async function voiceGet(id){try{const d=await db();return await new Promise(res=>{const q=d.transaction('v').objectStore('v').get(id);q.onsuccess=()=>res(q.result||null);q.onerror=()=>res(null)})}catch(e){return null}}
async function voiceSet(id,blob){const d=await db();return new Promise(res=>{const q=d.transaction('v','readwrite').objectStore('v').put(blob,id);q.onsuccess=()=>res(1);q.onerror=()=>res(0)})}
async function voiceDel(id){const d=await db();return new Promise(res=>{const q=d.transaction('v','readwrite').objectStore('v').delete(id);q.onsuccess=()=>res(1)})}
// parent lock (PIN): gates parent panel + recording/upload/delete of Fariss voice
let parentUnlocked=false;
const pinHash=p=>{let h=0;for(const c of 'hero'+p)h=(h*31+c.charCodeAt(0))>>>0;return String(h)};
function requireParent(next){
  if(parentUnlocked)return next();
  const has=!!localStorage.getItem('hero-parent-pin');
  const pinBox=document.createElement('div');pinBox.id='pinBox';
  pinBox.innerHTML=`<h2>🔒 قفل الأب</h2><div class="lesson">${has?'أدخل الرقم السري للأب (٤ أرقام):':'أول مرة: اختر رقماً سرياً للأب من ٤ أرقام واحفظه:'}
  <div class="row"><input class="pin" id="pinIn" inputmode="numeric" maxlength="4" type="password" autocomplete="off">
  <button class="big" id="pinOk">افتح 🔓</button></div><div id="pinErr"></div></div>`;
  app.prepend(pinBox);pinBox.scrollIntoView();
  document.getElementById('pinOk').onclick=()=>{
    const p=document.getElementById('pinIn').value.trim();
    if(!/^\d{4}$/.test(p)){document.getElementById('pinErr').innerHTML='<div class="err">الرقم لازم ٤ أرقام بالضبط.</div>';return}
    if(!has){localStorage.setItem('hero-parent-pin',pinHash(p));parentUnlocked=true;pinBox.remove();next();return}
    if(pinHash(p)===localStorage.getItem('hero-parent-pin')){parentUnlocked=true;pinBox.remove();next()}
    else document.getElementById('pinErr').innerHTML='<div class="err">❌ الرقم غلط. حاول تاني يا بطل الكبار.</div>';
  };
}
// audio: visible errors, never silent skip
let audio=new Audio(),clipQueue=[],clipTotal=0,clipDone=0,curLesson=null;
function stopAudio(){clipQueue=[];try{audio.pause()}catch(e){}}
function audioError(msg,retry){
  const box=document.getElementById('audioBox');if(!box)return;
  box.innerHTML=`<div class="err">⚠️ ${esc(msg)}<div class="row"><button id="retryBtn">🔁 حاول تاني</button><button id="skipBtn">⏭️ تخطَّ هذا المقطع</button></div></div>`;
  document.getElementById('retryBtn').onclick=()=>{box.innerHTML='';retry()};
  document.getElementById('skipBtn').onclick=()=>{box.innerHTML='';nextClip()};
}
function playClips(clips){clipQueue=[...clips];clipTotal=clips.length;clipDone=0;nextClip()}
function nextClip(){
  const box=document.getElementById('audioBox');
  const k=clipQueue.shift();
  if(!k){if(box)box.innerHTML='<div class="lesson">🎉 خلص الصوت! أحسنت يا بطل ⭐</div>';return}
  clipDone++;
  if(box)box.innerHTML=`<div class="lesson">🔊 جاري التشغيل… مقطع ${clipDone} من ${clipTotal}</div>`;
  audio.src='audio/'+k;audio.onended=nextClip;
  audio.onerror=()=>audioError('ما قدرنا نشغّل المقطع '+k+' — يمكن النت ضعيف أو الملف ما نزل بعد.',()=>{clipQueue.unshift(k);clipDone--;nextClip()});
  audio.play().catch(e=>audioError('الصوت ما اشتغل ('+k+'): '+e.message,()=>{clipQueue.unshift(k);clipDone--;nextClip()}));
}
function home(push=true){
  const lastId=localStorage.getItem('hero-last');const last=lastId&&byId[lastId];
  const nextUndone=flat.find(f=>!stars[f.l.id]);
  const cont=last||nextUndone;
  app.innerHTML=`<h2>يلا يا بطل! اختر مادتك 🚀</h2><div class="row"><button class="big" style="flex:1" onclick="mathLab()">🧑‍🎓 منصة التعلم الذاتي — رياضيات</button><button class="big" style="flex:1" onclick="lettersHome()">🔤 الحروف عربي وإنجليزي</button></div><p class="star">⭐ أنجزت ${Object.keys(stars).length} من ${D.totals.lessons} درساً</p>
  ${cont?`<button class="big" style="width:100%" onclick="lessonById('${cont.l.id}')">▶️ أكمل من حيث وقفت: ${esc(cont.s.title)} — ${esc(cont.l.title)}</button>`:''}
  <div class="grid" style="margin-top:12px">${D.subjects.map((s,i)=>{const n=s.units.reduce((a,u)=>a+u.lessons.length,0);const done=s.units.reduce((a,u)=>a+u.lessons.filter(l=>stars[l.id]).length,0);
    return `<button class="card" onclick="subject(${i})">${s.emoji}<br>${esc(s.title)}<br><span class="meta">${done}/${n} درساً ⭐</span></button>`}).join('')}</div>`;
  if(push)stack=[()=>home(false)];
}
window.subject=function(i){stopAudio();const s=D.subjects[i];
  go(()=>{app.innerHTML=`<h2>${s.emoji} ${esc(s.title)}</h2>`+(s.id==='g4-math'?'<div class="row"><button class="big" onclick="mathLab()">🧮 العداد والأدوات وجداول الضرب والعمليات المطولة</button></div>':'')+s.units.map((u,ui)=>
   `<h3>${esc(u.label)}: ${esc(u.title)}${u.page?' <span class="meta">(صفحة '+u.page+')</span>':''}</h3><div class="grid">`+
   u.lessons.map((l,li)=>`<button class="card" onclick="lesson(${i},${ui},${li})">${stars[l.id]?'⭐ ':''}${esc(l.label?l.label+' — ':'')}${esc(l.title)}${l.clips&&l.clips.length?' 🔊':''}</button>`).join('')+'</div>').join('')});
};
window.lessonById=id=>{const f=byId[id];if(f)lesson(f.si,f.ui,f.li)};
window.lesson=async function(si,ui,li){stopAudio();const s=D.subjects[si],u=s.units[ui],l=u.lessons[li];
  localStorage.setItem('hero-last',l.id);
  const idx=flat.findIndex(f=>f.l.id===l.id);
  const prev=flat[idx-1]&&flat[idx-1].si===si?flat[idx-1]:null;
  const nxt=flat[idx+1]&&flat[idx+1].si===si?flat[idx+1]:null;
  const mine=await voiceGet(l.id);
  const hasClips=l.clips&&l.clips.length;
  go(()=>{app.innerHTML=`<h2>🦸 ${esc(l.label?l.label+' — ':'')}${esc(l.title)}</h2>
  <p class="meta">${esc(s.title)} • ${esc(u.label)}: ${esc(u.title)}${l.page?' • صفحة الكتاب '+l.page:''}${l.kind?' • '+esc(l.kind):''}</p>
  <div class="lesson">${l.quran?'🕌 سورة من القرآن الكريم — الصوت بصوت قارئ رسمي فقط ('+esc(l.reciter)+')، أبداً لا صوت مولّد.':(l.text?esc(l.text):'📖 هذا الدرس من كتابك بترتيبه وصفحة '+ (l.page||'') +' — نصه وصوته يُبنيان في الدورات الجاية، ما اخترعنا نصاً. افتح كتابك على الصفحة واقرأ بصوت عالٍ يا بطل!')}</div>
  <div class="row"><button class="big" id="playBtn">${mine?'▶️ اسمع صوت فارس':(l.quran?'▶️ اسمع التلاوة (قارئ رسمي)':'▶️ اسمع الدرس بحماس!')}</button>
  <button class="big" id="stopBtn">⏹️ وقّف</button>
  <button class="big" id="voiceBtn">🎙️ صوت فارس</button>
  <button class="big" id="doneBtn">✅ أنجزت الدرس</button></div>
  <div id="audioBox">${mine?'<div class="lesson">🎙️ عندك تسجيل بصوت فارس لهذا الدرس — وهو يغلب الصوت المولّد ✅</div>':(!hasClips?'<div class="err">🔇 صوت هذا الدرس لسه ما جاهز — ما في صوت صامت مخفي، دي الحقيقة. سجّل صوت فارس من زر 🎙️ أو اقرأ من الكتاب.</div>':'')}</div>
  ${s.id==='g4-math'?`<div class="row"><button class="big" onclick="guidedMath('${l.id}')">🧑‍🎓 اتعلم براك خطوة خطوة</button><button class="big" onclick="mathLab()">🧮 أدوات الرياضيات</button></div>`:''}<div class="row"><button class="big" onclick="bookPages('${l.id}')">📖 صفحات الكتاب الأصلية${l.pdf&&l.pdf.length?' ('+l.pdf.length+')':''}</button><button class="big" onclick="readMyself('${l.id}')">📖 أقرأ برايي</button><button class="big" onclick="readFarissVoice('${l.id}')">🎙️ أقرأ بصوت فارس</button></div><div id="voiceBox"></div>
  <div class="navrow">${prev?`<button onclick="lesson(${prev.si},${prev.ui},${prev.li})">⬅️ الدرس السابق</button>`:''}
  <button onclick="subject(${si})">📚 كل دروس المادة</button>
  ${nxt?`<button onclick="lesson(${nxt.si},${nxt.ui},${nxt.li})">الدرس التالي ➡️</button>`:'<button onclick="home()">🏠 خلصت المادة! الرئيسية</button>'}</div>`;
  document.getElementById('playBtn').onclick=async()=>{
    const m=await voiceGet(l.id);
    if(m){stopAudio();audio.src=URL.createObjectURL(m);audio.onended=null;
      audio.onerror=()=>audioError('تسجيل فارس ما اشتغل على الجهاز ده.',()=>document.getElementById('playBtn').click());
      audio.play().catch(e=>audioError('تسجيل فارس ما اشتغل: '+e.message,()=>document.getElementById('playBtn').click()));
      document.getElementById('audioBox').innerHTML='<div class="lesson">🎙️ جاري تشغيل صوت فارس…</div>';return}
    if(!hasClips){document.getElementById('audioBox').innerHTML='<div class="err">🔇 ما في صوت جاهز للدرس ده لسه — ظاهر قدامك ما مخفي. سجّل صوت فارس أو اقرأ من صفحة الكتاب '+(l.page||'')+'.</div>';return}
    playClips(l.clips)};
  document.getElementById('stopBtn').onclick=()=>{stopAudio();document.getElementById('audioBox').innerHTML='<div class="lesson">⏹️ وقفنا الصوت.</div>'};
  document.getElementById('doneBtn').onclick=()=>{stars[l.id]=1;saveStars();showBanner('رائع يا بطل! ⭐ نجمة جديدة في '+l.title,'update');setTimeout(()=>showBanner(''),3500);if(nxt)lesson(nxt.si,nxt.ui,nxt.li);else home()};
  document.getElementById('voiceBtn').onclick=()=>requireParent(()=>voicePanel(l));
  });
};
async function voicePanel(l){const box=document.getElementById('voiceBox');if(!box)return;const mine=await voiceGet(l.id);
  box.innerHTML=`<div class="lesson"><b>🎙️ صوت فارس لهذا الدرس</b><br>${mine?'عندك تسجيل محفوظ ويغلب الصوت المولّد ✅':'لا تسجيل بعد — سجّل أو ارفع ملفاً وسيغلب الصوت المولّد.'}
  <div class="row"><button id="recBtn">⏺️ سجّل الآن</button><label class="big" style="background:#facc15;border-radius:16px;padding:18px 24px;font-weight:800;cursor:pointer">📁 ارفع ملف صوت<input type="file" accept="audio/*" id="up" hidden></label>
  ${mine?'<button id="delBtn">🗑️ احذف تسجيلي</button>':''}</div><p id="recState"></p></div>`;
  let rec,chunks=[];
  document.getElementById('recBtn').onclick=async e=>{
    if(rec&&rec.state==='recording'){rec.stop();return}
    try{
      const stream=await navigator.mediaDevices.getUserMedia({audio:true});rec=new MediaRecorder(stream);chunks=[];
      rec.ondataavailable=x=>chunks.push(x.data);
      rec.onstop=async()=>{await voiceSet(l.id,new Blob(chunks,{type:rec.mimeType}));stream.getTracks().forEach(t=>t.stop());showBanner('اتحفظ صوتك يا فارس ✅ ويغلب المولّد في الدرس ده','update');setTimeout(()=>showBanner(''),3500);voicePanel(l)};
      rec.start();e.target.textContent='⏹️ أوقف التسجيل';document.getElementById('recState').textContent='جاري التسجيل…';
    }catch(err){document.getElementById('recState').innerHTML='<span class="err">⚠️ الميكروفون ما اشتغل: '+esc(err.message)+' — ارفع ملف صوت بدل التسجيل.</span>'}};
  document.getElementById('up').onchange=async e=>{if(e.target.files[0]){await voiceSet(l.id,e.target.files[0]);showBanner('اتحفظ صوتك يا فارس ✅','update');setTimeout(()=>showBanner(''),3500);voicePanel(l)}};
  const del=document.getElementById('delBtn');if(del)del.onclick=async()=>{await voiceDel(l.id);voicePanel(l)};
}
document.getElementById('parentBtn').onclick=()=>requireParent(async()=>{
  let mine=0;for(const f of flat)if(await voiceGet(f.l.id))mine++;
  const withAudio=flat.filter(f=>f.l.clips&&f.l.clips.length).length;
  let audit='';try{const r=await fetch('source-audit.json');if(r.ok){const a=await r.json();audit=`\nتدقيق المصادر صفحة صفحة: ${a.totals.pages} صفحة، عنوان الدرس في صفحته ${a.totals.on_page}/${a.totals.lessons}، قريباً ${a.totals.nearby}، غير موجود بالنص المستخرج ${a.totals.not_found} (موثقة في source-audit.json)`}}catch(e){}
  go(()=>{app.innerHTML=`<h2>🔒 لوحة الأب</h2><div class="lesson">الكتب: ${D.totals.books} — الوحدات: ${D.totals.units} — الدروس بترتيب الكتاب: ${D.totals.lessons}
دروس منجزة: ${Object.keys(stars).length} من ${D.totals.lessons}
دروس بصوت جاهز: ${withAudio} (منها القرآن ${flat.filter(f=>f.l.quran).length} سور، ${D.totals.quranClips} مقطع آية بقارئ رسمي فقط)
صفحات PDF مرتبطة بدروسها: ${D.totals.pages||0} صفحة من ${D.totals.books} كتب (صورة الصفحة أو نصها في كل درس)
دروس بصوت فارس (يغلب المولّد): ${mine}
دروس لسه بلا صوت: ${D.totals.lessons-withAudio} — ظاهرة للطفل برسالة واضحة، لا صمت مخفي
القرآن: قارئ رسمي فقط، أبداً لا صوت مولّد.${esc(audit)}
إصدار ${D.version} بناء ${D.build} تجريبي — القبول بتجربة فارس ولعب الطفل</div>
<div class="row"><button id="lockBtn">🔒 اقفل لوحة الأب</button><button id="resetPin">غيّر الرقم السري</button></div>`;
  document.getElementById('lockBtn').onclick=()=>{parentUnlocked=false;home()};
  document.getElementById('resetPin').onclick=()=>{localStorage.removeItem('hero-parent-pin');parentUnlocked=false;requireParent(()=>document.getElementById('parentBtn').click())};
  });
});
home();
if('serviceWorker' in navigator){
  navigator.serviceWorker.register('sw.js').then(reg=>{
    reg.addEventListener('updatefound',()=>{const w=reg.installing;if(!w)return;
      w.addEventListener('statechange',()=>{if(w.state==='installed'&&navigator.serviceWorker.controller){
        banner.innerHTML='✨ وصل تحديث جديد! <button onclick="location.reload()">حدّث الآن</button>';banner.className='update';banner.hidden=false}})});
  }).catch(e=>showBanner('⚠️ وضع عدم الاتصال ما اشتغل: '+e.message));
}
