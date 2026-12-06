import { cn } from "@/shared/lib/cn";
import {
  ICON_SIZE,
  ICON_WEIGHT,
  type IconWeight,
  type PhosphorIconComponent,
} from "./iconTokens";

export interface IconProps {
  icon: PhosphorIconComponent;
  weight?: IconWeight;
  size?: keyof typeof ICON_SIZE | number;
  className?: string;
  "aria-hidden"?: boolean;
}

export function Icon({
  icon: IconComponent,
  weight = ICON_WEIGHT.ui,
  size = "sm",
  className,
  "aria-hidden": ariaHidden = true,
}: IconProps) {
  const px = typeof size === "number" ? size : ICON_SIZE[size];

  return (
    <IconComponent
      size={px}
      weight={weight}
      aria-hidden={ariaHidden}
      className={cn("shrink-0", className)}
    />
  );
}
