(() => {
  'use strict';
  const LQ=window.LQ,{el,score,table,empty}=LQ.ui;
  const keys=['NLa','NLb','NLc','NLd','NLe'], levels=['NB','TH','VD'];
  const status={scheduled:'Đã lên lịch',waiting:'Đang chờ',active:'Đang thi',finished:'Đã kết thúc',
    published:'Đã công bố',cancelled:'Đã hủy',submitted:'Đã nộp',absent:'Vắng',approved:'Đã duyệt',pending:'Chờ duyệt',none:'Chưa vào'};
  const reportCell=row=>row?.total?score(row.percent??100*row.correct/row.total)+'% ('+row.correct+'/'+row.total+')'+(row.total<3?' · ít dữ liệu':''):'—';
  function renderBars(root,rows) {
    const maximum=Math.max(1,...rows.map(row=>row.count));
    root.replaceChildren(el('div',{class:'assessment-bars'},rows.map(row=>el('div',{class:'assessment-bar'},
      el('span',{},row.label),el('progress',{max:row.max??maximum,value:row.count,'aria-label':row.label}),el('strong',{},row.value??row.count)))));
  }
  function renderRadar(root,assessment) {
    const data=assessment.competencies??{},present=keys.filter(key=>data[key]?.total);
    if (!present.length) {root.replaceChildren(empty('Chưa có dữ liệu năng lực.'));return;}
    if (present.length!==5) {
      renderBars(root,present.map(label=>({label,count:data[label].percent,max:100,value:reportCell(data[label])})));return;
    }
    const canvas=el('canvas',{width:450,height:305,role:'img','aria-label':'Radar năm năng lực. Số liệu chi tiết trong bảng ma trận.'});
    const g=canvas.getContext('2d'),cx=225,cy=151,r=98;
    const xy=(i,t)=>[cx+r*t*Math.cos(-Math.PI/2+i*2*Math.PI/5),cy+r*t*Math.sin(-Math.PI/2+i*2*Math.PI/5)];
    function polygon(values,line,fill) {
      g.beginPath();values.forEach((v,i)=>g[i?'lineTo':'moveTo'](...xy(i,v)));g.closePath();
      if (fill) {g.fillStyle=fill;g.fill();} g.strokeStyle=line;g.stroke();
    }
    const styles=getComputedStyle(document.documentElement);
    for (const t of [.25,.5,.75,1]) polygon(keys.map(()=>t),styles.getPropertyValue('--line').trim());
    g.font='14px "Be Vietnam Pro", sans-serif';g.fillStyle=styles.getPropertyValue('--ink').trim();g.textAlign='center';
    keys.forEach((key,i)=>{const [x,y]=xy(i,1.25);g.fillText(key+' '+score(data[key].percent)+'%',x,y+4);});
    polygon(keys.map(key=>data[key].percent/100),styles.getPropertyValue('--brand').trim(),'#1763bc38');
    root.replaceChildren(canvas);
  }
  function renderMatrix(root,assessment) {
    root.classList.add('assessment-matrix');
    root.replaceChildren(table(['Năng lực','Tổng','NB','TH','VD'],
      keys.map(key=>[key,reportCell(assessment.competencies?.[key]),...levels.map(level=>reportCell(assessment.matrix?.[key]?.[level]))])),
      el('p',{class:'hint'},'NB: Nhận biết · TH: Thông hiểu · VD: Vận dụng'));
  }
  const badge=key=>el('span',{class:'assessment-status','data-status':key},status[key]??key);
  function chartGroup(stats) {
    const radar=el('div'),matrix=el('div');
    renderRadar(radar,stats);renderMatrix(matrix,stats);
    return el('div',{class:'stack assessment-charts'},radar,matrix);
  }
  function localDate(value) {
    if (!value) return '';
    return new Date(value+7*3600000).toISOString().slice(0,16);
  }
  const parseDate=value=>Date.parse(value+'+07:00');
  function download({filename,base64}) {
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    const url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
    const link=el('a',{href:url,download:filename});document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function review(units) {
    const answer=(u,value)=>value==null?'Bỏ trống':u.type==='tf'?(value?'Đúng':'Sai'):(u.options?.[value]??'—');
    return table(['Câu hỏi','Đã chọn','Đáp án','Kết quả'],units.map(u=>
      [u.question,answer(u,u.selected),answer(u,u.answer),u.correct?'Đúng':'Sai']));
  }
  LQ.charts={renderRadar,renderMatrix,renderBars};
  LQ.assessment={badge,chartGroup,localDate,parseDate,download,review};
})();
