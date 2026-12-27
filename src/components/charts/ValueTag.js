import React from 'react';
import { G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { colors } from '../../theme/colors';
import { VALUE_FONT_SIZE } from './chartKit';

// Keep the label inside the canvas while its pointer follows the reading.
export default function ValueTag({ x, y, width, label, minX = 0 }) {
  const w = Math.min(Math.max(0, width - minX), 18 + label.length * 7.5);
  const left = Math.max(minX, Math.min(x - w / 2, width - w));
  const bottom = y - 12;
  const tip = Math.max(left + 10, Math.min(x, left + w - 10));
  return (
    <G>
      <Rect x={left} y={bottom - 23} width={w} height={23} rx={7} fill={colors.ink} />
      <Path d={`M ${tip - 5} ${bottom - 1} L ${x} ${bottom + 4} L ${tip + 5} ${bottom - 1} Z`} fill={colors.ink} />
      <SvgText x={left + w / 2} y={bottom - 7} fontSize={VALUE_FONT_SIZE} fontWeight="700" fill={colors.surface} textAnchor="middle">
        {label}
      </SvgText>
    </G>
  );
}
