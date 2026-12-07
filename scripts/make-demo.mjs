// Tạo dữ liệu mẫu cho chế độ xem thử (nội dung minh họa, không phải tin thật)
import fs from 'node:fs';
const now = Date.now();
const h = (n) => new Date(now - n * 3600e3).toISOString();
const A = (id, topic, importance, title_vi, title_en, lead, points, numbers, implication, keywords, extra = {}) => ({
  id, url: 'https://example.com/' + id, source: 'Nguồn mẫu', title_orig: title_en, published_at: h(1 + (id.charCodeAt(1) % 9)),
  created_at: h(1), topic, importance, cluster_size: 1, keywords, follows: [], title_vi, title_en,
  summary_vi: { lead, points, numbers, implication }, summary_en: { lead: '(EN) ' + title_en, points: points.map(() => 'English summary is generated alongside the Vietnamese one.'), numbers: [], implication: 'English version of the business implication.' },
  ...extra,
});
const articles = [
  A('a1', 'kinh-te', 5, '[Mẫu] Ngân hàng trung ương lớn bất ngờ giảm lãi suất 0,5 điểm', '[Sample] Major central bank surprises with 50bp rate cut',
    'Quyết định **giảm 0,5 điểm phần trăm** lãi suất cao hơn dự báo, nhằm đỡ đà chậm lại của tiêu dùng.',
    ['Mức cắt giảm **0,5 điểm** gấp đôi kỳ vọng của thị trường.', 'Lý do chính: **tiêu dùng bán lẻ** giảm 3 tháng liên tiếp.', 'Thị trường chứng khoán châu Á **tăng mạnh** ngay sau thông báo.', 'Đồng USD **suy yếu**, có lợi cho hàng nhập khẩu tính bằng USD.'],
    ['Lãi suất mới: 3,75%', 'Dự báo trước đó: giảm 0,25 điểm'],
    'Chi phí vốn giảm và USD yếu có thể giúp **giá nhập nguyên liệu** (vải, cao su) dễ thở hơn trong 1–2 quý tới.',
    ['central bank', 'interest rates', 'usd'], { cluster_size: 6 }),
  A('a2', 'kinh-doanh', 4, '[Mẫu] Hãng đồ thể thao toàn cầu dồn ngân sách vào pickleball', '[Sample] Global sportswear brand bets big on pickleball',
    'Một thương hiệu đồ thể thao hàng đầu công bố dòng sản phẩm **pickleball** riêng và tài trợ giải chuyên nghiệp.',
    ['Ra mắt **12 mẫu vợt và giày** chuyên pickleball trong năm tới.', 'Ký hợp đồng tài trợ **giải đấu chuyên nghiệp** tại Mỹ và châu Á.', 'Lý do: nhóm người chơi **25–45 tuổi** tăng nhanh nhất.'],
    ['Số người chơi pickleball tăng ~50%/năm (theo công bố của hãng)'],
    'Tín hiệu cho thấy **pickleball** đang chuyển từ phong trào sang thị trường lớn. Thương hiệu nội địa cần đi trước ở **phân khúc tầm trung**.',
    ['pickleball', 'sportswear', 'sponsorship'], { follows: ['Pickleball'] }),
  A('a3', 'chinh-tri', 4, '[Mẫu] Hai nền kinh tế lớn đạt thỏa thuận tạm hoãn tăng thuế quan', '[Sample] Two major economies agree to pause new tariffs',
    'Thỏa thuận **tạm hoãn 90 ngày** các mức thuế mới, mở đường cho vòng đàm phán tiếp theo.',
    ['Các mức thuế dự kiến **tạm dừng 90 ngày**.', 'Hai bên lập **nhóm công tác** về chuỗi cung ứng.', 'Doanh nghiệp xuất khẩu châu Á được hưởng lợi gián tiếp.'],
    [], 'Rủi ro **giá vốn hàng nhập** giảm ngắn hạn; nên tận dụng để chốt đơn sản xuất quý tới.', ['tariffs', 'trade', 'supply chain'], { cluster_size: 4 }),
  A('a4', 'the-thao', 3, '[Mẫu] Giải bóng chuyền nữ quốc tế công bố lịch thi đấu mùa mới', '[Sample] International women\'s volleyball league unveils new season',
    'Mùa giải mới tăng **số trận tại châu Á**, trong đó có các điểm tổ chức ở Đông Nam Á.',
    ['Tổng cộng **16 đội** tham dự.', 'Thêm **2 chặng** tại Đông Nam Á.', 'Bản quyền truyền hình mở rộng trên nền tảng số.'],
    ['16 đội · 3 chặng châu Á'], 'Cơ hội **kích hoạt marketing** quanh các chặng thi đấu khu vực.', ['volleyball', 'southeast asia'], { follows: ['Bóng chuyền'] }),
  A('a5', 'cong-nghe', 3, '[Mẫu] AI tạo video giúp doanh nghiệp nhỏ giảm 70% chi phí quảng cáo', '[Sample] AI video tools cut ad costs for small businesses',
    'Khảo sát cho thấy doanh nghiệp nhỏ dùng **AI tạo video** giảm mạnh chi phí sản xuất quảng cáo.',
    ['Chi phí sản xuất video giảm khoảng **70%**.', 'Thời gian từ ý tưởng đến xuất bản rút còn **1–2 ngày**.', 'Rủi ro: nội dung **đại trà**, khó tạo khác biệt thương hiệu.'],
    ['Giảm ~70% chi phí sản xuất'], 'Phù hợp cho **nội dung sản phẩm số lượng lớn** trên sàn TMĐT; nên giữ ngân sách cho nội dung thương hiệu cốt lõi.', ['generative ai', 'advertising', 'smb']),
  A('a6', 'kinh-te', 4, '[Mẫu] Xuất khẩu Việt Nam 11 tháng tăng hai con số', '[Sample] Vietnam exports post double-digit growth in 11 months',
    'Kim ngạch xuất khẩu tăng **hai con số**, dẫn đầu là điện tử và dệt may.',
    ['**Điện tử** tiếp tục là nhóm hàng lớn nhất.', '**Dệt may, da giày** phục hồi nhờ đơn hàng cuối năm.', 'Thặng dư thương mại duy trì ở mức cao.'],
    ['Tăng trưởng: ~12% (minh họa)'], 'Đơn hàng da giày phục hồi có thể khiến **năng lực xưởng gia công** căng hơn vào quý 1.', ['vietnam', 'exports', 'textiles']),
  A('a7', 'the-thao', 3, '[Mẫu] Liên đoàn cầu lông thay đổi quy định về giao cầu', '[Sample] Badminton federation tweaks service rules',
    'Quy định mới về **độ cao giao cầu** áp dụng từ mùa giải tới.', ['Áp dụng tại các giải **cấp độ quốc tế**.', 'Mục tiêu: giảm tranh cãi trọng tài.'], [],
    'Nội dung dễ làm **bài kiến thức** cho cộng đồng người chơi.', ['badminton', 'bwf'], { follows: ['Cầu lông'] }),
  A('a8', 'doi-song', 3, '[Mẫu] Gen Z chi tiêu nhiều hơn cho trải nghiệm thể thao cộng đồng', '[Sample] Gen Z spends more on community sports experiences',
    'Người trẻ ưu tiên **trải nghiệm cộng đồng** (câu lạc bộ, giải phong trào) hơn mua sắm thuần túy.',
    ['**Câu lạc bộ** và giải phong trào là điểm chạm chính.', 'Thương hiệu gắn với **cộng đồng** được tin hơn quảng cáo.'], [],
    'Củng cố hướng xây **hệ sinh thái cộng đồng** thay vì chỉ chạy quảng cáo chuyển đổi.', ['gen z', 'community', 'consumer trends']),
];
const ids = articles.map((a) => a.id);
const today = new Date(now + 7 * 3600e3).toISOString().slice(0, 10);
const yest = new Date(now + 7 * 3600e3 - 86400e3).toISOString().slice(0, 10);
const data = {
  digests: [
    { id: `${today}-sang`, edition: 'sang', created_at: h(2), article_ids: ids, headline: articles[0].title_vi },
    { id: `${yest}-toi`, edition: 'toi', created_at: h(16), article_ids: ids.slice(2, 6), headline: articles[2].title_vi },
  ],
  articles,
  follows: [{ id: 1, label: 'Fed', query: 'Federal Reserve' }, { id: 2, label: 'Pickleball', query: 'pickleball' }, { id: 3, label: 'Bóng chuyền', query: 'volleyball' }, { id: 4, label: 'Cầu lông', query: 'badminton BWF' }],
};
fs.writeFileSync(new URL('../web/demo-data.json', import.meta.url), JSON.stringify(data, null, 1));
console.log('demo-data.json:', articles.length, 'bài');
