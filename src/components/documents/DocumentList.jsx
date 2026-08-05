import { useState } from 'react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { SignatureStatusBadge, MetodoBadge } from './SignatureStatusBadge.jsx';
import { SignatureModal }  from './SignatureModal.jsx';
import { documentService } from '../../services/documentService.js';
import { signatureService } from '../../services/signatureService.js';
import { TIPOS_DOCUMENTO } from '../../utils/documentTemplates.js';

const GREEN = '#2d9e6b';
const DARK  = '#1a2e3b';

function AssinaturaRow({ assinatura }) {
  const assinadoEm = assinatura.assinado_em
    ? format(new Date(assinatura.assinado_em), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })
    : null;
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: '0.75rem',
      padding: '0.6rem 0.85rem', background: '#f8fafc',
      borderRadius: '8px', marginTop: '0.4rem',
    }}>
      <span>{assinatura.status === 'assinado' ? '✅' : assinatura.status === 'pendente' ? '⏳' : '❌'}</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: '0.82rem', fontWeight: '600', color: DARK }}>
          {assinatura.signatario_nome}
          <span style={{ color: '#94a3b8', fontWeight: '400' }}> · {assinatura.signatario_papel}</span>
        </div>
        {assinadoEm && <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>Assinado em {assinadoEm}</div>}
      </div>
      {assinatura.metodo && <MetodoBadge metodo={assinatura.metodo} />}
    </div>
  );
}

function DocumentoCard({ doc, usuarioAtual, onAtualizar }) {
  const [expandido,    setExpandido]    = useState(false);
  const [modalAssinar, setModalAssinar] = useState(false);
  const [canceling,    setCanceling]    = useState(false);

  const cfg      = TIPOS_DOCUMENTO[doc.tipo] || {};
  const assinado = doc.status === 'assinado';

  const podeCancelar = doc.status === 'rascunho' &&
    (doc.gerado_por === usuarioAtual.id || usuarioAtual.papel === 'admin');
  const podeAssinar  = ['rascunho', 'aguardando_assinatura'].includes(doc.status) &&
    (doc.gerado_por === usuarioAtual.id || usuarioAtual.papel === 'admin');

  const criadoEm = doc.criado_em
    ? format(new Date(doc.criado_em), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })
    : '—';

  const handleCancelar = async () => {
    if (!confirm('Cancelar este documento? Esta ação não pode ser desfeita.')) return;
    setCanceling(true);
    await signatureService.cancelarDocumento(doc.id, usuarioAtual.id);
    setCanceling(false);
    onAtualizar?.();
  };

  return (
    <div style={{
      background: 'white', borderRadius: '14px',
      boxShadow: '0 1px 10px rgba(0,0,0,0.06)',
      border: `1px solid ${assinado ? '#bbf7d0' : '#f1f5f9'}`,
      overflow: 'hidden',
    }}>
      <div onClick={() => setExpandido(v => !v)}
        style={{ padding: '1rem 1.25rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
        <div style={{
          width: '40px', height: '40px', borderRadius: '10px',
          background: '#f0fdf4', display: 'flex', alignItems: 'center',
          justifyContent: 'center', fontSize: '1.2rem', flexShrink: 0,
        }}>{cfg.icone || '📄'}</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{
            fontWeight: '700', color: DARK, fontSize: '0.9rem',
            whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
          }}>{doc.titulo}</div>
          <div style={{ fontSize: '0.73rem', color: '#94a3b8', marginTop: '0.15rem' }}>
            {cfg.label || doc.tipo} · {criadoEm} · {doc.gerado_por_nome}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexShrink: 0 }}>
          <SignatureStatusBadge status={doc.status} sm />
          <span style={{ color: '#94a3b8', fontSize: '0.8rem' }}>{expandido ? '▲' : '▼'}</span>
        </div>
      </div>

      {expandido && (
        <div style={{ padding: '0 1.25rem 1.25rem', borderTop: '1px solid #f1f5f9' }}>
          {doc.assinaturas_documentos?.length > 0 && (
            <div style={{ marginTop: '0.85rem' }}>
              <div style={{
                fontSize: '0.72rem', fontWeight: '700', color: '#94a3b8',
                textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.4rem',
              }}>Assinaturas</div>
              {doc.assinaturas_documentos.map(a => <AssinaturaRow key={a.id} assinatura={a} />)}
            </div>
          )}

          <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem', flexWrap: 'wrap' }}>
            {[
              { label: '🖨️ Imprimir / PDF', onClick: () => documentService.imprimirDocumento(doc.conteudo_html) },
              podeAssinar && { label: '✍️ Assinar', onClick: () => setModalAssinar(true) },
              podeCancelar && { label: '🗑️ Cancelar', onClick: handleCancelar, danger: true, disabled: canceling },
            ].filter(Boolean).map((b, i) => (
              <button key={i} onClick={b.onClick} disabled={b.disabled} style={{
                padding: '0.4rem 0.8rem', borderRadius: '8px', border: 'none',
                background: b.danger ? '#fef2f2' : '#f1f5f9',
                color: b.danger ? '#dc2626' : '#374151',
                fontWeight: '600', fontSize: '0.78rem', cursor: b.disabled ? 'not-allowed' : 'pointer',
                fontFamily: 'inherit',
              }}>{b.label}</button>
            ))}
            <a href={`/validar/${doc.hash_conteudo}`} target="_blank" rel="noopener noreferrer"
              style={{
                padding: '0.4rem 0.8rem', borderRadius: '8px',
                background: '#f1f5f9', color: '#374151',
                fontWeight: '600', fontSize: '0.78rem', textDecoration: 'none',
              }}>
              🔍 Validar
            </a>
          </div>
        </div>
      )}

      {modalAssinar && (
        <SignatureModal
          documento={doc}
          signatario={{
            id:    usuarioAtual.id,
            nome:  usuarioAtual.nome || usuarioAtual.name,
            papel: usuarioAtual.papel || usuarioAtual.role,
            email: usuarioAtual.email,
            cpf:   usuarioAtual.cpf,
          }}
          onFechar={() => setModalAssinar(false)}
          onSucesso={() => { setModalAssinar(false); onAtualizar?.(); }}
        />
      )}
    </div>
  );
}

