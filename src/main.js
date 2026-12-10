import { Chess } from 'chess.js';
import './style.css';

const glyphs = {
  wk: '♔', wq: '♕', wr: '♖', wb: '♗', wn: '♘', wp: '♙',
  bk: '♚', bq: '♛', br: '♜', bb: '♝', bn: '♞', bp: '♟'
};
const files = 'abcdefgh';
let game = new Chess();
let selected = null;
let legalTargets = [];
let bestSquares = [];
let engine = null;
let engineReady = false;
let engineBusy = false;
let pendingAnalysis = false;
let lastEvaluation = '—';

const boardEl = document.getElementById('board');
const fenInput = document.getElementById('fenInput');
const engineState = document.getElementById('engineState');
const analyzeButton = document.getElementById('analyze');

function setEngineState(message) {
  engineState.textContent = message;
}

function statusText() {
  if (game.isCheckmate()) return 'Мат';
  if (game.isDraw()) return 'Ничья';
  if (game.isCheck()) return 'Шах';
  return game.turn() === 'w' ? 'Ход белых' : 'Ход чёрных';
}

function renderHistory() {
  const history = game.history();
  const el = document.getElementById('moveHistory');
  if (!history.length) {
    el.textContent = 'История ходов появится здесь.';
    return;
  }
  const rows = [];
  for (let i = 0; i < history.length; i += 2) {
    rows.push((Math.floor(i / 2) + 1) + '. ' + history[i] + (history[i + 1] ? ' ' + history[i + 1] : ''));
  }
  el.textContent = rows.join('   ');
}

function render() {
  const board = game.board();
  const verbose = game.history({ verbose: true });
  const last = verbose.length ? verbose[verbose.length - 1] : null;
  boardEl.replaceChildren();

  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      const squareName = files[c] + String(8 - r);
      const piece = board[r][c];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'square ' + (((r + c) % 2) ? 'dark' : 'light');
      if (selected === squareName) btn.classList.add('selected');
      if (last && (last.from === squareName || last.to === squareName)) btn.classList.add('last-move');
      if (bestSquares.includes(squareName)) btn.classList.add(squareName === bestSquares[0] ? 'best-from' : 'best-to');
      const target = legalTargets.find((m) => m.to === squareName);
      if (target) btn.classList.add(target.captured ? 'capture' : 'legal');
      if (piece) btn.textContent = glyphs[piece.color + piece.type];
      btn.setAttribute('aria-label', squareName + (piece ? ', ' + piece.color + ' ' + piece.type : ''));
      if (c === 0) {
        const coord = document.createElement('span');
        coord.className = 'coord';
        coord.textContent = String(8 - r);
        btn.appendChild(coord);
      }
      btn.addEventListener('click', () => onSquareClick(squareName));
      boardEl.appendChild(btn);
    }
  }

  document.getElementById('turnLabel').textContent = statusText();
  document.getElementById('gameStatus').textContent = game.isGameOver() ? 'Партия завершена' : (game.isCheck() ? 'Королю объявлен шах' : 'Позиция загружена');
  fenInput.value = game.fen();
  renderHistory();
}

function onSquareClick(square) {
  const piece = game.get(square);
  if (selected) {
    const move = legalTargets.find((candidate) => candidate.to === square);
    if (move) {
      try {
        game.move({ from: selected, to: square, promotion: 'q' });
        selected = null;
        legalTargets = [];
        bestSquares = [];
        resetHint();
        render();
        return;
      } catch (error) {
        setEngineState('Этот ход недоступен.');
      }
    }
  }
  if (piece && piece.color === game.turn()) {
    selected = square;
    legalTargets = game.moves({ square, verbose: true });
  } else {
    selected = null;
    legalTargets = [];
  }
  render();
}

function resetHint() {
  document.getElementById('bestMove').textContent = '—';
  document.getElementById('evaluation').textContent = '—';
  document.getElementById('hintText').textContent = 'Позиция изменилась. Запустите новый анализ.';
  lastEvaluation = '—';
}

function loadFen() {
  const value = fenInput.value.trim();
  try {
    const next = new Chess(value);
    game = next;
    selected = null;
    legalTargets = [];
    bestSquares = [];
    resetHint();
    render();
    setEngineState('Позиция FEN загружена.');
  } catch (error) {
    setEngineState('Некорректный FEN: проверьте запись позиции.');
  }
}

