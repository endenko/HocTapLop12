(() => {
  'use strict';
  const LQ=window.LQ;
  const answerText=(u,v) => v==null?'Bỏ trống':u.type==='tf'?(v?'Đúng':'Sai'):u.options?.[v]??String(v);
  function reviewPage(data,ui,navigate) {
    const {el,card,button}=ui;
    const rows=data.review.map(u => el('details',{class:'review-item'},el('summary',{},el('span',{class:u.correct?'badge':'badge warn'},u.correct?'Đúng':'Cần ôn'), ' ',u.question || u.questionId),
      el('p',{},'Bạn chọn: '+answerText(u,u.selected)),el('p',{},'Đáp án: '+answerText(u,u.answer)),u.explanation?el('p',{class:'hint'},u.explanation):null));
    return [card('Đã nộp bài luyện',el('div',{class:'finish-score'},ui.score(data.result.score)+' / 10'),
      el('p',{class:'muted'},'Điểm gốc '+ui.score(data.result.raw)+' / '+ui.score(data.result.max)),
      el('div',{class:'row'},button('Luyện lại',() => navigate('practice',data.lessonId?{lessonId:data.lessonId}:data.topic?{topic:data.topic}:{}),'primary'),
        button('Xem lịch sử',() => navigate('results')))),card('Đáp án và lời giải',rows)];
  }
  LQ.registerPage('student','practice',async ctx => {
    const {root,ui,api,navigate,user,params}=ctx, {el,card,button}=ui, grade=ui.grade(user);
    root.classList.add('learning-page');
    if (!params.attemptId) {
      const [catalog,results]=await Promise.all([api('getLessons',{grade}),api('getPracticeResults',{grade})]);
      const mode=ui.select('mode',[['lesson','Theo bài học'],['topic','Theo chủ đề']],params.topic?'topic':'lesson');
      const target=ui.select('target',[]);
      function fill() {
        const topic=mode.value==='topic';
        const rows=topic?Object.entries(catalog.topics).map(([k,v]) => [k,k+' · '+v]):catalog.lessons.map(l => [l.id,'Bài '+l.number+' · '+l.title]);
        target.replaceChildren(...rows.map(([id,text]) => el('option',{value:id},text)));
        const initial=topic?params.topic:params.lessonId;if (initial && rows.some(r => String(r[0])===String(initial))) target.value=initial;
      }
      mode.onchange=fill;fill();
      let requestId=crypto.randomUUID();target.onchange=() => {requestId=crypto.randomUUID();};
      mode.addEventListener('change',() => {requestId=crypto.randomUUID();});
      const form=ui.form('Bắt đầu luyện tập',async () => {
        const scope=mode.value==='topic'?{topic:target.value}:{lessonId:Number(target.value)};
        const data=await api('startPractice',{grade,...scope,requestId});navigate('practice',{attemptId:data.attemptId});
      },ui.field('Phạm vi luyện',mode),ui.field('Bài học hoặc chủ đề',target));
      const active=results.attempts.filter(a => a.status==='active');
      root.replaceChildren(card('Chọn bài luyện',form));
      if (active.length) root.append(card('Đang làm',ui.table(['Bài luyện','Mở'],active.map(a => [a.title,button('Tiếp tục',() => navigate('practice',{attemptId:a.id}))]))));
      return;
    }
    let doc=await api('getPracticeAttempt',{attemptId:params.attemptId});
    if (doc.status==='submitted') {root.replaceChildren(...reviewPage(doc,ui,navigate));return;}
    let index=0, busy=false;
    function draw() {
      const q=doc.questions[index], chosen=doc.answers[q.id],status=el('small',{class:'hint',role:'status'});
      const form=el('fieldset',{class:'options'},el('legend',{},q.type==='mcq'?q.question:q.scenario));
      async function save(value) {
        if (busy) return;
        busy=true;form.disabled=true;status.textContent='Đang lưu…';
        try {
          const res=await api('savePracticeAnswer',{attemptId:doc.attemptId,questionId:q.id,value,revision:doc.revision});
          doc.revision=res.revision;doc.answers[q.id]=q.type==='tf'?{...doc.answers[q.id],...value}:value;status.textContent='Đã lưu.';
        } catch(error) {
          if (error.status===409) {await LQ.router.render();ui.toast('Dữ liệu đã thay đổi. Đã tải lại lượt luyện.','bad');}
          else {draw();ui.toast('Chưa lưu được lựa chọn. '+error.message,'bad');}
        } finally {busy=false;form.disabled=false;}
      }
      function option(label,name,checked,value) {
        const input=el('input',{type:'radio',name,checked});input.addEventListener('change',() => save(value));
        return el('label',{class:'option'},input,el('span',{},label));
      }
      if (q.type==='mcq') {
        q.options.forEach(o => form.append(option(o.text,q.id,chosen===o.value,o.value)));
      } else {
        q.statements.forEach(s => form.append(el('div',{class:'tf-part'},el('p',{},s.label+') '+s.text),
          el('div',{class:'row'},option('Đúng',q.id+s.label,chosen?.[s.label]===true,{[s.label]:true}),
            option('Sai',q.id+s.label,chosen?.[s.label]===false,{[s.label]:false})))));
      }
      const step=k => {if (!busy) {index=k;draw();}};
      const previous=button('Câu trước',() => step(index-1));previous.disabled=index===0;
      const next=button('Câu sau',() => step(index+1));next.disabled=index===doc.questions.length-1;
      const submit=button('Nộp bài luyện',async () => {
        if (busy) {ui.toast('Đang lưu đáp án. Hãy chờ xác nhận.');return;}
        if (!ui.confirm('Nộp bài luyện? Các câu bỏ trống được tính là sai.')) return;
        busy=true;form.disabled=true;
        try {
          const result=await api('submitPractice',{attemptId:doc.attemptId,revision:doc.revision});
          root.replaceChildren(...reviewPage({...result,lessonId:doc.lessonId,topic:doc.topic},ui,navigate));
        } catch(error) {if(error.status===409) await LQ.router.render();throw error;}
        finally {busy=false;form.disabled=false;}
      },'primary');
      root.replaceChildren(card(doc.title,el('div',{class:'row push'},el('span',{class:'badge'},'Câu '+(index+1)+' / '+doc.questions.length),status),
        form,el('div',{class:'row push'},el('div',{class:'row'},previous,next),submit)));
    }
    draw();
  });
})();
