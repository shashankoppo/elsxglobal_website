#!/usr/bin/env node
/**
 * Authoritative DNS for zones stored in Postgres.
 * Answers on DNS_AUTHORITY_PORT (default 5353). CoreDNS can also load zone files.
 */
import dgram from 'dgram';
import pg from 'pg';

const PORT = Number(process.env.DNS_AUTHORITY_PORT || 5353);
const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL || '';

function encodeName(name) {
  const labels = String(name || '').replace(/\.$/, '').split('.').filter(Boolean);
  const parts = [];
  for (const label of labels) {
    const bytes = Buffer.from(label, 'ascii');
    parts.push(Buffer.from([bytes.length]), bytes);
  }
  parts.push(Buffer.from([0]));
  return Buffer.concat(parts);
}

function decodeName(buf, offset) {
  const labels = [];
  let cursor = offset;
  let end = offset;
  let jumped = false;
  while (cursor < buf.length) {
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
      continue;
    }
    labels.push(buf.subarray(cursor + 1, cursor + 1 + len).toString('ascii'));
    cursor += 1 + len;
    if (!jumped) end = cursor;
  }
  return { name: labels.join('.').toLowerCase(), offset: end };
}

function parseQuery(msg) {
  if (msg.length < 12) return null;
  const id = msg.readUInt16BE(0);
  const qd = msg.readUInt16BE(4);
  let offset = 12;
  const questions = [];
  for (let i = 0; i < qd; i += 1) {
    const decoded = decodeName(msg, offset);
    offset = decoded.offset + 4;
    questions.push({ name: decoded.name, type: msg.readUInt16BE(decoded.offset) });
  }
  return { id, questions };
}

function typeCode(type) {
  return { A: 1, NS: 2, CNAME: 5, PTR: 12, MX: 15, TXT: 16, AAAA: 28 }[String(type).toUpperCase()] || 0;
}

function rdata(record) {
  const type = String(record.type).toUpperCase();
  if (type === 'A') {
    const parts = String(record.content).split('.').map(Number);
    if (parts.length !== 4) return null;
    return Buffer.from(parts);
  }
  if (type === 'TXT') {
    const bytes = Buffer.from(String(record.content), 'utf8').subarray(0, 255);
    return Buffer.concat([Buffer.from([bytes.length]), bytes]);
  }
  if (type === 'MX') {
    const pref = Buffer.alloc(2);
    pref.writeUInt16BE(Number(record.priority) || 10, 0);
    return Buffer.concat([pref, encodeName(record.content)]);
  }
  if (type === 'CNAME' || type === 'NS' || type === 'PTR') return encodeName(record.content);
  return Buffer.from(String(record.content));
}

function encodeResponse(id, questions, answers) {
  const header = Buffer.alloc(12);
  header.writeUInt16BE(id, 0);
  header.writeUInt16BE(0x8400, 2);
  header.writeUInt16BE(questions.length, 4);
  header.writeUInt16BE(answers.length, 6);
  const qbufs = questions.map((q) => {
    const tail = Buffer.alloc(4);
    tail.writeUInt16BE(q.type, 0);
    tail.writeUInt16BE(1, 2);
    return Buffer.concat([encodeName(q.name), tail]);
  });
  const abufs = answers.map((answer) => {
    const headerTail = Buffer.alloc(10);
    headerTail.writeUInt16BE(answer.type, 0);
    headerTail.writeUInt16BE(1, 2);
    headerTail.writeUInt32BE(answer.ttl, 4);
    headerTail.writeUInt16BE(answer.data.length, 8);
    return Buffer.concat([encodeName(answer.name), headerTail, answer.data]);
  });
  return Buffer.concat([header, ...qbufs, ...abufs]);
}

async function lookup(pool, qname, qtype) {
  const zones = await pool.query('SELECT id, domain FROM public.cloud_dns_zones');
  const zone = zones.rows
    .map((row) => ({ id: row.id, domain: String(row.domain || '').toLowerCase() }))
    .filter((row) => qname === row.domain || qname.endsWith(`.${row.domain}`))
    .sort((a, b) => b.domain.length - a.domain.length)[0];
  if (!zone) return [];
  const records = await pool.query(
    'SELECT type, name, content, ttl, priority FROM public.cloud_dns_records WHERE zone_id = $1',
    [zone.id],
  );
  const wanted = qname === zone.domain ? '@' : qname.slice(0, -(zone.domain.length + 1));
  return records.rows
    .filter((row) => {
      const name = !row.name || row.name === '@' ? '@' : String(row.name).toLowerCase();
      const code = typeCode(row.type);
      return name === wanted && (qtype === 255 || code === qtype);
    })
    .map((row) => {
      const data = rdata(row);
      if (!data) return null;
      return { name: qname, type: typeCode(row.type), ttl: Number(row.ttl) || 300, data };
    })
    .filter(Boolean);
}

if (!connectionString) {
  console.error('DATABASE_URL is required for dns-authority.');
  process.exit(1);
}

const pool = new pg.Pool({ connectionString, max: 4 });
const socket = dgram.createSocket('udp4');
socket.on('message', async (msg, rinfo) => {
  const query = parseQuery(msg);
  if (!query || query.questions.length === 0) return;
  try {
    const answers = [];
    for (const question of query.questions) {
      answers.push(...(await lookup(pool, question.name, question.type)));
    }
    const response = encodeResponse(query.id, query.questions, answers);
    socket.send(response, rinfo.port, rinfo.address);
  } catch (error) {
    console.error('dns-authority query failed', error instanceof Error ? error.message : error);
  }
});
socket.bind(PORT, '0.0.0.0', () => {
  console.log(`dns-authority listening on udp/${PORT}`);
});
