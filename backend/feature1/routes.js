const { visibleCases } = require('./recordVisibility');
const express=require('express');
const crypto=require('crypto');
const fs=require('fs/promises');
const path=require('path');
const Case=require('../models/Case');
const User=require('../models/User');
const Hearing=require('../models/Hearing');
const {protect,authorize}=require('../middleware/auth');
const {Dataset,Recommendation,Allocation,Clearance,Audit}=require('./models');
const S=require('./service');
const router=express.Router();router.use(protect);
const wrap=fn=>async(req,res,next)=>{try{await fn(req,res);}catch(e){next(e);}};
const send=(res,data)=>res.json({success:true,data});
const FILING=['title','description','case_type','priority','district','requested_court_id','category','subcategory','proceeding','police_station_code','claim_value_inr','original_case_id','original_order_ref','statutory_provisions','complexity_inputs'];
function validateFiling(b){
 for(const k of ['title','description'])if(k in b&&(typeof b[k]!=='string'||!b[k].trim()||b[k].length>(k==='title'?200:10000)))S.fail('Invalid '+k);
 for(const k of FILING.filter(x=>!['title','description','claim_value_inr','complexity_inputs'].includes(x)))if(k in b&&(typeof b[k]!=='string'||b[k].length>2000))S.fail('Invalid '+k);
 if('claim_value_inr'in b&&b.claim_value_inr!==null&&(!Number.isFinite(b.claim_value_inr)||b.claim_value_inr<0))S.fail('Invalid claim value');
 if(b.proceeding&&!['ORIGINAL','APPEAL'].includes(b.proceeding))S.fail('Invalid proceeding');
 if(b.complexity_inputs)S.inputs(b.complexity_inputs);
}
const guard=(role,perm)=>[authorize(role), (req,res,next)=>req.user.permissions.includes(perm)?next():res.status(403).json({success:false,message:'Explicit permission required'})];
async function action(req,res,fn){const data=await S.transaction(async s=>{const c=await S.getCase(req,s);await fn(c,s);return S.partyView(c,req.user);});send(res,data);}
router.get('/feature1/catalog',wrap(async(req,res)=>send(res,{courts:await S.rows('courts'),categories:await S.rows('case_categories'),planning_date:S.DAY,horizon_end:S.END,demo_only:true,sample_enabled:req.demoSession===true})));
router.get('/cases',wrap(async(req,res)=>{const cases=await Case.find({...S.filter(req.user), ...visibleCases}).populate('judge_id','name court').populate('lawyer_id','name').populate('citizen_id','name').sort({createdAt:-1});send(res,cases.map(c=>S.partyView(c,req.user)));}));
router.get('/judge/cases',authorize('judge'),wrap(async(req,res)=>send(res,(await Case.find({...S.filter(req.user), ...visibleCases})).map(c=>S.partyView(c,req.user)))));
router.get('/cases/requests',authorize('lawyer'),wrap(async(req,res)=>send(res,await Case.find({...visibleCases,lawyer_id:req.user._id,$or:[{lawyer_request_status:'PENDING'},{status:'Lawyer Requested'}]}).populate('citizen_id','name'))));
router.post('/cases/search',wrap(async(req,res)=>{S.allow(req.body,['case_number']);const c=await Case.findOne({...visibleCases,case_number:req.body.case_number,...S.filter(req.user)}).populate('judge_id','name court').populate('citizen_id','name').populate('lawyer_id','name');if(!c)S.fail('Case not found',404);res.json({success:true,case:S.partyView(c,req.user),hearings:await Hearing.find({case_id:c._id}).sort({scheduled_date:1})});}));
router.get('/cases/:id',wrap(async(req,res)=>send(res,S.partyView(await S.getCase(req),req.user))));
router.post('/cases',authorize('citizen','authorized_filer'),wrap(async(req,res)=>{
 S.allow(req.body,[...FILING,'lawyer_id','submitNow','sampleDocument']);validateFiling(req.body);
 if(req.user.role==='authorized_filer'&&!req.user.permissions.includes('file:authorized'))S.fail('Controlled filer permission required',403);
 const data=await S.transaction(async s=>{
  const {lawyer_id,submitNow,sampleDocument,...fields}=req.body;
  if ([submitNow,sampleDocument].some(value=>value!==undefined && typeof value!=='boolean')) S.fail('Filing options must be booleans');
  if (submitNow && lawyer_id) S.fail('Submit an optional lawyer request as a draft');
  if (sampleDocument && !req.demoSession) S.fail('Demo session required',403);
  if (submitNow) {
   if (!fields.title?.trim() || !fields.description?.trim() || !await Dataset.exists({kind:'courts','row.court_id':fields.requested_court_id,source:'SYNTHETIC'}).session(s)) S.fail('Title, summary and supported court required');
   if (req.user.role==='authorized_filer' && !req.user.court_scope_ids.includes(fields.requested_court_id)) S.fail('Court outside scope',403);
  }
  if(lawyer_id&&!await User.findOne({_id:lawyer_id,role:'lawyer',isActive:true}).session(s))S.fail('Active lawyer required');
  const c=new Case({...fields,case_id:'DEMO-'+crypto.randomUUID(),filing_reference:'FILING-'+crypto.randomUUID(),citizen_id:req.user._id,filer_id:req.user._id,lawyer_id:lawyer_id||undefined,lawyer_request_status:lawyer_id?'PENDING':'NONE',source:'SYNTHETIC',status:'DRAFT',district:fields.district||'CHENNAI',case_type:fields.case_type||'Other',proceeding:fields.proceeding||'ORIGINAL'});
  S.transition(c,'DRAFT',req.user,'Synthetic draft created');await c.save({session:s});await S.audit(c,req.user,'DRAFT_CREATED','Synthetic filing',s);
  if (sampleDocument) c.documents.push({filename:'property-exhibits-fixture',originalname:'Property exhibit index.txt',mimetype:'text/plain'});
  if (submitNow) {
   c.submitted_at=new Date();
   S.transition(c,'SUBMITTED',req.user,'Submitted for registry verification');
   await S.audit(c,req.user,'SUBMITTED','Filing submitted',s);
   await S.notify(c,c.citizen_id,'Submitted for scrutiny',c.case_id+':submit:'+c.version,s);
  }
  await c.save({session:s});
  if(lawyer_id)await S.notify(c,lawyer_id,'New lawyer request',c.case_id+':request:'+c.version,s);return S.partyView(c,req.user);
 });res.status(201).json({success:true,data});
}));
router.patch('/cases/:id',wrap(async(req,res)=>{S.allow(req.body,[...FILING,'caseVersion']);validateFiling(req.body);await action(req,res,async(c,s)=>{
 if(!S.editOwner(req.user,c)||!['DRAFT','DEFECTS_RETURNED'].includes(S.status(c)))S.fail('Only the authorized filer can correct a draft or returned filing',403);S.checkVersion(c,req.body.caseVersion);
 const {caseVersion,...fields}=req.body;Object.assign(c,fields);c.registry_verified=false;c.legal_route_verified=false;S.transition(c,S.status(c),req.user,'Filing corrected');await c.save({session:s});await S.audit(c,req.user,'FILING_EDITED','Correction',s);
});}));
router.post('/cases/:id/request-lawyer',authorize('citizen'),wrap(async(req,res)=>{S.allow(req.body,['lawyer_id','caseVersion']);await action(req,res,async(c,s)=>{S.checkVersion(c,req.body.caseVersion);if(S.status(c)!=='DRAFT'||!S.editOwner(req.user,c))S.fail('Draft required');if(!await User.findOne({_id:req.body.lawyer_id,role:'lawyer',isActive:true}).session(s))S.fail('Active lawyer required');c.lawyer_id=req.body.lawyer_id;c.lawyer_request_status='PENDING';S.transition(c,'DRAFT',req.user,'Optional lawyer request');await c.save({session:s});await S.notify(c,c.lawyer_id,'New lawyer request',c.case_id+':request:'+c.version,s);await S.audit(c,req.user,'LAWYER_REQUESTED','Optional request',s);});}));
for(const decision of ['accept','reject'])router.patch('/cases/:id/lawyer-'+decision,authorize('lawyer'),wrap(async(req,res)=>{S.allow(req.body,['reason','caseVersion']);await action(req,res,async(c,s)=>{
 if(String(c.lawyer_id)!==String(req.user._id)||!['PENDING'].includes(c.lawyer_request_status)&&c.status!=='Lawyer Requested')S.fail('No pending client authorization',409);
 const why=decision==='reject'?S.reason(req.body.reason):'Lawyer accepted request';c.lawyer_request_status=decision==='accept'?'ACCEPTED':'DECLINED';c.lawyer_reject_reason=decision==='reject'?why:undefined;
 S.transition(c,'DRAFT',req.user,why);await c.save({session:s});await S.audit(c,req.user,'LAWYER_'+decision.toUpperCase(),why,s);await S.notify(c,c.citizen_id,why,c.case_id+':lawyer:'+c.version,s);
});}));
router.post('/cases/:id/submit',wrap(async(req,res)=>{S.allow(req.body,['caseVersion']);await action(req,res,async(c,s)=>{
 S.checkVersion(c,req.body.caseVersion);if(!S.editOwner(req.user,c)||!['DRAFT','DEFECTS_RETURNED'].includes(S.status(c)))S.fail('Draft/returned case and filer authorization required',403);
 if(req.user.role==='authorized_filer'&&!req.user.court_scope_ids.includes(c.requested_court_id))S.fail('Filer court outside authorized scope',403);
 if(!c.title||!c.description||!c.requested_court_id)S.fail('Title, description and requested demo court are required');
 if(!await Dataset.exists({kind:'courts','row.court_id':c.requested_court_id,source:'SYNTHETIC'}).session(s))S.fail('Unsupported requested court');
 c.submitted_at=new Date();c.registry_verified=false;c.legal_route_verified=false;S.transition(c,'SUBMITTED',req.user,'Submitted for registry scrutiny');await c.save({session:s});await S.audit(c,req.user,'SUBMITTED','Filing submitted',s);
 await S.notify(c,c.citizen_id,'Submitted for scrutiny',c.case_id+':submit:'+c.version,s);
});}));
// Attachments are private demo PDF/text only. Clients cannot supply filesystem paths.
router.post('/cases/:id/documents',wrap(async(req,res)=>{
 S.allow(req.body,['filename','mimetype','content_base64','caseVersion']);const b=req.body;
 if(typeof b.filename!=='string'||b.filename.length>180||!['application/pdf','text/plain'].includes(b.mimetype)||typeof b.content_base64!=='string'||b.content_base64.length>2800000)S.fail('PDF or plain text, maximum 2 MB');
 const bytes=Buffer.from(b.content_base64,'base64');if(!bytes.length||bytes.length>2*1024*1024||(b.mimetype==='application/pdf'&&bytes.subarray(0,5).toString()!=='%PDF-'))S.fail('Invalid attachment');
 const storage=path.resolve(__dirname,'../uploads/feature1');await fs.mkdir(storage,{recursive:true});const filename=crypto.randomUUID();const target=path.join(storage,filename);
 await fs.writeFile(target,bytes,{flag:'wx'});
 try{await action(req,res,async(c,s)=>{S.checkVersion(c,b.caseVersion);if(!S.editOwner(req.user,c)||!['DRAFT','DEFECTS_RETURNED'].includes(S.status(c)))S.fail('Filing not editable',403);c.documents.push({filename,originalname:path.basename(b.filename),mimetype:b.mimetype,path:target});S.transition(c,S.status(c),req.user,'Document attached');await c.save({session:s});await S.audit(c,req.user,'DOCUMENT_ATTACHED','Private prototype attachment',s);});}catch(e){await fs.unlink(target);throw e;}
}));
router.get('/cases/:id/documents/:documentId',wrap(async(req,res)=>{const c=await S.getCase(req);const d=c.documents.id(req.params.documentId);if(!d)S.fail('Document not found',404);if(d.filename==='property-exhibits-fixture')return res.attachment(d.originalname).type('text/plain').send('Fictional property suit: exhibit index. Sale deeds, survey sketch, site plan, boundary photographs, access agreement, notice and reply.');const root=path.resolve(__dirname,'../uploads');const target=path.resolve(d.path||'');if(!target.startsWith(root+path.sep))S.fail('Unsupported legacy document path',403);res.set('X-Content-Type-Options','nosniff');res.type(d.mimetype||'application/octet-stream');res.download(target,d.originalname);}));
router.get('/registry/queue',...guard('registry','registry:review'),wrap(async(req,res)=>send(res,await Case.find({...S.filter(req.user), ...visibleCases}).sort({submitted_at:1}))));
router.post('/registry/cases/:id/start',...guard('registry','registry:review'),wrap(async(req,res)=>{S.allow(req.body,['caseVersion','intakeChecks']);await action(req,res,async(c,s)=>{S.checkVersion(c,req.body.caseVersion);if(S.status(c)!=='SUBMITTED')S.fail('Submitted case required',409);if(req.body.intakeChecks){
 const checks=req.body.intakeChecks;S.allow(checks,['filing','documents','fees']);
 if(!['filing','documents','fees'].every(k=>checks[k]===true))S.fail('Verify filing, documents and fees before forwarding');
 c.scrutiny_checklist=checks;
 c.category_suggestion=await S.ml('/classify',{description:c.description});
 }S.transition(c,'UNDER_SCRUTINY',req.user,'Registry scrutiny started');await c.save({session:s});await S.audit(c,req.user,'SCRUTINY_STARTED','Review started',s);});}));
