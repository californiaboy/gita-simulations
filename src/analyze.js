// Gera a descrição do produto a partir do conteúdo do .tar.gz.
// Com ANTHROPIC_API_KEY configurada, usa o modelo para escrever nos 3 idiomas.
// Sem a chave, cai num resumo heurístico feito a partir do README.

import { buildPackageContext, gunzip, parseTar } from './targz.js';
import { parseJSON } from './utils.js';

const SYSTEM = `Você analisa pacotes de software científico e escreve a ficha de catálogo de uma loja.
Responda SOMENTE com um objeto JSON válido, sem markdown, sem crases, sem texto antes ou depois.
Formato exato:
{
  "code": "GS-XXX-01",
  "category": "cfd | fem | thermal | optics | electromagnetics | molecular | math | outro",
  "platform": "ex.: Linux x86_64, Python 3.10+",
  "requirements": ["dependência 1", "dependência 2"],
  "pt": {"name":"", "tagline":"", "summary":"", "description":"", "features":["","",""]},
  "en": {"name":"", "tagline":"", "summary":"", "description":"", "features":["","",""]},
  "zh": {"name":"", "tagline":"", "summary":"", "description":"", "features":["","",""]}
}
Regras: "tagline" tem no máximo 70 caracteres. "summary" tem 2 a 3 frases e explica o que o
programa calcula e para quem serve. "description" tem 1 a 2 parágrafos e cita método numérico,
formatos de entrada/saída e como executar, quando isso aparecer nos arquivos. "features" traz de
3 a 6 itens curtos e concretos. Os três idiomas são português do Brasil, inglês americano e
chinês simplificado — traduza de verdade, não repita o inglês. Nunca invente números de
desempenho, licenças ou funcionalidades que não estejam no pacote.`;

export async function analyzePackage(env, bytes, filename) {
  const files = parseTar(await gunzip(bytes));
  if (!files.length) throw new Error('O pacote foi lido, mas nenhum arquivo foi encontrado dentro do tar.');
  const ctx = buildPackageContext(files);

  let result = null;
  if (env.ANTHROPIC_API_KEY) {
    try { result = await askModel(env, ctx, filename); } catch (e) { console.error('analyze:model', e.message); }
  }
  if (!result) result = heuristic(ctx, filename);

  result.entryFiles = ctx.entryFiles;
  result.fileCount = ctx.fileCount;
  result.uncompressedBytes = ctx.totalBytes;
  result.source = env.ANTHROPIC_API_KEY && result.pt?.summary ? 'modelo' : 'heuristica';
  return result;
}

async function askModel(env, ctx, filename) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: env.ANTHROPIC_MODEL || 'claude-sonnet-5',
      max_tokens: 3000,
      system: SYSTEM,
      messages: [{
        role: 'user',
        content: `Pacote: ${filename}\nArquivos: ${ctx.fileCount}\nExtensões mais comuns: ${ctx.extensions.map(([e, n]) => `${e}(${n})`).join(', ')}\n\n${ctx.text}`,
      }],
    }),
  });
  if (!res.ok) throw new Error(`API ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  const text = (data.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n');
  const clean = text.replace(/```json|```/g, '').trim();
  const parsed = parseJSON(clean, null) || parseJSON(clean.slice(clean.indexOf('{'), clean.lastIndexOf('}') + 1), null);
  if (!parsed?.pt?.name) throw new Error('Resposta do modelo fora do formato esperado.');
  return parsed;
}

function heuristic(ctx, filename) {
  const base = filename.replace(/\.tar\.gz$|\.tgz$/i, '').replace(/[-_]/g, ' ');
  const readme = (ctx.text.match(/===== ARQUIVO: [^\n]*readme[^\n]*=====\n([\s\S]{0,1200})/i) || [])[1] || '';
  const firstLines = readme.split('\n').map((l) => l.replace(/^[#>*\s-]+/, '').trim()).filter(Boolean).slice(0, 4).join(' ');
  const summary = firstLines || `Pacote com ${ctx.fileCount} arquivos. Preencha a descrição no painel.`;
  const feats = ctx.extensions.slice(0, 4).map(([e, n]) => `${n} arquivo(s) .${e}`);
  const block = (name) => ({ name, tagline: '', summary, description: readme.slice(0, 800), features: feats });
  return {
    code: '', category: 'outro', platform: 'Linux x86_64', requirements: [],
    pt: block(base), en: block(base), zh: block(base),
  };
}
