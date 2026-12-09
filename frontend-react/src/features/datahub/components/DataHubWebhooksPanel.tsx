import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../../core/context/EnterpriseProviders';
import type {
  TenantWebhookDto,
  WebhookAuthType,
  WebhookDeliveryLogDto,
  WebhookEventType,
} from '../../../core/types/domain';
import { Card } from '../../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../../shared/ui/EnterpriseSelect';

const WEBHOOK_EVENTS: Array<{ id: WebhookEventType; label: string; desc: string }> = [
  { id: 'audit.completed', label: 'audit.completed', desc: 'Al finalizar cualquier auditoría en Kiosco' },
  { id: 'audit.failed', label: 'audit.failed', desc: 'Cuando una lectura sale fuera de norma S20.20' },
  { id: 'capa.created', label: 'capa.created', desc: 'Al abrirse un nuevo ticket correctivo CAPA' },
  { id: 'capa.closed', label: 'capa.closed', desc: 'Al certificarse y cerrarse un ticket CAPA' },
  { id: 'predictive.alert', label: 'predictive.alert', desc: 'Cuando un activo entra en riesgo crítico log10' },
];

export const DataHubWebhooksPanel: React.FC = () => {
  const { repositories } = useEnterpriseContext();
  const [webhooks, setWebhooks] = useState<TenantWebhookDto[]>([]);
  const [deliveries, setDeliveries] = useState<WebhookDeliveryLogDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);

  // Formulario CRUD
  const [editingId, setEditingId] = useState<string>('');
  const [nombre, setNombre] = useState('');
  const [targetUrl, setTargetUrl] = useState('');
  const [authType, setAuthType] = useState<WebhookAuthType>('HMAC_SHA256');
  const [authHeader, setAuthHeader] = useState('X-ESD-Signature-256');
  const [authSecret, setAuthSecret] = useState('');
  const [events, setEvents] = useState<WebhookEventType[]>(['audit.completed', 'audit.failed', 'capa.created']);
  const [activo, setActivo] = useState(true);

  const loadWebhooks = async () => {
    setLoading(true);
    try {
      const res = await repositories.datahub.getWebhooks?.();
      if (res?.success) {
        setWebhooks(res.webhooks || []);
        setDeliveries(res.deliveries || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWebhooks();
  }, []);

  const resetForm = () => {
    setEditingId('');
    setNombre('');
    setTargetUrl('');
    setAuthType('HMAC_SHA256');
    setAuthHeader('X-ESD-Signature-256');
    setAuthSecret('');
    setEvents(['audit.completed', 'audit.failed', 'capa.created']);
    setActivo(true);
  };

  const toggleEvent = (ev: WebhookEventType) => {
    setEvents((prev) => (prev.includes(ev) ? prev.filter((e) => e !== ev) : [...prev, ev]));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombre.trim() || !targetUrl.trim()) return;
    if (events.length === 0) {
      toast.error('Selecciona al menos un evento operativo');
      return;
    }
    setSaving(true);
    try {
      const res = await repositories.datahub.saveWebhook?.({
        id_webhook: editingId || undefined,
        nombre: nombre.trim(),
        target_url: targetUrl.trim(),
        auth_type: authType,
        auth_header_name: authHeader.trim() || undefined,
        auth_secret: authSecret.trim() || undefined,
        subscribed_events: events,
        activo,
      });
      if (res?.success) {
        toast.success(res.message || 'Webhook guardado');
        resetForm();
        await loadWebhooks();
      } else {
        toast.error(res?.error || 'No se pudo guardar el Webhook');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (idWebhook: string) => {
    setTestingId(idWebhook);
    try {
      const res = await repositories.datahub.testWebhook?.(idWebhook);
      if (res?.success && res.delivery) {
        const ok = res.delivery.delivery_status === 'SUCCESS';
        toast[ok ? 'success' : 'error'](
          ok
            ? `Test Webhook OK (HTTP ${res.delivery.http_status} · ${res.delivery.latency_ms} ms)`
            : `Test Webhook falló: ${res.delivery.error_message || `HTTP ${res.delivery.http_status}`}`
        );
        await loadWebhooks();
      } else {
        toast.error(res?.error || 'Error ejecutando prueba');
      }
    } finally {
      setTestingId(null);
    }
  };

  const handleDelete = async (idWebhook: string) => {
    if (!window.confirm('¿Eliminar esta conexión Webhook?')) return;
    const res = await repositories.datahub.deleteWebhook?.(idWebhook);
    if (res?.success) {
      toast.success('Webhook eliminado');
      await loadWebhooks();
    }
  };

  const handleEdit = (wh: TenantWebhookDto) => {
    setEditingId(wh.id_webhook);
    setNombre(wh.nombre);
    setTargetUrl(wh.target_url);
    setAuthType(wh.auth_type);
    setAuthHeader(wh.auth_header_name || 'X-ESD-Signature-256');
    setAuthSecret('');
    setEvents(wh.subscribed_events);
    setActivo(wh.activo);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Formulario Alta/Edición de Webhook */}
        <Card className="lg:col-span-5 p-4 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                {editingId ? 'Editar Conexión Webhook' : 'Nueva Conexión Webhook (Saliente)'}
              </h3>
              <p className="text-[11px] text-slate-500">
                Push JSON en tiempo real hacia ERP, MES, Slack, Teams o Power Automate.
              </p>
            </div>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                Cancelar
              </button>
            )}
          </div>

          <form onSubmit={handleSave} className="space-y-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Nombre de la Conexión *</label>
              <input
                type="text"
                required
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="Ej. ERP SAP · Alertas CAPA Planta Guadalajara"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">URL Destino (HTTPS obligatorio) *</label>
              <input
                type="url"
                required
                value={targetUrl}
                onChange={(e) => setTargetUrl(e.target.value)}
                placeholder="https://api.example.com/v1/esd-events"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-[11px]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Autenticación</label>
                <EnterpriseSelect
                  searchable={false}
                  value={authType}
                  onChange={(raw) => {
                    const next = raw as WebhookAuthType;
                    setAuthType(next);
                    if (next === 'HMAC_SHA256') setAuthHeader('X-ESD-Signature-256');
                    else if (next === 'BEARER') setAuthHeader('Authorization');
                    else if (next === 'API_KEY') setAuthHeader('X-API-Key');
                  }}
                  options={[
                    { value: 'HMAC_SHA256', label: 'Firma HMAC-SHA256', badge: 'REC', badgeTone: 'emerald' },
                    { value: 'BEARER', label: 'Bearer Token' },
                    { value: 'API_KEY', label: 'Header X-API-Key' },
                    { value: 'NONE', label: 'Sin autenticación', badgeTone: 'amber' },
                  ]}
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Cabecera HTTP</label>
                <input
                  type="text"
                  disabled={authType === 'NONE'}
                  value={authHeader}
                  onChange={(e) => setAuthHeader(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono text-[11px] disabled:bg-slate-100"
                />
              </div>
            </div>

            {authType !== 'NONE' && (
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Secreto / Token {editingId ? '(dejar vacío para mantener el actual)' : ''}
                </label>
                <input
                  type="password"
                  value={authSecret}
                  onChange={(e) => setAuthSecret(e.target.value)}
                  placeholder="whsec_... o token secreto"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-[11px]"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block font-bold text-slate-700">Eventos Suscritos</label>
              <div className="space-y-1.5">
                {WEBHOOK_EVENTS.map((ev) => {
                  const checked = events.includes(ev.id);
                  return (
                    <label
                      key={ev.id}
                      className={`flex items-start gap-2 rounded-lg border p-2 cursor-pointer transition ${
                        checked ? 'border-blue-300 bg-blue-50/50' : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleEvent(ev.id)}
                        className="mt-0.5 rounded border-slate-300"
                      />
                      <div className="min-w-0">
                        <span className="font-mono font-bold text-slate-900 block">{ev.label}</span>
                        <span className="text-[10px] text-slate-500">{ev.desc}</span>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={activo}
                onChange={(e) => setActivo(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Conexión activa para disparo automático</span>
            </label>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 rounded-lg bg-[var(--token-brand-primary)] hover:opacity-95 text-white font-bold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Guardando Webhook...' : editingId ? 'Actualizar Conexión' : 'Registrar Conexión Webhook'}
            </button>
          </form>
        </Card>

        {/* Lista de Webhooks Registrados + Botón Probar */}
        <Card className="lg:col-span-7 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <span className="text-xs font-extrabold text-slate-800">
              Endpoints Salientes Configurados ({webhooks.length})
            </span>
            <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold">
              Aislamiento RLS · HTTPS + SSRF Guard
            </span>
          </div>

          {loading ? (
            <div className="p-6 text-xs text-slate-500">Cargando conexiones Webhook...</div>
          ) : webhooks.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 space-y-1">
              <p className="font-bold text-slate-700">Sin conexiones Webhook registradas</p>
              <p>Registra una URL HTTPS a la izquierda para recibir eventos JSON de Kiosco, CAPA y deriva log10.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {webhooks.map((wh) => (
                <div key={wh.id_webhook} className="p-4 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-extrabold text-slate-900">{wh.nombre}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            wh.activo
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                              : 'bg-slate-100 border-slate-200 text-slate-500'
                          }`}
                        >
                          {wh.activo ? 'ACTIVO' : 'PAUSADO'}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[10px] font-bold">
                          {wh.auth_type} {wh.auth_secret_masked ? `(${wh.auth_secret_masked})` : ''}
                        </span>
                      </div>
                      <p className="font-mono text-[11px] text-slate-600 truncate mt-0.5">{wh.target_url}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={testingId === wh.id_webhook}
                        onClick={() => handleTest(wh.id_webhook)}
                        className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                      >
                        {testingId === wh.id_webhook ? 'Enviando...' : 'Probar Webhook'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEdit(wh)}
                        className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-bold cursor-pointer"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(wh.id_webhook)}
                        className="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold cursor-pointer"
                      >
                        Eliminar
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {wh.subscribed_events.map((ev) => (
                      <span
                        key={ev}
                        className="px-2 py-0.5 rounded-md bg-blue-50 border border-blue-200 text-blue-800 font-mono text-[10px] font-bold"
                      >
                        {ev}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Registro Reciente de Entregas */}
      <Card className="overflow-hidden">
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
          <span className="font-extrabold text-slate-800">
            Registro Reciente de Entregas Webhook ({deliveries.length})
          </span>
          <span className="text-[11px] text-slate-500">HTTP Status · Latencia · Firma HMAC · Reintentos</span>
        </div>
        {deliveries.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            Aún no hay entregas registradas. Usa <strong>Probar Webhook</strong> o ejecuta una auditoría en Kiosco.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[10px] uppercase text-slate-500 font-bold">
                  <th className="px-3.5 py-2">Fecha</th>
                  <th className="px-3.5 py-2">Conexión</th>
                  <th className="px-3.5 py-2">Evento</th>
                  <th className="px-3.5 py-2">Estado HTTP</th>
                  <th className="px-3.5 py-2">Latencia</th>
                  <th className="px-3.5 py-2">Firma / Detalle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {deliveries.map((d) => {
                  const ok = d.delivery_status === 'SUCCESS';
                  return (
                    <tr key={d.id_delivery} className="hover:bg-slate-50">
                      <td className="px-3.5 py-2 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {d.delivered_at.slice(0, 19).replace('T', ' ')}
                      </td>
                      <td className="px-3.5 py-2 font-bold text-slate-800">
                        {d.webhook_nombre || d.id_webhook}
                      </td>
                      <td className="px-3.5 py-2 font-mono text-[11px] text-blue-700 font-bold">
                        {d.event_type}
                        {d.is_test && (
                          <span className="ml-1.5 px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 text-[9px]">
                            TEST
                          </span>
                        )}
                      </td>
                      <td className="px-3.5 py-2 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-extrabold border ${
                            ok
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                              : 'bg-rose-50 border-rose-200 text-rose-700'
                          }`}
                        >
                          {ok ? `${d.http_status || 200} OK` : `${d.http_status || 'ERR'} FAIL`} (Intento {d.attempt_number})
                        </span>
                      </td>
                      <td className="px-3.5 py-2 font-mono text-[11px] text-slate-600">
                        {d.latency_ms} ms
                      </td>
                      <td className="px-3.5 py-2 text-[11px] text-slate-600 max-w-xs truncate">
                        {d.error_message || d.signature_preview || 'Entregado'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};
