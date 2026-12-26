// Where the sun is, and which rooms it gets into. Hours are sun time: at 12 the sun
// is at its highest, whatever the clock on the wall says.

import { HEAD, WALL } from './units.js';
import { isOutside, wallOf, wallsOf } from './walls.js';

const RAD = Math.PI / 180;

/** Day of the year for the 21st of each month. */
export const DAYS = [21, 52, 80, 111, 141, 172, 202, 233, 264, 294, 325, 355];

/** Tilt of the earth toward the sun, in degrees (Cooper's formula). */
export const declination = (day) => 23.45 * Math.sin((360 / 365) * (284 + day) * RAD);

/** @returns {{altitude, azimuth}} degrees above the horizon, and clockwise from north */
export function sunAt(day, hour, latitude) {
  const d = declination(day) * RAD;
  const l = latitude * RAD;
  const h = (hour - 12) * 15 * RAD;
  const up = Math.sin(l) * Math.sin(d) + Math.cos(l) * Math.cos(d) * Math.cos(h);
  const east = -Math.cos(d) * Math.sin(h);
  const north = Math.cos(l) * Math.sin(d) - Math.sin(l) * Math.cos(d) * Math.cos(h);
  return { altitude: Math.asin(up) / RAD, azimuth: (Math.atan2(east, north) / RAD + 360) % 360 };
}

/** Sunrise and sunset, or nulls when the sun stays up or down. */
export function daylight(day, latitude) {
  const x = -Math.tan(latitude * RAD) * Math.tan(declination(day) * RAD);
  if (Math.abs(x) >= 1) return { rise: null, set: null };
  const half = Math.acos(x) / RAD / 15;
  return { rise: 12 - half, set: 12 + half };
}

/** The way to the sun on the page: x right, y down, z up. `north` turns the compass clockwise. */
export function toSun({ altitude, azimuth }, north) {
  const turn = (azimuth + north) * RAD;
  const level = Math.cos(altitude * RAD);
  return { x: Math.sin(turn) * level, y: -Math.cos(turn) * level, z: Math.sin(altitude * RAD) };
}

const isGlass = ({ kind }) => kind === 'window' || kind === 'slider';

/** Outside glass, with the room behind it and the way it faces. */
export function glassOf(plan) {
  const walls = wallsOf(plan.rooms);
  return plan.openings.filter(isGlass).flatMap((opening) => {
    const wall = wallOf(walls, opening);
    if (!wall || !isOutside(wall)) return [];
    const sign = wall.a ? 1 : -1;
    const face = opening.axis === 'v' ? { x: sign, y: 0 } : { x: 0, y: sign };
    const middle = opening.axis === 'v' ? { x: opening.c, y: opening.at } : { x: opening.at, y: opening.c };
    return [{ opening, room: wall.a ?? wall.b, face, x: middle.x + face.x * 4, y: middle.y + face.y * 4, z: (opening.sill + HEAD) / 2 }];
  });
}

/** Does another part of the house stand between this window and the sun? */
function shaded(rooms, { x, y, z }, sun) {
  for (const room of rooms) {
    let enter = 0;
    let leave = Infinity;
    for (const [from, way, low, high] of [[x, sun.x, room.x, room.x + room.w], [y, sun.y, room.y, room.y + room.h]]) {
      if (Math.abs(way) < 1e-9) {
        if (from <= low || from >= high) leave = -1;
        continue;
      }
      const [p, q] = [(low - from) / way, (high - from) / way];
      enter = Math.max(enter, Math.min(p, q));
      leave = Math.min(leave, Math.max(p, q));
    }
    if (leave > enter && z + enter * sun.z < WALL) return true;
  }
  return false;
}

const EVERY = 1 / 6; // ten minutes
const LOWEST = 3; // degrees: any lower and trees and neighbors are in the way

/** Hours of direct sun in each room on one day. @returns {Object<string, {hours, first, last}>} */
export function sunHours(plan, day, latitude) {
  const glass = glassOf(plan);
  const result = Object.fromEntries(plan.rooms.map(({ id }) => [id, { hours: 0, first: null, last: null }]));
  for (let step = 0; step < 24 / EVERY; step++) {
    const hour = (step + 0.5) * EVERY;
    const place = sunAt(day, hour, latitude);
    if (place.altitude < LOWEST) continue;
    const sun = toSun(place, plan.north);
    const lit = new Set();
    for (const pane of glass) {
      if (lit.has(pane.room) || pane.face.x * sun.x + pane.face.y * sun.y < 0.05) continue;
      if (!shaded(plan.rooms, pane, sun)) lit.add(pane.room);
    }
    for (const id of lit) {
      const room = result[id];
      room.hours += EVERY;
      room.first ??= hour - EVERY / 2;
      room.last = hour + EVERY / 2;
    }
  }
  return result;
}
