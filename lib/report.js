'use strict';
// v3 analytics: per-student evaluation, class analytics, item analysis, teacher summary. Pure functions (unit-tested).
const G=require('./grade-course');
const TOPIC=require('./curriculum').defaults().topicLabels;
const r1=n=>Math.round(n*10)/10,r2=n=>Math.round(n*100)/100,vn=n=>String(r1(n)).replace('.',',');
const done=rows=>rows.filter(a=>a.status==='submitted'&&a.result&&Array.isArray(a.result.answers));
const graded=rows=>done(rows).filter(a=>!a.practice);
const byTime=rows=>[...rows].sort((a,b)=>String(a.finishedAt||a.startedAt).localeCompare(String(b.finishedAt||b.startedAt)));
const titleOf=a=>a.customExam?.title||a.title||a.examId;
function rating(avg){if(avg==null||!Number.isFinite(avg))return null;return avg>=8?'Giỏi':avg>=6.5?'Khá':avg>=5?'Đạt':'Chưa đạt'}
function slope(ys){const n=ys.length;if(n<3)return 0;const mx=(n-1)/2,my=ys.reduce((s,y)=>s+y,0)/n;let a=0,b=0;ys.forEach((y,i)=>{a+=(i-mx)*(y-my);b+=(i-mx)**2});return b?a/b:0}
function trendLabel(s,n){if(n<3)return'Chưa đủ dữ liệu';return s>=0.15?'Tiến bộ':s<=-0.15?'Giảm sút':'Ổn định'}
const assessmentLabels = {
 ...TOPIC,
 N10: 'Kiến thức nền lớp 10 · Lập trình Python',
 N11: 'Kiến thức nền lớp 11 · Cơ sở dữ liệu'
};
const lessonById = new Map(G.allLessons.map(lesson => [lesson.id, lesson]));
const counts = () => ({total:0,correct:0,wrong:0,blank:0});
function countAnswer(stats, answer) {
 stats.total++;
 if (answer.correct === true) stats.correct++;
 else if (answer.selected === null) stats.blank++;
 else stats.wrong++;
}
function proficiency({total,correct}) {
 const accuracy = total >= 3 ? r1(correct * 100 / total) : null;
 const band = [90,80,70,60,50].findIndex(min => correct * 100 >= min * total);
 return {accuracy, band: accuracy === null ? null : 'ABCDEF'[band === -1 ? 5 : band]};
}
function assessment(attempts, labels = {}, classView = false, grade = 12) {
 const levels = ['NB', 'TH', 'VD'];
 const rows = new Map(Object.entries(grade===12?{...assessmentLabels,...labels}:G.topicsFor(grade)).map(([topic, name]) => [
   topic, {topic,name,cells:Object.fromEntries(levels.map(level => [level,counts()])),...counts(),tested:new Set(),missed:new Set()}
 ]));
 const review = new Map();
 const students = new Map();
 for (const attempt of graded(attempts)) {
   for (const answer of attempt.result.answers) {
     const questionGrade = answer.lesson > 0 ? G.gradeOfLesson(answer.lesson) : attempt.customExam?.grade || G.gradeOf(attempt.className);
     if (questionGrade!==grade) continue;
     const lesson = lessonById.get(answer.lesson);
     const row = rows.get(answer.topic || lesson?.topic);
     if (!row) continue;
     countAnswer(row, answer);
     if (levels.includes(answer.level)) countAnswer(row.cells[answer.level], answer);
     if (classView) {
       row.tested.add(attempt.userId);
       if (answer.correct !== true && answer.selected !== null) row.missed.add(attempt.userId);
       const byTopic = students.get(attempt.userId) || {};
       countAnswer(byTopic[row.topic] ??= counts(), answer);
       students.set(attempt.userId, byTopic);
     }
     if (lesson && answer.correct !== true) {
       const key = row.topic + ':' + lesson.id;
       const entry = review.get(key) || {lesson:lesson.id,number:G.numberOf(lesson.id),hasTheory:lesson.id<=28||lesson.id>=1000,topic:row.topic,title:lesson.title,...counts()};
       countAnswer(entry, answer);
       review.set(key, entry);
     }
   }
 }
 return {
   matrix:[...rows.values()].filter(row => !row.topic.startsWith('N') || row.total).map(({tested,missed,...row}) =>
     ({...row,...proficiency(row),...(classView ? {testedStudents:tested.size,wrongStudents:missed.size} : {})})),
   review:[...review.values()].sort((a,b) => b.wrong-a.wrong || b.blank-a.blank || a.lesson-b.lesson),
   students
 };
}
function assessmentDiagnostics() {
 const build = (id, userId, className, answers, extra = {}) => ({
   id,userId,className,examId:'fixture',status:'submitted',
   finishedAt:'2026-01-01T09:00:00Z',result:{score:5,max:1,answers},...extra
 });
 const answer = (topic, selected, correct, type = 'mcq') => ({
   topic,selected,correct,type,lesson:topic === 'B' ? 3 : 1,level:'NB',
   id:'fixture-'+topic,answer:0,options:['A','B','C','D']
 });
 const sample = build('a','one','12A1',[
   answer('A',0,true),answer('A',1,false),answer('A',null,false),answer('A',null,false),
   answer('B',0,false),answer('B',false,false,'tf'),answer('B',1,false),
   answer('C',0,true),answer('C',0,true)
 ]);
 const rows = assessment([sample]).matrix;
 const row = id => rows.find(item => item.topic === id);
 const classRows = classAnalytics({
   students:[{id:'one',name:'An',className:'12A1'},{id:'two',name:'Bình',className:'12A1'}],
   attempts:[sample,{...sample,id:'a-2'},build('b','two','12A1',[answer('A',1,false)]),
     build('c','one','12A2',[answer('A',1,false)]),
     build('d','one','12A1',[answer('A',1,false)],{practice:true}),
     build('e','one','12A1',[answer('A',1,false)],{status:'closed'})],
   examId:'fixture'
 }).matrix;
 const classA = classRows.find(item => item.topic === 'A');
 const cases = [
   ['Điểm theo số câu đúng trên tổng số câu',25,row('A').accuracy],
   ['Tách câu trả lời sai khỏi câu bỏ trống',1,row('A').wrong],
   ['Đếm câu bỏ trống',2,row('A').blank],
   ['Ba câu sai cho kết quả 0%',0,row('B').accuracy],
   ['Lựa chọn 0 và Sai được tính là có trả lời',3,row('B').wrong],
   ['Hai câu chưa đủ dữ liệu',null,row('C').accuracy],
   ['Chủ đề chưa có bài làm giữ điểm trống',null,row('D').accuracy],
   ['Hai đúng trên ba câu làm tròn thành 66,7%',66.7,proficiency({correct:2,total:3}).accuracy],
   ['Xếp hạng B từ 80% đến dưới 90%', 'B',proficiency({correct:8,total:10}).band],
   ['Ma trận nhận biết có số câu bỏ trống',2,row('A').cells.NB.blank],
   ['Mỗi học sinh mắc lỗi chỉ được đếm một lần',2,classA.wrongStudents],
   ['Loại bài luyện tập, bài đóng và bài ngoài lớp',3,classA.wrong]
 ];
 return cases.map(([name,expected,actual]) => ({name,expected,actual,passed:expected === actual}));
}
function lessonStats(attempts,grade=12){const L={},T={};for(const a of done(attempts))for(const q of a.result.answers){if(G.gradeOfLesson(q.lesson)!==grade)continue;const l=L[q.lesson]??={total:0,correct:0},t=T[q.topic]??={total:0,correct:0};l.total++;t.total++;if(q.correct){l.correct++;t.correct++}}
 const acc=s=>s.total?Math.round(s.correct/s.total*100):0;
 const lessonRows=G.lessonsFor(grade).filter(l=>grade!==12||l.id<=28).map(l=>{const s=L[l.id]||{total:0,correct:0},a=acc(s);return{id:l.id,topic:l.topic,title:l.title,pages:l.pages,total:s.total,correct:s.correct,accuracy:a,level:!s.total?'Chưa luyện':s.total<5?'Ít dữ liệu':a>=85?'Thành thạo':a>=65?'Khá vững':a>=50?'Cần củng cố':'Cần ôn'}});
 const topicLabels=grade===12?TOPIC:G.topicsFor(grade);const topicRows=Object.keys(topicLabels).map(id=>{const s=T[id]||{total:0,correct:0};return{id,name:topicLabels[id],total:s.total,correct:s.correct,accuracy:acc(s)}});return{lessons:lessonRows,topics:topicRows}}
