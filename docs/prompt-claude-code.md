# PROMPT CLAUDE CODE (VS CODE) — Bot Equi | Lógica Principal e IA
## Clínica Equilibrium | Maceió/AL

---

## CONTEXTO

Você vai implementar o **cérebro do Bot Equi** — a lógica de roteamento inteligente,
integração com IAs, cache semântico e RAG.

**PRÉ-REQUISITO:** O Codex já criou a infraestrutura. Os arquivos abaixo JÁ EXISTEM:
- `backend/src/services/supabase.js` → exporta `supabase`
- `backend/src/services/zapi.js` → exporta `enviarMensagem`, `enviarImagem`
- `backend/src/services/embeddings.js` → exporta `gerarEmbedding(texto)`
- `backend/src/services/groq.js` → exporta `groq` (instância Groq SDK)
- `backend/src/utils/costTracker.js` → exporta `registrarLog(...)`
- `backend/src/utils/textUtils.js` → exporta `normalizarTexto(texto)`
- `backend/src/bot/tier1-ready.js` → exporta `buscarRespostaPronta(textoNorm)`

**Antes de implementar qualquer arquivo, leia os existentes para entender as assinaturas.**

---

## ARQUIVOS QUE VOCÊ DEVE CRIAR

```
backend/src/
├── bot/
│   ├── router.js               ← Core do sistema (crie por último)
│   ├── tier2-opensource.js
│   ├── tier3-premium.js
│   ├── cacheManager.js
│   ├── ragEngine.js
│   └── learningEngine.js
├── prompts/
│   ├── system-full.js
│   ├── system-compact.js
│   └── rag-context.js
└── scripts/
    └── migrate-supabase.sql
```

**NÃO CRIE:** index.js · tier1-ready.js · supabase.js · zapi.js · embeddings.js ·
groq.js · costTracker.js · phoneUtils.js · textUtils.js · seed-*.js · package.json

---

## REGRAS GERAIS

- ES Modules (`import`/`export`, **nunca** `require`)
- Código e comentários em **português brasileiro**
- Sem TypeScript — JavaScript puro
- Conformidade LGPD: **nunca logar número de telefone ou dados do paciente em texto puro**
- Variáveis de ambiente via `process.env.*`

---

## ETAPA 1 — DATABASE: `backend/src/scripts/migrate-supabase.sql`

Execute este SQL no Supabase SQL Editor (Dashboard → SQL Editor).

