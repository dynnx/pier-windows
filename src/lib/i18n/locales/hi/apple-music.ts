import { windowsTexts } from "../../windows";

// Apple Music, played through the Music app.
const appleMusic: Record<string, string> = {
  "music.appleMusic.title": "Apple Music लाइब्रेरी",
  "music.appleMusic.intro":
    "इस Mac के Music ऐप की प्लेलिस्ट, गाने और एल्बम देखें और चलाएँ। कनेक्ट दबाएँ, फिर macOS के पूछने पर Pier को Music नियंत्रित करने की अनुमति दें।",
  "music.appleMusic.audio":
    "Apple Music, Music ऐप से चलता है, इसलिए Pier का इक्वलाइज़र, क्रॉसफ़ेड, स्पीकर और डाउनलोड इस पर लागू नहीं होते।",
  "music.appleMusic.refresh": "रीफ़्रेश करें",
  "music.appleMusic.empty":
    "आपकी लाइब्रेरी में अभी कुछ नहीं है। Music ऐप में गाने या प्लेलिस्ट जोड़ें, फिर रीफ़्रेश करें।",
  "music.appleMusic.connecting":
    "आपकी Music लाइब्रेरी पढ़ी जा रही है। अगर macOS पूछे कि क्या Pier, Music को नियंत्रित कर सकता है, तो अनुमति दें चुनें।",
  "music.appleMusic.missing": "इस Mac पर Music ऐप नहीं मिला।",
  "music.appleMusic.permission":
    "Pier को Music नियंत्रित करने की अनुमति नहीं है। सिस्टम सेटिंग्स, फिर गोपनीयता और सुरक्षा, फिर ऑटोमेशन खोलें, Pier के नीचे Music चालू करें और दोबारा कनेक्ट करें।",
  "music.appleMusic.unreachable":
    "Pier, Music ऐप तक नहीं पहुँच सका। Music खोलें, फिर दोबारा कोशिश करें।",
  "music.appleMusic.timeout":
    "Music ऐप ने जवाब देने में बहुत समय लिया। देखें कि वह कोई संदेश तो नहीं दिखा रहा, फिर दोबारा कोशिश करें।",
  "music.appleMusic.failed": "Music ऐप यह नहीं कर सका। दोबारा कोशिश करें।",
  "music.appleMusic.gone": "यह गाना अब आपकी लाइब्रेरी में नहीं है। Apple Music रीफ़्रेश करें।",
  "music.appleMusic.notConnected": "पहले कनेक्शन में Apple Music कनेक्ट करें।",
  "music.appleMusic.wontStart":
    "Music ने यह गाना शुरू नहीं किया। Music खोलें और देखें कि आप साइन इन हैं, सदस्यता चालू है और गाना वहाँ चलता है।",
  "music.appleMusic.outside":
    "Apple Music, Music ऐप के अंदर चलता है, इसलिए इसे यहाँ इस्तेमाल नहीं किया जा सकता।",
  "music.appleMusic.row.playlists": "Apple Music प्लेलिस्ट",
  "music.appleMusic.row.recent": "Apple Music में हाल ही में जोड़े गए",
  "music.appleMusic.row.favorites": "Apple Music पसंदीदा",
  "music.appleMusic.row.albums": "Apple Music एल्बम",
  "music.appleMusic.row.artists": "Apple Music कलाकार",
  "music.appleMusic.row.artist-albums": "एल्बम",
  "music.cast.appleMusic":
    "Apple Music, Music ऐप के अंदर चलता है और Pier से नहीं भेजा जा सकता। Music में AirPlay इस्तेमाल करें।",
  "music.appleMusic.appOnly":
    "Pier दिखा और नियंत्रित कर सकता है कि Apple Music ऐप में क्या चल रहा है। Windows उसे वहाँ आपकी लाइब्रेरी पढ़ने या गाने शुरू करने नहीं देता। इसके लिए आपका संगीत Windows वाले iTunes में होना चाहिए।",
  "music.appleMusic.itunesEmpty":
    "iTunes में कोई गाना नहीं है। अगर आप Apple Music ऐप इस्तेमाल करते हैं, तो आपकी लाइब्रेरी वहाँ चली गई है और Pier उसे नहीं पढ़ सकता।",
  "music.appleMusic.app.title": "Apple Music ऐप में चल रहा है",
  "music.appleMusic.app.nothing": "Apple Music ऐप में कुछ नहीं चल रहा।",
  "music.appleMusic.app.failed": "Apple Music ऐप ने यह नहीं किया। दोबारा कोशिश करें।",
  "music.appleMusic.app.open": "Apple Music खोलें",
};

/** iTunes takes the place of the Music app there. */
export const onWindows: Record<string, string> = {
  "music.appleMusic.intro":
    "इस PC के iTunes की प्लेलिस्ट, गाने और एल्बम देखें और चलाएँ। उन्हें पढ़ने के लिए Pier iTunes खोलता है।",
  "music.appleMusic.audio":
    "Apple Music, iTunes से चलता है, इसलिए Pier का इक्वलाइज़र, क्रॉसफ़ेड, स्पीकर और डाउनलोड उस पर लागू नहीं होते।",
  "music.appleMusic.empty":
    "आपकी iTunes लाइब्रेरी में अभी कुछ नहीं है। iTunes में गाने या प्लेलिस्ट जोड़ें, फिर रीफ़्रेश करें।",
  "music.appleMusic.connecting":
    "आपकी iTunes लाइब्रेरी पढ़ी जा रही है। बड़ी लाइब्रेरी में कुछ मिनट लग सकते हैं।",
  "music.appleMusic.missing":
    "इस PC पर iTunes नहीं मिला। Pier आपकी Apple Music लाइब्रेरी को Windows वाले iTunes से पढ़ता और चलाता है।",
  "music.appleMusic.unreachable":
    "Pier iTunes तक नहीं पहुँच सका। iTunes खोलें, फिर दोबारा कोशिश करें।",
  "music.appleMusic.timeout":
    "iTunes ने जवाब देने में बहुत देर लगाई। देखें कि वह कोई संदेश तो नहीं दिखा रहा, फिर दोबारा कोशिश करें।",
  "music.appleMusic.failed": "iTunes यह नहीं कर सका। दोबारा कोशिश करें।",
  "music.appleMusic.gone":
    "यह गाना अब आपकी iTunes लाइब्रेरी में नहीं है। Apple Music रीफ़्रेश करें।",
  "music.appleMusic.wontStart":
    "iTunes ने यह गाना शुरू नहीं किया। iTunes खोलें और देखें कि आप साइन इन हैं, सदस्यता चालू है और गाना वहाँ चलता है।",
  "music.appleMusic.outside":
    "Apple Music, iTunes के अंदर चलता है, इसलिए इसे यहाँ इस्तेमाल नहीं किया जा सकता।",
  "music.cast.appleMusic":
    "Apple Music, iTunes के अंदर चलता है और Pier से नहीं भेजा जा सकता। iTunes में AirPlay इस्तेमाल करें।",
};

export default { ...appleMusic, ...windowsTexts(onWindows) };
