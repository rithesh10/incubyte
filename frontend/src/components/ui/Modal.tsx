import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";

interface ModalProps { title: string; children: ReactNode; onClose: () => void; }

export function Modal({ title, children, onClose }: ModalProps) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="modal-card" role="dialog" aria-modal="true" aria-label={title}>
      <button className="modal-close" aria-label="Close dialog" onClick={onClose}><X size={18} /></button>
      {children}
    </section>
  </div>;
}
