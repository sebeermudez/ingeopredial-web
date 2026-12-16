import React, { useState } from 'react';
import { Download, ExternalLink, FileCheck2, FolderOpen, Link2, Trash2, Upload } from 'lucide-react';
import type {
  CategoriaDocumentoCotizacion,
  CotizacionDetalle,
  CotizacionDocumento,
  CotizacionFase,
  EstadoCotizacion,
} from '../../types/cotizaciones';
import { ApiError, apiFetch, fechaCorta } from '../finanzas/api';

interface CotizacionDocumentosPanelProps {
  apiUrl: string;
  token: string;
  cotizacionId: number;
  consecutivo: string;
  estadoCotizacion: EstadoCotizacion;
  fases: CotizacionFase[];
  documentos: CotizacionDocumento[];
  onActualizado: (detalle: CotizacionDetalle, mensaje: string) => void;
  onSesionExpirada: () => void;
}

const MAX_BYTES = 15 * 1024 * 1024;

const ETIQUETAS_CATEGORIA: Record<CategoriaDocumentoCotizacion, string> = {
  COTIZACION_FIRMADA_PDF: 'Cotización Final Firmada (PDF/DOCX)',
  ANEXO_TECNICO: 'Anexo Técnico (Excel / Planos / Certificados)',
  SOPORTE_APROBACION_OC: 'Soporte de Aprobación / Orden de Compra',
  OTRO_SOPORTE: 'Otro Soporte',
};

