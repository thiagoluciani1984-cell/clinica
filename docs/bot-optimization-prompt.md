# PROMPT DE IMPLEMENTAÇÃO — BOT EQUI COM OTIMIZAÇÃO DE CUSTOS
## Clínica Equilibrium | Sistema Equisystem

---

## CONTEXTO

Implemente o backend do **Bot Equi** — assistente WhatsApp da Clínica Equilibrium — com
arquitetura de **3 camadas de custo** que reduz gastos com IA em 70–95%.

O system prompt completo do bot está em `docs/EQUI_PROMPT_UNIFICADO.txt`.
O bot usa **Z-API** para WhatsApp e **Supabase** como banco de dados.

---

## ARQUITETURA: 3-TIER ROUTING

```
Mensagem recebida (Z-API webhook)
         │
         ▼
┌─────────────────────────────────────────────────────┐
│ TIER 1 — Resposta Pronta           custo: R$ 0,00   │
│ Keyword match no banco             ~40% das msgs     │
│ Retorna template direto                              │
└──────────────────────┬──────────────────────────────┘
                       │ sem match
                       ▼
┌─────────────────────────────────────────────────────┐
│ TIER 2 — Cache + Open Source       custo: ~R$ 0,01  │
│ 1. Busca cache semântico (cosine > 0.92)  ~40% msgs │
│ 2. Miss → Groq Llama3 + RAG comprimido              │
└──────────────────────┬──────────────────────────────┘
                       │ confiança < 0.7 OU trigger crítico
                       ▼
┌─────────────────────────────────────────────────────┐
│ TIER 3 — IA Premium                custo: ~R$ 0,08  │
│ Claude Haiku (padrão) → Sonnet (fallback)  ~20% msgs│
│ Crises, donos da clínica, edge cases                │
└─────────────────────────────────────────────────────┘
```

---

## ETAPA 1 — ESTRUTURA DO BACKEND

Crie a pasta `backend/` na raiz do projeto com a seguinte estrutura:

```
backend/
├── package.json
├── .env.example
├── .gitignore
└── src/
    ├── index.js                    # Servidor Express + webhook Z-API
    ├── bot/
    │   ├── router.js               # Classificador de tier (CORE do sistema)
    │   ├── tier1-ready.js          # Respostas prontas via keyword match
    │   ├── tier2-opensource.js     # Groq/Llama3 + RAG
    │   ├── tier3-premium.js        # Claude Haiku/Sonnet para casos críticos
    │   ├── cacheManager.js         # Cache semântico com pgvector
    │   ├── ragEngine.js            # Busca vetorial + compressão de contexto
    │   └── learningEngine.js       # Aprende regras do Grupo Adm2
    ├── services/
    │   ├── supabase.js             # Cliente Supabase (service role)
    │   ├── zapi.js                 # Enviar/receber mensagens Z-API
    │   ├── embeddings.js           # Gerar embeddings (OpenAI text-embedding-3-small)
    │   └── groq.js                 # Cliente Groq SDK
    ├── prompts/
    │   ├── system-full.js          # Prompt completo (Tier 3) — exporta string
    │   ├── system-compact.js       # Prompt comprimido ~150 tokens (Tier 2)
    │   └── rag-context.js          # Template que injeta contexto RAG no prompt
    ├── scripts/
    │   ├── seed-respostas-prontas.js    # Popula tabela respostas_prontas
    │   ├── seed-base-conhecimento.js    # Gera embeddings da base de conhecimento
    │   └── migrate-supabase.sql         # DDL completo das tabelas do bot
    └── utils/
        ├── costTracker.js          # Registra custo por mensagem em logs_roteamento
        ├── phoneUtils.js           # Normalizar telefones brasileiros
        └── textUtils.js            # Normalizar texto para keyword match
```

---

## ETAPA 2 — BANCO DE DADOS (SUPABASE)

### 2.1 Executar no Supabase SQL Editor: `backend/src/scripts/migrate-supabase.sql`