```sql
-- Extensão de vetores (executar uma vez por projeto)
create extension if not exists vector;

-- Tier 1: respostas prontas por keyword match
create table if not exists respostas_prontas (
  id            uuid primary key default gen_random_uuid(),
  categoria     text not null unique,
  palavras_chave text[] not null,
  resposta_template text not null,
  ativo         boolean default true,
  uso_count     integer default 0,
  created_at    timestamptz default now()
);

-- Tier 2: cache semântico com embeddings
create table if not exists cache_semantico (
  id              uuid primary key default gen_random_uuid(),
  pergunta_hash   text unique not null,
  pergunta_texto  text not null,
  resposta        text not null,
  embedding       vector(1536),
  hits            integer default 0,
  expires_at      timestamptz not null,
  created_at      timestamptz default now()
);
create index if not exists idx_cache_embedding
  on cache_semantico using ivfflat (embedding vector_cosine_ops) with (lists = 50);

-- RAG: base de conhecimento da clínica
create table if not exists base_conhecimento (
  id               uuid primary key default gen_random_uuid(),
  categoria        text not null,
  titulo           text not null unique,
  conteudo         text not null,
  embedding        vector(1536),
  tokens_estimados integer,
  updated_at       timestamptz default now()
);
create index if not exists idx_conhecimento_embedding
  on base_conhecimento using ivfflat (embedding vector_cosine_ops) with (lists = 100);

-- Regras aprendidas dinamicamente
create table if not exists regras_aprendidas (
  id              uuid primary key default gen_random_uuid(),
  regra           text not null,
  fonte           text not null,
  telefone_origem text,
  ativo           boolean default true,
  created_at      timestamptz default now()
);

-- Lista de espera inteligente
create table if not exists lista_espera (
  id                   uuid primary key default gen_random_uuid(),
  paciente             text not null,
  telefone             text not null,
  profissional_desejado text,
  turno                text check (turno in ('manha','tarde','noite','qualquer')),
  modalidade           text check (modalidade in ('presencial','online','qualquer')),
  tipo_pagamento       text check (tipo_pagamento in ('convenio','particular')),
  convenio             text,
  prioridade           integer default 0,
  status               text default 'ativo' check (status in ('ativo','encaixado','desistiu')),
  data_registro        timestamptz default now()
);

-- Encaixes realizados (auditoria)
create table if not exists encaixes_realizados (
  id                       uuid primary key default gen_random_uuid(),
  paciente_encaixado       text not null,
  telefone_paciente        text not null,
  profissional             text not null,
  horario                  timestamptz not null,
  paciente_que_desmarcou   text,
  tempo_resposta_minutos   integer,
  created_at               timestamptz default now()
);

-- Log de custo e roteamento por mensagem
create table if not exists logs_roteamento (
  id              uuid primary key default gen_random_uuid(),
  telefone_hash   text not null,
  mensagem_resumo text,
  tier            integer not null check (tier in (1, 2, 3)),
  modelo          text,
  tokens_entrada  integer default 0,
  tokens_saida    integer default 0,
  custo_usd       decimal(10,6) default 0,
  cache_hit       boolean default false,
  latencia_ms     integer,
  created_at      timestamptz default now()
);

-- Perfis dos psicólogos
create table if not exists perfis_psicologos (
  id               uuid primary key default gen_random_uuid(),
  nome             text not null,
  crp              text,
  abordagem        text,
  especialidades   text[],
  faixa_etaria_min integer,
  faixa_etaria_max integer,
  modalidades      text[] default array['presencial'],
  mini_bio         text,
  aceita_convenio  boolean default true,
  ativo            boolean default true,
  embedding        vector(1536),
  updated_at       timestamptz default now()
);

-- RPC: busca no cache semântico por similaridade cosine
create or replace function buscar_cache_semantico(
  query_embedding vector(1536),
  similaridade_minima float default 0.92,
  limite int default 1
)
returns table (id uuid, resposta text, expires_at timestamptz, similaridade float)
language sql stable as $$
  select
    id,
    resposta,
    expires_at,
    1 - (embedding <=> query_embedding) as similaridade
  from cache_semantico
  where 1 - (embedding <=> query_embedding) >= similaridade_minima
    and expires_at > now()
  order by embedding <=> query_embedding
  limit limite;
$$;

-- RPC: busca RAG por similaridade cosine
create or replace function buscar_rag(
  query_embedding vector(1536),
  limite int default 3
)
returns table (id uuid, titulo text, conteudo text, similaridade float)
language sql stable as $$
  select
    id,
    titulo,
    conteudo,
    1 - (embedding <=> query_embedding) as similaridade
  from base_conhecimento
  order by embedding <=> query_embedding
  limit limite;
$$;
```

---

## ETAPA 2 — PROMPTS

### `backend/src/prompts/system-compact.js`

Prompt comprimido para Tier 2 (~150 tokens base + contexto RAG injetado).
Exportar `buildSystemCompact(contextoRAG = '')`.

```javascript
export function buildSystemCompact(contextoRAG = '') {
  const base = `Você é Equi, assistente da Clínica Equilibrium (Maceió/AL).
