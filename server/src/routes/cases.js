import { Router } from 'express';
import mongoose from 'mongoose';
import RegressionCase from '../models/RegressionCase.js';
import Trace from '../models/Trace.js';
import Document from '../models/Document.js';
import { requireAuth } from '../middleware/auth.js';
import { buildRegressionCase } from '../eval/regression.js';

const MAX_PER_USER = 20;
const router = Router();
router.use(requireAuth);

// The sample-handbook documents a case may point to.
router.get('/documents', async (req, res) => {
  const docs = await Document.find({ source: 'corpus' }).sort({ slug: 1 }).select('slug title').lean();
  res.json({ documents: docs.map((d) => ({ slug: d.slug, title: d.title })) });
});

router.post('/', async (req, res) => {
  const body = req.body ?? {};
  if (!mongoose.isValidObjectId(body.traceId)) return res.status(400).json({ error: 'Missing answer to save' });
  // The question comes from the stored trace, never from the browser, and only the user's own traces are allowed.
  const trace = await Trace.findOne({ _id: body.traceId, userId: req.userId }).lean();
  if (!trace) return res.status(404).json({ error: 'Not found' });
  if (!['answered', 'abstained'].includes(trace.status)) {
    return res.status(400).json({ error: 'Only answered or not-found responses can be saved' });
  }
  if ((await RegressionCase.countDocuments({ userId: req.userId })) >= MAX_PER_USER) {
    return res.status(409).json({ error: `You can save up to ${MAX_PER_USER} cases` });
  }

  const known = new Set((await Document.find({ source: 'corpus' }).select('slug').lean()).map((d) => d.slug));
  const built = buildRegressionCase({ question: trace.question, body, knownSlugs: known });
  if (built.error) return res.status(400).json({ error: built.error });

  const _id = new mongoose.Types.ObjectId();
  const caseId = `R-${_id.toString().slice(-6)}`;
  const t = trace.data ?? {};
  try {
    const { category, behavior, question, expected_answer, required_facts, gold_docs } = built.case;
    await RegressionCase.create({
      _id, userId: req.userId, traceId: trace._id, caseId,
      category, behavior, question, expected_answer, required_facts, gold_docs,
      observed: {
        status: trace.status,
        path: trace.path,
        answer: String(t.answer ?? '').slice(0, 1500),
        citedDocs: [...new Set((t.citations ?? []).map((c) => c.docSlug).filter(Boolean))],
        settingsVersion: t.settingsVersion,
      },
    });
  } catch (e) {
    if (e.code === 11000) return res.status(409).json({ error: 'You already saved a case for this answer' });
    throw e;
  }
  res.status(201).json({ case: { caseId } });
});

export default router;