import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import type { PulseKind, TrailStyle } from '@the-cursor-dance/shared';

interface TrailPoint {
  x: number;
  y: number;
  age: number;
  maxAge: number;
  color: string;
}

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  maxAge: number;
  size: number;
  color: string;
  glyph?: 'dot' | 'heart' | 'star';
}

interface RippleRing {
  x: number;
  y: number;
  age: number;
  maxAge: number;
  color: string;
  maxRadius: number;
}

export interface EffectsCanvasHandle {
  emitMove(
    id: string,
    x: number,
    y: number,
    color: string,
    trail: TrailStyle,
  ): void;
  emitPulse(x: number, y: number, color: string, kind: PulseKind): void;
}

export const EffectsCanvas = forwardRef<EffectsCanvasHandle>(
  function EffectsCanvas(_, ref) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const ribbonsRef = useRef<Map<string, TrailPoint[]>>(new Map());
    const sparksRef = useRef<SparkParticle[]>([]);
    const ripplesRef = useRef<RippleRing[]>([]);
    const lastEmitPosRef = useRef<Map<string, { x: number; y: number; t: number }>>(
      new Map(),
    );

    useImperativeHandle(ref, () => ({
      emitMove(id, x, y, color, trail) {
        if (trail === 'none') return;
        const now = performance.now();
        const prev = lastEmitPosRef.current.get(id);
        const dist = prev ? Math.hypot(x - prev.x, y - prev.y) : 1;
        if (prev && dist < 0.0025 && now - prev.t < 45) return;
        lastEmitPosRef.current.set(id, { x, y, t: now });

        if (trail === 'ribbon') {
          const list = ribbonsRef.current.get(id) ?? [];
          list.push({ x, y, age: 0, maxAge: 0.72, color });
          if (list.length > 72) list.shift();
          ribbonsRef.current.set(id, list);
        } else if (trail === 'pollen') {
          const count = dist > 0.025 ? 3 : dist > 0.008 ? 2 : 1;
          for (let i = 0; i < count; i++) {
            sparksRef.current.push({
              x: x + (Math.random() - 0.5) * 0.008,
              y: y + (Math.random() - 0.5) * 0.008,
              vx: (Math.random() - 0.5) * 0.022,
              vy: -0.006 - Math.random() * 0.018,
              age: 0,
              maxAge: 0.65 + Math.random() * 0.55,
              size: 1.5 + Math.random() * 2.4,
              color,
              glyph: 'dot',
            });
          }
          if (sparksRef.current.length > 260) {
            sparksRef.current.splice(0, sparksRef.current.length - 260);
          }
        } else if (trail === 'echo') {
          if (!prev || dist > 0.022 || now - prev.t > 120) {
            ripplesRef.current.push({
              x,
              y,
              age: 0,
              maxAge: 0.85,
              color,
              maxRadius: 34,
            });
          }
        }
      },

      emitPulse(x, y, color, kind) {
        if (kind === 'ripple') {
          ripplesRef.current.push({
            x,
            y,
            age: 0,
            maxAge: 1.1,
            color,
            maxRadius: 92,
          });
          ripplesRef.current.push({
            x,
            y,
            age: -0.14,
            maxAge: 1.0,
            color,
            maxRadius: 60,
          });
          return;
        }

        if (kind === 'fireflies') {
          for (let i = 0; i < 14; i++) {
            const angle = (Math.PI * 2 * i) / 14 + Math.random() * 0.3;
            const speed = 0.04 + Math.random() * 0.07;
            sparksRef.current.push({
              x,
              y,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed - 0.015,
              age: 0,
              maxAge: 1.05 + Math.random() * 0.55,
              size: 2.2 + Math.random() * 2.2,
              color: i % 2 === 0 ? '#ffe9a8' : color,
              glyph: 'dot',
            });
          }
          return;
        }

        const glyph = kind === 'heart' ? 'heart' : 'star';
        const tint = kind === 'heart' ? '#e6a9a0' : '#ffe9a8';
        for (let i = 0; i < 7; i++) {
          sparksRef.current.push({
            x: x + (Math.random() - 0.5) * 0.04,
            y: y + (Math.random() - 0.5) * 0.025,
            vx: (Math.random() - 0.5) * 0.055,
            vy: -0.055 - Math.random() * 0.06,
            age: 0,
            maxAge: 1.35 + Math.random() * 0.45,
            size: 7 + Math.random() * 5,
            color: tint,
            glyph,
          });
        }
      },
    }));

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      let raf = 0;
      let width = 1;
      let height = 1;
      let lastTime = performance.now();

      const resize = () => {
        const rect = canvas.getBoundingClientRect();
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        width = Math.max(1, rect.width);
        height = Math.max(1, rect.height);
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      };

      const observer = new ResizeObserver(resize);
      observer.observe(canvas);
      resize();

      const drawHeart = (px: number, py: number, s: number, color: string, alpha: number) => {
        ctx.save();
        ctx.translate(px, py);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(0, s * 0.35);
        ctx.bezierCurveTo(-s, -s * 0.4, -s * 0.65, -s * 1.15, 0, -s * 0.45);
        ctx.bezierCurveTo(s * 0.65, -s * 1.15, s, -s * 0.4, 0, s * 0.35);
        ctx.fill();
        ctx.restore();
      };

      const drawStar = (px: number, py: number, s: number, color: string, alpha: number) => {
        ctx.save();
        ctx.translate(px, py);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.lineTo(s * 0.28, -s * 0.28);
        ctx.lineTo(s, 0);
        ctx.lineTo(s * 0.28, s * 0.28);
        ctx.lineTo(0, s);
        ctx.lineTo(-s * 0.28, s * 0.28);
        ctx.lineTo(-s, 0);
        ctx.lineTo(-s * 0.28, -s * 0.28);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      };

      const render = (now: number) => {
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;
        ctx.clearRect(0, 0, width, height);

        // Ribbons
        for (const [id, points] of ribbonsRef.current) {
          for (const p of points) p.age += dt;
          while (points.length > 0 && points[0].age >= points[0].maxAge) {
            points.shift();
          }
          if (points.length === 0) {
            ribbonsRef.current.delete(id);
            continue;
          }
          ctx.lineCap = 'round';
          for (let i = 1; i < points.length; i++) {
            const a = points[i - 1];
            const b = points[i];
            const life = Math.max(0, 1 - b.age / b.maxAge);
            ctx.strokeStyle = b.color;
            ctx.globalAlpha = life * 0.62;
            ctx.lineWidth = Math.max(1, life * 6.5);
            ctx.beginPath();
            ctx.moveTo(a.x * width, a.y * height);
            ctx.lineTo(b.x * width, b.y * height);
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
        }

        // Ripples
        const ripples = ripplesRef.current;
        for (let i = ripples.length - 1; i >= 0; i--) {
          const r = ripples[i];
          r.age += dt;
          if (r.age >= r.maxAge) {
            ripples.splice(i, 1);
            continue;
          }
          if (r.age < 0) continue;
          const progress = r.age / r.maxAge;
          const eased = 1 - Math.pow(1 - progress, 3);
          const alpha = (1 - progress) * 0.58;
          ctx.strokeStyle = r.color;
          ctx.globalAlpha = alpha;
          ctx.lineWidth = Math.max(0.8, (1 - progress) * 2.4);
          ctx.beginPath();
          ctx.arc(r.x * width, r.y * height, eased * r.maxRadius, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;

        // Pollen & reactions
        const sparks = sparksRef.current;
        for (let i = sparks.length - 1; i >= 0; i--) {
          const s = sparks[i];
          s.age += dt;
          if (s.age >= s.maxAge) {
            sparks.splice(i, 1);
            continue;
          }
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          s.vx *= 0.985;
          const progress = s.age / s.maxAge;
          const alpha = Math.pow(1 - progress, 1.5);
          const px = s.x * width;
          const py = s.y * height;

          if (s.glyph === 'heart') {
            drawHeart(px, py, s.size * (0.9 + progress * 0.25), s.color, alpha);
          } else if (s.glyph === 'star') {
            drawStar(px, py, s.size * (0.85 + progress * 0.25), s.color, alpha);
          } else {
            const radius = s.size * 3.1;
            const grad = ctx.createRadialGradient(px, py, 0, px, py, radius);
            grad.addColorStop(0, s.color);
            grad.addColorStop(1, 'rgba(247, 208, 112, 0)');
            ctx.globalAlpha = alpha * 0.78;
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(px, py, radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
          }
        }

        raf = requestAnimationFrame(render);
      };

      raf = requestAnimationFrame(render);
      return () => {
        cancelAnimationFrame(raf);
        observer.disconnect();
      };
    }, []);

    return <canvas ref={canvasRef} className="stage-canvas" aria-hidden="true" />;
  },
);
