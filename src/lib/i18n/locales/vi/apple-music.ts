import { windowsTexts } from "../../windows";

// Apple Music, played through the Music app.
const appleMusic: Record<string, string> = {
  "music.appleMusic.title": "Thư viện Apple Music",
  "music.appleMusic.intro":
    "Duyệt và phát playlist, bài hát và album từ ứng dụng Nhạc trên máy Mac này. Nhấn Kết nối, rồi cho phép Pier điều khiển Nhạc khi macOS hỏi.",
  "music.appleMusic.audio":
    "Apple Music phát qua ứng dụng Nhạc, nên bộ chỉnh âm, chuyển tiếp, loa và tải xuống của Pier không áp dụng.",
  "music.appleMusic.refresh": "Làm mới",
  "music.appleMusic.empty":
    "Thư viện của bạn chưa có gì. Thêm bài hát hoặc playlist trong ứng dụng Nhạc, rồi làm mới.",
  "music.appleMusic.connecting":
    "Đang đọc thư viện Nhạc của bạn. Nếu macOS hỏi Pier có được điều khiển Nhạc không, hãy chọn Cho phép.",
  "music.appleMusic.missing": "Không tìm thấy ứng dụng Nhạc trên máy Mac này.",
  "music.appleMusic.permission":
    "Pier chưa được phép điều khiển Nhạc. Mở Cài đặt hệ thống, Quyền riêng tư & Bảo mật, Tự động hóa, bật Nhạc trong mục Pier rồi kết nối lại.",
  "music.appleMusic.unreachable":
    "Pier không thể liên lạc với ứng dụng Nhạc. Mở Nhạc rồi thử lại.",
  "music.appleMusic.timeout":
    "Ứng dụng Nhạc phản hồi quá lâu. Kiểm tra xem có thông báo nào đang hiện không, rồi thử lại.",
  "music.appleMusic.failed": "Ứng dụng Nhạc không thực hiện được việc đó. Hãy thử lại.",
  "music.appleMusic.gone": "Bài hát này không còn trong thư viện của bạn. Hãy làm mới Apple Music.",
  "music.appleMusic.notConnected": "Hãy kết nối Apple Music trong Kết nối trước.",
  "music.appleMusic.wontStart":
    "Nhạc không phát bài hát này. Mở Nhạc và kiểm tra bạn đã đăng nhập, gói đăng ký còn hiệu lực và bài hát phát được ở đó.",
  "music.appleMusic.outside": "Apple Music phát bên trong ứng dụng Nhạc nên không dùng được ở đây.",
  "music.appleMusic.row.playlists": "Playlist Apple Music",
  "music.appleMusic.row.recent": "Mới thêm vào Apple Music",
  "music.appleMusic.row.favorites": "Yêu thích trên Apple Music",
  "music.appleMusic.row.albums": "Album Apple Music",
  "music.appleMusic.row.artists": "Nghệ sĩ Apple Music",
  "music.appleMusic.row.artist-albums": "Album",
  "music.cast.appleMusic":
    "Apple Music phát bên trong ứng dụng Nhạc và không thể gửi từ Pier. Hãy dùng AirPlay trong Nhạc.",
  "music.appleMusic.appOnly":
    "Pier có thể hiển thị và điều khiển nội dung ứng dụng Apple Music đang phát. Windows không cho phép đọc thư viện hay bắt đầu bài hát ở đó. Để làm vậy, nhạc của bạn phải nằm trong iTunes cho Windows.",
  "music.appleMusic.itunesEmpty":
    "iTunes không có bài hát nào. Nếu bạn dùng ứng dụng Apple Music, thư viện đã được chuyển sang đó và Pier không đọc được.",
  "music.appleMusic.app.title": "Đang phát trong ứng dụng Apple Music",
  "music.appleMusic.app.nothing": "Ứng dụng Apple Music không phát gì.",
  "music.appleMusic.app.failed": "Ứng dụng Apple Music không làm được việc đó. Hãy thử lại.",
  "music.appleMusic.app.open": "Mở Apple Music",
};

/** iTunes takes the place of the Music app there. */
export const onWindows: Record<string, string> = {
  "music.appleMusic.intro":
    "Duyệt và phát playlist, bài hát và album từ iTunes trên PC này. Pier mở iTunes để đọc chúng.",
  "music.appleMusic.audio":
    "Apple Music phát qua iTunes, nên bộ chỉnh âm, chuyển bài mượt, loa và tải xuống của Pier không áp dụng.",
  "music.appleMusic.empty":
    "Thư viện iTunes của bạn chưa có gì. Hãy thêm bài hát hoặc playlist trong iTunes rồi làm mới.",
  "music.appleMusic.connecting": "Đang đọc thư viện iTunes. Thư viện lớn có thể mất vài phút.",
  "music.appleMusic.missing":
    "Không tìm thấy iTunes trên PC này. Pier đọc và phát thư viện Apple Music của bạn qua iTunes cho Windows.",
  "music.appleMusic.unreachable": "Pier không kết nối được với iTunes. Hãy mở iTunes rồi thử lại.",
  "music.appleMusic.timeout":
    "iTunes phản hồi quá lâu. Hãy kiểm tra xem nó có hiện thông báo không rồi thử lại.",
  "music.appleMusic.failed": "iTunes không làm được việc đó. Hãy thử lại.",
  "music.appleMusic.gone": "Bài hát này không còn trong thư viện iTunes. Hãy làm mới Apple Music.",
  "music.appleMusic.wontStart":
    "iTunes không phát bài hát này. Hãy mở iTunes và kiểm tra bạn đã đăng nhập, gói đăng ký còn hiệu lực và bài hát phát được ở đó.",
  "music.appleMusic.outside": "Apple Music phát bên trong iTunes nên không dùng được ở đây.",
  "music.cast.appleMusic":
    "Apple Music phát bên trong iTunes và không thể gửi từ Pier. Hãy dùng AirPlay trong iTunes.",
};

export default { ...appleMusic, ...windowsTexts(onWindows) };
