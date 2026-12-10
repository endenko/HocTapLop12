(() => {
  'use strict';
  const LQ=window.LQ, ui=LQ.ui, pages=new Map();
  let host,user,sequence=0,cleanup=null;
  const routes={
    admin:{overview:'Tổng quan',users:'Tài khoản',classes:'Lớp học',assignments:'Phân công'},
    teacher:{overview:'Tổng quan',classes:'Lớp phụ trách',materials:'Học liệu',exams:'Ngân hàng đề',rooms:'Phòng kiểm tra',reports:'Báo cáo kiểm tra'},
    student:{home:'Trang chủ',lessons:'Học tập',practice:'Luyện tập',exams:'Kiểm tra',results:'Kết quả'}
  };
  LQ.registerPage=(role,key,mount) => {
    const id=role+'/'+key;
    if (pages.has(id)) throw Error('Trang đã được đăng ký: '+id);
    pages.set(id,mount);
  };
  function navigate(key,params={}) {
    const query=new URLSearchParams(Object.entries(params).filter(([,v]) => v!=null));
    const hash='#'+key+(query.size?'?'+query:'');
    if (location.hash===hash) return render();
    location.hash=hash;
  }
  function stop() {
    sequence++;if (typeof cleanup==='function') cleanup();cleanup=null;host=null;user=null;
  }
  async function render() {
    if (!host || !user) return;
    const ticket=++sequence;
    if (typeof cleanup==='function') cleanup();cleanup=null;
    document.querySelectorAll('dialog[open]').forEach(d => d.close());
    const [queryKey,query='']=location.hash.slice(1).split('?');
    const own=routes[user.role];
    const extra={account:'Tài khoản cá nhân',...(user.role==='teacher'?{monitor:'Theo dõi phòng'}:{}),...(user.role==='student'?{attempt:'Bài kiểm tra'}:{})};
    const key=Object.hasOwn(own,queryKey)||Object.hasOwn(extra,queryKey)?queryKey:Object.keys(own)[0];
    const params=Object.fromEntries(new URLSearchParams(query));
    const title=own[key]||extra[key],root=ui.el('div',{class:'page-body'},ui.el('p',{class:'loading'},'Đang tải…'));
    host.replaceChildren(ui.el('div',{class:'page-head'},ui.el('h1',{},title)),root);
    document.title=title+' · Learning Quizz';
    document.querySelectorAll('.side-nav a').forEach(a => a.getAttribute('href')==='#'+key?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
    const frame=document.querySelector('.app-frame');frame?.classList.remove('menu-open');document.querySelector('.menu-toggle')?.setAttribute('aria-expanded','false');
    frame?.classList.toggle('exam-frame',key==='attempt' && pages.has(user.role+'/'+key));
    const mount=pages.get(user.role+'/'+key)||pages.get('all/'+key);
    if (!mount) {root.replaceChildren(ui.empty('Chức năng kiểm tra chính thức đang chờ ghép mô-đun của Người 2.'));return;}
    try {
      const teardown=await mount({root,user,api:LQ.api,ui,navigate,params});
      if (ticket===sequence) cleanup=teardown;else if (typeof teardown==='function') teardown();
    } catch(error) {if (ticket===sequence) ui.showError(root,error);}
  }
  window.addEventListener('hashchange',render);
  LQ.routes=routes;LQ.navigate=navigate;LQ.router={start:(u,node) => {user=u;host=node;return render();},stop,render};
})();
