-- ============================================================
-- MÓDULO: ASSINATURA DIGITAL — Clínica Equilibrium
-- Validade: Assinatura Eletrônica Avançada (Lei 14.063/2020)
-- Aplicar no painel Supabase: SQL Editor → New Query
-- ============================================================

-- Templates de documentos
CREATE TABLE IF NOT EXISTS document_templates (
  id        UUID    PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo      TEXT    NOT NULL,
  nome      TEXT    NOT NULL,
  conteudo  TEXT    NOT NULL,
  papeis    TEXT[]  NOT NULL DEFAULT '{}',
  ativo     BOOLEAN DEFAULT TRUE,
  criado_em TIMESTAMPTZ DEFAULT NOW()
);

-- Documentos gerados
CREATE TABLE IF NOT EXISTS documentos (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id      UUID REFERENCES document_templates(id),
  tipo             TEXT NOT NULL,
  titulo           TEXT NOT NULL,
  conteudo_html    TEXT NOT NULL,
  paciente_id      UUID,
  profissional_id  UUID,
  gerado_por       UUID NOT NULL,
  gerado_por_nome  TEXT NOT NULL,
  gerado_por_papel TEXT NOT NULL,
  hash_conteudo    TEXT NOT NULL,
  status           TEXT DEFAULT 'rascunho'
    CHECK (status IN ('rascunho','aguardando_assinatura','assinado','cancelado')),
  pdf_url          TEXT,
  pdf_assinado_url TEXT,
  metadata         JSONB DEFAULT '{}',
  criado_em        TIMESTAMPTZ DEFAULT NOW(),
  atualizado_em    TIMESTAMPTZ DEFAULT NOW()
);

-- Assinaturas
CREATE TABLE IF NOT EXISTS assinaturas_documentos (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  documento_id     UUID REFERENCES documentos(id) ON DELETE CASCADE NOT NULL,
  signatario_id    UUID NOT NULL,
  signatario_nome  TEXT NOT NULL,
  signatario_papel TEXT NOT NULL,
  signatario_cpf   TEXT,
  metodo           TEXT NOT NULL
    CHECK (metodo IN ('govbr','otp_email','otp_sms','certificado')),
  status           TEXT DEFAULT 'pendente'
    CHECK (status IN ('pendente','assinado','rejeitado')),
  assinado_em      TIMESTAMPTZ,
  ip_endereco      TEXT,
  user_agent       TEXT,
  govbr_sub        TEXT,
  govbr_nivel      TEXT,
  otp_verificado   BOOLEAN DEFAULT FALSE,
  hash_documento   TEXT NOT NULL,
  hash_assinatura  TEXT,
  info_certificado JSONB DEFAULT '{}',
  criado_em        TIMESTAMPTZ DEFAULT NOW()
);

-- Log de auditoria imutável
CREATE TABLE IF NOT EXISTS auditoria_assinaturas (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  documento_id  UUID,
  assinatura_id UUID,
  acao          TEXT NOT NULL,
  ator_id       UUID,
  ator_nome     TEXT,
  ip_endereco   TEXT,
  user_agent    TEXT,
  detalhes      JSONB DEFAULT '{}',
  criado_em     TIMESTAMPTZ DEFAULT NOW()
);

-- OTPs temporários
CREATE TABLE IF NOT EXISTS otps_assinatura (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assinatura_id UUID REFERENCES assinaturas_documentos(id) ON DELETE CASCADE,
  otp_hash      TEXT NOT NULL,
  expira_em     TIMESTAMPTZ NOT NULL,
  utilizado     BOOLEAN DEFAULT FALSE,
  criado_em     TIMESTAMPTZ DEFAULT NOW()
);

-- ── ÍNDICES ─────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_documentos_paciente   ON documentos(paciente_id);
CREATE INDEX IF NOT EXISTS idx_documentos_gerado_por ON documentos(gerado_por);
CREATE INDEX IF NOT EXISTS idx_documentos_status     ON documentos(status);
CREATE INDEX IF NOT EXISTS idx_documentos_hash       ON documentos(hash_conteudo);
CREATE INDEX IF NOT EXISTS idx_assinaturas_documento ON assinaturas_documentos(documento_id);
CREATE INDEX IF NOT EXISTS idx_assinaturas_status    ON assinaturas_documentos(status);
CREATE INDEX IF NOT EXISTS idx_auditoria_documento   ON auditoria_assinaturas(documento_id);
CREATE INDEX IF NOT EXISTS idx_otps_assinatura       ON otps_assinatura(assinatura_id);

