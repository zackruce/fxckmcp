/*
 * FxckMcp — Zero-Dependency Native Media & Office Document Engine (lib/documents.js)
 *
 * Pure Node.js (built-in `zlib` + `Buffer` only):
 *   - Images: PNG, JPEG, GIF, WebP magic-byte detection -> MCP type:"image" base64
 *   - ZIP reader & writer (CRC32 + raw Deflate/Inflate) for OOXML
 *   - DOCX: read (Markdown + outline), create from Markdown, and lossless XML text patch
 *   - XLSX/XLSM: read sheets/ranges/search (Markdown table), create workbooks from JSON rows
 *   - PDF: extract text/pages (FlateDecode + Tj/TJ operators) and generate clean PDF 1.4 docs
 */
'use strict';

const zlib = require('zlib');

// ---------------------------------------------------------------------------
// Images (PNG, JPEG, GIF, WebP)
// ---------------------------------------------------------------------------
const IMAGE_EXT_MAP = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp'
};

function detectImageMime(buf, ext = '') {
  if (Buffer.isBuffer(buf) && buf.length >= 12) {
    if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
    if (buf.slice(0, 6).toString('ascii') === 'GIF87a' || buf.slice(0, 6).toString('ascii') === 'GIF89a') return 'image/gif';
    if (buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  }
  const e = String(ext || '').toLowerCase();
  return IMAGE_EXT_MAP[e] || null;
}

// ---------------------------------------------------------------------------
// Minimal CRC32 + ZIP Reader/Writer (stored & deflate)
// ---------------------------------------------------------------------------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const MAX_ZIP_ENTRIES = 2000;
const MAX_ZIP_ENTRY_BYTES = 25 * 1024 * 1024;
const MAX_ZIP_TOTAL_BYTES = 50 * 1024 * 1024;
const MAX_PDF_STREAM_BYTES = 16 * 1024 * 1024;
const MAX_PDF_TOTAL_BYTES = 32 * 1024 * 1024;
const MAX_PDF_STREAMS = 500;
const MAX_SPREADSHEET_CELLS = 10000;

function readZip(buf, { filter } = {}) {
  // Locate End of Central Directory (EOCD) signature 0x06054b50
  let eocd = -1;
  const minPos = Math.max(0, buf.length - 65557);
  for (let i = buf.length - 22; i >= minPos; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('Invalid ZIP/OOXML archive (EOCD not found)');
  const totalEntries = buf.readUInt16LE(eocd + 10);
  if (totalEntries > MAX_ZIP_ENTRIES) {
    throw new Error(`ZIP archive has too many entries (${totalEntries}, limit ${MAX_ZIP_ENTRIES})`);
  }
  let cdOffset = buf.readUInt32LE(eocd + 16);
  const files = new Map();
  let totalUncompressed = 0;

  for (let i = 0; i < totalEntries; i++) {
    if (cdOffset + 46 > buf.length || buf.readUInt32LE(cdOffset) !== 0x02014b50) break;
    const method = buf.readUInt16LE(cdOffset + 10);
    const compSize = buf.readUInt32LE(cdOffset + 20);
    const uncompSize = buf.readUInt32LE(cdOffset + 24);
    const nameLen = buf.readUInt16LE(cdOffset + 28);
    const extraLen = buf.readUInt16LE(cdOffset + 30);
    const commentLen = buf.readUInt16LE(cdOffset + 32);
    const localOffset = buf.readUInt32LE(cdOffset + 42);
    const name = buf.slice(cdOffset + 46, cdOffset + 46 + nameLen).toString('utf8');
    cdOffset += 46 + nameLen + extraLen + commentLen;

    if (typeof filter === 'function' && !filter(name)) continue;

    if (uncompSize > MAX_ZIP_ENTRY_BYTES) {
      throw new Error(`ZIP entry "${name}" exceeds uncompressed limit (${MAX_ZIP_ENTRY_BYTES} bytes)`);
    }
    if (localOffset + 30 > buf.length || buf.readUInt32LE(localOffset) !== 0x04034b50) continue;
    const lNameLen = buf.readUInt16LE(localOffset + 26);
    const lExtraLen = buf.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + lNameLen + lExtraLen;
    if (dataStart + compSize > buf.length) throw new Error(`Corrupt ZIP entry bounds for "${name}"`);
    const compData = buf.slice(dataStart, dataStart + compSize);
    const budget = Math.min(MAX_ZIP_ENTRY_BYTES, MAX_ZIP_TOTAL_BYTES - totalUncompressed);
    if (budget <= 0) throw new Error('ZIP archive exceeds total uncompressed size limit (possible zip bomb)');
    let data;
    if (method === 0) {
      if (compData.length > budget) throw new Error('ZIP archive exceeds total uncompressed size limit');
      data = compData;
    } else if (method === 8) {
      try {
        data = zlib.inflateRawSync(compData, { maxOutputLength: budget });
      } catch (err) {
        if (err && err.code === 'ERR_BUFFER_TOO_LARGE') {
          throw new Error('ZIP archive exceeds total uncompressed size limit (possible zip bomb)');
        }
        throw err;
      }
    } else continue;
    totalUncompressed += data.length;
    files.set(name, data);
  }
  return files;
}

function writeZip(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const [name, raw] of entries) {
    const data = Buffer.isBuffer(raw) ? raw : Buffer.from(String(raw), 'utf8');
    const nameBuf = Buffer.from(name, 'utf8');
    const comp = zlib.deflateRawSync(data, { level: 6 });
    const crc = crc32(data);

    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4); // version needed
    lh.writeUInt16LE(0, 6);  // flags
    lh.writeUInt16LE(8, 8);  // deflate
    lh.writeUInt16LE(0, 10); // mod time
    lh.writeUInt16LE(0, 12); // mod date
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(comp.length, 18);
    lh.writeUInt32LE(data.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    lh.writeUInt16LE(0, 28);
    localParts.push(lh, nameBuf, comp);

    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0, 8);
    ch.writeUInt16LE(8, 10);
    ch.writeUInt16LE(0, 12);
    ch.writeUInt16LE(0, 14);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(comp.length, 20);
    ch.writeUInt32LE(data.length, 24);
    ch.writeUInt16LE(nameBuf.length, 28);
    ch.writeUInt16LE(0, 30);
    ch.writeUInt16LE(0, 32);
    ch.writeUInt16LE(0, 34);
    ch.writeUInt16LE(0, 36);
    ch.writeUInt32LE(0, 38);
    ch.writeUInt32LE(offset, 42);
    centralParts.push(ch, nameBuf);

    offset += lh.length + nameBuf.length + comp.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, eocd]);
}

