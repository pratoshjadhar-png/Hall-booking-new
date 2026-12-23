const express = require('express');
const { createProxyMiddleware } = require('http-proxy-middleware');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Proxy all /api requests to FastAPI backend
app.use('/api', createProxyMiddleware({
  target: 'http://127.0.0.1:8001',
  changeOrigin: true,
}));

// Serve static React build
app.use(express.static(path.join(__dirname, 'build')));

// Handle client-side routing
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'build', 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Unified App Server running on http://0.0.0.0:${PORT}`);
});
