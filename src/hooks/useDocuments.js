import { useState, useEffect, useCallback } from 'react';
import { signatureService } from '../services/signatureService.js';
import { supabase } from '../lib/supabaseClient.js';

export function useDocuments({ geradoPor, pacienteId, tipo, status } = {}) {
  const [documentos, setDocumentos] = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [erro,       setErro]       = useState(null);

  const carregar = useCallback(async () => {
    setLoading(true);
    setErro(null);
    try {
      const dados = await signatureService.buscarDocumentos({ geradoPor, pacienteId, tipo, status });
      setDocumentos(dados);
    } catch (e) {
      setErro(e.message);
    } finally {
      setLoading(false);
    }
  }, [geradoPor, pacienteId, tipo, status]);

  useEffect(() => { carregar(); }, [carregar]);

  useEffect(() => {
    const canal = supabase
      .channel('documentos_rt')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'documentos' }, carregar)
      .subscribe();
    return () => supabase.removeChannel(canal);
  }, [carregar]);

  return { documentos, loading, erro, recarregar: carregar };
}

export function useDocument(id) {
  const [documento, setDocumento] = useState(null);
  const [auditoria, setAuditoria] = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [erro,      setErro]      = useState(null);

  const carregar = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setErro(null);
    try {
      const [doc, audit] = await Promise.all([
        signatureService.buscarDocumento(id),
        signatureService.buscarAuditoria(id),
      ]);
      setDocumento(doc);
      setAuditoria(audit);
    } catch (e) {
      setErro(e.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { carregar(); }, [carregar]);
  return { documento, auditoria, loading, erro, recarregar: carregar };
}

export function useTemplates() {
  const [templates, setTemplates] = useState([]);
  const [loading,   setLoading]   = useState(true);

  useEffect(() => {
    supabase
      .from('document_templates')
      .select('*')
      .eq('ativo', true)
      .order('tipo')
      .then(({ data }) => {
        setTemplates(data || []);
        setLoading(false);
      });
  }, []);

  return { templates, loading };
}
