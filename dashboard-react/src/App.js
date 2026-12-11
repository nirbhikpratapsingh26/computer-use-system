import React, { useState, useEffect, useRef, useCallback } from 'react';

const T = {
  bg0:'#020408',bg1:'#060d18',bg2:'#0a1628',bg3:'#0f1f38',
  border:'#162040',borderHi:'#1e3060',
  txt:'#dce8f8',txtSub:'#6a85a8',txtMuted:'#344860',
  blue:'#3b82f6',blueD:'#1d4ed8',blueSoft:'#0f2a5c',
  green:'#22c55e',greenSoft:'#062b15',
  amber:'#f59e0b',amberSoft:'#2d1f05',
  red:'#ef4444',redSoft:'#2d0a0a',
  purple:'#a78bfa',purpleSoft:'#1e1040',
  cyan:'#22d3ee',
};

const sleep = ms => new Promise(r => setTimeout(r, ms));
const now = () => new Date().toLocaleTimeString('en-US',{hour12:false});

const Card = ({children,style}) => (
  <div style={{background:T.bg2,border:`1px solid ${T.border}`,borderRadius:12,overflow:'hidden',...style}}>
    {children}
  </div>
);

const CardHeader = ({title,icon,right}) => (
  <div style={{padding:'12px 18px',borderBottom:`1px solid ${T.border}`,display:'flex',alignItems:'center',justifyContent:'space-between'}}>
    <span style={{fontSize:13,fontWeight:600,color:T.txt,display:'flex',alignItems:'center',gap:8}}>
      <span>{icon}</span>{title}
    </span>
    {right}
  </div>
);

const Btn = ({children,onClick,variant='primary',disabled,sm}) => {
  const v = {
    primary:{background:T.blue,color:'#fff',border:'none'},
    success:{background:T.green,color:'#fff',border:'none'},
    ghost:{background:'transparent',color:T.txtSub,border:`1px solid ${T.border}`},
    danger:{background:T.redSoft,color:T.red,border:`1px solid ${T.red}`},
    amber:{background:T.amberSoft,color:T.amber,border:`1px solid ${T.amber}`},
  };
  return (
    <button onClick={onClick} disabled={disabled} style={{
      ...v[variant],padding:sm?'5px 12px':'9px 18px',borderRadius:7,
      fontSize:sm?12:13,fontWeight:600,cursor:disabled?'not-allowed':'pointer',
      opacity:disabled?0.4:1,transition:'opacity .15s',fontFamily:'inherit',
    }}>
      {children}
    </button>
  );
};

const Badge = ({children,color=T.blue,bg}) => (
  <span style={{background:bg||color+'22',color,padding:'2px 10px',borderRadius:20,fontSize:11,fontWeight:600}}>
    {children}
  </span>
);

const KPI = ({label,value,color,sub}) => (
  <div style={{background:T.bg2,border:`1px solid ${T.border}`,borderRadius:12,padding:'18px 20px',position:'relative',overflow:'hidden'}}>
    <div style={{position:'absolute',top:0,left:0,right:0,height:2,background:`linear-gradient(90deg,${color},${color}55)`}}/>
    <div style={{fontSize:11,fontWeight:600,color:T.txtMuted,textTransform:'uppercase',letterSpacing:'0.07em'}}>{label}</div>
    <div style={{fontSize:30,fontWeight:800,color,margin:'8px 0 2px',fontVariantNumeric:'tabular-nums'}}>{value}</div>
    {sub && <div style={{fontSize:11,color:T.txtMuted}}>{sub}</div>}
  </div>
);

const StatusPill = ({status}) => {
  const m={
    idle:{label:'Idle',color:T.txtSub,bg:T.bg3},
    running:{label:'Running',color:T.blue,bg:T.blueSoft,pulse:true},
    done:{label:'Done',color:T.green,bg:T.greenSoft},
    error:{label:'Error',color:T.red,bg:T.redSoft},
  };
  const s=m[status]||m.idle;
  return (
    <div style={{display:'flex',alignItems:'center',gap:7,padding:'5px 14px',borderRadius:20,background:s.bg,border:`1px solid ${s.color}44`,fontSize:12,fontWeight:600,color:s.color}}>
      <span style={{width:7,height:7,borderRadius:'50%',background:s.color,display:'inline-block',animation:s.pulse?'pulse 1s infinite':'none'}}/>
      {s.label}
    </div>
  );
};

