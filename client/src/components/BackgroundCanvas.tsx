import { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  speed: number;
  hue: 'gold' | 'sage' | 'rose' | 'white';
}

interface BackgroundCanvasProps {
  presetId: string;
  energyRef?: React.MutableRefObject<number>;
  className?: string;
}

function makeParticles(count: number): Particle[] {
  const hues: Particle['hue'][] = ['gold', 'gold', 'gold', 'sage', 'white'];
  return Array.from({ length: count }, (_, i) => ({
    x: (Math.sin(i * 12.9898) * 43758.5453) % 1 < 0
      ? Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1)
      : (Math.sin(i * 12.9898) * 43758.5453) % 1,
    y: Math.abs((Math.sin(i * 78.233 + 1.4) * 43758.5453) % 1),
    vx: (Math.cos(i * 4.1) * 0.008),
    vy: (Math.sin(i * 3.7) * 0.006),
    size: 1 + (i % 4) * 0.65,
    phase: i * 1.13,
    speed: 0.7 + (i % 5) * 0.25,
    hue: hues[i % hues.length],
  }));
}

function drawPineLayer(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  baseY: number,
  color: string,
  seed: number,
  count: number,
  treeHeight: number,
  sway: number,
) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, baseY);

  for (let i = 0; i <= count; i++) {
    const cx = (i / count) * w;
    const hVar = 0.62 + 0.38 * Math.abs(Math.sin(i * 2.13 + seed));
    const th = treeHeight * hVar;
    const halfW = (w / count) * (0.72 + 0.2 * Math.cos(i * 1.7 + seed));
    const topX = cx + Math.sin(sway + i * 0.9) * 3;
    const topY = baseY - th;

    // Soft layered evergreen silhouette
    ctx.lineTo(cx - halfW, baseY);
    ctx.lineTo(cx - halfW * 0.56, baseY - th * 0.38);
    ctx.lineTo(cx - halfW * 0.68, baseY - th * 0.35);
    ctx.lineTo(cx - halfW * 0.32, baseY - th * 0.72);
    ctx.lineTo(cx - halfW * 0.42, baseY - th * 0.68);
    ctx.lineTo(topX, topY);
    ctx.lineTo(cx + halfW * 0.42, baseY - th * 0.68);
    ctx.lineTo(cx + halfW * 0.32, baseY - th * 0.72);
    ctx.lineTo(cx + halfW * 0.68, baseY - th * 0.35);
    ctx.lineTo(cx + halfW * 0.56, baseY - th * 0.38);
    ctx.lineTo(cx + halfW, baseY);
  }

  ctx.lineTo(w, baseY);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
}

