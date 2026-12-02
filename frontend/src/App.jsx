import { useEffect, useMemo, useRef, useState } from 'react'
import { clearSession, listVideos, loadSession, login, register, uploadVideo } from './api.js'

const channels = [
  { name: 'Water Point Arab', live: true }, { name: 'Maanu' }, { name: 'Sheryians Lab', live: true },
  { name: 'Lollypopbeatz', live: true }, { name: 'Dirkey' }, { name: 'Olga Loiek' }, { name: 'Chad Chad' },
]
const palettes = [
  ['#14213d','#e6ecf8'], ['#3a1c24','#f6dde0'], ['#0f3a40','#d7f0ee'], ['#2a1c3d','#e9ddf7'],
  ['#3d2c14','#f6e6c8'], ['#1b2230','#dfe5f0'], ['#3b1f1a','#f5dcd3'], ['#1a2f4a','#d9e8f8'], ['#33203a','#f3ddf2'],
]
const videos = [
  { title:'How adaptive bitrate streaming works: MPEG-DASH explained', poster:'Adaptive bitrate', channel:0, views:'184K', age:'2 days ago', duration:'8:24', quality:'720p', palette:0, category:'Tech' },
  { title:'Late night lo-fi beats for coding sessions', poster:'Lo-fi for code', channel:3, views:'512K', age:'1 week ago', duration:'33:32', quality:'720p', palette:3, category:'Music' },
  { title:'I rebuilt my home network with a $40 router', poster:'Home network', channel:6, views:'31K', age:'3 days ago', duration:'6:43', quality:'480p', palette:6, category:'Computers' },
  { title:'Studio sessions vol. 4: full live set', poster:'Studio sessions', channel:1, views:'96K', age:'5 days ago', duration:'1:02:11', quality:'720p', palette:3, category:'Music' },
  { title:'Why your video buffers (and how to fix it)', poster:'Why it buffers', channel:2, views:'74K', age:'2 weeks ago', duration:'11:08', quality:'480p', palette:7, category:'Tech' },
  { title:'Mountain road trip, a travel film', poster:'Mountain road', channel:4, views:'420K', age:'1 month ago', duration:'15:50', quality:'720p', palette:4, category:'Travel' },
  { title:'Speedrun practice: first-try attempts', poster:'First try', channel:5, views:'12K', age:'4 hours ago', duration:'28:19', quality:'360p', palette:6, category:'Gaming' },
  { title:'Design systems in 20 minutes: Figma to code', poster:'Design systems', channel:6, views:'58K', age:'6 days ago', duration:'20:14', quality:'720p', palette:5, category:'Presentations' },
  { title:'Rainy window ambience, 10 hours to sleep', poster:'Rain', channel:3, views:'1.2M', age:'1 year ago', duration:'10:00:00', quality:'360p', palette:8, category:'Music' },
]
const liveItems = [
  { title:'Late-night coding and chill', poster:'Coding live', channel:2, palette:3 },
  { title:'Mininet lab: breaking the link', poster:'Break the link', channel:0, palette:0 },
  { title:'Beat making from scratch', poster:'Beat making', channel:3, palette:1 },
  { title:'Ranked grind: road to top 500', poster:'Top 500', channel:5, palette:6 },
]
const categories = ['All','Music','Tech','Computers','Gaming','Travel','Presentations','Recently uploaded','Watched']
const qualities = [{ name:'360p', bitrate:800 }, { name:'480p', bitrate:1400 }, { name:'720p', bitrate:2800 }]
const processingSteps = ['Creator account verified','Original MP4 stored','Video record saved','Transcoding and DASH packaging (next)']
const profiles = {
  stable:{ name:'Stable connection', delay:20, loss:0, bandwidth:t=>5000 },
  drop:{ name:'Bandwidth drop', delay:30, loss:0, bandwidth:t=>t<20?5000:700 },
  recovery:{ name:'Bandwidth recovery', delay:30, loss:0, bandwidth:t=>t<20?700:3000 },
  lossy:{ name:'Delay and loss', delay:180, loss:3, bandwidth:t=>3200 },
}

