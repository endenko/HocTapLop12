(() => {
  'use strict';
  const LQ=window.LQ;
  async function mountStudentExams({root,ui,api,navigate}) {
    const {el,card,table,button,field,input}=ui,{badge}=LQ.assessment;
    const view=el('div'),warning=el('p',{class:'hint',role:'status'}),message=el('p',{class:'hint',role:'status'});
    let stopped=false,loading=false;
    function draw(rooms) {
      view.replaceChildren(table(['Phòng kiểm tra','Bắt đầu (VN)','Hạn nộp (VN)','Trạng thái','Thao tác'],rooms.map(room=>{
        const waiting=room.approvalStatus==='pending',approved=room.approvalStatus==='approved',done=room.myAttemptStatus==='submitted';
        const canStart=room.status==='active'&&approved&&room.serverNow<room.deadlineAt;
        const ongoing=room.myAttemptStatus==='active';
        return [room.title,ui.date(room.startsAt),ui.date(room.deadlineAt),el('div',{class:'row'},badge(room.status),
          waiting&&badge('pending'),approved&&badge('approved'),done&&badge('submitted')),
          room.status==='published'?button('Kết quả',()=>navigate('results',{tab:'official',roomId:room.id})):
          !done&&(ongoing||canStart)?button(ongoing?'Tiếp tục':'Vào làm bài',()=>navigate('attempt',ongoing?{attemptId:room.attemptId}:{roomId:room.id}),'primary'):'—'];
      }),'Chưa có lịch kiểm tra cho lớp của em.'));
    }
    async function refresh(force=false) {
      if (stopped || loading || (!force && view.contains(document.activeElement))) return;
      loading=true;
      try {const {rooms}=await api('listExamRooms');if (!stopped) {draw(rooms);warning.textContent='';}}
      catch(e) {if (force) throw e;warning.textContent='Đang kết nối lại để cập nhật phòng.';}
      finally {loading=false;}
    }
    const form=ui.form('Gửi yêu cầu vào phòng',async(data,form)=>{
      const response=await api('joinExamRoom',data);
      message.textContent=response.approvalStatus==='approved'?'Giáo viên đã duyệt.':'Đã gửi yêu cầu. Chờ giáo viên duyệt.';
      form.reset();await refresh(true);
    },field('Mã phòng',input('code',{required:true,maxlength:32,autocomplete:'off',autocapitalize:'characters'})));
    root.classList.add('assessment-page');
    root.replaceChildren(card('Vào phòng chờ',form,message),card('Lịch kiểm tra của lớp',view,warning));
    await refresh(true);
    const timer=setInterval(()=>refresh(),5000);
    return ()=>{stopped=true;clearInterval(timer);};
  }
  LQ.registerPage('student','exams',mountStudentExams);
})();
