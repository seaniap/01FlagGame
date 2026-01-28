const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const messageBox = document.getElementById('message-box');
const titleText = document.getElementById('title-text');
const descText = document.getElementById('desc-text');

let animationId;
let gameActive = false;
let frames = 0;

// 遊戲狀態
const gameState = {
    player: { x: 6, y: 14, targetX: 6, targetY: 14, isMoving: false, moveProgress: 0, width: 0.8, height: 0.8 },
    lanes: [], // 每一行的設定 (水、岸邊、木頭/紙船)
    particles: [] // 水花特效
};

// 初始化地圖結構 (0=岸邊, 1=水流向右, -1=水流向左)
function initMap() {
    gameState.lanes = [];
    // 從上到下 (y=0 是頂部)
    // 0-2: 頂部岸邊
    for(let i=0; i<3; i++) createLane(i, 'grass');
    
    // 3-12: 河流區域 (不同速度與方向)
    createLane(3, 'water', -1.5, 2); // 向左 (木頭)
    createLane(4, 'water', 1.0, 3);  // 向右 -> 改為紙船
    createLane(5, 'water', -2.0, 2); // 向左 (木頭)
    createLane(6, 'water', 0, 0);    // 休息區
    createLane(7, 'water', 1.5, 3);  // 向右 -> 改為紙船
    createLane(8, 'water', -1.2, 2); // 向左 (木頭)
    createLane(9, 'water', 0.8, 4);  // 向右 -> 改為紙船
    createLane(10, 'water', -2.5, 2); // 向左 (木頭)
    createLane(11, 'water', 1.8, 3);  // 向右 -> 改為紙船
    createLane(12, 'water', -1.2, 3); // 向左 (木頭)
    
    // 13-15: 底部起點
    for(let i=13; i<16; i++) createLane(i, 'grass');

    // 重置玩家
    gameState.player.x = 6;
    gameState.player.y = 14;
    gameState.player.targetX = 6;
    gameState.player.targetY = 14;
    gameState.player.isMoving = false;
    gameState.particles = [];
}

function createLane(row, type, speed = 0, density = 0) {
    let obstacles = [];
    if (type === 'water' && speed !== 0) {
        // 決定障礙物類型：向右(speed > 0)是紙船，向左是木頭
        let obsType = speed > 0 ? 'paper_boat' : 'log';
        
        // 生成障礙物
        let currentX = -2;
        while (currentX < COLS + 2) {
            // 木頭長度隨機 (2 到 4 格)
            let length = Math.floor(Math.random() * 3) + 2; 
            // 間隔
            let gap = Math.floor(Math.random() * 4) + 2;
            
            obstacles.push({
                x: currentX,
                y: row,
                width: length,
                type: obsType
            });
            currentX += length + gap;
        }
    } else if (row === 6) {
        // 中間休息島
        obstacles.push({x: 0, y: row, width: COLS, type: 'grass'});
    }

    gameState.lanes.push({
        row: row,
        type: type,
        speed: speed,
        obstacles: obstacles
    });
}

// --- 繪圖核心: 偽 3D Voxel 繪製 ---
function drawVoxelRect(x, y, w, h, colorTop, colorSide, heightOffset = 0) {
    const screenX = x * GRID_SIZE;
    const screenY = y * GRID_SIZE;
    const width = w * GRID_SIZE;
    const height = h * GRID_SIZE;
    const depth = VOXEL_DEPTH;

    // 陰影 (簡單的黑色半透明)
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.fillRect(screenX + 5, screenY + 5, width, height);

    // 側面 (厚度)
    ctx.fillStyle = colorSide;
    // 下側面
    ctx.fillRect(screenX, screenY + height - heightOffset, width, depth);

    // 頂面
    ctx.fillStyle = colorTop;
    ctx.fillRect(screenX, screenY - heightOffset, width, height);
    
    // 高光邊緣 (讓它看起來像塑膠/體素)
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 2;
    ctx.strokeRect(screenX, screenY - heightOffset, width, height);
}

