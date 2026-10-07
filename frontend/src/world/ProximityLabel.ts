import type Phaser from 'phaser';
import { DEPTH } from './depth';
import { distance } from './grid';
import type { PixelPoint } from './grid';
import { PLACE_LABEL_STYLE } from './textStyles';

const FADE_SPEED = 0.2;

/** 플레이어가 기준점 근처에 오면 서서히 나타나는 안내 문구입니다. (건물 입구, 출구 등) */
export class ProximityLabel {
  private readonly text: Phaser.GameObjects.Text;
  private readonly anchor: PixelPoint;
  private readonly radius: number;

  /**
   * @param anchor 플레이어와 거리를 재는 기준점
   * @param position 문구 아래쪽 가운데가 놓일 위치
   */
  constructor(scene: Phaser.Scene, anchor: PixelPoint, position: PixelPoint, content: string, radius: number) {
    this.anchor = anchor;
    this.radius = radius;
    this.text = scene.add
      .text(position.x, position.y, content, PLACE_LABEL_STYLE)
      .setOrigin(0.5, 1)
      .setDepth(DEPTH.label)
      .setAlpha(0)
      .setVisible(false);
    scene.tweens.add({
      targets: this.text,
      y: position.y - 3,
      duration: 700,
      ease: 'Sine.easeInOut',
      yoyo: true,
      repeat: -1,
    });
  }

  update(player: PixelPoint, enabled: boolean): void {
    const target = enabled && distance(player, this.anchor) <= this.radius ? 1 : 0;
    const alpha = this.text.alpha + (target - this.text.alpha) * FADE_SPEED;
    this.text.setAlpha(Math.abs(alpha - target) < 0.02 ? target : alpha);
    this.text.setVisible(this.text.alpha > 0);
  }
}
