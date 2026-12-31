export type Role = "laborer" | "worker" | "mechanic" | "boss";
/** How a machine is named everywhere: brand and model, e.g. "Volvo EC700". */
export const mLabel = (m: { name: string; type: string | null }) => [m.name, m.type].filter(Boolean).join(" ");
/** Everyone except regular workers uses machines and repairs. */
export const usesMachines = (r: Role) => r !== "laborer";
export type Company = { id: string; name: string; business_id: string | null; address: string | null };
export type Profile = { id: string; company_id: string; full_name: string; role: Role; lang: "fi" | "et" | "vro" | "en" | "ru"; active: boolean; is_dev?: boolean; last_seen?: string | null; first_seen?: string | null; phone?: string | null; email?: string | null; shown_role?: Role | null };
/** The role colleagues see. A developer's real role changes when they try the app as another role. */
export const pubRole = (p: Profile): Role => p.shown_role ?? p.role;
export type Site = { id: string; name: string; client_name: string | null; client_email: string | null; sign_period: "half" | "month"; active: boolean; pending?: boolean; created_by?: string | null };
/** Own work (e.g. Halli): no client and not waiting for the office to fill one in. */
export const isOwn = (s?: Site | null) => !!s && !s.client_name && !s.pending;
export type Machine = { id: string; code: string; name: string; kind: "excav" | "loader" | "robot" | "tool" | "car"; type: string | null; serial: string | null; year: number | null; hours: number; service_every: number; last_service_hours: number; active: boolean; inspection_due?: string | null; last_service_date?: string | null; driver_id?: string | null; created_by?: string | null; vin?: string | null; user_ids?: string[] };
export const isCar = (m: { kind: string }) => m.kind === "car";
export type Entry = { id?: string; user_id: string; work_date: string; site_id: string; task: string; start_time: string; end_time: string; break_min: number; paid_hours: number; client_hours: number; reason: string | null; machine_id: string | null; queued?: boolean };
export type Sheet = { id: string; user_id: string; site_id: string; period_start: string; period_end: string; status: "sent" | "signed"; sign_token: string; rows: { date: string; task: string; hours: number; machine?: string | null }[]; machines: string[] | null; total_hours: number; sent_at: string; sent_to: string | null; signed_name: string | null; signed_at: string | null; signature_png: string | null; signature_hash: string | null };
export type Issue = { id: string; machine_id: string; reported_by: string; text: string; severity: "ok" | "lim" | "stop"; photo_path: string | null; status: "open" | "progress" | "fixed"; taken_by: string | null; fixed_by: string | null; fixed_at: string | null; fix_note: string | null; created_at: string };
export type Note = { id: string; machine_id: string; author_id: string; text: string; source: string; created_at: string };
export type AiMsg = { id: string; machine_id: string; author_id: string | null; role: "user" | "assistant"; content: string; created_at: string };
export type Room = { id: string; kind: "company" | "site"; site_id: string | null; name: string | null; created_by: string | null; created_at: string };
export type ChatMsg = { id: string; room_id: string; author_id: string; text: string | null; photo_path: string | null; created_at: string; queued?: boolean };

/** The AI repair assistant is switched off until its key is set up; flip to true when it goes live. */
export const AI_ON = false;