Tom: acolhedor, empático, informal-profissional. Emojis com moderação: ☺️ 💚 ✅ ⚠️
NUNCA: diagnosticar, inventar horários, confirmar agendamento sem autorização do Grupo Adm2.
Endereço: Rua Hamilton de Barros Soutinho 1411, Jatiúca. Horário: Seg-Sex 8h-20h | Sáb 8h-14h.
PIX: CNPJ 43.497.896/0001-79 (Thaissa de Araújo).`;

  if (!contextoRAG) return base;

  return `${base}\n\n--- CONTEXTO RELEVANTE ---\n${contextoRAG}`;
}
```

### `backend/src/prompts/rag-context.js`

Template que formata chunks do RAG para injeção no prompt.
Exportar `formatarContextoRAG(chunks)` onde `chunks` é array de `{ titulo, conteudo }`.

```javascript
export function formatarContextoRAG(chunks) {
  if (!chunks || chunks.length === 0) return '';

  return chunks
    .map(c => `[${c.titulo}]\n${c.conteudo}`)
    .join('\n\n---\n\n');
}
```

### `backend/src/prompts/system-full.js`

Prompt completo para Tier 3 com regras aprendidas dinâmicas.
Exportar `buildSystemFull(regrasAprendidas = [])`.

Instrução: **Leia o arquivo `docs/EQUI_PROMPT_UNIFICADO.txt`** e use seu conteúdo
como a constante `PROMPT_BASE`. Não copie manualmente — leia o arquivo em runtime
com `fs.readFileSync` ou importe-o.

```javascript
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROMPT_BASE = readFileSync(
  join(__dirname, '../../../docs/EQUI_PROMPT_UNIFICADO.txt'),
  'utf8'
);

export function buildSystemFull(regrasAprendidas = []) {
  if (regrasAprendidas.length === 0) return PROMPT_BASE;

  const regrasTexto = regrasAprendidas
    .map(r => `• ${r}`)
    .join('\n');

  return `${PROMPT_BASE}\n\n--- REGRAS APRENDIDAS RECENTES ---\n${regrasTexto}`;
}
```

---

## ETAPA 3 — CACHE SEMÂNTICO

### `backend/src/bot/cacheManager.js`

Exportar:
- `buscarCacheSemantico(pergunta)` → `{ resposta, expires_at } | null`
- `salvarCache(pergunta, resposta)` → void

Regras:
- Usar `gerarEmbedding` de `../services/embeddings.js`
- Usar `supabase` de `../services/supabase.js`
- Buscar via RPC `buscar_cache_semantico` com similaridade mínima `0.92`
- Hash da pergunta: SHA-256 via `crypto` nativo
- TTL: `process.env.CACHE_TTL_DIAS` (default `7`) dias a partir de agora
- Incrementar `hits` no registro encontrado (fire and forget)

```javascript
import { gerarEmbedding } from '../services/embeddings.js';
import { supabase } from '../services/supabase.js';
import { createHash } from 'crypto';

const TTL_DIAS = parseInt(process.env.CACHE_TTL_DIAS ?? '7');
const SIMILARIDADE = 0.92;

export async function buscarCacheSemantico(pergunta) {
  const embedding = await gerarEmbedding(pergunta);

  const { data } = await supabase.rpc('buscar_cache_semantico', {
    query_embedding: embedding,
    similaridade_minima: SIMILARIDADE,
    limite: 1,
  });

  if (!data || data.length === 0) return null;

  const hit = data[0];

  // Incrementar hits (fire and forget)
  supabase.from('cache_semantico')
    .update({ hits: supabase.sql`hits + 1` })
    .eq('id', hit.id)
    .then(() => {});

  return hit;
}

export async function salvarCache(pergunta, resposta) {
  const embedding = await gerarEmbedding(pergunta);
  const hash = createHash('sha256').update(pergunta.toLowerCase().trim()).digest('hex');

  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + TTL_DIAS);

  await supabase.from('cache_semantico').upsert({
    pergunta_hash: hash,
    pergunta_texto: pergunta,
    resposta,
    embedding,
    expires_at: expiresAt.toISOString(),
  }, { onConflict: 'pergunta_hash' });
}
```

