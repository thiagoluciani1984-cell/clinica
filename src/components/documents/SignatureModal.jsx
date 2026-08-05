import { useState } from 'react';
import { useSignature } from '../../hooks/useSignature.js';

const GREEN = '#2d9e6b';
const DARK  = '#1a2e3b';

const Btn = ({ children, variant = 'primary', loading, disabled, onClick, style = {} }) => (
  <button onClick={onClick} disabled={disabled || loading} style={{
    padding: '0.65rem 1.3rem', border: 'none', borderRadius: '10px',
    cursor: disabled || loading ? 'not-allowed' : 'pointer',
    fontWeight: '600', fontSize: '0.88rem', fontFamily: 'inherit',
    opacity: disabled || loading ? 0.6 : 1,
    background:
      variant === 'primary' ? `linear-gradient(135deg,${GREEN},#1a7a52)` :
      variant === 'govbr'   ? 'linear-gradient(135deg,#1d4ed8,#1e40af)' :
      '#f1f5f9',
    color: ['primary', 'govbr'].includes(variant) ? 'white' : '#374151',
    ...style,
  }}>
    {loading ? 'Aguarde...' : children}
  </button>
);

function EscolherMetodo({ govbrDisponivel, onEscolher, onCancelar }) {
  return (
    <div>
      <p style={{ color: '#64748b', fontSize: '0.88rem', marginBottom: '1.25rem' }}>
        Escolha como deseja autenticar sua assinatura:
      </p>

      {govbrDisponivel && (
        <OpcaoMetodo
          icone="🏛️" bg="#eff6ff" hoverBg="#dbeafe" borderColor="#1d4ed8"
          titulo="Assinar com Gov.br"
          sub="Assinatura eletrônica avançada — máxima validade legal (Lei 14.063/2020)"
          onClick={() => onEscolher('govbr')}
        />
      )}

      <OpcaoMetodo
        icone="📧" bg="#faf5ff" hoverBg="#f3e8ff" borderColor="#7c3aed"
        titulo="Código por E-mail (OTP)"
        sub="Receba um código de 6 dígitos no seu e-mail — válido por 10 minutos"
        onClick={() => onEscolher('otp_email')}
      />

      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1rem' }}>
        <Btn variant="ghost" onClick={onCancelar}>Cancelar</Btn>
      </div>
    </div>
  );
}

function OpcaoMetodo({ icone, bg, hoverBg, borderColor, titulo, sub, onClick }) {
  const [hover, setHover] = useState(false);
  return (
    <div onClick={onClick}
      onMouseOver={() => setHover(true)}
      onMouseOut={() => setHover(false)}
      style={{
        display: 'flex', alignItems: 'center', gap: '1rem',
        padding: '1rem 1.2rem',
        border: `1.5px solid ${borderColor}33`,
        borderRadius: '12px', cursor: 'pointer',
        background: hover ? hoverBg : bg,
        marginBottom: '0.75rem', transition: 'background 0.15s',
      }}>
      <div style={{
        width: '44px', height: '44px', borderRadius: '10px',
        background: borderColor + '20', display: 'flex',
        alignItems: 'center', justifyContent: 'center',
        fontSize: '1.4rem', flexShrink: 0,
      }}>{icone}</div>
      <div>
        <div style={{ fontWeight: '700', color: DARK, fontSize: '0.9rem' }}>{titulo}</div>
        <div style={{ color: '#64748b', fontSize: '0.75rem', marginTop: '0.2rem' }}>{sub}</div>
      </div>
    </div>
  );
}

