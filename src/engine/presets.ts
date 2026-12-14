import {
  BuildingConfig,
  CladdingProfile,
  CladdingType,
  FloorDeckMaterial,
  FloorSubfloorType,
  LayerVisibility,
  SillStyle,
  WindowTrimStyle,
} from '../types/building';

export const DEFAULT_LAYERS: LayerVisibility = {
  fundament: true,
  gulvBjelkelag: true,
  gulvTetting: true,
  gulvDekke: true,
  reisverk: true,
  vindsperre: true,
  lekting: true,
  kledning: true,
  detaljer: true,
};

export const FLOOR_SUBFLOOR_TYPES: Array<{
  id: FloorSubfloorType;
  label: string;
  description: string;
}> = [
  {
    id: 'asfaltplate',
    label: '12 mm asfaltplate + støtte-lekter',
    description: 'Tradisjonell norsk løsning med 23×48 mm lekter langs bjelker',
  },
  {
    id: 'vindsperreduk',
    label: 'Vindsperreduk + spikerslag under',
    description: 'Diffusjonsåpen duk stiftet under bjelkelag med 23×48 mm lekter',
  },
  {
    id: 'impregnert_bord',
    label: 'Impregnerte stubbeloftsbord (19×98)',
    description: 'Ekstra solid hytte-/fjellstandard med lekter og duk',
  },
];

export const FLOOR_DECK_MATERIALS: Array<{
  id: FloorDeckMaterial;
  label: string;
  forTypes: Array<'insulated' | 'uninsulated'>;
}> = [
  { id: 'gulvspon', label: '22 mm gulvsponplater', forTypes: ['insulated'] },
  { id: 'tregulv', label: '21×120 furu gulvbord', forTypes: ['insulated', 'uninsulated'] },
  { id: 'terrassebord', label: '28×120 imp. terrassebord', forTypes: ['uninsulated'] },
];

export const TRIM_STYLES: Array<{
  id: WindowTrimStyle;
  label: string;
  description: string;
}> = [
  {
    id: 'enkel',
    label: 'Enkel rettkant',
    description: '22×73 mm rette lister med skråstilt vannbrett og toppbeslag',
  },
  {
    id: 'klassisk',
    label: 'Klassisk med knekter',
    description: '22×95 mm sidelister, bredt overstykke med ører og vannbrett',
  },
  {
    id: 'sveitser',
    label: 'Sveitser / herskapelig',
    description: 'Profilerte sidelister, høy krone, knekter og understykke',
  },
  {
    id: 'listefri',
    label: 'Listefri (funkis)',
    description: 'Ren innfelt smyg uten utvendige lister, kun beslag og vannbrett',
  },
];

export const SILL_STYLES: Array<{
  id: SillStyle;
  label: string;
}> = [
  { id: 'tre_beslag', label: 'Trevannbrett + beslag' },
  { id: 'metall', label: 'Metallbeslag (slankt)' },
];

export const CLADDING_PROFILES: Array<{
  id: CladdingProfile;
  type: CladdingType;
  label: string;
  description: string;
}> = [
  {
    id: 'tommermann',
    type: 'vertical',
    label: 'Tømmermannskledning',
    description: 'Tradisjonell stående over- og underligger',
  },
  {
    id: 'lavepanel',
    type: 'vertical',
    label: 'Låvepanel (bord + lekt)',
    description: 'Stående kledningsbord med 23×48 mm dekklekt',
  },
  {
    id: 'dobbelfals_staende',
    type: 'vertical',
    label: 'Stående dobbelfals',
    description: 'Moderne stående bord med tydelig skyggefuge',
  },
  {
    id: 'spile_staende',
    type: 'vertical',
    label: 'Stående spilekledning',
    description: 'Smale spiler med åpen spalte mot vindsperre',
  },
  {
    id: 'dobbelfals_liggende',
    type: 'horizontal',
    label: 'Liggende dobbelfals',
    description: 'Klassisk liggende bord med skarp skyggespor',
  },
  {
    id: 'vestlandspanel',
    type: 'horizontal',
    label: 'Vestlandspanel (skrå)',
    description: 'Overlappende skråstilte bord (supanel)',
  },
  {
    id: 'funkis_liggende',
    type: 'horizontal',
    label: 'Liggende funkis / rettkant',
    description: 'Rene horisontale bord med 10 mm skyggefuge',
  },
];

