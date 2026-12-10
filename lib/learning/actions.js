'use strict';
const catalog = require('./catalog'), m = require('./materials'), practice = require('./practice');
module.exports = {actions:{getLessons:catalog.getLessons,getLesson:catalog.getLesson,markLessonRead:catalog.markLessonRead,
  listMaterials:m.listMaterials,materialSave:m.saveMaterial,materialDelete:m.deleteMaterial,...practice}};
