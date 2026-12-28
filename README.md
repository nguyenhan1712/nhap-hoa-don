# Nhập hóa đơn và sao kê

Trang web chạy ngay trên trình duyệt: thả hóa đơn điện tử (PDF/XML) để lập bảng kê hóa đơn đầu vào, thả sao kê ngân hàng (kể cả bản scan) để tách giao dịch, rồi lưu ra Excel.
Mọi file được đọc trên máy người dùng, không gửi lên máy chủ nào.

## Đưa lên GitHub Pages (làm một lần)

1. Đăng nhập https://github.com, bấm **New** (tạo repository mới).
   - Repository name: `nhap-hoa-don`
   - Chọn **Public** (tài khoản GitHub miễn phí chỉ bật Pages được cho repo Public).
   - Bấm **Create repository**.
2. Ở trang repo vừa tạo, bấm dòng chữ **uploading an existing file**.
3. Mở thư mục `nhap-hoa-don` đã giải nén, bôi đen **tất cả** file và thư mục bên trong
   (`index.html`, `hoadon.js`, `saoke.js`, `xuat.js`, `README.md`, thư mục `lib`, thư mục `lang`)
   rồi kéo thả vào trang GitHub. Chờ tải xong, bấm **Commit changes**.
4. Vào **Settings** → **Pages** (menu bên trái).
   - Source: **Deploy from a branch**
   - Branch: **main**, thư mục **/ (root)** → bấm **Save**.
5. Chờ 1–2 phút, tải lại trang Settings → Pages: GitHub hiện link dạng
   `https://<tên-tài-khoản>.github.io/nhap-hoa-don/`. Mở link đó là dùng được, không cần đăng nhập gì.

## Cập nhật bản mới

Vào repo trên GitHub → **Add file** → **Upload files** → kéo thả các file mới (ghi đè file cũ) → **Commit changes**. Sau 1–2 phút link sẽ chạy bản mới.

## Lưu ý

- Repo Public nghĩa là ai có link cũng mở được trang và xem được mã nguồn. Hóa đơn, sao kê và bảng kê của bạn **không** nằm trong repo và không bị gửi đi đâu.
- Nên dùng Chrome hoặc Edge: khi bấm tải Excel sẽ hiện hộp **Lưu thành** để chọn thư mục. Trình duyệt khác tải vào thư mục Tải về.
- Bảng kê đang làm được nhớ trong trình duyệt của máy đó. File Excel tải về mới là bản chính – nhớ lưu thường xuyên.
- Nếu mạng công ty chặn trang `github.io`, cần nhờ bộ phận IT mở.
