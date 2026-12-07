import React, { useEffect, useMemo, useState } from 'react';
import { useEnterpriseContext } from '../../../core/context/EnterpriseProviders';
import type {
  AuditPlanWindowStatus,
  GroupAuditScheduleDto,
  OrgHierarchyNodeDto,
  PlantShiftDto,
} from '../../../core/types/domain';
import { Card } from '../../../shared/ui/EnterpriseDesignSystem';
import {
  computePlanComplianceMetrics,
  type PlanComplianceSummary,
  type PlanStationRef,
} from '../../../../../src/domain/services/AuditPlanScheduleEngine';

const WINDOW_BADGE_STYLE: Record<AuditPlanWindowStatus, string> = {
  EXPIRED: 'bg-rose-100 text-rose-800 border-rose-200',
  DUE_SOON: 'bg-amber-100 text-amber-900 border-amber-200',
  ACTIVE: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  SCHEDULED: 'bg-slate-100 text-slate-700 border-slate-200',
};

/**
 * Bloque Ejecutivo Exclusivo de Cumplimiento y Puntualidad del Plan Programado.
 * Vive ÚNICAMENTE en "Centro de Control -> Reportes y Análisis" (y su plantilla en "Reportes e Inteligencia").
 * Presenta:
 * 1. Cumplimiento Plan de Auditorías (%) + En Tiempo / Fuera de Tiempo / Vencidas
 * 2. Cumplimiento Plan de Verificaciones (%) + En Tiempo / Fuera de Tiempo / Vencidas
 * 3. Cumplimiento Global del Plan (%) y Puntualidad Global (%)
 * + Comparativa por Zona + Cronograma Ejecutivo (Gantt) Planeado vs. Ejecutado con semáforo en vivo.
 */
