import { CalendarClock, ExternalLink, Eye, RefreshCw } from 'lucide-react';
import { ETAPAS_CRM, SOCIOS_CRM } from '../../types/crm';
import type { CrmOportunidad } from '../../types/crm';
import { fechaCorta, formatoCOP } from '../finanzas/api';
import { construirUrlWhatsApp, sugerirPlantillaPorEtapa } from './plantillasWhatsApp';
import './crm.css';

interface CrmAgendaHoyProps {
  oportunidades: CrmOportunidad[];
  hoy: string;
  filtroSocio: string;
  cargando: boolean;
  onFiltroSocio: (v: string) => void;
  onRefrescar: () => void;
  onAbrirLead: (op: CrmOportunidad) => void;
}

function diasAtraso(fechaSeg: string | null, hoy: string): number {
  if (!fechaSeg || !hoy) return 0;
  const f1 = new Date(`${fechaSeg.slice(0, 10)}T00:00:00Z`).getTime();
  const f2 = new Date(`${hoy.slice(0, 10)}T00:00:00Z`).getTime();
  return Math.max(0, Math.round((f2 - f1) / (1000 * 60 * 60 * 24)));
}

export function CrmAgendaHoy({
  oportunidades,
  hoy,
  filtroSocio,
  cargando,
  onFiltroSocio,
  onRefrescar,
  onAbrirLead,
}: CrmAgendaHoyProps) {
  const pendientes = oportunidades
    .filter((op) => op.seguimiento_vencido && (!filtroSocio || op.socio_asignado === filtroSocio))
    .sort((a, b) =>
      String(a.fecha_proximo_seguimiento || '').localeCompare(String(b.fecha_proximo_seguimiento || ''))
    );

  const labelEtapa = (id: string) => ETAPAS_CRM.find((e) => e.id === id)?.label || id;

  return (
    <div className="card">
      <div className="fin-card-header">
        <h3>
          <CalendarClock size={20} /> Agenda de Seguimiento Hoy ({hoy})
        </h3>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onRefrescar} disabled={cargando}>
          <RefreshCw size={14} /> Actualizar
        </button>
      </div>

      <div className="fin-toolbar">
        <div className="form-group" style={{ maxWidth: '320px' }}>
          <label>Filtrar por Socio</label>
          <select value={filtroSocio} onChange={(e) => onFiltroSocio(e.target.value)}>
            <option value="">Todos los socios</option>
            {SOCIOS_CRM.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Fecha Seguimiento</th>
              <th>Cliente / Empresa</th>
              <th>Etapa</th>
              <th>Socio Responsable</th>
              <th>Servicio / Municipio</th>
              <th className="fin-num">Valor COP</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {pendientes.length === 0 ? (
              <tr>
                <td colSpan={7} className="fin-empty">
                  ¡Al día! No hay seguimientos vencidos o programados para hoy.
                </td>
              </tr>
            ) : (
              pendientes.map((op) => {
                const atraso = diasAtraso(op.fecha_proximo_seguimiento, hoy);
                const pl = sugerirPlantillaPorEtapa(op);
                const waUrl = construirUrlWhatsApp(op.telefono_whatsapp, pl.generarMensaje(op));

                return (
                  <tr key={op.id}>
                    <td>
                      <strong>{fechaCorta(op.fecha_proximo_seguimiento)}</strong>
                      <div>
                        <span className={`fin-badge ${atraso > 0 ? 'rojo' : 'ambar'}`}>
                          {atraso > 0 ? `${atraso} día(s) de atraso` : 'Para hoy'}
                        </span>
                      </div>
                    </td>
                    <td>
                      <strong>{op.cliente_nombre}</strong>
                      {op.empresa && <div className="fin-muted">{op.empresa}</div>}
                      <div className="fin-muted">{op.canal_origen}</div>
                    </td>
                    <td>
                      <span className="fin-badge azul">{labelEtapa(op.etapa)}</span>
                    </td>
                    <td>{op.socio_asignado}</td>
                    <td>
                      {op.servicio_interes || 'Por definir'}
                      <div className="fin-muted">{op.municipio_predio || '—'}</div>
                    </td>
                    <td className="fin-num">
                      <strong>{formatoCOP(op.valor_comercial_cop)}</strong>
                    </td>
                    <td>
                      <div className="fin-actions">
                        <button type="button" className="btn btn-light btn-sm" onClick={() => onAbrirLead(op)}>
                          <Eye size={14} /> Abrir Ficha
                        </button>
                        {waUrl && (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="btn btn-primary btn-sm"
                            style={{ textDecoration: 'none' }}
                          >
                            <ExternalLink size={14} /> WhatsApp
                          </a>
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

export default CrmAgendaHoy;
