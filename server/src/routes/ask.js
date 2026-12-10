import { Router } from 'express';
import mongoose from 'mongoose';
import Trace from '../models/Trace.js';
import { requireAuth } from '../middleware/auth.js';
import { runPipeline } from '../pipeline/pipeline.js';
import { getLiveSettings } from '../eval/gateStore.js';

const MAX_ASKS_PER_HOUR = 30; // protects the shared free-tier quota
const router = Router();

router.post('/ask', requireAuth, async (req, res) => {
  const question = typeof req.body?.question === 'string' ? req.body.question : '';
  const recent = await Trace.countDocuments({ userId: req.userId, createdAt: { $gte: new Date(Date.now() - 3_600_000) } });
  if (recent >= MAX_ASKS_PER_HOUR) return res.status(429).json({ error: 'Hourly question limit reached. Try again later.' });

  try {
    const trace = await runPipeline({ question, userId: req.userId, mode: 'router', settings: await getLiveSettings() });
    const saved = await Trace.create({
      userId: req.userId, question: trace.question, path: trace.path, status: trace.status, confidence: trace.confidence, data: trace,
    });
    res.json({ id: saved.id, trace });
  } catch (e) {
    console.error('ask failed:', e);
    res.status(503).json({ error: 'The assistant is unavailable right now. Try again in a minute.' });
  }
});

router.get('/traces', requireAuth, async (req, res) => {
  const rows = await Trace.find({ userId: req.userId }).sort({ createdAt: -1 }).limit(20)
    .select('question path status confidence createdAt').lean();
  res.json({ traces: rows });
});

router.get('/traces/:id', requireAuth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Not found' });
  const row = await Trace.findOne({ _id: req.params.id, userId: req.userId }).lean(); // userId in the filter = own traces only
  if (!row) return res.status(404).json({ error: 'Not found' });
  res.json({ id: row._id, trace: row.data });
});

export default router;