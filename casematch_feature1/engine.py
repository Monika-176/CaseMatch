"""Synthetic-only snapshot engine. No database writes and no legal authority inferred."""
from pathlib import Path
from functools import lru_cache
import csv, statistics, math, hashlib
import joblib
import pandas as pd
P=Path(__file__).parent; D=P/'data/demo'; M=P/'models'
FEATURES=['parties','witnesses','documents','issues','charges','expert_evidence','related_cases','stage_code']
LIMITS=[10000,10000,100000,1000,1000,1,1000,3]
POINTS={'LOW':1,'MEDIUM':3,'HIGH':5,'VERY_HIGH':8}
DAY='2026-12-07'; END='2027-01-03'

def read(name):
 with (D/(name+'.csv')).open(encoding='utf-8') as f:return list(csv.DictReader(f))

@lru_cache(maxsize=2)
def model(name):
 # Only locally trained files may be loaded; train.py writes this marker last.
 if not (M/'locally_trained.sha256').exists():raise RuntimeError('Run python train.py locally before starting ML')
 expected=dict(line.split() for line in (M/'locally_trained.sha256').read_text().splitlines())
 path=M/(name+'.joblib')
 if hashlib.sha256(path.read_bytes()).hexdigest()!=expected.get(name):raise RuntimeError('Model checksum mismatch; retrain')
 return joblib.load(path)

def model_version():
 return 'DEMO-1-'+hashlib.sha256((M/'locally_trained.sha256').read_bytes()).hexdigest()[:12]

def complexity(x):
 if any(type(x.get(k)) is not int or not 0<=x[k]<=limit for k,limit in zip(FEATURES,LIMITS)):
  raise ValueError('Eight explicit bounded integer complexity inputs required')
 row={k:x[k] for k in FEATURES}; tree_model=model('complexity')
 label=str(tree_model.predict(pd.DataFrame([row],columns=FEATURES))[0]);tree=tree_model.tree_;node=0;path=[]
 while tree.children_left[node]!=tree.children_right[node]:
  key=FEATURES[tree.feature[node]];threshold=float(tree.threshold[node]);left=row[key]<=threshold
  path.append({'feature':key,'value':row[key],'operator':'<=' if left else '>','threshold':threshold})
  node=tree.children_left[node] if left else tree.children_right[node]
 return {'complexity':label,'effort_points':POINTS[label],'prototype_hours':POINTS[label],'decision_path':path,'model_version':model_version()}

def classify(text):
 if not isinstance(text,str) or not 1<=len(text.strip())<=10000:raise ValueError('Description required, maximum 10000 characters')
 clf=model('classification');probs=clf.predict_proba([text])[0];i=int(probs.argmax())
 return {'suggested_category':str(clf.classes_[i]),'model_score':float(probs[i]),'registry_review_required':True,'model_version':model_version()}

