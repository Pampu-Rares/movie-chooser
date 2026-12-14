# Movie Finder App

A full-stack web application that helps you choose your next movie, on your own or with friends. Browse popular titles, save a personal watchlist, or join a room and vote until the group finds a match.

Built with React, Vite, Node.js, Express, Socket.IO, and The Movie Database (TMDB) API. The browser also uses ipapi to determine a country code for streaming-provider filters.

[Try the demo](https://moviefinderpage.vercel.app)

![A depiction of how the main page looks](./readme_media/main.png)

## Contents

- [Features](#features)
- [Getting started](#getting-started)
- [Usage](#usage)
- [How it works](#how-it-works)
- [Project structure](#project-structure)
- [Development commands](#development-commands)
- [Deployment](#deployment)
- [Troubleshooting](#troubleshooting)
- [Current limitations](#current-limitations)
- [License](#license)
- [Contact](#contact)

## Features

- **Room-based movie voting:** create a room, share its code, and like or dislike a shared selection of 10 movies. Solo rooms work too.
- **Live matches:** a movie becomes a match when more than half of the room's members like it.
- **Room management:** optional room passwords, a live participant list, and host controls to start a round, remove participants, or delete the room.
- **Provider filters:** choose All, Netflix, Disney+, or HBO Max when creating a room. Provider discovery uses TMDB data and a country code from ipapi when available.
- **Movie discovery:** browse popular movies or search by title, then open a movie's poster, overview, release date, rating, and vote count.
- **Personal watchlist:** add or remove movies from their details panel. Saved movies remain in the current browser using `localStorage`.
- **Search on Google:** look up a movie from its details panel after confirming the redirect.
- **Reconnection support:** room identity and voting progress are saved in `sessionStorage` to support short disconnects and page refreshes.

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/en/download) and npm. The locked frontend tools require Node.js `^20.19.0 || >=22.12.0`.
- A TMDB API key for movie discovery, popular movies, and search. Obtain an API key through your account on [TMDB](https://www.themoviedb.org/).
- Internet access for TMDB data and posters, and for ipapi when choosing a movie source.

No database or user account system is required. The frontend and backend are separate npm projects; run their commands from the corresponding directory.

### Installation

Clone the repository and enter it:

```shell
git clone https://github.com/Pampu-Rares/movie-chooser.git
cd movie-chooser
```

Install each application's dependencies using its committed lockfile:

```shell
cd backend
npm ci
cd ../frontend
npm ci
cd ..
```

### Configuration

Create a `.env` file in each application directory. The values below are local-development examples; use your own TMDB API key.

**`backend/.env`**

```env
API_KEY=your_tmdb_api_key
PORT=3030
FRONTEND_URL=http://localhost:5173
```

**`frontend/.env`**

```env
VITE_SERVER_URL=http://localhost:3030
```

| Variable | Application | Purpose |
| --- | --- | --- |
| `API_KEY` | Backend | TMDB API key, passed to TMDB as the `api_key` query parameter. |
| `PORT` | Backend | HTTP and Socket.IO server port. Defaults to `3030` if unset. |
| `FRONTEND_URL` | Backend | Allowed browser origin for both Express and Socket.IO CORS. Match the frontend's scheme, hostname, and port, without a trailing slash. |
| `VITE_SERVER_URL` | Frontend | Backend base URL used for both HTTP requests and Socket.IO connections. Use the origin without a trailing slash for this setup. |

Keep `API_KEY` on the backend. Vite exposes `VITE_*` variables to the browser. The repository ignores `.env` files; keep credentials out of commits.

### Run locally

Open two terminals from the repository root.

**Terminal 1 — backend:**

```shell
cd backend
npm run backend
```

This loads `backend/.env` and starts Node's watch mode. The server listens at `http://localhost:3030` with the example configuration.

**Terminal 2 — frontend:**

```shell
cd frontend
npm run dev
```

Open the URL Vite prints in the terminal, usually `http://localhost:5173`. If Vite selects a different port, update `FRONTEND_URL` to match and restart the backend. Restart the relevant process after changing environment variables.

To check the backend independently, visit `http://localhost:3030/`. It should return:

```json
{"message":"This server is now operational"}
```

This checks server availability; it does not validate the TMDB key. Open **Popular Movies** to check movie fetching.

## Usage

### Movie Finder

1. Select **Create** from the home page. Choose a movie source and, optionally, a room password, then enter a username.
2. Share the generated room code and any password with friends. They select **Join**, enter the room details and a username, and wait in the lobby.
3. The host selects **Start game**. Each participant receives the same set of 10 movies, shuffled in their browser.
4. Like or dislike each movie. **Details** expands its overview while voting.
5. When a movie receives a strict majority of likes, everyone receives a match notification. Select **Check out movie!** to open its details, or **Continue** to keep voting.
6. Once everyone finishes voting, the room sees the round's matches. The host can select **Play Again** to start a fresh round.

For example, a room with four participants needs three likes for a match; a room with one participant needs one like.

![Create room options](./readme_media/create_room.png)

![A depiction of the movie finder page](./readme_media/choose_movie.png)

![Movie match](./readme_media/match_screen.png)

The host can remove participants in the lobby or delete the room. Participants can leave the room. Returning to the home page or browsing popular movies also cleans up the current room session; if the host leaves this way, the room is deleted.

### Popular movies and movie details

Open **Popular** to browse TMDB's popular movies or search for a title. Select a movie card to view its details, save it to your watchlist, or search for it on Google. Clearing the search restores the popular list.

![A depiction of the popular movies page](./readme_media/popular_movies.png)

The Google search action navigates away from the app. In a room, it broadcasts the search to connected participants; when initiated by the host, it also deletes the room.

### Watchlist

Select **Add to Watchlist** in a movie's details panel, then open **Watchlist** from the home page to revisit saved movies. Select **Remove from watchlist** in the details panel to remove one.

The watchlist is specific to the browser and site origin. It survives page reloads but is not synchronized across devices; clearing site storage removes it.

## How It Works

### Architecture and data flow

- **Frontend:** React 19 with React Router 7 and Vite 8. Screens use shared movie and room components, browser storage, HTTP fetches, and a Socket.IO client.
- **Backend:** Express 5 serves a small JSON API. Socket.IO 4 handles room membership, voting, matches, and round lifecycle on the same server and port.
- **Movie data:** the backend requests metadata from TMDB. Movie posters load directly in the browser from `image.tmdb.org`.
- **Country lookup:** the browser calls `https://ipapi.co/json` when a movie source is selected and sends the country code with the room options.
- **Storage:** rooms, users, votes, and matches live in backend memory. Browser `sessionStorage` tracks room identity and voted movie IDs; `localStorage` stores the watchlist.

### Round selection and matching

The backend samples TMDB discovery pages and collects 10 movies with more than 1,500 votes, excluding entries flagged `adult` or `softcore`. Provider selections add a watch-provider filter and a region when available. With **All**, discovery does not add provider or region filters.

Only likes are sent as movie votes to the server; dislikes advance the local selection. The server announces a match when a movie's like count exceeds `floor(current room size / 2)`. It sends the final match list when its finished-voting count equals the room's current participant count.

### HTTP API

These routes are relative to the backend URL:

| Method | Route | Response |
| --- | --- | --- |
| `GET` | `/` | Server availability message. |
| `GET` | `/popularMovies` | TMDB popular-movies response, including its `results` array. |
| `GET` | `/searchMovies/:query` | TMDB search response, including its `results` array. URL-encode the movie title. |

### Socket.IO events

The client and server both use the custom Socket.IO path **`/movieFinderGame/`**.

| Direction | Events | Purpose |
| --- | --- | --- |
| Client to server | `createRoom`, `joinRoom`, `getRoomUsers` | Create or enter a room and retrieve its participant list. |
| Client to server | `startGame`, `likedMovie`, `finishedVoting` | Start a round, record a like, and report completion. |
| Client to server | `leaveRoom`, `kickUser`, `deleteRoom` | Manage room membership and deletion. |
| Client to server | `rejoinAdmin`, `rejoinRoom` | Restore a room session using its previous socket ID. |
| Client to server | `google-search` | Broadcast a movie search to the room. |
| Server to client | `userJoin`, `userLeft` | Update the participant list. |
| Server to client | `startGame`, `movies`, `match`, `matches-list` | Move into voting, deliver movies, and announce results. |
| Server to client | `deletedRoom`, `kickedOut`, `connection-expired`, `api-error` | Report room, session, or movie-fetch failures. |
| Server to client | `search-on-google` | Redirect participants to the movie search. |

Room creation, joining, and several management events also use Socket.IO acknowledgement callbacks. See [server.js](backend/src/server.js) for event arguments and [socketLogic.js](frontend/src/services/socketLogic.js) for client connection settings.

## Project Structure

```text
movie-chooser/
|-- backend/
|   |-- src/
|   |   |-- server.js          # Express routes, Socket.IO events, room state
|   |   `-- tmdbApiCalls.js    # Popular, search, and game discovery requests
|   `-- package.json
|-- frontend/
|   |-- public/               # Icons and landing-page posters
|   |-- src/
|   |   |-- components/       # Movie cards, details, matches, and room controls
|   |   |-- css/              # Screen and component styles
|   |   |-- screens/          # Landing, discovery, watchlist, and room screens
|   |   |-- services/         # HTTP, Socket.IO, and Google search helpers
|   |   |-- App.jsx           # Client-side routes
|   |   `-- main.jsx          # React entry point and BrowserRouter
|   |-- vercel.json           # Frontend route fallback for Vercel
|   |-- vite.config.js
|   `-- package.json
|-- readme_media/             # README screenshots
|-- LICENSE
`-- README.md
```

Frontend routes are `/`, `/popularMovies`, `/createRoom`, `/manageRoom`, `/joinRoom`, `/joinedRoom`, `/findMovie`, and `/watchlist`. Room and game routes depend on an existing session; enter through the create/join flow.

## Development Commands

Run each command from the directory shown.

| Directory | Command | Purpose |
| --- | --- | --- |
| `frontend` | `npm run dev` | Start the Vite development server. |
| `frontend` | `npm run build` | Create the production frontend in `frontend/dist/`. |
| `frontend` | `npm run preview` | Preview the production build locally after building. |
| `frontend` | `npm run lint` | Run Oxlint with the repository's React rules. |
| `backend` | `npm run backend` | Load `.env` and start the backend with file watching. |
| `backend` | `npm run live-server` | Start the backend using environment variables supplied by the host. This command does not load `.env`. |

There is no automated test suite configured. The backend's `npm test` script is a placeholder that exits with an error.

For a manual check, browse and search for movies, add and remove a watchlist entry, then create a room and join from a separate browser session. Vote through a round, confirm majority matches and the final list, try **Play Again**, and refresh a participant's page during the round to exercise reconnection.

## Deployment

The frontend is a static build; the backend needs a running Node.js service that supports Socket.IO connections.

1. **Backend:** install dependencies in `backend`, configure `API_KEY`, `PORT`, and `FRONTEND_URL` in the hosting environment, and run `npm run live-server`.
2. **Frontend:** install dependencies in `frontend`, set `VITE_SERVER_URL` to the public backend origin, and run `npm run build`. Publish `frontend/dist/`.
3. **Routing:** configure the frontend host to serve `index.html` for client-side routes. [frontend/vercel.json](frontend/vercel.json) provides this rewrite for Vercel.
4. **Connections:** allow the deployed frontend origin in `FRONTEND_URL`. Any backend reverse proxy must forward HTTP and Socket.IO traffic on `/movieFinderGame/`, including WebSocket upgrades. Use HTTPS for the backend when the frontend uses HTTPS.

Vite embeds `VITE_SERVER_URL` at build time, so changing it requires a new frontend build. The Express server does not serve the frontend build.

Room state exists only in one backend process. Restarts, including development watch-mode restarts, erase rooms. Multiple backend instances do not share room state in the current implementation.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Frontend cannot fetch movies or connect to a room | Confirm that the backend is running and `VITE_SERVER_URL` points to it. Check the browser console and backend logs. |
| Browser reports a CORS error | Set `FRONTEND_URL` to the exact origin printed by Vite or used by the deployed frontend. `localhost` and `127.0.0.1` are different origins. |
| Backend works locally but the deployed server cannot fetch TMDB data | Confirm that the host supplies `API_KEY`; `npm run live-server` does not load `.env`. |
| Popular movies or search returns an error | Check the TMDB API key, network access, and upstream response. The `/` availability endpoint does not test TMDB. |
| Provider-filtered discovery stalls | Try **All**. The selection loop has no retry limit when it cannot collect 10 qualifying movies. |
| Socket.IO fails behind a proxy | Check the custom `/movieFinderGame/` path, CORS origin, and proxy support for polling and WebSocket traffic. |
| Refreshing a deployed route returns 404 | Add the frontend fallback to `index.html`; use the included rewrite on Vercel. |
| A room disappears after reconnecting | It may have been deleted, lost during a server restart, or expired after the host disconnected. Create or join a new room. |
| Watchlist is empty on another device or domain | Saved movies belong to the browser's `localStorage` for that site origin. |
<!-->
## Current Limitations

- **Temporary rooms:** Socket.IO recovery is configured for two minutes, but application cleanup runs after a one-minute disconnect. A host timeout deletes the room; another participant's timeout removes that participant. Recovery is therefore limited by the shorter application timeout.
- **Basic room protection:** room passwords are stored in memory as plain text, passed through the room-creation URL, and logged by the backend. Host actions are exposed in the UI, but socket handlers do not consistently enforce host authorization or validate votes. The current controls do not provide strong access control.
- **Discovery retries:** game discovery has no retry limit or timeout of its own when too few qualifying movies are available. Results and provider availability depend on TMDB and the country lookup.
- **Unimplemented option:** the create-room screen displays an option to add personal movie choices, but it is not wired up.
- **Browser-only persistence:** watchlists have no account sync, and room/voting state depends on the current browser session. The watchlist screen also references `socket` without importing it in its room-cleanup branch, which can fail if room session data is still present.
<!-->
## License

This project is licensed under the **Source-Available Non-Commercial License**.
See the [LICENSE](LICENSE) file for the full license terms.

## Contact
For improvements or suggestions you can contact me here:
Pampu Rares - [rarespampu@gmail.com](mailto:rarespampu@gmail.com)
