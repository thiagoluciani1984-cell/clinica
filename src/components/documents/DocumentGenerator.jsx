import { useState } from 'react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { signatureService } from '../../services/signatureService.js';
import { documentService }  from '../../services/documentService.js';
import { useTemplates }     from '../../hooks/useDocuments.js';
import { tiposPermitidosPorPapel, variaveisBase } from '../../utils/documentTemplates.js';

const GREEN = '#2d9e6b';
const DARK  = '#1a2e3b';

const fld = (label, children) => (
  <div>
    <label style={{ display: 'block', color: '#64748b', fontSize: '0.78rem', fontWeight: '600',
                    marginBottom: '0.3rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
      {label}
    </label>
    {children}
  </div>
);

const inp = (props) => (
  <input {...props} style={{
    width: '100%', padding: '0.65rem 0.85rem', border: '1.5px solid #e2e8f0',
    borderRadius: '10px', fontSize: '0.9rem', outline: 'none', fontFamily: 'inherit',
    background: '#fafbfc', ...props.style,
  }}
    onFocus={e => e.target.style.borderColor = GREEN}
    onBlur={e  => e.target.style.borderColor = '#e2e8f0'}
  />
);

const txt = (props) => (
  <textarea {...props} style={{
    width: '100%', padding: '0.65rem 0.85rem', border: '1.5px solid #e2e8f0',
    borderRadius: '10px', fontSize: '0.9rem', outline: 'none', resize: 'vertical',
    fontFamily: 'inherit', background: '#fafbfc', ...props.style,
  }}
    onFocus={e => e.target.style.borderColor = GREEN}
    onBlur={e  => e.target.style.borderColor = '#e2e8f0'}
  />
);

function CamposDinamicos({ tipo, campos, onChange }) {
  const set = (k, v) => onChange({ ...campos, [k]: v });
  const hoje = format(new Date(), 'yyyy-MM-dd');
  const fmtData = (val) => val ? format(new Date(val + 'T12:00'), 'dd/MM/yyyy') : '';

  if (tipo === 'declaracao_comparecimento') return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem' }}>
        {fld('Data da Consulta', inp({ type: 'date', defaultValue: hoje, onChange: e => set('data_consulta', fmtData(e.target.value)) }))}
        {fld('Hora Início', inp({ type: 'time', onChange: e => set('hora_inicio', e.target.value) }))}
        {fld('Hora Fim',    inp({ type: 'time', onChange: e => set('hora_fim',    e.target.value) }))}
      </div>
      {fld('Tipo de Atendimento', inp({ placeholder: 'ex: psicológico, psiquiátrico', onChange: e => set('tipo_atendimento', e.target.value) }))}
    </div>
  );

  if (tipo === 'atestado') return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      {fld('Data início do tratamento', inp({ type: 'date', onChange: e => set('data_inicio_tratamento', fmtData(e.target.value)) }))}
      {fld('Observações (opcional)', txt({ rows: 3, placeholder: 'Informações adicionais...', onChange: e => set('observacoes', e.target.value) }))}
    </div>
  );

  if (tipo === 'laudo') return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      {fld('Motivo da Avaliação', txt({ rows: 2, onChange: e => set('motivo_avaliacao', e.target.value) }))}
      {fld('Procedimentos Utilizados', txt({ rows: 2, onChange: e => set('procedimentos', e.target.value) }))}
      {fld('Análise e Resultados', txt({ rows: 4, onChange: e => set('analise_resultados', e.target.value) }))}
      {fld('Conclusão', txt({ rows: 3, onChange: e => set('conclusao', e.target.value) }))}
    </div>
  );

  if (tipo === 'parecer') return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      {fld('Considerações', txt({ rows: 3, onChange: e => set('consideracoes', e.target.value) }))}
      {fld('Parecer', txt({ rows: 4, onChange: e => set('parecer_texto', e.target.value) }))}
    </div>
  );

  if (tipo === 'relatorio') return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      {fld('Período', inp({ placeholder: 'ex: Janeiro a Março de 2026', onChange: e => set('periodo', e.target.value) }))}
      {fld('Evolução Clínica', txt({ rows: 3, onChange: e => set('evolucao_clinica', e.target.value) }))}
      {fld('Objetivos Terapêuticos', txt({ rows: 2, onChange: e => set('objetivos', e.target.value) }))}
      {fld('Intervenções Realizadas', txt({ rows: 2, onChange: e => set('intervencoes', e.target.value) }))}
      {fld('Prognóstico', txt({ rows: 2, onChange: e => set('prognostico', e.target.value) }))}
    </div>
  );

  return null;
}

