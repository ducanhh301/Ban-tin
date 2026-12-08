// Nguồn tin. topic là gợi ý; AI sẽ phân loại lại từng bài.
// Muốn thêm/bớt nguồn: sửa danh sách này rồi commit.
const gnews = (q, lang = 'en') =>
  lang === 'vi'
    ? `https://news.google.com/rss/search?q=${encodeURIComponent(q + ' when:1d')}&hl=vi&gl=VN&ceid=VN:vi`
    : `https://news.google.com/rss/search?q=${encodeURIComponent(q + ' when:1d')}&hl=en-US&gl=US&ceid=US:en`;

export const SOURCES = [
  // Tin quốc tế
  { name: 'Reuters', url: gnews('site:reuters.com'), lang: 'en' },
  { name: 'AP News', url: gnews('site:apnews.com'), lang: 'en' },
  { name: 'BBC World', url: 'https://feeds.bbci.co.uk/news/world/rss.xml', lang: 'en' },
  { name: 'BBC Business', url: 'https://feeds.bbci.co.uk/news/business/rss.xml', lang: 'en' },
  { name: 'The Guardian', url: gnews('site:theguardian.com world'), lang: 'en' },
  { name: 'Al Jazeera', url: 'https://www.aljazeera.com/xml/rss/all.xml', lang: 'en' },
  { name: 'DW', url: 'https://rss.dw.com/rdf/rss-en-all', lang: 'en' },
  { name: 'CNBC', url: 'https://www.cnbc.com/id/100003114/device/rss/rss.html', lang: 'en' },
  { name: 'CNBC Economy', url: 'https://www.cnbc.com/id/20910258/device/rss/rss.html', lang: 'en' },
  { name: 'Nikkei Asia', url: 'https://asia.nikkei.com/rss/feed/nar', lang: 'en' },
  { name: 'The Economist', url: 'https://www.economist.com/finance-and-economics/rss.xml', lang: 'en' },
  { name: 'The Economist Business', url: 'https://www.economist.com/business/rss.xml', lang: 'en' },
  { name: 'Financial Times', url: 'https://www.ft.com/rss/home', lang: 'en' },

  // Kinh doanh, quản trị, công nghệ, xu hướng
  { name: 'Harvard Business Review', url: gnews('site:hbr.org'), lang: 'en' },
  { name: 'MIT Technology Review', url: 'https://www.technologyreview.com/feed/', lang: 'en' },
  { name: 'TechCrunch', url: 'https://techcrunch.com/feed/', lang: 'en' },
  { name: 'McKinsey', url: gnews('site:mckinsey.com insights'), lang: 'en' },

  // Học giả, chuyên gia, chính khách, doanh nhân
  { name: 'Project Syndicate', url: 'https://www.project-syndicate.org/rss', lang: 'en' },
  { name: 'IMF', url: gnews('IMF OR "World Bank" outlook'), lang: 'en' },

  // Việt Nam: thời sự, kinh tế, doanh nghiệp, thị trường, thể thao trong nước
  { name: 'VnExpress Thời sự', url: 'https://vnexpress.net/rss/thoi-su.rss', lang: 'vi', vn: true },
  { name: 'VnExpress Kinh doanh', url: 'https://vnexpress.net/rss/kinh-doanh.rss', lang: 'vi', vn: true },
  { name: 'VnExpress Thể thao', url: 'https://vnexpress.net/rss/the-thao.rss', lang: 'vi', vn: true },
  { name: 'VnExpress Số hóa', url: 'https://vnexpress.net/rss/so-hoa.rss', lang: 'vi', vn: true },
  { name: 'VnExpress Thế giới', url: 'https://vnexpress.net/rss/the-gioi.rss', lang: 'vi' },
  { name: 'Tuổi Trẻ', url: 'https://tuoitre.vn/rss/kinh-doanh.rss', lang: 'vi', vn: true },
  { name: 'Thanh Niên', url: 'https://thanhnien.vn/rss/kinh-te.rss', lang: 'vi', vn: true },
  { name: 'CafeF', url: gnews('site:cafef.vn', 'vi'), lang: 'vi', vn: true },
  { name: 'VnEconomy', url: gnews('site:vneconomy.vn', 'vi'), lang: 'vi', vn: true },
  { name: 'Báo Đầu tư', url: gnews('site:baodautu.vn', 'vi'), lang: 'vi', vn: true },
  { name: 'VietnamPlus', url: gnews('site:vietnamplus.vn kinh tế', 'vi'), lang: 'vi', vn: true },
  { name: 'Thể thao Việt Nam', url: gnews('bóng chuyền OR cầu lông OR pickleball Việt Nam', 'vi'), lang: 'vi', vn: true },
  { name: 'Bán lẻ & TMĐT Việt Nam', url: gnews('thương mại điện tử OR bán lẻ OR Shopee OR TikTok Shop Việt Nam', 'vi'), lang: 'vi', vn: true },

  // Thể thao (bóng chuyền, cầu lông, pickleball được bổ sung qua mục Theo dõi)
  { name: 'BBC Sport', url: 'https://feeds.bbci.co.uk/sport/rss.xml', lang: 'en' },
  { name: 'ESPN', url: gnews('site:espn.com'), lang: 'en' },
  { name: 'Sports business', url: gnews('"sports industry" OR "sporting goods" OR Nike OR Adidas OR Yonex'), lang: 'en' },
];

export const followFeed = (f) => ({
  name: `Theo dõi: ${f.label}`,
  url: gnews(f.query || f.label),
  lang: 'en',
  follow: f.label,
});

export const TOPICS = ['kinh-te', 'chinh-tri', 'kinh-doanh', 'the-thao', 'cong-nghe', 'doi-song'];
