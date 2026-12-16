const crypto = require('crypto');
const mongoose = require('mongoose');
const Case = require('../models/Case');
const User = require('../models/User');
const { Notification } = require('../models');
const { Dataset, Recommendation, Allocation, Clearance, Audit, State } = require('./models');
const DAY='2026-12-07', END='2027-01-03';
const FEATURES=['parties','witnesses','documents','issues','charges','expert_evidence','related_cases','stage_code'];
const LIMITS=[10000,10000,100000,1000,1000,1,1000,3];
const LEGACY={'Draft':'DRAFT','Lawyer Requested':'DRAFT','Lawyer Rejected':'DRAFT','Lawyer Accepted':'DRAFT','Filed to Court':'SUBMITTED','Court Rejected':'DEFECTS_RETURNED','Court Accepted':'ALLOCATED','Scheduled':'IN_PROGRESS','Ongoing':'IN_PROGRESS','Judgment Delivered':'DISPOSED','Closed':'DISPOSED'};
const status=c=>LEGACY[c.status]||c.status;
function fail(message,code=400){const e=new Error(message);e.status=code;throw e;}
function allow(body,keys){for(const k of Object.keys(body))if(!keys.includes(k))fail('Unsupported field: '+k);return body;}
function reason(x){if(typeof x!=='string'||!x.trim()||x.length>2000)fail('A reason of 1–2000 characters is required');return x.trim();}
function inputs(x){if(!x||FEATURES.some((k,i)=>!Number.isInteger(x[k])||x[k]<0||x[k]>LIMITS[i])||Object.keys(x).some(k=>!FEATURES.includes(k)))fail('Provide all eight bounded integer complexity inputs');return x;}
function scoped(u,c,permission){return u.isActive && u.permissions?.includes(permission) && u.court_scope_ids?.includes(c.court_id||c.requested_court_id);}
function filter(u){
 if(u.role==='citizen')return {citizen_id:u._id};
 if(u.role==='lawyer')return {lawyer_id:u._id,lawyer_request_status:{$ne:'DECLINED'},status:{$ne:'Lawyer Rejected'}};
 if(u.role==='authorized_filer' && u.permissions?.includes('file:authorized'))return {filer_id:u._id};
 if(u.role==='judge')return {judge_id:u._id};
 if(['registry','authority'].includes(u.role)&&u.permissions?.includes(u.role==='registry'?'registry:review':'allocation:approve'))return {$or:[{court_id:{$in:u.court_scope_ids}},{court_id:{$exists:false},requested_court_id:{$in:u.court_scope_ids}}],status:{$nin:['DRAFT','Draft','Lawyer Requested','Lawyer Accepted','Lawyer Rejected']}};
 return {_id:null};
}
function partyView(c,u){
 const x=c.toObject?c.toObject():{...c};x.workflow_status=status(x);
 if(!['registry','authority'].includes(u.role))for(const k of ['category_suggestion','complexity_prediction','scrutiny_checklist','jurisdiction_basis','ai_assignment_reason','ai_assigned_judge','ai_assigned_court','verified_by','rule_version'])delete x[k];
 if(!['registry','authority'].includes(u.role)&&x.status_history)x.status_history=x.status_history.map(h=>({status:h.status,time:h.time,reason:['MANUAL_REVIEW','AUTHORITY_REVIEW','RECOMMENDATION_PENDING','REGISTERED'].includes(h.status)?'Internal registry / authority review update':h.reason}));
 if(x.documents)x.documents=x.documents.map(({_id,originalname,mimetype,uploadedAt})=>({_id,originalname,mimetype,uploadedAt}));
 return x;
}
async function getCase(req,session){const c=await Case.findOne({_id:req.params.id,...filter(req.user)}).session(session||null);if(!c)fail('Case not found or outside your scope',404);return c;}
function editOwner(u,c){return String(c.citizen_id)===String(u._id)||String(c.filer_id)===String(u._id)||(u.role==='lawyer'&&String(c.lawyer_id)===String(u._id)&&(c.lawyer_request_status==='ACCEPTED'||c.status==='Lawyer Accepted'));}
function checkVersion(c,v){if(!Number.isInteger(v)||v!==c.version)fail('Case changed. Refresh before continuing.',409);}
function transition(c,next,u,why){const previous=c.status;c.status=next;c.version+=1;c.status_history.push({previous_status:previous,status:next,actor_id:String(u._id),time:new Date(),reason:why});}
async function audit(c,u,action,why,session,refs={}){await Audit.create([{event_id:crypto.randomUUID(),case_id:c.case_id||String(c._id),actor_id:String(u._id),actor_role:u.role,action,timestamp:new Date(),correlation_id:crypto.randomUUID(),previous_status:c.status_history.at(-1)?.previous_status,new_status:c.status,reason:why,rule_version:c.rule_version,source:'SYNTHETIC',reference_ids:refs}],{session});}
async function notify(c,user,title,event,session){if(!user)return;const key=event+':'+user;await Notification.updateOne({event_key:key},{$setOnInsert:{event_key:key,user_id:user,title,message:`Synthetic prototype case ${c.case_number||c.filing_reference}: ${title}`,type:'case_update',related_case:c._id}},{upsert:true,session});}
async function transaction(fn){
 const s=await mongoose.startSession();let value;
 try {await s.withTransaction(async()=>{
  // Every operational mutation takes the same optimistic write lock. A competing
  // approval retries against committed data; replica-set transactions are mandatory.
  const state=await State.findOneAndUpdate({_id:'simulation',imported:true},{$inc:{revision:1}},{new:true,session:s});
  if(!state)fail('Import synthetic Feature 1 data before using this workflow',503);
  value=await fn(s);
 });return value;}catch(e){if(e.code===11000)fail('Duplicate or concurrent operation; refresh the case',409);if(/Transaction numbers|replica set/i.test(e.message))fail('MongoDB replica set required; no partial allocation was saved',503);throw e;}finally{await s.endSession();}
}
async function rows(kind,s){return (await Dataset.find({kind,source:{$ne:'PUBLIC_REFERENCE'}}).sort({key:1}).session(s||null).lean()).map(x=>x.row);}
function stable(x){if(Array.isArray(x))return x.map(stable);if(x&&typeof x==='object')return Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])]));return x;}
const hash=x=>crypto.createHash('sha256').update(JSON.stringify(stable(x))).digest('hex');
async function snapshot(c,s){
 const kinds=['case_categories','jurisdiction_rules','judicial_roster','judges','conflict_records','active_cases','judge_availability'];const d={};
 for(const k of kinds)d[k]=await rows(k,s);
 const clearances=await Clearance.find({case_id:c.case_id}).sort({judge_id:1}).session(s||null).lean();
 const activeIds=(await Case.find({source:'SYNTHETIC',allocation_id:{$exists:true},status:{$in:['ALLOCATED','IN_PROGRESS']}}).session(s||null).select('case_id')).map(x=>x.case_id);
 const allocated=await Allocation.find({source:'SYNTHETIC',case_id:{$in:activeIds}}).session(s||null).lean();
 const workload=[];
 for(const j of d.judges){
  const active=d.active_cases.filter(x=>x.judge_id===j.judge_id&&x.status==='ACTIVE');
  const cal=d.judge_availability.filter(x=>x.judge_id===j.judge_id&&x.date>=DAY&&x.date<=END);
  if(cal.length!==28)continue;
  const reserved=allocated.filter(x=>x.judge_id===j.judge_id);
  workload.push({judge_id:j.judge_id,horizon_start:DAY,horizon_end:END,pending_cases:active.length+reserved.length,workload_hours:Math.round((active.reduce((n,x)=>n+x.estimated_hours_in_horizon,0)+reserved.reduce((n,x)=>n+x.effort_hours,0))*1000000)/1000000,capacity_hours:cal.reduce((n,x)=>n+x.working_hours-x.leave_hours-x.admin_hours,0),booked_hearing_hours:cal.reduce((n,x)=>n+x.booked_hearing_hours,0),source:'SYNTHETIC'});
 }
 const fields=['case_id','case_number','source','status','district','registry_verified','legal_route_verified','category','subcategory','court_id','rule_version','proceeding','original_case_id','original_order_ref','committal_verified','committal_order_ref','police_station_code','complexity_inputs','version','jurisdiction_basis'];
 const caseInput=Object.fromEntries(fields.map(k=>[k,c[k]??null]));
 let original=null;if(c.original_case_id){const o=await Case.findOne({case_id:c.original_case_id,source:'SYNTHETIC'}).session(s||null);if(o)original={case_id:o.case_id,status:status(o),source:o.source,category:o.category,assigned_judge_id:o.assigned_judge_id,original_order_ref:o.final_order_ref||o.original_order_ref};}
 const accounts=await User.find({role:'judge',isActive:true,source:'SYNTHETIC'}).session(s||null).lean();
 return {case:caseInput,original_case:original,categories:d.case_categories,rules:d.jurisdiction_rules,roster:d.judicial_roster,judges:d.judges.map(j=>({...j,active:j.active&&accounts.some(u=>u.judge_id===j.judge_id&&u.court_scope_ids.includes(j.court_id))})),clearances:clearances.map(({case_id,judge_id,status,source,version})=>({case_id,judge_id,status,source,version})),conflicts:d.conflict_records,workload,planningDate:DAY,horizon:{start:DAY,end:END}};
}
async function ml(endpoint,payload){
 const url=process.env.ML_SERVICE_URL||'http://127.0.0.1:8001';
 if(!process.env.ML_SERVICE_SECRET)fail('Configure ML_SERVICE_SECRET',503);
 try{const r=await fetch(url+endpoint,{method:'POST',headers:{'Content-Type':'application/json','X-Service-Secret':process.env.ML_SERVICE_SECRET},body:JSON.stringify(payload),signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error('ML returned '+r.status);const result=await r.json();
 if(endpoint==='/recommend'&&(!result.demo_only||!['AUTHORITY_REVIEW','MANUAL_REVIEW'].includes(result.status)||!Array.isArray(result.recommendations)||!result.model_version||result.recommendations.some(x=>!/^DEMO-J\d{3}$/.test(x.judge_id)||(x.score!==null&&(!Number.isFinite(x.score)||x.score<0||x.score>1)))))throw Error('Invalid ML response');
 if(endpoint==='/classify'&&(typeof result.suggested_category!=='string'||!Number.isFinite(result.model_score)||result.model_score<0||result.model_score>1||result.registry_review_required!==true||!result.model_version))throw Error('Invalid classification response');
 if(endpoint==='/recommend'&&result.status==='AUTHORITY_REVIEW'){
 const hours={LOW:1,MEDIUM:3,HIGH:5,VERY_HIGH:8};const comp=result.complexity;
 if(!['FIXED','RANK'].includes(result.mode)||!result.rule_version||!comp||comp.prototype_hours!==hours[comp.complexity]||!Array.isArray(comp.decision_path)||!result.recommendations.length||new Set(result.recommendations.map(j=>j.judge_id)).size!==result.recommendations.length)throw Error('Invalid recommendation schema');
 if(result.mode==='FIXED'&&(result.recommendations.length!==1||result.recommendations[0].score!==null))throw Error('Invalid fixed roster response');
 if(result.mode==='RANK'&&result.recommendations.some(j=>['score','capacity_score','availability_score','balance_score','workload_hours','capacity_hours','booked_hearing_hours','variance_before','variance_after','pending_cases'].some(k=>!Number.isFinite(j[k]))))throw Error('Invalid scoring response');
 }
 return result;}catch(e){fail('ML service unavailable or invalid response. Retry recommendation; no judge has been allocated.',503);}
}
module.exports={DAY,END,FEATURES,LIMITS,LEGACY,status,fail,allow,reason,inputs,scoped,filter,partyView,getCase,editOwner,checkVersion,transition,audit,notify,transaction,rows,hash,snapshot,ml};
