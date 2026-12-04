import type {
  CapaComponentOption,
  CapaCorrectiveActionType,
  CapaQualityGateResult,
  CapaRootCauseCategory,
  CapaStructuredClosureInput,
  CapaTechnicalDraftRequest,
  CapaTechnicalDraftResponse,
} from '../contracts/sharedDomain';

/**
 * ============================================================================
 * 🛡️ CAPA QUALITY GATEKEEPER & TECHNICAL DRAFTING SERVICE (ZERO "BASURA EN BD")
 * ============================================================================
 * 1. Taxonomía obligatoria de 4 campos estructurados para cierre CAPA:
 *    - causa_raiz_categoria
 *    - componente_afectado (contextualizado al tipo de activo ESD)
 *    - accion_correctiva_tipo
 *    - lectura_verificacion_post (M × 10^n dentro de norma ANSI/ESD S20.20)
 * 2. AI Quality Gatekeeper determinista/semántico contra descripciones vagas.
 * 3. Redacción técnica auditable en 1 clic a partir de los 4 campos + SOP.
 */

export interface CapaTaxonomyItem<T extends string> {
  value: T;
  label: string;
  description: string;
}

export const CAPA_ROOT_CAUSE_CATALOG: ReadonlyArray<CapaTaxonomyItem<CapaRootCauseCategory>> = [
  {
    value: 'DESGASTE_NATURAL',
    label: 'Desgaste Natural / Fin de Vida Útil',
    description: 'Degradación esperada por ciclos de uso, fricción o fatiga del material disipativo.',
  },
  {
    value: 'CONEXION_TIERRA',
    label: 'Conexión a Tierra Deficiente (RtG / CPG)',
    description: 'Cable abierto, terminal flojo, broche oxidado o ausencia de referencia a tierra física.',
  },
  {
    value: 'CONTAMINACION_LIMPIEZA',
    label: 'Contaminación Superficial / Falta de Limpieza',
    description: 'Residuos de flux, grasa, polvo aislante o acumulación en emisores de ionizador.',
  },
  {
    value: 'DANO_FISICO',
    label: 'Daño Físico / Mal Uso Operativo',
    description: 'Fractura de cable, perforación de tapete, golpe mecánico o desconexión forzada.',
  },
  {
    value: 'DESCALIBRACION',
    label: 'Descalibración / Deriva de Instrumento',
    description: 'Desbalance de offset de voltaje, deriva en tiempo de decaimiento o sensor fuera de cero.',
  },
  {
    value: 'FALLA_COMPONENTE',
    label: 'Falla de Componente Electrónico / Interno',
    description: 'Daño en fuente HV, resistor interno de 1 MΩ, tarjeta de control o monitor continuo.',
  },
];

export const CAPA_ACTION_TYPE_CATALOG: ReadonlyArray<CapaTaxonomyItem<CapaCorrectiveActionType>> = [
  {
    value: 'LIMPIEZA',
    label: 'Limpieza Técnica Especializada ESD',
    description: 'Aplicación de limpiador disipativo certificado o limpieza de agujas emisoras.',
  },
  {
    value: 'REEMPLAZO_PIEZA',
    label: 'Reemplazo de Pieza / Consumible Certificado',
    description: 'Sustitución del componente dañado por refacción ESD verificada.',
  },
  {
    value: 'REAJUSTE',
    label: 'Reajuste Mecánico / Reapriete de Tierra',
    description: 'Torque de terminales, reconexión a punto común de tierra (CPG) o ajuste físico.',
  },
  {
    value: 'RECALIBRACION',
    label: 'Recalibración / Ajuste de Balance',
    description: 'Calibración trazable en laboratorio o ajuste de balance iónico dentro de ±35V.',
  },
  {
    value: 'BAJA_ACTIVO',
    label: 'Baja Definitiva / Cuarentena de Activo',
    description: 'Retiro controlado de línea EPA por obsolescencia o daño irreparable.',
  },
];

