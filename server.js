const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const app = express();
const server = http.createServer(app);
const io = new Server(server, { maxHttpBufferSize: 4000 });
app.get('/', (req, res) => res.sendFile(__dirname + '/index.html'));

const waiting = new Map();   // বিষয় অনুযায়ী অপেক্ষমাণ
const online = () => io.emit('online', io.engine.clientsCount);
// প্রয়োজনমতো শব্দ যোগ করুন
const rude = /(\bf+u+c+k|\bsex|\bnude|\bporn|চোদ|মাগি|খানকি|বাল\s*ছাল|বোকাচ|সেক্স)/i;
const blocked = /(https?:|www\.|\.com|(?:[0-9০-৯][\s-]?){10,})/i;

function leave(s) {
  if (waiting.get(s.room) === s) waiting.delete(s.room);
  if (s.partner) {
    s.partner.emit('left');
    s.partner.partner = null;
    s.partner = null;
  }
}

io.on('connection', s => {
  online();
  s.last = 0;
  s.on('find', room => {
    leave(s);
    s.room = ['সাধারণ গল্প','পড়াশোনা','খেলাধুলা','খাবার ও ঘোরাঘুরি'].includes(room) ? room : 'সাধারণ গল্প';
    s.log = null;
    const p = waiting.get(s.room);
    if (p && p.connected) {
      waiting.delete(s.room);
      s.partner = p; p.partner = s;
      s.log = p.log = [];           // শুধু মেমরিতে, রিপোর্টের জন্য
      s.emit('matched'); p.emit('matched');
    } else waiting.set(s.room, s);
  });
  s.on('msg', text => {
    if (!s.partner || typeof text !== 'string') return;
    text = text.trim().slice(0, 500);
    if (!text || Date.now() - s.last < 700) return s.emit('note', 'একটু ধীরে লিখুন।');
    if (rude.test(text)) return s.emit('note', 'গালি বা অশালীন কথা পাঠানো যাবে না।');
    if (blocked.test(text)) return s.emit('note', 'লিংক বা ফোন নম্বর পাঠানো যাবে না।');
    s.last = Date.now();
    s.log.push({ from: s.id, text });
    if (s.log.length > 20) s.log.shift();
    s.partner.emit('msg', text);
    s.emit('sent', text);
  });
  s.on('report', () => {
    if (!s.log) return;
    console.log('REPORT', new Date().toISOString(), 'by', s.id, JSON.stringify(s.log));
    leave(s); s.log = null;
    s.emit('note', 'রিপোর্ট জমা হয়েছে।');
  });
  s.on('stop', () => leave(s));
  s.on('disconnect', () => { leave(s); online(); });
});

server.listen(process.env.PORT || 3000);
