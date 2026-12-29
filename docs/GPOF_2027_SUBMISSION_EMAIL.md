# Email Nộp Bài VNG ZingPlay GPOF 2027 (Mã W1-0352)

- **To:** `zpscareers@vng.com.vn`
- **Subject:** `Re: [VNG GPOF 2027] Không bắt buộc: thêm một cơ hội để bạn nâng cấp sản phẩm của mình · Mã W1-0352`
- **Đính kèm dự phòng:** `m_i_k_e_spatial_3d_core_gpof_2027_w1_0352.html` (~663 KB, chạy offline không cần mạng/CDN)

---

Chào anh/chị đội ngũ tuyển dụng VNG ZingPlay Game Studios,

Em gửi lại bản cập nhật cho cả hai mục (mã thí sinh **W1-0352**):

### 1. Bài tự luận nâng cấp — M.I.K.E. Backstage Console (Web 3D tương tác)
- **Live Web 3D:** `<DÁN_LINK_VERCEL_ESSAY_3D_VÀO_ĐÂY>`
- **Bản offline dự phòng:** file `m_i_k_e_spatial_3d_core_gpof_2027_w1_0352.html` đính kèm (tự gói gọn toàn bộ Three.js PBR trong 1 file ~663 KB, không gọi CDN ngoài). Trong góc trên có nút **Essay (278w)** để anh/chị đọc nhanh bản chữ gốc (*Running in the Background*) nếu xem bằng điện thoại.

Thay vì vẽ quả cầu hologram phát sáng sáo rỗng, em dựng một bàn điều khiển nhôm anodized & đồng bằng Three.js thật để kể đúng câu chuyện trong bài viết:
- **Hình dạng (`01 Form`):** Nhân vật AI mặc định chỉ là con trỏ đồng 1px lướt trên mặt bàn để đỡ tốn VRAM. Nếu bị ép load model 3D, nó chọn khối xúc xắc missing-texture hồng-đen từ Source Engine — kèm công tắc bật thử một tượng "Corp Bust" giả để thấy FPS/VRAM tụt ngay trên màn hình OLED.
- **Tính cách & năng lực (`02 Mind`, `03 Friction`, `04 Crack`):** Kiểu Mike Ross nhớ nhanh và soi lỗ hổng (5 bìa hồ sơ xòe quạt, hỏi đáp nhanh cả ngoài kịch bản), ghét menu rườm rà và độ trễ 200ms (phím cơ 3D bấm test trực tiếp `200ms` so với `<2ms`), và cố tình giữ khe hở `0.04u` trên sa bàn để người chơi biến lỗi nhỏ thành đường speedrun (`1.28s` thay vì đi vòng `4.82s`).
- **Thế giới muốn xây (`05 World`):** Mặt bàn tách làm 2 tầng — tầng dưới tối với bánh răng & blade server gánh phần việc nặng, tầng trên sáng ấm cho phần chơi tự do của con người, gắn sẵn băng game **Hexline** nối thẳng sang sản phẩm thật.

### 2. Dự án AI & Tự động hóa — Hexline (TFT Set 19: Prismatic Tour · Patch 19.2b)
- **Live Demo (không cần cài đặt / không cần GPU):** https://hexline-iota.vercel.app/
- **Mã nguồn & tài liệu kiến trúc:** https://github.com/lhcaps/TFT-CHATBOX

Tóm tắt theo đúng 3 ý chương trình yêu cầu:
1. **Bài toán giải quyết:** Người chơi TFT dễ mất nhịp khi phải alt-tab giữa bảng chỉ số, điều kiện mở khóa tướng và ghi chú hotfix trong 30 giây planning. Chatbot RAG thuần lại hay bịa số liệu (`HP/AD/AS/Armor/MR/Mana`) và scaling theo cấp sao 1★–4★.
2. **Công cụ, kiến trúc & phần em trực tiếp thực hiện:**
   - Tự viết `cdragon_adapter.py` kéo thẳng JSON client chính chủ từ Riot CommunityDragon (`en_us.json` / `vi_vn.json`) và chuẩn hóa dữ liệu Set 19 Patch 19.2b.
   - Xây Knowledge Graph (NetworkX) để bơm khối `EXACT VERIFIED DATA` vào prompt trước khi chạy hybrid search (Supabase `pgvector` HNSW + RRF, `VECTOR(1024)` khớp `qwen3-embedding:0.6b`), chạy chat/coach local bằng Ollama (`qwen3:4b`) và theo dõi patch tự động qua workflow `n8n`.
   - Tách 2 chế độ bằng React Feature Flag (`DEMO` chạy thẳng trên dữ liệu snapshot thật để hội đồng xem ngay, `LOCAL` nối full-stack Ollama + Supabase + n8n). Sản phẩm hoạt động hoàn toàn ngoài game, tuân thủ chính sách Riot (không overlay, không đọc màn hình, không macro).
3. **Kết quả kiểm chứng được:**
   - **Dữ liệu Set 19 (Patch 19.2b):** 94 tướng (0 null ở các chỉ số lõi `armor/mr/ad/attackSpeed/mana/range`), 50 tộc/hệ, 32/32 Champion Unlocks, 5/5 Prismatic Tour Quests và patch diff 19.2/19.2b.
   - **Kiểm thử tự động:** `24/24` test backend (`pytest`) pass, `4/4` workflow n8n parse sạch không trùng khóa, audit lịch sử `infra/.env` không lộ secret, QA headless Chrome 0 lỗi console / 0 tràn ngang trên 4 độ phân giải (`1440/1280/768/375px`).
   - **Baseline lịch sử (Set 17 trước khi nâng cấp lên Set 19):** `75/75` câu smoke test pass trên Ollama (`qwen3:8b` + `qwen3-embedding:4b`, thời gian chạy 1716s).

Cảm ơn anh/chị đã dành thời gian xem bài. Rất mong có dịp trao đổi kỹ hơn ở vòng tiếp theo ạ.

Trân trọng,
Lê Huy (Mã W1-0352)
