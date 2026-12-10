'use strict';

const roleEntry = {
  student: { path: '/student', label: 'Học sinh' },
  teacher: { path: '/teacher', label: 'Giáo viên' },
  admin: { path: '/admin', label: 'Quản trị viên' }
};

let currentAccountId = null;

function resetWorkspaceAccount() {
  const accountId = user?.id ?? null;
  if (currentAccountId === accountId) return;
  currentAccountId = accountId;
  clearTimeout(LS.flushTimer);
  clearInterval(PT.liveTimer);
  Object.assign(LS, { data: null, lesson: null, view: 'path', topic: null, cur: null, anchor: null, query: '', flushTimer: null, staffData: null, fc: null });
  Object.assign(LS.staff, { tab: 'progress', cls: '', lesson: 1, draft: null });
  Object.assign(PT, { data: null, student: null, reportContext: null, cls: '', exam: '', grade: '', topic: '', cart: [], live: null, teacher: null, report: null });
  Object.assign(UI, { examFilter: 'all', query: '', semester: 'all', status: 'all', reviewFilter: 'wrong', mixLesson: null });
  dashboard = null;
  admin = null;
  tab = user?.role === 'student' ? 'theory' : 'lessons';
}

function setWorkspace(role) {
  document.body.dataset.role = role;
  document.title = `${roleEntry[role].label} · Learning Quizz · Tin học THPT`;
}

function openWorkspace(role) {
  setWorkspace(role);
  const path = roleEntry[role].path;
  if (location.pathname !== path) history.replaceState(history.state, '', path);
}

const iconSets = [
  ['blue',{theory:'⌘',classes:'▦',overview:'◈',progress:'▥',portal:'◈',profile:'◉',report:'▥',statistics:'▥'}],
  ['violet',{library:'▤',learn:'▤',bank:'▧',curriculum:'▦',teachers:'♙',exams:'▤'}],
  ['gold',{assignments:'✓',assign:'✓',builder:'✎',lessons:'▤',leaderboard:'★'}],
  ['mint',{practice:'⌁',forum:'◇',history:'◴',help:'?',live:'●',legacy:'↩'}],
  ['rose',{analysis:'▥',analytics:'▥',results:'▥',students:'♙',bulletin:'✦',announce:'✦'}],
  ['slate',{settings:'⚙',password:'⚿',preferences:'⚙',more:'···'}]
];
const workspaceIcons = Object.fromEntries(iconSets.flatMap(([tone,icons])=>Object.entries(icons).map(([key,glyph])=>[key,{tone,glyph}])));
function workspaceIcon(key) {
  const {tone,glyph}=workspaceIcons[key]||workspaceIcons.more;
  return `<i class="workspace-icon" data-tone="${tone}" aria-hidden="true">${glyph}</i>`;
}

const studentTabs = [
  ['theory','Học'],['library','Học liệu lớp'],['assignments','Bài được giao'],
  ['practice','Luyện tập'],['progress','Tiến độ'],['profile','Hồ sơ của tôi'],
  ['lessons','Đề theo bài'],['exams','Đề kiểm tra'],['history','Lịch sử làm bài'],
  ['analysis','Phân tích câu trả lời'],['report','Báo cáo của tôi'],['leaderboard','Bảng xếp hạng'],
  ['forum','Hỏi đáp'],['bulletin','Thông báo'],['help','Hướng dẫn'],['password','Đổi mật khẩu']
];

function studentNavigation() {
  const excluded = new Set();
  const link = ([key,label]) => `<button type="button" data-tab="${key}" ${tab===key?'aria-current="page"':''}>${workspaceIcon(key)}<span>${label}</span></button>`;
  const more = studentTabs.slice(6).filter(([key]) => !excluded.has(key));
  return `<nav class="student-nav no-print" aria-label="Điều hướng học tập">
    <div class="study-nav-main">${studentTabs.slice(0,6).filter(([key])=>!excluded.has(key)).map(link).join('')}</div>
    <details class="study-nav-more" ${more.some(([key])=>key===tab)?'open':''}>
      <summary>${workspaceIcon("more")}Thêm</summary><div>${more.map(link).join('')}</div>
    </details>
  </nav>`;
}

