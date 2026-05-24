# PROMPT CODEX — Bot Equi | Infraestrutura e Utilitários
## Clínica Equilibrium | Maceió/AL

---

## CONTEXTO

Você vai criar a **infraestrutura e os utilitários** do backend do Bot Equi —
assistente WhatsApp da Clínica Equilibrium. Este trabalho é isolado e não depende
de lógica de negócio complexa. Os arquivos de lógica principal (router, tiers de IA,
RAG, cache) serão criados por outra ferramenta. Não os crie — apenas os arquivos listados abaixo.

**Stack:** Node.js ESM, Express, Supabase, Z-API, Groq, OpenAI, Anthropic

---

## ARQUIVOS QUE VOCÊ DEVE CRIAR

```
backend/
├── package.json
├── .env.example
├── .gitignore
└── src/
    ├── index.js
    ├── bot/
    │   └── tier1-ready.js
    ├── services/
    │   ├── supabase.js
    │   ├── zapi.js
    │   ├── embeddings.js
    │   └── groq.js
    ├── utils/
    │   ├── costTracker.js
    │   ├── phoneUtils.js
    │   └── textUtils.js
    └── scripts/
        ├── seed-respostas-prontas.js
        └── seed-base-conhecimento.js
```

**NÃO CRIE:** router.js · tier2-opensource.js · tier3-premium.js ·
cacheManager.js · ragEngine.js · learningEngine.js · prompts/ · migrate-supabase.sql

---

## REGRAS GERAIS

- Todos os arquivos usam ES Modules (`import`/`export`, **nunca** `require`)
- `"type": "module"` no package.json
- Variáveis de ambiente via `process.env.*` (nunca hardcoded)
- Código e comentários em **português brasileiro**
- Sem TypeScript — apenas JavaScript puro
- Sem tratamento de erros desnecessário: lance exceções, deixe o chamador tratar

---

## 1. `backend/package.json`

```json
{
  "name": "equi-bot",
  "version": "1.0.0",
  "description": "Bot WhatsApp Equi — Clínica Equilibrium",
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
    "dotenv": "^16.4.7"
  }
}
```

---

## 2. `backend/.env.example`

```env
# Supabase (usar service role key no backend — nunca a anon key)
SUPABASE_URL=https://amjebsvirxsdiocxqkau.supabase.co
SUPABASE_SERVICE_KEY=

# Z-API
ZAPI_INSTANCE=
ZAPI_TOKEN=
ZAPI_CLIENT_TOKEN=
WEBHOOK_SECRET=

# Grupos WhatsApp (formato: XXXXXXXXXX@g.us)
GRUPO_ADM2_ID=
GRUPO_COMPROVANTES_ID=

# Números de autoridade (formato: 5582XXXXXXXXX)
PHONE_DR_THIAGO=5582991313721
PHONE_THAISSA=5582930899779

# IA Open Source
GROQ_API_KEY=

# IA Premium
ANTHROPIC_API_KEY=

# Embeddings
OPENAI_API_KEY=

# Servidor
PORT=3000
NODE_ENV=production

# Configurações do bot
CACHE_TTL_DIAS=7
CONFIANCA_MINIMA_TIER2=0.70
```

---

## 3. `backend/.gitignore`

```
node_modules/
.env
*.log
dist/
```

---

## 4. `backend/src/index.js`

Servidor Express que recebe o webhook da Z-API e delega para `processarMensagem`
(importado de `./bot/router.js` — será criado por outra ferramenta).

Regras:
- Responder `200` para a Z-API imediatamente (antes de processar)
- Ignorar mensagens com `fromMe: true`, body vazio ou nulo
- Logar erros no console com prefixo `[WEBHOOK]`
- Rota GET `/health` retorna `{ status: 'ok', bot: 'Equi v1.0' }`
- Após receber resposta de `processarMensagem`, chamar `enviarMensagem` de `./services/zapi.js`
- Porta: `process.env.PORT` ou `3000`

