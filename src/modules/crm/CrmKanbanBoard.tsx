import { AlertCircle, FileText, RefreshCw } from 'lucide-react';
import {
  CANALES_CRM,
  ETAPAS_CRM,
  SOCIOS_CRM,
  TIPOS_CLIENTE_CRM,
} from '../../types/crm';
import type { CrmOportunidad, EtapaCrm } from '../../types/crm';
import { fechaCorta, formatoCOP } from '../finanzas/api';
import './crm.css';

interface CrmKanbanBoardProps {
  oportunidades: CrmOportunidad[];
  filtroSocio: string;
  filtroCanal: string;
  filtroTipo: string;
  busqueda: string;
  cargando: boolean;
  onFiltroSocio: (v: string) => void;
  onFiltroCanal: (v: string) => void;
  onFiltroTipo: (v: string) => void;
  onBusqueda: (v: string) => void;
  onRefrescar: () => void;
  onAbrirLead: (op: CrmOportunidad) => void;
  onCambiarEtapa: (op: CrmOportunidad, nuevaEtapa: EtapaCrm) => void;
}

export function CrmKanbanBoard({
  oportunidades,
  filtroSocio,
  filtroCanal,
  filtroTipo,
  busqueda,
  cargando,
  onFiltroSocio,
  onFiltroCanal,
  onFiltroTipo,
  onBusqueda,
  onRefrescar,
  onAbrirLead,
  onCambiarEtapa,
}: CrmKanbanBoardProps) {
  return (
    <>
      <div className="card" style={{ marginBottom: '1rem', padding: '1rem 1.25rem' }}>
        <div className="fin-toolbar" style={{ marginBottom: 0 }}>
          <div className="form-group">
            <label>Buscar lead / predio</label>
            <input
              placeholder="Cliente, empresa, municipio o WhatsApp…"
              value={busqueda}
              onChange={(e) => onBusqueda(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label>Socio Asignado</label>
            <select value={filtroSocio} onChange={(e) => onFiltroSocio(e.target.value)}>
              <option value="">Todos los socios</option>
              {SOCIOS_CRM.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label>Canal de Marketing</label>
            <select value={filtroCanal} onChange={(e) => onFiltroCanal(e.target.value)}>
              <option value="">Todos los canales</option>
              {CANALES_CRM.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label>Tipo de Cliente</label>
            <select value={filtroTipo} onChange={(e) => onFiltroTipo(e.target.value)}>
              <option value="">Todos (B2C y B2B)</option>
              {TIPOS_CLIENTE_CRM.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <button type="button" className="btn btn-secondary" onClick={onRefrescar} disabled={cargando}>
            <RefreshCw size={15} /> {cargando ? 'Actualizando…' : 'Actualizar'}
          </button>
        </div>
      </div>

      <div className="crm-kanban-wrap">
        {ETAPAS_CRM.map((etapaObj) => {
          const items = oportunidades.filter((o) => o.etapa === etapaObj.id);
          const sumaCol = items.reduce((acc, o) => acc + Number(o.valor_comercial_cop || 0), 0);

          return (
            <div key={etapaObj.id} className="crm-col">
              <div className={`crm-col-header etapa-${etapaObj.id}`}>
                <div className="crm-col-title">
                  <span>{etapaObj.label}</span>
                  <span className="fin-badge">{items.length}</span>
                </div>
                <div className="crm-col-sum">{formatoCOP(sumaCol)}</div>
              </div>

              <div className="crm-col-cards">
                {items.length === 0 ? (
                  <div className="fin-muted" style={{ textAlign: 'center', padding: '1.25rem 0.5rem' }}>
                    Sin oportunidades
                  </div>
                ) : (
                  items.map((op) => (
                    <div key={op.id} className={`crm-card ${op.seguimiento_vencido ? 'vencida' : ''}`}>
                      <div className="crm-card-title" onClick={() => onAbrirLead(op)}>
                        {op.cliente_nombre}
                      </div>
                      {op.empresa && (
                        <div className="crm-card-meta" style={{ fontWeight: 600 }}>
                          {op.empresa}
                        </div>
                      )}
                      <div className="crm-card-meta">
                        {op.servicio_interes || 'Servicio por definir'}
                        {op.municipio_predio ? ` • ${op.municipio_predio}` : ''}
                      </div>

                      <div className="fin-badges" style={{ marginBottom: '0.4rem' }}>
                        <span className="fin-badge azul">{op.canal_origen}</span>
                        <span className="fin-badge">{op.tipo_cliente}</span>
                        {op.seguimiento_vencido && (
                          <span className="fin-badge rojo" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                            <AlertCircle size={11} /> Seguimiento {fechaCorta(op.fecha_proximo_seguimiento)}
                          </span>
                        )}
                      </div>

                      <div className="crm-card-valor">
                        {formatoCOP(op.valor_comercial_cop)}
                        {op.cotizacion_vigente && (
                          <div className="fin-muted" style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontWeight: 500 }}>
                            <FileText size={11} /> {op.cotizacion_vigente.consecutivo} (v{op.cotizacion_vigente.version}) •{' '}
                            {op.cotizacion_vigente.estado}
                          </div>
                        )}
                      </div>

                      <div className="crm-card-footer">
                        <div className="fin-muted">
                          Socio: <strong>{op.socio_asignado}</strong>
                        </div>
                        <select
                          className="crm-card-select"
                          value={op.etapa}
                          onChange={(e) => onCambiarEtapa(op, e.target.value as EtapaCrm)}
                          aria-label={`Cambiar etapa de ${op.cliente_nombre}`}
                        >
                          {ETAPAS_CRM.map((dest) => (
                            <option key={dest.id} value={dest.id}>
                              Mover a: {dest.corto}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

export default CrmKanbanBoard;
