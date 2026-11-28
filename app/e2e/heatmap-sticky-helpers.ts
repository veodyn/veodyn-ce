import { type Page } from '@playwright/test'
import { gridScroller } from './heatmap-interaction-helpers'

export interface Rect {
  left: number
  right: number
  top: number
  bottom: number
}

export interface Geometry {
  scroller: Rect
  scrollerHeight: number
  scrollerCanScrollX: boolean
  scrollerCanScrollY: boolean
  overflowX: string
  overflowY: string
  scrollLeft: number
  scrollTop: number
  corner: Rect
  rowHeader: Rect
  columnHeader: Rect
  firstCell: Rect
  rowHeaderOnTop: boolean
  columnHeaderOnTop: boolean
  columnHeaderAlpha: number
  rowHeaderAlpha: number
  cornerAlpha: number
  rowHeaderClipped: boolean
  rowHeaderText: string
  rowHeaderWidth: number
  verticalScrollers: { label: string; scrolls: boolean; height: number }[]
}

export async function measure(page: Page, scope = 'body'): Promise<Geometry> {
  return page.evaluate((scopeSelector) => {
    const container = document.querySelector(scopeSelector) as HTMLElement
    if (!container) throw new Error(`[heatmap-sticky] no element matched scope ${scopeSelector}`)
    const grid = container.querySelector('[role="grid"]') as HTMLElement
    if (!grid) throw new Error(`[heatmap-sticky] no [role="grid"] inside ${scopeSelector}`)
    const scroller = grid.parentElement as HTMLElement
    const rows = grid.querySelectorAll<HTMLElement>('[role="row"]')
    const headerBand = rows[0]
    const dataRow = rows[1]
    const corner = headerBand.querySelectorAll<HTMLElement>('[role="columnheader"]')[0]
    const columnHeader = headerBand.querySelectorAll<HTMLElement>('[role="columnheader"]')[1]
    const rowHeader = dataRow.querySelector<HTMLElement>('[role="rowheader"]') as HTMLElement
    const firstCell = dataRow.querySelector<HTMLElement>('[role="gridcell"]') as HTMLElement

    const rect = (el: HTMLElement) => {
      const r = el.getBoundingClientRect()
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }
    }
    const hits = (el: HTMLElement) => {
      const r = el.getBoundingClientRect()
      const at = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2)
      return at != null && (at === el || el.contains(at))
    }

    const verticalScrollers: { label: string; scrolls: boolean; height: number }[] = []
    for (let el: HTMLElement | null = scroller; el != null; el = el.parentElement) {
      const overflowY = getComputedStyle(el).overflowY
      if (overflowY !== 'auto' && overflowY !== 'scroll') continue
      verticalScrollers.push({
        label: el === scroller ? 'renderer' : el.className.toString().slice(0, 60) || el.tagName,
        scrolls: el.scrollHeight > el.clientHeight,
        height: Math.round(el.getBoundingClientRect().height),
      })
    }

    const alphaOf = (el: HTMLElement) => {
      const parts = getComputedStyle(el).backgroundColor.match(/[\d.]+/g)
      if (!parts) return 0
      return parts.length < 4 ? 1 : Number(parts[3])
    }

    const style = getComputedStyle(scroller)
    return {
      scroller: rect(scroller),
      scrollerHeight: Math.round(scroller.getBoundingClientRect().height),
      scrollerCanScrollX: scroller.scrollWidth > scroller.clientWidth,
      scrollerCanScrollY: scroller.scrollHeight > scroller.clientHeight,
      overflowX: style.overflowX,
      overflowY: style.overflowY,
      scrollLeft: scroller.scrollLeft,
      scrollTop: scroller.scrollTop,
      corner: rect(corner),
      rowHeader: rect(rowHeader),
      columnHeader: rect(columnHeader),
      firstCell: rect(firstCell),
      rowHeaderOnTop: hits(rowHeader),
      columnHeaderOnTop: hits(columnHeader),
      columnHeaderAlpha: alphaOf(columnHeader),
      rowHeaderAlpha: alphaOf(rowHeader),
      cornerAlpha: alphaOf(corner),
      rowHeaderClipped: rowHeader.scrollWidth > rowHeader.clientWidth + 1,
      rowHeaderText: rowHeader.textContent ?? '',
      rowHeaderWidth: rowHeader.getBoundingClientRect().width,
      verticalScrollers,
    }
  }, scope)
}

export const SCROLL_REQUEST = 4000
export const MIN_SCROLL = 200
export const EPSILON = 1.5
export async function scrollTo(page: Page, axis: 'scrollLeft' | 'scrollTop', scope = 'body'): Promise<number> {
  return gridScroller(page, scope).evaluate(
    (el, { key, amount }) => {
      el[key] = amount
      return el[key]
    },
    { key: axis, amount: SCROLL_REQUEST }
  )
}
