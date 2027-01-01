// Vercel function for online play: wss://<site>/api/online. The rules are in _hub.js.
import http from 'node:http';
import { WebSocketServer } from 'ws';
import { hub, status } from './_hub.js';

const server = http.createServer((q, s) => { s.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); s.end(JSON.stringify(status())); });
new WebSocketServer({ server, maxPayload: 65536 }).on('connection', hub);
export default server;
