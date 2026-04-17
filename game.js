// Canvas setup
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// Load player image
const playerImage = new Image();
playerImage.src = 'main.jpg';

// Load boss image
const bossImage = new Image();
bossImage.src = 'boss.jpg';

// Game variables
let score = 0;
let coinsCollected = 0;
let totalCoins = 8;
let gameWon = false;
let gameOver = false;
let bullets = [];
let playerBullets = [];
let enemies = [];
let powerUps = [];
let boss = null;
let lives = 3;
let currentWeapon = 'rifle';

// Player object
const player = {
    x: 50,
    y: 450,
    width: 30,
    height: 40,
    velocityY: 0,
    velocityX: 0,
    speed: 5,
    jumpPower: 15,
    isJumping: false,
    isWallClinging: false,
    wallDirection: 0,
    color: '#FF0000',
    shootCooldown: 0,
    maxHealth: 100,
    health: 100,
    shootDirection: { x: 1, y: 0 }, // 8-directional shooting
    weaponLevel: 1,
    rapidFireTimer: 0,
    hasRapidFire: false
};

// Gravity
const gravity = 0.6;

// Keyboard input
const keys = {};
let lastShootDir = { x: 1, y: 0 };

window.addEventListener('keydown', (e) => {
    keys[e.key] = true;
    
    // Update shooting direction based on input
    let dirX = 0, dirY = 0;
    
    if (keys['w'] || keys['W']) dirY = -1;
    if (keys['s'] || keys['S']) dirY = 1;
    if (keys['d'] || keys['D']) dirX = 1;
    if (keys['a'] || keys['A']) dirX = -1;
    
    // Default to right if moving right, left if moving left
    if (dirX !== 0 || dirY !== 0) {
        lastShootDir = { 
            x: dirX || (keys['d'] || keys['D'] ? 1 : -1), 
            y: dirY 
        };
        player.shootDirection = { ...lastShootDir };
    }
});

window.addEventListener('keyup', (e) => {
    keys[e.key] = false;
});

// Platform class
class Platform {
    constructor(x, y, width, height, color = '#8B4513') {
        this.x = x;
        this.y = y;
        this.width = width;
        this.height = height;
        this.color = color;
    }

    draw() {
        ctx.fillStyle = this.color;
        ctx.fillRect(this.x, this.y, this.width, this.height);
        // Add border
        ctx.strokeStyle = '#654321';
        ctx.lineWidth = 2;
        ctx.strokeRect(this.x, this.y, this.width, this.height);
    }
}

// Power-Up class
class PowerUp {
    constructor(x, y, type) {
        this.x = x;
        this.y = y;
        this.width = 20;
        this.height = 20;
        this.type = type; // 'health', 'rapidfire', 'weapon'
        this.collected = false;
        this.bobOffset = 0;
        this.color = type === 'health' ? '#FF0000' : (type === 'rapidfire' ? '#FFD700' : '#00FF00');
    }

    update() {
        this.bobOffset += 0.1;
    }

    draw() {
        ctx.save();
        ctx.translate(this.x + this.width / 2, this.y + Math.sin(this.bobOffset) * 5);
        ctx.fillStyle = this.color;
        ctx.fillRect(-this.width / 2, -this.height / 2, this.width, this.height);
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.strokeRect(-this.width / 2, -this.height / 2, this.width, this.height);
        ctx.restore();
    }

    isCollected(playerX, playerY, playerWidth, playerHeight) {
        return (
            playerX < this.x + this.width &&
            playerX + playerWidth > this.x &&
            playerY < this.y + this.height &&
            playerY + playerHeight > this.y
        );
    }
}

