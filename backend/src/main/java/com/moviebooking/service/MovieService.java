package com.moviebooking.service;

import com.moviebooking.dto.request.MovieRequest;
import com.moviebooking.dto.response.MovieResponse;
import com.moviebooking.entity.Movie;
import com.moviebooking.exception.ResourceNotFoundException;
import com.moviebooking.repository.MovieRepository;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class MovieService {

    private final MovieRepository movieRepository;

    @Transactional
    public MovieResponse createMovie(MovieRequest request) {

        Movie movie = Movie.builder()
                .title(request.getTitle())
                .description(request.getDescription())
                .genre(request.getGenre())
                .language(request.getLanguage())
                .durationMinutes(request.getDurationMinutes())
                .releaseDate(request.getReleaseDate())
                .posterUrl(request.getPosterUrl())
                .active(true)
                .build();

        return mapToResponse(
                movieRepository.save(movie)
        );
    }

    public List<MovieResponse> getAllMovies() {

        return movieRepository.findByActiveTrue()
                .stream()
                .map(this::mapToResponse)
                .toList();
    }

    public MovieResponse getMovieById(Long id) {

        Movie movie = findMovie(id);

        if (!movie.isActive()) {
            throw new ResourceNotFoundException(
                    "Movie is unavailable"
            );
        }

        return mapToResponse(movie);
    }

    public List<MovieResponse> searchMovies(String title) {

        return movieRepository
                .findByTitleContainingIgnoreCaseAndActiveTrue(title)
                .stream()
                .map(this::mapToResponse)
                .toList();
    }

    public List<MovieResponse> getMoviesByGenre(String genre) {

        return movieRepository
                .findByGenreIgnoreCaseAndActiveTrue(genre)
                .stream()
                .map(this::mapToResponse)
                .toList();
    }

    public List<MovieResponse> getMoviesByLanguage(
            String language) {

        return movieRepository
                .findByLanguageIgnoreCaseAndActiveTrue(language)
                .stream()
                .map(this::mapToResponse)
                .toList();
    }

    @Transactional
    public MovieResponse updateMovie(
            Long id, MovieRequest request) {

        Movie movie = findMovie(id);

        movie.setTitle(request.getTitle());
        movie.setDescription(request.getDescription());
        movie.setGenre(request.getGenre());
        movie.setLanguage(request.getLanguage());
        movie.setDurationMinutes(request.getDurationMinutes());
        movie.setReleaseDate(request.getReleaseDate());
        movie.setPosterUrl(request.getPosterUrl());

        return mapToResponse(
                movieRepository.save(movie)
        );
    }

    @Transactional
    public void deleteMovie(Long id) {

        Movie movie = findMovie(id);

        movie.setActive(false);

        movieRepository.save(movie);
    }

    private Movie findMovie(Long id) {

        return movieRepository.findById(id)
                .orElseThrow(() ->
                    new ResourceNotFoundException(
                        "Movie not found with ID: " + id
                    )
                );
    }

    private MovieResponse mapToResponse(Movie movie) {

        return MovieResponse.builder()
                .id(movie.getId())
                .title(movie.getTitle())
                .description(movie.getDescription())
                .genre(movie.getGenre())
                .language(movie.getLanguage())
                .durationMinutes(movie.getDurationMinutes())
                .releaseDate(movie.getReleaseDate())
                .posterUrl(movie.getPosterUrl())
                .active(movie.isActive())
                .build();
    }
}
