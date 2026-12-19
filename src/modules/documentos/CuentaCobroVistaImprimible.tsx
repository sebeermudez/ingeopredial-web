import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, SlidersHorizontal, X } from 'lucide-react';
import type { TipoEmisor } from '../../types/cotizaciones';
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
  esReferenciaCorporativa,
  escaparCssString,
  limpiarSignoPesos,
  normalizarSoloDigitos,
  numeroALetrasCOP,
  sanitizarParaNombreArchivo,
} from './utilidadesImpresion';
import '../cotizaciones/cotizaciones.css';
import './documentosImprimibles.css';

export interface CuentaCobroImprimibleData {
  consecutivoCC: string;
  consecutivoContrato: string;
  consecutivoCotizacion: string;
  tipoEmisor: TipoEmisor;
  emisorNombre: string;
  emisorDocumento: string;
  emisorCargo: string;
  emisorDireccion: string;
  emisorTelefono: string;
  emisorCorreo: string;
  clienteNombre: string;
  clienteDocumento: string;
  clienteTelefono: string;
  faseNumero: number;
  porcentaje: number;
  concepto: string;
  valorCobrar: number;
  valorTotalContrato: number;
  banco: string;
  tipoCuenta: string;
  numeroCuenta: string;
  titularCuenta: string;
  declaracionTributaria: string;
}

export interface CuentaCobroVistaImprimibleProps {
  data: CuentaCobroImprimibleData;
  autoPrint?: boolean;
  onCerrar: () => void;
}

