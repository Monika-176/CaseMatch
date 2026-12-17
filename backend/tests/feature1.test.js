const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('crypto');
const path=require('path');
const {spawn}=require('child_process');
const mongoose=require('mongoose');
const jwt=require('jsonwebtoken');
const request=require('supertest');
const {MongoMemoryReplSet}=require('mongodb-memory-server');
process.env.JWT_SECRET=crypto.randomBytes(32).toString('hex');
process.env.ML_SERVICE_SECRET=crypto.randomBytes(32).toString('hex');
process.env.ML_SERVICE_URL='http://127.0.0.1:18091';
process.env.API_RATE_LIMIT='10000';
process.env.NODE_ENV='test';
const app=require('../app');
const User=require('../models/User');
const Case=require('../models/Case');
const {Notification}=require('../models');
const {Dataset,Allocation,Recommendation,Clearance,Audit}=require('../feature1/models');
const {importData,seedAccounts,seedFixtures}=require('../feature1/import');
const S=require('../feature1/service');
let repl,python,users={},tokens={};
const invoke=(who,method,url,body)=>{let r=request(app)[method]('/api'+url);if(who)r=r.set('Authorization','Bearer '+tokens[who]);return body===undefined?r:r.send(body);};
async function ok(who,method,url,body,expected=200){const r=await invoke(who,method,url,body);assert.equal(r.status,expected,JSON.stringify(r.body));return r.body.data;}
const verifyBody=c=>({caseVersion:c.version,reason:'Synthetic registry route reviewed',court_id:'SIM-CIVIL_TRIAL',category:'CIVIL',subcategory:'property dispute',proceeding:'ORIGINAL',complexity_inputs:{parties:2,witnesses:3,documents:10,issues:2,charges:0,expert_evidence:0,related_cases:0,stage_code:0},jurisdiction_basis:{territorial:'Synthetic Chennai scope',subject:'Synthetic civil rule',monetary:'Synthetic prototype review',competence:'Synthetic civil trial court'},scrutiny_checklist:Object.fromEntries(['filing','documents','fees','category','route','competence'].map(k=>[k,true]))});
async function newRegistered(){let c=await ok('citizen','post','/cases',{title:'New synthetic filing '+crypto.randomUUID(),description:'A fictional property dispute',requested_court_id:'SIM-CIVIL_TRIAL',district:'CHENNAI'},201);c=await ok('citizen','post',`/cases/${c._id}/submit`,{caseVersion:c.version});return ok('registry','post',`/registry/cases/${c._id}/verify-register`,verifyBody(c));}
async function clear(c,j='DEMO-J003'){return ok('authority','put',`/authority/cases/${c._id}/clearances/${j}`,{status:'CLEAR',reason:'Individual synthetic conflict review complete',caseVersion:c.version});}
async function recommend(c){return ok('registry','post',`/registry/cases/${c._id}/recommend`,{caseVersion:c.version});}
const approval=(c,r,j)=>({caseVersion:r.case_version,recommendationId:r.recommendation_id,judgeId:j||r.result.recommendations[0].judge_id,reason:'Reviewed synthetic eligible candidate',idempotencyKey:crypto.randomUUID()});
before(async()=>{
 repl=await MongoMemoryReplSet.create({replSet:{count:1},binary:{version:'7.0.14',downloadDir:path.resolve(__dirname,'../node_modules/.cache/mongodb-memory-server')}});await mongoose.connect(repl.getUri('feature1_test'));
 await importData();await seedAccounts(crypto.randomBytes(20).toString('hex'));await seedFixtures();
 for(const key of ['citizen','lawyer','registry','authority','authorized_filer','demo-j003','demo-j004']){users[key]=await User.findOne({email:key+'@demo.casematch.invalid'});tokens[key]=jwt.sign({id:users[key]._id},process.env.JWT_SECRET);}
 users.outsider=await User.create({name:'Other synthetic citizen',email:'other@demo.casematch.invalid',password:crypto.randomBytes(16).toString('hex'),role:'citizen'});tokens.outsider=jwt.sign({id:users.outsider._id},process.env.JWT_SECRET);
 const dir=path.resolve(__dirname,'../../casematch_feature1');const exe=process.platform==='win32'?path.join(dir,'.venv/Scripts/python.exe'):path.join(dir,'.venv/bin/python');
 python=spawn(exe,['-m','uvicorn','app:app','--host','127.0.0.1','--port','18091'],{cwd:dir,env:process.env,windowsHide:true,stdio:['ignore','pipe','pipe']});
 let errors='';python.stderr.on('data',d=>errors+=d);python.on('error',e=>errors+=e.message);
 for(let i=0;i<100;i++){try{const r=await fetch(process.env.ML_SERVICE_URL+'/health');if(r.ok)return;}catch{}await new Promise(r=>setTimeout(r,100));}
 throw Error('Python service failed: '+errors);
}, {timeout:240000});
after(async()=>{if(python)python.kill();await mongoose.disconnect();if(repl)await repl.stop();});
test('import is idempotent; reference data remain non-allocatable and no template actions',async()=>{
 const n=await Dataset.countDocuments();assert.equal((await importData()).unchanged,true);assert.equal(await Dataset.countDocuments(),n);assert.equal(await Dataset.countDocuments({source:'PUBLIC_REFERENCE','row.allocatable':{$ne:false}}),0);assert.equal(await Allocation.countDocuments(),0);assert.equal(await Dataset.countDocuments({kind:/template/}),0);
});
test('all six frozen Mongo-backed recommendations match supplied expected judges',async()=>{
 for(const [i,j]of [3,7,15,17,24,28].entries()){const c=await Case.findOne({case_id:`NEW-${String(i+1).padStart(3,'0')}`});const r=await recommend(c);assert.equal(r.status,'READY',JSON.stringify(r.result));assert.equal(r.result.recommendations[0].judge_id,`DEMO-J${String(j).padStart(3,'0')}`);assert.equal(await Allocation.countDocuments(),0);}
 const c=await Case.findOne({case_id:'NEW-001'});const r=await invoke('authority','put',`/authority/cases/${c._id}/clearances/DEMO-J001`,{status:'CLEAR',reason:'Attempt to override known block',caseVersion:c.version});assert.equal(r.status,400);
});
test('privileged public registration, tampered flags and old allocation endpoints are blocked',async()=>{
 for(const role of ['authority','registry','judge','principal_judge','court_manager','authorized_filer']){const r=await invoke(null,'post','/auth/register',{email:role+'@example.invalid',password:crypto.randomUUID(),name:'Synthetic',role});assert.equal(r.status,400);}
 for(const field of ['judge_id','assigned_judge_id','registry_verified','legal_route_verified','source','status','permissions']){const r=await invoke('citizen','post','/cases',{title:'Synthetic',description:'Test',requested_court_id:'SIM-CIVIL_TRIAL',[field]:true});assert.equal(r.status,400);}
 const c=await Case.findOne({case_id:'NEW-001'});
 for(const endpoint of ['court-accept','court-reject','reassign','file-to-court'])assert.equal((await invoke('registry','patch',`/cases/${c._id}/${endpoint}`,{})).status,410);
 assert.equal((await invoke('registry','post',`/authority/cases/${c._id}/approve`,{})).status,403);
 assert.equal((await invoke('citizen','get',`/authority/cases/${c._id}/recommendations`)).status,403);
 assert.equal((await invoke('demo-j003','get',`/cases/${c._id}`)).status,404);
 assert.equal((await invoke('outsider','get',`/cases/${c._id}`)).status,404);
});
test('new case: defects, correction, registration, explicit clearance, recommendation, approval, private tracking and one notification',async()=>{
 let c=await ok('citizen','post','/cases',{title:'Dynamic fictional case',description:'A fictional property boundary dispute',requested_court_id:'SIM-CIVIL_TRIAL',district:'CHENNAI'},201);
 assert.equal(c.status,'DRAFT');assert.ok(!c.judge_id);
 const id=c._id;c=await ok('citizen','post',`/cases/${id}/submit`,{caseVersion:c.version});
 c=await ok('registry','post',`/registry/cases/${id}/return-defects`,{caseVersion:c.version,reason:'Please clarify the synthetic property details'});assert.equal(c.status,'DEFECTS_RETURNED');
 c=await ok('citizen','patch',`/cases/${id}`,{caseVersion:c.version,description:'Corrected fictional property dispute details'});
 c=await ok('citizen','post',`/cases/${id}/submit`,{caseVersion:c.version});
 c=await ok('registry','post',`/registry/cases/${id}/start`,{caseVersion:c.version});
 c=await ok('registry','post',`/registry/cases/${id}/classify`,{caseVersion:c.version});assert.equal(c.category_suggestion.registry_review_required,true);
 c=await ok('registry','post',`/registry/cases/${id}/verify-register`,verifyBody(c));assert.equal(c.status,'REGISTERED');assert.ok(c.case_number);assert.ok(!c.judge_id);
 let r=await recommend(c);assert.equal(r.status,'MANUAL_REVIEW');assert.equal(r.result.reason,'NO_CLEARED_ELIGIBLE_JUDGE');c=await Case.findById(id);c=await clear(c);r=await recommend(c);assert.equal(r.status,'READY');
 assert.equal(await Notification.countDocuments({user_id:users['demo-j003']._id,related_case:id}),0);
 const body=approval(c,r);await ok('authority','post',`/authority/cases/${id}/approve`,body);
 const again=await ok('authority','post',`/authority/cases/${id}/approve`,body);assert.equal(again.case_id,c.case_id);
 const saved=await Case.findById(id);assert.equal(saved.status,'ALLOCATED');assert.equal(saved.assigned_judge_id,'DEMO-J003');assert.equal(await Allocation.countDocuments({case_id:c.case_id}),1);
 assert.equal(await Notification.countDocuments({user_id:users['demo-j003']._id,related_case:id}),1);
 const own=await ok('demo-j003','get',`/cases/${id}`);assert.equal(own.status,'ALLOCATED');assert.equal((await invoke('demo-j004','get',`/cases/${id}`)).status,404);
 const party=await ok('citizen','get',`/cases/${id}`);for(const k of ['complexity_prediction','category_suggestion','ai_assignment_reason'])assert.ok(!(k in party));assert.ok(party.status_history.length>=8);
 assert.equal((await invoke('outsider','get','/hearings?case_id='+id)).body.data.length,0);
 const note=await Notification.findOne({user_id:users['demo-j003']._id,related_case:id});await invoke('outsider','patch',`/notifications/${note._id}/read`,{});assert.equal((await Notification.findById(note._id)).is_read,false);
 const before=await S.snapshot(await Case.findOne({case_id:'NEW-001'}));const workload=before.workload.find(w=>w.judge_id==='DEMO-J003');const baseline=(await S.rows('judge_workload')).find(w=>w.judge_id==='DEMO-J003');assert.equal(workload.pending_cases,baseline.pending_cases+1);assert.ok(workload.workload_hours>baseline.workload_hours);
 // Re-open Mongo connection to prove persistence is not held in a JS cache.
 const uri=repl.getUri('feature1_test');await mongoose.disconnect();await mongoose.connect(uri);assert.equal((await Case.findById(id)).allocation_id,saved.allocation_id);
 await ok('demo-j003','post','/hearings',{case_id:id,scheduled_date:'2026-12-15',start_time:'10:00',notes:'Manual synthetic hearing'},201);
 await ok('demo-j003','patch',`/cases/${id}/close`,{remarks:'Synthetic final order'});assert.equal((await Case.findById(id)).status,'DISPOSED');
});
test('lawyer request is separate; acceptance grants client filing access and rejection stays a draft',async()=>{
 let c=await ok('citizen','post','/cases',{title:'Optional synthetic lawyer',description:'A fictional request',requested_court_id:'SIM-CIVIL_TRIAL',lawyer_id:String(users.lawyer._id)},201);
 assert.equal(c.status,'DRAFT');assert.equal(c.lawyer_request_status,'PENDING');assert.equal((await invoke('lawyer','post',`/cases/${c._id}/submit`,{caseVersion:c.version})).status,403);
 c=await ok('lawyer','patch',`/cases/${c._id}/lawyer-reject`,{reason:'Unavailable for this fictional request'});assert.equal(c.status,'DRAFT');assert.equal(c.lawyer_request_status,'DECLINED');
 c=await ok('citizen','post',`/cases/${c._id}/request-lawyer`,{caseVersion:c.version,lawyer_id:String(users.lawyer._id)});c=await ok('lawyer','patch',`/cases/${c._id}/lawyer-accept`,{});c=await ok('lawyer','post',`/cases/${c._id}/submit`,{caseVersion:c.version});assert.equal(c.status,'SUBMITTED');
});
test('stale workload and stale clearance cannot be approved',async()=>{
 let a=await clear(await newRegistered());const r1=await recommend(a);let b=await clear(await newRegistered());const r2=await recommend(b);await ok('authority','post',`/authority/cases/${b._id}/approve`,approval(b,r2));assert.equal((await invoke('authority','post',`/authority/cases/${a._id}/approve`,approval(a,r1))).status,409);
 a=await Case.findById(a._id);const r3=await recommend(a);a=await Case.findById(a._id);await clear(a);assert.equal((await invoke('authority','post',`/authority/cases/${a._id}/approve`,approval(a,r3))).status,409);
});
test('concurrent approvals commit one allocation, reservation and judge notification',async()=>{
 const c=await clear(await newRegistered());const r=await recommend(c);const responses=await Promise.all([invoke('authority','post',`/authority/cases/${c._id}/approve`,approval(c,r)),invoke('authority','post',`/authority/cases/${c._id}/approve`,approval(c,r))]);assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);assert.equal(await Allocation.countDocuments({case_id:c.case_id}),1);assert.equal(await Audit.countDocuments({case_id:c.case_id,action:'ALLOCATION_APPROVED'}),1);assert.equal(await Notification.countDocuments({related_case:c._id,user_id:users['demo-j003']._id}),1);
});
test('court scope is enforced and ML outage creates manual review without allocation',async()=>{
 let c=await newRegistered();const old=[...users.authority.court_scope_ids];await User.updateOne({_id:users.authority._id},{$set:{court_scope_ids:['SIM-FAMILY_TRIAL']}});assert.equal((await invoke('authority','get',`/authority/cases/${c._id}/recommendations`)).status,404);await User.updateOne({_id:users.authority._id},{$set:{court_scope_ids:old}});
 const url=process.env.ML_SERVICE_URL;process.env.ML_SERVICE_URL='http://127.0.0.1:1';try{const r=await recommend(c);assert.equal(r.status,'MANUAL_REVIEW');assert.match(r.result.reason,/ML service/);assert.equal(await Allocation.countDocuments({case_id:c.case_id}),0);}finally{process.env.ML_SERVICE_URL=url;}
});

