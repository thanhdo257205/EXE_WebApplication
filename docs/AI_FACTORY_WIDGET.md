# Widget trợ lý công khai qua AI_Factory

> Trạng thái: cấu hình trên VM AI_Factory hoàn tất, nhúng vào `frontend/src/index.html`, đã deploy production tại commit `d9a0524` (CI `52780520761`, CD `52780729479`) và xác minh bằng Chrome thật trên `https://exe-webapp.pages.dev` (2026-12-30).

## Kiến trúc và ranh giới

- EXE **không** tự host model, không lưu API key provider và không có route `/api/v1/assistant/*`. Trợ lý là widget Shadow DOM do dự án `D:\Personal_Project\AI_Factory` cung cấp, tải trực tiếp từ VM AI_Factory.
- Widget gọi thẳng `https://aifactory.129-221-220-253.sslip.io/v1/widget/*`; không đi qua gateway `exe-webapp.pages.dev` và không gửi cookie/phiên EXE sang AI_Factory.
- `data-bot-key` là **public key** (`pk_live_...`) theo thiết kế widget nhúng, không phải secrets; không cần đặt biến môi trường hay bí mật Cloudflare/Render. Không ghi mật khẩu quản trị hay JWT vào repo.
- `frontend/public/_headers` chỉ đặt `frame-ancestors 'none'` và `X-Frame-Options: DENY`; không có `script-src`/`connect-src` nên không chặn script và fetch của widget. Không thay đổi policy này khi nhúng.

## Cấu hình hiện tại trên AI_Factory

| Mục | Giá trị |
| --- | --- |
| Tenant | `EXE WebApplication` (`exe-webapplication`) |
| Bot | `Trợ lý Nhà Này Hơi Báo!`, `bot_id = 2e808c1f-0103-4600-99d7-43f7fb065e76` |
| Public bot key | `pk_live_7ff74d226745469db7966c8a315da42f` |
| `allowed_origins` | `https://exe-webapp.pages.dev`, `http://localhost:4200` |
| Tri thức | `Tổng quan công khai — Nhà Này Hơi Báo!` (`exe-public-overview.md`, `audience=public`, `READY`, 16 chunks; bản 11 chunks cũ đã thu hồi V03) |
| Giao diện | màu `#dafa76`, lời chào/gợi ý/fallback riêng, ngưỡng RAG `0.25` (phù hợp rerank từ điển trên VM `micro-mvp`, không bật Qdrant hybrid: `vector_index_status = skipped`) |
| System prompt | chỉ trả lời bằng tiếng Việt, bám sát kho tri thức công khai, không bịa luật/chưa công bố, hướng về `/wiki` |

`GET /v1/widget/bootstrap?bot_key=...` đã xác minh: `200` với hai origin cho phép, `403 ORIGIN_NOT_ALLOWED` với origin lạ. Thêm preview deployment Pages thì phải thêm đúng `https://<hash>.exe-webapp.pages.dev` vào `allowed_origins` (không nhận wildcard hay dấu `/` cuối).

## Mã nhúng

Đặt trong `frontend/src/index.html` ngay trước `</body>`, dùng `defer` để không chặn render:

```html
<script
  defer
  src="https://aifactory.129-221-220-253.sslip.io/widget.iife.js"
  data-api-base="https://aifactory.129-221-220-253.sslip.io"
  data-bot-key="pk_live_7ff74d226745469db7966c8a315da42f"
  data-fallback-contact="Xem thêm tại exe-webapp.pages.dev/wiki"
></script>
```

Widget tự đọc `document.currentScript.dataset`, chờ `DOMContentLoaded` nếu cần và tự gắn Shadow DOM; không cần code Angular hay thay đổi build config. Gói tri thức nguồn nằm ở `.workbuddy-ai/ai-factory-kb/exe-public-overview.md` (không commit), được biên soạn từ `frontend/src/app/shared/game-facts.ts` và `GET /api/v1/content/snapshot`.

## Vận hành và hạn chế

- Chế độ hiện tại của VM `micro-mvp` là **RAG trích đoạn từ điển** (`llm: null`, `vector_index_status: skipped`, không cấu hình route model thật): trả lời là trích đoạn có trích nguồn `[1]`, không sinh ngôn ngữ tự do; câu hỏi ngoài tài liệu bị từ chối có chủ đích. Muốn trả lời tổng hợp bằng model thật cần cấu hình provider/route trong "Mô hình & định tuyến" của super_admin AI_Factory (nằm ngoài repo EXE, chưa làm).
- Nội dung công khai hiện tại trên EXE mới là **Bản phát hành mẫu 1.0** (`12b1f913-…`), gồm dữ liệu minh hoạ `NEEDS_REVIEW`; tài liệu nạp mới chỉ phản ánh dữ kiện đã chốt (`game-facts.ts`) + trạng thái bản mẫu. Khi chủ dự án publish bản nội dung chính thức (luật, 148 thẻ, 8 cư dân), phải cập nhật tài liệu trong Portal AI_Factory (upload bản mới / thu hồi bản cũ bằng V03) để trả lời đúng nội dung thật.
- Portal AI_Factory là nơi quản trị duy nhất của tenant/bot/tri thức; không thêm quyền `assistant:*` trở lại RBAC của EXE.
- VM AI_Factory là hạ tầng riêng ngoài CI/CD của EXE: nếu VM ngưng, widget vẫn tải nhưng bootstrap/chat lỗi và nút dự phòng hiển thị `data-fallback-contact`.
- Để thu hồi nhúng nhanh, xóa khối `<script>` khỏi `index.html` hoặc tắt bot trong Portal (`is_active=false`); không cần xóa tenant.
- Tài khoản `tenant_admin` (`admin@exe-webapp.vn`) được tạo với mật khẩu ngẫu nhiên tạm thời trong phiên thiết lập; nên đổi mật khẩu trước khi dùng lâu dài. Không lưu mật khẩu/JWT/session vào tài liệu này.
