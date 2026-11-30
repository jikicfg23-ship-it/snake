const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// UI Elements
const scoreEl = document.getElementById('score');
const highScoreEl = document.getElementById('high-score');
const levelEl = document.getElementById('level');
const multiplierEl = document.getElementById('multiplier');
const powerupBar = document.getElementById('powerup-bar');

const startScreen = document.getElementById('start-screen');
const pauseScreen = document.getElementById('pause-screen');
const gameOverScreen = document.getElementById('gameover-screen');

// Grid Settings
const GRID_SIZE = 25; // 25x25 cells
const TILE_SIZE = canvas.width / GRID_SIZE;

// Skins Palette
const SKINS = {
    cyber: { head: '#00ff88', body: '#00b35f', glow: 'rgba(0, 255, 136, 0.5)' },
    plasma: { head: '#ff2a85', body: '#b80050', glow: 'rgba(255, 42, 133, 0.5)' },
    gold: { head: '#ffd700', body: '#cc9900', glow: 'rgba(255, 215, 0, 0.5)' },
    ice: { head: '#00e5ff', body: '#0088cc', glow: 'rgba(0, 229, 255, 0.5)' }
};

// Game State
let snake = [];
let direction = { x: 1, y: 0 };
let inputQueue = [];
let food = null;
let bonusItem = null;
let obstacles = [];
let particles = [];
let floatingTexts = [];

let score = 0;
let highScore = parseInt(localStorage.getItem('neonSnakeHighScore')) || 0;
let applesEaten = 0;
let level = 1;
let baseSpeed = 120;
let lastMoveTime = 0;
let isPaused = false;
let isGameOver = false;
let gameStarted = false;

// Settings
let gameMode = 'classic';
let currentSkin = SKINS.cyber;

// Active Powerups
let activeEffects = {
    shield: false,
    slow: 0,      // timestamp until expires
    double: 0     // timestamp until expires
};

highScoreEl.textContent = highScore;

// Initialize Game
function initGame() {
    gameMode = document.getElementById('mode-select').value;
    const diff = document.getElementById('difficulty-select').value;
    const skinKey = document.getElementById('skin-select').value;

    currentSkin = SKINS[skinKey] || SKINS.cyber;
    baseSpeed = diff === 'easy' ? 145 : diff === 'hard' ? 85 : 115;

    snake = [
        { x: 12, y: 12 },
        { x: 11, y: 12 },
        { x: 10, y: 12 }
    ];
    direction = { x: 1, y: 0 };
    inputQueue = [];
    score = 0;
    applesEaten = 0;
    level = 1;
    obstacles = [];
    particles = [];
    floatingTexts = [];
    bonusItem = null;

    activeEffects = { shield: false, slow: 0, double: 0 };

    if (gameMode === 'obstacles') {
        generateObstacles(8);
    }

    spawnFood();
    updateHUD();
    updatePowerupUI();

    isPaused = false;
    isGameOver = false;
    gameStarted = true;

    startScreen.classList.remove('active');
    pauseScreen.classList.remove('active');
    gameOverScreen.classList.remove('active');

    lastMoveTime = performance.now();
    requestAnimationFrame(gameLoop);
}

// Generate safe random coordinates
function getRandomFreeCell() {
    let cell;
    let valid = false;
    while (!valid) {
        cell = {
            x: Math.floor(Math.random() * GRID_SIZE),
            y: Math.floor(Math.random() * GRID_SIZE)
        };
        const onSnake = snake.some(s => s.x === cell.x && s.y === cell.y);
        const onObstacle = obstacles.some(o => o.x === cell.x && o.y === cell.y);
        const onFood = food && food.x === cell.x && food.y === cell.y;
        const onBonus = bonusItem && bonusItem.x === cell.x && bonusItem.y === cell.y;
        // Keep spawn center safe at start
        const nearStart = Math.abs(cell.x - 12) < 4 && Math.abs(cell.y - 12) < 2 && applesEaten === 0;
        if (!onSnake && !onObstacle && !onFood && !onBonus && !nearStart) {
            valid = true;
        }
    }
    return cell;
}

function generateObstacles(count) {
    for (let i = 0; i < count; i++) {
        obstacles.push(getRandomFreeCell());
    }
}

function spawnFood() {
    food = getRandomFreeCell();
}

function maybeSpawnBonus() {
    if (bonusItem || Math.random() > 0.35) return;
    const types = ['golden', 'shield', 'slow', 'double'];
    const type = types[Math.floor(Math.random() * types.length)];
    const pos = getRandomFreeCell();
    bonusItem = {
        ...pos,
        type,
        expiresAt: performance.now() + 9000 // 9 seconds to grab it
    };
}

