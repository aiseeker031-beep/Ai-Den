import * as THREE from 'three';
import type { OfficeZone } from '@/lib/types';

/**
 * Generates an architectural dark slate/terrazzo floor texture with subtle seam grid + bump map.
 */
export function createFloorTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  ctx.fillStyle = '#141922';
  ctx.fillRect(0, 0, size, size);

  // Subtle terrazzo mineral speckles
  for (let i = 0; i < 900; i++) {
    const x = (i * 73) % size;
    const y = (i * 137) % size;
    const r = (i % 3) + 0.6;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(16,185,129,0.018)';
    ctx.fillRect(x, y, r, r);
  }

  // Architectural tile seams (2x2 per repeat)
  ctx.strokeStyle = 'rgba(255,255,255,0.055)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, size - 2, size - 2);
  ctx.beginPath();
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size / 2, size);
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.stroke();

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(16, 12);
  map.anisotropy = maxAnisotropy;

  // Grayscale bump map (linear space)
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);
  bctx.strokeStyle = '#303030';
  bctx.lineWidth = 3;
  bctx.strokeRect(1, 1, 254, 254);
  bctx.beginPath();
  bctx.moveTo(128, 0);
  bctx.lineTo(128, 256);
  bctx.moveTo(0, 128);
  bctx.lineTo(256, 128);
  bctx.stroke();

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(16, 12);

  return { map, bumpMap };
}

/**
 * Generates role-specific monitor screen graphics so each workstation displays authentic domain activity.
 */
