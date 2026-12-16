import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, FileSpreadsheet, Paperclip, Sparkles, X } from 'lucide-react';
import type { PropuestaIAGeneradaV2, RespuestaIAGenerar } from '../../types/cotizaciones';
import { ApiError, apiFetch } from '../finanzas/api';

interface CotizacionAsistenteIAProps {
  apiUrl: string;
  token: string;
  promptInicial?: string;
  autoGenerar?: boolean;
  leadResumen?: string;
  onVolver: () => void;
  onPropuestaGenerada: (propuesta: PropuestaIAGeneradaV2, modeloUsado: string) => void;
  onModoManual: () => void;
  onSesionExpirada: () => void;
}

const MAX_BYTES = 15 * 1024 * 1024;

const EJEMPLOS_PROMPT = [
  {
    titulo: 'Multipredio 2 fases (Meta y Cundinamarca)',
    texto:
      'Cliente Constructora Llanos del Sur S.A.S., NIT 900123456-7. Cotizar avalúos comerciales rurales y levantamiento topográfico GNSS para 14 predios en dos fases: Fase 1 Meta y Fase 2 Cundinamarca, presupuesto objetivo $30.000.000 con viáticos desglosados aparte. Factura INGEOPREDIAL S.A.S. con IVA 19%.',
  },
  {
    titulo: 'Persona Natural (Cuenta de Cobro / Sin IVA)',
    texto:
      'Cotizar a nombre de Persona Natural (cuenta de cobro sin IVA) actualización de área y linderos Res. 1101 + avalúo comercial de finca de 12 ha en Chía, Cundinamarca. Cliente Agroindustrias del Norte, valor aproximado $6.500.000 más viáticos de campo aparte.',
  },
  {
    titulo: 'Avalúos Urbanos (Bogotá)',
    texto:
      'Cliente Inversiones Capital S.A. Cotizar 4 avalúos comerciales urbanos (bodegas industriales en Puente Aranda, Bogotá D.C.) bajo Res. IGAC 941 de 2026. Pago 50% anticipo y 50% contra entrega.',
  },
];

function leerArchivoComoBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      const idx = res.indexOf('base64,');
      resolve(idx >= 0 ? res.slice(idx + 7) : res);
    };
    reader.onerror = () => reject(new Error('No se pudo leer el archivo adjunto.'));
    reader.readAsDataURL(file);
  });
}

