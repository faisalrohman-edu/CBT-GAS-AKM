/**
 * @masihpusing     @hanyauntukmu
 * Fitur: Login, Auto Token, Tata Tertib, Acak Soal, Sembunyi Nilai, Anti-Cheat, Jodohkan, Custom UA, Jawaban Singkat dll.
 */

const SPREADSHEET_ID = '1XnRyPOrzc0woSy6x7nIXyNF6sG6b_ZBfw3-moHG2RXg'; 
const FOLDER_ID_UPLOADS = "1W65Qdf0YFpsbpDtpxEPDYMhcHmzwzRDu"; 
const INTERGRAM_ID = "127665879";

// --- UPDATE: PENGATURAN TAMPILAN (LOGO & JUDUL) ---
const APP_CONFIG = {
  logoUrl: "https://hanyauntukmu.my.id/media_library/images/a4f17d1b2769221d4cd184db08c7df7c.PNG", // Ganti Link Logo Disini
  judul: "CBT AKM LOGIN",
  subJudul: "@hanyauntukmu"
};

const CACHE_LONG = 21600; 
const CACHE_SHORT = 600; 
const cache = CacheService.getScriptCache();

// --- HELPER CACHE ---
function getCachedSheetData(cacheKey, sheetName) {
  let cachedData = cache.get(cacheKey);
  if (cachedData) return JSON.parse(cachedData);
  try {
    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    const sheet = ss.getSheetByName(sheetName);
    if (!sheet) return null;
    const data = sheet.getDataRange().getValues();
    const duration = (sheetName === 'Hasil') ? CACHE_SHORT : CACHE_LONG;
    try {
      cache.put(cacheKey, JSON.stringify(data), duration);
    } catch(e) {
      Logger.log("Cache penuh: " + e.message);
    }
    return data;
  } catch (e) {
    return null;
  }
}

