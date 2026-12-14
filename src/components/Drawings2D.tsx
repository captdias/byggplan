import React, { useRef, useState } from 'react';
import { Download, FileText } from 'lucide-react';
import {
  BuildingConfig,
  DerivedGeometry,
  DrawingSubTab,
  LayerVisibility,
  Opening,
  WallSide,
} from '../types/building';
import { downloadSvgElement, exportDrawingToPdf } from '../utils/exportDrawings';
import { CLADDING_PROFILES } from '../engine/presets';

interface Drawings2DProps {
  config: BuildingConfig;
  geometry: DerivedGeometry;
  layers: LayerVisibility;
}

/** Architectural dimension line helper */
const DimLine: React.FC<{
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  label: string;
  offset?: number;
  vertical?: boolean;
  color?: string;
}> = ({ x1, y1, x2, y2, label, offset = 0, vertical = false, color = '#1D4ED8' }) => {
  const ox1 = vertical ? x1 + offset : x1;
  const oy1 = vertical ? y1 : y1 + offset;
  const ox2 = vertical ? x2 + offset : x2;
  const oy2 = vertical ? y2 : y2 + offset;
  const mx = (ox1 + ox2) / 2;
  const my = (oy1 + oy2) / 2;

  return (
    <g stroke={color} fill={color} strokeWidth={1.1}>
      {/* Extension lines */}
      {offset !== 0 && (
        <>
          <line x1={x1} y1={y1} x2={ox1} y2={oy1} strokeOpacity={0.4} strokeDasharray="2 2" />
          <line x1={x2} y1={y2} x2={ox2} y2={oy2} strokeOpacity={0.4} strokeDasharray="2 2" />
        </>
      )}
      <line x1={ox1} y1={oy1} x2={ox2} y2={oy2} />
      {/* Architectural 45° tick marks */}
      <line x1={ox1 - 4} y1={oy1 + 4} x2={ox1 + 4} y2={oy1 - 4} strokeWidth={1.6} />
      <line x1={ox2 - 4} y1={oy2 + 4} x2={ox2 + 4} y2={oy2 - 4} strokeWidth={1.6} />
      <rect
        x={mx - label.length * 3.4 - 4}
        y={my - 8}
        width={label.length * 6.8 + 8}
        height={15}
        fill="#FFFFFF"
        stroke="none"
        transform={vertical ? `rotate(-90 ${mx} ${my})` : undefined}
      />
      <text
        x={mx}
        y={my + 3.5}
        textAnchor="middle"
        fontSize={10.5}
        fontFamily="JetBrains Mono, monospace"
        fontWeight={500}
        stroke="none"
        transform={vertical ? `rotate(-90 ${mx} ${my})` : undefined}
      >
        {label}
      </text>
    </g>
  );
};

