// Chạy: node --test test/code.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { taoMoiTruong, apiOk, docDong } = require('./gia-lap');

// 09/12/2026 10:00 giờ VN
const SANG_9_12 = new Date('2026-12-09T03:00:00Z');

const dongDuLieu = docDong;

test('lần đầu: tạo tab, ghi 1 dòng đúng ngày giờ VN và đúng tỷ giá', () => {
  const env = taoMoiTruong();
  env.state.phanHoi = [apiOk(26345.5, 1796774552)];

  const kq = env.ctx.chayGhiTyGia_({ bayGio: SANG_9_12 });

  assert.equal(kq.trangThai, 'da_ghi');
  const tyGia = env.sheets.get('Tỷ giá');
  assert.deepEqual(tyGia.rows[0], ['Ngày', '1 USD = ? VND', 'API cập nhật lúc (giờ VN)', 'Ghi lúc']);
  assert.deepEqual(dongDuLieu(env, 'Tỷ giá'), [
    ['2026-12-09', 26345.5, '2026-12-09 07:02:32', '2026-12-09 10:00:00'],
  ]);
  assert.equal(env.fetchCalls[0].opts.muteHttpExceptions, true);
});

test('chạy 2 lần trong cùng một ngày: không trùng dòng, lần 2 không gọi API', () => {
  const env = taoMoiTruong();
  env.state.phanHoi = [apiOk()];

  env.ctx.chayGhiTyGia_({ bayGio: SANG_9_12 });
  const kq2 = env.ctx.chayGhiTyGia_({ bayGio: new Date('2026-12-09T15:30:00Z') }); // 22:30 VN

  assert.equal(kq2.trangThai, 'da_co');
  assert.equal(dongDuLieu(env, 'Tỷ giá').length, 1);
  assert.equal(env.fetchCalls.length, 1);
});

test('ngày được tính theo giờ Việt Nam, không theo giờ UTC', () => {
  const env = taoMoiTruong();
  env.state.phanHoi = [apiOk()];

  // 18:30 UTC ngày 09/12 = 01:30 sáng 10/12 giờ VN
  env.ctx.chayGhiTyGia_({ bayGio: SANG_9_12 });
  const kq = env.ctx.chayGhiTyGia_({ bayGio: new Date('2026-12-09T18:30:00Z') });

  assert.equal(kq.trangThai, 'da_ghi');
  assert.deepEqual(dongDuLieu(env, 'Tỷ giá').map((r) => r[0]), ['2026-12-09', '2026-12-10']);
});

test('API trả HTTP 500: thử lại 3 lần, ghi tab Lỗi, không ghi tab Tỷ giá', () => {
  const env = taoMoiTruong();
  env.state.phanHoi = [{ ma: 500, noiDung: '<html><h1>Internal Server Error</h1></html>' }];

  const kq = env.ctx.chayGhiTyGia_({ bayGio: SANG_9_12 });

  assert.equal(kq.trangThai, 'loi');
  assert.equal(env.fetchCalls.length, 3);
  assert.equal(env.sleeps.length, 2);
  assert.equal(dongDuLieu(env, 'Tỷ giá').length, 0);
  const loi = dongDuLieu(env, 'Lỗi');
  assert.equal(loi.length, 1);
  assert.equal(loi[0][0], '2026-12-09 10:00:00');
  assert.match(loi[0][1], /Không lấy được tỷ giá ngày 09\/12\/2026/);
  assert.match(loi[0][2], /HTTP 500: Internal Server Error/);
});

test('mất mạng (fetch ném lỗi): ghi tab Lỗi', () => {
  const env = taoMoiTruong();
  env.state.phanHoi = [{ nem: 'Address unavailable: https://open.er-api.com' }];

  const kq = env.ctx.chayGhiTyGia_({ bayGio: SANG_9_12 });

  assert.equal(kq.trangThai, 'loi');
  assert.match(dongDuLieu(env, 'Lỗi')[0][2], /Không kết nối được tới API: Address unavailable/);
});

