import type { ComponentType } from "react";
import type {
  IconProps as PhosphorIconProps,
  IconWeight,
} from "@phosphor-icons/react";

export type { IconWeight, PhosphorIconProps };
export type PhosphorIconComponent = ComponentType<PhosphorIconProps>;

/**
 * Clean Technical iconography rules:
 * - "regular" (1.5px optical): standard navigation, buttons, form controls
 * - "duotone": empty states, section headers, feature cards
 * - "bold": active/selected states, high-emphasis indicators, small badges
 */
export const ICON_WEIGHT = {
  ui: "regular",
  feature: "duotone",
  active: "bold",
} as const satisfies Record<string, IconWeight>;

export const ICON_SIZE = {
  xs: 14,
  sm: 16,
  md: 18,
  lg: 20,
  xl: 24,
} as const;