function timeStats(attempts){const all=[],mcq=[],tf=[];let fastWrong=0,timeouts=0;const perLesson={};
 for(const a of done(attempts)){if(!Array.isArray(a.times))continue;for(const q of a.result.answers){const t=a.times[q.index];if(!Number.isFinite(t))continue;const s=Math.max(0,Math.min(40,t/1000));all.push(s);(q.type==='mcq'?mcq:tf).push(s);if(q.selected==null&&s>=39.5)timeouts++;if(!q.correct&&q.selected!=null&&s<3)fastWrong++;const pl=perLesson[q.lesson]??=[];pl.push(s)}}
 const avg=x=>x.length?r1(x.reduce((s,v)=>s+v,0)/x.length):null;const median=x=>{if(!x.length)return null;const y=[...x].sort((a,b)=>a-b);return r1(y[Math.floor(y.length/2)])};
 const buckets=[0,5,10,20,30,40].slice(0,-1).map((lo,i,arr)=>{const hi=[5,10,20,30,40.01][i];return{label:lo+'–'+Math.round(hi)+'s',count:all.filter(s=>s>=lo&&s<hi).length}});
 return{sampled:all.length,average:avg(all),median:median(all),mcqAverage:avg(mcq),tfAverage:avg(tf),fastWrong,timeouts,buckets,slowestLessons:Object.entries(perLesson).map(([id,x])=>({lesson:+id,average:avg(x),n:x.length})).filter(x=>x.n>=3).sort((a,b)=>b.average-a.average).slice(0,3)}}