function studentHero() {
  if (tab === 'theory') return '';
  const label = studentTabs.find(([id]) => id === tab)?.[1] || 'Học tập';
  return `<header class="student-title"><p>${esc(user.className || 'Tin học THPT')}</p><h1>${esc(label)}</h1></header>`;
}

const avatarOptions = [
  ['initials','Chữ cái đầu','', 'slate'],['orbit','Quỹ đạo','◎','blue'],
  ['code','Lập trình','‹/›','violet'],['spark','Tia sáng','✦','gold'],
  ['pixel','Điểm ảnh','▦','rose'],['wave','Sóng','≈','mint'],['leaf','Mầm xanh','✿','mint']
];
const avatarById = Object.fromEntries(avatarOptions.map(option=>[option[0],option]));
const identityName = (account,profile=account.profile) => profile?.displayName || account.name;
function profileAvatar(account,profile=account.profile) {
  if(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(profile?.photo||'')){
    return `<span class="identity-avatar" aria-hidden="true"><img src="${esc(profile.photo)}" alt=""></span>`;
  }
  const [,,glyph,tone]=avatarById[profile?.avatar]||avatarById.initials;
  const initial=Array.from(identityName(account,profile).trim().split(/\s+/).at(-1)||'?')[0];
  return `<span class="identity-avatar" data-tone="${tone}" aria-hidden="true">${esc(glyph||initial.toLocaleUpperCase('vi'))}</span>`;
}
function accountIdentity(account) {
  const name=identityName(account);
  const role=roleEntry[account.role].label;
  const content=`${profileAvatar(account)}<span class="identity-label"><strong>${esc(name)}</strong><small>${role}</small></span>`;
  return account.role==='student'
    ? `<button type="button" class="account-identity" id="account-profile" aria-label="Mở hồ sơ của tôi">${content}</button>`
    : `<div class="account-identity">${content}</div>`;
}

async function avatarPhoto(file) {
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024) {
    throw Error('Chọn ảnh JPG, PNG hoặc WebP tối đa 5 MB.');
  }
  const bitmap=await createImageBitmap(file);
  try {
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=160;
    const side=Math.min(bitmap.width,bitmap.height), ctx=canvas.getContext('2d',{alpha:false});
    ctx.fillStyle='#fff';
    ctx.fillRect(0,0,160,160);
    ctx.drawImage(bitmap,(bitmap.width-side)/2,(bitmap.height-side)/2,side,side,0,0,160,160);
    return canvas.toDataURL('image/jpeg',.72);
  } finally {
    bitmap.close();
  }
}

