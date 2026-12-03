const TAU = Math.PI * 2;
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

export function installPressing() {
  const stage = document.querySelector('#pressing-stage');
  const still = stage.querySelector('.still-object');
  const flip = document.querySelector('#flip-sleeve');
  const side = document.querySelector('#pressing-side');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const front = -0.32;
  let yaw = front,
    target = front,
    pitch = 0.12,
    tilt = 0.12;
  let inertia = 0,
    spin = 0.18,
    drag = null,
    render = null,
    frame = 0,
    lastTime = 0;
  let onscreen = true,
    playing = false,
    facing = null;
  let leanX = 0,
    leanY = 0,
    travel = 0;

  function invalidate() {
    if (!frame && onscreen && !document.hidden) frame = requestAnimationFrame(draw);
  }
  function draw(time) {
    frame = 0;
    if (!onscreen || document.hidden) {
      lastTime = 0;
      return;
    }
    const dt = lastTime ? Math.min((time - lastTime) / 1000, 0.05) : 0.017;
    lastTime = time;
    const mix = reduced.matches ? 1 : 1 - Math.exp(-dt * (drag ? 30 : 13));
    if (!drag && !reduced.matches && Math.abs(inertia) > 0.01) {
      target += inertia * dt;
      inertia *= Math.exp(-dt * 6);
    }
    const desiredYaw = target + leanX,
      desiredPitch = tilt + leanY;
    yaw += (desiredYaw - yaw) * mix;
    pitch += (desiredPitch - pitch) * mix;
    if (playing && !reduced.matches) spin += dt * 0.86;
    // The CSS faces stay in sync when a context is lost or GPU rendering is unavailable.
    still.style.transform = `translate(-66%,-50%) rotateY(${yaw}rad) rotateX(${pitch}rad) rotateZ(-7.2deg)`;
    render?.(yaw, pitch, spin, travel);
    const current = Math.cos(yaw) >= 0 ? 'front' : 'back';
    if (facing !== current) {
      facing = current;
      side.textContent =
        current === 'front' ? 'Front cover, Resonance.' : 'Back cover, the sixteen-track listing.';
      flip.setAttribute(
        'aria-label',
        current === 'front' ? 'Flip sleeve to the tracklist' : 'Flip sleeve to the front'
      );
    }
    if (
      Math.abs(desiredYaw - yaw) + Math.abs(desiredPitch - pitch) > 0.001 ||
      Math.abs(inertia) > 0.01 ||
      (playing && !reduced.matches)
    )
      invalidate();
    else lastTime = 0;
  }
  function turn() {
    const turns = Math.round((target - front) / Math.PI);
    target = front + (turns + 1) * Math.PI;
    inertia = 0;
    tilt = 0.12;
    invalidate();
  }
  flip.addEventListener('click', turn);
  stage.addEventListener('keydown', (e) => {
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    if (e.key === 'Home') {
      target = front + TAU * Math.round((yaw - front) / TAU);
      tilt = 0.12;
    } else if (e.key === 'ArrowLeft') target -= Math.PI / 5;
    else if (e.key === 'ArrowRight') target += Math.PI / 5;
    else if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      turn();
      return;
    } else return;
    e.preventDefault();
    inertia = 0;
    invalidate();
  });
  stage.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    inertia = 0;
    leanX = leanY = 0;
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      lastX: e.clientX,
      lastT: e.timeStamp,
      speed: 0,
      active: false,
    };
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener('pointermove', (e) => {
    if (!drag) {
      if (e.pointerType !== 'mouse' || reduced.matches) return;
      const rect = stage.getBoundingClientRect();
      leanX = ((e.clientX - rect.left) / rect.width - 0.5) * 0.13;
      leanY = ((e.clientY - rect.top) / rect.height - 0.5) * 0.07;
      invalidate();
      return;
    }
    if (e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!drag.active && Math.max(Math.abs(dx), Math.abs(dy)) < 5) return;
    if (!drag.active && e.pointerType === 'touch' && Math.abs(dy) > Math.abs(dx)) {
      drag = null;
      return;
    }
    drag.active = true;
    const delta = (e.clientX - drag.lastX) * 0.011;
    target += delta;
    tilt = clamp(0.12 + dy * 0.0035, -0.47, 0.5);
    drag.speed = clamp(delta / Math.max(0.012, (e.timeStamp - drag.lastT) / 1000), -4, 4);
    drag.lastX = e.clientX;
    drag.lastT = e.timeStamp;
    invalidate();
  });
  function release(e) {
    if (e.pointerId !== drag?.id) return;
    inertia =
      drag.active && e.type === 'pointerup' && e.timeStamp - drag.lastT < 90 && !reduced.matches
        ? drag.speed
        : 0;
    drag = null;
    invalidate();
  }
  stage.addEventListener('pointerup', release);
  stage.addEventListener('pointercancel', release);
  stage.addEventListener('lostpointercapture', release);
  stage.addEventListener('pointerleave', () => {
    leanX = leanY = 0;
    invalidate();
  });
  function slideRecord() {
    if (!onscreen) return;
    const rect = stage.getBoundingClientRect();
    travel = reduced.matches ? 0 : clamp(-rect.top / rect.height, 0, 1);
    still.style.setProperty('--withdraw', 46 + 16 * travel + '%');
    invalidate();
  }
  window.addEventListener('scroll', slideRecord, { passive: true });
  let started = false;
  new IntersectionObserver(
    (entries) => {
      onscreen = entries[0].isIntersecting;
      if (!onscreen) {
        lastTime = 0;
        return;
      }
      slideRecord();
      if (!started) {
        started = true;
        import('./scene.js')
          .then(({ mountPressing }) => mountPressing(stage, invalidate))
          .then((drawModel) => {
            render = drawModel;
            invalidate();
          })
          .catch(() => {
            stage.classList.remove('has-gl');
          });
      }
      invalidate();
    },
    { rootMargin: '60px' }
  ).observe(stage);
  reduced.addEventListener('change', () => {
    inertia = leanX = leanY = 0;
    slideRecord();
  });
  document.addEventListener('visibilitychange', () => {
    lastTime = 0;
    invalidate();
  });
  invalidate();
  return (active) => {
    playing = active;
    invalidate();
  };
}