export function CuentaCobroVistaImprimible({
  data,
  autoPrint = false,
  onCerrar,
}: CuentaCobroVistaImprimibleProps) {
  const [form, setForm] = useState<CuentaCobroImprimibleData>(data);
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
    : form.emisorCargo.trim() || `Dirección Técnica y Comercial — ${emisorNombreLimpio}`;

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

  const titularLimpio =
    form.titularCuenta.trim() && (!esPN || !esReferenciaCorporativa(form.titularCuenta))
      ? form.titularCuenta.trim()
      : emisorNombreLimpio;

  const conceptoLimpio = form.concepto.trim()
    ? limpiarSignoPesos(form.concepto.trim())
    : `Honorarios profesionales correspondientes a la Fase ${form.faseNumero} (${form.porcentaje}%) del Contrato No. ${form.consecutivoContrato || 'N/A'}${form.consecutivoCotizacion ? ` (Cotización ${form.consecutivoCotizacion})` : ''}.`;

  const declaracionDefault = esPN
    ? 'Certifico bajo la gravedad de juramento que pertenezco al grupo de personas naturales no responsables de IVA conforme al Artículo 437 Parágrafo 3 del Estatuto Tributario, y que los ingresos percibidos corresponden a honorarios por servicios profesionales independientes.'
    : 'Persona jurídica responsable conforme al régimen tributario vigente. Los valores facturados están sujetos a retenciones de ley según la calidad tributaria del contratante.';

  const declaracionLimpia =
    form.declaracionTributaria.trim() &&
    (!esPN || !esReferenciaCorporativa(form.declaracionTributaria))
      ? limpiarSignoPesos(form.declaracionTributaria.trim())
      : declaracionDefault;

  const imprimir = useCallback(() => {
    const tituloPrevio = document.title;
    const safeConsec = sanitizarParaNombreArchivo(form.consecutivoCC || 'CUENTA_COBRO');
    document.title = `CuentaCobro_${safeConsec}`;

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
  }, [form.consecutivoCC]);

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
          titularCuenta: esReferenciaCorporativa(prev.titularCuenta)
            ? NOMBRE_PN_DEFAULT
            : prev.titularCuenta,
        };
      }
      return {
        ...prev,
        tipoEmisor: 'INGEOPREDIAL_SAS',
        emisorNombre: NOMBRE_SAS_DEFAULT,
        emisorCargo: `Dirección Técnica y Comercial — ${NOMBRE_SAS_DEFAULT}`,
        emisorTelefono: prev.emisorTelefono.trim() || TELEFONO_CORPORATIVO_SAS,
        emisorCorreo: prev.emisorCorreo.trim() || CORREO_CORPORATIVO_SAS,
        titularCuenta: prev.titularCuenta.trim() || NOMBRE_SAS_DEFAULT,
      };
    });
  };

  const footerTexto = `${emisorNombreLimpio} | Cuenta de Cobro No. ${form.consecutivoCC || 'Borrador'} | Bogotá D.C., Colombia`;
  const pageCssDinamico = `@media print {
  @page doc-cuenta-cobro {
    size: letter;
    margin: 10mm 13mm 12mm 13mm;
    @bottom-center {
      content: "${escaparCssString(footerTexto)} - Página " counter(page) " de " counter(pages);
      font-family: 'Segoe UI', system-ui, -apple-system, Roboto, sans-serif;
      font-size: 7.2pt;
      color: #0d2b45;
      border-top: 0.75pt solid #0d2b45;
      padding-top: 2mm;
      width: 100%;
    }
  }
}`;

  const valorCobrarNum = Math.round(Number(form.valorCobrar) || 0);
  const valorTotalNum = Math.round(Number(form.valorTotalContrato) || 0);

  return createPortal(
    <div className="cot-print-backdrop" onClick={onCerrar}>
      <style>{pageCssDinamico}</style>
      <div className="cot-print-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="doc-print-toolbar no-print">
          <strong style={{ color: '#0d2b45', fontSize: '0.92rem' }}>
            Cuenta de Cobro — {form.consecutivoCC || 'BORRADOR'}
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
                <label>No. Cuenta de Cobro</label>
                <input
                  value={form.consecutivoCC}
                  onChange={(e) => setForm({ ...form, consecutivoCC: e.target.value })}
                />
              </div>
              <div className="doc-edit-field">
                <label>Nombre Emisor</label>
                <input
                  value={form.emisorNombre}
                  onChange={(e) => setForm({ ...form, emisorNombre: e.target.value })}
                />
              </div>
              <div className="doc-edit-field">
                <label>{esPN ? 'C.C. Emisor' : 'NIT Emisor'}</label>
                <input
                  value={form.emisorDocumento}
                  onChange={(e) => setForm({ ...form, emisorDocumento: e.target.value })}
                />
              </div>
              <div className="doc-edit-field">
                <label>Dirección Emisor</label>
                <input
                  value={form.emisorDireccion}
                  onChange={(e) => setForm({ ...form, emisorDireccion: e.target.value })}
                />
              </div>
              <div className="doc-edit-field">
                <label>{esPN ? 'Celular personal' : 'Teléfono / WhatsApp'}</label>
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
                <label>Entidad Bancaria</label>
                <input
                  value={form.banco}
                  onChange={(e) => setForm({ ...form, banco: e.target.value })}
                />
              </div>
              <div className="doc-edit-field">
                <label>Tipo de Cuenta</label>
                <input
                  value={form.tipoCuenta}
                  onChange={(e) => setForm({ ...form, tipoCuenta: e.target.value })}
                />
              </div>
              <div className="doc-edit-field">
                <label>Número de Cuenta</label>
                <input
                  value={form.numeroCuenta}
                  onChange={(e) => setForm({ ...form, numeroCuenta: e.target.value })}
                />
              </div>
              <div className="doc-edit-field">
                <label>Titular</label>
                <input
                  value={form.titularCuenta}
                  onChange={(e) => setForm({ ...form, titularCuenta: e.target.value })}
                />
              </div>
              <div className="doc-edit-field">
                <label>Valor a Cobrar (COP)</label>
                <input
                  type="number"
                  value={form.valorCobrar}
                  onChange={(e) => setForm({ ...form, valorCobrar: Number(e.target.value) || 0 })}
                />
              </div>
              <div className="doc-edit-field">
                <label>NIT / C.C. Cliente</label>
                <input
                  value={form.clienteDocumento}
                  onChange={(e) => setForm({ ...form, clienteDocumento: e.target.value })}
                />
              </div>
            </div>
            <div className="doc-edit-field" style={{ marginTop: '0.5rem' }}>
              <label>Concepto</label>
              <textarea
                rows={2}
                value={form.concepto}
                onChange={(e) => setForm({ ...form, concepto: e.target.value })}
              />
            </div>
          </div>
        )}

        <article
          id="cuenta-cobro-imprimible"
          className={`doc-print-sheet cc-sheet ${esPN ? 'doc-emisor-pn' : 'doc-emisor-sas'}`}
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
                  <div className="doc-emisor-meta">
                    Tel / WhatsApp: {emisorTelefonoLimpio} • {emisorCorreoLimpio} • {SITIO_WEB_SAS}
                  </div>
                </>
              )}
            </div>

            <div className="doc-print-meta">
              <div className="doc-print-kicker">CUENTA DE COBRO</div>
              <div className="doc-print-consecutivo">
                No. {form.consecutivoCC || 'BORRADOR'}
              </div>
              <div>Bogotá D.C., {fechaHoy}</div>
              <div>Ref.: Contrato {form.consecutivoContrato || 'N/A'}</div>
            </div>
          </header>

          {/* BLOQUE DE PARTES (SEÑORES / DEBE A) */}
          <section className="cc-partes-grid">
            <div className="cc-parte-card">
              <div className="cc-parte-label">SEÑORES</div>
              <div>
                <strong>{form.clienteNombre || 'Por definir'}</strong>
              </div>
              <div>
                <strong>NIT / C.C.:</strong> {form.clienteDocumento.trim() || 'Por suministrar'}
              </div>
              {form.clienteTelefono.trim() && (
                <div>
                  <strong>Teléfono:</strong> {form.clienteTelefono.trim()}
                </div>
              )}
              <div>
                <strong>Referencia:</strong> Contrato {form.consecutivoContrato || 'N/A'}
                {form.consecutivoCotizacion ? ` • Cot. ${form.consecutivoCotizacion}` : ''}
              </div>
            </div>

            <div className="cc-parte-card">
              <div className="cc-parte-label">DEBE A</div>
              <div>
                <strong>{emisorNombreLimpio}</strong>
              </div>
              <div>
                <strong>{esPN ? 'C.C.:' : 'NIT:'}</strong>{' '}
                {form.emisorDocumento.trim() || 'Por suministrar'}
              </div>
              {emisorDireccionLimpia && (
                <div>
                  <strong>Dirección:</strong> {emisorDireccionLimpia}
                </div>
              )}
              <div>
                <strong>Régimen:</strong> {esPN ? REGIMEN_PN_DEFAULT : REGIMEN_SAS_DEFAULT}
              </div>
              {emisorTelefonoLimpio && (
                <div>
                  <strong>Celular:</strong> {emisorTelefonoLimpio}
                </div>
              )}
              {emisorCorreoLimpio && (
                <div>
                  <strong>Correo:</strong> {emisorCorreoLimpio}
                </div>
              )}
            </div>
          </section>

          {/* LA SUMA DE */}
          <section className="cc-destacado-box">
            <div className="cc-destacado-kicker">LA SUMA DE:</div>
            <div className="cc-suma-monto">{formatoCOP(valorCobrarNum)}</div>
            <div className="cc-suma-letras">{numeroALetrasCOP(valorCobrarNum)}</div>
          </section>

          {/* POR CONCEPTO DE */}
          <section className="cc-concepto-box">
            <div className="cc-destacado-kicker" style={{ marginBottom: '0.18rem' }}>
              POR CONCEPTO DE:
            </div>
            <div>{conceptoLimpio}</div>
          </section>

          {/* TABLA REAL DE RESUMEN FINANCIERO */}
          <table className="doc-table">
            <thead>
              <tr>
                <th>Descripción del Concepto Financiero</th>
                <th className="num" style={{ width: '25%' }}>
                  Valor (COP)
                </th>
              </tr>
            </thead>
            <tbody>
              {valorTotalNum > 0 && valorTotalNum !== valorCobrarNum && (
                <tr>
                  <td>Valor total del contrato de referencia ({form.consecutivoContrato || 'N/A'})</td>
                  <td className="num">{formatoCOP(valorTotalNum)}</td>
                </tr>
              )}
              <tr>
                <td>
                  <strong>
                    Fase {form.faseNumero} ({form.porcentaje}%) — {conceptoLimpio}
                  </strong>
                </td>
                <td className="num">
                  <strong>{formatoCOP(valorCobrarNum)}</strong>
                </td>
              </tr>
              <tr>
                <td>IVA ({esPN ? 'No responsable — Art. 437 Par. 3 E.T.' : 'Según factura aplicable'})</td>
                <td className="num">{formatoCOP(0)}</td>
              </tr>
              <tr className="doc-total-row">
                <td>
                  <strong>TOTAL A PAGAR EN ESTA CUENTA DE COBRO</strong>
                </td>
                <td className="num">
                  <strong>{formatoCOP(valorCobrarNum)}</strong>
                </td>
              </tr>
            </tbody>
          </table>

          {/* INFORMACIÓN BANCARIA Y DECLARACIÓN TRIBUTARIA / ANEXOS */}
          <section className="cc-info-grid">
            <div className="cc-bank-box">
              <div className="cc-box-title">Información Bancaria para Pago</div>
              <div className="cc-bank-row">
                <span>Entidad Bancaria</span>
                <strong>{form.banco.trim() || 'Por confirmar'}</strong>
              </div>
              <div className="cc-bank-row">
                <span>Tipo de Cuenta</span>
                <strong>{form.tipoCuenta.trim() || 'Por confirmar'}</strong>
              </div>
              <div className="cc-bank-row">
                <span>Número de Cuenta</span>
                <strong>{form.numeroCuenta.trim() || 'Por confirmar'}</strong>
              </div>
              <div className="cc-bank-row">
                <span>Titular</span>
                <strong>{titularLimpio}</strong>
              </div>
            </div>

            <div className="cc-tax-box">
              <div className="cc-box-title">
                {esPN ? 'Declaración Tributaria (Art. 437 E.T.) y Anexos' : 'Nota Tributaria y Soportes'}
              </div>
              <p style={{ margin: 0, textAlign: 'justify' }}>{declaracionLimpia}</p>
              <div style={{ marginTop: '0.32rem', fontWeight: 700, color: '#0d2b45' }}>
                Anexos que acompañan esta cuenta de cobro:
              </div>
              <ul className="cc-anexos-list">
                <li>RUT actualizado</li>
                <li>Certificación Bancaria</li>
                <li>Copia de Cédula de Ciudadanía</li>
              </ul>
            </div>
          </section>

          {/* FIRMA */}
          <section className="cc-firma">
            <div>Atentamente,</div>
            <div className="doc-firma-line" />
            <strong>{emisorNombreLimpio}</strong>
            <div>{emisorCargoLimpio}</div>
            <div className="doc-muted">
              {[
                esPN
                  ? `C.C. ${form.emisorDocumento.trim() || 'Por suministrar'}`
                  : `NIT ${form.emisorDocumento.trim() || 'Por suministrar'}`,
                emisorTelefonoLimpio ? `Cel: ${emisorTelefonoLimpio}` : '',
                emisorCorreoLimpio,
              ]
                .filter(Boolean)
                .join(' • ')}
            </div>
          </section>

          <footer className="doc-screen-footer hide-on-print">{footerTexto}</footer>
        </article>
      </div>
    </div>,
    document.body
  );
}

export default CuentaCobroVistaImprimible;
