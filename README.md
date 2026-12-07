# SeatIn – Check-in & xếp chỗ sự kiện TDTU

Hệ thống check-in sự kiện bằng QR cho sinh viên TDTU. Gồm hai phần chạy riêng:

| Thư mục | Công nghệ | Vai trò |
| --- | --- | --- |
| `backend/` | Node.js, Express, TypeScript | API, lưu dữ liệu, cấp và kiểm tra mã QR, đẩy cập nhật trực tiếp (SSE) |
| `frontend/` | Next.js, React, Tailwind | Giao diện: màn hình QR, trang sinh viên, bảng điều khiển |

Trình duyệt chỉ gọi `/api/...` của frontend; Next.js chuyển tiếp sang backend (`BACKEND_URL`, mặc định `http://localhost:4000`). Vì vậy điện thoại trong mạng LAN chỉ cần biết địa chỉ frontend.

## Chạy thử

```bash
npm run install:all
npm run dev
```

Lệnh trên chạy cả backend (cổng 4000) và frontend (cổng 3000). Có thể chạy riêng từng phần:

```bash
npm --prefix backend run dev
npm --prefix frontend run dev -- -H 0.0.0.0
```

Mở http://localhost:3000. Để quét QR bằng điện thoại thật, mở trang trình chiếu bằng IP mạng LAN của máy (ví dụ `http://192.168.1.10:3000/present`), điện thoại và máy tính cùng wifi.

Cấu hình qua biến môi trường, xem `backend/.env.example` và `frontend/.env.example` (chép thành `.env`).

## Các màn hình

| Đường dẫn | Ai dùng | Nội dung |
| --- | --- | --- |
| `/` | Mọi người | Danh sách sự kiện; admin tạo sự kiện mới tại đây |
| `/present?e=<mã>` | Lễ tân (máy chiếu/TV, cần đăng nhập) | QR chung cỡ lớn, tự đổi mã 30s, số đã vào / tổng |
| `/checkin?e=<mã>` | Sinh viên (điện thoại) | Nhập MSSV + họ tên → khu, hàng, ghế; tự chọn ghế nếu sự kiện cho phép; khóa sau 5 lần sai |
| `/login` | Ban tổ chức | Đăng nhập chung cho admin và lễ tân |
| `/admin?e=<mã>` | Ban tổ chức | Bảng điều khiển của một sự kiện; mục và nút hiện theo vai trò. Sửa thông tin và xóa sự kiện ở mục Cài đặt |
| `/accounts` | Admin | Tạo tài khoản cho admin / lễ tân, đổi tên, đổi quyền, đặt lại mật khẩu, xóa tài khoản |

## Sơ đồ hội trường và phân khu

Mục **Quản lý sơ đồ** có ba chế độ (chỉ admin thấy hai chế độ sau):

- **Vẽ hội trường**: mỗi ô lưới là một ghế. "Tô ghế" kéo qua các ô để thêm ghế vào khu đang chọn (chưa chọn khu thì tạo khu mới), "Xóa ghế" kéo để bỏ, "Kéo xem" để di chuyển và kéo sân khấu, cửa, WC. "Thêm khu nhanh" tạo một hoặc nhiều khu giống nhau từ số hàng và số ghế mỗi hàng (`10` hoặc `6,7,8,9` cho khu bậc thang). Thay đổi ghế nằm trong bản nháp cho tới khi bấm Lưu sơ đồ; có Hoàn tác.
- **Phân khu theo khoa**: tạo nhóm (khoa), chọn nhóm rồi kéo trên sơ đồ để tô ghế dành cho nhóm. Sinh viên thuộc nhóm khi cột "Lớp hoặc khoa" trùng tên nhóm. Mỗi nhóm hiện số ghế đã tô so với số sinh viên. "Xếp tự động" xếp sinh viên chưa có ghế vào ghế của khoa mình.
- Sinh viên tự chọn ghế vẫn giữ nguyên: sinh viên BTC đã xếp ghế check-in là vào thẳng ghế đó; sinh viên chưa có ghế (khi bật "Cho sinh viên tự chọn ghế") chọn trong ghế của khoa mình hoặc ghế chưa tô.

Mã ghế là `Khu-Hàng-Ghế`; hàng và ghế chỉ đếm ô có ghế. Khi sửa sơ đồ, sinh viên, loại ghế và nhóm ghế đi theo chỗ ngồi thật (số ghế có thể đổi, ghi trong Nhật ký); không xóa được ghế đang có người.

