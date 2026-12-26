// Floor boards, tile and stone, drawn once on small canvases.

import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from '../../../vendor/three/three.module.min.js';

function sheet(width, height, draw) {
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width, height });
  draw(canvas.getContext('2d'));
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function dice(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Eight boards five inches wide, their ends staggered, over 40 by 80 inches. */
function oak(pen) {
  const roll = dice(11);
  const wide = 128;
  for (let board = 0; board < 8; board++) {
    const start = roll() * 1024;
    for (const part of [0, 1]) {
      const hue = 29 + roll() * 5;
      const light = 57 + roll() * 11;
      const y = start + part * 1024;
      for (const top of [y - 2048, y - 1024, y]) {
        pen.fillStyle = `hsl(${hue} 38% ${light}%)`;
        pen.fillRect(board * wide, top, wide, 1024);
        const grain = dice(100 * board + part + 1);
        for (let n = 0; n < 26; n++) {
          pen.strokeStyle = `hsl(${hue - 5} 40% ${light - 14}% / ${0.06 + grain() * 0.16})`;
          pen.lineWidth = 1 + grain() * 2.4;
          const x = board * wide + grain() * wide;
          pen.beginPath();
          pen.moveTo(x, top);
          pen.bezierCurveTo(x + (grain() - 0.5) * 26, top + 340, x + (grain() - 0.5) * 26, top + 680, x + (grain() - 0.5) * 8, top + 1024);
          pen.stroke();
        }
        pen.fillStyle = 'rgb(60 36 18 / 0.5)';
        pen.fillRect(board * wide, top, wide, 3);
      }
    }
    pen.fillStyle = 'rgb(60 36 18 / 0.42)';
    pen.fillRect(board * wide, 0, 2.5, 2048);
  }
}

const squares = (base, spread, line, seed) => (pen) => {
  const roll = dice(seed);
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      pen.fillStyle = `hsl(${base[0]} ${base[1]}% ${base[2] + (roll() - 0.5) * spread}%)`;
      pen.fillRect(x * 128, y * 128, 128, 128);
      for (let n = 0; n < 60; n++) {
        pen.fillStyle = `rgb(${roll() > 0.5 ? '255 255 255' : '0 0 0'} / ${roll() * 0.045})`;
        pen.beginPath();
        pen.ellipse(x * 128 + roll() * 128, y * 128 + roll() * 128, roll() * 22, roll() * 7, roll() * 3, 0, 7);
        pen.fill();
      }
    }
  }
  pen.strokeStyle = line;
  pen.lineWidth = 3;
  for (let n = 0; n <= 4; n++) {
    pen.strokeRect(-4, n * 128, 520, 0.01);
    pen.strokeRect(n * 128, -4, 0.01, 520);
  }
};

/** Each floor with the inches one repeat covers, across and along. */
export const makeFloors = () => ({
  oak: { map: sheet(1024, 2048, oak), size: [40, 80], roughness: 0.55 },
  tile: { map: sheet(512, 512, squares([205, 8, 80], 4, 'rgb(120 128 134 / 0.75)', 5)), size: [48, 48], roughness: 0.32 },
  stone: { map: sheet(512, 512, squares([30, 6, 58], 8, 'rgb(70 66 62 / 0.75)', 9)), size: [96, 96], roughness: 0.5 },
});
