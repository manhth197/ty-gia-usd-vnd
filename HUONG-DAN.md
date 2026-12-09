# Hướng dẫn dùng công cụ ghi tỷ giá USD → VND

**Công cụ làm gì:** mỗi sáng, trong khoảng 8–9 giờ, công cụ tự lấy tỷ giá 1 USD đổi ra VND và ghi thêm 1 dòng vào file Google Sheet *"Tỷ giá USD-VND hằng ngày"*. Công cụ chạy trên máy chủ của Google, nên không cần mở máy tính hay mở file.

## 1. Xem kết quả ở đâu

- Mở file Google Sheet, chọn tab **Tỷ giá** ở góc dưới bên trái. Mỗi ngày có 1 dòng, dòng mới nhất nằm cuối cùng:
  **Ngày** | **1 USD = ? VND** | giờ trang tỷ giá cập nhật | giờ công cụ ghi.
- Tab **Lỗi** chỉ có dòng khi công cụ không lấy được tỷ giá.

## 2. Bật, tắt công cụ

Cần quyền **chỉnh sửa** file. Trên thanh menu, bấm **Tỷ giá USD** (nằm ngay sau chữ "Trợ giúp"), rồi chọn:

| Mục | Dùng khi |
|---|---|
| **Bật tự động (mỗi ngày)** | Muốn công cụ tự chạy mỗi sáng. Bấm xong, công cụ ghi luôn tỷ giá hôm nay. |
| **Tắt tự động** | Muốn dừng. Dữ liệu cũ vẫn giữ nguyên. |
| **Xem trạng thái** | Muốn biết công cụ đang bật hay tắt, ngày ghi gần nhất, có bao nhiêu lỗi. |
| **Ghi tỷ giá hôm nay ngay** | Cần số liệu ngay. Bấm nhiều lần cũng không bị trùng dòng. |

**Lần đầu bấm menu**, Google hiện bảng xin quyền. Bấm **Tiếp tục** → chọn tài khoản của mình → nếu thấy cảnh báo thì bấm **Nâng cao** → **Đi tới …** → tick **Chọn tất cả** → **Tiếp tục**. Mỗi người chỉ làm 1 lần.

Không thấy menu **Tỷ giá USD**: bấm nút tải lại trang (⟳) của trình duyệt, đợi vài giây.

## 3. Khi có lỗi thì làm gì

1. Mở tab **Lỗi**, xem dòng cuối cùng: thời gian và nội dung lỗi.
2. Lỗi thường do mạng hoặc trang tỷ giá tạm trục trặc; công cụ đã tự thử lại 3 lần. Đợi 15–30 phút rồi bấm **Tỷ giá USD → Ghi tỷ giá hôm nay ngay**.
3. Nếu vẫn lỗi, hoặc tab **Tỷ giá** thiếu từ 2 ngày liền trở lên: chụp màn hình tab **Lỗi** và gửi cho người phụ trách IT.
4. Ngày bị thiếu sẽ không tự ghi bù, vì trang tỷ giá chỉ cho tỷ giá của hiện tại.

## Lưu ý

- Không đổi tên 2 tab **Tỷ giá** và **Lỗi**; không sửa hay xóa cột **Ngày**.
- Đây là tỷ giá tham khảo quốc tế (nguồn open.er-api.com), không phải tỷ giá mua, bán của ngân hàng.
