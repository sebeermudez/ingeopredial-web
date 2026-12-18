import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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
  emisorTelefono?: string;
  emisorCorreo?: string;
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
  autoPrint?: boolean;
  onCerrar: () => void;
}

const ETIQ_VIATICO: Record<string, string> = {
  TRANSPORTE: 'Transporte',
  PEAJES: 'Peajes',
  ALOJAMIENTO: 'Alojamiento',
  ALIMENTACION: 'Alimentación',
  OTRO: 'Otro gasto',
};

const TELEFONO_CORPORATIVO_SAS = '313 697 0577';
const SITIO_WEB_SAS = 'ingeopredial.com';

function limpiarSignoPesos(texto: string | null | undefined): string {
  return String(texto || '').replace(/\$\s*\$+/g, '$');
}

function esReferenciaCorporativa(texto: string | null | undefined): boolean {
  return /ingeopredial/i.test(String(texto || ''));
}

function normalizarSoloDigitos(texto: string | null | undefined): string {
  return String(texto || '').replace(/\D/g, '');
}

function formatearAreaRef(
  areaTerreno?: number | null,
  areaConstruida?: number | null
): string {
  const fmt = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 });
  const partes: string[] = [];
  if (areaTerreno && Number(areaTerreno) > 0) {
    partes.push(`T: ${fmt.format(Number(areaTerreno))} m²`);
  }
  if (areaConstruida && Number(areaConstruida) > 0) {
    partes.push(`C: ${fmt.format(Number(areaConstruida))} m²`);
  }
  return partes.length > 0 ? partes.join(' / ') : '—';
}

function extraerItemsLista(texto: string): string[] {
  return limpiarSignoPesos(texto)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => l.replace(/^(?:\d+[.)]\s*|[-•▪◦*]\s*)/, '').trim())
    .filter(Boolean);
}

interface FilaHitoTabla {
  etiqueta: string;
  descripcion: string;
  condicion: string;
  porcentaje: string;
  valor: number;
}

