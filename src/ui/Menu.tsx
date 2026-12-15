import React from 'react';
import { ArrowRight } from 'lucide-react';
import { PlayingCard } from './PlayingCard';

interface Entry {
  title: string;
  desc: string;
  onClick: () => void;
}

export const Menu: React.FC<{ play: Entry[]; learn: Entry[] }> = ({ play, learn }) => (
  <div className="min-h-dvh bg-room">
    <div className="mx-auto grid min-h-dvh max-w-[1240px] grid-cols-1 items-center gap-10 px-5 py-10 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
      {/* The object: a hand on the felt */}
      <div className="relative order-1 mx-auto aspect-[5/4] w-full max-w-[560px] lg:order-2">
        <div className="absolute inset-0 rounded-[50%] bg-rail shadow-lift ring-1 ring-rail-edge">
          <div className="absolute inset-[3px] rounded-[50%] border border-ivory/[0.16]" />
          <div
            className="absolute inset-[5.5%] rounded-[50%] shadow-[inset_0_2px_18px_rgba(0,0,0,0.55)]"
            style={{ background: 'radial-gradient(ellipse 70% 60% at 50% 40%, #2A5C47 0%, #1C4434 55%, #12301F 100%)' }}
          />
        </div>
        <div className="absolute inset-0 grid place-items-center">
          <div className="relative flex items-end">
            <div className="-rotate-[9deg] translate-x-3 translate-y-2">
              <PlayingCard card={{ rank: 'A', suit: 'spades' }} size="show" dealt style={{ animationDelay: '120ms' }} />
            </div>
            <div className="rotate-[7deg] -translate-x-3">
              <PlayingCard card={{ rank: 'K', suit: 'hearts' }} size="show" dealt style={{ animationDelay: '220ms' }} />
            </div>
          </div>
        </div>
        <div className="absolute bottom-[16%] right-[14%] grid h-9 w-9 place-items-center rounded-full bg-ivory text-[14px] font-extrabold text-room shadow-card">
          D
        </div>
      </div>

      <div className="order-2 lg:order-1">
        <h1 className="text-[clamp(40px,7vw,76px)] font-extrabold leading-[0.95] tracking-[-0.035em] text-ivory">
          Hold&rsquo;em
          <br />
          Trainer
        </h1>
        <p className="mt-4 max-w-[34ch] text-[17px] leading-relaxed text-mute">
          Learn to play like a pro with GTO-based AI opponents
        </p>

        {[
          { heading: 'Play', items: play },
          { heading: 'Learn', items: learn },
        ].map((group) => (
          <nav key={group.heading} aria-label={group.heading} className="mt-9">
            <h2 className="label mb-1">{group.heading}</h2>
            <ul>
              {group.items.map((item) => (
                <li key={item.title} className="border-b border-ivory/10">
                  <button
                    type="button"
                    onClick={item.onClick}
                    className="group flex min-h-[64px] w-full items-center gap-4 py-3 text-left"
                  >
                    <span className="flex-1">
                      <span className="block text-[19px] font-bold text-ivory">{item.title}</span>
                      <span className="block text-[14px] text-mute">{item.desc}</span>
                    </span>
                    <ArrowRight
                      size={20}
                      className="shrink-0 text-faint transition-transform duration-200 group-hover:translate-x-1 group-hover:text-sage"
                      aria-hidden="true"
                    />
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
    </div>
  </div>
);
