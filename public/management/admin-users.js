(() => {
  'use strict';
  window.LQ.registerPage('admin','users',async ({root,api,ui,params}) => {
    const {el,button,card,field,input,select,form,table,modal,toast}=ui;
    const {classes}=await api('listClasses');
    const active=classes.filter(c => !c.disabled), classOptions=active.map(c => [c.id,c.name]);
    let role=params.role==='teacher'?'teacher':'student', section=0;
    root.classList.add('management-page');
    function credential(title,rows) {
      const dialog=modal(title,el('div',{class:'stack'},el('p',{class:'notice'},'Ghi lại mật khẩu tạm để bàn giao trước khi đóng cửa sổ.'),
        table(['Họ tên','Tên đăng nhập','Mật khẩu tạm'],rows.map(r => [r.name,r.username,el('code',{},r.temporaryPassword)]))));
      return dialog;
    }
    function teacherForm() {
      let dialog;
      const f=form('Tạo tài khoản',async data => {await api('teacherCreate',data);dialog.close();toast('Đã tạo giáo viên.');await draw();},
        field('Họ tên',input('name',{required:true,maxlength:100})),field('Tên đăng nhập',input('username',{required:true,minlength:3,maxlength:50})),
        field('Mật khẩu ban đầu',input('password',{required:true,minlength:10,maxlength:128,type:'password',autocomplete:'new-password'})));
      dialog=modal('Tạo giáo viên',f);
    }
    function edit(u) {
      let dialog;
      const f=form('Lưu thay đổi',async ({name}) => {await api('userUpdate',{userId:u.id,name});dialog.close();await draw();},
        field('Họ tên',input('name',{required:true,value:u.name,maxlength:100})));
      dialog=modal('Sửa tài khoản '+u.username,f);
    }
    function move(u) {
      let dialog;
      const f=form('Chuyển lớp',async data => {await api('studentMove',{...data,userId:u.id});dialog.close();toast('Đã chuyển lớp.');await draw();},
        field('Lớp mới',select('classId',classOptions.filter(([,name]) => name!==u.className))));
      dialog=modal('Chuyển lớp cho '+u.name,f);
    }
    const readFile=file => new Promise((resolve,reject) => {
      const reader=new FileReader();reader.onerror=() => reject(Error('Không đọc được tệp.'));
      reader.onload=() => resolve(String(reader.result).split(',')[1]);reader.readAsDataURL(file);
    });
    function importForm() {
      if (!active.length) return ui.empty('Hãy tạo một lớp trước khi nhập danh sách.');
      const chosen=select('classId',classOptions),upload=input('file',{type:'file',accept:'.csv,.xlsx'});
      const paste=el('textarea',{name:'text',placeholder:'Họ tên,Tài khoản\nNguyễn Minh An,an01'});
      const preview=el('div',{class:'stack'});
      const f=form('Xem trước danh sách',async () => {
        preview.replaceChildren();
        const classId=chosen.value, file=upload.files[0];
        if (file && file.size>142500) throw Error('Tệp quá lớn. Hãy chia danh sách hoặc dùng CSV.');
        const data=file?{classId,filename:file.name,base64:await readFile(file)}:{classId,text:paste.value};
        const result=await api('studentsPreview',data);
        const errors=list => table(['Dòng dữ liệu','Họ tên','Vấn đề'],list.map(e => [e.row,e.name,e.message]));
        const accept=button('Nhập '+result.rows.length+' học sinh',async () => {
          const created=await api('studentsImport',{classId,rows:result.rows});
          preview.replaceChildren(el('p',{class:'notice'},'Đã tạo '+created.created.length+' tài khoản.'),...(created.errors.length?[errors(created.errors)]:[]));
          if (created.created.length) credential('Tài khoản vừa cấp',created.created);
          await updateTable();
        },'primary');
        preview.append(table(['Dòng dữ liệu','Họ tên','Tên đăng nhập'],result.rows.map(r => [r.row,r.name,r.username])));
        if (result.errors.length) preview.append(errors(result.errors));
        if (result.rows.length) preview.append(accept);
      },field('Lớp nhận học sinh',chosen),field('Chọn tệp Excel hoặc CSV',upload),field('Hoặc dán danh sách',paste));
      f.addEventListener('input',() => preview.replaceChildren());
      return card('Nhập học sinh',el('p',{class:'hint'},'Tối đa 200 học sinh mỗi lần. Cột “Họ tên” bắt buộc, cột “Tài khoản” tùy chọn.'),f,preview);
    }
    let updateTable=async () => {};
    async function draw() {
      const revision=++section, selectedRole=role;
      const tabs=el('div',{class:'tabs'},['student','teacher'].map(key => {
        const b=button(key==='student'?'Học sinh':'Giáo viên',async () => {role=key;await draw();});
        b.setAttribute('aria-pressed',String(role===key));return b;
      }));
      const filter=select('classId',[['','Tất cả lớp'],...classes.map(c => [c.id,c.name+(c.disabled?' (lưu trữ)':'')])],params.classId || '');
      const search=input('search',{type:'search',placeholder:'Họ tên hoặc tài khoản'}),list=el('div');
      async function refresh() {
        const {users}=await api('listUsers',{role:selectedRole,classId:role==='student'?filter.value:undefined});
        if (revision!==section) return;
        function display() {
          const term=search.value.trim().toLocaleLowerCase('vi');
          const rows=users.filter(u => (u.name+' '+u.username).toLocaleLowerCase('vi').includes(term));
          list.replaceChildren(table(['Họ tên','Tên đăng nhập','Lớp','Trạng thái','Thao tác'],rows.map(u => {
            const actions=el('div',{class:'row'},button('Sửa',() => edit(u)),button(u.locked?'Mở khóa':'Khóa',async () => {
              if (!ui.confirm((u.locked?'Mở khóa ':'Khóa ')+u.name+'?')) return;
              await api(u.role==='student'?'studentLock':'userUpdate',{userId:u.id,locked:!u.locked});await refresh();
            }));
            if (u.role==='student') {
              actions.append(button('Đặt lại mật khẩu',async () => {
                if (!ui.confirm('Đặt lại mật khẩu cho '+u.name+'?')) return;
                const result=await api('studentReset',{userId:u.id});credential('Mật khẩu tạm',[{...u,...result}]);
              }));
              if (active.some(c => c.name!==u.className)) actions.append(button('Chuyển lớp',() => move(u)));
            }
            return [u.name,u.username,u.className||'—',u.locked?'Đã khóa':'Hoạt động',actions];
          }),'Không tìm thấy tài khoản phù hợp.'));
        }
        search.oninput=display;display();
      }
      updateTable=refresh;filter.onchange=() => refresh().catch(e => toast(e.message,'bad'));
      const controls=el('div',{class:'row'},field('Tìm kiếm',search),role==='student'?field('Lọc theo lớp',filter):button('Tạo giáo viên',teacherForm,'primary'));
      root.replaceChildren(tabs,card(role==='student'?'Danh sách học sinh':'Danh sách giáo viên',controls,list));
      if (role==='student') root.append(importForm());
      await refresh();
    }
    await draw();
  });
})();
