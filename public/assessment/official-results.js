(() => {
  'use strict';
  const LQ=window.LQ;
  LQ.mountOfficialResults=async ({root,ui,api,navigate,params})=>{
    const {el,button,table,card}=ui,{chartGroup,review}=LQ.assessment;
    const from=params.from?Date.parse(params.from+'T00:00:00+07:00'):undefined;
    const to=params.to?Date.parse(params.to+'T00:00:00+07:00')+86400000:undefined;
    if (Number.isNaN(from) || Number.isNaN(to)) throw Error('Ngày lọc kết quả không hợp lệ.');
    const {results,assessment}=await api('getMyOfficialResults',{roomId:params.roomId,from,to});
    const selected=results.find(r=>r.id===params.attemptId);
    root.classList.add('assessment-page');
    if (selected) {
      root.replaceChildren(button('Về kết quả kiểm tra',()=>navigate('results',{tab:'official'})),card(selected.title,
        el('div',{class:'row push'},el('strong',{class:'assessment-score'},ui.score(selected.score)+' / 10'),el('p',{class:'muted'},ui.date(selected.finishedAt))),
        chartGroup(selected.assessment),selected.units?review(selected.units):ui.empty('Giáo viên chưa mở xem đáp án.')),
        selected.reviewSuggestions.length?card('Gợi ý ôn tập',table(['Bài học','Số ý sai',''],selected.reviewSuggestions.map(r=>[
          r.title,r.wrong,button('Xem bài',()=>navigate('lessons',{lessonId:r.lessonId}))
        ]))):el('div'));
      return;
    }
    const filters=!params.roomId?card('Lọc kết quả theo kỳ',ui.form('Áp dụng',data=>navigate('results',{tab:'official',from:data.from||undefined,to:data.to||undefined}),
      el('div',{class:'assessment-fields'},ui.field('Từ ngày (VN)',ui.input('from',{type:'date',value:params.from??''})),
        ui.field('Đến ngày (VN)',ui.input('to',{type:'date',value:params.to??''}))),
      (params.from||params.to)&&button('Xóa bộ lọc',()=>navigate('results',{tab:'official'})))):el('div');
    root.replaceChildren(filters,card('Kết quả đã công bố',table(['Đề kiểm tra','Lớp','Ngày nộp (VN)','Điểm / 10','Chi tiết'],results.map(row=>[
      row.title,row.className,ui.date(row.finishedAt),ui.score(row.score),
      button('Xem bài',()=>navigate('results',{tab:'official',roomId:row.roomId,attemptId:row.id}))
    ]),'Kết quả do giáo viên công bố sẽ hiển thị tại đây.')),
    results.length?card(params.roomId?'Năng lực theo phòng thi':'Tổng hợp năng lực kiểm tra',chartGroup(assessment)):el('div'));
    if (params.roomId) root.prepend(button('Xem mọi kết quả',()=>navigate('results',{tab:'official'})));
  };
})();