function Icon({ name, filled=false, className='' }) {
  const paths = {
    home:<path d="M3 10.5L12 3l9 7.5V20a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z"/>,
    clips:<><rect x="6.5" y="2.5" width="11" height="19" rx="3"/><path d="M11 9.5l3 2.5-3 2.5z"/></>,
    live:<><circle cx="12" cy="12" r="2"/><path d="M7.8 7.8a6 6 0 000 8.4M16.2 7.8a6 6 0 010 8.4M5 5a10 10 0 000 14M19 5a10 10 0 010 14"/></>,
    spark:<path d="M12 3l2.4 5.6L20 11l-5.6 2.4L12 19l-2.4-5.6L4 11l5.6-2.4z"/>,
    upload:<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>, chart:<path d="M4 20V10M10 20V4M16 20v-7M2 20h20"/>,
    flask:<path d="M9 3h6M10 3v6L4.5 19a1.5 1.5 0 001.3 2.2h12.4a1.5 1.5 0 001.3-2.2L14 9V3M7.5 15h9"/>,
    history:<path d="M3 12a9 9 0 109-9 9 9 0 00-6.4 2.6L3 8M3 3v5h5M12 7v5l3 2"/>,
    clock:<><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>, thumb:<path d="M7 11v9H3v-9zM7 11l4-8c2 0 3 1 3 3v3h5.5a2 2 0 012 2.3l-1.3 7a2 2 0 01-2 1.7H7"/>,
    search:<><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></>,
    bell:<path d="M18 8a6 6 0 10-12 0c0 7-3 8-3 8h18s-3-1-3-8M13.7 20a2 2 0 01-3.4 0"/>,
    menu:<path d="M4 7h16M4 12h16M4 17h16"/>, moon:<path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z"/>,
    play:<path d="M7 4.5v15l12.5-7.5z"/>, vol:<path d="M11 5L6 9H3v6h3l5 4zM15.5 8.5a5 5 0 010 7"/>,
    settings:<><path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2.2"/><circle cx="15" cy="17" r="2.2"/></>,
    full:<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>,
    share:<path d="M4 12v7a1 1 0 001 1h14a1 1 0 001-1v-7M16 6l-4-4-4 4M12 2v13"/>,
    plus:<path d="M12 5v14M5 12h14"/>, refresh:<path d="M20 11a8 8 0 00-14.5-4M4 4v4h4M4 13a8 8 0 0014.5 4M20 20v-4h-4"/>,
    back:<path d="M19 12H5M12 19l-7-7 7-7"/>, user:<><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-7 8-7s8 3 8 7"/></>,
  }
  return <svg className={`i ${filled?'f':''} ${className}`} viewBox="0 0 24 24" aria-hidden="true">{paths[name]}</svg>
}

function Logo({ extra='' }) { return <a className={`logo ${extra}`} href="#home"><svg viewBox="0 0 26 18" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="9" cy="9" r="7.5"/><circle cx="17" cy="9" r="7.5"/></svg><span>seethrough</span></a> }
function Thumbnail({ video, bare=false, live=false, progress=0, onClick }) {
  const [background, color] = palettes[video.palette]
  return <div className="thumb" style={{background,color}} onClick={onClick} role={onClick?'button':undefined} tabIndex={onClick?0:undefined} onKeyDown={e=>{if(onClick&&(e.key==='Enter'||e.key===' ')){e.preventDefault();onClick()}}}>
    <span className="pt-top">{video.category || 'Live'}</span><span className="pt-big">{video.poster}</span>
    {!bare&&<span className="dur">{live?'Planned':video.duration}</span>}{progress>0&&<div className="progress"><i style={{width:`${progress}%`}}/></div>}
  </div>
}
function ChannelAvatar({ channel, className='' }) { return <div className={`ava ${className}`}>{channels[channel].name[0]}</div> }

function Header({ go, toggleMenu, toggleTheme, openAuth, session, onSignOut, query, setQuery, onSearch }) {
  const [searching,setSearching]=useState(false)
  const [accountOpen,setAccountOpen]=useState(false)
  const searchRef=useRef(null)
  useEffect(()=>{if(searching)searchRef.current?.focus()},[searching])
  return <header className={`top ${searching?'searching':''}`}>
    <div className="top-l"><button className="icon-btn" onClick={toggleMenu} aria-label="Toggle sidebar"><Icon name="menu"/></button><Logo/></div>
    <form className="search" onSubmit={e=>{e.preventDefault();onSearch()}}>
      <button type="button" className="icon-btn m-only" onClick={()=>setSearching(false)} aria-label="Close search"><Icon name="back"/></button>
      <div className="sbox"><Icon name="search"/><input ref={searchRef} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search videos and creators" aria-label="Search"/><kbd>/</kbd></div>
    </form>
    <div className="top-r"><button className="icon-btn m-only" onClick={()=>setSearching(true)} aria-label="Search"><Icon name="search"/></button><button className="btn hide-m" onClick={()=>go('studio')}><Icon name="plus"/>Upload</button>
      <button className="icon-btn" onClick={toggleTheme} aria-label="Toggle theme"><Icon name="moon"/></button><button className="icon-btn badge-dot" aria-label="Notifications"><Icon name="bell"/></button><button className="avatar" onClick={()=>session?setAccountOpen(v=>!v):openAuth('in')} title={session?.user?.display_name||'Account'}>{session?.user?.display_name?.[0]?.toUpperCase()||'F'}</button>
      {session&&accountOpen&&<div className="account-menu"><b>{session.user.display_name}</b><span>{session.user.email}</span><button onClick={()=>{setAccountOpen(false);onSignOut()}}>Sign out</button></div>}</div>
  </header>
}

