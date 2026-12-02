import { BASE, type Lang } from "./strings";

// Strings that only the real app needs (login, office admin, sending, offline)
const EXTRA: Record<Lang, Record<string, string>> = {
  en: {
    notSent: "Saved on the phone but not sent yet. See the red bar at the top.",
    retry: "Send now",
    brand: "Brand", model: "Model", editMachine: "Edit machine", serviceEvery: "Service every (h)", saved2: "Saved", cancel: "Cancel", k_excav: "Excavator", k_loader: "Loader", k_robot: "Demolition robot", k_tool: "Tool",
    taskOwn: "Or write the task yourself",
    role_laborer: "Worker", role_worker: "Operator", devTitle: "Developer: try the app as", devNote: "Changes your own role so you see exactly what that person sees. Switch back to Office any time.",
    signIn: "Sign in", email: "Email", password: "Password", sendLink: "Email me a login link", linkSent: "Check your email for the login link.",
    usePassword: "Use a password instead", useLink: "Use an email link instead", signOut: "Sign out", loginFailed: "Login failed. Check email and password.",
    noProfile: "Your account is not linked to a company yet. Ask the office to add you.", loading: "Loading…",
    people: "People", invite: "Invite person", inviteSent: "Invite sent", fullName: "Full name", role: "Role", addSite: "Add site",
    siteName: "Site address", clientName: "Client company", clientEmail: "Client email", signPeriod: "Client signs", per_half: "Twice a month", per_month: "At month end",
    addMachine: "Add machine", code: "Code", name: "Name", kindL: "Kind", typeL: "Type", saveBtn: "Save", added: "Added", settings: "Settings",
    offline: "No signal. Saved on the phone, sends when the signal is back.", queued: "waiting to send", error: "Something went wrong. Try again.",
    emailFallback: "Email is not set up yet. Send this link to the client yourself:", sentToClient: "Sent to the client", sending: "Sending…",
    signLinkInvalid: "This link is not valid. Ask PurkuPro for a new one.", myLanguage: "My language", clientPeriod: "Period",
  },
  fi: {
    notSent: "Tallennettu puhelimeen, mutta ei vielä lähetetty. Katso punainen palkki ylhäällä.",
    retry: "Lähetä nyt",
    brand: "Merkki", model: "Malli", editMachine: "Muokkaa konetta", serviceEvery: "Huoltoväli (h)", saved2: "Tallennettu", cancel: "Peruuta", k_excav: "Kaivinkone", k_loader: "Kuormaaja", k_robot: "Purkurobotti", k_tool: "Työkalu",
    taskOwn: "Tai kirjoita työtehtävä itse",
    role_laborer: "Työntekijä", role_worker: "Koneenkuljettaja", devTitle: "Kehittäjä: kokeile sovellusta roolina", devNote: "Vaihtaa oman roolisi, joten näet täsmälleen saman kuin se henkilö. Vaihda takaisin Toimistoon milloin vain.",
    signIn: "Kirjaudu", email: "Sähköposti", password: "Salasana", sendLink: "Lähetä kirjautumislinkki", linkSent: "Katso sähköpostistasi kirjautumislinkki.",
    usePassword: "Käytä salasanaa", useLink: "Käytä sähköpostilinkkiä", signOut: "Kirjaudu ulos", loginFailed: "Kirjautuminen epäonnistui. Tarkista sähköposti ja salasana.",
    noProfile: "Tiliäsi ei ole vielä liitetty yritykseen. Pyydä toimistoa lisäämään sinut.", loading: "Ladataan…",
    people: "Henkilöt", invite: "Kutsu henkilö", inviteSent: "Kutsu lähetetty", fullName: "Koko nimi", role: "Rooli", addSite: "Lisää työmaa",
    siteName: "Työmaan osoite", clientName: "Tilaaja", clientEmail: "Tilaajan sähköposti", signPeriod: "Tilaaja kuittaa", per_half: "Kahdesti kuussa", per_month: "Kuun lopussa",
    addMachine: "Lisää kone", code: "Tunnus", name: "Nimi", kindL: "Laji", typeL: "Tyyppi", saveBtn: "Tallenna", added: "Lisätty", settings: "Asetukset",
    offline: "Ei verkkoa. Tallennettu puhelimeen, lähtee kun verkko palaa.", queued: "odottaa lähetystä", error: "Jokin meni vikaan. Yritä uudelleen.",
    emailFallback: "Sähköpostia ei ole vielä otettu käyttöön. Lähetä tämä linkki tilaajalle itse:", sentToClient: "Lähetetty tilaajalle", sending: "Lähetetään…",
    signLinkInvalid: "Linkki ei ole voimassa. Pyydä PurkuProlta uusi.", myLanguage: "Oma kieli", clientPeriod: "Jakso",
  },
  et: {
    notSent: "Salvestatud telefoni, aga pole veel saadetud. Vaata punast riba üleval.",
    retry: "Saada kohe",
    brand: "Mark", model: "Mudel", editMachine: "Muuda masinat", serviceEvery: "Hooldusintervall (h)", saved2: "Salvestatud", cancel: "Tühista", k_excav: "Ekskavaator", k_loader: "Laadur", k_robot: "Lammutusrobot", k_tool: "Tööriist",
    taskOwn: "Või kirjuta töö ise",
    role_laborer: "Tööline", role_worker: "Masinajuht", devTitle: "Arendaja: proovi rakendust rollina", devNote: "Muudab sinu enda rolli, nii näed täpselt sama mis see inimene. Vaheta igal ajal tagasi Kontorisse.",
    signIn: "Logi sisse", email: "E-post", password: "Parool", sendLink: "Saada sisselogimise link", linkSent: "Vaata e-postist sisselogimise linki.",
    usePassword: "Kasuta parooli", useLink: "Kasuta e-posti linki", signOut: "Logi välja", loginFailed: "Sisselogimine ebaõnnestus. Kontrolli e-posti ja parooli.",
    noProfile: "Sinu konto pole veel firmaga seotud. Palu kontoril sind lisada.", loading: "Laadin…",
    people: "Inimesed", invite: "Kutsu inimene", inviteSent: "Kutse saadetud", fullName: "Täisnimi", role: "Roll", addSite: "Lisa objekt",
    siteName: "Objekti aadress", clientName: "Tellija", clientEmail: "Tellija e-post", signPeriod: "Tellija kinnitab", per_half: "Kaks korda kuus", per_month: "Kuu lõpus",
    addMachine: "Lisa masin", code: "Kood", name: "Nimi", kindL: "Liik", typeL: "Tüüp", saveBtn: "Salvesta", added: "Lisatud", settings: "Seaded",
    offline: "Võrku pole. Salvestatud telefoni, saadetakse kui võrk tuleb tagasi.", queued: "ootab saatmist", error: "Midagi läks valesti. Proovi uuesti.",
    emailFallback: "E-post pole veel seadistatud. Saada see link tellijale ise:", sentToClient: "Saadetud tellijale", sending: "Saadan…",
    signLinkInvalid: "See link ei kehti. Küsi PurkuProlt uus.", myLanguage: "Minu keel", clientPeriod: "Periood",
  },
  ru: {
    notSent: "Сохранено в телефоне, но ещё не отправлено. Смотрите красную полосу вверху.",
    retry: "Отправить сейчас",
    brand: "Марка", model: "Модель", editMachine: "Изменить технику", serviceEvery: "Обслуживание каждые (ч)", saved2: "Сохранено", cancel: "Отмена", k_excav: "Экскаватор", k_loader: "Погрузчик", k_robot: "Робот для сноса", k_tool: "Инструмент",
    taskOwn: "Или напишите работу сами",
    role_laborer: "Рабочий", role_worker: "Машинист", devTitle: "Разработчик: открыть приложение как", devNote: "Меняет вашу роль, и вы видите ровно то же, что этот человек. Вернуться в Офис можно в любой момент.",
    signIn: "Войти", email: "Эл. почта", password: "Пароль", sendLink: "Прислать ссылку для входа", linkSent: "Проверьте почту, там ссылка для входа.",
    usePassword: "Войти с паролем", useLink: "Войти по ссылке из почты", signOut: "Выйти", loginFailed: "Не удалось войти. Проверьте почту и пароль.",
    noProfile: "Ваш аккаунт ещё не привязан к компании. Попросите офис добавить вас.", loading: "Загрузка…",
    people: "Люди", invite: "Пригласить", inviteSent: "Приглашение отправлено", fullName: "Полное имя", role: "Роль", addSite: "Добавить объект",
    siteName: "Адрес объекта", clientName: "Заказчик", clientEmail: "Почта заказчика", signPeriod: "Заказчик подписывает", per_half: "Два раза в месяц", per_month: "В конце месяца",
    addMachine: "Добавить технику", code: "Код", name: "Название", kindL: "Вид", typeL: "Тип", saveBtn: "Сохранить", added: "Добавлено", settings: "Настройки",
    offline: "Нет сети. Сохранено в телефоне, отправится когда появится сеть.", queued: "ждёт отправки", error: "Что-то пошло не так. Попробуйте ещё раз.",
    emailFallback: "Почта ещё не настроена. Отправьте эту ссылку заказчику сами:", sentToClient: "Отправлено заказчику", sending: "Отправка…",
    signLinkInvalid: "Ссылка недействительна. Попросите у PurkuPro новую.", myLanguage: "Мой язык", clientPeriod: "Период",
  },
};

export function translator(lang: Lang) {
  return (k: string): string => EXTRA[lang][k] ?? BASE[lang][k] ?? EXTRA.en[k] ?? BASE.en[k] ?? k;
}
export type TFn = ReturnType<typeof translator>;