```sql
-- Habilitar extensão de vetores (executar uma vez)
create extension if not exists vector;

-- Respostas prontas (Tier 1) — keyword match sem IA
create table if not exists respostas_prontas (
  id uuid primary key default gen_random_uuid(),
  categoria text not null,
  palavras_chave text[] not null,
  resposta_template text not null,
  ativo boolean default true,
  uso_count integer default 0,
  created_at timestamptz default now()
);

-- Cache semântico (Tier 2) — embeddings de perguntas já respondidas
create table if not exists cache_semantico (
  id uuid primary key default gen_random_uuid(),
  pergunta_hash text unique not null,
  pergunta_texto text not null,
  resposta text not null,
  embedding vector(1536),
  hits integer default 0,
  expires_at timestamptz not null,
  created_at timestamptz default now()
);
create index if not exists cache_semantico_embedding_idx
  on cache_semantico using ivfflat (embedding vector_cosine_ops) with (lists = 50);

-- Base de conhecimento para RAG
create table if not exists base_conhecimento (
  id uuid primary key default gen_random_uuid(),
  categoria text not null,
  titulo text not null,
  conteudo text not null,
  embedding vector(1536),
  tokens_estimados integer,
  updated_at timestamptz default now()
);
create index if not exists base_conhecimento_embedding_idx
  on base_conhecimento using ivfflat (embedding vector_cosine_ops) with (lists = 100);

-- Regras aprendidas dinamicamente pelo bot
create table if not exists regras_aprendidas (
  id uuid primary key default gen_random_uuid(),
  regra text not null,
  fonte text not null,
  telefone_origem text,
  ativo boolean default true,
  created_at timestamptz default now()
);

-- Lista de espera inteligente
create table if not exists lista_espera (
  id uuid primary key default gen_random_uuid(),
  paciente text not null,
  telefone text not null,
  profissional_desejado text,
  turno text check (turno in ('manhã','tarde','noite','qualquer')),
  modalidade text check (modalidade in ('presencial','online','qualquer')),
  tipo_pagamento text check (tipo_pagamento in ('convenio','particular')),
  convenio text,
  prioridade integer default 0,
  status text default 'ativo' check (status in ('ativo','encaixado','desistiu')),
  data_registro timestamptz default now()
);

-- Encaixes realizados (auditoria)
create table if not exists encaixes_realizados (
  id uuid primary key default gen_random_uuid(),
  paciente_encaixado text not null,
  telefone_paciente text not null,
  profissional text not null,
  horario timestamptz not null,
  paciente_que_desmarcou text,
  tempo_resposta_minutos integer,
  created_at timestamptz default now()
);

-- Log de roteamento e custo por mensagem
create table if not exists logs_roteamento (
  id uuid primary key default gen_random_uuid(),
  telefone_hash text not null,
  mensagem_resumo text,
  tier integer not null check (tier in (1, 2, 3)),
  modelo text,
  tokens_entrada integer default 0,
  tokens_saida integer default 0,
  custo_usd decimal(10,6) default 0,
  cache_hit boolean default false,
  latencia_ms integer,
  created_at timestamptz default now()
);

-- Perfis dos psicólogos (alimentado via Grupo Adm2)
create table if not exists perfis_psicologos (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  crp text,
  abordagem text,
  especialidades text[],
  faixa_etaria_min integer,
  faixa_etaria_max integer,
  modalidades text[] default array['presencial'],
  mini_bio text,
  aceita_convenio boolean default true,
  ativo boolean default true,
  embedding vector(1536),
  updated_at timestamptz default now()
);
```

---

## ETAPA 3 — ARQUIVOS PRINCIPAIS

### 3.1 `backend/package.json`

```json
{
  "name": "equi-bot",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "start": "node src/index.js",
    "dev": "node --watch src/index.js",
    "seed:respostas": "node src/scripts/seed-respostas-prontas.js",
    "seed:conhecimento": "node src/scripts/seed-base-conhecimento.js"
  },
  "dependencies": {
    "@anthropic-ai/sdk": "^0.54.0",
    "@supabase/supabase-js": "^2.105.3",
    "express": "^4.21.2",
    "groq-sdk": "^0.9.1",
    "openai": "^4.104.0",
    "dotenv": "^16.4.7",
    "crypto": "^1.0.1"
  }
}
```

### 3.2 `backend/.env.example`

```env
# Supabase
SUPABASE_URL=https://amjebsvirxsdiocxqkau.supabase.co
SUPABASE_SERVICE_KEY=

# Z-API
ZAPI_INSTANCE=
ZAPI_TOKEN=
ZAPI_CLIENT_TOKEN=
WEBHOOK_SECRET=

# Grupos WhatsApp (IDs no formato XXXXXXXXXX@g.us)
GRUPO_ADM2_ID=
GRUPO_COMPROVANTES_ID=

# Números de autoridade (sem + sem espaços: 5582...)
PHONE_DR_THIAGO=5582991313721
PHONE_THAISSA=5582930899779

# IA Open Source
GROQ_API_KEY=

# IA Premium
ANTHROPIC_API_KEY=

# Embeddings (OpenAI text-embedding-3-small)
OPENAI_API_KEY=

# Configurações
PORT=3000
NODE_ENV=production
CACHE_TTL_DIAS=7
CONFIANCA_MINIMA_TIER2=0.70
```

### 3.3 `backend/src/index.js`

```javascript
import 'dotenv/config';
import express from 'express';
import { processarMensagem } from './bot/router.js';
import { enviarMensagem } from './services/zapi.js';

const app = express();
app.use(express.json());

// Webhook Z-API — recebe mensagens dos pacientes
app.post('/webhook/receive', async (req, res) => {
  res.sendStatus(200); // Responder Z-API imediatamente

  const { phone, body, fromMe, isGroup, chatName, messageId } = req.body;

  // Ignorar mensagens enviadas pelo próprio bot e notificações de sistema
  if (fromMe || !body || body.trim() === '') return;

  try {
    const resposta = await processarMensagem({
      telefone: phone,
      mensagem: body.trim(),
      isGrupo: isGroup ?? false,
      nomeGrupo: chatName,
      messageId,
    });

    if (resposta) {
      await enviarMensagem(phone, resposta);
    }
  } catch (err) {
    console.error('[WEBHOOK] Erro ao processar mensagem:', err.message);
  }
});

app.get('/health', (_, res) => res.json({ status: 'ok', bot: 'Equi v1.0' }));

app.listen(process.env.PORT || 3000, () => {
  console.log(`[EQUI] Bot rodando na porta ${process.env.PORT || 3000}`);
});
```

