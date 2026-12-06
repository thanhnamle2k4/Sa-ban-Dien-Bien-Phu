# Sa bàn Điện Biên Phủ

Ứng dụng web tương tác 3D về lòng chảo Mường Thanh, với các cảnh chi tiết của đồi A1, sân bay Mường Thanh và đồi Độc Lập. Ứng dụng dùng JavaScript ES modules, Three.js và Vite. Danh mục địa điểm và các mô hình được phục vụ cùng trang.

## Phát triển

Yêu cầu Node.js `20.19+` trong nhánh 20 hoặc `22.12+`. Chạy các lệnh từ thư mục chứa `package.json`.

```sh
npm ci
npm run dev
```

Mở địa chỉ mà Vite in ra, mặc định là `http://localhost:5173/`. Trên PowerShell, dùng `npm.cmd` nếu chính sách máy chặn `npm.ps1`.

## Cấu trúc dự án

| Đường dẫn | Nội dung |
| --- | --- |
| `index.html`, `src/styles.css` | Giao diện và bố cục responsive |
| `src/app.js`, `src/viewer-ui.js` | Khởi động ứng dụng và điều khiển giao diện dùng chung |
| `src/destinations.js`, `src/place-catalog.js` | Cấu hình điểm tham quan, tìm kiếm, bộ lọc và mốc bản đồ |
| `src/webgl/` | Bộ hiển thị Three.js, tải mô hình, camera và các lớp địa hình |
| `src/preview-viewer.js`, `src/effects/` | Chế độ ảnh dự phòng và logic hiệu ứng khói dùng chung |
| `public/models/` | Mô hình 3D, ảnh, texture và dữ liệu địa điểm từ bản web 8 |
| `dist/` | Bản phát hành được tạo khi build |

Khi thay tài nguyên, giữ tên file và các đường dẫn được tham chiếu trong dữ liệu, chẳng hạn danh sách các phần của mô hình A1 trong `public/models/a1-parts.json`. Các mô hình chi tiết được tải khi người xem mở địa điểm. Nếu WebGL hoặc mô hình tổng quan không tải được, ứng dụng dùng ảnh render và vẫn cho phép khám phá các góc nhìn.

## Build và kiểm tra

```sh
npm run build
npm run preview
```

Mở địa chỉ preview, mặc định là `http://localhost:4173/`. Bản phát hành có thể được phục vụ bằng web server tĩnh ở tên miền chính hoặc thư mục con. Đăng toàn bộ `dist/`, gồm `assets/`, `models/` và giấy phép trong `licenses/`.