```javascript
import 'dotenv/config';
import express from 'express';
import { processarMensagem } from './bot/router.js';
import { enviarMensagem } from './services/zapi.js';

const app = express();
app.use(express.json());

app.post('/webhook/receive', async (req, res) => {
  res.sendStatus(200);

  const { phone, body, fromMe, isGroup, chatName, messageId } = req.body;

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

---

## 5. `backend/src/bot/tier1-ready.js`

Busca resposta pronta na tabela `respostas_prontas` do Supabase por keyword match.

Regras:
- Importar `supabase` de `../services/supabase.js`
- Buscar apenas registros com `ativo: true`
- Verificar se qualquer `palavras_chave[]` está contida no texto normalizado
- Se encontrar match: incrementar `uso_count` (fire and forget, sem await)
- Retornar `resposta_template` ou `null` se não encontrar
- Exportar função `buscarRespostaPronta(textoNormalizado)`

```javascript
import { supabase } from '../services/supabase.js';

export async function buscarRespostaPronta(textoNormalizado) {
  const { data: respostas } = await supabase
    .from('respostas_prontas')
    .select('id, palavras_chave, resposta_template')
    .eq('ativo', true);

  if (!respostas) return null;

  for (const r of respostas) {
    const match = r.palavras_chave.some(kw => textoNormalizado.includes(kw));
    if (match) {
      supabase
        .from('respostas_prontas')
        .update({ uso_count: supabase.sql`uso_count + 1` })
        .eq('id', r.id)
        .then(() => {});

      return r.resposta_template;
    }
  }

  return null;
}
```

---

## 6. `backend/src/services/supabase.js`

Cliente Supabase usando `service role key` (acesso total, só no backend).

```javascript
import { createClient } from '@supabase/supabase-js';

export const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);
```

---

## 7. `backend/src/services/zapi.js`

Wrapper para a API da Z-API. Apenas as funções necessárias.

Regras:
- Base URL: `https://api.z-api.io/instances/{INSTANCE}/token/{TOKEN}`
- Header obrigatório: `Client-Token: {ZAPI_CLIENT_TOKEN}`
- Lançar `Error` com mensagem descritiva se a resposta não for ok
- Exportar `enviarMensagem(telefone, mensagem)` — retorna JSON da Z-API
- Exportar `enviarImagem(telefone, urlImagem, legenda)` — para uso futuro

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
    throw new Error(`[Z-API] Falha ao enviar para ${telefone}: ${erro}`);
  }

  return response.json();
}

export async function enviarImagem(telefone, urlImagem, legenda = '') {
  const response = await fetch(`${BASE_URL}/send-image`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ phone: telefone, image: urlImagem, caption: legenda }),
  });

  if (!response.ok) {
    const erro = await response.text();
    throw new Error(`[Z-API] Falha ao enviar imagem: ${erro}`);
  }

  return response.json();
}
```

---

## 8. `backend/src/services/embeddings.js`

Wrapper para `text-embedding-3-small` da OpenAI com cache em memória.

Regras:
- Usar modelo `text-embedding-3-small`
- Cache local em `Map` com chave = texto normalizado (max 200 chars)
- Exportar `gerarEmbedding(texto)` → retorna `number[]`

```javascript
import OpenAI from 'openai';

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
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

---

## 9. `backend/src/services/groq.js`

Cliente Groq configurado. Apenas exportar a instância pronta.

```javascript
import Groq from 'groq-sdk';

export const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
```

---

## 10. `backend/src/utils/costTracker.js`

Registra cada mensagem processada na tabela `logs_roteamento`.

Regras:
- Hash do telefone com SHA-256 (não logar número real — LGPD)
- Resumo da mensagem = primeiros 50 chars
- Exportar `registrarLog({ telefone, mensagem, tier, modelo, tokensEntrada, tokensSaida, custoUsd, cacheHit, latencia })`
- Todos os parâmetros numéricos têm default `0`, booleanos têm default `false`
- Usar `crypto` nativo do Node (sem instalar pacote)

