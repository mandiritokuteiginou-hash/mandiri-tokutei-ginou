/* Menyematkan dokumen unggahan kandidat ke tab kosong pada Excel IPPS dan Tokuty.
 * Gambar dipakai langsung; PDF diubah dulu menjadi gambar (maks. 3 halaman). */
(function (global) {
'use strict';
var PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/';
var MAKS_HALAMAN = 3, MAKS_PIKSEL = 1600, EMU_KOL = 638175, EMU_BARIS = 161925;
var NAMA = { zairyu_depan: 'kartu zairyu depan', zairyu_belakang: 'kartu zairyu belakang', paspor: 'paspor',
  sertifikat_bahasa: 'sertifikat bahasa', sertifikat_ssw: 'sertifikat SSW', pas_foto: 'pas foto' };
/* petak: [kolom, baris, lebar (kolom), tinggi (baris)], dihitung dari 0 — mengikuti sel gabung template */
var PETA = {
  Tokuty: [
    { tab: '在留カード', petak: [1, 1, 6, 13], isi: ['zairyu_depan'] },
    { tab: '在留カード', petak: [8, 1, 6, 13], isi: ['paspor'] },
    { tab: '在留カード', petak: [1, 16, 6, 13], isi: ['zairyu_belakang'] },
    { tab: '保有資格', petak: [1, 1, 5, 25], isi: ['sertifikat_bahasa'] },
    /* di kanan: petak lain di tab ini sudah berlabel JLPT, 専門級, dan 評価調書 */
    { tab: '保有資格', petak: [13, 1, 6, 25], isi: ['sertifikat_ssw'] }
  ],
  /* tab IPPS kosong: gambar disusun ke bawah selebar halaman */
  IPPS: [
    { tab: 'SSW合格証明書', isi: ['sertifikat_ssw'] },
    { tab: 'JFT&JLPT', isi: ['sertifikat_bahasa'] },
    { tab: '在留カード正裏&パスポート', isi: ['zairyu_depan', 'zairyu_belakang', 'paspor'] },
    { tab: '証明写真', isi: ['pas_foto'], kecil: true }
  ]
};

function keJpeg(sumber, lebar, tinggi) {
  var s = Math.min(1, MAKS_PIKSEL / Math.max(lebar, tinggi));
  var c = document.createElement('canvas');
  c.width = Math.round(lebar * s); c.height = Math.round(tinggi * s);
  var x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  x.drawImage(sumber, 0, 0, c.width, c.height);
  return new Promise(function (ok, gagal) {
    c.toBlob(function (b) {
      if (!b) return gagal(new Error('gambar tidak bisa dibuat'));
      b.arrayBuffer().then(function (ab) { ok({ data: new Uint8Array(ab), w: c.width, h: c.height }); });
    }, 'image/jpeg', 0.85);
  });
}
function halamanPdf(buf) {
  return import(PDFJS + 'build/pdf.min.mjs').then(function (lib) {
    lib.GlobalWorkerOptions.workerSrc = PDFJS + 'build/pdf.worker.min.mjs';
    return lib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false,
      cMapUrl: PDFJS + 'cmaps/', cMapPacked: true, standardFontDataUrl: PDFJS + 'standard_fonts/' }).promise;
  }).then(function (pdf) {
    var hasil = [], n = Math.min(pdf.numPages, MAKS_HALAMAN), rantai = Promise.resolve();
    function satu(i) {
      return pdf.getPage(i).then(function (hal) {
        var dasar = hal.getViewport({ scale: 1 });
        var vp = hal.getViewport({ scale: MAKS_PIKSEL / Math.max(dasar.width, dasar.height) });
        var c = document.createElement('canvas'); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
        return hal.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise
          .then(function () { return keJpeg(c, c.width, c.height); })
          .then(function (g) { hasil.push(g); });
      });
    }
    for (var i = 1; i <= n; i++) (function (k) { rantai = rantai.then(function () { return satu(k); }); })(i);
    return rantai.then(function () { hasil.terpotong = pdf.numPages > n; return hasil; });
  });
}
/* jenis berkas dibaca dari isinya, bukan dari ekstensi (ada unggahan berekstensi .bin) */
function keGambar(blob) {
  return blob.arrayBuffer().then(function (buf) {
    var awal = String.fromCharCode.apply(null, new Uint8Array(buf.slice(0, 5)));
    if (awal === '%PDF-') return halamanPdf(buf);
    return createImageBitmap(new Blob([buf])).then(function (bmp) {
      return keJpeg(bmp, bmp.width, bmp.height).then(function (g) { return [g]; });
    });
  });
}
/* ambil(path) -> Promise<Blob>. Hasil: { gambar: {jenis: [..]}, catatan: [..] } */
function muat(fmt, dok, ambil) {
  var gambar = {}, catatan = [], rantai = Promise.resolve();
  (PETA[fmt] || []).forEach(function (t) {
    t.isi.forEach(function (k) {
      var path = dok && dok[k];
      if (!path) { catatan.push(NAMA[k] + ' belum diunggah'); return; }
      rantai = rantai.then(function () {
        return ambil(path).then(keGambar).then(function (g) {
          gambar[k] = g;
          if (g.terpotong) catatan.push(NAMA[k] + ': hanya ' + MAKS_HALAMAN + ' halaman pertama');
        }).catch(function () { catatan.push(NAMA[k] + ' gagal dibaca, tempel manual'); });
      });
    });
  });
  return rantai.then(function () { return { gambar: gambar, catatan: catatan }; });
}