---

## ETAPA 4 — RAG ENGINE

### `backend/src/bot/ragEngine.js`

Exportar `buscarContextoRAG(pergunta, topN = 3)` → `string` (contexto formatado).

```javascript
import { gerarEmbedding } from '../services/embeddings.js';
import { supabase } from '../services/supabase.js';
import { formatarContextoRAG } from '../prompts/rag-context.js';

export async function buscarContextoRAG(pergunta, topN = 3) {
  const embedding = await gerarEmbedding(pergunta);

  const { data } = await supabase.rpc('buscar_rag', {
    query_embedding: embedding,
    limite: topN,
  });

  return formatarContextoRAG(data ?? []);
}
```

---

## ETAPA 5 — LEARNING ENGINE

### `backend/src/bot/learningEngine.js`

Exportar:
- `processarAprendizado({ mensagem, telefoneRemetente })` → `string | null`
- `buscarRegrasAtivas()` → `string[]`

Regras de detecção de instrução no Grupo Adm2:
- A mensagem começa com `"equi,"` (case-insensitive) OU
- A mensagem começa com `"regra:"` OU `"instrução:"`
- E o texto extraído tem mais de 10 caracteres

Ao detectar instrução:
1. Salvar em `regras_aprendidas` com `fonte: 'grupo_adm2'`
2. Enviar confirmação ao Grupo Adm2 via `enviarMensagem`
3. Retornar `null` (não responder como paciente)

`buscarRegrasAtivas`: buscar últimas 20 regras com `ativo: true`, retornar array de strings.

```javascript
import { supabase } from '../services/supabase.js';
import { enviarMensagem } from '../services/zapi.js';

export async function processarAprendizado({ mensagem, telefoneRemetente }) {
  const lower = mensagem.toLowerCase();
  const ehInstrucao =
    lower.startsWith('equi,') ||
    lower.startsWith('regra:') ||
    lower.startsWith('instrucao:') ||
    lower.startsWith('instrução:');

  if (!ehInstrucao) return null;

  const regra = mensagem
    .replace(/^(equi,?|regra:|instrução:|instrucao:)\s*/i, '')
    .trim();

  if (regra.length < 10) return null;

  await supabase.from('regras_aprendidas').insert({
    regra,
    fonte: 'grupo_adm2',
    telefone_origem: telefoneRemetente,
    ativo: true,
  });

  await enviarMensagem(
    process.env.GRUPO_ADM2_ID,
    `✅ Entendido! Regra registrada: "${regra}". Aplico a partir de agora. Equi 🤖`
  );

  return null;
}

export async function buscarRegrasAtivas() {
  const { data } = await supabase
    .from('regras_aprendidas')
    .select('regra')
    .eq('ativo', true)
    .order('created_at', { ascending: false })
    .limit(20);

  return data?.map(r => r.regra) ?? [];
}
```

---

## ETAPA 6 — TIER 2: OPEN SOURCE

### `backend/src/bot/tier2-opensource.js`

Exportar `processarTier2({ telefone, mensagem, textoNorm })`.

Retorna:
```javascript
{
  resposta: string,
  confianca: number,   // 0.0 a 1.0
  cacheHit: boolean,
  tokens: { tokensEntrada, tokensSaida, custoUsd }
}
```

Fluxo interno:
1. `buscarCacheSemantico(mensagem)` → se hit, retornar com `confianca: 1.0, cacheHit: true, tokens zerados`
2. `buscarContextoRAG(mensagem, 3)` → contexto
3. `buildSystemCompact(contexto)` → system prompt
4. Chamar Groq com modelo `llama-3.1-70b-versatile`, max_tokens 400, temperature 0.3
5. Estimar confiança da resposta
6. Se confiança >= 0.7 → `salvarCache(mensagem, resposta)`
7. Retornar resultado