export const Drawings2D: React.FC<Drawings2DProps> = ({ config, geometry, layers }) => {
  const [subTab, setSubTab] = useState<DrawingSubTab>('plan');
  const [exportingPdf, setExportingPdf] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const subTabs: Array<{ id: DrawingSubTab; label: string }> = [
    { id: 'plan', label: 'Plantegning' },
    { id: 'bjelkelag', label: 'Bjelkelagsplan' },
    { id: 'stenderverk', label: 'Stenderverk' },
    { id: 'taksperrer', label: 'Takbjelker' },
    { id: 'fasader', label: '4 Fasadetegninger' },
    { id: 'snitt', label: 'Prinsippsnitt' },
  ];

  const activeTitle = subTabs.find((t) => t.id === subTab)?.label ?? 'Tegning';

  const handleExportSvg = () => {
    downloadSvgElement(svgRef.current, `ByggPlan-${subTab}-${config.lengthMm}x${config.widthMm}.svg`);
  };

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      const meta = `${config.lengthMm} x ${config.widthMm} mm · Vegghøyde ${config.wallHeightMm} mm · Tak ${config.roofType === 'saltak' ? 'Saltak' : 'Pulttak'} ${config.roofAngleDeg}° · BYA ${geometry.footprintAreaM2.toFixed(1)} m²`;
      await exportDrawingToPdf(
        svgRef.current,
        activeTitle,
        meta,
        `ByggPlan-${subTab}-${config.lengthMm}x${config.widthMm}.pdf`,
      );
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#F7F7F5]">
      {/* Sub-toolbar for 2D sheets & export */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-white border-b border-zinc-200">
        <div className="flex flex-wrap items-center gap-1 bg-zinc-100 p-1 rounded-lg">
          {subTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                subTab === t.id
                  ? 'bg-white text-zinc-950 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-950'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportSvg}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Last ned SVG</span>
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            disabled={exportingPdf}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>{exportingPdf ? 'Genererer PDF...' : 'Eksporter PDF'}</span>
          </button>
        </div>
      </div>

      {/* Drawing Paper Canvas */}
      <div className="flex-1 overflow-auto p-4 md:p-6 flex items-center justify-center">
        <div className="w-full max-w-[1060px] bg-white border border-zinc-300 rounded-lg shadow-xs p-3 md:p-5">
          {subTab === 'plan' && <FloorPlanSvg ref={svgRef} config={config} geometry={geometry} />}
          {subTab === 'bjelkelag' && <JoistPlanSvg ref={svgRef} config={config} geometry={geometry} />}
          {subTab === 'stenderverk' && <WallFramingSvg ref={svgRef} config={config} geometry={geometry} />}
          {subTab === 'taksperrer' && <RoofFramingSvg ref={svgRef} config={config} geometry={geometry} />}
          {subTab === 'fasader' && <ElevationsSvg ref={svgRef} config={config} geometry={geometry} />}
          {subTab === 'snitt' && (
            <SectionDetailSvg ref={svgRef} config={config} geometry={geometry} layers={layers} />
          )}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 1. MÅLSATT PLANTEGNING
// ============================================================================
const FloorPlanSvg = React.forwardRef<SVGSVGElement, { config: BuildingConfig; geometry: DerivedGeometry }>(
  ({ config, geometry }, ref) => {
    const W = 960;
    const H = 640;
    const padX = 140;
    const padY = 120;
    const availW = W - padX * 2;
    const availH = H - padY * 2;
    const scale = Math.min(availW / (config.lengthMm + config.gableOverhangMm * 2), availH / (config.widthMm + config.eaveOverhangMm * 2));

    const bLen = config.lengthMm * scale;
    const bWid = config.widthMm * scale;
    const x0 = (W - bLen) / 2;
    const y0 = (H - bWid) / 2;
    const wallThick = Math.max(8, (geometry.studDepthMm + 54) * scale);

    const gOver = config.gableOverhangMm * scale;
    const eOver = config.eaveOverhangMm * scale;

    const renderOpeningInPlan = (op: Opening) => {
      const ow = op.widthMm * scale;
      const off = op.offsetMm * scale;

      if (op.wall === 'south') {
        // Bottom edge in plan (y = y0 + bWid), left-to-right is x0 -> x0 + bLen
        const ox = x0 + off;
        const oy = y0 + bWid - wallThick;
        return (
          <g key={op.id}>
            <rect x={ox} y={oy - 1} width={ow} height={wallThick + 2} fill="#FFFFFF" stroke="#18181B" strokeWidth={1} />
            {op.type === 'window' ? (
              <line x1={ox} y1={oy + wallThick / 2} x2={ox + ow} y2={oy + wallThick / 2} stroke="#1D4ED8" strokeWidth={2} />
            ) : (
              <g stroke="#18181B" strokeWidth={1.1} fill="none">
                <line x1={ox} y1={oy} x2={ox} y2={oy - ow} strokeWidth={2} />
                <path d={`M ${ox} ${oy - ow} A ${ow} ${ow} 0 0 1 ${ox + ow} ${oy}`} strokeDasharray="3 3" />
              </g>
            )}
          </g>
        );
      }
      if (op.wall === 'north') {
        // Top edge in plan (y = y0), looking from outside north: left is East (right in plan!)
        const ox = x0 + bLen - off - ow;
        const oy = y0;
        return (
          <g key={op.id}>
            <rect x={ox} y={oy - 1} width={ow} height={wallThick + 2} fill="#FFFFFF" stroke="#18181B" strokeWidth={1} />
            {op.type === 'window' ? (
              <line x1={ox} y1={oy + wallThick / 2} x2={ox + ow} y2={oy + wallThick / 2} stroke="#1D4ED8" strokeWidth={2} />
            ) : (
              <g stroke="#18181B" strokeWidth={1.1} fill="none">
                <line x1={ox + ow} y1={oy + wallThick} x2={ox + ow} y2={oy + wallThick + ow} strokeWidth={2} />
                <path d={`M ${ox + ow} ${oy + wallThick + ow} A ${ow} ${ow} 0 0 1 ${ox} ${oy + wallThick}`} strokeDasharray="3 3" />
              </g>
            )}
          </g>
        );
      }
      if (op.wall === 'east') {
        // Right edge in plan (x = x0 + bLen), looking from east: left is South (bottom), right is North (top)
        const oy = y0 + bWid - off - ow;
        const ox = x0 + bLen - wallThick;
        return (
          <g key={op.id}>
            <rect x={ox - 1} y={oy} width={wallThick + 2} height={ow} fill="#FFFFFF" stroke="#18181B" strokeWidth={1} />
            {op.type === 'window' ? (
              <line x1={ox + wallThick / 2} y1={oy} x2={ox + wallThick / 2} y2={oy + ow} stroke="#1D4ED8" strokeWidth={2} />
            ) : (
              <g stroke="#18181B" strokeWidth={1.1} fill="none">
                <line x1={ox} y1={oy + ow} x2={ox - ow} y2={oy + ow} strokeWidth={2} />
                <path d={`M ${ox - ow} ${oy + ow} A ${ow} ${ow} 0 0 1 ${ox} ${oy}`} strokeDasharray="3 3" />
              </g>
            )}
          </g>
        );
      }
      // West: left edge in plan (x = x0), looking from west: left is North (top), right is South (bottom)
      const oy = y0 + off;
      const ox = x0;
      return (
        <g key={op.id}>
          <rect x={ox - 1} y={oy} width={wallThick + 2} height={ow} fill="#FFFFFF" stroke="#18181B" strokeWidth={1} />
          {op.type === 'window' ? (
            <line x1={ox + wallThick / 2} y1={oy} x2={ox + wallThick / 2} y2={oy + ow} stroke="#1D4ED8" strokeWidth={2} />
          ) : (
            <g stroke="#18181B" strokeWidth={1.1} fill="none">
              <line x1={ox + wallThick} y1={oy} x2={ox + wallThick + ow} y2={oy} strokeWidth={2} />
              <path d={`M ${ox + wallThick + ow} ${oy} A ${ow} ${ow} 0 0 1 ${ox + wallThick} ${oy + ow}`} strokeDasharray="3 3" />
            </g>
          )}
        </g>
      );
    };

    return (
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="w-full h-auto">
        <rect x={0} y={0} width={W} height={H} fill="#FFFFFF" />
        {/* Header text */}
        <text x={24} y={30} fontSize={14} fontWeight={700} fill="#18181B">
          PLANTEGNING — MÅLSATT
        </text>
        <text x={24} y={48} fontSize={10.5} fill="#52525B" fontFamily="JetBrains Mono, monospace">
          BYA: {geometry.footprintAreaM2.toFixed(1)} m² · BRA: {geometry.internalAreaM2.toFixed(1)} m² · Veggtykkelse: {geometry.studDepthMm + 54} mm
        </text>

        {/* North arrow */}
        <g transform={`translate(${W - 55}, 45)`}>
          <circle cx={0} cy={0} r={18} fill="none" stroke="#18181B" strokeWidth={1.2} />
          <polygon points="0,-14 -5,4 0,0 5,4" fill="#18181B" />
          <text x={0} y={14} textAnchor="middle" fontSize={9} fontWeight={700} fill="#18181B">
            N
          </text>
        </g>

        {/* Dashed roof overhang outline */}
        <rect
          x={x0 - gOver}
          y={y0 - eOver}
          width={bLen + gOver * 2}
          height={bWid + eOver * 2}
          fill="none"
          stroke="#9CA3AF"
          strokeWidth={1}
          strokeDasharray="6 4"
        />

        {/* Saltak ridge line */}
        {config.roofType === 'saltak' && (
          <line
            x1={x0 - gOver}
            y1={y0 + bWid / 2}
            x2={x0 + bLen + gOver}
            y2={y0 + bWid / 2}
            stroke="#CBD5E1"
            strokeWidth={1}
            strokeDasharray="10 4 2 4"
          />
        )}

        {/* Section A-A cut line */}
        <line
          x1={x0 + bLen * 0.5}
          y1={y0 - eOver - 25}
          x2={x0 + bLen * 0.5}
          y2={y0 + bWid + eOver + 25}
          stroke="#DC2626"
          strokeWidth={1}
          strokeDasharray="12 4 2 4"
        />
        <text x={x0 + bLen * 0.5 + 6} y={y0 - eOver - 12} fontSize={10} fontWeight={700} fill="#DC2626">
          A
        </text>
        <text x={x0 + bLen * 0.5 + 6} y={y0 + bWid + eOver + 20} fontSize={10} fontWeight={700} fill="#DC2626">
          A
        </text>

        {/* Outer wall fill & inner cavity */}
        <rect x={x0} y={y0} width={bLen} height={bWid} fill="#E4E4E0" stroke="#18181B" strokeWidth={1.8} />
        <rect
          x={x0 + wallThick}
          y={y0 + wallThick}
          width={Math.max(10, bLen - wallThick * 2)}
          height={Math.max(10, bWid - wallThick * 2)}
          fill="#FFFFFF"
          stroke="#18181B"
          strokeWidth={1.3}
        />

        {/* Doors & Windows */}
        {config.openings.map(renderOpeningInPlan)}

        {/* Cardinal labels */}
        <text x={x0 + bLen / 2} y={y0 - eOver - 8} textAnchor="middle" fontSize={10} fill="#52525B">
          NORD (BAK)
        </text>
        <text x={x0 + bLen / 2} y={y0 + bWid + eOver + 16} textAnchor="middle" fontSize={10} fill="#52525B">
          SØR (FRONT)
        </text>
        <text
          x={x0 - gOver - 12}
          y={y0 + bWid / 2}
          textAnchor="middle"
          fontSize={10}
          fill="#52525B"
          transform={`rotate(-90 ${x0 - gOver - 12} ${y0 + bWid / 2})`}
        >
          VEST
        </text>
        <text
          x={x0 + bLen + gOver + 14}
          y={y0 + bWid / 2}
          textAnchor="middle"
          fontSize={10}
          fill="#52525B"
          transform={`rotate(90 ${x0 + bLen + gOver + 14} ${y0 + bWid / 2})`}
        >
          ØST
        </text>

        {/* Inner room dimensions */}
        <text
          x={x0 + bLen / 2}
          y={y0 + bWid / 2 - 4}
          textAnchor="middle"
          fontSize={12}
          fontWeight={600}
          fill="#18181B"
        >
          ROM / INNVENDIG
        </text>
        <text
          x={x0 + bLen / 2}
          y={y0 + bWid / 2 + 14}
          textAnchor="middle"
          fontSize={11}
          fontFamily="JetBrains Mono, monospace"
          fill="#52525B"
        >
          {config.lengthMm - geometry.studDepthMm * 2} × {config.widthMm - geometry.studDepthMm * 2} mm
        </text>

        {/* Outer Dimension Lines */}
        <DimLine
          x1={x0}
          y1={y0 + bWid}
          x2={x0 + bLen}
          y2={y0 + bWid}
          label={`${config.lengthMm} mm`}
          offset={58}
        />
        <DimLine
          x1={x0 - gOver}
          y1={y0}
          x2={x0 + bLen + gOver}
          y2={y0}
          label={`Taklengde ${config.lengthMm + config.gableOverhangMm * 2} mm`}
          offset={-52}
          color="#64748B"
        />
        <DimLine
          x1={x0}
          y1={y0}
          x2={x0}
          y2={y0 + bWid}
          label={`${config.widthMm} mm`}
          offset={-58}
          vertical
        />
        <DimLine
          x1={x0 + bLen}
          y1={y0 - eOver}
          x2={x0 + bLen}
          y2={y0 + bWid + eOver}
          label={`Takbredde ${config.widthMm + config.eaveOverhangMm * 2} mm`}
          offset={54}
          vertical
          color="#64748B"
        />
      </svg>
    );
  },
);
FloorPlanSvg.displayName = 'FloorPlanSvg';

// ============================================================================
// 2. BJELKELAGSPLAN (Gulvbjelker & Pilarplassering)
// ============================================================================
const JoistPlanSvg = React.forwardRef<SVGSVGElement, { config: BuildingConfig; geometry: DerivedGeometry }>(
  ({ config, geometry }, ref) => {
    const W = 960;
    const H = 640;
    const padX = 140;
    const padY = 120;
    const scale = Math.min((W - padX * 2) / config.lengthMm, (H - padY * 2) / config.widthMm);
    const bLen = config.lengthMm * scale;
    const bWid = config.widthMm * scale;
    const x0 = (W - bLen) / 2;
    const y0 = (H - bWid) / 2;

    const rimT = Math.max(4, 48 * scale);
    const isConcreteSlab = config.floorType === 'concrete_slab';
    const joistSpacing = config.floorJoistSpacingMm ?? 600;

    if (isConcreteSlab) {
      const ringW = Math.max(8, 150 * scale);
      const rebarStep = Math.max(18, 300 * scale);
      const xBars: number[] = [];
      for (let x = x0 + ringW + 10; x < x0 + bLen - ringW - 6; x += rebarStep) {
        xBars.push(x);
      }
      const yBars: number[] = [];
      for (let y = y0 + ringW + 10; y < y0 + bWid - ringW - 6; y += rebarStep) {
        yBars.push(y);
      }

      return (
        <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="w-full h-auto">
          <rect x={0} y={0} width={W} height={H} fill="#FFFFFF" />
          <text x={24} y={30} fontSize={14} fontWeight={700} fill="#18181B">
            PLATE PÅ MARK — FUNDAMENTERING & ARMERING
          </text>
          <text x={24} y={48} fontSize={10.5} fill="#52525B" fontFamily="JetBrains Mono, monospace">
            L-kantelement 150 mm · 100 mm pukk · 200 mm EPS markisolasjon · Radonsperre · 100 mm armert B30
          </text>

          {/* EPS / Plate fill */}
          <rect
            x={x0 + ringW}
            y={y0 + ringW}
            width={Math.max(10, bLen - ringW * 2)}
            height={Math.max(10, bWid - ringW * 2)}
            fill="#EFF6FF"
            stroke="#93C5FD"
            strokeWidth={1}
          />

          {/* L-kantelement / Ringmur */}
          <rect
            x={x0}
            y={y0}
            width={bLen}
            height={bWid}
            fill="none"
            stroke="#64748B"
            strokeWidth={ringW}
            strokeOpacity={0.55}
          />
          <rect x={x0} y={y0} width={bLen} height={bWid} fill="none" stroke="#1E293B" strokeWidth={1.3} />

          {/* Armeringsnett grid */}
          {xBars.map((bx, i) => (
            <line
              key={`rx-${i}`}
              x1={bx}
              y1={y0 + ringW + 4}
              x2={bx}
              y2={y0 + bWid - ringW - 4}
              stroke="#475569"
              strokeWidth={0.9}
              strokeDasharray="4 2"
            />
          ))}
          {yBars.map((by, i) => (
            <line
              key={`ry-${i}`}
              x1={x0 + ringW + 4}
              y1={by}
              x2={x0 + bLen - ringW - 4}
              y2={by}
              stroke="#475569"
              strokeWidth={0.9}
              strokeDasharray="4 2"
            />
          ))}

          <DimLine x1={x0} y1={y0 + bWid} x2={x0 + bLen} y2={y0 + bWid} label={`${config.lengthMm} mm`} offset={52} />
          <DimLine x1={x0} y1={y0} x2={x0} y2={y0 + bWid} label={`${config.widthMm} mm`} offset={-52} vertical />

          <g transform={`translate(${x0}, ${H - 32})`}>
            <rect x={0} y={-8} width={14} height={10} fill="#CBD5E1" stroke="#1E293B" />
            <text x={20} y={1} fontSize={10} fill="#3F3F46">
              L-kantelement / ringmur
            </text>
            <rect x={165} y={-8} width={14} height={10} fill="#EFF6FF" stroke="#93C5FD" />
            <text x={185} y={1} fontSize={10} fill="#3F3F46">
              200 mm EPS + radonsperre + B30
            </text>
            <line x1={375} y1={-3} x2={395} y2={-3} stroke="#475569" strokeWidth={1.3} strokeDasharray="4 2" />
            <text x={402} y={1} fontSize={10} fill="#3F3F46">
              Armeringsnett Ø8 c/c 250
            </text>
          </g>
        </svg>
      );
    }

    const sortedJoists = [...geometry.joistXPositionsMm].sort((a, b) => a - b);

    return (
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="w-full h-auto">
        <rect x={0} y={0} width={W} height={H} fill="#FFFFFF" />
        <text x={24} y={30} fontSize={14} fontWeight={700} fill="#18181B">
          BJELKELAGSPLAN & FUNDAMENTERING
        </text>
        <text x={24} y={48} fontSize={10.5} fill="#52525B" fontFamily="JetBrains Mono, monospace">
          Bjelker: {config.floorJoistDim} mm CC {joistSpacing} ({geometry.joistXPositionsMm.length} stk)
          {config.widthMm >= 3200 ? ' + kortlinger' : ''} ·{' '}
          {config.foundationType === 'pilars'
            ? `Pilarer: ${geometry.pillarGrid.length} stk (c/c ca. ${config.pillarSpacingMm} mm)`
            : 'Ventilert ringmur + svill 48×148 mm'}
        </text>

        {/* Ringmur outline if ringmur */}
        {config.foundationType === 'ringmur' && (
          <rect
            x={x0}
            y={y0}
            width={bLen}
            height={bWid}
            fill="none"
            stroke="#9CA3AF"
            strokeWidth={Math.max(10, 200 * scale)}
            strokeOpacity={0.35}
          />
        )}

        {/* Bearers (Bæredragere along Length) */}
        {config.foundationType === 'pilars' &&
          geometry.bearerZPositionsMm.map((zMm, idx) => {
            const zy = y0 + (zMm + config.widthMm / 2) * scale;
            const bearerW = Math.max(7, 96 * scale);
            return (
              <g key={`bearer-${idx}`}>
                <rect
                  x={x0}
                  y={zy - bearerW / 2}
                  width={bLen}
                  height={bearerW}
                  fill="#FDE68A"
                  fillOpacity={0.55}
                  stroke="#B45309"
                  strokeWidth={1.1}
                  strokeDasharray="5 3"
                />
              </g>
            );
          })}

        {/* Kantbjelker */}
        <rect x={x0} y={y0} width={bLen} height={rimT} fill="#F5D0A9" stroke="#78350F" strokeWidth={1.1} />
        <rect
          x={x0}
          y={y0 + bWid - rimT}
          width={bLen}
          height={rimT}
          fill="#F5D0A9"
          stroke="#78350F"
          strokeWidth={1.1}
        />

        {/* Gulvbjelker CC 600 / CC 400 */}
        {sortedJoists.map((xMm, idx) => {
          const jx = x0 + (xMm + config.lengthMm / 2) * scale;
          return (
            <rect
              key={`joist-${idx}`}
              x={jx - rimT / 2}
              y={y0 + rimT}
              width={rimT}
              height={bWid - rimT * 2}
              fill="#F5D0A9"
              stroke="#78350F"
              strokeWidth={0.9}
            />
          );
        })}

        {/* Kortlinger (staggered mid-span blocking for spans >= 3.2 m) */}
        {config.widthMm >= 3200 &&
          sortedJoists.slice(0, -1).map((xMm, idx) => {
            const nextXMm = sortedJoists[idx + 1];
            const x1 = x0 + (xMm + 24 + config.lengthMm / 2) * scale;
            const x2 = x0 + (nextXMm - 24 + config.lengthMm / 2) * scale;
            if (x2 - x1 <= 2) return null;
            const ky = y0 + bWid / 2 + (idx % 2 === 0 ? -rimT * 0.9 : rimT * 0.9);
            return (
              <rect
                key={`kort-${idx}`}
                x={x1}
                y={ky - rimT / 2}
                width={x2 - x1}
                height={rimT}
                fill="#E7C294"
                stroke="#78350F"
                strokeWidth={0.8}
              />
            );
          })}

        {/* CC spacing callout between 2nd and 3rd joist */}
        {sortedJoists.length >= 3 && (
          <DimLine
            x1={x0 + (sortedJoists[1] + config.lengthMm / 2) * scale}
            y1={y0 + bWid / 2 - 22}
            x2={x0 + (sortedJoists[2] + config.lengthMm / 2) * scale}
            y2={y0 + bWid / 2 - 22}
            label={`CC ${joistSpacing}`}
            offset={0}
            color="#B45309"
          />
        )}

        {/* Concrete Pillars & Søylesko */}
        {config.foundationType === 'pilars' &&
          geometry.pillarGrid.map((pt, idx) => {
            const px = x0 + (pt.xMm + config.lengthMm / 2) * scale;
            const py = y0 + (pt.zMm + config.widthMm / 2) * scale;
            const r = Math.max(7, 100 * scale);
            return (
              <g key={`pil-${idx}`}>
                <circle cx={px} cy={py} r={r} fill="#CBD5E1" fillOpacity={0.8} stroke="#1E293B" strokeWidth={1.3} />
                <line x1={px - r - 3} y1={py} x2={px + r + 3} y2={py} stroke="#1D4ED8" strokeWidth={0.8} />
                <line x1={px} y1={py - r - 3} x2={px} y2={py + r + 3} stroke="#1D4ED8" strokeWidth={0.8} />
              </g>
            );
          })}

        {/* Dimension lines */}
        <DimLine x1={x0} y1={y0 + bWid} x2={x0 + bLen} y2={y0 + bWid} label={`${config.lengthMm} mm`} offset={52} />
        <DimLine x1={x0} y1={y0} x2={x0} y2={y0 + bWid} label={`${config.widthMm} mm`} offset={-52} vertical />

        {/* Legend */}
        <g transform={`translate(${x0}, ${H - 32})`}>
          <rect x={0} y={-8} width={14} height={10} fill="#F5D0A9" stroke="#78350F" />
          <text x={20} y={1} fontSize={10} fill="#3F3F46">
            Gulvbjelke {config.floorJoistDim} (CC {joistSpacing})
          </text>
          {config.foundationType === 'pilars' && (
            <>
              <rect x={190} y={-8} width={18} height={10} fill="#FDE68A" stroke="#B45309" strokeDasharray="3 2" />
              <text x={214} y={1} fontSize={10} fill="#3F3F46">
                Bæredrager 2×48x198
              </text>
              <circle cx={352} cy={-3} r={6} fill="#CBD5E1" stroke="#1E293B" />
              <text x={364} y={1} fontSize={10} fill="#3F3F46">
                Betongpilar Ø200 + søylesko ({geometry.pillarGrid.length} stk)
              </text>
            </>
          )}
        </g>
      </svg>
    );
  },
);
JoistPlanSvg.displayName = 'JoistPlanSvg';

// ============================================================================
// 2b. STENDERVERK (4 Vegger: Reisverk, sviller, overliggere & gavlspiss)
// ============================================================================
const WallFramingSvg = React.forwardRef<SVGSVGElement, { config: BuildingConfig; geometry: DerivedGeometry }>(
  ({ config, geometry }, ref) => {
    const W = 980;
    const H = 680;

    const maxSpan = Math.max(config.lengthMm, config.widthMm) + 200;
    const maxWallH = config.wallHeightMm + geometry.ridgeHeightAboveWallMm + 160;
    const scale = Math.min(350 / maxSpan, 195 / maxWallH);

    const drawWallFrame = (side: WallSide, title: string, cx: number, baseY: number) => {
      const isGable = side === 'east' || side === 'west';
      const layout = geometry.wallLayouts[side];
      const wLen = layout.wallLengthMm * scale;
      const wx0 = cx - wLen / 2;
      const toY = (yMm: number) => baseY - yMm * scale;
      const ridgeExtraMm = geometry.ridgeHeightAboveWallMm;
      const wallH = config.wallHeightMm;

      // Gable triangular studs (east/west) or pulttak high wall extension (south)
      const extraStudNodes: React.ReactNode[] = [];
      let gableSlopeLine: React.ReactNode = null;

      if (isGable && ridgeExtraMm > 20) {
        const numGableStuds = Math.max(2, Math.floor((layout.wallLengthMm - 400) / 600));
        for (let i = 1; i < numGableStuds; i++) {
          const t = i / numGableStuds;
          const gx = wx0 + t * wLen;
          const topExtra =
            config.roofType === 'saltak'
              ? ridgeExtraMm * (1 - Math.abs(t - 0.5) * 2)
              : side === 'east'
                ? ridgeExtraMm * (1 - t)
                : ridgeExtraMm * t;
          if (topExtra > 60) {
            const sw = Math.max(3, 48 * scale);
            const sh = topExtra * scale;
            extraStudNodes.push(
              <rect
                key={`gstud-${i}`}
                x={gx - sw / 2}
                y={toY(wallH + topExtra)}
                width={sw}
                height={sh}
                fill="#F5D0A9"
                stroke="#78350F"
                strokeWidth={0.85}
              />,
            );
          }
        }
        if (config.roofType === 'saltak') {
          gableSlopeLine = (
            <polyline
              points={`${wx0},${toY(wallH)} ${wx0 + wLen / 2},${toY(wallH + ridgeExtraMm)} ${wx0 + wLen},${toY(wallH)}`}
              fill="none"
              stroke="#78350F"
              strokeWidth={1.6}
            />
          );
        } else {
          const yL = side === 'east' ? toY(wallH + ridgeExtraMm) : toY(wallH);
          const yR = side === 'east' ? toY(wallH) : toY(wallH + ridgeExtraMm);
          gableSlopeLine = (
            <line x1={wx0} y1={yL} x2={wx0 + wLen} y2={yR} stroke="#78350F" strokeWidth={1.6} />
          );
        }
      } else if (!isGable && config.roofType === 'pulttak' && side === 'south' && ridgeExtraMm > 20) {
        const plateH = Math.max(2.8, 48 * scale);
        extraStudNodes.push(
          <rect
            key="pult-top"
            x={wx0}
            y={toY(wallH + ridgeExtraMm)}
            width={wLen}
            height={plateH}
            fill="#F5D0A9"
            stroke="#78350F"
            strokeWidth={0.9}
          />,
        );
        layout.verticalMembers.forEach((v, idx) => {
          if (v.role === 'stud' || v.role === 'king' || v.role === 'corner') {
            const sw = Math.max(2.8, v.widthMm * scale);
            const extH = Math.max(2, (ridgeExtraMm - 48) * scale);
            extraStudNodes.push(
              <rect
                key={`pult-ext-${idx}`}
                x={wx0 + v.xMm * scale - sw / 2}
                y={toY(wallH + ridgeExtraMm - 48)}
                width={sw}
                height={extH}
                fill="#F5D0A9"
                stroke="#78350F"
                strokeWidth={0.8}
              />,
            );
          }
        });
      }

      // Regular studs for CC 600 callout on south wall
      const regularStuds = layout.verticalMembers.filter((v) => v.role === 'stud');

      return (
        <g key={side}>
          <text
            x={cx}
            y={toY(wallH + (isGable || (config.roofType === 'pulttak' && side === 'south') ? ridgeExtraMm : 0)) - 14}
            textAnchor="middle"
            fontSize={11}
            fontWeight={700}
            fill="#18181B"
          >
            {title}
          </text>

          {/* Opening rough-opening dashed indicators */}
          {layout.openings.map((op) => {
            const ox = wx0 + op.offsetMm * scale;
            const ow = op.widthMm * scale;
            const oy = toY(op.sillHeightMm + op.heightMm);
            const oh = op.heightMm * scale;
            return (
              <g key={`op-ind-${op.id}`}>
                <rect
                  x={ox}
                  y={oy}
                  width={ow}
                  height={oh}
                  fill="#EFF6FF"
                  stroke="#3B82F6"
                  strokeWidth={0.9}
                  strokeDasharray="3 2"
                />
                <text
                  x={ox + ow / 2}
                  y={oy + oh / 2 + 3}
                  textAnchor="middle"
                  fontSize={8.5}
                  fontFamily="JetBrains Mono, monospace"
                  fill="#1D4ED8"
                >
                  {op.widthMm}×{op.heightMm}
                </text>
              </g>
            );
          })}

          {/* Horizontal plates & headers */}
          {layout.horizontalMembers.map((h, idx) => {
            const hx = wx0 + h.xStartMm * scale;
            const hw = Math.max(4, h.lengthMm * scale);
            const hy = toY(h.yStartMm + h.heightMm);
            const hh = Math.max(2.8, h.heightMm * scale);
            const isHeader = h.role === 'overligger';
            return (
              <rect
                key={`hm-${idx}`}
                x={hx}
                y={hy}
                width={hw}
                height={hh}
                fill={isHeader ? '#FDE68A' : '#F5D0A9'}
                stroke={isHeader ? '#B45309' : '#78350F'}
                strokeWidth={isHeader ? 1 : 0.85}
              />
            );
          })}

          {/* Vertical studs */}
          {layout.verticalMembers.map((v, idx) => {
            const vw = Math.max(2.8, v.widthMm * scale);
            const vx = wx0 + v.xMm * scale - vw / 2;
            const vy = toY(v.yStartMm + v.heightMm);
            const vh = Math.max(2, v.heightMm * scale);
            return (
              <rect
                key={`vm-${idx}`}
                x={vx}
                y={vy}
                width={vw}
                height={vh}
                fill="#F5D0A9"
                stroke="#78350F"
                strokeWidth={0.85}
              />
            );
          })}

          {extraStudNodes}
          {gableSlopeLine}

          {/* CC 600 callout on south wall if two adjacent regular studs exist */}
          {side === 'south' && regularStuds.length >= 2 && (
            <DimLine
              x1={wx0 + regularStuds[0].xMm * scale}
              y1={toY(wallH * 0.5)}
              x2={wx0 + regularStuds[1].xMm * scale}
              y2={toY(wallH * 0.5)}
              label="CC 600"
              color="#B45309"
            />
          )}

          {/* Wall dimensions */}
          <DimLine
            x1={wx0}
            y1={baseY}
            x2={wx0 + wLen}
            y2={baseY}
            label={`${layout.wallLengthMm} mm`}
            offset={22}
          />
          <text
            x={wx0 + wLen + 10}
            y={toY(wallH / 2)}
            fontSize={9}
            fontFamily="JetBrains Mono, monospace"
            fill="#1D4ED8"
          >
            H:{wallH}
          </text>
          {isGable && ridgeExtraMm > 20 && (
            <text
              x={wx0 + wLen + 10}
              y={toY(wallH + ridgeExtraMm * 0.6)}
              fontSize={8.5}
              fontFamily="JetBrains Mono, monospace"
              fill="#B45309"
            >
              +{Math.round(ridgeExtraMm)}
            </text>
          )}
        </g>
      );
    };

    const totalStuds = Object.values(geometry.wallLayouts).reduce(
      (acc, l) => acc + l.verticalMembers.length,
      0,
    );

    return (
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="w-full h-auto">
        <rect x={0} y={0} width={W} height={H} fill="#FFFFFF" />
        <text x={24} y={28} fontSize={14} fontWeight={700} fill="#18181B">
          STENDERVERK — ALLE 4 VEGGER (REISVERK)
        </text>
        <text x={24} y={45} fontSize={10.5} fill="#52525B" fontFamily="JetBrains Mono, monospace">
          Stendere: {config.studDim} mm CC 600 ({totalStuds} deler) · Vegghøyde: {config.wallHeightMm} mm · Dobbel toppsvill
        </text>

        {drawWallFrame('south', 'VEGG SØR (FRONT — SETT UTENFRA)', 255, 295)}
        {drawWallFrame('north', 'VEGG NORD (BAK — SETT UTENFRA)', 715, 295)}
        {drawWallFrame('east', 'VEGG ØST (GAVL — SETT UTENFRA)', 255, 585)}
        {drawWallFrame('west', 'VEGG VEST (GAVL — SETT UTENFRA)', 715, 585)}

        {/* Legend */}
        <g transform="translate(30, 654)">
          <rect x={0} y={-9} width={14} height={10} fill="#F5D0A9" stroke="#78350F" />
          <text x={20} y={0} fontSize={10} fill="#3F3F46">
            Stendere, bunnsvill &amp; dobbel toppsvill ({config.studDim})
          </text>
          <rect x={315} y={-9} width={14} height={10} fill="#FDE68A" stroke="#B45309" />
          <text x={335} y={0} fontSize={10} fill="#3F3F46">
            Overligger over dør/vindu
          </text>
          <rect x={515} y={-9} width={14} height={10} fill="#EFF6FF" stroke="#3B82F6" strokeDasharray="3 2" />
          <text x={535} y={0} fontSize={10} fill="#3F3F46">
            Utsparing / lysåpning (B×H mm)
          </text>
        </g>
      </svg>
    );
  },
);
WallFramingSvg.displayName = 'WallFramingSvg';

// ============================================================================
// 2c. TAKBJELKER / TAKSPERRER (Plan + Sperresnitt & Kappmål)
// ============================================================================
const RoofFramingSvg = React.forwardRef<SVGSVGElement, { config: BuildingConfig; geometry: DerivedGeometry }>(
  ({ config, geometry }, ref) => {
    const W = 960;
    const H = 660;

    // Left: Plan view of rafters
    const totLenMm = config.lengthMm + config.gableOverhangMm * 2;
    const totWidMm = config.widthMm + config.eaveOverhangMm * 2;
    const planScale = Math.min(380 / totLenMm, 340 / totWidMm);

    const rLen = totLenMm * planScale;
    const rWid = totWidMm * planScale;
    const planCx = 300;
    const planCy = 325;
    const rx0 = planCx - rLen / 2;
    const ry0 = planCy - rWid / 2;

    const bLen = config.lengthMm * planScale;
    const bWid = config.widthMm * planScale;
    const bx0 = planCx - bLen / 2;
    const by0 = planCy - bWid / 2;
    const wallT = Math.max(4, geometry.studDepthMm * planScale);
    const rafterT = Math.max(3.5, 48 * planScale);
    const ridgeH = Math.max(5, 48 * planScale);

    // Right: Cross-section profile of rafter cut
    const secCx = 765;
    const secBaseY = 345;
    const secMaxH = geometry.ridgeHeightAboveWallMm + geometry.rafterHeightMm + 300;
    const secScale = Math.min(250 / totWidMm, 175 / Math.max(600, secMaxH));
    const secWallSpan = config.widthMm * secScale;
    const secEave = config.eaveOverhangMm * secScale;
    const secRidgeH = geometry.ridgeHeightAboveWallMm * secScale;
    const secRafterH = Math.max(7, geometry.rafterHeightMm * secScale);
    const secWallX0 = secCx - secWallSpan / 2;
    const secWallX1 = secCx + secWallSpan / 2;
    const secEaveDrop = secEave * Math.tan(geometry.roofSlopeAngleRad);

    const isTakstoler = (config.roofStructureType ?? 'taksperrer') === 'takstoler';
    const isRidgeThroughGable =
      !isTakstoler &&
      config.roofType === 'saltak' &&
      (config.ridgeBeamExtension ?? 'wall') === 'overhang';

    const rafterCountTotal = isTakstoler
      ? geometry.rafterXPositionsMm.length
      : config.roofType === 'saltak'
        ? geometry.rafterXPositionsMm.length * 2 + (isRidgeThroughGable && config.gableOverhangMm >= 80 ? 4 : 0)
        : geometry.rafterXPositionsMm.length;

    return (
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="w-full h-auto">
        <rect x={0} y={0} width={W} height={H} fill="#FFFFFF" />
        <text x={24} y={28} fontSize={14} fontWeight={700} fill="#18181B">
          {isTakstoler
            ? 'TAKKONSTRUKSJON — TAKSTOLER (FAGVERK)'
            : 'TAKKONSTRUKSJON — TAKSPERRER & MØNEDRAGER'}
        </text>
        <text x={24} y={45} fontSize={10.5} fill="#52525B" fontFamily="JetBrains Mono, monospace">
          {config.roofType === 'saltak' ? 'Saltak' : 'Pulttak'} {config.roofAngleDeg}° ·{' '}
          {isTakstoler
            ? `Takstoler CC 600 (${rafterCountTotal} stk)`
            : `Taksperrer ${config.rafterDim} mm CC 600 (${rafterCountTotal} stk) · Kapp-lengde: ${geometry.rafterLengthMm} mm`}
        </text>

        {/* LEFT PANEL: PLAN VIEW */}
        <text x={planCx} y={82} textAnchor="middle" fontSize={11.5} fontWeight={700} fill="#18181B">
          {isTakstoler ? 'PLAN — TAKSTOLER & UTSTIKK' : 'PLAN — TAKSPERRER & BÆRING'}
        </text>

        {/* Outer roof perimeter */}
        <rect
          x={rx0}
          y={ry0}
          width={rLen}
          height={rWid}
          fill="#FAFAFA"
          stroke="#64748B"
          strokeWidth={1.1}
          strokeDasharray="6 4"
        />

        {/* Wall toppsvill perimeter */}
        <rect x={bx0} y={by0} width={bLen} height={bWid} fill="none" stroke="#3F3F46" strokeWidth={wallT} strokeOpacity={0.35} />
        <rect x={bx0} y={by0} width={bLen} height={bWid} fill="none" stroke="#3F3F46" strokeWidth={1} />

        {/* Rafters / Trusses */}
        {isTakstoler ? (
          <g>
            {config.roofType === 'saltak' && (
              <line
                x1={rx0}
                y1={planCy}
                x2={rx0 + rLen}
                y2={planCy}
                stroke="#B45309"
                strokeWidth={1}
                strokeDasharray="5 3"
              />
            )}
            {geometry.rafterXPositionsMm.map((xMm, idx) => {
              const rx = planCx + xMm * planScale - rafterT / 2;
              return (
                <rect
                  key={`truss-${idx}`}
                  x={rx}
                  y={ry0}
                  width={rafterT}
                  height={rWid}
                  fill="#F5D0A9"
                  stroke="#78350F"
                  strokeWidth={0.95}
                />
              );
            })}
            {config.gableOverhangMm >= 80 && (
              <g>
                {/* Outer barge rafters */}
                <rect x={rx0} y={ry0} width={rafterT * 0.85} height={rWid} fill="#FDE68A" stroke="#78350F" strokeWidth={0.8} />
                <rect x={rx0 + rLen - rafterT * 0.85} y={ry0} width={rafterT * 0.85} height={rWid} fill="#FDE68A" stroke="#78350F" strokeWidth={0.8} />
                {/* Outriggers */}
                {[0.2, 0.38, 0.62, 0.8].map((t, k) => (
                  <g key={`out-truss-${k}`} stroke="#78350F" strokeWidth={1.3} strokeDasharray="3 2">
                    <line x1={rx0} y1={by0 + bWid * t} x2={bx0 + bLen * 0.12} y2={by0 + bWid * t} />
                    <line x1={bx0 + bLen * 0.88} y1={by0 + bWid * t} x2={rx0 + rLen} y2={by0 + bWid * t} />
                  </g>
                ))}
              </g>
            )}
          </g>
        ) : config.roofType === 'saltak' ? (
          <g>
            {/* Mønedrager along ridge (stops at wall or goes through to gable overhang) */}
            <rect
              x={isRidgeThroughGable ? rx0 : bx0}
              y={planCy - (isRidgeThroughGable ? ridgeH * 1.4 : ridgeH) / 2}
              width={isRidgeThroughGable ? rLen : bLen}
              height={isRidgeThroughGable ? ridgeH * 1.4 : ridgeH}
              fill="#FDE68A"
              stroke="#B45309"
              strokeWidth={1.2}
            />
            {geometry.rafterXPositionsMm.map((xMm, idx) => {
              const rx = planCx + xMm * planScale - rafterT / 2;
              const isInterior = Math.abs(xMm) < config.lengthMm / 2 - 60;
              const tanA = Math.tan(geometry.roofSlopeAngleRad);
              const vRafterMm = geometry.rafterHeightMm / Math.cos(geometry.roofSlopeAngleRad);
              const collarSpanMm =
                geometry.ridgeHeightAboveWallMm >= 220 && tanA > 0.01
                  ? Math.min(
                      config.widthMm - 100,
                      ((geometry.ridgeHeightAboveWallMm * 0.62 + vRafterMm * 0.55) / tanA) * 2,
                    )
                  : 0;
              const collarLenPx = collarSpanMm * planScale;
              const ridgeW = isRidgeThroughGable ? ridgeH * 1.4 : ridgeH;
              return (
                <g key={`raf-${idx}`}>
                  {/* North slope rafter */}
                  <rect
                    x={rx}
                    y={ry0}
                    width={rafterT}
                    height={planCy - ridgeW / 2 - ry0}
                    fill="#F5D0A9"
                    stroke="#78350F"
                    strokeWidth={0.85}
                  />
                  {/* South slope rafter */}
                  <rect
                    x={rx}
                    y={planCy + ridgeW / 2}
                    width={rafterT}
                    height={ry0 + rWid - (planCy + ridgeW / 2)}
                    fill="#F5D0A9"
                    stroke="#78350F"
                    strokeWidth={0.85}
                  />
                  {/* Hanebjelke collar tie (interior rafters only) */}
                  {isInterior && collarLenPx > 6 && (
                    <line
                      x1={rx + rafterT / 2}
                      y1={planCy - collarLenPx / 2}
                      x2={rx + rafterT / 2}
                      y2={planCy + collarLenPx / 2}
                      stroke="#DC2626"
                      strokeWidth={1.1}
                      strokeDasharray="3 2"
                    />
                  )}
                </g>
              );
            })}
            {/* Gable overhang framing */}
            {config.gableOverhangMm >= 80 &&
              (isRidgeThroughGable ? (
                [rx0, rx0 + rLen - rafterT].map((gx, gIdx) => (
                  <g key={`end-raf-${gIdx}`}>
                    <rect
                      x={gx}
                      y={ry0}
                      width={rafterT}
                      height={planCy - (ridgeH * 1.4) / 2 - ry0}
                      fill="#F5D0A9"
                      stroke="#78350F"
                      strokeWidth={0.85}
                    />
                    <rect
                      x={gx}
                      y={planCy + (ridgeH * 1.4) / 2}
                      width={rafterT}
                      height={ry0 + rWid - (planCy + (ridgeH * 1.4) / 2)}
                      fill="#F5D0A9"
                      stroke="#78350F"
                      strokeWidth={0.85}
                    />
                  </g>
                ))
              ) : (
                <g>
                  <rect x={rx0} y={ry0} width={rafterT * 0.85} height={rWid} fill="#FDE68A" stroke="#78350F" strokeWidth={0.8} />
                  <rect x={rx0 + rLen - rafterT * 0.85} y={ry0} width={rafterT * 0.85} height={rWid} fill="#FDE68A" stroke="#78350F" strokeWidth={0.8} />
                  {[0.18, 0.36, 0.64, 0.82].map((t, k) => (
                    <g key={`out-raf-${k}`} stroke="#78350F" strokeWidth={1.3} strokeDasharray="3 2">
                      <line x1={rx0} y1={by0 + bWid * t} x2={bx0 + bLen * 0.12} y2={by0 + bWid * t} />
                      <line x1={bx0 + bLen * 0.88} y1={by0 + bWid * t} x2={rx0 + rLen} y2={by0 + bWid * t} />
                    </g>
                  ))}
                </g>
              ))}
          </g>
        ) : (
          <g>
            {geometry.rafterXPositionsMm.map((xMm, idx) => {
              const rx = planCx + xMm * planScale - rafterT / 2;
              return (
                <rect
                  key={`pult-raf-${idx}`}
                  x={rx}
                  y={ry0}
                  width={rafterT}
                  height={rWid}
                  fill="#F5D0A9"
                  stroke="#78350F"
                  strokeWidth={0.9}
                />
              );
            })}
            {config.gableOverhangMm >= 80 && (
              <g>
                <rect x={rx0} y={ry0} width={rafterT * 0.85} height={rWid} fill="#FDE68A" stroke="#78350F" strokeWidth={0.8} />
                <rect x={rx0 + rLen - rafterT * 0.85} y={ry0} width={rafterT * 0.85} height={rWid} fill="#FDE68A" stroke="#78350F" strokeWidth={0.8} />
                {[0.22, 0.5, 0.78].map((t, k) => (
                  <g key={`out-pult-${k}`} stroke="#78350F" strokeWidth={1.3} strokeDasharray="3 2">
                    <line x1={rx0} y1={by0 + bWid * t} x2={bx0 + bLen * 0.12} y2={by0 + bWid * t} />
                    <line x1={bx0 + bLen * 0.88} y1={by0 + bWid * t} x2={rx0 + rLen} y2={by0 + bWid * t} />
                  </g>
                ))}
              </g>
            )}
            {/* Slope direction arrow (High South -> Low North) */}
            <g stroke="#1D4ED8" fill="#1D4ED8" strokeWidth={1.4}>
              <line x1={planCx} y1={by0 + bWid * 0.72} x2={planCx} y2={by0 + bWid * 0.28} />
              <polygon points={`${planCx},${by0 + bWid * 0.24} ${planCx - 4},${by0 + bWid * 0.32} ${planCx + 4},${by0 + bWid * 0.32}`} />
              <rect x={planCx - 38} y={planCy - 8} width={76} height={15} fill="#FFFFFF" stroke="none" />
              <text x={planCx} y={planCy + 3} textAnchor="middle" fontSize={9.5} fontWeight={600} stroke="none">
                FALL {config.roofAngleDeg}° → NORD
              </text>
            </g>
          </g>
        )}

        {/* CC 600 callout between 2nd & 3rd rafter */}
        {geometry.rafterXPositionsMm.length >= 3 && (
          <DimLine
            x1={planCx + geometry.rafterXPositionsMm[1] * planScale}
            y1={by0 + bWid * 0.25}
            x2={planCx + geometry.rafterXPositionsMm[2] * planScale}
            y2={by0 + bWid * 0.25}
            label="CC 600"
            color="#B45309"
          />
        )}

        {/* Plan dimensions */}
        <DimLine
          x1={bx0}
          y1={ry0 + rWid}
          x2={bx0 + bLen}
          y2={ry0 + rWid}
          label={`Bygg ${config.lengthMm} mm`}
          offset={24}
        />
        <DimLine
          x1={rx0}
          y1={ry0 + rWid}
          x2={rx0 + rLen}
          y2={ry0 + rWid}
          label={`Taklengde ${totLenMm} mm`}
          offset={52}
          color="#64748B"
        />
        <DimLine
          x1={rx0}
          y1={ry0}
          x2={rx0}
          y2={ry0 + rWid}
          label={`Takbredde ${totWidMm} mm`}
          offset={-36}
          vertical
          color="#64748B"
        />

        {/* RIGHT PANEL: SPERREPROFIL & KAPPDETALJ */}
        <rect
          x={598}
          y={70}
          width={338}
          height={525}
          rx={6}
          fill="#FAFAF9"
          stroke="#E4E4E7"
          strokeWidth={1.2}
        />
        <text x={767} y={96} textAnchor="middle" fontSize={11.5} fontWeight={700} fill="#18181B">
          {isTakstoler ? 'TAKSTOLPROFIL & FAGVERK' : 'SPERREPROFIL & KAPPMÅL'}
        </text>

        {/* Wall supports in section */}
        <rect x={secWallX0} y={secBaseY} width={10} height={42} fill="#E4E4E0" stroke="#3F3F46" strokeWidth={1} />
        <rect
          x={secWallX1 - 10}
          y={config.roofType === 'pulttak' && !isTakstoler ? secBaseY - secRidgeH : secBaseY}
          width={10}
          height={config.roofType === 'pulttak' && !isTakstoler ? 42 + secRidgeH : 42}
          fill="#E4E4E0"
          stroke="#3F3F46"
          strokeWidth={1}
        />

        {config.roofType === 'saltak' ? (
          <g>
            {/* Left rafter / overgurt */}
            <polygon
              points={`${secWallX0 - secEave},${secBaseY + secEaveDrop} ${secCx},${secBaseY - secRidgeH} ${secCx},${secBaseY - secRidgeH - secRafterH} ${secWallX0 - secEave},${secBaseY + secEaveDrop - secRafterH}`}
              fill="#F5D0A9"
              stroke="#78350F"
              strokeWidth={1.2}
            />
            {/* Right rafter / overgurt */}
            <polygon
              points={`${secCx},${secBaseY - secRidgeH} ${secWallX1 + secEave},${secBaseY + secEaveDrop} ${secWallX1 + secEave},${secBaseY + secEaveDrop - secRafterH} ${secCx},${secBaseY - secRidgeH - secRafterH}`}
              fill="#F5D0A9"
              stroke="#78350F"
              strokeWidth={1.2}
            />
            {isTakstoler ? (
              <g>
                {/* Undergurt */}
                <rect
                  x={secWallX0}
                  y={secBaseY - 7}
                  width={secWallSpan}
                  height={7}
                  fill="#F5D0A9"
                  stroke="#78350F"
                  strokeWidth={1.1}
                />
                {/* W-fagverk */}
                <polyline
                  points={`${secCx - secWallSpan * 0.27},${secBaseY - secRidgeH * 0.46 - secRafterH * 0.45} ${secCx - secWallSpan * 0.17},${secBaseY - 3.5} ${secCx},${secBaseY - secRidgeH - secRafterH * 0.45} ${secCx + secWallSpan * 0.17},${secBaseY - 3.5} ${secCx + secWallSpan * 0.27},${secBaseY - secRidgeH * 0.46 - secRafterH * 0.45}`}
                  fill="none"
                  stroke="#78350F"
                  strokeWidth={3.2}
                  strokeLinejoin="round"
                />
              </g>
            ) : (
              <g>
                {/* Mønedrager */}
                <rect
                  x={secCx - (isRidgeThroughGable ? 6 : 4)}
                  y={secBaseY - secRidgeH - secRafterH}
                  width={isRidgeThroughGable ? 12 : 8}
                  height={isRidgeThroughGable ? Math.max(16, secRafterH + 8) : Math.max(12, secRafterH * 1.1)}
                  fill="#FDE68A"
                  stroke="#B45309"
                  strokeWidth={1.1}
                />
                {/* Hanebjelke (reaches cleanly into both rafters) */}
                {geometry.ridgeHeightAboveWallMm >= 220 && (() => {
                  const tiePxH = Math.max(5, Math.min(8, secRidgeH * 0.42));
                  const yTieBotPx = secBaseY - secRidgeH * 0.38;
                  const yTieTopPx = yTieBotPx - tiePxH;
                  const tanA = Math.tan(geometry.roofSlopeAngleRad);
                  const halfSpanBotPx = Math.min(
                    secWallSpan / 2 - 2,
                    (secRidgeH * 0.62 + secRafterH * 0.55) / Math.max(0.05, tanA),
                  );
                  const halfSpanTopPx = Math.min(
                    halfSpanBotPx,
                    Math.max(
                      4,
                      (yTieTopPx - (secBaseY - secRidgeH - secRafterH * 0.55)) / Math.max(0.05, tanA),
                    ),
                  );
                  return (
                    <polygon
                      points={`${secCx - halfSpanBotPx},${yTieBotPx} ${secCx + halfSpanBotPx},${yTieBotPx} ${secCx + halfSpanTopPx},${yTieTopPx} ${secCx - halfSpanTopPx},${yTieTopPx}`}
                      fill="#F5D0A9"
                      stroke="#DC2626"
                      strokeWidth={1}
                    />
                  );
                })()}
              </g>
            )}
            <DimLine
              x1={secWallX0}
              y1={secBaseY}
              x2={secWallX1}
              y2={secBaseY}
              label={`Spenn ${config.widthMm} mm`}
              offset={56}
            />
          </g>
        ) : (
          <g>
            {/* Pulttak single rafter / overgurt (left low = North, right high = South) */}
            <polygon
              points={`${secWallX0 - secEave},${secBaseY + secEaveDrop} ${secWallX1 + secEave},${secBaseY - secRidgeH - secEaveDrop} ${secWallX1 + secEave},${secBaseY - secRidgeH - secEaveDrop - secRafterH} ${secWallX0 - secEave},${secBaseY + secEaveDrop - secRafterH}`}
              fill="#F5D0A9"
              stroke="#78350F"
              strokeWidth={1.2}
            />
            {isTakstoler && (
              <g>
                <rect
                  x={secWallX0}
                  y={secBaseY - 7}
                  width={secWallSpan}
                  height={7}
                  fill="#F5D0A9"
                  stroke="#78350F"
                  strokeWidth={1.1}
                />
                <polyline
                  points={`${secCx - secWallSpan * 0.18},${secBaseY - 3.5} ${secCx - secWallSpan * 0.18},${secBaseY - secRidgeH * 0.32 - secRafterH * 0.4} ${secCx},${secBaseY - 3.5} ${secCx},${secBaseY - secRidgeH * 0.5 - secRafterH * 0.4} ${secCx + secWallSpan * 0.22},${secBaseY - 3.5} ${secCx + secWallSpan * 0.22},${secBaseY - secRidgeH * 0.72 - secRafterH * 0.4} ${secWallX1 - 4},${secBaseY - 3.5} ${secWallX1 - 4},${secBaseY - secRidgeH - secRafterH * 0.4}`}
                  fill="none"
                  stroke="#78350F"
                  strokeWidth={2.6}
                  strokeLinejoin="round"
                />
              </g>
            )}
            <DimLine
              x1={secWallX0}
              y1={secBaseY}
              x2={secWallX1}
              y2={secBaseY}
              label={`Spenn ${config.widthMm} mm`}
              offset={56}
            />
          </g>
        )}

        {/* Technical specs table inside right panel */}
        <g transform="translate(620, 455)" fontSize={10.5} fontFamily="JetBrains Mono, monospace">
          <text x={0} y={0} fill="#18181B" fontWeight={700} fontFamily="Inter, sans-serif">
            NØKKELMÅL TAKKONSTRUKSJON
          </text>
          <line x1={0} y1={8} x2={295} y2={8} stroke="#E4E4E7" />
          <text x={0} y={26} fill="#52525B">Bæresystem:</text>
          <text x={295} y={26} textAnchor="end" fill="#18181B" fontWeight={600}>
            {isTakstoler ? 'Takstoler (CC 600)' : `Taksperrer ${config.rafterDim}`}
          </text>
          <text x={0} y={45} fill="#52525B">
            {isTakstoler ? 'Takstol-bredde:' : 'Kapp-lengde sperre:'}
          </text>
          <text x={295} y={45} textAnchor="end" fill="#1D4ED8" fontWeight={700}>
            {isTakstoler ? `${totWidMm} mm` : `${geometry.rafterLengthMm} mm`}
          </text>
          <text x={0} y={64} fill="#52525B">Takvinkel / høyde:</text>
          <text x={295} y={64} textAnchor="end" fill="#18181B" fontWeight={600}>
            {config.roofAngleDeg}° / +{Math.round(geometry.ridgeHeightAboveWallMm)} mm
          </text>
          <text x={0} y={83} fill="#52525B">Møne / gavlutstikk:</text>
          <text x={295} y={83} textAnchor="end" fill="#18181B" fontWeight={600}>
            {isTakstoler
              ? 'Selvbærende (stikksperrer)'
              : config.roofType === 'saltak'
                ? isRidgeThroughGable
                  ? 'Gjennom gavl (bærer utstikk)'
                  : 'Stopper i gavlvegg'
                : 'Pulttak (stikksperrer)'}
          </text>
          <text x={0} y={102} fill="#52525B">Takfot / Gavlutstikk:</text>
          <text x={295} y={102} textAnchor="end" fill="#18181B" fontWeight={600}>{config.eaveOverhangMm} / {config.gableOverhangMm} mm</text>
        </g>

        {/* Legend */}
        <g transform="translate(30, 634)">
          <rect x={0} y={-9} width={14} height={10} fill="#F5D0A9" stroke="#78350F" />
          <text x={20} y={0} fontSize={10} fill="#3F3F46">
            {isTakstoler
              ? `Takstol ${config.rafterDim} (${rafterCountTotal} stk)`
              : `Taksperre ${config.rafterDim} (${rafterCountTotal} stk)`}
          </text>
          {!isTakstoler && config.roofType === 'saltak' && (
            <>
              <rect x={210} y={-9} width={14} height={10} fill="#FDE68A" stroke="#B45309" />
              <text x={230} y={0} fontSize={10} fill="#3F3F46">
                {isRidgeThroughGable ? 'Mønedrager 2×48×223' : 'Mønedrager 48×198'}
              </text>
              <line x1={375} y1={-4} x2={395} y2={-4} stroke="#DC2626" strokeWidth={1.5} strokeDasharray="3 2" />
              <text x={402} y={0} fontSize={10} fill="#3F3F46">
                Hanebjelke 48×148
              </text>
            </>
          )}
          <rect x={540} y={-9} width={14} height={10} fill="none" stroke="#64748B" strokeDasharray="3 2" />
          <text x={560} y={0} fontSize={10} fill="#3F3F46">
            Ytterkant tak / utstikk
          </text>
        </g>
      </svg>
    );
  },
);
RoofFramingSvg.displayName = 'RoofFramingSvg';

// ============================================================================
// 3. 4 FASADETEGNINGER (Sør, Nord, Øst, Vest)
// ============================================================================
const ElevationsSvg = React.forwardRef<SVGSVGElement, { config: BuildingConfig; geometry: DerivedGeometry }>(
  ({ config, geometry }, ref) => {
    const W = 980;
    const H = 680;

    const maxSpan = Math.max(config.lengthMm, config.widthMm) + config.gableOverhangMm * 2 + 400;
    const maxHeight = geometry.totalHeightMm + 400;
    const cellW = 420;
    const cellH = 265;
    const scale = Math.min((cellW - 70) / maxSpan, (cellH - 60) / maxHeight);

    const drawSingleElevation = (
      side: WallSide,
      title: string,
      cx: number,
      baseY: number,
    ) => {
      const isGable = side === 'east' || side === 'west';
      const wallLen = (isGable ? config.widthMm : config.lengthMm) * scale;
      const wx0 = cx - wallLen / 2;

      const floorY = baseY - geometry.floorTopY * scale;
      const wallTopY = baseY - geometry.wallTopY * scale;
      const ridgeH = geometry.ridgeHeightAboveWallMm * scale;
      const rafterH = geometry.rafterHeightMm * scale;
      const gOver = config.gableOverhangMm * scale;
      const eOver = config.eaveOverhangMm * scale;

      const openings = geometry.wallLayouts[side].openings;

      // Cladding hatch lines reflecting profile & board width
      const hatchLines: React.ReactNode[] = [];
      const wMm = config.claddingWidthMm || 148;
      const pitchMm =
        config.claddingProfile === 'tommermann'
          ? wMm * 1.45
          : config.claddingProfile === 'lavepanel'
            ? wMm + 22
            : config.claddingProfile === 'vestlandspanel'
              ? Math.max(70, wMm - 22)
              : config.claddingProfile === 'funkis_liggende'
                ? wMm + 10
                : config.claddingProfile === 'spile_staende'
                  ? Math.max(48, wMm * 0.45) + 18
                  : wMm;
      if (config.claddingType === 'horizontal') {
        const step = Math.max(3.5, pitchMm * scale);
        for (let y = floorY - step; y > wallTopY + 2; y -= step) {
          hatchLines.push(
            <line key={`h-${y}`} x1={wx0} y1={y} x2={wx0 + wallLen} y2={y} stroke="#BDBDB5" strokeWidth={0.75} />,
          );
        }
      } else {
        const step = Math.max(3.5, pitchMm * scale);
        for (let x = wx0 + step; x < wx0 + wallLen - 2; x += step) {
          hatchLines.push(
            <line key={`v-${x}`} x1={x} y1={wallTopY} x2={x} y2={floorY} stroke="#BDBDB5" strokeWidth={0.75} />,
          );
        }
      }

      // Roof polygon points
      let roofVisual: React.ReactNode = null;
      if (config.roofType === 'saltak') {
        if (!isGable) {
          // Langvegg (Sør/Nord): rectangular roof slope facing viewer
          const rx0 = wx0 - gOver;
          const rw = wallLen + gOver * 2;
          const roofTop = wallTopY - ridgeH - rafterH;
          const eaveDrop = eOver * Math.tan(geometry.roofSlopeAngleRad) * scale;
          const eaveBot = wallTopY + eaveDrop;
          roofVisual = (
            <g>
              <rect x={rx0} y={roofTop} width={rw} height={eaveBot - roofTop} fill="#475569" stroke="#18181B" strokeWidth={1.3} />
              {/* Israft board */}
              <rect x={rx0} y={eaveBot - 5} width={rw} height={7} fill="#F8FAFC" stroke="#18181B" strokeWidth={1} />
            </g>
          );
        } else {
          // Gavl (Øst/Vest): triangular gable + sloped roof thickness + vindskier
          const eaveDrop = eOver * Math.tan(geometry.roofSlopeAngleRad) * scale;
          const peakY = wallTopY - ridgeH;
          const eaveY = wallTopY + eaveDrop;
          const roofThick = rafterH + 8;
          roofVisual = (
            <g>
              {/* Gable triangle */}
              <polygon
                points={`${wx0},${wallTopY} ${wx0 + wallLen / 2},${peakY} ${wx0 + wallLen},${wallTopY}`}
                fill="#F4F4F0"
                stroke="#18181B"
                strokeWidth={1.2}
              />
              {/* Vindskier / Roof slope outline */}
              <polygon
                points={`${wx0 - eOver},${eaveY} ${wx0 + wallLen / 2},${peakY} ${wx0 + wallLen + eOver},${eaveY} ${wx0 + wallLen + eOver},${eaveY - roofThick} ${wx0 + wallLen / 2},${peakY - roofThick} ${wx0 - eOver},${eaveY - roofThick}`}
                fill="#F8FAFC"
                stroke="#18181B"
                strokeWidth={1.3}
              />
              {/* Top roofing cap */}
              <polyline
                points={`${wx0 - eOver - 2},${eaveY - roofThick} ${wx0 + wallLen / 2},${peakY - roofThick} ${wx0 + wallLen + eOver + 2},${eaveY - roofThick}`}
                fill="none"
                stroke="#334155"
                strokeWidth={3.5}
              />
              {/* Protruding mønedrager end grain when ridge beam carries gable overhang */}
              {(config.roofStructureType ?? 'taksperrer') === 'taksperrer' &&
                (config.ridgeBeamExtension ?? 'wall') === 'overhang' && (
                  <rect
                    x={wx0 + wallLen / 2 - 3.5}
                    y={peakY - 2}
                    width={7}
                    height={Math.max(8, rafterH * 0.55)}
                    fill="#D97706"
                    stroke="#18181B"
                    strokeWidth={0.9}
                  />
                )}
            </g>
          );
        }
      } else {
        // Pulttak (High at South, Low at North)
        const eaveDrop = eOver * Math.tan(geometry.roofSlopeAngleRad) * scale;
        const roofThick = rafterH + 8;
        if (side === 'south') {
          const highY = wallTopY - ridgeH;
          roofVisual = (
            <g>
              <rect x={wx0} y={highY} width={wallLen} height={ridgeH} fill="#F4F4F0" stroke="#18181B" strokeWidth={1.1} />
              <rect x={wx0 - gOver} y={highY - roofThick - eaveDrop} width={wallLen + gOver * 2} height={roofThick} fill="#F8FAFC" stroke="#18181B" strokeWidth={1.3} />
            </g>
          );
        } else if (side === 'north') {
          const highY = wallTopY - ridgeH;
          const lowY = wallTopY + eaveDrop;
          roofVisual = (
            <g>
              <rect x={wx0 - gOver} y={highY - roofThick - eaveDrop} width={wallLen + gOver * 2} height={lowY - (highY - roofThick - eaveDrop)} fill="#475569" stroke="#18181B" strokeWidth={1.3} />
              <rect x={wx0 - gOver} y={lowY - 6} width={wallLen + gOver * 2} height={7} fill="#F8FAFC" stroke="#18181B" strokeWidth={1} />
            </g>
          );
        } else {
          // East or West sloped profile
          const leftHigh = side === 'east';
          const yL = leftHigh ? wallTopY - ridgeH : wallTopY;
          const yR = leftHigh ? wallTopY : wallTopY - ridgeH;
          const extYL = leftHigh ? yL - eaveDrop : yL + eaveDrop;
          const extYR = leftHigh ? yR + eaveDrop : yR - eaveDrop;
          roofVisual = (
            <g>
              <polygon
                points={`${wx0},${wallTopY} ${wx0},${yL} ${wx0 + wallLen},${yR} ${wx0 + wallLen},${wallTopY}`}
                fill="#F4F4F0"
                stroke="#18181B"
                strokeWidth={1.2}
              />
              <polygon
                points={`${wx0 - eOver},${extYL} ${wx0 + wallLen + eOver},${extYR} ${wx0 + wallLen + eOver},${extYR - roofThick} ${wx0 - eOver},${extYL - roofThick}`}
                fill="#F8FAFC"
                stroke="#18181B"
                strokeWidth={1.3}
              />
            </g>
          );
        }
      }

      return (
        <g key={side}>
          <text x={cx} y={baseY - maxHeight * scale + 6} textAnchor="middle" fontSize={11.5} fontWeight={700} fill="#18181B">
            {title}
          </text>

          {/* Ground line */}
          <line x1={wx0 - gOver - 24} y1={baseY} x2={wx0 + wallLen + gOver + 24} y2={baseY} stroke="#18181B" strokeWidth={1.6} />

          {/* Foundation */}
          {config.foundationType === 'pilars' ? (
            <g fill="#CBD5E1" stroke="#334155" strokeWidth={1}>
              {[0.08, 0.5, 0.92].map((t, i) => (
                <rect
                  key={i}
                  x={wx0 + t * wallLen - 5}
                  y={baseY - geometry.bearerBottomY * scale}
                  width={10}
                  height={geometry.bearerBottomY * scale}
                />
              ))}
              {/* Floor rim */}
              <rect x={wx0} y={floorY} width={wallLen} height={(geometry.floorTopY - geometry.bearerBottomY) * scale} fill="#D6C4A8" />
            </g>
          ) : (
            <rect
              x={wx0}
              y={floorY}
              width={wallLen}
              height={geometry.floorTopY * scale}
              fill="#CBD5E1"
              stroke="#334155"
              strokeWidth={1.1}
            />
          )}

          {/* Main wall box */}
          <rect x={wx0} y={wallTopY} width={wallLen} height={floorY - wallTopY} fill="#F4F4F0" stroke="#18181B" strokeWidth={1.3} />
          {hatchLines}

          {/* Openings + valgte lister og vannbrett */}
          {openings.map((op) => {
            const ox = wx0 + op.offsetMm * scale;
            const ow = op.widthMm * scale;
            const oh = op.heightMm * scale;
            const oy = floorY - (op.sillHeightMm + op.heightMm) * scale;
            const trimStyle = config.trimStyle ?? 'klassisk';
            const sillStyle = config.sillStyle ?? 'tre_beslag';
            const sideT = trimStyle === 'enkel' ? 2.6 : trimStyle === 'listefri' ? 0 : 3.4;
            const topT =
              trimStyle === 'enkel' ? 2.6 : trimStyle === 'klassisk' ? 4.2 : trimStyle === 'sveitser' ? 5.2 : 0;
            const ears = trimStyle === 'klassisk' ? 1.5 : trimStyle === 'sveitser' ? 2.8 : 0;
            return (
              <g key={op.id}>
                {trimStyle !== 'listefri' && (
                  <g fill="#FFFFFF" stroke="#475569" strokeWidth={0.7}>
                    <rect x={ox - sideT} y={oy} width={sideT} height={oh} />
                    <rect x={ox + ow} y={oy} width={sideT} height={oh} />
                    <rect
                      x={ox - sideT - ears}
                      y={oy - topT}
                      width={ow + sideT * 2 + ears * 2}
                      height={topT}
                    />
                    {trimStyle === 'sveitser' && op.type === 'window' && (
                      <rect x={ox - sideT - 1.2} y={oy + oh} width={ow + sideT * 2 + 2.4} height={2.4} />
                    )}
                  </g>
                )}
                <rect
                  x={ox}
                  y={oy}
                  width={ow}
                  height={oh}
                  fill={op.type === 'window' ? '#DBEAFE' : '#475569'}
                  stroke="#18181B"
                  strokeWidth={1.3}
                />
                {op.type === 'window' && (
                  <rect
                    x={ox - sideT - 1.5}
                    y={oy + oh - 0.5}
                    width={ow + sideT * 2 + 3}
                    height={sillStyle === 'metall' ? 1.6 : 2.3}
                    fill={sillStyle === 'metall' ? '#334155' : '#FFFFFF'}
                    stroke="#18181B"
                    strokeWidth={0.7}
                  />
                )}
                {op.type === 'window' && op.widthMm >= 1200 && (
                  <line x1={ox + ow / 2} y1={oy} x2={ox + ow / 2} y2={oy + oh} stroke="#18181B" strokeWidth={1} />
                )}
                {op.type === 'door' && (
                  <circle cx={ox + ow - 5} cy={oy + oh * 0.52} r={1.8} fill="#E2E8F0" />
                )}
              </g>
            );
          })}

          {roofVisual}

          {/* Height label */}
          <text
            x={wx0 + wallLen + gOver + 18}
            y={baseY - (geometry.totalHeightMm * scale) / 2}
            fontSize={9.5}
            fontFamily="JetBrains Mono, monospace"
            fill="#1D4ED8"
          >
            H: {(geometry.totalHeightMm / 1000).toFixed(2)}m
          </text>
        </g>
      );
    };

    return (
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="w-full h-auto">
        <rect x={0} y={0} width={W} height={H} fill="#FFFFFF" />
        <text x={24} y={28} fontSize={14} fontWeight={700} fill="#18181B">
          FASADETEGNINGER (NORD, SØR, ØST, VEST)
        </text>
        <text x={24} y={45} fontSize={10.5} fill="#52525B" fontFamily="JetBrains Mono, monospace">
          Takvinkel: {config.roofAngleDeg}° ·{' '}
          {CLADDING_PROFILES.find((p) => p.id === config.claddingProfile)?.label ??
            (config.claddingType === 'horizontal' ? 'Liggende' : 'Stående')}{' '}
          ({config.claddingWidthMm} mm) · Mønehøyde: {geometry.totalHeightMm} mm
        </text>

        {drawSingleElevation('south', 'FASADE SØR (FRONT)', 255, 330)}
        {drawSingleElevation('north', 'FASADE NORD (BAK)', 715, 330)}
        {drawSingleElevation('east', 'FASADE ØST (GAVL)', 255, 620)}
        {drawSingleElevation('west', 'FASADE VEST (GAVL)', 715, 620)}
      </svg>
    );
  },
);
ElevationsSvg.displayName = 'ElevationsSvg';

// ============================================================================
// 4. DETALJERT PRINSIPPSNITT (Gulv, Vegg & Takfot / Israft)
// ============================================================================
const SectionDetailSvg = React.forwardRef<
  SVGSVGElement,
  { config: BuildingConfig; geometry: DerivedGeometry; layers: LayerVisibility }
>(({ config, geometry, layers }, ref) => {
  const W = 960;
  const H = 660;

  // Detail zoom of wall + floor + eave (takfot) on left/center, callouts on right
  const baseX = 240;
  const groundY = 580;
  const scale = 0.145; // 1 mm = 0.145 px -> 2400 mm = 348 px

  const floorTopY = groundY - geometry.floorTopY * scale;
  const joistBotY = groundY - geometry.joistBottomY * scale;
  const joistH = geometry.joistHeightMm * scale;
  const deckT = geometry.floorDeckThicknessMm * scale;
  const wallTopY = groundY - geometry.wallTopY * scale;
  const studW = geometry.studDepthMm * scale;
  const eaveOut = config.eaveOverhangMm * scale;
  const slopeRad = geometry.roofSlopeAngleRad;
  const rafterH = geometry.rafterHeightMm * scale;

  // Outer wall X (facing left = exterior)
  const wallInnerX = baseX + 120;
  const wallOuterX = wallInnerX - studW;

  const callout = (xTarget: number, yTarget: number, xText: number, yText: number, label: string, dim?: string) => (
    <g>
      <polyline
        points={`${xTarget},${yTarget} ${(xTarget + xText) / 2},${yText} ${xText - 6},${yText}`}
        fill="none"
        stroke="#475569"
        strokeWidth={1}
      />
      <circle cx={xTarget} cy={yTarget} r={2.8} fill="#1D4ED8" />
      <text x={xText} y={yText + 3.5} fontSize={10.5} fontWeight={600} fill="#18181B">
        {label}
        {dim && (
          <tspan fill="#1D4ED8" fontFamily="JetBrains Mono, monospace" fontWeight={500}>
            {' '}
            ({dim})
          </tspan>
        )}
      </text>
    </g>
  );

  // Roof slope helper from wallOuterX
  const slopeDx = 240;
  const slopeDy = slopeDx * Math.tan(slopeRad);
  const eaveDx = eaveOut + 30;
  const eaveDy = eaveDx * Math.tan(slopeRad);

  return (
    <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="w-full h-auto">
      <rect x={0} y={0} width={W} height={H} fill="#FFFFFF" />
      <text x={24} y={28} fontSize={14} fontWeight={700} fill="#18181B">
        PRINSIPPSNITT A-A — GULV, VEGG & TAKFOT (ISRAFT)
      </text>
      <text x={24} y={45} fontSize={10.5} fill="#52525B" fontFamily="JetBrains Mono, monospace">
        Viser aktive bygningslag · Takvinkel {config.roofAngleDeg}° · Raftutstikk {config.eaveOverhangMm} mm
      </text>

      {/* Ground Line */}
      <line x1={60} y1={groundY} x2={520} y2={groundY} stroke="#18181B" strokeWidth={2} />
      <text x={70} y={groundY + 16} fontSize={10} fill="#52525B" fontFamily="JetBrains Mono, monospace">
        Terreng +0.000
      </text>

      {/* 1. FUNDAMENT */}
      {layers.fundament && (
        <g>
          {config.floorType === 'concrete_slab' ? (
            <g>
              <rect
                x={wallOuterX - 4}
                y={floorTopY}
                width={studW + 6}
                height={groundY - floorTopY + 14}
                fill="#CBD5E1"
                stroke="#1E293B"
                strokeWidth={1.3}
              />
              {callout(wallOuterX + 12, groundY - 8, 540, 562, 'L-kantelement / ringmur', '150 mm')}
            </g>
          ) : config.foundationType === 'pilars' ? (
            <g>
              <rect
                x={wallOuterX + 5}
                y={groundY - geometry.foundationTopY * scale}
                width={32}
                height={geometry.foundationTopY * scale + 18}
                fill="#CBD5E1"
                stroke="#1E293B"
                strokeWidth={1.3}
              />
              {/* Søylesko */}
              <rect
                x={wallOuterX + 12}
                y={groundY - geometry.bearerBottomY * scale - 10}
                width={18}
                height={18}
                fill="#94A3B8"
                stroke="#1E293B"
              />
              {callout(wallOuterX + 21, groundY - 12, 540, 562, 'Betongpilar Ø200 + søylesko')}
            </g>
          ) : (
            <g>
              <rect
                x={wallOuterX - 6}
                y={groundY - geometry.foundationTopY * scale}
                width={studW + 14}
                height={geometry.foundationTopY * scale + 18}
                fill="#CBD5E1"
                stroke="#1E293B"
                strokeWidth={1.3}
              />
              <rect
                x={wallOuterX + studW + 8}
                y={groundY - 16}
                width={130}
                height={16}
                fill="#E2E8F0"
                stroke="#334155"
              />
              {callout(wallOuterX + 15, groundY - 14, 540, 562, 'Ventilert ringmur', '200 mm betong')}
            </g>
          )}
        </g>
      )}

      {/* 2a. GULVBJELKELAG / PUKK & ARMERING */}
      {layers.gulvBjelkelag && (
        <g>
          {config.floorType === 'concrete_slab' ? (
            <g>
              <rect
                x={wallOuterX + studW + 2}
                y={groundY - 14}
                width={200}
                height={14}
                fill="#9CA3AF"
                stroke="#4B5563"
                strokeWidth={0.9}
              />
              <line
                x1={wallOuterX + studW + 8}
                y1={floorTopY + deckT * 0.45}
                x2={wallOuterX + studW + 196}
                y2={floorTopY + deckT * 0.45}
                stroke="#1E293B"
                strokeWidth={1.6}
                strokeDasharray="6 3"
              />
              {callout(wallInnerX + 60, groundY - 7, 540, 532, 'Kapillærbrytende pukk + armeringsnett')}
            </g>
          ) : (
            <g>
              {/* Bæredrager / svill */}
              {config.foundationType === 'pilars' ? (
                <rect
                  x={wallOuterX + 10}
                  y={groundY - geometry.bearerTopY * scale}
                  width={22}
                  height={geometry.bearerHeightMm * scale}
                  fill="#D9C39E"
                  stroke="#78350F"
                  strokeWidth={1.2}
                />
              ) : (
                <rect
                  x={wallOuterX}
                  y={groundY - geometry.bearerTopY * scale}
                  width={studW}
                  height={geometry.bearerTopY * scale - geometry.foundationTopY * scale}
                  fill="#D9C39E"
                  stroke="#78350F"
                  strokeWidth={1.1}
                />
              )}

              {/* Gulvbjelke */}
              <rect
                x={wallOuterX}
                y={joistBotY - joistH}
                width={220}
                height={joistH}
                fill="#F5D0A9"
                stroke="#78350F"
                strokeWidth={1.2}
              />
              {callout(
                wallInnerX + 45,
                joistBotY - joistH / 2,
                540,
                532,
                `Gulvbjelkelag CC ${config.floorJoistSpacingMm ?? 600}`,
                `${config.floorJoistDim} mm`,
              )}
            </g>
          )}
        </g>
      )}

      {/* 2b. GULVTETTING (Stubbeloft, Isolasjon, Dampsperre / EPS + Radonsperre) */}
      {layers.gulvTetting && (
        <g>
          {config.floorType === 'concrete_slab' ? (
            <g>
              <rect
                x={wallOuterX + studW + 2}
                y={groundY - 40}
                width={200}
                height={26}
                fill="#DBEAFE"
                stroke="#3B82F6"
                strokeWidth={1}
              />
              <line
                x1={wallOuterX + studW + 2}
                y1={groundY - 41}
                x2={wallOuterX + studW + 202}
                y2={groundY - 41}
                stroke="#0284C7"
                strokeWidth={2}
              />
              {callout(wallInnerX + 75, groundY - 27, 540, 502, '200 mm EPS markisolasjon + radonsperre')}
            </g>
          ) : (
            config.floorType === 'insulated' && (
              <g>
                {/* Mineralull mellom bjelker */}
                <rect
                  x={wallOuterX + 8}
                  y={joistBotY - joistH + 3}
                  width={208}
                  height={joistH - 7}
                  fill="#FEF08A"
                  fillOpacity={0.88}
                  stroke="#CA8A04"
                  strokeWidth={0.8}
                />
                {/* Stubbeloft / vindsperre under */}
                <rect
                  x={wallOuterX + 4}
                  y={
                    (config.floorSubfloorType ?? 'asfaltplate') === 'vindsperreduk'
                      ? joistBotY
                      : joistBotY - 4
                  }
                  width={214}
                  height={4}
                  fill={
                    (config.floorSubfloorType ?? 'asfaltplate') === 'impregnert_bord'
                      ? '#A89F74'
                      : '#475569'
                  }
                />
                {/* PE Dampsperre på varm side */}
                <line
                  x1={wallOuterX}
                  y1={joistBotY - joistH}
                  x2={wallOuterX + 220}
                  y2={joistBotY - joistH}
                  stroke="#0284C7"
                  strokeWidth={2}
                />
                {callout(
                  wallInnerX + 85,
                  joistBotY - joistH * 0.45,
                  540,
                  502,
                  (config.floorSubfloorType ?? 'asfaltplate') === 'vindsperreduk'
                    ? 'Vindsperreduk + lekter + isolasjon + dampsperre'
                    : (config.floorSubfloorType ?? 'asfaltplate') === 'impregnert_bord'
                      ? 'Imp. stubbeloftsbord + isolasjon + dampsperre'
                      : '12 mm asfaltplate + isolasjon + dampsperre',
                )}
              </g>
            )
          )}
        </g>
      )}

      {/* 2c. GULVDEKKE (Overgulv / Betongplate) */}
      {layers.gulvDekke && (
        <g>
          {config.floorType === 'concrete_slab' ? (
            <g>
              <rect
                x={wallOuterX + studW + 2}
                y={floorTopY}
                width={200}
                height={deckT}
                fill="#CBD5E1"
                stroke="#334155"
                strokeWidth={1.2}
              />
              {callout(wallInnerX + 60, floorTopY + deckT / 2, 540, 472, '100 mm støpt betongplate B30')}
            </g>
          ) : (
            <g>
              <rect
                x={wallOuterX}
                y={floorTopY}
                width={220}
                height={deckT}
                fill={
                  (config.floorDeckMaterial ??
                    (config.floorType === 'insulated' ? 'gulvspon' : 'terrassebord')) === 'gulvspon'
                    ? '#E0B684'
                    : (config.floorDeckMaterial ?? 'terrassebord') === 'tregulv'
                      ? '#F5D0A9'
                      : '#B5A87D'
                }
                stroke="#78350F"
                strokeWidth={1.2}
              />
              {callout(
                wallInnerX + 60,
                floorTopY + deckT / 2,
                540,
                472,
                config.floorType === 'insulated'
                  ? (config.floorDeckMaterial ?? 'gulvspon') === 'tregulv'
                    ? '21×120 furu gulvbord'
                    : '22 mm gulvsponplater'
                  : (config.floorDeckMaterial ?? 'terrassebord') === 'tregulv'
                    ? '21×120 furu gulvbord (uisolert)'
                    : '28×120 imp. terrassebord (uisolert)',
              )}
            </g>
          )}
        </g>
      )}

      {/* 3. REISVERK (Veggstender, sviller, taksperre) */}
      {layers.reisverk && (
        <g>
          {/* Bunnsvill */}
          <rect x={wallOuterX} y={floorTopY - 8} width={studW} height={8} fill="#F5D0A9" stroke="#78350F" strokeWidth={1.1} />
          {/* Stender + isolasjon */}
          <rect
            x={wallOuterX}
            y={wallTopY + 16}
            width={studW}
            height={floorTopY - wallTopY - 24}
            fill="#F5D0A9"
            stroke="#78350F"
            strokeWidth={1.2}
          />
          {/* Dobbel toppsvill */}
          <rect x={wallOuterX} y={wallTopY + 8} width={studW} height={8} fill="#F5D0A9" stroke="#78350F" strokeWidth={1.1} />
          <rect x={wallOuterX} y={wallTopY} width={studW} height={8} fill="#F5D0A9" stroke="#78350F" strokeWidth={1.1} />

          {/* Taksperre / overgurt */}
          <polygon
            points={`${wallOuterX - eaveDx},${wallTopY + eaveDy} ${wallInnerX + slopeDx},${wallTopY - slopeDy} ${wallInnerX + slopeDx},${wallTopY - slopeDy - rafterH} ${wallOuterX - eaveDx},${wallTopY + eaveDy - rafterH}`}
            fill="#F5D0A9"
            stroke="#78350F"
            strokeWidth={1.3}
          />
          {(config.roofStructureType ?? 'taksperrer') === 'takstoler' && (
            <rect
              x={wallOuterX + 2}
              y={wallTopY - 12}
              width={studW + slopeDx + 120 - 2}
              height={12}
              fill="#F5D0A9"
              stroke="#78350F"
              strokeWidth={1.2}
            />
          )}

          {callout(wallOuterX + studW / 2, (floorTopY + wallTopY) / 2 + 20, 540, 406, 'Stenderverk CC 600 + dobbel toppsvill', `${config.studDim} mm`)}
          {callout(
            wallInnerX + 90,
            wallTopY - 32 - rafterH / 2,
            540,
            225,
            (config.roofStructureType ?? 'taksperrer') === 'takstoler'
              ? 'Takstol (overgurt + undergurt)'
              : 'Taksperre CC 600',
            `${config.rafterDim} mm`,
          )}
        </g>
      )}

      {/* 4. VINDSPERRE & UNDERTAK */}
      {layers.vindsperre && (
        <g>
          <rect x={wallOuterX - 4} y={wallTopY} width={4} height={floorTopY - wallTopY} fill="#475569" />
          {/* Undertak rupanel */}
          <polygon
            points={`${wallOuterX - eaveDx},${wallTopY + eaveDy - rafterH} ${wallInnerX + slopeDx},${wallTopY - slopeDy - rafterH} ${wallInnerX + slopeDx},${wallTopY - slopeDy - rafterH - 5} ${wallOuterX - eaveDx},${wallTopY + eaveDy - rafterH - 5}`}
            fill="#94A3B8"
            stroke="#334155"
            strokeWidth={0.8}
          />
          {callout(wallOuterX - 2, (floorTopY + wallTopY) / 2 - 20, 540, 372, 'Vindsperre yttervegg', '12 mm / duk')}
          {callout(wallInnerX + 60, wallTopY - 24 - rafterH - 3, 540, 190, 'Undertak rupanel + papp', '18x120 mm')}
        </g>
      )}

      {/* 5a. LEKTING (Vegg utlekting/spikerslag, musebånd + Tak sløyfer/taklekter) */}
      {layers.lekting && (
        <g>
          {/* Vegg utlekting / spikerslag */}
          <rect x={wallOuterX - 9} y={wallTopY} width={5} height={floorTopY - wallTopY - 2} fill="#FDE68A" stroke="#78350F" strokeWidth={0.7} />

          {/* Musebånd (galvanisert L-profil under lekting/kledning) */}
          <polyline
            points={`${wallOuterX - 4},${floorTopY - 12} ${wallOuterX - 4},${floorTopY} ${wallOuterX - 13},${floorTopY} ${wallOuterX - 13},${floorTopY - 3}`}
            fill="none"
            stroke="#334155"
            strokeWidth={1.8}
          />

          {/* Tak sløyfe + lekt */}
          <polygon
            points={`${wallOuterX - eaveDx},${wallTopY + eaveDy - rafterH - 5} ${wallInnerX + slopeDx},${wallTopY - slopeDy - rafterH - 5} ${wallInnerX + slopeDx},${wallTopY - slopeDy - rafterH - 13} ${wallOuterX - eaveDx},${wallTopY + eaveDy - rafterH - 13}`}
            fill="#FDE68A"
            stroke="#78350F"
            strokeWidth={0.8}
          />
          {callout(
            wallOuterX - 6.5,
            (floorTopY + wallTopY) / 2 - 55,
            540,
            340,
            config.claddingType === 'horizontal' ? 'Utlekting vegg (vertikal CC 600)' : 'Spikerslag vegg (horisontal CC 600)',
            '23x48 mm',
          )}
          {callout(wallOuterX - 9, floorTopY - 1, 540, 442, 'Musebånd / musesperre', 'galv. stål')}
          {callout(wallInnerX + 35, wallTopY - 14 - rafterH - 9, 540, 155, 'Sløyfer 23x48 + taklekter 30x48')}
        </g>
      )}

      {/* 5b. YTTERKLEDNING */}
      {layers.kledning && (
        <g>
          <rect x={wallOuterX - 15} y={wallTopY} width={6} height={floorTopY - wallTopY} fill="#64748B" stroke="#18181B" strokeWidth={1} />
          {callout(
            wallOuterX - 12,
            (floorTopY + wallTopY) / 2 - 90,
            540,
            308,
            CLADDING_PROFILES.find((p) => p.id === config.claddingProfile)?.label ??
              (config.claddingType === 'horizontal' ? 'Liggende kledning' : 'Stående kledning'),
            `19x${config.claddingWidthMm} mm`,
          )}
        </g>
      )}

      {/* 6. DETALJER & TEKKING (Israft, takrenne, tekking) */}
      {layers.detaljer && (
        <g>
          {/* Taktekking */}
          <polygon
            points={`${wallOuterX - eaveDx - 6},${wallTopY + eaveDy - rafterH - 13} ${wallInnerX + slopeDx},${wallTopY - slopeDy - rafterH - 13} ${wallInnerX + slopeDx},${wallTopY - slopeDy - rafterH - 22} ${wallOuterX - eaveDx - 6},${wallTopY + eaveDy - rafterH - 22}`}
            fill="#1E293B"
          />
          {/* Israft / Takfotbord */}
          <rect
            x={wallOuterX - eaveDx - 5}
            y={wallTopY + eaveDy - rafterH - 10}
            width={6}
            height={28}
            fill="#FFFFFF"
            stroke="#18181B"
            strokeWidth={1.1}
          />
          {/* Takrenne */}
          <path
            d={`M ${wallOuterX - eaveDx - 18} ${wallTopY + eaveDy - rafterH - 4} Q ${wallOuterX - eaveDx - 12} ${wallTopY + eaveDy - rafterH + 8} ${wallOuterX - eaveDx - 5} ${wallTopY + eaveDy - rafterH - 4}`}
            fill="#CBD5E1"
            stroke="#1E293B"
            strokeWidth={1.2}
          />
          {/* Valgfri innkledning under takfot (raftekledning) */}
          {config.eaveEnclosure !== 'open' && (
            <>
              <polygon
                points={`${wallOuterX - eaveDx},${wallTopY + eaveDy} ${wallOuterX - 15},${wallTopY + 15 * Math.tan(slopeRad)} ${wallOuterX - 15},${wallTopY + 15 * Math.tan(slopeRad) + 4} ${wallOuterX - eaveDx},${wallTopY + eaveDy + 4}`}
                fill={config.eaveEnclosure === 'closed_white' ? '#FFFFFF' : '#64748B'}
                stroke="#18181B"
                strokeWidth={0.9}
              />
              {callout(
                wallOuterX - eaveDx * 0.55,
                wallTopY + eaveDy * 0.55 + 2,
                540,
                288,
                `Underkledning takfot (${config.eaveEnclosure === 'closed_white' ? 'hvit' : 'kledning'})`,
                '19x98 mm',
              )}
            </>
          )}
          {callout(wallInnerX + 10, wallTopY - 6 - rafterH - 17, 540, 120, `Taktekking (${config.roofingMaterial})`)}
          {callout(wallOuterX - eaveDx - 10, wallTopY + eaveDy - rafterH + 4, 540, 260, 'Israft (takfotbord) 22x148 + takrenne')}
        </g>
      )}

      {/* Wall height dimension */}
      <DimLine
        x1={wallOuterX - 45}
        y1={wallTopY}
        x2={wallOuterX - 45}
        y2={floorTopY}
        label={`Vegghøyde ${config.wallHeightMm} mm`}
        offset={-40}
        vertical
      />
    </svg>
  );
});
SectionDetailSvg.displayName = 'SectionDetailSvg';
