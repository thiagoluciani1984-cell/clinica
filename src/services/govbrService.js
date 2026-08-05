import { gerarPKCE } from '../utils/cryptoUtils.js';

// Gov.br OAuth 2.0 PKCE
// Registro: https://www.gov.br/conecta/catalogo/apis/login-unico-gov-br
// Documentação: https://manual-roteiro-integracao-login-unico.servicos.gov.br

const GOVBR_CONFIG = {
  authUrl:     'https://sso.acesso.gov.br/authorize',
  tokenUrl:    'https://sso.acesso.gov.br/token',
  userinfoUrl: 'https://sso.acesso.gov.br/userinfo',
  clientId:    import.meta.env.VITE_GOVBR_CLIENT_ID || '',
  redirectUri: import.meta.env.VITE_GOVBR_REDIRECT_URI || `${window.location.origin}/govbr/callback`,
  scopes:      'openid profile email cpf govbr_confiabilidades_prata govbr_confiabilidades_ouro',
};

const SK_VERIFIER   = 'govbr_pkce_verifier';
const SK_STATE      = 'govbr_oauth_state';
const SK_DOC_ID     = 'govbr_pending_doc_id';
const SK_ASSN_ID    = 'govbr_pending_assinatura_id';

export const govbrService = {
  estaConfigurado() {
    return Boolean(GOVBR_CONFIG.clientId);
  },

  async iniciarLogin(documentoId, assinaturaId) {
    if (!this.estaConfigurado()) {
      throw new Error('Gov.br não configurado. Defina VITE_GOVBR_CLIENT_ID no .env');
    }
    const { verifier, challenge } = await gerarPKCE();
    const state = crypto.randomUUID();

    sessionStorage.setItem(SK_VERIFIER, verifier);
    sessionStorage.setItem(SK_STATE,    state);
    sessionStorage.setItem(SK_DOC_ID,   documentoId);
    sessionStorage.setItem(SK_ASSN_ID,  assinaturaId);

    const params = new URLSearchParams({
      response_type:         'code',
      client_id:             GOVBR_CONFIG.clientId,
      redirect_uri:          GOVBR_CONFIG.redirectUri,
      scope:                 GOVBR_CONFIG.scopes,
      state,
      code_challenge:        challenge,
      code_challenge_method: 'S256',
      nonce:                 crypto.randomUUID(),
    });

    window.location.href = `${GOVBR_CONFIG.authUrl}?${params}`;
  },

  async processarCallback(searchParams) {
    const code  = searchParams.get('code');
    const state = searchParams.get('state');
    const error = searchParams.get('error');

    if (error) throw new Error(`Gov.br recusou: ${error} — ${searchParams.get('error_description') || ''}`);
    if (!code) throw new Error('Código de autorização não recebido');

    const savedState   = sessionStorage.getItem(SK_STATE);
    const verifier     = sessionStorage.getItem(SK_VERIFIER);
    const documentoId  = sessionStorage.getItem(SK_DOC_ID);
    const assinaturaId = sessionStorage.getItem(SK_ASSN_ID);

    if (state !== savedState) throw new Error('Estado OAuth inválido — possível CSRF');

    // Troca code por token via serverless (mantém client_secret seguro)
    const resp = await fetch('/api/govbr/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, verifier, redirectUri: GOVBR_CONFIG.redirectUri }),
    });

    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      throw new Error(err.message || 'Falha ao obter token Gov.br');
    }

    const { access_token } = await resp.json();

    const userResp = await fetch(GOVBR_CONFIG.userinfoUrl, {
      headers: { Authorization: `Bearer ${access_token}` },
    });
    if (!userResp.ok) throw new Error('Falha ao obter dados do Gov.br');
    const userInfo = await userResp.json();

    sessionStorage.removeItem(SK_VERIFIER);
    sessionStorage.removeItem(SK_STATE);
    sessionStorage.removeItem(SK_DOC_ID);
    sessionStorage.removeItem(SK_ASSN_ID);

    return {
      documentoId,
      assinaturaId,
      userInfo: {
        sub:         userInfo.sub,
        nome:        userInfo.name || userInfo.nome,
        cpf:         userInfo.cpf  || userInfo.sub,
        email:       userInfo.email,
        nivel:       this.extrairNivel(userInfo),
        accessToken: access_token,
      },
    };
  },

  extrairNivel(userInfo) {
    const confiabilidades = userInfo['govbr_confiabilidades'] || [];
    if (confiabilidades.includes('ouro'))  return 'ouro';
    if (confiabilidades.includes('prata')) return 'prata';
    return 'bronze';
  },

  nivelLabel(nivel) {
    return { bronze: 'Bronze', prata: 'Prata ✓', ouro: 'Ouro ✓✓' }[nivel] || nivel;
  },

  nivelSuficiente(nivel, minimo = 'prata') {
    const ordem = { bronze: 0, prata: 1, ouro: 2 };
    return (ordem[nivel] ?? -1) >= (ordem[minimo] ?? 1);
  },
};
