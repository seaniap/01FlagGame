const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const messageBox = document.getElementById('message-box');
const titleText = document.getElementById('title-text');
const descText = document.getElementById('desc-text');
const scoreDisplay = document.getElementById('current-score');
const timeDisplay = document.getElementById('current-time');
const scoreBreakdown = document.getElementById('score-breakdown');

let animationId;
let gameActive = false;
let frames = 0;

// 視窗滾動系統
const viewport = {
    offsetY: 0,           // 視窗垂直偏移量（以格子為單位）
    headerRows: 3,        // Header 固定行數（頂部岸邊）
    footerRows: 3,        // Footer 固定行數（底部岸邊）
    visibleRows: 13,      // 可見區域的行數（640px / 40px = 16行，減去header 3行 = 13行）
    playerFixedScreenY: 11, // 角色在畫面中的固定位置（行數，從頂部算起）
    getCameraOffset: function() {
        // 計算視窗偏移，讓角色保持在畫面固定位置
        const playerY = gameState.player.targetY !== undefined ? gameState.player.targetY : gameState.player.y;
        // 計算需要的偏移量：讓角色的世界座標對應到固定的螢幕位置
        const offset = playerY - this.playerFixedScreenY;
        // 限制偏移範圍：
        // - 不能超過頂部（minOffset = 0）
        // - 不能超過底部，確保底部3行草地（33-35）始終顯示在畫面最底部
        //   Canvas 高度 = 640px = 16行（GRID_SIZE = 40px）
        //   要讓世界座標 33（底部草地第一行）顯示在 Canvas 底部（第16行）
        //   需要：(33 - offsetY) * 40 = 16 * 40
        //   即：33 - offsetY = 16，所以 offsetY = 17
        const minOffset = 0;
        // 最大偏移量：確保底部草地（33-35）顯示在 Canvas 底部
        // Canvas 總行數 = 16，底部草地第一行 = 33
        // 要讓 33 顯示在第 16 行：offsetY = 33 - 16 = 17
        // 但要考慮 headerRows，實際可見區域從第3行開始
        // 所以：offsetY = 33 - (16 - 3) = 33 - 13 = 20
        // 但這樣底部草地不會在 Canvas 最底部
        // 正確計算：要讓底部草地（33）顯示在 Canvas 最底部（第16行）
        // screenY = (33 - offsetY) * 40 = 15 * 40 = 600px（Canvas 底部）
        // 所以：33 - offsetY = 15，offsetY = 18
        // 但考慮到 headerRows = 3，實際顯示從第3行開始
        // 所以：offsetY = 33 - (16 - 3) = 20
        // 但這樣底部草地不會在最底部
        // 重新計算：Canvas 總共 16 行，headerRows = 3，所以可見區域是 3-15（13行）
        // 要讓底部草地（33）顯示在第15行（Canvas 底部）：offsetY = 33 - 15 = 18
        // Canvas 總行數 = 640px / 40px = 16 行（第0-15行）
        // 底部草地最後一行 = 35（ROWS - 1）
        // 要讓底部草地最後一行（35）顯示在 Canvas 最底部（第15行）
        // screenY = (35 - offsetY) * 40 = 15 * 40 = 600px
        // 所以：35 - offsetY = 15，offsetY = 20
        const canvasTotalRows = canvas.height / GRID_SIZE; // 16
        const bottomGrassLastRow = ROWS - 1; // 35
        // 讓底部草地最後一行顯示在 Canvas 最底部（第15行，索引從0開始）
        const maxOffset = bottomGrassLastRow - (canvasTotalRows - 1); // 35 - 15 = 20
        return Math.max(minOffset, Math.min(maxOffset, offset));
    }
};

// 計分系統
const scoreSystem = {
    total: 0,
    moveScore: 0,        // 基礎移動分數
    heightBonus: 0,      // 高度獎勵
    boatScore: 0,        // 站在船上的分數
    perfectBonus: 0,     // 完美通關獎勵
    highestY: 34,        // 最高到達位置 (y越小越高，底部起點是34，頂部是0)
    moveCount: 0,        // 移動次數
    startTime: 0,        // 遊戲開始時間
    lastBoatScoreTime: 0, // 上次計算船分數的時間
    currentBoatColor: null, // 當前站的船顏色
    hasFallen: false      // 是否落過水
};

