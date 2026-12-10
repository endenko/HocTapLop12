(() => {
  'use strict';
  window.LQ.registerPage('teacher','overview',async ({root,api,ui,navigate}) => {
    const {classes}=await api('listClasses');
    const counts=await Promise.all(classes.map(c => api('listClassStudents',{classId:c.id}).then(r => r.students.length)));
    root.classList.add('management-page');
    root.replaceChildren(ui.el('div',{class:'cards'},ui.metric('Lớp phụ trách',classes.length),ui.metric('Tổng học sinh',counts.reduce((a,b) => a+b,0))),
      ui.card('Lớp của tôi',ui.table(['Lớp','Sĩ số','Danh sách'],classes.map((c,i) => [c.name,counts[i],ui.button('Mở lớp',() => navigate('classes',{classId:c.id}))]))),
      ui.card('Kiểm tra',await window.LQ.summaryContent(ui)));
  });
  window.LQ.summaryContent=async function(ui) {
    const data=await window.LQ.examSummary();
    if (!data) return ui.empty('Lịch và kết quả kiểm tra sẽ xuất hiện khi ghép mô-đun thi chính thức.');
    const rows=data.rooms || [], recent=data.recentResults || [];
    return ui.el('div',{class:'stack'},ui.table(['Phòng','Bắt đầu','Trạng thái'],rows.map(r => [r.title,ui.date(r.startsAt),r.status]),'Chưa có lịch kiểm tra.'),
      recent.length?ui.table(['Kết quả gần đây','Điểm'],recent.map(r => [r.title || r.roomTitle || 'Bài kiểm tra',ui.score(r.score)])):null);
  };
})();