const COMPONENTS_BY_ASSET: Record<string, ReadonlyArray<{ codigo: string; nombre: string }>> = {
  PULSERA: [
    { codigo: 'BANDA_CONDUCTIVA', nombre: 'Banda textil conductiva' },
    { codigo: 'CABLE_ESPIRAL', nombre: 'Cable espiral con resistor 1 MΩ' },
    { codigo: 'BROCHE_SNAP', nombre: 'Broche snap / conector banana' },
  ],
  TAPETE: [
    { codigo: 'SUPERFICIE_DISIPATIVA', nombre: 'Capa superior disipativa del tapete' },
    { codigo: 'CABLE_TIERRA_TAPETE', nombre: 'Cable de puesta a tierra (RtG)' },
    { codigo: 'PUNTO_TIERRA_COMUN', nombre: 'Punto común de tierra (CPG)' },
  ],
  IONIZADOR: [
    { codigo: 'EMISOR_TUNGSTENO', nombre: 'Agujas / emisores de tungsteno' },
    { codigo: 'FILTRO_VENTILADOR', nombre: 'Filtro de aire / ventilador' },
    { codigo: 'FUENTE_ALTO_VOLTAJE', nombre: 'Fuente de alto voltaje / tarjeta balance' },
  ],
  CARRITO: [
    { codigo: 'RUEDAS_CONDUCTIVAS', nombre: 'Ruedas / rodajas conductivas' },
    { codigo: 'CADENA_ARRASTRE', nombre: 'Cadena de arrastre a piso' },
    { codigo: 'ESTANTE_DISIPATIVO', nombre: 'Charola / estante metálico aterrizado' },
  ],
  CAUTIN: [
    { codigo: 'PUNTA_SOLDADORA', nombre: 'Punta soldadora / cartucho calefactor' },
    { codigo: 'CONTINUIDAD_TIERRA_AC', nombre: 'Línea de tierra física AC (punta a tierra)' },
    { codigo: 'ESTACION_CONTROL', nombre: 'Unidad base / cable de alimentación' },
  ],
  MESA_EPA: [
    { codigo: 'SUPERFICIE_DISIPATIVA', nombre: 'Tapete / cubierta disipativa de banco' },
    { codigo: 'ESTRUCTURA_TIERRA', nombre: 'Chasis metálico y bus de tierra' },
    { codigo: 'MONITOR_CONTINUO', nombre: 'Monitor continuo dual de estación' },
  ],
  PISO_CONDUCTIVO: [
    { codigo: 'LOSA_RESINA_ESD', nombre: 'Superficie conductiva / cera disipativa' },
    { codigo: 'CINTA_COBRE_TIERRA', nombre: 'Cinta de cobre de drenaje a tierra' },
  ],
  LUPA: [
    { codigo: 'LENTE_ANTISTATICO', nombre: 'Lente / carcasa disipativa' },
    { codigo: 'BRAZO_TIERRA', nombre: 'Brazo articulado y referencia a tierra' },
  ],
  STENCIL: [
    { codigo: 'MARCO_ALUMINIO', nombre: 'Marco metálico / malla de tensión' },
    { codigo: 'RACK_ALMACEN_ESD', nombre: 'Ranura conductiva de rack de stencils' },
  ],
  OTRO: [
    { codigo: 'CABLE_TIERRA_GENERAL', nombre: 'Cable / terminal de puesta a tierra' },
    { codigo: 'SUPERFICIE_ESD_GENERAL', nombre: 'Superficie disipativa / conductiva' },
    { codigo: 'MODULO_ELECTRONICO', nombre: 'Módulo electrónico / sensor ESD' },
  ],
};

const VALID_ROOT_CAUSES = new Set<string>(CAPA_ROOT_CAUSE_CATALOG.map((c) => c.value));
const VALID_ACTION_TYPES = new Set<string>(CAPA_ACTION_TYPE_CATALOG.map((a) => a.value));

const GENERIC_LOW_VALUE_PATTERNS: ReadonlyArray<RegExp> = [
  /^(ok|listo|reparado|arreglado|resuelto|fixed|done|ya\s+qued[oó]|sin\s+novedad|se\s+arregl[oó]|equipo\s+reparado|todo\s+bien|cumple|pas[oó])[\s.!]*$/i,
  /^(se\s+cambi[oó]|se\s+limpi[oó]|se\s+revis[oó]|se\s+ajust[oó])[\s.!]*$/i,
  /^(n\/a|na|ninguna|ninguno|test|prueba|asdf|xxx|\.+|-+)$/i,
];

const TECHNICAL_SIGNAL_REGEX =
  /(ohm|Ω|10\^|log|rtg|rtt|cpg|tierra|resistor|mΩ|volt|±|ioniz|emisor|tapete|broche|cable|punta|calibr|limpi|reemplaz|sustitu|torque|continuidad|s20\.20|sop|wi-|verific|lectura|medici)/i;

