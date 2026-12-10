'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {db} = require('../lib/db');
const {optionalModule} = require('../lib/core/repository');
const {createDispatcher} = require('../lib/core/http');
const auth = require('../lib/core/auth');
const management = require('../lib/management/actions');
const learning = require('../lib/learning/actions');
const assets = ['charts.js','official-results.js','teacher-exams.js','teacher-rooms.js','teacher-monitor.js',
  'teacher-reports.js','student-exams.js','student-attempt.js','assessment.css'];
function createApi(adapter = db,options = {}) {
  const assessment = options.assessment ?? optionalModule('assessment/actions')?.actions ?? {};
  const actions = Object.assign(Object.create(null),management.actions,learning.actions);
  for (const [key,handler] of Object.entries(assessment)) {
    if (Object.hasOwn(actions,key)) throw Error('Action trùng tên: ' + key);
    actions[key] = handler;
  }
  const scripts = assets.filter(name => fs.existsSync(path.join(__dirname,'../public/assessment',name)));
  return createDispatcher({db:adapter,actions,auth,capabilities:() => ({assessmentActions:Object.keys(assessment),assessmentAssets:scripts})});
}
module.exports = createApi();
module.exports.createApi = createApi;
module.exports.config = {api:{bodyParser:false}};
