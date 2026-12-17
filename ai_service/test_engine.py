import json,unittest
from pathlib import Path
from engine import recommend,read,complexity
class Tests(unittest.TestCase):
 def test_all(self):
  judges={x['judge_id']:x for x in read('judges')};clear={(x['case_id'],x['judge_id']):x['status'] for x in read('conflict_clearances')};results=[]
  for c in read('new_cases'):
   r=recommend(c['case_id']);self.assertEqual(r['status'],'AUTHORITY_REVIEW');self.assertTrue(r['recommendations']);self.assertTrue(r['demo_only'])
   for x in r['recommendations']:
    self.assertEqual(judges[x['judge_id']]['court_id'],c['court_id']);self.assertEqual(clear[c['case_id'],x['judge_id']],'CLEAR')
   if r['mode']=='FIXED':self.assertEqual(len(r['recommendations']),1);self.assertIsNone(r['recommendations'][0]['score'])
   results.append(r)
  (Path(__file__).parent/'sample_recommendations.json').write_text(json.dumps(results,indent=2))
 def test_unknown(self):self.assertEqual(recommend('unknown')['status'],'MANUAL_REVIEW')
 def test_conflict(self):self.assertNotIn('DEMO-J001',[x['judge_id'] for x in recommend('NEW-001')['recommendations']])
if __name__=='__main__':unittest.main()