function missedQuestions(attempts,limit=12){const m=new Map();for(const a of byTime(done(attempts)))for(const q of a.result.answers){const key=q.type+':'+q.id+':'+(q.statement??'');const x=m.get(key)||{key,id:q.id,type:q.type,lesson:q.lesson,topic:q.topic,question:q.question,seen:0,wrong:0,choices:{},answerText:q.type==='mcq'?q.options?.[q.answer]:(q.answer?'Đúng':'Sai'),review:q.review,lastCorrect:false};x.seen++;if(!q.correct){x.wrong++;const v=q.selected==null?'Bỏ trống':q.type==='mcq'?q.options?.[q.selected]:(q.selected?'Đúng':'Sai');x.choices[v]=(x.choices[v]||0)+1}x.lastCorrect=!!q.correct;m.set(key,x)}
 const rows=[...m.values()].filter(x=>x.wrong>0).sort((a,b)=>b.wrong-a.wrong||b.seen-a.seen).slice(0,limit).map(x=>{const top=Object.entries(x.choices).sort((a,b)=>b[1]-a[1])[0];return{...x,repeated:x.wrong>=2,commonWrong:top?{text:top[0],count:top[1]}:null}});
 const misconceptions=rows.filter(x=>x.type==='mcq'&&x.commonWrong&&x.commonWrong.count>=2&&x.commonWrong.text!=='Bỏ trống').map(x=>({lesson:x.lesson,question:x.question,chosen:x.commonWrong.text,correct:x.answerText,count:x.commonWrong.count}));return{rows,misconceptions}}