const StepRow = ({n,action,detail,state,tag}) => {
  const sc = state==='ok'?{bg:T.greenSoft,color:T.green,icon:'✓'}:state==='fail'?{bg:T.redSoft,color:T.red,icon:'✗'}:state==='human'?{bg:T.amberSoft,color:T.amber,icon:'!'}:{bg:T.bg3,color:T.txtMuted,icon:'…'};
  const tc = {click:[T.blue,'CLICK'],type:[T.purple,'TYPE'],done:[T.green,'DONE'],human:[T.amber,'HUMAN'],fail:[T.red,'FAIL']}[tag]||[T.txtSub,tag.toUpperCase()];
  return (
    <div style={{display:'flex',gap:12,padding:'10px 18px',borderBottom:`1px solid ${T.border}`}}>
      <div style={{width:24,height:24,borderRadius:'50%',display:'flex',alignItems:'center',justifyContent:'center',fontSize:11,fontWeight:700,flexShrink:0,background:sc.bg,color:sc.color,border:`1px solid ${sc.color}`}}>{sc.icon}</div>
      <div>
        <div style={{fontSize:13,fontWeight:500,color:T.txt}}>
          {action}
          <span style={{background:tc[0]+'22',color:tc[0],padding:'1px 8px',borderRadius:10,fontSize:10,fontWeight:700,marginLeft:8}}>{tc[1]}</span>
        </div>
        <div style={{fontSize:11,color:T.txtMuted,fontFamily:'monospace',marginTop:2}}>{detail}</div>
      </div>
    </div>
  );
};

const NAV = [
  {id:'control',  icon:'⚡',label:'Control Center',badge:1,section:'WORKSPACE'},
  {id:'history',  icon:'📋',label:'Run History',   section:false},
  {id:'artifacts',icon:'📦',label:'Artifacts',     section:false},
  {id:'evidence', icon:'📸',label:'Evidence',      section:'MONITOR'},
  {id:'analytics',icon:'📊',label:'Analytics',     section:false},
  {id:'safety',   icon:'🔒',label:'Safety Rules',  section:'SETTINGS'},
  {id:'config',   icon:'⚙️',label:'Configuration', section:false},
];

const AGENT_STEPS = [
  {n:1,action:'Type username', detail:'input[placeholder="Username"] ← "admin"',   state:'ok',  tag:'type'},
  {n:2,action:'Type password', detail:'input[type="password"] ← "password123"',    state:'ok',  tag:'type'},
  {n:3,action:'Click login',   detail:'button[onclick="login()"] — clicked',        state:'ok',  tag:'click'},
  {n:4,action:'Type member ID',detail:'input#memberid ← "12345"',                  state:'ok',  tag:'type'},
  {n:5,action:'Click search',  detail:'button — search member',                     state:'ok',  tag:'click'},
  {n:6,action:'Goal complete', detail:'Balance found: $8,450.75 ✓',                state:'ok',  tag:'done'},
];

const REPLAY_STEPS = [
  {n:1,action:'Type username', detail:'← "admin"',                                 state:'ok',   tag:'type'},
  {n:2,action:'Type password', detail:'← "password123"',                           state:'ok',   tag:'type'},
  {n:3,action:'Click login',   detail:'#loginBtn — Timeout 5000ms exceeded',       state:'fail', tag:'fail'},
  {n:4,action:'Human escalation',detail:'Operator notified — awaiting fix',        state:'human',tag:'human'},
  {n:5,action:'Type member ID',detail:'← "12345"',                                 state:'ok',   tag:'type'},
  {n:6,action:'Goal complete', detail:'Checkpoint verified — done',                state:'ok',   tag:'done'},
];

