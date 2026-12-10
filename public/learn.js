'use strict';
/* ICT12 v4 – Self-study: theory reader, flashcards (spaced repetition), quick checks, HTML/CSS playground, lesson videos,
   learning path, teacher materials/videos/study tasks. Layered on app.js/ui.js/portal.js globals ($, esc, api, toast, app, user, tab). */
const LS={theory:null,data:null,lesson:null,view:'path',query:'',maxRead:0,sentRead:0,sections:new Set(),sentSections:0,flushTimer:null,fc:null,codes:[],staff:{tab:'progress',cls:'',lesson:1,draft:null}};
const PLAY=new Set([7,8,9,10,11,12,13,14,15,16,17,18]);
const TOPICS={A:'Máy tính và xã hội tri thức',B:'Mạng máy tính và Internet',C:'Đạo đức, pháp luật và văn hoá trong môi trường số',D:'Giải quyết vấn đề với sự trợ giúp của máy tính (HTML, CSS)',E:'Hướng nghiệp với Tin học',F:'Thực hành ứng dụng tin học',G:'Thiết kế trang web với Google Sites'};
const topicTitle=t=>(typeof topicName==='object'&&topicName[t])||TOPICS[t]||'';
async function theory(){
 const grade=user?.role==='student'?Number(lowerGrade()||12):12;
 if(LS.theory&&LS.theory.grade===grade)return LS.theory;
 if(grade!==12)LS.theory=await api('gradeTheory');
 else{const r=await fetch('/theory.json');if(!r.ok)throw Error('Không tải được nội dung lý thuyết.');LS.theory={...await r.json(),grade};}
 SEARCH=null;
 return LS.theory;
}
const lessonT=n=>LS.theory.lessons.find(l=>l.id===n);
const md=s=>esc(s).replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/`([^`]+)`/g,'<code>$1</code>');
const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
const prog=n=>(LS.data?.progress||[]).find(p=>p.lesson===n)||{lesson:n,percent:0,read:0,cardsMastered:0,cardsTotal:lessonT(n)?.cards.length||0,checksAnswered:0,checksCorrect:0,checksTotal:lessonT(n)?.checks.length||0,videoWatched:false,complete:false,cards:{},checks:{},sections:[],videos:[]};
function setProg(p){if(!LS.data)return;const i=LS.data.progress.findIndex(x=>x.lesson===p.lesson);if(i>=0)LS.data.progress[i]={...LS.data.progress[i],...p};else LS.data.progress.push(p)}
function ring(p,size=44){const r=size/2-4,c=2*Math.PI*r;return`<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle cx="${size/2}" cy="${size/2}" r="${r}" class="rt"/><circle cx="${size/2}" cy="${size/2}" r="${r}" class="rv" stroke-dasharray="${(c*p/100).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${size/2} ${size/2})"/><text x="50%" y="54%" text-anchor="middle" dominant-baseline="middle">${p}%</text></svg>`}
function seeded(seed){let h=2166136261;for(const ch of seed)h=Math.imul(h^ch.charCodeAt(0),16777619);return()=>{h=Math.imul(h^h>>>15,2246822507);h=Math.imul(h^h>>>13,3266489909);return((h^=h>>>16)>>>0)/4294967296}}
function shuffled(arr,seed){const a=arr.slice(),r=seeded(seed);for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
/* Client-side allowlist cleaner (defence in depth; the server already sanitizes teacher HTML). */
function cleanHTML(html){const doc=new DOMParser().parseFromString('<body>'+String(html||''),'text/html'),OK=new Set(['P','BR','B','STRONG','I','EM','U','S','UL','OL','LI','H3','H4','BLOCKQUOTE','CODE','PRE','A','HR','SUB','SUP','MARK']);
 const walk=node=>{for(const el of [...node.children]){if(!OK.has(el.tagName)){if(['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','SVG','MATH','TEMPLATE'].includes(el.tagName))el.remove();else{walk(el);el.replaceWith(...el.childNodes)}continue}
  const href=el.tagName==='A'?el.getAttribute('href'):null;for(const a of [...el.attributes])el.removeAttribute(a.name);if(href&&/^(https?:|mailto:)/i.test(href.trim())){el.setAttribute('href',href.trim());el.setAttribute('target','_blank');el.setAttribute('rel','noopener noreferrer nofollow')}walk(el)}};walk(doc.body);return doc.body.innerHTML}
/* ---------- data ---------- */
async function loadLearn(force){if(!LS.data||force)LS.data=await api('learnData');return LS.data}
const vidCount=n=>{const v=LS.data?.videos?.[n];return v?(v.global||[]).length+(v.teacher||[]).length:0};
async function save(n,payload){try{const x=await api('learnProgress',{lesson:n,videoCount:vidCount(n),...payload});setProg({lesson:n,...x.progress});return x}catch(e){toast(e.message,true);throw e}}
/* ---------- student: theory tab ---------- */
window.theoryHTML=async function(c){c.innerHTML='<p class="loading">Đang tải bài học…</p>';try{await Promise.all([theory(),loadLearn(true)])}catch(e){c.innerHTML=`<div class="empty"><h2>Chưa tải được</h2><p>${esc(e.message)}</p></div>`;return}if(!c.isConnected||(user?.role==='student'&&tab!=='theory'))return;
 if(LS.lesson){const n=LS.lesson;LS.lesson=null;return openLesson(n,c,LS.anchor)}
 if(LS.view==='review')return reviewView(c);pathView(c)};
function dueCards(){const now=Date.now(),out=[];for(const p of LS.data?.progress||[])for(const [k,c] of Object.entries(p.cards||{}))if(c.due<=now)out.push({lesson:p.lesson,index:+k});return out}
function nextLesson(){const ps=LS.theory.lessons.map(l=>prog(l.id));const started=ps.filter(p=>p.percent>0&&!p.complete).sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt)))[0];return started?.lesson||(ps.find(p=>!p.complete)||ps[0]).lesson}
function pathView(c) {
  const lessons = LS.theory.lessons;
  const topics = [...new Set(lessons.map(l=>l.topic))];
  const next = nextLesson(), nextItem = lessonT(next);
  const topic = topics.includes(LS.topic) ? LS.topic : nextItem.topic;
  const selected = lessons.filter(l=>l.topic===topic);
  const done = lessons.filter(l=>prog(l.id).complete).length;
  const topicDone = selected.filter(l=>prog(l.id).complete).length;
  const due = dueCards().length;
  const work = (LS.data.tasks||[]).filter(t=>t.status==='open'||t.status==='missing');
  const ongoing = dashboard.attempts.find(a=>a.status==='active');
  c.innerHTML = `<div class="learn-shell">
    <div class="learn-route">
      <header class="learn-heading"><div><p>Lộ trình học · ${esc(user.className || 'ICT')}</p><h1>Tin học ${LS.theory.grade}</h1></div>
        <label><span class="visually-hidden">Tìm trong bài học</span><input id="l-q" type="search" placeholder="Tìm trong bài học…" value="${esc(LS.query)}"></label></header>
      <div id="l-results" aria-live="polite"></div>
      <div class="route-switch" role="group" aria-label="Chọn chủ đề">${topics.map(t=>`<button type="button" data-route-topic="${t}" aria-pressed="${t===topic}" title="${esc(topicTitle(t))}">${t}</button>`).join('')}</div>
      <section class="route-unit" aria-labelledby="route-topic-title">
        <header class="route-banner">
          <div><p>Chủ đề ${topic}</p><h2 id="route-topic-title">${esc(topicTitle(topic))}</h2></div>
          <span>${topicDone}/${selected.length} bài</span>
        </header>
        <ol class="route-list">${selected.map(l=>{
          const p = prog(l.id), current = l.id===next && !p.complete;
          const action = p.complete ? 'Học lại' : p.percent ? 'Tiếp tục' : 'Bắt đầu';
          return `<li class="route-item${current?' route-current':''}${p.complete?' route-done':''}">
            <button type="button" data-open="${l.id}" ${current?'aria-current="step"':''}>
              <span class="route-node" aria-hidden="true">${p.complete?'✓':lessonNumber(l.id)}</span>
              <span class="route-label"><small>Bài ${lessonNumber(l.id)}${p.complete?' · Đã hoàn thành':p.percent?' · Đang học':''}</small><strong>${esc(l.title)}</strong></span>
              <span class="route-action">${current?action:'›'}</span>
            </button></li>`;
        }).join('')}</ol>
      </section>
    </div>
    <aside class="learn-rail" aria-label="Tiến độ và bài được giao">
      <section class="learn-status">
        <img src="/ict12-study-hero.webp" alt="" width="960" height="640">
        <div class="learn-status-body">
          <h2>Tiến độ tự học</h2>
          <p><strong>${done}/${lessons.length}</strong> bài đã hoàn thành</p>
          <progress max="${lessons.length}" value="${done}" aria-label="Số bài tự học đã hoàn thành"></progress>
          ${nextItem.topic!==topic && !prog(next).complete ? `<button class="ghost" data-open="${next}">Học bài tiếp theo</button>` : ''}
          ${due?`<button class="ghost" id="l-review">Ôn ${due} thẻ đến hạn</button>`:''}
        </div>
      </section>
      <section class="learn-status learn-status-body">
        <h2>Bài được giao</h2>
        <p>${dashboard.assignments.length || work.length ? `${dashboard.assignments.length} đề · ${work.length} nhiệm vụ tự học cần làm` : 'Lớp chưa có bài được giao.'}</p>
        <button class="ghost" type="button" data-route-go="assignments">Xem bài được giao</button>
      </section>
      ${ongoing ? '<button class="primary" type="button" id="route-resume">Tiếp tục đề đang làm</button>' : ''}
    </aside>
  </div>`;
  c.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>openLesson(Number(b.dataset.open),c));
  c.querySelectorAll('[data-route-topic]').forEach(b=>b.onclick=()=>{
    LS.topic=b.dataset.routeTopic;
    pathView(c);
    c.querySelector('[data-route-topic][aria-pressed="true"]').focus();
  });
  const assignments=c.querySelector('[data-route-go]');
  assignments.onclick=()=>{tab=assignments.dataset.routeGo;renderStudent().catch(e=>toast(e.message,true))};
  const resume=c.querySelector('#route-resume');
  if(resume)resume.onclick=()=>confirmExam(ongoing.examId,ongoing.id);
  const review=c.querySelector('#l-review');
  if(review)review.onclick=()=>{LS.view='review';reviewView(c)};
  const query=c.querySelector('#l-q'), results=c.querySelector('#l-results');
  const search=()=>{
    LS.query=query.value;
    results.innerHTML=searchHTML(query.value);
    results.querySelectorAll('[data-hit]').forEach(b=>b.onclick=()=>{
      const [n,a]=b.dataset.hit.split('#');
      openLesson(Number(n),c,a);
    });
  };
  query.oninput=search;
  if(LS.query)search();
}
function taskCard(t){const ST={open:['Đang mở','info'],missing:['Quá hạn','bad'],on_time:['Hoàn thành','ok'],late:['Hoàn thành muộn','warn']}[t.status]||['','info'];return`<article class="l-task card"><div><p class="topic-label">${esc(t.className)} · hạn ${new Date(t.dueAt).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour12:false,day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}</p><h3>${esc(t.title)}</h3>${t.note?`<p class="small">${esc(t.note)}</p>`:''}<p class="small muted">Hoàn thành khi đọc ≥ 80% và trả lời hết câu hỏi kiểm tra nhanh.</p></div><div class="l-task-side"><span class="st st-${ST[1]}">${ST[0]}</span><button class="${t.status==='on_time'||t.status==='late'?'ghost':'primary'}" data-open="${t.lesson}">${t.status==='on_time'||t.status==='late'?'Xem lại':'Học ngay'} →</button></div></article>`}
let SEARCH=null;
function searchIndex(){if(SEARCH)return SEARCH;const flat=b=>b.t==='p'||b.t==='note'?b.text:b.t==='ul'?b.items.join(' '):b.t==='table'?[b.head,...b.rows].flat().join(' '):b.t==='flow'?b.steps.join(' '):b.t==='stack'?b.layers.join(' '):b.t==='code'?b.code:'';
 SEARCH=[];for(const l of LS.theory.lessons){SEARCH.push({n:l.id,a:'',title:`Bài ${lessonNumber(l.id)}. ${l.title}`,text:l.goals.join(' ')});for(const s of l.sections)SEARCH.push({n:l.id,a:s.id,title:`Bài ${lessonNumber(l.id)} · ${s.title}`,text:s.blocks.map(flat).join(' ')});SEARCH.push({n:l.id,a:'l-terms',title:`Bài ${lessonNumber(l.id)} · Thuật ngữ`,text:l.terms.map(t=>t.term+': '+t.def).join(' · ')});SEARCH.push({n:l.id,a:'l-cards',title:`Bài ${lessonNumber(l.id)} · Thẻ ghi nhớ`,text:l.cards.map(c=>c.front+' '+c.back).join(' · ')})}
 for(const x of SEARCH){x.plain=x.text.replace(/\*\*|`/g,'');x.key=norm(x.title+' '+x.plain)}return SEARCH}
