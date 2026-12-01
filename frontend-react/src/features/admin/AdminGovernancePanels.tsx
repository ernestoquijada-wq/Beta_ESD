import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type {
  AdminDirectoryResponse,
  AiApiConfigResponse,
  AiLogEntryDto,
  AuditTrailEntryDto,
  CorporateRole,
  PlantShiftDto,
  WorkspacePlantCatalogItem,
} from '../../core/types/domain';
import { Card } from '../../shared/ui/EnterpriseDesignSystem';

const ASSIGNABLE_ROLES: CorporateRole[] = ['CLIENT_ADMIN', 'SUPERVISOR', 'TECNICO_CAPA', 'AUDITOR'];

export const UsersRbacPanel: React.FC<{ plants: WorkspacePlantCatalogItem[] }> = ({ plants }) => {
  const { repositories } = useEnterpriseContext();
  const [users, setUsers] = useState<AdminDirectoryResponse['usuarios']>([]);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [nombre, setNombre] = useState('');
  const [rol, setRol] = useState<CorporateRole>('AUDITOR');
  const [idPlanta, setIdPlanta] = useState('GLOBAL');
  const [saving, setSaving] = useState(false);

  const loadUsers = async () => {
    setLoading(true);
    try {
      const res = await repositories.admin.getDirectory();
      if (res?.success) setUsers(res.usuarios || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSaving(true);
    try {
      const res = await repositories.admin.saveUser({
        email: email.trim(),
        nombre: nombre.trim() || undefined,
        rol,
        id_planta: idPlanta,
        activo: true,
      });
      if (res?.success) {
        toast.success(res.message || 'Usuario RBAC guardado');
        setEmail('');
        setNombre('');
        await loadUsers();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <Card className="lg:col-span-5 p-4 space-y-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Alta / Edición de Usuario RBAC</h3>
          <p className="text-xs text-slate-500">Asigna rol operativo y alcance de planta (RLS).</p>
        </div>
        <form onSubmit={handleSave} className="space-y-3 text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1">Correo Corporativo *</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nombre.apellido@empresa.com"
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Nombre Completo</label>
            <input
              type="text"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Ej. Roberto Díaz"
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Rol RBAC</label>
              <select
                value={rol}
                onChange={(e) => setRol(e.target.value as CorporateRole)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-semibold"
              >
                {ASSIGNABLE_ROLES.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Planta Asignada</label>
              <select
                value={idPlanta}
                onChange={(e) => setIdPlanta(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-semibold"
              >
                <option value="GLOBAL">GLOBAL (Todas)</option>
                {plants.map((pl) => (
                  <option key={pl.id_planta} value={pl.id_planta}>{pl.nombre_planta}</option>
                ))}
              </select>
            </div>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full py-2 rounded-lg bg-[var(--token-brand-primary)] text-white font-bold cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Guardando...' : 'Guardar Usuario RBAC'}
          </button>
        </form>
      </Card>

      <Card className="lg:col-span-7 overflow-hidden">
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-700">
          Directorio Corporativo ({users.length} usuarios)
        </div>
        {loading ? (
          <div className="p-5 text-xs text-slate-500">Cargando directorio...</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {users.map((u) => (
              <div key={u.email} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 truncate">{u.nombre || u.email}</div>
                  <div className="text-[11px] text-slate-500 font-mono truncate">
                    {u.email} · {u.id_planta}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 font-mono text-[10px] font-bold text-slate-700">
                    {u.rol}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setEmail(u.email);
                      setNombre(u.nombre || '');
                      setRol(u.rol);
                      setIdPlanta(u.id_planta || 'GLOBAL');
                    }}
                    className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold cursor-pointer"
                  >
                    Editar
                  </button>
                  {repositories.admin.deleteUser && (
                    <button
                      type="button"
                      onClick={async () => {
                        if (!window.confirm(`¿Eliminar a ${u.email}?`)) return;
                        const res = await repositories.admin.deleteUser!(u.email);
                        if (res?.success) {
                          toast.success('Usuario eliminado');
                          await loadUsers();
                        }
                      }}
                      className="px-2 py-1 rounded border border-rose-200 text-rose-600 hover:bg-rose-50 text-[11px] font-semibold cursor-pointer"
                    >
                      Eliminar
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};

export const AuditTrailPanel: React.FC = () => {
  const { repositories } = useEnterpriseContext();
  const [logs, setLogs] = useState<AuditTrailEntryDto[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await repositories.admin.getAuditTrail?.();
      if (res?.success) setLogs(res.logs || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const visible = logs.filter((l) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return [l.modulo, l.accion, l.usuario, l.detalle].some((f) => String(f || '').toLowerCase().includes(q));
  });

  return (
    <Card className="overflow-hidden">
      <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-bold text-slate-800">Bitácora Inmutable ISO / Audit Trail ({visible.length})</div>
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar módulo, usuario o acción..."
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
          />
          <button type="button" onClick={load} className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs font-semibold cursor-pointer">
            Refrescar
          </button>
        </div>
      </div>
      {loading ? (
        <div className="p-5 text-xs text-slate-500">Cargando bitácora...</div>
      ) : visible.length === 0 ? (
        <div className="p-6 text-xs text-slate-500 text-center">Sin eventos registrados.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900 text-white">
              <tr>
                <th className="px-3 py-2">Fecha</th>
                <th className="px-3 py-2">Módulo</th>
                <th className="px-3 py-2">Acción</th>
                <th className="px-3 py-2">Usuario</th>
                <th className="px-3 py-2">Detalle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
              {visible.map((ev) => (
                <tr key={ev.id_evento} className="hover:bg-slate-50">
                  <td className="px-3 py-2 whitespace-nowrap">{String(ev.fecha).slice(0, 19).replace('T', ' ')}</td>
                  <td className="px-3 py-2 font-bold">{ev.modulo}</td>
                  <td className="px-3 py-2">{ev.accion}</td>
                  <td className="px-3 py-2">{ev.usuario}</td>
                  <td className="px-3 py-2">{ev.detalle}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
};

export const BrandingIdentityPanel: React.FC = () => {
  const { repositories, brandColor, setBrandColor, themeMode, setThemeMode, revalidateWorkspace } = useEnterpriseContext();
  const [companyName, setCompanyName] = useState('Plexus EPA Operations');
  const [color, setColor] = useState(brandColor || '#1e40af');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    repositories.admin.getBranding().then((res) => {
      if (res?.success && res.theme) {
        if (res.theme.nombre_empresa) setCompanyName(res.theme.nombre_empresa);
        if (res.theme.color_primario || res.theme.primario) setColor(res.theme.color_primario || res.theme.primario || '#1e40af');
      }
    }).catch(() => {});
  }, [repositories]);

  const presets = ['#1e40af', '#0f766e', '#047857', '#b91c1c', '#4338ca', '#1e293b'];

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await repositories.admin.saveBranding({
        nombre_empresa: companyName.trim(),
        primario: color,
        color_primario: color,
        ui: { color_primario: color, theme_mode: themeMode },
      });
      if (res?.success) {
        setBrandColor(color);
        toast.success('Identidad White-Label guardada');
        await revalidateWorkspace({ forceRefresh: true });
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="p-5 max-w-2xl space-y-4">
      <div>
        <h3 className="text-sm font-bold text-slate-900">Identidad Corporativa &amp; Tema (White-Label)</h3>
        <p className="text-xs text-slate-500">Personaliza tokens de marca, color primario y modo visual sin recargar.</p>
      </div>
      <form onSubmit={handleSave} className="space-y-4 text-xs">
        <div>
          <label className="block font-bold text-slate-700 mb-1">Nombre de Organización / Portal</label>
          <input
            type="text"
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 font-semibold"
          />
        </div>
        <div className="space-y-2">
          <label className="block font-bold text-slate-700">Color Primario Corporativo</label>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="color"
              value={color}
              onChange={(e) => {
                setColor(e.target.value);
                setBrandColor(e.target.value);
              }}
              className="w-12 h-9 rounded-lg border border-slate-300 p-0.5 cursor-pointer"
            />
            {presets.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => {
                  setColor(hex);
                  setBrandColor(hex);
                }}
                className="w-7 h-7 rounded-full border-2 border-white shadow cursor-pointer"
                style={{ backgroundColor: hex }}
                title={hex}
              />
            ))}
            <span className="font-mono text-slate-600">{color}</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-bold text-slate-700">Modo de Interfaz:</span>
          {(['light', 'dark'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setThemeMode(mode)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                themeMode === mode ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-300'
              }`}
            >
              {mode === 'light' ? 'Claro (Industrial)' : 'Oscuro'}
            </button>
          ))}
        </div>
        <button
          type="submit"
          disabled={saving}
          className="px-4 py-2 rounded-lg bg-[var(--token-brand-primary)] text-white font-bold cursor-pointer disabled:opacity-50"
        >
          {saving ? 'Guardando...' : 'Guardar Identidad y Tema'}
        </button>
      </form>
    </Card>
  );
};

export const AiSecurityVaultPanel: React.FC = () => {
  const { repositories } = useEnterpriseContext();
  const [apiStatus, setApiStatus] = useState<AiApiConfigResponse | null>(null);
  const [newKey, setNewKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [logs, setLogs] = useState<AiLogEntryDto[]>([]);
  const [stats, setStats] = useState<{ total: number; knowledgeGaps: number; positivos: number; neutrales: number; frustrados: number } | null>(null);

  const loadAll = async () => {
    const [cfg, ana] = await Promise.all([
      repositories.admin.getAiApiConfig?.().catch(() => null),
      repositories.admin.getCopilotAnalytics?.().catch(() => null),
    ]);
    if (cfg?.success) setApiStatus(cfg);
    if (ana?.success) {
      setLogs(ana.logs || []);
      setStats(ana.stats || null);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSaveKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKey.trim() || !repositories.admin.saveAiApiConfig) return;
    setSaving(true);
    try {
      const res = await repositories.admin.saveAiApiConfig(newKey.trim());
      if (res?.success) {
        toast.success('Gemini API Key guardada en bóveda local', {
          description: 'El Copiloto IA ahora usará Gemini en cascada con grounding en vivo.',
        });
        setNewKey('');
        await loadAll();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-6 p-4 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Bóveda Gemini API Key (Copiloto IA)</h3>
            <p className="text-xs text-slate-500">
              Conecta Google AI Studio para activar inferencia generativa en cascada (`gemini-2.5-flash` → `2.5-pro`). Sin llave, opera el motor local determinístico S20.20.
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs flex items-center justify-between">
            <span>Estado actual:</span>
            <span className={`font-mono font-bold ${apiStatus?.hasKey ? 'text-emerald-700' : 'text-amber-700'}`}>
              {apiStatus?.hasKey ? `Activa (${apiStatus.maskedKey} · ${apiStatus.source})` : 'Sin API Key (Modo Local S20.20)'}
            </span>
          </div>
          <form onSubmit={handleSaveKey} className="flex gap-2">
            <input
              type="password"
              value={newKey}
              onChange={(e) => setNewKey(e.target.value)}
              placeholder="AIzaSy..."
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
            />
            <button
              type="submit"
              disabled={saving || !newKey.trim()}
              className="px-4 py-2 rounded-lg bg-[var(--token-brand-primary)] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {saving ? '...' : 'Guardar Key'}
            </button>
          </form>
        </Card>

        <Card className="lg:col-span-6 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Analítica y Sentimiento del Copiloto</h3>
            <button type="button" onClick={loadAll} className="text-xs font-semibold text-[var(--token-brand-primary)] hover:underline cursor-pointer">
              Actualizar
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
              <div className="text-lg font-extrabold text-slate-900">{stats?.total ?? logs.length}</div>
              <div className="text-[10px] text-slate-500">Consultas</div>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5">
              <div className="text-lg font-extrabold text-emerald-700">{stats?.positivos ?? 0}</div>
              <div className="text-[10px] text-emerald-700">Positivo</div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-2.5">
              <div className="text-lg font-extrabold text-slate-700">{stats?.neutrales ?? 0}</div>
              <div className="text-[10px] text-slate-500">Neutral</div>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5">
              <div className="text-lg font-extrabold text-amber-700">{stats?.knowledgeGaps ?? 0}</div>
              <div className="text-[10px] text-amber-700">Knowledge Gaps</div>
            </div>
          </div>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-700">
          Historial de Conversaciones IA (DB_IA_Logs · últimos {logs.length})
        </div>
        {logs.length === 0 ? (
          <div className="p-6 text-xs text-slate-500 text-center">
            Aún no hay consultas registradas. Abre el botón <strong>Copiloto IA</strong> en la barra superior para probarlo.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {logs.map((l) => (
              <div key={l.id} className="px-4 py-3 text-xs space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">{l.pregunta}</span>
                  <div className="flex items-center gap-1.5 font-mono text-[10px]">
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">{l.modulo}</span>
                    <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-700">{l.tags}</span>
                    <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700">{l.sentimiento}</span>
                  </div>
                </div>
                <p className="text-slate-600 line-clamp-2">{l.respuesta}</p>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};

const IANA_TIMEZONES = [
  'America/Mexico_City',
  'America/Monterrey',
  'America/Tijuana',
  'America/Merida',
  'America/Chihuahua',
  'America/Cancun',
  'America/Chicago',
  'America/New_York',
  'America/Los_Angeles',
  'America/Bogota',
  'Europe/Madrid',
];

const WEEKDAYS_SHORT = [
  { id: 1, label: 'Lun' },
  { id: 2, label: 'Mar' },
  { id: 3, label: 'Mié' },
  { id: 4, label: 'Jue' },
  { id: 5, label: 'Vie' },
  { id: 6, label: 'Sáb' },
  { id: 0, label: 'Dom' },
];

export const PlantShiftsPanel: React.FC<{
  plants: WorkspacePlantCatalogItem[];
  onShiftsChanged?: () => Promise<void> | void;
}> = ({ plants, onShiftsChanged }) => {
  const { repositories } = useEnterpriseContext();
  const [selectedPlantId, setSelectedPlantId] = useState<string>(plants[0]?.id_planta || 'PLT-AZT-01');
  const [timezoneIana, setTimezoneIana] = useState<string>(
    plants[0]?.timezone_iana || 'America/Mexico_City'
  );
  const [shifts, setShifts] = useState<PlantShiftDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [editingId, setEditingId] = useState<string>('');
  const [codigo, setCodigo] = useState<string>('T1');
  const [nombre, setNombre] = useState<string>('Matutino');
  const [horaInicio, setHoraInicio] = useState<string>('06:00');
  const [horaFin, setHoraFin] = useState<string>('14:00');
  const [dias, setDias] = useState<number[]>([1, 2, 3, 4, 5, 6]);
  const [orden, setOrden] = useState<number>(1);
  const [activo, setActivo] = useState<boolean>(true);

  const loadShifts = async (plantId: string) => {
    setLoading(true);
    try {
      const res = await repositories.admin.getPlantShifts?.(plantId);
      if (res?.success) setShifts(res.turnos || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const pl = plants.find((p) => p.id_planta === selectedPlantId);
    if (pl?.timezone_iana) setTimezoneIana(pl.timezone_iana);
    loadShifts(selectedPlantId);
  }, [selectedPlantId, plants]);

  const crossesMidnight = horaFin <= horaInicio;

  const resetForm = () => {
    setEditingId('');
    const nextNum = shifts.length + 1;
    setCodigo(`T${nextNum}`);
    setNombre(`Turno ${nextNum}`);
    setHoraInicio('06:00');
    setHoraFin('14:00');
    setDias([1, 2, 3, 4, 5, 6]);
    setOrden(nextNum);
    setActivo(true);
  };

  const handleEditShift = (sh: PlantShiftDto) => {
    setEditingId(sh.id_turno);
    setCodigo(sh.codigo_turno);
    setNombre(sh.nombre_turno);
    setHoraInicio(sh.hora_inicio);
    setHoraFin(sh.hora_fin);
    setDias(sh.dias_operacion?.length ? sh.dias_operacion : [1, 2, 3, 4, 5, 6]);
    setOrden(sh.orden ?? 1);
    setActivo(sh.activo !== false);
  };

  const toggleDay = (dayId: number) => {
    setDias((prev) => (prev.includes(dayId) ? prev.filter((d) => d !== dayId) : [...prev, dayId]));
  };

  const handleSaveShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codigo.trim() || !nombre.trim()) return;
    setSaving(true);
    try {
      const res = await repositories.admin.savePlantShift?.({
        id_turno: editingId,
        id_planta: selectedPlantId,
        codigo_turno: codigo.trim().toUpperCase(),
        nombre_turno: nombre.trim(),
        hora_inicio: horaInicio,
        hora_fin: horaFin,
        cruza_medianoche: crossesMidnight,
        dias_operacion: dias.length > 0 ? dias : [1, 2, 3, 4, 5],
        orden,
        activo,
        timezone_iana: timezoneIana,
      });
      if (res?.success) {
        toast.success(res.message || 'Turno operativo guardado');
        resetForm();
        await loadShifts(selectedPlantId);
        await onShiftsChanged?.();
      } else {
        toast.error(res?.error || 'No se pudo guardar el turno');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteShift = async (idTurno: string) => {
    if (!window.confirm(`¿Eliminar el turno ${idTurno}?`)) return;
    const res = await repositories.admin.deletePlantShift?.(idTurno);
    if (res?.success) {
      toast.success('Turno eliminado');
      await loadShifts(selectedPlantId);
      await onShiftsChanged?.();
    }
  };

  return (
    <div className="space-y-4">
      <Card className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Turnos Operativos y Zona Horaria por Planta</h3>
          <p className="text-xs text-slate-500">
            Alimenta dinámicamente el cálculo de turno en Kiosco, las auditorías de inicio de turno, Piso en Vivo y el Heatmap BI.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={selectedPlantId}
            onChange={(e) => setSelectedPlantId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-bold text-slate-800"
          >
            {plants.map((pl) => (
              <option key={pl.id_planta} value={pl.id_planta}>
                {pl.nombre_planta}
              </option>
            ))}
          </select>
          <select
            value={timezoneIana}
            onChange={(e) => setTimezoneIana(e.target.value)}
            title="Zona horaria IANA de la planta"
            className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 font-mono text-xs text-slate-700"
          >
            {IANA_TIMEZONES.map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </select>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-5 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-slate-900">
              {editingId ? `Editando Turno (${codigo})` : 'Agregar Nuevo Turno'}
            </h4>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                Cancelar edición
              </button>
            )}
          </div>
          <form onSubmit={handleSaveShift} className="space-y-3 text-xs">
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Código *</label>
                <input
                  type="text"
                  required
                  value={codigo}
                  onChange={(e) => setCodigo(e.target.value.toUpperCase())}
                  placeholder="T1"
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono font-bold uppercase"
                />
              </div>
              <div className="col-span-2">
                <label className="block font-bold text-slate-700 mb-1">Nombre del Turno *</label>
                <input
                  type="text"
                  required
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="Ej. Matutino, Mixto, Nocturno"
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Hora Inicio *</label>
                <input
                  type="time"
                  required
                  value={horaInicio}
                  onChange={(e) => setHoraInicio(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Hora Fin *</label>
                <input
                  type="time"
                  required
                  value={horaFin}
                  onChange={(e) => setHoraFin(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Orden</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={orden}
                  onChange={(e) => setOrden(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono"
                />
              </div>
            </div>

            {crossesMidnight && (
              <div className="rounded-lg bg-indigo-50 border border-indigo-200 px-3 py-2 text-[11px] font-semibold text-indigo-800">
                Turno nocturno detectado: cruza la medianoche ({horaInicio} → {horaFin} del día siguiente).
              </div>
            )}

            <div>
              <label className="block font-bold text-slate-700 mb-1.5">Días de Operación</label>
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAYS_SHORT.map((d) => {
                  const selected = dias.includes(d.id);
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => toggleDay(d.id)}
                      className={`px-2.5 py-1 rounded-md border text-[11px] font-bold cursor-pointer transition ${
                        selected
                          ? 'bg-slate-900 border-slate-900 text-white'
                          : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {d.label}
                    </button>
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
              <span>Turno habilitado para operación y calendarización</span>
            </label>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 rounded-lg bg-[var(--token-brand-primary)] text-white font-bold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Guardando turno...' : editingId ? 'Actualizar Turno' : 'Guardar Turno Operativo'}
            </button>
          </form>
        </Card>

        <Card className="lg:col-span-7 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700">
              Turnos Configurados ({shifts.length}) · {timezoneIana}
            </span>
          </div>
          {loading ? (
            <div className="p-6 text-xs text-slate-500">Cargando turnos...</div>
          ) : shifts.length === 0 ? (
            <div className="p-6 text-xs text-slate-500 text-center">
              Sin turnos configurados para esta planta. Agrega al menos un turno a la izquierda.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {shifts.map((sh) => (
                <div key={sh.id_turno} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-mono font-extrabold text-[11px]">
                        {sh.codigo_turno}
                      </span>
                      <span className="font-bold text-slate-900">{sh.nombre_turno}</span>
                      <span className="px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-800 font-mono font-semibold text-[11px]">
                        {sh.hora_inicio} – {sh.hora_fin}
                      </span>
                      {sh.cruza_medianoche && (
                        <span className="px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10px] font-bold">
                          Nocturno (+1d)
                        </span>
                      )}
                      {!sh.activo && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px] font-bold">
                          Inactivo
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Días:{' '}
                      {WEEKDAYS_SHORT.filter((d) => (sh.dias_operacion || []).includes(d.id))
                        .map((d) => d.label)
                        .join(', ') || 'Todos'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleEditShift(sh)}
                      className="px-2.5 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-50 font-bold text-slate-700 cursor-pointer"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteShift(sh.id_turno)}
                      className="px-2.5 py-1 rounded-md border border-rose-200 bg-rose-50 hover:bg-rose-100 font-bold text-rose-700 cursor-pointer"
                    >
                      Eliminar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
