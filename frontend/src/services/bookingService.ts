import axiosInstance from "../api/axiosInstance";
import { isDemoMode } from "../config/appConfig";
import {
  getDemoReservedSeats,
  getInitialDemoBookedSeats,
  releaseDemoSeats,
  reserveDemoSeats,
} from "../data/demoShows";
import type {
  Booking,
  BookingRequest,
  BookingStatus,
} from "../types/booking";
import type { Movie } from "../types/movie";
import type { Show } from "../types/show";
import type { Theatre } from "../types/theatre";
import { readDemoCollection, writeDemoCollection } from "./demoStore";
import { movieService } from "./movieService";
import { showService } from "./showService";
import { theatreService } from "./theatreService";

const DEMO_BOOKINGS_KEY = "cinebook.demo.bookings";

interface BackendBookingResponse {
  id: number;
  userId: number;
  showId: number;
  movieTitle: string;
  theatreName: string;
  screenName: string;
  showTime: string;
  seatNumbers: string[];
  totalAmount: number;
  status: BookingStatus;
  bookingTime: string;
}

function getDemoBookings(): Booking[] {
  return readDemoCollection(DEMO_BOOKINGS_KEY, []);
}

function formatShowTime(isoDateTime: string): string {
  const parsed = new Date(isoDateTime);
  if (Number.isNaN(parsed.getTime())) {
    return isoDateTime.slice(11, 16);
  }
  return parsed.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function mapBackendBooking(
  item: BackendBookingResponse,
  movies: Movie[],
  theatres: Theatre[],
  fallbackContext?: { movie: Movie; theatre: Theatre; show: Show },
): Booking {
  const matchedMovie =
    fallbackContext?.movie ??
    movies.find((m) => m.title.toLowerCase() === item.movieTitle.toLowerCase()) ?? {
      id: 0,
      title: item.movieTitle,
      description: "",
      genre: "",
      duration: 120,
      language: "",
      rating: 0,
      posterUrl:
        "https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=600&q=80",
    };

  const matchedTheatre =
    fallbackContext?.theatre ??
    theatres.find((t) => t.name.toLowerCase() === item.theatreName.toLowerCase()) ?? {
      id: 0,
      name: item.theatreName,
      location: item.screenName,
    };

  const show: Show = fallbackContext?.show ?? {
    id: item.showId,
    movieId: matchedMovie.id,
    theatreId: matchedTheatre.id,
    screenName: item.screenName,
    date: item.showTime.slice(0, 10),
    time: formatShowTime(item.showTime),
    startTime: item.showTime,
    price: item.seatNumbers.length > 0 ? Number(item.totalAmount) / item.seatNumbers.length : Number(item.totalAmount),
  };

  return {
    id: String(item.id),
    bookingId: `BK-${item.id}`,
    movie: matchedMovie,
    theatre: matchedTheatre,
    show,
    seats: item.seatNumbers ?? [],
    totalAmount: Number(item.totalAmount),
    status: item.status,
    createdAt: item.bookingTime ?? new Date().toISOString(),
    isDemo: false,
  };
}

export const bookingService = {
  async create(
    request: BookingRequest,
    context: { movie: Movie; theatre: Theatre; show: Show },
  ): Promise<Booking> {
    if (request.seats.length === 0) {
      throw new Error("Select at least one seat before booking.");
    }
    if (
      request.seats.some((seat) => !/^[A-H](?:[1-9]|1[0-2])$/.test(seat)) ||
      new Set(request.seats).size !== request.seats.length
    ) {
      throw new Error("The selected seats are invalid.");
    }

    if (isDemoMode) {
      const showId = String(context.show.id);
      const occupied = new Set([
        ...(context.show.bookedSeats ?? []),
        ...getInitialDemoBookedSeats(showId),
        ...getDemoReservedSeats(showId),
      ]);
      if (request.seats.some((seat) => occupied.has(seat))) {
        throw new Error("One or more selected seats have just been booked. Please choose different seats.");
      }
      reserveDemoSeats(showId, request.seats);
      const bookingId = `DEMO-${Date.now().toString(36).toUpperCase()}`;
      const booking: Booking = {
        id: bookingId,
        bookingId,
        ...context,
        seats: [...request.seats],
        totalAmount: context.show.price * request.seats.length,
        status: "CONFIRMED",
        createdAt: new Date().toISOString(),
        isDemo: true,
      };
      writeDemoCollection(DEMO_BOOKINGS_KEY, [booking, ...getDemoBookings()]);
      return booking;
    }

    let seatIdMap = context.show.seatIdMap;
    if (!seatIdMap || Object.keys(seatIdMap).length === 0) {
      const refreshedShow = await showService.getById(String(request.showId));
      seatIdMap = refreshedShow.seatIdMap;
    }

    const seatIds = request.seats.map((seatNumber) => {
      const showSeatId = seatIdMap?.[seatNumber];
      if (!showSeatId) {
        throw new Error(`Seat ${seatNumber} is not available for this show.`);
      }
      return showSeatId;
    });

    const response = await axiosInstance.post<BackendBookingResponse>("/bookings", {
      showId: Number(request.showId),
      seatIds,
    });
    const booking = mapBackendBooking(response.data, [context.movie], [context.theatre], context);
    if (!Number.isFinite(booking.totalAmount) || booking.totalAmount < 0) {
      throw new Error("The booking endpoint returned an invalid total amount.");
    }
    return booking;
  },

  async listMine(): Promise<Booking[]> {
    if (isDemoMode) {
      return getDemoBookings();
    }
    const [bookingsResp, movies, theatres] = await Promise.all([
      axiosInstance.get<BackendBookingResponse[]>("/bookings/my"),
      movieService.list().catch(() => [] as Movie[]),
      theatreService.list().catch(() => [] as Theatre[]),
    ]);
    if (!Array.isArray(bookingsResp.data)) {
      throw new Error("The bookings endpoint returned an invalid response.");
    }
    return bookingsResp.data.map((item) => mapBackendBooking(item, movies, theatres));
  },

  async listAll(): Promise<Booking[]> {
    if (isDemoMode) {
      return getDemoBookings();
    }
    const [bookingsResp, movies, theatres] = await Promise.all([
      axiosInstance.get<BackendBookingResponse[]>("/admin/bookings"),
      movieService.list().catch(() => [] as Movie[]),
      theatreService.list().catch(() => [] as Theatre[]),
    ]);
    if (!Array.isArray(bookingsResp.data)) {
      throw new Error("The bookings endpoint returned an invalid response.");
    }
    return bookingsResp.data.map((item) => mapBackendBooking(item, movies, theatres));
  },

  async cancel(id: string): Promise<void> {
    if (isDemoMode) {
      const bookings = getDemoBookings();
      const booking = bookings.find((item) => item.id === id);
      if (!booking) {
        throw new Error("Booking not found.");
      }
      releaseDemoSeats(String(booking.show.id), booking.seats);
      writeDemoCollection(
        DEMO_BOOKINGS_KEY,
        bookings.map((item) =>
          item.id === id ? { ...item, status: "CANCELLED" } : item,
        ),
      );
      return;
    }

    await axiosInstance.patch(`/bookings/${encodeURIComponent(id)}/cancel`);
  },
};