// 專門繪製紙船的函式
function drawPaperBoat(x, y, w, h, heightOffset = 0) {
    const screenX = x * GRID_SIZE;
    const screenY = y * GRID_SIZE;
    const width = w * GRID_SIZE;
    const height = h * GRID_SIZE;
    const depth = VOXEL_DEPTH;
    const liftY = screenY - heightOffset;

    // 1. 陰影
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.fillRect(screenX + 5, screenY + 5, width, height);

    // 2. 船身底座 (類似 Voxel Rect，但用白色)
    ctx.fillStyle = COLORS.paperBoatSide;
    ctx.fillRect(screenX, screenY + height - heightOffset, width, depth); // 側面

    ctx.fillStyle = COLORS.paperBoat; // 頂面(船艙)
    ctx.fillRect(screenX, liftY, width, height);
    
    // 3. 船的細節：中間的三角形摺痕 (Paper Fold)
    // 畫一個梯形或三角形在中間，模擬紙船的突起
    const peakHeight = 12; 
    const sideMargin = 10;
    
    ctx.fillStyle = COLORS.paperBoatDark;
    ctx.beginPath();
    // 左下點
    ctx.moveTo(screenX + sideMargin, liftY + height/2);
    // 頂點 (中間偏上)
    ctx.moveTo(screenX + width/2, liftY - peakHeight);
    // 右下點
    ctx.lineTo(screenX + width - sideMargin, liftY + height/2);
    // 封閉
    ctx.lineTo(screenX + width/2, liftY + height - 5);
    ctx.lineTo(screenX + sideMargin, liftY + height/2);
    ctx.fill();
    
    // 增加一條摺痕線
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(0,0,0,0.1)';
    ctx.lineWidth = 2;
    ctx.moveTo(screenX + width/2, liftY - peakHeight);
    ctx.lineTo(screenX + width/2, liftY + height - 5);
    ctx.stroke();
}

function draw() {
    // 清空畫面
    ctx.fillStyle = COLORS.waterDark;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // 1. 繪製環境 (水與岸)
    gameState.lanes.forEach(lane => {
        if (lane.type === 'grass') {
            // 繪製整條草地
            drawVoxelRect(0, lane.row, COLS, 1, COLORS.grass, COLORS.grassSide, 0);
        } else {
            // 水紋特效 (簡單的流動線條)
            ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
            const offset = (frames * Math.abs(lane.speed) * 0.5) % GRID_SIZE;
            const direction = lane.speed > 0 ? 1 : -1;
            for(let i=0; i<COLS+1; i++) {
                if ((i + lane.row) % 3 === 0) { // 隨機感
                     let waveX = (i * GRID_SIZE) + (offset * direction);
                     if (lane.speed < 0) waveX = (i * GRID_SIZE) - (offset);
                     ctx.fillRect(waveX % canvas.width, lane.row * GRID_SIZE + 10, 20, 4);
                }
            }
        }
    });

    // 2. 繪製障礙物 (木頭 或 紙船)
    gameState.lanes.forEach(lane => {
        lane.obstacles.forEach(obs => {
            let lift = lane.type === 'water' ? 2 : 0;
            
            if (obs.type === 'paper_boat') {
                // 繪製紙船
                drawPaperBoat(obs.x, obs.y, obs.width, 0.8, lift);
            } else {
                // 繪製木頭或草地
                let colorTop = lane.type === 'grass' || obs.type === 'grass' ? COLORS.grass : COLORS.log;
                let colorSide = lane.type === 'grass' || obs.type === 'grass' ? COLORS.grassSide : COLORS.logSide;
                drawVoxelRect(obs.x, obs.y, obs.width, 0.8, colorTop, colorSide, lift);
            }
        });
    });

    // 3. 繪製玩家
    let jumpHeight = 0;
    if (gameState.player.isMoving) {
        // 跳躍拋物線計算
        jumpHeight = Math.sin(gameState.player.moveProgress * Math.PI) * 15;
    }
    
    // 玩家位置插值 (平滑移動)
    const renderX = lerp(gameState.player.x, gameState.player.targetX, gameState.player.moveProgress);
    const renderY = lerp(gameState.player.y, gameState.player.targetY, gameState.player.moveProgress);

    drawVoxelRect(
        renderX + (1 - gameState.player.width)/2, 
        renderY + (1 - gameState.player.height)/2, 
        gameState.player.width, 
        gameState.player.height, 
        COLORS.player, 
        COLORS.playerSide, 
        jumpHeight
    );

    // 繪製粒子 (水花)
    gameState.particles.forEach((p, index) => {
        p.life--;
        p.x += p.vx;
        p.y += p.vy;
        ctx.fillStyle = `rgba(225, 245, 254, ${p.life / 20})`;
        ctx.fillRect(p.x * GRID_SIZE, p.y * GRID_SIZE, p.size, p.size);
        if(p.life <= 0) gameState.particles.splice(index, 1);
    });
}

