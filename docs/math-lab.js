// Heroes self-learning math platform: deep interactive lessons, tools, tables, long operations.
// Original practice numbers; textbook page images carry the book's original text/pictures.
(function(){
const app=document.getElementById('app');
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const mastery=JSON.parse(localStorage.getItem('hero-mastery')||'{}');
const saveM=()=>localStorage.setItem('hero-mastery',JSON.stringify(mastery));
const gcd=(a,b)=>b?gcd(b,a%b):a, lcm=(a,b)=>a*b/gcd(a,b);
const isPrime=n=>{if(n<2)return false;for(let i=2;i*i<=n;i++)if(n%i===0)return false;return true};
function factors(n){let r=[],d=2;while(n>1){while(n%d===0){r.push(d);n/=d}d++}return r}
function seedRand(seed){let x=seed;return()=>{x=(x*1103515245+12345)%2147483648;return x/2147483648}}
function mathLessons(){const s=D.subjects.find(x=>x.id==='g4-math');let out=[];s.units.forEach(u=>u.lessons.forEach(l=>out.push({u,l})));return out}
function lessonPages(l){const all=mathLessons().map(x=>x.l);const i=all.findIndex(x=>x.id===l.id);const next=all[i+1];let end=next?next.page-1:113;end=Math.min(end,l.page+3,113);let p=[];for(let n=l.page;n<=end;n++)p.push(n);return p}
window.bookPages=function(id){const f=byId[id];const pages=lessonPages(f.l);
 go(()=>{app.innerHTML=`<h2>📖 صفحات الكتاب الأصلية</h2><p class="meta">${esc(f.l.title)} — النص والصور كما في الكتاب تماماً، صفحة ${pages[0]}${pages.length>1?' إلى '+pages[pages.length-1]:''}. اضغط الصورة لتكبيرها.</p>`+
 pages.map(p=>`<div class="lesson" style="margin:12px 0"><b>صفحة ${p}</b><br><img loading="lazy" src="math-pages/p${String(p).padStart(3,'0')}.webp" alt="صفحة ${p} من كتاب الرياضيات" style="width:100%;border-radius:12px;cursor:zoom-in" onclick="this.style.width=this.style.width==='200%'?'100%':'200%'"></div>`).join('')+
 `<div class="navrow"><button onclick="guidedMath('${id}')">🧑‍🎓 اتعلم الدرس براك خطوة خطوة</button><button onclick="lessonById('${id}')">↩️ ارجع للدرس</button></div>`})};

// ---------- interactive tools ----------
const TOOLS=[
 ['abacus','🧮 العداد','خرزات القيمة المكانية: آحاد إلى ملايين'],
 ['tables','✖️ جداول الضرب ١–١٢','الجداول كلها + تدريب فوري'],
 ['ops','➕➖✖️➗ العمليات المطولة','جمع وطرح وضرب وقسمة خطوة خطوة'],
 ['numberline','📏 خط الأعداد والكسور','حرّك الكسر وشوف مكانه'],
 ['ruler','📐 المسطرة','قيس القطعة بالسنتيمتر والمليمتر'],
 ['protractor','🌙 المنقلة','قيس الزاوية وارسمها بالدرجات'],
 ['shapes','🔺 مثلث الرسم والأشكال','مثلث ومستطيل ومربع ومتوازي أضلاع'],
 ['compass','🧭 الفرجار والدائرة','نصف القطر والقطر والمحيط'],
 ['capacity','🫗 السعة والمكاييل','لتر ومليلتر وكيلة وربع وملوة'],
 ['ratio','⚖️ النسبة','قارن كميتين واختصر'],
 ['factors','🌳 العوامل والقواسم','تحليل وق.م.أ وم.م.أ'],
];
window.mathLab=function(){go(()=>{app.innerHTML=`<h2>🧑‍🎓 منصة التعلم الذاتي — الرياضيات</h2>
 <div class="lesson">يا بطل، هنا تتعلم براك: اختر أداة والعب بها، أو ادخل أي درس رياضيات واضغط «اتعلم براك» — شرح عميق خطوة خطوة، مثال محلول، ثم تدريب فوري متدرج بتصحيح لحظي. ما محتاج معلم! 💪</div>
 <div class="grid" style="margin-top:12px">${TOOLS.map(t=>`<button class="card" onclick="mathTool('${t[0]}')">${t[1]}<br><span class="meta">${t[2]}</span></button>`).join('')}</div>
 <h3>🛤️ مسار الدروس بترتيب الكتاب</h3>${D.subjects.find(s=>s.id==='g4-math').units.map(u=>`<div class="lesson" style="margin:8px 0"><b>${esc(u.label)}: ${esc(u.title)}</b><br>${u.lessons.map(l=>`<button style="margin:4px" onclick="guidedMath('${l.id}')">${mastery[l.id]?'⭐ ':''}${esc(l.title)}</button>`).join('')}</div>`).join('')}`})};
window.mathTool=function(name){({abacus,tables,ops,numberline,ruler,protractor,shapes,compass,capacity,ratio,factors:factorsTool}[name]||mathLab)()};
function toolShell(title,body){go(()=>{app.innerHTML=`<h2>${title}</h2>${body}<div class="navrow"><button onclick="mathLab()">🧮 كل الأدوات</button><button onclick="home()">🏠 الرئيسية</button></div>`})}

// Abacus
let ab=[0,0,0,0,0,0,0];const ABN=['آحاد','عشرات','مئات','ألوف','عشرات ألوف','مئات ألوف','ملايين'];
function abacus(){const val=ab.reduce((a,d,i)=>a+d*10**i,0);
 toolShell('🧮 العداد — القيمة المكانية',`<div class="lesson">اضغط ➕ و➖ تحت كل عمود وحرّك الخرزات. كل ١٠ خرزات في عمود تساوي خرزة واحدة في العمود البعده!
 <div class="abacus">${[...ab].reverse().map((d,ri)=>{const i=6-ri;return `<div class="abcol"><b>${ABN[i]}</b><div class="beads">${'🔴'.repeat(d)}${'⚪'.repeat(9-d)}</div><div class="abnum">${d}</div><button onclick="abCh(${i},1)">➕</button><button onclick="abCh(${i},-1)">➖</button></div>`}).join('')}</div>
 <div class="bignum" dir="ltr">${val.toLocaleString('en')}</div>
 <div class="row"><button class="big" onclick="abSet(0)">صفّر</button><button class="big" onclick="abChallenge()">🎯 تحدٍّ: اصنع عدداً</button></div><div id="abMsg"></div></div>`)}
window.abCh=(i,d)=>{ab[i]=Math.max(0,Math.min(9,ab[i]+d));abacus()};
window.abSet=v=>{ab=[0,0,0,0,0,0,0];abacus()};
let abTarget=null;
window.abChallenge=()=>{abTarget=Math.floor(Math.random()*900000)+1000;document.getElementById('abMsg').innerHTML=`<div class="lesson">🎯 اصنع العدد <b dir="ltr">${abTarget.toLocaleString('en')}</b> بالخرزات ثم اضغط <button onclick="abCheck()">تحقق ✅</button></div>`};
window.abCheck=()=>{const v=ab.reduce((a,d,i)=>a+d*10**i,0);document.getElementById('abMsg').innerHTML=v===abTarget?'<div class="lesson">🎉 صحيح يا بطل! ⭐</div>':`<div class="err">لسه… عددك الآن <span dir="ltr">${v.toLocaleString('en')}</span> والمطلوب <span dir="ltr">${abTarget.toLocaleString('en')}</span>. قارن خانة خانة من اليمين.</div>`};

// Multiplication tables 1..12 full + practice
function tables(){toolShell('✖️ جداول الضرب كلها لحدي ١٢',`<div class="lesson">اضغط أي جدول يفتح كاملاً من ١ إلى ١٢، وبعدها درّب نفسك فوراً.</div>
 <div class="grid">${Array.from({length:12},(_,i)=>`<button class="card" onclick="oneTable(${i+1})">جدول ${i+1}</button>`).join('')}</div>
 <div id="tblBox"></div><div class="lesson" style="margin-top:12px"><b>🎯 تدريب فوري</b><div id="tblQ"></div></div>`);
 tblNew();}
window.oneTable=n=>{document.getElementById('tblBox').innerHTML=`<div class="lesson"><b>جدول ${n}</b><div class="tblgrid">${Array.from({length:12},(_,i)=>`<span dir="ltr">${n} × ${i+1} = <b>${n*(i+1)}</b></span>`).join('')}</div>
 💡 حيلة: ${n}×٦ هي نصف ${n}×١٢، و${n}×٩ = ${n}×١٠ ناقص ${n}.</div>`};
let tblA=0;
window.tblNew=()=>{const a=2+Math.floor(Math.random()*11),b=2+Math.floor(Math.random()*11);tblA=a*b;
 document.getElementById('tblQ').innerHTML=`<span class="bignum" dir="ltr">${a} × ${b} = ؟</span><div class="row"><input id="tblIn" inputmode="numeric" class="ansin"><button class="big" onclick="tblCheck(${a},${b})">تحقق</button></div><div id="tblMsg"></div>`};
window.tblCheck=(a,b)=>{const v=+document.getElementById('tblIn').value;
 document.getElementById('tblMsg').innerHTML=v===tblA?`🎉 صحيح! ${a}×${b}=${tblA} ⭐ <button onclick="tblNew()">سؤال جديد</button>`:`<div class="err">قريب! فكّر: ${a}×${b} يعني ${a} مكررة ${b} مرات، أو ${a}×${b-1}=${a*(b-1)} وزيد ${a}. حاول تاني.</div>`};

// Long operations paths
const OPS={
 add:{t:'➕ الجمع المطول',stages:[['جمع بدون حمل','اجمع الآحاد مع الآحاد والعشرات مع العشرات. مثال: ٣٤+٢٥: آحاد ٤+٥=٩، عشرات ٣+٢=٥، الناتج ٥٩.'],['جمع بالحمل','إذا زاد مجموع الآحاد عن ٩ احمل العشرة للعشرات. مثال: ٤٧+٣٨: آحاد ٧+٨=١٥ نكتب ٥ ونحمل ١، عشرات ٤+٣+١=٨، الناتج ٨٥.'],['جمع أعداد كبيرة','رتّب الخانات عمودياً واجمع من اليمين خانة خانة مع الحمل. مثال: ٤٥٦+٢٧٨=٧٣٤.']]},
 sub:{t:'➖ الطرح المطول',stages:[['طرح بدون استلاف','اطرح الآحاد من الآحاد والعشرات من العشرات. مثال: ٥٩−٢٥=٣٤.'],['طرح بالاستلاف','إذا كان آحاد الأعلى أصغر، استلف عشرة من العشرات. مثال: ٥٢−٢٨: آحاد ١٢−٨=٤، عشرات ٤−٢=٢، الناتج ٢٤.'],['طرح أعداد كبيرة','استلف عبر الخانات عند الحاجة واطرح من اليمين. مثال: ٧٣٤−٢٧٨=٤٥٦.']]},
 mul:{t:'✖️ الضرب المطول',stages:[['جداول الضرب ١–١٢','احفظ الجداول باللعب والتدريب في أداة الجداول.'],['ضرب في رقم واحد','اضرب كل خانة واحمل. مثال: ٢٣٤×٣: ٤×٣=١٢ نكتب ٢ نحمل ١، ٣×٣+١=١٠ نكتب ٠ نحمل ١، ٢×٣+١=٧، الناتج ٧٠٢.'],['ضرب ٣ أرقام × ٣ أرقام','اضرب في الآحاد ثم العشرات (مع صفر) ثم المئات (مع صفرين) واجمع. مثال: ١٢٣×٤٥٦ = ٧٣٨ + ٦١٥٠ + ٤٩٢٠٠ = ٥٦٠٨٨.']]},
 div:{t:'➗ القسمة المطولة',stages:[['قسمة بسيطة','القسمة عكس الضرب: ٤٢÷٦ لأن ٦×٧=٤٢.'],['قسمة على رقمين','اقسم، اضرب، اطرح، نزّل. مثال: ٤٦٥÷١٥: ٤٦÷١٥=٣، ٣×١٥=٤٥، الباقي ١، نزّل ٥ تصبح ١٥÷١٥=١، الناتج ٣١.'],['قسمة على ٣ أرقام وباقٍ','نفس الخطوات: اقسم اضرب اطرح نزّل حتى النهاية، والباقي أصغر من المقسوم عليه دائماً. مثال من الكتاب: ٤٦٢٧÷١١٢=٤١ والباقي ٣٥.']]},
};
function ops(){toolShell('➕➖✖️➗ العمليات المطولة — مسار لكل عملية من البداية',`<div class="grid">${Object.entries(OPS).map(([k,o])=>`<button class="card" onclick="opPath('${k}')">${o.t}<br><span class="meta">${o.stages.length} مراحل بترتيب المنهج</span></button>`).join('')}</div>`)}
window.opPath=k=>{const o=OPS[k];toolShell(o.t,o.stages.map((s,i)=>`<div class="lesson" style="margin:10px 0"><b>المرحلة ${i+1}: ${s[0]}</b><br>${s[1]}<br><button onclick="opPractice('${k}',${i})">🎯 درّبني الآن</button><div id="opQ${i}"></div></div>`).join(''))};
window.opPractice=(k,stage)=>{const r=Math.random;let q,a,hint;
 if(k==='add'){const x=stage===0?20+~~(r()*40):100+~~(r()*800),y=stage===0?10+~~(r()*30):50+~~(r()*700);q=`${x} + ${y}`;a=x+y;hint='اجمع من الآحاد واحمل إذا زاد عن ٩'}
 else if(k==='sub'){const x=100+~~(r()*800),y=20+~~(r()*(x-40));q=`${x} − ${y}`;a=x-y;hint='اطرح من الآحاد واستلف عند الحاجة'}
 else if(k==='mul'){const x=stage===2?100+~~(r()*400):20+~~(r()*80),y=stage===0?2+~~(r()*11):stage===1?2+~~(r()*8):100+~~(r()*300);q=`${x} × ${y}`;a=x*y;hint='فكّك العدد الثاني: آحاد ثم عشرات ثم مئات واجمع'}
 else{const y=stage===0?2+~~(r()*8):stage===1?11+~~(r()*40):101+~~(r()*300),qq=3+~~(r()*40);q=`${y*qq} ÷ ${y}`;a=qq;hint='اقسم، اضرب، اطرح، نزّل'}
 const box=document.getElementById('opQ'+stage);
 box.innerHTML=`<span class="bignum" dir="ltr">${q} = ؟</span><div class="row"><input id="opIn${stage}" inputmode="numeric" class="ansin"><button class="big" onclick="opCheck('${k}',${stage},${a},'${hint}')">تحقق</button></div><div id="opMsg${stage}"></div>`};
window.opCheck=(k,stage,a,hint)=>{const v=+document.getElementById('opIn'+stage).value;
 document.getElementById('opMsg'+stage).innerHTML=v===a?`🎉 صحيح يا بطل! الناتج ${a} ⭐ <button onclick="opPractice('${k}',${stage})">واحد تاني</button>`:`<div class="err">ما صح لسه. تلميح: ${hint}. اشتغل خطوة خطوة على ورقة وحاول تاني.</div>`};

function numberline(){toolShell('📏 خط الأعداد والكسور',`<div class="lesson">حرّك البسط والمقام وشوف الكسر وين على الخط.
 <div class="row">البسط <input type="range" id="nlN" min="0" max="12" value="3" oninput="nlDraw()"> المقام <input type="range" id="nlD" min="2" max="12" value="4" oninput="nlDraw()"></div><div id="nlBox"></div></div>`);nlDraw()}
window.nlDraw=()=>{const n=+nlN.value,d=+nlD.value,x=Math.min(n/d,3);
 nlBox.innerHTML=`<div class="bignum">${n}/${d}</div><svg viewBox="0 0 320 70" class="svgbox"><line x1="10" y1="40" x2="310" y2="40" stroke="#1e1b4b" stroke-width="3"/>${[0,1,2,3].map(i=>`<line x1="${10+i*100}" y1="30" x2="${10+i*100}" y2="50" stroke="#1e1b4b" stroke-width="3"/><text x="${6+i*100}" y="65" font-size="16">${i}</text>`).join('')}<circle cx="${10+x*100}" cy="40" r="10" fill="#dc2626"/></svg>
 قسّمنا كل واحد إلى ${d} أجزاء متساوية وأخذنا ${n} منها.`};
function ruler(){toolShell('📐 المسطرة',`<div class="lesson">حرّك الطول وقيس: كل سنتيمتر فيه ١٠ مليمترات.
 <div class="row"><input type="range" id="ruV" min="1" max="15" step="0.5" value="6.5" oninput="ruDraw()"></div><div id="ruBox"></div></div>`);ruDraw()}
window.ruDraw=()=>{const v=+ruV.value;ruBox.innerHTML=`<svg viewBox="0 0 320 80" class="svgbox"><rect x="10" y="15" width="300" height="34" fill="#fde68a" stroke="#92400e"/>${Array.from({length:16},(_,i)=>`<line x1="${10+i*20}" y1="15" x2="${10+i*20}" y2="32" stroke="#92400e"/><text x="${6+i*20}" y="66" font-size="13">${i}</text>`).join('')}<line x1="10" y1="8" x2="${10+v*20}" y2="8" stroke="#dc2626" stroke-width="5"/></svg><div class="bignum">${v} سم = ${v*10} مم</div>`};
function protractor(){toolShell('🌙 المنقلة — قياس الزاوية ورسمها',`<div class="lesson">حرّك الزاوية: مركز المنقلة على الرأس، وخط الصفر على ضلع، واقرأ الدرجات على الضلع الثاني.
 <div class="row"><input type="range" id="prV" min="0" max="180" value="40" oninput="prDraw()"></div><div id="prBox"></div></div>`);prDraw()}
window.prDraw=()=>{const v=+prV.value,rad=v*Math.PI/180,x=160+130*Math.cos(rad),y=150-130*Math.sin(rad);
 const type=v===0?'صفرية':v<90?'حادة':v===90?'قائمة':v<180?'منفرجة':'مستقيمة';
 prBox.innerHTML=`<svg viewBox="0 0 320 170" class="svgbox"><path d="M30 150 A130 130 0 0 1 290 150" fill="rgba(14,165,233,.18)" stroke="#0369a1"/><line x1="160" y1="150" x2="290" y2="150" stroke="#1e1b4b" stroke-width="4"/><line x1="160" y1="150" x2="${x}" y2="${y}" stroke="#dc2626" stroke-width="4"/><circle cx="160" cy="150" r="6" fill="#1e1b4b"/></svg><div class="bignum">${v}° — زاوية ${type}</div>`};
function shapes(){toolShell('🔺 مثلث الرسم والأشكال الهندسية',`<div class="lesson">مثلث الرسم يرسم الزاوية القائمة، والمسطرة ترسم الأضلاع بطولها. اختر شكلاً وحرّك أطواله:
 <div class="row">${['مثلث','مستطيل','مربع','متوازي أضلاع'].map(s=>`<button onclick="shapeDraw('${s}')">${s}</button>`).join('')}</div>
 الطول <input type="range" id="shA" min="2" max="10" value="6" oninput="shapeDraw()"> العرض/الارتفاع <input type="range" id="shB" min="2" max="8" value="4" oninput="shapeDraw()"><div id="shBox"></div></div>`);shapeDraw('مستطيل')}
let curShape='مستطيل';
window.shapeDraw=s=>{if(s)curShape=s;const a=+shA.value,b=+shB.value;let pts,per,note;
 if(curShape==='مثلث'){pts=`40,150 ${40+a*24},150 40,${150-b*16}`;per='';note='ثلاثة أضلاع وثلاث زوايا؛ الزاوية عند القاعدة اليسرى قائمة بمثلث الرسم.'}
 else if(curShape==='مربع'){pts=`70,150 ${70+a*20},150 ${70+a*20},${150-a*20} 70,${150-a*20}`;per=`المحيط = ٤ × ${a} = ${4*a} سم`;note='أربعة أضلاع متساوية وأربع زوايا قوائم.'}
 else if(curShape==='متوازي أضلاع'){pts=`70,150 ${70+a*22},150 ${100+a*22},${150-b*16} 100,${150-b*16}`;per=`المحيط = ٢ × (${a}+${b}) = ${2*(a+b)} سم`;note='كل ضلعين متقابلين متوازيان ومتساويان.'}
 else{pts=`50,150 ${50+a*24},150 ${50+a*24},${150-b*18} 50,${150-b*18}`;per=`المحيط = ٢ × (${a}+${b}) = ${2*(a+b)} سم`;note='كل ضلعين متقابلين متساويان ومتوازيان، والزوايا الأربع قوائم.'}
 shBox.innerHTML=`<svg viewBox="0 0 320 170" class="svgbox"><polygon points="${pts}" fill="rgba(124,58,237,.2)" stroke="#6d28d9" stroke-width="4"/></svg><div class="bignum">${curShape}: ${a} × ${b} سم</div>${note}<br>${per}`};
function compass(){toolShell('🧭 الفرجار والدائرة',`<div class="lesson">افتح الفرجار على المسطرة بطول نصف القطر، ثبّت السن في المركز م، ولفّ القلم دورة كاملة.
 <div class="row">نصف القطر <input type="range" id="coV" min="1" max="7" value="3" oninput="coDraw()"></div><div id="coBox"></div></div>`);coDraw()}
window.coDraw=()=>{const r=+coV.value;coBox.innerHTML=`<svg viewBox="0 0 320 200" class="svgbox"><circle cx="160" cy="100" r="${r*13}" fill="rgba(14,165,233,.15)" stroke="#0369a1" stroke-width="4"/><line x1="160" y1="100" x2="${160+r*13}" y2="100" stroke="#dc2626" stroke-width="4"/><circle cx="160" cy="100" r="5" fill="#1e1b4b"/><text x="150" y="92" font-size="18">م</text></svg>
 <div class="bignum">نصف القطر ${r} سم — القطر ${2*r} سم</div>القطر ضعف نصف القطر دائماً، وكل أنصاف الأقطار متساوية.`};
function capacity(){toolShell('🫗 السعة والمكاييل',`<div class="lesson"><b>السعة:</b> ١ لتر = ١٠ ديسلتر = ١٠٠ سنتلتر = ١٠٠٠ مليلتر.<br>
 <div class="row">لترات <input type="range" id="capV" min="1" max="10" value="3" oninput="capDraw()"></div><div id="capBox"></div>
 <b>المكاييل (ذرة وقمح):</b> الكيلة = ٢ ربع = ٤ ملوات، والربع = ٢ ملوة.<br>
 <div class="row">كيلات <input type="range" id="makV" min="1" max="20" value="7" oninput="capDraw()"></div><div id="makBox"></div></div>`);capDraw()}
window.capDraw=()=>{const l=+capV.value,k=+makV.value;
 capBox.innerHTML=`<div class="bignum">${l} لتر = ${l*10} دسل = ${l*100} سل = ${l*1000} ملل</div>${'🫗'.repeat(l)}`;
 makBox.innerHTML=`<div class="bignum">${k} كيلة = ${k*2} ربع = ${k*4} ملوة</div>${'🌾'.repeat(Math.min(k,20))}`};
function ratio(){toolShell('⚖️ النسبة',`<div class="lesson">النسبة مقارنة بين كميتين من نفس النوع. حرّك العددين:
 <div class="row">الأول <input type="range" id="raA" min="1" max="30" value="20" oninput="raDraw()"> الثاني <input type="range" id="raB" min="1" max="30" value="25" oninput="raDraw()"></div><div id="raBox"></div></div>`);raDraw()}
window.raDraw=()=>{const a=+raA.value,b=+raB.value,g=gcd(a,b);
 raBox.innerHTML=`${'🔵'.repeat(a)}<br>${'🟠'.repeat(b)}<div class="bignum">النسبة ${a} : ${b} = ${a/g} : ${b/g}</div>المقدم ${a} والتالي ${b}، واختصرنا بقسمة الحدين على ${g}.`};
function factorsTool(){toolShell('🌳 العوامل الأولية والقواسم',`<div class="lesson">حرّك العدد وشوف تحليله:
 <div class="row"><input type="range" id="faV" min="4" max="120" value="36" oninput="faDraw()"></div><div id="faBox"></div></div>`);faDraw()}
window.faDraw=()=>{const n=+faV.value;faBox.innerHTML=`<div class="bignum" dir="ltr">${n} = ${factors(n).join(' × ')}</div>${isPrime(n)?'عدد أولي: عوامله ١ ونفسه فقط.':'عدد غير أولي.'} ${n%2===0?'زوجي':'فردي'} — يقبل القسمة على ${[2,3,5,10].filter(d=>n%d===0).join('، ')||'لا شيء من ٢،٣،٥،١٠'}.`};

// ---------- deep guided lesson ----------
function catOf(l){const t=l.title,id=l.id;
 if(id.startsWith('m1-'))return id==='m1-4'?'compare':id==='m1-5'?'prime':id==='m1-6'?'evenodd':'place';
 if(id==='m2-1')return'multiply';if(id.startsWith('m2-')&&['m2-2','m2-3','m2-4','m2-5','m2-6'].includes(id))return'divisibility';
 if(id==='m2-7')return'factor';if(id==='m2-8')return'gcd';if(id==='m2-9')return'lcm';if(id.startsWith('m2-'))return'divide';
 if(id==='m3-1')return'capacity';if(id==='m3-2')return'makayil';
 if(id==='m4-2')return'fractionline';if(id==='m4-3')return'fractionadd';if(id==='m4-4')return'fractionsub';if(id.startsWith('m4-'))return'fraction';
 if(id.startsWith('m5-'))return'ratio';
 if(id==='m6-4')return'anglemeasure';if(id==='m6-5')return'angletypes';if(id==='m6-3')return'angle';
 if(id==='m6-12')return'circle';if(id==='m6-13')return'drawcircle';return'geometry'}
const IDEA={
 place:['كل خانة قيمتها عشرة أضعاف الخانة اليمينها. العداد يوريك: ١٠ خرزات آحاد = خرزة عشرات واحدة.','abacus','قراءة العدد من أكبر خانة، والصفر يحفظ مكان الخانة الفاضية.'],
 compare:['قارن عدد الخانات أولاً، فالأكثر خانات أكبر. إذا تساوت، قارن من أكبر خانة.','abacus','المقارنة تبدأ من اليسار لا من الآحاد.'],
 prime:['العدد الأولي عوامله ١ ونفسه فقط: ٢،٣،٥،٧،١١… والواحد ليس أولياً.','factors','جرّب القسمة على ٢ ثم ٣ ثم ٥… إذا ما انقسم فهو أولي.'],
 evenodd:['الزوجي ينتهي بـ٠،٢،٤،٦،٨ وينقسم على ٢. الفردي ينتهي بـ١،٣،٥،٧،٩.','factors','انظر لرقم الآحاد فقط.'],
 multiply:['الضرب المطول: اضرب في الآحاد، ثم العشرات مع صفر، ثم المئات مع صفرين، واجمع النواتج.','ops','الصفر في ناتج العشرات والمئات أهم خطوة.'],
 divisibility:['قابلية القسمة حيل سريعة: على ٢ إذا زوجي، على ٥ إذا انتهى بـ٠ أو٥، على ١٠ إذا انتهى بـ٠، على ٣ إذا مجموع أرقامه يقبل القسمة على ٣.','factors','مجموع الأرقام هو مفتاح القسمة على ٣.'],
 factor:['حلّل العدد بقسمته على أصغر عدد أولي يقبله، وكرر حتى تصل ١.','factors','ابدأ دائماً بـ٢ ثم ٣ ثم ٥.'],
 gcd:['القاسم المشترك الأكبر: أكبر عدد يقسم العددين معاً. حلّل الاثنين وخذ العوامل المشتركة.','factors','ق.م.أ لا يكون أكبر من أصغر العددين.'],
 lcm:['المضاعف المشترك الأصغر: أصغر عدد يقبل القسمة على العددين. اكتب مضاعفات الأكبر حتى تجد المشترك.','factors','م.م.أ لا يكون أصغر من أكبر العددين.'],
 divide:['القسمة المطولة أربع خطوات تتكرر: اقسم، اضرب، اطرح، نزّل. والباقي أصغر من المقسوم عليه دائماً.','ops','إذا كان الباقي أكبر من المقسوم عليه فخارج القسمة صغير، زوّده.'],
 capacity:['السعة حجم الفراغ داخل الإناء. ١ لتر = ١٠٠٠ مليلتر، والحقنة ٥ سي سي تعني ٥ مليلتر.','capacity','للتحويل من الكبير للصغير اضرب، ومن الصغير للكبير اقسم.'],
 makayil:['نكيل الذرة والقمح بالمكاييل: الكيلة = ٢ ربع = ٤ ملوات، والربع = ٢ ملوة.','capacity','من الكيلة للملوة اضرب في ٤، والعكس اقسم على ٤.'],
 fraction:['الكسر جزء من كل مقسم لأجزاء متساوية: البسط فوق (أخذنا كم) والمقام تحت (قسمنا على كم).','numberline','الأجزاء لازم تكون متساوية تماماً.'],
 fractionline:['على خط الأعداد قسّم المسافة بين ٠ و١ إلى أجزاء بعدد المقام، وعدّ خطوات البسط.','numberline','المقام عدد القفزات الصغيرة، والبسط عدد ما مشيناه.'],
 fractionadd:['جمع كسور متساوية المقام: اجمع البسطين وخلّي المقام كما هو.','numberline','المقام لا يُجمع أبداً لأنه حجم القطعة.'],
 fractionsub:['طرح كسور متساوية المقام: اطرح البسطين وخلّي المقام كما هو.','numberline','المقام ثابت، البسط فقط يتغير.'],
 ratio:['النسبة مقارنة بين كميتين من نفس النوع ونفس الوحدة، وتختصر كالكسر. الأول مقدم والثاني تالي.','ratio','الترتيب مهم: نسبة أ إلى ب عكس نسبة ب إلى أ.'],
 geometry:['الشعاع له بداية وليس له نهاية، والمستقيم يمتد في اتجاهين، والقطعة محدودة بنقطتين. المتعامدان يصنعان زاوية قائمة، والمتوازيان لا يلتقيان أبداً.','shapes','مثلث الرسم صديقك للزوايا القائمة.'],
 angle:['الزاوية شعاعان من نقطة واحدة هي الرأس، والشعاعان هما الضلعان.','protractor','حجم الزاوية بفتحتها لا بطول ضلعيها.'],
 anglemeasure:['بالمنقلة: المركز على الرأس، خط الصفر على ضلع، واقرأ الدرجات عند الضلع الثاني.','protractor','اقرأ من جهة الصفر الذي على الضلع.'],
 angletypes:['حادة أقل من ٩٠°، قائمة ٩٠°، منفرجة بين ٩٠° و١٨٠°، مستقيمة ١٨٠°.','protractor','قارن دائماً بالزاوية القائمة.'],
 circle:['الدائرة نقاط تبعد بعداً متساوياً عن المركز م. نصف القطر من المركز لنقطة عليها، والقطر وتر يمر بالمركز ويساوي ضعف نصف القطر.','compass','كل أنصاف أقطار الدائرة الواحدة متساوية.'],
 drawcircle:['بالفرجار والمسطرة: افتح الفرجار بطول نصف القطر، ثبّت السن في المركز، ولفّ القلم دورة كاملة.','compass','لا تغيّر فتحة الفرجار أثناء اللف.'],
};
function makeQ(cat,r,level){
 const ri=(a,b)=>a+Math.floor(r()*(b-a+1));
 switch(cat){
  case 'place':{const n=ri(1000,999999);const places=['الآحاد','العشرات','المئات','الألوف','عشرات الألوف','مئات الألوف'];const i=ri(0,5);return{q:`ما قيمة الرقم في خانة ${places[i]} في العدد ${n}؟`,a:Math.floor(n/10**i)%10*10**i,h:'الرقم × قيمة خانته',e:`الرقم ${Math.floor(n/10**i)%10} في خانة ${places[i]} قيمته ${Math.floor(n/10**i)%10*10**i}`}}
  case 'compare':{const a=ri(1000,99999),b=ri(1000,99999);return{q:`أيهما أكبر؟ اكتب العدد الأكبر: ${a} أم ${b}`,a:Math.max(a,b),h:'قارن عدد الخانات ثم من اليسار',e:`الأكبر هو ${Math.max(a,b)}`}}
  case 'prime':{const n=[2,3,5,7,11,13,17,19,23,29][ri(0,9)];return{q:`اكتب عدداً أولياً أكبر من ${n} وأصغر من ${n+12}`,a:null,check:v=>isPrime(v)&&v>n&&v<n+12,h:'عوامله ١ ونفسه فقط',e:'أي عدد أولي في المدى صحيح'}}
  case 'evenodd':{const n=ri(10,999);return{q:`العدد ${n} زوجي أم فردي؟ اكتب ٢ للزوجي و١ للفردي`,a:n%2?1:2,h:'انظر لرقم الآحاد',e:n%2?'فردي':'زوجي'}}
  case 'multiply':{const a=level<2?ri(21,99):ri(101,499),b=level<2?ri(3,9):ri(101,399);return{q:`${a} × ${b} = ؟`,a:a*b,h:'اضرب في الآحاد ثم العشرات ثم المئات واجمع',e:`${a}×${b}=${a*b}`}}
  case 'divisibility':{const d=[2,3,5,10][ri(0,3)],n=ri(20,500);return{q:`هل ${n} يقبل القسمة على ${d}؟ اكتب ١ لنعم و٠ للا`,a:n%d===0?1:0,h:'استخدم حيلة قابلية القسمة',e:n%d===0?'نعم يقبل':'لا يقبل'}}
  case 'factor':{const n=[12,18,20,24,30,36,40,42,48,60][ri(0,9)];return{q:`كم عاملاً أولياً في تحليل ${n} مع التكرار؟ (مثال ١٢=٢×٢×٣ أي ٣)`,a:factors(n).length,h:'اقسم على ٢ ثم ٣ ثم ٥',e:`${n}=${factors(n).join('×')}`}}
  case 'gcd':{const a=ri(6,60),b=ri(6,60);return{q:`ق.م.أ للعددين ${a} و${b} = ؟`,a:gcd(a,b),h:'أكبر عدد يقسم الاثنين',e:`ق.م.أ=${gcd(a,b)}`}}
  case 'lcm':{const a=ri(3,15),b=ri(3,15);return{q:`م.م.أ للعددين ${a} و${b} = ؟`,a:lcm(a,b),h:'اكتب مضاعفات الأكبر حتى المشترك',e:`م.م.أ=${lcm(a,b)}`}}
  case 'divide':{const b=level<2?ri(11,49):ri(101,399),qq=ri(3,60);return{q:`${b*qq} ÷ ${b} = ؟`,a:qq,h:'اقسم اضرب اطرح نزّل',e:`الناتج ${qq} لأن ${b}×${qq}=${b*qq}`}}
  case 'capacity':{const l=ri(2,9);return{q:`${l} لتر = كم مليلتر؟`,a:l*1000,h:'اللتر ١٠٠٠ مليلتر',e:`${l}×١٠٠٠=${l*1000}`}}
  case 'makayil':{const k=ri(2,15);return{q:`${k} كيلة = كم ملوة؟`,a:k*4,h:'الكيلة ٤ ملوات',e:`${k}×٤=${k*4} ملوة`}}
  case 'fraction':case 'fractionline':{const d=ri(3,9),n=ri(1,d-1);return{q:`كسر بسطه ${n} ومقامه ${d}: كم جزءاً أخذنا من الكل؟`,a:n,h:'البسط هو ما أخذناه',e:`أخذنا ${n} من ${d} أجزاء`}}
  case 'fractionadd':{const d=ri(5,12),a=ri(1,4),b=ri(1,4);return{q:`${a}/${d} + ${b}/${d} = ؟/${d} اكتب البسط`,a:a+b,h:'اجمع البسطين والمقام ثابت',e:`${a+b}/${d}`}}
  case 'fractionsub':{const d=ri(5,12),a=ri(4,9),b=ri(1,3);return{q:`${a}/${d} − ${b}/${d} = ؟/${d} اكتب البسط`,a:a-b,h:'اطرح البسطين والمقام ثابت',e:`${a-b}/${d}`}}
  case 'ratio':{const g=ri(2,6),a=ri(2,9),b=ri(2,9);return{q:`اختصر النسبة ${a*g} : ${b*g} — اكتب المقدم بعد الاختصار`,a:a,h:'اقسم الحدين على قاسمهما المشترك',e:`${a*g}:${b*g}=${a}:${b}`}}
  case 'angletypes':case 'anglemeasure':case 'angle':{const v=[30,45,60,90,120,150,180][ri(0,6)];return{q:`زاوية قياسها ${v}°: اكتب ١ حادة، ٢ قائمة، ٣ منفرجة، ٤ مستقيمة`,a:v<90?1:v===90?2:v<180?3:4,h:'قارن بـ٩٠ و١٨٠',e:`${v}°`}}
  case 'circle':case 'drawcircle':{const r0=ri(2,12);return{q:`دائرة نصف قطرها ${r0} سم، قطرها كم سم؟`,a:2*r0,h:'القطر ضعف نصف القطر',e:`٢×${r0}=${2*r0}`}}
  default:{const a=ri(3,12),b=ri(3,9);return{q:`مستطيل طوله ${a} سم وعرضه ${b} سم، محيطه كم سم؟`,a:2*(a+b),h:'المحيط ٢×(الطول+العرض)',e:`٢×(${a}+${b})=${2*(a+b)}`}}
 }}
window.guidedMath=function(id){const f=byId[id],l=f.l,cat=catOf(l),idea=IDEA[cat];
 const r=seedRand([...id].reduce((a,c)=>a+c.charCodeAt(0)*7,13)+Date.now()%997);
 const qs=[makeQ(cat,r,0),makeQ(cat,r,1),makeQ(cat,r,2),makeQ(cat,r,2)];
 let step=0,score=0;
 function render(){const total=3+qs.length;
  let body='';
  if(step===0)body=`<div class="lesson"><b>🎯 هدفك اليوم:</b> تفهم «${esc(l.title)}» براك وتقدر تحل وحدك.<br><br><b>💡 الفكرة ببساطة:</b><br>${idea[0]}<br><br><b>⚠️ انتبه:</b> ${idea[2]}<br><div class="row"><button class="big" onclick="mathTool('${idea[1]}')">🛠️ جرّب الأداة بنفسك</button></div></div>`;
  else if(step===1){const ex=makeQ(cat,seedRand(42),1);body=`<div class="lesson"><b>✏️ مثال محلول خطوة خطوة</b><br><span class="bignum">${esc(ex.q)}</span><br>١) فكّر: ${esc(ex.h)}<br>٢) اشتغل بهدوء خانة خانة / خطوة خطوة.<br>٣) الحل: <b>${esc(ex.e)}</b><br>✅ تحقق دائماً بالعملية العكسية أو بالتقدير.</div>`}
  else if(step===2)body=`<div class="lesson"><b>📖 من كتابك الأصلي</b><br>افتح صفحات الدرس بصورها ونصها الأصلي واقرأ المثال من الكتاب، ثم ارجع للتدريب.<div class="row"><button class="big" onclick="bookPages('${id}')">📖 صفحات الكتاب صفحة ${l.page}</button></div></div>`;
  else{const q=qs[step-3];body=`<div class="lesson"><b>🎯 تدريب ${step-2} من ${qs.length}</b> ${step-3<2?'(سهل)':'(تحدٍّ)'}<br><span class="bignum">${esc(q.q)}</span>
   <div class="row"><input id="gIn" inputmode="numeric" class="ansin" placeholder="إجابتك"><button class="big" id="gCheck">تحقق ✅</button><button id="gHint">💡 تلميح</button></div><div id="gMsg"></div></div>`}
  go(()=>{app.innerHTML=`<h2>🧑‍🎓 اتعلم براك: ${esc(l.title)}</h2><p class="meta">${esc(f.u.label)}: ${esc(f.u.title)} • صفحة الكتاب ${l.page} • خطوة ${step+1} من ${total} • نقاطك ${score} ⭐</p>
  <div class="progress"><div style="width:${(step)/total*100}%"></div></div>${body}
  <div class="navrow">${step>0?'<button id="gBack">⬅️ الخطوة القبلها</button>':''}<button id="gNext">${step<2?'فهمت، كمّل ➡️':step<total-1?'السؤال البعده ➡️':'خلّصت الدرس 🎉'}</button></div>`;},false);
  const back=document.getElementById('gBack');if(back)back.onclick=()=>{step--;render()};
  document.getElementById('gNext').onclick=()=>{if(step<total-1){step++;render()}else finish()};
  const chk=document.getElementById('gCheck');
  if(chk){const q=qs[step-3];let tried=false;
   document.getElementById('gHint').onclick=()=>document.getElementById('gMsg').innerHTML=`<div class="lesson">💡 ${esc(q.h)}</div>`;
   chk.onclick=()=>{const v=parseFloat(document.getElementById('gIn').value);
    const ok=q.check?q.check(v):v===q.a;
    if(ok){if(!tried)score++;document.getElementById('gMsg').innerHTML=`<div class="lesson">🎉 صحيح يا بطل! ${esc(q.e)} ⭐ اضغط «السؤال البعده».</div>`;chk.disabled=true}
    else{tried=true;document.getElementById('gMsg').innerHTML=`<div class="err">قريب! ما تستسلم 💪 تلميح: ${esc(q.h)}. حاول تاني.</div>`}}};
 }
 function finish(){const passed=score>=3;if(passed){mastery[id]=Math.max(mastery[id]||0,score);saveM();stars[id]=1;saveStars()}
  const all=mathLessons();const i=all.findIndex(x=>x.l.id===id);const nxt=all[i+1];
  go(()=>{app.innerHTML=`<h2>${passed?'🏆 أحسنت يا بطل!':'💪 محاولة قوية!'}</h2><div class="lesson">نقاطك ${score} من ${qs.length} في «${esc(l.title)}».<br>${passed?'أتقنت الدرس براك بدون معلم ⭐':'ارجع للفكرة والمثال وجرّب تاني، حتقدر!'}</div>
  <div class="navrow"><button onclick="guidedMath('${id}')">🔁 أعيد الدرس</button>${nxt?`<button onclick="guidedMath('${nxt.l.id}')">الدرس البعده: ${esc(nxt.l.title)} ➡️</button>`:''}<button onclick="mathLab()">🧮 منصة الرياضيات</button></div>`},false)}
 render()};
})();
