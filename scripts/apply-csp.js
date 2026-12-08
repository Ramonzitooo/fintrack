/**
 * Endurece a Content-Security-Policy do build de PRODUÇÃO (dist/index.html).
 *
 * O index.html de desenvolvimento mantém `script-src 'self' 'unsafe-inline'`
 * porque o servidor de dev do Vite injeta scripts inline próprios (preamble
 * do react-refresh) cujo conteúdo muda a cada sessão — não são hasheáveis.
 *
 * Este passo pós-build:
 *   1. Extrai todos os blocos <script> inline (sem src) do dist/index.html;
 *   2. Calcula o hash SHA-256 de cada um (formato 'sha256-<base64>');
 *   3. Troca 'unsafe-inline' de script-src pelos hashes.
 *
 * Nota sobre style-src: 'unsafe-inline' é mantido de forma deliberada.
 * A biblioteca de animação (motion) injeta elementos <style> escopados em
 * runtime (recurso popLayout) e o React usa atributos style="..." — bloquear
 * isso quebraria a UI. O ganho real anti-XSS está em script-src, que fica
 * totalmente travado.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const distIndex = path.resolve('dist', 'index.html');

if (!fs.existsSync(distIndex)) {
  console.error('apply-csp: dist/index.html não encontrado. Rode `vite build` antes.');
  process.exit(1);
}

let html = fs.readFileSync(distIndex, 'utf8');

// 1. Hashes SHA-256 de todos os scripts inline (sem atributo src).
const scriptRegex = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
const hashes = [];
let match;
while ((match = scriptRegex.exec(html)) !== null) {
  // O CSP aplica-se ao texto EXATO entre <script> e </script>, sem trim,
  // após a normalização HTML5 de quebras de linha (\r\n e \r -> \n).
  const normalized = match[1].replace(/\r\n?/g, '\n');
  const hash = crypto.createHash('sha256').update(normalized, 'utf8').digest('base64');
  hashes.push(`'sha256-${hash}'`);
}
if (hashes.length === 0) {
  console.error('apply-csp: nenhum script inline encontrado em dist/index.html.');
  process.exit(1);
}

// 2. Localiza a meta CSP e endurece o script-src.
const cspRegex = /(<meta[^>]+http-equiv="Content-Security-Policy"[^>]+content=")([^"]*)(")/i;
const cspMatch = cspRegex.exec(html);
if (!cspMatch) {
  console.error('apply-csp: meta CSP não encontrada em dist/index.html.');
  process.exit(1);
}
const policy = cspMatch[2];
const softToken = "script-src 'self' 'unsafe-inline'";
if (!policy.includes(softToken)) {
  console.error('apply-csp: política CSP inesperada (script-src sem unsafe-inline?). Revisar manualmente:');
  console.error(policy);
  process.exit(1);
}
const hardenedPolicy = policy.replace(
  softToken,
  `script-src 'self' ${hashes.join(' ')}`
);
html = html.replace(cspMatch[0], `${cspMatch[1]}${hardenedPolicy}${cspMatch[3]}`);

// 3. Grava e reporta.
fs.writeFileSync(distIndex, html);
console.log(`apply-csp: CSP de produção endurecido — script-src agora usa ${hashes.length} hash(es):`);
hashes.forEach((h) => console.log(`  ${h}`));
