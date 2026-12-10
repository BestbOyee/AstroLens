"use client";

import { useEffect, useRef } from "react";

const WIDTH = 640;
const HEIGHT = 480;

/**
 * Simple sketch pad for recording what is visible in the eyepiece.
 *
 * The canvas is white so exported JPEGs are not transparent, and the value is
 * pushed to the parent on every stroke end. The parent should remount this
 * component (via `key`) when switching between observations.
 */
export default function SketchPad({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (value: string | null) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const initialValueRef = useRef(value);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, WIDTH, HEIGHT);

    const initial = initialValueRef.current;
    if (initial) {
      const image = new Image();
      image.onload = () => context.drawImage(image, 0, 0, WIDTH, HEIGHT);
      image.src = initial;
    }
  }, []);

  const pointFromEvent = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };

    const rect = canvas.getBoundingClientRect();

    return {
      x: ((event.clientX - rect.left) / rect.width) * WIDTH,
      y: ((event.clientY - rect.top) / rect.height) * HEIGHT,
    };
  };

  const startStroke = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    canvas.setPointerCapture(event.pointerId);
    drawingRef.current = true;

    const point = pointFromEvent(event);
    lastPointRef.current = point;

    context.fillStyle = "#111827";
    context.beginPath();
    context.arc(point.x, point.y, 1.6, 0, Math.PI * 2);
    context.fill();
  };

  const continueStroke = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;

    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    const last = lastPointRef.current;
    if (!canvas || !context || !last) return;

    const point = pointFromEvent(event);

    context.strokeStyle = "#111827";
    context.lineWidth = 3;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.beginPath();
    context.moveTo(last.x, last.y);
    context.lineTo(point.x, point.y);
    context.stroke();

    lastPointRef.current = point;
  };

  const endStroke = () => {
    if (!drawingRef.current) return;

    drawingRef.current = false;
    lastPointRef.current = null;

    const canvas = canvasRef.current;
    if (!canvas) return;

    onChange(canvas.toDataURL("image/jpeg", 0.7));
  };

  const clear = () => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, WIDTH, HEIGHT);
    onChange(null);
  };

  return (
    <div className="space-y-2">
      <canvas
        ref={canvasRef}
        width={WIDTH}
        height={HEIGHT}
        onPointerDown={startStroke}
        onPointerMove={continueStroke}
        onPointerUp={endStroke}
        onPointerCancel={endStroke}
        onPointerLeave={endStroke}
        className="w-full touch-none rounded-lg border border-observatory-line bg-observatory-950"
        aria-label="Sketch pad"
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] text-observatory-muted">
          Draw with a mouse, stylus, or finger. Sketches are saved with the
          observation as a compressed image.
        </p>
        <button
          type="button"
          onClick={clear}
          className="inline-flex min-h-9 items-center rounded-full border border-observatory-line px-3 text-xs font-medium text-observatory-muted hover:bg-observatory-800 dark:text-observatory-text"
        >
          Clear sketch
        </button>
      </div>
    </div>
  );
}
