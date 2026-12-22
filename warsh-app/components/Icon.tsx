import Svg, { Path } from "react-native-svg";
import type { ColorValue, StyleProp, ViewStyle } from "react-native";
import { ICON_SHAPES, type IconName, type IconShape } from "@components/icons/shapes";

export type { IconName } from "@components/icons/shapes";

const GRID = 24;
// Matches the `stroke/icon` variable in the Warsh Figma file.
const STROKE = 1.5;
// Milestone icon names come from the server, so an older app can receive a name
// it does not know yet.
const FALLBACK: IconName = "ribbon-outline";

// Every icon sits beside a label or inside a labelled button, so screen readers skip it.
const DECORATIVE = {
  accessibilityElementsHidden: true,
  importantForAccessibility: "no-hide-descendants",
  "aria-hidden": true,
} as const;

type IconProps = {
  name: IconName;
  size?: number;
  color?: ColorValue;
  style?: StyleProp<ViewStyle>;
};

/** Every line icon in Warsh. The stroke stays 1.5 wide at every size. */
export function Icon({ name, size = GRID, color, style }: IconProps) {
  const shape: IconShape = ICON_SHAPES[name] ?? ICON_SHAPES[FALLBACK];
  const paint = {
    stroke: color,
    strokeWidth: (STROKE * GRID) / size,
    strokeLinecap: "round",
    strokeLinejoin: "round",
  } as const;

  return (
    <Svg width={size} height={size} viewBox={`0 0 ${GRID} ${GRID}`} fill="none" style={style} {...DECORATIVE}>
      {shape.line?.map((d) => <Path key={d} d={d} {...paint} />)}
      {shape.fill?.map((d) => <Path key={d} d={d} fill={color} {...paint} />)}
      {shape.cutout?.map((d) => <Path key={d} d={d} fill={color} fillRule="evenodd" {...paint} />)}
    </Svg>
  );
}
