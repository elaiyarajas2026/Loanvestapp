import { useState, useEffect, useCallback, useMemo } from "react";
import { AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { Search, Menu, X, ChevronDown, ChevronRight, Home, Users, Calculator, PlusCircle, Edit3, Trash2, LogOut, Eye, EyeOff, TrendingUp, DollarSign, FileText, Settings, Bell, ChevronLeft, ArrowLeft, Save, Play, Zap, Shield, Target, Info, CheckCircle, AlertTriangle } from "lucide-react";

/* ═══════════════════════════════════════════
   HELPERS
   ═══════════════════════════════════════════ */
const SK = { USERS: "lv-users", ENTRIES: "lv-entries" };
const fmt = (v) => { if (v === null || v === undefined || isNaN(v)) return "₹0"; if (v >= 10000000) return `₹${(v/10000000).toFixed(2)} Cr`; if (v >= 100000) return `₹${(v/100000).toFixed(2)} L`; return `₹${Math.round(v).toLocaleString("en-IN")}`; };
const fmtFull = (v) => `₹${Math.round(v).toLocaleString("en-IN")}`;
const calcEMI = (p, r, n) => { if (r === 0 || n === 0) return p / (n || 1); const mr = r/12/100; return (p * mr * Math.pow(1+mr, n)) / (Math.pow(1+mr, n) - 1); };
const genId = () => Date.now().toString(36) + Math.random().toString(36).substr(2,5);
const DEF_ADMIN = { id:"admin1", username:"admin", password:"admin123", name:"Admin User", email:"admin@loanvest.in", role:"admin", avatar:"A", createdAt: new Date().toISOString() };

const SCENARIOS = {
  conservative: { ret: 8, label: "Conservative", desc: "Debt funds / FD alternative" },
  moderate: { ret: 12, label: "Moderate", desc: "Large-cap / index equity funds" },
  aggressive: { ret: 15, label: "Aggressive", desc: "Mid/small-cap equity funds" },
};

/* ═══════════════════════════════════════════
   STORAGE
   ═══════════════════════════════════════════ */
function useStorage(key, fallback) {
  const [data, setData] = useState(() => {
    try { const s = localStorage.getItem(key); return s ? JSON.parse(s) : fallback; } catch { return fallback; }
  });
  const [ok] = useState(true);
  const save = useCallback((v) => { setData(v); try { localStorage.setItem(key, JSON.stringify(v)); } catch {} }, [key]);
  return [data, save, ok];
}

/* ═══════════════════════════════════════════
   CALCULATION ENGINE
   ═══════════════════════════════════════════ */
function runCalc(p) {
  const { loanAmt, intRate, tenure, prepayAmt, prepayStart, reduceType, mfReturn, taxRate, inflation, taxBenefit } = p;
  const tm = tenure * 12, mr = intRate/12/100;
  const emi = calcEMI(loanAmt, intRate, tm);
  let bal = loanAmt, balP = loanAmt, tI = 0, tIP = 0, emiP = emi, closedM = null;
  const sched = [];

  for (let m = 1; m <= tm; m++) {
    if (bal > 0) { const ip = bal*mr; bal = Math.max(0, bal-(emi-ip)); tI += ip; }
    if (balP > 0) {
      const ip2 = balP*mr; balP = Math.max(0, balP-(emiP-ip2)); tIP += ip2;
      if (m >= prepayStart*12 && balP > 0) {
        balP = Math.max(0, balP - Math.min(prepayAmt, balP));
        if (reduceType === "emi" && balP > 0) { const rem = tm-m; if (rem > 0) emiP = calcEMI(balP, intRate, rem); }
      }
      if (balP <= 0 && !closedM) closedM = m;
    }
    if (m%12===0) sched.push({ year: m/12, balN: Math.round(bal), balP: Math.round(balP) });
  }

  const imr = mfReturn/12/100;
  let inv = 0, val = 0;
  const iData = [];
  for (let m = 1; m <= tm; m++) {
    inv += prepayAmt; val = (val+prepayAmt)*(1+imr);
    if (m%12===0) {
      const g = val-inv, tax = g > 125000 ? (g-125000)*taxRate/100 : 0;
      const pt = val-tax, rv = pt/Math.pow(1+inflation/100, m/12);
      iData.push({ year: m/12, invested: Math.round(inv), value: Math.round(val), postTax: Math.round(pt), real: Math.round(rv) });
    }
  }

  const iSaved = tI - tIP;
  const fInv = iData.length ? iData[iData.length-1].postTax : 0;
  const net = fInv - iSaved;
  const mSaved = tm - (closedM || tm);

  const annualInt = tI / tenure;
  const s24b = taxBenefit ? Math.min(annualInt, 200000) * 0.3 * tenure : 0;
  const s80c = taxBenefit ? Math.min(150000, (emi*12)*0.3) * 0.3 * tenure : 0;
  const totalTaxBen = s24b + s80c;

  let beYear = null;
  for (const d of iData) {
    const cumSaved = iSaved * (d.year / tenure);
    if (d.postTax > cumSaved && !beYear) beYear = d.year;
  }

  const scenarios = Object.entries(SCENARIOS).map(([k, { ret, label, desc }]) => {
    let sv = 0, si = 0;
    for (let m = 1; m <= tm; m++) { si += prepayAmt; sv = (sv+prepayAmt)*(1+(ret/12/100)); }
    const sg = sv-si, st = sg > 125000 ? (sg-125000)*taxRate/100 : 0;
    const sPt = sv - st;
    return { key: k, label, desc, ret, finalVal: Math.round(sPt), net: Math.round(sPt - iSaved) };
  });

  return { emi, totalInt: tI, totalIntP: tIP, iSaved, fInv, net, mSaved, sched, iData, scenarios, beYear, totalTaxBen, rec: net > 0 ? "invest" : "prepay" };
}

/* ═══════════════════════════════════════════
   GLOBAL STYLES
   ═══════════════════════════════════════════ */
const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap');
:root {
  --bg:#080b12;--bg2:#0d1117;--card:#131920;--card2:#1a222c;
  --bdr:#1e2a38;--bdr2:#283545;
  --tx:#e2e8f0;--tx2:#94a3b8;--tx3:#64748b;
  --ac:#06d6a0;--ac2:#0ea5e9;--acd:#06d6a018;
  --red:#f43f5e;--amb:#f59e0b;--grn:#06d6a0;
  --sw:260px;--swc:68px;--hh:64px;
  --f:'Outfit',sans-serif;--m:'JetBrains Mono',monospace;
}
*{box-sizing:border-box;margin:0;padding:0}
input:focus,select:focus{outline:none;border-color:var(--ac)!important;box-shadow:0 0 0 3px var(--acd)}
input[type=number]::-webkit-inner-spin-button{opacity:.3}
::-webkit-scrollbar{width:5px}::-webkit-scrollbar-track{background:transparent}::-webkit-scrollbar-thumb{background:var(--bdr);border-radius:3px}
@keyframes fi{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
@keyframes si{from{opacity:0;transform:translateX(-16px)}to{opacity:1;transform:translateX(0)}}
@keyframes pu{0%,100%{opacity:1}50%{opacity:.5}}
.fi{animation:fi .35s ease-out both}.si{animation:si .3s ease-out both}
.btn{display:inline-flex;align-items:center;gap:8px;padding:10px 20px;border-radius:8px;border:none;cursor:pointer;font-family:var(--f);font-size:13px;font-weight:600;transition:all .15s;white-space:nowrap}
.btn:active{transform:scale(.97)}
.btn-p{background:var(--ac);color:#080b12}.btn-p:hover{background:#05c493;box-shadow:0 4px 20px #06d6a030}
.btn-s{background:var(--card);color:var(--tx);border:1px solid var(--bdr)}.btn-s:hover{background:var(--card2);border-color:var(--bdr2)}
.btn-d{background:#f43f5e20;color:var(--red);border:1px solid #f43f5e30}.btn-d:hover{background:#f43f5e30}
.btn-sm{padding:6px 12px;font-size:12px;border-radius:6px}
.ig{margin-bottom:16px}.ig label{display:block;font-size:11px;font-weight:600;color:var(--tx3);margin-bottom:5px;text-transform:uppercase;letter-spacing:.6px;font-family:var(--f)}
.inf{width:100%;padding:10px 14px;border-radius:8px;border:1px solid var(--bdr);background:var(--bg2);color:var(--tx);font-family:var(--m);font-size:14px;transition:all .15s}
.grid-t{width:100%;border-collapse:separate;border-spacing:0}
.grid-t th{text-align:left;padding:12px 16px;font-size:11px;font-weight:600;color:var(--tx3);text-transform:uppercase;letter-spacing:.7px;border-bottom:1px solid var(--bdr);background:var(--bg2);position:sticky;top:0;z-index:1}
.grid-t td{padding:13px 16px;font-size:13px;color:var(--tx2);border-bottom:1px solid var(--bdr)}
.grid-t tr:hover td{background:var(--card2)}
.bdg{display:inline-block;padding:3px 10px;border-radius:20px;font-size:11px;font-weight:600}
.bdg-g{background:#06d6a018;color:var(--grn)}.bdg-b{background:#0ea5e918;color:var(--ac2)}.bdg-a{background:#f59e0b18;color:var(--amb)}.bdg-r{background:#f43f5e18;color:var(--red)}
.mo{position:fixed;inset:0;background:#000a;z-index:1000;display:flex;align-items:center;justify-content:center;padding:20px;backdrop-filter:blur(8px)}
.mb{background:var(--card);border:1px solid var(--bdr);border-radius:16px;width:100%;max-width:720px;max-height:90vh;overflow-y:auto;box-shadow:0 24px 80px #000a}
.mh{display:flex;align-items:center;justify-content:space-between;padding:20px 24px;border-bottom:1px solid var(--bdr)}
.mbd{padding:24px}.mf{padding:16px 24px;border-top:1px solid var(--bdr);display:flex;gap:10px;justify-content:flex-end}
.sc{background:var(--card);border:1px solid var(--bdr);border-radius:14px;padding:20px;transition:all .2s;position:relative;overflow:hidden}
.sc:hover{border-color:var(--bdr2);transform:translateY(-2px);box-shadow:0 8px 30px #00000040}
.recharts-text{font-family:'Outfit',sans-serif!important;font-size:11px!important;fill:#64748b!important}
`;

/* ═══════════════════════════════════════════
   TINY COMPONENTS
   ═══════════════════════════════════════════ */
const Tip = ({active,payload,label}) => {
  if(!active||!payload?.length) return null;
  return <div style={{background:"var(--card)",border:"1px solid var(--bdr)",borderRadius:8,padding:"10px 14px",fontSize:12,fontFamily:"var(--f)"}}>
    <div style={{fontWeight:600,marginBottom:4,color:"var(--tx)"}}>Year {label}</div>
    {payload.map((p,i)=><div key={i} style={{color:p.color,marginBottom:2}}>{p.name}: {fmt(p.value)}</div>)}
  </div>;
};

const Field = ({label, value, onChange, suffix, step, type, placeholder, style:sx}) => (
  <div className="ig" style={sx}>
    <label>{label}</label>
    <div style={{display:"flex",alignItems:"center"}}>
      <input className="inf" type={type||"number"} value={value} onChange={e=>onChange(type==="text"?e.target.value:Number(e.target.value))} step={step||1} placeholder={placeholder} style={{borderTopRightRadius:suffix?0:8,borderBottomRightRadius:suffix?0:8,fontFamily:type==="text"?"var(--f)":"var(--m)"}} />
      {suffix && <span style={{padding:"10px 12px",background:"var(--bg)",border:"1px solid var(--bdr)",borderLeft:"none",borderRadius:"0 8px 8px 0",fontSize:12,color:"var(--tx3)",fontFamily:"var(--m)",whiteSpace:"nowrap"}}>{suffix}</span>}
    </div>
  </div>
);

const Toggle = ({label, options, value, onChange}) => (
  <div className="ig">
    <label>{label}</label>
    <div style={{display:"flex",gap:3,background:"var(--bg2)",borderRadius:8,padding:3,border:"1px solid var(--bdr)"}}>
      {options.map(o=><button key={String(o.v)} onClick={()=>onChange(o.v)} style={{flex:1,padding:"9px 8px",borderRadius:6,border:"none",cursor:"pointer",fontSize:12,fontFamily:"var(--f)",fontWeight:value===o.v?600:400,transition:"all .2s",background:value===o.v?"var(--ac)":"transparent",color:value===o.v?"#080b12":"var(--tx3)"}}>{o.l}</button>)}
    </div>
  </div>
);

const Stat = ({label, value, sub, accent, icon:Icon, color}) => (
  <div className="sc" style={{background:accent?"var(--ac)":"var(--card)"}}>
    {Icon && <div style={{width:36,height:36,borderRadius:9,background:accent?"rgba(255,255,255,.15)":(color||"var(--ac)")+"14",display:"flex",alignItems:"center",justifyContent:"center",marginBottom:10}}>
      <Icon size={17} color={accent?"#fff":(color||"var(--ac)")} />
    </div>}
    <div style={{fontSize:11,color:accent?"rgba(255,255,255,.65)":"var(--tx3)",fontWeight:500,marginBottom:3,textTransform:"uppercase",letterSpacing:.4}}>{label}</div>
    <div style={{fontSize:22,fontWeight:800,color:accent?"#fff":"var(--tx)",fontFamily:"var(--m)",letterSpacing:-1}}>{value}</div>
    {sub && <div style={{fontSize:11,color:accent?"rgba(255,255,255,.5)":"var(--tx3)",marginTop:2}}>{sub}</div>}
  </div>
);

/* ═══════════════════════════════════════════
   USER MODAL
   ═══════════════════════════════════════════ */
function UserModal({user, onSave, onClose}) {
  const [f,sF] = useState(user||{username:"",password:"",name:"",email:"",role:"user"});
  const s=(k,v)=>sF(p=>({...p,[k]:v}));
  return <div className="mo" onClick={onClose}><div className="mb fi" onClick={e=>e.stopPropagation()}>
    <div className="mh"><h3 style={{fontSize:16,fontWeight:700,color:"var(--tx)",fontFamily:"var(--f)"}}>{user?"Edit User":"Add New User"}</h3><button onClick={onClose} style={{background:"none",border:"none",color:"var(--tx3)",cursor:"pointer"}}><X size={20}/></button></div>
    <div className="mbd"><div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0 16px"}}>
      <Field label="Full Name" value={f.name} onChange={v=>s("name",v)} type="text" />
      <Field label="Email" value={f.email} onChange={v=>s("email",v)} type="text" />
      <Field label="Username" value={f.username} onChange={v=>s("username",v)} type="text" />
      <Field label="Password" value={f.password} onChange={v=>s("password",v)} type="text" />
      <div className="ig"><label>Role</label><select className="inf" value={f.role} onChange={e=>s("role",e.target.value)} style={{fontFamily:"var(--f)"}}><option value="admin">Admin</option><option value="user">User</option><option value="viewer">Viewer</option></select></div>
    </div></div>
    <div className="mf"><button className="btn btn-s" onClick={onClose}>Cancel</button><button className="btn btn-p" onClick={()=>{if(f.name&&f.username&&f.password)onSave(f)}}>{user?"Update":"Create"}</button></div>
  </div></div>;
}

/* ═══════════════════════════════════════════
   FULL CALCULATOR PAGE (4 Tabs inline)
   ═══════════════════════════════════════════ */
function CalcPage({ entry, onSave, onBack }) {
  const [tab, setTab] = useState("inputs");
  const [f, sF] = useState(entry ? { ...entry } : {
    title:"", loanAmt:5000000, intRate:8.5, tenure:20, prepayAmt:10000,
    prepayStart:1, reduceType:"tenure", mfReturn:12, taxRate:12.5, inflation:6, taxBenefit:true,
  });
  const s = (k,v) => { sF(p=>({...p,[k]:v})); setDirty(true); };
  const [results, setResults] = useState(entry?._results || null);
  const [dirty, setDirty] = useState(!entry);

  const doCalc = () => {
    if (f.loanAmt <= 0 || f.intRate < 0 || f.tenure <= 0) return;
    const r = runCalc(f);
    setResults(r);
    setDirty(false);
    setTab("results");
  };

  const doSave = () => {
    const r = results || runCalc(f);
    onSave({ ...f, _results: r });
  };

  const emi = f.loanAmt > 0 && f.intRate >= 0 && f.tenure > 0 ? calcEMI(f.loanAmt, f.intRate, f.tenure*12) : 0;

  const tabs = [
    { id:"inputs", label:"Inputs", icon: Edit3 },
    { id:"results", label:"Results", icon: CheckCircle },
    { id:"charts", label:"Charts", icon: TrendingUp },
    { id:"scenarios", label:"Scenarios", icon: Zap },
  ];

  const chartData = results ? results.sched.map((sc,i)=>({
    year: sc.year,
    "Without Prepay": sc.balN,
    "With Prepay": sc.balP,
    Investment: results.iData[i]?.postTax || 0,
  })) : [];

  return (
    <div className="fi">
      {/* Top bar */}
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:24,flexWrap:"wrap",gap:12}}>
        <div style={{display:"flex",alignItems:"center",gap:12}}>
          <button className="btn btn-s btn-sm" onClick={onBack}><ArrowLeft size={14}/> Back</button>
          <h2 style={{fontSize:20,fontWeight:800,color:"var(--tx)",fontFamily:"var(--f)"}}>{entry ? entry.title || "Edit Calculation" : "New Calculation"}</h2>
        </div>
        <div style={{display:"flex",gap:8}}>
          <button className="btn btn-s" onClick={doCalc}><Play size={14}/> Calculate</button>
          <button className="btn btn-p" onClick={doSave} disabled={!results && !entry}><Save size={14}/> Save</button>
        </div>
      </div>

      {/* Inner Tabs */}
      <div style={{display:"flex",gap:0,borderBottom:"1px solid var(--bdr)",marginBottom:24,overflowX:"auto"}}>
        {tabs.map(t => {
          const Icon = t.icon;
          const active = tab === t.id;
          const disabled = t.id !== "inputs" && !results;
          return <button key={t.id} onClick={()=>!disabled&&setTab(t.id)} style={{
            display:"flex",alignItems:"center",gap:7,padding:"12px 20px",border:"none",background:"none",cursor:disabled?"default":"pointer",
            fontSize:13,fontWeight:600,fontFamily:"var(--f)",
            color:disabled?"var(--bdr)":active?"var(--ac)":"var(--tx3)",
            borderBottom:active?"2px solid var(--ac)":"2px solid transparent",transition:"all .15s",opacity:disabled?.4:1,
          }}><Icon size={14}/>{t.label}</button>;
        })}
      </div>

      {/* ━━━ INPUTS ━━━ */}
      {tab === "inputs" && (
        <div className="fi">
          <div style={{marginBottom:24}}>
            <Field label="Calculation Title" value={f.title} onChange={v=>s("title",v)} type="text" placeholder="e.g. SBI Home Loan 2024" />
          </div>

          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:"0 24px"}}>
            <div>
              <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:16}}>
                <div style={{width:28,height:28,borderRadius:7,background:"#f59e0b14",display:"flex",alignItems:"center",justifyContent:"center"}}><Home size={14} color="var(--amb)"/></div>
                <h3 style={{fontSize:13,fontWeight:700,color:"var(--amb)",textTransform:"uppercase",letterSpacing:.8}}>Loan Details</h3>
              </div>
              <Field label="Loan Amount" value={f.loanAmt} onChange={v=>s("loanAmt",v)} suffix="₹" step={100000} />
              <Field label="Interest Rate" value={f.intRate} onChange={v=>s("intRate",v)} suffix="% p.a." step={0.1} />
              <Field label="Tenure" value={f.tenure} onChange={v=>s("tenure",v)} suffix="years" />
              {emi > 0 && <div style={{background:"var(--bg2)",borderRadius:8,padding:"10px 14px",fontSize:13,color:"var(--tx3)",border:"1px solid var(--bdr)"}}>
                EMI: <span style={{color:"var(--tx)",fontFamily:"var(--m)",fontWeight:600}}>{fmtFull(emi)}</span><span style={{color:"var(--tx3)"}}> /month</span>
              </div>}
            </div>

            <div>
              <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:16}}>
                <div style={{width:28,height:28,borderRadius:7,background:"#f43f5e14",display:"flex",alignItems:"center",justifyContent:"center"}}><Target size={14} color="var(--red)"/></div>
                <h3 style={{fontSize:13,fontWeight:700,color:"var(--red)",textTransform:"uppercase",letterSpacing:.8}}>Prepayment</h3>
              </div>
              <Field label="Monthly Prepayment" value={f.prepayAmt} onChange={v=>s("prepayAmt",v)} suffix="₹/mo" step={1000} />
              <Field label="Start From Year" value={f.prepayStart} onChange={v=>s("prepayStart",v)} suffix="year" />
              <Toggle label="Prepayment Reduces" options={[{v:"tenure",l:"Tenure"},{v:"emi",l:"EMI"}]} value={f.reduceType} onChange={v=>s("reduceType",v)} />
            </div>

            <div>
              <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:16}}>
                <div style={{width:28,height:28,borderRadius:7,background:"#0ea5e914",display:"flex",alignItems:"center",justifyContent:"center"}}><TrendingUp size={14} color="var(--ac2)"/></div>
                <h3 style={{fontSize:13,fontWeight:700,color:"var(--ac2)",textTransform:"uppercase",letterSpacing:.8}}>Investment</h3>
              </div>
              <Field label="Expected MF Return" value={f.mfReturn} onChange={v=>s("mfReturn",v)} suffix="% p.a." step={0.5} />
              <Field label="LTCG Tax Rate" value={f.taxRate} onChange={v=>s("taxRate",v)} suffix="%" step={0.5} />
              <Field label="Inflation Rate" value={f.inflation} onChange={v=>s("inflation",v)} suffix="% p.a." step={0.5} />
              <Toggle label="Claim Tax Benefits (80C + 24b)" options={[{v:true,l:"Yes"},{v:false,l:"No"}]} value={f.taxBenefit} onChange={v=>s("taxBenefit",v)} />
            </div>
          </div>

          <button className="btn btn-p" onClick={doCalc} style={{width:"100%",justifyContent:"center",marginTop:24,padding:"14px 20px",fontSize:15,borderRadius:12}}>
            <Calculator size={18}/> Calculate & Compare
          </button>
        </div>
      )}

      {/* ━━━ RESULTS ━━━ */}
      {tab === "results" && results && (
        <div className="fi">
          <div style={{
            textAlign:"center",padding:"28px 24px",borderRadius:16,marginBottom:28,
            background:results.rec==="invest"?"linear-gradient(135deg, #06d6a008, #0ea5e910)":"linear-gradient(135deg, #f59e0b08, #f43f5e10)",
            border:`1px solid ${results.rec==="invest"?"#06d6a025":"#f59e0b25"}`,
          }}>
            <div style={{fontSize:40,marginBottom:8}}>{results.rec==="invest"?"📈":"🏠"}</div>
            <div style={{fontSize:24,fontWeight:800,fontFamily:"var(--f)",color:results.rec==="invest"?"var(--ac)":"var(--amb)",letterSpacing:-.5}}>
              {results.rec==="invest"?"Investing is likely better":"Prepaying is likely better"}
            </div>
            <div style={{fontSize:14,color:"var(--tx3)",marginTop:8}}>
              Net difference: <strong style={{color:"var(--tx)",fontFamily:"var(--m)"}}>{fmt(Math.abs(results.net))}</strong>
              {results.net > 0 ? " in favour of investing" : " in favour of prepaying"}
            </div>
          </div>

          <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:14,marginBottom:28}}>
            <Stat label="Monthly EMI" value={fmtFull(results.emi)} icon={DollarSign} color="var(--tx2)" />
            <Stat label="Interest Saved" value={fmt(results.iSaved)} sub={`${results.mSaved} months saved`} icon={Shield} color="var(--ac)" />
            <Stat label="Investment Value" value={fmt(results.fInv)} sub="Post-tax, post LTCG" icon={TrendingUp} color="var(--ac2)" accent />
            <Stat label="Break-even Year" value={results.beYear ? `Year ${results.beYear}` : "N/A"} sub="When investing surpasses savings" icon={Target} color="var(--amb)" />
          </div>

          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:14,marginBottom:28}}>
            <Stat label="Total Interest (No Prepay)" value={fmt(results.totalInt)} icon={FileText} color="var(--red)" />
            <Stat label="Total Interest (With Prepay)" value={fmt(results.totalIntP)} icon={FileText} color="var(--amb)" />
            <Stat label="Est. Tax Benefits" value={fmt(results.totalTaxBen)} sub="Sec 80C + 24b (30% slab)" icon={CheckCircle} color="var(--grn)" />
          </div>

          {/* Insights */}
          <div style={{background:"var(--card)",borderRadius:14,border:"1px solid var(--bdr)",overflow:"hidden"}}>
            <div style={{padding:"16px 20px",borderBottom:"1px solid var(--bdr)",display:"flex",alignItems:"center",gap:8}}>
              <Info size={16} color="var(--ac)"/>
              <h3 style={{fontSize:14,fontWeight:700,color:"var(--tx)"}}>Insights & Recommendations</h3>
            </div>
            <div style={{padding:20,display:"flex",flexDirection:"column",gap:10}}>
              {[
                { icon:"💰", text:`Your EMI is ${fmtFull(results.emi)}/mo. Prepaying ₹${f.prepayAmt.toLocaleString("en-IN")}/mo saves ${fmt(results.iSaved)} in interest and closes your loan ${results.mSaved} months early.` },
                { icon:"📈", text:`Investing the same ₹${f.prepayAmt.toLocaleString("en-IN")}/mo at ${f.mfReturn}% could grow to ${fmt(results.fInv)} after ${f.taxRate}% LTCG tax.` },
                { icon:"⚖️", text: results.net > 0
                  ? `At ${f.mfReturn}% returns vs ${f.intRate}% loan rate, the ${(f.mfReturn-f.intRate).toFixed(1)}% spread favours investing. However, market returns are not guaranteed.`
                  : `Your loan rate (${f.intRate}%) is close to or above expected returns (${f.mfReturn}%), making guaranteed interest savings more attractive.` },
                { icon:"🛡️", text:"Prepayment gives guaranteed savings with zero risk. Investments carry market risk but offer higher potential returns over long periods." },
                f.taxBenefit ? { icon:"🏛️", text:`Tax benefits under Sec 80C (₹1.5L on principal) & 24b (₹2L on interest for self-occupied property) reduce your effective loan cost.` } : null,
                results.beYear ? { icon:"⏱️", text:`Break-even point: Year ${results.beYear} — when your investment corpus would surpass cumulative interest savings from prepayment.` } : null,
              ].filter(Boolean).map((ins,i) => (
                <div key={i} style={{background:"var(--bg2)",borderRadius:10,padding:"14px 18px",fontSize:13,lineHeight:1.7,color:"var(--tx2)",borderLeft:"3px solid var(--bdr2)",display:"flex",gap:12,alignItems:"flex-start"}}>
                  <span style={{fontSize:18,flexShrink:0,marginTop:1}}>{ins.icon}</span>
                  <span>{ins.text}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ━━━ CHARTS ━━━ */}
      {tab === "charts" && results && (
        <div className="fi">
          <div style={{background:"var(--card)",borderRadius:14,padding:"20px 12px 12px",border:"1px solid var(--bdr)",marginBottom:24}}>
            <h3 style={{fontSize:14,fontWeight:700,color:"var(--tx)",marginBottom:16,paddingLeft:12}}>Loan Balance Over Time</h3>
            <ResponsiveContainer width="100%" height={300}>
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="gN" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#f43f5e" stopOpacity={.12}/><stop offset="100%" stopColor="#f43f5e" stopOpacity={0}/></linearGradient>
                  <linearGradient id="gP" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#06d6a0" stopOpacity={.12}/><stop offset="100%" stopColor="#06d6a0" stopOpacity={0}/></linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e2a38"/>
                <XAxis dataKey="year" tick={{fill:"#64748b",fontSize:11}}/>
                <YAxis tickFormatter={v=>fmt(v)} tick={{fill:"#64748b",fontSize:11}} width={65}/>
                <Tooltip content={<Tip/>}/>
                <Area type="monotone" dataKey="Without Prepay" stroke="#f43f5e" fill="url(#gN)" strokeWidth={2}/>
                <Area type="monotone" dataKey="With Prepay" stroke="#06d6a0" fill="url(#gP)" strokeWidth={2}/>
                <Legend/>
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div style={{background:"var(--card)",borderRadius:14,padding:"20px 12px 12px",border:"1px solid var(--bdr)",marginBottom:24}}>
            <h3 style={{fontSize:14,fontWeight:700,color:"var(--tx)",marginBottom:16,paddingLeft:12}}>SIP Investment Growth (Post-Tax + Inflation-Adjusted)</h3>
            <ResponsiveContainer width="100%" height={300}>
              <AreaChart data={results.iData}>
                <defs><linearGradient id="gI" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#0ea5e9" stopOpacity={.15}/><stop offset="100%" stopColor="#0ea5e9" stopOpacity={0}/></linearGradient></defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e2a38"/>
                <XAxis dataKey="year" tick={{fill:"#64748b",fontSize:11}}/>
                <YAxis tickFormatter={v=>fmt(v)} tick={{fill:"#64748b",fontSize:11}} width={65}/>
                <Tooltip content={<Tip/>}/>
                <Area type="monotone" dataKey="invested" name="Amount Invested" stroke="#64748b" fill="none" strokeWidth={1.5} strokeDasharray="5 5"/>
                <Area type="monotone" dataKey="postTax" name="Post-Tax Value" stroke="#0ea5e9" fill="url(#gI)" strokeWidth={2.5}/>
                <Area type="monotone" dataKey="real" name="Inflation-Adjusted" stroke="#f59e0b" fill="none" strokeWidth={1.5} strokeDasharray="5 5"/>
                <Legend/>
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div style={{background:"var(--card)",borderRadius:14,padding:"20px 12px 12px",border:"1px solid var(--bdr)"}}>
            <h3 style={{fontSize:14,fontWeight:700,color:"var(--tx)",marginBottom:16,paddingLeft:12}}>Interest Saved vs Investment Returns</h3>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={[{name:"Comparison",saved:results.iSaved,returns:results.fInv}]} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#1e2a38"/>
                <XAxis type="number" tickFormatter={v=>fmt(v)} tick={{fill:"#64748b",fontSize:11}}/>
                <YAxis type="category" dataKey="name" tick={{fill:"#64748b",fontSize:11}} width={90}/>
                <Tooltip content={<Tip/>}/>
                <Bar dataKey="saved" name="Interest Saved" fill="#f59e0b" radius={[0,6,6,0]} barSize={28}/>
                <Bar dataKey="returns" name="Investment Value" fill="#0ea5e9" radius={[0,6,6,0]} barSize={28}/>
                <Legend/>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* ━━━ SCENARIOS ━━━ */}
      {tab === "scenarios" && results && (
        <div className="fi">
          <div style={{marginBottom:20}}>
            <p style={{fontSize:14,color:"var(--tx2)",lineHeight:1.7}}>
              Comparing your interest savings of <strong style={{color:"var(--tx)",fontFamily:"var(--m)"}}>{fmt(results.iSaved)}</strong> against different return assumptions. <strong style={{color:"var(--tx)"}}>Tap a scenario to apply its return rate.</strong>
            </p>
          </div>

          <div style={{display:"flex",flexDirection:"column",gap:14,marginBottom:28}}>
            {results.scenarios.map((sc,i) => {
              const better = sc.net > 0;
              const active = f.mfReturn === sc.ret;
              return (
                <div key={sc.key} className="fi" style={{animationDelay:`${i*80}ms`,background:"var(--card)",borderRadius:14,padding:"22px 24px",
                  border:`1px solid ${active?"var(--ac)":"var(--bdr)"}`,cursor:"pointer",transition:"all .2s",
                  boxShadow: active ? "0 0 0 3px var(--acd)" : "none",
                }} onClick={()=>{s("mfReturn",sc.ret);}}>
                  <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:10}}>
                    <div style={{display:"flex",alignItems:"center",gap:12}}>
                      <div style={{width:40,height:40,borderRadius:10,
                        background: sc.key==="conservative"?"#0ea5e912":sc.key==="moderate"?"#06d6a012":"#f43f5e12",
                        display:"flex",alignItems:"center",justifyContent:"center",
                      }}>
                        {sc.key==="conservative" ? <Shield size={18} color="var(--ac2)"/> : sc.key==="moderate" ? <Target size={18} color="var(--ac)"/> : <Zap size={18} color="var(--red)"/>}
                      </div>
                      <div>
                        <div style={{fontSize:16,fontWeight:700,color:"var(--tx)"}}>{sc.label} <span style={{fontFamily:"var(--m)",fontSize:14,color:"var(--tx2)"}}>{sc.ret}%</span></div>
                        <div style={{fontSize:12,color:"var(--tx3)"}}>{sc.desc}</div>
                      </div>
                    </div>
                    <span className={`bdg ${better?"bdg-g":"bdg-a"}`} style={{fontSize:12,padding:"5px 14px"}}>
                      {better?"📈 Invest":"🏠 Prepay"}
                    </span>
                  </div>
                  <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:16,marginTop:12,padding:"14px 16px",background:"var(--bg2)",borderRadius:10,border:"1px solid var(--bdr)"}}>
                    <div><div style={{fontSize:11,color:"var(--tx3)",marginBottom:2}}>Investment Value</div><div style={{fontSize:17,fontWeight:700,fontFamily:"var(--m)",color:"var(--tx)"}}>{fmt(sc.finalVal)}</div></div>
                    <div><div style={{fontSize:11,color:"var(--tx3)",marginBottom:2}}>Interest Saved</div><div style={{fontSize:17,fontWeight:700,fontFamily:"var(--m)",color:"var(--amb)"}}>{fmt(results.iSaved)}</div></div>
                    <div><div style={{fontSize:11,color:"var(--tx3)",marginBottom:2}}>Net Benefit</div><div style={{fontSize:17,fontWeight:700,fontFamily:"var(--m)",color:better?"var(--ac)":"var(--amb)"}}>{better?"+":""}{fmt(sc.net)}</div></div>
                  </div>
                  {active && <div style={{marginTop:10,fontSize:12,color:"var(--ac)",fontWeight:600,display:"flex",alignItems:"center",gap:6}}><CheckCircle size={13}/> Currently applied</div>}
                </div>
              );
            })}
          </div>

          <div style={{background:"var(--card)",borderRadius:14,border:"1px solid var(--bdr)",padding:"20px 24px"}}>
            <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:14}}>
              <AlertTriangle size={16} color="var(--amb)"/>
              <h3 style={{fontSize:14,fontWeight:700,color:"var(--tx)"}}>Important Disclaimers</h3>
            </div>
            <div style={{fontSize:13,color:"var(--tx3)",lineHeight:1.9}}>
              <p>• Mutual fund returns are market-linked and <strong style={{color:"var(--tx2)"}}>not guaranteed</strong>. Past performance ≠ future results.</p>
              <p>• LTCG on equity MFs: <strong style={{color:"var(--tx2)"}}>12.5%</strong> on gains above ₹1.25L/year (India FY 2024-25 rules).</p>
              <p>• Home loan tax benefits: <strong style={{color:"var(--tx2)"}}>Sec 80C</strong> (₹1.5L on principal) + <strong style={{color:"var(--tx2)"}}>Sec 24b</strong> (₹2L on interest, self-occupied).</p>
              <p>• This tool assumes constant rates and returns. Real outcomes will vary.</p>
              <p>• Always maintain an emergency fund and adequate insurance before choosing either option.</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════
   LOGIN PAGE
   ═══════════════════════════════════════════ */
function LoginPage({onLogin, users}) {
  const [un,sUn]=useState(""), [pw,sPw]=useState(""), [show,sShow]=useState(false), [err,sErr]=useState(""), [ld,sLd]=useState(false);
  const go = () => {
    sErr(""); if(!un||!pw){sErr("Please enter both fields");return;}
    sLd(true);
    setTimeout(()=>{
      const u = users.find(u=>u.username===un&&u.password===pw);
      if(u) onLogin(u); else sErr("Invalid username or password");
      sLd(false);
    },500);
  };
  return <div style={{minHeight:"100vh",display:"flex",alignItems:"center",justifyContent:"center",background:"var(--bg)",fontFamily:"var(--f)",position:"relative",overflow:"hidden"}}>
    <div style={{position:"absolute",top:"-30%",left:"-10%",width:600,height:600,borderRadius:"50%",background:"radial-gradient(circle,#06d6a008,transparent 70%)",pointerEvents:"none"}}/>
    <div style={{position:"absolute",bottom:"-20%",right:"-5%",width:500,height:500,borderRadius:"50%",background:"radial-gradient(circle,#0ea5e908,transparent 70%)",pointerEvents:"none"}}/>
    <div className="fi" style={{width:"100%",maxWidth:420,padding:20}}>
      <div style={{textAlign:"center",marginBottom:40}}>
        <div style={{display:"inline-flex",alignItems:"center",justifyContent:"center",width:56,height:56,borderRadius:14,background:"linear-gradient(135deg,var(--ac),var(--ac2))",marginBottom:16,boxShadow:"0 8px 30px #06d6a030"}}><TrendingUp size={28} color="#080b12" strokeWidth={2.5}/></div>
        <h1 style={{fontSize:28,fontWeight:800,color:"var(--tx)",letterSpacing:-1}}>LoanVest</h1>
        <p style={{color:"var(--tx3)",fontSize:14,marginTop:4}}>Home Loan vs Investment Analyzer</p>
      </div>
      <div style={{background:"var(--card)",border:"1px solid var(--bdr)",borderRadius:16,padding:32,boxShadow:"0 16px 60px #00000060"}}>
        <h2 style={{fontSize:18,fontWeight:700,color:"var(--tx)",marginBottom:4}}>Welcome back</h2>
        <p style={{fontSize:13,color:"var(--tx3)",marginBottom:28}}>Sign in to your account</p>
        {err && <div style={{background:"#f43f5e15",border:"1px solid #f43f5e30",borderRadius:8,padding:"10px 14px",marginBottom:16,fontSize:13,color:"var(--red)"}}>{err}</div>}
        <div className="ig"><label>Username</label><input className="inf" value={un} onChange={e=>sUn(e.target.value)} placeholder="Enter username" onKeyDown={e=>e.key==="Enter"&&go()} style={{fontFamily:"var(--f)"}}/></div>
        <div className="ig"><label>Password</label><div style={{position:"relative"}}>
          <input className="inf" type={show?"text":"password"} value={pw} onChange={e=>sPw(e.target.value)} placeholder="Enter password" style={{paddingRight:44,fontFamily:"var(--f)"}} onKeyDown={e=>e.key==="Enter"&&go()}/>
          <button onClick={()=>sShow(!show)} style={{position:"absolute",right:10,top:"50%",transform:"translateY(-50%)",background:"none",border:"none",cursor:"pointer",color:"var(--tx3)",padding:4}}>{show?<EyeOff size={16}/>:<Eye size={16}/>}</button>
        </div></div>
        <button className="btn btn-p" onClick={go} style={{width:"100%",justifyContent:"center",marginTop:8,padding:"12px 20px",fontSize:14}} disabled={ld}>{ld?"Signing in...":"Sign In"}</button>
        <p style={{textAlign:"center",fontSize:12,color:"var(--tx3)",marginTop:20}}>Default: <span style={{fontFamily:"var(--m)",color:"var(--tx2)"}}>admin</span> / <span style={{fontFamily:"var(--m)",color:"var(--tx2)"}}>admin123</span></p>
      </div>
    </div>
  </div>;
}

/* ═══════════════════════════════════════════
   MAIN APP
   ═══════════════════════════════════════════ */
export default function App() {
  const [users, setUsers, uOk] = useStorage(SK.USERS, [DEF_ADMIN]);
  const [entries, setEntries] = useStorage(SK.ENTRIES, []);
  const [session, setSession] = useState(null);
  const [page, setPage] = useState("dashboard");
  const [sbOpen, setSbOpen] = useState(true);
  const [userModal, setUserModal] = useState(null);
  const [calcEdit, setCalcEdit] = useState(null);
  const [search, setSearch] = useState("");
  const [profMenu, setProfMenu] = useState(false);

  useEffect(() => { if (uOk && users.length === 0) setUsers([DEF_ADMIN]); }, [uOk]);

  if (!session) {
    if (!uOk) return <div style={{minHeight:"100vh",background:"var(--bg)",display:"flex",alignItems:"center",justifyContent:"center"}}><style>{CSS}</style><p style={{color:"var(--tx3)",fontFamily:"var(--f)",animation:"pu 1.2s infinite"}}>Loading...</p></div>;
    return <><style>{CSS}</style><LoginPage users={users} onLogin={setSession}/></>;
  }

  const saveUser = (f) => {
    setUsers(f.id ? users.map(u=>u.id===f.id?{...u,...f}:u) : [...users, {...f, id:genId(), avatar:f.name.charAt(0).toUpperCase(), createdAt:new Date().toISOString()}]);
    setUserModal(null);
  };
  const delUser = (id) => { if(id!==session.id) setUsers(users.filter(u=>u.id!==id)); };
  const saveCalc = (f) => {
    const r = f._results || runCalc(f);
    if (f.id) setEntries(entries.map(e=>e.id===f.id?{...e,...f,_results:r,updatedAt:new Date().toISOString()}:e));
    else setEntries([...entries, {...f, id:genId(), _results:r, createdBy:session.name, createdAt:new Date().toISOString()}]);
    setCalcEdit(null);
  };
  const delEntry = (id) => setEntries(entries.filter(e=>e.id!==id));

  const totalLoan = entries.reduce((s,e)=>s+(e.loanAmt||0),0);
  const invCount = entries.filter(e=>e._results?.rec==="invest").length;
  const preCount = entries.filter(e=>e._results?.rec==="prepay").length;
  const stats = [
    {l:"Total Users",v:users.length,icon:Users,c:"#0ea5e9"},
    {l:"Calculations",v:entries.length,icon:FileText,c:"#06d6a0"},
    {l:"Loan Volume",v:fmt(totalLoan),icon:DollarSign,c:"#f59e0b"},
    {l:"Invest Picks",v:invCount,icon:TrendingUp,c:"#06d6a0"},
    {l:"Prepay Picks",v:preCount,icon:Home,c:"#f43f5e"},
  ];
  const menu = [
    {id:"dashboard",l:"Dashboard",icon:Home},
    {id:"users",l:"Users",icon:Users},
    {id:"calculations",l:"Calculations",icon:Calculator},
    {id:"settings",l:"Settings",icon:Settings},
  ];
  const fEntries = entries.filter(e=>!search||e.title?.toLowerCase().includes(search.toLowerCase()));
  const fUsers = users.filter(u=>!search||u.name?.toLowerCase().includes(search.toLowerCase())||u.username?.toLowerCase().includes(search.toLowerCase()));
  const sw = sbOpen ? "var(--sw)" : "var(--swc)";

  return <>
    <style>{CSS}</style>

    {/* SIDEBAR */}
    <aside style={{position:"fixed",top:0,left:0,bottom:0,width:sw,background:"var(--bg2)",borderRight:"1px solid var(--bdr)",zIndex:100,transition:"width .25s cubic-bezier(.4,0,.2,1)",overflow:"hidden",display:"flex",flexDirection:"column"}}>
      <div style={{padding:sbOpen?"20px 20px 16px":"20px 0 16px",display:"flex",alignItems:"center",gap:12,borderBottom:"1px solid var(--bdr)",justifyContent:sbOpen?"flex-start":"center",minHeight:"var(--hh)"}}>
        <div style={{width:34,height:34,borderRadius:10,background:"linear-gradient(135deg,var(--ac),var(--ac2))",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}><TrendingUp size={18} color="#080b12" strokeWidth={2.5}/></div>
        {sbOpen && <span style={{fontSize:18,fontWeight:800,color:"var(--tx)",letterSpacing:-.5,fontFamily:"var(--f)"}}>LoanVest</span>}
      </div>
      <nav style={{flex:1,padding:"12px 8px",display:"flex",flexDirection:"column",gap:2}}>
        {menu.map(item=>{
          const active=page===item.id; const Icon=item.icon;
          return <button key={item.id} onClick={()=>{setPage(item.id);setCalcEdit(null)}} style={{
            display:"flex",alignItems:"center",gap:12,padding:sbOpen?"11px 14px":"11px 0",borderRadius:10,border:"none",cursor:"pointer",fontFamily:"var(--f)",fontSize:13,fontWeight:active?600:500,
            background:active?"var(--acd)":"transparent",color:active?"var(--ac)":"var(--tx3)",transition:"all .15s",width:"100%",justifyContent:sbOpen?"flex-start":"center",textAlign:"left",
          }}><Icon size={18}/>{sbOpen&&item.l}</button>;
        })}
      </nav>
      <div style={{padding:"12px 8px",borderTop:"1px solid var(--bdr)"}}>
        <button onClick={()=>setSbOpen(!sbOpen)} style={{display:"flex",alignItems:"center",gap:12,padding:"10px 14px",borderRadius:10,border:"none",cursor:"pointer",background:"var(--card)",color:"var(--tx3)",fontFamily:"var(--f)",fontSize:12,fontWeight:500,width:"100%",justifyContent:sbOpen?"flex-start":"center"}}>
          {sbOpen?<ChevronLeft size={16}/>:<ChevronRight size={16}/>}{sbOpen&&"Collapse"}
        </button>
      </div>
    </aside>

    {/* MAIN */}
    <div style={{marginLeft:sw,transition:"margin .25s cubic-bezier(.4,0,.2,1)",minHeight:"100vh",background:"var(--bg)",fontFamily:"var(--f)"}}>
      {/* HEADER */}
      <header style={{height:"var(--hh)",display:"flex",alignItems:"center",justifyContent:"space-between",padding:"0 28px",borderBottom:"1px solid var(--bdr)",background:"var(--bg2)",position:"sticky",top:0,zIndex:90}}>
        <div style={{display:"flex",alignItems:"center",gap:12}}>
          <button onClick={()=>setSbOpen(!sbOpen)} style={{background:"none",border:"none",cursor:"pointer",color:"var(--tx3)",padding:4,display:"flex"}}><Menu size={20}/></button>
          <h2 style={{fontSize:16,fontWeight:700,color:"var(--tx)",textTransform:"capitalize"}}>{page==="calculations"&&calcEdit?"Calculator":page}</h2>
        </div>
        <div style={{display:"flex",alignItems:"center",gap:16}}>
          <div style={{position:"relative"}}>
            <Search size={15} style={{position:"absolute",left:12,top:"50%",transform:"translateY(-50%)",color:"var(--tx3)"}}/>
            <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search..." style={{padding:"8px 14px 8px 36px",borderRadius:8,border:"1px solid var(--bdr)",background:"var(--bg)",color:"var(--tx)",fontFamily:"var(--f)",fontSize:13,width:220}} />
          </div>
          <button style={{background:"none",border:"none",cursor:"pointer",color:"var(--tx3)",position:"relative",padding:4}}><Bell size={18}/><span style={{position:"absolute",top:2,right:2,width:7,height:7,borderRadius:"50%",background:"var(--red)"}}/></button>
          <div style={{position:"relative"}}>
            <button onClick={()=>setProfMenu(!profMenu)} style={{display:"flex",alignItems:"center",gap:10,background:"none",border:"none",cursor:"pointer",padding:"4px 8px",borderRadius:8}}>
              <div style={{width:34,height:34,borderRadius:10,background:"linear-gradient(135deg,#06d6a0,#0ea5e9)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:14,fontWeight:700,color:"#080b12"}}>{session.name?.charAt(0)}</div>
              <div style={{textAlign:"left"}}><div style={{fontSize:13,fontWeight:600,color:"var(--tx)"}}>{session.name}</div><div style={{fontSize:11,color:"var(--tx3)"}}>{session.role}</div></div>
              <ChevronDown size={14} color="var(--tx3)"/>
            </button>
            {profMenu && <div className="fi" style={{position:"absolute",top:"calc(100% + 8px)",right:0,width:200,background:"var(--card)",border:"1px solid var(--bdr)",borderRadius:12,padding:6,boxShadow:"0 12px 40px #000a",zIndex:200}}>
              <button onClick={()=>{setSession(null);setProfMenu(false)}} style={{display:"flex",alignItems:"center",gap:10,width:"100%",padding:"10px 14px",borderRadius:8,border:"none",cursor:"pointer",background:"transparent",color:"var(--red)",fontFamily:"var(--f)",fontSize:13,fontWeight:500}}>
                <LogOut size={15}/> Sign Out
              </button>
            </div>}
          </div>
        </div>
      </header>

      <main style={{padding:28}} onClick={()=>profMenu&&setProfMenu(false)}>

        {/* DASHBOARD */}
        {page==="dashboard" && (
          <div className="fi">
            <div style={{display:"grid",gridTemplateColumns:"repeat(5,1fr)",gap:16,marginBottom:28}}>
              {stats.map((st,i)=>{ const Icon=st.icon; return <div key={i} className="sc fi" style={{animationDelay:`${i*60}ms`}}>
                <div style={{width:36,height:36,borderRadius:9,background:st.c+"14",display:"flex",alignItems:"center",justifyContent:"center",marginBottom:10}}><Icon size={17} color={st.c}/></div>
                <div style={{fontSize:24,fontWeight:800,color:"var(--tx)",fontFamily:"var(--m)",letterSpacing:-1}}>{st.v}</div>
                <div style={{fontSize:12,color:"var(--tx3)",marginTop:4,fontWeight:500}}>{st.l}</div>
                <div style={{position:"absolute",top:0,right:0,width:80,height:80,borderRadius:"50%",background:st.c,filter:"blur(40px)",opacity:.06}}/>
              </div>; })}
            </div>
            <div style={{background:"var(--card)",borderRadius:16,border:"1px solid var(--bdr)",overflow:"hidden"}}>
              <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"18px 24px",borderBottom:"1px solid var(--bdr)"}}>
                <h3 style={{fontSize:15,fontWeight:700,color:"var(--tx)"}}>Recent Calculations</h3>
                <button className="btn btn-p btn-sm" onClick={()=>{setPage("calculations");setCalcEdit("new")}}><PlusCircle size={14}/> New</button>
              </div>
              {fEntries.length===0 ? <div style={{padding:"60px 24px",textAlign:"center"}}><Calculator size={40} color="var(--bdr)" style={{marginBottom:12}}/><p style={{color:"var(--tx3)",fontSize:14}}>No calculations yet.</p></div> : (
                <div style={{overflowX:"auto"}}><table className="grid-t"><thead><tr><th>Title</th><th>Loan</th><th>Rate</th><th>Tenure</th><th>Saved</th><th>Invest</th><th>Verdict</th><th style={{width:130}}>Actions</th></tr></thead>
                <tbody>{fEntries.map((e,i)=><tr key={e.id} className="si" style={{animationDelay:`${i*40}ms`}}>
                  <td style={{fontWeight:600,color:"var(--tx)"}}>{e.title||"Untitled"}</td>
                  <td style={{fontFamily:"var(--m)"}}>{fmt(e.loanAmt)}</td>
                  <td style={{fontFamily:"var(--m)"}}>{e.intRate}%</td>
                  <td>{e.tenure}y</td>
                  <td style={{fontFamily:"var(--m)",color:"var(--ac)"}}>{fmt(e._results?.iSaved)}</td>
                  <td style={{fontFamily:"var(--m)",color:"var(--ac2)"}}>{fmt(e._results?.fInv)}</td>
                  <td><span className={`bdg ${e._results?.rec==="invest"?"bdg-g":"bdg-a"}`}>{e._results?.rec==="invest"?"Invest":"Prepay"}</span></td>
                  <td><div style={{display:"flex",gap:4}}>
                    <button className="btn btn-s btn-sm" onClick={()=>{setPage("calculations");setCalcEdit(e)}}><Edit3 size={13}/></button>
                    <button className="btn btn-d btn-sm" onClick={()=>delEntry(e.id)}><Trash2 size={13}/></button>
                  </div></td>
                </tr>)}</tbody></table></div>
              )}
            </div>
          </div>
        )}

        {/* USERS */}
        {page==="users" && (
          <div className="fi">
            <div style={{background:"var(--card)",borderRadius:16,border:"1px solid var(--bdr)",overflow:"hidden"}}>
              <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"18px 24px",borderBottom:"1px solid var(--bdr)"}}>
                <h3 style={{fontSize:15,fontWeight:700,color:"var(--tx)"}}>Users ({users.length})</h3>
                <button className="btn btn-p btn-sm" onClick={()=>setUserModal("new")}><PlusCircle size={14}/> Add User</button>
              </div>
              <div style={{overflowX:"auto"}}><table className="grid-t"><thead><tr><th>User</th><th>Username</th><th>Email</th><th>Role</th><th>Created</th><th style={{width:120}}>Actions</th></tr></thead>
              <tbody>{fUsers.map((u,i)=><tr key={u.id} className="si" style={{animationDelay:`${i*40}ms`}}>
                <td><div style={{display:"flex",alignItems:"center",gap:10}}>
                  <div style={{width:32,height:32,borderRadius:8,background:"linear-gradient(135deg,#06d6a040,#0ea5e940)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:13,fontWeight:700,color:"var(--ac)"}}>{u.avatar||u.name?.charAt(0)}</div>
                  <span style={{fontWeight:600,color:"var(--tx)"}}>{u.name}</span>
                </div></td>
                <td style={{fontFamily:"var(--m)"}}>{u.username}</td>
                <td>{u.email}</td>
                <td><span className={`bdg ${u.role==="admin"?"bdg-b":u.role==="viewer"?"bdg-a":"bdg-g"}`}>{u.role}</span></td>
                <td style={{fontSize:12}}>{u.createdAt?new Date(u.createdAt).toLocaleDateString("en-IN"):"—"}</td>
                <td><div style={{display:"flex",gap:4}}>
                  <button className="btn btn-s btn-sm" onClick={()=>setUserModal(u)}><Edit3 size={13}/></button>
                  <button className="btn btn-d btn-sm" onClick={()=>delUser(u.id)} disabled={u.id===session.id}><Trash2 size={13}/></button>
                </div></td>
              </tr>)}</tbody></table></div>
            </div>
          </div>
        )}

        {/* CALCULATIONS */}
        {page==="calculations" && (
          calcEdit ? (
            <CalcPage entry={calcEdit==="new"?null:calcEdit} onSave={saveCalc} onBack={()=>setCalcEdit(null)} />
          ) : (
            <div className="fi">
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:20}}>
                <h3 style={{fontSize:18,fontWeight:800,color:"var(--tx)"}}>All Calculations</h3>
                <button className="btn btn-p" onClick={()=>setCalcEdit("new")}><PlusCircle size={16}/> New Calculation</button>
              </div>
              {fEntries.length===0 ? (
                <div style={{background:"var(--card)",borderRadius:16,border:"1px solid var(--bdr)",padding:"80px 24px",textAlign:"center"}}>
                  <Calculator size={48} color="var(--bdr)" style={{marginBottom:16}}/>
                  <h3 style={{color:"var(--tx)",fontSize:18,fontWeight:700,marginBottom:4}}>No calculations yet</h3>
                  <p style={{color:"var(--tx3)",fontSize:14,marginBottom:20}}>Create your first loan vs investment comparison.</p>
                  <button className="btn btn-p" onClick={()=>setCalcEdit("new")}><PlusCircle size={16}/> Get Started</button>
                </div>
              ) : (
                <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(360px,1fr))",gap:16}}>
                  {fEntries.map((e,i)=>{ const r=e._results; return <div key={e.id} className="sc fi" style={{animationDelay:`${i*60}ms`,cursor:"pointer"}} onClick={()=>setCalcEdit(e)}>
                    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:14}}>
                      <h4 style={{fontSize:15,fontWeight:700,color:"var(--tx)"}}>{e.title||"Untitled"}</h4>
                      <span className={`bdg ${r?.rec==="invest"?"bdg-g":"bdg-a"}`}>{r?.rec==="invest"?"📈 Invest":"🏠 Prepay"}</span>
                    </div>
                    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,fontSize:12}}>
                      <div><span style={{color:"var(--tx3)"}}>Loan: </span><span style={{fontFamily:"var(--m)",color:"var(--tx)"}}>{fmt(e.loanAmt)}</span></div>
                      <div><span style={{color:"var(--tx3)"}}>Rate: </span><span style={{fontFamily:"var(--m)",color:"var(--tx)"}}>{e.intRate}%</span></div>
                      <div><span style={{color:"var(--tx3)"}}>Saved: </span><span style={{fontFamily:"var(--m)",color:"var(--ac)"}}>{fmt(r?.iSaved)}</span></div>
                      <div><span style={{color:"var(--tx3)"}}>Invest: </span><span style={{fontFamily:"var(--m)",color:"var(--ac2)"}}>{fmt(r?.fInv)}</span></div>
                    </div>
                    <div style={{display:"flex",gap:6,marginTop:14,justifyContent:"flex-end"}}>
                      <button className="btn btn-s btn-sm" onClick={ev=>{ev.stopPropagation();setCalcEdit(e)}}><Edit3 size={12}/> Open</button>
                      <button className="btn btn-d btn-sm" onClick={ev=>{ev.stopPropagation();delEntry(e.id)}}><Trash2 size={12}/></button>
                    </div>
                  </div>; })}
                </div>
              )}
            </div>
          )
        )}

        {/* SETTINGS */}
        {page==="settings" && (
          <div className="fi" style={{maxWidth:600}}>
            <div style={{background:"var(--card)",borderRadius:16,border:"1px solid var(--bdr)",padding:28}}>
              <h3 style={{fontSize:16,fontWeight:700,color:"var(--tx)",marginBottom:20}}>Profile Settings</h3>
              <Field label="Name" value={session.name} onChange={()=>{}} type="text" />
              <Field label="Username" value={session.username} onChange={()=>{}} type="text" />
              <Field label="Email" value={session.email||""} onChange={()=>{}} type="text" />
              <Field label="Role" value={session.role} onChange={()=>{}} type="text" />
              <div style={{marginTop:24,padding:"16px 20px",background:"var(--bg)",borderRadius:12,border:"1px solid var(--bdr)"}}>
                <h4 style={{fontSize:13,fontWeight:600,color:"var(--tx3)",marginBottom:8,textTransform:"uppercase",letterSpacing:.5}}>India Tax Rules Applied</h4>
                <div style={{fontSize:13,color:"var(--tx2)",lineHeight:2}}>
                  <p>• <strong style={{color:"var(--tx)"}}>Sec 80C:</strong> Up to ₹1.5L deduction on principal</p>
                  <p>• <strong style={{color:"var(--tx)"}}>Sec 24b:</strong> Up to ₹2L deduction on interest (self-occupied)</p>
                  <p>• <strong style={{color:"var(--tx)"}}>LTCG on Equity MF:</strong> 12.5% on gains above ₹1.25L/year</p>
                  <p>• <strong style={{color:"var(--tx)"}}>STCG on Equity MF:</strong> 20% if held under 1 year</p>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>

    {userModal && <UserModal user={userModal==="new"?null:userModal} onSave={saveUser} onClose={()=>setUserModal(null)} />}
  </>;
}