// --- UPDATE: MENGIRIM DATA CONFIG KE HTML ---
function doGet() {
  const template = HtmlService.createTemplateFromFile('index');
  
  // Kirim Variable ke HTML
  template.serverIntergramId = INTERGRAM_ID; 
  template.config = APP_CONFIG; // Kirim Config Tampilan
  
  return template.evaluate()
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .setTitle(APP_CONFIG.judul) // Judul Tab Browser juga ikut berubah otomatis
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

// --- 1. DATA AWAL LOGIN ---
function getDataLogin() {
  const users = getCachedSheetData('users_v3', 'Users');
  const config = getCachedSheetData('config_v3', 'config');
  if (!users || !config) return { status: 'error', message: 'Data Sheet Users/Konfigurasi tidak ditemukan.' };
  
  const kelasSet = new Set();
  for (let i = 1; i < users.length; i++) {
    if (users[i][4]) kelasSet.add(String(users[i][4]).trim());
  }
  
  const now = new Date();
  const daftarUjian = [];
  for (let i = 1; i < config.length; i++) {
    const row = config[i];
    if (!row[0]) continue;

    let mulai = row[4] ? new Date(row[4]) : new Date(0);
    let selesai = row[5] ? new Date(row[5]) : new Date(9999, 0, 1);
    
    if (now >= mulai && now < selesai) {
      let autoToken = "";
      if (row[9] && String(row[9]).trim().toLowerCase() === "buka") {
          autoToken = String(row[8]).trim();
      }

      let reqUA = "ALL";
      if (row[13] && String(row[13]).trim() !== "") {
          reqUA = String(row[13]).trim();
      }
      
      daftarUjian.push({
        kode: String(row[0]).trim(),
        judul: String(row[1]).trim(),
        kelasTarget: String(row[6] || 'ALL').trim(),
        useToken: !!(row[8]),
        autoToken: autoToken,
        customUA: reqUA 
      });
    }
  }

  return {
    status: 'ok',
    kelas: Array.from(kelasSet).sort(),
    ujian: daftarUjian
  };
}

// --- 2. VALIDASI LOGIN & AMBIL SOAL ---
function ambilSoal(username, password, kodeUjian, kelas, tokenInput) {
  const userTrim = String(username).trim();
  const passTrim = String(password).trim();
  const kelasTrim = String(kelas).trim();
  const tokenTrim = String(tokenInput).trim();

  const config = getCachedSheetData('config_v3', 'config');
  const ujianRow = config.slice(1).find(r => String(r[0]).trim() === String(kodeUjian));
  if (!ujianRow) return { status: 'error', message: 'Kode Ujian tidak valid.' };

  const tokenBenar = ujianRow[8] ? String(ujianRow[8]).trim() : '12345';
  if (tokenTrim !== tokenBenar) {
    return { status: 'error', message: 'Token Ujian salah. Silakan minta token pada pengawas.' };
  }

  const users = getCachedSheetData('users_v3', 'Users');
  const userRow = users.slice(1).find(r => 
    String(r[1]).trim() === userTrim && 
    String(r[3]).trim() === passTrim && 
    String(r[4]).trim() === kelasTrim
  );
  if (!userRow) return { status: 'error', message: 'Username, Password, atau Kelas salah.' };

  const nisnUser = String(userRow[0]).trim();
  const namaUser = userRow[2];

  const batasMengerjakan = parseInt(ujianRow[7]) || 1;
  const dataHasil = getCachedSheetData('hasil_data', 'Hasil');
  if (dataHasil) {
      const riwayat = dataHasil.filter(r => 
          String(r[1] || '').trim() === nisnUser && 
          String(r[3] || '').trim() === kodeUjian
      ).length;
      if (riwayat >= batasMengerjakan) {
          return { status: 'error', message: `Anda sudah mengerjakan ujian ini ${riwayat} kali. Max: ${batasMengerjakan}x.` };
      }
  }

  const now = new Date();
  const waktuSelesaiJadwal = ujianRow[5] ? new Date(ujianRow[5]) : new Date(9999, 0, 1); 
  const durasiMenitConfig = parseInt(ujianRow[3]) || 0;
  let sisaDetikJadwal = Math.floor((waktuSelesaiJadwal.getTime() - now.getTime()) / 1000);
  let sisaDetikFinal = sisaDetikJadwal;
  if (durasiMenitConfig > 0) {
      let sisaDetikDurasi = durasiMenitConfig * 60;
      sisaDetikFinal = Math.min(sisaDetikDurasi, sisaDetikJadwal);
  }
  if (sisaDetikFinal < 0) sisaDetikFinal = 0;

  const sheetSoalName = ujianRow[2];
  let rawSoal = getCachedSheetData('soal_' + sheetSoalName, sheetSoalName);
  if (!rawSoal) return { status: 'error', message: `Soal "${sheetSoalName}" tidak ditemukan.` };
  
  const imageRegex = /<img\s+id=([a-zA-Z0-9_-]+)>/g;
  let soalList = rawSoal.slice(1).filter(r => r[0]).map(r => {
    let soalText = r[3] || '';
    soalText = soalText.replace(imageRegex, (match, fileId) => {
      return `<img src="https://drive.google.com/thumbnail?id=${fileId}&sz=w800" style="max-width:100%; height:auto; display:block; margin:10px auto;">`;
    });
    return {
      id: r[0],
      tipe: String(r[1]).toUpperCase().trim(),
      soal: soalText, 
      opsi: [r[4], r[5], r[6], r[7]].map(o => o ? String(o).trim() : '')
    };
  });

  if (ujianRow[10] && String(ujianRow[10]).trim().toLowerCase() === 'acak') {
      soalList = shuffleArray(soalList);
  }

  const tataTertibText = ujianRow[12] ? String(ujianRow[12]) : 
    "1. Berdoalah sebelum mengerjakan.\n2. Dilarang mencontek.\n3. Dilarang membuka tab lain.\n4. Periksa jawaban sebelum dikirim.";

  return {
    status: 'ok',
    soal: soalList,
    judulKuis: ujianRow[1],
    nisnPeserta: nisnUser,
    namaPeserta: namaUser,
    kodeUjian: kodeUjian,
    sisaDetik: sisaDetikFinal,
    sheetSoalName: sheetSoalName,
    tataTertib: tataTertibText 
  };
}

// --- 3. UPLOAD GAMBAR ---
function uploadImageToDrive(base64Data, fileName) {
  try {
    const folder = DriveApp.getFolderById(FOLDER_ID_UPLOADS);
    const contentType = base64Data.substring(5, base64Data.indexOf(';'));
    const bytes = Utilities.base64Decode(base64Data.substr(base64Data.indexOf('base64,') + 7));
    const blob = Utilities.newBlob(bytes, contentType, fileName);
    
    const file = folder.createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    
    return file.getUrl();
  } catch (e) {
    return "Error Upload: " + e.message;
  }
}

// --- 4. SIMPAN JAWABAN ---
function simpanJawabanFinal(nim, nama, kodeUjian, sheetSoalName, jawabanObjek, lamaPengerjaan) {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const timeStr = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), "yyyy-MM-dd HH:mm:ss");

  const jawabanClean = {};
  for (const [idSoal, val] of Object.entries(jawabanObjek)) {
    if (val && typeof val === 'object' && val.type === 'image') {
      const fileName = `${nim}_${kodeUjian}_${idSoal}.jpg`;
      const fileUrl = uploadImageToDrive(val.data, fileName);
      jawabanClean[idSoal] = `[GAMBAR] ${fileUrl}`;
    } else {
      jawabanClean[idSoal] = val;
    }
  }

  const hasilHitung = hitungNilaiObjektif(ss, sheetSoalName, jawabanClean);
  const hasUraian = hasilHitung.jumlahUraian > 0;
  const statusNilai = hasUraian ? "Menunggu Koreksi Guru" : "Final";
  
  const hasilRow = [timeStr, nim, nama, kodeUjian, hasilHitung.skor, statusNilai];
  const rekapRows = simpanRekapDetail(ss, sheetSoalName, timeStr, nim, nama, kodeUjian, hasilHitung.skor, jawabanClean, hasilHitung.mapKunci, lamaPengerjaan, true);

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);

    let shHasil = ss.getSheetByName('Hasil');
    if (!shHasil) {
      shHasil = ss.insertSheet('Hasil');
      shHasil.appendRow(['Waktu', 'NISN', 'Nama', 'Kode Ujian', 'Skor Objektif', 'Status Uraian']);
    }
    shHasil.appendRow(hasilRow);

    let shRekap = ss.getSheetByName('Rekap Jawaban');
    if (!shRekap) {
        shRekap = ss.insertSheet('Rekap Jawaban');
        shRekap.appendRow(rekapRows.headers);
    }
    shRekap.appendRow(rekapRows.data);
    
    cache.remove('hasil_data');

    const config = getCachedSheetData('config_v3', 'config');
    let tampilNilai = true;
    if (config) {
        const ujianRow = config.slice(1).find(r => String(r[0]).trim() === String(kodeUjian));
        if (ujianRow && ujianRow[11] && String(ujianRow[11]).trim().toLowerCase() === 'tidak') {
            tampilNilai = false;
        }
    }

    return { 
        status: 'ok', 
        skor: tampilNilai ? hasilHitung.skor : null, 
        tampilNilai: tampilNilai 
    };

  } catch (e) {
    return { status: 'error', message: `Server sibuk. Coba lagi. Error: ${e.message}` };
  } finally {
    lock.releaseLock();
  }
}

