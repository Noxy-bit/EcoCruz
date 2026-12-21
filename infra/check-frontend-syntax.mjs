import { readdirSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';

const frontend = new URL('../frontend/', import.meta.url);
let checked = 0;
for (const file of readdirSync(frontend, { recursive: true })) {
  const url = new URL(file, frontend);
  if (file.endsWith('.js')) {
    execFileSync(process.execPath, ['--check', fileURLToPath(url)], { stdio: 'inherit' });
    checked++;
  } else if (file.endsWith('.html')) {
    for (const match of readFileSync(url, 'utf8').matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
      if (!match[2].trim()) continue;
      const type = /\btype\s*=\s*["']?([^"'\s>]+)/i.exec(match[1])?.[1]?.toLowerCase();
      const filename = `${file}:${match.index}`;
      if (type === 'module') {
        execFileSync(process.execPath, ['--input-type=module', '--check'], { input: match[2], stdio: ['pipe', 'inherit', 'inherit'] });
      } else if (!type || ['text/javascript', 'application/javascript'].includes(type)) {
        new Script(match[2], { filename });
      } else {
        continue;
      }
      checked++;
    }
  }
}
if (!checked) throw new Error('No se encontraron scripts para verificar.');
console.log(`Frontend: ${checked} scripts con sintaxis válida.`);
