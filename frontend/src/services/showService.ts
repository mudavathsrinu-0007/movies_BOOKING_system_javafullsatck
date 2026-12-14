import axiosInstance from "../api/axiosInstance";
import { isDemoMode } from "../config/appConfig";
import { mockMovies } from "../data/mockMovies";
import { mockTheatres } from "../data/mockTheatres";
import {
  createDemoShows,
  getDemoReservedSeats,
  getInitialDemoBookedSeats,
  parseDemoShowId,
} from "../data/demoShows";
import type { Show, ShowInput } from "../types/show";
import { readDemoCollection, writeDemoCollection } from "./demoStore";
import { movieService } from "./movieService";

const DEMO_SHOWS_KEY = "cinebook.demo.shows";
const ALL_GRID_SEATS = "ABCDEFGH".split("").flatMap((row) =>
  Array.from({ length: 12 }, (_, idx) => `${row}${idx + 1}`),
);

interface BackendShowResponse {
  id: number;
  movieId: number;
  movieTitle?: string;
  screenId?: number;
  screenName?: string;
  theatreId: number;
  theatreName?: string;
  startTime: string;
  endTime: string;
  ticketPrice: number;
}

interface BackendSeatResponse {
  id: number;
  seatId: number;
  seatNumber: string;
  showId: number;
  status: "AVAILABLE" | "BOOKED";
}

interface BackendScreenResponse {
  id: number;
  name: string;
  theatreId: number;
}

