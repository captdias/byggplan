import * as THREE from 'three';
import {
  BuildingConfig,
  DerivedGeometry,
  LayerVisibility,
  Opening,
  WallFrameLayout,
  WallSide,
} from '../types/building';
import { MaterialLibrary } from './textures';

export interface ExplodablePart {
  object: THREE.Object3D;
  basePos: THREE.Vector3;
  explodeOffset: THREE.Vector3;
  layerKey: keyof LayerVisibility;
}

export interface BuiltBuildingModel {
  root: THREE.Group;
  parts: ExplodablePart[];
  dispose: () => void;
}

const MM = 0.001; // 1 mm = 0.001 m

function createBoxMesh(
  w: number,
  h: number,
  d: number,
  material: THREE.Material,
  geometries: THREE.BufferGeometry[],
  castShadow = true,
  receiveShadow = true,
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d);
  geometries.push(geo);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  return mesh;
}

function createVerticalBoardMesh(
  x0: number,
  x1: number,
  y0: number,
  yTopLeft: number,
  yTopRight: number,
  depth: number,
  zCenter: number,
  material: THREE.Material,
  geometries: THREE.BufferGeometry[],
  peakPoint?: { x: number; y: number } | null,
): THREE.Mesh | null {
  const w = x1 - x0;
  if (w <= 0.008) return null;
  const ytL = Math.max(y0, yTopLeft);
  const ytR = Math.max(y0, yTopRight);
  const maxH = Math.max(ytL, ytR, peakPoint ? peakPoint.y : y0) - y0;
  if (maxH <= 0.015) return null;

  if (!peakPoint && Math.abs(ytL - ytR) < 0.003) {
    const h = (ytL + ytR) / 2 - y0;
    const mesh = createBoxMesh(w, h, depth, material, geometries);
    mesh.position.set((x0 + x1) / 2, y0 + h / 2, zCenter);
    return mesh;
  }

  const shape = new THREE.Shape();
  shape.moveTo(x0, y0);
  shape.lineTo(x1, y0);
  shape.lineTo(x1, ytR);
  if (peakPoint && peakPoint.x > x0 + 0.003 && peakPoint.x < x1 - 0.003) {
    shape.lineTo(peakPoint.x, Math.max(y0, peakPoint.y));
  }
  shape.lineTo(x0, ytL);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geometries.push(geo);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(0, 0, zCenter - depth / 2);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Subtract 1D intervals [a, b] from [min, max]
 */
function subtractIntervals(
  min: number,
  max: number,
  holes: Array<[number, number]>,
): Array<[number, number]> {
  let intervals: Array<[number, number]> = [[min, max]];
  for (const [hMin, hMax] of holes) {
    const next: Array<[number, number]> = [];
    for (const [s, e] of intervals) {
      if (hMax <= s || hMin >= e) {
        next.push([s, e]);
      } else {
        if (hMin > s) next.push([s, hMin]);
        if (hMax < e) next.push([hMax, e]);
      }
    }
    intervals = next;
  }
  return intervals.filter(([s, e]) => e - s > 0.015);
}

/**
 * Create an extruded wall sheet with rectangular holes for openings (and optional gable slope top)
 */
function createWallSheetWithHoles(
  wallLenM: number,
  baseHeightM: number,
  thicknessM: number,
  openings: Opening[],
  gablePeakExtraM: number, // >0 if triangle on top (saltak) or slope (pulttak)
  roofType: 'saltak' | 'pulttak',
  isEastOrWest: boolean,
  side: WallSide,
  material: THREE.Material,
  geometries: THREE.BufferGeometry[],
): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(wallLenM, 0);

  if (isEastOrWest && gablePeakExtraM > 0.005) {
    if (roofType === 'saltak') {
      shape.lineTo(wallLenM, baseHeightM);
      shape.lineTo(wallLenM / 2, baseHeightM + gablePeakExtraM);
      shape.lineTo(0, baseHeightM);
    } else {
      // Pulttak: high at South (+Z), low at North (-Z)
      // On East (+X) looking from outside: left is South (+Z, high), right is North (-Z, low)
      // On West (-X) looking from outside: left is North (-Z, low), right is South (+Z, high)
      if (side === 'east') {
        shape.lineTo(wallLenM, baseHeightM);
        shape.lineTo(0, baseHeightM + gablePeakExtraM);
      } else {
        shape.lineTo(wallLenM, baseHeightM + gablePeakExtraM);
        shape.lineTo(0, baseHeightM);
      }
    }
  } else if (!isEastOrWest && roofType === 'pulttak' && side === 'south' && gablePeakExtraM > 0.005) {
    shape.lineTo(wallLenM, baseHeightM + gablePeakExtraM);
    shape.lineTo(0, baseHeightM + gablePeakExtraM);
  } else {
    shape.lineTo(wallLenM, baseHeightM);
    shape.lineTo(0, baseHeightM);
  }
  shape.closePath();

  for (const op of openings) {
    const ox = op.offsetMm * MM;
    const oy = op.sillHeightMm * MM;
    const ow = op.widthMm * MM;
    const oh = op.heightMm * MM;
    const hole = new THREE.Path();
    hole.moveTo(ox, oy);
    hole.lineTo(ox + ow, oy);
    hole.lineTo(ox + ow, oy + oh);
    hole.lineTo(ox, oy + oh);
    hole.closePath();
    shape.holes.push(hole);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thicknessM,
    bevelEnabled: false,
  });
  geometries.push(geo);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Helper to place a wall-local group in world coordinates so local +X is left->right when viewed from outside,
 * local +Y is up from floorTopY, and local +Z points outward from the building.
 */
function positionWallGroup(
  group: THREE.Group,
  side: WallSide,
  lengthM: number,
  widthM: number,
  floorTopY: number,
  wallOffsetFromCenterM: number, // distance from center to inner face of wall layer
) {
  if (side === 'south') {
    group.position.set(-lengthM / 2, floorTopY, wallOffsetFromCenterM);
    group.rotation.y = 0;
  } else if (side === 'north') {
    group.position.set(lengthM / 2, floorTopY, -wallOffsetFromCenterM);
    group.rotation.y = Math.PI;
  } else if (side === 'east') {
    group.position.set(wallOffsetFromCenterM, floorTopY, widthM / 2);
    group.rotation.y = Math.PI / 2;
  } else {
    group.position.set(-wallOffsetFromCenterM, floorTopY, -widthM / 2);
    group.rotation.y = -Math.PI / 2;
  }
}

