# ROADMAP - SISTEMA EQUILIBRIUM

## LISTA DE PRIORIDADES OPERACIONAIS
- [x] Validar lint e build antes de novas alteracoes
- [x] Fortalecer fluxo publico de horarios disponiveis
- [x] Criar RPC segura para solicitacoes de horario
- [x] Criar lista de prioridades em docs/priorities.md
- [x] Revisar scripts Supabase publicos e dependencias entre SQLs
- [x] Melhorar rotina da recepcao nas solicitacoes publicas
- [x] Implementar controle de convenios no financeiro
- [x] Fazer auditoria geral do sistema
- [x] Implementar comissoes por profissional
- [x] Iniciar modulo de avaliacao neuropsicologica

## PRIORIDADE ATUAL
- [x] Corrigir imports quebrados
- [x] Corrigir erros do Vite
- [ ] Organizar estrutura do projeto
- [x] Revisar dependências
- [x] Padronizar componentes
- [x] Melhorar responsividade

---

# AUTENTICAÇÃO
- [x] Implementar login
- [x] Implementar recuperação de senha
- [x] Criar controle de permissões
- [x] Integrar Supabase Auth

---

# LAYOUT
- [x] Criar sidebar premium
- [x] Criar navbar
- [x] Criar dashboard moderno
- [ ] Implementar dark mode
- [x] Melhorar experiência mobile

---

# DASHBOARD
- [x] Cards de métricas
- [x] Agenda resumida
- [x] Indicadores financeiros
- [x] Próximos atendimentos
- [x] Estatísticas rápidas

---

# PACIENTES
- [x] CRUD de pacientes
- [x] Cadastro completo
- [x] Busca e filtros
- [x] Upload de documentos
- [x] Histórico clínico
- [x] Responsáveis
- [x] Convênios

---

# PRONTUÁRIO
- [x] Evolução clínica
- [x] Histórico terapêutico
- [x] Anamnese
- [x] Sessões
- [x] Upload de PDFs
- [x] Proteção de acesso

---

# AGENDA
- [x] Calendário semanal
- [x] Calendário diário
- [x] Agendamentos
- [x] Cancelamentos
- [x] Horários bloqueados
- [x] Agenda por profissional

---

# PSICÓLOGOS
- [x] Cadastro de psicólogos
- [x] Especialidades
- [x] Agenda individual
- [x] Controle de atendimentos

---

# FINANCEIRO
- [x] Entradas
- [x] Saídas
- [x] Relatórios
- [x] Gráficos
- [x] Controle de convênios
- [x] Comissões

---

# AVALIAÇÃO NEUROPSICOLÓGICA
- [ ] Cadastro de testes
- [ ] Escalas
- [ ] Resultados
- [ ] Laudos
- [ ] Exportação PDF

---

# BANCO DE DADOS
- [x] Estruturar tabelas Supabase
- [x] Relacionamentos
- [x] Segurança RLS
- [x] Políticas de acesso
- [x] RPC pública de horários disponíveis

---

# ASSINATURA DIGITAL (módulo implementado)

## Banco de Dados
- [x] Tabela `document_templates` — templates HTML por tipo de documento
- [x] Tabela `documentos` — documentos gerados com hash SHA-256
- [x] Tabela `assinaturas_documentos` — registro de assinaturas com método e timestamp
- [x] Tabela `auditoria_assinaturas` — log imutável de todas as ações
- [x] Tabela `otps_assinatura` — OTPs temporários (expiram em 10 min)
- [x] RPC pública `validar_documento` — validação por hash sem autenticação
- [x] RLS configurado em todas as tabelas
- [x] 5 templates padrão inseridos (declaração, atestado, laudo, parecer, relatório)

## Serviços
- [x] `signatureService.js` — criação, assinatura e auditoria de documentos
- [x] `govbrService.js` — OAuth 2.0 PKCE para autenticação Gov.br
- [x] `documentService.js` — geração de HTML, impressão, QR Code
- [x] `cryptoUtils.js` — SHA-256, OTP, PKCE (Web Crypto API nativa)
- [x] `documentTemplates.js` — tipos, substituição de variáveis, estilos PDF

## Componentes e Páginas
- [x] `SignatureModal.jsx` — fluxo de assinatura (Gov.br ou OTP)
- [x] `SignatureStatusBadge.jsx` — badges de status e método
- [x] `DocumentGenerator.jsx` — gerador de documentos com campos por tipo
- [x] `DocumentList.jsx` — listagem com filtros e ações
- [x] `Documentos.jsx` — página principal do módulo
- [x] `ValidarDocumento.jsx` — página pública de validação por QR Code
- [x] `GovBrCallback.jsx` — callback OAuth Gov.br
- [x] `api/govbr/token.js` — serverless function (mantém client_secret seguro)

## Papéis e Permissões
- [x] Recepcionistas: geram e assinam Declarações de Comparecimento
- [x] Psicólogos/Psiquiatras: geram e assinam Laudos, Pareceres, Relatórios, Atestados
- [x] Administradores: acesso total a todos os tipos

## Validade Legal
- [x] Assinatura via OTP e-mail — nível Avançado (Lei 14.063/2020)
- [x] Assinatura via Gov.br — nível Avançado/Qualificado
- [x] Hash SHA-256 do conteúdo — integridade garantida
- [x] Log de auditoria imutável — rastreabilidade completa
- [x] QR Code de validação pública — verificação sem login

## Pendente (próximos passos)
- [ ] Configurar Supabase Edge Function `enviar-otp-assinatura` (envio de e-mail)
- [ ] Registrar app no Gov.br e preencher variáveis de ambiente
- [ ] Adicionar rota `/documentos` no arquivo de rotas do app
- [ ] Adicionar item "Documentos" na sidebar
- [ ] Integrar `<Documentos />` passando `usuarioAtual`, `pacientes` e `config`
- [ ] Testar fluxo completo OTP → assinar → validar QR Code

---

# MELHORIAS FUTURAS
- [ ] Telemedicina
- [ ] Integração WhatsApp
- [ ] Aplicativo mobile
- [ ] IA para auxílio clínico

---

# REGRAS IMPORTANTES

- Sempre preservar funcionalidades existentes
- Nunca quebrar imports
- Analisar dependências antes de alterar arquivos
- Manter padrão visual premium
- Criar componentes reutilizáveis
- Priorizar responsividade
- Corrigir erros automaticamente
