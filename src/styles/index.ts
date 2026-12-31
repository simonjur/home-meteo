import { garni } from './garni.ts';
import { modern } from './modern.ts';
import type { Style, StyleName } from './types.ts';

export const STYLES: Record<StyleName, Style> = { garni, modern };
