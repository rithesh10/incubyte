import { useCallback, useEffect, useMemo, useState } from "react";
import React from "react";
import { ArrowDownRight, ArrowRight, CalendarDays, CircleAlert, Compass, LoaderCircle, Search, Ticket, X } from "lucide-react";
import { apiRequest } from "./api";
import type { Booking, EventItem, User } from "./types";
import { Header } from "./components/layout/Header";
import { EventCard } from "./components/events/EventCard";
import { AuthDialog } from "./components/auth/AuthDialog";
import { EventFormDialog } from "./components/events/EventFormDialog";
import { BookingCard } from "./components/bookings/BookingCard";
import { Modal } from "./components/ui/Modal";

type View = "discover" | "tickets";
type Dialog = "auth" | "book" | "create" | "edit" | "seats" | null;
const money = (amount: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(amount);

function readUser(): User | null {
  try { return JSON.parse(localStorage.getItem("gather-user") || "null") as User | null; }
  catch { return null; }
}

export default function App() {
  const [user, setUser] = useState<User | null>(readUser);
  const [view, setView] = useState<View>("discover");
  const [dialog, setDialog] = useState<Dialog>(null);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [availableCategories, setAvailableCategories] = useState<string[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [selectedEvent, setSelectedEvent] = useState<EventItem | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All events");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const loadEvents = useCallback(async (search = "", selectedCategory = "All events") => {
    setLoading(true); setError("");
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("name", search.trim());
      if (selectedCategory !== "All events") params.set("category", selectedCategory);
      // The backend search route otherwise includes past events whenever
      // any search filter is present; discovery should stay upcoming-only.
      if (params.size > 0) params.set("startDate", new Date().toISOString());
      const result = await apiRequest(params.size ? `/api/events/search?${params}` : "/api/events");
      const nextEvents = (result.events || []).sort((a, b) => Date.parse(a.dateAndTime) - Date.parse(b.dateAndTime));
      setEvents(nextEvents);
      if (!search.trim() && selectedCategory === "All events") {
        setAvailableCategories([...new Set(nextEvents.map((event) => event.category.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b)));
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load events."); setEvents([]);
    } finally { setLoading(false); }
  }, []);

  const loadBookings = useCallback(async () => {
    if (!localStorage.getItem("gather-token")) { setBookings([]); return; }
    try { setBookings((await apiRequest("/api/bookings/my")).bookings || []); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Could not load tickets."); }
  }, []);

  useEffect(() => { void loadEvents(); }, [loadEvents]);
  useEffect(() => { if (user) void loadBookings(); else setBookings([]); }, [user, loadBookings]);
  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(""), 3800);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  const eventById = useMemo(() => new Map(events.map((event) => [event._id, event])), [events]);
  const categories = ["All events", ...availableCategories];
  const greetingName = user?.name.trim().split(/\s+/)[0];

  function openDialog(next: Dialog, event: EventItem | null = null) {
    setSelectedEvent(event); setDialog(next);
  }

  async function handleAuth(mode: "login" | "register", values: { name?: string; email: string; password: string }) {
    setSubmitting(true); setError("");
    try {
      if (mode === "register") await apiRequest("/api/auth/register", { method: "POST", body: JSON.stringify(values) });
      const result = await apiRequest("/api/auth/login", { method: "POST", body: JSON.stringify({ email: values.email, password: values.password }) });
      if (!result.user || !result.accessToken) throw new Error("The server did not return a login token.");
      localStorage.setItem("gather-token", result.accessToken);
      localStorage.setItem("gather-user", JSON.stringify(result.user));
      setUser(result.user); setDialog(null); setNotice(mode === "register" ? "Your account is ready." : "You are signed in.");
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Unable to sign in."); }
    finally { setSubmitting(false); }
  }

  async function handleLogout() {
    try { await apiRequest("/api/auth/logout", { method: "POST" }); } catch { /* Local sign-out still works if the API request fails. */ }
    localStorage.removeItem("gather-token"); localStorage.removeItem("gather-user");
    setUser(null); setBookings([]); setView("discover"); setNotice("You are signed out.");
  }

  async function bookTickets(event: EventItem, quantity: number) {
    if (!user) { setSelectedEvent(event); setDialog("auth"); return; }
    setSubmitting(true); setError("");
    try {
      await apiRequest(`/api/bookings/events/${event._id}/bookings`, { method: "POST", body: JSON.stringify({ tickets: quantity }) });
      setDialog(null); setNotice("Booking confirmed. Your ticket is in My tickets.");
      await Promise.all([loadEvents(query, category), loadBookings()]);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not complete the booking."); }
    finally { setSubmitting(false); }
  }

  async function saveEvent(data: Omit<EventItem, "_id">) {
    setSubmitting(true); setError("");
    try {
      if (dialog === "edit" && selectedEvent) {
        await apiRequest(`/api/events/${selectedEvent._id}`, { method: "PUT", body: JSON.stringify(data) }); setNotice("Event details updated.");
      } else {
        await apiRequest("/api/events", { method: "POST", body: JSON.stringify(data) }); setNotice("Event published.");
      }
      setDialog(null); await loadEvents(query, category);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not save this event."); }
    finally { setSubmitting(false); }
  }

  async function addSeats(event: EventItem, seats: number) {
    setSubmitting(true); setError("");
    try {
      await apiRequest(`/api/bookings/events/${event._id}/seats`, { method: "POST", body: JSON.stringify({ seats }) });
      setDialog(null); setNotice(`${seats} seats added.`); await loadEvents(query, category);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not add seats."); }
    finally { setSubmitting(false); }
  }

  async function deleteEvent(event: EventItem) {
    if (!window.confirm(`Delete “${event.name}”? This cannot be undone.`)) return;
    try {
      await apiRequest(`/api/events/${event._id}`, { method: "DELETE" }); setNotice("Event deleted."); await loadEvents(query, category);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not delete this event."); }
  }

  async function cancelBooking(booking: Booking) {
    try {
      await apiRequest(`/api/bookings/${booking._id}/cancel`, { method: "PATCH" });
      setNotice("Booking cancelled. Seats were returned to the event."); await Promise.all([loadBookings(), loadEvents(query, category)]);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not cancel this booking."); }
  }

  function searchEvents(event: React.FormEvent<HTMLFormElement>) { event.preventDefault(); void loadEvents(query, category); }

  return (
    <div className="min-h-screen bg-paper text-ink">
      <Header user={user} activeView={view} onView={setView} onAuth={() => { setError(""); openDialog("auth"); }} onLogout={() => void handleLogout()} onCreateEvent={() => { setError(""); openDialog("create"); }} />

      {view === "discover" ? <>
        <main>
          <section className="shell hero-grid">
            <div className="hero-copy">
              <p className="eyebrow"><span className="eyebrow-line" /> Event tickets, without the fuss</p>
              <h1 className="hero-title">Make room<br />for <span className="scribble">a story.</span></h1>
              <p className="hero-deck">Find a show, bring your people, and make a night of it. Browse what’s coming up near you.</p>
              <a className="hero-link" href="#events">Explore events <ArrowDownRight size={17} /></a>
              <div className="hero-folio"><span>G / 001</span><span>Discover · Book · Go</span></div>
            </div>
            <div className="hero-art" aria-label="Illustrated event ticket artwork">
              <div className="hero-sun" /><div className="hero-orbit orbit-one" /><div className="hero-orbit orbit-two" />
              <span className="hero-art-caption">A GOOD NIGHT<br />IS OUT THERE</span>
              <div className="hero-ticket"><span className="ticket-mini">ADMIT ONE</span><Ticket size={27} strokeWidth={1.6} /><span className="ticket-tear" /><span className="ticket-barcode" /></div>
              <span className="hero-stamp">GO<br />OUT!</span><span className="hero-serial">BOOK YOUR NEXT PLAN · GATHER TICKETS</span>
            </div>
          </section>

          <section className="shell event-section" id="events">
            <div className="section-heading">
              <div><p className="eyebrow"><span className="eyebrow-line" /> Pick your kind of night</p><h2 className="section-title">On the <span className="serif-word">calendar.</span></h2></div>
              {user?.role === "admin" && <button className="button button-dark admin-publish" onClick={() => { setError(""); openDialog("create"); }}>Publish an event <ArrowRight size={16} /></button>}
            </div>

            <form className="search-panel" onSubmit={searchEvents}>
              <label className="search-box"><Search size={19} /><span className="sr-only">Search event names</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search events by name" /></label>
              <div className="search-separator" />
              <label className="category-select-wrap"><span className="sr-only">Filter by category</span><select value={category} onChange={(event) => { setCategory(event.target.value); void loadEvents(query, event.target.value); }}>{categories.map((item) => <option key={item} value={item}>{item === "All events" ? "Any category" : item}</option>)}</select></label>
              <button className="button button-red search-button" type="submit">Find events <ArrowRight size={16} /></button>
            </form>

            <div className="category-row" aria-label="Event categories">{categories.map((item, index) => <button key={item} className={`category-chip ${category === item ? "selected" : ""}`} onClick={() => { const nextQuery = item === "All events" ? "" : query; setQuery(nextQuery); setCategory(item); void loadEvents(nextQuery, item); }}><span className="chip-index">{String(index + 1).padStart(2, "0")}</span>{item}</button>)}</div>
            <div className="results-head"><p>{loading ? "Finding events…" : `${events.length} ${events.length === 1 ? "event" : "events"} to explore`}</p><span>Sorted by date <CalendarDays size={15} /></span></div>

            {error && <div className="inline-alert"><CircleAlert size={18} /><span>{error}</span><button aria-label="Dismiss error" onClick={() => setError("")}><X size={16} /></button></div>}
            {loading ? <div className="loading-state"><LoaderCircle className="spin" size={24} /><span>Looking for your next plan</span></div> : events.length ? <div className="event-grid">{events.map((event, index) => <EventCard key={event._id} event={event} index={index} isAdmin={user?.role === "admin"} onBook={() => { setError(""); setSelectedEvent(event); setDialog("book"); }} onEdit={() => { setError(""); openDialog("edit", event); }} onAddSeats={() => { setError(""); openDialog("seats", event); }} onDelete={() => void deleteEvent(event)} />)}</div> : <div className="empty-events"><span className="empty-ticket"><Ticket size={25} /></span><div><h3>No events found yet.</h3><p>{error ? "Start the backend and refresh to load the live event calendar." : user?.role === "admin" ? "Publish an event to put the first date on the calendar." : "Try another category or come back when new events are published."}</p>{user?.role === "admin" && <button className="button button-dark" onClick={() => openDialog("create")}>Publish an event <ArrowRight size={16} /></button>}</div></div>}
          </section>
        </main>
        <footer className="footer"><div className="shell footer-inner"><a href="#top" className="footer-brand">gather<span>.</span></a><span>Discover events. Make a memory.</span><span>Tickets for going out.</span></div></footer>
      </> : <main className="shell tickets-page">
        <div className="tickets-heading"><div><p className="eyebrow"><span className="eyebrow-line" /> Your plans, all in one place</p><h1 className="section-title">My <span className="serif-word">tickets.</span></h1><p className="tickets-intro">{greetingName ? `Here’s what you’ve booked, ${greetingName}.` : "Sign in to see your bookings and manage your tickets."}</p></div><button className="button button-outline" onClick={() => setView("discover")}><Compass size={16} /> Browse events</button></div>
        {!user ? <div className="empty-events"><span className="empty-ticket"><Ticket size={25} /></span><div><h3>Sign in to see your tickets.</h3><p>Your bookings will be listed here once you’re signed in.</p><button className="button button-dark" onClick={() => { setError(""); openDialog("auth"); }}>Sign in <ArrowRight size={16} /></button></div></div> : bookings.length ? <div className="booking-list">{bookings.map((booking) => <BookingCard key={booking._id} booking={booking} event={eventById.get(String(booking.eventId))} onCancel={() => void cancelBooking(booking)} />)}</div> : <div className="empty-events"><span className="empty-ticket"><Ticket size={25} /></span><div><h3>No tickets booked yet.</h3><p>Find an event that sounds like you and book a seat.</p><button className="button button-dark" onClick={() => setView("discover")}>Find an event <ArrowRight size={16} /></button></div></div>}
      </main>}

      {dialog === "auth" && <AuthDialog busy={submitting} error={error} onClose={() => { setDialog(null); setError(""); }} onSubmit={handleAuth} />}
      {dialog === "book" && selectedEvent && <BookingDialog event={selectedEvent} busy={submitting} error={error} onClose={() => { setDialog(null); setError(""); }} onSubmit={(quantity) => void bookTickets(selectedEvent, quantity)} onSignIn={() => setDialog("auth")} signedIn={Boolean(user)} />}
      {(dialog === "create" || dialog === "edit") && <EventFormDialog event={dialog === "edit" ? selectedEvent : null} busy={submitting} error={error} onClose={() => { setDialog(null); setError(""); }} onSubmit={saveEvent} />}
      {dialog === "seats" && selectedEvent && <SeatsDialog event={selectedEvent} busy={submitting} error={error} onClose={() => { setDialog(null); setError(""); }} onSubmit={(quantity) => void addSeats(selectedEvent, quantity)} />}
      {notice && <div className="toast" role="status"><span className="toast-dot" />{notice}<button aria-label="Dismiss notification" onClick={() => setNotice("")}><X size={15} /></button></div>}
      <span id="top" className="sr-only">Top of page</span>
    </div>
  );
}

function BookingDialog({ event, busy, error, signedIn, onClose, onSubmit, onSignIn }: {
  event: EventItem; busy: boolean; error: string; signedIn: boolean; onClose: () => void;
  onSubmit: (quantity: number) => void; onSignIn: () => void;
}) {
  const [quantity, setQuantity] = useState(1);
  return <Modal title="Book tickets" onClose={onClose}>
    <p className="dialog-kicker">{event.category} · {new Date(event.dateAndTime).toLocaleDateString(undefined, { dateStyle: "long" })}</p>
    <h2 className="dialog-title">{event.name}</h2><p className="dialog-subtitle">{event.venue}</p>
    <div className="quantity-row"><div><span className="field-label">Tickets</span><span className="field-hint">{event.seatsAvailable} available</span></div><div className="quantity-control"><button type="button" aria-label="Remove one ticket" disabled={quantity <= 1} onClick={() => setQuantity((value) => value - 1)}>−</button><span>{quantity}</span><button type="button" aria-label="Add one ticket" disabled={quantity >= event.seatsAvailable} onClick={() => setQuantity((value) => value + 1)}>+</button></div></div>
    <div className="total-row"><span>Total</span><strong>{money(event.ticketPrice * quantity)}</strong></div>
    {error && <p className="form-error">{error}</p>}
    {signedIn ? <button className="button button-red button-full" disabled={busy || event.seatsAvailable === 0} onClick={() => onSubmit(quantity)}>{busy ? "Booking…" : "Confirm booking"}<ArrowRight size={16} /></button> : <button className="button button-red button-full" onClick={onSignIn}>Sign in to book <ArrowRight size={16} /></button>}
    <p className="dialog-footnote">Your booking is confirmed once the request completes.</p>
  </Modal>;
}

function SeatsDialog({ event, busy, error, onClose, onSubmit }: {
  event: EventItem; busy: boolean; error: string; onClose: () => void; onSubmit: (quantity: number) => void;
}) {
  const [quantity, setQuantity] = useState(10);
  return <Modal title="Add seats" onClose={onClose}>
    <p className="dialog-kicker">Event capacity</p><h2 className="dialog-title">{event.name}</h2>
    <p className="dialog-subtitle">Currently {event.seatsAvailable} seats available.</p>
    <label className="form-field"><span>Seats to add</span><input type="number" min="1" step="1" value={quantity} onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))} /></label>
    {error && <p className="form-error">{error}</p>}
    <button className="button button-dark button-full" disabled={busy || quantity < 1} onClick={() => onSubmit(quantity)}>{busy ? "Updating…" : "Add seats"}<ArrowRight size={16} /></button>
  </Modal>;
}
