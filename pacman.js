//board
let board;
const rowCount = 21;
const columnCount = 19;
const tileSize = 32;
const boardWidth = columnCount * tileSize;
const boardHeight = rowCount * tileSize;
let context;

//images
let blueGhostImage;
let orangeGhostImage;
let pinkGhostImage;
let redGhostImage;
let pacmanImage;
let pacmanOpenImage;
let pacmanClosedImage;
let wallImage;

//X = wall, O = skip, P = pac man, ' ' = food
//Ghosts: b = blue, o = orange, p = pink, r = red
const tileMap = [
  "XXXXXXXXXXXXXXXXXXX",
  "X        X        X",
  "X XX XXX X XXX XX X",
  "X                 X",
  "X XX X XXXXX X XX X",
  "X    X       X    X",
  "XXXX XXXX XXXX XXXX",
  "OOOX X       X XOOO",
  "XXXX X XXrXX X XXXX",
  "O       bpo       O",
  "XXXX X XXXXX X XXXX",
  "OOOX X       X XOOO",
  "XXXX X XXXXX X XXXX",
  "X        X        X",
  "X XX XXX X XXX XX X",
  "X  X     P     X  X",
  "XX X X XXXXX X X XX",
  "X    X   X   X    X",
  "X XXXXXX X XXXXXX X",
  "X                 X",
  "XXXXXXXXXXXXXXXXXXX",
];

const walls = new Set();
const foods = new Set();
const ghosts = new Set();
let pacman;

const directions = ["U", "D", "L", "R"]; //directions for the ghosts
let score = 0;
let lives = 3;
let gameOver = false;
let pacmanFrame = 0;
let gameIsRunning = false;

let pacmanChompSound;
let ghostSirenSound;
let introMusic;

let startScreenElement;

const GRID_CELL_SIZE = tileSize * 2; // Cell size for spatial partitioning
let wallGrid = new Map();

class Block {
  constructor(image, x, y, width, height) {
    this.image = image;
    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;

    this.startX = x;
    this.startY = y;

    this.direction = "R";
    this.velocityX = 0;
    this.velocityY = 0;
  }

  updateDirection(direction) {
    const prevDirection = this.direction;
    const prevX = this.x;
    const prevY = this.y;
    this.direction = direction;
    this.updateVelocity();

    // Check if the NEW direction immediately collides with a wall
    this.x += this.velocityX;
    this.y += this.velocityY;

    for (let wall of walls.values()) {
      if (collision(this, wall)) {
        this.x = prevX;
        this.y = prevY;
        this.direction = prevDirection;
        this.updateVelocity();
        return;
      }
    }
    // No collision: keep the new position for the look-ahead check (optional)
    this.x = prevX;
    this.y = prevY;
  }

  updateVelocity() {
    if (this.direction == "U") {
      this.velocityX = 0;
      this.velocityY = -tileSize / 4;
    } else if (this.direction == "D") {
      this.velocityX = 0;
      this.velocityY = tileSize / 4;
    } else if (this.direction == "L") {
      this.velocityX = -tileSize / 4;
      this.velocityY = 0;
    } else if (this.direction == "R") {
      this.velocityX = tileSize / 4;
      this.velocityY = 0;
    }
  }

  reset(isGhost = false) {
    this.x = this.startX;
    this.y = this.startY;
    this.velocityX = 0;
    this.velocityY = 0;

    if (isGhost) {
      this.direction = directions[Math.floor(Math.random() * 4)];
      this.updateVelocity();
    }
  }
}

function render() {
  draw();
  setTimeout(render, 50);
}

function loadImages() {
  wallImage = new Image();
  wallImage.src = "./wall.png";

  blueGhostImage = new Image();
  blueGhostImage.src = "./blueGhost.png";
  orangeGhostImage = new Image();
  orangeGhostImage.src = "./orangeGhost.png";
  pinkGhostImage = new Image();
  pinkGhostImage.src = "./pinkGhost.png";
  redGhostImage = new Image();
  redGhostImage.src = "./redGhost.png";

  pacmanImage = new Image();
  pacmanImage.src = "./pacman.png";
  pacmanOpenImage = new Image();
  pacmanOpenImage.src = "./pacmanOpen.png";
  pacmanClosedImage = new Image();
  pacmanClosedImage.src = "./pacmanClosed.png";
}

