import React, { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import type { QualityEvidenceConfig } from '../../../core/types/domain';
import {
  type CapturedEvidenceItem,
  classifyFileKind,
  formatDurationMmSs,
  formatFileSizeShort,
  normalizeEvidenceConfig,
  validateCloudEvidenceUrl,
} from '../evidenceHelpers';

export interface EvidenceCaptureFieldProps {
  value: CapturedEvidenceItem[];
  onChange: (next: CapturedEvidenceItem[]) => void;
  config?: QualityEvidenceConfig;
  compact?: boolean;
  label?: string;
  helperText?: string;
}

type LiveStudioMode = 'PHOTO' | 'VIDEO' | null;

const MAX_DATA_URL_BYTES = 12 * 1024 * 1024; // 12 MB

function readBlobAsPreviewUrl(blob: Blob): Promise<string> {
  if (blob.size > MAX_DATA_URL_BYTES) {
    return Promise.resolve(URL.createObjectURL(blob));
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else resolve(URL.createObjectURL(blob));
    };
    reader.onerror = () => reject(new Error('No se pudo leer el archivo seleccionado.'));
    reader.readAsDataURL(blob);
  });
}

function makeEvidenceId(): string {
  return `EV-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function pickSupportedVideoMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
    'video/mp4',
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

export const EvidenceCaptureField: React.FC<EvidenceCaptureFieldProps> = ({
  value,
  onChange,
  config,
  compact = false,
  label,
  helperText,
}) => {
  const cfg = normalizeEvidenceConfig(config);
  const remainingSlots = Math.max(0, cfg.max_archivos - value.length);
  const canAddMore = remainingSlots > 0;

  // Cámara / Video en vivo
  const [studioMode, setStudioMode] = useState<LiveStudioMode>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);

  // Grabación de video
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);

  // Vista previa inmediata de captura recién tomada (antes de confirmar o repetir)
  const [pendingCapture, setPendingCapture] = useState<CapturedEvidenceItem | null>(null);

  // Enlace en la nube
  const [showCloudInput, setShowCloudInput] = useState(false);
  const [cloudUrlDraft, setCloudUrlDraft] = useState('');
  const [cloudError, setCloudError] = useState<string | null>(null);

  // Lightbox (visor de evidencias adjuntas)
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const timerIntervalRef = useRef<number | null>(null);
  const recordingSecRef = useRef<number>(0);

  const localFileInputRef = useRef<HTMLInputElement | null>(null);
  const nativePhotoFallbackRef = useRef<HTMLInputElement | null>(null);
  const nativeVideoFallbackRef = useRef<HTMLInputElement | null>(null);

  const clearRecordingTimer = useCallback(() => {
    if (timerIntervalRef.current !== null) {
      window.clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
  }, []);

  const stopMediaStream = useCallback(() => {
    clearRecordingTimer();
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // noop
      }
    }
    recorderRef.current = null;
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // noop
        }
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsRecording(false);
    setCameraReady(false);
  }, [clearRecordingTimer]);

  // Limpieza garantizada al desmontar (apaga luz de webcam siempre)
  useEffect(() => {
    return () => {
      stopMediaStream();
    };
  }, [stopMediaStream]);

  // Cierre de Lightbox con Escape
  useEffect(() => {
    if (lightboxIdx === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIdx(null);
      if (e.key === 'ArrowRight' && value.length > 1) {
        setLightboxIdx((prev) => (prev === null ? null : (prev + 1) % value.length));
      }
      if (e.key === 'ArrowLeft' && value.length > 1) {
        setLightboxIdx((prev) => (prev === null ? null : (prev - 1 + value.length) % value.length));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIdx, value.length]);

  const startLiveCamera = useCallback(
    async (mode: 'PHOTO' | 'VIDEO', requestedFacing: 'environment' | 'user') => {
      stopMediaStream();
      setCameraError(null);
      setPendingCapture(null);
      setRecordingSec(0);
      recordingSecRef.current = 0;
      setStudioMode(mode);

      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          'Este navegador no expone cámara en vivo (requiere HTTPS o localhost). Usa el botón de captura nativa del dispositivo o sube un archivo local.'
        );
        return;
      }

      const tryGetStream = async (withAudio: boolean): Promise<MediaStream> => {
        try {
          return await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: requestedFacing }, width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: withAudio,
          });
        } catch {
          // Reintenta sin restricción de facingMode (ej. webcam fija de escritorio)
          return await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: withAudio,
          });
        }
      };

      try {
        let stream: MediaStream;
        if (mode === 'VIDEO') {
          try {
            stream = await tryGetStream(true);
          } catch {
            // Si el micrófono fue denegado o no existe, graba video sin audio
            stream = await tryGetStream(false);
          }
        } else {
          stream = await tryGetStream(false);
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        setCameraReady(true);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Permiso de cámara denegado o sin dispositivo disponible.';
        setCameraError(
          `No se pudo abrir la cámara en vivo (${msg}). Puedes usar la cámara nativa del teléfono o adjuntar desde archivo local.`
        );
      }
    },
    [stopMediaStream]
  );

  // Asegura vincular el stream si el <video> se monta un tick después
  useEffect(() => {
    if (studioMode && !pendingCapture && streamRef.current && videoRef.current) {
      if (videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
        videoRef.current.play().catch(() => undefined);
      }
    }
  }, [studioMode, pendingCapture, cameraReady]);

  const handleCloseStudio = () => {
    stopMediaStream();
    setPendingCapture(null);
    setCameraError(null);
    setStudioMode(null);
  };

  const handleToggleFacing = () => {
    const nextFacing = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextFacing);
    if (studioMode && !isRecording) {
      void startLiveCamera(studioMode, nextFacing);
    }
  };

  const handleTakePhotoSnapshot = () => {
    const videoEl = videoRef.current;
    if (!videoEl || videoEl.videoWidth === 0 || videoEl.videoHeight === 0) {
      toast.warning('Esperando señal de cámara...', { description: 'Intenta nuevamente en un instante.' });
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = videoEl.videoWidth;
    canvas.height = videoEl.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);

    stopMediaStream();
    setPendingCapture({
      id: makeEvidenceId(),
      kind: 'PHOTO',
      source: 'CAMERA_LIVE',
      name: `foto_esd_${ts}.jpg`,
      mimeType: 'image/jpeg',
      url: dataUrl,
      capturedAt: new Date().toISOString(),
      sizeBytes: Math.round((dataUrl.length * 3) / 4),
    });
  };

  const handleStopVideoRecording = useCallback(() => {
    clearRecordingTimer();
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // noop
      }
    }
    setIsRecording(false);
  }, [clearRecordingTimer]);

  const handleStartVideoRecording = () => {
    const stream = streamRef.current;
    if (!stream) return;
    if (typeof MediaRecorder === 'undefined') {
      setCameraError('Tu navegador no soporta MediaRecorder. Usa el botón de video nativo del dispositivo.');
      return;
    }
    recordedChunksRef.current = [];
    recordingSecRef.current = 0;
    setRecordingSec(0);

    const mimeType = pickSupportedVideoMimeType();
    let recorder: MediaRecorder;
    try {
      recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    } catch {
      recorder = new MediaRecorder(stream);
    }

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        recordedChunksRef.current.push(ev.data);
      }
    };

    recorder.onstop = async () => {
      clearRecordingTimer();
      const finalMime = recorder.mimeType || mimeType || 'video/webm';
      const ext = finalMime.includes('mp4') ? 'mp4' : 'webm';
      const blob = new Blob(recordedChunksRef.current, { type: finalMime });
      const duration = Math.max(1, recordingSecRef.current);
      stopMediaStream();

      if (blob.size === 0) {
        toast.warning('No se capturó contenido de video. Intenta nuevamente.');
        return;
      }
      try {
        const url = await readBlobAsPreviewUrl(blob);
        const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        setPendingCapture({
          id: makeEvidenceId(),
          kind: 'VIDEO',
          source: 'VIDEO_LIVE',
          name: `video_esd_${ts}.${ext}`,
          mimeType: finalMime,
          url,
          capturedAt: new Date().toISOString(),
          sizeBytes: blob.size,
          durationSec: duration,
        });
      } catch {
        toast.error('Error al procesar el video grabado.');
      }
    };

    recorderRef.current = recorder;
    recorder.start(250);
    setIsRecording(true);

    timerIntervalRef.current = window.setInterval(() => {
      recordingSecRef.current += 1;
      setRecordingSec(recordingSecRef.current);
      if (recordingSecRef.current >= cfg.max_video_segundos) {
        handleStopVideoRecording();
      }
    }, 1000);
  };

  const handleConfirmPendingCapture = () => {
    if (!pendingCapture) return;
    if (!canAddMore) {
      toast.warning(`Límite alcanzado (${cfg.max_archivos} evidencias máximo).`);
      return;
    }
    onChange([...value, pendingCapture]);
    toast.success(
      pendingCapture.kind === 'VIDEO' ? 'Video agregado como evidencia' : 'Fotografía agregada como evidencia'
    );
    setPendingCapture(null);
    setStudioMode(null);
  };

  const handleRetakePendingCapture = () => {
    const mode = pendingCapture?.kind === 'VIDEO' ? 'VIDEO' : 'PHOTO';
    setPendingCapture(null);
    void startLiveCamera(mode, facingMode);
  };

  const handleLocalFilesSelected = async (
    files: FileList | null,
    forcedSource?: 'CAMERA_LIVE' | 'VIDEO_LIVE' | 'LOCAL_FILE'
  ) => {
    if (!files || files.length === 0) return;
    const allowedCount = Math.max(0, cfg.max_archivos - value.length);
    if (allowedCount <= 0) {
      toast.warning(`Límite máximo alcanzado (${cfg.max_archivos} evidencias).`);
      return;
    }

    const picked = Array.from(files).slice(0, allowedCount);
    const added: CapturedEvidenceItem[] = [];

    for (const file of picked) {
      try {
        const url = await readBlobAsPreviewUrl(file);
        const kind = classifyFileKind(file.type, file.name);
        const source =
          forcedSource ?? (kind === 'PHOTO' ? 'LOCAL_FILE' : kind === 'VIDEO' ? 'LOCAL_FILE' : 'LOCAL_FILE');
        added.push({
          id: makeEvidenceId(),
          kind,
          source,
          name: file.name,
          mimeType: file.type || (kind === 'PHOTO' ? 'image/jpeg' : kind === 'VIDEO' ? 'video/mp4' : 'application/octet-stream'),
          url,
          capturedAt: new Date().toISOString(),
          sizeBytes: file.size,
        });
      } catch {
        toast.error(`No se pudo cargar ${file.name}`);
      }
    }

    if (added.length > 0) {
      onChange([...value, ...added]);
      if (files.length > allowedCount) {
        toast.info(`Se adjuntaron ${added.length} archivo(s) por límite máximo de ${cfg.max_archivos}.`);
      }
    }
  };

  const handleAddCloudLink = () => {
    if (!canAddMore) {
      toast.warning(`Límite máximo alcanzado (${cfg.max_archivos} evidencias).`);
      return;
    }
    const result = validateCloudEvidenceUrl(cloudUrlDraft);
    if (!result.valid) {
      setCloudError(result.error || 'Enlace inválido');
      return;
    }
    setCloudError(null);
    const item: CapturedEvidenceItem = {
      id: makeEvidenceId(),
      kind: 'CLOUD_LINK',
      source: 'CLOUD_URL',
      name: result.label,
      mimeType: 'text/uri-list',
      url: result.normalizedUrl,
      capturedAt: new Date().toISOString(),
    };
    onChange([...value, item]);
    setCloudUrlDraft('');
    setShowCloudInput(false);
    toast.success('Enlace en la nube vinculado');
  };

  const handleRemoveEvidence = (id: string) => {
    const next = value.filter((item) => item.id !== id);
    onChange(next);
    if (lightboxIdx !== null) {
      if (next.length === 0) setLightboxIdx(null);
      else if (lightboxIdx >= next.length) setLightboxIdx(next.length - 1);
    }
  };

  const sourceBadgeLabel = (src: CapturedEvidenceItem['source']) => {
    if (src === 'CAMERA_LIVE') return 'Foto en vivo';
    if (src === 'VIDEO_LIVE') return 'Video en vivo';
    if (src === 'CLOUD_URL') return 'Nube';
    return 'Local';
  };

  const activeLightboxItem = lightboxIdx !== null ? value[lightboxIdx] : null;

  return (
    <div className="space-y-3">
      {(label || helperText) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            {label && <p className="text-xs font-bold text-slate-800">{label}</p>}
            {helperText && <p className="text-[11px] text-slate-500">{helperText}</p>}
          </div>
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
            {value.length} / {cfg.max_archivos} evidencias
          </span>
        </div>
      )}

      {/* BOTONERA DE CANALES DE CAPTURA */}
      <div className={`grid gap-2 ${compact ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2 lg:grid-cols-4'}`}>
        {cfg.permitir_foto && (
          <button
            type="button"
            disabled={!canAddMore}
            onClick={() => void startLiveCamera('PHOTO', facingMode)}
            className={`flex items-center justify-center gap-2 rounded-xl border font-bold transition ${
              compact ? 'px-2.5 py-2 text-xs' : 'px-3 py-3 text-xs sm:text-sm'
            } ${
              studioMode === 'PHOTO'
                ? 'bg-[var(--token-brand-primary)] text-white border-[var(--token-brand-primary)] shadow-sm'
                : 'bg-white border-slate-300 text-slate-800 hover:bg-blue-50 hover:border-blue-300 disabled:opacity-45 disabled:cursor-not-allowed'
            }`}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
              <circle cx="12" cy="13" r="3" />
            </svg>
            <span>Tomar Foto</span>
          </button>
        )}

        {cfg.permitir_video && (
          <button
            type="button"
            disabled={!canAddMore}
            onClick={() => void startLiveCamera('VIDEO', facingMode)}
            className={`flex items-center justify-center gap-2 rounded-xl border font-bold transition ${
              compact ? 'px-2.5 py-2 text-xs' : 'px-3 py-3 text-xs sm:text-sm'
            } ${
              studioMode === 'VIDEO'
                ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                : 'bg-white border-slate-300 text-slate-800 hover:bg-rose-50 hover:border-rose-300 disabled:opacity-45 disabled:cursor-not-allowed'
            }`}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m22 8-6 4 6 4V8Z" />
              <rect width="14" height="12" x="2" y="6" rx="2" ry="2" />
            </svg>
            <span>Grabar Video</span>
          </button>
        )}

        {cfg.permitir_archivo_local && (
          <button
            type="button"
            disabled={!canAddMore}
            onClick={() => localFileInputRef.current?.click()}
            className={`flex items-center justify-center gap-2 rounded-xl border bg-white border-slate-300 text-slate-800 hover:bg-slate-50 hover:border-slate-400 font-bold transition disabled:opacity-45 disabled:cursor-not-allowed ${
              compact ? 'px-2.5 py-2 text-xs' : 'px-3 py-3 text-xs sm:text-sm'
            }`}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="17 8 12 3 7 8" />
              <line x1="12" x2="12" y1="3" y2="15" />
            </svg>
            <span>Subir Archivo</span>
          </button>
        )}

        {cfg.permitir_enlace_nube && (
          <button
            type="button"
            disabled={!canAddMore}
            onClick={() => {
              setShowCloudInput((prev) => !prev);
              setCloudError(null);
            }}
            className={`flex items-center justify-center gap-2 rounded-xl border font-bold transition disabled:opacity-45 disabled:cursor-not-allowed ${
              compact ? 'px-2.5 py-2 text-xs' : 'px-3 py-3 text-xs sm:text-sm'
            } ${
              showCloudInput
                ? 'bg-sky-600 text-white border-sky-600'
                : 'bg-white border-slate-300 text-slate-800 hover:bg-sky-50 hover:border-sky-300'
            }`}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />
            </svg>
            <span>Enlace Nube</span>
          </button>
        )}
      </div>

      {/* Inputs ocultos para archivo local y fallback de cámara nativa en móvil */}
      <input
        ref={localFileInputRef}
        type="file"
        accept="image/*,video/*,.pdf"
        multiple={cfg.max_archivos > 1}
        className="hidden"
        onChange={(e) => {
          void handleLocalFilesSelected(e.target.files, 'LOCAL_FILE');
          e.target.value = '';
        }}
      />
      <input
        ref={nativePhotoFallbackRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          void handleLocalFilesSelected(e.target.files, 'CAMERA_LIVE');
          e.target.value = '';
          handleCloseStudio();
        }}
      />
      <input
        ref={nativeVideoFallbackRef}
        type="file"
        accept="video/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          void handleLocalFilesSelected(e.target.files, 'VIDEO_LIVE');
          e.target.value = '';
          handleCloseStudio();
        }}
      />

      {/* PANEL DE ENLACE EN LA NUBE */}
      {showCloudInput && cfg.permitir_enlace_nube && canAddMore && (
        <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3 space-y-2">
          <p className="text-[11px] font-bold text-sky-900">
            Pegar enlace HTTPS de evidencia en la nube (Google Drive, SharePoint, OneDrive)
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              value={cloudUrlDraft}
              onChange={(e) => {
                setCloudUrlDraft(e.target.value);
                if (cloudError) setCloudError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddCloudLink();
                }
              }}
              placeholder="https://drive.google.com/file/d/..."
              className="flex-1 rounded-lg border border-sky-300 bg-white px-3 py-2 text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-400"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleAddCloudLink}
                className="px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shrink-0"
              >
                Agregar enlace
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowCloudInput(false);
                  setCloudError(null);
                }}
                className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 text-xs font-semibold shrink-0"
              >
                Cancelar
              </button>
            </div>
          </div>
          {cloudError && <p className="text-[11px] font-semibold text-rose-700">{cloudError}</p>}
        </div>
      )}

      {/* ESTUDIO EN VIVO: CÁMARA / VIDEO + VISTA PREVIA INMEDIATA */}
      {studioMode && (
        <div className="rounded-2xl border border-slate-800 bg-slate-950 text-white overflow-hidden shadow-lg">
          {/* Barra superior */}
          <div className="flex items-center justify-between gap-2 px-4 py-2.5 bg-slate-900 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  isRecording
                    ? 'bg-rose-500 animate-pulse'
                    : pendingCapture
                      ? 'bg-emerald-400'
                      : 'bg-sky-400 animate-pulse'
                }`}
              />
              <span className="text-xs font-extrabold tracking-wide uppercase">
                {pendingCapture
                  ? 'Vista Previa de Captura'
                  : studioMode === 'VIDEO'
                    ? isRecording
                      ? `Grabando Video · ${formatDurationMmSs(recordingSec)} / ${formatDurationMmSs(cfg.max_video_segundos)}`
                      : `Cámara de Video (máx. ${cfg.max_video_segundos}s)`
                    : 'Cámara Fotográfica en Vivo'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {!pendingCapture && !isRecording && !cameraError && (
                <button
                  type="button"
                  onClick={handleToggleFacing}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-slate-200 border border-slate-700"
                >
                  ⇄ Cambiar cámara
                </button>
              )}
              <button
                type="button"
                onClick={handleCloseStudio}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-rose-600 text-[11px] font-bold text-white border border-slate-700"
              >
                Cerrar ✕
              </button>
            </div>
          </div>

          {/* Cuerpo: Error / Vista previa capturada / Feed en vivo */}
          <div className="p-3 sm:p-4">
            {cameraError ? (
              <div className="rounded-xl bg-slate-900 border border-amber-500/40 p-4 text-center space-y-3">
                <p className="text-xs text-amber-200 leading-relaxed">{cameraError}</p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {studioMode === 'PHOTO' ? (
                    <button
                      type="button"
                      onClick={() => nativePhotoFallbackRef.current?.click()}
                      className="px-4 py-2 rounded-xl bg-[var(--token-brand-primary)] hover:bg-blue-700 text-white text-xs font-extrabold"
                    >
                      Abrir cámara nativa (Foto)
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => nativeVideoFallbackRef.current?.click()}
                      className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold"
                    >
                      Abrir cámara nativa (Video)
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      handleCloseStudio();
                      localFileInputRef.current?.click();
                    }}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-bold border border-slate-700"
                  >
                    Seleccionar archivo local
                  </button>
                </div>
              </div>
            ) : pendingCapture ? (
              <div className="space-y-3">
                <div className="relative rounded-xl overflow-hidden bg-black flex items-center justify-center max-h-80">
                  {pendingCapture.kind === 'PHOTO' ? (
                    <img
                      src={pendingCapture.url}
                      alt="Vista previa de fotografía capturada"
                      className="max-h-80 w-auto object-contain"
                    />
                  ) : (
                    <video
                      src={pendingCapture.url}
                      controls
                      playsInline
                      className="max-h-80 w-full object-contain"
                    />
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] text-slate-300 font-mono">
                    {pendingCapture.name}
                    {pendingCapture.durationSec ? ` · ${formatDurationMmSs(pendingCapture.durationSec)}` : ''}
                    {pendingCapture.sizeBytes ? ` · ${formatFileSizeShort(pendingCapture.sizeBytes)}` : ''}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleRetakePendingCapture}
                      className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold border border-slate-700"
                    >
                      ↺ Repetir toma
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmPendingCapture}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shadow"
                    >
                      ✓ Usar esta evidencia
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="relative rounded-xl overflow-hidden bg-black aspect-video max-h-72 mx-auto flex items-center justify-center">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />
                  {!cameraReady && (
                    <div className="absolute inset-0 flex items-center justify-center bg-slate-950/70 text-xs font-semibold text-slate-300">
                      Activando cámara...
                    </div>
                  )}
                  {isRecording && (
                    <div className="absolute top-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-600/90 text-white text-[11px] font-extrabold shadow">
                      <span className="w-2 h-2 rounded-full bg-white animate-ping" />
                      REC {formatDurationMmSs(recordingSec)} / {formatDurationMmSs(cfg.max_video_segundos)}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3">
                  {studioMode === 'PHOTO' ? (
                    <button
                      type="button"
                      disabled={!cameraReady}
                      onClick={handleTakePhotoSnapshot}
                      className="px-5 py-2.5 rounded-xl bg-[var(--token-brand-primary)] hover:bg-blue-600 text-white text-xs sm:text-sm font-extrabold shadow-lg disabled:opacity-45"
                    >
                      📸 Capturar Fotografía
                    </button>
                  ) : isRecording ? (
                    <button
                      type="button"
                      onClick={handleStopVideoRecording}
                      className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs sm:text-sm font-extrabold shadow-lg"
                    >
                      ⏹ Detener y Ver Vista Previa
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!cameraReady}
                      onClick={handleStartVideoRecording}
                      className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs sm:text-sm font-extrabold shadow-lg disabled:opacity-45"
                    >
                      ⏺ Iniciar Grabación (máx. {cfg.max_video_segundos}s)
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* GALERÍA DE VISTA PREVIA DE EVIDENCIAS ADJUNTAS */}
      {value.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
          {value.map((item, idx) => (
            <div
              key={item.id}
              className="group relative rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs hover:border-blue-300 transition flex flex-col"
            >
              {/* Miniatura clickeable para abrir vista previa */}
              <button
                type="button"
                onClick={() => setLightboxIdx(idx)}
                className="relative h-28 w-full bg-slate-900/5 flex items-center justify-center overflow-hidden text-left"
                title="Abrir vista previa en grande"
              >
                {item.kind === 'PHOTO' ? (
                  <img
                    src={item.url}
                    alt={item.name}
                    className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-200"
                  />
                ) : item.kind === 'VIDEO' ? (
                  <div className="relative h-full w-full bg-slate-950 flex items-center justify-center">
                    <video
                      src={item.url}
                      muted
                      playsInline
                      preload="metadata"
                      className="h-full w-full object-cover opacity-80"
                    />
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className="w-10 h-10 rounded-full bg-slate-950/75 border border-white/40 text-white flex items-center justify-center text-sm shadow">
                        ▶
                      </span>
                    </div>
                    {item.durationSec && (
                      <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-slate-950/80 text-white text-[10px] font-mono font-bold">
                        {formatDurationMmSs(item.durationSec)}
                      </span>
                    )}
                  </div>
                ) : item.kind === 'CLOUD_LINK' ? (
                  <div className="p-3 text-center space-y-1">
                    <span className="inline-flex w-10 h-10 rounded-xl bg-sky-100 text-sky-700 items-center justify-center text-lg">
                      ☁
                    </span>
                    <p className="text-[11px] font-bold text-sky-800 truncate max-w-[190px]">{item.name}</p>
                  </div>
                ) : (
                  <div className="p-3 text-center space-y-1">
                    <span className="inline-flex w-10 h-10 rounded-xl bg-amber-100 text-amber-800 items-center justify-center text-sm font-extrabold">
                      PDF
                    </span>
                    <p className="text-[11px] font-bold text-slate-700 truncate max-w-[190px]">{item.name}</p>
                  </div>
                )}

                <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-slate-900/75 text-white text-[10px] font-bold">
                  {sourceBadgeLabel(item.source)}
                </span>
              </button>

              {/* Pie de tarjeta con acciones */}
              <div className="px-2.5 py-2 flex items-center justify-between gap-2 bg-white border-t border-slate-100">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-slate-800 truncate" title={item.name}>
                    {item.name}
                  </p>
                  <p className="text-[10px] text-slate-400">
                    {item.sizeBytes ? formatFileSizeShort(item.sizeBytes) : item.kind === 'CLOUD_LINK' ? 'HTTPS externo' : 'Adjunto'}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setLightboxIdx(idx)}
                    className="px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-[11px] font-bold text-blue-700"
                    title="Ver vista previa"
                  >
                    Ver
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveEvidence(item.id)}
                    className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-[11px] font-bold text-rose-700"
                    title="Eliminar evidencia"
                  >
                    ✕
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        !studioMode &&
        !showCloudInput && (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-3 text-center text-[11px] text-slate-500">
            Sin evidencias adjuntas aún. Selecciona una opción arriba para capturar foto/video en vivo, subir un archivo o vincular un enlace en la nube.
          </div>
        )
      )}

      {/* MODAL LIGHTBOX DE VISTA PREVIA COMPLETA */}
      {activeLightboxItem && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setLightboxIdx(null)}
        >
          <div
            className="w-full max-w-4xl rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-800 bg-slate-950">
              <div className="min-w-0">
                <p className="text-sm font-extrabold truncate">{activeLightboxItem.name}</p>
                <p className="text-[11px] text-slate-400">
                  {sourceBadgeLabel(activeLightboxItem.source)}
                  {activeLightboxItem.durationSec ? ` · ${formatDurationMmSs(activeLightboxItem.durationSec)}` : ''}
                  {activeLightboxItem.sizeBytes ? ` · ${formatFileSizeShort(activeLightboxItem.sizeBytes)}` : ''}
                  {value.length > 1 && lightboxIdx !== null ? ` · Evidencia ${lightboxIdx + 1} de ${value.length}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {value.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setLightboxIdx((prev) => (prev === null ? 0 : (prev - 1 + value.length) % value.length))
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold"
                    >
                      ← Anterior
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setLightboxIdx((prev) => (prev === null ? 0 : (prev + 1) % value.length))
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold"
                    >
                      Siguiente →
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setLightboxIdx(null)}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-extrabold"
                >
                  Cerrar ✕
                </button>
              </div>
            </div>

            <div className="p-4 bg-black flex items-center justify-center min-h-[280px] max-h-[75vh]">
              {activeLightboxItem.kind === 'PHOTO' ? (
                <img
                  src={activeLightboxItem.url}
                  alt={activeLightboxItem.name}
                  className="max-h-[70vh] max-w-full object-contain rounded-lg"
                />
              ) : activeLightboxItem.kind === 'VIDEO' ? (
                <video
                  src={activeLightboxItem.url}
                  controls
                  autoPlay
                  playsInline
                  className="max-h-[70vh] max-w-full rounded-lg"
                />
              ) : activeLightboxItem.kind === 'CLOUD_LINK' ? (
                <div className="text-center space-y-4 py-8 px-4 max-w-lg">
                  <p className="text-sm font-bold text-sky-300">Evidencia alojada en la nube</p>
                  <p className="text-xs font-mono text-slate-300 break-all bg-slate-900 border border-slate-700 rounded-xl p-3">
                    {activeLightboxItem.url}
                  </p>
                  <a
                    href={activeLightboxItem.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-extrabold"
                  >
                    Abrir enlace en pestaña nueva ↗
                  </a>
                </div>
              ) : (
                <div className="w-full space-y-3 text-center">
                  {activeLightboxItem.mimeType === 'application/pdf' ? (
                    <iframe
                      src={activeLightboxItem.url}
                      title={activeLightboxItem.name}
                      className="w-full h-[65vh] rounded-lg bg-white"
                    />
                  ) : (
                    <div className="py-10 space-y-3">
                      <p className="text-sm font-bold text-slate-200">{activeLightboxItem.name}</p>
                      <a
                        href={activeLightboxItem.url}
                        download={activeLightboxItem.name}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold"
                      >
                        Descargar archivo
                      </a>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
