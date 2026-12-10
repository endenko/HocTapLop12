(() => {
  'use strict';
  const LQ=window.LQ;
  LQ.materialContent=function(m) {
    const {el}=LQ.ui, body=el('div',{class:'material-body'});
    if (m.bodyFormat==='html') body.innerHTML=m.body;else body.textContent=m.body;
    return el('div',{class:'stack'},body,(m.links||[]).map(l => el('a',{href:l.url,target:'_blank',rel:'noopener noreferrer'},l.title||l.url)));
  };
  LQ.registerPage('teacher','materials',async ({root,api,ui,navigate,params}) => {
    const {el,card,field,select,input,button,form}=ui;
    const {classes}=await api('listClasses');
    if (!classes.length) {root.replaceChildren(ui.empty('Bạn chưa được phân công lớp để đăng học liệu.'));return;}
    const c=classes.find(c => c.id===params.classId)||classes[0];
    const grade=ui.grade({className:c.name});
    const [{lessons},{materials}]=await Promise.all([api('getLessons',{grade}),api('listMaterials',{classId:c.id})]);
    const filter=select('classId',classes.map(c => [c.id,c.name]),c.id);
    filter.onchange=() => navigate('materials',{classId:filter.value});
    const redraw=() => navigate('materials',{classId:c.id});
    function editor(old) {
      let dialog;
      const lesson=select('lessonId',lessons.map(l => [l.id,'Bài '+l.number+' · '+l.title]),old?.lessonId ?? lessons[0]?.id);
      const body=el('textarea',{name:'body',maxlength:20000});
      body.value=old?.bodyFormat==='html'?new DOMParser().parseFromString(old.body,'text/html').body.textContent:old?.body||'';
      const edit=form(old?'Lưu thay đổi':'Đăng học liệu',async data => {
        await api('materialSave',{...data,classId:c.id,lessonId:Number(data.lessonId),id:old?.id,version:old?.version});
        dialog.close();ui.toast('Đã lưu học liệu.');await redraw();
      },field('Bài học',lesson),field('Tiêu đề',input('title',{value:old?.title||'',required:true,maxlength:150})),
        field('Nội dung',body),field('Liên kết (tùy chọn)',input('url',{type:'url',value:old?.url||'',placeholder:'https://'})));
      dialog=ui.modal(old?'Sửa học liệu':'Đăng học liệu cho lớp '+c.name,edit);
    }
    const byId=new Map(lessons.map(l => [l.id,l]));
    const rows=materials.map(m => {
      const actions=el('div',{class:'row'},button('Xem',() => ui.modal(m.title,LQ.materialContent(m))));
      if (m.canEdit) actions.append(button('Sửa',() => editor(m)),button('Xóa',async () => {
        if (ui.confirm('Xóa học liệu “'+m.title+'”?')) {await api('materialDelete',{id:m.id,version:m.version});await redraw();}
      },'danger'));
      return [m.title,'Bài '+(byId.get(m.lessonId)?.number||m.lessonId),m.ownerName,actions];
    });
    root.classList.add('learning-page');
    root.replaceChildren(card('Học liệu theo lớp',el('div',{class:'row'},field('Chọn lớp',filter),button('Đăng học liệu',() => editor(),'primary')),
      ui.table(['Tiêu đề','Bài học','Người đăng','Thao tác'],rows,'Lớp chưa có học liệu.')));
  });
})();
