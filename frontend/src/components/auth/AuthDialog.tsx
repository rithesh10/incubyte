import { useState, type FormEvent } from "react";
import { ArrowRight, Ticket } from "lucide-react";
import { Modal } from "../ui/Modal";

type AuthValues = { name?: string; email: string; password: string };
interface AuthDialogProps {
  busy: boolean;
  error: string;
  onClose: () => void;
  onSubmit: (mode: "login" | "register", values: AuthValues) => void;
}

export function AuthDialog({ busy, error, onClose, onSubmit }: AuthDialogProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit(mode, { ...(mode === "register" ? { name } : {}), email, password });
  }

  return <Modal title={mode === "login" ? "Sign in" : "Create account"} onClose={onClose}>
    <div className="dialog-brand"><span><Ticket size={18} /></span><b>gather.</b></div>
    <p className="dialog-kicker">{mode === "login" ? "Welcome back" : "Join Gather"}</p>
    <h2 className="dialog-title">{mode === "login" ? "Good to see you." : "Let’s make plans."}</h2>
    <p className="dialog-subtitle">{mode === "login" ? "Sign in to book and manage your tickets." : "Create an account to book your next event."}</p>
    <form className="dialog-form" onSubmit={submit}>
      {mode === "register" && <label className="form-field"><span>Name</span><input autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} required /></label>}
      <label className="form-field"><span>Email</span><input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
      <label className="form-field"><span>Password</span><input type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={(event) => setPassword(event.target.value)} required minLength={mode === "register" ? 8 : undefined} /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button button-red button-full" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}<ArrowRight size={16} /></button>
    </form>
    <p className="auth-switch">{mode === "login" ? "New to Gather?" : "Already have an account?"}<button onClick={() => setMode(mode === "login" ? "register" : "login")}>{mode === "login" ? "Create account" : "Sign in"}</button></p>
  </Modal>;
}
