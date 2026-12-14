import {
  BuildingConfig,
  CalculationResult,
  CutListItem,
  DerivedGeometry,
  HorizontalWallMember,
  MaterialRow,
  Opening,
  PillarPoint,
  StudMember,
  WallFrameLayout,
  WallSide,
} from '../types/building';

export function parseTimberHeight(dim: string): number {
  const parts = dim.split('x');
  return Number(parts[1]) || 148;
}

export function getWallLength(config: BuildingConfig, side: WallSide): number {
  return side === 'south' || side === 'north' ? config.lengthMm : config.widthMm;
}

/**
 * Clamp and sanitize openings so they stay inside wall boundaries
 */
export function clampOpeningToWall(opening: Opening, wallLengthMm: number, wallHeightMm: number): Opening {
  const minMargin = 150;
  const maxWidth = Math.max(400, wallLengthMm - minMargin * 2);
  const widthMm = Math.min(Math.max(400, opening.widthMm), maxWidth);

  const maxHeight = wallHeightMm - 240; // Leave room for toppsvill + overligger
  const sillHeightMm = opening.type === 'door' ? 0 : Math.min(Math.max(100, opening.sillHeightMm), Math.max(100, maxHeight - 400));
  const heightMm = Math.min(Math.max(400, opening.heightMm), Math.max(400, maxHeight - sillHeightMm));

  const maxOffset = Math.max(minMargin, wallLengthMm - minMargin - widthMm);
  const offsetMm = Math.min(Math.max(minMargin, opening.offsetMm), maxOffset);

  return {
    ...opening,
    widthMm,
    heightMm,
    sillHeightMm,
    offsetMm,
  };
}

/**
 * Generate CC spacing positions (600 or 400 mm) from 0 to spanMm
 */
function generateCC600Positions(spanMm: number, memberThicknessMm = 48, spacingMm = 600): number[] {
  const positions: number[] = [memberThicknessMm / 2];
  let cursor = spacingMm;
  while (cursor < spanMm - memberThicknessMm - 100) {
    positions.push(cursor);
    cursor += spacingMm;
  }
  positions.push(spanMm - memberThicknessMm / 2);
  return positions;
}

/**
 * Compute framing layout for one wall, including CC 600 studs and automatic utveksling/losholt around openings.
 */
function computeWallLayout(
  side: WallSide,
  wallLengthMm: number,
  wallHeightMm: number,
  studDepthMm: number,
  rawOpenings: Opening[],
): WallFrameLayout {
  const plateThick = 48;
  const doubleTopPlate = 96; // 2 x 48 mm
  const studHeight = Math.max(400, wallHeightMm - plateThick - doubleTopPlate);
  const studYStart = plateThick;

  const openings = rawOpenings
    .filter((o) => o.wall === side)
    .map((o) => clampOpeningToWall(o, wallLengthMm, wallHeightMm))
    .sort((a, b) => a.offsetMm - b.offsetMm);

  const verticalMembers: StudMember[] = [];
  const horizontalMembers: HorizontalWallMember[] = [];

  // Bottom sill & Double top plate
  horizontalMembers.push({
    xStartMm: 0,
    lengthMm: wallLengthMm,
    yStartMm: 0,
    heightMm: plateThick,
    role: 'bunnsvill',
  });
  horizontalMembers.push({
    xStartMm: 0,
    lengthMm: wallLengthMm,
    yStartMm: wallHeightMm - doubleTopPlate,
    heightMm: 48,
    role: 'toppsvill',
  });
  horizontalMembers.push({
    xStartMm: 0,
    lengthMm: wallLengthMm,
    yStartMm: wallHeightMm - 48,
    heightMm: 48,
    role: 'toppsvill',
  });

  // Standard CC 600 studs (excluding those inside openings)
  const ccPositions = generateCC600Positions(wallLengthMm, 48);

  ccPositions.forEach((pos, idx) => {
    const isEnd = idx === 0 || idx === ccPositions.length - 1;
    // Check if this stud center falls strictly inside an opening
    const overlappingOpening = openings.find(
      (op) => pos > op.offsetMm - 24 && pos < op.offsetMm + op.widthMm + 24,
    );

    if (!overlappingOpening) {
      verticalMembers.push({
        xMm: pos,
        yStartMm: studYStart,
        heightMm: studHeight,
        widthMm: 48,
        role: isEnd ? 'corner' : 'stud',
      });
    } else {
      // Cripple stud above header (over overligger)
      const headerHeight = overlappingOpening.widthMm > 1400 ? 198 : 148;
      const headerTop = overlappingOpening.sillHeightMm + overlappingOpening.heightMm + headerHeight;
      const wallTopUnderside = wallHeightMm - doubleTopPlate;
      if (wallTopUnderside - headerTop > 50) {
        verticalMembers.push({
          xMm: pos,
          yStartMm: headerTop,
          heightMm: wallTopUnderside - headerTop,
          widthMm: 48,
          role: 'cripple',
        });
      }
      // Cripple stud below window sill (under losholt)
      if (overlappingOpening.sillHeightMm > plateThick + 60) {
        verticalMembers.push({
          xMm: pos,
          yStartMm: studYStart,
          heightMm: overlappingOpening.sillHeightMm - plateThick - 48,
          widthMm: 48,
          role: 'cripple',
        });
      }
    }
  });

  // Add framing around each opening (king studs, jack studs, overligger, losholt)
  for (const op of openings) {
    const headerHeight = op.widthMm > 1400 ? 198 : 148;
    const headerBottom = op.sillHeightMm + op.heightMm;
    const headerTop = Math.min(wallHeightMm - doubleTopPlate, headerBottom + headerHeight);
    const actualHeaderHeight = Math.max(48, headerTop - headerBottom);

    // King studs (outer full-height)
    verticalMembers.push({
      xMm: Math.max(72, op.offsetMm - 72),
      yStartMm: studYStart,
      heightMm: studHeight,
      widthMm: 48,
      role: 'king',
    });
    verticalMembers.push({
      xMm: Math.min(wallLengthMm - 72, op.offsetMm + op.widthMm + 72),
      yStartMm: studYStart,
      heightMm: studHeight,
      widthMm: 48,
      role: 'king',
    });

    // Jack / oppleggsstendere (from bunnsvill up to underside of overligger)
    const jackHeight = Math.max(100, headerBottom - studYStart);
    verticalMembers.push({
      xMm: op.offsetMm - 24,
      yStartMm: studYStart,
      heightMm: jackHeight,
      widthMm: 48,
      role: 'jack',
    });
    verticalMembers.push({
      xMm: op.offsetMm + op.widthMm + 24,
      yStartMm: studYStart,
      heightMm: jackHeight,
      widthMm: 48,
      role: 'jack',
    });

    // Overligger (header beam spanning between king studs)
    horizontalMembers.push({
      xStartMm: op.offsetMm - 48,
      lengthMm: op.widthMm + 96,
      yStartMm: headerBottom,
      heightMm: actualHeaderHeight,
      role: 'overligger',
    });

    // Losholt (bottom sill trimmer for windows)
    if (op.sillHeightMm > plateThick + 10) {
      horizontalMembers.push({
        xStartMm: op.offsetMm,
        lengthMm: op.widthMm,
        yStartMm: op.sillHeightMm - 48,
        heightMm: 48,
        role: 'losholt',
      });
    }
  }

  return {
    side,
    wallLengthMm,
    studDepthMm,
    verticalMembers,
    horizontalMembers,
    openings,
  };
}

