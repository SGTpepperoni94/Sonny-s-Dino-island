import { DECK_TOP, onDockDeck } from '../config/docks';
import { applyStickDeadzone } from '../engine/InputGamepad';
import type { CollisionWorld, MoveResolveResult } from '../world/CollisionWorld';
import {
  getTerrainMeshHeight,
  isTerrainSurfaceShallowWater,
  isTerrainSurfaceWalkable,
} from '../world/terrainMeshGrid';

export { applyStickDeadzone };

export interface PlayerKinematicsState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  inShallowWater: boolean;
  speed: number;
  squashX: number;
  squashY: number;
  hitGuardrail: boolean;
}

export interface StepInput {
  wishX: number;
  wishZ: number;
  jumpJustPressed: boolean;
  jumpHeld: boolean;
  dt: number;
}

export interface StepEvents {
  jumped: boolean;
  landed: boolean;
  splashed: boolean;
}

const MAX_RUN_SPEED = 10.6;
const SHALLOW_WATER_SPEED = 7.4;
const GROUND_ACCEL = 38.0;
const AIR_ACCEL = 16.0;
const GRAVITY = -26.0;
const JUMP_VELOCITY = 10.6;
const COYOTE_TIME = 0.11;
const JUMP_BUFFER_TIME = 0.13;
const GUARDRAIL_OFFSETS = [0.65, -0.65, 1.15, -1.15] as const;

