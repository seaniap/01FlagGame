// 遊戲設定
const GRID_SIZE = 40; // 基礎格子大小
const COLS = 12;
const ROWS = 36; // 3行頂部 + 30行水道 + 3行底部
const VOXEL_DEPTH = 8; // 3D 厚度

// 顏色配置 (Voxel 風格色票)
const COLORS = {
    water: '#29B6F6',
    waterDark: '#0288D1',
    grass: '#66BB6A',
    grassDark: '#388E3C',
    grassSide: '#2E7D32',
    log: '#8D6E63',
    logDark: '#5D4037',
    logSide: '#4E342E',
    player: '#B2FF59', // 亮綠色
    playerSide: '#76FF03',
    foam: '#E1F5FE'
};

// 船隻顏色配置
const BOAT_COLORS = {
    white: {
        main: '#ECEFF1',      // 船身亮面
        dark: '#B0BEC5',      // 船身摺痕/暗面
        side: '#90A4AE',      // 側面陰影
        scorePerSecond: 10    // 每秒分數（和木頭一樣）
    },
    red: {
        main: '#EF5350',      // 紅色亮面
        dark: '#C62828',      // 紅色暗面
        side: '#D32F2F',      // 紅色側面
        scorePerSecond: 30    // 每秒分數（最高）
    },
    yellow: {
        main: '#FFEB3B',      // 黃色亮面
        dark: '#F9A825',      // 黃色暗面
        side: '#FBC02D',      // 黃色側面
        scorePerSecond: 20    // 每秒分數（中等）
    }
};

// 計分系統配置
const SCORE_CONFIG = {
    moveScore: 10,           // 每次移動基礎分數
    heightBonusPerRow: 50,   // 每上升一格的高度獎勵
    perfectBonus: 500        // 完美通關獎勵
};
