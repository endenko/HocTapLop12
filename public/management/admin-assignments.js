(() => {
  'use strict';
  window.LQ.registerPage('admin','assignments',async ({root,api,ui}) => {
    root.classList.add('management-page');
    async function draw() {
      const [{classes},{teachers}]=await Promise.all([api('listClasses'),api('listTeachers')]);
      const rows=classes.filter(c => !c.disabled).map(c => {
        const choices=[['','Chưa phân công'],...teachers.map(t => [t.id,t.name])];
        if (c.ownerId && !teachers.some(t => t.id===c.ownerId)) choices.push([c.ownerId,c.ownerId+' (đã khóa)']);
        const selector=ui.select('ownerId',choices,c.ownerId||'');selector.setAttribute('aria-label','Giáo viên lớp '+c.name);
        return [c.name,selector,ui.button('Lưu phân công',async () => {
          await api('classOwner',{classId:c.id,ownerId:selector.value||null,version:c.version});ui.toast('Đã lưu phân công lớp '+c.name+'.');await draw();
        },'primary')];
      });
      root.replaceChildren(ui.card('Giáo viên phụ trách lớp',ui.table(['Lớp','Giáo viên phụ trách','Thao tác'],rows,'Hãy tạo lớp trước khi phân công.')));
    }
    await draw();
  });
})();
