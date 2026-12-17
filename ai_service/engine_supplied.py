"""Offline synthetic demonstration only. Never use public references to authorize allocation."""
from pathlib import Path
import csv, json, math, statistics, datetime
import joblib
import pandas as pd
P=Path(__file__).parent; D=P/'data/demo'; M=P/'models'
FEATURES=['parties','witnesses','documents','issues','charges','expert_evidence','related_cases','stage_code']
POINTS={'LOW':1,'MEDIUM':3,'HIGH':5,'VERY_HIGH':8}
def read(name):
 with (D/(name+'.csv')).open(encoding='utf-8') as f:return list(csv.DictReader(f))
def complexity(x):
 model=joblib.load(M/'complexity.joblib'); row={k:int(x[k]) for k in FEATURES}
 if any(v<0 for v in row.values()) or row['expert_evidence'] not in (0,1) or row['stage_code'] not in range(4):raise ValueError('Invalid complexity features')
 X=pd.DataFrame([row],columns=FEATURES); label=str(model.predict(X)[0]); tree=model.tree_; node=0; path=[]
 while tree.children_left[node]!=tree.children_right[node]:
  key=FEATURES[tree.feature[node]]; threshold=float(tree.threshold[node]); v=row[key]; left=v<=threshold
  path.append({'feature':key,'value':v,'operator':'<=' if left else '>','threshold':threshold});node=tree.children_left[node] if left else tree.children_right[node]
 return {'complexity':label,'effort_points':POINTS[label],'prototype_hours':POINTS[label],'decision_path':path,'model_version':'DEMO-1'}
def classify(text):
 model=joblib.load(M/'classification.joblib'); probs=model.predict_proba([text])[0];i=int(probs.argmax());return {'suggested_category':str(model.classes_[i]),'model_score':float(probs[i]),'registry_review_required':True}
def recommend(case_id):
 cases={c['case_id']:c for c in read('new_cases')};c=cases.get(case_id)
 def stop(reason):return {'case_id':case_id,'status':'MANUAL_REVIEW','reason':reason,'demo_only':True,'recommendations':[]}
 if c is None:return stop('Only seeded fictional filings supported')
 if c['source']!='SYNTHETIC' or c['district']!='CHENNAI' or c['registry_verified']!='True' or c['legal_route_verified']!='True':return stop('Unverified or out of scope')
 cat=[x for x in read('case_categories') if x['category']==c['category'] and x['subcategory']==c['subcategory'] and x['proceeding']==c['proceeding']]
 rules=[x for x in read('jurisdiction_rules') if x['court_id']==c['court_id'] and x['district']==c['district'] and x['proceeding']==c['proceeding'] and x['source']=='SYNTHETIC']
 if len(rules)!=1 or len(cat)!=1 or cat[0]['demo_pool']!=rules[0]['court_pool']:return stop('No exact rule match')
 rule=rules[0];pool=rule['court_pool']; mode=rule['allocation_mode']
 if c['proceeding']=='APPEAL' and not c['original_case_id']:return stop('Original judgment reference missing')
 if pool=='SESSIONS_TRIAL' and c['committal_verified']!='True':return stop('Committal/exception not verified')
 if pool=='MAG_TRIAL' and {'SIM-MAG-EG-II':'D-1','SIM-MAG-GT-VII':'B-2','SIM-MAG-SA-IX':'J-1'}.get(c['court_id'])!=c['police_station_code']:return stop('No synthetic station match')
 # Frozen demo planning date, not actual current roster.
 day='2026-12-07'; roster=[x for x in read('judicial_roster') if x['court_id']==c['court_id'] and x['effective_from']<=day<=x['effective_to'] and x['rule_version']==rule['rule_version'] and x['source']=='SYNTHETIC' and x['allocation_mode']==mode]; eligible={x['judge_id'] for x in roster}
 clearance={x['judge_id']:x['status'] for x in read('conflict_clearances') if x['case_id']==case_id}; eligible={j['judge_id'] for j in read('judges') if j['judge_id'] in eligible and j['source']=='SYNTHETIC' and j['active']=='True' and j['court_pool']==pool and j['court_id']==c['court_id'] and clearance.get(j['judge_id'])=='CLEAR'}
 if not eligible:return stop('No cleared eligible judge')
 if mode=='FIXED':
  if len(eligible)!=1:return stop('Fixed roster ambiguous')
  return {'case_id':case_id,'status':'AUTHORITY_REVIEW','mode':mode,'demo_only':True,'recommendations':[{'judge_id':next(iter(eligible)),'reason':'Fixed demo roster; no score used'}]}
 if mode!='RANK':return stop('Non-ranking procedure needs authorized handling')
 # Do not subtract booked hours twice: booked hearings are part of active case workload.
 load={x['judge_id']:x for x in read('judge_workload')}; data={}
 for jid in sorted(eligible):
  x=load.get(jid)
  if not x:return stop('Missing workload')
  h=float(x['capacity_hours']);w=float(x['workload_hours']);b=float(x['booked_hearing_hours'])
  if h<=0 or w<0 or not 0<=b<=h:return stop('Invalid workload/capacity')
  data[jid]=(h,w,b)
 comp=complexity(c);e=comp['prototype_hours']; before=statistics.pvariance([w/h for h,w,b in data.values()]); after={}
 for j in data:
  after[j]=statistics.pvariance([(w+(e if k==j else 0))/h for k,(h,w,b) in data.items()])
 lo=min(after.values());hi=max(after.values()); results=[]
 for j,(h,w,b) in data.items():
  C=max(0,min(1,1-w/h)); A=(h-b)/h; B=(hi-after[j])/(hi-lo) if hi>lo else .5
  s=.5*C+.3*A+.2*B
  results.append({'judge_id':j,'score':round(s,6),'capacity_score':round(C,6),'availability_score':round(A,6),'balance_score':round(B,6),'workload_hours':w,'capacity_hours':h,'pending_cases':int(load[j]['pending_cases']),'variance_before':before,'variance_after':after[j],'reason':'Eligible under synthetic roster; ranked by capacity, calendar and relative post-allocation variance'})
 results.sort(key=lambda x:(-x['score'],x['judge_id']));return {'case_id':case_id,'status':'AUTHORITY_REVIEW','mode':mode,'demo_only':True,'rule_version':rule['rule_version'],'complexity':comp,'recommendations':results,'tie_policy':'Equal top score requires authority review; ID ordering is display only'}
