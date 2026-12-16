import type { Usuario } from './ingeopredial';
import type { LeadCotizacionPrefill } from './crm';

export type TipoEmisor = 'INGEOPREDIAL_SAS' | 'PERSONA_NATURAL';
export type TipoRubroFase = 'FASE_TECNICA' | 'PAQUETE_PREDIOS' | 'VIATICOS' | 'OTRO';
export type TipoItemCotizacion = 'PREDIO' | 'CLUSTER' | 'SERVICIO';
export type CategoriaViatico = 'TRANSPORTE' | 'PEAJES' | 'ALOJAMIENTO' | 'ALIMENTACION' | 'OTRO';
export type CategoriaDocumentoCotizacion =
  | 'COTIZACION_FIRMADA_PDF'
  | 'ANEXO_TECNICO'
  | 'SOPORTE_APROBACION_OC'
  | 'OTRO_SOPORTE';
export type EstadoAprobacionFase = 'PENDIENTE' | 'APROBADA';
export type ModoProyectoAprobacion = 'INDEPENDIENTE_POR_FASE' | 'UNIFICADO';
export type EstadoCotizacion =
  | 'BORRADOR'
  | 'EN_REVISION'
  | 'APROBADA_PARCIAL'
  | 'APROBADA_CONGELADA'
  | 'REEMPLAZADA'
  | 'ANULADA';

export interface CotizacionHitoPago {
  id?: number;
  cotizacion_id?: number;
  fase_id?: number;
  orden: number;
  descripcion: string;
  porcentaje_fase: number;
  valor_cop: number;
  condicion_pago?: string | null;
}

export interface CotizacionFase {
  id?: number;
  cotizacion_id?: number;
  orden: number;
  codigo?: string | null;
  nombre: string;
  tipo_rubro: TipoRubroFase;
  descripcion?: string | null;
  entregables?: string | null;
  plazo_dias?: number | null;
  es_prerrequisito: number;
  depende_de_fase_orden?: number | null;
  subtotal_cop: number;
  subtotal_honorarios_cop?: number;
  subtotal_viaticos_cop?: number;
  total_fase_cop?: number;
  estado_aprobacion?: EstadoAprobacionFase;
  fecha_aprobacion_fase?: string | null;
  proyecto_fase_id?: number | null;
  regla_pago_resumen?: string | null;
  hitos_pago: CotizacionHitoPago[];
}

export interface CotizacionPredio {
  id?: number;
  cotizacion_id?: number;
  fase_id?: number | null;
  fase_orden?: number | null;
  orden: number;
  tipo_item?: TipoItemCotizacion;
  identificador_predio: string;
  municipio?: string | null;
  direccion?: string | null;
  matricula_inmobiliaria?: string | null;
  codigo_catastral?: string | null;
  area_terreno_m2?: number | null;
  area_construida_m2?: number | null;
  cantidad?: number;
  unidad?: string | null;
  valor_unitario_cop: number;
  subtotal_cop?: number;
  notas?: string | null;
}

export interface CotizacionViatico {
  id?: number;
  cotizacion_id?: number;
  fase_id?: number | null;
  fase_orden?: number | null;
  orden: number;
  categoria: CategoriaViatico;
  descripcion: string;
  cantidad: number;
  unidad: string;
  valor_unitario_cop: number;
  subtotal_cop: number;
  notas?: string | null;
}

export interface CotizacionDocumento {
  id: number;
  cotizacion_id: number;
  fase_id?: number | null;
  categoria: CategoriaDocumentoCotizacion;
  titulo: string;
  nombre_archivo: string;
  mime_type?: string | null;
  tamano_bytes: number;
  sha256?: string | null;
  drive_file_id?: string | null;
  drive_url?: string | null;
  subido_por_id?: number | null;
  subido_por_nombre?: string | null;
  notas?: string | null;
  fecha_subida: string;
}

export interface ProyectoFaseVinculado {
  id: number;
  consecutivo_cotizacion: string;
  consecutivo_contrato?: string | null;
  estado: string;
  valor_total: number;
}

