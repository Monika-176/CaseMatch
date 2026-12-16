const fs=require('fs');
const path=require('path');
const crypto=require('crypto');
const mongoose=require('mongoose');
const User=require('../models/User');
const Case=require('../models/Case');
const {Dataset,Clearance,State,Audit,...models}=require('./models');
const {Notification}=require('../models');
const {DAY,END,FEATURES}=require('./service');
async function importData(file=path.resolve(__dirname,'../../casematch_feature1/validated_data.json')){
 const raw=fs.readFileSync(file,'utf8');const data=JSON.parse(raw);const checksum=crypto.createHash('sha256').update(raw).digest('hex');
 for(const m of [Dataset,Clearance,State,Audit,...Object.values(models),Case,User,Notification])await m.init();
 const session=await mongoose.startSession();let report;
 try{await session.withTransaction(async()=>{
 const old=await State.findById('simulation').session(session);
 if(old?.imported){if(old.import_hash!==checksum)throw Error('Dataset changed: reviewed versioned migration required; existing data were not overwritten');report={unchanged:true,hash:checksum};return;}
 const operations=[];
 for(const [kind,rows]of Object.entries(data))for(const row of rows){
  if(!row._key||!row.source)throw Error('Run dataset.py validation first: '+kind);
  if(kind.includes('template'))throw Error('Templates must contain no seed actions');
  if(row.source==='PUBLIC_REFERENCE'&&row.allocatable!==false)throw Error('Reference data must be non-allocatable');
  operations.push({updateOne:{filter:{kind,key:row._key},update:{$setOnInsert:{kind,key:row._key,row,source:row.source,checksum}},upsert:true}});
 }
 if(operations.length)await Dataset.bulkWrite(operations,{session});
 for(const row of data.conflict_clearances)await Clearance.updateOne({case_id:row.case_id,judge_id:row.judge_id},{$setOnInsert:{...row,version:1,reviewed_by:'CONTROLLED_SYNTHETIC_FIXTURE',reviewed_at:new Date(DAY),reason_code:'SUPPLIED_FIXTURE'}},{upsert:true,session});
 await State.updateOne({_id:'simulation'},{$set:{revision:0,imported:true,import_hash:checksum,planning_date:DAY,horizon_end:END}},{upsert:true,session});
 report={unchanged:false,records:operations.length,hash:checksum};
 });return report;}finally{await session.endSession();}
}
async function seedAccounts(password){
 if(process.env.NODE_ENV==='production')throw Error('Demo seeding is disabled in production');
 if(!password||password.length<12)throw Error('Set DEMO_ACCOUNT_PASSWORD (12 or more characters)');
 const courts=(await Dataset.find({kind:'courts'}).lean()).map(x=>x.row.court_id);
 const accounts=[['citizen','Synthetic Citizen',[]],['lawyer','Synthetic Advocate',[]],['registry','Synthetic Registry Officer',['registry:review']],['authority','Synthetic Allocation Authority',['allocation:approve','conflicts:review']],['authorized_filer','Synthetic Authorized Filer',['file:authorized']]];
 for(const [role,name,permissions]of accounts){const email=role+'@demo.casematch.invalid';if(!await User.exists({email}))await User.create({email,name,password,role,permissions,court_scope_ids:courts,source:'SYNTHETIC',district:'CHENNAI'});}
 const judges=await Dataset.find({kind:'judges'}).lean();
 for(const {row:j}of judges){const email=j.judge_id.toLowerCase()+'@demo.casematch.invalid';if(!await User.exists({email}))await User.create({email,name:j.display_name+' (synthetic)',password,role:'judge',judge_id:j.judge_id,judgeId:j.judge_id,court_scope_ids:[j.court_id],court:j.court_id,source:'SYNTHETIC',district:'CHENNAI'});}
 return {accounts:accounts.length+judges.length,note:'Existing accounts and passwords left unchanged'};
}
async function seedFixtures(){
 const citizen=await User.findOne({email:'citizen@demo.casematch.invalid'});if(!citizen)throw Error('Seed accounts first');
 const fixtures=(await Dataset.find({kind:'new_cases'}).lean()).map(x=>x.row);
 for(const row of fixtures){
  if(row.proceeding==='APPEAL'&&!await Case.exists({case_id:row.original_case_id})){
   const judgeId=row.category==='CIVIL_APPEAL'?'DEMO-J001':'DEMO-J007';const j=await User.findOne({judge_id:judgeId});
   await Case.create({case_id:row.original_case_id,case_number:'DEMO/'+row.original_case_id,title:'Synthetic original proceeding',description:'Controlled fictional disposed appeal fixture; not a public record.',case_type:'Other',citizen_id:citizen._id,source:'SYNTHETIC',status:'DISPOSED',category:row.category==='CIVIL_APPEAL'?'CIVIL':'CRIMINAL',judge_id:j._id,assigned_judge_id:judgeId,original_order_ref:'SYNTHETIC-ORDER-'+row.original_case_id,judgment:'Synthetic fixture final order'});
  }
  if(await Case.exists({case_id:row.case_id}))continue;
  const fields={...row};delete fields.documents;delete fields._key;
  await Case.create({...fields,title:'Synthetic fixture '+row.case_id,description:row.description,case_type:'Other',citizen_id:citizen._id,filer_id:citizen._id,status:'REGISTERED',case_number:'DEMO/'+row.case_id,filing_reference:'FIXTURE-'+row.case_id,requested_court_id:row.court_id,rule_version:'DEMO-1',version:1,registered_at:new Date(DAY),original_order_ref:row.proceeding==='APPEAL'?'SYNTHETIC-ORDER-'+row.original_case_id:undefined,committal_order_ref:row.committal_verified?'SYNTHETIC-COMMITTAL':undefined,complexity_inputs:Object.fromEntries(FEATURES.map(k=>[k,row[k]])),jurisdiction_basis:{territorial:'Controlled synthetic Chennai fixture',subject:'Supplied synthetic rule',monetary:'Synthetic review only',competence:'Demo court pool'},status_history:[{status:'REGISTERED',actor_id:'CONTROLLED_FIXTURE',time:new Date(DAY),reason:'Synthetic regression fixture'}]});
 }
}
module.exports={importData,seedAccounts,seedFixtures};
if(require.main===module){require('dotenv').config();(async()=>{await mongoose.connect(process.env.MONGODB_URI);console.log(await importData());console.log(await seedAccounts(process.env.DEMO_ACCOUNT_PASSWORD));if(process.argv.includes('--fixtures'))await seedFixtures();await mongoose.disconnect();})().catch(e=>{console.error(e.message);process.exitCode=1;mongoose.disconnect();});}
