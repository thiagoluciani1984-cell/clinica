# CLAUDE.md — Sistema Equilibrium

## Sobre o Projeto

Sistema de gestão clínica **Equilibrium** (Maceió/AL) — psicologia, psiquiatria e avaliação neuropsicológica.

Composto de duas partes:
1. **Frontend** — React 19 + Vite + TailwindCSS + Supabase (este repositório)
2. **Backend/Bot** — Node.js + Express + WhatsApp (pasta `backend/`, a ser criada)

## Stack

| Camada | Tecnologia |
|--------|-----------|
| Frontend | React 19, Vite, TailwindCSS v4, React Router v7 |
| Backend/Bot | Node.js (ESM), Express |
| Banco de dados | Supabase (PostgreSQL + pgvector) |
| Auth | Supabase Auth |
| WhatsApp | Z-API |
| IA Open Source | Groq (Llama 3.1 70B) |
| IA Premium | Anthropic Claude (Haiku → Sonnet) |
| Embeddings | OpenAI text-embedding-3-small |
| Deploy Frontend | Vercel |
| Deploy Backend | Railway / Render |

## Estrutura de Pastas

```
/
├── src/                        # Frontend React
│   ├── components/
│   ├── pages/
│   ├── layouts/
│   ├── services/
│   ├── hooks/
│   ├── contexts/
│   └── utils/
├── backend/                    # Bot WhatsApp + API
│   ├── src/
│   │   ├── index.js
│   │   ├── bot/
│   │   ├── services/
│   │   ├── prompts/
│   │   ├── scripts/
│   │   └── utils/
│   └── package.json
└── docs/
    └── bot-optimization-prompt.md   # Prompt de implementação do bot
```

## Variáveis de Ambiente

Frontend (`.env.local`): `VITE_SUPABASE_URL`, `VITE_SUPABASE_KEY`

Backend (`.env`): ver `backend/.env.example` após criação

## Regras de Desenvolvimento

- Nunca quebrar imports existentes
- Preservar funcionalidades já implementadas
- Código em português (variáveis, comentários, mensagens ao usuário)
- Conformidade com LGPD: nunca logar dados sensíveis de pacientes em texto puro
- Arquivos de pacientes NUNCA no git (já no .gitignore)

## Bot Equi — Arquitetura de Custo

O bot usa roteamento em 3 camadas para reduzir custos em 70–95%:

- **Tier 1** — Respostas prontas (keyword match, 0 tokens)
- **Tier 2** — Cache semântico + Groq/Llama3 com RAG comprimido
- **Tier 3** — Claude Haiku/Sonnet apenas para crises e casos complexos

Ver `docs/bot-optimization-prompt.md` para implementação completa.