// Enemy type 1: Gunner (shoots back)
class Gunner {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.width = 25;
        this.height = 30;
        this.speed = 1.5;
        this.direction = 1;
        this.color = '#FF6B6B';
        this.shootTimer = 0;
        this.shootInterval = 100;
        this.hp = 2;
        this.maxHp = 2;
    }

    update() {
        this.x += this.speed * this.direction;
        if (this.x <= 50 || this.x >= canvas.width - 50) {
            this.direction *= -1;
        }
        
        this.shootTimer++;
        if (this.shootTimer % this.shootInterval === 0) {
            this.shoot();
        }
    }

    shoot() {
        const shootDir = this.x < player.x ? 1 : -1;
        bullets.push(new EnemyBullet(this.x + this.width / 2, this.y + this.height / 2, shootDir, 0));
    }

    draw() {
        ctx.fillStyle = this.color;
        ctx.fillRect(this.x, this.y, this.width, this.height);
        // Draw eyes
        ctx.fillStyle = 'white';
        ctx.fillRect(this.x + 5, this.y + 8, 4, 4);
        ctx.fillRect(this.x + 16, this.y + 8, 4, 4);
        // Draw gun
        ctx.strokeStyle = '#333';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(this.x + this.width, this.y + this.height / 2);
        ctx.lineTo(this.x + this.width + 8, this.y + this.height / 2);
        ctx.stroke();
    }
}

// Enemy type 2: Jumper
class Jumper {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.width = 20;
        this.height = 25;
        this.velocityY = 0;
        this.speed = 2;
        this.direction = 1;
        this.color = '#4ECDC4';
        this.jumpPower = 12;
        this.onGround = true;
        this.hp = 1;
        this.maxHp = 1;
    }

    update() {
        this.x += this.speed * this.direction;
        
        // Boundaries
        if (this.x <= 50 || this.x >= canvas.width - 50) {
            this.direction *= -1;
        }
        
        // Gravity
        this.velocityY += gravity;
        this.y += this.velocityY;
        
        // Jump randomly
        if (Math.random() < 0.02 && this.onGround) {
            this.velocityY = -this.jumpPower;
            this.onGround = false;
        }
        
        // Check platform collision
        this.onGround = false;
        platforms.forEach(platform => {
            if (this.velocityY >= 0 &&
                this.y + this.height <= platform.y + 5 &&
                this.y + this.height >= platform.y - 10 &&
                this.x < platform.x + platform.width &&
                this.x + this.width > platform.x
            ) {
                this.y = platform.y - this.height;
                this.velocityY = 0;
                this.onGround = true;
            }
        });
    }

    draw() {
        ctx.fillStyle = this.color;
        ctx.fillRect(this.x, this.y, this.width, this.height);
        // Draw eyes
        ctx.fillStyle = '#333';
        ctx.fillRect(this.x + 3, this.y + 5, 3, 3);
        ctx.fillRect(this.x + 14, this.y + 5, 3, 3);
    }
}

// Enemy Bullet class
class EnemyBullet {
    constructor(x, y, vx, vy) {
        this.x = x;
        this.y = y;
        this.vx = vx * 4;
        this.vy = vy * 4;
        this.radius = 5;
        this.color = '#FF6666';
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;
    }

    draw() {
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fill();
    }

    isOutOfBounds() {
        return this.x < 0 || this.x > canvas.width || this.y < 0 || this.y > canvas.height;
    }
}

// Bullet class (Player bullets - 8 directional)
class Bullet {
    constructor(x, y, dirX, dirY) {
        this.x = x;
        this.y = y;
        this.dirX = dirX;
        this.dirY = dirY;
        this.radius = 5;
        this.speed = 8;
        this.color = '#FFD700';
        // Normalize direction for diagonal shots
        const magnitude = Math.sqrt(dirX * dirX + dirY * dirY) || 1;
        this.dirX /= magnitude;
        this.dirY /= magnitude;
    }

    update() {
        this.x += this.speed * this.dirX;
        this.y += this.speed * this.dirY;
    }

    draw() {
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FF8800';
        ctx.lineWidth = 1;
        ctx.stroke();
    }