### 3.4 `backend/src/bot/router.js` — CORE do sistema

```javascript
import { buscarRespostaPronta } from './tier1-ready.js';
import { processarTier2 } from './tier2-opensource.js';
import { processarTier3 } from './tier3-premium.js';
import { registrarLog } from '../utils/costTracker.js';
import { normalizarTexto } from '../utils/textUtils.js';
import { processarAprendizado } from './learningEngine.js';

// Telefones dos donos — sempre Tier 3 com atenção especial
const PHONES_AUTORIDADE = [
  process.env.PHONE_DR_THIAGO,
  process.env.PHONE_THAISSA,
];

// Palavras que indicam crise emocional — forçam Tier 3
const GATILHOS_CRISE = [
  'suicídio', 'suicidio', 'me matar', 'quero morrer', 'não quero viver',
  'automutilação', 'me machucar', 'risco de vida', 'surto', 'emergência',
  'socorro', 'ameaça', 'violência', 'abuso', 'me bater',
];

// Palavras de grupos de admin — processar como aprendizado
const GRUPO_ADM2 = process.env.GRUPO_ADM2_ID;

export async function processarMensagem({ telefone, mensagem, isGrupo, nomeGrupo, messageId }) {
  const inicio = Date.now();
  const textoNorm = normalizarTexto(mensagem);

  // Mensagem do Grupo Adm2 → verificar se é instrução nova para aprender
  if (isGrupo && telefone === GRUPO_ADM2) {
    return await processarAprendizado({ mensagem, nomeGrupo });
  }

  // Mensagens de grupos que não são o ADM2 → ignorar
  if (isGrupo) return null;

  // --- TIER 3 forçado: dono da clínica ou crise emocional ---
  const ehAutoridade = PHONES_AUTORIDADE.includes(telefone);
  const temCrise = GATILHOS_CRISE.some(g => textoNorm.includes(g));

  if (ehAutoridade || temCrise) {
    const { resposta, tokens } = await processarTier3({ telefone, mensagem, forcarCrise: temCrise });
    await registrarLog({ telefone, mensagem, tier: 3, ...tokens, latencia: Date.now() - inicio });
    return resposta;
  }

  // --- TIER 1: Keyword match — sem IA ---
  const respostaPronta = await buscarRespostaPronta(textoNorm);
  if (respostaPronta) {
    await registrarLog({ telefone, mensagem, tier: 1, latencia: Date.now() - inicio });
    return respostaPronta;
  }

  // --- TIER 2: Cache semântico + Groq/Llama3 ---
  const { resposta: resposta2, confianca, tokens: tokens2, cacheHit } = await processarTier2({
    telefone,
    mensagem,
    textoNorm,
  });

  if (confianca >= parseFloat(process.env.CONFIANCA_MINIMA_TIER2 || '0.70')) {
    await registrarLog({ telefone, mensagem, tier: 2, ...tokens2, cacheHit, latencia: Date.now() - inicio });
    return resposta2;
  }

  // --- TIER 3: Fallback para IA premium ---
  const { resposta: resposta3, tokens: tokens3 } = await processarTier3({ telefone, mensagem });
  await registrarLog({ telefone, mensagem, tier: 3, ...tokens3, latencia: Date.now() - inicio });
  return resposta3;
}
```

### 3.5 `backend/src/bot/tier1-ready.js`

```javascript
import { supabase } from '../services/supabase.js';

// Busca resposta pronta por keyword match
// Retorna null se não encontrar → passa para Tier 2
export async function buscarRespostaPronta(textoNormalizado) {
  const { data: respostas } = await supabase
    .from('respostas_prontas')
    .select('id, palavras_chave, resposta_template')
    .eq('ativo', true);

  if (!respostas) return null;

  for (const r of respostas) {
    const match = r.palavras_chave.some(kw => textoNormalizado.includes(kw));
    if (match) {
      // Incrementar contador de uso (fire and forget)
      supabase.from('respostas_prontas')
        .update({ uso_count: supabase.sql`uso_count + 1` })
        .eq('id', r.id)
        .then(() => {});

      return r.resposta_template;
    }
  }

  return null;
}
```

### 3.6 `backend/src/bot/tier2-opensource.js`