Estimativa de confiança (função interna):
- Resposta vazia ou < 20 chars → `0.3`
- Contém palavras de incerteza ("não sei", "não tenho certeza", "talvez") → `0.5`
- Resposta < 50 chars com pergunta > 80 chars → `0.55`
- Caso padrão → `0.85`

Custo Groq (Llama 3.1 70B): entrada `$0.00000059/token`, saída `$0.00000079/token`

```javascript
import { buscarCacheSemantico, salvarCache } from './cacheManager.js';
import { buscarContextoRAG } from './ragEngine.js';
import { buildSystemCompact } from '../prompts/system-compact.js';
import { groq } from '../services/groq.js';

const PALAVRAS_INCERTEZA = ['não sei', 'nao sei', 'não tenho certeza', 'talvez', 'pode ser que', 'não encontrei'];

export async function processarTier2({ telefone, mensagem, textoNorm }) {
  // 1. Cache semântico
  const cacheHit = await buscarCacheSemantico(mensagem);
  if (cacheHit) {
    return {
      resposta: cacheHit.resposta,
      confianca: 1.0,
      cacheHit: true,
      tokens: { tokensEntrada: 0, tokensSaida: 0, custoUsd: 0 },
    };
  }

  // 2. RAG + prompt
  const contexto = await buscarContextoRAG(mensagem, 3);
  const systemPrompt = buildSystemCompact(contexto);

  // 3. Groq
  const completion = await groq.chat.completions.create({
    model: 'llama-3.1-70b-versatile',
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: mensagem },
    ],
    max_tokens: 400,
    temperature: 0.3,
  });

  const resposta = completion.choices[0]?.message?.content ?? '';
  const usage = completion.usage ?? {};

  // 4. Estimar confiança
  const confianca = estimarConfianca(resposta, textoNorm);

  // 5. Salvar cache se confiança boa
  if (confianca >= 0.7) {
    salvarCache(mensagem, resposta).catch(() => {});
  }

  return {
    resposta,
    confianca,
    cacheHit: false,
    tokens: {
      tokensEntrada: usage.prompt_tokens ?? 0,
      tokensSaida: usage.completion_tokens ?? 0,
      custoUsd: (usage.prompt_tokens ?? 0) * 0.00000059 + (usage.completion_tokens ?? 0) * 0.00000079,
    },
  };
}

function estimarConfianca(resposta, pergunta) {
  if (!resposta || resposta.length < 20) return 0.3;
  const temIncerteza = PALAVRAS_INCERTEZA.some(p => resposta.toLowerCase().includes(p));
  if (temIncerteza) return 0.5;
  if (resposta.length < 50 && pergunta.length > 80) return 0.55;
  return 0.85;
}
```

---

## ETAPA 7 — TIER 3: IA PREMIUM

### `backend/src/bot/tier3-premium.js`

Exportar `processarTier3({ telefone, mensagem, forcarCrise = false })`.

Retorna `{ resposta: string, tokens: { tokensEntrada, tokensSaida, custoUsd } }`.

Fluxo:
1. `buscarRegrasAtivas()` → regras dinâmicas
2. `buildSystemFull(regras)` → system prompt completo
3. Se `forcarCrise: true` → chamar `notificarCrise(telefone, mensagem)` em paralelo (sem await)
4. Chamar Claude Haiku `claude-haiku-4-5-20251001`, max_tokens 600
5. Retornar resposta + tokens

Custo Claude Haiku 4.5: entrada `$0.0000008/token`, saída `$0.000004/token`

Função `notificarCrise(telefone, mensagem)` (não exportar):
- Montar alerta com emojis ⚠️ e enviar ao `GRUPO_ADM2_ID`
- Capturar erros sem lançar (silencioso — não interromper o atendimento)
- NUNCA incluir o número de telefone real na mensagem — usar apenas "paciente"