    isOutOfBounds() {
        return this.x < -10 || this.x > canvas.width + 10 || this.y < -10 || this.y > canvas.height + 10;
    }
}

// Boss class (Enhanced Contra-style)
class Boss {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.width = 60;
        this.height = 70;
        this.hp = 15;
        this.maxHP = 15;
        this.speed = 3;
        this.direction = 1;
        this.velocityY = 0;
        this.velocityX = 0;
        this.color = '#FF0000';
        this.shootTimer = 0;
        this.shootInterval = 40;
        this.phase = 1; // Boss has different phases
        this.patternTimer = 0;
        this.moveTimer = 0;
        this.movePattern = 0;
    }

    update() {
        this.moveTimer++;
        
        // Speed increases with each phase
        const speedMultiplier = this.phase === 1 ? 1 : this.phase === 2 ? 1.5 : 2;
        const currentSpeed = this.speed * speedMultiplier;
        
        // Pattern-based movement (changes every 100 frames)
        this.movePattern = Math.floor(this.moveTimer / 100) % 4;
        
        // Horizontal movement with pattern variation
        if (this.movePattern === 0) {
            // Simple left-right
            this.x += currentSpeed * this.direction;
        } else if (this.movePattern === 1) {
            // Diagonal down-right
            this.x += currentSpeed * this.direction;
            this.velocityY = 1.5;
        } else if (this.movePattern === 2) {
            // Zigzag
            this.x += currentSpeed * this.direction * 1.2;
            this.velocityY = Math.sin(this.moveTimer * 0.1) * 2;
        } else {
            // Wide sweep
            this.x += currentSpeed * this.direction * 0.8;
            this.velocityY = Math.sin(this.moveTimer * 0.08) * 3;
        }
        
        // Change direction at edges (wider range)
        if (this.x <= 80 || this.x + this.width >= canvas.width - 80) {
            this.direction *= -1;
        }
        
        // Apply vertical velocity
        this.y += this.velocityY;
        
        // Keep within bounds with more room
        this.y = Math.max(30, Math.min(this.y, 300));

        // Shooting logic with patterns
        this.shootTimer++;
        if (this.shootTimer % this.shootInterval === 0) {
            this.shoot();
        }

        // Change phase based on HP
        this.phase = this.hp > this.maxHP * 2/3 ? 1 : this.hp > this.maxHP / 3 ? 2 : 3;
    }

    shoot() {
        if (this.phase === 1) {
            // Basic pattern: 3 directions
            bullets.push(new EnemyBullet(this.x + this.width / 2, this.y + this.height, 0, 1));
            bullets.push(new EnemyBullet(this.x + this.width / 2, this.y + this.height / 2, 0.5, 0.3));
            bullets.push(new EnemyBullet(this.x + this.width / 2, this.y + this.height / 2, -0.5, 0.3));
        } else if (this.phase === 2) {
            // Spread pattern: 5 shots
            for (let i = -2; i <= 2; i++) {
                const angle = (i * Math.PI / 8);
                bullets.push(new EnemyBullet(this.x + this.width / 2, this.y + this.height, Math.sin(angle), Math.cos(angle) + 0.3));
            }
        } else {
            // Intense pattern: rapid spread
            for (let i = 0; i < 360; i += 45) {
                const angle = i * Math.PI / 180;
                bullets.push(new EnemyBullet(this.x + this.width / 2, this.y + this.height / 2, Math.cos(angle) * 0.6, Math.sin(angle) * 0.6));
            }
        }
    }

    draw() {
        // Draw boss image if loaded
        if (bossImage.complete) {
            ctx.drawImage(bossImage, this.x, this.y, this.width, this.height);
        } else {
            // Fallback while image is loading - draw as rectangle with pattern
            ctx.fillStyle = this.color;
            ctx.fillRect(this.x, this.y, this.width, this.height);
            // Draw boss details
            ctx.fillStyle = '#FF6666';
            ctx.fillRect(this.x + 5, this.y + 10, this.width - 10, this.height - 20);
            // Eyes
            ctx.fillStyle = '#FFFF00';
            ctx.beginPath();
            ctx.arc(this.x + 15, this.y + 15, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(this.x + this.width - 15, this.y + 15, 5, 0, Math.PI * 2);
            ctx.fill();
        }

        // HP bar
        ctx.fillStyle = '#333333';
        ctx.fillRect(this.x - 10, this.y - 25, this.width + 20, 10);
        const hpPercent = Math.max(0, this.hp / this.maxHP);
        ctx.fillStyle = hpPercent > 0.5 ? '#00FF00' : hpPercent > 0.25 ? '#FFD700' : '#FF0000';
        ctx.fillRect(this.x - 10, this.y - 25, (this.width + 20) * hpPercent, 10);
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.strokeRect(this.x - 10, this.y - 25, this.width + 20, 10);
    }
}

