/** Minimal DNS wire codec for the on-deployment authoritative responder. */

export type DnsQuestion = { name: string; type: number; class: number };
export type DnsAnswer = { name: string; type: number; ttl: number; data: Buffer };

const TYPE_BY_NAME: Record<string, number> = {
  A: 1,
  NS: 2,
  CNAME: 5,
  SOA: 6,
  PTR: 12,
  MX: 15,
  TXT: 16,
  AAAA: 28,
  SRV: 33,
  CAA: 257,
};

export function dnsTypeCode(type: string): number {
  return TYPE_BY_NAME[String(type || '').toUpperCase()] || 0;
}

export function encodeName(name: string): Buffer {
  const labels = String(name || '')
    .replace(/\.$/, '')
    .split('.')
    .filter(Boolean);
  const parts: Buffer[] = [];
  for (const label of labels) {
    const bytes = Buffer.from(label, 'ascii');
    parts.push(Buffer.from([bytes.length]), bytes);
  }
  parts.push(Buffer.from([0]));
  return Buffer.concat(parts);
}

export function decodeName(buf: Buffer, offset: number): { name: string; offset: number } {
  const labels: string[] = [];
  let jumped = false;
  let cursor = offset;
  let end = offset;
  let hops = 0;
  while (cursor < buf.length && hops < 20) {
    const len = buf[cursor];
    if (len === 0) {
      if (!jumped) end = cursor + 1;
      break;
    }
    if ((len & 0xc0) === 0xc0) {
      const ptr = ((len & 0x3f) << 8) | buf[cursor + 1];
      if (!jumped) end = cursor + 2;
      cursor = ptr;
      jumped = true;
      hops += 1;
      continue;
    }
    labels.push(buf.subarray(cursor + 1, cursor + 1 + len).toString('ascii'));
    cursor += 1 + len;
    if (!jumped) end = cursor;
  }
  return { name: labels.join('.').toLowerCase(), offset: end };
}

export function parseQuery(msg: Buffer): { id: number; questions: DnsQuestion[] } | null {
  if (msg.length < 12) return null;
  const id = msg.readUInt16BE(0);
  const qd = msg.readUInt16BE(4);
  let offset = 12;
  const questions: DnsQuestion[] = [];
  for (let i = 0; i < qd; i += 1) {
    const decoded = decodeName(msg, offset);
    offset = decoded.offset;
    if (offset + 4 > msg.length) return null;
    questions.push({
      name: decoded.name,
      type: msg.readUInt16BE(offset),
      class: msg.readUInt16BE(offset + 2),
    });
    offset += 4;
  }
  return { id, questions };
}

export function encodeAnswer(answer: DnsAnswer): Buffer {
  const name = encodeName(answer.name);
  const header = Buffer.alloc(10);
  header.writeUInt16BE(answer.type, 0);
  header.writeUInt16BE(1, 2);
  header.writeUInt32BE(answer.ttl, 4);
  header.writeUInt16BE(answer.data.length, 8);
  return Buffer.concat([name, header, answer.data]);
}

export function encodeResponse(id: number, questions: DnsQuestion[], answers: DnsAnswer[], rcode = 0): Buffer {
  const header = Buffer.alloc(12);
  header.writeUInt16BE(id, 0);
  header.writeUInt16BE(0x8400 | (rcode & 0xf), 2);
  header.writeUInt16BE(questions.length, 4);
  header.writeUInt16BE(answers.length, 6);
  const qbufs = questions.map((q) => {
    const name = encodeName(q.name);
    const tail = Buffer.alloc(4);
    tail.writeUInt16BE(q.type, 0);
    tail.writeUInt16BE(q.class || 1, 2);
    return Buffer.concat([name, tail]);
  });
  return Buffer.concat([header, ...qbufs, ...answers.map(encodeAnswer)]);
}

export function ipv4Rdata(ip: string): Buffer | null {
  const parts = ip.split('.').map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return Buffer.from(parts);
}

export function txtRdata(value: string): Buffer {
  const bytes = Buffer.from(value, 'utf8').subarray(0, 255);
  return Buffer.concat([Buffer.from([bytes.length]), bytes]);
}

export function mxRdata(priority: number, exchange: string): Buffer {
  const pref = Buffer.alloc(2);
  pref.writeUInt16BE(priority || 10, 0);
  return Buffer.concat([pref, encodeName(exchange)]);
}
