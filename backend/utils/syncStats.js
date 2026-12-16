const Case = require('../models/Case');
const User = require('../models/User');

// Statuses a case passes through once a judge owns it
const JUDGE_ACTIVE  = ['Court Accepted', 'Scheduled', 'Ongoing'];
const DONE          = ['Judgment Delivered', 'Closed'];
// Statuses that mean a lawyer has actually taken the case on
const LAWYER_TAKEN  = ['Lawyer Accepted', 'Filed to Court', 'Court Rejected', 'Court Accepted', 'Scheduled', 'Ongoing', 'Judgment Delivered', 'Closed'];

function efficiency(completed, pending) {
  const total = completed + pending;
  if (total === 0) return 80;
  return Math.round(60 + 40 * (completed / total));
}

// Recompute a judge's or lawyer's counters from the cases that actually exist
async function syncUserStats(userId) {
  if (!userId) return;
  const user = await User.findById(userId);
  if (!user) return;

  if (user.role === 'judge') {
    const [completed, pending] = await Promise.all([
      Case.countDocuments({ judge_id: user._id, status: { $in: DONE } }),
      Case.countDocuments({ judge_id: user._id, status: { $in: JUDGE_ACTIVE } })
    ]);
    user.cases_completed  = completed;
    user.cases_pending    = pending;
    user.efficiency_score = efficiency(completed, pending);
    await user.save();
  }

  if (user.role === 'lawyer') {
    const [handled, won, lost] = await Promise.all([
      Case.countDocuments({ lawyer_id: user._id, status: { $in: LAWYER_TAKEN } }),
      Case.countDocuments({ lawyer_id: user._id, status: { $in: DONE }, verdict: 'Favourable' }),
      Case.countDocuments({ lawyer_id: user._id, status: { $in: DONE }, verdict: 'Unfavourable' })
    ]);
    user.cases_handled = handled;
    user.cases_won     = won;
    user.cases_lost    = lost;
    await user.save();
  }
}

async function syncUsersStats(...userIds) {
  for (const id of userIds.filter(Boolean)) await syncUserStats(id);
}

async function syncAllStats() {
  const users = await User.find({ role: { $in: ['judge', 'lawyer'] } }).select('_id');
  for (const u of users) await syncUserStats(u._id);
}

module.exports = { syncUserStats, syncUsersStats, syncAllStats };
