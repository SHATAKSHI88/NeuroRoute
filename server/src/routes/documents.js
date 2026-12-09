import { Router } from 'express';
import multer from 'multer';
import mongoose from 'mongoose';
import { extractText, getDocumentProxy } from 'unpdf';
import Document from '../models/Document.js';
import Chunk from '../models/Chunk.js';
import { requireAuth } from '../middleware/auth.js';
import { ingestDocument } from '../rag/ingest.js';
import { retrieve } from '../rag/retrieve.js';

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_TEXT_CHARS = 80_000; // about 20K tokens: embeds well inside the 30K tokens/minute limit
const MIN_TEXT_CHARS = 200;    // less than this means the PDF is probably scanned images
const MAX_DOCS_PER_USER = 5;

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_FILE_BYTES, files: 1 } });
const router = Router();
router.use(requireAuth); // every route below is for logged-in users only

const publicDoc = (d) => ({
  id: d._id, title: d.title, filename: d.filename, chunkCount: d.chunkCount, charCount: d.charCount, createdAt: d.createdAt,
});

// Wraps multer so its errors become clean JSON responses.
function receiveFile(req, res, next) {
  upload.single('file')(req, res, (err) => {
    if (!err) return next();
    const tooBig = err.code === 'LIMIT_FILE_SIZE';
    res.status(tooBig ? 413 : 400).json({ error: tooBig ? 'PDF is larger than 5 MB' : `Upload failed (${err.message})` });
  });
}

router.post('/', receiveFile, async (req, res) => {
  const file = req.file;
  if (!file) return res.status(400).json({ error: 'Attach a PDF in the "file" field' });
  // Check the file's own header, not the browser-supplied type.
  if (file.buffer.subarray(0, 5).toString('latin1') !== '%PDF-') {
    return res.status(415).json({ error: 'Only PDF files are supported' });
  }
  const count = await Document.countDocuments({ userId: req.userId, source: 'upload' });
  if (count >= MAX_DOCS_PER_USER) {
    return res.status(409).json({ error: `You can keep at most ${MAX_DOCS_PER_USER} documents. Delete one first.` });
  }

  let text;
  try {
    const pdf = await getDocumentProxy(new Uint8Array(file.buffer));
    ({ text } = await extractText(pdf, { mergePages: true }));
    } catch (e) {
    console.error('PDF parse failed:', e.message);
    return res.status(422).json({ error: 'Could not read this PDF. It may be corrupt or password-protected.' });
  }
  text = (text || '').replace(/\0/g, '').trim();
  if (text.length < MIN_TEXT_CHARS) {
    return res.status(422).json({ error: 'This PDF has no readable text. Scanned PDFs are not supported.' });
  }
  if (text.length > MAX_TEXT_CHARS) {
    return res.status(413).json({ error: `PDF text is too long (limit ${MAX_TEXT_CHARS} characters)` });
  }

  const title = file.originalname.replace(/\.pdf$/i, '').slice(0, 120) || 'Untitled';
  try {
    const doc = await ingestDocument({
      title, text, source: 'upload', userId: req.userId, filename: file.originalname, cache: false,
    });
    res.status(201).json({ document: publicDoc(doc) });
  } catch (e) {
    console.error('ingest failed:', e.message);
    res.status(503).json({ error: 'Could not index the document right now. Try again in a minute.' });
  }
});

router.get('/', async (req, res) => {
  const docs = await Document.find({ userId: req.userId, source: 'upload' }).sort({ createdAt: -1 }).lean();
  res.json({ documents: docs.map(publicDoc) });
});

router.delete('/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Not found' });
  // The userId in the filter is what stops one user deleting another's document.
  const doc = await Document.findOneAndDelete({ _id: req.params.id, userId: req.userId, source: 'upload' });
  if (!doc) return res.status(404).json({ error: 'Not found' }); // 404, not 403, so existence isn't revealed
  await Chunk.deleteMany({ docId: doc._id });
  res.json({ ok: true });
});

// Debug endpoint: shows what retrieval returns for the logged-in user. /api/ask replaces it in Phase 4.
router.post('/search', async (req, res) => {
  const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
  if (!query || query.length > 500) return res.status(400).json({ error: 'Query must be 1 to 500 characters' });
  try {
    const results = await retrieve(query, { userId: req.userId, k: 5 });
    res.json({
      results: results.map((r) => ({
        source: r.source, docTitle: r.docTitle, heading: r.heading, score: Number(r.score.toFixed(4)), text: r.text,
      })),
    });
  } catch (e) {
    console.error('search failed:', e.message);
    res.status(503).json({ error: 'Search is unavailable right now. Try again in a minute.' });
  }
});

export default router;