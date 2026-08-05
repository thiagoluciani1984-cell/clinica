import { substituirVariaveis, variaveisBase, ESTILOS_PDF } from '../utils/documentTemplates.js';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

export const documentService = {

  montarHTML({ template, variaveis, config = {}, hashDoc = '', qrDataUrl = '' }) {
    const vars  = { ...variaveisBase(config), ...variaveis };
    const corpo = substituirVariaveis(template.conteudo, vars);
    const agora = format(new Date(), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR });

    return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${vars.titulo || template.nome}</title>
  ${ESTILOS_PDF}
</head>
<body>
  <div class="doc-wrapper">
    <div class="doc-header">
      <div class="clinica-nome">${vars.clinica_nome}</div>
      <div class="clinica-sub">
        ${vars.clinica_cnpj ? `CNPJ ${vars.clinica_cnpj}` : ''}
        ${vars.clinica_endereco ? ` — ${vars.clinica_endereco}` : ''}
      </div>
    </div>

    ${corpo}

    ${hashDoc ? `
    <div class="qr-area">
      ${qrDataUrl ? `<img src="${qrDataUrl}" width="72" height="72" alt="QR Validação" />` : ''}
      <div class="qr-text">
        <strong>Documento com Assinatura Digital</strong>
        Valide em: ${typeof window !== 'undefined' ? window.location.origin : ''}/validar/${hashDoc}
        <br/>Hash: ${hashDoc}
      </div>
    </div>` : ''}

    <div class="doc-footer">
      <span>Gerado em ${agora}</span>
      <span>Sistema Equilibrium — Clínica Equilibrium</span>
    </div>
  </div>
</body>
</html>`;
  },

  imprimirDocumento(htmlCompleto) {
    const janela = window.open('', '_blank');
    if (!janela) { alert('Permita popups para imprimir o documento.'); return; }
    janela.document.write(htmlCompleto);
    janela.document.close();
    janela.focus();
    setTimeout(() => janela.print(), 600);
  },

  downloadHTML(htmlCompleto, nomeArquivo = 'documento.html') {
    const blob = new Blob([htmlCompleto], { type: 'text/html;charset=utf-8' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = nomeArquivo;
    a.click();
    URL.revokeObjectURL(url);
  },

  async gerarQRCode(texto, tamanho = 150) {
    try {
      const url  = `https://api.qrserver.com/v1/create-qr-code/?size=${tamanho}x${tamanho}&data=${encodeURIComponent(texto)}`;
      const resp = await fetch(url);
      if (!resp.ok) return '';
      const blob = await resp.blob();
      return new Promise(resolve => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.readAsDataURL(blob);
      });
    } catch {
      return '';
    }
  },

  variavelPaciente(paciente) {
    if (!paciente) return {};
    return {
      paciente_nome:       paciente.name || paciente.nome || '',
      paciente_cpf:        paciente.cpf  || '',
      paciente_nascimento: paciente.dataNascimento
        ? format(new Date(paciente.dataNascimento + 'T12:00'), 'dd/MM/yyyy')
        : '',
    };
  },

  variavelSignatario(usuario) {
    if (!usuario) return {};
    return {
      signatario_nome:     usuario.name  || usuario.nome  || '',
      signatario_crp:      usuario.crp   || '',
      signatario_cargo:    usuario.cargo || (usuario.papel === 'recepcao' ? 'Recepcionista' : 'Profissional de Saúde'),
      signatario_registro: usuario.crp ? `CRP ${usuario.crp}` : '',
    };
  },
};
