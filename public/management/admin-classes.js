(() => {
  'use strict';
  window.LQ.registerPage('admin','classes',async ({root,api,ui,navigate}) => {
    const {el,card,table,form,field,input,button}=ui;
    root.classList.add('management-page');
    async function draw() {
      const [{classes},{teachers}]=await Promise.all([api('listClasses'),api('listTeachers')]);
      const add=form('Tạo lớp',async ({name}) => {await api('classSave',{name});ui.toast('Đã tạo lớp.');await draw();},
        field('Tên lớp',input('name',{required:true,maxlength:50,placeholder:'Ví dụ 12A2'})));
      const names=new Map(teachers.map(t => [t.id,t.name]));
      const rows=classes.map(c => {
        const actions=el('div',{class:'row'});
        if (!c.disabled) {
          actions.append(button('Xem học sinh',async () => {
            const {students}=await api('listClassStudents',{classId:c.id});
            ui.modal('Học sinh lớp '+c.name,table(['Họ tên','Tên đăng nhập'],students.map(s => [s.name,s.id]),'Lớp chưa có học sinh.'));
          }),button('Lưu trữ',async () => {
            if (!ui.confirm('Lưu trữ lớp '+c.name+'? Học sinh sẽ dừng truy cập học liệu của lớp này.')) return;
            await api('classArchive',{classId:c.id,version:c.version});await draw();
          },'danger'));
        }
        return [c.name,names.get(c.ownerId)||c.ownerId||'Chưa phân công',c.disabled?'Đã lưu trữ':'Đang hoạt động',actions];
      });
      root.replaceChildren(card('Thêm lớp',add),card('Danh sách lớp',table(['Tên lớp','Giáo viên','Trạng thái','Thao tác'],rows),
        button('Chuyển lớp cho học sinh',() => navigate('users',{role:'student'}))));
    }
    await draw();
  });
})();