// Particles & Floating Text
function createExplosion(x, y, color, count = 16) {
    const px = (x + 0.5) * TILE_SIZE;
    const py = (y + 0.5) * TILE_SIZE;
    for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const speed = 1.5 + Math.random() * 3.5;
        particles.push({
            x: px,
            y: py,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 1.0,
            color
        });
    }
}

function addFloatingText(x, y, text, color = '#fff') {
    floatingTexts.push({
        x: (x + 0.5) * TILE_SIZE,
        y: y * TILE_SIZE,
        text,
        color,
        life: 1.0
    });
}

// Main Loop
function gameLoop(timestamp) {
    if (isGameOver || !gameStarted) return;

    if (!isPaused) {
        const now = performance.now();
        const isSlowed = activeEffects.slow > now;
        const levelSpeedBonus = Math.min(45, (level - 1) * 5);
        const currentInterval = (baseSpeed - levelSpeedBonus) * (isSlowed ? 1.55 : 1);

        if (timestamp - lastMoveTime >= currentInterval) {
            update();
            lastMoveTime = timestamp;
        }
        draw(now);
    }

    requestAnimationFrame(gameLoop);
}

function update() {
    const now = performance.now();

    // Process input buffer
    if (inputQueue.length > 0) {
        direction = inputQueue.shift();
    }

    let nextHead = {
        x: snake[0].x + direction.x,
        y: snake[0].y + direction.y
    };

    // Wall handling
    if (gameMode === 'portal') {
        if (nextHead.x < 0) nextHead.x = GRID_SIZE - 1;
        if (nextHead.x >= GRID_SIZE) nextHead.x = 0;
        if (nextHead.y < 0) nextHead.y = GRID_SIZE - 1;
        if (nextHead.y >= GRID_SIZE) nextHead.y = 0;
    } else {
        if (nextHead.x < 0 || nextHead.x >= GRID_SIZE || nextHead.y < 0 || nextHead.y >= GRID_SIZE) {
            if (activeEffects.shield) {
                activeEffects.shield = false;
                sfx.shieldBreak();
                addFloatingText(snake[0].x, snake[0].y, 'انكسر الدرع!', '#00d4ff');
                // Wrap safely when shield saves from wall
                nextHead.x = (nextHead.x + GRID_SIZE) % GRID_SIZE;
                nextHead.y = (nextHead.y + GRID_SIZE) % GRID_SIZE;
                updatePowerupUI();
            } else {
                return triggerGameOver();
            }
        }
    }

    // Check self or obstacle collision
    const hitSelf = snake.some((seg, idx) => idx !== snake.length - 1 && seg.x === nextHead.x && seg.y === nextHead.y);
    const hitObstacle = obstacles.some(obs => obs.x === nextHead.x && obs.y === nextHead.y);

    if (hitSelf || hitObstacle) {
        if (activeEffects.shield) {
            activeEffects.shield = false;
            sfx.shieldBreak();
            createExplosion(nextHead.x, nextHead.y, '#00d4ff', 20);
            addFloatingText(nextHead.x, nextHead.y, 'حماية الدرع!', '#00d4ff');
            if (hitObstacle) {
                obstacles = obstacles.filter(o => !(o.x === nextHead.x && o.y === nextHead.y));
            }
            updatePowerupUI();
        } else {
            return triggerGameOver();
        }
    }

    snake.unshift(nextHead);

    // Check Food
    const mult = activeEffects.double > now ? 2 : 1;
    if (nextHead.x === food.x && nextHead.y === food.y) {
        const pts = 10 * mult;
        score += pts;
        applesEaten++;
        sfx.eat();
        createExplosion(food.x, food.y, '#ff3b3b', 14);
        addFloatingText(food.x, food.y, `+${pts}`, '#00ff88');

        // Level up every 5 apples
        const newLevel = Math.floor(applesEaten / 5) + 1;
        if (newLevel > level) {
            level = newLevel;
            addFloatingText(nextHead.x, nextHead.y - 1, `مستوى ${level}!`, '#ffd700');
            if (gameMode === 'obstacles') {
                generateObstacles(2);
            }
        }

        spawnFood();
        maybeSpawnBonus();
    } else {
        snake.pop();
    }

    // Check Bonus Item
    if (bonusItem) {
        if (now > bonusItem.expiresAt) {
            bonusItem = null;
        } else if (nextHead.x === bonusItem.x && nextHead.y === bonusItem.y) {
            applyBonus(bonusItem);
            bonusItem = null;
        }
    }

    updateHUD();
    updatePowerupUI();
}

