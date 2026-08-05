// Rotas do módulo de assinatura digital
// Adicionar no arquivo de rotas principal (ex: src/routes/index.jsx ou src/App.jsx)
//
// Exemplo de integração com React Router v7:
//
//   import { documentosRoutes } from './routes/documentosRoutes'
//   // dentro do <Routes>:
//   {documentosRoutes(usuarioAtual, pacientes, config)}
//
// Ou importar diretamente os componentes e inserir nas rotas existentes.

import { lazy } from 'react';

const Documentos        = lazy(() => import('../pages/Documentos.jsx'));
const ValidarDocumento  = lazy(() => import('../pages/ValidarDocumento.jsx'));
const GovBrCallback     = lazy(() => import('../pages/GovBrCallback.jsx'));

// Rota pública de validação — sem autenticação necessária
export const ROTA_VALIDAR   = '/validar/:hash';

// Rota autenticada do módulo de documentos
export const ROTA_DOCUMENTOS = '/documentos';

// Rota de callback Gov.br — pública, não precisa de auth
export const ROTA_GOVBR_CALLBACK = '/govbr/callback';

// Exporta componentes prontos para uso
export { Documentos, ValidarDocumento, GovBrCallback };

// ── Como adicionar ao sidebar ──────────────────────────────────────────────────────
//
// No componente de Sidebar, adicionar o item:
//
//   { href: '/documentos', icone: '📄', label: 'Documentos',
//     papeis: ['admin', 'psicologo', 'psiquiatra', 'recepcao'] }
//
// ── Como passar as props para <Documentos /> ──────────────────────────────────────
//
//   <Documentos
//     usuarioAtual={{
//       id:    currentUser.id,
//       nome:  currentUser.name,
//       papel: currentUser.role,    // 'admin' | 'psicologo' | 'psiquiatra' | 'recepcao'
//       email: currentUser.email,
//       cpf:   currentUser.cpf,
//       crp:   currentUser.crp,
//     }}
//     pacientes={patients}          // array de pacientes carregado no contexto
//     config={{
//       clinicaNome:     'Clínica Equilibrium',
//       clinicaCnpj:     '00.000.000/0000-00',
//       clinicaEndereco: 'Endereço da clínica',
//       cidade:          'Brasília',
//     }}
//   />