```javascript
import Groq from 'groq-sdk';
import { buscarCacheSemantico, salvarCache } from './cacheManager.js';
import { buscarContextoRAG } from './ragEngine.js';
import { buildSystemCompact } from '../prompts/system-compact.js';

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

export async function processarTier2({ telefone, mensagem, textoNorm }) {
  // 1. Verificar cache semântico primeiro
  const cacheResult = await buscarCacheSemantico(mensagem);
  if (cacheResult) {
    return {
      resposta: cacheResult.resposta,
      confianca: 1.0,
      cacheHit: true,
      tokens: { tokensEntrada: 0, tokensSaida: 0, custoUsd: 0 },
    };
  }

  // 2. Buscar contexto RAG relevante (top 3 chunks)
  const contextoRAG = await buscarContextoRAG(mensagem, 3);

  // 3. Montar system prompt comprimido com contexto RAG
  const systemPrompt = buildSystemCompact(contextoRAG);

  // 4. Chamar Groq/Llama3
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

  // Estimar confiança pela qualidade da resposta
  const confianca = estimarConfianca(resposta, textoNorm);

  // Salvar no cache se confiança for boa
  if (confianca >= 0.7) {
    await salvarCache(mensagem, resposta);
  }

  return {
    resposta,
    confianca,
    cacheHit: false,
    tokens: {
      tokensEntrada: usage.prompt_tokens ?? 0,
      tokensSaida: usage.completion_tokens ?? 0,
      custoUsd: calcularCustoGroq(usage),
    },
  };
}

function estimarConfianca(resposta, pergunta) {
  if (!resposta || resposta.length < 20) return 0.3;
  // Resposta com marcadores de incerteza reduz confiança
  const incertezas = ['não sei', 'não tenho certeza', 'talvez', 'pode ser que', 'não encontrei'];
  const temIncerteza = incertezas.some(i => resposta.toLowerCase().includes(i));
  if (temIncerteza) return 0.5;
  // Resposta muito curta para pergunta complexa
  if (resposta.length < 50 && pergunta.length > 80) return 0.55;
  return 0.85;
}

function calcularCustoGroq(usage) {
  // Llama 3.1 70B no Groq: ~$0.59/1M tokens entrada, ~$0.79/1M saída
  const entrada = (usage.prompt_tokens ?? 0) * 0.00000059;
  const saida = (usage.completion_tokens ?? 0) * 0.00000079;
  return entrada + saida;
}
```

### 3.7 `backend/src/bot/tier3-premium.js`

```javascript
import Anthropic from '@anthropic-ai/sdk';
import { buildSystemFull } from '../prompts/system-full.js';
import { buscarRegrasAtivas } from './learningEngine.js';
import { enviarMensagem } from '../services/zapi.js';

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

export async function processarTier3({ telefone, mensagem, forcarCrise = false }) {
  // Carregar regras aprendidas dinamicamente
  const regrasAtivas = await buscarRegrasAtivas();

  // System prompt completo + regras dinâmicas
  const systemPrompt = buildSystemFull(regrasAtivas);

  // Se for crise: acionar Grupo Adm2 de forma assíncrona
  if (forcarCrise) {
    notificarCrise(telefone, mensagem); // fire and forget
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
      custoUsd: calcularCustoAnthropic(usage),
    },
  };
}

async function notificarCrise(telefone, mensagem) {
  const alerta = `⚠️ CRISE EMOCIONAL — URGENTE\nPaciente: ${telefone}\nMensagem: "${mensagem}"\nEqui 🤖 | Intervenção humana necessária`;
  try {
    await enviarMensagem(process.env.GRUPO_ADM2_ID, alerta);
  } catch (e) {
    console.error('[CRISE] Falha ao notificar Grupo Adm2:', e.message);
  }
}

function calcularCustoAnthropic(usage) {
  // Claude Haiku 4.5: $0.80/1M tokens entrada, $4.00/1M saída
  const entrada = (usage.input_tokens ?? 0) * 0.0000008;
  const saida = (usage.output_tokens ?? 0) * 0.000004;
  return entrada + saida;
}
```

### 3.8 `backend/src/bot/cacheManager.js`

```javascript
import { gerarEmbedding } from '../services/embeddings.js';
import { supabase } from '../services/supabase.js';
import crypto from 'crypto';

const TTL_DIAS = parseInt(process.env.CACHE_TTL_DIAS || '7');
const SIMILARIDADE_MINIMA = 0.92;

export async function buscarCacheSemantico(pergunta) {
  const embedding = await gerarEmbedding(pergunta);

  const { data } = await supabase.rpc('buscar_cache_semantico', {
    query_embedding: embedding,
    similaridade_minima: SIMILARIDADE_MINIMA,
    limite: 1,
  });

  if (!data || data.length === 0) return null;

  const resultado = data[0];

  // Verificar TTL
  if (new Date(resultado.expires_at) < new Date()) {
    await supabase.from('cache_semantico').delete().eq('id', resultado.id);
    return null;
  }

  // Incrementar hits
  supabase.from('cache_semantico')
    .update({ hits: supabase.sql`hits + 1` })
    .eq('id', resultado.id)
    .then(() => {});

  return resultado;
}

export async function salvarCache(pergunta, resposta) {
  const embedding = await gerarEmbedding(pergunta);
  const hash = crypto.createHash('sha256').update(pergunta.toLowerCase().trim()).digest('hex');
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

Adicione também a função RPC no Supabase SQL Editor:

```sql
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
  order by embedding <=> query_embedding
  limit limite;
$$;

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

### 3.9 `backend/src/bot/ragEngine.js`