// 使用者行為追蹤系統
const userBehavior = {
    totalButtonClicks: 0,           // 總點擊次數（包括無效的）
    clickTimestamps: [],            // 每次點擊的時間戳
    lastMoveTime: 0,                 // 最後移動時間
    rapidClickThreshold: 500,        // 快速點擊閾值（毫秒）
    getRapidClickCount: function() {
        // 計算連續快速點擊次數
        if (this.clickTimestamps.length < 2) return 0;
        
        let maxRapidCount = 0;
        let currentRapidCount = 1;
        
        for (let i = 1; i < this.clickTimestamps.length; i++) {
            const timeDiff = this.clickTimestamps[i] - this.clickTimestamps[i - 1];
            if (timeDiff <= this.rapidClickThreshold) {
                currentRapidCount++;
            } else {
                maxRapidCount = Math.max(maxRapidCount, currentRapidCount);
                currentRapidCount = 1;
            }
        }
        maxRapidCount = Math.max(maxRapidCount, currentRapidCount);
        return maxRapidCount;
    },
    getIdleTimeRatio: function() {
        // 計算停留不動時間占比
        if (!scoreSystem.startTime || !this.lastMoveTime) return 0;
        const totalTime = Date.now() - scoreSystem.startTime;
        if (totalTime === 0) return 0;
        const idleTime = Date.now() - this.lastMoveTime;
        return Math.max(0, Math.min(1, idleTime / totalTime));
    },
    reset: function() {
        this.totalButtonClicks = 0;
        this.clickTimestamps = [];
        this.lastMoveTime = Date.now();
    }
};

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
    
    // 3-32: 河流區域 (30行水道，不同速度與方向)
    // 使用模式重複來創建多樣化的水道
    const waterPatterns = [
        { speed: -1.5, density: 2 },  // 向左 (木頭)
        { speed: 1.0, density: 3 },   // 向右 (紙船)
        { speed: -2.0, density: 2 },  // 向左 (木頭)
        { speed: 1.5, density: 3 },    // 向右 (紙船)
        { speed: -1.2, density: 2 },  // 向左 (木頭)
        { speed: 0.8, density: 4 },    // 向右 (紙船)
        { speed: -2.5, density: 2 },  // 向左 (木頭)
        { speed: 1.8, density: 3 },   // 向右 (紙船)
        { speed: -1.2, density: 3 },  // 向左 (木頭)
        { speed: 0.5, density: 3 }    // 向右 (紙船)
    ];
    
    for(let i = 3; i <= 32; i++) {
        // 在17和18行創建休息區
        if (i === 17 || i === 18) {
            createLane(i, 'water', 0, 0); // 休息區
        } else {
            const patternIndex = (i - 3) % waterPatterns.length;
            const pattern = waterPatterns[patternIndex];
            createLane(i, 'water', pattern.speed, pattern.density);
        }
    }
    
    // 33-35: 底部起點
    for(let i=33; i<36; i++) createLane(i, 'grass');

    // 重置玩家 - 從底部開始（世界座標34），但會顯示在畫面固定位置
    const startWorldY = 34; // 底部起點的世界座標
    gameState.player.x = 6;
    gameState.player.y = startWorldY;
    gameState.player.targetX = 6;
    gameState.player.targetY = startWorldY;
    gameState.player.isMoving = false;
    gameState.particles = [];
}