```javascript
import Anthropic from '@anthropic-ai/sdk';
import { buildSystemFull } from '../prompts/system-full.js';
import { buscarRegrasAtivas } from './learningEngine.js';
import { enviarMensagem } from '../services/zapi.js';

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

export async function processarTier3({ telefone, mensagem, forcarCrise = false }) {
  const regras = await buscarRegrasAtivas();
  const systemPrompt = buildSystemFull(regras);

  if (forcarCrise) {
    notificarCrise(mensagem).catch(() => {});
  }

  const response = await anthropic.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 600,
    system: systemPrompt,
    messages: [{ role: 'user', content: mensagem }],
  });

  const resposta = response.content[0]?.text ?? '';
  const usage = response.usage ?? {};

  return {
    resposta,
    tokens: {
      tokensEntrada: usage.input_tokens ?? 0,
      tokensSaida: usage.output_tokens ?? 0,
      custoUsd: (usage.input_tokens ?? 0) * 0.0000008 + (usage.output_tokens ?? 0) * 0.000004,
    },
  };
}

async function notificarCrise(mensagem) {
  const alerta = [
    '⚠️ *CRISE EMOCIONAL — ATENÇÃO IMEDIATA*',
    `Mensagem recebida: "${mensagem.slice(0, 100)}"`,
    'Intervenção humana necessária. Equi 🤖',
  ].join('\n');

  await enviarMensagem(process.env.GRUPO_ADM2_ID, alerta);
}
```

---

## ETAPA 8 — ROUTER (criar por último)

### `backend/src/bot/router.js`

Este é o arquivo central. Crie-o **depois** de todos os outros terem sido criados.

Exportar `processarMensagem({ telefone, mensagem, isGrupo, nomeGrupo, messageId })`.

Lógica de roteamento (ordem estrita):

```
1. isGrupo && telefone === GRUPO_ADM2_ID  → processarAprendizado()
2. isGrupo (outro grupo)                  → return null (ignorar)
3. PHONES_AUTORIDADE.includes(telefone)   → Tier 3 direto
4. GATILHOS_CRISE no texto                → Tier 3 com forcarCrise=true
5. buscarRespostaPronta(textoNorm)        → Tier 1 (retornar se encontrou)
6. processarTier2(...)                    → se confiança >= CONFIANCA_MINIMA → Tier 2
7. processarTier3(...)                    → fallback premium
```

Registrar log em todos os caminhos com `registrarLog`.

Gatilhos de crise (lista completa):
```javascript
const GATILHOS_CRISE = [
  'suicidio', 'suicídio', 'me matar', 'quero morrer', 'nao quero viver',
  'não quero viver', 'automutilacao', 'automutilação', 'me machucar',
  'risco de vida', 'surto', 'emergencia', 'emergência', 'socorro',
  'ameaca', 'ameaça', 'violencia', 'violência', 'abuso', 'me bater',
];
```

