import { useState, useCallback } from 'react';
import { signatureService } from '../services/signatureService.js';
import { govbrService }     from '../services/govbrService.js';

export function useSignature() {
  const [etapa,        setEtapa]        = useState('idle');
  const [assinaturaId, setAssinaturaId] = useState(null);
  const [erro,         setErro]         = useState(null);
  const [otpDevMode,   setOtpDevMode]   = useState(null);

  const resetar = () => { setEtapa('idle'); setErro(null); setAssinaturaId(null); };

  const iniciarAssinatura = useCallback(async ({ documentoId, signatario, metodo }) => {
    setErro(null);
    setEtapa('confirmando');
    try {
      const assinatura = await signatureService.solicitarAssinatura({ documentoId, signatario, metodo });
      setAssinaturaId(assinatura.id);

      if (metodo === 'govbr') {
        await govbrService.iniciarLogin(documentoId, assinatura.id);
        return; // redireciona para Gov.br
      }

      const otpDev = await signatureService.enviarOTP(assinatura.id, signatario.email);
      if (otpDev) setOtpDevMode(otpDev);
      setEtapa('aguardando_otp');
      return assinatura;
    } catch (e) {
      setErro(e.message);
      setEtapa('erro');
    }
  }, []);

  const verificarOTP = useCallback(async (codigoDigitado) => {
    if (!assinaturaId) return false;
    setErro(null);
    try {
      await signatureService.verificarOTP(assinaturaId, codigoDigitado);
      setEtapa('confirmando');
      return true;
    } catch (e) {
      setErro(e.message);
      return false;
    }
  }, [assinaturaId]);

  const confirmarAssinatura = useCallback(async (signatarioId, metadados = {}) => {
    if (!assinaturaId) return;
    setErro(null);
    try {
      const resultado = await signatureService.confirmarAssinatura({
        assinaturaId,
        signatarioId,
        metadados: { ...metadados, otpVerificado: true },
      });
      setEtapa('sucesso');
      return resultado;
    } catch (e) {
      setErro(e.message);
      setEtapa('erro');
    }
  }, [assinaturaId]);

  const confirmarComGovBr = useCallback(async ({ assinaturaId: id, govbrInfo }) => {
    setErro(null);
    setEtapa('confirmando');
    try {
      const resultado = await signatureService.confirmarAssinatura({
        assinaturaId: id,
        signatarioId: govbrInfo.userId,
        metadados: { govbrSub: govbrInfo.sub, govbrNivel: govbrInfo.nivel },
      });
      setEtapa('sucesso');
      return resultado;
    } catch (e) {
      setErro(e.message);
      setEtapa('erro');
    }
  }, []);

  const reenviarOTP = useCallback(async (email) => {
    if (!assinaturaId) return;
    const otpDev = await signatureService.enviarOTP(assinaturaId, email);
    if (otpDev) setOtpDevMode(otpDev);
  }, [assinaturaId]);

  return {
    etapa, assinaturaId, erro, otpDevMode,
    iniciarAssinatura, verificarOTP, confirmarAssinatura,
    confirmarComGovBr, reenviarOTP, resetar,
    govbrDisponivel: govbrService.estaConfigurado(),
  };
}