function applyBonus(item) {
    const now = performance.now();
    const mult = activeEffects.double > now ? 2 : 1;

    switch (item.type) {
        case 'golden':
            const pts = 50 * mult;
            score += pts;
            sfx.golden();
            createExplosion(item.x, item.y, '#ffd700', 22);
            addFloatingText(item.x, item.y, `+${pts} ذهبية!`, '#ffd700');
            break;
        case 'shield':
            activeEffects.shield = true;
            sfx.powerup();
            createExplosion(item.x, item.y, '#00d4ff', 18);
            addFloatingText(item.x, item.y, 'درع حماية 🛡️', '#00d4ff');
            break;
        case 'slow':
            activeEffects.slow = now + 8000;
            sfx.powerup();
            createExplosion(item.x, item.y, '#b84dff', 18);
            addFloatingText(item.x, item.y, 'تبطيء الزمن ⏳', '#b84dff');
            break;
        case 'double':
            activeEffects.double = now + 10000;
            sfx.powerup();
            createExplosion(item.x, item.y, '#ff8c00', 18);
            addFloatingText(item.x, item.y, 'مضاعف x2 🔥', '#ff8c00');
            break;
    }
}

function updateHUD() {
    const now = performance.now();
    scoreEl.textContent = score;
    levelEl.textContent = level;
    multiplierEl.textContent = activeEffects.double > now ? 'x2' : 'x1';

    if (score > highScore) {
        highScore = score;
        highScoreEl.textContent = highScore;
        localStorage.setItem('neonSnakeHighScore', highScore);
    }
}

function updatePowerupUI() {
    const now = performance.now();
    let html = '';
    if (activeEffects.shield) {
        html += `<span class="powerup-badge">🛡️ درع نشط</span>`;
    }
    if (activeEffects.slow > now) {
        const sec = Math.ceil((activeEffects.slow - now) / 1000);
        html += `<span class="powerup-badge">⏳ تبطيء (${sec}ث)</span>`;
    }
    if (activeEffects.double > now) {
        const sec = Math.ceil((activeEffects.double - now) / 1000);
        html += `<span class="powerup-badge">🔥 نقاط x2 (${sec}ث)</span>`;
    }
    powerupBar.innerHTML = html;
}

// Rendering
function draw(now) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Subtle Grid
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= GRID_SIZE; i++) {
        ctx.beginPath();
        ctx.moveTo(i * TILE_SIZE, 0);
        ctx.lineTo(i * TILE_SIZE, canvas.height);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(0, i * TILE_SIZE);
        ctx.lineTo(canvas.width, i * TILE_SIZE);
        ctx.stroke();
    }

    // Obstacles
    obstacles.forEach(obs => {
        const x = obs.x * TILE_SIZE;
        const y = obs.y * TILE_SIZE;
        ctx.fillStyle = '#333b54';
        ctx.strokeStyle = '#56638a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(x + 2, y + 2, TILE_SIZE - 4, TILE_SIZE - 4, 5);
        ctx.fill();
        ctx.stroke();
    });

    // Food (Pulsing Apple)
    if (food) {
        const pulse = Math.sin(now / 150) * 2;
        const cx = (food.x + 0.5) * TILE_SIZE;
        const cy = (food.y + 0.5) * TILE_SIZE;
        ctx.save();
        ctx.shadowColor = '#ff3b3b';
        ctx.shadowBlur = 15;
        ctx.fillStyle = '#ff3b3b';
        ctx.beginPath();
        ctx.arc(cx, cy, TILE_SIZE * 0.36 + pulse * 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    // Bonus Item
    if (bonusItem) {
        const cx = (bonusItem.x + 0.5) * TILE_SIZE;
        const cy = (bonusItem.y + 0.5) * TILE_SIZE;
        const colors = {
            golden: '#ffd700',
            shield: '#00d4ff',
            slow: '#b84dff',
            double: '#ff8c00'
        };
        const col = colors[bonusItem.type];
        ctx.save();
        ctx.shadowColor = col;
        ctx.shadowBlur = 18;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(cx, cy, TILE_SIZE * 0.4, 0, Math.PI * 2);
        ctx.fill();

        // Timer ring
        const remaining = Math.max(0, (bonusItem.expiresAt - now) / 9000);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, TILE_SIZE * 0.48, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * remaining);
        ctx.stroke();
        ctx.restore();
    }

    // Snake
    snake.forEach((seg, index) => {
        const x = seg.x * TILE_SIZE;
        const y = seg.y * TILE_SIZE;
        const isHead = index === 0;

        ctx.save();
        if (isHead) {
            ctx.shadowColor = activeEffects.shield ? '#00d4ff' : currentSkin.glow;
            ctx.shadowBlur = 16;
            ctx.fillStyle = activeEffects.shield ? '#00d4ff' : currentSkin.head;
        } else {
            ctx.fillStyle = currentSkin.body;
            ctx.globalAlpha = Math.max(0.45, 1 - index / (snake.length + 8));
        }

        const pad = isHead ? 1.5 : 2.5;
        ctx.beginPath();
        ctx.roundRect(x + pad, y + pad, TILE_SIZE - pad * 2, TILE_SIZE - pad * 2, isHead ? 8 : 6);
        ctx.fill();

        // Eyes on Head
        if (isHead) {
            ctx.fillStyle = '#090a0f';
            const eyeOffsetX = direction.x === 0 ? 5 : direction.x > 0 ? 15 : 6;
            const eyeOffsetY = direction.y === 0 ? 5 : direction.y > 0 ? 15 : 6;
            ctx.beginPath();
            ctx.arc(x + eyeOffsetX, y + eyeOffsetY, 2.3, 0, Math.PI * 2);
            ctx.arc(
                x + (direction.x === 0 ? TILE_SIZE - 5 : eyeOffsetX),
                y + (direction.y === 0 ? TILE_SIZE - 5 : eyeOffsetY),
                2.3, 0, Math.PI * 2
            );
            ctx.fill();
        }
        ctx.restore();
    });

    // Particles
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.life -= 0.035;
        if (p.life <= 0) {
            particles.splice(i, 1);
            continue;
        }
        ctx.save();
        ctx.globalAlpha = p.life;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    // Floating Texts
    for (let i = floatingTexts.length - 1; i >= 0; i--) {
        const ft = floatingTexts[i];
        ft.y -= 0.8;
        ft.life -= 0.022;
        if (ft.life <= 0) {
            floatingTexts.splice(i, 1);
            continue;
        }
        ctx.save();
        ctx.globalAlpha = ft.life;
        ctx.fillStyle = ft.color;
        ctx.font = 'bold 15px Cairo';
        ctx.textAlign = 'center';
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
    }
}

