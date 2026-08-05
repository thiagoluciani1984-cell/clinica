import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { signatureService } from '../services/signatureService.js';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

const GREEN = '#2d9e6b';
const DARK  = '#1a2e3b';

const METODO_LABEL = {
  govbr:       '🏛️ Gov.br',
  otp_email:   '📧 E-mail OTP',
  otp_sms:     '📱 SMS OTP',
  certificado: '🔐 Certificado Digital',
};

const STATUS_CONFIG = {
  assinado:  { cor: '#16a34a', bg: '#dcfce7', icone: '✅', label: 'Documento Autêntico' },
  rascunho:  { cor: '#ca8a04', bg: '#fef9c3', icone: '📝', label: 'Rascunho — Sem Assinatura' },
  aguardando_assinatura: { cor: '#d97706', bg: '#fef3c7', icone: '⏳', label: 'Aguardando Assinatura' },
  cancelado: { cor: '#dc2626', bg: '#fee2e2', icone: '❌', label: 'Documento Cancelado' },
};

export default function ValidarDocumento() {
  const { hash } = useParams();
  const [resultado, setResultado] = useState(null);
  const [loading,   setLoading]   = useState(true);
  const [erro,      setErro]      = useState(null);

  useEffect(() => {
    if (!hash) { setErro('Hash não informado.'); setLoading(false); return; }
    signatureService.validarPorHash(hash)
      .then(data => { setResultado(data); setLoading(false); })
      .catch(e   => { setErro(e.message); setLoading(false); });
  }, [hash]);

  const fmt = (iso) => iso
    ? format(new Date(iso), "dd 'de' MMMM 'de' yyyy 'às' HH:mm", { locale: ptBR })
    : null;

  return (
    <div style={{
      minHeight: '100vh', background: '#f0f4f8',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: '2rem', fontFamily: "'Segoe UI', system-ui, sans-serif",
    }}>
      <div style={{ width: '100%', maxWidth: '540px' }}>

        {/* Logo / Cabeçalho */}
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <div style={{
            width: '56px', height: '56px', borderRadius: '14px',
            background: `linear-gradient(135deg,${GREEN},#1a7a52)`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '1.8rem', margin: '0 auto 0.75rem',
          }}>
            🧠
          </div>
          <div style={{ fontWeight: '800', fontSize: '1.15rem', color: DARK }}>
            Clínica Equilibrium
          </div>
          <div style={{ fontSize: '0.82rem', color: '#64748b', marginTop: '0.25rem' }}>
            Validação de Documento Digital
          </div>
        </div>

        {/* Card principal */}
        <div style={{
          background: 'white', borderRadius: '20px',
          boxShadow: '0 10px 40px rgba(0,0,0,0.1)', overflow: 'hidden',
        }}>

          {loading && (
            <div style={{ padding: '3rem', textAlign: 'center', color: '#94a3b8' }}>
              <div style={{ fontSize: '2rem', marginBottom: '0.75rem' }}>🔍</div>
              Verificando autenticidade do documento...
            </div>
          )}

          {erro && !loading && (
            <div style={{ padding: '2.5rem', textAlign: 'center' }}>
              <div style={{ fontSize: '2.5rem', marginBottom: '0.75rem' }}>⚠️</div>
              <div style={{ fontWeight: '700', color: '#dc2626', marginBottom: '0.5rem' }}>
                Erro ao validar
              </div>
              <div style={{ fontSize: '0.85rem', color: '#64748b' }}>{erro}</div>
            </div>
          )}

          {!loading && !erro && !resultado && (
            <div style={{ padding: '2.5rem', textAlign: 'center' }}>
              <div style={{ fontSize: '2.5rem', marginBottom: '0.75rem' }}>🚫</div>
              <div style={{ fontWeight: '700', color: '#dc2626', marginBottom: '0.5rem', fontSize: '1.05rem' }}>
                Documento não encontrado
              </div>
              <div style={{ fontSize: '0.85rem', color: '#64748b' }}>
                Este hash não corresponde a nenhum documento em nosso sistema.
                O documento pode ter sido adulterado ou o link está incorreto.
              </div>
            </div>
          )}

          {!loading && !erro && resultado && (() => {
            const cfg = STATUS_CONFIG[resultado.status] || STATUS_CONFIG.rascunho;
            return (
              <div>
                {/* Faixa de status */}
                <div style={{
                  padding: '1.25rem 1.75rem',
                  background: cfg.bg,
                  display: 'flex', alignItems: 'center', gap: '0.85rem',
                  borderBottom: '1px solid #f1f5f9',
                }}>
                  <span style={{ fontSize: '2rem' }}>{cfg.icone}</span>
                  <div>
                    <div style={{ fontWeight: '800', color: cfg.cor, fontSize: '1.05rem' }}>
                      {cfg.label}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: cfg.cor + 'bb', marginTop: '0.1rem' }}>
                      Autenticidade verificada pelo Sistema Equilibrium
                    </div>
                  </div>
                </div>

                {/* Dados do documento */}
                <div style={{ padding: '1.5rem 1.75rem' }}>
                  <Linha rotulo="Título" valor={resultado.titulo} />
                  <Linha rotulo="Tipo" valor={resultado.tipo?.replace(/_/g, ' ')} />
                  <Linha rotulo="Emitido por" valor={resultado.gerado_por_nome} />
                  <Linha rotulo="Criado em" valor={fmt(resultado.criado_em)} />

                  {resultado.status === 'assinado' && (
                    <>
                      <Separador />
                      <div style={{
                        fontSize: '0.72rem', fontWeight: '700', color: '#94a3b8',
                        textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.75rem',
                      }}>
                        Assinatura Digital
                      </div>
                      <Linha rotulo="Assinado por"  valor={resultado.signatario_nome} destaque />
                      <Linha rotulo="Assinado em"   valor={fmt(resultado.assinado_em)} />
                      <Linha rotulo="Método"        valor={METODO_LABEL[resultado.metodo] || resultado.metodo} />
                    </>
                  )}

                  <Separador />

                  {/* Hash do documento */}
                  <div style={{ marginTop: '0.5rem' }}>
                    <div style={{
                      fontSize: '0.7rem', fontWeight: '700', color: '#94a3b8',
                      textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.4rem',
                    }}>
                      Hash de Integridade (SHA-256)
                    </div>
                    <div style={{
                      fontFamily: 'monospace', fontSize: '0.72rem', color: '#64748b',
                      background: '#f8fafc', padding: '0.5rem 0.75rem', borderRadius: '8px',
                      wordBreak: 'break-all', lineHeight: 1.5,
                    }}>
                      {hash}
                    </div>
                  </div>
                </div>

                {/* Rodapé legal */}
                <div style={{
                  padding: '1rem 1.75rem',
                  background: '#f8fafc', borderTop: '1px solid #f1f5f9',
                  fontSize: '0.73rem', color: '#94a3b8', lineHeight: 1.6,
                }}>
                  Este documento possui validade jurídica conforme a{' '}
                  <strong>Lei 14.063/2020</strong> (Assinaturas Eletrônicas).
                  O hash de integridade garante que o conteúdo não foi alterado após a emissão.
                </div>
              </div>
            );
          })()}
        </div>

        <div style={{ textAlign: 'center', marginTop: '1.5rem', fontSize: '0.75rem', color: '#94a3b8' }}>
          Sistema Equilibrium — Clínica Equilibrium
        </div>
      </div>
    </div>
  );
}

function Linha({ rotulo, valor, destaque }) {
  return (
    <div style={{
      display: 'flex', justifyContent: 'space-between', alignItems: 'baseline',
      padding: '0.45rem 0', borderBottom: '1px solid #f8fafc', gap: '1rem',
    }}>
      <span style={{ fontSize: '0.78rem', color: '#94a3b8', fontWeight: '600', flexShrink: 0 }}>
        {rotulo}
      </span>
      <span style={{
        fontSize: '0.85rem', color: destaque ? '#16a34a' : DARK,
        fontWeight: destaque ? '700' : '500', textAlign: 'right',
      }}>
        {valor || '—'}
      </span>
    </div>
  );
}

function Separador() {
  return <div style={{ height: '1px', background: '#f1f5f9', margin: '0.75rem 0' }} />;
}
