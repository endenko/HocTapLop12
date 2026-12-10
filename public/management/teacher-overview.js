(() => {
  'use strict';
  const LQ=window.LQ;
  LQ.registerPage('teacher','overview',async ({root,api,ui,navigate,user}) => {
    const {el,card,button,table}=ui;
    const [{classes},assessment]=await Promise.all([api('listClasses'),LQ.summaryContent({ui,user})]);
    const counts=await Promise.all(classes.map(c=>api('listClassStudents',{classId:c.id}).then(r=>r.students.length)));
    root.classList.add('management-page');
    root.replaceChildren(
      el('section',{class:'workspace-intro'},el('div',{class:'stack'},
        el('h2',{},'Lớp học và kiểm tra'),el('p',{},'Quản lý học liệu, chuẩn bị đề và theo dõi phòng thi của các lớp bạn phụ trách.')),
        el('div',{class:'row'},button('Mở ngân hàng đề',()=>navigate('exams'),'primary'),button('Xem phòng thi',()=>navigate('rooms')))),
      el('div',{class:'cards overview-metrics'},ui.metric('Lớp phụ trách',classes.length),ui.metric('Tổng học sinh',counts.reduce((a,b)=>a+b,0))),
      el('div',{class:'overview-columns'},
        card('Lớp của tôi',table(['Lớp','Sĩ số','Danh sách'],classes.map((c,i)=>[c.name,counts[i],
          button('Mở lớp',()=>navigate('classes',{classId:c.id}))]),'Chưa có lớp được phân công.')),
        card('Lịch kiểm tra',assessment)));
  });
  LQ.summaryContent=async function({ui,user}) {
    const {el,empty}=ui;
    const data=await LQ.examSummary(),rooms=data?.rooms??[],recent=data?.recentResults??[];
    const status={scheduled:'Đã lên lịch',waiting:'Đang chờ',active:'Đang thi'};
    const teacher=user.role==='teacher';
    const route=teacher?'rooms':'exams';
    const roomRows=rooms.slice(0,4).map(room=>el('li',{class:'workspace-list-item'},
      el('div',{},el('strong',{},room.title),el('p',{class:'hint'},ui.date(room.startsAt)+' · '+room.className)),
      LQ.assessment?.badge(room.status)??el('span',{class:'badge'},status[room.status]??room.status)));
    const scores=recent.length?el('section',{},el('h3',{},'Điểm đã công bố'),
      el('ul',{class:'workspace-list'},recent.slice(0,3).map(r=>el('li',{class:'workspace-list-item'},
        el('a',{href:'#results?tab=official&roomId='+encodeURIComponent(r.roomId)+'&attemptId='+encodeURIComponent(r.id)},r.title),
        el('strong',{class:'workspace-list-score'},ui.score(r.score)+'/10'))))):null;
    return el('div',{class:'stack'},roomRows.length?el('ul',{class:'workspace-list'},roomRows):empty('Chưa có lịch kiểm tra sắp tới.'),
      el('a',{class:'workspace-link',href:'#'+route},teacher?'Đến phòng kiểm tra':'Xem lịch của lớp'),scores);
  };
})();
