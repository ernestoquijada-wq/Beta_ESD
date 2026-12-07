import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  BrandIcon,
  Card,
  DrawerDialog,
  KpiGrid,
  MetricCard,
  ModuleCollectionHeader,
} from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect, type EnterpriseSelectOption } from '../../shared/ui/EnterpriseSelect';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type {
  SopDocumentDto,
  SopDocumentFormat,
  WorkspacePlantCatalogItem,
} from '../../core/types/domain';
import { chunkSopDocumentText } from '../../../../src/domain/services/SopIngestionService';
import { resolveVaultUrl } from '../../core/config/viteEnv';

export interface SopLibraryViewProps {
  plants: WorkspacePlantCatalogItem[];
  canManage: boolean;
}

const FORMAT_OPTIONS: EnterpriseSelectOption[] = [
  { value: 'MARKDOWN', label: 'Markdown (.md)', description: 'Instrucciones técnicas con secciones ## / §', badge: 'MD', badgeTone: 'blue' },
  { value: 'PDF', label: 'Documento PDF (.pdf)', description: 'SOP oficial controlado exportado desde QMS', badge: 'PDF', badgeTone: 'rose' },
  { value: 'DOCX', label: 'Word corporativo (.docx)', description: 'Work Instruction en formato Word', badge: 'DOCX', badgeTone: 'blue' },
  { value: 'TEXT', label: 'Texto estructurado (.txt)', description: 'Procedimiento plano indexable por secciones', badge: 'TXT', badgeTone: 'slate' },
];

const EQUIPMENT_CATEGORY_OPTIONS: EnterpriseSelectOption[] = [
  { value: 'ALL', label: 'Todas las categorías ESD', description: 'Aplica de forma transversal a toda la planta', badge: 'GLOBAL', badgeTone: 'slate' },
  { value: 'IONIZADOR', label: 'Ionizadores de Aire (STM3.1)', description: 'Balance de voltaje, decay time y emisores', badge: 'ION', badgeTone: 'blue' },
  { value: 'TAPETE', label: 'Superficies y Tapetes ESD (S4.1)', description: 'Resistencia RTG/RTT y puesta a tierra', badge: 'MAT', badgeTone: 'emerald' },
  { value: 'MESA_EPA', label: 'Mesas y Estaciones EPA', description: 'Puesta a tierra común y verificación', badge: 'EPA', badgeTone: 'emerald' },
  { value: 'PISO_CONDUCTIVO', label: 'Pisos Conductivos / Disipativos (STM7.1)', description: 'Resistencia de piso y calzado', badge: 'FLR', badgeTone: 'slate' },
  { value: 'PULSERA', label: 'Pulseras y Calzado ESD (S1.1 / STM9.1)', description: 'Verificación diaria de personal', badge: 'PER', badgeTone: 'amber' },
  { value: 'CAUTIN', label: 'Cautines y Herramienta SMT', description: 'Voltaje de punta y resistencia a tierra', badge: 'SMT', badgeTone: 'amber' },
  { value: 'CARRITO', label: 'Carros y Mobiliario EPA', description: 'Ruedas conductivas y cadena de descarga', badge: 'LOG', badgeTone: 'slate' },
  { value: 'STENCIL', label: 'Stencils y Marcos SMT', description: 'Racks conductivos y continuidad', badge: 'STN', badgeTone: 'blue' },
  { value: 'LUPA', label: 'Lupas y Óptica de Inspección', description: 'Recubrimiento antiestático y aterrizamiento', badge: 'OPT', badgeTone: 'slate' },
  { value: 'OTRO', label: 'Otros Equipos / Empaque S541', description: 'Procedimientos complementarios de planta', badge: 'GEN', badgeTone: 'slate' },
];

const FORMAT_BADGE_CLASS: Record<SopDocumentFormat, string> = {
  PDF: 'bg-rose-50 text-rose-700 border-rose-200',
  DOCX: 'bg-sky-50 text-sky-700 border-sky-200',
  MARKDOWN: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  TEXT: 'bg-slate-100 text-slate-700 border-slate-200',
};

type SopLifecycleStatus = 'BORRADOR' | 'EN_REVISION' | 'APROBADO' | 'OBSOLETO';

