# Ghi chú về việc dùng công cụ AI

Em dùng **Claude Code** (trợ lý lập trình AI chạy trong terminal) ở các bước sau:

1. **Phân tích đề và chọn cách làm:** chọn Google Apps Script gắn vào Sheet (không cần máy chủ riêng); chống trùng bằng cách kiểm tra ngày theo giờ Việt Nam kèm khóa LockService; API lỗi thì thử lại 3 lần rồi ghi tab "Lỗi".
2. **Viết code và test:** Claude Code viết `Code.gs` và bộ test giả lập môi trường Apps Script bằng Node (17 test: chạy 2 lần trong ngày, qua nửa đêm, bảng tính khác múi giờ, API lỗi 500/404, mất mạng, dữ liệu hỏng, bật/tắt trigger).
3. **Chạy thật và sửa lỗi:** khi chạy trên Google Sheet thật, cột ngày bị Sheets tự đổi kiểu (chuỗi `09/12/2026` được hiểu theo ngôn ngữ của bảng tính). Đã sửa sang ghi ngày dạng ISO rồi định dạng hiển thị kiểu Việt Nam, và thêm test cho trường hợp này.
4. **Soạn hướng dẫn:** Claude Code soạn nháp; từng bước trong hướng dẫn được làm lại trên Sheet bằng menu để kiểm tra.

Mọi kết quả AI tạo ra đều được kiểm tra bằng test tự động và chạy thật trên Google Sheet trước khi nộp.
