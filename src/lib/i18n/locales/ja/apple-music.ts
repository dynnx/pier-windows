import { windowsTexts } from "../../windows";

// Apple Music, played through the Music app.
const appleMusic: Record<string, string> = {
  "music.appleMusic.title": "Apple Musicライブラリ",
  "music.appleMusic.intro":
    "このMacの「ミュージック」アプリにあるプレイリスト、曲、アルバムを表示して再生できます。「接続」を押し、macOSに尋ねられたらPierによる「ミュージック」の制御を許可してください。",
  "music.appleMusic.audio":
    "Apple Musicは「ミュージック」アプリから再生されるため、Pierのイコライザー、クロスフェード、スピーカー、ダウンロードは適用されません。",
  "music.appleMusic.refresh": "更新",
  "music.appleMusic.empty":
    "ライブラリにはまだ何もありません。「ミュージック」アプリで曲やプレイリストを追加してから更新してください。",
  "music.appleMusic.connecting":
    "ライブラリを読み込んでいます。Pierが「ミュージック」を制御してよいかmacOSに尋ねられたら、「許可」を選んでください。",
  "music.appleMusic.missing": "このMacに「ミュージック」アプリが見つかりません。",
  "music.appleMusic.permission":
    "Pierに「ミュージック」の制御が許可されていません。「システム設定」の「プライバシーとセキュリティ」、「オートメーション」を開き、Pierの下の「ミュージック」をオンにして、もう一度接続してください。",
  "music.appleMusic.unreachable":
    "「ミュージック」アプリに接続できませんでした。「ミュージック」を開いてからもう一度お試しください。",
  "music.appleMusic.timeout":
    "「ミュージック」アプリの応答に時間がかかりすぎています。メッセージが表示されていないか確認して、もう一度お試しください。",
  "music.appleMusic.failed":
    "「ミュージック」アプリで実行できませんでした。もう一度お試しください。",
  "music.appleMusic.gone": "この曲はライブラリにありません。Apple Musicを更新してください。",
  "music.appleMusic.notConnected": "先に「接続」でApple Musicを接続してください。",
  "music.appleMusic.wontStart":
    "「ミュージック」でこの曲を開始できませんでした。「ミュージック」を開き、サインイン、サブスクリプション、曲が再生できるかを確認してください。",
  "music.appleMusic.outside":
    "Apple Musicは「ミュージック」アプリ内で再生されるため、ここでは使えません。",
  "music.appleMusic.row.playlists": "Apple Musicのプレイリスト",
  "music.appleMusic.row.recent": "Apple Musicに最近追加した項目",
  "music.appleMusic.row.favorites": "Apple Musicのお気に入り",
  "music.appleMusic.row.albums": "Apple Musicのアルバム",
  "music.appleMusic.row.artists": "Apple Musicのアーティスト",
  "music.appleMusic.row.artist-albums": "アルバム",
  "music.cast.appleMusic":
    "Apple Musicは「ミュージック」アプリ内で再生されるため、Pierからは送信できません。「ミュージック」のAirPlayを使用してください。",
  "music.appleMusic.appOnly":
    "PierはApple Musicアプリで再生中の曲を表示して操作できます。Windowsでは、そのライブラリを読み取ったり曲を開始したりすることはできません。それには、音楽がWindows用iTunesに入っている必要があります。",
  "music.appleMusic.itunesEmpty":
    "iTunesに曲がありません。Apple Musicアプリを使っている場合、ライブラリはそちらに移動しており、Pierからは読み取れません。",
  "music.appleMusic.app.title": "Apple Musicアプリで再生中",
  "music.appleMusic.app.nothing": "Apple Musicアプリでは何も再生されていません。",
  "music.appleMusic.app.failed":
    "Apple Musicアプリで実行できませんでした。もう一度お試しください。",
  "music.appleMusic.app.open": "Apple Musicを開く",
};

/** iTunes takes the place of the Music app there. */
export const onWindows: Record<string, string> = {
  "music.appleMusic.intro":
    "このPCのiTunesにあるプレイリスト、曲、アルバムを表示して再生できます。読み取るためにPierがiTunesを開きます。",
  "music.appleMusic.audio":
    "Apple MusicはiTunesで再生されるため、Pierのイコライザ、クロスフェード、スピーカー、ダウンロードは適用されません。",
  "music.appleMusic.empty":
    "iTunesライブラリにはまだ何もありません。iTunesで曲やプレイリストを追加してから更新してください。",
  "music.appleMusic.connecting":
    "iTunesライブラリを読み取っています。大きい場合は数分かかることがあります。",
  "music.appleMusic.missing":
    "このPCにiTunesが見つかりません。PierはWindows用iTunesを使ってApple Musicライブラリを読み取り、再生します。",
  "music.appleMusic.unreachable":
    "iTunesに接続できませんでした。iTunesを開いて、もう一度お試しください。",
  "music.appleMusic.timeout":
    "iTunesの応答に時間がかかりすぎました。メッセージが表示されていないか確認して、もう一度お試しください。",
  "music.appleMusic.failed": "iTunesで実行できませんでした。もう一度お試しください。",
  "music.appleMusic.gone":
    "この曲はiTunesライブラリにもうありません。Apple Musicを更新してください。",
  "music.appleMusic.wontStart":
    "iTunesがこの曲を開始しませんでした。iTunesを開き、サインインしていること、登録が有効なこと、曲が再生できることを確認してください。",
  "music.appleMusic.outside": "Apple MusicはiTunes内で再生されるため、ここでは使用できません。",
  "music.cast.appleMusic":
    "Apple MusicはiTunes内で再生されるため、Pierからは送信できません。iTunesのAirPlayを使用してください。",
};

export default { ...appleMusic, ...windowsTexts(onWindows) };
