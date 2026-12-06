import '../css/chooseMovieContainer.css'
import { socket } from "../services/socketLogic.js"
import { useState, useEffect, useRef} from 'react'
import MovieSelector from '../components/MovieSelector.jsx'
import MatchDialog from "../components/MatchDialog.jsx"
import MatchesList from '../components/MatchesList.jsx'
import { useNavigate, useSearchParams } from 'react-router-dom'
import ErrorDialog from '../components/ErrorDialog.jsx'
import Loading from '../components/Loading.jsx'
import {flushSync} from 'react-dom'
import MovieVisualiser from '../components/MovieVisualiser.jsx'
import searchOnGoogle from '../services/googleSearch.js'

function shuffleMovies(movies) {
    for(let i = movies.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [movies[i], movies[j]] = [movies[j], movies[i]];
    }
    return movies;
}

function ChooseMovieGame() {
    const navigate = useNavigate()
    const [searchParams] = useSearchParams()
    const roomCode = searchParams.get('roomCode')

    const matchRef = useRef(null)

    const [socketId, setSocketId] = useState(socket.id)
    const [movies, setMovies] = useState([])
    const [allMovies, setAllMovies] = useState([])
    const [currentMovieOption, setCurrentMovieOption] = useState({index: 0, movie: null})
    const [like, setLike] = useState(false)
    const [dislike, setDislike] = useState(false)
    const [currentMatch, setCurrentMatch] = useState({
      isMatch: false,
      movie: null
    })
    const [visualisedMovie, setVisualisedMovie] = useState(null)
    const [matchesList, setMatchesList] = useState([])
    const [showMatchList, setShowMatchList] = useState(null)
    const [roundsPlayed, setRoundsPlayed] = useState(0)
    const [waitingForOthers, setWaitingForOthers] = useState(false)
    const [isAdmin, setIsAdmin] = useState(false)
    const [loading, setLoading] = useState(true) // need to implement this
    const [error, setError] = useState(false)


    //refresh disconnection edge case
    useEffect(() => {
        const handleConnection = () => {
            setSocketId(socket.id)
            const roomAdmin = JSON.parse(sessionStorage.getItem('room'))
            if(roomAdmin) {
              setIsAdmin(true)
              socket.emit('rejoinAdmin', roomAdmin.code, roomAdmin.id, () => {
                  sessionStorage.setItem('room', JSON.stringify({
                      ...roomAdmin,
                      id: socket.id
                  }))
              })
              return ;
            }
            const previouslyJoinedRoom = JSON.parse(sessionStorage.getItem('joinedRoom'))
            if(previouslyJoinedRoom && previouslyJoinedRoom.id !== socket.id) {
                socket.emit('rejoinRoom', previouslyJoinedRoom.code, previouslyJoinedRoom.id, () => {
                    sessionStorage.setItem('joinedRoom', JSON.stringify({
                        ...previouslyJoinedRoom,
                        id: socket.id
                    }))
                })
            }
            if(!previouslyJoinedRoom && !roomAdmin) navigate('/')
        }

        const handleExpiredScreen = event => {
          if(event.persisted) {
            navigate('/', {replace: true})
          }
        }
        if(!socket.connected) {
            socket.connect()
        } else { // not sure i need to set isAdmin here
          const roomAdmin = JSON.parse(sessionStorage.getItem('room'))
          if(roomAdmin) setIsAdmin(true)
          handleConnection()
        }
        socket.on('connect', handleConnection)
        window.addEventListener('pageshow', handleExpiredScreen)

        return () => {
          socket.off('connect', handleConnection)
          window.removeEventListener('pageshow', handleExpiredScreen)
        }
    }, [])
    
    //room deletion edge case
    useEffect(() => {
      const handleRoomDeletion = () => {
        const isAdmin = JSON.parse(sessionStorage.getItem('room'))
        sessionStorage.removeItem('room') // admin's room
        sessionStorage.removeItem('joinedRoom')
        sessionStorage.removeItem('votedMovies')
        socket.disconnect()
        if(isAdmin)
          navigate('/createRoom')
        else navigate('/joinRoom')
      }

      const handleExpiredConnection = () => {
        const isAdmin = JSON.parse(sessionStorage.getItem('room'))
        sessionStorage.removeItem('room') // admin's room
        sessionStorage.removeItem('votedMovies')
        socket.disconnect()
        if(isAdmin)
          navigate('/createRoom')
        else navigate('/joinRoom')
      }

      const handleSearch = title => {
        searchOnGoogle(title)
      }

      const handleApiError = () => {
        setError(true)
        setLoading(false)
        // should also set background blur
      }

        socket.on('deletedRoom', handleRoomDeletion)
        socket.on('connection-expired', handleExpiredConnection)
        socket.on('search-on-google', handleSearch)
        socket.on('api-error', handleApiError)
        return () => {
            socket.off('deleted-room', handleRoomDeletion)
            socket.off('connection-expired', handleExpiredConnection)
            socket.off('api-error', handleApiError)
        }
    }, [])

    useEffect(() => {
        const handleMovies = (movies, isNewRound, handleMatches) => {
          //console.log('Received movies')
          setShowMatchList(false)
          setLoading(false)
          let actualMovies = movies
          if(isNewRound) {
            sessionStorage.removeItem('votedMovies') // should also make sure to remove it from other pages
            setMatchesList([])
          } else {
            const votedMovies = JSON.parse(sessionStorage.getItem('votedMovies'))
            if(votedMovies) {
              actualMovies = movies.filter(movie => !votedMovies.includes(movie.id))
              if(!actualMovies.length) setWaitingForOthers(true)
            }
          }
          flushSync(() => {
            setAllMovies(movies)
          });
          const shuffledMovies = shuffleMovies(actualMovies)
          setMovies(shuffledMovies)
          setRoundsPlayed(current => current+1) // gets reset with each page refresh
          setCurrentMatch({
            isMatch: false,
            movie: null
          })
          setCurrentMovieOption({
            index: 0,
            movie: shuffledMovies[0]
          })
          if(isNewRound) setWaitingForOthers(false)
          else handleMatches() // if the function is defined
        }

        const handleMatch = movieId => {
          //console.log("Match from:", allMovies)
          //console.log("Match:", movieId)
          const movieMatch = allMovies.find(movie => movie.id === movieId)
          //console.log('movies on match: ', movies, ' and movie id:', movieId)
          setCurrentMatch({
            isMatch: true,
            movie: movieMatch
          })
          matchRef.current?.scrollIntoView({behavior: 'smooth'})
        }

        socket.on('movies', handleMovies)
        socket.on('match', handleMatch)
        
        return () => {
            socket.off('movies', handleMovies)
            socket.off('match', handleMatch)
        }
    }, [roundsPlayed ]) // check if movies.length is necessary

    //final matches list
    useEffect(() => {

      const handleMatchesList = (matches) => {
        //console.log('Received matches')
        console.log('Matches:', matches, allMovies)
        setLoading(false)
        setMatchesList(matches.map(movieId => {
          for(const movie of allMovies) {
            if(movieId === movie.id) return movie
          }
        }))
        setShowMatchList(true)
      }
      
      socket.on('matches-list', handleMatchesList)
      return () => {
        socket.off('matches-list', handleMatchesList)
      }
    }, [roundsPlayed, allMovies.length])

    const nextMovie = () => {
        const newIndex = currentMovieOption.index + 1
        setCurrentMovieOption({
            index: newIndex,
            movie: movies[newIndex] || null
        })
        if(newIndex >= movies.length) {
          setWaitingForOthers(true)
          socket.emit('finishedVoting', roomCode)
        }
    }

    const handleLike = () => {
      setLike(true)
      socket.emit('likedMovie', currentMovieOption.movie.id, roomCode)
      const votedMovies = JSON.parse(sessionStorage.getItem('votedMovies')) || []
      votedMovies.push(currentMovieOption.movie.id)
      sessionStorage.setItem('votedMovies', JSON.stringify(votedMovies))
      setTimeout(() => {
          nextMovie()
          setTimeout(() => {
            setLike(false)
          }, 250)
      }, 500)
    }

    const handleDislike = () => {
        setDislike(true)
        const votedMovies = JSON.parse(sessionStorage.getItem('votedMovies')) || []
        votedMovies.push(currentMovieOption.movie.id)
        sessionStorage.setItem('votedMovies', JSON.stringify(votedMovies))
        setTimeout(() => {
            nextMovie()
            setTimeout(() => {
            setDislike(false)
            }, 250)
        }, 500)
    }

    const skipMatch = () => {
      setCurrentMatch(prev => ({
        ...prev,
        isMatch: false,
      }))
    }
    const acceptMatch = () => {
      setCurrentMatch(prev => ({
        ...prev,
        isMatch: false,
      }))
      setVisualisedMovie(currentMatch.movie)
    }
    const handleMovieVisualiserClose = () => {
      setVisualisedMovie(null)
    }

    const handleErrorReturnBtn = () => {
      navigate('/')
    }

    const handleRoomChange = () => {
      if(isAdmin) {
        sessionStorage.removeItem('room')
        socket.emit('deleteRoom', roomCode, () => {
            socket.disconnect()
            navigate('/')
        })
      } else  socket.emit('leaveRoom', roomCode, () => {
                navigate('/joinRoom')
              })
    }

    // test the movies && movies.length !== 0 stuff
    return (
        <div id='movie-finder-container'>
          <div id='game-container' className={currentMatch.isMatch || visualisedMovie || error || loading ? 'blur' : ''}>
              <button id='room-action-button' className={isAdmin ? "delete-room" : "exit-room"} onClick={handleRoomChange}>{isAdmin ? "Delete Room" : "Leave Room"}</button>
              <p>Socket id: {socketId}</p>
              {showMatchList ? (
                <MatchesList matches={matchesList} roomCode={roomCode} onMatchClick={match => setVisualisedMovie(match)}/>
              ) : waitingForOthers ? (
                  <div id='waiting-others'>
                    <h3>Waiting for the others to finish</h3>
                  </div>
                ) : (
                movies && movies.length !== 0 && <MovieSelector movie={currentMovieOption.movie} handleDislike={handleDislike} handleLike={handleLike} like={like} dislike={dislike}/>
                )}
          </div>
          <MatchDialog ref={matchRef} match={currentMatch} skipMatch={skipMatch} acceptMatch={acceptMatch}/>
          {error && <ErrorDialog message={'There was an error with the TMDB server.'} handleReturn={handleErrorReturnBtn}/>}
          {loading && <Loading />}
          <MovieVisualiser movie={visualisedMovie} roomId={roomCode} handleClose={handleMovieVisualiserClose} />
        </div>
    )
}

export default ChooseMovieGame