const STATUS_CONFIG = {
  rascunho:              { label: 'Rascunho',          bg: '#f1f5f9', color: '#64748b', icone: '📝' },
  aguardando_assinatura: { label: 'Aguard. Assinatura', bg: '#fef9c3', color: '#ca8a04', icone: '⏳' },
  assinado:              { label: 'Assinado',           bg: '#dcfce7', color: '#16a34a', icone: '✅' },
  cancelado:             { label: 'Cancelado',          bg: '#fee2e2', color: '#dc2626', icone: '❌' },
};

export function SignatureStatusBadge({ status, sm = false }) {
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.rascunho;
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: '0.3rem',
      padding: sm ? '0.18rem 0.5rem' : '0.3rem 0.7rem',
      borderRadius: '20px', background: cfg.bg, color: cfg.color,
      fontWeight: '700', fontSize: sm ? '0.68rem' : '0.75rem', whiteSpace: 'nowrap',
    }}>
      {cfg.icone} {cfg.label}
    </span>
  );
}

const METODO_CONFIG = {
  govbr:       { label: 'Gov.br',      icone: '🏛️', color: '#1d4ed8' },
  otp_email:   { label: 'E-mail OTP',  icone: '📧', color: '#7c3aed' },
  otp_sms:     { label: 'SMS OTP',     icone: '📱', color: '#0891b2' },
  certificado: { label: 'Certificado', icone: '🔐', color: '#059669' },
};

export function MetodoBadge({ metodo }) {
  const cfg = METODO_CONFIG[metodo] || { label: metodo, icone: '🔏', color: '#64748b' };
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: '0.3rem',
      padding: '0.18rem 0.55rem', borderRadius: '20px',
      background: cfg.color + '15', color: cfg.color,
      fontWeight: '700', fontSize: '0.68rem', whiteSpace: 'nowrap',
    }}>
      {cfg.icone} {cfg.label}
    </span>
  );
}
