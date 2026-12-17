import unittest
from priority import evaluate_priorities
from scheduler import optimize_schedule


class PriorityTests(unittest.TestCase):
    def test_policy_priority_ranks_custody_and_vulnerable_with_aging_and_hard_gate(self):
        res = evaluate_priorities({
            'reference_date': '2026-12-18',
            'cases': [
                {
                    'case_id': 'c1',
                    'case_number': 'CC/001',
                    'title': 'Ordinary recent case',
                    'filed_date': '2026-12-01',
                    'priority': 'Normal',
                },
                {
                    'case_id': 'c2',
                    'case_number': 'CC/002',
                    'title': 'Long-pending ordinary case (aging)',
                    'filed_date': '2026-01-10',
                    'priority': 'Normal',
                },
                {
                    'case_id': 'c3',
                    'case_number': 'CC/003',
                    'title': 'Senior citizen with custody and urgency',
                    'filed_date': '2026-11-20',
                    'priority': 'Senior Citizen',
                    'priority_profile': {
                        'senior_citizen_verified': True,
                        'custody_matter': True,
                        'statutory_urgency': True,
                        'verified_by_court': True,
                    },
                },
            ],
        })
        ranked = res['ranked_cases']
        self.assertEqual(ranked[0]['case_number'], 'CC/003')
        self.assertGreater(ranked[0]['priority_score'], ranked[1]['priority_score'])
        self.assertEqual(ranked[1]['case_number'], 'CC/002')
        self.assertTrue(ranked[1]['aging_applied'])
        self.assertGreater(ranked[1]['priority_score'], ranked[2]['priority_score'])

    def test_cpsat_respects_priority_weight_for_earlier_slot(self):
        res = optimize_schedule({
            'horizon_start': '2026-12-07',
            'horizon_days': 7,
            'preferences': {
                'working_days': [0, 1, 2, 3, 4],
                'preferred_days': [0, 1, 2, 3, 4],
                'preferred_sessions': ['MORNING'],
                'max_hearings_per_day': 1,
                'max_hearings_per_session': 1,
            },
            'tasks': [
                {'task_id': 'low', 'case_id': 'c_low', 'case_number': 'LOW-1', 'title': 'Standard case', 'priority_weight': 1},
                {'task_id': 'high', 'case_id': 'c_high', 'case_number': 'HIGH-1', 'title': 'Custody + Senior case', 'priority_weight': 5},
            ],
        })
        by_id = {p['case_id']: p for p in res['proposed']}
        self.assertLess(by_id['c_high']['scheduled_date'], by_id['c_low']['scheduled_date'])


if __name__ == '__main__':
    unittest.main()
