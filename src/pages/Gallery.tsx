import { useEffect, useState } from "react";
import { Icon, Photo } from "../components";
import { useApp } from "../store";
import { photoUrl, sb, typedSiteId, uploadPhoto } from "../lib/supabase";
import { shrink, stamp } from "../lib/util";
import { mLabel, usesMachines } from "../lib/types";

type GPhoto = { id: string; author_id: string; photo_path: string; caption: string | null; site_id: string | null; machine_id: string | null; created_at: string };
type Pick = { blob: Blob; url: string };
/** What people can tell about a photo. `typed` is a site name being typed, null when `site` counts. */
type Info = { site: string; typed: string | null; caption: string; machine: string };
const NO_INFO: Info = { site: "", typed: null, caption: "", machine: "" };

/** Company photo gallery: anyone adds photos, tags a site or machine, everyone sees them. */
export function Gallery() {
  const { t, me, sites, machines, people, online, toast, reload } = useApp();
  const mach = usesMachines(me!.role);
  const [list, setList] = useState<GPhoto[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [fSite, setFSite] = useState("");
  const [fMach, setFMach] = useState("");
  const [picks, setPicks] = useState<Pick[]>([]);
  const [info, setInfo] = useState<Info>(NO_INFO);
  const [busy, setBusy] = useState("");
  const [open, setOpen] = useState<GPhoto | null>(null);
  const load = () =>
    sb.from("gallery_photos").select("*").order("created_at", { ascending: false }).limit(300)
      .then(({ data }) => { setList((data as GPhoto[]) ?? []); setLoaded(true); });
  useEffect(() => { if (online) load(); }, [online]); // eslint-disable-line

  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    const next: Pick[] = [];
    for (const f of Array.from(files).slice(0, 20)) {
      const blob = await shrink(f, 1600);
      next.push({ blob, url: URL.createObjectURL(blob) });
    }
    setPicks((p) => [...p, ...next].slice(0, 20));
  };
  const siteIdOf = async (v: Info) => {
    if (v.typed === null) return v.site || null;
    if (!v.typed.trim()) return null;
    const id = await typedSiteId(v.typed, sites, me!.company_id);
    reload();
    return id;
  };
  const saveInfo = async (p: GPhoto, v: Info) => {
    try {
      const change = { caption: v.caption.trim() || null, site_id: await siteIdOf(v), machine_id: v.machine || null };
      const { error } = await sb.from("gallery_photos").update(change).eq("id", p.id);
      if (error) throw error;
      setOpen({ ...p, ...change });
      load();
      toast("✓ " + t("saved2"));
      return true;
    } catch (e) {
      toast(t("error") + " " + ((e as Error).message || ""));
      return false;
    }
  };
  const upload = async () => {
    setBusy(`1/${picks.length}`);
    try {
      const site_id = await siteIdOf(info);
      for (let i = 0; i < picks.length; i++) {
        setBusy(`${i + 1}/${picks.length}`);
        const photo_path = await uploadPhoto(me!.company_id, picks[i].blob);
        const { error } = await sb.from("gallery_photos").insert({ company_id: me!.company_id, author_id: me!.id, photo_path, caption: info.caption.trim() || null, site_id, machine_id: info.machine || null });
        if (error) throw error;
      }
      toast("✓ " + t("galAdded"));
      setPicks([]); setInfo(NO_INFO); load();
    } catch (e) {
      toast(t("error") + " " + ((e as Error).message || ""));
    } finally {
      setBusy("");
    }
  };

  const shown = list.filter((p) => (!fSite || p.site_id === fSite) && (!fMach || p.machine_id === fMach));
  const siteName = (id: string | null) => sites.find((s) => s.id === id)?.name;
  const machName = (id: string | null) => { const m = machines.find((x) => x.id === id); return m ? mLabel(m) : undefined; };
  const siteOpts = sites.filter((s) => s.active !== false);
  const machOpts = machines.filter((m) => m.active !== false);

  return (
    <>
      <h1>{t("gallery")}</h1>
      <p className="sub">{t("gallerySub")}</p>

      <div className="card">
        <label className="btn ghost" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 0 }}>
          <Icon name="cam" /> {t("galPick")}
          <input type="file" accept="image/*" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
        </label>
        {picks.length > 0 && (
          <>
            <div className="gal-picks">
              {picks.map((p, i) => (
                <div className="thumb" key={p.url}><img src={p.url} alt="" /><button onClick={() => setPicks(picks.filter((_, j) => j !== i))} aria-label="×">×</button></div>
              ))}
            </div>
            <InfoFields v={info} set={setInfo} />
            <button className="btn dark" disabled={!!busy || !online} onClick={upload}>{busy ? `${t("sending")} ${busy}` : t("galUpload").replace("{n}", String(picks.length))}</button>
            {!online && <p className="note">{t("galOffline")}</p>}
          </>
        )}
      </div>

      <div className="gal-filter">
        <select aria-label={t("galSite")} value={fSite} onChange={(e) => setFSite(e.target.value)}>
          <option value="">{t("galAllSites")}</option>
          {siteOpts.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        {mach && (
          <select aria-label={t("galMachine")} value={fMach} onChange={(e) => setFMach(e.target.value)}>
            <option value="">{t("galAllMachines")}</option>
            {machOpts.map((m) => <option key={m.id} value={m.id}>{mLabel(m)}</option>)}
          </select>
        )}
      </div>

      {loaded && !shown.length && <p className="sub">{t("galEmpty")}</p>}
      <div className="gal-grid">
        {shown.map((p) => (
          <button key={p.id} className="gal-cell" onClick={() => setOpen(p)} aria-label={[siteName(p.site_id), p.caption].filter(Boolean).join(", ") || t("galSave")}>
            <Photo path={p.photo_path} />
            {(siteName(p.site_id) || p.caption) && (
              <span className="gal-tag">{siteName(p.site_id) && <b>{siteName(p.site_id)}</b>}{p.caption && <span>{p.caption}</span>}</span>
            )}
          </button>
        ))}
      </div>

      {open && (
        <Viewer
          key={open.id}
          p={open}
          who={people.find((x) => x.id === open.author_id)?.full_name ?? "?"}
          tags={[siteName(open.site_id), machName(open.machine_id)].filter(Boolean) as string[]}
          canEdit={open.author_id === me!.id || me!.role === "boss" || !!me!.is_dev}
          onClose={() => setOpen(null)}
          onSave={(v) => saveInfo(open, v)}
          onRemoved={() => { setOpen(null); load(); }}
        />
      )}
    </>
  );
}