router.post('/registry/cases/:id/return-defects',...guard('registry','registry:review'),wrap(async(req,res)=>{S.allow(req.body,['reason','caseVersion']);const why=S.reason(req.body.reason);await action(req,res,async(c,s)=>{S.checkVersion(c,req.body.caseVersion);if(!['SUBMITTED','UNDER_SCRUTINY','MANUAL_REVIEW','REGISTERED'].includes(S.status(c)))S.fail('Case cannot be returned now',409);c.defect_reasons=why;c.registry_verified=false;c.legal_route_verified=false;S.transition(c,'DEFECTS_RETURNED',req.user,why);await c.save({session:s});await Recommendation.updateMany({case_id:c.case_id,status:'READY'},{$set:{status:'STALE'}},{session:s});await S.audit(c,req.user,'DEFECTS_RETURNED',why,s);for(const u of [c.citizen_id,c.lawyer_id])await S.notify(c,u,'Defects returned: '+why,c.case_id+':defects:'+c.version,s);});}));
router.post('/registry/cases/:id/classify',...guard('registry','registry:review'),wrap(async(req,res)=>{S.allow(req.body,['caseVersion']);await action(req,res,async(c,s)=>{S.checkVersion(c,req.body.caseVersion);if(!['SUBMITTED','UNDER_SCRUTINY'].includes(S.status(c)))S.fail('Scrutiny case required');c.category_suggestion=await S.ml('/classify',{description:c.description});S.transition(c,S.status(c),req.user,'ML category suggestion; registry confirmation required');await c.save({session:s});await S.audit(c,req.user,'CATEGORY_SUGGESTED','Suggestion only',s);});}));
const VERIFIED=['court_id','category','subcategory','proceeding','police_station_code','claim_value_inr','original_case_id','original_order_ref','committal_verified','committal_order_ref','statutory_provisions','jurisdiction_basis','complexity_inputs','scrutiny_checklist'];
router.post('/registry/cases/:id/verify-register',...guard('registry','registry:review'),wrap(async(req,res)=>{
 S.allow(req.body,[...VERIFIED,'caseVersion','reason','recommendNow']);const why=S.reason(req.body.reason);S.inputs(req.body.complexity_inputs);
 for(const k of VERIFIED.filter(x=>!['claim_value_inr','committal_verified','jurisdiction_basis','complexity_inputs','scrutiny_checklist'].includes(x)))if(k in req.body&&(typeof req.body[k]!=='string'||req.body[k].length>2000))S.fail('Invalid verified field: '+k);
 if('committal_verified'in req.body&&typeof req.body.committal_verified!=='boolean')S.fail('Committal verification must be boolean');
 if(req.body.claim_value_inr!=null&&(!Number.isFinite(req.body.claim_value_inr)||req.body.claim_value_inr<0))S.fail('Invalid claim value');
 if(req.body.jurisdiction_basis)S.allow(req.body.jurisdiction_basis,['territorial','subject','monetary','competence']);
 if(req.body.scrutiny_checklist)S.allow(req.body.scrutiny_checklist,['filing','documents','fees','category','route','competence']);
 await action(req,res,async(c,s)=>{
 S.checkVersion(c,req.body.caseVersion);if(!['SUBMITTED','UNDER_SCRUTINY'].includes(S.status(c)))S.fail('Submitted scrutiny case required',409);
 if(req.body.recommendNow===true && S.status(c)!=='UNDER_SCRUTINY')S.fail('Forward the filing to scrutiny first',409);
 const b=req.body;if(!req.user.court_scope_ids.includes(b.court_id))S.fail('Court outside scope',403);
 const checklist=['filing','documents','fees','category','route','competence'];if(checklist.some(k=>b.scrutiny_checklist?.[k]!==true))S.fail('Complete every scrutiny check');
 if(['territorial','subject','monetary','competence'].some(k=>typeof b.jurisdiction_basis?.[k]!=='string'||!b.jurisdiction_basis[k].trim()))S.fail('Record verified jurisdiction evidence for all four criteria');
 const rules=(await S.rows('jurisdiction_rules',s)).filter(r=>r.court_id===b.court_id&&r.proceeding===b.proceeding&&r.status==='ACTIVE'&&r.effective_from<=S.DAY&&r.effective_to>=S.DAY);
 const cats=(await S.rows('case_categories',s)).filter(x=>x.category===b.category&&x.subcategory===b.subcategory&&x.proceeding===b.proceeding);
 if(c.district!=='CHENNAI'||rules.length!==1||cats.length!==1||rules[0].court_pool!==cats[0].demo_pool)S.fail('Unsupported court route; refer for manual review');
 if(b.proceeding==='APPEAL'){
  const original=await Case.findOne({case_id:b.original_case_id,source:'SYNTHETIC'}).session(s);
  const expected=b.category==='CIVIL_APPEAL'?'CIVIL':b.category==='CRIMINAL_APPEAL'?'CRIMINAL':null;
  if(!original||S.status(original)!=='DISPOSED'||!original.assigned_judge_id||!b.original_order_ref||(original.final_order_ref||original.original_order_ref)!==b.original_order_ref||original.category!==expected)S.fail('Verified linked disposed original proceeding and matching final order required');
 }
 if(rules[0].court_pool==='SESSIONS_TRIAL'&&(b.committal_verified!==true||!b.committal_order_ref?.trim()))S.fail('Verified committal order required');
 if(rules[0].court_pool==='MAG_TRIAL'&&({'SIM-MAG-EG-II':'D-1','SIM-MAG-GT-VII':'B-2','SIM-MAG-SA-IX':'J-1'}[b.court_id]!==b.police_station_code))S.fail('Synthetic station route mismatch');
 for(const k of VERIFIED)if(k in b)c[k]=b[k];
 c.rule_version=rules[0].rule_version;c.registry_verified=true;c.legal_route_verified=true;c.verified_by=req.user._id;c.verified_at=new Date();c.registered_at=c.registered_at||new Date();c.case_number=c.case_number||'DEMO/CHN/2026/'+crypto.randomUUID();
 S.transition(c,'REGISTERED',req.user,why);await c.save({session:s});await S.audit(c,req.user,'REGISTERED',why,s);for(const u of [c.citizen_id,c.lawyer_id])await S.notify(c,u,'Registered; allocation awaits review',c.case_id+':registered:'+c.version,s);
 if (b.recommendNow === true) await generateRecommendation(c,req.user,s);
 });
}));
router.post('/registry/cases/:id/manual-review',...guard('registry','registry:review'),wrap(async(req,res)=>{S.allow(req.body,['reason','caseVersion']);const why=S.reason(req.body.reason);await action(req,res,async(c,s)=>{S.checkVersion(c,req.body.caseVersion);if(['ALLOCATED','IN_PROGRESS','DISPOSED'].includes(S.status(c)))S.fail('Cannot refer an allocated case');S.transition(c,'MANUAL_REVIEW',req.user,why);await c.save({session:s});await S.audit(c,req.user,'MANUAL_REVIEW',why,s);});}));
async function generateRecommendation(c,actor,s){
 S.transition(c,'AUTHORITY_REVIEW',actor,'Recommendation requested');let snap=await S.snapshot(c,s);let r;
 try{r=await S.ml('/recommend',snap);}catch(e){if(e.status!==503)throw e;r={status:'MANUAL_REVIEW',recommendations:[],exclusions:[],reason:e.message,demo_only:true};}
 if(r.status==='MANUAL_REVIEW'){c.status='MANUAL_REVIEW';c.status_history[c.status_history.length-1].status='MANUAL_REVIEW';snap=await S.snapshot(c,s);}
 c.complexity_prediction=r.complexity;await c.save({session:s});await Recommendation.updateMany({case_id:c.case_id,status:{$in:['READY','MANUAL_REVIEW','PENDING']}},{$set:{status:'SUPERSEDED'}},{session:s});
 const [result]=await Recommendation.create([{recommendation_id:crypto.randomUUID(),case_id:c.case_id,case_version:c.version,status:r.status==='AUTHORITY_REVIEW'?'READY':'MANUAL_REVIEW',snapshot_hash:S.hash(snap),snapshot:snap,result:r,created_by:String(actor._id),source:'SYNTHETIC'}],{session:s});await S.audit(c,actor,'RECOMMENDATION_CREATED',r.reason||'Awaiting competent authority',s,{recommendation_id:result.recommendation_id});
 return result;
}
router.post('/registry/cases/:id/recommend',...guard('registry','registry:review'),wrap(async(req,res)=>{
 S.allow(req.body,['caseVersion']);let result;
 await S.transaction(async s=>{const c=await S.getCase(req,s);S.checkVersion(c,req.body.caseVersion);if(!['REGISTERED','AUTHORITY_REVIEW','MANUAL_REVIEW'].includes(S.status(c))||!c.registry_verified)S.fail('Verified registered case required');
 result=await generateRecommendation(c,req.user,s);
 });send(res,result);
}));
router.get('/authority/allocations/pending',...guard('authority','allocation:approve'),wrap(async(req,res)=>send(res,await Case.find({...S.filter(req.user),...visibleCases,status:{$in:['REGISTERED','AUTHORITY_REVIEW','MANUAL_REVIEW']}}))));
router.get('/authority/cases/:id/recommendations',...guard('authority','allocation:approve'),wrap(async(req,res)=>{const c=await S.getCase(req);send(res,{case:c,recommendations:await Recommendation.find({case_id:c.case_id}).select('-snapshot').sort({createdAt:-1}),judges:(await S.rows('judges')).filter(j=>j.court_id===c.court_id),clearances:await Clearance.find({case_id:c.case_id}),audit:await Audit.find({case_id:c.case_id}).sort({timestamp:1})});}));
router.put('/authority/cases/:id/clearances/:judgeId',...guard('authority','allocation:approve'),wrap(async(req,res)=>{
 if(!req.user.permissions.includes('conflicts:review'))S.fail('Conflict reviewer permission required',403);S.allow(req.body,['status','reason','caseVersion','recommendNow']);const why=S.reason(req.body.reason);
 if(!['CLEAR','BLOCK','UNKNOWN'].includes(req.body.status))S.fail('Invalid clearance');
 await action(req,res,async(c,s)=>{S.checkVersion(c,req.body.caseVersion);if(!c.registry_verified||!['REGISTERED','AUTHORITY_REVIEW','MANUAL_REVIEW'].includes(c.status))S.fail('Registered unallocated case required');
 const j=(await S.rows('judges',s)).find(x=>x.judge_id===req.params.judgeId&&x.court_id===c.court_id&&x.source==='SYNTHETIC');if(!j)S.fail('Judge outside the verified court',403);
 if(req.body.status==='CLEAR'&&(await S.rows('conflict_records',s)).some(x=>x.case_id===c.case_id&&x.judge_id===j.judge_id&&x.status==='BLOCK'))S.fail('Known block cannot be overridden');
 await Clearance.updateOne({case_id:c.case_id,judge_id:j.judge_id},{$set:{status:req.body.status,reason_code:why,reviewed_by:String(req.user._id),reviewed_at:new Date(),source:'SYNTHETIC'},$inc:{version:1}},{upsert:true,session:s});
 S.transition(c,'REGISTERED',req.user,'Conflict review updated; fresh recommendation required');await c.save({session:s});await Recommendation.updateMany({case_id:c.case_id,status:'READY'},{$set:{status:'STALE'}},{session:s});await S.audit(c,req.user,'CLEARANCE_REVIEWED','Restricted conflict review',s,{judge_id:j.judge_id});
 if (req.body.recommendNow === true) await generateRecommendation(c,req.user,s);
 });
}));
router.post('/authority/cases/:id/approve',...guard('authority','allocation:approve'),wrap(async(req,res)=>{
 S.allow(req.body,['recommendationId','judgeId','caseVersion','reason','idempotencyKey']);const b=req.body;
 if(typeof b.idempotencyKey!=='string'||b.idempotencyKey.length<8||b.idempotencyKey.length>100)S.fail('Unique idempotency key required');
 const allocation=await S.transaction(async s=>{
 const c=await S.getCase(req,s);const prior=await Allocation.findOne({idempotency_key:b.idempotencyKey}).session(s);
 if(prior){if(prior.case_id!==c.case_id||prior.authority_id!==String(req.user._id)||prior.recommendation_id!==b.recommendationId||prior.judge_id!==b.judgeId)S.fail('Idempotency key already used',409);return prior;}
 S.checkVersion(c,b.caseVersion);if(c.source!=='SYNTHETIC'||c.status!=='AUTHORITY_REVIEW'||c.allocation_id)S.fail('Case not ready for allocation',409);
 const run=await Recommendation.findOne({recommendation_id:b.recommendationId,case_id:c.case_id,status:'READY',case_version:c.version}).session(s);if(!run)S.fail('Stale recommendation; generate again',409);
 const snap=await S.snapshot(c,s);if(S.hash(snap)!==run.snapshot_hash)S.fail('Eligibility or workload changed; generate a fresh recommendation',409);
 const current=await S.ml('/recommend',snap);if(S.hash(current)!==S.hash(run.result))S.fail('Model or recommendation changed; generate again',409);
 const candidate=current.recommendations.find(x=>x.judge_id===b.judgeId);if(current.status!=='AUTHORITY_REVIEW'||!candidate)S.fail('Selected judge is not currently eligible',409);
 if(candidate.reason_codes?.includes('CAPACITY_REVIEW_REQUIRED'))S.fail('Selected candidate needs manual capacity review; no allocation made',409);
 if(current.mode==='FIXED'&&(current.recommendations.length!==1||candidate.judge_id!==current.recommendations[0].judge_id))S.fail('Fixed designated judge required');
 const why=(current.tie||current.recommendations[0].judge_id!==b.judgeId)?S.reason(b.reason):(b.reason?.trim()||'Approved eligible recommended candidate');
 const judge=await User.findOne({role:'judge',judge_id:b.judgeId,isActive:true,source:'SYNTHETIC',court_scope_ids:c.court_id}).session(s);if(!judge)S.fail('Active mapped judge account required',409);
 const id=crypto.randomUUID();const [a]=await Allocation.create([{allocation_id:id,case_id:c.case_id,recommendation_id:run.recommendation_id,judge_id:b.judgeId,authority_id:String(req.user._id),approved_at:new Date(),approval_reason:why,rule_version:current.rule_version,model_version:current.model_version,prior_status:c.status,new_status:'ALLOCATED',idempotency_key:b.idempotencyKey,effort_hours:current.complexity.prototype_hours,source:'SYNTHETIC'}],{session:s});
 c.assigned_judge_id=b.judgeId;c.judge_id=judge._id;c.allocation_id=id;c.court=c.court_id;S.transition(c,'ALLOCATED',req.user,'Competent authority approved allocation');await c.save({session:s});run.status='APPROVED';await run.save({session:s});await S.audit(c,req.user,'ALLOCATION_APPROVED',why,s,{allocation_id:id,recommendation_id:run.recommendation_id,model_version:current.model_version});
 // Notifications share the transaction and become visible only after commit.
 for(const u of [judge._id,c.citizen_id,c.lawyer_id])await S.notify(c,u,'Allocation approved',id+':allocated',s);
 return a;
 });send(res,allocation);
}));
router.post('/authority/cases/:id/return',...guard('authority','allocation:approve'),wrap(async(req,res)=>{S.allow(req.body,['reason','caseVersion']);const why=S.reason(req.body.reason);await action(req,res,async(c,s)=>{S.checkVersion(c,req.body.caseVersion);if(!['AUTHORITY_REVIEW','MANUAL_REVIEW','REGISTERED'].includes(c.status))S.fail('Review case required');S.transition(c,'MANUAL_REVIEW',req.user,why);await c.save({session:s});await Recommendation.updateMany({case_id:c.case_id,status:'READY'},{$set:{status:'RETURNED'}},{session:s});await S.audit(c,req.user,'AUTHORITY_RETURNED',why,s);});}));
for(const endpoint of ['close','judgment'])router.patch('/cases/:id/'+endpoint,authorize('judge'),wrap(async(req,res)=>{
 S.allow(req.body,['remarks','judgment','verdict']);const judgment=S.reason(req.body.judgment||req.body.remarks);
 await action(req,res,async(c,s)=>{if(!['ALLOCATED','IN_PROGRESS'].includes(S.status(c))||String(c.judge_id)!==String(req.user._id))S.fail('Assigned active case required',403);c.judgment=judgment;c.judgment_date=new Date();c.judgment_by=req.user._id;c.closed_date=new Date();c.final_order_ref='DEMO-ORDER-'+(c.case_id||c._id);if(req.body.verdict)c.verdict=req.body.verdict;S.transition(c,'DISPOSED',req.user,'Final order recorded');await c.save({session:s});await Hearing.updateMany({case_id:c._id,status:'Scheduled'},{$set:{status:'Cancelled'}},{session:s});await S.audit(c,req.user,'DISPOSED','Final order recorded',s);for(const u of [c.citizen_id,c.lawyer_id])await S.notify(c,u,'Final order available',c.case_id+':disposed',s);});
}));
// Retired unsafe assignment endpoints never fall through to legacy handlers.
router.all(['/cases/:id/court-accept','/cases/:id/court-reject','/cases/:id/reassign','/cases/:id/file-to-court'],(req,res)=>res.status(410).json({success:false,message:'Use registry scrutiny and competent authority approval workflow.'}));
module.exports=router;
