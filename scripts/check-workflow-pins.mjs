import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, '.github/workflows');
const sha = /^[0-9a-f]{40}$/;
const failures = [];

for (const name of readdirSync(dir)) {
  if (!name.endsWith('.yml') && !name.endsWith('.yaml')) continue;
  const lines = readFileSync(join(dir, name), 'utf8').split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? '';
    const loc = `${name}:${i + 1}`;
    if (line.includes('ssh-keyscan')) failures.push(`${loc} uses ssh-keyscan`);
    if (line.includes(`root${'@'}`)) failures.push(`${loc} uses root${'@'}`);
    const uses = line.match(/uses:\s*(\S+)/);
    if (!uses) continue;
    const ref = uses[1] ?? '';
    if (ref.startsWith('./')) continue;
    const pin = ref.slice(ref.lastIndexOf('@') + 1);
    if (!sha.test(pin)) {
      failures.push(`${loc} action is not pinned to a 40-char SHA: ${ref}`);
    }
  }
}

if (failures.length > 0) {
  console.error(failures.join('\n'));
  process.exit(1);
}

console.log('workflow pin check passed');