function polos(s) { return s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"'); }
function gabung(dasar, target) {
  if (target.charAt(0) === '/') return target.slice(1);
  var h = [];
  (dasar + '/' + target).split('/').forEach(function (s) { if (s === '..') h.pop(); else if (s && s !== '.') h.push(s); });
  return h.join('/');
}
function tautan(xml) {
  return (xml.match(/<Relationship\b[^>]*>/g) || []).map(function (t) {
    return { id: (/\bId="([^"]+)"/.exec(t) || [])[1], target: (/\bTarget="([^"]+)"/.exec(t) || [])[1], tipe: (/\bType="([^"]+)"/.exec(t) || [])[1] };
  });
}
function relsDari(p) { var i = p.lastIndexOf('/'); return p.slice(0, i) + '/_rels/' + p.slice(i + 1) + '.rels'; }
async function drawingTab(zip, nama) {
  var wb = await zip.file('xl/workbook.xml').async('string');
  var tag = (wb.match(/<sheet\b[^>]*>/g) || []).filter(function (t) { return polos((/\bname="([^"]*)"/.exec(t) || [])[1] || '') === nama; })[0];
  if (!tag) return null;
  var rid = /\br:id="([^"]+)"/.exec(tag)[1];
  var rel = tautan(await zip.file('xl/_rels/workbook.xml.rels').async('string')).filter(function (r) { return r.id === rid; })[0];
  var sheet = gabung('xl', rel.target), rf = zip.file(relsDari(sheet));
  if (!rf) return null;
  var d = tautan(await rf.async('string')).filter(function (r) { return /\/drawing$/.test(r.tipe); })[0];
  return d ? gabung(sheet.slice(0, sheet.lastIndexOf('/')), d.target) : null;
}
function gambarXml(id, rid, x, y, cx, cy) {
  return '<xdr:absoluteAnchor><xdr:pos x="' + x + '" y="' + y + '"/><xdr:ext cx="' + cx + '" cy="' + cy + '"/>'
    + '<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="' + id + '" name="Dokumen ' + id + '"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>'
    + '<xdr:blipFill><a:blip xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:embed="' + rid + '"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>'
    + '<xdr:spPr><a:xfrm><a:off x="' + x + '" y="' + y + '"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:absoluteAnchor>';
}
/* letakkan gambar di dalam kotak tanpa mengubah perbandingan sisi */
function pas(g, x, y, lebar, tinggi) {
  var s = Math.min(lebar / g.w, tinggi / g.h), cx = Math.round(g.w * s), cy = Math.round(g.h * s);
  return { g: g, x: Math.round(x + (lebar - cx) / 2), y: Math.round(y + (tinggi - cy) / 2), cx: cx, cy: cy };
}
function susun(t, gambar) {
  var daftar = [];
  t.isi.forEach(function (k) { daftar = daftar.concat(gambar[k] || []); });
  if (t.petak) {
    var p = t.petak, x = p[0] * EMU_KOL, y = p[1] * EMU_BARIS, w = p[2] * EMU_KOL, h = p[3] * EMU_BARIS;
    var n = daftar.length, tegak = h > w; /* petak tinggi: halaman ditumpuk; petak lebar: berjajar */
    return daftar.map(function (g, i) { return tegak ? pas(g, x, y + i * h / n, w, h / n) : pas(g, x + i * w / n, y, w / n, h); });
  }
  var atas = 100000;
  return daftar.map(function (g) {
    var w = t.kecil ? 1600000 : 6000000, s = Math.min(w / g.w, (t.kecil ? 2200000 : 8000000) / g.h);
    var o = { g: g, x: 100000, y: atas, cx: Math.round(g.w * s), cy: Math.round(g.h * s) };
    atas += o.cy + 200000;
    return o;
  });
}
async function sisipkan(blob, fmt, gambar) {
  var JSZipCtor = global.JSZip, zip = await JSZipCtor.loadAsync(blob), nomor = 0;
  var per = {};
  for (var t of PETA[fmt] || []) {
    var letak = susun(t, gambar);
    if (letak.length) per[t.tab] = (per[t.tab] || []).concat(letak);
  }
  for (var tab of Object.keys(per)) {
    var jalur = await drawingTab(zip, tab);
    if (!jalur) throw new Error('tab ' + tab + ' tidak ditemukan di template');
    var xml = await zip.file(jalur).async('string');
    var rp = relsDari(jalur), rf = zip.file(rp);
    var rels = rf ? await rf.async('string') : '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>';
    rels = rels.replace(/<Relationships([^>]*)\/>/, '<Relationships$1></Relationships>');
    var isi = '';
    per[tab].forEach(function (o) {
      nomor++;
      var media = 'dokumen' + nomor + '.jpg', rid = 'rIdDok' + nomor;
      zip.file('xl/media/' + media, o.g.data);
      rels = rels.replace('</Relationships>', '<Relationship Id="' + rid + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/' + media + '"/></Relationships>');
      isi += gambarXml(1000 + nomor, rid, o.x, o.y, o.cx, o.cy);
    });
    if (xml.indexOf('xmlns:a=') < 0) xml = xml.replace('<xdr:wsDr', '<xdr:wsDr xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"');
    xml = /<\/xdr:wsDr>/.test(xml) ? xml.replace('</xdr:wsDr>', isi + '</xdr:wsDr>') : xml.replace(/<xdr:wsDr([^>]*)\/>/, '<xdr:wsDr$1>' + isi + '</xdr:wsDr>');
    zip.file(jalur, xml);
    zip.file(rp, rels);
  }
  var ct = await zip.file('[Content_Types].xml').async('string');
  if (nomor && !/Extension="jpg"/.test(ct)) zip.file('[Content_Types].xml', ct.replace('</Types>', '<Default Extension="jpg" ContentType="image/jpeg"/></Types>'));
  var baru = await zip.generateAsync({ type: 'blob', mimeType: blob.type });
  baru.peringatan = blob.peringatan;
  return baru;
}
global.CVDokumen = { muat: muat, sisipkan: sisipkan, ada: function (fmt) { return !!PETA[fmt]; } };
})(window);
