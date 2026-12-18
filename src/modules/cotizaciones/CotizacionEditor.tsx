import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Lock,
  Plus,
  Printer,
  Save,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  CategoriaViatico,
  CotizacionDetalle,
  CotizacionDocumento,
  CotizacionFase,
  CotizacionHitoPago,
  CotizacionPredio,
  CotizacionViatico,
  ModoProyectoAprobacion,
  PropuestaIAGeneradaV2,
  RespuestaIAGenerar,
  TipoEmisor,
  TipoItemCotizacion,
  TipoRubroFase,
} from '../../types/cotizaciones';
import type { LeadCotizacionPrefill } from '../../types/crm';
import type { Usuario } from '../../types/ingeopredial';
import { ApiError, apiFetch, fechaCorta, formatoCOP } from '../finanzas/api';
import { CotizacionAsistenteIA } from './CotizacionAsistenteIA';
import { CotizacionDocumentosPanel } from './CotizacionDocumentosPanel';
import { CotizacionVistaImprimible } from './CotizacionVistaImprimible';
import '../finanzas/finanzas.css';
import './cotizaciones.css';

interface CotizacionEditorProps {
  apiUrl: string;
  token: string;
  usuario: Usuario;
  detalleInicial: CotizacionDetalle | null;
  leadPrefill?: LeadCotizacionPrefill | null;
  onVolver: () => void;
  onAbrirCotizacion: (id: number) => Promise<void>;
  onAbrirSubirDefinitivo: (detalle: CotizacionDetalle) => void;
  onSesionExpirada: () => void;
  onRefreshDashboard: () => void;
}

interface DocGeneradoResp {
  archivo_generado: string;
  archivo_base64: string;
  pdf_generado: string;
  pdf_base64: string;
  drive_docx_url: string | null;
  drive_pdf_url: string | null;
}

const PRESETS_EMISOR: Record<
  TipoEmisor,
  { nombre: string; regimen: string; nota: string; cargo: string }
> = {
  INGEOPREDIAL_SAS: {
    nombre: 'INGEOPREDIAL S.A.S.',
    regimen: 'Persona Jurídica — Régimen Ordinario',
    nota: 'Persona jurídica responsable según régimen tributario vigente. Valores de honorarios sujetos a retención en la fuente e ICA según calidad tributaria del contratante.',
    cargo: 'Dirección Técnica y Comercial — INGEOPREDIAL S.A.S.',
  },
  PERSONA_NATURAL: {
    nombre: 'Sebastián Bermúdez Téllez',
    regimen: 'No responsable de IVA — Modalidad Cuenta de Cobro',
    nota: 'Servicios profesionales prestados por persona natural no responsable de IVA (Art. 437 Par. 3 E.T.). El pago se soporta mediante cuenta de cobro, RUT y planilla PILA vigente.',
    cargo: 'Ingeniero Catastral y Geodesta - Especialista en Avalúos',
  },
};

const SUGERENCIAS_REFINAMIENTO = [
  'Ajusta los valores para que el total quede en $30.000.000 manteniendo las fases',
  'Cambia el emisor a Persona Natural (Cuenta de Cobro sin IVA)',
  'Separa los viáticos de campo aparte de los honorarios',
  'Cambia la forma de pago a 60% de anticipo y 40% contra entrega',
];

function recalcularHitosDeFase(subtotal: number, hitos: CotizacionHitoPago[]): CotizacionHitoPago[] {
  const sub = Math.round(Number(subtotal) || 0);
  if (hitos.length === 0) return [];
  let acumulado = 0;
  return hitos.map((h, idx) => {
    const esUltimo = idx === hitos.length - 1;
    const pct = Number(h.porcentaje_fase || 0);
    const val = esUltimo ? Math.max(0, sub - acumulado) : Math.round(sub * (pct / 100));
    acumulado += val;
    return { ...h, orden: idx + 1, valor_cop: val };
  });
}

function construirHitosPorEsquema(
  honorarios: number,
  viaticos: number,
  pctHon: number,
  pctViat: number
): CotizacionHitoPago[] {
  const hon = Math.round(Number(honorarios) || 0);
  const viat = Math.round(Number(viaticos) || 0);
  const total = hon + viat;
  if (total <= 0) {
    return [
      {
        orden: 1,
        descripcion: `Anticipo ${pctHon}% honorarios`,
        porcentaje_fase: pctHon,
        valor_cop: 0,
        condicion_pago: 'Inicio de fase',
      },
      {
        orden: 2,
        descripcion: 'Saldo contra entrega de productos',
        porcentaje_fase: Math.max(0, 100 - pctHon),
        valor_cop: 0,
        condicion_pago: 'Entrega a satisfacción',
      },
    ];
  }
  const anticipo = Math.round(hon * (pctHon / 100)) + Math.round(viat * (pctViat / 100));
  const saldo = Math.max(0, total - anticipo);
  if (saldo === 0) {
    return [
      {
        orden: 1,
        descripcion: hon === 0 ? `Anticipo ${pctViat}% viáticos previo a campo` : 'Pago único 100% al inicio',
        porcentaje_fase: 100,
        valor_cop: total,
        condicion_pago: hon === 0 ? 'Previo a comisión de campo' : 'Inicio de fase',
      },
    ];
  }
  if (anticipo === 0) {
    return [
      {
        orden: 1,
        descripcion: 'Pago 100% contra entrega de productos',
        porcentaje_fase: 100,
        valor_cop: total,
        condicion_pago: 'Entrega a satisfacción',
      },
    ];
  }
  const pctIni = Math.round((anticipo / total) * 10000) / 100;
  const pctFin = Math.round((100 - pctIni) * 100) / 100;
  return [
    {
      orden: 1,
      descripcion: `Anticipo ${pctHon}% honorarios${viat > 0 ? ` + ${pctViat}% viáticos` : ''}`,
      porcentaje_fase: pctIni,
      valor_cop: anticipo,
      condicion_pago: 'Inicio de fase / previo a campo',
    },
    {
      orden: 2,
      descripcion: 'Saldo restante contra entrega de productos',
      porcentaje_fase: pctFin,
      valor_cop: saldo,
      condicion_pago: 'Entrega a satisfacción',
    },
  ];
}

function crearFaseBase(orden: number, tipo: TipoRubroFase, pctHon = 50, pctViat = 100): CotizacionFase {
  if (tipo === 'VIATICOS') {
    return {
      orden,
      codigo: `F${orden}`,
      nombre: 'Viáticos y logística de comisión de campo',
      tipo_rubro: 'VIATICOS',
      descripcion: 'Transporte, peajes, alojamiento y alimentación de comisión técnica fuera de sede.',
      entregables: 'Soporte de movilización de comisión técnica a terreno',
      plazo_dias: null,
      es_prerrequisito: 0,
      depende_de_fase_orden: null,
      subtotal_cop: 0,
      subtotal_honorarios_cop: 0,
      subtotal_viaticos_cop: 0,
      total_fase_cop: 0,
      estado_aprobacion: 'PENDIENTE',
      hitos_pago: construirHitosPorEsquema(0, 0, pctHon, pctViat),
    };
  }
  const esPaquete = tipo === 'PAQUETE_PREDIOS';
  return {
    orden,
    codigo: `F${orden}`,
    nombre: esPaquete ? 'Paquete Multipredio (Avalúos / Levantamientos)' : `Fase ${orden} — Alcance Técnico`,
    tipo_rubro: tipo,
    descripcion: '',
    entregables: '',
    plazo_dias: 15,
    es_prerrequisito: orden === 1 ? 1 : 0,
    depende_de_fase_orden: null,
    subtotal_cop: 0,
    subtotal_honorarios_cop: 0,
    subtotal_viaticos_cop: 0,
    total_fase_cop: 0,
    estado_aprobacion: 'PENDIENTE',
    hitos_pago: construirHitosPorEsquema(0, 0, pctHon, pctViat),
  };
}

