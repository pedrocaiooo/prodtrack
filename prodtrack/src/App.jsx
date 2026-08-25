import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  Calendar as CalendarIcon, LayoutGrid, BarChart3, Plus, Pin, PinOff, X,
  Play, Pause, RotateCcw, SkipForward, Timer, CheckSquare, StickyNote,
  Image as ImageIcon, Activity, Trash2, ChevronLeft, ChevronRight, Flame,
  Clock, Check, GripVertical, Settings, Download, Upload, RotateCw, Target, Magnet,
} from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
  PieChart, Pie, Cell, Legend, ReferenceLine,
} from "recharts";

/* ============================================================================
   ProdTrack — tracking de produtividade offline
   Camada Renderer (React). A persistência usa o armazenamento do artifact como
   substituto do SQLite/Prisma; a lógica de dados migra para o processo Electron
   trocando `store` por handlers IPC. Design: DESIGN.md (estilo Apple).
============================================================================ */

const SCHEMA_VERSION = 2;
const GRID = 16;

/* ---------- tokens de design (DESIGN.md) ---------- */
const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;600;700&display=swap');
:root{
  --primary:#0066cc; --primary-focus:#0071e3; --primary-on-dark:#2997ff;
  --ink:#1d1d1f; --ink-80:#333333; --ink-48:#7a7a7a;
  --divider:#f0f0f0; --hairline:#e0e0e0;
  --canvas:#ffffff; --parchment:#f5f5f7; --pearl:#fafafc;
}
.pt-root *{ box-sizing:border-box; }
.pt-root{
  font-family:-apple-system,system-ui,"SF Pro Text",Inter,"Segoe UI",Roboto,sans-serif;
  color:var(--ink); background:var(--canvas); height:100%;
  -webkit-font-smoothing:antialiased; letter-spacing:-0.01em;
}
.pt-root button{ font-family:inherit; }
.pt-fadein{ animation:ptf .35s ease both; }
@keyframes ptf{ from{opacity:0; transform:translateY(6px);} to{opacity:1; transform:none;} }

.btn-primary{ background:var(--primary); color:#fff; border:none; border-radius:9999px;
  padding:9px 18px; font-size:15px; font-weight:400; letter-spacing:-0.2px; cursor:pointer;
  transition:transform .12s ease; }
.btn-primary:active{ transform:scale(.96); }
.btn-primary:disabled{ background:var(--divider); color:var(--ink-48); cursor:default; }
.btn-ghost{ background:transparent; color:var(--primary); border:1px solid var(--primary);
  border-radius:9999px; padding:9px 18px; font-size:15px; cursor:pointer; transition:transform .12s ease;}
.btn-ghost:active{ transform:scale(.96); }
.btn-util{ background:var(--pearl); color:var(--ink-80); border:1px solid var(--divider);
  border-radius:8px; padding:7px 12px; font-size:13px; cursor:pointer; transition:transform .12s ease;
  display:inline-flex; align-items:center; gap:6px; }
