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
  { name: 'The Guardian', url: 'https://www.theguardian.com/world/rss', lang: 'en' },
  { name: 'The Guardian Business', url: 'https://www.theguardian.com/uk/business/rss', lang: 'en' },
  { name: 'Al Jazeera', url: 'https://www.aljazeera.com/xml/rss/all.xml', lang: 'en' },
  { name: 'DW', url: 'https://rss.dw.com/rdf/rss-en-all', lang: 'en' },
  { name: 'CNBC', url: 'https://www.cnbc.com/id/100003114/device/rss/rss.html', lang: 'en' },
  { name: 'CNBC Economy', url: 'https://www.cnbc.com/id/20910258/device/rss/rss.html', lang: 'en' },
  { name: 'Nikkei Asia', url: 'https://asia.nikkei.com/rss/feed/nar', lang: 'en' },
  { name: 'The Economist', url: 'https://www.economist.com/finance-and-economics/rss.xml', lang: 'en' },
  { name: 'The Economist Business', url: 'https://www.economist.com/business/rss.xml', lang: 'en' },
  { name: 'Financial Times', url: 'https://www.ft.com/rss/home', lang: 'en' },

  // Kinh doanh, quản trị, công nghệ, xu hướng
  { name: 'Harvard Business Review', url: 'https://feeds.hbr.org/harvardbusiness', lang: 'en' },
  { name: 'MIT Technology Review', url: 'https://www.technologyreview.com/feed/', lang: 'en' },
  { name: 'TechCrunch', url: 'https://techcrunch.com/feed/', lang: 'en' },
  { name: 'McKinsey', url: gnews('site:mckinsey.com insights'), lang: 'en' },

  // Học giả, chuyên gia, chính khách, doanh nhân
  { name: 'Project Syndicate', url: 'https://www.project-syndicate.org/rss', lang: 'en' },
  { name: 'IMF', url: gnews('IMF OR "World Bank" outlook'), lang: 'en' },

  // Việt Nam (đối chiếu)
  { name: 'VnExpress Kinh doanh', url: 'https://vnexpress.net/rss/kinh-doanh.rss', lang: 'vi' },
  { name: 'VnExpress Thế giới', url: 'https://vnexpress.net/rss/the-gioi.rss', lang: 'vi' },
  { name: 'CafeF', url: 'https://cafef.vn/trang-chu.rss', lang: 'vi' },

  // Thể thao (bóng chuyền, cầu lông, pickleball được bổ sung qua mục Theo dõi)
  { name: 'BBC Sport', url: 'https://feeds.bbci.co.uk/sport/rss.xml', lang: 'en' },
  { name: 'ESPN', url: 'https://www.espn.com/espn/rss/news', lang: 'en' },
  { name: 'Sports business', url: gnews('"sports industry" OR "sporting goods" OR Nike OR Adidas OR Yonex'), lang: 'en' },
];

export const followFeed = (f) => ({
  name: `Theo dõi: ${f.label}`,
  url: gnews(f.query || f.label),
  lang: 'en',
  follow: f.label,
});

export const TOPICS = ['kinh-te', 'chinh-tri', 'kinh-doanh', 'the-thao', 'cong-nghe', 'doi-song'];
