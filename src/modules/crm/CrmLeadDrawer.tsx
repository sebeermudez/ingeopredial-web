import React, { useEffect, useState } from 'react';
import {
  ExternalLink,
  FilePlus2,
  FileText,
  MessageCircle,
  Save,
  Send,
  X,
} from 'lucide-react';
import {
  CANALES_CRM,
  ETAPAS_CRM,
  MOTIVOS_PERDIDA_SUGERIDOS,
  SERVICIOS_CRM,
  SOCIOS_CRM,
  TIPOS_CLIENTE_CRM,
  TIPOS_INTERACCION_CRM,
} from '../../types/crm';
import type {
  CrmInteraccion,
  CrmOportunidad,
  EtapaCrm,
  LeadCotizacionPrefill,
} from '../../types/crm';
import { ApiError, apiFetch, fechaCorta, formatoCOP } from '../finanzas/api';
import {
  PLANTILLAS_WHATSAPP,
  construirUrlWhatsApp,
  sugerirPlantillaPorEtapa,
} from './plantillasWhatsApp';
import '../finanzas/finanzas.css';
import './crm.css';

interface CrmLeadDrawerProps {
  apiUrl: string;
  token: string;
  oportunidad: CrmOportunidad;
  errorInicial?: string;
  onClose: () => void;
  onUpdated: (actualizada: CrmOportunidad) => void;
  onCrearCotizacionDesdeLead: (prefill: LeadCotizacionPrefill) => void;
  onAbrirCotizacionExistente: (cotizacionId: number) => void;
  onSesionExpirada: () => void;
}