// --- 5. PENILAIAN ---
function hitungNilaiObjektif(ss, sheetSoalName, jawabanUser) {
  const dataSoal = getCachedSheetData('soal_' + sheetSoalName, sheetSoalName);
  if (!dataSoal) {
      const shSoal = ss.getSheetByName(sheetSoalName);
      if (!shSoal) throw new Error("Sheet soal tidak ditemukan.");
      const rawData = shSoal.getDataRange().getValues();
      return hitungNilaiObjektifInner(rawData, jawabanUser);
  }
  return hitungNilaiObjektifInner(dataSoal, jawabanUser);
}

function hitungNilaiObjektifInner(dataSoal, jawabanUser) {
  let poinDapat = 0;
  let poinMaxObjektif = 0;
  let jumlahUraian = 0;
  const mapKunci = {};

  dataSoal.slice(1).forEach(row => {
    if (!row[0]) return;
    const id = String(row[0]);
    const tipe = String(row[1]).toUpperCase().trim();
    const kunci = String(row[8]).trim(); 
    mapKunci[id] = kunci;

    const ansUser = jawabanUser[id];

    if (tipe.includes('URAIAN')) {
      jumlahUraian++;
    } else {
      poinMaxObjektif++;
      
      if (tipe === 'JODOHKAN') {
          let userPairs = [];
          if (Array.isArray(ansUser)) userPairs = ansUser;
          else if (typeof ansUser === 'string') userPairs = ansUser.split(',');

          const keyParts = kunci.split(',').map(s => s.trim());
          let userMap = {};
          userPairs.forEach(p => {
              let split = p.split(':');
              if(split.length === 2) userMap[split[0].trim()] = split[1].trim();
          });
          let isPerfect = true;
          if (keyParts.length === 0) isPerfect = false;
          keyParts.forEach(kp => {
              let [kId, vId] = kp.split(':');
              if (userMap[kId] !== vId) isPerfect = false;
          });
          if(Object.keys(userMap).length !== keyParts.length) isPerfect = false;
          if (isPerfect) poinDapat++;
      }
      else if (tipe === 'JAWABAN SINGKAT') {
          if (ansUser) {
              const cleanUser = String(ansUser).trim().toUpperCase();
              const validAnswers = kunci.split('|').map(k => k.trim().toUpperCase());
              if (validAnswers.includes(cleanUser)) {
                  poinDapat++;
              }
          }
      }
      else if (tipe === 'PGS') {
        if (String(ansUser || '').trim().toUpperCase() === kunci.toUpperCase()) poinDapat++;
      } 
      else if (tipe === 'MCMA') {
        const kSet = kunci.split(',').map(s=>s.trim().toUpperCase()).sort().join(',');
        let uSet = '';
        if(Array.isArray(ansUser)) uSet = ansUser.map(s=>String(s).trim().toUpperCase()).sort().join(',');
        if (kSet === uSet) poinDapat++;
      }
      else if (tipe === 'BENAR SALAH' || tipe === 'KATEGORI') {
          let isCorrect = true;
          const kParts = kunci.split(',');
          if(kParts.length === 0) isCorrect = false;
          kParts.forEach(part => {
            const [opt, val] = part.split(':');
            if (opt && val) {
              const uVal = (ansUser && ansUser[opt.trim().toUpperCase()]) ?
                            ansUser[opt.trim().toUpperCase()] : '';
              if (String(uVal).trim() !== String(val).trim()) isCorrect = false;
            }
          });
          if (isCorrect) poinDapat++;
      }
    }
  });

  const skorFinal = poinMaxObjektif > 0 ?
    Math.round((poinDapat / poinMaxObjektif) * 100) : 0;
  return { skor: skorFinal, jumlahUraian: jumlahUraian, mapKunci: mapKunci };
}

