import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { DrawerDialog } from '../../../shared/ui/EnterpriseDesignSystem';
import type { CapaRcaSuggestion } from '../../../core/types/domain';
import type { CapaTicketRecord } from '../CapaTicketsView';
import { CapaRcaSuggestionsPanel } from './CapaRcaSuggestionsPanel';

export interface CapaResolutionDrawerProps {
  ticket: CapaTicketRecord | null;
  rcaSuggestions?: CapaRcaSuggestion[];
  onClose: () => void;
  onUploadPhoto?: (payload: {
    id_ticket: string;
    fileName: string;
    mimeType: string;
    base64Data: string;
  }) => Promise<{ success: boolean; url: string }>;
  onResolve: (payload: {
    id_ticket: string;
    causa_raiz: string;
    acciones_correctivas: string;
    medicion_cierre: string;
    medicion_cierre_log10: number | null;
    evidencias: string[];
  }) => Promise<void>;
}

interface LocalPhoto {
  name: string;
  mimeType: string;
  dataUrl: string;
}

export const CapaResolutionDrawer: React.FC<CapaResolutionDrawerProps> = ({
  ticket,
  rcaSuggestions = [],
  onClose,
  onUploadPhoto,
  onResolve,
}) => {
  const [val1, setVal1] = useState('1.4');
  const [val2, setVal2] = useState('7');
  const [causaRaiz, setCausaRaiz] = useState('');
  const [acciones, setAcciones] = useState('');
  const [photos, setPhotos] = useState<LocalPhoto[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!ticket) return;
    setCausaRaiz(ticket.causa_raiz || '');
    setAcciones(ticket.notas_reparacion || '');
    setVal1('1.4');
    setVal2('7');
    setPhotos([]);
  }, [ticket?.id_ticket]);

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    const remaining = Math.max(0, 3 - photos.length);
    for (const file of files.slice(0, remaining)) {
      const reader = new FileReader();
      reader.onload = () => {
        setPhotos((prev) =>
          prev.length < 3
            ? [...prev, { name: file.name, mimeType: file.type || 'image/png', dataUrl: String(reader.result || '') }]
            : prev
        );
      };
      reader.readAsDataURL(file);
    }
    e.target.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticket) return;
    const m = Number(val1);
    if (!val1.trim() || !Number.isFinite(m)) {
      toast.warning('Captura la nueva medición post-reparación antes de cerrar el ticket.');
      return;
    }
    setSaving(true);
    try {
      const hasExp = val2.trim() !== '' && Number.isFinite(Number(val2));
      const exp = hasExp ? Number(val2) : null;
      const numericVal = exp !== null ? m * Math.pow(10, exp) : m;
      const medicionCierre = exp !== null ? `${m} × 10^${exp} Ω` : `${m}`;
      const medicionLog10 = Number.isFinite(numericVal) && numericVal !== 0
        ? Number(Math.log10(Math.max(1e-6, Math.abs(numericVal))).toFixed(2))
        : null;

      const uploadedUrls: string[] = [];
      for (const ph of photos) {
        if (onUploadPhoto) {
          const up = await onUploadPhoto({
            id_ticket: ticket.id_ticket,
            fileName: ph.name,
            mimeType: ph.mimeType,
            base64Data: ph.dataUrl,
          }).catch(() => null);
          uploadedUrls.push(up?.url || ph.dataUrl);
        } else {
          uploadedUrls.push(ph.dataUrl);
        }
      }

      await onResolve({
        id_ticket: ticket.id_ticket,
        causa_raiz: causaRaiz.trim(),
        acciones_correctivas: acciones.trim(),
        medicion_cierre: medicionCierre,
        medicion_cierre_log10: medicionLog10,
        evidencias: uploadedUrls,
      });
    } finally {
      setSaving(false);
    }
  };

  const isClosed = ticket?.estado === 'CERRADO';

  return (
    <DrawerDialog
      open={Boolean(ticket)}
      onClose={onClose}
      title={
        ticket
          ? `${isClosed ? 'Expediente CAPA Certificado' : 'Resolver Ticket CAPA'} · ${ticket.id_ticket}`
          : ''
      }
      subtitle={ticket ? `${ticket.id_activo} · ${ticket.descripcion_activo}` : undefined}
    >
      {ticket && (
        <div className="space-y-4">
          <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 text-xs space-y-1">
            <div className="flex items-center justify-between gap-2 text-rose-800 font-bold">
              <span>Hallazgo inicial ({ticket.origen === 'VERIFICACION' ? 'Verificación Rápida' : 'Auditoría Kiosco'})</span>
              <span className="font-mono">{ticket.fecha_creacion}</span>
            </div>
            <p className="text-slate-900 font-semibold">{ticket.notas}</p>
          </div>

          {!isClosed ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              {rcaSuggestions.length > 0 && (
                <CapaRcaSuggestionsPanel
                  ticketId={ticket.id_ticket}
                  suggestions={rcaSuggestions}
                  onApplySuggestion={(_id, sug) => {
                    setCausaRaiz(sug.causa_raiz);
                    setAcciones(sug.acciones_correctivas);
                    toast.info('Sugerencia RCA aplicada al formulario');
                  }}
                />
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Nueva Medición de Verificación Post-Reparación *
                </label>
                <div className="flex items-center justify-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
                  <div className="text-center flex-1">
                    <label className="block text-[11px] font-bold text-emerald-800 mb-1">Valor Principal</label>
                    <input
                      type="number"
                      step="any"
                      required
                      value={val1}
                      onChange={(e) => setVal1(e.target.value)}
                      placeholder="1.4"
                      className="w-full rounded-lg border border-emerald-300 bg-white py-2 text-center font-mono text-lg font-extrabold text-emerald-900"
                    />
                  </div>
                  <span className="font-mono font-extrabold text-emerald-700 pt-4">× 10^</span>
                  <div className="text-center w-24">
                    <label className="block text-[11px] font-bold text-emerald-800 mb-1">Exp. (Opc.)</label>
                    <input
                      type="number"
                      value={val2}
                      onChange={(e) => setVal2(e.target.value)}
                      placeholder="7"
                      className="w-full rounded-lg border border-emerald-300 bg-white py-2 text-center font-mono text-lg font-extrabold text-emerald-900"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Causa Raíz (RCA) *</label>
                <textarea
                  rows={3}
                  required
                  value={causaRaiz}
                  onChange={(e) => setCausaRaiz(e.target.value)}
                  placeholder="Describe la causa raíz técnica detectada..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Acción Correctiva Implementada *</label>
                <textarea
                  rows={3}
                  required
                  value={acciones}
                  onChange={(e) => setAcciones(e.target.value)}
                  placeholder="Describe reemplazo, limpieza o recalibración aplicada..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700">Evidencia Fotográfica (máx. 3 fotos)</span>
                  <span className="font-mono text-slate-500">{photos.length} / 3</span>
                </div>
                {photos.length < 3 && (
                  <label className="block rounded-xl border border-dashed border-slate-300 p-4 text-center hover:bg-slate-50 cursor-pointer text-xs font-semibold text-slate-600">
                    <input type="file" multiple accept="image/*" onChange={handlePhotoChange} className="hidden" />
                    <span>+ Seleccionar o tomar fotografía de evidencia</span>
                  </label>
                )}
                {photos.length > 0 && (
                  <div className="flex gap-2.5 overflow-x-auto pb-1">
                    {photos.map((ph, idx) => (
                      <div key={idx} className="relative w-20 h-20 rounded-xl overflow-hidden border border-slate-200 shrink-0">
                        <img src={ph.dataUrl} alt={ph.name} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                          className="absolute top-1 right-1 w-5 h-5 rounded-full bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Certificando...' : 'Certificar y Cerrar CAPA'}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                  <span className="text-[11px] font-semibold text-emerald-800 block">Medición Post-Reparación</span>
                  <span className="text-sm font-mono font-extrabold text-emerald-900 mt-0.5 block">
                    {ticket.medicion_cierre || 'PASA (Certificado)'}
                  </span>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <span className="text-[11px] font-semibold text-slate-500 block">Certificado Por</span>
                  <span className="text-xs font-bold text-slate-900 mt-0.5 block truncate">
                    {ticket.reparado_por || 'Ingeniería CAPA'}
                  </span>
                  {ticket.fecha_cierre && (
                    <span className="text-[11px] font-mono text-slate-500 block">{ticket.fecha_cierre}</span>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1">
                <span className="text-[11px] font-bold text-slate-500 block">Causa Raíz (RCA)</span>
                <p className="text-xs text-slate-900">{ticket.causa_raiz || '—'}</p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1">
                <span className="text-[11px] font-bold text-slate-500 block">Acción Correctiva Implementada</span>
                <p className="text-xs text-slate-900">{ticket.notas_reparacion || '—'}</p>
              </div>

              {ticket.evidencias && ticket.evidencias.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                  <span className="text-[11px] font-bold text-slate-700 block">
                    Evidencias Resguardadas ({ticket.evidencias.length})
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {ticket.evidencias.map((ev, i) =>
                      ev.startsWith('data:image') ? (
                        <img key={i} src={ev} alt={`Evidencia ${i + 1}`} className="w-20 h-20 rounded-lg object-cover border border-slate-200" />
                      ) : (
                        <span key={i} className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-mono text-slate-700">
                          Evidencia #{i + 1}: {ev.split('/').pop()}
                        </span>
                      )
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </DrawerDialog>
  );
};