function leerArchivoBase64(file: File): Promise<string> {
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

function formatoTamano(bytes: number): string {
  if (!bytes) return 'Enlace Drive';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function CotizacionDocumentosPanel({
  apiUrl,
  token,
  cotizacionId,
  consecutivo,
  estadoCotizacion,
  fases,
  documentos,
  onActualizado,
  onSesionExpirada,
}: CotizacionDocumentosPanelProps) {
  const [categoria, setCategoria] = useState<CategoriaDocumentoCotizacion>('COTIZACION_FIRMADA_PDF');
  const [titulo, setTitulo] = useState('');
  const [faseId, setFaseId] = useState('');
  const [driveUrl, setDriveUrl] = useState('');
  const [notas, setNotas] = useState('');
  const [archivo, setArchivo] = useState<File | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState('');

  const anulada = estadoCotizacion === 'ANULADA';

  const seleccionarArchivo = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError('');
    const f = e.target.files?.[0] || null;
    if (!f) {
      setArchivo(null);
      return;
    }
    if (f.size > MAX_BYTES) {
      setError('El archivo supera el máximo permitido de 15 MB.');
      setArchivo(null);
      return;
    }
    setArchivo(f);
    if (!titulo.trim()) {
      setTitulo(f.name.replace(/\.[^.]+$/, ''));
    }
  };

  const subirDocumento = async () => {
    setError('');
    if (!archivo && !driveUrl.trim()) {
      setError('Seleccione un archivo o pegue un enlace externo de Google Drive.');
      return;
    }
    setSubiendo(true);
    try {
      const b64 = archivo ? await leerArchivoBase64(archivo) : undefined;
      const resp = await apiFetch<{ mensaje: string } & CotizacionDetalle>(
        apiUrl,
        token,
        `/api/cotizaciones/${cotizacionId}/documentos`,
        {
          method: 'POST',
          body: {
            categoria,
            titulo: titulo.trim() || archivo?.name || ETIQUETAS_CATEGORIA[categoria],
            fase_id: faseId ? Number(faseId) : null,
            nombre_archivo: archivo?.name,
            mime_type: archivo?.type || undefined,
            contenido_base64: b64,
            drive_url: driveUrl.trim() || undefined,
            notas: notas.trim() || undefined,
          },
        }
      );

      setArchivo(null);
      setTitulo('');
      setDriveUrl('');
      setNotas('');
      setFaseId('');

      onActualizado(
        {
          cotizacion: resp.cotizacion,
          fases: resp.fases,
          predios: resp.predios,
          viaticos: resp.viaticos,
          documentos: resp.documentos,
          versiones_grupo: resp.versiones_grupo,
          proyecto: resp.proyecto,
          proyectos_fases: resp.proyectos_fases,
        },
        resp.mensaje
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onSesionExpirada();
        return;
      }
      setError(err instanceof Error ? err.message : 'No se pudo adjuntar el documento.');
    } finally {
      setSubiendo(false);
    }
  };

  const descargarDoc = async (doc: CotizacionDocumento) => {
    setError('');
    try {
      const data = await apiFetch<{
        nombre_archivo: string;
        mime_type?: string | null;
        drive_url?: string | null;
        contenido_base64?: string | null;
      }>(apiUrl, token, `/api/cotizaciones/${cotizacionId}/documentos/${doc.id}/descargar`);
      if (data.contenido_base64) {
        const a = document.createElement('a');
        a.href = `data:${data.mime_type || 'application/octet-stream'};base64,${data.contenido_base64}`;
        a.download = data.nombre_archivo;
        a.click();
      } else if (data.drive_url) {
        window.open(data.drive_url, '_blank', 'noreferrer');
      } else {
        setError('Este documento solo tiene registro de metadatos; no se encontró copia local ni enlace Drive.');
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onSesionExpirada();
        return;
      }
      setError(err instanceof Error ? err.message : 'Error descargando documento.');
    }
  };

  const eliminarDoc = async (doc: CotizacionDocumento) => {
    if (!window.confirm(`¿Eliminar el documento "${doc.titulo}" de ${consecutivo}?`)) return;
    setError('');
    try {
      const resp = await apiFetch<{ mensaje: string } & CotizacionDetalle>(
        apiUrl,
        token,
        `/api/cotizaciones/${cotizacionId}/documentos/${doc.id}`,
        { method: 'DELETE' }
      );
      onActualizado(
        {
          cotizacion: resp.cotizacion,
          fases: resp.fases,
          predios: resp.predios,
          viaticos: resp.viaticos,
          documentos: resp.documentos,
          versiones_grupo: resp.versiones_grupo,
          proyecto: resp.proyecto,
          proyectos_fases: resp.proyectos_fases,
        },
        resp.mensaje
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onSesionExpirada();
        return;
      }
      setError(err instanceof Error ? err.message : 'No se pudo eliminar el documento.');
    }
  };

  const fasePorId = new Map(fases.filter((f) => f.id).map((f) => [f.id!, f]));

  return (
    <div className="card">
      <div className="fin-card-header">
        <h3>
          <FolderOpen size={18} style={{ verticalAlign: 'middle', marginRight: '0.45rem' }} />
          6. Documentos Definitivos, Anexos Técnicos y Soportes de Aprobación
        </h3>
        <span className="fin-badge azul">{documentos.length} documento(s)</span>
      </div>

      {error && <div className="alert-error">{error}</div>}

      {!anulada && (
        <div className="cot-docs-form">
          <div className="form-grid">
            <div className="form-group">
              <label>Categoría del Documento</label>
              <select
                value={categoria}
                disabled={subiendo}
                onChange={(e) => setCategoria(e.target.value as CategoriaDocumentoCotizacion)}
              >
                <option value="COTIZACION_FIRMADA_PDF">Cotización Final Firmada (PDF/DOCX)</option>
                <option value="ANEXO_TECNICO">Anexo Técnico (Excel predios, planos, certificados)</option>
                <option value="SOPORTE_APROBACION_OC">Soporte de Aprobación / Orden de Compra Cliente</option>
                <option value="OTRO_SOPORTE">Otro Soporte</option>
              </select>
            </div>
            <div className="form-group">
              <label>Título Descriptivo</label>
              <input
                disabled={subiendo}
                placeholder="Ej. Anexo Excel 24 predios o OC-2026-089"
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label>Fase Asociada (Opcional)</label>
              <select value={faseId} disabled={subiendo} onChange={(e) => setFaseId(e.target.value)}>
                <option value="">General (toda la cotización)</option>
                {fases
                  .filter((f) => f.id)
                  .map((f) => (
                    <option key={f.id} value={f.id}>
                      Fase {f.orden}: {f.nombre}
                    </option>
                  ))}
              </select>
            </div>
            <div className="form-group">
              <label>Adjuntar Archivo (máx. 15 MB)</label>
              <input
                type="file"
                disabled={subiendo}
                accept=".pdf,.docx,.doc,.xlsx,.xls,.csv,.png,.jpg,.jpeg,.zip,.dwg,.dxf"
                onChange={seleccionarArchivo}
              />
            </div>
          </div>

          <div className="form-grid">
            <div className="form-group">
              <label>
                <Link2 size={13} style={{ verticalAlign: 'middle', marginRight: '0.25rem' }} />
                O Enlace Externo Google Drive (Opcional)
              </label>
              <input
                disabled={subiendo}
                placeholder="https://drive.google.com/..."
                value={driveUrl}
                onChange={(e) => setDriveUrl(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label>Notas / Observaciones</label>
              <input
                disabled={subiendo}
                placeholder="Ej. Aprobado por correo del 12/12/2026"
                value={notas}
                onChange={(e) => setNotas(e.target.value)}
              />
            </div>
          </div>

          <div className="fin-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={subiendo || (!archivo && !driveUrl.trim())}
              onClick={subirDocumento}
            >
              <Upload size={14} /> {subiendo ? 'Respaldando en Drive…' : 'Adjuntar / Vincular Documento'}
            </button>
            <span className="fin-muted">
              Formatos: PDF, Word, Excel (.xlsx/.csv), imágenes, DWG/DXF y ZIP. Respaldo automático en Google Drive del expediente.
            </span>
          </div>
        </div>
      )}

      <div className="table-wrap" style={{ marginTop: '0.85rem' }}>
        <table>
          <thead>
            <tr>
              <th>Categoría</th>
              <th>Título y Archivo</th>
              <th>Fase</th>
              <th>Tamaño / Fecha</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {documentos.length === 0 ? (
              <tr>
                <td colSpan={5} className="fin-empty">
                  Aún no hay documentos o anexos cargados en esta cotización.
                </td>
              </tr>
            ) : (
              documentos.map((doc) => {
                const faseRel = doc.fase_id ? fasePorId.get(doc.fase_id) : undefined;
                const badgeClass =
                  doc.categoria === 'COTIZACION_FIRMADA_PDF'
                    ? 'verde'
                    : doc.categoria === 'SOPORTE_APROBACION_OC'
                      ? 'azul'
                      : 'ambar';
                const bloqueoEliminar =
                  estadoCotizacion === 'APROBADA_CONGELADA' && doc.categoria === 'COTIZACION_FIRMADA_PDF';

                return (
                  <tr key={doc.id}>
                    <td>
                      <span className={`fin-badge ${badgeClass}`}>
                        {doc.categoria === 'COTIZACION_FIRMADA_PDF' && (
                          <FileCheck2 size={11} style={{ marginRight: '0.2rem' }} />
                        )}
                        {ETIQUETAS_CATEGORIA[doc.categoria] || doc.categoria}
                      </span>
                    </td>
                    <td>
                      <strong>{doc.titulo}</strong>
                      <div className="fin-muted">{doc.nombre_archivo}</div>
                      {doc.notas && <div className="fin-muted">{doc.notas}</div>}
                    </td>
                    <td>{faseRel ? `Fase ${faseRel.orden}` : 'General'}</td>
                    <td>
                      <div>{formatoTamano(doc.tamano_bytes)}</div>
                      <div className="fin-muted">
                        {fechaCorta(doc.fecha_subida)}
                        {doc.subido_por_nombre ? ` • ${doc.subido_por_nombre}` : ''}
                      </div>
                    </td>
                    <td>
                      <div className="fin-actions">
                        <button type="button" className="btn btn-light btn-sm" onClick={() => descargarDoc(doc)}>
                          <Download size={13} /> Descargar
                        </button>
                        {doc.drive_url && (
                          <a
                            href={doc.drive_url}
                            target="_blank"
                            rel="noreferrer"
                            className="btn btn-light btn-sm"
                            style={{ textDecoration: 'none' }}
                          >
                            <ExternalLink size={13} /> Drive
                          </a>
                        )}
                        {!bloqueoEliminar && (
                          <button type="button" className="btn btn-danger btn-sm" onClick={() => eliminarDoc(doc)}>
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default CotizacionDocumentosPanel;
