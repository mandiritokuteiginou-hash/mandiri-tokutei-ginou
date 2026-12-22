/* Excel 履歴書 (format MHLW) disusun dari nol: kisi rapi, garis luar tebal,
 * pemisah tahun/bulan putus-putus, foto 30×40 mm di kanan atas, 2 halaman A4. */
(function (global) {
'use strict';

var LEBAR = [11, 5.5, 45, 11, 24];          /* kolom A–E (satuan karakter) */
var FONT = 'ＭＳ 明朝';

function x(s) {
  return String(s == null ? '' : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function besar(teks, tangga, min) {
  var n = String(teks || '').length;
  for (var i = 0; i < tangga.length; i++) if (n <= tangga[i][0]) return tangga[i][1];
  return min;
}

/* Lembar: sel disimpan sebagai {nilai, gaya}; garis dipasang per sisi. */
function Lembar() { this.sel = {}; this.tinggi = []; this.gabung = []; }
Lembar.prototype.baris = function (h) { this.tinggi.push(h); return this.tinggi.length; };
Lembar.prototype.c = function (r, k) {
  var id = r + ',' + k;
  return this.sel[id] || (this.sel[id] = { v: '', g: {}, b: {} });
};
/* Tulis nilai pada rentang (gabung otomatis). g: {sz, h, v, wrap, tebal, kecil} */
Lembar.prototype.tulis = function (r1, k1, r2, k2, nilai, g) {
  for (var r = r1; r <= r2; r++) for (var k = k1; k <= k2; k++) this.c(r, k).g = g || {};
  this.c(r1, k1).v = nilai;
  if (r2 > r1 || k2 > k1) this.gabung.push([r1, k1, r2, k2]);
};
Lembar.prototype.sisi = function (r, k, s, gaya) { this.c(r, k).b[s] = gaya; };
/* Garis di bawah baris r, antara kolom k1..k2. */
Lembar.prototype.datar = function (r, k1, k2, gaya) {
  for (var k = k1; k <= k2; k++) { this.sisi(r, k, 'bottom', gaya); if (r < this.tinggi.length) this.sisi(r + 1, k, 'top', gaya); }
};
/* Garis di kanan kolom k, antara baris r1..r2. */
Lembar.prototype.tegak = function (r1, r2, k, gaya) {
  for (var r = r1; r <= r2; r++) { this.sisi(r, k, 'right', gaya); if (k < LEBAR.length - 1) this.sisi(r, k + 1, 'left', gaya); }
};
Lembar.prototype.bingkai = function (r1, k1, r2, k2, gaya) {
  for (var r = r1; r <= r2; r++) { this.sisi(r, k1, 'left', gaya); this.sisi(r, k2, 'right', gaya); }
  for (var k = k1; k <= k2; k++) { this.sisi(r1, k, 'top', gaya); this.sisi(r2, k, 'bottom', gaya); }
};

function tabel(L, judul, data, jumlah) {
  var awal = L.baris(20);
  L.tulis(awal, 0, awal, 0, '年', { h: 'center' });
  L.tulis(awal, 1, awal, 1, '月', { h: 'center' });
  L.tulis(awal, 2, awal, 4, judul, { h: 'center' });
  var n = Math.max(jumlah, data.length);
  for (var i = 0; i < n; i++) {
    var r = L.baris(26), d = data[i] || {};
    var y = d.ym ? d.ym.y : (d.y || ''), m = d.ym ? (d.ym.m || '') : (d.m || '');
    L.tulis(r, 0, r, 0, y, { h: 'center', sz: 11 });
    L.tulis(r, 1, r, 1, m, { h: 'center', sz: 11 });
    L.tulis(r, 2, r, 4, d.t || '', {
      sz: besar(d.t, [[46, 12], [60, 10.5], [80, 9]], 8), kecil: true,
      h: d.c === 'tengah' ? 'center' : (d.c === 'kanan' ? 'right' : 'left')
    });
  }
  var akhir = awal + n;
  for (var rr = awal; rr < akhir; rr++) L.datar(rr, 0, 4, 'thin');
  L.tegak(awal, akhir, 0, 'dashed');
  L.tegak(awal, akhir, 1, 'thin');
  L.bingkai(awal, 0, akhir, 4, 'medium');
}
function kotak(L, judul, isi, tinggi, sz) {
  var a = L.baris(20);
  L.tulis(a, 0, a, 4, judul, { sz: 9 });
  var b = L.baris(tinggi);
  L.tulis(b, 0, b, 4, isi, { sz: sz, v: 'top', wrap: true });
  L.datar(a, 0, 4, 'thin');
  L.bingkai(a, 0, b, 4, 'medium');
}

function susun(p, adaFoto, sekarang) {
  var R = global.CVRender._internals;
  var now = sekarang || new Date();
  var b = R.bersih;
  var L = new Lembar();
  var tgl = String(p.tanggal_lahir || '').split('-');
  var lahir = tgl.length === 3
    ? tgl[0] + '年　' + (+tgl[1]) + '月　' + (+tgl[2]) + '日生　（満' + R.umurDari(p.tanggal_lahir, now) + '歳）' : '';
  var diJp = p.cabang === 'jepang' && p.alamat_jp && b(p.alamat_jp.alamat);
  var kodePos = diJp ? b(p.alamat_jp.kode_pos) : '';
  var alamat = diJp ? b(p.alamat_jp.alamat) : b(p.alamat);
  var kontak = diJp && b(p.alamat) ? b(p.alamat) : (alamat ? '同上' : '');
  var telp = b(p.telepon_jp) || R.cleanPhone(p.wa);
  var email = b(p.email);

  var j = L.baris(32);
  L.tulis(j, 0, j, 2, '履　歴　書', { sz: 20, tebal: true, v: 'bottom' });
  var t = L.baris(18);
  L.tulis(t, 0, t, 3, now.getFullYear() + '年　' + (now.getMonth() + 1) + '月　' + now.getDate() + '日現在', { h: 'right', sz: 10 });
  var f = L.baris(18), n = L.baris(62), l = L.baris(28);
  L.tulis(f, 0, f, 0, 'ふりがな', { sz: 8 });
  L.tulis(f, 1, f, 3, b(p.katakana), { sz: 10 });
  L.tulis(n, 0, n, 0, '氏　名', { sz: 10 });
  L.tulis(n, 1, n, 3, b(p.nama), { sz: besar(p.nama, [[24, 22], [32, 18]], 14), h: 'center', kecil: true });
  L.tulis(l, 0, l, 2, lahir, { h: 'center' });
  L.tulis(l, 3, l, 3, '※性別　' + R.genderJP(p.gender), { h: 'center' });
  L.tulis(j, 4, l, 4, adaFoto ? '' : '写真をはる位置\n\n縦 36〜40mm\n横 24〜30mm', { sz: 8, h: 'center', wrap: true });
  if (!adaFoto) L.bingkai(j, 4, l, 4, 'dashed');
  L.datar(f, 0, 3, 'dashed'); L.datar(n, 0, 3, 'thin');
  L.tegak(l, l, 2, 'thin');
  L.bingkai(f, 0, n, 3, 'medium'); L.bingkai(l, 0, l, 3, 'medium');

  function blokAlamat(label, furi, isi, tel, surel, catatan) {
    var a = L.baris(19), c = L.baris(58);
    L.tulis(a, 0, a, 0, 'ふりがな', { sz: 8 });
    L.tulis(a, 1, a, 3, furi, { sz: 9 });
    L.tulis(c, 0, c, 0, label, { sz: 9, v: 'top', wrap: true });
    L.tulis(c, 1, c, 3, (catatan ? '（現住所以外に連絡を希望する場合のみ記入）\n' : '') + isi,
      { sz: besar(isi, [[110, 11], [170, 9.5]], 8), wrap: true });
    L.tulis(a, 4, a, 4, '電話　' + tel, { sz: 9, kecil: true });
    L.tulis(c, 4, c, 4, 'E-mail\n' + (surel.length > 26 ? surel.replace('@', '\n@') : surel), { sz: besar(surel, [[26, 9]], 8), v: 'top', wrap: true });
    L.datar(a, 0, 3, 'dashed'); L.datar(a, 4, 4, 'thin');
    L.tegak(a, c, 3, 'thin');
    return [a, c];
  }
  var g = blokAlamat('現住所\n〒' + kodePos, b(p.alamat_jp && p.alamat_jp.furigana), alamat, telp, email, false);
  var s = blokAlamat('連絡先\n〒', '', kontak, diJp ? R.cleanPhone(p.wa) : '', '', true);
  L.datar(g[1], 0, 4, 'thin');
  L.bingkai(g[0], 0, s[1], 4, 'medium');
  L.baris(9);

  var riwayat = global.CVMhlwPdf.barisRiwayat(p, R);
  tabel(L, '学　歴・職　歴（各別にまとめて書く）', riwayat.slice(0, 16), 16);
  var putus = L.tinggi.length;

  tabel(L, '学　歴・職　歴（各別にまとめて書く）', riwayat.slice(16), 6);
  tabel(L, '免　許・資　格', R.buildQuals(p, 'jpc').map(function (q) { return { y: q.y, m: q.m, t: q.text }; }), 6);
  L.baris(10);
  var mot = R.susunMotivasi(p);
  kotak(L, '志望の動機、特技、好きな学科、アピールポイントなど', mot, 170, besar(mot, [[380, 11], [550, 9.5]], 8));
  L.baris(10);
  var kib = R.susunKibou(p);
  kotak(L, '本人希望記入欄（特に給料・職種・勤務時間・勤務地・その他についての希望などがあれば記入）', kib, 100, besar(kib, [[220, 11], [340, 9.5]], 8));
  return { L: L, putus: putus };
}

function kolom(k) { return 'ABCDE'.charAt(k); }

function xmlBuku(hasil, foto) {
  var L = hasil.L;
  var fonts = [], borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>'], xfs = [];
  function daftar(arr, s) { var i = arr.indexOf(s); if (i < 0) { arr.push(s); i = arr.length - 1; } return i; }
  function font(g) {
    return daftar(fonts, '<font>' + (g.tebal ? '<b/>' : '') + '<sz val="' + (g.sz || 11) + '"/><name val="' + FONT + '"/><family val="1"/><charset val="128"/></font>');
  }
  function garis(bd) {
    return daftar(borders, '<border>' + ['left', 'right', 'top', 'bottom'].map(function (s) {
      return bd[s] ? '<' + s + ' style="' + bd[s] + '"><color rgb="FF000000"/></' + s + '>' : '<' + s + '/>';
    }).join('') + '<diagonal/></border>');
  }
  function xf(g, bd) {
    var al = '<alignment horizontal="' + (g.h || 'left') + '" vertical="' + (g.v || 'center') + '"'
      + (g.wrap ? ' wrapText="1"' : '') + (g.kecil ? ' shrinkToFit="1"' : '')
      + (g.h !== 'center' && !g.wrap ? ' indent="1"' : '') + '/>';
    return daftar(xfs, '<xf numFmtId="0" fontId="' + font(g) + '" fillId="0" borderId="' + garis(bd) + '" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">' + al + '</xf>');
  }
  font({}); xf({}, {});

  var rows = '';
  L.tinggi.forEach(function (h, i) {
    var r = i + 1, cells = '';
    for (var k = 0; k < LEBAR.length; k++) {
      var s = L.sel[r + ',' + k];
      if (!s) continue;
      var ref = kolom(k) + r, id = xf(s.g, s.b);
      if (s.v === '' || s.v == null) cells += '<c r="' + ref + '" s="' + id + '"/>';
      else if (typeof s.v === 'number') cells += '<c r="' + ref + '" s="' + id + '"><v>' + s.v + '</v></c>';
      else cells += '<c r="' + ref + '" s="' + id + '" t="inlineStr"><is><t xml:space="preserve">' + x(s.v) + '</t></is></c>';
    }
    rows += '<row r="' + r + '" ht="' + h + '" customHeight="1">' + cells + '</row>';
  });

  var NS = 'http://schemas.openxmlformats.org/';
  var KEPALA = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  var sheet = KEPALA + '<worksheet xmlns="' + NS + 'spreadsheetml/2006/main" xmlns:r="' + NS + 'officeDocument/2006/relationships">'
    + '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:E' + L.tinggi.length + '"/>'
    + '<sheetViews><sheetView workbookViewId="0" showGridLines="0"/></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>'
    + LEBAR.map(function (w, k) { return '<col min="' + (k + 1) + '" max="' + (k + 1) + '" width="' + w + '" customWidth="1"/>'; }).join('')
    + '</cols><sheetData>' + rows + '</sheetData><mergeCells count="' + L.gabung.length + '">'
    + L.gabung.map(function (m) { return '<mergeCell ref="' + kolom(m[1]) + m[0] + ':' + kolom(m[3]) + m[2] + '"/>'; }).join('')
    + '</mergeCells><printOptions horizontalCentered="1"/>'
    + '<pageMargins left="0.4" right="0.4" top="0.45" bottom="0.45" header="0" footer="0"/>'
    + '<pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/>'
    + '<rowBreaks count="1" manualBreakCount="1"><brk id="' + hasil.putus + '" max="16383" man="1"/></rowBreaks>'
    + (foto ? '<drawing r:id="rId1"/>' : '') + '</worksheet>';

  var styles = KEPALA + '<styleSheet xmlns="' + NS + 'spreadsheetml/2006/main">'
    + '<fonts count="' + fonts.length + '">' + fonts.join('') + '</fonts>'
    + '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>'
    + '<borders count="' + borders.length + '">' + borders.join('') + '</borders>'
    + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
    + '<cellXfs count="' + xfs.length + '">' + xfs.join('') + '</cellXfs>'
    + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

  var REL = NS + 'officeDocument/2006/relationships/';
  function rels(daftarRel) {
    return KEPALA + '<Relationships xmlns="' + NS + 'package/2006/relationships">' + daftarRel.map(function (d, i) {
      return '<Relationship Id="rId' + (i + 1) + '" Type="' + REL + d[0] + '" Target="' + d[1] + '"/>';
    }).join('') + '</Relationships>';
  }
  var CT = 'application/vnd.openxmlformats-officedocument.';
  var berkas = {
    '[Content_Types].xml': KEPALA + '<Types xmlns="' + NS + 'package/2006/content-types">'
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
      + (foto ? '<Default Extension="' + foto.ext + '" ContentType="image/' + (foto.ext === 'png' ? 'png' : 'jpeg') + '"/>' : '')
      + '<Override PartName="/xl/workbook.xml" ContentType="' + CT + 'spreadsheetml.sheet.main+xml"/>'
      + '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="' + CT + 'spreadsheetml.worksheet+xml"/>'
      + '<Override PartName="/xl/styles.xml" ContentType="' + CT + 'spreadsheetml.styles+xml"/>'
      + (foto ? '<Override PartName="/xl/drawings/drawing1.xml" ContentType="' + CT + 'drawing+xml"/>' : '') + '</Types>',
    '_rels/.rels': rels([['officeDocument', 'xl/workbook.xml']]),
    'xl/workbook.xml': KEPALA + '<workbook xmlns="' + NS + 'spreadsheetml/2006/main" xmlns:r="' + NS + 'officeDocument/2006/relationships">'
      + '<sheets><sheet name="履歴書" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': rels([['worksheet', 'worksheets/sheet1.xml'], ['styles', 'styles.xml']]),
    'xl/styles.xml': styles,
    'xl/worksheets/sheet1.xml': sheet
  };
  if (foto) {
    /* 30×40 mm, di tengah kolom E pada blok nama. */
    var cx = 1080000, cy = 1440000;
    var geser = Math.max(0, Math.round(((LEBAR[4] * 7 + 5) * 9525 - cx) / 2));
    berkas['xl/worksheets/_rels/sheet1.xml.rels'] = rels([['drawing', '../drawings/drawing1.xml']]);
    berkas['xl/drawings/_rels/drawing1.xml.rels'] = rels([['image', '../media/foto.' + foto.ext]]);
    berkas['xl/drawings/drawing1.xml'] = KEPALA + '<xdr:wsDr xmlns:xdr="' + NS + 'drawingml/2006/spreadsheetDrawing" xmlns:a="' + NS + 'drawingml/2006/main" xmlns:r="' + NS + 'officeDocument/2006/relationships">'
      + '<xdr:oneCellAnchor><xdr:from><xdr:col>4</xdr:col><xdr:colOff>' + geser + '</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>228600</xdr:rowOff></xdr:from>'
      + '<xdr:ext cx="' + cx + '" cy="' + cy + '"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="2" name="写真"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>'
      + '<xdr:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>'
      + '<xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>';
    berkas['xl/media/foto.' + foto.ext] = foto.data;
  }
  return berkas;
}

async function render(p, opts) {
  var foto = opts && opts.photo && opts.photo.data ? opts.photo : null;
  var berkas = xmlBuku(susun(p, !!foto), foto);
  var zip = new global.JSZip();
  Object.keys(berkas).forEach(function (n) { zip.file(n, berkas[n]); });
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

global.CVMhlwXlsx = { render: render };
})(typeof window !== 'undefined' ? window : globalThis);
