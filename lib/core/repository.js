'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {db:defaultDb,clean} = require('../db');

function readRecord(collection,doc) {
  if (!doc || doc.schemaVersion === 2 || !['attempts','assignments'].includes(collection)) return doc;
  const row = {...doc};
  for (const key of ['startedAt','finishedAt','createdAt','updatedAt']) {
    if (typeof row[key] === 'string' && Number.isFinite(Date.parse(row[key]))) row[key]=Date.parse(row[key]);
  }
  if (collection === 'attempts') {
    if (row.assignmentId) row.roomId=row.assignmentId;
    if (row.roomId || row.customExam?.ownerId) row.mode='official';
    else if (row.practice || ['lesson','topic'].includes(row.customExam?.kind)) row.mode='practice';
    if (row.customExam) row.examSnapshot=row.customExam;
  } else {
    row.startsAt ??= row.opensAt == null ? undefined : timestamp(row.opensAt);
    row.endsAt ??= row.closesAt == null ? undefined : timestamp(row.closesAt);
  }
  return row;
}
function repository(db) {
  return {
    get:async (collection,id) => readRecord(collection,await db('get',collection,id)),
    list:async (collection,id = '') => (await db('list',collection,id)).map(doc => readRecord(collection,doc)),
    put:(collection,doc,version = doc._version ?? null) => db('put', collection, doc.id, clean(doc), version),
    scopedPut:(actor,collection,doc,version = doc._version ?? null) =>
      db('p1_write', collection, doc.id, {actor:actor.id, sessionVersion:actor.sessionVersion ?? null, doc:clean(doc)}, version)
  };
}

function optionalModule(name) {
  const filename = path.join(__dirname, '..', name + '.js');
  return fs.existsSync(filename) ? require(filename) : null;
}

function timestamp(value) {
  if (typeof value === 'number') return value;
  return Date.parse(value) || 0;
}
module.exports = {...repository(defaultDb),repository,readRecord,optionalModule,timestamp};
