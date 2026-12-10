// Dependency-free Code 128 (code set B) encoder, readable by USB wedge scanners and lab analyzers.
import { rgb, type PDFPage } from "pdf-lib"

// Bar/space module widths for symbol values 0-105, followed by the stop pattern (106).
const PATTERNS = (
  "212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 " +
  "123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 " +
  "232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 " +
  "313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 " +
  "111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 " +
  "111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 " +
  "114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112"
).split(" ")

const START_B = 104
const STOP = 106
/** Blank modules required on each side of the symbol. */
const QUIET = 10

/** Module widths of the Code 128 symbol for `text`, alternating bar/space, starting with a bar. No quiet zones. */
export function code128(text: string): number[] {
  const values = Array.from(text, (ch) => {
    const code = ch.charCodeAt(0)
    if (code < 32 || code > 126) throw new Error("Code 128 set B supports printable ASCII only")
    return code - 32
  })
  if (!values.length) throw new Error("Cannot encode an empty barcode")
  const checksum = values.reduce((sum, v, i) => sum + v * (i + 1), START_B) % 103
  return [START_B, ...values, checksum, STOP].flatMap((v) => Array.from(PATTERNS[v], Number))
}

/** Bar positions in module units, including the leading quiet zone. */
function bars(text: string) {
  const out: { x: number; w: number }[] = []
  let x = QUIET
  code128(text).forEach((w, i) => {
    if (i % 2 === 0) out.push({ x, w })
    x += w
  })
  return { bars: out, total: x + QUIET }
}

/** Standalone SVG (black on white, quiet zones included). `moduleWidth` and `height` are in pixels. */
export function code128Svg(text: string, opts: { moduleWidth?: number; height?: number } = {}): string {
  const { moduleWidth = 2, height = 60 } = opts
  const { bars: list, total } = bars(text)
  const width = total * moduleWidth
  const path = list.map((b) => `M${b.x} 0h${b.w}v1h-${b.w}z`).join("")
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${total} 1" ` +
    `preserveAspectRatio="none" shape-rendering="crispEdges">` +
    `<rect width="${total}" height="1" fill="#fff"/><path d="${path}" fill="#000"/></svg>`
  )
}

/** Draws the barcode into the box whose bottom-left corner is (x, y). Quiet zones are inside `width`. */
export function drawCode128(page: PDFPage, text: string, x: number, y: number, width: number, height: number) {
  const { bars: list, total } = bars(text)
  const unit = width / total
  page.drawRectangle({ x, y, width, height, color: rgb(1, 1, 1) })
  for (const b of list) {
    page.drawRectangle({ x: x + b.x * unit, y, width: b.w * unit, height, color: rgb(0, 0, 0) })
  }
}
