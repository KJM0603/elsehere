import type Phaser from 'phaser';

type TextStyle = Phaser.Types.GameObjects.Text.TextStyle;

const WORLD_FONT = 'Galmuri11';

/** NPC 머리 위 이름표입니다. */
export const NAME_LABEL_STYLE: TextStyle = {
  fontFamily: WORLD_FONT,
  fontSize: '12px',
  color: '#ffffff',
  stroke: '#1b2631',
  strokeThickness: 3,
  resolution: 2,
};

/** "Space 대화하기" 같은 짧은 조작 안내입니다. */
export const HINT_STYLE: TextStyle = {
  fontFamily: WORLD_FONT,
  fontSize: '12px',
  color: '#fdf6e3',
  backgroundColor: 'rgba(16, 23, 30, 0.82)',
  padding: { x: 5, y: 3 },
  resolution: 2,
};

/** 건물 출입문, 출구 위에 뜨는 장소 안내입니다. */
export const PLACE_LABEL_STYLE: TextStyle = {
  fontFamily: WORLD_FONT,
  fontSize: '12px',
  color: '#fdf6e3',
  align: 'center',
  lineSpacing: 3,
  backgroundColor: 'rgba(16, 23, 30, 0.85)',
  padding: { x: 7, y: 5 },
  resolution: 2,
};