export function shortestAngleDelta(from: number, to: number): number {
  let diff = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export function getPlayerSupportHeight(x: number, z: number): number {
  const ground = getTerrainMeshHeight(x, z);
  return onDockDeck(x, z) ? Math.max(ground, DECK_TOP) : ground;
}

const _moveRes: MoveResolveResult = { x: 0, z: 0, hitSolid: false, hitNx: 0, hitNz: 0 };

function canStepTo(x: number, z: number, feetY: number): boolean {
  // A shore approach has a small step. A high deck edge seen from the water is solid.
  if (onDockDeck(x, z)) return feetY + 0.35 >= DECK_TOP;
  return isTerrainSurfaceWalkable(x, z);
}

function tryResolvedStep(
  state: PlayerKinematicsState,
  toX: number,
  toZ: number,
  colliders?: CollisionWorld,
): boolean {
  if (colliders) {
    colliders.resolveHorizontalMove(state.x, state.z, toX, toZ, state.y, _moveRes);
    if (!canStepTo(_moveRes.x, _moveRes.z, state.y)) return false;
    state.x = _moveRes.x;
    state.z = _moveRes.z;
    if (_moveRes.hitSolid) {
      state.hitGuardrail = true;
      const vDotN = state.vx * _moveRes.hitNx + state.vz * _moveRes.hitNz;
      if (vDotN < 0) {
        state.vx -= vDotN * _moveRes.hitNx;
        state.vz -= vDotN * _moveRes.hitNz;
      }
    }
    return true;
  }
  if (!canStepTo(toX, toZ, state.y)) return false;
  state.x = toX;
  state.z = toZ;
  return true;
}

export function createPlayerKinematics(x: number, z: number, yaw: number): PlayerKinematicsState {
  const groundY = getPlayerSupportHeight(x, z);
  return {
    x,
    y: groundY,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw,
    grounded: true,
    coyoteTimer: COYOTE_TIME,
    jumpBufferTimer: 0,
    inShallowWater: isTerrainSurfaceShallowWater(x, z) && !onDockDeck(x, z),
    speed: 0,
    squashX: 1,
    squashY: 1,
    hitGuardrail: false,
  };
}

/**
 * Pure kid-safe movement step: smooth guardrail sliding along deep water & volcano lava rim,
 * coyote time, jump buffering, and squash-and-stretch damping.
 */
export function stepPlayerKinematics(
  state: PlayerKinematicsState,
  input: StepInput,
  outEvents?: StepEvents,
  colliders?: CollisionWorld,
): StepEvents {
  const dt = Math.max(0.001, Math.min(0.05, input.dt));
  const events: StepEvents = outEvents ?? { jumped: false, landed: false, splashed: false };
  events.jumped = false;
  events.landed = false;
  events.splashed = false;

  const wishMag = Math.min(1, Math.hypot(input.wishX, input.wishZ));
  const maxSpd = state.inShallowWater ? SHALLOW_WATER_SPEED : MAX_RUN_SPEED;
  const targetVx = wishMag > 0.01 ? (input.wishX / Math.max(1, wishMag)) * maxSpd * Math.min(1, wishMag) : 0;
  const targetVz = wishMag > 0.01 ? (input.wishZ / Math.max(1, wishMag)) * maxSpd * Math.min(1, wishMag) : 0;

  const accel = state.grounded ? GROUND_ACCEL : AIR_ACCEL;
  const blend = 1 - Math.exp(-accel * dt * 0.35);
  state.vx += (targetVx - state.vx) * blend;
  state.vz += (targetVz - state.vz) * blend;

  // Solid scenery + kid-safe terrain guardrail resolution (full step -> axis slides -> soft deflection)
  const nextX = state.x + state.vx * dt;
  const nextZ = state.z + state.vz * dt;
  state.hitGuardrail = false;

  if (tryResolvedStep(state, nextX, nextZ, colliders)) {
    // Resolved cleanly (including smooth tangential wall slide on solids)
  } else if (tryResolvedStep(state, nextX, state.z, colliders)) {
    state.vz *= 0.25;
    state.hitGuardrail = true;
  } else if (tryResolvedStep(state, state.x, nextZ, colliders)) {
    state.vx *= 0.25;
    state.hitGuardrail = true;
  } else {
    const speed = Math.hypot(state.vx, state.vz);
    if (speed > 0.1) {
      const ang = Math.atan2(state.vz, state.vx);
      let moved = false;
      for (let i = 0; i < GUARDRAIL_OFFSETS.length; i++) {
        const off = GUARDRAIL_OFFSETS[i];
        const tx = state.x + Math.cos(ang + off) * speed * dt * 0.72;
        const tz = state.z + Math.sin(ang + off) * speed * dt * 0.72;
        if (tryResolvedStep(state, tx, tz, colliders)) { moved = true; break; }
      }
      if (!moved) { state.vx *= 0.2; state.vz *= 0.2; }
      state.hitGuardrail = true;
    }
  }

  // Smooth facing yaw toward horizontal velocity
  const horizSpeed = Math.hypot(state.vx, state.vz);
  state.speed = horizSpeed;
  if (horizSpeed > 0.35) {
    const targetYaw = Math.atan2(state.vx, state.vz);
    const delta = shortestAngleDelta(state.yaw, targetYaw);
    state.yaw += delta * (1 - Math.exp(-12.5 * dt));
  }

  // Jump buffering & coyote time
  if (input.jumpJustPressed) {
    state.jumpBufferTimer = JUMP_BUFFER_TIME;
  } else {
    state.jumpBufferTimer = Math.max(0, state.jumpBufferTimer - dt);
  }

  if (state.grounded) {
    state.coyoteTimer = COYOTE_TIME;
  } else {
    state.coyoteTimer = Math.max(0, state.coyoteTimer - dt);
  }

  if (state.jumpBufferTimer > 0 && state.coyoteTimer > 0) {
    state.vy = JUMP_VELOCITY;
    state.grounded = false;
    state.coyoteTimer = 0;
    state.jumpBufferTimer = 0;
    state.squashX = 0.84;
    state.squashY = 1.2;
    events.jumped = true;
  }

  // Variable jump height cut when released early
  if (!input.jumpHeld && state.vy > 3.5) {
    state.vy *= 0.65;
  }

  // Vertical gravity + ground snapping
  const groundY = getPlayerSupportHeight(state.x, state.z);
  const wasGrounded = state.grounded;
  state.vy += GRAVITY * dt;
  state.y += state.vy * dt;

  if (state.y <= groundY + 0.02 && state.vy <= 0) {
    state.y = groundY;
    if (!wasGrounded && state.vy < -1.5) {
      state.squashX = 1.2;
      state.squashY = 0.8;
      events.landed = true;
    }
    state.vy = 0;
    state.grounded = true;
  } else if (wasGrounded && Math.abs(state.y - groundY) < 0.45 && state.vy <= 0) {
    // Keep Sonny smoothly glued when running down ramps/hills
    state.y = groundY;
    state.vy = 0;
    state.grounded = true;
  } else {
    state.grounded = false;
  }

  const prevShallow = state.inShallowWater;
  state.inShallowWater = isTerrainSurfaceShallowWater(state.x, state.z) && state.y <= 0.25;
  if (state.inShallowWater && (!prevShallow || events.landed)) {
    events.splashed = true;
  }

  // Exponentially damp squash-and-stretch back to 1
  const sqDamp = 1 - Math.exp(-12 * dt);
  state.squashX += (1 - state.squashX) * sqDamp;
  state.squashY += (1 - state.squashY) * sqDamp;

  return events;
}
