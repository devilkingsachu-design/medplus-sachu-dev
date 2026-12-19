import * as THREE from 'three';
import type { JarvisCoreState } from '../components/JarvisCoreOrb';

export type HologramColorOverride = 'auto' | 'cyan' | 'red' | 'gold' | 'emerald';

export const HOLOGRAM_COLOR_ORDER: ReadonlyArray<HologramColorOverride> = [
  'auto',
  'cyan',
  'red',
  'gold',
  'emerald',
];

export interface ActiveThemeColorRefValue {
  primary: THREE.Color;
  secondary: THREE.Color;
  cssHex: string;
}

export interface HologramThemePreset {
  primaryHex: string;
  secondaryHex: string;
  cssHex: string;
  label: string;
}

export const HOLOGRAM_THEMES: Record<
  'idle' | 'listening' | 'thinking' | 'speaking' | 'cyan' | 'red' | 'gold' | 'emerald',
  HologramThemePreset
> = {
  idle: {
    primaryHex: '#00f0ff',
    secondaryHex: '#8b5cf6',
    cssHex: '#00f0ff',
    label: 'Auto',
  },
  listening: {
    primaryHex: '#10b981',
    secondaryHex: '#00f0ff',
    cssHex: '#10b981',
    label: 'Emerald',
  },
  thinking: {
    primaryHex: '#f59e0b',
    secondaryHex: '#fb923c',
    cssHex: '#f59e0b',
    label: 'Gold',
  },
  speaking: {
    primaryHex: '#ff1e1e',
    secondaryHex: '#dc2626',
    cssHex: '#ff1e1e',
    label: 'Red',
  },
  cyan: {
    primaryHex: '#00f0ff',
    secondaryHex: '#8b5cf6',
    cssHex: '#00f0ff',
    label: 'Cyan',
  },
  red: {
    primaryHex: '#ff1e1e',
    secondaryHex: '#dc2626',
    cssHex: '#ff1e1e',
    label: 'Red',
  },
  gold: {
    primaryHex: '#f59e0b',
    secondaryHex: '#fb923c',
    cssHex: '#f59e0b',
    label: 'Gold',
  },
  emerald: {
    primaryHex: '#10b981',
    secondaryHex: '#00f0ff',
    cssHex: '#10b981',
    label: 'Emerald',
  },
};

export function resolveHologramTheme(
  state: JarvisCoreState,
  handActive: boolean,
  override: HologramColorOverride
): HologramThemePreset {
  if (override !== 'auto') {
    return HOLOGRAM_THEMES[override];
  }
  if (state === 'speaking') return HOLOGRAM_THEMES.speaking;
  if (state === 'thinking') return HOLOGRAM_THEMES.thinking;
  if (state === 'listening' || handActive) return HOLOGRAM_THEMES.listening;
  return HOLOGRAM_THEMES.idle;
}

export function getNextColorOverride(current: HologramColorOverride): HologramColorOverride {
  const idx = HOLOGRAM_COLOR_ORDER.indexOf(current);
  return HOLOGRAM_COLOR_ORDER[(idx + 1) % HOLOGRAM_COLOR_ORDER.length];
}

export function getOverrideButtonLabel(override: HologramColorOverride): string {
  switch (override) {
    case 'cyan':
      return 'Cyan';
    case 'red':
      return 'Red';
    case 'gold':
      return 'Gold';
    case 'emerald':
      return 'Emerald';
    default:
      return 'Auto';
  }
}
