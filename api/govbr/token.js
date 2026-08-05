// Vercel Serverless Function — troca code OAuth pelo access_token Gov.br
// Mantém client_secret seguro (nunca exposto ao frontend)
//
// Variáveis de ambiente necessárias (Vercel Dashboard → Settings → Environment Variables):
//   GOVBR_CLIENT_ID     — ID do seu app registrado no Gov.br
//   GOVBR_CLIENT_SECRET — Secret do seu app (NUNCA no .env do frontend)
//
// Registro do app Gov.br: https://www.gov.br/conecta/catalogo/apis/login-unico-gov-br

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ message: 'Método não permitido' });
  }

  const { code, verifier, redirectUri } = req.body || {};

  if (!code || !verifier || !redirectUri) {
    return res.status(400).json({ message: 'Parâmetros obrigatórios ausentes: code, verifier, redirectUri' });
  }

  const clientId     = process.env.GOVBR_CLIENT_ID;
  const clientSecret = process.env.GOVBR_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    return res.status(500).json({ message: 'Configuração Gov.br incompleta no servidor' });
  }

  try {
    const params = new URLSearchParams({
      grant_type:    'authorization_code',
      code,
      redirect_uri:  redirectUri,
      code_verifier: verifier,
      client_id:     clientId,
      client_secret: clientSecret,
    });

    const resp = await fetch('https://sso.acesso.gov.br/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });

    const data = await resp.json();

    if (!resp.ok) {
      return res.status(resp.status).json({
        message: data.error_description || data.error || 'Falha na autenticação Gov.br',
      });
    }

    // Devolve apenas access_token (não expõe refresh_token ao frontend)
    return res.status(200).json({ access_token: data.access_token });

  } catch (err) {
    console.error('[govbr/token] Erro:', err);
    return res.status(500).json({ message: 'Erro interno ao comunicar com Gov.br' });
  }
}
