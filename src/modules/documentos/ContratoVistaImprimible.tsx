import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, SlidersHorizontal, X } from 'lucide-react';
import type { CotizacionFase, CotizacionPredio, TipoEmisor } from '../../types/cotizaciones';
import { formatoCOP } from '../finanzas/api';
import {
  CORREO_CORPORATIVO_SAS,
  NOMBRE_PN_DEFAULT,
  NOMBRE_SAS_DEFAULT,
  REGIMEN_PN_DEFAULT,
  REGIMEN_SAS_DEFAULT,
  SITIO_WEB_SAS,
  TELEFONO_CORPORATIVO_SAS,
  TITULO_PN_DEFAULT,
  construirClausulasContrato,
  esReferenciaCorporativa,
  escaparCssString,
  formatearAreaRef,
  limpiarSignoPesos,
  normalizarSoloDigitos,
  sanitizarParaNombreArchivo,
} from './utilidadesImpresion';
import '../cotizaciones/cotizaciones.css';
import './documentosImprimibles.css';

export interface ContratoHitoInput {
  etiqueta: string;
  descripcion: string;
  porcentaje: number;
  valorCop: number;
}

export interface ContratoImprimibleData {
  consecutivoContrato: string;
  consecutivoCotizacion: string;
  tipoEmisor: TipoEmisor;
  emisorNombre: string;
  emisorDocumento: string;
  emisorCargo: string;
  emisorDireccion: string;
  emisorTelefono: string;
  emisorCorreo: string;
  emisorDatosBancarios: string;
  clienteNombre: string;
  clienteDocumento: string;
  clienteTelefono: string;
  clienteCorreo: string;
  clienteDireccion: string;
  tituloProyecto: string;
  municipioPrincipal: string;
  objeto: string;
  alcanceGeneral: string;
  exclusiones: string;
  valorTotal: number;
  plazoDias: number;
  hitos: ContratoHitoInput[];
  fases: CotizacionFase[];
  predios: CotizacionPredio[];
}

export interface ContratoVistaImprimibleProps {
  data: ContratoImprimibleData;
  autoPrint?: boolean;
  onCerrar: () => void;
}

