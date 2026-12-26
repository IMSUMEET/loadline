import {
  getLbAlgorithmMeta,
  resolveApiGatewaySpecs,
  resolveCacheSpecs,
  resolveDatabaseSpecs,
  resolveServerHardware,
  type ComponentAccent,
  type ComponentConfig,
  type ComponentType,
  type HealthStatus,
} from '../../../engine';

export interface IsometricArtProps {
  status: HealthStatus;
  config?: ComponentConfig;
  pattern?: string;
  accent?: ComponentAccent;
  isDown?: boolean;
  isSelected?: boolean;
  hideBadges?: boolean;
}

export interface AccentPalette {
  id: ComponentAccent;
  label: string;
  swatch: string;
  topLight: string;
  topTint: string;
  leftDark: string;
  rightMid: string;
  stroke: string;
  heroStart: string;
  heroEnd: string;
  sideStart: string;
  sideEnd: string;
  trim: string;
}

export const COMPONENT_ACCENTS: Record<ComponentAccent, AccentPalette> = {
  graphite: {
    id: 'graphite',
    label: 'Graphite',
    swatch: '#334155',
    topLight: '#F8FAFC',
    topTint: '#CBD5E1',
    leftDark: '#1E293B',
    rightMid: '#475569',
    stroke: '#0F172A',
    heroStart: '#475569',
    heroEnd: '#1E293B',
    sideStart: '#94A3B8',
    sideEnd: '#475569',
    trim: '#10B981',
  },
  emerald: {
    id: 'emerald',
    label: 'Emerald',
    swatch: '#10B981',
    topLight: '#ECFDF5',
    topTint: '#A7F3D0',
    leftDark: '#065F46',
    rightMid: '#059669',
    stroke: '#064E3B',
    heroStart: '#10B981',
    heroEnd: '#047857',
    sideStart: '#34D399',
    sideEnd: '#059669',
    trim: '#34D399',
  },
  teal: {
    id: 'teal',
    label: 'Teal',
    swatch: '#14B8A6',
    topLight: '#F0FDFA',
    topTint: '#99F6E4',
    leftDark: '#115E59',
    rightMid: '#0D9488',
    stroke: '#134E4A',
    heroStart: '#14B8A6',
    heroEnd: '#0F766E',
    sideStart: '#2DD4BF',
    sideEnd: '#0D9488',
    trim: '#2DD4BF',
  },
  amber: {
    id: 'amber',
    label: 'Amber',
    swatch: '#F59E0B',
    topLight: '#FFFBEB',
    topTint: '#FDE68A',
    leftDark: '#92400E',
    rightMid: '#D97706',
    stroke: '#78350F',
    heroStart: '#F59E0B',
    heroEnd: '#B45309',
    sideStart: '#FBBF24',
    sideEnd: '#D97706',
    trim: '#FBBF24',
  },
  orange: {
    id: 'orange',
    label: 'Coral',
    swatch: '#F97316',
    topLight: '#FFF7ED',
    topTint: '#FED7AA',
    leftDark: '#9A3412',
    rightMid: '#EA580C',
    stroke: '#7C2D12',
    heroStart: '#F97316',
    heroEnd: '#C2410C',
    sideStart: '#FB923C',
    sideEnd: '#EA580C',
    trim: '#FB923C',
  },
  rose: {
    id: 'rose',
    label: 'Ruby',
    swatch: '#F43F5E',
    topLight: '#FFF1F2',
    topTint: '#FECDD3',
    leftDark: '#9F1239',
    rightMid: '#E11D48',
    stroke: '#881337',
    heroStart: '#F43F5E',
    heroEnd: '#BE123C',
    sideStart: '#FB7185',
    sideEnd: '#E11D48',
    trim: '#FB7185',
  },
  violet: {
    id: 'violet',
    label: 'Violet',
    swatch: '#8B5CF6',
    topLight: '#F5F3FF',
    topTint: '#DDD6FE',
    leftDark: '#5B21B6',
    rightMid: '#7C3AED',
    stroke: '#4C1D95',
    heroStart: '#8B5CF6',
    heroEnd: '#6D28D9',
    sideStart: '#A78BFA',
    sideEnd: '#7C3AED',
    trim: '#A78BFA',
  },
  sky: {
    id: 'sky',
    label: 'Ocean',
    swatch: '#0EA5E9',
    topLight: '#F0F9FF',
    topTint: '#BAE6FD',
    leftDark: '#0369A1',
    rightMid: '#0284C7',
    stroke: '#0C4A6E',
    heroStart: '#3B82F6',
    heroEnd: '#4338CA',
    sideStart: '#38BDF8',
    sideEnd: '#2563EB',
    trim: '#38BDF8',
  },
};

export const COMPONENT_ACCENT_LIST: AccentPalette[] = Object.values(COMPONENT_ACCENTS);

/**
 * 2.5D Isometric Sculpted "Users & Clients" Component.
 * Customizable across all 8 hardware color themes with shape-hugging selection outline.
 */