function searchHTML(q){const words=norm(q).split(/\s+/).filter(w=>w.length>1);if(!words.length)return'';const hits=searchIndex().map(x=>({x,score:words.every(w=>x.key.includes(w))?words.reduce((a,w)=>a+(norm(x.title).includes(w)?3:1),0):0})).filter(h=>h.score).sort((a,b)=>b.score-a.score).slice(0,12);
 if(!hits.length)return'<p class="small muted">Không tìm thấy nội dung phù hợp.</p>';return`<ul class="l-hits">${hits.map(({x})=>{const k=norm(x.plain),i=Math.max(0,k.indexOf(words[0])-60);const snip=x.plain.slice(i,i+170);return`<li><button data-hit="${x.n}#${x.a}"><b>${esc(x.title)}</b><span>${i?'…':''}${hl(snip,words)}…</span></button></li>`}).join('')}</ul>`}
function hl(s,words){let out='',i=0;const k=norm(s);const marks=[];for(const w of words){let j=k.indexOf(w);while(j>=0){marks.push([j,j+w.length]);j=k.indexOf(w,j+w.length)}}marks.sort((a,b)=>a[0]-b[0]);for(const [a,b] of marks){if(a<i)continue;out+=esc(s.slice(i,a))+'<mark>'+esc(s.slice(a,b))+'</mark>';i=b}return out+esc(s.slice(i))}
/* ---------- reader ---------- */
function blockHTML(b){if(b.t==='p')return`<p>${md(b.text)}</p>`;if(b.t==='ul')return`<ul>${b.items.map(i=>`<li>${md(i)}</li>`).join('')}</ul>`;
 if(b.t==='table')return`<div class="l-table"><table><thead><tr>${b.head.map(h=>`<th>${md(h)}</th>`).join('')}</tr></thead><tbody>${b.rows.map(r=>`<tr>${r.map(x=>`<td>${md(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
 if(b.t==='note')return`<div class="l-note" role="note"><span aria-hidden="true">💡</span><p>${md(b.text)}</p></div>`;
 if(b.t==='flow')return`<div class="l-flow" role="img" aria-label="Sơ đồ: ${esc(b.steps.join(' → '))}">${b.steps.map((s,i)=>`<span class="l-fstep"><i>${i+1}</i>${md(s)}</span>`).join('<span class="l-farrow" aria-hidden="true">→</span>')}</div>`;
 if(b.t==='stack')return`<div class="l-stack" role="img" aria-label="Sơ đồ phân lớp: ${esc(b.layers.join(' / '))}">${b.layers.map((s,i)=>`<div style="--i:${i}">${md(s)}</div>`).join('')}</div>`;
 if(b.t==='code'){const i=LS.codes.push(b.code)-1;return`<figure class="l-code"><figcaption><span>${esc(b.lang.toUpperCase())}${b.live?' · kết quả hiển thị bên dưới':''}</span><span><button class="link" data-copy="${i}">Sao chép</button>${b.lang==='html'&&PLAY.has(LS.cur)?` <button class="link" data-try="${i}">Sửa thử ↗</button>`:''}</span></figcaption><pre><code>${esc(b.code)}</code></pre>${b.live?`<iframe class="l-preview" sandbox="" data-src="${i}" title="Kết quả hiển thị của ví dụ" loading="lazy"></iframe>`:''}</figure>`}return''}
const previewDoc=code=>(/<html[\s>]/i.test(code)?'':'<!doctype html><meta charset="utf-8"><style>body{font-family:system-ui,Arial,sans-serif;margin:12px;color:#111;background:#fff;font-size:15px}</style>')+code;
function videoCards(n){const v=LS.data?.videos?.[n]||{},list=[...(v.teacher||[]).map(x=>({...x,mine:true})),...(v.global||[])];if(!list.length)return'<p class="small muted">Chưa có video cho bài này.</p>';const watched=new Set(prog(n).videos||[]);
 return`<div class="l-videos">${list.map(x=>{const key=x.provider+':'+x.id;return`<article class="vcard" data-key="${esc(key)}"><div class="vframe"><button class="vplay" data-play="${esc(key)}" aria-label="Phát video: ${esc(x.title)}">${x.provider==='youtube'?`<img src="https://i.ytimg.com/vi/${esc(x.id)}/hqdefault.jpg" alt="" loading="lazy">`:''}<span class="vbtn" aria-hidden="true">▶</span></button></div><div class="vmeta"><b>${esc(x.title)}</b><small>${esc(x.author||'')} · ${x.provider==='youtube'?'YouTube':'Vimeo'}${x.mine?' · GV lớp bạn chọn':''}</small><button class="link vw ${watched.has(key)?'on':''}" data-watched="${esc(key)}">${watched.has(key)?'✓ Đã xem':'Đánh dấu đã xem'}</button></div></article>`}).join('')}</div><p class="fine">Video nhúng ở chế độ riêng tư nâng cao (youtube-nocookie). Chỉ hiển thị video đã được kiểm tra còn tồn tại.</p>`}
function embedURL(key){const [p,id]=key.split(':');return p==='youtube'?`https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0&modestbranding=1&playsinline=1`:`https://player.vimeo.com/video/${encodeURIComponent(id)}?dnt=1&autoplay=1`}
async function openLesson(n,c,anchor){await theory();if(!LS.data)await loadLearn();const L=lessonT(n);if(!c.isConnected)return;if(!L)return pathView(c);flushReading();LS.cur=n;LS.topic=L.topic;LS.codes=[];const p=prog(n);LS.maxRead=p.read||0;LS.sentRead=LS.maxRead;LS.sections=new Set(p.sections||[]);LS.sentSections=LS.sections.size;
 const idx=LS.theory.lessons.findIndex(l=>l.id===n),prev=LS.theory.lessons[idx-1],next=LS.theory.lessons[idx+1],mats=(LS.data.materials||[]).filter(m=>m.lesson===n),exams=(typeof dashboard==='object'&&dashboard?.exams||[]).filter(e=>e.kind==='lesson'&&e.lessonId===n);
 const toc=[['l-goals','Mục tiêu'],...L.sections.map(s=>[s.id,s.title]),['l-remember','Ghi nhớ'],['l-mistakes','Lỗi thường gặp'],['l-terms','Thuật ngữ'],['l-videos','Video bài giảng'],...(mats.length?[['l-materials','Tài liệu của giáo viên']]:[]),['l-cards','Thẻ ghi nhớ'],['l-checks','Kiểm tra nhanh'],...(PLAY.has(n)?[['l-play','Thực hành HTML/CSS']]:[])];
 c.innerHTML=`<div class="l-reader"><aside class="l-toc card" aria-label="Mục lục bài học"><p class="eyebrow">Đọc bài</p><nav>${toc.map(([a,t])=>`<a href="#${a}" data-toc="${a}">${esc(t)}</a>`).join('')}</nav><div class="l-toc-stats" id="l-stats"></div></aside>
 <div class="l-main"><article class="l-article" id="l-article">
 <section id="l-goals" class="l-goals"><h2>🎯 Mục tiêu bài học</h2><ul>${L.goals.map(g=>`<li>${md(g)}</li>`).join('')}</ul></section>
 ${L.sections.map((s,i)=>`<section id="${s.id}" class="l-sec" data-sec="${s.id}"><h2><span>${i+1}</span>${esc(s.title)}</h2>${s.blocks.map(blockHTML).join('')}</section>`).join('')}
 <section id="l-remember" class="l-remember"><h2>📌 Ghi nhớ</h2><ul>${L.remember.map(r=>`<li>${md(r)}</li>`).join('')}</ul></section>
 <section id="l-mistakes" class="l-sec"><h2>⚠ Lỗi thường gặp</h2><div class="l-mistakes">${L.mistakes.map(m=>`<div><p class="bad"><b>Sai:</b> ${md(m.wrong)}</p><p class="good"><b>Đúng:</b> ${md(m.right)}</p></div>`).join('')}</div></section>
 <section id="l-terms" class="l-sec"><h2>📖 Thuật ngữ</h2><dl class="l-terms">${L.terms.map(t=>`<div><dt>${md(t.term)}</dt><dd>${md(t.def)}</dd></div>`).join('')}</dl></section></article>
 <section id="l-videos" class="l-sec l-block"><h2>🎬 Video bài giảng</h2>${videoCards(n)}</section>
 ${mats.length?`<section id="l-materials" class="l-sec l-block"><h2>📎 Tài liệu của giáo viên</h2>${mats.map(m=>`<article class="l-mat card"><h3>${esc(m.title)}</h3><p class="fine">${esc(m.ownerName||'Giáo viên')} · ${esc((m.classNames||[]).join(', '))}</p><div class="l-rich">${cleanHTML(m.html)}</div>${(m.links||[]).length?`<ul class="l-links">${m.links.map(k=>`<li><a href="${esc(k.url)}" target="_blank" rel="noopener noreferrer nofollow">${esc(k.title)} ↗</a></li>`).join('')}</ul>`:''}</article>`).join('')}</section>`:''}
 <section id="l-cards" class="l-sec l-block"><h2>🃏 Thẻ ghi nhớ</h2><div id="fc"></div></section>
 <section id="l-checks" class="l-sec l-block quiz-stop"><h2>Tự kiểm tra cuối bài</h2><p class="small muted">Trả lời ${L.checks.length} câu theo nội dung vừa học.</p><p class="quiz-count" aria-live="polite"></p><nav class="quiz-steps" aria-label="Chọn câu hỏi">${L.checks.map((_,i)=>`<button data-step="${i}" aria-label="Câu ${i+1}">${i+1}</button>`).join('')}</nav><div id="qc"></div><div class="quiz-move"><button class="ghost" data-prev>← Câu trước</button><button class="primary" data-next>Câu tiếp →</button></div></section>
 ${PLAY.has(n)?`<section id="l-play" class="l-sec l-block"><h2>🧪 Thực hành HTML/CSS</h2><p class="small muted">Sửa mã bên trái, kết quả hiện ngay bên phải. Khung xem trước được cách li hoàn toàn: không chạy JavaScript, không truy cập tài khoản của bạn. Mã chỉ lưu trên máy này.</p><div class="l-play"><textarea id="pg-code" spellcheck="false" aria-label="Mã HTML/CSS"></textarea><iframe id="pg-out" sandbox="" title="Kết quả thực hành"></iframe></div><div class="l-play-actions"><select id="pg-sample" aria-label="Chọn ví dụ">${L.sections.flatMap(s=>s.blocks.filter(b=>b.t==='code'&&b.lang==='html').map(b=>`<option value="${LS.codes.indexOf(b.code)}">Ví dụ: ${esc(s.title)}</option>`)).join('')}</select><button class="ghost" id="pg-load">Nạp ví dụ</button><button class="ghost" id="pg-clear">Xóa</button></div></section>`:''}
 <div class="l-cta card"><div><h3>Sẵn sàng luyện đề Bài ${lessonNumber(n)}?</h3><p class="small muted">${exams.length?exams.length+' bộ đề trắc nghiệm theo bài này':'Luyện tập trong mục Đề theo bài'}</p></div><button class="primary" id="l-practice">Luyện đề bài này →</button></div>
 <nav class="l-nav">${prev?`<button class="ghost" data-go="${prev.id}">← Bài ${lessonNumber(prev.id)}. ${esc(prev.title)}</button>`:'<span></span>'}${next?`<button class="ghost" data-go="${next.id}">Bài ${lessonNumber(next.id)}. ${esc(next.title)} →</button>`:''}</nav></div></div>`;
 if(!c.isConnected)return;c.querySelectorAll('iframe[data-src]').forEach(f=>f.srcdoc=previewDoc(LS.codes[+f.dataset.src]));
 c.querySelectorAll('[data-copy]').forEach(b=>b.onclick=async()=>{try{await navigator.clipboard.writeText(LS.codes[+b.dataset.copy]);toast('Đã sao chép mã.')}catch{toast('Không sao chép được – hãy bôi đen để chép.',true)}});
 c.querySelectorAll('[data-try]').forEach(b=>b.onclick=()=>{const t=$('#pg-code');t.value=LS.codes[+b.dataset.try];t.dispatchEvent(new Event('input'));$('#l-play').scrollIntoView({behavior:'smooth'})});
 c.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>{openLesson(+b.dataset.go,c);scrollTo(0,0)});
 $('#l-practice').onclick=()=>{flushReading();if(typeof UI==='object')UI.query='bài '+lessonNumber(n)+' '+L.title;tab='lessons';renderStudent()};

 bindVideos(c,n);fcMount(n);bindChecks(c,n);if(PLAY.has(n))bindPlayground(n);statsHTML(n);
 mountLessonSteps(c,L,anchor);
}

function mountLessonSteps(c,L,anchor) {
  const main=c.querySelector('.l-main'), toc=c.querySelector('.l-toc');
  const read=['l-article','l-videos','l-materials'];
  const practice=PLAY.has(L.id)?[['Thực hành',['l-play']]]:[];
  const steps=[['Đọc bài',read],['Ôn thẻ',['l-cards']],...practice,['Tự kiểm tra',['l-checks']]];
  const go=c.querySelector('.l-nav'), exam=c.querySelector('.l-cta');
  c.insertAdjacentHTML('afterbegin',`<header class="lesson-guide">
    <button type="button" class="link" id="l-back">← Về lộ trình</button>
    <p>Chủ đề ${L.topic} · Bài ${lessonNumber(L.id)}${L.pages?' · SGK tr. '+esc(L.pages):''}</p><h1>${esc(L.title)}</h1>
    <div class="lesson-meter" aria-hidden="true"><i id="l-bar"></i></div>
    <nav aria-label="Các bước trong bài" class="lesson-steps">${steps.map(([name],i)=>`<button type="button" data-lesson-step="${i}"><span>${i+1}</span>${name}</button>`).join('')}</nav>
  </header>`);
  const controls=c.querySelectorAll('[data-lesson-step]');
  const panels=steps.map(([,ids])=>ids.map(id=>c.querySelector('#'+id)).filter(Boolean));
  const footer=document.createElement('div');
  footer.className='lesson-next';
  main.insertBefore(footer,exam);
  function show(i,target) {
    controls.forEach((b,j)=>{
      if(i===j)b.setAttribute('aria-current','step');
      else b.removeAttribute('aria-current');
      panels[j].forEach(panel=>{panel.hidden=i!==j});
    });
    toc.hidden=i!==0;
    c.querySelector('.l-reader').classList.toggle('single-step',i!==0);
    go.hidden=exam.hidden=i!==steps.length-1;
    footer.innerHTML=i<steps.length-1?`<button type="button" class="primary">Tiếp theo · ${steps[i+1][0]} →</button>`:'';
    if(footer.firstElementChild)footer.firstElementChild.onclick=()=>show(i+1);
    if(target)target.scrollIntoView({block:'start'});
    else {
      scrollTo(0,0);
      controls[i].focus({preventScroll:true});
    }
    if(i>0)flushReading();
  }
  controls.forEach((b,i)=>b.onclick=()=>show(i));
  toc.querySelectorAll('[data-toc]').forEach(a=>a.onclick=ev=>{
    ev.preventDefault();
    const target=document.getElementById(a.dataset.toc);
    if(target)show(Math.max(0,panels.findIndex(group=>group.some(panel=>panel.contains(target)))),target);
  });
  c.querySelectorAll('[data-try]').forEach(b=>{
    const fill=b.onclick;
    b.onclick=()=>{show(steps.findIndex(([,ids])=>ids.includes('l-play')));fill()};
  });
  c.querySelector('#l-back').onclick=()=>{flushReading();LS.cur=null;LS.view='path';pathView(c);scrollTo(0,0);(c.querySelector('[aria-current="step"]')||c.querySelector('.route-item button'))?.focus({preventScroll:true})};
  const target=anchor&&document.getElementById(anchor);
  show(target?Math.max(0,panels.findIndex(group=>group.some(panel=>panel.contains(target)))):0,target);
  trackReading(L.id);
}
function statsHTML(n){const el=$('#l-stats');if(!el)return;const p=prog(n);el.innerHTML=`${ring(p.percent,56)}<ul><li>Đọc lý thuyết <b>${Math.max(p.read,LS.maxRead)}%</b></li><li>Thẻ đã thuộc <b>${p.cardsMastered}/${p.cardsTotal}</b></li><li>Câu đúng <b>${p.checksCorrect}/${p.checksTotal}</b></li><li>Video <b>${p.videoWatched?'đã xem':'chưa xem'}</b></li></ul>${p.complete?'<p class="l-done">✓ Đã hoàn thành bài</p>':'<p class="fine">Hoàn thành: đọc ≥ 80% và trả lời hết câu hỏi nhanh.</p>'}`}
function bindVideos(c,n){c.querySelectorAll('[data-play]').forEach(b=>b.onclick=()=>{const key=b.dataset.play,f=document.createElement('iframe');f.src=embedURL(key);f.title=b.getAttribute('aria-label')||'Video bài giảng';f.allow='accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen';f.allowFullscreen=true;f.referrerPolicy='strict-origin-when-cross-origin';f.loading='lazy';b.replaceWith(f);
  let secs=0;const t=setInterval(()=>{if(!document.body.contains(f))return clearInterval(t);if(document.visibilityState==='visible')secs+=5;if(secs>=60){clearInterval(t);markWatched(n,key)}},5000)});
 c.querySelectorAll('[data-watched]').forEach(b=>b.onclick=()=>markWatched(n,b.dataset.watched))}
async function markWatched(n,key){const [provider,id]=key.split(':');if((prog(n).videos||[]).includes(key))return;try{await save(n,{video:{provider,id}});document.querySelectorAll(`[data-watched="${CSS.escape(key)}"]`).forEach(b=>{b.textContent='✓ Đã xem';b.classList.add('on')});statsHTML(n)}catch{}}
/* flashcards (Leitner boxes; due cards first) */
function fcMount(n,cards){const el=$('#fc');if(!el)return;const L=lessonT(n),p=prog(n),now=Date.now();const order=cards||L.cards.map((c,i)=>({lesson:n,index:i})).sort((a,b)=>{const ca=p.cards?.[a.index],cb=p.cards?.[b.index],ka=!ca?1:ca.due<=now?0:2+ca.box,kb=!cb?1:cb.due<=now?0:2+cb.box;return ka-kb||a.index-b.index});
 LS.fc={n,order,i:0,flipped:false,review:!!cards};fcDraw()}
function fcDraw(){const el=$('#fc'),s=LS.fc;if(!el||!s)return;if(s.i>=s.order.length){el.innerHTML=`<div class="fc-done"><p>🎉 ${s.review?'Đã ôn hết thẻ đến hạn!':'Bạn đã lướt hết bộ thẻ.'}</p><button class="ghost" id="fc-again">Ôn lại từ đầu</button></div>`;$('#fc-again').onclick=()=>{s.i=0;fcDraw()};return}
 const it=s.order[s.i],L=lessonT(it.lesson),card=L.cards[it.index],st=prog(it.lesson).cards?.[it.index],mastered=s.review?null:prog(s.n);
 el.innerHTML=`<div class="fc-meta"><span>Thẻ ${s.i+1}/${s.order.length}${s.review?` · Bài ${lessonNumber(it.lesson)}`:''}</span><span>${st?`Hộp ${st.box}/5${st.due<=Date.now()?' · đến hạn ôn':''}`:'Thẻ mới'}</span>${mastered?`<span>Đã thuộc ${mastered.cardsMastered}/${mastered.cardsTotal}</span>`:''}</div>
 <button class="fc-card ${s.flipped?'flipped':''}" id="fc-card" aria-live="polite" aria-label="${s.flipped?'Mặt sau':'Mặt trước'} – bấm để lật"><span class="fc-inner"><span class="fc-face fc-front"><small>CÂU HỎI</small>${md(card.front)}</span><span class="fc-face fc-back"><small>ĐÁP ÁN</small>${md(card.back)}</span></span></button>
 <div class="fc-actions"><button class="ghost" data-fc="0" ${s.flipped?'':'disabled'}>✗ Chưa thuộc</button><button class="ghost" id="fc-flip">↻ Lật thẻ</button><button class="primary" data-fc="1" ${s.flipped?'':'disabled'}>✓ Đã thuộc</button></div><p class="fine">Thẻ "đã thuộc" sẽ được hẹn ôn lại sau 1, 3, 7, 16, 35 ngày (lặp lại ngắt quãng). Thẻ "chưa thuộc" quay lại sau 10 phút.</p>`;
 const flip=()=>{s.flipped=!s.flipped;fcDraw()};$('#fc-card').onclick=flip;$('#fc-flip').onclick=flip;
 el.querySelectorAll('[data-fc]').forEach(b=>b.onclick=async()=>{el.querySelectorAll('button').forEach(x=>x.disabled=true);try{await save(it.lesson,{card:{index:it.index,known:b.dataset.fc==='1'}});s.i++;s.flipped=false;fcDraw();if(!s.review)statsHTML(s.n)}catch{fcDraw()}})}
function reviewView(c){const due=dueCards();c.innerHTML=`<div class="l-review"><button class="link" id="l-back">← Lộ trình học</button><h2>Ôn thẻ đến hạn</h2><p class="muted">${due.length} thẻ từ ${new Set(due.map(d=>d.lesson)).size} bài học đã đến lúc ôn lại.</p><div id="fc" class="card"></div></div>`;if(!c.isConnected)return;$('#l-back').onclick=()=>{LS.view='path';pathView(c)};if(!due.length){$('#fc').innerHTML='<p class="small">Không có thẻ nào đến hạn. Quay lại sau nhé!</p>';return}fcMount(due[0].lesson,shuffled(due,'review'+Date.now()))}
/* quick checks */
function checkHTML(n,q,k){const order=shuffled([0,1,2,3],`${user?.id}:${n}:${k}`),prev=prog(n).checks?.[k];return`<div class="qc ${prev?(prev.correct?'was-ok':'was-bad'):''}" data-k="${k}"><p class="qc-q"><b>Câu ${k+1}.</b> ${md(q.q)}${prev?` <span class="st st-${prev.correct?'ok':'warn'}">${prev.correct?'Đã trả lời đúng':'Đã trả lời – chưa đúng'}</span>`:''}</p><div class="qc-opts">${order.map((o,j)=>`<button class="qc-opt" data-c="${o}"><span class="letter">${'ABCD'[j]}</span><span>${md(q.options[o])}</span></button>`).join('')}</div><p class="qc-fb" hidden></p></div>`}
function bindChecks(c,n){
 const section=c.querySelector('#l-checks'),host=section.querySelector('#qc'),questions=lessonT(n).checks;
 let current=Math.max(0,questions.findIndex((_,i)=>!prog(n).checks?.[i]));
 function draw(focus=false){
  const answers=prog(n).checks||{},count=Object.keys(answers).length;
  section.querySelector('.quiz-count').textContent=count===questions.length?'Đã hoàn thành lượt ôn tập':`Đã trả lời ${count}/${questions.length} câu`;
  section.querySelectorAll('[data-step]').forEach((button,i)=>{
   button.disabled=false;button.classList.toggle('done',!!answers[i]);
   button.setAttribute('aria-label',`Câu ${i+1}, ${answers[i]?'đã trả lời':'chưa trả lời'}`);
   if(i===current)button.setAttribute('aria-current','step');else button.removeAttribute('aria-current');
  });
  section.querySelector('[data-prev]').disabled=current===0;
  section.querySelector('[data-next]').disabled=current===questions.length-1;
  host.innerHTML=checkHTML(n,questions[current],current);
  if(focus){const title=host.querySelector('.qc-q');title.tabIndex=-1;title.focus()}
 }
 draw();
 section.onclick=async event=>{
  const b=event.target.closest('button');if(!b||b.disabled)return;
  if(!b.hasAttribute('data-c')){
   if(b.hasAttribute('data-step'))current=Number(b.dataset.step);
   else if(b.hasAttribute('data-prev'))current--;
   else if(b.hasAttribute('data-next'))current++;
   draw(true);return;
  }
  section.querySelectorAll('button').forEach(button=>button.disabled=true);
  let result;
  try{result=(await save(n,{check:{index:current,choice:Number(b.dataset.c)}})).check}
  catch{if(host.isConnected)draw(true);return}
  if(!host.isConnected)return;
  draw();
  host.querySelectorAll('[data-c]').forEach(button=>{
   button.disabled=true;
   if(Number(button.dataset.c)===result.answer)button.classList.add('right');
   else if(button.dataset.c===b.dataset.c)button.classList.add('wrong');
  });
  const fb=host.querySelector('.qc-fb');fb.hidden=false;fb.tabIndex=-1;
  fb.className='qc-fb '+(result.correct?'ok':'bad');
  fb.innerHTML=`<b>${result.correct?'Chính xác!':'Xem lại một chút nhé.'}</b> ${md(questions[current].explain)} <button class="link" data-retry>Thử lại</button>`;
  fb.focus();statsHTML(n);
 };
}
/* playground: student's own sandbox – iframe sandbox="" (no scripts, opaque origin) + page CSP */
function bindPlayground(n){const t=$('#pg-code'),out=$('#pg-out'),KEY='ict12-play-'+(user?.id||'')+'-'+n;const first=LS.codes.find((c,i)=>$('#pg-sample')?.querySelector(`option[value="${i}"]`))||'<h1>Xin chào</h1>\n<p>Sửa mã ở đây.</p>';t.value=localStorage.getItem(KEY)||first;let timer;const draw=()=>{clearTimeout(timer);timer=setTimeout(()=>{const v=t.value.slice(0,20000);out.srcdoc=previewDoc(v);try{localStorage.setItem(KEY,v)}catch{}},250)};t.oninput=draw;draw();
 t.onkeydown=ev=>{if(ev.key==='Tab'){ev.preventDefault();const s=t.selectionStart;t.setRangeText('  ',s,t.selectionEnd,'end');draw()}};$('#pg-load').onclick=()=>{const i=+$('#pg-sample').value;if(LS.codes[i]!=null){t.value=LS.codes[i];draw()}};$('#pg-clear').onclick=()=>{t.value='';draw()}}
/* reading progress */
function trackReading(n){const art=$('#l-article'),bar=$('#l-bar');if(!art)return;const io=new IntersectionObserver(es=>{if(art.hidden||LS.cur!==n||!art.isConnected)return;for(const e of es)if(e.isIntersecting&&e.target.dataset.sec)LS.sections.add(e.target.dataset.sec)},{threshold:.35});art.querySelectorAll('[data-sec]').forEach(s=>io.observe(s));
 const onScroll=()=>{if(LS.cur!==n||!document.body.contains(art)){removeEventListener('scroll',onScroll);io.disconnect();return}const r=art.getBoundingClientRect(),pct=Math.max(0,Math.min(100,Math.round(100*(innerHeight-r.top)/Math.max(1,r.height))));if(art.hidden)return;bar.style.width=Math.max(pct,LS.maxRead)+'%';if(pct>LS.maxRead){LS.maxRead=pct;if(LS.maxRead-LS.sentRead>=10||pct===100)scheduleFlush()}if(LS.sections.size>LS.sentSections)scheduleFlush()};addEventListener('scroll',onScroll,{passive:true});onScroll()}
function scheduleFlush(){if(LS.flushTimer)return;LS.flushTimer=setTimeout(()=>{LS.flushTimer=null;flushReading()},4000)}
function flushReading(beacon){const n=LS.cur;if(!n||user?.role!=='student')return;if(LS.maxRead<=LS.sentRead&&LS.sections.size<=LS.sentSections)return;const payload={lesson:n,readPct:LS.maxRead,sections:[...LS.sections],videoCount:vidCount(n)};LS.sentRead=LS.maxRead;LS.sentSections=LS.sections.size;
 if(beacon){try{fetch('/api',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'learnProgress',data:payload})})}catch{}return}
 api('learnProgress',payload).then(x=>{setProg({lesson:n,...x.progress});statsHTML(n)}).catch(()=>{})}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')flushReading(true)});addEventListener('pagehide',()=>flushReading(true));
