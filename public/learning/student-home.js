(() => {
  'use strict';
  window.LQ.registerPage('student','home',async ({root,user,api,ui,navigate}) => {
    const grade=ui.grade(user);
    const [catalog,results]=await Promise.all([api('getLessons',{grade}),api('getPracticeResults',{grade})]);
    const read=catalog.lessons.filter(l => l.read), next=catalog.lessons.find(l => !l.read)||catalog.lessons[0];
    const recent=results.attempts.slice(0,5);
    root.classList.add('learning-page');
    root.replaceChildren(ui.el('div',{class:'cards'},ui.metric('Bài đã học',read.length+' / '+catalog.lessons.length),
      ui.metric('Lượt luyện đã nộp',results.summary.completed),ui.metric('Điểm luyện theo bài',ui.score(results.summary.average))),
      next && ui.card('Tiếp tục học',ui.el('h3',{},'Bài '+next.number+' · '+next.title),ui.el('div',{class:'row'},
        ui.button('Xem bài học',() => navigate('lessons',{lessonId:next.id}),'primary'),ui.button('Chọn bài luyện',() => navigate('practice')))),
      ui.card('Luyện tập gần đây',ui.table(['Bài luyện','Trạng thái','Điểm','Mở'],recent.map(a => [a.title,a.status==='submitted'?'Đã nộp':'Đang làm',ui.score(a.score),
        ui.button(a.status==='submitted'?'Xem lại':'Tiếp tục',() => navigate('practice',{attemptId:a.id}))]),'Bạn chưa có lượt luyện tập.')),
      ui.card('Lịch kiểm tra',await window.LQ.summaryContent(ui)));
  });
})();
