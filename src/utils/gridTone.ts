import type { CSSProperties } from 'react';

export const defaultGridDarkness = 45;

export function gridTone(darkness = defaultGridDarkness): CSSProperties {
  const lightness = 96 - darkness * 0.7;
  return {
    '--grid-base': 'hsl(30 5% ' + lightness + '%)',
    '--grid-square': 'hsl(30 5% ' + (lightness - 7) + '%)',
  } as CSSProperties;
}