Sinh viên mẫu: MSSV `52300123`, họ tên `Nguyễn Văn An` (đã có ghế); MSSV `52300456`, họ tên `Trần Thị Bình` (tự chọn ghế).

## Đăng nhập và phân quyền

Chỉ có một trang đăng nhập: `/login`. Trang chủ và bảng điều khiển đều cần đăng nhập; trang sinh viên (`/checkin`) và màn hình vinh danh (`/honor`) không cần. Màn hình QR (`/present`) cần đăng nhập để sinh viên chỉ lấy được mã khi có mặt ở hội trường.

| Quyền | Được làm |
| --- | --- |
| `admin` | Mọi việc: tạo / sửa / xóa sự kiện, import danh sách, đổi ghế, hủy check-in, sơ đồ, cài đặt, nhật ký, xuất Excel |
| lễ tân | Xem mọi sự kiện, tìm sinh viên và check-in thủ công |

Admin quản lý tài khoản ngay trên giao diện ở trang `/accounts` (nút "Tài khoản BTC" ở trang chủ hoặc thanh bên trái). Hệ thống không cho tự xóa hay tự đổi quyền tài khoản đang dùng, và luôn giữ lại ít nhất một admin.

Lần chạy đầu (chưa có `users.json`) hệ thống tạo 2 tài khoản `admin` và `letan`. Mật khẩu lấy từ `ADMIN_PASSWORD` / `LETAN_PASSWORD` trong `.env`; để trống thì sinh ngẫu nhiên và in ra console đúng một lần, hãy ghi lại. Đổi mật khẩu hoặc đặt lại mật khẩu thì mọi phiên đăng nhập cũ của tài khoản đó hết hiệu lực.

```bash
# doi mat khau (giu nguyen quyen)
npm --prefix backend run user -- admin mat-khau-moi

# them tai khoan le tan / admin
npm --prefix backend run user -- letan2 mat-khau-moi letan "Lễ tân cửa 2"
```

Sai mật khẩu 5 lần thì bị khóa đăng nhập 5 phút.

## Nhiều sự kiện

Mỗi sự kiện có danh sách sinh viên, sơ đồ ghế, lượt check-in, cài đặt và nhật ký riêng; sinh viên của sự kiện này không check-in được vào sự kiện khác. Mã sự kiện (ví dụ `hoi-thao-ai-2027-1jvf`) tạo từ tên và nằm trong mọi đường dẫn.

Tạo sự kiện: đăng nhập admin → trang chủ → "Tạo sự kiện" (tên, hội trường, ngày, giờ, kích thước hội trường, cách xếp ghế) → hệ thống mở mục Import danh sách của sự kiện mới.

## API backend

| Phương thức | Đường dẫn | Mô tả |
| --- | --- | --- |
| POST | `/api/auth/login`, `/api/auth/logout` · GET `/api/auth/me` | Đăng nhập BTC (cookie `btc_session`, 12 giờ) |
| GET | `/api/events` · `/api/events/stream` | Danh sách sự kiện (tóm tắt), bản SSE cập nhật trực tiếp, cần đăng nhập |
| POST | `/api/events` | Tạo sự kiện (admin) |
| PATCH · DELETE | `/api/events/:eid` | Sửa thông tin / xóa sự kiện (admin) |
| GET | `/api/events/:eid/public/state` | Dữ liệu cho sinh viên và màn hình QR (MSSV thay bằng mã ẩn danh, không có tên, email, nhật ký) |
| GET | `/api/events/:eid/state` | Toàn bộ dữ liệu sự kiện, cần đăng nhập |
| GET | `/api/events/:eid/stream?scope=public\|admin` | Server-Sent Events của một sự kiện (`admin` cần đăng nhập) |
| GET | `/api/events/:eid/qr` | Mã QR hiện tại và thời điểm hết hạn, cần đăng nhập (màn hình QR mở trên máy BTC) |
| POST | `/api/events/:eid/checkin` | Sinh viên check-in (`mssv`, `name`, `token`). Sai 5 lần với một MSSV khóa MSSV đó 5 phút; sai 20 lần từ một máy khóa máy đó 10 phút; mỗi máy tự đăng ký tối đa 3 người/giờ |
| POST | `/api/events/:eid/holds`, `.../holds/release`, `.../holds/confirm` | Giữ, trả, xác nhận ghế tự chọn |
| * | `/api/events/:eid/admin/...` | Cần đăng nhập. Lễ tân chỉ gọi được check-in thủ công, còn lại chỉ admin |
| PUT | `.../admin/layout/sections` | Lưu các khu ghế (`sections`, `moves`) |
| PUT | `.../admin/groups`, `.../admin/seat-groups` | Nhóm ghế theo khoa, tô ghế cho nhóm |
| POST | `.../admin/auto-assign` | Xếp sinh viên chưa có ghế vào ghế của khoa |
| POST | `/api/demo/reset` | Xóa hết, tạo lại sự kiện mẫu (admin). Tắt mặc định, chỉ chạy khi `ALLOW_DEMO_RESET=1` |

