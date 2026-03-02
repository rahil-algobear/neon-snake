/**
 * Neon Snake - A classic Snake game with retro neon aesthetics
 * Pure HTML5 Canvas, zero dependencies
 */

(function () {
    'use strict';

    // =========================================================================
    // CONSTANTS
    // =========================================================================

    const CANVAS_SIZE = 640;
    const GRID_COUNT = 32;
    const CELL_SIZE = CANVAS_SIZE / GRID_COUNT;
    const INITIAL_SNAKE_LENGTH = 4;
    const BASE_SPEED = 8;          // moves per second at start
    const MAX_SPEED = 22;          // max moves per second
    const SPEED_INCREMENT = 0.3;   // speed increase per food eaten
    const LOCAL_STORAGE_KEY = 'neonSnakeHighScore';

    // Neon color palette
    const COLORS = {
        background: '#0d0d1a',
        grid: '#1a1a2e',
        gridLine: '#16163a',
        snakeHead: '#00ff88',
        snakeBody: '#00ffff',
        snakeBodyAlt: '#00ccff',
        snakeGlow: '#00ffff',
        food: '#ff00ff',
        foodGlow: '#ff00ff',
        foodInner: '#ff66cc',
        wall: '#ff00ff',
        textPrimary: '#00ffff',
        textSecondary: '#ff00ff',
        textWhite: '#ffffff',
        overlay: 'rgba(10, 10, 26, 0.85)',
        pauseOverlay: 'rgba(10, 10, 26, 0.7)'
    };

    // Direction vectors
    const DIR = {
        UP: { x: 0, y: -1 },
        DOWN: { x: 0, y: 1 },
        LEFT: { x: -1, y: 0 },
        RIGHT: { x: 1, y: 0 }
    };

    // Game states
    const STATE = {
        MENU: 'menu',
        PLAYING: 'playing',
        PAUSED: 'paused',
        GAME_OVER: 'gameOver'
    };

    // =========================================================================
    // CANVAS SETUP
    // =========================================================================

    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas.getContext('2d');
    const scoreValueEl = document.getElementById('score-value');
    const highScoreValueEl = document.getElementById('high-score-value');

    // =========================================================================
    // GAME STATE
    // =========================================================================

    let gameState = STATE.MENU;
    let snake = [];
    let direction = DIR.RIGHT;
    let nextDirection = DIR.RIGHT;
    let food = { x: 0, y: 0 };
    let score = 0;
    let highScore = loadHighScore();
    let speed = BASE_SPEED;
    let lastMoveTime = 0;
    let animationFrameId = null;
    let foodPulse = 0;
    let particles = [];
    let screenShake = 0;
    let directionQueue = [];

    // Update high score display on load
    highScoreValueEl.textContent = highScore;

    // =========================================================================
    // UTILITY FUNCTIONS
    // =========================================================================

    function loadHighScore() {
        try {
            var stored = localStorage.getItem(LOCAL_STORAGE_KEY);
            var val = parseInt(stored, 10);
            return isNaN(val) ? 0 : val;
        } catch (e) {
            return 0;
        }
    }

    function saveHighScore(newScore) {
        try {
            localStorage.setItem(LOCAL_STORAGE_KEY, newScore.toString());
        } catch (e) {
            // localStorage not available
        }
    }

    function randomGridPos() {
        return {
            x: Math.floor(Math.random() * GRID_COUNT),
            y: Math.floor(Math.random() * GRID_COUNT)
        };
    }

    function isOnSnake(pos) {
        for (var i = 0; i < snake.length; i++) {
            if (snake[i].x === pos.x && snake[i].y === pos.y) {
                return true;
            }
        }
        return false;
    }

    function spawnFood() {
        var pos;
        var attempts = 0;
        do {
            pos = randomGridPos();
            attempts++;
        } while (isOnSnake(pos) && attempts < 1000);
        food = pos;
    }

    function lerp(a, b, t) {
        return a + (b - a) * t;
    }

    function hslToString(h, s, l, a) {
        if (a !== undefined) {
            return 'hsla(' + h + ',' + s + '%,' + l + '%,' + a + ')';
        }
        return 'hsl(' + h + ',' + s + '%,' + l + '%)';
    }

    // =========================================================================
    // PARTICLE SYSTEM
    // =========================================================================

    function createParticles(x, y, color, count) {
        for (var i = 0; i < count; i++) {
            var angle = Math.random() * Math.PI * 2;
            var speed = 1 + Math.random() * 3;
            particles.push({
                x: x,
                y: y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                life: 1.0,
                decay: 0.02 + Math.random() * 0.03,
                size: 2 + Math.random() * 4,
                color: color
            });
        }
    }

    function updateParticles() {
        for (var i = particles.length - 1; i >= 0; i--) {
            var p = particles[i];
            p.x += p.vx;
            p.y += p.vy;
            p.vx *= 0.96;
            p.vy *= 0.96;
            p.life -= p.decay;
            if (p.life <= 0) {
                particles.splice(i, 1);
            }
        }
    }

    function drawParticles() {
        for (var i = 0; i < particles.length; i++) {
            var p = particles[i];
            ctx.save();
            ctx.globalAlpha = p.life;
            ctx.fillStyle = p.color;
            ctx.shadowColor = p.color;
            ctx.shadowBlur = 10;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
    }

    // =========================================================================
    // GAME INITIALIZATION
    // =========================================================================

    function initGame() {
        snake = [];
        var startX = Math.floor(GRID_COUNT / 2);
        var startY = Math.floor(GRID_COUNT / 2);
        for (var i = INITIAL_SNAKE_LENGTH - 1; i >= 0; i--) {
            snake.push({ x: startX - i, y: startY });
        }
        direction = DIR.RIGHT;
        nextDirection = DIR.RIGHT;
        directionQueue = [];
        score = 0;
        speed = BASE_SPEED;
        particles = [];
        screenShake = 0;
        scoreValueEl.textContent = '0';
        spawnFood();
    }

    // =========================================================================
    // GAME LOGIC
    // =========================================================================

    function moveSnake() {
        // Process direction queue
        if (directionQueue.length > 0) {
            nextDirection = directionQueue.shift();
        }

        direction = nextDirection;

        var head = snake[snake.length - 1];
        var newHead = {
            x: head.x + direction.x,
            y: head.y + direction.y
        };

        // Wall collision
        if (newHead.x < 0 || newHead.x >= GRID_COUNT ||
            newHead.y < 0 || newHead.y >= GRID_COUNT) {
            triggerGameOver();
            return;
        }

        // Self collision (skip tail since it will move)
        for (var i = 1; i < snake.length; i++) {
            if (snake[i].x === newHead.x && snake[i].y === newHead.y) {
                triggerGameOver();
                return;
            }
        }

        snake.push(newHead);

        // Food collision
        if (newHead.x === food.x && newHead.y === food.y) {
            score += 10;
            scoreValueEl.textContent = score;

            // Update high score
            if (score > highScore) {
                highScore = score;
                highScoreValueEl.textContent = highScore;
                saveHighScore(highScore);
            }

            // Increase speed
            speed = Math.min(MAX_SPEED, BASE_SPEED + (snake.length - INITIAL_SNAKE_LENGTH) * SPEED_INCREMENT);

            // Spawn particles at food location
            var foodCenterX = food.x * CELL_SIZE + CELL_SIZE / 2;
            var foodCenterY = food.y * CELL_SIZE + CELL_SIZE / 2;
            createParticles(foodCenterX, foodCenterY, COLORS.food, 15);
            createParticles(foodCenterX, foodCenterY, COLORS.snakeHead, 8);

            spawnFood();
        } else {
            snake.shift();
        }
    }

    function triggerGameOver() {
        gameState = STATE.GAME_OVER;
        screenShake = 15;

        // Explosion particles from head
        var head = snake[snake.length - 1];
        var hx = head.x * CELL_SIZE + CELL_SIZE / 2;
        var hy = head.y * CELL_SIZE + CELL_SIZE / 2;
        createParticles(hx, hy, '#ff0044', 30);
        createParticles(hx, hy, '#ff8800', 20);
        createParticles(hx, hy, COLORS.snakeGlow, 10);
    }

    // =========================================================================
    // RENDERING
    // =========================================================================

    function drawBackground() {
        ctx.fillStyle = COLORS.background;
        ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

        // Draw grid lines
        ctx.strokeStyle = COLORS.gridLine;
        ctx.lineWidth = 0.5;
        for (var i = 0; i <= GRID_COUNT; i++) {
            var pos = i * CELL_SIZE;
            ctx.beginPath();
            ctx.moveTo(pos, 0);
            ctx.lineTo(pos, CANVAS_SIZE);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0, pos);
            ctx.lineTo(CANVAS_SIZE, pos);
            ctx.stroke();
        }
    }

    function drawSnake() {
        for (var i = 0; i < snake.length; i++) {
            var segment = snake[i];
            var x = segment.x * CELL_SIZE;
            var y = segment.y * CELL_SIZE;
            var isHead = (i === snake.length - 1);
            var t = i / snake.length;

            // Color gradient along body
            var hue = isHead ? 150 : lerp(180, 160, t);
            var saturation = 100;
            var lightness = isHead ? 60 : lerp(40, 55, t);

            var bodyColor = hslToString(hue, saturation, lightness);
            var glowColor = isHead ? COLORS.snakeHead : COLORS.snakeGlow;

            ctx.save();

            // Glow effect
            ctx.shadowColor = glowColor;
            ctx.shadowBlur = isHead ? 20 : 10;

            // Body segment
            var padding = isHead ? 1 : 2;
            var radius = isHead ? 5 : 3;

            ctx.fillStyle = bodyColor;
            ctx.beginPath();
            roundRect(ctx, x + padding, y + padding, CELL_SIZE - padding * 2, CELL_SIZE - padding * 2, radius);
            ctx.fill();

            // Inner highlight
            if (isHead) {
                ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
                ctx.beginPath();
                roundRect(ctx, x + 4, y + 4, CELL_SIZE - 8, CELL_SIZE / 2 - 4, 3);
                ctx.fill();

                // Eyes
                drawEyes(x, y);
            } else {
                // Subtle inner glow for body
                ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
                ctx.beginPath();
                roundRect(ctx, x + 5, y + 5, CELL_SIZE - 10, CELL_SIZE / 2 - 4, 2);
                ctx.fill();
            }

            ctx.restore();
        }
    }

    function drawEyes(x, y) {
        var eyeSize = 3;
        var pupilSize = 1.5;
        var eyeOffsetX, eyeOffsetY1, eyeOffsetY2;

        // Position eyes based on direction
        if (direction === DIR.RIGHT) {
            eyeOffsetX = CELL_SIZE - 7;
            eyeOffsetY1 = 6;
            eyeOffsetY2 = CELL_SIZE - 6;
        } else if (direction === DIR.LEFT) {
            eyeOffsetX = 7;
            eyeOffsetY1 = 6;
            eyeOffsetY2 = CELL_SIZE - 6;
        } else if (direction === DIR.UP) {
            eyeOffsetX = 6;
            eyeOffsetY1 = 7;
            eyeOffsetY2 = 6;
            // For up/down, place eyes side by side
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(x + 6, y + 7, eyeSize, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(x + CELL_SIZE - 6, y + 7, eyeSize, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#0d0d1a';
            ctx.beginPath();
            ctx.arc(x + 6, y + 6, pupilSize, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(x + CELL_SIZE - 6, y + 6, pupilSize, 0, Math.PI * 2);
            ctx.fill();
            return;
        } else { // DOWN
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(x + 6, y + CELL_SIZE - 7, eyeSize, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(x + CELL_SIZE - 6, y + CELL_SIZE - 7, eyeSize, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#0d0d1a';
            ctx.beginPath();
            ctx.arc(x + 6, y + CELL_SIZE - 6, pupilSize, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(x + CELL_SIZE - 6, y + CELL_SIZE - 6, pupilSize, 0, Math.PI * 2);
            ctx.fill();
            return;
        }

        // Draw eyes for LEFT/RIGHT
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(x + eyeOffsetX, y + eyeOffsetY1, eyeSize, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x + eyeOffsetX, y + eyeOffsetY2, eyeSize, 0, Math.PI * 2);
        ctx.fill();

        // Pupils
        var pupilOffX = direction === DIR.RIGHT ? 1 : -1;
        ctx.fillStyle = '#0d0d1a';
        ctx.beginPath();
        ctx.arc(x + eyeOffsetX + pupilOffX, y + eyeOffsetY1, pupilSize, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x + eyeOffsetX + pupilOffX, y + eyeOffsetY2, pupilSize, 0, Math.PI * 2);
        ctx.fill();
    }

    function drawFood(timestamp) {
        foodPulse = Math.sin(timestamp * 0.005) * 0.3 + 0.7;

        var x = food.x * CELL_SIZE + CELL_SIZE / 2;
        var y = food.y * CELL_SIZE + CELL_SIZE / 2;
        var baseRadius = CELL_SIZE / 2 - 3;
        var radius = baseRadius * (0.85 + foodPulse * 0.15);

        ctx.save();

        // Outer glow
        ctx.shadowColor = COLORS.foodGlow;
        ctx.shadowBlur = 20 + foodPulse * 10;

        // Outer circle
        ctx.fillStyle = COLORS.food;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();

        // Inner bright circle
        ctx.shadowBlur = 0;
        ctx.fillStyle = COLORS.foodInner;
        ctx.beginPath();
        ctx.arc(x, y, radius * 0.5, 0, Math.PI * 2);
        ctx.fill();

        // Highlight
        ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
        ctx.beginPath();
        ctx.arc(x - radius * 0.2, y - radius * 0.2, radius * 0.25, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
    }

    function drawBorder() {
        ctx.save();
        ctx.strokeStyle = COLORS.wall;
        ctx.shadowColor = COLORS.wall;
        ctx.shadowBlur = 8;
        ctx.lineWidth = 2;
        ctx.strokeRect(1, 1, CANVAS_SIZE - 2, CANVAS_SIZE - 2);
        ctx.restore();
    }

    function drawMenuScreen(timestamp) {
        drawBackground();
        drawBorder();

        // Animated title
        var titlePulse = Math.sin(timestamp * 0.003) * 0.15 + 0.85;

        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        // Title
        ctx.font = '36px "Press Start 2P", monospace';
        ctx.fillStyle = COLORS.snakeHead;
        ctx.shadowColor = COLORS.snakeHead;
        ctx.shadowBlur = 30 * titlePulse;
        ctx.fillText('NEON', CANVAS_SIZE / 2, CANVAS_SIZE / 2 - 80);

        ctx.fillStyle = COLORS.textSecondary;
        ctx.shadowColor = COLORS.textSecondary;
        ctx.shadowBlur = 30 * titlePulse;
        ctx.fillText('SNAKE', CANVAS_SIZE / 2, CANVAS_SIZE / 2 - 30);

        // Decorative snake
        ctx.shadowBlur = 0;
        var snakeY = CANVAS_SIZE / 2 + 20;
        var colors = ['#00ff88', '#00ffcc', '#00ffff', '#00ccff', '#0099ff', '#0066ff'];
        var startX = CANVAS_SIZE / 2 - colors.length * 12;
        for (var i = 0; i < colors.length; i++) {
            ctx.fillStyle = colors[i];
            ctx.shadowColor = colors[i];
            ctx.shadowBlur = 8;
            var bx = startX + i * 24;
            var by = snakeY + Math.sin(timestamp * 0.004 + i * 0.8) * 5;
            roundRect(ctx, bx, by, 20, 20, 4);
            ctx.fill();
        }

        // Instructions
        ctx.shadowBlur = 0;
        ctx.font = '11px "Press Start 2P", monospace';
        ctx.fillStyle = COLORS.textPrimary;
        ctx.shadowColor = COLORS.textPrimary;
        ctx.shadowBlur = 10;

        var blink = Math.sin(timestamp * 0.005) > 0;
        if (blink) {
            ctx.fillText('PRESS ANY ARROW TO START', CANVAS_SIZE / 2, CANVAS_SIZE / 2 + 80);
        }

        // High score
        if (highScore > 0) {
            ctx.font = '10px "Press Start 2P", monospace';
            ctx.fillStyle = COLORS.textSecondary;
            ctx.shadowColor = COLORS.textSecondary;
            ctx.shadowBlur = 8;
            ctx.fillText('HIGH SCORE: ' + highScore, CANVAS_SIZE / 2, CANVAS_SIZE / 2 + 130);
        }

        ctx.restore();
    }

    function drawPauseOverlay() {
        ctx.save();
        ctx.fillStyle = COLORS.pauseOverlay;
        ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        ctx.font = '28px "Press Start 2P", monospace';
        ctx.fillStyle = COLORS.textPrimary;
        ctx.shadowColor = COLORS.textPrimary;
        ctx.shadowBlur = 25;
        ctx.fillText('PAUSED', CANVAS_SIZE / 2, CANVAS_SIZE / 2 - 20);

        ctx.font = '10px "Press Start 2P", monospace';
        ctx.fillStyle = '#888';
        ctx.shadowBlur = 0;
        ctx.fillText('PRESS SPACE TO RESUME', CANVAS_SIZE / 2, CANVAS_SIZE / 2 + 30);

        ctx.restore();
    }

    function drawGameOverScreen(timestamp) {
        ctx.save();
        ctx.fillStyle = COLORS.overlay;
        ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        // Game Over text
        var pulse = Math.sin(timestamp * 0.004) * 0.2 + 0.8;
        ctx.font = '30px "Press Start 2P", monospace';
        ctx.fillStyle = '#ff0044';
        ctx.shadowColor = '#ff0044';
        ctx.shadowBlur = 25 * pulse;
        ctx.fillText('GAME OVER', CANVAS_SIZE / 2, CANVAS_SIZE / 2 - 60);

        // Score
        ctx.font = '14px "Press Start 2P", monospace';
        ctx.fillStyle = COLORS.textPrimary;
        ctx.shadowColor = COLORS.textPrimary;
        ctx.shadowBlur = 10;
        ctx.fillText('SCORE: ' + score, CANVAS_SIZE / 2, CANVAS_SIZE / 2 - 10);

        // High score
        ctx.fillStyle = COLORS.textSecondary;
        ctx.shadowColor = COLORS.textSecondary;
        ctx.fillText('BEST: ' + highScore, CANVAS_SIZE / 2, CANVAS_SIZE / 2 + 20);

        // New high score notification
        if (score === highScore && score > 0) {
            ctx.font = '10px "Press Start 2P", monospace';
            ctx.fillStyle = '#ffff00';
            ctx.shadowColor = '#ffff00';
            ctx.shadowBlur = 15 * pulse;
            ctx.fillText('★ NEW HIGH SCORE! ★', CANVAS_SIZE / 2, CANVAS_SIZE / 2 + 55);
        }

        // Restart prompt
        var blink = Math.sin(timestamp * 0.005) > 0;
        if (blink) {
            ctx.font = '10px "Press Start 2P", monospace';
            ctx.fillStyle = COLORS.snakeHead;
            ctx.shadowColor = COLORS.snakeHead;
            ctx.shadowBlur = 10;
            ctx.fillText('PRESS ENTER TO RESTART', CANVAS_SIZE / 2, CANVAS_SIZE / 2 + 90);
        }

        ctx.restore();
    }

    function roundRect(context, x, y, w, h, r) {
        if (w < 2 * r) r = w / 2;
        if (h < 2 * r) r = h / 2;
        context.beginPath();
        context.moveTo(x + r, y);
        context.arcTo(x + w, y, x + w, y + h, r);
        context.arcTo(x + w, y + h, x, y + h, r);
        context.arcTo(x, y + h, x, y, r);
        context.arcTo(x, y, x + w, y, r);
        context.closePath();
    }

    // =========================================================================
    // MAIN GAME LOOP
    // =========================================================================

    function gameLoop(timestamp) {
        animationFrameId = requestAnimationFrame(gameLoop);

        // Screen shake
        ctx.save();
        if (screenShake > 0) {
            var shakeX = (Math.random() - 0.5) * screenShake;
            var shakeY = (Math.random() - 0.5) * screenShake;
            ctx.translate(shakeX, shakeY);
            screenShake *= 0.9;
            if (screenShake < 0.5) screenShake = 0;
        }

        switch (gameState) {
            case STATE.MENU:
                drawMenuScreen(timestamp);
                break;

            case STATE.PLAYING:
                // Move snake at fixed intervals
                var moveInterval = 1000 / speed;
                if (timestamp - lastMoveTime >= moveInterval) {
                    moveSnake();
                    lastMoveTime = timestamp;
                }

                // Draw
                drawBackground();
                drawFood(timestamp);
                drawSnake();
                drawBorder();
                updateParticles();
                drawParticles();
                break;

            case STATE.PAUSED:
                drawBackground();
                drawFood(timestamp);
                drawSnake();
                drawBorder();
                drawPauseOverlay();
                break;

            case STATE.GAME_OVER:
                drawBackground();
                drawFood(timestamp);
                drawSnake();
                drawBorder();
                updateParticles();
                drawParticles();
                drawGameOverScreen(timestamp);
                break;
        }

        ctx.restore();
    }

    // =========================================================================
    // INPUT HANDLING
    // =========================================================================

    function isOpposite(dir1, dir2) {
        return dir1.x === -dir2.x && dir1.y === -dir2.y;
    }

    function queueDirection(newDir) {
        // Get the last queued direction, or current direction if queue is empty
        var lastDir = directionQueue.length > 0 ? directionQueue[directionQueue.length - 1] : direction;

        // Don't allow opposite or same direction
        if (!isOpposite(newDir, lastDir) && (newDir.x !== lastDir.x || newDir.y !== lastDir.y)) {
            if (directionQueue.length < 3) {
                directionQueue.push(newDir);
            }
        }
    }

    document.addEventListener('keydown', function (e) {
        var key = e.key;

        // Prevent default for game keys
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Enter',
             'w', 'a', 's', 'd', 'W', 'A', 'S', 'D'].indexOf(key) !== -1) {
            e.preventDefault();
        }

        switch (gameState) {
            case STATE.MENU:
                if (key === 'ArrowUp' || key === 'w' || key === 'W') {
                    initGame();
                    direction = DIR.UP;
                    nextDirection = DIR.UP;
                    gameState = STATE.PLAYING;
                    lastMoveTime = performance.now();
                } else if (key === 'ArrowDown' || key === 's' || key === 'S') {
                    initGame();
                    direction = DIR.DOWN;
                    nextDirection = DIR.DOWN;
                    gameState = STATE.PLAYING;
                    lastMoveTime = performance.now();
                } else if (key === 'ArrowLeft' || key === 'a' || key === 'A') {
                    initGame();
                    direction = DIR.LEFT;
                    nextDirection = DIR.LEFT;
                    gameState = STATE.PLAYING;
                    lastMoveTime = performance.now();
                } else if (key === 'ArrowRight' || key === 'd' || key === 'D' || key === 'Enter' || key === ' ') {
                    initGame();
                    gameState = STATE.PLAYING;
                    lastMoveTime = performance.now();
                }
                break;

            case STATE.PLAYING:
                if (key === 'ArrowUp' || key === 'w' || key === 'W') {
                    queueDirection(DIR.UP);
                } else if (key === 'ArrowDown' || key === 's' || key === 'S') {
                    queueDirection(DIR.DOWN);
                } else if (key === 'ArrowLeft' || key === 'a' || key === 'A') {
                    queueDirection(DIR.LEFT);
                } else if (key === 'ArrowRight' || key === 'd' || key === 'D') {
                    queueDirection(DIR.RIGHT);
                } else if (key === ' ') {
                    gameState = STATE.PAUSED;
                }
                break;

            case STATE.PAUSED:
                if (key === ' ') {
                    gameState = STATE.PLAYING;
                    lastMoveTime = performance.now();
                }
                break;

            case STATE.GAME_OVER:
                if (key === 'Enter' || key === ' ') {
                    initGame();
                    gameState = STATE.PLAYING;
                    lastMoveTime = performance.now();
                }
                break;
        }
    });

    // =========================================================================
    // START
    // =========================================================================

    // Kick off the game loop
    animationFrameId = requestAnimationFrame(gameLoop);

})();
