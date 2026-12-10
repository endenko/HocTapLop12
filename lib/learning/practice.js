'use strict';
const {randomUUID} = require('node:crypto');
const {hash} = require('../db');
const engine = require('../engine');
const G = require('../grade-course');
const {requireRole} = require('../core/permissions');
const {fail} = require('../core/http');
const {repository,optionalModule,timestamp} = require('../core/repository');
const {gradeFor,getPracticePool,lessonFor} = require('./catalog');
const NL = ['NLa','NLb','NLc','NLd','NLe'], levels = ['NB','TH','VD'];
const oldExams = new Map([...engine.exams,...G.gradeExams].map(e => [e.id,e]));
const grading = optionalModule('shared/grading'), analytics = optionalModule('shared/analytics');

function publicQuestions(doc) {
  return doc.questions.map(q => {
    const basic = {id:q.id,type:q.type,topic:q.topic,lesson:q.lesson,score:q.score};
    if (q.type === 'tf') return {...basic,scenario:q.scenario,statements:q.statements.map(({label,text}) => ({label,text}))};
    return {...basic,question:q.question,options:doc.optionOrder[q.id].map(value => ({value,text:q.options[value]}))};
  });
}
function activeDTO(doc,now) {
  return {attemptId:doc.id,title:doc.title,questions:publicQuestions(doc),answers:doc.answers,
    revision:doc._version,serverNow:now,lessonId:doc.lessonId,topic:doc.topic};
}
function detail(doc) {return {result:doc.result,review:doc.review || doc.result.units};}
function gradeAttempt(doc) {
  const {questions,answers} = doc;
  const units = [];
  let raw = 0, max = 0;
  for (const q of questions) {
    max += q.score;
    const parts = q.type === 'tf' ? q.statements : [q];
    let count = 0;
    for (const part of parts) {
      const selected = (q.type === 'tf' ? answers[q.id]?.[part.label] : answers[q.id]) ?? null;
      const correct = selected === part.answer;
      if (correct) count++;
      units.push({questionId:q.id,type:q.type,label:part.label,lesson:q.lesson,topic:q.topic,
        level:part.level,competency:part.competency || null,correct,selected,answer:part.answer,
        question:q.type === 'tf' ? q.scenario + ' — ' + part.label + ') ' + part.text : q.question,
        options:q.options,explanation:part.explanation || q.explanation || ''});
    }
    raw += q.score * (q.type === 'tf' ? [0,.1,.25,.5,1][count] : count);
  }
  const result = grading ? grading.grade({questions,answers}) : {raw,max,score:max ? raw*10/max : 0,units};
  // A personal practice score is always expressed on a ten-point scale.
  return {result:{...result,score:result.max ? result.raw*10/result.max : 0},review:units};
}
function adaptLegacy(row) {
  if (row.roomId || row.assignmentId || (row.mode && row.mode !== 'practice')) return null;
  if (row.mode === 'practice' && row.schemaVersion === 2) return row;
  const exam = row.customExam || oldExams.get(row.examId);
  if (!exam || exam.ownerId || exam.custom || (!row.practice && !['lesson','topic'].includes(exam.kind))) return null;
  const questions = [...(exam.mcq || []),...(exam.tf || [])].map(q => ({...q,score:q.score ?? (q.type === 'tf' ? 1 : .25)}));
  const allLessons = [...new Set(questions.map(q => Number(q.lesson)))];
  const allTopics = [...new Set(questions.map(q => q.topic))];
  const lessonId = allLessons.length === 1 ? allLessons[0] : null;
  const answers = {}, optionOrder = {};
  for (const [i,step] of (row.steps || []).entries()) {
    const q = questions.find(x => x.id === step.id);
    if (!q) continue;
    const value = row.answers?.[i] ?? null;
    if (q.type === 'tf') {
      const part = q.statements[step.statement];
      if (part) (answers[q.id] ||= {})[part.label]=value;
    } else {answers[q.id]=value;optionOrder[q.id]=step.order || [0,1,2,3];}
  }
  for (const q of questions.filter(q => q.type === 'mcq')) optionOrder[q.id] ||= [0,1,2,3];
  const units = (row.result?.answers || []).map(u => ({...u,questionId:u.id,competency:u.competency || null,
    label:u.type === 'tf' ? questions.find(q => q.id === u.id)?.statements[u.statement]?.label : undefined}));
  return {...row,legacy:true,mode:'practice',grade:exam.grade || G.gradeOfLesson(questions[0]?.lesson || 1),
    title:exam.title,lessonId,topic:allTopics.length === 1 ? allTopics[0] : null,startedAt:timestamp(row.startedAt),
    finishedAt:timestamp(row.finishedAt),answers,questions,optionOrder,result:row.result && {...row.result,units},review:units};
}
async function startPractice(ctx) {
  requireRole(ctx.user,'student');
  const grade = await gradeFor(ctx);
  const {lessonId,topic,requestId} = ctx.data;
  if ((lessonId == null) === (topic == null)) fail(400,'Chọn một bài học hoặc một chủ đề.');
  if (topic != null && (typeof topic !== 'string' || !topic)) fail(400,'Chủ đề không hợp lệ.');
  const lesson = lessonId != null ? lessonFor(grade,lessonId) : null;
  if (requestId != null && (typeof requestId !== 'string' || !/^[\w-]{8,80}$/.test(requestId))) fail(400,'Mã lượt yêu cầu không hợp lệ.');
  const id = requestId ? 'practice-' + hash(ctx.user.id + '|' + requestId) : randomUUID();
  const repo = repository(ctx.db);
  function replay(prior) {
    if (prior.userId !== ctx.user.id || prior.lessonId !== (lesson?.id ?? null) || prior.topic !== (topic || null) ||
        prior.grade !== grade || prior.className !== ctx.user.className || prior.status !== 'active')
      fail(409,'Yêu cầu này đã được xử lý. Hãy mở lịch sử luyện tập.');
    return activeDTO(prior,ctx.now);
  }
  const prior = requestId && await repo.get('attempts',id);
  if (prior) return replay(prior);
  const pool = getPracticePool(grade,lesson?.id,topic);
  const questions = [...engine.shuffle(pool.filter(q => q.type === 'mcq')).slice(0,8),
    ...engine.shuffle(pool.filter(q => q.type === 'tf')).slice(0,2)];
  if (!questions.length) fail(404,'Chưa có câu luyện tập cho phạm vi này.');
  const optionOrder = Object.fromEntries(questions.filter(q => q.type === 'mcq').map(q => [q.id,engine.shuffle([0,1,2,3])]));
  const doc = {id,schemaVersion:2,mode:'practice',userId:ctx.user.id,className:ctx.user.className,grade,
    lessonId:lesson?.id ?? null,topic:topic || null,title:lesson ? 'Bài ' + lesson.number + ' · ' + lesson.title : 'Chủ đề ' + topic,
    status:'active',questions,optionOrder,answers:{},startedAt:ctx.now};
  try {return activeDTO(await repo.scopedPut(ctx.user,'attempts',doc),ctx.now);}
  catch (error) {if (!requestId || !error.conflict) throw error;return replay(await repo.get('attempts',id));}
}
async function owned(ctx) {
  requireRole(ctx.user,'student');
  const repo = repository(ctx.db);
  const raw = await repo.get('attempts',stringId(ctx.data.attemptId));
  const doc = raw?.userId === ctx.user.id && adaptLegacy(raw);
  if (!doc || doc.status === 'closed') fail(404,'Không tìm thấy lượt luyện tập.');
  await gradeFor({...ctx,data:{grade:doc.grade}});
  if (doc.status === 'active' && doc.className !== ctx.user.className) fail(403,'Lượt luyện thuộc lớp trước đây.');
  if (!doc.legacy || doc.status !== 'active') return doc;
  const id = 'resume-' + hash(ctx.user.id + '|' + doc.id);
  const existing = await repo.get('attempts',id);
  if (existing) return existing;
  const migrated = {id,schemaVersion:2,mode:'practice',legacySource:doc.id,userId:doc.userId,className:doc.className,
    grade:doc.grade,title:doc.title,lessonId:doc.lessonId,topic:doc.topic,questions:doc.questions,optionOrder:doc.optionOrder,
    startedAt:doc.startedAt,status:'active',answers:doc.answers};
  try {return await repo.scopedPut(ctx.user,'attempts',migrated);}
  catch(error) {if (!error.conflict) throw error;return repo.get('attempts',id);}
}
function stringId(id) {if (typeof id !== 'string' || !id || id.length > 180) fail(400,'Mã lượt luyện không hợp lệ.');return id;}
async function getPracticeAttempt(ctx) {
  const doc = await owned(ctx);
  return doc.status === 'submitted' ? {attemptId:doc.id,lessonId:doc.lessonId,topic:doc.topic,status:'submitted',...detail(doc)} : activeDTO(doc,ctx.now);
}
function validValue(q,value) {
  if (q.type === 'mcq') {
    if (value !== null && (!Number.isInteger(value) || value < 0 || value > 3)) fail(400,'Phương án không hợp lệ.');
    return value;
  }
  if (!value || typeof value !== 'object' || Array.isArray(value) || !Object.keys(value).length) fail(400,'Cần đáp án từng ý.');
  const labels = new Set(q.statements.map(s => s.label));
  for (const [key,v] of Object.entries(value)) if (!labels.has(key) || (v !== null && typeof v !== 'boolean'))
    fail(400,'Đáp án đúng/sai không hợp lệ.');
  return value;
}
async function savePracticeAnswer(ctx) {
  const doc = await owned(ctx);
  if (doc.status !== 'active') fail(409,'Bài đã nộp.');
  if (ctx.data.revision != null && ctx.data.revision !== doc._version) fail(409,'Đáp án đã được cập nhật ở phiên khác.');
  const q = doc.questions.find(q => q.id === ctx.data.questionId);
  if (!q) fail(400,'Câu hỏi không thuộc lượt luyện này.');
  const value = validValue(q,ctx.data.value);
  const answer = q.type === 'tf' ? {...doc.answers[q.id],...value} : value;
  const saved = await repository(ctx.db).scopedPut(ctx.user,'attempts',{...doc,answers:{...doc.answers,[q.id]:answer}});
  return {saved:true,revision:saved._version};
}
async function submitPractice(ctx) {
  const doc = await owned(ctx);
  if (doc.status === 'submitted') return detail(doc);
  if (ctx.data.revision != null && ctx.data.revision !== doc._version) fail(409,'Dữ liệu đã thay đổi. Hãy mở lại lượt luyện.');
  const graded = gradeAttempt(doc);
  try {await repository(ctx.db).scopedPut(ctx.user,'attempts',{...doc,...graded,status:'submitted',finishedAt:ctx.now});}
  catch(error) {
    if (!error.conflict) throw error;
    const current = await owned(ctx);
    if (current.status === 'submitted') return detail(current);
    throw error;
  }
  return graded;
}
function stats(units) {
  const bucket = rows => {
    const total=rows.length, correct=rows.filter(x => x.correct).length;
    return {total,correct,percent:total ? 100*correct/total : null};
  };
  const competencies = {}, matrix = {};
  for (const key of NL) {
    const rows = units.filter(u => u.competency === key);
    competencies[key]=bucket(rows);
    matrix[key]=Object.fromEntries(levels.map(level => [level,bucket(rows.filter(u => u.level === level))]));
  }
  return {competencies,matrix,levels:Object.fromEntries(levels.map(level => [level,bucket(units.filter(u => u.level === level))]))};
}
function latestBy(rows,key) {
  const seen = new Set();
  return rows.filter(row => {const value=row[key];if (seen.has(value)) return false;seen.add(value);return true;});
}
function meta(a) {return {id:a.id,title:a.title,lessonId:a.lessonId ?? null,topic:a.topic ?? null,status:a.status,
  startedAt:a.startedAt,finishedAt:a.finishedAt || null,score:a.result?.score ?? null};}
