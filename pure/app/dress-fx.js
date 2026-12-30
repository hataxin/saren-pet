'use strict';
// Shared 60fps magical costume-change FX (twirl + glowing ribbons + themed particle burst).
// Works identically on desktop pet (.pet-actor + .pet-fx) and Teahouse preview (#actorWrap + #stageFx).
(function initDressFx(global) {
  function drawPetal(ctx, r, col) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.bezierCurveTo(r * 0.78, -r * 0.72, r * 0.85, r * 0.45, 0, r * 0.88);
    ctx.bezierCurveTo(-r * 0.85, r * 0.45, -r * 0.78, -r * 0.72, 0, -r);
    ctx.fill();
  }
  function drawBubble(ctx, r, col) {
    ctx.strokeStyle = col;
    ctx.lineWidth = Math.max(1.2, r * 0.22);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(-r * 0.32, -r * 0.32, r * 0.26, 0, Math.PI * 2);
    ctx.fill();
  }
  function drawSnow(ctx, r, col) {
    ctx.strokeStyle = col;
    ctx.lineWidth = Math.max(1.2, r * 0.2);
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -r);
      ctx.moveTo(-r * 0.32, -r * 0.62);
      ctx.lineTo(0, -r * 0.38);
      ctx.lineTo(r * 0.32, -r * 0.62);
      ctx.stroke();
    }
  }
  function drawSpark(ctx, r, col) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.25);
    ctx.quadraticCurveTo(r * 0.22, -r * 0.22, r * 1.1, 0);
    ctx.quadraticCurveTo(r * 0.22, r * 0.22, 0, r * 1.25);
    ctx.quadraticCurveTo(-r * 0.22, r * 0.22, -r * 1.1, 0);
    ctx.quadraticCurveTo(-r * 0.22, -r * 0.22, 0, -r * 1.25);
    ctx.fill();
  }

  function runDressFx(opts) {
    const { canvas, targetEl, theme, onSwap, onDone } = opts;
    const reduced = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || !canvas || !targetEl) {
      if (onSwap) onSwap();
      const t = setTimeout(() => { if (onDone) onDone(); }, 16);
      return () => clearTimeout(t);
    }

    const palette = theme || { primary: '#e24c5c', secondary: '#ffd36b', glow: '#fff2d8', shape: 'petal' };
    const dpr = Math.min(2, global.devicePixelRatio || 1);
    const cssW = Math.max(220, Math.round(canvas.clientWidth || canvas.offsetWidth || 380));
    const cssH = Math.max(220, Math.round(canvas.clientHeight || canvas.offsetHeight || 380));
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    const ctx = canvas.getContext('2d');
    const cx = cssW * 0.5;
    const cy = cssH * (opts.centerYRatio ?? 0.52);
    const scaleRef = Math.min(cssW, cssH) / 360;

    // Pre-generate gather & burst particles
    const gather = Array.from({ length: 24 }, (_, i) => ({
      ang: (i / 24) * Math.PI * 2 + (i % 3) * 0.22,
      rad: (82 + (i * 37) % 88) * scaleRef,
      spin: 4.8 + (i % 5) * 0.55,
      size: (4.2 + (i % 4) * 1.8) * scaleRef,
      col: i % 3 === 0 ? palette.secondary : i % 3 === 1 ? palette.primary : '#ffffff',
      star: i % 3 === 0
    }));
    const burst = Array.from({ length: 38 }, (_, i) => {
      const a = (i / 38) * Math.PI * 2 + ((i * 19) % 10) * 0.04;
      const spd = (115 + ((i * 53) % 145)) * scaleRef;
      return {
        x: cx, y: cy,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 26 * scaleRef,
        rot: a,
        vrot: ((i % 2 ? 1 : -1) * (2.5 + (i % 5) * 1.1)),
        size: (4.8 + (i % 5) * 2.1) * scaleRef,
        col: i % 4 === 0 ? '#ffffff' : i % 3 === 0 ? palette.secondary : palette.primary,
        star: i % 4 === 0 || i % 5 === 0
      };
    });

    const SWAP_MS = 430;
    const TOTAL_MS = 1180;
    let swapped = false;
    let cancelled = false;
    let rafId = null;
    let lastT = performance.now();
    const t0 = lastT;

    const resetVisual = () => {
      targetEl.style.transform = '';
      targetEl.style.filter = '';
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };

    const drawShape = (p, alpha) => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      if (p.star) drawSpark(ctx, p.size * 0.9, p.col);
      else if (palette.shape === 'bubble') drawBubble(ctx, p.size * 0.85, p.col);
      else if (palette.shape === 'snow') drawSnow(ctx, p.size * 1.05, p.col);
      else if (palette.shape === 'spark') drawSpark(ctx, p.size * 1.05, p.col);
      else drawPetal(ctx, p.size, p.col);
      ctx.restore();
    };

    const frame = (now) => {
      if (cancelled) return;
      const dt = Math.min(0.05, (now - lastT) / 1000);
      lastT = now;
      const elapsed = now - t0;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);

      if (elapsed < SWAP_MS) {
        const u = elapsed / SWAP_MS;
        const ease = u * u * (3 - 2 * u);
        const sx = Math.max(0.04, Math.cos(u * Math.PI * 0.5));
        const dy = -14 * scaleRef * Math.sin(u * Math.PI * 0.5);
        targetEl.style.transform = `translateY(${dy.toFixed(1)}px) scaleX(${sx.toFixed(4)})`;
        targetEl.style.filter = `brightness(${(1 + 0.95 * u * u).toFixed(2)}) drop-shadow(0 0 ${(14 * u).toFixed(1)}px ${palette.secondary})`;

        // Swirling energy ribbons
        for (let r = 0; r < 3; r++) {
          const baseA = u * 7.2 + (r * Math.PI * 2) / 3;
          const rad = (108 - 72 * ease) * scaleRef;
          ctx.save();
          ctx.strokeStyle = r === 1 ? palette.secondary : palette.primary;
          ctx.globalAlpha = 0.25 + 0.55 * u;
          ctx.lineWidth = (3.4 - 1.2 * u) * scaleRef;
          ctx.lineCap = 'round';
          ctx.beginPath();
          for (let s = 0; s <= 14; s++) {
            const f = s / 14;
            const a = baseA - f * 1.45;
            const rr = rad * (1 + f * 0.32);
            const px = cx + Math.cos(a) * rr;
            const py = cy + Math.sin(a) * rr * 0.56 - (1 - f) * 18 * scaleRef * u;
            if (s === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
          ctx.restore();
        }

        // Gathering particles
        for (const p of gather) {
          const a = p.ang + u * p.spin;
          const rr = p.rad * (1 - 0.84 * ease);
          drawShape({
            x: cx + Math.cos(a) * rr,
            y: cy + Math.sin(a) * rr * 0.78 - 10 * scaleRef * u,
            rot: a * 1.4,
            size: p.size * (0.7 + 0.5 * u),
            col: p.col,
            star: p.star
          }, Math.min(1, u * 2.4));
        }

        // Core flash buildup
        if (u > 0.45) {
          const b = (u - 0.45) / 0.55;
          const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, (28 + 86 * b) * scaleRef);
          grad.addColorStop(0, `rgba(255,255,255,${(0.92 * b).toFixed(3)})`);
          grad.addColorStop(0.45, palette.glow);
          grad.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.save();
          ctx.globalAlpha = b * 0.92;
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(cx, cy, (28 + 86 * b) * scaleRef, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      } else {
        if (!swapped) {
          swapped = true;
          if (onSwap) onSwap();
        }
        const v = Math.min(1, (elapsed - SWAP_MS) / (TOTAL_MS - SWAP_MS));
        if (v < 0.4) {
          const p = v / 0.4;
          const easeOut = 1 - Math.pow(1 - p, 3);
          const bounce = 1 + 0.065 * Math.sin(p * Math.PI);
          const sx = (0.04 + 0.96 * easeOut) * bounce;
          const sy = 1 + 0.03 * Math.sin(p * Math.PI);
          const dy = -14 * scaleRef * (1 - easeOut);
          targetEl.style.transform = `translateY(${dy.toFixed(1)}px) scale(${sx.toFixed(4)},${sy.toFixed(4)})`;
          targetEl.style.filter = p < 0.85
            ? `brightness(${(1 + 0.95 * (1 - p) * (1 - p)).toFixed(2)}) drop-shadow(0 0 ${(14 * (1 - p)).toFixed(1)}px ${palette.secondary})`
            : '';
        } else {
          targetEl.style.transform = '';
          targetEl.style.filter = '';
        }

        // Peak radial flash decay + expanding halo ring
        if (v < 0.48) {
          const d = 1 - v / 0.48;
          const flashR = (112 + 34 * (1 - d)) * scaleRef;
          const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, flashR);
          grad.addColorStop(0, `rgba(255,255,255,${(0.95 * d * d).toFixed(3)})`);
          grad.addColorStop(0.4, palette.glow);
          grad.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.save();
          ctx.globalAlpha = d * 0.88;
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(cx, cy, flashR, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          // Expanding halo ring
          ctx.save();
          ctx.strokeStyle = palette.secondary;
          ctx.globalAlpha = d * 0.82;
          ctx.lineWidth = (5 * d + 1) * scaleRef;
          ctx.beginPath();
          ctx.arc(cx, cy, (24 + 118 * (1 - d * d)) * scaleRef, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Outward themed particle burst
        const fade = v < 0.55 ? 1 : 1 - (v - 0.55) / 0.45;
        for (const p of burst) {
          p.vx *= Math.pow(0.08, dt);
          p.vy = p.vy * Math.pow(0.12, dt) + 52 * scaleRef * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.rot += p.vrot * dt;
          drawShape(p, fade * (0.75 + 0.25 * Math.sin(elapsed * 0.018 + p.rot)));
        }
      }

      if (elapsed < TOTAL_MS) {
        rafId = requestAnimationFrame(frame);
      } else {
        resetVisual();
        if (onDone) onDone();
      }
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelled = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      resetVisual();
    };
  }

  global.SarenDressFx = { run: runDressFx };
})(window);
