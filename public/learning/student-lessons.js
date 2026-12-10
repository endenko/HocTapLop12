(() => {
  'use strict';
  const LQ=window.LQ;
  function rich(text) {
    return String(text || '').split(/(\*\*[^*]+\*\*)/).map(part => part.startsWith('**')?LQ.ui.el('strong',{},part.slice(2,-2)):part);
  }
  function block(b,ui) {
    const {el}=ui;
    switch (b.t) {
      case 'code': return el('pre',{},el('code',{},b.code));
      case 'table': return ui.table(b.head||[],(b.rows||[]).map(r => r.map(c => el('span',{},rich(c)))));
      case 'ul': return el('ul',{},b.items.map(s => el('li',{},rich(s))));
      case 'flow': return el('ol',{},b.steps.map(s => el('li',{},rich(s))));
      case 'stack': return el('ul',{},b.layers.map(s => el('li',{},rich(s))));
      default: return el('p',{class:b.t==='note'?'notice':''},rich(b.text));
    }
  }
  LQ.registerPage('student','lessons',async ({root,api,user,ui,navigate,params}) => {
    const {el,card,button}=ui,grade=ui.grade(user);
    const {lessons,topics}=await api('getLessons',{grade});
    root.classList.add('learning-page');
    if (!params.lessonId) {
      const filter=ui.select('topic',[['','Tất cả chủ đề'],...Object.entries(topics).map(([id,title]) => [id,id+' · '+title])],params.topic||'');
      filter.onchange=() => navigate('lessons',filter.value?{topic:filter.value}:{});
      const list=lessons.filter(l => !params.topic || params.topic===l.topic).map(l => el('a',{class:'lesson-row',href:'#lessons?lessonId='+l.id},
        el('div',{},el('small',{class:'muted'},'Bài '+l.number+' · Chủ đề '+l.topic),el('h3',{},l.title)),
        el('span',{class:'badge'},l.read?'Đã học':'Mở bài')));
      const edition=grade===10?'Kết nối tri thức với cuộc sống':'Kết nối tri thức với cuộc sống · Định hướng Tin học ứng dụng';
      root.replaceChildren(card('Tin học '+grade,el('p',{class:'muted'},edition),ui.field('Lọc theo chủ đề',filter),el('div',{class:'lesson-list'},list)));return;
    }
    const {lesson,theory,materials}=await api('getLesson',{grade,lessonId:params.lessonId});
    const read=lessons.find(l => l.id===lesson.id)?.read;
    root.replaceChildren(el('div',{class:'row'},button('Danh sách bài',() => navigate('lessons'))),
      card('Bài '+lesson.number+' · '+lesson.title,el('p',{class:'muted'},'Chủ đề '+lesson.topic+' · '+topics[lesson.topic]),
        el('h3',{},'Mục tiêu'),el('ul',{},(theory.goals||[]).map(t => el('li',{},rich(t))))),
      ...theory.sections.map(s => card(s.title,...s.blocks.map(b => block(b,ui)))),
      card('Ghi nhớ',el('ul',{},(theory.remember||[]).map(t => el('li',{},rich(t))))),
      card('Học liệu của lớp',materials.length?materials.map(m => el('details',{},el('summary',{},m.title),LQ.materialContent(m))):ui.empty('Giáo viên chưa đăng học liệu cho bài này.')),
      el('div',{class:'row'},read?el('span',{class:'badge'},'Đã học'):button('Đánh dấu đã học',async () => {
        await api('markLessonRead',{grade,lessonId:lesson.id});await LQ.router.render();
      }),button('Luyện tập bài này',() => navigate('practice',{lessonId:lesson.id}),'primary')));
  });
})();