export function CrmLeadDrawer({
  apiUrl,
  token,
  oportunidad,
  errorInicial = '',
  onClose,
  onUpdated,
  onCrearCotizacionDesdeLead,
  onAbrirCotizacionExistente,
  onSesionExpirada,
}: CrmLeadDrawerProps) {
  const [op, setOp] = useState<CrmOportunidad>(oportunidad);
  const [interacciones, setInteracciones] = useState<CrmInteraccion[]>([]);
  const [cargandoDetalle, setCargandoDetalle] = useState(false);

  // Campos editables
  const [clienteNombre, setClienteNombre] = useState(oportunidad.cliente_nombre);
  const [empresa, setEmpresa] = useState(oportunidad.empresa || '');
  const [tipoCliente, setTipoCliente] = useState(oportunidad.tipo_cliente);
  const [telefono, setTelefono] = useState(oportunidad.telefono_whatsapp || '');
  const [correo, setCorreo] = useState(oportunidad.correo || '');
  const [canalOrigen, setCanalOrigen] = useState(oportunidad.canal_origen);
  const [servicioInteres, setServicioInteres] = useState(oportunidad.servicio_interes || '');
  const [municipioPredio, setMunicipioPredio] = useState(oportunidad.municipio_predio || '');
  const [valorEstimado, setValorEstimado] = useState(String(oportunidad.valor_estimado || 0));
  const [etapa, setEtapa] = useState<EtapaCrm>(oportunidad.etapa);
  const [motivoPerdida, setMotivoPerdida] = useState(oportunidad.motivo_perdida || '');
  const [socioAsignado, setSocioAsignado] = useState(oportunidad.socio_asignado);
  const [fechaSeg, setFechaSeg] = useState(oportunidad.fecha_proximo_seguimiento || '');
  const [contextoTecnico, setContextoTecnico] = useState(oportunidad.contexto_tecnico || '');

  // Preparar WhatsApp (solo abre wa.me como borrador)
  const plantillaSugerida = sugerirPlantillaPorEtapa(oportunidad);
  const [plantillaId, setPlantillaId] = useState(plantillaSugerida.id);
  const [mensajeWa, setMensajeWa] = useState(() => plantillaSugerida.generarMensaje(oportunidad));

  // Nueva interacción rápida
  const [tipoInt, setTipoInt] = useState<string>('Nota Técnica');
  const [detalleInt, setDetalleInt] = useState('');
  const [reprogramarFecha, setReprogramarFecha] = useState(oportunidad.fecha_proximo_seguimiento || '');

  const [guardando, setGuardando] = useState(false);
  const [registrandoInt, setRegistrandoInt] = useState(false);
  const [error, setError] = useState(errorInicial);
  const [mensaje, setMensaje] = useState('');

  useEffect(() => {
    let cancelado = false;
    setCargandoDetalle(true);
    apiFetch<{ oportunidad: CrmOportunidad; interacciones: CrmInteraccion[] }>(
      apiUrl,
      token,
      `/api/crm/oportunidades/${oportunidad.id}`
    )
      .then((data) => {
        if (cancelado) return;
        setOp(data.oportunidad);
        setInteracciones(data.interacciones || []);
      })
      .catch((err) => {
        if (cancelado) return;
        if (err instanceof ApiError && err.status === 401) onSesionExpirada();
      })
      .finally(() => {
        if (!cancelado) setCargandoDetalle(false);
      });
    return () => {
      cancelado = true;
    };
  }, [apiUrl, token, oportunidad.id, onSesionExpirada]);

  const cambiarPlantilla = (id: string) => {
    setPlantillaId(id);
    const pl = PLANTILLAS_WHATSAPP.find((p) => p.id === id);
    if (pl) {
      setMensajeWa(
        pl.generarMensaje({
          ...op,
          cliente_nombre: clienteNombre || op.cliente_nombre,
          empresa: empresa || null,
          socio_asignado: socioAsignado,
          servicio_interes: servicioInteres || null,
          municipio_predio: municipioPredio || null,
        })
      );
    }
  };

  const guardarFicha = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setMensaje('');
    setGuardando(true);
    try {
      const resp = await apiFetch<{ mensaje: string; oportunidad: CrmOportunidad }>(
        apiUrl,
        token,
        `/api/crm/oportunidades/${op.id}`,
        {
          method: 'PATCH',
          body: {
            cliente_nombre: clienteNombre,
            empresa: empresa || null,
            tipo_cliente: tipoCliente,
            telefono_whatsapp: telefono || null,
            correo: correo || null,
            canal_origen: canalOrigen,
            servicio_interes: servicioInteres || null,
            municipio_predio: municipioPredio || null,
            valor_estimado: Number(valorEstimado) || 0,
            etapa,
            motivo_perdida: etapa === '6_perdido_postergado' ? motivoPerdida : null,
            socio_asignado: socioAsignado,
            fecha_proximo_seguimiento: fechaSeg || null,
            contexto_tecnico: contextoTecnico || null,
          },
        }
      );
      setOp(resp.oportunidad);
      setMensaje(resp.mensaje);
      onUpdated(resp.oportunidad);
      const det = await apiFetch<{ interacciones: CrmInteraccion[] }>(
        apiUrl,
        token,
        `/api/crm/oportunidades/${op.id}`
      );
      setInteracciones(det.interacciones || []);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onSesionExpirada();
        return;
      }
      setError(err instanceof Error ? err.message : 'No se pudo actualizar la oportunidad.');
    } finally {
      setGuardando(false);
    }
  };

  const registrarInteraccion = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!detalleInt.trim()) return;
    setError('');
    setMensaje('');
    setRegistrandoInt(true);
    try {
      const bodyPayload: Record<string, unknown> = {
        tipo: tipoInt,
        detalle: detalleInt.trim(),
      };
      if (reprogramarFecha !== (op.fecha_proximo_seguimiento || '')) {
        bodyPayload.fecha_proximo_seguimiento = reprogramarFecha || null;
      }
      const resp = await apiFetch<{ interaccion: CrmInteraccion }>(
        apiUrl,
        token,
        `/api/crm/oportunidades/${op.id}/interacciones`,
        {
          method: 'POST',
          body: bodyPayload,
        }
      );
      setInteracciones((prev) => [resp.interaccion, ...prev]);
      setDetalleInt('');
      if (reprogramarFecha !== (op.fecha_proximo_seguimiento || '')) {
        setFechaSeg(reprogramarFecha);
      }
      const refrescada = await apiFetch<{ oportunidad: CrmOportunidad }>(
        apiUrl,
        token,
        `/api/crm/oportunidades/${op.id}`
      );
      setOp(refrescada.oportunidad);
      onUpdated(refrescada.oportunidad);
      setMensaje('Interacción registrada en la bitácora.');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onSesionExpirada();
        return;
      }
      setError(err instanceof Error ? err.message : 'Error registrando interacción.');
    } finally {
      setRegistrandoInt(false);
    }
  };

  const urlWhatsApp = construirUrlWhatsApp(telefono || op.telefono_whatsapp, mensajeWa);

  return (
    <div className="crm-drawer-backdrop" onClick={onClose}>
      <div className="crm-drawer" onClick={(e) => e.stopPropagation()}>
        <div className="crm-drawer-header">
          <div>
            <h3>{op.cliente_nombre}</h3>
            <div style={{ fontSize: '0.8rem', color: '#cbd5e1', marginTop: '0.2rem' }}>
              {op.empresa ? `${op.empresa} • ` : ''}
              {op.tipo_cliente} • Canal: {op.canal_origen}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar panel"
            style={{ background: 'transparent', border: 'none', color: '#ffffff', cursor: 'pointer' }}
          >
            <X size={22} />
          </button>
        </div>

        <div className="crm-drawer-body">
          {error && <div className="alert-error">{error}</div>}
          {mensaje && <div className="fin-alert-ok">{mensaje}</div>}

          {/* Cotización vinculada (SIEMPRE muestra la última versión vigente) */}
          <div className={`crm-box ${op.cotizacion_vigente ? 'verde' : ''}`}>
            <div className="fin-card-header" style={{ marginBottom: '0.4rem' }}>
              <strong style={{ color: '#0d2b45', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                <FileText size={16} /> Cotización Vinculada
              </strong>
              <strong style={{ color: '#2d8a39' }}>{formatoCOP(op.valor_comercial_cop)}</strong>
            </div>
            {op.cotizacion_vigente ? (
              <div>
                <div style={{ fontSize: '0.86rem', marginBottom: '0.55rem' }}>
                  Última versión vigente: <strong>{op.cotizacion_vigente.consecutivo}</strong> (v
                  {op.cotizacion_vigente.version}) —{' '}
                  <span className="fin-badge azul">{op.cotizacion_vigente.estado}</span>
                  {op.cotizacion_vigente.consecutivo_contrato && (
                    <span className="fin-badge verde" style={{ marginLeft: '0.35rem' }}>
                      Contrato {op.cotizacion_vigente.consecutivo_contrato}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onAbrirCotizacionExistente(op.cotizacion_vigente!.id)}
                >
                  <ExternalLink size={14} /> Abrir Última Versión Vigente
                </button>
              </div>
            ) : (
              <div>
                <div className="fin-muted" style={{ marginBottom: '0.55rem' }}>
                  Este lead aún no tiene una cotización vinculada en el gestor estructurado.
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() =>
                    onCrearCotizacionDesdeLead({
                      oportunidad_id: op.id,
                      cliente_nombre: clienteNombre || op.cliente_nombre,
                      empresa: empresa || null,
                      tipo_cliente: tipoCliente,
                      telefono_whatsapp: telefono || null,
                      correo: correo || null,
                      municipio_predio: municipioPredio || null,
                      servicio_interes: servicioInteres || null,
                      contexto_tecnico: contextoTecnico || null,
                      valor_estimado: Number(valorEstimado) || 0,
                    })
                  }
                >
                  <FilePlus2 size={14} /> Crear Cotización desde este Lead
                </button>
              </div>
            )}
          </div>

          {/* Preparar WhatsApp (borrador manual en nueva pestaña) */}
          <div className="crm-box">
            <div className="fin-card-header" style={{ marginBottom: '0.55rem' }}>
              <strong style={{ color: '#0d2b45', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                <MessageCircle size={16} /> Preparar WhatsApp (Borrador Manual)
              </strong>
            </div>
            <div className="form-group" style={{ marginBottom: '0.6rem' }}>
              <label>Plantilla sugerida por etapa</label>
              <select value={plantillaId} onChange={(e) => cambiarPlantilla(e.target.value)}>
                {PLANTILLAS_WHATSAPP.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.titulo}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group" style={{ marginBottom: '0.65rem' }}>
              <label>Mensaje borrador (editable antes de abrir WhatsApp)</label>
              <textarea rows={3} value={mensajeWa} onChange={(e) => setMensajeWa(e.target.value)} />
            </div>
            {urlWhatsApp ? (
              <a
                href={urlWhatsApp}
                target="_blank"
                rel="noreferrer"
                className="btn btn-primary btn-sm"
                style={{ textDecoration: 'none' }}
              >
                <ExternalLink size={14} /> Abrir Borrador en WhatsApp Web
              </a>
            ) : (
              <span className="fin-muted">
                Ingrese un número de WhatsApp válido de 10 dígitos para habilitar el enlace wa.me.
              </span>
            )}
          </div>

          {/* Formulario editable de ficha y transición de etapa */}
          <form onSubmit={guardarFicha} className="crm-box" style={{ background: '#ffffff' }}>
            <div className="fin-section-title" style={{ marginTop: 0 }}>
              Ficha del Lead y Etapa Comercial
            </div>
            <div className="form-grid">
              <div className="form-group">
                <label>Etapa del Embudo</label>
                <select value={etapa} onChange={(e) => setEtapa(e.target.value as EtapaCrm)}>
                  {ETAPAS_CRM.map((et) => (
                    <option key={et.id} value={et.id}>
                      {et.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Socio Asignado</label>
                <select value={socioAsignado} onChange={(e) => setSocioAsignado(e.target.value)}>
                  {SOCIOS_CRM.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Cliente *</label>
                <input required value={clienteNombre} onChange={(e) => setClienteNombre(e.target.value)} />
              </div>
              <div className="form-group">
                <label>Empresa</label>
                <input value={empresa} onChange={(e) => setEmpresa(e.target.value)} />
              </div>
              <div className="form-group">
                <label>Tipo de Cliente</label>
                <select value={tipoCliente} onChange={(e) => setTipoCliente(e.target.value)}>
                  {TIPOS_CLIENTE_CRM.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Canal de Origen</label>
                <select value={canalOrigen} onChange={(e) => setCanalOrigen(e.target.value)}>
                  {CANALES_CRM.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>WhatsApp (10 dígitos)</label>
                <input value={telefono} onChange={(e) => setTelefono(e.target.value)} placeholder="3106291208" />
              </div>
              <div className="form-group">
                <label>Correo</label>
                <input type="email" value={correo} onChange={(e) => setCorreo(e.target.value)} />
              </div>
              <div className="form-group">
                <label>Línea de Servicio</label>
                <select value={servicioInteres} onChange={(e) => setServicioInteres(e.target.value)}>
                  <option value="">-- Seleccionar --</option>
                  {SERVICIOS_CRM.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Municipio del Predio</label>
                <input value={municipioPredio} onChange={(e) => setMunicipioPredio(e.target.value)} />
              </div>
              <div className="form-group">
                <label>Valor Estimado Inicial (COP)</label>
                <input type="number" min={0} value={valorEstimado} onChange={(e) => setValorEstimado(e.target.value)} />
              </div>
              <div className="form-group">
                <label>Próximo Seguimiento</label>
                <input type="date" value={fechaSeg} onChange={(e) => setFechaSeg(e.target.value)} />
              </div>
            </div>

            {etapa === '6_perdido_postergado' && (
              <div className="form-group">
                <label>Motivo de Pérdida / Postergación *</label>
                <input
                  required
                  list="crm-drawer-motivos"
                  value={motivoPerdida}
                  onChange={(e) => setMotivoPerdida(e.target.value)}
                />
                <datalist id="crm-drawer-motivos">
                  {MOTIVOS_PERDIDA_SUGERIDOS.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
              </div>
            )}

            <div className="form-group">
              <label>Contexto Técnico</label>
              <textarea rows={2} value={contextoTecnico} onChange={(e) => setContextoTecnico(e.target.value)} />
            </div>

            <button type="submit" className="btn btn-primary btn-sm" disabled={guardando}>
              <Save size={14} /> {guardando ? 'Guardando…' : 'Guardar Ficha y Etapa'}
            </button>
          </form>

          {/* Bitácora de interacciones */}
          <div className="crm-box">
            <div className="fin-section-title" style={{ marginTop: 0 }}>
              Bitácora de Interacciones ({interacciones.length})
            </div>

            <form onSubmit={registrarInteraccion}>
              <div className="form-grid">
                <div className="form-group">
                  <label>Tipo de Interacción</label>
                  <select value={tipoInt} onChange={(e) => setTipoInt(e.target.value)}>
                    {TIPOS_INTERACCION_CRM.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label>Reprogramar Seguimiento (Opcional)</label>
                  <input
                    type="date"
                    value={reprogramarFecha}
                    onChange={(e) => setReprogramarFecha(e.target.value)}
                  />
                </div>
              </div>
              <div className="form-group">
                <label>Detalle / Nota</label>
                <textarea
                  rows={2}
                  required
                  placeholder="Resumen de llamada, reunión, envío manual de propuesta o comentario técnico…"
                  value={detalleInt}
                  onChange={(e) => setDetalleInt(e.target.value)}
                />
              </div>
              <button type="submit" className="btn btn-secondary btn-sm" disabled={registrandoInt || !detalleInt.trim()}>
                <Send size={14} /> {registrandoInt ? 'Registrando…' : 'Registrar en Bitácora'}
              </button>
            </form>

            <div className="crm-timeline">
              {cargandoDetalle && <span className="fin-muted">Cargando historial…</span>}
              {!cargandoDetalle && interacciones.length === 0 && (
                <span className="fin-muted">Sin interacciones registradas aún.</span>
              )}
              {interacciones.map((it) => (
                <div key={it.id} className="crm-timeline-item">
                  <div className="crm-timeline-top">
                    <strong>
                      {it.tipo} • {it.socio_usuario}
                    </strong>
                    <span>{fechaCorta(it.created_at)} {it.created_at.slice(11, 16)}</span>
                  </div>
                  <div>{it.detalle}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default CrmLeadDrawer;
