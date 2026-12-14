import axiosInstance from "../api/axiosInstance";
import { isDemoMode } from "../config/appConfig";
import { mockTheatres } from "../data/mockTheatres";
import type { Theatre, TheatreInput } from "../types/theatre";
import { nextDemoId, readDemoCollection, writeDemoCollection } from "./demoStore";

const DEMO_THEATRES_KEY = "cinebook.demo.theatres";

interface BackendTheatreResponse {
  id: number;
  name: string;
  city?: string;
  address?: string;
  location?: string;
}

function mapBackendTheatre(item: BackendTheatreResponse): Theatre {
  const city = item.city?.trim() ?? "";
  const address = item.address?.trim() ?? "";
  const location = item.location?.trim()
    || (city && address && city.toLowerCase() !== address.toLowerCase()
      ? `${city} - ${address}`
      : city || address);
  return {
    id: item.id,
    name: item.name,
    location,
  };
}

function toBackendPayload(input: TheatreInput) {
  const raw = input.location.trim();
  const dashIdx = raw.indexOf(" - ");
  if (dashIdx > 0) {
    return {
      name: input.name.trim(),
      city: raw.slice(0, dashIdx).trim(),
      address: raw.slice(dashIdx + 3).trim() || raw,
    };
  }
  const commaParts = raw.split(",").map((part) => part.trim()).filter(Boolean);
  if (commaParts.length >= 2) {
    return {
      name: input.name.trim(),
      city: commaParts[commaParts.length - 1],
      address: commaParts.slice(0, -1).join(", "),
    };
  }
  return {
    name: input.name.trim(),
    city: raw,
    address: raw,
  };
}

function getDemoTheatres(): Theatre[] {
  return readDemoCollection(DEMO_THEATRES_KEY, mockTheatres);
}

export const theatreService = {
  async list(): Promise<Theatre[]> {
    if (isDemoMode) {
      return getDemoTheatres();
    }
    const response = await axiosInstance.get<BackendTheatreResponse[]>("/theatres");
    if (!Array.isArray(response.data)) {
      throw new Error("The theatres endpoint returned an invalid response.");
    }
    return response.data.map(mapBackendTheatre);
  },

  async getById(id: number): Promise<Theatre> {
    if (isDemoMode) {
      const theatre = getDemoTheatres().find((item) => item.id === id);
      if (!theatre) {
        throw new Error("Theatre not found.");
      }
      return theatre;
    }
    const response = await axiosInstance.get<BackendTheatreResponse>(`/theatres/${id}`);
    return mapBackendTheatre(response.data);
  },

  async create(input: TheatreInput): Promise<Theatre> {
    if (isDemoMode) {
      const theatres = getDemoTheatres();
      const theatre = { ...input, id: nextDemoId(theatres) };
      writeDemoCollection(DEMO_THEATRES_KEY, [...theatres, theatre]);
      return theatre;
    }
    const response = await axiosInstance.post<BackendTheatreResponse>("/theatres", toBackendPayload(input));
    return mapBackendTheatre(response.data);
  },

  async update(id: number, input: TheatreInput): Promise<Theatre> {
    if (isDemoMode) {
      const theatres = getDemoTheatres();
      if (!theatres.some((item) => item.id === id)) {
        throw new Error("Theatre not found.");
      }
      const updated = theatres.map((item) => item.id === id ? { ...input, id } : item);
      writeDemoCollection(DEMO_THEATRES_KEY, updated);
      return updated.find((item) => item.id === id)!;
    }
    const response = await axiosInstance.put<BackendTheatreResponse>(`/theatres/${id}`, toBackendPayload(input));
    return mapBackendTheatre(response.data);
  },

  async remove(id: number): Promise<void> {
    if (isDemoMode) {
      const theatres = getDemoTheatres();
      if (!theatres.some((item) => item.id === id)) {
        throw new Error("Theatre not found.");
      }
      writeDemoCollection(DEMO_THEATRES_KEY, theatres.filter((item) => item.id !== id));
      return;
    }
    throw new Error("Theatre deletion is disabled on the backend to preserve show and booking history.");
  },
};
