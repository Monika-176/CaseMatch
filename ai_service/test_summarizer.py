import base64
import unittest
from summarizer import extract_document_text, summarize_case_proceeding, build_daily_report


class SummarizerTests(unittest.TestCase):
    def test_pymupdf_extracts_pdf_text_and_grounded_summary_marks_missing_unavailable(self):
        import pymupdf

        doc = pymupdf.open()
        page = doc.new_page()
        page.insert_text((72, 72), 'Both parties appeared before the court and submitted arguments.\nAdditional supporting documents were requested by the court.')
        pdf_bytes = doc.tobytes()
        doc.close()

        extracted = extract_document_text(
            'order.pdf',
            'application/pdf',
            base64.b64encode(pdf_bytes).decode('ascii'),
        )
        self.assertEqual(extracted['method'], 'PYMUPDF_TEXT')
        self.assertIn('Both parties appeared', extracted['text'])

        summary = summarize_case_proceeding({
            'case_number': 'CM-2026-0102',
            'hearing_date': '2026-11-29',
            'case_stage': 'Arguments',
            'case_status': 'Pending further hearing',
            'next_hearing': '2026-12-15',
            'disable_llm': True,
            'sources': [
                {
                    'source_id': 'DOC-1',
                    'source_type': 'Court Order PDF',
                    'title': 'order.pdf',
                    'text': extracted['text'],
                },
            ],
        })
        self.assertEqual(summary['case_number'], 'CM-2026-0102')
        self.assertIn('appeared', summary['proceedings'])
        self.assertIn('documents', summary['court_directions'])
        self.assertEqual(summary['next_hearing'], '2026-12-15')
        self.assertEqual(summary['source_refs'][0]['source_id'], 'DOC-1')
        self.assertTrue(summary['human_verification_required'])

        # Missing text fields fall back strictly to 'Unavailable'
        sparse = summarize_case_proceeding({
            'case_number': 'CM-2026-0999',
            'hearing_date': '2026-11-29',
            'disable_llm': True,
            'sources': [{'source_id': 'N1', 'source_type': 'Note', 'title': 'note', 'text': 'Matter called.'}],
        })
        self.assertEqual(sparse['arguments'], 'Unavailable')
        self.assertEqual(sparse['court_directions'], 'Unavailable')

        report = build_daily_report('2026-11-29', 'Chennai Civil Court', [{**summary, 'status': 'VERIFIED'}])
        self.assertEqual(report['verified_count'], 1)
        self.assertIn('CM-2026-0102', report['report_text'])


if __name__ == '__main__':
    unittest.main()