export interface CotizacionResumen {
  id: number;
  cotizacion_grupo_id: string;
  version: number;
  cotizacion_origen_id?: number | null;
  consecutivo: string;
  proyecto_id?: number | null;
  cliente_id?: number | null;
  creado_por_id: number;
  aprobado_por_id?: number | null;
  creador_nombre?: string | null;
  aprobador_nombre?: string | null;
  consecutivo_contrato?: string | null;
  estado_proyecto?: string | null;
  tipo_emisor: TipoEmisor;
  emisor_nombre: string;
  emisor_documento?: string | null;
  emisor_regimen_tributario?: string | null;
  emisor_nota_tributaria?: string | null;
  emisor_datos_bancarios?: string | null;
  emisor_cargo_firma?: string | null;
  aplica_iva: number;
  porcentaje_iva: number;
  porcentaje_anticipo_honorarios?: number;
  porcentaje_anticipo_viaticos?: number;
  notas_forma_pago?: string | null;
  cliente_nombre: string;
  cliente_documento?: string | null;
  cliente_telefono?: string | null;
  cliente_correo?: string | null;
  titulo_proyecto: string;
  municipio_principal: string;
  objeto?: string | null;
  alcance_general?: string | null;
  exclusiones?: string | null;
  notas_internas?: string | null;
  plazo_estimado_dias: number;
  validez_dias: number;
  es_multipredio: number;
  subtotal_fases_cop: number;
  subtotal_predios_cop: number;
  descuento_volumen_pct: number;
  descuento_volumen_cop: number;
  subtotal_viaticos_cop: number;
  base_gravable_cop: number;
  valor_iva_cop: number;
  total_final_cop: number;
  estado: EstadoCotizacion;
  fecha_congelamiento?: string | null;
  subcarpeta_drive?: string | null;
  borrador_docx_url?: string | null;
  borrador_pdf_url?: string | null;
  archivo_definitivo_nombre?: string | null;
  archivo_definitivo_mime?: string | null;
  archivo_definitivo_url?: string | null;
  archivo_definitivo_drive_id?: string | null;
  archivo_definitivo_sha256?: string | null;
  fecha_subida_definitivo?: string | null;
  fecha_creacion: string;
  fecha_actualizacion: string;
  total_fases?: number;
  fases_aprobadas?: number;
  total_predios?: number;
  total_documentos?: number;
}

export interface VersionGrupoResumen {
  id: number;
  version: number;
  consecutivo: string;
  estado: EstadoCotizacion;
  total_final_cop: number;
  fecha_creacion: string;
  archivo_definitivo_nombre?: string | null;
  archivo_definitivo_url?: string | null;
}

export interface CotizacionDetalle {
  cotizacion: CotizacionResumen;
  fases: CotizacionFase[];
  predios: CotizacionPredio[];
  viaticos?: CotizacionViatico[];
  documentos?: CotizacionDocumento[];
  versiones_grupo: VersionGrupoResumen[];
  proyecto: ProyectoFaseVinculado | null;
  proyectos_fases?: ProyectoFaseVinculado[];
}

export interface CotizacionesProps {
  token: string;
  apiUrl: string;
  usuario: Usuario;
  onSesionExpirada: () => void;
  onRefreshDashboard: () => void;
  leadPrefill?: LeadCotizacionPrefill | null;
  onLeadPrefillConsumido?: () => void;
  cotizacionIdInicial?: number | null;
  onCotizacionInicialConsumida?: () => void;
}

export interface PropuestaIAItem {
  tipo_item: TipoItemCotizacion;
  descripcion: string;
  municipio?: string | null;
  direccion?: string | null;
  cantidad: number;
  unidad: string;
  valor_unitario: number;
  subtotal: number;
}

export interface PropuestaIAViatico {
  categoria: CategoriaViatico;
  concepto: string;
  cantidad: number;
  unidad: string;
  valor_unitario: number;
  valor: number;
}

export interface PropuestaIAFase {
  orden: number;
  nombre: string;
  descripcion: string;
  entregables?: string | null;
  plazo_dias?: number | null;
  es_prerrequisito?: boolean;
  depende_de_fase_orden?: number | null;
  items: PropuestaIAItem[];
  viaticos: PropuestaIAViatico[];
  subtotal_honorarios: number;
  subtotal_viaticos: number;
}

export interface PropuestaIAGeneradaV2 {
  cliente_nombre: string;
  cliente_nit: string;
  cliente_contacto: string;
  cliente_telefono?: string | null;
  cliente_correo?: string | null;
  titulo_proyecto: string;
  municipio_principal: string;
  objeto: string;
  alcance_general: string;
  objeto_alcance: string;
  emisor_tipo: 'PERSONA_JURIDICA' | 'PERSONA_NATURAL';
  emisor_nombre: string;
  aplica_iva: boolean;
  porcentaje_iva: number;
  plazo_estimado_dias: number;
  validez_dias: number;
  fases: PropuestaIAFase[];
  condiciones_pago: {
    porcentaje_anticipo_honorarios: number;
    porcentaje_anticipo_viaticos: number;
    notas_forma_pago: string;
  };
  exclusiones: string;
}

export interface RespuestaIAGenerar {
  ok: boolean;
  modelo_ia: string;
  propuesta: PropuestaIAGeneradaV2;
}
