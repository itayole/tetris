/* ============================================================
   שילוב טטריס  —  Shiluv Tetris
   Vanilla JS + HTML5 Canvas. No dependencies.
   Bricks are rendered as Shiluv "logo cubes" using the brand
   palette sampled from the logo. To swap in the real PNG tiles
   later, see drawCube() and the USE_IMAGE_TILES flag below.
   ============================================================ */

(() => {
  "use strict";

  // ---- grid config ----
  const COLS = 10;
  const ROWS = 20;
  const SESSION_SECONDS = 30;

  // ---- Shiluv brand palette (per-shape cube colors) ----
  // 7 tetrominoes -> 7 distinct brand colors.
  const COLORS = {
    I: "#7CA2D4", // mid blue
    O: "#8D4548", // maroon
    T: "#79607D", // purple
    S: "#5A7AA7", // slate blue
    Z: "#B48883", // dusty rose
    J: "#373654", // navy
    L: "#898198", // mauve-gray
  };

  // ---- tetromino shapes (spawn orientation) ----
  const SHAPES = {
    I: [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]],
    O: [[1,1],[1,1]],
    T: [[0,1,0],[1,1,1],[0,0,0]],
    S: [[0,1,1],[1,1,0],[0,0,0]],
    Z: [[1,1,0],[0,1,1],[0,0,0]],
    J: [[1,0,0],[1,1,1],[0,0,0]],
    L: [[0,0,1],[1,1,1],[0,0,0]],
  };
  const KEYS = Object.keys(SHAPES);

  // ---- Shiluv logo, reconstructed as a cube grid (top -> bottom) ----
  // All 16 logo cubes: a connected cluster (cols 1-4) plus 3 detached
  // "floating" cubes (the scattered cubes in the brand mark).
  // null = empty cell.
  const _ = null;
  const LOGO = [
    ["#BEC7E0", _,         _,         _,         _,         _        ], // top-left float
    [_,         "#373654", "#8D4548", "#B9B1BC", _,         "#8093B3"], // + right float
    [_,         "#BD9F96", "#79607D", "#A1B8DF", _,         _        ],
    [_,         "#5A7AA7", "#9D989C", "#B48883", "#898198", _        ],
    ["#7CA2D4", "#BEC7E0", "#54495F", "#927D90", _,         _        ], // bottom-left float
  ];
  const LOGO_W = LOGO[0].length;
  const LOGO_H = LOGO.length;

  // Stamp the logo onto a board, anchored to the bottom at a random
  // horizontal position: left, center, or right.
  function stampLogo() {
    const anchors = [0, ((COLS - LOGO_W) / 2) | 0, COLS - LOGO_W]; // left / center / right
    const colOff = anchors[(Math.random() * anchors.length) | 0];
    const rowOff = ROWS - LOGO_H;
    for (let r = 0; r < LOGO_H; r++)
      for (let c = 0; c < LOGO_W; c++)
        if (LOGO[r][c]) board[rowOff + r][colOff + c] = LOGO[r][c];
  }

  // ---- canvas ----
  const boardCanvas = document.getElementById("board");
  const bctx = boardCanvas.getContext("2d");
  const nextCanvas = document.getElementById("next");
  const nctx = nextCanvas.getContext("2d");
  const CELL = boardCanvas.width / COLS; // 30px logical

  // ---- DOM ----
  const el = {
    score: document.getElementById("score"),
    lines: document.getElementById("lines"),
    level: document.getElementById("level"),
    timer: document.getElementById("timer"),
    timerStat: document.querySelector(".stat.timer"),
    finalScore: document.getElementById("finalScore"),
    stopJoke: document.getElementById("stopJoke"),
    overlayStart: document.getElementById("overlayStart"),
    overlayStop: document.getElementById("overlayStop"),
    overlayGameOver: document.getElementById("overlayGameOver"),
    btnPause: document.getElementById("btnPause"),
  };

  // ---- joke (add your text here; empty = no joke shown) ----
  const JOKES = [];

  // ---- game state ----
  let board, current, next, score, lines, level;
  let dropInterval, dropTimer, lastDrop;
  let secondsLeft, secondTimer;
  let running = false, paused = false, ended = false;
  let raf = null;

  function emptyBoard() {
    return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  }

  function randomPiece() {
    const k = KEYS[(Math.random() * KEYS.length) | 0];
    const shape = SHAPES[k].map((row) => row.slice());
    return {
      key: k,
      shape,
      color: COLORS[k],
      x: ((COLS - shape[0].length) / 2) | 0,
      y: 0,
    };
  }

  function rotate(matrix) {
    const n = matrix.length;
    const res = Array.from({ length: n }, () => Array(n).fill(0));
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++) res[c][n - 1 - r] = matrix[r][c];
    return res;
  }

  function collides(piece, offX, offY, shape) {
    const s = shape || piece.shape;
    for (let r = 0; r < s.length; r++) {
      for (let c = 0; c < s[r].length; c++) {
        if (!s[r][c]) continue;
        const x = piece.x + c + offX;
        const y = piece.y + r + offY;
        if (x < 0 || x >= COLS || y >= ROWS) return true;
        if (y >= 0 && board[y][x]) return true;
      }
    }
    return false;
  }

  function merge(piece) {
    piece.shape.forEach((row, r) =>
      row.forEach((v, c) => {
        if (v) {
          const y = piece.y + r;
          const x = piece.x + c;
          if (y >= 0) board[y][x] = piece.color;
        }
      })
    );
  }

  function clearLines() {
    let cleared = 0;
    for (let r = ROWS - 1; r >= 0; r--) {
      if (board[r].every((cell) => cell)) {
        board.splice(r, 1);
        board.unshift(Array(COLS).fill(null));
        cleared++;
        r++; // re-check same row index
      }
    }
    if (cleared) {
      const points = [0, 100, 300, 500, 800][cleared] * level;
      score += points;
      lines += cleared;
      level = Math.floor(lines / 10) + 1;
      dropInterval = Math.max(80, 800 - (level - 1) * 70);
      updateStats();
    }
  }

  // ---- movement ----
  function move(dx) {
    if (!canPlay()) return;
    if (!collides(current, dx, 0)) { current.x += dx; draw(); }
  }
  function softDrop() {
    if (!canPlay()) return;
    if (!collides(current, 0, 1)) {
      current.y += 1;
    } else {
      lockPiece();
    }
    lastDrop = performance.now();
    draw();
  }
  function hardDrop() {
    if (!canPlay()) return;
    while (!collides(current, 0, 1)) current.y += 1;
    lockPiece();
    draw();
  }
  function rotateCurrent() {
    if (!canPlay()) return;
    const rotated = rotate(current.shape);
    // simple wall kicks
    for (const kick of [0, -1, 1, -2, 2]) {
      if (!collides(current, kick, 0, rotated)) {
        current.x += kick;
        current.shape = rotated;
        draw();
        return;
      }
    }
  }

  function lockPiece() {
    merge(current);
    clearLines();
    current = next;
    next = randomPiece();
    drawNext();
    if (collides(current, 0, 0)) {
      gameOver();
    }
  }

  function canPlay() {
    return running && !paused && !ended;
  }

  // ============================================================
  //  Rendering — the Shiluv "logo cube"
  // ============================================================
  function drawCube(ctx, px, py, size, color) {
    const pad = Math.max(1, size * 0.06);
    const x = px + pad, y = py + pad, s = size - pad * 2;
    const r = s * 0.22; // rounded corners like the logo cubes

    // base rounded square
    roundRect(ctx, x, y, s, s, r);
    const grad = ctx.createLinearGradient(x, y, x + s, y + s);
    grad.addColorStop(0, lighten(color, 18));
    grad.addColorStop(1, darken(color, 12));
    ctx.fillStyle = grad;
    ctx.fill();

    // soft inner highlight (top-right, gives the cube sheen)
    roundRect(ctx, x + s * 0.12, y + s * 0.12, s * 0.5, s * 0.5, r * 0.6);
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.fill();

    // subtle outline
    roundRect(ctx, x, y, s, s, r);
    ctx.lineWidth = 1;
    ctx.strokeStyle = darken(color, 28);
    ctx.stroke();
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function draw() {
    bctx.clearRect(0, 0, boardCanvas.width, boardCanvas.height);

    // faint grid
    bctx.strokeStyle = "rgba(255,255,255,0.04)";
    bctx.lineWidth = 1;
    for (let c = 1; c < COLS; c++) {
      bctx.beginPath(); bctx.moveTo(c * CELL, 0); bctx.lineTo(c * CELL, boardCanvas.height); bctx.stroke();
    }
    for (let r = 1; r < ROWS; r++) {
      bctx.beginPath(); bctx.moveTo(0, r * CELL); bctx.lineTo(boardCanvas.width, r * CELL); bctx.stroke();
    }

    // settled cells
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++)
        if (board[r][c]) drawCube(bctx, c * CELL, r * CELL, CELL, board[r][c]);

    // ghost piece
    if (current && canPlay()) {
      let gy = 0;
      while (!collides(current, 0, gy + 1)) gy++;
      bctx.globalAlpha = 0.18;
      current.shape.forEach((row, r) =>
        row.forEach((v, c) => {
          if (v) drawCube(bctx, (current.x + c) * CELL, (current.y + gy + r) * CELL, CELL, current.color);
        })
      );
      bctx.globalAlpha = 1;
    }

    // active piece
    if (current) {
      current.shape.forEach((row, r) =>
        row.forEach((v, c) => {
          if (v) drawCube(bctx, (current.x + c) * CELL, (current.y + r) * CELL, CELL, current.color);
        })
      );
    }
  }

  function drawNext() {
    nctx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
    if (!next) return;
    const s = next.shape;
    const cell = nextCanvas.width / 5;
    const offX = (nextCanvas.width - s[0].length * cell) / 2;
    const offY = (nextCanvas.height - s.length * cell) / 2;
    s.forEach((row, r) =>
      row.forEach((v, c) => {
        if (v) drawCube(nctx, offX + c * cell, offY + r * cell, cell, next.color);
      })
    );
  }

  // ---- color helpers ----
  function clamp(n) { return Math.max(0, Math.min(255, n)); }
  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    const r = clamp((n >> 16) + amt);
    const g = clamp(((n >> 8) & 0xff) + amt);
    const b = clamp((n & 0xff) + amt);
    return `rgb(${r},${g},${b})`;
  }
  function lighten(hex, amt) { return shade(hex, amt); }
  function darken(hex, amt) { return shade(hex, -amt); }

  // ============================================================
  //  Game loop & timers
  // ============================================================
  function loop(ts) {
    if (canPlay()) {
      if (!lastDrop) lastDrop = ts;
      if (ts - lastDrop >= dropInterval) {
        softDrop();
        lastDrop = ts;
      }
    }
    raf = requestAnimationFrame(loop);
  }

  function startSecondTimer() {
    stopSecondTimer();
    secondTimer = setInterval(() => {
      if (!canPlay()) return;
      secondsLeft--;
      updateTimer();
      if (secondsLeft <= 0) {
        triggerStop();
      }
    }, 1000);
  }
  function stopSecondTimer() { if (secondTimer) clearInterval(secondTimer); secondTimer = null; }

  function updateTimer() {
    const s = Math.max(0, secondsLeft);
    el.timer.textContent = `0:${String(s).padStart(2, "0")}`;
    el.timerStat.classList.toggle("warn", s <= 10);
  }
  function updateStats() {
    el.score.textContent = score;
    el.lines.textContent = lines;
    el.level.textContent = level;
  }

  // ============================================================
  //  State transitions
  // ============================================================
  function newGame() {
    board = emptyBoard();
    stampLogo();
    score = 0; lines = 0; level = 1;
    dropInterval = 800; lastDrop = 0;
    secondsLeft = SESSION_SECONDS;
    running = true; paused = false; ended = false;
    current = randomPiece();
    next = randomPiece();
    updateStats();
    updateTimer();
    hideAllOverlays();
    drawNext();
    draw();
    startSecondTimer();
    if (!raf) raf = requestAnimationFrame(loop);
  }

  function triggerStop() {
    running = false;
    stopSecondTimer();
    el.stopJoke.textContent = JOKES.length ? JOKES[(Math.random() * JOKES.length) | 0] : "";
    el.overlayStop.classList.remove("hidden");
  }

  function gameOver() {
    running = false; ended = true;
    stopSecondTimer();
    el.finalScore.textContent = score;
    el.overlayGameOver.classList.remove("hidden");
  }

  function togglePause() {
    if (ended || !running) return;
    paused = !paused;
    el.btnPause.textContent = paused ? "המשך" : "השהיה";
  }

  function hideAllOverlays() {
    el.overlayStart.classList.add("hidden");
    el.overlayStop.classList.add("hidden");
    el.overlayGameOver.classList.add("hidden");
  }

  // ============================================================
  //  Input
  // ============================================================
  document.addEventListener("keydown", (e) => {
    switch (e.key) {
      case "ArrowLeft":  move(-1); e.preventDefault(); break;
      case "ArrowRight": move(1);  e.preventDefault(); break;
      case "ArrowDown":  softDrop(); e.preventDefault(); break;
      case "ArrowUp":
      case "x": case "X": rotateCurrent(); e.preventDefault(); break;
      case " ":          hardDrop(); e.preventDefault(); break;
      case "p": case "P": togglePause(); break;
    }
  });

  // touch buttons
  document.getElementById("touch").addEventListener("click", (e) => {
    const btn = e.target.closest(".tbtn");
    if (!btn) return;
    const act = btn.dataset.act;
    if (act === "left") move(-1);
    else if (act === "right") move(1);
    else if (act === "down") softDrop();
    else if (act === "rotate") rotateCurrent();
    else if (act === "drop") hardDrop();
  });

  // overlay / control buttons
  document.getElementById("btnStart").addEventListener("click", newGame);
  document.getElementById("btnRestart").addEventListener("click", newGame);
  document.getElementById("btnRestart2").addEventListener("click", newGame);
  el.btnPause.addEventListener("click", togglePause);

  // first paint
  draw();
  drawNext();
})();