function Sidebar({ view, go, toast, open }) {
  const nav=(icon,label,target,keep=false,soon=false)=> <button key={label} className={`nav ${keep?'keep':''} ${view===target?'active':''}`} onClick={()=>target?go(target):toast(`${label}: coming soon`)}><Icon name={icon}/><span className="lbl">{label}</span>{soon&&<span className="soon">soon</span>}</button>
  return <aside className={`side ${open?'open':''}`}>
    <div className="grp">{nav('home','Home','home',true)}{nav('clips','Clips',null,false,true)}{nav('live','Live',null,true,true)}{nav('spark','For you',null,false,true)}</div>
    <div className="grp"><h6>Create</h6>{nav('upload','Studio','studio',true)}{nav('chart','Analytics',null,false,true)}</div>
    <div className="grp"><h6>Engineering</h6>{nav('flask','Network Lab','lab',true)}</div>
    <div className="grp"><h6>Subscriptions</h6>{channels.map((channel,i)=><button key={channel.name} className="nav chan" onClick={()=>toast(`${channel.name} channel`)}><ChannelAvatar channel={i}/><span className="lbl">{channel.name}</span>{channel.live&&<span className="live"/>}</button>)}</div>
    <div className="grp"><h6>Library</h6>{nav('history','History',null,true)}{nav('clock','Watch later',null)}{nav('thumb','Liked videos',null)}</div>
    <div className="side-foot"><a href="#about">About</a> &nbsp;<a href="#docs">Docs</a> &nbsp;<a href="#terms">Terms</a> &nbsp;<a href="#privacy">Privacy</a><span>© 2026 seethrough<br/>CY4049 / Fall 2026</span></div>
  </aside>
}

function HomeView({ go, openWatch, toast, query }) {
  const [category,setCategory]=useState('All'); const [feature,setFeature]=useState(0)
  useEffect(()=>{const id=setInterval(()=>setFeature(i=>(i+1)%4),7000);return()=>clearInterval(id)},[])
  const filtered=useMemo(()=>videos.map((video,index)=>({video,index})).filter(({video,index})=>{
    const matchesCategory=category==='All'||video.category===category||(category==='Recently uploaded'&&index%2===0)||(category==='Watched'&&index%3===0)
    return matchesCategory&&(!query||`${video.title} ${channels[video.channel].name}`.toLowerCase().includes(query.toLowerCase()))
  }),[category,query])
  const featured=videos[feature]
  return <section className="view on">
    <div className="hero"><Thumbnail video={featured} bare onClick={()=>openWatch(feature)}/><div className="hero-row"><div><div className="eyebrow">Featured · {featured.category} · {featured.quality}</div><h1 style={{marginTop:10}}>{featured.title}</h1><p>{channels[featured.channel].name} · {featured.views} views · {featured.duration}</p></div><div className="hero-actions"><span className="idx">{String(feature+1).padStart(2,'0')} / 04</span><button className="btn primary" onClick={()=>openWatch(feature)}><Icon name="play" filled/>Watch</button></div></div></div>
    <div className="tabs">{categories.map(item=><button key={item} className={`tab ${category===item?'on':''}`} onClick={()=>setCategory(item)}>{item}</button>)}</div>
    <div className="grid">{filtered.map(({video,index})=><article className="card" key={video.title} onClick={()=>openWatch(index)}><Thumbnail video={video} progress={index%3===0?30+index*5:0}/><h3>{video.title}</h3><p>{channels[video.channel].name} · {video.views} views · {video.age}</p></article>)}{!filtered.length&&<p style={{color:'var(--muted)'}}>No videos in this category yet.</p>}</div>
    <h2 className="sec">Live <small>Planned. Optional extension using FFmpeg live DASH.</small></h2><div className="live-row">{liveItems.map(item=><article className="card dim" key={item.title}><Thumbnail video={item} live/><h3>{item.title}</h3><p>{channels[item.channel].name}</p></article>)}</div><div className="note">Reserved for the live streaming demo, recommendation shelves and trending analytics.</div>
  </section>
}

