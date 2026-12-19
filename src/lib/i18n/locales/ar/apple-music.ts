import { windowsTexts } from "../../windows";

// Apple Music, played through the Music app.
const appleMusic: Record<string, string> = {
  "music.appleMusic.title": "مكتبة Apple Music",
  "music.appleMusic.intro":
    "تصفّح وشغّل قوائم التشغيل والأغاني والألبومات من تطبيق الموسيقى على هذا الـ Mac. اضغط على «اتصال»، ثم اسمح لـ Pier بالتحكم في الموسيقى عندما يسألك macOS.",
  "music.appleMusic.audio":
    "يعمل Apple Music عبر تطبيق الموسيقى، لذلك لا ينطبق عليه معادل الصوت والتلاشي ومكبرات الصوت والتنزيلات في Pier.",
  "music.appleMusic.refresh": "تحديث",
  "music.appleMusic.empty":
    "لا يوجد شيء في مكتبتك بعد. أضف أغاني أو قوائم تشغيل في تطبيق الموسيقى، ثم حدّث.",
  "music.appleMusic.connecting":
    "جارٍ قراءة مكتبة الموسيقى. إذا سأل macOS عمّا إذا كان بإمكان Pier التحكم في الموسيقى، فاختر «سماح».",
  "music.appleMusic.missing": "لم يُعثر على تطبيق الموسيقى على هذا الـ Mac.",
  "music.appleMusic.permission":
    "غير مسموح لـ Pier بالتحكم في الموسيقى. افتح إعدادات النظام، ثم الخصوصية والأمن، ثم الأتمتة، وفعّل الموسيقى تحت Pier، ثم اتصل مجددًا.",
  "music.appleMusic.unreachable":
    "تعذّر على Pier الوصول إلى تطبيق الموسيقى. افتح الموسيقى ثم حاول مجددًا.",
  "music.appleMusic.timeout":
    "استغرق تطبيق الموسيقى وقتًا طويلًا للرد. تحقق مما إذا كان يعرض رسالة، ثم حاول مجددًا.",
  "music.appleMusic.failed": "تعذّر على تطبيق الموسيقى تنفيذ ذلك. حاول مجددًا.",
  "music.appleMusic.gone": "لم تعد هذه الأغنية في مكتبتك. حدّث Apple Music.",
  "music.appleMusic.notConnected": "وصّل Apple Music من «الاتصالات» أولًا.",
  "music.appleMusic.wontStart":
    "لم يبدأ تطبيق الموسيقى هذه الأغنية. افتح الموسيقى وتأكد من تسجيل دخولك وأن اشتراكك فعّال وأن الأغنية تعمل هناك.",
  "music.appleMusic.outside": "يعمل Apple Music داخل تطبيق الموسيقى، لذلك لا يمكن استخدامه هنا.",
  "music.appleMusic.row.playlists": "قوائم تشغيل Apple Music",
  "music.appleMusic.row.recent": "المضاف حديثًا في Apple Music",
  "music.appleMusic.row.favorites": "مفضلات Apple Music",
  "music.appleMusic.row.albums": "ألبومات Apple Music",
  "music.appleMusic.row.artists": "فنانو Apple Music",
  "music.appleMusic.row.artist-albums": "الألبومات",
  "music.cast.appleMusic":
    "يعمل Apple Music داخل تطبيق الموسيقى ولا يمكن إرساله من Pier. استخدم AirPlay في الموسيقى.",
  "music.appleMusic.appOnly":
    "يمكن لـ Pier عرض ما يشغّله تطبيق Apple Music والتحكم فيه. لا يسمح Windows بقراءة مكتبتك أو بدء الأغاني هناك. لذلك يجب أن تكون موسيقاك في iTunes لنظام Windows.",
  "music.appleMusic.itunesEmpty":
    "لا توجد أغانٍ في iTunes. إذا كنت تستخدم تطبيق Apple Music فقد انتقلت مكتبتك إليه ولا يستطيع Pier قراءتها.",
  "music.appleMusic.app.title": "يعمل الآن في تطبيق Apple Music",
  "music.appleMusic.app.nothing": "لا شيء يعمل في تطبيق Apple Music.",
  "music.appleMusic.app.failed": "لم ينفّذ تطبيق Apple Music ذلك. حاول مجددًا.",
  "music.appleMusic.app.open": "فتح Apple Music",
};

/** iTunes takes the place of the Music app there. */
export const onWindows: Record<string, string> = {
  "music.appleMusic.intro":
    "تصفّح وشغّل قوائم التشغيل والأغاني والألبومات من iTunes على هذا الكمبيوتر. يفتح Pier برنامج iTunes لقراءتها.",
  "music.appleMusic.audio":
    "يعمل Apple Music عبر iTunes، لذلك لا ينطبق عليه موازن الصوت والتداخل ومكبرات الصوت والتنزيلات في Pier.",
  "music.appleMusic.empty": "لا شيء في مكتبة iTunes بعد. أضف أغاني أو قوائم تشغيل في iTunes ثم حدّث.",
  "music.appleMusic.connecting": "تجري قراءة مكتبة iTunes. قد تستغرق المكتبة الكبيرة بضع دقائق.",
  "music.appleMusic.missing":
    "لم يُعثر على iTunes على هذا الكمبيوتر. يقرأ Pier مكتبة Apple Music ويشغّلها عبر iTunes لنظام Windows.",
  "music.appleMusic.unreachable": "تعذّر على Pier الوصول إلى iTunes. افتح iTunes ثم حاول مجددًا.",
  "music.appleMusic.timeout":
    "استغرق iTunes وقتًا طويلًا للرد. تحقق مما إذا كان يعرض رسالة ثم حاول مجددًا.",
  "music.appleMusic.failed": "لم يتمكن iTunes من تنفيذ ذلك. حاول مجددًا.",
  "music.appleMusic.gone": "لم تعد هذه الأغنية في مكتبة iTunes. حدّث Apple Music.",
  "music.appleMusic.wontStart":
    "لم يبدأ iTunes هذه الأغنية. افتح iTunes وتأكد من تسجيل الدخول وأن اشتراكك نشط وأن الأغنية تعمل هناك.",
  "music.appleMusic.outside": "يعمل Apple Music داخل iTunes، لذلك لا يمكن استخدامه هنا.",
  "music.cast.appleMusic":
    "يعمل Apple Music داخل iTunes ولا يمكن إرساله من Pier. استخدم AirPlay في iTunes.",
};

export default { ...appleMusic, ...windowsTexts(onWindows) };
