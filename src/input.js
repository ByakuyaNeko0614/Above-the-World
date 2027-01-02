// 輸入系統：鍵盤、滑鼠、指標鎖定、觸控橋接與視窗焦點事件。
import { blockOf } from './blocks.js';
import { ray } from './physics.js';
import { saveSettings } from './settings.js';
import { t, localizedBlockName } from './i18n.js';
import { initTouch } from './touch.js';

const $ = (id) => document.getElementById(id);

export function createInput(canvas, state, settings, callbacks) {
  const tr = (k, vars) => t(settings.language, k, vars);
  const bName = (id) => localizedBlockName(id, settings.language);

  const touch = initTouch({
    setKey(code, down) {
      if (down) state.keys.add(code);
      else state.keys.delete(code);
    },
    look(dx, dy) {
      if (!state.playing) return;
      const sens = settings.sensitivity * .0045;
      state.player.yaw = (state.player.yaw - dx * sens) % (Math.PI * 2);
      state.player.pitch = Math.max(-1.53, Math.min(1.53, state.player.pitch - dy * sens * (settings.invertY ? -1 : 1)));
    },
    breakStart() {
      if (!state.playing || state.mode === 'spectator') return;
      callbacks.unlockAudio();
      if (state.fishing?.state === 'reeling') {
        state.mouseHeld = true;
        return;
      }
      if (callbacks.attackMelee?.()) return;
      state.hit = ray(state.world, state.player.eye(), state.player.direction());
      if (state.mode === 'creative') {
        if (state.hit) callbacks.breakBlock(state.hit);
        else callbacks.triggerMissSwing?.();
      } else {
        if (!state.hit) callbacks.triggerMissSwing?.();
        state.mouseHeld = true;
      }
    },
    breakEnd() {
      state.mouseHeld = false;
      callbacks.resetMining();
    },
    place() {
      if (state.playing && state.mode !== 'spectator') {
        callbacks.unlockAudio();
        callbacks.placeBlock();
      }
    },
    fly() {
      if (state.playing && state.mode === 'creative') {
        state.player.flying = !state.player.flying;
        state.player.vy = 0;
        callbacks.show(tr(state.player.flying ? 'flyOn' : 'flyOff'));
      }
    },
    jumpDown() {
      if (state.playing && state.mode !== 'spectator' && !state.player.grounded && !state.player.flying) {
        callbacks.onSpaceAir?.();
      }
    },
    grapple() {
      if (state.playing && state.mode !== 'spectator') callbacks.onGrapple?.();
    },
    map() {
      if (!state.playing) return;
      callbacks.openMapModal?.();
    },
    wp() {
      if (state.playing) callbacks.openWpDialog();
    },
    inv() {
      if (state.playing && state.mode !== 'spectator') callbacks.openInventory();
    },
    pause() {
      if (!state.playing) return;
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      else callbacks.pause();
    },
  });

  function lock(fallbackPause = false) {
    try {
      const p = canvas.requestPointerLock();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          $('error').textContent = tr('pointerLockRetry');
          if (fallbackPause) callbacks.pause();
        });
      }
    } catch {
      $('error').textContent = tr('pointerLockUnsupported');
      if (fallbackPause) callbacks.pause();
    }
  }

  function enterPlay(fallbackPause = false) {
    if (touch.enabled) {
      if ($('jeiDialog')?.open) callbacks.closeJeiModal?.(false);
      if ($('invDialog').open) callbacks.closeInventory?.(false);
      if ($('mapDialog')?.open) callbacks.closeMapModal?.(false);
      if ($('codexDialog')?.open) callbacks.closeCodexModal?.(false);
      if ($('wpDialog').open) $('wpDialog').close();
      if ($('questDialog')?.open) $('questDialog').close();
      if ($('npcDialog')?.open) callbacks.closeNpcModal?.(false);
      if ($('companionDialog')?.open) callbacks.closeCompanionModal?.(false);
      if ($('mpDialog')?.open && !state.keepMpDialogOpen) $('mpDialog').close();
      if (!state.dead) $('deathOverlay').hidden = true;
      state.modalMode = null;
      state.playing = true;
      state.preview = false;
      $('menu').hidden = true;
      $('hud').hidden = false;
      state.keys.clear();
      $('error').textContent = '';
      touch.setCreative(state.mode === 'creative');
      return;
    }
    lock(fallbackPause);
  }

  function bindEvents() {
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement === canvas) {
        if ($('jeiDialog')?.open) callbacks.closeJeiModal?.(false);
        if ($('invDialog').open) callbacks.closeInventory?.(false);
        if ($('mapDialog')?.open) callbacks.closeMapModal?.(false);
        if ($('codexDialog')?.open) callbacks.closeCodexModal?.(false);
        if ($('wpDialog').open) $('wpDialog').close();
        if ($('questDialog')?.open) $('questDialog').close();
        if ($('npcDialog')?.open) $('npcDialog').close();
        if ($('companionDialog')?.open) $('companionDialog').close();
        if ($('mpDialog')?.open && !state.keepMpDialogOpen) $('mpDialog').close();
        if (!state.dead) $('deathOverlay').hidden = true;
        state.modalMode = null;
        state.playing = true;
        state.preview = false;
        $('menu').hidden = true;
        $('hud').hidden = false;
        state.keys.clear();
        $('error').textContent = '';
      } else if (state.started) {
        if (state.modalMode !== null) {
          state.playing = false;
          state.keys.clear();
          state.mouseHeld = false;
          state.rmbHeld = false;
          callbacks.resetMining();
        } else {
          callbacks.pause();
        }
      }
    });

    document.addEventListener('pointerlockerror', () => {
      $('error').textContent = tr('pointerLockError');
      if (state.started && !state.playing && !state.modalMode) callbacks.pause();
    });

    addEventListener('blur', () => {
      state.keys.clear();
      state.mouseHeld = false;
      state.rmbHeld = false;
      callbacks.resetMining();
      if (state.playing) {
        if (document.pointerLockElement === canvas) document.exitPointerLock();
        else if (touch.enabled) callbacks.pause();
      }
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') callbacks.autosave(false);
    });
    addEventListener('beforeunload', () => callbacks.autosave(false));
    addEventListener('pagehide', () => callbacks.autosave(true));

    document.addEventListener('mousemove', e => {
      if (!state.playing) return;
      const sens = settings.sensitivity * .0024;
      state.player.yaw = (state.player.yaw - e.movementX * sens) % (Math.PI * 2);
      state.player.pitch = Math.max(-1.53, Math.min(1.53, state.player.pitch - e.movementY * sens * (settings.invertY ? -1 : 1)));
    });

    document.addEventListener('keydown', e => {
      callbacks.unlockAudio();
      const el = document.activeElement;
      const typing = Boolean(el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT'));
      const hasAnyMod = e.ctrlKey || e.metaKey || e.altKey;
      if ($('jeiDialog')?.open) {
        if (typing) {
          if (e.code === 'Escape') {
            e.preventDefault();
            el.blur?.();
          }
          return;
        }
        if ((e.ctrlKey || e.metaKey) && e.code === 'KeyF') {
          e.preventDefault();
          const s = $('jeiSearch');
          s?.focus?.();
          s?.select?.();
          return;
        }
        if (e.code === 'Escape') {
          e.preventDefault();
          callbacks.closeJeiModal?.(true);
        } else if (e.code === 'KeyE' && !hasAnyMod) {
          e.preventDefault();
          if ($('invDialog')?.open) {
            callbacks.closeJeiModal?.(false);
            callbacks.closeInventory?.(true);
          } else {
            callbacks.closeJeiModal?.(true);
          }
        } else if (e.code === 'Backspace' && !hasAnyMod) {
          e.preventDefault();
          callbacks.jeiBack?.();
        } else if (e.code === 'KeyR' && !e.repeat && !hasAnyMod) {
          e.preventDefault();
          callbacks.inspectHoveredJei?.('all');
        } else if (e.code === 'KeyU' && !e.repeat && !hasAnyMod) {
          e.preventDefault();
          callbacks.inspectHoveredJei?.('uses');
        } else if (e.code === 'KeyA' && !e.repeat && !hasAnyMod) {
          e.preventDefault();
          callbacks.toggleHoveredJeiBookmark?.();
        }
        return;
      }
      if ($('invDialog').open) {
        if (e.code === 'KeyE' && !typing && !hasAnyMod) {
          e.preventDefault();
          callbacks.closeInventory(true);
        } else if (e.code === 'KeyQ' && !typing) {
          e.preventDefault();
          callbacks.dropCursorItem?.(e.ctrlKey || e.metaKey);
        } else if (e.code === 'KeyR' && !e.repeat && !typing && !hasAnyMod) {
          e.preventDefault();
          callbacks.inspectHoveredJei?.('all');
        } else if (e.code === 'KeyU' && !e.repeat && !typing && !hasAnyMod) {
          e.preventDefault();
          callbacks.inspectHoveredJei?.('uses');
        } else if (e.code === 'KeyA' && !e.repeat && !typing && !hasAnyMod) {
          e.preventDefault();
          callbacks.toggleHoveredJeiBookmark?.();
        }
        return;
      }
      if ($('codexDialog')?.open) {
        if ((e.code === 'KeyK' || e.code === 'Escape') && !typing) {
          e.preventDefault();
          callbacks.closeCodexModal?.(true);
        } else if (e.code === 'KeyR' && !e.repeat && !typing && !hasAnyMod) {
          e.preventDefault();
          callbacks.inspectHoveredJei?.('all');
        } else if (e.code === 'KeyU' && !e.repeat && !typing && !hasAnyMod) {
          e.preventDefault();
          callbacks.inspectHoveredJei?.('uses');
        } else if (e.code === 'KeyA' && !e.repeat && !typing && !hasAnyMod) {
          e.preventDefault();
          callbacks.toggleHoveredJeiBookmark?.();
        }
        return;
      }
      if ($('mapDialog')?.open) {
        if ((e.code === 'KeyM' || e.code === 'Escape') && !typing) {
          e.preventDefault();
          callbacks.closeMapModal?.(true);
        } else if ((e.code === 'Equal' || e.code === 'NumpadAdd') && !typing) {
          e.preventDefault();
          callbacks.mapZoomIn?.();
        } else if ((e.code === 'Minus' || e.code === 'NumpadSubtract') && !typing) {
          e.preventDefault();
          callbacks.mapZoomOut?.();
        } else if ((e.code === 'KeyC' || e.code === 'Home') && !typing) {
          e.preventDefault();
          callbacks.mapRecenter?.();
        } else if (e.code === 'KeyZ' && !e.repeat && !typing) {
          e.preventDefault();
          callbacks.cycleCornerMap?.();
        }
        return;
      }
      if ($('wpDialog').open) {
        if (e.code === 'KeyB' && !typing) {
          e.preventDefault();
          callbacks.closeWpDialog(true);
        }
        return;
      }
      if ($('questDialog')?.open) {
        if ((e.code === 'KeyJ' || e.code === 'Escape') && !typing) {
          e.preventDefault();
          callbacks.closeQuestModal?.(true);
        }
        return;
      }
      if ($('npcDialog')?.open) {
        if (e.code === 'Escape' && !typing) {
          e.preventDefault();
          callbacks.closeNpcModal?.(true);
        } else if (e.code === 'KeyR' && !e.repeat && !typing && !hasAnyMod) {
          e.preventDefault();
          callbacks.inspectHoveredJei?.('all');
        } else if (e.code === 'KeyU' && !e.repeat && !typing && !hasAnyMod) {
          e.preventDefault();
          callbacks.inspectHoveredJei?.('uses');
        } else if (e.code === 'KeyA' && !e.repeat && !typing && !hasAnyMod) {
          e.preventDefault();
          callbacks.toggleHoveredJeiBookmark?.();
        }
        return;
      }
      if ($('companionDialog')?.open) {
        if (e.code === 'Escape' && !typing) {
          e.preventDefault();
          callbacks.closeCompanionModal?.(true);
        } else if (e.code === 'KeyR' && !e.repeat && !typing && !hasAnyMod) {
          e.preventDefault();
          callbacks.inspectHoveredJei?.('all');
        } else if (e.code === 'KeyU' && !e.repeat && !typing && !hasAnyMod) {
          e.preventDefault();
          callbacks.inspectHoveredJei?.('uses');
        } else if (e.code === 'KeyA' && !e.repeat && !typing && !hasAnyMod) {
          e.preventDefault();
          callbacks.toggleHoveredJeiBookmark?.();
        }
        return;
      }
      if ($('mpDialog')?.open) {
        if (e.code === 'Escape' && !typing) {
          e.preventDefault();
          $('mpDialog').close();
        }
        return;
      }
      const cmdOv = $('cmdOverlay');
      if (cmdOv && !cmdOv.hidden) {
        if (e.code === 'Escape') {
          e.preventDefault();
          callbacks.closeCommandPanel?.(true);
        }
        return;
      }
      if (typing || document.querySelector('dialog[open]') || state.dead) return;

      if (e.code === 'F1') {
        e.preventDefault();
        if (state.playing) {
          $('hud').classList.toggle('hud-min');
          if (!$('hud').classList.contains('hud-min')) callbacks.resetMinimap();
        }
        return;
      }
      if (e.code === 'F2') {
        e.preventDefault();
        state.wantScreenshot = true;
        return;
      }
      if (e.code === 'F3') {
        e.preventDefault();
        settings.showStats = !settings.showStats;
        $('showstats').checked = settings.showStats;
        $('stats').hidden = !settings.showStats;
        saveSettings(settings);
        return;
      }
      if (!state.playing) return;

      const hasMod = e.ctrlKey || e.metaKey || e.altKey;
      if ((e.key === '/' || e.code === 'Slash') && !hasMod) {
        e.preventDefault();
        callbacks.openCommandPanel?.('/');
        return;
      }
      if (e.code === 'KeyT' && !hasMod) {
        e.preventDefault();
        callbacks.openCommandPanel?.('');
        return;
      }

      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'ShiftRight', 'KeyC'].includes(e.code)) {
        e.preventDefault();
        if (e.code === 'KeyC' && !e.repeat && callbacks.dismountIfRiding?.()) {
          return;
        }
        if (e.code === 'Space' && !e.repeat && state.fishing?.state !== 'reeling' && state.mode !== 'spectator' && !state.player.grounded && !state.player.flying) {
          callbacks.onSpaceAir?.();
        }
        state.keys.add(e.code);
      } else if (e.code === 'ControlLeft' || e.code === 'ControlRight') {
        state.keys.add('ControlLeft');
      }
      if (e.code === 'KeyQ' && !e.repeat && !e.altKey && state.mode !== 'spectator') {
        e.preventDefault();
        callbacks.dropHeldItem?.(e.ctrlKey || e.metaKey);
        return;
      }
      if (hasMod) return;
      if (e.code === 'KeyG' && !e.repeat && state.mode !== 'spectator') {
        callbacks.onGrapple?.();
      }
      if (e.code === 'KeyE') {
        e.preventDefault();
        if (state.mode !== 'spectator') callbacks.openInventory();
        return;
      }
      if (e.code === 'KeyM') {
        e.preventDefault();
        callbacks.openMapModal?.();
        return;
      }
      if (e.code === 'KeyZ' && !e.repeat) {
        e.preventDefault();
        callbacks.cycleCornerMap?.();
        return;
      }
      if (e.code === 'KeyB') {
        e.preventDefault();
        callbacks.openWpDialog();
        return;
      }
      if (e.code === 'KeyV' && state.mode !== 'spectator') {
        e.preventDefault();
        callbacks.interactNpcOrCompanion?.();
        return;
      }
      if (e.code === 'KeyJ') {
        e.preventDefault();
        callbacks.openQuestModal?.();
        return;
      }
      if (e.code === 'KeyK') {
        e.preventDefault();
        callbacks.openCodexModal?.();
        return;
      }
      if ((e.code === 'KeyU' || e.code === 'KeyI') && !e.repeat) {
        e.preventDefault();
        callbacks.openJeiFromWorld?.();
        return;
      }
      if (e.code === 'KeyH' && !e.repeat) {
        e.preventDefault();
        callbacks.toggleBeacons?.();
        return;
      }
      if (e.code === 'KeyX' && !e.repeat && state.mode !== 'spectator') {
        e.preventDefault();
        callbacks.useRelicSkill?.();
        return;
      }
      if (e.code === 'KeyR' && !e.repeat && state.mode !== 'spectator') {
        callbacks.onDodgeRoll?.();
        return;
      }
      if (e.code === 'KeyF' && !e.repeat) {
        if (callbacks.toggleVehiclePilot?.()) return;
        if (state.mountedMobId && callbacks.onDismount?.()) return;
        if (state.mode === 'creative') {
          state.player.flying = !state.player.flying;
          state.player.vy = 0;
          callbacks.show(tr(state.player.flying ? 'flyOn' : 'flyOff'));
        }
      }
      if (/^Digit[1-9]$/.test(e.code)) callbacks.choose(Number(e.code.slice(-1)));
    });

    document.addEventListener('keyup', e => {
      state.keys.delete(e.code);
      if (e.code === 'ControlRight') state.keys.delete('ControlLeft');
    });

    document.addEventListener('wheel', e => {
      if (state.playing) {
        e.preventDefault();
        if (state.mode === 'spectator') {
          const step = e.deltaY < 0 ? 0.25 : -0.25;
          state.spectatorSpeed = Math.max(0.5, Math.min(3.0, Math.round(((state.spectatorSpeed || 1) + step) * 100) / 100));
          callbacks.show(tr('spectatorSpeedNotice', { speed: state.spectatorSpeed.toFixed(2) }));
        } else {
          callbacks.choose(state.selected + (e.deltaY > 0 ? 1 : -1));
        }
      }
    }, { passive: false });

    document.addEventListener('contextmenu', e => {
      if (state.playing) e.preventDefault();
    });

    canvas.addEventListener('mousedown', e => {
      callbacks.unlockAudio();
      if (!state.playing) {
        if (state.started && !state.dead && !state.modalMode && $('menu').hidden) lock(true);
        return;
      }
      if (state.mode === 'spectator') return;
      if (e.button === 0 || e.button === 1 || e.button === 2) e.preventDefault();
      if (e.button === 0) {
        if (state.fishing?.state === 'reeling') {
          state.mouseHeld = true;
          return;
        }
        if (callbacks.attackMelee?.()) return;
        state.hit = ray(state.world, state.player.eye(), state.player.direction());
        if (state.mode === 'creative') {
          if (state.hit) callbacks.breakBlock(state.hit);
          else callbacks.triggerMissSwing?.();
        } else {
          if (!state.hit) callbacks.triggerMissSwing?.();
          state.mouseHeld = true;
        }
      } else if (e.button === 2) {
        state.rmbHeld = true;
        callbacks.placeBlock();
      } else if (e.button === 1 && state.mode === 'creative') {
        state.hit = ray(state.world, state.player.eye(), state.player.direction());
        if (state.hit && blockOf(state.hit.block).placeable) {
          state.hotbar[state.selected - 1] = state.hit.block;
          callbacks.renderHotbar();
          callbacks.show(tr('pickedBlock', { name: bName(state.hit.block) }));
        }
      }
    });

    addEventListener('mouseup', e => {
      if (e.button === 0) {
        state.mouseHeld = false;
        callbacks.resetMining();
      } else if (e.button === 2) {
        state.rmbHeld = false;
      }
    });
  }

  return {
    touch,
    lock,
    enterPlay,
    bindEvents,
  };
}
