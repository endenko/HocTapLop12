(() => {
  'use strict';
  const LQ=window.LQ, ui=LQ.ui, {el}=ui;
  const installed=new Set();
  async function loadAssessment(modules) {
    for (const name of modules.assessmentAssets || []) {
      if (!/^[a-z-]+\.(js|css)$/.test(name) || installed.has(name)) continue;
      await new Promise((resolve,reject) => {
        const css=name.endsWith('.css'), path='/assessment/'+name;
        const node=css?el('link',{rel:'stylesheet',href:path}):el('script',{src:path});
        node.onload=resolve;node.onerror=() => reject(Error('Không tải được mô-đun '+name));document.head.append(node);
      });
      installed.add(name);
    }
  }
  async function boot() {
    try {
      const {user,modules}=await LQ.api('me');LQ.modules=modules || {};
      await loadAssessment(LQ.modules);await LQ.renderShell(user);
    } catch(error) {
      if (error.status===401) renderLogin();else ui.showError(document.getElementById('app'),error);
    }
  }
  function renderLogin() {
    LQ.router.stop();document.querySelectorAll('dialog[open]').forEach(d => d.close());
    document.title='Đăng nhập · Learning Quizz';
    const form=ui.form('Đăng nhập',async data => {await LQ.api('login',data);await boot();},
      ui.field('Tên đăng nhập',ui.input('username',{required:true,autocomplete:'username'})),
      ui.field('Mật khẩu',ui.input('password',{required:true,type:'password',autocomplete:'current-password'})));
    const art=el('div',{class:'login-art'},LQ.brand(),el('img',{class:'hero',src:'/ict12-study-hero.webp',alt:''}),el('h2',{},'Học tập và kiểm tra Tin học lớp 10–12'));
    const right=el('section',{class:'login-form stack'},el('h1',{},'Đăng nhập'),el('p',{class:'muted'},'Sử dụng tài khoản do nhà trường cấp.'),form);
    document.getElementById('app').replaceChildren(el('main',{class:'login-wrap'},el('div',{class:'login-panel'},art,right)));
  }
  LQ.signOut=async () => {await LQ.api('logout');history.replaceState(null,'',location.pathname);renderLogin();};
  LQ.renderLogin=renderLogin;
  LQ.examSummary=async () => LQ.modules?.assessmentActions?.includes('getExamSummary')?LQ.api('getExamSummary'):null;
  window.addEventListener('lq-session-ended',renderLogin);
  boot();
})();