async function getPracticeResults(ctx) {
  requireRole(ctx.user,'student');
  const grade = await gradeFor(ctx);
  const raw = (await ctx.db('list','attempts',ctx.user.id)).map(adaptLegacy).filter(Boolean);
  const copied = new Set(raw.map(a => a.legacySource).filter(Boolean));
  const rows = raw.filter(a => !copied.has(a.id) && a.grade === grade && ['active','submitted'].includes(a.status) &&
    (a.status !== 'active' || a.className === ctx.user.className) &&
    (ctx.data.lessonId == null || a.lessonId === Number(ctx.data.lessonId)))
    .sort((a,b) => (timestamp(b.finishedAt) || timestamp(b.startedAt)) - (timestamp(a.finishedAt) || timestamp(a.startedAt)));
  const done = rows.filter(a => a.status === 'submitted' && a.result);
  const byLesson = done.filter(a => a.lessonId != null);
  const latestLessons = analytics ? analytics.latestPractice(byLesson) : latestBy(byLesson,'lessonId');
  const units = latestLessons.flatMap(a => a.result.units);
  const byTopic = latestBy(done.filter(a => a.lessonId == null && a.topic),'topic');
  const suggestions = new Map();
  for (const unit of units) if (!unit.correct && unit.lesson != null) {
    const key = Number(unit.lesson);
    const row = suggestions.get(key) || {lessonId:key,title:G.allLessons.find(l => l.id === key)?.title || 'Ôn lại bài',wrong:0};
    row.wrong++;suggestions.set(key,row);
  }
  return {attempts:rows.map(meta),summary:{completed:done.length,lessons:latestLessons.length,
    average:latestLessons.length ? latestLessons.reduce((n,a) => n+a.result.score,0)/latestLessons.length : null},
    assessment:analytics ? analytics.aggregate(units) : stats(units),
    topicResults:byTopic.map(meta),reviewSuggestions:analytics ? analytics.suggestReview(units) : [...suggestions.values()].sort((a,b) => b.wrong-a.wrong)};
}
module.exports = {startPractice,getPracticeAttempt,savePracticeAnswer,submitPractice,getPracticeResults};
