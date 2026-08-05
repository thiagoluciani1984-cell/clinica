import { supabase } from '../lib/supabaseClient.js';
import { sha256, hashDocumento, hashAssinatura, generateOTP } from '../utils/cryptoUtils.js';

export const signatureService = {

  // ── DOCUMENTOS ──────────────────────────────────────────────

  async criarDocumento({ tipo, titulo, conteudoHtml, pacienteId, profissionalId, geradoPor, templateId, metadata = {} }) {
    const hashConteudo = await hashDocumento(conteudoHtml, { tipo, titulo });

    const { data, error } = await supabase
      .from('documentos')
      .insert({
        template_id:      templateId,
        tipo,
        titulo,
        conteudo_html:    conteudoHtml,
        paciente_id:      pacienteId,
        profissional_id:  profissionalId,
        gerado_por:       geradoPor.id,
        gerado_por_nome:  geradoPor.nome,
        gerado_por_papel: geradoPor.papel,
        hash_conteudo:    hashConteudo,
        status:           'rascunho',
        metadata,
      })
      .select()
      .single();

    if (error) throw error;

    await this.registrarAuditoria({
      documentoId: data.id,
      acao:        'documento_criado',
      atorId:      geradoPor.id,
      atorNome:    geradoPor.nome,
      detalhes:    { tipo, titulo },
    });

    return data;
  },

  async buscarDocumentos({ geradoPor, pacienteId, tipo, status } = {}) {
    let query = supabase
      .from('documentos')
      .select('*, assinaturas_documentos(id, signatario_nome, signatario_papel, status, assinado_em, metodo)')
      .order('criado_em', { ascending: false });

    if (geradoPor)  query = query.eq('gerado_por', geradoPor);
    if (pacienteId) query = query.eq('paciente_id', pacienteId);
    if (tipo)       query = query.eq('tipo', tipo);
    if (status)     query = query.eq('status', status);

    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  },

  async buscarDocumento(id) {
    const { data, error } = await supabase
      .from('documentos')
      .select('*, assinaturas_documentos(*)')
      .eq('id', id)
      .single();
    if (error) throw error;
    return data;
  },

  async cancelarDocumento(id, usuarioId) {
    const { error } = await supabase
      .from('documentos')
      .update({ status: 'cancelado' })
      .eq('id', id)
      .eq('gerado_por', usuarioId)
      .eq('status', 'rascunho');
    if (error) throw error;
    await this.registrarAuditoria({ documentoId: id, acao: 'documento_cancelado', atorId: usuarioId });
  },

  // ── ASSINATURAS ─────────────────────────────────────────────

  async solicitarAssinatura({ documentoId, signatario, metodo = 'otp_email' }) {
    const doc = await this.buscarDocumento(documentoId);
    if (!doc)                    throw new Error('Documento não encontrado');
    if (doc.status === 'assinado')  throw new Error('Documento já assinado');
    if (doc.status === 'cancelado') throw new Error('Documento cancelado');

    const { data: assinatura, error } = await supabase
      .from('assinaturas_documentos')
      .insert({
        documento_id:     documentoId,
        signatario_id:    signatario.id,
        signatario_nome:  signatario.nome,
        signatario_papel: signatario.papel,
        signatario_cpf:   signatario.cpf,
        metodo,
        status:           'pendente',
        hash_documento:   doc.hash_conteudo,
      })
      .select()
      .single();

    if (error) throw error;

    await supabase.from('documentos').update({ status: 'aguardando_assinatura' }).eq('id', documentoId);
    await this.registrarAuditoria({
      documentoId,
      assinaturaId: assinatura.id,
      acao:     'assinatura_solicitada',
      atorId:   signatario.id,
      atorNome: signatario.nome,
      detalhes: { metodo },
    });

    return assinatura;
  },

  // ── OTP ─────────────────────────────────────────────────────

  async enviarOTP(assinaturaId, email) {
    const otp     = generateOTP(6);
    const otpHash = await sha256(otp);
    const expiraEm = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    await supabase.from('otps_assinatura')
      .update({ utilizado: true })
      .eq('assinatura_id', assinaturaId)
      .eq('utilizado', false);

    await supabase.from('otps_assinatura').insert({
      assinatura_id: assinaturaId,
      otp_hash:      otpHash,
      expira_em:     expiraEm,
    });

    if (import.meta.env.DEV) {
      console.info(`[DEV] OTP para ${email}: ${otp}`);
    } else {
      await supabase.functions.invoke('enviar-otp-assinatura', {
        body: { email, otp, expiraEm },
      });
    }

    await this.registrarAuditoria({
      assinaturaId,
      acao:    'otp_enviado',
      detalhes: { email: email.replace(/(.{2}).*(@.*)/, '$1***$2') },
    });

    return import.meta.env.DEV ? otp : null;
  },

  async verificarOTP(assinaturaId, otpDigitado) {
    const otpHash = await sha256(otpDigitado);

    const { data: otps } = await supabase
      .from('otps_assinatura')
      .select('*')
      .eq('assinatura_id', assinaturaId)
      .eq('utilizado', false)
      .gte('expira_em', new Date().toISOString())
      .order('criado_em', { ascending: false })
      .limit(1);

    const otp = otps?.[0];
    if (!otp)              throw new Error('OTP expirado ou não encontrado. Solicite um novo.');
    if (otp.otp_hash !== otpHash) throw new Error('Código incorreto.');

    await supabase.from('otps_assinatura').update({ utilizado: true }).eq('id', otp.id);
    await this.registrarAuditoria({ assinaturaId, acao: 'otp_verificado' });
    return true;
  },

  // ── CONFIRMAR ───────────────────────────────────────────────

  async confirmarAssinatura({ assinaturaId, signatarioId, metadados = {} }) {
    const { data: assinatura } = await supabase
      .from('assinaturas_documentos')
      .select('*, documentos(*)')
      .eq('id', assinaturaId)
      .single();

    if (!assinatura)                    throw new Error('Assinatura não encontrada');
    if (assinatura.status !== 'pendente') throw new Error('Esta assinatura já foi processada');

    const agora   = new Date().toISOString();
    const hashAss = await hashAssinatura(assinatura.hash_documento, signatarioId, agora);

    const { error } = await supabase
      .from('assinaturas_documentos')
      .update({
        status:           'assinado',
        assinado_em:      agora,
        otp_verificado:   metadados.otpVerificado || false,
        govbr_sub:        metadados.govbrSub,
        govbr_nivel:      metadados.govbrNivel,
        info_certificado: metadados.infoCertificado || {},
        hash_assinatura:  hashAss,
        ip_endereco:      metadados.ip,
        user_agent:       navigator.userAgent,
      })
      .eq('id', assinaturaId);

    if (error) throw error;

    await supabase.from('documentos')
      .update({ status: 'assinado' })
      .eq('id', assinatura.documento_id);

    await this.registrarAuditoria({
      documentoId:  assinatura.documento_id,
      assinaturaId,
      acao:    'documento_assinado',
      atorId:  signatarioId,
      atorNome: assinatura.signatario_nome,
      detalhes: { metodo: assinatura.metodo, nivel: metadados.govbrNivel },
    });

    return { hashAssinatura: hashAss, assinadoEm: agora };
  },

  // ── VALIDAÇÃO PÚBLICA ────────────────────────────────────────

  async validarPorHash(hash) {
    const { data, error } = await supabase.rpc('validar_documento', { p_hash: hash });
    if (error) throw error;
    return data?.[0] || null;
  },

  // ── AUDITORIA ────────────────────────────────────────────────

  async registrarAuditoria({ documentoId, assinaturaId, acao, atorId, atorNome, detalhes = {} }) {
    await supabase.from('auditoria_assinaturas').insert({
      documento_id:  documentoId,
      assinatura_id: assinaturaId,
      acao,
      ator_id:   atorId,
      ator_nome: atorNome,
      detalhes,
    });
  },

  async buscarAuditoria(documentoId) {
    const { data, error } = await supabase
      .from('auditoria_assinaturas')
      .select('*')
      .eq('documento_id', documentoId)
      .order('criado_em', { ascending: true });
    if (error) throw error;
    return data || [];
  },
};