function createLane(row, type, speed = 0, density = 0) {
    let obstacles = [];
    if (type === 'water' && speed !== 0) {
        // 決定障礙物類型：向右(speed > 0)是紙船，向左是木頭
        let obsType = speed > 0 ? 'paper_boat' : 'log';
        
        // 生成障礙物，確保船隻之間有足夠間隔
        let currentX = -2;
        while (currentX < COLS + 2) {
            // 木頭/船長度隨機 (2 到 3 格，避免太長導致重疊)
            let length = Math.floor(Math.random() * 2) + 2; 
            // 間隔：確保至少 4 格間距，最多 7 格（避免重疊）
            let gap = Math.floor(Math.random() * 4) + 4;
            
            let obstacle = {
                x: currentX,
                y: row,
                width: length,
                type: obsType
            };
            
            // 如果是紙船，隨機分配顏色（白色、紅色、黃色）
            if (obsType === 'paper_boat') {
                const colors = ['white', 'red', 'yellow'];
                // 紅色機率較低，黃色中等，白色較高
                const rand = Math.random();
                if (rand < 0.15) {
                    obstacle.boatColor = 'red';      // 15% 紅色
                } else if (rand < 0.4) {
                    obstacle.boatColor = 'yellow';  // 25% 黃色
                } else {
                    obstacle.boatColor = 'white';    // 60% 白色
                }
            }
            
            obstacles.push(obstacle);
            currentX += length + gap;
        }
    } else if (row === 17 || row === 18) {
        // 中間休息島（30行水道的中間位置）
        obstacles.push({x: 0, y: row, width: COLS, type: 'grass'});
    }

    gameState.lanes.push({
        row: row,
        type: type,
        speed: speed,
        obstacles: obstacles
    });
}

// 檢查船隻是否與其他船隻重疊
function checkBoatOverlap(newX, newWidth, lane) {
    for (let obs of lane.obstacles) {
        // 檢查是否有重疊：新船隻的右邊界 > 現有船隻的左邊界 且 新船隻的左邊界 < 現有船隻的右邊界
        if (newX + newWidth > obs.x && newX < obs.x + obs.width) {
            return true; // 重疊
        }
    }
    return false; // 不重疊
}

