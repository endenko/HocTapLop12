(() => {
  'use strict';
  window.LQ.registerPage('admin','overview',async ({root,api,ui,navigate}) => {
    const data=await api('adminOverview');
    root.classList.add('management-page');
    root.replaceChildren(ui.el('div',{class:'cards'},ui.metric('Giáo viên',data.teachers),ui.metric('Học sinh',data.students),ui.metric('Lớp đang hoạt động',data.classes)),
      ui.card('Quản lý nhà trường',ui.el('div',{class:'row'},ui.button('Tạo hoặc nhập tài khoản',() => navigate('users'),'primary'),
        ui.button('Quản lý lớp',() => navigate('classes')),ui.button('Phân công giáo viên',() => navigate('assignments')))));
  });
})();