const LIFECYCLE_BADGE_CLASS: Record<SopLifecycleStatus, string> = {
  BORRADOR: 'bg-slate-100 text-slate-700 border-slate-200',
  EN_REVISION: 'bg-amber-50 text-amber-800 border-amber-200',
  APROBADO: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  OBSOLETO: 'bg-rose-50 text-rose-700 border-rose-200',
};

const LIFECYCLE_OPTIONS: EnterpriseSelectOption[] = [
  { value: 'APROBADO', label: 'Aprobado (Vigente N1)', badge: 'OK', badgeTone: 'emerald' },
  { value: 'BORRADOR', label: 'Borrador interno', badge: 'DRAFT', badgeTone: 'slate' },
  { value: 'EN_REVISION', label: 'En revisión de Ingeniería', badge: 'REV', badgeTone: 'amber' },
];

const SOP_TEMPLATES: Record<'EPA' | 'IONIZER' | 'CHANGE', { label: string; content: string }> = {
  EPA: {
    label: 'Instrucción EPA S4.1',
    content: `§1.0 Propósito y Alcance
Establecer los límites de verificación y acciones correctivas para estaciones EPA conforme a ANSI/ESD S20.20 y STM4.1.

§2.0 Procedimiento de Verificación
1. Verificar conexión mecánica al Punto Común de Tierra (EBP) y ausencia de contaminantes químicos en tapete.
2. Ejecutar medición RTG y RTT con megaóhmetro calibrado (10 V / 100 V) y registrar en formato científico (M × 10^n Ω).
3. Si el valor excede 1.0 × 10^9 Ω, abrir Work Item CAPA y etiquetar estación fuera de servicio.

§3.0 Criterio de Liberación Post-Reparación
Solo se libera el activo tras confirmar lectura RTG ≤ 1.0 × 10^9 Ω con evidencia fotográfica y firma MFA.`,
  },
  IONIZER: {
    label: 'Plan Control Ionizador STM3.1',
    content: `§1.0 Alcance Ionizadores de Barra / Ventilador
Aplica a todos los ionizadores instalados en líneas SMT y ensamble sensible HBM Clase 0/1A.

§2.0 Límites de Control Interno (ANSI/ESD STM3.1)
1. Balance de voltaje (Offset Voltage): límite normativo ±35 V (alerta preventiva interna ±15 V).
2. Tiempo de decaimiento (1000 V → 100 V): ≤ 3.0 segundos a 30 cm de distancia.
3. Limpieza de emisores de tungsteno con hisopo libre de pelusa e IPA grado electrónico al detectar deriva.

§3.0 Escalación CAPA
Si después de limpieza y ajuste el offset excede ±35 V, retirar ionizador y registrar orden de calibración.`,
  },
  CHANGE: {
    label: 'Control de Cambios S20.20',
    content: `§1.0 Gestión de Cambios en Zona Protegida EPA
Todo cambio de mobiliario, químico limpiador, empaque o layout SMT requiere validación ESD previa.

§2.0 Criterios de Calificación Pre-Producción
1. Validar materiales conductores/disipativos bajo ANSI/ESD S541 y S4.1 antes de ingresar a piso.
2. Actualizar plano CAD 2D y secuencia de ID del activo en el Inventario Maestro.
3. Registrar evidencia firmada con sello SHA-256 en la bóveda documental de cumplimiento.`,
  },
};

function inferFormatFromFileName(fileName: string): SopDocumentFormat {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.pdf')) return 'PDF';
  if (lower.endsWith('.docx') || lower.endsWith('.doc')) return 'DOCX';
  if (lower.endsWith('.md') || lower.endsWith('.markdown')) return 'MARKDOWN';
  return 'TEXT';
}