// --- 繪圖核心: 偽 3D Voxel 繪製 ---
function drawVoxelRect(x, y, w, h, colorTop, colorSide, heightOffset = 0) {
    const screenX = x * GRID_SIZE;
    // 應用視窗偏移：將世界座標轉換為螢幕座標
    const screenY = (y - viewport.offsetY) * GRID_SIZE;
    const width = w * GRID_SIZE;
    const height = h * GRID_SIZE;
    const depth = VOXEL_DEPTH;
    
    // 只繪製在可見區域內的物件（優化效能）
    if (screenY + height < 0 || screenY > canvas.height) return;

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

// 專門繪製紙船的函式（支援不同顏色）
function drawPaperBoat(x, y, w, h, heightOffset = 0, boatColor = 'white') {
    const screenX = x * GRID_SIZE;
    // 應用視窗偏移
    const screenY = (y - viewport.offsetY) * GRID_SIZE;
    const width = w * GRID_SIZE;
    const height = h * GRID_SIZE;
    const depth = VOXEL_DEPTH;
    const liftY = screenY - heightOffset;
    
    // 只繪製在可見區域內的物件
    if (screenY + height < 0 || screenY > canvas.height) return;
    
    // 根據顏色獲取配色
    const colors = BOAT_COLORS[boatColor] || BOAT_COLORS.white;

    // 1. 陰影
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.fillRect(screenX + 5, screenY + 5, width, height);

    // 2. 船身底座
    ctx.fillStyle = colors.side;
    ctx.fillRect(screenX, screenY + height - heightOffset, width, depth); // 側面

    ctx.fillStyle = colors.main; // 頂面(船艙)
    ctx.fillRect(screenX, liftY, width, height);
    
    // 3. 船的細節：中間的三角形摺痕 (Paper Fold)
    const peakHeight = 12; 
    const sideMargin = 10;
    
    ctx.fillStyle = colors.dark;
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
    ctx.strokeStyle = 'rgba(0,0,0,0.2)';
    ctx.lineWidth = 2;
    ctx.moveTo(screenX + width/2, liftY - peakHeight);
    ctx.lineTo(screenX + width/2, liftY + height - 5);
    ctx.stroke();
}

function draw() {
    // 更新視窗偏移（跟隨玩家）
    viewport.offsetY = viewport.getCameraOffset();
    
    // 清空畫面
    ctx.fillStyle = COLORS.waterDark;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // 1. 繪製環境 (水與岸) - 只繪製可見區域
    // 確保底部草地（33-35）始終顯示在畫面底部
    // 計算顯示範圍：從 offsetY 開始，但至少要包含底部3行草地
    const startRow = Math.max(0, Math.floor(viewport.offsetY));
    // 計算應該顯示到哪一行
    // 如果 offsetY 較小，正常顯示 visibleRows 行
    // 如果 offsetY 較大，確保底部草地（33-35）顯示在畫面底部
    const bottomGrassStartRow = ROWS - viewport.footerRows; // 33
    const calculatedEndRow = Math.ceil(viewport.offsetY + viewport.visibleRows);
    // 確保至少顯示到底部草地
    const endRow = Math.max(bottomGrassStartRow + viewport.footerRows, Math.min(ROWS, calculatedEndRow));
    
    for (let row = startRow; row < endRow; row++) {
        const lane = gameState.lanes[row];
        if (!lane) continue;
        
        if (lane.type === 'grass') {
            // 繪製整條草地
            drawVoxelRect(0, lane.row, COLS, 1, COLORS.grass, COLORS.grassSide, 0);
        } else {
            // 水紋特效 (簡單的流動線條)
            ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
            const offset = (frames * Math.abs(lane.speed) * 0.5) % GRID_SIZE;
            const direction = lane.speed > 0 ? 1 : -1;
            const screenY = (lane.row - viewport.offsetY) * GRID_SIZE;
            
            // 只繪製可見區域內的水紋
            if (screenY >= -GRID_SIZE && screenY <= canvas.height) {
                for(let i=0; i<COLS+1; i++) {
                    if ((i + lane.row) % 3 === 0) { // 隨機感
                         let waveX = (i * GRID_SIZE) + (offset * direction);
                         if (lane.speed < 0) waveX = (i * GRID_SIZE) - (offset);
                         ctx.fillRect(waveX % canvas.width, screenY + 10, 20, 4);
                    }
                }
            }
        }
    }

    // 2. 繪製障礙物 (木頭 或 紙船) - 只繪製可見區域
    for (let row = startRow; row < endRow; row++) {
        const lane = gameState.lanes[row];
        if (!lane) continue;
        
        lane.obstacles.forEach(obs => {
            let lift = lane.type === 'water' ? 2 : 0;
            
            if (obs.type === 'paper_boat') {
                // 繪製紙船（帶顏色）
                const boatColor = obs.boatColor || 'white';
                drawPaperBoat(obs.x, obs.y, obs.width, 0.8, lift, boatColor);
            } else {
                // 繪製木頭或草地
                let colorTop = lane.type === 'grass' || obs.type === 'grass' ? COLORS.grass : COLORS.log;
                let colorSide = lane.type === 'grass' || obs.type === 'grass' ? COLORS.grassSide : COLORS.logSide;
                drawVoxelRect(obs.x, obs.y, obs.width, 0.8, colorTop, colorSide, lift);
            }
        });
    }

    // 繪製粒子 (水花)
    gameState.particles.forEach((p, index) => {
        p.life--;
        p.x += p.vx;
        p.y += p.vy;
        const screenX = p.x * GRID_SIZE;
        const screenY = (p.y - viewport.offsetY) * GRID_SIZE;
        
        // 只繪製可見區域內的粒子
        if (screenY >= -p.size && screenY <= canvas.height + p.size) {
            ctx.fillStyle = `rgba(225, 245, 254, ${p.life / 20})`;
            ctx.fillRect(screenX, screenY, p.size, p.size);
        }
        if(p.life <= 0) gameState.particles.splice(index, 1);
    });
    
    // 4. 最後繪製底部草地，確保覆蓋 Canvas 最底部
    // 強制在 Canvas 最底部繪製綠色草地背景，覆蓋任何藍色水道
    const bottomGrassRows = viewport.footerRows; // 3
    const bottomGrassHeight = bottomGrassRows * GRID_SIZE; // 120px
    
    // 先填充綠色背景，確保完全覆蓋底部
    // 但跳過主角所在的位置，避免覆蓋主角
    const playerRenderY = lerp(gameState.player.y, gameState.player.targetY, gameState.player.moveProgress);
    const playerScreenY = (playerRenderY - viewport.offsetY) * GRID_SIZE;
    const playerHeight = gameState.player.height * GRID_SIZE;
    const bottomGrassStartY = canvas.height - bottomGrassHeight;
    
    // 填充底部草地，但保留主角位置的空間
    if (playerScreenY < bottomGrassStartY || playerScreenY + playerHeight > canvas.height) {
        // 主角不在底部草地範圍內，正常填充
        ctx.fillStyle = COLORS.grass;
        ctx.fillRect(0, bottomGrassStartY, canvas.width, bottomGrassHeight);
    } else {
        // 主角在底部草地範圍內，分段填充
        if (playerScreenY > bottomGrassStartY) {
            ctx.fillStyle = COLORS.grass;
            ctx.fillRect(0, bottomGrassStartY, canvas.width, playerScreenY - bottomGrassStartY);
        }
        if (playerScreenY + playerHeight < canvas.height) {
            ctx.fillStyle = COLORS.grass;
            ctx.fillRect(0, playerScreenY + playerHeight, canvas.width, canvas.height - (playerScreenY + playerHeight));
        }
    }
    
    // 然後繪製底部草地的 voxel 效果（使用之前計算的 bottomGrassStartRow）
    for (let i = bottomGrassStartRow; i < ROWS; i++) {
        const lane = gameState.lanes[i];
        if (lane && lane.type === 'grass') {
            drawVoxelRect(0, lane.row, COLS, 1, COLORS.grass, COLORS.grassSide, 0);
        }
    }
    
    // 5. 最後繪製玩家，確保顯示在底部草地上方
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

            // 循環機制：確保船隻重新出現時不會重疊
            lane.obstacles.forEach(obs => {
                if (lane.speed > 0 && obs.x > COLS) {
                    // 向右移動的船隻，從左邊重新出現
                    let newX = -obs.width - 4; // 從左邊外側開始，至少間隔 4 格
                    let attempts = 0;
                    // 確保不會與其他船隻重疊
                    while (checkBoatOverlap(newX, obs.width, lane) && attempts < 10) {
                        newX -= (obs.width + 4 + Math.random() * 2);
                        attempts++;
                    }
                    obs.x = newX;
                    
                    // 重新分配船隻顏色（如果是紙船）
                    if (obs.type === 'paper_boat') {
                        const rand = Math.random();
                        if (rand < 0.15) {
                            obs.boatColor = 'red';
                        } else if (rand < 0.4) {
                            obs.boatColor = 'yellow';
                        } else {
                            obs.boatColor = 'white';
                        }
                    }
                } else if (lane.speed < 0 && obs.x + obs.width < 0) {
                    // 向左移動的船隻，從右邊重新出現
                    let newX = COLS + 4; // 從右邊外側開始，至少間隔 4 格
                    let attempts = 0;
                    // 確保不會與其他船隻重疊
                    while (checkBoatOverlap(newX, obs.width, lane) && attempts < 10) {
                        newX += (obs.width + 4 + Math.random() * 2);
                        attempts++;
                    }
                    obs.x = newX;
                    
                    // 重新分配船隻顏色（如果是紙船）
                    if (obs.type === 'paper_boat') {
                        const rand = Math.random();
                        if (rand < 0.15) {
                            obs.boatColor = 'red';
                        } else if (rand < 0.4) {
                            obs.boatColor = 'yellow';
                        } else {
                            obs.boatColor = 'white';
                        }
                    }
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
                
                // 計分：站在船上獲得持續分數
                if (obs.type === 'paper_boat' && obs.boatColor) {
                    const now = Date.now();
                    const boatColor = obs.boatColor;
                    const scoreRate = BOAT_COLORS[boatColor].scorePerSecond;
                    
                    // 如果換船了，重置計時
                    if (scoreSystem.currentBoatColor !== boatColor) {
                        scoreSystem.currentBoatColor = boatColor;
                        scoreSystem.lastBoatScoreTime = now;
                    }
                    
                    // 每60幀（約1秒）計算一次分數
                    if (frames % 60 === 0) {
                        const timeDiff = (now - scoreSystem.lastBoatScoreTime) / 1000; // 秒
                        if (timeDiff > 0) {
                            scoreSystem.boatScore += Math.floor(scoreRate * timeDiff);
                            scoreSystem.lastBoatScoreTime = now;
                            updateScore();
                        }
                    }
                } else {
                    // 站在木頭上，重置船顏色
                    if (scoreSystem.currentBoatColor !== null) {
                        scoreSystem.currentBoatColor = null;
                        scoreSystem.lastBoatScoreTime = Date.now();
                    }
                }
                
                // 檢查是否被帶出螢幕
                if (gameState.player.x < -1 || gameState.player.x > COLS) {
                    gameOver("你漂流到大海裡了！");
                }
            } else {
                // 落水
                scoreSystem.currentBoatColor = null;
                createSplash(gameState.player.x, gameState.player.y);
                scoreSystem.hasFallen = true;
                gameOver("落水了！");
            }
        } else {
            // 在草地上，重置船顏色
            scoreSystem.currentBoatColor = null;
        }
    }
    
    // 更新時間顯示
    if (gameActive) {
        updateTimeDisplay();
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
    
    // 檢查是否到達新的最高位置
    if (y < scoreSystem.highestY) {
        const heightDiff = scoreSystem.highestY - y;
        scoreSystem.highestY = y;
        scoreSystem.heightBonus += heightDiff * SCORE_CONFIG.heightBonusPerRow;
        updateScore();
    }
    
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
            scoreSystem.hasFallen = true;
            gameOver("撲通！掉進水裡了。");
        }
    }
}

