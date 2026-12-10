'use strict';
const users = require('./users'), classes = require('./classes');
module.exports = {actions:{
  adminOverview:classes.adminOverview,listUsers:users.listUsers,teacherCreate:users.createTeacher,userUpdate:users.updateUser,
  studentsPreview:users.previewStudents,studentsImport:users.importStudents,studentReset:users.resetPassword,studentLock:users.lockUser,
  listClasses:classes.listClasses,listTeachers:classes.listTeachers,listClassStudents:classes.listClassStudents,
  classSave:classes.saveClass,classArchive:classes.archiveClass,classOwner:classes.assignTeacher,studentMove:classes.moveStudent
}};
