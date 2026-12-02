import { useState } from 'react'
import { Link, NavLink, Route, Routes } from 'react-router-dom'
import { Activity, Bell, ChevronDown, Compass, Film, FlaskConical, Home as HomeIcon, Menu, Moon, Search, Sun, Upload, Video } from 'lucide-react'

const videos = [
  { title: 'Into the blue', creator: 'Mira Sol', category: 'Nature', duration: '08:42', colors: ['#66a4bd', '#163b55'], mark: '01' },
  { title: 'A city in motion', creator: 'Frame by Frame', category: 'Documentary', duration: '12:16', colors: ['#dfa768', '#643a35'], mark: '02' },
  { title: 'Soft focus', creator: 'Jules Park', category: 'Art & design', duration: '06:38', colors: ['#a6ad83', '#424a3d'], mark: '03' },
  { title: 'The long way home', creator: 'Northbound', category: 'Travel', duration: '18:04', colors: ['#c58365', '#442b38'], mark: '04' },
  { title: 'Small worlds', creator: 'Mira Sol', category: 'Nature', duration: '09:51', colors: ['#c8a763', '#424936'], mark: '05' },
  { title: 'Between stations', creator: 'Theo North', category: 'Documentary', duration: '14:22', colors: ['#8c9ca9', '#374454'], mark: '06' },
]
const categories = ['All', 'Nature', 'Documentary', 'Travel', 'Art & design']

function Shell({ children, theme, setTheme }) {
  const [compact, setCompact] = useState(false)
  const navItems = [
    [HomeIcon, 'Home', '/', true], [Compass, 'For you', '#', false], [Activity, 'Live', '#', false],
    [Film, 'Clips', '#', false], [FlaskConical, 'Network Lab', '/lab', true],
  ]
  return <div className={`app-shell ${compact ? 'compact' : ''}`}>
    <header className="topbar">
      <div className="brand-area"><button className="icon-button menu-button" onClick={() => setCompact(!compact)} aria-label="Toggle sidebar"><Menu /></button><Link className="brand" to="/"><span className="brand-mark"><i /></span><span>see<span className="brand-muted">through</span></span></Link></div>
      <label className="search"><Search size={17} /><input placeholder="Search videos" aria-label="Search videos" /><kbd>/</kbd></label>
      <div className="top-actions"><button className="icon-button theme-button" aria-label="Toggle theme" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? <Sun /> : <Moon />}</button><button className="icon-button" aria-label="Notifications"><Bell /></button><button className="avatar" aria-label="Open account">F</button></div>
    </header>
    <aside className="sidebar"><nav className="nav-group">{navItems.map(([Icon, label, to, enabled]) => enabled ? <NavLink key={label} to={to} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}><Icon size={18} /><span>{label}</span>{label === 'Network Lab' && <span className="nav-new">NEW</span>}</NavLink> : <div key={label} className="nav-item disabled"><Icon size={18} /><span>{label}</span><small>soon</small></div>)}</nav><div className="sidebar-rule" /><div className="sidebar-heading">YOUR SPACE</div><NavLink to="/studio" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}><Video size={18} /><span>Studio</span></NavLink><div className="sidebar-bottom"><div className="plan-card"><span className="plan-dot" />Every frame, in focus.<p>Adaptive video, made visible.</p></div><span className="sidebar-version">SEETHROUGH <span>·</span> 0.1</span></div></aside>
    <main className="main-content">{children}</main>
    <nav className="bottom-nav"><NavLink to="/"><Home size={19}/><span>Home</span></NavLink><NavLink to="/lab"><FlaskConical size={19}/><span>Lab</span></NavLink><NavLink to="/studio"><Upload size={19}/><span>Studio</span></NavLink></nav>
  </div>
}

function Poster({ video, featured = false }) {
  return <div className={`poster ${featured ? 'poster-featured' : ''}`} style={{ '--poster-a': video.colors[0], '--poster-b': video.colors[1] }}><div className="poster-grain"/><span className="poster-mark">ST<span> / </span>{video.mark}</span><div className="poster-orb"/><span className="poster-play"><span>▶</span></span><span className="poster-duration">{video.duration}</span></div>
}

function Home() {
  const [category, setCategory] = useState('All')
  const filtered = category === 'All' ? videos : videos.filter(v => v.category === category)
  return <div className="home-page">
    <section className="hero"><Poster video={videos[0]} featured /><div className="hero-copy"><div className="eyebrow"><span className="live-dot"/> FEATURED FILM <span className="eyebrow-line"/> 08 MIN</div><h1>See the world<br/>in <em>every detail.</em></h1><p>Independent films, beautifully streamed. Find a new perspective and see every moment as it was meant to be seen.</p><div className="hero-meta"><button className="button button-primary" onClick={() => {}}>Explore films <span>↗</span></button><span>Curated for you <i>·</i> Updated today</span></div></div><div className="hero-index mono">01 <i>/</i> 06</div></section>
    <section className="catalog"><div className="section-heading"><div><div className="eyebrow">THE COLLECTION <span className="eyebrow-line"/></div><h2>Find your next <em>frame.</em></h2></div><button className="sort-button">Recently added <ChevronDown size={15}/></button></div><div className="category-row">{categories.map(c=><button key={c} className={`category-chip ${category===c?'selected':''}`} onClick={()=>setCategory(c)}>{c}</button>)}</div><div className="video-grid">{filtered.map((v,i)=><article className="video-card" key={v.title}><Poster video={v}/><div className="video-info"><div><h3>{v.title}</h3><p>{v.creator}</p></div><span className="video-quality">{i % 2 ? '4K' : 'HD'}</span></div><div className="video-submeta"><span>{v.category}</span><span className="meta-dot"/><span>{v.duration}</span><span className="adaptive-label"><Activity size={12}/> ADAPTIVE</span></div></article>)}</div></section>
    <footer className="home-footer"><span>SHOWING <b>{filtered.length.toString().padStart(2, '0')}</b> FILMS</span><span>CRAFTED FOR THE WAY YOU WATCH <i>✳</i></span></footer>
  </div>
}

function Placeholder({ title, label, description }) {
  return <section className="placeholder-page"><div className="eyebrow">{label} <span className="eyebrow-line"/></div><h1>{title}</h1><p>{description}</p><div className="placeholder-card"><span className="placeholder-orb"/><Activity size={20}/><span>This view is ready for the next build step.</span></div></section>
}

export default function App() {
  const [theme, setTheme] = useState('dark')
  return <div data-theme={theme}><Shell theme={theme} setTheme={setTheme}><Routes><Route path="/" element={<Home/>}/><Route path="/studio" element={<Placeholder label="CREATOR SPACE" title="Make something worth watching." description="Your library, uploads, and processing status will live here."/>}/><Route path="/lab" element={<Placeholder label="PLAYBACK RESEARCH" title="The network, made visible." description="Explore how real network conditions shape adaptive playback."/>}/><Route path="*" element={<Placeholder label="COMING UP" title="A new view is on its way." description="Choose Home, Studio, or Network Lab from the navigation."/>}/></Routes></Shell></div>
}
