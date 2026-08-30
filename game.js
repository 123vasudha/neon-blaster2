// ============================================
// game.js — Phaser 3 Shooting Game
// ============================================
// Features:
//   - Player movement (WASD / Arrow keys)
//   - Shoot bullets (click or Spacebar)
//   - Enemies spawn and chase player
//   - Collision detection
//   - Health system (start 100)
//   - Score tracking
//   - Game over screen with score save
// ============================================

// ── Constants ────────────────────────────────
const GAME_WIDTH  = window.innerWidth;
const GAME_HEIGHT = window.innerHeight - 40; // 40px for HUD bar

const PLAYER_SPEED    = 200;
const BULLET_SPEED    = 450;
const ENEMY_SPEED_MIN = 60;
const ENEMY_SPEED_MAX = 130;
const SPAWN_INTERVAL  = 1500;  // ms between enemy spawns
const SHOOT_COOLDOWN  = 250;   // ms between shots

// ============================================
// SCENE 1: GameScene — The actual gameplay
// ============================================
class GameScene extends Phaser.Scene {
  constructor() {
    super({ key: 'GameScene' });
  }

  // ── Preload: load assets ──────────────────
  preload() {
    // We'll draw everything with graphics — no external images needed.
    // This keeps setup simple and beginner-friendly!
  }

  // ── Create: set up objects ────────────────
  create() {
    this.score      = 0;
    this.health     = 100;
    this.gameOver   = false;
    this.lastShot   = 0;        // Timestamp of last bullet fired
    this.spawnTimer = 0;        // Tracks spawn interval

    // ── Draw the game background ──────────────
    this.createBackground();

    // ── Create player (simple triangle ship) ─
    this.player = this.createPlayer();

    // ── Groups for bullets and enemies ────────
    // Groups allow easy collision checking and looping
    this.bullets  = this.add.group();
    this.enemies  = this.add.group();

    // ── Input ─────────────────────────────────
    // Phaser's built-in keyboard manager
    this.cursors = this.input.keyboard.createCursorKeys();
    this.wasd    = this.input.keyboard.addKeys({
      up:    Phaser.Input.Keyboard.KeyCodes.W,
      down:  Phaser.Input.Keyboard.KeyCodes.S,
      left:  Phaser.Input.Keyboard.KeyCodes.A,
      right: Phaser.Input.Keyboard.KeyCodes.D,
    });
    this.spaceKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);

    // Mouse click to shoot toward cursor
    this.input.on('pointerdown', (pointer) => {
      this.shootToward(pointer.x, pointer.y + 40); // +40 offset for HUD bar
    });

    // ── Particle effect for explosions ────────
    // We'll manually create a small burst instead of a particle system
    this.explosions = this.add.group();

    // ── Damage flash overlay ──────────────────
    this.damageFlash = this.add.rectangle(
      GAME_WIDTH / 2, GAME_HEIGHT / 2,
      GAME_WIDTH, GAME_HEIGHT,
      0xff0000, 0
    );
    this.damageFlash.setDepth(50);

    // ── Start spawning enemies ─────────────────
    this.spawnEnemy(); // Spawn one immediately
    this.enemySpawnEvent = this.time.addEvent({
      delay: SPAWN_INTERVAL,
      callback: this.spawnEnemy,
      callbackScope: this,
      loop: true,
    });

