// Words from many screens that had no translation yet, caught up on 2026-12-18.
const catchUp: Record<string, string> = {
  "Close Harbor and reopen Pier to bring over your profiles and sign-ins.":
    "关闭 Harbor 并重新打开 Pier，即可导入你的个人资料和登录信息。",
  "Close Harbor and reopen Pier to bring over the rest of your sign-ins and settings.":
    "关闭 Harbor 并重新打开 Pier，即可导入其余的登录信息和设置。",
  "If it does not show up, allow Pier on private networks in Windows Firewall.":
    "如果没有出现，请在 Windows 防火墙中允许 Pier 使用专用网络。",
  "Another app on this PC is using port {WEB_PORT}, so Pier can't be opened from other devices. Close that app, then check again.":
    "这台电脑上的另一个应用正在使用端口 {WEB_PORT}，因此无法从其他设备打开 Pier。请关闭该应用，然后重新检查。",
  "open Pier": "打开 Pier",
  "Pier is locked": "Pier 已锁定",
  Unlock: "解锁",
  "Home couldn't load right now": "暂时无法加载首页",
  "Use offline mode": "使用离线模式",
  "Sync and account": "同步与账号",
  "Sign in with GitHub": "使用 GitHub 登录",
  "Synced as {name}": "已同步为 {name}",
  "Not synced": "未同步",
  "{n} new episodes": "{n} 集新剧集",
  "S{s} E{e} comes out {when}": "S{s} E{e} 将于{when}上线",
  "Always show": "始终显示",
  "Single episodes first": "单集优先",
  "Let the safety filter decide": "由安全过滤器决定",
  "Filmed in a cinema": "在影院拍摄",
  "Below your lowest quality": "低于你设置的最低画质",
  "Above your highest quality": "高于你设置的最高画质",
  "Larger than your limit": "超过你设置的大小上限",
  "A whole season, not this episode": "是整季，不是这一集",
  "Nothing to play in it": "里面没有可播放的内容",
  "A message from the addon, not a video": "插件发来的消息，不是视频",
  "Not a video file": "不是视频文件",
  "Trailer or extra": "预告片或花絮",
  "From a group known for fakes": "来自以假资源闻名的小组",
  "Could be a harmful file": "可能是有害文件",
  "Too small to be the real video": "太小，不可能是真正的视频",
  "Claims a quality that is not out yet": "标称的画质尚未发布",
  "A different title": "片名不同",
  "A different year": "年份不同",
  "A different season": "季不同",
  "A different episode": "集不同",
  "Not in your languages": "没有你的语言",
  "Looks like a fake": "看起来是假的",
  "Did not pass the checks": "未通过检查",
  "No name": "没有名称",
  "GitHub wants you to sign in again.": "GitHub 要求你重新登录。",
  "The sync file on GitHub can't be read, so it is left alone.":
    "无法读取 GitHub 上的同步文件，因此保持原样。",
  "GitHub asks for a break. Pier tries again by itself.": "GitHub 要求稍等片刻。Pier 会自动重试。",
  "The last sync didn't work. Pier tries again by itself.": "上次同步未成功。Pier 会自动重试。",
  "Only profiles are synced while Nuvio is your account provider.":
    "账号提供方为 Nuvio 时，只同步个人资料。",
  "Not synced yet.": "尚未同步。",
  "Open last channels": "打开上次的频道",
  "Best quality": "最佳画质",
  "When Pier opens": "Pier 打开时",
  "Open Pier on": "打开 Pier 时显示",
  "The page you see first.": "你最先看到的页面。",
  "Lock Pier": "锁定 Pier",
  "Asks for Touch ID, your password or your profile's PIN when Pier opens.":
    "打开 Pier 时要求验证 Touch ID、你的密码或个人资料的 PIN。",
  "Asks for Windows Hello or your profile's PIN when Pier opens.":
    "打开 Pier 时要求验证 Windows Hello 或个人资料的 PIN。",
  "The window and taskbar icon changes right away. Shortcuts and pinned icons keep the usual one.":
    "窗口和任务栏图标会立即更改。快捷方式和已固定的图标保持原样。",
  "Asks for your profile's PIN when Pier opens.": "打开 Pier 时要求输入个人资料的 PIN。",
  "Give your profile a PIN first.": "请先为你的个人资料设置 PIN。",
  "Live TV watch history": "直播电视观看记录",
  "The channels under Recent and Most watched. Favorites and pins stay.":
    "“最近”和“最常观看”下的频道。收藏和置顶的频道会保留。",
  "Your own app ID": "你自己的应用 ID",
  "App ID": "应用 ID",
  "Optional. Use an app you made at anilist.co/settings/developer, with https://anilist.co/api/v2/oauth/pin as its redirect. It is used the next time you connect; leave it empty for Pier's.":
    "可选。使用你在 anilist.co/settings/developer 创建的应用，并将重定向地址设为 https://anilist.co/api/v2/oauth/pin。下次连接时生效；留空则使用 Pier 的应用。",
  "Optional. Use an app you made at myanimelist.net/apiconfig, of type Other. After signing in, paste the address of the page you land on. It is used the next time you connect; leave it empty for Pier's.":
    "可选。使用你在 myanimelist.net/apiconfig 创建的 Other 类型应用。登录后，粘贴所到页面的地址。下次连接时生效；留空则使用 Pier 的应用。",
  "Quality and size": "画质与大小",
  "Simple limits for every list of sources. If a quality, size or season limit would leave nothing, Pier shows what there is. The picker always says what was hidden and why.":
    "适用于所有来源列表的简单限制。如果画质、大小或季的限制会导致什么都不剩，Pier 会显示现有的来源。选择窗口始终会说明隐藏了什么以及原因。",
  "Lowest quality": "最低画质",
  "Highest quality": "最高画质",
  "Largest file": "最大文件",
  "Whole seasons are not counted, because their size says little about one episode.":
    "整季不计算在内，因为它们的大小说明不了单集的情况。",
  "Whole seasons in one file": "单个文件中的整季",
  "Some sources hold a full season. Pier plays the right episode out of them.":
    "有些来源包含完整的一季。Pier 会从中播放正确的一集。",
  "Hide cinema recordings": "隐藏影院偷拍版",
  "Leaves out films recorded with a camera in a cinema, even when there is nothing else.":
    "排除在影院用摄像机录制的影片，即使没有其他来源。",
  "Prefer HDR": "优先 HDR",
  "Puts HDR and Dolby Vision ahead of other sources of the same quality. Turn it off if your screen does not show HDR.":
    "将 HDR 和 Dolby Vision 排在相同画质的其他来源之前。如果你的屏幕不支持 HDR，请关闭。",
  "Tell me about new episodes": "有新剧集时通知我",
  "For the shows in Continue Watching, while Pier is open. A show with its own reminder keeps using that one. Off by default.":
    "适用于“继续观看”中的剧集，仅在 Pier 打开时有效。单独设置了提醒的剧集仍使用自己的提醒。默认关闭。",
  "When it's out": "上线时",
  "15 min before": "提前 15 分钟",
  "{voice} isn't answering right now. Try again, or pick another voice.":
    "{voice} 暂时没有响应。请重试，或选择其他声音。",
  "There is nothing to read aloud on this page.": "此页没有可朗读的内容。",
  "The voice service is slow right now. Still trying…": "语音服务目前较慢，仍在尝试…",
  "{voice} isn't answering right now, so your device's own voice is reading.":
    "{voice} 暂时没有响应，因此改用你设备自带的声音朗读。",
  "None of your sources has a book that matches.": "你的来源中都没有匹配的书。",
  "Some sources did not answer.": "部分来源没有响应。",
  "nothing matching ({count} unrelated results hidden)": "没有匹配项（已隐藏 {count} 个无关结果）",
  "nothing found": "什么也没找到",
  "Open Library, Project Gutenberg, Unglue.it and the Internet Archive only carry free, mostly older books. Z-Library has most newer books.":
    "Open Library、Project Gutenberg、Unglue.it 和 Internet Archive 只提供免费图书，且大多较旧。较新的图书大多在 Z-Library。",
  "Add Z-Library and search again": "添加 Z-Library 并重新搜索",
  "Your library may have this book.": "你的图书馆可能有这本书。",
  "No free copy found.": "未找到免费版本。",
  "Borrow from your library": "从你的图书馆借阅",
  "Buy on Apple Books": "在 Apple Books 购买",
  "Watch two at once": "同时观看两个",
  "{n} live now": "{n} 场正在直播",
  "{n} more today": "今天还有 {n} 场",
  "Next for you: {away} at {home}, {when}": "你的下一场：{away} 客场对阵 {home}，{when}",
  "Hide scores until I ask": "在我要求前隐藏比分",
  "Scores and winners stay covered until you open a game and show them.":
    "比分和胜者会一直遮住，直到你打开比赛并选择显示。",
  "Market odds": "市场赔率",
  "Hide odds": "隐藏赔率",
  "View market": "查看市场",
  "Fetched {time}": "获取于 {time}",
  "Market-implied probabilities. Prices can change; this is not a prediction.":
    "由市场推算的概率。价格可能变动；这不是预测。",
  Where: "地点",
  Crowd: "观众人数",
  Weather: "天气",
  Officials: "裁判",
  "Ones to watch": "值得关注",
  "Top performers": "最佳表现",
  Plays: "比赛过程",
  "Match facts": "比赛信息",
  "Key moments": "关键时刻",
  "Every play": "全部过程",
  "Show the score": "显示比分",
  "Add to Multiview": "添加到多画面",
  "{name} is ready in Multiview": "{name} 已在多画面中就绪",
  "Open on Polymarket": "在 Polymarket 上打开",
  "Your profiles, settings, themes, teams and lists stay the same on all your devices.":
    "你的个人资料、设置、主题、球队和列表在所有设备上保持一致。",
  "Turn it off here to give this device a look of its own.":
    "在这里关闭，可让此设备使用自己的外观。",
  "Everything stays on this device. It just stops following your other ones.":
    "所有内容都保留在此设备上，只是不再跟随你的其他设备。",
  "Scan this, or open github.com/login/device, and enter the code.":
    "扫描此码，或打开 github.com/login/device，然后输入代码。",
  "Address of GitHub's sign-in page": "GitHub 登录页面的地址",
  "Waiting for GitHub": "正在等待 GitHub",
  "Pier goes on by itself once GitHub has said yes.": "GitHub 同意后，Pier 会自动继续。",
  "Signing in works in the Pier app, not on this web page.":
    "登录功能在 Pier 应用中可用，在此网页上不可用。",
  "Shows a code to enter on your phone.": "显示一个代码，供你在手机上输入。",
  "Getting a code…": "正在获取代码…",
  "Sign out of GitHub?": "要退出 GitHub 登录吗？",
  "1 source hidden as fake, mismatched or outside your limits":
    "已隐藏 1 个来源：虚假、不匹配或超出你的限制",
  "{n} sources hidden as fake, mismatched or outside your limits":
    "已隐藏 {n} 个来源：虚假、不匹配或超出你的限制",
  "Pier in a browser can't open torrents by itself. Add TorBox or another debrid service in Settings, or pick another source.":
    "浏览器中的 Pier 无法自行打开种子。请在设置中添加 TorBox 或其他 debrid 服务，或选择其他来源。",
  "Community": "社区",
  "Enter this code at github.com/login/device": "在 github.com/login/device 输入此代码",
  "Copy code and open GitHub": "复制代码并打开 GitHub",
  "Copied. Paste it on GitHub; Pier goes on by itself.":
    "已复制。将其粘贴到 GitHub；Pier 会自动继续。",
  "Sign in once on each device and your profiles, settings, themes, teams and lists stay the same on all of them.":
    "在每台设备上登录一次，你的个人资料、设置、主题、球队和列表就会在所有设备上保持一致。",
  "Everything is kept in a secret gist of your own GitHub account.":
    "所有内容都保存在你自己 GitHub 账号的私密 gist 中。",
  "Only for public profiles and shared themes. This sign-in is run by harborcommunity.site and is separate from your Pier account.": "仅用于公开个人资料和共享主题。此登录由 harborcommunity.site 运营，与你的 Pier 账号相互独立。",
  "Some recordings could not be moved to the Trash.": "部分录制内容无法移到废纸篓。",
  "Move {n} to the Trash": "将 {n} 项移到废纸篓",
  "Move to the Trash": "移到废纸篓",
  "A relay is optional: Watch Together works without one. Listen together needs one, and uses the public one if you have none.": "中继是可选的：“一起看”不需要中继。“一起听”需要中继，如果你没有，则使用社区的中继。",
  "Some recordings could not be moved to the Recycle Bin.": "部分录像无法移到回收站。",
  "Move {n} to the Recycle Bin": "将 {n} 个移到回收站",
  "Move to the Recycle Bin": "移到回收站",
  "Apple TVs and AirPlay 2 TVs that ask for a code aren't listed here: Windows has no AirPlay. Use a Chromecast, Roku or DLNA TV, or Pier on the Apple TV.":
    "需要输入代码的 Apple TV 和 AirPlay 2 电视不会显示在这里：Windows 没有 AirPlay。请使用 Chromecast、Roku 或 DLNA 电视，或 Apple TV 上的 Pier。",
  "This PC can't make subtitles from the sound.": "这台电脑无法根据声音制作字幕。",
  "This PC can't turn {language} speech into text.": "这台电脑无法将{language}语音转换为文字。",
  "To write subtitles from the sound, Pier needs the Whisper speech files. That is one download of about {size} MB, for all languages. The sound is turned into text on this PC and goes nowhere else. Download them now?":
    "要根据声音编写字幕，Pier 需要 Whisper 语音文件。只需下载一次，约 {size} MB，适用于所有语言。声音在这台电脑上转换为文字，不会发送到其他地方。现在下载吗？",
  "When a video has no subtitles, Subling asks whether to write them from what is said. You can always start it yourself in Subling's subtitle menu. The sound never leaves this PC.":
    "视频没有字幕时，Subling 会询问是否根据说话内容编写字幕。你随时可以在 Subling 的字幕菜单中自行开始。声音绝不会离开这台电脑。",
  "Delete the speech files ({size} MB)": "删除语音文件（{size} MB）",
  "Subtitles are being made right now. Stop them first, then delete the files.":
    "正在制作字幕。请先停止，再删除文件。",
  "The speech files couldn't be deleted.": "无法删除语音文件。",
};

export default catchUp;
