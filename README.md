# AI Study Battle

Multiplayer real-time AI drawing guessing game for public exhibitions.

## Features

- QR code based room joining
- Real-time multiplayer via Socket.io
- AI drawing recognition using TensorFlow.js and MobileNet
- Server-authoritative game state and scoring
- Persistent SQLite leaderboard
- Responsive display and controller UIs

## Tech Stack

- Backend: Node.js, Express, Socket.io, SQLite
- Display: Phaser.js, Tailwind CSS
- Controller: HTML5 Canvas, TensorFlow.js, Tailwind CSS
- Shared: TypeScript

## Setup

1. Install dependencies:
```bash
npm install
```

2. Copy `.env.example` to `.env` and adjust values:
```bash
cp .env.example .env
```

3. Initialize database:
```bash
npm run db:init
```

4. Start development server:
```bash
npm run dev
```

5. Open in browser:
- Display: http://localhost:3000/display
- Controller: http://localhost:3000/controller?room=XXXXXX

For LAN testing, set `PUBLIC_BASE_URL` to your local IP in `.env`.

## Production Build

```bash
npm run build
npm start
```

## Environment Variables

See `.env.example` for all available options.

## Project Structure

```
/src
  /server      - Express + Socket.io server
  /client
    /display   - Large screen UI with Phaser
    /controller - Mobile controller with canvas + AI
  /shared      - Constants, types, socket events
/public        - Static assets
/tests         - Unit and integration tests
```

## License

MIT