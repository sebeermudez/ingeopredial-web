import type {
  CotizacionDetalle,
  CotizacionFase,
  CotizacionPredio,
  CotizacionResumen,
} from '../../types/cotizaciones';
import { apiFetch, formatoCOP } from '../finanzas/api';

export const TELEFONO_CORPORATIVO_SAS = '313 697 0577';
export const SITIO_WEB_SAS = 'ingeopredial.com';
export const CORREO_CORPORATIVO_SAS = 'contacto@ingeopredial.com';
export const NOMBRE_SAS_DEFAULT = 'INGEOPREDIAL S.A.S.';
export const NOMBRE_PN_DEFAULT = 'Sebastián Bermúdez Téllez';
export const TITULO_PN_DEFAULT = 'Ingeniero Catastral y Geodesta - Especialista en Avalúos';
export const REGIMEN_PN_DEFAULT = 'Persona Natural No Responsable de IVA';
export const REGIMEN_SAS_DEFAULT = 'Persona Jurídica — Régimen Ordinario';

export function limpiarSignoPesos(texto: string | null | undefined): string {
  return String(texto || '').replace(/\$\s*\$+/g, '$');
}

export function esReferenciaCorporativa(texto: string | null | undefined): boolean {
  return /ingeopredial/i.test(String(texto || ''));
}

export function normalizarSoloDigitos(texto: string | null | undefined): string {
  return String(texto || '').replace(/\D/g, '');
}

export function sanitizarParaNombreArchivo(texto: string): string {
  return (texto || 'DOCUMENTO').replace(/[^a-zA-Z0-9._-]+/g, '_');
}

export function escaparCssString(texto: string): string {
  return String(texto || '')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r?\n/g, ' ');
}

