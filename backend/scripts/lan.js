// Explicit opt-in for Expo Go testing on a private network.
const { networkInterfaces } = require('node:os');
if (process.env.NODE_ENV === 'production') throw new Error('Chế độ LAN chỉ dùng để phát triển.');
const candidates = Object.values(networkInterfaces()).flat().filter(adapter =>
  adapter?.family === 'IPv4' && !adapter.internal &&
  /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(adapter.address)
).map(adapter => adapter.address);
const ip = process.argv[2] || process.env.LAN_IP || candidates[0];
if (!ip || !candidates.includes(ip)) throw new Error('Chọn IP Wi-Fi nội bộ. IP khả dụng: ' + candidates.join(', '));
process.env.HOST = '0.0.0.0';
process.env.PUBLIC_BASE_URL = 'http://' + ip + ':' + (process.env.PORT || '3000');
console.log('Dùng mạng riêng và tài khoản thử. IP Wi-Fi phải khớp với IP trong Expo Go.');
if (candidates.length > 1) console.log('Các địa chỉ khả dụng:', candidates.join(', '));
require('../src/server');
