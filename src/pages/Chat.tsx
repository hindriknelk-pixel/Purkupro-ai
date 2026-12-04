import { useEffect, useRef, useState } from "react";
import { PushCard } from "./Push";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Back, Icon, Photo } from "../components";
import { cache, useApp } from "../store";
import { fn, liveChannel, sb, uploadPhoto } from "../lib/supabase";
import { initials, shrink, stamp } from "../lib/util";
import type { ChatMsg, Room } from "../lib/types";

type RoomRow = Room & { last?: ChatMsg; unread: number; members: string[] };

/** Rooms this person can see (the database rules decide), with last message and unread count. */
export function useRooms() {
  const { me, online } = useApp();
  const [rooms, setRooms] = useState<RoomRow[]>(() => cache.read("rooms", []));
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!me || !online) return;
    (async () => {
      const [{ data: rs }, { data: reads }, { data: mem }] = await Promise.all([
        sb.from("chat_rooms").select("*").order("created_at"),
        sb.from("chat_reads").select("room_id, last_read_at").eq("user_id", me.id),
        sb.from("chat_members").select("room_id, user_id"),
      ]);
      const out: RoomRow[] = await Promise.all(
        (rs ?? []).map(async (r) => {
          const since = reads?.find((x) => x.room_id === r.id)?.last_read_at ?? "1970-01-01";
          const [{ data: last }, { count }] = await Promise.all([
            sb.from("chat_messages").select("*").eq("room_id", r.id).order("created_at", { ascending: false }).limit(1),
            sb.from("chat_messages").select("id", { count: "exact", head: true }).eq("room_id", r.id).gt("created_at", since).neq("author_id", me.id),
          ]);
          return { ...r, last: last?.[0], unread: count ?? 0, members: mem?.filter((m) => m.room_id === r.id).map((m) => m.user_id) ?? [] };
        }),
      );
      setRooms(out);
      cache.write("rooms", out);
    })();
  }, [me, online, tick]);
  useEffect(() => {
    if (!me) return;
    const ch = liveChannel("chat-list").on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_messages" }, () => setTick((x) => x + 1)).subscribe();
    return () => {
      sb.removeChannel(ch);
    };
  }, [me]);
  return { rooms, refresh: () => setTick((x) => x + 1) };
}

const RoomIcon = ({ r }: { r: Room }) =>
  r.kind === "company" ? <span className="cico"><img src="/badge.svg" alt="" /></span> : <span className="cico"><Icon name="pin" /></span>;

export function RoomRowLink({ r }: { r: RoomRow }) {
  const { t, person } = useApp();
  const last = r.last;
  return (
    <Link className="card row" to={`/chat/${r.id}`}>
      <RoomIcon r={r} />
      <div className="grow">
        <b>{r.kind === "company" ? t("company") : r.name}</b>
        <small>{last ? `${person(last.author_id)?.full_name.split(" ")[0] ?? ""}: ${last.text ? (last.text.length > 48 ? last.text.slice(0, 46) + "…" : last.text) : t("photo")}` : t("noMsgs")}</small>
      </div>
      {r.unread > 0 && <span className="unr">{r.unread}</span>}
    </Link>
  );
}

export function ChatList() {
  const { t, me } = useApp();
  const { rooms } = useRooms();
  const company = rooms.find((r) => r.kind === "company");
  return (
    <>
      <h1>{t("chat")}</h1>
      <p className="sub">{t("chatSub")}</p>
      <PushCard compact />
      {company && <div className="list"><RoomRowLink r={company} /></div>}
      <h2>{t("siteChats")}</h2>
      <div className="list">{rooms.filter((r) => r.kind === "site").map((r) => <RoomRowLink key={r.id} r={r} />)}</div>
      {me!.role === "boss" ? <Link className="btn dark" to="/chat/new">+ {t("newChat")}</Link> : <p className="note">{t("onlyOffice")}</p>}
    </>
  );
}

