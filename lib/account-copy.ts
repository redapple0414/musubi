import type { Locale } from './i18n';

export const accountCopy = {
  ja: {
    accessTitle: 'そのまま使えます',
    accessIntro:
      'musubiはログインなしで使えます。名前と国を設定して、贈り物を作ったり受け取ったりできます。',
    continue: 'musubiを使う',
    loadFailed:
      '保存済みのデータを読み込めませんでした。もう一度お試しください。',
    recoveryTitle: '以前のデータを開く',
    recoveryIntro:
      'このブラウザには、以前アカウントに連携したデータがあります。そのデータを開くには、連携時のChatGPTアカウントでログインしてください。',
    recoverySignIn: '以前のデータを開くためにログイン',
    title: 'アカウント連携',
    back: '戻る',
    intro:
      'Safari・Chrome・LINEから開いても、同じChatGPTアカウントでプロフィールや贈り物、出会った人を使えます。',
    signIn: 'ChatGPTでログイン',
    signInHint: 'いつも同じChatGPTアカウントを選んでください。',
    connect: 'このブラウザのデータを連携する',
    connectHint:
      'このブラウザにあるデータを、ログイン中のアカウントに追加します。共有した贈り物のリンクは引き続き使えます。',
    connected: 'アカウントに連携済み',
    browserConnected: 'このブラウザのデータも連携済みです。',
    profileHint:
      'すでにアカウントにプロフィールがある場合は、そのプロフィールを使います。',
    localProfile: 'このブラウザのプロフィール',
    accountProfile: 'アカウントのプロフィール',
    connecting: 'データを連携しています…',
    syncing: '作品を同期しています…',
    synced: '作品の同期が完了しました。',
    sync: '作品を同期する',
    retry: 'もう一度試す',
    failed: '連携情報を読み込めませんでした。',
    syncFailed:
      '作品を同期できませんでした。このブラウザには保存されています。もう一度お試しください。',
    conflict:
      'このブラウザのデータは別のアカウントに連携済みです。引き継ぐには、連携したアカウントでログインしてください。',
    locked:
      '連携したデータを見るには、同じChatGPTアカウントでログインしてください。',
    signOut: 'ログアウト',
    line: 'LINE内でログインが進まないときは、メニューからSafariやChromeで開き、同じChatGPTアカウントでログインしてください。',
    profileFirst: '連携後に、名前と国を設定できます。',
  },
  en: {
    accessTitle: 'Ready to use',
    accessIntro:
      'You can use musubi without signing in. Set your name and country to create and receive gifts.',
    continue: 'Use musubi',
    loadFailed: 'Your saved data could not be loaded. Please try again.',
    recoveryTitle: 'Open your previous data',
    recoveryIntro:
      'This browser has data previously connected to an account. To open that data, sign in with the ChatGPT account you used to connect it.',
    recoverySignIn: 'Sign in to open your previous data',
    title: 'Account connection',
    back: 'Back',
    intro:
      'Use the same profile, gifts and people in Safari, Chrome or LINE by signing in with the same ChatGPT account.',
    signIn: 'Sign in with ChatGPT',
    signInHint: 'Always choose the same ChatGPT account.',
    connect: 'Connect this browser’s data',
    connectHint:
      'Add the data saved in this browser to your signed-in account. Existing shared gift links keep working.',
    connected: 'Account connected',
    browserConnected: 'This browser’s data is connected too.',
    profileHint:
      'If your account already has a profile, that profile will be used.',
    localProfile: 'Profile in this browser',
    accountProfile: 'Account profile',
    connecting: 'Connecting your data…',
    syncing: 'Syncing your artwork…',
    synced: 'Your artwork is synced.',
    sync: 'Sync artwork',
    retry: 'Try again',
    failed: 'Unable to load your account connection.',
    syncFailed:
      'Artwork could not be synced. It is still saved in this browser. Please try again.',
    conflict:
      'This browser’s data is connected to another account. Sign in with that account to use it.',
    locked: 'Sign in with the same ChatGPT account to see your connected data.',
    signOut: 'Sign out',
    line: 'If sign-in does not finish inside LINE, open this site in Safari or Chrome from the menu and sign in with the same ChatGPT account.',
    profileFirst: 'You can set your name and country after connecting.',
  },
  es: {
    accessTitle: 'Todo listo',
    accessIntro:
      'Puedes usar musubi sin iniciar sesión. Indica tu nombre y país para crear y recibir regalos.',
    continue: 'Usar musubi',
    loadFailed:
      'No se pudieron cargar tus datos guardados. Inténtalo de nuevo.',
    recoveryTitle: 'Abrir tus datos anteriores',
    recoveryIntro:
      'Este navegador tiene datos que se conectaron a una cuenta. Para abrirlos, inicia sesión con la cuenta de ChatGPT que usaste al conectarlos.',
    recoverySignIn: 'Iniciar sesión para abrir tus datos anteriores',
    title: 'Conectar cuenta',
    back: 'Volver',
    intro:
      'Usa el mismo perfil, regalos y contactos en Safari, Chrome o LINE iniciando sesión con la misma cuenta de ChatGPT.',
    signIn: 'Iniciar sesión con ChatGPT',
    signInHint: 'Elige siempre la misma cuenta de ChatGPT.',
    connect: 'Conectar los datos de este navegador',
    connectHint:
      'Añade los datos de este navegador a tu cuenta. Los enlaces de regalos compartidos seguirán funcionando.',
    connected: 'Cuenta conectada',
    browserConnected: 'Los datos de este navegador también están conectados.',
    profileHint: 'Si la cuenta ya tiene un perfil, se usará ese perfil.',
    localProfile: 'Perfil de este navegador',
    accountProfile: 'Perfil de la cuenta',
    connecting: 'Conectando tus datos…',
    syncing: 'Sincronizando las obras…',
    synced: 'Obras sincronizadas.',
    sync: 'Sincronizar obras',
    retry: 'Reintentar',
    failed: 'No se pudo cargar la conexión.',
    syncFailed:
      'No se pudieron sincronizar las obras. Siguen guardadas en este navegador. Inténtalo de nuevo.',
    conflict:
      'Los datos de este navegador están conectados a otra cuenta. Inicia sesión con esa cuenta para usarlos.',
    locked: 'Inicia sesión con la misma cuenta de ChatGPT para ver tus datos.',
    signOut: 'Cerrar sesión',
    line: 'Si no puedes iniciar sesión dentro de LINE, abre este sitio en Safari o Chrome desde el menú y usa la misma cuenta de ChatGPT.',
    profileFirst: 'Después de conectar, podrás indicar tu nombre y país.',
  },
  pt: {
    accessTitle: 'Tudo pronto',
    accessIntro:
      'Você pode usar o musubi sem entrar em uma conta. Defina seu nome e país para criar e receber presentes.',
    continue: 'Usar o musubi',
    loadFailed: 'Não foi possível carregar seus dados salvos. Tente novamente.',
    recoveryTitle: 'Abrir seus dados anteriores',
    recoveryIntro:
      'Este navegador tem dados que foram conectados a uma conta. Para abri-los, entre com a conta do ChatGPT usada para conectá-los.',
    recoverySignIn: 'Entrar para abrir seus dados anteriores',
    title: 'Conectar conta',
    back: 'Voltar',
    intro:
      'Use o mesmo perfil, presentes e contatos no Safari, Chrome ou LINE entrando com a mesma conta do ChatGPT.',
    signIn: 'Entrar com ChatGPT',
    signInHint: 'Escolha sempre a mesma conta do ChatGPT.',
    connect: 'Conectar os dados deste navegador',
    connectHint:
      'Adicione os dados deste navegador à sua conta. Os links dos presentes compartilhados continuarão funcionando.',
    connected: 'Conta conectada',
    browserConnected: 'Os dados deste navegador também estão conectados.',
    profileHint: 'Se a conta já tiver um perfil, esse perfil será usado.',
    localProfile: 'Perfil neste navegador',
    accountProfile: 'Perfil da conta',
    connecting: 'Conectando seus dados…',
    syncing: 'Sincronizando as obras…',
    synced: 'Obras sincronizadas.',
    sync: 'Sincronizar obras',
    retry: 'Tentar novamente',
    failed: 'Não foi possível carregar a conexão.',
    syncFailed:
      'Não foi possível sincronizar as obras. Elas continuam salvas neste navegador. Tente novamente.',
    conflict:
      'Os dados deste navegador estão conectados a outra conta. Entre com essa conta para usá-los.',
    locked: 'Entre com a mesma conta do ChatGPT para ver seus dados.',
    signOut: 'Sair',
    line: 'Se o login não terminar dentro do LINE, abra este site no Safari ou Chrome pelo menu e entre com a mesma conta do ChatGPT.',
    profileFirst: 'Após conectar, você poderá definir seu nome e país.',
  },
  hi: {
    accessTitle: 'इस्तेमाल के लिए तैयार',
    accessIntro:
      'musubi का इस्तेमाल बिना साइन इन किए कर सकते हैं। उपहार बनाने और पाने के लिए अपना नाम और देश चुनें।',
    continue: 'musubi इस्तेमाल करें',
    loadFailed: 'आपका सहेजा हुआ डेटा लोड नहीं हो सका। फिर कोशिश करें।',
    recoveryTitle: 'अपना पिछला डेटा खोलें',
    recoveryIntro:
      'इस ब्राउज़र का डेटा पहले एक खाते से जोड़ा गया था। उसे खोलने के लिए उसी ChatGPT खाते से साइन इन करें जिससे डेटा जोड़ा था।',
    recoverySignIn: 'पिछला डेटा खोलने के लिए साइन इन करें',
    title: 'खाता जोड़ें',
    back: 'वापस',
    intro:
      'Safari, Chrome या LINE में एक ही ChatGPT खाते से साइन इन करके वही प्रोफ़ाइल, उपहार और संपर्क देखें।',
    signIn: 'ChatGPT से साइन इन करें',
    signInHint: 'हर बार वही ChatGPT खाता चुनें।',
    connect: 'इस ब्राउज़र का डेटा जोड़ें',
    connectHint:
      'इस ब्राउज़र का डेटा अपने खाते में जोड़ें। साझा उपहारों के मौजूदा लिंक काम करते रहेंगे।',
    connected: 'खाता जुड़ा है',
    browserConnected: 'इस ब्राउज़र का डेटा भी जुड़ा है।',
    profileHint: 'खाते में पहले से प्रोफ़ाइल होने पर उसी का उपयोग होगा।',
    localProfile: 'इस ब्राउज़र की प्रोफ़ाइल',
    accountProfile: 'खाते की प्रोफ़ाइल',
    connecting: 'डेटा जोड़ा जा रहा है…',
    syncing: 'कलाकृतियाँ सिंक हो रही हैं…',
    synced: 'कलाकृतियाँ सिंक हो गई हैं।',
    sync: 'कलाकृतियाँ सिंक करें',
    retry: 'फिर कोशिश करें',
    failed: 'खाते की जानकारी लोड नहीं हो सकी।',
    syncFailed:
      'कलाकृतियाँ सिंक नहीं हो सकीं। वे इस ब्राउज़र में सहेजी हुई हैं। फिर कोशिश करें।',
    conflict:
      'इस ब्राउज़र का डेटा दूसरे खाते से जुड़ा है। उसे देखने के लिए उसी खाते से साइन इन करें।',
    locked: 'जुड़ा डेटा देखने के लिए उसी ChatGPT खाते से साइन इन करें।',
    signOut: 'साइन आउट',
    line: 'LINE में साइन इन पूरा न होने पर मेन्यू से यह साइट Safari या Chrome में खोलें और उसी ChatGPT खाते से साइन इन करें।',
    profileFirst: 'जोड़ने के बाद अपना नाम और देश चुन सकते हैं।',
  },
} satisfies Record<Locale, Record<string, string>>;
