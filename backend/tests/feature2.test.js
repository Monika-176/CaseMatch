const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const path = require('path');
const { spawn } = require('child_process');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
process.env.ML_SERVICE_SECRET = crypto.randomBytes(32).toString('hex');
process.env.ML_SERVICE_URL = 'http://127.0.0.1:18092';
process.env.API_RATE_LIMIT = '10000';
process.env.NODE_ENV = 'test';

const app = require('../app');
const User = require('../models/User');
const Case = require('../models/Case');
const Hearing = require('../models/Hearing');
const { Notification } = require('../models');

let repl, python, judge, citizen, judgeToken, citizenToken, testCase;

const apiCall = (token, method, url, body) => {
  let req = request(app)[method]('/api' + url);
  if (token) req = req.set('Authorization', 'Bearer ' + token);
  return body === undefined ? req : req.send(body);
};

before(async () => {
  repl = await MongoMemoryReplSet.create({
    replSet: { count: 1 },
    binary: { version: '7.0.14', downloadDir: path.resolve(__dirname, '../node_modules/.cache/mongodb-memory-server') },
  });
  await mongoose.connect(repl.getUri('feature2_test'));

  citizen = await User.create({
    name: 'Test Citizen',
    email: 'f2-citizen@example.invalid',
    password: crypto.randomBytes(16).toString('hex'),
    role: 'citizen',
  });
  judge = await User.create({
    name: 'Test Judge',
    email: 'f2-judge@example.invalid',
    password: crypto.randomBytes(16).toString('hex'),
    role: 'judge',
    judge_id: 'F2-J001',
    court: 'SIM-CIVIL_TRIAL',
    district: 'CHENNAI',
    source: 'SYNTHETIC',
  });
  citizenToken = jwt.sign({ id: citizen._id }, process.env.JWT_SECRET);
  judgeToken = jwt.sign({ id: judge._id }, process.env.JWT_SECRET);

  testCase = await Case.create({
    case_id: 'F2-CASE-1',
    case_number: 'DEMO/CHN/2026/F2-001',
    title: 'A. Raman v. S. Iyer',
    description: 'Boundary dispute hearing test',
    case_type: 'Civil',
    priority: 'Normal',
    status: 'ALLOCATED',
    citizen_id: citizen._id,
    judge_id: judge._id,
    assigned_judge_id: 'F2-J001',
    court: 'SIM-CIVIL_TRIAL',
    district: 'CHENNAI',
    source: 'SYNTHETIC',
  });

  const dir = path.resolve(__dirname, '../../casematch_feature1');
  const exe = process.platform === 'win32' ? path.join(dir, '.venv/Scripts/python.exe') : path.join(dir, '.venv/bin/python');
  python = spawn(exe, ['-m', 'uvicorn', 'app:app', '--host', '127.0.0.1', '--port', '18092'], {
    cwd: dir,
    env: process.env,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let errors = '';
  python.stderr.on('data', d => { errors += d; });
  for (let i = 0; i < 100; i++) {
    try {
      const r = await fetch(process.env.ML_SERVICE_URL + '/health');
      if (r.ok) return;
    } catch (_) {}
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error('Python service failed: ' + errors);
}, { timeout: 240000 });

after(async () => {
  if (python) python.kill();
  await mongoose.disconnect();
  if (repl) await repl.stop();
});

test('judge can configure preferences, auto-schedule with OR-Tools, edit proposal, confirm, edit hearing, and reschedule on leave', async () => {
  // Citizen cannot access judge scheduling endpoints
  assert.equal((await apiCall(citizenToken, 'get', '/schedule/workspace')).status, 403);

  // 1. Update preferences (preferred morning, holiday 2026-12-08)
  const prefRes = await apiCall(judgeToken, 'put', '/schedule/preferences', {
    preferred_sessions: ['MORNING'],
    max_hearings_per_day: 3,
    max_hearings_per_session: 2,
    court_holidays: ['2026-12-08'],
  });
  assert.equal(prefRes.status, 200, JSON.stringify(prefRes.body));

  // 2. Generate CP-SAT schedule proposal starting Monday 2026-12-07
  const genRes = await apiCall(judgeToken, 'post', '/schedule/generate', {
    horizon_start: '2026-12-07',
    horizon_days: 14,
    tasks: [{
      case_id: String(testCase._id),
      stage: 'Admission & Evidence',
      earliest_date: '2026-12-07',
      statutory_deadline: '2026-12-18',
    }],
  });
  assert.equal(genRes.status, 201, JSON.stringify(genRes.body));
  const proposal = genRes.body.data;
  assert.equal(proposal.formula, '5D + 3P + 2W + 4R');
  assert.equal(proposal.items.length, 1);
  assert.equal(proposal.items[0].scheduled_date, '2026-12-07');
  assert.equal(proposal.items[0].session, 'MORNING');

  // 3a. Editing proposal onto a court holiday reports hard conflict and blocks confirmation
  const badEdit = await apiCall(judgeToken, 'patch', `/schedule/proposals/${proposal.proposal_id}`, {
    items: [{
      item_id: proposal.items[0].item_id,
      scheduled_date: '2026-12-08',
      session: 'MORNING',
      edit_reason: 'Test holiday conflict',
    }],
  });
  assert.equal(badEdit.status, 200);
  assert.equal(badEdit.body.data.validation.valid, false);
  const badConfirm = await apiCall(judgeToken, 'post', `/schedule/proposals/${proposal.proposal_id}/confirm`, {});
  assert.equal(badConfirm.status, 409);

  // 3b. Edit proposal onto a valid working day (2026-12-10 AFTERNOON) and confirm
  const goodEdit = await apiCall(judgeToken, 'patch', `/schedule/proposals/${proposal.proposal_id}`, {
    items: [{
      item_id: proposal.items[0].item_id,
      scheduled_date: '2026-12-10',
      session: 'AFTERNOON',
      edit_reason: 'Judge prefers Thursday afternoon',
    }],
  });
  assert.equal(goodEdit.status, 200);
  assert.equal(goodEdit.body.data.validation.valid, true);
  assert.equal(goodEdit.body.data.proposal.items[0].edited_by_judge, true);

  const confirmRes = await apiCall(judgeToken, 'post', `/schedule/proposals/${proposal.proposal_id}/confirm`, {
    reason: 'Confirmed after judge edit',
  });
  assert.equal(confirmRes.status, 200, JSON.stringify(confirmRes.body));
  const hearing = confirmRes.body.data.hearings[0];
  assert.equal(hearing.source, 'AUTO_CP_SAT');
  assert.equal(hearing.session, 'AFTERNOON');
  assert.equal(hearing.history.length, 1);

  const citizenNotifs = await Notification.find({ user_id: citizen._id }).lean();
  assert.equal(citizenNotifs.length, 1);

  // 4. Judge directly edits the confirmed hearing
  const directEdit = await apiCall(judgeToken, 'patch', `/schedule/hearings/${hearing._id}`, {
    scheduled_date: '2026-12-11',
    session: 'MORNING',
    reason: 'Moved to Friday morning',
  });
  assert.equal(directEdit.status, 200, JSON.stringify(directEdit.body));
  assert.equal(directEdit.body.data.hearing.session, 'MORNING');
  assert.equal(directEdit.body.data.hearing.history.length, 2);

  // 5. Judge directly takes leave on 2026-12-11 (no separate approval needed) -> auto-proposes reschedule
  const leaveRes = await apiCall(judgeToken, 'post', '/schedule/leave', {
    from_date: '2026-12-11',
    to_date: '2026-12-11',
    reason: 'Judicial conference',
    horizon_start: '2026-12-11',
  });
  assert.equal(leaveRes.status, 201, JSON.stringify(leaveRes.body));
  assert.equal(leaveRes.body.data.leave.status, 'Recorded');
  assert.equal(leaveRes.body.data.affected_count, 1);
  assert.ok(leaveRes.body.data.proposal);
  const reschedProp = leaveRes.body.data.proposal;
  assert.equal(reschedProp.mode, 'LEAVE_RESCHEDULE');
  assert.notEqual(reschedProp.items[0].scheduled_date, '2026-12-11');

  // Confirm rescheduled proposal
  const reschedConfirm = await apiCall(judgeToken, 'post', `/schedule/proposals/${reschedProp.proposal_id}/confirm`, {
    reason: 'Confirmed leave rescheduling',
  });
  assert.equal(reschedConfirm.status, 200, JSON.stringify(reschedConfirm.body));
  const updatedHearing = await Hearing.findById(hearing._id).lean();
  assert.equal(updatedHearing.history.length, 3);
  assert.notEqual(updatedHearing.scheduled_date.toISOString().slice(0, 10), '2026-12-11');
});
