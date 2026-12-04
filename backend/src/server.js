import express from 'express'
import cors from 'cors'
import { Server } from 'socket.io'
import { getPopularMovies, searchMovies, getGameMovies } from './tmdbApiCalls.js'
//import handleDisconnect from './handleSocketDisconnect.js'


const app = express()

app.use(cors({
    origin: process.env.FRONTEND_URL
}))

const PORT =  process.env.PORT || 3030
const apiKey = process.env.API_KEY

app.use(express.json())

app.get('/', async (req, res) => {
    console.log('This server is operational')
    res.json({message: 'This server is now operational'})
})

app.get('/popularMovies', async (req, res) => {
    try {
        const popularMovies = await getPopularMovies()
        res.json(popularMovies)
    } catch(err) {
        console.log('API error: ' + err.message || err)
        res.status(500).json({message: "Server could not fetch popular movies"})
    }
})

app.get('/searchMovies/:query', async (req, res) => {
    try {
        const searchedMovies = await searchMovies(req.params.query)
        res.json(searchedMovies)
    } catch(err) {
        console.log('API error: ' + err.message || err)
        res.status(500).json({message: "Server could not fetch the searched movies"})
    }
})

const server = app.listen(PORT, () => {
    console.log('Server is running on port ' + PORT)
})

const io = new Server(server, {
    path: '/movieFinderGame/',
    cors: {
        origin: process.env.FRONTEND_URL
    },
    connectionStateRecovery: {
        maxDisconnectionDuration: 2 * 60 * 1000
    }
})

const rooms = new Map()
const userRooms = new Map()
const pendingDisconnections = new Map()