function inferAssetTypeKey(assetCategory?: string, assetDescription?: string): string {
  const explicit = String(assetCategory || '').trim().toUpperCase();
  if (explicit && COMPONENTS_BY_ASSET[explicit]) return explicit;
  const text = `${explicit} ${assetDescription || ''}`.toLowerCase();
  if (text.includes('ioniz') || text.includes('simco')) return 'IONIZADOR';
  if (text.includes('pulser') || text.includes('muñequer') || text.includes('muniequer')) return 'PULSERA';
  if (text.includes('tapet') || text.includes('mat')) return 'TAPETE';
  if (text.includes('caut') || text.includes('soldad') || text.includes('reflow')) return 'CAUTIN';
  if (text.includes('carrit') || text.includes('rack')) return 'CARRITO';
  if (text.includes('piso') || text.includes('floor')) return 'PISO_CONDUCTIVO';
  if (text.includes('lupa') || text.includes('microscop')) return 'LUPA';
  if (text.includes('stencil') || text.includes('pasta')) return 'STENCIL';
  if (text.includes('mesa') || text.includes('banco') || text.includes('smt') || text.includes('ict')) return 'MESA_EPA';
  return 'OTRO';
}

export function getComponentsForAssetCategory(
  assetCategory?: string,
  assetDescription?: string
): CapaComponentOption[] {
  const key = inferAssetTypeKey(assetCategory, assetDescription);
  const specific = COMPONENTS_BY_ASSET[key] || [];
  const fallback = key === 'OTRO' ? [] : COMPONENTS_BY_ASSET.OTRO;
  return [
    ...specific.map((c) => ({ ...c, tipo_activo: key })),
    ...fallback.map((c) => ({ ...c, tipo_activo: 'GENERAL' })),
  ];
}

function isVagueText(raw: string): boolean {
  const clean = String(raw || '').trim();
  if (clean.length < 25) return true;
  if (GENERIC_LOW_VALUE_PATTERNS.some((re) => re.test(clean))) return true;
  const words = clean.split(/\s+/).filter((w) => w.length >= 2);
  const uniqueWords = new Set(words.map((w) => w.toLowerCase()));
  if (words.length < 5 || uniqueWords.size < 4) return true;
  return false;
}

/**
 * Evalúa integralmente el cierre estructurado CAPA (4 campos + AI Quality Gatekeeper).
 */
export function evaluateCapaClosureQuality(
  input: CapaStructuredClosureInput
): CapaQualityGateResult {
  const issues: string[] = [];
  let score = 100;

  const cat = String(input.causa_raiz_categoria || '').trim().toUpperCase();
  const comp = String(input.componente_afectado || '').trim();
  const action = String(input.accion_correctiva_tipo || '').trim().toUpperCase();

  if (!VALID_ROOT_CAUSES.has(cat)) {
    issues.push('Selecciona una categoría oficial de Causa Raíz (Campo 1).');
    score -= 25;
  }
  if (comp.length < 2) {
    issues.push('Selecciona el Componente Afectado del activo ESD (Campo 2).');
    score -= 20;
  }
  if (!VALID_ACTION_TYPES.has(action)) {
    issues.push('Selecciona el Tipo de Acción Correctiva aplicada (Campo 3).');
    score -= 20;
  }

  // Campo 4: Validación científica consciente del tipo de activo (Ohms 10^n o Voltaje STM3.1 para Ionizadores)
  let validacionPostOk = false;
  let medicionFormatted = '';
  let medicionLog10: number | null = null;
  const isIonizer =
    String(input.tipo_activo || '').toUpperCase().includes('IONIZ') ||
    typeof input.lectura_post_voltios === 'number';

  if (action === 'BAJA_ACTIVO') {
    validacionPostOk = true;
    medicionFormatted = 'N/A (Baja definitiva de activo)';
  } else if (isIonizer && typeof input.lectura_post_voltios === 'number') {
    const v = input.lectura_post_voltios;
    const maxV = input.max_volts ?? 35;
    if (!Number.isFinite(v)) {
      issues.push('Captura un voltaje residual (Offset Balance en V) válido según ANSI/ESD STM3.1.');
      score -= 25;
    } else {
      medicionFormatted = `${v > 0 ? '+' : ''}${v} V (STM3.1)`;
      medicionLog10 = Number(Math.log10(Math.max(1, Math.abs(v))).toFixed(2));
      if (Math.abs(v) <= maxV) {
        validacionPostOk = true;
      } else {
        issues.push(
          `El voltaje residual (${medicionFormatted}) excede el límite normativo ANSI/ESD STM3.1 (±${maxV} V).`
        );
        score -= 30;
      }
    }
  } else {
    const m = input.lectura_post_mantisa;
    const exp = input.lectura_post_exponente;
    if (typeof m !== 'number' || !Number.isFinite(m) || m <= 0 || typeof exp !== 'number' || !Number.isFinite(exp)) {
      issues.push('Captura una lectura científica válida (M × 10^n) de verificación post-reparación (Campo 4).');
      score -= 25;
    } else {
      const valueOhms = m * Math.pow(10, exp);
      const minOhm = input.min_ohm ?? 1e6;
      const maxOhm = input.max_ohm ?? 1e9;
      medicionFormatted = `${m} × 10^${exp} Ω`;
      medicionLog10 = Number(Math.log10(Math.max(1e-6, valueOhms)).toFixed(2));
      if (valueOhms >= minOhm && valueOhms <= maxOhm) {
        validacionPostOk = true;
      } else {
        issues.push(
          `La lectura de verificación (${medicionFormatted}) sigue fuera del rango ANSI/ESD S20.20 (${minOhm.toExponential(0)} – ${maxOhm.toExponential(0)} Ω).`
        );
        score -= 30;
      }
    }
  }

  // AI Quality Gatekeeper sobre narrativa RCA y Acción Correctiva
  const causaText = String(input.causa_raiz || '').trim();
  const accionText = String(input.acciones_correctivas || '').trim();

  if (isVagueText(causaText)) {
    issues.push(
      'Causa Raíz demasiado breve o genérica: describe el hallazgo físico/eléctrico concreto (mínimo 25 caracteres y 5 palabras técnicas).'
    );
    score -= 25;
  } else if (!TECHNICAL_SIGNAL_REGEX.test(`${causaText} ${accionText}`)) {
    issues.push(
      'Falta evidencia técnica en la descripción (incluye componente, verificación eléctrica o referencia ANSI/ESD S20.20).'
    );
    score -= 10;
  }

  if (isVagueText(accionText)) {
    issues.push(
      'Acción Correctiva insuficiente o genérica: detalla la intervención ejecutada y su verificación final.'
    );
    score -= 25;
  }

  if (causaText.length >= 10 && causaText.toLowerCase() === accionText.toLowerCase()) {
    issues.push('La Causa Raíz y la Acción Correctiva no pueden ser texto duplicado idéntico.');
    score -= 15;
  }

  const clampedScore = Math.max(0, Math.min(100, score));
  return {
    passed: issues.length === 0 && clampedScore >= 75 && validacionPostOk,
    score: clampedScore,
    validacion_post_ok: validacionPostOk,
    medicion_cierre_formatted: medicionFormatted,
    medicion_cierre_log10: medicionLog10,
    issues,
  };
}