export const BUILDING_PRESETS: Array<{
  id: string;
  label: string;
  subtitle: string;
  config: BuildingConfig;
}> = [
  {
    id: 'anneks-24',
    label: 'Anneks 24 m²',
    subtitle: 'Isolert · Saltak 22°',
    config: {
      lengthMm: 6000,
      widthMm: 4000,
      wallHeightMm: 2400,
      foundationType: 'pilars',
      pillarSpacingMm: 1800,
      floorJoistDim: '48x198',
      floorJoistSpacingMm: 600,
      floorType: 'insulated',
      floorSubfloorType: 'asfaltplate',
      floorDeckMaterial: 'gulvspon',
      studDim: '48x148',
      claddingType: 'vertical',
      claddingProfile: 'tommermann',
      claddingWidthMm: 148,
      roofType: 'saltak',
      roofStructureType: 'taksperrer',
      ridgeBeamExtension: 'overhang',
      roofAngleDeg: 22,
      gableOverhangMm: 400,
      eaveOverhangMm: 400,
      rafterDim: '48x198',
      roofingMaterial: 'takstein',
      eaveEnclosure: 'closed_white',
      trimStyle: 'klassisk',
      sillStyle: 'tre_beslag',
      openings: [
        {
          id: 'op-1',
          wall: 'south',
          type: 'door',
          offsetMm: 900,
          widthMm: 1000,
          heightMm: 2100,
          sillHeightMm: 0,
        },
        {
          id: 'op-2',
          wall: 'south',
          type: 'window',
          offsetMm: 2600,
          widthMm: 1400,
          heightMm: 1200,
          sillHeightMm: 850,
        },
        {
          id: 'op-3',
          wall: 'east',
          type: 'window',
          offsetMm: 1400,
          widthMm: 1200,
          heightMm: 1200,
          sillHeightMm: 850,
        },
      ],
    },
  },
  {
    id: 'bod-15',
    label: 'Redskapsbod 15 m²',
    subtitle: 'Uisolert · Saltak 18°',
    config: {
      lengthMm: 5000,
      widthMm: 3000,
      wallHeightMm: 2200,
      foundationType: 'pilars',
      pillarSpacingMm: 1600,
      floorJoistDim: '48x148',
      floorJoistSpacingMm: 600,
      floorType: 'uninsulated',
      floorSubfloorType: 'vindsperreduk',
      floorDeckMaterial: 'terrassebord',
      studDim: '48x98',
      claddingType: 'horizontal',
      claddingProfile: 'dobbelfals_liggende',
      claddingWidthMm: 148,
      roofType: 'saltak',
      roofStructureType: 'taksperrer',
      ridgeBeamExtension: 'wall',
      roofAngleDeg: 18,
      gableOverhangMm: 300,
      eaveOverhangMm: 350,
      rafterDim: '48x148',
      roofingMaterial: 'shingel',
      eaveEnclosure: 'open',
      trimStyle: 'enkel',
      sillStyle: 'tre_beslag',
      openings: [
        {
          id: 'op-b1',
          wall: 'south',
          type: 'door',
          offsetMm: 1700,
          widthMm: 1400,
          heightMm: 2000,
          sillHeightMm: 0,
        },
        {
          id: 'op-b2',
          wall: 'west',
          type: 'window',
          offsetMm: 1050,
          widthMm: 900,
          heightMm: 800,
          sillHeightMm: 1100,
        },
      ],
    },
  },
  {
    id: 'pulttak-30',
    label: 'Pulttak-hytte 30 m²',
    subtitle: 'Ringmur · Pulttak 10°',
    config: {
      lengthMm: 6600,
      widthMm: 4500,
      wallHeightMm: 2450,
      foundationType: 'ringmur',
      pillarSpacingMm: 1800,
      floorJoistDim: '48x198',
      floorJoistSpacingMm: 600,
      floorType: 'insulated',
      floorSubfloorType: 'asfaltplate',
      floorDeckMaterial: 'gulvspon',
      studDim: '48x148',
      claddingType: 'vertical',
      claddingProfile: 'dobbelfals_staende',
      claddingWidthMm: 148,
      roofType: 'pulttak',
      roofStructureType: 'taksperrer',
      ridgeBeamExtension: 'wall',
      roofAngleDeg: 10,
      gableOverhangMm: 450,
      eaveOverhangMm: 500,
      rafterDim: '48x223',
      roofingMaterial: 'metallplater',
      eaveEnclosure: 'closed_cladding',
      trimStyle: 'listefri',
      sillStyle: 'metall',
      openings: [
        {
          id: 'op-p1',
          wall: 'south',
          type: 'door',
          offsetMm: 800,
          widthMm: 1000,
          heightMm: 2100,
          sillHeightMm: 0,
        },
        {
          id: 'op-p2',
          wall: 'south',
          type: 'window',
          offsetMm: 2400,
          widthMm: 1800,
          heightMm: 1400,
          sillHeightMm: 650,
        },
        {
          id: 'op-p3',
          wall: 'south',
          type: 'window',
          offsetMm: 4700,
          widthMm: 1200,
          heightMm: 1400,
          sillHeightMm: 650,
        },
        {
          id: 'op-p4',
          wall: 'north',
          type: 'window',
          offsetMm: 2700,
          widthMm: 1200,
          heightMm: 800,
          sillHeightMm: 1250,
        },
      ],
    },
  },
];

export const WALL_LABELS: Record<'south' | 'north' | 'east' | 'west', string> = {
  south: 'Sør (Front)',
  north: 'Nord (Bak)',
  east: 'Øst (Høyre)',
  west: 'Vest (Venstre)',
};