function assignmentStatus(assignments,attempts,className,now=Date.now()){const rows=[];for(const as of assignments.filter(x=>!x.disabled&&x.className===className).sort((a,b)=>a.closesAt-b.closesAt)){const mine=attempts.filter(a=>a.assignmentId===as.id);
  const submitted=mine.filter(a=>a.status==='submitted'&&a.result&&!a.practice);
  const sub=submitted.filter(a=>Date.parse(a.finishedAt)<as.closesAt);
  const late=submitted.filter(a=>Date.parse(a.finishedAt)>=as.closesAt);
  let status;
  if(sub.length)status='on_time';else if(late.length)status='late';else if(mine.some(a=>a.status==='active')&&now<as.closesAt)status='in_progress';else if(now<as.closesAt)status=now<as.opensAt?'upcoming':'open';else status='missing';
  const best=[...sub,...late].reduce((m,a)=>Math.max(m,a.result.score),-1);rows.push({id:as.id,examId:as.examId,title:as.title||as.examId,opensAt:as.opensAt,closesAt:as.closesAt,status,score:best>=0?best:null,attempts:mine.length})}
 const due=rows.filter(r=>['on_time','late','missing'].includes(r.status));const c={onTime:rows.filter(r=>r.status==='on_time').length,late:rows.filter(r=>r.status==='late').length,missing:rows.filter(r=>r.status==='missing').length,open:rows.filter(r=>['open','in_progress','upcoming'].includes(r.status)).length,total:rows.length};c.rate=due.length?Math.round(c.onTime/due.length*100):null;return{rows,completion:c}}
function attemptRow(a){return{id:a.id,examId:a.examId,title:titleOf(a),practice:!!a.practice,status:a.status,score:a.result?.score??null,raw:a.result?.raw??null,max:a.result?.max??null,startedAt:a.startedAt,finishedAt:a.finishedAt||null,violations:a.violationCount||0,reason:a.reason||'',assignmentId:a.assignmentId||null,duration:a.finishedAt?Math.round((Date.parse(a.finishedAt)-Date.parse(a.startedAt))/1000):null,questions:a.steps?.length||a.result?.answers?.length||0}}
function remarks(r){const out=[],s=r.summary;
 if(!s.gradedCount)out.push('Chưa có bài kiểm tra được chấm (không tính luyện tập) để xếp mức. '+(s.practiceCount?'Đã có '+s.practiceCount+' lượt luyện tập.':'Cần bắt đầu làm bài được giao.'));
 else out.push(`Mức đánh giá: ${s.rating} — điểm trung bình ${vn(s.average)}/10 trên ${s.gradedCount} bài kiểm tra${s.best!=null?', cao nhất '+vn(s.best):''}.`);
 if(s.gradedCount>=3)out.push(s.trend==='Tiến bộ'?`Kết quả có xu hướng tiến bộ (khoảng +${vn(s.slope)} điểm mỗi bài).`:s.trend==='Giảm sút'?`Kết quả gần đây giảm (khoảng ${vn(s.slope)} điểm mỗi bài); cần quan tâm và nhắc nhở kịp thời.`:'Kết quả tương đối ổn định giữa các lần làm bài.');
 if(r.strongest.length)out.push('Điểm mạnh: '+r.strongest.map(x=>x.label+' ('+x.accuracy+'%)').join(', ')+'.');
 if(r.weakest.length)out.push('Cần củng cố: '+r.weakest.map(x=>x.label+' ('+x.accuracy+'%)').join(', ')+'.');
 const c=r.completion;if(c.total){const due=c.onTime+c.late+c.missing;if(due)out.push(`Bài được giao: hoàn thành đúng hạn ${c.onTime}/${due}`+(c.late?`, làm bù sau hạn ${c.late}`:'')+(c.missing?`, còn thiếu ${c.missing} bài`:'')+'.');if(c.open)out.push(`Đang có ${c.open} bài được giao chưa đến hạn.`)}
 const t=r.time;if(t.sampled>=10){out.push(`Thời gian trả lời trung bình ${vn(t.average)} giây/câu (giới hạn 40 giây).`);if(t.fastWrong>=3)out.push(`Có ${t.fastWrong} câu trả lời sai trong dưới 3 giây — nên đọc kĩ đề trước khi chọn.`);if(t.timeouts>=3)out.push(`Có ${t.timeouts} câu bị hết giờ — cần luyện tốc độ và phân bổ thời gian.`)}
 if(r.violations&&r.violations.total)out.push(`Ghi nhận ${r.violations.total} sự kiện rời màn hình/thoát toàn màn hình khi làm bài (hệ thống chống gian lận).`);
 if(r.misconceptions.length)out.push('Hay nhầm lẫn: '+r.misconceptions.slice(0,2).map(m=>`Bài ${m.lesson} — chọn “${m.chosen}” thay vì “${m.correct}”`).join('; ')+'.');
 if(s.daysSinceActive!=null&&s.daysSinceActive>=14)out.push(`Đã ${s.daysSinceActive} ngày chưa làm bài nào.`);
 return out}
