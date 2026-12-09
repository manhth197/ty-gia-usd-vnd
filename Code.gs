/**
 * @OnlyCurrentDoc
 *
 * Ghi tỷ giá USD → VND mỗi ngày vào Google Sheet.
 * Nguồn dữ liệu: API tỷ giá công khai https://open.er-api.com/v6/latest/USD
 *
 * Gắn script này vào Google Sheet (Tiện ích mở rộng → Apps Script).
 * Mở lại Sheet sẽ thấy menu "Tỷ giá USD" để bật, tắt, chạy ngay và xem trạng thái.
 *
 * Quy tắc:
 *  - Mỗi ngày (theo giờ Việt Nam) chỉ có 1 dòng ở tab "Tỷ giá". Chạy lại trong ngày thì bỏ qua.
 *  - API lỗi: thử lại tối đa 3 lần; vẫn lỗi thì ghi thời gian và nội dung lỗi vào tab "Lỗi".
 *  - LockService chặn 2 lần chạy cùng lúc (ví dụ trigger và người bấm menu trùng thời điểm).
 */

var CAU_HINH = {
  API_URL: 'https://open.er-api.com/v6/latest/USD',
  TAB_TY_GIA: 'Tỷ giá',
  TAB_LOI: 'Lỗi',
  MUI_GIO: 'Asia/Ho_Chi_Minh',
  // API cập nhật khoảng 07:00 giờ VN mỗi ngày, nên trigger chạy trong khung 08:00–09:00.
  GIO_CHAY: 8,
  SO_LAN_THU: 3,
  NGHI_GIUA_CAC_LAN_MS: 5000,
  CHO_KHOA_MS: 30000,
  HAM_TRIGGER: 'ghiTyGiaHomNay'
};

var TIEU_DE_TY_GIA = ['Ngày', '1 USD = ? VND', 'API cập nhật lúc (giờ VN)', 'Ghi lúc'];
var TIEU_DE_LOI = ['Thời gian', 'Lỗi', 'Chi tiết'];
// Ghi ngày giờ dạng ISO (yyyy-MM-dd) để Google Sheets hiểu đúng là ngày dù bảng tính đặt ngôn ngữ nào
// (chuỗi 09/12/2026 sẽ bị bảng tính tiếng Anh hiểu thành 12/09), rồi hiển thị kiểu Việt Nam bằng định dạng ô.
var ISO_NGAY = 'yyyy-MM-dd';
var ISO_GIO = 'yyyy-MM-dd HH:mm:ss';
var HIEN_THI_NGAY = 'dd/MM/yyyy';
var DINH_DANG_O_NGAY = 'dd/mm/yyyy';
var DINH_DANG_O_GIO = 'dd/mm/yyyy hh:mm:ss';
var DO_RONG_COT = { 'Tỷ giá': [110, 130, 200, 170], 'Lỗi': [160, 300, 520] };

/* ------------------------------------------------------------------ */
/* Menu cho người dùng                                                 */
/* ------------------------------------------------------------------ */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Tỷ giá USD')
    .addItem('Ghi tỷ giá hôm nay ngay', 'menuGhiNgay')
    .addSeparator()
    .addItem('Bật tự động (mỗi ngày)', 'batTuDong')
    .addItem('Tắt tự động', 'tatTuDong')
    .addItem('Xem trạng thái', 'xemTrangThai')
    .addToUi();
}

function menuGhiNgay() {
  var kq = chayGhiTyGia_({});
  SpreadsheetApp.getUi().alert(thongBaoKetQua_(kq));
}

/** Bật tự động: tạo các tab nếu chưa có, tạo đúng 1 trigger chạy mỗi ngày. */
function batTuDong() {
  var ss = SpreadsheetApp.getActive();
  layTab_(ss, CAU_HINH.TAB_TY_GIA, TIEU_DE_TY_GIA);
  layTab_(ss, CAU_HINH.TAB_LOI, TIEU_DE_LOI);
  xoaTrigger_();
  ScriptApp.newTrigger(CAU_HINH.HAM_TRIGGER)
    .timeBased()
    .everyDays(1)
    .atHour(CAU_HINH.GIO_CHAY)
    .inTimezone(CAU_HINH.MUI_GIO)
    .create();
  var kq = chayGhiTyGia_({});
  baoNeuCoGiaoDien_(
    'Đã BẬT tự động. Công cụ sẽ tự ghi tỷ giá mỗi ngày trong khoảng ' +
      CAU_HINH.GIO_CHAY + ':00–' + (CAU_HINH.GIO_CHAY + 1) + ':00 sáng.\n\n' +
      'Lần chạy ngay bây giờ: ' + thongBaoKetQua_(kq)
  );
}

