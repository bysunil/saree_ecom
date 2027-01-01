"use client";

import { useEffect, useRef, useState } from "react";
import { Crop, RotateCcw, X, Check } from "lucide-react";

interface ImageCropModalProps {
  file: File | null;
  aspectRatio: number; // width / height (e.g. 4/5 for products, 5/4 for hero banners)
  aspectLabel: string;
  queueInfo?: string;
  onCancel: () => void;
  onConfirm: (croppedFile: File) => void;
}

export function ImageCropModal({
  file,
  aspectRatio,
  aspectLabel,
  queueInfo,
  onCancel,
  onConfirm,
}: ImageCropModalProps) {
  const [imgUrl, setImgUrl] = useState<string | null>(null);
  const [natSize, setNatSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [processing, setProcessing] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragRef = useRef<{ active: boolean; sx: number; sy: number; ox: number; oy: number }>({
    active: false,
    sx: 0,
    sy: 0,
    ox: 0,
    oy: 0,
  });

  useEffect(() => {
    if (!file) {
      setImgUrl(null);
      setNatSize({ w: 0, h: 0 });
      return;
    }
    const url = URL.createObjectURL(file);
    setImgUrl(url);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize({ w: rect.width, h: rect.height });
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [imgUrl]);

  const getCoverScale = (sw: number, sh: number, nw: number, nh: number) => {
    if (!sw || !sh || !nw || !nh) return 1;
    return Math.max(sw / nw, sh / nh);
  };

  const clampOffset = (nx: number, ny: number, z: number, sw: number, sh: number) => {
    if (!sw || !sh || !natSize.w || !natSize.h) return { x: 0, y: 0 };
    const cover = getCoverScale(sw, sh, natSize.w, natSize.h);
    const dispW = natSize.w * cover * z;
    const dispH = natSize.h * cover * z;
    const maxX = Math.max(0, (dispW - sw) / 2);
    const maxY = Math.max(0, (dispH - sh) / 2);
    return {
      x: Math.max(-maxX, Math.min(maxX, nx)),
      y: Math.max(-maxY, Math.min(maxY, ny)),
    };
  };

  useEffect(() => {
    if (stageSize.w > 0 && stageSize.h > 0 && natSize.w > 0) {
      setOffset((prev) => clampOffset(prev.x, prev.y, zoom, stageSize.w, stageSize.h));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stageSize.w, stageSize.h, natSize.w, natSize.h, zoom]);

  if (!file || !imgUrl) return null;

  const handleCropConfirm = async () => {
    const stage = stageRef.current;
    const img = imgRef.current;
    if (!stage || !img || !natSize.w || !natSize.h) return;

    setProcessing(true);
    try {
      const rect = stage.getBoundingClientRect();
      const sw = rect.width;
      const sh = rect.height;

      const outW = aspectRatio >= 1 ? 1500 : 1200;
      const outH = Math.round(outW / aspectRatio);

      const canvas = document.createElement("canvas");
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const cover = getCoverScale(sw, sh, natSize.w, natSize.h);
      const totalScale = cover * zoom;

      const dispW = natSize.w * totalScale;
      const dispH = natSize.h * totalScale;

      const imgLeftOnStage = sw / 2 - dispW / 2 + offset.x;
      const imgTopOnStage = sh / 2 - dispH / 2 + offset.y;

      const sWidth = Math.min(natSize.w, sw / totalScale);
      const sHeight = Math.min(natSize.h, sh / totalScale);
      const sx = Math.max(0, Math.min(natSize.w - sWidth, -imgLeftOnStage / totalScale));
      const sy = Math.max(0, Math.min(natSize.h - sHeight, -imgTopOnStage / totalScale));

      ctx.drawImage(img, sx, sy, sWidth, sHeight, 0, 0, outW, outH);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/png")
      );
      if (!blob) return;

      const baseName = file.name.replace(/\.[^.]+$/, "") || "image";
      const croppedFile = new File([blob], `${baseName}.png`, {
        type: "image/png",
      });
      onConfirm(croppedFile);
    } finally {
      setProcessing(false);
    }
  };

  const sw = stageSize.w;
  const sh = stageSize.h;
  const cover = getCoverScale(sw, sh, natSize.w, natSize.h);
  const dispW = natSize.w * cover * zoom;
  const dispH = natSize.h * cover * zoom;

  return (
    <div className="t-backdrop-in fixed inset-0 !mt-0 z-[90] bg-charcoal-ink/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="t-sheet-up bg-sandstone-card border border-antique-gold rounded-xl max-w-lg w-full p-5 space-y-4 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-outline-subtle pb-3">
          <div className="flex items-center gap-2">
            <Crop className="w-5 h-5 text-kanjeevaram-maroon" />
            <div>
              <h2 className="font-serif text-xl font-bold text-kanjeevaram-maroon">
                Crop Image ({aspectLabel})
              </h2>
              {queueInfo && (
                <p className="text-[11px] text-muted-bronze">{queueInfo}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel crop"
            className="p-1.5 rounded-full hover:bg-ivory-silk"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Exact Aspect-Ratio Crop Frame */}
        <div className="space-y-3">
          <div
            ref={stageRef}
            style={{
              aspectRatio: String(aspectRatio),
              maxWidth: aspectRatio < 1 ? "340px" : "100%",
            }}
            className="relative w-full mx-auto overflow-hidden rounded-lg border-2 border-kanjeevaram-maroon bg-charcoal-ink/90 cursor-grab active:cursor-grabbing select-none touch-none"
            onMouseDown={(e) => {
              dragRef.current = {
                active: true,
                sx: e.clientX,
                sy: e.clientY,
                ox: offset.x,
                oy: offset.y,
              };
            }}
            onMouseMove={(e) => {
              if (!dragRef.current.active || !sw || !sh) return;
              setOffset(
                clampOffset(
                  dragRef.current.ox + (e.clientX - dragRef.current.sx),
                  dragRef.current.oy + (e.clientY - dragRef.current.sy),
                  zoom,
                  sw,
                  sh
                )
              );
            }}
            onMouseUp={() => {
              dragRef.current.active = false;
            }}
            onMouseLeave={() => {
              dragRef.current.active = false;
            }}
            onTouchStart={(e) => {
              if (e.touches.length !== 1) return;
              dragRef.current = {
                active: true,
                sx: e.touches[0].clientX,
                sy: e.touches[0].clientY,
                ox: offset.x,
                oy: offset.y,
              };
            }}
            onTouchMove={(e) => {
              if (!dragRef.current.active || !sw || !sh || e.touches.length !== 1) return;
              setOffset(
                clampOffset(
                  dragRef.current.ox + (e.touches[0].clientX - dragRef.current.sx),
                  dragRef.current.oy + (e.touches[0].clientY - dragRef.current.sy),
                  zoom,
                  sw,
                  sh
                )
              );
            }}
            onTouchEnd={() => {
              dragRef.current.active = false;
            }}
          >
            <img
              ref={imgRef}
              src={imgUrl}
              alt="Crop frame"
              draggable={false}
              onLoad={(e) => {
                const im = e.currentTarget;
                setNatSize({ w: im.naturalWidth, h: im.naturalHeight });
              }}
              style={
                natSize.w && sw && sh
                  ? {
                      width: `${dispW}px`,
                      height: `${dispH}px`,
                      left: "50%",
                      top: "50%",
                      transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
                      maxWidth: "none",
                    }
                  : {
                      width: "100%",
                      height: "100%",
                      objectFit: "cover",
                    }
              }
              className="absolute pointer-events-none"
            />
            <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
              {Array.from({ length: 9 }).map((_, idx) => (
                <div key={idx} className="border border-ivory-silk/20" />
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <span className="font-medium text-charcoal-ink shrink-0">Zoom ({zoom.toFixed(1)}x)</span>
            <input
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={zoom}
              onChange={(e) => {
                const nextZoom = Number(e.target.value);
                setZoom(nextZoom);
                if (sw && sh) {
                  setOffset((prev) => clampOffset(prev.x, prev.y, nextZoom, sw, sh));
                }
              }}
              className="flex-1 accent-kanjeevaram-maroon"
            />
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setOffset({ x: 0, y: 0 });
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-outline-subtle bg-ivory-silk hover:bg-parchment-hover"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          </div>
          <p className="text-[11px] text-muted-bronze text-center">
            Drag to position inside the frame. Exactly what is shown above will be uploaded.
          </p>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-outline-subtle">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded border border-antique-gold text-xs font-medium text-charcoal-ink hover:bg-parchment-hover"
          >
            Skip / Cancel
          </button>
          <button
            type="button"
            disabled={processing}
            onClick={handleCropConfirm}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded bg-kanjeevaram-maroon text-ivory-silk text-xs font-semibold hover:bg-deep-maroon disabled:opacity-60"
          >
            <Check className="w-4 h-4" />
            {processing ? "Uploading..." : "Crop & Upload"}
          </button>
        </div>
      </div>
    </div>
  );
}
