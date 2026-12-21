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

## Nhiều công ty

- Mỗi công ty là một sổ riêng, chọn ở ô **Công ty** trên menu.
- Khi nhập file, web nhận ra công ty theo mã số thuế trong file và tự tạo nếu chưa có.
- Trang **Các công ty** cho xem từng công ty phải nộp bao nhiêu theo năm, tháng hoặc quý. Mỗi công ty tính riêng, không bù trừ cho nhau.

## Dữ liệu nằm ở đâu

- Dữ liệu chỉ lưu trong trình duyệt trên máy đang dùng. Người khác mở link sẽ thấy web trống.
- Xóa dữ liệu duyệt web là mất sổ. Hãy bấm **Sao lưu dữ liệu** thường xuyên và cất file ở nơi an toàn.
- **Không tải file sao lưu hay bảng kê lên GitHub.** File `.gitignore` chỉ chặn khi dùng lệnh git, không chặn khi kéo thả trên trang web GitHub.
- Mỗi repository là một sổ riêng. Đổi tên repository sẽ thành sổ trống, nên sao lưu trước rồi khôi phục lại.

## Xóa file đã nhập

Vào **Nhập file**, kéo xuống **File đã nhập**, bấm **Xóa** ở file cần bỏ. Mọi dòng lấy từ file đó sẽ bị xóa, file khác giữ nguyên.

## Dòng nào được kê khai

- Có cột **PHÂN LOẠI**: không kê khai các dòng `BỎ`, `KKKNT`, `Lãi NH`, `Thay thế tháng …`, `Đc kỳ trước …`, và `Trả lại hàng bán` ở sheet mua. Dòng có chữ `KK` và dòng để trống thì kê khai.
- Không có cột PHÂN LOẠI: bỏ hóa đơn đã bị thay thế hoặc hủy. Hóa đơn thay thế, điều chỉnh vẫn kê khai nhưng được nhắc kiểm tra kỳ.
- Đổi từng dòng ở cột **Kê khai** trong bảng. Chọn **Trả lại** cho hóa đơn trả hàng do bên kia xuất: hóa đơn mua vào loại này được trừ vào VAT bán ra, hóa đơn bán ra loại này được trừ vào VAT mua vào.

## Cách tính

- **Phải nộp** của mỗi kỳ = VAT đầu ra − VAT đầu vào được khấu trừ − phần còn khấu trừ từ kỳ trước. Nếu âm thì kỳ đó nộp 0 và phần âm chuyển sang kỳ sau.
- Kỳ nào có file **tờ khai 01/GTGT** thì lấy số trên tờ khai, kể cả khấu trừ kỳ trước [22] và chuyển kỳ sau [43]. Kỳ chưa có tờ khai thì tính từ hóa đơn. Thiếu dữ liệu các kỳ trước thì web báo số tạm tính.
- Hóa đơn tính vào **tháng kê khai**: theo ngày hạch toán nếu file có cột này, không thì theo ngày hóa đơn. Sửa được trong bảng.
- Công ty khai theo tháng thì số quý là cộng của 3 tháng. Công ty khai theo quý thì bảng tháng chỉ để tham khảo.

Số liệu dùng để theo dõi nội bộ. Hãy đối chiếu với tờ khai trước khi nộp thuế.

`xlsx.full.min.js` là thư viện SheetJS 0.18.5, giấy phép Apache 2.0.
