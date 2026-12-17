import unittest
from precedents import hybrid_search


class PrecedentSearchTests(unittest.TestCase):
    def test_hybrid_search_ranks_tenancy_eviction_precedents_top(self):
        precedents = [
            {
                'case_number': 'CM-2022-0145',
                'case_category': 'Civil / Tenancy',
                'case_description': 'Tenant refused to vacate rented residential property after lease agreement expiry despite legal notice.',
                'court_location': 'Chennai, Chennai District, Tamil Nadu',
                'legal_provisions': 'Transfer of Property Act Section 106',
                'judgment': 'Eviction permitted after verification of agreement and notice.',
                'judicial_reasoning': 'Valid statutory notice served after expiry of tenancy.',
                'legal_status': 'Final / No Appeal Filed',
            },
            {
                'case_number': 'CM-2021-0612',
                'case_category': 'Criminal / Theft',
                'case_description': 'Night-time residential burglary and theft of gold ornaments.',
                'court_location': 'Chennai, Chennai District, Tamil Nadu',
                'legal_provisions': 'IPC Sections 457, 380',
                'judgment': 'Convicted to 1 year simple imprisonment.',
                'judicial_reasoning': 'Eyewitness and recovery mahazar established guilt.',
                'legal_status': 'Final / No Appeal Filed',
            },
        ]
        res = hybrid_search(
            'A tenant refuses to vacate a rented property after the rental agreement expires, despite receiving a legal notice from the property owner.',
            precedents,
        )
        self.assertGreaterEqual(res['matched_count'], 1)
        self.assertEqual(res['results'][0]['case_number'], 'CM-2022-0145')
        self.assertGreater(res['results'][0]['similarity_score'], 50)

    def test_metadata_filter_restricts_by_location(self):
        precedents = [
            {
                'case_number': 'CM-2022-0145',
                'case_category': 'Civil / Tenancy',
                'case_description': 'Tenant eviction after lease expiry and notice.',
                'court_location': 'Chennai, Chennai District, Tamil Nadu',
                'legal_provisions': 'TPA Section 106',
                'judgment': 'Eviction permitted.',
                'judicial_reasoning': 'Notice valid.',
                'legal_status': 'Final / No Appeal Filed',
            },
            {
                'case_number': 'CM-2023-0281',
                'case_category': 'Civil / Tenancy',
                'case_description': 'Tenant eviction after rental lease expiry and notice.',
                'court_location': 'Madurai, Madurai District, Tamil Nadu',
                'legal_provisions': 'TNRRRLT Act Section 21',
                'judgment': 'Eviction permitted.',
                'judicial_reasoning': 'Lease expired.',
                'legal_status': 'Affirmed in Appeal',
            },
        ]
        res = hybrid_search('tenant vacate lease notice', precedents, {'court_location': 'Madurai'})
        self.assertEqual(len(res['results']), 1)
        self.assertEqual(res['results'][0]['case_number'], 'CM-2023-0281')


if __name__ == '__main__':
    unittest.main()
