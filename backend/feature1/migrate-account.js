const mongoose=require('mongoose');
const crypto=require('crypto');
const User=require('../models/User');
const {Dataset,Audit}=require('./models');
const S=require('./service');
// Explicit admin CLI only; never exposed through HTTP or inferred from job title.
async function migrate({userId,role,courts,reason,apply=false,restoreEvent}){
 if(!reason?.trim())throw Error('An explicit authorization reason is required');
 const u=await User.findById(userId);if(!u)throw Error('Account not found');
 let next;
 if(restoreEvent){const event=await Audit.findOne({event_id:restoreEvent,action:'EXPLICIT_ACCOUNT_MIGRATION',actor_id:String(u._id)});if(!event)throw Error('Matching migration audit event not found');next=event.reference_ids.before;}
 else{
  if(!['registry','authority'].includes(role))throw Error('Choose registry or authority');
  if(role==='registry'&&!['court_manager','registry'].includes(u.role))throw Error('Registry migration requires an explicitly named existing court manager/registry account');
  if(role==='authority'&&!['principal_judge','authority'].includes(u.role))throw Error('Authority migration requires an explicitly named judicial authority account');
  const available=(await S.rows('courts')).map(c=>c.court_id);if(!courts?.length||courts.some(c=>!available.includes(c)))throw Error('Explicit synthetic court scope required');
  next={role,permissions:role==='registry'?['registry:review']:['allocation:approve','conflicts:review'],court_scope_ids:courts};
 }
 const before={role:u.role,permissions:[...u.permissions],court_scope_ids:[...u.court_scope_ids]};
 if(!apply)return {dry_run:true,user_id:String(u._id),before,after:next};
 return S.transaction(async session=>{
  const updated=await User.findOneAndUpdate({_id:u._id,updatedAt:u.updatedAt},{$set:next},{new:true,session});if(!updated)throw Error('Account changed; rerun preview');
  const event=crypto.randomUUID();await Audit.create([{event_id:event,actor_id:String(u._id),actor_role:'ADMIN_CLI',action:restoreEvent?'ACCOUNT_MIGRATION_RESTORED':'EXPLICIT_ACCOUNT_MIGRATION',timestamp:new Date(),reason,reference_ids:{before,after:next,restored_event:restoreEvent},source:'SYNTHETIC'}],{session});return {event_id:event,user_id:String(u._id),before,after:next};
 });
}
module.exports={migrate};
if(require.main===module){require('dotenv').config();const args=process.argv.slice(2);const get=k=>args[args.indexOf(k)+1];(async()=>{await mongoose.connect(process.env.MONGODB_URI);console.log(JSON.stringify(await migrate({userId:get('--user-id'),role:get('--role'),courts:args.includes('--courts')?get('--courts').split(','):[],reason:args.includes('--reason')?get('--reason'):null,apply:args.includes('--apply'),restoreEvent:args.includes('--restore-event')?get('--restore-event'):null}),null,2));await mongoose.disconnect();})().catch(e=>{console.error(e.message);process.exitCode=1;mongoose.disconnect();});}
