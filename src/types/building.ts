export type FoundationType = 'pilars' | 'ringmur';
export type FloorJoistDim = '48x148' | '48x198' | '48x223';
export type FloorType = 'insulated' | 'uninsulated' | 'concrete_slab';
export type FloorSubfloorType = 'asfaltplate' | 'vindsperreduk' | 'impregnert_bord';
export type FloorDeckMaterial = 'gulvspon' | 'tregulv' | 'terrassebord';
export type FloorJoistSpacing = 600 | 400;
export type StudDim = '48x98' | '48x148';
export type CladdingType = 'horizontal' | 'vertical';
export type CladdingProfile =
  | 'tommermann'
  | 'lavepanel'
  | 'dobbelfals_staende'
  | 'spile_staende'
  | 'dobbelfals_liggende'
  | 'vestlandspanel'
  | 'funkis_liggende';
export type CladdingWidthMm = 98 | 123 | 148 | 173 | 198;
export type RoofType = 'saltak' | 'pulttak';
export type RoofStructureType = 'taksperrer' | 'takstoler';
export type RidgeBeamExtension = 'wall' | 'overhang';
export type RafterDim = '48x148' | '48x198' | '48x223';
export type RoofingMaterial = 'takstein' | 'shingel' | 'metallplater';
export type EaveEnclosure = 'open' | 'closed_white' | 'closed_cladding';
export type WindowTrimStyle = 'enkel' | 'klassisk' | 'sveitser' | 'listefri';
export type SillStyle = 'tre_beslag' | 'metall';

export type WallSide = 'south' | 'north' | 'east' | 'west';
export type OpeningType = 'door' | 'window';

export interface Opening {
  id: string;
  wall: WallSide;
  type: OpeningType;
  /** Distance from left edge of that wall (looking from outside) to opening left edge, in mm */
  offsetMm: number;
  widthMm: number;
  heightMm: number;
  /** Height from floor surface to sill bottom in mm (0 for doors) */
  sillHeightMm: number;
}

export interface LayerVisibility {
  fundament: boolean;
  gulvBjelkelag: boolean;
  gulvTetting: boolean;
  gulvDekke: boolean;
  reisverk: boolean;
  vindsperre: boolean;
  lekting: boolean;
  kledning: boolean;
  detaljer: boolean;
}

export interface BuildingConfig {
  // Hovedmål
  lengthMm: number;
  widthMm: number;
  wallHeightMm: number;

  // Fundament og gulv
  foundationType: FoundationType;
  pillarSpacingMm: number;
  floorJoistDim: FloorJoistDim;
  floorJoistSpacingMm?: FloorJoistSpacing;
  floorType: FloorType;
  floorSubfloorType?: FloorSubfloorType;
  floorDeckMaterial?: FloorDeckMaterial;

  // Vegger
  studDim: StudDim;
  claddingType: CladdingType;
  claddingProfile: CladdingProfile;
  claddingWidthMm: CladdingWidthMm;

  // Tak
  roofType: RoofType;
  roofStructureType: RoofStructureType;
  ridgeBeamExtension: RidgeBeamExtension;
  roofAngleDeg: number;
  gableOverhangMm: number;
  eaveOverhangMm: number;
  rafterDim: RafterDim;
  roofingMaterial: RoofingMaterial;
  eaveEnclosure: EaveEnclosure;

  // Dører, vinduer og omramming
  trimStyle?: WindowTrimStyle;
  sillStyle?: SillStyle;
  openings: Opening[];
}

export interface StudMember {
  xMm: number; // position along wall length (0 .. wallLen)
  yStartMm: number; // relative to floorTop
  heightMm: number;
  widthMm: number;
  role: 'stud' | 'king' | 'jack' | 'cripple' | 'corner';
}

export interface HorizontalWallMember {
  xStartMm: number;
  lengthMm: number;
  yStartMm: number;
  heightMm: number;
  role: 'bunnsvill' | 'toppsvill' | 'overligger' | 'losholt';
}

export interface WallFrameLayout {
  side: WallSide;
  wallLengthMm: number;
  studDepthMm: number;
  verticalMembers: StudMember[];
  horizontalMembers: HorizontalWallMember[];
  openings: Opening[];
}

export interface PillarPoint {
  xMm: number; // relative to building center (-length/2 .. +length/2)
  zMm: number; // relative to building center (-width/2 .. +width/2)
}

export interface DerivedGeometry {
  // Elevations from ground (y = 0)
  foundationTopY: number;
  bearerBottomY: number;
  bearerTopY: number;
  bearerHeightMm: number;
  joistHeightMm: number;
  joistBottomY: number;
  joistTopY: number;
  floorDeckThicknessMm: number;
  floorTopY: number;
  studDepthMm: number;
  wallTopY: number;
  rafterHeightMm: number;

  // Roof geometry
  ridgeHeightAboveWallMm: number;
  ridgeTopY: number;
  totalHeightMm: number;
  roofSlopeAngleRad: number;
  rafterHorizontalSpanMm: number; // horizontal run of one rafter from ridge/high to eave tip
  rafterLengthMm: number; // total physical cut length of a rafter
  roofSurfaceAreaM2: number; // total area of roof plane(s) including overhangs

  // Areas
  footprintAreaM2: number; // BYA
  internalAreaM2: number; // BRA

  // Structural grids
  pillarGrid: PillarPoint[];
  bearerZPositionsMm: number[]; // Z positions of longitudinal bearers
  joistXPositionsMm: number[]; // X positions of floor joists (CC 600)
  rafterXPositionsMm: number[]; // X positions of rafters (CC 600)
  wallLayouts: Record<WallSide, WallFrameLayout>;
}

export interface CutListItem {
  id: string;
  category: 'Gulv' | 'Vegg' | 'Tak' | 'Kledning & Detalj';
  dimension: string;
  description: string;
  lengthMm: number;
  quantity: number;
  totalLinearMeters: number;
  note?: string;
}

export interface MaterialRow {
  id: string;
  group: 'Fundament' | 'Konstruksjonsvirke' | 'Plater, duk & isolasjon' | 'Kledning & lekter' | 'Taktekking & beslag' | 'Dører & vinduer';
  name: string;
  dimension: string;
  unit: 'lm' | 'stk' | 'm²' | 'm³' | 'pk';
  netQuantity: number;
  wasteFactor: number; // e.g. 0.10 = 10%
  grossQuantity: number;
  defaultUnitPriceNok: number;
}

export interface CalculationResult {
  geometry: DerivedGeometry;
  cutList: CutListItem[];
  materials: MaterialRow[];
}

export type ViewportTab = '3d' | '2d' | 'materials' | 'pricing';
export type DrawingSubTab = 'plan' | 'bjelkelag' | 'stenderverk' | 'taksperrer' | 'fasader' | 'snitt';
export type PriceQualityTier = 'budsjett' | 'standard' | 'premium';