```javascript
import { supabase } from '../services/supabase.js';
import { createHash } from 'crypto';

export async function registrarLog({
  telefone,
  mensagem,
  tier,
  modelo,
  tokensEntrada = 0,
  tokensSaida = 0,
  custoUsd = 0,
  cacheHit = false,
  latencia = 0,
}) {
  const telefoneHash = createHash('sha256').update(telefone).digest('hex').slice(0, 16);
  const mensagemResumo = mensagem.slice(0, 50);

  const modeloPadrao = tier === 1 ? 'none' : tier === 2 ? 'llama-3.1-70b' : 'claude-haiku-4-5';

  await supabase.from('logs_roteamento').insert({
    telefone_hash: telefoneHash,
    mensagem_resumo: mensagemResumo,
    tier,
    modelo: modelo ?? modeloPadrao,
    tokens_entrada: tokensEntrada,
    tokens_saida: tokensSaida,
    custo_usd: custoUsd,
    cache_hit: cacheHit,
    latencia_ms: latencia,
  });
}
```

---

## 11. `backend/src/utils/phoneUtils.js`

Normaliza telefones brasileiros para o formato usado pela Z-API.

```javascript
// Normaliza para formato 55DDNNNNNNNNN
export function normalizarTelefone(phone) {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('55') && digits.length >= 12) return digits;
  if (digits.length === 11) return `55${digits}`;
  if (digits.length === 10) return `55${digits}`;
  return digits;
}

// Extrai apenas os dígitos sem o código do país
export function semCodigoPais(phone) {
  const digits = phone.replace(/\D/g, '');
  return digits.startsWith('55') ? digits.slice(2) : digits;
}
```

---

## 12. `backend/src/utils/textUtils.js`

Normaliza texto para keyword matching (minúsculas, sem acentos, sem pontuação).

