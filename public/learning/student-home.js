(() => {
  'use strict';
  const LQ=window.LQ;
  LQ.registerPage('student','home',async ({root,user,api,ui,navigate}) => {
    const {el,card,button,table}=ui,grade=ui.grade(user);
    const [catalog,results,assessment]=await Promise.all([
      api('getLessons',{grade}),api('getPracticeResults',{grade}),LQ.summaryContent({ui,user})
    ]);
    const read=catalog.lessons.filter(l=>l.read),next=catalog.lessons.find(l=>!l.read)||catalog.lessons[0];
    const recent=results.attempts.slice(0,5);
    root.classList.add('learning-page');
    root.replaceChildren(
      ...(next?[el('section',{class:'workspace-intro'},el('div',{class:'stack'},
        el('h2',{},'Tiếp tục học'),el('p',{},'Bài '+next.number+' · '+next.title)),
        el('div',{class:'row'},button('Xem bài học',()=>navigate('lessons',{lessonId:next.id}),'primary'),
          button('Chọn bài luyện',()=>navigate('practice'))))]:[]),
      el('div',{class:'cards overview-metrics'},ui.metric('Bài đã học',read.length+' / '+catalog.lessons.length),
        ui.metric('Lượt luyện đã nộp',results.summary.completed),ui.metric('Điểm luyện theo bài',ui.score(results.summary.average))),
      el('div',{class:'overview-columns'},
        card('Luyện tập gần đây',table(['Bài luyện','Trạng thái','Điểm','Mở'],recent.map(a=>[a.title,a.status==='submitted'?'Đã nộp':'Đang làm',ui.score(a.score),
          button(a.status==='submitted'?'Xem lại':'Tiếp tục',()=>navigate('practice',{attemptId:a.id}))]),'Bạn chưa có lượt luyện tập.')),
        card('Lịch kiểm tra',assessment)));
  });
})();
