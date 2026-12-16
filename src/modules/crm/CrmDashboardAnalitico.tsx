import { useCallback, useEffect, useState } from 'react';
import { BarChart3, RefreshCw } from 'lucide-react';
import type { CrmMetricas } from '../../types/crm';
import { ApiError, apiFetch, formatoCOP } from '../finanzas/api';
import './crm.css';

interface CrmDashboardAnaliticoProps {
  apiUrl: string;
  token: string;
  onSesionExpirada: () => void;
}

function isoHoyCO(): string {
  return new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function isoHaceDias(dias: number): string {
  return new Date(Date.now() - 5 * 60 * 60 * 1000 - dias * 86400 * 1000).toISOString().slice(0, 10);
}

export function CrmDashboardAnalitico({
  apiUrl,
  token,
  onSesionExpirada,
}: CrmDashboardAnaliticoProps) {
  const [fechaInicio, setFechaInicio] = useState('');
  const [fechaFin, setFechaFin] = useState('');
  const [metricas, setMetricas] = useState<CrmMetricas | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');

  const cargar = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (fechaInicio) params.set('fecha_inicio', fechaInicio);
      if (fechaFin) params.set('fecha_fin', fechaFin);
      const data = await apiFetch<CrmMetricas>(
        apiUrl,
        token,
        `/api/crm/metricas${params.toString() ? `?${params}` : ''}`
      );
      setMetricas(data);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onSesionExpirada();
        return;
      }
      setError(err instanceof Error ? err.message : 'No se pudieron cargar las métricas del CRM.');
    } finally {
      setCargando(false);
    }
  }, [apiUrl, token, fechaInicio, fechaFin, onSesionExpirada]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const maxCanalValor = Math.max(1, ...(metricas?.por_canal.map((c) => c.valor_ganado_cop) || [1]));
  const maxSocioValor = Math.max(1, ...(metricas?.por_socio.map((s) => s.valor_ganado_cop) || [1]));

  return (
    <>
      <div className="card" style={{ marginBottom: '1.25rem' }}>
        <div className="fin-card-header">
          <h3>
            <BarChart3 size={20} /> Dashboard Analítico y ROI Comercial
          </h3>
          <div className="fin-actions">
            <button
              type="button"
              className="btn btn-light btn-sm"
              onClick={() => {
                const hoy = isoHoyCO();
                setFechaInicio(`${hoy.slice(0, 8)}01`);
                setFechaFin(hoy);
              }}
            >
              Este mes
            </button>
            <button
              type="button"
              className="btn btn-light btn-sm"
              onClick={() => {
                setFechaInicio(isoHaceDias(30));
                setFechaFin(isoHoyCO());
              }}
            >
              Últimos 30 días
            </button>
            <button
              type="button"
              className="btn btn-light btn-sm"
              onClick={() => {
                setFechaInicio('');
                setFechaFin('');
              }}
            >
              Todo el historial
            </button>
          </div>
        </div>

        <div className="fin-toolbar" style={{ marginBottom: 0 }}>
          <div className="form-group">
            <label>Desde</label>
            <input type="date" value={fechaInicio} onChange={(e) => setFechaInicio(e.target.value)} />
          </div>
          <div className="form-group">
            <label>Hasta</label>
            <input type="date" value={fechaFin} onChange={(e) => setFechaFin(e.target.value)} />
          </div>
          <button type="button" className="btn btn-secondary" onClick={cargar} disabled={cargando}>
            <RefreshCw size={15} /> {cargando ? 'Calculando…' : 'Aplicar Filtro'}
          </button>
        </div>

        {error && <div className="alert-error" style={{ marginTop: '0.85rem' }}>{error}</div>}
      </div>

      {metricas && (
        <>
          <div className="kpi-grid">
            <div className="kpi-card">
              <span>Total Leads</span>
              <strong>{metricas.totales.total_leads}</strong>
            </div>
            <div className="kpi-card">
              <span>Cotizados</span>
              <strong>{metricas.totales.cotizados}</strong>
            </div>
            <div className="kpi-card green">
              <span>Ganados / Contratados</span>
              <strong>{metricas.totales.ganados}</strong>
            </div>
            <div className="kpi-card green">
              <span>Tasa de Conversión</span>
              <strong>{metricas.totales.tasa_conversion_pct} %</strong>
            </div>
            <div className="kpi-card">
              <span>Valor en Negociación</span>
              <strong>{formatoCOP(metricas.totales.valor_en_negociacion_cop)}</strong>
            </div>
            <div className="kpi-card green">
              <span>Valor Cerrado (Última Versión)</span>
              <strong>{formatoCOP(metricas.totales.valor_cerrado_cop)}</strong>
            </div>
            <div className="kpi-card">
              <span>Ticket Promedio Ganado</span>
              <strong>{formatoCOP(metricas.totales.ticket_promedio_cop)}</strong>
            </div>
            <div className="kpi-card" style={{ borderLeftColor: metricas.totales.seguimientos_vencidos > 0 ? '#b91c1c' : '#2d8a39' }}>
              <span>Seguimientos Vencidos</span>
              <strong style={{ color: metricas.totales.seguimientos_vencidos > 0 ? '#b91c1c' : '#0d2b45' }}>
                {metricas.totales.seguimientos_vencidos}
              </strong>
            </div>
          </div>

          <div className="crm-analytics-grid">
            {/* Rendimiento por Canal de Marketing */}
            <div className="card" style={{ marginBottom: 0 }}>
              <h3>Rendimiento y ROI por Canal de Marketing</h3>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Canal</th>
                      <th className="fin-num">Leads</th>
                      <th className="fin-num">Cotiz.</th>
                      <th className="fin-num">Ganados</th>
                      <th className="fin-num">% Cierre</th>
                      <th className="fin-num">Cerrado COP</th>
                    </tr>
                  </thead>
                  <tbody>
                    {metricas.por_canal.map((c) => {
                      const ancho = Math.round((c.valor_ganado_cop / maxCanalValor) * 100);
                      return (
                        <tr key={c.canal}>
                          <td>
                            <strong>{c.canal}</strong>
                            <div className="crm-bar-track">
                              <div className="crm-bar-fill" style={{ width: `${ancho}%` }} />
                            </div>
                          </td>
                          <td className="fin-num">{c.leads}</td>
                          <td className="fin-num">{c.cotizados}</td>
                          <td className="fin-num">{c.ganados}</td>
                          <td className="fin-num">{c.tasa_cierre_pct} %</td>
                          <td className="fin-num">
                            <strong>{formatoCOP(c.valor_ganado_cop)}</strong>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Comparativa de Cierre por Socio */}
            <div className="card" style={{ marginBottom: 0 }}>
              <h3>Desempeño Comercial por Socio</h3>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Socio</th>
                      <th className="fin-num">Leads</th>
                      <th className="fin-num">Cotiz.</th>
                      <th className="fin-num">Ganados</th>
                      <th className="fin-num">% Cierre</th>
                      <th className="fin-num">Cerrado COP</th>
                      <th className="fin-num">Vencidos</th>
                    </tr>
                  </thead>
                  <tbody>
                    {metricas.por_socio.map((s) => {
                      const ancho = Math.round((s.valor_ganado_cop / maxSocioValor) * 100);
                      return (
                        <tr key={s.socio}>
                          <td>
                            <strong>{s.socio}</strong>
                            <div className="crm-bar-track">
                              <div className="crm-bar-fill azul" style={{ width: `${ancho}%` }} />
                            </div>
                          </td>
                          <td className="fin-num">{s.leads}</td>
                          <td className="fin-num">{s.cotizados}</td>
                          <td className="fin-num">{s.ganados}</td>
                          <td className="fin-num">{s.tasa_cierre_pct} %</td>
                          <td className="fin-num">
                            <strong>{formatoCOP(s.valor_ganado_cop)}</strong>
                          </td>
                          <td className="fin-num">
                            <span className={`fin-badge ${s.seguimientos_vencidos > 0 ? 'rojo' : 'verde'}`}>
                              {s.seguimientos_vencidos}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="crm-analytics-grid">
            {/* Segmentos B2C vs B2B */}
            <div className="card" style={{ marginBottom: 0 }}>
              <h3>Segmentación: Cliente Directo B2C vs. Aliados B2B</h3>
              <div className="kpi-grid" style={{ marginBottom: '1rem' }}>
                <div className="kpi-card">
                  <span>B2C Directo ({metricas.segmentos_resumen.b2c.leads} leads)</span>
                  <strong>{formatoCOP(metricas.segmentos_resumen.b2c.valor_ganado_cop)}</strong>
                  <span className="fin-muted">Cierre: {metricas.segmentos_resumen.b2c.tasa_cierre_pct} %</span>
                </div>
                <div className="kpi-card green">
                  <span>Aliados B2B ({metricas.segmentos_resumen.b2b.leads} leads)</span>
                  <strong>{formatoCOP(metricas.segmentos_resumen.b2b.valor_ganado_cop)}</strong>
                  <span className="fin-muted">Cierre: {metricas.segmentos_resumen.b2b.tasa_cierre_pct} %</span>
                </div>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Tipo de Cliente</th>
                      <th>Segmento</th>
                      <th className="fin-num">Leads</th>
                      <th className="fin-num">Ganados</th>
                      <th className="fin-num">Cerrado COP</th>
                    </tr>
                  </thead>
                  <tbody>
                    {metricas.por_tipo_cliente.map((t) => (
                      <tr key={t.tipo_cliente}>
                        <td>{t.tipo_cliente}</td>
                        <td>
                          <span className={`fin-badge ${t.categoria === 'B2B' ? 'verde' : 'azul'}`}>{t.categoria}</span>
                        </td>
                        <td className="fin-num">{t.leads}</td>
                        <td className="fin-num">{t.ganados}</td>
                        <td className="fin-num">{formatoCOP(t.valor_ganado_cop)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Motivos de Pérdida */}
            <div className="card" style={{ marginBottom: 0 }}>
              <h3>Motivos de Pérdida / Postergación ({metricas.totales.perdidos})</h3>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Motivo</th>
                      <th className="fin-num">Cantidad</th>
                      <th className="fin-num">%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {metricas.motivos_perdida.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="fin-empty">
                          Sin oportunidades perdidas o postergadas en el rango seleccionado.
                        </td>
                      </tr>
                    ) : (
                      metricas.motivos_perdida.map((m) => (
                        <tr key={m.motivo}>
                          <td>{m.motivo}</td>
                          <td className="fin-num">{m.cantidad}</td>
                          <td className="fin-num">{m.porcentaje} %</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
}

export default CrmDashboardAnalitico;
