// Book pages for every subject: each PDF page linked to its lesson (image = original, text = extracted).
(function(){
const app=document.getElementById('app');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const textCache={};
async function pageText(book){
  if(textCache[book])return textCache[book];
  const r=await fetch('pages-text/'+book+'.json');
  if(!r.ok)throw new Error('نص الصفحات ما نزل (HTTP '+r.status+')');
  textCache[book]=await r.json();return textCache[book];
}
window.bookPages=function(id){
  const f=byId[id];if(!f)return;
  const s=f.s,l=f.l,pages=l.pdf||[];
  const printed=p=>{const n=p-(s.pdfMinusPrinted||0);return n>0?' • صفحة الكتاب المطبوعة '+n:''};
  go(()=>{app.innerHTML=`<h2>📖 صفحات الكتاب الأصلية</h2>
  <p class="meta">${esc(s.title)} — ${esc(l.label?l.label+' — ':'')}${esc(l.title)}${pages.length?' — '+pages.length+' صفحة مرتبطة بهذا الدرس':' — لا صفحة مرتبطة'}</p>
  <div class="lesson">الصورة هي صفحة كتابك الأصلية بصورها ونصها كما هي تماماً. اضغط الصورة لتكبيرها، أو اضغط «نص الصفحة» لقراءة النص المستخرج آلياً (الصورة هي الأصل عند أي اختلاف). الصفحات تنزل عند فتحها فقط وتتحفظ لتعمل دون نت بعدها.</div>
  ${pages.length?'':'<div class="err">📄 لا توجد صفحة لهذا الدرس داخل ملف الكتاب'+(l.pdfNote?' — '+esc(l.pdfNote):'')+'</div>'}
  ${pages.map(p=>`<div class="lesson" style="margin:12px 0"><b>صفحة PDF ${p}${printed(p)}</b>
    <div class="row"><button onclick="togglePageText('${s.id}',${p},this)">📝 نص الصفحة</button></div>
    <div id="pt-${p}" hidden></div>
    <img loading="lazy" src="pages/${s.id}/p${String(p).padStart(3,'0')}.webp" alt="صفحة ${p} من ${esc(s.title)}" style="width:100%;border-radius:12px;cursor:zoom-in" onclick="this.style.width=this.style.width==='200%'?'100%':'200%'"
      onerror="this.outerHTML='<div class=err>⚠️ صورة الصفحة ${p} ما نزلت — يمكن النت ضعيف، حاول تاني أو اقرأ نص الصفحة.</div>'"></div>`).join('')}
  <div class="navrow"><button onclick="lessonById('${id}')">↩️ ارجع للدرس</button><button onclick="subject(${f.si})">📚 كل دروس المادة</button></div>`});
};
window.togglePageText=async function(book,p,btn){
  const box=document.getElementById('pt-'+p);if(!box)return;
  if(!box.hidden){box.hidden=true;btn.textContent='📝 نص الصفحة';return}
  box.hidden=false;btn.textContent='🙈 أخفِ النص';box.innerHTML='<p class="meta">جاري جلب نص الصفحة…</p>';
  try{
    const d=await pageText(book);const t=(d.pages||{})[String(p)]||'';
    box.innerHTML=t?`<div style="white-space:pre-wrap;text-align:start">${esc(t)}</div><p class="meta">نص مستخرج آلياً من PDF — صورة الصفحة فوق هي الأصل.</p>`
      :'<div class="err">لا نص مستخرج في هذه الصفحة (غالباً صورة أو نشاط) — اقرأ من صورة الصفحة نفسها.</div>';
  }catch(e){box.innerHTML='<div class="err">⚠️ '+esc(e.message)+' — صورة الصفحة موجودة فوق.</div>'}
};
})();