function AuthDialog({ mode, setMode, close, onAuthenticated }) {
  const [showPassword,setShowPassword]=useState(false);const [role,setRole]=useState('Viewer')
  const [loading,setLoading]=useState(false);const [error,setError]=useState('')
  const submit=async event=>{event.preventDefault();setLoading(true);setError('');try{const form=new FormData(event.currentTarget);const credentials={email:String(form.get('email')).trim(),password:String(form.get('password'))};const session=mode==='up'?await register({...credentials,displayName:String(form.get('display_name')).trim(),role}):await login(credentials.email,credentials.password);onAuthenticated(session)}catch(err){setError(err.message||'Sign in failed. Please try again.')}finally{setLoading(false)}}
  return <div className="authpage on" role="dialog" aria-modal="true" aria-label="Log in or register"><aside className="auth-art"><Logo/><div className="art-mid"><div className="art-eyebrow">Adaptive streaming / MPEG-DASH</div><div className="art-big">Watch it<br/>adapt.</div><p>Every video is cut into small segments in three qualities. The player picks the best one your connection can hold, second by second.</p><div className="art-ladder"><span>360p</span><span>480p</span><span className="on">720p</span></div></div><div className="art-foot">CY4049 Network Protocols and Standards</div></aside>
    <section className="auth-form"><div className="auth-top"><button className="auth-back" type="button" onClick={close}><Icon name="back"/>Back to home</button></div><form className="auth-card" onSubmit={submit}>
      <Logo extra="auth-logo"/><h1>{mode==='up'?'Create your account':'Welcome back'}</h1><p className="auth-sub">{mode==='up'?'Viewers watch videos. Creators can also upload them.':'Log in to keep watching, or to manage your uploads.'}</p>
      <button type="button" className="gbtn" onClick={()=>setError('Google sign-in is not configured yet. Use your email and password.')}><span className="gmark">G</span>Continue with Google</button><div className="or"><span>or use email</span></div>
      <div className="mtabs"><button type="button" className={mode==='in'?'on':''} onClick={()=>setMode('in')}>Log in</button><button type="button" className={mode==='up'?'on':''} onClick={()=>setMode('up')}>Register</button></div>
      {mode==='up'&&<div className="field"><label htmlFor="aName">Display name</label><input id="aName" name="display_name" autoComplete="name" placeholder="Full name" required maxLength={80}/></div>}
      <div className="field"><label htmlFor="aEmail">Email</label><input id="aEmail" name="email" type="email" autoComplete="email" placeholder="you@example.com" required maxLength={254}/></div>
      <div className="field"><div className="lrow"><label htmlFor="aPass">Password</label>{mode==='in'&&<a href="#forgot" onClick={e=>{e.preventDefault();setError('Password reset is not part of the core scope.')}}>Forgot password?</a>}</div><div className="pw"><input id="aPass" name="password" type={showPassword?'text':'password'} autoComplete={mode==='up'?'new-password':'current-password'} placeholder="Password" minLength={mode==='up'?8:undefined} maxLength={72} required/><button type="button" onClick={()=>setShowPassword(v=>!v)} aria-label={showPassword?'Hide password':'Show password'}>{showPassword?'Hide':'Show'}</button></div>{mode==='up'&&<div className="hint">At least 8 characters.</div>}</div>
      {mode==='up'&&<div className="field"><label>Account type</label><div className="roles">{['Viewer','Creator'].map(item=><button key={item} type="button" className={`role ${role===item?'on':''}`} onClick={()=>setRole(item)}>{item}<small>{item==='Viewer'?'Watch videos':'Upload videos'}</small></button>)}</div></div>}
      {error&&<p className="auth-error" role="alert">{error}</p>}<button className="btn primary auth-go" disabled={loading}>{loading?'Please wait…':mode==='up'?'Create account':'Log in'}</button><p className="auth-switch">{mode==='up'?'Already have an account?':'New to seethrough?'} <a href="#switch" onClick={e=>{e.preventDefault();setError('');setMode(mode==='up'?'in':'up')}}>{mode==='up'?'Log in':'Create an account'}</a></p>{mode==='up'&&<p className="auth-legal">By creating an account you agree to the Terms and Privacy Policy.</p>}
    </form></section></div>
}

function studioRows(items) { return items.map((item,index)=>({id:item.id,title:item.title,status:item.status,video:index%videos.length,uploaded:new Date(item.created_at).toLocaleDateString(),views:'—',size:item.original_size_bytes})) }

function StudioView({ active, session, toast, openWatch, requestAuth }) {
  const [rows,setRows]=useState([]);const [pipeline,setPipeline]=useState('Waiting for upload');const [step,setStep]=useState(-1);const [loading,setLoading]=useState(false);const [uploading,setUploading]=useState(false);const [uploadProgress,setUploadProgress]=useState(0);const [error,setError]=useState('');const input=useRef(null)
  useEffect(()=>{if(!active)return;let current=true;if(!session?.token){setRows([]);setLoading(false);setError('Sign in with a creator account to manage uploads.');return}setLoading(true);setError('');listVideos(session.token).then(items=>{if(current)setRows(studioRows(items))}).catch(err=>{if(current)setError(err.message)}).finally(()=>{if(current)setLoading(false)});return()=>{current=false}},[active,session])
  const upload=async file=>{if(!file)return;if(!session?.token){requestAuth();return}if(session.user.role!=='creator'){toast('A creator account is required to upload videos.');return}if(!file.name.toLowerCase().endsWith('.mp4')){setError('Choose an MP4 video file.');return}if(file.size>2*1024*1024*1024){setError('MP4 files must be 2 GB or smaller.');return}setUploading(true);setUploadProgress(0);setError('');setPipeline(file.name);setStep(-1);try{const created=await uploadVideo(session.token,file,setUploadProgress);setRows(current=>[...studioRows([created]),...current]);setStep(3);setPipeline('Original stored · awaiting processing');toast('Upload saved. Transcoding will be available when the worker is connected.')}catch(err){setError(err.message);setPipeline('Upload failed')}finally{setUploading(false)}}
  const count=status=>rows.filter(row=>row.status===status).length
  const canUpload=session?.user?.role==='creator'
  return <section className="view on"><div className="page-h"><div className="eyebrow" style={{marginBottom:14}}>Studio</div><h1>Your videos</h1><p>Upload MP4 originals to your account. Transcoding into adaptive streams will be connected next.</p></div>
    <div className="kpis"><div className="kpi"><label>Total</label><b>{rows.length}</b></div><div className="kpi"><label>Ready</label><b>{count('ready')}</b></div><div className="kpi"><label>Processing</label><b>{count('processing')}</b></div><div className="kpi"><label>Failed</label><b>{count('failed')}</b></div></div>
    <div className="studio-top"><button className="drop" disabled={uploading} onClick={()=>!session?requestAuth():canUpload?input.current?.click():toast('A creator account is required to upload videos.')} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();upload(e.dataTransfer.files[0])}}><Icon name="upload"/><h3>{uploading?`Uploading your video… ${uploadProgress}%`:'Drag an MP4 here, or click to browse'}</h3><p>{canUpload?'Stores the original MP4 in your account. Video transcoding will be added after the processing worker is connected.':session?'A creator account is required to upload videos.':'Sign in with a creator account to upload videos.'}</p>{uploading&&<div className="upload-track"><i style={{width:`${uploadProgress}%`}}/></div>}<div className="tags"><span>.mp4</span><span>up to 2 GB</span><span>stored in S3</span></div><input ref={input} type="file" accept="video/mp4,.mp4" hidden onChange={e=>{upload(e.target.files[0]);e.target.value=''}}/></button>
    <div><div className="insp-h"><span>Processing pipeline</span><span style={{textTransform:'none',letterSpacing:0}}>{pipeline}</span></div><div className="steps">{processingSteps.map((text,index)=><div key={text} className={`step ${index<step?'done':index===3?'blocked':index===step?'run':''}`}><i>{index<step?'✓':index===3?'—':String(index+1).padStart(2,'0')}</i>{text}</div>)}</div></div></div>
    {error&&<p className="auth-error" role="alert">{error}</p>}<h2 className="sec">Library</h2><div className="table-wrap"><table><thead><tr><th>Video</th><th>Status</th><th>Renditions</th><th>Uploaded</th><th>Views</th><th/></tr></thead><tbody>{rows.map(row=><tr key={row.id}><td><div className="tcell"><Thumbnail video={videos[row.video%videos.length]} bare/><span>{row.title}</span></div></td><td><span className={`st ${row.status==='ready'?'ok':row.status==='failed'?'bad':'warn'}`}><i/>{row.status==='ready'?'Ready':row.status==='failed'?'Failed':'Processing'}</span></td><td className="m">{row.status==='processing'?'Awaiting worker':row.status==='ready'?'360 · 480 · 720':'—'}</td><td className="m" style={{color:'var(--muted)'}}>{row.uploaded}</td><td className="m">{row.views}</td><td style={{textAlign:'right',paddingRight:0}}>{row.status==='ready'&&<button className="btn sm" onClick={()=>openWatch(row.video)}>Watch</button>}</td></tr>)}</tbody></table>{!loading&&rows.length===0&&!error&&<p className="empty-state">Your uploaded videos will appear here.</p>}{loading&&<p className="empty-state">Loading your library…</p>}</div>
  </section>
}

