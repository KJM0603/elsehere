import './fonts.css';
import './style.css';
import Phaser from 'phaser';
import { mountDialogue } from './dialogue';
import { GAME_HEIGHT, GAME_WIDTH } from './game/constants';
import { BootScene } from './scenes/BootScene';
import { InteriorScene } from './scenes/InteriorScene';
import { TownScene } from './scenes/TownScene';
import { mountHud } from './ui/hud';

const uiRoot = document.getElementById('ui-root');
if (!uiRoot) throw new Error('#ui-root element is missing');

mountHud(uiRoot);
mountDialogue(uiRoot);

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  pixelArt: true,
  backgroundColor: '#1b2631',
  physics: { default: 'arcade', arcade: { debug: false } },
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [BootScene, TownScene, InteriorScene],
});