function suggestions(r){const out=[];for(const w of r.weakLessons.slice(0,3))out.push(`Ôn lại Bài ${G.numberOf(w.id)} – ${w.title}${w.pages?' (SGK trang '+w.pages+')':''}, sau đó làm “Luyện ngẫu nhiên” 10 câu chỉ chọn Bài ${G.numberOf(w.id)}.`);
 if(r.missedCount)out.push('Dùng “Luyện lại câu sai” để làm lại các câu đã sai (khi đề cho phép xem đáp án).');
 if(r.time.fastWrong>=3)out.push('Khi làm bài: đọc hết 4 phương án trước khi chọn, nhất là câu có từ phủ định (KHÔNG, SAI).');
 if(r.completion.missing)out.push('Hoàn thành đầy đủ các bài được giao trước hạn; đặt nhắc lịch trước hạn 1 ngày.');
 if(!out.length)out.push('Duy trì nhịp luyện tập, chuyển sang câu vận dụng (VD) và đề thi thử THPT để nâng cao.');return out}
function studentReport({student,attempts=[],violations=[],assignments=[],notes=[],now=Date.now(),self=false,matrixAttempts=attempts,topicLabels}){
 const g=byTime(graded(attempts)),d=done(attempts),scores=g.map(a=>a.result.score),avg=scores.length?r2(scores.reduce((s,v)=>s+v,0)/scores.length):null;
 const recent=scores.slice(-10),recentAvg=recent.length?r2(recent.reduce((s,v)=>s+v,0)/recent.length):null,sl=slope(scores);
 const last=byTime(attempts).at(-1);const lastAt=last?Date.parse(last.finishedAt||last.startedAt):null;
 const grade=G.gradeOf(student.className);
 const detailAttempts=self?matrixAttempts:attempts;
 const evaluated=assessment(matrixAttempts,topicLabels,false,grade);
 const st=lessonStats(detailAttempts,grade),enough=st.lessons.filter(l=>l.total>=5),topicsEnough=st.topics.filter(t=>t.total>=8);
 const strongest=[...topicsEnough.filter(t=>t.accuracy>=70).sort((a,b)=>b.accuracy-a.accuracy).slice(0,2).map(t=>({kind:'topic',id:t.id,label:'Chủ đề '+t.id,accuracy:t.accuracy})),...enough.filter(l=>l.accuracy>=80).sort((a,b)=>b.accuracy-a.accuracy).slice(0,2).map(l=>({kind:'lesson',id:l.id,label:'Bài '+l.id,accuracy:l.accuracy}))];
 const weakLessons=enough.filter(l=>l.accuracy<65).sort((a,b)=>a.accuracy-b.accuracy);
 const weakest=[...topicsEnough.filter(t=>t.accuracy<60).sort((a,b)=>a.accuracy-b.accuracy).slice(0,1).map(t=>({kind:'topic',id:t.id,label:'Chủ đề '+t.id,accuracy:t.accuracy})),...weakLessons.slice(0,3).map(l=>({kind:'lesson',id:l.id,label:'Bài '+l.id,accuracy:l.accuracy}))];
 const missed=missedQuestions(detailAttempts),time=timeStats(detailAttempts),as=assignmentStatus(assignments,attempts,student.className,now);
 const vkinds={};for(const v of violations)vkinds[v.kind]=(vkinds[v.kind]||0)+1;
 const report={student:{id:student.id,name:student.name,className:student.className||'',locked:!!student.locked},generatedAt:new Date(now).toISOString(),
  summary:{attempts:attempts.length,doneCount:d.length,gradedCount:g.length,practiceCount:d.length-g.length,average:avg,recentAverage:recentAvg,best:scores.length?Math.max(...scores):null,last:scores.length?scores.at(-1):null,rating:rating(recentAvg??avg),slope:r2(sl),trend:trendLabel(sl,scores.length),lastActiveAt:lastAt?new Date(lastAt).toISOString():null,daysSinceActive:lastAt?Math.floor((now-lastAt)/86400000):null,totalQuestions:d.reduce((s,a)=>s+a.result.answers.length,0)},
  timeline:byTime(d).map(a=>({at:a.finishedAt,score:a.result.score,title:titleOf(a),practice:!!a.practice})),
  matrix:evaluated.matrix,reviewLessons:evaluated.review,lessons:st.lessons,topics:st.topics,strongest,weakest,weakLessons:weakLessons.slice(0,5),time,
  completion:as.completion,assignments:as.rows,
  attempts:byTime(attempts).reverse().map(attemptRow),
  violations:{total:violations.length,byKind:vkinds,log:self?[]:[...violations].sort((a,b)=>String(b.at).localeCompare(String(a.at))).slice(0,100).map(v=>({at:v.at,kind:v.kind,attemptId:v.attemptId,questionIndex:v.questionIndex}))},
  missed:self?[]:missed.rows,misconceptions:self?[]:missed.misconceptions,missedCount:missed.rows.length,
  notes:self?[]:notes.sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))).map(n=>({id:n.id,text:n.text,authorId:n.authorId,authorName:n.authorName,createdAt:n.createdAt}))};
 report.remarks=remarks(report);report.suggestions=suggestions(report);return report}