/* ---------- student dashboard + assignments ---------- */
window.learnPathMini=async function(el){if(!el||user?.role!=='student')return;try{await Promise.all([theory(),loadLearn()])}catch{return}const ps=LS.theory.lessons.map(l=>prog(l.id)),overall=Math.round(ps.reduce((a,p)=>a+p.percent,0)/ps.length),due=dueCards().length,next=nextLesson(),open=(LS.data.tasks||[]).filter(t=>t.status==='open'||t.status==='missing').length;
 el.innerHTML=`<div class="l-mini card"><div class="l-mini-head">${ring(overall,64)}<div><p class="eyebrow">LỘ TRÌNH HỌC</p><h3>Tự học lý thuyết · ${ps.filter(p=>p.complete).length}/${ps.length} bài</h3><p class="small muted">${due?due+' thẻ đến hạn ôn · ':''}${open?open+' nhiệm vụ học lý thuyết · ':''}Tiếp theo: Bài ${next}. ${esc(lessonT(next).title)}</p></div><button class="primary" id="l-mini-go">Học lý thuyết →</button></div><div class="l-mini-topics">${'ABCDEFG'.split('').map(t=>{const ls=LS.theory.lessons.filter(l=>l.topic===t);if(!ls.length)return '';const tp=Math.round(ls.reduce((a,l)=>a+prog(l.id).percent,0)/ls.length);return`<button data-topic="${t}" title="Chủ đề ${t}: ${esc(topicTitle(t))}"><b>${t}</b><span class="l-bar"><i style="width:${tp}%"></i></span><small>${tp}%</small></button>`}).join('')}</div></div>`;
 if(!el.isConnected)return;const go=()=>{tab='theory';LS.lesson=next;renderStudent()};el.querySelector('#l-mini-go').onclick=go;el.querySelectorAll('[data-topic]').forEach(b=>b.onclick=()=>{tab='theory';LS.view='path';renderStudent()})};