def recommend_snapshot(s):
 c=s['case'];cid=c.get('case_id');exclusions=[]
 base={'case_id':cid,'demo_only':True,'model_version':model_version(),'rule_version':c.get('rule_version'),'exclusions':exclusions,'recommendations':[], 'planning_date':DAY,'horizon_start':DAY,'horizon_end':END,'tie':False,'tie_policy':'Scores rounded to 6 decimals; ties require an explicit reason and human choice; ID order is display only.'}
 def stop(reason):return {**base,'status':'MANUAL_REVIEW','reason':reason}
 if s.get('planningDate')!=DAY or s.get('horizon')!={'start':DAY,'end':END}:return stop('UNSUPPORTED_SIMULATION_HORIZON')
 if c.get('source')!='SYNTHETIC' or c.get('district')!='CHENNAI' or c.get('registry_verified') is not True or c.get('legal_route_verified') is not True or not c.get('case_number') or c.get('status') not in ['REGISTERED','RECOMMENDATION_PENDING','AUTHORITY_REVIEW','MANUAL_REVIEW']:return stop('UNVERIFIED_OR_OUT_OF_SCOPE')
 cats=[x for x in s['categories'] if all(x.get(k)==c.get(k) for k in ['category','subcategory','proceeding'])]
 rules=[x for x in s['rules'] if all(x.get(k)==c.get(k) for k in ['court_id','district','proceeding','rule_version']) and x.get('source')=='SYNTHETIC' and x.get('status')=='ACTIVE' and x.get('effective_from','~')<=DAY<=x.get('effective_to','')]
 if len(rules)!=1 or len(cats)!=1 or cats[0]['demo_pool']!=rules[0]['court_pool']:return stop('NO_EXACT_VERIFIED_ROUTE')
 rule=rules[0];pool=rule['court_pool'];mode=rule['allocation_mode'];base['mode']=mode
 base['rule_evidence']={k:rule[k] for k in ['rule_id','court_id','court_pool','proceeding','allocation_mode','rule_version','source','effective_from','effective_to','assignment_group']}
 if not rule.get('assignment_group') or rule.get('authority_review_required') is not True:return stop('MISSING_AUTHORIZED_GROUP')
 if pool=='REVIEW' or mode not in ['FIXED','RANK']:return stop('UNSUPPORTED_ALLOCATION_MODE')
 if c.get('proceeding')=='APPEAL':
  original=s.get('original_case') or {}
  if not c.get('original_order_ref') or not c.get('original_case_id') or original.get('case_id')!=c['original_case_id'] or original.get('status')!='DISPOSED' or original.get('source')!='SYNTHETIC' or not original.get('assigned_judge_id') or original.get('original_order_ref')!=c['original_order_ref']:return stop('ORIGINAL_ORDER_NOT_VERIFIED')
  expected={'CIVIL_APPEAL':'CIVIL','CRIMINAL_APPEAL':'CRIMINAL'}
  if original.get('category')!=expected.get(c['category']):return stop('UNSUPPORTED_APPEAL_ROUTE')
 if pool=='SESSIONS_TRIAL' and not (c.get('committal_verified') is True and c.get('committal_order_ref')):return stop('COMMITTAL_ORDER_NOT_VERIFIED')
 if pool=='MAG_TRIAL' and {'SIM-MAG-EG-II':'D-1','SIM-MAG-GT-VII':'B-2','SIM-MAG-SA-IX':'J-1'}.get(c['court_id'])!=c.get('police_station_code'):return stop('NO_SYNTHETIC_STATION_MATCH')
 roster=[x for x in s['roster'] if x.get('court_id')==c['court_id'] and x.get('source')=='SYNTHETIC' and x.get('effective_from','~')<=DAY<=x.get('effective_to','') and x.get('rule_version')==rule['rule_version'] and x.get('allocation_mode')==mode and x.get('assignment_group')==rule['assignment_group']]
 if mode=='FIXED' and len(roster)!=1:return stop('FIXED_ROSTER_AMBIGUOUS')
 eligible=[]
 for j in s['judges']:
  if j.get('court_id')!=c['court_id']:continue
  jid=j['judge_id'];reasons=[]
  if j.get('source')!='SYNTHETIC' or not jid.startswith('DEMO-J'):reasons.append('NON_SYNTHETIC')
  if j.get('active') is not True:reasons.append('INACTIVE')
  if j.get('court_pool')!=pool or len([r for r in roster if r['judge_id']==jid])!=1:reasons.append('ROSTER_MISMATCH')
  records=[x for x in s['clearances']+s.get('conflicts',[]) if x.get('case_id')==cid and x.get('judge_id')==jid and x.get('source')=='SYNTHETIC']
  if any(x['status']=='BLOCK' for x in records):reasons.append('CONFLICT_BLOCK')
  elif not any(x['status']=='CLEAR' for x in records):reasons.append('CLEARANCE_UNKNOWN')
  if c['proceeding']=='APPEAL' and jid==s['original_case']['assigned_judge_id']:reasons.append('SELF_REVIEW')
  if reasons:exclusions.append({'judge_id':jid,'reason_codes':reasons})
  else:eligible.append(jid)
 base['eligible_count']=len(eligible);base['ineligible_count']=len(exclusions)
 if not eligible:return stop('NO_CLEARED_ELIGIBLE_JUDGE')
 comp=complexity(c['complexity_inputs']);base['complexity']=comp
 if mode=='FIXED':
  fixed_load=[w for w in s['workload'] if w.get('judge_id')==eligible[0] and w.get('source')=='SYNTHETIC' and w.get('horizon_start')==DAY and w.get('horizon_end')==END]
  if len(fixed_load)!=1:return stop('MISSING_FIXED_CAPACITY')
  f=fixed_load[0]
  if any(not isinstance(f.get(k),(int,float)) or not math.isfinite(f[k]) for k in ['capacity_hours','workload_hours','booked_hearing_hours']) or f['capacity_hours']<=0 or f['workload_hours']<0 or not 0<=f['booked_hearing_hours']<=f['capacity_hours']:return stop('INVALID_CAPACITY')
  if f['workload_hours']+comp['prototype_hours']>f['capacity_hours']:return stop('FIXED_CAPACITY_REQUIRES_MANUAL_REVIEW')
  if len(eligible)!=1:return stop('FIXED_DESIGNATION_NOT_CLEARED')
  return {**base,'status':'AUTHORITY_REVIEW','recommendations':[{'judge_id':eligible[0],'score':None,'reason_codes':['FIXED_DESIGNATED_ROSTER']} ]}
 data={}
 for jid in eligible:
  loads=[x for x in s['workload'] if x.get('judge_id')==jid and x.get('source')=='SYNTHETIC']
  if len(loads)!=1:return stop('MISSING_OR_AMBIGUOUS_WORKLOAD')
  x=loads[0]
  if x.get('horizon_start')!=DAY or x.get('horizon_end')!=END:return stop('INCONSISTENT_HORIZON')
  h=x['capacity_hours'];w=x['workload_hours'];b=x['booked_hearing_hours']
  if not all(isinstance(v,(float,int)) and math.isfinite(v) for v in [h,w,b]) or h<=0 or w<0 or not 0<=b<=h:return stop('INVALID_CAPACITY')
  data[jid]=(h,w,b,x['pending_cases'])
 e=comp['prototype_hours']
 if all(w+e>h for h,w,b,n in data.values()):return stop('GROUP_CAPACITY_REQUIRES_MANUAL_REVIEW')
 before=statistics.pvariance([w/h for h,w,b,n in data.values()]);after={j:statistics.pvariance([(w+(e if k==j else 0))/h for k,(h,w,b,n) in data.items()]) for j in data}
 lo=min(after.values());hi=max(after.values());results=[]
 for j,(h,w,b,n) in data.items():
  C=max(0,min(1,1-w/h));A=(h-b)/h;B=(hi-after[j])/(hi-lo) if hi>lo else .5
  results.append({'judge_id':j,'score':round(.5*C+.3*A+.2*B,6),'capacity_score':C,'availability_score':A,'balance_score':B,'workload_hours':w,'capacity_hours':h,'booked_hearing_hours':b,'pending_cases':n,'variance_before':before,'variance_after':after[j],'reason_codes':['SYNTHETIC_ELIGIBLE','CAPACITY_CALENDAR_RELATIVE_BALANCE']+(['CAPACITY_REVIEW_REQUIRED'] if w+e>h else [])})
 results.sort(key=lambda x:(-x['score'],x['judge_id']))
 return {**base,'status':'AUTHORITY_REVIEW','recommendations':results,'tie':len(results)>1 and results[0]['score']==results[1]['score'],'weights':{'capacity':.5,'availability':.3,'balance':.2,'version':'DEMO-W1'}}

