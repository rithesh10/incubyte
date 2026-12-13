import { CalendarDays, MapPin, Ticket, XCircle } from "lucide-react";
import type { Booking, EventItem } from "../../types";

interface BookingCardProps { booking: Booking; event?: EventItem; onCancel: () => void; }
const money = (value: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);

export function BookingCard({ booking, event, onCancel }: BookingCardProps) {
  const canCancel = booking.status === "confirmed" && (!event || new Date(event.dateAndTime) > new Date());
  return <article className="booking-card">
    <div className="booking-ticket-icon"><Ticket size={24} /></div>
    <div className="booking-details"><span className={`status-pill ${booking.status}`}>{booking.status}</span><h2>{event?.name || "Event details unavailable"}</h2>
      <div className="booking-meta">{event && <><span><MapPin size={14} />{event.venue}</span><span><CalendarDays size={14} />{new Date(event.dateAndTime).toLocaleDateString(undefined, { dateStyle: "medium" })}</span></>}<span>{booking.tickets} {booking.tickets === 1 ? "ticket" : "tickets"}</span></div>
    </div>
    <div className="booking-price"><span>Total paid</span><strong>{money(booking.totalPrice)}</strong><small>Ref. {booking._id.slice(-8).toUpperCase()}</small></div>
    {canCancel && <button className="cancel-booking" onClick={onCancel}><XCircle size={15} /> Cancel booking</button>}
  </article>;
}
