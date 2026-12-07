import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type {
  CommercialDomainRulesDto,
  CorporateDomainRulesDto,
  SupportDomainRulesDto,
} from '../../core/types/domain';
import { Card, Switch } from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../shared/ui/EnterpriseSelect';
import { openRevisionLedgerDrawer } from '../../shared/ui/revision/RevisionHistoryPanel';

export interface DomainAreaRulesSubpanelProps {
  domain: 'COMMERCIAL' | 'SUPPORT' | 'CORPORATE';
  commercialRules?: CommercialDomainRulesDto;
  supportRules?: SupportDomainRulesDto;
  corporateRules?: CorporateDomainRulesDto;
  onSaved: () => Promise<void>;
}

export const DomainAreaRulesSubpanel: React.FC<DomainAreaRulesSubpanelProps> = ({
  domain,
  commercialRules,
  supportRules,
  corporateRules,
  onSaved,
}) => {
  const { repositories } = useEnterpriseContext();
  const [comDraft, setComDraft] = useState<CommercialDomainRulesDto | null>(commercialRules || null);
  const [supDraft, setSupDraft] = useState<SupportDomainRulesDto | null>(supportRules || null);
  const [corpDraft, setCorpDraft] = useState<CorporateDomainRulesDto | null>(corporateRules || null);
  const [newQuestion, setNewQuestion] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (commercialRules) setComDraft(commercialRules);
    if (supportRules) setSupDraft(supportRules);
    if (corporateRules) setCorpDraft(corporateRules);
  }, [commercialRules, supportRules, corporateRules]);

  const handleOpenHistory = () => {
    openRevisionLedgerDrawer({
      entityType: 'DOMAIN_AREA_CONFIG',
      entityId: `${domain}:MODULE_RULES`,
      entityLabel: `Reglas del Módulo (${domain === 'COMMERCIAL' ? 'Comercial' : domain === 'SUPPORT' ? 'Soporte' : 'Corporativo'})`,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const patch = domain === 'COMMERCIAL' ? comDraft : domain === 'SUPPORT' ? supDraft : corpDraft;
    if (!patch) return;
    setSaving(true);
    try {
      const res = await repositories.executive.saveDomainModuleRules(domain, patch);
      if (res?.success) {
        toast.success('Reglas del área guardadas y registradas en el Historial de Cambios');
        await onSaved();
      } else {
        toast.error(res?.error || 'No se pudieron guardar las reglas');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="p-5 space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            {domain === 'COMMERCIAL'
              ? 'Reglas Comerciales y Políticas de Venta'
              : domain === 'SUPPORT'
                ? 'Tiempos de Atención, Acceso Temporal y Guía de Solicitudes'
                : 'Metas Financieras, Márgenes y Alertas Ejecutivas'}
          </h3>
          <p className="text-xs text-slate-500">
            Ajusta las reglas operativas propias de tu área. Cada modificación queda registrada con comparativo Antes vs. Después.
          </p>
        </div>
        <button
          type="button"
          onClick={handleOpenHistory}
          className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 font-bold text-slate-700 cursor-pointer"
        >
          Ver Historial de Cambios
        </button>
      </div>

      <form onSubmit={handleSave} className="space-y-4">
        {domain === 'COMMERCIAL' && comDraft && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Días de prueba gratuita por defecto</label>
              <input
                type="number"
                min={1}
                max={90}
                value={comDraft.default_trial_days}
                onChange={(e) => setComDraft({ ...comDraft, default_trial_days: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Descuento máximo sin aprobación gerencial (%)</label>
              <input
                type="number"
                min={0}
                max={50}
                value={comDraft.max_discount_pct_without_approval}
                onChange={(e) => setComDraft({ ...comDraft, max_discount_pct_without_approval: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Flujo de alta de nuevos clientes</label>
              <EnterpriseSelect
                searchable={false}
                value={comDraft.onboarding_approval_flow}
                onChange={(v) =>
                  setComDraft({ ...comDraft, onboarding_approval_flow: v as CommercialDomainRulesDto['onboarding_approval_flow'] })
                }
                options={[
                  { value: 'AUTO_ACTIVATION', label: 'Activación automática inmediata al registrarse' },
                  { value: 'SALES_MANUAL_APPROVAL', label: 'Requiere aprobación manual del equipo de Ventas' },
                ]}
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Vigencia estándar de cotizaciones (días)</label>
              <input
                type="number"
                min={5}
                max={180}
                value={comDraft.quote_validity_days}
                onChange={(e) => setComDraft({ ...comDraft, quote_validity_days: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Avisar a Gerencia en cotizaciones mayores a (USD)</label>
              <input
                type="number"
                min={1000}
                step={500}
                value={comDraft.notify_manager_above_usd}
                onChange={(e) => setComDraft({ ...comDraft, notify_manager_above_usd: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
              />
            </div>
          </div>
        )}

        {domain === 'SUPPORT' && supDraft && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                <div className="font-bold text-slate-900">Tiempo límite de primera respuesta (minutos)</div>
                <div className="grid grid-cols-2 gap-2">
                  {(['CRITICA', 'ALTA', 'MEDIA', 'BAJA'] as const).map((prio) => (
                    <div key={`resp-${prio}`}>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">{prio}</label>
                      <input
                        type="number"
                        min={5}
                        value={supDraft.response_minutes_by_priority[prio]}
                        onChange={(e) =>
                          setSupDraft({
                            ...supDraft,
                            response_minutes_by_priority: {
                              ...supDraft.response_minutes_by_priority,
                              [prio]: Number(e.target.value),
                            },
                          })
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                <div className="font-bold text-slate-900">Tiempo límite de solución (horas)</div>
                <div className="grid grid-cols-2 gap-2">
                  {(['CRITICA', 'ALTA', 'MEDIA', 'BAJA'] as const).map((prio) => (
                    <div key={`sol-${prio}`}>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">{prio}</label>
                      <input
                        type="number"
                        min={1}
                        value={supDraft.resolution_hours_by_priority[prio]}
                        onChange={(e) =>
                          setSupDraft({
                            ...supDraft,
                            resolution_hours_by_priority: {
                              ...supDraft.resolution_hours_by_priority,
                              [prio]: Number(e.target.value),
                            },
                          })
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Duración máxima del Acceso Temporal Autorizado (horas)</label>
                <input
                  type="number"
                  min={1}
                  max={24}
                  value={supDraft.temp_remote_access_max_hours}
                  onChange={(e) => setSupDraft({ ...supDraft, temp_remote_access_max_hours: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Escalar automáticamente a especialista al consumir (% del tiempo)</label>
                <input
                  type="number"
                  min={30}
                  max={95}
                  value={supDraft.auto_escalate_threshold_pct}
                  onChange={(e) => setSupDraft({ ...supDraft, auto_escalate_threshold_pct: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-3.5 space-y-2">
              <div className="font-bold text-slate-900">Preguntas guía para el cliente al levantar una solicitud</div>
              <div className="space-y-1.5">
                {supDraft.guided_ticket_questions.map((q, idx) => (
                  <div key={`q-${idx}`} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 border border-slate-200 px-3 py-1.5">
                    <span>{idx + 1}. {q}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setSupDraft({
                          ...supDraft,
                          guided_ticket_questions: supDraft.guided_ticket_questions.filter((_, i) => i !== idx),
                        })
                      }
                      className="text-rose-600 font-bold cursor-pointer"
                    >
                      Quitar
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newQuestion}
                  onChange={(e) => setNewQuestion(e.target.value)}
                  placeholder="Agregar nueva pregunta guía..."
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newQuestion.trim()) return;
                    setSupDraft({
                      ...supDraft,
                      guided_ticket_questions: [...supDraft.guided_ticket_questions, newQuestion.trim()],
                    });
                    setNewQuestion('');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold cursor-pointer"
                >
                  + Agregar
                </button>
              </div>
            </div>
          </div>
        )}

        {domain === 'CORPORATE' && corpDraft && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Meta mensual de ingresos recurrentes (USD)</label>
              <input
                type="number"
                min={1000}
                step={1000}
                value={corpDraft.monthly_mrr_goal_usd}
                onChange={(e) => setCorpDraft({ ...corpDraft, monthly_mrr_goal_usd: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Margen mínimo esperado por proveedor (%)</label>
              <input
                type="number"
                min={1}
                max={90}
                value={corpDraft.min_supplier_margin_pct}
                onChange={(e) => setCorpDraft({ ...corpDraft, min_supplier_margin_pct: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Umbral de alerta de riesgo de cancelación (%)</label>
              <input
                type="number"
                min={1}
                max={50}
                value={corpDraft.churn_risk_alert_threshold_pct}
                onChange={(e) => setCorpDraft({ ...corpDraft, churn_risk_alert_threshold_pct: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Correo del Comité Ejecutivo para alertas</label>
              <input
                type="email"
                value={corpDraft.approval_committee_email}
                onChange={(e) => setCorpDraft({ ...corpDraft, approval_committee_email: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div className="md:col-span-2 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
              <div>
                <div className="font-bold text-slate-900">Alertas ejecutivas automáticas</div>
                <div className="text-[11px] text-slate-500">
                  Notifica al Comité cuando un proveedor baja del margen esperado o el avance mensual cae por debajo de la meta.
                </div>
              </div>
              <Switch
                checked={corpDraft.auto_executive_alerts_enabled}
                onChange={(v) => setCorpDraft({ ...corpDraft, auto_executive_alerts_enabled: v })}
              />
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="px-4 py-2 rounded-lg bg-[var(--token-brand-primary)] text-white font-bold cursor-pointer disabled:opacity-50"
        >
          {saving ? 'Guardando...' : 'Guardar Reglas del Módulo'}
        </button>
      </form>
    </Card>
  );
};
