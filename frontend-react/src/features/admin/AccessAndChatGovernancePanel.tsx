import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type {
  AuthAccessGovernancePolicyDto,
  ChatWebhookConnectorDto,
  TenantIamUserDto,
  UnassignedCorporateUserPolicyMode,
} from '../../core/types/domain';
import { BrandIcon, Card, Switch } from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../shared/ui/EnterpriseSelect';

export const AccessAndChatGovernancePanel: React.FC<{
  section?: 'ALL' | 'ACTIVATION_PASS' | 'IT_ONLY';
}> = ({ section = 'ALL' }) => {
  const { repositories } = useEnterpriseContext();
  const [policy, setPolicy] = useState<AuthAccessGovernancePolicyDto | null>(null);
  const [connectors, setConnectors] = useState<ChatWebhookConnectorDto[]>([]);
  const [users, setUsers] = useState<TenantIamUserDto[]>([]);
  const [selectedEmp, setSelectedEmp] = useState('');
  const [generatedPass, setGeneratedPass] = useState<{
    employee_number: string;
    code: string;
    qrPayload: string;
    expiresAt: string;
  } | null>(null);
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [savingConnectors, setSavingConnectors] = useState(false);

  const loadAll = async () => {
    const [polRes, connRes, orgRes] = await Promise.all([
      repositories.accessChat.getAccessGovernancePolicy().catch(() => null),
      repositories.accessChat.getChatConnectorsConfig().catch(() => null),
      repositories.iamOrg.getOverview().catch(() => null),
    ]);
    if (polRes?.success && polRes.policy) setPolicy(polRes.policy);
    if (connRes?.success && connRes.config) setConnectors(connRes.config.connectors || []);
    if (orgRes?.success) {
      const list = orgRes.iam_users || [];
      setUsers(list);
      if (!selectedEmp && list[0]) setSelectedEmp(list[0].employee_number);
    }
  };

  useEffect(() => {
    loadAll();
  }, [repositories]);

  const handleSavePolicy = async () => {
    if (!policy) return;
    setSavingPolicy(true);
    try {
      const res = await repositories.accessChat.saveAccessGovernancePolicy(policy);
      if (res?.success && res.policy) {
        setPolicy(res.policy);
        toast.success('Política de inicio de sesión y usuarios sin perfil guardada');
      }
    } finally {
      setSavingPolicy(false);
    }
  };

  const handleGeneratePass = async () => {
    if (!selectedEmp) return;
    const res = await repositories.iamOrg.issueEmployeeOnboardingToken(selectedEmp, 72);
    if (res?.success && res.onboarding_token) {
      setGeneratedPass({
        employee_number: selectedEmp,
        code: res.onboarding_token,
        qrPayload: res.qr_activation_payload || res.onboarding_token,
        expiresAt: res.expires_at || '',
      });
      toast.success(`Pase de Activación generado para ${selectedEmp}`);
    } else {
      toast.error(res?.error || 'No se pudo generar el Pase de Activación.');
    }
  };

  const handleCopyWhatsAppPass = () => {
    if (!generatedPass) return;
    const text = `Hola, aquí tienes tu Pase de Activación sin correo:\nNúmero de Empleado: ${generatedPass.employee_number}\nCódigo corto: ${generatedPass.code}\nÚsalo en "Usar Pase de Activación" para crear tu contraseña y activar tu huella/FaceID.`;
    navigator.clipboard?.writeText(text).catch(() => {});
    toast.success('Mensaje del Pase de Activación copiado para compartir por WhatsApp');
  };

  const updateConnector = (
    provider: ChatWebhookConnectorDto['provider'],
    patch: Partial<ChatWebhookConnectorDto>
  ) => {
    setConnectors((prev) =>
      prev.map((c) => (c.provider === provider ? { ...c, ...patch } : c))
    );
  };

  const handleSaveConnectors = async () => {
    setSavingConnectors(true);
    try {
      const res = await repositories.accessChat.saveChatConnectorsConfig({ connectors });
      if (res?.success && res.config) {
        setConnectors(res.config.connectors || []);
        toast.success('Conectores de Google Chat y Microsoft Teams guardados');
      }
    } finally {
      setSavingConnectors(false);
    }
  };

  const handleTestConnector = async (provider: ChatWebhookConnectorDto['provider']) => {
    const res = await repositories.accessChat.testChatConnectorWebhook(provider);
    if (res?.success) {
      toast.success(res.message || 'Mensaje de prueba enviado');
      if (res.config) setConnectors(res.config.connectors || []);
    } else {
      toast.error(res?.error || 'No se pudo enviar el mensaje de prueba.');
    }
  };

  const showItPolicy = section === 'ALL' || section === 'IT_ONLY';
  const showActivationPass = section === 'ALL' || section === 'ACTIVATION_PASS';
  const showChatConnectors = section === 'ALL' || section === 'IT_ONLY';

  return (
    <div className="space-y-4">
      {/* 1. Política de Acceso Silencioso y Usuarios Corporativos Sin Perfil Asignado */}
      {showItPolicy && policy && (
        <Card className="p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Inicio de Sesión Automático y Usuarios Sin Perfil Asignado
              </h3>
              <p className="text-xs text-slate-500">
                Define qué sucede cuando un colaborador entra con Microsoft o Google antes de tener un Perfil de Permisos asignado.
              </p>
            </div>
            <button
              type="button"
              disabled={savingPolicy}
              onClick={handleSavePolicy}
              className="px-3.5 py-1.5 rounded-lg bg-[var(--token-brand-primary)] text-white font-bold cursor-pointer disabled:opacity-50"
            >
              {savingPolicy ? 'Guardando...' : 'Guardar política'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {(
              [
                {
                  mode: 'WELCOME_BASIC_ACCESS' as UnassignedCorporateUserPolicyMode,
                  badge: 'Recomendado',
                  title: 'Modo Bienvenida / Acceso Básico',
                  desc: 'Permite entrar en Solo Consulta y Reporte Rápido de Fallas, muestra un aviso amable y notifica al Administrador para asignar su Perfil de Permisos en 1 clic.',
                },
                {
                  mode: 'GUIDED_WAITING_ROOM' as UnassignedCorporateUserPolicyMode,
                  badge: 'Estricto',
                  title: 'Modo Sala de Espera Guiada',
                  desc: 'Muestra una pantalla clara donde el colaborador elige su Planta y Área, envía su solicitud a Bajas y Cambios Pendientes y puede escribir al Administrador.',
                },
              ] as const
            ).map((opt) => {
              const active = policy.unassigned_role_mode === opt.mode;
              return (
                <button
                  key={opt.mode}
                  type="button"
                  onClick={() => setPolicy({ ...policy, unassigned_role_mode: opt.mode })}
                  className={`text-left rounded-xl border p-3.5 transition cursor-pointer ${
                    active
                      ? 'border-sky-600 bg-sky-50/70 ring-2 ring-sky-200'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded-full bg-slate-900 text-white text-[10px] font-bold">
                      {opt.badge}
                    </span>
                    {active && <span className="text-sky-700 font-bold text-[11px]">Activo</span>}
                  </div>
                  <div className="font-bold text-slate-900 mt-1.5">{opt.title}</div>
                  <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">{opt.desc}</p>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="font-bold text-slate-800">Inicio automático en equipos de empresa</div>
                <div className="text-[11px] text-slate-500">Mantiene sesión durante el turno laboral</div>
              </div>
              <Switch
                checked={policy.silent_sso_enabled}
                onChange={() =>
                  setPolicy({ ...policy, silent_sso_enabled: !policy.silent_sso_enabled })
                }
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="font-bold text-slate-800">Auto-registro de personal nuevo</div>
                <div className="text-[11px] text-slate-500">Formulario simple de 3 campos en piso</div>
              </div>
              <Switch
                checked={policy.allow_self_registration}
                onChange={() =>
                  setPolicy({ ...policy, allow_self_registration: !policy.allow_self_registration })
                }
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="font-bold text-slate-800">Cambio de PIN temporal al primer ingreso</div>
                <div className="text-[11px] text-slate-500">Guía a definir PIN personal de 4 dígitos</div>
              </div>
              <Switch
                checked={policy.require_pin_change_on_temp_pin}
                onChange={() =>
                  setPolicy({
                    ...policy,
                    require_pin_change_on_temp_pin: !policy.require_pin_change_on_temp_pin,
                  })
                }
              />
            </div>
          </div>
        </Card>
      )}

      {/* 2. Generador de Pase de Activación Sin Correo (QR + Código Corto) */}
      {showActivationPass && (
      <Card className="p-5 space-y-3 text-xs">
        <div className="border-b border-slate-200 pb-2.5">
          <h3 className="text-sm font-bold text-slate-900">
            Pase de Activación Sin Correo (Supervisores y Líderes de Turno)
          </h3>
          <p className="text-xs text-slate-500">
            Genera un código corto y QR compartible por WhatsApp o impreso para que un colaborador active su cuenta y huella/FaceID usando solo su Número de Empleado.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-2.5">
          <div className="min-w-[240px] flex-1">
            <label className="block font-bold text-slate-700 mb-1">Colaborador</label>
            <EnterpriseSelect
              value={selectedEmp}
              onChange={setSelectedEmp}
              searchable
              options={users.map((u) => ({
                value: u.employee_number,
                label: `${u.employee_number} · ${u.nombre}`,
                meta: u.email || 'Sin correo electrónico',
              }))}
            />
          </div>
          <button
            type="button"
            onClick={handleGeneratePass}
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer"
          >
            Generar Pase de Activación
          </button>
        </div>

        {generatedPass && (
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="font-bold text-indigo-950">
                Pase listo para {generatedPass.employee_number}
              </div>
              <div className="text-xs">
                Código corto:{' '}
                <strong className="font-mono text-sm px-2 py-0.5 rounded bg-white border border-indigo-200 text-indigo-900">
                  {generatedPass.code}
                </strong>
              </div>
              <div className="text-[11px] font-mono text-indigo-800 break-all">
                QR: {generatedPass.qrPayload}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyWhatsAppPass}
                className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
              >
                Copiar para WhatsApp
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3 py-1.5 rounded-lg border border-indigo-300 bg-white hover:bg-indigo-50 text-indigo-900 text-xs font-bold cursor-pointer"
              >
                Imprimir Pase
              </button>
            </div>
          </div>
        )}
      </Card>
      )}

      {/* 3. Conector Opcional con Google Chat / Microsoft Teams */}
      {showChatConnectors && (
      <Card className="p-5 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Conector Opcional con Google Chat y Microsoft Teams
            </h3>
            <p className="text-xs text-slate-500">
              Recibe también en tu canal corporativo alertas de nuevas solicitudes de acceso, mensajes de usuarios sin perfil y fallas críticas con enlace para aprobar en 1 clic.
            </p>
          </div>
          <button
            type="button"
            disabled={savingConnectors}
            onClick={handleSaveConnectors}
            className="px-3.5 py-1.5 rounded-lg bg-[var(--token-brand-primary)] text-white font-bold cursor-pointer disabled:opacity-50"
          >
            {savingConnectors ? 'Guardando...' : 'Guardar conectores'}
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {connectors.map((conn) => {
            const label = conn.provider === 'GOOGLE_CHAT' ? 'Google Chat' : 'Microsoft Teams';
            return (
              <div
                key={conn.provider}
                className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <BrandIcon
                      name={conn.provider === 'GOOGLE_CHAT' ? 'globe' : 'shieldCheck'}
                      size={16}
                      className="text-[var(--token-brand-primary)]"
                    />
                    <span className="font-bold text-slate-900">{label}</span>
                  </div>
                  <Switch
                    checked={conn.enabled}
                    onChange={() => updateConnector(conn.provider, { enabled: !conn.enabled })}
                  />
                </div>

                <div className="space-y-2">
                  <input
                    type="text"
                    value={conn.channel_name}
                    onChange={(e) =>
                      updateConnector(conn.provider, { channel_name: e.target.value })
                    }
                    placeholder="Nombre del canal (ej. Alertas Planta Guadalajara)"
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                  />
                  <input
                    type="url"
                    value={conn.webhook_url}
                    onChange={(e) =>
                      updateConnector(conn.provider, { webhook_url: e.target.value })
                    }
                    placeholder={
                      conn.provider === 'GOOGLE_CHAT'
                        ? 'https://chat.googleapis.com/v1/spaces/...'
                        : 'https://outlook.office.com/webhook/...'
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-[11px]"
                  />
                </div>

                <div className="space-y-1.5 text-[11px] text-slate-700">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={conn.notify_access_requests}
                      onChange={(e) =>
                        updateConnector(conn.provider, {
                          notify_access_requests: e.target.checked,
                        })
                      }
                    />
                    <span>Nuevas solicitudes de acceso (con botón de aprobación)</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={conn.notify_unassigned_messages}
                      onChange={(e) =>
                        updateConnector(conn.provider, {
                          notify_unassigned_messages: e.target.checked,
                        })
                      }
                    />
                    <span>Mensajes de colaboradores sin Perfil de Permisos</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={conn.notify_critical_failures}
                      onChange={(e) =>
                        updateConnector(conn.provider, {
                          notify_critical_failures: e.target.checked,
                        })
                      }
                    />
                    <span>Fallas críticas registradas en piso</span>
                  </label>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                  <span className="text-[10px] text-slate-500">
                    {conn.last_delivery_status === 'OK'
                      ? 'Último envío: Exitoso'
                      : conn.last_delivery_status === 'ERROR'
                        ? 'Último envío: Revisa la dirección'
                        : 'Sin envíos recientes'}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleTestConnector(conn.provider)}
                    className="px-3 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 font-bold text-[11px] cursor-pointer"
                  >
                    Probar envío
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </Card>
      )}
    </div>
  );
};
