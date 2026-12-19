import { windowsTexts } from "../../windows";

// Apple Music, played through the Music app.
const appleMusic: Record<string, string> = {
  "music.appleMusic.title": "Biblioteca do Apple Music",
  "music.appleMusic.intro":
    "Explore e reproduza as playlists, músicas e álbuns do app Música deste Mac. Clique em Conectar e permita que o Pier controle o Música quando o macOS perguntar.",
  "music.appleMusic.audio":
    "O Apple Music toca pelo app Música, então o equalizador, o crossfade, os alto-falantes e os downloads do Pier não se aplicam a ele.",
  "music.appleMusic.refresh": "Atualizar",
  "music.appleMusic.empty":
    "Ainda não há nada na sua biblioteca. Adicione músicas ou playlists no app Música e atualize.",
  "music.appleMusic.connecting":
    "Lendo sua biblioteca do Música. Se o macOS perguntar se o Pier pode controlar o Música, escolha Permitir.",
  "music.appleMusic.missing": "O app Música não foi encontrado neste Mac.",
  "music.appleMusic.permission":
    "O Pier não tem permissão para controlar o Música. Abra Ajustes do Sistema, Privacidade e Segurança, Automação, ative Música em Pier e conecte de novo.",
  "music.appleMusic.unreachable":
    "O Pier não conseguiu acessar o app Música. Abra o Música e tente de novo.",
  "music.appleMusic.timeout":
    "O app Música demorou demais para responder. Veja se ele está mostrando uma mensagem e tente de novo.",
  "music.appleMusic.failed": "O app Música não conseguiu fazer isso. Tente de novo.",
  "music.appleMusic.gone": "Esta música não está mais na sua biblioteca. Atualize o Apple Music.",
  "music.appleMusic.notConnected": "Conecte primeiro o Apple Music em Conexões.",
  "music.appleMusic.wontStart":
    "O Música não iniciou esta faixa. Abra o Música e verifique se você está conectado, se a assinatura está ativa e se a faixa toca lá.",
  "music.appleMusic.outside":
    "O Apple Music toca dentro do app Música, então não pode ser usado aqui.",
  "music.appleMusic.row.playlists": "Playlists do Apple Music",
  "music.appleMusic.row.recent": "Adicionados recentemente no Apple Music",
  "music.appleMusic.row.favorites": "Favoritos do Apple Music",
  "music.appleMusic.row.albums": "Álbuns do Apple Music",
  "music.appleMusic.row.artists": "Artistas do Apple Music",
  "music.appleMusic.row.artist-albums": "Álbuns",
  "music.cast.appleMusic":
    "O Apple Music toca dentro do app Música e não pode ser enviado pelo Pier. Use o AirPlay no Música.",
  "music.appleMusic.appOnly":
    "O Pier pode mostrar e controlar o que o app Apple Music está tocando. O Windows não permite ler sua biblioteca nem iniciar músicas nele. Para isso, sua música precisa estar no iTunes para Windows.",
  "music.appleMusic.itunesEmpty":
    "O iTunes não tem músicas. Se você usa o app Apple Music, sua biblioteca foi movida para lá, onde o Pier não pode lê-la.",
  "music.appleMusic.app.title": "Tocando no app Apple Music",
  "music.appleMusic.app.nothing": "Nada está tocando no app Apple Music.",
  "music.appleMusic.app.failed": "O app Apple Music não fez isso. Tente de novo.",
  "music.appleMusic.app.open": "Abrir o Apple Music",
};

/** iTunes takes the place of the Music app there. */
export const onWindows: Record<string, string> = {
  "music.appleMusic.intro":
    "Navegue e toque as playlists, músicas e álbuns do iTunes neste PC. O Pier abre o iTunes para lê-los.",
  "music.appleMusic.audio":
    "O Apple Music toca pelo iTunes, então o equalizador, o crossfade, os alto-falantes e os downloads do Pier não se aplicam.",
  "music.appleMusic.empty":
    "Ainda não há nada na sua biblioteca do iTunes. Adicione músicas ou playlists no iTunes e atualize.",
  "music.appleMusic.connecting":
    "Lendo sua biblioteca do iTunes. Se for grande, pode levar alguns minutos.",
  "music.appleMusic.missing":
    "O iTunes não foi encontrado neste PC. O Pier lê e toca sua biblioteca do Apple Music pelo iTunes para Windows.",
  "music.appleMusic.unreachable":
    "O Pier não conseguiu acessar o iTunes. Abra o iTunes e tente de novo.",
  "music.appleMusic.timeout":
    "O iTunes demorou demais para responder. Veja se ele está mostrando uma mensagem e tente de novo.",
  "music.appleMusic.failed": "O iTunes não conseguiu fazer isso. Tente de novo.",
  "music.appleMusic.gone":
    "Esta música não está mais na sua biblioteca do iTunes. Atualize o Apple Music.",
  "music.appleMusic.wontStart":
    "O iTunes não iniciou esta música. Abra o iTunes e confira se você está conectado, se sua assinatura está ativa e se a música toca lá.",
  "music.appleMusic.outside": "O Apple Music toca dentro do iTunes, então não pode ser usado aqui.",
  "music.cast.appleMusic":
    "O Apple Music toca dentro do iTunes e não pode ser enviado pelo Pier. Use o AirPlay no iTunes.",
};

export default { ...appleMusic, ...windowsTexts(onWindows) };