export function buildBuildingModel(
  config: BuildingConfig,
  geometry: DerivedGeometry,
  materials: MaterialLibrary,
): BuiltBuildingModel {
  const root = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const parts: ExplodablePart[] = [];

  const lengthM = config.lengthMm * MM;
  const widthM = config.widthMm * MM;
  const wallH = config.wallHeightMm * MM;
  const studDepthM = geometry.studDepthMm * MM;
  const joistH = geometry.joistHeightMm * MM;
  const deckT = geometry.floorDeckThicknessMm * MM;
  const floorTopY = geometry.floorTopY * MM;
  const wallTopY = geometry.wallTopY * MM;
  const ridgeExtraM = geometry.ridgeHeightAboveWallMm * MM;
  const rafterH = geometry.rafterHeightMm * MM;
  const gableOverhangM = config.gableOverhangMm * MM;
  const eaveOverhangM = config.eaveOverhangMm * MM;
  const slopeAngle = geometry.roofSlopeAngleRad;
  const cosA = Math.cos(slopeAngle);
  const sinA = Math.sin(slopeAngle);
  const tanA = Math.tan(slopeAngle);
  const vRafter = rafterH / cosA;
  const isEnclosedEaves = Boolean(config.eaveEnclosure && config.eaveEnclosure !== 'open');
  const roofStructureType = config.roofStructureType ?? 'taksperrer';
  const ridgeBeamExtension = config.ridgeBeamExtension ?? 'wall';
  const isTakstoler = roofStructureType === 'takstoler';
  const isRidgeThroughGable = !isTakstoler && config.roofType === 'saltak' && ridgeBeamExtension === 'overhang';
  const trussChordH = Math.min(0.098, vRafter * 0.72);

  const registerPart = (
    object: THREE.Object3D,
    layerKey: keyof LayerVisibility,
    explodeOffset: THREE.Vector3,
  ) => {
    root.add(object);
    parts.push({
      object,
      basePos: object.position.clone(),
      explodeOffset,
      layerKey,
    });
  };

  const isConcreteSlab = config.floorType === 'concrete_slab';
  const effectiveFoundationType = isConcreteSlab ? 'ringmur' : config.foundationType;
  const floorSubfloorType = config.floorSubfloorType ?? 'asfaltplate';
  const rawDeckMaterial =
    config.floorDeckMaterial ?? (config.floorType === 'insulated' ? 'gulvspon' : 'terrassebord');
  const effectiveDeckMaterial =
    config.floorType === 'insulated' && rawDeckMaterial === 'terrassebord'
      ? 'gulvspon'
      : config.floorType === 'uninsulated' && rawDeckMaterial === 'gulvspon'
        ? 'terrassebord'
        : rawDeckMaterial;

  // =========================================================================
  // 1. FUNDAMENT (Pilars + Søylesko OR Ringmur / Kantelement)
  // =========================================================================
  const fundamentGroup = new THREE.Group();
  if (effectiveFoundationType === 'pilars') {
    const pierRadius = 0.1;
    const pierHeight = 0.24;
    const pierGeo = new THREE.CylinderGeometry(pierRadius, pierRadius * 1.06, pierHeight, 16);
    geometries.push(pierGeo);

    const shoeBaseGeo = new THREE.BoxGeometry(0.105, 0.012, 0.11);
    const shoeFlangeGeo = new THREE.BoxGeometry(0.008, 0.085, 0.105);
    const shoeStemGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.055, 10);
    geometries.push(shoeBaseGeo, shoeFlangeGeo, shoeStemGeo);

    for (const pt of geometry.pillarGrid) {
      const px = pt.xMm * MM;
      const pz = pt.zMm * MM;

      const pier = new THREE.Mesh(pierGeo, materials.concrete);
      pier.position.set(px, pierHeight / 2 - 0.02, pz);
      pier.castShadow = true;
      pier.receiveShadow = true;
      fundamentGroup.add(pier);

      // Galvanized søylesko
      const stem = new THREE.Mesh(shoeStemGeo, materials.steel);
      stem.position.set(px, 0.24, pz);
      fundamentGroup.add(stem);

      const uBase = new THREE.Mesh(shoeBaseGeo, materials.steel);
      uBase.position.set(px, geometry.bearerBottomY * MM - 0.004, pz);
      fundamentGroup.add(uBase);

      const f1 = new THREE.Mesh(shoeFlangeGeo, materials.steel);
      f1.position.set(px, geometry.bearerBottomY * MM + 0.04, pz - 0.052);
      const f2 = new THREE.Mesh(shoeFlangeGeo, materials.steel);
      f2.position.set(px, geometry.bearerBottomY * MM + 0.04, pz + 0.052);
      fundamentGroup.add(f1, f2);
    }
  } else {
    // Ringmur / L-kantelement perimeter concrete wall
    const wallThick = isConcreteSlab ? 0.15 : 0.2;
    const ringH = 0.3;
    const frontBack = createBoxMesh(lengthM, ringH, wallThick, materials.concrete, geometries);
    const front = frontBack.clone();
    front.position.set(0, ringH / 2, widthM / 2 - wallThick / 2);
    const back = frontBack.clone();
    back.position.set(0, ringH / 2, -widthM / 2 + wallThick / 2);

    const sideM = createBoxMesh(
      wallThick,
      ringH,
      Math.max(0.1, widthM - wallThick * 2),
      materials.concrete,
      geometries,
    );
    const left = sideM.clone();
    left.position.set(-lengthM / 2 + wallThick / 2, ringH / 2, 0);
    const right = sideM.clone();
    right.position.set(lengthM / 2 - wallThick / 2, ringH / 2, 0);
    fundamentGroup.add(front, back, left, right);

    if (!isConcreteSlab) {
      // Simple concrete sub-base inside ventilated ringmur
      const slab = createBoxMesh(
        Math.max(0.1, lengthM - wallThick * 2),
        0.08,
        Math.max(0.1, widthM - wallThick * 2),
        materials.concrete,
        geometries,
      );
      slab.position.set(0, 0.04, 0);
      fundamentGroup.add(slab);
    }
  }
  registerPart(fundamentGroup, 'fundament', new THREE.Vector3(0, -0.25, 0));

  // =========================================================================
  // 2. GULVKONSTRUKSJON (Oppdelt: Bjelkelag/Armering, Tetting/Isolasjon, Dekke)
  // =========================================================================
  const bearerBottomM = geometry.bearerBottomY * MM;
  const bearerH = geometry.bearerHeightMm * MM;
  const joistBottomM = geometry.joistBottomY * MM;
  const joistTopM = geometry.joistTopY * MM;

  const gulvBjelkelagGroup = new THREE.Group();
  const gulvTettingGroup = new THREE.Group();
  const gulvDekkeGroup = new THREE.Group();

  if (isConcreteSlab) {
    const innerL = Math.max(0.2, lengthM - 0.31);
    const innerW = Math.max(0.2, widthM - 0.31);

    // 2a. Bjelkelag/Armering lag: Kapillærbrytende pukk + armeringsnett
    const gravel = createBoxMesh(innerL, 0.06, innerW, materials.gravel, geometries, false, true);
    gravel.position.set(0, 0.03, 0);
    gulvBjelkelagGroup.add(gravel);

    // Rebar grid (armeringsnett Ø8 c/c 250 mm i øvre del av sålen)
    const rebarY = 0.242;
    const barPitch = 0.28;
    const xCount = Math.max(2, Math.floor(innerL / barPitch));
    for (let i = 0; i <= xCount; i++) {
      const bx = -innerL / 2 + 0.05 + (i / xCount) * Math.max(0.1, innerL - 0.1);
      const bar = createBoxMesh(0.008, 0.008, Math.max(0.1, innerW - 0.06), materials.steel, geometries, false, false);
      bar.position.set(bx, rebarY, 0);
      gulvBjelkelagGroup.add(bar);
    }
    const zCount = Math.max(2, Math.floor(innerW / barPitch));
    for (let j = 0; j <= zCount; j++) {
      const bz = -innerW / 2 + 0.05 + (j / zCount) * Math.max(0.1, innerW - 0.1);
      const bar = createBoxMesh(Math.max(0.1, innerL - 0.06), 0.008, 0.008, materials.steel, geometries, false, false);
      bar.position.set(0, rebarY + 0.008, bz);
      gulvBjelkelagGroup.add(bar);
    }

    // 2b. Tetting og isolasjon: 200 mm EPS markisolasjon (plategrid) + radonsperre
    const epsBlockLen = 1.18;
    const epsBlockWid = 0.58;
    const epsCols = Math.ceil(innerL / 1.2);
    const epsRows = Math.ceil(innerW / 0.6);
    for (let ix = 0; ix < epsCols; ix++) {
      const sx = -innerL / 2 + ix * 1.2;
      const bw = Math.min(epsBlockLen, innerL / 2 - sx);
      if (bw <= 0.03) continue;
      for (let iz = 0; iz < epsRows; iz++) {
        const sz = -innerW / 2 + iz * 0.6;
        const bd = Math.min(epsBlockWid, innerW / 2 - sz);
        if (bd <= 0.03) continue;
        const eps = createBoxMesh(bw, 0.134, bd, materials.epsFoam, geometries, true, true);
        eps.position.set(sx + bw / 2, 0.062 + 0.067, sz + bd / 2);
        gulvTettingGroup.add(eps);
      }
    }

    const radonMembrane = createBoxMesh(
      innerL + 0.02,
      0.003,
      innerW + 0.02,
      materials.vaporBarrier,
      geometries,
      false,
      false,
    );
    radonMembrane.position.set(0, 0.199, 0);
    gulvTettingGroup.add(radonMembrane);

    // 2c. Gulvdekke: Støpt 100 mm betongplate
    const concreteSlab = createBoxMesh(innerL + 0.01, 0.098, innerW + 0.01, materials.concrete, geometries);
    concreteSlab.position.set(0, 0.202 + 0.049, 0);
    gulvDekkeGroup.add(concreteSlab);
  } else {
    // 2a. Bjelkelag & dragere / svill + kantbjelker + kortlinger
    if (effectiveFoundationType === 'pilars') {
      for (const zMm of geometry.bearerZPositionsMm) {
        const b1 = createBoxMesh(lengthM, bearerH, 0.048, materials.impregnatedWood, geometries);
        b1.position.set(0, bearerBottomM + bearerH / 2, zMm * MM - 0.024);
        const b2 = createBoxMesh(lengthM, bearerH, 0.048, materials.impregnatedWood, geometries);
        b2.position.set(0, bearerBottomM + bearerH / 2, zMm * MM + 0.024);
        gulvBjelkelagGroup.add(b1, b2);
      }
    } else {
      // Ringmur svill 48x148
      const svillH = 0.048;
      const svillW = 0.148;
      const sF = createBoxMesh(lengthM, svillH, svillW, materials.impregnatedWood, geometries);
      sF.position.set(0, bearerBottomM + svillH / 2, widthM / 2 - svillW / 2);
      const sB = createBoxMesh(lengthM, svillH, svillW, materials.impregnatedWood, geometries);
      sB.position.set(0, bearerBottomM + svillH / 2, -widthM / 2 + svillW / 2);
      const sL = createBoxMesh(svillW, svillH, widthM - svillW * 2, materials.impregnatedWood, geometries);
      sL.position.set(-lengthM / 2 + svillW / 2, bearerBottomM + svillH / 2, 0);
      const sR = createBoxMesh(svillW, svillH, widthM - svillW * 2, materials.impregnatedWood, geometries);
      sR.position.set(lengthM / 2 - svillW / 2, bearerBottomM + svillH / 2, 0);
      gulvBjelkelagGroup.add(sF, sB, sL, sR);
    }

    // Kantbjelker (rim joists along length)
    const rimF = createBoxMesh(lengthM, joistH, 0.048, materials.spruceWood, geometries);
    rimF.position.set(0, joistBottomM + joistH / 2, widthM / 2 - 0.024);
    const rimB = createBoxMesh(lengthM, joistH, 0.048, materials.spruceWood, geometries);
    rimB.position.set(0, joistBottomM + joistH / 2, -widthM / 2 + 0.024);
    gulvBjelkelagGroup.add(rimF, rimB);

    // Gulvbjelker CC 600 / CC 400
    const innerJoistLen = Math.max(0.2, widthM - 0.096);
    const sortedJoistXs = [...geometry.joistXPositionsMm].map((x) => x * MM).sort((a, b) => a - b);
    for (const jx of sortedJoistXs) {
      const joist = createBoxMesh(0.048, joistH, innerJoistLen, materials.spruceWood, geometries);
      joist.position.set(jx, joistBottomM + joistH / 2, 0);
      gulvBjelkelagGroup.add(joist);
    }

    // Kortlinger (staggered mid-span blocking for spans >= 3.2 m)
    if (widthM >= 3.2) {
      for (let i = 0; i < sortedJoistXs.length - 1; i++) {
        const xLeft = sortedJoistXs[i] + 0.024;
        const xRight = sortedJoistXs[i + 1] - 0.024;
        const bayW = xRight - xLeft;
        if (bayW <= 0.04) continue;
        const kortling = createBoxMesh(bayW, joistH, 0.048, materials.spruceWood, geometries);
        kortling.position.set((xLeft + xRight) / 2, joistBottomM + joistH / 2, i % 2 === 0 ? -0.04 : 0.04);
        gulvBjelkelagGroup.add(kortling);
      }
    }

    // 2b. Gulvtetting: Stubbeloft + isolasjon + dampsperre (for isolerte trebjelkelag)
    if (config.floorType === 'insulated') {
      const innerZLen = Math.max(0.2, widthM - 0.104);

      if (floorSubfloorType === 'vindsperreduk') {
        // Diffusjonsåpen vindsperreduk under bjelkelag + 23x48 tverrgående lekter
        const duk = createBoxMesh(
          lengthM - 0.02,
          0.004,
          widthM - 0.02,
          materials.vindsperre,
          geometries,
          false,
          true,
        );
        duk.position.set(0, joistBottomM - 0.003, 0);
        gulvTettingGroup.add(duk);

        const battenCount = Math.max(2, Math.floor(widthM / 0.4) + 1);
        for (let b = 0; b < battenCount; b++) {
          const bz = -widthM / 2 + 0.04 + (b / Math.max(1, battenCount - 1)) * (widthM - 0.08);
          const lekt = createBoxMesh(lengthM - 0.02, 0.023, 0.048, materials.impregnatedWood, geometries);
          lekt.position.set(0, joistBottomM - 0.005 - 0.0115, bz);
          gulvTettingGroup.add(lekt);
        }
      } else {
        // Bærelekter (23x48) + asfaltplate eller impregnerte stubbeloftsbord mellom bjelkene
        for (let i = 0; i < sortedJoistXs.length - 1; i++) {
          const xLeft = sortedJoistXs[i] + 0.024;
          const xRight = sortedJoistXs[i + 1] - 0.024;
          const bayW = xRight - xLeft;
          if (bayW <= 0.05) continue;

          // Support cleats along bottom inner sides of adjacent joists
          const cleatL = createBoxMesh(0.023, 0.024, innerZLen, materials.impregnatedWood, geometries);
          cleatL.position.set(xLeft + 0.0115, joistBottomM + 0.012, 0);
          const cleatR = createBoxMesh(0.023, 0.024, innerZLen, materials.impregnatedWood, geometries);
          cleatR.position.set(xRight - 0.0115, joistBottomM + 0.012, 0);
          gulvTettingGroup.add(cleatL, cleatR);

          if (floorSubfloorType === 'asfaltplate') {
            const plate = createBoxMesh(
              bayW - 0.004,
              0.012,
              innerZLen,
              materials.asfaltPlate,
              geometries,
              true,
              true,
            );
            plate.position.set((xLeft + xRight) / 2, joistBottomM + 0.024 + 0.006, 0);
            gulvTettingGroup.add(plate);
          } else {
            // Impregnerte 19x98 stubbeloftsbord + vindsperreduk
            const boardPitch = 0.102;
            const nBoards = Math.max(1, Math.floor(innerZLen / boardPitch));
            for (let b = 0; b < nBoards; b++) {
              const bz = -innerZLen / 2 + 0.05 + b * boardPitch;
              if (bz > innerZLen / 2 - 0.04) break;
              const board = createBoxMesh(
                bayW - 0.004,
                0.019,
                0.096,
                materials.impregnatedWood,
                geometries,
                true,
                true,
              );
              board.position.set((xLeft + xRight) / 2, joistBottomM + 0.024 + 0.0095, bz);
              gulvTettingGroup.add(board);
            }
            const bayDuk = createBoxMesh(
              bayW - 0.006,
              0.003,
              innerZLen,
              materials.vindsperre,
              geometries,
              false,
              true,
            );
            bayDuk.position.set((xLeft + xRight) / 2, joistBottomM + 0.045, 0);
            gulvTettingGroup.add(bayDuk);
          }
        }
      }

      // Mineral wool batts fitted cleanly between each adjacent pair of joists (no overlap!)
      const subfloorClearance =
        floorSubfloorType === 'vindsperreduk'
          ? 0.002
          : floorSubfloorType === 'asfaltplate'
            ? 0.036
            : 0.047;
      const woolH = Math.max(0.04, joistH - subfloorClearance - 0.006);
      const woolCenterY = joistBottomM + subfloorClearance + woolH / 2;

      for (let i = 0; i < sortedJoistXs.length - 1; i++) {
        const xLeft = sortedJoistXs[i] + 0.024;
        const xRight = sortedJoistXs[i + 1] - 0.024;
        const bayW = xRight - xLeft - 0.006;
        if (bayW <= 0.04) continue;
        const bayCenterX = (xLeft + xRight) / 2;

        if (widthM >= 3.2) {
          // Split batt on each side of the staggered kortling
          const kz = i % 2 === 0 ? -0.04 : 0.04;
          const halfZ1 = kz - 0.026 - -innerZLen / 2;
          const halfZ2 = innerZLen / 2 - (kz + 0.026);
          if (halfZ1 > 0.05) {
            const w1 = createBoxMesh(bayW, woolH, halfZ1, materials.insulation, geometries, false, true);
            w1.position.set(bayCenterX, woolCenterY, -innerZLen / 2 + halfZ1 / 2);
            gulvTettingGroup.add(w1);
          }
          if (halfZ2 > 0.05) {
            const w2 = createBoxMesh(bayW, woolH, halfZ2, materials.insulation, geometries, false, true);
            w2.position.set(bayCenterX, woolCenterY, innerZLen / 2 - halfZ2 / 2);
            gulvTettingGroup.add(w2);
          }
        } else {
          const wool = createBoxMesh(bayW, woolH, innerZLen, materials.insulation, geometries, false, true);
          wool.position.set(bayCenterX, woolCenterY, 0);
          gulvTettingGroup.add(wool);
        }
      }

      // 0.20 mm PE dampsperre på varm side over bjelkelag
      const dampsperre = createBoxMesh(
        lengthM - 0.02,
        0.003,
        widthM - 0.02,
        materials.vaporBarrier,
        geometries,
        false,
        false,
      );
      dampsperre.position.set(0, joistTopM + 0.002, 0);
      gulvTettingGroup.add(dampsperre);
    }

    // 2c. Gulvdekke (Gulvspon, furu gulvbord eller impregnerte terrassebord)
    if (effectiveDeckMaterial === 'gulvspon') {
      const sheetW = 0.6;
      const cols = Math.ceil(lengthM / sheetW);
      for (let i = 0; i < cols; i++) {
        const sx = -lengthM / 2 + i * sheetW;
        const w = Math.min(sheetW - 0.003, lengthM / 2 - sx);
        if (w <= 0.01) continue;
        const plate = createBoxMesh(w, deckT, widthM, materials.osbChipboard, geometries);
        plate.position.set(sx + w / 2, floorTopY - deckT / 2, 0);
        gulvDekkeGroup.add(plate);
      }
    } else if (effectiveDeckMaterial === 'tregulv') {
      const boardPitch = 0.114;
      const count = Math.floor(widthM / boardPitch);
      for (let i = 0; i < count; i++) {
        const bz = -widthM / 2 + 0.057 + i * boardPitch;
        if (bz > widthM / 2 - 0.04) break;
        const board = createBoxMesh(lengthM, deckT, 0.111, materials.spruceWood, geometries);
        board.position.set(0, floorTopY - deckT / 2, bz);
        gulvDekkeGroup.add(board);
      }
    } else {
      // 28x120 impregnerte terrassebord med luftespalte
      const boardPitch = 0.125;
      const count = Math.floor(widthM / boardPitch);
      for (let i = 0; i < count; i++) {
        const bz = -widthM / 2 + 0.06 + i * boardPitch;
        if (bz > widthM / 2 - 0.05) break;
        const board = createBoxMesh(lengthM, deckT, 0.118, materials.impregnatedWood, geometries);
        board.position.set(0, floorTopY - deckT / 2, bz);
        gulvDekkeGroup.add(board);
      }
    }
  }

  registerPart(gulvBjelkelagGroup, 'gulvBjelkelag', new THREE.Vector3(0, 0.26, 0));
  registerPart(gulvTettingGroup, 'gulvTetting', new THREE.Vector3(0, 0.56, 0));
  registerPart(gulvDekkeGroup, 'gulvDekke', new THREE.Vector3(0, 0.94, 0));

  // =========================================================================
  // 3. VEGGER (Reisverk, Vindsperre, Lekting & Kledning, Dør/Vindusdetaljer)
  // =========================================================================
  const sides: Array<{
    side: WallSide;
    outward: THREE.Vector3;
    isGable: boolean;
  }> = [
    { side: 'south', outward: new THREE.Vector3(0, 0, 1), isGable: false },
    { side: 'north', outward: new THREE.Vector3(0, 0, -1), isGable: false },
    { side: 'east', outward: new THREE.Vector3(1, 0, 0), isGable: true },
    { side: 'west', outward: new THREE.Vector3(-1, 0, 0), isGable: true },
  ];

  for (const { side, outward, isGable } of sides) {
    const layout: WallFrameLayout = geometry.wallLayouts[side];
    const wallLenM = layout.wallLengthMm * MM;
    const innerOffsetFromCenterM = (isGable ? lengthM / 2 : widthM / 2) - studDepthM;

    // 3a. Reisverk (Studs, bunnsvill, toppsvill, overligger, losholt, gable studs)
    const frameGroup = new THREE.Group();
    positionWallGroup(frameGroup, side, lengthM, widthM, floorTopY, innerOffsetFromCenterM);

    // Note: East & West walls sit inside South & North walls by studDepthM at corners in plan,
    // or span full widthM - 2*studDepthM. In wallLayouts, east/west wallLengthMm is full widthM;
    // let's clip horizontal plates slightly if gable so corners don't overlap!
    const trimEnd = isGable ? studDepthM : 0;

    for (const h of layout.horizontalMembers) {
      let xStart = h.xStartMm * MM;
      let len = h.lengthMm * MM;
      if (trimEnd > 0 && (h.role === 'bunnsvill' || h.role === 'toppsvill')) {
        xStart += trimEnd;
        len = Math.max(0.1, len - trimEnd * 2);
      }
      const mesh = createBoxMesh(len, h.heightMm * MM, studDepthM, materials.spruceWood, geometries);
      mesh.position.set(xStart + len / 2, h.yStartMm * MM + (h.heightMm * MM) / 2, studDepthM / 2);
      frameGroup.add(mesh);
    }

    for (const v of layout.verticalMembers) {
      const vx = v.xMm * MM;
      if (trimEnd > 0 && (vx < trimEnd || vx > wallLenM - trimEnd)) continue;
      const vh = v.heightMm * MM;
      const vw = v.widthMm * MM;
      const mesh = createBoxMesh(vw, vh, studDepthM, materials.spruceWood, geometries);
      mesh.position.set(vx, v.yStartMm * MM + vh / 2, studDepthM / 2);
      frameGroup.add(mesh);
    }

    // Extra height for Pulttak south wall or Gable triangular studs
    if (isGable && ridgeExtraM > 0.02) {
      const gStudBaseY = isTakstoler ? wallH + trussChordH : wallH;
      const ridgeSeatLocalY =
        isRidgeThroughGable
          ? Math.min(wallH + ridgeExtraM - 0.08, wallH + ridgeExtraM + vRafter - 0.048 * tanA - 0.223)
          : wallH + ridgeExtraM + vRafter - 0.024 * tanA - 0.198;
      const ridgeHalfWLocal = isRidgeThroughGable ? 0.048 : 0.024;
      const gableTopYAt = (xPos: number) => {
        const tClamped = Math.max(0, Math.min(1, xPos / wallLenM));
        if (config.roofType === 'saltak') {
          const slopeY = wallH + ridgeExtraM * (1 - Math.abs(tClamped - 0.5) * 2);
          if (!isTakstoler && Math.abs(xPos - wallLenM / 2) <= ridgeHalfWLocal + 0.002) {
            return Math.min(slopeY, ridgeSeatLocalY);
          }
          return slopeY;
        }
        // East: left (t=0) is South (high), right (t=1) is North (low)
        // West: left (t=0) is North (low), right (t=1) is South (high)
        return side === 'east' ? wallH + ridgeExtraM * (1 - tClamped) : wallH + ridgeExtraM * tClamped;
      };
      const numGableStuds = Math.max(2, Math.floor((wallLenM - 0.4) / 0.6));
      for (let i = 1; i < numGableStuds; i++) {
        const gx = (i / numGableStuds) * wallLenM;
        const xL = gx - 0.024;
        const xR = gx + 0.024;
        const yL = gableTopYAt(xL);
        const yR = gableTopYAt(xR);
        const peakPt =
          config.roofType === 'saltak' &&
          isTakstoler &&
          xL < wallLenM / 2 &&
          xR > wallLenM / 2
            ? { x: wallLenM / 2, y: wallH + ridgeExtraM }
            : null;
        const gStud = createVerticalBoardMesh(
          xL,
          xR,
          gStudBaseY,
          yL,
          yR,
          studDepthM,
          studDepthM / 2,
          materials.spruceWood,
          geometries,
          peakPt,
        );
        if (gStud) frameGroup.add(gStud);
      }
    } else if (!isGable && config.roofType === 'pulttak' && side === 'south' && ridgeExtraM > 0.02) {
      // High wall studs extension for pulttak south wall
      const pultExtension = createBoxMesh(wallLenM, 0.048, studDepthM, materials.spruceWood, geometries);
      pultExtension.position.set(wallLenM / 2, wallH + ridgeExtraM - 0.024, studDepthM / 2);
      frameGroup.add(pultExtension);
      for (const v of layout.verticalMembers) {
        if (v.role === 'stud' || v.role === 'king' || v.role === 'corner') {
          const ext = createBoxMesh(0.048, ridgeExtraM - 0.048, studDepthM, materials.spruceWood, geometries);
          ext.position.set(v.xMm * MM, wallH + (ridgeExtraM - 0.048) / 2, studDepthM / 2);
          frameGroup.add(ext);
        }
      }
    }

    registerPart(
      frameGroup,
      'reisverk',
      new THREE.Vector3(outward.x * 0.15, 1.25, outward.z * 0.15),
    );

    // 3b. Vindsperre på yttervegg (12 mm)
    // Gable vindsperre always covers the outer rafter up to undertak; gable cladding stops at soffit when eaves are enclosed
    const vpExtraM = isGable ? Math.max(0, vRafter - 0.004) : 0;
    const skinExtraM = isGable && !isEnclosedEaves ? Math.max(0, vRafter - 0.004) : 0;

    const vindsperreGroup = new THREE.Group();
    const outerFrameOffsetM = isGable ? lengthM / 2 : widthM / 2;
    positionWallGroup(vindsperreGroup, side, lengthM, widthM, floorTopY, outerFrameOffsetM);
    const vpMesh = createWallSheetWithHoles(
      wallLenM,
      wallH + vpExtraM,
      0.012,
      layout.openings,
      ridgeExtraM,
      config.roofType,
      isGable,
      side,
      materials.vindsperre,
      geometries,
    );
    vindsperreGroup.add(vpMesh);
    registerPart(
      vindsperreGroup,
      'vindsperre',
      new THREE.Vector3(outward.x * 0.48, 1.25, outward.z * 0.48),
    );

    // 3c. Lekting og ytterkledning (skilt i hvert sitt lag)
    const wallLektingGroup = new THREE.Group();
    positionWallGroup(wallLektingGroup, side, lengthM, widthM, floorTopY, outerFrameOffsetM + 0.012);

    const kledningGroup = new THREE.Group();
    positionWallGroup(kledningGroup, side, lengthM, widthM, floorTopY, outerFrameOffsetM + 0.012);

    const battenThick = 0.023;
    const battenWidth = 0.048;
    const boardW = (config.claddingWidthMm || 148) * MM;
    const profile =
      config.claddingProfile ||
      (config.claddingType === 'horizontal' ? 'dobbelfals_liggende' : 'tommermann');
    const claddingMat =
      config.claddingType === 'vertical'
        ? materials.claddingVertical
        : materials.claddingHorizontal;

    const baseTopYAt = (xPos: number): number => {
      if (isGable && ridgeExtraM > 0.01) {
        const t = Math.max(0, Math.min(1, xPos / wallLenM));
        if (config.roofType === 'saltak') {
          return wallH + ridgeExtraM * (1 - Math.abs(t - 0.5) * 2);
        }
        return wallH + (side === 'east' ? ridgeExtraM * (1 - t) : ridgeExtraM * t);
      }
      if (!isGable && config.roofType === 'pulttak' && side === 'south') {
        return wallH + ridgeExtraM;
      }
      return wallH;
    };

    const topYAt = (xPos: number): number => baseTopYAt(xPos) + skinExtraM;

    const getBoardPeak = (x0: number, x1: number, segTop: number) => {
      if (
        isGable &&
        config.roofType === 'saltak' &&
        ridgeExtraM > 0.01 &&
        x0 < wallLenM / 2 &&
        x1 > wallLenM / 2
      ) {
        const peakY = Math.min(segTop, wallH + skinExtraM + ridgeExtraM);
        if (peakY > Math.max(topYAt(x0), topYAt(x1)) + 0.002) {
          return { x: wallLenM / 2, y: peakY };
        }
      }
      return null;
    };

    // Musebånd (galvanisert musesperre langs bunnsvill under utlekting/kledning, avbrutt ved dører)
    const doorHolesForMouseBand: Array<[number, number]> = layout.openings
      .filter((o) => o.sillHeightMm <= 10)
      .map((o) => [
        Math.max(0, o.offsetMm * MM - 0.006),
        Math.min(wallLenM, (o.offsetMm + o.widthMm) * MM + 0.006),
      ]);
    for (const [mx0, mx1] of subtractIntervals(0.004, wallLenM - 0.004, doorHolesForMouseBand)) {
      const mLen = mx1 - mx0;
      const mCx = (mx0 + mx1) / 2;
      const mbBack = createBoxMesh(mLen, 0.042, 0.002, materials.steel, geometries);
      mbBack.position.set(mCx, 0.021, 0.001);
      const mbShelf = createBoxMesh(mLen, 0.003, 0.038, materials.steel, geometries);
      mbShelf.position.set(mCx, 0.002, 0.019);
      const mbLip = createBoxMesh(mLen, 0.013, 0.002, materials.steel, geometries);
      mbLip.position.set(mCx, 0.007, 0.037);
      wallLektingGroup.add(mbBack, mbShelf, mbLip);
    }

    const hasSlopedGableBatten = isGable && ridgeExtraM > 0.02;
    const gBattenClear = 0.004;
    const gBattenDropV = hasSlopedGableBatten ? 0.048 / cosA : 0;

    if (hasSlopedGableBatten) {
      const addExtrudedGableBatten = (pts: Array<[number, number]>) => {
        const shape = new THREE.Shape();
        shape.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
        shape.closePath();
        const geo = new THREE.ExtrudeGeometry(shape, { depth: battenThick, bevelEnabled: false });
        geometries.push(geo);
        const mesh = new THREE.Mesh(geo, materials.spruceWood);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        wallLektingGroup.add(mesh);
      };

      const xG0 = 0.03;
      const xG1 = wallLenM - 0.03;
      if (config.roofType === 'saltak') {
        const xMid = wallLenM / 2;
        addExtrudedGableBatten([
          [xG0, topYAt(xG0) - gBattenClear - gBattenDropV],
          [xMid, topYAt(xMid) - gBattenClear - gBattenDropV],
          [xMid, topYAt(xMid) - gBattenClear],
          [xG0, topYAt(xG0) - gBattenClear],
        ]);
        addExtrudedGableBatten([
          [xMid, topYAt(xMid) - gBattenClear - gBattenDropV],
          [xG1, topYAt(xG1) - gBattenClear - gBattenDropV],
          [xG1, topYAt(xG1) - gBattenClear],
          [xMid, topYAt(xMid) - gBattenClear],
        ]);
      } else {
        addExtrudedGableBatten([
          [xG0, topYAt(xG0) - gBattenClear - gBattenDropV],
          [xG1, topYAt(xG1) - gBattenClear - gBattenDropV],
          [xG1, topYAt(xG1) - gBattenClear],
          [xG0, topYAt(xG0) - gBattenClear],
        ]);
      }
    }

    const addOpeningTopBottomBattens = (op: Opening) => {
      const ox = op.offsetMm * MM;
      const oy = op.sillHeightMm * MM;
      const ow = op.widthMm * MM;
      const oh = op.heightMm * MM;
      if (ow < 0.08) return;
      const headTopAllowed =
        Math.min(topYAt(ox + 0.02), topYAt(ox + ow - 0.02)) - gBattenClear - gBattenDropV - 0.006;
      if (oy + oh + 0.056 <= headTopAllowed) {
        const headBatten = createBoxMesh(ow, 0.048, battenThick, materials.spruceWood, geometries);
        headBatten.position.set(ox + ow / 2, oy + oh + 0.030, battenThick / 2);
        wallLektingGroup.add(headBatten);
      }
      if (op.type === 'window' && oy >= 0.065) {
        const sillBatten = createBoxMesh(ow, 0.048, battenThick, materials.spruceWood, geometries);
        sillBatten.position.set(ox + ow / 2, oy - 0.030, battenThick / 2);
        wallLektingGroup.add(sillBatten);
      }
    };

    if (config.claddingType === 'horizontal') {
      // Flanking vertical battens around openings + CC 600 wall battens
      const flankingXs: number[] = [];
      for (const o of layout.openings) {
        const leftBx = o.offsetMm * MM - 0.026;
        const rightBx = (o.offsetMm + o.widthMm) * MM + 0.026;
        if (leftBx >= 0.028 && leftBx <= wallLenM - 0.028) flankingXs.push(leftBx);
        if (rightBx >= 0.028 && rightBx <= wallLenM - 0.028) flankingXs.push(rightBx);
      }
      const battenXs = [...flankingXs];
      const candidates = [0.036];
      for (let bx = 0.6; bx < wallLenM - 0.09; bx += 0.6) candidates.push(bx);
      candidates.push(wallLenM - 0.036);
      for (const cx of candidates) {
        if (battenXs.every((x) => Math.abs(x - cx) > 0.055)) {
          battenXs.push(cx);
        }
      }

      for (const bx of battenXs) {
        const bTop = Math.max(
          0.05,
          Math.min(topYAt(bx - 0.024), topYAt(bx + 0.024)) - gBattenClear - gBattenDropV - 0.004,
        );
        const overlapping = layout.openings.filter(
          (o) => bx > o.offsetMm * MM - 0.012 && bx < (o.offsetMm + o.widthMm) * MM + 0.012,
        );
        const yHoles: Array<[number, number]> = overlapping.map((o) => [
          o.sillHeightMm * MM,
          (o.sillHeightMm + o.heightMm) * MM,
        ]);
        const segs = subtractIntervals(0.005, bTop, yHoles);
        for (const [y0, y1] of segs) {
          const bMesh = createBoxMesh(battenWidth, y1 - y0, battenThick, materials.spruceWood, geometries);
          bMesh.position.set(bx, (y0 + y1) / 2, battenThick / 2);
          wallLektingGroup.add(bMesh);
        }
      }
      for (const op of layout.openings) {
        addOpeningTopBottomBattens(op);
      }

      const isVestland = profile === 'vestlandspanel';
      const isFunkis = profile === 'funkis_liggende';
      const boardPitch = isVestland
        ? Math.max(0.06, boardW - 0.024)
        : isFunkis
          ? boardW + 0.01
          : Math.max(0.06, boardW - 0.015);
      const faceH = isVestland
        ? boardW
        : isFunkis
          ? boardW
          : Math.max(0.04, boardPitch - 0.011);

      const wallTopBaseH = wallH + skinExtraM;
      const maxWallH =
        wallTopBaseH + (isGable || (config.roofType === 'pulttak' && side === 'south') ? ridgeExtraM : 0);
      const rows = Math.ceil(maxWallH / boardPitch);

      for (let r = 0; r < rows; r++) {
        const y0 = r * boardPitch;
        const y1 = Math.min(maxWallH, y0 + faceH);
        const actualH = y1 - y0;
        if (actualH < 0.018) continue;

        let xMin = 0;
        let xMax = wallLenM;

        if (isGable && y1 > wallTopBaseH && ridgeExtraM > 0.01) {
          const frac = Math.min(1, Math.max(0, (y0 + actualH * 0.65 - wallTopBaseH) / ridgeExtraM));
          if (config.roofType === 'saltak') {
            const inset = (wallLenM / 2) * frac;
            xMin = inset;
            xMax = wallLenM - inset;
          } else if (side === 'east') {
            xMax = wallLenM * (1 - frac);
          } else {
            xMin = wallLenM * frac;
          }
        }
        if (xMax - xMin < 0.04) continue;

        const rowHoles: Array<[number, number]> = layout.openings
          .filter((o) => y1 > o.sillHeightMm * MM && y0 < (o.sillHeightMm + o.heightMm) * MM)
          .map((o) => [o.offsetMm * MM, (o.offsetMm + o.widthMm) * MM]);

        const segs = subtractIntervals(xMin, xMax, rowHoles);
        for (const [sx0, sx1] of segs) {
          const segW = sx1 - sx0;
          const board = createBoxMesh(segW, actualH, 0.019, claddingMat, geometries);
          if (isVestland) {
            board.position.set((sx0 + sx1) / 2, y0 + actualH / 2, battenThick + 0.014);
            board.rotation.x = 0.085;
          } else {
            board.position.set((sx0 + sx1) / 2, y0 + actualH / 2, battenThick + 0.012);
            if (!isFunkis && r < rows - 1 && y1 < maxWallH - 0.015) {
              const grooveH = boardPitch - faceH + 0.004;
              const backLip = createBoxMesh(segW, grooveH, 0.008, materials.claddingGroove, geometries);
              backLip.position.set((sx0 + sx1) / 2, y1 + grooveH / 2 - 0.002, battenThick + 0.004);
              kledningGroup.add(backLip);
            }
          }
          kledningGroup.add(board);
        }
      }
    } else {
      // Stående kledning: horizontal spikerslag (CC 600), inset safely from wall ends and gable slopes
      const wallTopBaseH = wallH + skinExtraM;
      const maxH =
        wallTopBaseH + (isGable || (config.roofType === 'pulttak' && side === 'south') ? ridgeExtraM : 0);
      const lathYs: number[] = [];
      for (let ly = 0.14; ly < maxH - gBattenDropV - 0.03; ly += 0.6) lathYs.push(ly);
      if (!isGable && maxH > 0.4) {
        const lastLy = lathYs.length > 0 ? lathYs[lathYs.length - 1] : 0;
        if (maxH - lastLy > 0.2) {
          lathYs.push(maxH - 0.045);
        }
      }

      const gableThresholdY = wallTopBaseH - gBattenClear - gBattenDropV;
      for (const ly of lathYs) {
        let xMin = 0.03;
        let xMax = wallLenM - 0.03;
        if (hasSlopedGableBatten && ly + 0.026 >= gableThresholdY) {
          const frac = Math.min(1, (ly + 0.026 - gableThresholdY) / ridgeExtraM);
          if (config.roofType === 'saltak') {
            const inset = (wallLenM / 2) * frac + 0.005;
            xMin = Math.max(xMin, inset);
            xMax = Math.min(xMax, wallLenM - inset);
          } else if (side === 'east') {
            xMax = Math.min(xMax, wallLenM * (1 - frac) - 0.005);
          } else {
            xMin = Math.max(xMin, wallLenM * frac + 0.005);
          }
        }
        if (xMax - xMin < 0.08) continue;

        const rowHoles: Array<[number, number]> = layout.openings
          .filter((o) => ly + 0.024 > o.sillHeightMm * MM - 0.056 && ly - 0.024 < (o.sillHeightMm + o.heightMm) * MM + 0.056)
          .map((o) => [o.offsetMm * MM - 0.052, (o.offsetMm + o.widthMm) * MM + 0.052]);
        const segs = subtractIntervals(xMin, xMax, rowHoles);
        for (const [sx0, sx1] of segs) {
          const lath = createBoxMesh(sx1 - sx0, 0.048, battenThick, materials.spruceWood, geometries);
          lath.position.set((sx0 + sx1) / 2, ly, battenThick / 2);
          wallLektingGroup.add(lath);
        }
      }

      // Vertikal utlekting + topp-/bunnlekt rundt alle vinduer og dører
      for (const op of layout.openings) {
        const ox = op.offsetMm * MM;
        const oy = op.sillHeightMm * MM;
        const ow = op.widthMm * MM;
        const oh = op.heightMm * MM;
        const y0 = op.type === 'door' ? 0.005 : Math.max(0.005, oy - 0.056);
        for (const sideBx of [ox - 0.026, ox + ow + 0.026]) {
          if (sideBx < 0.028 || sideBx > wallLenM - 0.028) continue;
          const bTop = Math.max(
            0.05,
            Math.min(topYAt(sideBx - 0.024), topYAt(sideBx + 0.024)) - gBattenClear - gBattenDropV - 0.004,
          );
          const y1 = Math.min(bTop, oy + oh + 0.056);
          if (y1 - y0 > 0.06) {
            const vBatten = createBoxMesh(battenWidth, y1 - y0, battenThick, materials.spruceWood, geometries);
            vBatten.position.set(sideBx, (y0 + y1) / 2, battenThick / 2);
            wallLektingGroup.add(vBatten);
          }
        }
        addOpeningTopBottomBattens(op);
      }

      const addVerticalColumn = (
        xLeft: number,
        xRight: number,
        depth: number,
        zCenter: number,
        mat: THREE.Material,
      ) => {
        const clampedR = Math.min(wallLenM, xRight);
        const clampedL = Math.max(0, xLeft);
        if (clampedR - clampedL < 0.014) return;
        const cx = (clampedL + clampedR) / 2;
        const maxTop = Math.max(topYAt(clampedL), topYAt(clampedR), topYAt(cx));
        const yHoles: Array<[number, number]> = layout.openings
          .filter((o) => cx > o.offsetMm * MM - 0.015 && cx < (o.offsetMm + o.widthMm) * MM + 0.015)
          .map((o) => [o.sillHeightMm * MM, (o.sillHeightMm + o.heightMm) * MM]);

        for (const [y0, y1] of subtractIntervals(0, maxTop, yHoles)) {
          const ytL = Math.min(y1, topYAt(clampedL));
          const ytR = Math.min(y1, topYAt(clampedR));
          const peak = getBoardPeak(clampedL, clampedR, y1);
          const mesh = createVerticalBoardMesh(
            clampedL,
            clampedR,
            y0,
            ytL,
            ytR,
            depth,
            zCenter,
            mat,
            geometries,
            peak,
          );
          if (mesh) kledningGroup.add(mesh);
        }
      };

      if (profile === 'tommermann') {
        const gap = 0.038;
        const pitch = boardW + gap;
        const overW = Math.max(0.073, Math.round(boardW * 0.72 * 1000) / 1000);
        const cols = Math.ceil(wallLenM / pitch);
        for (let c = 0; c < cols; c++) {
          const leftX = c * pitch;
          if (leftX >= wallLenM - 0.008) break;
          addVerticalColumn(leftX, leftX + boardW, 0.019, battenThick + 0.0095, claddingMat);

          // Overligger centered over the 38 mm gap between underliggere
          const oxCenter = leftX + boardW + gap / 2;
          if (oxCenter - overW / 2 < wallLenM - 0.01) {
            addVerticalColumn(
              oxCenter - overW / 2,
              oxCenter + overW / 2,
              0.022,
              battenThick + 0.030,
              claddingMat,
            );
          }
        }
      } else if (profile === 'lavepanel') {
        const jointGap = 0.012;
        const pitch = boardW + jointGap;
        const cols = Math.ceil(wallLenM / pitch);
        for (let c = 0; c < cols; c++) {
          const leftX = c * pitch;
          if (leftX >= wallLenM - 0.008) break;
          addVerticalColumn(leftX, leftX + boardW, 0.019, battenThick + 0.0095, claddingMat);

          // 23x48 dekklekt over the board joint
          const lxCenter = leftX + boardW + jointGap / 2;
          if (lxCenter - 0.022 < wallLenM - 0.01) {
            addVerticalColumn(
              lxCenter - 0.022,
              lxCenter + 0.022,
              0.023,
              battenThick + 0.0305,
              claddingMat,
            );
          }
        }
      } else if (profile === 'spile_staende') {
        const gap = 0.016;
        const pitch = boardW + gap;
        const cols = Math.ceil(wallLenM / pitch);
        for (let c = 0; c < cols; c++) {
          const leftX = c * pitch;
          if (leftX >= wallLenM - 0.008) break;
          addVerticalColumn(leftX, leftX + boardW, 0.021, battenThick + 0.011, claddingMat);
        }
      } else {
        // dobbelfals_staende: crisp vertical boards with 10 mm recessed shadow groove
        const pitch = Math.max(0.06, boardW - 0.014);
        const grooveW = 0.01;
        const faceW = Math.max(0.04, pitch - grooveW);
        const cols = Math.ceil(wallLenM / pitch);
        for (let c = 0; c < cols; c++) {
          const leftX = c * pitch;
          if (leftX >= wallLenM - 0.008) break;
          addVerticalColumn(leftX, leftX + faceW, 0.019, battenThick + 0.012, claddingMat);

          const grooveCenter = leftX + faceW + grooveW / 2;
          if (grooveCenter < wallLenM - 0.008) {
            addVerticalColumn(
              leftX + faceW - 0.002,
              leftX + faceW + grooveW + 0.002,
              0.008,
              battenThick + 0.004,
              materials.claddingGroove,
            );
          }
        }
      }
    }

    // Corner trim boards (hjørnekasser) sealing all 4 outer corners cleanly under the eaves
    const cornerZ = battenThick + 0.052;
    const cornerW = 0.112;
    const cornerD = 0.022;
    const cornerOffset = 0.038;
    const leftCornerH = baseTopYAt(0.005);
    const rightCornerH = baseTopYAt(wallLenM - 0.005);

    const c1 = createBoxMesh(cornerW, leftCornerH, cornerD, materials.trimWhite, geometries);
    c1.position.set(-cornerOffset, leftCornerH / 2, cornerZ);
    const c2 = createBoxMesh(cornerW, rightCornerH, cornerD, materials.trimWhite, geometries);
    c2.position.set(wallLenM + cornerOffset, rightCornerH / 2, cornerZ);
    kledningGroup.add(c1, c2);

    registerPart(
      wallLektingGroup,
      'lekting',
      new THREE.Vector3(outward.x * 0.70, 1.25, outward.z * 0.70),
    );

    registerPart(
      kledningGroup,
      'kledning',
      new THREE.Vector3(outward.x * 0.94, 1.25, outward.z * 0.94),
    );

    // 3d. Detaljer: Windows & Doors (frames, trim, glass, door leaves)
    if (layout.openings.length > 0) {
      const openingGroup = new THREE.Group();
      positionWallGroup(
        openingGroup,
        side,
        lengthM,
        widthM,
        floorTopY,
        outerFrameOffsetM - 0.02,
      );

      const trimStyle = config.trimStyle ?? 'klassisk';
      const sillStyle = config.sillStyle ?? 'tre_beslag';
      const claddingSurfaceOffset =
        profile === 'tommermann' || profile === 'lavepanel' ? 0.065 : 0.045;
      const claddingOuterZ = 0.032 + claddingSurfaceOffset;

      for (const op of layout.openings) {
        const ox = op.offsetMm * MM;
        const oy = op.sillHeightMm * MM;
        const ow = op.widthMm * MM;
        const oh = op.heightMm * MM;
        const frameDepth = studDepthM * 0.55 + 0.06;
        const zCenter = frameDepth / 2;
        const jambT = 0.055;

        // Inner window/door jambs (karm)
        const jL = createBoxMesh(jambT, oh, frameDepth, materials.windowFrame, geometries);
        jL.position.set(ox + jambT / 2, oy + oh / 2, zCenter);
        const jR = createBoxMesh(jambT, oh, frameDepth, materials.windowFrame, geometries);
        jR.position.set(ox + ow - jambT / 2, oy + oh / 2, zCenter);
        const jT = createBoxMesh(ow, jambT, frameDepth, materials.windowFrame, geometries);
        jT.position.set(ox + ow / 2, oy + oh - jambT / 2, zCenter);
        const jB = createBoxMesh(ow, jambT, frameDepth, materials.windowFrame, geometries);
        jB.position.set(ox + ow / 2, oy + jambT / 2, zCenter);
        openingGroup.add(jL, jR, jT, jB);

        // Utvendig smyg / utforing fra karm ut til kledning/omramming
        const smygStartZ = Math.min(frameDepth - 0.015, 0.032);
        const smygEndZ = trimStyle === 'listefri' ? claddingOuterZ + 0.008 : claddingOuterZ + 0.004;
        const smygDepth = Math.max(0.025, smygEndZ - smygStartZ);
        const smygCenterZ = (smygStartZ + smygEndZ) / 2;
        const smygThick = 0.016;
        const smygMat = trimStyle === 'listefri' && sillStyle === 'metall' ? materials.roofMetal : materials.trimWhite;

        const smygL = createBoxMesh(smygThick, oh, smygDepth, smygMat, geometries);
        smygL.position.set(ox + smygThick / 2, oy + oh / 2, smygCenterZ);
        const smygR = createBoxMesh(smygThick, oh, smygDepth, smygMat, geometries);
        smygR.position.set(ox + ow - smygThick / 2, oy + oh / 2, smygCenterZ);
        const smygT = createBoxMesh(ow, smygThick, smygDepth, smygMat, geometries);
        smygT.position.set(ox + ow / 2, oy + oh - smygThick / 2, smygCenterZ);
        openingGroup.add(smygL, smygR, smygT);

        // Omramming / utvendige lister + toppvannbrett
        const sideW = trimStyle === 'enkel' ? 0.073 : trimStyle === 'listefri' ? 0 : 0.095;
        const trimT = trimStyle === 'sveitser' ? 0.024 : 0.022;
        const trimZ = claddingOuterZ + trimT / 2;
        const sideRevealInset = 0.014;
        const outerEdgeOffset = sideW - sideRevealInset;
        const totalSpanW = ow + outerEdgeOffset * 2;

        if (trimStyle === 'enkel') {
          const topH = 0.073;
          const sideStartY = op.type === 'window' ? oy - 0.024 : oy;
          const sideH = oy + oh - sideStartY;
          const lT = createBoxMesh(sideW, sideH, trimT, materials.trimWhite, geometries);
          lT.position.set(ox - sideW / 2 + sideRevealInset, sideStartY + sideH / 2, trimZ);
          const rT = createBoxMesh(sideW, sideH, trimT, materials.trimWhite, geometries);
          rT.position.set(ox + ow + sideW / 2 - sideRevealInset, sideStartY + sideH / 2, trimZ);
          const topT = createBoxMesh(totalSpanW, topH, trimT, materials.trimWhite, geometries);
          topT.position.set(ox + ow / 2, oy + oh + topH / 2, trimZ);
          openingGroup.add(lT, rT, topT);

          // Overbeslag over topplist
          const cap = createBoxMesh(totalSpanW + 0.024, 0.012, trimT + 0.018, materials.roofMetal, geometries);
          cap.position.set(ox + ow / 2, oy + oh + topH + 0.004, trimZ + 0.006);
          cap.rotation.x = 0.22;
          openingGroup.add(cap);
        } else if (trimStyle === 'klassisk') {
          const topH = 0.115;
          const ears = 0.024;
          const sideStartY = op.type === 'window' ? oy - 0.024 : oy;
          const sideH = oy + oh - sideStartY;
          const lT = createBoxMesh(sideW, sideH, trimT, materials.trimWhite, geometries);
          lT.position.set(ox - sideW / 2 + sideRevealInset, sideStartY + sideH / 2, trimZ);
          const rT = createBoxMesh(sideW, sideH, trimT, materials.trimWhite, geometries);
          rT.position.set(ox + ow + sideW / 2 - sideRevealInset, sideStartY + sideH / 2, trimZ);
          const topT = createBoxMesh(totalSpanW + ears * 2, topH, trimT + 0.004, materials.trimWhite, geometries);
          topT.position.set(ox + ow / 2, oy + oh + topH / 2, trimZ + 0.002);
          openingGroup.add(lT, rT, topT);

          // Knekter under ører
          for (const kx of [ox - outerEdgeOffset - ears * 0.45, ox + ow + outerEdgeOffset + ears * 0.45]) {
            const knekt = createBoxMesh(0.028, 0.042, 0.02, materials.trimWhite, geometries);
            knekt.position.set(kx, oy + oh - 0.021, trimZ);
            openingGroup.add(knekt);
          }

          // Skråstilt toppvannbrett + beslag over overstykke
          const topCapW = totalSpanW + ears * 2 + 0.032;
          const topCapD = trimT + 0.036;
          const topWood = createBoxMesh(topCapW, 0.022, topCapD, materials.trimWhite, geometries);
          topWood.position.set(ox + ow / 2, oy + oh + topH + 0.009, trimZ + 0.01);
          topWood.rotation.x = 0.24;
          const topMetal = createBoxMesh(topCapW + 0.004, 0.005, topCapD + 0.006, materials.roofMetal, geometries);
          topMetal.position.set(ox + ow / 2, oy + oh + topH + 0.021, trimZ + 0.013);
          topMetal.rotation.x = 0.24;
          openingGroup.add(topWood, topMetal);
        } else if (trimStyle === 'sveitser') {
          const topH = 0.145;
          const ears = 0.042;
          const sideStartY = op.type === 'window' ? oy - 0.065 : oy;
          const sideH = oy + oh - sideStartY;
          const lT = createBoxMesh(sideW, sideH, trimT, materials.trimWhite, geometries);
          lT.position.set(ox - sideW / 2 + sideRevealInset, sideStartY + sideH / 2, trimZ);
          const rT = createBoxMesh(sideW, sideH, trimT, materials.trimWhite, geometries);
          rT.position.set(ox + ow + sideW / 2 - sideRevealInset, sideStartY + sideH / 2, trimZ);
          // Profilerte midtstriper på sidelister
          const beadL = createBoxMesh(0.022, sideH - 0.02, 0.008, materials.trimWhite, geometries);
          beadL.position.set(ox - sideW / 2 + sideRevealInset, sideStartY + sideH / 2, trimZ + trimT / 2 + 0.004);
          const beadR = createBoxMesh(0.022, sideH - 0.02, 0.008, materials.trimWhite, geometries);
          beadR.position.set(ox + ow + sideW / 2 - sideRevealInset, sideStartY + sideH / 2, trimZ + trimT / 2 + 0.004);

          // Høy toppkrone + horisontal midtlist + hjørneknekter
          const topT = createBoxMesh(totalSpanW + ears * 2, topH, trimT + 0.006, materials.trimWhite, geometries);
          topT.position.set(ox + ow / 2, oy + oh + topH / 2, trimZ + 0.003);
          const crownBand = createBoxMesh(totalSpanW + ears * 2 + 0.018, 0.024, trimT + 0.014, materials.trimWhite, geometries);
          crownBand.position.set(ox + ow / 2, oy + oh + 0.012, trimZ + 0.006);
          openingGroup.add(lT, rT, beadL, beadR, topT, crownBand);

          for (const kx of [ox - outerEdgeOffset - ears * 0.5, ox + ow + outerEdgeOffset + ears * 0.5]) {
            const knekt = createBoxMesh(0.036, 0.068, 0.024, materials.trimWhite, geometries);
            knekt.position.set(kx, oy + oh - 0.034, trimZ + 0.002);
            openingGroup.add(knekt);
          }

          // Skråstilt krone-vannbrett + beslag
          const topCapW = totalSpanW + ears * 2 + 0.036;
          const topCapD = trimT + 0.044;
          const topWood = createBoxMesh(topCapW, 0.024, topCapD, materials.trimWhite, geometries);
          topWood.position.set(ox + ow / 2, oy + oh + topH + 0.01, trimZ + 0.012);
          topWood.rotation.x = 0.25;
          const topMetal = createBoxMesh(topCapW + 0.004, 0.005, topCapD + 0.006, materials.roofMetal, geometries);
          topMetal.position.set(ox + ow / 2, oy + oh + topH + 0.023, trimZ + 0.015);
          topMetal.rotation.x = 0.25;
          openingGroup.add(topWood, topMetal);

          // Understykke under vindusvannbrett
          if (op.type === 'window') {
            const apron = createBoxMesh(totalSpanW + 0.04, 0.048, trimT, materials.trimWhite, geometries);
            apron.position.set(ox + ow / 2, oy - 0.042, trimZ);
            openingGroup.add(apron);
          }
        } else {
          // listefri (funkis): kun smyg + slankt overbeslag
          const overBeslag = createBoxMesh(ow + 0.018, 0.014, 0.028, materials.roofMetal, geometries);
          overBeslag.position.set(ox + ow / 2, oy + oh + 0.005, claddingOuterZ + 0.008);
          overBeslag.rotation.x = 0.24;
          openingGroup.add(overBeslag);
        }

        if (op.type === 'window') {
          // Skråstilt vannbrett under vindu (trevannbrett + beslag eller slankt metallbeslag)
          const sillOverhangSide = trimStyle === 'listefri' ? 0.022 : trimStyle === 'sveitser' ? 0.042 : 0.028;
          const sillW =
            trimStyle === 'listefri' ? ow + sillOverhangSide * 2 : totalSpanW + sillOverhangSide * 2;
          const sillStartZ = smygStartZ;
          const sillEndZ = claddingOuterZ + (trimStyle === 'listefri' ? 0.032 : trimT + 0.036);
          const sillDepth = Math.max(0.055, sillEndZ - sillStartZ);
          const sillCenterZ = (sillStartZ + sillEndZ) / 2;

          if (sillStyle === 'tre_beslag') {
            const woodSill = createBoxMesh(sillW, 0.026, sillDepth, materials.trimWhite, geometries);
            woodSill.position.set(ox + ow / 2, oy - 0.008, sillCenterZ);
            woodSill.rotation.x = 0.22;
            const metalCap = createBoxMesh(sillW + 0.004, 0.005, sillDepth + 0.006, materials.roofMetal, geometries);
            metalCap.position.set(ox + ow / 2, oy + 0.006, sillCenterZ + 0.003);
            metalCap.rotation.x = 0.22;
            const dripNose = createBoxMesh(sillW + 0.004, 0.014, 0.004, materials.roofMetal, geometries);
            dripNose.position.set(ox + ow / 2, oy - 0.008 - sillDepth * 0.11, sillEndZ + 0.002);
            openingGroup.add(woodSill, metalCap, dripNose);
          } else {
            const metalSill = createBoxMesh(sillW, 0.007, sillDepth + 0.008, materials.roofMetal, geometries);
            metalSill.position.set(ox + ow / 2, oy - 0.004, sillCenterZ + 0.003);
            metalSill.rotation.x = 0.24;
            const dripNose = createBoxMesh(sillW, 0.018, 0.004, materials.roofMetal, geometries);
            dripNose.position.set(ox + ow / 2, oy - 0.012 - sillDepth * 0.12, sillEndZ + 0.004);
            openingGroup.add(metalSill, dripNose);
          }

          const glass = createBoxMesh(
            Math.max(0.1, ow - jambT * 2),
            Math.max(0.1, oh - jambT * 2),
            0.018,
            materials.windowGlass,
            geometries,
            false,
            false,
          );
          glass.position.set(ox + ow / 2, oy + oh / 2, zCenter);
          openingGroup.add(glass);

          // Mullion if wide window
          if (ow >= 1.2) {
            const mullion = createBoxMesh(0.045, oh - jambT * 2, 0.045, materials.windowFrame, geometries);
            mullion.position.set(ox + ow / 2, oy + oh / 2, zCenter);
            openingGroup.add(mullion);
          }
        } else {
          // Door leaf + vision glass + handle
          const leafW = Math.max(0.2, ow - jambT * 2);
          const leafH = Math.max(0.5, oh - jambT * 1.5);
          const leaf = createBoxMesh(leafW, leafH, 0.048, materials.doorLeaf, geometries);
          leaf.position.set(ox + ow / 2, oy + jambT / 2 + leafH / 2, zCenter);
          openingGroup.add(leaf);

          // Door window pane
          const paneW = Math.min(0.32, leafW * 0.42);
          const paneH = leafH * 0.35;
          const pane = createBoxMesh(paneW, paneH, 0.056, materials.windowGlass, geometries, false, false);
          pane.position.set(ox + ow / 2, oy + leafH * 0.68, zCenter);
          openingGroup.add(pane);

          // Stainless handle
          const handle = createBoxMesh(0.11, 0.022, 0.06, materials.steel, geometries);
          handle.position.set(ox + ow - jambT - 0.1, oy + 1.0, zCenter + 0.035);
          openingGroup.add(handle);
        }
      }

      registerPart(
        openingGroup,
        'detaljer',
        new THREE.Vector3(outward.x * 1.15, 1.25, outward.z * 1.15),
      );
    }
  }

  // =========================================================================
  // 4. TAKKONSTRUKSJON (Taksperrer, Undertak, Sløyfer & Lekter, Tekking & Detaljer)
  // =========================================================================
  const roofFrameGroup = new THREE.Group();
  const roofUnderGroup = new THREE.Group();
  const roofBattensGroup = new THREE.Group();
  const roofFinishGroup = new THREE.Group();

  const totalRoofLenM = lengthM + gableOverhangM * 2;
  const rafterLenM = geometry.rafterLengthMm * MM;

  const activeRoofMat =
    config.roofingMaterial === 'takstein'
      ? materials.roofTiles
      : config.roofingMaterial === 'shingel'
        ? materials.roofShingles
        : materials.roofMetal;

  /**
   * Extrude a 2D (zWorld, yWorld) polygon along X centered at xPos (thicknessX wide)
   * With rotation.y = -PI/2, shape X -> +Z_world, shape Y -> +Y_world, extrude depth -> -X_world
   */
  const createZYExtrudedMesh = (
    pts: Array<[number, number]>,
    thicknessX: number,
    xPos: number,
    material: THREE.Material,
  ): THREE.Mesh => {
    const shape = new THREE.Shape();
    shape.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      shape.lineTo(pts[i][0], pts[i][1]);
    }
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: thicknessX,
      bevelEnabled: false,
    });
    geo.translate(0, 0, -thicknessX / 2);
    geometries.push(geo);
    const mesh = new THREE.Mesh(geo, material);
    mesh.rotation.y = -Math.PI / 2;
    mesh.position.set(xPos, 0, 0);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  /**
   * Re-project ExtrudeGeometry UVs onto world-aligned roof plane coordinates:
   * u = xWorld / scaleM (along roof length), v = slopeDist / scaleM (ridge to eave)
   */
  const remapExtrudeRoofUVs = (geo: THREE.BufferGeometry, scaleM = 1.0) => {
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    if (!pos || !uv) return;
    for (let i = 0; i < pos.count; i++) {
      // In local geo before rotation.y = -PI/2:
      // geo.z = -xWorld, geo.x = zWorld
      const xWorld = -pos.getZ(i);
      const zWorld = pos.getX(i);
      const slopeDist = zWorld / cosA;
      uv.setXY(i, xWorld / scaleM, slopeDist / scaleM);
    }
    uv.needsUpdate = true;
  };

  /**
   * Build true 3D stepped dobbeltkrum (double-curved) roof tiles along a slope
   * zStart = high/ridge Z, baseStartY = top of taklekter at zStart, dir = +1 (South) or -1 (North)
   */
  const createTaksteinSlopeMesh = (
    zStart: number,
    baseStartY: number,
    dir: 1 | -1,
    slopeLenM: number,
    widthX: number,
  ): THREE.Mesh => {
    const halfW = widthX / 2;
    const tileW = 0.3; // 300 mm dobbeltkrum takstein cover width (2 waves per tile)
    const waveLambda = 0.15;
    const waveAmp = 0.013;
    const stepsPerTile = 10;
    const numCols = Math.max(20, Math.round(widthX / (tileW / stepsPerTile)));
    const numRows = Math.max(4, Math.round(slopeLenM / 0.32));
    const rowLen = slopeLenM / numRows;

    const nZ = dir * sinA;
    const nY = cosA;
    const kFreq = (Math.PI * 2) / waveLambda;

    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    const waveOffset = (x: number) => {
      const phase = (x + halfW) * kFreq;
      return 0.015 + waveAmp * Math.cos(phase);
    };

    const waveNormal = (x: number): [number, number, number] => {
      const phase = (x + halfW) * kFreq;
      const dhdx = -waveAmp * kFreq * Math.sin(phase);
      const len = Math.hypot(-dhdx, nY, nZ);
      return [-dhdx / len, nY / len, nZ / len];
    };

    const pushQuadWithNormals = (
      p0: [number, number, number],
      p1: [number, number, number],
      p2: [number, number, number],
      p3: [number, number, number],
      nm0: [number, number, number],
      nm1: [number, number, number],
      nm2: [number, number, number],
      nm3: [number, number, number],
      u0: number,
      u1: number,
      v0: number,
      v1: number,
    ) => {
      const base = positions.length / 3;
      positions.push(...p0, ...p1, ...p2, ...p3);
      normals.push(...nm0, ...nm1, ...nm2, ...nm3);
      uvs.push(u0, v0, u1, v0, u1, v1, u0, v1);
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };

    const noseNormal: [number, number, number] = [0, -sinA, dir * cosA];

    for (let r = 0; r < numRows; r++) {
      const s0 = r * rowLen;
      const s1 = (r + 1) * rowLen;

      const z0Base = zStart + dir * s0 * cosA;
      const y0Base = baseStartY - s0 * sinA;
      const z1Base = zStart + dir * s1 * cosA;
      const y1Base = baseStartY - s1 * sinA;

      const liftTop = 0.002;
      const liftBot = 0.02; // stepped tile overlap nose

      for (let c = 0; c < numCols; c++) {
        const x0 = -halfW + (c / numCols) * widthX;
        const x1 = -halfW + ((c + 1) / numCols) * widthX;
        const w0 = waveOffset(x0);
        const w1 = waveOffset(x1);
        const wn0 = waveNormal(x0);
        const wn1 = waveNormal(x1);

        const hTop0 = liftTop + w0;
        const hTop1 = liftTop + w1;
        const hBot0 = liftBot + w0;
        const hBot1 = liftBot + w1;

        const ptTop0: [number, number, number] = [x0, y0Base + hTop0 * nY, z0Base + hTop0 * nZ];
        const ptTop1: [number, number, number] = [x1, y0Base + hTop1 * nY, z0Base + hTop1 * nZ];
        const ptBot1: [number, number, number] = [x1, y1Base + hBot1 * nY, z1Base + hBot1 * nZ];
        const ptBot0: [number, number, number] = [x0, y1Base + hBot0 * nY, z1Base + hBot0 * nZ];

        const u0 = (x0 + halfW) / tileW;
        const u1 = (x1 + halfW) / tileW;

        if (dir === 1) {
          pushQuadWithNormals(ptBot0, ptBot1, ptTop1, ptTop0, wn0, wn1, wn1, wn0, u0, u1, 0, 1);
        } else {
          pushQuadWithNormals(ptTop0, ptTop1, ptBot1, ptBot0, wn0, wn1, wn1, wn0, u0, u1, 1, 0);
        }

        // Crisp front stepped nose lip at bottom of each tile course
        const noseLow0 = Math.max(0, w0 - 0.001);
        const noseLow1 = Math.max(0, w1 - 0.001);
        const ptNose0: [number, number, number] = [x0, y1Base + noseLow0 * nY, z1Base + noseLow0 * nZ];
        const ptNose1: [number, number, number] = [x1, y1Base + noseLow1 * nY, z1Base + noseLow1 * nZ];
        if (dir === 1) {
          pushQuadWithNormals(ptNose0, ptNose1, ptBot1, ptBot0, noseNormal, noseNormal, noseNormal, noseNormal, u0, u1, 0, 0.2);
        } else {
          pushQuadWithNormals(ptBot0, ptBot1, ptNose1, ptNose0, noseNormal, noseNormal, noseNormal, noseNormal, u0, u1, 0.2, 0);
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geometries.push(geo);

    const mesh = new THREE.Mesh(geo, materials.roofTiles);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  const rafterXs = geometry.rafterXPositionsMm.map((x) => x * MM);
  const sloyfeXs = [
    -lengthM / 2 - gableOverhangM + 0.024,
    ...rafterXs,
    lengthM / 2 + gableOverhangM - 0.024,
  ];

  const underT = 0.018;
  const pappT = 0.004;
  const sloyfeH = 0.023;
  const lektH = 0.03;
  const roofCoverThick =
    config.roofingMaterial === 'takstein' ? 0.038 : config.roofingMaterial === 'metallplater' ? 0.025 : 0.012;
  const soffitMat =
    config.eaveEnclosure === 'closed_cladding' ? materials.claddingHorizontal : materials.trimWhite;
  const soffitThick = 0.019;
  const vSoffit = soffitThick / cosA;

  // Vertical thicknesses for clean plumb-cut seams
  const vUnder = underT / cosA;
  const vPapp = pappT / cosA;
  const vSloyfe = sloyfeH / cosA;
  const vLektClear = lektH / cosA;
  const vCover = roofCoverThick / cosA;

  const addZYStrut = (
    group: THREE.Group,
    z1: number,
    y1: number,
    z2: number,
    y2: number,
    widthZY: number,
    thickX: number,
    xPos: number,
    mat: THREE.Material,
  ) => {
    const dz = z2 - z1;
    const dy = y2 - y1;
    const len = Math.hypot(dz, dy);
    if (len < 0.02) return;
    const nz = (-dy / len) * (widthZY / 2);
    const ny = (dz / len) * (widthZY / 2);
    group.add(
      createZYExtrudedMesh(
        [
          [z1 - nz, y1 - ny],
          [z1 + nz, y1 + ny],
          [z2 + nz, y2 + ny],
          [z2 - nz, y2 - ny],
        ],
        thickX,
        xPos,
        mat,
      ),
    );
  };

  const addGableOutriggers = (
    yUnderAtZ: (zVal: number) => number,
    zList: number[],
    dirList: Array<1 | -1>,
  ) => {
    if (gableOverhangM < 0.08) return;
    const outThick = 0.048; // 48 mm thickness perpendicular to slope
    const outWidth = 0.098; // 98 mm width along slope (48x98 laid flat on lowered gable rafter)
    for (const sideSign of [-1, 1] as const) {
      const xInner =
        sideSign < 0
          ? rafterXs.length >= 3
            ? rafterXs[1] - 0.024
            : -lengthM / 2 + 0.55
          : rafterXs.length >= 3
            ? rafterXs[rafterXs.length - 2] + 0.024
            : lengthM / 2 - 0.55;
      const xOuter = sideSign * (totalRoofLenM / 2 - 0.048);
      const outLen = Math.abs(xOuter - xInner);
      if (outLen <= 0.05) continue;
      const outCenterX = (xInner + xOuter) / 2;

      for (let i = 0; i < zList.length; i++) {
        const zSigned = zList[i];
        const dir = dirList[i];
        const out = createBoxMesh(outLen, outThick, outWidth, materials.spruceWood, geometries);
        out.position.set(
          outCenterX,
          yUnderAtZ(zSigned) + vRafter - (outThick / 2) * cosA,
          zSigned - dir * (outThick / 2) * sinA,
        );
        out.rotation.x = dir * slopeAngle;
        roofFrameGroup.add(out);
      }
    }
  };

  if (config.roofType === 'saltak') {
    const pivotY = wallTopY + ridgeExtraM;
    const zEave = widthM / 2 + eaveOverhangM;
    const ridgeHalfW = isTakstoler ? 0 : isRidgeThroughGable ? 0.048 : 0.024;

    const yBot = (zAbs: number) => pivotY - zAbs * tanA;

    if (isTakstoler) {
      // 1. Takstoler (prefabrikkerte W-takstoler CC 600: overgurt, undergurt og gitterstaver)
      const yChordBot = wallTopY;
      const yChordTop = wallTopY + trussChordH;
      const yChordMid = wallTopY + trussChordH * 0.55;
      const yTopMid = (zAbs: number) => yBot(zAbs) + vRafter * 0.45;
      const zBotNode = widthM * 0.17;
      const zTopOuter = widthM * 0.27;

      for (const rx of rafterXs) {
        const isInterior = Math.abs(rx) < lengthM / 2 - 0.06;
        // Undergurt (horisontal bindbjelke på toppsvill)
        roofFrameGroup.add(
          createZYExtrudedMesh(
            [
              [-widthM / 2, yChordBot],
              [widthM / 2, yChordBot],
              [widthM / 2, Math.min(yChordTop, yBot(widthM / 2) + vRafter - 0.005)],
              [widthM / 2 - 0.06, yChordTop],
              [-widthM / 2 + 0.06, yChordTop],
              [-widthM / 2, Math.min(yChordTop, yBot(widthM / 2) + vRafter - 0.005)],
            ],
            0.048,
            rx,
            materials.spruceWood,
          ),
        );

        // Fagverk på innvendige takstoler (W-gitter eller enkel midtstav ved lav takvinkel)
        if (isInterior && ridgeExtraM >= 0.22) {
          if (yTopMid(zTopOuter) > yChordMid + 0.07 && ridgeExtraM >= 0.34) {
            addZYStrut(roofFrameGroup, -zTopOuter, yTopMid(zTopOuter), -zBotNode, yChordMid, 0.072, 0.044, rx, materials.spruceWood);
            addZYStrut(roofFrameGroup, -zBotNode, yChordMid, 0, yTopMid(0), 0.072, 0.044, rx, materials.spruceWood);
            addZYStrut(roofFrameGroup, 0, yTopMid(0), zBotNode, yChordMid, 0.072, 0.044, rx, materials.spruceWood);
            addZYStrut(roofFrameGroup, zBotNode, yChordMid, zTopOuter, yTopMid(zTopOuter), 0.072, 0.044, rx, materials.spruceWood);
          } else {
            addZYStrut(roofFrameGroup, 0, yChordMid, 0, yTopMid(0), 0.072, 0.044, rx, materials.spruceWood);
            addZYStrut(roofFrameGroup, -widthM * 0.22, yChordMid, 0, yTopMid(0), 0.068, 0.044, rx, materials.spruceWood);
            addZYStrut(roofFrameGroup, widthM * 0.22, yChordMid, 0, yTopMid(0), 0.068, 0.044, rx, materials.spruceWood);
          }
        }
      }

      // Utstikkssperrer (stikksperrer på senket gavltakstol) for takstoler
      const outZ = [0.11, widthM * 0.28, zEave - 0.14, -0.11, -widthM * 0.28, -(zEave - 0.14)];
      const outDir: Array<1 | -1> = [1, 1, 1, -1, -1, -1];
      addGableOutriggers((z) => yBot(Math.abs(z)), outZ, outDir);
    } else {
      // 1. Mønedrager (stopper i gavlvegg eller går gjennom og bærer gavlutstikk)
      const ridgeTopPeak = pivotY + vRafter;
      const ridgeTopEdge = ridgeTopPeak - ridgeHalfW * tanA;
      const ridgeBottom = isRidgeThroughGable
        ? Math.min(pivotY - 0.08, ridgeTopEdge - 0.223)
        : ridgeTopEdge - 0.198;
      const ridgeLen = isRidgeThroughGable ? totalRoofLenM - 0.002 : lengthM;
      const ridgeBeam = createZYExtrudedMesh(
        [
          [-ridgeHalfW, ridgeBottom],
          [ridgeHalfW, ridgeBottom],
          [ridgeHalfW, ridgeTopEdge],
          [0, ridgeTopPeak],
          [-ridgeHalfW, ridgeTopEdge],
        ],
        ridgeLen,
        0,
        materials.spruceWood,
      );
      roofFrameGroup.add(ridgeBeam);

      // 2. Hanebjelker (collar ties on interior rafters, bevel-cut to engage both rafters cleanly)
      if (ridgeExtraM >= 0.22 && tanA > 0.01) {
        const tieH = Math.min(0.148, ridgeExtraM * 0.42);
        const yTieBot = wallTopY + ridgeExtraM * 0.38;
        const yTieTop = Math.min(yTieBot + tieH, ridgeBottom - 0.02);
        const zTieBot = Math.min(widthM / 2 - 0.05, (pivotY + vRafter * 0.55 - yTieBot) / tanA);
        const zTieTop = Math.max(0.04, (pivotY + vRafter * 0.55 - yTieTop) / tanA);
        if (yTieTop > yTieBot + 0.05 && zTieBot > zTieTop + 0.05) {
          for (const rx of rafterXs) {
            if (Math.abs(rx) >= lengthM / 2 - 0.06) continue;
            roofFrameGroup.add(
              createZYExtrudedMesh(
                [
                  [-zTieBot, yTieBot],
                  [zTieBot, yTieBot],
                  [zTieTop, yTieTop],
                  [-zTieTop, yTieTop],
                ],
                0.046,
                rx,
                materials.spruceWood,
              ),
            );
          }
        }
      }

      // Utstikkssperrer når mønedrager stopper i gavlvegg
      if (!isRidgeThroughGable) {
        const outZ = [0.11, widthM * 0.28, zEave - 0.14, -0.11, -widthM * 0.28, -(zEave - 0.14)];
        const outDir: Array<1 | -1> = [1, 1, 1, -1, -1, -1];
        addGableOutriggers((z) => yBot(Math.abs(z)), outZ, outDir);

        // Møne-forbindelse (48x98) fra mønedragerens ende i gavlvegg ut til ytterkant gavlutstikk
        if (gableOverhangM >= 0.08) {
          const ridgeExtLen = Math.max(0.05, totalRoofLenM / 2 - 0.048 - lengthM / 2);
          if (ridgeExtLen > 0.03) {
            const ridgeExtCenterX = lengthM / 2 + ridgeExtLen / 2;
            const rTopPeak = pivotY + vRafter;
            const rTopEdge = rTopPeak - 0.024 * tanA;
            const rExtBot = rTopEdge - 0.098;
            for (const sideSign of [-1, 1] as const) {
              roofFrameGroup.add(
                createZYExtrudedMesh(
                  [
                    [-0.024, rExtBot],
                    [0.024, rExtBot],
                    [0.024, rTopEdge],
                    [0, rTopPeak],
                    [-0.024, rTopEdge],
                  ],
                  ridgeExtLen,
                  sideSign * ridgeExtCenterX,
                  materials.spruceWood,
                ),
              );
            }
          }
        }
      }
    }

    // 3. Both Saltak Slopes (+1 = South, -1 = North)
    const hasOutriggers = !isRidgeThroughGable && gableOverhangM >= 0.08;
    const loweredDropV = hasOutriggers ? Math.min(vRafter * 0.45, 0.048 / cosA) : 0;
    for (const dir of [1, -1] as const) {
      const zIn = dir * ridgeHalfW;
      const zOut = dir * zEave;

      // Innvendige taksperrer / overgurter (full høyde)
      const rafterPts: Array<[number, number]> = [
        [zIn, yBot(ridgeHalfW)],
        [zOut, yBot(zEave)],
        [zOut, yBot(zEave) + vRafter],
        [zIn, yBot(ridgeHalfW) + vRafter],
      ];
      // Senket gavlsperre på gavlveggen når stikksperrer hviler oppå den
      const gableRafterPts: Array<[number, number]> = [
        [zIn, yBot(ridgeHalfW)],
        [zOut, yBot(zEave)],
        [zOut, yBot(zEave) + vRafter - loweredDropV],
        [zIn, yBot(ridgeHalfW) + vRafter - loweredDropV],
      ];
      rafterXs.forEach((rx) => {
        const isGableEnd = Math.abs(rx) >= lengthM / 2 - 0.06;
        roofFrameGroup.add(
          createZYExtrudedMesh(
            isGableEnd && hasOutriggers ? gableRafterPts : rafterPts,
            0.048,
            rx,
            materials.spruceWood,
          ),
        );
      });

      // Gavlutstikks-sperre ved ytterkant gavl (møtes tett i z=0 når mønedrager ikke går gjennom)
      if (gableOverhangM >= 0.08) {
        const bargeZInAbs = isRidgeThroughGable ? ridgeHalfW : 0;
        const bargeZIn = dir * bargeZInAbs;
        const bargeH = isRidgeThroughGable ? vRafter : Math.min(vRafter, 0.098 / cosA);
        const bargePts: Array<[number, number]> = [
          [bargeZIn, yBot(bargeZInAbs) + vRafter - bargeH],
          [zOut, yBot(zEave) + vRafter - bargeH],
          [zOut, yBot(zEave) + vRafter],
          [bargeZIn, yBot(bargeZInAbs) + vRafter],
        ];
        for (const sideSign of [-1, 1] as const) {
          roofFrameGroup.add(
            createZYExtrudedMesh(bargePts, 0.048, sideSign * (totalRoofLenM / 2 - 0.024), materials.spruceWood),
          );
        }
      }

      // Undertak (18 mm rupanel, seamless from z = 0)
      const underBase0 = yBot(0) + vRafter;
      const underBaseE = yBot(zEave) + vRafter;
      roofUnderGroup.add(
        createZYExtrudedMesh(
          [
            [0, underBase0],
            [zOut, underBaseE],
            [zOut, underBaseE + vUnder],
            [0, underBase0 + vUnder],
          ],
          totalRoofLenM,
          0,
          materials.spruceWood,
        ),
      );

      // Underlagspapp
      const pappBase0 = underBase0 + vUnder;
      const pappBaseE = underBaseE + vUnder;
      roofUnderGroup.add(
        createZYExtrudedMesh(
          [
            [0, pappBase0],
            [zOut, pappBaseE],
            [zOut, pappBaseE + vPapp],
            [0, pappBase0 + vPapp],
          ],
          totalRoofLenM,
          0,
          materials.vindsperre,
        ),
      );

      // Sløyfer (23x48 along each rafter, seamless from z = 0)
      const sloyfeBase0 = pappBase0 + vPapp;
      const sloyfeBaseE = pappBaseE + vPapp;
      const sloyfePts: Array<[number, number]> = [
        [0, sloyfeBase0],
        [zOut, sloyfeBaseE],
        [zOut, sloyfeBaseE + vSloyfe],
        [0, sloyfeBase0 + vSloyfe],
      ];
      for (const rx of sloyfeXs) {
        roofBattensGroup.add(createZYExtrudedMesh(sloyfePts, 0.048, rx, materials.spruceWood));
      }

      // Taklekter (30x48 horizontal at CC 320 mm, starting 75 mm down from ridge)
      const lektStartV = rafterH + underT + pappT + sloyfeH;
      const slopeRotX = dir === 1 ? slopeAngle : -slopeAngle;
      const lathCount = Math.max(3, Math.ceil((rafterLenM - 0.1) / 0.32));
      for (let i = 0; i < lathCount; i++) {
        const u = 0.075 + (i / Math.max(1, lathCount - 1)) * (rafterLenM - 0.14);
        const vCenter = lektStartV + lektH / 2;
        const zLocal = dir * u * cosA + dir * vCenter * sinA;
        const yLocal = -u * sinA + vCenter * cosA;
        const lekt = createBoxMesh(totalRoofLenM, lektH, 0.048, materials.spruceWood, geometries);
        lekt.position.set(0, pivotY + yLocal, zLocal);
        lekt.rotation.x = slopeRotX;
        roofBattensGroup.add(lekt);
      }

      // Taktekking (seamless from z = 0 to eave + 30 mm drip edge)
      const zCoverOut = dir * (zEave + 0.03);
      const coverBase0 = sloyfeBase0 + vSloyfe + vLektClear;
      const coverBaseE = yBot(zEave + 0.03) + vRafter + vUnder + vPapp + vSloyfe + vLektClear;
      if (config.roofingMaterial === 'takstein') {
        const slopeLenCover = (zEave + 0.03) / cosA;
        roofFinishGroup.add(
          createTaksteinSlopeMesh(0, coverBase0, dir, slopeLenCover, totalRoofLenM + 0.02),
        );
      } else {
        const coverMesh = createZYExtrudedMesh(
          [
            [0, coverBase0],
            [zCoverOut, coverBaseE],
            [zCoverOut, coverBaseE + vCover],
            [0, coverBase0 + vCover],
          ],
          totalRoofLenM + 0.02,
          0,
          activeRoofMat,
        );
        remapExtrudeRoofUVs(
          coverMesh.geometry,
          config.roofingMaterial === 'metallplater' ? 1.0 : 1.0,
        );
        roofFinishGroup.add(coverMesh);
      }

      // Israft / Takfotbord (continuous along totalRoofLenM when enclosed; slim on open gable overhang)
      const israftBot = yBot(zEave) - (isEnclosedEaves ? vSoffit : 0.002);
      const israftTop = Math.max(israftBot + 0.165, yBot(zEave) + vRafter + vUnder + vPapp);
      const israftH = israftTop - israftBot;

      if (isEnclosedEaves) {
        const israft = createBoxMesh(totalRoofLenM, israftH, 0.022, materials.trimWhite, geometries);
        israft.position.set(0, (israftBot + israftTop) / 2, dir * (zEave + 0.011));
        roofFinishGroup.add(israft);

        const zWallClad = widthM / 2 + 0.024;
        const zSpanEave = Math.max(0.04, zEave - zWallClad);
        const plankCount = Math.max(2, Math.round(zSpanEave / 0.098));
        const plankStepZ = zSpanEave / plankCount;
        for (let p = 0; p < plankCount; p++) {
          const za = zWallClad + p * plankStepZ;
          const zb = zWallClad + (p + 1) * plankStepZ - 0.004;
          if (zb <= za + 0.01) continue;
          roofFinishGroup.add(
            createZYExtrudedMesh(
              [
                [dir * za, yBot(za) - vSoffit],
                [dir * zb, yBot(zb) - vSoffit],
                [dir * zb, yBot(zb)],
                [dir * za, yBot(za)],
              ],
              totalRoofLenM,
              0,
              soffitMat,
            ),
          );
        }

        // Gable overhang soffit boards directly in the rafter underside plane (flush with eave soffit)
        const gableSoffitStart = lengthM / 2 + 0.012;
        const gableSoffitW = Math.max(0.02, totalRoofLenM / 2 - gableSoffitStart);
        for (const sideSign of [-1, 1] as const) {
          const xCenter = sideSign * (gableSoffitStart + gableSoffitW / 2);
          // Backing layer so 4 mm shadow grooves between soffit boards never leak sky
          roofFinishGroup.add(
            createZYExtrudedMesh(
              [
                [0, yBot(0) - 0.004],
                [dir * zWallClad, yBot(zWallClad) - 0.004],
                [dir * zWallClad, yBot(zWallClad)],
                [0, yBot(0)],
              ],
              gableSoffitW,
              xCenter,
              materials.claddingGroove,
            ),
          );

          const gPlankCount = Math.max(1, Math.round(gableSoffitW / 0.098));
          const gPlankW = gableSoffitW / gPlankCount;
          for (let gp = 0; gp < gPlankCount; gp++) {
            const px = sideSign * (gableSoffitStart + (gp + 0.5) * gPlankW);
            roofFinishGroup.add(
              createZYExtrudedMesh(
                [
                  [0, yBot(0) - vSoffit],
                  [dir * zWallClad, yBot(zWallClad) - vSoffit],
                  [dir * zWallClad, yBot(zWallClad)],
                  [0, yBot(0)],
                ],
                Math.max(0.02, gPlankW - 0.004),
                px,
                soffitMat,
              ),
            );
          }
        }
      } else {
        const xWallEnd = Math.min(totalRoofLenM / 2, lengthM / 2 + 0.024);
        const overhangSpanX = Math.max(0, totalRoofLenM / 2 - xWallEnd);
        const israft = createBoxMesh(xWallEnd * 2, israftH, 0.022, materials.trimWhite, geometries);
        israft.position.set(0, (israftBot + israftTop) / 2, dir * (zEave + 0.011));
        roofFinishGroup.add(israft);

        if (overhangSpanX > 0.01) {
          const ohBot = isRidgeThroughGable
            ? israftBot
            : Math.min(yBot(zEave) + vRafter - 0.022, yBot(zEave) + vRafter - Math.min(vRafter, 0.098 / cosA));
          const ohH = Math.max(0.04, israftTop - ohBot);
          for (const sideSign of [-1, 1] as const) {
            const ohIsraft = createBoxMesh(overhangSpanX, ohH, 0.022, materials.trimWhite, geometries);
            ohIsraft.position.set(
              sideSign * (xWallEnd + overhangSpanX / 2),
              (ohBot + israftTop) / 2,
              dir * (zEave + 0.011),
            );
            roofFinishGroup.add(ohIsraft);
          }
        }
      }

      // Takrenne (gutter mounted cleanly at the upper roof drip edge)
      const gutter = createBoxMesh(totalRoofLenM + 0.004, 0.055, 0.075, materials.roofMetal, geometries);
      gutter.position.set(0, yBot(zEave) + vRafter + 0.012, dir * (zEave + 0.058));
      roofFinishGroup.add(gutter);

      // Dobbelt sett vindskier + vannbord på begge gavler
      const zVindOut = dir * (zEave + 0.035);
      const innerVindBot0 = isEnclosedEaves
        ? yBot(0) - vSoffit
        : isRidgeThroughGable
          ? Math.min(coverBase0 - 0.14, yBot(0) - 0.002)
          : coverBase0 - 0.14;
      const innerVindBotE = isEnclosedEaves
        ? yBot(zEave + 0.035) - vSoffit
        : isRidgeThroughGable
          ? Math.min(yBot(zEave + 0.035) + vRafter + vUnder + vPapp + vSloyfe + vLektClear - 0.14, yBot(zEave + 0.035) - 0.002)
          : yBot(zEave + 0.035) + vRafter + vUnder + vPapp + vSloyfe + vLektClear - 0.14;
      for (const sideSign of [-1, 1] as const) {
        const gx = sideSign * (totalRoofLenM / 2);
        // Inner vindski (reaches down to soffit underside when enclosed)
        roofFinishGroup.add(
          createZYExtrudedMesh(
            [
              [0, innerVindBot0],
              [zVindOut, innerVindBotE],
              [zVindOut, yBot(zEave + 0.035) + vRafter + vUnder + vPapp + vSloyfe + vLektClear + 0.015],
              [0, coverBase0 + 0.015],
            ],
            0.022,
            gx + sideSign * 0.011,
            materials.trimWhite,
          ),
        );
        // Outer vindski (stepped 18 mm higher)
        roofFinishGroup.add(
          createZYExtrudedMesh(
            [
              [0, coverBase0 - 0.115],
              [zVindOut, yBot(zEave + 0.035) + vRafter + vUnder + vPapp + vSloyfe + vLektClear - 0.115],
              [zVindOut, yBot(zEave + 0.035) + vRafter + vUnder + vPapp + vSloyfe + vLektClear + 0.035],
              [0, coverBase0 + 0.035],
            ],
            0.022,
            gx + sideSign * 0.033,
            materials.trimWhite,
          ),
        );
        // Vannbord cap on top
        roofFinishGroup.add(
          createZYExtrudedMesh(
            [
              [0, coverBase0 + vCover - 0.005],
              [zVindOut, yBot(zEave + 0.035) + vRafter + vUnder + vPapp + vSloyfe + vLektClear + vCover - 0.005],
              [zVindOut, yBot(zEave + 0.035) + vRafter + vUnder + vPapp + vSloyfe + vLektClear + vCover + 0.019],
              [0, coverBase0 + vCover + 0.019],
            ],
            0.098,
            gx + sideSign * 0.012,
            materials.trimWhite,
          ),
        );
      }
    }

    // Mønepanne / Mønebeslag (V-shaped chevron hugging exact roof slope, ending cleanly inside vannbord)
    const ridgeCapOffset = config.roofingMaterial === 'takstein' ? -0.008 : 0;
    const ridgeCapY = yBot(0) + vRafter + vUnder + vPapp + vSloyfe + vLektClear + vCover + ridgeCapOffset;
    const capHalfW = 0.125;
    const capThick = config.roofingMaterial === 'takstein' ? 0.03 : 0.022;
    const capEdgeY = ridgeCapY - capHalfW * tanA;
    const ridgeCap = createZYExtrudedMesh(
      [
        [-capHalfW, capEdgeY - 0.002],
        [0, ridgeCapY - 0.002],
        [capHalfW, capEdgeY - 0.002],
        [capHalfW, capEdgeY + capThick],
        [0, ridgeCapY + capThick + 0.008],
        [-capHalfW, capEdgeY + capThick],
      ],
      totalRoofLenM - 0.072,
      0,
      config.roofingMaterial === 'takstein' ? materials.roofTiles : materials.roofMetal,
    );
    roofFinishGroup.add(ridgeCap);
  } else {
    // Pulttak: high side at South (+Z = widthM/2), low side at North (-Z = -widthM/2)
    const zHigh = widthM / 2 + eaveOverhangM;
    const zLow = -(widthM / 2 + eaveOverhangM);
    const yBotPult = (z: number) => wallTopY + (z + widthM / 2) * tanA;

    // Rafters / Takstoler spanning zLow to zHigh with vertical plumb cuts
    const hasPultOutriggers = gableOverhangM >= 0.08;
    const pultDropV = hasPultOutriggers ? Math.min(vRafter * 0.45, 0.048 / cosA) : 0;
    const pultRafterPts: Array<[number, number]> = [
      [zLow, yBotPult(zLow)],
      [zHigh, yBotPult(zHigh)],
      [zHigh, yBotPult(zHigh) + vRafter],
      [zLow, yBotPult(zLow) + vRafter],
    ];
    const pultGableRafterPts: Array<[number, number]> = [
      [zLow, yBotPult(zLow)],
      [zHigh, yBotPult(zHigh)],
      [zHigh, yBotPult(zHigh) + vRafter - pultDropV],
      [zLow, yBotPult(zLow) + vRafter - pultDropV],
    ];
    rafterXs.forEach((rx) => {
      const isGableEnd = Math.abs(rx) >= lengthM / 2 - 0.06;
      roofFrameGroup.add(
        createZYExtrudedMesh(
          isGableEnd && hasPultOutriggers ? pultGableRafterPts : pultRafterPts,
          0.048,
          rx,
          materials.spruceWood,
        ),
      );
      if (isTakstoler) {
        const yChordBot = wallTopY;
        const yChordTop = wallTopY + trussChordH;
        const yChordMid = wallTopY + trussChordH * 0.55;
        const yTopMidP = (zVal: number) => yBotPult(zVal) + vRafter * 0.45;
        // Undergurt (horisontal bindbjelke)
        roofFrameGroup.add(
          createZYExtrudedMesh(
            [
              [-widthM / 2, yChordBot],
              [widthM / 2, yChordBot],
              [widthM / 2, yChordTop],
              [-widthM / 2 + 0.05, yChordTop],
              [-widthM / 2, Math.min(yChordTop, yBotPult(-widthM / 2) + vRafter - 0.005)],
            ],
            0.048,
            rx,
            materials.spruceWood,
          ),
        );
        // Fagverk på innvendige pulttakstoler
        if (Math.abs(rx) < lengthM / 2 - 0.06 && ridgeExtraM >= 0.2) {
          const zNodes = [-widthM * 0.18, 0, widthM * 0.18, widthM * 0.36, widthM / 2 - 0.036];
          for (const zn of zNodes) {
            if (yTopMidP(zn) > yChordMid + 0.05) {
              addZYStrut(roofFrameGroup, zn, yChordMid, zn, yTopMidP(zn), 0.064, 0.044, rx, materials.spruceWood);
            }
          }
          for (let k = 0; k < zNodes.length - 1; k++) {
            const za = zNodes[k];
            const zb = zNodes[k + 1];
            if (yTopMidP(zb) > yChordMid + 0.06) {
              addZYStrut(roofFrameGroup, za, yChordMid, zb, yTopMidP(zb), 0.064, 0.044, rx, materials.spruceWood);
            }
          }
        }
      }
    });

    // Utstikkssperrer (stikksperrer + ytterkantsperre) for pulttak
    if (gableOverhangM >= 0.08) {
      const bargeH = Math.min(vRafter, 0.098 / cosA);
      const bargePts: Array<[number, number]> = [
        [zLow, yBotPult(zLow) + vRafter - bargeH],
        [zHigh, yBotPult(zHigh) + vRafter - bargeH],
        [zHigh, yBotPult(zHigh) + vRafter],
        [zLow, yBotPult(zLow) + vRafter],
      ];
      for (const sideSign of [-1, 1] as const) {
        roofFrameGroup.add(
          createZYExtrudedMesh(bargePts, 0.048, sideSign * (totalRoofLenM / 2 - 0.024), materials.spruceWood),
        );
      }
      addGableOutriggers(
        yBotPult,
        [zLow + 0.14, -widthM * 0.24, 0, widthM * 0.24, zHigh - 0.14],
        [-1, -1, -1, -1, -1],
      );
    }

    // Undertak + Papp
    roofUnderGroup.add(
      createZYExtrudedMesh(
        [
          [zLow, yBotPult(zLow) + vRafter],
          [zHigh, yBotPult(zHigh) + vRafter],
          [zHigh, yBotPult(zHigh) + vRafter + vUnder],
          [zLow, yBotPult(zLow) + vRafter + vUnder],
        ],
        totalRoofLenM,
        0,
        materials.spruceWood,
      ),
    );
    roofUnderGroup.add(
      createZYExtrudedMesh(
        [
          [zLow, yBotPult(zLow) + vRafter + vUnder],
          [zHigh, yBotPult(zHigh) + vRafter + vUnder],
          [zHigh, yBotPult(zHigh) + vRafter + vUnder + vPapp],
          [zLow, yBotPult(zLow) + vRafter + vUnder + vPapp],
        ],
        totalRoofLenM,
        0,
        materials.vindsperre,
      ),
    );

    // Sløyfer
    const sloyfeBase = vRafter + vUnder + vPapp;
    const pultSloyfePts: Array<[number, number]> = [
      [zLow, yBotPult(zLow) + sloyfeBase],
      [zHigh, yBotPult(zHigh) + sloyfeBase],
      [zHigh, yBotPult(zHigh) + sloyfeBase + vSloyfe],
      [zLow, yBotPult(zLow) + sloyfeBase + vSloyfe],
    ];
    for (const rx of sloyfeXs) {
      roofBattensGroup.add(createZYExtrudedMesh(pultSloyfePts, 0.048, rx, materials.spruceWood));
    }

    // Taklekter
    const lektStartV = rafterH + underT + pappT + sloyfeH;
    const lathCount = Math.max(3, Math.ceil((rafterLenM - 0.1) / 0.32));
    const highPivotY = yBotPult(zHigh);
    for (let i = 0; i < lathCount; i++) {
      const u = 0.075 + (i / Math.max(1, lathCount - 1)) * (rafterLenM - 0.14);
      const vCenter = lektStartV + lektH / 2;
      const zLocal = -u * cosA - vCenter * sinA;
      const yLocal = -u * sinA + vCenter * cosA;
      const lekt = createBoxMesh(totalRoofLenM, lektH, 0.048, materials.spruceWood, geometries);
      lekt.position.set(0, highPivotY + yLocal, zHigh + zLocal);
      lekt.rotation.x = -slopeAngle;
      roofBattensGroup.add(lekt);
    }

    // Taktekking
    const coverBase = sloyfeBase + vSloyfe + vLektClear;
    if (config.roofingMaterial === 'takstein') {
      const pultSpanZ = zHigh + 0.02 - (zLow - 0.03);
      const slopeLenCover = pultSpanZ / cosA;
      roofFinishGroup.add(
        createTaksteinSlopeMesh(
          zHigh + 0.02,
          yBotPult(zHigh + 0.02) + coverBase,
          -1,
          slopeLenCover,
          totalRoofLenM + 0.02,
        ),
      );
    } else {
      const coverMesh = createZYExtrudedMesh(
        [
          [zLow - 0.03, yBotPult(zLow - 0.03) + coverBase],
          [zHigh + 0.02, yBotPult(zHigh + 0.02) + coverBase],
          [zHigh + 0.02, yBotPult(zHigh + 0.02) + coverBase + vCover],
          [zLow - 0.03, yBotPult(zLow - 0.03) + coverBase + vCover],
        ],
        totalRoofLenM + 0.02,
        0,
        activeRoofMat,
      );
      remapExtrudeRoofUVs(coverMesh.geometry, 1.0);
      roofFinishGroup.add(coverMesh);
    }

    // High & Low Israft / fascia + Gutter at Low (North)
    const lowBot = yBotPult(zLow) - (isEnclosedEaves ? vSoffit : 0.002);
    const lowTop = Math.max(lowBot + 0.165, yBotPult(zLow) + vRafter + vUnder + vPapp);
    const highBot = yBotPult(zHigh) - (isEnclosedEaves ? vSoffit : 0.002);
    const highTop = Math.max(highBot + 0.19, yBotPult(zHigh) + vRafter + vUnder + vPapp);

    if (isEnclosedEaves) {
      const lowIsraft = createBoxMesh(totalRoofLenM, lowTop - lowBot, 0.022, materials.trimWhite, geometries);
      lowIsraft.position.set(0, (lowBot + lowTop) / 2, zLow - 0.011);
      const highIsraft = createBoxMesh(totalRoofLenM, highTop - highBot, 0.024, materials.trimWhite, geometries);
      highIsraft.position.set(0, (highBot + highTop) / 2, zHigh + 0.012);
      roofFinishGroup.add(lowIsraft, highIsraft);

      const zWallAbs = widthM / 2 + 0.024;
      const eaveZones: Array<[number, number]> = [
        [zLow, -zWallAbs],
        [zWallAbs, zHigh],
      ];
      for (const [zaZone, zbZone] of eaveZones) {
        const span = Math.max(0.04, zbZone - zaZone);
        const plankCount = Math.max(2, Math.round(span / 0.098));
        const step = span / plankCount;
        for (let p = 0; p < plankCount; p++) {
          const za = zaZone + p * step;
          const zb = zaZone + (p + 1) * step - 0.004;
          if (zb <= za + 0.01) continue;
          roofFinishGroup.add(
            createZYExtrudedMesh(
              [
                [za, yBotPult(za) - vSoffit],
                [zb, yBotPult(zb) - vSoffit],
                [zb, yBotPult(zb)],
                [za, yBotPult(za)],
              ],
              totalRoofLenM,
              0,
              soffitMat,
            ),
          );
        }
      }

      // Gable overhang soffits directly in the rafter underside plane (flush with eave soffit)
      const gableSoffitStart = lengthM / 2 + 0.012;
      const gableSoffitW = Math.max(0.02, totalRoofLenM / 2 - gableSoffitStart);
      for (const sideSign of [-1, 1] as const) {
        const xCenter = sideSign * (gableSoffitStart + gableSoffitW / 2);
        roofFinishGroup.add(
          createZYExtrudedMesh(
            [
              [-zWallAbs, yBotPult(-zWallAbs) - 0.004],
              [zWallAbs, yBotPult(zWallAbs) - 0.004],
              [zWallAbs, yBotPult(zWallAbs)],
              [-zWallAbs, yBotPult(-zWallAbs)],
            ],
            gableSoffitW,
            xCenter,
            materials.claddingGroove,
          ),
        );

        const gPlankCount = Math.max(1, Math.round(gableSoffitW / 0.098));
        const gPlankW = gableSoffitW / gPlankCount;
        for (let gp = 0; gp < gPlankCount; gp++) {
          const px = sideSign * (gableSoffitStart + (gp + 0.5) * gPlankW);
          roofFinishGroup.add(
            createZYExtrudedMesh(
              [
                [-zWallAbs, yBotPult(-zWallAbs) - vSoffit],
                [zWallAbs, yBotPult(zWallAbs) - vSoffit],
                [zWallAbs, yBotPult(zWallAbs)],
                [-zWallAbs, yBotPult(-zWallAbs)],
              ],
              Math.max(0.02, gPlankW - 0.004),
              px,
              soffitMat,
            ),
          );
        }
      }
    } else {
      const xWallEnd = Math.min(totalRoofLenM / 2, lengthM / 2 + 0.024);
      const overhangSpanX = Math.max(0, totalRoofLenM / 2 - xWallEnd);
      const lowIsraft = createBoxMesh(xWallEnd * 2, lowTop - lowBot, 0.022, materials.trimWhite, geometries);
      lowIsraft.position.set(0, (lowBot + lowTop) / 2, zLow - 0.011);
      const highIsraft = createBoxMesh(xWallEnd * 2, highTop - highBot, 0.024, materials.trimWhite, geometries);
      highIsraft.position.set(0, (highBot + highTop) / 2, zHigh + 0.012);
      roofFinishGroup.add(lowIsraft, highIsraft);

      if (overhangSpanX > 0.01) {
        const bargeH = Math.min(vRafter, 0.098 / cosA);
        const lowOhBot = yBotPult(zLow) + vRafter - Math.max(0.022, bargeH);
        const highOhBot = yBotPult(zHigh) + vRafter - Math.max(0.022, bargeH);
        for (const sideSign of [-1, 1] as const) {
          const cx = sideSign * (xWallEnd + overhangSpanX / 2);
          const lowOh = createBoxMesh(
            overhangSpanX,
            Math.max(0.04, lowTop - lowOhBot),
            0.022,
            materials.trimWhite,
            geometries,
          );
          lowOh.position.set(cx, (lowOhBot + lowTop) / 2, zLow - 0.011);
          const highOh = createBoxMesh(
            overhangSpanX,
            Math.max(0.04, highTop - highOhBot),
            0.024,
            materials.trimWhite,
            geometries,
          );
          highOh.position.set(cx, (highOhBot + highTop) / 2, zHigh + 0.012);
          roofFinishGroup.add(lowOh, highOh);
        }
      }
    }

    const gutter = createBoxMesh(totalRoofLenM + 0.004, 0.055, 0.075, materials.roofMetal, geometries);
    gutter.position.set(0, yBotPult(zLow) + vRafter + 0.012, zLow - 0.058);
    roofFinishGroup.add(gutter);

    // Vindskier & vannbord on both gables
    const pultInnerBotLow = isEnclosedEaves
      ? yBotPult(zLow - 0.03) - vSoffit
      : yBotPult(zLow - 0.03) + coverBase - 0.14;
    const pultInnerBotHigh = isEnclosedEaves
      ? yBotPult(zHigh + 0.03) - vSoffit
      : yBotPult(zHigh + 0.03) + coverBase - 0.14;
    for (const sideSign of [-1, 1] as const) {
      const gx = sideSign * (totalRoofLenM / 2);
      roofFinishGroup.add(
        createZYExtrudedMesh(
          [
            [zLow - 0.03, pultInnerBotLow],
            [zHigh + 0.03, pultInnerBotHigh],
            [zHigh + 0.03, yBotPult(zHigh + 0.03) + coverBase + 0.02],
            [zLow - 0.03, yBotPult(zLow - 0.03) + coverBase + 0.02],
          ],
          0.022,
          gx + sideSign * 0.011,
          materials.trimWhite,
        ),
      );
      roofFinishGroup.add(
        createZYExtrudedMesh(
          [
            [zLow - 0.03, yBotPult(zLow - 0.03) + coverBase - 0.115],
            [zHigh + 0.03, yBotPult(zHigh + 0.03) + coverBase - 0.115],
            [zHigh + 0.03, yBotPult(zHigh + 0.03) + coverBase + 0.038],
            [zLow - 0.03, yBotPult(zLow - 0.03) + coverBase + 0.038],
          ],
          0.022,
          gx + sideSign * 0.033,
          materials.trimWhite,
        ),
      );
      roofFinishGroup.add(
        createZYExtrudedMesh(
          [
            [zLow - 0.03, yBotPult(zLow - 0.03) + coverBase + vCover - 0.005],
            [zHigh + 0.03, yBotPult(zHigh + 0.03) + coverBase + vCover - 0.005],
            [zHigh + 0.03, yBotPult(zHigh + 0.03) + coverBase + vCover + 0.019],
            [zLow - 0.03, yBotPult(zLow - 0.03) + coverBase + vCover + 0.019],
          ],
          0.098,
          gx + sideSign * 0.012,
          materials.trimWhite,
        ),
      );
    }
  }

  registerPart(roofFrameGroup, 'reisverk', new THREE.Vector3(0, 1.95, 0));
  registerPart(roofUnderGroup, 'vindsperre', new THREE.Vector3(0, 2.45, 0));
  registerPart(roofBattensGroup, 'lekting', new THREE.Vector3(0, 2.9, 0));
  registerPart(roofFinishGroup, 'detaljer', new THREE.Vector3(0, 3.4, 0));

  return {
    root,
    parts,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
    },
  };
}
