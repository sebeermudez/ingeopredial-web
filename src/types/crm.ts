export const SOCIOS_CRM = [
  'Sebastián Bermúdez Téllez',
  'Juan Camilo Barajas',
  'Julián Mauricio Vargas',
] as const;

export type SocioCrm = (typeof SOCIOS_CRM)[number];

export const ETAPAS_CRM = [
  { id: '1_lead_entrante', label: '1. Lead Entrante', corto: 'Lead Entrante' },
  { id: '2_diagnostico_tecnico', label: '2. Diagnóstico Técnico', corto: 'Diagnóstico' },
  { id: '3_cotizacion_enviada', label: '3. Cotización Enviada', corto: 'Cotización Enviada' },
  { id: '4_negociacion', label: '4. Negociación / Ajuste', corto: 'Negociación' },
  { id: '5_ganado', label: '5. Ganado (En Contratación)', corto: 'Ganado' },
  { id: '6_perdido_postergado', label: '6. Perdido / Postergado', corto: 'Perdido' },
] as const;

export type EtapaCrm = (typeof ETAPAS_CRM)[number]['id'];

export const TIPOS_CLIENTE_CRM = [
  'Cliente Directo B2C',
  'Firma de Abogados',
  'Arquitectos',
  'Inmobiliaria',
  'Constructora / Empresa',
] as const;

export const CANALES_CRM = [
  'WhatsApp',
  'Prospección B2B',
  'Google Maps',
  'LinkedIn',
  'Instagram',
  'Referido',
] as const;

export const SERVICIOS_CRM = [
  'Avalúo Urbano/Rural',
  'Topografía / Geodesia',
  'Gestión Predial / Saneamiento',
  'Cartografía / SIG',
] as const;

export const TIPOS_INTERACCION_CRM = [
  'WhatsApp',
  'Correo',
  'Llamada',
  'Reunión',
  'Nota Técnica',
  'Cambio Etapa',
] as const;

export const MOTIVOS_PERDIDA_SUGERIDOS = [
  'Precio / Presupuesto fuera de rango',
  'Eligió otro proveedor / competencia',
  'Proyecto postergado por el cliente',
  'Sin respuesta tras seguimiento',
  'Predio sin viabilidad técnica o documental',
] as const;

export interface CotizacionVigenteCrm {
  id: number;
  cotizacion_grupo_id: string;
  version: number;
  consecutivo: string;
  estado: string;
  total_final_cop: number;
  proyecto_id: number | null;
  consecutivo_contrato: string | null;
  estado_proyecto: string | null;
}

export interface CrmOportunidad {
  id: number;
  cliente_nombre: string;
  empresa: string | null;
  tipo_cliente: string;
  telefono_whatsapp: string | null;
  correo: string | null;
  canal_origen: string;
  servicio_interes: string | null;
  municipio_predio: string | null;
  contexto_tecnico: string | null;
  valor_estimado: number;
  valor_comercial_cop: number;
  etapa: EtapaCrm;
  motivo_perdida: string | null;
  socio_asignado: string;
  fecha_proximo_seguimiento: string | null;
  cotizacion_id: number | null;
  total_interacciones: number;
  seguimiento_vencido: boolean;
  cotizacion_vigente: CotizacionVigenteCrm | null;
  created_at: string;
  updated_at: string;
}

export interface CrmInteraccion {
  id: number;
  oportunidad_id: number;
  socio_usuario: string;
  tipo: string;
  detalle: string;
  created_at: string;
}

export interface CrmMetricas {
  rango: {
    fecha_inicio: string | null;
    fecha_fin: string | null;
  };
  totales: {
    total_leads: number;
    cotizados: number;
    ganados: number;
    perdidos: number;
    valor_en_negociacion_cop: number;
    valor_cerrado_cop: number;
    tasa_conversion_pct: number;
    ticket_promedio_cop: number;
    seguimientos_vencidos: number;
  };
  por_canal: Array<{
    canal: string;
    leads: number;
    cotizados: number;
    ganados: number;
    tasa_cierre_pct: number;
    valor_ganado_cop: number;
    seguimientos_vencidos: number;
  }>;
  por_socio: Array<{
    socio: string;
    leads: number;
    cotizados: number;
    ganados: number;
    tasa_cierre_pct: number;
    valor_ganado_cop: number;
    seguimientos_vencidos: number;
  }>;
  por_tipo_cliente: Array<{
    tipo_cliente: string;
    categoria: 'B2C' | 'B2B';
    leads: number;
    cotizados: number;
    ganados: number;
    tasa_cierre_pct: number;
    valor_ganado_cop: number;
  }>;
  segmentos_resumen: {
    b2c: {
      leads: number;
      cotizados: number;
      ganados: number;
      tasa_cierre_pct: number;
      valor_ganado_cop: number;
    };
    b2b: {
      leads: number;
      cotizados: number;
      ganados: number;
      tasa_cierre_pct: number;
      valor_ganado_cop: number;
    };
  };
  motivos_perdida: Array<{
    motivo: string;
    cantidad: number;
    porcentaje: number;
  }>;
}

export interface LeadCotizacionPrefill {
  oportunidad_id: number;
  cliente_nombre: string;
  empresa: string | null;
  tipo_cliente: string;
  telefono_whatsapp: string | null;
  correo: string | null;
  municipio_predio: string | null;
  servicio_interes: string | null;
  contexto_tecnico: string | null;
  valor_estimado: number;
}