.btn-util:active{ transform:scale(.95); }
.btn-util.on{ background:var(--primary); color:#fff; border-color:var(--primary); }
.btn-danger{ color:#c0392b; }
.icon-btn{ width:30px; height:30px; display:inline-flex; align-items:center; justify-content:center;
  border:none; background:transparent; color:var(--ink-48); border-radius:9999px; cursor:pointer;
  transition:transform .12s ease, background .12s ease; }
.icon-btn:hover{ background:var(--parchment); color:var(--ink); }
.icon-btn:active{ transform:scale(.9); }

.card{ background:var(--canvas); border:1px solid var(--hairline); border-radius:18px; }
:focus-visible{ outline:2px solid var(--primary-focus); outline-offset:2px; }

input.bare, textarea.bare{ border:none; background:transparent; font-family:inherit; color:var(--ink);
  width:100%; resize:none; outline:none; letter-spacing:-0.01em; }
input.bare::placeholder, textarea.bare::placeholder{ color:var(--ink-48); }
input.field{ font-family:inherit; font-size:14px; color:var(--ink); background:var(--canvas);
  border:1px solid var(--hairline); border-radius:8px; padding:7px 10px; outline:none; }
input.field:focus{ border-color:var(--primary); }

.pt-scroll::-webkit-scrollbar{ width:10px; height:10px; }
.pt-scroll::-webkit-scrollbar-thumb{ background:var(--hairline); border-radius:9999px; border:3px solid var(--canvas); }
.pt-scroll::-webkit-scrollbar-track{ background:transparent; }

.seg{ display:inline-flex; background:var(--parchment); border-radius:9999px; padding:4px; gap:2px; }
.seg button{ border:none; background:transparent; color:var(--ink-80); cursor:pointer;
  padding:7px 16px; border-radius:9999px; font-size:14px; display:inline-flex; align-items:center;
  gap:7px; transition:transform .12s ease; }
.seg button:active{ transform:scale(.96); }
.seg button.on{ background:var(--primary); color:#fff; }

.widget{ position:absolute; background:var(--canvas); border:1px solid var(--hairline);
  border-radius:18px; display:flex; flex-direction:column; overflow:hidden; }
.widget:focus-visible{ outline:2px solid var(--primary-focus); outline-offset:2px; }
.widget-head{ height:38px; display:flex; align-items:center; gap:6px; padding:0 8px 0 10px;
  border-bottom:1px solid var(--divider); cursor:grab; user-select:none; flex:none; }
.widget-head:active{ cursor:grabbing; }
.widget-body{ flex:1; overflow:auto; padding:12px 14px; }
.rz{ position:absolute; right:2px; bottom:2px; width:16px; height:16px; cursor:nwse-resize; color:var(--ink-48); }
.chip{ font-size:11px; color:var(--ink-48); letter-spacing:-0.02em; }

.pt-toast{ position:fixed; bottom:22px; left:50%; transform:translateX(-50%); z-index:200;
  background:var(--ink); color:#fff; border-radius:12px; padding:11px 16px; font-size:14px;
  display:flex; align-items:center; gap:14px; box-shadow:0 6px 24px rgba(0,0,0,0.18); }
.pt-toast button{ background:transparent; border:none; color:var(--primary-on-dark); cursor:pointer;
  font-size:14px; font-weight:600; }
.pop{ position:absolute; z-index:120; }
.pop-card{ background:var(--canvas); border:1px solid var(--hairline); border-radius:14px; padding:8px; }
`;

/* ---------- utilidades ---------- */
const uid = () => Math.random().toString(36).slice(2, 10);
const pad = (n) => String(n).padStart(2, "0");
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayKey = () => keyOf(new Date());
const parseKey = (k) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
const MONTHS = ["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
const WEEK = ["seg","ter","qua","qui","sex","sáb","dom"];
const prettyDate = (k) => { const d = parseKey(k); return `${d.getDate()} de ${MONTHS[d.getMonth()]}`; };
const fmtClock = (s) => `${pad(Math.floor(Math.max(0,s)/60))}:${pad(Math.floor(Math.max(0,s)%60))}`;
const fmtMin = (min) => { const h = Math.floor(min/60), m = Math.round(min%60); return h ? `${h}h ${pad(m)}m` : `${m}m`; };
const dowMon = (d) => (d.getDay() + 6) % 7;               // segunda = 0 … domingo = 6
const snap = (v, on) => (on ? Math.round(v / GRID) * GRID : Math.round(v));
const weekDates = (k) => {                                // 7 chaves seg..dom da semana de k
  const d = parseKey(k); const mon = new Date(d); mon.setDate(d.getDate() - dowMon(d));
  return Array.from({ length: 7 }, (_, i) => { const x = new Date(mon); x.setDate(mon.getDate() + i); return keyOf(x); });
};
const addSubject = (list, name) => {
  const t = (name || "").trim(); if (!t) return list;
  if (list.some((s) => s.toLowerCase() === t.toLowerCase())) return list;
  return [...list, t];
};

function ding() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const ac = new AC(); const o = ac.createOscillator(); const g = ac.createGain();
    o.connect(g); g.connect(ac.destination); o.type = "sine"; o.frequency.value = 660;
    g.gain.setValueAtTime(0.0001, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.18, ac.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.5);
    o.start(); o.stop(ac.currentTime + 0.5);
  } catch {}
}
function notify(title, body) {
  try {
    if (typeof Notification === "undefined") return;
    if (Notification.permission === "granted") new Notification(title, { body });
    else if (Notification.permission !== "denied") Notification.requestPermission();
  } catch {}
}
function download(name, text) {
  try {
    const blob = new Blob([text], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  } catch {}
}

/* ---------- armazenamento (stand-in do SQLite) ---------- */
// Persistência local no navegador. Trocar por IPC->Prisma no build Electron.
const store = {
  async get(key) {
    try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : null; } catch { return null; }
  },
  async set(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { console.warn("Falha ao salvar", key, e); }
  },
};
const K = {
  boards: "prodtrack:boards", sessions: "prodtrack:sessions", habits: "prodtrack:habits",
  subjects: "prodtrack:subjects", settings: "prodtrack:settings", backup: "prodtrack:backup",
};
const DEFAULT_SETTINGS = { dailyGoalMin: 120, snap: true, schemaVersion: SCHEMA_VERSION };

/* ============================================================================
   WIDGETS
============================================================================ */

function PomodoroWidget({ data, onChange, editable, services }) {
  const [, tick] = useState(0);
  const LEN = { focus: data.focusMin * 60, short: data.shortMin * 60, long: data.longMin * 60 };
  const len = LEN[data.phase] || LEN.focus;
  const elapsed = data.accrued + (data.running && data.startedAt ? (Date.now() - data.startedAt) / 1000 : 0);
  const remaining = Math.max(0, len - elapsed);

  useEffect(() => {
    if (!editable || !data.running) return;
    const id = setInterval(() => tick((t) => t + 1), 250);
    return () => clearInterval(id);
  }, [editable, data.running]);

  // fim de fase
  useEffect(() => {
    if (!editable || !data.running || remaining > 0) return;
    if (data.phase === "focus") {
      services.onLogSession({ subject: data.subject || "Estudo", duration: Math.round(len) });
      const done = (data.completedFocus || 0) + 1;
      const next = done % (data.longEvery || 4) === 0 ? "long" : "short";
      onChange({ ...data, phase: next, accrued: 0, startedAt: Date.now(), completedFocus: done });
      notify("Foco concluído", "Hora da pausa."); ding();
    } else {
      onChange({ ...data, phase: "focus", accrued: 0, startedAt: Date.now() });
      notify("Pausa concluída", "De volta ao foco."); ding();
    }
  }, [editable, data.running, remaining]); // eslint-disable-line

  const logPartial = () => {
    if (data.phase === "focus" && elapsed >= 60)
      services.onLogSession({ subject: data.subject || "Estudo", duration: Math.round(elapsed) });
  };
  const start = () => onChange({ ...data, running: true, startedAt: Date.now() });
  const pause = () => onChange({ ...data, running: false, startedAt: null, accrued: elapsed });
  const reset = () => { logPartial(); onChange({ ...data, running: false, startedAt: null, accrued: 0 }); };
  const skip = () => {
    logPartial();
    if (data.phase === "focus") {
      const done = (data.completedFocus || 0) + 1;
      const next = done % (data.longEvery || 4) === 0 ? "long" : "short";
      onChange({ ...data, phase: next, accrued: 0, running: false, startedAt: null, completedFocus: done });
    } else onChange({ ...data, phase: "focus", accrued: 0, running: false, startedAt: null });
  };
  const setMin = (field, v) => onChange({ ...data, [field]: Math.max(1, Math.min(180, v || 1)), accrued: 0, running: false, startedAt: null });

  const isFocus = data.phase === "focus";
  const ringColor = isFocus ? "var(--primary)" : "var(--ink-48)";
  const label = isFocus ? "foco" : data.phase === "long" ? "pausa longa" : "pausa";
  const R = 46, C = 2 * Math.PI * R, pct = len ? 1 - remaining / len : 0;

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
      <input className="bare" list="pt-subjects" disabled={!editable} value={data.subject}
        onChange={(e) => onChange({ ...data, subject: e.target.value })}
        onBlur={(e) => services.addSubject(e.target.value)}
        placeholder="Assunto" style={{ textAlign: "center", fontSize: 14, fontWeight: 600 }} />
      <datalist id="pt-subjects">{services.subjects.map((s) => <option key={s} value={s} />)}</datalist>

      <div style={{ position: "relative", width: 116, height: 116 }}>
        <svg width="116" height="116" style={{ transform: "rotate(-90deg)" }}>
          <circle cx="58" cy="58" r={R} fill="none" stroke="var(--divider)" strokeWidth="7" />
          <circle cx="58" cy="58" r={R} fill="none" stroke={ringColor} strokeWidth="7" strokeLinecap="round"
            strokeDasharray={C} strokeDashoffset={C * (1 - pct)} style={{ transition: "stroke-dashoffset .3s linear" }} />
        </svg>
        <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
          <div style={{ fontSize: 26, fontWeight: 600, letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums" }}>{fmtClock(remaining)}</div>
          <div className="chip">{label}</div>
        </div>
      </div>

      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
        {data.running
          ? <button className="btn-util" onClick={pause} disabled={!editable}><Pause size={14} /> Pausar</button>
          : <button className="btn-util" onClick={start} disabled={!editable}><Play size={14} /> Iniciar</button>}
        <button className="icon-btn" onClick={reset} disabled={!editable} title="Zerar fase"><RotateCcw size={15} /></button>
        <button className="icon-btn" onClick={skip} disabled={!editable} title="Pular fase"><SkipForward size={15} /></button>
      </div>

      <div className="chip" style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", justifyContent: "center" }}>
        <span>ciclo {(data.completedFocus % (data.longEvery || 4)) + (isFocus ? 1 : 0)}/{data.longEvery || 4}</span>
        {!data.running && editable && (
          <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <MiniNum label="foco" value={data.focusMin} onChange={(v) => setMin("focusMin", v)} />
            <MiniNum label="pausa" value={data.shortMin} onChange={(v) => setMin("shortMin", v)} />
          </span>
        )}
      </div>
    </div>
  );
}
const MiniNum = ({ label, value, onChange }) => (
  <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
    <input className="bare" type="number" value={value} onChange={(e) => onChange(Number(e.target.value))}
      style={{ width: 32, textAlign: "center", fontSize: 12, color: "var(--ink-80)" }} />{label}
  </span>
);

function ChecklistWidget({ data, onChange, editable }) {
  const [draft, setDraft] = useState("");
  const items = data.items || [];
  const add = () => { const t = draft.trim(); if (!t) return; onChange({ ...data, items: [...items, { id: uid(), text: t, done: false }] }); setDraft(""); };
  const toggle = (id) => onChange({ ...data, items: items.map((i) => i.id === id ? { ...i, done: !i.done } : i) });
  const remove = (id) => onChange({ ...data, items: items.filter((i) => i.id !== id) });
  const done = items.filter((i) => i.done).length;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, height: "100%" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <input className="bare" disabled={!editable} value={data.title} onChange={(e) => onChange({ ...data, title: e.target.value })} style={{ fontSize: 14, fontWeight: 600 }} />
        <span className="chip" style={{ flex: "none" }}>{done}/{items.length}</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 2, overflow: "auto", flex: 1 }} className="pt-scroll">
        {items.map((i) => (
          <div key={i.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "2px 0" }}>
            <button onClick={() => editable && toggle(i.id)} style={{ flex: "none", width: 18, height: 18, borderRadius: 6,
              border: `1.5px solid ${i.done ? "var(--primary)" : "var(--hairline)"}`, background: i.done ? "var(--primary)" : "transparent",
              display: "flex", alignItems: "center", justifyContent: "center", cursor: editable ? "pointer" : "default", padding: 0 }}>
              {i.done && <Check size={12} color="#fff" strokeWidth={3} />}
            </button>
            <span style={{ flex: 1, fontSize: 14, color: i.done ? "var(--ink-48)" : "var(--ink)", textDecoration: i.done ? "line-through" : "none" }}>{i.text}</span>
            {editable && <button className="icon-btn" style={{ width: 24, height: 24 }} onClick={() => remove(i.id)}><X size={13} /></button>}
          </div>
        ))}
        {items.length === 0 && <div className="chip" style={{ padding: "6px 0" }}>Sem itens ainda.</div>}
      </div>
      {editable && (
        <div style={{ display: "flex", gap: 6, borderTop: "1px solid var(--divider)", paddingTop: 8 }}>
          <input className="bare" value={draft} placeholder="Adicionar item…" onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} style={{ fontSize: 14 }} />
          <button className="icon-btn" onClick={add}><Plus size={16} /></button>
        </div>
      )}
    </div>
  );
}

function NoteWidget({ data, onChange, editable }) {
  return <textarea className="bare pt-scroll" disabled={!editable} value={data.text}
    onChange={(e) => onChange({ ...data, text: e.target.value })} placeholder="Escreva uma anotação…"
    style={{ height: "100%", fontSize: 14, lineHeight: 1.5 }} />;
}

function ImageWidget({ data, onChange, editable }) {
  const fileRef = useRef(null);
  const onFile = (f) => {
    if (!f) return;
    if (f.size > 1.8 * 1024 * 1024) { alert("Imagem muito grande para o armazenamento local (máx. ~1,8 MB)."); return; }
    const r = new FileReader(); r.onload = () => onChange({ ...data, src: r.result }); r.readAsDataURL(f);
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, height: "100%" }}>
      <div style={{ flex: 1, borderRadius: 8, background: "var(--parchment)", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
        {data.src ? <img src={data.src} alt={data.caption || "imagem"} style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }} />
          : <div className="chip" style={{ textAlign: "center", padding: 12 }}>Nenhuma imagem</div>}
      </div>
      {editable && (
        <div style={{ display: "flex", gap: 6 }}>
          <button className="btn-util" onClick={() => fileRef.current?.click()}>Enviar</button>
          <input className="bare" placeholder="ou cole uma URL" value={data.src?.startsWith("data:") ? "" : data.src} onChange={(e) => onChange({ ...data, src: e.target.value })} style={{ fontSize: 13 }} />
          <input ref={fileRef} type="file" accept="image/*" style={{ display: "none" }} onChange={(e) => onFile(e.target.files?.[0])} />
        </div>
      )}
      {(editable || data.caption) && (
        <input className="bare" disabled={!editable} value={data.caption} placeholder="Legenda" onChange={(e) => onChange({ ...data, caption: e.target.value })} style={{ fontSize: 12, color: "var(--ink-48)", textAlign: "center" }} />
      )}
    </div>
  );
}

// HABIT agora é a *visualização* de uma entidade Habit que atravessa dias.
function HabitWidget({ data, editable, services }) {
  const habit = services.habits.find((h) => h.id === data.habitId);
  if (!habit) return <div className="chip">Hábito indisponível.</div>;
  const week = weekDates(services.boardDateKey);
  const tk = todayKey();
  const streak = (() => {
    let s = 0; const d = parseKey(services.boardDateKey);
    for (let i = 0; i < 400; i++) { const x = new Date(d); x.setDate(d.getDate() - i); const done = !!habit.entries[keyOf(x)];
      if (done) s++; else if (i === 0) continue; else break; } return s;
  })();
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, height: "100%" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <input className="bare" disabled={!editable} value={habit.title} onChange={(e) => services.renameHabit(habit.id, e.target.value)} style={{ fontSize: 14, fontWeight: 600 }} />
        <span className="chip" style={{ flex: "none", display: "flex", alignItems: "center", gap: 4 }}><Flame size={12} /> {streak}</span>
      </div>
      <div style={{ display: "flex", gap: 6, justifyContent: "space-between", flex: 1, alignItems: "center" }}>
        {week.map((k, i) => {
          const done = !!habit.entries[k]; const future = k > tk; const num = parseKey(k).getDate();
          return (
            <button key={k} disabled={!editable || future} onClick={() => services.toggleHabit(habit.id, k)}
              style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 5, border: "none",
                background: "transparent", cursor: editable && !future ? "pointer" : "default", padding: 0, opacity: future ? 0.4 : 1 }}>
              <span className="chip">{WEEK[i]}</span>
              <span style={{ width: 26, height: 26, borderRadius: 9999, border: `1.5px solid ${done ? "var(--primary)" : "var(--hairline)"}`,
                background: done ? "var(--primary)" : "transparent", display: "flex", alignItems: "center", justifyContent: "center" }}>
                {done ? <Check size={14} color="#fff" strokeWidth={3} /> : <span style={{ fontSize: 10, color: "var(--ink-48)" }}>{num}</span>}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- registry de widgets (versionado + migrável) ---------- */
const WIDGETS = {
  POMODORO: {
    label: "Pomodoro", icon: Timer, w: 250, h: 330, minW: 220, minH: 320, Component: PomodoroWidget,
    make: () => ({ subject: "Estudo", focusMin: 25, shortMin: 5, longMin: 15, longEvery: 4, phase: "focus", running: false, startedAt: null, accrued: 0, completedFocus: 0, v: 2 }),
    migrate: (d) => (d.v >= 2 ? d : { subject: d.subject || "Estudo", focusMin: d.workMin || 25, shortMin: 5, longMin: 15, longEvery: 4, phase: "focus", running: false, startedAt: null, accrued: 0, completedFocus: 0, v: 2 }),
    reset: (d) => ({ ...d, running: false, startedAt: null, accrued: 0, completedFocus: 0, phase: "focus" }),
    freeze: (d) => ({ ...d, running: false, startedAt: null, accrued: d.accrued }),
  },
  CHECKLIST: {
    label: "Checklist", icon: CheckSquare, w: 280, h: 300, minW: 220, minH: 180, Component: ChecklistWidget,
    make: () => ({ title: "Tarefas do dia", items: [], v: 2 }),
    migrate: (d) => ({ ...d, v: 2 }),
    reset: (d) => ({ ...d, items: (d.items || []).map((i) => ({ ...i, done: false })) }),
  },
  NOTE: { label: "Anotação", icon: StickyNote, w: 280, h: 240, minW: 200, minH: 140, Component: NoteWidget,
    make: () => ({ text: "", v: 2 }), migrate: (d) => ({ ...d, v: 2 }), reset: (d) => d },
  IMAGE: { label: "Imagem", icon: ImageIcon, w: 300, h: 260, minW: 220, minH: 180, Component: ImageWidget,
    make: () => ({ src: "", caption: "", v: 2 }), migrate: (d) => ({ ...d, v: 2 }), reset: (d) => d },
  HABIT: { label: "Hábito", icon: Activity, w: 310, h: 210, minW: 280, minH: 190, Component: HabitWidget,
    make: () => ({ habitId: null, v: 2 }), migrate: (d) => ({ ...d, v: 2 }), reset: (d) => d },
};

// Cria o board de HOJE carregando os widgets fixados do dia anterior mais
// recente. Retorna um novo objeto de boards, ou null se hoje já existe.
// Usado na carga E no gatilho de meia-noite (quando o app fica aberto).
function computeRollover(prevBoards, today) {
  if (prevBoards[today]) return null;
  const prevKeys = Object.keys(prevBoards).filter((k) => k < today).sort();
  const prevK = prevKeys[prevKeys.length - 1];
  let carried = [];
  if (prevK) {
    carried = (prevBoards[prevK].widgets || []).filter((w) => w.isFixed).map((w) => {
      const meta = WIDGETS[w.type];
      return { ...w, id: uid(), data: meta && meta.reset ? meta.reset(w.data) : w.data };
    });
  }
  return { ...prevBoards, [today]: { widgets: carried } };
}

/* ============================================================================
   FRAME (arrastar / redimensionar / teclado / pin / excluir)
============================================================================ */
function WidgetFrame({ widget, editable, boundsRef, snapOn, services, onChange, onMove, onRemove, onFocus }) {
  const meta = WIDGETS[widget.type];
  const Icon = meta.icon;
  const Body = meta.Component;
  const drag = useRef(null);

  const onHeadDown = (e) => {
    if (!editable || e.target.closest("button") || e.target.closest("input")) return;
    onFocus(widget.id);
    const box = boundsRef.current.getBoundingClientRect();
    drag.current = { mode: "move", sx: e.clientX, sy: e.clientY, ox: widget.x, oy: widget.y, bw: box.width };
    window.addEventListener("pointermove", onPointerMove); window.addEventListener("pointerup", onPointerUp);
  };
  const onRzDown = (e) => {
    if (!editable) return; e.stopPropagation(); onFocus(widget.id);
    drag.current = { mode: "resize", sx: e.clientX, sy: e.clientY, ow: widget.w, oh: widget.h };
    window.addEventListener("pointermove", onPointerMove); window.addEventListener("pointerup", onPointerUp);
  };
  const onPointerMove = (e) => {
    const d = drag.current; if (!d) return;
    if (d.mode === "move") {
      let x = snap(d.ox + (e.clientX - d.sx), snapOn);
      let y = snap(d.oy + (e.clientY - d.sy), snapOn);
      x = Math.max(0, Math.min(x, Math.max(0, d.bw - widget.w))); y = Math.max(0, y);
      onMove(widget.id, { x, y });
    } else {
      const w = Math.max(meta.minW, snap(d.ow + (e.clientX - d.sx), snapOn));
      const h = Math.max(meta.minH, snap(d.oh + (e.clientY - d.sy), snapOn));
      onMove(widget.id, { w, h });
    }
  };
  const onPointerUp = () => {
    drag.current = null;
    window.removeEventListener("pointermove", onPointerMove); window.removeEventListener("pointerup", onPointerUp);
    onMove(widget.id, {}, true);
  };
  const onKeyDown = (e) => {
    if (!editable || ["INPUT", "TEXTAREA"].includes(e.target.tagName)) return;
    const step = e.shiftKey ? 1 : GRID;
    const moves = { ArrowLeft: { x: -step }, ArrowRight: { x: step }, ArrowUp: { y: -step }, ArrowDown: { y: step } };
    if (moves[e.key]) { e.preventDefault(); const m = moves[e.key]; onMove(widget.id, { x: Math.max(0, widget.x + (m.x || 0)), y: Math.max(0, widget.y + (m.y || 0)) }, true); }
    else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); onRemove(widget.id); }
  };

  return (
    <div className="widget" tabIndex={editable ? 0 : -1} onKeyDown={onKeyDown} onPointerDown={() => onFocus(widget.id)}
      style={{ left: widget.x, top: widget.y, width: widget.w, height: widget.h, zIndex: widget.z,
        borderColor: widget.isFixed ? "rgba(0,102,204,0.35)" : "var(--hairline)" }}>
      <div className="widget-head" onPointerDown={onHeadDown}>
        {editable && <GripVertical size={14} color="var(--ink-48)" style={{ flex: "none" }} />}
        <Icon size={14} color="var(--primary)" style={{ flex: "none" }} />
        <span style={{ flex: 1, fontSize: 12, fontWeight: 600, color: "var(--ink-80)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{meta.label}</span>
        {editable && (
          <>
            <button className="icon-btn" style={{ width: 26, height: 26 }} title={widget.isFixed ? "Fixado — migra p/ amanhã" : "Fixar no board"} onClick={() => onChange(widget.id, { isFixed: !widget.isFixed })}>
              {widget.isFixed ? <Pin size={14} color="var(--primary)" /> : <PinOff size={14} />}
            </button>
            <button className="icon-btn" style={{ width: 26, height: 26 }} title="Remover" onClick={() => onRemove(widget.id)}><Trash2 size={14} /></button>
          </>
        )}
        {!editable && widget.isFixed && <Pin size={13} color="var(--primary)" style={{ flex: "none" }} />}
      </div>
      <div className="widget-body pt-scroll">
        <Body data={widget.data} editable={editable} services={services} onChange={(nd) => onChange(widget.id, { data: nd })} />
      </div>
      {editable && <GripVertical className="rz" size={16} onPointerDown={onRzDown} style={{ transform: "rotate(45deg)" }} />}
    </div>
  );
}

/* ============================================================================
   BOARD
============================================================================ */
function AddMenu({ onAdd }) {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ position: "relative" }}>
      <button className="btn-primary" style={{ display: "flex", alignItems: "center", gap: 7 }} onClick={() => setOpen((o) => !o)}><Plus size={16} /> Adicionar widget</button>
      {open && (
        <>
          <div style={{ position: "fixed", inset: 0, zIndex: 40 }} onClick={() => setOpen(false)} />
          <div className="card pt-fadein" style={{ position: "absolute", top: 46, right: 0, zIndex: 50, padding: 6, width: 210 }}>
            {Object.entries(WIDGETS).map(([type, m]) => {
              const I = m.icon;
              return (
                <button key={type} onClick={() => { onAdd(type); setOpen(false); }}
                  style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", border: "none", background: "transparent", padding: "9px 10px", borderRadius: 10, cursor: "pointer", fontSize: 14, color: "var(--ink)" }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = "var(--parchment)")} onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}>
                  <I size={16} color="var(--primary)" /> {m.label}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

function Ring({ value, size = 34, stroke = 4, color = "var(--primary)" }) {
  const R = (size - stroke) / 2, C = 2 * Math.PI * R, p = Math.min(1, Math.max(0, value));
  return (
    <svg width={size} height={size} style={{ transform: "rotate(-90deg)", flex: "none" }}>
      <circle cx={size / 2} cy={size / 2} r={R} fill="none" stroke="var(--divider)" strokeWidth={stroke} />
      <circle cx={size / 2} cy={size / 2} r={R} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - p)} style={{ transition: "stroke-dashoffset .4s ease" }} />
    </svg>
  );
}

function Board({ dateK, board, editable, snapOn, onToggleSnap, todayMin, goal, services, onUpdate }) {
  const boundsRef = useRef(null);
  const widgets = board?.widgets || [];
  const apply = (fn, persist = true) => onUpdate(dateK, fn, persist);

  const addWidget = (type) => {
    const m = WIDGETS[type];
    // efeitos colaterais (criar entidade Habit) acontecem fora do updater
    const data = type === "HABIT" ? { habitId: services.createHabit("Novo hábito"), v: 2 } : m.make();
    apply((ws) => {
      const maxZ = ws.reduce((a, w) => Math.max(a, w.z), 0);
      const n = ws.length; const x = 24 + (n % 4) * 30, y = 24 + (n % 4) * 30;
      return [...ws, { id: uid(), type, x, y, w: m.w, h: m.h, z: maxZ + 1, isFixed: false, data }];
    });
  };
  const patch = (id, p, persist = true) => apply((ws) => ws.map((w) => w.id === id ? { ...w, ...p } : w), persist);
  const move = (id, p, persist = false) => apply((ws) => ws.map((w) => w.id === id ? { ...w, ...p } : w), persist);
  const focus = (id) => apply((ws) => {
    const maxZ = ws.reduce((a, w) => Math.max(a, w.z), 0); const cur = ws.find((w) => w.id === id);
    if (cur && cur.z === maxZ) return ws; return ws.map((w) => w.id === id ? { ...w, z: maxZ + 1 } : w);
  }, false);
  const remove = (id) => { const w = widgets.find((x) => x.id === id); apply((ws) => ws.filter((x) => x.id !== id)); if (w) services.onDeleted(dateK, w); };

  const goalPct = goal ? todayMin / goal : 0;

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 28px", borderBottom: "1px solid var(--divider)", flex: "none", gap: 12 }}>
        <div>
          <div style={{ fontSize: 21, fontWeight: 600, letterSpacing: "-0.01em" }}>{dateK === todayKey() ? "Hoje" : prettyDate(dateK)}</div>
          <div className="chip">{dateK === todayKey() ? prettyDate(dateK) : "board arquivado — somente leitura"} · {widgets.length} widget{widgets.length === 1 ? "" : "s"}</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {editable && (
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginRight: 4 }} title="Progresso da meta diária">
              <Ring value={goalPct} color={goalPct >= 1 ? "var(--primary)" : "var(--primary)"} />
              <div style={{ lineHeight: 1.1 }}>
                <div style={{ fontSize: 13, fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{Math.round(todayMin)}/{goal}<span className="chip"> min</span></div>
                <div className="chip">{goalPct >= 1 ? "meta batida ✓" : "meta do dia"}</div>
              </div>
            </div>
          )}
          {editable && <button className={"btn-util" + (snapOn ? " on" : "")} onClick={onToggleSnap} title="Encaixe na grade"><Magnet size={14} /> Encaixe</button>}
          {editable ? <AddMenu onAdd={addWidget} /> : <span className="btn-util" style={{ cursor: "default" }}>Somente leitura</span>}
        </div>
      </div>

      <div ref={boundsRef} className="pt-scroll" style={{ position: "relative", flex: 1, overflow: "auto",
        background: snapOn && editable ? "var(--parchment) radial-gradient(var(--hairline) 1px, transparent 1px)" : "var(--parchment)",
        backgroundSize: snapOn && editable ? `${GRID}px ${GRID}px` : undefined }}>
        <div style={{ position: "relative", minHeight: 900, minWidth: "100%", height: "100%" }}>
          {widgets.length === 0 && (
            <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8, color: "var(--ink-48)" }}>
              <LayoutGrid size={30} strokeWidth={1.5} />
              <div style={{ fontSize: 17, color: "var(--ink-80)" }}>{editable ? "Seu board está vazio" : "Nenhum registro neste dia"}</div>
              {editable && <div className="chip">Adicione um widget para começar o dia.</div>}
            </div>
          )}
          {widgets.map((w) => (
            <WidgetFrame key={w.id} widget={w} editable={editable} boundsRef={boundsRef} snapOn={snapOn} services={services}
              onChange={patch} onMove={move} onRemove={remove} onFocus={focus} />
          ))}
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   CALENDÁRIO
============================================================================ */
function CalendarView({ boards, byDay, goal, onOpen }) {
  const [cursor, setCursor] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const y = cursor.getFullYear(), m = cursor.getMonth();
  const lead = dowMon(new Date(y, m, 1)); const dim = new Date(y, m + 1, 0).getDate();
  const cells = []; for (let i = 0; i < lead; i++) cells.push(null); for (let d = 1; d <= dim; d++) cells.push(d);
  const tk = todayKey();
  return (
    <div style={{ maxWidth: 900, margin: "0 auto", padding: "40px 28px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 24 }}>
        <div style={{ fontSize: 28, fontWeight: 600, letterSpacing: "-0.01em" }}>{MONTHS[m][0].toUpperCase() + MONTHS[m].slice(1)} <span style={{ color: "var(--ink-48)", fontWeight: 400 }}>{y}</span></div>
        <div style={{ display: "flex", gap: 6 }}>
          <button className="icon-btn" onClick={() => setCursor(new Date(y, m - 1, 1))}><ChevronLeft size={18} /></button>
          <button className="btn-util" onClick={() => { const d = new Date(); setCursor(new Date(d.getFullYear(), d.getMonth(), 1)); }}>Hoje</button>
          <button className="icon-btn" onClick={() => setCursor(new Date(y, m + 1, 1))}><ChevronRight size={18} /></button>
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 8 }}>
        {WEEK.map((w) => <div key={w} className="chip" style={{ textAlign: "center", paddingBottom: 4 }}>{w}</div>)}
        {cells.map((d, i) => {
          if (d === null) return <div key={i} />;
          const k = keyOf(new Date(y, m, d)); const b = boards[k]; const hasBoard = b && b.widgets && b.widgets.length > 0;
          const min = byDay[k] || 0; const met = min >= goal; const isToday = k === tk; const openable = isToday || hasBoard;
          return (
            <button key={i} onClick={() => openable && onOpen(k)} className="card"
              style={{ aspectRatio: "1", padding: 10, display: "flex", flexDirection: "column", justifyContent: "space-between",
                cursor: openable ? "pointer" : "default", background: isToday ? "var(--pearl)" : "var(--canvas)",
                borderColor: isToday ? "var(--primary)" : "var(--hairline)", opacity: openable ? 1 : 0.55, transition: "transform .12s ease" }}
              onMouseDown={(e) => openable && (e.currentTarget.style.transform = "scale(0.97)")} onMouseUp={(e) => (e.currentTarget.style.transform = "none")} onMouseLeave={(e) => (e.currentTarget.style.transform = "none")}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: 15, fontWeight: isToday ? 600 : 400, color: isToday ? "var(--primary)" : "var(--ink)" }}>{d}</span>
                {met && <Target size={12} color="var(--primary)" />}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 5, minHeight: 14 }}>
                {hasBoard && <span style={{ width: 6, height: 6, borderRadius: 9999, background: "var(--primary)" }} />}
                {min > 0 && <span className="chip">{fmtMin(min)}</span>}
              </div>
            </button>
          );
        })}
      </div>
      <div className="chip" style={{ marginTop: 20, display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
        <span style={{ display: "flex", alignItems: "center", gap: 6 }}><span style={{ width: 6, height: 6, borderRadius: 9999, background: "var(--primary)" }} /> dia com board</span>
        <span style={{ display: "flex", alignItems: "center", gap: 6 }}><Target size={12} color="var(--primary)" /> meta batida</span>
      </div>
    </div>
  );
}

/* ============================================================================
   MÉTRICAS
============================================================================ */
const PIE_RAMP = ["#0066cc", "#5a9be0", "#9cc3ec", "#c9ddf4", "#7a7a7a", "#b8b8bd"];
const HEAT_RAMP = ["#f0f0f2", "#cfe0f3", "#9cc3ec", "#5a9be0", "#0066cc"];

function Metrics({ sessions, byDay, goal, onSeed, onClear }) {
  const [range, setRange] = useState(7);
  const series = useMemo(() => {
    const out = [];
    for (let i = range - 1; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); const k = keyOf(d);
      out.push({ label: range <= 7 ? WEEK[dowMon(d)] : `${d.getDate()}/${d.getMonth() + 1}`, min: Math.round(byDay[k] || 0) }); }
    return out;
  }, [byDay, range]);
  const bySubject = useMemo(() => {
    const acc = {}; sessions.forEach((s) => { acc[s.subject] = (acc[s.subject] || 0) + s.duration / 60; });
    return Object.entries(acc).map(([name, min]) => ({ name, value: Math.round(min) })).sort((a, b) => b.value - a.value).slice(0, 6);
  }, [sessions]);
  const kpis = useMemo(() => {
    const totalMin = sessions.reduce((a, s) => a + s.duration / 60, 0);
    const avg = sessions.length ? totalMin / sessions.length : 0;
    let week = 0, metWeek = 0;
    for (let i = 0; i < 7; i++) { const d = new Date(); d.setDate(d.getDate() - i); const mm = byDay[keyOf(d)] || 0; week += mm; if (mm >= goal) metWeek++; }
    let streak = 0;
    for (let i = 0; i < 400; i++) { const d = new Date(); d.setDate(d.getDate() - i); const met = (byDay[keyOf(d)] || 0) >= goal; if (met) streak++; else if (i === 0) continue; else break; }
    return { avg, week, streak, metWeek };
  }, [sessions, byDay, goal]);
  const heat = useMemo(() => {
    const weeks = 26, end = new Date(), start = new Date(); start.setDate(start.getDate() - (weeks - 1) * 7 - dowMon(end));
    const cols = [];
    for (let w = 0; w < weeks; w++) { const col = [];
      for (let dd = 0; dd < 7; dd++) { const d = new Date(start); d.setDate(start.getDate() + w * 7 + dd); const k = keyOf(d); const min = byDay[k] || 0;
        const level = min === 0 ? 0 : min < 30 ? 1 : min < 60 ? 2 : min < 120 ? 3 : 4; col.push({ k, min, level, future: d > end }); }
      cols.push(col); }
    return cols;
  }, [byDay]);
  const empty = sessions.length === 0;

  return (
    <div className="pt-scroll" style={{ height: "100%", overflow: "auto" }}>
      <div style={{ maxWidth: 1000, margin: "0 auto", padding: "40px 28px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24, flexWrap: "wrap", gap: 12 }}>
          <div style={{ fontSize: 28, fontWeight: 600, letterSpacing: "-0.01em" }}>Métricas</div>
          {empty ? <button className="btn-ghost" onClick={onSeed}>Carregar dados de exemplo</button> : <button className="btn-util" onClick={onClear}>Limpar sessões</button>}
        </div>
        {empty ? (
          <div className="card" style={{ padding: 48, textAlign: "center", color: "var(--ink-48)" }}>
            <BarChart3 size={30} strokeWidth={1.5} style={{ marginBottom: 10 }} />
            <div style={{ fontSize: 17, color: "var(--ink-80)" }}>Ainda não há sessões de estudo</div>
            <div className="chip" style={{ marginTop: 6 }}>Rode um Pomodoro no Board — ou carregue dados de exemplo para ver o painel.</div>
          </div>
        ) : (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 16, marginBottom: 24 }}>
              <Kpi icon={Clock} label="Sessão média" value={fmtMin(kpis.avg)} />
              <Kpi icon={BarChart3} label="Total na semana" value={fmtMin(kpis.week)} />
              <Kpi icon={Flame} label="Dias seguidos na meta" value={`${kpis.streak}`} suffix="dias" />
              <Kpi icon={Target} label="Meta batida (7 dias)" value={`${kpis.metWeek}`} suffix="/ 7" />
            </div>
            <div className="card" style={{ padding: 24, marginBottom: 24 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                <div style={{ fontSize: 17, fontWeight: 600 }}>Tempo de estudo por dia</div>
                <div className="seg">{[7, 30].map((r) => <button key={r} className={range === r ? "on" : ""} onClick={() => setRange(r)}>{r} dias</button>)}</div>
              </div>
              <ResponsiveContainer width="100%" height={230}>
                <BarChart data={series} margin={{ top: 4, right: 0, left: -18, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="var(--divider)" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: "var(--ink-48)" }} axisLine={false} tickLine={false} interval={range > 7 ? 3 : 0} />
                  <YAxis tick={{ fontSize: 11, fill: "var(--ink-48)" }} axisLine={false} tickLine={false} />
                  <Tooltip cursor={{ fill: "var(--parchment)" }} contentStyle={{ borderRadius: 12, border: "1px solid var(--hairline)", fontSize: 13 }} formatter={(v) => [fmtMin(v), "estudo"]} />
                  <ReferenceLine y={goal} stroke="var(--primary)" strokeDasharray="4 4" strokeOpacity={0.5} label={{ value: "meta", fontSize: 10, fill: "var(--ink-48)", position: "right" }} />
                  <Bar dataKey="min" fill="var(--primary)" radius={[6, 6, 0, 0]} maxBarSize={38} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(300px,1fr))", gap: 16 }}>
              <div className="card" style={{ padding: 24 }}>
                <div style={{ fontSize: 17, fontWeight: 600, marginBottom: 12 }}>Distribuição por assunto</div>
                <ResponsiveContainer width="100%" height={240}>
                  <PieChart>
                    <Pie data={bySubject} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={52} outerRadius={82} paddingAngle={2} stroke="none">
                      {bySubject.map((_, i) => <Cell key={i} fill={PIE_RAMP[i % PIE_RAMP.length]} />)}
                    </Pie>
                    <Tooltip formatter={(v, n) => [fmtMin(v), n]} contentStyle={{ borderRadius: 12, border: "1px solid var(--hairline)", fontSize: 13 }} />
                    <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="card" style={{ padding: 24 }}>
                <div style={{ fontSize: 17, fontWeight: 600, marginBottom: 16 }}>Consistência (26 semanas)</div>
                <div style={{ display: "flex", gap: 3, overflowX: "auto" }} className="pt-scroll">
                  {heat.map((col, ci) => (
                    <div key={ci} style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                      {col.map((cell, di) => <div key={di} title={cell.future ? "" : `${prettyDate(cell.k)} · ${fmtMin(cell.min)}`} style={{ width: 12, height: 12, borderRadius: 3, background: cell.future ? "transparent" : HEAT_RAMP[cell.level] }} />)}
                    </div>
                  ))}
                </div>
                <div className="chip" style={{ marginTop: 14, display: "flex", alignItems: "center", gap: 6, justifyContent: "flex-end" }}>
                  menos {HEAT_RAMP.map((c, i) => <span key={i} style={{ width: 12, height: 12, borderRadius: 3, background: c }} />)} mais
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
function Kpi({ icon: I, label, value, suffix }) {
  return (
    <div className="card" style={{ padding: 20 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, color: "var(--ink-48)", marginBottom: 10 }}><I size={15} /> <span className="chip">{label}</span></div>
      <div style={{ fontSize: 28, fontWeight: 600, letterSpacing: "-0.02em" }}>{value} {suffix && <span style={{ fontSize: 14, color: "var(--ink-48)", fontWeight: 400 }}>{suffix}</span>}</div>
    </div>
  );
}

/* ============================================================================
   PAINEL DE AJUSTES (meta, dados, backup)
============================================================================ */
function SettingsPanel({ settings, onGoal, onExport, onImport, onRestore, hasBackup, onClose }) {
  const fileRef = useRef(null);
  return (
    <>
      <div style={{ position: "fixed", inset: 0, zIndex: 110 }} onClick={onClose} />
      <div className="pop pt-fadein" style={{ top: 52, right: 16 }}>
        <div className="pop-card" style={{ width: 260, padding: 16 }}>
          <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 14 }}>Ajustes</div>

          <label className="chip" style={{ display: "block", marginBottom: 6 }}>Meta diária (minutos)</label>
          <input className="field" type="number" value={settings.dailyGoalMin} min={1}
            onChange={(e) => onGoal(Math.max(1, Number(e.target.value) || 1))} style={{ width: "100%", marginBottom: 16 }} />

          <div className="chip" style={{ marginBottom: 6 }}>Dados</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <button className="btn-util" onClick={onExport}><Download size={14} /> Exportar backup (.json)</button>
            <button className="btn-util" onClick={() => fileRef.current?.click()}><Upload size={14} /> Importar backup</button>
            <button className="btn-util" onClick={onRestore} disabled={!hasBackup} style={{ opacity: hasBackup ? 1 : 0.5 }}><RotateCw size={14} /> Restaurar sessão anterior</button>
            <input ref={fileRef} type="file" accept="application/json" style={{ display: "none" }} onChange={(e) => onImport(e.target.files?.[0])} />
          </div>
          <div className="chip" style={{ marginTop: 12, lineHeight: 1.4 }}>Um backup automático da sessão anterior é guardado a cada abertura do app.</div>
        </div>
      </div>
    </>
  );
}

/* ============================================================================
   APP
============================================================================ */
export default function ProdTrack() {
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState("board");
  const [boards, setBoards] = useState({});
  const [sessions, setSessions] = useState([]);
  const [habits, setHabits] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [viewDate, setViewDate] = useState(todayKey());
  const [showSettings, setShowSettings] = useState(false);
  const [toast, setToast] = useState(null);
  const [hasBackup, setHasBackup] = useState(false);
  const saveTimer = useRef(null);
  const toastTimer = useRef(null);
  const boardsRef = useRef(boards);
  const viewDateRef = useRef(viewDate);
  const lastTodayRef = useRef(todayKey());
  useEffect(() => { boardsRef.current = boards; }, [boards]);
  useEffect(() => { viewDateRef.current = viewDate; }, [viewDate]);

  /* ---- carga + migração + virada de dia ---- */
  useEffect(() => {
    (async () => {
      const boardsRaw = (await store.get(K.boards)) || {};
      const s = (await store.get(K.sessions)) || [];
      let hb = (await store.get(K.habits)) || [];
      let subs = (await store.get(K.subjects)) || [];
      const set = { ...DEFAULT_SETTINGS, ...((await store.get(K.settings)) || {}) };
      const prevBackup = await store.get(K.backup);

      // migração de widgets (versionada) + extração de hábitos legados + freeze de timers
      Object.values(boardsRaw).forEach((b) => {
        b.widgets = (b.widgets || []).map((w) => {
          const meta = WIDGETS[w.type]; if (!meta) return w;
          if (w.type === "HABIT" && w.data && w.data.days && !w.data.habitId) {
            const id = uid(); hb.push({ id, title: w.data.title || "Hábito", entries: {} });
            return { ...w, data: { habitId: id, v: 2 } };
          }
          let data = meta.migrate ? meta.migrate(w.data || meta.make()) : w.data;
          if (meta.freeze) data = meta.freeze(data);
          return { ...w, data };
        });
      });
      set.schemaVersion = SCHEMA_VERSION;

      // virada de dia
      const tk = todayKey();
      if (!boardsRaw[tk]) {
        const prevKeys = Object.keys(boardsRaw).filter((k) => k < tk).sort();
        const prevK = prevKeys[prevKeys.length - 1];
        let carried = [];
        if (prevK) {
          carried = (boardsRaw[prevK].widgets || []).filter((w) => w.isFixed).map((w) => {
            const meta = WIDGETS[w.type];
            return { ...w, id: uid(), data: meta && meta.reset ? meta.reset(w.data) : w.data };
          });
        }
        if (Object.keys(boardsRaw).length === 0) {
          const hid = uid(); hb.push({ id: hid, title: "Ler 20 min", entries: {} });
          carried = [
            { id: uid(), type: "POMODORO", x: 32, y: 32, w: 250, h: 330, z: 1, isFixed: true, data: WIDGETS.POMODORO.make() },
            { id: uid(), type: "CHECKLIST", x: 304, y: 32, w: 280, h: 300, z: 2, isFixed: true, data: { title: "Tarefas do dia", items: [{ id: uid(), text: "Definir metas do dia", done: false }], v: 2 } },
            { id: uid(), type: "HABIT", x: 32, y: 384, w: 310, h: 210, z: 3, isFixed: true, data: { habitId: hid, v: 2 } },
            { id: uid(), type: "NOTE", x: 608, y: 32, w: 280, h: 240, z: 4, isFixed: false, data: { text: "Arraste pela barra do topo. Fixe (pin) p/ migrar à meia-noite. Setas do teclado movem o widget focado.", v: 2 } },
          ];
        }
        boardsRaw[tk] = { widgets: carried };
      }

      s.forEach((x) => { subs = addSubject(subs, x.subject); });

      // backup automático: guarda o estado ANTERIOR desta sessão p/ permitir desfazer o dia todo
      setHasBackup(!!prevBackup);
      await store.set(K.backup, { at: Date.now(), data: { boards: boardsRaw, sessions: s, habits: hb, subjects: subs, settings: set } });

      await store.set(K.boards, boardsRaw); await store.set(K.habits, hb);
      await store.set(K.subjects, subs); await store.set(K.settings, set);

      setBoards(boardsRaw); setSessions(s); setHabits(hb); setSubjects(subs); setSettings(set);
      setViewDate(tk); setReady(true);
    })();
  }, []);

  /* ---- grava pendências ao fechar/ocultar a aba (não depende do debounce) ---- */
  useEffect(() => {
    const flush = () => { clearTimeout(saveTimer.current); store.set(K.boards, boardsRef.current); };
    const onHide = () => { if (document.visibilityState === "hidden") flush(); };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onHide);
    return () => { window.removeEventListener("pagehide", flush); document.removeEventListener("visibilitychange", onHide); };
  }, []);

  /* ---- gatilho de meia-noite: vira o board mesmo com o app aberto ---- */
  useEffect(() => {
    const id = setInterval(() => {
      const tk = todayKey();
      if (tk === lastTodayRef.current) return;
      const prevToday = lastTodayRef.current;
      lastTodayRef.current = tk;
      setBoards((prev) => { const next = computeRollover(prev, tk); if (!next) return prev; store.set(K.boards, next); return next; });
      if (viewDateRef.current === prevToday) setViewDate(tk); // acompanha o usuário p/ o novo dia
    }, 30000);
    return () => clearInterval(id);
  }, []);

  /* ---- persistência ---- */
  const persistBoards = useCallback((next) => { clearTimeout(saveTimer.current); saveTimer.current = setTimeout(() => store.set(K.boards, next), 350); }, []);
  const updateBoard = useCallback((dateK, updater, persist = true) => {
    setBoards((prev) => {
      const cur = prev[dateK]?.widgets || [];
      const widgets = typeof updater === "function" ? updater(cur) : updater;
      if (widgets === cur) return prev;
      const next = { ...prev, [dateK]: { ...(prev[dateK] || {}), widgets } };
      if (persist) persistBoards(next);
      return next;
    });
  }, [persistBoards]);

  const fireToast = (msg, actionLabel, onAction) => {
    clearTimeout(toastTimer.current); setToast({ msg, actionLabel, onAction });
    toastTimer.current = setTimeout(() => setToast(null), 6000);
  };

  /* ---- serviços expostos aos widgets ---- */
  const services = useMemo(() => ({
    boardDateKey: viewDate, habits, subjects,
    onLogSession: (s) => {
      const rec = { id: uid(), subject: (s.subject || "Estudo").trim(), duration: s.duration, date: todayKey(), at: Date.now() };
      setSessions((prev) => { const next = [...prev, rec]; store.set(K.sessions, next); return next; });
      setSubjects((prev) => { const next = addSubject(prev, rec.subject); if (next !== prev) store.set(K.subjects, next); return next; });
    },
    addSubject: (name) => setSubjects((prev) => { const next = addSubject(prev, name); if (next !== prev) store.set(K.subjects, next); return next; }),
    createHabit: (title) => {
      const id = uid();
      setHabits((prev) => { const next = [...prev, { id, title, entries: {} }]; store.set(K.habits, next); return next; });
      return id;
    },
    renameHabit: (id, title) => setHabits((prev) => { const next = prev.map((h) => h.id === id ? { ...h, title } : h); store.set(K.habits, next); return next; }),
    toggleHabit: (id, dateK) => setHabits((prev) => {
      const next = prev.map((h) => { if (h.id !== id) return h; const entries = { ...h.entries }; if (entries[dateK]) delete entries[dateK]; else entries[dateK] = true; return { ...h, entries }; });
      store.set(K.habits, next); return next;
    }),
    onDeleted: (dateK, widget) => fireToast("Widget removido", "Desfazer", () => {
      setBoards((prev) => { const cur = prev[dateK]?.widgets || []; const next = { ...prev, [dateK]: { ...(prev[dateK] || {}), widgets: [...cur, widget] } }; store.set(K.boards, next); return next; });
      setToast(null);
    }),
  }), [viewDate, habits, subjects]);

  /* ---- derivados ---- */
  const byDay = useMemo(() => { const acc = {}; sessions.forEach((s) => { acc[s.date] = (acc[s.date] || 0) + s.duration / 60; }); return acc; }, [sessions]);
  const goal = settings.dailyGoalMin;
  const todayMin = byDay[todayKey()] || 0;

  /* ---- ações ---- */
  const openDay = (k) => { setViewDate(k); setTab("board"); };
  const setGoal = (v) => setSettings((prev) => { const next = { ...prev, dailyGoalMin: v }; store.set(K.settings, next); return next; });
  const toggleSnap = () => setSettings((prev) => { const next = { ...prev, snap: !prev.snap }; store.set(K.settings, next); return next; });

  const seedDemo = () => {
    const subs = ["Estrutura de Dados", "Deep Learning", "Sistemas Distribuídos", "Prog. Dinâmica"];
    const demo = [];
    for (let i = 0; i < 45; i++) { const d = new Date(); d.setDate(d.getDate() - i); if (Math.random() < 0.3) continue;
      const n = 1 + Math.floor(Math.random() * 3);
      for (let j = 0; j < n; j++) demo.push({ id: uid(), subject: subs[Math.floor(Math.random() * subs.length)], duration: (20 + Math.floor(Math.random() * 5) * 5) * 60, date: keyOf(d), at: d.getTime() });
    }
    setSessions((prev) => { const next = [...prev, ...demo]; store.set(K.sessions, next); return next; });
    setSubjects((prev) => { let n = prev; subs.forEach((s) => (n = addSubject(n, s))); store.set(K.subjects, n); return n; });
  };
  const clearSessions = () => { if (!confirm("Remover todas as sessões registradas?")) return; setSessions([]); store.set(K.sessions, []); };

  const exportData = () => download(`prodtrack-${todayKey()}.json`, JSON.stringify({ version: SCHEMA_VERSION, exportedAt: new Date().toISOString(), boards, sessions, habits, subjects, settings }, null, 2));
  const importData = (file) => {
    if (!file) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const d = JSON.parse(r.result);
        if (!d.boards || !Array.isArray(d.sessions)) throw new Error("formato");
        if (!confirm("Importar substituirá todos os dados atuais. Continuar?")) return;
        setBoards(d.boards || {}); setSessions(d.sessions || []); setHabits(d.habits || []);
        setSubjects(d.subjects || []); setSettings({ ...DEFAULT_SETTINGS, ...(d.settings || {}) });
        store.set(K.boards, d.boards || {}); store.set(K.sessions, d.sessions || []); store.set(K.habits, d.habits || []);
        store.set(K.subjects, d.subjects || []); store.set(K.settings, { ...DEFAULT_SETTINGS, ...(d.settings || {}) });
        setViewDate(todayKey()); setShowSettings(false); fireToast("Backup importado");
      } catch { alert("Arquivo inválido — não parece um backup do ProdTrack."); }
    };
    r.readAsText(file);
  };
  const restoreBackup = async () => {
    const bk = await store.get(K.backup);
    if (!bk || !bk.data) { alert("Nenhum backup disponível ainda."); return; }
    if (!confirm("Restaurar o estado da sessão anterior? As mudanças desta sessão serão descartadas.")) return;
    const d = bk.data;
    setBoards(d.boards || {}); setSessions(d.sessions || []); setHabits(d.habits || []);
    setSubjects(d.subjects || []); setSettings({ ...DEFAULT_SETTINGS, ...(d.settings || {}) });
    store.set(K.boards, d.boards || {}); store.set(K.sessions, d.sessions || []); store.set(K.habits, d.habits || []);
    store.set(K.subjects, d.subjects || []); store.set(K.settings, { ...DEFAULT_SETTINGS, ...(d.settings || {}) });
    setViewDate(todayKey()); setShowSettings(false); fireToast("Sessão anterior restaurada");
  };

  if (!ready) {
    return <div className="pt-root" style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100vh" }}><style>{CSS}</style><span className="chip">Carregando…</span></div>;
  }

  const tk = todayKey();
  const editable = viewDate === tk;

  return (
    <div className="pt-root" style={{ display: "flex", flexDirection: "column", height: "100vh" }}>
      <style>{CSS}</style>

      <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 16px 0 24px", height: 56, borderBottom: "1px solid var(--divider)", background: "var(--canvas)", flex: "none", position: "relative" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ width: 22, height: 22, borderRadius: 7, background: "var(--primary)", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><Activity size={13} color="#fff" strokeWidth={2.5} /></span>
          <span style={{ fontSize: 17, fontWeight: 600, letterSpacing: "-0.02em" }}>ProdTrack</span>
        </div>
        <div className="seg">
          <button className={tab === "calendar" ? "on" : ""} onClick={() => setTab("calendar")}><CalendarIcon size={15} /> Calendário</button>
          <button className={tab === "board" ? "on" : ""} onClick={() => { setViewDate(tk); setTab("board"); }}><LayoutGrid size={15} /> Board</button>
          <button className={tab === "metrics" ? "on" : ""} onClick={() => setTab("metrics")}><BarChart3 size={15} /> Métricas</button>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span className="chip" style={{ marginRight: 4 }}>{parseKey(tk).toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short" })}</span>
          <button className="icon-btn" onClick={() => setShowSettings((s) => !s)} title="Ajustes"><Settings size={18} /></button>
        </div>
        {showSettings && <SettingsPanel settings={settings} hasBackup={hasBackup} onGoal={setGoal} onExport={exportData} onImport={importData} onRestore={restoreBackup} onClose={() => setShowSettings(false)} />}
      </header>

      <main style={{ flex: 1, overflow: "hidden" }} className="pt-fadein" key={tab + viewDate}>
        {tab === "calendar" && <CalendarView boards={boards} byDay={byDay} goal={goal} onOpen={openDay} />}
        {tab === "board" && <Board dateK={viewDate} board={boards[viewDate]} editable={editable} snapOn={settings.snap} onToggleSnap={toggleSnap} todayMin={todayMin} goal={goal} services={services} onUpdate={updateBoard} />}
        {tab === "metrics" && <Metrics sessions={sessions} byDay={byDay} goal={goal} onSeed={seedDemo} onClear={clearSessions} />}
      </main>

      {toast && (
        <div className="pt-toast pt-fadein">
          <span>{toast.msg}</span>
          {toast.actionLabel && <button onClick={toast.onAction}>{toast.actionLabel}</button>}
        </div>
      )}
    </div>
  );
}
