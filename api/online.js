// Vercel function for online play: wss://<site>/api/online. The rules are in _hub.js.
import http from 'node:http';
import { WebSocketServer } from 'ws';
import { getCache } from '@vercel/functions';
import { hub, share, status } from './_hub.js';

share(getCache({ namespace: 'online' }), process.env.VERCEL_DEPLOYMENT_ID);

const server = http.createServer((q, s) => { s.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); s.end(JSON.stringify(status())); });
new WebSocketServer({ server, maxPayload: 65536 }).on('connection', hub);
export default server;
