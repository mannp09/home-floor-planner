// Everything is in whole inches. x runs right across the page and y runs down it.

export const WALL = 108; // floor to ceiling
export const HEAD = 84; // top of every door and window
export const OUTER = 6; // thickness of an outside wall
export const INNER = 4.5;
export const GRID = 6; // walls snap to this
export const SMALLEST = 36; // no room is thinner than this
export const LARGEST = 1200; // no home is wider or deeper than 100 feet

export const snap = (value, step = GRID) => Math.round(value / step) * step;
export const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

const METERS = 0.0254;

/** 126 is 10′ 6″, or 3.20 m */
export function length(inches, metric = false) {
  if (metric) return `${(inches * METERS).toFixed(2)} m`;
  const whole = Math.round(inches);
  const feet = Math.floor(whole / 12);
  const rest = whole % 12;
  if (!feet) return `${rest}″`;
  return rest ? `${feet}′ ${rest}″` : `${feet}′`;
}

export function area(squareInches, metric = false) {
  const value = metric ? squareInches * METERS * METERS : squareInches / 144;
  return `${value < 10 ? value.toFixed(1) : Math.round(value).toLocaleString('en-US')} ${metric ? 'm²' : 'sq ft'}`;
}

/** 16.5 is 4:30 PM */
export function clock(hours) {
  const minutes = Math.round(hours * 60) % 1440;
  const h = Math.floor(minutes / 60);
  return `${h % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}
