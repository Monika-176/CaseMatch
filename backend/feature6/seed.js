const { DailyProceedingSource } = require('./models');

const PROCEEDINGS = [
  {
    proceeding_id: 'PROC-20261129-01',
    case_number: 'CM-2026-0102',
    case_title: 'R. Sundaram v. K. Balasubramanian — Tenancy Eviction & Arrears',
    hearing_date: '2026-11-29',
    case_stage: 'Arguments',
    case_status: 'Pending further hearing',
    next_hearing: '2026-12-15',
    hearing_notes: 'Both parties appeared before the court with their respective counsel and submitted oral arguments regarding expiry of the lease deed and statutory notice compliance.',
    court_order: 'Court directed the petitioner to file certified postal tracking receipts and additional supporting rent ledger documents before the next hearing date.',
    transcript_excerpt: 'Petitioner counsel argued that the 15-day quit notice under Section 106 TPA was duly acknowledged. Respondent counsel contended that part-payment of rent constituted implied renewal. Matter adjourned to 2026-12-15 for filing additional supporting documents.',
  },
  {
    proceeding_id: 'PROC-20261129-02',
    case_number: 'CM-2026-0104',
    case_title: 'A. Ramanathan v. S. Subramanian — Boundary Wall Injunction',
    hearing_date: '2026-11-29',
    case_stage: 'Evidence',
    case_status: 'Evidence in progress',
    next_hearing: '2026-12-18',
    hearing_notes: 'Advocate Commissioner appeared and marked the Taluk Surveyor field measurement sketch (Ex.C1) and boundary photographs (Ex.C2 series) on record.',
    court_order: 'Court ordered copies of the Commissioner report and survey sketch to be furnished to both counsel, granting ten days to file objections if any.',
    transcript_excerpt: 'Plaintiff counsel submitted that Ex.C1 confirms a 2.5-foot encroachment into the shared access strip. Defendant counsel requested time to verify survey boundary stones and cross-examine the surveyor.',
  },
  {
    proceeding_id: 'PROC-20261129-03',
    case_number: 'CM-2026-0109',
    case_title: 'State v. S. Karthikeyan — Negotiable Instruments & Bail Modification',
    hearing_date: '2026-11-29',
    case_stage: 'Trial',
    case_status: 'Trial adjourned for defence evidence',
    next_hearing: '2026-12-22',
    hearing_notes: 'PW2 Bank Manager was examined in chief and cross-examined regarding dishonour return memo Ex.P3 and ledger extract Ex.P4. Prosecution side closed evidence.',
    court_order: 'Accused directed to appear in person on 2026-12-22 for examination under Section 313 CrPC / Section 351 BNSS and to furnish defence witness list.',
    transcript_excerpt: 'Defence counsel argued that the cheque was issued only as collateral security and disputed service of demand notice. Complainant counsel relied on statutory presumption under Section 139 NI Act.',
  },
];

let seededOnce = false;
async function ensureFeature6Seeded() {
  if (seededOnce) return;
  for (const p of PROCEEDINGS) {
    await DailyProceedingSource.updateOne(
      { proceeding_id: p.proceeding_id },
      { $setOnInsert: p },
      { upsert: true }
    );
  }
  seededOnce = true;
}

module.exports = { ensureFeature6Seeded, PROCEEDINGS };
