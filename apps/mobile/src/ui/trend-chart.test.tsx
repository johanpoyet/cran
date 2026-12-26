import { fireEvent, render, screen } from '@testing-library/react-native';

import { chart } from '../theme/tokens';
import { chartPoints, TrendChart } from './trend-chart';

describe('chartPoints', () => {
  it('puts both lines on the same scale, highest value at the top', () => {
    const { raw, trend } = chartPoints([66, null, 70], [null, 68, 68], 100, 50);
    const margin = chart.trendStroke;
    expect(raw).toEqual([
      { x: margin, y: 50 - margin },
      { x: 100 - margin, y: margin },
    ]);
    expect(trend).toEqual([
      { x: 50, y: 25 },
      { x: 100 - margin, y: 25 },
    ]);
  });

  it('keeps a steady weight flat, in the middle', () => {
    const { raw } = chartPoints([68, 68], [null, null], 100, 50);
    expect(raw.map(({ y }) => y)).toEqual([25, 25]);
  });

  it('has nothing to place without values', () => {
    expect(chartPoints([null], [null], 100, 50)).toEqual({ raw: [], trend: [] });
  });
});

describe('TrendChart', () => {
  it('is read as an image, once and after its layout', async () => {
    await render(
      <TrendChart raw={[68, null]} trend={[68, 68.2]} accessibilityLabel="Courbe des pesées" />,
    );
    const image = screen.getByRole('image', { name: 'Courbe des pesées' });
    await fireEvent(image, 'layout', { nativeEvent: { layout: { width: 300 } } });
    expect(screen.getByRole('image', { name: 'Courbe des pesées' })).toBeOnTheScreen();
  });
});
