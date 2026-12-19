import { windowsTexts } from "../../windows";

// Apple Music, played through the Music app.
const appleMusic: Record<string, string> = {
  "music.appleMusic.title": "Apple Music 보관함",
  "music.appleMusic.intro":
    "이 Mac의 음악 앱에 있는 플레이리스트, 노래, 앨범을 둘러보고 재생하세요. 연결을 누른 다음 macOS가 물으면 Pier의 음악 앱 제어를 허용하세요.",
  "music.appleMusic.audio":
    "Apple Music은 음악 앱을 통해 재생되므로 Pier의 이퀄라이저, 크로스페이드, 스피커, 다운로드가 적용되지 않습니다.",
  "music.appleMusic.refresh": "새로 고침",
  "music.appleMusic.empty":
    "보관함이 아직 비어 있습니다. 음악 앱에서 노래나 플레이리스트를 추가한 다음 새로 고치세요.",
  "music.appleMusic.connecting":
    "음악 보관함을 읽는 중입니다. macOS가 Pier의 음악 앱 제어를 허용할지 물으면 허용을 선택하세요.",
  "music.appleMusic.missing": "이 Mac에서 음악 앱을 찾을 수 없습니다.",
  "music.appleMusic.permission":
    "Pier가 음악 앱을 제어할 수 없습니다. 시스템 설정, 개인정보 보호 및 보안, 자동화를 열고 Pier 아래의 음악을 켠 다음 다시 연결하세요.",
  "music.appleMusic.unreachable":
    "음악 앱에 연결할 수 없습니다. 음악 앱을 연 다음 다시 시도하세요.",
  "music.appleMusic.timeout":
    "음악 앱의 응답이 너무 오래 걸립니다. 표시된 메시지가 있는지 확인한 다음 다시 시도하세요.",
  "music.appleMusic.failed": "음악 앱에서 실행할 수 없습니다. 다시 시도하세요.",
  "music.appleMusic.gone": "이 노래는 더 이상 보관함에 없습니다. Apple Music을 새로 고치세요.",
  "music.appleMusic.notConnected": "먼저 연결에서 Apple Music을 연결하세요.",
  "music.appleMusic.wontStart":
    "음악 앱이 이 노래를 시작하지 않았습니다. 음악 앱을 열어 로그인 상태, 구독, 노래 재생 여부를 확인하세요.",
  "music.appleMusic.outside":
    "Apple Music은 음악 앱 안에서 재생되므로 여기에서 사용할 수 없습니다.",
  "music.appleMusic.row.playlists": "Apple Music 플레이리스트",
  "music.appleMusic.row.recent": "Apple Music에 최근 추가한 항목",
  "music.appleMusic.row.favorites": "Apple Music 즐겨찾기",
  "music.appleMusic.row.albums": "Apple Music 앨범",
  "music.appleMusic.row.artists": "Apple Music 아티스트",
  "music.appleMusic.row.artist-albums": "앨범",
  "music.cast.appleMusic":
    "Apple Music은 음악 앱 안에서 재생되므로 Pier에서 보낼 수 없습니다. 음악 앱의 AirPlay를 사용하세요.",
  "music.appleMusic.appOnly":
    "Pier는 Apple Music 앱에서 재생 중인 곡을 보여 주고 제어할 수 있습니다. Windows에서는 그 보관함을 읽거나 곡을 시작할 수 없습니다. 그러려면 음악이 Windows용 iTunes에 있어야 합니다.",
  "music.appleMusic.itunesEmpty":
    "iTunes에 노래가 없습니다. Apple Music 앱을 사용한다면 보관함이 그쪽으로 옮겨져 Pier가 읽을 수 없습니다.",
  "music.appleMusic.app.title": "Apple Music 앱에서 재생 중",
  "music.appleMusic.app.nothing": "Apple Music 앱에서 재생 중인 곡이 없습니다.",
  "music.appleMusic.app.failed": "Apple Music 앱에서 실행하지 못했습니다. 다시 시도하세요.",
  "music.appleMusic.app.open": "Apple Music 열기",
};

/** iTunes takes the place of the Music app there. */
export const onWindows: Record<string, string> = {
  "music.appleMusic.intro":
    "이 PC의 iTunes에 있는 플레이리스트, 노래, 앨범을 둘러보고 재생하세요. Pier가 읽기 위해 iTunes를 엽니다.",
  "music.appleMusic.audio":
    "Apple Music은 iTunes로 재생되므로 Pier의 이퀄라이저, 크로스페이드, 스피커, 다운로드가 적용되지 않습니다.",
  "music.appleMusic.empty":
    "iTunes 보관함이 아직 비어 있습니다. iTunes에서 노래나 플레이리스트를 추가한 다음 새로 고치세요.",
  "music.appleMusic.connecting":
    "iTunes 보관함을 읽는 중입니다. 보관함이 크면 몇 분 걸릴 수 있습니다.",
  "music.appleMusic.missing":
    "이 PC에서 iTunes를 찾을 수 없습니다. Pier는 Windows용 iTunes로 Apple Music 보관함을 읽고 재생합니다.",
  "music.appleMusic.unreachable":
    "Pier가 iTunes에 연결할 수 없습니다. iTunes를 열고 다시 시도하세요.",
  "music.appleMusic.timeout":
    "iTunes가 응답하는 데 너무 오래 걸렸습니다. 메시지가 표시되어 있는지 확인하고 다시 시도하세요.",
  "music.appleMusic.failed": "iTunes에서 실행할 수 없습니다. 다시 시도하세요.",
  "music.appleMusic.gone":
    "이 노래는 더 이상 iTunes 보관함에 없습니다. Apple Music을 새로 고치세요.",
  "music.appleMusic.wontStart":
    "iTunes가 이 노래를 시작하지 않았습니다. iTunes를 열어 로그인되어 있고 구독이 활성 상태이며 노래가 재생되는지 확인하세요.",
  "music.appleMusic.outside": "Apple Music은 iTunes 안에서 재생되므로 여기서는 사용할 수 없습니다.",
  "music.cast.appleMusic":
    "Apple Music은 iTunes 안에서 재생되므로 Pier에서 보낼 수 없습니다. iTunes의 AirPlay를 사용하세요.",
};

export default { ...appleMusic, ...windowsTexts(onWindows) };