function DigitarOTP({ email, onVerificar, onReenviar, onCancelar, otpDevMode, erro }) {
  const [codigo,  setCodigo]  = useState('');
  const [loading, setLoading] = useState(false);
  const [reenviado, setReenviado] = useState(false);

  const handleVerificar = async () => {
    if (codigo.length < 6) return;
    setLoading(true);
    await onVerificar(codigo);
    setLoading(false);
  };

  return (
    <div>
      <div style={{
        background: '#f0fdf4', border: '1px solid #bbf7d0',
        borderRadius: '10px', padding: '0.85rem 1rem', marginBottom: '1.25rem',
        fontSize: '0.85rem', color: '#15803d',
      }}>
        📧 Código enviado para <strong>{email}</strong>
        {otpDevMode && (
          <div style={{ marginTop: '0.4rem', fontFamily: 'monospace', fontSize: '1rem', letterSpacing: '0.15em' }}>
            [DEV] Código: <strong>{otpDevMode}</strong>
          </div>
        )}
      </div>

      <label style={{
        display: 'block', color: '#64748b', fontSize: '0.78rem',
        fontWeight: '600', marginBottom: '0.4rem',
        textTransform: 'uppercase', letterSpacing: '0.05em',
      }}>Código de 6 dígitos</label>

      <input
        type="text" inputMode="numeric" maxLength={6}
        value={codigo}
        onChange={e => setCodigo(e.target.value.replace(/\D/g, ''))}
        placeholder="000000"
        autoFocus
        onKeyDown={e => e.key === 'Enter' && handleVerificar()}
        style={{
          width: '100%', padding: '0.8rem 1rem',
          border: `2px solid ${erro ? '#fca5a5' : '#e2e8f0'}`,
          borderRadius: '10px', fontSize: '1.4rem', fontWeight: '700',
          textAlign: 'center', letterSpacing: '0.3em', outline: 'none',
          fontFamily: 'monospace', background: '#fafbfc',
        }}
        onFocus={e => e.target.style.borderColor = GREEN}
        onBlur={e  => e.target.style.borderColor = erro ? '#fca5a5' : '#e2e8f0'}
      />

      {erro && <p style={{ color: '#dc2626', fontSize: '0.8rem', marginTop: '0.4rem' }}>⚠️ {erro}</p>}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1.2rem' }}>
        <button onClick={async () => { await onReenviar(email); setReenviado(true); }}
          style={{ background: 'none', border: 'none', color: '#7c3aed', fontSize: '0.82rem',
                   cursor: 'pointer', fontFamily: 'inherit', textDecoration: 'underline' }}>
          {reenviado ? 'Reenviado ✓' : 'Reenviar código'}
        </button>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <Btn variant="ghost" onClick={onCancelar}>Cancelar</Btn>
          <Btn onClick={handleVerificar} loading={loading} disabled={codigo.length < 6}>Verificar</Btn>
        </div>
      </div>
    </div>
  );
}

function Confirmar({ signatarioNome, documentoTitulo, onConfirmar, onCancelar, loading }) {
  return (
    <div>
      <div style={{
        background: '#f8fafc', borderRadius: '12px',
        padding: '1rem 1.2rem', marginBottom: '1.25rem',
      }}>
        <div style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: '600',
                      textTransform: 'uppercase', marginBottom: '0.3rem' }}>Documento</div>
        <div style={{ fontWeight: '700', color: DARK }}>{documentoTitulo}</div>
      </div>

      <p style={{ color: '#64748b', fontSize: '0.88rem', marginBottom: '1.25rem', lineHeight: 1.6 }}>
        Ao confirmar, <strong>{signatarioNome}</strong> está assinando eletronicamente este documento.
        A assinatura terá validade legal conforme a <strong>Lei 14.063/2020</strong> e ficará
        registrada com data, hora e identidade verificada.
      </p>

      <div style={{
        background: '#fffbeb', border: '1px solid #fde68a',
        borderRadius: '10px', padding: '0.75rem 1rem',
        fontSize: '0.8rem', color: '#92400e', marginBottom: '1.25rem',
      }}>
        ⚠️ Esta ação é irreversível. O documento ficará bloqueado para edição após a assinatura.
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
        <Btn variant="ghost" onClick={onCancelar} disabled={loading}>Cancelar</Btn>
        <Btn onClick={onConfirmar} loading={loading}>✍️ Confirmar Assinatura</Btn>
      </div>
    </div>
  );
}