class Coin {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.radius = 8;
        this.color = '#FFD700';
        this.bobOffset = 0;
        this.bobSpeed = 0.1;
    }

    update() {
        this.bobOffset += this.bobSpeed;
    }

    draw() {
        ctx.save();
        ctx.translate(this.x, this.y + Math.sin(this.bobOffset) * 5);
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FFA500';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
    }

    isCollected(playerX, playerY, playerWidth, playerHeight) {
        return (
            playerX < this.x + this.radius &&
            playerX + playerWidth > this.x - this.radius &&
            playerY < this.y + this.radius &&
            playerY + playerHeight > this.y - this.radius
        );
    }
}

// Create platforms - More challenging Contra-style level
const platforms = [
    new Platform(0, 550, canvas.width, 50, '#228B22'), // Ground - green for Contra style
    new Platform(150, 480, 120, 20, '#1a5c1a'),
    new Platform(350, 430, 130, 20, '#1a5c1a'),
    new Platform(600, 380, 140, 20, '#1a5c1a'),
    new Platform(150, 350, 100, 20, '#1a5c1a'),
    new Platform(450, 320, 110, 20, '#1a5c1a'),
    new Platform(750, 300, 130, 20, '#1a5c1a'),
    new Platform(250, 250, 100, 20, '#1a5c1a'),
    new Platform(600, 220, 120, 20, '#1a5c1a'),
    new Platform(850, 280, 100, 20, '#1a5c1a'),
];

// Create more varied enemies
const enemies_list = [
    new Gunner(300, 400),
    new Jumper(400, 350),
    new Gunner(550, 340),
    new Jumper(700, 300),
    new Gunner(800, 350),
];

// Create coins
const coins = [
    new Coin(200, 450),
    new Coin(400, 390),
    new Coin(700, 340),
    new Coin(300, 310),
    new Coin(600, 260),
    new Coin(900, 250),
    new Coin(150, 300),
    new Coin(550, 380),
];

// Create power-ups
const initialPowerUps = [
    new PowerUp(400, 350, 'health'),
    new PowerUp(650, 300, 'rapidfire'),
    new PowerUp(250, 280, 'health'),
    new PowerUp(750, 270, 'health'),
];

// Boss object
let boss_obj = new Boss(800, 150);

// Collision detection functions
function checkCollision(x, y, width, height, platform) {
    return (
        x < platform.x + platform.width &&
        x + width > platform.x &&
        y < platform.y + platform.height &&
        y + height > platform.y
    );
}

function checkCollisionCircle(x1, y1, w1, h1, x2, y2, w2, h2) {
    // Simple AABB collision
    return (
        x1 < x2 + w2 &&
        x1 + w1 > x2 &&
        y1 < y2 + h2 &&
        y1 + h1 > y2
    );
}

