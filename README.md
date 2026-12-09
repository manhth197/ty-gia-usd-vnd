# Ghi tỷ giá USD → VND hằng ngày vào Google Sheet

Công cụ Google Apps Script gắn vào một Google Sheet: mỗi ngày tự lấy tỷ giá USD → VND từ API công khai [open.er-api.com](https://open.er-api.com/v6/latest/USD) và ghi 1 dòng vào tab **Tỷ giá**. Bài thực hành vị trí Chuyên viên Tự động hóa và kết nối dữ liệu.

| Yêu cầu | Cách đáp ứng |
|---|---|
| Tự động chạy mỗi ngày 1 lần | Trigger theo thời gian `everyDays(1).atHour(8)` múi giờ `Asia/Ho_Chi_Minh`. API cập nhật khoảng 07:00 giờ VN, nên chạy lúc 8–9 giờ là lấy được số mới. |
| Chạy 2 lần trong ngày không trùng dòng | Trước khi ghi, kiểm tra cột **Ngày** đã có ngày hôm nay (theo giờ VN) chưa. `LockService` chặn 2 lần chạy cùng lúc (trigger và người bấm menu trùng thời điểm). |
| API lỗi thì ghi tab "Lỗi" | Mất mạng, mã HTTP khác 200, dữ liệu không phải JSON, `result` khác `success`, thiếu hoặc sai tỷ giá VND: thử lại 3 lần (cách nhau 5 giây), vẫn lỗi thì ghi thời gian, mô tả và chi tiết vào tab **Lỗi**. |
| Hướng dẫn cho nhân viên | [HUONG-DAN.md](HUONG-DAN.md). Trên Sheet có menu **Tỷ giá USD** để bật, tắt, ghi ngay, xem trạng thái mà không cần mở code. |
| Ghi chú dùng AI | [GHI-CHU-AI.md](GHI-CHU-AI.md) |

## Cấu trúc

```
Code.gs            Toàn bộ script (dán vào Apps Script của Sheet)
HUONG-DAN.md       Hướng dẫn 1 trang cho nhân viên
GHI-CHU-AI.md      Ghi chú dùng Claude Code
test/gia-lap.js    Môi trường Apps Script giả lập (SpreadsheetApp, UrlFetchApp, LockService, ScriptApp, Utilities)
test/code.test.js  17 test chạy bằng Node
test/mau-api-that.json  Phản hồi thật của API ngày 09/12/2026, dùng trong test
```

## Cài đặt

1. Tạo Google Sheet mới → **Tiện ích mở rộng → Apps Script**.
2. Xóa code mẫu, dán toàn bộ `Code.gs`, bấm Lưu.
3. Tải lại Sheet → menu **Tỷ giá USD → Bật tự động (mỗi ngày)** → cấp quyền (lần đầu).

Script dùng `@OnlyCurrentDoc`, nên chỉ xin quyền với đúng bảng tính đang gắn, cộng quyền gọi API bên ngoài và quyền chạy theo lịch.

## Chạy test

```
node --test test/code.test.js
```

Cần Node 18 trở lên, không cần cài thêm gói nào. Test nạp `Code.gs` vào một `vm` context có các dịch vụ Apps Script giả lập, trong đó `appendRow` đọc chuỗi ngày ISO thành ngày giờ giống Google Sheets.

## Một số quyết định

- **Apps Script thay vì Python:** chạy trên hạ tầng Google, không cần máy chủ hay máy tính bật; nhân viên bật/tắt ngay trong Sheet.
- **Ngày ghi dạng ISO (`2026-12-09`), hiển thị `dd/mm/yyyy`:** chuỗi `09/12/2026` bị Sheets hiểu theo ngôn ngữ của bảng tính (bảng tính tiếng Anh sẽ đọc thành 12/09). Ghi ISO thì Sheets luôn hiểu đúng; định dạng hiển thị được đặt lại sau mỗi lần ghi vì `appendRow` tự đổi định dạng ô.
- **So sánh ngày theo múi giờ của bảng tính:** ô ngày đọc ra là 00:00 theo múi giờ cài trong Sheet, nên được quy đổi bằng `getSpreadsheetTimeZone()` trước khi so với ngày hôm nay theo giờ VN.
- **Không ghi bù ngày thiếu:** API miễn phí chỉ trả tỷ giá hiện tại; ngày nào lỗi thì có dòng trong tab **Lỗi** để người phụ trách biết.

## Giới hạn

- Tỷ giá tham khảo quốc tế, không phải tỷ giá mua/bán của ngân hàng.
- Trigger chạy bằng tài khoản Google của người bấm **Bật tự động**; người đó rời công ty thì cần người khác bật lại.