function formatDisplayTime(isoDateTime: string): string {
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

function toLocalIsoDateTime(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:00`;
}

function parseDateAndTimeToStart(dateStr: string, timeStr: string): Date {
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (!match) {
    throw new Error("Enter showtime as HH:MM AM/PM (for example 07:00 PM) or HH:MM.");
  }
  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const meridiem = match[3]?.toUpperCase();
  if (meridiem === "PM" && hours < 12) hours += 12;
  if (meridiem === "AM" && hours === 12) hours = 0;

  const [year, month, day] = dateStr.split("-").map(Number);
  return new Date(year, month - 1, day, hours, minutes, 0, 0);
}

function mapBackendShow(raw: BackendShowResponse, seats?: BackendSeatResponse[]): Show {
  const seatIdMap: Record<string, number> = {};
  let bookedSeats: string[] = [];

  if (seats) {
    for (const s of seats) {
      seatIdMap[s.seatNumber] = s.id;
    }
    bookedSeats = ALL_GRID_SEATS.filter((seatNum) => {
      const found = seats.find((s) => s.seatNumber === seatNum);
      return !found || found.status !== "AVAILABLE";
    });
  }

  return {
    id: raw.id,
    movieId: raw.movieId,
    theatreId: raw.theatreId,
    screenId: raw.screenId,
    screenName: raw.screenName,
    date: raw.startTime.slice(0, 10),
    time: formatDisplayTime(raw.startTime),
    startTime: raw.startTime,
    endTime: raw.endTime,
    price: Number(raw.ticketPrice),
    bookedSeats,
    seatIdMap,
  };
}

function getDemoShows(): Show[] {
  const stored = localStorage.getItem(DEMO_SHOWS_KEY);
  if (stored) {
    return readDemoCollection<Show>(DEMO_SHOWS_KEY, []).map(withDemoBookedSeats);
  }

  const dates = Array.from({ length: 7 }, (_, offset) => {
    const date = new Date();
    date.setDate(date.getDate() + offset);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  });
  return mockMovies.flatMap((movie) =>
    mockTheatres.flatMap((theatre) =>
      dates.flatMap((date) => createDemoShows(movie, theatre, date)),
    ),
  ).map(withDemoBookedSeats);
}

function withDemoBookedSeats(show: Show): Show {
  const showId = String(show.id);
  const generatedSeats = parseDemoShowId(showId)
    ? getInitialDemoBookedSeats(showId)
    : show.bookedSeats ?? [];
  return {
    ...show,
    bookedSeats: [...new Set([...generatedSeats, ...getDemoReservedSeats(showId)])],
  };
}

function findGeneratedDemoShow(id: string): Show | undefined {
  const parsed = parseDemoShowId(id);
  if (!parsed) {
    return undefined;
  }
  const movie = readDemoCollection("cinebook.demo.movies", mockMovies)
    .find((item) => item.id === parsed.movieId);
  const theatre = readDemoCollection("cinebook.demo.theatres", mockTheatres)
    .find((item) => item.id === parsed.theatreId);
  if (!movie || !theatre) {
    return undefined;
  }
  const show = createDemoShows(movie, theatre, parsed.date).find((item) => item.id === id);
  return show ? withDemoBookedSeats(show) : undefined;
}

async function ensureScreenWithSeats(theatreId: number): Promise<number> {
  const screensResp = await axiosInstance.get<BackendScreenResponse[]>(`/screens/theatre/${theatreId}`);
  const screens = Array.isArray(screensResp.data) ? screensResp.data : [];

  let screenId = screens[0]?.id;
  if (!screenId) {
    const createdScreen = await axiosInstance.post<BackendScreenResponse>("/screens", {
      name: "Screen 1",
      theatreId,
    });
    screenId = createdScreen.data.id;
  }

  const existingSeatsResp = await axiosInstance.get<Array<{ seatNumber: string }>>(`/seats/screen/${screenId}`);
  const existingSet = new Set(
    (Array.isArray(existingSeatsResp.data) ? existingSeatsResp.data : []).map((s) => s.seatNumber),
  );

  const missingSeats = ALL_GRID_SEATS.filter((seatNumber) => !existingSet.has(seatNumber));
  for (let i = 0; i < missingSeats.length; i += 12) {
    const batch = missingSeats.slice(i, i + 12);
    await Promise.all(
      batch.map((seatNumber) =>
        axiosInstance.post("/seats", { seatNumber, screenId }),
      ),
    );
  }

  return screenId;
}

export const showService = {
  async list(): Promise<Show[]> {
    if (isDemoMode) {
      return getDemoShows();
    }
    const response = await axiosInstance.get<BackendShowResponse[]>("/shows");
    if (!Array.isArray(response.data)) {
      throw new Error("The shows endpoint returned an invalid response.");
    }
    return response.data.map((raw) => mapBackendShow(raw));
  },

  async listForMovie(movieId: number, date: string): Promise<Show[]> {
    if (isDemoMode) {
      const demoShows = getDemoShows().filter(
        (show) => show.movieId === movieId && show.date === date,
      );
      if (demoShows.length > 0) {
        return demoShows;
      }
      const movie = readDemoCollection("cinebook.demo.movies", mockMovies)
        .find((item) => item.id === movieId);
      if (!movie) {
        return [];
      }
      const theatres = readDemoCollection("cinebook.demo.theatres", mockTheatres);
      return theatres.flatMap((theatre) =>
        createDemoShows(movie, theatre, date).map(withDemoBookedSeats),
      );
    }
    const response = await axiosInstance.get<BackendShowResponse[]>(`/shows/movie/${movieId}`);
    if (!Array.isArray(response.data)) {
      throw new Error("The shows endpoint returned an invalid response.");
    }
    return response.data
      .map((raw) => mapBackendShow(raw))
      .filter((show) => show.date === date);
  },

  async getById(id: string): Promise<Show> {
    if (isDemoMode) {
      const storedShow = getDemoShows().find((show) => String(show.id) === id);
      const generatedShow = findGeneratedDemoShow(id);
      const show = storedShow ?? generatedShow;
      if (!show) {
        throw new Error("Show not found.");
      }
      return show;
    }
    const encodedId = encodeURIComponent(id);
    const [showResp, seatsResp] = await Promise.all([
      axiosInstance.get<BackendShowResponse>(`/shows/${encodedId}`),
      axiosInstance.get<BackendSeatResponse[]>(`/shows/${encodedId}/seats`),
    ]);
    return mapBackendShow(showResp.data, Array.isArray(seatsResp.data) ? seatsResp.data : []);
  },

  async create(input: ShowInput): Promise<Show> {
    if (isDemoMode) {
      const shows = getDemoShows();
      const show: Show = { ...input, id: `demo-admin-${Date.now()}`, bookedSeats: [] };
      writeDemoCollection(DEMO_SHOWS_KEY, [...shows, show]);
      return show;
    }

    const [movie, screenId] = await Promise.all([
      movieService.getById(input.movieId),
      ensureScreenWithSeats(input.theatreId),
    ]);

    const startDate = parseDateAndTimeToStart(input.date, input.time);
    const endDate = new Date(startDate.getTime() + Math.max(movie.duration, 1) * 60_000);

    const response = await axiosInstance.post<BackendShowResponse>("/shows", {
      movieId: input.movieId,
      screenId,
      startTime: toLocalIsoDateTime(startDate),
      endTime: toLocalIsoDateTime(endDate),
      ticketPrice: input.price,
    });
    return mapBackendShow(response.data);
  },

  async update(id: string, input: ShowInput): Promise<Show> {
    if (isDemoMode) {
      const shows = getDemoShows();
      if (!shows.some((show) => String(show.id) === id)) {
        throw new Error("Show not found.");
      }
      const updated = shows.map((show) =>
        String(show.id) === id ? { ...input, id, bookedSeats: show.bookedSeats } : show,
      );
      writeDemoCollection(DEMO_SHOWS_KEY, updated);
      return updated.find((show) => String(show.id) === id)!;
    }
    throw new Error("Editing scheduled shows is not supported by the backend API.");
  },

  async remove(id: string): Promise<void> {
    if (isDemoMode) {
      const shows = getDemoShows();
      if (!shows.some((show) => String(show.id) === id)) {
        throw new Error("Show not found.");
      }
      writeDemoCollection(
        DEMO_SHOWS_KEY,
        shows.filter((show) => String(show.id) !== id),
      );
      return;
    }
    throw new Error("Deleting scheduled shows is not supported by the backend API.");
  },
};
