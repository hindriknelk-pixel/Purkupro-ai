import { useEffect, useState } from "react";
import { BrowserRouter, Link, Navigate, NavLink, Route, Routes, useLocation } from "react-router-dom";
import { Icon, Logo, MenuCtx } from "./components";
import { useApp } from "./store";
import { sb } from "./lib/supabase";
import { initials } from "./lib/util";
import { Wrench } from "./components";
import { LANGS, langLabel, type Lang } from "./lib/strings";
import { usesMachines, type Role } from "./lib/types";
import { Month, Overview, SheetDetail, Sheets, Today, WorkerMonth } from "./pages/Hours";
import { Issues, MachineDetail, Machines, NewIssue } from "./pages/Machines";
import { ChatList, ChatRoom, NewRoom, useRooms } from "./pages/Chat";
import { Contacts, Home, Login, People, Sign, Sites } from "./pages/Misc";
import { PasswordCard } from "./pages/Password";
import { Bugs } from "./pages/Bugs";
import { Gallery } from "./pages/Gallery";
import { Welcome } from "./pages/Welcome";
import { Storage, useLowStock } from "./pages/Storage";
import { PushCard, PushSetup } from "./pages/Push";
import { usePendingVacations, VacationPage } from "./pages/Vacation";

const TABS = {
  laborer: ["home", "today", "month", "sheets", "chat", "gallery", "vacation"],
  worker: ["home", "today", "month", "sheets", "sites", "chat", "gallery", "machines", "cars", "storage", "vacation", "people"],
  mechanic: ["home", "today", "month", "sites", "chat", "gallery", "issues", "machines", "cars", "storage", "vacation", "people"],
  boss: ["overview", "sheets", "sites", "chat", "gallery", "vacation", "issues", "machines", "cars", "storage", "people"],
} as const;
const PATH: Record<string, string> = { home: "/", today: "/today", month: "/month", sheets: "/sheets", chat: "/chat", machines: "/machines", issues: "/issues", storage: "/storage", cars: "/cars", vacation: "/vacation", people: "/people", sites: "/sites", gallery: "/gallery", overview: "/" };

const ROLES: Role[] = ["laborer", "worker", "mechanic", "boss"];

