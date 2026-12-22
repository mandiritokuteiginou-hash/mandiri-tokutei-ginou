/* ============================================================================
* CV Generator MTGI — render PDF sisi klien (Increment 2, 12 Des 2026;
* direvisi 13 Des 2026: raster diganti CETAK DOM berlapisan teks)
* Mengubah XLSX hasil render (render.js) menjadi PDF A4 di browser admin:
* sheet XML digambar ulang sebagai HTML (nilai, gabung sel, batas, warna,
* huruf, gambar & bingkai dari drawing), lalu halaman dicetak browser ke
* PDF (print DOM) sehingga teks asli terseleksi & bisa dicari — bukan lagi
* raster html2canvas seperti versi 12 Des.
* Batas jujur: panduan fonetik (rPh/furigana pada label templat) tidak
* digambar ulang, huruf mengikuti font perangkat admin, bentuk vektor
* templat digambar sebagai kotak berteks. Tata letak mengikuti pageSetup templat:
* - JPC: A4 potret, jeda kolom manual templat -> 2 halaman, skala pas halaman
* - MHLW: A4 potret, jeda kolom manual templat -> 2 halaman, skala pas halaman
* - IPPS: A4 lanskap, hanya tab 履歴書, pas 1 halaman
* - Jinzainesia: A4 potret, pas lebar 1 halaman, tinggi mengalir per halaman
* ========================================================================== */
(function (global) {
'use strict';

var EMU = 9525; /* EMU per piksel CSS */
var A4 = { portrait: { w: 794, h: 1123, mmW: 210, mmH: 297 }, landscape: { w: 1123, h: 794, mmW: 297, mmH: 210 } };
var CFG = {
  JPC: { sheet: '履歴書', orient: 'portrait', mode: 'fit' },
  Jinzainesia: { sheet: 'Sheet1', orient: 'portrait', mode: 'fitWidth' },
  IPPS: { sheet: '履歴書', orient: 'landscape', mode: 'fit' },
  MHLW: { sheet: null, orient: 'portrait', mode: 'fit' } /* sheet pertama */
};

/* ---------------- util ---------------- */
function unesc(s) {
  return String(s == null ? '' : s)
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'").replace(/&#(\d+);/g, function (m, n) { return String.fromCharCode(+n); })
    .replace(/&#x([0-9a-fA-F]+);/g, function (m, n) { return String.fromCharCode(parseInt(n, 16)); })
    .replace(/&amp;/g, '&');
}
function escHtml(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function attrs(tag) {
  var out = {}, m, re = /([\w:.-]+)="([^"]*)"/g;
  while ((m = re.exec(tag))) out[m[1]] = m[2];
  return out;
}
function colIdx(name) { var n = 0; for (var i = 0; i < name.length; i++) n = n * 26 + (name.charCodeAt(i) - 64); return n - 1; }
function parseRef(ref) { var m = /^([A-Z]+)(\d+)$/.exec(ref); return { c: colIdx(m[1]), r: parseInt(m[2], 10) - 1 }; }

/* ---------------- shared strings & styles ---------------- */
function parseShared(xml) {
  if (!xml) return [];
  var out = [], m, re = /<si>([\s\S]*?)<\/si>/g;
  while ((m = re.exec(xml))) {
    /* Buang blok <rPh> (panduan fonetik/furigana templat): teks di dalamnya
    * BUKAN isi sel. Tanpa ini, bacaan furigana bocor menempel ke label —
    * mis. "現住所ゲンジュウショ" dan "履歴書クツレキシ" pada PDF lama (audit 13 Des). */
    var si = m[1].replace(/<rPh[\s\S]*?<\/rPh>/g, '');
    var parts = [], tm, tre = /<t[^>]*>([\s\S]*?)<\/t>/g;
    while ((tm = tre.exec(si))) parts.push(unesc(tm[1]));
    out.push(parts.join(''));
  }
  return out;
}
function parseTheme(xml) {
  var order = ['lt1', 'dk1', 'lt2', 'dk2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6', 'hlink', 'folHlink'];
  var map = {};
  if (!xml) return map;
  var cm = /<a:clrScheme[^>]*>([\s\S]*?)<\/a:clrScheme>/.exec(xml);
  if (!cm) return map;
  order.forEach(function (k) {
    var em = new RegExp('<a:' + k + '>([\\s\\S]*?)</a:' + k + '>').exec(cm[1]);
    if (!em) return;
    var sm = /(?:srgbClr val="([0-9A-Fa-f]{6})"|sysClr[^>]*lastClr="([0-9A-Fa-f]{6})")/.exec(em[1]);
    if (sm) map[k] = sm[1] || sm[2];
  });
  return map;
}
function resolveColor(c, theme) {
  if (!c) return null;
  if (c.rgb && /^[0-9A-Fa-f]{6,8}$/.test(c.rgb)) return '#' + c.rgb.slice(-6);
  if (c.theme !== undefined && c.theme !== null && c.theme !== '') {
    var order = ['lt1', 'dk1', 'lt2', 'dk2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6', 'hlink', 'folHlink'];
    var hex = theme[order[parseInt(c.theme, 10)] || 'dk1'];
    if (!hex) return '#000000';
    var r = parseInt(hex.slice(0, 2), 16), g = parseInt(hex.slice(2, 4), 16), b = parseInt(hex.slice(4, 6), 16);
    var tint = parseFloat(c.tint || '0');
    if (tint > 0) { r = Math.round(r * (1 - tint) + 255 * tint); g = Math.round(g * (1 - tint) + 255 * tint); b = Math.round(b * (1 - tint) + 255 * tint); }
    else if (tint < 0) { r = Math.round(r * (1 + tint)); g = Math.round(g * (1 + tint)); b = Math.round(b * (1 + tint)); }
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }
  return null;
}
function parseStyles(xml, theme) {
  var st = { fonts: [], fills: [], borders: [], xfs: [], numFmts: {} };
  if (!xml) return st;
  var m, re;
  re = /<numFmt numFmtId="(\d+)" formatCode="([^"]*)"\/>/g;
  while ((m = re.exec(xml))) st.numFmts[m[1]] = unesc(m[2]);
  var fontsBlk = /<fonts[^>]*>([\s\S]*?)<\/fonts>/.exec(xml);
  if (fontsBlk) {
    re = /<font>([\s\S]*?)<\/font>/g;
    while ((m = re.exec(fontsBlk[1]))) {
      var f = m[1], o = {};
      var nm = /<name val="([^"]*)"/.exec(f); if (nm) o.name = nm[1];
      var sz = /<sz val="([\d.]+)"/.exec(f); o.sz = sz ? parseFloat(sz[1]) : 11;
      o.b = /<b\/>|<b>/.test(f); o.i = /<i\/>|<i>/.test(f);
      o.u = /<u\/>|<u /.test(f);
      var col = /<color([^>]*)\/>/.exec(f); if (col) o.color = resolveColor(attrs('<c' + col[1] + '>'), theme);
      st.fonts.push(o);
    }
  }
  var fillsBlk = /<fills[^>]*>([\s\S]*?)<\/fills>/.exec(xml);
  if (fillsBlk) {
    re = /<fill>([\s\S]*?)<\/fill>/g;
    while ((m = re.exec(fillsBlk[1]))) {
      var fl = m[1], o = {};
      var pat = /<patternFill patternType="([^"]*)"/.exec(fl);
      o.pattern = pat ? pat[1] : 'none';
      var fg = /<fgColor([^>]*)\/>/.exec(fl); if (fg) o.fg = resolveColor(attrs('<c' + fg[1] + '>'), theme);
      st.fills.push(o);
    }
  }
  var borBlk = /<borders[^>]*>([\s\S]*?)<\/borders>/.exec(xml);
  if (borBlk) {
    re = /<border[^>]*>([\s\S]*?)<\/border>/g;
    while ((m = re.exec(borBlk[1]))) {
      var bd = m[1], o = {};
      ['left', 'right', 'top', 'bottom'].forEach(function (side) {
        var sm = new RegExp('<' + side + '([^>]*?)(?:/>|>([\\s\\S]*?)</' + side + '>)').exec(bd);
        if (!sm) return;
        var sa = attrs('<c' + sm[1] + '>');
        if (!sa.style || sa.style === 'none') return;
        var col = null;
        if (sm[2]) { var cm = /<color([^>]*)\/>/.exec(sm[2]); if (cm) col = resolveColor(attrs('<c' + cm[1] + '>'), theme); }
        o[side] = { style: sa.style, color: col || '#000000' };
      });
      st.borders.push(o);
    }
  }
  var xfsBlk = /<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/.exec(xml);
  if (xfsBlk) {
    re = /<xf\b[^>]*?(?:\/>|>[\s\S]*?<\/xf>)/g;
    while ((m = re.exec(xfsBlk[1]))) {
      var tag = m[0], a = attrs(tag), o = { fontId: +(a.fontId || 0), fillId: +(a.fillId || 0), borderId: +(a.borderId || 0), numFmtId: +(a.numFmtId || 0) };
      var al = /<alignment([^>]*)\/>/.exec(tag);
      if (al) o.align = attrs('<c' + al[1] + '>');
      st.xfs.push(o);
    }
  }
  return st;
}
var BORDER_CSS = { thin: '1px solid', hair: '1px solid', medium: '2px solid', thick: '3px solid', dashed: '1px dashed', dotted: '1px dotted', dashDot: '1px dashed', dashDotDot: '1px dotted', double: '3px double', slantDashDot: '1px dashed' };
function fmtValue(cell, styles) {
  var v = cell.v;
  if (v === null || v === undefined || v === '') return '';
  var xf = styles.xfs[cell.s || 0] || {};
  var fmt = styles.numFmts[xf.numFmtId] || '';
  var isDateFmt = /[ymd]/i.test(fmt) && /[:\/-]/.test(fmt + ' ') || [14, 15, 16, 17, 22, 27, 30, 36, 50, 57].indexOf(xf.numFmtId) >= 0;
  if (typeof v === 'number' && isDateFmt && v > 20000 && v < 90000) {
    var d = new Date(Math.round((v - 25569) * 86400000));
    var yy = d.getUTCFullYear(), mm = d.getUTCMonth() + 1, dd = d.getUTCDate();
    if (/yyyy/.test(fmt)) return yy + '/' + mm + '/' + dd;
    if (/yy/.test(fmt)) return (yy % 100) + '/' + mm + '/' + dd;
    return yy + '/' + mm + '/' + dd;
  }
  return String(v);
}