export function createMonitorTexture(
  theme: OfficeZone['screenTheme'],
  accentHex: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 224;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0b1018';
  ctx.fillRect(0, 0, 384, 224);

  // Top bar
  ctx.fillStyle = '#141c28';
  ctx.fillRect(0, 0, 384, 26);
  ctx.fillStyle = accentHex;
  ctx.fillRect(12, 9, 8, 8);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 11px monospace';
  ctx.fillText(theme.toUpperCase() + ' WORKBENCH', 28, 17);

  if (theme === 'design') {
    // Wireframe layout canvas
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 42, 160, 155);
    ctx.fillStyle = 'rgba(245,158,11,0.18)';
    ctx.fillRect(32, 56, 136, 32);
    ctx.fillStyle = '#334155';
    ctx.fillRect(32, 100, 62, 78);
    ctx.fillRect(106, 100, 62, 78);
    // Color swatches on right
    const swatches = [accentHex, '#10b981', '#38bdf8', '#f1f5f9'];
    swatches.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.fillRect(204 + i * 38, 46, 28, 28);
    });
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#334155' : '#1e293b';
      ctx.fillRect(204, 92 + i * 18, 150, 10);
    }
  } else if (theme === 'orchestrator' || theme === 'roadmap') {
    // DAG / Milestone nodes
    const nodes = [
      [60, 110],
      [155, 72],
      [155, 152],
      [255, 110],
      [332, 110],
    ];
    ctx.strokeStyle = 'rgba(148,163,184,0.45)';
    ctx.lineWidth = 2;
    const edges = [
      [0, 1],
      [0, 2],
      [1, 3],
      [2, 3],
      [3, 4],
    ];
    edges.forEach(([a, b]) => {
      ctx.beginPath();
      ctx.moveTo(nodes[a][0], nodes[a][1]);
      ctx.lineTo(nodes[b][0], nodes[b][1]);
      ctx.stroke();
    });
    nodes.forEach(([x, y], idx) => {
      ctx.fillStyle = idx < 3 ? accentHex : '#1e293b';
      ctx.beginPath();
      ctx.arc(x, y, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = accentHex;
      ctx.stroke();
    });
  } else if (theme === 'security' || theme === 'qa') {
    // Audit matrix / checks
    for (let row = 0; row < 6; row++) {
      ctx.fillStyle = row % 2 === 0 ? '#111827' : '#0f1622';
      ctx.fillRect(16, 40 + row * 28, 352, 22);
      ctx.fillStyle = row === 4 && theme === 'security' ? '#f43f5e' : accentHex;
      ctx.fillRect(24, 46 + row * 28, 10, 10);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(46, 48 + row * 28, 140 + (row % 3) * 35, 6);
      ctx.fillStyle = '#475569';
      ctx.fillRect(290, 48 + row * 28, 66, 6);
    }
  } else {
    // Code editor / terminal lines
    ctx.fillStyle = '#0f1622';
    ctx.fillRect(14, 36, 90, 174);
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i === 2 ? accentHex : '#334155';
      ctx.fillRect(24, 48 + i * 19, 64, 7);
    }
    for (let i = 0; i < 10; i++) {
      const indent = (i % 3) * 14;
      const w = 85 + ((i * 47) % 140);
      ctx.fillStyle = i % 4 === 0 ? accentHex : i % 3 === 0 ? '#64748b' : '#cbd5e1';
      ctx.fillRect(120 + indent, 44 + i * 16, Math.min(w, 230 - indent), 7);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates crisp overhead workstation nameplate texture.
 */
export function createNameplateTexture(
  name: string,
  role: string,
  accentHex: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#11161f';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 508, 124);

  // Clean horizontal accent top edge
  ctx.fillStyle = accentHex;
  ctx.fillRect(2, 2, 508, 8);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 34px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(name, 256, 62);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 22px "DM Sans", system-ui, sans-serif';
  ctx.fillText(role, 256, 98);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Dynamic central holographic task board texture updated whenever active task changes.
 */
export function createTaskBoardTexture(
  title: string,
  stage: string,
  progress: number,
  statusLabel: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 384;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  drawTaskBoardCanvas(canvas, title, stage, progress, statusLabel);
  tex.needsUpdate = true;
  return tex;
}

export function drawTaskBoardCanvas(
  canvas: HTMLCanvasElement,
  title: string,
  stage: string,
  progress: number,
  statusLabel: string,
): void {
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0d131c';
  ctx.fillRect(0, 0, 768, 384);

  ctx.strokeStyle = 'rgba(16, 185, 129, 0.45)';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 752, 368);

  // Header
  ctx.fillStyle = '#10b981';
  ctx.font = '700 22px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('AGENT HQ · CENTRAL TASK BOARD', 36, 56);

  ctx.fillStyle = '#94a3b8';
  ctx.textAlign = 'right';
  ctx.fillText(statusLabel.toUpperCase(), 732, 56);

  // Divider
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(36, 74, 696, 2);

  // Active task title (wrapped up to 2 lines)
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 32px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'left';
  const words = title.split(' ');
  let line1 = '';
  let line2 = '';
  for (const w of words) {
    if ((line1 + ' ' + w).trim().length <= 34) {
      line1 = (line1 + ' ' + w).trim();
    } else if ((line2 + ' ' + w).trim().length <= 34) {
      line2 = (line2 + ' ' + w).trim();
    }
  }
  ctx.fillText(line1 || 'Ready for Task Assignment', 36, 134);
  if (line2) ctx.fillText(line2, 36, 178);

  // Stage label
  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 22px "DM Sans", system-ui, sans-serif';
  ctx.fillText(stage.slice(0, 56), 36, 236);

  // Progress bar
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(36, 286, 696, 24);
  const clamped = Math.max(0, Math.min(100, progress));
  ctx.fillStyle = statusLabel === 'failed' ? '#f43f5e' : '#10b981';
  ctx.fillRect(36, 286, (696 * clamped) / 100, 24);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 20px monospace';
  ctx.fillText(`PROGRESS: ${clamped}%`, 36, 344);
}

/**
 * Radial soft contact shadow texture for grounded characters & chairs.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.58)');
  grad.addColorStop(0.6, 'rgba(0, 0, 0, 0.24)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