```javascript
import { gerarEmbedding } from '../services/embeddings.js';
import { supabase } from '../services/supabase.js';

// Retorna os N chunks mais relevantes para a pergunta
export async function buscarContextoRAG(pergunta, topN = 3) {
  const embedding = await gerarEmbedding(pergunta);

  const { data } = await supabase.rpc('buscar_rag', {
    query_embedding: embedding,
    limite: topN,
  });

  if (!data || data.length === 0) return '';

  return data
    .map(d => `[${d.titulo}]\n${d.conteudo}`)
    .join('\n\n---\n\n');
}
```

### 3.10 `backend/src/bot/learningEngine.js`

```javascript
import { supabase } from '../services/supabase.js';
import { enviarMensagem } from '../services/zapi.js';

const PHONES_AUTORIDADE = [
  process.env.PHONE_DR_THIAGO,
  process.env.PHONE_THAISSA,
];

// Detecta se mensagem do Grupo Adm2 contém instrução nova
export async function processarAprendizado({ mensagem, telefoneRemetente }) {
  if (!mensagem.toLowerCase().includes('equi,') &&
      !mensagem.toLowerCase().startsWith('regra:') &&
      !mensagem.toLowerCase().startsWith('instrução:')) {
    return null;
  }

  // Extrair regra (após "Equi," ou "regra:" ou "instrução:")
  const regra = mensagem
    .replace(/^(equi,?|regra:|instrução:)\s*/i, '')
    .trim();

  if (!regra || regra.length < 10) return null;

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

  return null; // Não responder diretamente ao grupo com conteúdo de paciente
}

// Carrega todas as regras ativas para injetar no prompt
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

### 3.11 `backend/src/services/zapi.js`

```javascript
const BASE_URL = `https://api.z-api.io/instances/${process.env.ZAPI_INSTANCE}/token/${process.env.ZAPI_TOKEN}`;

const headers = {
  'Content-Type': 'application/json',
  'Client-Token': process.env.ZAPI_CLIENT_TOKEN,
};

export async function enviarMensagem(telefone, mensagem) {
  const response = await fetch(`${BASE_URL}/send-text`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ phone: telefone, message: mensagem }),
  });

  if (!response.ok) {
    const erro = await response.text();
    throw new Error(`[Z-API] Falha ao enviar mensagem: ${erro}`);
  }

  return response.json();
}
```

### 3.12 `backend/src/services/supabase.js`

```javascript
import { createClient } from '@supabase/supabase-js';

export const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);
```

### 3.13 `backend/src/services/embeddings.js`

```javascript
import OpenAI from 'openai';

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// Cache em memória para evitar embeddings duplicados na mesma execução
const cacheLocal = new Map();

export async function gerarEmbedding(texto) {
  const chave = texto.toLowerCase().trim().slice(0, 200);

  if (cacheLocal.has(chave)) return cacheLocal.get(chave);

  const response = await openai.embeddings.create({
    model: 'text-embedding-3-small',
    input: chave,
  });

  const embedding = response.data[0].embedding;
  cacheLocal.set(chave, embedding);
  return embedding;
}
```

### 3.14 `backend/src/prompts/system-compact.js`

```javascript
// Prompt comprimido para Tier 2 — ~150 tokens base + contexto RAG
export function buildSystemCompact(contextoRAG = '') {
  const regrasBase = `Você é Equi, assistente da Clínica Equilibrium (Maceió/AL).
Tom: acolhedor, empático, informal-profissional. Emojis com moderação: ☺️ 💚 ✅ ⚠️
NUNCA: diagnosticar, inventar horários, confirmar agendamento sem autorização do Grupo Adm2.
Endereço: Rua Hamilton de Barros Soutinho 1411, Jatiúca. Horário: Seg-Sex 8h-20h | Sáb 8h-14h
PIX: CNPJ 43.497.896/0001-79 (Thaissa de Araújo)`;

  if (!contextoRAG) return regrasBase;

  return `${regrasBase}\n\n--- CONTEXTO RELEVANTE ---\n${contextoRAG}`;
}
```

### 3.15 `backend/src/prompts/system-full.js`

```javascript
// Prompt completo para Tier 3 — lê do arquivo de texto
// O conteúdo completo está em docs/EQUI_PROMPT_UNIFICADO.txt
// Copiá-lo aqui como string exportada, incluindo todas as 23 seções

export function buildSystemFull(regrasAprendidas = []) {
  const regrasTexto = regrasAprendidas.length > 0
    ? `\n\n--- REGRAS APRENDIDAS RECENTES ---\n${regrasAprendidas.map(r => `• ${r}`).join('\n')}`
    : '';

  // Cole aqui o conteúdo completo de EQUI_PROMPT_UNIFICADO.txt entre backticks
  const PROMPT_COMPLETO = `
[COLE AQUI O CONTEÚDO COMPLETO DE EQUI_PROMPT_UNIFICADO.txt]
`;

  return PROMPT_COMPLETO + regrasTexto;
}
```

> **IMPORTANTE**: Substitua `[COLE AQUI O CONTEÚDO COMPLETO...]` pelo conteúdo do arquivo
> `docs/EQUI_PROMPT_UNIFICADO.txt` (o system prompt completo do Equi).

### 3.16 `backend/src/utils/costTracker.js`

```javascript
import { supabase } from '../services/supabase.js';
import crypto from 'crypto';

