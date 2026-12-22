/* ============================================================================
* CV Generator MTGI — modul render format resmi (Increment 1, 12 Des 2026)
* Mengisi TEMPLATE KANONIS format resmi (templates.js, base64) dari payload form web
* memakai peta sel produksi agent MTGI:
* - JPC: jpc-format-fill/build.py (bedah XML; HIST_GROUPS/QUAL_GROUPS)
* - Jinzainesia: rirekisho/render_cv_jinzainesia.py + cv_baku.py (frasa baku)
* - IPPS: diff templat v2 kosong vs berkas produksi terisi (12 Des 2026)
* - MHLW: templat resmi MHLW (A4) — geometri sel dibaca dari sheet XML
* Metode: bedah XML di dalam zip (JSZip) — gaya templat, gambar & tab lain
* tidak berubah. Nilai ditulis sebagai inlineStr agar aman.
* ========================================================================== */
(function (global) {
'use strict';

/* ---------------- util dasar ---------------- */
function b64ToBytes(b64) {
var bin = atob(b64), arr = new Uint8Array(bin.length);
for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
return arr;
}
function escXml(s) {
return String(s == null? '': s)
.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
.replace(/"/g, '&quot;');
}
function bersih(x) {
var s = String(x == null? '': x).trim();
return (s === '—' || s === '-' || s === '–')? '': s;
}
function parseYM(s) {
if (!s) return null;
var m = String(s).trim().match(/^(\d{4})(?:[-/](\d{1,2}))?/);
if (!m) return null;
return { y: parseInt(m[1], 10), m: m[2]? parseInt(m[2], 10): null};
}
function fmtYM(s) {
var p = parseYM(s);
if (!p) return '';
return p.m? p.y + '年' + p.m + '月': p.y + '年';
}
function umurDari(dobStr, ref) {
if (!dobStr) return '';
var p = String(dobStr).split('-');
if (p.length < 3) return '';
var y = +p[0], m = +p[1], d = +p[2];
var age = ref.getFullYear() - y - ((ref.getMonth() + 1 < m || (ref.getMonth() + 1 === m && ref.getDate() < d))? 1: 0);
return age;
}
function genderJP(g) { return g === 'Laki-laki'? '男': (g === 'Perempuan'? '女': '');}
var AGAMA_JP = { 'Islam': 'イスラム教', 'Kristen': 'キリスト教', 'Katolik': 'カトリック', 'Protestan': 'プロテスタント', 'Hindu': 'ヒンドゥー教', 'Buddha': '仏教', 'Konghucu': '儒教'};
function agamaJP(a) { return AGAMA_JP[a] || bersih(a);}
function cleanPhone(raw) { return String(raw || '').replace(/[^0-9+]/g, '');}

/* ---------------- baris riwayat (pola edu_lines/job_lines JPC) -------- */
function eduLines(entries) {
var lines = [];
(entries || []).forEach(function (e) {
var name = bersih(e.sekolah);
if (!name) return;
var jur = bersih(e.jurusan);
if (jur) name += '（' + jur + '）';
var mi = parseYM(e.mulai), si = parseYM(e.selesai);
if (mi && si) { lines.push({ ym: mi, text: name + '　入学'}); lines.push({ ym: si, text: name + '　卒業'});}
else if (si) lines.push({ ym: si, text: name + '　卒業'});
else if (mi) lines.push({ ym: mi, text: name + '　入学'});
else lines.push({ ym: null, text: name + '　卒業'});
});
return lines;
}
function jobLines(entries) {
var lines = [];
(entries || []).forEach(function (j) {
var comp = bersih(j.perusahaan);
if (!comp) return;
var pos = bersih(j.posisi);
var suf = pos? '（' + pos + '）': '';
var mi = parseYM(j.mulai), si = parseYM(j.selesai);
if (mi && si) { lines.push({ ym: mi, text: comp + '　入社' + suf}); lines.push({ ym: si, text: '同社　退社'});}
else if (mi) { lines.push({ ym: mi, text: comp + '　入社' + suf}); lines.push({ ym: null, text: '現在に至る'});}
else lines.push({ ym: null, text: comp + '　入社' + suf});
});
return lines;
}
/* Gabungan kronologis 学歴・職歴 (pola susun_riwayat renderer universal) */
function riwayatGabung(p) {
var blok = [];
(p.pendidikan || []).forEach(function (e) {
var ls = eduLines([e]);
if (ls.length) blok.push({ key: ls[0].ym? ls[0].ym.y * 100 + (ls[0].ym.m || 0): 0, lines: ls});
});
(p.pekerjaan || []).forEach(function (j) {
var ls = jobLines([j]);
if (ls.length) blok.push({ key: ls[0].ym? ls[0].ym.y * 100 + (ls[0].ym.m || 0): 999999, lines: ls});
});
blok.sort(function (a, b) { return a.key - b.key;});
var out = [];
blok.forEach(function (b) { b.lines.forEach(function (l) { out.push(l);});});
return out;
}

/* ---------------- kualifikasi (pola _teks_kualifikasi JPC) ------------ */
var BIDANG_SSW_JP = [
['kaigo', '介護'], ['perhotelan', '宿泊業'], ['akomodasi', '宿泊業'],
['pertanian', '農業'], ['restoran', '外食業'], ['pelayanan makanan', '外食業'],
['manufaktur makanan', '飲食料品製造業'], ['pengolahan makanan', '飲食料品製造業'],
['building cleaning', 'ビルクリーニング'], ['perawatan mobil', '自動車整備業'],
['konstruksi', '建設業'], ['perikanan', '漁業'], ['transportasi', '自動車運送業'],
['peternakan', '畜産業']
];
function bidangSSWJP(bidang) {
var b = String(bidang || '').toLowerCase();
for (var i = 0; i < BIDANG_SSW_JP.length; i++) if (b.indexOf(BIDANG_SSW_JP[i][0]) >= 0) return BIDANG_SSW_JP[i][1];
return bersih(bidang);
}
/* hasil: [{y, m, text}] urut kronologis; y/m boleh null bila tak diisi */
function buildQuals(p, gaya) {
var rows = [];
function push(tahun, bulan, text) {
if (!text) return;
rows.push({ y: tahun? parseInt(tahun, 10): null, m: bulan? parseInt(bulan, 10): null, text: text});
}
var b = p.bahasa || {};
if (b.jenis === 'JLPT' && b.level) push(b.tahun_lulus, b.bulan_lulus, 'JLPT　' + b.level + '　合格');
else if (b.jenis === 'JFT-Basic') {
var lv = b.level || 'A2';
push(b.tahun_lulus, b.bulan_lulus, gaya === 'ipps'
? 'JFT-Basic（国際交流基金日本語基礎テスト）' + lv + '　合格'
: 'JFT-Basic　' + lv + '　合格');
} else if (b.jenis === 'JPT' && b.skor) push(b.tahun_lulus, b.bulan_lulus, 'JPT　' + b.skor + '点　取得');
var s = p.ssw || {};
if (s.bidang) push(s.tahun_lulus, s.bulan_lulus, '特定技能評価試験（' + bidangSSWJP(s.bidang) + '）　合格');
var sm = p.senmonkyuu || {};
if (sm.ada) push(sm.tahun_lulus, sm.bulan_lulus, sm.bidang? '専門級試験（' + bersih(sm.bidang) + '）　合格': '専門級試験　合格');
(p.sertifikat_lain || []).forEach(function (c) {
if (bersih(c.nama)) push(c.tahun_lulus, c.bulan_lulus, bersih(c.nama));
});
rows.sort(function (a, c) { return ((a.y || 9999) * 100 + (a.m || 0)) - ((c.y || 9999) * 100 + (c.m || 0));});
return rows;
}
function statusJP(s) {
var t = bersih(s);
if (/^(ginou ?)?(jisshu|jishu)(sei)?$|^magang$/i.test(t)) return '技能実習';
return t;
}
function susunKibou(p) {
/* 本人希望欄 — kalimat sopan (丁寧語・謙譲語); teks bebas kandidat tidak diubah */
var kibou = '';
if (bersih(p.pekerjaan_dicari)) kibou += '希望職種は' + bidangSSWJP(p.pekerjaan_dicari) + 'でございます。';
kibou += '国籍はインドネシアで、';
if (p.cabang === 'indonesia') kibou += '現在はインドネシアに在住しており、現地より応募いたします。';
else {
kibou += '現在は日本に在住しております。';
var izin = [];
if (bersih(p.status_izin_tinggal)) izin.push('在留資格は「' + statusJP(p.status_izin_tinggal) + '」');
var t = String(p.izin_tinggal_berlaku_sampai || '').split('-');
if (t.length === 3) izin.push('在留期限は' + t[0] + '年' + (+t[1]) + '月' + (+t[2]) + '日');
if (izin.length) kibou += izin.join('、') + 'でございます。';
}
if (bersih(p.alasan_pindah)) kibou += '転職理由：' + bersih(p.alasan_pindah).replace(/[。.]+$/, '') + '。';
return kibou;
}
function susunMotivasi(p) {
var parts = [];
if (bersih(p.motivasi)) parts.push(bersih(p.motivasi));
return parts.join('\n');
}
function alamatGenjo(p) {
if (p.cabang === 'jepang' && p.alamat_jp && bersih(p.alamat_jp.alamat)) {
var kp = bersih(p.alamat_jp.kode_pos);
return (kp? '〒' + kp + '　': '') + bersih(p.alamat_jp.alamat);
}
return bersih(p.alamat);
}

/* ---------------- isian Indonesia → istilah Jepang formal ----------
 * Hanya kata yang pasti artinya; teks lain dibiarkan dan dilaporkan oleh belumJepang(). */
function kamus(teks) {
var o = {};
teks.split(';').forEach(function (x) { var kv = x.split('='); kv[0].split('|').forEach(function (k) { o[k] = kv[1]; }); });
return o;
}
var KM_POSISI = kamus('operator produksi=製造オペレーター;staf produksi|staf bagian produksi|karyawan produksi=製造スタッフ;magang|pemagang|ginou jisshusei|jisshusei=技能実習生;kasir=レジ担当;pelayan|waiter|waitress=ホールスタッフ;koki|juru masak|cook=調理担当;perawat=看護師;caregiver|perawat lansia=介護職員;admin|staf administrasi=事務職;sopir|driver=運転手;satpam|security=警備員;petani=農業作業員;buruh pabrik=工場作業員;karyawan=社員;welder|tukang las=溶接工;mekanik=整備士;cleaning service=清掃スタッフ;housekeeping|room attendant=客室清掃係;resepsionis|front office=フロント係;quality control|qc=品質管理担当;packing|operator packing=梱包担当;guru=教員;sales|pramuniaga=販売員');
var KM_JURUSAN = kamus('umum=普通科;ipa=自然科学コース;ips=社会科学コース;bahasa=言語コース;perhotelan|akomodasi perhotelan=宿泊業務科;tata boga=調理科;tata busana=服飾科;keperawatan|asisten keperawatan=看護科;farmasi=薬学科;akuntansi=会計科;administrasi perkantoran=事務科;pemasaran=販売科;multimedia=マルチメディア科;teknik komputer dan jaringan=コンピュータネットワーク科;teknik informatika=情報工学科;teknik kendaraan ringan|teknik otomotif|otomotif=自動車整備科;teknik sepeda motor=二輪車整備科;teknik mesin=機械科;teknik pemesinan=機械加工科;teknik listrik|teknik instalasi tenaga listrik=電気科;pertanian|agribisnis=農業科;sastra jepang=日本文学科;pendidikan bahasa jepang=日本語教育学科');
var KM_HUBUNGAN = kamus('ayah=父;ibu=母;suami=夫;istri=妻;anak=子;kakak=兄・姉;adik=弟・妹;kakek=祖父;nenek=祖母;saudara=親族;lainnya=その他');
var KM_KERJA_KELUARGA = kamus('petani=農業;nelayan=漁業;karyawan|karyawan swasta|swasta=会社員;ibu rumah tangga|irt=主婦;wiraswasta|wirausaha=自営業;pedagang=商業;guru=教員;pns=公務員;buruh=作業員;pelajar|siswa=学生;mahasiswa=大学生;tidak bekerja|pensiun=無職;sopir=運転手');
var KM_BAHASA = kamus('inggris=英語;mandarin=中国語;korea=韓国語;arab=アラビア語;melayu=マレー語;jawa=ジャワ語;sunda=スンダ語;madura=マドゥラ語;bali=バリ語;batak=バタク語');
function cari(km, v) {
var k = bersih(v).toLowerCase().replace(/\s+/g, ' ');
return Object.prototype.hasOwnProperty.call(km, k) ? km[k] : v;
}
function jepangBahasa(v) {
if (!bersih(v)) return v;
return bersih(v).split(/\s*(?:,|\/|&|\bdan\b)\s*/i).filter(Boolean).map(function (x) {
var dasar = /\s*(dasar|pasif)$/i.test(x), inti = x.replace(/^bahasa\s+/i, '').replace(/\s*(dasar|pasif)$/i, ''), jp = cari(KM_BAHASA, inti);
return jp === inti ? x : jp + (dasar ? '（基礎）' : '');
}).join('、');
}
function jepangSertifikat(v) {
var m = /^sim\s*([abc])\b/i.exec(bersih(v));
if (!m) return v;
return { a: '普通自動車', b: '大型自動車', c: '普通二輪' }[m[1].toLowerCase()] + '運転免許（インドネシア）取得';
}
/* salinan payload dengan istilah Jepang; payload asli tidak diubah */
function jepang(p) {
var q = JSON.parse(JSON.stringify(p || {}));
(q.pendidikan || []).forEach(function (e) { if (e.jurusan) e.jurusan = cari(KM_JURUSAN, e.jurusan); });
(q.pekerjaan || []).forEach(function (j) { if (j.posisi) j.posisi = cari(KM_POSISI, j.posisi); });
(q.keluarga || []).forEach(function (k) {
if (k.hubungan) k.hubungan = cari(KM_HUBUNGAN, k.hubungan);
if (k.pekerjaan) k.pekerjaan = cari(KM_KERJA_KELUARGA, k.pekerjaan);
});
(q.sertifikat_lain || []).forEach(function (c) { if (c.nama) c.nama = jepangSertifikat(c.nama); });
if (q.bahasa_lain) q.bahasa_lain = jepangBahasa(q.bahasa_lain);
var k = q.pekerjaan_kini;
if (k) {
if (k.jenis) k.jenis = /^magang$/i.test(bersih(k.jenis)) ? '技能実習' : cari(KM_POSISI, k.jenis);
if (/^ada$/i.test(bersih(k.bonus))) k.bonus = 'あり';
}
return q;
}
/* daftar isian yang masih berbahasa Indonesia/Inggris (nama orang, sekolah, perusahaan, alamat dikecualikan) */
function belumJepang(p) {
var q = jepang(p), ada = [];
function cek(label, v) {
var t = bersih(v).replace(/\b(JLPT|JFT|JPT|Basic)\b/g, '');
if (/[A-Za-z]{3,}/.test(t) && ada.indexOf(label) < 0) ada.push(label);
}
cek('motivasi', q.motivasi);
cek('alasan pindah', q.alasan_pindah);
(q.pendidikan || []).forEach(function (e) { cek('jurusan', e.jurusan); });
(q.pekerjaan || []).forEach(function (j) { cek('posisi kerja', j.posisi); });
(q.keluarga || []).forEach(function (k) { cek('pekerjaan keluarga', k.pekerjaan); });
(q.sertifikat_lain || []).forEach(function (c) { cek('nama sertifikat', c.nama); });
cek('bahasa lain', q.bahasa_lain);
cek('jenis pekerjaan sekarang', (q.pekerjaan_kini || {}).jenis);
if (!/tidak (pernah|ada)/i.test(q.riwayat_magang || '')) cek('riwayat magang', q.riwayat_magang);
return ada.length ? ['belum bahasa Jepang formal: ' + ada.join(', ') + ' (terjemahkan sebelum dikirim)'] : [];
}

/* ---------------- bedah XML xlsx ---------------- */
function colIdx(col) {
var n = 0;
for (var i = 0; i < col.length; i++) n = n * 26 + (col.charCodeAt(i) - 64);
return n;
}
function splitRef(ref) {
var m = /^([A-Z]+)(\d+)$/.exec(ref);
return { col: m[1], row: parseInt(m[2], 10)};
}
function cellRegex(ref) {
return new RegExp('<c r="' + ref + '"(?=[\\s/>])[^>]*?(?:/>|>[\\s\\S]*?</c>)');
}
function styleOf(cellXml) {
var m = /s="(\d+)"/.exec(cellXml || '');
return m? ' s="' + m[1] + '"': '';
}
function makeCell(ref, value) {
if (value === null || value === undefined || value === '') return '<c r="' + ref + '"/>';
if (typeof value === 'number') return '<c r="' + ref + '"><v>' + value + '</v></c>';
return '<c r="' + ref + '" t="inlineStr"><is><t xml:space="preserve">' + escXml(value) + '</t></is></c>';
}
function setCellXml(xml, ref, value) {
var re = cellRegex(ref);
var found = re.exec(xml);
if (found) {
var st = styleOf(found[0]);
var repl = makeCell(ref, value);
if (st && typeof value!== 'number' && value!== '' && value!== null) repl = repl.replace('<c r="' + ref + '"', '<c r="' + ref + '"' + st);
if (st && typeof value === 'number') repl = repl.replace('<c r="' + ref + '">', '<c r="' + ref + '"' + st + '>');
return xml.replace(re, function () { return repl; });
}
/* sel belum ada: sisipkan ke baris yang benar, urut kolom */
var sr = splitRef(ref);
var rowRe = new RegExp('<row r="' + sr.row + '"(?=[\\s/>])[^>]*?(?:/>|>[\\s\\S]*?</row>)');
var rowM = rowRe.exec(xml);
var newCell = makeCell(ref, value);
if (rowM) {
var rowXml = rowM[0];
if (/>$/.test(rowXml) && rowXml.endsWith('/>')) {
rowXml = rowXml.slice(0, -2) + '>' + newCell + '</row>';
} else {
var cells = rowXml.match(/<c r="[A-Z]+\d+"(?=[\s/>])[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g) || [];
var inserted = false, out = rowXml;
for (var i = 0; i < cells.length; i++) {
var cref = /r="([A-Z]+)\d+"/.exec(cells[i])[1];
if (colIdx(cref) > colIdx(sr.col)) {
out = out.replace(cells[i], newCell + cells[i]);
inserted = true; break;
}
}
if (!inserted) out = rowXml.replace(/<\/row>$/, newCell + '</row>');
rowXml = out;
}
return xml.replace(rowRe, function () { return rowXml; });
}
/* baris belum ada: buat baris baru di dalam sheetData, urut baris */
var newRow = '<row r="' + sr.row + '">' + newCell + '</row>';
var rows = xml.match(/<row r="\d+"(?=[\s/>])[^>]*?(?:\/>|>[\s\S]*?<\/row>)/g) || [];
for (var j = 0; j < rows.length; j++) {
var rn = parseInt(/r="(\d+)"/.exec(rows[j])[1], 10);
if (rn > sr.row) return xml.replace(rows[j], function () { return newRow + rows[j]; });
}
return xml.replace(/<\/sheetData>/, function () { return newRow + '</sheetData>'; });
}
function setCells(xml, map) {
Object.keys(map).forEach(function (ref) { xml = setCellXml(xml, ref, map[ref]);});
return xml;
}
async function sheetPath(zip, wantName) {
var wbXml = await zip.file('xl/workbook.xml').async('string');
var relsXml = await zip.file('xl/_rels/workbook.xml.rels').async('string');
var relMap = {};
var rm, relRe = /<Relationship[^>]*Id="([^"]+)"[^>]*Target="([^"]+)"/g;
while ((rm = relRe.exec(relsXml))) relMap[rm[1]] = rm[2];
var sheets = [], sm, sheetRe = /<sheet[^>]*name="([^"]+)"[^>]*r:id="([^"]+)"/g;
while ((sm = sheetRe.exec(wbXml))) {
var target = relMap[sm[2]] || '';
if (target.charAt(0) === '/') target = target.slice(1);
else if (target.indexOf('xl/')!== 0) target = 'xl/' + target.replace(/^\//, '');
sheets.push({ name: sm[1], path: target});
}
for (var i = 0; i < sheets.length; i++) if (sheets[i].name === wantName) return sheets[i];
return sheets[0];
}
/* Nama panjang dibuat beberapa baris, bukan dikecilkan sampai tak terbaca.
 * Hasil: 's' (muat satu baris) atau 'wN' (bungkus baris dengan huruf N pt). lebar = lebar kolom Excel, tinggi = pt. */
function lebarEm(t) {
var n = 0;
for (var i = 0; i < t.length; i++) n += t.charCodeAt(i) > 0x2E7F ? 1 : (/[A-ZMWmw]/.test(t[i]) ? 0.68 : 0.52);
return n;
}
function jumlahBaris(t, kap) {
var baris = 0;
String(t || '').split('\n').forEach(function (par) {
var isi = 0; baris++;
(par.match(/[\u2E80-\uFFFF]|[^\s\u2E80-\uFFFF]+\s*|\s+/g) || []).forEach(function (kata) {
var w = lebarEm(kata);
if (isi && isi + lebarEm(kata.replace(/\s+$/, '')) > kap) { baris++; isi = 0; }
isi += w;
});
});
return baris;
}
function banyakBaris(t, lebar, tinggi) {
t = String(t || '');
var ukuran = [11, 10, 9, 8, 7];
for (var i = 0; i < ukuran.length; i++) {
var u = ukuran[i], n = jumlahBaris(t, (lebar * 5.25 - 6) / u * 0.94);
if (n === 1) return u === 11 ? 's' : 'w' + u;
if (n * u * 1.2 <= tinggi) return 'w' + u;
}
return 's';
}
/* Perapian sel templat mitra tanpa mengubah susunannya: fit = { sheet: { sel: 's'|'sl'|'w' } }
* s = kecilkan agar muat, sl = sama + rata kiri, w = bungkus baris, wN = bungkus dengan huruf N pt. */
async function fitCells(zip, fit) {
var file = zip.file('xl/styles.xml');
var styles = await file.async('string');
var blk = /<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/.exec(styles);
if (!blk) return;
var xfs = blk[1].match(/<xf\b[^>]*?\/>|<xf\b[^>]*?>[\s\S]*?<\/xf>/g);
var made = {};
var blkF = /<fonts[^>]*>([\s\S]*?)<\/fonts>/.exec(styles);
var fonts = blkF[1].match(/<font\b[^>]*?\/>|<font\b[^>]*?>[\s\S]*?<\/font>/g), fontBaru = {};
function fontUkuran(id, u) {
if (fontBaru[id + ':' + u] !== undefined) return fontBaru[id + ':' + u];
var f = fonts[id] || fonts[0];
f = /<sz\b[^>]*>/.test(f) ? f.replace(/<sz\b[^>]*>/, '<sz val="' + u + '"/>') : f.replace(/^<font\b[^>]*?>/, '$&<sz val="' + u + '"/>');
fonts.push(f);
return (fontBaru[id + ':' + u] = fonts.length - 1);
}
function variant(i, mode) {
var key = i + mode;
if (made[key] !== undefined) return made[key];
var xf = xfs[i] || xfs[0];
var al = (/<alignment\b([^>]*?)\/>/.exec(xf) || [0, ''])[1];
al = al.replace(/\s(shrinkToFit|wrapText)="[^"]*"/g, '');
if (/^w\d+$/.test(mode)) al = al.replace(/\s(horizontal|indent)="[^"]*"/g, '') + ' horizontal="left"';
if (mode === 'sl') al = al.replace(/\s(horizontal|indent)="[^"]*"/g, '') + ' horizontal="left"';
al += mode.charAt(0) === 'w' ? ' wrapText="1"' : ' shrinkToFit="1"';
var open = /^<xf\b[^>]*?(?=\/?>)/.exec(xf)[0].replace(/\sapplyAlignment="[^"]*"/, '');
var prot = (/<protection\b[^>]*\/>/.exec(xf) || [''])[0];
if (/^w\d+$/.test(mode)) {
var fid = +((/\sfontId="(\d+)"/.exec(open) || [0, 0])[1]), baru = fontUkuran(fid, +mode.slice(1));
open = open.replace(/\s(fontId|applyFont)="[^"]*"/g, '') + ' fontId="' + baru + '" applyFont="1"';
}
xfs.push(open + ' applyAlignment="1"><alignment' + al + '/>' + prot + '</xf>');
return (made[key] = xfs.length - 1);
}
var names = Object.keys(fit);
for (var n = 0; n < names.length; n++) {
var sh = await sheetPath(zip, names[n]);
var xml = await zip.file(sh.path).async('string');
Object.keys(fit[names[n]]).forEach(function (ref) {
xml = xml.replace(new RegExp('<c r="' + ref + '"([^>]*?)(/?)>'), function (all, a, slash) {
var m = /\ss="(\d+)"/.exec(a), id = variant(m ? +m[1] : 0, fit[names[n]][ref]);
return '<c r="' + ref + '"' + (m ? a.replace(/\ss="\d+"/, ' s="' + id + '"') : ' s="' + id + '"' + a) + slash + '>';
});
});
zip.file(sh.path, xml);
}
styles = styles.replace(blk[0], function () { return '<cellXfs count="' + xfs.length + '">' + xfs.join('') + '</cellXfs>'; });
styles = styles.replace(blkF[0], function () { return blkF[0].replace(/\scount="\d+"/, ' count="' + fonts.length + '"').replace(blkF[1], function () { return fonts.join(''); }); });
zip.file('xl/styles.xml', styles);
}
/* Teks isian templat mitra berwarna merah (penanda bagi pengisi) — dicetak hitam. */
async function blackenRed(zip) {
var paths = ['xl/styles.xml', 'xl/sharedStrings.xml'];
for (var i = 0; i < paths.length; i++) {
var f = zip.file(paths[i]);
if (f) zip.file(paths[i], (await f.async('string')).replace(/rgb="FFFF0000"/g, 'rgb="FF000000"'));
}
}
async function addMerges(zip, merge) {
var names = Object.keys(merge);
for (var n = 0; n < names.length; n++) {
var sh = await sheetPath(zip, names[n]);
var xml = await zip.file(sh.path).async('string');
var add = merge[names[n]].map(function (r) { return '<mergeCell ref="' + r + '"/>'; }).join('');
xml = xml.replace(/<mergeCells[^>]*>([\s\S]*?)<\/mergeCells>/, function (all, inner) {
return '<mergeCells count="' + ((inner.match(/<mergeCell /g) || []).length + merge[names[n]].length) + '">' + inner + add + '</mergeCells>';
});
zip.file(sh.path, xml);
}
}
/* Tinggikan baris tertentu supaya label dua baris tidak terpotong. */
async function setHeights(zip, heights) {
var names = Object.keys(heights);
for (var n = 0; n < names.length; n++) {
var sh = await sheetPath(zip, names[n]);
var xml = await zip.file(sh.path).async('string');
Object.keys(heights[names[n]]).forEach(function (row) {
xml = xml.replace(new RegExp('<row r="' + row + '"(?=[\\s/>])[^>]*?(?=/?>)'), function (tag) {
return tag.replace(/\s(ht|customHeight)="[^"]*"/g, '') + ' ht="' + heights[names[n]][row] + '" customHeight="1"';
});
});
zip.file(sh.path, xml);
}
}
function fitList(out, refs, mode) { refs.forEach(function (r) { out[r] = mode || 's'; }); return out; }

async function fillTemplate(key, editsBySheet, photoSpec, extra) {
var JSZipCtor = (typeof JSZip!== 'undefined')? JSZip: global.JSZip;
var zip = await JSZipCtor.loadAsync(b64ToBytes(global.CV_TEMPLATES[key]));
var names = Object.keys(editsBySheet);
for (var i = 0; i < names.length; i++) {
var sh = await sheetPath(zip, names[i]);
var xml = await zip.file(sh.path).async('string');
xml = setCells(xml, editsBySheet[names[i]]);
zip.file(sh.path, xml);
}
if (extra && extra.fit) await fitCells(zip, extra.fit);
if (extra && extra.unmerge) for (var un in extra.unmerge) {
var up = (await sheetPath(zip, un)).path, ux = await zip.file(up).async('string');
extra.unmerge[un].forEach(function (ref) { ux = ux.replace('<mergeCell ref="' + ref + '"/>', ''); });
zip.file(up, ux);
}
if (extra && extra.heights) await setHeights(zip, extra.heights);
if (extra && extra.black) await blackenRed(zip);
if (extra && extra.merge) await addMerges(zip, extra.merge);
if (photoSpec && photoSpec.photo && photoSpec.photo.data) {
try { await embedPhoto(zip, photoSpec.sheet, photoSpec.kind, photoSpec.photo); } catch (e) { /* foto gagal semat: berkas tetap valid tanpa foto */ }
}
return await zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}

/* ---------------- semat foto (peta produksi agent) ----------------
* JPC: jpc-format-fill/build.py PIC_ANCHOR (twoCell G3..I15, media image jpg)
* Jinzainesia: render_cv_jinzainesia.py — oneCell H3, 140x248 px
* IPPS: berkas produksi (ABUNDA) — oneCell F2 offset produksi, ext 30x40mm
* MHLW: bingkai 写真をはる位置 templat resmi (twoCell I3..J9) */
function picXml(id, name, rid, cx, cy) {
return '<xdr:nvPicPr><xdr:cNvPr id="' + id + '" name="' + name + '"/>'
+ '<xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>'
+ '<xdr:blipFill><a:blip xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:embed="' + rid + '"/>'
+ '<a:stretch><a:fillRect/></a:stretch></xdr:blipFill>'
+ '<xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm>'
+ '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr>';
}
var PHOTO_ANCHORS = {
Tokuty: function (rid, id) {
return '<xdr:oneCellAnchor><xdr:from><xdr:col>11</xdr:col><xdr:colOff>123000</xdr:colOff>'
+ '<xdr:row>4</xdr:row><xdr:rowOff>220000</xdr:rowOff></xdr:from>'
+ '<xdr:ext cx="1300000" cy="1733000"/>'
+ '<xdr:pic>' + picXml(id, '証明写真', rid, 1300000, 1733000) + '</xdr:pic><xdr:clientData/></xdr:oneCellAnchor>';
},
JPC: function (rid, id) {
return '<xdr:twoCellAnchor editAs="oneCell"><xdr:from><xdr:col>6</xdr:col>'
+ '<xdr:colOff>504825</xdr:colOff><xdr:row>2</xdr:row><xdr:rowOff>9524</xdr:rowOff></xdr:from>'
+ '<xdr:to><xdr:col>8</xdr:col><xdr:colOff>419101</xdr:colOff><xdr:row>14</xdr:row>'
+ '<xdr:rowOff>143624</xdr:rowOff></xdr:to><xdr:pic>' + picXml(id, '写真', rid, 1190626, 1620000)
+ '</xdr:pic><xdr:clientData/></xdr:twoCellAnchor>';
},
Jinzainesia: function (rid, id) {
return '<xdr:oneCellAnchor><xdr:from><xdr:col>7</xdr:col><xdr:colOff>360000</xdr:colOff>'
+ '<xdr:row>2</xdr:row><xdr:rowOff>45000</xdr:rowOff></xdr:from>'
+ '<xdr:ext cx="1650000" cy="2244000"/>'
+ '<xdr:pic>' + picXml(id, '写真', rid, 1650000, 2244000) + '</xdr:pic><xdr:clientData/></xdr:oneCellAnchor>';
},
IPPS: function (rid, id) {
return '<xdr:oneCellAnchor><xdr:from><xdr:col>5</xdr:col><xdr:colOff>228600</xdr:colOff>'
+ '<xdr:row>1</xdr:row><xdr:rowOff>114480</xdr:rowOff></xdr:from>'
+ '<xdr:ext cx="1123560" cy="1466640"/>'
+ '<xdr:pic>' + picXml(id, '証明写真', rid, 1123560, 1466640) + '</xdr:pic><xdr:clientData/></xdr:oneCellAnchor>';
},
MHLW: function (rid, id) {
return '<xdr:twoCellAnchor editAs="oneCell"><xdr:from><xdr:col>8</xdr:col>'
+ '<xdr:colOff>144000</xdr:colOff><xdr:row>2</xdr:row><xdr:rowOff>72000</xdr:rowOff></xdr:from>'
+ '<xdr:to><xdr:col>9</xdr:col><xdr:colOff>1019880</xdr:colOff><xdr:row>8</xdr:row>'
+ '<xdr:rowOff>136800</xdr:rowOff></xdr:to><xdr:pic>' + picXml(id, '写真', rid, 1195920, 1538280)
+ '</xdr:pic><xdr:clientData/></xdr:twoCellAnchor>';
}
};
function resolveRel(baseDir, target) {
if (target.charAt(0) === '/') return target.slice(1);
var parts = (baseDir + '/' + target).split('/'), out = [];
parts.forEach(function (seg) {
if (seg === '..') out.pop();
else if (seg && seg!== '.') out.push(seg);
});
return out.join('/');
}
async function embedPhoto(zip, sheetName, kind, photo) {
var sh = await sheetPath(zip, sheetName);
var sheetDir = sh.path.substring(0, sh.path.lastIndexOf('/'));
var sheetFile = sh.path.substring(sh.path.lastIndexOf('/') + 1);
var relsFile = zip.file(sheetDir + '/_rels/' + sheetFile + '.rels');
if (!relsFile) return false;
var relsXml = await relsFile.async('string');
var drawingTarget = null, dm;
var relTags = relsXml.match(/<Relationship[^>]*>/g) || [];
for (var i = 0; i < relTags.length; i++) {
if (/Type="[^"]*\/drawing"/.test(relTags[i])) {
dm = /Target="([^"]+)"/.exec(relTags[i]);
if (dm) drawingTarget = dm[1];
}
}
if (!drawingTarget) return false;
var drawingPath = resolveRel(sheetDir, drawingTarget);
var drawingFile = zip.file(drawingPath);
if (!drawingFile) return false;
var drawingXml = await drawingFile.async('string');
var mediaName = 'cvphoto.' + photo.ext, n = 1;
while (zip.file('xl/media/' + mediaName)) { n++; mediaName = 'cvphoto' + n + '.' + photo.ext; }
zip.file('xl/media/' + mediaName, photo.data);
var dDir = drawingPath.substring(0, drawingPath.lastIndexOf('/'));
var dFile = drawingPath.substring(drawingPath.lastIndexOf('/') + 1);
var dRelsPath = dDir + '/_rels/' + dFile + '.rels';
var dRelsFile = zip.file(dRelsPath), newRid;
if (dRelsFile) {
var dRels = await dRelsFile.async('string');
var maxId = 0, im, idRe = /Id="rId(\d+)"/g;
while ((im = idRe.exec(dRels))) maxId = Math.max(maxId, parseInt(im[1], 10));
newRid = 'rId' + (maxId + 1);
dRels = dRels.replace('</Relationships>', '<Relationship Id="' + newRid + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/' + mediaName + '"/></Relationships>');
zip.file(dRelsPath, dRels);
} else {
newRid = 'rId1';
zip.file(dRelsPath, '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/' + mediaName + '"/></Relationships>');
}
var ctFile = zip.file('[Content_Types].xml');
if (ctFile) {
var ct = await ctFile.async('string');
if (ct.indexOf('Extension="' + photo.ext + '"') < 0 && !(photo.ext === 'jpg' && ct.indexOf('Extension="jpeg"') >= 0)) {
ct = ct.replace('</Types>', '<Default Extension="' + photo.ext + '" ContentType="image/' + (photo.ext === 'png'? 'png': 'jpeg') + '"/></Types>');
zip.file('[Content_Types].xml', ct);
}
}
var maxC = 1, cm, cRe = /<xdr:cNvPr id="(\d+)"/g;
while ((cm = cRe.exec(drawingXml))) maxC = Math.max(maxC, parseInt(cm[1], 10));
var anchor = PHOTO_ANCHORS[kind](newRid, maxC + 5);
drawingXml = drawingXml.replace('</xdr:wsDr>', anchor + '</xdr:wsDr>');
zip.file(drawingPath, drawingXml);
return true;
}

/* ---------------- JPC ---------------- */
var JPC_HIST = []; for (var gi = 0; gi < 16; gi++) JPC_HIST.push(38 + 3 * gi);
var JPC_QUAL = [25, 28, 31, 34, 37, 40];
var JPC_LANJUT = [5, 8, 11, 14, 16, 19]; /* baris 学歴・職歴 di halaman 2 */
/* Isi yang melebihi jumlah baris digabung di baris terakhir — tidak pernah dibuang. */
function padatkan(rows, n) {
if (rows.length <= n) return rows;
var sisa = rows.slice(n - 1), akhir = {};
for (var k in sisa[0]) akhir[k] = sisa[0][k];
akhir.text = sisa.map(function (x) { return x.text; }).join('／');
akhir.gabung = sisa.length;
return rows.slice(0, n - 1).concat([akhir]);
}
async function renderJPC(p, opts) {
var now = new Date();
var map = {};
map['E3'] = '　' + now.getFullYear() + '年　' + (now.getMonth() + 1) + '月　' + now.getDate() + '日現在';
if (bersih(p.katakana)) map['C6'] = bersih(p.katakana);
map['C9'] = bersih(p.nama);
var t = String(p.tanggal_lahir || '').split('-');
if (t.length === 3) map['B14'] = t[0] + '年　' + (+t[1]) + '月　' + (+t[2]) + '日生（満　' + umurDari(p.tanggal_lahir, now) + '歳）';
map['F15'] = genderJP(p.gender);
var phone = bersih(p.telepon_jp) || cleanPhone(p.wa);
if (phone) map['I16'] = phone;
if (p.alamat_jp && bersih(p.alamat_jp.furigana)) map['C16'] = bersih(p.alamat_jp.furigana);
map['C19'] = alamatGenjo(p);
if (bersih(p.email)) map['H21'] = bersih(p.email);
if (p.cabang === 'jepang' && bersih(p.alamat)) {
map['C30'] = bersih(p.alamat);
if (cleanPhone(p.wa)) map['I25'] = cleanPhone(p.wa);
if (bersih(p.email)) map['H30'] = bersih(p.email);
}
JPC_HIST.forEach(function (g) { map['B' + g] = ''; map['C' + g] = ''; map['D' + g] = '';});
var elines = eduLines(p.pendidikan), jlines = (p.pekerjaan && p.pekerjaan.length)? jobLines(p.pekerjaan): [{ ym: null, text: '職歴なし'}];
var seq = elines.map(function (l) { return { ym: l.ym, text: l.text};});
seq.push({ ym: null, text: '職歴'});
jlines.forEach(function (l) { seq.push(l);});
var peringatan = [];
JPC_LANJUT.forEach(function (g) { map['L' + g] = ''; map['M' + g] = ''; map['N' + g] = '';});
var isiRiwayat = padatkan(seq, JPC_HIST.length + JPC_LANJUT.length);
isiRiwayat.forEach(function (l, i) {
var hal1 = i < JPC_HIST.length, g = hal1 ? JPC_HIST[i] : JPC_LANJUT[i - JPC_HIST.length];
if (l.ym) { map[(hal1 ? 'B' : 'L') + g] = l.ym.y; if (l.ym.m) map[(hal1 ? 'C' : 'M') + g] = l.ym.m;}
map[(hal1 ? 'D' : 'N') + g] = l.text;
});
if (seq.length > isiRiwayat.length) peringatan.push('riwayat terlalu panjang, sebagian digabung di satu baris');
JPC_QUAL.forEach(function (g) { map['L' + g] = ''; map['M' + g] = ''; map['N' + g] = '';});
var kual = buildQuals(p, 'jpc');
if (kual.length > 6) peringatan.push('sertifikat lebih dari 6, sisanya digabung di baris terakhir');
padatkan(kual, 6).forEach(function (q, i) {
var g = JPC_QUAL[i];
if (q.y) map['L' + g] = q.y;
if (q.m) map['M' + g] = q.m;
map['N' + g] = q.text;
});
var mot = susunMotivasi(p);
if (mot) map['L47'] = mot;
map['L71'] = susunKibou(p);
var sheets = {}; sheets['履歴書'] = map;
var fit = fitList({}, ['E3', 'C9', 'C16', 'I16', 'I25']);
fitList(fit, ['H21', 'H30', 'C19', 'C30', 'L47', 'L71'], 'w');
JPC_HIST.forEach(function (g) { fit['D' + g] = 'sl'; });
JPC_QUAL.forEach(function (g) { fit['N' + g] = 's'; });
JPC_LANJUT.forEach(function (g) { fit['N' + g] = 'sl'; });
JPC_HIST.concat(JPC_LANJUT).forEach(function (g, i) { var k = (i < JPC_HIST.length ? 'D' : 'N') + g; if (String(map[k] || '').indexOf('\n') >= 0) fit[k] = 'w'; });
JPC_QUAL.forEach(function (g) { if (String(map['N' + g] || '').indexOf('\n') >= 0) fit['N' + g] = 'w'; });
/* kotak riwayat = 3 baris templat (±30 pt), lebar ±81 */
JPC_HIST.forEach(function (g) { var m = banyakBaris(map['D' + g], 81, 29.8); if (m !== 's') fit['D' + g] = m; });
JPC_LANJUT.forEach(function (g) { var m = banyakBaris(map['N' + g], 80, 29.8); if (m !== 's') fit['N' + g] = m; });
JPC_QUAL.forEach(function (g) { var m = banyakBaris(map['N' + g], 80, 29.8); if (m !== 's') fit['N' + g] = m; });
['H21', 'H30'].forEach(function (k) { if (map[k] && map[k].length > 24) { map[k] = map[k].replace('@', '\n@'); fit[k] = 'w'; } });
var blob = await fillTemplate('JPC', sheets, (opts && opts.photo)? { sheet: '履歴書', kind: 'JPC', photo: opts.photo}: null, { fit: { '履歴書': fit }, unmerge: { '履歴書': ['L71:R73', 'L74:R76'] }, merge: { '履歴書': ['L71:R76'] } });
blob.peringatan = peringatan;
return blob;
}

/* ---------------- Tokuty (特定技能履歴書) ---------------- */
async function renderTokuty(p, opts) {
var now = new Date();
var map = {};
var kini = p.pekerjaan_kini || {}, b = p.bahasa || {}, ssw = p.ssw || {};
function tgl(s) {
var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(bersih(s));
return m ? m[1] + '年' + (+m[2]) + '月' + (+m[3]) + '日' : bersih(s);
}
function yen(s) { var t = bersih(s); return /^[\d.,]+$/.test(t) ? t + '円' : t; }
function pilih(kamus, v) { var t = bersih(v); return kamus[t] || t; }
function sisip(ref, v) { if (v !== '' && v !== null && v !== undefined) map[ref] = v; }
var MATA = { 'Normal': '正常', 'Minus': '近視', 'Plus': '遠視', 'Silinder': '乱視' };
var jpg = p.cabang === 'jepang' && p.alamat_jp && bersih(p.alamat_jp.alamat);
var alamat = jpg ? (bersih(p.alamat_jp.kode_pos) ? '〒' + bersih(p.alamat_jp.kode_pos) + ' ' : '') + bersih(p.alamat_jp.alamat) : bersih(p.alamat);
var anak = p.anak_jumlah === 0 || p.anak_jumlah ? p.anak_jumlah : '';

sisip('K4', now.getFullYear() + '年' + (now.getMonth() + 1) + '月' + now.getDate() + '日現在');
sisip('D5', bersih(p.katakana));
sisip('D6', bersih(p.nama).toUpperCase());
sisip('D8', p.gender === 'Laki-laki' ? '男性' : (p.gender === 'Perempuan' ? '女性' : ''));
sisip('H8', bersih(p.tanggal_lahir).replace(/-/g, '/'));
sisip('K8', umurDari(p.tanggal_lahir, now));
var negara = bersih(p.kewarganegaraan) || 'Indonesia';
sisip('D10', [negara === 'Indonesia' ? 'インドネシア' : negara, bersih(p.tempat_lahir)].filter(Boolean).join('　'));
sisip('D13', alamat);
sisip('K13', bersih(p.telepon_jp));
sisip('D16', pilih({ 'Menikah': '既婚', 'Belum menikah': '独身', 'Cerai': '離婚' }, p.status_pernikahan));
sisip('I16', anak);
if (anak > 0) sisip('L16', /indonesia/i.test(p.anak_posisi || '') ? '母国にいる' : bersih(p.anak_posisi));
if (bersih(p.tinggi_cm) || bersih(p.berat_kg)) map['B19'] = (bersih(p.tinggi_cm) || '-') + 'cm / ' + (bersih(p.berat_kg) || '-') + 'kg';
sisip('D19', pilih(MATA, p.penglihatan_kanan));
sisip('E19', pilih(MATA, p.penglihatan_kiri));
if (bersih(p.golongan_darah)) map['F19'] = bersih(p.golongan_darah) + '型';
sisip('H19', p.agama === 'Lainnya' ? 'その他' : agamaJP(p.agama));
sisip('J19', pilih({ 'Kanan': '右利き', 'Kiri': '左利き' }, p.tangan_dominan));
sisip('K19', pilih({ 'Ya': '吸う', 'Tidak': '吸わない' }, p.merokok));
sisip('L19', pilih({ 'Ada': 'あり', 'Tidak ada': 'なし' }, p.tato));

sisip('E45', statusJP(p.status_izin_tinggal));
sisip('K45', tgl(p.izin_tinggal_berlaku_sampai));
sisip('K46', /tidak pernah/i.test(p.riwayat_magang || '') ? 'なし' : bersih(p.riwayat_magang));
var bahasaJp = ['JLPT', 'JFT-Basic', 'JPT'].indexOf(b.jenis) >= 0 ? [b.jenis, bersih(b.level)].filter(Boolean).join(' ') + (bersih(b.skor) ? '（' + bersih(b.skor) + '点）' : '') : '';
var kual = [];
if (bahasaJp) kual.push(bahasaJp);
if (!ssw.belum_punya && bersih(ssw.bidang)) kual.push('特定技能評価試験（' + bidangSSWJP(ssw.bidang) + '）合格');
if (p.senmonkyuu && p.senmonkyuu.ada && bersih(p.senmonkyuu.bidang)) kual.push('専門級（' + bersih(p.senmonkyuu.bidang) + '）');
sisip('E47', kual.join('、'));
sisip('K47', (p.sertifikat_lain || []).map(function (c) { return bersih(c.nama); }).filter(Boolean).join('、'));
sisip('E49', yen(kini.gaji_kotor));
sisip('E50', yen(kini.gaji_bersih));
sisip('K49', /^(tidak|tidak ada|-)$/i.test(bersih(kini.bonus)) ? 'なし' : bersih(kini.bonus));

var peringatan = [];
var tg1 = bersih(p.total_tg1);
var th = /(\d+)\s*(tahun|thn|年)/i.exec(tg1), bl = /(\d+)\s*(bulan|bln|ヶ月|か月|ヵ月)/i.exec(tg1);
if (/^0$|belum/i.test(tg1)) { map['E51'] = '0'; map['G51'] = '0'; map['H51'] = 'ヶ月'; }
else if (th || bl) { map['E51'] = th ? th[1] : '0'; map['G51'] = bl ? bl[1] : '0'; map['H51'] = 'ヶ月'; }
else if (tg1) peringatan.push('total masa TG1 "' + tg1 + '" tidak terbaca, isi manual');
sisip('K51', bersih(kini.jenis));
sisip('E52', bahasaJp);
sisip('K52', kini.sudah_resign ? '退職済み' + (bersih(kini.tanggal_resign) ? '（' + tgl(kini.tanggal_resign) + '）' : '') : tgl(kini.tanggal_resign));
sisip('E53', ['インドネシア語', bersih(p.bahasa_lain)].filter(Boolean).join('、'));
sisip('K53', tgl(kini.tanggal_mulai));

/* Riwayat: urut waktu; yang tidak muat digabung di baris terakhir. */
function riwayat(list, slots, nama, isi) {
var rows = (list || []).filter(function (x) { return bersih(x[nama]); }).sort(function (a, c) { return String(a.mulai).localeCompare(String(c.mulai)); });
var muat = rows.length <= slots.length ? rows.length : slots.length - 1;
rows.slice(0, muat).forEach(function (r, i) {
var n = slots[i], m = parseYM(r.mulai), s = parseYM(r.selesai);
if (m) { map['D' + n] = m.y; if (m.m) map['E' + n] = m.m; }
if (s) { map['F' + n] = s.y; if (s.m) map['G' + n] = s.m; } else map['F' + n] = bersih(r.selesai) || '現在';
map['H' + n] = bersih(r[nama]);
sisip('L' + n, bersih(r[isi]));
});
var sisa = rows.slice(muat);
if (sisa.length) {
peringatan.push((nama === 'sekolah' ? 'riwayat sekolah' : 'riwayat kerja') + ' panjang, ' + sisa.length + ' entri digabung di baris terakhir');
var n = slots[muat];
map['H' + n] = sisa.map(function (r) { return bersih(r[nama]) + '（' + (fmtYM(r.mulai) || '?') + '〜' + (fmtYM(r.selesai) || '現在') + '）'; }).join('\n');
map['L' + n] = sisa.map(function (r) { return bersih(r[isi]); }).join('\n');
}
}
riwayat(p.pendidikan, [23, 25, 27], 'sekolah', 'jurusan');
riwayat(p.pekerjaan, [32, 34, 36, 38, 40, 42], 'perusahaan', 'posisi');

var fit = fitList({}, ['D6', 'K13', 'B19', 'H19', 'K45', 'K46', 'E52', 'K52', 'K53']);
fitList(fit, ['D10', 'D13', 'E45', 'E47', 'K47', 'K49', 'K51', 'E53', 'L16'], 'w');
[23, 25, 27, 32, 34, 36, 38, 40, 42].forEach(function (n) { fit['H' + n] = 'w'; fit['L' + n] = 'w'; });
var lembar2 = {};
if (bersih(p.email)) lembar2['I17'] = 'メール: ' + bersih(p.email);
if (cleanPhone(p.wa)) lembar2['I19'] = 'WhatsApp番号: ' + cleanPhone(p.wa);
var sheets = { '履歴書': map, '在留カード': lembar2, '保有資格': bahasaJp ? { 'B2': 'JLPT/JFT ' + bahasaJp } : {} };
var blob = await fillTemplate('Tokuty', sheets, (opts && opts.photo) ? { sheet: '履歴書', kind: 'Tokuty', photo: opts.photo } : null, { fit: { '履歴書': fit } });
blob.peringatan = peringatan;
return blob;
}

/* ---------------- Jinzainesia ---------------- */
async function renderJinzainesia(p, opts) {
var now = new Date();
var map = {};
map['B3'] = ((bersih(p.katakana) + '\n' + bersih(p.nama))).trim();
map['G4'] = genderJP(p.gender);
map['B4'] = (p.cabang === 'jepang' && p.alamat_jp && bersih(p.alamat_jp.alamat))? bersih(p.alamat_jp.alamat): bersih(p.alamat);
var panggilan = bersih(p.katakana).split(/\s+/)[0] || '';
if (panggilan) map['C6'] = panggilan;
if (p.tanggal_lahir) {
map['G6'] = umurDari(p.tanggal_lahir, now) + '歳';
var t = String(p.tanggal_lahir).split('-');
if (t.length === 3) map['C8'] = t[0] + '年 ' + (+t[1]) + '月 ' + (+t[2]) + '日';
}
map['G8'] = p.status_pernikahan === 'Menikah'? '有': (p.status_pernikahan? '無': '');
if (bersih(p.tempat_lahir)) map['C10'] = bersih(p.tempat_lahir);
if (bersih(p.agama)) map['G10'] = agamaJP(p.agama);
var b = p.bahasa || {};
map['C11'] = (['JLPT', 'JFT-Basic', 'JPT'].indexOf(b.jenis) >= 0)? 'インドネシア語、日本語': 'インドネシア語';
map['G11'] = 'インドネシア';
for (var r = 15; r <= 17; r++) { map['A' + r] = ''; map['G' + r] = ''; map['I' + r] = '';}
var peringatan = [], tinggi = { 5: 22, 7: 22, 9: 22, 12: 22 }, bungkus = [];
function barisTeks(s, lebar) { return String(s || '').split('\n').reduce(function (n, l) { return n + Math.max(1, Math.ceil(l.length / lebar)); }, 0); }
function urutMulai(list) { return list.slice().sort(function (x, y) { return String(x.mulai || '').localeCompare(String(y.mulai || '')); }); }
function periode(x) { return '（' + (fmtYM(x.mulai) || '?') + '〜' + (fmtYM(x.selesai) || '現在') + '）'; }
var sekolah = urutMulai((p.pendidikan || []).filter(function (e) { return bersih(e.sekolah); }));
function namaSekolah(e) { return bersih(e.sekolah) + (bersih(e.jurusan)? '（' + bersih(e.jurusan) + '）': ''); }
var lama = sekolah.length > 3 ? sekolah.slice(0, sekolah.length - 2) : [];
if (lama.length) {
map['A15'] = lama.map(function (e) { return namaSekolah(e) + periode(e); }).join('\n');
tinggi[15] = 14 * barisTeks(map['A15'], 48) + 6; bungkus.push('A15');
peringatan.push('sekolah lebih dari 3, yang lama digabung di baris pertama');
}
sekolah.slice(lama.length).forEach(function (e, i) {
var r = 15 + i + (lama.length ? 1 : 0);
map['A' + r] = namaSekolah(e);
if (e.mulai) map['G' + r] = fmtYM(e.mulai);
if (e.selesai) map['I' + r] = fmtYM(e.selesai);
});
var ln = (p.pekerjaan || []).filter(function (j) { return j.tempat === 'Jepang';});
var idn = (p.pekerjaan || []).filter(function (j) { return j.tempat!== 'Jepang';});
/* baris templat: luar negeri 2 (20, 22), Indonesia 3 (26, 28, 30); bila lebih, yang lama digabung */
function terbaru(list, n) {
var s = urutMulai(list.filter(function (j) { return bersih(j.perusahaan); }));
if (s.length <= n) return s;
var lm = s.slice(0, s.length - n + 1);
peringatan.push('riwayat kerja lebih dari baris yang tersedia, yang lama digabung');
return [{ perusahaan: lm.map(function (j) { return bersih(j.perusahaan) + periode(j); }).join('\n'),
posisi: lm.map(function (j) { return bersih(j.posisi); }).filter(Boolean).join('／'), mulai: '', selesai: '', gabung: lm.length }].concat(s.slice(lm.length));
}
[20, 22].forEach(function (r) { ['A', 'G', 'I'].forEach(function (c) { map[c + r] = ''; }); map['E' + r] = ''; map['E' + (r + 1)] = ''; });
[26, 28, 30].forEach(function (r) { ['A', 'G', 'I'].forEach(function (c) { map[c + r] = ''; }); map['E' + r] = ''; map['E' + (r + 1)] = ''; });
terbaru(ln, 2).forEach(function (j, i) {
var r = 20 + 2 * i;
if (j.gabung) { var perlu = 17 * barisTeks(j.perusahaan, 44) + 6; tinggi[r + 1] = Math.max(16, 17 * barisTeks('分野：' + j.posisi, 20) + 6, perlu / 2); tinggi[r] = Math.max(16, perlu - tinggi[r + 1]); bungkus.push('A' + r, 'E' + (r + 1)); }
map['A' + r] = bersih(j.perusahaan);
map['E' + r] = '国：日本';
map['E' + (r + 1)] = '分野：' + bersih(j.posisi);
if (j.mulai) map['G' + r] = fmtYM(j.mulai);
if (j.selesai) map['I' + r] = fmtYM(j.selesai);
});
terbaru(idn, 3).forEach(function (j, i) {
var r = 26 + 2 * i;
if (j.gabung) { var perlu = 17 * barisTeks(j.perusahaan, 44) + 6; tinggi[r + 1] = Math.max(16, 17 * barisTeks('分野：' + j.posisi, 20) + 6, perlu / 2); tinggi[r] = Math.max(16, perlu - tinggi[r + 1]); bungkus.push('A' + r, 'E' + (r + 1)); }
map['A' + r] = bersih(j.perusahaan);
map['E' + r] = '分野：';
map['E' + (r + 1)] = '内容：' + bersih(j.posisi);
if (j.mulai) map['G' + r] = fmtYM(j.mulai);
if (j.selesai) map['I' + r] = fmtYM(j.selesai);
});
['G34', 'G35', 'D44', 'I44', 'D46'].forEach(function (c) { map[c] = '';});
if (opts && opts.photo) map['H3'] = '';
if (p.tinggi_cm) map['D37'] = bersih(p.tinggi_cm) + 'cm';
map['I37'] = ''; /* ukuran sepatu tidak ditanya di form web */
if (p.berat_kg) map['D38'] = bersih(p.berat_kg) + 'kg';
map['I38'] = p.tangan_dominan === 'Kanan'? '右': (p.tangan_dominan === 'Kiri'? '左': '');
if (bersih(p.golongan_darah)) map['D39'] = bersih(p.golongan_darah) + '型';
map['I39'] = '無'; /* penyakit bawaan tidak ditanya; form web tanpa keluhan — admin wajib cek */
var bhsText = '';
if (b.jenis === 'JLPT' && b.level) bhsText = 'JLPT ' + b.level;
else if (b.jenis === 'JFT-Basic') bhsText = 'JFT-Basic ' + (b.level || 'A2');
else if (b.jenis === 'JPT' && b.skor) bhsText = 'JPT ' + b.skor + '点';
if (bhsText) map['D41'] = bhsText;
var s = p.ssw || {};
if (s.bidang) map['I41'] = bidangSSWJP(s.bidang);
var sm = p.senmonkyuu || {};
map['D42'] = sm.ada? ('有（分野：' + bersih(sm.bidang || '専門級') + '）'): '無';
var simLain = (p.sertifikat_lain || []).filter(function (c) { return /sim|免許/i.test(c.nama || '');});
map['I42'] = simLain.length? '有（' + bersih(simLain[0].nama) + '）': '';
map['I46'] = p.merokok === 'Ya'? '有': (p.merokok === 'Tidak'? '無': '');
/* Susunan keluarga — tabel baris 34..35 (peta render_cv_jinzainesia.py):
* A=nama, E=hubungan, G=usia+歳, H=pekerjaan (+同居/別居 bila diisi) */
for (var fr = 34; fr <= 35; fr++) { map['A' + fr] = ''; map['E' + fr] = ''; map['H' + fr] = '';}
var kel = (p.keluarga || []).filter(function (k) { return bersih(k.nama) || bersih(k.hubungan); });
if (kel.length > 2) {
var sisaKel = kel.slice(1), gab = {};
['nama', 'hubungan', 'usia', 'pekerjaan'].forEach(function (f) { gab[f] = sisaKel.map(function (k) { return bersih(k[f]) || '—'; }).join('\n'); });
gab.gabung = sisaKel.length;
kel = [kel[0], gab];
peringatan.push('keluarga lebih dari 2 orang, sisanya digabung di baris kedua');
}
kel.forEach(function (k, i) {
var r = 34 + i;
map['A' + r] = bersih(k.nama);
map['E' + r] = bersih(k.hubungan);
if (bersih(k.usia)) map['G' + r] = bersih(k.usia).split('\n').map(function (u) { return u === '—' ? u : u + '歳'; }).join('\n');
if (k.gabung) { tinggi[r] = 17 * k.gabung + 6; bungkus.push('A' + r, 'E' + r, 'G' + r, 'H' + r); }
var pk = bersih(k.pekerjaan), tg = bersih(k.tinggal_bersama);
map['H' + r] = pk + (tg? ((pk? '': '') + '（' + ((tg === 'Tinggal bersama' || tg === 'Ya')? '同居': '別居') + '）'): '');
});
/* posisi yang panjang: tinggikan baris bawahnya supaya muat dua-tiga baris */
[20, 22, 26, 28, 30].forEach(function (r) {
var e = String(map['E' + (r + 1)] || '');
if (bungkus.indexOf('A' + r) < 0 && jumlahBaris(e, (16.9 * 5.25 - 6) / 9 * 0.94) > 1) tinggi[r + 1] = Math.min(48, 11 * jumlahBaris(e, (16.9 * 5.25 - 6) / 9 * 0.94) + 4);
});
var mot2 = susunMotivasi(p);
if (mot2) map['A48'] = mot2;
var sheets = {}; sheets['Sheet1'] = map;
var fit = fitList({}, ['C6', 'C10', 'G10', 'A15', 'A16', 'A17', 'A20', 'A22', 'A26', 'A28', 'A30', 'E21', 'E23', 'E27', 'E29', 'E31']);
fitList(fit, ['B4', 'A48', 'F8'], 'w');
fitList(fit, bungkus, 'w');
['A15', 'A16', 'A17'].forEach(function (c) { if (bungkus.indexOf(c) < 0) { var m = banyakBaris(map[c], 50.6, 32.2); if (m !== 's') fit[c] = m; } });
[20, 22, 26, 28, 30].forEach(function (r) {
if (bungkus.indexOf('A' + r) >= 0) return;
var bawah = tinggi[r + 1] || 15.75;
var m = banyakBaris(map['A' + r], 33.7, 15.75 + bawah); if (m !== 's') fit['A' + r] = m;
var me = banyakBaris(map['E' + (r + 1)], 16.9, bawah); if (me !== 's') fit['E' + (r + 1)] = me;
});
var tanpaKolom = (p.sertifikat_lain || []).map(function (c) { return bersih(c.nama); }).filter(function (n) { return n && n !== bersih((simLain[0] || {}).nama); });
if (tanpaKolom.length) peringatan.push(tanpaKolom.length + ' sertifikat lain tidak tercetak (format Jinzainesia tidak punya kolomnya)');
var blob = await fillTemplate('JINZAINESIA', sheets, (opts && opts.photo)? { sheet: 'Sheet1', kind: 'Jinzainesia', photo: opts.photo}: null, { fit: { 'Sheet1': fit }, black: true, heights: { 'Sheet1': tinggi } });
blob.peringatan = peringatan.filter(function (x, n) { return peringatan.indexOf(x) === n; });
return blob;
}

/* ---------------- IPPS ---------------- */
async function renderIPPS(p, opts) {
var now = new Date();
var map = {};
map['E2'] = '';
map['C2'] = now.getFullYear() + ' 年 ' + (now.getMonth() + 1) + ' 月 ' + now.getDate() + ' 日現在';
if (bersih(p.katakana)) map['B3'] = bersih(p.katakana);
map['E3'] = genderJP(p.gender);
map['B4'] = bersih(p.nama);
var t = String(p.tanggal_lahir || '').split('-');
if (t.length === 3) {
var mm = ('0' + (+t[1])).slice(-2), dd = ('0' + (+t[2])).slice(-2);
map['B6'] = t[0] + ' 年 ' + mm + ' 月 ' + dd + ' 日生　（満 ' + umurDari(p.tanggal_lahir, now) + ' 歳）';
}
if (p.alamat_jp && bersih(p.alamat_jp.furigana)) map['B7'] = bersih(p.alamat_jp.furigana);
map['F7'] = '電話' + (bersih(p.telepon_jp) || cleanPhone(p.wa));
if (p.cabang === 'jepang' && p.alamat_jp && bersih(p.alamat_jp.kode_pos)) {
var kp = bersih(p.alamat_jp.kode_pos).replace(/[^0-9]/g, '');
if (kp.length === 7) map['A8'] = ' 現住所（〒' + kp.slice(0, 3) + '－' + kp.slice(3) + '）';
}
map['A9'] = (p.cabang === 'jepang' && p.alamat_jp && bersih(p.alamat_jp.alamat))? bersih(p.alamat_jp.alamat): bersih(p.alamat);
if (bersih(p.email)) map['F9'] = bersih(p.email);
map['F11'] = '電話' + cleanPhone(p.wa);
if (bersih(p.alamat)) map['A13'] = bersih(p.alamat);
/* 職歴 baris 4..11 (I=tahun, J=bulan, K=teks) */
var jl = (p.pekerjaan && p.pekerjaan.length)? jobLines(p.pekerjaan): [{ ym: null, text: '職歴なし'}];
var peringatan = [];
if (jl.length > 7) {
/* satu baris per pekerjaan supaya semuanya muat */
jl = (p.pekerjaan || []).filter(function (j) { return bersih(j.perusahaan); })
.sort(function (x, y) { return String(x.mulai || '').localeCompare(String(y.mulai || '')); })
.map(function (j) {
var s = parseYM(j.selesai), pos = bersih(j.posisi);
return { ym: parseYM(j.mulai), text: bersih(j.perusahaan) + (pos ? '（' + pos + '）' : '') + (s ? '　〜' + fmtYM(j.selesai) + '退社' : '　現在に至る') };
});
peringatan.push('riwayat kerja panjang, diringkas satu baris per pekerjaan' + (jl.length > 7 ? ' dan sisanya digabung' : ''));
}
padatkan(jl, 7).forEach(function (l, i) {
var r = [4, 5, 6, 7, 8, 10, 11][i];
if (l.ym) { map['I' + r] = String(l.ym.y); if (l.ym.m) map['J' + r] = String(l.ym.m);}
map['K' + r] = l.text;
});
/* 免許・資格 baris 14..19 (baris 12–13 = header tergabung) */
var kual = buildQuals(p, 'ipps');
if (kual.length > 6) peringatan.push('sertifikat lebih dari 6, sisanya digabung di baris terakhir');
padatkan(kual, 6).forEach(function (q, i) {
var r = 14 + i;
if (q.y) map['I' + r] = String(q.y);
if (q.m) map['J' + r] = String(q.m);
map['K' + r] = q.text;
});
/* 学歴 baris 16..19 (A=tahun, B=bulan, C=teks) */
padatkan(eduLines(p.pendidikan), 19).forEach(function (l, i) { /* baris 16..34 */
var r = 16 + i;
if (l.ym) { map['A' + r] = String(l.ym.y); if (l.ym.m) map['B' + r] = String(l.ym.m);}
map['C' + r] = l.text;
});
var mot = susunMotivasi(p);
if (mot) map['I21'] = mot;
if (mot && mot.length > 220) peringatan.push('motivasi panjang, cek kotak 志望の動機 tidak terpotong');
if (p.anak_jumlah!== '' && p.anak_jumlah!== null && p.anak_jumlah!== undefined) map['L23'] = String(p.anak_jumlah) + ' 人';
map['L25'] = p.status_pernikahan === 'Menikah'? '有': '無';
map['M25'] = (p.status_pernikahan === 'Menikah' && parseInt(p.anak_jumlah || '0', 10) > 0)? '有': '無';
map['L27'] = 'インドネシア';
if (p.cabang === 'jepang' && bersih(p.izin_tinggal_berlaku_sampai)) {
var t2 = String(p.izin_tinggal_berlaku_sampai).split('-');
if (t2.length === 3) map['M27'] = t2[0] + '年' + (+t2[1]) + '月' + (+t2[2]) + '日';
}
var sheets = {}; sheets['履歴書'] = map;
/* Tab Q&A — jawaban ditambahkan sesudah label pertanyaan */
var qa = {};
var b = p.bahasa || {}, s2 = p.ssw || {}, pk = p.pekerjaan_kini || {};
if (s2.bidang) qa['A2'] = '1，業種（分野）：' + bersih(s2.bidang);
if (bersih(pk.jenis)) qa['A3'] = '2，職種（作業）：' + bersih(pk.jenis);
var skor = '';
if (b.jenis === 'JLPT' && b.level) skor = 'JLPT ' + b.level;
else if (b.jenis === 'JFT-Basic') skor = 'JFT-Basic ' + (b.level || 'A2') + (b.skor? '（' + bersih(b.skor) + '点）': '');
else if (b.jenis === 'JPT' && b.skor) skor = 'JPT ' + b.skor + '点';
if (skor) qa['A4'] = '3，JLPT or JFT 点数:' + skor;
if (b.level) qa['A5'] = '4，日本語会話能力：　N5、　N4、　N3、　N2、　N1 → ' + (b.jenis === 'JFT-Basic'? 'N4相当（JFT-Basic ' + (b.level || 'A2') + '）': b.level);
if (bersih(p.total_tg1)) qa['A6'] = '5，特定技能1号残年数：' + sisaTG1(p.total_tg1);
if (bersih(pk.tanggal_mulai)) qa['A7'] = '6，転職希望日：　即時、　三ヶ月以内、　半年以内 → ' + kigouMulai(pk.tanggal_mulai);
if (Object.keys(qa).length) sheets['以下の問題を回答してください。'] = qa;
var fit = fitList({}, ['A2', 'B3', 'B4', 'B7', 'F7', 'F9', 'F11']);
fitList(fit, ['A9', 'A13', 'I21', 'I29'], 'w');
for (var k = 4; k <= 19; k++) { fit['K' + k] = 's'; fit['C' + k] = 's'; }
var fitI = { '履歴書': fit };
for (var c = 16; c <= 34; c++) fit['C' + c] = 's';
['K4','K5','K6','K7','K8','K10','K11','K14','K15','K16','K17','K18','K19'].forEach(function (k) { var m = banyakBaris(map[k], 69, 26.2); if (m !== 's') fit[k] = m; });
for (var cc = 16; cc <= 34; cc++) { var mc = banyakBaris(map['C' + cc], 65, 26.2); if (mc !== 's') fit['C' + cc] = mc; }
var blob = await fillTemplate('IPPS', sheets, (opts && opts.photo)? { sheet: '履歴書', kind: 'IPPS', photo: opts.photo}: null, { fit: { '履歴書': fit }, black: true, merge: { '履歴書': ['C2:E2', 'A8:E8', 'A12:E12'] } });
blob.peringatan = peringatan;
return blob;
}
function sisaTG1(total) {
var m = String(total).match(/(\d+)\s*(?:年|tahun)(?:\s*(\d+)\s*(?:ヶ月|bulan))?/);
if (!m) return '（総TG1期間）' + bersih(total);
var used = parseInt(m[1], 10) * 12 + (m[2]? parseInt(m[2], 10): 0);
var sisa = 60 - used;
if (sisa <= 0) return '0年（上限到達）';
return '約' + Math.floor(sisa / 12) + '年' + (sisa % 12? (sisa % 12) + 'ヶ月': '');
}
function kigouMulai(tgl) {
var d = new Date(tgl), now = new Date();
var bln = (d.getFullYear() - now.getFullYear()) * 12 + (d.getMonth() - now.getMonth());
if (bln <= 0) return '即時';
if (bln <= 3) return '三ヶ月以内';
return '半年以内';
}

/* ---------------- MHLW (templat resmi A4) ---------------- */
var MHLW_HIST_KIRI = [26, 28, 30, 32, 34, 35, 37, 39, 40, 42, 44, 46, 47, 48, 49];
var MHLW_HIST_KANAN = [4, 6, 8, 10, 12, 14];
var MHLW_QUAL = [18, 21, 22, 25, 27, 29];
async function renderMHLW(p, opts) {
var now = new Date();
var map = {};
map['E3'] = now.getFullYear() + '年 ' + (now.getMonth() + 1) + '月 ' + now.getDate() + '日現在';
if (bersih(p.katakana)) map['C5'] = bersih(p.katakana);
map['B7'] = bersih(p.nama);
var t = String(p.tanggal_lahir || '').split('-');
if (t.length === 3) map['B10'] = t[0] + '年　' + (+t[1]) + '月　' + (+t[2]) + '日生　（満' + umurDari(p.tanggal_lahir, now) + '歳）';
map['I10'] = genderJP(p.gender);
if (p.alamat_jp && bersih(p.alamat_jp.furigana)) map['C12'] = bersih(p.alamat_jp.furigana);
map['C13'] = alamatGenjo(p);
var phone = bersih(p.telepon_jp) || cleanPhone(p.wa);
map['J13'] = phone + (bersih(p.email)? '\n' + bersih(p.email): '');
if (p.cabang === 'jepang' && bersih(p.alamat)) {
map['B20'] = bersih(p.alamat);
map['J19'] = cleanPhone(p.wa);
}
var lines = riwayatGabung(p);
if (!(p.pekerjaan && p.pekerjaan.length)) lines.push({ ym: null, text: '職歴なし'});
lines.push({ ym: null, text: '以上', kanan: true});
var slots = MHLW_HIST_KIRI.map(function (r) { return { c: 'B', r: r};})
.concat(MHLW_HIST_KANAN.map(function (r) { return { c: 'M', r: r};}));
lines.slice(0, slots.length).forEach(function (l, i) {
var s = slots[i];
var ycol = s.c, mcol = s.c === 'B'? 'C': 'N', tcol = s.c === 'B'? 'D': 'O';
if (l.ym) { map[ycol + s.r] = l.ym.y; if (l.ym.m) map[mcol + s.r] = l.ym.m;}
map[tcol + s.r] = l.text;
});
buildQuals(p, 'jpc').slice(0, 6).forEach(function (q, i) {
var r = MHLW_QUAL[i];
if (q.y) map['M' + r] = q.y;
if (q.m) map['N' + r] = q.m;
map['O' + r] = q.text;
});
var mot = susunMotivasi(p);
if (mot) map['M33'] = mot;
map['M46'] = susunKibou(p);
var sheets = {}; sheets['履歴書様式例（厚労省作成）'] = map;
return fillTemplate('MHLW', sheets, (opts && opts.photo)? { sheet: '履歴書様式例（厚労省作成）', kind: 'MHLW', photo: opts.photo}: null);
}

/* ---------------- Paket Isian Tokuty (teks 9 langkah) ---------------- */
function paketTokuty(p, receipt) {
function v(x) { return bersih(x) || '—';}
var L = [];
L.push('PAKET ISIAN FORM TOKUTY — ' + v(p.nama));
L.push('Nomor tanda terima web MTGI: ' + (receipt || '—'));
L.push('');
L.push('LANGKAH 1 — Jenis pendaftaran: ' + (p.cabang === 'jepang'? 'Di Jepang （国内）': 'Di luar Jepang （国外）'));
L.push('Jalur: ' + (p.jalur === 'gijinkoku'? 'Gijinkoku': (p.jalur === 'persiapan'? 'Belum tahu / Persiapan': 'Tokutei Ginou')));
L.push('');
L.push('LANGKAH 2 — Data diri');
L.push('Nama lengkap: ' + v(p.nama));
L.push('Katakana: ' + v(p.katakana));
L.push('Jenis kelamin: ' + v(p.gender));
L.push('Tanggal lahir: ' + v(p.tanggal_lahir));
L.push('Kewarganegaraan: ' + v(p.kewarganegaraan || 'Indonesia'));
L.push('Tempat lahir: ' + v(p.tempat_lahir));
L.push('Alamat Indonesia: ' + v(p.alamat));
L.push('Alamat Jepang: ' + v(p.alamat_jp && p.alamat_jp.alamat));
L.push('Kode pos Jepang: ' + v(p.alamat_jp && p.alamat_jp.kode_pos));
L.push('Email: ' + v(p.email));
L.push('Telepon Jepang: ' + v(p.telepon_jp));
L.push('WhatsApp: ' + v(p.wa));
L.push('');
L.push('LANGKAH 3 — Keluarga & data pribadi');
L.push('Status pernikahan: ' + v(p.status_pernikahan));
L.push('Jumlah anak: ' + v(p.anak_jumlah) + ' — posisi: ' + v(p.anak_posisi));
L.push('Teman/kerabat di Jepang: ' + v(p.kerabat_jp_jumlah) + ' orang');
L.push('Tinggi: ' + v(p.tinggi_cm) + ' cm — Berat: ' + v(p.berat_kg) + ' kg');
L.push('Penglihatan kanan: ' + v(p.penglihatan_kanan) + ' — kiri: ' + v(p.penglihatan_kiri));
L.push('Golongan darah: ' + v(p.golongan_darah));
L.push('Agama: ' + v(p.agama));
L.push('Tangan dominan: ' + v(p.tangan_dominan));
L.push('Merokok: ' + v(p.merokok));
L.push('Tato: ' + v(p.tato));
L.push('');
L.push('LANGKAH 4 — Visa & kemampuan');
L.push('Status visa saat ini: ' + v(p.status_izin_tinggal));
L.push('Akhir masa zairyu: ' + v(p.izin_tinggal_berlaku_sampai));
L.push('Riwayat magang (TITP): ' + v(p.riwayat_magang));
L.push('Total lama tinggal di Jepang: ' + v(p.total_tinggal_jp));
L.push('Total masa TG1: ' + v(p.total_tg1));
var b = p.bahasa || {};
L.push('Bahasa Jepang: ' + v(b.jenis) + ' ' + v(b.level) + (b.skor? ' (skor ' + b.skor + ')': ''));
L.push('Bahasa lain: ' + v(p.bahasa_lain));
L.push('SSW: ' + ((p.ssw && p.ssw.belum_punya)? 'Belum punya (persiapan)': v(p.ssw && p.ssw.bidang)));
L.push('Senmonkyuu: ' + ((p.senmonkyuu && p.senmonkyuu.ada)? v(p.senmonkyuu.bidang): 'Tidak punya'));
L.push('Sertifikat lain: ' + ((p.sertifikat_lain || []).map(function (c) { return c.nama;}).filter(Boolean).join(', ') || '—'));
L.push('');
L.push('LANGKAH 5 — Riwayat sekolah (maks 2 di form)');
(p.pendidikan || []).slice(-2).forEach(function (e, i) {
L.push((i + 1) + '. ' + v(e.sekolah) + (e.jurusan? ' — Jurusan: ' + v(e.jurusan): '') + ' — ' + v(e.mulai) + ' s.d. ' + v(e.selesai));
});
L.push('');
L.push('LANGKAH 6 — Riwayat kerja');
(p.pekerjaan || []).forEach(function (j, i) {
L.push((i + 1) + '. ' + v(j.perusahaan) + ' — ' + v(j.mulai) + ' s.d. ' + (bersih(j.selesai) || 'sekarang') + ' — ' + v(j.posisi) + ' (' + v(j.tempat) + ')');
});
L.push('');
L.push('LANGKAH 7 — Kondisi kerja sekarang');
var pk = p.pekerjaan_kini || {};
L.push('Pekerjaan kini: ' + v(pk.jenis) + (pk.perusahaan? ' di ' + pk.perusahaan: ''));
L.push('Gaji kotor: ' + v(pk.gaji_kotor) + ' — gaji bersih: ' + v(pk.gaji_bersih) + ' — bonus: ' + v(pk.bonus));
L.push('Status resign: ' + (pk.sudah_resign? 'Sudah resign': 'Belum') + ' — tanggal resign: ' + v(pk.tanggal_resign));
L.push('Bisa mulai kerja: ' + v(pk.tanggal_mulai));
L.push('');
L.push('LANGKAH 8 — Unggah dokumen (dari arsip MTGI / kandidat)');
var dk = p.dokumen || {};
['pas_foto', 'zairyu_depan', 'zairyu_belakang', 'paspor', 'sertifikat_bahasa', 'sertifikat_ssw'].forEach(function (k) {
L.push(k + ': ' + (dk[k]? 'terunggah di web MTGI (' + dk[k] + ')': 'tidak ada'));
});
L.push('');
L.push('LANGKAH 9 — Periksa pratinjau, centang pernyataan, kirim.');
return L.join('\n');
}

global.CVRender = {
renderJPC: renderJPC,
renderJinzainesia: renderJinzainesia,
renderIPPS: renderIPPS,
renderMHLW: renderMHLW,
renderTokuty: renderTokuty,
paketTokuty: paketTokuty,
jepang: jepang,
belumJepang: belumJepang,
_internals: { eduLines: eduLines, jobLines: jobLines, buildQuals: buildQuals, setCells: setCells,
bersih: bersih, umurDari: umurDari, alamatGenjo: alamatGenjo, cleanPhone: cleanPhone, genderJP: genderJP, susunKibou: susunKibou, susunMotivasi: susunMotivasi}
};
if (typeof module!== 'undefined' && module.exports) module.exports = global.CVRender;
})(typeof window!== 'undefined'? window: globalThis);