io.on('connection', async (socket) => {
    console.log('Connected: ' + socket.id)

    socket.on('createRoom', (username, password, ms, countryCode, handleRoomCode) => {
        const code = Math.random().toString(36).substring(2, 8).toUpperCase()
        console.log('Created room with password: ', password)
        rooms.set(code, {
            users: [{
                id: socket.id,
                name: username
            }],
            admin: socket.id,
            password: password,
            msOptions: [ms, countryCode]
        })
        userRooms.set(socket.id, code)
        socket.join(code)
        handleRoomCode(code)
    })
    socket.on('joinRoom', (code, password, username, handleJoin) => {
        const currentRoom = rooms.get(code) // check if it doesnt exist
        console.log('Inputted password: ', password)
        if(currentRoom === undefined || (currentRoom.password && currentRoom.password != password)) {
            handleJoin(false)
            return ;
        }
        const newUsersArray = [...currentRoom.users, {
            id: socket.id,
            name: username
        }]
        const updatedRoom = {
            ...currentRoom,
            users: newUsersArray
        }
        rooms.set(code, updatedRoom)
        userRooms.set(socket.id, code)
        io.to(code).emit('userJoin', socket.id, newUsersArray)
        socket.join(code)
        handleJoin(true)
    })

    socket.on('getRoomUsers', (code, handleRoomUsers) => {
        const room = rooms.get(code)
        if(!room) {
            socket.emit('deletedRoom')
            io.to(room).emit('deletedRoom')
            return ;
        } 
        handleRoomUsers(room.users)
    })
    
    socket.on('startGame', async (room) => {
        const currentRoom = rooms.get(room)
        if(!currentRoom) {
            socket.emit('deletedRoom')
            io.to(room).emit('deletedRoom')
            return ;
        }
        io.to(room).emit('startGame')
        try {
            const [ms, countryCode] = currentRoom.msOptions
            console.log(ms, countryCode)

            const movies = await getGameMovies(10, ms, countryCode, apiKey)
            const likedMovies = {}
            movies.forEach(movie => {likedMovies[movie.id] = 0});
            rooms.set(room, {
                ...currentRoom,
                movies: movies,
                likedMovies: likedMovies,
                matches: [],
                finishedVoting: 0
            })
            io.to(room).emit('movies', movies, true, () => {
                // this was the callback for the matches, in case of reconnection
                // so for the start of the game it is just an empty callback
            })
        } catch(err) {
            socket.emit('api-error')
            console.log('Error: ' + err.message || err)
        }
    })

    socket.on('likedMovie', (movieId, code) => {
        const currentRoom = rooms.get(code)
        if(!currentRoom) {
            io.to(code).emit('deletedRoom')
            socket.emit('deletedRoom')
            return ;
        } 
        const updatedLikedMovies = currentRoom.likedMovies
        updatedLikedMovies[movieId] += 1
        const matches = currentRoom.matches
        if(updatedLikedMovies[movieId] > Math.floor(currentRoom.users.length / 2) && !matches.includes(movieId)) {
            //console.log('Emitting match to everyone: ', movieId)
            io.to(code).emit('match', movieId)
            matches.push(movieId)
        }
        const updatedRoom = {
            ...currentRoom,
            likedMovies: updatedLikedMovies,
            matches: matches
        }
        rooms.set(code, updatedRoom)
    })

    socket.on('finishedVoting', (code) => {
        const currentRoom = rooms.get(code)
        if(!currentRoom) {
            socket.emit('deletedRoom')
            io.to(code).emit('deletedRoom')
            return ;
        }
        const updatedFinishedVoting = currentRoom.finishedVoting + 1
        rooms.set(code, {
            ...currentRoom,
            finishedVoting: updatedFinishedVoting
        })
        console.log('finished: ', updatedFinishedVoting)
        console.log('Room length: ', currentRoom.users.length)
        if(updatedFinishedVoting === currentRoom.users.length) io.to(code).emit('matches-list', currentRoom.matches)
    })

    socket.on('leaveRoom', (code, leaveRoom) => {
        const oldRoom = rooms.get(code)
        if(!oldRoom) {
            socket.emit('deletedRoom')
            io.to(code).emit('deletedRoom')
            return ;
        }
        const newUsers = oldRoom.users.filter(user => user.id !== socket.id)
        rooms.set(code , {
            ...oldRoom,
            users: newUsers
        })
        leaveRoom()
        userRooms.delete(socket.id)
        socket.to(code).emit('userLeft', socket.id, newUsers)
    })
    
    socket.on('kickUser', (userId, code) => {
        console.log(userRooms.get(socket.id), ' kicked ', userId)
        const room = rooms.get(code)
        if(!room) {
            socket.emit('deletedRoom')
            io.to(room).emit('deletedRoom')
            return ;
        }
        io.to(userId).emit('kickedOut')
        const newUsers = room.users.filter(user => user.id !== userId)
        rooms.set(code, {
            ...room,
            users: newUsers
        })
        userRooms.delete(userId)
        io.to(code).emit('userLeft', userId, newUsers) // maybe i should implement a different message to emit
    })

    socket.on('rejoinAdmin', (code, oldId, handleRejoin) => {
        const disconnectionTimeout = pendingDisconnections.get(oldId)
        const oldRoom = rooms.get(code)
        console.log("Rejoining admin with socket.id", socket.id, " in room:", oldRoom)
        console.log("Checking disconnection timeouts:", disconnectionTimeout)
        if(disconnectionTimeout || (oldRoom && oldRoom.admin === oldId)) {
            clearTimeout(disconnectionTimeout)
            pendingDisconnections.delete(oldId)
            console.log('Admin: Reconnection successful')
        } else {
            console.log('Admin: Connection expired')
            socket.emit('connection-expired')
            return ;
        }
        if(!oldRoom) {
            socket.emit('connection-expired')
            return ;
        } 
        const newUsers = oldRoom.users.map(user => {
            let newId = user.id
            if(user.id === oldId) newId = socket.id
            return ({
                id: newId,
                name: user.name
            })
        })
        rooms.set(code, {
            ...oldRoom,
            users: newUsers,
            admin: socket.id
        })
        console.log(newUsers)
        userRooms.delete(oldId)
        userRooms.set(socket.id, code)
        socket.join(code)
        handleRejoin()
        io.to(code).emit('userJoin', socket.id, newUsers)
        if(oldRoom.movies) {
            socket.emit('movies', oldRoom.movies, false, () => {
                if(oldRoom.finishedVoting === newUsers.length) 
                    socket.emit('matches-list', oldRoom.matches)
            })
        }
    })

    socket.on('rejoinRoom', (code, oldId, handleRejoin) => {
        const disconnectionTimeout = pendingDisconnections.get(oldId)
        const oldRoom = rooms.get(code)
        console.log("Rejoining user with socket.id", socket.id, " in room:", oldRoom)
        console.log("Old id for reconnection is:", oldId)
        console.log("Checking disconnection timeouts:", disconnectionTimeout)
        if(disconnectionTimeout || (oldRoom && oldRoom.users.some(user => user.id === oldId))) {
            clearTimeout(disconnectionTimeout)
            pendingDisconnections.delete(oldId)
            console.log('User: Reconnection successful')
        } else {
            console.log('Connection expired')
            socket.emit('deletedRoom')
            return ;
        }
        if(!oldRoom) {
            console.log('room not found')
            socket.emit('deletedRoom')
            return ;
        }
        const newUsers = oldRoom.users.map(user => {
            let newId = user.id
            if(user.id === oldId) newId = socket.id
            return ({
                id: newId,
                name: user.name
            })
        })
        rooms.set(code, {
            ...oldRoom,
            users: newUsers
        })
        userRooms.delete(oldId)
        userRooms.set(socket.id, code)
        socket.join(code)
        handleRejoin()
        io.to(code).emit('userJoin', socket.id, newUsers)
        if(oldRoom.movies) {
            socket.emit('movies', oldRoom.movies, false, () => {
                if(oldRoom.finishedVoting === newUsers.length) 
                    socket.emit('matches-list', oldRoom.matches)
            })
        }
    })

    socket.on('deleteRoom', (code, handleAdminDeletion) => {
        const oldRoom = rooms.get(code)
        if(!oldRoom) {
            console.log('Room was deleted by admin')
            socket.emit('deletedRoom')
            return ;
        }
        console.log('Deleted room: ' + code)
        socket.to(code).emit('deletedRoom')
        rooms.delete(code)
        oldRoom.users.forEach(user => {
            userRooms.delete(user.id)
        })
        handleAdminDeletion()
        io.in(code).socketsLeave(code)
    })

    socket.on('disconnect', () => {
        if(userRooms.has(socket.id)) {
            console.log('Disconected: ' +  socket.id)
            const disconnectUserTimeout = setTimeout(() => {
                const oldRoomCode = userRooms.get(socket.id)
                userRooms.delete(socket.id)
                const oldRoom = rooms.get(oldRoomCode)
                if(oldRoom) {
                    if(oldRoom.admin === socket.id) {
                        for(const user of oldRoom.users)
                            userRooms.delete(user)
                        rooms.delete(oldRoomCode)
                        socket.to(oldRoomCode).emit('deletedRoom')
                        io.in(oldRoomCode).socketsLeave(oldRoomCode)
                    } 
                    else {
                        const newUsers = oldRoom.users.filter(user => user.id !== socket.id)
                        rooms.set(oldRoomCode, {
                            ...oldRoom,
                            users: newUsers
                        })
                        socket.to(oldRoomCode).emit('userLeft', socket.id, newUsers)
                    }
                }
                pendingDisconnections.delete(socket.id)
            }, 60 * 1000)
            pendingDisconnections.set(socket.id, disconnectUserTimeout)
        } // else console.log('Tried adding a disconnect timeout, but userRoom was not found')
        
    })

    socket.on('google-search', (movieTitle) => {
        const roomId = userRooms.get(socket.id) // need to test this
        if(!roomId) {
            socket.emit('deletedRoom')
            return ;
        }
        io.to(roomId).emit('search-on-google', movieTitle)
        const room = rooms.get(roomId)
        if(room) {
            if(room.admin === socket.id) {
                rooms.delete(roomId)
                console.log('Search on google initiated: Room deleted')
                io.to(roomId).emit('deletedRoom')
                io.in(roomId).socketsLeave(roomId)
            } 
            else {
                // send request to view the movie on google to admin
            }
        }
    })
})