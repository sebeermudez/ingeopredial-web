import { useState } from 'react';
import { Printer, X } from 'lucide-react';
import type {
  CotizacionFase,
  CotizacionPredio,
  CotizacionViatico,
  TipoEmisor,
} from '../../types/cotizaciones';
import { formatoCOP } from '../finanzas/api';

export interface CotizacionVistaImprimibleProps {
  consecutivo: string;
  version: number;
  tipoEmisor: TipoEmisor;
  emisorNombre: string;
  emisorDocumento: string;
  emisorRegimenTributario: string;
  emisorNotaTributaria: string;
  emisorDatosBancarios: string;
  emisorCargoFirma: string;
  aplicaIva: boolean;
  porcentajeIva: number;
  pctAnticipoHonorarios: number;
  pctAnticipoViaticos: number;
  notasFormaPago: string;
  clienteNombre: string;
  clienteDocumento: string;
  clienteTelefono: string;
  clienteCorreo: string;
  tituloProyecto: string;
  municipioPrincipal: string;
  plazoDias: number;
  validezDias: number;
  objeto: string;
  alcanceGeneral: string;
  exclusiones: string;
  fases: CotizacionFase[];
  predios: CotizacionPredio[];
  viaticos: CotizacionViatico[];
  totales: {
    subtotalHonorarios: number;
    subtotalViaticos: number;
    descuentoCop: number;
    descuentoPct: number;
    baseGravable: number;
    pctIva: number;
    valorIva: number;
    totalFinal: number;
  };
  gestorNombre: string;
  gestorCorreo: string;
  onCerrar: () => void;
}

const ETIQ_VIATICO: Record<string, string> = {
  TRANSPORTE: 'Transporte',
  PEAJES: 'Peajes',
  ALOJAMIENTO: 'Alojamiento',
  ALIMENTACION: 'Alimentación',
  OTRO: 'Otro gasto',
};