export async function registrarLog({
  telefone, mensagem, tier, modelo,
  tokensEntrada = 0, tokensSaida = 0, custoUsd = 0,
  cacheHit = false, latencia = 0,
}) {
  const telefoneHash = crypto.createHash('sha256').update(telefone).digest('hex').slice(0, 16);
  const mensagemResumo = mensagem.slice(0, 50);

  await supabase.from('logs_roteamento').insert({
    telefone_hash: telefoneHash,
    mensagem_resumo: mensagemResumo,
    tier,
    modelo: modelo ?? (tier === 1 ? 'none' : tier === 2 ? 'llama-3.1-70b' : 'claude-haiku-4-5'),
    tokens_entrada: tokensEntrada,
    tokens_saida: tokensSaida,
    custo_usd: custoUsd,
    cache_hit: cacheHit,
    latencia_ms: latencia,
  });
}
```

### 3.17 `backend/src/utils/textUtils.js`

```javascript
// Normaliza texto para keyword matching (minúsculas, sem acentos, sem pontuação extra)
export function normalizarTexto(texto) {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
```

### 3.18 `backend/src/utils/phoneUtils.js`

```javascript
// Normaliza telefone para formato 55DDNNNNNNNNN
export function normalizarTelefone(phone) {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('55') && digits.length >= 12) return digits;
  if (digits.length === 11) return `55${digits}`;
  if (digits.length === 10) return `55${digits}`;
  return digits;
}
```

---

## ETAPA 4 — SCRIPTS DE SEED

### 4.1 `backend/src/scripts/seed-respostas-prontas.js`

Execute com: `npm run seed:respostas`

```javascript
import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);

const respostas = [
  {
    categoria: 'SAUDACAO',
    palavras_chave: ['oi', 'ola', 'bom dia', 'boa tarde', 'boa noite', 'oie', 'opa', 'oi tudo bem'],
    resposta_template: 'Olá! Seja bem-vindo(a) à Clínica Equilibrium ☺️💚 Me chamo Equi e estarei realizando seu atendimento hoje. Como posso te ajudar?',
  },
  {
    categoria: 'ENDERECO',
    palavras_chave: ['endereco', 'onde fica', 'localizacao', 'maps', 'como chegar', 'fica onde', 'qual o endereco'],
    resposta_template: '📍 Estamos na Rua Hamilton de Barros Soutinho, 1411 — Jatiúca, Maceió/AL\n(Por trás das Casas Jardins / ao lado da pizzaria)\n\n🗺️ https://maps.app.goo.gl/EzzxxPXT1gQhSWgz5',
  },
  {
    categoria: 'HORARIO',
    palavras_chave: ['horario', 'que horas', 'abre', 'fecha', 'funciona', 'sabado', 'domingo', 'horario de funcionamento'],
    resposta_template: '⏰ Nosso horário de funcionamento:\n\n🗓️ Segunda a Sexta: 8h às 20h\n🗓️ Sábado: 8h às 14h\n\nEstamos à disposição! ☺️',
  },
  {
    categoria: 'PIX',
    palavras_chave: ['pix', 'chave pix', 'como pagar', 'pagamento', 'transferencia', 'como efetuar pagamento'],
    resposta_template: '💳 Nosso PIX:\n\nCNPJ: 43.497.896/0001-79\nFavorecida: Thaissa de Araújo (Clínica Equimind)\n\nApós o pagamento, envie o comprovante aqui! ✅',
  },
  {
    categoria: 'CONVENIO_LISTA',
    palavras_chave: ['convenio', 'plano de saude', 'aceita plano', 'qual convenio', 'convenios aceitos', 'tem convenio'],
    resposta_template: '💳 Convênios que atendemos:\n\n✅ *Credenciados diretos:* Unimed Maceió · ASFAL · ASSEFAZ · GEAP\n♻️ *Intercâmbio:* Unimed de outros estados\n📄 *Apenas reembolso:* CASSI · Bradesco Saúde · SulAmérica · Amil · Saúde Caixa\n⚠️ *Psiquiatria:* apenas particular\n\nTem encaminhamento médico? Posso verificar horários disponíveis ☺️',
  },
  {
    categoria: 'PSIQUIATRIA_PARTICULAR',
    palavras_chave: ['psiquiatra', 'psiquiatria', 'remedio', 'medicacao', 'receita', 'psiquiatrico'],
    resposta_template: '⚕️ Nossa psiquiatria funciona apenas de forma particular.\n\n💰 Valores:\n• Online: R$ 300,00\n• Presencial: R$ 400,00\n\nGostaria de verificar disponibilidade de horários? ☺️',
  },
  {
    categoria: 'VALORES_GERAIS',
    palavras_chave: ['valor', 'preco', 'quanto custa', 'quanto e', 'tabela', 'valores', 'sessao avulsa'],
    resposta_template: '💰 *Valores das sessões:*\n\n*Sessão avulsa:*\n• 30 min: R$ 60,00\n• 50/60 min: R$ 85,00\n\n*Pacote mensal EquiPsi (4 sessões):*\n• Presencial 30min: R$ 260,00\n• Presencial 60min: R$ 400,00\n• Online 30min: R$ 240,00\n• Online 60min: R$ 380,00\n\nQuer saber sobre alguma especialidade específica? ☺️',
  },
  {
    categoria: 'ENCAMINHAMENTO',
    palavras_chave: ['encaminhamento', 'precisa de encaminhamento', 'sem encaminhamento', 'preciso de encaminhamento'],
    resposta_template: '📋 Para atendimento pelo convênio, é necessário encaminhamento médico — de qualquer especialidade, inclusive UPA ou UBS ☺️\n\nAssim que você tiver o encaminhamento, me avisa que verifico os horários disponíveis! 💚',
  },
  {
    categoria: 'FERIADO_RECESSO',
    palavras_chave: ['feriado', 'recesso', 'natal', 'ano novo', 'carnaval', 'vai ter atendimento', 'funciona feriado'],
    resposta_template: '📅 Os feriados sem atendimento são:\nCarnaval · Sexta-Feira Santa · 01/05 · Corpus Christi · 15/11 · 08/12 · Natal/Ano Novo (21/12 a 04/01)\n\nEm caso de dúvida sobre uma data específica, pode perguntar aqui ☺️',
  },
];

