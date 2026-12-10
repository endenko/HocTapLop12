(() => {
  'use strict';
  const LQ=window.LQ;
  async function mountStudentAttempt({root,ui,api,navigate,params}) {
    const {el,button,card}=ui;
    let state;
    try {
      state=params.attemptId?await api('resumeExam',{attemptId:params.attemptId}):await api('startExam',{roomId:params.roomId});
    } catch (error) {
      root.replaceChildren(card('Không thể mở bài',el('p',{class:'error',role:'alert'},error.message),
        button('Về phòng kiểm tra',()=>navigate('exams'))));return;
    }
    const attemptId=state.attemptId;
    if (!params.attemptId && attemptId) history.replaceState(null,'','#attempt?attemptId='+encodeURIComponent(attemptId));
    const pending=new Map(),alerts=new Set();
    let offset=Date.now()-(state.serverNow??Date.now()),index=0,busy=false,dead=false,disposed=false,conflicted=false,full=false;
    let lastSync=Date.now(),timer;
    const questionArea=el('div',{class:'stack'}),nav=el('div',{class:'assessment-question-nav','aria-label':'Điều hướng câu hỏi'}),
      clock=el('span',{class:'assessment-clock',role:'timer'}),saveStatus=el('p',{class:'hint',role:'status'}),
      tools=el('div',{class:'row'}),progress=el('p',{class:'hint'}),syncButton=button('Gửi lại đáp án chưa lưu',async()=>{
        conflicted=false;await flush();
      });
    const remaining=()=>Math.max(0,state.deadlineAt-(Date.now()-offset));
    const effective=q=>pending.has(q.id)?(q.type==='tf'?{...state.answers[q.id],...pending.get(q.id)}:pending.get(q.id)):state.answers[q.id];
    const complete=q=>q.type==='mcq'?effective(q)!=null:q.statements.every(s=>effective(q)?.[s.label]!=null);
    const currentStatus=message=>{saveStatus.textContent=message;};
    function result() {
      pending.clear();alerts.clear();clearInterval(timer);
      root.replaceChildren(card(state.cancelled?'Phòng thi đã hủy':'Đã nộp bài',
        el('p',{},state.cancelled?'Liên hệ giáo viên phụ trách để biết lịch kiểm tra tiếp theo.':
          'Điểm sẽ xuất hiện trong mục Kết quả khi giáo viên công bố.'),
        button('Về danh sách kiểm tra',()=>navigate('exams'),'primary')));
    }
    if (state.submitted || state.cancelled) {result();return;}
    function drawNav() {
      progress.textContent=state.questions.filter(complete).length+' / '+state.questions.length+' câu đã trả lời';
      const focused=document.activeElement;
      if (nav.childElementCount===state.questions.length) {
        [...nav.children].forEach((b,i)=>{
          const answered=complete(state.questions[i]);
          b.dataset.answered=String(answered);b.setAttribute('aria-current',i===index?'step':'false');
          b.setAttribute('aria-label','Câu '+(i+1)+(answered?', đã trả lời':''));
        });return;
      }
      nav.replaceChildren(...state.questions.map((q,i)=>{
        const b=button(String(i+1),()=>select(i,true));b.dataset.answered=String(complete(q));return b;
      }));
      if (focused===document.body) nav.firstElementChild?.setAttribute('aria-current','step');
      drawNav();
    }
    function change(q,value) {
      if (dead || !remaining()) return;
      pending.set(q.id,q.type==='tf'?{...pending.get(q.id),...value}:value);
      currentStatus('Đang lưu…');drawNav();void flush();
    }
    function options(q) {
      const chosen=effective(q);
      if (q.type==='tf') return q.statements.map(s=>el('fieldset',{class:'assessment-statement'},el('legend',{},s.label+') '+s.text),
        el('div',{class:'row'},[true,false].map(v=>el('label',{class:'assessment-option'},
          el('input',{type:'radio',name:q.id+'-'+s.label,disabled:dead,checked:chosen?.[s.label]===v,onchange:()=>change(q,{[s.label]:v})}),v?'Đúng':'Sai')),
        button('Bỏ chọn ý '+s.label,()=>{change(q,{[s.label]:null});select(index);})) ));
      return el('fieldset',{class:'assessment-statement'},el('legend',{class:'assessment-sr-only'},'Phương án của câu '+(index+1)),
        q.options.map((o,i)=>el('label',{class:'assessment-option'},el('input',{type:'radio',name:q.id,disabled:dead,checked:chosen===o.value,
          onchange:()=>change(q,o.value)}),'ABCD'[i]+'. '+o.text)),
        button('Bỏ chọn',()=>{change(q,null);select(index);}));
    }
    function select(i,focus=false) {
      index=i;const q=state.questions[i],heading=el('h2',{tabindex:-1},'Câu '+(i+1)+' / '+state.questions.length);
      questionArea.replaceChildren(el('p',{class:'hint'},q.type==='mcq'?'Phần I · Trắc nghiệm':'Phần II · Đúng/Sai'),heading,
        el('p',{class:'assessment-question-text'},q.question??q.scenario),...([options(q)].flat()),
        el('div',{class:'row push'},i>0?button('Câu trước',()=>select(i-1,true)):el('span'),
          i+1<state.questions.length?button('Câu sau',()=>select(i+1,true),'primary'):el('span')));
      if (focus) heading.focus();
      drawNav();
    }
    function serverUpdate(response) {
      state.revision=response.revision??state.revision;state.deadlineAt=response.deadlineAt??state.deadlineAt;
      if (response.serverNow!=null) offset=Date.now()-response.serverNow;
    }
    async function refresh() {
      const fresh=await api('resumeExam',{attemptId});
      if (disposed) return;
      const redraw=state.revision!==fresh.revision || dead;
      state=fresh;lastSync=Date.now();
      if (state.submitted || state.cancelled) {result();return;}
      serverUpdate(fresh);dead=remaining()===0;if (redraw) select(index);
    }
    async function flush() {
      if (busy || disposed || conflicted || state.submitted || state.cancelled || !remaining()) return;
      busy=true;
      try {
        while (!disposed && pending.size && remaining()) {
          const [id,value]=pending.entries().next().value;
          const response=await api('saveAnswer',{attemptId,questionId:id,value,revision:state.revision});
          const q=state.questions.find(x=>x.id===id);
          state.answers[id]=q.type==='tf'?{...state.answers[id],...value}:value;
          if (pending.get(id)===value) pending.delete(id);
          serverUpdate(response);drawNav();
          currentStatus(pending.size?'Đang lưu…':'Đã lưu.');
        }
        if (!disposed && alerts.size && remaining()) {
          const type=alerts.values().next().value;
          const response=await api('reportViolation',{attemptId,type});
          alerts.delete(type);serverUpdate(response);
        }
      } catch (error) {
        if (disposed) return;
        if (error.status===409) {
          try {
            await refresh();
            if (!state.submitted && !state.cancelled) {
              conflicted=pending.size>0;syncButton.hidden=!conflicted;
              currentStatus(conflicted?'Đã tải bản lưu mới. Bấm gửi lại để áp dụng lựa chọn đang chờ.':'Đã đồng bộ bài làm.');
            }
          } catch (e) {conflicted=true;syncButton.hidden=true;currentStatus(e.message);}
        } else currentStatus('Chưa lưu được. Hệ thống sẽ thử lại khi có kết nối.');
      } finally {busy=false;}
    }
    async function tick() {
      if (disposed || state.submitted || state.cancelled) return;
      const seconds=Math.ceil(remaining()/1000);
      clock.textContent=seconds?Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'):'0:00';
      clock.dataset.urgent=String(seconds<=60);
      if (!seconds && !dead) {dead=true;select(index);currentStatus('Hết giờ. Đang kiểm tra tình trạng nộp trên máy chủ…');}
      if (busy) return;
      if (dead || !conflicted && !pending.size && Date.now()-lastSync>12000) {
        busy=true;try {await refresh();}
        catch(error){currentStatus(error.message);if (error.status===409) conflicted=true;}
        finally {busy=false;lastSync=Date.now();}
      } else if (pending.size || alerts.size) await flush();
    }
    function violation(type) {if (!dead && !disposed && !state.submitted && !state.cancelled) {alerts.add(type);void flush();}}
    const visibility=()=>{if (document.hidden) violation('visibility');};
    const fullscreen=()=>{if (!document.fullscreenElement && full) {full=false;violation('fullscreen');}};
    const beforeUnload=event=>{if (pending.size) {event.preventDefault();event.returnValue='';}};
    async function submit() {
      if (!ui.confirm('Nộp bài kiểm tra? Các đáp án đã lưu sẽ được chấm.')) return;
      if (busy) throw Error('Đang lưu đáp án. Vui lòng đợi xác nhận.');
      await flush();
      if (pending.size || conflicted) throw Error('Cần xử lý đáp án chưa lưu trước khi nộp.');
      if (state.submitted || state.cancelled) return;
      busy=true;
      try {
        const response=await api('submitExam',{attemptId});
        state=response;result();
      } finally {busy=false;}
    }
    syncButton.hidden=true;
    if (document.documentElement.requestFullscreen) tools.append(button('Toàn màn hình',async()=>{
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
      full=!!document.fullscreenElement;
    }));
    tools.append(button('Nộp bài',submit,'primary'));
    const leave=button('Về phòng',()=>{
      if ((pending.size||busy) && !ui.confirm('Có đáp án chưa xác nhận đã lưu. Em muốn rời trang?')) return;
      return navigate('exams');
    });
    root.classList.add('assessment-page','assessment-attempt');
    root.replaceChildren(card(state.title,el('div',{class:'row push'},progress,clock),el('div',{class:'row push'},leave,tools),
      el('div',{class:'row'},saveStatus,syncButton)),el('div',{class:'assessment-workspace'},card(null,questionArea),card('Câu hỏi',nav)));
    select(0);void tick();
    timer=setInterval(tick,1000);
    document.addEventListener('visibilitychange',visibility);
    document.addEventListener('fullscreenchange',fullscreen);
    window.addEventListener('beforeunload',beforeUnload);
    return ()=>{
      disposed=true;clearInterval(timer);
      document.removeEventListener('visibilitychange',visibility);document.removeEventListener('fullscreenchange',fullscreen);
      window.removeEventListener('beforeunload',beforeUnload);
      if (document.fullscreenElement && full) void document.exitFullscreen().catch(()=>{});
    };
  }
  LQ.registerPage('student','attempt',mountStudentAttempt);
})();
