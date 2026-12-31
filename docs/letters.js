// Letters: Arabic + English, pictures, harakat, animation, sound (device voice labeled; Fariss recording overrides).
(function(){
const app=document.getElementById('app');
const AR=[['ا','أَسَد','🦁'],['ب','بَطَّة','🦆'],['ت','تُفَّاح','🍎'],['ث','ثَعْلَب','🦊'],['ج','جَمَل','🐪'],['ح','حِصَان','🐴'],['خ','خُبْز','🍞'],['د','دَجَاجَة','🐔'],['ذ','ذِئْب','🐺'],['ر','رَجُل','🧑'],['ز','زَرَافَة','🦒'],['س','سَمَكَة','🐟'],['ش','شَمْس','☀️'],['ص','صَقْر','🦅'],['ض','ضِفْدَع','🐸'],['ط','طَائِرَة','✈️'],['ظ','ظَبْي','🦌'],['ع','عِنَب','🍇'],['غ','غَيْمَة','☁️'],['ف','فِيل','🐘'],['ق','قَمَر','🌙'],['ك','كِتَاب','📖'],['ل','لَيْمُون','🍋'],['م','مَوْز','🍌'],['ن','نَجْمَة','⭐'],['ه','هِلَال','🌙'],['و','وَرْدَة','🌹'],['ي','يَد','✋']];
const EN=[['A','Apple','🍎'],['B','Ball','⚽'],['C','Cat','🐱'],['D','Dog','🐶'],['E','Egg','🥚'],['F','Fish','🐟'],['G','Goat','🐐'],['H','Hat','🎩'],['I','Ice','🧊'],['J','Juice','🧃'],['K','Kite','🪁'],['L','Lion','🦁'],['M','Moon','🌙'],['N','Nose','👃'],['O','Orange','🍊'],['P','Pen','🖊️'],['Q','Queen','👸'],['R','Rabbit','🐰'],['S','Sun','☀️'],['T','Tree','🌳'],['U','Umbrella','☂️'],['V','Violin','🎻'],['W','Water','💧'],['X','Box','📦'],['Y','Yellow','💛'],['Z','Zebra','🦓']];
function speak(text,lang){try{const u=new SpeechSynthesisUtterance(text);u.lang=lang;u.rate=.75;u.pitch=1.15;speechSynthesis.cancel();speechSynthesis.speak(u)}catch(e){}}
window.lettersHome=function(){go(()=>{app.innerHTML=`<h2>🔤 الحروف بصوت وصور وحركات</h2>
 <div class="lesson">اضغط أي حرف: يكبر ويتحرك وتسمع صوته وتشوف صورته وكلمته. العربية بالحركات: فتحة َ ضمة ُ كسرة ِ سكون ْ شدة ّ.
 <br><span class="meta">الصوت الحالي صوت الجهاز مؤقتاً لحدي ما فارس يسجل صوته أو يعتمد مصدراً مسجلاً — ما بنخفي الحقيقة.</span></div>
 <h3>الحروف العربية</h3><div class="grid">${AR.map((x,i)=>`<button class="card lettercard" onclick="letterAr(${i})"><span class="bigletter">${x[0]}</span><br>${x[2]} ${x[1]}</button>`).join('')}</div>
 <h3>English Letters</h3><div class="grid" dir="ltr">${EN.map((x,i)=>`<button class="card lettercard" onclick="letterEn(${i})"><span class="bigletter">${x[0]} ${x[0].toLowerCase()}</span><br>${x[2]} ${x[1]}</button>`).join('')}</div>`})};
window.letterAr=function(i){const [ch,word,pic]=AR[i];const forms=[ch+'َ',ch+'ُ',ch+'ِ',ch+'ْ',ch+'َّ'];
 go(()=>{app.innerHTML=`<div class="lesson" style="text-align:center"><div class="dancingletters">${ch}</div><div style="font-size:90px" class="bouncepic">${pic}</div>
 <div class="bignum">${word}</div><p>الحرف <b>${ch}</b> في كلمة <b>${word}</b></p>
 <h3>الحركات</h3><div class="row" style="justify-content:center">${forms.map(f=>`<button class="big" onclick="speakAr('${f}')">${f} 🔊</button>`).join('')}</div>
 <div class="row" style="justify-content:center"><button class="big" onclick="speakAr('${ch}، ${word}')">🔊 اسمع الحرف والكلمة</button>
 <button class="big" onclick="letterAr(${(i+1)%28})">الحرف البعده ➡️</button><button class="big" onclick="lettersHome()">🔤 كل الحروف</button></div>
 <p class="meta">ردد بصوت عالٍ ثلاث مرات يا بطل، وارسم الحرف في الهواء بإصبعك ✍️</p></div>`});
 speak(ch+'، '+word,'ar-SA')};
window.speakAr=t=>speak(t,'ar-SA');
window.letterEn=function(i){const [ch,word,pic]=EN[i];
 go(()=>{app.innerHTML=`<div class="lesson" style="text-align:center" dir="ltr"><div class="dancingletters">${ch} ${ch.toLowerCase()}</div><div style="font-size:90px" class="bouncepic">${pic}</div>
 <div class="bignum">${word}</div><p>Letter <b>${ch}</b> is for <b>${word}</b></p>
 <div class="row" style="justify-content:center"><button class="big" onclick="speakEn('${ch}. ${word}. ${ch} is for ${word}')">🔊 Listen</button>
 <button class="big" onclick="letterEn(${(i+1)%26})">Next letter ➡️</button><button class="big" onclick="lettersHome()">🔤 All letters</button></div>
 <p class="meta">Say it out loud three times, hero! ✍️</p></div>`});
 speak(ch+'. '+word,'en-US')};
window.speakEn=t=>speak(t,'en-US');
})();
