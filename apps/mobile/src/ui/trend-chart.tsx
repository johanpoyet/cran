import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';

import { chart, colors } from '../theme/tokens';

/** Smallest range drawn, so that 100 g of water does not look like a peak. */
const MIN_RANGE = 1;
/** Above, the dots of the weigh-ins would touch each other. */
const MAX_DOTS = 31;

export interface TrendChartProps {
  /** One value a day, null without a weigh-in; same length as `trend`. */
  raw: readonly (number | null)[];
  trend: readonly (number | null)[];
  accessibilityLabel: string;
}

interface Point {
  x: number;
  y: number;
}

/** Position of the known values of both lines, on the same scale, inside the strokes' margin. */
export function chartPoints(
  raw: readonly (number | null)[],
  trend: readonly (number | null)[],
  width: number,
  height: number,
): { raw: Point[]; trend: Point[] } {
  const known = [...raw, ...trend].filter((value) => value !== null);
  if (known.length === 0) return { raw: [], trend: [] };
  const min = Math.min(...known);
  const max = Math.max(...known);
  const range = Math.max(MIN_RANGE, max - min);
  const top = (min + max + range) / 2;
  const margin = chart.trendStroke;
  const place = (values: readonly (number | null)[]) =>
    values.flatMap((value, index) =>
      value === null
        ? []
        : [
            {
              x: margin + (index / Math.max(1, values.length - 1)) * (width - 2 * margin),
              y: margin + ((top - value) / range) * (height - 2 * margin),
            },
          ],
    );
  return { raw: place(raw), trend: place(trend) };
}

function Line({ points, color, stroke }: { points: Point[]; color: string; stroke: number }) {
  const [only] = points;
  // A line needs two points: a single one is a dot.
  if (only && points.length === 1) {
    return <Circle cx={only.x} cy={only.y} r={chart.trendStroke} fill={color} />;
  }
  return (
    <Polyline
      points={points.map(({ x, y }) => `${String(x)},${String(y)}`).join(' ')}
      fill="none"
      stroke={color}
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}

// Curve on the accent hero card: raw values as a thin line, their trend as a thick one.
export function TrendChart({ raw, trend, accessibilityLabel }: TrendChartProps) {
  const [width, setWidth] = useState(0);
  const points = chartPoints(raw, trend, width, chart.height);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      style={styles.chart}
      onLayout={(event) => {
        setWidth(event.nativeEvent.layout.width);
      }}
    >
      {width > 0 ? (
        <Svg width={width} height={chart.height}>
          <Line points={points.raw} color={colors.onAccentLine} stroke={chart.rawStroke} />
          {points.raw.length <= MAX_DOTS
            ? points.raw.map(({ x, y }) => (
                <Circle key={x} cx={x} cy={y} r={chart.dotRadius} fill={colors.onAccentLine} />
              ))
            : null}
          <Line points={points.trend} color={colors.onAccent} stroke={chart.trendStroke} />
        </Svg>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ chart: { height: chart.height } });