/** Site (picked or typed), note and machine. Used when adding photos and when fixing one later. */
function InfoFields({ v, set }: { v: Info; set: (v: Info) => void }) {
  const { t, me, sites, machines } = useApp();
  const typed = v.typed?.trim() ?? "";
  const siteOpts = sites.filter((s) => s.active !== false && s.name.toLowerCase().includes(typed.toLowerCase()));
  return (
    <>
      <label className="f" htmlFor="g-site">{t("galWhere")}</label>
      <input type="text" id="g-site" autoComplete="off" maxLength={120} placeholder={t("newSiteHint")}
        value={v.typed ?? sites.find((s) => s.id === v.site)?.name ?? ""}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          const hit = sites.find((s) => s.name.trim().toLowerCase() === e.target.value.trim().toLowerCase());
          set(hit ? { ...v, site: hit.id, typed: null } : { ...v, site: "", typed: e.target.value });
        }} />
      {typed && <p className="sub" style={{ margin: "6px 0 0" }}>+ {t("newSite")}: <b>{typed}</b></p>}
      <div className="chips gal-sites">
        {siteOpts.map((s) => {
          const on = v.typed === null && v.site === s.id;
          return <button type="button" key={s.id} className={"chip" + (on ? " on" : "")} aria-pressed={on} onClick={() => set({ ...v, site: on ? "" : s.id, typed: null })}>{s.name}</button>;
        })}
      </div>
      <label className="f" htmlFor="g-cap">{t("galCaption")}</label>
      <textarea id="g-cap" value={v.caption} maxLength={300} onChange={(e) => set({ ...v, caption: e.target.value })} placeholder={t("galCaptionPh")} />
      {usesMachines(me!.role) && (
        <>
          <label className="f" htmlFor="g-mach">{t("galMachine")}</label>
          <select id="g-mach" value={v.machine} onChange={(e) => set({ ...v, machine: e.target.value })}>
            <option value="">—</option>
            {machines.filter((m) => m.active !== false || m.id === v.machine).map((m) => <option key={m.id} value={m.id}>{mLabel(m)}</option>)}
          </select>
        </>
      )}
    </>
  );
}

function Viewer({ p, who, tags, canEdit, onClose, onSave, onRemoved }: { p: GPhoto; who: string; tags: string[]; canEdit: boolean; onClose: () => void; onSave: (v: Info) => Promise<boolean>; onRemoved: () => void }) {
  const { t, toast, online } = useApp();
  const [edit, setEdit] = useState<Info | null>(null);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [onClose]);
  const remove = async () => {
    const { error } = await sb.from("gallery_photos").delete().eq("id", p.id);
    if (error) return toast(t("error") + " " + error.message);
    await sb.storage.from("photos").remove([p.photo_path]);
    toast("✓ " + t("galRemoved"));
    onRemoved();
  };
  const save = async () => {
    const url = await photoUrl(p.photo_path);
    if (url) window.open(url, "_blank", "noopener");
  };
  if (edit) return (
    <div className="gal-view edit" role="dialog" aria-modal="true">
      <div className="card gal-edit">
        <Photo path={p.photo_path} />
        <InfoFields v={edit} set={setEdit} />
        <button className="btn dark" disabled={busy || !online} onClick={async () => { setBusy(true); const ok = await onSave(edit); setBusy(false); if (ok) setEdit(null); }}>{t("saveBtn")}</button>
        <button className="btn ghost" disabled={busy} onClick={() => setEdit(null)}>{t("cancel")}</button>
        {!online && <p className="note">{t("galOffline")}</p>}
      </div>
    </div>
  );
  return (
    <div className="gal-view" role="dialog" aria-modal="true" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <button className="gal-x" onClick={onClose} aria-label="×">×</button>
      <Photo path={p.photo_path} />
      <div className="gal-info">
        {p.caption && <b>{p.caption}</b>}
        <small>{who} · {stamp(p.created_at)}{tags.length ? " · " + tags.join(" · ") : ""}</small>
        <div className="gal-actions">
          <button className="btn" onClick={save}>⤢ {t("galSave")}</button>
          {canEdit && <button className="btn ghost" onClick={() => setEdit({ site: p.site_id ?? "", typed: null, caption: p.caption ?? "", machine: p.machine_id ?? "" })}>{t(p.site_id || p.caption ? "editSite" : "galAddInfo")}</button>}
          {canEdit && (sure
            ? <button className="btn danger" onClick={remove}>{t("removeYes")}</button>
            : <button className="btn ghost" onClick={() => setSure(true)}>{t("galRemove")}</button>)}
        </div>
      </div>
    </div>
  );
}