function Shell() {
  const { t, me, lang, setLang, issues, online, outbox, outboxErr, flush, reload, toast } = useApp();
  const viewAs = async (r: Role) => {
    const { error } = await sb.rpc("dev_set_role", { new_role: r });
    if (error) return toast(t("error"));
    await reload();
    setProfile(false);
  };
  const mach = usesMachines(me!.role);
  const loc = useLocation();
  const [menu, setMenu] = useState(false);
  const [profile, setProfile] = useState(false);
  useEffect(() => { setMenu(false); setProfile(false); }, [loc.pathname]);
  // "Last seen" for the People page; the first one also tells the developer someone signed in.
  useEffect(() => {
    const ping = () => { if (document.visibilityState === "visible") sb.rpc("touch_seen").then(() => {}, () => {}); };
    ping();
    const iv = setInterval(ping, 4 * 60_000);
    document.addEventListener("visibilitychange", ping);
    return () => { clearInterval(iv); document.removeEventListener("visibilitychange", ping); };
  }, []);
  const { rooms } = useRooms();
  const lowStock = useLowStock();
  const vacWaiting = usePendingVacations();
  const tabs = TABS[me!.role];
  const openIss = issues.filter((i) => i.status !== "fixed").length;
  const unread = rooms.reduce((a, r) => a + r.unread, 0);
  const count = (x: string) => (x === "issues" ? openIss : x === "chat" ? unread : x === "storage" ? lowStock : x === "vacation" ? vacWaiting : 0);
  const total = tabs.reduce((a, x) => a + count(x), 0);
  const isOn = (x: string) => loc.pathname === PATH[x] || (PATH[x] !== "/" && loc.pathname.startsWith(PATH[x]));
  return (
    <MenuCtx.Provider value={{ open: () => setMenu(true), count: total }}>
    <div className="app">
      <header className="top">
        <div className="topl">
          <button className="mbtn" onClick={() => setMenu(true)} aria-label={t("menu")}>
            <span /><span /><span /><i className="bl" /><i className="br" />{total > 0 && <em />}
          </button>
          <Link to="/" aria-label={t("home")} style={{ color: "inherit", textDecoration: "none", flex: "none" }}><Logo /></Link>
          <Link className="wbtn" to={"/bugs?from=" + encodeURIComponent(loc.pathname)} aria-label={t("bugTitle")} title={t("bugTitle")}><Wrench size={24} /></Link>
        </div>
        <div className="topr">
          <select className="lang" aria-label="Language" value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
            {LANGS.map((l) => <option key={l} value={l}>{langLabel(l)}</option>)}
          </select>
          <button className="who" onClick={() => setProfile(true)} aria-label={t("settings")}><i>{initials(me!.full_name)}</i></button>
        </div>
      </header>
      <div className="stripe" />
      {(!online || outbox.length > 0) && (
        <div className="status bad" style={{ margin: "10px 16px 0", display: "block" }}>
          {!online ? t("offline") : `${outbox.length} ${t("queued")}`}
          {online && outboxErr && <small style={{ display: "block", opacity: 0.8, wordBreak: "break-word" }}>{outboxErr}</small>}
          {online && outbox.length > 0 && <button className="linkbtn" onClick={flush}>{t("retry")}</button>}
        </div>
      )}
      <main>
        <Routes>
          <Route path="/" element={me!.role === "boss" ? <Overview /> : <Home />} />
          <Route path="/today" element={<Today />} />
          <Route path="/month" element={<Month />} />
          <Route path="/sheets" element={<Sheets />} />
          <Route path="/sheets/:siteId/:start" element={<SheetDetail />} />
          <Route path="/overview/:uid/:ym" element={<WorkerMonth />} />
          <Route path="/machines" element={mach ? <Machines /> : <Navigate to="/" />} />
          <Route path="/cars" element={mach ? <Machines cars /> : <Navigate to="/" />} />
          <Route path="/machines/:id" element={mach ? <MachineDetail /> : <Navigate to="/" />} />
          <Route path="/issues" element={mach ? <Issues /> : <Navigate to="/" />} />
          <Route path="/report" element={mach ? <NewIssue /> : <Navigate to="/" />} />
          <Route path="/chat" element={<ChatList />} />
          <Route path="/chat/new" element={me!.role === "boss" ? <NewRoom /> : <Navigate to="/chat" />} />
          <Route path="/chat/:id" element={<ChatRoom />} />
          <Route path="/storage" element={mach ? <Storage /> : <Navigate to="/" />} />
          <Route path="/vacation" element={<VacationPage />} />
          <Route path="/bugs" element={<Bugs />} />
          <Route path="/push-setup" element={me!.is_dev ? <PushSetup /> : <Navigate to="/" />} />
          <Route path="/people" element={me!.role === "boss" ? <People part="people" /> : me!.role !== "laborer" ? <Contacts /> : <Navigate to="/" />} />
          <Route path="/gallery" element={<Gallery />} />
          <Route path="/sites" element={me!.role !== "laborer" ? <Sites /> : <Navigate to="/" />} />
          <Route path="/settings" element={me!.role === "boss" ? <People /> : <Navigate to="/" />} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </main>
      <div className={"drawer" + (menu ? " open" : "")} aria-hidden={!menu} onClick={(e) => e.target === e.currentTarget && setMenu(false)}>
        <nav>
          <div className="drawer-head">
            <Logo />
            <button className="drawer-x" onClick={() => setMenu(false)} aria-label="×">×</button>
          </div>
          <div className="stripe" />
          {tabs.map((x) => (
            <NavLink key={x} to={PATH[x]} end={PATH[x] === "/"} className={isOn(x) ? "on" : ""} onClick={() => setMenu(false)} tabIndex={menu ? 0 : -1}>
              <Icon name={x} />
              <span>{t(x)}</span>
              {count(x) > 0 && <em>{count(x)}</em>}
            </NavLink>
          ))}
        </nav>
      </div>
      {profile && (
        <div className="sheet" onClick={(e) => e.target === e.currentTarget && setProfile(false)}>
          <div>
            <h2 style={{ marginTop: 0 }}>{me!.full_name}</h2>
            <p className="sub">{t("role_" + me!.role)}</p>
            {me!.role === "boss" && <NavLink className="btn ghost" to="/settings" onClick={() => setProfile(false)}>{t("settings")}</NavLink>}
            {me!.is_dev && (
              <div className="card" style={{ margin: "12px 0" }}>
                <b>{t("devTitle")}</b>
                <div className="chips" style={{ marginTop: 8 }}>
                  {ROLES.map((r) => <button key={r} className={"chip" + (r === me!.role ? " on" : "")} onClick={() => viewAs(r)}>{t("role_" + r)}</button>)}
                </div>
                <p className="note">{t("devNote")}</p>
                <NavLink className="btn sm ghost" to="/push-setup" onClick={() => setProfile(false)}>🔔 {t("pushSetupH")}</NavLink>
              </div>
            )}
            <PushCard />
            <PasswordCard />
            <NavLink className="btn ghost" to={"/bugs?from=" + encodeURIComponent(loc.pathname)} onClick={() => setProfile(false)}>🐞 {t("bugTitle")}</NavLink>
            <button className="btn dark" onClick={() => sb.auth.signOut().then(() => setProfile(false))}>{t("signOut")}</button>
          </div>
        </div>
      )}
    </div>
    </MenuCtx.Provider>
  );
}

function Gate() {
  const { ready, session, me, t } = useApp();
  if (!ready) return null;
  if (!session) return <div className="app"><Login /></div>;
  if (!me) return <div className="app"><header className="top"><Logo /></header><div className="stripe" /><main><p className="sub">{t("noProfile")}</p><button className="btn dark" onClick={() => sb.auth.signOut()}>{t("signOut")}</button></main></div>;
  return <Shell />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/sign/:token" element={<Sign />} />
        <Route path="/welcome" element={<div className="app"><Welcome /></div>} />
        <Route path="*" element={<Gate />} />
      </Routes>
    </BrowserRouter>
  );
}
