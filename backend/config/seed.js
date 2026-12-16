throw new Error('Legacy destructive seeder disabled. Use npm run seed:feature1 for an idempotent synthetic import.');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const dotenv = require('dotenv');
dotenv.config();

const User = require('../models/User');
const Case = require('../models/Case');
const Hearing = require('../models/Hearing');
const { CrimeRecord, Notification, LeaveRequest, ChatMessage } = require('../models/index');
const { syncAllStats } = require('../utils/syncStats');

// Dates relative to the day the seed runs, so hearings are always upcoming/past correctly
const day = (offset, hour = 10) => { const d = new Date(); d.setHours(hour, 0, 0, 0); d.setDate(d.getDate() + offset); return d; };
const daysBetween = (a, b) => Math.round((b - a) / 86400000);

async function seed() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('✅ Connected to MongoDB Atlas');

  await Promise.all([
    User.deleteMany({}),
    Case.deleteMany({}),
    Hearing.deleteMany({}),
    CrimeRecord.deleteMany({}),
    Notification.deleteMany({}),
    LeaveRequest.deleteMany({}),
    ChatMessage.deleteMany({})
  ]);
  console.log('🗑  Cleared existing data');

  const hash = async (pw) => bcrypt.hash(pw, 12);

  // --- USERS (CHENNAI ONLY) ---
  // 1. Principal District Judge
  const [pdj] = await User.insertMany([
    {
      name: 'R. Karthikeyan',
      email: 'pdj.chennai@gov.in',
      password: await hash('password123'),
      role: 'principal_judge',
      phone: '9876543210',
      district: 'Chennai',
      court: 'Chennai District Court',
      experience_years: 25,
    }
  ]);

  // 2. District Judges (ONLY CHENNAI)
  const [judge1, judge2, judge3] = await User.insertMany([
    {
      name: 'A. Prakash',
      email: 'judge.prakash@gov.in',
      password: await hash('password123'),
      role: 'judge',
      phone: '9000000001',
      district: 'Chennai',
      court: 'Chennai District Court',
      judgeId: 'DJ001'
    },
    {
      name: 'L. Divya',
      email: 'judge.divya@gov.in',
      password: await hash('password123'),
      role: 'judge',
      phone: '9000000002',
      district: 'Chennai',
      court: 'Chennai District Court',
      judgeId: 'DJ002'
    },
    {
      name: 'S. Kannan',
      email: 'judge.kannan@gov.in',
      password: await hash('password123'),
      role: 'judge',
      phone: '9000000003',
      district: 'Chennai',
      court: 'Chennai District Court',
      judgeId: 'DJ003'
    }
  ]);

  // 3. Court Manager
  const [mgr] = await User.insertMany([
    {
      name: 'Court Manager Chennai',
      email: 'manager.chennai@gov.in',
      password: await hash('password123'),
      role: 'court_manager',
      phone: '9000000010',
      district: 'Chennai',
      court: 'Chennai District Court'
    }
  ]);

  // 4. Lawyers
  const [law1, law2] = await User.insertMany([
    {
      name: 'K. Ramesh',
      email: 'lawyer.ramesh@bar.in',
      password: await hash('password123'),
      role: 'lawyer',
      phone: '9111111111',
      specialization: 'Criminal',
      experience_years: 12,
      fees: 15000,
      barCouncilId: 'BAR001',
    },
    {
      name: 'P. Anitha',
      email: 'lawyer.anitha@bar.in',
      password: await hash('password123'),
      role: 'lawyer',
      phone: '9111111112',
      specialization: 'Civil',
      experience_years: 8,
      fees: 10000,
      barCouncilId: 'BAR002',
    }
  ]);

  // 5. Citizens
  const [cit1, cit2, cit3] = await User.insertMany([
    {
      name: 'Suresh Kumar',
      email: 'suresh.kumar@gmail.com',
      password: await hash('password123'),
      role: 'citizen',
      phone: '9123456780',
      aadhaar: '432156789012',
      address: '12, Anna Nagar, Chennai - 600040'
    },
    {
      name: 'Lakshmi Devi',
      email: 'lakshmi.devi@gmail.com',
      password: await hash('password123'),
      role: 'citizen',
      phone: '9234567891',
      aadhaar: '567890123456',
      address: '45, Gandhi Road, Chennai - 600020'
    },
    {
      name: 'Rajesh Verma',
      email: 'rajesh.verma@gmail.com',
      password: await hash('password123'),
      role: 'citizen',
      phone: '9345678902',
      aadhaar: '789012345678',
      address: '78, Marina Beach Road, Chennai - 600001'
    }
  ]);

  console.log('👥 Users seeded (Chennai only)');

  // --- CASES (ONLY CHENNAI) ---
  // Every judge and lawyer gets a mix of active and finished cases so all logins have real data.
  const base = { court: 'Chennai District Court', district: 'Chennai' };
  const accepted = (c) => ({ ...base, ai_assigned_judge: c.judge_id, ...c });

  // Active cases
  const case1 = await Case.create(accepted({
    case_number: 'CHN/DC/2026/0001',
    title: 'State vs Suresh Kumar — Residential Theft',
    description: 'The accused was found in possession of stolen jewelry and cash traced to a residential burglary at Anna Nagar.',
    case_type: 'Criminal', priority: 'Normal', status: 'Ongoing',
    citizen_id: cit1._id, lawyer_id: law1._id, judge_id: judge2._id,
    filed_date: day(-40), court_accepted_date: day(-34)
  }));
  const case2 = await Case.create(accepted({
    case_number: 'CHN/DC/2026/0002',
    title: 'Lakshmi Devi vs Municipal Corporation — Property Dispute',
    description: 'The petitioner claims unlawful encroachment on registered property at Gandhi Road.',
    case_type: 'Civil', priority: 'Senior Citizen', status: 'Scheduled',
    citizen_id: cit2._id, lawyer_id: law2._id, judge_id: judge3._id,
    filed_date: day(-20), court_accepted_date: day(-15)
  }));
  const case3 = await Case.create(accepted({
    case_number: 'CHN/DC/2026/0003',
    title: 'State vs Rajesh Verma — Commercial Burglary Attempt',
    description: 'Attempted break-in at a jewellery showroom on Marina Beach Road; CCTV footage and fingerprints collected.',
    case_type: 'Criminal', priority: 'Normal', status: 'Ongoing',
    citizen_id: cit3._id, lawyer_id: law1._id, judge_id: judge1._id,
    filed_date: day(-30), court_accepted_date: day(-25)
  }));
  const case4 = await Case.create(accepted({
    case_number: 'CHN/DC/2026/0004',
    title: 'Rajesh Verma vs Landlord — Security Deposit Recovery',
    description: 'Tenant seeks recovery of ₹1,20,000 security deposit withheld by the landlord after vacating the premises.',
    case_type: 'Civil', priority: 'Normal', status: 'Court Accepted',
    citizen_id: cit3._id, lawyer_id: law2._id, judge_id: judge3._id,
    filed_date: day(-8), court_accepted_date: day(-3)
  }));

  // Finished cases
  const closedCase = (c) => accepted({ ...c, duration_days: daysBetween(c.filed_date, c.closed_date), judgment_date: c.closed_date, judgment_by: c.judge_id });
  const case5 = await Case.create(closedCase({
    case_number: 'CHN/DC/2026/0005',
    title: 'Suresh Kumar vs Builder — Delayed Flat Possession',
    description: 'Buyer seeks compensation for a 2-year delay in handing over possession of a flat in Velachery.',
    case_type: 'Property', priority: 'Normal', status: 'Closed', verdict: 'Favourable',
    judgment: 'Builder directed to hand over possession within 60 days and pay ₹2,00,000 compensation.',
    citizen_id: cit1._id, lawyer_id: law2._id, judge_id: judge1._id,
    filed_date: day(-150), court_accepted_date: day(-145), closed_date: day(-60)
  }));
  const case6 = await Case.create(closedCase({
    case_number: 'CHN/DC/2026/0006',
    title: 'State vs Rajesh Verma — Signal Jumping & Rash Driving',
    description: 'Accused jumped a red signal at high speed and damaged a parked two-wheeler.',
    case_type: 'Traffic', priority: 'Normal', status: 'Closed', verdict: 'Unfavourable',
    judgment: 'Fine of ₹10,000 imposed and licence suspended for 3 months.',
    citizen_id: cit3._id, lawyer_id: law1._id, judge_id: judge1._id,
    filed_date: day(-120), court_accepted_date: day(-115), closed_date: day(-70)
  }));
  const case7 = await Case.create(closedCase({
    case_number: 'CHN/DC/2026/0007',
    title: 'Lakshmi Devi vs Insurance Co. — Claim Rejection',
    description: 'Health insurance claim for surgery rejected citing pre-existing condition not disclosed.',
    case_type: 'Civil', priority: 'Senior Citizen', status: 'Judgment Delivered', verdict: 'Favourable',
    judgment: 'Insurer directed to settle the claim of ₹3,40,000 with 9% interest.',
    citizen_id: cit2._id, lawyer_id: law1._id, judge_id: judge2._id,
    filed_date: day(-100), court_accepted_date: day(-96), closed_date: day(-30)
  }));
  const case8 = await Case.create(closedCase({
    case_number: 'CHN/DC/2026/0008',
    title: 'Suresh Kumar vs Employer — Unpaid Wages',
    description: 'Worker claims 4 months of unpaid wages and gratuity from a textile unit in Ambattur.',
    case_type: 'Labour', priority: 'Normal', status: 'Closed', verdict: 'Unfavourable',
    judgment: 'Claim dismissed — wages found settled as per signed payment records.',
    citizen_id: cit1._id, lawyer_id: law2._id, judge_id: judge3._id,
    filed_date: day(-90), court_accepted_date: day(-85), closed_date: day(-40)
  }));

  // Pre-court pipeline (no judge yet)
  const case9 = await Case.create({
    ...base,
    title: 'Lakshmi Devi vs Neighbour — Boundary Wall Dispute',
    description: "Neighbour constructed a wall encroaching 2 feet into the petitioner's plot.",
    case_type: 'Property', priority: 'Senior Citizen', status: 'Filed to Court',
    citizen_id: cit2._id, lawyer_id: law2._id, filed_date: day(-5)
  });
  const case10 = await Case.create({
    ...base,
    title: 'Rajesh Verma vs Online Seller — Fraudulent Sale',
    description: 'Paid ₹45,000 for a laptop through an online marketplace; seller delivered an empty box.',
    case_type: 'Criminal', priority: 'Normal', status: 'Lawyer Requested',
    citizen_id: cit3._id, lawyer_id: law1._id, filed_date: day(-2)
  });

  console.log('📁 Cases seeded');

  // --- HEARINGS ---
  const H = (c, offset, status, extra = {}) => ({
    case_id: c._id, judge_id: c.judge_id, court: 'Chennai District Court',
    scheduled_date: day(offset), start_time: '10:00 AM', status, ...extra
  });
  const hearings = [
    H(case1, -28, 'Completed', { notes: 'Evidence submitted and verified.', outcome: 'Evidence reviewed and documented.' }),
    H(case1, -14, 'Completed', { notes: 'Defense arguments presented.', outcome: 'Arguments concluded.' }),
    H(case1, 3, 'Scheduled', { notes: 'Final arguments.' }),
    H(case2, 5, 'Scheduled', { start_time: '11:00 AM', notes: 'First hearing — survey report to be submitted.' }),
    H(case3, -18, 'Completed', { notes: 'Charges framed.', outcome: 'Accused pleaded not guilty.' }),
    H(case3, -6, 'Postponed', { postpone_reason: 'Prosecution witness unavailable', rescheduled_to: day(1) }),
    H(case3, 1, 'Scheduled', { start_time: '02:00 PM', notes: 'Witness examination.' }),
    H(case5, -120, 'Completed', { outcome: 'Agreement documents examined.' }),
    H(case5, -90, 'Completed', { outcome: "Builder's delay admitted." }),
    H(case5, -60, 'Completed', { outcome: 'Judgment delivered.' }),
    H(case6, -100, 'Completed', { outcome: 'Traffic police report reviewed.' }),
    H(case6, -70, 'Completed', { outcome: 'Judgment delivered.' }),
    H(case7, -80, 'Completed', { outcome: 'Medical records examined.' }),
    H(case7, -55, 'Completed', { outcome: "Insurer's arguments heard." }),
    H(case7, -30, 'Completed', { outcome: 'Judgment delivered.' }),
    H(case8, -70, 'Completed', { outcome: 'Payment records produced.' }),
    H(case8, -40, 'Completed', { outcome: 'Judgment delivered.' })
  ];
  await Hearing.insertMany(hearings);

  // Keep each case's hearing counters and next hearing in line with its hearings
  for (const c of [case1, case2, case3, case4, case5, case6, case7, case8]) {
    const mine = hearings.filter((h) => String(h.case_id) === String(c._id));
    const upcoming = mine.filter((h) => h.status === 'Scheduled').sort((a, b) => a.scheduled_date - b.scheduled_date)[0];
    await Case.updateOne({ _id: c._id }, {
      total_hearings: mine.length,
      hearings_completed: mine.filter((h) => h.status === 'Completed').length,
      next_hearing: upcoming ? upcoming.scheduled_date : null
    });
  }

  console.log('📅 Hearings seeded');

  // --- CRIME RECORDS (UPDATED WITH 3 AADHAARS + MULTIPLE CRIMES EACH) ---
  await CrimeRecord.create({
    aadhaar: '432156789012',
    citizen_id: cit1._id,
    citizen_name: 'Suresh Kumar',
    crimes: [
      {
        crime_id: 'CR001',
        description: 'Residential theft involving jewelry and cash during nighttime.',
        crime_date: new Date('2021-02-10'),
        judge: 'A. Prakash',
        judge_id: judge1._id,
        court: 'Chennai District Court',
        hearings: 4,
        judgment: 'Guilty. Sentenced to 1 year imprisonment with fine.',
        judgment_date: new Date('2021-04-20'),
        duration_days: 69
      },
      {
        crime_id: 'CR002',
        description: 'Physical assault due to personal dispute in public place.',
        crime_date: new Date('2022-05-15'),
        judge: 'L. Divya',
        judge_id: judge2._id,
        court: 'Chennai District Court',
        hearings: 5,
        judgment: 'Guilty. 6 months imprisonment and compensation.',
        judgment_date: new Date('2022-08-01'),
        duration_days: 78
      },
      {
        crime_id: 'CR003',
        description: 'Financial fraud through fake investment schemes.',
        crime_date: new Date('2023-03-12'),
        judge: 'S. Kannan',
        judge_id: judge3._id,
        court: 'Chennai District Court',
        hearings: 7,
        judgment: 'Guilty. ₹50,000 fine imposed.',
        judgment_date: new Date('2023-07-01'),
        duration_days: 110
      },
      {
        crime_id: 'CR004',
        description: 'Reckless driving causing property damage.',
        crime_date: new Date('2024-06-18'),
        judge: 'A. Prakash',
        judge_id: judge1._id,
        court: 'Chennai District Court',
        hearings: 3,
        judgment: 'Fine imposed and license suspended.',
        judgment_date: new Date('2024-08-05'),
        duration_days: 48
      }
    ]
  });

  await CrimeRecord.create({
    aadhaar: '567890123456',
    citizen_id: cit2._id,
    citizen_name: 'Lakshmi Devi',
    crimes: [
      {
        crime_id: 'CR005',
        description: 'Shoplifting incident in a retail store.',
        crime_date: new Date('2020-11-05'),
        judge: 'L. Divya',
        judge_id: judge2._id,
        court: 'Chennai District Court',
        hearings: 2,
        judgment: 'Warning issued with small fine.',
        judgment_date: new Date('2020-12-01'),
        duration_days: 26
      },
      {
        crime_id: 'CR006',
        description: 'Cyber fraud involving phishing emails.',
        crime_date: new Date('2022-01-18'),
        judge: 'S. Kannan',
        judge_id: judge3._id,
        court: 'Chennai District Court',
        hearings: 6,
        judgment: 'Guilty. Fine and probation applied.',
        judgment_date: new Date('2022-04-10'),
        duration_days: 82
      },
      {
        crime_id: 'CR007',
        description: 'Unauthorized access to private property.',
        crime_date: new Date('2023-09-22'),
        judge: 'A. Prakash',
        judge_id: judge1._id,
        court: 'Chennai District Court',
        hearings: 3,
        judgment: 'Guilty. Penalty imposed.',
        judgment_date: new Date('2023-11-05'),
        duration_days: 44
      }
    ]
  });

  await CrimeRecord.create({
    aadhaar: '789012345678',
    citizen_id: cit3._id,
    citizen_name: 'Rajesh Verma',
    crimes: [
      {
        crime_id: 'CR008',
        description: 'Traffic violation involving signal jumping.',
        crime_date: new Date('2021-03-14'),
        judge: 'S. Kannan',
        judge_id: judge3._id,
        court: 'Chennai District Court',
        hearings: 1,
        judgment: 'Fine imposed.',
        judgment_date: new Date('2021-03-20'),
        duration_days: 6
      },
      {
        crime_id: 'CR009',
        description: 'Public nuisance due to disorderly conduct.',
        crime_date: new Date('2022-07-11'),
        judge: 'A. Prakash',
        judge_id: judge1._id,
        court: 'Chennai District Court',
        hearings: 2,
        judgment: 'Warning and minor fine.',
        judgment_date: new Date('2022-08-01'),
        duration_days: 21
      },
      {
        crime_id: 'CR010',
        description: 'Attempted burglary in a commercial area.',
        crime_date: new Date('2023-12-05'),
        judge: 'L. Divya',
        judge_id: judge2._id,
        court: 'Chennai District Court',
        hearings: 5,
        judgment: 'Guilty. 8 months imprisonment.',
        judgment_date: new Date('2024-02-10'),
        duration_days: 67
      },
      {
        crime_id: 'CR011',
        description: 'Document forgery for financial benefit.',
        crime_date: new Date('2024-09-18'),
        judge: 'S. Kannan',
        judge_id: judge3._id,
        court: 'Chennai District Court',
        hearings: 6,
        judgment: 'Guilty. Heavy fine and legal restriction.',
        judgment_date: new Date('2025-01-10'),
        duration_days: 114
      }
    ]
  });

  console.log('🗂  Crime records seeded');

  // --- LEAVE REQUESTS ---
  await LeaveRequest.create({
    judge_id: judge3._id,
    from_date: day(20),
    to_date: day(25),
    reason: 'Medical Leave',
    status: 'Pending'
  });

  console.log('📋 Leave requests seeded');

  // --- NOTIFICATIONS ---
  await Notification.insertMany([
    { user_id: judge2._id, title: 'New Case Assigned', message: 'Case CHN/DC/2026/0001 assigned to you', type: 'assignment', related_case: case1._id },
    { user_id: judge1._id, title: 'New Case Assigned', message: 'Case CHN/DC/2026/0003 assigned to you', type: 'assignment', related_case: case3._id },
    { user_id: judge3._id, title: 'New Case Assigned', message: 'Case CHN/DC/2026/0004 assigned to you', type: 'assignment', related_case: case4._id },
    { user_id: cit1._id, title: 'Hearing Scheduled', message: `Your hearing for CHN/DC/2026/0001 is on ${day(3).toDateString()} at 10:00 AM`, type: 'hearing', related_case: case1._id },
    { user_id: cit2._id, title: 'Case Filed to Court', message: 'Your boundary wall case has been filed to the court by P. Anitha.', type: 'case_update', related_case: case9._id },
    { user_id: cit3._id, title: 'Hearing Postponed', message: `Hearing for CHN/DC/2026/0003 moved to ${day(1).toDateString()}`, type: 'postponement', related_case: case3._id },
    { user_id: law1._id, title: 'New Case Request', message: 'Rajesh Verma has requested you for the "Fraudulent Sale" case.', type: 'request', related_case: case10._id },
    { user_id: law2._id, title: 'Hearing Scheduled', message: `Hearing for CHN/DC/2026/0002 on ${day(5).toDateString()} at 11:00 AM`, type: 'hearing', related_case: case2._id },
    { user_id: mgr._id, title: 'Case Awaiting Review', message: 'A new property case from P. Anitha is awaiting review.', type: 'case_update', related_case: case9._id },
    { user_id: pdj._id, title: 'Leave Request', message: `Judge S. Kannan has requested leave from ${day(20).toDateString()} to ${day(25).toDateString()}`, type: 'leave' }
  ]);

  console.log('🔔 Notifications seeded');

  // Judge / lawyer counters are derived from the cases above
  await syncAllStats();
  console.log('🔄 Judge/lawyer stats synced from cases');

  console.log('\n✅ DATABASE SEEDED SUCCESSFULLY!');
  console.log('\n📋 LOGIN CREDENTIALS (password for all: password123)');
  console.log('──────────────────────────────────────');
  console.log('👑 Principal Judge: pdj.chennai@gov.in');
  console.log('🏛  Court Manager:   manager.chennai@gov.in');
  console.log('👨‍⚖️  Judges:          judge.prakash@gov.in, judge.divya@gov.in, judge.kannan@gov.in');
  console.log('⚖️   Lawyers:         lawyer.ramesh@bar.in, lawyer.anitha@bar.in');
  console.log('🧑  Citizens:        suresh.kumar@gmail.com, lakshmi.devi@gmail.com, rajesh.verma@gmail.com');
  console.log('──────────────────────────────────────\n');

  await mongoose.disconnect();
  process.exit(0);
}

seed().catch(err => {
  console.error('Seed error:', err);
  process.exit(1);
});