export function DocumentList({ documentos, loading, erro, usuarioAtual, onAtualizar }) {
  const [filtroStatus, setFiltroStatus] = useState('');

  const docs = documentos.filter(d => !filtroStatus || d.status === filtroStatus);

  const chip = (label, val) => (
    <button key={val} onClick={() => setFiltroStatus(filtroStatus === val ? '' : val)}
      style={{
        padding: '0.3rem 0.75rem', borderRadius: '20px', border: 'none',
        cursor: 'pointer', fontWeight: '600', fontSize: '0.75rem', fontFamily: 'inherit',
        background: filtroStatus === val ? GREEN : '#f1f5f9',
        color:      filtroStatus === val ? 'white' : '#64748b',
      }}>
      {label}
    </button>
  );

  if (loading) return (
    <div style={{ textAlign: 'center', padding: '3rem', color: '#94a3b8' }}>Carregando documentos...</div>
  );

  if (erro) return (
    <div style={{ background: '#fee2e2', borderRadius: '10px', padding: '1rem', color: '#dc2626', fontSize: '0.85rem' }}>
      ⚠️ {erro}
    </div>
  );

  return (
    <div>
      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
        {chip('Todos', '')}
        {chip('Rascunho', 'rascunho')}
        {chip('Aguardando', 'aguardando_assinatura')}
        {chip('Assinados', 'assinado')}
        {chip('Cancelados', 'cancelado')}
      </div>

      {docs.length === 0 ? (
        <div style={{
          textAlign: 'center', padding: '3rem', color: '#94a3b8',
          background: '#f8fafc', borderRadius: '14px',
        }}>
          <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>📄</div>
          <div>Nenhum documento encontrado</div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {docs.map(doc => (
            <DocumentoCard key={doc.id} doc={doc} usuarioAtual={usuarioAtual} onAtualizar={onAtualizar} />
          ))}
        </div>
      )}
    </div>
  );
}
