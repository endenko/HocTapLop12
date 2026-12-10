(() => {
  'use strict';
  window.LQ.registerPage('all','account',async ({root,user,api,ui}) => {
    const {el,card,field,input,form}=ui;
    const change=form('Đổi mật khẩu',async data => {
      if (data.password!==data.repeat) throw Error('Hai lần nhập mật khẩu mới chưa khớp.');
      await api('changePassword',{oldPassword:data.oldPassword,password:data.password});
      ui.toast('Đã đổi mật khẩu. Hãy đăng nhập lại.');window.LQ.renderLogin();
    },field('Mật khẩu hiện tại',input('oldPassword',{type:'password',required:true,autocomplete:'current-password'})),
      field('Mật khẩu mới',input('password',{type:'password',minlength:10,maxlength:128,required:true,autocomplete:'new-password'})),
      field('Nhập lại mật khẩu mới',input('repeat',{type:'password',required:true,autocomplete:'new-password'})));
    root.classList.add('management-page');
    root.replaceChildren(el('div',{class:'split'},card('Thông tin tài khoản',el('p',{},user.name),el('p',{},'Tên đăng nhập: '+user.username),
      user.className?el('p',{},'Lớp '+user.className):null),card('Đổi mật khẩu',change)));
  });
})();
