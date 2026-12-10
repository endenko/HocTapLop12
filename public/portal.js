'use strict';
/* ICT12 staff workspaces and student reports, layered on app.js/ui.js globals. */
const PT={view:'overview',data:null,student:null,reportContext:null,cls:'',exam:'',grade:'',topic:'',cart:[],live:null,liveTimer:null,teacher:null,bank:{type:'mcq',lesson:'',level:'',q:''}};
const fmt=n=>n==null||!Number.isFinite(+n)?'—':(Math.round(n*100)/100).toLocaleString('vi-VN');
const fmtD=v=>v?new Date(v).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour12:false,day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}):'—';
const RATE_CLS={'Giỏi':'r-good','Khá':'r-fair','Đạt':'r-pass','Chưa đạt':'r-fail'};
const rateTag=r=>r?`<span class="rate ${RATE_CLS[r]}">${esc(r)}</span>`:'<span class="rate r-none">Chưa xếp</span>';
const ST={on_time:['Đúng hạn','ok'],late:['Làm bù sau hạn','warn'],missing:['Thiếu','bad'],open:['Đang mở','info'],in_progress:['Đang làm','info'],upcoming:['Sắp mở','muted']};
const stTag=s=>`<span class="st st-${(ST[s]||['',''])[1]}">${(ST[s]||[s])[0]}</span>`;
const VK={tab:'Chuyển tab',blur:'Rời cửa sổ',fullscreen:'Thoát toàn màn hình',reload:'Tải lại trang',shortcut:'Phím tắt bị chặn'};
function download(name,blob){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000)}
function downloadB64(name,b64){download(name,new Blob([Uint8Array.from(atob(b64),c=>c.charCodeAt(0))],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}))}
function downloadCSV(name,rows){const csv='\uFEFF'+rows.map(r=>r.map(v=>{let s=String(v??'');if(/^[=+\-@\t\r]/.test(s))s="'"+s;return/[",\n;]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s}).join(',')).join('\r\n');download(name,new Blob([csv],{type:'text/csv;charset=utf-8'}))}
async function run(btn,fn){if(btn)btn.disabled=true;try{return await fn()}catch(e){toast(e.message,true)}finally{if(btn)btn.disabled=false}}
const isAdminP=()=>user&&user.role==='admin';
/* ---------- charts (inline SVG, theme-aware via currentColor/CSS vars) ---------- */
function lineChart(points,{h=180,max=10,label=p=>p.title}={}){if(!points.length)return'<p class="small muted">Chưa có dữ liệu điểm.</p>';const w=640,pad=30,n=points.length,x=i=>pad+(n===1?(w-2*pad)/2:i*(w-2*pad)/(n-1)),y=v=>h-pad-(v/max)*(h-2*pad);
 const grid=[0,2.5,5,7.5,10].map(v=>`<line x1="${pad}" x2="${w-pad/2}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="4" y="${y(v)+4}" class="ax">${v}</text>`).join('');const path=points.map((p,i)=>(i?'L':'M')+x(i).toFixed(1)+' '+y(p.score).toFixed(1)).join(' ');
 return`<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="Biểu đồ điểm theo thời gian">${grid}<line x1="${pad}" x2="${w-pad/2}" y1="${y(5)}" y2="${y(5)}" class="pass"/><path d="${path}" class="line"/>${points.map((p,i)=>`<circle cx="${x(i)}" cy="${y(p.score)}" r="4" class="${p.practice?'dot practice':'dot'}"><title>${esc(label(p))}: ${fmt(p.score)} · ${fmtD(p.at)}</title></circle>`).join('')}</svg>`}
function barChart(rows,{h=170,valueKey='count',labelKey='label',color=i=>''}={}){const w=640,pad=26,max=Math.max(1,...rows.map(r=>r[valueKey])),bw=(w-2*pad)/rows.length;return`<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="Biểu đồ cột">${rows.map((r,i)=>{const bh=(r[valueKey]/max)*(h-2*pad);return`<rect x="${pad+i*bw+3}" y="${h-pad-bh}" width="${bw-6}" height="${bh}" rx="4" class="cbar ${color(i)}"><title>${esc(r[labelKey])}: ${r[valueKey]}</title></rect><text x="${pad+i*bw+bw/2}" y="${h-8}" class="ax" text-anchor="middle">${esc(r[labelKey])}</text>${r[valueKey]?`<text x="${pad+i*bw+bw/2}" y="${h-pad-bh-4}" class="ax v" text-anchor="middle">${r[valueKey]}</text>`:''}`}).join('')}</svg>`}
const heatColor=l=>!l.total?'h-none':l.total<5?'h-few':l.accuracy>=85?'h-4':l.accuracy>=65?'h-3':l.accuracy>=50?'h-2':'h-1';
function heatmap(ls){return`<div class="heat" role="list">${ls.map(l=>`<div class="hcell ${heatColor(l)}" role="listitem" title="Khối ${l.grade||12} · Bài ${lessonNumber(l.id)} – ${esc(l.title)}: ${l.total?l.accuracy+'% đúng / '+l.total+' lượt':'chưa có dữ liệu'}"><b>${l.id}</b><span>${l.total?l.accuracy+'%':'–'}</span></div>`).join('')}</div><div class="heat-legend"><span class="hcell h-1"></span>&lt;50% <span class="hcell h-2"></span>50–64 <span class="hcell h-3"></span>65–84 <span class="hcell h-4"></span>≥85 <span class="hcell h-few"></span>ít dữ liệu <span class="hcell h-none"></span>chưa làm</div>`}
const hbars=rows=>rows.length?`<div class="hbars">${rows.map(r=>`<div class="hbar"><span class="hb-label">${esc(r.label)}</span><span class="hb-track"><i style="width:${Math.max(2,r.value)}%" class="${r.value<50?'bad':r.value<65?'warn':'ok'}"></i></span><b>${r.value}%</b></div>`).join('')}</div>`:'<p class="small muted">Chưa có dữ liệu.</p>';
/* ---------- shell ---------- */
const adminGroups=[
  ['Quản lý trường',[['classes','Lớp học'],['teachers','Giáo viên'],['students','Học sinh']]],
  ['Dạy và học',[['assign','Giao đề & tiến độ'],['grading','Nhận xét bài'],['builder','Biên soạn đề'],['bank','Ngân hàng câu hỏi'],['learn','Học liệu'],['announce','Thông báo']]],
  ['Theo dõi',[['analytics','Báo cáo toàn trường'],['live','Trực tuyến']]],
  ['Hệ thống',[['diagnostics','Kiểm thử báo cáo'],['settings','Cài đặt']]]
];
const teacherMenu=[['overview','Tổng quan'],['classes','Lớp học'],['students','Học sinh'],['analytics','Báo cáo & đánh giá'],['assign','Giao đề & tiến độ'],['grading','Nhận xét bài'],['builder','Đề kiểm tra'],['bank','Ngân hàng câu hỏi'],['announce','Thông báo'],['learn','Tự học & tài liệu'],['live','Trực tuyến'],['diagnostics','Kiểm thử báo cáo'],['password','Mật khẩu']];
const adminSettingsItems=[
  ['examSettings','Cấu hình bộ đề','Mở hoặc đóng đề, chỉnh số lượt làm và thời điểm xem đáp án.'],
  ['curriculum','Phạm vi và học kỳ','Điều chỉnh phân phối học kỳ cho ngân hàng Tin học 12.'],
  ['import','Nhập đề từ tệp','Thêm đề từ danh sách câu hỏi có sẵn.'],
  ['ranking','Bảng xếp hạng','Chọn có hiển thị bảng xếp hạng cho học sinh đã đăng nhập.'],
  ['password','Đổi mật khẩu','Cập nhật mật khẩu của tài khoản đang đăng nhập.']
];
const adminSettingPages=new Set(adminSettingsItems.map(([key])=>key));
let portalRenderId=0;
function portalNav(current,adminMode){
 const button=([id,name])=>`<button type="button" data-pv="${id}" ${id===current?'aria-current="page" class="on"':''}>${staffIcon(id)}<span>${name}</span></button>`;
 if(!adminMode)return teacherMenu.map(button).join('');
 return button(['overview','Tổng quan'])+adminGroups.map(([label,items])=>`<section class="admin-nav-group"><p>${label}</p>${items.map(button).join('')}</section>`).join('');
}
async function renderPortal(view){
 const expected=++portalRenderId;
 if(view)PT.view=view;
 const current=PT.view, adminMode=isAdminP();
 const active=({report:PT.reportContext?'analytics':'students',teacher:'teachers'})[current]||(adminSettingPages.has(current)&&adminMode?'settings':current);
 clearInterval(PT.liveTimer);
 app.innerHTML=`<section data-view="${esc(current)}" class="portal ${adminMode?'portal-admin':'portal-teacher'}">
  <aside class="p-side no-print" aria-label="${adminMode?'Điều hướng quản trị':'Điều hướng giáo viên'}">
   <button class="staff-brand" type="button" data-pv="overview"><img src="/lq-mark.webp" width="42" height="42" alt=""><span><strong>Learning Quizz</strong><small>${adminMode?'Quản trị nhà trường':'Không gian giáo viên'}</small></span></button>
   <input class="p-find" type="search" aria-label="Tìm chức năng" placeholder="Tìm chức năng…"><p class="p-find-empty" hidden>Chưa có mục phù hợp.</p>
   <nav aria-label="Chức năng theo vai trò">${portalNav(active,adminMode)}</nav>
  </aside><div class="staff-content"><div class="staff-location"><span>${adminMode?'Quản trị':'Giảng dạy'}</span><span aria-hidden="true">/</span><strong id="staff-section"></strong></div><div class="p-main" id="p-main"><p class="loading">Đang tải…</p></div></div></section>`;
 const find=app.querySelector('.p-find'), main=app.querySelector('#p-main');
 const side=find.closest('aside');
 const fold=value=>value.toLocaleLowerCase('vi').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
 const links=[...side.querySelectorAll('nav [data-pv]')];
 app.querySelector('#staff-section').textContent=links.find(b=>b.dataset.pv===active)?.querySelector('span')?.textContent||'Tổng quan';
 side.querySelector('.staff-brand').onclick=()=>renderPortal('overview');
 find.oninput=()=>{
  const query=fold(find.value.trim());
  links.forEach(button=>button.hidden=!fold(button.textContent).includes(query));
  side.querySelectorAll('.admin-nav-group').forEach(group=>group.hidden=!group.querySelector('button:not([hidden])'));
  find.nextElementSibling.hidden=links.some(button=>!button.hidden);
 };
 links.forEach(button=>button.onclick=()=>{PT.student=null;PT.reportContext=null;renderPortal(button.dataset.pv)});
 try{
  if(current==='overview'){
   const data=await api(adminMode?'adminOverview':'teachingOverview');
   if(expected===portalRenderId&&main.isConnected)(adminMode?adminOverview:overview)(main,data);
   return;
  }
  if(current==='grading'){
   const data=await api('reviewQueue');
   if(expected===portalRenderId&&main.isConnected)gradingView(main,data);
   return;
  }
  if(adminMode&&(current==='settings'||adminSettingPages.has(current))){
   const data=['ranking','curriculum','examSettings','import'].includes(current)?await api('adminSettings',{section:current}):null;
   if(expected===portalRenderId&&main.isConnected)adminSettingsView(main,current,data);
   return;
  }
  const data=!PT.data||['overview','classes','students','assign','announce','builder','teachers'].includes(current)?await api('portalData'):PT.data;
  if(expected!==portalRenderId||!main.isConnected)return;
  PT.data=data;
  const routes={overview,classes:classesView,students:studentsView,report:reportView,analytics:analyticsView,assign:assignView,builder:builderView,bank:bankView,announce:announceView,live:liveView,learn:el=>learnPortalView(el),teachers:teachersView,teacher:teacherView,diagnostics:diagnosticsView,password:passwordHTML};
  await (routes[current]||overview)(main);
 }catch(e){
  if(expected!==portalRenderId||!main.isConnected)return;
  main.innerHTML=`<div class="empty"><h2>Chưa tải được dữ liệu</h2><p>${esc(e.message)}</p><button class="primary" data-retry>Thử lại</button></div>`;
  main.querySelector('[data-retry]').onclick=()=>renderPortal(current);
 }
}
function adminSettingsView(main,current,data){
 if(current==='settings'){
  main.innerHTML=head('Cài đặt hệ thống','')+`<div class="admin-settings-grid">${adminSettingsItems.map(([key,label,detail])=>`<button type="button" class="admin-action" data-settings="${key}">${workspaceIcon(key)}<span><strong>${label}</strong><small>${detail}</small></span><span aria-hidden="true">›</span></button>`).join('')}</div>`;
  main.querySelectorAll('[data-settings]').forEach(b=>b.onclick=()=>renderPortal(b.dataset.settings));
  return;
 }
 const label=adminSettingsItems.find(([key])=>key===current)[1];
 main.innerHTML=head(label,'','<button type="button" data-settings-back class="ghost">Về Cài đặt</button>')+'<div id="admin-content"></div>';
 main.querySelector('[data-settings-back]').onclick=()=>renderPortal('settings');
 const content=main.querySelector('#admin-content');
 if(data)admin=data;
 if(current==='import'){importHTML(content,data.lessons);return;}
 ({examSettings:examsHTML,curriculum:curriculumHTML,ranking:rankingSettings,password:passwordHTML})[current](content);
}
const head=(t,s,actions='')=>`<div class="p-head ${PT.view==='overview'?'p-head-feature':''}"><div><p class="eyebrow">${isAdminP()?'Quản trị hệ thống':'Không gian giáo viên'}</p><h1>${t}</h1>${s?`<p class="muted">${s}</p>`:''}</div><div class="p-actions">${actions}</div>${PT.view==='overview'?'<img class="p-head-art" src="/ict12-study-hero.webp" alt="" width="960" height="640">':''}</div>`;
const metric=(v,l,cls='')=>`<div class="metric ${cls}"><strong>${v}</strong><span>${l}</span></div>`;
const classOpts=(sel,all=false,write=false)=>(all?'<option value="">Tất cả lớp được cấp quyền</option>':'')+PT.data.classes.filter(c=>!write||c.canManage&&!c.disabled).map(c=>`<option value="${esc(c.id)}" ${sel===c.id?'selected':''}>${esc(c.name)} (${c.students} HS)</option>`).join('');
/* ---------- overview ---------- */
function staffHero(title,description,action,label){
 return `<header class="staff-hero"><div><p class="eyebrow">${isAdminP()?'Quản trị nhà trường':'Không gian giáo viên'}</p><h1>${title}</h1><p>${description}</p>
  <button type="button" data-desk-go="${action}">${label}<span aria-hidden="true"> ↗</span></button></div><img src="/lq-mark.webp" alt="" width="160" height="160"></header>`;
}
const staffIcon=key=>workspaceIcon(({grading:'assignments',diagnostics:'practice'})[key]||key);
function deskMetrics(items){
 return `<dl class="staff-metrics">${items.map(([key,label,value,note])=>`<div>${staffIcon(key)}<dt>${label}</dt><dd>${fmt(value)}</dd><small>${note}</small></div>`).join('')}</dl>`;
}
function deskActions(items){
 return `<section class="staff-panel"><h2>Thao tác nhanh</h2><div class="staff-actions">${items.map(([key,title])=>`<button type="button" data-desk-go="${key}">${staffIcon(key)}<strong>${title}</strong><span aria-hidden="true">›</span></button>`).join('')}</div></section>`;
}
function bindDesk(root){root.querySelectorAll('[data-desk-go]').forEach(b=>b.onclick=()=>renderPortal(b.dataset.deskGo))}
function adminOverview(main,data){
 const {counts,byGrade,missingOwners}=data;
 main.innerHTML=staffHero('Tổng quan nhà trường','Theo dõi các lớp đang hoạt động và phân công giáo viên.','classes','Quản lý lớp học')
 +deskMetrics([['classes','Lớp hoạt động',counts.classes,'Tất cả khối'],['teachers','Giáo viên hoạt động',counts.teachers,'Tài khoản đang mở'],['students','Học sinh hoạt động',counts.students,'Tài khoản đang mở'],['assign','Lớp cần phân công',counts.missingOwners,'Chưa có giáo viên hoạt động']])
 +`<div class="staff-panels"><section class="staff-panel"><h2>Quy mô theo khối</h2><table class="admin-grade-table"><thead><tr><th scope="col">Khối</th><th scope="col">Lớp</th><th scope="col">Học sinh</th></tr></thead>
  <tbody>${byGrade.map(row=>`<tr><th scope="row">Khối ${row.grade}</th><td>${fmt(row.classes)}</td><td>${fmt(row.students)}</td></tr>`).join('')}</tbody></table></section>
  ${deskActions([['teachers','Tài khoản giáo viên'],['students','Hồ sơ học sinh'],['analytics','Báo cáo toàn trường'],['diagnostics','Kiểm thử báo cáo']])}</div>
  <section class="staff-panel"><h2>Lớp cần phân công</h2>${missingOwners.length?`<ul class="admin-owner-list">${missingOwners.map(c=>`<li><strong>${esc(c.name)}</strong><span>${fmt(c.students)} học sinh</span></li>`).join('')}</ul><button type="button" class="ghost" data-desk-go="classes">Xem danh sách lớp</button>`:'<p class="muted">Hiện chưa có lớp nào cần phân công.</p>'}</section>`;
 bindDesk(main);
}
function assignmentRows(rows){
 if(!rows.length)return '<p class="muted">Chưa có đề được giao.</p>';
 return `<ul class="staff-progress">${rows.map(row=>`<li>${workspaceIcon('assign')}
  <div><strong>${esc(row.title)}</strong><small>${esc(row.className)} · Hạn ${fmtD(row.closesAt)}</small></div>
  <div class="staff-progress-value"><span>${row.submitted}/${row.eligible} đã nộp</span>${row.eligible?`<progress max="${row.eligible}" value="${row.submitted}" aria-label="Tiến độ nộp của ${esc(row.className)}"></progress>`:''}</div></li>`).join('')}</ul>`;
}
function overview(main,data){
 const {classCount,progress,pending}=data;
 main.innerHTML=staffHero('Xin chào, '+esc(user.name),'Theo dõi bài nộp và xem chủ đề học sinh cần ôn lại.','builder','Tạo đề kiểm tra')
 +deskMetrics([['classes','Lớp phụ trách',classCount,'Lớp đang hoạt động'],['assign','Lượt giao đề',progress.count,'Trong các lớp phụ trách'],['analysis','Đã nộp',progress.submitted,'Mỗi học sinh tính một lượt mỗi đề giao'],['grading','Chờ nhận xét',pending,'Bài thực hành đã nộp']])
 +`<div class="staff-panels"><section class="staff-panel"><div class="staff-panel-head"><h2>Lượt giao gần đây</h2><button type="button" class="ghost" data-desk-go="assign">Xem tất cả</button></div>${assignmentRows(progress.assignments)}</section>
 ${deskActions([['bank','Ngân hàng câu hỏi'],['assign','Giao đề'],['grading','Nhận xét bài'],['analytics','Báo cáo & đánh giá']])}</div>`;
 bindDesk(main);
}
function gradingView(main,{items,total}){
 main.innerHTML=head('Nhận xét bài thực hành','')+`<div class="staff-panel"><h2>${fmt(total)} bài chờ nhận xét</h2><div class="grading-queue">${items.map(item=>`<button type="button" class="admin-action" data-material="${esc(item.id)}">${staffIcon('grading')}<span><strong>${esc(item.title)}</strong><small>${esc(item.className)} · ${item.count} bài chờ</small></span><span aria-hidden="true">›</span></button>`).join('')||'<p class="muted">Chưa có bài thực hành cần nhận xét.</p>'}</div><div data-review-detail></div></div>`;
 const detail=main.querySelector('[data-review-detail]');
 let request=0;
 main.querySelectorAll('[data-material]').forEach(button=>button.onclick=()=>run(button,async()=>{
  const expected=++request,materialId=button.dataset.material;
  detail.textContent='Đang tải bài nộp…';
  try{
   const inbox=await api('exerciseInbox',{materialId});
   if(expected!==request||!detail.isConnected)return;
   const rows=inbox.rows.filter(row=>!row.feedback?.trim());
   detail.innerHTML=rows.map((row,index)=>`<form class="staff-feedback" data-feedback="${index}"><h3>${esc(row.name)}</h3><p class="staff-work">${esc(row.body)}</p>
    <label>Nhận xét<textarea name="feedback" required maxlength="5000" rows="3"></textarea></label><button class="primary">Gửi nhận xét</button></form>`).join('')||'<p class="muted">Bài nộp đã được nhận xét.</p>';
   detail.querySelectorAll('[data-feedback]').forEach(form=>form.onsubmit=event=>{
    event.preventDefault();
    const row=rows[Number(form.dataset.feedback)];
    return run(event.submitter,async()=>{
     await api('exerciseFeedback',{materialId,studentId:row.userId,submittedAt:row.submittedAt,body:form.elements.feedback.value});
     toast('Đã gửi nhận xét.');
     if(main.isConnected&&expected===request)renderPortal('grading');
    });
   });
  }catch(error){if(detail.isConnected&&expected===request)detail.textContent=error.message;}
 }));
}
function diagnosticsView(m){
 const local=['localhost','127.0.0.1','[::1]'].includes(location.hostname);
 m.innerHTML=head('Kiểm thử báo cáo','Đối chiếu kết quả thực tế với kết quả mong đợi.')+
  (local?`<section class="card diagnostics-card"><h2>Kiểm thử hộp đen</h2>
  <p class="muted">Chạy qua API của bản demo, từ đăng nhập và nhận đề đến chấm bài, phân quyền, ma trận và xuất Excel. Lượt nộp thử dùng tài khoản riêng.</p>
  <button class="primary no-print" id="run-blackbox-tests">Chạy kiểm thử hộp đen</button>
  <div id="blackbox-test-output" aria-live="polite"></div></section>`:'')+
  '<section class="card diagnostics-card"><h2>Kiểm thử công thức</h2><p class="muted">Đối chiếu cách tính điểm và đếm lỗi trên bộ mẫu cố định.</p><button class="ghost no-print" id="run-assessment-tests">Chạy kiểm thử công thức</button><div id="assessment-test-output" aria-live="polite"></div></section>';
 const value=n=>{
  if(n===null)return 'Chưa đủ dữ liệu';
  if(typeof n==='boolean')return n?'Có':'Không';
  if(Array.isArray(n))return n.map(value).join(' · ');
  return String(n);
 };
 const report=(output,{cases,at},exportable)=>{
  const passed=cases.filter(row=>row.passed).length;
  output.innerHTML=`<p><strong>${passed}/${cases.length} ca đạt</strong>${at?` <small class="muted">· ${fmtD(at)} (UTC+7)</small>`:''}</p>
  ${exportable?'<button type="button" class="ghost no-print" data-export-diagnostics>Tải biên bản CSV</button>':''}
  <div class="table-wrap"><table><thead><tr><th scope="col">Ca kiểm thử</th><th scope="col">Mong đợi</th><th scope="col">Thực tế</th><th scope="col">Kết quả</th></tr></thead><tbody>
  ${cases.map(row=>`<tr><th scope="row">${esc(row.name)}</th><td>${esc(value(row.expected))}</td><td>${esc(value(row.actual))}</td><td>${row.passed?'Đạt':'Lỗi'}</td></tr>`).join('')}</tbody></table></div>`;
  const exportButton=output.querySelector('[data-export-diagnostics]');
  if(exportButton)exportButton.onclick=()=>downloadCSV('ict12-kiem-thu-hop-den.csv',[
   ['Thời điểm UTC+7','Ca kiểm thử','Mong đợi','Thực tế','Kết quả'],
   ...cases.map(row=>[fmtD(at),row.name,value(row.expected),value(row.actual),row.passed?'Đạt':'Lỗi'])
  ]);
 };
 const bind=(buttonId,outputId,load,exportable)=>{
  const button=m.querySelector(buttonId),output=m.querySelector(outputId);
  if(!button)return;
  button.onclick=()=>run(button,async()=>{
   output.textContent='Đang chạy kiểm thử…';
   try{const result=await load();if(output.isConnected)report(output,result,exportable);}
   catch(error){output.textContent=error.message;}
  });
 };
 bind('#run-assessment-tests','#assessment-test-output',()=>api('assessmentDiagnostics'),false);
 bind('#run-blackbox-tests','#blackbox-test-output',async()=>{
  const response=await fetch('/demo-blackbox',{method:'POST',signal:AbortSignal.timeout(45000)});
  const data=await response.json();
  if(!response.ok)throw Error(response.status===404?'Hãy mở bản demo localhost để chạy kiểm thử hộp đen.':data.error);
  return data;
 },true);
}
const riskList=rows=>rows.length?`<ul class="plain risk">${rows.map(r=>`<li><button class="link" data-student="${esc(r.id)}">${esc(r.name)}</button> <small class="muted">${esc(r.className)}</small><br>${r.risks.map(x=>`<span class="chip warn">${esc(x)}</span>`).join(' ')}</li>`).join('')}</ul>`:'<p class="muted small">Không có học sinh nào cần cảnh báo. 👍</p>';
function bindStudentLinks(root,context=null){root.querySelectorAll('[data-student]').forEach(b=>b.onclick=()=>{PT.student=b.dataset.student;PT.reportContext=context;renderPortal('report')})}
/* ---------- classes ---------- */
async function classesView(m){const d=PT.data;
 m.innerHTML=head('Lớp học','Mỗi lớp có thể có một giáo viên phụ trách và nhiều giáo viên được xem báo cáo. Tên lớp là duy nhất trong trường.')+
 `<div class="p-grid2"><form class="card" id="cls-form"><h2>Tạo lớp mới</h2><label for="cls-name">Tên lớp</label><input id="cls-name" maxlength="50" required placeholder="12A1-2026"><label for="cls-year">Năm học</label><input id="cls-year" maxlength="20" placeholder="2026–2027">${isAdminP()?`<label for="cls-owner">Giáo viên phụ trách</label><select id="cls-owner"><option value="">(Quản trị viên)</option>${(d.teachers||[]).map(t=>`<option value="${esc(t.id)}">${esc(t.name)} · ${esc(t.username)}</option>`).join('')}</select>`:''}<div class="form-row"><button class="primary">Tạo lớp</button></div></form>
 <form class="card" id="imp-form"><h2>Nhập học sinh vào lớp</h2><p class="small muted">Tải lên tệp <b>Excel (.xlsx)</b> hoặc <b>CSV</b> có cột “Họ tên” (tuỳ chọn cột “Tài khoản”), hoặc dán mỗi dòng một họ tên. Hệ thống tự tạo tên đăng nhập và mật khẩu.</p><label for="imp-class">Lớp</label><select id="imp-class" required>${classOpts(PT.cls,false,true)}</select><label for="imp-file">Tệp danh sách</label><input type="file" id="imp-file" accept=".xlsx,.csv,.txt"><label for="imp-text">hoặc dán danh sách</label><textarea id="imp-text" rows="4" placeholder="Nguyễn Minh An&#10;Trần Thị Bình"></textarea><div class="form-row"><button class="ghost" type="button" id="imp-preview">Xem trước</button><button class="primary">Tạo tài khoản</button></div><div id="imp-out"></div></form></div>
 <div class="section-head"><h2>Danh sách lớp</h2></div><div class="class-cards">${d.classes.map(c=>`<article class="card class-card ${c.disabled?'archived':''}"><div><h3>${esc(c.name)}</h3><p class="small muted">${c.students} học sinh${c.schoolYear?' · '+esc(c.schoolYear):''}${c.disabled?' · đã lưu trữ':''}${c.canManage?'':' · chỉ xem báo cáo'}${isAdminP()?' · GV: '+esc((d.teachers||[]).find(t=>t.id===c.ownerId)?.name||'Quản trị viên'):''}</p></div><div class="row-actions"><button class="ghost sm" data-cstats="${esc(c.id)}">Phân tích</button><button class="ghost sm" data-cstudents="${esc(c.name)}">Học sinh</button>${c.canManage?`<button class="ghost sm" data-carch="${esc(c.id)}" data-v="${c.disabled?0:1}">${c.disabled?'Mở lại':'Lưu trữ'}</button>`:''}${isAdminP()?`<button class="ghost sm" data-caccess="${esc(c.id)}">Phân quyền</button>`:''}</div></article>`).join('')||'<p class="muted">Chưa có lớp nào.</p>'}</div>`;
 $('#cls-form').onsubmit=e=>{e.preventDefault();run(e.submitter,async()=>{const x=await api('classSave',{name:$('#cls-name').value,schoolYear:$('#cls-year').value,ownerId:$('#cls-owner')?.value||undefined});PT.cls=x.id;toast('Đã tạo lớp.');renderPortal('classes')})};
 const payload=async()=>{const f=$('#imp-file').files[0];if(f){if(f.size>140000)throw Error('Tệp quá lớn (tối đa 140 KB).');const buf=new Uint8Array(await f.arrayBuffer());let bin='';for(let i=0;i<buf.length;i+=8192)bin+=String.fromCharCode(...buf.subarray(i,i+8192));return{base64:btoa(bin),filename:f.name}}const t=$('#imp-text').value.trim();if(!t)throw Error('Chọn tệp hoặc dán danh sách.');return{text:/[,;\t]/.test(t.split('\n')[0])?t:'Họ tên\n'+t}};
 $('#imp-preview').onclick=e=>run(e.target,async()=>{const x=await api('studentsPreview',await payload());$('#imp-out').innerHTML=`<p class="small">Đọc được <b>${x.rows.length}</b> học sinh:</p><ol class="small preview">${x.rows.slice(0,50).map(r=>`<li>${esc(r.name)}${r.username?' · '+esc(r.username):''}</li>`).join('')}</ol>`});
 $('#imp-form').onsubmit=e=>{e.preventDefault();run(e.submitter,async()=>{const classId=$('#imp-class').value;if(!classId)throw Error('Hãy tạo lớp trước.');const x=await api('studentsImport',{classId,...await payload()});credentialsOut($('#imp-out'),x.results,'tai-khoan-hoc-sinh');PT.data=await api('portalData')})};
 m.querySelectorAll('[data-carch]').forEach(b=>b.onclick=()=>run(b,async()=>{await api('classArchive',{id:b.dataset.carch,archived:b.dataset.v==='1'});renderPortal('classes')}));
 m.querySelectorAll('[data-cstats]').forEach(b=>b.onclick=()=>{PT.cls=b.dataset.cstats;PT.grade='';PT.exam='';PT.topic='';renderPortal('analytics')});
 m.querySelectorAll('[data-cstudents]').forEach(b=>b.onclick=()=>{PT.studentFilter=b.dataset.cstudents;renderPortal('students')});
 m.querySelectorAll('[data-caccess]').forEach(button=>button.onclick=()=>editClassAccess(d.classes.find(c=>c.id===button.dataset.caccess)))}

function editClassAccess(c){
 const dialog=document.createElement('dialog');
 dialog.className='card class-access-dialog';
 const teachers=PT.data.teachers;
 const status=t=>t.locked?' (đã khóa)':'';
 const options=teachers.filter(t=>!t.locked||t.id===c.ownerId).map(t=>`<option value="${esc(t.id)}" ${t.id===c.ownerId?'selected':''}>${esc(t.name)}${status(t)}</option>`).join('');
 const viewers=teachers.filter(t=>!t.locked||c.reportViewerIds.includes(t.id)).map(t=>`<label class="pick-inline"><input type="checkbox" name="viewer" value="${esc(t.id)}" ${c.reportViewerIds.includes(t.id)?'checked':''}> ${esc(t.name)}${status(t)}</label>`).join('');
 dialog.innerHTML=`<form><h2>Phân quyền lớp ${esc(c.name)}</h2>
 <label for="class-access-owner">Giáo viên phụ trách</label>
 <select id="class-access-owner" name="owner"><option value="">Quản trị viên phụ trách</option>${options}</select>
 <fieldset><legend>Giáo viên được xem báo cáo</legend>
 <p class="small muted">Được xem danh sách, tiến độ, bài làm và xuất báo cáo của lớp.</p>
 ${viewers||'<p class="small muted">Chưa có giáo viên để cấp quyền.</p>'}</fieldset>
 <div class="form-row"><button class="ghost" type="button" data-cancel>Hủy</button><button class="primary">Lưu phân quyền</button></div></form>`;
 document.body.append(dialog);
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 dialog.querySelector('[data-cancel]').onclick=()=>dialog.close();
 const form=dialog.querySelector('form');
 const sync=()=>form.querySelectorAll('[name=viewer]').forEach(box=>{
  box.disabled=box.value===form.elements.owner.value;
 });
 form.elements.owner.onchange=sync;
 sync();
 form.onsubmit=e=>{
  e.preventDefault();
  run(e.submitter,async()=>{
   await api('classOwner',{classId:c.id,accessVersion:c.accessVersion,teacherId:form.elements.owner.value,reportViewerIds:new FormData(form).getAll('viewer')});
   dialog.close();
   toast('Đã lưu phân quyền lớp.');
   await renderPortal('classes');
  });
 };
 dialog.showModal();
}
function credentialsOut(el,results,file){const ok=results.filter(r=>!r.error),bad=results.filter(r=>r.error);el.innerHTML=`<div class="notice"><b>Đã tạo ${ok.length} tài khoản.</b> Mật khẩu chỉ hiển thị <b>một lần</b> — hãy tải về ngay.${bad.length?`<br>${bad.length} dòng lỗi: ${bad.map(b=>esc(b.name+' ('+b.error+')')).join(', ')}`:''}</div>${ok.length?`<div class="form-row"><button class="primary" type="button" id="cred-csv">⬇ Tải CSV (Excel)</button><button class="ghost" type="button" id="cred-print">🖨 In phiếu tài khoản</button></div><div class="table-wrap"><table class="cred"><thead><tr><th>Họ tên</th><th>Tài khoản</th><th>Mật khẩu</th><th>Lớp</th></tr></thead><tbody>${ok.map(r=>`<tr><td>${esc(r.name)}</td><td><code>${esc(r.username)}</code></td><td><code>${esc(r.password)}</code></td><td>${esc(r.className||'')}</td></tr>`).join('')}</tbody></table></div>`:''}`;
 if(ok.length){$('#cred-csv').onclick=()=>downloadCSV(file+'.csv',[['Họ tên','Tài khoản','Mật khẩu','Lớp','Địa chỉ'],...ok.map(r=>[r.name,r.username,r.password,r.className||'',location.origin])]);$('#cred-print').onclick=()=>{const w=document.createElement('div');w.className='print-slips';w.innerHTML=ok.map(r=>`<div class="slip"><b>${esc(r.name)}</b><span>${esc(r.className||'')}</span><span>Địa chỉ: ${esc(location.origin)}</span><span>Tài khoản: <code>${esc(r.username)}</code></span><span>Mật khẩu: <code>${esc(r.password)}</code></span></div>`).join('');document.body.appendChild(w);document.body.classList.add('printing-slips');print();setTimeout(()=>{w.remove();document.body.classList.remove('printing-slips')},500)}}}
/* ---------- students ---------- */
async function studentsView(m){const d=PT.data;const live=await api('liveStatus').catch(()=>({rows:[]}));const L=new Map(live.rows.map(r=>[r.id,r]));const filt=PT.studentFilter||'';
 m.innerHTML=head('Học sinh',`${d.students.length} học sinh trong các lớp ${isAdminP()?'toàn trường':'của bạn'}.`,`<button class="ghost" data-go="classes">＋ Nhập học sinh</button>`)+
 `<div class="toolbar p-toolbar"><input id="st-q" placeholder="Tìm tên, tài khoản" aria-label="Tìm học sinh"><select id="st-class" aria-label="Lọc lớp"><option value="">Tất cả lớp</option>${d.classes.map(c=>`<option ${filt===c.name?'selected':''}>${esc(c.name)}</option>`).join('')}</select><span class="spacer"></span><select id="mv-class" aria-label="Chuyển tới lớp">${classOpts('',false,true)}</select><button class="ghost" id="mv-btn">Chuyển lớp các HS đã chọn</button></div>
 <div class="table-wrap"><table class="p-table"><thead><tr><th><input type="checkbox" id="st-all" aria-label="Chọn tất cả"></th><th>Học sinh</th><th>Lớp</th><th>Trạng thái</th><th>Hoạt động</th><th></th></tr></thead><tbody id="st-body"></tbody></table></div><div id="st-out"></div>`;
 m.querySelector('[data-go]').onclick=()=>renderPortal('classes');
 const draw=()=>{const q=$('#st-q').value.toLowerCase(),c=$('#st-class').value;PT.studentFilter=c;const rows=d.students.filter(s=>(!c||s.className===c)&&(!q||(s.name+' '+s.username).toLowerCase().includes(q))).sort((a,b)=>a.className.localeCompare(b.className)||a.name.split(' ').at(-1).localeCompare(b.name.split(' ').at(-1),'vi'));
  $('#st-body').innerHTML=rows.map(s=>{const l=L.get(s.id)||{};return`<tr><td>${s.canManage?`<input type="checkbox" class="st-pick" value="${esc(s.id)}" aria-label="Chọn ${esc(s.name)}">`:''}</td><td><button class="link" data-student="${esc(s.id)}">${esc(s.name)}</button><br><small class="muted"><code>${esc(s.username)}</code></small></td><td>${esc(s.className)}</td><td>${s.locked?'<span class="st st-bad">Đã khóa</span>':l.inExam?`<span class="st st-info">● Đang làm bài ${esc(l.progress||'')}</span>`:l.online?'<span class="st st-ok">● Trực tuyến</span>':'<span class="st st-muted">Ngoại tuyến</span>'}</td><td><small>${l.lastSeen?fmtD(l.lastSeen):'—'}</small></td><td class="row-actions"><button class="ghost sm" data-student="${esc(s.id)}">Đánh giá</button>${s.canManage?`<button class="ghost sm" data-reset="${esc(s.id)}">Đặt lại MK</button><button class="ghost sm" data-lock="${esc(s.id)}" data-v="${s.locked?0:1}">${s.locked?'Mở khóa':'Khóa'}</button>`:''}</td></tr>`}).join('')||'<tr><td colspan="6" class="muted">Không có học sinh.</td></tr>';
  bindStudentLinks(m);m.querySelectorAll('[data-reset]').forEach(b=>b.onclick=()=>run(b,async()=>{if(!confirm('Đặt lại mật khẩu cho học sinh này? Phiên đăng nhập cũ sẽ bị đăng xuất.'))return;const x=await api('studentReset',{id:b.dataset.reset});credentialsOut($('#st-out'),[{...x,className:d.students.find(s=>s.id===b.dataset.reset)?.className}],'mat-khau-moi');$('#st-out').scrollIntoView({behavior:'smooth'})}));
  m.querySelectorAll('[data-lock]').forEach(b=>b.onclick=()=>run(b,async()=>{await api('studentLock',{id:b.dataset.lock,locked:b.dataset.v==='1'});PT.data=await api('portalData');renderPortal('students')}))};
 draw();$('#st-q').oninput=draw;$('#st-class').onchange=draw;$('#st-all').onchange=e=>m.querySelectorAll('.st-pick').forEach(x=>x.checked=e.target.checked);
 $('#mv-btn').onclick=e=>run(e.target,async()=>{const ids=[...m.querySelectorAll('.st-pick:checked')].map(x=>x.value);if(!ids.length)throw Error('Chọn ít nhất 1 học sinh.');const x=await api('studentMove',{ids,classId:$('#mv-class').value});toast('Đã chuyển '+x.moved+' học sinh.');PT.data=await api('portalData');renderPortal('students')})}
/* ---------- per-student evaluation ---------- */
async function reportView(m){
 const context=PT.reportContext;
 const {report:r}=await api('studentReport',{id:PT.student,currentClass:!!context,examId:context?.examId});
 if(!m.isConnected)return;
 PT.report=r;
 const scope=context?.examId?PT.data.exams.find(e=>e.id===context.examId)?.title||context.examId:context?'Lớp hiện tại':null;
 m.innerHTML=reportHTML(r,false,scope);
 bindReport(m,r);
 bindAssessment(m,r);
 if(typeof learnReportSection==='function')learnReportSection(m,PT.student);
}
const assessmentEmpty=(title,detail='')=>`<div class="assessment-empty"><b>${title}</b>${detail?`<p>${detail}</p>`:''}</div>`;
function topicRadar(rows,percentage=false){
 const bands='FEDCBA';
 const point=(i,r)=>{
  const angle=2*Math.PI*i/rows.length-Math.PI/2;
  return [145+r*Math.cos(angle),113+r*Math.sin(angle)].map(v=>Math.round(v*10)/10);
 };
 const outline=r=>rows.map((_,i)=>point(i,r).join(',')).join(' ');
 const hasValue=row=>percentage?row.accuracy!=null:!!row.band;
 const value=(row,i)=>point(i,percentage?84*row.accuracy/100:14*(bands.indexOf(row.band)+1));
 const hasAll=rows.every(hasValue);
 return `<svg class="topic-radar" viewBox="0 0 290 226" role="img" aria-label="${percentage?'Radar phần trăm trắc nghiệm A đến F':'Radar xếp hạng A đến F theo chủ đề'}">
 ${[14,28,42,56,70,84].map(r=>`<polygon points="${outline(r)}" class="radar-grid"/>`).join('')}
 ${rows.map((row,i)=>{const [x,y]=point(i,84),[tx,ty]=point(i,102);return `<line x1="145" y1="113" x2="${x}" y2="${y}" class="radar-grid"/><text x="${tx}" y="${ty+4}" text-anchor="middle">${esc(row.topic)}</text>`;}).join('')}
 ${hasAll?`<polygon class="radar-area" points="${rows.map((row,i)=>value(row,i).join(',')).join(' ')}"/>`:rows.map((row,i)=>{const next=(i+1)%rows.length;if(!hasValue(row)||!hasValue(rows[next]))return '';const [x,y]=value(row,i),[nx,ny]=value(rows[next],next);return `<line class="radar-profile" x1="${x}" y1="${y}" x2="${nx}" y2="${ny}"/>`;}).join('')}
 ${rows.map((row,i)=>{if(!hasValue(row))return '';const [x,y]=value(row,i);return `<circle class="radar-dot" cx="${x}" cy="${y}" r="4"><title>${esc(row.name)} · ${percentage?'':row.band+' · '}${fmt(row.accuracy)}%</title></circle>`;}).join('')}
 </svg>`;
}
function mcqRadarBody(rows){
 return `${rows.some(row=>row.accuracy!==null)?topicRadar(rows,true):assessmentEmpty('Chưa đủ dữ liệu','Radar cần ít nhất 3 câu trắc nghiệm ở một chủ đề.')}
 <div class="table-wrap"><table><thead><tr><th scope="col">Chủ đề</th><th scope="col">Tổng</th><th scope="col">Đúng</th><th scope="col">Sai</th><th scope="col">Bỏ trống</th><th scope="col">Điểm radar</th></tr></thead><tbody>
 ${rows.map(row=>`<tr><th scope="row">${esc(row.topic)} · ${esc(row.name)}</th><td>${row.total}</td><td>${row.correct}</td><td>${row.wrong}</td><td>${row.blank}</td><td>${row.accuracy===null?'Chưa đủ dữ liệu':fmt(row.accuracy)+'%'}</td></tr>`).join('')}
 </tbody></table></div>`;
}
function mcqRadarCard(radar,self){
 if(!radar)return '';
 return `<section class="card"><h2>Radar trắc nghiệm A–F theo khối</h2>
 <p class="muted">Điểm là số câu đúng chia tổng số câu, làm tròn một chữ số thập phân. Câu bỏ trống vẫn nằm trong tổng số câu. Mức tối thiểu là 3 câu mỗi chủ đề.</p>
 ${self?`<label>Khối <select data-radar-grade>${[10,11,12].map(n=>`<option value="${n}" ${radar.grade===n?'selected':''}>Khối ${n}</option>`).join('')}</select></label><button class="ghost no-print" data-radar-refresh>Tải lại radar</button>`:`<p class="small">Khối ${radar.grade}</p>`}
 <div data-radar-content aria-live="polite">${mcqRadarBody(radar.topics)}</div></section>`;
}
function bindMcqRadar(host){
 const select=host.querySelector('[data-radar-grade]');
 if(!select)return;
 const content=host.querySelector('[data-radar-content]');
 let request=0;
 const reload=async()=>{
  const id=++request,grade=Number(select.value);
  content.textContent='Đang tải radar khối '+grade+'…';
  try{
   const {radar}=await api('myRadar',{grade});
   if(content.isConnected&&id===request)content.innerHTML=mcqRadarBody(radar.topics);
  }catch(error){if(content.isConnected&&id===request)content.textContent=error.message;}
 };
 select.onchange=reload;
 host.querySelector('[data-radar-refresh]').onclick=reload;
}
function assessmentHTML(r,{self=false,classView=false,scope=null}={}){
 const rows=r.matrix;
 if(!rows)return '<section class="card"><h2>Đánh giá theo chủ đề</h2><p class="muted">Chọn một khối hoặc lớp để xem ma trận và số học sinh mắc lỗi. Mã chủ đề A–G có nội dung khác nhau tùy khối.</p></section>';
 const errors=rows.filter(row=>row.wrong||row.blank).sort((a,b)=>b.wrong-a.wrong||b.blank-a.blank);
 const max=Math.max(1,...errors.map(row=>row.wrong+row.blank));
 return `<div class="assessment" data-assessment>
  ${scope?`<p class="assessment-scope"><b>Phạm vi ma trận:</b> ${esc(scope)}</p>`:''}
  <div class="p-grid2 assessment-panels">
   <section class="card"><h2>Radar xếp hạng A–F theo chủ đề</h2><p class="muted">Điểm = số đúng / tổng câu. Tối thiểu 3 câu để xếp hạng.</p>
    ${rows.some(row=>row.band)?topicRadar(rows):assessmentEmpty('Chưa đủ dữ liệu','Radar sẽ xuất hiện khi có ít nhất 3 câu ở một chủ đề.')}
    <p class="assessment-scale">A ≥90% · B ≥80% · C ≥70% · D ≥60% · E ≥50% · F &lt;50%</p>
   </section>
   <section class="card"><h2>Phân bố câu sai theo chủ đề</h2><p class="muted">${self?'Tính trên bài kiểm tra đã được phép xem đáp án.':'Tính trên lượt làm đã nộp, không tính luyện tập.'}</p>
    ${errors.length?`<div class="assessment-key"><span>Câu sai</span><span>Bỏ trống</span></div><ul class="topic-bars">${errors.map(row=>`<li><button class="link topic-jump" data-topic-jump="${esc(row.topic)}"><b>${esc(row.topic)}</b> ${esc(row.name)}</button><span class="topic-track" aria-hidden="true"><i style="width:${100*row.wrong/max}%"></i><i style="width:${100*row.blank/max}%"></i></span><small>${row.wrong} sai · ${row.blank} trống${classView?` · ${row.wrongStudents} HS sai`:''}</small></li>`).join('')}</ul>`:assessmentEmpty('Chưa ghi nhận câu sai hoặc bỏ trống')}
   </section>
  </div>
  ${matrixCard(rows)}
  <section class="card"><h2>Kết quả theo chủ đề</h2><div class="table-wrap assessment-table"><table><thead><tr><th>Chủ đề</th><th>Tổng</th><th>Đúng</th><th>Sai</th><th>Bỏ trống</th><th>% đúng</th><th>Hạng</th>${classView?'<th>HS sai / đã làm</th>':''}</tr></thead><tbody>
   ${rows.map(row=>`<tr><th scope="row"><button class="link topic-jump" data-topic-jump="${esc(row.topic)}">${esc(row.topic)} · ${esc(row.name)}</button></th><td>${row.total}</td><td>${row.correct}</td><td>${row.wrong}</td><td>${row.blank}</td><td>${row.accuracy===null?'—':fmt(row.accuracy)+'%'}</td><td>${row.band?`<span class="assessment-band" data-band="${row.band}">${row.band}</span>`:'—'}</td>${classView?`<td>${row.wrongStudents}/${row.testedStudents}</td>`:''}</tr>`).join('')}
  </tbody></table></div></section>
  <section class="card assessment-detail">
   <div class="assessment-detail-head"><div><h2>${classView?'Học sinh cần ôn theo chủ đề':'Kiến thức cần ôn từ lỗi sai'}</h2><p class="muted">${classView?'Chọn chủ đề để xem từng học sinh có câu sai hoặc bỏ trống.':'Chọn chủ đề để xem các bài cần ôn lại.'}</p></div>
    <label class="no-print">Chủ đề<select data-review-topic><option value="">Tất cả chủ đề</option>${rows.filter(row=>row.total).map(row=>`<option value="${esc(row.topic)}">${esc(row.topic)} · ${esc(row.name)}</option>`).join('')}</select></label>
   </div><div data-review-results aria-live="polite"></div>
  </section>
 </div>`;
}
function bindAssessment(host,r,{self=false,classView=false,context=null}={}){
 const select=host.querySelector('[data-review-topic]'),output=host.querySelector('[data-review-results]');
 if(!select||!output)return;
 if(classView&&[...select.options].some(option=>option.value===PT.topic))select.value=PT.topic;
 const draw=()=>{
  const topic=select.value;
  if(classView){
   PT.topic=topic;
   const students=r.ranking.map(s=>{
    const records=topic?[s.topicStats[topic]].filter(Boolean):Object.values(s.topicStats);
    const wrong=records.reduce((sum,row)=>sum+row.wrong,0);
    const blank=records.reduce((sum,row)=>sum+row.blank,0);
    const topics=Object.entries(s.topicStats).filter(([key,v])=>(!topic||key===topic)&&(v.wrong||v.blank)).map(([key])=>key).join(', ');
    return {...s,wrong,blank,topics};
   }).filter(s=>s.wrong||s.blank).sort((a,b)=>b.wrong-a.wrong||b.blank-a.blank||a.name.localeCompare(b.name,'vi'));
   output.innerHTML=students.length?`<div class="table-wrap assessment-table review-roster"><table><thead><tr><th>Học sinh</th><th>Lớp</th><th>Chủ đề</th><th>Câu sai</th><th>Bỏ trống</th></tr></thead><tbody>${students.map(s=>`<tr><th scope="row"><button class="link" data-student="${esc(s.id)}">${esc(s.name)}</button></th><td>${esc(s.className)}</td><td>${esc(s.topics)}</td><td>${s.wrong}</td><td>${s.blank}</td></tr>`).join('')}</tbody></table></div>`:assessmentEmpty('Chưa có học sinh cần ôn ở phạm vi này');
   bindStudentLinks(output,context);
   return;
  }
  const lessons=r.reviewLessons.filter(row=>!topic||row.topic===topic);
  output.innerHTML=lessons.length?`<ul class="assessment-lessons">${lessons.map(row=>`<li><div><b>Bài ${row.number} · ${esc(row.title)}</b><small>Chủ đề ${esc(row.topic)} · ${row.wrong} sai · ${row.blank} bỏ trống</small></div>${self&&row.hasTheory?`<button class="ghost" data-review-lesson="${row.lesson}">Mở bài giảng</button>`:''}</li>`).join('')}</ul>`:assessmentEmpty('Chưa có gợi ý ôn tập');
  output.querySelectorAll('[data-review-lesson]').forEach(button=>button.onclick=()=>{tab='theory';LS.lesson=Number(button.dataset.reviewLesson);LS.anchor=null;renderStudent();});
 };
 select.onchange=draw;
 host.querySelectorAll('[data-topic-jump]').forEach(button=>{
  const topic=button.dataset.topicJump;
  button.disabled=![...select.options].some(option=>option.value===topic);
  button.onclick=()=>{select.value=topic;draw();select.focus({preventScroll:true});select.scrollIntoView({block:'center'});};
 });
 draw();
}
function reportHTML(r,self,scope=null){const s=r.summary;return`<article class="report" id="report">${self?'':`<div class="p-head no-print"><div><p class="eyebrow">ĐÁNH GIÁ CHI TIẾT HỌC SINH</p></div><div class="p-actions"><button class="ghost" id="rp-back">← ${scope?'Báo cáo lớp':'Danh sách'}</button><button class="primary" id="rp-print">In / Lưu PDF</button></div></div>`}
 <header class="rp-top"><div><h1>${esc(r.student.name)}</h1><p class="muted">${self?'Báo cáo học tập của tôi':'Tài khoản <code>'+esc(r.student.id)+'</code>'} · Lớp ${esc(r.student.className||'—')} · Lập lúc ${fmtD(r.generatedAt)} (UTC+7)</p></div><div class="rp-rating">${rateTag(s.rating)}<small>Mức đánh giá (TB ${s.recentAverage!=null?'10 bài gần nhất':'—'})</small></div></header>
 <div class="metric-grid rp-metrics">${metric(fmt(s.recentAverage??s.average),'Điểm TB gần đây /10')}${metric(fmt(s.best),'Điểm cao nhất')}${metric(s.gradedCount,'Bài kiểm tra')}${metric(s.practiceCount,'Lượt luyện tập')}${metric(esc(s.trend),'Xu hướng',s.trend==='Giảm sút'?'warn':'')}${metric(r.completion.rate==null?'—':r.completion.rate+'%','Hoàn thành bài giao đúng hạn')}</div>
 ${mcqRadarCard(r.radar,self)}${assessmentHTML(r,{self,scope})}<section class="card rp-remarks"><h2>Nhận xét</h2><ul>${r.remarks.map(x=>`<li>${esc(x)}</li>`).join('')}</ul><h3>Gợi ý ôn tập</h3><ol>${r.suggestions.map(x=>`<li>${esc(x)}</li>`).join('')}</ol></section>
 <div class="p-grid2"><section class="card"><h2>Diễn biến điểm</h2>${lineChart(r.timeline)}<p class="small muted">Chấm tròn rỗng = luyện tập; đường nét đứt = mốc 5 điểm.</p></section>
 <section class="card"><h2>Theo chủ đề</h2>${hbars(r.topics.filter(t=>t.total).map(t=>({label:'Chủ đề '+t.id+' · '+t.name,value:t.accuracy})))}<p class="small"><b>Mạnh:</b> ${r.strongest.map(x=>esc(x.label+' ('+x.accuracy+'%)')).join(', ')||'—'}<br><b>Cần củng cố:</b> ${r.weakest.map(x=>esc(x.label+' ('+x.accuracy+'%)')).join(', ')||'—'}</p></section></div>
 <section class="card"><h2>Mức độ thành thạo theo bài</h2>${heatmap(r.lessons)}</section>
 <div class="p-grid2"><section class="card"><h2>Thời gian làm bài</h2>${r.time.sampled?`<div class="metric-grid mini">${metric(fmt(r.time.average)+'s','TB mỗi câu')}${metric(fmt(r.time.median)+'s','Trung vị')}${metric(r.time.fastWrong,'Sai trong &lt;3s','warn')}${metric(r.time.timeouts,'Hết giờ')}</div>${barChart(r.time.buckets,{h:140})}`:'<p class="small muted">Chưa có dữ liệu thời gian (được ghi nhận từ phiên bản v3).</p>'}</section>
 <section class="card"><h2>Bài được giao</h2>${r.assignments.length?`<div class="table-wrap"><table><thead><tr><th>Bài</th><th>Hạn</th><th>Trạng thái</th><th>Điểm</th></tr></thead><tbody>${r.assignments.map(a=>`<tr><td>${esc(a.title)}</td><td><small>${fmtD(a.closesAt)}</small></td><td>${stTag(a.status)}</td><td>${fmt(a.score)}</td></tr>`).join('')}</tbody></table></div>`:'<p class="small muted">Chưa có bài giao cho lớp.</p>'}</section></div>
 ${self?'':`<section class="card"><h2>Câu hay sai & nhầm lẫn thường gặp</h2>${r.misconceptions.length?`<div class="notice small">${r.misconceptions.map(x=>`Bài ${x.lesson}: hay chọn “${esc(x.chosen)}” thay vì “${esc(x.correct)}” (${x.count} lần)`).join('<br>')}</div>`:''}${r.missed.length?`<div class="table-wrap"><table><thead><tr><th>Bài</th><th>Câu hỏi</th><th>Sai/Lượt</th><th>Hay chọn</th><th>Đáp án</th></tr></thead><tbody>${r.missed.map(q=>`<tr><td>${q.lesson}</td><td class="qtext">${esc(q.question)}</td><td>${q.wrong}/${q.seen}${q.repeated?' <span class="chip warn">lặp lại</span>':''}</td><td>${esc(q.commonWrong?.text||'')}</td><td>${esc(q.answerText)}</td></tr>`).join('')}</tbody></table></div>`:'<p class="small muted">Chưa có câu sai.</p>'}</section>
 <section class="card"><h2>Nhật ký chống gian lận</h2><p class="small">Tổng ${r.violations.total} sự kiện${Object.keys(r.violations.byKind).length?': '+Object.entries(r.violations.byKind).map(([k,v])=>esc((VK[k]||k)+' ×'+v)).join(', '):''}.</p>${r.violations.log.length?`<div class="table-wrap scroll-y"><table><thead><tr><th>Thời điểm (UTC+7)</th><th>Loại</th><th>Câu</th><th>Bài làm</th></tr></thead><tbody>${r.violations.log.map(v=>`<tr><td>${fmtD(v.at)}</td><td>${esc(VK[v.kind]||v.kind)}</td><td>${v.questionIndex!=null?v.questionIndex+1:'—'}</td><td><button class="link" data-attempt="${esc(v.attemptId)}">Xem</button></td></tr>`).join('')}</tbody></table></div>`:''}</section>`}
 <section class="card"><h2>Lịch sử làm bài</h2><div class="table-wrap"><table><thead><tr><th>Bắt đầu</th><th>Đề</th><th>Loại</th><th>Điểm</th><th>Thời lượng</th><th>Vi phạm</th>${self?'':'<th></th>'}</tr></thead><tbody>${r.attempts.map(a=>`<tr><td><small>${fmtD(a.startedAt)}</small></td><td>${esc(a.title)}</td><td>${a.practice?'Luyện tập':a.assignmentId?'Bài giao':'Kiểm tra'}</td><td>${a.status==='submitted'?'<b>'+fmt(a.score)+'</b>':a.status==='active'?'<span class="st st-info">Đang làm</span>':'<span class="st st-muted">Đã đóng</span>'}</td><td>${a.duration!=null?Math.round(a.duration/60)+' phút':'—'}</td><td>${a.violations||0}</td>${self?'':`<td><button class="link" data-attempt="${esc(a.id)}">Chi tiết</button></td>`}</tr>`).join('')||'<tr><td colspan="7" class="muted">Chưa có bài làm.</td></tr>'}</tbody></table></div><div id="attempt-detail"></div></section>
 ${self?'':`<section class="card no-print-notes"><h2>Ghi chú riêng của giáo viên</h2><p class="small muted">Chỉ giáo viên tạo ghi chú và quản trị viên xem được; học sinh không thấy.</p>${r.canManage?`<form id="note-form" class="no-print"><textarea id="note-text" rows="3" maxlength="2000" required placeholder="Ví dụ: Em tiến bộ ở chủ đề B, cần nhắc làm bài đúng hạn."></textarea><div class="form-row"><button class="primary">Lưu ghi chú</button></div></form>`:''}<ul class="notes">${r.notes.map(n=>`<li><p>${esc(n.text)}</p><small class="muted">${esc(n.authorName||n.authorId)} · ${fmtD(n.createdAt)}</small> ${r.canManage?`<button class="link no-print" data-note="${esc(n.id)}">Xóa</button>`:''}</li>`).join('')||'<li class="muted small">Chưa có ghi chú.</li>'}</ul></section>`}
 <p class="small muted rp-foot">Thang đánh giá: Giỏi ≥ 8,0 · Khá 6,5–&lt;8,0 · Đạt 5,0–&lt;6,5 · Chưa đạt &lt; 5,0 (theo điểm trung bình 10 bài kiểm tra gần nhất, không tính luyện tập). Nhận xét được hệ thống tự động tổng hợp, giáo viên cần xem xét trước khi sử dụng chính thức.</p></article>`}
function bindReport(m,r){const back=$('#rp-back');if(back)back.onclick=()=>{const target=PT.reportContext?'analytics':'students';PT.reportContext=null;renderPortal(target)};const pr=$('#rp-print');if(pr)pr.onclick=()=>print();bindAttemptLinks(m);
 const nf=$('#note-form');if(nf)nf.onsubmit=e=>{e.preventDefault();run(e.submitter,async()=>{await api('noteAdd',{studentId:r.student.id,text:$('#note-text').value});toast('Đã lưu ghi chú.');renderPortal('report')})};
 m.querySelectorAll('[data-note]').forEach(b=>b.onclick=()=>run(b,async()=>{if(!confirm('Xóa ghi chú này?'))return;await api('noteDelete',{id:b.dataset.note});renderPortal('report')}))}
function bindAttemptLinks(m){m.querySelectorAll('[data-attempt]').forEach(b=>b.onclick=()=>run(b,async()=>{const x=await api('attemptDetail',{id:b.dataset.attempt}),a=x.attempt,box=$('#attempt-detail');const val=(q,v)=>v==null?'<i>Bỏ trống</i>':q.type==='tf'?(v?'Đúng':'Sai'):esc(q.options?.[v]);
  box.innerHTML=`<div class="attempt-box"><div class="section-head"><h3>${esc(a.title)} · ${a.status==='submitted'?fmt(a.score)+'/10':a.status==='active'?'Đang làm '+esc(a.progress):'Đã đóng'}</h3><button class="link" id="ad-close">Đóng ✕</button></div><p class="small muted">${fmtD(a.startedAt)} → ${fmtD(a.finishedAt)} · ${esc(a.reason||'')} · ${a.violations.length} vi phạm</p>${a.answers.length?`<ol class="ad-list">${a.answers.map(q=>`<li class="${q.correct?'ok':'bad'}"><div class="qtext">${esc(q.question)}</div><small>Đã chọn: <b>${val(q,q.selected)}</b>${q.correct?' ✓':` ✗ · Đáp án: <b>${val(q,q.answer)}</b>`}${q.seconds!=null?` · ${q.seconds}s`:''} · Bài ${q.lesson} · ${esc(q.level||'')}</small></li>`).join('')}</ol>`:'<p class="small muted">Chưa có câu trả lời được chấm.</p>'}</div>`;$('#ad-close').onclick=()=>box.innerHTML='';box.scrollIntoView({behavior:'smooth',block:'start'})}))}
/* ---------- class analytics ---------- */
async function analyticsView(m){const d=PT.data;m.innerHTML=head(isAdminP()?'Báo cáo toàn trường':'Báo cáo & đánh giá','Lọc theo khối, lớp hoặc đề để xem các chủ đề học sinh cần ôn.',`<button class="ghost" id="an-export">⬇ Xuất Excel</button>`)+
 `<div class="toolbar p-toolbar"><select id="an-grade" aria-label="Khối"><option value="">Tất cả khối</option><option>10</option><option>11</option><option>12</option></select><select id="an-class" aria-label="Lớp">${classOpts(PT.cls,true)}</select><select id="an-exam" aria-label="Đề"><option value="">Tất cả bài (không tính luyện tập)</option>${d.exams.map(e=>`<option value="${esc(e.id)}" ${PT.exam===e.id?'selected':''}>${esc(e.title)}</option>`).join('')}</select></div><div id="an-out"><p class="loading">Đang phân tích…</p></div><section class="card"><h2>So sánh các lớp</h2><div id="an-compare"><p class="loading">…</p></div></section>`;
 const gradeControl=m.querySelector('#an-grade'),classControl=m.querySelector('#an-class'),examControl=m.querySelector('#an-exam'),out=m.querySelector('#an-out');
 gradeControl.value=PT.grade;
 const filterClasses=()=>{for(const option of classControl.options){
   const c=d.classes.find(row=>row.id===option.value);
   option.hidden=!!(c&&gradeControl.value&&(c.grade||Number(/^(?:lớp\s*)?(10|11|12)(?!\d)/i.exec(c.name.trim())?.[1]||12))!==Number(gradeControl.value));
 }};
 filterClasses();
 let revision=0;
 const load=async()=>{
  const request=++revision;
  PT.cls=classControl.value;PT.exam=examControl.value;PT.grade=gradeControl.value;
  const context={grade:PT.grade,classId:PT.cls||undefined,examId:PT.exam||undefined};
  out.innerHTML='<p class="loading">Đang phân tích…</p>';
  let a;
  try{({analytics:a}=await api('classStats',context));}
  catch(error){if(out.isConnected&&request===revision)out.innerHTML=`<div class="empty" role="alert">${esc(error.message)}</div>`;return;}
  if(!out.isConnected||request!==revision)return;
  const s=a.summary;
  out.innerHTML=`<div class="metric-grid p-metrics">${metric(s.students,'Học sinh')}${metric(fmt(s.average),'Điểm TB các bài')}${metric(s.passRate==null?'—':s.passRate+'%','Bài đạt ≥ 5')}${metric(s.completionRate==null?'—':s.completionRate+'%','Hoàn thành đúng hạn')}${metric(s.atRisk,'Cần quan tâm','warn')}</div>
  ${assessmentHTML(a,{classView:true})}<div class="p-grid2"><section class="card"><h2>Phân bố điểm (${s.attempts} bài)</h2>${barChart(a.histogram,{color:i=>i<5?'low':i<8?'mid':'high'})}</section><section class="card"><h2>Xếp mức học sinh</h2>${barChart(Object.entries(s.ratingCounts).map(([label,count])=>({label,count})),{color:i=>['high','mid','pass','low'][i]})}<p class="small muted">Trung vị ${fmt(s.median)} · HS có TB ≥ 5: ${s.studentPassRate==null?'—':s.studentPassRate+'%'}</p></section></div>
  <div class="p-grid2"><section class="card"><h2>Chủ đề / bài yếu nhất</h2>${hbars([...a.topics.map(t=>({label:'Chủ đề '+t.id,value:t.accuracy})),...a.lessons.slice(0,6).map(l=>({label:'Bài '+l.id+' · '+l.title,value:l.accuracy}))].sort((x,y)=>x.value-y.value).slice(0,10))}</section><section class="card"><h2>Học sinh cần quan tâm</h2>${riskList(a.atRisk.slice(0,12))}</section></div>
  ${a.trend.length?`<section class="card"><h2>Điểm trung bình theo tháng</h2>${lineChart(a.trend.map(t=>({score:t.average,at:t.month+'-01',title:t.month+' ('+t.n+' bài)'})))}</section>`:''}
  <section class="card"><h2>Bảng xếp hạng</h2><div class="table-wrap"><table class="p-table"><thead><tr><th>#</th><th>Học sinh</th><th>Lớp</th><th>TB gần đây</th><th>Mức</th><th>Số bài</th><th>Xu hướng</th><th>Bài giao</th><th>Vi phạm</th></tr></thead><tbody>${a.ranking.map(r=>`<tr class="${r.atRisk?'risk-row':''}"><td>${r.rank??'—'}</td><td><button class="link" data-student="${esc(r.id)}">${esc(r.name)}</button></td><td>${esc(r.className)}</td><td><b>${fmt(r.recentAverage)}</b></td><td>${rateTag(r.rating)}</td><td>${r.count}</td><td>${esc(r.trend)}</td><td>${r.completion.onTime}/${r.completion.onTime+r.completion.late+r.completion.missing}${r.completion.missing?` <span class="chip warn">thiếu ${r.completion.missing}</span>`:''}</td><td>${r.violations}</td></tr>`).join('')||'<tr><td colspan="9" class="muted">Chưa có học sinh.</td></tr>'}</tbody></table></div></section>
  <section class="card"><h2>Phân tích câu hỏi</h2><p class="small muted">p = tỉ lệ làm đúng (độ khó); D = độ phân biệt giữa nhóm 27% điểm cao và 27% điểm thấp (D ≥ 0,3 tốt; &lt; 0,2 cần xem lại). Thanh màu = tỉ lệ chọn từng phương án (xanh = đáp án đúng).</p><div class="table-wrap scroll-y tall"><table class="p-table items"><thead><tr><th>Câu</th><th>Bài</th><th>n</th><th>p</th><th>D</th><th>Lựa chọn</th><th>Cảnh báo</th></tr></thead><tbody>${a.items.slice(0,150).map(i=>`<tr><td class="qtext">${esc(i.question)}</td><td>${i.lesson}<br><small>${esc(i.level||'')}</small></td><td>${i.n}</td><td><b>${fmt(i.p)}</b><br><small>${i.difficulty}</small></td><td>${i.discrimination==null?'—':fmt(i.discrimination)}</td><td><div class="dist">${i.choices.map((c,k)=>`<span class="${k===i.answer?'key':''}" style="flex:${Math.max(c,0.0001)}" title="${esc((i.type==='mcq'?'ABCD'[k]+'. ':'')+(i.options?.[k]||''))}: ${c}">${i.type==='mcq'?'ABCD'[k]:k?'S':'Đ'}${c}</span>`).join('')}${i.blank?`<span class="blank" style="flex:${i.blank}" title="Bỏ trống: ${i.blank}">∅${i.blank}</span>`:''}</div></td><td>${i.flags.map(f=>`<span class="chip warn">${esc(f)}</span>`).join(' ')}</td></tr>`).join('')||'<tr><td colspan="7" class="muted">Chưa có bài làm được chấm.</td></tr>'}</tbody></table></div></section>`;bindStudentLinks(out,context);bindAssessment(out,a,{classView:true,context});};
 gradeControl.onchange=()=>{classControl.value='';PT.topic='';filterClasses();load();};
 classControl.onchange=examControl.onchange=()=>{PT.topic='';load();};
 m.querySelector('#an-export').onclick=e=>run(e.target,async()=>{const x=await api('classExport',{grade:gradeControl.value,classId:classControl.value||undefined,examId:examControl.value||undefined});downloadB64(x.filename,x.base64)});
 await load();if(!m.isConnected)return;run(null,async()=>{const c=await api('classCompare');if(!m.isConnected)return;m.querySelector('#an-compare').innerHTML=c.rows.length?`<div class="table-wrap"><table class="p-table"><thead><tr><th>Lớp</th><th>HS</th><th>HS đã làm bài</th><th>Điểm TB</th><th>Bài đạt ≥5</th><th>Hoàn thành đúng hạn</th><th>Giỏi/Khá/Đạt/Chưa đạt</th><th>Chủ đề yếu nhất</th><th>Cần quan tâm</th></tr></thead><tbody>${c.rows.map(r=>`<tr><td><b>${esc(r.name)}</b></td><td>${r.students}</td><td>${r.activeStudents}</td><td>${fmt(r.average)}</td><td>${r.passRate==null?'—':r.passRate+'%'}</td><td>${r.completionRate==null?'—':r.completionRate+'%'}</td><td>${Object.values(r.ratingCounts).join(' / ')}</td><td>${r.weakest?'Chủ đề '+r.weakest.id+' ('+r.weakest.accuracy+'%)':'—'}</td><td>${r.atRisk}</td></tr>`).join('')}</tbody></table></div>`:'<p class="muted small">Chưa có lớp.</p>'})}
/* ---------- assignments ---------- */
const localISO=t=>{const d=new Date(t-new Date().getTimezoneOffset()*60000);return d.toISOString().slice(0,16)};
async function assignView(m){const d=PT.data,now=Date.now();const mine=d.exams.filter(e=>e.ownerId);
 m.innerHTML=head('Giao bài','Giao đề trong ngân hàng hoặc đề bạn tự tạo cho từng lớp, có giờ mở/đóng, số lượt làm và thời điểm hiện đáp án.')+
 `<form class="card" id="as-form"><div class="p-form-grid"><div><label for="as-class">Lớp</label><select id="as-class" required>${classOpts(PT.cls,false,true)}</select></div><div><label for="as-exam">Đề</label><select id="as-exam" required></select></div>
 <div><label for="as-open">Mở lúc</label><input type="datetime-local" id="as-open" required value="${localISO(now)}"></div><div><label for="as-close">Đóng lúc</label><input type="datetime-local" id="as-close" required value="${localISO(now+7*86400000)}"></div>
 <div><label for="as-limit">Số lượt làm tối đa</label><input type="number" id="as-limit" min="1" max="20" value="1"></div><div><label for="as-show">Hiện đáp án</label><select id="as-show"><option value="after_close">Sau khi đóng bài</option><option value="after_submit">Ngay sau khi nộp</option><option value="never">Không hiện</option></select></div></div><div class="form-row"><button class="primary">Giao bài</button></div></form>
 <section class="staff-panel" id="assignment-progress"><h2>Tiến độ nộp bài</h2><p class="muted">Đang tải…</p></section><div class="section-head"><h2>Bài đã giao</h2></div><div class="table-wrap"><table class="p-table"><thead><tr><th>Bài</th><th>Lớp</th><th>Mở</th><th>Đóng</th><th>Lượt</th><th>Đáp án</th><th>Trạng thái</th><th></th></tr></thead><tbody>${d.assignments.map(a=>`<tr><td><b>${esc(a.title)}</b></td><td>${esc(a.className)}</td><td><small>${fmtD(a.opensAt)}</small></td><td><small>${fmtD(a.closesAt)}</small></td><td>${a.attemptLimit||'—'}</td><td><small>${({after_close:'Sau khi đóng',after_submit:'Sau khi nộp',never:'Không'})[a.showAnswers]||'Theo đề'}</small></td><td>${a.disabled?'<span class="st st-muted">Đã hủy</span>':now<a.opensAt?'<span class="st st-muted">Sắp mở</span>':now<a.closesAt?'<span class="st st-info">Đang mở</span>':'<span class="st st-ok">Đã đóng</span>'}</td><td class="row-actions"><button class="ghost sm" data-astats="${esc(a.examId)}" data-aclass="${esc(a.classId||'')}">Kết quả</button>${!a.disabled&&(isAdminP()||a.ownerId===user.id&&d.classes.some(c=>c.name===a.className&&c.canManage))?`<button class="ghost sm" data-aclose="${esc(a.id)}">Hủy</button>`:''}</td></tr>`).join('')||'<tr><td colspan="8" class="muted">Chưa giao bài nào.</td></tr>'}</tbody></table></div>`;
 const classSelect=m.querySelector('#as-class'), examSelect=m.querySelector('#as-exam');
 const populate=()=>{
  const c=d.classes.find(row=>row.id===classSelect.value);
  const grade=Number(/^(?:lớp\s*)?(10|11|12)(?!\d)/i.exec(c?.name||'')?.[1]||12);
  const selected=examSelect.value;
  const options=rows=>rows.map(e=>`<option value="${esc(e.id)}">${esc(e.title)} (${e.mcq} câu)</option>`).join('');
  const own=mine.filter(e=>!e.grade||e.grade===grade), shared=d.exams.filter(e=>!e.ownerId&&!e.custom&&e.grade===grade);
  examSelect.innerHTML='<option value="">Chọn đề Tin học '+grade+'</option>'+(own.length?'<optgroup label="Đề của tôi">'+options(own)+'</optgroup>':'')+'<optgroup label="Ngân hàng khối '+grade+'">'+options(shared)+'</optgroup>';
  if([...examSelect.options].some(o=>o.value===selected))examSelect.value=selected;
 };
 classSelect.onchange=populate;populate();
 $('#as-form').onsubmit=e=>{e.preventDefault();run(e.submitter,async()=>{await api('assignmentSave',{classId:$('#as-class').value,examId:$('#as-exam').value,opensAt:new Date($('#as-open').value).toISOString(),closesAt:new Date($('#as-close').value).toISOString(),attemptLimit:+$('#as-limit').value,showAnswers:$('#as-show').value});toast('Đã giao bài.');renderPortal('assign')})};
 m.querySelectorAll('[data-aclose]').forEach(b=>b.onclick=()=>run(b,async()=>{if(!confirm('Hủy bài giao này? Học sinh sẽ không thấy bài nữa.'))return;await api('assignmentClose',{id:b.dataset.aclose});renderPortal('assign')}));
 m.querySelectorAll('[data-astats]').forEach(b=>b.onclick=()=>{PT.exam=b.dataset.astats;PT.cls=b.dataset.aclass;PT.grade='';PT.topic='';renderPortal('analytics')})
 const progress=m.querySelector('#assignment-progress');
 try{
  const {assignments}=await api('assignmentProgress');
  if(progress?.isConnected)progress.innerHTML='<h2>Tiến độ nộp bài</h2>'+assignmentRows(assignments);
 }catch(error){if(progress?.isConnected)progress.querySelector('p').textContent=error.message;}
}
/* ---------- exam builder ---------- */
async function builderView(m){const d=PT.data;const mine=d.exams.filter(e=>e.ownerId||(isAdminP()&&e.custom));
 m.innerHTML=head('Tạo đề','Chọn từng câu từ ngân hàng (kể cả câu bạn tự nhập) hoặc tạo ngẫu nhiên theo ma trận bài × mức độ.',`<span class="pill">Ngân hàng: ${d.bankSize.mcq} TN · ${d.bankSize.tf} Đ/S</span>`)+
 `<div class="seg" role="tablist"><button data-mode="pick" class="${PT.mode!=='blueprint'?'on':''}">Chọn từng câu</button><button data-mode="blueprint" class="${PT.mode==='blueprint'?'on':''}">Ngẫu nhiên theo ma trận</button></div><div id="b-body"></div>
 <div class="section-head"><h2>Đề của tôi</h2></div><div class="table-wrap"><table class="p-table"><thead><tr><th>Đề</th><th>Số câu</th><th>Chủ đề</th><th></th></tr></thead><tbody>${mine.map(e=>`<tr><td><b>${esc(e.title)}</b><br><small class="muted">${esc(e.id)}</small></td><td>${e.mcq} TN + ${e.tf} Đ/S · ${e.minutes} phút</td><td>${esc(e.topics.join(', '))}</td><td class="row-actions"><button class="ghost sm" data-assign="${esc(e.id)}">Giao bài</button><button class="ghost sm" data-ai-review="${esc(e.id)}">Rà đề bằng AI</button><button class="ghost sm" data-del="${esc(e.id)}">Xóa</button></td></tr>`).join('')||'<tr><td colspan="4" class="muted">Chưa có đề tự tạo.</td></tr>'}</tbody></table></div>`;
  m.insertAdjacentHTML('beforeend','<div class="card ai-pane no-print" id="builder-ai" role="status" aria-live="polite" hidden></div>');
  teachingStudio(m);
  bindExamReview(m);
  m.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{PT.mode=b.dataset.mode;builderView(m)});
 m.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>run(b,async()=>{if(!confirm('Xóa đề này? Bài làm cũ vẫn được giữ.'))return;await api('examDelete',{id:b.dataset.del});PT.data=await api('portalData');renderPortal('builder')}));
 m.querySelectorAll('[data-assign]').forEach(b=>b.onclick=()=>{renderPortal('assign').then(()=>{const s=$('#as-exam');if(s)s.value=b.dataset.assign})});
 const body=$('#b-body');const lessonOpts=d.lessons.filter(l=>l.grade||l.id<=28).map(l=>`<option value="${l.id}">Bài ${l.id} – ${esc(l.title)}</option>`).join('');
 if(PT.mode==='blueprint'){body.innerHTML=`<form class="card" id="bp-form"><label for="bp-title">Tên đề</label><input id="bp-title" required maxlength="120" placeholder="Kiểm tra 15 phút – Chủ đề B"><label>Phạm vi bài cùng khối (để trống = khối 12)</label><div class="lesson-picks">${d.lessons.filter(l=>l.grade||l.id<=28).map(l=>`<label class="fchip"><input type="checkbox" class="bp-l" value="${l.id}"> ${l.grade||12} · Bài ${lessonNumber(l.id)}</label>`).join('')}</div><div class="p-form-grid"><div><label for="bp-nb">Nhận biết (NB)</label><input type="number" id="bp-nb" min="0" max="40" value="6"></div><div><label for="bp-th">Thông hiểu (TH)</label><input type="number" id="bp-th" min="0" max="40" value="3"></div><div><label for="bp-vd">Vận dụng (VD)</label><input type="number" id="bp-vd" min="0" max="40" value="1"></div><div><label for="bp-tf">Câu đúng/sai</label><input type="number" id="bp-tf" min="0" max="4" value="0"></div></div><div class="form-row"><button class="primary">Tạo đề ngẫu nhiên</button></div><div id="bp-out"></div></form>`;
  $('#bp-form').onsubmit=e=>{e.preventDefault();run(e.submitter,async()=>{const x=await api('examBuild',{mode:'blueprint',title:$('#bp-title').value,lessons:[...m.querySelectorAll('.bp-l:checked')].map(c=>+c.value),levels:{NB:+$('#bp-nb').value,TH:+$('#bp-th').value,VD:+$('#bp-vd').value},tf:+$('#bp-tf').value});toast(`Đã tạo đề ${x.mcq} TN + ${x.tf} Đ/S.`);PT.data=await api('portalData');renderPortal('builder')})};return}
 body.innerHTML=`<div class="p-grid2 builder"><section class="card"><h2>Ngân hàng câu hỏi</h2><div class="toolbar"><select id="bk-type" aria-label="Loại"><option value="mcq">Trắc nghiệm</option><option value="tf" ${PT.bank.type==='tf'?'selected':''}>Đúng/sai</option></select><select id="bk-lesson" aria-label="Bài"><option value="">Mọi bài</option>${lessonOpts}</select><select id="bk-level" aria-label="Mức độ"><option value="">Mọi mức</option><option>NB</option><option>TH</option><option>VD</option></select><input id="bk-q" placeholder="Tìm nội dung" aria-label="Tìm câu hỏi"></div><div id="bk-list" class="bk-list"></div></section>
 <section class="card cart"><h2>Đề đang soạn (<span id="cart-n">0</span>)</h2><label for="ct-title">Tên đề</label><input id="ct-title" maxlength="120" placeholder="Đề kiểm tra của tôi"><ol id="cart-list" class="small"></ol><div class="form-row"><button class="primary" id="ct-save">Lưu đề</button><button class="ghost" id="ct-clear">Xóa hết</button></div></section></div>`;
 $('#bk-lesson').value=PT.bank.lesson;$('#bk-level').value=PT.bank.level;$('#bk-q').value=PT.bank.q;
 const drawCart=()=>{$('#cart-n').textContent=PT.cart.length;$('#cart-list').innerHTML=PT.cart.map((c,i)=>`<li>${c.type==='tf'?'[Đ/S] ':''}${esc(c.text.slice(0,90))} <button class="link" data-rm="${i}">bỏ</button></li>`).join('');$('#cart-list').querySelectorAll('[data-rm]').forEach(b=>b.onclick=()=>{PT.cart.splice(+b.dataset.rm,1);drawCart();load()})};
 const load=async()=>{PT.bank={type:$('#bk-type').value,lesson:$('#bk-lesson').value,level:$('#bk-level').value,q:$('#bk-q').value};const x=await api('bankList',PT.bank);$('#bk-list').innerHTML=`<p class="small muted">${x.total} câu${x.total>150?' (hiện 150 câu đầu, hãy lọc thêm)':''}</p>`+x.rows.map(q=>{const inCart=PT.cart.some(c=>c.id===q.id&&c.type===q.type);return`<div class="bk-item ${inCart?'in':''}"><div><small class="muted">Bài ${q.lesson} · ${esc(q.level||'Đ/S')}${q.own?' · <b>của tôi</b>':''}</small><p>${esc(q.question)}</p>${q.options?`<ol type="A" class="small">${q.options.map((o,k)=>`<li class="${k===q.answer?'is-key':''}">${esc(o)}</li>`).join('')}</ol>`:''}${q.statements?`<ul class="small">${q.statements.map(s=>`<li>${esc(s.label)}) ${esc(s.text)} — <b>${s.answer?'Đ':'S'}</b></li>`).join('')}</ul>`:''}</div><button class="ghost sm" data-add="${esc(q.id)}" data-t="${q.type}" data-text="${esc(q.question)}" ${inCart?'disabled':''}>${inCart?'Đã thêm':'＋ Thêm'}</button></div>`}).join('');
  $('#bk-list').querySelectorAll('[data-add]').forEach(b=>b.onclick=()=>{PT.cart.push({id:b.dataset.add,type:b.dataset.t,text:b.dataset.text});b.disabled=true;b.textContent='Đã thêm';b.closest('.bk-item').classList.add('in');drawCart()})};
 ['bk-type','bk-lesson','bk-level'].forEach(id=>$('#'+id).onchange=()=>run(null,load));let t;$('#bk-q').oninput=()=>{clearTimeout(t);t=setTimeout(()=>run(null,load),300)};
 $('#ct-clear').onclick=()=>{PT.cart=[];drawCart();load()};$('#ct-save').onclick=e=>run(e.target,async()=>{const x=await api('examBuild',{mode:'pick',title:$('#ct-title').value,items:PT.cart.map(c=>({id:c.id,type:c.type}))});PT.cart=[];toast(`Đã lưu đề ${x.mcq} TN + ${x.tf} Đ/S.`);PT.data=await api('portalData');renderPortal('builder')});drawCart();await run(null,load)}
/* ---------- own question bank ---------- */
async function bankView(m){const x=await api('bankList',{type:'mcq',ownOnly:true}),y=await api('bankList',{type:'tf'});const own=[...x.rows,...y.rows].filter(q=>q.own);
 m.innerHTML=head('Ngân hàng câu hỏi của tôi','Câu hỏi bạn nhập chỉ bạn thấy và dùng khi tạo đề.')+`<form class="card" id="qb-form"><p class="small">Mỗi dòng một câu. Trắc nghiệm: <code>N|Câu hỏi|Đáp án đúng|Sai 1|Sai 2|Sai 3|Giải thích|Bài</code> (N/T/V = nhận biết/thông hiểu/vận dụng). Đúng/sai: <code>TF|Tình huống|Đ|Nhận định a|Giải thích|…×4|Bài</code>. Nên viết các phương án dài tương đương nhau để tránh đoán theo độ dài.</p><label for="qb-text">Câu hỏi</label><textarea id="qb-text" rows="6" required placeholder="N|Thiết bị nào dùng để định tuyến gói tin giữa các mạng?|Router|Switch|Hub|Repeater|Router chọn đường đi giữa các mạng.|3"></textarea><div class="form-row"><button class="primary">Nhập vào ngân hàng</button></div><div id="qb-out"></div></form>
 <div class="section-head"><h2>Câu hỏi của tôi (${own.length})</h2></div><div class="bk-list">${own.map(q=>`<div class="bk-item"><div><small class="muted">Bài ${q.lesson||'—'} · ${esc(q.level||'Đ/S')}</small><p>${esc(q.question)}</p></div><button class="ghost sm" data-qdel="${esc(q.id)}">Xóa</button></div>`).join('')||'<p class="muted small">Chưa có câu hỏi riêng.</p>'}</div>`;
 $('#qb-form').onsubmit=e=>{e.preventDefault();run(e.submitter,async()=>{const r=await api('bankImport',{title:'Ngân hàng của '+user.name,text:$('#qb-text').value});toast(`Đã nhập ${r.saved} câu.`);if(r.warnings?.length)$('#qb-out').innerHTML=`<div class="notice small">${r.warnings.map(esc).join('<br>')}</div>`;setTimeout(()=>renderPortal('bank'),r.warnings?.length?2500:0)})};
 m.querySelectorAll('[data-qdel]').forEach(b=>b.onclick=()=>run(b,async()=>{await api('bankDelete',{id:b.dataset.qdel});renderPortal('bank')}))}
/* ---------- announcements ---------- */
async function announceView(m){const d=PT.data;m.innerHTML=head('Thông báo','Thông báo hiển thị trên trang chủ của học sinh trong lớp.')+`<form class="card" id="an-form"><div class="p-form-grid"><div><label for="an-cls">Lớp</label><select id="an-cls" required>${classOpts(PT.cls,false,true)}</select></div><div><label for="an-title">Tiêu đề</label><input id="an-title" required maxlength="120"></div></div><label for="an-body">Nội dung</label><textarea id="an-body" rows="3" maxlength="2000"></textarea><div class="form-row"><button class="primary">Gửi thông báo</button></div></form>
 <div class="ann-list">${d.announcements.filter(a=>!a.forum&&!a.materialKind).map(a=>`<article class="card ann"><div><small class="muted">${esc(a.className)} · ${fmtD(a.createdAt)} · ${esc(a.authorName||'')}</small><h3>${esc(a.title)}</h3><p>${esc(a.body)}</p></div>${isAdminP()||a.ownerId===user.id&&d.classes.some(c=>c.name===a.className&&c.canManage)?`<button class="link" data-adel="${esc(a.id)}">Xóa</button>`:''}</article>`).join('')||'<p class="muted small">Chưa có thông báo.</p>'}</div>`;
 const board=document.createElement('section');m.append(board);const picker=m.querySelector('#an-cls');
 const refreshForum=()=>{if(picker.value)classForum(board,picker.value).catch(e=>{board.textContent=e.message;});};
 picker.addEventListener('change',refreshForum);refreshForum();
 $('#an-form').onsubmit=e=>{e.preventDefault();run(e.submitter,async()=>{await api('announce',{classId:$('#an-cls').value,title:$('#an-title').value,body:$('#an-body').value});toast('Đã gửi thông báo.');renderPortal('announce')})};m.querySelectorAll('[data-adel]').forEach(b=>b.onclick=()=>run(b,async()=>{await api('announceDelete',{id:b.dataset.adel});renderPortal('announce')}))}
/* ---------- live ---------- */
async function liveView(m){m.innerHTML=head('Trực tuyến','Ai đang trực tuyến và ai đang làm bài (tự cập nhật mỗi 15 giây).')+'<div id="lv-out"><p class="loading">…</p></div>';const draw=async()=>{if(PT.view!=='live'||!$('#lv-out'))return clearInterval(PT.liveTimer);const x=await api('liveStatus');const exam=x.rows.filter(r=>r.inExam),on=x.rows.filter(r=>r.online&&!r.inExam);
  $('#lv-out').innerHTML=`<div class="metric-grid p-metrics">${metric(exam.length,'Đang làm bài')}${metric(on.length,'Trực tuyến')}${metric(x.rows.length-exam.length-on.length,'Ngoại tuyến')}</div><div class="table-wrap"><table class="p-table"><thead><tr><th>Học sinh</th><th>Lớp</th><th>Trạng thái</th><th>Bài đang làm</th><th>Lần cuối</th></tr></thead><tbody>${x.rows.filter(r=>r.inExam||r.online).map(r=>`<tr><td><button class="link" data-student="${esc(r.id)}">${esc(r.name)}</button></td><td>${esc(r.className)}</td><td>${r.inExam?'<span class="st st-info">● Đang làm bài</span>':'<span class="st st-ok">● Trực tuyến</span>'}</td><td>${r.inExam?esc(r.examTitle||'')+' · câu '+esc(r.progress||''):'—'}</td><td><small>${fmtD(r.lastSeen)}</small></td></tr>`).join('')||'<tr><td colspan="5" class="muted">Hiện không có học sinh nào trực tuyến.</td></tr>'}</tbody></table></div><p class="small muted">Cập nhật ${fmtD(x.serverNow)} · Trực tuyến = hoạt động trong 2 phút gần nhất.</p>`;bindStudentLinks($('#lv-out'))};
 await run(null,draw);PT.liveTimer=setInterval(()=>draw().catch(()=>{}),15000)}
/* ---------- admin: teachers ---------- */
async function teachersView(m){const x=await api('teacherList');
 m.innerHTML=head('Giáo viên','Tạo tài khoản giáo viên, đặt lại mật khẩu, khóa/mở và xem tổng quan hoạt động (mang tính tham khảo, không phải điểm xếp loại giáo viên).')+
 `<form class="card" id="tc-form"><h2>Tạo tài khoản giáo viên</h2><p class="small muted">Mỗi dòng một giáo viên: <code>Họ tên, tên đăng nhập (tuỳ chọn), email (tuỳ chọn)</code>. Mật khẩu ngẫu nhiên được tạo và chỉ hiển thị một lần.</p><textarea id="tc-text" rows="4" required placeholder="Nguyễn Thị Hoa&#10;Trần Văn Nam, gv.namtv, nam@truong.edu.vn"></textarea><div class="form-row"><button class="primary">Tạo tài khoản</button></div><div id="tc-out"></div></form>
 <div class="table-wrap"><table class="p-table"><thead><tr><th>Giáo viên</th><th>Lớp</th><th>HS</th><th>Bài giao</th><th>Tham gia 30 ngày</th><th>Hoàn thành đúng hạn</th><th>Điểm TB lớp</th><th>Hoạt động gần nhất</th><th></th></tr></thead><tbody>${x.rows.map(t=>`<tr><td><button class="link" data-teacher="${esc(t.id)}">${esc(t.name)}</button><br><small class="muted"><code>${esc(t.username)}</code>${t.locked?' · <span class="st st-bad">Đã khóa</span>':''}</small></td><td>${t.classes}</td><td>${t.students}</td><td>${t.assignments}</td><td>${t.participation30d==null?'—':t.participation30d+'%'}</td><td>${t.completionRate==null?'—':t.completionRate+'%'}</td><td>${fmt(t.classAverage)}</td><td><small>${fmtD(t.lastActiveAt||t.lastSeen)}</small></td><td class="row-actions"><button class="ghost sm" data-treset="${esc(t.id)}">Đặt lại MK</button><button class="ghost sm" data-tlock="${esc(t.id)}" data-v="${t.locked?0:1}">${t.locked?'Mở khóa':'Khóa'}</button></td></tr>`).join('')||'<tr><td colspan="9" class="muted">Chưa có giáo viên.</td></tr>'}</tbody></table></div>`;
 $('#tc-form').onsubmit=e=>{e.preventDefault();run(e.submitter,async()=>{const rows=$('#tc-text').value.split('\n').map(l=>l.split(/[,;\t]/).map(s=>s.trim())).filter(r=>r[0]).map(([name,username,email])=>({name,username,email}));const r=await api('teacherCreate',{rows});credentialsOut($('#tc-out'),r.results,'tai-khoan-giao-vien');PT.data=await api('portalData')})};
 m.querySelectorAll('[data-teacher]').forEach(b=>b.onclick=()=>{PT.teacher=b.dataset.teacher;renderPortal('teacher')});
 m.querySelectorAll('[data-treset]').forEach(b=>b.onclick=()=>run(b,async()=>{if(!confirm('Đặt lại mật khẩu giáo viên này?'))return;const r=await api('teacherUpdate',{id:b.dataset.treset,resetPassword:true});credentialsOut($('#tc-out'),[{name:x.rows.find(t=>t.id===b.dataset.treset)?.name,username:r.username,password:r.password}],'mat-khau-giao-vien');$('#tc-out').scrollIntoView({behavior:'smooth'})}));
 m.querySelectorAll('[data-tlock]').forEach(b=>b.onclick=()=>run(b,async()=>{await api('teacherUpdate',{id:b.dataset.tlock,locked:b.dataset.v==='1'});renderPortal('teachers')}))}
async function teacherView(m){const x=await api('teacherReport',{id:PT.teacher}),t=x.teacher;
 m.innerHTML=head(esc(t.name),'Tổng quan hoạt động giảng dạy — số liệu trung lập để hỗ trợ, không dùng để chấm điểm giáo viên.',`<button class="ghost" id="tv-back">← Giáo viên</button><button class="primary" id="tv-print">🖨 In</button>`)+
 `<div class="metric-grid p-metrics">${metric(t.classes,'Lớp')}${metric(t.students,'Học sinh')}${metric(t.assignments,'Bài đã giao')}${metric(t.customExams,'Đề tự tạo')}${metric(t.participation30d==null?'—':t.participation30d+'%','HS tham gia 30 ngày')}${metric(t.completionRate==null?'—':t.completionRate+'%','Hoàn thành đúng hạn')}${metric(fmt(t.classAverage),'Điểm TB các lớp')}${metric(t.improvement==null?'—':(t.improvement>0?'+':'')+fmt(t.improvement),'Thay đổi điểm TB (tháng đầu → gần nhất)')}</div>
 <div class="p-grid2"><section class="card"><h2>Điểm trung bình theo tháng</h2>${lineChart(t.trend.map(p=>({score:p.average,at:p.month+'-01',title:p.month+' ('+p.n+' bài)'})))}</section><section class="card"><h2>Các lớp phụ trách</h2>${x.classes.length?`<div class="table-wrap"><table><thead><tr><th>Lớp</th><th>HS</th><th>Điểm TB</th><th>Đạt ≥5</th><th>Đúng hạn</th></tr></thead><tbody>${x.classes.map(c=>`<tr><td>${esc(c.name)}</td><td>${c.students}</td><td>${fmt(c.average)}</td><td>${c.passRate==null?'—':c.passRate+'%'}</td><td>${c.completionRate==null?'—':c.completionRate+'%'}</td></tr>`).join('')}</tbody></table></div>`:'<p class="muted small">Chưa phụ trách lớp nào. Gán lớp tại mục Lớp học.</p>'}</section></div>
 <section class="card"><h2>Nhật ký hoạt động</h2>${t.activity.length?`<div class="table-wrap scroll-y"><table><thead><tr><th>Thời điểm (UTC+7)</th><th>Hoạt động</th><th>Chi tiết</th></tr></thead><tbody>${t.activity.map(a=>`<tr><td><small>${fmtD(a.at)}</small></td><td>${esc(a.action)}</td><td>${esc(a.detail)}</td></tr>`).join('')}</tbody></table></div>`:'<p class="muted small">Chưa có hoạt động.</p>'}</section>`;
 $('#tv-back').onclick=()=>renderPortal('teachers');$('#tv-print').onclick=()=>print()}
/* ---------- student: self report + announcements ---------- */
async function myReportHTML(el){el.innerHTML='<p class="loading">Đang lập báo cáo…</p>';const x=await api('myReport');if(!el.isConnected)return;el.innerHTML=(x.busy?'<div class="notice">Bạn còn bài đang làm. Ma trận và thông tin câu sai sẽ hiện sau khi kết thúc bài.</div>':'')+`<div class="form-row no-print" style="justify-content:flex-end"><button class="ghost" id="my-print">🖨 In / Lưu PDF</button></div>`+reportHTML({...x.report,radar:x.radar},true);$('#my-print').onclick=()=>print();bindAssessment(el,x.report,{self:true});bindMcqRadar(el);if(!x.busy)aiStudyPanel(el,x.report)}
function announcementsHTML(){const a=(dashboard?.announcements||[]).filter(n=>!n.materialKind);return a.length?`<section class="ann-strip" aria-label="Thông báo của giáo viên">${a.slice(0,3).map(n=>`<article class="ann-note"><b>📣 ${esc(n.title)}</b>${n.body?`<p>${esc(n.body)}</p>`:''}<small>${esc(n.authorName||'Giáo viên')} · ${fmtD(n.createdAt)}</small></article>`).join('')}</section>`:''}
/* presence heartbeat */
setInterval(()=>{if(typeof user!=='undefined'&&user&&document.visibilityState==='visible')fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'ping',data:{where:typeof active!=='undefined'&&active?'exam':user.role==='student'?'student':'portal'}})}).catch(()=>{})},60000);
