// Words from many screens that had no translation yet, caught up on 2026-12-18.
const catchUp: Record<string, string> = {
  "Close Harbor and reopen Pier to bring over your profiles and sign-ins.":
    "أغلق Harbor ثم افتح Pier من جديد لنقل ملفاتك الشخصية وعمليات تسجيل الدخول.",
  "Close Harbor and reopen Pier to bring over the rest of your sign-ins and settings.":
    "أغلق Harbor ثم افتح Pier من جديد لنقل بقية عمليات تسجيل الدخول والإعدادات.",
  "If it does not show up, allow Pier on private networks in Windows Firewall.":
    "إذا لم يظهر، فاسمح لـ Pier على الشبكات الخاصة في جدار حماية Windows.",
  "Another app on this PC is using port {WEB_PORT}, so Pier can't be opened from other devices. Close that app, then check again.":
    "يستخدم تطبيق آخر على هذا الكمبيوتر المنفذ {WEB_PORT}، لذا لا يمكن فتح Pier من أجهزة أخرى. أغلق ذلك التطبيق ثم تحقق مرة أخرى.",
  "open Pier": "فتح Pier",
  "Pier is locked": "Pier مقفل",
  Unlock: "إلغاء القفل",
  "Home couldn't load right now": "تعذّر تحميل الصفحة الرئيسية الآن",
  "Use offline mode": "استخدام وضع عدم الاتصال",
  "Sync and account": "المزامنة والحساب",
  "Sign in with GitHub": "تسجيل الدخول عبر GitHub",
  "Synced as {name}": "تمت المزامنة باسم {name}",
  "Not synced": "غير متزامن",
  "{n} new episodes": "حلقات جديدة: {n}",
  "S{s} E{e} comes out {when}": "S{s} E{e} تصدر {when}",
  "Always show": "إظهار دائمًا",
  "Single episodes first": "الحلقات المفردة أولًا",
  "Let the safety filter decide": "ترك القرار لمرشّح الأمان",
  "Filmed in a cinema": "مصوّر داخل سينما",
  "Below your lowest quality": "أقل من أدنى جودة لديك",
  "Above your highest quality": "أعلى من أقصى جودة لديك",
  "Larger than your limit": "أكبر من الحد الذي حددته",
  "A whole season, not this episode": "موسم كامل، وليس هذه الحلقة",
  "Nothing to play in it": "لا يوجد فيه ما يمكن تشغيله",
  "A message from the addon, not a video": "رسالة من الإضافة، وليست فيديو",
  "Not a video file": "ليس ملف فيديو",
  "Trailer or extra": "إعلان أو مادة إضافية",
  "From a group known for fakes": "من مجموعة معروفة بالملفات المزيفة",
  "Could be a harmful file": "قد يكون ملفًا ضارًا",
  "Too small to be the real video": "أصغر من أن يكون الفيديو الحقيقي",
  "Claims a quality that is not out yet": "يدّعي جودة لم تصدر بعد",
  "A different title": "عنوان مختلف",
  "A different year": "سنة مختلفة",
  "A different season": "موسم مختلف",
  "A different episode": "حلقة مختلفة",
  "Not in your languages": "ليس بلغاتك",
  "Looks like a fake": "يبدو مزيفًا",
  "Did not pass the checks": "لم يجتز الفحوصات",
  "No name": "بلا اسم",
  "GitHub wants you to sign in again.": "يطلب GitHub تسجيل الدخول مرة أخرى.",
  "The sync file on GitHub can't be read, so it is left alone.":
    "تعذّرت قراءة ملف المزامنة على GitHub، لذلك تُرك كما هو.",
  "GitHub asks for a break. Pier tries again by itself.":
    "يطلب GitHub التوقف قليلًا. سيحاول Pier مجددًا تلقائيًا.",
  "The last sync didn't work. Pier tries again by itself.":
    "لم تنجح المزامنة الأخيرة. سيحاول Pier مجددًا تلقائيًا.",
  "Only profiles are synced while Nuvio is your account provider.":
    "تتم مزامنة الملفات الشخصية فقط ما دام Nuvio هو مزوّد حسابك.",
  "Not synced yet.": "لم تتم المزامنة بعد.",
  "Open last channels": "فتح آخر القنوات",
  "Best quality": "أفضل جودة",
  "When Pier opens": "عند فتح Pier",
  "Open Pier on": "فتح Pier على",
  "The page you see first.": "الصفحة التي تراها أولًا.",
  "Lock Pier": "قفل Pier",
  "Asks for Touch ID, your password or your profile's PIN when Pier opens.":
    "يطلب Touch ID أو كلمة مرورك أو رمز PIN لملفك الشخصي عند فتح Pier.",
  "Asks for Windows Hello or your profile's PIN when Pier opens.":
    "يطلب Windows Hello أو رمز PIN لملفك الشخصي عند فتح Pier.",
  "The window and taskbar icon changes right away. Shortcuts and pinned icons keep the usual one.":
    "تتغيّر أيقونة النافذة وشريط المهام على الفور. وتحتفظ الاختصارات والأيقونات المثبّتة بالأيقونة المعتادة.",
  "Asks for your profile's PIN when Pier opens.": "يطلب رمز PIN لملفك الشخصي عند فتح Pier.",
  "Give your profile a PIN first.": "عيّن أولًا رمز PIN لملفك الشخصي.",
  "Live TV watch history": "سجل مشاهدة البث المباشر",
  "The channels under Recent and Most watched. Favorites and pins stay.":
    "القنوات ضمن «الأحدث» و«الأكثر مشاهدة». تبقى المفضّلة والمثبّتة.",
  "Your own app ID": "معرّف التطبيق الخاص بك",
  "App ID": "معرّف التطبيق",
  "Optional. Use an app you made at anilist.co/settings/developer, with https://anilist.co/api/v2/oauth/pin as its redirect. It is used the next time you connect; leave it empty for Pier's.":
    "اختياري. استخدم تطبيقًا أنشأته على anilist.co/settings/developer، مع https://anilist.co/api/v2/oauth/pin كعنوان لإعادة التوجيه. يُستخدم في المرة القادمة التي تتصل فيها؛ اتركه فارغًا لاستخدام تطبيق Pier.",
  "Optional. Use an app you made at myanimelist.net/apiconfig, of type Other. After signing in, paste the address of the page you land on. It is used the next time you connect; leave it empty for Pier's.":
    "اختياري. استخدم تطبيقًا أنشأته على myanimelist.net/apiconfig من النوع Other. بعد تسجيل الدخول، الصق عنوان الصفحة التي تصل إليها. يُستخدم في المرة القادمة التي تتصل فيها؛ اتركه فارغًا لاستخدام تطبيق Pier.",
  "Quality and size": "الجودة والحجم",
  "Simple limits for every list of sources. If a quality, size or season limit would leave nothing, Pier shows what there is. The picker always says what was hidden and why.":
    "حدود بسيطة لكل قوائم المصادر. إذا كان حد الجودة أو الحجم أو الموسم لن يُبقي شيئًا، يعرض Pier المتاح. تذكر نافذة الاختيار دائمًا ما أُخفي وسبب ذلك.",
  "Lowest quality": "أدنى جودة",
  "Highest quality": "أقصى جودة",
  "Largest file": "أكبر ملف",
  "Whole seasons are not counted, because their size says little about one episode.":
    "لا تُحتسب المواسم الكاملة، لأن حجمها لا يدل كثيرًا على حجم حلقة واحدة.",
  "Whole seasons in one file": "مواسم كاملة في ملف واحد",
  "Some sources hold a full season. Pier plays the right episode out of them.":
    "بعض المصادر تحتوي على موسم كامل. يشغّل Pier الحلقة الصحيحة منها.",
  "Hide cinema recordings": "إخفاء تسجيلات السينما",
  "Leaves out films recorded with a camera in a cinema, even when there is nothing else.":
    "يستبعد الأفلام المسجّلة بكاميرا داخل السينما، حتى عند عدم وجود غيرها.",
  "Prefer HDR": "تفضيل HDR",
  "Puts HDR and Dolby Vision ahead of other sources of the same quality. Turn it off if your screen does not show HDR.":
    "يضع HDR وDolby Vision قبل المصادر الأخرى ذات الجودة نفسها. أوقفه إذا كانت شاشتك لا تعرض HDR.",
  "Tell me about new episodes": "أخبرني بالحلقات الجديدة",
  "For the shows in Continue Watching, while Pier is open. A show with its own reminder keeps using that one. Off by default.":
    "للمسلسلات في «متابعة المشاهدة» أثناء فتح Pier. المسلسل الذي له تذكير خاص يستمر في استخدامه. متوقف افتراضيًا.",
  "When it's out": "عند صدورها",
  "15 min before": "قبل 15 دقيقة",
  "{voice} isn't answering right now. Try again, or pick another voice.":
    "{voice} لا يستجيب الآن. حاول مرة أخرى أو اختر صوتًا آخر.",
  "There is nothing to read aloud on this page.": "لا يوجد ما يُقرأ بصوت عالٍ في هذه الصفحة.",
  "The voice service is slow right now. Still trying…": "خدمة الصوت بطيئة الآن. ما زلنا نحاول…",
  "{voice} isn't answering right now, so your device's own voice is reading.":
    "{voice} لا يستجيب الآن، لذلك يقرأ صوت جهازك.",
  "None of your sources has a book that matches.": "لا يوجد كتاب مطابق في أي من مصادرك.",
  "Some sources did not answer.": "لم تستجب بعض المصادر.",
  "nothing matching ({count} unrelated results hidden)":
    "لا شيء مطابق (نتائج غير ذات صلة مخفية: {count})",
  "nothing found": "لم يُعثر على شيء",
  "Open Library, Project Gutenberg, Unglue.it and the Internet Archive only carry free, mostly older books. Z-Library has most newer books.":
    "لا تقدّم Open Library وProject Gutenberg وUnglue.it وInternet Archive سوى كتب مجانية معظمها قديم. تضم Z-Library معظم الكتب الأحدث.",
  "Add Z-Library and search again": "إضافة Z-Library والبحث مجددًا",
  "Your library may have this book.": "قد يكون هذا الكتاب في مكتبتك.",
  "No free copy found.": "لم يُعثر على نسخة مجانية.",
  "Borrow from your library": "الاستعارة من مكتبتك",
  "Buy on Apple Books": "الشراء من Apple Books",
  "Watch two at once": "مشاهدة اثنين معًا",
  "{n} live now": "مباشر الآن: {n}",
  "{n} more today": "المزيد اليوم: {n}",
  "Next for you: {away} at {home}, {when}": "التالي لك: {away} على ملعب {home}، {when}",
  "Hide scores until I ask": "إخفاء النتائج حتى أطلبها",
  "Scores and winners stay covered until you open a game and show them.":
    "تبقى النتائج والفائزون مخفيين حتى تفتح مباراة وتُظهرهم.",
  "Market odds": "احتمالات السوق",
  "Hide odds": "إخفاء الاحتمالات",
  "View market": "عرض السوق",
  "Fetched {time}": "جُلبت في {time}",
  "Market-implied probabilities. Prices can change; this is not a prediction.":
    "احتمالات مستنتجة من السوق. قد تتغير الأسعار؛ هذا ليس توقعًا.",
  Where: "المكان",
  Crowd: "الحضور",
  Weather: "الطقس",
  Officials: "الحكام",
  "Ones to watch": "لاعبون يستحقون المتابعة",
  "Top performers": "أفضل أداء",
  Plays: "مجريات اللعب",
  "Match facts": "معلومات المباراة",
  "Key moments": "أبرز اللحظات",
  "Every play": "كل مجريات اللعب",
  "Show the score": "إظهار النتيجة",
  "Add to Multiview": "إضافة إلى العرض المتعدد",
  "{name} is ready in Multiview": "{name} جاهز في العرض المتعدد",
  "Open on Polymarket": "فتح على Polymarket",
  "Your profiles, settings, themes, teams and lists stay the same on all your devices.":
    "تبقى ملفاتك الشخصية وإعداداتك وسماتك وفرقك وقوائمك نفسها على كل أجهزتك.",
  "Turn it off here to give this device a look of its own.":
    "أوقفه هنا لتمنح هذا الجهاز مظهرًا خاصًا به.",
  "Everything stays on this device. It just stops following your other ones.":
    "يبقى كل شيء على هذا الجهاز. لكنه يتوقف عن متابعة أجهزتك الأخرى.",
  "Scan this, or open github.com/login/device, and enter the code.":
    "امسح هذا الرمز، أو افتح github.com/login/device، ثم أدخل الرمز.",
  "Address of GitHub's sign-in page": "عنوان صفحة تسجيل الدخول إلى GitHub",
  "Waiting for GitHub": "في انتظار GitHub",
  "Pier goes on by itself once GitHub has said yes.": "يتابع Pier تلقائيًا بمجرد موافقة GitHub.",
  "Signing in works in the Pier app, not on this web page.":
    "يعمل تسجيل الدخول في تطبيق Pier، وليس في صفحة الويب هذه.",
  "Shows a code to enter on your phone.": "يعرض رمزًا لإدخاله على هاتفك.",
  "Getting a code…": "جارٍ الحصول على رمز…",
  "Sign out of GitHub?": "تسجيل الخروج من GitHub؟",
  "1 source hidden as fake, mismatched or outside your limits":
    "أُخفي مصدر واحد لأنه مزيف أو غير مطابق أو خارج حدودك",
  "{n} sources hidden as fake, mismatched or outside your limits":
    "مصادر مخفية لأنها مزيفة أو غير مطابقة أو خارج حدودك: {n}",
  "Pier in a browser can't open torrents by itself. Add TorBox or another debrid service in Settings, or pick another source.":
    "لا يستطيع Pier في المتصفح فتح التورنت بنفسه. أضف TorBox أو خدمة debrid أخرى من الإعدادات، أو اختر مصدرًا آخر.",
  "Community": "المجتمع",
  "Enter this code at github.com/login/device": "أدخل هذا الرمز على github.com/login/device",
  "Copy code and open GitHub": "نسخ الرمز وفتح GitHub",
  "Copied. Paste it on GitHub; Pier goes on by itself.":
    "تم النسخ. الصقه على GitHub؛ وسيتابع Pier تلقائيًا.",
  "Sign in once on each device and your profiles, settings, themes, teams and lists stay the same on all of them.":
    "سجّل الدخول مرة واحدة على كل جهاز لتبقى ملفاتك الشخصية وإعداداتك وسماتك وفرقك وقوائمك نفسها على جميعها.",
  "Everything is kept in a secret gist of your own GitHub account.":
    "يُحفظ كل شيء في gist سري ضمن حسابك على GitHub.",
  "Only for public profiles and shared themes. This sign-in is run by harborcommunity.site and is separate from your Pier account.": "للملفات الشخصية العامة والسمات المشتركة فقط. يدير تسجيل الدخول هذا موقع harborcommunity.site، وهو منفصل عن حسابك في Pier.",
  "Some recordings could not be moved to the Trash.": "تعذّر نقل بعض التسجيلات إلى سلة المهملات.",
  "Move {n} to the Trash": "نقل {n} إلى سلة المهملات",
  "Move to the Trash": "نقل إلى سلة المهملات",
  "A relay is optional: Watch Together works without one. Listen together needs one, and uses the public one if you have none.": "المُرحِّل اختياري: «المشاهدة معًا» تعمل بدونه. أما «الاستماع معًا» فيحتاج إلى مُرحِّل، ويستخدم مُرحِّل المجتمع إن لم يكن لديك واحد.",
  "Some recordings could not be moved to the Recycle Bin.":
    "تعذّر نقل بعض التسجيلات إلى سلة المحذوفات.",
  "Move {n} to the Recycle Bin": "نقل {n} إلى سلة المحذوفات",
  "Move to the Recycle Bin": "نقل إلى سلة المحذوفات",
  "Apple TVs and AirPlay 2 TVs that ask for a code aren't listed here: Windows has no AirPlay. Use a Chromecast, Roku or DLNA TV, or Pier on the Apple TV.":
    "لا تظهر هنا أجهزة Apple TV وشاشات AirPlay 2 التي تطلب رمزًا، فلا يوجد AirPlay في Windows. استخدم شاشة Chromecast أو Roku أو DLNA، أو Pier على Apple TV.",
  "This PC can't make subtitles from the sound.": "لا يستطيع هذا الكمبيوتر إنشاء ترجمات من الصوت.",
  "This PC can't turn {language} speech into text.":
    "لا يستطيع هذا الكمبيوتر تحويل الكلام بلغة {language} إلى نص.",
  "To write subtitles from the sound, Pier needs the Whisper speech files. That is one download of about {size} MB, for all languages. The sound is turned into text on this PC and goes nowhere else. Download them now?":
    "لكتابة الترجمات من الصوت، يحتاج Pier إلى ملفات Whisper للتعرف على الكلام. وهي تنزيل واحد بحجم {size} ميغابايت تقريبًا لجميع اللغات. يُحوَّل الصوت إلى نص على هذا الكمبيوتر ولا يُرسل إلى أي مكان آخر. هل تريد تنزيلها الآن؟",
  "When a video has no subtitles, Subling asks whether to write them from what is said. You can always start it yourself in Subling's subtitle menu. The sound never leaves this PC.":
    "عندما لا تكون للفيديو ترجمات، يسألك Subling إن كنت تريد كتابتها مما يُقال. يمكنك دائمًا بدء ذلك بنفسك من قائمة الترجمة في Subling. لا يغادر الصوت هذا الكمبيوتر أبدًا.",
  "Delete the speech files ({size} MB)": "حذف ملفات التعرف على الكلام ({size} ميغابايت)",
  "Subtitles are being made right now. Stop them first, then delete the files.":
    "يجري إنشاء ترجمات الآن. أوقفها أولًا، ثم احذف الملفات.",
  "The speech files couldn't be deleted.": "تعذّر حذف ملفات التعرف على الكلام.",
};

export default catchUp;
