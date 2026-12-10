'use strict';
const G = require('../grade-course');
const {fail} = require('../core/http');
const {requireRole,listScopedClasses} = require('../core/permissions');
const {repository,optionalModule} = require('../core/repository');
const legacyMC = require('../mcq-v3.json'), legacyTF = require('../tf-v3.json');
const theory = new Map();
for (const grade of [10,11,12]) {
  const rows = grade === 12 ? require('../../public/theory.json').lessons : G.theoryFor(grade).lessons;
  theory.set(grade,new Map(rows.map(l => [l.id,l])));
}
function lessonFor(grade,id) {
  const row = G.lessonsFor(grade).find(l => l.id === Number(id));
  if (!row) fail(404,'Bài học không thuộc khối đã chọn.');
  return {...row,grade,number:G.numberOf(row.id)};
}
async function gradeFor(ctx) {
  const own = G.gradeOf(ctx.user.className);
  const grade = Number(ctx.data.grade ?? own);
  if (![10,11,12].includes(grade)) fail(400,'Khối phải là 10, 11 hoặc 12.');
  if (ctx.user.role !== 'admin') {
    const classes = await listScopedClasses(ctx);
    if (!classes.some(c => G.gradeOf(c.name) === grade)) fail(403,'Bạn không có lớp đang hoạt động ở khối này.');
  }
  return grade;
}
async function getLessons(ctx) {
  const grade = await gradeFor(ctx);
  const reads = ctx.user.role === 'student' ? await ctx.db('list','progress',ctx.user.id) : [];
  const studied = new Set(reads.filter(p => p.readAt || p.completedAt).map(p => Number(p.lessonId ?? p.lesson)));
  return {grade,topics:G.topicsFor(grade),lessons:G.lessonsFor(grade).map(l => ({
    id:l.id,number:G.numberOf(l.id),title:l.title,topic:l.topic,read:studied.has(l.id)}))};
}
async function getLesson(ctx) {
  const grade = await gradeFor(ctx), lesson = lessonFor(grade,ctx.data.lessonId);
  const {goals,sections,remember,terms} = theory.get(grade).get(lesson.id);
  const {materials} = await require('./materials').listMaterials(ctx);
  return {lesson,theory:{goals,sections,remember,terms},materials:materials.filter(m => m.lessonId === lesson.id)};
}
async function markLessonRead(ctx) {
  requireRole(ctx.user,'student');
  const grade = await gradeFor(ctx), lesson = lessonFor(grade,ctx.data.lessonId);
  const id = 'lp:' + ctx.user.id + ':' + lesson.id;
  const repo = repository(ctx.db), current = await repo.get('progress',id);
  if (!current?.readAt) {
    try {
      await repo.scopedPut(ctx.user,'progress',{...current,id,userId:ctx.user.id,className:ctx.user.className,
        lesson:lesson.id,readPct:100,readAt:ctx.now,schemaVersion:2});
    } catch (error) {if (!error.conflict || !(await repo.get('progress',id))?.readAt) throw error;}
  }
  return {ok:true};
}
const banks = new Map();
function getPracticePool(grade,lessonId,topic) {
  if (lessonId != null) lessonFor(grade,lessonId);
  if (topic && !Object.hasOwn(G.topicsFor(grade),topic)) fail(400,'Chủ đề không thuộc khối này.');
  if (!banks.has(grade)) {
    const rows = grade === 12 ? [...legacyMC,...legacyTF] :
      G.gradeExams.filter(e => e.grade === grade && e.kind === 'lesson').flatMap(e => [...e.mcq,...e.tf]);
    const allowed = new Set(G.lessonsFor(grade).map(l => l.id));
    const unique = new Map();
    const schema = optionalModule('shared/question-schema');
    for (const row of rows) {
      if (!allowed.has(Number(row.lesson)) || unique.has(row.id)) continue;
      const q = {...row,competency:row.competency || null,score:row.score ?? (row.type === 'tf' ? 1 : .25)};
      if (q.statements) q.statements = q.statements.map(s => ({...s,competency:s.competency || null}));
      unique.set(q.id,schema ? schema.normalizeQuestion(q) : q);
    }
    banks.set(grade,[...unique.values()]);
  }
  return banks.get(grade).filter(q => (lessonId == null || Number(q.lesson) === Number(lessonId)) && (!topic || q.topic === topic));
}
module.exports = {gradeFor,lessonFor,getLessons,getLesson,markLessonRead,getPracticePool};
