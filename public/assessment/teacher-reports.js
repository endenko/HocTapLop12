(() => {
  'use strict';
  const LQ=window.LQ;
  async function mountTeacherReports({root,ui,api,navigate,params}) {
    const {el,button,field,table,card}=ui,{badge,chartGroup,review,download}=LQ.assessment;
    const {rooms}=await api('listExamRooms'),chosen=rooms.find(r=>r.id===params.roomId)??rooms[0];
    root.classList.add('assessment-page');
    if (!chosen) {root.replaceChildren(ui.empty('Chưa có phòng thi để xem báo cáo.'));return;}
    const selector=ui.select('roomId',rooms.map(r=>[r.id,r.title+' · '+r.className+' · '+ui.date(r.startsAt)]),chosen.id);
    selector.onchange=()=>navigate('reports',{roomId:selector.value});
    const {report}=await api('getExamReport',{roomId:chosen.id}),{room,students,summary,assessment}=report,roomId=room.id;
    const refresh=()=>navigate('reports',{roomId});
    const bars=el('div');LQ.charts.renderBars(bars,report.distribution);
    root.replaceChildren(field('Chọn phòng',selector),card(null,
      el('div',{class:'row push'},el('h2',{},room.title+' · '+room.className),badge(room.status)),
      el('div',{class:'row'},button('Theo dõi phòng',()=>navigate('monitor',{roomId})),button('Xuất Excel',async()=>{
        download(await api('exportExamReport',{roomId}));
      }),room.status==='finished'&&button('Công bố điểm',async()=>{
        if (!ui.confirm('Công bố điểm của phòng cho học sinh?')) return;
        await api('publishResults',{roomId});await refresh();
      },'primary'),room.status==='published'&&button(room.answersVisible?'Ẩn đáp án':'Mở xem đáp án',async()=>{
        await api('setAnswerVisibility',{roomId,visible:!room.answersVisible});await refresh();
      }))),
      el('div',{class:'cards'},ui.metric('Học sinh',summary.roster),ui.metric('Bài đã nộp',summary.submitted),
        ui.metric('Vắng / chưa làm',summary.absent),ui.metric('Điểm trung bình',ui.score(summary.average))),
      card('Bảng điểm',table(['Học sinh','Trạng thái','Điểm / 10','Nộp lúc (VN)','Bài làm'],students.map(row=>[
        row.name,badge(row.status),ui.score(row.score),ui.date(row.finishedAt),row.attemptId&&button('Xem bài',async()=>{
          const {attempt}=await api('getAttemptDetail',{attemptId:row.attemptId});
          ui.modal(row.name+' · '+ui.score(attempt.score)+' / 10',review(attempt.units));
        })
      ]))),card('Phân bố điểm',bars),card('Radar và ma trận năng lực',chartGroup(assessment)));
  }
  LQ.registerPage('teacher','reports',mountTeacherReports);
})();