export function ContratoVistaImprimible({
  data,
  autoPrint = false,
  onCerrar,
}: ContratoVistaImprimibleProps) {
  const [form, setForm] = useState<ContratoImprimibleData>(data);
  const [editOpen, setEditOpen] = useState(false);
  const autoPrintedRef = useRef(false);

  const [fechaHoy] = useState(() =>
    new Date().toLocaleDateString('es-CO', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })
  );

  const esPN = form.tipoEmisor === 'PERSONA_NATURAL';

  // Separación estricta de emisor
  const emisorNombreLimpio = esPN
    ? form.emisorNombre.trim() && !esReferenciaCorporativa(form.emisorNombre)
      ? form.emisorNombre.trim()
      : NOMBRE_PN_DEFAULT
    : form.emisorNombre.trim() || NOMBRE_SAS_DEFAULT;

  const emisorCargoLimpio = esPN
    ? form.emisorCargo.trim() && !esReferenciaCorporativa(form.emisorCargo)
      ? form.emisorCargo.trim()
      : TITULO_PN_DEFAULT
    : form.emisorCargo.trim() || `Representante Legal / Dirección Técnica — ${emisorNombreLimpio}`;

  const emisorTelefonoLimpio = esPN
    ? form.emisorTelefono.trim() &&
      normalizarSoloDigitos(form.emisorTelefono) !== normalizarSoloDigitos(TELEFONO_CORPORATIVO_SAS)
      ? form.emisorTelefono.trim()
      : ''
    : form.emisorTelefono.trim() || TELEFONO_CORPORATIVO_SAS;

  const emisorCorreoLimpio = esPN
    ? form.emisorCorreo.trim() && !esReferenciaCorporativa(form.emisorCorreo)
      ? form.emisorCorreo.trim()
      : ''
    : form.emisorCorreo.trim() || CORREO_CORPORATIVO_SAS;

  const emisorDireccionLimpia =
    form.emisorDireccion.trim() && (!esPN || !esReferenciaCorporativa(form.emisorDireccion))
      ? form.emisorDireccion.trim()
      : esPN
        ? ''
        : 'Bogotá D.C., Colombia';

  const datosBancariosLimpios =
    form.emisorDatosBancarios.trim() &&
    (!esPN || !esReferenciaCorporativa(form.emisorDatosBancarios))
      ? limpiarSignoPesos(form.emisorDatosBancarios.trim())
      : '';

  const esAvaluo = /aval[uú]o|valoraci[oó]n|peritaje/i.test(
    [
      form.tituloProyecto,
      form.objeto,
      form.alcanceGeneral,
      ...form.fases.flatMap((f) => [f.nombre, f.descripcion || '', f.entregables || '']),
    ].join(' ')
  );

  const hitosTabla = useMemo<ContratoHitoInput[]>(() => {
    if (form.hitos.length > 0) {
      return form.hitos.map((h) => ({
        ...h,
        etiqueta: limpiarSignoPesos(h.etiqueta),
        descripcion: limpiarSignoPesos(h.descripcion),
        valorCop: Math.round(Number(h.valorCop) || 0),
      }));
    }
    const mitad = Math.round(form.valorTotal * 0.5);
    return [
      {
        etiqueta: 'Hito 1 — Anticipo',
        descripcion: `Inicio de actividades y visita técnica en ${form.municipioPrincipal || 'Bogotá D.C.'}.`,
        porcentaje: 50,
        valorCop: mitad,
      },
      {
        etiqueta: 'Hito 2 — Saldo Final',
        descripcion: 'Contra entrega de productos técnicos e informe definitivo a satisfacción.',
        porcentaje: 50,
        valorCop: Math.max(0, Math.round(form.valorTotal) - mitad),
      },
    ];
  }, [form.hitos, form.municipioPrincipal, form.valorTotal]);

  const clausulas = useMemo(
    () =>
      construirClausulasContrato({
        esPN,
        contratistaNombre: emisorNombreLimpio,
        contratanteNombre: form.clienteNombre || 'EL CONTRATANTE',
        consecutivoCotizacion: form.consecutivoCotizacion || 'S/N',
        tituloProyecto: form.tituloProyecto,
        municipioPrincipal: form.municipioPrincipal,
        objeto: form.objeto,
        alcanceGeneral: form.alcanceGeneral,
        exclusiones: form.exclusiones,
        valorTotal: form.valorTotal,
        plazoDias: form.plazoDias,
        esAvaluo,
        fases: form.fases,
        predios: form.predios,
        datosBancarios: datosBancariosLimpios,
      }),
    [
      esPN,
      emisorNombreLimpio,
      form.clienteNombre,
      form.consecutivoCotizacion,
      form.tituloProyecto,
      form.municipioPrincipal,
      form.objeto,
      form.alcanceGeneral,
      form.exclusiones,
      form.valorTotal,
      form.plazoDias,
      esAvaluo,
      form.fases,
      form.predios,
      datosBancariosLimpios,
    ]
  );

  // Filas del Anexo 1
  const filasAnexo = useMemo(() => {
    if (form.predios.length > 0) {
      return form.predios.map((p, idx) => {
        const cant = Number(p.cantidad ?? 1) || 1;
        const unit = p.unidad || 'Predio';
        const sub =
          p.subtotal_cop !== undefined
            ? Math.round(Number(p.subtotal_cop))
            : Math.round(cant * Number(p.valor_unitario_cop || 0));
        return {
          numero: idx + 1,
          nombre: limpiarSignoPesos(p.identificador_predio || `Predio ${idx + 1}`),
          extra: [p.direccion?.trim(), cant !== 1 || unit !== 'Predio' ? `${cant} ${unit}` : '']
            .filter(Boolean)
            .join(' • '),
          municipio: p.municipio || form.municipioPrincipal || 'Bogotá D.C.',
          fmi: p.matricula_inmobiliaria?.trim() || p.codigo_catastral?.trim() || 'Por suministrar',
          areaRef: formatearAreaRef(p.area_terreno_m2, p.area_construida_m2),
          valorGlobal: sub,
          etapa: p.fase_orden ? `Fase ${p.fase_orden}` : form.fases.length <= 1 ? 'Única' : 'General',
        };
      });
    }
    if (form.fases.length > 0) {
      return form.fases.map((f, idx) => {
        const hon =
          f.subtotal_honorarios_cop ??
          (f.tipo_rubro === 'VIATICOS' ? 0 : Number(f.subtotal_cop || 0));
        const viat =
          f.subtotal_viaticos_cop ??
          (f.tipo_rubro === 'VIATICOS' ? Number(f.subtotal_cop || 0) : 0);
        return {
          numero: idx + 1,
          nombre: limpiarSignoPesos(f.nombre || `Fase ${f.orden}`),
          extra: limpiarSignoPesos(f.entregables || f.descripcion || ''),
          municipio: form.municipioPrincipal || 'Bogotá D.C.',
          fmi: 'Por suministrar',
          areaRef: '—',
          valorGlobal: Math.round(hon + viat),
          etapa: `Fase ${f.orden}`,
        };
      });
    }
    return [
      {
        numero: 1,
        nombre: limpiarSignoPesos(form.tituloProyecto || 'Servicio Contratado'),
        extra: '',
        municipio: form.municipioPrincipal || 'Bogotá D.C.',
        fmi: 'Por suministrar',
        areaRef: '—',
        valorGlobal: Math.round(form.valorTotal),
        etapa: 'Única',
      },
    ];
  }, [form.predios, form.fases, form.municipioPrincipal, form.tituloProyecto, form.valorTotal]);

  const totalAnexo = filasAnexo.reduce((acc, r) => acc + r.valorGlobal, 0);

  const imprimir = useCallback(() => {
    const tituloPrevio = document.title;
    const safeConsec = sanitizarParaNombreArchivo(form.consecutivoContrato || 'CONTRATO');
    document.title = `Contrato_${safeConsec}`;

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
  }, [form.consecutivoContrato]);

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

  const cambiarEmisor = (nuevo: TipoEmisor) => {
    setForm((prev) => {
      if (nuevo === 'PERSONA_NATURAL') {
        return {
          ...prev,
          tipoEmisor: 'PERSONA_NATURAL',
          emisorNombre:
            prev.emisorNombre && !esReferenciaCorporativa(prev.emisorNombre)
              ? prev.emisorNombre
              : NOMBRE_PN_DEFAULT,
          emisorCargo:
            prev.emisorCargo && !esReferenciaCorporativa(prev.emisorCargo)
              ? prev.emisorCargo
              : TITULO_PN_DEFAULT,
          emisorTelefono:
            normalizarSoloDigitos(prev.emisorTelefono) ===
            normalizarSoloDigitos(TELEFONO_CORPORATIVO_SAS)
              ? ''
              : prev.emisorTelefono,
          emisorCorreo: esReferenciaCorporativa(prev.emisorCorreo) ? '' : prev.emisorCorreo,
        };
      }
      return {
        ...prev,
        tipoEmisor: 'INGEOPREDIAL_SAS',
        emisorNombre: NOMBRE_SAS_DEFAULT,
        emisorCargo: `Dirección Técnica y Comercial — ${NOMBRE_SAS_DEFAULT}`,
        emisorTelefono: prev.emisorTelefono.trim() || TELEFONO_CORPORATIVO_SAS,
        emisorCorreo: prev.emisorCorreo.trim() || CORREO_CORPORATIVO_SAS,
      };
    });
  };

  const footerTexto = `${emisorNombreLimpio} | Contrato de Prestación de Servicios No. ${form.consecutivoContrato || 'Borrador'}`;
  const pageCssDinamico = `@media print {
  @page doc-contrato {
    size: letter;
    margin: 14mm 14mm 16mm 14mm;
    @bottom-center {
      content: "${escaparCssString(footerTexto)} | Página " counter(page) " de " counter(pages);
      font-family: 'Segoe UI', system-ui, -apple-system, Roboto, sans-serif;
      font-size: 7.5pt;
      color: #0d2b45;
      border-top: 0.75pt solid #0d2b45;
      padding-top: 2.5mm;
      width: 100%;
    }
  }
}`;

  return createPortal(
    <div className="cot-print-backdrop" onClick={onCerrar}>
      <style>{pageCssDinamico}</style>
      <div className="cot-print-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="doc-print-toolbar no-print">
          <strong style={{ color: '#0d2b45', fontSize: '0.92rem' }}>
            Contrato — {form.consecutivoContrato || 'BORRADOR'}
          </strong>
          <div className="fin-actions">
            <div className="doc-emisor-switch" role="group" aria-label="Tipo de emisor">
              <button
                type="button"
                className={esPN ? 'active' : ''}
                onClick={() => cambiarEmisor('PERSONA_NATURAL')}
              >
                Persona Natural
              </button>
              <button
                type="button"
                className={!esPN ? 'active' : ''}
                onClick={() => cambiarEmisor('INGEOPREDIAL_SAS')}
              >
                INGEOPREDIAL S.A.S.
              </button>
            </div>
            <button
              type="button"
              className="btn btn-light btn-sm"
              onClick={() => setEditOpen((prev) => !prev)}
            >
              <SlidersHorizontal size={14} /> {editOpen ? 'Ocultar edición' : 'Editar datos'}
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={imprimir}>
              <Printer size={15} /> Imprimir / Guardar como PDF
            </button>
            <button type="button" className="btn btn-light btn-sm" onClick={onCerrar}>
              <X size={15} /> Cerrar
            </button>
          </div>
        </div>

        {editOpen && (
          <div className="doc-edit-drawer no-print">
            <div className="doc-edit-grid">
              <div className="doc-edit-field">
                <label>No. Contrato</label>
                <input
                  value={form.consecutivoContrato}
                  onChange={(e) => setForm({ ...form, consecutivoContrato: e.target.value })}
                />
              </div>
              <div className="doc-edit-field">
                <label>Nombre Emisor / Contratista</label>
                <input
                  value={form.emisorNombre}
                  onChange={(e) => setForm({ ...form, emisorNombre: e.target.value })}
                />
              </div>
              <div className="doc-edit-field">
                <label>{esPN ? 'C.C. Contratista' : 'NIT Emisor'}</label>
                <input
                  value={form.emisorDocumento}
                  onChange={(e) => setForm({ ...form, emisorDocumento: e.target.value })}
                />
              </div>
              <div className="doc-edit-field">
                <label>{esPN ? 'Teléfono personal' : 'Teléfono / WhatsApp'}</label>
                <input
                  value={form.emisorTelefono}
                  onChange={(e) => setForm({ ...form, emisorTelefono: e.target.value })}
                />
              </div>
              <div className="doc-edit-field">
                <label>{esPN ? 'Correo personal' : 'Correo corporativo'}</label>
                <input
                  value={form.emisorCorreo}
                  onChange={(e) => setForm({ ...form, emisorCorreo: e.target.value })}
                />
              </div>
              <div className="doc-edit-field">
                <label>Dirección Contratista</label>
                <input
                  value={form.emisorDireccion}
                  onChange={(e) => setForm({ ...form, emisorDireccion: e.target.value })}
                />
              </div>
              <div className="doc-edit-field">
                <label>Cliente / Contratante</label>
                <input
                  value={form.clienteNombre}
                  onChange={(e) => setForm({ ...form, clienteNombre: e.target.value })}
                />
              </div>
              <div className="doc-edit-field">
                <label>NIT / C.C. Contratante</label>
                <input
                  value={form.clienteDocumento}
                  onChange={(e) => setForm({ ...form, clienteDocumento: e.target.value })}
                />
              </div>
              <div className="doc-edit-field">
                <label>Teléfono Contratante</label>
                <input
                  value={form.clienteTelefono}
                  onChange={(e) => setForm({ ...form, clienteTelefono: e.target.value })}
                />
              </div>
              <div className="doc-edit-field">
                <label>Datos bancarios (opcional)</label>
                <input
                  value={form.emisorDatosBancarios}
                  onChange={(e) => setForm({ ...form, emisorDatosBancarios: e.target.value })}
                />
              </div>
            </div>
          </div>
        )}

        <article
          id="contrato-imprimible"
          className={`doc-print-sheet ${esPN ? 'doc-emisor-pn' : 'doc-emisor-sas'}`}
        >
          {/* ENCABEZADO 2 COLUMNAS */}
          <header className="doc-print-header">
            <div>
              {esPN ? (
                <>
                  <div className="doc-emisor-name doc-emisor-name-pn">
                    {emisorNombreLimpio.toUpperCase()}
                  </div>
                  <div className="doc-emisor-title">{emisorCargoLimpio}</div>
                  {form.emisorDocumento.trim() && (
                    <div className="doc-emisor-meta">C.C. {form.emisorDocumento.trim()}</div>
                  )}
                  <div className="doc-emisor-meta">{REGIMEN_PN_DEFAULT}</div>
                </>
              ) : (
                <>
                  <img
                    src="/assets/images/logo-ingeopredial.png"
                    alt="INGEOPREDIAL S.A.S."
                    className="doc-print-logo"
                    onError={(e) => {
                      if (!e.currentTarget.dataset.fallback) {
                        e.currentTarget.dataset.fallback = '1';
                        e.currentTarget.src = '/logo_ingeopredial.png';
                      } else {
                        e.currentTarget.style.display = 'none';
                      }
                    }}
                  />
                  <div className="doc-emisor-name">{emisorNombreLimpio}</div>
                  {form.emisorDocumento.trim() && (
                    <div className="doc-emisor-meta">NIT: {form.emisorDocumento.trim()}</div>
                  )}
                  <div className="doc-emisor-meta">{REGIMEN_SAS_DEFAULT}</div>
                  <div className="doc-emisor-meta">
                    Tel / WhatsApp: {emisorTelefonoLimpio} • {emisorCorreoLimpio} • {SITIO_WEB_SAS}
                  </div>
                </>
              )}
            </div>

            <div className="doc-print-meta">
              <div className="doc-print-kicker">
                CONTRATO DE PRESTACIÓN DE SERVICIOS PROFESIONALES
              </div>
              <div className="doc-print-consecutivo">
                No. {form.consecutivoContrato || 'BORRADOR'}
              </div>
              <div>Bogotá D.C., {fechaHoy}</div>
              <div>Ref.: Cotización {form.consecutivoCotizacion || 'N/A'}</div>
            </div>
          </header>

          {/* COMPARECENCIA */}
          <section className="doc-comparecencia">
            Entre los suscritos a saber: por una parte,{' '}
            <strong>{form.clienteNombre || 'EL CONTRATANTE'}</strong>, identificado(a) con{' '}
            {form.clienteDocumento.trim() || 'documento por suministrar'}
            {form.clienteDireccion.trim() ? `, con domicilio en ${form.clienteDireccion.trim()}` : ''}
            {form.clienteTelefono.trim() ? ` y teléfono ${form.clienteTelefono.trim()}` : ''}, quien
            en adelante se denominará <strong>EL CONTRATANTE</strong>; y por la otra parte,{' '}
            <strong>{emisorNombreLimpio}</strong>, identificado(a) con{' '}
            {esPN
              ? `C.C. ${form.emisorDocumento.trim() || 'por suministrar'}`
              : `NIT ${form.emisorDocumento.trim() || 'por suministrar'}`}
            {emisorDireccionLimpia ? `, domiciliado(a) en ${emisorDireccionLimpia}` : ''}, quien en
            adelante se denominará <strong>EL CONTRATISTA</strong>, han acordado celebrar el
            presente Contrato de Prestación de Servicios Profesionales, regido por las siguientes
            cláusulas:
          </section>

          {/* CLÁUSULAS */}
          {clausulas.map((cl) => (
            <section key={cl.numero} className="doc-clausula">
              <h4 className="doc-clausula-title">
                {cl.numero}. {cl.titulo}
              </h4>
              {cl.parrafos.map((p, idx) => (
                <p key={idx}>{p}</p>
              ))}

              {cl.esClausulaValor && (
                <table className="doc-table">
                  <thead>
                    <tr>
                      <th style={{ width: '18%' }}>Hito</th>
                      <th>Etapa, Ruta Geográfica y Condición de Exigibilidad</th>
                      <th className="num" style={{ width: '10%' }}>
                        %
                      </th>
                      <th className="num" style={{ width: '20%' }}>
                        Valor (COP)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {hitosTabla.map((h, idx) => (
                      <tr key={idx}>
                        <td>
                          <strong>{h.etiqueta}</strong>
                        </td>
                        <td>{h.descripcion}</td>
                        <td className="num">{h.porcentaje}%</td>
                        <td className="num">
                          <strong>{formatoCOP(h.valorCop)}</strong>
                        </td>
                      </tr>
                    ))}
                    <tr className="doc-total-row">
                      <td colSpan={2}>
                        <strong>VALOR TOTAL DEL CONTRATO</strong>
                      </td>
                      <td className="num">
                        <strong>100%</strong>
                      </td>
                      <td className="num">
                        <strong>{formatoCOP(form.valorTotal)}</strong>
                      </td>
                    </tr>
                  </tbody>
                </table>
              )}
            </section>
          ))}

          {/* BLOQUE DE FIRMAS 2 COLUMNAS */}
          <section className="doc-firmas-grid">
            <div className="doc-firma-col">
              <div className="doc-firma-rol">EL CONTRATANTE</div>
              <div className="doc-firma-line" />
              <strong>{form.clienteNombre || 'Por definir'}</strong>
              <div>
                NIT / C.C.: {form.clienteDocumento.trim() || 'Por suministrar'}
              </div>
              {form.clienteTelefono.trim() && <div>Tel: {form.clienteTelefono.trim()}</div>}
              {form.clienteCorreo.trim() && <div>{form.clienteCorreo.trim()}</div>}
            </div>

            <div className="doc-firma-col">
              <div className="doc-firma-rol">EL CONTRATISTA</div>
              <div className="doc-firma-line" />
              <strong>{emisorNombreLimpio}</strong>
              <div>{emisorCargoLimpio}</div>
              <div>
                {esPN
                  ? `C.C.: ${form.emisorDocumento.trim() || 'Por suministrar'}`
                  : `NIT: ${form.emisorDocumento.trim() || 'Por suministrar'}`}
              </div>
              {emisorTelefonoLimpio && <div>Tel: {emisorTelefonoLimpio}</div>}
              {emisorCorreoLimpio && <div>{emisorCorreoLimpio}</div>}
            </div>
          </section>

          {/* ANEXO 1 EN PÁGINA NUEVA */}
          <section className="doc-anexo-page">
            <div className="doc-anexo-head">
              <h4>ANEXO 1 — RELACIÓN DE PREDIOS, CÚMULOS Y UNIDADES CONTRATADAS</h4>
              <div className="doc-muted">
                Contrato No. {form.consecutivoContrato || 'BORRADOR'} • Ref.: Cotización{' '}
                {form.consecutivoCotizacion || 'N/A'} • Cliente:{' '}
                {form.clienteNombre || 'Por definir'}
              </div>
            </div>

            <table className="doc-table">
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
                {filasAnexo.map((row) => (
                  <tr key={row.numero}>
                    <td>{row.numero}</td>
                    <td>
                      <strong>{row.nombre}</strong>
                      {row.extra && <div className="doc-muted">{row.extra}</div>}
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
                <tr className="doc-total-row">
                  <td colSpan={5}>
                    <strong>TOTAL ANEXO 1 ({filasAnexo.length} registro(s))</strong>
                  </td>
                  <td className="num">
                    <strong>{formatoCOP(totalAnexo)}</strong>
                  </td>
                  <td>
                    <strong>100%</strong>
                  </td>
                </tr>
              </tbody>
            </table>
          </section>

          <footer className="doc-screen-footer hide-on-print">
            {footerTexto} • Bogotá D.C., Colombia
          </footer>
        </article>
      </div>
    </div>,
    document.body
  );
}

export default ContratoVistaImprimible;