function update() {
    if (!gameActive) return;
    frames++;

    // 更新木頭/紙船位置
    gameState.lanes.forEach(lane => {
        if (lane.type === 'water') {
            lane.obstacles.forEach(obs => {
                obs.x += lane.speed * 0.02; // 0.02 是時間步長
            });

            // 循環機制
            lane.obstacles.forEach(obs => {
                if (lane.speed > 0 && obs.x > COLS) {
                    obs.x = -obs.width - (Math.random() * 2);
                } else if (lane.speed < 0 && obs.x + obs.width < 0) {
                    obs.x = COLS + (Math.random() * 2);
                }
            });
        }
    });

    // 玩家移動邏輯
    if (gameState.player.isMoving) {
        gameState.player.moveProgress += 0.15; // 跳躍速度
        if (gameState.player.moveProgress >= 1) {
            gameState.player.isMoving = false;
            gameState.player.moveProgress = 0;
            gameState.player.x = gameState.player.targetX;
            gameState.player.y = gameState.player.targetY;
            checkLanding();
        }
    } else {
        // 如果玩家在障礙物上，跟著動
        const currentLane = gameState.lanes[Math.round(gameState.player.y)];
        if (currentLane && currentLane.type === 'water') {
            // 檢查是否在木頭/紙船上
            const obs = getCollidingObs(gameState.player.x, currentLane);
            if (obs) {
                gameState.player.x += currentLane.speed * 0.02;
                gameState.player.targetX = gameState.player.x;
                
                // 檢查是否被帶出螢幕
                if (gameState.player.x < -1 || gameState.player.x > COLS) {
                    gameOver("你漂流到大海裡了！");
                }
            } else {
                // 落水
                createSplash(gameState.player.x, gameState.player.y);
                gameOver("落水了！");
            }
        }
    }
}

// 碰撞檢測 (通用：木頭或紙船)
function getCollidingObs(playerX, lane) {
    // 玩家中心點
    const px = playerX + 0.5;
    for (let obs of lane.obstacles) {
        // 寬容度檢測
        if (px > obs.x && px < obs.x + obs.width) {
            return obs;
        }
    }
    return null;
}

function checkLanding() {
    const y = Math.round(gameState.player.y);
    // 勝利條件
    if (y <= 2) {
        gameWin();
        return;
    }
    
    const lane = gameState.lanes[y];
    if (lane.type === 'water') {
        const obs = getCollidingObs(gameState.player.x, lane);
        if (!obs) {
            createSplash(gameState.player.x, gameState.player.y);
            gameOver("撲通！掉進水裡了。");
        }
    }
}

function movePlayer(dx, dy) {
    if (gameState.player.isMoving) return;

    const newX = gameState.player.x + dx;
    const newY = gameState.player.y + dy;

    // 邊界檢查 (上下)
    if (newY < 0 || newY >= ROWS) return;
    // 左右邊界稍微寬鬆，允許暫時在邊緣
    if (newX < -1 || newX > COLS) return;

    gameState.player.targetX = newX;
    gameState.player.targetY = newY;
    gameState.player.isMoving = true;
    gameState.player.moveProgress = 0;
}

function createSplash(x, y) {
    for(let i=0; i<8; i++) {
        gameState.particles.push({
            x: x + 0.5,
            y: y + 0.5,
            vx: (Math.random() - 0.5) * 0.2,
            vy: (Math.random() - 0.5) * 0.2,
            life: 20,
            size: Math.random() * 5 + 2
        });
    }
}

function lerp(start, end, t) {
    return start * (1 - t) + end * t;
}

function gameLoop() {
    update();
    draw();
    animationId = requestAnimationFrame(gameLoop);
}

function startGame() {
    messageBox.style.display = 'none';
    initMap();
    gameActive = true;
}

function gameOver(reason) {
    gameActive = false;
    titleText.innerText = "失敗";
    titleText.style.color = "#ff5555";
    descText.innerText = reason;
    messageBox.style.display = 'block';
}

function gameWin() {
    gameActive = false;
    titleText.innerText = "抵達彼岸！";
    titleText.style.color = "#66BB6A";
    descText.innerText = "恭喜你成功渡河！";
    messageBox.style.display = 'block';
}

// 鍵盤控制
window.addEventListener('keydown', (e) => {
    if (!gameActive) return;
    switch(e.key) {
        case 'ArrowUp': movePlayer(0, -1); break;
        case 'ArrowDown': movePlayer(0, 1); break;
        case 'ArrowLeft': movePlayer(-1, 0); break;
        case 'ArrowRight': movePlayer(1, 0); break;
    }
});

// 觸控控制處理
let touchActive = false;

function handleTouchMove(dx, dy) {
    if (!gameActive || touchActive) return;
    touchActive = true;
    movePlayer(dx, dy);
}

function handleTouchEnd() {
    touchActive = false;
}

// 防止觸控時的預設行為（避免頁面滾動）
document.addEventListener('touchstart', (e) => {
    if (e.target.classList.contains('touch-btn')) {
        e.preventDefault();
    }
}, { passive: false });

document.addEventListener('touchmove', (e) => {
    if (e.target.classList.contains('touch-btn')) {
        e.preventDefault();
    }
}, { passive: false });

// 初始畫面
messageBox.style.display = 'block';
initMap(); // 先畫一次背景
draw(); 
gameLoop();
