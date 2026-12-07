import React, { useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { DerivedGeometry, MaterialRow, PriceQualityTier } from '../types/building';

interface PricingViewProps {
  materials: MaterialRow[];
  geometry: DerivedGeometry;
  customPrices: Record<string, number>;
  onChangeCustomPrice: (id: string, price: number) => void;
  onResetCustomPrices: () => void;
  qualityTier: PriceQualityTier;
  onChangeQualityTier: (tier: PriceQualityTier) => void;
  includeVat: boolean;
  onToggleVat: (val: boolean) => void;
}

export const TIER_MULTIPLIER: Record<PriceQualityTier, number> = {
  budsjett: 0.86,
  standard: 1.0,
  premium: 1.24,
};

const GROUP_COLORS: Record<MaterialRow['group'], string> = {
  Fundament: '#64748B',
  Konstruksjonsvirke: '#B45309',
  'Plater, duk & isolasjon': '#CA8A04',
  'Kledning & lekter': '#1D4ED8',
  'Taktekking & beslag': '#334155',
  'Dører & vinduer': '#0F766E',
};

export function formatNok(amount: number): string {
  return new Intl.NumberFormat('nb-NO', {
    style: 'decimal',
    maximumFractionDigits: 0,
  }).format(Math.round(amount)) + ' kr';
}

export const PricingView: React.FC<PricingViewProps> = ({
  materials,
  geometry,
  customPrices,
  onChangeCustomPrice,
  onResetCustomPrices,
  qualityTier,
  onChangeQualityTier,
  includeVat,
  onToggleVat,
}) => {
  const [groupFilter, setGroupFilter] = useState<'Alle' | MaterialRow['group']>('Alle');

  const tierFactor = TIER_MULTIPLIER[qualityTier];
  const vatFactor = includeVat ? 1.0 : 0.8; // Default prices are inkl. 25% mva

  const computedRows = useMemo(() => {
    return materials.map((m) => {
      const baseUnit =
        customPrices[m.id] !== undefined
          ? customPrices[m.id]
          : Math.round(m.defaultUnitPriceNok * tierFactor);
      const effectiveUnit = baseUnit * vatFactor;
      const lineTotal = m.grossQuantity * effectiveUnit;
      return {
        ...m,
        unitPrice: effectiveUnit,
        rawInputPrice: baseUnit,
        lineTotal,
        isCustom: customPrices[m.id] !== undefined,
      };
    });
  }, [materials, customPrices, tierFactor, vatFactor]);

  const totalCost = computedRows.reduce((s, r) => s + r.lineTotal, 0);
  const costPerM2 = totalCost / Math.max(1, geometry.footprintAreaM2);

  const groupTotals = useMemo(() => {
    const map = new Map<MaterialRow['group'], number>();
    for (const r of computedRows) {
      map.set(r.group, (map.get(r.group) ?? 0) + r.lineTotal);
    }
    return Array.from(map.entries()).map(([group, sum]) => ({
      group,
      sum,
      pct: totalCost > 0 ? (sum / totalCost) * 100 : 0,
    }));
  }, [computedRows, totalCost]);

  const visibleRows =
    groupFilter === 'Alle' ? computedRows : computedRows.filter((r) => r.group === groupFilter);

  const hasCustomPrices = Object.keys(customPrices).length > 0;

  return (
    <div className="flex flex-col h-full bg-[#F7F7F5] overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-2.5 bg-white border-b border-zinc-200">
        <div className="flex items-center gap-3">
          <span className="text-xs font-medium text-zinc-600">Prisnivå / kvalitet:</span>
          <div className="flex items-center gap-1 bg-zinc-100 p-1 rounded-lg">
            {(
              [
                { id: 'budsjett', label: 'Budsjett' },
                { id: 'standard', label: 'Dagens snittpris' },
                { id: 'premium', label: 'Premium' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onChangeQualityTier(t.id)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  qualityTier === t.id
                    ? 'bg-white text-zinc-950 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-950'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 cursor-pointer">
            <input
              type="checkbox"
              checked={includeVat}
              onChange={(e) => onToggleVat(e.target.checked)}
              className="rounded border-zinc-300 text-blue-700 focus:ring-blue-600"
            />
            <span>Inkl. 25% mva</span>
          </label>

          {hasCustomPrices && (
            <button
              type="button"
              onClick={onResetCustomPrices}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-zinc-700 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-50 transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Tilbakestill priser</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-5 space-y-5">
        {/* Top KPIs */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="bg-white border border-zinc-200 rounded-lg px-4 py-3.5">
            <div className="text-xs text-zinc-500">
              Estimert materialkostnad ({includeVat ? 'inkl. mva' : 'eks. mva'})
            </div>
            <div className="mt-1 font-mono text-2xl font-bold text-zinc-950">{formatNok(totalCost)}</div>
          </div>
          <div className="bg-white border border-zinc-200 rounded-lg px-4 py-3.5">
            <div className="text-xs text-zinc-500">Kvadratmeterpris (BYA {geometry.footprintAreaM2.toFixed(1)} m²)</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-zinc-900">
              {formatNok(costPerM2)} / m²
            </div>
          </div>
          <div className="bg-white border border-zinc-200 rounded-lg px-4 py-3.5">
            <div className="text-xs text-zinc-500">Prisgrunnlag</div>
            <div className="mt-1 text-sm font-medium text-zinc-800">
              Norske trelast- og byggevarepriser
            </div>
            <div className="text-xs text-zinc-500 mt-0.5">
              Klikk i enhetsprisfeltet for å justere egne tilbudspriser
            </div>
          </div>
        </div>

        {/* Stacked Cost Proportion Bar */}
        <div className="bg-white border border-zinc-200 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-zinc-800">Kostnadsfordeling per bygningsdel</h3>
            <span className="text-xs font-mono text-zinc-500">100% = {formatNok(totalCost)}</span>
          </div>
          <div className="h-3 w-full rounded-full overflow-hidden flex bg-zinc-100">
            {groupTotals.map((g) => (
              <div
                key={g.group}
                style={{ width: `${g.pct}%`, backgroundColor: GROUP_COLORS[g.group] }}
                title={`${g.group}: ${formatNok(g.sum)} (${g.pct.toFixed(1)}%)`}
                className="h-full transition-all"
              />
            ))}
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs">
            {groupTotals.map((g) => (
              <button
                key={g.group}
                type="button"
                onClick={() => setGroupFilter(groupFilter === g.group ? 'Alle' : g.group)}
                className={`inline-flex items-center gap-2 hover:text-zinc-950 transition-colors ${
                  groupFilter === g.group ? 'font-semibold text-zinc-950 underline underline-offset-4' : 'text-zinc-600'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: GROUP_COLORS[g.group] }}
                />
                <span>{g.group}:</span>
                <span className="font-mono text-zinc-900">{formatNok(g.sum)}</span>
                <span className="text-zinc-400">({g.pct.toFixed(0)}%)</span>
              </button>
            ))}
          </div>
        </div>

        {/* Editable Price Table */}
        <div className="bg-white border border-zinc-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-zinc-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-zinc-900">
              Spesifisert kalkyle {groupFilter !== 'Alle' ? `· ${groupFilter}` : ''}
            </h2>
            {groupFilter !== 'Alle' && (
              <button
                type="button"
                onClick={() => setGroupFilter('Alle')}
                className="text-xs font-medium text-blue-700 hover:underline"
              >
                Vis alle grupper
              </button>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50 text-zinc-600">
                  <th className="py-2.5 px-4 font-semibold">Varelinje</th>
                  <th className="py-2.5 px-4 font-semibold">Dimensjon</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Mengde</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Enhetspris (inkl. mva)</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Sum ({includeVat ? 'inkl.' : 'eks.'} mva)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {visibleRows.map((row) => (
                  <tr key={row.id} className="hover:bg-zinc-50/70">
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-zinc-900">{row.name}</div>
                      <div className="text-[11px] text-zinc-500">{row.group}</div>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-zinc-600 whitespace-nowrap">{row.dimension}</td>
                    <td className="py-2.5 px-4 font-mono text-right text-zinc-800 whitespace-nowrap">
                      {row.grossQuantity} {row.unit}
                    </td>
                    <td className="py-2 px-4 text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        <input
                          type="number"
                          min={0}
                          step={5}
                          value={row.rawInputPrice}
                          onChange={(e) => onChangeCustomPrice(row.id, Math.max(0, Number(e.target.value)))}
                          className={`w-20 px-2 py-1 text-right font-mono text-xs border rounded focus:outline-none focus:ring-1 focus:ring-blue-600 ${
                            row.isCustom
                              ? 'border-blue-500 bg-blue-50/40 text-blue-900 font-semibold'
                              : 'border-zinc-200 bg-white text-zinc-800'
                          }`}
                        />
                        <span className="text-[11px] text-zinc-400">kr/{row.unit}</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-right font-semibold text-zinc-950 whitespace-nowrap">
                      {formatNok(row.lineTotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-zinc-200 bg-zinc-50">
                  <td colSpan={4} className="py-3 px-4 font-semibold text-zinc-900 text-right">
                    Totalsum materialer ({includeVat ? 'inkl. 25% mva' : 'eks. mva'}):
                  </td>
                  <td className="py-3 px-4 font-mono text-right text-sm font-bold text-zinc-950 whitespace-nowrap">
                    {formatNok(totalCost)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