// ---------- class level ----------
function itemAnalysis(attempts){const rows=done(attempts).filter(a=>a.result.max>0);const items=new Map();
 const sorted=[...rows].sort((a,b)=>a.result.score-b.result.score),k=Math.max(1,Math.round(sorted.length*0.27)),lower=new Set(sorted.slice(0,k).map(a=>a.id)),upper=new Set(sorted.slice(-k).map(a=>a.id));
 for(const a of rows)for(const q of a.result.answers){const key=q.type+':'+q.id+':'+(q.statement??'');const it=items.get(key)||{key,id:q.id,type:q.type,lesson:q.lesson,topic:q.topic,level:q.level,question:q.question,options:q.type==='mcq'?q.options:['Đúng','Sai'],answer:q.type==='mcq'?q.answer:(q.answer?0:1),n:0,correct:0,up:[0,0],low:[0,0],choices:q.type==='mcq'?[0,0,0,0]:[0,0],blank:0};
  it.n++;if(q.correct)it.correct++;if(q.selected==null)it.blank++;else{const idx=q.type==='mcq'?q.selected:(q.selected?0:1);if(it.choices[idx]!=null)it.choices[idx]++}
  if(upper.has(a.id)){it.up[0]++;if(q.correct)it.up[1]++}if(lower.has(a.id)){it.low[0]++;if(q.correct)it.low[1]++}items.set(key,it)}
 return[...items.values()].map(it=>{const p=it.n?r2(it.correct/it.n):0;const D=it.up[0]&&it.low[0]?r2(it.up[1]/it.up[0]-it.low[1]/it.low[0]):null;const flags=[];if(it.n>=5){if(p<0.3)flags.push('Rất khó');else if(p>0.9)flags.push('Rất dễ');if(D!=null&&D<0.2)flags.push('Phân loại kém');if(it.type==='mcq')it.choices.forEach((c,i)=>{if(i!==it.answer&&c===0)flags.push('Phương án '+'ABCD'[i]+' không ai chọn')})}
  return{key:it.key,id:it.id,type:it.type,lesson:it.lesson,topic:it.topic,level:it.level,question:it.question,options:it.options,answer:it.answer,n:it.n,p,difficulty:p>=0.7?'Dễ':p>=0.4?'Trung bình':'Khó',discrimination:D,choices:it.choices,blank:it.blank,flags}}).sort((a,b)=>a.p-b.p||b.n-a.n)}
