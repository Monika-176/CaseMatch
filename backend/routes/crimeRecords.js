const express = require('express');
const router  = express.Router();
const { CrimeRecord } = require('../models/index');
const { protect, authorize } = require('../middleware/auth');

// Only court_manager can write crime records. PDJ cannot.
// GET /api/crime-records?aadhaar=xxx
router.get('/', protect, authorize('court_manager','judge','principal_judge'), async (req, res) => {
  try {
    const { aadhaar } = req.query;
    if (!aadhaar) return res.status(400).json({ success: false, message: 'Aadhaar required' });
    const record = await CrimeRecord.findOne({ aadhaar });
    res.json({ success: true, data: record || { aadhaar, crimes: [] } });
  } catch(err) { res.status(500).json({ success: false, message: err.message }); }
});

// POST /api/crime-records — court manager ONLY
router.post('/', protect, authorize('court_manager'), async (req, res) => {
  try {
    const { aadhaar, citizen_name, citizen_id, crime } = req.body;
    if (!aadhaar || !crime) return res.status(400).json({ success: false, message: 'aadhaar and crime required' });

    let record = await CrimeRecord.findOne({ aadhaar });
    if (!record) record = new CrimeRecord({ aadhaar, citizen_id, citizen_name, crimes: [] });

    const crimeId = `CR${String(record.crimes.length + 1).padStart(3,'0')}`;
    record.crimes.push({ crime_id: crimeId, ...crime });
    await record.save();

    res.status(201).json({ success: true, data: record });
  } catch(err) { res.status(400).json({ success: false, message: err.message }); }
});

// DELETE a crime entry — court_manager only
router.delete('/:aadhaar/:crimeId', protect, authorize('court_manager'), async (req, res) => {
  try {
    const record = await CrimeRecord.findOne({ aadhaar: req.params.aadhaar });
    if (!record) return res.status(404).json({ success: false, message: 'Record not found' });
    record.crimes = record.crimes.filter(c => c.crime_id !== req.params.crimeId);
    await record.save();
    res.json({ success: true, data: record });
  } catch(err) { res.status(500).json({ success: false, message: err.message }); }
});

module.exports = router;