export function CotizacionEditor({
  apiUrl,
  token,
  usuario,
  detalleInicial,
  leadPrefill,
  onVolver,
  onAbrirCotizacion,
  onAbrirSubirDefinitivo,
  onSesionExpirada,
  onRefreshDashboard,
}: CotizacionEditorProps) {
  const cot = detalleInicial?.cotizacion;
  const esSocio = usuario.rol === 'SOCIO_ADMIN';
  const estadoActual = cot?.estado || 'BORRADOR';
  const soloLectura = Boolean(
    cot && ['APROBADA_PARCIAL', 'APROBADA_CONGELADA', 'REEMPLAZADA', 'ANULADA'].includes(estadoActual)
  );

  // Flujo IA-First: al crear una cotización nueva, inicia en el asistente IA limpio
  const [pasoInicial, setPasoInicial] = useState<'ia' | 'editor'>(detalleInicial ? 'editor' : 'ia');

  const initialTipoEmisor: TipoEmisor = cot?.tipo_emisor || 'INGEOPREDIAL_SAS';
  const [tipoEmisor, setTipoEmisor] = useState<TipoEmisor>(initialTipoEmisor);
  const [emisorNombre, setEmisorNombre] = useState(
    cot?.emisor_nombre || PRESETS_EMISOR[initialTipoEmisor].nombre
  );
  const [emisorDocumento, setEmisorDocumento] = useState(cot?.emisor_documento || '');
  const [emisorRegimen, setEmisorRegimen] = useState(
    cot?.emisor_regimen_tributario || PRESETS_EMISOR[initialTipoEmisor].regimen
  );
  const [emisorNotaTributaria, setEmisorNotaTributaria] = useState(
    cot?.emisor_nota_tributaria || PRESETS_EMISOR[initialTipoEmisor].nota
  );
  const [emisorDatosBancarios, setEmisorDatosBancarios] = useState(cot?.emisor_datos_bancarios || '');
  const [emisorCargoFirma, setEmisorCargoFirma] = useState(
    cot?.emisor_cargo_firma || PRESETS_EMISOR[initialTipoEmisor].cargo
  );
  const [emisorTelefono, setEmisorTelefono] = useState(
    initialTipoEmisor === 'INGEOPREDIAL_SAS' ? '313 697 0577' : ''
  );
  const [emisorCorreo, setEmisorCorreo] = useState(
    initialTipoEmisor === 'INGEOPREDIAL_SAS'
      ? usuario.correo || 'contacto@ingeopredial.com'
      : usuario.correo && !/ingeopredial/i.test(usuario.correo)
        ? usuario.correo
        : ''
  );
  const [aplicaIva, setAplicaIva] = useState(Boolean(cot?.aplica_iva));
  const [porcentajeIva, setPorcentajeIva] = useState(String(cot?.porcentaje_iva ?? 19));

  const [pctAnticipoHonorarios, setPctAnticipoHonorarios] = useState(
    String(cot?.porcentaje_anticipo_honorarios ?? 50)
  );
  const [pctAnticipoViaticos, setPctAnticipoViaticos] = useState(
    String(cot?.porcentaje_anticipo_viaticos ?? 100)
  );
  const [notasFormaPago, setNotasFormaPago] = useState(cot?.notas_forma_pago || '');

  const [clienteNombre, setClienteNombre] = useState(
    cot?.cliente_nombre ||
      (leadPrefill
        ? leadPrefill.empresa
          ? `${leadPrefill.cliente_nombre} (${leadPrefill.empresa})`
          : leadPrefill.cliente_nombre
        : '')
  );
  const [clienteDocumento, setClienteDocumento] = useState(cot?.cliente_documento || '');
  const [clienteTelefono, setClienteTelefono] = useState(
    cot?.cliente_telefono || leadPrefill?.telefono_whatsapp || ''
  );
  const [clienteCorreo, setClienteCorreo] = useState(cot?.cliente_correo || leadPrefill?.correo || '');
  const [tituloProyecto, setTituloProyecto] = useState(
    cot?.titulo_proyecto ||
      (leadPrefill?.servicio_interes
        ? `${leadPrefill.servicio_interes}${leadPrefill.municipio_predio ? ` — ${leadPrefill.municipio_predio}` : ''}`
        : '')
  );
  const [municipioPrincipal, setMunicipioPrincipal] = useState(
    cot?.municipio_principal || leadPrefill?.municipio_predio || 'Bogotá D.C.'
  );
  const [plazoDias, setPlazoDias] = useState(String(cot?.plazo_estimado_dias ?? 15));
  const [validezDias, setValidezDias] = useState(String(cot?.validez_dias ?? 30));
  const [objeto, setObjeto] = useState(cot?.objeto || '');
  const [alcanceGeneral, setAlcanceGeneral] = useState(cot?.alcance_general || '');
  const [exclusiones, setExclusiones] = useState(
    cot?.exclusiones ||
      (leadPrefill
        ? ''
        : 'No incluye impuestos, estampillas, certificados oficiales con costo ni obras civiles.')
  );

  const [esMultipredio, setEsMultipredio] = useState(
    Boolean(cot?.es_multipredio || (detalleInicial?.predios.length || 0) > 0)
  );
  const [predios, setPredios] = useState<CotizacionPredio[]>(() =>
    (detalleInicial?.predios || []).map((p, idx) => {
      const faseAsociada = detalleInicial?.fases.find((f) => f.id && p.fase_id && f.id === p.fase_id);
      const cant = Number(p.cantidad ?? 1) || 1;
      return {
        ...p,
        orden: p.orden || idx + 1,
        tipo_item: p.tipo_item || 'PREDIO',
        cantidad: cant,
        unidad: p.unidad || 'Predio',
        subtotal_cop: p.subtotal_cop ?? Math.round(cant * Number(p.valor_unitario_cop || 0)),
        fase_orden: faseAsociada ? faseAsociada.orden : p.fase_orden ?? null,
      };
    })
  );

  const [fases, setFases] = useState<CotizacionFase[]>(() =>
    detalleInicial?.fases && detalleInicial.fases.length > 0
      ? detalleInicial.fases.map((f) => {
          const hon =
            f.subtotal_honorarios_cop ??
            (f.tipo_rubro === 'VIATICOS' ? 0 : Number(f.subtotal_cop || 0));
          const viat =
            f.subtotal_viaticos_cop ??
            (f.tipo_rubro === 'VIATICOS' ? Number(f.subtotal_cop || 0) : 0);
          return {
            ...f,
            subtotal_honorarios_cop: hon,
            subtotal_viaticos_cop: viat,
            total_fase_cop: f.total_fase_cop ?? hon + viat,
            hitos_pago: f.hitos_pago || [],
          };
        })
      : [crearFaseBase(1, 'FASE_TECNICA')]
  );

  const [viaticos, setViaticos] = useState<CotizacionViatico[]>(() =>
    (detalleInicial?.viaticos || []).map((v, idx) => {
      const faseAsociada = detalleInicial?.fases.find((f) => f.id && v.fase_id && f.id === v.fase_id);
      return {
        ...v,
        orden: v.orden || idx + 1,
        fase_orden: faseAsociada ? faseAsociada.orden : v.fase_orden ?? null,
      };
    })
  );

  const [documentos, setDocumentos] = useState<CotizacionDocumento[]>(
    () => detalleInicial?.documentos || []
  );

  const [modoDescuento, setModoDescuento] = useState<'pct' | 'cop'>(
    Number(cot?.descuento_volumen_pct || 0) === 0 && Number(cot?.descuento_volumen_cop || 0) > 0 ? 'cop' : 'pct'
  );
  const [descuentoValor, setDescuentoValor] = useState(
    Number(cot?.descuento_volumen_pct || 0) > 0
      ? String(cot?.descuento_volumen_pct)
      : Number(cot?.descuento_volumen_cop || 0) > 0
        ? String(cot?.descuento_volumen_cop)
        : '0'
  );

  // Estado visual de acordeones (compacto por defecto)
  const [secAbiertas, setSecAbiertas] = useState<Record<string, boolean>>({
    emisor: false,
    cliente: false,
    fases: true,
    generales: false,
    pago: false,
    documentos: false,
  });
  const [fasesAbiertas, setFasesAbiertas] = useState<Record<number, boolean>>(() =>
    detalleInicial ? ({} as Record<number, boolean>) : { 1: true }
  );

  // Estado "Refinar con IA" dentro del editor
  const [refinarAbierto, setRefinarAbierto] = useState(false);
  const [instruccionRefinar, setInstruccionRefinar] = useState('');
  const [refinandoIA, setRefinandoIA] = useState(false);

  const [guardando, setGuardando] = useState(false);
  const [generandoDoc, setGenerandoDoc] = useState(false);
  const [clonando, setClonando] = useState(false);
  const [aprobandoFases, setAprobandoFases] = useState(false);
  const [mostrarVistaImprimible, setMostrarVistaImprimible] = useState(false);
  const [autoImprimirPdf, setAutoImprimirPdf] = useState(false);

  const abrirVistaPrevia = () => {
    setAutoImprimirPdf(false);
    setMostrarVistaImprimible(true);
  };

  const exportarPdfVisual = () => {
    setAutoImprimirPdf(true);
    setMostrarVistaImprimible(true);
  };
  const [modalAprobarAbierto, setModalAprobarAbierto] = useState(false);
  const [fasesSeleccionadas, setFasesSeleccionadas] = useState<number[]>([]);
  const [modoProyecto, setModoProyecto] = useState<ModoProyectoAprobacion>('INDEPENDIENTE_POR_FASE');
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [docGenerado, setDocGenerado] = useState<DocGeneradoResp | null>(null);

  const manejarError = (err: unknown) => {
    if (err instanceof ApiError && err.status === 401) {
      onSesionExpirada();
      return;
    }
    setError(err instanceof Error ? err.message : 'Error de comunicación con el servidor.');
  };

  const toggleSec = (key: string) => {
    setSecAbiertas((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleFase = (orden: number) => {
    setFasesAbiertas((prev) => ({ ...prev, [orden]: !prev[orden] }));
  };

  const expandirOContraerTodo = (expandir: boolean) => {
    setSecAbiertas({
      emisor: expandir,
      cliente: expandir,
      fases: expandir,
      generales: expandir,
      pago: expandir,
      documentos: expandir,
    });
    const mapFases: Record<number, boolean> = {};
    for (const f of fases) mapFases[f.orden] = expandir;
    setFasesAbiertas(mapFases);
  };

  const aplicarPropuestaIA = (propuesta: PropuestaIAGeneradaV2, modeloUsado: string, esRefinamiento = false) => {
    const nuevoTipo: TipoEmisor =
      propuesta.emisor_tipo === 'PERSONA_NATURAL' ? 'PERSONA_NATURAL' : 'INGEOPREDIAL_SAS';
    const preset = PRESETS_EMISOR[nuevoTipo];

    setTipoEmisor(nuevoTipo);
    setEmisorNombre(propuesta.emisor_nombre || preset.nombre);
    setEmisorRegimen(preset.regimen);
    setEmisorNotaTributaria(preset.nota);
    setEmisorCargoFirma(preset.cargo);
    if (nuevoTipo === 'PERSONA_NATURAL') {
      setEmisorTelefono((prev) => (prev.trim() === '313 697 0577' ? '' : prev));
      setEmisorCorreo((prev) => (/ingeopredial/i.test(prev) ? '' : prev));
    } else {
      setEmisorTelefono((prev) => (prev.trim() ? prev : '313 697 0577'));
      setEmisorCorreo((prev) => (prev.trim() ? prev : usuario.correo || 'contacto@ingeopredial.com'));
    }
    setAplicaIva(nuevoTipo === 'INGEOPREDIAL_SAS' ? Boolean(propuesta.aplica_iva) : false);
    setPorcentajeIva(nuevoTipo === 'INGEOPREDIAL_SAS' ? String(propuesta.porcentaje_iva ?? 19) : '0');

    setClienteNombre(propuesta.cliente_nombre || leadPrefill?.cliente_nombre || '');
    setClienteDocumento(propuesta.cliente_nit || '');
    setClienteTelefono(propuesta.cliente_telefono || leadPrefill?.telefono_whatsapp || '');
    setClienteCorreo(propuesta.cliente_correo || leadPrefill?.correo || '');
    setTituloProyecto(propuesta.titulo_proyecto || '');
    setMunicipioPrincipal(propuesta.municipio_principal || leadPrefill?.municipio_predio || 'Bogotá D.C.');
    setObjeto(propuesta.objeto || propuesta.objeto_alcance || '');
    setAlcanceGeneral(propuesta.alcance_general || '');
    setPlazoDias(String(propuesta.plazo_estimado_dias || 15));
    setValidezDias(String(propuesta.validez_dias || 30));
    setExclusiones(propuesta.exclusiones || '');

    const pctHon = Number(propuesta.condiciones_pago?.porcentaje_anticipo_honorarios ?? 50);
    const pctViat = Number(propuesta.condiciones_pago?.porcentaje_anticipo_viaticos ?? 100);
    setPctAnticipoHonorarios(String(pctHon));
    setPctAnticipoViaticos(String(pctViat));
    setNotasFormaPago(propuesta.condiciones_pago?.notas_forma_pago || '');

    const nuevosPredios: CotizacionPredio[] = [];
    const nuevosViaticos: CotizacionViatico[] = [];
    const nuevasFases: CotizacionFase[] = propuesta.fases.map((f, idx) => {
      const orden = Number(f.orden) > 0 ? f.orden : idx + 1;
      for (const it of f.items || []) {
        nuevosPredios.push({
          orden: nuevosPredios.length + 1,
          fase_orden: orden,
          tipo_item: it.tipo_item || 'SERVICIO',
          identificador_predio: it.descripcion,
          municipio: it.municipio || propuesta.municipio_principal,
          direccion: it.direccion || '',
          cantidad: it.cantidad || 1,
          unidad: it.unidad || 'Unidad',
          valor_unitario_cop: it.valor_unitario || 0,
          subtotal_cop: it.subtotal || 0,
        });
      }
      for (const v of f.viaticos || []) {
        nuevosViaticos.push({
          orden: nuevosViaticos.length + 1,
          fase_orden: orden,
          categoria: v.categoria || 'TRANSPORTE',
          descripcion: v.concepto,
          cantidad: v.cantidad || 1,
          unidad: v.unidad || 'Día',
          valor_unitario_cop: v.valor_unitario || 0,
          subtotal_cop: v.valor || 0,
        });
      }

      const hon = Math.round(Number(f.subtotal_honorarios || 0));
      const viat = Math.round(Number(f.subtotal_viaticos || 0));
      const tot = hon + viat;
      return {
        orden,
        codigo: `F${orden}`,
        nombre: f.nombre,
        tipo_rubro: (f.items || []).length > 1 ? 'PAQUETE_PREDIOS' : 'FASE_TECNICA',
        descripcion: f.descripcion || '',
        entregables: f.entregables || '',
        plazo_dias: f.plazo_dias || 15,
        es_prerrequisito: f.es_prerrequisito ? 1 : 0,
        depende_de_fase_orden: f.depende_de_fase_orden ?? null,
        subtotal_cop: tot,
        subtotal_honorarios_cop: hon,
        subtotal_viaticos_cop: viat,
        total_fase_cop: tot,
        estado_aprobacion: 'PENDIENTE',
        hitos_pago: construirHitosPorEsquema(hon, viat, pctHon, pctViat),
      };
    });

    setFases(nuevasFases);
    setPredios(nuevosPredios);
    setViaticos(nuevosViaticos);
    setEsMultipredio(nuevosPredios.length > 0);
    setPasoInicial('editor');
    setSecAbiertas({
      emisor: false,
      cliente: false,
      fases: true,
      generales: false,
      pago: false,
      documentos: false,
    });
    setFasesAbiertas({});
    setRefinarAbierto(false);
    setInstruccionRefinar('');
    const notaFallback =
      modeloUsado === 'respaldo_local_sin_api_key'
        ? ' (Nota: usando motor de respaldo local porque no hay GEMINI_API_KEY en el .env del backend).'
        : '';
    setMensaje(
      (esRefinamiento
        ? `Propuesta refinada con IA (${modeloUsado}). Revisa el resumen y guarda cuando esté lista.`
        : `Propuesta estructurada con IA (${modeloUsado}): ${nuevasFases.length} fase(s), ${nuevosPredios.length} ítem(s) y ${nuevosViaticos.length} rubro(s) de viáticos.`) +
        notaFallback
    );
  };

  // Sincronización derivada de viáticos por fase
  const fasesConViaticos = useMemo(() => {
    const viatPorFase = new Map<number, number>();
    for (const v of viaticos) {
      if (v.fase_orden) {
        viatPorFase.set(v.fase_orden, (viatPorFase.get(v.fase_orden) || 0) + Number(v.subtotal_cop || 0));
      }
    }
    return fases.map((f) => {
      const hon = Math.round(
        Number(
          f.subtotal_honorarios_cop !== undefined
            ? f.subtotal_honorarios_cop
            : f.tipo_rubro === 'VIATICOS'
              ? 0
              : f.subtotal_cop || 0
        )
      );
      const viat = viatPorFase.has(f.orden)
        ? Math.round(viatPorFase.get(f.orden)!)
        : Math.round(
            Number(
              f.subtotal_viaticos_cop !== undefined
                ? f.subtotal_viaticos_cop
                : f.tipo_rubro === 'VIATICOS'
                  ? f.subtotal_cop || 0
                  : 0
            )
          );
      const totalFase = hon + viat;
      return {
        ...f,
        subtotal_honorarios_cop: hon,
        subtotal_viaticos_cop: viat,
        total_fase_cop: totalFase,
        subtotal_cop: totalFase,
      };
    });
  }, [fases, viaticos]);

  const totales = useMemo(() => {
    const subtotalHonorarios = Math.round(
      fasesConViaticos.reduce((acc, f) => acc + Number(f.subtotal_honorarios_cop || 0), 0)
    );
    const subtotalViaticosFases = Math.round(
      fasesConViaticos.reduce((acc, f) => acc + Number(f.subtotal_viaticos_cop || 0), 0)
    );
    const subtotalViaticosGenerales = Math.round(
      viaticos.filter((v) => !v.fase_orden).reduce((acc, v) => acc + Number(v.subtotal_cop || 0), 0)
    );
    const subtotalViaticos = subtotalViaticosFases + subtotalViaticosGenerales;

    const descNum = Math.max(0, Number(descuentoValor) || 0);
    const descuentoCop =
      modoDescuento === 'pct'
        ? Math.round(subtotalHonorarios * (Math.min(100, descNum) / 100))
        : Math.min(subtotalHonorarios, Math.round(descNum));
    const descuentoPct =
      modoDescuento === 'pct'
        ? Math.min(100, descNum)
        : subtotalHonorarios > 0
          ? Math.round((descuentoCop / subtotalHonorarios) * 10000) / 100
          : 0;
    const baseGravable = Math.max(0, subtotalHonorarios - descuentoCop);
    const pctIva = tipoEmisor === 'INGEOPREDIAL_SAS' && aplicaIva ? Math.max(0, Number(porcentajeIva) || 0) : 0;
    const valorIva = tipoEmisor === 'INGEOPREDIAL_SAS' && aplicaIva ? Math.round(baseGravable * (pctIva / 100)) : 0;
    const totalFinal = baseGravable + valorIva + subtotalViaticos;

    const pctHon = Math.max(0, Math.min(100, Number(pctAnticipoHonorarios) || 0));
    const pctViat = Math.max(0, Math.min(100, Number(pctAnticipoViaticos) || 0));
    const anticipoHonorariosCop = Math.round((baseGravable + valorIva) * (pctHon / 100));
    const anticipoViaticosCop = Math.round(subtotalViaticos * (pctViat / 100));
    const totalAnticipoCop = anticipoHonorariosCop + anticipoViaticosCop;
    const saldoContraEntregaCop = Math.max(0, totalFinal - totalAnticipoCop);

    return {
      subtotalHonorarios,
      subtotalViaticos,
      descuentoCop,
      descuentoPct,
      baseGravable,
      pctIva,
      valorIva,
      totalFinal,
      pctHon,
      pctViat,
      anticipoHonorariosCop,
      anticipoViaticosCop,
      totalAnticipoCop,
      saldoContraEntregaCop,
    };
  }, [
    fasesConViaticos,
    viaticos,
    descuentoValor,
    modoDescuento,
    tipoEmisor,
    aplicaIva,
    porcentajeIva,
    pctAnticipoHonorarios,
    pctAnticipoViaticos,
  ]);

  const refinarEditorConIA = async () => {
    if (!instruccionRefinar.trim()) return;
    setError('');
    setMensaje('');
    setRefinandoIA(true);
    try {
      const borradorActual: PropuestaIAGeneradaV2 = {
        cliente_nombre: clienteNombre || 'Cliente por confirmar',
        cliente_nit: clienteDocumento || 'Por suministrar',
        cliente_contacto: '',
        cliente_telefono: clienteTelefono || null,
        cliente_correo: clienteCorreo || null,
        titulo_proyecto: tituloProyecto || 'Propuesta Técnica y Económica',
        municipio_principal: municipioPrincipal || 'Bogotá D.C.',
        objeto,
        alcance_general: alcanceGeneral,
        objeto_alcance: [objeto, alcanceGeneral].filter(Boolean).join('\n\n'),
        emisor_tipo: tipoEmisor === 'PERSONA_NATURAL' ? 'PERSONA_NATURAL' : 'PERSONA_JURIDICA',
        emisor_nombre: emisorNombre,
        aplica_iva: tipoEmisor === 'INGEOPREDIAL_SAS' && aplicaIva,
        porcentaje_iva: tipoEmisor === 'INGEOPREDIAL_SAS' && aplicaIva ? Number(porcentajeIva || 19) : 0,
        plazo_estimado_dias: Number(plazoDias) || 15,
        validez_dias: Number(validezDias) || 30,
        fases: fasesConViaticos.map((f) => ({
          orden: f.orden,
          nombre: f.nombre,
          descripcion: f.descripcion || '',
          entregables: f.entregables || '',
          plazo_dias: f.plazo_dias || 15,
          es_prerrequisito: Boolean(f.es_prerrequisito),
          depende_de_fase_orden: f.depende_de_fase_orden ?? null,
          items: predios
            .filter((p) => p.fase_orden === f.orden)
            .map((p) => ({
              tipo_item: p.tipo_item || 'SERVICIO',
              descripcion: p.identificador_predio,
              municipio: p.municipio || municipioPrincipal,
              direccion: p.direccion || null,
              cantidad: Number(p.cantidad ?? 1) || 1,
              unidad: p.unidad || 'Unidad',
              valor_unitario: Number(p.valor_unitario_cop || 0),
              subtotal:
                p.subtotal_cop ?? Math.round((Number(p.cantidad ?? 1) || 1) * Number(p.valor_unitario_cop || 0)),
            })),
          viaticos: viaticos
            .filter((v) => v.fase_orden === f.orden)
            .map((v) => ({
              categoria: v.categoria,
              concepto: v.descripcion,
              cantidad: v.cantidad,
              unidad: v.unidad,
              valor_unitario: v.valor_unitario_cop,
              valor: v.subtotal_cop,
            })),
          subtotal_honorarios: f.subtotal_honorarios_cop || 0,
          subtotal_viaticos: f.subtotal_viaticos_cop || 0,
        })),
        condiciones_pago: {
          porcentaje_anticipo_honorarios: Number(pctAnticipoHonorarios) || 50,
          porcentaje_anticipo_viaticos: Number(pctAnticipoViaticos) || 100,
          notas_forma_pago: notasFormaPago,
        },
        exclusiones,
      };

      const resp = await apiFetch<RespuestaIAGenerar>(apiUrl, token, '/api/cotizaciones/ia/refinar', {
        method: 'POST',
        body: {
          borrador_actual: borradorActual,
          instruccion: instruccionRefinar.trim(),
        },
      });
      aplicarPropuestaIA(resp.propuesta, resp.modelo_ia, true);
    } catch (err) {
      manejarError(err);
    } finally {
      setRefinandoIA(false);
    }
  };

  const cambiarTipoEmisor = (nuevo: TipoEmisor) => {
    setTipoEmisor(nuevo);
    const preset = PRESETS_EMISOR[nuevo];
    const otroPreset = PRESETS_EMISOR[nuevo === 'PERSONA_NATURAL' ? 'INGEOPREDIAL_SAS' : 'PERSONA_NATURAL'];
    if (nuevo === 'PERSONA_NATURAL') setAplicaIva(false);
    if (!emisorNombre || emisorNombre === otroPreset.nombre) setEmisorNombre(preset.nombre);
    if (!emisorRegimen || emisorRegimen === otroPreset.regimen) setEmisorRegimen(preset.regimen);
    if (!emisorNotaTributaria || emisorNotaTributaria === otroPreset.nota) setEmisorNotaTributaria(preset.nota);
    if (!emisorCargoFirma || emisorCargoFirma === otroPreset.cargo) setEmisorCargoFirma(preset.cargo);
    if (nuevo === 'PERSONA_NATURAL') {
      if (emisorTelefono.trim() === '313 697 0577') setEmisorTelefono('');
      if (/ingeopredial/i.test(emisorCorreo)) setEmisorCorreo('');
    } else {
      if (!emisorTelefono.trim()) setEmisorTelefono('313 697 0577');
      if (!emisorCorreo.trim()) setEmisorCorreo(usuario.correo || 'contacto@ingeopredial.com');
    }
  };

  const actualizarFase = (idx: number, patch: Partial<CotizacionFase>) => {
    setFases((prev) =>
      prev.map((f, i) => {
        if (i !== idx) return f;
        const next = { ...f, ...patch };
        const hon =
          next.tipo_rubro === 'VIATICOS'
            ? 0
            : Math.round(Number(next.subtotal_honorarios_cop ?? next.subtotal_cop ?? 0));
        const viat = Math.round(
          Number(next.subtotal_viaticos_cop ?? (next.tipo_rubro === 'VIATICOS' ? next.subtotal_cop : 0))
        );
        const tot = hon + viat;
        next.subtotal_honorarios_cop = hon;
        next.subtotal_viaticos_cop = viat;
        next.total_fase_cop = tot;
        next.subtotal_cop = tot;
        if (
          patch.subtotal_honorarios_cop !== undefined ||
          patch.subtotal_viaticos_cop !== undefined ||
          patch.subtotal_cop !== undefined
        ) {
          next.hitos_pago = recalcularHitosDeFase(tot, next.hitos_pago);
        }
        return next;
      })
    );
  };

  const actualizarHito = (faseIdx: number, hitoIdx: number, patch: Partial<CotizacionHitoPago>) => {
    setFases((prev) =>
      prev.map((f, i) => {
        if (i !== faseIdx) return f;
        const fSynced = fasesConViaticos[i] || f;
        const hitosActualizados = f.hitos_pago.map((h, j) => (j === hitoIdx ? { ...h, ...patch } : h));
        return { ...f, hitos_pago: recalcularHitosDeFase(fSynced.total_fase_cop || f.subtotal_cop, hitosActualizados) };
      })
    );
  };

  const aplicarEsquemaHitos = (faseIdx: number, tipo: 'esquema' | '100') => {
    const pctHon = Math.max(0, Math.min(100, Number(pctAnticipoHonorarios) || 50));
    const pctViat = Math.max(0, Math.min(100, Number(pctAnticipoViaticos) || 100));
    setFases((prev) =>
      prev.map((f, i) => {
        if (i !== faseIdx) return f;
        const fSynced = fasesConViaticos[i] || f;
        const hon = fSynced.subtotal_honorarios_cop || 0;
        const viat = fSynced.subtotal_viaticos_cop || 0;
        const tot = fSynced.total_fase_cop || 0;
        const plantilla: CotizacionHitoPago[] =
          tipo === '100'
            ? [{ orden: 1, descripcion: 'Pago único 100% previo / contra entrega', porcentaje_fase: 100, valor_cop: tot }]
            : construirHitosPorEsquema(hon, viat, pctHon, pctViat);
        return { ...f, hitos_pago: recalcularHitosDeFase(tot, plantilla) };
      })
    );
  };

  const aplicarEsquemaATodasLasFases = () => {
    const pctHon = Math.max(0, Math.min(100, Number(pctAnticipoHonorarios) || 50));
    const pctViat = Math.max(0, Math.min(100, Number(pctAnticipoViaticos) || 100));
    setFases((prev) =>
      prev.map((f, i) => {
        const fSynced = fasesConViaticos[i] || f;
        const hon = fSynced.subtotal_honorarios_cop || 0;
        const viat = fSynced.subtotal_viaticos_cop || 0;
        const tot = fSynced.total_fase_cop || 0;
        return {
          ...f,
          subtotal_honorarios_cop: hon,
          subtotal_viaticos_cop: viat,
          total_fase_cop: tot,
          subtotal_cop: tot,
          hitos_pago: recalcularHitosDeFase(tot, construirHitosPorEsquema(hon, viat, pctHon, pctViat)),
        };
      })
    );
    setMensaje(
      `Esquema (${pctHon}% anticipo honorarios + ${pctViat}% viáticos al iniciar / saldo contra entrega) aplicado a todas las fases.`
    );
  };

  const agregarHito = (faseIdx: number) => {
    setFases((prev) =>
      prev.map((f, i) => {
        if (i !== faseIdx) return f;
        const fSynced = fasesConViaticos[i] || f;
        const sumaActual = f.hitos_pago.reduce((a, h) => a + Number(h.porcentaje_fase || 0), 0);
        const restante = Math.max(0, Math.round((100 - sumaActual) * 100) / 100);
        const nuevoHito: CotizacionHitoPago = {
          orden: f.hitos_pago.length + 1,
          descripcion: `Pago ${f.hitos_pago.length + 1} de la fase`,
          porcentaje_fase: restante,
          valor_cop: 0,
          condicion_pago: '',
        };
        return {
          ...f,
          hitos_pago: recalcularHitosDeFase(fSynced.total_fase_cop || f.subtotal_cop, [...f.hitos_pago, nuevoHito]),
        };
      })
    );
  };

  const eliminarHito = (faseIdx: number, hitoIdx: number) => {
    setFases((prev) =>
      prev.map((f, i) => {
        if (i !== faseIdx || f.hitos_pago.length <= 1) return f;
        const fSynced = fasesConViaticos[i] || f;
        return {
          ...f,
          hitos_pago: recalcularHitosDeFase(
            fSynced.total_fase_cop || f.subtotal_cop,
            f.hitos_pago.filter((_, j) => j !== hitoIdx)
          ),
        };
      })
    );
  };

  const agregarFase = (tipo: TipoRubroFase) => {
    const pctHon = Number(pctAnticipoHonorarios) || 50;
    const pctViat = Number(pctAnticipoViaticos) || 100;
    const maxOrden = fases.reduce((m, f) => Math.max(m, f.orden), 0);
    const nuevaOrden = maxOrden + 1;
    setFases((prev) => [...prev, crearFaseBase(nuevaOrden, tipo, pctHon, pctViat)]);
    setFasesAbiertas((prev) => ({ ...prev, [nuevaOrden]: true }));
  };

  const eliminarFase = (idx: number) => {
    if (fases.length <= 1) return;
    const ordenEliminado = fases[idx].orden;
    setFases((prev) =>
      prev
        .filter((_, i) => i !== idx)
        .map((f, newIdx) => ({
          ...f,
          orden: newIdx + 1,
          depende_de_fase_orden:
            f.depende_de_fase_orden === ordenEliminado || (f.depende_de_fase_orden && f.depende_de_fase_orden >= newIdx + 1)
              ? null
              : f.depende_de_fase_orden,
        }))
    );
    setPredios((prev) => prev.map((p) => (p.fase_orden === ordenEliminado ? { ...p, fase_orden: null } : p)));
    setViaticos((prev) => prev.map((v) => (v.fase_orden === ordenEliminado ? { ...v, fase_orden: null } : v)));
  };

  const agregarItemEnFase = (faseOrden: number | null) => {
    setEsMultipredio(true);
    setPredios((prev) => [
      ...prev,
      {
        orden: prev.length + 1,
        tipo_item: 'PREDIO',
        identificador_predio: `Ítem / Predio ${prev.length + 1}`,
        municipio: municipioPrincipal,
        direccion: '',
        matricula_inmobiliaria: '',
        codigo_catastral: '',
        area_terreno_m2: null,
        area_construida_m2: null,
        cantidad: 1,
        unidad: 'Predio',
        valor_unitario_cop: 0,
        subtotal_cop: 0,
        fase_orden: faseOrden,
      },
    ]);
  };

  const actualizarPredio = (idx: number, patch: Partial<CotizacionPredio>) => {
    setPredios((list) =>
      list.map((item, j) => {
        if (j !== idx) return item;
        const next = { ...item, ...patch };
        const cant = Math.max(0.01, Number(next.cantidad ?? 1) || 1);
        const unit = Math.round(Number(next.valor_unitario_cop || 0));
        next.subtotal_cop = Math.round(cant * unit);
        return next;
      })
    );
  };

  const aplicarSumaPrediosAFase = (ordenFase: number) => {
    const items = predios.filter((p) => p.fase_orden === ordenFase);
    const suma = items.reduce(
      (a, p) => a + Number(p.subtotal_cop ?? Math.round((Number(p.cantidad ?? 1) || 1) * Number(p.valor_unitario_cop || 0))),
      0
    );
    const idx = fases.findIndex((f) => f.orden === ordenFase);
    if (idx >= 0) {
      actualizarFase(idx, { subtotal_honorarios_cop: Math.round(suma) });
      setMensaje(`Honorarios de Fase ${ordenFase} actualizados con ${items.length} ítem(s): ${formatoCOP(suma)}.`);
    }
  };

  const agregarViaticoEnFase = (faseOrden: number | null) => {
    setViaticos((prev) => [
      ...prev,
      {
        orden: prev.length + 1,
        fase_orden: faseOrden,
        categoria: 'TRANSPORTE',
        descripcion: 'Desplazamiento / Transporte de comisión',
        cantidad: 1,
        unidad: 'Día',
        valor_unitario_cop: 0,
        subtotal_cop: 0,
      },
    ]);
  };

  const actualizarViatico = (idx: number, patch: Partial<CotizacionViatico>) => {
    setViaticos((list) =>
      list.map((v, j) => {
        if (j !== idx) return v;
        const next = { ...v, ...patch };
        const cant = Math.max(0.01, Number(next.cantidad ?? 1) || 1);
        const unit = Math.round(Number(next.valor_unitario_cop || 0));
        next.subtotal_cop = Math.round(cant * unit);
        return next;
      })
    );
  };

  const construirPayload = () => ({
    tipo_emisor: tipoEmisor,
    emisor_nombre: emisorNombre,
    emisor_documento: emisorDocumento || null,
    emisor_regimen_tributario: emisorRegimen,
    emisor_nota_tributaria: emisorNotaTributaria,
    emisor_datos_bancarios: emisorDatosBancarios,
    emisor_cargo_firma: emisorCargoFirma,
    aplica_iva: tipoEmisor === 'INGEOPREDIAL_SAS' && aplicaIva ? 1 : 0,
    porcentaje_iva: tipoEmisor === 'INGEOPREDIAL_SAS' && aplicaIva ? Number(porcentajeIva || 19) : 0,
    porcentaje_anticipo_honorarios: Number(pctAnticipoHonorarios) || 50,
    porcentaje_anticipo_viaticos: Number(pctAnticipoViaticos) || 100,
    notas_forma_pago: notasFormaPago || null,
    cliente_nombre: clienteNombre,
    cliente_documento: clienteDocumento || null,
    cliente_telefono: clienteTelefono || null,
    cliente_correo: clienteCorreo || null,
    titulo_proyecto: tituloProyecto,
    municipio_principal: municipioPrincipal,
    objeto: objeto || null,
    alcance_general: alcanceGeneral || null,
    exclusiones: exclusiones || null,
    plazo_estimado_dias: Number(plazoDias) || 15,
    validez_dias: Number(validezDias) || 30,
    es_multipredio: esMultipredio || predios.length > 0 ? 1 : 0,
    descuento_volumen_pct: modoDescuento === 'pct' ? Number(descuentoValor) || 0 : null,
    descuento_volumen_cop: modoDescuento === 'cop' ? Number(descuentoValor) || 0 : null,
    fases: fasesConViaticos,
    predios: esMultipredio || predios.length > 0 ? predios : [],
    viaticos,
    ...(!cot?.id && leadPrefill?.oportunidad_id ? { oportunidad_id: leadPrefill.oportunidad_id } : {}),
  });

  const guardarBorrador = async (e?: React.FormEvent): Promise<number | null> => {
    if (e) e.preventDefault();
    if (!clienteNombre.trim() || !tituloProyecto.trim()) {
      setSecAbiertas((prev) => ({ ...prev, cliente: true }));
      setError('Complete al menos el Nombre del Cliente y el Título del Proyecto en la sección Cliente.');
      return null;
    }
    setError('');
    setMensaje('');
    setGuardando(true);
    try {
      const payload = construirPayload();
      const resp = cot?.id
        ? await apiFetch<{ mensaje: string } & CotizacionDetalle>(apiUrl, token, `/api/cotizaciones/${cot.id}`, {
            method: 'PUT',
            body: payload,
          })
        : await apiFetch<{ mensaje: string } & CotizacionDetalle>(apiUrl, token, '/api/cotizaciones', {
            method: 'POST',
            body: payload,
          });
      setMensaje(resp.mensaje);
      onRefreshDashboard();
      await onAbrirCotizacion(resp.cotizacion.id);
      return resp.cotizacion.id;
    } catch (err) {
      manejarError(err);
      return null;
    } finally {
      setGuardando(false);
    }
  };

  const generarBorradorDoc = async () => {
    if (!cot?.id) return;
    setError('');
    setMensaje('');
    setGenerandoDoc(true);
    try {
      const resp = await apiFetch<DocGeneradoResp>(apiUrl, token, `/api/cotizaciones/${cot.id}/generar-documento`, {
        method: 'POST',
      });
      setDocGenerado(resp);
      setMensaje('Borrador Word (.docx) y PDF generados en texto negro y respaldados.');
    } catch (err) {
      manejarError(err);
    } finally {
      setGenerandoDoc(false);
    }
  };

  const clonarSinRecalcular = async () => {
    if (!cot?.id) return;
    setError('');
    setMensaje('');
    setClonando(true);
    try {
      const resp = await apiFetch<{ mensaje: string } & CotizacionDetalle>(
        apiUrl,
        token,
        `/api/cotizaciones/${cot.id}/clonar`,
        { method: 'POST', body: {} }
      );
      setMensaje(resp.mensaje);
      await onAbrirCotizacion(resp.cotizacion.id);
    } catch (err) {
      manejarError(err);
    } finally {
      setClonando(false);
    }
  };

  const fasesPendientes = useMemo(
    () => fasesConViaticos.filter((f) => f.id && (f.estado_aprobacion || 'PENDIENTE') !== 'APROBADA'),
    [fasesConViaticos]
  );

  const abrirModalAprobacion = () => {
    setFasesSeleccionadas(fasesPendientes.map((f) => f.id!).filter(Boolean));
    setModoProyecto('INDEPENDIENTE_POR_FASE');
    setModalAprobarAbierto(true);
  };

  const confirmarAprobacionFases = async () => {
    if (!cot?.id || fasesSeleccionadas.length === 0) return;
    setError('');
    setMensaje('');
    setAprobandoFases(true);
    try {
      const resp = await apiFetch<{ mensaje: string } & CotizacionDetalle>(
        apiUrl,
        token,
        `/api/cotizaciones/${cot.id}/aprobar-fases`,
        {
          method: 'POST',
          body: {
            fase_ids: fasesSeleccionadas,
            modo_proyecto: modoProyecto,
            permitir_sin_archivo_externo: true,
          },
        }
      );
      setModalAprobarAbierto(false);
      setMensaje(resp.mensaje);
      onRefreshDashboard();
      await onAbrirCotizacion(resp.cotizacion.id);
    } catch (err) {
      manejarError(err);
    } finally {
      setAprobandoFases(false);
    }
  };

  const descargarDefinitivo = async () => {
    if (!cot?.id) return;
    setError('');
    try {
      const data = await apiFetch<{
        nombre_archivo: string;
        mime_type: string;
        drive_url: string | null;
        contenido_base64: string | null;
      }>(apiUrl, token, `/api/cotizaciones/${cot.id}/definitivo/descargar`);
      if (data.contenido_base64) {
        const a = document.createElement('a');
        a.href = `data:${data.mime_type || 'application/octet-stream'};base64,${data.contenido_base64}`;
        a.download = data.nombre_archivo;
        a.click();
      } else if (data.drive_url) {
        window.open(data.drive_url, '_blank', 'noreferrer');
      } else {
        setError('El archivo definitivo solo tiene registro de metadatos; no se encontró copia local ni enlace Drive.');
      }
    } catch (err) {
      manejarError(err);
    }
  };

  const proyectoPorId = useMemo(() => {
    const mapa = new Map<
      number,
      { id: number; consecutivo_cotizacion: string; consecutivo_contrato?: string | null; estado: string }
    >();
    if (detalleInicial?.proyecto) mapa.set(detalleInicial.proyecto.id, detalleInicial.proyecto);
    for (const p of detalleInicial?.proyectos_fases || []) {
      mapa.set(p.id, p);
    }
    return mapa;
  }, [detalleInicial]);

  if (pasoInicial === 'ia' && !detalleInicial) {
    const promptLead = leadPrefill
      ? [
          `Cliente: ${leadPrefill.cliente_nombre}${leadPrefill.empresa ? ` (${leadPrefill.empresa} — ${leadPrefill.tipo_cliente})` : ''}.`,
          leadPrefill.telefono_whatsapp ? `WhatsApp: ${leadPrefill.telefono_whatsapp}.` : '',
          leadPrefill.correo ? `Correo: ${leadPrefill.correo}.` : '',
          leadPrefill.servicio_interes ? `Servicio requerido: ${leadPrefill.servicio_interes}.` : '',
          leadPrefill.municipio_predio ? `Municipio: ${leadPrefill.municipio_predio}.` : '',
          leadPrefill.valor_estimado > 0
            ? `Presupuesto estimado inicial: $${leadPrefill.valor_estimado.toLocaleString('es-CO')} COP.`
            : '',
          leadPrefill.contexto_tecnico ? `Contexto técnico: ${leadPrefill.contexto_tecnico}` : '',
        ]
          .filter(Boolean)
          .join('\n')
      : undefined;

    return (
      <CotizacionAsistenteIA
        apiUrl={apiUrl}
        token={token}
        promptInicial={promptLead}
        autoGenerar={Boolean(leadPrefill)}
        leadResumen={
          leadPrefill
            ? `Lead #${leadPrefill.oportunidad_id} — ${leadPrefill.cliente_nombre} (${leadPrefill.servicio_interes || 'Servicio por definir'})`
            : undefined
        }
        onVolver={onVolver}
        onPropuestaGenerada={(prop, mod) => aplicarPropuestaIA(prop, mod, false)}
        onModoManual={() => {
          setPasoInicial('editor');
          setSecAbiertas({
            emisor: true,
            cliente: true,
            fases: true,
            generales: false,
            pago: false,
            documentos: false,
          });
          setFasesAbiertas({ 1: true });
        }}
        onSesionExpirada={onSesionExpirada}
      />
    );
  }

  const prediosGenerales = predios
    .map((p, idx) => ({ p, idx }))
    .filter(({ p }) => !p.fase_orden);
  const viaticosGenerales = viaticos
    .map((v, idx) => ({ v, idx }))
    .filter(({ v }) => !v.fase_orden);

  return (
    <div>
      {/* Barra superior compacta */}
      <div className="fin-card-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-light btn-sm" onClick={onVolver}>
            <ArrowLeft size={16} /> Volver
          </button>
          <h3 style={{ margin: 0, color: '#0d2b45' }}>
            {cot ? `${cot.consecutivo} (v${cot.version})` : tituloProyecto || 'Borrador de Cotización'}
          </h3>
          <span
            className={`fin-badge ${
              estadoActual === 'APROBADA_CONGELADA'
                ? 'verde'
                : estadoActual === 'REEMPLAZADA' || estadoActual === 'ANULADA'
                  ? 'rojo'
                  : 'ambar'
            }`}
          >
            {estadoActual}
          </span>
        </div>

        <div className="fin-actions">
          {!soloLectura && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setRefinarAbierto((prev) => !prev)}
            >
              <Sparkles size={14} /> Refinar con IA
            </button>
          )}
          <button type="button" className="btn btn-light btn-sm" onClick={() => expandirOContraerTodo(true)}>
            Expandir todo
          </button>
          <button type="button" className="btn btn-light btn-sm" onClick={() => expandirOContraerTodo(false)}>
            Contraer todo
          </button>
          <button
            type="button"
            className="btn btn-light btn-sm"
            onClick={abrirVistaPrevia}
          >
            <Printer size={14} /> Vista Previa
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={exportarPdfVisual}
          >
            <Download size={14} /> Exportar / Descargar PDF
          </button>
        </div>
      </div>

      {/* Cinta de resumen compacto en vivo */}
      <div className="cot-summary-strip">
        <div>
          <span>Cliente</span>
          <strong>{clienteNombre || 'Por definir'}</strong>
        </div>
        <div>
          <span>Emisor</span>
          <strong>
            {tipoEmisor === 'PERSONA_NATURAL' ? 'Persona Natural (0% IVA)' : `INGEOPREDIAL S.A.S. (${aplicaIva ? `IVA ${porcentajeIva}%` : 'Sin IVA'})`}
          </strong>
        </div>
        <div>
          <span>Honorarios</span>
          <strong>{formatoCOP(totales.subtotalHonorarios)}</strong>
        </div>
        <div>
          <span>Viáticos</span>
          <strong>{formatoCOP(totales.subtotalViaticos)}</strong>
        </div>
        <div>
          <span>Gran Total</span>
          <strong style={{ color: '#2d8a39', fontSize: '1.05rem' }}>{formatoCOP(totales.totalFinal)}</strong>
        </div>
      </div>

      {/* Panel desplegable Refinar con IA */}
      {refinarAbierto && !soloLectura && (
        <div className="cot-ai-refine-box">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
            <strong style={{ color: '#0d2b45', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
              <Sparkles size={15} /> Ajustar propuesta actual con IA
            </strong>
            <button
              type="button"
              onClick={() => setRefinarAbierto(false)}
              style={{ background: 'none', border: 'none', cursor: 'pointer' }}
              aria-label="Cerrar refinamiento"
            >
              <X size={16} />
            </button>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
            <input
              style={{ flex: '1 1 320px', padding: '0.55rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1' }}
              placeholder="Ej: Ajusta los valores para que el total quede en $30.000.000 manteniendo las 2 fases..."
              value={instruccionRefinar}
              disabled={refinandoIA}
              onChange={(e) => setInstruccionRefinar(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={refinandoIA || !instruccionRefinar.trim()}
              onClick={refinarEditorConIA}
            >
              <Sparkles size={14} /> {refinandoIA ? 'Aplicando ajuste…' : 'Aplicar con IA'}
            </button>
          </div>
          <div className="cot-ai-examples" style={{ marginBottom: 0 }}>
            {SUGERENCIAS_REFINAMIENTO.map((sug) => (
              <button
                key={sug}
                type="button"
                className="cot-ai-example-chip"
                disabled={refinandoIA}
                onClick={() => setInstruccionRefinar(sug)}
              >
                {sug}
              </button>
            ))}
          </div>
        </div>
      )}

      {detalleInicial && detalleInicial.versiones_grupo.length > 1 && (
        <div className="cot-versiones-strip">
          {detalleInicial.versiones_grupo.map((v) => (
            <button
              key={v.id}
              type="button"
              className={`cot-version-chip ${v.id === cot?.id ? 'current' : ''}`}
              onClick={() => onAbrirCotizacion(v.id)}
            >
              <strong>v{v.version}</strong>
              <span>{v.consecutivo}</span>
              <span>({v.estado})</span>
              <span>{formatoCOP(v.total_final_cop)}</span>
            </button>
          ))}
        </div>
      )}

      {soloLectura && cot && (
        <div className="cot-banner-congelada">
          <div>
            <strong style={{ color: '#0d2b45', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <Lock size={16} /> Versión en modo solo lectura ({cot.estado})
            </strong>
            <div className="fin-muted" style={{ marginTop: '0.25rem' }}>
              {cot.archivo_definitivo_nombre ? (
                <>
                  Archivo definitivo: <strong>{cot.archivo_definitivo_nombre}</strong>
                  {cot.fecha_congelamiento ? ` • Congelada: ${fechaCorta(cot.fecha_congelamiento)}` : ''}
                </>
              ) : estadoActual === 'APROBADA_PARCIAL' ? (
                'Cotización aprobada parcialmente: puedes aprobar las fases pendientes o clonar a una nueva versión.'
              ) : (
                'Para realizar cambios sin alterar precios de las demás fases, clone esta versión a una nueva.'
              )}
              {(detalleInicial?.proyectos_fases?.length || 0) > 0 && (
                <div style={{ marginTop: '0.25rem' }}>
                  Expedientes generados:{' '}
                  {detalleInicial?.proyectos_fases?.map((pf) => (
                    <span key={pf.id} className="fin-badge verde" style={{ marginRight: '0.35rem' }}>
                      {pf.consecutivo_cotizacion} ({pf.consecutivo_contrato || pf.estado})
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className="fin-actions">
            {cot.archivo_definitivo_nombre && (
              <button type="button" className="btn btn-light btn-sm" onClick={descargarDefinitivo}>
                <Download size={14} /> Descargar Definitivo
              </button>
            )}
            {esSocio && fasesPendientes.length > 0 && (
              <button type="button" className="btn btn-primary btn-sm" onClick={abrirModalAprobacion}>
                <CheckCircle2 size={14} /> Aprobar Fases ({fasesPendientes.length})
              </button>
            )}
            <button type="button" className="btn btn-light btn-sm" onClick={clonarSinRecalcular} disabled={clonando}>
              <Copy size={14} /> {clonando ? 'Clonando…' : 'Clonar nueva versión'}
            </button>
          </div>
        </div>
      )}

      {error && <div className="alert-error">{error}</div>}
      {mensaje && <div className="fin-alert-ok">{mensaje}</div>}

      <form onSubmit={guardarBorrador}>
        {/* ACORDEÓN 1: EMISOR */}
        <section className="cot-accordion">
          <button type="button" className="cot-accordion-header" onClick={() => toggleSec('emisor')}>
            <div className="cot-accordion-title">
              {secAbiertas.emisor ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
              <strong>1. Emisor y Facturación</strong>
              <span className="cot-accordion-summary">
                {emisorNombre} • {tipoEmisor === 'PERSONA_NATURAL' ? 'Cuenta de Cobro (0% IVA)' : aplicaIva ? `Persona Jurídica (IVA ${porcentajeIva}%)` : 'Persona Jurídica (0% IVA)'}
              </span>
            </div>
            <span className={`fin-badge ${tipoEmisor === 'PERSONA_NATURAL' ? 'ambar' : 'azul'}`}>
              {tipoEmisor === 'PERSONA_NATURAL' ? 'Persona Natural' : 'INGEOPREDIAL S.A.S.'}
            </span>
          </button>

          {secAbiertas.emisor && (
            <div className="cot-accordion-body">
              <div className="cot-emisor-grid">
                <button
                  type="button"
                  disabled={soloLectura}
                  className={`cot-emisor-opt ${tipoEmisor === 'INGEOPREDIAL_SAS' ? 'active' : ''}`}
                  onClick={() => cambiarTipoEmisor('INGEOPREDIAL_SAS')}
                >
                  <strong>INGEOPREDIAL S.A.S.</strong>
                  <span>Persona Jurídica • NIT, régimen tributario y facturación con IVA configurable</span>
                </button>
                <button
                  type="button"
                  disabled={soloLectura}
                  className={`cot-emisor-opt ${tipoEmisor === 'PERSONA_NATURAL' ? 'active' : ''}`}
                  onClick={() => cambiarTipoEmisor('PERSONA_NATURAL')}
                >
                  <strong>Persona Natural / Cuenta de Cobro</strong>
                  <span>Sin IVA (0 %) • Perito o socio emisor directo (ej. Sebastián Bermúdez Téllez)</span>
                </button>
              </div>

              <div className="form-grid">
                <div className="form-group">
                  <label>Nombre / Razón Social del Emisor *</label>
                  <input required disabled={soloLectura} value={emisorNombre} onChange={(e) => setEmisorNombre(e.target.value)} />
                </div>
                <div className="form-group">
                  <label>{tipoEmisor === 'PERSONA_NATURAL' ? 'Cédula del Emisor' : 'NIT de la Sociedad'}</label>
                  <input
                    disabled={soloLectura}
                    placeholder={tipoEmisor === 'PERSONA_NATURAL' ? 'C.C. del profesional' : 'NIT 901...'}
                    value={emisorDocumento}
                    onChange={(e) => setEmisorDocumento(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label>Régimen Tributario</label>
                  <input disabled={soloLectura} value={emisorRegimen} onChange={(e) => setEmisorRegimen(e.target.value)} />
                </div>
                <div className="form-group">
                  <label>Cargo / Título en Firma</label>
                  <input disabled={soloLectura} value={emisorCargoFirma} onChange={(e) => setEmisorCargoFirma(e.target.value)} />
                </div>
                <div className="form-group">
                  <label>Teléfono del Emisor</label>
                  <input
                    disabled={soloLectura}
                    placeholder={tipoEmisor === 'PERSONA_NATURAL' ? 'Teléfono personal (ej. 310...)' : '313 697 0577'}
                    value={emisorTelefono}
                    onChange={(e) => setEmisorTelefono(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label>Correo del Emisor</label>
                  <input
                    type="email"
                    disabled={soloLectura}
                    placeholder={tipoEmisor === 'PERSONA_NATURAL' ? 'Correo personal' : 'contacto@ingeopredial.com'}
                    value={emisorCorreo}
                    onChange={(e) => setEmisorCorreo(e.target.value)}
                  />
                </div>
                {tipoEmisor === 'INGEOPREDIAL_SAS' ? (
                  <>
                    <div className="form-group">
                      <label>IVA sobre honorarios</label>
                      <label className="fin-check" style={{ marginTop: '0.1rem' }}>
                        <input type="checkbox" disabled={soloLectura} checked={aplicaIva} onChange={(e) => setAplicaIva(e.target.checked)} />
                        Aplicar IVA
                      </label>
                    </div>
                    {aplicaIva && (
                      <div className="form-group">
                        <label>% IVA</label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step="0.1"
                          disabled={soloLectura}
                          value={porcentajeIva}
                          onChange={(e) => setPorcentajeIva(e.target.value)}
                        />
                      </div>
                    )}
                  </>
                ) : (
                  <div className="form-group">
                    <label>Tratamiento de IVA</label>
                    <span className="fin-badge verde">No responsable de IVA (0 %)</span>
                  </div>
                )}
              </div>

              <div className="form-grid">
                <div className="form-group">
                  <label>Nota sobre IVA / Retenciones</label>
                  <textarea rows={2} disabled={soloLectura} value={emisorNotaTributaria} onChange={(e) => setEmisorNotaTributaria(e.target.value)} />
                </div>
                <div className="form-group">
                  <label>Datos Bancarios / Cuenta para Pago</label>
                  <textarea
                    rows={2}
                    disabled={soloLectura}
                    placeholder="Ej. Bancolombia Cuenta Corriente No. ..."
                    value={emisorDatosBancarios}
                    onChange={(e) => setEmisorDatosBancarios(e.target.value)}
                  />
                </div>
              </div>
            </div>
          )}
        </section>

        {/* ACORDEÓN 2: CLIENTE, OBJETO Y ALCANCE */}
        <section className="cot-accordion">
          <button type="button" className="cot-accordion-header" onClick={() => toggleSec('cliente')}>
            <div className="cot-accordion-title">
              {secAbiertas.cliente ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
              <strong>2. Cliente, Objeto y Alcance</strong>
              <span className="cot-accordion-summary">
                {clienteNombre || 'Sin cliente'} • {municipioPrincipal} • {plazoDias} días hábiles
              </span>
            </div>
            <span className="fin-badge azul">{tituloProyecto ? 'Completo' : 'Pendiente'}</span>
          </button>

          {secAbiertas.cliente && (
            <div className="cot-accordion-body">
              <div className="form-grid">
                <div className="form-group">
                  <label>Nombre o Razón Social del Cliente *</label>
                  <input required disabled={soloLectura} value={clienteNombre} onChange={(e) => setClienteNombre(e.target.value)} />
                </div>
                <div className="form-group">
                  <label>Cédula / NIT</label>
                  <input disabled={soloLectura} value={clienteDocumento} onChange={(e) => setClienteDocumento(e.target.value)} />
                </div>
                <div className="form-group">
                  <label>Teléfono</label>
                  <input disabled={soloLectura} value={clienteTelefono} onChange={(e) => setClienteTelefono(e.target.value)} />
                </div>
                <div className="form-group">
                  <label>Correo</label>
                  <input type="email" disabled={soloLectura} value={clienteCorreo} onChange={(e) => setClienteCorreo(e.target.value)} />
                </div>
                <div className="form-group">
                  <label>Título / Servicio Principal *</label>
                  <input required disabled={soloLectura} value={tituloProyecto} onChange={(e) => setTituloProyecto(e.target.value)} />
                </div>
                <div className="form-group">
                  <label>Municipio Principal *</label>
                  <input required disabled={soloLectura} value={municipioPrincipal} onChange={(e) => setMunicipioPrincipal(e.target.value)} />
                </div>
                <div className="form-group">
                  <label>Plazo (días hábiles)</label>
                  <input type="number" min={1} disabled={soloLectura} value={plazoDias} onChange={(e) => setPlazoDias(e.target.value)} />
                </div>
                <div className="form-group">
                  <label>Validez (días calendario)</label>
                  <input type="number" min={1} disabled={soloLectura} value={validezDias} onChange={(e) => setValidezDias(e.target.value)} />
                </div>
              </div>
              <div className="form-group">
                <label>Objeto de la Propuesta</label>
                <textarea rows={2} disabled={soloLectura} value={objeto} onChange={(e) => setObjeto(e.target.value)} />
              </div>
              <div className="form-group">
                <label>Alcance Técnico General</label>
                <textarea rows={3} disabled={soloLectura} value={alcanceGeneral} onChange={(e) => setAlcanceGeneral(e.target.value)} />
              </div>
            </div>
          )}
        </section>

        {/* ACORDEÓN 3: FASES INDEPENDIENTES (CON ÍTEMS Y VIÁTICOS DENTRO DE CADA FASE) */}
        <section className="cot-accordion">
          <div className="cot-accordion-header" onClick={() => toggleSec('fases')} role="button" tabIndex={0}>
            <div className="cot-accordion-title">
              {secAbiertas.fases ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
              <strong>3. Fases Independientes, Ítems y Viáticos</strong>
              <span className="cot-accordion-summary">
                {fasesConViaticos.length} fase(s) • {predios.length} ítem(s) • {viaticos.length} gasto(s) viáticos
              </span>
            </div>
            {!soloLectura && (
              <div className="fin-actions" onClick={(e) => e.stopPropagation()}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => agregarFase('FASE_TECNICA')}>
                  <Plus size={13} /> Fase
                </button>
                <button type="button" className="btn btn-light btn-sm" onClick={() => agregarFase('PAQUETE_PREDIOS')}>
                  <Plus size={13} /> Multipredio
                </button>
              </div>
            )}
          </div>

          {secAbiertas.fases && (
            <div className="cot-accordion-body">
              {fasesConViaticos.map((fase, faseIdx) => {
                const abierta = Boolean(fasesAbiertas[fase.orden]);
                const totalFase = fase.total_fase_cop || 0;
                const sumaPct =
                  Math.round(fase.hitos_pago.reduce((a, h) => a + Number(h.porcentaje_fase || 0), 0) * 100) / 100;
                const pctOk = totalFase === 0 || Math.abs(sumaPct - 100) <= 0.1;
                const fasesPrevias = fasesConViaticos.filter((f) => f.orden < fase.orden);
                const itemsFase = predios.map((p, idx) => ({ p, idx })).filter(({ p }) => p.fase_orden === fase.orden);
                const viaticosFase = viaticos.map((v, idx) => ({ v, idx })).filter(({ v }) => v.fase_orden === fase.orden);
                const aprobada = (fase.estado_aprobacion || 'PENDIENTE') === 'APROBADA';
                const proyFase = fase.proyecto_fase_id ? proyectoPorId.get(fase.proyecto_fase_id) : undefined;

                return (
                  <div key={fase.orden} className={`cot-fase-accordion ${fase.tipo_rubro === 'VIATICOS' ? 'viaticos' : ''}`}>
                    <div className="cot-fase-acc-head" onClick={() => toggleFase(fase.orden)} role="button" tabIndex={0}>
                      <div className="cot-fase-title">
                        {abierta ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                        <span className="fin-badge azul">Fase {fase.orden}</span>
                        <strong>
                          {fase.nombre || 'Sin nombre'} — {formatoCOP(totalFase)}
                        </strong>
                        {aprobada && (
                          <span className="fin-badge verde">
                            APROBADA {proyFase ? `• ${proyFase.consecutivo_cotizacion}` : ''}
                          </span>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }} onClick={(e) => e.stopPropagation()}>
                        <span className="fin-muted">
                          Hon: <strong>{formatoCOP(fase.subtotal_honorarios_cop)}</strong> | Viat:{' '}
                          <strong>{formatoCOP(fase.subtotal_viaticos_cop)}</strong>
                          {itemsFase.length > 0 ? ` • ${itemsFase.length} ítem(s)` : ''}
                        </span>
                        {!soloLectura && fasesConViaticos.length > 1 && (
                          <button type="button" className="btn btn-danger btn-sm" onClick={() => eliminarFase(faseIdx)}>
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </div>

                    {abierta && (
                      <div className="cot-fase-acc-body">
                        <div className="form-grid">
                          <div className="form-group">
                            <label>Nombre de la Fase *</label>
                            <input
                              required
                              disabled={soloLectura}
                              value={fase.nombre}
                              onChange={(e) => actualizarFase(faseIdx, { nombre: e.target.value })}
                            />
                          </div>
                          <div className="form-group">
                            <label>Tipo de Rubro</label>
                            <select
                              disabled={soloLectura}
                              value={fase.tipo_rubro}
                              onChange={(e) => actualizarFase(faseIdx, { tipo_rubro: e.target.value as TipoRubroFase })}
                            >
                              <option value="FASE_TECNICA">Fase Técnica / Honorarios</option>
                              <option value="PAQUETE_PREDIOS">Paquete Multipredio</option>
                              <option value="VIATICOS">Viáticos Discriminados</option>
                              <option value="OTRO">Otro Rubro</option>
                            </select>
                          </div>
                          {fase.tipo_rubro !== 'VIATICOS' && (
                            <div className="form-group">
                              <label>Honorarios Técnicos (COP) *</label>
                              <input
                                type="number"
                                min={0}
                                required
                                disabled={soloLectura}
                                value={fase.subtotal_honorarios_cop ?? 0}
                                onChange={(e) =>
                                  actualizarFase(faseIdx, { subtotal_honorarios_cop: Number(e.target.value) || 0 })
                                }
                              />
                            </div>
                          )}
                          <div className="form-group">
                            <label>Viáticos Fase (COP){viaticosFase.length > 0 ? ' (calculado)' : ''}</label>
                            <input
                              type="number"
                              min={0}
                              disabled={soloLectura || viaticosFase.length > 0}
                              value={fase.subtotal_viaticos_cop ?? 0}
                              onChange={(e) =>
                                actualizarFase(faseIdx, { subtotal_viaticos_cop: Number(e.target.value) || 0 })
                              }
                            />
                          </div>
                          <div className="form-group">
                            <label>Plazo (días hábiles)</label>
                            <input
                              type="number"
                              min={1}
                              disabled={soloLectura}
                              value={fase.plazo_dias ?? ''}
                              onChange={(e) =>
                                actualizarFase(faseIdx, { plazo_dias: e.target.value ? Number(e.target.value) : null })
                              }
                            />
                          </div>
                          <div className="form-group">
                            <label>Depende de fase previa</label>
                            <select
                              disabled={soloLectura || fasesPrevias.length === 0}
                              value={fase.depende_de_fase_orden ?? ''}
                              onChange={(e) =>
                                actualizarFase(faseIdx, {
                                  depende_de_fase_orden: e.target.value ? Number(e.target.value) : null,
                                })
                              }
                            >
                              <option value="">Independiente</option>
                              {fasesPrevias.map((fp) => (
                                <option key={fp.orden} value={fp.orden}>
                                  Fase {fp.orden}: {fp.nombre}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div className="form-grid">
                          <div className="form-group">
                            <label>Descripción / Alcance de la Fase</label>
                            <textarea
                              rows={2}
                              disabled={soloLectura}
                              value={fase.descripcion || ''}
                              onChange={(e) => actualizarFase(faseIdx, { descripcion: e.target.value })}
                            />
                          </div>
                          <div className="form-group">
                            <label>Entregables</label>
                            <textarea
                              rows={2}
                              disabled={soloLectura}
                              value={fase.entregables || ''}
                              onChange={(e) => actualizarFase(faseIdx, { entregables: e.target.value })}
                            />
                          </div>
                        </div>

                        <label className="fin-check" style={{ marginBottom: '0.65rem' }}>
                          <input
                            type="checkbox"
                            disabled={soloLectura}
                            checked={Boolean(fase.es_prerrequisito)}
                            onChange={(e) => actualizarFase(faseIdx, { es_prerrequisito: e.target.checked ? 1 : 0 })}
                          />
                          Marcar como prerrequisito para fases posteriores
                        </label>

                        {/* Ítems / Clústeres de esta fase */}
                        <div className="cot-subbox">
                          <div className="cot-hitos-header">
                            <strong style={{ fontSize: '0.85rem', color: '#0d2b45' }}>
                              Ítems / Predios / Clústeres de la Fase {fase.orden} ({itemsFase.length})
                            </strong>
                            {!soloLectura && (
                              <div className="fin-actions">
                                <button type="button" className="btn btn-light btn-sm" onClick={() => agregarItemEnFase(fase.orden)}>
                                  <Plus size={12} /> Ítem / Predio
                                </button>
                                {itemsFase.length > 0 && (
                                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => aplicarSumaPrediosAFase(fase.orden)}>
                                    Sumar ítems a honorarios
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                          {itemsFase.length > 0 && (
                            <div className="table-wrap">
                              <table>
                                <thead>
                                  <tr>
                                    <th>Tipo</th>
                                    <th>Descripción / Predio / Clúster</th>
                                    <th>Municipio</th>
                                    <th>Cant.</th>
                                    <th>Und.</th>
                                    <th>Valor Unit.</th>
                                    <th className="fin-num">Subtotal</th>
                                    {!soloLectura && <th></th>}
                                  </tr>
                                </thead>
                                <tbody>
                                  {itemsFase.map(({ p, idx }) => {
                                    const sub =
                                      p.subtotal_cop ?? Math.round((Number(p.cantidad ?? 1) || 1) * Number(p.valor_unitario_cop || 0));
                                    return (
                                      <tr key={idx}>
                                        <td>
                                          <select
                                            disabled={soloLectura}
                                            value={p.tipo_item || 'PREDIO'}
                                            onChange={(e) => actualizarPredio(idx, { tipo_item: e.target.value as TipoItemCotizacion })}
                                          >
                                            <option value="PREDIO">Predio</option>
                                            <option value="CLUSTER">Clúster</option>
                                            <option value="SERVICIO">Servicio</option>
                                          </select>
                                        </td>
                                        <td>
                                          <input
                                            disabled={soloLectura}
                                            value={p.identificador_predio}
                                            onChange={(e) => actualizarPredio(idx, { identificador_predio: e.target.value })}
                                          />
                                        </td>
                                        <td>
                                          <input
                                            disabled={soloLectura}
                                            value={p.municipio || ''}
                                            onChange={(e) => actualizarPredio(idx, { municipio: e.target.value })}
                                          />
                                        </td>
                                        <td>
                                          <input
                                            type="number"
                                            min={0.01}
                                            step="0.01"
                                            disabled={soloLectura}
                                            value={p.cantidad ?? 1}
                                            style={{ width: '72px' }}
                                            onChange={(e) => actualizarPredio(idx, { cantidad: Number(e.target.value) || 1 })}
                                          />
                                        </td>
                                        <td>
                                          <input
                                            disabled={soloLectura}
                                            value={p.unidad || 'Predio'}
                                            style={{ width: '82px' }}
                                            onChange={(e) => actualizarPredio(idx, { unidad: e.target.value })}
                                          />
                                        </td>
                                        <td>
                                          <input
                                            type="number"
                                            min={0}
                                            disabled={soloLectura}
                                            value={p.valor_unitario_cop}
                                            style={{ width: '112px' }}
                                            onChange={(e) =>
                                              actualizarPredio(idx, { valor_unitario_cop: Number(e.target.value) || 0 })
                                            }
                                          />
                                        </td>
                                        <td className="fin-num">
                                          <strong>{formatoCOP(sub)}</strong>
                                        </td>
                                        {!soloLectura && (
                                          <td>
                                            <button
                                              type="button"
                                              className="btn btn-danger btn-sm"
                                              onClick={() => setPredios((list) => list.filter((_, j) => j !== idx))}
                                            >
                                              <Trash2 size={12} />
                                            </button>
                                          </td>
                                        )}
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>

                        {/* Viáticos desglosados de esta fase */}
                        <div className="cot-subbox">
                          <div className="cot-hitos-header">
                            <strong style={{ fontSize: '0.85rem', color: '#0d2b45' }}>
                              Viáticos y Gastos de Campo de la Fase {fase.orden} ({viaticosFase.length})
                            </strong>
                            {!soloLectura && (
                              <button type="button" className="btn btn-light btn-sm" onClick={() => agregarViaticoEnFase(fase.orden)}>
                                <Plus size={12} /> Gasto de Viáticos
                              </button>
                            )}
                          </div>
                          {viaticosFase.length > 0 && (
                            <div className="table-wrap">
                              <table>
                                <thead>
                                  <tr>
                                    <th>Categoría</th>
                                    <th>Concepto</th>
                                    <th>Cant.</th>
                                    <th>Und.</th>
                                    <th>Valor Unit.</th>
                                    <th className="fin-num">Subtotal</th>
                                    {!soloLectura && <th></th>}
                                  </tr>
                                </thead>
                                <tbody>
                                  {viaticosFase.map(({ v, idx }) => (
                                    <tr key={idx}>
                                      <td>
                                        <select
                                          disabled={soloLectura}
                                          value={v.categoria}
                                          onChange={(e) => actualizarViatico(idx, { categoria: e.target.value as CategoriaViatico })}
                                        >
                                          <option value="TRANSPORTE">Transporte</option>
                                          <option value="PEAJES">Peajes</option>
                                          <option value="ALOJAMIENTO">Alojamiento</option>
                                          <option value="ALIMENTACION">Alimentación</option>
                                          <option value="OTRO">Otro</option>
                                        </select>
                                      </td>
                                      <td>
                                        <input
                                          disabled={soloLectura}
                                          value={v.descripcion}
                                          onChange={(e) => actualizarViatico(idx, { descripcion: e.target.value })}
                                        />
                                      </td>
                                      <td>
                                        <input
                                          type="number"
                                          min={0.01}
                                          step="0.01"
                                          disabled={soloLectura}
                                          value={v.cantidad}
                                          style={{ width: '72px' }}
                                          onChange={(e) => actualizarViatico(idx, { cantidad: Number(e.target.value) || 1 })}
                                        />
                                      </td>
                                      <td>
                                        <input
                                          disabled={soloLectura}
                                          value={v.unidad}
                                          style={{ width: '82px' }}
                                          onChange={(e) => actualizarViatico(idx, { unidad: e.target.value })}
                                        />
                                      </td>
                                      <td>
                                        <input
                                          type="number"
                                          min={0}
                                          disabled={soloLectura}
                                          value={v.valor_unitario_cop}
                                          style={{ width: '112px' }}
                                          onChange={(e) =>
                                            actualizarViatico(idx, { valor_unitario_cop: Number(e.target.value) || 0 })
                                          }
                                        />
                                      </td>
                                      <td className="fin-num">
                                        <strong>{formatoCOP(v.subtotal_cop)}</strong>
                                      </td>
                                      {!soloLectura && (
                                        <td>
                                          <button
                                            type="button"
                                            className="btn btn-danger btn-sm"
                                            onClick={() => setViaticos((list) => list.filter((_, j) => j !== idx))}
                                          >
                                            <Trash2 size={12} />
                                          </button>
                                        </td>
                                      )}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>

                        {/* Hitos de pago de la fase */}
                        <div className="cot-hitos-box">
                          <div className="cot-hitos-header">
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <strong style={{ fontSize: '0.85rem', color: '#0d2b45' }}>
                                Hitos de Pago — Fase {fase.orden}
                              </strong>
                              <span className={`fin-badge ${pctOk ? 'verde' : 'rojo'}`}>Suma: {sumaPct}%</span>
                            </div>
                            {!soloLectura && (
                              <div className="fin-actions">
                                <button type="button" className="btn btn-light btn-sm" onClick={() => aplicarEsquemaHitos(faseIdx, 'esquema')}>
                                  Esquema ({pctAnticipoHonorarios}% / {pctAnticipoViaticos}%)
                                </button>
                                <button type="button" className="btn btn-light btn-sm" onClick={() => aplicarEsquemaHitos(faseIdx, '100')}>
                                  100% Único
                                </button>
                                <button type="button" className="btn btn-light btn-sm" onClick={() => agregarHito(faseIdx)}>
                                  <Plus size={12} /> Hito
                                </button>
                              </div>
                            )}
                          </div>

                          {fase.hitos_pago.map((hito, hIdx) => (
                            <div key={hIdx} className="cot-hito-row">
                              <input
                                disabled={soloLectura}
                                placeholder="Descripción del pago"
                                value={hito.descripcion}
                                onChange={(e) => actualizarHito(faseIdx, hIdx, { descripcion: e.target.value })}
                              />
                              <input
                                type="number"
                                min={0}
                                max={100}
                                step="0.01"
                                disabled={soloLectura}
                                value={hito.porcentaje_fase}
                                onChange={(e) =>
                                  actualizarHito(faseIdx, hIdx, { porcentaje_fase: Number(e.target.value) || 0 })
                                }
                              />
                              <div style={{ textAlign: 'right', fontWeight: 700, fontSize: '0.88rem', color: '#0d2b45' }}>
                                {formatoCOP(hito.valor_cop)}
                              </div>
                              <input
                                disabled={soloLectura}
                                placeholder="Condición de pago"
                                value={hito.condicion_pago || ''}
                                onChange={(e) => actualizarHito(faseIdx, hIdx, { condicion_pago: e.target.value })}
                              />
                              {!soloLectura && fase.hitos_pago.length > 1 && (
                                <button type="button" className="btn btn-danger btn-sm" onClick={() => eliminarHito(faseIdx, hIdx)}>
                                  <Trash2 size={12} />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* ACORDEÓN OPCIONAL: ÍTEMS O VIÁTICOS GENERALES SIN FASE */}
        {(prediosGenerales.length > 0 || viaticosGenerales.length > 0) && (
          <section className="cot-accordion">
            <button type="button" className="cot-accordion-header" onClick={() => toggleSec('generales')}>
              <div className="cot-accordion-title">
                {secAbiertas.generales ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                <strong>Ítems / Viáticos Generales (Sin fase específica)</strong>
                <span className="cot-accordion-summary">
                  {prediosGenerales.length} ítem(s) • {viaticosGenerales.length} gasto(s)
                </span>
              </div>
            </button>
            {secAbiertas.generales && (
              <div className="cot-accordion-body">
                {prediosGenerales.length > 0 && (
                  <div className="table-wrap" style={{ marginBottom: '0.75rem' }}>
                    <table>
                      <thead>
                        <tr>
                          <th>Ítem</th>
                          <th>Cant.</th>
                          <th>Valor Unit.</th>
                          <th className="fin-num">Subtotal</th>
                          {!soloLectura && <th></th>}
                        </tr>
                      </thead>
                      <tbody>
                        {prediosGenerales.map(({ p, idx }) => (
                          <tr key={idx}>
                            <td>
                              <input
                                disabled={soloLectura}
                                value={p.identificador_predio}
                                onChange={(e) => actualizarPredio(idx, { identificador_predio: e.target.value })}
                              />
                            </td>
                            <td>
                              <input
                                type="number"
                                disabled={soloLectura}
                                value={p.cantidad ?? 1}
                                style={{ width: '80px' }}
                                onChange={(e) => actualizarPredio(idx, { cantidad: Number(e.target.value) || 1 })}
                              />
                            </td>
                            <td>
                              <input
                                type="number"
                                disabled={soloLectura}
                                value={p.valor_unitario_cop}
                                style={{ width: '120px' }}
                                onChange={(e) => actualizarPredio(idx, { valor_unitario_cop: Number(e.target.value) || 0 })}
                              />
                            </td>
                            <td className="fin-num">{formatoCOP(p.subtotal_cop || p.valor_unitario_cop)}</td>
                            {!soloLectura && (
                              <td>
                                <button
                                  type="button"
                                  className="btn btn-danger btn-sm"
                                  onClick={() => setPredios((list) => list.filter((_, j) => j !== idx))}
                                >
                                  <Trash2 size={12} />
                                </button>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {viaticosGenerales.length > 0 && (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Categoría</th>
                          <th>Descripción</th>
                          <th>Subtotal</th>
                          {!soloLectura && <th></th>}
                        </tr>
                      </thead>
                      <tbody>
                        {viaticosGenerales.map(({ v, idx }) => (
                          <tr key={idx}>
                            <td>{v.categoria}</td>
                            <td>
                              <input
                                disabled={soloLectura}
                                value={v.descripcion}
                                onChange={(e) => actualizarViatico(idx, { descripcion: e.target.value })}
                              />
                            </td>
                            <td>{formatoCOP(v.subtotal_cop)}</td>
                            {!soloLectura && (
                              <td>
                                <button
                                  type="button"
                                  className="btn btn-danger btn-sm"
                                  onClick={() => setViaticos((list) => list.filter((_, j) => j !== idx))}
                                >
                                  <Trash2 size={12} />
                                </button>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* ACORDEÓN 4: ESQUEMA DE PAGO, DESCUENTO Y EXCLUSIONES */}
        <section className="cot-accordion">
          <button type="button" className="cot-accordion-header" onClick={() => toggleSec('pago')}>
            <div className="cot-accordion-title">
              {secAbiertas.pago ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
              <strong>4. Esquema de Pago, Descuentos y Exclusiones</strong>
              <span className="cot-accordion-summary">
                Anticipo {pctAnticipoHonorarios}% hon. + {pctAnticipoViaticos}% viat. ({formatoCOP(totales.totalAnticipoCop)}) • Saldo {formatoCOP(totales.saldoContraEntregaCop)}
              </span>
            </div>
          </button>

          {secAbiertas.pago && (
            <div className="cot-accordion-body">
              <div className="form-grid">
                <div className="form-group">
                  <label>Anticipo Honorarios (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    disabled={soloLectura}
                    value={pctAnticipoHonorarios}
                    onChange={(e) => setPctAnticipoHonorarios(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label>Anticipo Viáticos (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    disabled={soloLectura}
                    value={pctAnticipoViaticos}
                    onChange={(e) => setPctAnticipoViaticos(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label>Descuento por volumen (solo honorarios)</label>
                  <select
                    disabled={soloLectura}
                    value={modoDescuento}
                    onChange={(e) => setModoDescuento(e.target.value as 'pct' | 'cop')}
                  >
                    <option value="pct">Porcentaje (%)</option>
                    <option value="cop">Valor fijo (COP)</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>{modoDescuento === 'pct' ? 'Descuento (%)' : 'Descuento (COP)'}</label>
                  <input
                    type="number"
                    min={0}
                    step={modoDescuento === 'pct' ? '0.1' : '1000'}
                    disabled={soloLectura}
                    value={descuentoValor}
                    onChange={(e) => setDescuentoValor(e.target.value)}
                  />
                </div>
              </div>

              {!soloLectura && (
                <div style={{ marginBottom: '0.75rem' }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={aplicarEsquemaATodasLasFases}>
                    Aplicar {pctAnticipoHonorarios}% honorarios + {pctAnticipoViaticos}% viáticos a todas las fases
                  </button>
                </div>
              )}

              <div className="form-group">
                <label>Notas de Forma de Pago</label>
                <input disabled={soloLectura} value={notasFormaPago} onChange={(e) => setNotasFormaPago(e.target.value)} />
              </div>

              <div className="form-group">
                <label>Exclusiones Técnicas y Condiciones (contextualizadas al servicio)</label>
                <textarea rows={3} disabled={soloLectura} value={exclusiones} onChange={(e) => setExclusiones(e.target.value)} />
              </div>
            </div>
          )}
        </section>

        {/* TARJETA FIJA: RESUMEN ECONÓMICO Y ACCIONES */}
        <div className="card">
          <div className="liq-grid">
            <div>
              <h3 style={{ marginBottom: '0.65rem' }}>Resumen Económico Consolidado</h3>
              <div className="cot-resumen-box">
                <div className="cot-resumen-row">
                  <span>Subtotal Honorarios Técnicos</span>
                  <strong>{formatoCOP(totales.subtotalHonorarios)}</strong>
                </div>
                {totales.descuentoCop > 0 && (
                  <div className="cot-resumen-row">
                    <span>(−) Descuento por volumen ({totales.descuentoPct}%)</span>
                    <span style={{ color: '#b91c1c' }}>−{formatoCOP(totales.descuentoCop)}</span>
                  </div>
                )}
                {tipoEmisor === 'INGEOPREDIAL_SAS' && aplicaIva ? (
                  <div className="cot-resumen-row">
                    <span>(+) IVA ({totales.pctIva}% sobre {formatoCOP(totales.baseGravable)})</span>
                    <span>{formatoCOP(totales.valorIva)}</span>
                  </div>
                ) : (
                  <div className="cot-resumen-row">
                    <span>IVA</span>
                    <span className="fin-muted">
                      {tipoEmisor === 'PERSONA_NATURAL' ? 'No responsable (0 %)' : 'No aplica (0 %)'}
                    </span>
                  </div>
                )}
                <div className="cot-resumen-row">
                  <span>(+) Viáticos y Gastos Reembolsables</span>
                  <strong>{formatoCOP(totales.subtotalViaticos)}</strong>
                </div>
                <div className="cot-resumen-row total">
                  <span>GRAN TOTAL PROPUESTA</span>
                  <strong>{formatoCOP(totales.totalFinal)}</strong>
                </div>
              </div>
            </div>

            <div>
              <h3 style={{ marginBottom: '0.65rem' }}>Esquema de Desembolso</h3>
              <div className="cot-resumen-box">
                <div className="cot-resumen-row">
                  <span>
                    Anticipo al iniciar ({totales.pctHon}% hon. + {totales.pctViat}% viat.)
                  </span>
                  <strong style={{ color: '#2d8a39' }}>{formatoCOP(totales.totalAnticipoCop)}</strong>
                </div>
                <div className="cot-resumen-row">
                  <span>Saldo contra entrega a satisfacción</span>
                  <strong>{formatoCOP(totales.saldoContraEntregaCop)}</strong>
                </div>
              </div>

              <div className="cot-actions-bar">
                {!soloLectura && (
                  <button type="submit" className="btn btn-primary" disabled={guardando}>
                    <Save size={16} /> {guardando ? 'Guardando…' : cot ? 'Guardar Cambios' : 'Guardar Cotización (v1)'}
                  </button>
                )}
                <button type="button" className="btn btn-light" onClick={abrirVistaPrevia}>
                  <Printer size={16} /> Vista Previa
                </button>
                <button type="button" className="btn btn-secondary" onClick={exportarPdfVisual}>
                  <Download size={16} /> Exportar / Descargar PDF
                </button>
                {cot && (
                  <>
                    <button type="button" className="btn btn-secondary" onClick={generarBorradorDoc} disabled={generandoDoc}>
                      <FileText size={16} /> {generandoDoc ? 'Generando…' : 'Generar Word / Respaldo Drive'}
                    </button>
                    <button type="button" className="btn btn-light" onClick={clonarSinRecalcular} disabled={clonando}>
                      <Copy size={16} /> {clonando ? 'Clonando…' : `Clonar (v${cot.version + 1})`}
                    </button>
                    {esSocio && !soloLectura && (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => detalleInicial && onAbrirSubirDefinitivo(detalleInicial)}
                      >
                        <Upload size={16} /> Subir Definitivo
                      </button>
                    )}
                    {esSocio && fasesPendientes.length > 0 && estadoActual !== 'REEMPLAZADA' && estadoActual !== 'ANULADA' && (
                      <button type="button" className="btn btn-secondary" onClick={abrirModalAprobacion}>
                        <CheckCircle2 size={16} /> Aprobar Fases ({fasesPendientes.length})
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>

          {docGenerado && (
            <div className="fin-alert-ok" style={{ marginTop: '1rem', marginBottom: 0 }}>
              <div style={{ marginBottom: '0.5rem' }}>
                <strong>Documentos generados en texto negro:</strong>
              </div>
              <div className="fin-actions">
                <a
                  href={`data:application/vnd.openxmlformats-officedocument.wordprocessingml.document;base64,${docGenerado.archivo_base64}`}
                  download={docGenerado.archivo_generado}
                  className="btn btn-primary btn-sm"
                  style={{ textDecoration: 'none' }}
                >
                  <Download size={14} /> {docGenerado.archivo_generado}
                </a>
                <button
                  type="button"
                  onClick={exportarPdfVisual}
                  className="btn btn-secondary btn-sm"
                >
                  <Download size={14} /> {docGenerado.pdf_generado}
                </button>
                {docGenerado.drive_docx_url && (
                  <a
                    href={docGenerado.drive_docx_url}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-light btn-sm"
                    style={{ textDecoration: 'none' }}
                  >
                    <ExternalLink size={14} /> Word en Drive
                  </a>
                )}
                {docGenerado.drive_pdf_url && (
                  <a
                    href={docGenerado.drive_pdf_url}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-light btn-sm"
                    style={{ textDecoration: 'none' }}
                  >
                    <ExternalLink size={14} /> PDF en Drive
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      </form>

      {/* ACORDEÓN 5: DOCUMENTOS DEFINITIVOS Y SOPORTES */}
      {cot?.id && (
        <section className="cot-accordion">
          <button type="button" className="cot-accordion-header" onClick={() => toggleSec('documentos')}>
            <div className="cot-accordion-title">
              {secAbiertas.documentos ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
              <strong>5. Documentos Definitivos, Anexos Técnicos y Soportes de Aprobación</strong>
              <span className="cot-accordion-summary">{documentos.length} archivo(s) adjunto(s)</span>
            </div>
            <span className="fin-badge azul">{documentos.length}</span>
          </button>
          {secAbiertas.documentos && (
            <div className="cot-accordion-body">
              <CotizacionDocumentosPanel
                apiUrl={apiUrl}
                token={token}
                cotizacionId={cot.id}
                consecutivo={cot.consecutivo}
                estadoCotizacion={estadoActual}
                fases={fasesConViaticos}
                documentos={documentos}
                onActualizado={(act, msg) => {
                  setDocumentos(act.documentos || []);
                  setMensaje(msg);
                  onRefreshDashboard();
                }}
                onSesionExpirada={onSesionExpirada}
              />
            </div>
          )}
        </section>
      )}

      {/* MODAL DE APROBACIÓN POR FASES */}
      {modalAprobarAbierto && cot && (
        <div className="fin-modal-backdrop" onClick={() => !aprobandoFases && setModalAprobarAbierto(false)}>
          <div className="fin-modal" style={{ maxWidth: '680px' }} onClick={(e) => e.stopPropagation()}>
            <div className="fin-modal-header">
              <h3>
                <CheckCircle2 size={18} style={{ verticalAlign: 'middle', marginRight: '0.4rem' }} />
                Aprobar Fases y Crear Expediente(s) — {cot.consecutivo}
              </h3>
              <button
                type="button"
                className="fin-modal-close"
                disabled={aprobandoFases}
                onClick={() => setModalAprobarAbierto(false)}
                aria-label="Cerrar"
              >
                <X size={20} />
              </button>
            </div>

            <div className="fin-modal-body">
              <p className="fin-muted" style={{ marginBottom: '0.75rem' }}>
                Seleccione las fases autorizadas por el cliente. Cada fase aprobada quedará en estado{' '}
                <strong>COTIZADO</strong> lista para emitir su contrato en <code>/api/contratos/aprobar</code>.
              </p>

              <div className="cot-approve-list">
                {fasesPendientes.map((f) => {
                  const checked = fasesSeleccionadas.includes(f.id!);
                  return (
                    <label key={f.id} className={`cot-approve-item ${checked ? 'checked' : ''}`}>
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={aprobandoFases}
                        onChange={(e) => {
                          setFasesSeleccionadas((prev) =>
                            e.target.checked ? [...prev, f.id!] : prev.filter((id) => id !== f.id)
                          );
                        }}
                      />
                      <div style={{ flex: 1 }}>
                        <strong>
                          Fase {f.orden}: {f.nombre}
                        </strong>
                        <div className="fin-muted">
                          Honorarios: {formatoCOP(f.subtotal_honorarios_cop)} | Viáticos:{' '}
                          {formatoCOP(f.subtotal_viaticos_cop)}
                        </div>
                      </div>
                      <strong>{formatoCOP(f.total_fase_cop)}</strong>
                    </label>
                  );
                })}
              </div>

              <div className="form-group" style={{ marginTop: '1rem' }}>
                <label>Modalidad de Expediente en PMO / Contratos</label>
                <div className="cot-emisor-grid" style={{ marginBottom: 0 }}>
                  <button
                    type="button"
                    disabled={aprobandoFases}
                    className={`cot-emisor-opt ${modoProyecto === 'INDEPENDIENTE_POR_FASE' ? 'active' : ''}`}
                    onClick={() => setModoProyecto('INDEPENDIENTE_POR_FASE')}
                  >
                    <strong>Independiente por Fase (Por defecto)</strong>
                    <span>
                      Crea {cot.consecutivo}-F1, -F2… con contrato, anticipo, CxP y liquidación propios.
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={aprobandoFases}
                    className={`cot-emisor-opt ${modoProyecto === 'UNIFICADO' ? 'active' : ''}`}
                    onClick={() => setModoProyecto('UNIFICADO')}
                  >
                    <strong>Unificado en 1 solo Proyecto</strong>
                    <span>Agrupa las fases seleccionadas bajo un único consecutivo de proyecto.</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="fin-modal-footer">
              <button
                type="button"
                className="btn btn-light"
                disabled={aprobandoFases}
                onClick={() => setModalAprobarAbierto(false)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={aprobandoFases || fasesSeleccionadas.length === 0}
                onClick={confirmarAprobacionFases}
              >
                <CheckCircle2 size={16} />
                {aprobandoFases
                  ? 'Creando expediente(s)…'
                  : `Aprobar ${fasesSeleccionadas.length} Fase(s) Seleccionada(s)`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VISTA PREVIA IMPRIMIBLE / PDF */}
      {mostrarVistaImprimible && (
        <CotizacionVistaImprimible
          consecutivo={cot?.consecutivo || 'BORRADOR'}
          version={cot?.version || 1}
          tipoEmisor={tipoEmisor}
          emisorNombre={emisorNombre}
          emisorDocumento={emisorDocumento}
          emisorRegimenTributario={emisorRegimen}
          emisorNotaTributaria={emisorNotaTributaria}
          emisorDatosBancarios={emisorDatosBancarios}
          emisorCargoFirma={emisorCargoFirma}
          emisorTelefono={emisorTelefono}
          emisorCorreo={emisorCorreo}
          aplicaIva={aplicaIva}
          porcentajeIva={Number(porcentajeIva) || 0}
          pctAnticipoHonorarios={totales.pctHon}
          pctAnticipoViaticos={totales.pctViat}
          notasFormaPago={notasFormaPago}
          clienteNombre={clienteNombre}
          clienteDocumento={clienteDocumento}
          clienteTelefono={clienteTelefono}
          clienteCorreo={clienteCorreo}
          tituloProyecto={tituloProyecto}
          municipioPrincipal={municipioPrincipal}
          plazoDias={Number(plazoDias) || 15}
          validezDias={Number(validezDias) || 30}
          objeto={objeto}
          alcanceGeneral={alcanceGeneral}
          exclusiones={exclusiones}
          fases={fasesConViaticos}
          predios={predios}
          viaticos={viaticos}
          totales={totales}
          gestorNombre={usuario.nombre_completo}
          gestorCorreo={usuario.correo}
          autoPrint={autoImprimirPdf}
          onCerrar={() => {
            setMostrarVistaImprimible(false);
            setAutoImprimirPdf(false);
          }}
        />
      )}
    </div>
  );
}

export default CotizacionEditor;