function simpanRekapDetail(ss, sheetName, time, nim, nama, kode, skor, jawaban, kunciMap, lamaPengerjaan, returnOnly = false) {
  const shSoal = ss.getSheetByName(sheetName);
  if (!shSoal) {
      if (returnOnly) return { headers: [], data: [] };
      return;
  }
  const ids = shSoal.getDataRange().getValues().slice(1).map(r=>String(r[0])).filter(x=>x);
  
  const headers = ['Waktu', 'NISN', 'Nama', 'Kode', 'Skor Objektif', 'Lama Pengerjaan'];
  ids.forEach(id => { headers.push(`Jwb ${id}`); headers.push(`Kunci ${id}`); });
  
  const row = [time, nim, nama, kode, skor, lamaPengerjaan || '-'];
  ids.forEach(id => {
    let ans = jawaban[id];
    if (typeof ans === 'object' && ans !== null) ans = JSON.stringify(ans); 
    if (Array.isArray(ans)) ans = ans.join(', ');
    row.push(ans || '');
    row.push(kunciMap[id] || '');
  });
  if (returnOnly) return { headers: headers, data: row };

  let shRekap = ss.getSheetByName('Rekap Jawaban');
  if (!shRekap) {
    shRekap = ss.insertSheet('Rekap Jawaban');
    shRekap.appendRow(headers);
  }
  shRekap.appendRow(row);
}

function resetCache() {
  cache.remove('config_v3');
  cache.remove('users_v3');
  cache.remove('hasil_data');
  try {
    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    const sheetConfig = ss.getSheetByName('config'); 
    if (sheetConfig) {
      const dataConfig = sheetConfig.getDataRange().getValues();
      for (let i = 1; i < dataConfig.length; i++) {
        const namaSheetSoal = dataConfig[i][2]; 
        if (namaSheetSoal && String(namaSheetSoal).trim() !== "") {
           cache.remove('soal_' + String(namaSheetSoal).trim());
        }
      }
    }
  } catch (e) {
    console.error("Gagal clear cache soal: " + e.message);
  }
  return 'OK';
}

function shuffleArray(array) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}