function studentRow(s,attempts,assignments,violations,now){const mine=attempts.filter(a=>a.userId===s.id),g=byTime(graded(mine)),scores=g.map(a=>a.result.score),avg=scores.length?r2(scores.reduce((x,y)=>x+y,0)/scores.length):null,recent=scores.slice(-10),ravg=recent.length?r2(recent.reduce((x,y)=>x+y,0)/recent.length):null,sl=slope(scores);
 const as=assignmentStatus(assignments,mine,s.className,now),last=byTime(mine).at(-1),lastAt=last?Date.parse(last.finishedAt||last.startedAt):null,v=violations.filter(x=>x.userId===s.id).length;
 const risks=[];if(ravg!=null&&ravg<5)risks.push('Điểm TB dưới 5');if(scores.length>=3&&sl<=-0.3)risks.push('Điểm đang giảm');if(as.completion.missing>=2)risks.push('Thiếu '+as.completion.missing+' bài giao');if(!lastAt||now-lastAt>14*86400000)risks.push(lastAt?'Không hoạt động >14 ngày':'Chưa làm bài nào');if(v>=5)risks.push(v+' sự kiện vi phạm');
 return{id:s.id,name:s.name,className:s.className||'',locked:!!s.locked,average:avg,recentAverage:ravg,rating:rating(ravg??avg),count:scores.length,practice:done(mine).length-scores.length,best:scores.length?Math.max(...scores):null,trend:trendLabel(sl,scores.length),slope:r2(sl),completion:as.completion,violations:v,lastActiveAt:lastAt?new Date(lastAt).toISOString():null,risks,atRisk:risks.length>0&&!(risks.length===1&&risks[0]==='Chưa làm bài nào'&&!as.completion.total)}}
function attemptsForRoster(students,attempts){
 const classesByStudent=new Map(students.map(s=>[s.id,s.className]));
 return attempts.filter(a=>classesByStudent.has(a.userId)&&classesByStudent.get(a.userId)===a.className);
}
function classAnalytics({students,attempts,assignments=[],violations=[],examId=null,now=Date.now(),topicLabels,grade}){
 const scoped=attemptsForRoster(students,attempts);
 const focus=examId?scoped.filter(a=>a.examId===examId):scoped;
 const focusIds=new Set(focus.map(a=>a.id));
 const relevantViolations=violations.filter(v=>focusIds.has(v.attemptId));
 if(examId)assignments=assignments.filter(a=>a.examId===examId);
 const g=graded(focus);
 const rows=students.map(s=>studentRow(s,focus,assignments,relevantViolations,now)).sort((a,b)=>(b.recentAverage??-1)-(a.recentAverage??-1)||b.count-a.count||a.name.localeCompare(b.name,'vi'));let rank=0,prev=null;rows.forEach((r,i)=>{if(r.recentAverage!==prev){rank=i+1;prev=r.recentAverage}r.rank=r.recentAverage==null?null:rank});
 const scores=g.map(a=>a.result.score),avgs=rows.filter(r=>r.recentAverage!=null).map(r=>r.recentAverage);
 const sortedScores=[...scores].sort((a,b)=>a-b),mid=Math.floor(scores.length/2);
 const median=scores.length?r2((sortedScores[mid]+sortedScores[Math.floor((scores.length-1)/2)])/2):null;
 const hist=Array.from({length:10},(_,i)=>({label:i+'–'+(i+1),count:scores.filter(s=>Math.min(9,Math.floor(s))===i).length}));
 const grades=[...new Set(students.map(x=>G.gradeOf(x.className)))];
 const evaluated=grades.length>1?null:assessment(g,topicLabels,true,grades[0]||grade||12);
 const st=grades.length>1?{lessons:grades.flatMap(g=>lessonStats(focus,g).lessons),topics:[]}:lessonStats(focus,grades[0]);const ratingCounts={'Giỏi':0,'Khá':0,'Đạt':0,'Chưa đạt':0};rows.forEach(r=>{if(r.rating)ratingCounts[r.rating]++});
 const asg=assignments.filter(a=>!a.disabled);const due=rows.reduce((s,r)=>s+r.completion.onTime+r.completion.late+r.completion.missing,0),ontime=rows.reduce((s,r)=>s+r.completion.onTime,0);
 return{summary:{students:students.length,activeStudents:rows.filter(r=>r.count||r.practice).length,attempts:g.length,average:scores.length?r2(scores.reduce((s,v)=>s+v,0)/scores.length):null,studentAverage:avgs.length?r2(avgs.reduce((s,v)=>s+v,0)/avgs.length):null,median,passRate:scores.length?Math.round(scores.filter(s=>s>=5).length/scores.length*100):null,studentPassRate:avgs.length?Math.round(avgs.filter(s=>s>=5).length/avgs.length*100):null,ratingCounts,assignments:asg.length,completionRate:due?Math.round(ontime/due*100):null,atRisk:rows.filter(r=>r.atRisk).length},
  matrix:evaluated?.matrix??null,reviewLessons:evaluated?.review??[],histogram:hist,ranking:rows.map(r=>({...r,topicStats:evaluated?.students.get(r.id)||{}})),atRisk:rows.filter(r=>r.atRisk).sort((a,b)=>b.risks.length-a.risks.length),topics:st.topics.filter(t=>t.total).sort((a,b)=>a.accuracy-b.accuracy),lessons:st.lessons.filter(l=>l.total).sort((a,b)=>a.accuracy-b.accuracy),items:itemAnalysis(g).slice(0,400),
  trend:monthly(g)}}
