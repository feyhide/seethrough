import { useNavigate, useLocation } from "react-router-dom";
import Icon from "../ui/Icon.jsx";
import { ChannelAvatar } from "../ui/Brand.jsx";
import { channels } from "../../data/catalog.js";

export default function Sidebar({ toast, session }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const active = pathname.startsWith("/watch") ? "/" : pathname;

  function item(
    icon,
    label,
    route,
    keep = false,
    soon = false,
    requiresAuth = false,
  ) {
    const handleClick = () => {
      if (requiresAuth && !session) {
        toast("Sign in to access Studio");
        return;
      }
      if (route) navigate(route);
      else toast(`${label}: coming soon`);
    };
    return (
      <button
        key={label}
        className={`nav ${keep ? "keep" : ""} ${active === route ? "active" : ""}`}
        onClick={handleClick}
      >
        <Icon name={icon} />
        <span className="lbl">{label}</span>
        {soon && <span className="soon">soon</span>}
      </button>
    );
  }

  return (
    <aside className="side">
      <div className="grp">
        {item("home", "Home", "/", true)}
        {item("clips", "Clips", null, false, true)}
        {item("live", "Live", null, true, true)}
        {item("spark", "For you", null, false, true)}
      </div>
      <div className="grp">
        <h6>Create</h6>
        {item("upload", "Studio", "/studio", true, false, true)}
        {item("chart", "Analytics", null, false, true)}
      </div>
      <div className="grp">
        <h6>Engineering</h6>
        {item("flask", "Network Lab", "/lab", true)}
      </div>
      <div className="grp">
        <h6>Subscriptions</h6>
        {channels.map((channel, index) => (
          <button
            key={channel.name}
            className="nav chan"
            onClick={() => toast(`${channel.name} channel`)}
          >
            <ChannelAvatar channel={index} />
            <span className="lbl">{channel.name}</span>
            {channel.live && <span className="live" />}
          </button>
        ))}
      </div>
      <div className="grp">
        <h6>Library</h6>
        {item("history", "History", "/history", true, false, true)}
        {item("clock", "Watch later", null)}
        {item("thumb", "Liked videos", null)}
      </div>
      <div className="side-foot">
        <a href="#about">About</a> &nbsp;<a href="#docs">Docs</a> &nbsp;
        <a href="#terms">Terms</a> &nbsp;<a href="#privacy">Privacy</a>
        <span>
          © 2026 seethrough
          <br />
          CY4049 / Fall 2026
        </span>
      </div>
    </aside>
  );
}
