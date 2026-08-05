// Utilitários criptográficos usando Web Crypto API nativa (sem dependências)

export async function sha256(text) {
  const encoder = new TextEncoder();
  const data = encoder.encode(text);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

export function generateOTP(length = 6) {
  const digits = '0123456789';
  const array = new Uint8Array(length);
  crypto.getRandomValues(array);
  return Array.from(array).map(b => digits[b % 10]).join('');
}

export async function hashDocumento(conteudo, metadados = {}) {
  const payload = JSON.stringify({ conteudo, ...metadados, ts: new Date().toISOString() });
  return sha256(payload);
}

export async function hashAssinatura(hashDoc, signatarioId, timestamp) {
  return sha256(`${hashDoc}:${signatarioId}:${timestamp}`);
}

// Gera código PKCE para OAuth Gov.br (RFC 7636)
export async function gerarPKCE() {
  const verifier = btoa(
    String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))
  ).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');

  const encoder = new TextEncoder();
  const data = encoder.encode(verifier);
  const digest = await crypto.subtle.digest('SHA-256', data);
  const challenge = btoa(
    String.fromCharCode(...new Uint8Array(digest))
  ).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');

  return { verifier, challenge };
}