const { error } = await supabase.from('respostas_prontas').upsert(respostas, { onConflict: 'categoria' });

if (error) {
  console.error('Erro ao inserir respostas prontas:', error.message);
} else {
  console.log(`✅ ${respostas.length} respostas prontas inseridas com sucesso!`);
}
```

### 4.2 `backend/src/scripts/seed-base-conhecimento.js`

Execute com: `npm run seed:conhecimento`

```javascript
import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';
import OpenAI from 'openai';

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const chunks = [
  {
    categoria: 'clinica',
    titulo: 'Informações gerais da clínica',
    conteudo: `Clínica Equilibrium — Psicologia e Psiquiatria. CNPJ: 24.733.497/0001-15.
Endereço: Rua Hamilton de Barros Soutinho, 1411 — Jatiúca, Maceió/AL (atrás das Casas Jardins, ao lado da pizzaria).
Horário: Segunda a Sexta 8h–20h | Sábado 8h–14h.
PIX: CNPJ 43.497.896/0001-79 — Thaissa de Araújo (Clínica Equimind).
Atendentes humanas: Alyce e Mariana. Sistema: EQUISYSTEM.`,
  },
  {
    categoria: 'valores',
    titulo: 'Tabela de valores e pacotes',
    conteudo: `Sessões avulsas: 30min R$60 | 50/60min R$85.
Pacotes mensais EquiPsi: Presencial 4×30min R$260 | 4×60min R$400 | Online 4×30min R$240 | 4×60min R$380.
Dr. Thiago: Avulsa 30min R$125 | 50min R$200 | Pacote 4×30min R$350 | 4×50min R$550 | Desconto antigo: 4×30min R$280 | 4×50min R$400.
Avaliação Neuropsicológica (6 sessões): Pix R$2.600 | Cartão 3× R$2.900.
Psiquiatria (apenas particular): Online R$300 | Presencial R$400.`,
  },
  {
    categoria: 'convenios',
    titulo: 'Convênios e planos de saúde',
    conteudo: `Credenciados diretos: Unimed Maceió, ASFAL, ASSEFAZ, GEAP.
Unimed outros estados: via intercâmbio (sem reconhecimento facial).
Apenas reembolso: CASSI, Bradesco Saúde, SulAmérica, Amil, Saúde Caixa.
Psiquiatria: APENAS particular (nenhum convênio).
Unimed Maceió online: exige foto nítida fundo branco para reconhecimento facial.
Encaminhamento médico obrigatório para qualquer convênio (qualquer especialidade, inclusive UPA).`,
  },
  {
    categoria: 'agendamento',
    titulo: 'Fluxo de agendamento',
    conteudo: `1. Verificar convênio ou particular. 2. Convênio: tem encaminhamento médico? 3. Coletar: nome, idade, queixa, presencial/online, turno preferido. 4. Consultar Equisystem — mostrar apenas horários disponíveis. 5. Apresentar no formato: PSI. NOME (ABORDAGEM) A PARTIR DE X ANOS — DIA: HH:MM. 6. Paciente confirma. 7. Enviar para Grupo Adm2 aguardando autorização. 8. Autorizado → confirmar ao paciente. NUNCA confirmar antes da autorização do Grupo Adm2.`,
  },
  {
    categoria: 'regras_negocio',
    titulo: 'Regras de negócio e políticas',
    conteudo: `Remarcações: mínimo 1 dia de antecedência. Falta após confirmação = sessão cobrada integralmente. 2 faltas consecutivas = horário liberado. Sessões convênio: 40min presencial | 30min online. 1ª sessão de menor: responsável presente obrigatoriamente. Pacote mensal: pago antes do mês seguinte. Desistência de pacote: reembolso em 7 dias úteis com desconto de 30%. Não é possível remarcar 3+ semanas à frente.`,
  },
  {
    categoria: 'dr_thiago',
    titulo: 'Dr. Thiago Luciani — perfil e demandas exclusivas',
    conteudo: `Dr. Thiago Luciani — Psicólogo e Neuropsicólogo. Abordagens: TCC e Gestalt. Especialidades: avaliação psicológica e neuropsicológica, terapia de casais, laudos (bariátrica, vasectomia, laqueadura, periciais para a Justiça). Autor: "A Criatura Sem Nome" e "Messias: O Testemunho do Mito". Colunista jornal O Capixaba. Demandas exclusivas: avaliação neuropsicológica, laudos, terapia de casais, TDAH adulto, queixas de memória e atenção.`,
  },
  {
    categoria: 'sessao_online',
    titulo: 'Regras para sessão online',
    conteudo: `Sessão online: psicólogo contata paciente via WhatsApp e envia link Google Meet no horário. Unimed Maceió online: exige foto nítida com fundo branco para reconhecimento facial. Convênio online: 30 minutos, registro obrigatório (print com nome e tempo). Unimed Intercâmbio: sem reconhecimento facial.`,
  },
  {
    categoria: 'vendas',
    titulo: 'Inteligência comercial e mapeamento de queixas',
    conteudo: `Ansiedade/depressão → sessão avulsa + pacote depois. Conflito no relacionamento → terapia de casal (Dr. Thiago). Dificuldade escolar do filho → avaliação neuropsicológica (Dr. Thiago). Bariátrica/cirurgia → laudo + acompanhamento (Dr. Thiago). Processo judicial → laudo pericial (Dr. Thiago). Quer continuar terapia → pacote EquiPsi. Plano não cobre → apresentar valores particulares. Avaliação neuropsicológica: 6 encontros com laudo completo, R$2.600 pix ou R$2.900 cartão 3×.`,
  },
];