export function DocumentGenerator({ paciente, profissional, usuarioAtual, config, onDocumentoCriado, onFechar }) {
  const { templates } = useTemplates();
  const tiposPermitidos = tiposPermitidosPorPapel(usuarioAtual?.papel || 'admin');

  const [tipoSelecionado, setTipoSelecionado] = useState('');
  const [campos, setCampos]   = useState({});
  const [loading, setLoading] = useState(false);
  const [erro,    setErro]    = useState(null);

  const templateAtual = templates.find(t => t.tipo === tipoSelecionado);

  const handleGerar = async () => {
    if (!tipoSelecionado || !templateAtual) return;
    setLoading(true);
    setErro(null);
    try {
      const titulo = `${templateAtual.nome} — ${paciente?.name || paciente?.nome || 'Paciente'} — ${format(new Date(), 'dd/MM/yyyy')}`;
      const variaveis = {
        ...variaveisBase(config),
        ...documentService.variavelPaciente(paciente),
        ...documentService.variavelSignatario(usuarioAtual),
        ...campos,
        titulo,
      };

      const htmlCompleto = documentService.montarHTML({ template: templateAtual, variaveis, config });

      const doc = await signatureService.criarDocumento({
        tipo:           tipoSelecionado,
        titulo,
        conteudoHtml:   htmlCompleto,
        pacienteId:     paciente?.id,
        profissionalId: profissional?.id,
        geradoPor: {
          id:    usuarioAtual.id,
          nome:  usuarioAtual.nome || usuarioAtual.name,
          papel: usuarioAtual.papel || usuarioAtual.role,
        },
        templateId: templateAtual.id,
        metadata:   { variaveis },
      });

      onDocumentoCriado?.(doc);
    } catch (e) {
      setErro(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(15,32,39,0.72)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 1100, padding: '1rem', backdropFilter: 'blur(4px)',
    }}>
      <div style={{
        background: 'white', borderRadius: '20px', padding: '2rem',
        width: '100%', maxWidth: '600px', maxHeight: '92vh',
        overflow: 'auto', boxShadow: '0 30px 80px rgba(0,0,0,0.28)',
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
          <h2 style={{ margin: 0, fontSize: '1.1rem', color: DARK, fontWeight: '700' }}>📄 Gerar Documento</h2>
          <button onClick={onFechar} style={{
            width: '30px', height: '30px', borderRadius: '8px',
            border: 'none', background: '#f1f5f9', cursor: 'pointer', color: '#64748b',
          }}>✕</button>
        </div>

        {paciente && (
          <div style={{
            background: '#f0fdf4', border: '1px solid #bbf7d0',
            borderRadius: '10px', padding: '0.75rem 1rem', marginBottom: '1.25rem',
            fontSize: '0.85rem', color: '#15803d',
          }}>
            👤 Paciente: <strong>{paciente.name || paciente.nome}</strong>
            {paciente.cpf && ` — CPF ${paciente.cpf}`}
          </div>
        )}

        {/* Seleção de tipo */}
        <div style={{ marginBottom: '1.25rem' }}>
          <label style={{ display: 'block', color: '#64748b', fontSize: '0.78rem', fontWeight: '600',
                          marginBottom: '0.6rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Tipo de Documento
          </label>
          <div style={{ display: 'grid', gap: '0.5rem' }}>
            {tiposPermitidos.map(({ tipo, label, icone, descricao }) => (
              <div key={tipo}
                onClick={() => { setTipoSelecionado(tipo); setCampos({}); }}
                style={{
                  display: 'flex', alignItems: 'center', gap: '0.85rem',
                  padding: '0.75rem 1rem',
                  border: `1.5px solid ${tipoSelecionado === tipo ? GREEN : '#e2e8f0'}`,
                  borderRadius: '10px', cursor: 'pointer',
                  background: tipoSelecionado === tipo ? '#f0fdf4' : 'white',
                  transition: 'all 0.15s',
                }}>
                <span style={{ fontSize: '1.2rem' }}>{icone}</span>
                <div>
                  <div style={{ fontWeight: '600', color: DARK, fontSize: '0.88rem' }}>{label}</div>
                  <div style={{ color: '#94a3b8', fontSize: '0.73rem' }}>{descricao}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {tipoSelecionado && (
          <div style={{ marginBottom: '1.25rem' }}>
            <div style={{
              fontSize: '0.72rem', fontWeight: '700', color: '#94a3b8',
              textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.75rem',
            }}>
              Informações do Documento
            </div>
            <CamposDinamicos tipo={tipoSelecionado} campos={campos} onChange={setCampos} />
          </div>
        )}

        {erro && (
          <div style={{
            background: '#fee2e2', borderRadius: '10px',
            padding: '0.75rem 1rem', color: '#dc2626', fontSize: '0.85rem', marginBottom: '1rem',
          }}>
            ⚠️ {erro}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
          <button onClick={onFechar} style={{
            padding: '0.65rem 1.2rem', border: 'none', borderRadius: '10px',
            background: '#f1f5f9', color: '#374151', fontWeight: '600',
            cursor: 'pointer', fontFamily: 'inherit',
          }}>Cancelar</button>
          <button onClick={handleGerar} disabled={!tipoSelecionado || loading} style={{
            padding: '0.65rem 1.2rem', border: 'none', borderRadius: '10px',
            background: !tipoSelecionado || loading ? '#94a3b8' : `linear-gradient(135deg,${GREEN},#1a7a52)`,
            color: 'white', fontWeight: '600', cursor: !tipoSelecionado || loading ? 'not-allowed' : 'pointer',
            fontFamily: 'inherit',
          }}>
            {loading ? 'Criando...' : '📄 Criar Documento'}
          </button>
        </div>
      </div>
    </div>
  );
}