    // Update HUD with initial values
    if (typeof updateHUD === 'function') updateHUD(0, 100);
  }

  // ── Update: runs every frame ──────────────
  update(time) {
    if (this.gameOver) return;

    this.handlePlayerMovement();
    this.handleShooting(time);
    this.moveEnemies();
    this.checkCollisions();
    this.cleanupBullets();
  }

  // ─────────────────────────────────────────
  //  BACKGROUND
  // ─────────────────────────────────────────
  createBackground() {
    // Dark background
    this.add.rectangle(GAME_WIDTH/2, GAME_HEIGHT/2, GAME_WIDTH, GAME_HEIGHT, 0x050a0f);

    // Draw faint grid lines
    const gfx = this.add.graphics();
    gfx.lineStyle(1, 0x0a2030, 0.5);
    for (let x = 0; x < GAME_WIDTH; x += 50) {
      gfx.moveTo(x, 0); gfx.lineTo(x, GAME_HEIGHT);
    }
    for (let y = 0; y < GAME_HEIGHT; y += 50) {
      gfx.moveTo(0, y); gfx.lineTo(GAME_WIDTH, y);
    }
    gfx.strokePath();

    // Draw some random "stars"
    const stars = this.add.graphics();
    stars.fillStyle(0x00f5ff, 0.4);
    for (let i = 0; i < 80; i++) {
      const x = Phaser.Math.Between(0, GAME_WIDTH);
      const y = Phaser.Math.Between(0, GAME_HEIGHT);
      stars.fillRect(x, y, 1, 1);
    }
  }

  // ─────────────────────────────────────────
  //  PLAYER
  // ─────────────────────────────────────────
  createPlayer() {
    // Draw a neon triangle as the player ship
    const gfx = this.add.graphics();
    gfx.lineStyle(2, 0x00f5ff, 1);
    gfx.fillStyle(0x003040, 1);

    // Triangle pointing up: top, bottom-right, bottom-left
    gfx.fillTriangle(0, -18, 14, 14, -14, 14);
    gfx.strokeTriangle(0, -18, 14, 14, -14, 14);

    // Engine glow dot
    gfx.fillStyle(0x39ff14, 1);
    gfx.fillRect(-3, 10, 6, 6);

    // Convert graphics to a texture so we can use it as a sprite
    gfx.generateTexture('player', 30, 34);
    gfx.destroy();

    const player = this.physics.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, 'player');
    player.setCollideWorldBounds(true); // Stay inside the canvas
    player.setDepth(10);
    return player;
  }

  // ─────────────────────────────────────────
  //  PLAYER MOVEMENT
  // ─────────────────────────────────────────
  handlePlayerMovement() {
    const p = this.player;
    let vx = 0, vy = 0;

    // Check WASD and Arrow keys
    if (this.cursors.left.isDown  || this.wasd.left.isDown)  vx = -PLAYER_SPEED;
    if (this.cursors.right.isDown || this.wasd.right.isDown) vx =  PLAYER_SPEED;
    if (this.cursors.up.isDown    || this.wasd.up.isDown)    vy = -PLAYER_SPEED;
    if (this.cursors.down.isDown  || this.wasd.down.isDown)  vy =  PLAYER_SPEED;

    // Normalize diagonal movement (so diagonal isn't faster)
    if (vx !== 0 && vy !== 0) {
      vx *= 0.707;
      vy *= 0.707;
    }

    p.setVelocity(vx, vy);

    // Rotate player to face mouse cursor
    const pointer = this.input.activePointer;
    // pointer.y is relative to the full page; subtract HUD height
    const angle = Phaser.Math.Angle.Between(p.x, p.y, pointer.x, pointer.y + 40);
    p.setRotation(angle + Math.PI / 2); // +90° because texture points "up"
  }

  // ─────────────────────────────────────────
  //  SHOOTING
  // ─────────────────────────────────────────
  handleShooting(time) {
    // Spacebar shoots forward (upward = current facing direction)
    if (Phaser.Input.Keyboard.JustDown(this.spaceKey)) {
      const pointer = this.input.activePointer;
      this.shootToward(pointer.x, pointer.y + 40, time);
    }
  }

  shootToward(targetX, targetY, time) {
    time = time || this.time.now;

    // Enforce cooldown — can't shoot faster than SHOOT_COOLDOWN ms
    if (time - this.lastShot < SHOOT_COOLDOWN) return;
    this.lastShot = time;

    // Draw a neon bullet texture (once)
    if (!this.textures.exists('bullet')) {
      const g = this.add.graphics();
      g.fillStyle(0x00f5ff, 1);
      g.fillRect(0, 0, 4, 12);
      g.generateTexture('bullet', 4, 12);
      g.destroy();
    }

    const bullet = this.physics.add.image(this.player.x, this.player.y, 'bullet');
    bullet.setDepth(8);

    // Calculate angle from player to target point
    const angle = Phaser.Math.Angle.Between(this.player.x, this.player.y, targetX, targetY);
    bullet.setRotation(angle + Math.PI / 2);

    // Set velocity in the direction of the angle
    this.physics.velocityFromAngle(
      Phaser.Math.RadToDeg(angle),
      BULLET_SPEED,
      bullet.body.velocity
    );

    this.bullets.add(bullet);

    // Muzzle flash effect
    this.flashAt(this.player.x, this.player.y, 0x00f5ff);
  }

  // ─────────────────────────────────────────
  //  ENEMIES
  // ─────────────────────────────────────────
  spawnEnemy() {
    if (this.gameOver) return;

    // Draw enemy texture (once)
    if (!this.textures.exists('enemy')) {
      const g = this.add.graphics();
      g.fillStyle(0xff2052, 1);
      g.lineStyle(1, 0xff6080, 1);
      // Diamond shape
      g.fillTriangle(0, -16, 14, 0, 0, 16);
      g.fillTriangle(0, -16, -14, 0, 0, 16);
      g.strokeTriangle(0, -16, 14, 0, 0, 16);
      g.strokeTriangle(0, -16, -14, 0, 0, 16);
      g.generateTexture('enemy', 28, 32);
      g.destroy();
    }

    // Randomly choose a spawn edge (top, bottom, left, right)
    const edge = Phaser.Math.Between(0, 3);
    let x, y;
    if (edge === 0) { x = Phaser.Math.Between(0, GAME_WIDTH);  y = -20; }              // top
    if (edge === 1) { x = Phaser.Math.Between(0, GAME_WIDTH);  y = GAME_HEIGHT + 20; } // bottom
    if (edge === 2) { x = -20;              y = Phaser.Math.Between(0, GAME_HEIGHT); } // left
    if (edge === 3) { x = GAME_WIDTH + 20;  y = Phaser.Math.Between(0, GAME_HEIGHT); } // right

    const enemy = this.physics.add.image(x, y, 'enemy');
    enemy.setDepth(9);
    // Store its speed as a custom property
    enemy.speed = Phaser.Math.Between(ENEMY_SPEED_MIN, ENEMY_SPEED_MAX);

    this.enemies.add(enemy);
  }

  // Move each enemy toward the player every frame
  moveEnemies() {
    this.enemies.getChildren().forEach(enemy => {
      // Calculate angle from enemy to player
      const angle = Phaser.Math.Angle.Between(enemy.x, enemy.y, this.player.x, this.player.y);
      enemy.setRotation(angle + Math.PI / 2);

      // Move in that direction at the enemy's speed
      this.physics.velocityFromAngle(
        Phaser.Math.RadToDeg(angle),
        enemy.speed,
        enemy.body.velocity
      );
    });
  }

  // ─────────────────────────────────────────
  //  COLLISION DETECTION
  // ─────────────────────────────────────────
  checkCollisions() {
    // ── Bullet hits enemy ──────────────────
    this.bullets.getChildren().forEach(bullet => {
      this.enemies.getChildren().forEach(enemy => {
        if (Phaser.Math.Distance.Between(bullet.x, bullet.y, enemy.x, enemy.y) < 20) {
          this.killEnemy(enemy);
          bullet.destroy();
        }
      });
    });

    // ── Enemy touches player ───────────────
    this.enemies.getChildren().forEach(enemy => {
      if (Phaser.Math.Distance.Between(enemy.x, enemy.y, this.player.x, this.player.y) < 22) {
        this.takeDamage(20);
        enemy.destroy();
      }
    });
  }

  // ── Called when a bullet kills an enemy ──
  killEnemy(enemy) {
    this.flashAt(enemy.x, enemy.y, 0xff2052);
    enemy.destroy();

    // Increase score
    this.score += 10;
    if (typeof updateHUD === 'function') updateHUD(this.score, this.health);
  }

  // ── Called when enemy touches player ─────
  takeDamage(amount) {
    this.health = Math.max(0, this.health - amount);
    if (typeof updateHUD === 'function') updateHUD(this.score, this.health);

    // Flash red overlay on hit
    this.tweens.add({
      targets: this.damageFlash,
      alpha: { from: 0.35, to: 0 },
      duration: 300,
    });

    // Screen shake
    this.cameras.main.shake(150, 0.008);

    if (this.health <= 0) {
      this.triggerGameOver();
    }
  }

  // ─────────────────────────────────────────
  //  VISUAL EFFECTS
  // ─────────────────────────────────────────
  flashAt(x, y, color) {
    const flash = this.add.circle(x, y, 16, color, 0.8);
    flash.setDepth(20);
    this.tweens.add({
      targets: flash,
      scaleX: 2.5,
      scaleY: 2.5,
      alpha: 0,
      duration: 250,
      onComplete: () => flash.destroy(),
    });
  }

  // Remove off-screen bullets to save memory
  cleanupBullets() {
    this.bullets.getChildren().forEach(b => {
      if (b.x < -50 || b.x > GAME_WIDTH + 50 || b.y < -50 || b.y > GAME_HEIGHT + 50) {
        b.destroy();
      }
    });
  }

  // ─────────────────────────────────────────
  //  GAME OVER
  // ─────────────────────────────────────────
  async triggerGameOver() {
    this.gameOver = true;

    // Stop spawning enemies
    this.enemySpawnEvent.remove();
    this.player.setVelocity(0, 0);

    // Big explosion at player position
    for (let i = 0; i < 8; i++) {
      const delay = i * 80;
      this.time.delayedCall(delay, () => {
        const ox = Phaser.Math.Between(-30, 30);
        const oy = Phaser.Math.Between(-30, 30);
        this.flashAt(this.player.x + ox, this.player.y + oy, 0xff6000);
      });
    }
    this.player.destroy();

    // Stop all enemies
    this.enemies.getChildren().forEach(e => e.setVelocity(0, 0));

    // Save score to backend
    let savedMsg = '';
    if (typeof saveScore === 'function') {
      const result = await saveScore(this.score);
      savedMsg = result.success ? '✅ Score saved!' : '⚠ Score not saved (not logged in?)';
    }

    // Refresh leaderboard
    if (typeof refreshLeaderboard === 'function') {
      setTimeout(refreshLeaderboard, 800);
    }

    // Launch game-over overlay scene
    this.scene.launch('GameOverScene', { score: this.score, savedMsg });
    this.scene.pause();
  }
}

