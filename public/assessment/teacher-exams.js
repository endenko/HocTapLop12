(() => {
  'use strict';
  const LQ=window.LQ;
  const template='/assessment/templates/exam-template.docx';
  const levels=['NB','TH','VD'], competencies=['NLa','NLb','NLc','NLd','NLe'];
  const make=(type,id)=>type==='mcq'
    ? {id,type,question:'',options:['','','',''],answer:0,level:'NB',competency:null,score:.25,topic:null,lesson:null}
    : {id,type,scenario:'',statements:[...'abcd'].map(label=>({label,text:'',answer:null,level:'NB',competency:null})),score:1,topic:null,lesson:null};
  async function mountTeacherExams(ctx) {
    const {ui,root,user,api,navigate,params}=ctx,{el,button,field,input,card,table}=ui;
    const {exams}=await api('listExams');
    const tab=params.tab??'mine',titles={mine:'Đề của tôi',shared:'Được chia sẻ',draft:'Bản nháp'};
    const current=exams.filter(exam=>tab==='shared'?exam.ownerId!==user.id:
      exam.ownerId===user.id && (tab!=='draft' || exam.status==='draft'));
    const area=el('div',{class:'stack assessment-editor'});
    function preview(exam) {
      const questions=el('div',{class:'stack'},exam.questions.map((q,i)=>el('details',{},
        el('summary',{},'Câu '+(i+1)+' · '+ui.score(q.score)+' điểm'),el('p',{},q.question??q.scenario),
        el('ol',{type:q.type==='mcq'?'A':'a'},(q.options??q.statements).map((item,index)=>el('li',{},
          typeof item==='string'?(index===q.answer?'✓ ':'')+item:item.text+' ['+(item.answer?'Đ':'S')+']'))))));
      ui.modal(exam.title,questions);
    }
    async function share(exam) {
      const {teachers}=await api('listTeachers'),checks=[];
      const form=ui.form('Lưu chia sẻ',async()=>{
        await api('shareExam',{examId:exam.id,version:exam.version,teacherIds:checks.filter(x=>x.checked).map(x=>x.value)});
        ui.toast('Đã cập nhật quyền sử dụng đề.');navigate('exams',{tab});
      },teachers.filter(t=>t.id!==user.id).map(t=>{
        const checkbox=input('teachers',{type:'checkbox',value:t.id,checked:exam.sharedTeacherIds.includes(t.id)});
        checks.push(checkbox);return el('label',{class:'assessment-check'},checkbox,t.name);
      }));
      ui.modal('Chia sẻ đề',form);
    }
    function editor(exam={},imported=null) {
      let questions=structuredClone(exam.questions??imported?.questions??[]);
      const title=input('title',{required:true,maxlength:150,value:exam.title??''});
      const grade=ui.select('grade',[['','Chọn khối'],[10,'Khối 10'],[11,'Khối 11'],[12,'Khối 12']],exam.grade??'');
      grade.required=true;
      const list=el('div',{class:'stack'}),totals=el('p',{class:'hint',role:'status'});
      const errors=imported?.errors?.length?card('Lỗi cần sửa',table(['Phần','Câu','Ý','Đoạn Word','Thông báo'],
        imported.errors.map(e=>[e.section,e.question,e.label,e.paragraph,e.message]))):null;
      const updateTotal=()=>{totals.textContent=questions.length+' câu · '+ui.score(questions.reduce((sum,q)=>sum+(q.score??0),0))+' / 10 điểm';};
      function dynamic(control,action) {control.addEventListener('input',()=>action(control.value));return control;}
      const text=(label,value,callback)=>field(label,dynamic(el('textarea',{rows:2,required:true},value??''),callback));
      const short=(label,value,callback)=>field(label,dynamic(input('',{required:true,value:value??''}),callback));
      const choose=(name,label,rows,value,callback)=>field(label,dynamic(ui.select(name,rows,value),callback));
      function tags(q,key) {
        return el('div',{class:'assessment-fields'},
          choose(key+'level','Mức độ',[['','Chọn mức độ'],...levels.map(v=>[v,v])],q.level??'',v=>{q.level=v;}),
          choose(key+'nl','Năng lực',[['','Chọn năng lực'],...competencies.map(v=>[v,v])],q.competency??'',v=>{q.competency=v||null;}));
      }
      function draw() {
        updateTotal();
        list.replaceChildren(...questions.map((q,i)=>{
          const key=q.id+'-'+i;
          const body=q.type==='mcq'
            ? [text('Nội dung',q.question,v=>{q.question=v;}),el('div',{class:'assessment-fields'},
              ...q.options.map((option,k)=>short('Phương án '+'ABCD'[k],option,v=>{q.options[k]=v;}))),
              choose(key+'answer','Đáp án đúng',[['','Chọn đáp án'],...[...'ABCD'].map((v,k)=>[k,v])],q.answer??'',v=>{q.answer=v===''?null:Number(v);}),tags(q,key)]
            : [text('Tình huống',q.scenario,v=>{q.scenario=v;}),q.statements.map(s=>el('fieldset',{class:'assessment-statement'},
              el('legend',{},'Ý '+s.label),text('Nhận định',s.text,v=>{s.text=v;}),
              choose(key+s.label,'Đáp án',[['','Chọn Đ/S'],[true,'Đúng'],[false,'Sai']],s.answer??'',v=>{s.answer=v===''?null:v==='true';}),tags(s,key+s.label)))];
          return el('details',{class:'assessment-item',open:i===questions.length-1},el('summary',{},'Câu '+(i+1)+' · '+(q.type==='mcq'?'Trắc nghiệm':'Đúng/sai')),
            el('div',{class:'stack'},body,el('div',{class:'assessment-fields'},
              field('Điểm',dynamic(input('',{type:'number',min:.01,max:10,step:'any',required:true,value:q.score??''}),v=>{q.score=v?Number(v):null;updateTotal();})),
              field('Chủ đề (tùy chọn)',dynamic(input('',{value:q.topic??'',maxlength:10}),v=>{q.topic=v.trim()||null;})),
              field('ID bài học (tùy chọn)',dynamic(input('',{value:q.lesson??'',type:'number',min:1}),v=>{q.lesson=v?Number(v):null;}))),
            button('Xóa câu',()=>{questions.splice(i,1);draw();},'danger')));
        }));
      }
      const append=type=>{questions.push(make(type,crypto.randomUUID()));draw();};
      const form=ui.form('Lưu đề',async data=>{
        const saved=await api('saveExam',{...data,grade:Number(data.grade),kind:'official',
          examId:exam.id,version:exam.version,questions});
        ui.toast(saved.exam.status==='published'?'Đã lưu phiên bản đề mới.':'Đã lưu bản nháp.');
        area.replaceChildren();await navigate('exams',{tab:saved.exam.status==='published'?'mine':'draft'});
      },el('div',{class:'assessment-fields'},field('Tên đề',title),field('Khối',grade)),
      totals,list,el('div',{class:'row'},button('Thêm câu trắc nghiệm',()=>append('mcq')),button('Thêm câu đúng/sai',()=>append('tf'))));
      form.addEventListener('invalid',event=>{const details=event.target.closest('details');if (details) details.open=true;},true);
      draw();
      area.replaceChildren(...(errors?[errors]:[]),card(exam.id?'Chỉnh sửa đề':'Đề mới',
        el('p',{class:'hint'},exam.status==='published'?'Lưu thay đổi sẽ tạo phiên bản đề mới. Các phòng giữ phiên bản đã chọn.':'Đề cần đủ hai phần, tổng 10 điểm và có nhãn năng lực để phát hành.'),
        form,button('Đóng trình sửa',()=>area.replaceChildren())));
      area.scrollIntoView({block:'nearest'});
    }
    const picker=input('word',{type:'file',accept:'.docx',required:true});
    const upload=ui.form('Đọc đề Word',async()=>{
      const file=picker.files?.[0];if (!file || file.size>1048576) throw Error('Chọn tệp .docx tối đa 1 MiB.');
      const base64=await new Promise((resolve,reject)=>{
        const reader=new FileReader();reader.onerror=reject;reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.readAsDataURL(file);
      });
      const imported=await api('importExamWord',{fileName:file.name,fileBase64:base64});editor({},imported);
    },field('Đề Word (.docx)',picker));
    const rows=current.map(exam=>{
      const owned=exam.ownerId===user.id,allowed=owned && exam.status!=='archived';
      const open=async()=> (await api('getExam',{examId:exam.id})).exam;
      return [exam.title,exam.grade,({draft:'Bản nháp',published:'Đã phát hành',archived:'Đã lưu trữ'})[exam.status],
        'v'+exam.examVersion,el('div',{class:'row'},button('Xem đề',async()=>preview(await open())),
          allowed&&button('Sửa',async()=>editor(await open())),
          allowed&&exam.status==='draft'&&button('Phát hành',async()=>{
            await api('publishExam',{examId:exam.id,version:exam.version});ui.toast('Đã phát hành đề.');navigate('exams',{tab:'mine'});
          },'primary'),
          allowed&&exam.status==='published'&&button('Chia sẻ',()=>share(exam)),
          allowed&&button('Lưu trữ',async()=>{
            if (!ui.confirm('Lưu trữ đề này? Phòng chưa bắt đầu sẽ không mở được với đề đã lưu trữ.')) return;
            await api('archiveExam',{examId:exam.id,version:exam.version});navigate('exams',{tab});
          }))];
    });
    root.classList.add('assessment-page');
    root.replaceChildren(card('Nhập đề',el('div',{class:'row push'},el('a',{href:template,download:'exam-template.docx',class:'btn'},'Tải mẫu Word'),
      button('Soạn đề mới',()=>editor())),upload),area,
      card('Kho đề',el('div',{class:'tabs'},Object.entries(titles).map(([key,label])=>{
        const b=button(label,()=>navigate('exams',{tab:key}));b.setAttribute('aria-pressed',String(key===tab));return b;
      })),table(['Tên đề','Khối','Trạng thái','Phiên bản','Thao tác'],rows,'Chưa có đề trong mục này.')));
  }
  LQ.registerPage('teacher','exams',mountTeacherExams);
})();
