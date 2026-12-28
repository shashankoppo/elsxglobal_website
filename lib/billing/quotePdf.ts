/**
 * Minimal PDF 1.4 writer for sales quotes. No extra PDF dependency.
 */

function pdfEscape(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function wrapLine(value: string, width = 86): string[] {
  const words = value.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length > width && current) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [''];
}

export function buildQuotePdf(input: {
  title: string;
  lines: string[];
}): Buffer {
  const body: string[] = [];
  let y = 800;
  const push = (text: string, size = 11) => {
    for (const line of wrapLine(text)) {
      body.push(`BT /F1 ${size} Tf 48 ${y} Td (${pdfEscape(line)}) Tj ET`);
      y -= size + 6;
      if (y < 48) break;
    }
  };
  push(input.title, 16);
  y -= 8;
  for (const line of input.lines) push(line, 11);

  const stream = body.join('\n');
  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n',
    `4 0 obj << /Length ${Buffer.byteLength(stream, 'utf8')} >> stream\n${stream}\nendstream\nendobj\n`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n',
  ];

  let offset = 9;
  const offsets = [0];
  const parts = ['%PDF-1.4\n'];
  for (const object of objects) {
    offsets.push(offset);
    parts.push(object);
    offset += Buffer.byteLength(object, 'utf8');
  }
  const xrefStart = offset;
  const xref = [
    'xref\n',
    `0 ${objects.length + 1}\n`,
    '0000000000 65535 f \n',
    ...offsets.slice(1).map((value) => `${String(value).padStart(10, '0')} 00000 n \n`),
  ].join('');
  const trailer = `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.concat([Buffer.from(parts.join(''), 'utf8'), Buffer.from(xref + trailer, 'utf8')]);
}
