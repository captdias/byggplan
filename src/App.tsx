import { useMemo, useState } from 'react';
import { Box, Calculator, ClipboardList, Ruler } from 'lucide-react';
import {
  BuildingConfig,
  LayerVisibility,
  PriceQualityTier,
  ViewportTab,
} from './types/building';
import { calculateBuilding } from './engine/calculations';
import { BUILDING_PRESETS, DEFAULT_LAYERS } from './engine/presets';
import { CladdingFinishId } from './three/textures';
import { ControlPanel } from './components/ControlPanel';
import { Viewport3D } from './components/Viewport3D';
import { Drawings2D } from './components/Drawings2D';
import { MaterialsView } from './components/MaterialsView';
import { formatNok, PricingView, TIER_MULTIPLIER } from './components/PricingView';

export default function App() {
  const [activePresetId, setActivePresetId] = useState<string>(BUILDING_PRESETS[0].id);
  const [config, setConfig] = useState<BuildingConfig>(BUILDING_PRESETS[0].config);
  const [layers, setLayers] = useState<LayerVisibility>(DEFAULT_LAYERS);
  const [activeTab, setActiveTab] = useState<ViewportTab>('3d');
  const [claddingFinish, setCladdingFinish] = useState<CladdingFinishId>('skifer');

  // Pricing state shared so header KPI reflects live price changes
  const [qualityTier, setQualityTier] = useState<PriceQualityTier>('standard');
  const [includeVat, setIncludeVat] = useState(true);
  const [customPrices, setCustomPrices] = useState<Record<string, number>>({});

  const calculation = useMemo(() => calculateBuilding(config), [config]);

  const estimatedTotalCost = useMemo(() => {
    const tierFactor = TIER_MULTIPLIER[qualityTier];
    const vatFactor = includeVat ? 1.0 : 0.8;
    return calculation.materials.reduce((sum, m) => {
      const unit =
        customPrices[m.id] !== undefined
          ? customPrices[m.id]
          : Math.round(m.defaultUnitPriceNok * tierFactor);
      return sum + m.grossQuantity * unit * vatFactor;
    }, 0);
  }, [calculation.materials, customPrices, qualityTier, includeVat]);

  const selectPreset = (presetId: string) => {
    const found = BUILDING_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setActivePresetId(presetId);
    setConfig(found.config);
  };

  const handleConfigChange = (updater: (prev: BuildingConfig) => BuildingConfig) => {
    setActivePresetId('');
    setConfig(updater);
  };

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-[#F7F7F5] text-zinc-900">
      {/* Top Bar (3-zone architectural header) */}
      <header className="h-14 shrink-0 bg-white border-b border-zinc-200 px-5 flex items-center justify-between gap-8">
        {/* Zone 1: Single wordmark */}
        <div className="text-lg font-bold tracking-tight text-zinc-950 whitespace-nowrap shrink-0">
          ByggPlan
        </div>

        {/* Zone 2: Preset navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-zinc-600">
          {BUILDING_PRESETS.map((preset) => {
            const active = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => selectPreset(preset.id)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                  active
                    ? 'border-blue-700 text-zinc-950 font-semibold'
                    : 'border-transparent hover:text-zinc-950 hover:border-zinc-300'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Primary action / jump to pricing */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('pricing')}
            className="px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 font-mono"
          >
            Kalkyle {formatNok(estimatedTotalCost)}
          </button>
        </div>
      </header>

      {/* Main Split Workspace: Left Control Panel + Right Viewport */}
      <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
        <div className="order-2 md:order-1 h-[44vh] md:h-full md:w-[330px] lg:w-[370px] xl:w-[400px] shrink-0 min-h-0 border-t md:border-t-0 md:border-r border-zinc-200 bg-white overflow-hidden flex flex-col">
          <ControlPanel
            config={config}
            onChangeConfig={handleConfigChange}
            layers={layers}
            onChangeLayers={setLayers}
            claddingFinish={claddingFinish}
            onChangeCladdingFinish={setCladdingFinish}
          />
        </div>

        {/* Right Viewport */}
        <main className="order-1 md:order-2 flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
          {/* Viewport Tabs & Live Architectural Spec Strip */}
          <div className="shrink-0 bg-white border-b border-zinc-200 px-4 py-2 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 bg-zinc-100 p-1 rounded-lg overflow-x-auto">
              {(
                [
                  { id: '3d', label: 'Interaktiv 3D-modell', icon: Box },
                  { id: '2d', label: 'Tekniske 2D-tegninger', icon: Ruler },
                  { id: 'materials', label: 'Materialliste & Kapp', icon: ClipboardList },
                  { id: 'pricing', label: 'Priskalkyle', icon: Calculator },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white text-zinc-950 shadow-xs'
                        : 'text-zinc-600 hover:text-zinc-950'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Clean unboxed architectural metadata */}
            <div className="hidden xl:flex items-center gap-2 text-xs text-zinc-500 font-mono whitespace-nowrap">
              <span>BYA {calculation.geometry.footprintAreaM2.toFixed(1)} m²</span>
              <span aria-hidden="true">·</span>
              <span>BRA {calculation.geometry.internalAreaM2.toFixed(1)} m²</span>
              <span aria-hidden="true">·</span>
              <span>Mønehøyde {calculation.geometry.totalHeightMm} mm</span>
              <span aria-hidden="true">·</span>
              <span>Takflate {calculation.geometry.roofSurfaceAreaM2.toFixed(1)} m²</span>
            </div>
          </div>

          {/* Active Viewport Content */}
          <div className="flex-1 min-h-0 relative">
            {activeTab === '3d' && (
              <Viewport3D
                config={config}
                geometry={calculation.geometry}
                layers={layers}
                claddingFinish={claddingFinish}
                onChangeCladdingFinish={setCladdingFinish}
              />
            )}
            {activeTab === '2d' && (
              <Drawings2D
                config={config}
                geometry={calculation.geometry}
                layers={layers}
              />
            )}
            {activeTab === 'materials' && (
              <MaterialsView
                materials={calculation.materials}
                cutList={calculation.cutList}
              />
            )}
            {activeTab === 'pricing' && (
              <PricingView
                materials={calculation.materials}
                geometry={calculation.geometry}
                customPrices={customPrices}
                onChangeCustomPrice={(id, price) =>
                  setCustomPrices((prev) => ({ ...prev, [id]: price }))
                }
                onResetCustomPrices={() => setCustomPrices({})}
                qualityTier={qualityTier}
                onChangeQualityTier={setQualityTier}
                includeVat={includeVat}
                onToggleVat={setIncludeVat}
              />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