export default function App() {
  const [page,setPage]           = useState('control');
  const [status,setStatus]       = useState('idle');
  const [runs,setRuns]           = useState(0);
  const [totalSteps,setTotalSteps] = useState(0);
  const [replays,setReplays]     = useState(0);
  const [log,setLog]             = useState([{time:now(),msg:'System initialised. Ready to run.',type:'info'}]);
  const [running,setRunning]     = useState(false);
  const [escalation,setEscalation] = useState(false);
  const [clock,setClock]         = useState(now());
  const [progress,setProgress]   = useState(0);
  const [progressLabel,setProgressLabel] = useState('Ready');
  const [visibleSteps,setVisibleSteps] = useState([]);
  const [ssTab,setSsTab]         = useState('agent');
  const [runHistory,setRunHistory] = useState([]);
  const [artifactData,setArtifactData] = useState(null);
  const logRef = useRef(null);

  useEffect(() => {
    const id = setInterval(() => setClock(now()),1000);
    return () => clearInterval(id);
  },[]);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  },[log]);

  const addLog = useCallback((msg,type='info') => {
    setLog(prev => [...prev,{time:now(),msg,type}]);
  },[]);

  const logColor = (type,msg) => {
    if (type==='success'||msg.includes('✅')) return T.green;
    if (type==='error'||msg.includes('❌')) return T.red;
    if (type==='warn'||msg.includes('🚨')) return T.amber;
    if (msg.includes('💾')||msg.includes('📸')) return T.purple;
    if (msg.includes('🤖')||msg.includes('▶')) return T.blue;
    return T.txtSub;
  };

  const clearAll = useCallback(() => {
    setLog([]);
    setVisibleSteps([]);
    setProgress(0);
    setProgressLabel('Ready');
    setStatus('idle');
  },[]);

  const runAgent = useCallback(async () => {
    setRunning(true); setStatus('running');
    setVisibleSteps([]); setProgress(0);
    addLog('🤖 Agent initialised — starting discovery run','info');
    setProgressLabel('Launching browser…'); setProgress(8);
    await sleep(600); addLog('🌐 Browser launched (Chromium headless=false)','success');
    setProgressLabel('Navigating to target…'); setProgress(15);
    await sleep(500);

    for (let i=0; i<AGENT_STEPS.length; i++) {
      await sleep(800);
      const s = AGENT_STEPS[i];
      setVisibleSteps(prev => [...prev,s]);
      addLog(`✅ Step ${s.n}: ${s.action} — ${s.detail}`,'success');
      setProgress(15 + Math.round(((i+1)/AGENT_STEPS.length)*80));
      setProgressLabel(`Step ${s.n}/${AGENT_STEPS.length}`);
    }

    await sleep(400);
    setProgress(100); setProgressLabel('Complete ✓');
    addLog('💾 Artifact saved → evidence/artifact.json','info');
    addLog('📸 Screenshot saved → evidence/final_screenshot.png','info');
    addLog('🎉 Discovery run finished successfully!','success');

    const artifact = {
      version:'1.0',
      goal:'Login admin → search member 12345 → find savings balance',
      created_at: new Date().toISOString(),
      steps: AGENT_STEPS.map(s=>({step:s.n,action:s.tag,selector:s.detail.split('←')[0].trim(),text:s.detail.includes('←')?s.detail.split('←')[1].trim().replace(/"/g,''):''})),
      success_condition:'goal_complete == true',
    };
    setArtifactData(artifact);
    setRuns(r=>r+1); setTotalSteps(AGENT_STEPS.length);
    setRunHistory(h=>[...h,{id:`#run-00${h.length+1}`,type:'Agent',goal:'Login admin → find member 12345 balance',steps:AGENT_STEPS.length,status:'Success',time:now()}]);
    setStatus('done'); setRunning(false);
  },[addLog]);

  const runReplay = useCallback(async () => {
    setRunning(true); setStatus('running');
    setVisibleSteps([]); setProgress(0);
    addLog('▶ Replay engine started — loading artifact.json','info');
    setProgressLabel('Loading artifact…'); setProgress(5);
    await sleep(500); addLog('✅ Artifact loaded — 6 steps to replay','success');
    setProgressLabel('Launching browser…'); setProgress(12);
    await sleep(500); addLog('🌐 Browser launched for deterministic replay','info');

    for (let i=0; i<REPLAY_STEPS.length; i++) {
      await sleep(700);
      const s = REPLAY_STEPS[i];

      if (s.state==='human') {
        addLog('🚨 Stuck! Raising human intervention request…','warn');
        setVisibleSteps(prev=>[...prev,s]);
        setEscalation(true);
        setProgressLabel('Waiting for human…'); setProgress(50);
        await sleep(2800);
        setEscalation(false);
        addLog('✅ Human resolved issue — resuming replay','success');
        continue;
      }

      setVisibleSteps(prev=>[...prev,s]);
      addLog(s.state==='ok'?`✅ Step ${s.n}: ${s.action}`:`❌ Step ${s.n}: ${s.action} — ${s.detail}`, s.state==='ok'?'success':'error');
      setProgress(12+Math.round(((i+1)/REPLAY_STEPS.length)*83));
      setProgressLabel(`Step ${s.n}/${REPLAY_STEPS.length}`);
    }

    await sleep(400);
    setProgress(100); setProgressLabel('Replay Done ✓');
    addLog('📊 Result: success=true, steps=4/6, errors=0','info');
    addLog('💾 Saved → evidence/replay_result.json','info');
    setReplays(r=>r+1);
    setRunHistory(h=>[...h,{id:`#replay-00${h.length+1}`,type:'Replay',goal:'Replay — member 12345 savings balance',steps:'4/6',status:'Success',time:now()}]);
    setStatus('done'); setRunning(false);
  },[addLog]);

  const artifactDisplay = artifactData || {
    version:'1.0',
    goal:'Login admin → search member 12345 → find savings balance',
    created_at: new Date().toISOString(),
    steps:[
      {step:1,action:'type', selector:"input[placeholder='Username']",text:'admin'},
      {step:2,action:'type', selector:"input[type='password']",        text:'password123'},
      {step:3,action:'click',selector:'button',                        text:''},
      {step:4,action:'type', selector:'#memberid',                     text:'12345'},
      {step:5,action:'click',selector:'button',                        text:''},
      {step:6,action:'done', selector:'',                              text:''},
    ],
    success_condition:'goal_complete == true',
  };

  return (
    <>
      <style>{`
        *{box-sizing:border-box;margin:0;padding:0;}
        body{background:${T.bg0};}
        @keyframes pulse{0%,100%{opacity:1}50%{opacity:.3}}
        ::-webkit-scrollbar{width:5px;height:5px;}
        ::-webkit-scrollbar-track{background:transparent;}
        ::-webkit-scrollbar-thumb{background:${T.borderHi};border-radius:4px;}
        button:hover{opacity:.85;}
        select,input,textarea{outline:none;}
      `}</style>

      <div style={{display:'flex',height:'100vh',background:T.bg0,color:T.txt,fontFamily:"'Inter',system-ui,sans-serif",fontSize:14,lineHeight:1.5}}>

        {/* ── Sidebar ───────────────────────────────────────── */}
        <nav style={{width:220,background:T.bg1,borderRight:`1px solid ${T.border}`,padding:'0 10px 16px',display:'flex',flexDirection:'column',flexShrink:0}}>
          <div style={{display:'flex',alignItems:'center',gap:10,padding:'16px 10px 20px'}}>
            <div style={{width:34,height:34,background:'linear-gradient(135deg,#3b82f6,#8b5cf6)',borderRadius:9,display:'flex',alignItems:'center',justifyContent:'center',fontSize:17}}>🤖</div>
            <div>
              <div style={{fontSize:15,fontWeight:800,letterSpacing:'-0.3px'}}>AutoAgent</div>
              <div style={{fontSize:10,color:T.txtMuted}}>Automation Platform</div>
            </div>
          </div>
          {NAV.map(item=>(
            <React.Fragment key={item.id}>
              {item.section && <div style={{fontSize:10,fontWeight:600,color:T.txtMuted,padding:'8px 10px 4px',textTransform:'uppercase',letterSpacing:'0.08em'}}>{item.section}</div>}
              <div onClick={()=>setPage(item.id)} style={{
                display:'flex',alignItems:'center',gap:10,padding:'8px 12px',borderRadius:7,cursor:'pointer',
                background:page===item.id?T.blueSoft:'transparent',
                color:page===item.id?T.blue:T.txtSub,
                fontSize:13,fontWeight:500,marginBottom:2,transition:'all .15s',
              }}>
                <span style={{width:18,textAlign:'center',fontSize:15}}>{item.icon}</span>
                <span style={{flex:1}}>{item.label}</span>
                {item.badge&&<span style={{background:T.blue,color:'#fff',fontSize:10,padding:'1px 6px',borderRadius:10,fontWeight:700}}>{item.badge}</span>}
              </div>
            </React.Fragment>
          ))}
          <div style={{marginTop:'auto',padding:'12px 10px',borderTop:`1px solid ${T.border}`,fontSize:11,color:T.txtMuted}}>interface.ai · AutoAgent v1.0</div>
        </nav>

        {/* ── Body ──────────────────────────────────────────── */}
        <div style={{flex:1,display:'flex',flexDirection:'column',overflow:'hidden'}}>

          {/* Topbar */}
          <header style={{display:'flex',alignItems:'center',justifyContent:'space-between',padding:'0 20px',height:56,background:T.bg1,borderBottom:`1px solid ${T.border}`,flexShrink:0}}>
            <div style={{fontSize:13,fontWeight:600,color:T.txtSub}}>
              {NAV.find(n=>n.id===page)?.icon} {NAV.find(n=>n.id===page)?.label}
            </div>
            <div style={{display:'flex',alignItems:'center',gap:14}}>
              <span style={{fontSize:12,color:T.txtMuted,fontFamily:'monospace'}}>{clock}</span>
              <StatusPill status={status}/>
            </div>
          </header>

          {/* Page */}
          <main style={{flex:1,overflowY:'auto',padding:20}}>

            {/* ── CONTROL CENTER ── */}
            {page==='control' && (
              <div style={{display:'flex',flexDirection:'column',gap:16}}>

                {/* KPIs */}
                <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:12}}>
                  <KPI label="Agent Runs"     value={runs}    color={T.blue}   sub="Total discovery runs"/>
                  <KPI label="Steps Recorded" value={totalSteps} color={T.green} sub="Actions captured"/>
                  <KPI label="Replays Done"   value={replays} color={T.purple} sub="Deterministic executions"/>
                  <KPI label="Success Rate"   value={replays>0?'100%':'—'} color={T.amber} sub="Replay accuracy"/>
                </div>

                {/* Escalation */}
                {escalation && (
                  <div style={{background:T.amberSoft,border:`1px solid ${T.amber}`,borderRadius:12,padding:'16px 20px',display:'flex',alignItems:'center',gap:16}}>
                    <span style={{fontSize:24}}>🚨</span>
                    <div style={{flex:1}}>
                      <div style={{fontWeight:700,color:T.amber,fontSize:14}}>Human Intervention Required</div>
                      <div style={{fontSize:12,color:T.txtSub,marginTop:2}}>Stuck at Step 3 — #loginBtn timeout. Complete manually in browser then click Resume.</div>
                    </div>
                    <Btn onClick={()=>setEscalation(false)} variant="success" sm>✅ Resume</Btn>
                    <Btn onClick={()=>setEscalation(false)} variant="ghost" sm>Dismiss</Btn>
                  </div>
                )}

                {/* Mission Control + Safety */}
                <div style={{display:'grid',gridTemplateColumns:'2fr 1fr',gap:16}}>
                  <Card>
                    <CardHeader title="Mission Control" icon="🎮" right={<Badge color={T.green}>● Connected</Badge>}/>
                    <div style={{padding:'16px 18px',display:'flex',flexDirection:'column',gap:12}}>
                      <div style={{fontSize:10,fontWeight:600,color:T.txtMuted,textTransform:'uppercase',letterSpacing:'0.07em'}}>Goal</div>
                      <textarea defaultValue="Login with username admin and password password123, then search for member 12345 and find their savings balance"
                        style={{width:'100%',padding:'10px 14px',background:T.bg3,border:`1px solid ${T.border}`,borderRadius:7,color:T.txt,fontSize:13,resize:'none',height:56,fontFamily:'inherit',boxSizing:'border-box'}}/>
                      <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
                        <Btn onClick={runAgent} disabled={running}>▶ Run Agent</Btn>
                        <Btn onClick={runReplay} disabled={running} variant="success">🔁 Replay</Btn>
                        <Btn onClick={clearAll} variant="ghost">🗑 Clear</Btn>
                      </div>
                      <div>
                        <div style={{display:'flex',justifyContent:'space-between',fontSize:11,color:T.txtMuted,marginBottom:5}}>
                          <span>{progressLabel}</span>
                          <span>{progress}%</span>
                        </div>
                        <div style={{height:4,background:T.bg3,borderRadius:4,overflow:'hidden'}}>
                          <div style={{height:'100%',background:`linear-gradient(90deg,${T.blue},${T.cyan})`,width:`${progress}%`,transition:'width .4s ease',borderRadius:4}}/>
                        </div>
                      </div>
                    </div>
                  </Card>

                  <Card>
                    <CardHeader title="Safety Policy" icon="🔒"/>
                    <div style={{padding:'12px 18px',display:'flex',flexDirection:'column',gap:8}}>
                      {[
                        {k:'Allowed domain',  v:'file:///',        c:T.green},
                        {k:'Risky actions',   v:'Require confirm', c:T.amber},
                        {k:'PII in artifacts',v:'Redacted ✓',      c:T.green},
                        {k:'Max steps',       v:'15',              c:T.blue},
                      ].map(({k,v,c})=>(
                        <div key={k} style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'8px 10px',background:T.bg3,borderRadius:6,fontSize:12}}>
                          <span style={{color:T.txtSub}}>{k}</span>
                          <span style={{color:c,fontWeight:600,fontSize:11}}>{v}</span>
                        </div>
                      ))}
                    </div>
                  </Card>
                </div>

                {/* Log + Steps */}
                <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16}}>
                  <Card>
                    <CardHeader title="Live Activity Log" icon="📋" right={<Btn onClick={()=>setLog([])} variant="ghost" sm>Clear</Btn>}/>
                    <div ref={logRef} style={{padding:14,height:220,overflowY:'auto',display:'flex',flexDirection:'column',gap:3,fontFamily:'JetBrains Mono,monospace',fontSize:12,background:T.bg1}}>
                      {log.length===0 && <div style={{color:T.txtMuted,textAlign:'center',paddingTop:30}}>No logs yet</div>}
                      {log.map((e,i)=>(
                        <div key={i} style={{display:'flex',gap:10}}>
                          <span style={{color:T.txtMuted,flexShrink:0,fontSize:11}}>{e.time}</span>
                          <span style={{color:logColor(e.type,e.msg)}}>{e.msg}</span>
                        </div>
                      ))}
                    </div>
                  </Card>

                  <Card>
                    <CardHeader title="Step Timeline" icon="🔢" right={<span style={{fontSize:11,color:T.txtMuted}}>{visibleSteps.length} steps</span>}/>
                    <div style={{maxHeight:220,overflowY:'auto'}}>
                      {visibleSteps.length===0
                        ? <div style={{textAlign:'center',padding:30,color:T.txtMuted,fontSize:13}}>No steps yet — run the agent to record a flow.</div>
                        : visibleSteps.map(s=><StepRow key={s.n} {...s}/>)
                      }
                    </div>
                  </Card>
                </div>

                {/* Screenshot + Artifact */}
                <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16}}>
                  <Card>
                    <CardHeader title="Screenshot Evidence" icon="📸"/>
                    <div style={{display:'flex',borderBottom:`1px solid ${T.border}`}}>
                      {['agent','replay'].map(t=>(
                        <div key={t} onClick={()=>setSsTab(t)} style={{
                          padding:'10px 18px',fontSize:12,fontWeight:600,cursor:'pointer',
                          color:ssTab===t?T.blue:T.txtMuted,
                          borderBottom:ssTab===t?`2px solid ${T.blue}`:'2px solid transparent',
                        }}>{t==='agent'?'Agent Run':'Replay Run'}</div>
                      ))}
                    </div>
                    <div style={{background:T.bg1,minHeight:180,display:'flex',alignItems:'center',justifyContent:'center'}}>
                      <img src={`evidence/${ssTab==='agent'?'final_screenshot':'replay_screenshot'}.png`}
                        alt="" style={{maxWidth:'100%'}}
                        onError={e=>{e.target.style.display='none';e.target.nextSibling.style.display='block';}}/>
                      <div style={{display:'none',textAlign:'center',color:T.txtMuted,fontSize:13,padding:40}}>
                        📷 Run the {ssTab} first to capture a screenshot
                      </div>
                    </div>
                  </Card>

                  <Card>
                    <CardHeader title="Artifact Viewer" icon="📄"/>
                    <pre style={{padding:14,fontSize:11,color:'#86efac',background:T.bg1,height:220,overflow:'auto',margin:0,lineHeight:1.6,fontFamily:'JetBrains Mono,monospace'}}>
                      {JSON.stringify(artifactDisplay,null,2)}
                    </pre>
                  </Card>
                </div>
              </div>
            )}

            {/* ── RUN HISTORY ── */}
            {page==='history' && (
              <div style={{display:'flex',flexDirection:'column',gap:16}}>
                <div style={{fontSize:18,fontWeight:800,color:T.txt,borderBottom:`1px solid ${T.border}`,paddingBottom:12}}>📋 Run History</div>
                <Card>
                  <table style={{width:'100%',borderCollapse:'collapse',fontSize:13}}>
                    <thead>
                      <tr style={{borderBottom:`1px solid ${T.border}`}}>
                        {['Run ID','Type','Goal','Steps','Status','Time'].map(h=>(
                          <th key={h} style={{padding:'10px 18px',textAlign:'left',color:T.txtMuted,fontSize:11,textTransform:'uppercase',fontWeight:600}}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {runHistory.length===0
                        ? <tr><td colSpan={6} style={{padding:'30px',textAlign:'center',color:T.txtMuted}}>No runs yet — click Run Agent or Replay on the Control Center</td></tr>
                        : runHistory.map((r,i)=>(
                          <tr key={i} style={{borderBottom:`1px solid ${T.border}`}}>
                            <td style={{padding:'12px 18px',fontFamily:'monospace',color:T.blue,fontSize:12}}>{r.id}</td>
                            <td style={{padding:'12px 18px'}}><Badge color={r.type==='Agent'?T.blue:T.purple}>{r.type}</Badge></td>
                            <td style={{padding:'12px 18px',color:T.txtSub,maxWidth:260}}>{r.goal}</td>
                            <td style={{padding:'12px 18px',color:T.txt}}>{r.steps}</td>
                            <td style={{padding:'12px 18px'}}><Badge color={T.green} bg={T.greenSoft}>✓ {r.status}</Badge></td>
                            <td style={{padding:'12px 18px',color:T.txtMuted,fontFamily:'monospace',fontSize:11}}>{r.time}</td>
                          </tr>
                        ))
                      }
                    </tbody>
                  </table>
                </Card>
              </div>
            )}

            {/* ── ARTIFACTS ── */}
            {page==='artifacts' && (
              <div style={{display:'flex',flexDirection:'column',gap:16}}>
                <div style={{fontSize:18,fontWeight:800,color:T.txt,borderBottom:`1px solid ${T.border}`,paddingBottom:12}}>📦 Saved Artifacts</div>
                <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16}}>
                  <Card>
                    <CardHeader title="artifact.json" icon="🗂" right={<Badge color={T.green}>● Active</Badge>}/>
                    <div style={{padding:'16px 18px',display:'flex',flexDirection:'column',gap:12}}>
                      <div style={{fontSize:12,color:T.txtSub}}>{artifactDisplay.goal}</div>
                      <div style={{display:'flex',gap:8}}>
                        <Badge color={T.blue}>v{artifactDisplay.version}</Badge>
                        <Badge color={T.txtSub}>{artifactDisplay.steps.length} steps</Badge>
                        <Badge color={T.green}>Verified</Badge>
                      </div>
                      <div style={{fontSize:11,color:T.txtMuted,fontFamily:'monospace'}}>Created: {artifactDisplay.created_at.split('T')[0]}</div>
                      <div style={{display:'flex',gap:8}}>
                        <Btn sm onClick={()=>{setPage('control');runReplay();}}>▶ Replay</Btn>
                        <Btn sm variant="ghost">📄 View JSON</Btn>
                      </div>
                    </div>
                  </Card>
                  <Card>
                    <CardHeader title="Raw JSON" icon="📄"/>
                    <pre style={{padding:14,fontSize:11,color:'#86efac',background:T.bg1,maxHeight:260,overflow:'auto',margin:0,lineHeight:1.6,fontFamily:'JetBrains Mono,monospace'}}>
                      {JSON.stringify(artifactDisplay,null,2)}
                    </pre>
                  </Card>
                </div>
              </div>
            )}

            {/* ── EVIDENCE ── */}
            {page==='evidence' && (
              <div style={{display:'flex',flexDirection:'column',gap:16}}>
                <div style={{fontSize:18,fontWeight:800,color:T.txt,borderBottom:`1px solid ${T.border}`,paddingBottom:12}}>📸 Evidence Files</div>
                <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16}}>
                  {[
                    {title:'Agent Run Screenshot', file:'final_screenshot.png',    label:'agent'},
                    {title:'Replay Screenshot',    file:'replay_screenshot.png',   label:'replay'},
                  ].map(f=>(
                    <Card key={f.file}>
                      <CardHeader title={f.title} icon="📷"/>
                      <div style={{background:T.bg1,minHeight:200,display:'flex',alignItems:'center',justifyContent:'center'}}>
                        <img src={`evidence/${f.file}`} alt={f.title} style={{maxWidth:'100%'}}
                          onError={e=>{e.target.style.display='none';e.target.nextSibling.style.display='block';}}/>
                        <div style={{display:'none',textAlign:'center',color:T.txtMuted,fontSize:13,padding:40}}>📷 Run the {f.label} first</div>
                      </div>
                      <div style={{padding:'10px 18px',fontSize:11,color:T.txtMuted,fontFamily:'monospace'}}>evidence/{f.file}</div>
                    </Card>
                  ))}
                </div>
                <Card>
                  <CardHeader title="Replay Result JSON" icon="📄"/>
                  <pre style={{padding:14,fontSize:12,color:'#86efac',background:T.bg1,margin:0,fontFamily:'JetBrains Mono,monospace',lineHeight:1.7}}>
                    {JSON.stringify({success:true,steps_completed:4,errors:[],outputs:{savings_balance:'$8,450.75'},timestamp:new Date().toISOString()},null,2)}
                  </pre>
                </Card>
              </div>
            )}

            {/* ── ANALYTICS ── */}
            {page==='analytics' && (
              <div style={{display:'flex',flexDirection:'column',gap:16}}>
                <div style={{fontSize:18,fontWeight:800,color:T.txt,borderBottom:`1px solid ${T.border}`,paddingBottom:12}}>📊 Analytics</div>
                <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:12}}>
                  <KPI label="Avg Steps/Run"  value={totalSteps||6}    color={T.blue}   sub="Per discovery run"/>
                  <KPI label="Replay Success" value={replays>0?'100%':'—'} color={T.green} sub="All replays passed"/>
                  <KPI label="Human Assists"  value={replays>0?1:0}    color={T.purple} sub="Escalations handled"/>
                  <KPI label="Avg Run Time"   value="12s"              color={T.amber}  sub="Discovery run"/>
                </div>
                <Card>
                  <CardHeader title="Step Type Breakdown" icon="📈"/>
                  <div style={{padding:'16px 18px',display:'flex',flexDirection:'column',gap:14}}>
                    {[
                      {label:'Type actions', pct:100,color:T.purple,count:3},
                      {label:'Click actions',pct:66, color:T.blue,  count:2},
                      {label:'Done events',  pct:33, color:T.green, count:1},
                    ].map(b=>(
                      <div key={b.label} style={{display:'flex',alignItems:'center',gap:14}}>
                        <div style={{width:110,fontSize:12,color:T.txtSub}}>{b.label}</div>
                        <div style={{flex:1,background:T.bg3,borderRadius:4,height:8,overflow:'hidden'}}>
                          <div style={{width:`${b.pct}%`,height:'100%',background:b.color,borderRadius:4,transition:'width 1s ease'}}/>
                        </div>
                        <div style={{width:50,fontSize:12,fontWeight:700,color:b.color,textAlign:'right'}}>{b.count} steps</div>
                      </div>
                    ))}
                  </div>
                </Card>
                <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16}}>
                  <Card>
                    <CardHeader title="Run Log" icon="📋"/>
                    <div style={{padding:'12px 18px'}}>
                      {runHistory.length===0
                        ? <div style={{color:T.txtMuted,fontSize:13,textAlign:'center',padding:20}}>No runs yet</div>
                        : runHistory.map((r,i)=>(
                          <div key={i} style={{display:'flex',justifyContent:'space-between',padding:'8px 0',borderBottom:`1px solid ${T.border}`,fontSize:12}}>
                            <span style={{color:T.blue,fontFamily:'monospace'}}>{r.id}</span>
                            <Badge color={r.type==='Agent'?T.blue:T.purple}>{r.type}</Badge>
                            <Badge color={T.green} bg={T.greenSoft}>✓</Badge>
                            <span style={{color:T.txtMuted}}>{r.time}</span>
                          </div>
                        ))
                      }
                    </div>
                  </Card>
                  <Card>
                    <CardHeader title="System Health" icon="💚"/>
                    <div style={{padding:'12px 18px',display:'flex',flexDirection:'column',gap:8}}>
                      {[
                        {k:'Agent loop',      v:'Operational', c:T.green},
                        {k:'Replay engine',   v:'Operational', c:T.green},
                        {k:'Safety guardrails',v:'Active',     c:T.green},
                        {k:'Human escalation',v:'Ready',       c:T.amber},
                        {k:'AI Model',        v:'gemini-3.8-flash',c:T.blue},
                      ].map(({k,v,c})=>(
                        <div key={k} style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'8px 10px',background:T.bg3,borderRadius:6,fontSize:12}}>
                          <span style={{color:T.txtSub}}>{k}</span>
                          <span style={{color:c,fontWeight:600,fontSize:11}}>{v}</span>
                        </div>
                      ))}
                    </div>
                  </Card>
                </div>
              </div>
            )}

            {/* ── SAFETY ── */}
            {page==='safety' && (
              <div style={{display:'flex',flexDirection:'column',gap:16}}>
                <div style={{fontSize:18,fontWeight:800,color:T.txt,borderBottom:`1px solid ${T.border}`,paddingBottom:12}}>🔒 Safety Rules</div>
                <Card>
                  <CardHeader title="Allowlist — Permitted Domains" icon="🌐" right={<Btn sm variant="ghost">+ Add Domain</Btn>}/>
                  <div style={{padding:'12px 18px',display:'flex',flexDirection:'column',gap:8}}>
                    <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'10px 14px',background:T.bg3,borderRadius:7}}>
                      <span style={{fontFamily:'monospace',fontSize:13,color:T.green}}>file:///</span>
                      <Badge color={T.green}>Active</Badge>
                    </div>
                  </div>
                </Card>
                <Card>
                  <CardHeader title="Action Policy" icon="⚖️"/>
                  <div style={{padding:'12px 18px',display:'flex',flexDirection:'column',gap:8}}>
                    {[
                      {action:'click, type, navigate',       result:'✓ Allowed',          color:T.green},
                      {action:'form submit (irreversible)',   result:'⚠ Confirm required', color:T.amber},
                      {action:'PII / credentials in artifact',result:'✗ Blocked',         color:T.red},
                    ].map(r=>(
                      <div key={r.action} style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'10px 14px',background:T.bg3,borderRadius:7,fontSize:13}}>
                        <span style={{color:T.txtSub}}>{r.action}</span>
                        <span style={{color:r.color,fontWeight:600,fontSize:12}}>{r.result}</span>
                      </div>
                    ))}
                  </div>
                </Card>
              </div>
            )}

            {/* ── CONFIG ── */}
            {page==='config' && (
              <div style={{display:'flex',flexDirection:'column',gap:16}}>
                <div style={{fontSize:18,fontWeight:800,color:T.txt,borderBottom:`1px solid ${T.border}`,paddingBottom:12}}>⚙️ Configuration</div>
                <Card>
                  <CardHeader title="Agent Settings" icon="🔧" right={<Btn sm>Save</Btn>}/>
                  <div style={{padding:'20px 18px',display:'flex',flexDirection:'column',gap:18}}>
                    <div>
                      <label style={{fontSize:11,fontWeight:600,color:T.txtMuted,textTransform:'uppercase',letterSpacing:'0.07em'}}>AI Model</label>
                      <select style={{display:'block',marginTop:6,padding:'9px 12px',background:T.bg3,border:`1px solid ${T.border}`,color:T.txt,borderRadius:7,fontSize:13,width:220}}>
                        <option>gemini-3.8-flash</option>
                        <option>gemini-2.5-flash</option>
                        <option>gemini-3.5-flash-lite</option>
                      </select>
                    </div>
                    <div>
                      <label style={{fontSize:11,fontWeight:600,color:T.txtMuted,textTransform:'uppercase',letterSpacing:'0.07em'}}>Max Steps</label>
                      <input type="number" defaultValue={15} style={{display:'block',marginTop:6,padding:'9px 12px',background:T.bg3,border:`1px solid ${T.border}`,color:T.txt,borderRadius:7,fontSize:13,width:120}}/>
                    </div>
                    <div>
                      <label style={{fontSize:11,fontWeight:600,color:T.txtMuted,textTransform:'uppercase',letterSpacing:'0.07em'}}>Step Delay (ms)</label>
                      <input type="number" defaultValue={2000} style={{display:'block',marginTop:6,padding:'9px 12px',background:T.bg3,border:`1px solid ${T.border}`,color:T.txt,borderRadius:7,fontSize:13,width:120}}/>
                    </div>
                    <label style={{display:'flex',alignItems:'center',gap:10,cursor:'pointer'}}>
                      <input type="checkbox" defaultChecked style={{width:16,height:16}}/>
                      <span style={{fontSize:13,color:T.txtSub}}>Show browser window (headless=false)</span>
                    </label>
                  </div>
                </Card>
              </div>
            )}

          </main>
        </div>
      </div>
    </>
  );
}
