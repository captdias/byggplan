import * as THREE from 'three';

export interface MaterialLibrary {
  concrete: THREE.MeshStandardMaterial;
  steel: THREE.MeshStandardMaterial;
  impregnatedWood: THREE.MeshStandardMaterial;
  spruceWood: THREE.MeshStandardMaterial;
  osbChipboard: THREE.MeshStandardMaterial;
  insulation: THREE.MeshStandardMaterial;
  vindsperre: THREE.MeshStandardMaterial;
  cladding: THREE.MeshStandardMaterial;
  claddingVertical: THREE.MeshStandardMaterial;
  claddingHorizontal: THREE.MeshStandardMaterial;
  claddingGroove: THREE.MeshStandardMaterial;
  trimWhite: THREE.MeshStandardMaterial;
  roofTiles: THREE.MeshStandardMaterial;
  roofShingles: THREE.MeshStandardMaterial;
  roofMetal: THREE.MeshStandardMaterial;
  windowFrame: THREE.MeshStandardMaterial;
  windowGlass: THREE.MeshPhysicalMaterial;
  doorLeaf: THREE.MeshStandardMaterial;
  vaporBarrier: THREE.MeshStandardMaterial;
  asfaltPlate: THREE.MeshStandardMaterial;
  epsFoam: THREE.MeshStandardMaterial;
  gravel: THREE.MeshStandardMaterial;
  dispose: () => void;
}

function makeCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, width, height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export type CladdingFinishId = 'natur' | 'skifer' | 'roros' | 'dempet' | 'hvit';

export const CLADDING_FINISHES: Record<
  CladdingFinishId,
  { label: string; hex: string; swatch: string }
> = {
  natur: { label: 'Jernvitrol / Natur', hex: '#9E8F78', swatch: '#9E8F78' },
  skifer: { label: 'Skifergrå', hex: '#4B5563', swatch: '#4B5563' },
  roros: { label: 'Rørosrød', hex: '#7F2722', swatch: '#7F2722' },
  dempet: { label: 'Dempet Sort', hex: '#27272A', swatch: '#27272A' },
  hvit: { label: 'Klassisk Hvit', hex: '#EAE8E1', swatch: '#EAE8E1' },
};

