(() => {
  'use strict';
  const LQ=window.LQ;
  async function mountTeacherRooms({ui,root,api,navigate}) {
    const {el,button,field,input,card,table}=ui,{badge,localDate,parseDate}=LQ.assessment;
    const [{rooms},{exams},{classes}]=await Promise.all([api('listExamRooms'),api('listExams'),api('listClasses')]);
    const usable=exams.filter(exam=>exam.status==='published');
    const compatible=usable.filter(exam=>classes.some(c=>ui.grade(c)===exam.grade));
    function showCode(joinCode,room) {
      const dialog=ui.modal('Mã vào phòng',el('p',{},'Gửi mã cho lớp '+room.className+' trước khi mở đề.'));
      dialog.querySelector('.stack').append(el('p',{class:'assessment-code'},joinCode),
        el('p',{class:'hint'},'Mã hiển thị sau khi tạo hoặc đổi. Nếu quên mã, giáo viên có thể tạo mã mới trước khi bắt đầu.'),
        button('Theo dõi phòng',()=>navigate('monitor',{roomId:room.id}),'primary'));
    }
    const current=Date.now(),nowMinute=Math.floor(current/60000)*60000;
    function form(room) {
      const exam=room&&usable.find(e=>e.id===room.examId);
      const replacement=room&&exam&&exam.examVersion!==room.examVersion;
      const scheduleFields=el('div',{class:'assessment-fields'},
        field('Giờ mở chờ (VN)',input('waitingAt',{type:'datetime-local',required:true,value:localDate(room?.waitingAt??nowMinute)})),
        field('Giờ bắt đầu (VN)',input('startsAt',{type:'datetime-local',required:true,value:localDate(room?.startsAt??(nowMinute+60000))})),
        field('Thời lượng (phút)',input('durationMinutes',{type:'number',required:true,min:1,max:240,value:room?.durationMinutes??45})));
      const examSelect=ui.select('examId',compatible.map(e=>[e.id,e.title+' · Khối '+e.grade+' · v'+e.examVersion]));
      const classSelect=ui.select('classId',[]);
      function setClasses() {
        const grade=compatible.find(e=>e.id===examSelect.value)?.grade;
        const matching=classes.filter(c=>ui.grade(c)===grade);
        classSelect.replaceChildren(...matching.map(c=>el('option',{value:c.id},c.name)));
      }
      if (!room) {
        setClasses();
        examSelect.addEventListener('change',setClasses);
      }
      const check=(name,label,checked)=>el('label',{class:'assessment-check'},input(name,{type:'checkbox',checked}),label);
      return ui.form(room?'Lưu phòng':'Tạo phòng',async data=>{
        const result=await api(room?'updateExamRoom':'createExamRoom',{roomId:room?.id,version:room?.version,
          examId:data.examId,classId:data.classId,waitingAt:parseDate(data.waitingAt),startsAt:parseDate(data.startsAt),
          durationMinutes:Number(data.durationMinutes),shuffleQuestions:!!data.shuffleQuestions,shuffleOptions:!!data.shuffleOptions,
          rotateCode:!!data.rotateCode,examVersion:data.refreshSnapshot?exam.examVersion:undefined});
        document.querySelector('dialog[open]')?.close();
        if (result.joinCode) showCode(result.joinCode,result.room);
        else {ui.toast('Đã lưu phòng.');await navigate('rooms');}
      },!room&&el('div',{class:'assessment-fields'},
        field('Đề đã phát hành',examSelect),field('Lớp dự thi',classSelect)),scheduleFields,
      check('shuffleQuestions','Đảo câu trong từng phần',room?.shuffleQuestions??true),
      check('shuffleOptions','Đảo phương án trắc nghiệm',room?.shuffleOptions??true),
      room&&check('rotateCode','Tạo mã vào phòng mới',false),
      replacement&&check('refreshSnapshot','Đổi đề của phòng từ v'+room.examVersion+' sang v'+exam.examVersion,false));
    }
    root.classList.add('assessment-page');
    root.replaceChildren(card('Lên lịch kiểm tra',compatible.length?form():el('div',{class:'stack'},
      ui.empty('Cần lớp được phân công và đề đã phát hành cùng khối.'),button('Mở kho đề',()=>navigate('exams')))),
    card('Phòng của tôi',table(['Phòng thi','Lớp','Bắt đầu (VN)','Kết thúc (VN)','Trạng thái','Thao tác'],rooms.map(room=>[
      room.title,room.className,ui.date(room.startsAt),ui.date(room.endsAt),badge(room.status),
      el('div',{class:'row'},button('Theo dõi',()=>navigate('monitor',{roomId:room.id})),
        ['scheduled','waiting'].includes(room.status)&&button('Chỉnh lịch',()=>ui.modal('Chỉnh lịch thi',form(room))),
        ['finished','published'].includes(room.status)&&button('Bảng điểm',()=>navigate('reports',{roomId:room.id})))
    ]),'Chưa có phòng thi.')));
  }
  LQ.registerPage('teacher','rooms',mountTeacherRooms);
})();
