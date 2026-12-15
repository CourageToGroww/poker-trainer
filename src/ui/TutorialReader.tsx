import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronLeft, Info, Lightbulb, TriangleAlert } from 'lucide-react';
import { TUTORIAL_LESSONS, type TutorialSection } from '../content/lessons';

const categories = [...new Set(TUTORIAL_LESSONS.map((l) => l.category))];

/** Lesson text uses **bold** markers. */
const rich = (text: string) =>
  text.split('**').map((part, i) => (i % 2 === 1 ? <strong key={i} className="font-bold text-ivory">{part}</strong> : part));

const NOTE: Record<'tip' | 'warning' | 'example', { label: string; icon: React.ReactNode; tone: string }> = {
  tip: { label: 'Tip', icon: <Lightbulb size={18} aria-hidden="true" />, tone: 'text-sage' },
  warning: { label: 'Warning', icon: <TriangleAlert size={18} aria-hidden="true" />, tone: 'text-clay' },
  example: { label: 'Example', icon: <Info size={18} aria-hidden="true" />, tone: 'text-ivory' },
};

const Section: React.FC<{ section: TutorialSection }> = ({ section }) => {
  if (section.type === 'text') {
    return (
      <div>
        {section.title && <h3 className="mb-2 text-[19px] font-extrabold tracking-[-0.01em]">{section.title}</h3>}
        <div className="whitespace-pre-line text-[16px] leading-[1.7] text-ivory/80">{rich(section.content)}</div>
      </div>
    );
  }
  if (section.type === 'table' && section.tableData) {
    return (
      <div>
        {section.title && <h3 className="mb-3 text-[19px] font-extrabold tracking-[-0.01em]">{section.title}</h3>}
        <div className="-mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0">
          <table className="w-full min-w-[520px] border-collapse text-left text-[14px]">
            <thead>
              <tr>
                {section.tableData.headers.map((h) => (
                  <th key={h} className="border-b border-ivory/25 py-2 pr-4 text-[12px] font-bold text-mute">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {section.tableData.rows.map((row, i) => (
                <tr key={i} className="border-b border-ivory/10 align-top">
                  {row.map((cell, j) => (
                    <td key={j} className={`py-2.5 pr-4 leading-snug ${j === 0 ? 'font-bold text-ivory' : 'text-ivory/75'}`}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }
  if (section.type === 'tip' || section.type === 'warning' || section.type === 'example') {
    const note = NOTE[section.type];
    return (
      <aside className="rounded-xl bg-room-3 px-5 py-4">
        <div className={`mb-1.5 flex items-center gap-2 text-[14px] font-bold ${note.tone}`}>
          {note.icon}
          {section.title || note.label}
        </div>
        <p className="whitespace-pre-line text-[15px] leading-relaxed text-ivory/80">{rich(section.content)}</p>
      </aside>
    );
  }
  return null;
};

export const TutorialReader: React.FC<{ onExit: () => void }> = ({ onExit }) => {
  const [index, setIndex] = useState<number | null>(null);
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    top.current?.scrollTo({ top: 0 });
    window.scrollTo({ top: 0 });
  }, [index]);

  const lesson = index === null ? null : TUTORIAL_LESSONS[index];

  const contents = (
    <nav aria-label="Lessons">
      {categories.map((cat) => (
        <div key={cat} className="mb-6">
          <h2 className="label mb-1">{cat}</h2>
          <ol>
            {TUTORIAL_LESSONS.map((l, i) =>
              l.category !== cat ? null : (
                <li key={l.id}>
                  <button
                    type="button"
                    onClick={() => setIndex(i)}
                    aria-current={i === index ? 'page' : undefined}
                    className={`flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3 text-left text-[15px] transition-colors ${
                      i === index ? 'bg-ivory text-room font-bold' : 'text-ivory/80 hover:bg-ivory/5 hover:text-ivory'
                    }`}
                  >
                    <span className={`w-5 shrink-0 text-[13px] tabular-nums ${i === index ? 'text-room/60' : 'text-faint'}`}>{i + 1}</span>
                    {l.title}
                  </button>
                </li>
              ),
            )}
          </ol>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="min-h-dvh bg-room text-ivory" ref={top}>
      <header className="sticky top-0 z-20 flex min-h-[56px] items-center gap-3 border-b border-ivory/10 bg-room/95 px-2 backdrop-blur sm:px-4">
        <button type="button" onClick={lesson ? () => setIndex(null) : onExit} className="btn-ghost px-3">
          <ChevronLeft size={20} aria-hidden="true" />
          {lesson ? 'All lessons' : 'Menu'}
        </button>
        <div className="flex-1 truncate text-[15px] font-extrabold">
          Tutorial{lesson && <span className="font-semibold text-mute"> · {lesson.category}</span>}
        </div>
        {lesson && (
          <span className="pr-2 text-[13px] tabular-nums text-mute">
            {index! + 1} / {TUTORIAL_LESSONS.length}
          </span>
        )}
      </header>
      {lesson && (
        <div className="h-[2px] bg-ivory/10" aria-hidden="true">
          <div className="h-full bg-sage transition-[width] duration-300" style={{ width: `${((index! + 1) / TUTORIAL_LESSONS.length) * 100}%` }} />
        </div>
      )}

      {!lesson ? (
        <main className="mx-auto max-w-[760px] px-5 py-10 sm:px-8">
          <h1 className="text-[clamp(32px,5vw,48px)] font-extrabold leading-[1.02] tracking-[-0.03em]">Poker Tutorial</h1>
          <p className="mb-8 mt-3 max-w-[56ch] text-[17px] leading-relaxed text-mute">
            Master Texas Hold&apos;em from the basics to advanced strategy. Select a category to begin.
          </p>
          <button type="button" className="btn-primary mb-10 w-full sm:w-auto" onClick={() => setIndex(0)}>
            Start from Beginning (All Lessons) <ArrowRight size={18} aria-hidden="true" />
          </button>
          {contents}
        </main>
      ) : (
        <div className="mx-auto flex max-w-[1240px] gap-10 px-5 sm:px-8">
          <div className="sticky top-[58px] hidden h-[calc(100dvh-58px)] w-[280px] shrink-0 overflow-y-auto py-8 lg:block">{contents}</div>
          <main className="min-w-0 max-w-[68ch] flex-1 py-8 sm:py-10">
            <h1 className="mb-8 text-[clamp(28px,4.4vw,42px)] font-extrabold leading-[1.05] tracking-[-0.025em]">{lesson.title}</h1>
            <div className="flex flex-col gap-8">
              {lesson.content.map((section, i) => (
                <Section key={i} section={section} />
              ))}
            </div>
            <div className="mt-12 grid grid-cols-2 gap-3 border-t border-ivory/10 pt-6">
              <button type="button" className="btn-quiet" disabled={index === 0} onClick={() => setIndex(index! - 1)}>
                <ArrowLeft size={18} aria-hidden="true" /> Previous
              </button>
              {index! < TUTORIAL_LESSONS.length - 1 ? (
                <button type="button" className="btn-primary" onClick={() => setIndex(index! + 1)}>
                  Next <ArrowRight size={18} aria-hidden="true" />
                </button>
              ) : (
                <button type="button" className="btn-primary" onClick={onExit}>
                  Finish
                </button>
              )}
            </div>
            {index! < TUTORIAL_LESSONS.length - 1 && (
              <p className="mt-3 text-right text-[13px] text-mute">Next: {TUTORIAL_LESSONS[index! + 1].title}</p>
            )}
          </main>
        </div>
      )}
    </div>
  );
};
