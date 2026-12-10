(() => {
  'use strict';
  const LQ=window.LQ;
  LQ.registerPage('student','results',async ctx => {
    const {ui,root,navigate,params}=ctx,official=params.tab==='official';
    const tabs=ui.el('div',{class:'tabs'});
    for (const [key,label] of [['practice','Luyện tập'],['official','Kiểm tra chính thức']]) {
      const b=ui.button(label,() => navigate('results',{tab:key}));b.setAttribute('aria-pressed',String((key==='official')===official));tabs.append(b);
    }
    const body=ui.el('div',{class:'stack'});root.classList.add('learning-page');root.replaceChildren(tabs,body);
    if (official) {
      if (typeof LQ.mountOfficialResults==='function') return LQ.mountOfficialResults({...ctx,root:body});
      body.append(ui.empty('Kết quả do giáo viên công bố sẽ hiển thị khi ghép mô-đun thi chính thức.'));
    } else return LQ.mountPracticeResults({...ctx,root:body});
  });
})();
