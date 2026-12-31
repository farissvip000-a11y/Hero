const D=window.HERO_DATA,app=document.getElementById('app');
document.getElementById('ver').textContent='إصدار '+D.version+' تجريبي — بناء '+D.build;
const stars=JSON.parse(localStorage.getItem('hero-stars')||'{}');
function saveStars(){localStorage.setItem('hero-stars',JSON.stringify(stars))}
function el(html){app.innerHTML=html}
// IndexedDB for Fariss voice per lesson (overrides generated)
function db(){return new Promise((res,rej)=>{const r=indexedDB.open('hero-voice',1);r.onupgradeneeded=()=>r.result.createObjectStore('v');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
async function voiceGet(id){const d=await db();return new Promise(res=>{const q=d.transaction('v').objectStore('v').get(id);q.onsuccess=()=>res(q.result||null);q.onerror=()=>res(null)})}
async function voiceSet(id,blob){const d=await db();return new Promise(res=>{const q=d.transaction('v','readwrite').objectStore('v').put(blob,id);q.onsuccess=()=>res(1)})}
async function voiceDel(id){const d=await db();return new Promise(res=>{const q=d.transaction('v','readwrite').objectStore('v').delete(id);q.onsuccess=()=>res(1)})}
let audio=new Audio(),clipQueue=[];
function playClips(clips){clipQueue=[...clips];nextClip()}
function nextClip(){const k=clipQueue.shift();if(!k)return;audio.src='audio/'+k+'.ogg';audio.onended=nextClip;audio.play().catch(()=>nextClip())}
function home(){el('<h2>يلا يا بطل! اختر مادتك 🚀</h2><p class="star">⭐ '+Object.keys(stars).length+' درساً أنجزته</p><div class="grid">'+D.subjects.map((s,i)=>`<button class="card" onclick="subject(${i})">${s.emoji}<br>${s.title}</button>`).join('')+'</div>')}
window.subject=function(i){const s=D.subjects[i];if(!s.units.length){el(`<h2>${s.emoji} ${s.title}</h2><div class="lesson">${s.coming}</div>`);return}
 el(`<h2>${s.emoji} ${s.title}</h2>`+s.units.map((u,ui)=>`<h3>${u.emoji} ${u.title}</h3><div class="grid">`+u.lessons.map((l,li)=>`<button class="card" onclick="lesson(${i},${ui},${li})">${stars[l.id]?'⭐ ':''}${l.title}</button>`).join('')+'</div>').join(''))};
window.lesson=async function(si,ui,li){const l=D.subjects[si].units[ui].lessons[li];const mine=await voiceGet(l.id);
 el(`<h2>🦸 ${l.title}</h2><div class="lesson">${l.text||'درس من كتابك يا بطل، اسمعه وكرر بصوت عالٍ!'}</div>
 <div class="row"><button class="big" id="playBtn">${mine?'▶️ اسمع صوت فارس':'▶️ اسمع الدرس بحماس!'}</button>
 <button class="big" id="voiceBtn">🎙️ صوتي</button>
 <button class="big" id="doneBtn">✅ أنجزت الدرس</button></div>
 <div id="voiceBox"></div>`);
 document.getElementById('playBtn').onclick=async()=>{const m=await voiceGet(l.id);if(m){audio.src=URL.createObjectURL(m);audio.play()}else playClips(l.clips)};
 document.getElementById('doneBtn').onclick=()=>{stars[l.id]=1;saveStars();alert('رائع يا بطل! ⭐ نجمة جديدة');home()};
 document.getElementById('voiceBtn').onclick=()=>voicePanel(l)};
async function voicePanel(l){const box=document.getElementById('voiceBox');const mine=await voiceGet(l.id);
 box.innerHTML=`<div class="lesson"><b>🎙️ صوت فارس لهذا الدرس</b><br>${mine?'عندك تسجيل محفوظ ويغلب الصوت المولّد ✅':'لا تسجيل بعد — سجّل أو ارفع ملفاً وسيغلب الصوت المولّد.'}
 <div class="row"><button id="recBtn">⏺️ سجّل الآن</button><label><button>📁 ارفع ملف صوت</button><input type="file" accept="audio/*" id="up" hidden></label>
 ${mine?'<button id="delBtn">🗑️ احذف تسجيلي</button>':''}</div><p id="recState"></p></div>`;
 let rec,chunks=[];
 document.getElementById('recBtn').onclick=async e=>{if(rec&&rec.state==='recording'){rec.stop();return}
  const stream=await navigator.mediaDevices.getUserMedia({audio:true});rec=new MediaRecorder(stream);chunks=[];
  rec.ondataavailable=x=>chunks.push(x.data);rec.onstop=async()=>{await voiceSet(l.id,new Blob(chunks,{type:rec.mimeType}));stream.getTracks().forEach(t=>t.stop());alert('اتحفظ صوتك يا فارس ✅');voicePanel(l)};
  rec.start();e.target.textContent='⏹️ أوقف التسجيل';document.getElementById('recState').textContent='جاري التسجيل...'};
 document.getElementById('up').onchange=async e=>{if(e.target.files[0]){await voiceSet(l.id,e.target.files[0]);alert('اتحفظ صوتك يا فارس ✅');voicePanel(l)}};
 const del=document.getElementById('delBtn');if(del)del.onclick=async()=>{await voiceDel(l.id);voicePanel(l)}};
document.getElementById('homeBtn').onclick=home;
document.getElementById('parentBtn').onclick=async()=>{let mine=0,total=0;for(const s of D.subjects)for(const u of s.units)for(const l of u.lessons){total++;if(await voiceGet(l.id))mine++}
 el(`<h2>👨‍👩‍👦 لوحة الأب</h2><div class="lesson">دروس منجزة: ${Object.keys(stars).length} من ${total}\nدروس بصوت فارس: ${mine}\nدروس بالصوت المولّد الحماسي: ${total-mine} (بانتظار سماع فارس واعتماده)\nالقرآن: قارئ رسمي فقط، أبداً لا صوت مولّد.\nإصدار ${D.version} بناء ${D.build} تجريبي</div>`)};
home();
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js');
