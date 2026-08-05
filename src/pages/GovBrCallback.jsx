import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { govbrService }     from '../services/govbrService.js';
import { signatureService } from '../services/signatureService.js';

const GREEN = '#2d9e6b';
const DARK  = '#1a2e3b';

// Página de callback após autenticação Gov.br
// Rota: /govbr/callback
// Configurar como VITE_GOVBR_REDIRECT_URI=https://seudominio.com/govbr/callback
export default function GovBrCallback() {
  const [searchParams] = useSearchParams();
  const navigate       = useNavigate();
  const [status,  setStatus]  = useState('processando'); // processando | sucesso | erro
  const [mensagem, setMensagem] = useState('');

  useEffect(() => {
    async function processar() {
      try {
        const { documentoId, assinaturaId, userInfo } =
          await govbrService.processarCallback(searchParams);

        if (!assinaturaId) throw new Error('ID da assinatura não encontrado na sessão');

        // Recupera usuário autenticado no Supabase para obter o ID
        const { data: { user } } = await import('../lib/supabaseClient.js')
          .then(m => m.supabase.auth.getUser());

        await signatureService.confirmarAssinatura({
          assinaturaId,
          signatarioId: user?.id || userInfo.sub,
          metadados: {
            govbrSub:   userInfo.sub,
            govbrNivel: userInfo.nivel,
            infoCertificado: {
              nome:  userInfo.nome,
              email: userInfo.email,
              nivel: govbrService.nivelLabel(userInfo.nivel),
            },
          },
        });

        setStatus('sucesso');
        setTimeout(() => navigate('/documentos', { replace: true }), 3000);

      } catch (err) {
        console.error('[GovBrCallback]', err);
        setMensagem(err.message);
        setStatus('erro');
      }
    }

    processar();
  }, [searchParams, navigate]);

  const configs = {
    processando: {
      icone: '⏳', titulo: 'Processando assinatura Gov.br...',
      sub: 'Aguarde enquanto confirmamos sua identidade.', cor: '#6366f1',
    },
    sucesso: {
      icone: '✅', titulo: 'Assinatura concluída!',
      sub: 'Documento assinado com sucesso via Gov.br. Redirecionando...', cor: '#16a34a',
    },
    erro: {
      icone: '⚠️', titulo: 'Erro na autenticação',
      sub: mensagem || 'Não foi possível confirmar a assinatura.', cor: '#dc2626',
    },
  };

  const cfg = configs[status];

  return (
    <div style={{
      minHeight: '100vh', background: '#f0f4f8',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontFamily: "'Segoe UI', system-ui, sans-serif",
    }}>
      <div style={{
        background: 'white', borderRadius: '20px', padding: '3rem 2.5rem',
        textAlign: 'center', maxWidth: '420px', width: '100%', margin: '1rem',
        boxShadow: '0 10px 40px rgba(0,0,0,0.1)',
      }}>
        <div style={{
          width: '56px', height: '56px', borderRadius: '14px',
          background: `linear-gradient(135deg,${GREEN},#1a7a52)`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: '1.8rem', margin: '0 auto 1.5rem',
        }}>
          🧠
        </div>

        <div style={{ fontSize: '2.5rem', marginBottom: '1rem' }}>{cfg.icone}</div>
        <h2 style={{ color: cfg.cor, fontWeight: '700', marginBottom: '0.5rem' }}>{cfg.titulo}</h2>
        <p style={{ color: '#64748b', fontSize: '0.88rem', lineHeight: 1.6 }}>{cfg.sub}</p>

        {status === 'erro' && (
          <button
            onClick={() => navigate('/documentos')}
            style={{
              marginTop: '1.5rem', padding: '0.65rem 1.3rem',
              background: `linear-gradient(135deg,${GREEN},#1a7a52)`,
              color: 'white', border: 'none', borderRadius: '10px',
              fontWeight: '600', cursor: 'pointer', fontFamily: 'inherit',
            }}
          >
            Voltar para Documentos
          </button>
        )}
      </div>
    </div>
  );
}
