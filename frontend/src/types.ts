export type Role = "user" | "admin";
export interface User { _id: string; name: string; email: string; role: Role; }
export interface EventItem {
  _id: string; eventCode: string; name: string; venue: string; category: string;
  dateAndTime: string; ticketPrice: number; seatsAvailable: number;
}
export interface Booking {
  _id: string; userId: string; eventId: string; tickets: number; totalPrice: number;
  status: "pending" | "confirmed" | "cancelled"; bookingDate: string;
}
export interface ApiResponse {
  message?: string; user?: User; accessToken?: string; event?: EventItem;
  events?: EventItem[]; booking?: Booking; bookings?: Booking[];
}