function unescapeXml(s) {
  return String(s || '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&amp;/g, '&');
}

function escapeXml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// ---------------------------------------------------------------------------
// DOCX: Read, Create from Markdown, and XML Edit
// ---------------------------------------------------------------------------
function readDocx(buf, { outlineOnly = false } = {}) {
  const zip = readZip(buf, { filter: (name) => name === 'word/document.xml' });
  const docXml = zip.get('word/document.xml');
  if (!docXml) throw new Error('Invalid DOCX: missing word/document.xml');
  const xml = docXml.toString('utf8');

  const paragraphs = xml.match(/<w:p[\s>][\s\S]*?<\/w:p>/g) || [];
  const lines = [];
  const outline = [];

  for (const p of paragraphs) {
    const styleMatch = p.match(/<w:pStyle\s+w:val="([^"]+)"/);
    const style = styleMatch ? styleMatch[1] : '';
    const texts = [];
    const tRe = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\/>|<w:br\/>/g;
    let m;
    while ((m = tRe.exec(p)) !== null) {
      if (m[0].startsWith('<w:tab')) texts.push('\t');
      else if (m[0].startsWith('<w:br')) texts.push('\n');
      else texts.push(unescapeXml(m[1]));
    }
    const text = texts.join('').trim();
    if (!text) continue;
    const hMatch = style.match(/Heading(\d)/i);
    if (hMatch) {
      const level = Math.max(1, Math.min(6, Number(hMatch[1])));
      const md = `${'#'.repeat(level)} ${text}`;
      outline.push(md);
      lines.push(md);
    } else if (/Title/i.test(style)) {
      const md = `# ${text}`;
      outline.push(md);
      lines.push(md);
    } else if (!outlineOnly) {
      lines.push(text);
    }
  }

  return {
    outline,
    markdown: (outlineOnly ? outline : lines).join('\n\n') || '(empty document)',
    paragraphCount: paragraphs.length
  };
}