function Sucesso({ onFechar }) {
  return (
    <div style={{ textAlign: 'center', padding: '1rem 0' }}>
      <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>✅</div>
      <h3 style={{ color: '#16a34a', fontWeight: '700', marginBottom: '0.5rem' }}>Documento Assinado!</h3>
      <p style={{ color: '#64748b', fontSize: '0.88rem', marginBottom: '1.5rem' }}>
        A assinatura foi registrada com sucesso. O documento possui validade legal.
      </p>
      <Btn onClick={onFechar}>Fechar</Btn>
    </div>
  );
}

// ── COMPONENTE PRINCIPAL ─────────────────────────────────────

export function SignatureModal({ documento, signatario, onFechar, onSucesso }) {
  const {
    erro, otpDevMode, govbrDisponivel,
    iniciarAssinatura, verificarOTP, confirmarAssinatura, reenviarOTP,
  } = useSignature();

  const [etapaLocal, setEtapaLocal] = useState('escolhendo');
  const [loading,    setLoading]    = useState(false);

  const handleEscolherMetodo = async (metodo) => {
    setLoading(true);
    await iniciarAssinatura({ documentoId: documento.id, signatario, metodo });
    setLoading(false);
    if (metodo === 'otp_email') setEtapaLocal('otp');
  };

  const handleVerificarOTP = async (codigo) => {
    const ok = await verificarOTP(codigo);
    if (ok) setEtapaLocal('confirmando');
    return ok;
  };

  const handleConfirmar = async () => {
    setLoading(true);
    const resultado = await confirmarAssinatura(signatario.id);
    setLoading(false);
    if (resultado) { setEtapaLocal('sucesso'); onSucesso?.(); }
  };

  const titulos = {
    escolhendo:  '✍️ Assinar Documento',
    otp:         '🔐 Verificar Identidade',
    confirmando: '⚠️ Confirmar Assinatura',
    sucesso:     '✅ Assinatura Concluída',
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(15,32,39,0.72)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 1100, padding: '1rem', backdropFilter: 'blur(4px)',
    }}>
      <div style={{
        background: 'white', borderRadius: '20px', padding: '2rem',
        width: '100%', maxWidth: '480px', maxHeight: '92vh',
        overflow: 'auto', boxShadow: '0 30px 80px rgba(0,0,0,0.28)',
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
          <h2 style={{ margin: 0, fontSize: '1.05rem', color: DARK, fontWeight: '700' }}>
            {titulos[etapaLocal]}
          </h2>
          {etapaLocal !== 'sucesso' && (
            <button onClick={onFechar} style={{
              width: '30px', height: '30px', borderRadius: '8px',
              border: 'none', background: '#f1f5f9', cursor: 'pointer', color: '#64748b',
            }}>✕</button>
          )}
        </div>

        {etapaLocal === 'escolhendo' && (
          <EscolherMetodo
            govbrDisponivel={govbrDisponivel}
            onEscolher={handleEscolherMetodo}
            onCancelar={onFechar}
          />
        )}
        {etapaLocal === 'otp' && (
          <DigitarOTP
            email={signatario.email}
            onVerificar={handleVerificarOTP}
            onReenviar={reenviarOTP}
            onCancelar={onFechar}
            otpDevMode={otpDevMode}
            erro={erro}
          />
        )}
        {etapaLocal === 'confirmando' && (
          <Confirmar
            signatarioNome={signatario.nome}
            documentoTitulo={documento.titulo}
            onConfirmar={handleConfirmar}
            onCancelar={onFechar}
            loading={loading}
          />
        )}
        {etapaLocal === 'sucesso' && <Sucesso onFechar={onFechar} />}
      </div>
    </div>
  );
}
