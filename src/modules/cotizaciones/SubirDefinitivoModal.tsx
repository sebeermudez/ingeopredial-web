import React, { useState } from 'react';
import { Lock, Upload, X } from 'lucide-react';
import type { CotizacionDetalle } from '../../types/cotizaciones';
import { ApiError, apiFetch, formatoCOP } from '../finanzas/api';
import '../finanzas/finanzas.css';
import './cotizaciones.css';

interface SubirDefinitivoModalProps {
  apiUrl: string;
  token: string;
  detalle: CotizacionDetalle;
  onClose: () => void;
  onSuccess: (mensaje: string, actualizado: CotizacionDetalle) => void;
  onSesionExpirada: () => void;
}

const MAX_BYTES = 15 * 1024 * 1024;

function leerArchivoComoBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      const idx = res.indexOf('base64,');
      resolve(idx >= 0 ? res.slice(idx + 7) : res);
    };
    reader.onerror = () => reject(new Error('No se pudo leer el archivo seleccionado.'));
    reader.readAsDataURL(file);
  });
}

export function SubirDefinitivoModal({
  apiUrl,
  token,
  detalle,
  onClose,
  onSuccess,
  onSesionExpirada,
}: SubirDefinitivoModalProps) {
  const { cotizacion, fases } = detalle;
  const [archivo, setArchivo] = useState<File | null>(null);
  const [congelarAhora, setCongelarAhora] = useState(true);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState('');

  const seleccionarArchivo = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError('');
    const f = e.target.files?.[0] || null;
    if (!f) {
      setArchivo(null);
      return;
    }
    const nombre = f.name.toLowerCase();
    if (!nombre.endsWith('.docx') && !nombre.endsWith('.pdf')) {
      setError('Solo se permiten archivos definitivos .docx o .pdf.');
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

  const enviar = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!archivo) {
      setError('Seleccione el archivo definitivo (.docx o .pdf).');
      return;
    }
    setSubiendo(true);
    setError('');
    try {
      const b64 = await leerArchivoComoBase64(archivo);
      const resp = await apiFetch<{ mensaje: string } & CotizacionDetalle>(
        apiUrl,
        token,
        `/api/cotizaciones/${cotizacion.id}/definitivo`,
        {
          method: 'POST',
          body: {
            nombre_archivo: archivo.name,
            mime_type: archivo.type || undefined,
            contenido_base64: b64,
            congelar: congelarAhora,
            modo_proyecto: 'INDEPENDIENTE_POR_FASE',
          },
        }
      );
      onSuccess(resp.mensaje, {
        cotizacion: resp.cotizacion,
        fases: resp.fases,
        predios: resp.predios,
        viaticos: resp.viaticos,
        documentos: resp.documentos,
        versiones_grupo: resp.versiones_grupo,
        proyecto: resp.proyecto,
        proyectos_fases: resp.proyectos_fases,
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onSesionExpirada();
        return;
      }
      setError(err instanceof Error ? err.message : 'No se pudo subir la cotización definitiva.');
    } finally {
      setSubiendo(false);
    }
  };

  return (
    <div className="fin-modal-backdrop" onClick={() => !subiendo && onClose()}>
      <form className="fin-modal" style={{ maxWidth: '640px' }} onClick={(e) => e.stopPropagation()} onSubmit={enviar}>
        <div className="fin-modal-header">
          <h3>
            <Upload size={18} style={{ verticalAlign: 'middle', marginRight: '0.4rem' }} />
            Subir Cotización Definitiva — {cotizacion.consecutivo}
          </h3>
          <button type="button" className="fin-modal-close" onClick={onClose} disabled={subiendo} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <div className="fin-modal-body">
          {error && <div className="alert-error">{error}</div>}

          <div className="fin-preview" style={{ marginBottom: '1rem' }}>
            <div className="fin-preview-row">
              <span>Cliente</span>
              <strong>{cotizacion.cliente_nombre}</strong>
            </div>
            <div className="fin-preview-row">
              <span>Emisor</span>
              <span>
                {cotizacion.emisor_nombre} ({cotizacion.tipo_emisor === 'PERSONA_NATURAL' ? 'Sin IVA' : 'S.A.S.'})
              </span>
            </div>
            <div className="fin-preview-row">
              <span>Fases estructuradas</span>
              <span>{fases.length} fase(s)</span>
            </div>
            <div className="fin-preview-row total">
              <span>Valor Total a Sincronizar</span>
              <span>{formatoCOP(cotizacion.total_final_cop)}</span>
            </div>
          </div>

          <div className="cot-file-drop">
            <label style={{ display: 'block', fontWeight: 600, color: '#0d2b45', marginBottom: '0.5rem' }}>
              Archivo definitivo ajustado (.docx o .pdf, máx. 15 MB)
            </label>
            <input type="file" accept=".docx,.pdf" onChange={seleccionarArchivo} disabled={subiendo} />
            {archivo && (
              <div className="fin-muted" style={{ marginTop: '0.5rem' }}>
                Seleccionado: <strong>{archivo.name}</strong> ({Math.round(archivo.size / 1024)} KB)
              </div>
            )}
          </div>

          <label className="fin-check">
            <input
              type="checkbox"
              checked={congelarAhora}
              onChange={(e) => setCongelarAhora(e.target.checked)}
              disabled={subiendo}
            />
            <span>
              Congelar inmediatamente como <strong>APROBADA / CONGELADA</strong> y sincronizar con Proyectos, Cuentas por
              Cobrar y Liquidaciones (respaldo automático en Google Drive).
            </span>
          </label>
        </div>

        <div className="fin-modal-footer">
          <button type="button" className="btn btn-light" onClick={onClose} disabled={subiendo}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary" disabled={subiendo || !archivo}>
            <Lock size={16} />
            {subiendo ? 'Subiendo y sincronizando…' : congelarAhora ? 'Subir y Congelar' : 'Subir Definitivo'}
          </button>
        </div>
      </form>
    </div>
  );
}

export default SubirDefinitivoModal;