function studentProfile(host) {
  const owner=user;
  const draft={displayName:'',avatar:'initials',photo:'',...owner.profile};
  host.innerHTML=`<div class="profile-layout">
    <form class="profile-editor" id="student-profile">
      <div class="profile-preview"><div data-avatar-preview></div><div><h2 data-name-preview></h2><p>${esc(owner.className||'Học sinh')} · @${esc(owner.username)}</p></div></div>
      <label for="display-name">Tên hiển thị</label>
      <input id="display-name" maxlength="32" placeholder="${esc(owner.name)}" value="${esc(draft.displayName)}">
      <fieldset class="avatar-options"><legend>Chọn biểu tượng</legend><div>${avatarOptions.map(([id,label])=>`<button type="button" aria-label="${label}" data-avatar="${id}" title="${label}">${profileAvatar(owner,{avatar:id,displayName:draft.displayName})}</button>`).join('')}</div></fieldset>
      <div class="photo-tools">
        <label for="profile-photo">Hoặc tải ảnh của bạn</label>
        <input id="profile-photo" type="file" accept="image/jpeg,image/png,image/webp">
        <button type="button" class="link" data-clear-photo>Bỏ ảnh đã tải</button>
      </div>
      <button class="primary" type="submit">Lưu hồ sơ</button><p class="profile-status" role="status"></p>
    </form>
    <aside class="profile-links"><h2>Hoạt động của tôi</h2>${[['progress','Tiến độ'],['history','Lịch sử làm bài'],['report','Báo cáo của tôi'],['password','Đổi mật khẩu']].map(([key,label])=>`<button type="button" data-profile-go="${key}">${workspaceIcon(key)}<span>${label}</span><span aria-hidden="true">›</span></button>`).join('')}</aside>
  </div>`;
  const form=host.querySelector('form'),name=form.querySelector('#display-name'),file=form.querySelector('#profile-photo');
  const clear=form.querySelector('[data-clear-photo]'),status=form.querySelector('[role="status"]');
  const choices=[...form.querySelectorAll('[data-avatar]')],submit=form.querySelector('[type="submit"]');
  let photoRequest=0;
  function show() {
    form.querySelector('[data-avatar-preview]').innerHTML=profileAvatar(owner,draft);
    form.querySelector('[data-name-preview]').textContent=identityName(owner,draft);
    choices.forEach(b=>b.setAttribute('aria-pressed',String(!draft.photo&&b.dataset.avatar===draft.avatar)));
    clear.hidden=!draft.photo;
  }
  show();
  name.oninput=()=>{draft.displayName=name.value.trim();status.textContent='';show()};
  choices.forEach(b=>b.onclick=()=>{
    photoRequest++;
    draft.avatar=b.dataset.avatar;
    draft.photo=file.value=status.textContent='';
    submit.disabled=false;
    show();
  });
  file.onchange=async()=>{
    const image=file.files[0];
    if(!image)return;
    const request=++photoRequest;
    status.textContent='';
    submit.disabled=true;
    try {
      const photo=await avatarPhoto(image);
      if(request!==photoRequest)return;
      if(photo.length>32000)throw Error('Ảnh quá chi tiết. Hãy chọn ảnh nhẹ hơn.');
      draft.photo=photo;
      show();
    } catch(error) {
      if(request===photoRequest)status.textContent=error.message;
    } finally {
      if(request===photoRequest)submit.disabled=false;
      file.value='';
    }
  };
  clear.onclick=()=>{photoRequest++;draft.photo=file.value=status.textContent='';submit.disabled=false;show()};
  form.onsubmit=async event=>{
    event.preventDefault();
    if(submit.disabled)return;
    form.inert=true;
    status.textContent='Đang lưu…';
    try {
      const {profile}=await api('updateProfile',draft);
      if(user?.id===owner.id){
        user.profile=profile;
        if(dashboard?.user?.id===owner.id)dashboard.user.profile=profile;
        account();
      }
      status.textContent='Đã lưu hồ sơ.';
    } catch(error) {
      status.textContent=error.message;
    } finally {
      form.inert=false;
    }
  };
  host.querySelectorAll('[data-profile-go]').forEach(b=>b.onclick=()=>{
    tab=b.dataset.profileGo;
    renderStudent().catch(e=>toast(e.message,true));
  });
}

function renderLoginWorkspace() {
  setWorkspace('student');
  document.title = 'Đăng nhập · Learning Quizz';
  if (location.pathname !== '/') history.replaceState(history.state, '', '/');
  app.innerHTML = `<section class="start-layout workspace-login">
    <div class="login-intro">
      <div class="login-intro-copy">
        <h1>Học Tin học cùng Learning Quizz</h1>
        <p class="lead">Học, giao bài và theo dõi kết quả Tin học THPT.</p>
      </div>
      <img class="login-hero-image" src="/ict12-study-hero.webp" alt="" width="960" height="640" fetchpriority="high">
    </div>
    <form class="card login-form" id="login-form">

      <h2>Đăng nhập</h2>
      <div class="field">
        <label for="username">Tên đăng nhập</label>
        <input id="username" name="username" autocomplete="username" required minlength="3" maxlength="50">
      </div>
      <div class="field">
        <label for="password">Mật khẩu</label>
        <input id="password" name="password" type="password" autocomplete="current-password" required maxlength="128">
      </div>
      <button class="primary" type="submit">Đăng nhập</button>
      <p id="login-error" class="error" role="alert"></p>
      <div class="rules">
        <p>Dùng tài khoản do nhà trường hoặc giáo viên cấp.</p>
      </div>
    </form>
  </section>`;
  const form = $('#login-form');

  form.onsubmit = async event => {
    event.preventDefault();
    const button = form.querySelector('button');
    button.disabled = true;
    $('#login-error').textContent = '';
    try {
      const response = await api('login', {
        username: form.elements.username.value,
        password: form.elements.password.value
      });
      user = response.user;
      account();
      await home();
    } catch (error) {
      if (form.isConnected) $('#login-error').textContent = error.message;
    } finally {
      button.disabled = false;
    }
  };
}

