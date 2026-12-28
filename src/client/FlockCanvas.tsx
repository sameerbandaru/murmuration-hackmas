import { useEffect, useRef } from 'react';

interface Bird {
  x: number;
  y: number;
  vx: number;
  vy: number;
  group: number;
}

const COLORS = ['#d7ff64', '#ff8a66', '#80cfff'];

export function FlockCanvas({ active, traceCount, done }: { active: boolean; traceCount: number; done: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef({ active, done, pulse: 0 });
  stateRef.current = { ...stateRef.current, active, done };

  useEffect(() => {
    stateRef.current.pulse = 1;
  }, [traceCount]);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    let width = 0;
    let height = 0;
    let frame = 0;
    let birds: Bird[] = [];

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!birds.length) {
        birds = Array.from({ length: 84 }, (_, index) => ({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: (Math.random() - 0.5) * 2,
          vy: (Math.random() - 0.5) * 2,
          group: index % 3,
        }));
      }
    };

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    const draw = (time: number) => {
      const { active: isActive, done: isDone, pulse } = stateRef.current;
      stateRef.current.pulse = Math.max(0, pulse - 0.015);
      ctx.fillStyle = `rgba(8, 12, 11, ${isDone ? 0.18 : 0.28})`;
      ctx.fillRect(0, 0, width, height);

      const centers = [0.22, 0.5, 0.78].map((x, index) => ({
        x: width * x,
        y: height * (0.46 + Math.sin(time * 0.00045 + index * 2) * 0.14),
      }));

      for (const bird of birds) {
        let alignX = 0;
        let alignY = 0;
        let cohesionX = 0;
        let cohesionY = 0;
        let separateX = 0;
        let separateY = 0;
        let neighbours = 0;

        for (const other of birds) {
          if (other === bird) continue;
          const dx = other.x - bird.x;
          const dy = other.y - bird.y;
          const distance = Math.hypot(dx, dy);
          if (distance < 58) {
            alignX += other.vx;
            alignY += other.vy;
            cohesionX += other.x;
            cohesionY += other.y;
            neighbours++;
          }
          if (distance < 22 && distance > 0) {
            separateX -= dx / distance;
            separateY -= dy / distance;
          }
        }

        if (neighbours) {
          bird.vx += (alignX / neighbours - bird.vx) * 0.018;
          bird.vy += (alignY / neighbours - bird.vy) * 0.018;
          bird.vx += (cohesionX / neighbours - bird.x) * 0.00045;
          bird.vy += (cohesionY / neighbours - bird.y) * 0.00045;
        }
        bird.vx += separateX * 0.035;
        bird.vy += separateY * 0.035;

        const center = centers[bird.group];
        const pull = isDone ? 0.0018 : isActive ? 0.00065 : 0.00025;
        bird.vx += (center.x - bird.x) * pull;
        bird.vy += (center.y - bird.y) * pull;
        bird.vx += Math.sin(time * 0.001 + bird.y * 0.02) * 0.006;
        bird.vy += Math.cos(time * 0.0008 + bird.x * 0.015) * 0.006;

        const speed = Math.hypot(bird.vx, bird.vy);
        const maxSpeed = isDone ? 1.25 : isActive ? 2.5 : 1.55;
        const minSpeed = 0.55;
        if (speed > maxSpeed) {
          bird.vx = (bird.vx / speed) * maxSpeed;
          bird.vy = (bird.vy / speed) * maxSpeed;
        } else if (speed < minSpeed && speed > 0) {
          bird.vx = (bird.vx / speed) * minSpeed;
          bird.vy = (bird.vy / speed) * minSpeed;
        }

        bird.x += bird.vx;
        bird.y += bird.vy;
        if (bird.x < -20) bird.x = width + 20;
        if (bird.x > width + 20) bird.x = -20;
        if (bird.y < -20) bird.y = height + 20;
        if (bird.y > height + 20) bird.y = -20;

        const angle = Math.atan2(bird.vy, bird.vx);
        const size = 3.2 + pulse * 2.4;
        ctx.save();
        ctx.translate(bird.x, bird.y);
        ctx.rotate(angle);
        ctx.fillStyle = COLORS[bird.group];
        ctx.globalAlpha = 0.82;
        ctx.beginPath();
        ctx.moveTo(size * 1.8, 0);
        ctx.lineTo(-size, size * 0.72);
        ctx.lineTo(-size * 0.45, 0);
        ctx.lineTo(-size, -size * 0.72);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      if (pulse > 0) {
        ctx.strokeStyle = `rgba(215,255,100,${pulse * 0.22})`;
        ctx.lineWidth = 1;
        for (const center of centers) {
          ctx.beginPath();
          ctx.arc(center.x, center.y, 18 + (1 - pulse) * 70, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      frame = requestAnimationFrame(draw);
    };

    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);

  return <canvas ref={canvasRef} className="flock-canvas" aria-hidden="true" />;
}

export function BirdMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <path d="M3 18.5 13.2 15 29 5 22.4 18l-8.2 2.2L5 27l2.2-7.4L3 18.5Z" fill="currentColor" />
    </svg>
  );
}