function writeDocx(markdownText) {
  const rawLines = String(markdownText || '').replace(/\r\n/g, '\n').split('\n');
  const bodyParas = [];
  for (const line of rawLines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const hm = trimmed.match(/^(#{1,6})\s+(.*)$/);
    if (hm) {
      const level = hm[1].length;
      bodyParas.push(`<w:p><w:pPr><w:pStyle w:val="Heading${level}"/></w:pPr><w:r><w:t xml:space="preserve">${escapeXml(hm[2])}</w:t></w:r></w:p>`);
    } else if (/^[-*]\s+/.test(trimmed)) {
      const text = trimmed.replace(/^[-*]\s+/, '• ');
      bodyParas.push(`<w:p><w:r><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`);
    } else {
      bodyParas.push(`<w:p><w:r><w:t xml:space="preserve">${escapeXml(trimmed)}</w:t></w:r></w:p>`);
    }
  }

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const docRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:rPr><w:b/><w:sz w:val="36"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:rPr><w:b/><w:sz w:val="28"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:rPr><w:b/><w:sz w:val="24"/></w:rPr></w:style>
</w:styles>`;

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${bodyParas.join('')}<w:sectPr/></w:body>
</w:document>`;

  return writeZip([
    ['[Content_Types].xml', contentTypes],
    ['_rels/.rels', rels],
    ['word/_rels/document.xml.rels', docRels],
    ['word/styles.xml', styles],
    ['word/document.xml', documentXml]
  ]);
}

function editDocxText(buf, oldText, newText) {
  if (typeof oldText !== 'string' || !oldText.length) {
    throw new Error('oldText must be a non-empty string');
  }
  if (typeof newText !== 'string') {
    throw new Error('newText must be a string');
  }
  const zip = readZip(buf);
  const docXml = zip.get('word/document.xml');
  if (!docXml) throw new Error('Invalid DOCX: missing word/document.xml');
  const xml = docXml.toString('utf8');
  const escOld = escapeXml(oldText);
  const escNew = escapeXml(newText);
  let replaced = false;
  const updated = xml.replace(/(<w:t(?:\s[^>]*)?>)([\s\S]*?)(<\/w:t>)/g, (full, openTag, inner, closeTag) => {
    if (replaced) return full;
    const idx = inner.indexOf(escOld);
    if (idx < 0) return full;
    replaced = true;
    return openTag + inner.slice(0, idx) + escNew + inner.slice(idx + escOld.length) + closeTag;
  });
  if (!replaced) throw new Error(`Text not found in DOCX text nodes: ${oldText}`);
  zip.set('word/document.xml', Buffer.from(updated, 'utf8'));
  return writeZip([...zip.entries()]);
}

// ---------------------------------------------------------------------------
// XLSX / XLSM: Read Sheets/Ranges/Search & Create Workbooks
// ---------------------------------------------------------------------------
function colToIdx(col) {
  let n = 0;
  for (const ch of col.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

function idxToCol(idx) {
  let s = '';
  let n = idx + 1;
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function parseCellRef(ref) {
  const m = String(ref || '').trim().match(/^([A-Za-z]+)(\d+)$/);
  if (!m) return null;
  return { col: colToIdx(m[1]), row: Number(m[2]) - 1 };
}

function parseRange(rangeStr) {
  if (!rangeStr) return null;
  const parts = String(rangeStr).split(':');
  const start = parseCellRef(parts[0]);
  const end = parseCellRef(parts[1] || parts[0]);
  if (!start || !end) return null;
  return {
    r0: Math.min(start.row, end.row),
    r1: Math.max(start.row, end.row),
    c0: Math.min(start.col, end.col),
    c1: Math.max(start.col, end.col)
  };
}

function readSpreadsheet(buf, { sheet, range, search } = {}) {
  const zip = readZip(buf, { filter: (name) => name.endsWith('.xml') || name.endsWith('.rels') });
  const wbXml = zip.get('xl/workbook.xml');
  if (!wbXml) throw new Error('Invalid XLSX/XLSM: missing xl/workbook.xml');

  // Parse shared strings
  const sharedStrings = [];
  const ssBuf = zip.get('xl/sharedStrings.xml');
  if (ssBuf) {
    const ssXml = ssBuf.toString('utf8');
    const siMatches = ssXml.match(/<si[\s>][\s\S]*?<\/si>/g) || [];
    for (const si of siMatches) {
      const parts = [];
      const tRe = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g;
      let m;
      while ((m = tRe.exec(si)) !== null) parts.push(unescapeXml(m[1]));
      sharedStrings.push(parts.join(''));
    }
  }

  // Map relationship IDs from xl/_rels/workbook.xml.rels to actual worksheet targets
  const relTargets = new Map();
  const relsBuf = zip.get('xl/_rels/workbook.xml.rels');
  if (relsBuf) {
    const relsXml = relsBuf.toString('utf8');
    const relRe = /<Relationship\b([^>]*?)\/?>/g;
    let rm;
    while ((rm = relRe.exec(relsXml)) !== null) {
      const attrs = rm[1];
      const idM = attrs.match(/\bId="([^"]+)"/);
      const tgtM = attrs.match(/\bTarget="([^"]+)"/);
      if (idM && tgtM) {
        let tgt = tgtM[1].replace(/^\/+/, '');
        if (!tgt.startsWith('xl/')) tgt = `xl/${tgt}`;
        relTargets.set(idM[1], tgt);
      }
    }
  }

  // Parse sheet names and resolve their true worksheet XML paths
  const sheets = [];
  const sheetRe = /<sheet\b([^>]*?)\/?>/g;
  let sm;
  let idx = 1;
  while ((sm = sheetRe.exec(wbXml.toString('utf8'))) !== null) {
    const attrs = sm[1];
    const nameM = attrs.match(/\bname="([^"]+)"/);
    if (!nameM) continue;
    const ridM = attrs.match(/\br:id="([^"]+)"/);
    const resolvedPath = (ridM && relTargets.get(ridM[1])) || `xl/worksheets/sheet${idx}.xml`;
    sheets.push({ name: unescapeXml(nameM[1]), path: resolvedPath });
    idx++;
  }
  if (!sheets.length) throw new Error('No worksheets found in workbook');

  let target = sheets[0];
  if (sheet !== undefined && sheet !== null && sheet !== '') {
    if (typeof sheet === 'number') target = sheets[sheet] || sheets[0];
    else {
      const found = sheets.find((s) => s.name.toLowerCase() === String(sheet).toLowerCase());
      if (!found) throw new Error(`Sheet not found: ${sheet}. Available: ${sheets.map((s) => s.name).join(', ')}`);
      target = found;
    }
  }

  const wsBuf = zip.get(target.path);
  if (!wsBuf) throw new Error(`Worksheet XML missing: ${target.path}`);
  const wsXml = wsBuf.toString('utf8');

  const grid = new Map();
  let maxRow = 0;
  let maxCol = 0;
  // Handle arbitrary attribute order and self-closing empty styled cells (<c r="A1" s="1"/>)
  const cellRe = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
  let cm;
  while ((cm = cellRe.exec(wsXml)) !== null) {
    const attrs = cm[1];
    const inner = cm[2] || '';
    const refM = attrs.match(/\br="([A-Za-z]+\d+)"/);
    if (!refM) continue;
    const pos = parseCellRef(refM[1]);
    if (!pos) continue;
    if (!inner) continue;
    const typeMatch = attrs.match(/\bt="([^"]+)"/);
    const cellType = typeMatch ? typeMatch[1] : '';
    let val = '';
    if (cellType === 'inlineStr') {
      const parts = [];
      const tRe = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g;
      let tm;
      while ((tm = tRe.exec(inner)) !== null) parts.push(unescapeXml(tm[1]));
      val = parts.join('');
    } else {
      const vm = inner.match(/<v>([\s\S]*?)<\/v>/);
      if (vm) {
        if (cellType === 's') val = sharedStrings[Number(vm[1])] ?? '';
        else if (cellType === 'b') val = vm[1] === '1' ? 'TRUE' : 'FALSE';
        else val = unescapeXml(vm[1]);
      }
    }
    grid.set(`${pos.row},${pos.col}`, val);
    if (pos.row > maxRow) maxRow = pos.row;
    if (pos.col > maxCol) maxCol = pos.col;
  }

  if (search) {
    const q = String(search).toLowerCase();
    const hits = [];
    for (const [k, v] of grid) {
      if (String(v).toLowerCase().includes(q)) {
        const [r, c] = k.split(',').map(Number);
        hits.push(`${idxToCol(c)}${r + 1}: ${v}`);
      }
    }
    return { sheets: sheets.map((s) => s.name), activeSheet: target.name, hits, markdown: hits.length ? hits.join('\n') : 'No cells matched.' };
  }

  const rng = parseRange(range) || { r0: 0, r1: Math.min(maxRow, 199), c0: 0, c1: Math.min(maxCol, 39) };
  const requestedCells = (rng.r1 - rng.r0 + 1) * (rng.c1 - rng.c0 + 1);
  if (requestedCells > MAX_SPREADSHEET_CELLS) {
    throw new Error(`Spreadsheet range exceeds cell limit (${requestedCells} cells, limit ${MAX_SPREADSHEET_CELLS})`);
  }
  const rows = [];
  for (let r = rng.r0; r <= Math.min(rng.r1, maxRow); r++) {
    const row = [];
    for (let c = rng.c0; c <= Math.min(rng.c1, maxCol); c++) {
      row.push(String(grid.get(`${r},${c}`) ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' '));
    }
    rows.push(row);
  }

  let markdown = '(empty sheet)';
  if (rows.length) {
    const headers = rows[0].map((v, i) => v || idxToCol(rng.c0 + i));
    const mdLines = [
      `| ${headers.join(' | ')} |`,
      `| ${headers.map(() => '---').join(' | ')} |`
    ];
    for (let i = 1; i < rows.length; i++) {
      mdLines.push(`| ${rows[i].join(' | ')} |`);
    }
    markdown = mdLines.join('\n');
  }

  return {
    sheets: sheets.map((s) => s.name),
    activeSheet: target.name,
    rowCount: maxRow + 1,
    colCount: maxCol + 1,
    markdown
  };
}

