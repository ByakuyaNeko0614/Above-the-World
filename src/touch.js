// 觸控虛擬搖桿、觸控視角與行動裝置按鈕（需要 DOM）。
export function initTouch(handlers) {
  const touchParam = typeof location !== 'undefined' && new URLSearchParams(location.search).has('touch');
  const coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
  const enabled = Boolean(touchParam || coarse);
  const root = document.getElementById('touchUi');
  if (!root || !enabled) {
    return { enabled: false, setCreative() {} };
  }
  root.hidden = false;

  const stick = document.getElementById('touchStick');
  const knob = document.getElementById('touchKnob');
  const lookPad = document.getElementById('touchLook');
  const flyBtn = document.getElementById('tFly');

  let stickId = null;
  let lookId = null, lastX = 0, lastY = 0;

  const updateStick = (clientX, clientY) => {
    const rect = stick.getBoundingClientRect();
    const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.38;
    let dx = clientX - cx, dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const nx = dx / maxR, ny = dy / maxR;
    handlers.setKey('KeyW', ny < -0.25);
    handlers.setKey('KeyS', ny > 0.25);
    handlers.setKey('KeyA', nx < -0.25);
    handlers.setKey('KeyD', nx > 0.25);
    handlers.setKey('ShiftLeft', dist > maxR * 0.86 && ny < -0.35);
  };

  const resetStick = () => {
    stickId = null;
    knob.style.transform = 'translate(0px, 0px)';
    handlers.setKey('KeyW', false);
    handlers.setKey('KeyS', false);
    handlers.setKey('KeyA', false);
    handlers.setKey('KeyD', false);
    handlers.setKey('ShiftLeft', false);
  };

  stick.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    stickId = e.pointerId;
    stick.setPointerCapture?.(e.pointerId);
    updateStick(e.clientX, e.clientY);
  });
  stick.addEventListener('pointermove', (e) => {
    if (e.pointerId === stickId) updateStick(e.clientX, e.clientY);
  });
  stick.addEventListener('pointerup', (e) => { if (e.pointerId === stickId) resetStick(); });
  stick.addEventListener('pointercancel', (e) => { if (e.pointerId === stickId) resetStick(); });

  lookPad.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    lookId = e.pointerId;
    lastX = e.clientX;
    lastY = e.clientY;
    lookPad.setPointerCapture?.(e.pointerId);
  });
  lookPad.addEventListener('pointermove', (e) => {
    if (e.pointerId !== lookId) return;
    handlers.look(e.clientX - lastX, e.clientY - lastY);
    lastX = e.clientX;
    lastY = e.clientY;
  });
  const endLook = (e) => { if (e.pointerId === lookId) lookId = null; };
  lookPad.addEventListener('pointerup', endLook);
  lookPad.addEventListener('pointercancel', endLook);

  const jumpBtn = document.getElementById('tJump');
  if (jumpBtn) {
    jumpBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      handlers.jumpDown?.();
      handlers.setKey('Space', true);
    });
    jumpBtn.addEventListener('pointerup', () => handlers.setKey('Space', false));
    jumpBtn.addEventListener('pointercancel', () => handlers.setKey('Space', false));
  }

  const brk = document.getElementById('tBreak');
  brk?.addEventListener('pointerdown', (e) => { e.preventDefault(); handlers.breakStart(); });
  brk?.addEventListener('pointerup', () => handlers.breakEnd());
  brk?.addEventListener('pointercancel', () => handlers.breakEnd());

  document.getElementById('tPlace')?.addEventListener('pointerdown', (e) => { e.preventDefault(); handlers.place(); });
  if (flyBtn) flyBtn.onclick = () => handlers.fly();
  document.getElementById('tGrapple')?.addEventListener('pointerdown', (e) => { e.preventDefault(); handlers.grapple?.(); });
  document.getElementById('tMap')?.addEventListener('click', () => handlers.map?.());
  document.getElementById('tWp')?.addEventListener('click', () => handlers.wp?.());
  document.getElementById('tInv')?.addEventListener('click', () => handlers.inv());
  document.getElementById('tPause')?.addEventListener('click', () => handlers.pause());

  return {
    enabled: true,
    setCreative(isCreative) {
      if (flyBtn) flyBtn.hidden = !isCreative;
    },
  };
}
