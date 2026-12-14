export interface Show {
  id: number | string;
  movieId: number;
  theatreId: number;
  screenId?: number;
  screenName?: string;
  date: string;
  time: string;
  startTime?: string;
  endTime?: string;
  price: number;
  bookedSeats?: string[];
  seatIdMap?: Record<string, number>;
}

export type ShowInput = Omit<Show, "id" | "bookedSeats" | "seatIdMap" | "screenId" | "screenName" | "startTime" | "endTime">;