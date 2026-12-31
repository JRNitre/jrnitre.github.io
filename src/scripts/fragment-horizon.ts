// The home arc and the vertical timeline are two orientations of the same circle.
let dispose: (() => void) | undefined;

function light(hour: number) {
  if (hour < 5 || hour >= 21) return [131, 155, 252];
  if (hour < 8 || (hour >= 16 && hour < 19)) return [255, 173, 107];
  return hour < 19 ? [173, 213, 255] : [180, 154, 255];
}

export function initFragmentHorizon() {
  dispose?.();
  dispose = undefined;
  const root = document.querySelector<HTMLElement>('[data-fragments]');
  const canvas = root?.querySelector('canvas');
  const ctx = canvas?.getContext('2d');
  if (!root || !canvas || !ctx) return;
  // Swup temporarily transforms the main column. Keep viewport coordinates stable.
  document.body.prepend(canvas);
  const entries = Array.from(root.querySelectorAll('article'));
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const began = performance.now();
  let frame = 0,
    active = -1,
    last = 0;
  let color = light(12);
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(draw);
  };
  const observer = new ResizeObserver(schedule);
  observer.observe(root);
  const ctrl = new AbortController();
  const options = { signal: ctrl.signal, passive: true };
  const nodeOffset = () => (document.documentElement.clientWidth < 768 ? 12 : 16);
  let idle = 0;
  let glide = 0;
  let held = false;
  let pending = false;
  let ownScroll = NaN;

  function interrupt() {
    clearTimeout(idle);
    cancelAnimationFrame(glide);
    glide = 0;
    pending = false;
  }

  function settle() {
    if (held || !pending || !entries.length || document.querySelector('.pswp--open,dialog[open]'))
      return;
    pending = false;
    const from = scrollY;
    const center = innerHeight / 2;
    const offsets = entries.map((el) => el.getBoundingClientRect().top + nodeOffset() - center);
    // Allow the footer to stay in view after scrolling past the final entry.
    if (offsets[offsets.length - 1] < -center * 0.55) return;
    const nearest = offsets.reduce((a, b) => (Math.abs(a) <= Math.abs(b) ? a : b));
    const end = Math.max(
      0,
      Math.min(from + nearest, document.documentElement.scrollHeight - innerHeight)
    );
    const distance = end - from;
    if (Math.abs(distance) < 1) return;
    const duration = Math.min(520, 200 + Math.sqrt(Math.abs(distance)) * 20);
    const begin = performance.now();
    function step(now: number) {
      const t = motion.matches ? 1 : Math.min(1, Math.max(0, (now - begin) / duration));
      // Quintic easing starts and finishes at zero velocity and acceleration.
      const eased = t * t * t * (10 + t * (-15 + 6 * t));
      window.scrollTo({ top: from + distance * eased, behavior: 'instant' });
      ownScroll = scrollY;
      schedule();
      glide = t < 1 ? requestAnimationFrame(step) : 0;
    }
    glide = requestAnimationFrame(step);
  }

  function release() {
    held = false;
    if (pending) {
      clearTimeout(idle);
      idle = window.setTimeout(settle, 150);
    }
  }
  // Trackpad momentum can end in fractional wheel deltas with no scroll event.
  window.addEventListener(
    'wheel',
    () => {
      const moving = pending || !!glide;
      interrupt();
      if (moving && !held) {
        pending = true;
        idle = window.setTimeout(settle, 150);
      }
    },
    options
  );
  window.addEventListener('keydown', interrupt, options);
  function hold() {
    interrupt();
    held = true;
  }
  // Browsers cancel the pointer as soon as a native touch pan starts.
  // Only touchend/touchcancel means the last finger has actually lifted.
  const pointer = (action: () => void) => (event: PointerEvent) => {
    if (event.pointerType !== 'touch') action();
  };
  window.addEventListener('pointerdown', pointer(hold), options);
  window.addEventListener('pointerup', pointer(release), options);
  window.addEventListener('pointercancel', pointer(release), options);
  window.addEventListener('touchstart', hold, options);
  const endTouch = (event: TouchEvent) => {
    if (!event.touches.length) release();
  };
  window.addEventListener('touchend', endTouch, options);
  window.addEventListener('touchcancel', endTouch, options);
  window.addEventListener('resize', interrupt, options);
  window.addEventListener(
    'scroll',
    () => {
      schedule();
      if (scrollY === ownScroll) return;
      ownScroll = NaN;
      interrupt();
      pending = true;
      if (!held) idle = window.setTimeout(settle, 150);
    },
    options
  );
  window.addEventListener('resize', schedule, options);
  motion.addEventListener('change', schedule, options);
  dispose = () => {
    interrupt();
    canvas.remove();
    ctrl.abort();
    observer.disconnect();
    cancelAnimationFrame(frame);
  };

  function draw(now: number) {
    frame = 0;
    if (!ctx || !canvas || !root) return;
    const w = document.documentElement.clientWidth,
      h = innerHeight;
    const dpr = Math.min(devicePixelRatio, 2);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const mobile = w < 768;
    const edge = root.querySelector('header')!.getBoundingClientRect().left;
    const x = edge - (mobile ? 24 : Math.min(64, Math.max(32, w * 0.04)));
    const fall = mobile ? 18 : 36;
    // Sagitta defines a gentle curve at any viewport height.
    const radius = (h * h) / (8 * fall) + fall / 2;
    const arc = (y: number) =>
      x - radius + Math.sqrt(Math.max(0, radius * radius - (y - h / 2) ** 2));
    // Keep the first node reachable even on tall screens. Measure the actual
    // header and month label so font changes don't shift the starting point.
    const focus = h / 2;
    const offset = nodeOffset();
    const positions = entries.map((el) => el.getBoundingClientRect().top + offset);
    if (entries.length) {
      const padding = parseFloat(getComputedStyle(root).paddingTop);
      const top = Math.max(
        16,
        Math.ceil(focus - (entries[0].offsetTop + root.offsetTop + offset - padding))
      );
      if (Math.abs(top - padding) >= 1) {
        root.style.paddingTop = top + 'px';
        schedule();
      }
    }
    let next = 0;
    positions.forEach((y, i) => {
      // Translate the whole entry without tilting its text. Clamp offscreen
      // anchors so a tall image never swings across the horizon.
      const dx = arc(Math.max(0, Math.min(h, y))) - x;
      entries[i].style.transform = `translateX(${dx}px)`;
      if (Math.abs(y - focus) < Math.abs(positions[next] - focus)) next = i;
    });
    if (next !== active) {
      entries[active]?.classList.remove('active');
      entries[next]?.classList.add('active');
      active = next;
    }
    const tone = light(Number(entries[next]?.dataset.hour ?? 12));
    const dt = Math.min(60, now - last);
    last = now;
    const k = motion.matches || !dt ? 1 : 1 - Math.exp(-dt / 85);
    color = color.map((v, i) => v + (tone[i] - v) * k);
    if (color.some((v, i) => Math.abs(v - tone[i]) > 0.5)) schedule();
    // The horizon stays vertical. The glow appears just before the sun clears the rim.
    const t = motion.matches ? 1 : Math.max(0, Math.min(1, (now - began) / 780));
    const dawn = t * t * (3 - 2 * t);
    if (t < 1) schedule();
    ctx.save();
    ctx.translate(x - radius, focus);
    const air = ctx.createRadialGradient(0, 0, radius - 190, 0, 0, radius + 60);
    air.addColorStop(0, 'rgba(16,30,55,.12)');
    air.addColorStop(0.67, 'rgba(38,65,99,.26)');
    air.addColorStop(0.752, 'rgba(52,91,144,.38)');
    air.addColorStop(0.76, 'rgba(165,206,255,.62)');
    air.addColorStop(0.773, 'rgba(91,151,226,.26)');
    air.addColorStop(0.82, 'rgba(63,123,214,.09)');
    air.addColorStop(1, 'rgba(45,96,163,0)');
    ctx.fillStyle = air;
    ctx.fillRect(radius - w - h, -w - h, 2 * (w + h), 2 * (w + h));
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(173,207,243,.6)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.translate(radius, 0);
    const rgb = color.map(Math.round).join(',');
    // Keep the diffuse light on the sky side, with a small exposed solar limb.
    ctx.save();
    ctx.beginPath();
    ctx.rect(-radius * 2, -radius * 2, radius * 4, radius * 4);
    ctx.arc(-radius, 0, radius, 0, Math.PI * 2);
    ctx.clip('evenodd');
    ctx.globalAlpha = dawn;
    for (const [a, b, opacity] of [
      [mobile ? 80 : 190, 280, 0.17],
      [44, 160, 0.44],
      [10, 82, 0.92],
    ]) {
      ctx.save();
      ctx.scale(a, b);
      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      glow.addColorStop(0, `rgba(255,252,240,${opacity})`);
      glow.addColorStop(0.24, `rgba(${rgb},${opacity * 0.7})`);
      glow.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = glow;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }
    ctx.shadowColor = `rgb(${rgb})`;
    ctx.shadowBlur = 12 * dpr;
    ctx.fillStyle = 'white';
    ctx.beginPath();
    ctx.arc(-6 * (1 - dawn), 0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.restore();
    positions.forEach((v) => {
      if (v < 0 || v > h) return;
      // Fade the ring into the solar limb, then reveal it on the other side.
      ctx.globalAlpha = Math.min(1, Math.max(0, (Math.abs(v - focus) - 4) / 12));
      ctx.beginPath();
      ctx.arc(arc(v), v, 3, 0, Math.PI * 2);
      ctx.fillStyle = 'rgb(14,20,31)';
      ctx.fill();
      ctx.strokeStyle = 'rgb(162,192,226)';
      ctx.stroke();
    });
    ctx.globalAlpha = 1;
  }
  schedule();
}
