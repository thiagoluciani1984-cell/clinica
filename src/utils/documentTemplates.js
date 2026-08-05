import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

export const TIPOS_DOCUMENTO = {
  declaracao_comparecimento: {
    label: 'Declaração de Comparecimento',
    icone: '📋',
    papeis: ['admin', 'recepcao'],
    descricao: 'Para recepcionistas — confirma presença do paciente',
  },
  atestado: {
    label: 'Atestado',
    icone: '📄',
    papeis: ['admin', 'psicologo', 'psiquiatra'],
    descricao: 'Atestado de acompanhamento psicológico',
  },
  laudo: {
    label: 'Laudo Psicológico',
    icone: '🔬',
    papeis: ['admin', 'psicologo'],
    descricao: 'Laudo técnico com análise e conclusão',
  },
  parecer: {
    label: 'Parecer Psicológico',
    icone: '📝',
    papeis: ['admin', 'psicologo', 'psiquiatra'],
    descricao: 'Parecer técnico sobre o paciente',
  },
  relatorio: {
    label: 'Relatório de Evolução',
    icone: '📊',
    papeis: ['admin', 'psicologo', 'psiquiatra'],
    descricao: 'Relatório periódico de evolução terapêutica',
  },
};

export function tiposPermitidosPorPapel(papel) {
  return Object.entries(TIPOS_DOCUMENTO)
    .filter(([, cfg]) => cfg.papeis.includes(papel))
    .map(([tipo, cfg]) => ({ tipo, ...cfg }));
}

export function substituirVariaveis(template, variaveis) {
  return template.replace(/\{\{(\w+)\}\}/g, (_, chave) => variaveis[chave] ?? `{{${chave}}}`);
}

export function variaveisBase(config = {}) {
  const hoje = new Date();
  return {
    data_emissao:      format(hoje, "dd 'de' MMMM 'de' yyyy", { locale: ptBR }),
    cidade:            config.cidade         || 'Brasília',
    clinica_nome:      config.clinicaNome    || 'Clínica Equilibrium',
    clinica_cnpj:      config.clinicaCnpj   || '',
    clinica_endereco:  config.clinicaEndereco || '',
  };
}

export const ESTILOS_PDF = `
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: Arial, sans-serif; color: #1a2e3b; font-size: 13px; line-height: 1.7; }
    .doc-wrapper { max-width: 720px; margin: 0 auto; padding: 48px 56px; }
    .doc-header { text-align: center; border-bottom: 2px solid #2d9e6b; padding-bottom: 20px; margin-bottom: 32px; }
    .doc-header .clinica-nome { font-size: 18px; font-weight: 700; color: #2d9e6b; }
    .doc-header .clinica-sub  { font-size: 11px; color: #64748b; margin-top: 4px; }
    .doc-body h2 { font-size: 15px; font-weight: 700; text-align: center; text-transform: uppercase;
                   letter-spacing: 0.08em; color: #1a2e3b; margin-bottom: 24px; }
    .doc-body p  { margin-bottom: 14px; text-align: justify; }
    .secao { margin-bottom: 18px; }
    .secao strong { display: block; font-size: 11px; text-transform: uppercase;
                    letter-spacing: 0.06em; color: #64748b; margin-bottom: 6px; }
    .assinatura { margin-top: 48px; padding-top: 16px; }
    .assinatura p { margin-bottom: 4px; font-size: 12px; }
    .doc-footer { margin-top: 48px; padding-top: 16px; border-top: 1px solid #e2e8f0;
                  font-size: 10px; color: #94a3b8; display: flex; justify-content: space-between; }
    .qr-area { display: flex; align-items: center; gap: 12px; margin-top: 32px;
               padding: 12px 16px; background: #f8fafc; border-radius: 10px;
               border: 1px solid #e2e8f0; }
    .qr-area .qr-text { font-size: 10px; color: #64748b; }
    .qr-area .qr-text strong { display: block; color: #1a2e3b; font-size: 11px; margin-bottom: 2px; }
  </style>
`;
