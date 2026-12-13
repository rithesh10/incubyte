import { useState, type FormEvent } from "react";
import { ArrowRight } from "lucide-react";
import type { EventItem } from "../../types";
import { Modal } from "../ui/Modal";

type EventFormData = Omit<EventItem, "_id">;
interface EventFormDialogProps {
  event: EventItem | null;
  busy: boolean;
  error: string;
  onClose: () => void;
  onSubmit: (data: EventFormData) => void;
}
const localDateTimeInput = (date: Date) => {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
};
const inputDate = (value?: string) => value ? localDateTimeInput(new Date(value)) : "";

export function EventFormDialog({ event, busy, error, onClose, onSubmit }: EventFormDialogProps) {
  const [form, setForm] = useState({
    eventCode: event?.eventCode || "", name: event?.name || "", venue: event?.venue || "",
    category: event?.category || "Music", dateAndTime: inputDate(event?.dateAndTime),
    ticketPrice: String(event?.ticketPrice ?? ""), seatsAvailable: String(event?.seatsAvailable ?? ""),
  });
  const [dateError, setDateError] = useState("");
  const earliestDateTime = new Date();
  earliestDateTime.setMinutes(earliestDateTime.getMinutes() + 1, 0, 0);
  const minimumDateTime = localDateTimeInput(earliestDateTime);
  function change(field: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
    if (field === "dateAndTime") {
      const selectedTime = new Date(value).getTime();
      setDateError(value && selectedTime <= Date.now() ? "That time has already passed. Choose a later time." : "");
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (new Date(form.dateAndTime).getTime() <= Date.now()) {
      setDateError("That time has already passed. Choose a later time.");
      return;
    }
    onSubmit({ ...form, ticketPrice: Number(form.ticketPrice), seatsAvailable: Number(form.seatsAvailable), dateAndTime: new Date(form.dateAndTime).toISOString() });
  }

  return <Modal title={event ? "Edit event" : "Publish an event"} onClose={onClose}>
    <p className="dialog-kicker">Event details</p><h2 className="dialog-title">{event ? "Edit the listing." : "Put it on the calendar."}</h2>
    <form className="dialog-form event-form" onSubmit={submit}>
      <div className="form-grid">
        <label className="form-field"><span>Event code</span><input value={form.eventCode} onChange={(e) => change("eventCode", e.target.value)} required /></label>
        <label className="form-field"><span>Category</span><select value={form.category} onChange={(e) => change("category", e.target.value)}>{["Music", "Comedy", "Arts", "Food", "Sports", "Other"].map((item) => <option key={item}>{item}</option>)}</select></label>
      </div>
      <label className="form-field"><span>Event name</span><input value={form.name} onChange={(e) => change("name", e.target.value)} required /></label>
      <label className="form-field"><span>Venue</span><input value={form.venue} onChange={(e) => change("venue", e.target.value)} required /></label>
      <label className="form-field"><span>Date and time</span><input type="datetime-local" min={minimumDateTime} value={form.dateAndTime} onChange={(e) => change("dateAndTime", e.target.value)} required /></label>
      {dateError && <p className="form-error" role="alert">{dateError}</p>}
      <div className="form-grid">
        <label className="form-field"><span>Ticket price (₹)</span><input type="number" min="0" step="any" value={form.ticketPrice} onChange={(e) => change("ticketPrice", e.target.value)} required /></label>
        <label className="form-field"><span>Seats available</span><input type="number" min="0" step="1" value={form.seatsAvailable} onChange={(e) => change("seatsAvailable", e.target.value)} required /></label>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button button-red button-full" disabled={busy}>{busy ? "Saving…" : event ? "Save changes" : "Publish event"}<ArrowRight size={16} /></button>
    </form>
  </Modal>;
}