## Bảo mật và dữ liệu

- Backend mặc định chỉ nghe `127.0.0.1`; người dùng đi qua frontend, không gọi thẳng cổng 4000 được.
- Dữ liệu (`data/state.json`, `users.json`, ảnh, bản sao lưu) chỉ chủ sở hữu đọc được (quyền 600/700). File được ghi nguyên tử và `fsync`.
- File dữ liệu hoặc `users.json` bị hỏng thì backend dừng với thông báo rõ, **không** tự ghi đè bằng dữ liệu mẫu. Khôi phục bằng cách chép một bản trong `backend/data/backups/` về `state.json`.
- Tự sao lưu vào `backend/data/backups/` khi khởi động, tối đa 10 phút một lần khi có thay đổi, và ngay trước khi xóa sự kiện, import danh sách, khôi phục dữ liệu mẫu. Giữ 60 bản mới nhất. Thư mục này nằm cùng máy với dữ liệu: hãy chép ra nơi khác định kỳ.
- Nhật ký mỗi sự kiện giữ tối đa 5000 dòng; mỗi sự kiện nhận tối đa 1000 sinh viên tự đăng ký.
- `SESSION_SECRET` và `QR_SECRET` là giá trị mẫu hoặc ngắn hơn 16 ký tự thì bị bỏ qua, dùng khóa ngẫu nhiên.
- **IP của người dùng:** Next chuyển tiếp `X-Forwarded-For` do client tự đặt, nên backend mặc định không tin header này (`TRUST_PROXY` để trống). Hệ quả: khi chạy trực tiếp `next start`, mọi thiết bị dùng chung một bộ đếm giới hạn theo IP (khóa đăng nhập, giới hạn tự đăng ký, giới hạn nhập sai MSSV). Muốn đếm theo từng thiết bị, đặt reverse proxy (Caddy, nginx) ở phía trước, để nó ghi đè `X-Forwarded-For`, rồi đặt `TRUST_PROXY=loopback`. Reverse proxy này cũng là chỗ bật HTTPS.

## Giới hạn hiện tại

- Dữ liệu tất cả sự kiện lưu trong file `backend/data/state.json` (file cũ một sự kiện tự chuyển sang dạng mới khi khởi động). Thay `load()`/`save()` trong `backend/src/store.ts` bằng MySQL khi lên bản chính thức (bảng `events`, `students`, `checkins` với khóa duy nhất `(event_id, mssv)`, `audit_logs`).
- Cho sự kiện thật: đặt `QR_SECRET` và `SESSION_SECRET` cố định (chuỗi dài, ngẫu nhiên), giữ `ALLOW_DEMO_RESET=0`, giữ `ALLOW_DEMO_BYPASS=0` (mặc định; đặt `1` khi chạy thử link demo), bật "Mã QR đổi liên tục" cho mỗi sự kiện, chạy qua HTTPS và bật `SECURE_COOKIE=1`.
- Chưa có trang quản lý tài khoản; thêm / đổi mật khẩu bằng lệnh `npm --prefix backend run user`.
- Kiểu dữ liệu (`types.ts`, `hall.ts`, `text.ts`) đang có một bản ở mỗi bên; sửa ở một bên thì sửa cả bên kia. `backend/src/domain/layout.ts` (sơ đồ mặc định, chuyển dữ liệu cũ, kiểm tra khu) chỉ có ở backend.
- Chưa hỗ trợ nhiều tầng trong một sơ đồ; tạm vẽ tầng 2 thành các khu riêng phía dưới.