test('API trả result=error: ghi tab Lỗi kèm loại lỗi', () => {
  const env = taoMoiTruong();
  env.state.phanHoi = [{ ma: 200, noiDung: JSON.stringify({ result: 'error', 'error-type': 'unsupported-code' }) }];

  env.ctx.chayGhiTyGia_({ bayGio: SANG_9_12 });

  assert.match(dongDuLieu(env, 'Lỗi')[0][2], /API báo lỗi: unsupported-code/);
});

test('dữ liệu không phải JSON hoặc thiếu VND: ghi tab Lỗi', () => {
  const env = taoMoiTruong();
  env.state.phanHoi = [{ ma: 200, noiDung: 'not json' }];
  env.ctx.chayGhiTyGia_({ bayGio: SANG_9_12, soLanThu: 1 });

  env.state.phanHoi = [{ ma: 200, noiDung: JSON.stringify({ result: 'success', rates: { USD: 1 } }) }];
  env.ctx.chayGhiTyGia_({ bayGio: SANG_9_12, soLanThu: 1 });

  const loi = dongDuLieu(env, 'Lỗi');
  assert.equal(loi.length, 2);
  assert.match(loi[0][2], /không phải JSON/);
  assert.match(loi[1][2], /Không có tỷ giá VND hợp lệ/);
  assert.equal(dongDuLieu(env, 'Tỷ giá').length, 0);
});

test('lỗi tạm thời rồi thành công: vẫn ghi tỷ giá, không ghi lỗi', () => {
  const env = taoMoiTruong();
  env.state.phanHoi = [{ ma: 503, noiDung: 'busy' }, apiOk(26400)];

  const kq = env.ctx.chayGhiTyGia_({ bayGio: SANG_9_12 });

  assert.equal(kq.trangThai, 'da_ghi');
  assert.equal(kq.tyGia, 26400);
  assert.equal(dongDuLieu(env, 'Lỗi').length, 0);
});

test('một lần chạy khác đang giữ khóa: dừng, không gọi API, không ghi gì', () => {
  const env = taoMoiTruong();
  env.state.khoaRanh = false;
  env.state.phanHoi = [apiOk()];

  const kq = env.ctx.chayGhiTyGia_({ bayGio: SANG_9_12 });

  assert.equal(kq.trangThai, 'dang_chay');
  assert.equal(env.fetchCalls.length, 0);
});

test('bật tự động 2 lần vẫn chỉ có 1 trigger, chạy 8 giờ sáng giờ VN; tắt thì hết trigger', () => {
  const env = taoMoiTruong();
  env.state.coGiaoDien = true;
  env.state.phanHoi = [apiOk()];

  env.ctx.batTuDong();
  env.ctx.batTuDong();
  assert.equal(env.triggers.length, 1);
  assert.equal(env.triggers[0].getHandlerFunction(), 'ghiTyGiaHomNay');
  assert.deepEqual({ ...env.triggers[0].cfg }, { everyDays: 1, atHour: 8, tz: 'Asia/Ho_Chi_Minh' });
  // Bật 2 lần trong cùng ngày cũng chỉ ghi 1 dòng.
  assert.equal(dongDuLieu(env, 'Tỷ giá').length, 1);
  assert.match(env.alerts[0], /Đã BẬT tự động/);

  env.ctx.tatTuDong();
  assert.equal(env.triggers.length, 0);
  assert.match(env.alerts.at(-1), /Đã TẮT tự động/);
});

test('trigger chạy ngầm (không có giao diện) không bị lỗi vì hộp thông báo', () => {
  const env = taoMoiTruong();
  env.state.coGiaoDien = false;
  env.state.phanHoi = [apiOk()];

  const kq = env.ctx.ghiTyGiaHomNay({ triggerUid: '123' }); // trigger truyền đối tượng sự kiện
  assert.equal(kq.trangThai, 'da_ghi');
});