function UsersIsometricArt({ status, accent = 'sky', isDown, isSelected }: IsometricArtProps) {
  const pal = COMPONENT_ACCENTS[accent] ?? COMPONENT_ACCENTS.sky;
  const isCrashed = status === 'failed';
  const isWarning = status === 'warning' || status === 'critical';

  const baseTop = isDown
    ? '#E2E8F0'
    : isCrashed
      ? '#FEE2E2'
      : isWarning
        ? '#FEF3C7'
        : pal.topTint;
  const baseLeft = isDown
    ? '#CBD5E1'
    : isCrashed
      ? '#FCA5A5'
      : isWarning
        ? '#FCD34D'
        : pal.sideStart;
  const baseRight = isDown
    ? '#94A3B8'
    : isCrashed
      ? '#F87171'
      : isWarning
        ? '#F59E0B'
        : pal.rightMid;
  const baseStroke = isSelected
    ? '#2563EB'
    : isDown
      ? '#94A3B8'
      : isCrashed
        ? '#DC2626'
        : pal.stroke;

  const gradHeroId = `iso-hero-${pal.id}-${isDown ? 'd' : 'a'}`;
  const gradSideId = `iso-side-${pal.id}-${isDown ? 'd' : 'a'}`;
  const gradTopId = `iso-top-${pal.id}-${status}-${isDown ? 'd' : 'a'}`;

  return (
    <svg
      viewBox="0 0 156 118"
      className="w-[148px] h-[112px] overflow-visible select-none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradHeroId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={isDown ? '#94A3B8' : pal.heroStart} />
          <stop offset="100%" stopColor={isDown ? '#64748B' : pal.heroEnd} />
        </linearGradient>
        <linearGradient id={gradSideId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={isDown ? '#CBD5E1' : pal.sideStart} />
          <stop offset="100%" stopColor={isDown ? '#94A3B8' : pal.sideEnd} />
        </linearGradient>
        <linearGradient id={gradTopId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.94" />
          <stop offset="100%" stopColor={baseTop} stopOpacity="0.96" />
        </linearGradient>
        <filter id="iso-soft-shadow" x="-20%" y="-20%" width="140%" height="145%">
          <feDropShadow dx="0" dy="8" stdDeviation="6" floodColor="#0F172A" floodOpacity="0.14" />
        </filter>
      </defs>

      {/* Shape-hugging 2.5D isometric selection outline */}
      {isSelected && (
        <path
          d="M 78 36 L 143 68 L 143 82 L 78 113 L 13 82 L 13 68 Z"
          fill="#2563EB"
          fillOpacity="0.06"
          stroke="#2563EB"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      )}

      {/* Grounded isometric shadow */}
      <polygon points="78,108 140,78 78,52 16,78" fill="#0F172A" fillOpacity="0.1" />

      {/* 2.5D Isometric Floating Pedestal Tile */}
      <g filter="url(#iso-soft-shadow)">
        <polygon
          points="20,70 78,98 78,107 20,79"
          fill={baseLeft}
          stroke={baseStroke}
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <polygon
          points="136,70 78,98 78,107 136,79"
          fill={baseRight}
          stroke={baseStroke}
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <polygon
          points="78,42 136,70 78,98 20,70"
          fill={`url(#${gradTopId})`}
          stroke={baseStroke}
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <polygon
          points="78,48 126,70 78,92 30,70"
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity="0.7"
          strokeWidth="1"
        />
      </g>

      {/* Subtle traffic signal arcs */}
      {!isDown && (
        <g fill="none" stroke={pal.trim} strokeLinecap="round" opacity="0.6">
          <path d="M 54 16 Q 78 4 102 16" strokeWidth="1.8" strokeDasharray="3 3" />
          <path d="M 62 23 Q 78 15 94 23" strokeWidth="1.6" />
        </g>
      )}

      {/* Left Rear 2.5D User Figure */}
      <g transform="translate(46, 38)">
        <ellipse cx="12" cy="30" rx="10" ry="4.5" fill="#0F172A" fillOpacity="0.12" />
        <path
          d="M 3 27 C 3 19.5 7 16 12 16 C 17 16 21 19.5 21 27 C 21 29.5 17 31 12 31 C 7 31 3 29.5 3 27 Z"
          fill={`url(#${gradSideId})`}
          stroke="#FFFFFF"
          strokeWidth="1.2"
        />
        <circle cx="12" cy="9.5" r="5.5" fill={`url(#${gradSideId})`} stroke="#FFFFFF" strokeWidth="1.2" />
        <circle cx="10.2" cy="7.8" r="1.4" fill="#FFFFFF" fillOpacity="0.5" />
      </g>

      {/* Right Rear 2.5D User Figure */}
      <g transform="translate(86, 38)">
        <ellipse cx="12" cy="30" rx="10" ry="4.5" fill="#0F172A" fillOpacity="0.12" />
        <path
          d="M 3 27 C 3 19.5 7 16 12 16 C 17 16 21 19.5 21 27 C 21 29.5 17 31 12 31 C 7 31 3 29.5 3 27 Z"
          fill={`url(#${gradSideId})`}
          stroke="#FFFFFF"
          strokeWidth="1.2"
        />
        <circle cx="12" cy="9.5" r="5.5" fill={`url(#${gradSideId})`} stroke="#FFFFFF" strokeWidth="1.2" />
        <circle cx="10.2" cy="7.8" r="1.4" fill="#FFFFFF" fillOpacity="0.5" />
      </g>

      {/* Center Foreground Hero 2.5D User Figure */}
      <g transform="translate(61, 26)">
        <ellipse cx="17" cy="49" rx="14" ry="6" fill="#0F172A" fillOpacity="0.18" />
        <path
          d="M 4 44 C 4 32.5 9.8 27 17 27 C 24.2 27 30 32.5 30 44 C 30 47.8 24.2 50 17 50 C 9.8 50 4 47.8 4 44 Z"
          fill={`url(#${gradHeroId})`}
          stroke="#FFFFFF"
          strokeWidth="1.5"
        />
        <circle cx="17" cy="17.5" r="7.5" fill={`url(#${gradHeroId})`} stroke="#FFFFFF" strokeWidth="1.5" />
        <circle cx="14.5" cy="15" r="2" fill="#FFFFFF" fillOpacity="0.45" />
      </g>

      {/* Crisp Floating 2.5D Client Device */}
      <g transform="translate(106, 56)">
        <rect
          x="0"
          y="0"
          width="17"
          height="24"
          rx="3.5"
          fill="#0F172A"
          stroke="#FFFFFF"
          strokeWidth="1.4"
          transform="skewY(-18)"
        />
        <rect
          x="2.5"
          y="3.5"
          width="12"
          height="15.5"
          rx="1.5"
          fill={isDown ? '#64748B' : pal.trim}
          transform="skewY(-18)"
        />
        <line
          x1="4.5"
          y1="7"
          x2="12"
          y2="7"
          stroke="#FFFFFF"
          strokeWidth="1.4"
          strokeLinecap="round"
          transform="skewY(-18)"
        />
        <line
          x1="4.5"
          y1="10.5"
          x2="9.5"
          y2="10.5"
          stroke="#FFFFFF"
          strokeOpacity="0.7"
          strokeWidth="1.4"
          strokeLinecap="round"
          transform="skewY(-18)"
        />
      </g>
    </svg>
  );
}

/**
 * Single crisp, realistic 2.5D Isometric Server Rack Tower anchored to floorBaseY.
 * Visually grows taller & gains glowing 1U rack bays as you vertically scale S -> M -> L -> XL -> MAX
 * (or customize vCPUs in Developer Mode)!
 */
function ServerIsometricArt({
  status,
  config,
  pattern,
  accent = 'graphite',
  isDown,
  isSelected,
  hideBadges,
}: IsometricArtProps) {
  const pal = COMPONENT_ACCENTS[accent] ?? COMPONENT_ACCENTS.graphite;
  const hw = resolveServerHardware(config);

  const isCrashed = status === 'failed';
  const isCritical = status === 'critical';
  const isWarning = status === 'warning';
  const isHealthy = status === 'healthy';

  const strokeColor = isSelected
    ? '#2563EB'
    : isDown
      ? '#64748B'
      : isCrashed
        ? '#7F1D1D'
        : isWarning || isCritical
          ? '#92400E'
          : pal.stroke;

  const ledColor = isDown
    ? '#64748B'
    : isCrashed || isCritical
      ? '#FB7185'
      : isWarning
        ? '#FBBF24'
        : isHealthy
          ? '#34D399'
          : pal.trim;

  const leftFace = isDown
    ? '#475569'
    : isCrashed
      ? '#991B1B'
      : isWarning || isCritical
        ? '#92400E'
        : pal.leftDark;
  const rightFace = isDown
    ? '#94A3B8'
    : isCrashed
      ? '#DC2626'
      : isWarning || isCritical
        ? '#D97706'
        : pal.rightMid;
  const topTint = isDown
    ? '#CBD5E1'
    : isCrashed
      ? '#FECACA'
      : isWarning || isCritical
        ? '#FDE68A'
        : pal.topTint;

  const roleSymbol: 'code' | 'web' | 'cpu' | 'worker' =
    pattern === 'Web Server'
      ? 'web'
      : pattern === 'Compute API'
        ? 'cpu'
        : pattern === 'Background Worker'
          ? 'worker'
          : 'code';

  const cx = 78;
  const floorBaseY = 108;
  const halfW = 39;
  const depthY = 19.5;
  const height = hw.towerHeight;
  const topY = floorBaseY - height - depthY * 2;
  const bayCount = hw.bayCount;
  const padFrac = 0.12;
  const usableFrac = 1 - padFrac * 2;
  const baySpan = usableFrac / bayCount;
  const ventCount = Math.max(2, bayCount + 1);

  return (
    <svg
      viewBox="0 0 156 118"
      className="w-[148px] h-[112px] overflow-visible select-none"
      aria-hidden="true"
    >
      {/* Shape-hugging 2.5D isometric selection contour (adapts dynamically to tower height!) */}
      {isSelected && (
        <path
          d={`M ${cx} ${topY - 5} L ${cx + halfW + 5} ${topY + depthY - 2} L ${cx + halfW + 5} ${floorBaseY - depthY + 3} L ${cx} ${floorBaseY + 6} L ${cx - halfW - 5} ${floorBaseY - depthY + 3} L ${cx - halfW - 5} ${topY + depthY - 2} Z`}
          fill="#2563EB"
          fillOpacity="0.06"
          stroke="#2563EB"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      )}

      <g opacity={isDown ? 0.65 : 1}>
        {/* Grounded contact shadow */}
        <polygon
          points={`${cx},${floorBaseY + 3} ${cx + halfW + 5},${floorBaseY - depthY + 2} ${cx},${floorBaseY - depthY * 2 + 1} ${cx - halfW - 5},${floorBaseY - depthY + 2}`}
          fill="#0F172A"
          fillOpacity="0.14"
        />

        {/* Front-Left Rack Face (holds 1..5 recessed 1U server blade bays) */}
        <polygon
          points={`${cx - halfW},${topY + depthY} ${cx},${topY + depthY * 2} ${cx},${floorBaseY} ${cx - halfW},${floorBaseY - depthY}`}
          fill={leftFace}
          stroke={strokeColor}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />

        {/* 1..5 crisp 1U server drive bays + glowing status LEDs */}
        {Array.from({ length: bayCount }).map((_, i) => {
          const frac = padFrac + i * baySpan;
          const sy = topY + depthY + height * frac;
          const insetX = 5;
          const x1 = cx - halfW + insetX;
          const y1 = sy + (insetX / halfW) * depthY;
          const x2 = cx - insetX;
          const y2 = sy + depthY - (insetX / halfW) * depthY;
          const bayH = Math.max(5.5, height * baySpan * 0.72);
          return (
            <g key={i}>
              <polygon
                points={`${x1},${y1} ${x2},${y2} ${x2},${y2 + bayH} ${x1},${y1 + bayH}`}
                fill="#0B1120"
                fillOpacity="0.58"
                stroke="#FFFFFF"
                strokeOpacity="0.18"
                strokeWidth="0.7"
              />
              <line
                x1={x1 + 3.5}
                y1={y1 + bayH * 0.52 + 1.2}
                x2={x1 + (x2 - x1) * 0.56}
                y2={y1 + (y2 - y1) * 0.52 + bayH * 0.52}
                stroke="#FFFFFF"
                strokeOpacity="0.42"
                strokeWidth="1.35"
                strokeLinecap="round"
              />
              <circle cx={x2 - 4} cy={y2 + bayH * 0.45 - 1.2} r="1.9" fill={ledColor} />
            </g>
          );
        })}

        {/* Front-Right Metallic Side Face */}
        <polygon
          points={`${cx + halfW},${topY + depthY} ${cx},${topY + depthY * 2} ${cx},${floorBaseY} ${cx + halfW},${floorBaseY - depthY}`}
          fill={rightFace}
          stroke={strokeColor}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />

        {/* Metallic thermal cooling vents */}
        {Array.from({ length: ventCount }).map((_, i) => {
          const frac = 0.2 + (i / Math.max(1, ventCount)) * 0.65;
          const vy = topY + depthY + height * frac;
          return (
            <line
              key={i}
              x1={cx + 6}
              y1={vy + depthY - 3}
              x2={cx + halfW - 5}
              y2={vy + 2.5}
              stroke="#FFFFFF"
              strokeOpacity="0.34"
              strokeWidth="1.45"
              strokeLinecap="round"
            />
          );
        })}

        {/* Extra trim light bar on XL / Metal flagship towers */}
        {hw.bayCount >= 4 && (
          <line
            x1={cx + 5}
            y1={floorBaseY - 7}
            x2={cx + halfW - 5}
            y2={floorBaseY - depthY - 4}
            stroke={ledColor}
            strokeWidth="2.1"
            strokeLinecap="round"
            opacity="0.88"
          />
        )}

        {/* Brushed Metallic Top Isometric Cap */}
        <polygon
          points={`${cx},${topY} ${cx + halfW},${topY + depthY} ${cx},${topY + depthY * 2} ${cx - halfW},${topY + depthY}`}
          fill={topTint}
          stroke={strokeColor}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <polygon
          points={`${cx},${topY + 2.5} ${cx + halfW - 4},${topY + depthY} ${cx},${topY + depthY * 2 - 2.5} ${cx - halfW + 4},${topY + depthY}`}
          fill="#FFFFFF"
          fillOpacity="0.54"
        />

        {/* Role emblem on top deck */}
        <g
          transform={`translate(${cx}, ${topY + depthY})`}
          stroke={isDown ? '#64748B' : pal.stroke}
          strokeWidth="1.65"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
          opacity="0.84"
        >
          {roleSymbol === 'code' && (
            <>
              <polyline points="-6,-2 -10,0 -6,2" />
              <polyline points="6,-2 10,0 6,2" />
              <line x1="-1.8" y1="2.8" x2="1.8" y2="-2.8" />
            </>
          )}
          {roleSymbol === 'web' && (
            <>
              <ellipse cx="0" cy="0" rx="8.5" ry="5" />
              <line x1="-8.5" y1="0" x2="8.5" y2="0" />
              <ellipse cx="0" cy="0" rx="3.5" ry="5" />
            </>
          )}
          {roleSymbol === 'cpu' && (
            <>
              <polygon points="0,-4.5 8,0 0,4.5 -8,0" fill={pal.trim} fillOpacity="0.3" />
              <circle cx="0" cy="0" r="1.6" fill={pal.stroke} />
            </>
          )}
          {roleSymbol === 'worker' && <polyline points="2,-4.5 -3.5,0 1,0 -2,4.5" />}
        </g>
      </g>

      {/* Hardware tier badge (S / M / L / XL / MAX or DEV / 12C) */}
      {!hideBadges && (
        <g transform={`translate(110, ${Math.max(2, topY - 2)})`}>
          <rect
            x="0"
            y="0"
            width="34"
            height="17"
            rx="8.5"
            fill={hw.isCustom ? '#2563EB' : '#0F172A'}
            stroke="#FFFFFF"
            strokeWidth="1.4"
          />
          <text
            x="17"
            y="11.5"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="8.5"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
          >
            {hw.badgeText}
          </text>
        </g>
      )}
    </svg>
  );
}

/**
 * 2.5D Isometric Sculpted "Load Balancer" Precision Balance Scale / Equilibrium Beam!
 * Unmistakable architectural silhouette (NO server box, NO round disc, NO flat arrow decal):
 * - Sleek 2.5D isometric pedestal plinth + tapered faceted fulcrum spire + glowing pivot gem
 * - Cantilevered 2.5D equilibrium beam (stays level when healthy, tilts if crashed/overloaded!)
 * - Twin suspended 2.5D isometric load plates carrying balanced Read (Blue) & Write (Emerald) data wafers
 * - Crisp active algorithm badge (RR / WRR / LC / LRT / HASH) + shape-hugging 2.5D selection contour!
 */
function LoadBalancerIsometricArt({
  status,
  config,
  accent = 'teal',
  isDown,
  isSelected,
  hideBadges,
}: IsometricArtProps) {
  const pal = COMPONENT_ACCENTS[accent] ?? COMPONENT_ACCENTS.teal;
  const algoMeta = getLbAlgorithmMeta(config?.algorithm);
  const isCrashed = status === 'failed';
  const isCritical = status === 'critical';
  const isWarning = status === 'warning';
  const isHealthy = status === 'healthy';

  // Always preserve the user's chosen Color Theme — communicate health/error via status crystal, light strip, beam tilt & badges!
  const leftFace = isDown ? '#64748B' : pal.leftDark;
  const rightFace = isDown ? '#94A3B8' : pal.rightMid;
  const topTint = isDown ? '#E2E8F0' : pal.topTint;
  const topLight = isDown ? '#F1F5F9' : pal.topLight;
  const strokeColor = isSelected ? '#2563EB' : isDown ? '#64748B' : pal.stroke;
  const coreGlow = isDown
    ? '#94A3B8'
    : isCrashed || isCritical
      ? '#EF4444'
      : isWarning
        ? '#F59E0B'
        : isHealthy
          ? '#10B981'
          : pal.trim;

  // Tilt the equilibrium beam visibly when overloaded/crashed!
  const beamTilt = isCrashed ? -7 : isCritical || isWarning ? -2.5 : 0;

  return (
    <svg
      viewBox="0 0 156 118"
      className="w-[148px] h-[112px] overflow-visible select-none"
      aria-hidden="true"
    >
      {/* Shape-hugging 2.5D selection contour tightly following the Balance Scale silhouette */}
      {isSelected && (
        <path
          d="M 78 12 L 134 24 L 151 63 L 151 73 L 112 94 L 78 111 L 44 94 L 5 73 L 5 63 L 22 24 Z"
          fill="#2563EB"
          fillOpacity="0.06"
          stroke="#2563EB"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      )}

      <g opacity={isDown ? 0.65 : 1}>
        {/* Grounded contact shadows */}
        <polygon points="78,110 116,91 78,74 40,91" fill="#0F172A" fillOpacity="0.12" />
        <ellipse cx="30" cy="95" rx="17" ry="5.5" fill="#0F172A" fillOpacity="0.08" />
        <ellipse cx="126" cy="95" rx="17" ry="5.5" fill="#0F172A" fillOpacity="0.08" />

        {/* 2.5D Isometric Architectural Pedestal Plinth */}
        <polygon
          points="46,85 78,100 78,107 46,92"
          fill={leftFace}
          stroke={strokeColor}
          strokeWidth="1.35"
          strokeLinejoin="round"
        />
        <polygon
          points="110,85 78,100 78,107 110,92"
          fill={rightFace}
          stroke={strokeColor}
          strokeWidth="1.35"
          strokeLinejoin="round"
        />
        <polygon
          points="78,70 110,85 78,100 46,85"
          fill={topTint}
          stroke={strokeColor}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <polygon
          points="78,74 102,85 78,96 54,85"
          fill={topLight}
          fillOpacity="0.72"
        />

        {/* Central Sculpted 2.5D Faceted Fulcrum Spire */}
        <polygon
          points="68,84 78,89 78,33 72,30"
          fill={leftFace}
          stroke={strokeColor}
          strokeWidth="1.35"
          strokeLinejoin="round"
        />
        <polygon
          points="88,84 78,89 78,33 84,30"
          fill={rightFace}
          stroke={strokeColor}
          strokeWidth="1.35"
          strokeLinejoin="round"
        />
        {/* Vertical illuminated equilibrium column strip */}
        <line
          x1="78"
          y1="38"
          x2="78"
          y2="82"
          stroke={coreGlow}
          strokeWidth="2.2"
          strokeLinecap="round"
          opacity="0.9"
        />

        {/* Cantilevered 2.5D Equilibrium Cross-Beam & Twin Suspended Load Trays */}
        <g transform={beamTilt !== 0 ? `rotate(${beamTilt} 78 30)` : undefined}>
          {/* Precision Tension Suspension Struts — Left Tray */}
          <g stroke={strokeColor} strokeWidth="1.3" strokeLinecap="round" opacity="0.72">
            <line x1="30" y1="35" x2="14" y2="62" />
            <line x1="30" y1="35" x2="46" y2="62" />
            <line x1="30" y1="35" x2="30" y2="54" strokeOpacity="0.45" />
          </g>

          {/* Precision Tension Suspension Struts — Right Tray */}
          <g stroke={strokeColor} strokeWidth="1.3" strokeLinecap="round" opacity="0.72">
            <line x1="126" y1="35" x2="110" y2="62" />
            <line x1="126" y1="35" x2="142" y2="62" />
            <line x1="126" y1="35" x2="126" y2="54" strokeOpacity="0.45" />
          </g>

          {/* Left 2.5D Isometric Diamond Scale Plate */}
          <polygon
            points="10,64 30,74 30,80 10,70"
            fill={leftFace}
            stroke={strokeColor}
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <polygon
            points="50,64 30,74 30,80 50,70"
            fill={rightFace}
            stroke={strokeColor}
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <polygon
            points="30,54 50,64 30,74 10,64"
            fill={topLight}
            stroke={strokeColor}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />

          {/* Stacked 2.5D Ocean-Blue Request Wafers on Left Plate */}
          <g transform="translate(30, 62)">
            <polygon points="-10,1 0,6 0,9 -10,4" fill="#0369A1" stroke="#0C4A6E" strokeWidth="0.8" />
            <polygon points="10,1 0,6 0,9 10,4" fill="#0284C7" stroke="#0C4A6E" strokeWidth="0.8" />
            <polygon points="0,-4 10,1 0,6 -10,1" fill="#38BDF8" stroke="#0C4A6E" strokeWidth="0.8" />
            <polygon points="-8,-4 0,0 0,2.5 -8,-1.5" fill="#0284C7" stroke="#0C4A6E" strokeWidth="0.75" />
            <polygon points="8,-4 0,0 0,2.5 8,-1.5" fill="#0EA5E9" stroke="#0C4A6E" strokeWidth="0.75" />
            <polygon points="0,-8 8,-4 0,0 -8,-4" fill="#BAE6FD" stroke="#0C4A6E" strokeWidth="0.75" />
          </g>

          {/* Right 2.5D Isometric Diamond Scale Plate */}
          <polygon
            points="106,64 126,74 126,80 106,70"
            fill={leftFace}
            stroke={strokeColor}
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <polygon
            points="146,64 126,74 126,80 146,70"
            fill={rightFace}
            stroke={strokeColor}
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <polygon
            points="126,54 146,64 126,74 106,64"
            fill={topLight}
            stroke={strokeColor}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />

          {/* Stacked 2.5D Emerald Request Wafers on Right Plate */}
          <g transform="translate(126, 62)">
            <polygon points="-10,1 0,6 0,9 -10,4" fill="#047857" stroke="#064E3B" strokeWidth="0.8" />
            <polygon points="10,1 0,6 0,9 10,4" fill="#059669" stroke="#064E3B" strokeWidth="0.8" />
            <polygon points="0,-4 10,1 0,6 -10,1" fill="#34D399" stroke="#064E3B" strokeWidth="0.8" />
            <polygon points="-8,-4 0,0 0,2.5 -8,-1.5" fill="#059669" stroke="#064E3B" strokeWidth="0.75" />
            <polygon points="8,-4 0,0 0,2.5 8,-1.5" fill="#10B981" stroke="#064E3B" strokeWidth="0.75" />
            <polygon points="0,-8 8,-4 0,0 -8,-4" fill="#A7F3D0" stroke="#064E3B" strokeWidth="0.75" />
          </g>

          {/* Sleek Beveled 2.5D Precision Balance Cross-Beam */}
          <polygon
            points="28,27 128,27 134,31 22,31"
            fill={topTint}
            stroke={strokeColor}
            strokeWidth="1.35"
            strokeLinejoin="round"
          />
          <polygon
            points="22,31 134,31 129,36 27,36"
            fill={leftFace}
            stroke={strokeColor}
            strokeWidth="1.35"
            strokeLinejoin="round"
          />
          {/* Subtle luminous balance bar highlight */}
          <line
            x1="34"
            y1="33.5"
            x2="122"
            y2="33.5"
            stroke={coreGlow}
            strokeWidth="1.5"
            strokeLinecap="round"
            opacity="0.85"
          />
          {/* End cap pivot nodes on left & right tips of beam */}
          <circle cx="30" cy="33" r="3" fill={topLight} stroke={strokeColor} strokeWidth="1.3" />
          <circle cx="126" cy="33" r="3" fill={topLight} stroke={strokeColor} strokeWidth="1.3" />
        </g>

        {/* Crowned 2.5D Faceted Pivot Crystal at Fulcrum Center */}
        <polygon
          points="78,18 69,28 78,37"
          fill={leftFace}
          stroke={strokeColor}
          strokeWidth="1.35"
          strokeLinejoin="round"
        />
        <polygon
          points="78,18 87,28 78,37"
          fill={rightFace}
          stroke={strokeColor}
          strokeWidth="1.35"
          strokeLinejoin="round"
        />
        <polygon
          points="78,22 83,28 78,33 73,28"
          fill={coreGlow}
          stroke="#FFFFFF"
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
      </g>

      {/* Crisp Active Algorithm Badge (RR / WRR / LC / LRT / HASH) */}
      {!hideBadges && (
        <g transform="translate(110, 3)">
          <rect
            x="0"
            y="0"
            width="36"
            height="17"
            rx="8.5"
            fill="#0F172A"
            stroke="#FFFFFF"
            strokeWidth="1.4"
          />
          <text
            x="18"
            y="11.5"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="8.2"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
          >
            {algoMeta.badge}
          </text>
        </g>
      )}
    </svg>
  );
}

/**
 * 2.5D Isometric Sculpted "API Gateway" Monumental Vertical Security Gatehouse!
 * Zero flat diamond floor tile (100% distinct from Users, Balance Scale LB, and Server Rack):
 * - Upright 2.5D beveled architectural gate wall with extruded side depth & roof parapet
 * - Carved semicircular tunnel archway with glowing recessed depth & fiber routing streams
 * - Bold embossed "API" header plaque + glowing security status crystal + twin vertical light bars
 * - Always preserves user's chosen Color Theme in every state!
 */
function ApiGatewayIsometricArt({
  status,
  config,
  accent = 'violet',
  isDown,
  isSelected,
  hideBadges,
}: IsometricArtProps) {
  const pal = COMPONENT_ACCENTS[accent] ?? COMPONENT_ACCENTS.violet;
  const specs = resolveApiGatewaySpecs(config);
  const isCrashed = status === 'failed';
  const isCritical = status === 'critical';
  const isWarning = status === 'warning';
  const isHealthy = status === 'healthy';

  // Always preserve user's chosen Color Theme in every state!
  const frontFace = isDown ? '#64748B' : pal.rightMid;
  const sideFace = isDown ? '#475569' : pal.leftDark;
  const topTint = isDown ? '#E2E8F0' : pal.topTint;
  const topLight = isDown ? '#F1F5F9' : pal.topLight;
  const strokeColor = isSelected ? '#2563EB' : isDown ? '#64748B' : pal.stroke;
  const statusGlow = isDown
    ? '#94A3B8'
    : isCrashed || isCritical
      ? '#EF4444'
      : isWarning
        ? '#F59E0B'
        : isHealthy
          ? '#10B981'
          : pal.trim;

  const badgeText = specs.isCustom && specs.customMaxRps > 0 ? 'DEV' : specs.tierMeta.short;

  return (
    <svg
      viewBox="0 0 156 118"
      className="w-[148px] h-[112px] overflow-visible select-none"
      aria-hidden="true"
    >
      {/* Shape-hugging 2.5D selection contour tightly wrapping the upright Gateway Gatehouse */}
      {isSelected && (
        <path
          d="M 48 7 L 126 7 L 126 95 L 111 107 L 31 107 L 31 17 Z"
          fill="#2563EB"
          fillOpacity="0.06"
          stroke="#2563EB"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      )}

      <g opacity={isDown ? 0.65 : 1}>
        {/* Grounded contact shadow directly beneath gate feet */}
        <ellipse cx="78" cy="105" rx="46" ry="7.5" fill="#0F172A" fillOpacity="0.13" />

        {/* Extruded 3D Right Side Depth Wall */}
        <polygon
          points="108,20 122,11 122,93 108,102"
          fill={sideFace}
          stroke={strokeColor}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        {/* Crisp architectural rib grooves on right 3D side */}
        <line x1="112" y1="30" x2="119" y2="25.5" stroke="#FFFFFF" strokeOpacity="0.28" strokeWidth="1.3" strokeLinecap="round" />
        <line x1="112" y1="44" x2="119" y2="39.5" stroke="#FFFFFF" strokeOpacity="0.28" strokeWidth="1.3" strokeLinecap="round" />
        <line x1="112" y1="58" x2="119" y2="53.5" stroke="#FFFFFF" strokeOpacity="0.28" strokeWidth="1.3" strokeLinecap="round" />
        <line x1="112" y1="72" x2="119" y2="67.5" stroke="#FFFFFF" strokeOpacity="0.28" strokeWidth="1.3" strokeLinecap="round" />

        {/* Beveled 2.5D Top Parapet Roof */}
        <polygon
          points="36,20 50,11 122,11 108,20"
          fill={topTint}
          stroke={strokeColor}
          strokeWidth="1.45"
          strokeLinejoin="round"
        />
        <polygon
          points="42,18 53,12.8 115,12.8 104,18"
          fill={topLight}
          fillOpacity="0.72"
        />

        {/* Recessed Dark 3D Archway Tunnel Depth (visible inside the carved portal!) */}
        <path
          d="M 52 102 L 52 67 A 20 20 0 0 1 92 67 L 92 102 Z"
          fill="#0F172A"
        />
        {/* Inner 3D tunnel wall perspective shading */}
        <path
          d="M 62 102 L 62 67 A 16 16 0 0 1 88 56 L 92 67 L 92 102 Z"
          fill="#1E293B"
        />
        {/* Luminous Gateway Energy Curtain & Parallel URL Routing Beams inside Portal */}
        <path
          d="M 56 101 L 56 68 A 16 16 0 0 1 88 68 L 88 101 Z"
          fill={statusGlow}
          fillOpacity="0.16"
        />
        {!isDown && (
          <g strokeLinecap="round" fill="none">
            <path d="M 58 72 Q 72 68 86 72" stroke="#38BDF8" strokeWidth="2.1" opacity="0.92" />
            <path d="M 58 81 Q 72 78 86 81" stroke={statusGlow} strokeWidth="2.1" opacity="0.95" />
            <path d="M 58 90 Q 72 87 86 90" stroke="#34D399" strokeWidth="2.1" opacity="0.92" />
          </g>
        )}

        {/* Main Upright 2.5D Gatehouse Façade with Carved Semicircular Portal Arch */}
        <path
          d="M 36 20 L 108 20 L 108 102 L 90 102 L 90 68 A 18 18 0 0 0 54 68 L 54 102 L 36 102 Z"
          fill={frontFace}
          stroke={strokeColor}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />

        {/* Crisp Highlight Trim Framing the Arch Opening */}
        <path
          d="M 54 101 L 54 68 A 18 18 0 0 1 90 68 L 90 101"
          fill="none"
          stroke={topLight}
          strokeOpacity="0.72"
          strokeWidth="1.6"
        />

        {/* Twin Illuminated Vertical Security Pillar Light Bars (Left & Right Gateposts) */}
        <line
          x1="44.5"
          y1="52"
          x2="44.5"
          y2="92"
          stroke={statusGlow}
          strokeWidth="2.4"
          strokeLinecap="round"
          opacity="0.92"
        />
        <line
          x1="99.5"
          y1="52"
          x2="99.5"
          y2="92"
          stroke={statusGlow}
          strokeWidth="2.4"
          strokeLinecap="round"
          opacity="0.92"
        />

        {/* Stepped Architectural Column Feet (grounds the pillars cleanly — zero diamond tile!) */}
        <rect
          x="33"
          y="97"
          width="23"
          height="6"
          rx="1.5"
          fill={sideFace}
          stroke={strokeColor}
          strokeWidth="1.25"
        />
        <rect
          x="88"
          y="97"
          width="23"
          height="6"
          rx="1.5"
          fill={sideFace}
          stroke={strokeColor}
          strokeWidth="1.25"
        />

        {/* Sculpted Dark Metallic "API" Header Plaque + Glowing Status Jewel above the Arch */}
        <rect
          x="45"
          y="26"
          width="54"
          height="17"
          rx="4.5"
          fill="#0F172A"
          stroke={topLight}
          strokeOpacity="0.55"
          strokeWidth="1.1"
        />
        <circle cx="54" cy="34.5" r="3" fill={statusGlow} />
        <text
          x="76"
          y="38"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="10"
          fontWeight="800"
          letterSpacing="1.2"
          fontFamily="JetBrains Mono, monospace"
        >
          API
        </text>
      </g>

      {/* Crisp Tier Badge (STD / PRO / EDGE / DEV) */}
      {!hideBadges && (
        <g transform="translate(110, 3)">
          <rect
            x="0"
            y="0"
            width="36"
            height="17"
            rx="8.5"
            fill={specs.isCustom && specs.customMaxRps > 0 ? '#2563EB' : '#0F172A'}
            stroke="#FFFFFF"
            strokeWidth="1.4"
          />
          <text
            x="18"
            y="11.5"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="8.2"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
          >
            {badgeText}
          </text>
        </g>
      )}
    </svg>
  );
}

/**
 * 2.5D Isometric Stacked Data Platter Cylinder (Database):
 * - Visually unmistakable from Users (tile), API Gateway (gatehouse), Load Balancer (scale), and Server (rack)!
 * - Platter stack grows cleanly from S (2 platters) to MAX (4 platters).
 * - Always preserves the user's Color Theme across all health states; status LEDs show live health.
 * - Displays crisp engine pill (SQL / LSM / DOC / KV) + live Shard / Replica badge when scaled horizontally.
 */
function DatabaseIsometricArt({
  status,
  config,
  accent = 'amber',
  isDown,
  isSelected,
  hideBadges,
}: IsometricArtProps) {
  const specs = resolveDatabaseSpecs(config);
  const pal = COMPONENT_ACCENTS[accent] ?? COMPONENT_ACCENTS.amber;

  const isError = status === 'failed' || status === 'critical';
  const isWarn = status === 'warning';
  const statusGlow = isDown
    ? '#94A3B8'
    : isError
      ? '#FB7185'
      : isWarn
        ? '#FBBF24'
        : '#34D399';

  const cx = 78;
  const rx = 38;
  const ry = 14;
  const bottomY = 92;
  const bodyH = specs.sizeMeta.stackHeight; // 40..72
  const topY = bottomY - bodyH;
  const platters = specs.sizeMeta.platterCount; // 2..4
  const gradId = `db-cyl-${pal.id}-${specs.sizeTier}`;
  const topGradId = `db-top-${pal.id}-${specs.sizeTier}`;

  // Curved cylindrical outer silhouette path (used for both body & shape-hugging selection halo!)
  const cylOuterPath = `M ${cx - rx} ${topY} A ${rx} ${ry} 0 0 1 ${cx + rx} ${topY} L ${cx + rx} ${bottomY} A ${rx} ${ry} 0 0 1 ${cx - rx} ${bottomY} Z`;
  const cylBodyPath = `M ${cx - rx} ${topY} L ${cx - rx} ${bottomY} A ${rx} ${ry} 0 0 0 ${cx + rx} ${bottomY} L ${cx + rx} ${topY} Z`;

  return (
    <svg
      viewBox="0 0 156 118"
      className="w-[148px] h-[112px] overflow-visible pointer-events-none select-none"
      aria-hidden="true"
    >
      <defs>
        {/* Cylindrical specular metallic sheen preserving the user's Color Theme */}
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={pal.leftDark} />
          <stop offset="28%" stopColor={pal.heroStart} />
          <stop offset="48%" stopColor={pal.sideStart} />
          <stop offset="76%" stopColor={pal.rightMid} />
          <stop offset="100%" stopColor={pal.leftDark} />
        </linearGradient>
        <linearGradient id={topGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={pal.topLight} />
          <stop offset="100%" stopColor={pal.topTint} />
        </linearGradient>
      </defs>

      {/* Soft elliptical contact shadow */}
      <ellipse cx={cx} cy={bottomY + 12} rx={rx + 8} ry={ry + 1} fill="#0F172A" opacity="0.11" />

      {/* Shape-hugging cylindrical selection highlight (ZERO square box!) */}
      {isSelected && (
        <g>
          <path
            d={cylOuterPath}
            fill="none"
            stroke="#3B82F6"
            strokeWidth="7"
            strokeLinejoin="round"
            opacity="0.22"
          />
          <path
            d={cylOuterPath}
            fill="none"
            stroke="#2563EB"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
        </g>
      )}

      {/* Main 3D Cylindrical Drum Body */}
      <path
        d={cylBodyPath}
        fill={`url(#${gradId})`}
        stroke={pal.stroke}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />

      {/* Horizontal Platter Seam Grooves + Subtle Metallic Highlights + Live Activity LEDs */}
      {Array.from({ length: platters }).map((_, idx) => {
        const seamY = topY + ((idx + 1) * bodyH) / platters;
        const ledY = topY + ((idx + 0.52) * bodyH) / platters;
        const isLast = idx === platters - 1;
        return (
          <g key={idx}>
            {!isLast && (
              <>
                <path
                  d={`M ${cx - rx} ${seamY} A ${rx} ${ry} 0 0 0 ${cx + rx} ${seamY}`}
                  fill="none"
                  stroke="#0F172A"
                  strokeOpacity="0.45"
                  strokeWidth="2.2"
                />
                <path
                  d={`M ${cx - rx + 1} ${seamY + 1.6} A ${rx - 1} ${ry - 0.5} 0 0 0 ${cx + rx - 1} ${seamY + 1.6}`}
                  fill="none"
                  stroke="#FFFFFF"
                  strokeOpacity="0.35"
                  strokeWidth="1"
                />
              </>
            )}
            {/* Front-left machined LED status pill on each platter */}
            <rect
              x={cx - 22}
              y={ledY + 6}
              width="12"
              height="3.2"
              rx="1.6"
              fill="#0F172A"
              opacity="0.55"
            />
            <circle cx={cx - 19} cy={ledY + 7.6} r="1.5" fill={statusGlow} />
            <circle cx={cx - 13.5} cy={ledY + 7.6} r="1.1" fill="#FFFFFF" opacity="0.55" />
          </g>
        );
      })}

      {/* Glossy Top Elliptical Platter Cap */}
      <ellipse
        cx={cx}
        cy={topY}
        rx={rx}
        ry={ry}
        fill={`url(#${topGradId})`}
        stroke={pal.stroke}
        strokeWidth="1.5"
      />
      {/* Concentric Magnetic Disk Grooves + Brushed Hub */}
      <ellipse
        cx={cx}
        cy={topY}
        rx={rx * 0.68}
        ry={ry * 0.66}
        fill="none"
        stroke={pal.rightMid}
        strokeOpacity="0.38"
        strokeWidth="1.1"
      />
      <ellipse
        cx={cx}
        cy={topY}
        rx={rx * 0.28}
        ry={ry * 0.28}
        fill={pal.heroEnd}
        opacity="0.22"
      />
      <ellipse
        cx={cx}
        cy={topY}
        rx={rx * 0.14}
        ry={ry * 0.14}
        fill={statusGlow}
        stroke="#FFFFFF"
        strokeWidth="0.9"
      />

      {/* Top-Right Engine Pill (SQL / NoSQL — hidden in Component Library!) */}
      {!hideBadges && (
        <g transform="translate(106, 3)">
          <rect
            x="0"
            y="0"
            width="40"
            height="17"
            rx="8.5"
            fill={specs.isCustom ? '#2563EB' : '#0F172A'}
            stroke="#FFFFFF"
            strokeWidth="1.4"
          />
          <text
            x="20"
            y="11.5"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="8"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
          >
            {specs.engineMeta.short}
          </text>
        </g>
      )}
    </svg>
  );
}

/**
 * 2.5D Isometric Stacked Diamond Memory Wafer Cube (Redis Cache):
 * - Visually unmistakable from Users, API Gateway, Load Balancer, Server, and Database!
 * - Layered high-speed isometric diamond RAM slabs (2..4 wafers growing S -> MAX)
 *   with a glowing lightning bolt emblem on top.
 * - Preserves Color Theme (default Ruby/Rose) across all states; status LED reflects live health.
 */
function CacheIsometricArt({
  status,
  config,
  accent = 'rose',
  isDown,
  isSelected,
  hideBadges,
}: IsometricArtProps) {
  const specs = resolveCacheSpecs(config);
  const pal = COMPONENT_ACCENTS[accent] ?? COMPONENT_ACCENTS.rose;

  const isError = status === 'failed' || status === 'critical';
  const isWarn = status === 'warning';
  const statusGlow = isDown
    ? '#94A3B8'
    : isError
      ? '#FB7185'
      : isWarn
        ? '#FBBF24'
        : '#34D399';

  const cx = 78;
  const rx = 44; // Half-width of diamond slab
  const ry = 21; // Half-depth of diamond slab
  const slabThick = 10.5;
  const gapY = 14;
  const wafers = specs.sizeMeta.waferCount; // 2..4
  const bottomCenterY = 82;
  const topCenterY = bottomCenterY - (wafers - 1) * gapY;
  const topTipY = topCenterY - ry;
  const bottomTipY = bottomCenterY + ry + slabThick;

  // Tight hexagonal outer silhouette wrapping the stacked diamond slabs (for shape-hugging selection!)
  const hullPoints = `${cx},${topTipY} ${cx + rx},${topCenterY} ${cx + rx},${bottomCenterY + slabThick} ${cx},${bottomTipY} ${cx - rx},${bottomCenterY + slabThick} ${cx - rx},${topCenterY}`;
  const hitLabel = `${Math.round(specs.effectiveHitRate * 100)}%`;

  return (
    <svg
      viewBox="0 0 156 118"
      className="w-[148px] h-[112px] overflow-visible pointer-events-none select-none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`cache-top-${pal.id}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={pal.topLight} />
          <stop offset="55%" stopColor={pal.sideStart} />
          <stop offset="100%" stopColor={pal.heroStart} />
        </linearGradient>
        <linearGradient id={`cache-left-${pal.id}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={pal.heroStart} />
          <stop offset="100%" stopColor={pal.leftDark} />
        </linearGradient>
        <linearGradient id={`cache-right-${pal.id}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={pal.rightMid} />
          <stop offset="100%" stopColor={pal.heroEnd} />
        </linearGradient>
      </defs>

      {/* Soft isometric ground shadow */}
      <polygon
        points={`${cx},${bottomCenterY - ry + 18} ${cx + rx + 5},${bottomCenterY + 14} ${cx},${bottomTipY + 4} ${cx - rx - 5},${bottomCenterY + 14}`}
        fill="#0F172A"
        opacity="0.11"
      />

      {/* Shape-hugging hexagonal selection halo (ZERO square box!) */}
      {isSelected && (
        <g>
          <polygon
            points={hullPoints}
            fill="none"
            stroke="#3B82F6"
            strokeWidth="7"
            strokeLinejoin="round"
            opacity="0.22"
          />
          <polygon
            points={hullPoints}
            fill="none"
            stroke="#2563EB"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
        </g>
      )}

      {/* Stacked Isometric Memory Wafers (drawn bottom-to-top for natural 2.5D overlap!) */}
      {Array.from({ length: wafers }).map((_, idx) => {
        const cy = bottomCenterY - idx * gapY;
        const isTop = idx === wafers - 1;
        return (
          <g key={idx}>
            {/* Left bevel wall */}
            <polygon
              points={`${cx - rx},${cy} ${cx},${cy + ry} ${cx},${cy + ry + slabThick} ${cx - rx},${cy + slabThick}`}
              fill={`url(#cache-left-${pal.id})`}
              stroke={pal.stroke}
              strokeWidth="1.35"
              strokeLinejoin="round"
            />
            {/* Right bevel wall */}
            <polygon
              points={`${cx},${cy + ry} ${cx + rx},${cy} ${cx + rx},${cy + slabThick} ${cx},${cy + ry + slabThick}`}
              fill={`url(#cache-right-${pal.id})`}
              stroke={pal.stroke}
              strokeWidth="1.35"
              strokeLinejoin="round"
            />
            {/* Top glossy diamond face */}
            <polygon
              points={`${cx},${cy - ry} ${cx + rx},${cy} ${cx},${cy + ry} ${cx - rx},${cy}`}
              fill={isTop ? `url(#cache-top-${pal.id})` : pal.topTint}
              stroke={pal.stroke}
              strokeWidth="1.35"
              strokeLinejoin="round"
            />
            {/* Subtle luminous memory bus highlight along front-left rim */}
            <line
              x1={cx - rx + 6}
              y1={cy + slabThick * 0.52 + 2.5}
              x2={cx - 8}
              y2={cy + ry + slabThick * 0.52 - 3}
              stroke="#FFFFFF"
              strokeOpacity="0.45"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
            {/* Tiny status jewel on right edge of each wafer */}
            <circle
              cx={cx + 14}
              cy={cy + ry - 1.5}
              r="1.7"
              fill={statusGlow}
            />
          </g>
        );
      })}

      {/* Embossed High-Speed Lightning Emblem on Top Diamond Face */}
      <g transform={`translate(${cx}, ${topCenterY})`}>
        {/* Subtle inner diamond inlay */}
        <polygon
          points="0,-13.5 27,0 0,13.5 -27,0"
          fill="#FFFFFF"
          fillOpacity="0.22"
          stroke="#FFFFFF"
          strokeOpacity="0.55"
          strokeWidth="1"
        />
        {/* Crisp isometric lightning bolt */}
        <polygon
          points="2,-8.5 -9,1 0,1 -3.5,8.5 9.5,-1.5 0.5,-1.5"
          fill="#FFFFFF"
          stroke={pal.stroke}
          strokeWidth="1.15"
          strokeLinejoin="round"
        />
      </g>

      {/* Top-Right Live Hit Rate Badge (hidden in Component Library!) */}
      {!hideBadges && (
        <g transform="translate(109, 3)">
          <rect
            x="0"
            y="0"
            width="36"
            height="17"
            rx="8.5"
            fill={specs.isCustom ? '#2563EB' : '#0F172A'}
            stroke="#FFFFFF"
            strokeWidth="1.4"
          />
          <text
            x="18"
            y="11.5"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="8.2"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
          >
            {hitLabel}
          </text>
        </g>
      )}
    </svg>
  );
}

/**
 * Pluggable 2.5D Isometric Art Registry — every system component
 * registers its own unmistakable 2.5D physical hardware sculpture here!
 */
const ISOMETRIC_ART_MAP: Partial<Record<ComponentType, React.FC<IsometricArtProps>>> = {
  traffic: UsersIsometricArt,
  api_gateway: ApiGatewayIsometricArt,
  load_balancer: LoadBalancerIsometricArt,
  server: ServerIsometricArt,
  cache: CacheIsometricArt,
  database: DatabaseIsometricArt,
};

export function ComponentIsometricArt({
  type,
  ...props
}: IsometricArtProps & { type: ComponentType }) {
  const Art = ISOMETRIC_ART_MAP[type] ?? UsersIsometricArt;
  return <Art {...props} />;
}