// Check if on platform
function isOnPlatform() {
    let onPlatform = false;
    platforms.forEach(platform => {
        if (
            player.velocityY >= 0 &&
            player.y + player.height <= platform.y + 5 &&
            player.y + player.height >= platform.y - 10 &&
            player.x < platform.x + platform.width &&
            player.x + player.width > platform.x
        ) {
            onPlatform = true;
            player.y = platform.y - player.height;
            player.velocityY = 0;
            player.isJumping = false;
        }
    });
    return onPlatform;
}

// Update player
function updatePlayer() {
    // Horizontal movement
    let moveDirection = 0;
    if (keys['a'] || keys['A']) moveDirection = -1;
    if (keys['d'] || keys['D']) moveDirection = 1;
    
    player.x += moveDirection * player.speed;

    // Wall cling mechanic (like Contra)
    let onWall = false;
    if (moveDirection !== 0) {
        platforms.forEach(platform => {
            const wallX = moveDirection > 0 ? platform.x + platform.width : platform.x;
            const checkX = moveDirection > 0 ? player.x + player.width : player.x;
            
            if (Math.abs(checkX - wallX) < 3 &&
                player.y + player.height > platform.y &&
                player.y < platform.y + platform.height) {
                onWall = true;
                player.isWallClinging = true;
                player.wallDirection = moveDirection;
                if (player.velocityY > 0) {
                    player.velocityY *= 0.5; // Slow fall on wall
                }
            }
        });
    }
    
    if (!onWall) {
        player.isWallClinging = false;
    }

    // Enhanced shooting - 8 directional
    player.shootCooldown--;
    if (player.hasRapidFire) {
        player.rapidFireTimer--;
        if (player.rapidFireTimer <= 0) {
            player.hasRapidFire = false;
        }
    }
    
    const shootCooldown = player.hasRapidFire ? 5 : 15;
    
    if ((keys['j'] || keys['J']) && player.shootCooldown <= 0) {
        playerBullets.push(new Bullet(
            player.x + player.width / 2, 
            player.y + player.height / 2, 
            player.shootDirection.x,
            player.shootDirection.y
        ));
        player.shootCooldown = shootCooldown;
        score += 2;
    }

    // Jumping
    if ((keys[' '] || keys['w'] || keys['W']) && !player.isJumping) {
        player.velocityY = -player.jumpPower;
        player.isJumping = true;
    }

    // Wall jump
    if (player.isWallClinging && (keys[' ']) && !player.isJumping) {
        player.velocityY = -player.jumpPower;
        player.isJumping = true;
        player.x += player.wallDirection * -3; // Push off wall
    }

    // Apply gravity
    player.velocityY += gravity;
    if (!player.isWallClinging) {
        player.y += player.velocityY;
    } else {
        player.y += player.velocityY;
    }

    // Check platform collision
    isOnPlatform();

    // Boundaries
    if (player.x < 0) player.x = 0;
    if (player.x + player.width > canvas.width) player.x = canvas.width - player.width;

    // Fall off screen - lose health
    if (player.y > canvas.height) {
        loseHealth(50);
    }

    // Coin collection
    coins.forEach((coin, index) => {
        if (coin.isCollected(player.x, player.y, player.width, player.height)) {
            coins.splice(index, 1);
            coinsCollected++;
            score += 100;
            document.getElementById('coins') ? document.getElementById('coins').textContent = coinsCollected : null;
        }
    });

    // Power-up collection
    powerUps.forEach((pup, index) => {
        if (pup.isCollected(player.x, player.y, player.width, player.height)) {
            powerUps.splice(index, 1);
            if (pup.type === 'health') {
                player.health = Math.min(player.maxHealth, player.health + 30);
                score += 50;
            } else if (pup.type === 'rapidfire') {
                player.hasRapidFire = true;
                player.rapidFireTimer = 300; // 5 seconds at 60 FPS
                score += 100;
            }
        }
    });

    // Enemy collision
    enemies_list.forEach(enemy => {
        if (checkCollisionCircle(player.x, player.y, player.width, player.height,
                               enemy.x, enemy.y, enemy.width, enemy.height)) {
            loseHealth(25);
        }
    });

    // Boss collision
    if (boss_obj &&
        checkCollisionCircle(player.x, player.y, player.width, player.height,
                          boss_obj.x, boss_obj.y, boss_obj.width, boss_obj.height)) {
        loseHealth(35);
    }

    // Enemy bullet collision
    bullets.forEach((bullet, bulletIndex) => {
        if (bullet instanceof EnemyBullet) {
            if (checkCollisionCircle(player.x, player.y, player.width, player.height,
                                   bullet.x, bullet.y, bullet.radius, bullet.radius)) {
                bullets.splice(bulletIndex, 1);
                loseHealth(20);
            }
        }
    });
}

