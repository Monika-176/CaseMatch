import copy, unittest, os
from engine import fixture_snapshot,recommend_snapshot,recommend,complexity,classify,FEATURES
class EngineTests(unittest.TestCase):
 def test_six_baselines(self):
  for i,j in enumerate([3,7,15,17,24,28],1):
   r=recommend(f'NEW-{i:03}');self.assertEqual(r['status'],'AUTHORITY_REVIEW',r);self.assertEqual(r['recommendations'][0]['judge_id'],f'DEMO-J{j:03}')
 def test_known_block_overrides_clearance(self):
  s=fixture_snapshot('NEW-001')
  for c in s['clearances']:c['status']='CLEAR'
  r=recommend_snapshot(s);self.assertNotIn('DEMO-J001',[x['judge_id'] for x in r['recommendations']])
 def test_missing_clearance(self):
  s=fixture_snapshot('NEW-001');s['clearances']=[];self.assertEqual(recommend_snapshot(s)['status'],'MANUAL_REVIEW')
 def test_fail_closed_routes(self):
  for key,value in [('district','OTHER'),('court_id','HIGH_COURT'),('category','POCSO'),('subcategory','unknown'),('source','PUBLIC_REFERENCE'),('registry_verified',False),('rule_version','unknown')]:
   s=fixture_snapshot('NEW-001');s['case'][key]=value
   with self.subTest(key=key):self.assertEqual(recommend_snapshot(s)['status'],'MANUAL_REVIEW')
 def test_appeal_and_committal(self):
  for cid,key in [('NEW-005','original_order_ref'),('NEW-005','original_case_id'),('NEW-003','committal_order_ref'),('NEW-003','committal_verified')]:
   s=fixture_snapshot(cid);s['case'][key]=None;self.assertEqual(recommend_snapshot(s)['status'],'MANUAL_REVIEW')
  s=fixture_snapshot('NEW-005');s['original_case']['assigned_judge_id']='DEMO-J024';r=recommend_snapshot(s);self.assertNotIn('DEMO-J024',[x['judge_id'] for x in r['recommendations']])
 def test_fixed_inactive_expired_and_ambiguous(self):
  for mode in ['inactive','expired','ambiguous','mode','station']:
   s=fixture_snapshot('NEW-002')
   if mode=='inactive':
    for j in s['judges']:j['active']=False
   elif mode=='expired':
    for r in s['roster']:r['effective_to']='2020-01-01'
   elif mode=='ambiguous':s['roster']+=copy.deepcopy(s['roster'])
   elif mode=='mode':
    for r in s['rules']:r['allocation_mode']='RANDOM'
   else:s['case']['police_station_code']='UNKNOWN'
   self.assertEqual(recommend_snapshot(s)['status'],'MANUAL_REVIEW',mode)
 def test_scoring_equation_and_fixed(self):
  r=recommend('NEW-001')
  for j in r['recommendations']:
   self.assertAlmostEqual(j['score'],.5*j['capacity_score']+.3*j['availability_score']+.2*j['balance_score'],places=5)
   self.assertAlmostEqual(j['availability_score'],(j['capacity_hours']-j['booked_hearing_hours'])/j['capacity_hours'])
  self.assertIsNone(recommend('NEW-002')['recommendations'][0]['score'])
 def test_ties_capacity_and_horizon(self):
  s=fixture_snapshot('NEW-001')
  for w in s['workload']:w.update(capacity_hours=100,workload_hours=20,booked_hearing_hours=10)
  self.assertTrue(recommend_snapshot(s)['tie'])
  for w in s['workload']:w['capacity_hours']=0
  self.assertEqual(recommend_snapshot(s)['status'],'MANUAL_REVIEW')
  s=fixture_snapshot('NEW-001');s['horizon']['end']='2027-02-01';self.assertEqual(recommend_snapshot(s)['status'],'MANUAL_REVIEW')
 def test_complexity_strict_validation(self):
  x=fixture_snapshot('NEW-001')['case']['complexity_inputs']
  self.assertTrue(complexity(x)['decision_path'])
  for bad in [None,1.5,'2',-1,True,100001]:
   with self.assertRaises(ValueError):complexity({**x,'parties':bad})
 def test_classification_not_authority(self):
  r=classify('A property dispute concerning an injunction');self.assertTrue(r['registry_review_required']);self.assertIn('model_version',r)
 def test_dynamic_case(self):
  s=fixture_snapshot('NEW-001');s['case']['case_id']='NEW-DYNAMIC-999'
  for c in s['clearances']:
   if c['case_id']=='NEW-001':c['case_id']='NEW-DYNAMIC-999'
  self.assertEqual(recommend_snapshot(s)['status'],'AUTHORITY_REVIEW')
 def test_service_auth_and_input(self):
  os.environ['ML_SERVICE_SECRET']='test-only-secret'
  from fastapi.testclient import TestClient
  from app import app
  with TestClient(app) as client:
   self.assertEqual(client.post('/classify',json={'description':'civil'}).status_code,401)
   self.assertEqual(client.post('/complexity',headers={'X-Service-Secret':'test-only-secret'},json={'parties':'2'}).status_code,422)
   self.assertEqual(client.post('/recommend',headers={'X-Service-Secret':'test-only-secret'},json=fixture_snapshot('NEW-001')).status_code,200)
if __name__=='__main__':unittest.main()