test('authority cannot choose outside fixed roster or approve a non-top rank without reason',async()=>{
 const fixed=await Case.findOne({case_id:'NEW-002'});const r=await recommend(fixed);const bad=approval(fixed,r,'DEMO-J003');assert.equal((await invoke('authority','post',`/authority/cases/${fixed._id}/approve`,bad)).status,409);
 let c=await newRegistered();c=await clear(c,'DEMO-J003');c=await clear(c,'DEMO-J006');const rank=await recommend(c);assert.equal(rank.status,'READY');const other=rank.result.recommendations[1];const body=approval(c,rank,other.judge_id);body.reason='';assert.equal((await invoke('authority','post',`/authority/cases/${c._id}/approve`,body)).status,400);
});
test('private documents enforce ownership and prevent path injection',async()=>{
 let c=await ok('citizen','post','/cases',{title:'Document test',description:'Fictional document',requested_court_id:'SIM-CIVIL_TRIAL'},201);
 c=await ok('citizen','post',`/cases/${c._id}/documents`,{filename:'synthetic.txt',mimetype:'text/plain',content_base64:Buffer.from('Synthetic prototype document').toString('base64'),caseVersion:c.version});
 const d=c.documents[0];assert.ok(!d.path);assert.equal((await invoke('outsider','get',`/cases/${c._id}/documents/${d._id}`)).status,404);
 const good=await invoke('citizen','get',`/cases/${c._id}/documents/${d._id}`);assert.equal(good.status,200);assert.match(good.text,/Synthetic prototype/);
 assert.equal((await invoke('citizen','patch',`/cases/${c._id}`,{caseVersion:c.version,documents:[{path:'C:/private'}]})).status,400);
 const file=(await Case.findById(c._id)).documents[0].path;await require('fs/promises').unlink(file);
});
test('explicit account migration is scoped, audited, reversible and never title-only',async()=>{
 const {migrate}=require('../feature1/migrate-account');const u=await User.create({name:'Synthetic legacy registry',email:'legacy@demo.casematch.invalid',password:crypto.randomBytes(20).toString('hex'),role:'court_manager'});
 const opts={userId:u._id,role:'registry',courts:['SIM-CIVIL_TRIAL'],reason:'Explicit synthetic administrator authorization'};
 assert.equal((await migrate(opts)).dry_run,true);assert.equal((await User.findById(u._id)).role,'court_manager');
 const change=await migrate({...opts,apply:true});assert.deepEqual((await User.findById(u._id)).permissions.toObject(),['registry:review']);
 await migrate({userId:u._id,restoreEvent:change.event_id,reason:'Restore prior account configuration',apply:true});assert.equal((await User.findById(u._id)).role,'court_manager');
});