export function NewRoom() {
  const { t, me, sites, people, toast } = useApp();
  const nav = useNavigate();
  const [siteId, setSiteId] = useState(sites[0]?.id ?? "");
  const [name, setName] = useState(sites[0]?.name ?? "");
  const [members, setMembers] = useState<string[]>(people.map((p) => p.id));
  const create = async () => {
    // The id is made here and the row is not read back in the same request, so a
    // database without the 0004 fix can still create the room.
    const id = crypto.randomUUID();
    const { error } = await sb.from("chat_rooms").insert({ id, company_id: me!.company_id, kind: "site", site_id: siteId || null, name: name.trim(), created_by: me!.id });
    if (error) { console.error("create room", error); return toast(t("error") + " " + error.message); }
    const m = await sb.from("chat_members").insert([...new Set([...members, me!.id])].map((user_id) => ({ room_id: id, user_id })));
    if (m.error) { console.error("room members", m.error); toast(t("error") + " " + m.error.message); }
    nav(`/chat/${id}`, { replace: true });
  };
  return (
    <>
      <Back onClick={() => nav(-1)} />
      <h1>{t("newChat")}</h1>
      <div className="card">
        <label className="f" htmlFor="nr-s" style={{ marginTop: 0 }}>{t("site")}</label>
        <select id="nr-s" value={siteId} onChange={(e) => { setSiteId(e.target.value); setName(sites.find((s) => s.id === e.target.value)?.name ?? ""); }}>
          {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          <option value="">{t("otherSite")}</option>
        </select>
        <label className="f" htmlFor="nr-n">{t("chatName")}</label>
        <input type="text" id="nr-n" value={name} onChange={(e) => setName(e.target.value)} />
        <label className="f">{t("members")}</label>
        <div className="chips">
          {people.map((p) => (
            <button key={p.id} className={"chip" + (members.includes(p.id) ? " on" : "")} onClick={() => setMembers((m) => (m.includes(p.id) ? m.filter((x) => x !== p.id) : [...m, p.id]))}>{p.full_name}</button>
          ))}
        </div>
        <button className="btn dark" disabled={!name.trim()} onClick={create}>{t("create")}</button>
      </div>
    </>
  );
}

export function ChatRoom() {
  const { id } = useParams();
  const { t, me, lang, person, toast } = useApp();
  const nav = useNavigate();
  const [room, setRoom] = useState<Room | null>(null);
  const [members, setMembers] = useState<string[]>([]);
  const [msgs, setMsgs] = useState<ChatMsg[]>(() => cache.read(`msgs:${id}`, []));
  const [text, setText] = useState("");
  const [img, setImg] = useState<{ blob: Blob; url: string } | null>(null);
  const [tr, setTr] = useState<Record<string, string>>({});
  const bottom = useRef<HTMLDivElement>(null);

  const markRead = () => sb.from("chat_reads").upsert({ room_id: id, user_id: me!.id, last_read_at: new Date().toISOString() }).then(() => {});
  useEffect(() => {
    sb.from("chat_rooms").select("*").eq("id", id!).single().then(({ data }) => setRoom(data));
    sb.from("chat_members").select("user_id").eq("room_id", id!).then(({ data }) => setMembers(data?.map((d) => d.user_id) ?? []));
    sb.from("chat_messages").select("*").eq("room_id", id!).order("created_at", { ascending: false }).limit(150).then(({ data }) => {
      if (data) {
        const list = data.reverse();
        setMsgs(list);
        cache.write(`msgs:${id}`, list.slice(-60));
      }
    });
    markRead();
    const ch = liveChannel("room-" + id)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_messages", filter: `room_id=eq.${id}` }, (p) => {
        setMsgs((m) => (m.some((x) => x.id === (p.new as ChatMsg).id) ? m : [...m, p.new as ChatMsg]));
        markRead();
      })
      .subscribe();
    return () => {
      sb.removeChannel(ch);
    };
  }, [id]); // eslint-disable-line
  // The message bar is sticky, so it always counts as "in view"; scroll the page itself to the newest message.
  useEffect(() => { requestAnimationFrame(() => window.scrollTo({ top: document.documentElement.scrollHeight })); }, [msgs.length]);

  const send = async () => {
    if (!text.trim() && !img) return;
    try {
      const photo_path = img ? await uploadPhoto(me!.company_id, img.blob) : null;
      const { data, error } = await sb.from("chat_messages").insert({ company_id: me!.company_id, room_id: id, author_id: me!.id, text: text.trim() || null, photo_path }).select().single();
      if (error) throw error;
      setMsgs((m) => (m.some((x) => x.id === data.id) ? m : [...m, data]));
      setText("");
      setImg(null);
    } catch (e) {
      toast(t("error") + " " + ((e as Error).message || ""));
    }
  };
  const translate = async (m: ChatMsg) => {
    setTr((x) => ({ ...x, [m.id]: "…" }));
    try {
      const r = await fn<{ text: string }>("translate", { text: m.text, lang });
      setTr((x) => ({ ...x, [m.id]: r.text }));
    } catch {
      setTr((x) => ({ ...x, [m.id]: "" }));
    }
  };
  if (!room) return null;
  return (
    <>
      <Back onClick={() => nav("/chat")} />
      <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 14 }}>
        <RoomIcon r={room} />
        <div>
          <h1 style={{ fontSize: 28, margin: 0 }}>{room.kind === "company" ? t("company") : room.name}</h1>
          <small style={{ color: "var(--mut)" }}>{room.kind === "company" ? t("companySub") : t("members") + ": " + members.map((u) => person(u)?.full_name.split(" ")[0]).join(", ")}</small>
        </div>
      </div>
      <div className="msgs">
        {msgs.map((m) => {
          const mine = m.author_id === me!.id, who = person(m.author_id)?.full_name ?? "?";
          return (
            <div key={m.id} className={"msg" + (mine ? " me" : "")}>
              <span className="av">{initials(who)}</span>
              <div className="bx">
                {!mine && <b>{who}</b>}
                {m.photo_path && <Photo path={m.photo_path} />}
                {m.text}
                {tr[m.id] && <span className="tr">{tr[m.id]}</span>}
                <small>
                  {stamp(m.created_at)}
                  {!mine && m.text && !tr[m.id] && <> · <button className="linkbtn" style={{ fontSize: 12, padding: 0 }} onClick={() => translate(m)}>{t("translate")}</button></>}
                </small>
              </div>
            </div>
          );
        })}
      </div>
      <div className="chatbar" ref={bottom}>
        {img && <div className="thumb" style={{ margin: "0 0 8px" }}><img src={img.url} alt="" /><button onClick={() => setImg(null)} aria-label="x">×</button></div>}
        <div className="ask" style={{ margin: 0 }}>
          <label className="ibtn" title={t("photo")}>
            <Icon name="cam" />
            <input type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) { const blob = await shrink(f, 1200); setImg({ blob, url: URL.createObjectURL(blob) }); } }} />
          </label>
          <textarea placeholder={t("msgPh")} value={text} onChange={(e) => setText(e.target.value)} />
          <button className="btn dark" onClick={send} aria-label={t("send")}>➤</button>
        </div>
      </div>
    </>
  );
}