function movePlayer(dx, dy) {
    // 記錄移動時間
    userBehavior.lastMoveTime = Date.now();
    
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
    
    // 計分：成功移動
    scoreSystem.moveCount++;
    scoreSystem.moveScore += SCORE_CONFIG.moveScore;
    updateScore();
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

// 更新分數顯示
function updateScore() {
    scoreSystem.total = scoreSystem.moveScore + scoreSystem.heightBonus + 
                       scoreSystem.boatScore + scoreSystem.perfectBonus;
    if (scoreDisplay) {
        scoreDisplay.textContent = scoreSystem.total;
    }
}

// 更新時間顯示
function updateTimeDisplay() {
    if (!timeDisplay || !scoreSystem.startTime) return;
    const elapsed = (Date.now() - scoreSystem.startTime) / 1000; // 秒
    const minutes = Math.floor(elapsed / 60);
    const seconds = Math.floor(elapsed % 60);
    timeDisplay.textContent = `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

// 將行為統計寫入檔案
function saveBehaviorStatsToFile() {
    const stats = getUserBehaviorStats();
    const gameData = {
        timestamp: new Date().toISOString(),
        gameResult: {
            finalScore: scoreSystem.total,
            moveScore: scoreSystem.moveScore,
            heightBonus: scoreSystem.heightBonus,
            boatScore: scoreSystem.boatScore,
            perfectBonus: scoreSystem.perfectBonus,
            hasFallen: scoreSystem.hasFallen,
            gameDuration: scoreSystem.startTime ? ((Date.now() - scoreSystem.startTime) / 1000).toFixed(2) + '秒' : '0秒'
        },
        behaviorStats: {
            totalButtonClicks: stats.totalButtonClicks,
            successfulMoves: stats.successfulMoves,
            failedClicks: stats.failedClicks,
            rapidClickCount: stats.rapidClickCount,
            idleTimeRatio: (stats.idleTimeRatio * 100).toFixed(2) + '%',
            idleTimeRatioRaw: stats.idleTimeRatio
        }
    };
    
    // 創建 JSON 字串
    const jsonString = JSON.stringify(gameData, null, 2);
    
    // 創建 Blob 並下載
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `game-stats-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    // 同時輸出到控制台
    console.log('=== 遊戲行為統計 ===');
    console.log(JSON.stringify(gameData, null, 2));
    console.log('統計檔案已下載');
}

// 計算最終分數
function calculateFinalScore() {
    // 完美通關獎勵
    if (!scoreSystem.hasFallen) {
        scoreSystem.perfectBonus = SCORE_CONFIG.perfectBonus;
    }
    updateScore();
}

// 顯示分數明細
function showScoreBreakdown() {
    if (!scoreBreakdown) return;
    const breakdown = `
        <div class="score-item">
            <span class="score-label">移動分數:</span>
            <span class="score-value">${scoreSystem.moveScore}</span>
        </div>
        <div class="score-item">
            <span class="score-label">高度獎勵:</span>
            <span class="score-value">${scoreSystem.heightBonus}</span>
        </div>
        ${scoreSystem.boatScore > 0 ? `
        <div class="score-item">
            <span class="score-label">船隻分數:</span>
            <span class="score-value">${scoreSystem.boatScore}</span>
        </div>
        ` : ''}
        ${scoreSystem.perfectBonus > 0 ? `
        <div class="score-item">
            <span class="score-label">完美通關:</span>
            <span class="score-value">${scoreSystem.perfectBonus}</span>
        </div>
        ` : ''}
        <div class="score-item" style="margin-top: 10px; border-top: 1px solid #555; padding-top: 10px;">
            <span class="score-label" style="font-size: 18px;">總分:</span>
            <span class="score-value" style="font-size: 18px;">${scoreSystem.total}</span>
        </div>
        <div style="margin-top: 10px; padding-top: 10px; font-size: 12px; color: #aaa; text-align: center;">
            行為統計已自動儲存到檔案
        </div>
    `;
    scoreBreakdown.innerHTML = breakdown;
    scoreBreakdown.style.display = 'block';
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
    
    // 重置視窗偏移（從底部開始，讓角色顯示在畫面固定位置）
    // 角色起始世界座標是34，要讓它顯示在畫面位置 viewport.playerFixedScreenY
    // offsetY = playerWorldY - playerFixedScreenY
    // 但需要確保底部草地始終顯示在畫面最底部，所以限制在 maxOffset 內
    const initialOffset = 34 - viewport.playerFixedScreenY;
    const canvasTotalRows = canvas.height / GRID_SIZE; // 16
    const bottomGrassLastRow = ROWS - 1; // 35
    const maxOffset = bottomGrassLastRow - (canvasTotalRows - 1); // 35 - 15 = 20
    viewport.offsetY = Math.min(initialOffset, maxOffset);
    
    // 重置計分系統
    scoreSystem.total = 0;
    scoreSystem.moveScore = 0;
    scoreSystem.heightBonus = 0;
    scoreSystem.boatScore = 0;
    scoreSystem.perfectBonus = 0;
    scoreSystem.highestY = 34; // 從底部開始
    scoreSystem.moveCount = 0;
    scoreSystem.startTime = Date.now();
    scoreSystem.lastBoatScoreTime = Date.now();
    scoreSystem.currentBoatColor = null;
    scoreSystem.hasFallen = false;
    
    // 重置行為追蹤
    userBehavior.reset();
    
    updateScore();
    updateTimeDisplay();
    if (scoreBreakdown) {
        scoreBreakdown.style.display = 'none';
    }
}

function gameOver(reason) {
    gameActive = false;
    calculateFinalScore();
    saveBehaviorStatsToFile(); // 將統計寫入檔案
    titleText.innerText = "失敗";
    titleText.style.color = "#ff5555";
    descText.innerText = reason;
    showScoreBreakdown();
    messageBox.style.display = 'block';
}

function gameWin() {
    gameActive = false;
    calculateFinalScore();
    saveBehaviorStatsToFile(); // 將統計寫入檔案
    titleText.innerText = "抵達彼岸！";
    titleText.style.color = "#66BB6A";
    descText.innerText = "恭喜你成功渡河！";
    showScoreBreakdown();
    messageBox.style.display = 'block';
}

// 記錄按鈕點擊的輔助函數
function recordButtonClick() {
    if (!gameActive) return;
    userBehavior.totalButtonClicks++;
    userBehavior.clickTimestamps.push(Date.now());
    // 只保留最近 100 次點擊的時間戳（避免記憶體過大）
    if (userBehavior.clickTimestamps.length > 100) {
        userBehavior.clickTimestamps.shift();
    }
}

// 取得使用者行為統計數據
function getUserBehaviorStats() {
    return {
        totalButtonClicks: userBehavior.totalButtonClicks,
        rapidClickCount: userBehavior.getRapidClickCount(),
        idleTimeRatio: userBehavior.getIdleTimeRatio(),
        successfulMoves: scoreSystem.moveCount,
        failedClicks: userBehavior.totalButtonClicks - scoreSystem.moveCount
    };
}


// 鍵盤控制
window.addEventListener('keydown', (e) => {
    if (!gameActive) return;
    
    // 記錄所有按鈕點擊
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || 
        e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        recordButtonClick();
    }
    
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
    
    // 記錄觸控點擊
    recordButtonClick();
    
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