/**
 * Botón "Redactar Reporte Técnico en 1 Clic":
 * Genera una nota técnica auditable ISO/Part 11 a partir de los 4 campos
 * estructurados, las lecturas antes/después y el SOP aplicable.
 */
export function generateTechnicalCapaDraft(
  req: CapaTechnicalDraftRequest
): CapaTechnicalDraftResponse {
  const catMeta = CAPA_ROOT_CAUSE_CATALOG.find((c) => c.value === req.causa_raiz_categoria);
  const actMeta = CAPA_ACTION_TYPE_CATALOG.find((a) => a.value === req.accion_correctiva_tipo);
  const components = getComponentsForAssetCategory(req.tipo_activo, req.descripcion_activo);
  const compMeta = components.find((c) => c.codigo === req.componente_afectado);

  const compLabel = compMeta?.nombre || req.componente_afectado;
  const assetRef = req.descripcion_activo
    ? `${req.id_activo} (${req.descripcion_activo})`
    : req.id_activo;
  const sopRef = req.sop_referencia || 'ANSI/ESD S20.20 / IEC 61340-5-1';
  const initialNote = req.sintoma_inicial
    ? ` Derivado del hallazgo reportado: "${req.sintoma_inicial.slice(0, 140)}".`
    : '';

  const causa_raiz =
    `Durante la inspección técnica del activo ${assetRef} (${req.id_ticket}) se determinó ${
      catMeta?.label.toLowerCase() || req.causa_raiz_categoria
    } en el componente "${compLabel}".${initialNote} Condición validada conforme a criterios de ${sopRef}.`;

  const verificationSentence =
    req.accion_correctiva_tipo === 'BAJA_ACTIVO'
      ? `El activo ${req.id_activo} fue segregado en cuarentena y dado de baja operativa para prevenir exposición ESD en línea.`
      : `Se ejecutó verificación post-reparación obteniendo una lectura conforme de ${
          req.medicion_cierre || 'dentro de tolerancia ANSI/ESD S20.20'
        }, liberando la estación para operación normal bajo ${sopRef}.`;

  const acciones_correctivas =
    `Se aplicó ${actMeta?.label.toLowerCase() || req.accion_correctiva_tipo} directamente sobre "${compLabel}" en ${assetRef}. ${verificationSentence}`;

  return {
    causa_raiz,
    acciones_correctivas,
    ai_assisted_draft: true,
  };
}
