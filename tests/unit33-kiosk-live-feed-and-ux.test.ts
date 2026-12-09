import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  buildKioskFailureAlerts,
  buildRecentVerificationFeed,
  extractInspectorIdentifier,
  filterVerificationFeed,
  formatStationStatusPresentation,
} from '../frontend-react/src/features/kiosco/kioskFeedHelpers';
import type {
  CapaTicketDto,
  DashboardAuditRecordDto,
  DashboardStationDto,
} from '../src/domain/contracts/sharedDomain';

const ROOT = path.resolve(import.meta.dirname, '..');

const STATIONS: DashboardStationDto[] = [
  {
    id_activo: 'ESD-0001',
    id_planta: 'PLT-GDL-01',
    id_area: 'SMT-01',
    nombre_area: 'Línea SMT Alta Velocidad',
    descripcion: 'Estación Soldadura Reflow SMT-01',
    tipo_activo: 'Cautín',
    estado_kpi: 'CUMPLE',
    ultima_lectura: '1.4×10^7 Ω',
  },
  {
    id_activo: 'ESD-0002',
    id_planta: 'PLT-GDL-01',
    id_area: 'SMT-01',
    nombre_area: 'Línea SMT Alta Velocidad',
    descripcion: 'Tapete Pick & Place SMT-04',
    tipo_activo: 'Tapete',
    estado_kpi: 'POR_VENCER',
    ultima_lectura: '9.2×10^8 Ω',
  },
  {
    id_activo: 'ESD-0003',
    id_planta: 'PLT-GDL-01',
    id_area: 'SMT-01',
    nombre_area: 'Línea SMT Alta Velocidad',
    descripcion: 'Ionizador de Banco SIMCO-03',
    tipo_activo: 'Ionizador',
    estado_kpi: 'FALLA',
    ultima_lectura: '+58 V',
  },
];

describe('Unit 33 — Kiosco Inspecciones y Auditorías: Feed Vivo 10 Verificaciones, Simetría y UX Compacta', () => {
  it('1. Construye el feed dinámico de hasta 10 verificaciones ordenadas del más reciente al más antiguo y antepone capturas nuevas en vivo', () => {
    const historical: DashboardAuditRecordDto[] = Array.from({ length: 12 }, (_, idx) => ({
      id_auditoria: `AUD-${String(idx + 1).padStart(3, '0')}`,
      id_activo: idx % 2 === 0 ? 'ESD-0001' : 'ESD-0003',
      fecha: `2026-12-06T10:${String(idx).padStart(2, '0')}:00.000Z`,
      dictamen: idx % 3 === 0 ? 'FALLA' : 'CUMPLE',
      auditor: idx % 2 === 0 ? 'Ana Ruiz (EMP-9001)' : 'carlos.mendoza@electrotech-ems.com',
      operator_employee_number: idx % 2 === 0 ? 'EMP-9001' : null,
      lectura_resumen: idx % 3 === 0 ? '3.5×10^10 Ω' : '1.4×10^7 Ω',
    }));

    const liveNew: DashboardAuditRecordDto = {
      id_auditoria: 'AUD-LIVE-NEW',
      id_activo: 'ESD-0002',
      fecha: '2026-12-06T19:59:00.000Z',
      dictamen: 'CUMPLE',
      auditor: 'María López (EMP-4420)',
      operator_employee_number: 'EMP-4420',
      lectura_resumen: '4.2×10^7 Ω',
    };

    const feed = buildRecentVerificationFeed(historical, STATIONS, [liveNew], 10);
    assert.equal(feed.length, 10);
    assert.equal(feed[0].id, 'AUD-LIVE-NEW');
    assert.equal(feed[0].assetId, 'ESD-0002');
    assert.equal(feed[0].stationName, 'Tapete Pick & Place SMT-04');
    assert.equal(feed[0].resultLabel, 'Cumple');
    assert.equal(feed[0].reading, '4.2×10^7 Ω');
    assert.equal(feed[0].inspectorBadge, 'EMP-4420');

    const onlyPass = filterVerificationFeed(feed, 'CUMPLE');
    const onlyFail = filterVerificationFeed(feed, 'FALLA');
    assert.equal(onlyPass.length + onlyFail.length, feed.length);
    assert.ok(onlyPass.every((i) => i.result === 'CUMPLE'));
    assert.ok(onlyFail.every((i) => i.result === 'FALLA'));

    assert.equal(
      extractInspectorIdentifier({
        id_auditoria: 'A-1',
        id_activo: 'ESD-0001',
        fecha: '2026-12-06T12:00:00.000Z',
        dictamen: 'CUMPLE',
        auditor: 'Pedro Torres (EMP-7788)',
      }),
      'EMP-7788'
    );
  });

  it('2. Genera alertas con lenguaje claro ("Acción Abierta") y etiquetas limpias para estaciones en piso', () => {
    const tickets: CapaTicketDto[] = [
      {
        id_ticket: 'TKT-101',
        id_activo: 'ESD-0003',
        estado: 'ABIERTO',
        sintoma_notas: 'Ionizador de Banco SIMCO-03 registra balance +58 V fuera de especificación',
        fecha_creacion: '2026-12-06T18:00:00.000Z',
      },
    ];

    const alerts = buildKioskFailureAlerts(tickets, STATIONS);
    assert.equal(alerts.length, 1);
    assert.equal(alerts[0].badge, 'Acción Abierta');
    assert.equal(alerts[0].ticketId, 'TKT-101');
    assert.ok(alerts[0].readingOrNote.includes('+58 V'));

    assert.equal(formatStationStatusPresentation('CUMPLE', 0).label, 'Cumple');
    assert.equal(formatStationStatusPresentation('POR_VENCER', 0).label, 'Próxima a Vencer');
    assert.equal(formatStationStatusPresentation('FALLA', 1).label, 'Falla · 1 Acción Abierta');
    assert.equal(formatStationStatusPresentation('FALLA', 2).label, 'Falla · 2 Acciones Abiertas');
  });

  it('3. Verifica simetría max-h-[250px] overflow-y-auto, ausencia de jerga CAPA en paneles y barra de inspector colapsable', () => {
    const panelsSrc = fs.readFileSync(
      path.join(ROOT, 'frontend-react/src/features/kiosco/components/KioskLiveFeedPanels.tsx'),
      'utf8'
    );
    const scrollMatches = panelsSrc.match(/max-h-\[250px\] overflow-y-auto/g) || [];
    assert.equal(scrollMatches.length, 2, 'Ambos paneles deben compartir exactamente max-h-[250px] overflow-y-auto');
    assert.ok(panelsSrc.includes('Últimas 10 Verificaciones'));
    assert.ok(panelsSrc.includes('Alertas de Fallas y Cierres Pendientes'));
    assert.ok(panelsSrc.includes('Cerrar Acción'));
    assert.ok(panelsSrc.includes('Ver todas →'));
    assert.equal(panelsSrc.includes('CAPA ABIERTO'), false);
    assert.equal(panelsSrc.includes('Cerrar CAPA'), false);
    assert.equal(panelsSrc.includes('Ir a Gestión CAPA'), false);

    const gateSrc = fs.readFileSync(
      path.join(ROOT, 'frontend-react/src/features/kiosco/components/KioskEmployeePinGate.tsx'),
      'utf8'
    );
    assert.ok(gateSrc.includes('Inspector activo:'));
    assert.ok(gateSrc.includes('Cerrar sesión'));
  });
});