function monthly(rows){const m={};for(const a of rows){const k=new Date(Date.parse(a.finishedAt)+25200000).toISOString().slice(0,7);(m[k]??=[]).push(a.result.score)}return Object.entries(m).sort().map(([month,x])=>({month,average:r2(x.reduce((s,v)=>s+v,0)/x.length),n:x.length}))}
function compareClasses({classes,students,attempts,assignments=[],now=Date.now()}){return classes.map(c=>{const ss=students.filter(s=>s.className===c.name);const a=classAnalytics({students:ss,attempts,assignments:assignments.filter(x=>x.className===c.name),now});return{id:c.id,name:c.name,ownerId:c.ownerId||null,students:ss.length,...a.summary,weakest:a.topics[0]?{id:a.topics[0].id,accuracy:a.topics[0].accuracy}:null}})}
function teacherSummary({teacher,classes,students,assignments,attempts,activity=[],exams=[],now=Date.now()}){const own=classes.filter(c=>c.ownerId===teacher.id&&!c.disabled),names=new Set(own.map(c=>c.name)),ss=students.filter(s=>names.has(s.className)),mine=attemptsForRoster(ss,attempts),as=assignments.filter(a=>names.has(a.className)&&!a.disabled);
 const ca=classAnalytics({students:ss,attempts:mine,assignments:as,now});const month=30*86400000;const active30=new Set(mine.filter(a=>now-Date.parse(a.finishedAt||a.startedAt)<=month).map(a=>a.userId));
 const tr=ca.trend;const improvement=tr.length>=2?r2(tr.at(-1).average-tr[0].average):null;const acts=[...activity].sort((a,b)=>String(b.at).localeCompare(String(a.at)));
 return{id:teacher.id,name:teacher.name,username:teacher.username,locked:!!teacher.locked,createdAt:teacher.createdAt,classes:own.length,classNames:own.map(c=>c.name),students:ss.length,assignments:as.length,customExams:exams.filter(e=>e.ownerId===teacher.id&&!e.deleted).length,participation30d:ss.length?Math.round(active30.size/ss.length*100):null,completionRate:ca.summary.completionRate,classAverage:ca.summary.average,passRate:ca.summary.passRate,trend:tr,improvement,atRisk:ca.summary.atRisk,lastActiveAt:acts[0]?.at||teacher.lastLoginAt||null,activity:acts.slice(0,60).map(a=>({at:a.at,action:a.action,detail:a.detail}))}}
module.exports={rating,slope,lessonStats,timeStats,missedQuestions,assignmentStatus,studentReport,itemAnalysis,classAnalytics,attemptsForRoster,compareClasses,teacherSummary,monthly,TOPIC,assessment,assessmentDiagnostics};
