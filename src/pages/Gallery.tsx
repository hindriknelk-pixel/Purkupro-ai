import { useEffect, useState } from "react";
import { Icon, Photo } from "../components";
import { useApp } from "../store";
import { photoUrl, sb, uploadPhoto } from "../lib/supabase";
import { shrink, stamp } from "../lib/util";
import { mLabel, usesMachines } from "../lib/types";

type GPhoto = { id: string; author_id: string; photo_path: string; caption: string | null; site_id: string | null; machine_id: string | null; created_at: string };
type Pick = { blob: Blob; url: string };

/** Company photo gallery: anyone adds photos, tags a site or machine, everyone sees them. */
export function Gallery() {
  const { t, me, sites, machines, people, online, toast } = useApp();
  const mach = usesMachines(me!.role);
  const [list, setList] = useState<GPhoto[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [fSite, setFSite] = useState("");
  const [fMach, setFMach] = useState("");
  const [picks, setPicks] = useState<Pick[]>([]);
  const [caption, setCaption] = useState("");
  const [site, setSite] = useState("");
  const [machine, setMachine] = useState("");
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
  const upload = async () => {
    try {
      for (let i = 0; i < picks.length; i++) {
        setBusy(`${i + 1}/${picks.length}`);
        const photo_path = await uploadPhoto(me!.company_id, picks[i].blob);
        const { error } = await sb.from("gallery_photos").insert({ company_id: me!.company_id, author_id: me!.id, photo_path, caption: caption.trim() || null, site_id: site || null, machine_id: machine || null });
        if (error) throw error;
      }
      toast("✓ " + t("galAdded"));
      setPicks([]); setCaption(""); load();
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
            <label className="f" htmlFor="g-cap">{t("galCaption")}</label>
            <input type="text" id="g-cap" value={caption} maxLength={300} onChange={(e) => setCaption(e.target.value)} placeholder={t("galCaptionPh")} />
            <label className="f" htmlFor="g-site">{t("galSite")}</label>
            <select id="g-site" value={site} onChange={(e) => setSite(e.target.value)}>
              <option value="">—</option>
              {siteOpts.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            {mach && (
              <>
                <label className="f" htmlFor="g-mach">{t("galMachine")}</label>
                <select id="g-mach" value={machine} onChange={(e) => setMachine(e.target.value)}>
                  <option value="">—</option>
                  {machOpts.map((m) => <option key={m.id} value={m.id}>{mLabel(m)}</option>)}
                </select>
              </>
            )}
            <button className="btn dark" disabled={!!busy || !online} onClick={upload}>{busy ? `${t("sending")} ${busy}` : t("galUpload").replace("{n}", String(picks.length))}</button>
            {!online && <p className="note">{t("offline")}</p>}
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
          <button key={p.id} className="gal-cell" onClick={() => setOpen(p)} aria-label={p.caption ?? ""}>
            <Photo path={p.photo_path} />
          </button>
        ))}
      </div>

      {open && (
        <Viewer
          p={open}
          who={people.find((x) => x.id === open.author_id)?.full_name ?? "?"}
          tags={[siteName(open.site_id), machName(open.machine_id)].filter(Boolean) as string[]}
          canRemove={open.author_id === me!.id || me!.role === "boss" || !!me!.is_dev}
          onClose={() => setOpen(null)}
          onRemoved={() => { setOpen(null); load(); }}
        />
      )}
    </>
  );
}

function Viewer({ p, who, tags, canRemove, onClose, onRemoved }: { p: GPhoto; who: string; tags: string[]; canRemove: boolean; onClose: () => void; onRemoved: () => void }) {
  const { t, toast } = useApp();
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
  return (
    <div className="gal-view" role="dialog" aria-modal="true" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <button className="gal-x" onClick={onClose} aria-label="×">×</button>
      <Photo path={p.photo_path} />
      <div className="gal-info">
        {p.caption && <b>{p.caption}</b>}
        <small>{who} · {stamp(p.created_at)}{tags.length ? " · " + tags.join(" · ") : ""}</small>
        <div className="gal-actions">
          <button className="btn" onClick={save}>⤢ {t("galSave")}</button>
          {canRemove && (sure
            ? <button className="btn danger" onClick={remove}>{t("removeYes")}</button>
            : <button className="btn ghost" onClick={() => setSure(true)}>{t("galRemove")}</button>)}
        </div>
      </div>
    </div>
  );
}