function aiStudyPanel(host, report) {
  if (!report.lessons.some(lesson => lesson.total >= 5)) return;
  const pane = document.createElement('section');
  pane.className = 'card ai-pane no-print';
  pane.innerHTML = '<h2>Gợi ý ôn tập</h2><p>Nhận gợi ý luyện tập theo những bài bạn đã làm đủ câu.</p><button class="ghost" type="button">Xem gợi ý AI</button><div role="status"></div>';
  host.prepend(pane);
  const button = pane.querySelector('button');
  const output = pane.querySelector('[role="status"]');
  button.onclick = async () => {
    button.disabled = true;
    output.textContent = 'Đang chuẩn bị gợi ý…';
    try {
      const { advice } = await api('aiStudyAdvice');
      output.innerHTML = `<p>${esc(advice.summary)}</p><ol>${advice.items.map(item => `<li><b>Bài ${item.reference}</b> · ${esc(item.text)}</li>`).join('')}</ol>`;
    } catch (error) {
      output.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  };
}

function bindExamReview(host) {
  const panel = host.querySelector('#builder-ai');
  if (!panel) return;
  host.querySelectorAll('[data-ai-review]').forEach(button => {
    button.onclick = async () => {
      host.querySelectorAll('[data-ai-review]').forEach(control => { control.disabled = true; });
      panel.hidden = false;
      panel.textContent = 'Đang rà đề…';
      try {
        const { review, title, version } = await api('aiExamReview', { id: button.dataset.aiReview });
        panel.innerHTML = `<h2>${esc(title)}</h2><p class="small">Bản đề ${esc(version)} · Gợi ý để giáo viên kiểm tra</p><p>${esc(review.summary)}</p><ul>${review.items.map(item => `<li><b>Câu ${item.reference}</b> · ${esc(item.text)}</li>`).join('')}</ul>`;
      } catch (error) {
        panel.textContent = error.message;
      } finally {
        host.querySelectorAll('[data-ai-review]').forEach(control => { control.disabled = false; });
      }
    };
  });
}

async function bootWorkspace() {
  try {
    const response = await api('me');
    user = response.user;
    lessons = response.lessons;
    account();
    await home();
  } catch (error) {
    if (error.status !== 401) toast(error.message, true);
    login();
  }
}

bootWorkspace();

function assessmentRadar(rows) {
  if(!rows?.length)return '';
  const axes=[['NB','Nhận biết'],['TH','Thông hiểu'],['VD','Vận dụng']].map(([id,label])=>{
    const totals=rows.reduce((sum,row)=>({correct:sum.correct+row.cells[id].correct,total:sum.total+row.cells[id].total}),{correct:0,total:0});
    return {label,...totals};
  });
  const point=(i,n)=>[150+84*n*Math.sin(i*2*Math.PI/3),104-84*n*Math.cos(i*2*Math.PI/3)].map(v=>v.toFixed(2)).join(',');
  const full=axes.every(x=>x.total>0);
  if(!axes.some(x=>x.total))return '<section class="card assessment-radar"><h2>Radar năng lực</h2><p>Chưa có bài nộp để đánh giá.</p></section>';
  return `<section class="card assessment-radar"><h2>Radar năng lực</h2><div class="assessment-body">
    <svg viewBox="0 0 300 198" role="img" aria-label="Tỉ lệ trả lời đúng theo mức độ nhận thức">
      ${[.25,.5,.75,1].map(n=>`<polygon class="assessment-grid" points="${axes.map((_,i)=>point(i,n)).join(' ')}"/>`).join('')}
      ${axes.map((_,i)=>{const [x,y]=point(i,1).split(',');return `<line class="assessment-grid" x1="150" y1="104" x2="${x}" y2="${y}"/>`;}).join('')}
      ${full?`<polygon class="assessment-value" points="${axes.map((a,i)=>point(i,a.correct/a.total)).join(' ')}"/>`:''}
      ${axes.map((a,i)=>{if(!a.total)return '';const [x,y]=point(i,a.correct/a.total).split(',');return `<circle cx="${x}" cy="${y}" r="4" class="assessment-point"/>`;}).join('')}
      <text x="150" y="14" text-anchor="middle">Nhận biết</text><text x="256" y="163" text-anchor="middle">Thông hiểu</text><text x="44" y="163" text-anchor="middle">Vận dụng</text>
    </svg>
    <div><ul>${axes.map(a=>`<li><strong>${a.label}</strong> <span>${a.total?Math.round(a.correct/a.total*100)+'% · '+a.correct+'/'+a.total:'Chưa có dữ liệu'}</span></li>`).join('')}</ul>
    ${full?'':'<p class="small muted">Vùng radar xuất hiện khi có dữ liệu ở cả ba mức.</p>'}</div></div></section>`;
}

function matrixCard(rows) {
  if (!rows?.length) return '';
  const cells = row => ['NB','TH','VD'].map(level => {
    const {correct,total,wrong,blank} = row.cells[level];
    if (!total) return '<td class="matrix-none" aria-label="Chưa có dữ liệu">—</td>';
    const percent = Math.round(correct * 100 / total);
    return `<td class="matrix-cell" data-tone="${percent>=80?'green':percent>=50?'gold':'pink'}"><b>${percent}%</b><small>${correct}/${total} đúng · ${wrong} sai · ${blank} trống</small></td>`;
  }).join('');
  return `<section class="card matrix"><h2>Ma trận chủ đề và mức độ</h2><p>Thống kê trên bài kiểm tra đã nộp. Dấu — là ô chưa có dữ liệu. Mỗi ý đúng/sai được tính riêng.</p>
    <div class="matrix-scroll"><table><thead><tr><th>Chủ đề Tin học</th><th>Nhận biết</th><th>Thông hiểu</th><th>Vận dụng</th></tr></thead><tbody>
    ${rows.map(row=>`<tr><th scope="row">${esc(row.topic)} · ${esc(row.name)}</th>${cells(row)}</tr>`).join('')}</tbody></table></div></section>`;
}
function classLibrary(host, learning = false) {
  const materials = dashboard.announcements.filter(a=>a.materialKind);
  const starters=[
    {grade:10,title:'Python · Theo dấu một vòng lặp',body:'Đọc đoạn lệnh dưới đây và dự đoán ba dòng kết quả.\n\ns = 0\nfor i in range(1, 4):\n    s = s + i\n    print(s)\n\nLập hai cột i và s. Sau lượt đầu tiên, s bằng 1. Ở lượt thứ hai, cộng 2 vào giá trị đang giữ. Hãy tự hoàn thành lượt cuối, rồi chạy lại với range(1, 5).',check:'Các dòng lần lượt là 1, 3 và 6. Khi đổi cận trên thành 5, có thêm dòng 10.'},
    {grade:11,title:'Cơ sở dữ liệu · Chọn đúng bản ghi',body:'Bảng Sach gồm ba cột MaSach, TuaSach và NamXB. Thư viện có các sách A (2021), B (2023), C (2024). Hãy viết câu SQL lấy tên sách xuất bản từ năm 2023, mới nhất trước.\n\nGợi ý: SELECT chọn cột, WHERE lọc bản ghi, ORDER BY sắp xếp.',check:'SELECT TuaSach FROM Sach WHERE NamXB >= 2023 ORDER BY NamXB DESC; Kết quả theo thứ tự C, B. Dùng >= để giữ cả sách xuất bản năm 2023.'},
    {grade:12,title:'HTML · Viết nhãn cho ô nhập',body:'Tạo một ô nhập tên người dùng với thẻ input, sau đó dùng thẻ label để ghi nhãn. Hãy kiểm tra xem nhấp vào nhãn có đưa con trỏ vào ô nhập hay chưa.',check:'Đặt id="ten" cho input và for="ten" cho label. Hai giá trị phải trùng nhau. Khi nhấp vào nhãn, ô nhập sẽ nhận tiêu điểm.'}
  ];
  let grade = lowerGrade() || '12';
  host.innerHTML = `<section class="study-library">${learning?`<header class="student-title"><p>${esc(user.className || 'Tin học THPT')}</p><h1>Tin học ${esc(grade)}</h1></header>`:''}
    <div class="shelf-toolbar">
      <div><h2>${learning?'Bài học của lớp':'Giáo viên gửi'}</h2></div>
      ${learning?'':`<div class="shelf-filters" role="group" aria-label="Khối lớp">${[['','Tất cả'],['10','Lớp 10'],['11','Lớp 11'],['12','Lớp 12']].map(([value,label])=>`<button type="button" data-grade="${value}">${label}</button>`).join('')}</div>`}
    </div><div id="shelf-list"></div></section>`;
  const list=host.querySelector('#shelf-list');
  function show(){
    const rows=materials.filter(a=>!grade||String(a.grade)===grade);
    host.querySelectorAll('[data-grade]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.grade===grade)));
    list.innerHTML=(rows.map(a=>`<details class="shelf-item"><summary><small>${a.materialKind==='lesson'?'Bài giảng':'Bài tập'} · Lớp ${esc(a.grade)}</small><strong>${esc(a.title)}</strong></summary><div class="shelf-content"><p>${esc(a.body)}</p>${a.materialKind==='exercise'?`<button class="ghost" data-work="${esc(a.id)}">Mở bài nộp của tôi</button><div data-sheet></div>`:''}<small>${esc(a.authorName)} · ${fmtD(a.createdAt)}</small></div></details>`).join('')||'<p class="shelf-empty">Chưa có bài giảng hoặc bài tập được gửi cho lớp ở khối này.</p>')
      + '<h2 class="shelf-starter-title">Tự học khởi động</h2>'
      + starters.filter(s=>!grade||String(s.grade)===grade).map(s=>`<details class="shelf-item"><summary><small>Tin học ${s.grade}</small><strong>${esc(s.title)}</strong></summary><div class="shelf-content"><h3>1. Làm thử</h3><p>${esc(s.body)}</p><details class="shelf-answer"><summary>2. Mở và đối chiếu đáp án</summary><p>${esc(s.check)}</p></details></div></details>`).join('');
    for(const button of list.querySelectorAll('[data-work]'))button.onclick=()=>run(button,async()=>{
      const materialId=button.dataset.work,{work}=await api('exerciseWork',{materialId}),sheet=button.nextElementSibling;
      sheet.innerHTML=`<form><label>Bài làm<textarea required rows="5" maxlength="5000"></textarea></label><button class="primary">Nộp bài làm</button></form><p>${work?'Đã nộp · '+fmtD(work.submittedAt):'Chưa nộp bài'}</p><p>${work?.feedback?'Giáo viên nhận xét: '+esc(work.feedback):''}</p>`;
      sheet.querySelector('textarea').value=work?.body||'';
      sheet.querySelector('form').onsubmit=ev=>{ev.preventDefault();run(ev.submitter,async()=>{await api('exerciseSubmit',{materialId,body:sheet.querySelector('textarea').value});button.click();});};
    });
  }
  host.querySelectorAll('[data-grade]').forEach(b=>b.onclick=()=>{grade=b.dataset.grade;show()});
  show();
}
function teachingStudio(host){
  const box=document.createElement('section');box.className='card studio';
  box.innerHTML=`<h2>Soạn học liệu</h2><form><div class="studio-fields">
    <label>Lớp nhận bài<select name="classId" required>${classOpts(PT.cls,false,true)}</select></label>
    <label>Khối<select name="grade"><option>10</option><option>11</option><option>12</option></select></label>
    <label>Học liệu<select name="kind"><option value="lesson">Bài giảng</option><option value="exercise">Bài thực hành</option>${user.role==='teacher'?'<option value="exam">Đề trắc nghiệm</option>':''}</select></label>
    <label>Chủ đề ma trận<select name="topic">${['A · Máy tính và xã hội','B · Mạng và Internet','C · Tổ chức thông tin','D · Đạo đức số','E · Ứng dụng','F · Giải quyết vấn đề','G · Hướng nghiệp'].map(t=>`<option value="${t[0]}">${t}</option>`).join('')}</select></label></div>
    <label>Tên bài và mục tiêu<input name="title" required maxlength="120" placeholder="Ví dụ: Viết vòng lặp để tính tổng trong Python"></label>
    <button type="button" class="ghost" data-draft>✦ Gợi ý bản nháp bằng AI</button>
    <label>Nội dung giáo viên duyệt<textarea name="body" required maxlength="6000" rows="5"></textarea></label>
    <div data-questions></div><button class="primary">Lưu học liệu</button><p role="status"></p></form>`;
  host.insertBefore(box,host.children[1]||null);
  const inbox=document.createElement('section');inbox.className='card';box.after(inbox);
  function refreshInbox(){
    const tasks=PT.data.announcements.filter(a=>a.materialKind==='exercise');
    inbox.innerHTML='<h2>Bài thực hành đã giao</h2>'+tasks.map(t=>`<details class="shelf-item"><summary>${esc(t.title)} · ${esc(t.className)}</summary><button class="ghost" data-inbox="${esc(t.id)}">Xem bài nộp</button><div></div></details>`).join('')+(tasks.length?'':'<p>Chưa có bài thực hành.</p>');
    for(const button of inbox.querySelectorAll('[data-inbox]'))button.onclick=()=>run(button,async()=>{
      const materialId=button.dataset.inbox,{rows,canManage}=await api('exerciseInbox',{materialId}),panel=button.nextElementSibling;
      const feedback=(r,i)=>canManage?`<form data-row="${i}"><label>Nhận xét<textarea required maxlength="5000">${esc(r.feedback||'')}</textarea></label><button class="ghost">Gửi nhận xét</button><output></output></form>`:`<p>${esc(r.feedback||'Chưa có nhận xét.')}</p>`;
      panel.innerHTML=rows.map((r,i)=>`<article><h3>${esc(r.name)}</h3><p>${esc(r.body)}</p>${feedback(r,i)}</article>`).join('')||'<p>Chưa có bài nộp.</p>';
      for(const form of panel.querySelectorAll('form'))form.onsubmit=ev=>{ev.preventDefault();const r=rows[Number(form.dataset.row)];run(ev.submitter,async()=>{await api('exerciseFeedback',{materialId,studentId:r.userId,submittedAt:r.submittedAt,body:form.querySelector('textarea').value});form.querySelector('output').textContent='Đã gửi nhận xét.';});};
    });
  }
  refreshInbox();
  const form=box.querySelector('form'), f=form.elements, status=form.querySelector('[role=status]'), area=form.querySelector('[data-questions]');
  const model=()=>({classId:f.classId.value,grade:Number(f.grade.value),kind:f.kind.value,title:f.title.value,topic:f.topic.value});
  function syncGrade(){const c=PT.data.classes.find(c=>c.id===f.classId.value);const match=c?.name.match(/^(?:lớp\s*)?(10|11|12)/i);if(match)f.grade.value=match[1];f.grade.disabled=!!match;}
  syncGrade();f.classId.onchange=syncGrade;
  function draw(questions){area.replaceChildren();for(const q of questions){
    const field=document.createElement('fieldset');field.innerHTML='<legend>Câu '+(area.children.length+1)+'</legend><label>Câu hỏi<input data-p required maxlength="600"></label>'+['A','B','C','D'].map(l=>'<label>'+l+'<input data-option required maxlength="240"></label>').join('')+'<label>Đáp án<select data-key>'+['A','B','C','D'].map((l,i)=>'<option value="'+i+'">'+l+'</option>').join('')+'</select></label><label>Mức độ<select data-level><option>NB</option><option>TH</option><option>VD</option></select></label><label>Giải thích<input data-why required maxlength="600"></label>';
    field.querySelector('[data-p]').value=q.question;field.querySelectorAll('[data-option]').forEach((o,i)=>o.value=q.options[i]);field.querySelector('[data-key]').value=q.answer;field.querySelector('[data-level]').value=q.level;field.querySelector('[data-why]').value=q.explanation;area.append(field);
  }}
  f.kind.onchange=()=>{draw(f.kind.value==='exam'?[{question:'',options:['','','',''],answer:0,level:'NB',explanation:''}]:[]);};
  form.querySelector('[data-draft]').onclick=async()=>{
    if(!f.title.reportValidity()||!f.classId.reportValidity())return;
    const data=model();form.inert=true;status.textContent='Đang soạn bản nháp…';
    try{const {draft}=await api('teachingDraft',data);f.body.value=draft.body;draw(draft.questions);status.textContent='Đã có bản nháp. Bạn có thể sửa từng mục trước khi lưu.';}
    catch(error){status.textContent=error.message;}finally{form.inert=false;}
  };
  form.onsubmit=async event=>{event.preventDefault();const data=model();const questions=[...area.children].map(q=>({question:q.querySelector('[data-p]').value,options:[...q.querySelectorAll('[data-option]')].map(o=>o.value),answer:Number(q.querySelector('[data-key]').value),level:q.querySelector('[data-level]').value,explanation:q.querySelector('[data-why]').value}));
    form.inert=true;try{await api('teachingPublish',{...data,draft:{body:f.body.value,questions}});PT.data=await api('portalData');form.reset();draw([]);syncGrade();refreshInbox();status.textContent=data.kind==='exam'?'Đã lưu đề. Mở Giao bài để chọn lớp và hạn nộp.':'Đã gửi vào tủ học liệu của lớp.';}
    catch(error){status.textContent=error.message;}finally{form.inert=false;}
  };
}

function lessonNumber(id){return Number(id)>=1000?Number(id)%100:id;}
function lowerGrade(){return /^(?:lớp\s*)?(10|11)/i.exec(user?.className||'')?.[1]||'';}

async function classForum(host,classId) {
  const {posts}=await api('forumList',{classId});
  const threads=posts.filter(p=>!p.parent).reverse();
  host.innerHTML=`<section class="card studio"><h2>Góc hỏi đáp của lớp</h2><form data-thread><label>Chủ đề<input name="title" required maxlength="120"></label><label>Câu hỏi<textarea name="body" required maxlength="1800"></textarea></label><button class="primary">Đăng câu hỏi</button></form>
  ${threads.map(p=>`<details class="shelf-item"><summary><small>${esc(p.authorName)} · ${fmtD(p.createdAt)}</small><strong>${esc(p.title)}</strong></summary><p>${esc(p.body)}</p>
    ${posts.filter(r=>r.parent===p.id).map(r=>`<blockquote><b>${esc(r.authorName)}</b><p>${esc(r.body)}</p></blockquote>`).join('')}
    <form data-parent="${esc(p.id)}"><label>Phản hồi<textarea required name="body" maxlength="1800"></textarea></label><button class="ghost">Gửi phản hồi</button></form></details>`).join('')||'<p>Chưa có câu hỏi. Bạn có thể mở chủ đề đầu tiên.</p>'}</section>`;
  for(const form of host.querySelectorAll('form'))form.onsubmit=event=>{event.preventDefault();run(event.submitter,async()=>{
    await api('forumPost',{classId,parent:form.dataset.parent,title:form.elements.title?.value,body:form.elements.body.value});await classForum(host,classId);
  });};
}
function classBulletin(host){
  const rows=dashboard.announcements.filter(a=>!a.materialKind);
  host.innerHTML='<section class="card"><h2>Thông báo của lớp</h2><p>'+rows.filter(a=>!a.read).length+' chưa đọc</p>'+rows.map(a=>`<article class="shelf-item"><small>${esc(a.authorName)} · ${fmtD(a.createdAt)}</small><h3>${esc(a.title)}</h3><p>${esc(a.body)}</p>${a.read?'<small>Đã đọc</small>':`<button class="ghost" data-read="${esc(a.id)}">Đánh dấu đã đọc</button>`}</article>`).join('')+(rows.length?'':'<p>Lớp chưa có thông báo.</p>')+'</section>';
  for(const b of host.querySelectorAll('[data-read]'))b.onclick=()=>run(b,async()=>{await api('markNoticeRead',{id:b.dataset.read});rows.find(n=>n.id===b.dataset.read).read=true;classBulletin(host);});
}

function staffShortcuts(admin) {
  const actions = admin
    ? [['teachers','Tài khoản giáo viên','Cấp và quản lý tài khoản'],['classes','Lớp học','Phân công giảng dạy'],['students','Hồ sơ học sinh','Xem danh sách theo lớp']]
    : [['builder','Soạn học liệu','Bài giảng và đề kiểm tra'],['assign','Giao bài','Chọn lớp và hạn nộp'],['analytics','Ma trận của lớp','Xem tiến bộ từng em']];
  return `<div class="quest-strip staff-shortcuts">${actions.map(([key,title,subtitle]) =>
    `<button type="button" data-go="${key}"><b>${title}</b><small>${subtitle}</small></button>`
  ).join('')}</div>`;
}