export function CotizacionVistaImprimible(props: CotizacionVistaImprimibleProps) {
  const {
    consecutivo,
    version,
    tipoEmisor,
    emisorNombre,
    emisorDocumento,
    emisorRegimenTributario,
    emisorNotaTributaria,
    emisorDatosBancarios,
    emisorCargoFirma,
    aplicaIva,
    pctAnticipoHonorarios,
    pctAnticipoViaticos,
    notasFormaPago,
    clienteNombre,
    clienteDocumento,
    clienteTelefono,
    clienteCorreo,
    tituloProyecto,
    municipioPrincipal,
    plazoDias,
    validezDias,
    objeto,
    alcanceGeneral,
    exclusiones,
    fases,
    predios,
    viaticos,
    totales,
    gestorNombre,
    gestorCorreo,
    onCerrar,
  } = props;

  const esPN = tipoEmisor === 'PERSONA_NATURAL';
  const [fechaHoy] = useState(() =>
    new Date().toLocaleDateString('es-CO', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })
  );

  const netoHonorarios = Math.round(totales.baseGravable + totales.valorIva);
  const anticipoHon = Math.round(netoHonorarios * (pctAnticipoHonorarios / 100));
  const anticipoViat = Math.round(totales.subtotalViaticos * (pctAnticipoViaticos / 100));
  const totalAnticipo = anticipoHon + anticipoViat;
  const saldoEntrega = Math.max(0, totales.totalFinal - totalAnticipo);

  const imprimir = () => {
    window.print();
  };

  let sec = 1;

  return (
    <div className="cot-print-backdrop" onClick={onCerrar}>
      <div className="cot-print-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="cot-print-toolbar no-print">
          <strong style={{ color: '#0d2b45' }}>
            Vista Previa Imprimible / PDF — {consecutivo} (v{version})
          </strong>
          <div className="fin-actions">
            <button type="button" className="btn btn-primary btn-sm" onClick={imprimir}>
              <Printer size={15} /> Imprimir / Guardar como PDF
            </button>
            <button type="button" className="btn btn-light btn-sm" onClick={onCerrar}>
              <X size={15} /> Cerrar
            </button>
          </div>
        </div>

        <article className="cot-print-sheet">
          {/* Encabezado dinámico según emisor */}
          <header className="cot-print-header">
            <div className="cot-print-brand">
              {!esPN ? (
                <>
                  <img
                    src="/assets/images/logo-ingeopredial.png"
                    alt="INGEOPREDIAL S.A.S."
                    className="cot-print-logo"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                  <div className="cot-print-emisor-name">{emisorNombre || 'INGEOPREDIAL S.A.S.'}</div>
                  {emisorDocumento && <div className="cot-print-emisor-meta">NIT: {emisorDocumento}</div>}
                </>
              ) : (
                <>
                  <div className="cot-print-emisor-name">{emisorNombre || 'Persona Natural'}</div>
                  {emisorDocumento && <div className="cot-print-emisor-meta">C.C.: {emisorDocumento}</div>}
                </>
              )}
              <div className="cot-print-emisor-meta">
                {emisorRegimenTributario ||
                  (esPN ? 'No responsable de IVA — Modalidad Cuenta de Cobro' : 'Persona Jurídica — Régimen Ordinario')}
              </div>
            </div>

            <div className="cot-print-docmeta">
              <div className="cot-print-kicker">PROPUESTA TÉCNICA Y ECONÓMICA</div>
              <div className="cot-print-consecutivo">
                {consecutivo} (v{version})
              </div>
              <div>Bogotá D.C., {fechaHoy}</div>
              <div>Validez de la oferta: {validezDias} días calendario</div>
              <div>Plazo estimado: {plazoDias} días hábiles</div>
            </div>
          </header>

          {/* Datos del cliente */}
          <section className="cot-print-client-box">
            <div>
              <strong>Señor(a) / Entidad:</strong> {clienteNombre || 'Por definir'}
            </div>
            <div className="cot-print-client-grid">
              <span>
                <strong>CC / NIT:</strong> {clienteDocumento || 'Por suministrar'}
              </span>
              <span>
                <strong>Teléfono:</strong> {clienteTelefono || 'Por suministrar'}
              </span>
              <span>
                <strong>Correo:</strong> {clienteCorreo || 'Por suministrar'}
              </span>
            </div>
            <div>
              <strong>Proyecto / Servicio:</strong> {tituloProyecto || 'Por definir'} —{' '}
              <strong>Municipio principal:</strong> {municipioPrincipal || 'Bogotá D.C.'}
            </div>
          </section>

          {objeto.trim() && (
            <section className="cot-print-sec">
              <h4>{sec++}. OBJETO DE LA PROPUESTA</h4>
              <p>{objeto}</p>
            </section>
          )}

          {alcanceGeneral.trim() && (
            <section className="cot-print-sec">
              <h4>{sec++}. ALCANCE TÉCNICO GENERAL</h4>
              <p style={{ whiteSpace: 'pre-line' }}>{alcanceGeneral}</p>
            </section>
          )}

          {/* Fases independientes con ítems/clústeres y subtotales separados */}
          <section className="cot-print-sec">
            <h4>{sec++}. ESTRUCTURA POR FASES, ÍTEMS Y FORMA DE PAGO</h4>
            {fases.map((fase) => {
              const itemsFase = predios.filter((p) => p.fase_orden === fase.orden);
              const viaticosFase = viaticos.filter((v) => v.fase_orden === fase.orden);
              const honFase =
                fase.subtotal_honorarios_cop ??
                (fase.tipo_rubro === 'VIATICOS' ? 0 : Number(fase.subtotal_cop || 0));
              const viatFase =
                viaticosFase.length > 0
                  ? viaticosFase.reduce((a, v) => a + Number(v.subtotal_cop || 0), 0)
                  : fase.subtotal_viaticos_cop ??
                    (fase.tipo_rubro === 'VIATICOS' ? Number(fase.subtotal_cop || 0) : 0);
              const totFase = honFase + viatFase;

              return (
                <div key={fase.orden} className="cot-print-fase">
                  <div className="cot-print-fase-head">
                    <div>
                      <strong>
                        Fase {fase.orden}: {fase.nombre}
                      </strong>
                      {Boolean(fase.es_prerrequisito) && <span className="cot-print-tag">Prerrequisito</span>}
                      {fase.depende_de_fase_orden && (
                        <span className="cot-print-tag">Requiere Fase {fase.depende_de_fase_orden}</span>
                      )}
                    </div>
                    <strong>{formatoCOP(totFase)}</strong>
                  </div>

                  <div className="cot-print-fase-sub">
                    <span>
                      Honorarios técnicos: <strong>{formatoCOP(honFase)}</strong>
                    </span>
                    <span>
                      Viáticos de fase: <strong>{formatoCOP(viatFase)}</strong>
                    </span>
                    {fase.plazo_dias && (
                      <span>
                        Plazo: <strong>{fase.plazo_dias} días hábiles</strong>
                      </span>
                    )}
                  </div>

                  {fase.descripcion?.trim() && <p style={{ marginTop: '0.35rem' }}>{fase.descripcion}</p>}
                  {fase.entregables?.trim() && (
                    <p style={{ marginTop: '0.25rem' }}>
                      <strong>Entregables:</strong> {fase.entregables}
                    </p>
                  )}

                  {itemsFase.length > 0 && (
                    <table className="cot-print-table">
                      <thead>
                        <tr>
                          <th>Ítem / Clúster</th>
                          <th>Ubicación / Catastro</th>
                          <th className="num">Cant.</th>
                          <th>Unidad</th>
                          <th className="num">Valor Unit.</th>
                          <th className="num">Subtotal</th>
                        </tr>
                      </thead>
                      <tbody>
                        {itemsFase.map((p, idx) => {
                          const cant = Number(p.cantidad ?? 1) || 1;
                          const sub = p.subtotal_cop ?? Math.round(cant * Number(p.valor_unitario_cop || 0));
                          return (
                            <tr key={idx}>
                              <td>
                                <strong>{p.identificador_predio}</strong>
                                {p.direccion ? ` — ${p.direccion}` : ''}
                              </td>
                              <td>
                                {p.municipio || municipioPrincipal}
                                {p.matricula_inmobiliaria ? ` | FMI: ${p.matricula_inmobiliaria}` : ''}
                                {p.codigo_catastral ? ` | Cat: ${p.codigo_catastral}` : ''}
                              </td>
                              <td className="num">{cant}</td>
                              <td>{p.unidad || 'Predio'}</td>
                              <td className="num">{formatoCOP(p.valor_unitario_cop)}</td>
                              <td className="num">
                                <strong>{formatoCOP(sub)}</strong>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}

                  {fase.hitos_pago.length > 0 && (
                    <table className="cot-print-table" style={{ marginTop: '0.45rem' }}>
                      <thead>
                        <tr>
                          <th>Hito</th>
                          <th>Forma de Pago de la Fase</th>
                          <th>Condición</th>
                          <th className="num">%</th>
                          <th className="num">Valor (COP)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {fase.hitos_pago.map((h, idx) => (
                          <tr key={idx}>
                            <td>
                              {fase.orden}.{h.orden}
                            </td>
                            <td>{h.descripcion}</td>
                            <td>{h.condicion_pago || '—'}</td>
                            <td className="num">{h.porcentaje_fase}%</td>
                            <td className="num">
                              <strong>{formatoCOP(h.valor_cop)}</strong>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              );
            })}
          </section>

          {/* Ítems generales no asociados a una fase específica */}
          {predios.some((p) => !p.fase_orden) && (
            <section className="cot-print-sec">
              <h4>{sec++}. RELACIÓN GENERAL DE PREDIOS / CLÚSTERES</h4>
              <table className="cot-print-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Ítem / Clúster</th>
                    <th>Ubicación / FMI / Catastro</th>
                    <th className="num">Cant.</th>
                    <th>Unidad</th>
                    <th className="num">Valor Unit.</th>
                    <th className="num">Subtotal</th>
                  </tr>
                </thead>
                <tbody>
                  {predios
                    .filter((p) => !p.fase_orden)
                    .map((p, idx) => {
                      const cant = Number(p.cantidad ?? 1) || 1;
                      const sub = p.subtotal_cop ?? Math.round(cant * Number(p.valor_unitario_cop || 0));
                      return (
                        <tr key={idx}>
                          <td>{idx + 1}</td>
                          <td>{p.identificador_predio}</td>
                          <td>
                            {p.municipio || municipioPrincipal} {p.direccion ? `— ${p.direccion}` : ''}
                            {p.matricula_inmobiliaria ? ` | FMI: ${p.matricula_inmobiliaria}` : ''}
                          </td>
                          <td className="num">{cant}</td>
                          <td>{p.unidad || 'Predio'}</td>
                          <td className="num">{formatoCOP(p.valor_unitario_cop)}</td>
                          <td className="num">
                            <strong>{formatoCOP(sub)}</strong>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </section>
          )}

          {/* Desglose separado de Viáticos y Gastos Reembolsables */}
          {viaticos.length > 0 && (
            <section className="cot-print-sec">
              <h4>{sec++}. VIÁTICOS Y GASTOS REEMBOLSABLES DE CAMPO</h4>
              <table className="cot-print-table">
                <thead>
                  <tr>
                    <th>Categoría</th>
                    <th>Descripción del Gasto</th>
                    <th>Fase</th>
                    <th className="num">Cant.</th>
                    <th>Unidad</th>
                    <th className="num">Valor Unit.</th>
                    <th className="num">Subtotal</th>
                  </tr>
                </thead>
                <tbody>
                  {viaticos.map((v, idx) => (
                    <tr key={idx}>
                      <td>{ETIQ_VIATICO[v.categoria] || v.categoria}</td>
                      <td>{v.descripcion}</td>
                      <td>{v.fase_orden ? `Fase ${v.fase_orden}` : 'General'}</td>
                      <td className="num">{v.cantidad}</td>
                      <td>{v.unidad}</td>
                      <td className="num">{formatoCOP(v.valor_unitario_cop)}</td>
                      <td className="num">
                        <strong>{formatoCOP(v.subtotal_cop)}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {/* Resumen Económico Consolidado y Esquema de Pago */}
          <section className="cot-print-sec cot-print-two-cols">
            <div>
              <h4>{sec++}. RESUMEN ECONÓMICO CONSOLIDADO</h4>
              <table className="cot-print-table">
                <tbody>
                  <tr>
                    <td>Subtotal Honorarios Técnicos</td>
                    <td className="num">
                      <strong>{formatoCOP(totales.subtotalHonorarios)}</strong>
                    </td>
                  </tr>
                  {totales.descuentoCop > 0 && (
                    <tr>
                      <td>(-) Descuento por volumen ({totales.descuentoPct}%)</td>
                      <td className="num">-{formatoCOP(totales.descuentoCop)}</td>
                    </tr>
                  )}
                  {!esPN && aplicaIva && totales.valorIva > 0 ? (
                    <>
                      <tr>
                        <td>Base Gravable Honorarios</td>
                        <td className="num">{formatoCOP(totales.baseGravable)}</td>
                      </tr>
                      <tr>
                        <td>(+) IVA ({totales.pctIva}%)</td>
                        <td className="num">{formatoCOP(totales.valorIva)}</td>
                      </tr>
                    </>
                  ) : (
                    <tr>
                      <td>IVA / Régimen</td>
                      <td className="num">{esPN ? 'No responsable de IVA (0%)' : 'No aplica IVA (0%)'}</td>
                    </tr>
                  )}
                  <tr>
                    <td>(+) Viáticos y Gastos Reembolsables</td>
                    <td className="num">
                      <strong>{formatoCOP(totales.subtotalViaticos)}</strong>
                    </td>
                  </tr>
                  <tr className="cot-print-total-row">
                    <td>
                      <strong>GRAN TOTAL PROPUESTA</strong>
                    </td>
                    <td className="num">
                      <strong>{formatoCOP(totales.totalFinal)}</strong>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div>
              <h4>{sec++}. ESQUEMA DE PAGO</h4>
              <div className="cot-print-pago-box">
                <div>
                  <strong>1. Anticipo al iniciar actividades:</strong> {formatoCOP(totalAnticipo)}
                  <div className="cot-print-muted">
                    ({pctAnticipoHonorarios}% de honorarios = {formatoCOP(anticipoHon)}
                    {totales.subtotalViaticos > 0
                      ? ` + ${pctAnticipoViaticos}% de viáticos = ${formatoCOP(anticipoViat)}`
                      : ''}
                    )
                  </div>
                </div>
                <div style={{ marginTop: '0.5rem' }}>
                  <strong>2. Saldo contra entrega a satisfacción:</strong> {formatoCOP(saldoEntrega)}
                </div>
                {notasFormaPago.trim() && <p style={{ marginTop: '0.45rem' }}>{notasFormaPago}</p>}
              </div>
            </div>
          </section>

          {/* Exclusiones y Notas Tributarias / Bancarias */}
          <section className="cot-print-sec">
            <h4>{sec}. EXCLUSIONES, NOTAS TRIBUTARIAS Y FIRMA</h4>
            {exclusiones.trim() && (
              <p>
                <strong>Exclusiones:</strong> {exclusiones}
              </p>
            )}
            {emisorNotaTributaria.trim() && (
              <p style={{ marginTop: '0.35rem' }}>
                <strong>Nota Tributaria:</strong> {emisorNotaTributaria}
              </p>
            )}
            {emisorDatosBancarios.trim() && (
              <p style={{ marginTop: '0.35rem' }}>
                <strong>Datos Bancarios para Pago:</strong> {emisorDatosBancarios}
              </p>
            )}

            <div className="cot-print-signature">
              <div>Cordialmente,</div>
              <div className="cot-print-sign-line" />
              <strong>{esPN ? emisorNombre : gestorNombre}</strong>
              <div>
                {emisorCargoFirma ||
                  (esPN ? 'Perito Valuador / Ingeniero Catastral' : `Dirección Técnica — ${emisorNombre}`)}
              </div>
              <div>
                {esPN ? (emisorDocumento ? `C.C. ${emisorDocumento}` : 'Cuenta de Cobro') : emisorDocumento ? `NIT ${emisorDocumento}` : emisorNombre}
                {' • '}Tel: 313 697 0577 • {gestorCorreo}
              </div>
            </div>
          </section>
        </article>
      </div>
    </div>
  );
}

export default CotizacionVistaImprimible;