function loseHealth(amount) {
    player.health -= amount;
    if (player.health <= 0) {
        lives--;
        if (lives <= 0) {
            gameOver = true;
        } else {
            resetPlayer();
        }
    }
}

function resetPlayer() {
    player.x = 50;
    player.y = 450;
    player.velocityY = 0;
    player.velocityX = 0;
    player.isJumping = false;
    player.isWallClinging = false;
    player.health = player.maxHealth;
}

function resetPlayer() {
    player.x = 50;
    player.y = 450;
    player.velocityY = 0;
    player.velocityX = 0;
    player.isJumping = false;
}

// Draw player
function drawPlayer() {
    // Draw image if loaded
    if (playerImage.complete) {
        ctx.save();
        if (player.shootDirection.x < 0) {
            ctx.scale(-1, 1);
            ctx.drawImage(playerImage, -player.x - player.width, player.y, player.width, player.height);
        } else {
            ctx.drawImage(playerImage, player.x, player.y, player.width, player.height);
        }
        ctx.restore();
    } else {
        // Fallback while image is loading
        ctx.fillStyle = player.color;
        ctx.fillRect(player.x + 5, player.y + 10, player.width - 10, player.height - 15);
        ctx.beginPath();
        ctx.arc(player.x + player.width / 2, player.y + 8, 8, 0, Math.PI * 2);
        ctx.fill();
        
        // Draw weapon indicator
        ctx.strokeStyle = '#FFD700';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(player.x + player.width / 2, player.y + player.height / 2);
        ctx.lineTo(
            player.x + player.width / 2 + player.shootDirection.x * 15,
            player.y + player.height / 2 + player.shootDirection.y * 15
        );
        ctx.stroke();
    }
    
    // Draw rapid fire indicator
    if (player.hasRapidFire) {
        ctx.fillStyle = 'rgba(255, 215, 0, 0.5)';
        ctx.beginPath();
        ctx.arc(player.x + player.width / 2, player.y + player.height / 2, player.width * 0.8, 0, Math.PI * 2);
        ctx.fill();
    }
}