function tatTuDong() {
  var soDaXoa = xoaTrigger_();
  baoNeuCoGiaoDien_(
    soDaXoa > 0
      ? 'Đã TẮT tự động. Dữ liệu cũ vẫn giữ nguyên.'
      : 'Công cụ đang tắt sẵn, không có gì để tắt.'
  );
}

function xemTrangThai() {
  var ss = SpreadsheetApp.getActive();
  var dangBat = demTrigger_() > 0;
  var tabTyGia = ss.getSheetByName(CAU_HINH.TAB_TY_GIA);
  var tabLoi = ss.getSheetByName(CAU_HINH.TAB_LOI);
  var dongCuoi = tabTyGia && tabTyGia.getLastRow() > 1
    ? tabTyGia.getRange(tabTyGia.getLastRow(), 1, 1, 2).getDisplayValues()[0]
    : null;
  var soLoi = tabLoi ? Math.max(tabLoi.getLastRow() - 1, 0) : 0;
  baoNeuCoGiaoDien_(
    'Tự động: ' + (dangBat ? 'ĐANG BẬT' : 'ĐANG TẮT') + '\n' +
      'Ngày ghi gần nhất: ' + (dongCuoi ? dongCuoi[0] + ' (1 USD = ' + dongCuoi[1] + ' VND)' : 'chưa có') + '\n' +
      'Số dòng trong tab Lỗi: ' + soLoi
  );
}

/* ------------------------------------------------------------------ */
/* Hàm trigger gọi mỗi ngày                                            */
/* ------------------------------------------------------------------ */

/** Trigger truyền vào một đối tượng sự kiện; hàm bỏ qua nó. */
function ghiTyGiaHomNay() {
  return chayGhiTyGia_({});
}

/**
 * Chạy thử nhánh lỗi: gọi một địa chỉ API sai để kiểm tra tab "Lỗi".
 * Không ảnh hưởng tab "Tỷ giá".
 */
function chayThuLoi() {
  var kq = chayGhiTyGia_({
    apiUrl: 'https://open.er-api.com/v6/latest/KHONG_TON_TAI',
    boQuaKiemTraTrung: true,
    ghiChuLoi: '[Chạy thử] ',
    soLanThu: 1
  });
  baoNeuCoGiaoDien_(thongBaoKetQua_(kq));
  return kq;
}

/* ------------------------------------------------------------------ */
/* Phần xử lý chính                                                     */
/* ------------------------------------------------------------------ */

/**
 * @param {{apiUrl?: string, boQuaKiemTraTrung?: boolean, ghiChuLoi?: string,
 *          soLanThu?: number, bayGio?: Date}} tuyChon
 * @return {{trangThai: string, ngay: string, tyGia?: number, loi?: string}}
 */
function chayGhiTyGia_(tuyChon) {
  tuyChon = tuyChon || {};
  var bayGio = tuyChon.bayGio || new Date();
  var ngayIso = Utilities.formatDate(bayGio, CAU_HINH.MUI_GIO, ISO_NGAY);
  var ngay = Utilities.formatDate(bayGio, CAU_HINH.MUI_GIO, HIEN_THI_NGAY);

  var khoa = LockService.getScriptLock();
  if (!khoa.tryLock(CAU_HINH.CHO_KHOA_MS)) {
    // Đang có một lần chạy khác; lần đó sẽ ghi dữ liệu, nên lần này dừng.
    return { trangThai: 'dang_chay', ngay: ngay };
  }

  var ss = SpreadsheetApp.getActive();
  try {
    var tab = layTab_(ss, CAU_HINH.TAB_TY_GIA, TIEU_DE_TY_GIA);

    if (!tuyChon.boQuaKiemTraTrung && daCoNgay_(tab, ngayIso)) {
      return { trangThai: 'da_co', ngay: ngay };
    }

    var duLieu = layTyGia_(tuyChon.apiUrl || CAU_HINH.API_URL, tuyChon.soLanThu || CAU_HINH.SO_LAN_THU);

    if (tuyChon.boQuaKiemTraTrung) {
      // Chỉ dùng khi chạy thử; không ghi vào tab Tỷ giá.
      return { trangThai: 'thu_ok', ngay: ngay, tyGia: duLieu.vnd };
    }

    tab.appendRow([
      ngayIso,
      duLieu.vnd,
      duLieu.capNhatLuc ? Utilities.formatDate(duLieu.capNhatLuc, CAU_HINH.MUI_GIO, ISO_GIO) : '',
      Utilities.formatDate(bayGio, CAU_HINH.MUI_GIO, ISO_GIO)
    ]);
    apDinhDang_(tab, CAU_HINH.TAB_TY_GIA);
    return { trangThai: 'da_ghi', ngay: ngay, tyGia: duLieu.vnd };
  } catch (e) {
    var noiDung = (e && e.message) ? e.message : String(e);
    ghiLoi_(ss, (tuyChon.ghiChuLoi || '') + 'Không lấy được tỷ giá ngày ' + ngay, noiDung, bayGio);
    return { trangThai: 'loi', ngay: ngay, loi: noiDung };
  } finally {
    khoa.releaseLock();
  }
}

