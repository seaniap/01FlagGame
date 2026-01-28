// 遊戲設定
const GRID_SIZE = 40; // 基礎格子大小
const COLS = 12;
const ROWS = 16;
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
    // 紙船配色 (白色系)
    paperBoat: '#ECEFF1',      // 船身亮面
    paperBoatDark: '#B0BEC5',  // 船身摺痕/暗面
    paperBoatSide: '#90A4AE',  // 側面陰影
    player: '#B2FF59', // 亮綠色
    playerSide: '#76FF03',
    foam: '#E1F5FE'
};
