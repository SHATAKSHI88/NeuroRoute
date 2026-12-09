const MAX_CHARS = 1000; // about 250 tokens
const OVERLAP_CHARS = 150;

// Break a paragraph that is too long into sentences, and hard-cut any sentence that is still too long.
function splitLong(paragraph, maxChars) {
  if (paragraph.length <= maxChars) return [paragraph];
  const out = [];
  let cur = '';
  for (const sentence of paragraph.split(/(?<=[.!?])\s+/)) {
    if (sentence.length > maxChars) {
      if (cur) out.push(cur);
      cur = '';
      for (let i = 0; i < sentence.length; i += maxChars) out.push(sentence.slice(i, i + maxChars));
    } else if (cur && cur.length + sentence.length + 1 > maxChars) {
      out.push(cur);
      cur = sentence;
    } else {
      cur = cur ? `${cur} ${sentence}` : sentence;
    }
  }
  if (cur) out.push(cur);
  return out;
}

// The last ~n characters of a chunk, starting at a word boundary. The next chunk repeats them for context.
function tail(text, n) {
  if (text.length <= n) return text;
  const cut = text.slice(-n);
  const space = cut.indexOf(' ');
  return space === -1 ? cut : cut.slice(space + 1);
}

// Greedily pack paragraphs into chunks of at most about maxChars.
function pack(body, maxChars, overlap) {
  const units = body
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .flatMap((p) => splitLong(p, maxChars));
  const chunks = [];
  let cur = '';
  for (const unit of units) {
    if (cur && cur.length + unit.length + 1 > maxChars) {
      chunks.push(cur);
      cur = tail(cur, overlap);
    }
    cur = cur ? `${cur}\n${unit}` : unit;
  }
  if (cur) chunks.push(cur);
  return chunks;
}

// "## Heading" lines start a new section. Text without headings (a PDF) is one section.
function splitSections(text) {
  const sections = [];
  let heading = '';
  let lines = [];
  const flush = () => {
    const body = lines.join('\n').trim();
    if (body) sections.push({ heading, body });
  };
  for (const line of text.split('\n')) {
    const m = line.match(/^#{2,3}\s+(.+)$/);
    if (m) {
      flush();
      heading = m[1].trim();
      lines = [];
    } else {
      lines.push(line);
    }
  }
  flush();
  return sections;
}

export function chunkDocument({ title, text, maxChars = MAX_CHARS, overlap = OVERLAP_CHARS }) {
  const chunks = [];
  for (const { heading, body } of splitSections(text)) {
    for (const piece of pack(body, maxChars, overlap)) {
      chunks.push({
        idx: chunks.length,
        heading,
        text: piece,
        // This is what gets embedded. The title and heading give the chunk context it would otherwise lack.
        embedText: `${title}${heading ? ` > ${heading}` : ''}\n${piece}`,
      });
    }
  }
  return chunks;
}