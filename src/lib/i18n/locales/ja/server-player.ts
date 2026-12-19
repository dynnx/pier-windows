// Pier opened in a browser: player, recordings and files on the server.
const serverPlayer: Record<string, string> = {
  "Alerts show inside Pier while it is open. Notifications from the browser need https or localhost.":
    "Pier を開いている間は Pier の中に通知が出ます。ブラウザの通知には https か localhost が必要です。",
  "Alerts show inside Pier while it is open. This browser blocks notifications for this page.":
    "Pier を開いている間は Pier の中に通知が出ます。このブラウザはこのページの通知をブロックしています。",
  "Delete {n} recordings": "{n} 件の録画を削除",
  "Download to this device": "この端末にダウンロード",
  "Gesture controls": "ジェスチャー操作",
  Missed: "録画できず",
  "On the server": "サーバー上",
  "Other people in the torrent can see your internet address.":
    "トレントのほかの参加者にあなたのインターネットアドレスが見えます。",
  "Pier Server plays torrents itself when no debrid service has them. Other people in the torrent can see your internet address.":
    "どの debrid サービスにもないトレントは Pier Server が自分で再生します。トレントのほかの参加者にあなたのインターネットアドレスが見えます。",
  "Playing in the small window": "小さいウィンドウで再生中",
  "Some recordings could not be deleted.": "一部の録画を削除できませんでした。",
  "The server records this, also when Pier is closed.": "Pier を閉じていてもサーバーが録画します。",
  "The small window shows no subtitles. They need https or localhost.":
    "小さいウィンドウには字幕が出ません。https か localhost が必要です。",
  "Touch gestures on the video: double tap to skip, swipe to seek, swipe up or down for sound and brightness, pinch to fill.":
    "動画のタッチ操作：ダブルタップでスキップ、スワイプでシーク、上下スワイプで音量と明るさ、ピンチで画面いっぱいに表示。",
  "{used} used on the server, {free} free": "サーバーの使用量 {used}、空き {free}",
  "Two fingers on a trackpad: swipe sideways to seek, up or down for sound, pinch to fill. In readers they turn pages and zoom, and a swipe to the right goes back.":
    "トラックパッドの2本指: 横にスワイプでシーク、上下で音量、ピンチで画面いっぱいに表示。リーダーではページめくりとズーム、右へのスワイプで戻ります。",
  "Turn on for this video, then pick the TV. Subtitles stay on this Mac.":
    "この動画でオンにしてから、テレビを選んでください。字幕はこのMacに残ります。",
  "AirPlay can't send this video: it comes from this Mac, and the TV has to open the link itself.":
    "AirPlayではこの動画を送れません。動画はこのMacにあり、テレビが自分でリンクを開く必要があります。",
  "AirPlay can't send this video: its link only opens inside Pier. Pick another source.":
    "AirPlayではこの動画を送れません。リンクはPierの中でしか開けません。別のソースを選んでください。",
  "AirPlay can't play this kind of file. Pick an MP4 source, a TV from this list, or use Screen Mirroring in Control Center.":
    "AirPlayではこの種類のファイルを再生できません。MP4のソースか、このリストのテレビを選ぶか、コントロールセンターの画面ミラーリングを使ってください。",
};

export default serverPlayer;
