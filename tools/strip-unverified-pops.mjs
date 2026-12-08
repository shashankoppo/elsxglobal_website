import fs from 'fs';
import path from 'path';

const roots = ['app', 'components'];
const files = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules') continue;
      walk(full);
    } else if (/\.(ts|tsx)$/.test(entry.name)) files.push(full);
  }
}
for (const root of roots) walk(root);

let changed = 0;
for (const file of files) {
  const text = fs.readFileSync(file, 'utf8');
  if (!text.includes('300+')) continue;
  const next = text
    .replaceAll('300+', 'regional')
    .replaceAll('Sub-5ms cold starts', 'cold starts depend on the host')
    .replaceAll('under 5ms', 'after the server is provisioned')
    .replaceAll('15+ AI models', 'configured models');
  if (next !== text) {
    fs.writeFileSync(file, next);
    changed += 1;
    console.log(file);
  }
}
console.log('updated', changed);