```javascript
import { buscarRespostaPronta } from './tier1-ready.js';
import { processarTier2 } from './tier2-opensource.js';
import { processarTier3 } from './tier3-premium.js';
import { processarAprendizado } from './learningEngine.js';
import { registrarLog } from '../utils/costTracker.js';
import { normalizarTexto } from '../utils/textUtils.js';

const PHONES_AUTORIDADE = [
  process.env.PHONE_DR_THIAGO,
  process.env.PHONE_THAISSA,
].filter(Boolean);

const GRUPO_ADM2 = process.env.GRUPO_ADM2_ID;
const CONFIANCA_MINIMA = parseFloat(process.env.CONFIANCA_MINIMA_TIER2 ?? '0.70');

const GATILHOS_CRISE = [
  'suicidio', 'suicídio', 'me matar', 'quero morrer', 'nao quero viver',
  'não quero viver', 'automutilacao', 'automutilação', 'me machucar',
  'risco de vida', 'surto', 'emergencia', 'emergência', 'socorro',
  'ameaca', 'ameaça', 'violencia', 'violência', 'abuso', 'me bater',
];

export async function processarMensagem({ telefone, mensagem, isGrupo, nomeGrupo }) {
  const inicio = Date.now();
  const textoNorm = normalizarTexto(mensagem);

  // Grupo Adm2 → verificar aprendizado
  if (isGrupo && telefone === GRUPO_ADM2) {
    return processarAprendizado({ mensagem, telefoneRemetente: telefone });
  }

  // Outros grupos → ignorar
  if (isGrupo) return null;

  // Autoridade ou crise → Tier 3
  const ehAutoridade = PHONES_AUTORIDADE.includes(telefone);
  const temCrise = GATILHOS_CRISE.some(g => textoNorm.includes(g));

  if (ehAutoridade || temCrise) {
    const { resposta, tokens } = await processarTier3({ telefone, mensagem, forcarCrise: temCrise });
    await registrarLog({ telefone, mensagem, tier: 3, ...tokens, latencia: Date.now() - inicio });
    return resposta;
  }

  // Tier 1: keyword match
  const respostaPronta = await buscarRespostaPronta(textoNorm);
  if (respostaPronta) {
    await registrarLog({ telefone, mensagem, tier: 1, latencia: Date.now() - inicio });
    return respostaPronta;
  }

  // Tier 2: Groq + RAG
  const { resposta: r2, confianca, tokens: t2, cacheHit } = await processarTier2({ telefone, mensagem, textoNorm });
  if (confianca >= CONFIANCA_MINIMA) {
    await registrarLog({ telefone, mensagem, tier: 2, ...t2, cacheHit, latencia: Date.now() - inicio });
    return r2;
  }

  // Tier 3: fallback premium
  const { resposta: r3, tokens: t3 } = await processarTier3({ telefone, mensagem });
  await registrarLog({ telefone, mensagem, tier: 3, ...t3, latencia: Date.now() - inicio });
  return r3;
}
```

---

## CHECKLIST FINAL (Claude Code)

Confirme que todos os arquivos foram criados **na ordem correta**:

- [ ] `backend/src/scripts/migrate-supabase.sql`
- [ ] `backend/src/prompts/rag-context.js`
- [ ] `backend/src/prompts/system-compact.js`
- [ ] `backend/src/prompts/system-full.js` ← lê `docs/EQUI_PROMPT_UNIFICADO.txt`
- [ ] `backend/src/bot/cacheManager.js`
- [ ] `backend/src/bot/ragEngine.js`
- [ ] `backend/src/bot/learningEngine.js`
- [ ] `backend/src/bot/tier2-opensource.js`
- [ ] `backend/src/bot/tier3-premium.js`
- [ ] `backend/src/bot/router.js` ← **criar por último**

**Não crie nenhum arquivo fora desta lista. O trabalho do Claude Code termina aqui.**

---

## VERIFICAÇÃO FINAL

Após criar todos os arquivos, execute mentalmente o fluxo:

1. Mensagem "oi" → `normalizarTexto` → `buscarRespostaPronta` → encontra `SAUDACAO` → Tier 1 ✅
2. Mensagem "quanto custa uma sessão?" → Tier 1 não encontra → `processarTier2` → RAG busca chunk `valores` → Groq responde com contexto → confiança 0.85 → salva cache → Tier 2 ✅
3. Mensagem "estou me sentindo muito mal e quero sumir" → `textoNorm` não tem gatilho exato mas → Tier 2 com baixa confiança → Tier 3 → Claude Haiku responde com empatia → alerta Grupo Adm2 ✅ (ajuste: "sumir" não está nos gatilhos — Claude Code pode optar por adicionar)
4. Mensagem "Equi, a partir de hoje não aceitar agendamento sábado à tarde" (Grupo Adm2) → `processarAprendizado` → salva regra → confirma no grupo ✅
