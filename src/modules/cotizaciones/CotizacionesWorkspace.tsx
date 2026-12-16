import { useCallback, useEffect, useState } from 'react';
import { Copy, ExternalLink, Eye, FilePlus2, Lock, RefreshCw, Upload } from 'lucide-react';
import type { CotizacionDetalle, CotizacionResumen, CotizacionesProps } from '../../types/cotizaciones';
import { ApiError, apiFetch, fechaCorta, formatoCOP } from '../finanzas/api';
import { CotizacionEditor } from './CotizacionEditor';
import { SubirDefinitivoModal } from './SubirDefinitivoModal';
import '../finanzas/finanzas.css';
import './cotizaciones.css';

function badgeEstado(estado: string): string {
  if (estado === 'APROBADA_CONGELADA') return 'verde';
  if (estado === 'APROBADA_PARCIAL') return 'azul';
  if (estado === 'REEMPLAZADA' || estado === 'ANULADA') return 'rojo';
  return 'ambar';
}

export function CotizacionesWorkspace({
  token,
  apiUrl,
  usuario,
  onSesionExpirada,
  onRefreshDashboard,
  leadPrefill,
  onLeadPrefillConsumido,
  cotizacionIdInicial,
  onCotizacionInicialConsumida,
}: CotizacionesProps) {
  const esSocio = usuario.rol === 'SOCIO_ADMIN';
  const [lista, setLista] = useState<CotizacionResumen[]>([]);
  const [filtroEstado, setFiltroEstado] = useState('');
  const [filtroEmisor, setFiltroEmisor] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');

  const [modoVista, setModoVista] = useState<'lista' | 'editor'>(() => (leadPrefill ? 'editor' : 'lista'));
  const [detalleActivo, setDetalleActivo] = useState<CotizacionDetalle | null>(null);
  const [modalDefinitivo, setModalDefinitivo] = useState<CotizacionDetalle | null>(null);

  const manejarError = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError && err.status === 401) {
        onSesionExpirada();
        return;
      }
      setError(err instanceof Error ? err.message : 'Error de comunicación con la API.');
    },
    [onSesionExpirada]
  );

  const cargarListado = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (filtroEstado) params.set('estado', filtroEstado);
      if (filtroEmisor) params.set('tipo_emisor', filtroEmisor);
      if (busqueda.trim()) params.set('q', busqueda.trim());
      const data = await apiFetch<{ cotizaciones: CotizacionResumen[] }>(
        apiUrl,
        token,
        `/api/cotizaciones${params.toString() ? `?${params}` : ''}`
      );
      setLista(data.cotizaciones || []);
    } catch (err) {
      manejarError(err);
    } finally {
      setCargando(false);
    }
  }, [apiUrl, token, filtroEstado, filtroEmisor, busqueda, manejarError]);

  useEffect(() => {
    cargarListado();
  }, [cargarListado]);

  const abrirCotizacion = useCallback(
    async (id: number) => {
      setError('');
      try {
        const detalle = await apiFetch<CotizacionDetalle>(apiUrl, token, `/api/cotizaciones/${id}`);
        setDetalleActivo(detalle);
        setModoVista('editor');
        onLeadPrefillConsumido?.();
      } catch (err) {
        manejarError(err);
      }
    },
    [apiUrl, token, manejarError, onLeadPrefillConsumido]
  );

  useEffect(() => {
    if (leadPrefill) {
      setDetalleActivo(null);
      setModoVista('editor');
    }
  }, [leadPrefill]);

  useEffect(() => {
    if (cotizacionIdInicial) {
      abrirCotizacion(cotizacionIdInicial).finally(() => {
        onCotizacionInicialConsumida?.();
      });
    }
  }, [cotizacionIdInicial, abrirCotizacion, onCotizacionInicialConsumida]);

  const clonarDesdeTabla = async (id: number) => {
    setError('');
    setMensaje('');
    try {
      const resp = await apiFetch<{ mensaje: string } & CotizacionDetalle>(apiUrl, token, `/api/cotizaciones/${id}/clonar`, {
        method: 'POST',
        body: {},
      });
      setMensaje(resp.mensaje);
      setDetalleActivo({
        cotizacion: resp.cotizacion,
        fases: resp.fases,
        predios: resp.predios,
        viaticos: resp.viaticos,
        documentos: resp.documentos,
        versiones_grupo: resp.versiones_grupo,
        proyecto: resp.proyecto,
        proyectos_fases: resp.proyectos_fases,
      });
      setModoVista('editor');
      cargarListado();
    } catch (err) {
      manejarError(err);
    }
  };

  const abrirModalDefinitivoDesdeTabla = async (id: number) => {
    setError('');
    try {
      const detalle = await apiFetch<CotizacionDetalle>(apiUrl, token, `/api/cotizaciones/${id}`);
      setModalDefinitivo(detalle);
    } catch (err) {
      manejarError(err);
    }
  };

  if (modoVista === 'editor') {
    return (
      <>
        <CotizacionEditor
          key={
            detalleActivo
              ? `${detalleActivo.cotizacion.id}-${detalleActivo.cotizacion.fecha_actualizacion}`
              : leadPrefill
                ? `lead-${leadPrefill.oportunidad_id}`
                : 'nueva'
          }
          apiUrl={apiUrl}
          token={token}
          usuario={usuario}
          detalleInicial={detalleActivo}
          leadPrefill={leadPrefill}
          onVolver={() => {
            setModoVista('lista');
            onLeadPrefillConsumido?.();
            cargarListado();
          }}
          onAbrirCotizacion={abrirCotizacion}
          onAbrirSubirDefinitivo={(d) => setModalDefinitivo(d)}
          onSesionExpirada={onSesionExpirada}
          onRefreshDashboard={onRefreshDashboard}
        />

        {modalDefinitivo && (
          <SubirDefinitivoModal
            apiUrl={apiUrl}
            token={token}
            detalle={modalDefinitivo}
            onClose={() => setModalDefinitivo(null)}
            onSuccess={(msg, actualizado) => {
              setModalDefinitivo(null);
              setDetalleActivo(actualizado);
              setMensaje(msg);
              onRefreshDashboard();
              cargarListado();
            }}
            onSesionExpirada={onSesionExpirada}
          />
        )}
      </>
    );
  }

  const aprobadas = lista.filter((c) => c.estado === 'APROBADA_CONGELADA' || c.estado === 'APROBADA_PARCIAL');
  const montoAprobado = aprobadas.reduce((a, c) => a + Number(c.total_final_cop || 0), 0);

  return (
    <>
      <div className="kpi-grid">
        <div className="kpi-card">
          <span>Cotizaciones / Versiones</span>
          <strong>{lista.length}</strong>
        </div>
        <div className="kpi-card green">
          <span>Aprobadas (Total / Parcial)</span>
          <strong>{aprobadas.length}</strong>
        </div>
        <div className="kpi-card green">
          <span>Monto Aprobado</span>
          <strong>{formatoCOP(montoAprobado)}</strong>
        </div>
      </div>

      <div className="card">
        <div className="fin-card-header">
          <h3>Gestor de Cotizaciones Multifase, Multipredio y Versionadas</h3>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setDetalleActivo(null);
              setModoVista('editor');
            }}
          >
            <FilePlus2 size={18} /> Nueva Cotización Estructurada
          </button>
        </div>

        <div className="fin-toolbar">
          <div className="form-group">
            <label>Buscar</label>
            <input
              placeholder="Consecutivo, cliente, proyecto o municipio…"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label>Estado</label>
            <select value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value)}>
              <option value="">Todos</option>
              <option value="BORRADOR">BORRADOR</option>
              <option value="EN_REVISION">EN_REVISION</option>
              <option value="APROBADA_PARCIAL">APROBADA_PARCIAL</option>
              <option value="APROBADA_CONGELADA">APROBADA_CONGELADA</option>
              <option value="REEMPLAZADA">REEMPLAZADA</option>
              <option value="ANULADA">ANULADA</option>
            </select>
          </div>
          <div className="form-group">
            <label>Emisor</label>
            <select value={filtroEmisor} onChange={(e) => setFiltroEmisor(e.target.value)}>
              <option value="">Todos</option>
              <option value="INGEOPREDIAL_SAS">INGEOPREDIAL S.A.S.</option>
              <option value="PERSONA_NATURAL">Persona Natural (Sin IVA)</option>
            </select>
          </div>
          <button type="button" className="btn btn-secondary" onClick={cargarListado} disabled={cargando}>
            <RefreshCw size={16} /> {cargando ? 'Cargando…' : 'Actualizar'}
          </button>
        </div>

        {error && <div className="alert-error">{error}</div>}
        {mensaje && <div className="fin-alert-ok">{mensaje}</div>}

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Consecutivo / Ver.</th>
                <th>Cliente / Proyecto</th>
                <th>Emisor</th>
                <th>Estructura</th>
                <th className="fin-num">Total COP</th>
                <th>Estado / Docs</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {lista.length === 0 ? (
                <tr>
                  <td colSpan={7} className="fin-empty">
                    {cargando
                      ? 'Cargando cotizaciones…'
                      : 'No hay cotizaciones estructuradas registradas aún. Cree la primera con el botón superior.'}
                  </td>
                </tr>
              ) : (
                lista.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <strong>{c.consecutivo}</strong>
                      <div className="fin-muted">
                        v{c.version} • {fechaCorta(c.fecha_creacion)}
                      </div>
                    </td>
                    <td>
                      <strong>{c.cliente_nombre}</strong>
                      <div className="fin-muted">
                        {c.titulo_proyecto} ({c.municipio_principal})
                      </div>
                    </td>
                    <td>
                      <span className={`fin-badge ${c.tipo_emisor === 'PERSONA_NATURAL' ? 'ambar' : 'azul'}`}>
                        {c.tipo_emisor === 'PERSONA_NATURAL' ? 'Persona Natural (0% IVA)' : 'INGEOPREDIAL S.A.S.'}
                      </span>
                      <div className="fin-muted">{c.emisor_nombre}</div>
                    </td>
                    <td>
                      {Number(c.fases_aprobadas || 0)}/{Number(c.total_fases || 0)} fase(s) aprob.
                      {Number(c.total_predios || 0) > 0 && (
                        <div className="fin-muted">{c.total_predios} ítem(s)</div>
                      )}
                      {Number(c.subtotal_viaticos_cop || 0) > 0 && (
                        <div className="fin-muted">Viáticos: {formatoCOP(c.subtotal_viaticos_cop)}</div>
                      )}
                    </td>
                    <td className="fin-num">
                      <strong>{formatoCOP(c.total_final_cop)}</strong>
                      {Number(c.valor_iva_cop || 0) > 0 && (
                        <div className="fin-muted">Incl. IVA {formatoCOP(c.valor_iva_cop)}</div>
                      )}
                    </td>
                    <td>
                      <span className={`fin-badge ${badgeEstado(c.estado)}`}>
                        {c.estado === 'APROBADA_CONGELADA' && <Lock size={11} style={{ marginRight: '0.2rem' }} />}
                        {c.estado}
                      </span>
                      {Number(c.total_documentos || 0) > 0 && (
                        <div className="fin-muted">{c.total_documentos} documento(s)</div>
                      )}
                      {c.archivo_definitivo_url && (
                        <div>
                          <a href={c.archivo_definitivo_url} target="_blank" rel="noreferrer" className="fin-muted">
                            <ExternalLink size={11} /> Definitivo Drive
                          </a>
                        </div>
                      )}
                    </td>
                    <td>
                      <div className="fin-actions">
                        <button type="button" className="btn btn-light btn-sm" onClick={() => abrirCotizacion(c.id)}>
                          <Eye size={14} /> Abrir
                        </button>
                        <button type="button" className="btn btn-light btn-sm" onClick={() => clonarDesdeTabla(c.id)}>
                          <Copy size={14} /> Clonar
                        </button>
                        {esSocio && c.estado !== 'APROBADA_CONGELADA' && c.estado !== 'ANULADA' && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => abrirModalDefinitivoDesdeTabla(c.id)}
                          >
                            <Upload size={14} /> Definitivo
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalDefinitivo && (
        <SubirDefinitivoModal
          apiUrl={apiUrl}
          token={token}
          detalle={modalDefinitivo}
          onClose={() => setModalDefinitivo(null)}
          onSuccess={(msg, actualizado) => {
            setModalDefinitivo(null);
            setDetalleActivo(actualizado);
            setMensaje(msg);
            onRefreshDashboard();
            cargarListado();
          }}
          onSesionExpirada={onSesionExpirada}
        />
      )}
    </>
  );
}

export default CotizacionesWorkspace;
