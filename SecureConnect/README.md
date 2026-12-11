# Secure Connect and Communication Platform

Lab 4 backend project using Node.js, Express, MongoDB, JWT, bcrypt, dotenv, Socket.IO and Node.js EventEmitter.

## Requirements
- Node.js installed
- MongoDB running locally, or a MongoDB Atlas connection string
- Postman for testing REST APIs
- A Socket.IO client for testing real-time chat

## Setup

1. Open this folder in VS Code.
2. Install dependencies:

```bash
npm install
```

3. Make a copy of `.env.example` and name it `.env`.
4. Set `MONGO_URI` to your MongoDB connection string.
5. Change `JWT_SECRET` to a private random value.
6. Set `ADMIN_EMAIL` to the email address that should receive the admin role when it signs up.
7. Start the server:

```bash
npm start
```

The server runs at `http://localhost:5000` by default. The database name is `secure_connect`.

## REST API

All request bodies should use JSON (`Content-Type: application/json`). For protected routes, add this header:

`Authorization: Bearer YOUR_JWT_TOKEN`

| Method | Endpoint | Description | Authentication |
|---|---|---|---|
| POST | `/api/auth/signup` | Register a user | No |
| POST | `/api/auth/login` | Login and receive JWT | No |
| GET | `/api/protected` | Test a protected route | Yes |
| GET | `/api/admin` | Admin-only route | Admin |
| POST | `/api/notes` | Create a personal note | Yes |
| GET | `/api/notes` | Get personal notes | Yes |
| PUT | `/api/notes/:id` | Update an owned note | Yes |
| DELETE | `/api/notes/:id` | Delete an owned note | Yes |

### Signup example

`POST /api/auth/signup`

```json
{
  "username": "rex",
  "email": "rex@example.com",
  "password": "123456"
}
```

### Login example

`POST /api/auth/login`

```json
{
  "email": "rex@example.com",
  "password": "123456"
}
```

Copy the `token` from the login response and use it in the Authorization header for protected routes.

### Create note example

`POST /api/notes`

```json
{
  "title": "My First Note",
  "content": "This is my first secure note."
}
```

For the admin account, sign up using the email configured in `ADMIN_EMAIL`. Other users receive the `user` role.

## Socket.IO chat

Connect to `http://localhost:5000` and provide the JWT in the Socket.IO connection authentication object:

```javascript
const socket = io("http://localhost:5000", {
  auth: { token: "YOUR_JWT_TOKEN" }
})
```

Emit `join_room` with a room name, for example `general`.

Emit `send_message` with:

```json
{
  "room": "general",
  "message": "Hello everyone!"
}
```

Listen for `receive_message` to receive messages from the room.

## EventEmitter events

The server logs events when a user registers, a note is created, and a chat message is sent.

## Notes

- Passwords are stored as bcrypt hashes, not plain text.
- JWTs expire after one hour.
- Notes are filtered by the logged-in user's ID.
- The admin role is assigned using the configured signup email for this classroom lab. For a real application, admin accounts should be created through a trusted administrative process.
