import * as THREE from 'three';

/*
 * Lightweight kinematic physics:
 * - gravity + jump velocity (semi-implicit Euler)
 * - ground height from level.groundAt(x,z) plus moving-platform tops
 * - circle-vs-circle collider push-out (trees, rocks, pillars, walls)
 * - level bounds clamp
 */

export const PLAYER_RADIUS = 0.45;
export const GRAVITY = -24;
export const JUMP_VEL = 9.2;

export function resolveColliders(pos, colliders, radius = PLAYER_RADIUS) {
  for (const c of colliders) {
    if (c.disabled) continue;
    const dx = pos.x - c.x, dz = pos.z - c.z;
    const min = radius + (c.r || 0.5);
    const d2 = dx * dx + dz * dz;
    if (d2 < min * min && d2 > 1e-6) {
      const d = Math.sqrt(d2);
      pos.x = c.x + (dx / d) * min;
      pos.z = c.z + (dz / d) * min;
    }
  }
}

export function clampBounds(pos, bounds) {
  if (!bounds) return;
  const d = Math.hypot(pos.x, pos.z);
  if (d > bounds.radius) {
    pos.x *= bounds.radius / d;
    pos.z *= bounds.radius / d;
  }
  if (bounds.minX !== undefined) pos.x = Math.max(bounds.minX, Math.min(bounds.maxX, pos.x));
  if (bounds.minZ !== undefined) pos.z = Math.max(bounds.minZ, Math.min(bounds.maxZ, pos.z));
}

/** Highest standable surface at (x,z): terrain or a platform top. Returns {y, platform}. */
export function surfaceAt(x, z, level, playerY) {
  let bestY = level.groundAt(x, z);
  let best = null;
  if (level.platforms) {
    for (const p of level.platforms) {
      const half = p.half || 1.6;
      if (Math.abs(x - p.mesh.position.x) <= half && Math.abs(z - p.mesh.position.z) <= half) {
        const topY = p.topY;
        // Only stand on a platform if we are at/above its top (or falling onto it).
        if (topY >= bestY && topY <= playerY + 0.6) { bestY = topY; best = p; }
      }
    }
  }
  // Bridge decks etc. add their own entries via level.decks: {x,z,hx,hz,topY}
  if (level.decks) {
    for (const d of level.decks) {
      if (Math.abs(x - d.x) <= d.hx && Math.abs(z - d.z) <= d.hz && d.topY >= bestY && d.topY <= playerY + 0.6) {
        bestY = d.topY; best = null;
      }
    }
  }
  return { y: bestY, platform: best };
}

/**
 * Advance the player body one step.
 * body: { pos:Vector3, vel:Vector3, grounded, yaw, speed }
 * moveDir: world-space desired horizontal direction (already camera-relative), may be zero.
 * Returns events { jumped, landed }.
 */
export function stepBody(body, moveDir, speed, dt, level, wantJump) {
  const events = { jumped: false, landed: false };
  const prevY = body.pos.y;

  // Horizontal velocity (direct, snappy but smooth via acceleration lerp in game)
  body.vel.x += (moveDir.x * speed - body.vel.x) * Math.min(1, dt * 10);
  body.vel.z += (moveDir.z * speed - body.vel.z) * Math.min(1, dt * 10);

  // Moving-platform carry: if standing on a platform, move with it.
  if (body.grounded && body.standingOn) {
    body.pos.add(body.standingOn.delta);
  }

  body.pos.x += body.vel.x * dt;
  body.pos.z += body.vel.z * dt;

  // Jump
  if (wantJump && body.grounded) {
    body.vel.y = JUMP_VEL;
    body.grounded = false;
    body.standingOn = null;
    events.jumped = true;
  }

  // Gravity
  body.vel.y += GRAVITY * dt;
  body.pos.y += body.vel.y * dt;

  resolveColliders(body.pos, level.colliders || []);
  clampBounds(body.pos, level.bounds);

  const surf = surfaceAt(body.pos.x, body.pos.z, level, prevY + 0.5);
  if (body.pos.y <= surf.y) {
    if (!body.grounded && body.vel.y < -2) events.landed = true;
    body.pos.y = surf.y;
    body.vel.y = 0;
    body.grounded = true;
    body.standingOn = surf.platform;
  } else if (body.pos.y > surf.y + 0.05) {
    body.grounded = false;
    body.standingOn = null;
  }

  // Face movement direction smoothly
  const hSpeed = Math.hypot(body.vel.x, body.vel.z);
  body.speed = hSpeed;
  if (hSpeed > 0.4) {
    const targetYaw = Math.atan2(body.vel.x, body.vel.z);
    body.yaw = lerpAngle(body.yaw, targetYaw, Math.min(1, dt * 10));
  }
  return events;
}

export function lerpAngle(a, b, t) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

export function dist2D(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}
