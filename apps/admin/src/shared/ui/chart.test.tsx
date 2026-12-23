import { cleanup, render } from '@testing-library/react'
import { Bar, BarChart, XAxis } from 'recharts'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ChartContainer } from './chart'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('ChartContainer', () => {
  // Recharts writes its own grey into the style of a label, which the dark theme all but hides, and
  // names the parts of an axis itself. jsdom has no Tailwind, so the rule the class stands for is
  // written out from the class and the colour read back from the label.
  it('gives the labels of an axis the colour of the theme over the one recharts writes', () => {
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
    const [, selector, important] = /\[&_([^\]]*axis-tick[^\]]*)\]:fill-muted-foreground(!?)/.exec(
      chart.className,
    )!
    const rule = document.createElement('style')
    rule.textContent = `${selector!.replaceAll('_', ' ')} { fill: rgb(1, 2, 3)${important ? ' !important' : ''} }`
    container.append(rule)

    const label = [...chart.querySelectorAll('text')].find((text) => text.textContent === 'a')!
    expect(getComputedStyle(label).getPropertyValue('fill')).toBe('rgb(1, 2, 3)')
  })
})
