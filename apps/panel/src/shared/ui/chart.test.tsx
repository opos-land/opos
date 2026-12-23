import { cleanup, render } from '@testing-library/react'
import { Bar, BarChart, XAxis } from 'recharts'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ChartContainer } from './chart'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('ChartContainer', () => {
  // Recharts names the parts of an axis itself: a selector that misses them leaves the labels in
  // its own grey, which the dark theme all but hides.
  it('colours the labels of an axis by a selector that finds them', () => {
    // jsdom lays nothing out, and a chart whose box has no size draws nothing.
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(320)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(200)
    const { container } = render(
      <ChartContainer config={{ value: { color: 'var(--chart-1)' } }}>
        <BarChart data={[{ name: 'a', value: 1 }]}>
          <XAxis dataKey="name" />
          <Bar dataKey="value" />
        </BarChart>
      </ChartContainer>,
    )
    const chart = container.querySelector('[data-slot=chart]')!
    const selector = /\[&_([^\]]*axis-tick[^\]]*)\]:fill-muted-foreground/.exec(
      chart.className,
    )![1]!

    const labels = [...chart.querySelectorAll(selector.replaceAll('_', ' '))]
    expect(labels.map((label) => label.textContent)).toEqual(['a'])
  })
})