export const SopLibraryView: React.FC<SopLibraryViewProps> = ({ plants, canManage }) => {
  const { repositories, session } = useEnterpriseContext();

  const [documents, setDocuments] = useState<SopDocumentDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [expandedDocId, setExpandedDocId] = useState<string | null>(null);

  // Upload/Authoring Drawer State
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [codigoDocumento, setCodigoDocumento] = useState('');
  const [titulo, setTitulo] = useState('');
  const [versionDoc, setVersionDoc] = useState('1.0');
  const [formatoArchivo, setFormatoArchivo] = useState<SopDocumentFormat>('MARKDOWN');
  const [tipoActivoTarget, setTipoActivoTarget] = useState('ALL');
  const [idPlanta, setIdPlanta] = useState('GLOBAL');
  const [estadoDocumento, setEstadoDocumento] = useState<SopLifecycleStatus>('APROBADO');
  const [vigenteHasta, setVigenteHasta] = useState('');
  const [rawText, setRawText] = useState('');
  const [attachedFileName, setAttachedFileName] = useState<string | null>(null);
  const [statusBusyId, setStatusBusyId] = useState<string | null>(null);

  const loadSops = useCallback(async () => {
    setLoading(true);
    try {
      const res = await repositories.ai.listTenantSops();
      if (res?.success && Array.isArray(res.documents)) {
        setDocuments(res.documents);
      }
    } catch (err: unknown) {
      toast.error('No se pudo cargar la Biblioteca de SOPs', {
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setLoading(false);
    }
  }, [repositories]);

  useEffect(() => {
    loadSops();
  }, [loadSops]);

  const plantOptions = useMemo<EnterpriseSelectOption[]>(() => {
    const base: EnterpriseSelectOption[] = [
      {
        value: 'GLOBAL',
        label: 'Todas las plantas del corporativo (GLOBAL)',
        description: 'Visible únicamente para las plantas de tu empresa',
        badge: 'CORP',
        badgeTone: 'blue',
      },
    ];
    for (const pl of plants) {
      base.push({
        value: pl.id_planta,
        label: pl.nombre_planta || pl.id_planta,
        meta: pl.id_planta,
        badge: 'PLANTA',
        badgeTone: 'slate',
      });
    }
    return base;
  }, [plants]);

  const filteredDocs = useMemo(() => {
    const needle = searchTerm.trim().toLowerCase();
    return documents.filter((doc) => {
      const cat = doc.tipo_activo_target || 'ALL';
      if (categoryFilter !== 'ALL' && cat !== categoryFilter) {
        return false;
      }
      if (!needle) return true;
      const haystack = `${doc.codigo_documento} ${doc.titulo} ${cat} ${doc.formato_archivo}`.toLowerCase();
      return haystack.includes(needle);
    });
  }, [documents, searchTerm, categoryFilter]);

  const totalChunks = useMemo(
    () => documents.reduce((acc, d) => acc + Number(d.total_chunks || 0), 0),
    [documents]
  );

  const distinctCategories = useMemo(() => {
    const set = new Set(documents.map((d) => d.tipo_activo_target || 'ALL'));
    return set.size;
  }, [documents]);

  const previewChunkCount = useMemo(() => {
    if (rawText.trim().length < 30) return 0;
    return chunkSopDocumentText(rawText, { maxChunkChars: 650 }).length;
  }, [rawText]);

  const handleOpenNewDrawer = () => {
    setCodigoDocumento(`WI-ESD-${String(documents.length + 1).padStart(2, '0')}`);
    setTitulo('');
    setVersionDoc('1.0');
    setFormatoArchivo('MARKDOWN');
    setTipoActivoTarget('ALL');
    setIdPlanta('GLOBAL');
    setEstadoDocumento('APROBADO');
    const nextYear = new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10);
    setVigenteHasta(nextYear);
    setRawText('');
    setAttachedFileName(null);
    setDrawerOpen(true);
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const detected = inferFormatFromFileName(file.name);
    setFormatoArchivo(detected);
    setAttachedFileName(file.name);
    if (!titulo.trim()) {
      setTitulo(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
    }

    if (detected === 'MARKDOWN' || detected === 'TEXT') {
      const reader = new FileReader();
      reader.onload = () => {
        const text = String(reader.result || '').trim();
        if (text) {
          setRawText(text);
          toast.success(`Archivo ${file.name} cargado para fragmentación vectorial`);
        }
      };
      reader.readAsText(file);
    } else {
      toast.info(`Archivo ${detected} adjuntado (${file.name})`, {
        description: 'Pega o valida el texto extraído abajo para indexarlo de inmediato en pgvector.',
      });
    }
    e.target.value = '';
  };

  const handleSubmitSop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codigoDocumento.trim() || !titulo.trim()) {
      toast.error('Código de documento y título son obligatorios.');
      return;
    }
    if (rawText.trim().length < 30) {
      toast.error('Incluye al menos 30 caracteres de contenido técnico para fragmentación semántica.');
      return;
    }

    setSaving(true);
    try {
      const res = await repositories.ai.uploadTenantSop({
        codigo_documento: codigoDocumento.trim().toUpperCase(),
        titulo: titulo.trim(),
        version_doc: versionDoc.trim() || '1.0',
        formato_archivo: formatoArchivo,
        tipo_activo_target: tipoActivoTarget === 'ALL' ? null : tipoActivoTarget,
        id_planta: idPlanta === 'GLOBAL' ? null : idPlanta,
        estado_documento: estadoDocumento,
        vigente_hasta: vigenteHasta || null,
        raw_text: rawText.trim(),
        file_name: attachedFileName || undefined,
      });

      if (res?.success) {
        toast.success(`Manual ${codigoDocumento.toUpperCase()} listo en el Asistente IA`, {
          description: `${res.chunks_indexed || 1} secciones disponibles para consulta interna protegida.`,
        });
        setDrawerOpen(false);
        await loadSops();
      } else {
        throw new Error(res?.error || 'No se pudo indexar el SOP.');
      }
    } catch (err: unknown) {
      toast.error('Error al indexar SOP', {
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateLifecycleStatus = async (doc: SopDocumentDto, nextStatus: SopLifecycleStatus) => {
    if (!canManage || !repositories.ai.updateTenantSopStatus) return;
    setStatusBusyId(doc.id_sop_doc);
    try {
      const res = await repositories.ai.updateTenantSopStatus({
        id_sop_doc: doc.id_sop_doc,
        estado_documento: nextStatus,
        vigente_hasta: doc.vigente_hasta || undefined,
      });
      if (res?.success) {
        const idxCount = (res as { chunks_indexed?: number }).chunks_indexed;
        toast.success(`SOP ${doc.codigo_documento} actualizado a ${nextStatus}`, {
          description:
            nextStatus === 'APROBADO'
              ? `Disponible automáticamente en el Asistente IA (${idxCount ?? doc.total_chunks} secciones activas).`
              : nextStatus === 'OBSOLETO'
                ? 'Retirado de las consultas del Asistente IA.'
                : 'En revisión documental (aún no visible en el Asistente IA).',
        });
        await loadSops();
      } else {
        throw new Error(res?.error || 'No se pudo actualizar el estado del SOP.');
      }
    } catch (err: unknown) {
      toast.error('Error al cambiar estado del SOP', {
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setStatusBusyId(null);
    }
  };

  const handleDeleteSop = async (doc: SopDocumentDto) => {
    if (!canManage) return;
    try {
      const res = await repositories.ai.deleteTenantSop(doc.id_sop_doc);
      if (res?.success) {
        toast.success(`Manual ${doc.codigo_documento} eliminado del Asistente IA`);
        await loadSops();
      } else {
        throw new Error(res?.error || 'No se pudo eliminar el documento.');
      }
    } catch (err: unknown) {
      toast.error('Error al eliminar SOP', {
        description: err instanceof Error ? err.message : String(err),
      });
    }
  };

  return (
    <div className="mwg-module-scope w-full max-w-full space-y-4">
      <ModuleCollectionHeader
        title="Procesos y SOPs Internos"
        subtitle="Biblioteca controlada de manuales e instrucciones de trabajo (Borrador → Revisión → Aprobado → Obsoleto), con prioridad máxima en el Asistente IA y privacidad total por empresa."
        actions={
          canManage ? (
            <button
              type="button"
              onClick={handleOpenNewDrawer}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--token-brand-primary)] px-3.5 py-2 text-xs font-bold text-white hover:opacity-95 cursor-pointer shadow-xs"
            >
              <BrandIcon name="upload" size={14} />
              <span>Subir SOP / Work Instruction</span>
            </button>
          ) : undefined
        }
      />

      {/* KPI Strip */}
      <KpiGrid count={4}>
        <MetricCard
          label="SOPs Vigentes (N1)"
          value={documents.filter((d) => (d.estado_documento || 'APROBADO') === 'APROBADO').length}
          subtitle={`${documents.length} documentos totales en biblioteca`}
          icon="filePdf"
          statusColor="emerald"
        />
        <MetricCard
          label="Secciones en Asistente IA"
          value={totalChunks}
          subtitle="Listas para consulta rápida"
          icon="sparkles"
          statusColor="blue"
        />
        <MetricCard
          label="Categorías Cubiertas"
          value={distinctCategories}
          subtitle="Equipos ESD documentados"
          icon="layers"
          statusColor="slate"
        />
        <MetricCard
          label="Privacidad Documental"
          value="Aislamiento Activo"
          subtitle="Aislamiento corporativo por empresa"
          icon="lock"
          statusColor="emerald"
        />
      </KpiGrid>

      {/* Banner de Jerarquía RAG de 4 Niveles */}
      <Card className="p-3.5 bg-[var(--token-surface-subtle)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BrandIcon name="shieldCheck" size={16} className="text-emerald-600 shrink-0" />
            <div className="text-xs">
              <span className="font-bold text-[var(--token-text-primary)]">
                Prioridad de Manuales Internos en el Asistente IA:
              </span>{' '}
              <span className="text-[var(--token-text-secondary)]">
                Tus manuales aprobados siempre tienen prioridad sobre la norma general y se citan automáticamente en el Asistente IA y al cerrar fallas.
              </span>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
            <span className="px-2 py-0.5 rounded-full border border-emerald-200 bg-emerald-50 text-emerald-800">
              N1 · SOP Interno (1.35×)
            </span>
            <span className="px-2 py-0.5 rounded-full border border-sky-200 bg-sky-50 text-sky-800">
              N2 · ANSI/ESD S20.20 (1.10×)
            </span>
            <span className="px-2 py-0.5 rounded-full border border-indigo-200 bg-indigo-50 text-indigo-800">
              N3 · CAPA Planta (0.90×)
            </span>
            <span className="px-2 py-0.5 rounded-full border border-amber-200 bg-amber-50 text-amber-800">
              N4 · Ref. Industria (0.65×)
            </span>
          </div>
        </div>
      </Card>

      {/* Filtros */}
      <Card className="p-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
          <div className="md:col-span-2">
            <label className="block text-[11px] font-bold text-[var(--token-text-secondary)] mb-1">
              Buscar por código, título o formato
            </label>
            <div className="relative">
              <BrandIcon
                name="search"
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--token-text-muted)]"
              />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Ej. WI-ESD-04, ionizador, STM3.1, tapete..."
                className="w-full rounded-lg border border-[var(--token-border-strong)] bg-[var(--token-surface-card)] pl-8 pr-3 py-2 text-xs text-[var(--token-text-primary)] focus:outline-none focus:border-[var(--token-border-focus)]"
              />
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[var(--token-text-secondary)] mb-1">
              Filtrar por categoría de equipo
            </label>
            <EnterpriseSelect
              searchable
              value={categoryFilter}
              onChange={(val) => setCategoryFilter(val)}
              options={EQUIPMENT_CATEGORY_OPTIONS}
            />
          </div>
        </div>
      </Card>

      {/* Catálogo de SOPs */}
      {loading ? (
        <Card className="p-6 text-center text-xs text-[var(--token-text-muted)]">
          Consultando índice vectorial de procedimientos internos...
        </Card>
      ) : filteredDocs.length === 0 ? (
        <Card className="p-8 text-center space-y-2">
          <BrandIcon name="filePdf" size={24} className="mx-auto text-[var(--token-text-muted)]" />
          <p className="text-sm font-bold text-[var(--token-text-primary)]">
            No hay SOPs que coincidan con el filtro actual
          </p>
          <p className="text-xs text-[var(--token-text-muted)] max-w-md mx-auto">
            Sube los procedimientos internos (PDF, DOCX, Markdown o texto estructurado) para que el Copiloto IA y los cierres CAPA citen tus instrucciones oficiales como Nivel 1.
          </p>
          {canManage && (
            <button
              type="button"
              onClick={handleOpenNewDrawer}
              className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-[var(--token-brand-primary)] px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <BrandIcon name="plus" size={14} />
              <span>Cargar primer SOP interno</span>
            </button>
          )}
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {filteredDocs.map((doc) => {
            const isExpanded = expandedDocId === doc.id_sop_doc;
            const docStatus: SopLifecycleStatus = doc.estado_documento || 'APROBADO';
            const expMs = doc.vigente_hasta ? Date.parse(doc.vigente_hasta) : NaN;
            const daysToExp = Number.isFinite(expMs) ? Math.ceil((expMs - Date.now()) / 86400000) : null;
            const isExpired = daysToExp !== null && daysToExp < 0;
            const isExpiringSoon = daysToExp !== null && daysToExp >= 0 && daysToExp <= 30;
            return (
              <Card key={doc.id_sop_doc} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[10px] font-extrabold text-emerald-800">
                        N1 · SOP Interno
                      </span>
                      <span className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold ${LIFECYCLE_BADGE_CLASS[docStatus]}`}>
                        {docStatus.replace('_', ' ')}
                      </span>
                      <span className="font-mono text-xs font-extrabold text-[var(--token-brand-primary)]">
                        {doc.codigo_documento}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-mono text-slate-700">
                        Rev. {doc.version_doc}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${
                          FORMAT_BADGE_CLASS[doc.formato_archivo] || FORMAT_BADGE_CLASS.TEXT
                        }`}
                      >
                        {doc.formato_archivo}
                      </span>
                      {doc.vigente_hasta && (
                        <span
                          className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold ${
                            isExpired
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : isExpiringSoon
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-slate-50 text-slate-600 border-slate-200'
                          }`}
                        >
                          {isExpired ? `Vencido ${doc.vigente_hasta.slice(0, 10)}` : `Vigencia: ${doc.vigente_hasta.slice(0, 10)}`}
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-[var(--token-text-primary)] leading-snug">
                      {doc.titulo}
                    </h3>
                  </div>

                  {canManage && (
                    <button
                      type="button"
                      onClick={() => handleDeleteSop(doc)}
                      title={`Eliminar ${doc.codigo_documento}`}
                      className="p-1.5 rounded-lg border border-transparent hover:border-rose-200 hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer transition-colors shrink-0"
                    >
                      <BrandIcon name="trash" size={14} />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 text-[11px] text-[var(--token-text-secondary)]">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--token-surface-subtle)] border border-[var(--token-border-subtle)]">
                    <BrandIcon name="cpu" size={11} />
                    <span>Equipo: {doc.tipo_activo_target || 'ALL'}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--token-surface-subtle)] border border-[var(--token-border-subtle)]">
                    <BrandIcon name="building" size={11} />
                    <span>Alcance: {doc.id_planta || 'GLOBAL'}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-sky-800 font-semibold">
                    <BrandIcon name="sparkles" size={11} />
                    <span>{doc.total_chunks} secciones en Asistente IA</span>
                  </span>
                  {doc.storage_uri && doc.storage_uri.startsWith('/v1/vault/') && (
                    <a
                      href={resolveVaultUrl(doc.storage_uri)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold hover:bg-emerald-100"
                    >
                      <BrandIcon name="download" size={11} />
                      <span>Resguardo Documental Certificado ↗</span>
                    </a>
                  )}
                </div>

                {canManage && repositories.ai.updateTenantSopStatus && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {docStatus === 'BORRADOR' && (
                      <button
                        type="button"
                        disabled={statusBusyId === doc.id_sop_doc}
                        onClick={() => handleUpdateLifecycleStatus(doc, 'EN_REVISION')}
                        className="px-2 py-1 rounded-md border border-amber-200 bg-amber-50 text-amber-800 text-[10px] font-bold cursor-pointer disabled:opacity-50"
                      >
                        Enviar a Revisión
                      </button>
                    )}
                    {docStatus !== 'APROBADO' && (
                      <button
                        type="button"
                        disabled={statusBusyId === doc.id_sop_doc}
                        onClick={() => handleUpdateLifecycleStatus(doc, 'APROBADO')}
                        className="px-2 py-1 rounded-md border border-emerald-200 bg-emerald-50 text-emerald-800 text-[10px] font-bold cursor-pointer disabled:opacity-50"
                      >
                        Aprobar Vigencia
                      </button>
                    )}
                    {docStatus !== 'OBSOLETO' && (
                      <button
                        type="button"
                        disabled={statusBusyId === doc.id_sop_doc}
                        onClick={() => handleUpdateLifecycleStatus(doc, 'OBSOLETO')}
                        className="px-2 py-1 rounded-md border border-rose-200 bg-rose-50 text-rose-700 text-[10px] font-bold cursor-pointer disabled:opacity-50"
                      >
                        Marcar Obsoleto
                      </button>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-[var(--token-border-subtle)] text-[10px] text-[var(--token-text-muted)]">
                  <span className="truncate font-mono" title={doc.content_sha256}>
                    SHA-256: {(doc.content_sha256 || '').slice(0, 14)}… · {doc.subido_por}
                  </span>
                  <button
                    type="button"
                    onClick={() => setExpandedDocId(isExpanded ? null : doc.id_sop_doc)}
                    className="inline-flex items-center gap-1 font-bold text-[var(--token-brand-primary)] hover:underline cursor-pointer shrink-0"
                  >
                    <span>{isExpanded ? 'Ocultar secciones' : 'Ver secciones disponibles'}</span>
                    <BrandIcon name={isExpanded ? 'chevronDown' : 'chevronRight'} size={12} />
                  </button>
                </div>

                {isExpanded && (
                  <div className="rounded-lg border border-[var(--token-border-subtle)] bg-[var(--token-surface-subtle)] p-3 space-y-2 max-h-60 overflow-y-auto">
                    {doc.chunks_preview && doc.chunks_preview.length > 0 ? (
                      doc.chunks_preview.map((ch, idx) => (
                        <div key={idx} className="space-y-0.5 pb-2 last:pb-0 border-b last:border-b-0 border-[var(--token-border-subtle)]">
                          <div className="text-[10px] font-bold font-mono text-emerald-700">
                            {ch.section_ref}
                          </div>
                          <p className="text-xs text-[var(--token-text-secondary)] whitespace-pre-wrap">
                            {ch.chunk_text}
                          </p>
                        </div>
                      ))
                    ) : (
                      <p className="text-xs text-[var(--token-text-muted)]">
                        Documento indexado en {doc.total_chunks} fragmentos vectoriales (768 dims).
                      </p>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Drawer de Carga e Indexación */}
      <DrawerDialog
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Subir Manual o Procedimiento Interno"
        subtitle="Disponible automáticamente para consulta en el Asistente IA con datos protegidos por empresa"
      >
        <form onSubmit={handleSubmitSop} className="space-y-4">
          {/* Selector de archivo opcional */}
          <label className="block rounded-xl border border-dashed border-[var(--token-border-strong)] bg-[var(--token-surface-subtle)] p-4 text-center hover:border-[var(--token-brand-primary)] cursor-pointer transition-colors">
            <input
              type="file"
              accept=".md,.markdown,.txt,.pdf,.docx,.doc"
              onChange={handleFileImport}
              className="hidden"
            />
            <div className="flex flex-col items-center gap-1">
              <BrandIcon name="upload" size={18} className="text-[var(--token-brand-primary)]" />
              <span className="text-xs font-bold text-[var(--token-text-primary)]">
                {attachedFileName
                  ? `Archivo adjunto: ${attachedFileName}`
                  : 'Seleccionar archivo SOP (.md, .txt, .pdf, .docx)'}
              </span>
              <span className="text-[11px] text-[var(--token-text-muted)]">
                Los archivos .md y .txt se leen automáticamente; para PDF/DOCX pega o valida el texto técnico abajo.
              </span>
            </div>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-[var(--token-text-secondary)] mb-1">
                Código de Documento *
              </label>
              <input
                type="text"
                required
                value={codigoDocumento}
                onChange={(e) => setCodigoDocumento(e.target.value)}
                placeholder="Ej. WI-ESD-04"
                className="w-full rounded-lg border border-[var(--token-border-strong)] bg-[var(--token-surface-card)] px-3 py-2 text-xs font-mono font-bold uppercase text-[var(--token-text-primary)]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[var(--token-text-secondary)] mb-1">
                Revisión *
              </label>
              <input
                type="text"
                required
                value={versionDoc}
                onChange={(e) => setVersionDoc(e.target.value)}
                placeholder="1.0"
                className="w-full rounded-lg border border-[var(--token-border-strong)] bg-[var(--token-surface-card)] px-3 py-2 text-xs font-mono text-[var(--token-text-primary)]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[var(--token-text-secondary)] mb-1">
              Título del Procedimiento / Work Instruction *
            </label>
            <input
              type="text"
              required
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder="Ej. Verificación y limpieza de emisores en ionizadores de barra"
              className="w-full rounded-lg border border-[var(--token-border-strong)] bg-[var(--token-surface-card)] px-3 py-2 text-xs text-[var(--token-text-primary)]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[var(--token-text-secondary)] mb-1">
                Formato Origen
              </label>
              <EnterpriseSelect
                value={formatoArchivo}
                onChange={(v) => setFormatoArchivo(v as SopDocumentFormat)}
                options={FORMAT_OPTIONS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[var(--token-text-secondary)] mb-1">
                Categoría de Equipo Asociada
              </label>
              <EnterpriseSelect
                searchable
                value={tipoActivoTarget}
                onChange={(v) => setTipoActivoTarget(v)}
                options={EQUIPMENT_CATEGORY_OPTIONS}
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[var(--token-text-secondary)] mb-1">
              Alcance de Planta (RLS)
            </label>
            <EnterpriseSelect
              searchable
              value={idPlanta}
              onChange={(v) => setIdPlanta(v)}
              options={plantOptions}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[var(--token-text-secondary)] mb-1">
                Estado del Documento
              </label>
              <EnterpriseSelect
                value={estadoDocumento}
                onChange={(v) => setEstadoDocumento(v as SopLifecycleStatus)}
                options={LIFECYCLE_OPTIONS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[var(--token-text-secondary)] mb-1">
                Vigencia / Revisión Anual
              </label>
              <input
                type="date"
                value={vigenteHasta}
                onChange={(e) => setVigenteHasta(e.target.value)}
                className="w-full rounded-lg border border-[var(--token-border-strong)] bg-[var(--token-surface-card)] px-3 py-2 text-xs font-mono text-[var(--token-text-primary)]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <label className="block text-[11px] font-bold text-[var(--token-text-secondary)]">
                Contenido Estructurado para Indexación Semántica *
              </label>
              <div className="flex flex-wrap gap-1.5">
                {(['EPA', 'IONIZER', 'CHANGE'] as const).map((tplKey) => (
                  <button
                    key={tplKey}
                    type="button"
                    onClick={() => setRawText(SOP_TEMPLATES[tplKey].content)}
                    className="px-2 py-0.5 rounded border border-sky-200 bg-sky-50 text-[10px] font-bold text-[#0f4c81] hover:bg-sky-100 cursor-pointer"
                  >
                    + {SOP_TEMPLATES[tplKey].label}
                  </button>
                ))}
              </div>
            </div>
            <textarea
              rows={8}
              required
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Usa encabezados §1.0, §2.0 o Markdown (## Sección) para preservar citas exactas en el Copiloto..."
              className="w-full rounded-lg border border-[var(--token-border-strong)] bg-[var(--token-surface-card)] px-3 py-2 text-xs font-mono text-[var(--token-text-primary)]"
            />
            <div className="flex items-center justify-between text-[11px] text-[var(--token-text-muted)]">
              <span>{rawText.length} caracteres</span>
              <span className="font-semibold text-emerald-700">
                {previewChunkCount} {previewChunkCount === 1 ? 'fragmento' : 'fragmentos'} listos para Índice Semántico RAG
              </span>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[var(--token-border-subtle)]">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="px-3.5 py-2 rounded-lg border border-[var(--token-border-strong)] text-xs font-semibold text-[var(--token-text-secondary)] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--token-brand-primary)] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <BrandIcon name="sparkles" size={14} />
              <span>{saving ? 'Indexando en pgvector...' : 'Indexar SOP (Nivel 1)'}</span>
            </button>
          </div>
        </form>
      </DrawerDialog>
    </div>
  );
};