function loadMap() {
  walls.clear();
  foods.clear();
  ghosts.clear();

  for (let r = 0; r < rowCount; r++) {
    for (let c = 0; c < columnCount; c++) {
      const row = tileMap[r];
      const tileMapChar = row[c];

      const x = c * tileSize;
      const y = r * tileSize;

      if (tileMapChar == "X") {
        const wall = new Block(wallImage, x, y, tileSize, tileSize);
        walls.add(wall);
      } else if (tileMapChar == "b") {
        const ghost = new Block(blueGhostImage, x, y, tileSize, tileSize);
        ghosts.add(ghost);
      } else if (tileMapChar == "o") {
        const ghost = new Block(orangeGhostImage, x, y, tileSize, tileSize);
        ghosts.add(ghost);
      } else if (tileMapChar == "p") {
        const ghost = new Block(pinkGhostImage, x, y, tileSize, tileSize);
        ghosts.add(ghost);
      } else if (tileMapChar == "r") {
        const ghost = new Block(redGhostImage, x, y, tileSize, tileSize);
        ghosts.add(ghost);
      } else if (tileMapChar == "P") {
        pacman = new Block(pacmanImage, x, y, tileSize, tileSize);
      } else if (tileMapChar == " ") {
        const food = new Block(null, x + 14, y + 14, 4, 4);
        foods.add(food);
      }
    }
  }
}

function buildWallGrid() {
  wallGrid.clear();

  for (let wall of walls.values()) {
    // Determine which grid cell(s) this wall belongs to
    const gridX = Math.floor(wall.x / GRID_CELL_SIZE);
    const gridY = Math.floor(wall.y / GRID_CELL_SIZE);
    const key = `${gridX},${gridY}`;

    if (!wallGrid.has(key)) {
      wallGrid.set(key, new Set());
    }
    wallGrid.get(key).add(wall);
  }
}

function checkNearbyWalls(entity) {
  // Find the grid cell the entity is in
  const gridX = Math.floor(entity.x / GRID_CELL_SIZE);
  const gridY = Math.floor(entity.y / GRID_CELL_SIZE);

  // Check current and adjacent cells (3x3 grid around entity)
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      const key = `${gridX + dx},${gridY + dy}`;
      const nearbyWalls = wallGrid.get(key);

      if (nearbyWalls) {
        for (let wall of nearbyWalls.values()) {
          if (collision(entity, wall)) {
            return true;
          }
        }
      }
    }
  }
  return false;
}

function resetPositions() {
  pacman.reset(false);

  for (let ghost of ghosts.values()) {
    ghost.reset(true);
  }
}

window.onload = function () {
  board = document.getElementById("board");
  board.height = boardHeight;
  board.width = boardWidth;
  context = board.getContext("2d"); //used for drawing on the board

  startScreenElement = document.getElementById("theBody");

  pacmanChompSound = document.getElementById("pacmanChomp");
  ghostSirenSound = document.getElementById("ghostSiren");
  introMusic = document.getElementById("introMusic");

  if (startScreenElement) {
    startScreenElement.addEventListener("click", clickToStart);
  }

  loadImages();
  loadMap();
  buildWallGrid();
  render();
};

function update() {
  if (!gameIsRunning) {
    // If the game is not running, stop the loop
    return;
  } else if (gameOver == true) {
    gameIsRunning = false;
    ghostSirenSound.pause();
    pacmanChompSound.pause();
    score = 0;
    lives = 3;
    gameOver = false;
    foods.clear();
    loadMap();
    buildWallGrid();
    resetPositions();
    return;
  }

  let isPacmanMoving = pacman.velocityX !== 0 || pacman.velocityY !== 0;

  if (isPacmanMoving) {
    // If Pac-Man is moving, ensure the sound is playing
    if (pacmanChompSound.paused || pacmanChompSound.ended) {
      pacmanChompSound.currentTime = 0;
      pacmanChompSound.loop = true;
      pacmanChompSound.play().catch((error) => {
        console.log("Audio playback failed:", error);
      });
    }

    if (pacmanChompSound.currentTime > 0.4) {
      pacmanChompSound.currentTime = 0;
    }
  } else {
    pacmanChompSound.pause();
  }

  move();
  setTimeout(update, 50);
}

