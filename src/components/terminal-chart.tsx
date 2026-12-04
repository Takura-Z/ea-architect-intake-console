import { useEffect, useRef } from 'react';
export function TerminalChart() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const draw = () => {
      const ctx = element.getContext('2d');
      if (!ctx) return;
      const { width, height } = element.getBoundingClientRect();
      const ratio = window.devicePixelRatio || 1;
      element.width = width * ratio; element.height = height * ratio; ctx.scale(ratio, ratio);
      const style = getComputedStyle(element);
      const color = style.getPropertyValue('--primary').trim();
      ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 1;
      const values = [0.72, 0.68, 0.71, 0.62, 0.64, 0.58, 0.61, 0.54, 0.49, 0.52, 0.44, 0.48, 0.39, 0.42, 0.32, 0.35, 0.27, 0.3, 0.23, 0.26, 0.2, 0.24, 0.16, 0.19];
      const start = width * 0.55;
      values.forEach((value, index) => {
        const x = start + index * width * 0.021;
        const y = height * value;
        const up = index % 3 !== 0;
        ctx.globalAlpha = up ? 0.48 : 0.19;
        ctx.beginPath(); ctx.moveTo(x, y - 15); ctx.lineTo(x, y + 18); ctx.stroke();
        if (up) ctx.fillRect(x - 4, y - 6, 8, 14); else ctx.strokeRect(x - 4, y - 6, 8, 14);
      });
      ctx.globalAlpha = 0.15; ctx.setLineDash([4, 6]); ctx.beginPath(); ctx.moveTo(start, height * 0.22); ctx.lineTo(width, height * 0.22); ctx.stroke();
      if (width > 767) { ctx.globalAlpha = 0.5; ctx.font = '10px "Courier New", monospace'; ctx.fillText('STRATEGY → EXECUTION', width * 0.76, height * 0.77); }
    };
    const observer = new ResizeObserver(draw); observer.observe(element); draw();
    return () => observer.disconnect();
  }, []);
  return <canvas className="hero-chart" ref={canvas} aria-hidden="true" />;
}