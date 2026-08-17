// Leitura de pacotes .tar.gz direto no Worker, sem dependências externas.
// gzip -> DecompressionStream (nativo). tar -> parser de blocos de 512 bytes.

export async function gunzip(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

const dec = new TextDecoder('utf-8', { fatal: false });
const cstr = (u8) => dec.decode(u8).replace(/\0.*$/s, '').trim();

export function parseTar(buf) {
  const files = [];
  let offset = 0;
  let longName = null;

  while (offset + 512 <= buf.length) {
    const header = buf.subarray(offset, offset + 512);
    if (header.every((b) => b === 0)) break;

    const name = cstr(header.subarray(0, 100));
    const size = parseInt(cstr(header.subarray(124, 136)) || '0', 8) || 0;
    const type = String.fromCharCode(header[156]) || '0';
    const prefix = cstr(header.subarray(345, 500));
    offset += 512;
    const data = buf.subarray(offset, offset + size);
    offset += Math.ceil(size / 512) * 512;

    if (type === 'L') { longName = cstr(data); continue; }   // nome longo GNU
    if (type === 'K' || type === 'x' || type === 'g') { longName = null; continue; }

    const full = longName || (prefix ? `${prefix}/${name}` : name);
    longName = null;
    if (!full || full.endsWith('/')) continue;
    if (type === '0' || type === '\0' || type === '') files.push({ name: full, size, data });
  }
  return files;
}

const TEXT_EXT = /\.(md|txt|rst|adoc|py|c|h|cpp|hpp|cc|f|f90|for|jl|m|r|go|rs|js|ts|java|sh|bash|yaml|yml|toml|ini|cfg|json|cmake|mk|tex|in)$/i;
const PRIORITY = [
  /^(\.\/)?[^/]*readme[^/]*$/i, /^(\.\/)?[^/]*[/]?readme[^/]*$/i,
  /(manual|guide|guia|doc|docs|about|description|install|usage|tutorial)/i,
  /(setup\.py|pyproject\.toml|package\.json|cmakelists\.txt|makefile|requirements\.txt|environment\.yml|configure\.ac)$/i,
  /(license|licen[çc]a|copying)/i,
  /(main|app|run|solver|sim|core|__init__)\.(py|c|cpp|f90|jl|m|js|go|rs)$/i,
];

const isBinary = (u8) => {
  const n = Math.min(u8.length, 2048);
  let zeros = 0;
  for (let i = 0; i < n; i++) if (u8[i] === 0) zeros++;
  return zeros / Math.max(n, 1) > 0.01;
};

/**
 * Monta um retrato do pacote: árvore de arquivos + trechos dos documentos
 * mais informativos, com tamanho limitado para caber no contexto do modelo.
 */
export function buildPackageContext(files, maxChars = 45000) {
  const tree = files
    .slice(0, 400)
    .map((f) => `${f.name} (${f.size} B)`)
    .join('\n');

  const scored = files
    .filter((f) => f.size > 0 && f.size < 400_000 && (TEXT_EXT.test(f.name) || /readme|license|install|changelog/i.test(f.name)))
    .map((f) => {
      let score = 0;
      PRIORITY.forEach((re, i) => { if (re.test(f.name)) score += (PRIORITY.length - i) * 10; });
      score -= f.name.split('/').length; // arquivos na raiz valem mais
      return { ...f, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 25);

  let excerpt = '';
  for (const f of scored) {
    if (excerpt.length > maxChars) break;
    if (isBinary(f.data)) continue;
    const text = dec.decode(f.data).slice(0, 8000);
    if (!text.trim()) continue;
    excerpt += `\n\n===== ARQUIVO: ${f.name} =====\n${text}`;
  }

  const langs = {};
  for (const f of files) {
    const ext = (f.name.match(/\.([a-z0-9]+)$/i) || [])[1];
    if (ext) langs[ext.toLowerCase()] = (langs[ext.toLowerCase()] || 0) + 1;
  }

  return {
    fileCount: files.length,
    totalBytes: files.reduce((s, f) => s + f.size, 0),
    extensions: Object.entries(langs).sort((a, b) => b[1] - a[1]).slice(0, 12),
    entryFiles: scored.slice(0, 8).map((f) => f.name),
    text: `ÁRVORE DE ARQUIVOS (parcial):\n${tree}\n\nCONTEÚDO DOS ARQUIVOS PRINCIPAIS:${excerpt}`.slice(0, maxChars),
  };
}