function draw() {
  context.clearRect(0, 0, board.width, board.height);

  let isPacmanMoving = pacman.velocityX !== 0 || pacman.velocityY !== 0;

  let currentPacmanImage;
  if (isPacmanMoving) {
    pacmanFrame++;

    if (pacmanFrame >= 6) {
      pacmanFrame = 0;
    }

    if (pacmanFrame < 2) {
      // Frames 0 and 1: Mouth Open
      currentPacmanImage = pacmanOpenImage;
    } else if (pacmanFrame < 4) {
      // Frames 2 and 3: Mouth Half Closed - Default Moving Position
      currentPacmanImage = pacmanImage;
    } else {
      // Frames 4 and 5: Mouth Closed
      currentPacmanImage = pacmanClosedImage;
    }
  } else {
    currentPacmanImage = pacmanImage;
    pacmanFrame = 2;
  }

  context.save();
  const h = tileSize / 2;

  context.translate(pacman.x + h, pacman.y + h);

  if (pacman.direction === "U") {
    context.rotate(-Math.PI / 2);
  } else if (pacman.direction === "D") {
    context.rotate(Math.PI / 2);
  } else if (pacman.direction === "L") {
    context.rotate(Math.PI);
  }
  context.drawImage(currentPacmanImage, -h, -h, tileSize, tileSize);
  context.restore();

  for (let ghost of ghosts.values()) {
    context.drawImage(ghost.image, ghost.x, ghost.y, ghost.width, ghost.height);
  }
  for (let wall of walls.values()) {
    context.drawImage(wall.image, wall.x, wall.y, wall.width, wall.height);
  }
  context.fillStyle = "white";
  for (let food of foods.values()) {
    context.fillRect(food.x, food.y, food.width, food.height);
  }

  //score
  context.fillStyle = "White";
  context.font = "14px sans-serif";
  if (gameOver) {
    context.fillText("Game Over:" + String(score), tileSize / 2, tileSize / 2);
  } else {
    context.fillText(
      "x" + String(lives) + " " + String(score),
      tileSize / 2,
      tileSize / 2,
    );
  }
}

function move() {
  pacman.x += pacman.velocityX;
  pacman.y += pacman.velocityY;

  //check wall collisions
  if (checkNearbyWalls(pacman)) {
    pacman.x -= pacman.velocityX;
    pacman.y -= pacman.velocityY;
    pacman.velocityX = 0;
    pacman.velocityY = 0;
  }

  // Teleport logic for pac-man
  if (pacman.x < 0) {
    pacman.x = boardWidth - tileSize; // Teleport to right side
  } else if (pacman.x > boardWidth - tileSize) {
    pacman.x = 0; // Teleport to left side
  }

  for (let ghost of ghosts.values()) {
    if (collision(ghost, pacman)) {
      lives -= 1;
      if (lives == 0) {
        gameOver = true;
        return;
      }
      resetPositions();
    }

    if (
      ghost.y == tileSize * 9 &&
      ghost.direction != "U" &&
      ghost.direction != "D"
    ) {
      ghost.updateDirection("U");
    }

    // Move ghost
    ghost.x += ghost.velocityX;
    ghost.y += ghost.velocityY;

    // Check wall collision
    if (checkNearbyWalls(ghost)) {
      ghost.x -= ghost.velocityX;
      ghost.y -= ghost.velocityY;
      const newDirection = directions[Math.floor(Math.random() * 4)];
      ghost.updateDirection(newDirection);
    }

    // Teleport through tunnels
    if (ghost.x < 0) {
      ghost.x = boardWidth - tileSize;
    } else if (ghost.x > boardWidth - tileSize) {
      ghost.x = 0;
    }
  }

  //check food collision
  let foodEaten = null;
  for (let food of foods.values()) {
    if (collision(pacman, food)) {
      console.log("COLLISION! Eating food at", food.x, food.y);
      foodEaten = food;
      score += 10;
      foods.delete(foodEaten);
      break;
    }
  }
  if (foods.size == 0) {
    loadMap();
    buildWallGrid();
    resetPositions();
  }
}

function movePacman(e) {
  if (!gameIsRunning) {
    return;
  }
  if (e.code == "ArrowUp" || e.code == "KeyW") {
    pacman.updateDirection("U");
  } else if (e.code == "ArrowDown" || e.code == "KeyS") {
    pacman.updateDirection("D");
  } else if (e.code == "ArrowLeft" || e.code == "KeyA") {
    pacman.updateDirection("L");
  } else if (e.code == "ArrowRight" || e.code == "KeyD") {
    pacman.updateDirection("R");
  }
}

function collision(a, b) {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

function clickToStart() {
  startIntroSequence();
}

function startIntroSequence() {
  resetPositions();
  gameIsRunning = false;
  board.addEventListener("click", handleInitialClick);
}

function handleInitialClick() {
  board.removeEventListener("click", handleInitialClick);
  startScreenElement.removeEventListener("click", clickToStart);

  if (introMusic) {
    introMusic.play().catch((error) => {
      console.log("Intro audio playback failed:", error);
      startGame();
    });
  } else {
    startGame();
  }

  // Set up the event listener to start the game when the sound ends
  if (introMusic) {
    introMusic.onended = startGame;
  }
}

function startGame() {
  if (gameIsRunning) return;

  gameIsRunning = true;
  update();

  // Start the ghost siren loop
  if (ghostSirenSound) {
    ghostSirenSound.loop = true;
    ghostSirenSound.play().catch((error) => {
      console.log("Siren audio playback failed:", error);
    });
  }

  // Setup the ghost initial movements
  for (let ghost of ghosts.values()) {
    const newDirection = directions[Math.floor(Math.random() * 4)];
    ghost.updateDirection(newDirection);
  }
  document.addEventListener("keydown", movePacman);
}
