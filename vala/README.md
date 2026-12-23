# VALA – theo dõi thuế GTGT nhiều công ty

Web 1 file (`index.html`), chạy trên Chrome/Edge, không cần mạng.

- Tổng quan nhiều khách hàng (khai tháng + khai quý), hạn nộp, trạng thái từng kỳ
- Danh mục khách hàng (`DANH MUC KHACH HANG.xlsx` ở thư mục gốc)
- Mỗi khách hàng 1 thư mục, sổ thuế `SO THUE <năm>.xlsx` (Bán ra, Mua vào, Thuế đã nộp, Bảng tổng)
- Nhập hóa đơn từ file HĐĐT / AMIS / Google Sheet, nhiều file, thư mục tháng; trùng tự bỏ qua
- Lưu vào thư mục trên máy hoặc trong trình duyệt

Mở web phải nhập mật khẩu số. Đây chỉ là khóa màn hình trên trình duyệt; dữ liệu không nằm trong web mà nằm trên máy người dùng.

Mã nguồn ở `src/`; chạy `python3 src/build.py` để ghép thành 1 file.