export const PlanComplianceAnalyticsBlock: React.FC<{
  stations?: PlanStationRef[];
  plantShifts?: PlantShiftDto[];
  executedAuditsCount?: number;
  onPlanSummaryReady?: (summary: PlanComplianceSummary) => void;
}> = ({ stations = [], plantShifts = [], executedAuditsCount = 0, onPlanSummaryReady }) => {
  const { repositories } = useEnterpriseContext();
  const [schedules, setSchedules] = useState<GroupAuditScheduleDto[]>([]);
  const [orgNodes, setOrgNodes] = useState<OrgHierarchyNodeDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState<'ALL' | 'AUDITORIA' | 'VERIFICACION'>('ALL');

  useEffect(() => {
    let active = true;
    Promise.all([
      repositories.iamOrg.getOverview().catch(() => null),
      repositories.admin.getOrgHierarchyAndSequences?.().catch(() => null),
    ])
      .then(([iamRes, orgRes]) => {
        if (!active) return;
        if (iamRes?.success) setSchedules(iamRes.group_audit_schedules || []);
        if (orgRes?.success) setOrgNodes(orgRes.nodes || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [repositories]);

  const metrics = useMemo(
    () => computePlanComplianceMetrics(schedules, stations, orgNodes, executedAuditsCount, plantShifts),
    [schedules, stations, orgNodes, executedAuditsCount, plantShifts]
  );

  useEffect(() => {
    if (!loading && onPlanSummaryReady) {
      onPlanSummaryReady(metrics);
    }
  }, [loading, metrics, onPlanSummaryReady]);

  const visibleGantt = useMemo(() => {
    if (filterType === 'ALL') return metrics.ganttRows;
    return metrics.ganttRows.filter((item) => item.plan_type === filterType);
  }, [metrics.ganttRows, filterType]);

  const auditPlansCount = metrics.ganttRows.filter((r) => r.plan_type === 'AUDITORIA').length;
  const verificationPlansCount = metrics.ganttRows.filter((r) => r.plan_type === 'VERIFICACION').length;

  if (loading && schedules.length === 0) {
    return null;
  }

  return (
    <Card className="p-5 space-y-5 border-slate-200/80">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-sky-800 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-full">
            Seguimiento y Puntualidad del Plan Programado
          </div>
          <h4 className="text-sm font-extrabold text-slate-900 mt-1">
            Cumplimiento de Auditorías vs. Verificaciones (En Tiempo · Fuera de Tiempo · Vencidas)
          </h4>
          <p className="text-xs text-slate-500">
            Datos en vivo desde Protocolos y Criterios → 3. Calendario y Programación. Incluidos automáticamente al exportar a Excel/Sheets y PowerPoint (.pptx).
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-bold">
          {(
            [
              { id: 'ALL', label: 'Todos los planes' },
              { id: 'AUDITORIA', label: 'Solo Auditorías' },
              { id: 'VERIFICACION', label: 'Solo Verificaciones' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFilterType(opt.id)}
              className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                filterType === opt.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* 3 KPIs Ejecutivos Separados y Combinado con Desglose de Puntualidad */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/40 p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-indigo-900">Cumplimiento Plan de Auditorías</span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
              {auditPlansCount} {auditPlansCount === 1 ? 'plan' : 'planes'}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <div className="text-2xl font-extrabold text-indigo-950 font-mono tabular-nums">
              {metrics.auditPlanPct}%
            </div>
            <span className="text-[11px] font-bold text-indigo-700">
              Puntualidad: {metrics.auditPunctualityPct}%
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-indigo-100 overflow-hidden">
            <div
              className="h-full bg-indigo-600 transition-all"
              style={{ width: `${Math.min(100, metrics.auditPlanPct)}%` }}
            />
          </div>
          <div className="grid grid-cols-3 gap-1.5 pt-1 text-[10px] text-center">
            <div className="rounded-md bg-white/90 border border-emerald-200 py-1 px-1">
              <div className="font-mono font-extrabold text-emerald-700">{metrics.auditOnTime}</div>
              <div className="text-slate-500">En Tiempo</div>
            </div>
            <div className="rounded-md bg-white/90 border border-amber-200 py-1 px-1">
              <div className="font-mono font-extrabold text-amber-700">{metrics.auditLate}</div>
              <div className="text-slate-500">Fuera de Tiempo</div>
            </div>
            <div className="rounded-md bg-white/90 border border-rose-200 py-1 px-1">
              <div className="font-mono font-extrabold text-rose-700">{metrics.auditExpired}</div>
              <div className="text-slate-500">Vencidas</div>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-emerald-900">Cumplimiento Plan de Verificaciones</span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
              {verificationPlansCount} {verificationPlansCount === 1 ? 'plan' : 'planes'}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <div className="text-2xl font-extrabold text-emerald-950 font-mono tabular-nums">
              {metrics.verificationPlanPct}%
            </div>
            <span className="text-[11px] font-bold text-emerald-700">
              Puntualidad: {metrics.verificationPunctualityPct}%
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-emerald-100 overflow-hidden">
            <div
              className="h-full bg-emerald-600 transition-all"
              style={{ width: `${Math.min(100, metrics.verificationPlanPct)}%` }}
            />
          </div>
          <div className="grid grid-cols-3 gap-1.5 pt-1 text-[10px] text-center">
            <div className="rounded-md bg-white/90 border border-emerald-200 py-1 px-1">
              <div className="font-mono font-extrabold text-emerald-700">{metrics.verificationOnTime}</div>
              <div className="text-slate-500">En Tiempo</div>
            </div>
            <div className="rounded-md bg-white/90 border border-amber-200 py-1 px-1">
              <div className="font-mono font-extrabold text-amber-700">{metrics.verificationLate}</div>
              <div className="text-slate-500">Fuera de Tiempo</div>
            </div>
            <div className="rounded-md bg-white/90 border border-rose-200 py-1 px-1">
              <div className="font-mono font-extrabold text-rose-700">{metrics.verificationExpired}</div>
              <div className="text-slate-500">Vencidas</div>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-sky-200/80 bg-sky-50/40 p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-sky-900">Cumplimiento Global del Plan</span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-100 text-sky-800">
              Meta ≥ 95%
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <div className="text-2xl font-extrabold text-sky-950 font-mono tabular-nums">
              {metrics.globalPlanPct}%
            </div>
            <span className="text-[11px] font-bold text-sky-700">
              Puntualidad: {metrics.globalPunctualityPct}%
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-sky-100 overflow-hidden">
            <div
              className={`h-full transition-all ${
                metrics.globalPlanPct >= 95
                  ? 'bg-emerald-600'
                  : metrics.globalPlanPct >= 80
                    ? 'bg-amber-500'
                    : 'bg-rose-600'
              }`}
              style={{ width: `${Math.min(100, metrics.globalPlanPct)}%` }}
            />
          </div>
          <div className="grid grid-cols-3 gap-1.5 pt-1 text-[10px] text-center">
            <div className="rounded-md bg-white/90 border border-emerald-200 py-1 px-1">
              <div className="font-mono font-extrabold text-emerald-700">{metrics.totalOnTime}</div>
              <div className="text-slate-500">En Tiempo</div>
            </div>
            <div className="rounded-md bg-white/90 border border-amber-200 py-1 px-1">
              <div className="font-mono font-extrabold text-amber-700">{metrics.totalLate}</div>
              <div className="text-slate-500">Fuera de Tiempo</div>
            </div>
            <div className="rounded-md bg-white/90 border border-rose-200 py-1 px-1">
              <div className="font-mono font-extrabold text-rose-700">{metrics.totalExpired}</div>
              <div className="text-slate-500">Vencidas</div>
            </div>
          </div>
        </div>
      </div>

      {/* Comparativa por Zona + Cronograma Ejecutivo (Gantt) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-2.5">
          <div className="font-bold text-slate-900">Comparativa por Zona (Auditorías vs. Verificaciones)</div>
          {metrics.byZone.length === 0 ? (
            <div className="text-[11px] text-slate-500 py-4 text-center">
              Aún no hay planes programados con zonas asignadas.
            </div>
          ) : (
            <div className="space-y-2.5">
              {metrics.byZone.map((z) => (
                <div key={z.zone} className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-800 truncate">{z.zone}</span>
                    <span className="font-mono text-[11px] font-extrabold text-slate-900">{z.globalPct}%</span>
                  </div>
                  <div className="space-y-1 text-[10px]">
                    <div className="flex items-center gap-2">
                      <span className="w-20 text-indigo-700 font-bold">Auditorías</span>
                      <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full bg-indigo-600" style={{ width: `${z.auditPct}%` }} />
                      </div>
                      <span className="w-9 text-right font-mono font-bold text-slate-700">{z.auditPct}%</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-20 text-emerald-700 font-bold">Verificaciones</span>
                      <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full bg-emerald-600" style={{ width: `${z.verificationPct}%` }} />
                      </div>
                      <span className="w-9 text-right font-mono font-bold text-slate-700">{z.verificationPct}%</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 text-[10px] pt-0.5 text-slate-500">
                    <span className="text-emerald-700 font-bold">En Tiempo: {z.onTimeTotal}</span>
                    <span className="text-amber-700 font-bold">Fuera de Tiempo: {z.lateTotal}</span>
                    <span className="text-rose-700 font-bold">Vencidas: {z.expiredTotal}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="font-bold text-slate-900">
              Cronograma Ejecutivo (Gantt) · Planeado vs. Ejecutado y Puntualidad
            </div>
            <span className="text-[10px] text-slate-500">
              {visibleGantt.length} {visibleGantt.length === 1 ? 'plan activo' : 'planes activos'}
            </span>
          </div>

          {visibleGantt.length === 0 ? (
            <div className="text-[11px] text-slate-500 py-6 text-center rounded-lg border border-dashed border-slate-200">
              Sin programaciones registradas para el tipo seleccionado.
            </div>
          ) : (
            <div className="space-y-2">
              {visibleGantt.map((item) => {
                const isAudit = item.plan_type === 'AUDITORIA';
                return (
                  <div key={item.schedule_id} className="rounded-lg border border-slate-200 bg-slate-50/50 p-2.5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                            isAudit ? 'bg-indigo-100 text-indigo-800' : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {isAudit ? 'Auditoría' : 'Verificación'}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full border text-[10px] font-extrabold shrink-0 ${WINDOW_BADGE_STYLE[item.window_status]}`}
                        >
                          {item.window_label} · {item.remaining_label}
                        </span>
                        <span className="font-bold text-slate-900 truncate">{item.nombre}</span>
                      </div>
                      <span className="font-mono text-[11px] font-extrabold text-slate-800">
                        {item.executed_count}/{item.planned_count} ({item.compliance_pct}%)
                      </span>
                    </div>

                    <div className="text-[10px] text-slate-500 flex flex-wrap gap-x-3 gap-y-0.5">
                      <span>Alcance: {item.zone_summary}</span>
                      <span>· {item.deadline_summary}</span>
                      <span className="text-emerald-700 font-bold">· En Tiempo: {item.on_time_count}</span>
                      <span className="text-amber-700 font-bold">· Fuera de Tiempo: {item.late_count}</span>
                      <span className="text-rose-700 font-bold">· Vencidas: {item.expired_count}</span>
                    </div>

                    <div className="grid grid-cols-4 gap-1.5">
                      {item.gantt_weeks.map((wk) => (
                        <div key={wk.weekLabel} className="rounded border border-slate-200 bg-white p-1.5 space-y-1">
                          <div className="flex items-center justify-between text-[9px] font-bold text-slate-600">
                            <span>{wk.weekLabel}</span>
                            <span className="font-mono text-slate-800">
                              {wk.executed}/{wk.planned}
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={`h-full ${isAudit ? 'bg-indigo-600' : 'bg-emerald-600'}`}
                              style={{ width: `${Math.min(100, wk.pct)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
};
