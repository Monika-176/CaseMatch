"""Validate all supplied CSV rows; reference records never enter operational snapshots."""
import csv,json,hashlib
from pathlib import Path
ROOT=Path(__file__).parent
BOOL={'active','allocatable','additional_charge','registry_verified','legal_route_verified','committal_verified','authority_review_required'}
INT={'parties','witnesses','documents','issues','charges','expert_evidence','related_cases','stage_code','age_days','pending_cases','effort_points','template_group','listed_post_count','source_year'}
FLOAT={'working_hours','leave_hours','admin_hours','booked_hearing_hours','capacity_hours','workload_hours','estimated_hours_in_horizon','prototype_hours_in_horizon','claim_value_inr'}
KEYS={'public_judge_postings':['post_id'],'public_court_groups':['court_group','location'],'police_station_jurisdiction_2024':['station_code'],'legal_rule_register':['rule_id'],'courts':['court_id'],'judges':['judge_id'],'case_categories':['category_id'],'jurisdiction_rules':['rule_id'],'judicial_roster':['judge_id','court_id','effective_from'],'classification_training':['sample_id'],'complexity_training':['sample_id'],'active_cases':['case_id'],'judge_availability':['judge_id','date'],'judge_workload':['judge_id','horizon_start'],'conflict_records':['case_id','judge_id'],'conflict_clearances':['case_id','judge_id'],'new_cases':['case_id'],'effort_mapping':['complexity']}

def datasets():
 data={};report=[]
 for path in sorted((ROOT/'data').rglob('*.csv')):
  name=path.stem;rows=[];seen=set()
  for raw in csv.DictReader(path.read_text(encoding='utf-8-sig').splitlines()):
   if name.endswith('_template'):
    assert not raw.get(next(iter(raw))), 'Templates cannot contain seed actions'
    continue
   row={}
   for k,v in raw.items():
    if v=='':row[k]=None
    elif k in BOOL:
     assert v in ['True','False'];row[k]=v=='True'
    elif k in INT:row[k]=int(v)
    elif k in FLOAT:row[k]=float(v)
    else:row[k]=v
   key='|'.join(str(row[k]) for k in KEYS[name]);assert key not in seen,(name,key);seen.add(key)
   row['_key']=key
   if path.parent.name=='reference':row['source']='PUBLIC_REFERENCE';row['allocatable']=False
   elif name=='case_categories':row['source']='SYNTHETIC'
   if name in ['courts','jurisdiction_rules','judicial_roster']:
    row.update(assignment_group=row['court_id'],status='ACTIVE',rule_source='SUPPLIED_SYNTHETIC_PROTOTYPE',reviewer_metadata='CONTROLLED_DEMO_IMPORT')
    row.setdefault('effective_from','2026-12-01');row.setdefault('effective_to','2027-01-31')
   rows.append(row)
  data[name]=rows
  report.append({'file':str(path.relative_to(ROOT)),'rows':len(rows),'sha256':hashlib.sha256(path.read_bytes()).hexdigest()})
 courts={r['court_id'] for r in data['courts']};judges={r['judge_id'] for r in data['judges']};cases={r['case_id'] for r in data['new_cases']}
 for name,rows in data.items():
  if name.startswith('public_') or name in ['legal_rule_register','police_station_jurisdiction_2024']:continue
  for r in rows:
   if 'court_id' in r:assert r['court_id'] in courts,(name,r)
   if 'judge_id' in r:assert r['judge_id'] in judges,(name,r)
   if name.startswith('conflict_'):assert r['case_id'] in cases
 for j in judges:
  load=next(r for r in data['judge_workload'] if r['judge_id']==j)
  assert abs(sum(r['estimated_hours_in_horizon'] for r in data['active_cases'] if r['judge_id']==j)-load['workload_hours'])<.001
 (ROOT/'validation_report.json').write_text(json.dumps({'valid':True,'files':report,'note':'Template placeholder rows ignored; all reference rows non-allocatable'},indent=2))
 return data

if __name__=='__main__':
 ds=datasets();(ROOT/'validated_data.json').write_text(json.dumps(ds,ensure_ascii=False),encoding='utf-8');print('Validated all 21 CSVs; wrote validated_data.json and validation_report.json')
