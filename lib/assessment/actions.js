'use strict';
const {importExamWord,listExams,getExam,saveExam,publishExam,shareExam,archiveExam}=require('./exams');
const {createExamRoom,listExamRooms,updateExamRoom,openWaiting,startRoom,joinExamRoom,approveStudent,finishRoom,cancelRoom}=require('./rooms');
const {startExam,resumeExam,saveAnswer,submitExam,reportViolation,transferSession,extendAttempt,getRoomMonitor,reconcileRoom}=require('./attempts');
const reports=require('./reports');
module.exports={actions:{importExamWord,listExams,getExam,saveExam,publishExam,shareExam,archiveExam,
  createExamRoom,listExamRooms,updateExamRoom,openWaiting,startRoom,joinExamRoom,approveStudent,finishRoom,cancelRoom,
  startExam,resumeExam,saveAnswer,submitExam,reportViolation,transferSession,extendAttempt,getRoomMonitor,reconcileRoom,...reports}};
