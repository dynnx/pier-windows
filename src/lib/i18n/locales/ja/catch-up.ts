// Words from many screens that had no translation yet, caught up on 2026-12-18.
const catchUp: Record<string, string> = {
  "Close Harbor and reopen Pier to bring over your profiles and sign-ins.":
    "プロフィールとサインイン情報を引き継ぐには、Harbor を閉じてから Pier を開き直してください。",
  "Close Harbor and reopen Pier to bring over the rest of your sign-ins and settings.":
    "残りのサインイン情報と設定を引き継ぐには、Harbor を閉じてから Pier を開き直してください。",
  "If it does not show up, allow Pier on private networks in Windows Firewall.":
    "表示されない場合は、Windows ファイアウォールでプライベート ネットワークの Pier を許可してください。",
  "Another app on this PC is using port {WEB_PORT}, so Pier can't be opened from other devices. Close that app, then check again.":
    "この PC の別のアプリがポート {WEB_PORT} を使用しているため、ほかのデバイスから Pier を開けません。そのアプリを閉じてから、もう一度確認してください。",
  "open Pier": "Pierを開く",
  "Pier is locked": "Pierはロックされています",
  Unlock: "ロックを解除",
  "Home couldn't load right now": "ホームを読み込めませんでした",
  "Use offline mode": "オフラインモードを使う",
  "Sync and account": "同期とアカウント",
  "Sign in with GitHub": "GitHubでサインイン",
  "Synced as {name}": "{name}として同期済み",
  "Not synced": "同期していません",
  "{n} new episodes": "新しいエピソード {n}件",
  "S{s} E{e} comes out {when}": "S{s} E{e} は{when}に公開",
  "Always show": "常に表示",
  "Single episodes first": "単独のエピソードを優先",
  "Let the safety filter decide": "安全フィルターに任せる",
  "Filmed in a cinema": "映画館で撮影されたもの",
  "Below your lowest quality": "設定した最低画質を下回る",
  "Above your highest quality": "設定した最高画質を上回る",
  "Larger than your limit": "設定した上限より大きい",
  "A whole season, not this episode": "このエピソードではなくシーズン全体",
  "Nothing to play in it": "再生できるものがない",
  "A message from the addon, not a video": "動画ではなくアドオンからのメッセージ",
  "Not a video file": "動画ファイルではない",
  "Trailer or extra": "予告編または特典映像",
  "From a group known for fakes": "偽物で知られるグループのもの",
  "Could be a harmful file": "有害なファイルの可能性",
  "Too small to be the real video": "本物の動画にしては小さすぎる",
  "Claims a quality that is not out yet": "まだ出ていない画質を名乗っている",
  "A different title": "別のタイトル",
  "A different year": "別の年",
  "A different season": "別のシーズン",
  "A different episode": "別のエピソード",
  "Not in your languages": "設定した言語ではない",
  "Looks like a fake": "偽物のようです",
  "Did not pass the checks": "チェックに合格しなかった",
  "No name": "名前なし",
  "GitHub wants you to sign in again.": "GitHubにもう一度サインインする必要があります。",
  "The sync file on GitHub can't be read, so it is left alone.":
    "GitHub上の同期ファイルを読み取れないため、そのまま残してあります。",
  "GitHub asks for a break. Pier tries again by itself.":
    "GitHubから間隔を空けるよう求められています。Pierが自動で再試行します。",
  "The last sync didn't work. Pier tries again by itself.":
    "前回の同期に失敗しました。Pierが自動で再試行します。",
  "Only profiles are synced while Nuvio is your account provider.":
    "アカウントの提供元がNuvioの間は、プロフィールだけが同期されます。",
  "Not synced yet.": "まだ同期していません。",
  "Open last channels": "前回のチャンネルを開く",
  "Best quality": "最高画質",
  "When Pier opens": "Pierを開いたとき",
  "Open Pier on": "最初に開くページ",
  "The page you see first.": "最初に表示されるページです。",
  "Lock Pier": "Pierをロック",
  "Asks for Touch ID, your password or your profile's PIN when Pier opens.":
    "Pierを開くときに、Touch ID、パスワード、またはプロフィールのPINを求めます。",
  "Asks for Windows Hello or your profile's PIN when Pier opens.":
    "Pierを開くときに、Windows HelloまたはプロフィールのPINを求めます。",
  "The window and taskbar icon changes right away. Shortcuts and pinned icons keep the usual one.":
    "ウィンドウとタスクバーのアイコンはすぐに変わります。ショートカットとピン留めしたアイコンは元のままです。",
  "Asks for your profile's PIN when Pier opens.": "Pierを開くときに、プロフィールのPINを求めます。",
  "Give your profile a PIN first.": "先にプロフィールのPINを設定してください。",
  "Live TV watch history": "ライブTVの視聴履歴",
  "The channels under Recent and Most watched. Favorites and pins stay.":
    "「最近」と「よく見るチャンネル」のチャンネルです。お気に入りとピン留めは残ります。",
  "Your own app ID": "自分のアプリID",
  "App ID": "アプリID",
  "Optional. Use an app you made at anilist.co/settings/developer, with https://anilist.co/api/v2/oauth/pin as its redirect. It is used the next time you connect; leave it empty for Pier's.":
    "任意です。anilist.co/settings/developer で作成し、リダイレクト先を https://anilist.co/api/v2/oauth/pin にしたアプリを使えます。次に接続するときから使われます。Pierのものを使う場合は空のままにしてください。",
  "Optional. Use an app you made at myanimelist.net/apiconfig, of type Other. After signing in, paste the address of the page you land on. It is used the next time you connect; leave it empty for Pier's.":
    "任意です。myanimelist.net/apiconfig で作成した、種類が Other のアプリを使えます。サインイン後に表示されたページのアドレスを貼り付けてください。次に接続するときから使われます。Pierのものを使う場合は空のままにしてください。",
  "Quality and size": "画質とサイズ",
  "Simple limits for every list of sources. If a quality, size or season limit would leave nothing, Pier shows what there is. The picker always says what was hidden and why.":
    "すべてのソース一覧に使われる簡単な制限です。画質、サイズ、シーズンの制限で何も残らない場合は、あるものを表示します。何をなぜ隠したかは、選択画面に必ず表示されます。",
  "Lowest quality": "最低画質",
  "Highest quality": "最高画質",
  "Largest file": "ファイルサイズの上限",
  "Whole seasons are not counted, because their size says little about one episode.":
    "シーズン全体は対象外です。そのサイズからは1話のことがほとんど分からないためです。",
  "Whole seasons in one file": "1ファイルにまとまったシーズン全体",
  "Some sources hold a full season. Pier plays the right episode out of them.":
    "シーズン全体を含むソースがあります。Pierはその中から正しいエピソードを再生します。",
  "Hide cinema recordings": "映画館での録画を隠す",
  "Leaves out films recorded with a camera in a cinema, even when there is nothing else.":
    "映画館でカメラで録画された映画を、ほかに何もない場合でも除外します。",
  "Prefer HDR": "HDRを優先",
  "Puts HDR and Dolby Vision ahead of other sources of the same quality. Turn it off if your screen does not show HDR.":
    "同じ画質のほかのソースより、HDRとDolby Visionを先に並べます。画面がHDRに対応していない場合はオフにしてください。",
  "Tell me about new episodes": "新しいエピソードを知らせる",
  "For the shows in Continue Watching, while Pier is open. A show with its own reminder keeps using that one. Off by default.":
    "Pierを開いている間、「続きを見る」の番組が対象です。個別のリマインダーがある番組は、そちらを使い続けます。初期設定はオフです。",
  "When it's out": "公開されたとき",
  "15 min before": "15分前",
  "{voice} isn't answering right now. Try again, or pick another voice.":
    "{voice}は現在応答していません。もう一度試すか、別の声を選んでください。",
  "There is nothing to read aloud on this page.": "このページには読み上げるものがありません。",
  "The voice service is slow right now. Still trying…":
    "音声サービスの応答が遅れています。引き続き試しています…",
  "{voice} isn't answering right now, so your device's own voice is reading.":
    "{voice}が応答しないため、お使いのデバイスの声で読み上げています。",
  "None of your sources has a book that matches.": "一致する本がどのソースにもありません。",
  "Some sources did not answer.": "一部のソースが応答しませんでした。",
  "nothing matching ({count} unrelated results hidden)":
    "一致なし（無関係な結果{count}件を非表示）",
  "nothing found": "見つかりませんでした",
  "Open Library, Project Gutenberg, Unglue.it and the Internet Archive only carry free, mostly older books. Z-Library has most newer books.":
    "Open Library、Project Gutenberg、Unglue.it、Internet Archiveにあるのは無料の本だけで、多くは古い本です。新しい本の多くはZ-Libraryにあります。",
  "Add Z-Library and search again": "Z-Libraryを追加してもう一度検索",
  "Your library may have this book.": "お近くの図書館にこの本があるかもしれません。",
  "No free copy found.": "無料版は見つかりませんでした。",
  "Borrow from your library": "図書館で借りる",
  "Buy on Apple Books": "Apple Booksで購入",
  "Watch two at once": "2つ同時に見る",
  "{n} live now": "{n}件がライブ中",
  "{n} more today": "今日はあと{n}件",
  "Next for you: {away} at {home}, {when}": "次の注目試合: {home} 対 {away}、{when}",
  "Hide scores until I ask": "見たいと言うまでスコアを隠す",
  "Scores and winners stay covered until you open a game and show them.":
    "試合を開いて表示するまで、スコアと勝者は隠されたままです。",
  "Market odds": "市場オッズ",
  "Hide odds": "オッズを隠す",
  "View market": "市場を見る",
  "Fetched {time}": "{time}に取得",
  "Market-implied probabilities. Prices can change; this is not a prediction.":
    "市場から導かれた確率です。価格は変わることがあり、予測ではありません。",
  Where: "会場",
  Crowd: "観客数",
  Weather: "天気",
  Officials: "審判",
  "Ones to watch": "注目選手",
  "Top performers": "活躍した選手",
  Plays: "プレー",
  "Match facts": "試合情報",
  "Key moments": "重要な場面",
  "Every play": "すべてのプレー",
  "Show the score": "スコアを表示",
  "Add to Multiview": "マルチビューに追加",
  "{name} is ready in Multiview": "{name}をマルチビューに追加しました",
  "Open on Polymarket": "Polymarketで開く",
  "Your profiles, settings, themes, teams and lists stay the same on all your devices.":
    "プロフィール、設定、テーマ、チーム、リストが、すべてのデバイスで同じになります。",
  "Turn it off here to give this device a look of its own.":
    "ここでオフにすると、このデバイスだけ別の見た目にできます。",
  "Everything stays on this device. It just stops following your other ones.":
    "すべてこのデバイスに残ります。ほかのデバイスに合わせて変わらなくなるだけです。",
  "Scan this, or open github.com/login/device, and enter the code.":
    "これをスキャンするか、github.com/login/device を開いて、コードを入力してください。",
  "Address of GitHub's sign-in page": "GitHubのサインインページのアドレス",
  "Waiting for GitHub": "GitHubを待っています",
  "Pier goes on by itself once GitHub has said yes.":
    "GitHubで承認されると、Pierが自動で続行します。",
  "Signing in works in the Pier app, not on this web page.":
    "サインインはこのWebページではなく、Pierアプリで行えます。",
  "Shows a code to enter on your phone.": "スマートフォンで入力するコードを表示します。",
  "Getting a code…": "コードを取得しています…",
  "Sign out of GitHub?": "GitHubからサインアウトしますか？",
  "1 source hidden as fake, mismatched or outside your limits":
    "偽物、不一致、または制限外のため、1件のソースを非表示にしました",
  "{n} sources hidden as fake, mismatched or outside your limits":
    "偽物、不一致、または制限外のため、{n}件のソースを非表示にしました",
  "Pier in a browser can't open torrents by itself. Add TorBox or another debrid service in Settings, or pick another source.":
    "ブラウザー版のPierは、単独ではトレントを開けません。設定でTorBoxなどのdebridサービスを追加するか、別のソースを選んでください。",
  "Community": "コミュニティ",
  "Enter this code at github.com/login/device":
    "このコードを github.com/login/device で入力してください",
  "Copy code and open GitHub": "コードをコピーしてGitHubを開く",
  "Copied. Paste it on GitHub; Pier goes on by itself.":
    "コピーしました。GitHubに貼り付けると、Pierが自動で続行します。",
  "Sign in once on each device and your profiles, settings, themes, teams and lists stay the same on all of them.":
    "各デバイスで一度サインインすると、プロフィール、設定、テーマ、チーム、リストがすべてのデバイスで同じになります。",
  "Everything is kept in a secret gist of your own GitHub account.":
    "すべて、ご自身のGitHubアカウントのシークレットgistに保存されます。",
  "Only for public profiles and shared themes. This sign-in is run by harborcommunity.site and is separate from your Pier account.": "公開プロフィールと共有テーマ専用です。このサインインは harborcommunity.site が運営しており、Pierアカウントとは別のものです。",
  "Some recordings could not be moved to the Trash.": "一部の録画をゴミ箱に移動できませんでした。",
  "Move {n} to the Trash": "{n}件をゴミ箱に移動",
  "Move to the Trash": "ゴミ箱に移動",
  "A relay is optional: Watch Together works without one. Listen together needs one, and uses the public one if you have none.": "リレーは任意です。「一緒に見る」はリレーなしで使えます。「一緒に聴く」には必要ですが、設定していない場合はコミュニティのリレーを使います。",
  "Some recordings could not be moved to the Recycle Bin.":
    "一部の録画をごみ箱に移動できませんでした。",
  "Move {n} to the Recycle Bin": "{n}件をごみ箱に移動",
  "Move to the Recycle Bin": "ごみ箱に移動",
  "Apple TVs and AirPlay 2 TVs that ask for a code aren't listed here: Windows has no AirPlay. Use a Chromecast, Roku or DLNA TV, or Pier on the Apple TV.":
    "コードの入力が必要なApple TVやAirPlay 2対応テレビは、ここには表示されません。WindowsにはAirPlayがないためです。Chromecast、Roku、DLNA対応のテレビか、Apple TVのPierを使ってください。",
  "This PC can't make subtitles from the sound.": "このPCでは音声から字幕を作成できません。",
  "This PC can't turn {language} speech into text.": "このPCでは{language}の音声をテキストに変換できません。",
  "To write subtitles from the sound, Pier needs the Whisper speech files. That is one download of about {size} MB, for all languages. The sound is turned into text on this PC and goes nowhere else. Download them now?":
    "音声から字幕を書き起こすには、Whisperの音声認識ファイルが必要です。全言語共通で、約{size} MBのダウンロードは1回だけです。音声はこのPC上でテキストに変換され、ほかへ送信されることはありません。今すぐダウンロードしますか？",
  "When a video has no subtitles, Subling asks whether to write them from what is said. You can always start it yourself in Subling's subtitle menu. The sound never leaves this PC.":
    "動画に字幕がないとき、話されている内容から字幕を作成するかどうかをSublingが確認します。Sublingの字幕メニューからいつでも自分で開始できます。音声がこのPCの外に出ることはありません。",
  "Delete the speech files ({size} MB)": "音声認識ファイルを削除（{size} MB）",
  "Subtitles are being made right now. Stop them first, then delete the files.":
    "現在、字幕を作成中です。先に停止してから、ファイルを削除してください。",
  "The speech files couldn't be deleted.": "音声認識ファイルを削除できませんでした。",
};

export default catchUp;