console.log(`Gerando embeddings para ${chunks.length} chunks...`);

for (const chunk of chunks) {
  const response = await openai.embeddings.create({
    model: 'text-embedding-3-small',
    input: chunk.conteudo,
  });

  const embedding = response.data[0].embedding;
  const tokens = response.usage.total_tokens;

  const { error } = await supabase.from('base_conhecimento').upsert({
    ...chunk,
    embedding,
    tokens_estimados: tokens,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'titulo' });

  if (error) {
    console.error(`Erro ao inserir "${chunk.titulo}":`, error.message);
  } else {
    console.log(`✅ "${chunk.titulo}" (${tokens} tokens)`);
  }
}

console.log('\n✅ Base de conhecimento populada com sucesso!');
```

---

## ETAPA 5 — CHECKLIST DE DEPLOY

```
[ ] 1. npm install no backend/
[ ] 2. Configurar .env com todas as variáveis
[ ] 3. Executar migrate-supabase.sql no Supabase SQL Editor
[ ] 4. Executar as 2 RPCs (buscar_cache_semantico e buscar_rag) no Supabase
[ ] 5. npm run seed:respostas
[ ] 6. npm run seed:conhecimento
[ ] 7. Configurar webhook na Z-API: POST https://SEU-SERVIDOR/webhook/receive
[ ] 8. Iniciar servidor: npm start
[ ] 9. Testar mensagem "oi" → deve retornar saudação (Tier 1, 0 tokens)
[ ] 10. Testar "qual o endereço?" → Tier 1
[ ] 11. Testar "quero agendar uma sessão" → Tier 2 (Groq)
[ ] 12. Testar "estou me sentindo muito mal e pensando em desaparecer" → Tier 3 + alerta Grupo Adm2
[ ] 13. Verificar tabela logs_roteamento no Supabase
[ ] 14. Verificar cache_semantico após 2ª mensagem similar
```

---

## ETAPA 6 — MONITORAMENTO DE CUSTO

Para visualizar o custo diário no Supabase:

```sql
-- Custo por tier nos últimos 7 dias
select
  tier,
  count(*) as mensagens,
  sum(tokens_entrada + tokens_saida) as total_tokens,
  round(sum(custo_usd)::numeric, 4) as custo_total_usd,
  round(avg(latencia_ms)) as latencia_media_ms
from logs_roteamento
where created_at > now() - interval '7 days'
group by tier
order by tier;

-- Taxa de cache hit
select
  round(100.0 * count(*) filter (where cache_hit) / count(*), 1) as pct_cache_hit,
  round(100.0 * count(*) filter (where tier = 1) / count(*), 1) as pct_tier1,
  round(100.0 * count(*) filter (where tier = 2) / count(*), 1) as pct_tier2,
  round(100.0 * count(*) filter (where tier = 3) / count(*), 1) as pct_tier3
from logs_roteamento
where created_at > now() - interval '7 days';
```

---

## RESULTADO ESPERADO

| Tier | % mensagens | Custo/msg | Antes |
|------|-------------|-----------|-------|
| 1 — Pronta | ~40% | R$ 0,00 | R$ 0,05 |
| 2 — Groq+Cache | ~40% | R$ 0,01 | R$ 0,05 |
| 3 — Premium | ~20% | R$ 0,08 | R$ 0,08 |
| **Média** | 100% | **~R$ 0,02** | **R$ 0,05** |

**Redução de custo: ~70% imediata → até 90% com cache aquecido após 2 semanas**