# Offline regression fixture adapter only; operational API never reads CSV.
def fixture_snapshot(case_id):
 from dataset import datasets
 ds=datasets();c=next((dict(x) for x in ds['new_cases'] if x['case_id']==case_id),None)
 if c is None:return None
 c.update(status='REGISTERED',case_number='DEMO-'+case_id,rule_version='DEMO-1',complexity_inputs={k:c[k] for k in FEATURES})
 original=None
 if c['proceeding']=='APPEAL':
  c['original_order_ref']='SYNTHETIC-ORDER-'+c['original_case_id']
  original={'case_id':c['original_case_id'],'source':'SYNTHETIC','status':'DISPOSED','category':'CIVIL' if c['category']=='CIVIL_APPEAL' else 'CRIMINAL','assigned_judge_id':'DEMO-J001' if c['category']=='CIVIL_APPEAL' else 'DEMO-J007','original_order_ref':c['original_order_ref']}
 if c['committal_verified']:c['committal_order_ref']='SYNTHETIC-COMMITTAL'
 return {'case':c,'original_case':original,'categories':ds['case_categories'],'rules':ds['jurisdiction_rules'],'roster':ds['judicial_roster'],'judges':ds['judges'],'clearances':ds['conflict_clearances'],'conflicts':ds['conflict_records'],'workload':ds['judge_workload'],'planningDate':DAY,'horizon':{'start':DAY,'end':END}}

def recommend(case_id):
 s=fixture_snapshot(case_id)
 return recommend_snapshot(s) if s else {'status':'MANUAL_REVIEW','recommendations':[],'demo_only':True,'reason':'UNKNOWN_FIXTURE'}
