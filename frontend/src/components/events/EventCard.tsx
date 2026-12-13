import { ArrowUpRight, MapPin, Plus, Ticket, Trash2, Pencil } from "lucide-react";
import type { EventItem } from "../../types";

interface EventCardProps {
  event: EventItem;
  index: number;
  isAdmin: boolean;
  onBook: () => void;
  onEdit: () => void;
  onAddSeats: () => void;
  onDelete: () => void;
}

const palettes = ["poster-coral", "poster-blue", "poster-yellow", "poster-lilac"];
const dateParts = (value: string) => {
  const date = new Date(value);
  return { day: new Intl.DateTimeFormat(undefined, { day: "2-digit" }).format(date), month: new Intl.DateTimeFormat(undefined, { month: "short" }).format(date).toUpperCase(), full: new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(date) };
};
const price = (value: number) => value === 0 ? "Free" : new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);

export function EventCard({ event, index, isAdmin, onBook, onEdit, onAddSeats, onDelete }: EventCardProps) {
  const date = dateParts(event.dateAndTime);
  const palette = palettes[index % palettes.length];
  return <article className="event-card">
    <div className={`event-poster ${palette}`}>
      <div className="poster-topline"><span>{event.category}</span><span>{event.eventCode}</span></div>
      <span className="poster-number">{date.day}</span>
      <div className="poster-shape shape-one" /><div className="poster-shape shape-two" /><div className="poster-shape shape-three" />
      <span className="poster-event-name">{event.name}</span>
      <span className="poster-bottomline"><span>{date.month} · {date.day}</span><span>GATHER / LIVE</span></span>
      <span className="halftone" aria-hidden="true" />
      <span className="date-sticker"><strong>{date.day}</strong><small>{date.month}</small></span>
    </div>
    <div className="event-card-body">
      <div className="event-card-title-row"><div><p className="event-category">{event.category} <span>·</span> {date.full}</p><h3>{event.name}</h3></div><span className="event-price">{price(event.ticketPrice)}<small> / ticket</small></span></div>
      <div className="event-meta"><span><MapPin size={14} />{event.venue}</span><span><Ticket size={14} />{event.seatsAvailable} left</span></div>
      <div className="event-card-actions">
        {isAdmin && <div className="admin-card-actions"><button className="mini-action" title="Edit event" aria-label={`Edit ${event.name}`} onClick={onEdit}><Pencil size={15} /></button><button className="mini-action" title="Add seats" aria-label={`Add seats to ${event.name}`} onClick={onAddSeats}><Plus size={16} /></button><button className="mini-action danger" title="Delete event" aria-label={`Delete ${event.name}`} onClick={onDelete}><Trash2 size={15} /></button></div>}
        <button className="book-button" onClick={onBook} disabled={event.seatsAvailable < 1}>{event.seatsAvailable < 1 ? "Sold out" : "Get tickets"}<ArrowUpRight size={16} /></button>
      </div>
    </div>
  </article>;
}
