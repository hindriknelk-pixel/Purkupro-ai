// Võro (võro kiil, vro), added Dec 6. Machine-made: a native speaker should check it.
// Anything missing here falls back to Estonian.
export const VORO: Record<string, string> = {
  // menu and pages
  home: "Kodo", today: "Täämbä", month: "Mino kuu", sheets: "Kliendilehe", tab_month: "Kuu", tab_sheets: "Lehe",
  chat: "Jutuajamine", machines: "Masinaq", issues: "Remondiq", overview: "Ülevaadõq", cars: "Tüüautoq", storage: "Ladu",
  vacation: "Puhkusõq", people: "Inemiseq", sites: "Objektiq ja tellijäq", gallery: "Pildiq", menu: "Menüü", settings: "Säädmiseq",
  // home
  hello: "Tere", quickLog: "Kiroda täämbädse tunniq üles", quickIssue: "Anna masina viast teedä", quickAI: "Küsü remondiabist",
  logged: "Täämbäne päiv om üles kirotõt", notLogged: "Täämbäst päivä viil üles kirotõt olõ-i", openIss: "Vallalidse remondiq",
  // front page notes, settings
  inDev: "tetäs viil", inDevNote: "Rakendus om viil tegemisen. Ku nät mõnd hädä, vaota mutrivõtmõ pääle ja anna teedä!",
  addMachineNote: "Ku tiit tüüd PurkuPro masina pääl vai sõidat firma autoga, sis panõ masina andmõq rakendusõ sisse.",
  bugTitle: "Anna hädäst teedä", pushTitle: "Jutuajamiste teedüssõq", pushSub: "Saat sinnä telefoni teedüse, ku kiäki kirotas su jutuajamiisi.",
  pushOn: "Panõ teedüssõq käümä", pushOff: "Panõ selle telefoni pääl kinni", pushHome: "iPhone'i pääl tulõvaq teedüssõq, ku rakendus vallalõ tetäs kodoekraani ikoonist.",
  pwChange: "Muuda salasõnna", devTitle: "Arendaja: proovi rakendust tõsõ rolli seen", devNote: "Muut su hindä rolli, nii nät sa tuud, midä tuu inemine näge. Vaheta egä kõrd tagasi Kontorihe.",
  // day form
  todayH: "Kiroda päiv üles", todaySub: "Kiroda üts kõrd, mõlõmba lehe tetäs tuust.", site: "Objekt", task: "Tüü",
  start: "Algus", end: "Lõpp", brk: "Vaheaig", paid: "Palgatunniq", billed: "Kliendile", same: "Kliendi tunniq omma samaq ku palgatunniq",
  why: "Mille om tõistmuudu?", machine: "Masin", noMachine: "Masinat olõ-i", save: "Panõ päiv kirja", update: "Uuõnda päiv",
  newSiteHint: "Kiroda objekti nimi", taskOwn: "Vai kiroda tüü esi",
  saved: "Telefoni kirja pant. Lätt läbi, ku võrk tulõ.", missing: "puudus",
  // month sheet
  monthH: "Tunnileht", monthSub: "Saadõtas kuu lõpun kontorihe.", date: "Kuupäiv", obj: "Objekt", kind: "Tüü", time: "Algus/lõpp",
  hours: "Tunniq", total: "Kokko", sendBoss: "Saada kontorihe", sentBoss: "Kontorihe saadõt",
  // client sheets
  sheetsH: "Kliendilehe", st_signed: "Kinnitõt", st_sent: "Oot kinnitust", st_draft: "Saatmisõs valmis", back: "‹ Tagasi",
  sendSign: "Saada kliendile kinnitamisõs", emailTo: "Kinkalõ", signedBy: "Kinnit'",
  // machines and repairs
  st_ok: "Kõrran", st_issue: "Viast teedä annõt", st_repair: "Remondin", st_stop: "Saisas", hoursMeter: "Mootoritunniq",
  nextService: "Järgmäne hoolõkandminõ", left: "jäänü", overdue: "ilda", updHours: "Uuõnda tunnõ",
  reportIssue: "Anna viast teedä", openIssuesH: "Vallalidse viaq", memory: "Masina mälo", askAI: "Remondiabi", aiSend: "Küsü",
  aiThinking: "Mõtlõs…", addNote: "Panõ märküs", noIssues: "Vallalidsi viku olõ-i", history: "Remondi aolugu",
  issueH: "Anna viast teedä", whatWrong: "Mis om viga?", sev: "Kas saat tüüd edesi tetä?", sev_ok: "Jah, käü", sev_lim: "Kehvembähe",
  sev_stop: "Ei, saisas", photo: "Pilt", addPhoto: "Panõ pilt manu", send: "Saada mehaanikulõ", issueSent: "Mehaanikulõ saadõt",
  is_open: "Vahtsõnõ", is_progress: "Remondin", is_fixed: "Kõrda tett", take: "Nakka remontma", markFixed: "Märgi kõrda tetuss",
  fixNote: "Mis tetti?", fixedBy: "Tegi kõrda", reportedBy: "Andsõ teedä", all: "Kõik",
  role_worker: "Masinajuht", role_mechanic: "Mehaanik", role_boss: "Kontor", role_laborer: "Tüümiis",
  // chat
  company: "Kõgõ firma", companySub: "Kõik PurkuPro tüülidse", siteChats: "Objekti jutuq", newChat: "Vahtsõnõ objekti jutt",
  msgPh: "Kiroda sõnum…", noMsgs: "Sõnummit viil olõ-i", translate: "Tõlgi",
  // common
  saveBtn: "Panõ kirja", added: "Manu pant", cancel: "Jätä", error: "Midägi läts viltu. Proovi viil.",
  offline: "Võrku olõ-i. Telefoni kirja pant, saadõtas ku võrk tulõ.", queued: "oot saatmist", sending: "Saada…",
  signOut: "Mineq vällä", myLanguage: "Mino kiil",
  // gallery
  gallerySub: "Pildiq objektõlt ja masinilt, kõgõ firmalõ nätä.", galPick: "Tii vai vali pilte", galCaption: "Mis pildi pääl om? (ei olõ kohustuslik)",
  galSite: "Objekt", galMachine: "Masin", galUpload: "Panõ {n} pilti manu", galAdded: "Pildiq manu pant", galAllSites: "Kõik objektiq",
  galAllMachines: "Kõik masinaq", galEmpty: "Pilte viil olõ-i.", galSave: "Suur pilt", galRemove: "Kistuta pilt", galRemoved: "Pilt kistutõt",
};

export const VORO_TASKS: Record<string, string> = { purku: "Lammutaminõ", lajittelu: "Sorteerminõ", kuormaus: "Laadminõ", huolto: "Masina hoolõkandminõ", siirto: "Masina viimine", halli: "Halli tüü" };
