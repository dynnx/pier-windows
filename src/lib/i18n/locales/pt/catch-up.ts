// Words from many screens that had no translation yet, caught up on 2026-12-18.
const catchUp: Record<string, string> = {
  "Close Harbor and reopen Pier to bring over your profiles and sign-ins.":
    "Feche o Harbor e abra o Pier novamente para trazer seus perfis e logins.",
  "Close Harbor and reopen Pier to bring over the rest of your sign-ins and settings.":
    "Feche o Harbor e abra o Pier novamente para trazer o restante dos seus logins e configurações.",
  "If it does not show up, allow Pier on private networks in Windows Firewall.":
    "Se não aparecer, permita o Pier em redes privadas no Firewall do Windows.",
  "Another app on this PC is using port {WEB_PORT}, so Pier can't be opened from other devices. Close that app, then check again.":
    "Outro aplicativo neste PC usa a porta {WEB_PORT}, então o Pier não pode ser aberto em outros dispositivos. Feche-o e verifique novamente.",
  "open Pier": "abrir o Pier",
  "Pier is locked": "O Pier está bloqueado",
  Unlock: "Desbloquear",
  "Home couldn't load right now": "Não foi possível carregar o Início agora",
  "Use offline mode": "Usar o modo offline",
  "Sync and account": "Sincronização e conta",
  "Sign in with GitHub": "Entrar com o GitHub",
  "Synced as {name}": "Sincronizado como {name}",
  "Not synced": "Não sincronizado",
  "{n} new episodes": "{n} episódios novos",
  "S{s} E{e} comes out {when}": "S{s} E{e} estreia {when}",
  "Always show": "Sempre mostrar",
  "Single episodes first": "Episódios avulsos primeiro",
  "Let the safety filter decide": "Deixar o filtro de segurança decidir",
  "Filmed in a cinema": "Filmado em um cinema",
  "Below your lowest quality": "Abaixo da sua qualidade mínima",
  "Above your highest quality": "Acima da sua qualidade máxima",
  "Larger than your limit": "Maior que o seu limite",
  "A whole season, not this episode": "Uma temporada inteira, não este episódio",
  "Nothing to play in it": "Não há nada para reproduzir",
  "A message from the addon, not a video": "Uma mensagem do addon, não um vídeo",
  "Not a video file": "Não é um arquivo de vídeo",
  "Trailer or extra": "Trailer ou conteúdo extra",
  "From a group known for fakes": "De um grupo conhecido por falsificações",
  "Could be a harmful file": "Pode ser um arquivo nocivo",
  "Too small to be the real video": "Pequeno demais para ser o vídeo real",
  "Claims a quality that is not out yet": "Anuncia uma qualidade que ainda não saiu",
  "A different title": "Outro título",
  "A different year": "Outro ano",
  "A different season": "Outra temporada",
  "A different episode": "Outro episódio",
  "Not in your languages": "Não está nos seus idiomas",
  "Looks like a fake": "Parece falso",
  "Did not pass the checks": "Não passou nas verificações",
  "No name": "Sem nome",
  "GitHub wants you to sign in again.": "O GitHub pede que você entre novamente.",
  "The sync file on GitHub can't be read, so it is left alone.":
    "Não foi possível ler o arquivo de sincronização no GitHub, então ele fica como está.",
  "GitHub asks for a break. Pier tries again by itself.":
    "O GitHub pede uma pausa. O Pier tenta de novo sozinho.",
  "The last sync didn't work. Pier tries again by itself.":
    "A última sincronização não funcionou. O Pier tenta de novo sozinho.",
  "Only profiles are synced while Nuvio is your account provider.":
    "Só os perfis são sincronizados enquanto o Nuvio for o seu provedor de conta.",
  "Not synced yet.": "Ainda não sincronizado.",
  "Open last channels": "Abrir os últimos canais",
  "Best quality": "Melhor qualidade",
  "When Pier opens": "Ao abrir o Pier",
  "Open Pier on": "Abrir o Pier em",
  "The page you see first.": "A primeira página que você vê.",
  "Lock Pier": "Bloquear o Pier",
  "Asks for Touch ID, your password or your profile's PIN when Pier opens.":
    "Pede o Touch ID, sua senha ou o PIN do seu perfil ao abrir o Pier.",
  "Asks for Windows Hello or your profile's PIN when Pier opens.":
    "Pede o Windows Hello ou o PIN do seu perfil ao abrir o Pier.",
  "The window and taskbar icon changes right away. Shortcuts and pinned icons keep the usual one.":
    "O ícone da janela e da barra de tarefas muda na hora. Os atalhos e os ícones fixados mantêm o ícone de sempre.",
  "Asks for your profile's PIN when Pier opens.": "Pede o PIN do seu perfil ao abrir o Pier.",
  "Give your profile a PIN first.": "Defina primeiro um PIN para o seu perfil.",
  "Live TV watch history": "Histórico da TV ao vivo",
  "The channels under Recent and Most watched. Favorites and pins stay.":
    "Os canais em Recente e Mais assistidos. Os favoritos e os fixados ficam.",
  "Your own app ID": "Seu próprio ID de aplicativo",
  "App ID": "ID do aplicativo",
  "Optional. Use an app you made at anilist.co/settings/developer, with https://anilist.co/api/v2/oauth/pin as its redirect. It is used the next time you connect; leave it empty for Pier's.":
    "Opcional. Use um aplicativo criado em anilist.co/settings/developer, com https://anilist.co/api/v2/oauth/pin como redirecionamento. Ele será usado na próxima vez que você conectar; deixe vazio para usar o do Pier.",
  "Optional. Use an app you made at myanimelist.net/apiconfig, of type Other. After signing in, paste the address of the page you land on. It is used the next time you connect; leave it empty for Pier's.":
    "Opcional. Use um aplicativo criado em myanimelist.net/apiconfig, do tipo Other. Depois de entrar, cole o endereço da página em que você cair. Ele será usado na próxima vez que você conectar; deixe vazio para usar o do Pier.",
  "Quality and size": "Qualidade e tamanho",
  "Simple limits for every list of sources. If a quality, size or season limit would leave nothing, Pier shows what there is. The picker always says what was hidden and why.":
    "Limites simples para todas as listas de fontes. Se um limite de qualidade, tamanho ou temporada não deixasse nada, o Pier mostra o que existe. O seletor sempre diz o que foi ocultado e por quê.",
  "Lowest quality": "Qualidade mínima",
  "Highest quality": "Qualidade máxima",
  "Largest file": "Maior arquivo",
  "Whole seasons are not counted, because their size says little about one episode.":
    "Temporadas inteiras não contam, porque o tamanho delas diz pouco sobre um episódio.",
  "Whole seasons in one file": "Temporadas inteiras em um arquivo",
  "Some sources hold a full season. Pier plays the right episode out of them.":
    "Algumas fontes trazem uma temporada completa. O Pier reproduz o episódio certo.",
  "Hide cinema recordings": "Ocultar gravações de cinema",
  "Leaves out films recorded with a camera in a cinema, even when there is nothing else.":
    "Deixa de fora os filmes gravados com câmera em um cinema, mesmo que não haja outra opção.",
  "Prefer HDR": "Preferir HDR",
  "Puts HDR and Dolby Vision ahead of other sources of the same quality. Turn it off if your screen does not show HDR.":
    "Coloca HDR e Dolby Vision à frente de outras fontes da mesma qualidade. Desative se a sua tela não mostra HDR.",
  "Tell me about new episodes": "Avisar sobre episódios novos",
  "For the shows in Continue Watching, while Pier is open. A show with its own reminder keeps using that one. Off by default.":
    "Para as séries em Continuar Assistindo, enquanto o Pier estiver aberto. Uma série com lembrete próprio continua usando o dela. Desativado por padrão.",
  "When it's out": "Quando sair",
  "15 min before": "15 min antes",
  "{voice} isn't answering right now. Try again, or pick another voice.":
    "{voice} não está respondendo agora. Tente de novo ou escolha outra voz.",
  "There is nothing to read aloud on this page.": "Não há nada para ler em voz alta nesta página.",
  "The voice service is slow right now. Still trying…":
    "O serviço de voz está lento agora. Ainda tentando…",
  "{voice} isn't answering right now, so your device's own voice is reading.":
    "{voice} não está respondendo agora, então a voz do seu dispositivo está lendo.",
  "None of your sources has a book that matches.":
    "Nenhuma das suas fontes tem um livro correspondente.",
  "Some sources did not answer.": "Algumas fontes não responderam.",
  "nothing matching ({count} unrelated results hidden)":
    "nada correspondente ({count} resultados sem relação ocultos)",
  "nothing found": "nada encontrado",
  "Open Library, Project Gutenberg, Unglue.it and the Internet Archive only carry free, mostly older books. Z-Library has most newer books.":
    "Open Library, Project Gutenberg, Unglue.it e Internet Archive só têm livros gratuitos, na maioria antigos. A Z-Library tem a maior parte dos livros mais novos.",
  "Add Z-Library and search again": "Adicionar a Z-Library e pesquisar de novo",
  "Your library may have this book.": "A sua biblioteca pode ter este livro.",
  "No free copy found.": "Nenhuma cópia gratuita encontrada.",
  "Borrow from your library": "Pegar emprestado na sua biblioteca",
  "Buy on Apple Books": "Comprar no Apple Books",
  "Watch two at once": "Assistir a dois ao mesmo tempo",
  "{n} live now": "{n} ao vivo agora",
  "{n} more today": "Mais {n} hoje",
  "Next for you: {away} at {home}, {when}": "Próximo para você: {away} na casa de {home}, {when}",
  "Hide scores until I ask": "Ocultar placares até eu pedir",
  "Scores and winners stay covered until you open a game and show them.":
    "Os placares e vencedores ficam cobertos até você abrir um jogo e mostrá-los.",
  "Market odds": "Probabilidades do mercado",
  "Hide odds": "Ocultar probabilidades",
  "View market": "Ver mercado",
  "Fetched {time}": "Obtido às {time}",
  "Market-implied probabilities. Prices can change; this is not a prediction.":
    "Probabilidades implícitas do mercado. Os preços podem mudar; isto não é uma previsão.",
  Where: "Local",
  Crowd: "Público",
  Weather: "Clima",
  Officials: "Arbitragem",
  "Ones to watch": "Em quem ficar de olho",
  "Top performers": "Melhores atuações",
  Plays: "Lances",
  "Match facts": "Dados do jogo",
  "Key moments": "Momentos decisivos",
  "Every play": "Todos os lances",
  "Show the score": "Mostrar o placar",
  "Add to Multiview": "Adicionar à Multivisualização",
  "{name} is ready in Multiview": "{name} está pronto na Multivisualização",
  "Open on Polymarket": "Abrir no Polymarket",
  "Your profiles, settings, themes, teams and lists stay the same on all your devices.":
    "Seus perfis, configurações, temas, times e listas ficam iguais em todos os seus dispositivos.",
  "Turn it off here to give this device a look of its own.":
    "Desative aqui para dar a este dispositivo um visual próprio.",
  "Everything stays on this device. It just stops following your other ones.":
    "Tudo fica neste dispositivo. Ele só deixa de acompanhar os outros.",
  "Scan this, or open github.com/login/device, and enter the code.":
    "Escaneie isto, ou abra github.com/login/device, e digite o código.",
  "Address of GitHub's sign-in page": "Endereço da página de login do GitHub",
  "Waiting for GitHub": "Aguardando o GitHub",
  "Pier goes on by itself once GitHub has said yes.":
    "O Pier continua sozinho assim que o GitHub autorizar.",
  "Signing in works in the Pier app, not on this web page.":
    "O login funciona no aplicativo Pier, não nesta página da web.",
  "Shows a code to enter on your phone.": "Mostra um código para digitar no celular.",
  "Getting a code…": "Obtendo um código…",
  "Sign out of GitHub?": "Sair do GitHub?",
  "1 source hidden as fake, mismatched or outside your limits":
    "1 fonte oculta por ser falsa, não corresponder ou estar fora dos seus limites",
  "{n} sources hidden as fake, mismatched or outside your limits":
    "{n} fontes ocultas por serem falsas, não corresponderem ou estarem fora dos seus limites",
  "Pier in a browser can't open torrents by itself. Add TorBox or another debrid service in Settings, or pick another source.":
    "No navegador, o Pier não consegue abrir torrents sozinho. Adicione o TorBox ou outro serviço debrid em Configurações, ou escolha outra fonte.",
  "Community": "Comunidade",
  "Enter this code at github.com/login/device": "Digite este código em github.com/login/device",
  "Copy code and open GitHub": "Copiar o código e abrir o GitHub",
  "Copied. Paste it on GitHub; Pier goes on by itself.":
    "Copiado. Cole no GitHub; o Pier continua sozinho.",
  "Sign in once on each device and your profiles, settings, themes, teams and lists stay the same on all of them.":
    "Entre uma vez em cada dispositivo e seus perfis, configurações, temas, times e listas ficam iguais em todos.",
  "Everything is kept in a secret gist of your own GitHub account.":
    "Tudo fica guardado em um gist secreto da sua própria conta do GitHub.",
  "Only for public profiles and shared themes. This sign-in is run by harborcommunity.site and is separate from your Pier account.": "Apenas para perfis públicos e temas compartilhados. Este login é operado por harborcommunity.site e é separado da sua conta Pier.",
  "Some recordings could not be moved to the Trash.":
    "Não foi possível mover algumas gravações para a Lixeira.",
  "Move {n} to the Trash": "Mover {n} para a Lixeira",
  "Move to the Trash": "Mover para a Lixeira",
  "A relay is optional: Watch Together works without one. Listen together needs one, and uses the public one if you have none.": "O relay é opcional: Assistir juntos funciona sem ele. Ouvir juntos precisa de um e usa o da comunidade se você não tiver nenhum.",
  "Some recordings could not be moved to the Recycle Bin.":
    "Não foi possível mover algumas gravações para a Lixeira.",
  "Move {n} to the Recycle Bin": "Mover {n} para a Lixeira",
  "Move to the Recycle Bin": "Mover para a Lixeira",
  "Apple TVs and AirPlay 2 TVs that ask for a code aren't listed here: Windows has no AirPlay. Use a Chromecast, Roku or DLNA TV, or Pier on the Apple TV.":
    "Apple TVs e TVs AirPlay 2 que pedem um código não aparecem aqui: o Windows não tem AirPlay. Use uma TV Chromecast, Roku ou DLNA, ou o Pier na Apple TV.",
  "This PC can't make subtitles from the sound.":
    "Este PC não consegue criar legendas a partir do som.",
  "This PC can't turn {language} speech into text.":
    "Este PC não consegue transformar em texto a fala em {language}.",
  "To write subtitles from the sound, Pier needs the Whisper speech files. That is one download of about {size} MB, for all languages. The sound is turned into text on this PC and goes nowhere else. Download them now?":
    "Para escrever legendas a partir do som, o Pier precisa dos arquivos de fala do Whisper. É um único download de cerca de {size} MB para todos os idiomas. O som é transformado em texto neste PC e não vai para nenhum outro lugar. Baixar agora?",
  "When a video has no subtitles, Subling asks whether to write them from what is said. You can always start it yourself in Subling's subtitle menu. The sound never leaves this PC.":
    "Quando um vídeo não tem legendas, o Subling pergunta se deve escrevê-las a partir do que é dito. Você sempre pode iniciar isso no menu de legendas do Subling. O som nunca sai deste PC.",
  "Delete the speech files ({size} MB)": "Excluir os arquivos de fala ({size} MB)",
  "Subtitles are being made right now. Stop them first, then delete the files.":
    "Legendas estão sendo criadas agora. Pare primeiro e depois exclua os arquivos.",
  "The speech files couldn't be deleted.": "Não foi possível excluir os arquivos de fala.",
};

export default catchUp;