export function createMaterialLibrary(
  maxAnisotropy: number,
  isSoftwareGl: boolean,
  claddingFinish: CladdingFinishId = 'skifer',
): MaterialLibrary {
  const textures: THREE.Texture[] = [];

  // 1. Spruce wood grain
  const spruceTex = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#DFBA87';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 65; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(165, 112, 52, 0.14)' : 'rgba(245, 224, 185, 0.16)';
        const y = (i / 65) * h;
        ctx.fillRect(0, y, w, 2 + (i % 3));
      }
    },
    maxAnisotropy,
    1,
    1,
  );
  textures.push(spruceTex);

  // 2. Impregnated wood
  const impTex = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#9D9165';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 50; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(84, 78, 45, 0.18)' : 'rgba(195, 185, 140, 0.12)';
        ctx.fillRect(0, (i / 50) * h, w, 3);
      }
    },
    maxAnisotropy,
  );
  textures.push(impTex);

  // 3. Concrete aggregate
  const concreteTex = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#9EA3A8';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 800; i++) {
        const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
        const y = (Math.sin(i * 78.233) * 43758.5453) % 1;
        const px = Math.abs(x) * w;
        const py = Math.abs(y) * h;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(60,65,70,0.16)' : 'rgba(235,235,238,0.18)';
        ctx.fillRect(px, py, 3, 3);
      }
    },
    maxAnisotropy,
    2,
    2,
  );
  textures.push(concreteTex);

  // 4. OSB / Gulvspon chipboard
  const osbTex = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#CCA777';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 320; i++) {
        const rx = Math.abs((Math.sin(i * 19.1) * 9123.4) % 1) * w;
        const ry = Math.abs((Math.sin(i * 43.7) * 5412.8) % 1) * h;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(155, 108, 52, 0.25)' : 'rgba(230, 200, 155, 0.28)';
        ctx.save();
        ctx.translate(rx, ry);
        ctx.rotate((i % 7) * 0.45);
        ctx.fillRect(-8, -3, 16, 6);
        ctx.restore();
      }
    },
    maxAnisotropy,
    3,
    3,
  );
  textures.push(osbTex);

  // 5. Mineral wool insulation
  const woolTex = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#E5B83B';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 400; i++) {
        const rx = Math.abs((Math.sin(i * 17.3) * 7123.1) % 1) * w;
        const ry = Math.abs((Math.sin(i * 31.9) * 3311.5) % 1) * h;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 240, 175, 0.25)' : 'rgba(180, 125, 20, 0.2)';
        ctx.fillRect(rx, ry, 10, 2);
      }
    },
    maxAnisotropy,
    2,
    2,
  );
  textures.push(woolTex);

  // 6. Vindsperre board with subtle grid markings
  const vindsperreTex = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#4B5563';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, w - 2, h - 2);
      ctx.beginPath();
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w / 2, h);
      ctx.stroke();
    },
    maxAnisotropy,
    4,
    2,
  );
  textures.push(vindsperreTex);

  // 7. Cladding finish with subtle directional wood grain (vertical & horizontal)
  const finishHex = CLADDING_FINISHES[claddingFinish].hex;
  const claddingHorizontalTex = makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = finishHex;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 160; i++) {
        const y = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1) * h;
        const len = 80 + Math.abs((Math.sin(i * 31.7) * 9123.1) % 1) * (w - 80);
        const x = Math.abs((Math.sin(i * 78.233) * 19432.2) % 1) * (w - len * 0.4);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.032)' : 'rgba(255,255,255,0.025)';
        ctx.fillRect(x, y, len, 1.5);
      }
    },
    maxAnisotropy,
    1,
    1,
  );
  textures.push(claddingHorizontalTex);

  const claddingVerticalTex = makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = finishHex;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 160; i++) {
        const x = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1) * w;
        const len = 80 + Math.abs((Math.sin(i * 31.7) * 9123.1) % 1) * (h - 80);
        const y = Math.abs((Math.sin(i * 78.233) * 19432.2) % 1) * (h - len * 0.4);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.032)' : 'rgba(255,255,255,0.025)';
        ctx.fillRect(x, y, 1.5, len);
      }
    },
    maxAnisotropy,
    1,
    1,
  );
  textures.push(claddingVerticalTex);

  // 8. Concrete roof tiles texture (subtle mineral grain + vertical interlock seam per 300mm tile)
  const tileTex = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#363A42';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 1100; i++) {
        const rx = Math.abs((Math.sin(i * 17.13) * 43758.5453) % 1) * w;
        const ry = Math.abs((Math.sin(i * 63.71) * 19432.17) % 1) * h;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.08)';
        ctx.fillRect(rx, ry, 2.5, 2.5);
      }
      // Subtle interlock seam at x = 0 (repeats every 300mm tile width)
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(0, 0, 3, h);
    },
    maxAnisotropy,
    1,
    1,
  );
  textures.push(tileTex);

  // 9. Roof shingles texture (horizontally staggered slate tabs)
  const shingleTex = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#2B2D31';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 650; i++) {
        const rx = Math.abs((Math.sin(i * 19.3) * 31234.5) % 1) * w;
        const ry = Math.abs((Math.sin(i * 41.7) * 52341.2) % 1) * h;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.08)';
        ctx.fillRect(rx, ry, 2, 2);
      }
      const rows = 4;
      for (let r = 0; r < rows; r++) {
        const y = (r / rows) * h;
        ctx.fillStyle = r % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.1)';
        ctx.fillRect(0, y, w, h / rows);
        ctx.strokeStyle = 'rgba(0,0,0,0.45)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
        const cols = 3;
        for (let c = 0; c < cols; c++) {
          const cx = ((c + (r % 2) * 0.5) / cols) * w;
          ctx.beginPath();
          ctx.moveTo(cx, y);
          ctx.lineTo(cx, y + h / rows);
          ctx.stroke();
        }
      }
    },
    maxAnisotropy,
    1,
    1,
  );
  textures.push(shingleTex);

  // 10. Standing seam metal roof texture (seams run vertically along V = ridge-to-eave)
  const metalTex = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#272C33';
      ctx.fillRect(0, 0, w, h);
      const seams = 2;
      for (let s = 0; s < seams; s++) {
        const x = (s / seams) * w;
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.fillRect(x, 0, 4, h);
        ctx.fillStyle = 'rgba(0,0,0,0.38)';
        ctx.fillRect(x + 4, 0, 5, h);
      }
    },
    maxAnisotropy,
    1,
    1,
  );
  textures.push(metalTex);

  const concrete = new THREE.MeshStandardMaterial({
    map: concreteTex,
    roughness: 0.92,
    metalness: 0.02,
  });

  const steel = new THREE.MeshStandardMaterial({
    color: 0xb8c2cc,
    roughness: 0.28,
    metalness: 0.88,
  });

  const impregnatedWood = new THREE.MeshStandardMaterial({
    map: impTex,
    roughness: 0.82,
    metalness: 0.0,
  });

  const spruceWood = new THREE.MeshStandardMaterial({
    map: spruceTex,
    roughness: 0.78,
    metalness: 0.0,
  });

  const osbChipboard = new THREE.MeshStandardMaterial({
    map: osbTex,
    roughness: 0.85,
    metalness: 0.0,
  });

  const insulation = new THREE.MeshStandardMaterial({
    map: woolTex,
    roughness: 0.95,
    metalness: 0.0,
  });

  const vindsperre = new THREE.MeshStandardMaterial({
    map: vindsperreTex,
    roughness: 0.88,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const claddingHorizontal = new THREE.MeshStandardMaterial({
    map: claddingHorizontalTex,
    roughness: 0.78,
    metalness: 0.02,
  });

  const claddingVertical = new THREE.MeshStandardMaterial({
    map: claddingVerticalTex,
    roughness: 0.78,
    metalness: 0.02,
  });

  const claddingGrooveColor = new THREE.Color(finishHex).multiplyScalar(0.72);
  const claddingGroove = new THREE.MeshStandardMaterial({
    color: claddingGrooveColor,
    roughness: 0.88,
    metalness: 0.01,
  });

  const cladding = claddingHorizontal;

  const trimWhite = new THREE.MeshStandardMaterial({
    color: 0xf4f3ef,
    roughness: 0.55,
    metalness: 0.02,
  });

  const roofTiles = new THREE.MeshStandardMaterial({
    map: tileTex,
    roughness: 0.58,
    metalness: 0.08,
  });

  const roofShingles = new THREE.MeshStandardMaterial({
    map: shingleTex,
    roughness: 0.88,
    metalness: 0.04,
  });

  const roofMetal = new THREE.MeshStandardMaterial({
    map: metalTex,
    roughness: 0.34,
    metalness: 0.72,
  });

  const windowFrame = new THREE.MeshStandardMaterial({
    color: 0xf2f2ee,
    roughness: 0.42,
    metalness: 0.08,
  });

  const windowGlass = new THREE.MeshPhysicalMaterial({
    color: 0xd9edf7,
    roughness: 0.08,
    metalness: 0.05,
    transmission: isSoftwareGl ? 0 : 0.72,
    transparent: true,
    opacity: isSoftwareGl ? 0.45 : 0.88,
    ior: 1.5,
    reflectivity: 0.9,
  });

  const doorLeaf = new THREE.MeshStandardMaterial({
    color: 0x3b424c,
    roughness: 0.52,
    metalness: 0.05,
  });

  const vaporBarrier = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.25,
    metalness: 0.02,
    transparent: true,
    opacity: 0.36,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const asfaltPlate = new THREE.MeshStandardMaterial({
    color: 0x2c2a27,
    roughness: 0.94,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const epsFoam = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    roughness: 0.9,
    metalness: 0.0,
  });

  const gravel = new THREE.MeshStandardMaterial({
    color: 0x7b7e82,
    roughness: 0.96,
    metalness: 0.0,
  });

  const allMaterials = [
    concrete,
    steel,
    impregnatedWood,
    spruceWood,
    osbChipboard,
    insulation,
    vindsperre,
    claddingHorizontal,
    claddingVertical,
    claddingGroove,
    trimWhite,
    roofTiles,
    roofShingles,
    roofMetal,
    windowFrame,
    windowGlass,
    doorLeaf,
    vaporBarrier,
    asfaltPlate,
    epsFoam,
    gravel,
  ];

  return {
    concrete,
    steel,
    impregnatedWood,
    spruceWood,
    osbChipboard,
    insulation,
    vindsperre,
    cladding,
    claddingVertical,
    claddingHorizontal,
    claddingGroove,
    trimWhite,
    roofTiles,
    roofShingles,
    roofMetal,
    windowFrame,
    windowGlass,
    doorLeaf,
    vaporBarrier,
    asfaltPlate,
    epsFoam,
    gravel,
    dispose: () => {
      allMaterials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
