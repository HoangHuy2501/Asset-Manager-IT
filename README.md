# BE Base Reusable — SQL Server thuần, không ORM

## Chạy API qua ngrok

Giữ cấu hình SQL Server và `PORT` hiện tại trong `.env`. Thêm `NGROK_AUTHTOKEN` lấy từ [ngrok Dashboard](https://dashboard.ngrok.com/get-started/your-authtoken). Nếu đã có tên miền trong tài khoản ngrok, đặt thêm `NGROK_DOMAIN` (chỉ tên miền, không có `https://`) để dùng đúng link đó.

```bash
npm install
npm run start:public
```

Sau khi API kết nối được SQL Server, terminal sẽ in `Public: https://...`. Dùng link đó kèm `/api/dashboard` để gọi API từ bên ngoài. Route này hiện không yêu cầu đăng nhập. Giữ terminal mở khi cần chia sẻ; nhấn `Ctrl+C` để đóng tunnel. Chạy `npm run dev` nếu chỉ cần API local.

Các module nằm trong `src/modules`. Router nằm trong `src/routes`.

## Swagger UI

Sau khi cấu hình SQL Server trong `.env`, chạy `npm install` rồi chọn một cách khởi động.

- `npm run dev` chạy local tại [Swagger UI](http://localhost:3000/api-docs/) (thay 3000 nếu đổi PORT).
- `npm start` mở thêm tunnel ngrok với NGROK_AUTHTOKEN. Terminal in cả hai link Swagger. Các API hiện tại có thể được gọi công khai qua tunnel.

Mở `/api-docs`, chọn endpoint rồi bấm **Try it out → Execute**. Swagger gọi API trên cùng host.
Cập nhật [src/config/swagger/openapi.yaml](src/config/swagger/openapi.yaml) khi thay đổi route.
Có thể tải đặc tả tại `/api-docs/openapi.yaml`.

## Xác thực nhân viên

Cấu hình SQL Server trong `.env`. Tạo khóa riêng bằng lệnh sau và lưu kết quả vào `JWT_SECRET` (tối thiểu 32 ký tự). Giữ khóa ổn định giữa các lần chạy.

```bash
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

### Mật khẩu và tài khoản IT

Đăng ký lưu trực tiếp mật khẩu trong asm_users.pass. Đăng nhập so sánh chính xác mật khẩu, kể cả chữ hoa và khoảng trắng. Người có quyền đọc bảng hoặc bản sao lưu có thể xem mật khẩu. Chỉ dùng dữ liệu thử nghiệm, tránh dùng mật khẩu thật.

Tài khoản IT đầu tiên cần thuộc DO0005 và active = 1. Quản trị viên cần đặt lại mật khẩu đã lưu theo bcrypt hoặc AES trước khi đăng nhập. Các tiền tố $2a$, $2b$, $2y$ và asm:v1: dành riêng cho dữ liệu cũ.

### Thử trong Swagger

1. Gọi `POST /api/auth/login` bằng `user_no` và `pass`. Dán riêng `data.token` vào **Authorize**.
2. Gọi `GET /api/auth/me` để kiểm tra mã, tên nhân viên và phòng ban.
3. Gọi `POST /api/auth/register` với mã nhân viên mới và mật khẩu (tối đa 72 byte). Server kiểm tra phòng ban hiện tại của người tạo từ `bas_emp`. Chỉ IT (`DO0005`) được tạo. Tài khoản mới hoạt động ngay.
4. Gọi `POST /api/auth/logout`. Gọi lại `/me` bằng token cũ sẽ nhận 401. Xóa token cũ trong **Authorize**.

JWT có hạn 365 ngày. Logout thay đổi `asm_users.updated_at` để thu hồi toàn bộ phiên của tài khoản. Các cập nhật khác làm thay đổi cột này cũng thu hồi phiên. Giữ trigger cập nhật thời gian của bảng. Các API nghiệp vụ cũ giữ nguyên quyền truy cập.

Chạy `npm test` để kiểm tra luồng Auth với repository giả lập.

## Quyền trong GET /api/auth/me

JWT chứa user_no, dept_no và các trường chuẩn iss, iat, exp, jti. jti dùng để đối chiếu phiên với updated_at. Sau khi triển khai cần đăng nhập lại. Middleware kiểm tra asm_users theo khóa chính, không JOIN. Chỉ /me tải hồ sơ và permissions theo phòng ban hiện tại, sắp theo sort_order. Phòng chưa cấp quyền nhận mảng rỗng. Gọi lại /me để cập nhật quyền. Đăng ký kiểm tra phòng IT trực tiếp từ bas_emp.
