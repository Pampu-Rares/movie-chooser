import '../css/wishlistPage.css'
import { useEffect, useState } from "react";
import MovieCard from "../components/MovieCard";
import MovieVisualizer from '../components/MovieVisualiser';
import { socket } from '../services/socketLogic';

function Watchlist() {
    const [movies, setMovies] = useState([])
    const [viewMovie, setViewMovie] = useState(null)

    useEffect(() => {
        const watchlist = JSON.parse(localStorage.getItem('watchlist')) || []
        setMovies(watchlist)
        const oldRoom = JSON.parse(sessionStorage.getItem('room'))
        const oldJoinedRoom = JSON.parse(sessionStorage.getItem('joinedRoom'))
        if(oldRoom) {
                if(socket.connected) {
                    socket.emit('deleteRoom', oldRoom.code, () => {
                        socket.disconnect()
                        sessionStorage.removeItem('room')
                    })
                } else {
                    sessionStorage.removeItem('room')
                }
        }
        if(oldJoinedRoom) {
                if(socket.connected) {
                    socket.emit('leaveRoom', oldJoinedRoom.code, () => {
                        socket.disconnect()
                        sessionStorage.removeItem('joinedRoom')
                    })
                } else {
                    sessionStorage.removeItem('joinedRoom')
                }
        }
        sessionStorage.removeItem('votedMovies')
    }, [])

    const handleMovieCardClick = movie => {
        setViewMovie(movie)
    }

    const handleMovieVisualiserClose = () => {
        setViewMovie(null)
        setMovies(JSON.parse(localStorage.getItem('watchlist')) || [])
    }

    return (
        <>
            
            {viewMovie ? (
                <MovieVisualizer movie={viewMovie} handleClose={handleMovieVisualiserClose} />
            ) : (
                <div id='watchlist-page'>
                    <h1>Watchlist</h1>
                    <h3>The movies you want to watch.</h3>
                    {!movies || (movies && !movies.length) ?
                    <p id='empty-watchlist-msg'>There are no wishlisted movies as of yet. Play Movie Finder or explore movies on the <em>Popular Movies Page</em> to find movies to watch.</p>
                    : <div id='watchlisted-movies-container'>
                            {movies.map(movie => <MovieCard movie={movie} key={movie.id} onCardClick={() => handleMovieCardClick(movie)} />)}
                        </div>}
                </div>
            )}
        </>
    )
}

export default Watchlist