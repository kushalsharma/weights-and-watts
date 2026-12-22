import { Game } from './game/game.js';
const g = new Game(document.getElementById('view'), document.getElementById('ui'));
window.G = g; g.boot().catch((e) => { console.error(e); const d = document.createElement('div'); d.className = 'fatal'; d.textContent = `The world could not start: ${e.message}`; document.body.append(d); });
