#!/usr/bin/env node
/**
 * Verificação pós-build: os hashes 'sha256-...' declarados na meta CSP de um
 * documento HTML correspondem exatamente ao conteúdo de cada <script> inline?
 *
 * Uso: node scripts/verify-csp.mjs <arquivo.html>
 */
import crypto from 'node:crypto';
import fs from 'node:fs';

const file = process.argv[2];
if (!file) {
  console.error('uso: node verify-csp.mjs <arquivo.html>');
  process.exit(1);
}

const html = fs.readFileSync(file, 'utf8');
const cspMatch = /<meta[^>]+http-equiv="Content-Security-Policy"[^>]+content="([^"]*)"/i.exec(html);
if (!cspMatch) {
  console.error(`FALHA: meta CSP não encontrada em ${file}`);
  process.exit(1);
}
const policy = cspMatch[1];
const declared = new Set(
  (policy.match(/'sha256-[A-Za-z0-9+/=]+'/g) || []).map((h) => h.slice(1, -1))
);
console.log(`Arquivo: ${file}`);
console.log(`script-src declarado: ${policy.split(';').find((d) => d.includes('script-src')).trim()}`);

const scriptRegex = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
let ok = true;
let match;
let idx = 0;
while ((match = scriptRegex.exec(html)) !== null) {
  idx += 1;
  // Conforme HTML5 preprocessing spec, navegadores normalizam CRLF/CR para LF
  // antes de calcular hashes CSP de scripts inline.
  const content = match[1].replace(/\r\n?/g, '\n');
  const hash = `sha256-${crypto.createHash('sha256').update(content, 'utf8').digest('base64')}`;
  const inPolicy = declared.has(hash);
  const preview = content.replace(/\s+/g, ' ').slice(0, 60);
  console.log(`  script #${idx}: ${hash} -> ${inPolicy ? 'OK (coberto pela política)' : 'NAO COBERTO!'}`);
  console.log(`    conteúdo: ${preview}...`);
  if (!inPolicy) ok = false;
}

if (declared.size > idx) {
  console.warn(`  aviso: ${declared.size - idx} hash(s) declarado(s) sem script correspondente (inofensivo).`);
}
if (!policy.includes("'unsafe-inline'") || !policy.includes('script-src')) {
  console.log('script-src sem unsafe-inline: OK');
} else if (/script-src[^;]*'unsafe-inline'/.test(policy)) {
  console.error('FALHA: script-src ainda contém unsafe-inline.');
  ok = false;
}

if (!ok) process.exit(1);
console.log('RESULTADO: CSP consistente com os scripts inline do documento.\n');
