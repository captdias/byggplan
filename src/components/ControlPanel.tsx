import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Plus, Trash2 } from 'lucide-react';
import {
  BuildingConfig,
  CladdingProfile,
  CladdingType,
  CladdingWidthMm,
  EaveEnclosure,
  FloorDeckMaterial,
  FloorJoistDim,
  FloorJoistSpacing,
  FloorSubfloorType,
  FloorType,
  FoundationType,
  LayerVisibility,
  Opening,
  OpeningType,
  RafterDim,
  RidgeBeamExtension,
  RoofingMaterial,
  RoofStructureType,
  RoofType,
  SillStyle,
  StudDim,
  WallSide,
  WindowTrimStyle,
} from '../types/building';
import { clampOpeningToWall, getWallLength } from '../engine/calculations';
import {
  CLADDING_PROFILES,
  FLOOR_DECK_MATERIALS,
  FLOOR_SUBFLOOR_TYPES,
  SILL_STYLES,
  TRIM_STYLES,
  WALL_LABELS,
} from '../engine/presets';
import { CLADDING_FINISHES, CladdingFinishId } from '../three/textures';

interface ControlPanelProps {
  config: BuildingConfig;
  onChangeConfig: (updater: (prev: BuildingConfig) => BuildingConfig) => void;
  layers: LayerVisibility;
  onChangeLayers: (updater: (prev: LayerVisibility) => LayerVisibility) => void;
  claddingFinish: CladdingFinishId;
  onChangeCladdingFinish: (finish: CladdingFinishId) => void;
}

type SectionId = 'dimensions' | 'foundation' | 'walls' | 'roof' | 'openings' | 'layers';

const SliderField: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  onChange: (val: number) => void;
}> = ({ label, value, min, max, step, unit, onChange }) => (
  <div className="space-y-1.5">
    <div className="flex items-center justify-between text-xs">
      <span className="font-medium text-zinc-700">{label}</span>
      <span className="font-mono font-semibold text-zinc-950">
        {value} {unit}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full"
    />
  </div>
);

