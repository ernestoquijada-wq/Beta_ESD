import React, { useState } from 'react';
import type { RevisionDiffResultDto, RevisionFieldDiffDto } from '../../../core/types/domain';
import { BrandIcon, Card } from '../EnterpriseDesignSystem';

export interface RevisionDiffViewerProps {
  diff: RevisionDiffResultDto | null | undefined;
  defaultViewMode?: 'SIDE_BY_SIDE' | 'INLINE';
}

const KIND_BADGE: Record<
  RevisionFieldDiffDto['kind'],
  { label: string; badgeCls: string; rowBorder: string }
> = {
  ADDED: {
    label: '+ AGREGADO',
    badgeCls: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    rowBorder: 'border-l-emerald-500',
  },
  REMOVED: {
    label: '- ELIMINADO',
    badgeCls: 'bg-rose-100 text-rose-800 border-rose-200',
    rowBorder: 'border-l-rose-500',
  },
  MODIFIED: {
    label: '~ MODIFICADO',
    badgeCls: 'bg-amber-100 text-amber-900 border-amber-200',
    rowBorder: 'border-l-amber-500',
  },
  UNCHANGED: {
    label: '= IGUAL',
    badgeCls: 'bg-slate-100 text-slate-600 border-slate-200',
    rowBorder: 'border-l-slate-300',
  },
};

/**
 * Comparador visual estilo Git (Side-by-Side e Inline Unified) para el UniversalRevisionLedger.
 * Resalta eliminaciones en rojo (-), adiciones en verde (+) y valores sin cambio en neutro.
 */
export const RevisionDiffViewer: React.FC<RevisionDiffViewerProps> = ({
  diff,
  defaultViewMode = 'SIDE_BY_SIDE',
}) => {
  const [viewMode, setViewMode] = useState<'SIDE_BY_SIDE' | 'INLINE'>(defaultViewMode);
  const [showUnchanged, setShowUnchanged] = useState(false);

  if (!diff) {
    return (
      <Card className="p-5 text-center text-xs text-slate-500">
        Selecciona dos revisiones para inspeccionar sus diferencias campo por campo.
      </Card>
    );
  }

  const visibleFields = showUnchanged
    ? diff.fields
    : diff.fields.filter((f) => f.kind !== 'UNCHANGED');

  return (
    <div className="space-y-3">
      {/* Cabecera Git Diff */}
      <div className="rounded-xl border border-slate-200 bg-slate-900 text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono font-extrabold text-cyan-300">{diff.from_revision}</span>
          <span className="text-slate-400">→</span>
          <span className="font-mono font-extrabold text-emerald-300">{diff.to_revision}</span>
          <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-mono text-[10px] font-bold">
            +{diff.added_count}
          </span>
          <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-mono text-[10px] font-bold">
            ~{diff.modified_count}
          </span>
          <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 font-mono text-[10px] font-bold">
            -{diff.removed_count}
          </span>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1 ${
              diff.chain_verified
                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
            }`}
          >
            <BrandIcon name={diff.chain_verified ? 'shieldCheck' : 'alert'} size={11} />
            <span>{diff.chain_verified ? 'Cadena SHA-256 Íntegra' : 'Cadena Alterada'}</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={showUnchanged}
              onChange={(e) => setShowUnchanged(e.target.checked)}
            />
            <span>Sin cambios ({diff.unchanged_count})</span>
          </label>
          <div className="inline-flex rounded-lg bg-slate-800 p-0.5 border border-slate-700 text-[10px] font-bold">
            <button
              type="button"
              onClick={() => setViewMode('SIDE_BY_SIDE')}
              className={`px-2 py-1 rounded cursor-pointer ${
                viewMode === 'SIDE_BY_SIDE' ? 'bg-[#0078D4] text-white' : 'text-slate-300'
              }`}
            >
              Lado a Lado
            </button>
            <button
              type="button"
              onClick={() => setViewMode('INLINE')}
              className={`px-2 py-1 rounded cursor-pointer ${
                viewMode === 'INLINE' ? 'bg-[#0078D4] text-white' : 'text-slate-300'
              }`}
            >
              En Línea (Git)
            </button>
          </div>
        </div>
      </div>

      {visibleFields.length === 0 ? (
        <Card className="p-5 text-center text-xs text-slate-500">
          No existen diferencias de valores entre {diff.from_revision} y {diff.to_revision}.
        </Card>
      ) : (
        <div className="space-y-2">
          {visibleFields.map((f) => {
            const style = KIND_BADGE[f.kind];
            return (
              <div
                key={f.field}
                className={`rounded-xl border border-slate-200 border-l-4 ${style.rowBorder} bg-white overflow-hidden text-xs`}
              >
                <div className="px-3 py-2 bg-slate-50/90 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-bold text-slate-900">{f.label}</span>
                    <span className="font-mono text-[10px] text-slate-400">{f.field}</span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full border font-mono text-[10px] font-extrabold ${style.badgeCls}`}
                  >
                    {style.label}
                  </span>
                </div>

                {viewMode === 'SIDE_BY_SIDE' ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-100 font-mono text-[11px]">
                    <div
                      className={`p-3 break-words ${
                        f.kind === 'REMOVED' || f.kind === 'MODIFIED'
                          ? 'bg-rose-50/60 text-rose-950'
                          : 'bg-white text-slate-500'
                      }`}
                    >
                      <div className="text-[9px] font-sans font-extrabold uppercase tracking-wider text-slate-400 mb-1">
                        Antes ({diff.from_revision})
                      </div>
                      {f.beforeValue !== null ? (
                        <span className={f.kind === 'REMOVED' ? 'line-through text-rose-700' : ''}>
                          {f.kind === 'REMOVED' || f.kind === 'MODIFIED' ? '− ' : ''}
                          {f.beforeValue}
                        </span>
                      ) : (
                        <span className="italic text-slate-400">(sin valor previo)</span>
                      )}
                    </div>

                    <div
                      className={`p-3 break-words ${
                        f.kind === 'ADDED' || f.kind === 'MODIFIED'
                          ? 'bg-emerald-50/60 text-emerald-950'
                          : 'bg-white text-slate-600'
                      }`}
                    >
                      <div className="text-[9px] font-sans font-extrabold uppercase tracking-wider text-slate-400 mb-1">
                        Después ({diff.to_revision})
                      </div>
                      {f.afterValue !== null ? (
                        <span className={f.kind === 'ADDED' || f.kind === 'MODIFIED' ? 'font-bold text-emerald-900' : ''}>
                          {f.kind === 'ADDED' || f.kind === 'MODIFIED' ? '+ ' : ''}
                          {f.afterValue}
                        </span>
                      ) : (
                        <span className="italic text-slate-400">(eliminado)</span>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="p-3 font-mono text-[11px] leading-relaxed bg-white break-words">
                    {f.lineDiff && f.lineDiff.length > 0 ? (
                      f.lineDiff.map((chunk, idx) =>
                        chunk.op === 'remove' ? (
                          <span
                            key={idx}
                            className="bg-rose-100 text-rose-900 line-through px-1 rounded-xs mx-0.5"
                          >
                            {chunk.text}
                          </span>
                        ) : chunk.op === 'add' ? (
                          <span
                            key={idx}
                            className="bg-emerald-100 text-emerald-900 font-bold px-1 rounded-xs mx-0.5"
                          >
                            {chunk.text}
                          </span>
                        ) : (
                          <span key={idx} className="text-slate-700">
                            {chunk.text}
                          </span>
                        )
                      )
                    ) : (
                      <span className="text-slate-600">{f.afterValue ?? f.beforeValue ?? '—'}</span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