export function CotizacionAsistenteIA({
  apiUrl,
  token,
  promptInicial,
  autoGenerar = false,
  leadResumen,
  onVolver,
  onPropuestaGenerada,
  onModoManual,
  onSesionExpirada,
}: CotizacionAsistenteIAProps) {
  const [prompt, setPrompt] = useState(promptInicial || '');
  const [archivo, setArchivo] = useState<File | null>(null);
  const [generando, setGenerando] = useState(false);
  const [error, setError] = useState('');
  const autoEjecutadoRef = useRef(false);

  const seleccionarArchivo = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError('');
    const f = e.target.files?.[0] || null;
    if (!f) {
      setArchivo(null);
      return;
    }
    const nombre = f.name.toLowerCase();
    if (!nombre.endsWith('.xlsx') && !nombre.endsWith('.csv') && !nombre.endsWith('.pdf') && !nombre.endsWith('.txt')) {
      setError('El archivo de soporte inicial debe ser .xlsx, .csv, .pdf o .txt.');
      setArchivo(null);
      return;
    }
    if (f.size > MAX_BYTES) {
      setError('El archivo supera el máximo permitido de 15 MB.');
      setArchivo(null);
      return;
    }
    setArchivo(f);
  };

  const ejecutarGeneracion = useCallback(
    async (textoPrompt: string) => {
      setError('');
      if (!textoPrompt.trim() && !archivo) {
        setError('Describe el requerimiento del cliente o adjunta un cuadro de predios para continuar.');
        return;
      }
      setGenerando(true);
      try {
        const b64 = archivo ? await leerArchivoComoBase64(archivo) : undefined;
        const resp = await apiFetch<RespuestaIAGenerar>(apiUrl, token, '/api/cotizaciones/ia/generar', {
          method: 'POST',
          body: {
            prompt: textoPrompt.trim(),
            archivo_nombre: archivo?.name,
            archivo_mime: archivo?.type || undefined,
            archivo_base64: b64,
          },
        });
        onPropuestaGenerada(resp.propuesta, resp.modelo_ia);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          onSesionExpirada();
          return;
        }
        setError(err instanceof Error ? err.message : 'No se pudo generar la propuesta con IA.');
      } finally {
        setGenerando(false);
      }
    },
    [apiUrl, token, archivo, onPropuestaGenerada, onSesionExpirada]
  );

  useEffect(() => {
    if (autoGenerar && promptInicial?.trim() && !autoEjecutadoRef.current) {
      autoEjecutadoRef.current = true;
      ejecutarGeneracion(promptInicial);
    }
  }, [autoGenerar, promptInicial, ejecutarGeneracion]);

  const construirConIA = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    await ejecutarGeneracion(prompt);
  };

  return (
    <div>
      <div className="fin-card-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-light btn-sm" onClick={onVolver} disabled={generando}>
            <ArrowLeft size={16} /> Volver al listado
          </button>
          <h3 style={{ margin: 0, color: '#0d2b45' }}>Nueva Cotización Estructurada</h3>
        </div>
      </div>

      <div className="card cot-ai-hero">
        <div className="cot-ai-badge">
          <Sparkles size={15} /> Asistente Comercial IA-First — INGEOPREDIAL S.A.S.
        </div>
        <h2 className="cot-ai-title">Describe la solicitud del cliente y deja que la IA arme la propuesta</h2>
        <p className="cot-ai-subtitle">
          Indica cliente, ubicación, tipo de servicio, presupuesto o división en fases, si lleva viáticos aparte y si se
          factura como <strong>Persona Jurídica (INGEOPREDIAL S.A.S.)</strong> o{' '}
          <strong>Persona Natural (Cuenta de Cobro)</strong>. La IA poblará fases, ítems, viáticos y exclusiones en segundos.
        </p>

        {leadResumen && (
          <div className="fin-alert-ok" style={{ marginBottom: '0.85rem' }}>
            <strong>Conectado desde CRM:</strong> {leadResumen}
          </div>
        )}

        {error && <div className="alert-error">{error}</div>}

        <form onSubmit={construirConIA}>
          <div className="form-group">
            <label htmlFor="cot-ai-prompt">Requerimiento del cliente en lenguaje natural</label>
            <textarea
              id="cot-ai-prompt"
              rows={5}
              className="cot-ai-prompt"
              disabled={generando}
              placeholder="Ej: Cliente Constructora Andina S.A.S., NIT 900123456-7. Cotizar avalúos comerciales rurales y topografía GNSS en 2 fases (Fase 1 Meta, Fase 2 Cundinamarca) con presupuesto objetivo de $30.000.000, viáticos aparte y facturación por INGEOPREDIAL S.A.S. con IVA..."
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
            />
          </div>

          <div className="cot-ai-examples">
            <span className="fin-muted" style={{ fontWeight: 600 }}>
              Ejemplos rápidos:
            </span>
            {EJEMPLOS_PROMPT.map((ej) => (
              <button
                key={ej.titulo}
                type="button"
                className="cot-ai-example-chip"
                disabled={generando}
                onClick={() => setPrompt(ej.texto)}
              >
                + {ej.titulo}
              </button>
            ))}
          </div>

          <div className="cot-ai-upload-row">
            <label className="cot-ai-upload-label">
              <Paperclip size={15} />
              <span>Adjuntar soporte inicial opcional (Excel de predios .xlsx/.csv o PDF de requerimientos)</span>
              <input
                type="file"
                accept=".xlsx,.csv,.pdf,.txt"
                disabled={generando}
                onChange={seleccionarArchivo}
                style={{ display: 'none' }}
              />
            </label>
            {archivo && (
              <span className="fin-badge verde" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                <FileSpreadsheet size={13} />
                {archivo.name} ({Math.round(archivo.size / 1024)} KB)
                <button
                  type="button"
                  onClick={() => setArchivo(null)}
                  aria-label="Quitar archivo"
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', display: 'inline-flex' }}
                >
                  <X size={13} />
                </button>
              </span>
            )}
          </div>

          <div className="cot-ai-actions">
            <button type="submit" className="btn btn-primary cot-ai-submit" disabled={generando}>
              <Sparkles size={18} />
              {generando ? 'Estructurando fases, ítems y viáticos con IA…' : 'Construir Propuesta con IA'}
            </button>
            <button
              type="button"
              className="btn btn-light btn-sm"
              disabled={generando}
              onClick={onModoManual}
              style={{ color: '#475569' }}
            >
              O llenar manualmente desde cero
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default CotizacionAsistenteIA;
