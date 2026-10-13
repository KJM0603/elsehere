import { useEffect, useMemo } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';

const CANVAS_WIDTH = 512;

interface SignBoardProps {
  lines: readonly string[];
  width: number;
  height: number;
  position: [number, number, number];
  rotationY?: number;
  background?: string;
  textColor?: string;
}

/** 영어 간판·메뉴판처럼 학습 대상이 되는 글자를 캔버스 텍스처로 그린 판 */
export function SignBoard({
  lines,
  width,
  height,
  position,
  rotationY = 0,
  background = '#3b2a20',
  textColor = '#fff4dc',
}: SignBoardProps) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = CANVAS_WIDTH;
    canvas.height = Math.round((CANVAS_WIDTH * height) / width);
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('2D canvas context is not available');
    }
    context.fillStyle = background;
    context.fillRect(0, 0, canvas.width, canvas.height);

    const lineHeight = canvas.height / (lines.length + 1);
    context.fillStyle = textColor;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    lines.forEach((line, index) => {
      const isTitle = index === 0;
      context.font = `${isTitle ? 'bold ' : ''}${Math.round(lineHeight * (isTitle ? 0.75 : 0.55))}px sans-serif`;
      context.fillText(line, canvas.width / 2, lineHeight * (index + 1));
    });

    const canvasTexture = new CanvasTexture(canvas);
    canvasTexture.colorSpace = SRGBColorSpace;
    return canvasTexture;
  }, [lines, width, height, background, textColor]);

  useEffect(() => () => texture.dispose(), [texture]);

  return (
    <mesh position={position} rotation-y={rotationY}>
      <planeGeometry args={[width, height]} />
      <meshStandardMaterial map={texture} />
    </mesh>
  );
}