export const ControlPanel: React.FC<ControlPanelProps> = ({
  config,
  onChangeConfig,
  layers,
  onChangeLayers,
  claddingFinish,
  onChangeCladdingFinish,
}) => {
  const [openSections, setOpenSections] = useState<Record<SectionId, boolean>>({
    dimensions: true,
    foundation: false,
    walls: true,
    roof: true,
    openings: true,
    layers: true,
  });

  const activeCladdingProfile =
    CLADDING_PROFILES.find((p) => p.id === config.claddingProfile) ?? CLADDING_PROFILES[0];
  const claddingWidths: CladdingWidthMm[] = [98, 123, 148, 173, 198];

  const handleCladdingDirectionChange = (dir: CladdingType) => {
    onChangeConfig((prev) => {
      const currentProfileMeta = CLADDING_PROFILES.find((p) => p.id === prev.claddingProfile);
      const nextProfile: CladdingProfile =
        currentProfileMeta && currentProfileMeta.type === dir
          ? prev.claddingProfile
          : dir === 'vertical'
            ? 'tommermann'
            : 'dobbelfals_liggende';
      return {
        ...prev,
        claddingType: dir,
        claddingProfile: nextProfile,
      };
    });
  };

  const handleCladdingProfileChange = (profileId: CladdingProfile) => {
    const meta = CLADDING_PROFILES.find((p) => p.id === profileId);
    onChangeConfig((prev) => ({
      ...prev,
      claddingProfile: profileId,
      claddingType: meta ? meta.type : prev.claddingType,
    }));
  };

  const toggleSection = (id: SectionId) => {
    setOpenSections((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const addOpening = (type: OpeningType) => {
    const defaultWall: WallSide = 'south';
    const wallLen = getWallLength(config, defaultWall);
    const widthMm = type === 'door' ? 1000 : 1200;
    const heightMm = type === 'door' ? Math.min(2100, config.wallHeightMm - 250) : 1100;
    const sillHeightMm = type === 'door' ? 0 : 850;
    const raw: Opening = {
      id: `op-${Date.now()}`,
      wall: defaultWall,
      type,
      offsetMm: Math.max(200, Math.round((wallLen - widthMm) / 2)),
      widthMm,
      heightMm,
      sillHeightMm,
    };
    const sanitized = clampOpeningToWall(raw, wallLen, config.wallHeightMm);
    onChangeConfig((prev) => ({ ...prev, openings: [...prev.openings, sanitized] }));
  };

  const updateOpening = (id: string, patch: Partial<Opening>) => {
    onChangeConfig((prev) => ({
      ...prev,
      openings: prev.openings.map((o) => {
        if (o.id !== id) return o;
        const merged = { ...o, ...patch };
        if (patch.type === 'door') merged.sillHeightMm = 0;
        const wLen = getWallLength(prev, merged.wall);
        return clampOpeningToWall(merged, wLen, prev.wallHeightMm);
      }),
    }));
  };

  const removeOpening = (id: string) => {
    onChangeConfig((prev) => ({
      ...prev,
      openings: prev.openings.filter((o) => o.id !== id),
    }));
  };

  const SectionHeader: React.FC<{ id: SectionId; title: string; summary?: string }> = ({
    id,
    title,
    summary,
  }) => {
    const isOpen = openSections[id];
    return (
      <button
        type="button"
        onClick={() => toggleSection(id)}
        className="w-full flex items-center justify-between px-4 py-3 text-left bg-white hover:bg-zinc-50 transition-colors"
      >
        <div className="min-w-0">
          <div className="text-xs font-bold tracking-tight text-zinc-900">{title}</div>
          {!isOpen && summary && (
            <div className="text-[11px] text-zinc-500 truncate mt-0.5">{summary}</div>
          )}
        </div>
        {isOpen ? (
          <ChevronDown className="h-4 w-4 text-zinc-400 shrink-0" />
        ) : (
          <ChevronRight className="h-4 w-4 text-zinc-400 shrink-0" />
        )}
      </button>
    );
  };

  return (
    <aside className="flex-1 w-full min-h-0 bg-white overflow-y-auto divide-y divide-zinc-200">
      {/* 1. HOVEDMÅL */}
      <div>
        <SectionHeader
          id="dimensions"
          title="01. Hovedmål"
          summary={`${config.lengthMm} × ${config.widthMm} × ${config.wallHeightMm} mm`}
        />
        {openSections.dimensions && (
          <div className="px-4 pb-4 pt-1 space-y-3.5">
            <SliderField
              label="Lengde (langvegger)"
              value={config.lengthMm}
              min={2400}
              max={10800}
              step={100}
              unit="mm"
              onChange={(v) => onChangeConfig((p) => ({ ...p, lengthMm: v }))}
            />
            <SliderField
              label="Bredde (gavlvegger)"
              value={config.widthMm}
              min={2000}
              max={7200}
              step={100}
              unit="mm"
              onChange={(v) => onChangeConfig((p) => ({ ...p, widthMm: v }))}
            />
            <SliderField
              label="Innvendig vegghøyde"
              value={config.wallHeightMm}
              min={1900}
              max={3200}
              step={50}
              unit="mm"
              onChange={(v) => onChangeConfig((p) => ({ ...p, wallHeightMm: v }))}
            />
          </div>
        )}
      </div>

      {/* 2. FUNDAMENT OG GULV */}
      <div>
        <SectionHeader
          id="foundation"
          title="02. Fundament og gulv"
          summary={
            config.floorType === 'concrete_slab'
              ? 'Plate på mark · EPS + radonsperre'
              : `${config.foundationType === 'pilars' ? 'Søylesko' : 'Ringmur'} · ${config.floorJoistDim} CC ${config.floorJoistSpacingMm ?? 600}`
          }
        />
        {openSections.foundation && (
          <div className="px-4 pb-4 pt-1 space-y-3.5">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-700">
                Gulvkonstruksjon (Norsk standard)
              </label>
              <select
                value={config.floorType}
                onChange={(e) => {
                  const nextType = e.target.value as FloorType;
                  onChangeConfig((p) => {
                    const currentDeck =
                      p.floorDeckMaterial ?? (p.floorType === 'insulated' ? 'gulvspon' : 'terrassebord');
                    const nextDeck =
                      nextType === 'insulated' && currentDeck === 'terrassebord'
                        ? 'gulvspon'
                        : nextType === 'uninsulated' && currentDeck === 'gulvspon'
                          ? 'terrassebord'
                          : currentDeck;
                    return {
                      ...p,
                      floorType: nextType,
                      foundationType: nextType === 'concrete_slab' ? 'ringmur' : p.foundationType,
                      floorDeckMaterial: nextDeck,
                    };
                  });
                }}
                className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="insulated">Isolert trebjelkelag (stubbeloft + isolasjon + dampsperre)</option>
                <option value="uninsulated">Uisolert trebjelkelag (åpent tregulv / terrasse)</option>
                <option value="concrete_slab">Støpt plate på mark (pukk, 200 mm EPS, radonsperre)</option>
              </select>
            </div>

            {config.floorType !== 'concrete_slab' ? (
              <>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-zinc-700">Fundamenttype</label>
                  <select
                    value={config.foundationType}
                    onChange={(e) =>
                      onChangeConfig((p) => ({
                        ...p,
                        foundationType: e.target.value as FoundationType,
                      }))
                    }
                    className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="pilars">Betongpilarer / søylesko + dragere</option>
                    <option value="ringmur">Ventilert ringmur + svill 48×148</option>
                  </select>
                </div>

                {config.foundationType === 'pilars' && (
                  <SliderField
                    label="Maks pilaravstand (langs drager)"
                    value={config.pillarSpacingMm}
                    min={1200}
                    max={2400}
                    step={100}
                    unit="mm"
                    onChange={(v) => onChangeConfig((p) => ({ ...p, pillarSpacingMm: v }))}
                  />
                )}

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-700">Gulvbjelker (C24)</label>
                    <select
                      value={config.floorJoistDim}
                      onChange={(e) =>
                        onChangeConfig((p) => ({
                          ...p,
                          floorJoistDim: e.target.value as FloorJoistDim,
                        }))
                      }
                      className="w-full rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none"
                    >
                      <option value="48x148">48 × 148 mm</option>
                      <option value="48x198">48 × 198 mm</option>
                      <option value="48x223">48 × 223 mm</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-700">Senteravstand</label>
                    <select
                      value={config.floorJoistSpacingMm ?? 600}
                      onChange={(e) =>
                        onChangeConfig((p) => ({
                          ...p,
                          floorJoistSpacingMm: Number(e.target.value) as FloorJoistSpacing,
                        }))
                      }
                      className="w-full rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none"
                    >
                      <option value={600}>CC 600 mm</option>
                      <option value={400}>CC 400 mm (stivere)</option>
                    </select>
                  </div>
                </div>

                {config.floorType === 'insulated' && (
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-700">
                      Stubbeloft / vindsperre under bjelkelag
                    </label>
                    <select
                      value={config.floorSubfloorType ?? 'asfaltplate'}
                      onChange={(e) =>
                        onChangeConfig((p) => ({
                          ...p,
                          floorSubfloorType: e.target.value as FloorSubfloorType,
                        }))
                      }
                      className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none"
                    >
                      {FLOOR_SUBFLOOR_TYPES.map((sub) => (
                        <option key={sub.id} value={sub.id}>
                          {sub.label}
                        </option>
                      ))}
                    </select>
                    <p className="text-[11px] text-zinc-500">
                      {
                        FLOOR_SUBFLOOR_TYPES.find(
                          (s) => s.id === (config.floorSubfloorType ?? 'asfaltplate'),
                        )?.description
                      }
                    </p>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-zinc-700">Gulvdekke / overgulv</label>
                  <select
                    value={
                      config.floorDeckMaterial ??
                      (config.floorType === 'insulated' ? 'gulvspon' : 'terrassebord')
                    }
                    onChange={(e) =>
                      onChangeConfig((p) => ({
                        ...p,
                        floorDeckMaterial: e.target.value as FloorDeckMaterial,
                      }))
                    }
                    className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none"
                  >
                    {FLOOR_DECK_MATERIALS.filter((m) =>
                      m.forTypes.includes(config.floorType === 'insulated' ? 'insulated' : 'uninsulated'),
                    ).map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            ) : (
              <div className="rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2 text-[11px] text-zinc-700 space-y-1">
                <div className="font-semibold text-zinc-900">Oppbygging etter TEK17 / norsk praksis</div>
                <p>
                  L-kantelement / ringmur rundt kant, 100 mm kapillærbrytende pukk, 200 mm EPS markisolasjon,
                  godkjent radonsperre og 100 mm armert B30 betongplate.
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3. VEGGER */}
      <div>
        <SectionHeader
          id="walls"
          title="03. Vegger og kledning"
          summary={`${config.studDim} · ${activeCladdingProfile.label} ${config.claddingWidthMm} mm`}
        />
        {openSections.walls && (
          <div className="px-4 pb-4 pt-1 space-y-3.5">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-700">
                Stenderdimensjon (CC 600 mm + utveksling)
              </label>
              <select
                value={config.studDim}
                onChange={(e) =>
                  onChangeConfig((p) => ({ ...p, studDim: e.target.value as StudDim }))
                }
                className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="48x98">48 × 98 mm (standard bod / uisolert)</option>
                <option value="48x148">48 × 148 mm (isolert anneks / småhus)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-700">Kledningsretning</label>
              <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-zinc-100 p-1">
                {(
                  [
                    { id: 'vertical', label: 'Stående kledning' },
                    { id: 'horizontal', label: 'Liggende kledning' },
                  ] as const
                ).map((dir) => {
                  const active = config.claddingType === dir.id;
                  return (
                    <button
                      key={dir.id}
                      type="button"
                      onClick={() => handleCladdingDirectionChange(dir.id)}
                      className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'bg-white text-zinc-950 shadow-xs'
                          : 'text-zinc-600 hover:text-zinc-950'
                      }`}
                    >
                      {dir.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-700">
                Kledningsbord / profil
              </label>
              <div className="space-y-1.5">
                {CLADDING_PROFILES.filter((p) => p.type === config.claddingType).map((profile) => {
                  const selected = config.claddingProfile === profile.id;
                  return (
                    <button
                      key={profile.id}
                      type="button"
                      onClick={() => handleCladdingProfileChange(profile.id)}
                      className={`w-full text-left rounded-lg border px-2.5 py-2 transition-colors ${
                        selected
                          ? 'border-blue-700 bg-blue-50/70 text-zinc-950'
                          : 'border-zinc-200 bg-white hover:border-zinc-300 hover:bg-zinc-50 text-zinc-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold">{profile.label}</span>
                        {selected && (
                          <span className="h-2 w-2 rounded-full bg-blue-700 shrink-0" />
                        )}
                      </div>
                      <div className="text-[11px] text-zinc-500 mt-0.5">{profile.description}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-zinc-700">Bordbredde</span>
                <span className="font-mono font-semibold text-zinc-950">
                  19 × {config.claddingWidthMm} mm
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1">
                {claddingWidths.map((w) => {
                  const active = config.claddingWidthMm === w;
                  return (
                    <button
                      key={w}
                      type="button"
                      onClick={() => onChangeConfig((p) => ({ ...p, claddingWidthMm: w }))}
                      className={`rounded-md border py-1 text-[11px] font-mono font-medium transition-colors ${
                        active
                          ? 'border-blue-700 bg-blue-700 text-white'
                          : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                      }`}
                    >
                      {w}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-zinc-700">Farge på kledning</span>
                <span className="text-[11px] text-zinc-500">
                  {CLADDING_FINISHES[claddingFinish].label}
                </span>
              </div>
              <div className="flex items-center gap-2 pt-0.5">
                {(Object.keys(CLADDING_FINISHES) as CladdingFinishId[]).map((fid) => {
                  const item = CLADDING_FINISHES[fid];
                  const active = claddingFinish === fid;
                  return (
                    <button
                      key={fid}
                      type="button"
                      title={item.label}
                      onClick={() => onChangeCladdingFinish(fid)}
                      className={`w-6 h-6 rounded-full border transition-transform ${
                        active
                          ? 'ring-2 ring-blue-700 ring-offset-1 scale-110 border-zinc-900'
                          : 'border-zinc-400 hover:scale-105'
                      }`}
                      style={{ backgroundColor: item.swatch }}
                      aria-label={item.label}
                    />
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-700">
                Kledning under takfot / utstikk
              </label>
              <select
                value={config.eaveEnclosure}
                onChange={(e) =>
                  onChangeConfig((p) => ({
                    ...p,
                    eaveEnclosure: e.target.value as EaveEnclosure,
                  }))
                }
                className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="open">Åpen takfot (synlige taksperrer)</option>
                <option value="closed_white">Innkledd utstikk — Hvit (som israft/vindskier)</option>
                <option value="closed_cladding">Innkledd utstikk — Kledningsfarge</option>
              </select>
            </div>

            {!layers.kledning && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-900">
                <span>Kledningslaget er skjult i 3D og snitt.</span>
                <button
                  type="button"
                  onClick={() => onChangeLayers((prev) => ({ ...prev, kledning: true }))}
                  className="font-semibold text-blue-700 hover:underline whitespace-nowrap shrink-0"
                >
                  Vis kledning
                </button>
              </div>
            )}

            <p className="text-[11px] text-zinc-500 leading-relaxed">
              Bunnsvill, dobbel toppsvill og utveksling (sidestendere, overligger og losholt) beregnes automatisk.
            </p>
          </div>
        )}
      </div>

      {/* 4. TAK */}
      <div>
        <SectionHeader
          id="roof"
          title="04. Takkonstruksjon"
          summary={`${config.roofType === 'saltak' ? 'Saltak' : 'Pulttak'} ${config.roofAngleDeg}° · ${
            (config.roofStructureType ?? 'taksperrer') === 'takstoler' ? 'Takstoler' : 'Taksperrer'
          }`}
        />
        {openSections.roof && (
          <div className="px-4 pb-4 pt-1 space-y-3.5">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-700">Takkonstruksjon</label>
              <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-zinc-100 p-1">
                {(
                  [
                    { id: 'taksperrer', label: 'Taksperrer' },
                    { id: 'takstoler', label: 'Takstoler' },
                  ] as Array<{ id: RoofStructureType; label: string }>
                ).map((opt) => {
                  const active = (config.roofStructureType ?? 'taksperrer') === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        onChangeConfig((p) => ({ ...p, roofStructureType: opt.id }))
                      }
                      className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'bg-white text-zinc-950 shadow-xs'
                          : 'text-zinc-600 hover:text-zinc-950'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-700">Takform</label>
                <select
                  value={config.roofType}
                  onChange={(e) => {
                    const nextType = e.target.value as RoofType;
                    onChangeConfig((p) => ({
                      ...p,
                      roofType: nextType,
                      roofAngleDeg:
                        nextType === 'pulttak' && p.roofAngleDeg > 18
                          ? 10
                          : nextType === 'saltak' && p.roofAngleDeg < 14
                            ? 22
                            : p.roofAngleDeg,
                    }));
                  }}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="saltak">Saltak</option>
                  <option value="pulttak">Pulttak</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-700">
                  {(config.roofStructureType ?? 'taksperrer') === 'takstoler'
                    ? 'Overgurt (takstol)'
                    : 'Taksperrer'}
                </label>
                <select
                  value={config.rafterDim}
                  onChange={(e) =>
                    onChangeConfig((p) => ({ ...p, rafterDim: e.target.value as RafterDim }))
                  }
                  className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="48x148">48 × 148 mm</option>
                  <option value="48x198">48 × 198 mm</option>
                  <option value="48x223">48 × 223 mm</option>
                </select>
              </div>
            </div>

            {(config.roofStructureType ?? 'taksperrer') === 'taksperrer' &&
              config.roofType === 'saltak' && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-zinc-700">
                    Mønedrager (bæring i møne)
                  </label>
                  <div className="space-y-1.5">
                    {(
                      [
                        {
                          id: 'wall',
                          label: 'Stopper i gavlvegg',
                          description: 'Mønedrager hviler i gavlvegg; utstikk bæres av stikksperrer',
                        },
                        {
                          id: 'overhang',
                          label: 'Går gjennom gavlvegg og bærer utstikket',
                          description: 'Dobbel 2×48×223 mønedrager fortsetter ut under gavlutstikket',
                        },
                      ] as Array<{ id: RidgeBeamExtension; label: string; description: string }>
                    ).map((opt) => {
                      const selected = (config.ridgeBeamExtension ?? 'wall') === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            onChangeConfig((p) => ({ ...p, ridgeBeamExtension: opt.id }))
                          }
                          className={`w-full text-left rounded-lg border px-2.5 py-2 transition-colors ${
                            selected
                              ? 'border-blue-700 bg-blue-50/70 text-zinc-950'
                              : 'border-zinc-200 bg-white hover:border-zinc-300 hover:bg-zinc-50 text-zinc-800'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold">{opt.label}</span>
                            {selected && (
                              <span className="h-2 w-2 rounded-full bg-blue-700 shrink-0" />
                            )}
                          </div>
                          <div className="text-[11px] text-zinc-500 mt-0.5">{opt.description}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

            {(config.roofStructureType ?? 'taksperrer') === 'takstoler' && (
              <p className="text-[11px] text-zinc-500 leading-relaxed rounded-lg bg-zinc-50 border border-zinc-200 px-2.5 py-2">
                {config.roofType === 'saltak'
                  ? 'Selvbærende W-takstoler (CC 600 mm) med overgurt, undergurt og fagverk — ingen mønedrager nødvendig.'
                  : 'Selvbærende pulttakstoler (CC 600 mm) med flat undergurt og fagverk.'}
              </p>
            )}

            <SliderField
              label="Takvinkel"
              value={config.roofAngleDeg}
              min={5}
              max={42}
              step={1}
              unit="°"
              onChange={(v) => onChangeConfig((p) => ({ ...p, roofAngleDeg: v }))}
            />

            <SliderField
              label="Utstikk langvegger (raft)"
              value={config.eaveOverhangMm}
              min={150}
              max={800}
              step={50}
              unit="mm"
              onChange={(v) => onChangeConfig((p) => ({ ...p, eaveOverhangMm: v }))}
            />

            <SliderField
              label="Utstikk gavler"
              value={config.gableOverhangMm}
              min={150}
              max={800}
              step={50}
              unit="mm"
              onChange={(v) => onChangeConfig((p) => ({ ...p, gableOverhangMm: v }))}
            />

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-700">Taktekking</label>
              <select
                value={config.roofingMaterial}
                onChange={(e) =>
                  onChangeConfig((p) => ({
                    ...p,
                    roofingMaterial: e.target.value as RoofingMaterial,
                  }))
                }
                className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="takstein">Betongtakstein (dobbeltkrum)</option>
                <option value="shingel">Takshingel (skifergrå)</option>
                <option value="metallplater">Metallplater (stålplatetak)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-700">
                Kledning under takfot / utstikk
              </label>
              <select
                value={config.eaveEnclosure}
                onChange={(e) =>
                  onChangeConfig((p) => ({
                    ...p,
                    eaveEnclosure: e.target.value as EaveEnclosure,
                  }))
                }
                className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="open">Åpen takfot (synlige taksperrer)</option>
                <option value="closed_white">Innkledd utstikk — Hvit (som israft/vindskier)</option>
                <option value="closed_cladding">Innkledd utstikk — Kledningsfarge</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* 5. DØRER OG VINDUER */}
      <div>
        <SectionHeader
          id="openings"
          title="05. Dører, vinduer og lister"
          summary={`${config.openings.filter((o) => o.type === 'door').length} dør · ${config.openings.filter((o) => o.type === 'window').length} vindu · ${
            TRIM_STYLES.find((t) => t.id === (config.trimStyle ?? 'klassisk'))?.label ?? 'Klassisk'
          }`}
        />
        {openSections.openings && (
          <div className="px-4 pb-4 pt-1 space-y-3.5">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-700">
                Lister / omramming rundt dører og vinduer
              </label>
              <div className="space-y-1.5">
                {TRIM_STYLES.map((style) => {
                  const selected = (config.trimStyle ?? 'klassisk') === style.id;
                  return (
                    <button
                      key={style.id}
                      type="button"
                      onClick={() =>
                        onChangeConfig((p) => ({ ...p, trimStyle: style.id as WindowTrimStyle }))
                      }
                      className={`w-full text-left rounded-lg border px-2.5 py-2 transition-colors ${
                        selected
                          ? 'border-blue-700 bg-blue-50/70 text-zinc-950'
                          : 'border-zinc-200 bg-white hover:border-zinc-300 hover:bg-zinc-50 text-zinc-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold">{style.label}</span>
                        {selected && (
                          <span className="h-2 w-2 rounded-full bg-blue-700 shrink-0" />
                        )}
                      </div>
                      <div className="text-[11px] text-zinc-500 mt-0.5">{style.description}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-700">
                Vannbrett under vindu
              </label>
              <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-zinc-100 p-1">
                {SILL_STYLES.map((s) => {
                  const active = (config.sillStyle ?? 'tre_beslag') === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() =>
                        onChangeConfig((p) => ({ ...p, sillStyle: s.id as SillStyle }))
                      }
                      className={`rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors ${
                        active
                          ? 'bg-white text-zinc-950 shadow-xs'
                          : 'text-zinc-600 hover:text-zinc-950'
                      }`}
                    >
                      {s.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => addOpening('door')}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-zinc-800 bg-zinc-100 hover:bg-zinc-200 rounded-lg transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Legg til dør</span>
              </button>
              <button
                type="button"
                onClick={() => addOpening('window')}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-zinc-800 bg-zinc-100 hover:bg-zinc-200 rounded-lg transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Legg til vindu</span>
              </button>
            </div>

            {config.openings.length === 0 ? (
              <div className="text-xs text-zinc-500 py-2 text-center border border-dashed border-zinc-200 rounded-lg">
                Ingen dører eller vinduer lagt til ennå.
              </div>
            ) : (
              <div className="space-y-3">
                {config.openings.map((op, idx) => {
                  const wallLen = getWallLength(config, op.wall);
                  const maxOffset = Math.max(150, wallLen - 150 - op.widthMm);
                  return (
                    <div
                      key={op.id}
                      className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-zinc-900">
                            {op.type === 'door' ? 'Dør' : 'Vindu'} #{idx + 1}
                          </span>
                          <select
                            value={op.wall}
                            onChange={(e) =>
                              updateOpening(op.id, { wall: e.target.value as WallSide })
                            }
                            className="rounded border border-zinc-300 bg-white px-2 py-0.5 text-[11px] text-zinc-800"
                          >
                            {(Object.keys(WALL_LABELS) as WallSide[]).map((w) => (
                              <option key={w} value={w}>
                                {WALL_LABELS[w]}
                              </option>
                            ))}
                          </select>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeOpening(op.id)}
                          title="Fjern åpning"
                          className="p-1 text-zinc-400 hover:text-red-600 transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <SliderField
                        label="Plassering fra venstre"
                        value={op.offsetMm}
                        min={150}
                        max={maxOffset}
                        step={50}
                        unit="mm"
                        onChange={(v) => updateOpening(op.id, { offsetMm: v })}
                      />
                      <div className="grid grid-cols-2 gap-2.5">
                        <SliderField
                          label="Bredde"
                          value={op.widthMm}
                          min={500}
                          max={Math.min(2400, wallLen - 300)}
                          step={50}
                          unit="mm"
                          onChange={(v) => updateOpening(op.id, { widthMm: v })}
                        />
                        <SliderField
                          label="Høyde"
                          value={op.heightMm}
                          min={500}
                          max={Math.max(600, config.wallHeightMm - 250 - op.sillHeightMm)}
                          step={50}
                          unit="mm"
                          onChange={(v) => updateOpening(op.id, { heightMm: v })}
                        />
                      </div>
                      {op.type === 'window' && (
                        <SliderField
                          label="Brystningshøyde (fra gulv)"
                          value={op.sillHeightMm}
                          min={200}
                          max={Math.max(300, config.wallHeightMm - op.heightMm - 250)}
                          step={50}
                          unit="mm"
                          onChange={(v) => updateOpening(op.id, { sillHeightMm: v })}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 6. BYGNINGSLAG (3D og Snitt) */}
      <div>
        <SectionHeader id="layers" title="06. Bygningslag (3D og snitt)" />
        {openSections.layers && (
          <div className="px-4 pb-4 pt-1 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-zinc-500 pb-1">
              <span>Stegvis oppbygging i 3D og snitt</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    onChangeLayers(() => ({
                      fundament: true,
                      gulvBjelkelag: true,
                      gulvTetting: true,
                      gulvDekke: true,
                      reisverk: true,
                      vindsperre: true,
                      lekting: true,
                      kledning: true,
                      detaljer: true,
                    }))
                  }
                  className="text-blue-700 hover:underline font-medium"
                >
                  Alle
                </button>
                <span>·</span>
                <button
                  type="button"
                  onClick={() =>
                    onChangeLayers(() => ({
                      fundament: true,
                      gulvBjelkelag: true,
                      gulvTetting: true,
                      gulvDekke: false,
                      reisverk: false,
                      vindsperre: false,
                      lekting: false,
                      kledning: false,
                      detaljer: false,
                    }))
                  }
                  className="text-blue-700 hover:underline font-medium"
                >
                  Gulv
                </button>
                <span>·</span>
                <button
                  type="button"
                  onClick={() =>
                    onChangeLayers(() => ({
                      fundament: true,
                      gulvBjelkelag: true,
                      gulvTetting: true,
                      gulvDekke: true,
                      reisverk: true,
                      vindsperre: true,
                      lekting: true,
                      kledning: false,
                      detaljer: false,
                    }))
                  }
                  className="text-blue-700 hover:underline font-medium"
                >
                  Lekting
                </button>
                <span>·</span>
                <button
                  type="button"
                  onClick={() =>
                    onChangeLayers(() => ({
                      fundament: true,
                      gulvBjelkelag: true,
                      gulvTetting: false,
                      gulvDekke: false,
                      reisverk: true,
                      vindsperre: false,
                      lekting: false,
                      kledning: false,
                      detaljer: false,
                    }))
                  }
                  className="text-blue-700 hover:underline font-medium"
                >
                  Råbygg
                </button>
              </div>
            </div>

            {(
              [
                {
                  key: 'fundament',
                  label: '1. Fundament',
                  sub:
                    config.floorType === 'concrete_slab'
                      ? 'Ringmur / L-kantelement rundt såle'
                      : 'Søylesko/pilarer eller ringmur',
                },
                {
                  key: 'gulvBjelkelag',
                  label:
                    config.floorType === 'concrete_slab'
                      ? '2a. Pukk & armering'
                      : '2a. Gulvbjelkelag & dragere',
                  sub:
                    config.floorType === 'concrete_slab'
                      ? 'Kapillærbrytende pukk + armeringsnett'
                      : 'Dragere/svill, kantbjelker, gulvbjelker & kortlinger',
                },
                {
                  key: 'gulvTetting',
                  label:
                    config.floorType === 'concrete_slab'
                      ? '2b. Markisolasjon & radonsperre'
                      : '2b. Stubbeloft, isolasjon & sperre',
                  sub:
                    config.floorType === 'concrete_slab'
                      ? '200 mm EPS markplater + radonsperre'
                      : 'Stubbeloft/vindsperre, mineralull mellom bjelker & dampsperre',
                },
                {
                  key: 'gulvDekke',
                  label:
                    config.floorType === 'concrete_slab'
                      ? '2c. Støpt betongplate'
                      : '2c. Gulvdekke (overgulv)',
                  sub:
                    config.floorType === 'concrete_slab'
                      ? '100 mm støpt B30 betongplate'
                      : '22 mm gulvspon, furubord eller terrassebord',
                },
                {
                  key: 'reisverk',
                  label: '3. Reisverk & takstoler',
                  sub: 'Stenderverk CC 600 og takkonstruksjon',
                },
                {
                  key: 'vindsperre',
                  label: '4. Vindsperre & undertak',
                  sub: 'Vindsperre yttervegg & rupanel/undertak',
                },
                {
                  key: 'lekting',
                  label: '5. Lekting (vegg og tak)',
                  sub: 'Musebånd, lekting rundt vindu, spikerslag, sløyfer & taklekter',
                },
                {
                  key: 'kledning',
                  label: '6. Ytterkledning',
                  sub: 'Kledningsbord på yttervegger & hjørnekasser',
                },
                {
                  key: 'detaljer',
                  label: '7. Detaljer & tekking',
                  sub: 'Taktekking, vinduer, dører, lister, vannbrett & vindskier',
                },
              ] as const
            ).map((item) => (
              <label
                key={item.key}
                className="flex items-start gap-2.5 p-2 rounded-lg hover:bg-zinc-50 cursor-pointer transition-colors"
              >
                <input
                  type="checkbox"
                  checked={layers[item.key]}
                  onChange={(e) =>
                    onChangeLayers((prev) => ({ ...prev, [item.key]: e.target.checked }))
                  }
                  className="mt-0.5 rounded border-zinc-300 text-blue-700 focus:ring-blue-600"
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-zinc-900">{item.label}</div>
                  <div className="text-[11px] text-zinc-500 leading-snug">{item.sub}</div>
                </div>
              </label>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
};
