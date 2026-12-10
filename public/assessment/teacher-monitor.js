(() => {
  'use strict';
  const LQ=window.LQ;
  async function mountTeacherMonitor({api,root,ui,navigate,params}) {
    const {el,button,field,input,card,table}=ui,{badge}=LQ.assessment;
    const roomId=params.roomId,screen=el('div',{class:'stack'}),warning=el('p',{class:'hint',role:'status'});
    let stopped=false,loading=false;
    root.classList.add('assessment-page');
    root.replaceChildren(button('Về danh sách phòng',()=>navigate('rooms')),screen,warning);
    function operation(label,action,userId,extra=[]) {
      const dialog=ui.modal(label,ui.form(label,async data=>{
        await api(action,{roomId,userId,...data,minutes:data.minutes==null?undefined:Number(data.minutes)});
        dialog.close();await refresh(true);
      },extra,field('Lý do',input('reason',{required:true,maxlength:300}))));
    }
    const run=(action,data={})=>async()=>{await api(action,{roomId,...data});await refresh(true);};
    function draw({room,students,events}) {
      const active=room.status==='active',waiting=room.status==='waiting';
      screen.replaceChildren(card(room.title,el('div',{class:'row push'},el('p',{class:'muted'},
        room.className+' · '+ui.date(room.startsAt)+' đến '+ui.date(room.endsAt)+' · Đề v'+room.examVersion),badge(room.status)),
        el('div',{class:'row'},
          room.status==='scheduled'&&button('Mở phòng chờ',run('openWaiting'),'primary'),
          waiting&&button('Bắt đầu thi',run('startRoom'),'primary'),
          active&&button('Kết thúc ngay',()=>operation('Kết thúc phòng','finishRoom')),
          ['scheduled','waiting','active'].includes(room.status)&&button('Hủy phòng',()=>operation('Hủy phòng','cancelRoom'),'danger'),
          ['finished','published'].includes(room.status)&&button('Mở bảng điểm',()=>navigate('reports',{roomId}),'primary'))),
      card('Học sinh',el('p',{class:'hint'},'Cảnh báo chuyển tab và thoát toàn màn hình cần giáo viên xác minh.'),
        table(['Học sinh','Trạng thái','Tiến độ','Cảnh báo','Hạn nộp','Thao tác'],students.map(s=>[
          s.name,s.locked?'Đã khóa tài khoản':badge(s.status),s.answered+'/'+s.total,s.violations?
            button(String(s.violations),()=>ui.modal('Cảnh báo của '+s.name,table(['Thời điểm','Tín hiệu'],
              s.alerts.map(v=>[ui.date(v.at),v.type==='visibility'?'Chuyển tab':'Thoát toàn màn hình'])))):'0',
          ui.date(s.deadlineAt),el('div',{class:'row'},
            !s.locked&&s.status==='pending'&&(waiting||active)&&button('Duyệt',run('approveStudent',{userId:s.id}),'primary'),
            !s.locked&&['active','approved'].includes(s.status)&&(waiting||active)&&button('Bù giờ',()=>operation('Bù thời gian','extendAttempt',s.id,
              [field('Số phút',input('minutes',{required:true,min:1,max:120,type:'number',value:5}))])),
            !s.locked&&s.status==='active'&&active&&button('Cho đổi máy',()=>operation('Cho đổi máy','transferSession',s.id)))
        ]))),
      card('Nhật ký phòng',table(['Thời điểm','Sự kiện','Học sinh','Lý do'],[
        ...events.map(log=>[log.at,log,students.find(s=>s.id===log.userId)?.name]),
        ...students.flatMap(s=>s.incidents.map(log=>[log.at,log,s.name]))
      ].sort(([a],[b])=>b-a).slice(0,100).map(([at,log,name])=>[
        ui.date(at),({openWaiting:'Mở phòng chờ',startRoom:'Bắt đầu',finishRoom:'Kết thúc',finishExpired:'Hết giờ',
          cancelRoom:'Hủy phòng',approveStudent:'Duyệt',extend:'Bù '+log.minutes+' phút',transfer:'Đổi máy',
          publishResults:'Công bố',answerVisibility:'Đổi quyền xem đáp án'})[log.type]??log.type,name,log.reason]))));
    }
    async function refresh(force=false) {
      if (stopped || loading || (!force && screen.contains(document.activeElement))) return;
      loading=true;
      try {const data=await api('getRoomMonitor',{roomId});if (!stopped) {draw(data);warning.textContent='';}}
      catch(e) {if (force) throw e;warning.textContent='Chưa cập nhật được phòng. Đang thử lại.';}
      finally {loading=false;}
    }
    await refresh(true);
    const timer=setInterval(()=>refresh(),4500);
    return ()=>{stopped=true;clearInterval(timer);};
  }
  LQ.registerPage('teacher','monitor',mountTeacherMonitor);
})();
