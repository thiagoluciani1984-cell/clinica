# SISTEMA EQUILIBRIUM

## VISÃO GERAL

Sistema web completo para gestão de clínica de:
- Psicologia
- Psiquiatria
- Avaliação Neuropsicológica
- Atendimento infantil
- Casais
- Saúde mental

Nome da clínica:
Equilibrium

Objetivo:
Criar uma plataforma moderna, premium, intuitiva e escalável para gerenciamento clínico completo.

---

# STACK PRINCIPAL

## Frontend
- React
- Vite
- TypeScript
- TailwindCSS
- React Router DOM
- Lucide Icons

## Backend
- Node.js
- Express

## Banco de Dados
- Supabase

## Autenticação
- Supabase Auth

## Deploy
- Vercel

---

# IDENTIDADE VISUAL

## Estilo
- Premium
- Clean
- Moderno
- Minimalista
- Profissional

## Características visuais
- Cards elegantes
- Sidebar fixa
- Dashboard moderno
- Sombras suaves
- Bordas arredondadas
- Ícones minimalistas
- Interface intuitiva
- Responsividade total

---

# ESTRUTURA PRINCIPAL DO SISTEMA

## Módulos principais

### Dashboard
Funções:
- Quantidade de pacientes
- Próximas consultas
- Agenda resumida
- Faturamento
- Indicadores rápidos
- Cards de resumo

---

### Pacientes
Funções:
- Cadastro completo
- Busca
- Filtros
- Histórico
- Convênio
- Responsável
- Upload de documentos
- Contatos
- Observações

Campos importantes:
- Nome
- CPF
- Data de nascimento
- Telefone
- Endereço
- Convênio
- Responsável legal
- Diagnósticos
- Observações clínicas

---

### Prontuário
Funções:
- Evolução clínica
- Histórico terapêutico
- Anamnese
- Sessões
- Observações
- Arquivos anexos
- Área protegida

Regras:
- Somente profissionais autorizados acessam
- Histórico organizado por data
- Possibilidade de anexar PDFs

---

### Agenda
Funções:
- Calendário
- Visualização diária
- Visualização semanal
- Sessões
- Confirmações
- Cancelamentos
- Horários bloqueados
- Agenda individual por psicólogo

---

### Psicólogos
Funções:
- Cadastro
- CRP
- Especialidades
- Agenda individual
- Controle de atendimentos

Campos:
- Nome
- CRP
- Especialidade
- Telefone
- E-mail

---

### Financeiro
Funções:
- Entradas
- Saídas
- Relatórios
- Comissões
- Convênios
- Gráficos financeiros

---

### Avaliação Neuropsicológica
Funções:
- Cadastro de testes
- Escalas
- Resultados
- Geração de laudos
- PDFs
- Histórico avaliativo

Testes possíveis:
- WISC
- WAIS
- BPA
- BFP
- Rorschach
- Rey
- TDAH
- Escalas comportamentais

---

### Configurações
Funções:
- Usuários
- Permissões
- Dados da clínica
- Segurança
- Preferências

---

# NÍVEIS DE ACESSO

## Administrador
Acesso total.

## Psicólogo
- Pacientes
- Agenda
- Prontuários

## Recepção
- Agenda
- Cadastro
- Confirmações

---

# ESTRUTURA DE PASTAS

src/
│
├── components/
├── pages/
├── layouts/
├── services/
├── hooks/
├── contexts/
├── routes/
├── utils/
├── styles/
├── types/
├── data/
├── assets/

---

# PADRÕES IMPORTANTES

## Código
- Código limpo
- Componentização
- Reutilização
- Responsividade
- Tipagem forte
- Organização escalável

## React
- Usar hooks
- Evitar código duplicado
- Componentes reutilizáveis
- React Router

## Tailwind
- Interface premium
- Responsividade mobile-first
- Classes organizadas

---

# REGRAS IMPORTANTES PARA O CODEX

- Nunca quebrar imports existentes
- Sempre analisar dependências antes de alterar arquivos
- Preservar funcionalidades existentes
- Corrigir automaticamente erros encontrados
- Explicar alterações importantes
- Manter padrão visual consistente
- Sempre gerar código completo
- Evitar duplicação de componentes
- Criar componentes reutilizáveis

---

# MÓDULO DE ASSINATURA DIGITAL

## Documentos suportados
| Tipo                       | Quem pode assinar              |
|----------------------------|-------------------------------|
| Declaração de Comparecimento | Recepção, Admin               |
| Atestado                   | Psicólogo, Psiquiatra, Admin  |
| Laudo Psicológico          | Psicólogo, Admin              |
| Parecer Psicológico        | Psicólogo, Psiquiatra, Admin  |
| Relatório de Evolução      | Psicólogo, Psiquiatra, Admin  |

## Métodos de assinatura
- **OTP por e-mail** — código de 6 dígitos, válido 10 min, nível Avançado
- **Gov.br** — OAuth 2.0 PKCE, nível Avançado/Qualificado (nível Prata ou Ouro)

## Validade legal
- Lei 14.063/2020 — Assinatura Eletrônica Avançada
- Resolução CFP nº 01/2009 — Prontuários eletrônicos
- Hash SHA-256 do conteúdo + log de auditoria imutável
- QR Code de validação pública (sem login)

## Estrutura de arquivos
```
supabase/migrations/20260526_digital_signatures.sql
src/
├── utils/cryptoUtils.js
├── utils/documentTemplates.js
├── services/signatureService.js
├── services/govbrService.js
├── services/documentService.js
├── hooks/useDocuments.js
├── hooks/useSignature.js
├── components/documents/
│   ├── SignatureModal.jsx
│   ├── SignatureStatusBadge.jsx
│   ├── DocumentGenerator.jsx
│   └── DocumentList.jsx
├── pages/Documentos.jsx
├── pages/ValidarDocumento.jsx     (/validar/:hash — rota PÚBLICA)
├── pages/GovBrCallback.jsx        (/govbr/callback — rota PÚBLICA)
└── routes/documentosRoutes.jsx    (instruções de integração)
api/govbr/token.js                 (Vercel serverless — mantém client_secret)
```

## Variáveis de ambiente
```
VITE_GOVBR_CLIENT_ID=         (opcional — deixar vazio para usar só OTP)
VITE_GOVBR_REDIRECT_URI=      (ex: https://seudominio.com/govbr/callback)
GOVBR_CLIENT_SECRET=          (APENAS no servidor Vercel — nunca no .env local)
```

---

# FUNCIONALIDADES FUTURAS

- Telemedicina
- Integração WhatsApp
- Emissão de recibos
- IA para auxílio clínico
- Dashboard avançado
- Aplicativo mobile

---

# OBJETIVO FINAL

Criar um sistema clínico robusto, moderno, profissional e escalável capaz de gerenciar toda a operação da clínica Equilibrium.