test('public login uses existing auth and ignores attempted privilege injection',async()=>{
 const email='new-'+crypto.randomUUID()+'@demo.casematch.invalid';const password=crypto.randomBytes(20).toString('hex');
 const r=await invoke(null,'post','/auth/register',{email,password,name:'New synthetic citizen',role:'citizen',permissions:['allocation:approve'],court_scope_ids:['SIM-CIVIL_TRIAL']});assert.equal(r.status,201,JSON.stringify(r.body));
 const u=await User.findOne({email});assert.deepEqual(u.permissions.toObject(),[]);assert.deepEqual(u.court_scope_ids.toObject(),[]);
 const login=await invoke(null,'post','/auth/login',{email,password});assert.equal(login.status,200);assert.equal(login.body.user.role,'citizen');
});
test('allocation survives actual API process restarts with the same Mongo database',async()=>{
 const c=await Case.findOne({status:'ALLOCATED',source:'SYNTHETIC'});assert.ok(c);
 for(let round=0;round<2;round++){
  const child=spawn(process.execPath,['server.js'],{cwd:path.resolve(__dirname,'..'),windowsHide:true,env:{...process.env,PORT:'18092',MONGODB_URI:repl.getUri('feature1_test')},stdio:'ignore'});
  try{
   let ready=false;for(let i=0;i<100;i++){try{if((await fetch('http://127.0.0.1:18092/api/health')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}
   assert.equal(ready,true);const response=await fetch('http://127.0.0.1:18092/api/cases/'+c._id,{headers:{Authorization:'Bearer '+tokens.citizen}});assert.equal(response.status,200);assert.equal((await response.json()).data.allocation_id,c.allocation_id);
  }finally{await new Promise(resolve=>{child.once('exit',resolve);child.kill();});}
 }
});

test('local demo login exposes only synthetic accounts and keeps role permissions',async()=>{
 const old=process.env.DEMO_LOGIN_ENABLED;process.env.DEMO_LOGIN_ENABLED='true';
 try{
  const list=await invoke(null,'get','/auth/demo-accounts');assert.equal(list.status,200);assert.equal(list.body.data.length,35);
  for(const role of ['citizen','lawyer','registry','authority','authorized_filer','demo-j003']){
   const login=await invoke(null,'post','/auth/demo-login',{email:users[role].email});assert.equal(login.status,200);assert.equal(login.body.user.role,users[role].role);assert.ok(!login.body.user.password);
  }
  assert.equal((await invoke(null,'post','/auth/demo-login',{email:users.outsider.email})).status,403);
  assert.equal((await request(app).post('/api/auth/demo-login').set('Origin','https://external.invalid').send({email:users.authority.email})).status,403);
  assert.equal((await request(app).post('/api/auth/demo-login').set('X-Forwarded-For','203.0.113.5').send({email:users.authority.email})).status,403);
  const login=await invoke(null,'post','/auth/demo-login',{email:users.authority.email});
  process.env.DEMO_LOGIN_ENABLED='false';
  assert.equal((await invoke(null,'get','/auth/demo-accounts')).status,403);
  assert.equal((await request(app).get('/api/auth/me').set('Authorization','Bearer '+login.body.token)).status,401);
  process.env.DEMO_LOGIN_ENABLED='true';process.env.NODE_ENV='production';
  assert.equal((await invoke(null,'post','/auth/demo-login',{email:users.authority.email})).status,403);
 }finally{process.env.NODE_ENV='test';if(old===undefined)delete process.env.DEMO_LOGIN_ENABLED;else process.env.DEMO_LOGIN_ENABLED=old;}
});

test('operational lists exclude controlled fixtures and unsupported retrieval returns no records', async () => {
  for (const [role, path] of [['citizen', '/cases'], ['registry', '/registry/queue'], ['authority', '/authority/allocations/pending']]) {
    const rows = await ok(role, 'get', path);
    assert.ok(!rows.some(row => row.filing_reference?.startsWith('FIXTURE-')));
  }
  const retrieval = await invoke('citizen', 'post', '/ai/similar-cases', {description: 'Test query'});
  assert.equal(retrieval.status, 410);
  assert.equal(retrieval.body.data, undefined);
});
test('direct demonstration submits a document, forwards, recommends after clearance and reaches the selected judge',async()=>{
 const prior=process.env.DEMO_LOGIN_ENABLED;
 process.env.DEMO_LOGIN_ENABLED='true';
 tokens.sample=jwt.sign({id:users.citizen._id,demo:true},process.env.JWT_SECRET);
 try {
  const filing={title:'Boundary and access',description:'Property dispute between adjacent owners in Chennai.',requested_court_id:'SIM-CIVIL_TRIAL',submitNow:true,sampleDocument:true};
  assert.equal((await invoke('citizen','post','/cases',filing)).status,403);
  let c=await ok('sample','post','/cases',filing,201);
  assert.equal(c.status,'SUBMITTED');
  const attachment=await invoke('sample','get','/cases/'+c._id+'/documents/'+c.documents[0]._id);
  assert.equal(attachment.status,200);
  const registry='/registry/cases/'+c._id;
  const intakeChecks={filing:true,documents:true,fees:true};
  assert.equal((await invoke('registry','post',registry+'/start',{caseVersion:c.version,intakeChecks:{}})).status,400);
  c=await ok('registry','post',registry+'/start',{caseVersion:c.version,intakeChecks});
  assert.ok(c.category_suggestion.suggested_category);
  c=await ok('registry','post',registry+'/verify-register',{...verifyBody(c),recommendNow:true});
  assert.equal(c.status,'MANUAL_REVIEW');
  c=await ok('authority','put','/authority/cases/'+c._id+'/clearances/DEMO-J003',{caseVersion:c.version,status:'CLEAR',reason:'Reviewed individual conflict evidence',recommendNow:true});
  assert.equal(c.status,'AUTHORITY_REVIEW');
  const run=await Recommendation.findOne({case_id:c.case_id,status:'READY'});
  assert.ok(run.result.complexity.decision_path.length);
  await ok('authority','post','/authority/cases/'+c._id+'/approve',approval(c,run));
  assert.equal((await ok('demo-j003','get','/cases/'+c._id)).status,'ALLOCATED');
 } finally {if(prior===undefined)delete process.env.DEMO_LOGIN_ENABLED;else process.env.DEMO_LOGIN_ENABLED=prior;}
});
