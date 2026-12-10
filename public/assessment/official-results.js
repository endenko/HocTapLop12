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
      root.replaceChildren(button('Về kết quả kiểm tra',()=>navigate('results',{tab:'official'})),
        el('section',{class:'workspace-intro'},
          el('div',{class:'stack'},el('h2',{},selected.title),el('p',{},selected.className+' · '+ui.date(selected.finishedAt))),
          el('strong',{class:'assessment-score'},ui.score(selected.score)+' / 10')),
        card('Năng lực theo bài kiểm tra',chartGroup(selected.assessment)),
        card('Chi tiết bài làm',selected.units?review(selected.units):ui.empty('Giáo viên chưa mở xem đáp án.')));
      if (selected.reviewSuggestions.length) root.append(card('Gợi ý ôn tập',table(['Bài học','Số ý sai','Mở bài'],selected.reviewSuggestions.map(r=>[
        r.title,r.wrong,button('Xem bài',()=>navigate('lessons',{lessonId:r.lessonId}))
      ]))));
      return;
    }
    const filtering=params.from||params.to;
    const filters=!params.roomId&&el('details',{class:'assessment-result-filter',open:!!filtering},
      el('summary',{},filtering?'Lọc kết quả theo kỳ · Đang áp dụng':'Lọc kết quả theo kỳ'),
      ui.form('Áp dụng',data=>navigate('results',{tab:'official',from:data.from||undefined,to:data.to||undefined}),
        el('div',{class:'assessment-fields'},ui.field('Từ ngày (VN)',ui.input('from',{type:'date',value:params.from??''})),
          ui.field('Đến ngày (VN)',ui.input('to',{type:'date',value:params.to??''}))),
        filtering&&button('Xóa bộ lọc',()=>navigate('results',{tab:'official'}))));
    const listing=results.length?el('ul',{class:'workspace-list'},results.map(row=>el('li',{class:'workspace-list-item assessment-result-row'},
      el('div',{},el('h3',{},row.title),el('p',{class:'hint'},row.className+' · '+ui.date(row.finishedAt))),
      el('div',{class:'assessment-result-actions'},el('strong',{class:'assessment-score'},ui.score(row.score)+'/10'),
        button('Xem bài',()=>navigate('results',{tab:'official',roomId:row.roomId,attemptId:row.id})))))):
      ui.empty('Kết quả do giáo viên công bố sẽ hiển thị tại đây.');
    root.replaceChildren(card('Kết quả đã công bố',filters,listing));
    if (results.length) root.append(card(params.roomId?'Năng lực theo phòng thi':'Tổng hợp năng lực kiểm tra',chartGroup(assessment)));
    if (params.roomId) root.prepend(button('Xem mọi kết quả',()=>navigate('results',{tab:'official'})));
  };
})();
