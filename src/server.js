const http = require("http");
const WebSocket = require("ws");

const PORT = 32625;

// Create an HTTP server
const server = http.createServer((req, res) => {
  res.writeHead(200);
  res.end("WebSocket server is running");
});

// Create WebSocket server using the HTTP server
const wss = new WebSocket.Server({ noServer: true });
let first_signaller;

// Handle WebSocket connections
wss.on("connection", (ws) => {
  console.log("Client connected on /ws");

  ws.on("message", (data) => {
    console.log("Received:", data.toString());

    const parsed_data = JSON.parse(data.toString());
    if (!first_signaller && parsed_data.type === "SIGNALLER")
      first_signaller = parsed_data.identifier;

    // Broadcast to all connected clients except the sender
    wss.clients.forEach((client) => {
      if (client !== ws && client.readyState === WebSocket.OPEN) {
        client.send(data.toString());
      }
    });
  });

  ws.on("close", () => {
    console.log("Client disconnected");
  });
});

// Upgrade HTTP requests to WebSocket if path matches /ws
server.on("upgrade", (req, socket, head) => {
  if (req.url === "/ws") {
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit("connection", ws, req);
    });
  } else {
    socket.destroy(); // Reject other paths
  }
});

// Start server
server.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
  console.log(`WebSocket endpoint: ws://localhost:${PORT}/ws`);
});