window.studyTasksHTML=async function(c){if(user?.role!=='student')return;try{await loadLearn(true)}catch{return}const ts=LS.data.tasks||[];if(!ts.length)return;await theory();if(!c.isConnected||tab!=='assignments')return;c.insertAdjacentHTML('beforeend',`<div class="section-head"><h2>Nhiệm vụ học lý thuyết</h2><p>${ts.length} nhiệm vụ</p></div><div class="l-tasks">${ts.map(taskCard).join('')}</div>`);c.querySelectorAll('.l-tasks [data-open]').forEach(b=>b.onclick=()=>{tab='theory';LS.lesson=+b.dataset.open;renderStudent()})};
/* ---------- staff: teacher/admin portal view ---------- */
window.learnPortalView=async function(m){await theory();const d=await api('learnData');LS.staffData=d;const S=LS.staff,admin=user.role==='admin';const tabs=[['progress','Tiến độ tự học'],['tasks','Giao học lý thuyết'],['materials','Tài liệu bài học'],['videos','Video bài giảng']];
 m.innerHTML=`<div class="p-head"><div><p class="eyebrow">${admin?'QUẢN TRỊ · CỔNG GIÁO VIÊN':'CỔNG GIÁO VIÊN'}</p><h1>Tự học & tài liệu</h1><p class="muted">Theo dõi học sinh tự học lý thuyết, giao bài đọc, thêm tài liệu và video cho từng bài.</p></div></div><div class="filter-chips">${tabs.map(([k,t])=>`<button class="fchip ${S.tab===k?'active':''}" data-lt="${k}">${t}</button>`).join('')}</div><div id="lt-body"></div>`;
 m.querySelectorAll('[data-lt]').forEach(b=>b.onclick=()=>{S.tab=b.dataset.lt;learnPortalView(m)});const body=$('#lt-body');const lessonOpts=sel=>(d.lessons||LS.theory.lessons).filter(l=>l.grade||l.id<=28).map(l=>`<option value="${l.id}" ${+sel===l.id?'selected':''}>Khối ${l.grade||12} · Bài ${lessonNumber(l.id)}. ${esc(l.title)}</option>`).join('');const classOpts=(write=false)=>d.classes.filter(c=>!write||c.canManage).map(c=>`<option value="${esc(c.id)}" ${S.cls===c.id?'selected':''}>${esc(c.name)}</option>`).join('');
 if(S.tab==='progress'){body.innerHTML=`<div class="toolbar"><select id="lp-class" aria-label="Lớp"><option value="">Tất cả lớp của tôi</option>${classOpts()}</select></div><div id="lp-out"><p class="loading">Đang tổng hợp…</p></div>`;const draw=async()=>{S.cls=$('#lp-class').value;const out=$('#lp-out');out.innerHTML='<p class="loading">Đang tổng hợp…</p>';try{const x=await api('learnClass',{classId:S.cls||undefined});out.innerHTML=classLearnHTML(x);out.querySelectorAll('[data-stu]').forEach(b=>b.onclick=()=>{PT.student=b.dataset.stu;renderPortal('report')})}catch(e){out.innerHTML=`<p class="small">${esc(e.message)}</p>`}};$('#lp-class').onchange=draw;draw()}
 if(S.tab==='tasks'){const tasks=d.tasks.slice().sort((a,b)=>b.createdAt.localeCompare(a.createdAt));body.innerHTML=`<form class="card p-form" id="tk-form"><h3>Giao nhiệm vụ "Học lý thuyết"</h3><div class="form-row"><label>Lớp<select name="classId" required>${classOpts(true)}</select></label><label>Bài học<select name="lesson">${lessonOpts(S.lesson)}</select></label><label>Hạn hoàn thành<input type="datetime-local" name="dueAt" required></label></div><label>Lời dặn (tuỳ chọn)<input name="note" maxlength="300" placeholder="Ví dụ: Đọc kĩ mục 2, làm hết câu hỏi nhanh trước tiết sau"></label><p class="fine">Học sinh hoàn thành khi đọc ≥ 80% lý thuyết và trả lời hết câu hỏi kiểm tra nhanh của bài. Nhiệm vụ hiện cùng mục "Bài được giao".</p><button class="primary">Giao nhiệm vụ</button></form><div id="tk-list"><p class="loading">Đang tải…</p></div>`;
  $('#tk-form').onsubmit=ev=>{ev.preventDefault();const f=new FormData(ev.target);run(ev.submitter,async()=>{await api('studyTaskSave',{classId:f.get('classId'),lesson:+f.get('lesson'),dueAt:new Date(f.get('dueAt')).toISOString(),note:f.get('note')});S.lesson=+f.get('lesson');toast('Đã giao nhiệm vụ học lý thuyết.');learnPortalView(m)})};
  if(!d.classes.length)$('#tk-form').insertAdjacentHTML('afterbegin','<p class="notice">Bạn cần có lớp trước khi giao nhiệm vụ.</p>');
  try{const x=tasks.length?await api('learnClass',{}):{tasks:[]};const counts=new Map((x.tasks||[]).map(t=>[t.id,t.counts]));$('#tk-list').innerHTML=tasks.length?`<div class="table-wrap"><table class="p-table"><thead><tr><th>Nhiệm vụ</th><th>Lớp</th><th>Hạn</th><th>Đúng hạn</th><th>Muộn</th><th>Chưa xong</th><th></th></tr></thead><tbody>${tasks.map(t=>{const c=counts.get(t.id)||{};return`<tr><td>${esc(t.title)}${t.note?`<br><small class="muted">${esc(t.note)}</small>`:''}</td><td>${esc(t.className)}</td><td>${fmtD(t.dueAt)}</td><td>${c.on_time??'—'}</td><td>${c.late??'—'}</td><td>${c.total!=null?c.missing+c.open:'—'}</td><td><button class="link" data-close="${esc(t.id)}">Hủy</button></td></tr>`}).join('')}</tbody></table></div>`:'<p class="small muted">Chưa giao nhiệm vụ nào.</p>';
   body.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>{if(confirm('Hủy nhiệm vụ này?'))run(b,async()=>{await api('studyTaskClose',{id:b.dataset.close});learnPortalView(m)})})}catch(e){$('#tk-list').innerHTML=`<p class="small">${esc(e.message)}</p>`}}
 if(S.tab==='materials'){const draft=S.draft||{lesson:S.lesson,classIds:[],title:'',html:'',links:[]};body.innerHTML=`<form class="card p-form" id="mt-form"><h3>${draft.id?'Sửa tài liệu':'Thêm tài liệu cho bài học'}</h3><div class="form-row"><label>Bài học<select name="lesson">${lessonOpts(draft.lesson)}</select></label><label>Tiêu đề<input name="title" maxlength="150" required value="${esc(draft.title)}" placeholder="Ví dụ: Phiếu học tập Bài 7"></label></div>
  <fieldset class="mt-classes"><legend>Hiển thị cho lớp</legend>${d.classes.filter(c=>c.canManage).map(c=>`<label class="pick-inline"><input type="checkbox" name="cls" value="${esc(c.id)}" ${draft.classIds.includes(c.id)?'checked':''}> ${esc(c.name)}</label>`).join('')||'<p class="small">Chưa có lớp.</p>'}</fieldset>
  <div class="rte"><div class="rte-bar" role="toolbar" aria-label="Định dạng">${[['bold','<b>B</b>'],['italic','<i>I</i>'],['underline','<u>U</u>'],['h3','H'],['insertUnorderedList','• Danh sách'],['insertOrderedList','1. Danh sách'],['createLink','🔗 Liên kết'],['removeFormat','⌫ Bỏ định dạng']].map(([c,t])=>`<button type="button" data-cmd="${c}">${t}</button>`).join('')}</div><div class="rte-area l-rich" id="mt-html" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Nội dung tài liệu">${cleanHTML(draft.html)}</div></div>
  <div id="mt-links">${(draft.links.length?draft.links:[{title:'',url:''}]).map(linkRow).join('')}</div><button type="button" class="link" id="mt-addlink">+ Thêm đường link (PDF, Google Drive, trang web…)</button><p class="fine">Nội dung được làm sạch trên máy chủ: chỉ giữ chữ đậm/nghiêng, tiêu đề, danh sách, trích dẫn, mã và liên kết http(s). Không cho phép script, iframe hay mã nhúng.</p><div class="p-actions"><button class="primary">${draft.id?'Lưu thay đổi':'Thêm tài liệu'}</button>${draft.id?'<button type="button" class="ghost" id="mt-cancel">Hủy sửa</button>':''}</div></form>
  <div class="section-head"><h2>Tài liệu đã thêm</h2><p>${d.materials.length} tài liệu</p></div><div class="mt-list">${d.materials.sort((a,b)=>a.lesson-b.lesson).map(x=>`<article class="card l-mat"><p class="topic-label">Bài ${x.lesson} · ${esc((x.classNames||[]).join(', '))}${admin?' · '+esc(x.ownerName||''):''}</p><h3>${esc(x.title)}</h3><div class="l-rich">${cleanHTML(x.html)}</div>${(x.links||[]).length?`<ul class="l-links">${x.links.map(k=>`<li><a href="${esc(k.url)}" target="_blank" rel="noopener noreferrer nofollow">${esc(k.title)} ↗</a></li>`).join('')}</ul>`:''}<div class="p-actions"><button class="link" data-edit="${esc(x.id)}">Sửa</button><button class="link" data-del="${esc(x.id)}">Xóa</button></div></article>`).join('')||'<p class="small muted">Chưa có tài liệu.</p>'}</div>`;
  const area=$('#mt-html');body.querySelectorAll('[data-cmd]').forEach(b=>b.onmousedown=ev=>{ev.preventDefault();const c=b.dataset.cmd;area.focus();if(c==='h3')document.execCommand('formatBlock',false,'h3');else if(c==='createLink'){const u=prompt('Địa chỉ liên kết (https://…)');if(u&&/^https?:\/\//i.test(u.trim()))document.execCommand('createLink',false,u.trim());else if(u)toast('Chỉ chấp nhận liên kết http:// hoặc https://',true)}else document.execCommand(c,false,null)});
  $('#mt-addlink').onclick=()=>$('#mt-links').insertAdjacentHTML('beforeend',linkRow({title:'',url:''}));const cancel=$('#mt-cancel');if(cancel)cancel.onclick=()=>{S.draft=null;learnPortalView(m)};
  $('#mt-form').onsubmit=ev=>{ev.preventDefault();const f=new FormData(ev.target);const links=[...body.querySelectorAll('.mt-link')].map(r=>({title:r.querySelector('[name=lt]').value,url:r.querySelector('[name=lu]').value.trim()})).filter(l=>l.url);run(ev.submitter,async()=>{await api('materialSave',{id:draft.id,lesson:+f.get('lesson'),title:f.get('title'),classIds:f.getAll('cls'),html:area.innerHTML,links});S.draft=null;S.lesson=+f.get('lesson');toast('Đã lưu tài liệu.');learnPortalView(m)})};
  body.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>{const x=d.materials.find(y=>y.id===b.dataset.edit);S.draft={id:x.id,lesson:x.lesson,title:x.title,html:x.html,links:x.links||[],classIds:d.classes.filter(c=>(x.classNames||[]).includes(c.name)).map(c=>c.id)};learnPortalView(m);scrollTo(0,0)});
  body.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{if(confirm('Xóa tài liệu này?'))run(b,async()=>{await api('materialDelete',{id:b.dataset.del});learnPortalView(m)})})}
 if(S.tab==='videos'){const v=d.videos[S.lesson]||{global:[],mine:[]};S.vlist=S.vlist&&S.vlist.lesson===S.lesson?S.vlist:{lesson:S.lesson,items:(admin?v.global:v.mine||[]).slice()};
  body.innerHTML=`<div class="toolbar"><select id="vd-lesson" aria-label="Bài học">${lessonOpts(S.lesson)}</select></div><div class="v-admin"><section class="card"><h3>${admin?'Danh sách video chung (mọi học sinh)':'Video của tôi cho lớp mình'}</h3><p class="small muted">${admin?'Video đã được kiểm tra tồn tại qua oEmbed. Học sinh thấy danh sách này ở mọi lớp.':'Học sinh các lớp của bạn thấy các video này trước danh sách chung. Mỗi video được máy chủ kiểm tra còn tồn tại và cho phép nhúng trước khi lưu.'}</p>
  <form id="vd-add" class="form-row"><input name="url" placeholder="Dán link YouTube (youtube.com/watch?v=…, youtu.be/…) hoặc Vimeo" required><button class="ghost">Kiểm tra & thêm</button></form><ol class="v-list">${S.vlist.items.map((x,i)=>`<li><img src="${x.provider==='youtube'?`https://i.ytimg.com/vi/${esc(x.id)}/default.jpg`:'data:,'}" alt="" loading="lazy"><span><b>${esc(x.title)}</b><small>${esc(x.author||'')} · ${x.provider}</small></span><span class="v-ops"><button class="link" data-up="${i}" ${i?'':'disabled'} aria-label="Lên">↑</button><button class="link" data-down="${i}" ${i<S.vlist.items.length-1?'':'disabled'} aria-label="Xuống">↓</button><button class="link" data-rm="${i}">Xóa</button></span></li>`).join('')||'<li class="muted small">Chưa có video.</li>'}</ol><div class="p-actions"><button class="primary" id="vd-save">Lưu danh sách</button></div></section>
  ${admin?'':`<section class="card"><h3>Danh sách video chung</h3><p class="small muted">Do quản trị viên quản lí; học sinh cũng thấy.</p><ol class="v-list">${(v.global||[]).map(x=>`<li><img src="https://i.ytimg.com/vi/${esc(x.id)}/default.jpg" alt="" loading="lazy"><span><b>${esc(x.title)}</b><small>${esc(x.author||'')}</small></span></li>`).join('')||'<li class="muted small">Chưa có.</li>'}</ol></section>`}</div>`;
  $('#vd-lesson').onchange=ev=>{S.lesson=+ev.target.value;S.vlist=null;learnPortalView(m)};
  $('#vd-add').onsubmit=ev=>{ev.preventDefault();const url=new FormData(ev.target).get('url');run(ev.submitter,async()=>{const x=await api('videoCheck',{url});if(S.vlist.items.some(y=>y.id===x.video.id))return toast('Video đã có trong danh sách.',true);if(S.vlist.items.length>=8)return toast('Tối đa 8 video mỗi bài.',true);S.vlist.items.push(x.video);toast('Video hợp lệ: '+x.video.title+' – nhớ bấm Lưu danh sách.');learnPortalView(m)})};
  body.querySelectorAll('[data-up],[data-down],[data-rm]').forEach(b=>b.onclick=()=>{const it=S.vlist.items;if(b.dataset.rm!=null)it.splice(+b.dataset.rm,1);else{const i=+(b.dataset.up??b.dataset.down),j=b.dataset.up!=null?i-1:i+1;[it[i],it[j]]=[it[j],it[i]]}learnPortalView(m)});
  $('#vd-save').onclick=ev=>run(ev.target,async()=>{await api('learnVideosSave',{lesson:S.lesson,scope:admin?'global':'mine',items:S.vlist.items.map(x=>({provider:x.provider,id:x.id}))});S.vlist=null;toast('Đã lưu danh sách video.');learnPortalView(m)})}};
const linkRow=l=>`<div class="mt-link form-row"><input name="lt" maxlength="150" placeholder="Tên tài liệu" value="${esc(l.title)}"><input name="lu" maxlength="500" placeholder="https://…" value="${esc(l.url)}"></div>`;
function classLearnHTML(x){if(!x.students.length)return'<div class="empty"><h2>Chưa có học sinh</h2><p>Lớp chưa có học sinh hoạt động.</p></div>';const avg=Math.round(x.students.reduce((a,s)=>a+s.totals.percent,0)/x.students.length),active=x.students.filter(s=>s.totals.started).length;const be=x.students.reduce((a,s)=>[a[0]+s.studiedBeforeExam,a[1]+s.lessonExams],[0,0]);
 return`<div class="metric-grid">${metric(avg+'%','tiến độ tự học TB')}${metric(active+'/'+x.students.length,'HS đã bắt đầu học')}${metric(x.students.reduce((a,s)=>a+s.totals.complete,0),'lượt hoàn thành bài')}${metric(be[1]?Math.round(100*be[0]/be[1])+'%':'—','lượt luyện đề có học lý thuyết trước')}</div>
 <div class="card"><h3>Mức độ tự học theo bài</h3><div class="l-heat">${x.lessons.map(l=>`<div class="hcell ${l.average>=80?'h-4':l.average>=50?'h-3':l.average>=20?'h-2':l.average>0?'h-1':'h-none'}" title="Bài ${l.lesson}. ${esc(l.title)}: TB ${l.average}% · ${l.complete} HS hoàn thành · ${l.started} HS đã mở"><b>${l.lesson}</b><span>${l.average}%</span></div>`).join('')}</div></div>
 <div class="table-wrap"><table class="p-table"><thead><tr><th>Học sinh</th><th>Lớp</th><th>Tiến độ</th><th>Bài hoàn thành</th><th>Thẻ thuộc</th><th>Câu đúng</th><th>Học trước khi luyện đề</th><th>Hoạt động gần nhất</th></tr></thead><tbody>${x.students.map(s=>`<tr><td><button class="link" data-stu="${esc(s.id)}">${esc(s.name)}</button></td><td>${esc(s.className)}</td><td><span class="l-bar sm"><i style="width:${s.totals.percent}%"></i></span> ${s.totals.percent}%</td><td>${s.totals.complete}/28</td><td>${s.totals.cardsMastered}/${s.totals.cardsTotal}</td><td>${s.totals.checksCorrect}/${s.totals.checksTotal}</td><td>${s.lessonExams?`${s.studiedBeforeExam}/${s.lessonExams} lượt`:'—'}</td><td>${s.lastActive?fmtD(s.lastActive):'—'}</td></tr>`).join('')}</tbody></table></div>`}
window.learnReportSection=async function(m,id){const host=$('#report');if(!host)return;const box=document.createElement('section');box.className='card rp-sec l-rp';box.innerHTML='<h2>Tự học lý thuyết</h2><p class="small muted">Đang tải…</p>';const foot=[...host.children].reverse().find(e=>/Thang đánh giá/.test(e.textContent)&&e.textContent.length<400);host.insertBefore(box,foot||null);
 try{await theory();const {learning:L}=await api('learnStudent',{id});const t=L.totals;const ST={on_time:'Đúng hạn',late:'Muộn',missing:'Chưa hoàn thành (quá hạn)',open:'Đang mở'};
  box.innerHTML=`<h2>Tự học lý thuyết</h2><div class="metric-grid">${metric(t.percent+'%','tiến độ chung')}${metric(t.complete+'/28','bài hoàn thành')}${metric(t.cardsMastered+'/'+t.cardsTotal,'thẻ đã thuộc')}${metric(t.checksCorrect+'/'+t.checksTotal,'câu kiểm tra đúng')}</div>
  <div class="l-heat">${L.lessons.map(l=>`<div class="hcell ${l.complete?'h-4':l.percent>=50?'h-3':l.percent>=20?'h-2':l.percent>0?'h-1':'h-none'}" title="Bài ${l.lesson}: ${l.percent}% · đọc ${l.read}% · thẻ ${l.cardsMastered}/${l.cardsTotal} · câu ${l.checksCorrect}/${l.checksTotal}${l.videoWatched?' · đã xem video':''}"><b>${l.lesson}</b><span>${l.percent}%</span></div>`).join('')}</div>
  ${L.tasks.length?`<h3>Nhiệm vụ học lý thuyết</h3><ul class="l-rp-list">${L.tasks.map(x=>`<li>${esc(x.title)} · hạn ${fmtD(x.dueAt)} · <b>${ST[x.status]}</b></li>`).join('')}</ul>`:''}
  <h3>Học lý thuyết trước khi luyện đề theo bài</h3>${L.beforeExam.length?`<ul class="l-rp-list">${L.beforeExam.slice(0,12).map(b=>`<li>${b.studied?'✓':'✗'} ${esc(b.title)} · ${fmtD(b.startedAt)}${b.score!=null?' · '+fmt(b.score)+' điểm':''} — ${b.studied?'đã đọc lý thuyết trước khi làm':'chưa đọc lý thuyết trước khi làm'}</li>`).join('')}</ul>`:'<p class="small muted">Chưa có lượt luyện đề theo bài.</p>'}`}catch(e){box.innerHTML=`<h2>Tự học lý thuyết</h2><p class="small">${esc(e.message)}</p>`}};
