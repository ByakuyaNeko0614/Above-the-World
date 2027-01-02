// 地平線滑翔翼（升阻比與熱氣流）與晶能鉤索牽引擺盪（純邏輯，不碰 DOM）。
import { B } from './constants.js';
import { isSolid, blockOf } from './blocks.js';
import { ray } from './physics.js';

export class GliderGrappleController {
  gliding = false;
  glideSpeed = 6.5;
  grappleAnchor = null;
  grappleTimer = 0;

  reset() {
    this.gliding = false;
    this.glideSpeed = 6.5;
    this.grappleAnchor = null;
    this.grappleTimer = 0;
  }

  toggleGlide(player, allowed) {
    if (!allowed || player.grounded || player.flying) {
      this.gliding = false;
      return false;
    }
    this.gliding = !this.gliding;
    if (this.gliding) this.glideSpeed = Math.max(6.5, Math.hypot(player.vx, player.vz));
    return this.gliding;
  }

  hasThermalBelow(world, x, y, z) {
    const bx = Math.floor(x), bz = Math.floor(z);
    for (let dy = 0; dy <= 14 && y - dy >= 1; dy++) {
      const by = Math.floor(y - dy);
      const b = world.get(bx, by, bz);
      if (b === B.HotSpring || b === B.Lava || b === B.Campfire) return true;
      const info = blockOf(b);
      if (info.thermal === true) {
        const isOff = info.interact?.kind === 'toggle_light' && ((world.getMeta?.(bx, by, bz) ?? 0) & 8) !== 0;
        if (!isOff) return true;
      }
      if (isSolid(b)) return false;
    }
    return false;
  }

  stepGlide(world, player, dt) {
    if (!this.gliding || player.grounded || player.flying) {
      this.gliding = false;
      return false;
    }
    const pitch = player.pitch;
    // 俯衝累積速度，拉起機頭將動能轉換為緩升力
    this.glideSpeed = Math.max(4.5, Math.min(20, this.glideSpeed + (-Math.sin(pitch) * 14 - 1.2) * dt));
    const hx = -Math.sin(player.yaw), hz = -Math.cos(player.yaw);
    player.move(world, 'x', hx * this.glideSpeed * dt);
    player.move(world, 'z', hz * this.glideSpeed * dt);

    const thermal = this.hasThermalBelow(world, player.pos.x, player.pos.y, player.pos.z);
    const lift = Math.sin(pitch) > 0
      ? Math.sin(pitch) * Math.max(0, this.glideSpeed - 7.5) * 0.35
      : Math.sin(pitch) * this.glideSpeed * 0.45;
    const targetVy = thermal ? 5.8 : Math.max(-2.6, Math.min(3.5, lift - 1.35));
    player.vy += (targetVy - player.vy) * Math.min(1, dt * 4.5);
    if (!player.move(world, 'y', player.vy * dt)) {
      if (player.vy <= 0) player.grounded = true;
      player.vy = 0;
      this.gliding = false;
    } else {
      player.fallStartY = player.pos.y;
    }
    return true;
  }

  fireGrapple(world, player, allowed) {
    if (!allowed) return false;
    if (this.grappleAnchor) {
      this.grappleAnchor = null;
      this.grappleTimer = 0;
      return false;
    }
    const hit = ray(world, player.eye(), player.direction(), 24);
    if (!hit || !isSolid(hit.block)) return false;
    this.grappleAnchor = { x: hit.x + 0.5, y: hit.y + 0.5, z: hit.z + 0.5 };
    this.grappleTimer = 0;
    return true;
  }

  stepGrapple(world, player, dt) {
    if (!this.grappleAnchor) {
      this.grappleTimer = 0;
      return false;
    }
    this.grappleTimer += Math.max(0, dt || 0);
    if (this.grappleTimer >= 4.0) {
      this.grappleAnchor = null;
      this.grappleTimer = 0;
      return false;
    }
    const dx = this.grappleAnchor.x - player.pos.x;
    const dy = this.grappleAnchor.y - (player.pos.y + 1.0);
    const dz = this.grappleAnchor.z - player.pos.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 1.8 || dist > 30) {
      this.grappleAnchor = null;
      this.grappleTimer = 0;
      return false;
    }
    const pull = 18 * dt;
    player.move(world, 'x', (dx / dist) * pull);
    player.move(world, 'z', (dz / dist) * pull);
    player.vy = Math.max(-4, (dy / dist) * 14);
    player.move(world, 'y', player.vy * dt);
    player.fallStartY = player.pos.y;
    return true;
  }

  buildGeometry(playerPos) {
    if (!this.grappleAnchor || !playerPos) return { positions: new Float32Array(0), colors: new Float32Array(0) };
    const sx = playerPos.x, sy = playerPos.y + 1.1, sz = playerPos.z;
    const ax = this.grappleAnchor.x, ay = this.grappleAnchor.y, az = this.grappleAnchor.z;
    const positions = new Float32Array([
      sx - 0.03, sy, sz,
      sx + 0.03, sy, sz,
      ax, ay, az,
      sx, sy - 0.03, sz,
      sx, sy + 0.03, sz,
      ax, ay, az,
    ]);
    const colors = new Float32Array([
      0.42, 0.96, 0.92, 0.42, 0.96, 0.92, 0.85, 1.0, 1.0,
      0.42, 0.96, 0.92, 0.42, 0.96, 0.92, 0.85, 1.0, 1.0,
    ]);
    return { positions, colors };
  }
}
