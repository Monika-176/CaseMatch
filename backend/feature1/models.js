const mongoose = require('mongoose');
const { Schema } = mongoose;
const prefix = process.env.FEATURE1_COLLECTION_PREFIX || 'feature1_';
function model(name, fields, indexes = []) {
  const schema = new Schema(fields, { timestamps: true, collection: prefix + name });
  indexes.forEach(([keys, options]) => schema.index(keys, options));
  return mongoose.model('Feature1_' + name, schema);
}
const Dataset = model('datasets', { kind: String, key: String, row: Schema.Types.Mixed, source: String, checksum: String }, [[{kind:1,key:1},{unique:true}]]);
const Recommendation = model('recommendations', { recommendation_id: {type:String,unique:true}, case_id:String, case_version:Number, status:String, snapshot_hash:String, snapshot:Schema.Types.Mixed, result:Schema.Types.Mixed, created_by:String, source:String });
const Allocation = model('allocations', { allocation_id:{type:String,unique:true}, case_id:{type:String,unique:true}, recommendation_id:String, judge_id:String, authority_id:String, approved_at:Date, approval_reason:String, rule_version:String, model_version:String, prior_status:String,new_status:String,idempotency_key:{type:String,unique:true}, effort_hours:Number, source:String });
const Clearance = model('clearances', {case_id:String,judge_id:String,status:{type:String,enum:['CLEAR','BLOCK','UNKNOWN']},reason_code:String,reviewed_by:String,reviewed_at:Date,version:Number,source:String},[[{case_id:1,judge_id:1},{unique:true}]]);
const Audit = model('audit', {event_id:{type:String,unique:true},case_id:String,actor_id:String,actor_role:String,action:String,timestamp:Date,correlation_id:String,previous_status:String,new_status:String,reason:String,rule_version:String,model_version:String,reference_ids:Schema.Types.Mixed,source:String});
// Append-only through application code: no audit update/delete route exists.
const State = model('state', {_id:String, revision:Number, imported:Boolean, import_hash:String, planning_date:String, horizon_end:String});
module.exports={Dataset,Recommendation,Allocation,Clearance,Audit,State};
