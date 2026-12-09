// Môi trường Apps Script giả lập để chạy Code.gs bằng Node (không cần tài khoản Google).
// Chỉ giả lập đúng những hàm mà Code.gs dùng.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function dinhDangNgay(date, tz, fmt) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    }).formatToParts(date).map((x) => [x.type, x.value]),
  );
  return fmt
    .replace('yyyy', p.year).replace('MM', p.month).replace('dd', p.day)
    .replace('HH', p.hour).replace('mm', p.minute).replace('ss', p.second);
}

class Range {
  constructor(sheet, row, col, numRows, numCols) {
    Object.assign(this, { sheet, row, col, numRows, numCols });
  }
  setValues(values) {
    values.forEach((r, i) => {
      const target = (this.sheet.rows[this.row - 1 + i] ||= []);
      r.forEach((v, j) => { target[this.col - 1 + j] = v; });
    });
    return this;
  }
  setFontWeight() { return this; }
  setNumberFormat(f) {
    this.sheet.formats.push([this.a1 || `R${this.row}C${this.col}:${this.numRows}x${this.numCols}`, f]);
    return this;
  }
  getValues() {
    const out = [];
    for (let i = 0; i < this.numRows; i++) {
      const r = this.sheet.rows[this.row - 1 + i] || [];
      const line = [];
      for (let j = 0; j < this.numCols; j++) {
        const v = r[this.col - 1 + j];
        line.push(v === undefined || v === null ? '' : v);
      }
      out.push(line);
    }
    return out;
  }
  getDisplayValues() {
    const tz = this.sheet.parent.getSpreadsheetTimeZone();
    return this.getValues().map((r) => r.map((v) => (v instanceof Date ? hienThiNgay(v, tz) : String(v))));
  }
}

// Giống Google Sheets: chuỗi dạng ngày ISO được hiểu là ngày giờ theo múi giờ của bảng tính.
const LECH_MUI_GIO = { 'Asia/Ho_Chi_Minh': '+07:00', 'Etc/UTC': 'Z' };
function sheetsDocGiaTri(v, tz) {
  if (typeof v !== 'string') return v;
  const m = v.match(/^(\d{4}-\d{2}-\d{2})(?: (\d{2}:\d{2}:\d{2}))?$/);
  if (!m) return v;
  return new Date(`${m[1]}T${m[2] || '00:00:00'}${LECH_MUI_GIO[tz]}`);
}
function hienThiNgay(d, tz) {
  return dinhDangNgay(d, tz, 'yyyy-MM-dd HH:mm:ss').replace(/ 00:00:00$/, '');
}

class Sheet {
  constructor(name, parent) {
    this.name = name; this.parent = parent; this.rows = []; this.formats = []; this.frozen = 0; this.widths = {};
  }
  getParent() { return this.parent; }
  setColumnWidth(c, w) { this.widths[c] = w; }
  getLastRow() { return this.rows.length; }
  getRange(a, b, c, d) {
    if (typeof a === 'string') { const r = new Range(this, 1, 1, 1, 1); r.a1 = a; return r; }
    return new Range(this, a, b, c || 1, d || 1);
  }
  appendRow(row) {
    // Chép sang mảng của Node để so sánh, và đọc giá trị giống Sheets.
    const tz = this.parent.getSpreadsheetTimeZone();
    this.rows.push(Array.from(row, (v) => sheetsDocGiaTri(v, tz)));
  }
  setFrozenRows(n) { this.frozen = n; }
}

function taoMoiTruong() {
  const sheets = new Map();
  const triggers = [];
  const alerts = [];
  const sleeps = [];
  const fetchCalls = [];
  const state = {
    phanHoi: [],      // hàng đợi phản hồi cho UrlFetchApp.fetch
    coGiaoDien: false, // true = người bấm menu (có hộp thông báo); false = trigger chạy ngầm
    khoaRanh: true,
    muiGioBang: 'Asia/Ho_Chi_Minh', // múi giờ cài trong bảng tính (Tệp → Cài đặt)
  };

  const ss = {
    getSheetByName: (n) => sheets.get(n) || null,
    insertSheet: (n) => { const s = new Sheet(n, ss); sheets.set(n, s); return s; },
    getSpreadsheetTimeZone: () => state.muiGioBang,
  };

  const globals = {
    console: { log() {}, error() {} },
    SpreadsheetApp: {
      getActive: () => ss,
      getUi: () => {
        if (!state.coGiaoDien) throw new Error('Cannot call SpreadsheetApp.getUi() from this context.');
        return { alert: (m) => alerts.push(m) };
      },
    },
    UrlFetchApp: {
      fetch: (url, opts) => {
        fetchCalls.push({ url, opts });
        const next = state.phanHoi.length > 1 ? state.phanHoi.shift() : state.phanHoi[0];
        if (!next) throw new Error('Không có phản hồi giả lập');
        if (next.nem) throw new Error(next.nem);
        return { getResponseCode: () => next.ma, getContentText: () => next.noiDung };
      },
    },
    LockService: {
      getScriptLock: () => ({ tryLock: () => state.khoaRanh, releaseLock: () => {} }),
    },
    Utilities: {
      formatDate: dinhDangNgay,
      sleep: (ms) => sleeps.push(ms),
    },
    ScriptApp: {
      newTrigger: (fn) => {
        const t = { fn, cfg: {} };
        const b = {
          timeBased: () => b,
          everyDays: (n) => { t.cfg.everyDays = n; return b; },
          atHour: (h) => { t.cfg.atHour = h; return b; },
          inTimezone: (z) => { t.cfg.tz = z; return b; },
          create: () => {
            const trig = { getHandlerFunction: () => fn, cfg: t.cfg };
            triggers.push(trig);
            return trig;
          },
        };
        return b;
      },
      getProjectTriggers: () => triggers.slice(),
      deleteTrigger: (t) => { triggers.splice(triggers.indexOf(t), 1); },
    },
  };

  const ctx = vm.createContext(globals);
  const code = fs.readFileSync(path.join(__dirname, '..', 'Code.gs'), 'utf8');
  vm.runInContext(code, ctx, { filename: 'Code.gs' });

  return { ctx, sheets, triggers, alerts, sleeps, fetchCalls, state };
}

const apiOk = (vnd = 26345.5, unix = 1796774552) => ({
  ma: 200,
  noiDung: JSON.stringify({
    result: 'success', base_code: 'USD',
    time_last_update_unix: unix, rates: { USD: 1, VND: vnd },
  }),
});

// Đọc lại một dòng như người xem thấy (ngày giờ theo múi giờ bảng tính, dạng ISO cho dễ so sánh).
function docDong(env, tab) {
  const s = env.sheets.get(tab);
  if (!s) return [];
  return s.rows.slice(1).map((r) => r.map((v) => (v instanceof Date ? hienThiNgay(v, env.state.muiGioBang) : v)));
}

module.exports = { taoMoiTruong, apiOk, docDong };