-- ── TRIGGER updated_at ──────────────────────────────────────
CREATE OR REPLACE FUNCTION fn_update_timestamp()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.atualizado_em = NOW(); RETURN NEW; END;
$$;

DROP TRIGGER IF EXISTS trg_documentos_updated ON documentos;
CREATE TRIGGER trg_documentos_updated
  BEFORE UPDATE ON documentos
  FOR EACH ROW EXECUTE FUNCTION fn_update_timestamp();

-- ── RLS ─────────────────────────────────────────────────────
ALTER TABLE document_templates     ENABLE ROW LEVEL SECURITY;
ALTER TABLE documentos             ENABLE ROW LEVEL SECURITY;
ALTER TABLE assinaturas_documentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE auditoria_assinaturas  ENABLE ROW LEVEL SECURITY;
ALTER TABLE otps_assinatura        ENABLE ROW LEVEL SECURITY;

-- Templates
CREATE POLICY "templates_leitura" ON document_templates FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "templates_admin"   ON document_templates FOR ALL    TO authenticated
  USING ((auth.jwt() ->> 'role') = 'admin');

-- Documentos
CREATE POLICY "documentos_proprio" ON documentos FOR SELECT TO authenticated
  USING (gerado_por = auth.uid() OR (auth.jwt() ->> 'role') = 'admin');
CREATE POLICY "documentos_inserir" ON documentos FOR INSERT TO authenticated
  WITH CHECK (gerado_por = auth.uid());
CREATE POLICY "documentos_atualizar" ON documentos FOR UPDATE TO authenticated
  USING (gerado_por = auth.uid() AND status = 'rascunho'
         OR (auth.jwt() ->> 'role') = 'admin');

-- Assinaturas
CREATE POLICY "assinaturas_proprio" ON assinaturas_documentos FOR SELECT TO authenticated
  USING (signatario_id = auth.uid() OR (auth.jwt() ->> 'role') = 'admin');
CREATE POLICY "assinaturas_inserir" ON assinaturas_documentos FOR INSERT TO authenticated
  WITH CHECK (TRUE);
CREATE POLICY "assinaturas_atualizar" ON assinaturas_documentos FOR UPDATE TO authenticated
  USING (signatario_id = auth.uid());

-- Auditoria: somente leitura para admin
CREATE POLICY "auditoria_leitura" ON auditoria_assinaturas FOR SELECT TO authenticated
  USING ((auth.jwt() ->> 'role') = 'admin');

-- OTPs
CREATE POLICY "otps_proprio" ON otps_assinatura FOR ALL TO authenticated
  USING (assinatura_id IN (
    SELECT id FROM assinaturas_documentos WHERE signatario_id = auth.uid()
  ));

-- ── RPC PÚBLICA (validação por QR Code, sem auth) ───────────
CREATE OR REPLACE FUNCTION validar_documento(p_hash TEXT)
RETURNS TABLE (
  documento_id    UUID,
  titulo          TEXT,
  tipo            TEXT,
  status          TEXT,
  gerado_por_nome TEXT,
  criado_em       TIMESTAMPTZ,
  assinado_em     TIMESTAMPTZ,
  signatario_nome TEXT,
  metodo          TEXT
)
LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  RETURN QUERY
    SELECT d.id, d.titulo, d.tipo, d.status, d.gerado_por_nome, d.criado_em,
           a.assinado_em, a.signatario_nome, a.metodo
    FROM documentos d
    LEFT JOIN assinaturas_documentos a
      ON a.documento_id = d.id AND a.status = 'assinado'
    WHERE d.hash_conteudo = p_hash
    LIMIT 1;
END;
$$;

-- ── TEMPLATES PADRÃO ────────────────────────────────────────
INSERT INTO document_templates (tipo, nome, conteudo, papeis) VALUES

