import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Icon from '../ui/Icon.jsx'
import { Logo } from '../ui/Brand.jsx'

export default function Header({ openAuth, session, onSignOut, onThemeToggle, query, setQuery }) {
  const [searching, setSearching] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const searchRef = useRef(null)
  const navigate = useNavigate()

  useEffect(() => {
    if (searching) searchRef.current?.focus()
  }, [searching])

  function submitSearch(event) {
    event.preventDefault()
    navigate('/')
  }

  return <header className={`top ${searching ? 'searching' : ''}`}>
    <div className="top-l">
      <button className="icon-btn" onClick={() => document.body.classList.toggle('mini')} aria-label="Toggle sidebar"><Icon name="menu" /></button>
      <Logo />
    </div>
    <form className="search" onSubmit={submitSearch}>
      <button type="button" className="icon-btn m-only" onClick={() => setSearching(false)} aria-label="Close search"><Icon name="back" /></button>
      <div className="sbox"><Icon name="search" /><input ref={searchRef} value={query} onChange={event => setQuery(event.target.value)} placeholder="Search videos and creators" aria-label="Search" /><kbd>/</kbd></div>
    </form>
    <div className="top-r">
      <button className="icon-btn m-only" onClick={() => setSearching(true)} aria-label="Search"><Icon name="search" /></button>
      <button className="btn hide-m" onClick={() => navigate('/studio')}><Icon name="plus" />Upload</button>
      <button className="icon-btn" onClick={onThemeToggle} aria-label="Toggle theme"><Icon name="moon" /></button>
      <button className="icon-btn badge-dot" aria-label="Notifications"><Icon name="bell" /></button>
      <button className="avatar" onClick={() => session ? setAccountOpen(value => !value) : openAuth('in')} title={session?.user?.display_name || 'Account'}>
        {session?.user?.display_name?.[0]?.toUpperCase() || 'F'}
      </button>
      {session && accountOpen && <div className="account-menu"><b>{session.user.display_name}</b><span>{session.user.email}</span><button onClick={() => { setAccountOpen(false); onSignOut() }}>Sign out</button></div>}
    </div>
  </header>
}
