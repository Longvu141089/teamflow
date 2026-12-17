# TeamFlow: hướng dẫn cài đặt (khoảng 15–20 phút)

TeamFlow là ứng dụng web quản lý dự án, task, giờ công và nhân sự cho nhóm tối đa khoảng 20 người. Có giao diện tiếng Việt và tiếng Anh.

**Cách hoạt động:** trang web nằm trên Netlify (miễn phí). Tài khoản đăng nhập và dữ liệu nằm trên Firebase của Google (gói Spark, miễn phí). Không cần máy chủ riêng, không cần cài phần mềm lên máy.

## Trong thư mục này có gì

| Tệp / thư mục | Dùng để |
|---|---|
| `public/` | Toàn bộ trang web. Đây là thư mục anh sẽ kéo thả lên Netlify. |
| `public/firebase-config.js` | Nơi dán cấu hình Firebase (bước 3). |
| `firestore.rules` | Quy tắc phân quyền của cơ sở dữ liệu (bước 2). |
| `firebase.json` | Chỉ dùng nếu sau này muốn đưa lên bằng Firebase CLI. Có thể bỏ qua. |

---

## Bước 1. Tạo dự án Firebase

1. Mở https://console.firebase.google.com và đăng nhập bằng tài khoản Google.
2. Bấm **Create a project** (Tạo dự án) và đặt tên, ví dụ `teamflow-nhom`. Có thể tắt Google Analytics vì không cần.
3. Ở menu trái, vào **Build → Authentication → Get started**. Trong thẻ **Sign-in method**, chọn **Email/Password**, bật công tắc đầu tiên rồi bấm **Save**.
   - Không cần bật "Email link".
   - Thành viên đăng nhập bằng **ID** (ví dụ `lan.pham`). Ứng dụng tự đổi ID thành một địa chỉ email nội bộ, nên không ai phải dùng email thật.
4. Vào **Build → Firestore Database → Create database**.
   - Location: chọn **asia-southeast1 (Singapore)** cho nhanh. Sau khi tạo thì không đổi được nữa.
   - Chọn **Start in production mode**.

## Bước 2. Dán quy tắc phân quyền

1. Trong **Firestore Database**, mở thẻ **Rules**.
2. Xóa hết nội dung có sẵn. Mở tệp `firestore.rules` bằng Notepad, chép toàn bộ rồi dán vào.
3. Bấm **Publish**.

Các quy tắc này bảo đảm:
- **Leader** làm được mọi việc.
- **Supervisor** chỉ tạo và sửa dự án, task, giờ công, ca làm, comment, chấm effort và duyệt nghỉ trong **nhóm của mình**. Supervisor không tự duyệt đơn nghỉ của chính mình.
- **Member** chỉ đổi trạng thái và tiến độ task được giao cho mình, ghi giờ cho chính mình, gửi hoặc hủy đơn nghỉ.

## Bước 3. Kết nối trang web với Firebase

1. Trong Firebase, bấm biểu tượng bánh răng **⚙ → Project settings**.
2. Kéo xuống mục **Your apps** và bấm biểu tượng **</>** (Web). Đặt tên app là `TeamFlow`, **không** tích Firebase Hosting, rồi bấm **Register app**.
3. Firebase hiện một đoạn mã có `const firebaseConfig = { apiKey: "...", ... }`.
4. Mở tệp `public/firebase-config.js` bằng Notepad. Thay 6 giá trị `PASTE-HERE` bằng giá trị tương ứng ở bước 3, rồi lưu lại.

> Các giá trị này không phải mật khẩu. Ai mở trang web cũng thấy được chúng, và điều đó là bình thường. Dữ liệu được bảo vệ bằng đăng nhập và quy tắc ở bước 2.

## Bước 4. Đưa trang web lên mạng bằng Netlify

1. Mở https://app.netlify.com và đăng ký miễn phí. Có thể đăng nhập bằng Google.
2. Chọn **Add new project → Deploy manually**. Hoặc mở thẳng https://app.netlify.com/drop.
3. Kéo **thư mục `public`** (cả thư mục) vào ô kéo thả.
4. Sau vài giây, anh có một địa chỉ dạng `https://ten-ngau-nhien.netlify.app`. Có thể đổi tên trong **Project configuration → Change project name**, ví dụ `teamflow-nhom.netlify.app`.
5. (Nên làm) Quay lại Firebase, vào **Authentication → Settings → Authorized domains → Add domain** và thêm địa chỉ Netlify ở trên.

**Cập nhật về sau:** khi có bản mới, mở dự án trên Netlify, vào **Deploys** và kéo thư mục `public` mới vào. Dữ liệu trên Firebase vẫn giữ nguyên.

## Bước 5. Dùng lần đầu

1. Mở địa chỉ Netlify. Vì chưa có ai dùng, trang **Cài đặt lần đầu** sẽ hiện ra. Nhập họ tên, ID và mật khẩu cho **Leader**, tức là tài khoản của anh.
   - Hãy làm bước này **ngay sau khi đưa trang lên**. Người đầu tiên mở trang sẽ thành Leader.