('declaracao_comparecimento', 'Declaração de Comparecimento',
'<div class="doc-body">
  <h2>DECLARAÇÃO DE COMPARECIMENTO</h2>
  <p>Declaramos que o(a) paciente <strong>{{paciente_nome}}</strong>, portador(a) do CPF <strong>{{paciente_cpf}}</strong>,
  compareceu a esta clínica no dia <strong>{{data_consulta}}</strong>,
  no horário de <strong>{{hora_inicio}}</strong> às <strong>{{hora_fim}}</strong>,
  para atendimento {{tipo_atendimento}}.</p>
  <p>Por ser expressão da verdade, firmamos a presente declaração.</p>
  <p>{{cidade}}, {{data_emissao}}</p>
  <div class="assinatura">
    <p>_______________________________________</p>
    <p><strong>{{signatario_nome}}</strong></p>
    <p>{{signatario_cargo}} — Clínica Equilibrium</p>
  </div>
</div>',
ARRAY['admin','recepcao']),

('atestado', 'Atestado de Acompanhamento Psicológico',
'<div class="doc-body">
  <h2>ATESTADO</h2>
  <p>Atesto que o(a) paciente <strong>{{paciente_nome}}</strong>, CPF <strong>{{paciente_cpf}}</strong>,
  encontra-se em acompanhamento psicológico regular nesta clínica desde <strong>{{data_inicio_tratamento}}</strong>.</p>
  <p>{{observacoes}}</p>
  <p>{{cidade}}, {{data_emissao}}</p>
  <div class="assinatura">
    <p>_______________________________________</p>
    <p><strong>{{signatario_nome}}</strong></p>
    <p>{{signatario_registro}} — CRP {{signatario_crp}}</p>
  </div>
</div>',
ARRAY['admin','psicologo','psiquiatra']),

('laudo', 'Laudo Psicológico',
'<div class="doc-body">
  <h2>LAUDO PSICOLÓGICO</h2>
  <div class="secao"><strong>IDENTIFICAÇÃO</strong>
    <p>{{paciente_nome}} — CPF {{paciente_cpf}} — Nascimento: {{paciente_nascimento}}</p>
  </div>
  <div class="secao"><strong>MOTIVO DA AVALIAÇÃO</strong><p>{{motivo_avaliacao}}</p></div>
  <div class="secao"><strong>PROCEDIMENTOS</strong><p>{{procedimentos}}</p></div>
  <div class="secao"><strong>ANÁLISE E RESULTADOS</strong><p>{{analise_resultados}}</p></div>
  <div class="secao"><strong>CONCLUSÃO</strong><p>{{conclusao}}</p></div>
  <p>{{cidade}}, {{data_emissao}}</p>
  <div class="assinatura">
    <p>_______________________________________</p>
    <p><strong>{{signatario_nome}}</strong> — CRP {{signatario_crp}}</p>
  </div>
</div>',
ARRAY['admin','psicologo']),

('parecer', 'Parecer Psicológico',
'<div class="doc-body">
  <h2>PARECER PSICOLÓGICO</h2>
  <p>Ref.: {{paciente_nome}} — CPF {{paciente_cpf}}</p>
  <div class="secao"><strong>CONSIDERAÇÕES</strong><p>{{consideracoes}}</p></div>
  <div class="secao"><strong>PARECER</strong><p>{{parecer_texto}}</p></div>
  <p>{{cidade}}, {{data_emissao}}</p>
  <div class="assinatura">
    <p>_______________________________________</p>
    <p><strong>{{signatario_nome}}</strong> — CRP {{signatario_crp}}</p>
  </div>
</div>',
ARRAY['admin','psicologo','psiquiatra']),

('relatorio', 'Relatório de Evolução Terapêutica',
'<div class="doc-body">
  <h2>RELATÓRIO DE EVOLUÇÃO TERAPÊUTICA</h2>
  <p>Paciente: <strong>{{paciente_nome}}</strong> | Período: <strong>{{periodo}}</strong></p>
  <div class="secao"><strong>EVOLUÇÃO CLÍNICA</strong><p>{{evolucao_clinica}}</p></div>
  <div class="secao"><strong>OBJETIVOS TERAPÊUTICOS</strong><p>{{objetivos}}</p></div>
  <div class="secao"><strong>INTERVENÇÕES REALIZADAS</strong><p>{{intervencoes}}</p></div>
  <div class="secao"><strong>PROGNÓSTICO</strong><p>{{prognostico}}</p></div>
  <p>{{cidade}}, {{data_emissao}}</p>
  <div class="assinatura">
    <p>_______________________________________</p>
    <p><strong>{{signatario_nome}}</strong> — CRP {{signatario_crp}}</p>
  </div>
</div>',
ARRAY['admin','psicologo','psiquiatra'])

ON CONFLICT DO NOTHING;