export function formatearAreaRef(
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

const UNIDADES = [
  '',
  'UN',
  'DOS',
  'TRES',
  'CUATRO',
  'CINCO',
  'SEIS',
  'SIETE',
  'OCHO',
  'NUEVE',
  'DIEZ',
  'ONCE',
  'DOCE',
  'TRECE',
  'CATORCE',
  'QUINCE',
  'DIECISÉIS',
  'DIECISIETE',
  'DIECIOCHO',
  'DIECINUEVE',
];

const VEINTI = [
  'VEINTE',
  'VEINTIÚN',
  'VEINTIDÓS',
  'VEINTITRÉS',
  'VEINTICUATRO',
  'VEINTICINCO',
  'VEINTISÉIS',
  'VEINTISIETE',
  'VEINTIOCHO',
  'VEINTINUEVE',
];

const DECENAS = [
  '',
  '',
  'VEINTE',
  'TREINTA',
  'CUARENTA',
  'CINCUENTA',
  'SESENTA',
  'SETENTA',
  'OCHENTA',
  'NOVENTA',
];

const CENTENAS = [
  '',
  'CIENTO',
  'DOSCIENTOS',
  'TRESCIENTOS',
  'CUATROCIENTOS',
  'QUINIENTOS',
  'SEISCIENTOS',
  'SETECIENTOS',
  'OCHOCIENTOS',
  'NOVECIENTOS',
];

function convertirGrupo(n: number): string {
  if (n === 0) return '';
  if (n === 100) return 'CIEN';
  const c = Math.floor(n / 100);
  const r = n % 100;
  let salida = c > 0 ? CENTENAS[c] : '';
  if (r > 0) {
    if (salida) salida += ' ';
    if (r < 20) {
      salida += UNIDADES[r];
    } else if (r < 30) {
      salida += VEINTI[r - 20];
    } else {
      const d = Math.floor(r / 10);
      const u = r % 10;
      salida += u > 0 ? `${DECENAS[d]} Y ${UNIDADES[u]}` : DECENAS[d];
    }
  }
  return salida;
}

/** Convierte un monto entero en COP a texto legal en mayúsculas en español. */
export function numeroALetrasCOP(valor: number): string {
  const n = Math.max(0, Math.round(Number(valor) || 0));
  if (n === 0) return 'CERO PESOS M/CTE';

  const milesMillones = Math.floor(n / 1_000_000_000);
  const restoMilesMillones = n % 1_000_000_000;
  const millones = Math.floor(restoMilesMillones / 1_000_000);
  const restoMillones = restoMilesMillones % 1_000_000;
  const miles = Math.floor(restoMillones / 1_000);
  const unidades = restoMillones % 1_000;

  const partes: string[] = [];

  if (milesMillones > 0) {
    partes.push(milesMillones === 1 ? 'MIL' : `${convertirGrupo(milesMillones)} MIL`);
  }
  if (millones > 0) {
    if (milesMillones > 0) {
      partes.push(`${convertirGrupo(millones)} MILLONES`);
    } else {
      partes.push(millones === 1 ? 'UN MILLÓN' : `${convertirGrupo(millones)} MILLONES`);
    }
  } else if (milesMillones > 0) {
    partes.push('MILLONES');
  }

  if (miles > 0) {
    partes.push(miles === 1 ? 'MIL' : `${convertirGrupo(miles)} MIL`);
  }
  if (unidades > 0) {
    partes.push(convertirGrupo(unidades));
  }

  const esExactoMillon = (millones > 0 || milesMillones > 0) && miles === 0 && unidades === 0;
  const texto = partes.join(' ').trim();
  return `${texto} ${esExactoMillon ? 'DE PESOS' : n === 1 ? 'PESO' : 'PESOS'} M/CTE`;
}

export interface DatosBancariosParseados {
  banco: string;
  tipoCuenta: string;
  numeroCuenta: string;
}

export function parsearDatosBancarios(texto?: string | null): DatosBancariosParseados {
  const limpio = String(texto || '').trim();
  if (!limpio) {
    return { banco: '', tipoCuenta: '', numeroCuenta: '' };
  }

  const bancoMatch = limpio.match(
    /(Bancolombia|Davivienda|Banco de Bogot[áa]|BBVA|Banco de Occidente|Banco Popular|AV Villas|Banco Caja Social|Banco Agrario|Ita[úu]|Scotiabank|Colpatria|Nequi|Daviplata|Lulo Bank|Nu)/i
  );
  const tipoMatch = limpio.match(/(Cuenta\s+(?:de\s+)?Ahorros|Cuenta\s+Corriente|Ahorros|Corriente)/i);
  const numMatch = limpio.match(/(?:No\.?|N[úu]mero|#|:)?\s*(\d[\d\s-]{5,22}\d)/i);

  let tipoCuenta = '';
  if (tipoMatch) {
    tipoCuenta = /corriente/i.test(tipoMatch[1]) ? 'Cuenta Corriente' : 'Cuenta de Ahorros';
  }

  return {
    banco: bancoMatch ? bancoMatch[1] : limpio.slice(0, 60),
    tipoCuenta,
    numeroCuenta: numMatch ? numMatch[1].trim() : '',
  };
}

export async function buscarCotizacionRelacionada(
  apiUrl: string,
  token: string,
  consecutivoCotizacion?: string | null
): Promise<CotizacionDetalle | null> {
  const term = String(consecutivoCotizacion || '').trim();
  if (!term) return null;

  try {
    const lista = await apiFetch<{ cotizaciones: CotizacionResumen[] }>(
      apiUrl,
      token,
      `/api/cotizaciones?q=${encodeURIComponent(term)}`
    );
    const filas = lista.cotizaciones || [];
    if (filas.length === 0) return null;

    const exacta =
      filas.find((c) => c.consecutivo.toUpperCase() === term.toUpperCase()) ||
      filas.find((c) => term.toUpperCase().startsWith(c.consecutivo.toUpperCase())) ||
      filas[0];

    if (!exacta?.id) return null;
    return await apiFetch<CotizacionDetalle>(apiUrl, token, `/api/cotizaciones/${exacta.id}`);
  } catch {
    return null;
  }
}

export interface ClausulaContrato {
  numero: string;
  titulo: string;
  parrafos: string[];
  esClausulaValor?: boolean;
}

export function construirClausulasContrato(params: {
  esPN: boolean;
  contratistaNombre: string;
  contratanteNombre: string;
  consecutivoCotizacion: string;
  tituloProyecto: string;
  municipioPrincipal: string;
  objeto: string;
  alcanceGeneral: string;
  exclusiones: string;
  valorTotal: number;
  plazoDias: number;
  esAvaluo: boolean;
  fases: CotizacionFase[];
  predios: CotizacionPredio[];
  datosBancarios?: string;
}): ClausulaContrato[] {
  const {
    esPN,
    contratistaNombre,
    contratanteNombre,
    consecutivoCotizacion,
    tituloProyecto,
    municipioPrincipal,
    objeto,
    alcanceGeneral,
    exclusiones,
    valorTotal,
    plazoDias,
    esAvaluo,
    fases,
    predios,
    datosBancarios,
  } = params;

  const objetoTexto = objeto.trim()
    ? limpiarSignoPesos(objeto.trim())
    : `Ejecutar los servicios técnicos especializados correspondientes a "${tituloProyecto || 'Consultoría Técnica Predial'}" en ${municipioPrincipal || 'Bogotá D.C.'}, conforme a la propuesta técnico-económica No. ${consecutivoCotizacion}.`;

  const entregablesLista: string[] = [];
  if (alcanceGeneral.trim()) {
    for (const l of limpiarSignoPesos(alcanceGeneral).split(/\r?\n/)) {
      const t = l.trim();
      if (t) entregablesLista.push(t);
    }
  }
  for (const f of fases) {
    if (f.entregables?.trim()) {
      const prefijo = fases.length > 1 ? `Fase ${f.orden} (${f.nombre}): ` : '';
      entregablesLista.push(`${prefijo}${limpiarSignoPesos(f.entregables.trim())}`);
    }
  }
  if (entregablesLista.length === 0) {
    entregablesLista.push(
      'Informe técnico definitivo en formato digital PDF, memorias de cálculo, anexos fotográficos y soportes cartográficos o tabulares correspondientes al alcance contratado.'
    );
  }
  if (esAvaluo) {
    entregablesLista.push(
      'Certificación Valuatoria (RAA): El informe de avalúo comercial se entrega firmado por perito avaluador con registro vigente en el Registro Abierto de Avaluadores (RAA), conforme a la Resolución IGAC 941 de 2026 y el Decreto 1420 de 1998.'
    );
  }

  const tienePredios = predios.length > 0;
  const parrafoPlazo =
    plazoDias > 0
      ? `El plazo estimado para la ejecución del presente contrato es de ${plazoDias} días hábiles, contados a partir del cumplimiento de dos condiciones concurrentes: (i) la firma del presente documento por ambas partes y (ii) el pago efectivo del anticipo pactado junto con la entrega de la información base por parte de EL CONTRATANTE.`
      : 'El plazo de ejecución se contará a partir del pago del anticipo y la entrega completa de la documentación base por parte de EL CONTRATANTE.';

  const exclusionesTexto = exclusiones.trim()
    ? limpiarSignoPesos(exclusiones.trim())
    : 'No incluye impuestos, estampillas, tasas oficiales, certificaciones con costo, expensas de curaduría, derechos notariales o de registro ni obras civiles o actividades adicionales no contempladas en la propuesta aprobada.';

  const refEmisorPago = esPN
    ? `El valor pactado no incluye IVA por tratarse de una persona natural no responsable del impuesto sobre las ventas (Art. 437 Par. 3 E.T.), y se soportará mediante cuenta de cobro, RUT actualizado y planilla PILA vigente.${datosBancarios?.trim() ? ` Datos bancarios para transferencia: ${limpiarSignoPesos(datosBancarios.trim())}.` : ''}`
    : `Los pagos se efectuarán previa emisión de la factura electrónica o documento equivalente por parte de EL CONTRATISTA.${datosBancarios?.trim() ? ` Datos bancarios para transferencia: ${limpiarSignoPesos(datosBancarios.trim())}.` : ''}`;

  return [
    {
      numero: 'CLÁUSULA PRIMERA',
      titulo: 'OBJETO',
      parrafos: [
        `EL CONTRATISTA se obliga para con EL CONTRATANTE, de manera independiente y con plena autonomía técnica, administrativa y financiera, a prestar los siguientes servicios profesionales: ${objetoTexto}`,
        tienePredios
          ? `La relación detallada de los ${predios.length} predio(s), cúmulo(s) o unidad(es) objeto del contrato se encuentra incorporada en el Anexo 1, el cual hace parte integral del presente documento.`
          : 'Las actividades técnicas, fases y productos específicos se ejecutan de acuerdo con la propuesta económica aprobada que hace parte integral de este contrato.',
      ],
    },
    {
      numero: 'CLÁUSULA SEGUNDA',
      titulo: 'ALCANCE TÉCNICO, OBLIGACIONES DE EL CONTRATISTA Y ENTREGABLES',
      parrafos: [
        'En desarrollo del objeto contractual, EL CONTRATISTA ejecutará las actividades y entregará los siguientes productos:',
        ...entregablesLista,
        'EL CONTRATISTA empleará la debida diligencia profesional, aplicando las normas técnicas y legales colombianas vigentes (MAGNA-SIRGAS Origen Nacional EPSG:9377 cuando aplique cartografía o topografía).',
      ],
    },
    {
      numero: 'CLÁUSULA TERCERA',
      titulo: 'VALOR DEL CONTRATO Y FORMA DE PAGO',
      parrafos: [
        `El valor total del presente contrato asciende a la suma de ${formatoCOP(valorTotal)} (${numeroALetrasCOP(valorTotal)}), el cual será cancelado por EL CONTRATANTE de acuerdo con el esquema de hitos descrito en la siguiente tabla:`,
        refEmisorPago,
      ],
      esClausulaValor: true,
    },
    {
      numero: 'CLÁUSULA CUARTA',
      titulo: 'PLAZO DE EJECUCIÓN Y SUSPENSIÓN POR CAUSAS EXTERNAS',
      parrafos: [
        parrafoPlazo,
        'Los tiempos de estudio, reparto, expedición de certificados o respuesta ante entidades públicas (gestores catastrales, curadurías urbanas, notarías, ORIP, ANT u otras autoridades) son ajenos a EL CONTRATISTA y suspenden automáticamente el cómputo del plazo contractual sin generar incumplimiento ni penalidad.',
      ],
    },
    {
      numero: 'CLÁUSULA QUINTA',
      titulo: 'OBLIGACIONES DE EL CONTRATANTE',
      parrafos: [
        'EL CONTRATANTE se obliga a: (a) suministrar de manera oportuna y veraz la documentación predial, técnica y jurídica requerida; (b) garantizar el acceso seguro y autorizado a los inmuebles objeto de inspección o levantamiento; (c) efectuar los pagos en las fechas y condiciones pactadas en la Cláusula Tercera; y (d) formular observaciones técnicas, si las hubiere, dentro de los cinco (5) días hábiles siguientes a la entrega de cada producto.',
        'Vencido el término de cinco (5) días hábiles sin observaciones escritas, el entregable se entenderá recibido a satisfacción.',
      ],
    },
    {
      numero: 'CLÁUSULA SEXTA',
      titulo: 'EXCLUSIONES Y ALCANCE DE LA GESTIÓN',
      parrafos: [
        exclusionesTexto,
        'Las actuaciones o trámites administrativos ante entidades públicas corresponden a una obligación de medio y no de resultado; por tanto, EL CONTRATISTA no garantiza decisiones discrecionales de terceros ni de autoridades administrativas.',
      ],
    },
    {
      numero: 'CLÁUSULA SÉPTIMA',
      titulo: 'NATURALEZA INDEPENDIENTE Y AUSENCIA DE VÍNCULO LABORAL',
      parrafos: [
        `El presente contrato es de naturaleza estrictamente civil/comercial. En consecuencia, no genera relación laboral, subordinación jurídica ni prestaciones sociales entre ${contratanteNombre || 'EL CONTRATANTE'} y ${contratistaNombre}. EL CONTRATISTA asume integralmente sus aportes al sistema de seguridad social y obligaciones tributarias conforme a la ley.`,
      ],
    },
    {
      numero: 'CLÁUSULA OCTAVA',
      titulo: 'CONFIDENCIALIDAD Y TRATAMIENTO DE DATOS PERSONALES',
      parrafos: [
        'Las partes se obligan a mantener estricta reserva sobre la información técnica, financiera, jurídica y comercial compartida durante la ejecución del contrato, así como a dar cumplimiento a la Ley 1581 de 2012 sobre protección de datos personales.',
      ],
    },
    {
      numero: 'CLÁUSULA NOVENA',
      titulo: 'PROPIEDAD INTELECTUAL Y ENTREGABLES',
      parrafos: [
        'Los informes, planos, memorias y productos finales elaborados específicamente para este encargo serán de uso exclusivo de EL CONTRATANTE una vez se haya pagado el ciento por ciento (100%) del valor contratado. Las plantillas, metodologías propias y herramientas de software preexistentes seguirán siendo de titularidad de EL CONTRATISTA.',
      ],
    },
    {
      numero: 'CLÁUSULA DÉCIMA',
      titulo: 'SOLUCIÓN DE CONTROVERSIAS, DOMICILIO Y PERFECCIONAMIENTO',
      parrafos: [
        'Cualquier diferencia derivada de la interpretación o ejecución del presente contrato se buscará resolver inicialmente mediante arreglo directo dentro de los quince (15) días hábiles siguientes a la notificación escrita. De no lograrse acuerdo, las partes acudirán a conciliación en derecho y posteriormente a la jurisdicción competente.',
        `Para todos los efectos legales, el domicilio contractual se fija en la ciudad de Bogotá D.C., Colombia. En constancia de aceptación, las partes suscriben el presente documento.`,
      ],
    },
  ];
}
