import React, { useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../../core/context/EnterpriseProviders';
import type {
  ConsolidatedAuditPackDto,
  OrgHierarchyNodeDto,
  WorkspacePlantCatalogItem,
} from '../../../core/types/domain';
import { BrandIcon, Card } from '../../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../../shared/ui/EnterpriseSelect';
import { downloadConsolidatedAuditDossierPdf } from '../../../shared/utils/certifiedPdfExporter';
import { downloadConsolidatedAuditPackXlsx } from '../../../shared/utils/xlsxExporter';

export const ConsolidatedAuditPackPanel: React.FC<{
  plants: WorkspacePlantCatalogItem[];
  orgNodes: OrgHierarchyNodeDto[];
  level3Label?: string;
}> = ({ plants, orgNodes, level3Label = 'Cuadrante / Nodo' }) => {
  const { repositories } = useEnterpriseContext();
  const [idPlanta, setIdPlanta] = useState('TODAS');
  const [orgNodeId, setOrgNodeId] = useState('TODOS');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [loading, setLoading] = useState(false);
  const [pack, setPack] = useState<ConsolidatedAuditPackDto | null>(null);

  const visibleNodes = orgNodes.filter((n) => idPlanta === 'TODAS' || !n.id_planta_ref || n.id_planta_ref === idPlanta);

  const fetchPack = async (): Promise<ConsolidatedAuditPackDto | null> => {
    if (!repositories.datahub.generateConsolidatedAuditPack) return null;
    setLoading(true);
    try {
      const res = await repositories.datahub.generateConsolidatedAuditPack({
        id_planta: idPlanta === 'TODAS' ? undefined : idPlanta,
        org_node_id: orgNodeId === 'TODOS' ? undefined : orgNodeId,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      });
      if (res?.success && res.pack) {
        setPack(res.pack);
        return res.pack;
      }
      toast.error(res?.error || 'No se pudo generar el expediente consolidado.');
      return null;
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadPdf = async () => {
    const data = await fetchPack();
    if (!data) return;
    downloadConsolidatedAuditDossierPdf(data);
    toast.success('Expediente Consolidado PDF Certificado descargado', {
      description: `SHA-256: ${data.manifest_sha256.slice(0, 18)}…`,
    });
  };

  const handleDownloadXlsx = async () => {
    const data = await fetchPack();
    if (!data) return;
    downloadConsolidatedAuditPackXlsx(data);
    toast.success('Expediente Consolidado Excel (.xlsx Real · 5 Hojas) descargado', {
      description: `${data.audits.length} auditorías · ${data.tickets.length} CAPAs · ${data.sops.length} SOPs · ${data.instruments.length} instrumentos NIST.`,
    });
  };

  return (
    <Card className="p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900">
            Expediente Consolidado de Auditoría Externa ANSI/ESD S20.20 (1 Clic)
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Genera un paquete auditable en PDF Multipágina y Excel (.xlsx real de 5 hojas) con resumen ejecutivo, mediciones científicas, cierres CAPA con firma MFA, SOPs vigentes e instrumentos calibrados NIST.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0f4c81] hover:bg-[#0078d4] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            <BrandIcon name="filePdf" size={14} />
            <span>{loading ? 'Generando...' : 'Descargar Paquete PDF Certificado'}</span>
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={handleDownloadXlsx}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            <BrandIcon name="download" size={14} />
            <span>Descargar Excel (.xlsx Real)</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">Planta</label>
          <EnterpriseSelect
            value={idPlanta}
            onChange={(v) => {
              setIdPlanta(v);
              setOrgNodeId('TODOS');
            }}
            options={[
              { value: 'TODAS', label: 'Todas las Plantas' },
              ...plants.map((p) => ({ value: p.id_planta, label: p.nombre_planta })),
            ]}
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">{level3Label}</label>
          <EnterpriseSelect
            value={orgNodeId}
            onChange={setOrgNodeId}
            options={[
              { value: 'TODOS', label: 'Todos los Cuadrantes / Nodos' },
              ...visibleNodes.map((n) => ({
                value: n.node_id,
                label: `${n.path_materialized} · ${n.nombre}`,
              })),
            ]}
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">Desde</label>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">Hasta</label>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
          />
        </div>
      </div>

      {pack && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-900">Alcance: {pack.summary.scope_label}</span>
            <span className="font-mono text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
              SHA-256: {pack.manifest_sha256.slice(0, 20)}…
            </span>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-2 text-xs">
            <div className="p-2.5 rounded-lg bg-white border border-slate-200">
              <span className="text-slate-500 block text-[10px]">Cumplimiento EPA</span>
              <span className="font-mono text-base font-extrabold text-emerald-700">{pack.summary.compliance_rate_pct}%</span>
            </div>
            <div className="p-2.5 rounded-lg bg-white border border-slate-200">
              <span className="text-slate-500 block text-[10px]">Mediciones S20.20</span>
              <span className="font-mono text-base font-extrabold text-slate-900">{pack.summary.total_audits}</span>
            </div>
            <div className="p-2.5 rounded-lg bg-white border border-slate-200">
              <span className="text-slate-500 block text-[10px]">CAPA Cerrados / MFA</span>
              <span className="font-mono text-base font-extrabold text-indigo-700">
                {pack.summary.capas_closed} / {pack.summary.capas_mfa_verified}
              </span>
            </div>
            <div className="p-2.5 rounded-lg bg-white border border-slate-200">
              <span className="text-slate-500 block text-[10px]">SOPs Vigentes</span>
              <span className="font-mono text-base font-extrabold text-sky-700">{pack.summary.active_sops_count}</span>
            </div>
            <div className="p-2.5 rounded-lg bg-white border border-slate-200">
              <span className="text-slate-500 block text-[10px]">Instrumentos NIST</span>
              <span className="font-mono text-base font-extrabold text-slate-900">
                {pack.summary.instruments_vigentes}/{pack.summary.instruments_total}
              </span>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
};
