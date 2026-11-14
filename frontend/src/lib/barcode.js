// Minimal Code 128-B encoder — renders a barcode SVG for labels (no dependencies).
// Source table: standard Code 128 bar/space width patterns (values 0-106).

const PATTERNS = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
];

const START_B = 104;
const STOP = 106;

/** Encode a string to Code 128-B. Returns array of 1/0 module values (1 = bar). */
export function code128(text) {
  const chars = String(text);
  if (!chars || [...chars].some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) > 126)) return null;

  const values = [START_B];
  let checksum = START_B;
  for (let i = 0; i < chars.length; i++) {
    const v = chars.charCodeAt(i) - 32;
    values.push(v);
    checksum += v * (i + 1);
  }
  values.push(checksum % 103);
  values.push(STOP);

  const modules = [];
  for (const v of values) {
    const widths = PATTERNS[v];
    let bar = true;
    for (const w of widths) {
      for (let i = 0; i < Number(w); i++) modules.push(bar ? 1 : 0);
      bar = !bar;
    }
  }
  return modules;
}

/** Render a Code 128-B barcode as an SVG string (viewBox 0 0 width height, black bars). */
export function barcodeSvg(text, { height = 44, moduleWidth = 2, quiet = 10 } = {}) {
  const modules = code128(text);
  if (!modules) return null;
  const width = modules.length * moduleWidth;
  let x = 0;
  let bars = '';
  for (const m of modules) {
    if (m) bars += `<rect x="${x}" y="0" width="${moduleWidth}" height="${height}"/>`;
    x += moduleWidth;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width + quiet * 2} ${height}" shape-rendering="crispEdges" role="img" aria-label="${text}">` +
    `<g fill="#000" transform="translate(${quiet},0)">${bars}</g></svg>`;
}