/* ---------------- model sheet ---------------- */
async function sheetEntry(zip, wantName) {
  var wbXml = await zip.file('xl/workbook.xml').async('string');
  var relsXml = await zip.file('xl/_rels/workbook.xml.rels').async('string');
  var relMap = {}, rm, relRe = /<Relationship[^>]*Id="([^"]+)"[^>]*Target="([^"]+)"/g;
  while ((rm = relRe.exec(relsXml))) relMap[rm[1]] = rm[2];
  var sheets = [], sm, sheetRe = /<sheet[^>]*name="([^"]+)"[^>]*r:id="([^"]+)"/g;
  while ((sm = sheetRe.exec(wbXml))) {
    var target = relMap[sm[2]] || '';
    if (target.charAt(0) === '/') target = target.slice(1);
    else if (target.indexOf('xl/') !== 0) target = 'xl/' + target.replace(/^\//, '');
    sheets.push({ name: sm[1].replace(/&amp;/g, '&'), path: target });
  }
  for (var i = 0; i < sheets.length; i++) if (sheets[i].name === wantName) return sheets[i];
  return sheets[0];
}
function resolveRel(baseDir, target) {
  if (target.charAt(0) === '/') return target.slice(1);
  var parts = (baseDir + '/' + target).split('/'), out = [];
  parts.forEach(function (seg) { if (seg === '..') out.pop(); else if (seg && seg !== '.') out.push(seg); });
  return out.join('/');
}
function parseSheet(xml, shared) {
  var model = { cols: {}, rows: {}, cells: {}, merges: [], colBreaks: [], margins: null, minC: 1e9, maxC: -1, minR: 1e9, maxR: -1, defColW: 8.43, defRowH: 15 };
  var sfp = /<sheetFormatPr[^>]*>/.exec(xml);
  if (sfp) { var sa = attrs(sfp[0]); if (sa.defaultColWidth) model.defColW = parseFloat(sa.defaultColWidth); if (sa.defaultRowHeight) model.defRowH = parseFloat(sa.defaultRowHeight); }
  var cm, colRe = /<col [^>]*>/g;
  while ((cm = colRe.exec(xml))) {
    var a = attrs(cm[0]);
    var mn = parseInt(a.min, 10) - 1, mx = parseInt(a.max, 10) - 1;
    if (mx - mn > 300) mx = mn + 300;
    for (var ci = mn; ci <= mx; ci++) model.cols[ci] = { w: a.width ? parseFloat(a.width) : model.defColW, hidden: a.hidden === '1' || a.hidden === 'true' };
  }
  var rm2, rowRe = /<row [^>]*?(?:\/>|>[\s\S]*?<\/row>)/g;
  while ((rm2 = rowRe.exec(xml))) {
    var rowTag = rm2[0];
    var ra = attrs(rowTag.slice(0, rowTag.indexOf('>') + 1));
    var ri = parseInt(ra.r, 10) - 1;
    model.rows[ri] = { h: ra.ht ? parseFloat(ra.ht) : null, hidden: ra.hidden === '1' || ra.hidden === 'true' };
    var cellRe = /<c [^>]*?(?:\/>|>[\s\S]*?<\/c>)/g, cel;
    while ((cel = cellRe.exec(rowTag))) {
      var cx = cel[0];
      var openTag = cx.slice(0, cx.indexOf('>') + 1);
      var ca = attrs(openTag);
      if (!ca.r) continue;
      var pos = parseRef(ca.r);
      var val = null;
      if (ca.t === 's') { var vm = /<v>([\s\S]*?)<\/v>/.exec(cx); if (vm) val = shared[parseInt(vm[1], 10)] || ''; }
      else if (ca.t === 'inlineStr') { var cxT = cx.replace(/<rPh[\s\S]*?<\/rPh>/g, ''); var parts = [], tm, tre = /<t[^>]*>([\s\S]*?)<\/t>/g; while ((tm = tre.exec(cxT))) parts.push(unesc(tm[1])); val = parts.join(''); }
      else { var vm2 = /<v>([\s\S]*?)<\/v>/.exec(cx); if (vm2) { var raw = unesc(vm2[1]); val = /^-?\d+(\.\d+)?$/.test(raw) ? parseFloat(raw) : raw; } }
      model.cells[pos.r + ',' + pos.c] = { v: val, s: ca.s !== undefined ? parseInt(ca.s, 10) : null, t: ca.t || '' };
      if (val !== null && val !== '') {
        model.minC = Math.min(model.minC, pos.c); model.maxC = Math.max(model.maxC, pos.c);
        model.minR = Math.min(model.minR, pos.r); model.maxR = Math.max(model.maxR, pos.r);
      }
    }
  }
  var mm, merRe = /<mergeCell ref="([A-Z]+\d+):([A-Z]+\d+)"/g;
  while ((mm = merRe.exec(xml))) {
    var p1 = parseRef(mm[1]), p2 = parseRef(mm[2]);
    model.merges.push({ r1: p1.r, c1: p1.c, r2: p2.r, c2: p2.c });
    model.minC = Math.min(model.minC, p1.c); model.maxC = Math.max(model.maxC, p2.c);
    model.minR = Math.min(model.minR, p1.r); model.maxR = Math.max(model.maxR, p2.r);
  }
  var cb = /<colBreaks[^>]*>([\s\S]*?)<\/colBreaks>/.exec(xml);
  if (cb) { var bm, bre = /<brk id="(\d+)"/g; while ((bm = bre.exec(cb[1]))) model.colBreaks.push(parseInt(bm[1], 10)); }
  var pm = /<pageMargins[^>]*>/.exec(xml);
  if (pm) model.margins = attrs(pm[0]);
  if (model.maxC < 0) { model.minC = 0; model.maxC = 0; model.minR = 0; model.maxR = 0; }
  return model;
}
function colPx(model, ci) {
  var c = model.cols[ci];
  if (c && c.hidden) return 0;
  var w = c ? c.w : model.defColW;
  return Math.round(w * 7 + 5);
}
function rowPx(model, ri) {
  var r = model.rows[ri];
  if (r && r.hidden) return 0;
  var h = (r && r.h) ? r.h : model.defRowH;
  return Math.round(h * 96 / 72);
}
async function parseDrawings(zip, sheetPath, model) {
  var out = [];
  var dir = sheetPath.substring(0, sheetPath.lastIndexOf('/'));
  var file = sheetPath.substring(sheetPath.lastIndexOf('/') + 1);
  var relsF = zip.file(dir + '/_rels/' + file + '.rels');
  if (!relsF) return out;
  var relsXml = await relsF.async('string');
  var dTarget = null, tags = relsXml.match(/<Relationship[^>]*>/g) || [];
  for (var i = 0; i < tags.length; i++) if (/Type="[^"]*\/drawing"/.test(tags[i])) { var dm = /Target="([^"]+)"/.exec(tags[i]); if (dm) dTarget = dm[1]; }
  if (!dTarget) return out;
  var dPath = resolveRel(dir, dTarget);
  var dFile = zip.file(dPath);
  if (!dFile) return out;
  var dXml = await dFile.async('string');
  var dDir = dPath.substring(0, dPath.lastIndexOf('/'));
  var dName = dPath.substring(dPath.lastIndexOf('/') + 1);
  var dRels = {};
  var drF = zip.file(dDir + '/_rels/' + dName + '.rels');
  if (drF) {
    var drXml = await drF.async('string'), dm2, dre = /<Relationship[^>]*Id="([^"]+)"[^>]*Target="([^"]+)"/g;
    while ((dm2 = dre.exec(drXml))) dRels[dm2[1]] = resolveRel(dDir, dm2[2]);
  }
  /* offset kumulatif */
  var cumX = [0], cumY = [0], ci, ri;
  for (ci = 0; ci <= model.maxC + 1; ci++) cumX.push(cumX[ci] + colPx(model, ci));
  for (ri = 0; ri <= model.maxR + 1; ri++) cumY.push(cumY[ri] + rowPx(model, ri));
  function posOf(anchorXml) {
    function blk(tag) { var m = new RegExp('<xdr:' + tag + '>([\\s\\S]*?)</xdr:' + tag + '>').exec(anchorXml); return m ? m[1] : ''; }
    function num(b, t) { var m = new RegExp('<xdr:' + t + '>(\\d+)</xdr:' + t + '>').exec(b); return m ? parseInt(m[1], 10) : 0; }
    var from = blk('from'), to = blk('to');
    var fc = num(from, 'col'), fr = num(from, 'row'), fco = num(from, 'colOff'), fro = num(from, 'rowOff');
    var x = (cumX[fc] || 0) + fco / EMU, y = (cumY[fr] || 0) + fro / EMU;
    var extM = /<(?:a|xdr):ext cx="(\d+)" cy="(\d+)"/.exec(anchorXml);
    var w, h;
    if (to) { var tc = num(to, 'col'), tr = num(to, 'row'), tco = num(to, 'colOff'), tro = num(to, 'rowOff'); w = (cumX[tc] || 0) + tco / EMU - x; h = (cumY[tr] || 0) + tro / EMU - y; }
    else if (extM) { w = parseInt(extM[1], 10) / EMU; h = parseInt(extM[2], 10) / EMU; }
    else { w = 0; h = 0; }
    return { x: x, y: y, w: w, h: h, r1: fr, c1: fc };
  }
  var am, aRe = /<xdr:(oneCellAnchor|twoCellAnchor)(\s[^>]*)?>([\s\S]*?)<\/xdr:\1>/g;
  while ((am = aRe.exec(dXml))) {
    var body = am[3], pos = posOf(body);
    model.minC = Math.min(model.minC, pos.c1); model.minR = Math.min(model.minR, pos.r1);
    if (body.indexOf('<xdr:pic>') >= 0) {
      var bm = /r:embed="([^"]+)"/.exec(body);
      var mediaPath = bm ? dRels[bm[1]] : null;
      var url = null;
      if (mediaPath && zip.file(mediaPath)) {
        var blob = await zip.file(mediaPath).async('blob');
        url = URL.createObjectURL(blob);
      }
      out.push({ type: 'pic', x: pos.x, y: pos.y, w: pos.w, h: pos.h, url: url });
    } else if (body.indexOf('<xdr:sp>') >= 0) {
      var texts = [], tm, tre = /<a:t>([\s\S]*?)<\/a:t>/g;
      while ((tm = tre.exec(body))) texts.push(unesc(tm[1]));
      var lnM = /<a:ln[^>]*>([\s\S]*?)<\/a:ln>/.exec(body);
      var lnColor = null, lnW = 9525;
      if (lnM) { var cm2 = /srgbClr val="([0-9A-Fa-f]{6})"/.exec(lnM[1]); if (cm2) lnColor = '#' + cm2[1]; var wm = /<a:ln w="(\d+)"/.exec(body); if (wm) lnW = parseInt(wm[1], 10); }
      var fillM = /<a:solidFill><a:srgbClr val="([0-9A-Fa-f]{6})"\/><\/a:solidFill>/.exec(body);
      out.push({ type: 'sp', x: pos.x, y: pos.y, w: pos.w, h: pos.h, text: texts.join(' '), lnColor: lnColor, lnW: lnW / EMU, fill: fillM ? '#' + fillM[1] : null });
    }
  }
  return out;
}

/* ---------------- gambar halaman ---------------- */
function fontStack(name) {
  /* kutip tunggal: string ini masuk ke atribut style="..." */
  var n = String(name || '');
  if (/明朝|Mincho|serif/i.test(n)) return "'Hiragino Mincho ProN','Hiragino Mincho Pro','YuMincho','Yu Mincho','MS PMincho','ＭＳ Ｐ明朝',serif";
  if (/ゴシック|Gothic/i.test(n)) return "'Hiragino Kaku Gothic ProN','Hiragino Sans','Yu Gothic','YuGothic','MS PGothic','ＭＳ Ｐゴシック',sans-serif";
  if (/Arial/i.test(n)) return 'Arial,Helvetica,sans-serif';
  return "Calibri,'Segoe UI',Arial,sans-serif";
}
function cellCss(cell, styles, s) {
  var xf = styles.xfs[cell.s || 0] || {};
  var font = styles.fonts[xf.fontId || 0] || { sz: 11 };
  var css = 'font-family:' + fontStack(font.name) + ';font-size:' + (font.sz * 96 / 72 * (s || 1)) + 'px;';
  if (font.b) css += 'font-weight:700;';
  if (font.i) css += 'font-style:italic;';
  if (font.u) css += 'text-decoration:underline;';
  if (font.color) css += 'color:' + font.color + ';';
  var fill = styles.fills[xf.fillId || 0];
  if (fill && fill.pattern === 'solid' && fill.fg) css += 'background:' + fill.fg + ';';
  var bor = styles.borders[xf.borderId || 0];
  if (bor) {
    ['top', 'right', 'bottom', 'left'].forEach(function (side) {
      if (bor[side]) css += 'border-' + side + ':' + (BORDER_CSS[bor[side].style] || '1px solid') + ' ' + bor[side].color + ';';
    });
  }
  var al = xf.align || {};
  var ha = al.horizontal || 'left';
  css += 'justify-content:' + (ha === 'center' || ha === 'centerContinuous' ? 'center' : (ha === 'right' ? 'flex-end' : 'flex-start')) + ';';
  css += 'text-align:' + (ha === 'center' || ha === 'centerContinuous' ? 'center' : (ha === 'right' ? 'right' : 'left')) + ';';
  var va = al.vertical || 'top';
  css += 'align-items:' + (va === 'center' ? 'center' : (va === 'bottom' ? 'flex-end' : 'flex-start')) + ';';
  return { css: css, wrap: !!al.wrapText, shrink: al.shrinkToFit === '1' || al.shrinkToFit === 'true', px: font.sz * 96 / 72 * (s || 1) };
}
function buildPages(model, styles, drawings, cfg) {
  var page = A4[cfg.orient];
  var mg = model.margins || {};
  function inch(v, dflt) { return v !== undefined && v !== '' ? parseFloat(v) * 96 : dflt; }
  var mL = inch(mg.left, 38), mR = inch(mg.right, 38), mT = inch(mg.top, 38), mB = inch(mg.bottom, 38);
  var contentW = page.w - mL - mR, contentH = page.h - mT - mB;
  /* rentang kolom dari jeda manual */
  var ranges = [], start = model.minC;
  model.colBreaks.slice().sort(function (a, b) { return a - b; }).forEach(function (b) {
    if (b > start && b <= model.maxC) { ranges.push([start, b - 1]); start = b; }
  });
  ranges.push([start, model.maxC]);
  var cumX = [], cumY = [], acc = 0, ci, ri;
  for (ci = 0; ci <= model.maxC + 1; ci++) { cumX[ci] = acc; acc += colPx(model, ci); }
  /* tinggi baris efektif: tiru auto-fit Excel untuk baris tanpa tinggi kustom
  * yang berisi teks multi-baris (label dwibahasa templat Jinzainesia) */
  var rowPxArr = [];
  for (ri = 0; ri <= model.maxR + 1; ri++) rowPxArr[ri] = rowPx(model, ri);
  var cellsByRow = {};
  Object.keys(model.cells).forEach(function (k) {
    var r = parseInt(k.split(',')[0], 10);
    (cellsByRow[r] = cellsByRow[r] || []).push({ key: k, cell: model.cells[k] });
  });
  var mergeSpan = {};
  model.merges.forEach(function (mgc) { if (mgc.r2 > mgc.r1) mergeSpan[mgc.r1 + ',' + mgc.c1] = true; });
  var mergeSpanW = {};
  model.merges.forEach(function (mgc) {
    var wsum = 0, cc2;
    for (cc2 = mgc.c1; cc2 <= mgc.c2; cc2++) wsum += colPx(model, cc2);
    mergeSpanW[mgc.r1 + ',' + mgc.c1] = wsum;
  });
  /* Perkiraan baris visual: baris eksplisit (\n) + lipatan kata (wrap) untuk sel
  * wrapText — teks satu baris panjang di kolom sempit (mis. rincian pekerjaan
  * Jinzainesia) meluber ke baris bawah pada PDF lama karena tak terhitung. */
  function estLines(text, fontPx, availW) {
    var total = 0;
    String(text).split('\n').forEach(function (ln) {
      var w = 0, i;
      for (i = 0; i < ln.length; i++) w += (ln.charCodeAt(i) > 0x2E7F ? fontPx : fontPx * 0.52);
      total += Math.max(1, Math.ceil(w / Math.max(availW - 4, 24)));
    });
    return total;
  }
  for (ri = model.minR; ri <= model.maxR; ri++) {
    var rowDef = model.rows[ri];
    if ((rowDef && rowDef.h) || (rowDef && rowDef.hidden)) continue;
    var list = cellsByRow[ri] || [];
    for (var li = 0; li < list.length; li++) {
      var cell0 = list[li].cell;
      if (mergeSpan[list[li].key]) continue; /* sel gabung vertikal tidak memicu auto-fit */
      var v0 = fmtValue(cell0, styles);
      if (!v0) continue;
      var xf0 = styles.xfs[cell0.s || 0] || {};
      var f0 = styles.fonts[xf0.fontId || 0] || { sz: 11 };
      var fontPx = f0.sz * 96 / 72;
      var lines = String(v0).split('\n').length;
      if (xf0.align && xf0.align.wrapText) {
        var cIdx = parseInt(list[li].key.split(',')[1], 10);
        var cellW = mergeSpanW[list[li].key] || colPx(model, cIdx);
        lines = Math.max(lines, estLines(v0, fontPx, cellW));
      }
      if (lines < 2) continue;
      var need = lines * fontPx * 1.18 + 3;
      if (need > rowPxArr[ri]) rowPxArr[ri] = need;
    }
  }
  acc = 0;
  for (ri = 0; ri <= model.maxR + 1; ri++) { cumY[ri] = acc; acc += rowPxArr[ri]; }
  var totalH = cumY[model.maxR + 1] - cumY[model.minR];
  /* peta gabung */
  var master = {}, covered = {};
  model.merges.forEach(function (mgc) {
    master[mgc.r1 + ',' + mgc.c1] = mgc;
    for (var r = mgc.r1; r <= mgc.r2; r++) for (var c = mgc.c1; c <= mgc.c2; c++) if (r !== mgc.r1 || c !== mgc.c1) covered[r + ',' + c] = true;
  });
  var pages = [];
  ranges.forEach(function (rg) {
    var natW = 0; for (ci = rg[0]; ci <= rg[1]; ci++) natW += colPx(model, ci);
    if (!natW) return;
    var rowRanges = [];
    if (cfg.mode === 'fit') {
      var s = Math.min(contentW / natW, contentH / totalH);
      if (s > 1.5) s = 1.5;
      rowRanges.push({ r1: model.minR, r2: model.maxR, s: s });
    } else {
      var s2 = Math.min(contentW / natW, 1.3);
      var cur = model.minR, accH = 0, r;
      for (r = model.minR; r <= model.maxR; r++) {
        var rh = rowPxArr[r] * s2;
        if (accH + rh > contentH && r > cur) { rowRanges.push({ r1: cur, r2: r - 1, s: s2 }); cur = r; accH = 0; }
        accH += rh;
      }
      rowRanges.push({ r1: cur, r2: model.maxR, s: s2 });
      /* Spesifikasi format (Jinzainesia) = tepat 1 halaman: bila tinggi alami
      * (sesudah auto-fit baris) meluber ke halaman 2, kecilkan skala sampai
      * muat satu halaman — meniru fitToPage templat — selama skala masih
      * terbaca (>= 0.3); di bawah itu biarkan mengalir apa adanya. */
      if (rowRanges.length > 1) {
        var sFit = Math.min(s2, contentH / totalH);
        if (sFit >= 0.3 && sFit < s2) rowRanges = [{ r1: model.minR, r2: model.maxR, s: sFit }];
      }
    }
    rowRanges.forEach(function (rr) {
      var s = rr.s;
      var html = '<div class="cvpdf-page" style="position:relative;width:' + page.w + 'px;height:' + page.h + 'px;background:#fff;overflow:hidden;">';
      html += '<div style="position:absolute;left:' + mL + 'px;top:' + mT + 'px;">';
      /* sel */
      for (var r = rr.r1; r <= rr.r2; r++) {
        for (var c = rg[0]; c <= rg[1]; c++) {
          var key = r + ',' + c;
          if (covered[key]) continue;
          var cell = model.cells[key];
          var mgc = master[key];
          var cEnd = mgc ? Math.min(mgc.c2, rg[1]) : c;
          var rEnd = mgc ? Math.min(mgc.r2, rr.r2) : r;
          var w = 0, cc; for (cc = c; cc <= cEnd; cc++) w += colPx(model, cc);
          var h = 0, rc; for (rc = r; rc <= rEnd; rc++) h += rowPxArr[rc];
          if (!w || !h) continue;
          var hasStyle = cell && cell.s !== null && cell.s !== 0;
          var val = cell ? fmtValue(cell, styles) : '';
          val = String(val).replace(/\r\n?|&#13;\n?|&#10;/g, '\n');
          if (!val && !hasStyle && !mgc) continue;
          var cs = cell ? cellCss(cell, styles, s) : { css: '', wrap: false };
          var x = (cumX[c] - cumX[rg[0]]) * s, y = (cumY[r] - cumY[rr.r1]) * s;
          /* shrinkToFit: kecilkan huruf sampai teks satu baris muat (perkiraan lebar glif) */
          var fitCss = '';
          if (cs.shrink && val && String(val).indexOf('\n') < 0) {
            var em = 0, gi;
            for (gi = 0; gi < String(val).length; gi++) em += String(val).charCodeAt(gi) > 0x2E7F ? 1 : 0.6;
            var muat = (w * s - 6) / em;
            if (muat < cs.px) fitCss = 'font-size:' + muat + 'px;';
          }
/* label banyak baris di sel pendek (Jinzainesia): kecilkan huruf sampai tinggi muat */
          if (val && (cs.wrap || String(val).indexOf('\n') >= 0)) {
            var px = cs.px, baris = estLines(val, px, w * s);
            /* kata latin terpanjang juga harus muat selebar sel, jangan terpotong di tengah */
            var kata = Math.max.apply(null, String(val).split(/[\s\u2E80-\uFFFF]+/).map(function (k) { return k.length; }));
            while (px > 5 && (baris * px * 1.15 > h * s - 1 || kata * px * 0.62 > w * s - 4)) { px -= 0.5; baris = estLines(val, px, w * s); }
            if (px < cs.px) fitCss = 'font-size:' + px + 'px;';
          }
          html += '<div style="position:absolute;left:' + x + 'px;top:' + y + 'px;width:' + (w * s) + 'px;height:' + (h * s) + 'px;'
            + 'box-sizing:border-box;padding:0 2px;overflow:hidden;display:flex;' + cs.css + fitCss + '">'
            + '<div style="width:100%;line-height:1.15;' + (cs.wrap || String(val).indexOf('\n') >= 0 ? 'white-space:pre-wrap;word-break:break-word;' : 'white-space:nowrap;') + '">'
            + escHtml(val).replace(/\n/g, '<br>') + '</div></div>';
        }
      }
      /* gambar & bentuk */
      drawings.forEach(function (d) {
        var x = (d.x - cumX[rg[0]]) * s, y = (d.y - cumY[rr.r1]) * s;
        if (d.x + d.w < cumX[rg[0]] || d.x > cumX[rg[1] + 1]) return;
        if (d.y + d.h < cumY[rr.r1] || d.y > cumY[rr.r2 + 1]) return;
        if (d.type === 'pic' && d.url) {
          var dw = d.w, dh = d.h;
          /* foto yang berjangkar di awal kotak gabung tidak boleh keluar dari kotaknya */
          model.merges.forEach(function (g) {
            if (Math.abs(cumX[g.c1] - d.x) > 2 || Math.abs(cumY[g.r1] - d.y) > 20) return;
            var bw = cumX[g.c2 + 1] - cumX[g.c1], bh = cumY[g.r2 + 1] - cumY[g.r1];
            var k = Math.min(1, (bw - 4) / d.w, (bh - 4) / d.h);
            dw = d.w * k; dh = d.h * k;
            x = (cumX[g.c1] - cumX[rg[0]] + (bw - dw) / 2) * s; y = (cumY[g.r1] - cumY[rr.r1] + (bh - dh) / 2) * s;
          });
          html += '<img src="' + d.url + '" style="position:absolute;left:' + x + 'px;top:' + y + 'px;width:' + (dw * s) + 'px;height:' + (dh * s) + 'px;object-fit:fill;">';
        } else if (d.type === 'sp') {
          html += '<div style="position:absolute;left:' + x + 'px;top:' + y + 'px;width:' + (d.w * s) + 'px;height:' + (d.h * s) + 'px;box-sizing:border-box;'
            + (d.lnColor ? 'border:' + Math.max(1, d.lnW * s) + 'px solid ' + d.lnColor + ';' : '')
            + (d.fill ? 'background:' + d.fill + ';' : '')
            + 'font-size:' + (8 * s) + 'px;line-height:1.35;padding:2px;color:#333;overflow:hidden;font-family:' + fontStack('ＭＳ Ｐゴシック') + ';">' + escHtml(d.text) + '</div>';
        }
      });
      html += '</div></div>';
      pages.push(html);
    });
  });
  return { pages: pages, page: page };
}

/* ---------------- API ----------------
* PDF kini dibuat lewat CETAK DOM (perbaikan 13 Des 2026, menggantikan raster
* html2canvas->jsPDF): halaman HTML yang sama dicetak browser ke PDF sehingga
* teks asli terseleksi & bisa dicari. Jalur: buildPrint() menyusun dokumen
* cetak; printPdf() membukanya di iframe tersembunyi lalu memanggil print() —
* admin memilih "Simpan sebagai PDF" pada dialog cetak browser.
* Batas jujur: panduan fonetik (rPh/furigana label templat) tidak digambar
* ulang; huruf mengikuti font perangkat pengguna, sama seperti sebelumnya. */
var PRINT_CSS = function (orient) {
  return '@page { size: A4 ' + orient + '; margin: 0; }'
    + 'html, body { margin: 0; padding: 0; background: #fff; }'
    + '* { -webkit-print-color-adjust: exact; print-color-adjust: exact; }'
    + '.cvpdf-page { page-break-after: always; break-after: page; page-break-inside: avoid; break-inside: avoid; }'
    + '.cvpdf-page:last-child { page-break-after: auto; break-after: auto; }';
};
async function buildPrint(xlsxBlob, formatKey) {
  var cfg = CFG[formatKey];
  if (!cfg) throw new Error('Format tidak dikenal: ' + formatKey);
  if (typeof JSZip === 'undefined') throw new Error('JSZip belum dimuat');
  var zip = await JSZip.loadAsync(xlsxBlob);
  var shared = [];
  var ssF = zip.file('xl/sharedStrings.xml');
  if (ssF) shared = parseShared(await ssF.async('string'));
  var theme = {};
  var thF = zip.file('xl/theme/theme1.xml');
  if (thF) theme = parseTheme(await thF.async('string'));
  var styles = { fonts: [], fills: [], borders: [], xfs: [], numFmts: {} };
  var stF = zip.file('xl/styles.xml');
  if (stF) styles = parseStyles(await stF.async('string'), theme);
  var entry = await sheetEntry(zip, cfg.sheet);
  var sheetXml = await zip.file(entry.path).async('string');
  var model = parseSheet(sheetXml, shared);
  var drawings = await parseDrawings(zip, entry.path, model);
  var built = buildPages(model, styles, drawings, cfg);
  if (!built.pages.length) throw new Error('Tidak ada halaman yang bisa digambar');
  return {
    format: formatKey,
    orient: cfg.orient,
    page: built.page,
    pagesHtml: built.pages.join(''),
    pageCount: built.pages.length,
    css: PRINT_CSS(cfg.orient),
    drawings: drawings
  };
}
async function printPdf(xlsxBlob, formatKey) {
  var pr = await buildPrint(xlsxBlob, formatKey);
  var iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0;';
  document.body.appendChild(iframe);
  var doc = iframe.contentDocument;
  doc.open();
  doc.write('<!DOCTYPE html><html><head><meta charset="utf-8"><style>' + pr.css + '</style></head><body>' + pr.pagesHtml + '</body></html>');
  doc.close();
  try {
    var imgs = doc.querySelectorAll('img');
    await Promise.all(Array.prototype.map.call(imgs, function (im) {
      if (im.complete && im.naturalWidth > 0) return Promise.resolve();
      return new Promise(function (res) { im.onload = res; im.onerror = res; });
    }));
    if (doc.fonts && doc.fonts.ready) { try { await doc.fonts.ready; } catch (e) {} }
    iframe.contentWindow.focus();
    iframe.contentWindow.print();
  } finally {
    setTimeout(function () {
      iframe.remove();
      pr.drawings.forEach(function (d) { if (d.url) URL.revokeObjectURL(d.url); });
    }, 60000);
  }
  return { pageCount: pr.pageCount, orient: pr.orient };
}

global.CVPdf = { buildPrint: buildPrint, printPdf: printPdf, _internals: { parseSheet: parseSheet, parseStyles: parseStyles, buildPages: buildPages, parseDrawings: parseDrawings, sheetEntry: sheetEntry, parseShared: parseShared, parseTheme: parseTheme } };
})(typeof window !== 'undefined' ? window : globalThis);
