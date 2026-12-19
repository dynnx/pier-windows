// Pier opened in a browser: player, recordings and files on the server.
const serverPlayer: Record<string, string> = {
  "Alerts show inside Pier while it is open. Notifications from the browser need https or localhost.":
    "Pier가 열려 있는 동안 Pier 안에 알림이 표시됩니다. 브라우저 알림에는 https 또는 localhost가 필요합니다.",
  "Alerts show inside Pier while it is open. This browser blocks notifications for this page.":
    "Pier가 열려 있는 동안 Pier 안에 알림이 표시됩니다. 이 브라우저는 이 페이지의 알림을 차단합니다.",
  "Delete {n} recordings": "녹화 {n}개 삭제",
  "Download to this device": "이 기기에 다운로드",
  "Gesture controls": "제스처 조작",
  Missed: "놓침",
  "On the server": "서버에 있음",
  "Other people in the torrent can see your internet address.": "토렌트의 다른 사람이 내 인터넷 주소를 볼 수 있습니다.",
  "Pier Server plays torrents itself when no debrid service has them. Other people in the torrent can see your internet address.":
    "debrid 서비스에 없는 토렌트는 Pier Server가 직접 재생합니다. 토렌트의 다른 사람이 내 인터넷 주소를 볼 수 있습니다.",
  "Playing in the small window": "작은 창에서 재생 중",
  "Some recordings could not be deleted.": "일부 녹화를 삭제하지 못했습니다.",
  "The server records this, also when Pier is closed.": "Pier를 닫아도 서버가 녹화합니다.",
  "The small window shows no subtitles. They need https or localhost.":
    "작은 창에는 자막이 나오지 않습니다. https 또는 localhost가 필요합니다.",
  "Touch gestures on the video: double tap to skip, swipe to seek, swipe up or down for sound and brightness, pinch to fill.":
    "동영상 터치 제스처: 두 번 탭해 건너뛰기, 밀어서 탐색, 위아래로 밀어 소리와 밝기 조절, 손가락을 오므려 화면 채우기.",
  "{used} used on the server, {free} free": "서버 사용 {used}, 남은 공간 {free}",
  "Two fingers on a trackpad: swipe sideways to seek, up or down for sound, pinch to fill. In readers they turn pages and zoom, and a swipe to the right goes back.":
    "트랙패드에서 두 손가락: 옆으로 쓸면 탐색, 위아래로 쓸면 소리, 오므리거나 벌리면 화면 채우기. 리더에서는 페이지를 넘기고 확대하며, 오른쪽으로 쓸면 뒤로 갑니다.",
  "Turn on for this video, then pick the TV. Subtitles stay on this Mac.":
    "이 영상에서 켠 다음 TV를 고르세요. 자막은 이 Mac에 남습니다.",
  "AirPlay can't send this video: it comes from this Mac, and the TV has to open the link itself.":
    "AirPlay로 이 영상을 보낼 수 없습니다. 이 Mac에서 나오는 영상인데 TV가 링크를 직접 열어야 합니다.",
  "AirPlay can't send this video: its link only opens inside Pier. Pick another source.":
    "AirPlay로 이 영상을 보낼 수 없습니다. 링크가 Pier 안에서만 열립니다. 다른 소스를 고르세요.",
  "AirPlay can't play this kind of file. Pick an MP4 source, a TV from this list, or use Screen Mirroring in Control Center.":
    "AirPlay는 이런 파일을 재생할 수 없습니다. MP4 소스나 이 목록의 TV를 고르거나, 제어 센터의 화면 미러링을 사용하세요.",
};

export default serverPlayer;
