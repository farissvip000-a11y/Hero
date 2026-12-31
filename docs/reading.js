// Reading modes: أقرأ برايي (word-by-word self reading) + أقرأ بصوت فارس (his recording first).
(function(){
const app=document.getElementById('app');
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function lessonText(l){return (l.text&&l.text.trim())?l.text.trim():''}
window.readMyself=function(id){const f=byId[id],l=f.l;const text=lessonText(l);
 if(!text){go(()=>{app.innerHTML=`<h2>📖 أقرأ برايي — ${esc(l.title)}</h2><div class="lesson">نص هذا الدرس لسه ما مكتوب هنا بصدق — افتح صفحة الكتاب ${l.page} واقرأ منها بصوت عالٍ، أو سجّل صوت فارس للدرس.${l.id.startsWith('m')?`<div class="row"><button class="big" onclick="bookPages('${id}')">📖 صفحات الكتاب الأصلية</button></div>`:''}</div>`});return}
 const words=text.split(/\s+/);let i=0,hidden=false;
 function render(){go(()=>{app.innerHTML=`<h2>📖 أقرأ برايي — ${esc(l.title)}</h2>
 <p class="meta">اضغط «الكلمة البعدها» واقرأ كل كلمة بصوت عالٍ براك. كلمة ${Math.min(i+1,words.length)} من ${words.length}</p>
 <div class="lesson" style="font-size:30px;line-height:2.2">${words.map((w,j)=>`<span style="${j===i?'background:#facc15;border-radius:8px;padding:2px 6px':j<i?'opacity:.55':''}">${hidden&&j>i?'•••':esc(w)}</span>`).join(' ')}</div>
 <div class="row"><button class="big" id="rmNext">الكلمة البعدها ➡️</button><button class="big" id="rmHide">${hidden?'👀 أظهر النص':'🙈 أخفي الجاي'}</button><button class="big" id="rmRestart">🔁 من الأول</button></div>
 <div id="rmMsg"></div>`},false);
  document.getElementById('rmNext').onclick=()=>{if(i<words.length-1){i++;render()}else{document.getElementById('rmMsg').innerHTML='<div class="lesson">🎉 خلصت القراءة براك يا بطل! ⭐</div>';stars[id]=1;saveStars()}};
  document.getElementById('rmHide').onclick=()=>{hidden=!hidden;render()};
  document.getElementById('rmRestart').onclick=()=>{i=0;render()}}
 render()};
window.readFarissVoice=async function(id){const f=byId[id],l=f.l;const mine=await voiceGet(id);
 go(()=>{app.innerHTML=`<h2>🎙️ أقرأ بصوت فارس — ${esc(l.title)}</h2>
 <div class="lesson">${mine?'عندك تسجيل بصوت فارس لهذا الدرس ✅ اسمع وردّد وراه كلمة كلمة.':'لسه ما في تسجيل بصوت فارس لهذا الدرس. سجّل من زر «🎙️ صوت فارس» في الدرس وحيغلب أي صوت تاني.'}
 <div class="row"><button class="big" id="rfPlay">${mine?'▶️ اسمع صوت فارس':'▶️ اسمع الصوت الجاهز مؤقتاً'}</button><button class="big" onclick="lessonById('${id}')">↩️ ارجع للدرس وسجّل</button></div>
 <div id="rfMsg"></div>${lessonText(l)?`<div class="lesson" style="margin-top:10px">${esc(lessonText(l))}</div>`:''}</div>`});
 document.getElementById('rfPlay').onclick=async()=>{const m=await voiceGet(id);
  if(m){stopAudio();audio.src=URL.createObjectURL(m);audio.onended=null;audio.play().catch(e=>document.getElementById('rfMsg').innerHTML='<div class="err">التسجيل ما اشتغل: '+esc(e.message)+'</div>');return}
  if(l.clips&&l.clips.length){document.getElementById('rfMsg').innerHTML='<div class="lesson">ده الصوت المولّد مؤقتاً لحدي ما فارس يسجل — ظاهر ما مخفي.</div>';const b=document.getElementById('audioBox');playClips(l.clips)}
  else document.getElementById('rfMsg').innerHTML='<div class="err">🔇 ما في صوت جاهز للدرس ده لسه.</div>'}};
})();
