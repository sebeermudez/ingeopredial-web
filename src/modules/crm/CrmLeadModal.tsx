import React, { useState } from 'react';
import { UserPlus, X } from 'lucide-react';
import {
  CANALES_CRM,
  ETAPAS_CRM,
  MOTIVOS_PERDIDA_SUGERIDOS,
  SERVICIOS_CRM,
  SOCIOS_CRM,
  TIPOS_CLIENTE_CRM,
} from '../../types/crm';
import type { CrmOportunidad, EtapaCrm } from '../../types/crm';
import { ApiError, apiFetch } from '../finanzas/api';
import '../finanzas/finanzas.css';

interface CrmLeadModalProps {
  apiUrl: string;
  token: string;
  onClose: () => void;
  onCreated: (op: CrmOportunidad) => void;
  onSesionExpirada: () => void;
}

export function CrmLeadModal({
  apiUrl,
  token,
  onClose,
  onCreated,
  onSesionExpirada,
}: CrmLeadModalProps) {
  const [clienteNombre, setClienteNombre] = useState('');
  const [empresa, setEmpresa] = useState('');
  const [tipoCliente, setTipoCliente] = useState<string>(TIPOS_CLIENTE_CRM[0]);
  const [telefono, setTelefono] = useState('');
  const [correo, setCorreo] = useState('');
  const [canalOrigen, setCanalOrigen] = useState<string>(CANALES_CRM[0]);
  const [servicioInteres, setServicioInteres] = useState<string>(SERVICIOS_CRM[0]);
  const [municipioPredio, setMunicipioPredio] = useState('Bogotá D.C.');
  const [valorEstimado, setValorEstimado] = useState('');
  const [etapa, setEtapa] = useState<EtapaCrm>('1_lead_entrante');
  const [motivoPerdida, setMotivoPerdida] = useState('');
  const [socioAsignado, setSocioAsignado] = useState<string>(SOCIOS_CRM[0]);
  const [fechaSeguimiento, setFechaSeguimiento] = useState('');
  const [contextoTecnico, setContextoTecnico] = useState('');

  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  const enviar = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setGuardando(true);
    try {
      const resp = await apiFetch<{ oportunidad: CrmOportunidad }>(apiUrl, token, '/api/crm/oportunidades', {
        method: 'POST',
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
          fecha_proximo_seguimiento: fechaSeguimiento || null,
          contexto_tecnico: contextoTecnico || null,
        },
      });
      onCreated(resp.oportunidad);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onSesionExpirada();
        return;
      }
      setError(err instanceof Error ? err.message : 'No se pudo registrar el lead.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="fin-modal-backdrop" onClick={() => !guardando && onClose()}>
      <form className="fin-modal" onClick={(e) => e.stopPropagation()} onSubmit={enviar}>
        <div className="fin-modal-header">
          <h3>
            <UserPlus size={18} style={{ verticalAlign: 'middle', marginRight: '0.4rem' }} />
            Nuevo Lead / Oportunidad Comercial
          </h3>
          <button type="button" className="fin-modal-close" onClick={onClose} disabled={guardando} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <div className="fin-modal-body">
          {error && <div className="alert-error">{error}</div>}

          <div className="form-grid">
            <div className="form-group">
              <label>Nombre del Cliente / Contacto *</label>
              <input required value={clienteNombre} onChange={(e) => setClienteNombre(e.target.value)} />
            </div>
            <div className="form-group">
              <label>Empresa / Firma (si aplica)</label>
              <input value={empresa} onChange={(e) => setEmpresa(e.target.value)} />
            </div>
            <div className="form-group">
              <label>Tipo de Cliente *</label>
              <select value={tipoCliente} onChange={(e) => setTipoCliente(e.target.value)}>
                {TIPOS_CLIENTE_CRM.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Teléfono WhatsApp (10 dígitos)</label>
              <input
                placeholder="3106291208"
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label>Correo Electrónico</label>
              <input type="email" value={correo} onChange={(e) => setCorreo(e.target.value)} />
            </div>
            <div className="form-group">
              <label>Canal de Origen *</label>
              <select value={canalOrigen} onChange={(e) => setCanalOrigen(e.target.value)}>
                {CANALES_CRM.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Línea de Servicio</label>
              <select value={servicioInteres} onChange={(e) => setServicioInteres(e.target.value)}>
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
              <label>Valor Estimado (COP)</label>
              <input
                type="number"
                min={0}
                placeholder="0"
                value={valorEstimado}
                onChange={(e) => setValorEstimado(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label>Socio Asignado *</label>
              <select value={socioAsignado} onChange={(e) => setSocioAsignado(e.target.value)}>
                {SOCIOS_CRM.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Etapa Inicial</label>
              <select value={etapa} onChange={(e) => setEtapa(e.target.value as EtapaCrm)}>
                {ETAPAS_CRM.map((et) => (
                  <option key={et.id} value={et.id}>
                    {et.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Próximo Seguimiento</label>
              <input type="date" value={fechaSeguimiento} onChange={(e) => setFechaSeguimiento(e.target.value)} />
            </div>
          </div>

          {etapa === '6_perdido_postergado' && (
            <div className="form-group">
              <label>Motivo de Pérdida / Postergación *</label>
              <input
                required
                list="crm-motivos-sugeridos"
                value={motivoPerdida}
                onChange={(e) => setMotivoPerdida(e.target.value)}
              />
              <datalist id="crm-motivos-sugeridos">
                {MOTIVOS_PERDIDA_SUGERIDOS.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            </div>
          )}

          <div className="form-group">
            <label>Contexto Técnico / Notas del Requerimiento</label>
            <textarea
              rows={3}
              placeholder="Ej: Finca de 12 ha en Chía, sin folio o con diferencia de cabida y linderos..."
              value={contextoTecnico}
              onChange={(e) => setContextoTecnico(e.target.value)}
            />
          </div>
        </div>

        <div className="fin-modal-footer">
          <button type="button" className="btn btn-light" onClick={onClose} disabled={guardando}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary" disabled={guardando}>
            <UserPlus size={16} /> {guardando ? 'Guardando…' : 'Crear Oportunidad'}
          </button>
        </div>
      </form>
    </div>
  );
}

export default CrmLeadModal;