```javascript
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

---

## 13. `backend/src/scripts/seed-respostas-prontas.js`

Popula a tabela `respostas_prontas` com as respostas padrão da clínica.

Regras:
- Usar `upsert` com `onConflict: 'categoria'` para ser idempotente
- Palavras-chave já normalizadas (sem acentos, minúsculas)
- Logar resultado no console

Dados a inserir (9 categorias):

| categoria | palavras_chave (exemplos) | resposta |
|-----------|--------------------------|----------|
| SAUDACAO | oi, ola, bom dia, boa tarde, boa noite, oie, opa | "Olá! Seja bem-vindo(a) à Clínica Equilibrium ☺️💚 Me chamo Equi e estarei realizando seu atendimento hoje. Como posso te ajudar?" |
| ENDERECO | endereco, onde fica, localizacao, maps, como chegar | "📍 Estamos na Rua Hamilton de Barros Soutinho, 1411 — Jatiúca, Maceió/AL\n(Por trás das Casas Jardins / ao lado da pizzaria)\n\n🗺️ https://maps.app.goo.gl/EzzxxPXT1gQhSWgz5" |
| HORARIO | horario, que horas, abre, fecha, funciona, sabado | "⏰ Nosso horário de funcionamento:\n\n🗓️ Segunda a Sexta: 8h às 20h\n🗓️ Sábado: 8h às 14h\n\nEstamos à disposição! ☺️" |
| PIX | pix, chave pix, como pagar, pagamento, transferencia | "💳 Nosso PIX:\n\nCNPJ: 43.497.896/0001-79\nFavorecida: Thaissa de Araújo (Clínica Equimind)\n\nApós o pagamento, envie o comprovante aqui! ✅" |
| CONVENIO_LISTA | convenio, plano de saude, aceita plano, qual convenio | "💳 Convênios que atendemos:\n\n✅ *Credenciados:* Unimed Maceió · ASFAL · ASSEFAZ · GEAP\n♻️ *Intercâmbio:* Unimed outros estados\n📄 *Reembolso:* CASSI · Bradesco · SulAmérica · Amil · Saúde Caixa\n⚠️ *Psiquiatria:* apenas particular\n\nTem encaminhamento médico? Posso verificar horários ☺️" |
| PSIQUIATRIA_PARTICULAR | psiquiatra, psiquiatria, remedio, medicacao, receita | "⚕️ Nossa psiquiatria funciona apenas de forma particular.\n\n💰 Online: R$ 300,00 · Presencial: R$ 400,00\n\nGostaria de verificar disponibilidade? ☺️" |
| VALORES_GERAIS | valor, preco, quanto custa, quanto e, tabela, valores | "💰 *Sessão avulsa:*\n• 30 min: R$ 60,00\n• 50/60 min: R$ 85,00\n\n*Pacote mensal EquiPsi (4 sessões):*\n• Presencial 30min: R$ 260,00 · 60min: R$ 400,00\n• Online 30min: R$ 240,00 · 60min: R$ 380,00 ☺️" |
| ENCAMINHAMENTO | encaminhamento, precisa de encaminhamento, sem encaminhamento | "📋 Para convênio é necessário encaminhamento médico (qualquer especialidade, inclusive UPA ou UBS) ☺️\n\nAssim que tiver, me avisa que verifico os horários! 💚" |
| FERIADO_RECESSO | feriado, recesso, natal, ano novo, carnaval, vai ter atendimento | "📅 Dias sem atendimento:\nCarnaval · Sexta Santa · 01/05 · Corpus Christi · 15/11 · 08/12 · Natal/Ano Novo (21/12–04/01)\n\nDúvida sobre uma data específica? Pode perguntar ☺️" |

---

## 14. `backend/src/scripts/seed-base-conhecimento.js`

Gera embeddings e popula a tabela `base_conhecimento` com os chunks de conhecimento da clínica.

Regras:
- Usar `upsert` com `onConflict: 'titulo'`
- Gerar embedding de cada `conteudo` com `text-embedding-3-small`
- Logar título e tokens consumidos por chunk
- Aguardar 200ms entre chunks para evitar rate limit

Chunks a inserir (8 registros):

**1. categoria: `clinica` | titulo: `Informações gerais da clínica`**
```
Clínica Equilibrium — Psicologia e Psiquiatria. CNPJ: 24.733.497/0001-15.
Endereço: Rua Hamilton de Barros Soutinho, 1411 — Jatiúca, Maceió/AL (atrás das Casas Jardins, ao lado da pizzaria).
Horário: Segunda a Sexta 8h–20h | Sábado 8h–14h.
PIX: CNPJ 43.497.896/0001-79 — Thaissa de Araújo (Clínica Equimind).
Atendentes humanas: Alyce e Mariana. Sistema: EQUISYSTEM.
```

**2. categoria: `valores` | titulo: `Tabela de valores e pacotes`**
```
Sessões avulsas: 30min R$60 | 50/60min R$85.
Pacotes mensais EquiPsi: Presencial 4×30min R$260 | 4×60min R$400 | Online 4×30min R$240 | 4×60min R$380.
Dr. Thiago Luciani (particular): Avulsa 30min R$125 | 50min R$200 | Pacote 4×30min R$350 | 4×50min R$550.
Desconto paciente antigo: 4×30min R$280 | 4×50min R$400.
Avaliação Neuropsicológica (6 sessões): Pix R$2.600 | Cartão 3× R$2.900.
Psiquiatria (apenas particular): Online R$300 | Presencial R$400.
```

**3. categoria: `convenios` | titulo: `Convênios e planos de saúde`**
```
Credenciados diretos: Unimed Maceió, ASFAL, ASSEFAZ, GEAP.
Unimed outros estados: via intercâmbio (sem reconhecimento facial).
Apenas reembolso: CASSI, Bradesco Saúde, SulAmérica, Amil, Saúde Caixa.
Psiquiatria: APENAS particular (nenhum convênio).
Unimed Maceió online: exige foto nítida fundo branco para reconhecimento facial.
Encaminhamento médico obrigatório para qualquer convênio (qualquer especialidade, inclusive UPA).
```

**4. categoria: `agendamento` | titulo: `Fluxo de agendamento`**
```
1. Verificar convênio ou particular. 2. Convênio: tem encaminhamento médico? 3. Coletar: nome, idade, queixa, presencial/online, turno preferido. 4. Consultar Equisystem — mostrar apenas horários disponíveis. 5. Apresentar: PSI. NOME (ABORDAGEM) A PARTIR DE X ANOS — DIA: HH:MM. 6. Paciente confirma. 7. Enviar para Grupo Adm2 aguardando autorização. 8. Autorizado → confirmar ao paciente. NUNCA confirmar antes da autorização do Grupo Adm2.
```

**5. categoria: `regras_negocio` | titulo: `Regras de negócio e políticas`**
```
Remarcações: mínimo 1 dia de antecedência. Falta após confirmação = sessão cobrada integralmente. 2 faltas consecutivas = horário liberado. Sessões convênio: 40min presencial | 30min online. 1ª sessão de menor: responsável presente obrigatoriamente. Pacote mensal: pago antes do mês seguinte. Desistência de pacote: reembolso em 7 dias úteis com desconto de 30%. Não é possível remarcar 3+ semanas à frente.
```

**6. categoria: `dr_thiago` | titulo: `Dr. Thiago Luciani — perfil e demandas exclusivas`**
```
Dr. Thiago Luciani — Psicólogo e Neuropsicólogo. Abordagens: TCC e Gestalt. Especialidades: avaliação psicológica e neuropsicológica, terapia de casais, laudos bariátrica, vasectomia, laqueadura, laudos periciais para a Justiça. Autor: "A Criatura Sem Nome" e "Messias: O Testemunho do Mito". Colunista jornal O Capixaba. Demandas exclusivas: avaliação neuropsicológica, laudos, terapia de casais, TDAH adulto, queixas de memória e atenção.
```

**7. categoria: `sessao_online` | titulo: `Regras para sessão online`**
```
Sessão online: psicólogo contata o paciente via WhatsApp no horário e envia link Google Meet. Unimed Maceió online: exige foto nítida com fundo branco para reconhecimento facial. Convênio online: 30 minutos, registro obrigatório (print com nome e tempo). Unimed Intercâmbio: sem reconhecimento facial.
```

**8. categoria: `vendas` | titulo: `Mapeamento de queixas e soluções`**
```
Ansiedade/depressão → sessão avulsa + sugerir pacote após 1ª sessão. Conflito no relacionamento → terapia de casal com Dr. Thiago. Dificuldade escolar → avaliação neuropsicológica com Dr. Thiago. Bariátrica/cirurgia → laudo + acompanhamento Dr. Thiago. Processo judicial → laudo pericial Dr. Thiago. Quer continuar terapia → pacote EquiPsi. Plano não cobre → apresentar valores particulares. Avaliação neuropsicológica: 6 encontros com laudo completo, R$2.600 pix ou R$2.900 cartão 3×.
```

---

## CHECKLIST FINAL (Codex)

Confirme que todos os arquivos foram criados antes de encerrar:

- [ ] `backend/package.json`
- [ ] `backend/.env.example`
- [ ] `backend/.gitignore`
- [ ] `backend/src/index.js`
- [ ] `backend/src/bot/tier1-ready.js`
- [ ] `backend/src/services/supabase.js`
- [ ] `backend/src/services/zapi.js`
- [ ] `backend/src/services/embeddings.js`
- [ ] `backend/src/services/groq.js`
- [ ] `backend/src/utils/costTracker.js`
- [ ] `backend/src/utils/phoneUtils.js`
- [ ] `backend/src/utils/textUtils.js`
- [ ] `backend/src/scripts/seed-respostas-prontas.js`
- [ ] `backend/src/scripts/seed-base-conhecimento.js`

**Não crie nenhum outro arquivo. O trabalho do Codex termina aqui.**
