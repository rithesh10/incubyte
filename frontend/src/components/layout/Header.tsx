import { LogIn, LogOut, Ticket, UserRound } from "lucide-react";
import type { User } from "../../types";

interface HeaderProps {
  user: User | null;
  activeView: "discover" | "tickets";
  onView: (view: "discover" | "tickets") => void;
  onAuth: () => void;
  onLogout: () => void;
  onCreateEvent: () => void;
}

export function Header({ user, activeView, onView, onAuth, onLogout, onCreateEvent }: HeaderProps) {
  return <header className="site-header" id="top">
    <div className="shell header-inner">
      <button className="wordmark" onClick={() => onView("discover")} aria-label="Gather home">gather<span>.</span><i>tickets for going out</i></button>
      <nav className="main-nav" aria-label="Main navigation">
        <button className={activeView === "discover" ? "nav-link active" : "nav-link"} onClick={() => onView("discover")}>Discover</button>
        <button className={activeView === "tickets" ? "nav-link active" : "nav-link"} onClick={() => onView("tickets")}><Ticket size={15} /> My tickets</button>
      </nav>
      <div className="header-actions">
        {user?.role === "admin" && <button className="admin-link" onClick={onCreateEvent}>Add event <span>+</span></button>}
        {user ? <div className="account-menu"><span className="account-avatar"><UserRound size={16} /></span><span className="account-name">{user.name}</span><button className="icon-button logout-button" aria-label="Sign out" title="Sign out" onClick={onLogout}><LogOut size={17} /></button></div> : <button className="sign-in-button" onClick={onAuth}><LogIn size={16} /> Sign in</button>}
      </div>
    </div>
  </header>;
}