function writeSpreadsheet(sheetsObj) {
  const sheetEntries = Object.entries(sheetsObj || {});
  if (!sheetEntries.length) throw new Error('sheets must be a non-empty object mapping sheet names to 2D row arrays');

  const files = [];
  const wbSheets = [];
  const wbRels = [];
  const ctOverrides = [];

  sheetEntries.forEach(([name, rows], idx) => {
    const sheetNum = idx + 1;
    const xmlRows = (Array.isArray(rows) ? rows : []).map((row, rIdx) => {
      const cells = (Array.isArray(row) ? row : [row]).map((val, cIdx) => {
        const ref = `${idxToCol(cIdx)}${rIdx + 1}`;
        if (typeof val === 'number' && Number.isFinite(val)) {
          return `<c r="${ref}"><v>${val}</v></c>`;
        }
        const s = String(val ?? '');
        if (s.startsWith('=')) {
          return `<c r="${ref}"><f>${escapeXml(s.slice(1))}</f></c>`;
        }
        return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(s)}</t></is></c>`;
      });
      return `<row r="${rIdx + 1}">${cells.join('')}</row>`;
    });

    const wsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${xmlRows.join('')}</sheetData></worksheet>`;
    files.push([`xl/worksheets/sheet${sheetNum}.xml`, wsXml]);
    wbSheets.push(`<sheet name="${escapeXml(name)}" sheetId="${sheetNum}" r:id="rId${sheetNum}"/>`);
    wbRels.push(`<Relationship Id="rId${sheetNum}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${sheetNum}.xml"/>`);
    ctOverrides.push(`<Override PartName="/xl/worksheets/sheet${sheetNum}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`);
  });

  files.push(['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  ${ctOverrides.join('')}
</Types>`]);

  files.push(['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`]);

  files.push(['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${wbSheets.join('')}</sheets></workbook>`]);

  files.push(['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${wbRels.join('')}</Relationships>`]);

  return writeZip(files);
}

// ---------------------------------------------------------------------------
// PDF: Pure-Node Text Extraction & PDF 1.4 Generation
// ---------------------------------------------------------------------------
function decodePdfLiteral(s) {
  return s
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\t/g, '\t')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')')
    .replace(/\\\\/g, '\\')
    .replace(/\\([0-7]{1,3})/g, (_, oct) => String.fromCharCode(parseInt(oct, 8)));
}

function extractTextFromPdfStream(streamStr) {
  const chunks = [];
  const btBlocks = streamStr.match(/BT[\s\S]*?ET/g) || [streamStr];
  for (const block of btBlocks) {
    const lines = [];
    // Match TJ arrays [(...) -10 (...)] TJ or simple (...) Tj
    const opRe = /\[([\s\S]*?)\]\s*TJ|\(((?:\\.|[^\\)])*)\)\s*(?:Tj|'|")|<([0-9A-Fa-f\s]+)>\s*Tj|(T\*|Td|TD)/g;
    let m;
    let cur = '';
    while ((m = opRe.exec(block)) !== null) {
      if (m[1] !== undefined) {
        const innerRe = /\(((?:\\.|[^\\)])*)\)|(-?\d+(?:\.\d+)?)/g;
        let im;
        while ((im = innerRe.exec(m[1])) !== null) {
          if (im[1] !== undefined) cur += decodePdfLiteral(im[1]);
          else if (Number(im[2]) < -150) cur += ' ';
        }
      } else if (m[2] !== undefined) {
        cur += decodePdfLiteral(m[2]);
      } else if (m[3] !== undefined) {
        const hex = m[3].replace(/\s+/g, '');
        let s = '';
        for (let i = 0; i + 1 < hex.length; i += 2) {
          const code = parseInt(hex.slice(i, i + 2), 16);
          if (code >= 32 && code < 127) s += String.fromCharCode(code);
        }
        cur += s;
      } else if (m[4]) {
        if (cur.trim()) { lines.push(cur.trim()); cur = ''; }
      }
    }
    if (cur.trim()) lines.push(cur.trim());
    if (lines.length) chunks.push(lines.join('\n'));
  }
  return chunks.join('\n');
}

function readPdf(buf, { startPage = 1, endPage } = {}) {
  const latin = buf.toString('latin1');
  if (!latin.startsWith('%PDF-')) throw new Error('Invalid PDF file (missing %PDF- header)');

  const pagesText = [];
  const endPageNum = (endPage !== undefined && endPage !== null && Number.isFinite(Number(endPage)) && Number(endPage) > 0)
    ? Math.floor(Number(endPage))
    : null;
  const streamRe = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let sm;
  let totalInflated = 0;
  let streamCount = 0;
  while ((sm = streamRe.exec(latin)) !== null) {
    if (endPageNum !== null && pagesText.length >= endPageNum) break;
    streamCount++;
    if (streamCount > MAX_PDF_STREAMS) {
      throw new Error(`PDF exceeds maximum stream count (${MAX_PDF_STREAMS})`);
    }
    const headerBefore = latin.slice(Math.max(0, sm.index - 250), sm.index);
    const rawBytes = Buffer.from(sm[1], 'latin1');
    let decoded;
    if (/\/FlateDecode/.test(headerBefore)) {
      const remaining = MAX_PDF_TOTAL_BYTES - totalInflated;
      if (remaining <= 0) {
        throw new Error(`PDF exceeds total decompressed size budget (${MAX_PDF_TOTAL_BYTES} bytes)`);
      }
      const budget = Math.min(MAX_PDF_STREAM_BYTES, remaining);
      let inflated = null;
      try {
        inflated = zlib.inflateSync(rawBytes, { maxOutputLength: budget });
      } catch (err1) {
        if (err1 && err1.code === 'ERR_BUFFER_TOO_LARGE') {
          throw new Error(`PDF exceeds total decompressed size budget (${MAX_PDF_TOTAL_BYTES} bytes)`);
        }
        try {
          inflated = zlib.inflateRawSync(rawBytes, { maxOutputLength: budget });
        } catch (err2) {
          if (err2 && err2.code === 'ERR_BUFFER_TOO_LARGE') {
            throw new Error(`PDF exceeds total decompressed size budget (${MAX_PDF_TOTAL_BYTES} bytes)`);
          }
          continue;
        }
      }
      totalInflated += inflated.length;
      if (totalInflated > MAX_PDF_TOTAL_BYTES) {
        throw new Error(`PDF exceeds total decompressed size budget (${MAX_PDF_TOTAL_BYTES} bytes)`);
      }
      decoded = inflated.toString('latin1');
    } else {
      decoded = sm[1];
    }
    const text = extractTextFromPdfStream(decoded);
    if (text && text.trim()) pagesText.push(text.trim());
  }

  const totalPages = Math.max(1, (latin.match(/\/Type\s*\/Page\b/g) || []).length, pagesText.length);
  const s = Math.max(1, Number(startPage) || 1);
  const e = Math.min(pagesText.length || 1, Number(endPage) || pagesText.length || 1);
  const sliced = pagesText.slice(s - 1, e);
  const text = sliced.length
    ? sliced.map((t, i) => `--- Page ${s + i} ---\n${t}`).join('\n\n')
    : '(no extractable text streams found — PDF may be scanned/image-only)';

  return { totalPages, extractedStreams: pagesText.length, text };
}

function escapePdfString(s) {
  return String(s || '')
    .replace(/[^\x20-\x7e]/g, '?')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function writePdf(text, { title = 'FxckMcp Document' } = {}) {
  const rawLines = String(text || '').replace(/\r\n/g, '\n').split('\n');
  const wrapped = [];
  for (const line of rawLines) {
    if (line.length <= 90) { wrapped.push(line); continue; }
    for (let i = 0; i < line.length; i += 90) wrapped.push(line.slice(i, i + 90));
  }
  const linesPerPage = 48;
  const pages = [];
  for (let i = 0; i < Math.max(1, wrapped.length); i += linesPerPage) {
    pages.push(wrapped.slice(i, i + linesPerPage));
  }

  const objects = [];
  // 1: Catalog, 2: Pages, 3: Font
  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  const pageObjNums = pages.map((_, i) => 4 + i * 2);
  objects.push(`2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pages.length} >>\nendobj\n`);
  objects.push('3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');

  pages.forEach((pLines, idx) => {
    const pageNum = 4 + idx * 2;
    const contentNum = pageNum + 1;
    const streamCmds = ['BT', '/F1 11 Tf', '50 750 Td', '14 TL'];
    pLines.forEach((l, li) => {
      if (li === 0) streamCmds.push(`(${escapePdfString(l)}) Tj`);
      else streamCmds.push(`T* (${escapePdfString(l)}) Tj`);
    });
    streamCmds.push('ET');
    const streamStr = streamCmds.join('\n');
    objects.push(`${pageNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentNum} 0 R >>\nendobj\n`);
    objects.push(`${contentNum} 0 obj\n<< /Length ${Buffer.byteLength(streamStr, 'latin1')} >>\nstream\n${streamStr}\nendstream\nendobj\n`);
  });

  const infoNum = 4 + pages.length * 2;
  objects.push(`${infoNum} 0 obj\n<< /Title (${escapePdfString(title)}) /Producer (FxckMcp v2.0.4) >>\nendobj\n`);

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'latin1'));
    pdf += obj;
  }
  const xrefPos = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info ${infoNum} 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}

module.exports = {
  detectImageMime,
  readDocx,
  writeDocx,
  editDocxText,
  readSpreadsheet,
  writeSpreadsheet,
  readPdf,
  writePdf
};