/**
 * Gọi API, thử lại nếu lỗi. Trả về {vnd, capNhatLuc} hoặc ném lỗi có nội dung dễ hiểu.
 */
function layTyGia_(apiUrl, soLanThu) {
  var loiCuoi = null;
  for (var lan = 1; lan <= soLanThu; lan++) {
    try {
      return goiApi_(apiUrl);
    } catch (e) {
      loiCuoi = e;
      if (lan < soLanThu) Utilities.sleep(CAU_HINH.NGHI_GIUA_CAC_LAN_MS);
    }
  }
  throw new Error('Đã thử ' + soLanThu + ' lần. Lỗi lần cuối: ' + loiCuoi.message);
}

function goiApi_(apiUrl) {
  var phanHoi;
  try {
    phanHoi = UrlFetchApp.fetch(apiUrl, { muteHttpExceptions: true });
  } catch (e) {
    throw new Error('Không kết nối được tới API: ' + e.message);
  }

  var ma = phanHoi.getResponseCode();
  var noiDung = phanHoi.getContentText();
  if (ma !== 200) {
    throw new Error('API trả mã HTTP ' + ma + ': ' + rutGon_(noiDung));
  }

  var json;
  try {
    json = JSON.parse(noiDung);
  } catch (e) {
    throw new Error('API trả dữ liệu không phải JSON: ' + rutGon_(noiDung));
  }

  if (json.result !== 'success') {
    throw new Error('API báo lỗi: ' + (json['error-type'] || rutGon_(noiDung)));
  }
  var vnd = json.rates && json.rates.VND;
  if (typeof vnd !== 'number' || !isFinite(vnd) || vnd <= 0) {
    throw new Error('Không có tỷ giá VND hợp lệ trong dữ liệu API (giá trị: ' + vnd + ')');
  }

  var capNhatLuc = typeof json.time_last_update_unix === 'number'
    ? new Date(json.time_last_update_unix * 1000)
    : null;
  return { vnd: vnd, capNhatLuc: capNhatLuc };
}

/* ------------------------------------------------------------------ */
/* Tiện ích                                                             */
/* ------------------------------------------------------------------ */

/** Lấy tab theo tên; chưa có thì tạo, kèm dòng tiêu đề và độ rộng cột. */
function layTab_(ss, ten, tieuDe) {
  var tab = ss.getSheetByName(ten);
  if (!tab) tab = ss.insertSheet(ten);
  if (tab.getLastRow() === 0) {
    tab.getRange(1, 1, 1, tieuDe.length).setValues([tieuDe]).setFontWeight('bold');
    tab.setFrozenRows(1);
    (DO_RONG_COT[ten] || []).forEach(function (rong, i) {
      tab.setColumnWidth(i + 1, rong);
    });
  }
  apDinhDang_(tab, ten);
  return tab;
}

/**
 * Hiển thị ngày giờ kiểu Việt Nam cho các dòng dữ liệu.
 * appendRow tự đặt định dạng theo chuỗi ISO vừa ghi, nên sau mỗi lần ghi phải đặt lại.
 */
