/**
 * ============================================================================
 * ESD Control — Semilla Demo Ejecutiva Restaurable (`npm run demo:reset`)
 * ============================================================================
 * Construye y persiste un entorno comercial 100% determinístico en
 * `cloud-simulator-api/.data/aurora_local_db.json` con fechas relativas a hoy,
 * 4 empresas cliente consistentes (NovaTech Electrónica Industrial como planta
 * protagonista, AeroTech Monterrey EMS, BioMedica Bajío y AutoTronix Querétaro),
 * 20 estaciones operativas, 32 auditorías recientes, 5 CAPAs, 8 colaboradores,
 * 4 SOPs aprobados, historial Rev/Diff completo y circuito vivo
 * Rayito ⚡ -> Radar IA -> Cotizaciones -> Mesa de Soporte (1 clic).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInitialDatabase } from '../cloud-simulator-api/seedData.mjs';
import { ensureOla5ControlPlaneState } from '../cloud-simulator-api/ola5Sprint1Engine.mjs';
import { ensureOla5Sprint2State } from '../cloud-simulator-api/ola5Sprint2Engine.mjs';
import { ensureOla5Sprint3State } from '../cloud-simulator-api/ola5Sprint3Engine.mjs';
import { ensureOla5Sprint4State } from '../cloud-simulator-api/ola5Sprint4Engine.mjs';
import { ensureControlPlaneExecutiveState } from '../cloud-simulator-api/controlPlaneExecutiveEngine.mjs';
import { ensureNoCodeOrchestratorState } from '../cloud-simulator-api/noCodeOrchestratorEngine.mjs';
import { ensureRevisionLedgerStore, appendEntityRevision } from '../cloud-simulator-api/revisionLedgerEngine.mjs';
import { ensureTenantIamOrgState } from '../cloud-simulator-api/iamOrgCoreEngine.mjs';
import { ensureControlPlaneDomainConfigState } from '../cloud-simulator-api/controlPlaneDomainConfigEngine.mjs';
import { ensureRayitoControlPlaneState } from '../cloud-simulator-api/rayitoAssistantEngine.mjs';
import { ensureOlaC4State } from '../cloud-simulator-api/olaC4Engine.mjs';
import { createCleanIsolatedTenant } from '../cloud-simulator-api/securityIsolationEngine.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'cloud-simulator-api', '.data');
const DB_FILE = path.join(DATA_DIR, 'aurora_local_db.json');

const PRIMARY_TENANT_ID = 'TNT-NOVATECH-01';
const PRIMARY_ORG_ID = 'ORG-NOVATECH-GLOBAL';
const PRIMARY_COMPANY = 'NovaTech Electrónica Industrial S.A. de C.V.';
const PRIMARY_BRAND = 'NovaTech EPA Operations';

function isoOffset(daysOffset, hoursOffset = 0) {
  const ms = Date.now() + daysOffset * 86400000 + hoursOffset * 3600000;
  return new Date(ms).toISOString();
}

function deepReplaceBrandStrings(value) {
  if (typeof value === 'string') {
    return value
      .replace(/TNT-PLEXUS-01/g, PRIMARY_TENANT_ID)
      .replace(/ORG-PLEXUS-GLOBAL/g, PRIMARY_ORG_ID)
      .replace(/SSO-ENTRA-PLEXUS/g, 'SSO-ENTRA-NOVATECH')
      .replace(/esd-tenant-plexus/g, 'esd-tenant-novatech')
      .replace(/ernesto\.quijada@plexus-esd\.com/gi, 'ernesto.quijada@esdcontrol.io')
      .replace(/@plexus-esd\.com/gi, '@novatech-ems.com')
      .replace(/@plexus\.com/gi, '@novatech-ems.com')
      .replace(/Plexus Manufactura Electrónica S\.A\. de C\.V\./gi, PRIMARY_COMPANY)
      .replace(/Plexus Manufactura Electrónica/gi, 'NovaTech Electrónica Industrial')
      .replace(/Plexus Manufactura México/gi, PRIMARY_COMPANY)
      .replace(/Plexus EPA Operations/gi, PRIMARY_BRAND)
      .replace(/Plexus/gi, 'NovaTech');
  }
  if (Array.isArray(value)) {
    return value.map((item) => deepReplaceBrandStrings(item));
  }
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      const nextKey = k === 'TNT-PLEXUS-01' ? PRIMARY_TENANT_ID : k;
      out[nextKey] = deepReplaceBrandStrings(v);
    }
    return out;
  }
  return value;
}

function buildShowcaseAssets(nowIso) {
  return [
    {
      id_activo: 'ESD-0001', id_planta: 'PLT-AZT-01', id_area: 'AREA-SMT-01',
      nombre_area: 'Línea SMT Alta Velocidad', descripcion: 'Estación Soldadura Reflow SMT-01',
      tipo_activo: 'CAUTIN', id_formulario_default: 'FRM-S2020-DIARIO', estado: 'ACTIVO',
      estado_kpi: 'CUMPLE', frecuencia_dias: 7, ultima_lectura: '1.4×10^7 Ω',
      ultima_auditoria: isoOffset(0, -3), proxima_auditoria: isoOffset(7),
      coord_x: 12, coord_y: 22, standard_pack_code: 'ANSI_ESD_S2020',
      org_node_id: 'NOD-AREA-SMT-01', org_node_path: '/AZT-01/AZT-01-N1/SMT-01', custom_attributes: {},
    },
    {
      id_activo: 'ESD-0002', id_planta: 'PLT-AZT-01', id_area: 'AREA-SMT-01',
      nombre_area: 'Línea SMT Alta Velocidad', descripcion: 'Tapete Pick & Place SMT-04',
      tipo_activo: 'TAPETE', id_formulario_default: 'FRM-S2020-DIARIO', estado: 'ACTIVO',
      estado_kpi: 'POR_VENCER', frecuencia_dias: 7, ultima_lectura: '8.9×10^8 Ω',
      ultima_auditoria: isoOffset(-6), proxima_auditoria: isoOffset(1),
      coord_x: 34, coord_y: 28, standard_pack_code: 'ANSI_ESD_S2020',
      org_node_id: 'NOD-AREA-SMT-01', org_node_path: '/AZT-01/AZT-01-N1/SMT-01', custom_attributes: {},
    },
    {
      id_activo: 'ESD-0003', id_planta: 'PLT-AZT-01', id_area: 'AREA-SMT-01',
      nombre_area: 'Línea SMT Alta Velocidad', descripcion: 'Ionizador de Banco SIMCO-03',
      tipo_activo: 'IONIZADOR', id_formulario_default: 'FRM-S2020-MENSUAL', estado: 'ACTIVO',
      estado_kpi: 'FALLA', frecuencia_dias: 30, ultima_lectura: '+58 V',
      ultima_auditoria: isoOffset(-1), proxima_auditoria: isoOffset(0, -2),
      coord_x: 62, coord_y: 26, standard_pack_code: 'ANSI_ESD_S2020',
      org_node_id: 'NOD-AREA-SMT-01', org_node_path: '/AZT-01/AZT-01-N1/SMT-01', custom_attributes: {},
    },
    {
      id_activo: 'ESD-0004', id_planta: 'PLT-AZT-01', id_area: 'AREA-ENS-02',
      nombre_area: 'Ensamble Final EPA', descripcion: 'Carrito Conductivo ICT-02',
      tipo_activo: 'CARRITO', id_formulario_default: 'FRM-S2020-DIARIO', estado: 'ACTIVO',
      estado_kpi: 'CUMPLE', frecuencia_dias: 7, ultima_lectura: '2.1×10^7 Ω',
      ultima_auditoria: isoOffset(0, -5), proxima_auditoria: isoOffset(7),
      coord_x: 24, coord_y: 66, standard_pack_code: 'ANSI_ESD_S2020',
      org_node_id: 'NOD-AREA-ENS-02', org_node_path: '/AZT-01/AZT-01-N1/ENS-02', custom_attributes: {},
    },
    {
      id_activo: 'ESD-0005', id_planta: 'PLT-AZT-01', id_area: 'AREA-ENS-02',
      nombre_area: 'Ensamble Final EPA', descripcion: 'Estación Pulsera Dual ENS-07',
      tipo_activo: 'PULSERA', id_formulario_default: 'FRM-S2020-DIARIO', estado: 'ACTIVO',
      estado_kpi: 'VENCIDO', frecuencia_dias: 7, ultima_lectura: '3.2×10^6 Ω',
      ultima_auditoria: isoOffset(-9), proxima_auditoria: isoOffset(-2),
      coord_x: 78, coord_y: 64, standard_pack_code: 'ANSI_ESD_S2020',
      org_node_id: 'NOD-AREA-ENS-02', org_node_path: '/AZT-01/AZT-01-N1/ENS-02', custom_attributes: {},
    },
    {
      id_activo: 'ESD-0006', id_planta: 'PLT-MYA-02', id_area: 'AREA-ALM-03',
      nombre_area: 'Almacén Componentes Sensibles', descripcion: 'Rack Metálico Aterrizado ALM-01',
      tipo_activo: 'PISO_CONDUCTIVO', id_formulario_default: 'FRM-S2020-DIARIO', estado: 'ACTIVO',
      estado_kpi: 'CUMPLE', frecuencia_dias: 7, ultima_lectura: '4.8×10^6 Ω',
      ultima_auditoria: isoOffset(-1), proxima_auditoria: isoOffset(6),
      coord_x: 42, coord_y: 44, standard_pack_code: 'ANSI_ESD_S2020',
      org_node_id: 'NOD-AREA-ALM-03', org_node_path: '/MYA-02/MYA-02-N1/ALM-03', custom_attributes: {},
    },
    {
      id_activo: 'ESD-0007', id_planta: 'PLT-AZT-01', id_area: 'AREA-SMT-01',
      nombre_area: 'Línea SMT Alta Velocidad', descripcion: 'Mesa Inspección AOI-02',
      tipo_activo: 'TAPETE', id_formulario_default: 'FRM-S2020-DIARIO', estado: 'ACTIVO',
      estado_kpi: 'CUMPLE', frecuencia_dias: 7, ultima_lectura: '3.4×10^7 Ω',
      ultima_auditoria: isoOffset(0, -4), proxima_auditoria: isoOffset(7),
      coord_x: 48, coord_y: 24, standard_pack_code: 'ANSI_ESD_S2020',
      org_node_id: 'NOD-AREA-SMT-01', org_node_path: '/AZT-01/AZT-01-N1/SMT-01', custom_attributes: {},
    },
    {
      id_activo: 'ESD-0008', id_planta: 'PLT-AZT-01', id_area: 'AREA-SMT-01',
      nombre_area: 'Línea SMT Alta Velocidad', descripcion: 'Ionizador Barra Aérea SMT-06',
      tipo_activo: 'IONIZADOR', id_formulario_default: 'FRM-S2020-MENSUAL', estado: 'ACTIVO',
      estado_kpi: 'CUMPLE', frecuencia_dias: 30, ultima_lectura: '+11 V',
      ultima_auditoria: isoOffset(-2), proxima_auditoria: isoOffset(28),
      coord_x: 78, coord_y: 22, standard_pack_code: 'ANSI_ESD_S2020',
      org_node_id: 'NOD-AREA-SMT-01', org_node_path: '/AZT-01/AZT-01-N1/SMT-01', custom_attributes: {},
    },
    {
      id_activo: 'ESD-0009', id_planta: 'PLT-AZT-01', id_area: 'AREA-SMT-01',
      nombre_area: 'Línea SMT Alta Velocidad', descripcion: 'Cautín Retrabajo Micro-BGA SMT-09',
      tipo_activo: 'CAUTIN', id_formulario_default: 'FRM-S2020-DIARIO', estado: 'ACTIVO',
      estado_kpi: 'CUMPLE', frecuencia_dias: 7, ultima_lectura: '1.8×10^6 Ω',
      ultima_auditoria: isoOffset(-1), proxima_auditoria: isoOffset(6),
      coord_x: 20, coord_y: 42, standard_pack_code: 'ANSI_ESD_S2020',
      org_node_id: 'NOD-AREA-SMT-01', org_node_path: '/AZT-01/AZT-01-N1/SMT-01', custom_attributes: {},
    },
    {
      id_activo: 'ESD-0010', id_planta: 'PLT-AZT-01', id_area: 'AREA-ENS-02',
      nombre_area: 'Ensamble Final EPA', descripcion: 'Tapete Banco Prueba Funcional ENS-03',
      tipo_activo: 'TAPETE', id_formulario_default: 'FRM-S2020-DIARIO', estado: 'ACTIVO',
      estado_kpi: 'FALLA', frecuencia_dias: 7, ultima_lectura: '2.4×10^9 Ω',
      ultima_auditoria: isoOffset(0, -6), proxima_auditoria: isoOffset(0, -1),
      coord_x: 42, coord_y: 68, standard_pack_code: 'ANSI_ESD_S2020',
      org_node_id: 'NOD-AREA-ENS-02', org_node_path: '/AZT-01/AZT-01-N1/ENS-02', custom_attributes: {},
    },
    {
      id_activo: 'ESD-0011', id_planta: 'PLT-AZT-01', id_area: 'AREA-ENS-02',
      nombre_area: 'Ensamble Final EPA', descripcion: 'Monitor Continuo Pulsera ENS-04',
      tipo_activo: 'PULSERA', id_formulario_default: 'FRM-S2020-DIARIO', estado: 'ACTIVO',
      estado_kpi: 'CUMPLE', frecuencia_dias: 7, ultima_lectura: '4.1×10^6 Ω',
      ultima_auditoria: isoOffset(-1), proxima_auditoria: isoOffset(6),
      coord_x: 56, coord_y: 62, standard_pack_code: 'ANSI_ESD_S2020',
      org_node_id: 'NOD-AREA-ENS-02', org_node_path: '/AZT-01/AZT-01-N1/ENS-02', custom_attributes: {},
    },
    {
      id_activo: 'ESD-0012', id_planta: 'PLT-AZT-01', id_area: 'AREA-ENS-02',
      nombre_area: 'Ensamble Final EPA', descripcion: 'Piso Epóxico Conductivo Zona Ensamble',
      tipo_activo: 'PISO_CONDUCTIVO', id_formulario_default: 'FRM-S2020-MENSUAL', estado: 'ACTIVO',
      estado_kpi: 'CUMPLE', frecuencia_dias: 30, ultima_lectura: '6.2×10^6 Ω',
      ultima_auditoria: isoOffset(-4), proxima_auditoria: isoOffset(26),
      coord_x: 16, coord_y: 80, standard_pack_code: 'ANSI_ESD_S2020',
      org_node_id: 'NOD-AREA-ENS-02', org_node_path: '/AZT-01/AZT-01-N1/ENS-02', custom_attributes: {},
    },
    {
      id_activo: 'ESD-0013', id_planta: 'PLT-AZT-01', id_area: 'AREA-ENS-02',
      nombre_area: 'Ensamble Final EPA', descripcion: 'Estación Empaque Blindado EMB-01',
      tipo_activo: 'TAPETE', id_formulario_default: 'FRM-S2020-DIARIO', estado: 'ACTIVO',
      estado_kpi: 'POR_VENCER', frecuencia_dias: 7, ultima_lectura: '5.5×10^8 Ω',
      ultima_auditoria: isoOffset(-5), proxima_auditoria: isoOffset(2),
      coord_x: 68, coord_y: 78, standard_pack_code: 'ANSI_ESD_S2020',
      org_node_id: 'NOD-AREA-ENS-02', org_node_path: '/AZT-01/AZT-01-N1/ENS-02', custom_attributes: {},
    },
    {
      id_activo: 'ESD-0014', id_planta: 'PLT-AZT-01', id_area: 'AREA-SMT-01',
      nombre_area: 'Línea SMT Alta Velocidad', descripcion: 'Estación Impresora Pasta Solder SMT-02',
      tipo_activo: 'TAPETE', id_formulario_default: 'FRM-S2020-DIARIO', estado: 'ACTIVO',
      estado_kpi: 'CUMPLE', frecuencia_dias: 7, ultima_lectura: '1.9×10^7 Ω',
      ultima_auditoria: isoOffset(0, -2), proxima_auditoria: isoOffset(7),
      coord_x: 86, coord_y: 40, standard_pack_code: 'ANSI_ESD_S2020',
      org_node_id: 'NOD-AREA-SMT-01', org_node_path: '/AZT-01/AZT-01-N1/SMT-01', custom_attributes: {},
    },
    {
      id_activo: 'ESD-0015', id_planta: 'PLT-AZT-01', id_area: 'AREA-SMT-01',
      nombre_area: 'Línea SMT Alta Velocidad', descripcion: 'Carrito Feeder Reels SMT-05',
      tipo_activo: 'CARRITO', id_formulario_default: 'FRM-S2020-DIARIO', estado: 'ACTIVO',
      estado_kpi: 'CUMPLE', frecuencia_dias: 7, ultima_lectura: '3.8×10^7 Ω',
      ultima_auditoria: isoOffset(-2), proxima_auditoria: isoOffset(5),
      coord_x: 52, coord_y: 44, standard_pack_code: 'ANSI_ESD_S2020',
      org_node_id: 'NOD-AREA-SMT-01', org_node_path: '/AZT-01/AZT-01-N1/SMT-01', custom_attributes: {},
    },
    {
      id_activo: 'ESD-0016', id_planta: 'PLT-AZT-01', id_area: 'AREA-ENS-02',
      nombre_area: 'Ensamble Final EPA', descripcion: 'Probador Calzado y Pulsera Acceso EPA',
      tipo_activo: 'PULSERA', id_formulario_default: 'FRM-S2020-DIARIO', estado: 'ACTIVO',
      estado_kpi: 'CUMPLE', frecuencia_dias: 7, ultima_lectura: '2.6×10^6 Ω',
      ultima_auditoria: isoOffset(0, -1), proxima_auditoria: isoOffset(7),
      coord_x: 88, coord_y: 78, standard_pack_code: 'ANSI_ESD_S2020',
      org_node_id: 'NOD-AREA-ENS-02', org_node_path: '/AZT-01/AZT-01-N1/ENS-02', custom_attributes: {},
    },
    {
      id_activo: 'ESD-0017', id_planta: 'PLT-MYA-02', id_area: 'AREA-ALM-03',
      nombre_area: 'Almacén Componentes Sensibles', descripcion: 'Mesa Kitting MSD ALM-02',
      tipo_activo: 'TAPETE', id_formulario_default: 'FRM-S2020-DIARIO', estado: 'ACTIVO',
      estado_kpi: 'CUMPLE', frecuencia_dias: 7, ultima_lectura: '2.9×10^7 Ω',
      ultima_auditoria: isoOffset(-1), proxima_auditoria: isoOffset(6),
      coord_x: 24, coord_y: 36, standard_pack_code: 'ANSI_ESD_S2020',
      org_node_id: 'NOD-AREA-ALM-03', org_node_path: '/MYA-02/MYA-02-N1/ALM-03', custom_attributes: {},
    },
    {
      id_activo: 'ESD-0018', id_planta: 'PLT-MYA-02', id_area: 'AREA-ALM-03',
      nombre_area: 'Almacén Componentes Sensibles', descripcion: 'Ionizador Cabina Seca MSD ALM-04',
      tipo_activo: 'IONIZADOR', id_formulario_default: 'FRM-S2020-MENSUAL', estado: 'ACTIVO',
      estado_kpi: 'POR_VENCER', frecuencia_dias: 30, ultima_lectura: '+24 V',
      ultima_auditoria: isoOffset(-27), proxima_auditoria: isoOffset(3),
      coord_x: 64, coord_y: 40, standard_pack_code: 'ANSI_ESD_S2020',
      org_node_id: 'NOD-AREA-ALM-03', org_node_path: '/MYA-02/MYA-02-N1/ALM-03', custom_attributes: {},
    },
    {
      id_activo: 'ESD-0019', id_planta: 'PLT-MYA-02', id_area: 'AREA-ALM-03',
      nombre_area: 'Almacén Componentes Sensibles', descripcion: 'Carrito Traslado WAFER ALM-05',
      tipo_activo: 'CARRITO', id_formulario_default: 'FRM-S2020-DIARIO', estado: 'ACTIVO',
      estado_kpi: 'CUMPLE', frecuencia_dias: 7, ultima_lectura: '1.7×10^7 Ω',
      ultima_auditoria: isoOffset(-2), proxima_auditoria: isoOffset(5),
      coord_x: 74, coord_y: 66, standard_pack_code: 'ANSI_ESD_S2020',
      org_node_id: 'NOD-AREA-ALM-03', org_node_path: '/MYA-02/MYA-02-N1/ALM-03', custom_attributes: {},
    },
    {
      id_activo: 'ESD-0020', id_planta: 'PLT-MYA-02', id_area: 'AREA-ALM-03',
      nombre_area: 'Almacén Componentes Sensibles', descripcion: 'Estación Recepción IQC ALM-06',
      tipo_activo: 'PULSERA', id_formulario_default: 'FRM-S2020-DIARIO', estado: 'ACTIVO',
      estado_kpi: 'CUMPLE', frecuencia_dias: 7, ultima_lectura: '3.1×10^6 Ω',
      ultima_auditoria: isoOffset(0, -3), proxima_auditoria: isoOffset(7),
      coord_x: 34, coord_y: 72, standard_pack_code: 'ANSI_ESD_S2020',
      org_node_id: 'NOD-AREA-ALM-03', org_node_path: '/MYA-02/MYA-02-N1/ALM-03', custom_attributes: {},
    },
  ].map((a) => ({ ...a, updated_at: nowIso }));
}

function buildShowcaseAudits() {
  const entries = [
    ['AUD-620', 'ESD-0016', 0, -1, 'CUMPLE', 'ana.ruiz@novatech-ems.com', 6.41, '2.6×10^6 Ω', 'VERIFICACION', 'T1 (Matutino)', 2, 'Cumplimiento nominal acceso EPA'],
    ['AUD-619', 'ESD-0014', 0, -2, 'CUMPLE', 'ana.ruiz@novatech-ems.com', 7.28, '1.9×10^7 Ω', 'VERIFICACION', 'T1 (Matutino)', 2, 'Cumplimiento nominal impresora SMT'],
    ['AUD-618', 'ESD-0001', 0, -3, 'CUMPLE', 'ana.ruiz@novatech-ems.com', 7.15, '1.4×10^7 Ω', 'AUDITORIA', 'T1 (Matutino)', 2, 'Cumplimiento nominal reflow SMT-01'],
    ['AUD-617', 'ESD-0020', 0, -3, 'CUMPLE', 'diego.lopez@novatech-ems.com', 6.49, '3.1×10^6 Ω', 'VERIFICACION', 'T1 (Matutino)', 2, 'Verificación nominal IQC'],
    ['AUD-616', 'ESD-0007', 0, -4, 'CUMPLE', 'ana.ruiz@novatech-ems.com', 7.53, '3.4×10^7 Ω', 'VERIFICACION', 'T1 (Matutino)', 3, 'Cumplimiento nominal AOI-02'],
    ['AUD-615', 'ESD-0004', 0, -5, 'CUMPLE', 'ana.ruiz@novatech-ems.com', 7.32, '2.1×10^7 Ω', 'AUDITORIA', 'T1 (Matutino)', 2, 'Cumplimiento nominal carrito ICT'],
    ['AUD-614', 'ESD-0010', 0, -6, 'FALLA', 'laura.torres@novatech-ems.com', 9.38, '2.4×10^9 Ω', 'VERIFICACION', 'T2 (Vespertino)', 4, 'Resistencia superficial fuera de límite (10^9 Ω) — CAPA TKT-103'],
    ['AUD-613', 'ESD-0003', -1, -2, 'FALLA', 'laura.torres@novatech-ems.com', 1.76, '+58 V', 'VERIFICACION', 'T1 (Matutino)', 3, 'Balance de voltaje fuera de ±35 V — CAPA TKT-101'],
    ['AUD-612', 'ESD-0009', -1, -4, 'CUMPLE', 'ana.ruiz@novatech-ems.com', 6.26, '1.8×10^6 Ω', 'VERIFICACION', 'T2 (Vespertino)', 2, 'Cautín BGA dentro de norma'],
    ['AUD-611', 'ESD-0011', -1, -5, 'CUMPLE', 'ana.ruiz@novatech-ems.com', 6.61, '4.1×10^6 Ω', 'VERIFICACION', 'T2 (Vespertino)', 2, 'Monitor continuo operativo'],
    ['AUD-610', 'ESD-0006', -1, -6, 'CUMPLE', 'diego.lopez@novatech-ems.com', 6.68, '4.8×10^6 Ω', 'AUDITORIA', 'T2 (Vespertino)', 2, 'Rack metálico aterrizado nominal'],
    ['AUD-609', 'ESD-0017', -1, -7, 'CUMPLE', 'diego.lopez@novatech-ems.com', 7.46, '2.9×10^7 Ω', 'VERIFICACION', 'T1 (Matutino)', 2, 'Mesa kitting MSD nominal'],
    ['AUD-608', 'ESD-0008', -2, -3, 'CUMPLE', 'laura.torres@novatech-ems.com', 1.04, '+11 V', 'AUDITORIA', 'T1 (Matutino)', 3, 'Ionizador barra aérea en balance'],
    ['AUD-607', 'ESD-0015', -2, -5, 'CUMPLE', 'ana.ruiz@novatech-ems.com', 7.58, '3.8×10^7 Ω', 'VERIFICACION', 'T3 (Nocturno)', 3, 'Carrito feeders en rango'],
    ['AUD-606', 'ESD-0019', -2, -6, 'CUMPLE', 'diego.lopez@novatech-ems.com', 7.23, '1.7×10^7 Ω', 'VERIFICACION', 'T2 (Vespertino)', 2, 'Carrito wafer en rango'],
    ['AUD-605', 'ESD-0012', -4, -2, 'CUMPLE', 'miguel.vega@novatech-ems.com', 6.79, '6.2×10^6 Ω', 'AUDITORIA', 'T1 (Matutino)', 4, 'Piso epóxico verificado STM7.1'],
    ['AUD-604', 'ESD-0013', -5, -1, 'CUMPLE', 'ana.ruiz@novatech-ems.com', 8.74, '5.5×10^8 Ω', 'AUDITORIA', 'T2 (Vespertino)', 3, 'Deriva leve en zona empaque'],
    ['AUD-603', 'ESD-0002', -6, -2, 'CUMPLE', 'ana.ruiz@novatech-ems.com', 8.95, '8.9×10^8 Ω', 'AUDITORIA', 'T2 (Vespertino)', 4, 'Deriva cercana a 10^9 Ω — seguimiento'],
    ['AUD-602', 'ESD-0001', -7, -3, 'CUMPLE', 'ana.ruiz@novatech-ems.com', 7.11, '1.3×10^7 Ω', 'AUDITORIA', 'T1 (Matutino)', 2, 'Ronda semanal nominal'],
    ['AUD-601', 'ESD-0004', -8, -2, 'CUMPLE', 'ana.ruiz@novatech-ems.com', 7.30, '2.0×10^7 Ω', 'AUDITORIA', 'T1 (Matutino)', 2, 'Ronda semanal nominal'],
    ['AUD-600', 'ESD-0005', -9, -3, 'FALLA', 'miguel.vega@novatech-ems.com', 9.48, '3.0×10^9 Ω', 'AUDITORIA', 'T3 (Nocturno)', 5, 'Cable de muñequera abierto en turno 3'],
    ['AUD-599', 'ESD-0007', -10, -2, 'CUMPLE', 'ana.ruiz@novatech-ems.com', 7.45, '2.8×10^7 Ω', 'VERIFICACION', 'T1 (Matutino)', 2, 'Cumplimiento nominal'],
    ['AUD-598', 'ESD-0009', -11, -4, 'CUMPLE', 'ana.ruiz@novatech-ems.com', 6.30, '2.0×10^6 Ω', 'VERIFICACION', 'T2 (Vespertino)', 2, 'Cumplimiento nominal'],
    ['AUD-597', 'ESD-0010', -12, -2, 'CUMPLE', 'laura.torres@novatech-ems.com', 8.60, '4.0×10^8 Ω', 'AUDITORIA', 'T1 (Matutino)', 3, 'Inicio de tendencia de deriva'],
    ['AUD-596', 'ESD-0014', -14, -1, 'CUMPLE', 'ana.ruiz@novatech-ems.com', 7.20, '1.6×10^7 Ω', 'AUDITORIA', 'T1 (Matutino)', 2, 'Ronda quincenal nominal'],
    ['AUD-595', 'ESD-0002', -15, -3, 'FALLA', 'laura.torres@novatech-ems.com', 9.25, '1.8×10^9 Ω', 'AUDITORIA', 'T2 (Vespertino)', 4, 'Residuo de flux en tapete — limpiado'],
    ['AUD-594', 'ESD-0011', -16, -2, 'CUMPLE', 'ana.ruiz@novatech-ems.com', 6.58, '3.8×10^6 Ω', 'VERIFICACION', 'T1 (Matutino)', 2, 'Monitor nominal'],
    ['AUD-593', 'ESD-0003', -18, -5, 'CUMPLE', 'laura.torres@novatech-ems.com', 1.28, '+19 V', 'AUDITORIA', 'T1 (Matutino)', 3, 'Balance dentro de ±35 V'],
    ['AUD-592', 'ESD-0015', -20, -2, 'CUMPLE', 'ana.ruiz@novatech-ems.com', 7.51, '3.2×10^7 Ω', 'VERIFICACION', 'T3 (Nocturno)', 3, 'Carrito feeders nominal'],
    ['AUD-591', 'ESD-0001', -21, -1, 'CUMPLE', 'ana.ruiz@novatech-ems.com', 7.18, '1.5×10^7 Ω', 'AUDITORIA', 'T1 (Matutino)', 2, 'Ronda semanal nominal'],
    ['AUD-590', 'ESD-0006', -24, -2, 'CUMPLE', 'diego.lopez@novatech-ems.com', 6.72, '5.2×10^6 Ω', 'AUDITORIA', 'T2 (Vespertino)', 2, 'Almacén nominal'],
    ['AUD-589', 'ESD-0018', -27, -4, 'CUMPLE', 'diego.lopez@novatech-ems.com', 1.38, '+24 V', 'AUDITORIA', 'T1 (Matutino)', 3, 'Ionizador cabina MSD nominal'],
  ];

  return entries.map(([id, activo, d, h, dictamen, auditor, log10, lectura, modo, turno, min, motivo]) => ({
    id_auditoria: id,
    id_activo: activo,
    fecha: isoOffset(d, h),
    dictamen,
    auditor,
    valor_log10: log10,
    lectura_resumen: lectura,
    modo_ejecucion: modo,
    turno,
    minutos_ciclo: min,
    motivo,
  }));
}

function buildShowcaseIamUsers(nowIso) {
  return [
    {
      user_id: 'IAM-9001', employee_number: 'EMP-9001', full_name: 'Ana Ruiz · Auditora Piso SMT',
      email: 'ana.ruiz@novatech-ems.com', primary_site_id: 'PLT-AZT-01', default_shift_id: 'TRN-PLT-AZT-01-T1',
      work_team_id: 'TEAM-CALIDAD-ESD', badge_uid: 'NFC-9001', kiosk_pin: '2468',
      kiosk_pin_configured: true, web_access_activated: true, status: 'ACTIVE',
      operational_scopes: [{ plant_id: 'PLT-AZT-01', role_template_id: 'TPL-AUDITOR-KIOSK', scope_id: 'SCP-9001-1' }],
      updated_at: nowIso,
    },
    {
      user_id: 'IAM-9002', employee_number: 'EMP-9002', full_name: 'Javier Morales · Gerente Calidad S20.20',
      email: 'javier.calidad@novatech-ems.com', primary_site_id: 'PLT-AZT-01', default_shift_id: 'TRN-PLT-AZT-01-T1',
      work_team_id: 'TEAM-CALIDAD-ESD', badge_uid: 'NFC-9002', kiosk_pin: '1357',
      kiosk_pin_configured: true, web_access_activated: true, status: 'ACTIVE',
      operational_scopes: [
        { plant_id: 'PLT-AZT-01', role_template_id: 'TPL-QUALITY-ADMIN', scope_id: 'SCP-9002-1' },
        { plant_id: 'PLT-MYA-02', role_template_id: 'TPL-QUALITY-ADMIN', scope_id: 'SCP-9002-2' },
      ],
      updated_at: nowIso,
    },
    {
      user_id: 'IAM-9003', employee_number: 'EMP-9003', full_name: 'Fernando Cruz · Operaciones y Planta',
      email: 'fernando.planta@novatech-ems.com', primary_site_id: 'PLT-AZT-01', default_shift_id: 'TRN-PLT-AZT-01-T1',
      work_team_id: 'TEAM-ING-PROC', badge_uid: 'NFC-9003', kiosk_pin: '2580',
      kiosk_pin_configured: true, web_access_activated: true, status: 'ACTIVE',
      operational_scopes: [{ plant_id: 'PLT-AZT-01', role_template_id: 'TPL-PLANT-ADMIN', scope_id: 'SCP-9003-1' }],
      updated_at: nowIso,
    },
    {
      user_id: 'IAM-9004', employee_number: 'EMP-9004', full_name: 'Laura Torres · Supervisora EPA Turno 1',
      email: 'laura.torres@novatech-ems.com', primary_site_id: 'PLT-AZT-01', default_shift_id: 'TRN-PLT-AZT-01-T1',
      work_team_id: 'TEAM-CALIDAD-ESD', badge_uid: 'NFC-9004', kiosk_pin: '4829',
      kiosk_pin_configured: true, web_access_activated: true, status: 'ACTIVE',
      operational_scopes: [{ plant_id: 'PLT-AZT-01', role_template_id: 'TPL-PLANT-SUPERVISOR', scope_id: 'SCP-9004-1' }],
      updated_at: nowIso,
    },
    {
      user_id: 'IAM-9005', employee_number: 'EMP-9005', full_name: 'Miguel Vega · Especialista CAPA y Tierras',
      email: 'miguel.vega@novatech-ems.com', primary_site_id: 'PLT-AZT-01', default_shift_id: 'TRN-PLT-AZT-01-T2',
      work_team_id: 'TEAM-MANT-TIERRAS', badge_uid: 'NFC-9005', kiosk_pin: '3690',
      kiosk_pin_configured: true, web_access_activated: true, status: 'ACTIVE',
      operational_scopes: [{ plant_id: 'PLT-AZT-01', role_template_id: 'TPL-CAPA-TECH', scope_id: 'SCP-9005-1' }],
      updated_at: nowIso,
    },
    {
      user_id: 'IAM-9006', employee_number: 'EMP-9006', full_name: 'Diego López · Verificador Almacén MSD',
      email: 'diego.lopez@novatech-ems.com', primary_site_id: 'PLT-MYA-02', default_shift_id: 'TRN-PLT-MYA-02-T1',
      work_team_id: 'TEAM-PROD-PISO', badge_uid: 'NFC-9006', kiosk_pin: '7741',
      kiosk_pin_configured: true, web_access_activated: false, status: 'ACTIVE',
      operational_scopes: [{ plant_id: 'PLT-MYA-02', role_template_id: 'TPL-AUDITOR-KIOSK', scope_id: 'SCP-9006-1' }],
      updated_at: nowIso,
    },
    {
      user_id: 'IAM-9007', employee_number: 'EMP-9007', full_name: 'María Fernanda Reyes · Operadora SMT T2',
      email: '', primary_site_id: 'PLT-AZT-01', default_shift_id: 'TRN-PLT-AZT-01-T2',
      work_team_id: 'TEAM-PROD-PISO', badge_uid: 'NFC-9007', kiosk_pin: '6194',
      kiosk_pin_configured: true, web_access_activated: false, status: 'ACTIVE',
      operational_scopes: [{ plant_id: 'PLT-AZT-01', role_template_id: 'TPL-AUDITOR-KIOSK', scope_id: 'SCP-9007-1' }],
      updated_at: nowIso,
    },
    {
      user_id: 'IAM-9008', employee_number: 'EMP-9008', full_name: 'Carlos Mendoza · Director de Planta',
      email: 'carlos.mendoza@novatech-ems.com', primary_site_id: 'PLT-AZT-01', default_shift_id: 'TRN-PLT-AZT-01-T1',
      work_team_id: 'TEAM-CALIDAD-ESD', badge_uid: 'NFC-9008', kiosk_pin: '8080',
      kiosk_pin_configured: true, web_access_activated: true, status: 'ACTIVE',
      operational_scopes: [
        { plant_id: 'PLT-AZT-01', role_template_id: 'TPL-CLIENT-ADMIN', scope_id: 'SCP-9008-1' },
        { plant_id: 'PLT-MYA-02', role_template_id: 'TPL-CLIENT-ADMIN', scope_id: 'SCP-9008-2' },
      ],
      updated_at: nowIso,
    },
  ];
}

export function buildDemoShowcaseDatabase() {
  const raw = createInitialDatabase();
  ensureOla5ControlPlaneState(raw);
  ensureOla5Sprint2State(raw);
  ensureOla5Sprint3State(raw);
  ensureOla5Sprint4State(raw);
  ensureControlPlaneExecutiveState(raw);
  ensureNoCodeOrchestratorState(raw);
  ensureOlaC4State(raw);
  ensureRevisionLedgerStore(raw);
  ensureTenantIamOrgState(raw);
  ensureControlPlaneDomainConfigState(raw);
  ensureRayitoControlPlaneState(raw);

  // Eliminar completamente cualquier referencia a marcas anteriores
  const db = deepReplaceBrandStrings(raw);
  const nowIso = new Date().toISOString();
  const primary = db.tenants[PRIMARY_TENANT_ID];

  primary.tenant_id = PRIMARY_TENANT_ID;
  primary.org_id = PRIMARY_ORG_ID;
  primary.razon_social = PRIMARY_COMPANY;
  primary.brandingTheme = {
    ...(primary.brandingTheme || {}),
    nombre_empresa: PRIMARY_BRAND,
    companyName: PRIMARY_BRAND,
    color_primario: '#0F4C81',
    primario: '#0F4C81',
  };
  primary.entitlements = {
    ...(primary.entitlements || {}),
    tenant_id: PRIMARY_TENANT_ID,
    org_id: PRIMARY_ORG_ID,
    plan_codigo: 'ENTERPRISE_AI',
    plan_nombre: 'Enterprise AI',
    estado_suscripcion: 'ACTIVO',
    billing_email: 'finanzas@novatech-ems.com',
  };

  // Poblar operación rica con fechas relativas a hoy
  primary.activos = buildShowcaseAssets(nowIso);
  primary.assetSequenceLast = 20;
  primary.auditorias = buildShowcaseAudits();
  primary.iamUsers = buildShowcaseIamUsers(nowIso);

  // 5 Tickets CAPA realistas
  primary.tickets = [
    {
      id_ticket: 'TKT-101', id_activo: 'ESD-0003', id_planta: 'PLT-AZT-01', id_area: 'AREA-SMT-01',
      origen: 'AUDITORIA', estado: 'ABIERTO', prioridad: 'CRITICA',
      fecha_creacion: isoOffset(-1, -2), fecha_cierre: null, reparado_por: null,
      medicion_cierre: null, medicion_cierre_log10: null,
      sintoma_notas: 'Ionizador de Banco SIMCO-03 registra balance +58 V (fuera de ±35 V ANSI/ESD STM3.1). Línea SMT-01 en contención.',
      causa_raiz: 'Desgaste de agujas emisoras de tungsteno y acumulación de partículas de flux.',
      acciones_correctivas: 'Limpieza de emisores, reemplazo de puntas y calibración trazable NIST.',
    },
    {
      id_ticket: 'TKT-103', id_activo: 'ESD-0010', id_planta: 'PLT-AZT-01', id_area: 'AREA-ENS-02',
      origen: 'AUDITORIA', estado: 'ABIERTO', prioridad: 'ALTA',
      fecha_creacion: isoOffset(0, -6), fecha_cierre: null, reparado_por: null,
      medicion_cierre: null, medicion_cierre_log10: null,
      sintoma_notas: 'Tapete Banco Prueba Funcional ENS-03 midió 2.4×10^9 Ω (excede 1.0×10^9 Ω S4.1).',
      causa_raiz: 'Uso de alcohol isopropílico no autorizado durante cambio de turno.',
      acciones_correctivas: 'Sustitución de tapete bicapa disipativo y re-capacitación con SOP-EPA-014.',
    },
    {
      id_ticket: 'TKT-102', id_activo: 'ESD-0002', id_planta: 'PLT-AZT-01', id_area: 'AREA-SMT-01',
      origen: 'PREDICTIVO', estado: 'EN_PROCESO', prioridad: 'MEDIA',
      fecha_creacion: isoOffset(-2), fecha_cierre: null, reparado_por: 'miguel.vega@novatech-ems.com',
      medicion_cierre: null, medicion_cierre_log10: null,
      sintoma_notas: 'Tapete Pick & Place SMT-04 con deriva positiva hacia 8.9×10^8 Ω.',
      causa_raiz: 'Residuo dieléctrico acumulado tras corrida de alta mezcla.',
      acciones_correctivas: 'Limpieza profunda con limpiador antiestático neutro ACL-300 y re-verificación.',
    },
    {
      id_ticket: 'TKT-099', id_activo: 'ESD-0005', id_planta: 'PLT-AZT-01', id_area: 'AREA-ENS-02',
      origen: 'AUDITORIA', estado: 'CERRADO', prioridad: 'ALTA',
      fecha_creacion: isoOffset(-9), fecha_cierre: isoOffset(-8),
      reparado_por: 'miguel.vega@novatech-ems.com', medicion_cierre: '3.2×10^6 Ω', medicion_cierre_log10: 6.51,
      sintoma_notas: 'Cable de muñequera abierto (3.0×10^9 Ω) en Estación ENS-07.',
      causa_raiz: 'Fatiga mecánica en conector banana del cordón espiral.',
      acciones_correctivas: 'Reemplazo de kit muñequera + cordón certificado y verificación en Kiosco.',
    },
    {
      id_ticket: 'TKT-098', id_activo: 'ESD-0004', id_planta: 'PLT-AZT-01', id_area: 'AREA-ENS-02',
      origen: 'AUDITORIA', estado: 'CERRADO', prioridad: 'MEDIA',
      fecha_creacion: isoOffset(-12), fecha_cierre: isoOffset(-10),
      reparado_por: 'miguel.vega@novatech-ems.com', medicion_cierre: '1.4×10^7 Ω', medicion_cierre_log10: 7.15,
      sintoma_notas: 'Lectura intermitente en cadena de arrastre de Carrito Conductivo ICT-02.',
      causa_raiz: 'Terminal oxidada en punto común de tierra.',
      acciones_correctivas: 'Reemplazo de cordón de puesta a tierra y verificación RtG 1.4×10^7 Ω.',
    },
  ];

  // 4 SOPs aprobados (Nivel 1 para Rayito ⚡)
  primary.sopDocuments = [
    ...(primary.sopDocuments || []),
    {
      id_sop: 'SOP-PUL-021',
      tenant_id: PRIMARY_TENANT_ID,
      codigo_documento: 'SOP-ESD-021',
      titulo: 'Verificación Diaria de Pulseras, Taloneras y Monitores Continuos EPA',
      version: 'Rev 3.0',
      estado: 'APROBADO',
      categoria: 'OPERACION_EPA',
      storage_uri: `s3://esd-sops/${PRIMARY_TENANT_ID}/SOP-PUL-021-V3.pdf`,
      subido_por: 'javier.calidad@novatech-ems.com',
      fecha_vigencia: isoOffset(180),
      resumen: 'Define límites de resistencia de 1.0×10^6 a 3.5×10^7 Ω para sistemas muñequera-operador y protocolo de contención inmediata ante falla.',
      updated_at: isoOffset(-5),
    },
    {
      id_sop: 'SOP-AUD-030',
      tenant_id: PRIMARY_TENANT_ID,
      codigo_documento: 'SOP-ESD-030',
      titulo: 'Protocolo de Defensa de Auditoría Externa ANSI/ESD S20.20 e IATF 16949',
      version: 'Rev 2.1',
      estado: 'APROBADO',
      categoria: 'AUDITORIA',
      storage_uri: `s3://esd-sops/${PRIMARY_TENANT_ID}/SOP-AUD-030-V2.pdf`,
      subido_por: 'javier.calidad@novatech-ems.com',
      fecha_vigencia: isoOffset(240),
      resumen: 'Guía de integración de expedientes certificados, historial inmutable de cambios (Rev A → Rev B) y evidencia fotográfica de cierres CAPA.',
      updated_at: isoOffset(-3),
    },
  ].slice(0, 4);

  // Asegurar programaciones limpias (cero undefined)
  ensureTenantIamOrgState(db);

  // Crear 3 empresas cliente reales adicionales para consistencia total en Control Plane
  const aerotech = createCleanIsolatedTenant(primary, {
    tenantId: 'TNT-AEROTECH-02',
    orgId: 'ORG-AEROTECH',
    razonSocial: 'AeroTech Monterrey EMS S.A. de C.V.',
    plantId: 'PLT-MTY-01',
    areaId: 'AREA-AVIONICS-01',
    podCode: 'MX-NORTE',
    ubicacion: 'Monterrey, Nuevo León',
    entitlements: {
      tenant_id: 'TNT-AEROTECH-02',
      org_id: 'ORG-AEROTECH',
      plan_codigo: 'PRO_MULTI_SITE',
      plan_nombre: 'Pro Multi-Site',
      estado_suscripcion: 'ACTIVO',
      billing_email: 'calidad@aerotech-mty.example',
      currency_code: 'USD',
      billing_cycle: 'ANNUAL',
      addons_entitled: ['ADDON_RTLS'],
    },
  });
  aerotech.activos = primary.activos.slice(0, 8).map((a, idx) => ({
    ...a,
    id_activo: `AERO-${String(idx + 1).padStart(4, '0')}`,
    id_planta: 'PLT-MTY-01',
    id_area: 'AREA-AVIONICS-01',
    nombre_area: 'Ensamble Aviónica MTY',
  }));
  aerotech.onboardingChecklist = { sso_configurado: true, sops_cargados: true, primera_auditoria: true, turnos_definidos: true };

  const biomedica = createCleanIsolatedTenant(primary, {
    tenantId: 'TNT-BIOMED-03',
    orgId: 'ORG-BIOMED',
    razonSocial: 'BioMedica Bajío Dispositivos S.A. de C.V.',
    plantId: 'PLT-BJX-01',
    areaId: 'AREA-ISO7-01',
    podCode: 'MX-BAJIO',
    ubicacion: 'León, Guanajuato',
    entitlements: {
      tenant_id: 'TNT-BIOMED-03',
      org_id: 'ORG-BIOMED',
      plan_codigo: 'PRO_MULTI_SITE',
      plan_nombre: 'Pro Multi-Site',
      estado_suscripcion: 'TRIAL',
      trial_ends_at: isoOffset(11),
      billing_email: 'operaciones@biomedica-bajio.example',
      currency_code: 'USD',
      billing_cycle: 'MONTHLY',
      addons_entitled: [],
    },
  });
  biomedica.activos = primary.activos.slice(0, 5).map((a, idx) => ({
    ...a,
    id_activo: `BIO-${String(idx + 1).padStart(4, '0')}`,
    id_planta: 'PLT-BJX-01',
    id_area: 'AREA-ISO7-01',
    nombre_area: 'Cuarto Limpio ISO-7',
  }));
  biomedica.onboardingChecklist = { sso_configurado: true, sops_cargados: true, primera_auditoria: true, turnos_definidos: false };

  const autotronix = createCleanIsolatedTenant(primary, {
    tenantId: 'TNT-AUTOTRONIX-04',
    orgId: 'ORG-AUTOTRONIX',
    razonSocial: 'AutoTronix Querétaro Tier-1 S.A. de C.V.',
    plantId: 'PLT-QRO-01',
    areaId: 'AREA-ECU-01',
    podCode: 'MX-BAJIO',
    ubicacion: 'Querétaro, Qro.',
    entitlements: {
      tenant_id: 'TNT-AUTOTRONIX-04',
      org_id: 'ORG-AUTOTRONIX',
      plan_codigo: 'STARTER_EPA',
      plan_nombre: 'Starter EPA',
      estado_suscripcion: 'ACTIVO',
      billing_email: 'esd@autotronix-qro.example',
      currency_code: 'USD',
      billing_cycle: 'MONTHLY',
      addons_entitled: [],
    },
  });
  autotronix.activos = primary.activos.slice(0, 4).map((a, idx) => ({
    ...a,
    id_activo: `ATX-${String(idx + 1).padStart(4, '0')}`,
    id_planta: 'PLT-QRO-01',
    id_area: 'AREA-ECU-01',
    nombre_area: 'Línea Módulos ECU',
  }));
  autotronix.onboardingChecklist = { sso_configurado: true, sops_cargados: true, primera_auditoria: true, turnos_definidos: true };

  db.tenants['TNT-AEROTECH-02'] = aerotech;
  db.tenants['TNT-BIOMED-03'] = biomedica;
  db.tenants['TNT-AUTOTRONIX-04'] = autotronix;

  // Coherencia total de Pedidos y Cotizaciones entre las 4 cuentas reales
  db.controlPlane.saasCustomerOrders = [
    {
      order_id: 'ORD-2026-101',
      tenant_id: PRIMARY_TENANT_ID,
      razon_social: PRIMARY_COMPANY,
      pod_code: 'MX-BAJIO',
      source_lead_id: 'SIG-SEED-CAL01',
      item_id: 'CAT-CAL-STM31',
      supplier_id: 'SUP-CAL-03',
      cantidad: 4,
      moneda: 'USD',
      precio_unitario: 450,
      subtotal: 1800,
      margen_estimado: 840,
      estado_pedido: 'APROBADO_CLIENTE',
      responsable_ventas_email: 'sofia.ramirez@esdcloud.io',
      notas_comerciales: 'Calibración trazable NIST urgente previo a auditoría automotriz.',
      created_at: isoOffset(-2),
      updated_at: isoOffset(0, -2),
    },
    {
      order_id: 'ORD-2026-102',
      tenant_id: PRIMARY_TENANT_ID,
      razon_social: PRIMARY_COMPANY,
      pod_code: 'MX-BAJIO',
      source_lead_id: 'SIG-SEED-CON02',
      item_id: 'CAT-RTLS-FX9600',
      supplier_id: 'SUP-RTLS-01',
      cantidad: 2,
      moneda: 'USD',
      precio_unitario: 3450,
      subtotal: 6900,
      margen_estimado: 2600,
      estado_pedido: 'CERRADO_GANADO',
      responsable_ventas_email: 'sofia.ramirez@esdcloud.io',
      notas_comerciales: 'Dos portales RFID UHF para línea SMT-01 y almacén EPA.',
      created_at: isoOffset(-6),
      updated_at: isoOffset(-1),
    },
    {
      order_id: 'ORD-2026-103',
      tenant_id: 'TNT-AEROTECH-02',
      razon_social: 'AeroTech Monterrey EMS S.A. de C.V.',
      pod_code: 'MX-NORTE',
      source_lead_id: 'SIG-DEMO-AERO03',
      item_id: 'CAT-ESD-MATS01',
      supplier_id: 'SUP-ESD-02',
      cantidad: 12,
      moneda: 'USD',
      precio_unitario: 290,
      subtotal: 3480,
      margen_estimado: 1500,
      estado_pedido: 'COTIZACION',
      responsable_ventas_email: 'sofia.ramirez@esdcloud.io',
      notas_comerciales: 'Renovación trimestral de tapetes disipativos en 12 estaciones aviónica.',
      created_at: isoOffset(-1),
      updated_at: isoOffset(-1),
    },
    {
      order_id: 'ORD-2026-104',
      tenant_id: 'TNT-BIOMED-03',
      razon_social: 'BioMedica Bajío Dispositivos S.A. de C.V.',
      pod_code: 'MX-BAJIO',
      source_lead_id: 'SIG-DEMO-BIO04',
      item_id: 'CAT-CON-S2020',
      supplier_id: 'SUP-CON-04',
      cantidad: 1,
      moneda: 'USD',
      precio_unitario: 1850,
      subtotal: 1850,
      margen_estimado: 900,
      estado_pedido: 'ORDEN_PROVEEDOR',
      responsable_ventas_email: 'sofia.ramirez@esdcloud.io',
      notas_comerciales: 'Estandarización de SOPs N1 para auditoría ISO 13485 / S20.20.',
      created_at: isoOffset(-3),
      updated_at: isoOffset(-1),
    },
    {
      order_id: 'ORD-2026-105',
      tenant_id: 'TNT-AUTOTRONIX-04',
      razon_social: 'AutoTronix Querétaro Tier-1 S.A. de C.V.',
      pod_code: 'MX-BAJIO',
      source_lead_id: null,
      item_id: 'CAT-ESD-MATS01',
      supplier_id: 'SUP-ESD-02',
      cantidad: 6,
      moneda: 'USD',
      precio_unitario: 290,
      subtotal: 1740,
      margen_estimado: 750,
      estado_pedido: 'ENTREGADO',
      responsable_ventas_email: 'sofia.ramirez@esdcloud.io',
      notas_comerciales: 'Lote inicial tapetes S4.1 para línea ECU Querétaro.',
      created_at: isoOffset(-9),
      updated_at: isoOffset(-4),
    },
  ];

  // 4 Señales activas en Radar de Oportunidades IA (Zero-PII)
  db.controlPlane.aiCommercialSignals = [
    {
      signal_id: 'SIG-SEED-CAL01',
      tenant_id: PRIMARY_TENANT_ID,
      tenant_name: PRIMARY_COMPANY,
      plan_codigo: 'ENTERPRISE_AI',
      pod_code: 'MX-BAJIO',
      category: 'CALIBRATION_NEED',
      category_label: 'Calibración Externa NIST',
      urgency: 'ALTA',
      recommended_sku: 'Calibración Trazable NIST + Kit Agujas Tungsteno Ionizador',
      structured_summary: 'Consultas recurrentes sobre calibración externa trazable NIST de megóhmetros e ionizadores STM3.1 previo a auditoría.',
      occurrences: 5,
      status: 'NEW',
      created_at: isoOffset(-1),
      updated_at: isoOffset(0, -1),
    },
    {
      signal_id: 'SIG-SEED-CON02',
      tenant_id: PRIMARY_TENANT_ID,
      tenant_name: PRIMARY_COMPANY,
      plan_codigo: 'ENTERPRISE_AI',
      pod_code: 'MX-BAJIO',
      category: 'CONSUMABLE_SPIKE',
      category_label: 'Suministros / Repuestos ESD',
      urgency: 'MEDIA',
      recommended_sku: 'Kit Tapetes Bicapa S4.1 + Limpiador Antiestático Neutro',
      structured_summary: 'Deriva recurrente de resistencia superficial en tapetes EPA de ensamble final; demanda de reemplazo certificado.',
      occurrences: 4,
      status: 'QUOTED',
      linked_quote_order_id: 'ORD-2026-102',
      created_at: isoOffset(-3),
      updated_at: isoOffset(-1),
    },
    {
      signal_id: 'SIG-DEMO-AERO03',
      tenant_id: 'TNT-AEROTECH-02',
      tenant_name: 'AeroTech Monterrey EMS S.A. de C.V.',
      plan_codigo: 'PRO_MULTI_SITE',
      pod_code: 'MX-NORTE',
      category: 'QUOTA_EXPANSION',
      category_label: 'Ampliación de Cuota IA',
      urgency: 'ALTA',
      recommended_sku: 'Paquete Estándar +2,500 Consultas Inteligentes Rayito ⚡',
      structured_summary: 'Consumo mensual de consultas normativas al 86% en dos plantas; recomendación proactiva de paquete de expansión.',
      occurrences: 6,
      status: 'NEW',
      created_at: isoOffset(-1),
      updated_at: isoOffset(0, -2),
    },
    {
      signal_id: 'SIG-DEMO-BIO04',
      tenant_id: 'TNT-BIOMED-03',
      tenant_name: 'BioMedica Bajío Dispositivos S.A. de C.V.',
      plan_codigo: 'PRO_MULTI_SITE',
      pod_code: 'MX-BAJIO',
      category: 'CONSULTING_AUDIT_GAP',
      category_label: 'Consultoría / Auditoría S20.20',
      urgency: 'MEDIA',
      recommended_sku: 'Consultoría Pre-Auditoría ANSI/ESD S20.20 + Estandarización SOP',
      structured_summary: 'Consultas de brecha documental N1 en cuarto limpio ISO-7 durante periodo de prueba Trial.',
      occurrences: 3,
      status: 'QUOTED',
      linked_quote_order_id: 'ORD-2026-104',
      created_at: isoOffset(-2),
      updated_at: isoOffset(-1),
    },
  ];

  // 2 Órdenes de Activación IA listas en Mesa de Soporte (1 pendiente 1 clic + 1 aplicada)
  db.controlPlane.aiQuotaActivationOrders = [
    {
      order_id: 'ACT-2026-101',
      tenant_id: 'TNT-AEROTECH-02',
      tenant_name: 'AeroTech Monterrey EMS S.A. de C.V.',
      pod_code: 'MX-NORTE',
      current_plan_codigo: 'PRO_MULTI_SITE',
      source_signal_id: 'SIG-DEMO-AERO03',
      source_quote_order_id: 'ORD-2026-103',
      requested_action: 'TOPUP_2500',
      requested_action_label: 'Paquete Estándar +2,500 Consultas Inteligentes',
      target_plan_codigo: null,
      custom_quota_value: null,
      delta_queries: 2500,
      status: 'PENDING_SUPPORT',
      requires_master_approval: false,
      commercial_notes: 'Cierre aprobado por cliente AeroTech para auditoría trimestral de aviónica.',
      requested_by_email: 'sofia.ramirez@esdcloud.io',
      requested_by_role: 'SAAS_SALES_B2B',
      resolved_by_email: null,
      resolved_at: null,
      resolution_notes: null,
      created_at: isoOffset(0, -2),
      updated_at: isoOffset(0, -2),
    },
    {
      order_id: 'ACT-2026-100',
      tenant_id: PRIMARY_TENANT_ID,
      tenant_name: PRIMARY_COMPANY,
      pod_code: 'MX-BAJIO',
      current_plan_codigo: 'ENTERPRISE_AI',
      source_signal_id: 'SIG-SEED-CAL01',
      source_quote_order_id: 'ORD-2026-101',
      requested_action: 'TOPUP_500',
      requested_action_label: 'Paquete Estándar +500 Consultas Inteligentes',
      target_plan_codigo: null,
      custom_quota_value: null,
      delta_queries: 500,
      status: 'APPLIED',
      requires_master_approval: false,
      commercial_notes: 'Activación inicial de respaldo normativo para arranque de auditoría.',
      requested_by_email: 'sofia.ramirez@esdcloud.io',
      requested_by_role: 'SAAS_SALES_B2B',
      resolved_by_email: 'valeria.soto@esdcloud.io',
      resolved_at: isoOffset(-1),
      resolution_notes: 'Activación aplicada en 1 clic desde Mesa de Soporte y sincronizada.',
      created_at: isoOffset(-2),
      updated_at: isoOffset(-1),
    },
  ];

  // Alinear tickets de soporte con los 4 tenants reales
  for (const tk of db.controlPlane.supportTickets || []) {
    if (tk.tenant_id === 'TNT-NORTE-DEMO') {
      tk.tenant_id = 'TNT-AEROTECH-02';
      tk.razon_social = 'AeroTech Monterrey EMS S.A. de C.V.';
    }
  }

  // Enriquecer revisiones Diff (Rev A -> Rev B) en protocolo S20.20 y estación ESD-0003
  appendEntityRevision(db, {
    tenant_id: PRIMARY_TENANT_ID,
    entity_type: 'QUALITY_PROTOCOL',
    entity_id: 'FRM-S2020-DIARIO',
    entity_label: 'Protocolo Verificación Diaria ANSI/ESD S20.20',
    actor_email: 'javier.calidad@novatech-ems.com',
    actor_role: 'ADMIN_CALIDAD',
    change_reason: 'Ajuste de límite de alerta preventiva en tapetes SMT de 1.0×10^9 Ω a 5.0×10^8 Ω para auditoría Tier-1',
    change_kind: 'UPDATE',
    snapshot_json: {
      id_formulario: 'FRM-S2020-DIARIO',
      nombre_formulario: 'Protocolo Verificación Diaria ANSI/ESD S20.20',
      frecuencia_dias: 7,
      limite_superior_ohms: '5.0×10^8 Ω',
      evidencia_fotografica_obligatoria_en_falla: true,
      apertura_capa_automatica: true,
    },
    forceRecord: true,
  });

  db.syncVersion = Date.now();
  return db;
}

function main() {
  const db = buildDemoShowcaseDatabase();
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8');

  const tenantIds = Object.keys(db.tenants);
  const primary = db.tenants[PRIMARY_TENANT_ID];
  console.log('=== ESD Control · Demo Showcase Restaurado ===');
  console.log(`Archivo: ${DB_FILE}`);
  console.log(`Empresas activas (${tenantIds.length}): ${tenantIds.map((id) => `${id} (${db.tenants[id].razon_social})`).join(' | ')}`);
  console.log(`Planta protagonista (${PRIMARY_TENANT_ID}): ${primary.activos.length} estaciones | ${primary.auditorias.length} auditorías | ${primary.tickets.length} CAPAs | ${primary.iamUsers.length} colaboradores | ${primary.sopDocuments.length} SOPs`);
  console.log(`Comercial y Soporte: ${db.controlPlane.aiCommercialSignals.length} señales IA | ${db.controlPlane.saasCustomerOrders.length} pedidos | ${db.controlPlane.aiQuotaActivationOrders.length} órdenes de activación IA`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main();
}
