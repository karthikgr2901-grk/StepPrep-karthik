const pdfParse = require('pdf-parse');
const mammoth = require('mammoth');
const path = require('path');

async function extractTextFromUpload(file) {
  if (!file) return '';
  const ext = path.extname(file.originalname || '').toLowerCase();

  if (ext === '.txt' || file.mimetype === 'text/plain') {
    return file.buffer.toString('utf8');
  }
  if (ext === '.pdf' || file.mimetype === 'application/pdf') {
    const parsed = await pdfParse(file.buffer);
    return parsed.text || '';
  }
  if (
    ext === '.docx' ||
    file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    const result = await mammoth.extractRawText({ buffer: file.buffer });
    return result.value || '';
  }
  throw new Error('Unsupported syllabus file type. Upload PDF, TXT, or DOCX.');
}

function parseSyllabusText(rawText) {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const units = [];
  let currentUnit = null;

  const ensureUnit = (title = 'Unit 1: Core Topics') => {
    if (!currentUnit) {
      currentUnit = { title, topics: [] };
      units.push(currentUnit);
    }
    return currentUnit;
  };

  const unitHeadingRegex = /^(unit|module|chapter|part|section)\s*([0-9ivxlcdm]+)?\s*[:.\-]?\s*(.*)$/i;
  const bulletRegex = /^(?:[-*•]|\d+(?:\.\d+)*[.)]|[a-zA-Z][.)])\s+(.+)$/;

  for (const line of lines) {
    const unitMatch = line.match(unitHeadingRegex);
    if (unitMatch) {
      const prefix = unitMatch[1];
      const num = unitMatch[2] ? ` ${unitMatch[2]}` : '';
      const rest = unitMatch[3] ? `: ${unitMatch[3].trim()}` : '';
      const title = `${prefix[0].toUpperCase()}${prefix.slice(1).toLowerCase()}${num}${rest}`.trim();
      currentUnit = { title, topics: [] };
      units.push(currentUnit);
      continue;
    }

    // Sub-numbered lines like "1.1 Topic" or bullet lines become topics
    const bulletMatch = line.match(bulletRegex);
    if (bulletMatch) {
      const topicTitle = bulletMatch[1].trim();
      if (topicTitle.length >= 2) {
        ensureUnit().topics.push(buildDefaultTopic(topicTitle));
      }
      continue;
    }

    // Markdown headings ## or ###
    if (line.startsWith('#')) {
      const cleanHeading = line.replace(/^#+\s*/, '').trim();
      if (cleanHeading.length >= 2) {
        currentUnit = { title: cleanHeading, topics: [] };
        units.push(currentUnit);
      }
      continue;
    }

    // Short standalone line with colon at end acts as a unit header
    if (line.endsWith(':') && line.length <= 80) {
      currentUnit = { title: line.slice(0, -1).trim(), topics: [] };
      units.push(currentUnit);
      continue;
    }

    // Comma or semicolon separated topic list inside a unit
    if (currentUnit && line.includes(',') && line.length > 40 && !line.endsWith('.')) {
      const parts = line
        .split(/[,;]+/)
        .map((p) => p.trim())
        .filter((p) => p.length >= 2);
      for (const part of parts) {
        currentUnit.topics.push(buildDefaultTopic(part));
      }
      continue;
    }

    if (line.length >= 2 && line.length <= 160) {
      ensureUnit().topics.push(buildDefaultTopic(line));
    }
  }

  return units.filter((u) => u.topics.length > 0 || units.length === 1);
}

function buildDefaultTopic(title) {
  return {
    title: title.slice(0, 200),
    estimatedHours: 2,
    difficulty: 3,
    weightage: 10,
    importance: 'should-know',
  };
}

module.exports = {
  extractTextFromUpload,
  parseSyllabusText,
};