// ============================================
// SCENE 2: GameOverScene — Overlay on game over
// ============================================
class GameOverScene extends Phaser.Scene {
  constructor() {
    super({ key: 'GameOverScene' });
  }

  init(data) {
    this.finalScore = data.score  || 0;
    this.savedMsg   = data.savedMsg || '';
  }

  create() {
    const cx = GAME_WIDTH  / 2;
    const cy = GAME_HEIGHT / 2;

    // Semi-transparent dark overlay
    this.add.rectangle(cx, cy, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.75);

    // Glowing box
    const box = this.add.rectangle(cx, cy, 380, 280, 0x050a0f, 1);
    box.setStrokeStyle(2, 0xff2052);

    // "GAME OVER" text
    this.add.text(cx, cy - 100, 'GAME OVER', {
      fontFamily: 'Orbitron',
      fontSize: '36px',
      color: '#ff2052',
      shadow: { offsetX: 0, offsetY: 0, color: '#ff2052', blur: 20, fill: true },
    }).setOrigin(0.5);

    // Score display
    this.add.text(cx, cy - 30, `SCORE: ${this.finalScore}`, {
      fontFamily: 'Orbitron',
      fontSize: '22px',
      color: '#00f5ff',
    }).setOrigin(0.5);

    // Saved message
    if (this.savedMsg) {
      this.add.text(cx, cy + 20, this.savedMsg, {
        fontFamily: 'Share Tech Mono',
        fontSize: '14px',
        color: '#5a8a99',
      }).setOrigin(0.5);
    }

    // Restart button
    const restartBtn = this.add.text(cx, cy + 80, '[ PLAY AGAIN ]', {
      fontFamily: 'Orbitron',
      fontSize: '16px',
      color: '#39ff14',
      padding: { x: 20, y: 10 },
      shadow: { offsetX: 0, offsetY: 0, color: '#39ff14', blur: 10, fill: true },
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    // Logout button
    const logoutBtnText = this.add.text(cx, cy + 125, '[ LOG OUT ]', {
      fontFamily: 'Orbitron',
      fontSize: '13px',
      color: '#ff2052',
      padding: { x: 20, y: 8 },
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    // Hover effects
    restartBtn.on('pointerover',  () => restartBtn.setAlpha(0.7));
    restartBtn.on('pointerout',   () => restartBtn.setAlpha(1));
    restartBtn.on('pointerdown',  () => this.restartGame());

    logoutBtnText.on('pointerover',  () => logoutBtnText.setAlpha(0.7));
    logoutBtnText.on('pointerout',   () => logoutBtnText.setAlpha(1));
    logoutBtnText.on('pointerdown',  () => { if (typeof logout === 'function') logout(); });
  }

  restartGame() {
    // Reset HUD
    if (typeof updateHUD === 'function') updateHUD(0, 100);
    // Stop this overlay and restart the game scene
    this.scene.stop('GameOverScene');
    this.scene.stop('GameScene');
    this.scene.start('GameScene');
  }
}

// ============================================
// PHASER GAME CONFIGURATION
// ============================================
const config = {
  type: Phaser.AUTO,         // Use WebGL if available, fall back to Canvas
  width:  GAME_WIDTH,
  height: GAME_HEIGHT,
  backgroundColor: '#050a0f',
  parent: 'game-canvas',     // Mount inside the #game-canvas div
  physics: {
    default: 'arcade',       // Simple and fast — perfect for 2D shooters
    arcade: {
      gravity: { y: 0 },     // No gravity — top-down game
      debug: false,          // Set to true to see hitboxes
    },
  },
  scene: [GameScene, GameOverScene],
};

// Create the Phaser game instance
// (Only start if the player is logged in — checked by index.html)
let game;
if (typeof isLoggedIn === 'function' && isLoggedIn()) {
  game = new Phaser.Game(config);
}
