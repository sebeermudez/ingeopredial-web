import { useCallback, useEffect, useState } from 'react';
import { BarChart3, CalendarClock, Kanban, UserPlus } from 'lucide-react';
import type { CrmOportunidad, EtapaCrm, LeadCotizacionPrefill } from '../../types/crm';
import { ApiError, apiFetch } from '../finanzas/api';
import { CrmAgendaHoy } from './CrmAgendaHoy';
import { CrmDashboardAnalitico } from './CrmDashboardAnalitico';
import { CrmKanbanBoard } from './CrmKanbanBoard';
import { CrmLeadDrawer } from './CrmLeadDrawer';
import { CrmLeadModal } from './CrmLeadModal';
import '../finanzas/finanzas.css';
import './crm.css';

interface CrmWorkspaceProps {
  apiUrl: string;
  token: string;
  onSesionExpirada: () => void;
  onCrearCotizacionDesdeLead: (prefill: LeadCotizacionPrefill) => void;
  onAbrirCotizacionExistente: (cotizacionId: number) => void;
}

type SubVistaCrm = 'kanban' | 'agenda' | 'analitica';

export function CrmWorkspace({
  apiUrl,
  token,
  onSesionExpirada,
  onCrearCotizacionDesdeLead,
  onAbrirCotizacionExistente,
}: CrmWorkspaceProps) {
  const [subVista, setSubVista] = useState<SubVistaCrm>('kanban');
  const [oportunidades, setOportunidades] = useState<CrmOportunidad[]>([]);
  const [hoy, setHoy] = useState('');
  const [filtroSocio, setFiltroSocio] = useState('');
  const [filtroCanal, setFiltroCanal] = useState('');
  const [filtroTipo, setFiltroTipo] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');

  const [modalNuevo, setModalNuevo] = useState(false);
  const [drawerOp, setDrawerOp] = useState<CrmOportunidad | null>(null);
  const [drawerError, setDrawerError] = useState('');

  const manejarError = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError && err.status === 401) {
        onSesionExpirada();
        return;
      }
      setError(err instanceof Error ? err.message : 'Error de comunicación con el módulo CRM.');
    },
    [onSesionExpirada]
  );

  const cargarOportunidades = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (filtroSocio) params.set('socio_asignado', filtroSocio);
      if (filtroCanal) params.set('canal_origen', filtroCanal);
      if (filtroTipo) params.set('tipo_cliente', filtroTipo);
      if (busqueda.trim()) params.set('q', busqueda.trim());

      const data = await apiFetch<{ oportunidades: CrmOportunidad[]; hoy: string }>(
        apiUrl,
        token,
        `/api/crm/oportunidades${params.toString() ? `?${params}` : ''}`
      );
      setOportunidades(data.oportunidades || []);
      setHoy(data.hoy || '');
    } catch (err) {
      manejarError(err);
    } finally {
      setCargando(false);
    }
  }, [apiUrl, token, filtroSocio, filtroCanal, filtroTipo, busqueda, manejarError]);

  useEffect(() => {
    cargarOportunidades();
  }, [cargarOportunidades]);

  const cambiarEtapaRapido = async (op: CrmOportunidad, nuevaEtapa: EtapaCrm) => {
    if (op.etapa === nuevaEtapa) return;
    setError('');
    setMensaje('');
    try {
      const resp = await apiFetch<{ mensaje: string; oportunidad: CrmOportunidad }>(
        apiUrl,
        token,
        `/api/crm/oportunidades/${op.id}`,
        {
          method: 'PATCH',
          body: { etapa: nuevaEtapa },
        }
      );
      setOportunidades((prev) => prev.map((x) => (x.id === op.id ? resp.oportunidad : x)));
      setMensaje(`Oportunidad "${op.cliente_nombre}" movida a ${nuevaEtapa}.`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onSesionExpirada();
        return;
      }
      const msg = err instanceof Error ? err.message : 'No se pudo cambiar la etapa.';
      setDrawerError(msg);
      setDrawerOp({ ...op, etapa: nuevaEtapa });
    }
  };

  const vencidosCount = oportunidades.filter((o) => o.seguimiento_vencido).length;

  return (
    <>
      <div className="crm-subnav">
        <div className="crm-tabs">
          <button
            type="button"
            className={`btn ${subVista === 'kanban' ? 'btn-secondary' : 'btn-light'}`}
            onClick={() => setSubVista('kanban')}
          >
            <Kanban size={17} /> Tablero Kanban
          </button>
          <button
            type="button"
            className={`btn ${subVista === 'agenda' ? 'btn-secondary' : 'btn-light'}`}
            onClick={() => setSubVista('agenda')}
          >
            <CalendarClock size={17} /> Agenda Hoy
            {vencidosCount > 0 && (
              <span className="fin-badge rojo" style={{ marginLeft: '0.25rem' }}>
                {vencidosCount}
              </span>
            )}
          </button>
          <button
            type="button"
            className={`btn ${subVista === 'analitica' ? 'btn-secondary' : 'btn-light'}`}
            onClick={() => setSubVista('analitica')}
          >
            <BarChart3 size={17} /> Dashboard Analítico y ROI
          </button>
        </div>

        <button type="button" className="btn btn-primary" onClick={() => setModalNuevo(true)}>
          <UserPlus size={17} /> Nuevo Lead
        </button>
      </div>

      {error && <div className="alert-error">{error}</div>}
      {mensaje && <div className="fin-alert-ok">{mensaje}</div>}

      {subVista === 'kanban' && (
        <CrmKanbanBoard
          oportunidades={oportunidades}
          filtroSocio={filtroSocio}
          filtroCanal={filtroCanal}
          filtroTipo={filtroTipo}
          busqueda={busqueda}
          cargando={cargando}
          onFiltroSocio={setFiltroSocio}
          onFiltroCanal={setFiltroCanal}
          onFiltroTipo={setFiltroTipo}
          onBusqueda={setBusqueda}
          onRefrescar={cargarOportunidades}
          onAbrirLead={(op) => {
            setDrawerError('');
            setDrawerOp(op);
          }}
          onCambiarEtapa={cambiarEtapaRapido}
        />
      )}

      {subVista === 'agenda' && (
        <CrmAgendaHoy
          oportunidades={oportunidades}
          hoy={hoy}
          filtroSocio={filtroSocio}
          cargando={cargando}
          onFiltroSocio={setFiltroSocio}
          onRefrescar={cargarOportunidades}
          onAbrirLead={(op) => {
            setDrawerError('');
            setDrawerOp(op);
          }}
        />
      )}

      {subVista === 'analitica' && (
        <CrmDashboardAnalitico apiUrl={apiUrl} token={token} onSesionExpirada={onSesionExpirada} />
      )}

      {modalNuevo && (
        <CrmLeadModal
          apiUrl={apiUrl}
          token={token}
          onClose={() => setModalNuevo(false)}
          onCreated={(nueva) => {
            setModalNuevo(false);
            setMensaje(`Lead "${nueva.cliente_nombre}" registrado.`);
            cargarOportunidades();
          }}
          onSesionExpirada={onSesionExpirada}
        />
      )}

      {drawerOp && (
        <CrmLeadDrawer
          key={`${drawerOp.id}-${drawerOp.updated_at}-${drawerError}`}
          apiUrl={apiUrl}
          token={token}
          oportunidad={drawerOp}
          errorInicial={drawerError}
          onClose={() => {
            setDrawerOp(null);
            setDrawerError('');
          }}
          onUpdated={(actualizada) => {
            setOportunidades((prev) => prev.map((x) => (x.id === actualizada.id ? actualizada : x)));
            setDrawerOp(actualizada);
            setDrawerError('');
          }}
          onCrearCotizacionDesdeLead={(prefill) => {
            setDrawerOp(null);
            onCrearCotizacionDesdeLead(prefill);
          }}
          onAbrirCotizacionExistente={(cid) => {
            setDrawerOp(null);
            onAbrirCotizacionExistente(cid);
          }}
          onSesionExpirada={onSesionExpirada}
        />
      )}
    </>
  );
}

export default CrmWorkspace;