2. (Tùy chọn) Để thử mọi màn hình với dữ liệu mẫu, bấm tên anh ở góc dưới trái, chọn **Dữ liệu mẫu**, rồi bấm **Nạp dữ liệu mẫu**. Việc này mất khoảng một phút.
   - Ứng dụng tạo 3 nhóm, 18 người, 6 dự án và khoảng 45 task, kèm giờ công, ca làm và đơn nghỉ. Ngày tháng tính theo hôm nay, nên có sẵn task trễ hạn, đến hạn hôm nay và trong tuần này.
   - Tài khoản mẫu có cùng mật khẩu **`Demo@123`**:

     | Vai trò | ID đăng nhập |
     |---|---|
     | Supervisor nhóm Development | `sup.dev` |
     | Supervisor nhóm Operations | `sup.ops` |
     | Supervisor nhóm Design & QA | `sup.qa` |
     | Member | `minh`, `lan`, `huy`, `thao`, `khoa`, `mai`, `an.dang`, `linh`, `quang`, `tuan`, `ha.duong`, `phuc`, `trang`, `vy.lam`, `bao` |

   - Khi dùng thật, quay lại **Dữ liệu mẫu** và bấm **Xóa dữ liệu mẫu**. Thao tác này ẩn mọi mục mẫu và khóa các tài khoản mẫu. Dữ liệu thật không bị ảnh hưởng.
3. Tạo nhóm thật: vào **Nhân sự → Nhóm → Nhóm mới**.
4. Thêm người: vào **Nhân sự → Danh bạ → Thêm nhân sự**, điền ID và mật khẩu tạm rồi gửi cho người đó. Họ tự đổi mật khẩu trong **Tài khoản của tôi**.

## Chức năng chính

- **Việc của tôi:** task quá hạn, đến hạn hôm nay, trong tuần này và trong tháng này, cùng dự án đến hạn trong tháng. Leader và Supervisor chuyển được giữa Của tôi, Nhóm của tôi và Mọi người.
- **Dự án:** dạng thẻ hoặc Gantt cho mọi dự án, có trạng thái, hạn chót và tiến độ. Bên trong mỗi dự án có:
  - danh sách task theo giai đoạn: ưu tiên, người làm, ngày, số ngày, tiến độ, effort 💪 và bình luận mới nhất;
  - bảng Kanban kéo thả được;
  - Gantt;
  - ghi chú;
  - giờ công theo người.
- **Đề xuất task:** Member bấm **Đề xuất task** để tạo task cho chính mình trong dự án của nhóm. Task chỉ hiện trong danh sách sau khi Leader hoặc Supervisor của nhóm bấm **Duyệt**. Người duyệt có thể sửa chi tiết trước khi duyệt, hoặc từ chối kèm lý do.
- **Task:** mọi task, lọc theo người, trạng thái, hạn (quá hạn, hôm nay, tuần, tháng), dự án và ưu tiên. Xem dạng danh sách hoặc Kanban. Bấm vào task để sửa, chấm effort, bình luận và ghi giờ.
- **Giờ công:** bảng chấm công theo tuần. Member tự ghi giờ và xóa được dòng của mình trong vòng 24 giờ. Leader và Supervisor sửa được giờ công.
- **Nhân sự:**
  - danh bạ (vai trò, nhóm, kỹ năng, giờ/tuần, số task);
  - nhóm (chuyển người giữa các nhóm);
  - mức tải theo tuần, cảnh báo người quá tải;
  - lịch ca làm và ngày nghỉ;
  - đơn nghỉ phép (gửi, duyệt, từ chối).
- **Dashboard:** lọc theo tháng, quý hoặc năm, theo nhóm và theo dự án. Hiển thị:
  - số task đang làm, đã xong và trễ hạn;
  - người chưa có việc và task chưa giao;
  - biểu đồ theo người và theo dự án;
  - bảng chi tiết các task trễ hạn.

## Giới hạn gói miễn phí và lưu ý

- Gói Spark của Firebase cho mỗi ngày 50.000 lượt đọc và 20.000 lượt ghi. Ứng dụng lưu dữ liệu tạm trên trình duyệt và chỉ tải phần thay đổi, nên 20 người dùng hằng ngày vẫn còn dư nhiều.
- Firebase gói Spark không tự tạm dừng khi không dùng.
- **Quên mật khẩu:** Leader hoặc Supervisor mở người đó trong Danh bạ, chọn **Sửa → Đặt mật khẩu mới**.
- **Xóa người:** ứng dụng khóa đăng nhập và ẩn người đó, nhưng giữ lại lịch sử giờ công. Tài khoản cũ vẫn nằm trong Firebase Authentication nhưng không dùng được. Leader có thể tự xóa hẳn trong Firebase console nếu muốn.
- **Sao lưu:** Firestore gói miễn phí không có sao lưu tự động. Nếu dữ liệu quan trọng, có thể dùng tính năng xuất (export) của Google Cloud sau này.
