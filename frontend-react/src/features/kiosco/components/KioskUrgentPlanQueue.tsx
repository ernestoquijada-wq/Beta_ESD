import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../../core/context/EnterpriseProviders';
import type {
  AuditPlanWindowStatus,
  DashboardStationDto,
  GroupAuditScheduleDto,
  InspectionExecutionMode,
  PlantShiftDto,
} from '../../../core/types/domain';
import { sortSchedulesByUrgency } from '../../../../../src/domain/services/AuditPlanScheduleEngine';
import { Card } from '../../../shared/ui/EnterpriseDesignSystem';

export interface KioskUrgentPlanQueueProps {
  stations: DashboardStationDto[];
  plantShifts?: PlantShiftDto[];
  onStartScheduledInspection: (
    assetId: string,
    mode: InspectionExecutionMode,
    scheduleId: string,
    wouldBeLate: boolean
  ) => void;
}

const BADGE_STYLE: Record<AuditPlanWindowStatus, string> = {
  EXPIRED: 'bg-rose-100 text-rose-800 border-rose-300',
  DUE_SOON: 'bg-amber-100 text-amber-950 border-amber-300',
  ACTIVE: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  SCHEDULED: 'bg-slate-100 text-slate-700 border-slate-200',
};

/**
 * Cola prioritaria en Kiosco ("Verificaciones y Auditorías"):
 * Coloca arriba las revisiones `Vencidas` y `Por Vencer` del turno activo
 * respetando la política al vencer (`Permitir entrega tardía` vs `Bloquear y escalar`).
 */
export const KioskUrgentPlanQueue: React.FC<KioskUrgentPlanQueueProps> = ({
  stations,
  plantShifts = [],
  onStartScheduledInspection,
}) => {
  const { repositories } = useEnterpriseContext();
  const [schedules, setSchedules] = useState<GroupAuditScheduleDto[]>([]);

  useEffect(() => {
    let active = true;
    repositories.iamOrg
      ?.getOverview()
      .then((res) => {
        if (active && res?.success) {
          setSchedules(res.group_audit_schedules || []);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [repositories]);

  const prioritized = useMemo(
    () => sortSchedulesByUrgency(schedules, plantShifts),
    [schedules, plantShifts]
  );

  if (prioritized.length === 0) return null;

  const urgentCount = prioritized.filter(
    (item) => item.evaluation.status === 'EXPIRED' || item.evaluation.status === 'DUE_SOON'
  ).length;

  return (
    <Card className="p-4 space-y-3 border-slate-200/90">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-extrabold text-slate-900">
            Agenda del Turno Activo · Prioridad por Vencimiento
          </h3>
          {urgentCount > 0 ? (
            <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200 text-[11px] font-extrabold">
              {urgentCount} {urgentCount === 1 ? 'revisión urgente' : 'revisiones urgentes'}
            </span>
          ) : (
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold">
              Sin atrasos en turno
            </span>
          )}
        </div>
        <span className="text-[11px] text-slate-500">
          Ordenado automáticamente: Vencidas → Por Vencer → Activas
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5">
        {prioritized.slice(0, 6).map(({ schedule, evaluation }) => {
          const mode: InspectionExecutionMode =
            schedule.plan_type === 'AUDITORIA' ? 'AUDITORIA' : 'VERIFICACION';
          const candidateAssetId =
            schedule.current_draw_asset_ids?.[0] ||
            stations.find(
              (s) =>
                (!schedule.plant_id || s.id_planta === schedule.plant_id) &&
                (schedule.all_plant ||
                  !schedule.assigned_zone_ids?.length ||
                  (s.org_node_id && schedule.assigned_zone_ids.includes(s.org_node_id)))
            )?.id_activo ||
            stations[0]?.id_activo ||
            '';

          const isExpired = evaluation.status === 'EXPIRED';
          const isDueSoon = evaluation.status === 'DUE_SOON';

          return (
            <div
              key={schedule.schedule_id}
              className={`rounded-xl border p-3 flex flex-col justify-between gap-2.5 text-xs ${
                isExpired
                  ? 'border-rose-300 bg-rose-50/60'
                  : isDueSoon
                    ? 'border-amber-300 bg-amber-50/60'
                    : 'border-slate-200 bg-slate-50/50'
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-1.5">
                  <span
                    className={`px-2 py-0.5 rounded-full border text-[10px] font-extrabold ${BADGE_STYLE[evaluation.status]}`}
                  >
                    {evaluation.label}
                  </span>
                  <span className="font-mono text-[10px] font-bold text-slate-700">
                    {evaluation.remainingLabel}
                  </span>
                </div>
                <div className="font-extrabold text-slate-900 leading-snug">{schedule.nombre}</div>
                <div className="text-[11px] text-slate-600">
                  {mode === 'AUDITORIA' ? 'Auditoría de Proceso' : 'Verificación Técnica'} ·{' '}
                  {evaluation.deadlineSummary}
                </div>
                {candidateAssetId && (
                  <div className="text-[10px] font-mono text-slate-500">
                    Siguiente estación: <strong className="text-slate-800">{candidateAssetId}</strong>
                  </div>
                )}
              </div>

              {!evaluation.canExecuteNow ? (
                <div className="rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-rose-800 text-center">
                  Ventana cerrada · Escalada al Supervisor
                </div>
              ) : (
                <button
                  type="button"
                  disabled={!candidateAssetId}
                  onClick={() => {
                    if (evaluation.wouldBeLate) {
                      toast.warning('Entrega tardía permitida', {
                        description:
                          'Esta revisión quedó fuera de tiempo y se registrará como "Completada fuera de tiempo".',
                      });
                    }
                    onStartScheduledInspection(
                      candidateAssetId,
                      mode,
                      schedule.schedule_id,
                      evaluation.wouldBeLate
                    );
                  }}
                  className={`w-full py-1.5 rounded-lg font-extrabold text-[11px] cursor-pointer transition disabled:opacity-40 ${
                    evaluation.wouldBeLate
                      ? 'bg-amber-600 hover:bg-amber-700 text-white'
                      : isDueSoon
                        ? 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                        : 'bg-[#0F4C81] hover:bg-[#0c3c66] text-white'
                  }`}
                >
                  {evaluation.wouldBeLate
                    ? 'Completar fuera de tiempo →'
                    : isDueSoon
                      ? 'Atender ahora (Por Vencer) →'
                      : 'Iniciar revisión →'}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
};