test('chạy thử lỗi: ghi tab Lỗi có nhãn [Chạy thử], không đụng tab Tỷ giá', () => {
  const env = taoMoiTruong();
  env.state.coGiaoDien = true;
  env.state.phanHoi = [{ ma: 404, noiDung: '<html><title>404 Not Found</title></html>' }];

  const kq = env.ctx.chayThuLoi();

  assert.equal(kq.trangThai, 'loi');
  assert.match(env.fetchCalls[0].url, /KHONG_TON_TAI/);
  const loi = dongDuLieu(env, 'Lỗi');
  assert.match(loi[0][1], /^\[Chạy thử\] /);
  assert.match(loi[0][2], /HTTP 404: 404 Not Found/);
  assert.equal(dongDuLieu(env, 'Tỷ giá').length, 0);
});

test('dữ liệu thật của API (lưu ngày 09/12/2026): đọc đúng tỷ giá VND', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const noiDung = fs.readFileSync(path.join(__dirname, 'mau-api-that.json'), 'utf8');
  const vnd = JSON.parse(noiDung).rates.VND;
  const env = taoMoiTruong();
  env.state.phanHoi = [{ ma: 200, noiDung }];

  const kq = env.ctx.chayGhiTyGia_({ bayGio: SANG_9_12 });

  assert.equal(kq.trangThai, 'da_ghi');
  assert.equal(dongDuLieu(env, 'Tỷ giá')[0][1], vnd);
});

test('bảng tính đặt múi giờ khác (UTC) vẫn không trùng dòng', () => {
  const env = taoMoiTruong();
  env.state.muiGioBang = 'Etc/UTC';
  env.state.phanHoi = [apiOk()];

  env.ctx.chayGhiTyGia_({ bayGio: SANG_9_12 });
  const kq = env.ctx.chayGhiTyGia_({ bayGio: new Date('2026-12-09T16:59:00Z') }); // 23:59 VN

  assert.equal(kq.trangThai, 'da_co');
  assert.equal(dongDuLieu(env, 'Tỷ giá').length, 1);
});

test('dòng nhân viên tự gõ tay dạng 09/12/2026 cũng được tính là đã có', () => {
  const env = taoMoiTruong();
  env.state.phanHoi = [apiOk()];
  const tab = env.ctx.layTab_(env.ctx.SpreadsheetApp.getActive(), 'Tỷ giá', ['Ngày', 'x', 'y', 'z']);
  tab.rows.push(['09/12/2026', 26000, '', '']);

  const kq = env.ctx.chayGhiTyGia_({ bayGio: SANG_9_12 });

  assert.equal(kq.trangThai, 'da_co');
  assert.equal(env.fetchCalls.length, 0);
});

test('tạo tab: định dạng ngày kiểu Việt Nam và độ rộng cột', () => {
  const env = taoMoiTruong();
  env.state.phanHoi = [apiOk()];
  env.ctx.chayGhiTyGia_({ bayGio: SANG_9_12 });

  const tab = env.sheets.get('Tỷ giá');
  // Định dạng được đặt lại sau khi ghi, phủ đúng dòng dữ liệu vừa ghi.
  assert.deepEqual(tab.formats.slice(-3), [
    ['R2C1:1x1', 'dd/mm/yyyy'], ['R2C2:1x1', '#,##0.00'], ['R2C3:1x2', 'dd/mm/yyyy hh:mm:ss'],
  ]);
  const loi = taoMoiTruong();
  loi.state.phanHoi = [{ ma: 500, noiDung: 'x' }];
  loi.ctx.chayGhiTyGia_({ bayGio: SANG_9_12, soLanThu: 1 });
  assert.deepEqual(loi.sheets.get('Lỗi').formats.at(-1), ['R2C1:1x1', 'dd/mm/yyyy hh:mm:ss']);
  assert.equal(tab.frozen, 1);
  assert.equal(tab.widths[3], 200);
});

test('thông báo hiển thị số kiểu Việt Nam', () => {
  const env = taoMoiTruong();
  assert.equal(env.ctx.dinhDangSo_(26005.753081), '26.005,75');
  assert.equal(env.ctx.dinhDangSo_(999.5), '999,50');
  assert.equal(
    env.ctx.thongBaoKetQua_({ trangThai: 'da_ghi', ngay: '09/12/2026', tyGia: 26005.753081 }),
    'Đã ghi tỷ giá ngày 09/12/2026: 1 USD = 26.005,75 VND.',
  );
});
