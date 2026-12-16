import type { CrmOportunidad, EtapaCrm } from '../../types/crm';
import { formatoCOP } from '../finanzas/api';

export interface PlantillaWhatsApp {
  id: string;
  titulo: string;
  etapaSugerida: EtapaCrm[];
  generarMensaje: (op: CrmOportunidad) => string;
}

export const PLANTILLAS_WHATSAPP: PlantillaWhatsApp[] = [
  {
    id: '1_primer_contacto',
    titulo: '1. Primer contacto diagnóstico',
    etapaSugerida: ['1_lead_entrante'],
    generarMensaje: (op) =>
      `Hola ${op.cliente_nombre}, te saluda ${op.socio_asignado} de INGEOPREDIAL S.A.S. ` +
      `Recibimos tu solicitud sobre ${op.servicio_interes || 'nuestros servicios de ingeniería catastral / avalúos'}` +
      `${op.municipio_predio ? ` en ${op.municipio_predio}` : ''}. ` +
      `¿Me confirmas por favor el área aproximada del predio y el objetivo del trámite para prepararte un diagnóstico técnico y propuesta económica?`,
  },
  {
    id: '2_solicitud_documentos',
    titulo: '2. Solicitud de matrícula / documentos',
    etapaSugerida: ['2_diagnostico_tecnico'],
    generarMensaje: (op) =>
      `Hola ${op.cliente_nombre}, para revisar la viabilidad técnica y jurídica de tu predio` +
      `${op.municipio_predio ? ` en ${op.municipio_predio}` : ''} y enviarte la cotización exacta, ` +
      `por favor compárteme el número de Folio de Matrícula Inmobiliaria (FMI) o Certificado de Tradición y Libertad, ` +
      `y el CHIP / cédula catastral (si cuentas con escritura o plano, también nos ayuda).`,
  },
  {
    id: '3_envio_propuesta',
    titulo: '3. Envío de propuesta ING-COT',
    etapaSugerida: ['3_cotizacion_enviada'],
    generarMensaje: (op) => {
      const refCot = op.cotizacion_vigente
        ? `${op.cotizacion_vigente.consecutivo} (v${op.cotizacion_vigente.version}) por valor de ${formatoCOP(op.cotizacion_vigente.total_final_cop)}`
        : `técnica y económica para ${op.servicio_interes || 'tu requerimiento'}`;
      return (
        `Hola ${op.cliente_nombre}, te comparto nuestra propuesta ${refCot}` +
        `${op.municipio_predio ? ` (${op.municipio_predio})` : ''}. ` +
        `Quedo atento a tus comentarios para revisar el alcance por fases y resolver cualquier inquietud.`
      );
    },
  },
  {
    id: '4_seguimiento_48h',
    titulo: '4. Seguimiento a 48 h',
    etapaSugerida: ['4_negociacion'],
    generarMensaje: (op) => {
      const ref = op.cotizacion_vigente ? ` (${op.cotizacion_vigente.consecutivo})` : '';
      return (
        `Hola ${op.cliente_nombre}, te saluda ${op.socio_asignado} de INGEOPREDIAL S.A.S. ` +
        `Quería saber si tuviste oportunidad de revisar nuestra propuesta${ref}` +
        `${op.municipio_predio ? ` para el predio en ${op.municipio_predio}` : ''} ` +
        `y si deseas ajustar alguna fase o programar la visita técnica de campo.`
      );
    },
  },
  {
    id: '5_solicitud_rut_contrato',
    titulo: '5. Solicitud de RUT para contrato',
    etapaSugerida: ['5_ganado'],
    generarMensaje: (op) =>
      `Hola ${op.cliente_nombre}, ¡excelente noticia avanzar con el proyecto` +
      `${op.cotizacion_vigente ? ` (${op.cotizacion_vigente.consecutivo})` : ''}! ` +
      `Para elaborar el contrato formal y programar el inicio de actividades, por favor envíame copia del RUT actualizado ` +
      `(o cédula si es persona natural) y el correo donde deseas recibir el documento para firma.`,
  },
  {
    id: '6_alianza_b2b',
    titulo: '6. Alianza B2B (Abogados / Arquitectos / Inmobiliarias)',
    etapaSugerida: ['6_perdido_postergado'],
    generarMensaje: (op) =>
      `Hola ${op.cliente_nombre}${op.empresa ? ` (${op.empresa})` : ''}, te saluda ${op.socio_asignado} de INGEOPREDIAL S.A.S. ` +
      `Como firma especializada en ingeniería catastral, topografía GNSS/RTK, saneamiento predial y avalúos RAA (Res. IGAC 941/2026), ` +
      `nos encantaría ser su aliado técnico de confianza para los expedientes prediales de su equipo. ¿Agendamos una llamada breve de 15 minutos esta semana?`,
  },
];

export function sugerirPlantillaPorEtapa(op: CrmOportunidad): PlantillaWhatsApp {
  if (op.tipo_cliente !== 'Cliente Directo B2C' && op.etapa === '1_lead_entrante') {
    return PLANTILLAS_WHATSAPP[0];
  }
  const encontrada = PLANTILLAS_WHATSAPP.find((p) => p.etapaSugerida.includes(op.etapa));
  return encontrada || PLANTILLAS_WHATSAPP[0];
}

export function limpiarDigitosColombia(telefono: string | null | undefined): string | null {
  if (!telefono) return null;
  let d = telefono.replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('57')) d = d.slice(2);
  return /^\d{10}$/.test(d) ? d : null;
}

/**
 * Construye URL de WhatsApp Web como borrador manual en nueva pestaña (CERO envíos automáticos).
 */
export function construirUrlWhatsApp(telefono: string | null | undefined, mensaje: string): string | null {
  const digitos = limpiarDigitosColombia(telefono);
  if (!digitos) return null;
  return `https://wa.me/57${digitos}?text=${encodeURIComponent(mensaje.trim())}`;
}