export function calculateBuilding(config: BuildingConfig): CalculationResult {
  const {
    lengthMm,
    widthMm,
    wallHeightMm,
    foundationType: rawFoundationType,
    pillarSpacingMm,
    floorJoistDim,
    floorJoistSpacingMm = 600,
    floorType,
    floorSubfloorType = 'asfaltplate',
    floorDeckMaterial = floorType === 'insulated' ? 'gulvspon' : 'terrassebord',
    studDim,
    claddingType,
    claddingProfile,
    claddingWidthMm,
    roofType,
    roofStructureType = 'taksperrer',
    ridgeBeamExtension = 'wall',
    roofAngleDeg,
    gableOverhangMm,
    eaveOverhangMm,
    rafterDim,
    roofingMaterial,
    eaveEnclosure,
    openings,
  } = config;

  const isConcreteSlab = floorType === 'concrete_slab';
  const foundationType = isConcreteSlab ? 'ringmur' : rawFoundationType;
  const effectiveDeckMaterial =
    floorType === 'insulated' && floorDeckMaterial === 'terrassebord'
      ? 'gulvspon'
      : floorType === 'uninsulated' && floorDeckMaterial === 'gulvspon'
        ? 'terrassebord'
        : floorDeckMaterial;

  const joistHeightMm = isConcreteSlab ? 200 : parseTimberHeight(floorJoistDim);
  const studDepthMm = parseTimberHeight(studDim);
  const rafterHeightMm = parseTimberHeight(rafterDim);
  const floorDeckThicknessMm = isConcreteSlab
    ? 100
    : effectiveDeckMaterial === 'gulvspon'
      ? 22
      : effectiveDeckMaterial === 'tregulv'
        ? 21
        : 28;

  // Elevations
  let foundationTopY = 0;
  let bearerBottomY = 0;
  let bearerTopY = 0;
  const bearerHeightMm = 198;

  if (isConcreteSlab) {
    foundationTopY = 200; // Top of ringmur / kantelement base
    bearerBottomY = 0;
    bearerTopY = 0;
  } else if (foundationType === 'pilars') {
    foundationTopY = 220; // Top of concrete pier
    bearerBottomY = 260; // Bottom of bearer in søylesko
    bearerTopY = bearerBottomY + bearerHeightMm; // 458
  } else {
    foundationTopY = 300; // Top of ringmur concrete
    bearerBottomY = 300;
    bearerTopY = 348; // Treated 48mm svill on ringmur
  }

  const joistBottomY = isConcreteSlab ? 0 : bearerTopY;
  const joistTopY = joistBottomY + joistHeightMm;
  const floorTopY = joistTopY + floorDeckThicknessMm;
  const wallTopY = floorTopY + wallHeightMm;

  // Pillar grid & bearers along Length (X)
  const bearerCountZ = widthMm <= 2600 ? 2 : widthMm <= 4800 ? 3 : 4;
  const zInset = 180;
  const bearerZPositionsMm: number[] = [];
  if (!isConcreteSlab) {
    for (let i = 0; i < bearerCountZ; i++) {
      const t = i / (bearerCountZ - 1);
      bearerZPositionsMm.push(-widthMm / 2 + zInset + t * (widthMm - zInset * 2));
    }
  }

  const pillarGrid: PillarPoint[] = [];
  if (foundationType === 'pilars' && !isConcreteSlab) {
    const xInset = 250;
    const effectiveSpanX = Math.max(400, lengthMm - xInset * 2);
    const numSegmentsX = Math.max(1, Math.ceil(effectiveSpanX / pillarSpacingMm));
    for (let ix = 0; ix <= numSegmentsX; ix++) {
      const xMm = -lengthMm / 2 + xInset + (ix / numSegmentsX) * effectiveSpanX;
      for (const zMm of bearerZPositionsMm) {
        pillarGrid.push({ xMm: Math.round(xMm), zMm: Math.round(zMm) });
      }
    }
  }

  // Joists along X (each joist spans widthMm along Z, positioned along X at CC 600 or CC 400)
  const joistXPositionsMm = isConcreteSlab
    ? []
    : generateCC600Positions(lengthMm, 48, floorJoistSpacingMm).map((x) => x - lengthMm / 2);

  // Rafters along X (CC 600, plus overhang outriggers)
  const rafterXPositionsMm = generateCC600Positions(lengthMm, 48).map((x) => x - lengthMm / 2);

  // Roof math
  const roofSlopeAngleRad = (roofAngleDeg * Math.PI) / 180;
  const cosA = Math.cos(roofSlopeAngleRad);
  const tanA = Math.tan(roofSlopeAngleRad);

  let ridgeHeightAboveWallMm = 0;
  let rafterHorizontalSpanMm = 0;
  let rafterLengthMm = 0;
  let roofSurfaceAreaM2 = 0;

  const totalRoofLengthMm = lengthMm + gableOverhangMm * 2;

  if (roofType === 'saltak') {
    const halfWidth = widthMm / 2;
    ridgeHeightAboveWallMm = Math.round(halfWidth * tanA);
    rafterHorizontalSpanMm = halfWidth + eaveOverhangMm;
    rafterLengthMm = Math.round(rafterHorizontalSpanMm / cosA);
    const singleSlopeM2 = (totalRoofLengthMm / 1000) * (rafterLengthMm / 1000);
    roofSurfaceAreaM2 = singleSlopeM2 * 2;
  } else {
    // Pulttak: high side at South (+Z), low side at North (-Z)
    ridgeHeightAboveWallMm = Math.round(widthMm * tanA);
    rafterHorizontalSpanMm = widthMm + eaveOverhangMm * 2;
    rafterLengthMm = Math.round(rafterHorizontalSpanMm / cosA);
    roofSurfaceAreaM2 = (totalRoofLengthMm / 1000) * (rafterLengthMm / 1000);
  }

  const ridgeTopY = wallTopY + ridgeHeightAboveWallMm + Math.round(rafterHeightMm / cosA);
  const totalHeightMm = ridgeTopY + 80; // incl. battens & roofing

  // Areas
  const footprintAreaM2 = (lengthMm / 1000) * (widthMm / 1000);
  const innerL = Math.max(0, (lengthMm - studDepthMm * 2) / 1000);
  const innerW = Math.max(0, (widthMm - studDepthMm * 2) / 1000);
  const internalAreaM2 = innerL * innerW;

  // Wall framing layouts
  const wallLayouts: Record<WallSide, WallFrameLayout> = {
    south: computeWallLayout('south', lengthMm, wallHeightMm, studDepthMm, openings),
    north: computeWallLayout('north', lengthMm, wallHeightMm, studDepthMm, openings),
    east: computeWallLayout('east', widthMm, wallHeightMm, studDepthMm, openings),
    west: computeWallLayout('west', widthMm, wallHeightMm, studDepthMm, openings),
  };

  const geometry: DerivedGeometry = {
    foundationTopY,
    bearerBottomY,
    bearerTopY,
    bearerHeightMm,
    joistHeightMm,
    joistBottomY,
    joistTopY,
    floorDeckThicknessMm,
    floorTopY,
    studDepthMm,
    wallTopY,
    rafterHeightMm,
    ridgeHeightAboveWallMm,
    ridgeTopY,
    totalHeightMm,
    roofSlopeAngleRad,
    rafterHorizontalSpanMm,
    rafterLengthMm,
    roofSurfaceAreaM2,
    footprintAreaM2,
    internalAreaM2,
    pillarGrid,
    bearerZPositionsMm,
    joistXPositionsMm,
    rafterXPositionsMm,
    wallLayouts,
  };

  // --- CUT LIST (Kapp-liste) ---
  const cutList: CutListItem[] = [];

  // 1. Gulv: Bearers + Rim joists + Floor joists + Kortlinger + Stubbeloftslekter
  if (!isConcreteSlab) {
    if (foundationType === 'pilars') {
      cutList.push({
        id: 'cut-bearers',
        category: 'Gulv',
        dimension: '48x198',
        description: 'Bæredrager (dobbel 48x198 under bjelkelag)',
        lengthMm: lengthMm,
        quantity: bearerZPositionsMm.length * 2,
        totalLinearMeters: (lengthMm * bearerZPositionsMm.length * 2) / 1000,
        note: 'Impregnert C24 (spikres/skrus sammen parvis)',
      });
    } else {
      cutList.push({
        id: 'cut-ringmur-svill',
        category: 'Gulv',
        dimension: '48x148',
        description: 'Trykkimpregnert bunnsvill på ringmur',
        lengthMm: lengthMm,
        quantity: 2,
        totalLinearMeters: (lengthMm * 2) / 1000,
      });
      cutList.push({
        id: 'cut-ringmur-svill-w',
        category: 'Gulv',
        dimension: '48x148',
        description: 'Trykkimpregnert bunnsvill gavl (ringmur)',
        lengthMm: widthMm - 96,
        quantity: 2,
        totalLinearMeters: ((widthMm - 96) * 2) / 1000,
      });
    }

    cutList.push({
      id: 'cut-rim-joists',
      category: 'Gulv',
      dimension: floorJoistDim,
      description: 'Kantbjelker langs langvegger',
      lengthMm: lengthMm,
      quantity: 2,
      totalLinearMeters: (lengthMm * 2) / 1000,
    });

    const joistCutLen = widthMm - 96; // inside rim joists
    cutList.push({
      id: 'cut-floor-joists',
      category: 'Gulv',
      dimension: floorJoistDim,
      description: `Gulvbjelker (CC ${floorJoistSpacingMm} mm)`,
      lengthMm: joistCutLen,
      quantity: joistXPositionsMm.length,
      totalLinearMeters: (joistCutLen * joistXPositionsMm.length) / 1000,
    });

    if (widthMm >= 3200 && joistXPositionsMm.length >= 2) {
      const bayCount = joistXPositionsMm.length - 1;
      const kortlingLen = Math.max(200, Math.round(floorJoistSpacingMm - 48));
      cutList.push({
        id: 'cut-floor-kortlinger',
        category: 'Gulv',
        dimension: floorJoistDim,
        description: 'Avstivningskubbing (kortlinger midt på spenn)',
        lengthMm: kortlingLen,
        quantity: bayCount,
        totalLinearMeters: (kortlingLen * bayCount) / 1000,
      });
    }

    if (floorType === 'insulated') {
      const stubbeloftLathQty =
        floorSubfloorType === 'vindsperreduk'
          ? Math.max(4, Math.ceil(widthMm / 400))
          : Math.max(2, (joistXPositionsMm.length - 1) * 2);
      const stubbeloftLathLen = floorSubfloorType === 'vindsperreduk' ? lengthMm : joistCutLen;
      cutList.push({
        id: 'cut-stubbeloft-lekter',
        category: 'Gulv',
        dimension: '23x48',
        description:
          floorSubfloorType === 'vindsperreduk'
            ? 'Lekter under bjelkelag for vindsperreduk (CC 400)'
            : 'Støtte-lekter langs gulvbjelker for stubbeloft',
        lengthMm: stubbeloftLathLen,
        quantity: stubbeloftLathQty,
        totalLinearMeters: Math.round(((stubbeloftLathLen * stubbeloftLathQty) / 1000) * 10) / 10,
      });
    }
  }

  // 2. Vegger: Sviller, Stendere, Utvekslinger
  const studCutHeight = Math.max(400, wallHeightMm - 144);
  let totalFullStuds = 0;
  let totalCripples = 0;
  let totalJackLen = 0;
  let totalOverligger48x148 = 0;
  let totalOverligger48x198 = 0;
  let totalLosholtLen = 0;

  (['south', 'north', 'east', 'west'] as WallSide[]).forEach((side) => {
    const layout = wallLayouts[side];
    for (const m of layout.verticalMembers) {
      if (m.role === 'stud' || m.role === 'king' || m.role === 'corner') {
        totalFullStuds += 1;
      } else if (m.role === 'jack') {
        totalJackLen += m.heightMm;
      } else {
        totalCripples += 1;
      }
    }
    for (const h of layout.horizontalMembers) {
      if (h.role === 'overligger') {
        if (h.heightMm > 160) {
          totalOverligger48x198 += h.lengthMm * 2;
        } else {
          totalOverligger48x148 += h.lengthMm * 2;
        }
      } else if (h.role === 'losholt') {
        totalLosholtLen += h.lengthMm;
      }
    }
  });

  cutList.push({
    id: 'cut-wall-plates-long',
    category: 'Vegg',
    dimension: studDim,
    description: 'Bunnsvill + dobbel toppsvill (langvegger)',
    lengthMm: lengthMm,
    quantity: 6,
    totalLinearMeters: (lengthMm * 6) / 1000,
  });

  cutList.push({
    id: 'cut-wall-plates-short',
    category: 'Vegg',
    dimension: studDim,
    description: 'Bunnsvill + dobbel toppsvill (kortvegger)',
    lengthMm: widthMm - studDepthMm * 2,
    quantity: 6,
    totalLinearMeters: ((widthMm - studDepthMm * 2) * 6) / 1000,
  });

  cutList.push({
    id: 'cut-wall-studs',
    category: 'Vegg',
    dimension: studDim,
    description: 'Fullhøyde stendere inkl. hjørner og sidestendere',
    lengthMm: studCutHeight,
    quantity: totalFullStuds,
    totalLinearMeters: (studCutHeight * totalFullStuds) / 1000,
  });

  if (totalJackLen > 0) {
    cutList.push({
      id: 'cut-wall-jacks',
      category: 'Vegg',
      dimension: studDim,
      description: 'Oppleggsstendere ved dører og vinduer',
      lengthMm: Math.round(totalJackLen / Math.max(1, openings.length * 2)),
      quantity: openings.length * 2,
      totalLinearMeters: totalJackLen / 1000,
    });
  }

  if (totalOverligger48x148 > 0) {
    cutList.push({
      id: 'cut-overligger-148',
      category: 'Vegg',
      dimension: '48x148',
      description: 'Overliggere over dør/vindu (dobbel)',
      lengthMm: Math.round(totalOverligger48x148 / Math.max(1, openings.filter((o) => o.widthMm <= 1400).length * 2)),
      quantity: openings.filter((o) => o.widthMm <= 1400).length * 2,
      totalLinearMeters: totalOverligger48x148 / 1000,
    });
  }

  if (totalOverligger48x198 > 0) {
    cutList.push({
      id: 'cut-overligger-198',
      category: 'Vegg',
      dimension: '48x198',
      description: 'Bred overligger over større åpning (dobbel)',
      lengthMm: Math.round(totalOverligger48x198 / Math.max(1, openings.filter((o) => o.widthMm > 1400).length * 2)),
      quantity: openings.filter((o) => o.widthMm > 1400).length * 2,
      totalLinearMeters: totalOverligger48x198 / 1000,
    });
  }

  if (totalLosholtLen > 0 || totalCripples > 0) {
    cutList.push({
      id: 'cut-losholt-cripples',
      category: 'Vegg',
      dimension: studDim,
      description: 'Losholt og stutte stendere over/under åpning',
      lengthMm: 600,
      quantity: Math.max(1, Math.ceil((totalLosholtLen + totalCripples * 420) / 600)),
      totalLinearMeters: (totalLosholtLen + totalCripples * 420) / 1000,
    });
  }

  // Gable wall triangular studs
  const gableStudCountEach = Math.max(2, Math.floor((widthMm - 400) / 600));
  const avgGableStudLen = Math.round(ridgeHeightAboveWallMm * 0.55);
  if (avgGableStudLen > 120) {
    cutList.push({
      id: 'cut-gable-studs',
      category: 'Vegg',
      dimension: studDim,
      description: 'Gavlspiss-stendere (skråskåret mot sperre)',
      lengthMm: avgGableStudLen,
      quantity: gableStudCountEach * 2,
      totalLinearMeters: (avgGableStudLen * gableStudCountEach * 2) / 1000,
      note: `Skråskåret ${roofAngleDeg}°`,
    });
  }

  // 3. Tak: Takstoler eller Taksperrer + mønedrager, hanebjelker, utstikkssperrer
  if (roofStructureType === 'takstoler') {
    const trussSpanMm = widthMm + eaveOverhangMm * 2;
    cutList.push({
      id: 'cut-takstoler',
      category: 'Tak',
      dimension: `Takstol (${rafterDim})`,
      description:
        roofType === 'saltak'
          ? 'Prefabrikkert W-takstol (CC 600 mm)'
          : 'Prefabrikkert pulttakstol (CC 600 mm)',
      lengthMm: trussSpanMm,
      quantity: rafterXPositionsMm.length,
      totalLinearMeters: (trussSpanMm * rafterXPositionsMm.length) / 1000,
      note: `Selvbærende fagverk ${roofAngleDeg}° (overgurt, undergurt og gitterstaver)`,
    });

    if (gableOverhangMm >= 80) {
      const outriggerQty = roofType === 'saltak' ? 8 : 6;
      const bargeQty = roofType === 'saltak' ? 4 : 2;
      cutList.push({
        id: 'cut-gable-outriggers',
        category: 'Tak',
        dimension: '48x98',
        description: 'Utstikksbjelker / stikksperrer (bærer gavlutstikk)',
        lengthMm: gableOverhangMm + 600,
        quantity: outriggerQty,
        totalLinearMeters: ((gableOverhangMm + 600) * outriggerQty) / 1000,
      });
      cutList.push({
        id: 'cut-gable-barge',
        category: 'Tak',
        dimension: '48x98',
        description: 'Gavlutstikks-sperre (ytterkant utstikk)',
        lengthMm: rafterLengthMm,
        quantity: bargeQty,
        totalLinearMeters: (rafterLengthMm * bargeQty) / 1000,
      });
    }
  } else {
    const rafterQty = roofType === 'saltak' ? rafterXPositionsMm.length * 2 : rafterXPositionsMm.length;
    cutList.push({
      id: 'cut-rafters',
      category: 'Tak',
      dimension: rafterDim,
      description: roofType === 'saltak' ? 'Taksperrer saltak (CC 600 mm)' : 'Taksperrer pulttak (CC 600 mm)',
      lengthMm: rafterLengthMm,
      quantity: rafterQty,
      totalLinearMeters: (rafterLengthMm * rafterQty) / 1000,
      note: `Takfall ${roofAngleDeg}°, inkl. utstikk og raftekutt`,
    });

    if (roofType === 'saltak') {
      if (ridgeBeamExtension === 'overhang') {
        cutList.push({
          id: 'cut-ridge-beam',
          category: 'Tak',
          dimension: '48x223',
          description: 'Mønedrager (dobbel 2×48×223 gjennom gavl til utstikk)',
          lengthMm: totalRoofLengthMm,
          quantity: 2,
          totalLinearMeters: (totalRoofLengthMm * 2) / 1000,
          note: 'Går gjennom gavlvegger og bærer gavlutstikk',
        });
        if (gableOverhangMm >= 80) {
          cutList.push({
            id: 'cut-gable-barge',
            category: 'Tak',
            dimension: rafterDim,
            description: 'Endesperre på gavlutstikk (bæres av mønedrager)',
            lengthMm: rafterLengthMm,
            quantity: 4,
            totalLinearMeters: (rafterLengthMm * 4) / 1000,
          });
        }
      } else {
        cutList.push({
          id: 'cut-ridge-beam',
          category: 'Tak',
          dimension: '48x198',
          description: 'Mønedrager (bæring i møne, stopper i gavlvegg)',
          lengthMm: lengthMm,
          quantity: 1,
          totalLinearMeters: lengthMm / 1000,
        });
        if (gableOverhangMm >= 80) {
          cutList.push({
            id: 'cut-gable-outriggers',
            category: 'Tak',
            dimension: '48x98',
            description: 'Utstikksbjelker / stikksperrer (bærer gavlutstikk)',
            lengthMm: gableOverhangMm + 600,
            quantity: 8,
            totalLinearMeters: ((gableOverhangMm + 600) * 8) / 1000,
          });
          cutList.push({
            id: 'cut-gable-barge',
            category: 'Tak',
            dimension: '48x98',
            description: 'Gavlutstikks-sperre (ytterkant utstikk)',
            lengthMm: rafterLengthMm,
            quantity: 4,
            totalLinearMeters: (rafterLengthMm * 4) / 1000,
          });
        }
      }

      const interiorRafterPairs = rafterXPositionsMm.filter((x) => Math.abs(x) < lengthMm / 2 - 60).length;
      if (ridgeHeightAboveWallMm >= 220 && tanA > 0.01 && interiorRafterPairs > 0) {
        const vRafterMm = rafterHeightMm / cosA;
        const collarSpanHalfMm = Math.min(
          widthMm / 2 - 50,
          (ridgeHeightAboveWallMm * 0.62 + vRafterMm * 0.55) / tanA,
        );
        const collarLen = Math.max(300, Math.round(collarSpanHalfMm * 2));
        cutList.push({
          id: 'cut-hanebjelke',
          category: 'Tak',
          dimension: '48x148',
          description: 'Hanebjelke / strekkbjelke på innvendige sperrepar',
          lengthMm: collarLen,
          quantity: interiorRafterPairs,
          totalLinearMeters: (collarLen * interiorRafterPairs) / 1000,
        });
      }
    } else if (gableOverhangMm >= 80) {
      cutList.push({
        id: 'cut-gable-outriggers',
        category: 'Tak',
        dimension: '48x98',
        description: 'Utstikksbjelker / stikksperrer (bærer gavlutstikk)',
        lengthMm: gableOverhangMm + 600,
        quantity: 6,
        totalLinearMeters: ((gableOverhangMm + 600) * 6) / 1000,
      });
      cutList.push({
        id: 'cut-gable-barge',
        category: 'Tak',
        dimension: '48x98',
        description: 'Gavlutstikks-sperre (ytterkant utstikk)',
        lengthMm: rafterLengthMm,
        quantity: 2,
        totalLinearMeters: (rafterLengthMm * 2) / 1000,
      });
    }
  }

  // 4. Kledning, lekter, vindskier, israft
  const wallPerimeterM = (lengthMm * 2 + widthMm * 2) / 1000;
  const openingAreaM2 = openings.reduce((acc, o) => acc + (o.widthMm * o.heightMm) / 1_000_000, 0);
  const gableTriangleM2 =
    roofType === 'saltak'
      ? 2 * (0.5 * (widthMm / 1000) * (ridgeHeightAboveWallMm / 1000))
      : 2 * (0.5 * (widthMm / 1000) * (ridgeHeightAboveWallMm / 1000));
  const netWallAreaM2 = Math.max(4, wallPerimeterM * (wallHeightMm / 1000) + gableTriangleM2 - openingAreaM2);

  // Wall battens (23x48) incl. framing around windows/doors and sloped gable top battens
  const openingBattenLm = openings.reduce(
    (s, o) => s + ((o.heightMm * 2 + o.widthMm * (o.type === 'window' ? 2 : 1)) / 1000),
    0,
  );
  const gableTopBattenLm = 2 * ((widthMm / 1000) / cosA);
  const wallBattenLm = Math.round((netWallAreaM2 * 2.1 + openingBattenLm + gableTopBattenLm) * 10) / 10;
  cutList.push({
    id: 'cut-wall-battens',
    category: 'Kledning & Detalj',
    dimension: '23x48',
    description:
      claddingType === 'horizontal'
        ? 'Utlekting vegg (vertikal CC 600, gavltopp & rundt åpninger)'
        : 'Spikerslag vegg (horisontal CC 600, gavltopp & rundt åpninger)',
    lengthMm: wallHeightMm,
    quantity: Math.ceil(wallBattenLm / (wallHeightMm / 1000)),
    totalLinearMeters: wallBattenLm,
  });

  // Musebånd langs bunnsvill (avbrutt ved dører)
  const doorWidthSumM = openings
    .filter((o) => o.type === 'door' || o.sillHeightMm <= 10)
    .reduce((s, o) => s + o.widthMm / 1000, 0);
  const musebandLm = Math.max(1, Math.round((wallPerimeterM - doorWidthSumM) * 10) / 10);
  cutList.push({
    id: 'cut-museband',
    category: 'Kledning & Detalj',
    dimension: '30x42 stål',
    description: 'Musebånd / musesperre langs bunnsvill (avbrutt ved dør)',
    lengthMm: 1250,
    quantity: Math.ceil(musebandLm / 1.25),
    totalLinearMeters: musebandLm,
  });

  // Roof sløyfer & lekter
  const slopeRafterCount = rafterXPositionsMm.length + 2;
  const sloyferLm = (rafterLengthMm / 1000) * slopeRafterCount * (roofType === 'saltak' ? 2 : 1);
  cutList.push({
    id: 'cut-roof-sloyfer',
    category: 'Kledning & Detalj',
    dimension: '23x48',
    description: 'Sløyfer på tak (langs sperrer)',
    lengthMm: rafterLengthMm,
    quantity: slopeRafterCount * (roofType === 'saltak' ? 2 : 1),
    totalLinearMeters: Math.round(sloyferLm * 10) / 10,
  });

  const lathRowsPerSlope = Math.max(3, Math.ceil(rafterLengthMm / 320));
  const totalLathRows = lathRowsPerSlope * (roofType === 'saltak' ? 2 : 1);
  cutList.push({
    id: 'cut-roof-lekter',
    category: 'Kledning & Detalj',
    dimension: '30x48',
    description: 'Taklekter (CC 320 mm på tvers)',
    lengthMm: totalRoofLengthMm,
    quantity: totalLathRows,
    totalLinearMeters: (totalRoofLengthMm * totalLathRows) / 1000,
  });

  // Israft (takfotbord)
  const israftQty = 2; // Eave edges (both sides for saltak, high+low for pulttak)
  cutList.push({
    id: 'cut-israft',
    category: 'Kledning & Detalj',
    dimension: '22x148',
    description: 'Israft / takfotbord på langvegger',
    lengthMm: totalRoofLengthMm,
    quantity: israftQty,
    totalLinearMeters: (totalRoofLengthMm * israftQty) / 1000,
  });

  // Dobbelt sett vindskier + vannbord
  const vindskiSingleLen = rafterLengthMm + 120;
  const vindskiSets = roofType === 'saltak' ? 4 : 2; // 4 slopes at gables for saltak, 2 for pulttak
  cutList.push({
    id: 'cut-vindskier',
    category: 'Kledning & Detalj',
    dimension: '22x148',
    description: 'Vindskier (dobbelt sett på gavler)',
    lengthMm: vindskiSingleLen,
    quantity: vindskiSets * 2,
    totalLinearMeters: (vindskiSingleLen * vindskiSets * 2) / 1000,
  });
  cutList.push({
    id: 'cut-vannbord',
    category: 'Kledning & Detalj',
    dimension: '22x98',
    description: 'Vannbord på topp av vindskier',
    lengthMm: vindskiSingleLen,
    quantity: vindskiSets,
    totalLinearMeters: (vindskiSingleLen * vindskiSets) / 1000,
  });

  if (eaveEnclosure && eaveEnclosure !== 'open') {
    const eaveSlopeM = eaveOverhangMm / 1000 / cosA;
    const eaveSides = 2;
    const eaveBoardsPerSide = Math.max(2, Math.ceil(eaveSlopeM / 0.098));
    cutList.push({
      id: 'cut-raftekledning-eave',
      category: 'Kledning & Detalj',
      dimension: '19x98',
      description: 'Underkledning takfot / raft (gesimskasse)',
      lengthMm: totalRoofLengthMm,
      quantity: eaveBoardsPerSide * eaveSides,
      totalLinearMeters: (totalRoofLengthMm * eaveBoardsPerSide * eaveSides) / 1000,
    });
    const gableSlopeM = (widthMm / 1000) / cosA * (roofType === 'saltak' ? 1 : 1);
    const gableStripCount = Math.max(2, Math.ceil((gableOverhangMm / 1000) / 0.098)) * 2;
    cutList.push({
      id: 'cut-raftekledning-gavl',
      category: 'Kledning & Detalj',
      dimension: '19x98',
      description: 'Underkledning gavlutstikk',
      lengthMm: Math.round(gableSlopeM * 1000),
      quantity: gableStripCount,
      totalLinearMeters: gableSlopeM * gableStripCount,
    });
  }

  // --- MATERIAL LIST (BOM) ---
  // Aggregate linear meters by dimension from cutList
  const sumLinear = (dim: string) =>
    cutList.filter((c) => c.dimension === dim).reduce((s, c) => s + c.totalLinearMeters, 0);

  const lm48x98 = sumLinear('48x98');
  const lm48x148 = sumLinear('48x148');
  const lm48x198 = sumLinear('48x198');
  const lm48x223 = sumLinear('48x223');
  const lm23x48 = sumLinear('23x48');
  const lm30x48 = sumLinear('30x48');
  const lm22x148 = sumLinear('22x148');
  const lm22x98 = sumLinear('22x98');
  const lm19x98Soffit = sumLinear('19x98');

  const materials: MaterialRow[] = [];

  // Fundament
  if (foundationType === 'pilars' && !isConcreteSlab) {
    const numPilars = pillarGrid.length;
    materials.push({
      id: 'mat-pilars',
      group: 'Fundament',
      name: 'Betongpilarer Ø200 mm inkl. støperør og betong',
      dimension: 'Ø200 x 800 mm',
      unit: 'stk',
      netQuantity: numPilars,
      wasteFactor: 0,
      grossQuantity: numPilars,
      defaultUnitPriceNok: 245,
    });
    materials.push({
      id: 'mat-soylesko',
      group: 'Fundament',
      name: 'Varmforzinket søylesko (U-sko for drager)',
      dimension: '98 mm',
      unit: 'stk',
      netQuantity: numPilars,
      wasteFactor: 0,
      grossQuantity: numPilars,
      defaultUnitPriceNok: 165,
    });
  } else {
    const ringPerimeterM = (lengthMm * 2 + widthMm * 2) / 1000;
    const concreteM3 = isConcreteSlab
      ? Math.round((ringPerimeterM * 0.18 * 0.3 + footprintAreaM2 * 0.1) * 10) / 10
      : Math.round((ringPerimeterM * 0.2 * 0.45 + footprintAreaM2 * 0.1) * 10) / 10;
    materials.push({
      id: 'mat-ringmur-betong',
      group: 'Fundament',
      name: isConcreteSlab ? 'Ferdigbetong B30 til ringmur og støpt gulvplate (100 mm)' : 'Ferdigbetong B30 til ringmur og såle',
      dimension: 'B30 M60',
      unit: 'm³',
      netQuantity: concreteM3,
      wasteFactor: 0.05,
      grossQuantity: Math.ceil(concreteM3 * 1.05 * 10) / 10,
      defaultUnitPriceNok: 2350,
    });
    materials.push({
      id: 'mat-eps',
      group: 'Fundament',
      name: isConcreteSlab ? 'EPS S80 markisolasjon (200 mm) og kantelement' : 'EPS S80 markisolasjon og ringmurelementer',
      dimension: isConcreteSlab ? '200 mm' : '100 mm',
      unit: 'm²',
      netQuantity: Math.round(footprintAreaM2 * 10) / 10,
      wasteFactor: 0.08,
      grossQuantity: Math.ceil(footprintAreaM2 * 1.08),
      defaultUnitPriceNok: isConcreteSlab ? 295 : 189,
    });
    if (isConcreteSlab) {
      materials.push({
        id: 'mat-pukk',
        group: 'Fundament',
        name: 'Kapillærbrytende pukk (8–16 mm) og armeringsnett K131',
        dimension: '100 mm + K131',
        unit: 'm²',
        netQuantity: Math.round(footprintAreaM2 * 10) / 10,
        wasteFactor: 0.08,
        grossQuantity: Math.ceil(footprintAreaM2 * 1.08),
        defaultUnitPriceNok: 145,
      });
    }
  }

  // Konstruksjonsvirke
  if (lm48x98 > 0) {
    materials.push({
      id: 'mat-48x98',
      group: 'Konstruksjonsvirke',
      name: 'Konstruksjonsvirke C24 høvlet',
      dimension: '48x98 mm',
      unit: 'lm',
      netQuantity: Math.round(lm48x98 * 10) / 10,
      wasteFactor: 0.1,
      grossQuantity: Math.ceil(lm48x98 * 1.1),
      defaultUnitPriceNok: 42,
    });
  }
  if (lm48x148 > 0) {
    materials.push({
      id: 'mat-48x148',
      group: 'Konstruksjonsvirke',
      name: 'Konstruksjonsvirke C24 høvlet',
      dimension: '48x148 mm',
      unit: 'lm',
      netQuantity: Math.round(lm48x148 * 10) / 10,
      wasteFactor: 0.1,
      grossQuantity: Math.ceil(lm48x148 * 1.1),
      defaultUnitPriceNok: 64,
    });
  }
  if (lm48x198 > 0) {
    materials.push({
      id: 'mat-48x198',
      group: 'Konstruksjonsvirke',
      name: 'Konstruksjonsvirke C24 / Bjelkelag',
      dimension: '48x198 mm',
      unit: 'lm',
      netQuantity: Math.round(lm48x198 * 10) / 10,
      wasteFactor: 0.1,
      grossQuantity: Math.ceil(lm48x198 * 1.1),
      defaultUnitPriceNok: 89,
    });
  }
  if (lm48x223 > 0) {
    materials.push({
      id: 'mat-48x223',
      group: 'Konstruksjonsvirke',
      name: 'Konstruksjonsvirke C24 (223 mm)',
      dimension: '48x223 mm',
      unit: 'lm',
      netQuantity: Math.round(lm48x223 * 10) / 10,
      wasteFactor: 0.1,
      grossQuantity: Math.ceil(lm48x223 * 1.1),
      defaultUnitPriceNok: 112,
    });
  }
  if (roofStructureType === 'takstoler') {
    materials.push({
      id: 'mat-takstoler',
      group: 'Konstruksjonsvirke',
      name:
        roofType === 'saltak'
          ? 'Prefabrikkerte takstoler (W-takstol)'
          : 'Prefabrikkerte pulttakstoler (fagverk)',
      dimension: `Spenn ${widthMm} mm · ${roofAngleDeg}°`,
      unit: 'stk',
      netQuantity: rafterXPositionsMm.length,
      wasteFactor: 0,
      grossQuantity: rafterXPositionsMm.length,
      defaultUnitPriceNok: Math.round(980 + (widthMm / 1000) * 340 + (roofType === 'saltak' ? 220 : 120)),
    });
  }

  // Plater, duk & isolasjon
  if (isConcreteSlab) {
    materials.push({
      id: 'mat-radonsperre',
      group: 'Plater, duk & isolasjon',
      name: 'Radonsperre / fuktsperre (0,20 mm PE-duk)',
      dimension: '0,20 mm',
      unit: 'm²',
      netQuantity: Math.round(footprintAreaM2 * 10) / 10,
      wasteFactor: 0.12,
      grossQuantity: Math.ceil(footprintAreaM2 * 1.12),
      defaultUnitPriceNok: 38,
    });
  } else if (floorType === 'insulated') {
    if (effectiveDeckMaterial === 'gulvspon') {
      const sheetArea = 1.44; // 600x2400 mm gulvspon
      const netSheets = Math.ceil(footprintAreaM2 / sheetArea);
      materials.push({
        id: 'mat-gulvspon',
        group: 'Plater, duk & isolasjon',
        name: 'Gulvsponplater 22 mm standard (600x2400 mm)',
        dimension: '22x600x2400',
        unit: 'stk',
        netQuantity: netSheets,
        wasteFactor: 0.1,
        grossQuantity: Math.ceil(netSheets * 1.1),
        defaultUnitPriceNok: 229,
      });
    } else {
      const boardLm = Math.round((footprintAreaM2 / 0.112) * 10) / 10;
      materials.push({
        id: 'mat-tregulv',
        group: 'Plater, duk & isolasjon',
        name: 'Furu heltregulv (not & fjær)',
        dimension: '21x120 mm',
        unit: 'lm',
        netQuantity: boardLm,
        wasteFactor: 0.1,
        grossQuantity: Math.ceil(boardLm * 1.1),
        defaultUnitPriceNok: 49,
      });
    }
    materials.push({
      id: 'mat-gulv-isol',
      group: 'Plater, duk & isolasjon',
      name: `Gulvisolasjon mineralull (${joistHeightMm} mm)`,
      dimension: `${joistHeightMm} mm`,
      unit: 'm²',
      netQuantity: Math.round(footprintAreaM2 * 10) / 10,
      wasteFactor: 0.05,
      grossQuantity: Math.ceil(footprintAreaM2 * 1.05),
      defaultUnitPriceNok: floorJoistDim === '48x223' ? 195 : floorJoistDim === '48x198' ? 168 : 132,
    });
    materials.push({
      id: 'mat-stubbeloft',
      group: 'Plater, duk & isolasjon',
      name:
        floorSubfloorType === 'asfaltplate'
          ? 'Asfalt vindtettplate 12 mm (stubbeloft)'
          : floorSubfloorType === 'vindsperreduk'
            ? 'Diffusjonsåpen vindsperreduk under bjelkelag'
            : 'Impregnerte stubbeloftsbord 19×98 + vindsperreduk',
      dimension:
        floorSubfloorType === 'asfaltplate'
          ? '12 mm'
          : floorSubfloorType === 'vindsperreduk'
            ? 'Rull 1,5 m'
            : '19x98 mm',
      unit: 'm²',
      netQuantity: Math.round(footprintAreaM2 * 10) / 10,
      wasteFactor: 0.08,
      grossQuantity: Math.ceil(footprintAreaM2 * 1.08),
      defaultUnitPriceNok: floorSubfloorType === 'impregnert_bord' ? 175 : floorSubfloorType === 'asfaltplate' ? 96 : 48,
    });
    materials.push({
      id: 'mat-gulv-dampsperre',
      group: 'Plater, duk & isolasjon',
      name: 'Dampsperre PE-folie 0,15 mm (varm side gulv)',
      dimension: '0,15 mm',
      unit: 'm²',
      netQuantity: Math.round(footprintAreaM2 * 10) / 10,
      wasteFactor: 0.12,
      grossQuantity: Math.ceil(footprintAreaM2 * 1.12),
      defaultUnitPriceNok: 24,
    });
  } else {
    if (effectiveDeckMaterial === 'tregulv') {
      const boardLm = Math.round((footprintAreaM2 / 0.114) * 10) / 10;
      materials.push({
        id: 'mat-tregulv',
        group: 'Plater, duk & isolasjon',
        name: 'Høvlede gulvbord (tett tregulv)',
        dimension: '21x120 mm',
        unit: 'lm',
        netQuantity: boardLm,
        wasteFactor: 0.1,
        grossQuantity: Math.ceil(boardLm * 1.1),
        defaultUnitPriceNok: 44,
      });
    } else {
      // Uninsulated terrace/floor boards 28x120
      const boardLm = Math.round((footprintAreaM2 / 0.125) * 10) / 10;
      materials.push({
        id: 'mat-terrassebord',
        group: 'Plater, duk & isolasjon',
        name: 'Trykkimpregnerte gulvbord / terrassebord',
        dimension: '28x120 mm',
        unit: 'lm',
        netQuantity: boardLm,
        wasteFactor: 0.1,
        grossQuantity: Math.ceil(boardLm * 1.1),
        defaultUnitPriceNok: 36,
      });
    }
  }

  // Vindsperre vegg
  materials.push({
    id: 'mat-vindsperre',
    group: 'Plater, duk & isolasjon',
    name: 'Vindsperreplater / vindtett duk yttervegger',
    dimension: '12 mm / duk',
    unit: 'm²',
    netQuantity: Math.round(netWallAreaM2 * 10) / 10,
    wasteFactor: 0.1,
    grossQuantity: Math.ceil(netWallAreaM2 * 1.1),
    defaultUnitPriceNok: 79,
  });

  // Undertak (rupanel 18x120)
  materials.push({
    id: 'mat-undertak',
    group: 'Plater, duk & isolasjon',
    name: 'Undertak rupanel 18x120 mm + underlagspapp',
    dimension: '18x120 mm',
    unit: 'm²',
    netQuantity: Math.round(roofSurfaceAreaM2 * 10) / 10,
    wasteFactor: 0.1,
    grossQuantity: Math.ceil(roofSurfaceAreaM2 * 1.1),
    defaultUnitPriceNok: 235,
  });

  // Kledning & lekter (beregnet etter valgt kledningsprofil og bordbredde)
  const effWidth = claddingWidthMm || 148;
  let claddingLmPerM2 = 7.8;
  let claddingName = 'Ytterkledning (grunnet)';
  let claddingDim = `19x${effWidth} mm`;
  let claddingPrice = Math.round(32 + (effWidth / 148) * 14);
  let extraBattenLm = 0;

  if (claddingProfile === 'tommermann') {
    const overW = effWidth <= 123 ? 73 : 98;
    const pitch = effWidth + 42;
    claddingLmPerM2 = 2000 / pitch;
    claddingName = 'Stående tømmermannskledning (under + overligger)';
    claddingDim = `19x${effWidth} / 19x${overW}`;
    claddingPrice = Math.round(28 + (effWidth / 148) * 13);
  } else if (claddingProfile === 'lavepanel') {
    const pitch = effWidth + 12;
    claddingLmPerM2 = 1000 / pitch;
    extraBattenLm = Math.round(netWallAreaM2 * (1000 / pitch) * 10) / 10;
    claddingName = 'Stående låvepanel (kledningsbord + 23x48 dekklekt)';
    claddingDim = `19x${effWidth} + 23x48`;
  } else if (claddingProfile === 'dobbelfals_staende') {
    claddingLmPerM2 = 1000 / Math.max(60, effWidth - 18);
    claddingName = 'Stående dobbelfals kledning med skyggefuge';
  } else if (claddingProfile === 'spile_staende') {
    claddingLmPerM2 = 1000 / (effWidth + 16);
    claddingName = 'Stående spilekledning med luftespalte';
    claddingDim = `21x${effWidth} mm`;
    claddingPrice = Math.round(36 + (effWidth / 148) * 14);
  } else if (claddingProfile === 'vestlandspanel') {
    claddingLmPerM2 = 1000 / Math.max(60, effWidth - 25);
    claddingName = 'Vestlandspanel / liggende skråkledning';
  } else if (claddingProfile === 'funkis_liggende') {
    claddingLmPerM2 = 1000 / (effWidth + 10);
    claddingName = 'Liggende funkis / rettkant med skyggefuge';
  } else {
    claddingLmPerM2 = 1000 / Math.max(60, effWidth - 18);
    claddingName = 'Liggende dobbelfals ytterkledning (grunnet)';
  }

  const netCladdingLm = Math.round(netWallAreaM2 * claddingLmPerM2 * 10) / 10;
  materials.push({
    id: 'mat-kledning',
    group: 'Kledning & lekter',
    name: claddingName,
    dimension: claddingDim,
    unit: 'lm',
    netQuantity: netCladdingLm,
    wasteFactor: 0.12,
    grossQuantity: Math.ceil(netCladdingLm * 1.12),
    defaultUnitPriceNok: claddingPrice,
  });

  const total23x48Lm = Math.round((lm23x48 + extraBattenLm) * 10) / 10;
  materials.push({
    id: 'mat-23x48',
    group: 'Kledning & lekter',
    name: extraBattenLm > 0 ? 'Sløyfer, utlekting og dekklekter' : 'Sløyfer og utlekting',
    dimension: '23x48 mm',
    unit: 'lm',
    netQuantity: total23x48Lm,
    wasteFactor: 0.1,
    grossQuantity: Math.ceil(total23x48Lm * 1.1),
    defaultUnitPriceNok: 16,
  });

  materials.push({
    id: 'mat-30x48',
    group: 'Kledning & lekter',
    name: 'Taklekter impregnert',
    dimension: '30x48 mm',
    unit: 'lm',
    netQuantity: Math.round(lm30x48 * 10) / 10,
    wasteFactor: 0.1,
    grossQuantity: Math.ceil(lm30x48 * 1.1),
    defaultUnitPriceNok: 21,
  });

  materials.push({
    id: 'mat-vindskier-israft',
    group: 'Kledning & lekter',
    name: 'Vindskier og israftbord (grunnet)',
    dimension: '22x148 mm',
    unit: 'lm',
    netQuantity: Math.round(lm22x148 * 10) / 10,
    wasteFactor: 0.1,
    grossQuantity: Math.ceil(lm22x148 * 1.1),
    defaultUnitPriceNok: 54,
  });

  const activeTrimStyle = config.trimStyle ?? 'klassisk';
  const activeSillStyle = config.sillStyle ?? 'tre_beslag';
  const trimLmPerOpening =
    activeTrimStyle === 'listefri'
      ? 2.6 // utvendig smyg
      : activeTrimStyle === 'enkel'
        ? 4.2
        : activeTrimStyle === 'sveitser'
          ? 6.4
          : 5.1; // klassisk
  const trimDimLabel =
    activeTrimStyle === 'enkel'
      ? '22x73 mm'
      : activeTrimStyle === 'listefri'
        ? '16x73 smyg'
        : '22x95 / 22x98 mm';

  materials.push({
    id: 'mat-vannbord',
    group: 'Kledning & lekter',
    name:
      activeTrimStyle === 'listefri'
        ? 'Vannbord og utvendig smyg'
        : `Vannbord og omramming (${
            activeTrimStyle === 'sveitser'
              ? 'sveitser'
              : activeTrimStyle === 'enkel'
                ? 'enkel rettkant'
                : 'klassisk'
          })`,
    dimension: trimDimLabel,
    unit: 'lm',
    netQuantity: Math.round((lm22x98 + openings.length * trimLmPerOpening) * 10) / 10,
    wasteFactor: 0.1,
    grossQuantity: Math.ceil((lm22x98 + openings.length * trimLmPerOpening) * 1.1),
    defaultUnitPriceNok: activeTrimStyle === 'sveitser' ? 46 : 39,
  });

  materials.push({
    id: 'mat-museband',
    group: 'Kledning & lekter',
    name: 'Musebånd (ventilert musesperre, galv. stål)',
    dimension: '30x42 mm (1,25 m)',
    unit: 'lm',
    netQuantity: musebandLm,
    wasteFactor: 0.1,
    grossQuantity: Math.ceil(musebandLm * 1.1),
    defaultUnitPriceNok: 42,
  });

  if (lm19x98Soffit > 0) {
    materials.push({
      id: 'mat-raftekledning',
      group: 'Kledning & lekter',
      name:
        eaveEnclosure === 'closed_white'
          ? 'Underkledning takfot / gavlutstikk (hvitmalt)'
          : 'Underkledning takfot / gavlutstikk (kledningsfarge)',
      dimension: '19x98 mm',
      unit: 'lm',
      netQuantity: Math.round(lm19x98Soffit * 10) / 10,
      wasteFactor: 0.12,
      grossQuantity: Math.ceil(lm19x98Soffit * 1.12),
      defaultUnitPriceNok: 36,
    });
  }

  // Taktekking & beslag
  const roofLabelMap = {
    takstein: { name: 'Betongtakstein dobbeltkrum inkl. mønepanne', price: 295 },
    shingel: { name: 'Takshingel sort skifer inkl. mønestein', price: 215 },
    metallplater: { name: 'Stålplatetak (takpanneprofil) inkl. mønebeslag', price: 325 },
  };
  const roofInfo = roofLabelMap[roofingMaterial];
  materials.push({
    id: 'mat-taktekking',
    group: 'Taktekking & beslag',
    name: roofInfo.name,
    dimension: `${roofAngleDeg}° takfall`,
    unit: 'm²',
    netQuantity: Math.round(roofSurfaceAreaM2 * 10) / 10,
    wasteFactor: 0.08,
    grossQuantity: Math.ceil(roofSurfaceAreaM2 * 1.08),
    defaultUnitPriceNok: roofInfo.price,
  });

  const windowSillFlashLm = openings.reduce(
    (s, o) => s + ((o.widthMm + (o.type === 'window' ? 500 : 250)) / 1000),
    0,
  );
  const beslagLm = Math.round(
    ((totalRoofLengthMm * (roofType === 'saltak' ? 3 : 2)) / 1000 + windowSillFlashLm) * 10,
  ) / 10;
  materials.push({
    id: 'mat-beslag',
    group: 'Taktekking & beslag',
    name:
      activeSillStyle === 'metall'
        ? 'Takfot-, vindski- og metallvannbrettbeslag'
        : 'Takfot-, vindski- og topp-/vannbrettbeslag (stål)',
    dimension: '2,0 m lengder',
    unit: 'lm',
    netQuantity: beslagLm,
    wasteFactor: 0.05,
    grossQuantity: Math.ceil(beslagLm * 1.05),
    defaultUnitPriceNok: activeSillStyle === 'metall' ? 128 : 115,
  });

  // Dører og vinduer
  const doors = openings.filter((o) => o.type === 'door');
  const windows = openings.filter((o) => o.type === 'window');

  if (doors.length > 0) {
    doors.forEach((d, idx) => {
      materials.push({
        id: `mat-door-${d.id}`,
        group: 'Dører & vinduer',
        name: `Ytterdør / boddør komplett med karm (#${idx + 1})`,
        dimension: `${d.widthMm}x${d.heightMm} mm`,
        unit: 'stk',
        netQuantity: 1,
        wasteFactor: 0,
        grossQuantity: 1,
        defaultUnitPriceNok: d.widthMm >= 1100 ? 8400 : 5900,
      });
    });
  }

  if (windows.length > 0) {
    windows.forEach((w, idx) => {
      materials.push({
        id: `mat-window-${w.id}`,
        group: 'Dører & vinduer',
        name: `2-lags energivindu med karm (#${idx + 1})`,
        dimension: `${w.widthMm}x${w.heightMm} mm`,
        unit: 'stk',
        netQuantity: 1,
        wasteFactor: 0,
        grossQuantity: 1,
        defaultUnitPriceNok: w.widthMm * w.heightMm > 1_200_000 ? 4850 : 3490,
      });
    });
  }

  // Festemidler
  materials.push({
    id: 'mat-festemidler',
    group: 'Konstruksjonsvirke',
    name: 'Bygningsbeslag, spiker, skruer og vinkeljern (estimat)',
    dimension: 'Div. A4/Elz',
    unit: 'pk',
    netQuantity: Math.max(2, Math.ceil(footprintAreaM2 / 6)),
    wasteFactor: 0,
    grossQuantity: Math.max(2, Math.ceil(footprintAreaM2 / 6)),
    defaultUnitPriceNok: 690,
  });

  return {
    geometry,
    cutList,
    materials,
  };
}
