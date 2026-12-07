import React, { useState } from 'react';
import { Download, Scissors, Package } from 'lucide-react';
import { CutListItem, MaterialRow } from '../types/building';

interface MaterialsViewProps {
  materials: MaterialRow[];
  cutList: CutListItem[];
}

export const MaterialsView: React.FC<MaterialsViewProps> = ({ materials, cutList }) => {
  const [mode, setMode] = useState<'bom' | 'cut'>('bom');
  const [cutFilter, setCutFilter] = useState<'Alle' | CutListItem['category']>('Alle');

  // Key summary totals
  const totalTimberLm = materials
    .filter((m) => ['mat-48x98', 'mat-48x148', 'mat-48x198', 'mat-48x223'].includes(m.id))
    .reduce((acc, m) => acc + m.grossQuantity, 0);

  const claddingLm = materials.find((m) => m.id === 'mat-kledning')?.grossQuantity ?? 0;
  const roofArea = materials.find((m) => m.id === 'mat-taktekking')?.grossQuantity ?? 0;
  const gulvsponStk = materials.find((m) => m.id === 'mat-gulvspon')?.grossQuantity ?? 0;
  const soyleskoStk = materials.find((m) => m.id === 'mat-soylesko')?.grossQuantity ?? 0;

  const filteredCut =
    cutFilter === 'Alle' ? cutList : cutList.filter((item) => item.category === cutFilter);

  const handleDownloadCsv = () => {
    const lines: string[] = [];
    if (mode === 'bom') {
      lines.push('Gruppe;Materiale;Dimensjon;Netto;Svinn%;Brutto;Enhet');
      for (const m of materials) {
        lines.push(
          `${m.group};"${m.name}";"${m.dimension}";${m.netQuantity};${Math.round(m.wasteFactor * 100)};${m.grossQuantity};${m.unit}`,
        );
      }
    } else {
      lines.push('Kategori;Dimensjon;Beskrivelse;Kapplengde (mm);Antall (stk);Sum (lm);Merknad');
      for (const c of cutList) {
        lines.push(
          `${c.category};"${c.dimension}";"${c.description}";${c.lengthMm};${c.quantity};${c.totalLinearMeters.toFixed(1)};"${c.note ?? ''}"`,
        );
      }
    }

    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = mode === 'bom' ? 'ByggPlan-Materialliste.csv' : 'ByggPlan-Kappliste.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col h-full bg-[#F7F7F5] overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-2.5 bg-white border-b border-zinc-200">
        <div className="flex items-center gap-1 bg-zinc-100 p-1 rounded-lg">
          <button
            type="button"
            onClick={() => setMode('bom')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              mode === 'bom'
                ? 'bg-white text-zinc-950 shadow-xs'
                : 'text-zinc-600 hover:text-zinc-950'
            }`}
          >
            <Package className="h-3.5 w-3.5" />
            <span>Materialliste (Innkjøp)</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('cut')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              mode === 'cut'
                ? 'bg-white text-zinc-950 shadow-xs'
                : 'text-zinc-600 hover:text-zinc-950'
            }`}
          >
            <Scissors className="h-3.5 w-3.5" />
            <span>Kapp-liste (Snekker)</span>
          </button>
        </div>

        <button
          type="button"
          onClick={handleDownloadCsv}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-50 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Eksporter CSV</span>
        </button>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-5 space-y-5">
        {/* Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="bg-white border border-zinc-200 rounded-lg px-4 py-3">
            <div className="text-xs text-zinc-500">Konstruksjonsvirke</div>
            <div className="mt-1 font-mono text-lg font-semibold text-zinc-950">{totalTimberLm} lm</div>
          </div>
          <div className="bg-white border border-zinc-200 rounded-lg px-4 py-3">
            <div className="text-xs text-zinc-500">Ytterkledning (brutto)</div>
            <div className="mt-1 font-mono text-lg font-semibold text-zinc-950">{claddingLm} lm</div>
          </div>
          <div className="bg-white border border-zinc-200 rounded-lg px-4 py-3">
            <div className="text-xs text-zinc-500">Taktekking</div>
            <div className="mt-1 font-mono text-lg font-semibold text-zinc-950">{roofArea} m²</div>
          </div>
          <div className="bg-white border border-zinc-200 rounded-lg px-4 py-3">
            <div className="text-xs text-zinc-500">Gulvspon 22 mm</div>
            <div className="mt-1 font-mono text-lg font-semibold text-zinc-950">
              {gulvsponStk > 0 ? `${gulvsponStk} plater` : 'Terrassebord'}
            </div>
          </div>
          <div className="bg-white border border-zinc-200 rounded-lg px-4 py-3">
            <div className="text-xs text-zinc-500">Søylesko / Pilarer</div>
            <div className="mt-1 font-mono text-lg font-semibold text-zinc-950">
              {soyleskoStk > 0 ? `${soyleskoStk} stk` : 'Ringmur'}
            </div>
          </div>
        </div>

        {mode === 'bom' ? (
          <div className="bg-white border border-zinc-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-zinc-200 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-900">Komplett materialoversikt</h2>
              <span className="text-xs text-zinc-500">Bruttomengde inkluderer standard svinn på byggeplass</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50 text-zinc-600">
                    <th className="py-2.5 px-4 font-semibold">Kategori</th>
                    <th className="py-2.5 px-4 font-semibold">Materiale</th>
                    <th className="py-2.5 px-4 font-semibold">Dimensjon</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Netto</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Svinn</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Innkjøp (Brutto)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {materials.map((row) => (
                    <tr key={row.id} className="hover:bg-zinc-50/70">
                      <td className="py-2.5 px-4 text-zinc-500 whitespace-nowrap">{row.group}</td>
                      <td className="py-2.5 px-4 font-medium text-zinc-900">{row.name}</td>
                      <td className="py-2.5 px-4 font-mono text-zinc-600 whitespace-nowrap">{row.dimension}</td>
                      <td className="py-2.5 px-4 font-mono text-right text-zinc-600">
                        {row.netQuantity} {row.unit}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-right text-zinc-500">
                        {Math.round(row.wasteFactor * 100)}%
                      </td>
                      <td className="py-2.5 px-4 font-mono text-right font-semibold text-zinc-950 whitespace-nowrap">
                        {row.grossQuantity} {row.unit}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="bg-white border border-zinc-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-zinc-200 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-zinc-900">Nøyaktig kapp-liste</h2>
              <div className="flex items-center gap-1 bg-zinc-100 p-0.5 rounded-md">
                {(['Alle', 'Gulv', 'Vegg', 'Tak', 'Kledning & Detalj'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCutFilter(cat)}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                      cutFilter === cat ? 'bg-white text-zinc-950 shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50 text-zinc-600">
                    <th className="py-2.5 px-4 font-semibold">Del</th>
                    <th className="py-2.5 px-4 font-semibold">Dimensjon</th>
                    <th className="py-2.5 px-4 font-semibold">Komponent</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Kapplengde</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Antall</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Sum</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {filteredCut.map((c) => (
                    <tr key={c.id} className="hover:bg-zinc-50/70">
                      <td className="py-2.5 px-4 text-zinc-500 whitespace-nowrap">{c.category}</td>
                      <td className="py-2.5 px-4 font-mono font-semibold text-amber-800 whitespace-nowrap">
                        {c.dimension}
                      </td>
                      <td className="py-2.5 px-4 text-zinc-900">
                        <div>{c.description}</div>
                        {c.note && <div className="text-[11px] text-zinc-500 mt-0.5">{c.note}</div>}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-right font-medium text-zinc-900 whitespace-nowrap">
                        {c.lengthMm} mm
                      </td>
                      <td className="py-2.5 px-4 font-mono text-right text-zinc-700 whitespace-nowrap">
                        {c.quantity} stk
                      </td>
                      <td className="py-2.5 px-4 font-mono text-right font-semibold text-zinc-950 whitespace-nowrap">
                        {c.totalLinearMeters.toFixed(1)} lm
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