function simulate(profile) {
  let time=0,buffer=6,quality=1,estimate=1400,switches=0,stalls=0,lastDecision=0;const history=[]
  while(time<60){const available=profile.bandwidth(time)*(1+(Math.random()-.5)*.12);const effective=available*(1-Math.min(.9,profile.loss/100*8))/(1+profile.delay/1200);estimate=estimate*.72+effective*.28;const ratio=effective/qualities[quality].bitrate;buffer=Math.max(0,Math.min(30,buffer+.25*(ratio-1)));if(buffer===0)stalls++;if(time-lastDecision>=1){lastDecision=time;let target=0;qualities.forEach((q,i)=>{if(q.bitrate<=estimate*.85)target=i});if(target<quality&&(buffer<12||target<quality-1)){quality--;switches++}else if(target>quality&&buffer>10){quality++;switches++}}time+=.25;history.push({time,available:effective,bitrate:qualities[quality].bitrate,quality,buffer})}
  return {history,switches,stalls,average:history.reduce((sum,p)=>sum+p.bitrate,0)/history.length,top:history.filter(p=>p.quality===2).length/history.length*100}
}

function NetworkLabView({ toast, active }) {
  const [scenario,setScenario]=useState('stable');const [bandwidth,setBandwidth]=useState(5000);const [delay,setDelay]=useState(20);const [loss,setLoss]=useState(0);const [history,setHistory]=useState([]);const [result,setResult]=useState(()=>simulate(profiles.stable));const canvas=useRef(null)
  const run=(key=scenario,custom=null)=>{const profile=custom||profiles[key];const data=simulate(profile);setScenario(key);setResult(data);const name=custom?'Custom link':profile.name;const bw=custom?`${(custom.bw/1000).toFixed(1)} Mbps`:key==='stable'?'5 Mbps':key==='drop'?'5 → 0.7 Mbps':key==='recovery'?'0.7 → 3 Mbps':'3.2 Mbps';setHistory(items=>[{name,bw,delay:`${profile.delay} ms`,loss:`${profile.loss}%`,avg:Math.round(data.average),switches:data.switches,stalls:data.stalls},...items].slice(0,6))}
  useEffect(()=>{if(!active)return;const frame=requestAnimationFrame(()=>{const element=canvas.current;if(!element)return;const rect=element.getBoundingClientRect();if(!rect.width)return;const dpr=window.devicePixelRatio||1;element.width=rect.width*dpr;element.height=340*dpr;const ctx=element.getContext('2d');ctx.scale(dpr,dpr);const width=rect.width,top=8,left=34,plotW=width-38,plotH=310;ctx.clearRect(0,0,width,340);ctx.font='10px DM Mono, monospace';ctx.fillStyle=getComputedStyle(document.documentElement).getPropertyValue('--faint');ctx.strokeStyle=getComputedStyle(document.documentElement).getPropertyValue('--line');for(let i=0;i<=3;i++){const y=top+plotH*i/3;ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(width-4,y);ctx.stroke();ctx.fillText(`${Math.round(6*(1-i/3))}M`,0,y+3)}for(const [key,color] of [['available','--muted'],['bitrate','--text']]){ctx.beginPath();result.history.forEach((point,index)=>{const x=left+plotW*point.time/60,y=top+plotH*(1-point[key]/6000);index?ctx.lineTo(x,y):ctx.moveTo(x,y)});ctx.strokeStyle=getComputedStyle(document.documentElement).getPropertyValue(color);ctx.lineWidth=key==='bitrate'?2:1.25;ctx.stroke()}});return()=>cancelAnimationFrame(frame)},[result,active])
  const profile=profiles[scenario]||profiles.stable;const custom={name:'Custom',delay:+delay,loss:+loss,bandwidth:()=>+bandwidth}
  return <section className="view on"><div className="page-h"><div className="eyebrow" style={{marginBottom:14}}>Engineering</div><h1>Network Lab</h1><p>Simulated Mininet scenarios and how the player adapts to each one.</p></div>
    <div className="lab"><div><div className="insp-h"><span>Scenarios</span></div><div style={{marginBottom:40}}>{Object.entries(profiles).map(([key,item],index)=><button key={key} className={`scn ${scenario===key?'on':''}`} onClick={()=>run(key)}><em>{String(index+1).padStart(2,'0')}</em><div><b>{item.name}</b><span>{key==='stable'?'5 Mbps, low delay':key==='drop'?'5 Mbps to 700 Kbps':key==='recovery'?'700 Kbps to 3 Mbps':'Controlled delay and packet loss'}</span></div></button>)}</div>
      <div className="insp-h"><span>Custom link</span></div><Slider label="Bandwidth" value={bandwidth} min={300} max={8000} step={100} display={`${(bandwidth/1000).toFixed(1)} Mbps`} onChange={setBandwidth}/><Slider label="Delay" value={delay} min={0} max={500} step={10} display={`${delay} ms`} onChange={setDelay}/><Slider label="Packet loss" value={loss} min={0} max={10} step={.5} display={`${loss} %`} onChange={setLoss}/><button className="btn primary" style={{width:'100%',marginBottom:40}} onClick={()=>run('custom',custom)}>Run</button>
      <div className="insp-h"><span>Mininet</span></div><pre>{`net = Mininet(link=TCLink)\nsrv = net.addHost('server')\ncli = net.addHost('viewer')\nnet.addLink(srv, cli,\n    bw=${(custom.bandwidth()/1000).toFixed(1)},\n    delay='${profile.delay}ms',\n    loss=${profile.loss})\n# profile: ${profile.name}`}</pre></div>
      <div><div className="insp-h"><span>{scenario==='custom'?'Custom link':profile.name}</span><button className="btn sm" onClick={()=>run()}><Icon name="refresh"/>Run again</button></div><canvas ref={canvas} height="340"/><div className="legend"><span><i style={{background:'var(--muted)'}}/>Available bandwidth</span><span><i style={{background:'var(--text)',height:3}}/>Selected bitrate</span><span><i style={{background:'var(--warn)',height:8}}/>Stall</span></div>
        <div className="res"><Metric label="Average bitrate" value={`${Math.round(result.average)} kbps`}/><Metric label="Time at 720p" value={`${result.top.toFixed(0)}%`}/><Metric label="Quality switches" value={result.switches}/><Metric label="Buffering events" value={result.stalls}/></div><h2 className="sec" style={{marginTop:48}}>Run history</h2><div className="table-wrap"><table><thead><tr><th>Scenario</th><th>Bandwidth</th><th>Delay</th><th>Loss</th><th>Avg kbps</th><th>Switches</th><th>Stalls</th></tr></thead><tbody>{history.map((item,index)=><tr key={`${item.name}-${index}`}><td>{item.name}</td><td className="m">{item.bw}</td><td className="m">{item.delay}</td><td className="m">{item.loss}</td><td className="m">{item.avg}</td><td className="m">{item.switches}</td><td className="m">{item.stalls}</td></tr>)}</tbody></table></div></div></div>
  </section>
}
function Slider({label,value,min,max,step,display,onChange}) { return <div className="slide"><label>{label}<b>{display}</b></label><input type="range" min={min} max={max} step={step} value={value} onChange={e=>onChange(+e.target.value)}/></div> }
function Metric({label,value}) { return <div><label>{label}</label><b>{value}</b></div> }

