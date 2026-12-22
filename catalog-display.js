/**
 * games/number-crush/catalog-display.js
 * Custom 3D catalog backdrop for Number Crush:
 * Cascading hexagonal number tiles falling in columns and popping in combo chains.
 */

function makeHexNumTexture(THREE, num, colorHex) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.clearRect(0, 0, 128, 128);

  // Draw hexagon
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 - Math.PI / 6;
    const x = 64 + Math.cos(a) * 54;
    const y = 64 + Math.sin(a) * 54;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = 'rgba(16, 18, 36, 0.85)';
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = colorHex;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 56px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(num), 64, 66);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCatalogDisplay({ THREE, group }) {
  const colors = ['#ff4d94', '#00e5ff', '#ffbe0b', '#3ee69a', '#a86bff'];
  const tiles = [];

  for (let i = 0; i < 26; i++) {
    const num = (i % 9) + 1;
    const col = colors[i % colors.length];
    const tex = makeHexNumTexture(THREE, num, col);
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.86, depthWrite: false })
    );
    const colIdx = i % 9;
    const x = -9.2 + colIdx * 2.3;
    const y = -0.5 + ((i * 2.1) % 8.2);
    const z = -4.0 - (i % 4) * 1.3;
    sp.position.set(x, y, z);
    sp.scale.set(1.15, 1.15, 1);
    sp.userData = {
      speed: 0.7 + (colIdx % 4) * 0.25,
      phase: i * 0.8,
      popCycle: 3.5 + (i % 5) * 0.9,
    };
    group.add(sp);
    tiles.push(sp);
  }

  return {
    update(dt, t) {
      for (const tile of tiles) {
        tile.position.y -= tile.userData.speed * dt;
        if (tile.position.y < -1.2) {
          tile.position.y = 7.6;
        }
        const pop = Math.sin(t * 2.5 + tile.userData.phase);
        const s = pop > 0.92 ? 1.35 : 1.12;
        tile.scale.set(s, s, 1);
      }
    },
  };
}
