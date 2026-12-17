import unittest
from scheduler import optimize_schedule, validate_edits


class SchedulerTests(unittest.TestCase):
    def test_leave_triggers_intelligent_rescheduling_leaving_unaffected_unchanged(self):
        # Mirrors the spec example: leave on Nov 18 & Nov 19 moves C101/C102, keeps C103 on Nov 20
        payload = {
            'horizon_start': '2026-11-18',
            'horizon_days': 14,
            'leave_dates': ['2026-11-18', '2026-11-19'],
            'court_holidays': [],
            'preferences': {
                'working_days': [0, 1, 2, 3, 4],
                'preferred_days': [0, 1, 2, 3, 4],
                'preferred_sessions': ['MORNING'],
                'max_hearings_per_day': 4,
                'max_hearings_per_session': 2,
            },
            'existing_hearings': [],
            'tasks': [
                {
                    'task_id': 'h101',
                    'hearing_id': 'h101',
                    'case_id': 'C101',
                    'case_number': 'C101',
                    'title': 'Case C101 - Evidence',
                    'stage': 'Evidence',
                    'urgency': 'Normal',
                    'original_date': '2026-11-18',
                    'original_session': 'MORNING',
                    'earliest_date': '2026-11-18',
                },
                {
                    'task_id': 'h102',
                    'hearing_id': 'h102',
                    'case_id': 'C102',
                    'case_number': 'C102',
                    'title': 'Case C102 - Arguments',
                    'stage': 'Arguments',
                    'urgency': 'Normal',
                    'original_date': '2026-11-19',
                    'original_session': 'MORNING',
                    'earliest_date': '2026-11-19',
                },
                {
                    'task_id': 'h103',
                    'hearing_id': 'h103',
                    'case_id': 'C103',
                    'case_number': 'C103',
                    'title': 'Case C103 - Urgent matter',
                    'stage': 'Urgent',
                    'urgency': 'Emergency',
                    'original_date': '2026-11-20',
                    'original_session': 'MORNING',
                    'earliest_date': '2026-11-20',
                },
            ],
        }
        res = optimize_schedule(payload)
        self.assertIn(res['status'], ('OPTIMAL', 'FEASIBLE'))
        by_case = {p['case_id']: p for p in res['proposed']}
        self.assertEqual(by_case['C103']['scheduled_date'], '2026-11-20')
        self.assertEqual(by_case['C103']['action'], 'UNCHANGED')
        self.assertNotIn(by_case['C101']['scheduled_date'], ('2026-11-18', '2026-11-19'))
        self.assertNotIn(by_case['C102']['scheduled_date'], ('2026-11-18', '2026-11-19'))
        self.assertEqual(by_case['C101']['action'], 'RESCHEDULED')
        self.assertEqual(by_case['C102']['action'], 'RESCHEDULED')
        self.assertEqual(res['formula'], '5D + 3P + 2W + 4R')

    def test_fixed_order_on_holiday_flags_human_review(self):
        res = optimize_schedule({
            'horizon_start': '2026-12-07',
            'horizon_days': 14,
            'court_holidays': ['2026-12-10'],
            'tasks': [{
                'task_id': 't1',
                'case_id': 'CASE-1',
                'title': 'Fixed order conflict',
                'fixed_order_date': '2026-12-10',
            }],
        })
        self.assertEqual(len(res['proposed']), 0)
        self.assertEqual(len(res['flagged']), 1)
        self.assertTrue(res['flagged'][0]['human_review_required'])

    def test_validate_edits_detects_leave_capacity_and_soft_warning(self):
        res = validate_edits({
            'leave_dates': ['2026-12-08'],
            'court_holidays': ['2026-12-09'],
            'preferences': {
                'working_days': [0, 1, 2, 3, 4],
                'preferred_days': [0, 1, 2, 3, 4],
                'preferred_sessions': ['MORNING'],
                'max_hearings_per_day': 2,
                'max_hearings_per_session': 1,
            },
            'existing_hearings': [
                {'hearing_id': 'e1', 'case_id': 'c0', 'scheduled_date': '2026-12-07', 'session': 'MORNING', 'status': 'Scheduled'},
            ],
            'edits': [
                {'item_id': 'i1', 'case_id': 'c1', 'scheduled_date': '2026-12-08', 'session': 'MORNING'},
                {'item_id': 'i2', 'case_id': 'c2', 'scheduled_date': '2026-12-07', 'session': 'AFTERNOON'},
            ],
        })
        self.assertFalse(res['valid'])
        self.assertFalse(res['items'][0]['valid'])
        self.assertTrue(any('leave' in c.lower() for c in res['items'][0]['conflicts']))
        self.assertTrue(res['items'][1]['valid'])
        self.assertTrue(any('preferred' in w.lower() for w in res['items'][1]['warnings']))


if __name__ == '__main__':
    unittest.main()