interface FilaDetalleTabla {
  numero: number;
  nombre: string;
  detalleExtra: string;
  municipio: string;
  fmi: string;
  areaRef: string;
  valorGlobal: number;
  etapa: string;
}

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
    emisorTelefono,
    emisorCorreo,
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
    autoPrint = false,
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
  const autoPrintedRef = useRef(false);

  // Datos estrictamente separados por tipo de emisor
  const nombrePN =
    emisorNombre?.trim() && !esReferenciaCorporativa(emisorNombre)
      ? emisorNombre.trim()
      : 'Sebastián Bermúdez Téllez';
  const tituloPN =
    emisorCargoFirma?.trim() && !esReferenciaCorporativa(emisorCargoFirma)
      ? emisorCargoFirma.trim()
      : 'Ingeniero Catastral y Geodesta - Especialista en Avalúos';
  const regimenPN =
    emisorRegimenTributario?.trim() && !esReferenciaCorporativa(emisorRegimenTributario)
      ? emisorRegimenTributario.trim()
      : 'Persona Natural — No responsable de IVA (Cuenta de Cobro)';
  const notaTributariaPN =
    emisorNotaTributaria?.trim() && !esReferenciaCorporativa(emisorNotaTributaria)
      ? limpiarSignoPesos(emisorNotaTributaria.trim())
      : '';
  const telefonoPN =
    emisorTelefono?.trim() &&
    normalizarSoloDigitos(emisorTelefono) !== normalizarSoloDigitos(TELEFONO_CORPORATIVO_SAS)
      ? emisorTelefono.trim()
      : '';
  const correoPN =
    emisorCorreo?.trim() && !esReferenciaCorporativa(emisorCorreo)
      ? emisorCorreo.trim()
      : '';

  const nombreSAS = emisorNombre?.trim() || 'INGEOPREDIAL S.A.S.';
  const regimenSAS = emisorRegimenTributario?.trim() || 'Persona Jurídica — Régimen Ordinario';
  const telefonoSAS = emisorTelefono?.trim() || TELEFONO_CORPORATIVO_SAS;
  const correoSAS = emisorCorreo?.trim() || gestorCorreo || 'contacto@ingeopredial.com';
  const cargoSAS = emisorCargoFirma?.trim() || `Dirección Técnica y Comercial — ${nombreSAS}`;
  const notaTributariaSAS = emisorNotaTributaria?.trim()
    ? limpiarSignoPesos(emisorNotaTributaria.trim())
    : '';

  const esAvaluo = /aval[uú]o|valoraci[oó]n|peritaje/i.test(
    [
      tituloProyecto,
      objeto,
      alcanceGeneral,
      ...fases.flatMap((f) => [f.nombre, f.descripcion || '', f.entregables || '']),
    ].join(' ')
  );

  const netoHonorarios = Math.round(totales.baseGravable + totales.valorIva);
  const anticipoHon = Math.round(netoHonorarios * (pctAnticipoHonorarios / 100));
  const anticipoViat = Math.round(totales.subtotalViaticos * (pctAnticipoViaticos / 100));
  const totalAnticipo = anticipoHon + anticipoViat;
  const saldoEntrega = Math.max(0, totales.totalFinal - totalAnticipo);

  // Construir filas reales para tabla 3: Inversión y Forma de Pago
  const filasHitos: FilaHitoTabla[] = [];
  const totalFasesRef = fases.reduce((acc, f) => {
    const hon =
      f.subtotal_honorarios_cop ??
      (f.tipo_rubro === 'VIATICOS' ? 0 : Number(f.subtotal_cop || 0));
    const viat =
      f.subtotal_viaticos_cop ??
      (f.tipo_rubro === 'VIATICOS' ? Number(f.subtotal_cop || 0) : 0);
    return acc + hon + viat;
  }, 0);

  for (const fase of fases) {
    for (const h of fase.hitos_pago || []) {
      const pctGlobal =
        totales.totalFinal > 0 && fases.length > 1
          ? Math.round((Number(h.valor_cop || 0) / totales.totalFinal) * 1000) / 10
          : totalFasesRef > 0 && fases.length > 1
            ? Math.round((Number(h.valor_cop || 0) / totalFasesRef) * 1000) / 10
            : Number(h.porcentaje_fase || 0);

      filasHitos.push({
        etiqueta: fases.length > 1 ? `Fase ${fase.orden} — Hito ${fase.orden}.${h.orden}` : `Hito ${h.orden}`,
        descripcion: limpiarSignoPesos(h.descripcion),
        condicion: h.condicion_pago ? limpiarSignoPesos(h.condicion_pago) : 'Según cronograma de la propuesta',
        porcentaje: `${pctGlobal}%`,
        valor: Math.round(Number(h.valor_cop || 0)),
      });
    }
  }

  if (filasHitos.length === 0) {
    if (totalAnticipo > 0) {
      const pctIni =
        totales.totalFinal > 0
          ? Math.round((totalAnticipo / totales.totalFinal) * 1000) / 10
          : pctAnticipoHonorarios;
      filasHitos.push({
        etiqueta: 'Anticipo',
        descripcion: `${pctAnticipoHonorarios}% honorarios${totales.subtotalViaticos > 0 ? ` + ${pctAnticipoViaticos}% viáticos` : ''} al iniciar actividades`,
        condicion: 'Aprobación de propuesta y orden de inicio',
        porcentaje: `${pctIni}%`,
        valor: totalAnticipo,
      });
    }
    if (saldoEntrega > 0) {
      const pctSaldo =
        totales.totalFinal > 0
          ? Math.round((saldoEntrega / totales.totalFinal) * 1000) / 10
          : Math.max(0, 100 - pctAnticipoHonorarios);
      filasHitos.push({
        etiqueta: totalAnticipo > 0 ? 'Saldo Final' : 'Pago Único',
        descripcion: 'Contra entrega de productos técnicos e informe definitivo a satisfacción',
        condicion: 'Entrega a satisfacción',
        porcentaje: `${pctSaldo}%`,
        valor: saldoEntrega,
      });
    }
  }

  // Construir filas reales para tabla 4: Detalle de Unidades / Predios / Cúmulos
  const filasDetalle: FilaDetalleTabla[] =
    predios.length > 0
      ? predios.map((p, idx) => {
          const cant = Number(p.cantidad ?? 1) || 1;
          const unit = p.unidad || 'Predio';
          const sub =
            p.subtotal_cop !== undefined
              ? Math.round(Number(p.subtotal_cop))
              : Math.round(cant * Number(p.valor_unitario_cop || 0));
          const extraPartes: string[] = [];
          if (p.direccion?.trim()) extraPartes.push(p.direccion.trim());
          if (cant !== 1 || unit !== 'Predio') extraPartes.push(`${cant} ${unit}`);
          return {
            numero: idx + 1,
            nombre: limpiarSignoPesos(p.identificador_predio || `Unidad ${idx + 1}`),
            detalleExtra: limpiarSignoPesos(extraPartes.join(' • ')),
            municipio: p.municipio || municipioPrincipal || 'Bogotá D.C.',
            fmi: p.matricula_inmobiliaria?.trim() || p.codigo_catastral?.trim() || 'Por suministrar',
            areaRef: formatearAreaRef(p.area_terreno_m2, p.area_construida_m2),
            valorGlobal: sub,
            etapa: p.fase_orden ? `Fase ${p.fase_orden}` : fases.length === 1 ? 'Única' : 'General',
          };
        })
      : fases.map((f, idx) => {
          const hon =
            f.subtotal_honorarios_cop ??
            (f.tipo_rubro === 'VIATICOS' ? 0 : Number(f.subtotal_cop || 0));
          const viat =
            f.subtotal_viaticos_cop ??
            (f.tipo_rubro === 'VIATICOS' ? Number(f.subtotal_cop || 0) : 0);
          return {
            numero: idx + 1,
            nombre: limpiarSignoPesos(f.nombre || `Fase ${f.orden}`),
            detalleExtra: limpiarSignoPesos(f.entregables || f.descripcion || ''),
            municipio: municipioPrincipal || 'Bogotá D.C.',
            fmi: 'Por suministrar',
            areaRef: '—',
            valorGlobal: Math.round(hon + viat),
            etapa: `Fase ${f.orden}`,
          };
        });

  const itemsAlcance = extraerItemsLista(alcanceGeneral);
  const objetoTexto = objeto.trim()
    ? limpiarSignoPesos(objeto.trim())
    : `Prestar servicios profesionales especializados correspondientes a "${tituloProyecto || 'Servicios técnicos prediales'}" en ${municipioPrincipal || 'Bogotá D.C.'}, bajo estricto rigor técnico y normativo vigente.`;

  const datosBancariosLimpios =
    emisorDatosBancarios?.trim() && (!esPN || !esReferenciaCorporativa(emisorDatosBancarios))
      ? limpiarSignoPesos(emisorDatosBancarios.trim())
      : '';

  const exclusionesLimpias = exclusiones.trim()
    ? limpiarSignoPesos(exclusiones.trim())
    : 'No incluye impuestos, estampillas, tasas oficiales, certificaciones con costo, derechos notariales o de registro ni actividades técnicas adicionales no descritas expresamente en la presente propuesta.';

  const imprimir = useCallback(() => {
    const tituloPrevio = document.title;
    const safeConsec = (consecutivo || 'BORRADOR').replace(/[^a-zA-Z0-9._-]+/g, '_');
    document.title = `Cotizacion_${safeConsec}`;

    let restaurado = false;
    const restaurar = () => {
      if (restaurado) return;
      restaurado = true;
      document.title = tituloPrevio;
      window.removeEventListener('afterprint', restaurar);
    };

    window.addEventListener('afterprint', restaurar);
    window.print();
    window.setTimeout(restaurar, 2000);
  }, [consecutivo]);

  useEffect(() => {
    document.body.classList.add('cot-print-active');
    return () => {
      document.body.classList.remove('cot-print-active');
    };
  }, []);

  useEffect(() => {
    if (!autoPrint || autoPrintedRef.current) return;
    autoPrintedRef.current = true;
    const timer = window.setTimeout(() => {
      window.requestAnimationFrame(() => imprimir());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [autoPrint, imprimir]);

  const tipoFacturacionTexto = esPN
    ? 'Cuenta de Cobro — No responsable de IVA (0%)'
    : `Factura Electrónica — ${aplicaIva && totales.valorIva > 0 ? `IVA ${totales.pctIva}%` : 'Sin IVA (0%)'}`;

  const footerItems = esPN
    ? [
        nombrePN,
        emisorDocumento ? `C.C. ${emisorDocumento}` : '',
        telefonoPN ? `Tel: ${telefonoPN}` : '',
        correoPN,
        'Bogotá D.C., Colombia',
      ].filter(Boolean)
    : [
        nombreSAS,
        emisorDocumento ? `NIT ${emisorDocumento}` : '',
        `Tel / WhatsApp: ${telefonoSAS}`,
        correoSAS,
        SITIO_WEB_SAS,
        'Bogotá D.C., Colombia',
      ].filter(Boolean);

  return createPortal(
    <div className="cot-print-backdrop" onClick={onCerrar}>
      <div className="cot-print-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="cot-print-toolbar no-print">
          <strong style={{ color: '#0d2b45' }}>
            Vista Previa Imprimible / PDF — {consecutivo}
            {version > 1 ? ` (v${version})` : ''} • {esPN ? 'Persona Natural' : 'INGEOPREDIAL S.A.S.'}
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

        <article
          id="cotizacion-imprimible"
          className={`cot-print-sheet ${esPN ? 'cot-emisor-pn' : 'cot-emisor-sas'}`}
        >
          {/* ENCABEZADO 2 COLUMNAS */}
          <header className="cot-print-header">
            <div className="cot-print-brand">
              {esPN ? (
                <>
                  <div className="cot-print-emisor-name cot-print-emisor-name-pn">
                    {nombrePN.toUpperCase()}
                  </div>
                  <div className="cot-print-emisor-title">{tituloPN}</div>
                  {emisorDocumento && (
                    <div className="cot-print-emisor-meta">C.C. {emisorDocumento}</div>
                  )}
                  <div className="cot-print-emisor-meta">{regimenPN}</div>
                </>
              ) : (
                <>
                  <img
                    src="/assets/images/logo-ingeopredial.png"
                    alt="INGEOPREDIAL S.A.S."
                    className="cot-print-logo"
                    onError={(e) => {
                      if (!e.currentTarget.dataset.fallback) {
                        e.currentTarget.dataset.fallback = '1';
                        e.currentTarget.src = '/logo_ingeopredial.png';
                      } else {
                        e.currentTarget.style.display = 'none';
                      }
                    }}
                  />
                  <div className="cot-print-emisor-name">{nombreSAS}</div>
                  {emisorDocumento && (
                    <div className="cot-print-emisor-meta">NIT: {emisorDocumento}</div>
                  )}
                  <div className="cot-print-emisor-meta">{regimenSAS}</div>
                  <div className="cot-print-emisor-meta">
                    Tel / WhatsApp: {telefonoSAS} • {correoSAS} • {SITIO_WEB_SAS}
                  </div>
                </>
              )}
            </div>

            <div className="cot-print-docmeta">
              <div className="cot-print-kicker">PROPUESTA TÉCNICA Y ECONÓMICA</div>
              <div className="cot-print-consecutivo">
                No. {consecutivo}
                {version > 1 ? ` (v${version})` : ''}
              </div>
              <div>Bogotá D.C., {fechaHoy}</div>
              <div>Validez: {validezDias} días calendario</div>
              <div>Plazo estimado: {plazoDias} días hábiles</div>
            </div>
          </header>

          {/* CAJA DE CLIENTE Y REFERENCIA */}
          <section className="cot-print-client-box">
            <div className="cot-print-client-grid-2">
              <div>
                <span className="cot-print-label">Señores:</span>{' '}
                <strong>{clienteNombre || 'Por definir'}</strong>
              </div>
              <div>
                <span className="cot-print-label">NIT / C.C.:</span>{' '}
                <span>{clienteDocumento || 'Por suministrar'}</span>
              </div>
              <div>
                <span className="cot-print-label">Atención:</span>{' '}
                <span>{clienteCorreo || clienteNombre || 'Por suministrar'}</span>
              </div>
              <div>
                <span className="cot-print-label">Teléfono:</span>{' '}
                <span>{clienteTelefono || 'Por suministrar'}</span>
              </div>
              <div>
                <span className="cot-print-label">Facturación:</span>{' '}
                <span>{tipoFacturacionTexto}</span>
              </div>
              <div>
                <span className="cot-print-label">Municipio principal:</span>{' '}
                <span>{municipioPrincipal || 'Bogotá D.C.'}</span>
              </div>
            </div>
            <div className="cot-print-client-ref">
              <span className="cot-print-label">Alcance / Referencia:</span>{' '}
              <strong>{tituloProyecto || 'Propuesta de servicios técnicos'}</strong> — Plazo
              estimado de ejecución: {plazoDias} días hábiles.
            </div>
          </section>

          {/* 1. OBJETO DEL SERVICIO */}
          <section className="cot-print-sec cot-print-no-break">
            <h4>1. OBJETO DEL SERVICIO</h4>
            <p className="cot-print-justify">{objetoTexto}</p>
          </section>

          {/* 2. ALCANCE TÉCNICO, JURÍDICO Y ENTREGABLES */}
          <section className="cot-print-sec cot-print-no-break">
            <h4>2. ALCANCE TÉCNICO, JURÍDICO Y ENTREGABLES</h4>
            {itemsAlcance.length > 0 ? (
              <ol className="cot-print-ol">
                {itemsAlcance.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ol>
            ) : (
              <p className="cot-print-justify">
                Desarrollo técnico integral del servicio solicitado con entrega de informe oficial,
                memorias de cálculo y soportes digitales correspondientes.
              </p>
            )}

            {fases.some((f) => f.entregables?.trim() || f.descripcion?.trim()) && (
              <div className="cot-print-entregables">
                {fases.map((f) => (
                  <div key={f.orden} className="cot-print-entregable-row">
                    <strong>
                      {fases.length > 1 ? `Fase ${f.orden} (${f.nombre}): ` : 'Entregables: '}
                    </strong>
                    <span>
                      {limpiarSignoPesos(
                        f.entregables?.trim() || f.descripcion?.trim() || 'Productos técnicos de la fase.'
                      )}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {esAvaluo && (
              <p className="cot-print-raa-note">
                <strong>Certificación Valuatoria (RAA):</strong> El informe de avalúo comercial se
                entrega firmado por perito avaluador con registro vigente en el Registro Abierto de
                Avaluadores (RAA), conforme a la Resolución IGAC 941 de 2026 y el Decreto 1420 de
                1998.
              </p>
            )}
          </section>

          {/* 3. INVERSIÓN Y FORMA DE PAGO */}
          <section className="cot-print-sec cot-print-no-break">
            <h4>3. INVERSIÓN Y FORMA DE PAGO</h4>
            <table className="cot-print-table cot-print-table-striped">
              <thead>
                <tr>
                  <th style={{ width: '18%' }}>Hito</th>
                  <th>Descripción / Condición de Entrega</th>
                  <th className="num" style={{ width: '10%' }}>
                    %
                  </th>
                  <th className="num" style={{ width: '20%' }}>
                    Valor (COP)
                  </th>
                </tr>
              </thead>
              <tbody>
                {filasHitos.map((h, idx) => (
                  <tr key={idx}>
                    <td>
                      <strong>{h.etiqueta}</strong>
                    </td>
                    <td>
                      <div>{h.descripcion}</div>
                      {h.condicion && (
                        <div className="cot-print-muted">Condición: {h.condicion}</div>
                      )}
                    </td>
                    <td className="num">{h.porcentaje}</td>
                    <td className="num">
                      <strong>{formatoCOP(h.valor)}</strong>
                    </td>
                  </tr>
                ))}
                <tr className="cot-print-total-row">
                  <td colSpan={2}>
                    <strong>VALOR TOTAL DE LA PROPUESTA</strong>
                    <div className="cot-print-total-sub">
                      Plazo estimado: {plazoDias} días hábiles • {tipoFacturacionTexto}
                    </div>
                  </td>
                  <td className="num">
                    <strong>100%</strong>
                  </td>
                  <td className="num">
                    <strong>{formatoCOP(totales.totalFinal)}</strong>
                  </td>
                </tr>
              </tbody>
            </table>

            {notasFormaPago.trim() && (
              <p className="cot-print-note-inline">
                <strong>Nota sobre forma de pago:</strong> {limpiarSignoPesos(notasFormaPago.trim())}
              </p>
            )}
          </section>

          {/* 4. DETALLE DE UNIDADES / PREDIOS / CÚMULOS */}
          <section
            className={`cot-print-sec ${filasDetalle.length <= 6 ? 'cot-print-no-break' : ''}`}
          >
            <h4>4. DETALLE DE UNIDADES / PREDIOS / CÚMULOS</h4>
            <table className="cot-print-table cot-print-table-striped">
              <thead>
                <tr>
                  <th style={{ width: '5%' }}>#</th>
                  <th style={{ width: '26%' }}>Cúmulo / Predio</th>
                  <th style={{ width: '15%' }}>Municipio</th>
                  <th style={{ width: '16%' }}>FMI</th>
                  <th style={{ width: '12%' }}>Área Ref.</th>
                  <th className="num" style={{ width: '16%' }}>
                    Valor Global
                  </th>
                  <th style={{ width: '10%' }}>Etapa</th>
                </tr>
              </thead>
              <tbody>
                {filasDetalle.map((row) => (
                  <tr key={row.numero}>
                    <td>{row.numero}</td>
                    <td>
                      <strong>{row.nombre}</strong>
                      {row.detalleExtra && (
                        <div className="cot-print-muted">{row.detalleExtra}</div>
                      )}
                    </td>
                    <td>{row.municipio}</td>
                    <td>{row.fmi}</td>
                    <td>{row.areaRef}</td>
                    <td className="num">
                      <strong>{formatoCOP(row.valorGlobal)}</strong>
                    </td>
                    <td>{row.etapa}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {/* 5. VIÁTICOS Y RESUMEN ECONÓMICO CONSOLIDADO */}
          <section className="cot-print-sec cot-print-no-break">
            <h4>5. VIÁTICOS Y RESUMEN ECONÓMICO CONSOLIDADO</h4>

            {viaticos.length > 0 && (
              <table className="cot-print-table cot-print-table-striped" style={{ marginBottom: '0.75rem' }}>
                <thead>
                  <tr>
                    <th style={{ width: '15%' }}>Categoría</th>
                    <th>Descripción del Gasto</th>
                    <th style={{ width: '10%' }}>Etapa</th>
                    <th className="num" style={{ width: '12%' }}>
                      Cant. / Und.
                    </th>
                    <th className="num" style={{ width: '15%' }}>
                      Valor Unit.
                    </th>
                    <th className="num" style={{ width: '16%' }}>
                      Subtotal
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {viaticos.map((v, idx) => (
                    <tr key={idx}>
                      <td>{ETIQ_VIATICO[v.categoria] || v.categoria}</td>
                      <td>{limpiarSignoPesos(v.descripcion)}</td>
                      <td>{v.fase_orden ? `Fase ${v.fase_orden}` : 'General'}</td>
                      <td className="num">
                        {v.cantidad} {v.unidad}
                      </td>
                      <td className="num">{formatoCOP(v.valor_unitario_cop)}</td>
                      <td className="num">
                        <strong>{formatoCOP(v.subtotal_cop)}</strong>
                      </td>
                    </tr>
                  ))}
                  <tr className="cot-print-subtotal-row">
                    <td colSpan={5}>
                      <strong>Subtotal Viáticos y Gastos Reembolsables (sin IVA / sin descuento)</strong>
                    </td>
                    <td className="num">
                      <strong>{formatoCOP(totales.subtotalViaticos)}</strong>
                    </td>
                  </tr>
                </tbody>
              </table>
            )}

            <div className="cot-print-two-cols">
              <table className="cot-print-table cot-print-table-striped">
                <thead>
                  <tr>
                    <th>Concepto Económico Consolidado</th>
                    <th className="num" style={{ width: '32%' }}>
                      Valor (COP)
                    </th>
                  </tr>
                </thead>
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
                      <td>IVA / Régimen Tributario</td>
                      <td className="num">
                        {esPN ? 'No responsable (0%)' : 'No aplica IVA (0%)'}
                      </td>
                    </tr>
                  )}
                  {(totales.subtotalViaticos > 0 || viaticos.length > 0) && (
                    <tr>
                      <td>(+) Viáticos y Gastos Reembolsables</td>
                      <td className="num">
                        <strong>{formatoCOP(totales.subtotalViaticos)}</strong>
                      </td>
                    </tr>
                  )}
                  <tr className="cot-print-total-row">
                    <td>
                      <strong>GRAN TOTAL DE LA PROPUESTA</strong>
                    </td>
                    <td className="num">
                      <strong>{formatoCOP(totales.totalFinal)}</strong>
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className="cot-print-summary-card">
                <div className="cot-print-summary-title">Resumen de Desembolso</div>
                <div className="cot-print-summary-item">
                  <span>1. Anticipo al iniciar actividades</span>
                  <strong>{formatoCOP(totalAnticipo)}</strong>
                </div>
                <div className="cot-print-muted" style={{ marginBottom: '0.5rem' }}>
                  {pctAnticipoHonorarios}% honorarios ({formatoCOP(anticipoHon)})
                  {totales.subtotalViaticos > 0
                    ? ` + ${pctAnticipoViaticos}% viáticos (${formatoCOP(anticipoViat)})`
                    : ''}
                </div>
                <div className="cot-print-summary-item cot-print-summary-sep">
                  <span>2. Saldo contra entrega</span>
                  <strong>{formatoCOP(saldoEntrega)}</strong>
                </div>
              </div>
            </div>
          </section>

          {/* 6. EXCLUSIONES, CONDICIONES GENERALES Y FIRMA */}
          <section className="cot-print-sec cot-print-no-break">
            <h4>6. EXCLUSIONES Y CONDICIONES GENERALES</h4>
            <p className="cot-print-justify">
              <strong>Exclusiones:</strong> {exclusionesLimpias}
            </p>
            {fases.length > 1 && (
              <p className="cot-print-justify" style={{ marginTop: '0.35rem' }}>
                <strong>Independencia de fases:</strong> Cada fase podrá aprobarse y ejecutarse de
                manera independiente bajo sus propios hitos de pago y prerrequisitos técnicos. Los
                tiempos de estudio o respuesta de entidades externas son ajenos al contratista.
              </p>
            )}
            {(esPN ? notaTributariaPN : notaTributariaSAS) && (
              <p className="cot-print-justify" style={{ marginTop: '0.35rem' }}>
                <strong>Nota tributaria:</strong> {esPN ? notaTributariaPN : notaTributariaSAS}
              </p>
            )}
            {datosBancariosLimpios && (
              <p className="cot-print-justify" style={{ marginTop: '0.35rem' }}>
                <strong>Datos bancarios para pago:</strong> {datosBancariosLimpios}
              </p>
            )}

            <div className="cot-print-signature">
              <div>Cordialmente,</div>
              <div className="cot-print-sign-line" />
              {esPN ? (
                <>
                  <strong>{nombrePN}</strong>
                  <div>{tituloPN}</div>
                  <div className="cot-print-muted">
                    {[
                      emisorDocumento ? `C.C. ${emisorDocumento}` : '',
                      telefonoPN ? `Tel: ${telefonoPN}` : '',
                      correoPN,
                    ]
                      .filter(Boolean)
                      .join(' • ')}
                  </div>
                </>
              ) : (
                <>
                  <strong>{gestorNombre || nombreSAS}</strong>
                  <div>{cargoSAS}</div>
                  <div className="cot-print-muted">
                    {[
                      emisorDocumento ? `NIT ${emisorDocumento}` : nombreSAS,
                      `Tel / WhatsApp: ${telefonoSAS}`,
                      correoSAS,
                    ]
                      .filter(Boolean)
                      .join(' • ')}
                  </div>
                </>
              )}
            </div>
          </section>

          {/* PIE DE PÁGINA EXCLUSIVO DEL EMISOR */}
          <footer className="cot-print-footer">{footerItems.join(' • ')}</footer>
        </article>
      </div>
    </div>,
    document.body
  );
}

export default CotizacionVistaImprimible;