// Main game loop
function gameLoop() {
    // Clear canvas - dark background for Contra style
    ctx.fillStyle = '#1a1a2e';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // Draw starfield background effect
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    for (let i = 0; i < 20; i++) {
        const x = (Date.now() / 20 + i * 50) % canvas.width;
        const y = (i * 30) % canvas.height;
        ctx.beginPath();
        ctx.arc(x, y, 1, 0, Math.PI * 2);
        ctx.fill();
    }

    if (!gameOver && !gameWon) {
        updatePlayer();

        // Update enemies
        enemies_list.forEach((enemy, index) => {
            enemy.update();
            
            // Enemy shooting at player
            if (enemy instanceof Gunner) {
                // Gunner handled in their update
            }
        });

        // Update boss
        if (boss_obj) {
            boss_obj.update();
        }

        // Update bullets (player)
        playerBullets.forEach((bullet, index) => {
            bullet.update();
            if (bullet.isOutOfBounds()) {
                playerBullets.splice(index, 1);
            }
        });

        // Update enemy bullets
        bullets.forEach((bullet, index) => {
            bullet.update();
            if (bullet.isOutOfBounds()) {
                bullets.splice(index, 1);
            }
        });

        // Check player bullet collision with enemies
        playerBullets.forEach((bullet, bulletIndex) => {
            enemies_list.forEach((enemy, enemyIndex) => {
                if (checkCollisionCircle(bullet.x - bullet.radius, bullet.y - bullet.radius, 
                                       bullet.radius * 2, bullet.radius * 2,
                                       enemy.x, enemy.y, enemy.width, enemy.height)) {
                    enemy.hp--;
                    playerBullets.splice(bulletIndex, 1);
                    score += 50;
                    
                    if (enemy.hp <= 0) {
                        enemies_list.splice(enemyIndex, 1);
                        score += 200;
                        // Drop power-up occasionally
                        if (Math.random() < 0.3) {
                            const pType = Math.random() < 0.5 ? 'health' : 'rapidfire';
                            powerUps.push(new PowerUp(enemy.x, enemy.y, pType));
                        }
                    }
                }
            });

            // Check player bullet collision with boss
            if (boss_obj &&
                checkCollisionCircle(bullet.x - bullet.radius, bullet.y - bullet.radius,
                                   bullet.radius * 2, bullet.radius * 2,
                                   boss_obj.x, boss_obj.y, boss_obj.width, boss_obj.height)) {
                playerBullets.splice(bulletIndex, 1);
                boss_obj.hp--;
                score += 100;

                if (boss_obj.hp <= 0) {
                    boss_obj = null;
                    score += 5000;
                }
            }
        });

        // Draw platforms
        platforms.forEach(platform => {
            platform.draw();
        });

        // Draw enemies
        enemies_list.forEach(enemy => {
            enemy.draw();
        });

        // Draw boss
        if (boss_obj) {
            boss_obj.draw();
        }

        // Draw coins
        coins.forEach(coin => {
            coin.update();
            coin.draw();
        });

        // Draw power-ups
        powerUps.forEach(pup => {
            pup.update();
            pup.draw();
        });

        // Draw player bullets
        playerBullets.forEach(bullet => {
            bullet.draw();
        });

        // Draw enemy bullets
        bullets.forEach(bullet => {
            bullet.draw();
        });

        // Draw player
        drawPlayer();

        // Check win condition - Victory when boss is defeated!
        if (!boss_obj) {
            gameWon = true;
        }

        // Update HUD
        document.getElementById('score').textContent = score;
        document.getElementById('health').textContent = Math.max(0, Math.ceil(player.health));
        document.getElementById('lives').textContent = lives;
        document.getElementById('level').textContent = '1';

    } else if (gameWon) {
        // Victory screen
        ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#00FF00';
        ctx.font = 'bold 50px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('CHIẾN THẮNG!', canvas.width / 2, canvas.height / 2 - 30);
        ctx.font = '30px Arial';
        ctx.fillText('Điểm: ' + score, canvas.width / 2, canvas.height / 2 + 40);
        ctx.font = '20px Arial';
        ctx.fillText('Nhấn F5 để chơi lại', canvas.width / 2, canvas.height / 2 + 100);

    } else if (gameOver) {
        // Game Over screen
        ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#FF0000';
        ctx.font = 'bold 50px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('GAME OVER', canvas.width / 2, canvas.height / 2 - 30);
        ctx.font = '30px Arial';
        ctx.fillText('Điểm: ' + score, canvas.width / 2, canvas.height / 2 + 40);
        ctx.font = '20px Arial';
        ctx.fillText('Nhấn F5 để chơi lại', canvas.width / 2, canvas.height / 2 + 100);
    }

    requestAnimationFrame(gameLoop);
}

// Initialize power-ups
powerUps = [...initialPowerUps];

// Start the game
gameLoop();
