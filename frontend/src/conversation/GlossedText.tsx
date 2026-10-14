import { useState } from 'react';
import { createPortal } from 'react-dom';
import { speakEnglish } from '../speech/speakEnglish';
import { meaningOf, splitWords } from './wordGlossary';

interface WordMeaningBubble {
  word: string;
  meaning: string;
  left: number;
  top: number;
}

/**
 * NPC 대사를 단어 단위로 보여 주고, 단어에 마우스를 올리면 한국어 뜻을, 누르면 발음을 들려준다.
 * 대화 목록이 스크롤 영역이라 일반 툴팁은 잘리고, 대화창의 transform 때문에 fixed 위치도 어긋나므로
 * 뜻 말풍선은 body에 포털로 띄운다. 실제 AI 대사는 응답에 함께 온 뜻(glossary)을 먼저 쓴다.
 */
export function GlossedText({
  text,
  glossary,
}: {
  text: string;
  glossary?: Readonly<Record<string, string>>;
}) {
  const [bubble, setBubble] = useState<WordMeaningBubble | null>(null);

  return (
    <>
      {splitWords(text).map((part, index) => {
        const meaning = part.isWord
          ? (glossary?.[part.text.toLowerCase()] ?? meaningOf(part.text))
          : undefined;
        if (!meaning) {
          return <span key={index}>{part.text}</span>;
        }
        return (
          <span
            key={index}
            className="glossed-word"
            onMouseEnter={(event) => {
              const rect = event.currentTarget.getBoundingClientRect();
              setBubble({
                word: part.text,
                meaning,
                left: rect.left + rect.width / 2,
                top: rect.top,
              });
            }}
            onMouseLeave={() => setBubble(null)}
            onClick={() => speakEnglish(part.text)}
          >
            {part.text}
          </span>
        );
      })}
      {bubble &&
        createPortal(
          <span
            className="word-meaning-bubble"
            style={{ left: bubble.left, top: bubble.top }}
            role="tooltip"
          >
            <strong lang="en">{bubble.word}</strong> {bubble.meaning}
          </span>,
          document.body,
        )}
    </>
  );
}