function loadPgn() {
  const value = document.getElementById('pgnInput').value.trim();
  if (!value) {
    setEngineState('Сначала вставьте PGN завершённой партии.');
    return;
  }
  try {
    const next = new Chess();
    next.loadPgn(value);
    game = next;
    selected = null;
    legalTargets = [];
    bestSquares = [];
    resetHint();
    render();
    setEngineState('PGN загружен. Показана конечная позиция партии.');
  } catch (error) {
    setEngineState('Не удалось прочитать PGN. Проверьте формат партии.');
  }
}

function ensureEngine() {
  if (engine) return;
  if (!('Worker' in window)) {
    setEngineState('Web Worker не поддерживается этой версией WebView.');
    return;
  }

  setEngineState('Загрузка Stockfish…');
  try {
    engine = new Worker('./engine/stockfish.js');
    engine.onmessage = (event) => {
      const line = String(event.data || '').trim();
      if (line === 'uciok') {
        engine.postMessage('setoption name Threads value 1');
        engine.postMessage('setoption name Hash value 48');
        engine.postMessage('isready');
      } else if (line === 'readyok') {
        engineReady = true;
        setEngineState('Stockfish 19 готов к анализу.');
        if (pendingAnalysis) startAnalysis();
      } else if (line.startsWith('info ')) {
        const cp = line.match(/score cp (-?\d+)/);
        const mate = line.match(/score mate (-?\d+)/);
        const depth = line.match(/depth (\d+)/);
        if (cp) {
          const score = Number(cp[1]) / 100;
          lastEvaluation = (score > 0 ? '+' : '') + score.toFixed(2);
        } else if (mate) {
          lastEvaluation = 'Мат ' + mate[1];
        }
        if (lastEvaluation !== '—') document.getElementById('evaluation').textContent = lastEvaluation;
        if (depth) setEngineState('Анализ Stockfish · глубина ' + depth[1]);
      } else if (line.startsWith('bestmove ')) {
        engineBusy = false;
        analyzeButton.disabled = false;
        const match = line.match(/bestmove ([a-h][1-8])([a-h][1-8])([qrbn])?/);
        if (!match || match[1] === '(none)') {
          setEngineState('Для этой позиции ходов нет.');
          return;
        }
        const from = match[1];
        const to = match[2];
        const promotion = match[3] || 'q';
        bestSquares = [from, to];
        try {
          const copy = new Chess(game.fen());
          const move = copy.move({ from, to, promotion });
          document.getElementById('bestMove').textContent = move ? move.san : (from + '–' + to);
          document.getElementById('hintText').textContent = 'Рекомендация движка: ' + from + ' → ' + to + '. Это анализ текущей позиции, не автоматический ход.';
        } catch (error) {
          document.getElementById('bestMove').textContent = from + '–' + to;
          document.getElementById('hintText').textContent = 'Движок предложил ход в координатной записи UCI.';
        }
        setEngineState('Анализ завершён.');
        render();
      }
    };
    engine.onerror = () => {
      engineBusy = false;
      analyzeButton.disabled = false;
      setEngineState('Не удалось загрузить Stockfish. Перезапустите приложение.');
    };
    engine.postMessage('uci');
  } catch (error) {
    setEngineState('Ошибка запуска движка: ' + error.message);
  }
}

function startAnalysis() {
  if (!engine || !engineReady) {
    pendingAnalysis = true;
    return;
  }
  pendingAnalysis = false;
  if (game.isGameOver()) {
    setEngineState('Позиция завершена: загрузите другую позицию для анализа.');
    return;
  }
  engineBusy = true;
  analyzeButton.disabled = true;
  bestSquares = [];
  lastEvaluation = '—';
  document.getElementById('bestMove').textContent = '…';
  document.getElementById('evaluation').textContent = '…';
  document.getElementById('hintText').textContent = 'Stockfish рассчитывает лучший ход…';
  setEngineState('Запущен локальный анализ, обычно до нескольких секунд.');
  render();
  engine.postMessage('ucinewgame');
  engine.postMessage('position fen ' + game.fen());
  engine.postMessage('go movetime 2200');
}

document.getElementById('analyze').addEventListener('click', () => {
  if (engineBusy) return;
  ensureEngine();
  if (engineReady) startAnalysis();
  else pendingAnalysis = true;
});
document.getElementById('newGame').addEventListener('click', () => {
  game = new Chess();
  selected = null;
  legalTargets = [];
  bestSquares = [];
  resetHint();
  render();
  setEngineState('Начальная позиция готова.');
});
document.getElementById('loadFen').addEventListener('click', loadFen);
document.getElementById('loadPgn').addEventListener('click', loadPgn);
document.getElementById('copyFen').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(game.fen());
    setEngineState('FEN скопирован.');
  } catch (error) {
    setEngineState('Копирование недоступно в этой версии WebView.');
  }
});

render();