function apDinhDang_(tab, ten) {
  var soDong = tab.getLastRow() - 1;
  if (soDong <= 0) return;
  if (ten === CAU_HINH.TAB_TY_GIA) {
    tab.getRange(2, 1, soDong, 1).setNumberFormat(DINH_DANG_O_NGAY);
    tab.getRange(2, 2, soDong, 1).setNumberFormat('#,##0.00');
    tab.getRange(2, 3, soDong, 2).setNumberFormat(DINH_DANG_O_GIO);
  } else if (ten === CAU_HINH.TAB_LOI) {
    tab.getRange(2, 1, soDong, 1).setNumberFormat(DINH_DANG_O_GIO);
  }
}

/** Kiểm tra cột "Ngày" đã có ngày này chưa (ngayIso dạng yyyy-MM-dd). */
function daCoNgay_(tab, ngayIso) {
  var soDong = tab.getLastRow() - 1;
  if (soDong <= 0) return false;
  var muiGioBang = tab.getParent().getSpreadsheetTimeZone();
  var cacNgay = tab.getRange(2, 1, soDong, 1).getValues();
  for (var i = 0; i < cacNgay.length; i++) {
    if (chuanHoaNgay_(cacNgay[i][0], muiGioBang) === ngayIso) return true;
  }
  return false;
}

/** Đưa giá trị ô ngày về dạng yyyy-MM-dd: ô kiểu ngày, hoặc chữ gõ tay dạng dd/MM/yyyy hay yyyy-MM-dd. */
function chuanHoaNgay_(giaTri, muiGioBang) {
  if (Object.prototype.toString.call(giaTri) === '[object Date]') {
    // Sheets trả ô ngày là thời điểm 00:00 theo múi giờ của bảng tính.
    return Utilities.formatDate(giaTri, muiGioBang, ISO_NGAY);
  }
  var chu = String(giaTri).trim();
  var m = chu.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
  return chu.slice(0, 10);
}

function ghiLoi_(ss, loi, chiTiet, bayGio) {
  try {
    var tab = layTab_(ss, CAU_HINH.TAB_LOI, TIEU_DE_LOI);
    tab.appendRow([Utilities.formatDate(bayGio || new Date(), CAU_HINH.MUI_GIO, ISO_GIO), loi, chiTiet]);
    apDinhDang_(tab, CAU_HINH.TAB_LOI);
  } catch (e) {
    // Không ghi được vào Sheet thì vẫn còn nhật ký thực thi của Apps Script.
    console.error('Không ghi được tab Lỗi: ' + e.message + ' | Lỗi gốc: ' + chiTiet);
  }
}

function xoaTrigger_() {
  var dem = 0;
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === CAU_HINH.HAM_TRIGGER) {
      ScriptApp.deleteTrigger(t);
      dem++;
    }
  });
  return dem;
}

function demTrigger_() {
  return ScriptApp.getProjectTriggers().filter(function (t) {
    return t.getHandlerFunction() === CAU_HINH.HAM_TRIGGER;
  }).length;
}

function thongBaoKetQua_(kq) {
  switch (kq.trangThai) {
    case 'da_ghi': return 'Đã ghi tỷ giá ngày ' + kq.ngay + ': 1 USD = ' + dinhDangSo_(kq.tyGia) + ' VND.';
    case 'da_co': return 'Ngày ' + kq.ngay + ' đã có tỷ giá, không ghi thêm.';
    case 'dang_chay': return 'Công cụ đang chạy ở một lần khác, vui lòng thử lại sau 1 phút.';
    case 'thu_ok': return 'Chạy thử: API trả tỷ giá ' + dinhDangSo_(kq.tyGia) + ' (không ghi vào tab Tỷ giá).';
    default: return 'Có lỗi, đã ghi vào tab "Lỗi": ' + kq.loi;
  }
}

/** Trigger chạy ngầm không có giao diện, nên chỉ hiện hộp thông báo khi người dùng bấm menu. */
function baoNeuCoGiaoDien_(thongBao) {
  try {
    SpreadsheetApp.getUi().alert(thongBao);
  } catch (e) {
    console.log(thongBao);
  }
}

/** Rút gọn nội dung phản hồi để ghi vào tab Lỗi (bỏ thẻ HTML, tối đa 300 ký tự). */
function rutGon_(s) {
  s = String(s || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  return s.length > 300 ? s.slice(0, 300) + '…' : s;
}

/** 26005.753081 → "26.005,75" */
function dinhDangSo_(so) {
  var phan = so.toFixed(2).split('.');
  return phan[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + phan[1];
}
