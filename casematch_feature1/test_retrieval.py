import unittest
from retrieval import search_documents


class RetrievalTests(unittest.TestCase):
    def test_tfidf_ranks_matching_document_highest(self):
        docs = [
            {
                'document_id': 'D1',
                'case_number': 'CC/412/2021',
                'document_type': 'FIR Copy',
                'summary': 'House breaking and theft of gold ornaments',
                'content_text': 'First information report regarding residential burglary and recovery of jewelry.',
            },
            {
                'document_id': 'D2',
                'case_number': 'CR/89/2025',
                'document_type': 'Bail Order',
                'summary': 'Conditional bail granted for rash driving',
                'content_text': 'Traffic offence bail order with surety condition.',
            },
        ]
        res = search_documents('gold ornaments theft burglary', docs)
        self.assertEqual(res[0]['document_id'], 'D1')
        self.assertGreater(res[0]['relevance_score'], res[1]['relevance_score'])


if __name__ == '__main__':
    unittest.main()
