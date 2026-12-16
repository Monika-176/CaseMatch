const express = require('express');
const router  = express.Router();
const Case    = require('../models/Case');
const { protect } = require('../middleware/auth');

// POST /api/ai/similar-cases — uses OpenRouter (OpenAI-compatible chat completions)
router.post('/similar-cases', protect, async (req, res) => {
  try {
    if (typeof globalThis.fetch !== 'function') {
      return res.status(500).json({ success: false, message: 'Fetch API is not available in this Node runtime' });
    }

    const { description, case_type } = req.body;
    if (!description) return res.status(400).json({ success: false, message: 'Description required' });

    // Fetch past closed cases from DB (or demo data if empty)
    const pastCases = await Case.find({
      status: { $in: ['Judgment Delivered','Closed'] },
      case_type: case_type || { $exists: true }
    }).select('case_number title description case_type judgment hearings_completed duration_days judge_id')
      .populate('judge_id','name court')
      .limit(10);

    // Demo data fallback
    const demoSimilar = [
      {
        case_ref: 'CHN/DC/2022/0087',
        description: 'Theft of vehicle accessories from parked cars in commercial areas. Multiple victims reported similar incidents over 2 months.',
        judgment: 'Accused found guilty based on eyewitness accounts and CCTV evidence. Sentenced to 18 months imprisonment and ordered to pay compensation to victims.',
        similarity_reason: 'Similar MO (method of operation) — organized theft with multiple targets',
        recommendation: 'Medium security offense. Recommend incarceration + restitution.'
      },
      {
        case_ref: 'CHN/DC/2023/0145',
        description: 'Burglary during nighttime with sophisticated alarm bypass. Valuables stolen from residential safe.',
        judgment: 'Skilled burglary with premeditation. Sentenced to 3 years imprisonment, confiscation of burglary tools.',
        similarity_reason: 'Requires technical knowledge, targets high-value items',
        recommendation: 'High-severity case. Custodial sentence warranted given sophistication.'
      }
    ];

    const casesForPrompt = pastCases.length > 0
      ? pastCases.map(c => ({
          case_ref: c.case_number || 'PENDING',
          description: c.description,
          judgment: c.judgment,
          hearings: c.hearings_completed,
          duration: c.duration_days,
          judge: c.judge_id?.name
        }))
      : demoSimilar;

    // Call OpenRouter API
    const systemPrompt = `You are a legal analysis AI. Given a case description, find similar precedent cases and recommend a judgment approach. Return JSON with: { "similar": [ { "case_ref", "description", "judgment", "similarity_reason", "similarity_score": "High|Medium|Low", "recommendation" } ], "ai_recommendation": "Overall guidance text" }`;

    const userPrompt = `
Case Type: ${case_type || 'General'}
Description: ${description}

Similar past cases (from database/precedent):
${JSON.stringify(casesForPrompt, null, 2)}

Analyze similarities and provide judgment recommendations. Return only valid JSON.`;

    if (!process.env.OPENROUTER_API_KEY) {
      return res.status(500).json({ success: false, message: 'OPENROUTER_API_KEY is not set', data: { similar: demoSimilar, ai_recommendation: 'AI key not configured. Demo data shown above.' } });
    }

    const response = await globalThis.fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${process.env.OPENROUTER_API_KEY}`,
        'HTTP-Referer': process.env.OPENROUTER_SITE_URL || 'http://localhost:3000',
        'X-Title': 'CaseMatch'
      },
      body: JSON.stringify({
        model: process.env.OPENROUTER_MODEL || 'openai/gpt-4o-mini',
        max_tokens: 2000,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ]
      })
    });

    if (!response.ok) {
      console.error('OpenRouter API error:', response.status, await response.text());
      return res.status(500).json({ success: false, message: 'AI service unavailable', data: { similar: demoSimilar, ai_recommendation: 'Unable to fetch real recommendations. Demo data shown above.' } });
    }

    const data = await response.json();
    const textContent = data.choices?.[0]?.message?.content || '';
    const jsonMatch = textContent.match(/\{[\s\S]*\}/);
    let result = { similar: demoSimilar, ai_recommendation: 'Analysis complete. Review similar cases above.' };
    if (jsonMatch) {
      try { result = JSON.parse(jsonMatch[0]); } catch (e) { console.error('Failed to parse AI JSON:', e.message); }
    }

    res.json({ success: true, data: result });
  } catch(err) {
    console.error('AI route error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/ai/assign-preview — preview judge assignment
router.post('/assign-preview', protect, async (req, res) => {
  try {
    const { case_type, district } = req.body;
    const judges = await Case.collection.db.collection('users')
      .find({ role: 'judge', isActive: true, is_on_leave: false })
      .toArray();

    if (!judges.length) return res.status(400).json({ success: false, message: 'No judges available' });

    const scored = judges.map(j => {
      let score = j.efficiency_score || 70;
      score -= (j.cases_pending || 0) * 0.5;
      if (j.district && district && j.district.toLowerCase() === district.toLowerCase()) score += 15;
      return { judge: j, score };
    }).sort((a,b) => b.score - a.score);

    res.json({ success: true, data: { recommended: scored[0], ranked_judges: scored } });
  } catch(err) { res.status(500).json({ success: false, message: err.message }); }
});

module.exports = router;
