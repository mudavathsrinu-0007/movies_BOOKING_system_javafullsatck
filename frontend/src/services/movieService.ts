import axiosInstance from "../api/axiosInstance";
import { isDemoMode } from "../config/appConfig";
import { mockMovies } from "../data/mockMovies";
import type { Movie, MovieInput } from "../types/movie";
import { nextDemoId, readDemoCollection, writeDemoCollection } from "./demoStore";

const DEMO_MOVIES_KEY = "cinebook.demo.movies";

interface BackendMovieResponse {
  id: number;
  title: string;
  description?: string | null;
  genre: string;
  language: string;
  durationMinutes?: number;
  duration?: number;
  releaseDate?: string | null;
  posterUrl?: string | null;
  rating?: number;
  active?: boolean;
}

const DEFAULT_POSTER =
  "https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=600&q=80";

function mapBackendMovie(item: BackendMovieResponse): Movie {
  return {
    id: item.id,
    title: item.title,
    description: item.description ?? "",
    genre: item.genre,
    duration: item.durationMinutes ?? item.duration ?? 120,
    language: item.language,
    rating: item.rating ?? 8.5,
    posterUrl: item.posterUrl && item.posterUrl.trim() ? item.posterUrl : DEFAULT_POSTER,
  };
}

function toBackendPayload(input: MovieInput) {
  return {
    title: input.title,
    description: input.description,
    genre: input.genre,
    language: input.language,
    durationMinutes: input.duration,
    posterUrl: input.posterUrl,
  };
}

function getDemoMovies(): Movie[] {
  return readDemoCollection(DEMO_MOVIES_KEY, mockMovies);
}

export const movieService = {
  async list(): Promise<Movie[]> {
    if (isDemoMode) {
      return getDemoMovies();
    }
    const response = await axiosInstance.get<BackendMovieResponse[]>("/movies");
    if (!Array.isArray(response.data)) {
      throw new Error("The movies endpoint returned an invalid response.");
    }
    return response.data.map(mapBackendMovie);
  },

  async getById(id: number): Promise<Movie> {
    if (isDemoMode) {
      const movie = getDemoMovies().find((item) => item.id === id);
      if (!movie) {
        throw new Error("Movie not found.");
      }
      return movie;
    }
    const response = await axiosInstance.get<BackendMovieResponse>(`/movies/${id}`);
    return mapBackendMovie(response.data);
  },

  async create(input: MovieInput): Promise<Movie> {
    if (isDemoMode) {
      const movies = getDemoMovies();
      const movie = { ...input, id: nextDemoId(movies) };
      writeDemoCollection(DEMO_MOVIES_KEY, [...movies, movie]);
      return movie;
    }
    const response = await axiosInstance.post<BackendMovieResponse>("/movies", toBackendPayload(input));
    return mapBackendMovie(response.data);
  },

  async update(id: number, input: MovieInput): Promise<Movie> {
    if (isDemoMode) {
      const movies = getDemoMovies();
      if (!movies.some((item) => item.id === id)) {
        throw new Error("Movie not found.");
      }
      const updated = movies.map((item) => item.id === id ? { ...input, id } : item);
      writeDemoCollection(DEMO_MOVIES_KEY, updated);
      return updated.find((item) => item.id === id)!;
    }
    const response = await axiosInstance.put<BackendMovieResponse>(`/movies/${id}`, toBackendPayload(input));
    return mapBackendMovie(response.data);
  },

  async remove(id: number): Promise<void> {
    if (isDemoMode) {
      const movies = getDemoMovies();
      if (!movies.some((item) => item.id === id)) {
        throw new Error("Movie not found.");
      }
      writeDemoCollection(DEMO_MOVIES_KEY, movies.filter((item) => item.id !== id));
      return;
    }
    await axiosInstance.delete(`/movies/${id}`);
  },
};