function WatchView({ videoIndex, openWatch, go, toast, active }) {
  const video=videos[videoIndex]||videos[0];const [profileKey,setProfileKey]=useState('drop');const [stats,setStats]=useState({time:0,buffer:6,quality:1,estimate:1400,switches:0,stalls:0,logs:[]});const [playing,setPlaying]=useState(true);const canvas=useRef(null)
  useEffect(()=>{if(!active||!playing)return;const timer=setInterval(()=>setStats(s=>{if(s.time>=60)return s;const available=profiles[profileKey].bandwidth(s.time)*(1+(Math.random()-.5)*.12);const estimate=s.estimate*.72+available*.28;const ratio=estimate/qualities[s.quality].bitrate;const buffer=Math.max(0,Math.min(30,s.buffer+.25*(ratio-1)));let quality=s.quality,switches=s.switches;const logs=s.logs.slice();if(buffer===0)logs.unshift({time:s.time,text:`Buffering event #${s.stalls+1}`,type:'stall'});if(s.time%4<.3){let target=0;qualities.forEach((q,i)=>{if(q.bitrate<=estimate*.85)target=i});if(target<quality){quality--;switches++;logs.unshift({time:s.time,text:`Down to ${qualities[quality].name}  est. ${Math.round(estimate)} kbps`,type:'down'})}else if(target>quality&&buffer>10){quality++;switches++;logs.unshift({time:s.time,text:`Up to ${qualities[quality].name}  est. ${Math.round(estimate)} kbps`,type:'up'})}}return {time:s.time+.25,buffer,quality,estimate,switches,stalls:s.stalls+(buffer===0?1:0),logs:logs.slice(0,30)}}),250);return()=>clearInterval(timer)},[active,playing,profileKey])
  const q=qualities[stats.quality]
  useEffect(()=>{if(!active)return;const frame=requestAnimationFrame(()=>{const el=canvas.current;if(!el)return;const rect=el.getBoundingClientRect();if(!rect.width)return;const dpr=window.devicePixelRatio||1;el.width=rect.width*dpr;el.height=160*dpr;const ctx=el.getContext('2d');ctx.scale(dpr,dpr);ctx.clearRect(0,0,rect.width,160);ctx.strokeStyle=getComputedStyle(document.documentElement).getPropertyValue('--line');for(let i=0;i<4;i++){const y=8+i*42;ctx.beginPath();ctx.moveTo(34,y);ctx.lineTo(rect.width-4,y);ctx.stroke()}});return()=>cancelAnimationFrame(frame)},[stats,active])
  return <section className="view on"><div className="watch"><div><div className="player"><div className="scene"><Thumbnail video={video} bare/></div><div className="hud"><b>dash.js</b><br/>quality&nbsp;&nbsp; {q.name}<br/>bw est.&nbsp;&nbsp; {Math.round(stats.estimate)} kbps<br/>buffer&nbsp;&nbsp;&nbsp; {stats.buffer.toFixed(1)} s<br/>switches&nbsp; {stats.switches} &nbsp; stalls {stats.stalls}</div>{stats.buffer<.1&&<div className="stall on"><div><div className="spin"/>Buffering</div></div>}<div className="ctrl"><div className="seek"><div className="buf" style={{width:`${Math.min(100,32+stats.buffer*2.2)}%`}}/><div className="pos" style={{width:`${2+stats.time/60*30}%`}}/></div><div className="bar"><button onClick={()=>setPlaying(v=>!v)} aria-label={playing?'Pause':'Play'}><Icon name="play" filled/></button><Icon name="vol"/><span className="mono">{Math.floor(stats.time/60)}:{String(Math.floor(stats.time%60)).padStart(2,'0')} / 8:24</span><span className="sp"/><span className="qbadge">Auto {q.name}</span><Icon name="settings"/><Icon name="full"/></div></div></div>
      <div className="title">{video.title}</div><div className="vrow"><ChannelAvatar channel={video.channel}/><div><b style={{fontWeight:500}}>{channels[video.channel].name}</b><div style={{color:'var(--muted)',fontSize:12.5}}>{(12+videoIndex*7)}.4K subscribers</div></div><button className="btn primary sm" onClick={()=>toast('Subscribed')}>Subscribe</button><span style={{flex:1}}/><button className="btn" onClick={()=>toast('Liked')}><Icon name="thumb"/>Like</button><button className="btn" onClick={()=>toast('Link copied')}><Icon name="share"/>Share</button></div>
      <div className="desc"><b>{video.views} views · {video.age}</b><br/>Streamed over MPEG-DASH. The player fetches segments adaptively; the panel on the right shows how it reacts to network conditions.<div className="tags"><span>MPEG-DASH</span><span>manifest.mpd</span><span>4 s segments</span><span>H.264 / AAC</span></div></div><h2 className="sec" style={{marginTop:36}}>Up next <small>Recommendation engine placeholder</small></h2>{videos.map((item,index)=>index!==videoIndex&&<div className="upnext" key={item.title} onClick={()=>openWatch(index)}><Thumbnail video={item}/><div><h5>{item.title}</h5><p>{channels[item.channel].name}<br/>{item.views} views · {item.age}</p></div></div>)}</div>
      <aside><div className="insp-s"><div className="insp-h"><span>Playback</span><span className="liv"><i/>Monitoring</span></div><dl className="kv"><div><dt>Quality</dt><dd className="big">{q.name}</dd></div><div><dt>Bandwidth estimate</dt><dd>{Math.round(stats.estimate)} kbps</dd></div><div><dt>Buffer level</dt><dd>{stats.buffer.toFixed(1)} s</dd></div><div><dt>Quality switches</dt><dd>{stats.switches}</dd></div><div><dt>Buffering events</dt><dd>{stats.stalls}</dd></div></dl><div className="seg">{qualities.map((quality,index)=><div key={quality.name} className={`sg ${index===stats.quality?'on':''}`}>{quality.name}<small>{quality.bitrate} kbps</small></div>)}</div></div>
      <div className="insp-s"><div className="insp-h"><span>Throughput</span></div><canvas ref={canvas} height="160"/><div className="legend"><span><i style={{background:'var(--muted)'}}/>Bandwidth</span><span><i style={{background:'var(--text)',height:3}}/>Bitrate</span><span><i style={{background:'var(--warn)',height:8}}/>Stall</span></div></div>
      <div className="insp-s"><div className="insp-h"><span>Network profile</span></div><select className="sel" value={profileKey} onChange={e=>{setProfileKey(e.target.value);setStats({time:0,buffer:6,quality:1,estimate:1400,switches:0,stalls:0,logs:[]})}}><option value="stable">Stable: 5 Mbps, low delay</option><option value="drop">Bandwidth drop: 5 Mbps to 700 Kbps</option><option value="recovery">Recovery: 700 Kbps to 3 Mbps</option><option value="lossy">Delay and packet loss</option></select><div style={{display:'flex',gap:8,marginTop:12}}><button className="btn sm" onClick={()=>setStats({time:0,buffer:6,quality:1,estimate:1400,switches:0,stalls:0,logs:[]})}><Icon name="refresh"/>Restart</button><button className="btn sm" onClick={()=>go('lab')}>Open Network Lab</button></div></div>
      <div className="insp-s"><div className="insp-h"><span>Events</span></div><div className="log">{stats.logs.length?stats.logs.map((item,index)=><div key={index} className={item.type}><b>{item.time.toFixed(1).padStart(4,'0')}s</b>{item.text}</div>):'Waiting for events'}</div></div></aside>
    </div></section>
}