function triggerGameOver() {
    isGameOver = true;
    sfx.gameOver();
    createExplosion(snake[0].x, snake[0].y, '#ff3b5c', 30);
    draw(performance.now());

    document.getElementById('final-score').textContent = score;
    document.getElementById('final-high-score').textContent = highScore;
    document.getElementById('apples-eaten').textContent = applesEaten;
    gameOverScreen.classList.add('active');
}

// Controls
function queueDirection(newDir) {
    const lastDir = inputQueue.length > 0 ? inputQueue[inputQueue.length - 1] : direction;
    if (newDir.x + lastDir.x === 0 && newDir.y + lastDir.y === 0) return; // prevent 180 turn
    if (newDir.x === lastDir.x && newDir.y === lastDir.y) return;
    if (inputQueue.length < 2) {
        inputQueue.push(newDir);
    }
}

window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
        e.preventDefault();
    }
    if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
        togglePause();
        return;
    }
    switch (e.key) {
        case 'ArrowUp': case 'w': case 'W':
            queueDirection({ x: 0, y: -1 }); break;
        case 'ArrowDown': case 's': case 'S':
            queueDirection({ x: 0, y: 1 }); break;
        case 'ArrowLeft': case 'a': case 'A':
            queueDirection({ x: -1, y: 0 }); break;
        case 'ArrowRight': case 'd': case 'D':
            queueDirection({ x: 1, y: 0 }); break;
    }
});

// Touch Swipe Controls
let touchStartX = 0;
let touchStartY = 0;
canvas.addEventListener('touchstart', e => {
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
}, { passive: true });

canvas.addEventListener('touchend', e => {
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = e.changedTouches[0].clientY - touchStartY;
    if (Math.abs(dx) < 20 && Math.abs(dy) < 20) return;
    if (Math.abs(dx) > Math.abs(dy)) {
        queueDirection(dx > 0 ? { x: 1, y: 0 } : { x: -1, y: 0 });
    } else {
        queueDirection(dy > 0 ? { x: 0, y: 1 } : { x: 0, y: -1 });
    }
}, { passive: true });

// On-screen D-Pad
document.querySelectorAll('.d-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        const dir = btn.dataset.dir;
        if (dir === 'UP') queueDirection({ x: 0, y: -1 });
        if (dir === 'DOWN') queueDirection({ x: 0, y: 1 });
        if (dir === 'LEFT') queueDirection({ x: -1, y: 0 });
        if (dir === 'RIGHT') queueDirection({ x: 1, y: 0 });
    });
});

function togglePause() {
    if (!gameStarted || isGameOver) return;
    isPaused = !isPaused;
    if (isPaused) {
        pauseScreen.classList.add('active');
    } else {
        pauseScreen.classList.remove('active');
        lastMoveTime = performance.now();
    }
}

// Button Listeners
document.getElementById('start-btn').addEventListener('click', initGame);
document.getElementById('restart-btn').addEventListener('click', initGame);
document.getElementById('restart-pause-btn').addEventListener('click', initGame);
document.getElementById('resume-btn').addEventListener('click', togglePause);
document.getElementById('pause-btn').addEventListener('click', togglePause);

document.getElementById('sound-btn').addEventListener('click', (e) => {
    const on = sfx.toggle();
    e.target.textContent = on ? '🔊' : '🔇';
});
