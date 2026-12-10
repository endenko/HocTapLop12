(() => {
  'use strict';
  const LQ=window.LQ;
  const competencies=['NLa','NLb','NLc','NLd','NLe'],levels=['NB','TH','VD'];
  function percent(row,ui) {
    return row?.total?ui.score(100*row.correct/row.total)+'% ('+row.correct+'/'+row.total+')'+(row.total<3?' · ít dữ liệu':''):'—';
  }
  LQ.mountPracticeResults=async ({root,user,ui,api,navigate,params}) => {
    const {el,card,button,table}=ui,grade=ui.grade(user);
    const [{lessons},data]=await Promise.all([api('getLessons',{grade}),api('getPracticeResults',{grade,lessonId:params.lessonId||undefined})]);
    const selector=ui.select('lessonId',[['','Tất cả bài học'],...lessons.map(l => [l.id,'Bài '+l.number+' · '+l.title])],params.lessonId||'');
    selector.onchange=() => navigate('results',{tab:'practice',lessonId:selector.value||undefined});
    const stats=data.assessment.competencies || {}, matrix=data.assessment.matrix || {};
    const present=competencies.filter(k => stats[k]?.total>0);
    const history=table(['Bài luyện','Thời điểm','Trạng thái','Điểm / 10','Chi tiết'],data.attempts.map(a => [a.title,
      ui.date(a.finishedAt||a.startedAt),a.status==='active'?'Đang làm':'Đã nộp',ui.score(a.score),
      button(a.status==='active'?'Tiếp tục':'Xem lại',() => navigate('practice',{attemptId:a.id}))]),'Chưa có lượt luyện trong phạm vi này.');
    const shared=LQ.charts;
    const chart=present.length && shared?.renderRadar?el('div',{class:'assessment-charts'}):null;
    const matrixRoot=present.length && shared?.renderMatrix?el('div'):null;
    const rows=competencies.map(k => [k,percent(stats[k],ui),...levels.map(l => percent(matrix[k]?.[l],ui))]);
    root.replaceChildren(ui.field('Lọc theo bài',selector),
      el('div',{class:'cards'},ui.metric('Lượt đã nộp',data.summary.completed),ui.metric('Bài đã luyện',data.summary.lessons),ui.metric('Điểm trung bình theo bài',ui.score(data.summary.average))),
      card('Lịch sử luyện tập',history),
      card('Năng lực theo bài',el('p',{class:'hint'},'Mỗi bài lấy lượt nộp gần nhất. Lượt theo chủ đề có lịch sử riêng.'),
        chart,matrixRoot || (present.length?table(['Năng lực','Tổng','Nhận biết','Thông hiểu','Vận dụng'],rows):ui.empty('Chưa có đơn vị câu hỏi được gắn nhãn năng lực trong các lượt theo bài.')),
        table(['Mức độ','Tỷ lệ đúng'],levels.map(l => [l,percent(data.assessment.levels?.[l],ui)]))),
      card('Gợi ý ôn tập',data.reviewSuggestions.length?table(['Bài cần ôn','Số ý sai','Ôn tập'],data.reviewSuggestions.map(s => [s.title,s.wrong,
        button('Xem bài',() => navigate('lessons',{lessonId:s.lessonId}))])):ui.empty('Chưa có câu sai từ các lượt gần nhất theo bài.')));
    if (chart && shared?.renderRadar) shared.renderRadar(chart,data.assessment);
    if (matrixRoot) shared.renderMatrix(matrixRoot,data.assessment);
    if (data.topicResults?.length) root.append(card('Lượt gần nhất theo chủ đề',table(['Chủ đề','Điểm / 10'],data.topicResults.map(a => [a.title,ui.score(a.score)]))));
  };
})();
