# Theo dõi thuế

Web theo dõi hóa đơn bán ra, mua vào, VAT phải nộp từng quý, từng tháng và thuế đã nộp. Chạy ngay trong trình duyệt, đưa lên GitHub Pages là dùng được.

## Đưa lên GitHub

1. Tạo repository mới trên github.com (gói miễn phí cần để **Public** mới bật được Pages).
2. Bấm **Add file → Upload files**, kéo tất cả file trong thư mục này vào, rồi bấm **Commit changes**. File `index.html` phải nằm ngay ngoài cùng.
3. Vào **Settings → Pages**. Ở **Source** chọn *Deploy from a branch*, chọn nhánh `main`, thư mục `/ (root)`, rồi **Save**.
4. Đợi vài phút, link web hiện ở đầu trang Pages.

## Bắt đầu dùng

1. **Cài đặt**: nhập tên đơn vị, chọn khai thuế theo quý hay tháng, nhập VAT còn được khấu trừ đầu năm nếu có.
2. **Nhập file**: kéo file tải từ trang hóa đơn điện tử vào. Một file có cả sheet bán ra và mua vào cũng được.
3. **Thuế đã nộp**: bấm Thêm dòng để ghi từng khoản đã nộp.
4. **Tải Excel cả năm** ở cuối menu.

## Dữ liệu nằm ở đâu

- Dữ liệu chỉ lưu trong trình duyệt trên máy đang dùng. Người khác mở link sẽ thấy web trống.
- Xóa dữ liệu duyệt web là mất sổ. Hãy bấm **Sao lưu dữ liệu** thường xuyên và cất file ở nơi an toàn.
- **Không tải file sao lưu hay bảng kê lên GitHub.** File `.gitignore` chỉ chặn khi dùng lệnh git, không chặn khi kéo thả trên trang web GitHub.
- Mỗi repository là một sổ riêng. Đổi tên repository sẽ thành sổ trống, nên sao lưu trước rồi khôi phục lại.

## Dòng nào được kê khai

- Có cột **PHÂN LOẠI**: không kê khai các dòng `BỎ`, `KKKNT`, `Lãi NH`, `Thay thế tháng …`, `Đc kỳ trước …`, và `Trả lại hàng bán` ở sheet mua. Dòng có chữ `KK` và dòng để trống thì kê khai.
- Không có cột PHÂN LOẠI: bỏ hóa đơn đã bị thay thế hoặc hủy. Hóa đơn thay thế, điều chỉnh vẫn kê khai nhưng được nhắc kiểm tra kỳ.
- Đổi từng dòng ở cột **Kê khai** trong bảng.

## Cách tính

- **Phải nộp** của mỗi kỳ = VAT đầu ra − VAT đầu vào được khấu trừ − phần còn khấu trừ từ kỳ trước. Nếu âm thì kỳ đó nộp 0 và phần âm chuyển sang kỳ sau.
- Hóa đơn tính vào **tháng kê khai**, mặc định là tháng trên hóa đơn và sửa được trong bảng.
- Tổng phải nộp theo tháng và theo quý có thể khác nhau, vì phần khấu trừ được chuyển theo từng kỳ. Số chính thức là bảng đúng với kỳ khai đã chọn trong Cài đặt.

Số liệu dùng để theo dõi nội bộ. Hãy đối chiếu với tờ khai trước khi nộp thuế.

`xlsx.full.min.js` là thư viện SheetJS 0.18.5, giấy phép Apache 2.0.