export default function App() {
  const [view,setView]=useState('home');const [videoIndex,setVideoIndex]=useState(0);const [authMode,setAuthMode]=useState(null);const [session,setSession]=useState(loadSession);const [theme,setTheme]=useState('dark');const [query,setQuery]=useState('');const [toastText,setToastText]=useState('');const [sidebarOpen,setSidebarOpen]=useState(false);const toastTimer=useRef(null)
  const toast=message=>{setToastText(message);clearTimeout(toastTimer.current);toastTimer.current=setTimeout(()=>setToastText(''),1800)}
  const go=target=>{setView(target);setSidebarOpen(false);document.querySelector('.top')?.classList.remove('searching');window.scrollTo({top:0,behavior:'smooth'})}
  const openWatch=index=>{setVideoIndex(index);go('watch')}
  useEffect(()=>{document.documentElement.dataset.theme=theme;document.body.classList.toggle('mini',sidebarOpen&&window.innerWidth>900);return()=>clearTimeout(toastTimer.current)},[theme,sidebarOpen])
  useEffect(()=>{const key=e=>{if(e.key==='Escape')setAuthMode(null);if(e.key==='/'&&!['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName)){e.preventDefault();document.querySelector('.search input')?.focus()}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[])
  return <><Header go={go} toggleMenu={()=>setSidebarOpen(v=>!v)} toggleTheme={()=>setTheme(v=>v==='dark'?'light':'dark')} openAuth={setAuthMode} session={session} onSignOut={()=>{clearSession();setSession(null);toast('Signed out')}} query={query} setQuery={setQuery} onSearch={()=>{go('home')}}/><Sidebar view={view} go={go} toast={toast} open={sidebarOpen&&window.innerWidth<=900}/>
    <main><div className={`view ${view==='home'?'on':''}`} hidden={view!=='home'}><HomeView go={go} openWatch={openWatch} toast={toast} query={query}/></div><div className={`view ${view==='watch'?'on':''}`} hidden={view!=='watch'}><WatchView active={view==='watch'} videoIndex={videoIndex} openWatch={openWatch} go={go} toast={toast}/></div><div className={`view ${view==='studio'?'on':''}`} hidden={view!=='studio'}><StudioView active={view==='studio'} session={session} toast={toast} openWatch={openWatch} requestAuth={()=>setAuthMode('in')}/></div><div className={`view ${view==='lab'?'on':''}`} hidden={view!=='lab'}><NetworkLabView active={view==='lab'} toast={toast}/></div></main>
    {authMode&&<AuthDialog mode={authMode} setMode={setAuthMode} close={()=>setAuthMode(null)} onAuthenticated={result=>{setSession(result);setAuthMode(null);toast(`Welcome, ${result.user.display_name}`)}}/>}
    <nav className="bnav" aria-label="Primary"><button className={view==='home'?'on':''} onClick={()=>go('home')}><Icon name="home"/><span>Home</span></button><button onClick={()=>toast('Live streaming: optional extension')}><Icon name="live"/><span>Live</span></button><button onClick={()=>go('studio')} aria-label="Create"><span className="cb"><Icon name="plus"/></span></button><button className={view==='lab'?'on':''} onClick={()=>go('lab')}><Icon name="flask"/><span>Lab</span></button><button onClick={()=>setAuthMode('in')}><Icon name="user"/><span>You</span></button></nav>
    <div className={`toast ${toastText?'on':''}`}>{toastText}</div>
  </>
}
