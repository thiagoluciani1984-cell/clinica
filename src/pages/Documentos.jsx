import { useState } from 'react';
import { useDocuments } from '../hooks/useDocuments.js';
import { DocumentGenerator } from '../components/documents/DocumentGenerator.jsx';
import { DocumentList }      from '../components/documents/DocumentList.jsx';

const GREEN = '#2d9e6b';
const DARK  = '#1a2e3b';

// Props:
//   usuarioAtual: { id, nome, papel ('admin'|'psicologo'|'psiquiatra'|'recepcao'), email, cpf, crp }
//   pacientes:    array de pacientes carregados no app
//   config:       { clinicaNome, clinicaCnpj, clinicaEndereco, cidade }
export default function Documentos({ usuarioAtual, pacientes = [], config = {} }) {
  const [gerador,    setGerador]    = useState(false);
  const [pacienteId, setPacienteId] = useState('');
  const [busca,      setBusca]      = useState('');

  const ehAdmin = usuarioAtual?.papel === 'admin';

  const { documentos, loading, erro, recarregar } = useDocuments({
    geradoPor: ehAdmin ? undefined : usuarioAtual?.id,
  });

  const docsFiltrados = documentos.filter(d => {
    if (pacienteId && d.paciente_id !== pacienteId) return false;
    if (busca) {
      const t = busca.toLowerCase();
      return d.titulo.toLowerCase().includes(t) || d.gerado_por_nome.toLowerCase().includes(t);
    }
    return true;
  });

  const totais = {
    total:     documentos.length,
    assinados: documentos.filter(d => d.status === 'assinado').length,
    pendentes: documentos.filter(d => d.status === 'aguardando_assinatura').length,
  };

  const metricaCards = [
    { label: 'Total',    valor: totais.total,     cor: '#6366f1', icone: '📄' },
    { label: 'Assinados', valor: totais.assinados, cor: GREEN,     icone: '✅' },
    { label: 'Pendentes', valor: totais.pendentes, cor: '#f59e0b', icone: '⏳' },
  ];

  return (
    <div style={{ padding: '1.5rem', maxWidth: '1000px', margin: '0 auto' }}>

      {/* Cabeçalho */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start',
                    marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.35rem', fontWeight: '800', color: DARK, margin: 0 }}>
            📄 Documentos
          </h1>
          <p style={{ color: '#64748b', fontSize: '0.85rem', marginTop: '0.3rem' }}>
            Gere e assine digitalmente declarações, laudos, pareceres e relatórios
          </p>
        </div>
        <button onClick={() => setGerador(true)} style={{
          padding: '0.7rem 1.3rem', border: 'none', borderRadius: '10px',
          background: `linear-gradient(135deg,${GREEN},#1a7a52)`,
          color: 'white', fontWeight: '600', cursor: 'pointer', fontFamily: 'inherit',
        }}>
          + Novo Documento
        </button>
      </div>

      {/* Métricas */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem', marginBottom: '1.5rem' }}>
        {metricaCards.map(({ label, valor, cor, icone }) => (
          <div key={label} style={{
            background: 'white', borderRadius: '14px',
            padding: '1.1rem 1.3rem', boxShadow: '0 1px 10px rgba(0,0,0,0.06)',
            borderTop: `3px solid ${cor}`,
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: '0.7rem', color: '#94a3b8', fontWeight: '700',
                              textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.35rem' }}>
                  {label}
                </div>
                <div style={{ fontSize: '1.8rem', fontWeight: '800', color: cor, lineHeight: 1 }}>
                  {valor}
                </div>
              </div>
              <div style={{
                width: '38px', height: '38px', borderRadius: '10px',
                background: cor + '18', display: 'flex', alignItems: 'center',
                justifyContent: 'center', fontSize: '1.15rem',
              }}>{icone}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Filtros */}
      <div style={{
        background: 'white', borderRadius: '14px',
        padding: '1rem 1.25rem', boxShadow: '0 1px 10px rgba(0,0,0,0.06)',
        marginBottom: '1rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center',
      }}>
        <input
          placeholder="Buscar por título ou profissional..."
          value={busca}
          onChange={e => setBusca(e.target.value)}
          style={{
            flex: '1 1 200px', padding: '0.55rem 0.85rem',
            border: '1.5px solid #e2e8f0', borderRadius: '8px',
            fontSize: '0.88rem', outline: 'none', fontFamily: 'inherit',
          }}
          onFocus={e => e.target.style.borderColor = GREEN}
          onBlur={e  => e.target.style.borderColor = '#e2e8f0'}
        />
        {pacientes.length > 0 && (
          <select value={pacienteId} onChange={e => setPacienteId(e.target.value)}
            style={{
              padding: '0.55rem 0.85rem', border: '1.5px solid #e2e8f0',
              borderRadius: '8px', fontSize: '0.88rem', outline: 'none',
              fontFamily: 'inherit', background: 'white', minWidth: '180px',
            }}>
            <option value="">Todos os pacientes</option>
            {pacientes.map(p => (
              <option key={p.id} value={p.id}>{p.name || p.nome}</option>
            ))}
          </select>
        )}
      </div>

      {/* Lista */}
      <DocumentList
        documentos={docsFiltrados}
        loading={loading}
        erro={erro}
        usuarioAtual={usuarioAtual}
        onAtualizar={recarregar}
      />

      {/* Modal gerador */}
      {gerador && (
        <DocumentGenerator
          paciente={pacientes.find(p => p.id === pacienteId)}
          usuarioAtual={usuarioAtual}
          config={config}
          onDocumentoCriado={() => { setGerador(false); recarregar(); }}
          onFechar={() => setGerador(false)}
        />
      )}
    </div>
  );
}