export function BackgroundCanvas({
  presetId,
  energyRef,
  className = 'stage-canvas',
}: BackgroundCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<Particle[]>(makeParticles(58));
  const rainRef = useRef<Particle[]>(makeParticles(72));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let lastTime = performance.now();
    let width = 1;
    let height = 1;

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

    const drawFireflies = (tSec: number, energy: number, count: number, boost = 1) => {
      const list = particlesRef.current;
      for (let i = 0; i < Math.min(count, list.length); i++) {
        const p = list[i];
        const x = ((p.x + Math.sin(tSec * 0.22 * p.speed + p.phase) * 0.035) % 1 + 1) % 1;
        const y = ((p.y + Math.cos(tSec * 0.18 * p.speed + p.phase * 1.3) * 0.03) % 1 + 1) % 1;
        const pulse = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(tSec * 1.4 * p.speed + p.phase), 2);
        const alpha = pulse * (0.55 + energy * 0.65) * boost;
        const px = x * width;
        const py = y * height;
        const radius = (8 + p.size * 5) * (1 + energy * 0.35);

        const grad = ctx.createRadialGradient(px, py, 0, px, py, radius);
        grad.addColorStop(0, `rgba(255, 243, 196, ${Math.min(1, alpha)})`);
        grad.addColorStop(0.32, `rgba(247, 208, 112, ${alpha * 0.45})`);
        grad.addColorStop(1, 'rgba(247, 208, 112, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgba(255, 250, 224, ${Math.min(1, alpha + 0.15)})`;
        ctx.beginPath();
        ctx.arc(px, py, p.size * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const drawStars = (tSec: number, count: number, maxY = 0.78) => {
      const list = particlesRef.current;
      for (let i = 0; i < Math.min(count, list.length); i++) {
        const p = list[i];
        const px = p.x * width;
        const py = p.y * maxY * height;
        const twinkle = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(tSec * 1.6 * p.speed + p.phase * 2.1));
        ctx.fillStyle = `rgba(242, 236, 222, ${twinkle * 0.7})`;
        ctx.beginPath();
        ctx.arc(px, py, p.size * 0.55, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const tSec = now / 1000;
      const energy = energyRef?.current ?? 0;

      // Advance drifting particles slowly
      for (const p of particlesRef.current) {
        p.x = (p.x + p.vx * dt + 1) % 1;
        p.y = (p.y + p.vy * dt + 1) % 1;
      }

      if (presetId === 'firefly-woods') {
        const sky = ctx.createLinearGradient(0, 0, 0, height);
        sky.addColorStop(0, '#09110e');
        sky.addColorStop(0.45, '#12211b');
        sky.addColorStop(1, '#080e0b');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, width, height);

        // Soft moon glow nestled behind the canopy
        const moonX = width * 0.68;
        const moonY = height * 0.25;
        const moonGlow = ctx.createRadialGradient(moonX, moonY, 0, moonX, moonY, height * (0.45 + energy * 0.08));
        moonGlow.addColorStop(0, `rgba(252, 232, 178, ${0.22 + energy * 0.09})`);
        moonGlow.addColorStop(0.4, 'rgba(130, 172, 148, 0.08)');
        moonGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = moonGlow;
        ctx.fillRect(0, 0, width, height);

        drawStars(tSec, 34, 0.62);

        // Soft drifting mist band
        const mist = ctx.createLinearGradient(0, height * 0.56, 0, height * 0.9);
        mist.addColorStop(0, 'rgba(154, 189, 168, 0)');
        mist.addColorStop(0.5, `rgba(154, 189, 168, ${0.07 + energy * 0.04})`);
        mist.addColorStop(1, 'rgba(154, 189, 168, 0)');
        ctx.fillStyle = mist;
        ctx.fillRect(0, height * 0.56, width, height * 0.34);

        // Three parallax pine layers
        drawPineLayer(ctx, width, height, height * 0.8, '#0f1c16', 1.2, 18, height * 0.26, tSec * 0.45);
        drawPineLayer(ctx, width, height, height * 0.88, '#0b1511', 3.7, 13, height * 0.34, tSec * 0.55);
        drawPineLayer(ctx, width, height, height * 0.96, '#070c0a', 6.1, 9, height * 0.32, tSec * 0.65);

        drawFireflies(tSec, energy, 36);
      } else if (presetId === 'starlit-clearing') {
        const sky = ctx.createLinearGradient(0, 0, 0, height);
        sky.addColorStop(0, '#070b16');
        sky.addColorStop(0.58, '#10192b');
        sky.addColorStop(1, '#0b1311');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, width, height);

        const halo = ctx.createRadialGradient(width * 0.5, height * 0.42, 0, width * 0.5, height * 0.42, Math.max(width, height) * 0.5);
        halo.addColorStop(0, `rgba(184, 198, 232, ${0.14 + energy * 0.08})`);
        halo.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = halo;
        ctx.fillRect(0, 0, width, height);

        drawStars(tSec, 56, 0.9);
        drawPineLayer(ctx, width, height, height * 0.96, '#080e14', 2.2, 14, height * 0.22, tSec * 0.3);
        drawFireflies(tSec, energy, 14, 0.7);
      } else if (presetId === 'lantern-rain') {
        const sky = ctx.createLinearGradient(0, 0, 0, height);
        sky.addColorStop(0, '#14120f');
        sky.addColorStop(0.55, '#191d1a');
        sky.addColorStop(1, '#0d110f');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, width, height);

        // Warm hanging lantern pools
        const lanterns = [
          { x: 0.22, y: 0.2 },
          { x: 0.78, y: 0.25 },
          { x: 0.5, y: 0.13 },
        ];
        for (const l of lanterns) {
          const lx = l.x * width + Math.sin(tSec * 0.7 + l.x * 9) * 5;
          const ly = l.y * height;
          const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, height * (0.36 + energy * 0.07));
          g.addColorStop(0, `rgba(255, 224, 160, ${0.28 + energy * 0.12})`);
          g.addColorStop(0.35, 'rgba(242, 178, 96, 0.1)');
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, width, height);
          ctx.fillStyle = '#ffefbe';
          ctx.beginPath();
          ctx.arc(lx, ly, 4, 0, Math.PI * 2);
          ctx.fill();
        }

        // Soft diagonal rain
        ctx.strokeStyle = 'rgba(220, 226, 214, 0.16)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (const r of rainRef.current) {
          r.y = (r.y + dt * (0.42 + r.speed * 0.25)) % 1;
          r.x = (r.x + dt * 0.045) % 1;
          const rx = r.x * width;
          const ry = r.y * height;
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - 4, ry + 18 + r.size * 6);
        }
        ctx.stroke();

        drawPineLayer(ctx, width, height, height * 0.96, '#0a0f0c', 4.3, 12, height * 0.22, tSec * 0.4);
      } else if (presetId === 'moss-aurora') {
        const sky = ctx.createLinearGradient(0, 0, 0, height);
        sky.addColorStop(0, '#071113');
        sky.addColorStop(0.6, '#0d1b18');
        sky.addColorStop(1, '#070e0c');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, width, height);

        const bands = [
          { color: 'rgba(116, 198, 160,', y: 0.34, amp: 0.09, speed: 0.32, phase: 0 },
          { color: 'rgba(168, 152, 220,', y: 0.28, amp: 0.08, speed: 0.24, phase: 2.1 },
          { color: 'rgba(247, 208, 112,', y: 0.42, amp: 0.05, speed: 0.19, phase: 4.3 },
        ];
        for (const b of bands) {
          const cx = width * (0.5 + Math.sin(tSec * b.speed + b.phase) * 0.22);
          const cy = height * (b.y + Math.cos(tSec * b.speed * 0.8 + b.phase) * b.amp);
          const rx = width * (0.48 + energy * 0.08);
          const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rx);
          g.addColorStop(0, `${b.color}${0.22 + energy * 0.1})`);
          g.addColorStop(0.55, `${b.color}0.06)`);
          g.addColorStop(1, `${b.color}0)`);
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, width, height);
        }

        drawStars(tSec, 30, 0.7);
        drawPineLayer(ctx, width, height, height * 0.94, '#070d0b', 5.2, 16, height * 0.24, tSec * 0.4);
        drawFireflies(tSec, energy, 18, 0.75);
      } else if (presetId === 'twilight-pond') {
        const sky = ctx.createLinearGradient(0, 0, 0, height);
        sky.addColorStop(0, '#0d1520');
        sky.addColorStop(0.45, '#112124');
        sky.addColorStop(1, '#081013');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, width, height);

        // Soft moon reflection
        const mx = width * 0.5;
        const my = height * 0.24;
        const moon = ctx.createRadialGradient(mx, my, 0, mx, my, height * 0.22);
        moon.addColorStop(0, 'rgba(245, 236, 210, 0.32)');
        moon.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = moon;
        ctx.fillRect(0, 0, width, height);

        // Shimmering water lines
        for (let i = 0; i < 20; i++) {
          const y = height * (0.48 + i * 0.025);
          const half = width * (0.04 + (i * 0.015) + Math.sin(tSec * 1.1 + i * 0.9) * 0.02);
          ctx.strokeStyle = `rgba(242, 230, 198, ${(0.18 - i * 0.007) * (1 + energy * 0.5)})`;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(mx - half, y);
          ctx.lineTo(mx + half, y);
          ctx.stroke();
        }
        drawFireflies(tSec, energy, 18, 0.8);
      } else if (presetId === 'vinyl-cabin') {
        const bg = ctx.createRadialGradient(width * 0.5, height * 0.5, 0, width * 0.5, height * 0.5, Math.max(width, height) * 0.65);
        bg.addColorStop(0, `rgba(110, 72, 46, ${0.42 + energy * 0.14})`);
        bg.addColorStop(0.55, '#1d1410');
        bg.addColorStop(1, '#0e0a08');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, width, height);

        // Faint rotating vinyl grooves
        ctx.save();
        ctx.translate(width * 0.5, height * 0.5);
        ctx.rotate(tSec * 0.09);
        const maxR = Math.min(width, height) * 0.44;
        for (let r = maxR * 0.24; r < maxR; r += 11) {
          ctx.strokeStyle = `rgba(247, 208, 112, ${0.055 + (Math.sin(r) > 0 ? 0.02 : 0) + energy * 0.03})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(230, 169, 120, 0.12)';
        ctx.beginPath();
        ctx.arc(0, 0, maxR * 0.16 * (1 + energy * 0.08), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        drawFireflies(tSec, energy, 14, 0.6);
      } else if (presetId === 'pastel-dusk') {
        const sky = ctx.createLinearGradient(0, 0, width, height);
        sky.addColorStop(0, '#221a28');
        sky.addColorStop(0.52, '#2d2229');
        sky.addColorStop(1, '#18151f');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, width, height);

        const clouds = [
          { x: 0.28, y: 0.34, c: 'rgba(230, 169, 160,', r: 0.42, p: 0 },
          { x: 0.72, y: 0.58, c: 'rgba(184, 176, 216,', r: 0.45, p: 1.8 },
          { x: 0.5, y: 0.72, c: 'rgba(247, 208, 112,', r: 0.35, p: 3.4 },
        ];
        for (const cl of clouds) {
          const cx = width * (cl.x + Math.sin(tSec * 0.16 + cl.p) * 0.06);
          const cy = height * (cl.y + Math.cos(tSec * 0.13 + cl.p) * 0.05);
          const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(width, height) * cl.r);
          g.addColorStop(0, `${cl.c}${0.22 + energy * 0.08})`);
          g.addColorStop(1, `${cl.c}0)`);
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, width, height);
        }
        drawFireflies(tSec, energy, 20, 0.72);
      } else {
        // parchment-sketch (light calm mode)
        const bg = ctx.createRadialGradient(width * 0.5, height * 0.36, 0, width * 0.5, height * 0.5, Math.max(width, height) * 0.72);
        bg.addColorStop(0, '#fcf8ef');
        bg.addColorStop(1, '#eae1cd');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, width, height);

        const spacing = 36;
        ctx.fillStyle = `rgba(110, 102, 84, ${0.15 + energy * 0.08})`;
        for (let y = spacing / 2; y < height; y += spacing) {
          for (let x = spacing / 2; x < width; x += spacing) {
            ctx.beginPath();
            ctx.arc(x, y, 1.25, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [presetId, energyRef]);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}
