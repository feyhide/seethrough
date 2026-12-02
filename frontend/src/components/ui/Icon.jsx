const paths = {
  home: <path d="M3 10.5L12 3l9 7.5V20a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z" />,
  clips: <><rect x="6.5" y="2.5" width="11" height="19" rx="3" /><path d="M11 9.5l3 2.5-3 2.5z" /></>,
  live: <><circle cx="12" cy="12" r="2" /><path d="M7.8 7.8a6 6 0 000 8.4M16.2 7.8a6 6 0 010 8.4M5 5a10 10 0 000 14M19 5a10 10 0 010 14" /></>,
  spark: <path d="M12 3l2.4 5.6L20 11l-5.6 2.4L12 19l-2.4-5.6L4 11l5.6-2.4z" />,
  upload: <path d="M12 16V4M7 9l5-5 5 5M4 20h16" />,
  chart: <path d="M4 20V10M10 20V4M16 20v-7M2 20h20" />,
  flask: <path d="M9 3h6M10 3v6L4.5 19a1.5 1.5 0 001.3 2.2h12.4a1.5 1.5 0 001.3-2.2L14 9V3M7.5 15h9" />,
  history: <path d="M3 12a9 9 0 109-9 9 9 0 00-6.4 2.6L3 8M3 3v5h5M12 7v5l3 2" />,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  thumb: <path d="M7 11v9H3v-9zM7 11l4-8c2 0 3 1 3 3v3h5.5a2 2 0 012 2.3l-1.3 7a2 2 0 01-2 1.7H7" />,
  search: <><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></>,
  bell: <path d="M18 8a6 6 0 10-12 0c0 7-3 8-3 8h18s-3-1-3-8M13.7 20a2 2 0 01-3.4 0" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  moon: <path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z" />,
  play: <path d="M7 4.5v15l12.5-7.5z" />,
  vol: <path d="M11 5L6 9H3v6h3l5 4zM15.5 8.5a5 5 0 010 7" />,
  settings: <><path d="M4 7h16M4 17h16" /><circle cx="9" cy="7" r="2.2" /><circle cx="15" cy="17" r="2.2" /></>,
  full: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />,
  share: <path d="M4 12v7a1 1 0 001 1h14a1 1 0 001-1v-7M16 6l-4-4-4 4M12 2v13" />,
  plus: <path d="M12 5v14M5 12h14" />,
  refresh: <path d="M20 11a8 8 0 00-14.5-4M4 4v4h4M4 13a8 8 0 0014.5 4M20 20v-4h-4" />,
  back: <path d="M19 12H5M12 19l-7-7 7-7" />,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 4-7 8-7s8 3 8 7" /></>,
}

export default function Icon({ name, filled = false, className = '' }) {
  return <svg className={`i ${filled ? 'f' : ''} ${className}`} viewBox="0 0 24 24" aria-hidden="true">{paths[name]}</svg>
}
